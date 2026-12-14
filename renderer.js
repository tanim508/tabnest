'use strict';
// Wrapped in a function so no top-level name can ever clash with what the preload exposes.
(() => {
const tn = window.tabnest;
if (!tn) { document.body.textContent = 'Tabnest could not start: the preload script did not load.'; return; }

const COLORS = ['#6f8cff', '#ff7a90', '#4fd1a5', '#ffb454', '#c084fc', '#38bdf8', '#f472b6', '#a3e635'];
const PLATFORMS = [['other', 'Other'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['x', 'X'], ['linkedin', 'LinkedIn'], ['google', 'Google / Gmail']];
const platLabel = k => (PLATFORMS.find(p => p[0] === k) || PLATFORMS[0])[1];
const WEB_SITES = [['Google', 'https://www.google.com/'], ['YouTube', 'https://www.youtube.com/'], ['Wikipedia', 'https://www.wikipedia.org/'], ['Gmail', 'https://mail.google.com/'], ['Maps', 'https://www.google.com/maps'], ['Translate', 'https://translate.google.com/'], ['Facebook', 'https://www.facebook.com/'], ['Instagram', 'https://www.instagram.com/'], ['TikTok', 'https://www.tiktok.com/'], ['X', 'https://x.com/'], ['Reddit', 'https://www.reddit.com/'], ['LinkedIn', 'https://www.linkedin.com/']];
// letter badge + colour for each app card: [letters, background, text colour]
const APP_LOOK = { facebook: ['f', '#1877f2', '#fff'], instagram: ['Ig', '#e1306c', '#fff'], tiktok: ['Tk', '#25f4ee', '#0b0f17'], youtube: ['Yt', '#ff3b30', '#fff'], x: ['X', '#e7ecf5', '#0b0f17'], linkedin: ['in', '#0a66c2', '#fff'], reddit: ['Rd', '#ff4500', '#fff'], pinterest: ['Pi', '#e60023', '#fff'] };
const LANGS = [['English (US)', 'en-US,en;q=0.9'], ['Bangla', 'bn-BD,bn;q=0.9,en;q=0.8'], ['Hindi', 'hi-IN,hi;q=0.9,en;q=0.8'], ['Arabic', 'ar-SA,ar;q=0.9,en;q=0.8'], ['Spanish', 'es-ES,es;q=0.9,en;q=0.8'], ['French', 'fr-FR,fr;q=0.9,en;q=0.8'], ['Portuguese (BR)', 'pt-BR,pt;q=0.9,en;q=0.8'], ['Indonesian', 'id-ID,id;q=0.9,en;q=0.8'], ['Turkish', 'tr-TR,tr;q=0.9,en;q=0.8']];

const $ = s => document.querySelector(s);
const BR = window.TNBrand || null; // real brand logos (brands.js)
const brandBadge = (url, px) => { const k = BR && BR.brandOf(url); return k ? BR.brandIcon(k, px) : null; };
let S = null;
const ui = { playStep: 'setup', size: 'fit', big: null, collapsed: false, selected: new Set(), target: 'all', playAcc: null, appAcc: null, webTarget: 'here', lastMode: null };

/* ---------- tiny helpers ---------- */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  update: 'M12 21V9|M7 14l5-5 5 5|M5 4h14',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8z|M12 2v2|M12 20v2|M2 12h2|M20 12h2|M5 5l1.5 1.5|M17.5 17.5L19 19|M19 5l-1.5 1.5|M6.500 17.500L5 19',
  moon: 'M21 13A9 9 0 1111 3a7 7 0 0010 10z',
  back: 'M19 12H5|M12 19l-7-7 7-7', forward: 'M5 12h14|M12 5l7 7-7 7',
  reload: 'M23 4v6h-6|M1 20v-6h6|M3.5 9a9 9 0 0114.85-3.36L23 10|M1 14l4.64 4.36A9 9 0 0020.5 15',
  plus: 'M12 5v14|M5 12h14', close: 'M18 6L6 18|M6 6l12 12', play: 'M6 4l14 8-14 8z', pause: 'M7 4v16|M17 4v16',
  volume: 'M11 5L6 9H2v6h4l5 4V5z|M19 5a10 10 0 010 14|M15.5 8.5a5 5 0 010 7', mute: 'M11 5L6 9H2v6h4l5 4V5z|M23 9l-6 6|M17 9l6 6',
  up: 'M18 15l-6-6-6 6', down: 'M6 9l6 6 6-6', trash: 'M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6',
  external: 'M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6|M15 3h6v6|M10 14L21 3',
  menu: 'M3 12h18|M3 6h18|M3 18h18', more: 'M5 12h.01|M12 12h.01|M19 12h.01',
  grid: 'M3 3h7v7H3z|M14 3h7v7h-7z|M14 14h7v7h-7z|M3 14h7v7H3z',
  check: 'M20 6L9 17l-5-5', lock: 'M5 11h14v10H5z|M8 11V7a4 4 0 018 0v4',
  gear: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z|M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z'
};
Object.assign(ICONS, {
  phone: 'M7 2h10a2 2 0 012 2v16a2 2 0 01-2 2H7a2 2 0 01-2-2V4a2 2 0 012-2z|M12 18h.01',
  globe: 'M12 2a10 10 0 100 20 10 10 0 000-20z|M2 12h20|M12 2a15 15 0 010 20|M12 2a15 15 0 000 20',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.500-2-8-6-8-11V5z',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.500 2.900 1-6.2L3 9.600l6.200-.9z',
  search: 'M11 3a8 8 0 100 16 8 8 0 000-16z|M21 21l-4.3-4.3',
  expand: 'M15 3h6v6|M9 21H3v-6|M21 3l-7 7|M3 21l7-7', shrink: 'M4 14h6v6|M20 10h-6V4|M14 10l7-7|M3 21l7-7',
  chevL: 'M15 18l-6-6 6-6', chevR: 'M9 18l6-6-6-6',
  home: 'M3 11l9-8 9 8|M5 10v10h14V10|M10 20v-6h4v6', minus: 'M5 12h14'
});
function ic(name, size = 16) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'ic' + (name === 'play' ? ' solid' : ''));
  for (const d of ICONS[name].split('|')) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }
  return s;
}
function toast(msg) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t); setTimeout(() => t.remove(), 2400);
}
const niceVersion = () => String(S && S.version || '').replace(/[:_]/g, '.'); // always 1.5.0, never 1:5:0
const active = () => S.profiles.find(p => p.id === S.activeProfileId);
const curTab = () => S.tabs.find(t => t.id === S.activeTabId);

/* ---------- modal layers ---------- */
let overlayCount = 0;
function overlay(d) { const was = overlayCount > 0; overlayCount = Math.max(0, overlayCount + d); if ((overlayCount > 0) !== was) tn.invoke('ui:overlay', overlayCount > 0); }
let modalOpen = false, onModalClose = null;
function openModal(title, body, wide) {
  const m = $('#modal');
  m.replaceChildren(h('div', { class: 'card' + (wide ? ' wide' : '') }, h('div', { class: 'card-head' }, h('h3', {}, title), h('button', { class: 'x', onclick: closeModal, title: 'Close' }, ic('close'))), body));
  m.classList.remove('hidden');
  if (!modalOpen) { modalOpen = true; overlay(1); }
}
function closeModal() {
  $('#modal').classList.add('hidden');
  if (modalOpen) { modalOpen = false; overlay(-1); }
  if (onModalClose) { const f = onModalClose; onModalClose = null; f(); }
}
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
function ask(message, okLabel = 'Yes', danger = false) {
  return new Promise(resolve => {
    const c = $('#confirm');
    const done = v => { c.classList.add('hidden'); overlay(-1); resolve(v); };
    c.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'stack' },
      h('p', { style: 'margin:0;font-size:15px' }, message),
      h('div', { class: 'row', style: 'justify-content:flex-end' },
        h('button', { class: 'btn', onclick: () => done(false) }, 'Cancel'),
        h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => done(true) }, okLabel)))));
    c.classList.remove('hidden'); overlay(1);
    c.querySelector('button.btn:last-child').focus();
  });
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const c = $('#confirm');
  if (!c.classList.contains('hidden')) { const b = c.querySelector('button.btn'); if (b) b.click(); }
  else if (modalOpen) closeModal();
  else if (S && S.mode === 'play' && ui.big && !(document.activeElement && document.activeElement.tagName === 'INPUT')) collapseBig();
});

async function clearData(target, what, done) { await tn.invoke('clear', target, what); toast(done); }

/* ---------- account form ---------- */
/* ---------- user agent: pick a browser and a device, or type your own ---------- */
const UA_BROWSERS = [['chrome', 'Chrome'], ['chromebeta', 'Chrome Beta'], ['edge', 'Microsoft Edge'], ['firefox', 'Firefox'], ['safari', 'Safari'], ['samsung', 'Samsung Internet'], ['opera', 'Opera'], ['brave', 'Brave']];
const UA_SYSTEMS = { windows: 'Windows PC', mac: 'Mac', linux: 'Linux PC', chromeos: 'Chromebook', android: 'Android phone', iphone: 'iPhone', ipad: 'iPad' };
const UA_SUPPORT = { chrome: ['windows', 'mac', 'linux', 'chromeos', 'android', 'iphone', 'ipad'], edge: ['windows', 'mac', 'linux', 'android', 'iphone', 'ipad'],
  firefox: ['windows', 'mac', 'linux', 'android', 'iphone', 'ipad'], safari: ['mac', 'iphone', 'ipad'], opera: ['windows', 'mac', 'linux', 'android'],
  chromebeta: ['windows', 'mac', 'linux', 'android'], brave: ['windows', 'mac', 'linux', 'android'], vivaldi: ['windows', 'mac', 'linux'], yandex: ['windows', 'mac', 'android'], samsung: ['android'], uc: ['android'],
  duckduckgo: ['android', 'iphone', 'ipad'] };
const browserOf = ua => !ua ? '' : /Edg(A|iOS)?\//.test(ua) ? 'edge' : /OPR\/|OPiOS/.test(ua) ? 'opera' : /Vivaldi\//.test(ua) ? 'vivaldi' : /YaBrowser\//.test(ua) ? 'yandex'
  : /SamsungBrowser\//.test(ua) ? 'samsung' : /UCBrowser\//.test(ua) ? 'uc' : /DuckDuckGo\/|Ddg\//.test(ua) ? 'duckduckgo' : /Firefox\/|FxiOS\//.test(ua) ? 'firefox'
  : /Chrome\/|CriOS\//.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : '';
