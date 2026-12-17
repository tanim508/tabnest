'use strict';
// Catalog of devices for Cloud Devices: brand -> model -> RAM / storage. The raw lines live in devdata.js and are expanded here
// (regional model codes, RAM and storage versions). Sizes are the CSS pixel size a page sees. Specs are approximate.
const { CLASS, DATA, ALT } = require('./devdata');

// Ids used by older versions keep working: [id, kind, brand, name]
const LEGACY = [['ip17pm','Apple','iPhone 17 Pro Max'],['ip17p','Apple','iPhone 17 Pro'],['ipair','Apple','iPhone Air'],['ip17','Apple','iPhone 17'],['ip16pm','Apple','iPhone 16 Pro Max'],
  ['ip16p','Apple','iPhone 16 Pro'],['ip16pl','Apple','iPhone 16 Plus'],['ip16','Apple','iPhone 16'],['ip16e','Apple','iPhone 16e'],['ip15pm','Apple','iPhone 15 Pro Max'],['ip15p','Apple','iPhone 15 Pro'],
  ['ip15pl','Apple','iPhone 15 Plus'],['ip15','Apple','iPhone 15'],['ip14pm','Apple','iPhone 14 Pro Max'],['ip14p','Apple','iPhone 14 Pro'],['ip14','Apple','iPhone 14'],['ip13','Apple','iPhone 13'],
  ['ip13m','Apple','iPhone 13 mini'],['ip12','Apple','iPhone 12'],['ip11','Apple','iPhone 11'],['ipxr','Apple','iPhone XR'],['ipse3','Apple','iPhone SE (3rd gen)'],
  ['px9xl','Google','Pixel 9 Pro XL'],['px9p','Google','Pixel 9 Pro'],['px9','Google','Pixel 9'],['px8p','Google','Pixel 8 Pro'],['px8','Google','Pixel 8'],['px8a','Google','Pixel 8a'],['px7','Google','Pixel 7'],
  ['s25u','Samsung','Galaxy S25 Ultra'],['s25','Samsung','Galaxy S25'],['s24u','Samsung','Galaxy S24 Ultra'],['s24','Samsung','Galaxy S24'],['s23','Samsung','Galaxy S23'],['a55','Samsung','Galaxy A55'],
  ['a35','Samsung','Galaxy A35'],['a15','Samsung','Galaxy A15'],['m34','Samsung','Galaxy M34'],['zfold','Samsung','Galaxy Z Fold (open)'],['zflip','Samsung','Galaxy Z Flip'],
  ['op12','OnePlus','OnePlus 12'],['op12r','OnePlus','OnePlus 12R'],['mi14','Xiaomi','Xiaomi 14'],['rn13','Xiaomi','Redmi Note 13'],['rn13p','Xiaomi','Redmi Note 13 Pro'],['poco','Xiaomi','POCO X6 Pro'],
  ['rn12','Xiaomi','Redmi 12'],['reno11','Oppo','Oppo Reno 11'],['a78','Oppo','Oppo A78'],['v30','Vivo','Vivo V30'],['y200','Vivo','Vivo Y200'],['rm12p','Realme','Realme 12 Pro'],['rm11','Realme','Realme 11'],
  ['np2','Nothing','Nothing Phone (2)'],['moto','Motorola','Moto Edge 50'],['honor','Honor','Honor 200'],['inf','Infinix','Infinix Note 40'],['tec','Tecno','Tecno Spark 20'],
  ['ipp13','Apple','iPad Pro 13" (M4)'],['ipp11','Apple','iPad Pro 11"'],['ipa13','Apple','iPad Air 13"'],['ipa11','Apple','iPad Air 11"'],['ip10','Apple','iPad (10th gen)'],['ipmini','Apple','iPad mini'],
  ['tabs9u','Samsung','Galaxy Tab S9 Ultra'],['tabs9','Samsung','Galaxy Tab S9'],['taba9','Samsung','Galaxy Tab A9+'],['pxtab','Google','Pixel Tablet'],['xpad6','Xiaomi','Xiaomi Pad 6'],['lentab','Lenovo','Lenovo Tab P12'],
  ['win1080','Windows','Windows 11 PC (1920x1080)'],['win768','Windows','Windows laptop (1366x768)'],['win2k','Windows','Windows 11 PC (2560x1440)'],
  ['mba','Mac','MacBook Air 13"'],['mbp14','Mac','MacBook Pro 14"'],['mbp16','Mac','MacBook Pro 16"'],['imac','Mac','iMac 24"']];
// old-style aliases whose name changed
const ALIAS = { zfold: 'Galaxy Z Fold5', zflip: 'Galaxy Z Flip6', rm12p: 'Realme 12 Pro 5G', rm11: 'Realme 11 5G', reno11: 'Reno11 5G', a78: 'A78', v30: 'V30', y200: 'Y200', a55: 'Galaxy A55 5G', a35: 'Galaxy A35 5G',
  a15: 'Galaxy A15', m34: 'Galaxy M34 5G', honor: 'Honor 200', inf: 'Note 40', tec: 'Spark 20', moto: 'Edge 50 Fusion' };
