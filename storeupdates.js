'use strict';
// Tab Nest Store versions: every hour the newest version of each store app is read from Apple's public App Store API.
// The apps themselves open as websites (always current); this keeps the version shown in the store up to date.
const fs = require('fs');
const HOUR = 3600 * 1000, RETRY_MISSING = 7 * 24 * HOUR, NEW_FOR = 3 * 24 * HOUR;
const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}+]+/gu, ' ').trim();
const domain = u => { try { const p = new URL(u).hostname.split('.'); const n = p.length > 2 && p[p.length - 2].length <= 3 ? 3 : 2; return p.slice(-n).join('.'); } catch { return ''; } };

// Which App Store result is really this app? Returns nothing rather than guessing.
function pick(app, results) {
  const want = norm(app.name), site = domain(app.url);
  const head = r => norm(String(r.trackName || '').split(/\s*[-–—:|,(]\s*/)[0]).replace(/^(google|microsoft) /, '');
  const sameSite = r => !!site && (domain(r.sellerUrl) === site);
  const hasName = r => (' ' + norm(r.trackName) + ' ').includes(' ' + want + ' ');
  return results.find(r => sameSite(r) && head(r) === want) || results.find(r => sameSite(r) && hasName(r)) || results.find(r => head(r) === want) || null;
}

function create({ catalog, file, fetchJson, pause = 3500, onChange = () => {} }) {
  let db = { checkedAt: 0, apps: {} }, busy = false, retry = null;
  try { const d = JSON.parse(fs.readFileSync(file, 'utf8')); if (d && d.apps) db = d; } catch {}
  const save = () => { try { fs.writeFileSync(file + '.tmp', JSON.stringify(db)); fs.renameSync(file + '.tmp', file); } catch {} };
  const sleep = ms => new Promise(ok => setTimeout(ok, ms));
  const put = (key, r) => {
    const old = db.apps[key] || {}, v = String(r.version || '').slice(0, 30);
    const changed = !!(old.v && v && old.v !== v);
    db.apps[key] = { id: r.trackId, v: v || old.v || '', date: String(r.currentVersionReleaseDate || '').slice(0, 10), changedAt: changed ? Date.now() : old.changedAt || 0 };
    return changed;
  };

  async function check() {
    if (busy) return;
    busy = true;
    let changed = 0, failed = false;
    try {
      // 1) apps already matched: up to 100 in one request
      const known = catalog.filter(a => db.apps[a.key] && db.apps[a.key].id);
      for (let i = 0; i < known.length; i += 100) {
        const part = known.slice(i, i + 100);
        const d = await fetchJson(`https://itunes.apple.com/lookup?country=us&id=${[...new Set(part.map(a => db.apps[a.key].id))].join(',')}&t=${Date.now()}`);
        const byId = new Map((d.results || []).map(r => [r.trackId, r]));
        for (const a of part) { const r = byId.get(db.apps[a.key].id); if (r && put(a.key, r)) changed++; }
      }
      if (known.length) { db.checkedAt = Date.now(); save(); onChange(changed); }
      // 2) apps not matched yet: searched one by one, slowly (Apple limits how fast we may ask)
      const todo = catalog.filter(a => { const e = db.apps[a.key]; return !e || (!e.id && Date.now() - e.tried > RETRY_MISSING); });
      let n = 0;
      for (const a of todo) {
        const d = await fetchJson(`https://itunes.apple.com/search?country=us&entity=software&limit=8&term=${encodeURIComponent(a.name)}`);
        const r = pick(a, d.results || []);
        if (r) put(a.key, r); else db.apps[a.key] = { id: 0, tried: Date.now() };
        if (++n % 10 === 0) { save(); onChange(0); }
        await sleep(pause);
      }
      db.checkedAt = Date.now();
    } catch { failed = true; } // offline or rate limited: keep what we have
    finally { save(); busy = false; onChange(0); }
    // finish a half-done round sooner than the next hour
    if (failed && !retry) { retry = setTimeout(() => { retry = null; check(); }, 5 * 60 * 1000); if (retry.unref) retry.unref(); }
  }

  const info = key => { const e = db.apps[key]; return e && e.v ? { v: e.v, d: e.date, up: Date.now() - (e.changedAt || 0) < NEW_FOR } : null; };
  return { check, info, checkedAt: () => db.checkedAt, due: () => Date.now() - db.checkedAt >= HOUR, start() { setTimeout(check, 8000); setInterval(check, HOUR); } };
}
module.exports = { create, pick };