const deviceOf = ua => !ua ? '' : /iPhone/.test(ua) ? 'iphone' : /iPad/.test(ua) ? 'ipad' : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Macintosh/.test(ua) ? 'mac' : /CrOS/.test(ua) ? 'chromeos' : /Linux|X11/.test(ua) ? 'linux' : '';
const uaLabel = ua => !ua ? 'Default computer browser' : `${(UA_BROWSERS.find(b => b[0] === browserOf(ua)) || [0, 'Custom browser'])[1]} on ${UA_SYSTEMS[deviceOf(ua)] || 'custom device'}`;
// onPick(ua) runs every time a new user agent is made. compact = small selects for a toolbar.
function uaPicker(initial, onPick, compact) {
  const cls = compact ? 'dev' : '';
  const br = h('select', { class: cls, title: 'Browser' }), os = h('select', { class: cls, title: 'Device or system' });
  const str = h('input', { class: 'text', placeholder: 'Default (normal Chrome). Or type your own user agent', spellcheck: 'false', value: initial || '' });
  const fillOs = keep => {
    const list = br.value ? UA_SUPPORT[br.value] : Object.keys(UA_SYSTEMS);
    os.replaceChildren(h('option', { value: '' }, 'Device...'), ...list.map(k => h('option', { value: k }, UA_SYSTEMS[k])));
    os.value = list.includes(keep) ? keep : '';
  };
  const sync = ua => {
    const prev = br.value, b = browserOf(ua);
    const dv = deviceOf(ua);
    br.replaceChildren(h('option', { value: '' }, 'Browser...'), ...UA_BROWSERS.filter(([k]) => !dv || UA_SUPPORT[k].includes(dv)).concat(dv ? [['', 'Show all browsers']] : []).map(([k, l]) => h('option', { value: k }, l)));
    br.value = (prev === 'brave' || prev === 'chromebeta') && b === 'chrome' ? prev : b; // Brave sends the same text as Chrome
    fillOs(deviceOf(ua));
  };
  const make = async () => {
    if (!br.value && !os.value) return toast('Select a browser or a device first');
    const sys = os.value || UA_SUPPORT[br.value][0];
    const ua = await tn.invoke('ua:generate', br.value ? `${br.value}:${sys}` : sys, str.value);
    if (!ua) return toast('All real versions for this choice are used up. Pick another browser or device');
    str.value = ua;
    const chosen = br.value; sync(ua); if (chosen) br.value = chosen;
    if (onPick) onPick(ua);
  };
  br.addEventListener('change', () => { fillOs(os.value); if (br.value && !os.value) os.value = UA_SUPPORT[br.value][0]; if (br.value || os.value) make(); });
  os.addEventListener('change', () => { if (br.value || os.value) make(); });
  let at = 0;
  const src = h('select', { title: 'Where the user agent comes from' }, h('option', { value: 'app' }, 'App default'), h('option', { value: 'own' }, 'Type my own'), h('option', { value: 'input' }, 'From input list'));
  const fromList = async () => {
    const r = await tn.invoke('ualib:get', 'uaPool');
    if (!r.items.length) return toast('The input list is empty. Add user agents in User Agent Input');
    str.value = r.items[at++ % r.items.length]; sync(str.value);
    if (onPick) onPick(str.value);
  };
  src.addEventListener('change', () => {
    br.disabled = os.disabled = src.value !== 'app';
    if (src.value === 'input') fromList(); else if (src.value === 'own') { str.value = ''; sync(''); str.focus(); }
  });
  const again = h('button', { class: 'btn', title: 'Another one', onclick: () => src.value === 'input' ? fromList() : make() }, ic('reload'));
  // Small Update button: moves this browser to its newest version at once (device and system stay the same).
  const upd = h('button', { class: 'btn mini upd', title: 'Update this browser to its newest version' }, 'Update');
  upd.addEventListener('click', async () => {
    const cur = str.value.trim();
    if (!cur) return toast('Pick a browser first');
    if (!browserOf(cur)) return toast('This is not a known browser, nothing to update');
    upd.disabled = true;
    const r = await tn.invoke('ua:update', cur).catch(() => null);
    upd.disabled = false;
    if (!r) return toast('Could not update');
    if (!r.changed) return toast('Already the newest version');
    str.value = r.ua; sync(r.ua);
    if (onPick) onPick(r.ua);
    toast(`Updated to the newest version${r.online ? '' : ' (saved list, no internet)'}`);
  });
  sync(initial);
  return { br, os, str, src, again, upd, sync, get: () => str.value.trim() };
}
function uaField(initial) {
  const u = uaPicker(initial);
  return { nodes: [h('div', { class: 'field' }, h('label', {}, 'User agent'), u.src, h('div', { class: 'row' }, u.br, u.upd, u.os), h('div', { class: 'row' }, u.str, u.again))], get: u.get };
}
const fmtMac = m => (m.match(/../g) || []).join(':');
function macField() {
  const sel = h('select', {});
  const input = h('input', { class: 'text', placeholder: 'New MAC address', spellcheck: 'false', maxlength: '17' });
  const info = h('p', { class: 'hint' }, 'Reading network adapters...');
  let list = [], busy = false;
  const current = () => list.find(a => a.guid === sel.value);
  const show = () => { const a = current(); if (a) info.textContent = `Current: ${fmtMac(a.mac)}${a.original ? ` | Original: ${fmtMac(a.original)}` : ''}`; };
  const load = async () => {
    const r = await tn.invoke('mac:list');
    const keep = sel.value;
    list = r.adapters;
    sel.replaceChildren(...list.map(a => h('option', { value: a.guid }, a.name + (a.up ? '' : ' (off)'))));
    if (list.some(a => a.guid === keep)) sel.value = keep;
    for (const el of [sel, input, ...buttons]) el.disabled = !list.length;
    if (list.length) show(); else info.textContent = r.supported ? 'No network adapter found.' : 'Changing the MAC address works on Windows only.';
  };
  const roll = async () => { input.value = fmtMac(await tn.invoke('mac:random')); };
  const apply = async restore => {
    if (busy || !current()) return;
    const value = restore ? '' : input.value.replace(/[:\-\s]/g, '').toUpperCase();
    if (!restore && !/^[0-9A-F]{12}$/.test(value)) return toast('Press the reload button or type a valid MAC');
    busy = true; info.textContent = 'Changing... allow the administrator prompt. The internet will drop for a few seconds.';
    const r = await tn.invoke('mac:set', sel.value, value);
    busy = false; await load();
    toast(r === 'ok' ? (restore ? 'Original MAC restored' : 'MAC changed') : r === 'ignored' ? 'The network driver did not accept this MAC' : 'MAC was not changed');
  };
  const buttons = [
    h('button', { class: 'btn', title: 'New random MAC', onclick: roll }, ic('reload')),
    h('button', { class: 'btn', onclick: () => apply(false) }, 'Change'),
    h('button', { class: 'btn', onclick: () => apply(true) }, 'Restore')
  ];
  sel.addEventListener('change', show);
  load().then(() => { if (list.length) roll(); });
  return h('div', { class: 'field' }, h('label', {}, 'MAC address (this whole PC, not only this account)'), sel, h('div', { class: 'row' }, input, ...buttons), info);
}
function langField(initial) {
  const str = h('input', { class: 'text', placeholder: 'Default (system). e.g. en-US,en;q=0.9', spellcheck: 'false', value: initial || '' });
  const tpl = h('select', {}, h('option', { value: '' }, 'Pick a language...'), ...LANGS.map(([n], i) => h('option', { value: i }, n)));
  tpl.addEventListener('change', () => { const t = LANGS[tpl.value]; if (t) str.value = t[1]; });
  return { node: h('div', { class: 'field' }, h('label', {}, 'Language sent to websites'), tpl, str), get: () => str.value.trim() };
}
const PROXY_ERR = { proxy: 'The proxy line is not valid', dead: 'This proxy did not answer. Check the address, type and password.', detect: 'No type worked. The proxy may be down or the password wrong.' };
const countryName = c => { try { return c ? new Intl.DisplayNames(['en'], { type: 'region' }).of(c) : 'Unknown country'; } catch { return c; } };
const flag = c => /^[A-Z]{2}$/.test(c || '') ? h('img', { class: 'flag', src: `https://flagcdn.com/w40/${c.toLowerCase()}.png`, alt: c }) : null;
const resultRow = r => [flag(r.country), h('b', {}, countryName(r.country)), h('span', { class: 'hint' }, `IP ${r.ip}${r.type ? ` | ${r.type.toUpperCase()}` : ''}${r.ms ? ` | ${r.ms} ms` : ''}`)];
// Paste one full line and it fills every box, or type the boxes one by one.
function proxyField(saved, savedId) {
  const type = h('select', { class: 'ptype', title: 'Proxy type' }, [['auto', 'Auto'], ['http', 'HTTP'], ['https', 'HTTPS'], ['socks4', 'SOCKS4'], ['socks5', 'SOCKS5']].map(([v, l]) => h('option', { value: v }, l)));
  const line = h('input', { class: 'text', placeholder: 'Paste full line: host:port:user:pass', spellcheck: 'false' });
  const host = h('input', { class: 'text', placeholder: 'Server / IP', spellcheck: 'false' });
  const port = h('input', { class: 'text', placeholder: 'Port', inputmode: 'numeric', maxlength: '5' });
  const user = h('input', { class: 'text', placeholder: 'User name', spellcheck: 'false' });
  const pass = h('input', { class: 'text', type: 'password', placeholder: saved && saved.hasPass ? 'Saved password' : 'Password' });
  if (saved) {
    const m = /^(\w+):\/\/(.*):(\d+)$/.exec(saved.server);
    if (m) { type.value = m[1]; host.value = m[2]; port.value = m[3]; }
    user.value = saved.user || '';
  }
  const out = h('div', { class: 'testout' });
  const get = () => ({ type: type.value, line: line.value.trim() || (host.value.trim() ? `${host.value.trim()}:${port.value.trim()}` : ''), user: user.value, pass: pass.value, id: savedId || '' });
  const fill = async box => {
    const text = box.value.trim();
    const r = text && await tn.invoke('proxy:parse', text);
    if (!r) return false;
    const i = r.line.lastIndexOf(':');
    if (r.type) type.value = r.type;
    host.value = r.line.slice(0, i); port.value = r.line.slice(i + 1);
    user.value = r.user; pass.value = r.pass;
    line.value = ''; // the password is not left visible
    return true;
  };
  for (const box of [line, host]) {
    box.addEventListener('paste', () => setTimeout(() => fill(box), 0));
    box.addEventListener('change', () => fill(box));
  }
  for (const box of [line, host, port, user, pass]) box.addEventListener('input', () => out.replaceChildren());
  const test = h('button', { class: 'btn', onclick: async () => {
    if (line.value.trim() && !await fill(line)) return out.replaceChildren(h('span', { class: 'bad' }, PROXY_ERR.proxy));
    if (!host.value.trim()) return line.focus();
    test.disabled = true; out.replaceChildren(h('span', { class: 'spin' }), 'Testing...');
    const r = await tn.invoke('proxy:test', get());
    test.disabled = false;
    if (!r || r.error) return out.replaceChildren(h('span', { class: 'bad' }, PROXY_ERR[r && r.error] || 'Test failed'));
    type.value = r.type;
    out.replaceChildren(...resultRow(r).filter(Boolean));
  } }, 'Test');
  const node = h('div', { class: 'stack proxybox' }, h('div', { class: 'row' }, line, test), h('div', { class: 'pgrid' }, type, host, port), h('div', { class: 'cols' }, user, pass), out);
  return { node, get };
}
function serverSelect(current) {
  const sel = h('select', {}, h('option', { value: '' }, 'None'), ...S.vpn.servers.map(v => h('option', { value: v.id }, v.name)));
  sel.value = current || '';
  return sel;
}
// New / edit account: three steps. 1 User agent setup, 2 Proxy setup, 3 Security setup (the left side jumps between them).
function profileModal(p) {
  const isNew = !p;
  let color = p ? p.color : COLORS[S.profiles.length % COLORS.length];
  const name = h('input', { class: 'text', placeholder: 'Account name', maxlength: '24', value: p ? p.name : '' });
  const type = h('select', {}, PLATFORMS.map(([k, l]) => h('option', { value: k }, l)));
  type.value = p ? p.type : 'other';
  const sw = h('div', { class: 'swatches' });
  const draw = () => sw.replaceChildren(...COLORS.map(c => h('button', { class: 'sw' + (c === color ? ' on' : ''), style: `background:${c}`, title: c, onclick: () => { color = c; draw(); } })));
  draw();
  const ua = uaField(p ? p.ua : '');
  const lang = langField(p ? p.lang : '');
  const px = proxyField(p && p.proxy, p && p.id);
  const vpn = serverSelect(p && p.vpnId);
  const bypass = h('input', { class: 'text', placeholder: 'e.g. *.example.com, 192.168.0.1', spellcheck: 'false', value: p ? p.bypass || '' : '' });
  const notes = h('input', { class: 'text', placeholder: 'Note', maxlength: '200', value: p ? p.notes : '' });
  const check = (label, on, hint) => { const c = h('input', { type: 'checkbox', checked: on }); return { c, node: h('label', { class: 'opt' }, c, h('span', {}, h('b', {}, label), hint ? h('small', {}, hint) : null)) }; };
  const fp = check('Hide my real browser details', !p || p.antiFp, 'Platform, browser data, graphics card and canvas all follow the user agent, so the browser is hard to recognise.');
  const rtc = check('Block WebRTC leaks completely', p && p.strictRtc, 'No video-call technology can reveal an address outside the proxy. Calls may stop working.');
  const wipe = check('Erase this account when Tabnest closes', p && p.wipeOnExit, 'Logins, cookies and history of this account are removed every time.');
  const glob = (key, label, hint) => { const k = check(label, S.settings[key], hint); k.c.addEventListener('change', () => tn.invoke('settings:set', key, k.c.checked)); return k.node; };
  const save = async () => {
    if (!name.value.trim()) { go(0); return name.focus(); }
    const r = await tn.invoke('profile:save', p ? p.id : null, {
      name: name.value, type: type.value, color, ua: ua.get(), lang: lang.get(), notes: notes.value,
      proxy: px.get(), vpnId: vpn.value, bypass: bypass.value, antiFp: fp.c.checked, strictRtc: rtc.c.checked, wipeOnExit: wipe.c.checked
    });
    if (PROXY_ERR[r]) { go(1); return toast(PROXY_ERR[r]); }
    if (r !== 'ok') return toast('Could not save');
    closeModal(); toast(isNew ? 'Account added' : 'Saved');
  };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  const extra = isNew ? [] : [
    h('div', { class: 'sep' }),
    h('div', { class: 'cols' },
      h('button', { class: 'btn', onclick: async () => { await clearData(p.id, 'history', 'History and cache cleared'); closeModal(); } }, 'Clear history and cache'),
      h('button', { class: 'btn', onclick: async () => { if (await ask('Sign out of every site in this account?', 'Sign out')) { await clearData(p.id, 'logins', 'Signed out'); closeModal(); } } }, 'Sign out of all sites')),
    h('button', { class: 'btn danger', onclick: async () => { if (await ask(`Move "${p.name}" to the recycle bin?`, 'Move to bin', true)) { await tn.invoke('profile:delete', p.id); closeModal(); } } }, 'Remove account')
  ];
  const STEPS = [
    ['User agent setup', 'Name, colour, browser, MAC address', h('div', { class: 'stack' },
      h('div', { class: 'cols' }, h('div', { class: 'field' }, h('label', {}, 'Name'), name), h('div', { class: 'field' }, h('label', {}, 'Platform'), type)),
      h('div', { class: 'field' }, h('label', {}, 'Colour'), sw),
      ...ua.nodes, macField(), lang.node,
      h('div', { class: 'field' }, h('label', {}, 'Note'), notes),
      h('p', { class: 'hint' }, 'Every tab of this account uses this user agent and language. Each account keeps its own logins and site data, separate from every other account. Changing them reloads this account\'s tabs.'))],
    ['Proxy setup', 'VPN server, proxy, bypass list', h('div', { class: 'stack' },
      h('div', { class: 'field' }, h('label', {}, 'VPN server'), vpn),
      h('div', { class: 'field' }, h('label', {}, 'IP proxy'), px.node),
      h('div', { class: 'field' }, h('label', {}, 'Bypass: addresses that skip the proxy'), bypass),
      h('p', { class: 'hint' }, 'The account\'s own proxy is used first, then its VPN server, then the VPN connected on the VPN page. Separate bypass addresses with commas.'))],
    ['Security setup', 'Fingerprint, WebRTC, trackers, erase', h('div', { class: 'stack' },
      h('b', {}, 'This account'), fp.node, rtc.node, wipe.node,
      h('div', { class: 'sep' }), h('b', {}, 'All accounts'),
      glob('httpsOnly', 'Always use secure (https) connections', 'Plain http pages are upgraded; you are asked before any exception.'),
      glob('blockTrackers', 'Block ads, trackers and tracking tags in links', 'Also asks websites not to track you.'),
      glob('secureDns', 'Encrypted DNS', 'Your network cannot see which sites you look up.'),
      h('p', { class: 'hint' }, 'Camera, microphone, location and notification requests from websites are always refused. A PIN lock is in Settings > Security. No browser can make you impossible to track, but these settings make it much harder.'),
      ...extra)]
  ];
  let step = 0;
  const panes = STEPS.map(x => h('div', { class: 'pane hidden' }, x[2]));
  const nav = h('div', { class: 'cfgnav' });
  const back = h('button', { class: 'btn', onclick: () => go(step - 1) }, ic('chevL', 16), 'Back');
  const next = h('button', { class: 'btn primary', onclick: () => go(step + 1) }, 'Next', ic('chevR', 16));
  const done = h('button', { class: 'btn' + (isNew ? '' : ' primary'), onclick: save }, isNew ? 'Add account' : 'Save');
  function go(i) {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    nav.replaceChildren(...STEPS.map((x, k) => h('button', { class: 'cfgstep' + (k === step ? ' on' : k < step ? ' done' : ''), onclick: () => go(k) },
      h('b', {}, k < step ? ic('check', 12) : String(k + 1)), h('span', {}, h('span', { class: 'sn' }, x[0]), h('small', {}, x[1])))));
    panes.forEach((el, k) => el.classList.toggle('hidden', k !== step));
    back.classList.toggle('hidden', step === 0); next.classList.toggle('hidden', step === STEPS.length - 1);
    if (isNew) done.classList.toggle('primary', step === STEPS.length - 1);
  }
  go(0);
  openModal(isNew ? 'New account' : p.name, h('div', { class: 'cfg' }, nav,
    h('div', { class: 'cfgmain' }, ...panes, h('div', { class: 'row cfgfoot' }, back, h('span', { class: 'grow' }), next, done))), true);
  setTimeout(() => name.focus(), 40);
}