const REGIONS = [['B', 'Global'], ['U', 'USA'], ['W', 'Canada'], ['N', 'Korea'], ['0', 'China / HK'], ['E', 'India / SEA']];
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
function coresOf(kind, chip) {
  if (kind === 'iphone') return 6;
  if (/Ultra|Max/.test(chip) && /Apple M/.test(chip)) return 16;
  if (/Apple M\d Pro/.test(chip)) return 12;
  if (/Apple M|Apple A1[2-9]Z?|Apple A1\dX/.test(chip) && (kind === 'ipad' || kind === 'mac')) return /Apple M[1-5]$/.test(chip) ? 8 : 6;
  if (/i9|Ryzen 9|Ultra 9/.test(chip)) return 16;
  if (/i7|Ryzen 7|Ultra 7|Snapdragon X/.test(chip)) return 12;
  if (/i3|Pentium/.test(chip)) return 4;
  if (/Helio A|SC98|SC77|T7250|Snapdragon 4[3-6]\d|Kirin 710A|Helio G[2-3]\d/.test(chip)) return 8;
  return 8;
}
const STORAGE_MIN = r => r <= 2 ? 8 : r <= 4 ? 32 : r <= 6 ? 64 : r <= 8 ? 128 : r <= 12 ? 256 : 256;
// RAM + storage versions a model is sold in (storage in GB; 1024 = 1 TB)
function configs(e) {
  const out = [];
  for (const r of e.ram) for (const s of e.st) { if (e.kind === 'iphone' || e.kind === 'ipad' || e.ram.length === 1 || s >= STORAGE_MIN(r)) out.push({ ram: r, st: s }); }
  return out.length ? out : [{ ram: e.ram[0] || 4, st: e.st[0] || 64 }];
}
const fmtGB = n => n >= 1024 ? `${n / 1024} TB` : `${n} GB`;

const list = [];
const classSize = c => /^\d+x\d+x[\d.]+$/.test(c) ? c.split('x').map(Number) : (CLASS[c] || CLASS.M);
for (const brand of Object.keys(DATA)) {
  for (const kind of Object.keys(DATA[brand])) {
    for (const raw of DATA[brand][kind].split('\n')) {
      const line = raw.trim(); if (!line) continue;
      const [name, code, year, size, os, ram, chip, st] = line.split('|');
      const [w, h, dpr] = classSize(size);
      const base = { kind, brand, name, w, h, dpr, os, year: num(year, 0), chip: chip || '', ram: String(ram || '4').split('/').map(Number), st: String(st || '64').split('/').map(Number) };
      base.cores = coresOf(kind, base.chip);
      const regional = /~$/.test(code || '');
      const variants = regional ? REGIONS.map(([c, label]) => ({ code: code.replace('~', c), label, first: c === 'B' })) : [{ code: code || '', label: '', first: true }];
      for (const v of variants) {
        const nm = v.first ? name : `${name} (${v.label})`;
        list.push({ ...base, name: nm, alt: ALT[name] || '', uaModel: kind === 'android' || kind === 'atab' ? (v.code || '') : '', region: v.label, code: v.code, _base: name });
      }
    }
  }
}
// unique, stable ids; old ids are kept where a model of the same name exists
const used = new Set(), legacyFor = new Map(LEGACY.map(([id, brand, name]) => [`${brand}|${name}`.toLowerCase(), id]));
for (const [id, name] of Object.entries(ALIAS)) { const l = LEGACY.find(x => x[0] === id); if (l) legacyFor.set(`${l[1]}|${l[2]}`.toLowerCase(), id); }
const aliasName = new Map(Object.entries(ALIAS).map(([id, n]) => { const l = LEGACY.find(x => x[0] === id); return [id, l ? `${l[1]}|${n}`.toLowerCase() : '']; }));
const CATALOG = [];
for (const e of list) {
  const key = `${e.brand}|${e.name}`.toLowerCase();
  let id = '';
  for (const [oid, k] of aliasName) if (k === key && !used.has(oid)) { id = oid; break; }
  if (!id && legacyFor.has(key) && !used.has(legacyFor.get(key))) id = legacyFor.get(key);
  if (!id) { id = slug(`${e.brand} ${e.name} ${e.region}`); let n = 2, b = id; while (used.has(id)) id = `${b}-${n++}`; }
  used.add(id);
  CATALOG.push({ id, kind: e.kind, brand: e.brand, name: e.name, w: e.w, h: e.h, dpr: e.dpr, uaModel: e.uaModel, code: e.code || '', alt: e.alt || '', os: e.os, year: e.year, cores: e.cores, ram: e.ram, st: e.st, chip: e.chip, region: e.region });
}
// any old id that nothing above claimed still resolves (hidden from the lists)
const HIDDEN = [];
for (const [oid, brand, name] of LEGACY) if (!used.has(oid)) {
  const same = CATALOG.find(c => c.brand === brand && (c.name === name || c.name.startsWith(name)));
  if (same) HIDDEN.push({ ...same, id: oid, hide: true });
}
// Android and Windows only
for (const l of [CATALOG, HIDDEN]) for (let i = l.length - 1; i >= 0; i--) if (['iphone', 'ipad', 'mac'].includes(l[i].kind)) l.splice(i, 1);
const ALL = CATALOG.concat(HIDDEN);
const index = new Map(ALL.map(x => [x.id, x]));
const byId = id => index.get(id) || null;
const KINDS = { android: 'Android phone', atab: 'Android tablet', windows: 'Windows PC' };
const BRANDS = {};
for (const e of CATALOG) { const l = BRANDS[e.kind] || (BRANDS[e.kind] = []); if (!l.includes(e.brand)) l.push(e.brand); }
for (const k in BRANDS) BRANDS[k].sort((a, b) => (a === 'Apple' ? -1 : b === 'Apple' ? 1 : a.localeCompare(b)));
const STATS = { models: CATALOG.length, configs: CATALOG.reduce((n, e) => n + configs(e).length, 0), brands: new Set(CATALOG.map(e => e.brand)).size };
module.exports = { CATALOG, byId, KINDS, BRANDS, STATS, configs, fmtGB };
