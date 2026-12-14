'use strict';
// "User Agent Input": a use-once list (pool) and the user's own app list (app).
const uagen = require('./uagen');
const MAX = 100000;
const list = (s, k) => Array.isArray(s[k]) ? s[k] : (s[k] = []);
const os = u => /iPhone/.test(u) ? 'iphone' : /iPad/.test(u) ? 'ipad' : /Android/.test(u) ? 'android' : /Windows/.test(u) ? 'windows' : /Macintosh/.test(u) ? 'mac' : /CrOS/.test(u) ? 'chromeos' : 'linux';
const br = u => /Edg(A|iOS)?\//.test(u) ? 'edge' : /OPR\//.test(u) ? 'opera' : /SamsungBrowser/.test(u) ? 'samsung' : /Firefox|FxiOS/.test(u) ? 'firefox' : /Chrome|CriOS/.test(u) ? 'chrome' : 'safari';
// Printable ASCII only, so a line can never smuggle extra HTTP headers. Impossible mixes (Safari on Android) are refused.
const valid = u => /^Mozilla\/5\.0 \([\x20-\x7e]{10,480}$/.test(u) && !(os(u) === 'android' && /Version\/[\d.]+ (Mobile )?Safari/.test(u) && !/Chrome/.test(u));
function add(s, key, text) {
  const l = list(s, key), seen = new Set(l); let added = 0, bad = 0;
  for (const u of String(text || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean)) {
    if (!valid(u) || seen.has(u) || l.length >= MAX) { bad++; continue; }
    l.push(u); seen.add(u); added++;
  }
  return { added, bad };
}
const consume = (s, ua) => { s.uaPool = list(s, 'uaPool').filter(u => u !== ua); };
const update = (s, key) => { let n = 0; s[key] = list(s, key).map(u => { const r = uagen.latestUA(u); if (r.changed) n++; return r.ua; }); return n; };
function fromApp(s, spec, current) {
  const [a, b] = spec.includes(':') ? spec.split(':') : ['', spec];
  const want = a === 'brave' || a === 'chromebeta' ? '' : a; // same text as Chrome, the built-in maker handles these
  if (a && !want) return '';
  const fit = list(s, 'uaApp').filter(u => u !== current && os(u) === b && (!want || br(u) === want));
  while (fit.length) {
    const u = fit.splice(Math.floor(Math.random() * fit.length), 1)[0];
    if ((s.uaUses[uagen.useKey(u)] || 0) < uagen.MAX_USES) return u;
  }
  return '';
}
const mobile = u => ['android', 'iphone', 'ipad'].includes(os(u));
module.exports = { mobile, add, consume, update, fromApp, list, valid };