/* ---------- clear menu (per account, per site) ---------- */
function clearModal() {
  const p = active(); if (!p) return;
  const cur = curTab();
  let host = '';
  try { host = cur && /^https?:/.test(cur.url) ? new URL(cur.url).hostname : ''; } catch {}
  const item = (label, sub, fn, danger) => h('button', { class: 'btn' + (danger ? ' danger' : ''), style: 'flex-direction:column;align-items:flex-start;gap:2px;text-align:left', onclick: fn }, h('span', {}, label), h('span', { class: 'hint' }, sub));
  openModal(`Clear - ${p.name}`, h('div', { class: 'stack' },
    host ? item('This site only', `Cookies and site data of ${host}`, async () => { await tn.invoke('clear:site', cur.id); closeModal(); toast('Site data cleared'); }) : null,
    item('History and cache', `Only for the account "${p.name}"`, async () => { await clearData(p.id, 'history', 'History and cache cleared'); closeModal(); }),
    item('Sign out of all sites', `Only for the account "${p.name}"`, async () => { if (await ask(`Sign out of every site in "${p.name}"?`, 'Sign out')) { await clearData(p.id, 'logins', 'Signed out'); closeModal(); } }),
    item('Everything', 'History, cache, logins and site data of this account', async () => { if (await ask(`Erase everything in "${p.name}"?`, 'Erase', true)) { await clearData(p.id, 'everything', 'Everything erased'); closeModal(); } }, true),
    h('p', { class: 'hint' }, 'Other accounts are never touched.')));
}

