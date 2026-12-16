'use strict';
// Auto User Agent Maker: builds up to 100 realistic user agents per press, and describes any user agent in plain words.
const uagen = require('./uagen');
const ualib = require('./ualib');
const devcat = require('./devices');

const MAX_PER_PRESS = 100;
const DEVICE_LABEL = { android: 'Android phone', iphone: 'iPhone', ipad: 'iPad', windows: 'Windows PC', mac: 'Mac', linux: 'Linux PC', chromeos: 'Chromebook' };
const BROWSER_LABEL = { chrome: 'Chrome', edge: 'Microsoft Edge', firefox: 'Firefox', safari: 'Safari', samsung: 'Samsung Internet', opera: 'Opera', vivaldi: 'Vivaldi', yandex: 'Yandex', uc: 'UC Browser', duckduckgo: 'DuckDuckGo' };
const pick = a => a[Math.floor(Math.random() * a.length)];

const deviceOf = u => /iPhone/.test(u) ? 'iphone' : /iPad/.test(u) ? 'ipad' : /Android/.test(u) ? 'android' : /Windows/.test(u) ? 'windows' : /Macintosh/.test(u) ? 'mac' : /CrOS/.test(u) ? 'chromeos' : 'linux';
const browserOf = u => /Edg(A|iOS)?\//.test(u) ? 'edge' : /OPR\/|OPiOS/.test(u) ? 'opera' : /Vivaldi\//.test(u) ? 'vivaldi' : /YaBrowser\//.test(u) ? 'yandex' : /SamsungBrowser\//.test(u) ? 'samsung'
  : /UCBrowser\//.test(u) ? 'uc' : /DuckDuckGo\/|Ddg\//.test(u) ? 'duckduckgo' : /Firefox\/|FxiOS\//.test(u) ? 'firefox' : /Chrome\/|CriOS\//.test(u) ? 'chrome' : 'safari';
const versionOf = (u, b) => {
  const re = { edge: /Edg(?:A|iOS)?\/([\d.]+)/, opera: /OPR\/([\d.]+)/, vivaldi: /Vivaldi\/([\d.]+)/, yandex: /YaBrowser\/([\d.]+)/, samsung: /SamsungBrowser\/([\d.]+)/, uc: /UCBrowser\/([\d.]+)/,
    firefox: /(?:Firefox|FxiOS)\/([\d.]+)/, chrome: /(?:Chrome|CriOS)\/([\d.]+)/, safari: /Version\/([\d.]+)/, duckduckgo: /Ddg\/([\d.]+)/ }[b];
  const m = re && re.exec(u); return m ? m[1] : '';
};
const osVersion = (u, d) => {
  if (d === 'android') return (/Android (\d+)/.exec(u) || [])[1] ? 'Android ' + /Android (\d+)/.exec(u)[1] : 'Android';
  if (d === 'iphone' || d === 'ipad') { const m = /OS (\d+)_(\d+)/.exec(u); return m ? `${d === 'ipad' ? 'iPadOS' : 'iOS'} ${m[1]}.${m[2]}` : 'iOS'; }
  if (d === 'windows') return 'Windows 10 / 11';
  if (d === 'mac') return 'macOS';
  if (d === 'chromeos') return 'ChromeOS';
  return 'Linux';
};
// Android model code inside the text -> a name from the device catalog (Galaxy S25 Ultra, Pixel 9 ...)
let byCode = null;
function modelName(u) {
  const m = /Android [\d.]+; (?:SAMSUNG )?([^)]+?)\)/.exec(u); if (!m) return '';
  if (!byCode) { byCode = new Map(); for (const e of devcat.CATALOG) if (e.kind === 'android' && e.uaModel && !byCode.has(e.uaModel)) byCode.set(e.uaModel, e); }
  const e = byCode.get(m[1].replace(/ Build.*/, '').trim());
  return e ? `${e.brand} ${e.name} (${e.uaModel})` : m[1];
}
function describe(u) {
  const d = deviceOf(u), b = browserOf(u);
  return { ua: u, device: d, deviceLabel: DEVICE_LABEL[d] || d, browser: b, browserLabel: BROWSER_LABEL[b] || b, version: versionOf(u, b), os: osVersion(u, d), model: d === 'android' ? modelName(u) : d === 'iphone' ? 'iPhone' : d === 'ipad' ? 'iPad' : '', mobile: ualib.mobile(u) };
}

// Real phones from the catalog (newer ones more often) so the model code and the Android version fit together.
let phones = null;
const phonePool = () => phones || (phones = devcat.CATALOG.filter(e => e.kind === 'android' && e.uaModel && e.year >= 2019 && e.year <= 2026 && /^\d+$/.test(String(e.os))));
function realPhone(u, samsungOnly) {
  const pool = phonePool().filter(e => !samsungOnly || e.brand === 'Samsung'); if (!pool.length) return u;
  const e = pool[Math.floor(Math.pow(Math.random(), 0.6) * pool.length)] || pool[0];
  const os = Math.min(16, Math.max(9, parseInt(e.os, 10)));
  return u.replace(/Android \d+/, `Android ${os}`).replace(/(Android \d+; )(SAMSUNG )?[^)]+\)/, (_, a, s) => `${a}${s ? 'SAMSUNG ' : ''}${e.uaModel})`);
}

// opts: { devices: [..], browsers: [..] (empty = automatic), count, key: 'uaPool' | 'uaApp' }
function make(store, opts) {
  const count = Math.max(1, Math.min(MAX_PER_PRESS, Math.round(Number(opts && opts.count)) || 1));
  const devs = (Array.isArray(opts && opts.devices) ? opts.devices : []).filter(d => Object.hasOwn(DEVICE_LABEL, d));
  const brs = (Array.isArray(opts && opts.browsers) ? opts.browsers : []).filter(b => uagen.SUPPORT && Object.hasOwn(uagen.SUPPORT, b));
  if (!devs.length) return { made: [], added: 0, error: 'device' };
  const key = opts && opts.key === 'uaApp' ? 'uaApp' : 'uaPool', made = [];
  let tries = 0;
  uagen.setSpread(opts && opts.fresh ? 3 : 10); // fresh: only the 3 newest Chrome versions
  while (made.length < count && tries++ < count * 6) {
    const d = pick(devs), ok = brs.filter(b => uagen.SUPPORT[b].includes(d)), b = ok.length ? pick(ok) : '';
    let u = b ? uagen.build(b, d) : uagen.generate(d, store.uaUses || {}, '');
    if (!u) continue;
    if (d === 'android' && !/Firefox/.test(u)) u = realPhone(u, /SamsungBrowser/.test(u));
    if (ualib.add(store, key, u).added) made.push(describe(u));
  }
  uagen.setSpread(10);
  return { made, added: made.length, key, skippedBrowsers: brs.length && !devs.some(d => brs.some(b => uagen.SUPPORT[b].includes(d))) };
}
// Newest ones saved in a list, each described
function recent(store, key, n) {
  const l = ualib.list(store, key === 'uaApp' ? 'uaApp' : 'uaPool');
  const counts = {}; for (const u of l) { const d = deviceOf(u); counts[d] = (counts[d] || 0) + 1; }
  return { total: l.length, counts, items: l.slice(-Math.min(300, n || 100)).reverse().map(describe) };
}
module.exports = { make, recent, describe, MAX_PER_PRESS, DEVICE_LABEL };