/* ---------- settings ---------- */
const updText = () => {
  const u = S.update;
  if (u.state === 'checking') return 'Checking for updates...';
  if (u.state === 'downloading') return `Downloading version ${u.version} (${u.percent}%)`;
  if (u.state === 'ready') return `Version ${u.version} is ready to install.`;
  if (u.state === 'available') return `Version ${u.version} is available on GitHub.`;
  if (u.state === 'none') return 'You are on the latest version.';
  if (u.state === 'error') return 'Could not check for updates: ' + (u.error || 'unknown error');
  return 'Tabnest checks for updates by itself when it starts.';
};
function settingsModal(tab = 'general') {
  const body = h('div');
  const head = h('div', { class: 'tabsrow' });
  const sections = { general: 'General', email: 'Email login', linked: 'Linked accounts', security: 'Security', downloads: 'Downloads', bin: 'Recycle bin', updates: 'Updates', privacy: 'Privacy and data', extensions: 'Extensions', about: 'About' };
  const show = async t => {
    tab = t;
    head.replaceChildren(...Object.entries(sections).map(([k, l]) => h('button', { class: k === t ? 'on' : '', onclick: () => show(k) }, l)));
    body.replaceChildren(await sectionBody(t));
  };
  openModal('Settings', h('div', {}, head, body), true);
  show(tab);
}
async function sectionBody(t) {
  if (t === 'email') {
    const list = await tn.invoke('email:list') || [];
    const email = h('input', { class: 'text', type: 'email', placeholder: 'Email, e.g. name@gmail.com', spellcheck: 'false', autocomplete: 'off' });
    const pass = h('input', { class: 'text', type: 'password', placeholder: 'Password (optional, kept encrypted on this computer)', autocomplete: 'off' });
    const add = async () => {
      if (!email.value.trim()) return email.focus();
      const r = await tn.invoke('email:add', email.value, pass.value);
      if (r === 'bad') return toast('That is not a valid email');
      if (r === 'dup') return toast('This email is already saved');
      toast(pass.value ? 'Saved. Logging in for you...' : 'Saved. Log in inside the new window'); show2('email');
    };
    const sites = PLATFORMS.filter(p => !['other', 'google'].includes(p[0]));
    const rows = list.map(x => {
      const site = h('select', {}, sites.map(([k, l]) => h('option', { value: k }, l))); site.value = 'tiktok';
      const nm = h('input', { class: 'text', placeholder: 'Account name', maxlength: '24' });
      const made = S.profiles.filter(p => p.notes === `From ${x.email}`);
      return h('div', { class: 'stack card emailcard' },
        h('div', { class: 'server' },
          h('div', { class: 'grow' }, h('b', {}, x.email), h('div', { class: 'hint' }, `${x.hasProfile ? (x.signedIn ? 'Logged in' : 'Not logged in') : 'Login data was removed'} | ${x.hasPass ? 'password saved' : 'no password saved'}`)),
          h('button', { class: 'btn', onclick: async () => { const r = await tn.invoke('email:login', x.id); if (r === 'gone') toast('Delete this email and add it again'); else toast(x.hasPass ? 'Opening Google and typing your login...' : 'Log in inside the new window'); } }, x.signedIn ? 'Open' : 'Log in'),
          h('button', { class: 'btn', title: 'Change the saved password', onclick: async () => {
            const box = h('input', { class: 'text', type: 'password', placeholder: 'New password (empty removes it)' });
            openModal('Password for ' + x.email, h('div', { class: 'stack' }, box, h('button', { class: 'btn primary', onclick: async () => { await tn.invoke('email:pass', x.id, box.value); closeModal(); toast('Saved'); show2('email'); } }, 'Save')));
            setTimeout(() => box.focus(), 40);
          } }, 'Password'),
          h('button', { class: 'btn danger', title: 'Delete this email', onclick: async () => {
            if (await ask(`Delete \"${x.email}\"? Its Google login is erased and moves to the recycle bin.`, 'Delete', true)) { await tn.invoke('email:remove', x.id, true); show2('email'); }
          } }, ic('trash', 14))),
        h('div', { class: 'row' }, site, nm, h('button', { class: 'btn primary', title: 'Opens the site with this Google login ready, press Continue with Google', onclick: async () => {
          const r = await tn.invoke('email:account', x.id, site.value, nm.value);
          if (r === 'ok') { toast('Press \"Continue with Google\" in the new window'); show2('email'); } else toast('Could not open. Log in to this email first');
        } }, 'Continue with Google')),
        ...made.map(p => h('div', { class: 'row' }, h('span', { class: 'grow' }, `${p.name} (${platLabel(p.type)})`),
          h('button', { class: 'btn', onclick: () => tn.invoke('link:login', p.id) }, 'Open'),
          h('button', { class: 'btn danger', title: 'Delete this account', onclick: async () => { if (await ask(`Delete \"${p.name}\"? It goes to the recycle bin.`, 'Delete', true)) { await tn.invoke('profile:delete', p.id); show2('email'); } } }, ic('trash', 14)))));
    });
    return h('div', { class: 'stack' },
      h('p', { class: 'hint' }, 'Save all your emails here. Each one keeps its own Google login. Log in with the email and password, or open any site with \"Continue with Google\". Delete removes the email, or an account made from it.'),
      ...(rows.length ? rows : [h('p', { class: 'hint' }, 'No email yet.')]),
      h('div', { class: 'stack' }, email, pass, h('button', { class: 'btn primary', onclick: add }, 'Save email and log in')));
  }
  if (t === 'linked') {
    const list = await tn.invoke('link:list') || [];
    const sel = h('select', {}, PLATFORMS.filter(p => p[0] !== 'other').map(([k, l]) => h('option', { value: k }, l)));
    sel.value = 'tiktok';
    const name = h('input', { class: 'text', placeholder: 'Name, e.g. Tanim', maxlength: '24' });
    const add = async () => {
      if (!name.value.trim()) return name.focus();
      if (await tn.invoke('link:add', sel.value, name.value) === 'ok') { toast('Log in inside the new window'); show2('linked'); }
    };
    return h('div', { class: 'stack' },
      h('p', { class: 'hint' }, 'You type your email and password on the real website. Tabnest keeps the login session, not your password.'),
      ...(list.length ? list.map(x => h('div', { class: 'server' },
        h('div', { class: 'grow' }, h('b', {}, x.name), h('div', { class: 'hint' }, `${platLabel(x.type)} | ${x.signedIn ? 'Logged in' : 'Not logged in'}`)),
        h('button', { class: 'btn', onclick: () => tn.invoke('link:login', x.id) }, x.signedIn ? 'Open' : 'Log in'),
        x.signedIn ? h('button', { class: 'btn', onclick: async () => { if (await ask(`Log out "${x.name}"?`, 'Log out')) await tn.invoke('link:logout', x.id); show2('linked'); } }, 'Log out') : null,
        h('button', { class: 'btn danger', title: 'Remove', onclick: async () => { if (await ask(`Move "${x.name}" to the recycle bin?`, 'Move to bin', true)) await tn.invoke('profile:delete', x.id); show2('linked'); } }, ic('trash', 14))))
        : [h('p', { class: 'hint' }, 'No linked account yet.')]),
      h('div', { class: 'row' }, sel, name, h('button', { class: 'btn primary', onclick: add }, 'Link')),
      h('button', { class: 'btn', onclick: () => show2('linked') }, 'Refresh status'), (() => { const box = h('textarea', { class: 'text uabox', rows: '3', placeholder: 'Import many, one per line: facebook, My page' }); return h('div', { class: 'stack' }, box, h('button', { class: 'btn', onclick: async () => { const n = await tn.invoke('link:import', box.value); toast(`${n} accounts imported. Open each one to log in`); show2('linked'); } }, 'Import accounts')); })());
  }
  if (t === 'general') {
    const toggle = h('input', { type: 'checkbox', checked: S.settings.clearOnExit });
    toggle.addEventListener('change', () => tn.invoke('settings:set', 'clearOnExit', toggle.checked));
    const gpu = h('input', { type: 'checkbox', checked: S.settings.gpu });
    gpu.addEventListener('change', () => { tn.invoke('settings:set', 'gpu', gpu.checked); toast('Restart Tabnest to apply'); });
    const eng = h('select', {}, S.engines.map(e => h('option', { value: e.key }, e.name)));
    eng.value = S.settings.engine;
    eng.addEventListener('change', () => tn.invoke('settings:set', 'engine', eng.value));
    const dev = h('select', {}, h('option', { value: 'auto' }, 'Auto (the account user agent)'), h('option', { value: 'android' }, 'Android phone'), h('option', { value: 'iphone' }, 'iPhone'), h('option', { value: 'desktop' }, 'Computer'));
    dev.value = S.settings.appDevice;
    dev.addEventListener('change', () => tn.invoke('settings:set', 'appDevice', dev.value));
    return h('div', { class: 'stack' },
      h('div', { class: 'field' }, h('label', {}, 'Search engine'), eng),
      h('div', { class: 'field' }, h('label', {}, 'Apps open as'), dev),
      h('label', { class: 'row' }, toggle, 'Erase everything when I close Tabnest'),
      h('label', { class: 'row' }, gpu, 'Use graphics acceleration (turn off if the window is blank, restart needed)'),
      h('p', { class: 'hint' }, 'Apps open inside Tabnest, under the user agent of the account you pick. Auto uses that user agent exactly: a phone user agent gives the phone layout, a computer user agent gives the full computer page. New tabs open in their own small window.'));
  }
  if (t === 'security') {
    const check = (key, label) => { const c = h('input', { type: 'checkbox', checked: S.settings[key] }); c.addEventListener('change', () => tn.invoke('settings:set', key, c.checked)); return h('label', { class: 'row' }, c, label); };
    const old = h('input', { class: 'text', type: 'password', placeholder: 'Current PIN' });
    const pin = h('input', { class: 'text', type: 'password', placeholder: 'New PIN (4 or more characters)', maxlength: '32' });
    const setPin = async value => {
      const r = await tn.invoke('lock:set', value, old.value);
      if (r === 'ok') { toast(value ? 'PIN saved' : 'Lock removed'); show2('security'); }
      else toast(r === 'wrong' ? 'Current PIN is wrong' : 'PIN is too short');
    };
    const auto = h('select', {}, [[0, 'Never'], [5, 'After 5 minutes idle'], [15, 'After 15 minutes idle'], [30, 'After 30 minutes idle']].map(([v, l]) => h('option', { value: v }, l)));
    auto.value = S.settings.autoLock;
    auto.addEventListener('change', () => tn.invoke('settings:set', 'autoLock', Number(auto.value)));
    return h('div', { class: 'stack' },
      check('httpsOnly', 'Always use secure (https) connections'),
      check('blockTrackers', `Block common ads and trackers (${S.blocked || 0} blocked this session)`),
      check('secureDns', 'Encrypted DNS (hides site lookups from your network)'),
      h('p', { class: 'hint' }, 'Trackers blocking also removes tracking tags from links and asks sites not to track you. No browser can make you impossible to track.'),
      h('p', { class: 'hint' }, 'Camera, microphone, location and notification requests from websites are refused.'),
      h('div', { class: 'sep' }), h('b', {}, 'App lock'),
      S.hasPin ? old : null, pin,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => pin.value ? setPin(pin.value) : pin.focus() }, S.hasPin ? 'Change PIN' : 'Set PIN'),
        S.hasPin ? h('button', { class: 'btn danger', onclick: () => setPin('') }, 'Remove lock') : null),
      h('div', { class: 'field' }, h('label', {}, 'Lock automatically'), auto),
      h('p', { class: 'hint' }, 'The lock keeps other people out of the app window. It does not encrypt files on the disk.'));
  }
  if (t === 'downloads') {
    const list = await tn.invoke('downloads:list');
    return h('div', { class: 'stack' }, list.length ? list.map(d => h('div', { class: 'row sp' }, h('span', { class: 'hint' }, `${d.name} (${d.state})`),
      d.state === 'completed' ? h('button', { class: 'btn', onclick: () => tn.invoke('downloads:show', d.id) }, 'Show') : null)) : h('p', { class: 'hint' }, 'No downloads since Tabnest started.'));
  }
  if (t === 'bin') {
    const list = await tn.invoke('trash:list');
    const KIND = { account: 'Account', app: 'App', bookmark: 'Bookmark', server: 'VPN server', history: 'History' };
    return h('div', { class: 'stack' },
      h('p', { class: 'hint' }, 'Deleted items wait here. "Delete forever" removes them, and the logins of deleted accounts, from this computer.'),
      ...(list.length ? list.map(x => h('div', { class: 'server' },
        h('div', { class: 'grow' }, h('b', {}, x.name), h('div', { class: 'hint' }, `${KIND[x.kind]} | ${new Date(x.time).toLocaleString()}`)),
        h('button', { class: 'btn', onclick: async () => { const r = await tn.invoke('trash:restore', x.id); if (r === 'account') toast('Restore its account first'); show2('bin'); } }, 'Restore'),
        h('button', { class: 'btn danger', onclick: async () => { if (await ask(`Delete "${x.name}" forever?`, 'Delete forever', true)) await tn.invoke('trash:purge', x.id); show2('bin'); } }, 'Delete forever')))
        : [h('p', { class: 'hint' }, 'The bin is empty.')]),
      list.length ? h('button', { class: 'btn danger', onclick: async () => { if (await ask('Delete everything in the bin forever?', 'Empty bin', true)) await tn.invoke('trash:purge', ''); show2('bin'); } }, 'Empty bin') : null);
  }
  if (t === 'updates') {
    const u = S.update;
    const status = h('p', { id: 'updStatus', class: 'hint' }, updText());
    return h('div', { class: 'stack' },
      h('div', {}, `Installed version: ${niceVersion()}`), status,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => tn.invoke('update:check') }, 'Check for updates'),
        u.state === 'ready' ? h('button', { class: 'btn', onclick: () => tn.invoke('update:install') }, 'Restart to update') : null,
        h('button', { class: 'btn', onclick: () => tn.invoke('update:open') }, 'Open GitHub releases')),
      h('p', { class: 'hint' }, u.auto
        ? 'Updates download in the background. When one is ready you get a notification and a button here to restart. It also installs by itself the next time you close Tabnest.'
        : 'This copy cannot update itself (portable build). When a new version exists you get a notification, then download it from GitHub.'));
  }
  if (t === 'privacy') {
    const p = active();
    const scope = h('select', {}, p ? h('option', { value: p.id }, `Account: ${p.name}`) : null, h('option', { value: 'all' }, 'All accounts'));
    const hist = p ? await tn.invoke('history:list', p.id) : [];
    return h('div', { class: 'stack' },
      h('label', {}, 'Clear data for'), scope,
      h('button', { class: 'btn', onclick: async () => { await clearData(scope.value, 'history', 'History and cache cleared'); } }, 'Clear history and cache'),
      h('button', { class: 'btn', onclick: async () => { if (await ask('Sign out of every site?', 'Sign out')) await clearData(scope.value, 'logins', 'Signed out'); } }, 'Sign out of all sites'),
      h('button', { class: 'btn danger', onclick: async () => { if (await ask('Erase history, logins and site data?', 'Erase', true)) await clearData(scope.value, 'everything', 'Everything erased'); } }, 'Erase everything'),
      h('p', { class: 'hint' }, 'Data stays on this computer. Websites you sign in to still keep their own records on their servers.'),
      hist.length ? h('label', {}, 'Recent history') : null,
      hist.length ? h('div', { class: 'hist' }, hist.slice(0, 50).map(i => h('div', { class: 'row' },
        h('button', { class: 'grow', title: i.url, onclick: async () => { closeModal(); await tn.invoke('tab:new', i.url); } }, i.title),
        h('button', { title: 'Move to bin', onclick: async () => { await tn.invoke('history:remove', p.id, i.url); show2('privacy'); } }, ic('trash', 13))))) : null,
      hist.length ? h('button', { class: 'btn', onclick: async () => { await tn.invoke('history:remove', p.id, ''); show2('privacy'); } }, 'Move all history to bin') : null,
      h('div', { class: 'sep' }),
      h('button', { class: 'btn danger', onclick: async () => { if (await ask('Move all accounts, apps, bookmarks and servers to the recycle bin?', 'Move all', true)) { await tn.invoke('data:binAll'); show2('bin'); } } }, 'Move all my data to bin'));
  }
  if (t === 'extensions') {
    return h('div', { class: 'stack' },
      h('p', { class: 'hint' }, 'Add an unpacked Chrome extension folder (it must contain manifest.json). Toolbar buttons and popups are not supported, only extensions that work inside pages. Restart after removing one.'),
      ...S.extensions.map(p => h('div', { class: 'row sp' }, h('span', { class: 'hint', style: 'overflow:hidden;text-overflow:ellipsis', title: p }, p), h('button', { class: 'btn', onclick: async () => { await tn.invoke('ext:remove', p); show2('extensions'); } }, 'Remove'))),
      h('button', { class: 'btn primary', onclick: async () => {
        const r = await tn.invoke('ext:add');
        if (r) toast(r === 'ok' ? 'Extension added. Reload your tabs.' : 'Not a valid extension folder');
        show2('extensions');
      } }, 'Add extension folder'));
  }
  return h('div', { class: 'stack' },
    h('p', { style: 'margin:0' }, `Tabnest ${niceVersion()}`),
    h('p', { class: 'hint' }, 'Security: the app UI runs sandboxed with no Node access, only a fixed list of messages can reach the main process, websites cannot open non-web addresses, every account has its own isolated storage, and proxy passwords are stored encrypted by your operating system.'));
}
function show2(t) { closeModal(); settingsModal(t); }

/* ---------- Play ---------- */
function playTargets() {
  const all = S.play.tiles.map(t => t.id);
  return ui.target === 'all' ? all : all.filter(id => ui.selected.has(id));
}
function addVideosModal() {
  if (!S.profiles.length) { toast('Add an account first'); return profileModal(); }
  const left = S.play.max - S.play.tiles.length;
  if (left <= 0) return toast(`The list is full (${S.play.max})`);
  const acc = ui.playAcc || S.activeProfileId || S.profiles[0].id;
  const ta = h('textarea', { class: 'text', placeholder: 'Paste video links, one per line', spellcheck: 'false' });
  const go = async () => {
    const urls = ta.value.split(/\s*\n\s*/).map(s => s.trim()).filter(Boolean);
    if (!urls.length) return ta.focus();
    const r = await tn.invoke('play:add', acc, urls);
    if (r.error === 'mismatch') return toast('Clear the current videos before using another account');
    if (!r.added) return toast(r.skipped ? 'Those links are already in the list' : 'No valid links found');
    closeModal(); toast(`${r.added} added${r.skipped ? `, ${r.skipped} repeated link skipped` : ''}${r.full ? ' (list full)' : ''}`);
  };
  openModal('Add videos', h('div', { class: 'stack' },
    h('p', { class: 'hint' }, `Account: ${(S.profiles.find(p => p.id === acc) || {}).name}. You can add ${left} more. Videos load as you scroll to them.`),
    ta, h('button', { class: 'btn primary', onclick: go }, 'Add')));
  setTimeout(() => ta.focus(), 40);
}

/* ---------- Play: Setup first, then Add video ---------- */
// The connection and identity of the account the videos run under: user agent, language, VPN, proxy and MAC address.
function setupForm(pid, label, done) {
  const p = S.profiles.find(x => x.id === pid);
  if (!p) return h('p', { class: 'hint' }, 'Account not found.');
  const ua = uaField(p.ua), lang = langField(p.lang), px = proxyField(p.proxy, p.id), vpn = serverSelect(p.vpnId);
  const save = async () => {
    const proxy = px.get();
    const r = await tn.invoke('profile:save', p.id, { name: p.name, type: p.type, color: p.color, notes: p.notes, ua: ua.get(), lang: lang.get(), proxy, vpnId: vpn.value });
    if (PROXY_ERR[r]) return toast(PROXY_ERR[r]);
    if (r !== 'ok') return toast('Could not save');
    const server = S.vpn.servers.find(v => v.id === vpn.value);
    done({ ua: ua.get(), net: proxy.line ? 'Own proxy' : server ? `VPN: ${server.name}` : 'Normal connection' });
  };
  return h('div', { class: 'stack' }, ...ua.nodes, lang.node,
    h('div', { class: 'field' }, h('label', {}, 'VPN server'), vpn),
    h('div', { class: 'field' }, h('label', {}, 'IP proxy'), px.node),
    macField(),
    h('button', { class: 'btn primary big', onclick: save }, label));
}
const wizSteps = step => h('div', { class: 'steps' },
  h('span', { class: 'st ' + (step === 'setup' ? 'on' : 'done') }, h('b', {}, step === 'setup' ? '1' : ic('check', 12)), 'Setup'), h('i', {}),
  h('span', { class: 'st' + (step === 'add' ? ' on' : '') }, h('b', {}, '2'), 'Add video'));
function buildWizard() {
  const step = ui.playStep === 'add' ? 'add' : 'setup', wrap = h('div', { class: 'wiz' }, wizSteps(step));
  if (!S.profiles.length) {
    wrap.append(h('div', { class: 'bigicon' }, ic('grid', 34)), h('h2', {}, 'Play Video'), h('p', { class: 'hint' }, 'Add an account first. The videos run under its logins, user agent and connection.'),
      h('button', { class: 'btn primary big', onclick: () => profileModal() }, 'New account'));
    return wrap;
  }
  const acc = h('select', {}, S.profiles.map(p => h('option', { value: p.id }, `${p.name} (${platLabel(p.type)})`)));
  acc.value = ui.playAcc;
  acc.onchange = () => { ui.playAcc = acc.value; ui.wizKey = ''; renderPlay(); };
  const accField = h('div', { class: 'field' }, h('label', {}, 'Account'), acc);
  if (step === 'setup') {
    wrap.append(h('h2', {}, 'Setup'),
      h('p', { class: 'hint' }, 'Set up how the videos open: user agent, language, VPN or proxy, and MAC address. The size of the videos stays as it is on a big screen. Press Next when it is ready, then add the video links.'),
      accField,
      setupForm(ui.playAcc, 'Next', info => { ui.playSummary = info; ui.playStep = 'add'; ui.wizKey = ''; renderPlay(); }));
    wrap.querySelector('.btn.primary.big').append(ic('chevR', 16));
    return wrap;
  }
  const p = S.profiles.find(x => x.id === ui.playAcc), sum = ui.playSummary;
  const ta = h('textarea', { class: 'text', placeholder: 'Paste video links here, one per line', spellcheck: 'false' });
  const go = async () => {
    const urls = ta.value.split(/\s*\n\s*/).map(x => x.trim()).filter(Boolean);
    if (!urls.length) return ta.focus();
    const r = await tn.invoke('play:add', ui.playAcc, urls);
    if (r.error === 'mismatch') return toast('Clear the current videos before using another account');
    if (!r.added) return toast('No valid links found');
    toast(`${r.added} added${r.full ? ' (list full)' : ''}`);
  };
  wrap.append(h('h2', {}, 'Add video'),
    h('p', { class: 'hint' }, 'Paste the links of the videos. They load as you scroll to them, under the setup you just made.'),
    h('div', { class: 'chips' },
      h('span', { class: 'chip' }, `Account: ${p ? p.name : '-'}`),
      h('span', { class: 'chip' }, uaLabel(sum ? sum.ua : p && p.ua)),
      h('span', { class: 'chip' }, sum ? sum.net : p && p.proxy ? 'Own proxy' : p && p.vpnId ? 'VPN server' : 'Normal connection')),
    ta,
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { ui.playStep = 'setup'; ui.wizKey = ''; renderPlay(); } }, ic('chevL', 16), 'Setup'), h('span', { class: 'grow' }),
      h('button', { class: 'btn primary big', onclick: go }, ic('plus', 16), 'Add video')),
    h('div', { class: 'sep' }), h('p', { class: 'hint' }, 'Or open a feed that keeps playing new videos:'),
    h('div', { class: 'feeds' }, FEED_BTN.map(([k, label]) => h('button', { class: 'feedbtn', title: `Open ${label} feed`, 'aria-label': `Open ${label} feed`, onclick: () => openFeed(k) }, BR ? BR.brandIcon(k, 34) : label))));
  setTimeout(() => ta.focus(), 40);
  return wrap;
}
// Built once and left alone, so nothing a person is typing is lost when the screen refreshes.
function renderWizard(stage) {
  const key = `${ui.playStep}|${ui.playAcc}|${S.profiles.length}`;
  if (!ui.wiz || ui.wizKey !== key || ui.lastMode !== 'play' || stage.firstChild !== ui.wiz) {
    ui.wizKey = key; ui.wiz = buildWizard();
    stage.className = 'stage wizmode'; stage.style.gridTemplateColumns = ''; stage.style.gridAutoRows = '';
    stage.replaceChildren(ui.wiz);
  }
}
const FEEDS = { tiktok: 'https://www.tiktok.com/foryou', youtube: 'https://www.youtube.com/shorts', facebook: 'https://www.facebook.com/reel/', instagram: 'https://www.instagram.com/reels/' };
const SIZES = { xs: 170, s: 210, m: 270, l: 360 };
async function openFeed(key) {
  if (!S.profiles.length) { toast('Add an account first'); return profileModal(); }
  const r = await tn.invoke('play:add', ui.playAcc || S.activeProfileId || S.profiles[0].id, [FEEDS[key]], true);
  if (r.error === 'mismatch') toast('Clear the current videos before using another account');
}
let rectRaf = 0;
function sendRects() {
  cancelAnimationFrame(rectRaf);
  rectRaf = requestAnimationFrame(() => {
    if (!S || S.mode !== 'play') return;
    // Video pages are drawn above the app, so only tiles fully inside the stage are shown.
    const box = $('#stage').getBoundingClientRect();
    const rects = [...document.querySelectorAll('.tbody')].map(el => {
      const r = el.getBoundingClientRect(), inside = r.width > 0 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      return { id: el.dataset.id, x: r.left, y: r.top, w: inside ? r.width : 0, h: inside ? r.height : 0 };
    });
    tn.invoke('play:layout', rects);
  });
}
// Enlarge one video: it opens big with its own address bar so it can be fixed, and the others wait.
function expandBig(id) { ui.bigScroll = $('#stage').scrollTop; ui.big = id; ui.urlEdit = false; renderPlay(); sendRects(); }
function collapseBig() { ui.big = null; ui.urlEdit = false; ui.restore = ui.bigScroll || 0; renderPlay(); sendRects(); }
function bigBar(t, host) {
  const go = async inp => {
    const ok = await tn.invoke('play:go', t.id, inp.value);
    if (!ok) return toast('That is not a valid web link');
    ui.urlEdit = false; inp.blur();
  };
  const inp = h('input', { class: 'bigurl', value: ui.urlEdit ? ui.urlDraft : t.url, spellcheck: 'false', autocomplete: 'off', placeholder: 'Wrong video? Paste the right link and press Enter', title: t.url });
  inp.addEventListener('focus', () => { ui.urlEdit = true; ui.urlDraft = inp.value; inp.select(); });
  inp.addEventListener('input', () => { ui.urlDraft = inp.value; });
  inp.addEventListener('blur', () => { ui.urlEdit = false; setTimeout(() => { if (S && S.mode === 'play') renderPlay(); }, 0); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') go(inp);
    else if (e.key === 'Escape') { e.stopPropagation(); inp.value = t.url; inp.blur(); }
  });
  const pill = h('button', { class: 'back', title: 'Back to all videos (Esc)', onclick: collapseBig }, ic('back', 15), h('span', {}, 'All videos'));
  return h('div', { class: 'thead bar' }, pill, brandBadge(t.url, 20),
    h('button', { title: 'Back', disabled: !t.canBack, onclick: () => tn.invoke('play:nav', t.id, 'back') }, ic('chevL', 16)),
    h('button', { title: 'Forward', disabled: !t.canForward, onclick: () => tn.invoke('play:nav', t.id, 'forward') }, ic('chevR', 16)),
    h('button', { title: 'Reload', onclick: () => tn.invoke('play:ctl', 'reload', [t.id]) }, ic('reload', 14)),
    inp,
    h('button', { title: 'Play / pause', onclick: () => tn.invoke('play:ctl', 'toggle', [t.id]) }, ic('play', 13)),
    h('button', { title: t.muted ? 'Unmute' : 'Mute', onclick: () => tn.invoke('play:ctl', t.muted ? 'unmute' : 'mute', [t.id]) }, ic(t.muted ? 'mute' : 'volume', 15)),
    h('button', { title: 'Remove this video', onclick: () => tn.invoke('play:remove', t.id) }, ic('close', 15)));
}
function renderPlay() {
  // while a link is being typed in the enlarged video, the screen is left alone so the typing is not lost
  if (ui.big && document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('bigurl')) return;
  const P = S.play, tiles = P.tiles, stage = $('#stage');
  ui.selected = new Set([...ui.selected].filter(id => tiles.some(t => t.id === id)));
  // account choice is fixed while videos are running
  const accSel = $('#playAcc');
  if (!ui.playAcc || !S.profiles.some(p => p.id === ui.playAcc)) ui.playAcc = P.profileId || S.activeProfileId || (S.profiles[0] && S.profiles[0].id) || null;
  if (P.profileId) ui.playAcc = P.profileId;
  // rebuilt only when the accounts change, so an open list does not close by itself
  const accSig = JSON.stringify(S.profiles.map(p => [p.id, p.name, p.type]));
  if (accSel.dataset.sig !== accSig) { accSel.dataset.sig = accSig; accSel.replaceChildren(...S.profiles.map(p => h('option', { value: p.id }, `${p.name} (${platLabel(p.type)})`))); }
  if (ui.playAcc) accSel.value = ui.playAcc;
  $('#playMobile').checked = P.mobile;
  for (const b of $('#playTarget').children) b.classList.toggle('on', b.dataset.t === ui.target);
  $('#selCount').textContent = ui.selected.size;
  $('#playCount').textContent = `${tiles.length} videos | ${P.live} loaded (max ${P.limit})`;
  $('#playAdd').disabled = tiles.length >= P.max;
  $('#playClear').disabled = !tiles.length;
  const keep = stage.scrollTop;
  $('#playSelAll').disabled = !tiles.length;
  $('#playbar').classList.toggle('hidden', !tiles.length); // before the first video the Setup / Add video steps are shown instead
  const pr = S.profiles.find(p => p.id === ui.playAcc);
  if (pr && ![barUA.br, barUA.os].includes(document.activeElement)) {
    barUA.str.value = pr.ua || ''; // the Update button works on what the account really uses
    if (barUA.last !== (pr.ua || '')) { barUA.last = pr.ua || ''; barUA.sync(pr.ua); barUA.br.title = barUA.os.title = pr.ua || 'Default computer browser'; }
  }

  if (!tiles.some(t => t.id === ui.big)) ui.big = null;
  if ((ui.focusSent || null) !== ui.big) { ui.focusSent = ui.big; tn.invoke('play:focus', ui.big); }
  if (!tiles.length) return renderWizard(stage);
  const height = stage.clientHeight - 24;
  let width = SIZES[ui.size] || SIZES.m, cols = 0;
  if (ui.size === 'fit' || !SIZES[ui.size]) { // every video the same size, filling the width with no gap on the side
    const avail = Math.max(200, stage.clientWidth - 24);
    cols = Math.max(1, Math.min(tiles.length, Math.round(avail / (SIZES.m + 8))));
    width = Math.floor((avail - (cols - 1) * 8) / cols);
  }
  stage.className = 'stage sz-' + ui.size + (ui.big ? ' one' : '');
  stage.style.gridTemplateColumns = ui.big ? (P.mobile ? 'minmax(0,520px)' : 'minmax(0,1fr)') : (cols ? `repeat(${cols},${width}px)` : `repeat(auto-fill,${width}px)`);
  stage.style.gridAutoRows = `${Math.max(160, ui.big ? height : Math.min(height, Math.round(width * 1.6) + 30))}px`;
  stage.replaceChildren(...tiles.map((t, i) => {
    const sel = ui.selected.has(t.id);
    let host = t.url; try { host = new URL(t.url).hostname.replace(/^www\./, ''); } catch {}
    const toggle = () => { if (sel) ui.selected.delete(t.id); else ui.selected.add(t.id); renderPlay(); };
    const big = ui.big === t.id;
    const head = big ? bigBar(t, host) : h('div', { class: 'thead', onclick: toggle, title: t.url },
      h('button', { class: 'pick', title: 'Select', 'aria-label': 'Select video' }, sel ? ic('check', 11) : null),
      brandBadge(t.url, 18),
      h('span', { class: 'tt' }, `${i + 1}. ${t.title || host}`),
      h('button', { class: 'b-play', title: 'Play / pause', onclick: e => { e.stopPropagation(); tn.invoke('play:ctl', 'toggle', [t.id]); } }, ic('play', 12)),
      h('button', { class: 'b-reload', title: 'Reload', onclick: e => { e.stopPropagation(); tn.invoke('play:ctl', 'reload', [t.id]); } }, ic('reload', 13)),
      h('button', { title: t.muted ? 'Unmute' : 'Mute', onclick: e => { e.stopPropagation(); tn.invoke('play:ctl', t.muted ? 'unmute' : 'mute', [t.id]); } }, ic(t.muted ? 'mute' : 'volume', 14)),
      h('button', { class: 'expand', title: 'Open bigger to control or fix it', onclick: e => { e.stopPropagation(); expandBig(t.id); } }, ic('expand', 14)),
      h('button', { title: 'Remove', onclick: e => { e.stopPropagation(); tn.invoke('play:remove', t.id); } }, ic('close', 14)));
    const ph = t.loading ? h('span', { class: 'spin' }) : h('div', { class: 'ph' }, brandBadge(t.url, 44), h('span', {}, t.live ? host : `${host} - loads when shown`));
    return h('div', { class: 'tile' + (sel ? ' sel' : '') + (big ? ' big' : '') + (ui.big && !big ? ' away' : ''), 'data-id': t.id }, head,
      h('div', { class: 'tbody', 'data-id': t.id }, ph));
  }));
  stage.scrollTop = ui.big ? 0 : (ui.restore != null ? ui.restore : keep);
  ui.restore = null;
}

/* ---------- main render ---------- */
function renderSide() {
  const p = active();
  document.documentElement.style.setProperty('--accent', p ? p.color : COLORS[0]);
  $('#version').textContent = 'v' + niceVersion();
  $('#profiles').replaceChildren(...S.profiles.map(pr => h('div', { class: 'pwrap' + (pr.id === S.activeProfileId && S.mode === 'browse' ? ' active' : ''), style: `--pc:${pr.color}` },
    h('button', { class: 'pmain', title: pr.name, onclick: () => tn.invoke('profile:select', pr.id) },
      h('span', { class: 'avatar', style: `background:${pr.color}` }, pr.name.trim().charAt(0).toUpperCase() || '?'),
      h('span', { class: 'ptext' }, h('span', { class: 'pname' }, pr.name), h('span', { class: 'psub' }, platLabel(pr.type))),
      S.counts[pr.id] ? h('span', { class: 'count' }, S.counts[pr.id]) : null),
    h('button', { class: 'more', title: 'Update browser version', onclick: async () => {
      if (!pr.ua) return toast('The default browser updates together with the app');
      const r = await tn.invoke('ua:update', pr.ua).catch(() => null);
      if (!r) return toast('Could not update');
      if (!r.changed) return toast('Already the newest version');
      if (await tn.invoke('play:ua', pr.id, r.ua)) toast(`${pr.name}: updated to the newest version`);
    } }, ic('update', 15)),
    h('button', { class: 'more', title: 'Delete account', onclick: async () => { if (await ask(`Delete "${pr.name}"? It goes to the recycle bin.`, 'Delete', true)) await tn.invoke('profile:delete', pr.id); } }, ic('trash', 15)),
    h('button', { class: 'more', title: 'Account settings', onclick: () => profileModal(pr) }, ic('gear', 15)))));
  for (const [id, mname, icon, label] of [['#navNew', null, 'plus', 'New'], ['#navPlay', 'play', 'play', 'Play Video'], ['#navApp', 'app', 'phone', 'Apps'], ['#navWeb', 'web', 'globe', 'Web'], ['#navVpn', 'vpn', 'shield', 'VPN']]) {
    const nav = $(id);
    nav.classList.toggle('active', !!mname && S.mode === mname);
    nav.replaceChildren(ic(icon, 18), h('span', {}, label));
  }
  $('#navVpn').classList.toggle('on', !!S.vpn.active);
  $('#lockBtn').classList.toggle('hidden', !S.hasPin);
  const up = $('#update'), u = S.update;
  const show = ['downloading', 'ready', 'available'].includes(u.state);
  up.classList.toggle('hidden', !show);
  if (show) {
    if (u.state === 'downloading') up.replaceChildren(h('span', {}, `Update ${u.version} downloading ${u.percent}%`), h('div', { class: 'bar' }, h('i', { style: `width:${u.percent}%` })));
    else if (u.state === 'ready') up.replaceChildren(h('span', {}, `Update ${u.version} is ready`), h('button', { class: 'btn', onclick: () => tn.invoke('update:install') }, 'Restart to update'));
    else up.replaceChildren(h('span', {}, `Update ${u.version} is available`), h('button', { class: 'btn', onclick: () => tn.invoke('update:open') }, 'Download from GitHub'));
  }
  const st = $('#updStatus'); if (st) st.textContent = updText();
}
function renderBrowse() {
  const p = active();
  $('#tabs').replaceChildren(...S.tabs.map(t => h('div', { class: 'tab' + (t.id === S.activeTabId ? ' active' : ''), title: t.title, onclick: () => tn.invoke('tab:select', t.id) },
    t.loading ? h('span', { class: 'spin' }) : (t.favicon ? h('img', { src: t.favicon, alt: '' }) : null),
    h('span', { class: 't' }, t.title),
    t.external ? ic(t.app ? 'grid' : 'external', 13) : null,
    t.external ? h('button', { class: 'x', title: 'Close tab', onclick: e => { e.stopPropagation(); tn.invoke('tab:close', t.id); } }, ic('close', 13)) : null)),
    ...(p ? [h('button', { class: 'plus', title: 'New tab in its own window (Ctrl+T)', onclick: () => tn.invoke('tab:new') }, ic('plus'))] : []));
  const cur = curTab();
  $('#back').disabled = !cur || !cur.canBack;
  $('#forward').disabled = !cur || !cur.canForward;
  $('#reload').disabled = !cur;
  $('#quickClear').disabled = !p;
  $('#device').disabled = !cur;
  $('#device').value = cur ? cur.device : 'desktop';
  $('#lock').replaceChildren(cur && /^https:/.test(cur.url) ? ic('lock', 14) : '');
  $('#star').disabled = !cur || !cur.url;
  $('#star').classList.toggle('on', !!(cur && cur.bookmarked));
  const url = $('#url');
  if (document.activeElement !== url) url.value = cur ? cur.url : '';
  const empty = $('#empty');
  empty.classList.toggle('hidden', !!cur);
  if (!cur) empty.replaceChildren(h('img', { class: 'logo', src: 'icon.png', alt: '' }),
    h('h2', {}, p ? 'Starting...' : 'Add your first account'),
    h('p', { class: 'hint' }, 'An account is a separate browser identity with its own logins, user agent and proxy.'),
    ...(p ? [] : [h('button', { class: 'btn primary big', onclick: () => profileModal() }, 'New account')]));
}
function renderLock() {
  const box = $('#lockscreen'), was = !box.classList.contains('hidden');
  box.classList.toggle('hidden', !S.locked);
  if (!S.locked || was) return;
  if (modalOpen) closeModal();
  const c = $('#confirm'); if (!c.classList.contains('hidden')) c.querySelector('button.btn').click();
  const pin = h('input', { class: 'text', type: 'password', placeholder: 'PIN', maxlength: '32', autocomplete: 'off' });
  const msg = h('p', { class: 'hint' }, 'Enter your PIN to continue');
  const go = async () => {
    const r = await tn.invoke('lock:unlock', pin.value);
    if (r !== 'ok') { msg.textContent = String(r).startsWith('wait') ? `Too many tries. Wait ${String(r).split(':')[1] || 30} seconds.` : 'Wrong PIN'; pin.value = ''; }
  };
  pin.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  box.replaceChildren(h('div', { class: 'lockcard' }, h('div', { class: 'bigicon' }, ic('lock', 32)), h('h2', {}, 'Tabnest is locked'), msg, pin, h('button', { class: 'btn primary big', onclick: go }, 'Unlock')));
  setTimeout(() => pin.focus(), 40);
}
function render() {
  renderLock();
  renderSide();
  const playing = S.mode === 'play';
  $('#browse').classList.toggle('hidden', S.mode !== 'browse');
  $('#play').classList.toggle('hidden', !playing);
  $('#app').classList.toggle('hidden', S.mode !== 'app');
  $('#web').classList.toggle('hidden', S.mode !== 'web');
  $('#vpn').classList.toggle('hidden', S.mode !== 'vpn');
  if (S.mode === 'vpn') updateVpn();
  renderBrowse();
  if (playing) { renderPlay(); sendRects(); }
  if (S.mode === 'app') updateApp();
  if (S.mode === 'web') updateWeb();
  ui.lastMode = S.mode;
}

/* ---------- Apps page: apps open inside Tabnest, under the account's user agent ---------- */
let appBuilt = null, appSig = '', barSig = '';
const APP_DEVS = [['auto', 'Account user agent'], ['android', 'Android phone'], ['iphone', 'iPhone'], ['desktop', 'Computer']];
function buildApp() {
  const acc = h('select', { class: 'dev', title: 'Account used to open the apps' });
  acc.onchange = () => { ui.appAcc = acc.value; appSig = ''; updateApp(); };
  const seg = h('div', { class: 'seg', title: 'Which user agent the apps use' },
    [['auto', 'Account UA'], ['android', 'Android'], ['iphone', 'iPhone'], ['desktop', 'Computer']].map(([v, l]) => h('button', { 'data-v': v, onclick: () => tn.invoke('settings:set', 'appDevice', v) }, l)));
  const note = h('p', { class: 'hint' });
  const grid = h('div', { class: 'appgrid' });
  const closeAll = h('button', { class: 'btn danger', onclick: () => tn.invoke('apps:closeAll') }, ic('close', 14), h('span', {}, 'Close all apps'));
  const viewer = h('div', { class: 'appviewer hidden' });
  const page = h('div', { class: 'page' },
    h('div', { class: 'pagehead' }, h('div', { class: 'bigicon sm' }, ic('phone', 24)), h('div', { class: 'grow' }, h('h2', {}, 'Apps'), h('p', { class: 'hint' }, 'Every app opens inside Tabnest, under the user agent of the account you choose. Add any website as your own app.')),
      h('button', { class: 'btn primary', onclick: addAppModal }, ic('plus', 15), h('span', {}, 'Add app'))),
    h('div', { class: 'appbar' }, h('label', { class: 'hint' }, 'Account'), acc, h('label', { class: 'hint' }, 'Open as'), seg, h('span', { class: 'grow' }), closeAll),
    note, grid,
    h('p', { class: 'hint' }, 'Open apps stay in the bar on top. Press Apps there to come back to this list without closing them. Each app has back, reload, home, zoom, mute and a user agent switch.'));
  $('#app').replaceChildren(viewer, page);
  appBuilt = { acc, seg, note, grid, closeAll, viewer, page };
}
// The bar above an open app: open apps, navigation, user agent, zoom, sound
function drawAppBar(viewer, cur) {
  const btn = (icon, title, fn, off) => h('button', { class: 'icon', title, disabled: off, onclick: fn }, ic(icon, 16));
  const ctl = (a, x) => () => tn.invoke('app:ctl', a, x);
  const chips = S.openApps.map(a => {
    const def = S.apps.find(x => x.key === a.key) || {}, bk = BR && (BR.has(a.key) ? a.key : BR.brandOf(def.url || ''));
    const who = (S.profiles.find(p => p.id === a.pid) || {}).name || '';
    return h('div', { class: 'achip' + (a.id === cur.id ? ' on' : ''), title: `${def.name || a.key} - ${who}`, onclick: () => tn.invoke('app:show', a.id) },
      bk ? BR.brandIcon(bk, 20) : h('span', { class: 'dotico' }, (def.name || '?').slice(0, 1)),
      h('span', { class: 'an' }, def.name || a.key),
      h('button', { class: 'x', title: 'Close this app', onclick: e => { e.stopPropagation(); tn.invoke('tab:close', a.id); } }, ic('close', 12)));
  });
  const dev = h('select', { class: 'dev', title: cur.wide ? 'This app always uses the computer view' : 'User agent of this app', disabled: cur.wide }, APP_DEVS.map(([v, l]) => h('option', { value: v }, l)));
  dev.value = cur.device;
  dev.onchange = () => tn.invoke('app:ctl', 'device', dev.value);
  viewer.replaceChildren(
    h('button', { class: 'btn', title: 'Back to the app list', onclick: () => tn.invoke('app:show', '') }, ic('grid', 15), h('span', {}, 'Apps')),
    h('div', { class: 'achips' }, chips),
    btn('back', 'Back', ctl('back'), !cur.canBack), btn('forward', 'Forward', ctl('forward'), !cur.canForward),
    btn(cur.loading ? 'close' : 'reload', cur.loading ? 'Stop' : 'Reload', ctl(cur.loading ? 'stop' : 'reload')), btn('home', 'App home', ctl('home')),
    dev,
    btn('plus', `Zoom in (${cur.zoom}%)`, ctl('zoom', 'in')), btn('minus', 'Zoom out', ctl('zoom', 'out')),
    btn(cur.muted ? 'mute' : 'volume', cur.muted ? 'Unmute' : 'Mute', ctl('mute')),
    btn('close', 'Close this app', ctl('close')));
}
function updateApp() {
  if (!appBuilt) buildApp();
  const { acc, seg, note, grid, closeAll, viewer, page } = appBuilt;
  const cur = S.openApps.find(a => a.id === S.activeAppId);
  viewer.classList.toggle('hidden', !cur); page.classList.toggle('hidden', !!cur);
  if (cur) {
    const sig = JSON.stringify([S.activeAppId, S.openApps, S.profiles.map(p => p.id + p.name)]);
    if (sig !== barSig) { barSig = sig; drawAppBar(viewer, cur); }
    return;
  }
  barSig = '';
  if (!ui.appAcc || !S.profiles.some(p => p.id === ui.appAcc)) ui.appAcc = S.activeProfileId || (S.profiles[0] && S.profiles[0].id) || null;
  const accSig = S.profiles.map(p => p.id + p.name).join('|');
  if (acc.dataset.sig !== accSig) { acc.dataset.sig = accSig; acc.replaceChildren(...S.profiles.map(p => h('option', { value: p.id }, p.name))); }
  if (ui.appAcc) acc.value = ui.appAcc;
  for (const b of seg.children) b.classList.toggle('on', b.dataset.v === S.settings.appDevice);
  const prof = S.profiles.find(p => p.id === ui.appAcc), pref = S.settings.appDevice;
  note.textContent = pref === 'auto'
    ? `Account user agent: ${prof ? `"${prof.name}"` : 'this account'} opens apps as ${uaLabel(prof && prof.ua)}.`
    : `Apps open as ${APP_DEVS.find(d => d[0] === pref)[1]}, whatever the account user agent is.`;
  closeAll.classList.toggle('hidden', !S.openApps.length);
  const open = k => { const own = (S.apps.find(a => a.key === k) || {}).pid; return S.openApps.find(a => a.key === k && a.pid === (own || ui.appAcc)); };
  const sig = JSON.stringify([ui.appAcc, S.apps.map(a => a.key + a.name), S.openApps.map(a => a.id)]);
  if (sig === appSig) return;
  appSig = sig;
  grid.replaceChildren(...S.apps.map(a => {
    const look = APP_LOOK[a.key] || [a.name.slice(0, 2), '#6f8cff', '#0b0f17'], o = open(a.key);
    const bk = BR && (BR.has(a.key) ? a.key : BR.brandOf(a.url)), logo = bk ? BR.brandIcon(bk, 58) : null;
    return h('div', { class: 'appcard' + (o ? ' open' : ''), onmouseenter: () => tn.invoke('net:warm', ui.appAcc || S.activeProfileId, a.url) },
      h('button', { class: 'appmain', title: o ? `Show ${a.name}` : `Open ${a.name}`, onclick: () => {
        if (!S.profiles.length) { toast('Add an account first'); return profileModal(); }
        tn.invoke('app:open', a.key, ui.appAcc);
      } },
        logo ? h('span', { class: 'appico plain' }, logo) : h('span', { class: 'appico', style: `background:${look[1]};color:${look[2]}` }, look[0]),
        h('span', { class: 'appn' }, a.name),
        h('span', { class: 'apps' }, o ? 'Open - tap to show' : 'Tap to open')),
      o ? h('button', { class: 'appx', title: 'Close this app', onclick: () => tn.invoke('tab:close', o.id) }, ic('close', 14)) : null,
      a.custom ? h('button', { class: 'appx appdel', title: 'Remove this app', onclick: async () => { if (await ask(`Move "${a.name}" to the recycle bin?`, 'Move to bin', true)) tn.invoke('app:remove', a.key); } }, ic('trash', 14)) : null);
  }));
}

function addAppModal() {
  const name = h('input', { class: 'text', placeholder: 'App name', maxlength: '24' });
  const url = h('input', { class: 'text', placeholder: 'Website, e.g. web.whatsapp.com', spellcheck: 'false' });
  const view = h('select', {}, h('option', { value: 'phone' }, 'Phone window'), h('option', { value: 'desktop' }, 'Computer window'));
  const vpn = serverSelect('');
  const px = proxyField();
  const save = async () => {
    const r = await tn.invoke('app:save', { name: name.value, url: url.value, view: view.value, vpnId: vpn.value, proxy: px.get() });
    if (PROXY_ERR[r]) return toast(PROXY_ERR[r]);
    if (r !== 'ok') return toast(r === 'name' ? 'Enter a name' : r === 'url' ? 'Enter a valid website' : 'Could not add');
    closeModal(); toast('App added');
  };
  url.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  openModal('Add your app', h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('label', {}, 'Name'), name), h('div', { class: 'field' }, h('label', {}, 'Website'), url),
    h('div', { class: 'field' }, h('label', {}, 'Opens as'), view),
    h('div', { class: 'field' }, h('label', {}, 'VPN server'), vpn), h('div', { class: 'field' }, h('label', {}, 'IP proxy'), px.node),
    h('p', { class: 'hint' }, 'With a VPN or proxy the app gets its own separate account, so its logins stay apart.'), h('button', { class: 'btn primary', onclick: save }, 'Add app')));
  setTimeout(() => name.focus(), 40);
}

/* ---------- VPN page ---------- */
let vpnBuilt = null, vpnSig = '';
const updateVpnSoon = () => setTimeout(() => { if (S.mode === 'vpn') updateVpn(); }, 100);
function updateVpn() {
  if (!vpnBuilt) {
    const status = h('div', { class: 'vpnstatus' }), ip = h('div', { class: 'testout' }, 'Press "Check IP" to see what websites see.');
    const listBox = h('div', { class: 'stack' });
    const check = async () => {
      ip.textContent = 'Checking...';
      const r = await tn.invoke('vpn:check');
      if (r) ip.replaceChildren(...resultRow(r).filter(Boolean)); else ip.textContent = 'Could not connect. The server may be down or the password wrong.';
    };
    const name = h('input', { class: 'text', placeholder: 'Name, e.g. Dhaka', maxlength: '24' });
    const px = proxyField();
    const add = async () => {
      const r = await tn.invoke('vpn:save', { name: name.value, proxy: px.get() });
      if (r !== 'ok') return toast(PROXY_ERR[r] || 'Enter the server address');
      vpnBuilt = null; vpnSig = ''; updateVpnSoon();
    };
    $('#vpn').replaceChildren(h('div', { class: 'page' },
      h('div', { class: 'pagehead' }, h('div', { class: 'bigicon sm' }, ic('shield', 24)), h('div', {}, h('h2', {}, 'VPN'), h('p', { class: 'hint' }, 'Send the browser through a proxy server that you add. Accounts with their own proxy keep using it.'))),
      h('div', { class: 'panel' }, status, ip, h('div', { class: 'row' }, h('button', { class: 'btn', onclick: check }, 'Check IP'))),
      h('div', { class: 'label' }, 'My servers'), listBox,
      h('div', { class: 'panel stack' }, h('b', {}, 'Add a server'), name, px.node,
        h('button', { class: 'btn primary', onclick: add }, 'Add server')),
      h('p', { class: 'hint' }, 'Tabnest has no servers of its own. For a Bangladesh IP, add a server located in Bangladesh from a provider you trust. Avoid free public proxy lists: their owners can watch your traffic. This protects only Tabnest, not other programs.')));
    vpnBuilt = { status, ip, listBox };
  }
  const { status, ip, listBox } = vpnBuilt, V = S.vpn, on = V.servers.find(v => v.id === V.active);
  const sig = JSON.stringify(V);
  if (sig === vpnSig) return;
  vpnSig = sig;
  ip.textContent = 'Press "Check IP" to see what websites see.';
  status.className = 'vpnstatus' + (on ? ' on' : '');
  status.replaceChildren(h('span', { class: 'dot' }), h('b', {}, on ? `Connected: ${on.name}` : 'Not connected (your normal internet)'));
  listBox.replaceChildren(...(V.servers.length ? V.servers.map(v => h('div', { class: 'server' + (v.id === V.active ? ' on' : '') },
    h('div', { class: 'grow' }, h('b', {}, v.name), h('div', { class: 'hint' }, v.server)),
    h('button', { class: 'btn' + (v.id === V.active ? '' : ' primary'), onclick: () => tn.invoke('vpn:connect', v.id === V.active ? '' : v.id) }, v.id === V.active ? 'Disconnect' : 'Connect'),
    h('button', { class: 'btn danger', title: 'Remove', onclick: async () => { if (await ask(`Move "${v.name}" to the recycle bin?`, 'Move to bin', true)) tn.invoke('vpn:remove', v.id); } }, ic('trash', 14))))
    : [h('p', { class: 'hint' }, 'No server added yet.')]));
}

/* ---------- Web page: search, suggestions, quick sites ---------- */
let webBuilt = null;
function buildWeb() {
  const eng = h('select', { class: 'dev', title: 'Search engine' });
  eng.onchange = () => tn.invoke('settings:set', 'engine', eng.value);
  const input = h('input', { class: 'bigsearch', placeholder: 'Search the web or type an address', spellcheck: 'false', autocomplete: 'off' });
  const sug = h('div', { class: 'sugg hidden' });
  const target = h('div', { class: 'seg', title: 'Where the page opens' },
    [['here', 'This window'], ['window', 'New small window']].map(([v, l]) => h('button', { 'data-v': v, onclick: () => { ui.webTarget = v; updateWeb(); } }, l)));
  const recent = h('div', { class: 'chips' });
  const recentLabel = h('div', { class: 'label' }, 'Recent');
  const marks = h('div', { class: 'chips' });
  let items = [], idx = -1, timer = 0, seq = 0;
  const hide = () => { sug.classList.add('hidden'); items = []; idx = -1; };
  async function go(q) {
    q = String(q || '').trim();
    if (!q) return input.focus();
    if (!active()) { toast('Add an account first'); return profileModal(); }
    hide();
    if (ui.webTarget === 'window') { await tn.invoke('tab:new', q); return; }
    await tn.invoke('profile:select', S.activeProfileId);
    if (S.activeTabId) tn.invoke('tab:go', S.activeTabId, q);
  }
  const showSug = list => {
    items = list; idx = -1;
    if (!list.length) return hide();
    sug.replaceChildren(...list.map(s => h('button', { class: 'sg', onmousedown: e => { e.preventDefault(); input.value = s; go(s); } }, ic('search', 14), h('span', {}, s))));
    sug.classList.remove('hidden');
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) return hide();
    const my = ++seq;
    timer = setTimeout(async () => {
      const list = await tn.invoke('suggest', q, eng.value).catch(() => []);
      if (my === seq && document.activeElement === input) showSug(list);
    }, 140);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      idx = e.key === 'ArrowDown' ? (idx + 1) % items.length : (idx <= 0 ? items.length - 1 : idx - 1);
      [...sug.children].forEach((c, i) => c.classList.toggle('on', i === idx));
      input.value = items[idx];
    } else if (e.key === 'Enter') { e.preventDefault(); go(input.value); }
    else if (e.key === 'Escape') hide();
  });
  input.addEventListener('blur', () => setTimeout(hide, 150));
  const searchBtn = h('button', { class: 'btn primary', onclick: () => go(input.value) }, ic('search', 15), h('span', {}, 'Search'));
  const sites = h('div', { class: 'sites' }, WEB_SITES.map(([n, u]) => h('button', { class: 'btn', onclick: () => go(u) }, n)));
  $('#web').replaceChildren(h('div', { class: 'page' },
    h('div', { class: 'pagehead' }, h('div', { class: 'bigicon sm' }, ic('globe', 24)), h('div', {}, h('h2', {}, 'Web'), h('p', { class: 'hint' }, 'Search with the engine you choose. Tip: type "g cats" or "yt song" to use Google or YouTube once.'))),
    h('div', { class: 'searchrow' }, eng, h('div', { class: 'searchbox' }, input, sug), searchBtn),
    h('div', { class: 'appbar' }, h('label', { class: 'hint' }, 'Open in'), target),
    h('div', { class: 'label' }, 'Bookmarks'), marks, h('div', { class: 'label' }, 'Quick sites'), sites, recentLabel, recent));
  webBuilt = { eng, target, recent, recentLabel, input, go, marks };
}
async function refreshRecent() {
  const p = active(); if (!p || !webBuilt) return;
  const list = await tn.invoke('history:list', p.id).catch(() => []);
  webBuilt.recentLabel.classList.toggle('hidden', !list.length);
  webBuilt.recent.replaceChildren(...list.slice(0, 12).map(i => h('button', { class: 'chip', title: i.url, onclick: () => webBuilt.go(i.url) }, i.title)));
}
function updateWeb() {
  if (!webBuilt) buildWeb();
  const { eng, target } = webBuilt;
  const sig = S.engines.map(e => e.key).join();
  if (eng.dataset.sig !== sig) { eng.dataset.sig = sig; eng.replaceChildren(...S.engines.map(e => h('option', { value: e.key }, e.name))); }
  if (document.activeElement !== eng) eng.value = S.settings.engine;
  for (const b of target.children) b.classList.toggle('on', b.dataset.v === ui.webTarget);
  const { marks, go } = webBuilt;
  marks.replaceChildren(...(S.bookmarks.length ? S.bookmarks.map(b => h('span', { class: 'chip mark' },
    h('button', { title: b.url, onclick: () => go(b.url) }, b.title),
    h('button', { title: 'Remove bookmark', onclick: () => tn.invoke('bookmark:remove', b.url) }, ic('close', 12)))) : [h('p', { class: 'hint' }, 'Press the star in the address bar to save a page here.')]));
  if (ui.lastMode !== 'web') { refreshRecent(); setTimeout(() => webBuilt.input.focus(), 30); }
}

/* ---------- sidebar width ---------- */
let lastSide = 0;
function applySide() {
  const collapsed = ui.collapsed || window.innerWidth < 900;
  document.body.classList.toggle('collapsed', collapsed);
  const w = collapsed ? 68 : 244;
  if (w !== lastSide) { lastSide = w; tn.invoke('ui:metrics', { sidebar: w }); }
  $('#collapse').replaceChildren(ic('menu', 16));
}

/* ---------- wiring ---------- */
$('#navNew').onclick = () => profileModal();
$('#settings').replaceChildren(ic('gear', 18));
$('#settings').onclick = () => settingsModal();
$('#collapse').onclick = () => { ui.collapsed = !ui.collapsed; applySide(); sendRects(); };
$('#back').replaceChildren(ic('back')); $('#forward').replaceChildren(ic('forward')); $('#reload').replaceChildren(ic('reload'));
$('#quickClear').replaceChildren(ic('trash', 15), h('span', {}, 'Clear'));
$('#playAdd').replaceChildren(ic('plus', 15), h('span', {}, 'Add'));
$('#playClear').replaceChildren(ic('trash', 15), h('span', {}, 'Clear all'));
const toggleMode = m => () => tn.invoke('mode:set', S && S.mode === m ? 'browse' : m);
$('#navPlay').onclick = toggleMode('play');
$('#navApp').onclick = toggleMode('app');
$('#navWeb').onclick = toggleMode('web');
$('#navVpn').onclick = toggleMode('vpn');
$('#lockBtn').replaceChildren(ic('lock', 16)); $('#lockBtn').onclick = () => tn.invoke('lock:now');
$('#star').replaceChildren(ic('star', 16)); $('#star').onclick = () => S.activeTabId && tn.invoke('bookmark:toggle', S.activeTabId);
$('#device').onchange = e => S.activeTabId && tn.invoke('tab:device', S.activeTabId, e.target.value);
$('#back').onclick = () => tn.invoke('nav', 'back');
$('#forward').onclick = () => tn.invoke('nav', 'forward');
$('#reload').onclick = () => tn.invoke('nav', 'reload');
$('#quickClear').onclick = clearModal;
$('#url').addEventListener('keydown', e => { if (e.key === 'Enter' && S.activeTabId) { tn.invoke('tab:go', S.activeTabId, e.target.value); e.target.blur(); } });
$('#url').addEventListener('focus', e => e.target.select());

$('#playSelAll').replaceChildren(ic('check', 15), h('span', {}, 'Select all'));
$('#playSelAll').onclick = () => { if (!S.play.tiles.length) return toast('Add videos first'); ui.selected = new Set(S.play.tiles.map(t => t.id)); ui.target = 'sel'; renderPlay(); };
for (const b of $('#playTarget').children) b.onclick = () => { ui.target = b.dataset.t; renderPlay(); };
$('#playMobile').onchange = e => tn.invoke('play:mobile', e.target.checked);
// User agent in the top bar: pick a browser and a device and the videos reload under it at once.
const barUA = uaPicker('', ua => { if (ui.playAcc) tn.invoke('play:ua', ui.playAcc, ua).then(ok => ok && toast('User agent changed. The videos reload')); }, true);
barUA.last = null;
$('#playUA').replaceChildren(barUA.br, barUA.upd, barUA.os, barUA.again);
$('#playSetup').replaceChildren(ic('gear', 15), h('span', {}, 'Setup'));
$('#playSetup').onclick = () => {
  const p = S.profiles.find(x => x.id === ui.playAcc);
  if (!p) return toast('Add an account first');
  openModal(`Play setup - ${p.name}`, setupForm(p.id, 'Save and reload videos', () => { closeModal(); toast('Saved. The videos reload'); }), true);
};
$('#playAcc').onchange = async e => {
  const id = e.target.value;
  if (S.play.tiles.length && S.play.profileId !== id) {
    if (await ask('Videos are running with another account. Remove them and switch?', 'Switch')) { await tn.invoke('play:clear'); ui.playAcc = id; }
    else e.target.value = S.play.profileId;
  } else ui.playAcc = id;
};
$('#playAdd').onclick = addVideosModal;
$('#playLink').addEventListener('keydown', async e => {
  const url = e.target.value.trim();
  if (e.key !== 'Enter' || !url) return;
  if (!S.profiles.length) return toast('Add an account first');
  const r = await tn.invoke('play:add', ui.playAcc || S.activeProfileId || S.profiles[0].id, [url]);
  if (r && r.added) { e.target.value = ''; toast('Video added'); } else toast('Could not add this link');
});
$('#playSocial').onclick = () => settingsModal('linked');
$('#navSocial').append(ic('grid'), h('span', { class: 'navtext' }, 'Social accounts'));
$('#navSocial').onclick = () => settingsModal('linked');
$('#playPanel').replaceChildren(ic('external', 15), h('span', {}, 'Control panel'));
$('#playPanel').onclick = () => tn.invoke('panel:open');
const FEED_BTN = [['tiktok', 'TikTok'], ['youtube', 'YouTube Shorts'], ['facebook', 'Facebook Reels'], ['instagram', 'Instagram Reels']];
$('#playFeeds').replaceChildren(...FEED_BTN.map(([k, label]) => h('button', { class: 'feedbtn', title: `Open ${label} feed`, 'aria-label': `Open ${label} feed`, onclick: () => openFeed(k) }, BR ? BR.brandIcon(k, 28) : label)));
$('#playSize').onchange = e => { ui.size = e.target.value; renderPlay(); sendRects(); };
$('#stage').addEventListener('scroll', () => sendRects(), { passive: true });
$('#playClear').onclick = async () => { if (await ask('Remove all videos?', 'Remove all', true)) { ui.selected.clear(); tn.invoke('play:clear'); } };

window.addEventListener('resize', () => { applySide(); if (S && S.mode === 'play') { renderPlay(); sendRects(); } });
new ResizeObserver(() => { if (S && S.mode === 'play') { sendRects(); } }).observe($('#stage'));

tn.on('state', s => { S = s; render(); });
tn.on('focus-url', () => $('#url').focus());
applySide();
window.TNUI = { ask, h, openModal, closeModal, toast, ic, tn, uaField };
tn.invoke('state:get').then(s => { S = s; render(); tn.invoke('app:ready'); }).catch(err => {
  const d = document.createElement('pre');
  d.style.cssText = 'position:fixed;inset:0;margin:0;padding:24px;background:#0b0f17;color:#ff8d9b;white-space:pre-wrap;z-index:99';
  d.textContent = 'Tabnest could not start:\n' + (err && err.message || err);
  document.body.append(d);
});
})();
