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
const ui = { linkSeen: 0, playStep: 'setup', size: 'xs', big: null, collapsed: false, selected: new Set(), target: 'all', playAcc: null, appAcc: null, webTarget: 'here', lastMode: null };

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
  up: 'M18 15l-6-6-6 6', down: 'M6 9l6 6 6-6', trash: 'M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6', users: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2|M9 11a4 4 0 100-8 4 4 0 000 8z|M23 21v-2a4 4 0 00-3-3.87|M16 3.13a4 4 0 010 7.75',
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
  home: 'M3 11l9-8 9 8|M5 10v10h14V10|M10 20v-6h4v6', minus: 'M5 12h14',
  cloud: 'M18 10h-1.26A8 8 0 109 20h9a5 5 0 000-10z', tablet: 'M6 2h12a2 2 0 012 2v16a2 2 0 01-2 2H6a2 2 0 01-2-2V4a2 2 0 012-2z|M12 18h.01',
  monitor: 'M4 3h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2z|M8 21h8|M12 17v4',
  laptop: 'M20 16V7a2 2 0 00-2-2H6a2 2 0 00-2 2v9m16 0H4m16 0l1.28 2.55a1 1 0 01-.9 1.45H3.62a1 1 0 01-.9-1.45L4 16',
  power: 'M18.36 6.64a9 9 0 11-12.73 0|M12 2v10', edit: 'M12 20h9|M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z', stop: 'M7 7h10v10H7z',
  link: 'M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1.5 1.5|M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1.5-1.5',
  cpu: 'M5 5h14v14H5z|M9 9h6v6H9z|M9 2v3|M15 2v3|M9 19v3|M15 19v3|M2 9h3|M2 15h3|M19 9h3|M19 15h3', clock: 'M12 2a10 10 0 100 20 10 10 0 000-20z|M12 6v6l4 2'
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
const onColor = hex => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#0b0f17'; const n = parseInt(m[1], 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 118 ? '#0b0f17' : '#fff'; };
const navIcon = (name, size = 17) => h('span', { class: 'nico' }, ic(name, size));
// A thin light sweeps across the top and the cards of the new page rise one after another.
let enterTimer = 0;
function pageEnter() {
  const bar = $('#routebar'); bar.classList.remove('go'); void bar.offsetWidth; bar.classList.add('go');
  document.body.classList.add('entering');
  clearTimeout(enterTimer); enterTimer = setTimeout(() => document.body.classList.remove('entering'), 1000);
}
const niceVersion = () => String(S && S.version || '').replace(/[:_]/g, '.'); // always 1.5.0, never 1:5:0
const active = () => S.profiles.find(p => p.id === S.activeProfileId);
const curTab = () => S.tabs.find(t => t.id === S.activeTabId);

/* ---------- modal layers ---------- */
let overlayCount = 0;
function overlay(d) { const was = overlayCount > 0; overlayCount = Math.max(0, overlayCount + d); if ((overlayCount > 0) !== was) tn.invoke('ui:overlay', overlayCount > 0); }
let modalOpen = false, onModalClose = null, lastClose = 0;
function openModal(title, body, wide) {
  const m = $('#modal');
  m.replaceChildren(h('div', { class: 'card' + (wide ? ' wide' : '') + (performance.now() - lastClose < 120 ? ' still' : '') }, h('div', { class: 'card-head' }, h('h3', {}, title), h('button', { class: 'x', onclick: closeModal, title: 'Close' }, ic('close'))), body));
  m.classList.remove('hidden');
  if (!modalOpen) { modalOpen = true; overlay(1); }
}
function closeModal() {
  lastClose = performance.now();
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
  const startUrl = h('textarea', { class: 'text', rows: '3', placeholder: 'One link per line, up to 5. Example:\nhttps://www.tiktok.com/@name/video/123', spellcheck: 'false', autocomplete: 'off' });
  startUrl.value = p ? p.startUrl || '' : '';
  const check = (label, on, hint) => { const c = h('input', { type: 'checkbox', checked: on }); return { c, node: h('label', { class: 'opt' }, c, h('span', {}, h('b', {}, label), hint ? h('small', {}, hint) : null)) }; };
  const fp = check('Hide my real browser details', !p || p.antiFp, 'Platform, browser data, graphics card and canvas all follow the user agent, so the browser is hard to recognise.');
  const rtc = check('Block WebRTC leaks completely', p && p.strictRtc, 'No video-call technology can reveal an address outside the proxy. Calls may stop working.');
  const wipe = check('Erase this account when Tabnest closes', p && p.wipeOnExit, 'Logins, cookies and history of this account are removed every time.');
  const glob = (key, label, hint) => { const k = check(label, S.settings[key], hint); k.c.addEventListener('change', () => tn.invoke('settings:set', key, k.c.checked)); return k.node; };
  const save = async () => {
    if (!name.value.trim()) { go(0); return name.focus(); }
    const r = await tn.invoke('profile:save', p ? p.id : null, {
      name: name.value, type: type.value, color, ua: ua.get(), lang: lang.get(), notes: notes.value, startUrl: startUrl.value,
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
      h('div', { class: 'field' }, h('label', {}, 'Links that open when you press +'), startUrl, h('small', { class: 'hint' }, 'One link opens in one tab, two links open in two tabs, and so on up to 5. More tabs are opened by hand. Leave empty for the normal new tab page.')),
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

/* ---------- online update log ---------- */
function updateLogModal() {
  const U = S.cloudUpd || {}, log = U.log || [];
  openModal('Online update log', h('div', { class: 'stack' },
    h('p', { class: 'hint' }, `Checked ${timeAgo(U.at)}${U.at && !U.online ? ' (offline, retries when the internet is back)' : ''} | ${U.checks || 0} checks so far. Tabnest looks for new versions every hour and when the internet returns, then updates every cloud device.`),
    ...(log.length ? log.map(x => h('div', { class: 'server' },
      h('div', { class: 'grow' }, h('b', {}, x.changes.length ? x.changes.join(', ') : 'Devices brought to the newest versions'), h('div', { class: 'hint' }, `${new Date(x.at).toLocaleString()} | ${x.devices} device${x.devices === 1 ? '' : 's'} updated`))))
      : [h('p', { class: 'hint' }, 'No new version found yet. This list fills when a browser or system update comes out.')])));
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
  const sections = { general: 'General', email: 'Email login', security: 'Security', downloads: 'Downloads', updates: 'Updates', privacy: 'Privacy and data', extensions: 'Extensions', about: 'About' };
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
      h('p', { class: 'hint' }, 'Log in once to each site here. It stays logged in like on your phone or computer. You type your password on the real website, Tabnest keeps the login session, not your password. Then pick the account in Play Video.'),
      ...(list.length ? list.map(x => h('div', { class: 'server' },
        h('div', { class: 'grow' }, h('b', {}, x.name), h('div', { class: 'hint' }, `${platLabel(x.type)} | ${x.signedIn ? 'Logged in' : 'Not logged in'}`)),
        h('button', { class: 'btn', onclick: () => tn.invoke('link:login', x.id) }, x.signedIn ? 'Open' : 'Log in'),
        h('button', { class: 'btn', title: 'Use this login in another account', onclick: () => pickProfileFor(x) }, 'Use on...'),
        h('button', { class: 'btn', title: 'Use this account for Play Video', onclick: () => { if (S.play.tiles.length && S.play.profileId !== x.id) return toast('Clear the current videos first, then pick this account'); ui.playAcc = x.id; closeModal(); tn.invoke('mode:set', 'play'); toast(`Play Video uses "${x.name}"`); } }, 'Use in Play'),
        x.signedIn ? h('button', { class: 'btn', onclick: async () => { if (await ask(`Log out "${x.name}"?`, 'Log out')) await tn.invoke('link:logout', x.id); show2('linked'); } }, 'Log out') : null,
        h('button', { class: 'btn danger', title: 'Remove', onclick: async () => { if (await ask(`Move "${x.name}" to the recycle bin?`, 'Move to bin', true)) await tn.invoke('profile:delete', x.id); show2('linked'); } }, ic('trash', 14))))
        : [h('p', { class: 'hint' }, 'No linked account yet.')]),
      h('div', { class: 'stack card' }, h('div', { class: 'field' }, h('label', {}, 'Site'), sel), h('div', { class: 'field' }, h('label', {}, 'Name for this account'), name), h('button', { class: 'btn primary', onclick: add }, 'Link account')),
      h('button', { class: 'btn', onclick: () => show2('linked') }, 'Refresh status'), (() => { const box = h('textarea', { class: 'text uabox', rows: '3', placeholder: 'Import many, one per line: facebook, My page' }); const d = h('details', { class: 'stack' }, h('summary', { class: 'hint', style: 'cursor:pointer' }, 'Import many accounts (optional)'), h('div', { class: 'stack' }, box, h('button', { class: 'btn', onclick: async () => { const n = await tn.invoke('link:import', box.value); toast(`${n} accounts imported. Open each one to log in`); show2('linked'); } }, 'Import accounts'))); return d; })());
  }
  if (t === 'general') {
    const toggle = h('input', { type: 'checkbox', checked: S.settings.clearOnExit });
    toggle.addEventListener('change', () => tn.invoke('settings:set', 'clearOnExit', toggle.checked));
    const gpu = h('input', { type: 'checkbox', checked: S.settings.gpu });
    gpu.addEventListener('change', () => { tn.invoke('settings:set', 'gpu', gpu.checked); toast('Restart Tabnest to apply'); });
    const lite = h('input', { type: 'checkbox', checked: document.documentElement.classList.contains('lite') });
    lite.addEventListener('change', () => { document.documentElement.classList.toggle('lite', lite.checked); try { localStorage.setItem('tn-lite', lite.checked ? '1' : '0'); } catch {} });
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
      h('label', { class: 'row' }, lite, 'Reduce animations (smoother on older computers)'),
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
      check('webrtcProtect', 'Hide my real IP from WebRTC (stops IP leaks)'),
      check('strictReferrer', 'Tell other sites only the site name, never the page'),
      check('riskyWarn', 'Warn before downloading risky files (.exe, .bat ...)'),
      h('p', { class: 'hint' }, 'All of these are switched on automatically. Your saved social media and email logins stay until you remove them yourself.'),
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
        h('button', { class: 'btn primary', onclick: async e => {
          const b = e.currentTarget; b.disabled = true; b.textContent = 'Updating...';
          const r = await tn.invoke('update:all').catch(() => null); b.disabled = false; b.textContent = 'Update everything';
          toast(r ? `Apps checked. ${r.devices} cloud device${r.devices === 1 ? '' : 's'} moved to the newest browser${r.online ? '' : ' (no internet, saved versions used)'}` : 'Update failed');
        } }, 'Update everything'),
        h('button', { class: 'btn', title: 'Update the Tabnest app itself', onclick: async e => {
          const b = e.currentTarget; b.disabled = true; b.textContent = 'Checking...';
          await tn.invoke('update:check').catch(() => null);
          setTimeout(async () => { b.disabled = false; b.textContent = 'Update system'; if (S.update && S.update.state === 'ready') tn.invoke('update:install'); }, 4000);
        } }, 'Update system'),
        h('button', { class: 'btn primary', title: 'Everything in one click: app, browser versions, user agents, Android emulator and tools, app icons', onclick: async e => {
          const b = e.currentTarget; b.disabled = true; b.textContent = 'Updating everything...';
          toast('Full update started. The Android part can take a few minutes');
          const r = await tn.invoke('update:full').catch(() => null); b.disabled = false; b.textContent = 'Full app update';
          const A = { ok: 'Android tools updated', setup: 'Android setup started', busy: 'Android is busy', skipped: 'Android: nothing to update', error: 'Android update failed' };
          toast(r ? `Full update done. ${r.devices} cloud device${r.devices === 1 ? '' : 's'} on the newest browser${r.online ? '' : ' (no internet, saved versions used)'}. ${A[r.android] || ''}` : 'Update failed');
        } }, 'Full app update'),
        h('button', { class: 'btn', onclick: () => tn.invoke('update:check') }, 'Check for updates'),
        u.state === 'ready' ? h('button', { class: 'btn', onclick: () => tn.invoke('update:install') }, 'Restart to update') : null,
        h('button', { class: 'btn', onclick: () => tn.invoke('update:open') }, 'Open GitHub releases')),
      h('p', { class: 'hint' }, `Browser and system versions for cloud devices (Chrome, Edge, Firefox, iOS, Android): checked every hour and when the internet returns. Last check ${timeAgo((S.cloudUpd || {}).at)}.`),
      h('button', { class: 'btn', onclick: () => updateLogModal() }, 'Online update log'),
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
  const lang = (() => { try { return localStorage.getItem('tn-lang') === 'bn' ? 'bn' : 'en'; } catch { return 'en'; } })();
  const T = {
    en: [['What Tabnest is', 'Tabnest is a multi-account browser. Every account has its own login, user agent, VPN or proxy, so accounts never mix.'],
      ['Accounts', 'Press New to add an account. Click an account on the left to browse with it. Each one keeps its own logins.'],
      ['Social accounts', 'Open Social accounts, choose a site, give it a name and press Link. Log in once on the real site. Use in Play picks that account for videos.'],
      ['Play accounts', 'Play Video has its own accounts. Press New / manage to create them. They do not show in your Accounts list. Your social media and email logins stay in the app until you remove them, and Login copies one into a Play account.'],
      ['Play Video', 'Open Play Video, set up the account, then press Add and paste video links. Choose Tiny, Small, Medium, Large or Full screen at the top. Videos load as you scroll to them.'],
      ['Control panel', 'The Control panel plays, pauses, mutes, scrolls, likes, follows and shares many videos at once. Auto mode repeats the actions every 5 seconds or more. Up to 500 videos can be listed.'],
      ['Cloud Devices', 'Make separate virtual phones, tablets and PCs. Each one has its own logins, browser identity and connection, and opens in its own window when you press Start.'],
      ['Recycle bin', 'Deleted accounts, apps and servers wait in the Recycle bin on the left. Restore them or delete them forever.'],
      ['Security', 'Secure connections, tracker blocking and encrypted DNS are on by default. Camera, microphone and location requests from sites are always refused. A PIN lock is in Settings > Security.']],
    bn: [['Tabnest কী', 'Tabnest একটি মাল্টি-অ্যাকাউন্ট ব্রাউজার। প্রতিটি অ্যাকাউন্টের নিজের লগ ইন, ইউজার এজেন্ট, VPN বা প্রক্সি থাকে, তাই অ্যাকাউন্ট কখনো মিশে যায় না।'],
      ['অ্যাকাউন্ট', 'New চাপলে নতুন অ্যাকাউন্ট যোগ হবে। বাঁ দিকে অ্যাকাউন্টে ক্লিক করলে সেই অ্যাকাউন্ট দিয়ে ব্রাউজ করা যাবে। প্রতিটির লগ ইন আলাদা থাকে।'],
      ['সোশ্যাল অ্যাকাউন্ট', 'Social accounts খুলে সাইট বেছে নাম দিয়ে Link চাপুন। আসল সাইটে একবার লগ ইন করুন। Use in Play চাপলে ভিডিওর জন্য ওই অ্যাকাউন্ট ব্যবহার হবে।'],
      ['Play অ্যাকাউন্ট', 'Play Video এর নিজস্ব অ্যাকাউন্ট আছে। New / manage চেপে বানান। এগুলো আপনার Accounts তালিকায় দেখায় না। সোশ্যাল ও ইমেল লগ ইন আপনি নিজে না মুছলে অ্যাপে থেকে যায়, আর Login চাপলে সেটা Play অ্যাকাউন্টে কপি হয়।'],
      ['ভিডিও প্লে', 'Play Video খুলে অ্যাকাউন্ট সেটআপ করুন, তারপর Add চেপে ভিডিও লিঙ্ক দিন। উপরে Tiny, Small, Medium, Large বা Full screen বেছে নেওয়া যায়। স্ক্রল করলে ভিডিও লোড হয়।'],
      ['কন্ট্রোল প্যানেল', 'কন্ট্রোল প্যানেল দিয়ে অনেক ভিডিও একসাথে প্লে, পজ, মিউট, স্ক্রল, লাইক, ফলো ও শেয়ার করা যায়। অটো মোডে ৫ সেকেন্ড বা বেশি সময় পরপর কাজ হয়। তালিকায় ৫০০টি পর্যন্ত ভিডিও রাখা যায়।'],
      ['ক্লাউড ডিভাইস', 'Cloud Devices-এ আলাদা আলাদা ভার্চুয়াল ফোন, ট্যাবলেট বা পিসি বানানো যায়। প্রতিটির নিজের লগ ইন, ব্রাউজার পরিচয় ও কানেকশন থাকে। Start চাপলে সেটি নিজের উইন্ডোতে খোলে।'],
      ['রিসাইকেল বিন', 'মুছে ফেলা অ্যাকাউন্ট, অ্যাপ ও সার্ভার বাঁ দিকের রিসাইকেল বিনে থাকে। সেখান থেকে ফিরিয়ে আনা বা চিরতরে মোছা যায়।'],
      ['নিরাপত্তা', 'নিরাপদ সংযোগ, ট্র্যাকার ব্লক ও এনক্রিপ্টেড DNS ডিফল্টভাবে চালু থাকে। সাইটের ক্যামেরা, মাইক ও লোকেশনের অনুরোধ সবসময় বাতিল হয়। PIN লক Settings > Security তে আছে।']]
  };
  const set = l => { try { localStorage.setItem('tn-lang', l); } catch {} show2('about'); };
  return h('div', { class: 'stack' },
    h('div', { class: 'row' }, h('b', { class: 'grow' }, `Tabnest ${niceVersion()}`),
      h('div', { class: 'seg' }, h('button', { class: lang === 'en' ? 'on' : '', onclick: () => set('en') }, 'English'), h('button', { class: lang === 'bn' ? 'on' : '', onclick: () => set('bn') }, 'বাংলা'))),
    ...T[lang].map(([a, b]) => h('div', { class: 'field' }, h('b', {}, a), h('p', { class: 'hint', style: 'margin:2px 0 0' }, b))));
}
function show2(t) { closeModal(); if (t === 'linked') return socialModal(); if (t === 'bin') return binModal(); settingsModal(t); }
// Social accounts and the Recycle bin have their own windows now: they do not open Settings.
// Log in once (Social accounts or Email login), then use that login in any account with one press.
async function quickLogin(dstId, hint) {
  const dst = S.profiles.find(p => p.id === dstId);
  if (!dst) return toast('Add an account first');
  const [links, emails] = await Promise.all([tn.invoke('link:list').catch(() => []), tn.invoke('email:list').catch(() => [])]);
  const use = async (fn, label) => { const res = await fn(); if (res === 'ok') { closeModal(); toast(`${label} is now logged in on \"${dst.name}\". The pages reload`); } else toast(res === 'none' ? 'That account is not logged in yet. Log in to it first' : 'Could not use this login'); };
  const rows = [
    ...links.filter(x => x.id !== dstId).sort((a, b) => (hint && b.type === hint) - (hint && a.type === hint)).map(x => h('div', { class: 'server' },
      h('div', { class: 'grow' }, h('b', {}, x.name), h('div', { class: 'hint' }, `${platLabel(x.type)} | ${x.signedIn ? 'Logged in' : 'Not logged in'}`)),
      h('button', { class: 'btn primary', onclick: () => use(() => tn.invoke('link:apply', x.id, dstId), x.name) }, 'Use here'))),
    ...emails.filter(x => x.hasProfile && x.profileId !== dstId).map(x => h('div', { class: 'server' },
      h('div', { class: 'grow' }, h('b', {}, x.email), h('div', { class: 'hint' }, `Google | ${x.signedIn ? 'Logged in' : 'Not logged in'}`)),
      h('button', { class: 'btn primary', onclick: () => use(() => tn.invoke('email:apply', x.id, dstId), x.email) }, 'Use here')))];
  openModal(`Log in on "${dst.name}"`, h('div', { class: 'stack' },
    h('p', { class: 'hint' }, 'Pick a saved login. It is copied into this account, like being logged in on the same device. Nothing is typed again.'),
    ...(rows.length ? rows : [h('p', { class: 'hint' }, 'No saved login yet. Add one in Social accounts or Email login first.')]),
    h('button', { class: 'btn', onclick: () => { closeModal(); socialModal(); } }, ic('users', 15), 'Social accounts')), true);
}
function pickProfileFor(x) {
  const others = S.profiles.filter(p => p.id !== x.id && p.kind !== 'linked' && p.kind !== 'email');
  openModal(`Use "${x.name}" login on...`, h('div', { class: 'stack' },
    ...(others.length ? others.map(p => h('div', { class: 'server' }, h('div', { class: 'grow' }, h('b', {}, p.name), h('div', { class: 'hint' }, platLabel(p.type))),
      h('button', { class: 'btn primary', onclick: async () => { const res = await tn.invoke('link:apply', x.id, p.id); closeModal(); toast(res === 'ok' ? `Logged in on "${p.name}"` : 'Log in to this account first'); } }, 'Log in here')))
      : [h('p', { class: 'hint' }, 'No other account yet.')])), true);
}
/* ---------- Saved links: every Copy link / Share + copy link is kept here until you clear it ---------- */
let linksOpen = false;
async function linksModal() {
  const box = h('div', { class: 'linkbox' }), count = h('b', {}, ''), find = h('input', { class: 'text', placeholder: 'Search the saved links', spellcheck: 'false' });
  let all = [];
  const draw = () => {
    const f = find.value.trim().toLowerCase(), list = f ? all.filter(u => u.toLowerCase().includes(f)) : all;
    count.textContent = `${all.length} saved link${all.length === 1 ? '' : 's'}${f ? ` (${list.length} shown)` : ''}`;
    box.replaceChildren(...(list.length ? list.slice(0, 600).map((u, i) => h('div', { class: 'linkrow' }, h('span', { class: 'num' }, String(i + 1)), h('a', { href: '#', title: u, onclick: e => { e.preventDefault(); closeModal(); tn.invoke('tab:new', u); } }, u),
      h('button', { class: 'icon sm', title: 'Delete this link', onclick: async () => { await tn.invoke('links:del', u); all = all.filter(x => x !== u); draw(); } }, ic('trash', 14))))
      : [h('p', { class: 'hint', style: 'padding:14px' }, all.length ? 'No link matches.' : 'Nothing saved yet. Links collected by Copy link and Share + copy link in the control panel appear here and stay until you clear them.')]));
  };
  const load = async () => { all = await tn.invoke('links:list') || []; draw(); };
  find.addEventListener('input', draw);
  linksOpen = load;
  onModalClose = () => { linksOpen = false; };
  openModal('Saved links', h('div', { class: 'stack' },
    h('div', { class: 'row' }, count, h('span', { class: 'grow' }),
      h('button', { class: 'btn', onclick: async () => { await tn.invoke('links:copy'); toast('All links copied'); } }, ic('external', 14), 'Copy all'),
      h('button', { class: 'btn', onclick: async () => { if (await tn.invoke('links:save')) toast('Saved'); } }, 'Save .txt'),
      h('button', { class: 'btn danger', onclick: async () => { if (all.length && await ask('Clear all saved links?', 'Clear', true)) { await tn.invoke('links:clear'); all = []; draw(); toast('Links cleared'); } } }, ic('trash', 14), 'Clear')),
    find, box, h('p', { class: 'hint' }, 'Links are saved on this computer without repeats, even after you close Tabnest or remove the videos. Only you clear them.')), true);
  await load();
}
function socialModal() { const body = h('div'); openModal('Social accounts', body, true); sectionBody('linked').then(n => body.replaceChildren(n)); }
function binModal() { const body = h('div'); openModal('Recycle bin', body, true); sectionBody('bin').then(n => body.replaceChildren(n)); }

/* ---------- Play ---------- */
const PP = () => S.profiles.filter(p => p.kind === 'play');
// Accounts made here are only for Play Video. Saved social media and email logins stay in the whole app and can be used in them.
function playAccountModal() {
  const name = h('input', { class: 'text', placeholder: 'Play account name', maxlength: '24', autocomplete: 'off' });
  const site = h('select', {}, [['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['other', 'Other']].map(([k, l]) => h('option', { value: k }, l)));
  const add = async () => {
    const r = await tn.invoke('play:account', name.value, site.value);
    if (!r || !r.id) return name.focus();
    ui.playAcc = r.id; ui.wizKey = ''; closeModal(); renderPlay(); toast('Play account created. Use Login to use a saved social login in it');
  };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
  const list = PP().map(p => h('div', { class: 'server' }, h('div', { class: 'grow' }, h('b', {}, p.name), h('div', { class: 'hint' }, platLabel(p.type))),
    h('button', { class: 'btn', onclick: () => { ui.playAcc = p.id; ui.wizKey = ''; closeModal(); renderPlay(); } }, 'Use'),
    h('button', { class: 'btn danger', onclick: async () => { if (S.play.profileId === p.id && S.play.tiles.length) return toast('Clear the videos first'); await tn.invoke('profile:delete', p.id); closeModal(); playAccountModal(); } }, 'Delete')));
  openModal('Play accounts', h('div', { class: 'stack' },
    h('p', { class: 'hint' }, 'These accounts are only for Play Video and do not show in your Accounts list. Your social media and email logins stay saved in the app until you remove them yourself.'),
    ...list, list.length ? h('div', { class: 'sep' }) : null,
    h('div', { class: 'field' }, h('label', {}, 'New Play account'), name), h('div', { class: 'field' }, h('label', {}, 'Site'), site),
    h('button', { class: 'btn primary', onclick: add }, ic('plus', 15), 'Create Play account')), true);
}

// App View: pick ONE real app from the phone; the video links then open only in that app (TikTok chosen = only TikTok opens).
function appPicker(onPick) {
  const box = h('div', { class: 'feeds apppick' }, h('p', { class: 'hint' }, 'Loading apps...'));
  tn.invoke('phone:apps').then(list => {
    const apps = (list || []).filter(a => a.id !== 'com.android.vending' && (a.saved || !a.fixed));
    if (!apps.length) return box.replaceChildren(h('p', { class: 'hint' }, 'No saved apps yet. Open Phone, download the app from the Play Store once, then it appears here.'));
    box.replaceChildren(...apps.map(a => {
      const lg = BR ? BR.appIcon(a, 40) : null;
      const b = h('button', { class: 'feedbtn appbtn', title: a.name, 'aria-label': a.name, onclick: () => { ui.playPkg = a.id; for (const x of box.children) x.classList.toggle('on', x === b); onPick && onPick(a); } },
        lg || a.name.slice(0, 1), h('span', { class: 'appbn' }, a.name));
      if (ui.playPkg === a.id) b.classList.add('on');
      return b;
    }));
  }).catch(() => box.replaceChildren(h('p', { class: 'hint' }, 'Could not load the apps')));
  return box;
}
function appResult(r) { // true = handled an error
  if (r.error === 'setup') { phoneSetupWatch(r.setup); return true; }
  if (r.error === 'wait') { toast('Please wait a moment and try again'); return true; }
  if (r.error === 'pick') { toast('Select an app first'); return true; }
  if (r.error === 'nosaved') { toast('Download this app once in the Phone first'); return true; }
  return false;
}
function playTargets() {
  const all = S.play.tiles.map(t => t.id);
  return ui.target === 'all' ? all : all.filter(id => ui.selected.has(id));
}
function addVideosModal() {
  const left = S.play.max - S.play.tiles.length;
  if (left <= 0) return toast(`The list is full (${S.play.max})`);
  const acc = ui.playAcc || (PP()[0] && PP()[0].id);
  let how = 'web';
  const ta = h('textarea', { class: 'text', placeholder: 'Paste video links, one per line', spellcheck: 'false' });
  const hint = h('p', { class: 'hint' });
  const feeds = h('div', {}, h('div', { class: 'sep' }), h('p', { class: 'hint' }, 'Or open an app or site to pick videos from:'),
    h('div', { class: 'feeds' }, FEED_BTN.map(([k, label]) => h('button', { class: 'feedbtn', title: `Open ${label}`, 'aria-label': `Open ${label}`, onclick: () => { closeModal(); feedPicker(k, label); } }, BR ? BR.brandIcon(k, 34) : label))));
  const seg = h('div', { class: 'seg' }, [['web', 'Web View'], ['app', 'App View']].map(([v, l]) => h('button', { 'data-v': v, onclick: () => { how = v; sync(); } }, l)));
  const picker = appPicker();
  const sync = () => {
    for (const b of seg.children) b.classList.toggle('on', b.dataset.v === how);
    feeds.classList.toggle('hidden', how === 'app'); picker.classList.toggle('hidden', how !== 'app');
    hint.textContent = how === 'web'
      ? `Web View: the link plays on the website. Account: ${((PP().find(p => p.id === acc)) || {}).name || '(create a Play account first)'}. You can add ${left} more. Videos load as you scroll to them.`
      : `App View: choose an app below, then paste the video links. They open only in that real app (for example TikTok), shown right here. You can add ${left} more.`;
  };
  const go = async () => {
    const urls = ta.value.split(/\s*\n\s*/).map(s => s.trim()).filter(Boolean);
    if (!urls.length) return ta.focus();
    if (how === 'web' && !PP().length) { toast('Create a Play account first'); closeModal(); return playAccountModal(); }
    const r = how === 'app' ? await tn.invoke('play:addApp', urls, ui.playPkg || '') : await tn.invoke('play:add', acc, urls);
    if (how === 'app' && appResult(r)) { if (r.error === 'setup') closeModal(); return; }
    if (r.error === 'mismatch') return toast('Clear the current videos before using another account');
    if (!r.added) return toast(r.skipped ? 'Those links are already in the list' : 'No valid links found');
    closeModal(); toast(`${r.added} added${r.skipped ? `, ${r.skipped} repeated link skipped` : ''}${r.full ? ' (list full)' : ''}`);
  };
  openModal('Add videos', h('div', { class: 'stack' }, seg, hint, picker, ta, h('button', { class: 'btn primary', onclick: go }, 'Add'), feeds));
  sync();
  setTimeout(() => ta.focus(), 40);
}

/* ---------- Play: Setup first, then Add video ---------- */
// The connection and identity of the account the videos run under: user agent, language, VPN, proxy and MAC address.
function setupForm(pid, label, done) {
  const p = PP().find(x => x.id === pid);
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
  if (!PP().length) {
    wrap.append(h('div', { class: 'bigicon' }, ic('grid', 34)), h('h2', {}, 'Play Video'), h('p', { class: 'hint' }, 'Create a Play account first. It is only for Play Video, so it does not show in your Accounts. The videos run under its logins, user agent and connection.'),
      h('button', { class: 'btn primary big', onclick: () => playAccountModal() }, 'New Play account'));
    return wrap;
  }
  const acc = h('select', {}, PP().map(p => h('option', { value: p.id }, `${p.name} (${platLabel(p.type)})`)));
  acc.value = ui.playAcc;
  acc.onchange = () => { ui.playAcc = acc.value; ui.wizKey = ''; renderPlay(); };
  const accField = h('div', { class: 'field' }, h('label', {}, 'Play account'), h('div', { class: 'row' }, h('div', { class: 'grow' }, acc), h('button', { class: 'btn', onclick: playAccountModal }, ic('plus', 14), 'New / manage')));
  if (step === 'setup') {
    wrap.append(h('h2', {}, 'Setup'),
      h('p', { class: 'hint' }, 'Set up how the videos open: user agent, language, VPN or proxy, and MAC address. The size of the videos stays as it is on a big screen. Press Next when it is ready, then add the video links.'),
      accField,
      setupForm(ui.playAcc, 'Next', info => { ui.playSummary = info; ui.playStep = 'add'; ui.wizKey = ''; renderPlay(); }));
    wrap.querySelector('.btn.primary.big').append(ic('chevR', 16));
    return wrap;
  }
  const p = PP().find(x => x.id === ui.playAcc), sum = ui.playSummary;
  const ta = h('textarea', { class: 'text', placeholder: 'Paste video links here, one per line', spellcheck: 'false' });
  ui.playHow = ui.playHow || 'web';
  const picker = appPicker(), webOnly = [];
  const seg = h('div', { class: 'seg' }, [['web', 'Web View'], ['app', 'App View']].map(([v, l]) => h('button', { 'data-v': v, onclick: () => { ui.playHow = v; syncHow(); } }, l)));
  const syncHow = () => {
    for (const b of seg.children) b.classList.toggle('on', b.dataset.v === ui.playHow);
    picker.classList.toggle('hidden', ui.playHow !== 'app');
    for (const x of webOnly) x.classList.toggle('hidden', ui.playHow === 'app');
    ta.placeholder = ui.playHow === 'app' ? 'Select an app above, then paste video links here, one per line' : 'Paste video links here, one per line';
  };
  const go = async () => {
    const urls = ta.value.split(/\s*\n\s*/).map(x => x.trim()).filter(Boolean);
    if (!urls.length) return ta.focus();
    if (ui.playHow === 'app') {
      const ra = await tn.invoke('play:addApp', urls, ui.playPkg || '');
      if (appResult(ra)) return;
      if (!ra.added) return toast('No valid links found');
      ta.value = ''; return toast(`${ra.added} added to the app${ra.full ? ' (list full)' : ''}`);
    }
    const r = await tn.invoke('play:add', ui.playAcc, urls);
    if (r.error === 'mismatch') return toast('Clear the current videos before using another account');
    if (!r.added) return toast('No valid links found');
    toast(`${r.added} added${r.full ? ' (list full)' : ''}`);
  };
  const hintP = h('p', { class: 'hint' }, 'Paste the links of the videos. They load as you scroll to them, under the setup you just made.'),
    chips = h('div', { class: 'chips' },
      h('span', { class: 'chip' }, `Account: ${p ? p.name : '-'}`),
      h('span', { class: 'chip' }, uaLabel(sum ? sum.ua : p && p.ua)),
      h('span', { class: 'chip' }, sum ? sum.net : p && p.proxy ? 'Own proxy' : p && p.vpnId ? 'VPN server' : 'Normal connection'));
  const sepEl = h('div', { class: 'sep' }), feedHint = h('p', { class: 'hint' }, 'Or open a feed that keeps playing new videos:'),
    feedRow = h('div', { class: 'feeds' }, FEED_BTN.map(([k, label]) => h('button', { class: 'feedbtn', title: `Open ${label} feed`, 'aria-label': `Open ${label} feed`, onclick: () => openFeed(k) }, BR ? BR.brandIcon(k, 34) : label)));
  webOnly.push(hintP, chips, sepEl, feedHint, feedRow);
  wrap.append(h('h2', {}, 'Add video'), seg, hintP, chips, picker,
    ta,
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { ui.playStep = 'setup'; ui.wizKey = ''; renderPlay(); } }, ic('chevL', 16), 'Setup'), h('span', { class: 'grow' }),
      h('button', { class: 'btn primary big', onclick: go }, ic('plus', 16), 'Add video')),
    sepEl, feedHint, feedRow);
  syncHow();
  setTimeout(() => ta.focus(), 40);
  return wrap;
}
// Built once and left alone, so nothing a person is typing is lost when the screen refreshes.
function renderWizard(stage) {
  const key = `${ui.playStep}|${ui.playAcc}|${PP().length}`;
  if (!ui.wiz || ui.wizKey !== key || ui.lastMode !== 'play' || stage.firstChild !== ui.wiz) {
    ui.wizKey = key; ui.wiz = buildWizard();
    stage.className = 'stage wizmode'; stage.style.gridTemplateColumns = ''; stage.style.gridAutoRows = '';
    stage.replaceChildren(ui.wiz);
  }
}
const FEEDS = { tiktok: 'https://www.tiktok.com/foryou', youtube: 'https://www.youtube.com/shorts', facebook: 'https://www.facebook.com/reel/', instagram: 'https://www.instagram.com/reels/' };
const SIZES = { xs: 170, s: 210, m: 270, l: 360 };
// Icon pressed: open the feed, or first pick one of the saved logins of that site.
async function feedPicker(key, label) {
  const acc = ui.playAcc || (PP()[0] && PP()[0].id);
  const links = (await tn.invoke('link:list').catch(() => [])).filter(x => (x.type === key || (key === 'youtube' && x.type === 'google')) && x.id !== acc);
  if (!links.length) return openFeed(key);
  openModal(`${label}`, h('div', { class: 'stack' }, h('p', { class: 'hint' }, 'Log in with a saved account, or open it as it is.'),
    ...links.map(x => h('button', { class: 'btn', onclick: async () => { const res = await tn.invoke('link:apply', x.id, acc); closeModal(); if (res !== 'ok') toast('That account is not logged in yet'); openFeed(key); } }, `${x.name}${x.signedIn ? '' : ' (not logged in)'}`)),
    h('button', { class: 'btn primary', onclick: () => { closeModal(); openFeed(key); } }, 'Open without changing login')));
}
async function openFeed(key) {
  if (!PP().length) { toast('Create a Play account first'); return playAccountModal(); }
  const r = await tn.invoke('play:add', ui.playAcc || PP()[0].id, [FEEDS[key]], true);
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
  if (!ui.playAcc || !PP().some(p => p.id === ui.playAcc)) ui.playAcc = P.profileId || (PP()[0] && PP()[0].id) || null;
  if (P.profileId) ui.playAcc = P.profileId;
  // rebuilt only when the accounts change, so an open list does not close by itself
  const accSig = JSON.stringify(PP().map(p => [p.id, p.name, p.type]));
  if (accSel.dataset.sig !== accSig) { accSel.dataset.sig = accSig; accSel.replaceChildren(...PP().map(p => h('option', { value: p.id }, `${p.name} (${platLabel(p.type)})`))); }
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
  const pr = PP().find(p => p.id === ui.playAcc);
  if (pr && ![barUA.br, barUA.os].includes(document.activeElement)) {
    barUA.str.value = pr.ua || ''; // the Update button works on what the account really uses
    if (barUA.last !== (pr.ua || '')) { barUA.last = pr.ua || ''; barUA.sync(pr.ua); barUA.br.title = barUA.os.title = pr.ua || 'Default computer browser'; }
  }

  if (!tiles.some(t => t.id === ui.big)) ui.big = null;
  if ((ui.focusSent || null) !== ui.big) { ui.focusSent = ui.big; tn.invoke('play:focus', ui.big); }
  if (!tiles.length) return renderWizard(stage);
  const height = stage.clientHeight - 24;
  let width = SIZES[ui.size] || SIZES.m, cols = 0;
  const fullSize = ui.size === 'full';
  if (fullSize) { width = Math.max(200, stage.clientWidth - 24); cols = 1; }
  else if (ui.size === 'fit' || !SIZES[ui.size]) { // every video the same size, filling the width with no gap on the side
    const avail = Math.max(200, stage.clientWidth - 24);
    cols = Math.max(1, Math.min(tiles.length, Math.round(avail / (SIZES.m + 8))));
    width = Math.floor((avail - (cols - 1) * 8) / cols);
  }
  stage.className = 'stage sz-' + ui.size + (ui.big ? ' one' : '');
  stage.style.gridTemplateColumns = ui.big ? (P.mobile ? 'minmax(0,520px)' : 'minmax(0,1fr)') : (cols ? `repeat(${cols},${width}px)` : `repeat(auto-fill,${width}px)`);
  stage.style.gridAutoRows = `${Math.max(160, ui.big || fullSize ? height : Math.min(height, Math.round(width * 1.6) + 30))}px`;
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
  const accent = p ? p.color : COLORS[0];
  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--on-accent', onColor(accent));
  $('#version').textContent = 'v' + niceVersion();
  $('#profiles').replaceChildren(...S.profiles.filter(pr => !pr.kind).map(pr => h('div', { class: 'pwrap' + (pr.id === S.activeProfileId && S.mode === 'browse' ? ' active' : ''), style: `--pc:${pr.color}` },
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
  for (const [id, mname, icon, label] of [['#navNew', null, 'plus', 'New'], ['#navPlay', 'play', 'play', 'Play Video'], ['#navApp', 'app', 'phone', 'Apps'], ['#navWeb', 'web', 'globe', 'Web'], ['#navVpn', 'vpn', 'shield', 'VPN'], ['#navCloud', 'cloud', 'cloud', 'Cloud Devices']]) {
    const nav = $(id);
    nav.classList.toggle('active', !!mname && S.mode === mname);
    nav.replaceChildren(navIcon(icon), h('span', {}, label));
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
  const cur0 = curTab(), loadingN = S.tabs.filter(t => t.loading).length, links = p && p.startUrl ? p.startUrl.split('\n').length : 0;
  let host0 = ''; try { host0 = cur0 ? new URL(cur0.url).hostname : ''; } catch {}
  $('#tabInfo').replaceChildren(
    ...(p ? [h('span', { class: 'chipi' }, h('span', { class: 'dot', style: `background:${p.color}` }), h('b', {}, p.name)),
      h('span', { class: 'chipi' }, h('b', {}, String(S.tabs.length)), S.tabs.length === 1 ? 'tab open' : 'tabs open'),
      ...(loadingN ? [h('span', { class: 'chipi' }, h('b', {}, String(loadingN)), 'loading')] : []),
      ...(host0 ? [h('span', { class: 'chipi' }, 'Now: ', h('b', {}, host0))] : []),
      h('span', { class: 'chipi', title: 'Links that open by themselves when you press +' }, h('b', {}, String(links)), links === 1 ? 'start link' : 'start links')] : [h('span', {}, 'No account yet')]));
  const cur = curTab();
  $('#loadbar').classList.toggle('on', !!(cur && cur.loading));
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
  if (ui.lastMode && ui.lastMode !== S.mode) pageEnter();
  const playing = S.mode === 'play';
  $('#browse').classList.toggle('hidden', S.mode !== 'browse');
  $('#play').classList.toggle('hidden', !playing);
  $('#app').classList.toggle('hidden', S.mode !== 'app');
  $('#web').classList.toggle('hidden', S.mode !== 'web');
  $('#vpn').classList.toggle('hidden', S.mode !== 'vpn');
  $('#cloud').classList.toggle('hidden', S.mode !== 'cloud');
  if (S.mode === 'vpn') updateVpn();
  if (S.mode === 'cloud') updateCloud();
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
  const cgrid = h('div', { class: 'appgrid' }), clab = h('div', { class: 'label hidden' }, 'My clones');
  const closeAll = h('button', { class: 'btn danger', onclick: () => tn.invoke('apps:closeAll') }, ic('close', 14), h('span', {}, 'Close all apps'));
  const viewer = h('div', { class: 'appviewer hidden' });
  const page = h('div', { class: 'page' },
    h('div', { class: 'pagehead' }, h('div', { class: 'bigicon sm' }, ic('phone', 24)), h('div', { class: 'grow' }, h('h2', {}, 'Apps'), h('p', { class: 'hint' }, 'Real Android apps from your cloud phone. Every app you download in the phone shows here by itself. Press an app to open it, press + for another copy of it.')),
      h('button', { class: 'btn', title: 'Make another copy of any app', onclick: () => clonerModal(false) }, ic('plus', 15), h('span', {}, 'Cloner')),
      h('button', { class: 'btn', title: 'Make many copies of one app at once', onclick: () => clonerModal(true) }, ic('plus', 15), h('span', {}, 'Multi Cloner')),
      h('button', { class: 'btn primary', onclick: () => tn.invoke('phone:open', '', false).then(phoneResult)  }, ic('phone', 15), h('span', {}, 'Phone'))),
    h('div', { class: 'appbar' }, h('label', { class: 'hint' }, 'Account'), acc, h('label', { class: 'hint' }, 'Open as'), seg, h('span', { class: 'grow' }), closeAll),
    note, grid, clab, cgrid,
    h('p', { class: 'hint' }, 'Open apps stay in the bar on top. Press Apps there to come back to this list without closing them. Each app has back, reload, home, zoom, mute and a user agent switch.'));
  $('#app').replaceChildren(viewer, page);
  appBuilt = { acc, seg, note, grid, cgrid, clab, closeAll, viewer, page };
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
  const { acc, seg, note, grid, cgrid, clab, closeAll, viewer, page } = appBuilt;
  const cur = S.openApps.find(a => a.id === S.activeAppId);
  viewer.classList.toggle('hidden', !cur); page.classList.toggle('hidden', !!cur);
  if (cur) {
    const sig = JSON.stringify([S.activeAppId, S.openApps, S.profiles.map(p => p.id + p.name)]);
    if (sig !== barSig) { barSig = sig; drawAppBar(viewer, cur); }
    return;
  }
  barSig = '';
  const AP = S.profiles.filter(p => !p.kind);
  if (!ui.appAcc || !AP.some(p => p.id === ui.appAcc)) ui.appAcc = S.activeProfileId || (AP[0] && AP[0].id) || null;
  const accSig = AP.map(p => p.id + p.name).join('|');
  if (acc.dataset.sig !== accSig) { acc.dataset.sig = accSig; acc.replaceChildren(...AP.map(p => h('option', { value: p.id }, p.name))); }
  if (ui.appAcc) acc.value = ui.appAcc;
  for (const b of seg.children) b.classList.toggle('on', b.dataset.v === S.settings.appDevice);
  const prof = S.profiles.find(p => p.id === ui.appAcc), pref = S.settings.appDevice;
  note.textContent = pref === 'auto'
    ? `Account user agent: ${prof ? `"${prof.name}"` : 'this account'} opens apps as ${uaLabel(prof && prof.ua)}.`
    : `Apps open as ${APP_DEVS.find(d => d[0] === pref)[1]}, whatever the account user agent is.`;
  closeAll.classList.toggle('hidden', !S.openApps.length);
  for (const e of [acc, seg, ...acc.parentNode.querySelectorAll('label')]) e.classList.add('hidden');
  note.textContent = '';
  if (!ui.phoneAt || Date.now() - ui.phoneAt > 4000) {
    ui.phoneAt = Date.now();
    tn.invoke('phone:clones').then(c => { const j = JSON.stringify(c); if (j !== ui.cloneJ) { ui.cloneJ = j; ui.clones = c; appSig = ''; if (S.mode === 'app') updateApp(); } }).catch(() => {});
    tn.invoke('phone:apps').then(l => { const j = JSON.stringify(l); if (j !== ui.phoneJ) { ui.phoneJ = j; ui.phoneApps = l; appSig = ''; if (S.mode === 'app') updateApp(); } }).catch(() => {});
  }
  const open = k => { const own = (S.apps.find(a => a.key === k) || {}).pid; return S.openApps.find(a => a.key === k && a.pid === (own || ui.appAcc)); };
  const sig = JSON.stringify([ui.phoneJ || '', ui.cloneJ || '']);
  if (sig === appSig) return;
  appSig = sig;
  const apps = ui.phoneApps || [];
  const openIt = (id, clone) => tn.invoke('phone:open', id, clone).then(r => clone ? cloneResult(r) : phoneResult(r));
  const clones = ui.clones || [];
  clab.classList.toggle('hidden', !clones.length);
  cgrid.replaceChildren(...clones.map(c => {
    const lg = BR ? BR.appIcon(c, 58) : null;
    return h('div', { class: 'appcard' },
      h('button', { class: 'appmain', title: `Open ${c.label}`, onclick: () => tn.invoke('phone:cloneOpen', c.id) },
        lg ? h('span', { class: 'appico plain' }, lg) : h('span', { class: 'appico', style: 'background:#6f8cff;color:#0b0f17' }, c.label.slice(0, 2)),
        h('span', { class: 'appn' }, c.label), h('span', { class: 'apps' }, 'Clone | tap to open')),
      h('button', { class: 'appx appdel', title: 'Delete this clone and clear everything in it', onclick: async () => { if (await ask(`Delete \"${c.label}\"? Its logins and chats are cleared for ever.`, 'Delete', true)) { await tn.invoke('phone:cloneDelete', c.id); ui.cloneJ = ''; ui.phoneAt = 0; appSig = ''; updateApp(); } } }, ic('trash', 14)));
  }));
  if (!apps.length) { grid.replaceChildren(h('p', { class: 'hint' }, 'No apps yet. Press Phone, open Play Store in the phone and download an app. It comes here by itself, and stays here even if you delete the cloud device.')); return; }
  grid.replaceChildren(...apps.map(a => {
    const keys = [a.name.toLowerCase().replace(/[^a-z0-9]/g, ''), a.name.toLowerCase().split(' ')[0], 'twitter'], key = BR && keys.find(k => BR.has(k) && (k !== 'twitter' || /^x/i.test(a.name))), logo = BR ? BR.appIcon(a, 58) : (key ? BR.brandIcon(key, 58) : null);
    return h('div', { class: 'appcard' },
      h('button', { class: 'appmain', title: `Open ${a.name}`, onclick: () => openIt(a.id, false) },
        logo ? h('span', { class: 'appico plain' }, logo) : h('span', { class: 'appico', style: 'background:#6f8cff;color:#0b0f17' }, a.name.slice(0, 2)),
        h('span', { class: 'appn' }, a.name), h('span', { class: 'apps' }, a.fixed && !a.saved ? 'Tap to download' : 'Tap to open')),
      h('button', { class: 'appx', title: 'Clone this app (a new copy with a fresh login)', onclick: () => openIt(a.id, true) }, ic('plus', 14)),
      a.fixed ? null : h('button', { class: 'appx appdel', title: 'Remove this app from Tab Nest Store', onclick: async () => { if (await ask(`Remove \"${a.name}\" from Tab Nest Store? It stays in the phones that already have it.`, 'Remove', true)) { await tn.invoke('phone:remove', a.id); ui.phoneAt = 0; ui.phoneJ = ''; appSig = ''; updateApp(); } } }, ic('trash', 14)));
  }));
}

function cloneResult(r) {
  if (r && r.ok) { ui.phoneAt = 0; ui.cloneJ = ''; return toast('Cloning: ' + r.made.join(', ')); }
  if (r && r.error === 'nosaved') return toast('Open this app once in the Phone and download it first, then clone it');
  if (r && r.error) return r.error === 'setup' ? phoneResult(r) : toast('Could not clone. Please try again');
}
// Cloner: pick any app, get another copy (own login). Multi Cloner: many copies at once. The copies open on screen as phone windows.
async function clonerModal(multi) {
  const apps = (await tn.invoke('phone:apps').catch(() => [])).filter(a => !a.fixed || a.saved);
  if (!apps.length) return toast('No saved apps yet. Open Phone and download the app first');
  const sel = h('select', {}, apps.map(a => h('option', { value: a.id }, a.name)));
  const cnt = h('input', { class: 'text', type: 'number', min: '1', max: '10', value: '2', style: 'width:90px' });
  const go = async n => { closeModal(); cloneResult(await tn.invoke('phone:clone', sel.value, n)); };
  if (multi) return openModal('Multi Cloner', h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('label', {}, 'App'), sel), h('div', { class: 'field' }, h('label', {}, 'How many copies (1 to 10)'), cnt),
    h('p', { class: 'hint' }, 'Every copy opens on screen as its own phone: WhatsApp 1, WhatsApp 2 ... each with a fresh login.'),
    h('button', { class: 'btn primary', onclick: () => go(Math.max(1, Math.min(10, Number(cnt.value) || 1))) }, 'Clone')));
  openModal('Cloner', h('div', { class: 'stack' },
    ...apps.map(a => { const lg = BR ? BR.appIcon(a, 36) : null;
      return h('div', { class: 'row' }, lg || h('span', {}), h('b', { class: 'grow' }, a.name), h('button', { class: 'btn primary', onclick: async () => { closeModal(); cloneResult(await tn.invoke('phone:clone', a.id, 1)); } }, 'Clone')); }),
    h('p', { class: 'hint' }, 'The copy opens on screen as "App 1", "App 2" ... with nothing logged in. Closing its window keeps it. Delete it from the Apps page to clear it.')));
}

// Phone setup: started by the person's first press, progress is shown until it ends.
let phoneWatch = 0;
function phoneResult(r) {
  if (!r || !r.error) return;
  if (r.error === 'setup') return phoneSetupWatch(r.setup);
  toast('Please wait a moment and try again');
}
function phoneSetupWatch(first) {
  if (first && first.error) return toast(first.error);
  toast((first && first.msg) || 'Phone setup started. Keep the internet on');
  if (phoneWatch) return;
  let last = '';
  phoneWatch = setInterval(async () => {
    const st = await tn.invoke('phone:setup').catch(() => null);
    const text = st && (st.error || st.msg);
    if (text && text !== last) { last = text; toast(text); }
    if (!st || !st.running) { clearInterval(phoneWatch); phoneWatch = 0; }
  }, 3000);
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

/* ---------- Cloud devices: separate virtual phones, tablets and PCs ---------- */
// Each device has its own logins, browser identity (user agent), MAC, apps and connection, and opens in its own window shaped like that device.
const CLOUD_KINDS = [
  ['android', 'Android phone', '412 x 915', 'phone'], ['atab', 'Android tablet', '800 x 1280', 'tablet'], ['windows', 'Windows PC', 'Desktop window', 'monitor']
];
const CLOUD_TABS = [['all', 'All'], ['run', 'Running'], ['android', 'Android'], ['atab', 'Android Tab'], ['windows', 'Windows']];
const CLOUD_BROWSER_LIST = {
  android: [['chrome', 'Chrome'], ['chromebeta', 'Chrome Beta'], ['samsung', 'Samsung Internet'], ['edge', 'Edge'], ['firefox', 'Firefox'], ['opera', 'Opera'], ['brave', 'Brave']],
  iphone: [['safari', 'Safari'], ['chrome', 'Chrome'], ['edge', 'Edge'], ['firefox', 'Firefox']],
  windows: [['chrome', 'Chrome'], ['chromebeta', 'Chrome Beta'], ['edge', 'Edge'], ['firefox', 'Firefox'], ['opera', 'Opera'], ['brave', 'Brave']],
  mac: [['safari', 'Safari'], ['chrome', 'Chrome'], ['chromebeta', 'Chrome Beta'], ['edge', 'Edge'], ['firefox', 'Firefox'], ['opera', 'Opera'], ['brave', 'Brave']]
};
CLOUD_BROWSER_LIST.atab = CLOUD_BROWSER_LIST.android; CLOUD_BROWSER_LIST.ipad = CLOUD_BROWSER_LIST.iphone;
const CLOUD_BROWSER_DEF = { android: 'chrome', atab: 'chrome', iphone: 'safari', ipad: 'safari', windows: 'chrome', mac: 'safari' };
const cloudKind = k => CLOUD_KINDS.find(c => c[0] === k) || CLOUD_KINDS[0];
const CD = () => S.profiles.filter(p => p.kind === 'cloud');
const cloudRunning = p => (S.counts[p.id] || 0) > 0;
const gbText = n => n >= 1024 ? `${n / 1024} TB` : `${n} GB`;
function cloudNet(p) {
  if (p.proxy) return 'Own proxy';
  const v = S.vpn.servers.find(x => x.id === p.vpnId);
  return v ? `VPN: ${v.name}` : S.vpn.active ? 'App VPN' : 'Direct';
}
let CAT = null; // the model catalog, loaded once
const loadCatalog = () => CAT ? Promise.resolve(CAT) : tn.invoke('cloud:catalog').then(r => (CAT = r));
let CATIDX = null, catLoading = false;
const catIndex = () => CATIDX || (CAT ? (CATIDX = new Map(CAT.list.map(m => [m.id, m]))) : null);
const PV = window.TNPreview || null; // drawn pictures of the models (devpreview.js)
// Search text of a model: brand, name, model numbers (SM-S938B, iPhone17,2, A3084 ...), chip, year. Spaces, dashes and commas are ignored.
const normQ = s => String(s || '').toLowerCase().replace(/[^a-z0-9+]/g, '');
const modelHay = m => m._hay || (m._hay = normQ([m.brand, m.name, m.code, m.uaModel, m.alt, m.chip, m.year, m.region, m.os].join(' ')));
function modelScore(m, tokens) {
  const hay = modelHay(m);
  for (const t of tokens) if (!hay.includes(t)) return -1;
  const nm = normQ(m.name), codes = [m.code, m.uaModel].concat(String(m.alt || '').split(' ')).map(normQ).filter(Boolean);
  let sc = 0;
  for (const t of tokens) { if (codes.includes(t)) sc += 50; else if (codes.some(c => c.startsWith(t))) sc += 20; if (nm === t) sc += 40; else if (nm.startsWith(t)) sc += 10; }
  return sc + (m.year || 0) / 10000;
}
// RAM + storage versions of a model (the same rule the main process uses)
function modelConfigs(m) {
  const min = r => r <= 2 ? 8 : r <= 4 ? 32 : r <= 6 ? 64 : 128, out = [];
  for (const r of m.ram) for (const s of m.st) if (m.kind === 'iphone' || m.kind === 'ipad' || m.ram.length === 1 || s >= (r > 8 ? 256 : min(r))) out.push({ ram: r, st: s });
  return out.length ? out : [{ ram: m.ram[0] || 4, st: m.st[0] || 64 }];
}
const timeAgo = t => { if (!t) return 'not yet'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
let cloudBuilt = null, cloudSig = '';
function updateCloud() {
  if (!cloudBuilt) {
    const upd = h('div', { class: 'cloudupd' }), stats = h('div', { class: 'cloudstats' }), grid = h('div', { class: 'devgrid' });
    const q = h('input', { class: 'text', placeholder: 'Search devices', spellcheck: 'false', style: 'max-width:240px' });
    q.addEventListener('input', () => { ui.cloudQ = q.value; cloudSig = ''; updateCloud(); });
    const seg = h('div', { class: 'seg cloudtabs' }, CLOUD_TABS.map(([v, l]) => h('button', { 'data-v': v, onclick: () => { ui.cloudF = v; cloudSig = ''; updateCloud(); } }, l)));
    const bar = h('div', { class: 'devfilter' }, seg, q);
    $('#cloud').replaceChildren(h('div', { class: 'page' },
      h('div', { class: 'pagehead' }, h('div', { class: 'bigicon sm' }, ic('cloud', 26)),
        h('div', { class: 'grow' }, h('h2', {}, 'Cloud Devices'), h('p', { class: 'hint' }, 'Phones, tablets and PCs of any brand and model. Each one keeps its own logins, browser, MAC, apps and connection, and opens in its own window.')),
        h('div', { class: 'row', style: 'flex-wrap:wrap;justify-content:flex-end' },
          h('button', { class: 'btn', title: 'Add one ready-made device of every kind', onclick: addReady }, ic('plus', 15), h('span', {}, 'Ready-made')),
          h('button', { class: 'btn', title: 'Arrange all running device windows in a grid on the screen', onclick: async () => { const n = await tn.invoke('cloud:tile'); toast(n ? `${n} window${n === 1 ? '' : 's'} arranged` : 'No device is running'); } }, ic('grid', 15), h('span', {}, 'Tile windows')),
          h('button', { class: 'btn', title: 'Give every device a freshly generated user agent', onclick: async () => { if (!(await ask('Give every device a new, different user agent? Logins stay. Running devices switch on their next page.', 'Renew all'))) return; const n = await tn.invoke('cloud:renewAll', false); cloudSig = ''; toast(`${n} device${n === 1 ? '' : 's'} got a new user agent`); } }, ic('reload', 15), h('span', {}, 'New identities')),
          h('button', { class: 'btn', title: 'Close every device window', onclick: () => tn.invoke('cloud:stopAll') }, ic('stop', 15), h('span', {}, 'Stop all')),
          h('button', { class: 'btn primary', onclick: () => cloudModal() }, ic('plus', 15), h('span', {}, 'New device')))),
      upd, stats, bar, grid));
    cloudBuilt = { upd, stats, grid, seg };
  }
  if (!CAT && !catLoading) { catLoading = true; loadCatalog().then(() => { cloudSig = ''; updateCloud(); }).catch(() => { catLoading = false; }); }
  const list = CD();
  const sig = JSON.stringify([!!CAT, ui.cloudF, ui.cloudQ, S.apps.length, S.cloudUpd, S.cloudInfo, ui.cloudNet, list.map(p => [p.id, p.name, p.color, p.ua, p.cloud, p.vpnId, p.proxy && p.proxy.server, p.startUrl, cloudRunning(p)]), S.vpn.servers.map(v => v.id + v.name), S.vpn.active]);
  if (sig === cloudSig) return;
  cloudSig = sig;
  const { upd, stats, grid, seg } = cloudBuilt, running = list.filter(cloudRunning).length, F = ui.cloudF || 'all', Q = (ui.cloudQ || '').trim().toLowerCase();
  const kindOf = p => (p.cloud && p.cloud.preset) || 'android';
  const count = v => v === 'all' ? list.length : v === 'run' ? running : list.filter(p => kindOf(p) === v).length;
  for (const b of seg.children) { b.classList.toggle('on', b.dataset.v === F); b.replaceChildren(CLOUD_TABS.find(t => t[0] === b.dataset.v)[1], h('small', {}, String(count(b.dataset.v)))); }
  const shown = list.filter(p => (F === 'all' || (F === 'run' && cloudRunning(p)) || kindOf(p) === F) && (!Q || (p.name + ' ' + ((p.cloud && p.cloud.model) || '')).toLowerCase().includes(Q)));
  const U = S.cloudUpd || {}, I = S.cloudInfo || {};
  upd.replaceChildren(
    h('div', { class: 'cu-dot' + (U.at ? '' : ' off') }),
    h('div', { class: 'grow' }, h('b', {}, 'Auto-update every day'),
      h('small', {}, `Chrome ${U.chrome || '...'} | Beta ${U.beta || '...'} | Edge ${U.edge || '...'} | Firefox ${U.firefox || '...'} | iOS ${U.ios || '...'} | Android ${U.android || '...'} | checked ${timeAgo(U.at)}${U.at ? (U.online ? '' : ' (offline, retries when the internet is back)') : ''}${U.count ? ` | ${U.count} device${U.count === 1 ? '' : 's'} moved to the newest version` : ''}. Checks every hour by itself. Apps open as the real websites, so they are always the newest version.`)),
    h('button', { class: 'btn', title: 'Every new version found online and how many devices were updated', onclick: () => updateLogModal() }, 'Update log'),
    h('button', { class: 'btn', onclick: async e => { const b = e.currentTarget; b.disabled = true; const r = await tn.invoke('cloud:update'); b.disabled = false; toast(r && r.online ? `Updated: Chrome ${r.chrome}, Beta ${r.beta}` : 'No internet: kept the built-in newest versions'); } }, ic('reload', 15), 'Update now'));
  stats.replaceChildren(
    h('div', { class: 'cstat' }, h('b', {}, String(list.length)), h('span', {}, list.length === 1 ? 'device' : 'devices')),
    h('div', { class: 'cstat' }, h('b', { style: running ? 'color:var(--ok)' : '' }, String(running)), h('span', {}, 'running')),
    I.models ? h('div', { class: 'cstat' }, h('b', {}, I.models.toLocaleString()), h('span', {}, `models | ${I.configs.toLocaleString()} versions`)) : null,
    I.total ? h('div', { class: 'cstat' }, h('b', {}, String(I.total)), h('span', {}, 'apps in Tab Nest Store')) : null);
  grid.replaceChildren(...shown.map(p => {
    const run = cloudRunning(p), C = p.cloud || {}, k = cloudKind(C.preset), tag = (icon, text) => h('span', { class: 'devtag' }, ic(icon, 12), text);
    const links = p.startUrl ? p.startUrl.split('\n').length : 0;
    const net = (ui.cloudNet || {})[p.id], nApps = (Array.isArray(C.installed) ? C.installed.length : (S.cloudInfo && S.cloudInfo.defaults) || 0) + (C.apps || []).length;
    const br = (CLOUD_BROWSER_LIST[C.preset] || []).find(b => b[0] === (C.browser || CLOUD_BROWSER_DEF[C.preset]));
    return h('div', { class: 'devcard' + (run ? ' run' : ''), style: `--dc:${p.color}`, title: 'Click to configure', onclick: e => { if (!e.target.closest('button')) cloudModal(p); } },
      h('div', { class: 'devart' }, (() => { const cm = catIndex() && catIndex().get(C.catalogId); return PV && cm ? PV.svg(cm, p.color, { px: 132 }) : h('div', { class: 'devshape ' + k[0] }); })(), h('span', { class: 'devstate' }, h('i'), run ? 'Running' : 'Stopped')),
      h('div', { class: 'devbody' },
        h('div', { class: 'devname', title: p.name }, p.name),
        h('div', { class: 'devmeta', title: p.ua }, `${C.model || k[1]}${br ? ' | ' + br[1] : ''}`),
        h('div', { class: 'devmeta sub' }, [C.ram ? `${C.ram} GB RAM` : '', C.st ? gbText(C.st) : '', C.mac && C.mac.wifi ? fmtMac(C.mac.wifi) : ''].filter(Boolean).join(' | ')),
        h('div', { class: 'devtags' }, tag(k[3], C.w ? `${C.w} x ${C.h}` : k[2]), tag('globe', cloudNet(p)), tag('cloud', `${nApps} apps`), links ? tag('link', `${links} start ${links === 1 ? 'link' : 'links'}`) : null),
        net ? h('div', { class: 'devnet' + (net.error ? ' bad' : '') }, ...(net.error ? [h('span', {}, 'No answer: ' + net.via)] : [flag(net.country), h('b', {}, net.ip), h('span', {}, `${countryName(net.country)} | ${net.via}`)])) : null),
      h('div', { class: 'devact' },
        h('button', { class: 'btn primary', onclick: () => cloudStart(p) }, ic(run ? 'external' : 'power', 15), run ? 'Show' : 'Start'),
        run ? h('button', { class: 'btn', title: 'Stop this device (closes its windows)', onclick: () => tn.invoke('cloud:stop', p.id) }, ic('stop', 15)) : null,
        h('button', { class: 'btn', title: 'New user agent for this device (made fresh, never reused)', onclick: async () => { const u = await tn.invoke('cloud:renew', p.id, false); cloudSig = ''; toast(u ? 'New user agent: ' + (/Chrome\/([\d.]+)|Version\/([\d.]+)/.exec(u) || ['', ''])[0] : 'Could not renew'); } }, ic('reload', 15)),
        h('button', { class: 'btn', title: 'Tab Nest Store: install or import apps on this device', onclick: () => appsModal(p) }, ic('cloud', 15)),
        h('button', { class: 'btn', title: 'Check IP, country and server this device uses', onclick: () => cloudCheck(p) }, ic('globe', 15)),
        h('button', { class: 'btn', title: 'Log in with a saved social or email account', onclick: () => quickLogin(p.id) }, ic('users', 15)),
        h('button', { class: 'btn', title: 'Configure this device', onclick: () => cloudModal(p) }, ic('edit', 15)),
        h('button', { class: 'btn danger', title: 'Move to the recycle bin', onclick: async () => { if (await ask(`Move "${p.name}" to the recycle bin?`, 'Move to bin', true)) await tn.invoke('profile:delete', p.id); } }, ic('trash', 15))));
  }), h('button', { class: 'devnew', onclick: () => cloudModal() }, h('span', { class: 'plusbox' }, ic('plus', 24)), h('b', {}, 'New cloud device'), h('span', { class: 'hint' }, 'Any phone, tablet or PC model')));
}
async function addReady() { const n = await tn.invoke('cloud:ready'); toast(`${n} ready-made devices added`); }
async function cloudStart(p) {
  const r = await tn.invoke('cloud:launch', p.id);
  if (!r) return toast('Could not start this device');
  if (r.mac && !['', 'same', 'ok'].includes(r.mac)) toast(r.mac === 'ignored' ? 'This PC\'s network driver did not accept the MAC' : 'The PC MAC was not changed');
  else toast(cloudRunning(p) ? `${p.name} is in front` : `${p.name} opened in its own window`);
}
async function cloudCheck(p) {
  toast('Checking the connection...');
  ui.cloudNet = ui.cloudNet || {};
  const r = await tn.invoke('cloud:check', p.id);
  if (!r) return toast('Could not check');
  ui.cloudNet[p.id] = r; cloudSig = ''; updateCloud();
  toast(r.error ? `No answer (${r.via})` : `${r.ip} | ${countryName(r.country)} | ${r.via}`);
}
// Tab Nest Store: every app is ready, one click puts it on the device; or import any website as an app
async function appsModal(p) {
  let data = await tn.invoke('cloud:apps', p.id), cat = 'All', query = '';
  if (!data) return toast('Device not found');
  const list = h('div', { class: 'storelist' }), tabs = h('div', { class: 'mfilter' }), count = h('span', { class: 'hint' });
  const icon = a => {
    const bk = BR && (BR.brandOf(a.u)); if (bk) return BR.brandIcon(bk, 34);
    const t = h('span', { class: 'bicon dotico', style: 'width:34px;height:34px' }, a.n.slice(0, 1).toUpperCase());
    try { const host = new URL(a.u).hostname, im = new Image(); im.alt = ''; im.decoding = 'async'; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.onload = () => { if (im.naturalWidth < 16) return; t.textContent = ''; t.style.background = '#fff'; t.style.padding = '4px'; im.style.cssText = 'width:100%;height:100%;object-fit:contain;border-radius:6px'; t.append(im); }; im.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=128'; } catch {}
    return t;
  };
  const set = async (op, a, b) => { await tn.invoke('cloud:appset', p.id, op, a, b); data = await tn.invoke('cloud:apps', p.id); draw(); };
  const draw = () => {
    tabs.replaceChildren(...['All', 'Installed', ...data.cats].map(c => h('button', { class: cat === c ? 'on' : '', onclick: () => { cat = c; draw(); } }, c)));
    const q = query.trim().toLowerCase();
    const rows = data.store.filter(a => (cat === 'All' || (cat === 'Installed' ? a.i : a.c === cat)) && (!q || a.n.toLowerCase().includes(q)));
    count.textContent = `${data.store.filter(a => a.i).length} installed | ${data.store.length} in the store`;
    list.replaceChildren(...rows.map(a => h('div', { class: 'storeitem' }, icon(a), h('div', { class: 'grow' }, h('b', {}, a.n), h('small', {}, a.c)),
      a.i ? h('button', { class: 'btn', onclick: () => set('uninstall', a.k) }, 'Remove') : h('button', { class: 'btn primary', onclick: () => set('install', a.k) }, 'Install'))));
    if (!rows.length) list.replaceChildren(h('p', { class: 'hint' }, 'Nothing here. Import an app below.'));
  };
  const search = h('input', { class: 'text', placeholder: 'Search the store', spellcheck: 'false' });
  search.addEventListener('input', () => { query = search.value; draw(); });
  const iN = h('input', { class: 'text', placeholder: 'App name', maxlength: '30' }), iU = h('input', { class: 'text', placeholder: 'https://link-of-the-app.com', spellcheck: 'false' });
  const imp = async () => { if (!iN.value.trim() || !iU.value.trim()) return toast('Type a name and a link'); const ok = await tn.invoke('cloud:appset', p.id, 'import', iN.value, iU.value); if (!ok) return toast('The link is not valid'); iN.value = iU.value = ''; data = await tn.invoke('cloud:apps', p.id); cat = 'Imported'; draw(); toast('App imported'); };
  iU.addEventListener('keydown', e => { if (e.key === 'Enter') imp(); });
  draw();
  openModal(`Tab Nest Store | ${p.name}`, h('div', { class: 'stack' },
    h('div', { class: 'row' }, search, h('button', { class: 'btn', title: 'Put every app of the store on the device', onclick: () => set('installAll') }, 'Install all'), h('button', { class: 'btn', title: 'Back to the ready-made set', onclick: () => set('reset') }, 'Reset')),
    tabs, count, list,
    h('div', { class: 'sep' }),
    h('div', { class: 'field' }, h('label', {}, 'Import an app (any website becomes an app on this device)'), h('div', { class: 'row' }, iN, iU, h('button', { class: 'btn primary', onclick: imp }, ic('plus', 15), 'Import'))),
    (() => {
      const box = h('textarea', { class: 'text uabox', rows: '4', placeholder: 'Many at once, one per line:\nMy Shop | https://myshop.com\nhttps://example.com' });
      const go = h('button', { class: 'btn', onclick: async () => {
        let ok = 0, bad = 0;
        for (const line of box.value.split(/\r?\n/).map(x => x.trim()).filter(Boolean)) {
          const [a, b] = line.includes('|') ? line.split('|').map(x => x.trim()) : [line.replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0], line];
          if (a && b && await tn.invoke('cloud:appset', p.id, 'import', a, /^https?:\/\//i.test(b) ? b : 'https://' + b)) ok++; else bad++;
        }
        box.value = ''; data = await tn.invoke('cloud:apps', p.id); draw(); toast(`${ok} imported${bad ? `, ${bad} not valid` : ''}`);
      } }, ic('plus', 15), 'Import list');
      return h('details', { class: 'field' }, h('summary', {}, 'Import many apps at once'), box, go);
    })(),
    h('p', { class: 'hint' }, 'Apps open as their real websites inside the device. The device home screen also has a Tab Nest Store icon, so you can install apps from inside the phone too.')), true);
}
async function cloudModal(p) {
  const isNew = !p, C = (p && p.cloud) || {};
  const cat = await loadCatalog();
  let color = p ? p.color : ['#22d3ee', '#a56bff', '#ff7a90', '#4fd1a5', '#ffb454', '#38bdf8', '#f472b6', '#a3e635'][CD().length % 8];
  let preset = C.preset || 'android', catId = C.catalogId || '', brand = '', mq = '', cfgI = 0, custom = false;
  const byId = id => cat.list.find(m => m.id === id) || null;
  const cur0 = byId(catId);
  if (cur0) brand = cur0.brand; else if (!isNew) custom = true; // an older device whose model is not in the list keeps its own settings until a model is picked
  const name = h('input', { class: 'text', placeholder: 'Device name, e.g. Phone 1', maxlength: '24', value: p ? p.name : `${cloudKind(preset)[1]} ${CD().length + 1}` });
  let nameTouched = !isNew; name.addEventListener('input', () => { nameTouched = true; });
  const model = h('input', { class: 'text', placeholder: 'Model name (pick below or type your own)', maxlength: '40', value: C.model || '' });
  const sw = h('div', { class: 'swatches' }), typeTiles = h('div', { class: 'ptiles' });
  const brandSel = h('select', {}), modelSel = h('select', { class: 'modelsel' }), cfgSel = h('select', {});
  const mSearch = h('input', { class: 'text', placeholder: 'Model name or model number: Galaxy S25, SM-S938B, 23127PN0CG, Pixel 10...', spellcheck: 'false', autocomplete: 'off' });
  const gal = h('div', { class: 'mgal' }), pvBox = h('div', { class: 'pvbox' });
  let galN = 36, galKey = '';
  const specs = h('div', { class: 'specs' });
  const numIn = (v, min, max, step, ph) => h('input', { class: 'text', type: 'number', min, max, step, placeholder: ph || '', value: v == null || v === '' ? '' : String(v) });
  const wI = numIn(C.w, 280, 4000, 1, 'Width'), hI = numIn(C.h, 400, 4000, 1, 'Height'), dI = numIn(C.dpr, 1, 5, 0.05, 'Pixel ratio'), coresI = numIn(C.cores, 2, 64, 1, 'CPU cores');
  const browserSel = h('select', {});
  const touch = h('input', { type: 'checkbox' }); touch.checked = C.touch !== false;
  const wifi = h('input', { class: 'text', placeholder: 'Wi-Fi MAC', spellcheck: 'false', maxlength: '17', value: C.mac && C.mac.wifi ? fmtMac(C.mac.wifi) : '' });
  const bt = h('input', { class: 'text', placeholder: 'Bluetooth MAC', spellcheck: 'false', maxlength: '17', value: C.mac && C.mac.bt ? fmtMac(C.mac.bt) : '' });
  const macOn = h('input', { type: 'checkbox' }); macOn.checked = C.macApply === true;
  const adapter = h('select', {});
  let adapters = [];
  tn.invoke('mac:list').then(r => { adapters = r.adapters || []; adapter.replaceChildren(h('option', { value: '' }, adapters.length ? 'Choose the PC network adapter...' : (r.supported ? 'No adapter found' : 'PC MAC change works on Windows only')), ...adapters.map(a => h('option', { value: a.guid }, `${a.name}${a.up ? '' : ' (off)'} | ${fmtMac(a.mac)}`))); adapter.value = C.adapter || ''; }).catch(() => {});
  const rollMac = async (el, both) => { el.value = fmtMac(await tn.invoke('mac:random')); if (both) bt.value = fmtMac(await tn.invoke('mac:random')); };
  if (!wifi.value) { rollMac(wifi, true); }
  const modelsOf = () => {
    if (!mq) return cat.list.filter(m => m.kind === preset && (!brand || m.brand === brand));
    const tokens = mq.split(/\s+/).map(normQ).filter(Boolean);
    if (!tokens.length) return cat.list.filter(m => m.kind === preset && (!brand || m.brand === brand));
    return cat.list.map(m => [m, modelScore(m, tokens)]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1] || b[0].year - a[0].year).map(x => x[0]);
  };
  const drawBrands = () => {
    const bl = cat.brands[preset] || [];
    if (!bl.includes(brand)) brand = bl[0] || '';
    const cnt = {}; for (const m of cat.list) if (m.kind === preset) cnt[m.brand] = (cnt[m.brand] || 0) + 1;
    brandSel.replaceChildren(...bl.map(b => h('option', { value: b }, `${b} (${cnt[b] || 0})`)));
    brandSel.value = brand;
  };
  const drawGallery = ms => {
    const key = mq + '|' + preset + '|' + brand; if (key !== galKey) { galKey = key; galN = 36; }
    if (!ms.length) return gal.replaceChildren(h('p', { class: 'hint' }, 'No model matches. Try the model number, a shorter name, or clear the search.'));
    const pick = m => {
      if (m.kind !== preset) { catId = m.id; custom = false; cfgI = 0; drawModels(); fillFromModel(); return; }
      catId = m.id; custom = false; cfgI = 0; modelSel.value = catId;
      if (m.brand !== brand) { brand = m.brand; brandSel.value = brand; }
      drawConfigs(); fillFromModel();
      for (const c of gal.querySelectorAll('.mcard')) c.classList.toggle('on', c.dataset.id === catId);
    };
    const kindName = k => (cloudKind(k) || [])[1] || k;
    const cards = ms.slice(0, galN).map(m => {
      const id = m.code || m.uaModel || (m.alt ? m.alt.split(' ')[0] : '');
      const c = h('button', { class: 'mcard' + (m.id === catId ? ' on' : ''), type: 'button', title: m.name, onclick: () => pick(m) },
        PV ? PV.svg(m, color, { small: true, px: 84 }) : h('span', {}),
        h('b', {}, m.name), h('small', {}, [id, m.year || ''].filter(Boolean).join(' | ')), mq ? h('small', { class: 'mk' }, `${m.brand} | ${kindName(m.kind)}`) : null);
      c.dataset.id = m.id; return c;
    });
    if (ms.length > galN) cards.push(h('button', { class: 'btn mmore', type: 'button', onclick: () => { galN += 36; drawGallery(ms); } }, `Show more (${ms.length - galN} left)`));
    gal.replaceChildren(...cards);
  };
  const drawModels = () => {
    const ms = modelsOf();
    if (!ms.some(m => m.id === catId) && !custom) catId = ms[0] ? ms[0].id : '';
    const cm = byId(catId);
    if (cm && cm.kind !== preset) { preset = cm.kind; drawTypes(); drawBrowsers(); }
    if (cm && cm.brand !== brand) { brand = cm.brand; drawBrands(); }
    const opts = ms.slice(0, 400); if (cm && !opts.includes(cm)) opts.unshift(cm);
    modelSel.replaceChildren(...(catId ? [] : [h('option', { value: '' }, custom ? 'Keep this device\'s own model' : ms.length ? 'Choose a model' : 'No model matches')]), ...opts.map(m => h('option', { value: m.id }, `${mq ? m.brand + ' ' : ''}${m.name}${m.code ? ' [' + m.code + ']' : ''}${m.year ? ' (' + m.year + ')' : ''}`)));
    modelSel.value = catId;
    drawGallery(ms);
    drawConfigs();
  };
  const drawConfigs = () => {
    const m = byId(catId), cs = m ? modelConfigs(m) : [];
    cfgI = Math.max(0, Math.min(cfgI, cs.length - 1));
    cfgSel.replaceChildren(...cs.map((c, i) => h('option', { value: String(i) }, m.kind === 'iphone' || m.kind === 'ipad' ? gbText(c.st) : `${c.ram} GB RAM | ${gbText(c.st)}`)));
    cfgSel.value = String(cfgI);
    drawSpecs();
  };
  const cfgNow = () => { const m = byId(catId), cs = m ? modelConfigs(m) : []; return cs[cfgI] || { ram: C.ram || 0, st: C.st || 0 }; };
  const drawSpecs = () => {
    const m = byId(catId), c = cfgNow();
    const w = +wI.value || (m && m.w) || 0, hh = +hI.value || (m && m.h) || 0, d = +dI.value || (m && m.dpr) || 1;
    const row = (k, v) => v ? h('div', { class: 'spec' }, h('small', {}, k), h('b', {}, String(v))) : null;
    pvBox.replaceChildren(...(m && PV ? [PV.svg(m, color, { side: 'both', px: 210 })] : []));
    specs.replaceChildren(...(m ? [
      row('Brand', m.brand), row('Released', m.year), row('Operating system', (m.kind === 'iphone' || m.kind === 'ipad' ? 'iOS/iPadOS ' : m.kind === 'mac' ? 'macOS ' : m.kind === 'windows' ? 'Windows ' : 'Android ') + m.os),
      row('Chip', m.chip), row('RAM', c.ram ? c.ram + ' GB' : ''), row('Storage', c.st ? gbText(c.st) : ''), row('CPU cores shown to sites', (+coresI.value || m.cores)),
      row('Screen (CSS px)', `${w} x ${hh}`), row('Pixel ratio', d + 'x'), row('Real resolution', `${Math.round(w * d)} x ${Math.round(hh * d)}`), row('Model number', m.code || ''), row('Apple identifier / number', m.alt), row('Model code in user agent', m.uaModel), row('Region', m.region)
    ].filter(Boolean) : [h('p', { class: 'hint' }, 'Custom device: set the screen size under High configuration.')]));
  };
  const fillFromModel = () => { const m = byId(catId); if (!m) return; model.value = m.name; wI.value = m.w; hI.value = m.h; dI.value = m.dpr; coresI.value = m.cores; };
  const drawBrowsers = () => { const l = CLOUD_BROWSER_LIST[preset] || []; browserSel.replaceChildren(...l.map(([v, t]) => h('option', { value: v }, t))); browserSel.value = l.some(b => b[0] === (C.browser)) && preset === C.preset ? C.browser : CLOUD_BROWSER_DEF[preset]; };
  const drawTypes = () => typeTiles.replaceChildren(...CLOUD_KINDS.map(([k, label, size, icon]) => h('button', { class: 'ptile' + (k === preset ? ' on' : ''), onclick: () => { preset = k; catId = ''; custom = false; mq = ''; mSearch.value = ''; if (isNew && !nameTouched) name.value = `${cloudKind(k)[1]} ${CD().length + 1}`; drawTypes(); drawBrands(); drawModels(); fillFromModel(); drawBrowsers(); drawSpecs(); } }, ic(icon, 26), label, h('small', {}, size))));
  const drawSw = () => sw.replaceChildren(...COLORS.concat(['#22d3ee']).map(c => h('button', { class: 'sw' + (c === color ? ' on' : ''), style: `background:${c}`, title: c, onclick: () => { color = c; drawSw(); } })));
  brandSel.addEventListener('change', () => { brand = brandSel.value; catId = ''; custom = false; mq = ''; mSearch.value = ''; drawModels(); fillFromModel(); });
  modelSel.addEventListener('change', () => { catId = modelSel.value; custom = false; cfgI = 0; drawConfigs(); fillFromModel(); drawSpecs(); });
  cfgSel.addEventListener('change', () => { cfgI = +cfgSel.value; drawSpecs(); });
  mSearch.addEventListener('input', () => { mq = mSearch.value.trim(); custom = false; catId = ''; drawModels(); fillFromModel(); });
  for (const el of [wI, hI, dI, coresI]) el.addEventListener('input', drawSpecs);
  // saved device: show its own model/config first
  if (cur0) { const cs = modelConfigs(cur0); cfgI = Math.max(0, cs.findIndex(c => c.ram === C.ram && c.st === C.st)); }
  drawTypes(); drawSw(); drawBrands(); drawModels(); drawBrowsers(); if (!isNew && (cur0 || custom)) { model.value = C.model || (cur0 && cur0.name) || ''; wI.value = C.w || (cur0 ? cur0.w : ''); hI.value = C.h || (cur0 ? cur0.h : ''); dI.value = C.dpr || (cur0 ? cur0.dpr : ''); coresI.value = C.cores || (cur0 ? cur0.cores : ''); drawSpecs(); } else fillFromModel();
  const start = h('textarea', { class: 'text short', rows: '2', placeholder: 'Optional. One link per line, up to 5. They open when the device starts.', spellcheck: 'false', autocomplete: 'off' });
  start.value = p ? p.startUrl || '' : '';
  const lang = langField(p ? p.lang : ''), vpn = serverSelect(p && p.vpnId), px = proxyField(p && p.proxy, p && p.id);
  const fresh = h('input', { type: 'checkbox' });
  const macVal = el => el.value.replace(/[:\-\s]/g, '').toUpperCase();
  const save = async go => {
    if (!name.value.trim()) return name.focus();
    if ((macVal(wifi) && !/^[0-9A-F]{12}$/.test(macVal(wifi))) || (macVal(bt) && !/^[0-9A-F]{12}$/.test(macVal(bt)))) return toast('A MAC address has 12 letters/numbers, for example 02:1A:2B:3C:4D:5E');
    if (macOn.checked && !adapter.value) return toast('Choose the PC network adapter, or untick the PC MAC option');
    const c = cfgNow();
    const r = await tn.invoke('cloud:save', { id: p ? p.id : '', name: name.value, preset, model: model.value, catalogId: catId, w: wI.value, h: hI.value, dpr: dI.value, cores: coresI.value, ram: c.ram, st: c.st,
      browser: browserSel.value, touch: touch.checked, mac: { wifi: macVal(wifi), bt: macVal(bt) }, adapter: adapter.value, macApply: macOn.checked,
      color, startUrl: start.value, lang: lang.get(), vpnId: vpn.value, proxy: px.get(), newUA: fresh.checked });
    if (typeof r === 'string') return toast(PROXY_ERR[r] || (r === 'full' ? 'The device list is full' : 'Could not save'));
    if (!r || !r.ok) return toast('Could not save');
    closeModal(); toast(isNew ? (go ? 'Device created. Opening in its own window...' : 'Cloud device created') : 'Saved. Start it to use the changes');
    if (go) tn.invoke('cloud:launch', r.id);
  };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') save(true); });
  const touchable = () => ['android', 'iphone', 'atab', 'ipad'].includes(preset);
  const touchRow = h('label', { class: 'opt' }, touch, h('span', {}, h('b', {}, 'Touch with the mouse'), h('small', {}, 'Drag to scroll and click to tap, like a finger. Phones and tablets only.')));
  openModal(isNew ? 'New cloud device' : p.name, h('div', { class: 'stack' },
    h('div', { class: 'cols' }, h('div', { class: 'field' }, h('label', {}, 'Name'), name), h('div', { class: 'field' }, h('label', {}, 'Model name'), model)),
    h('div', { class: 'field' }, h('label', {}, 'Device type'), typeTiles),
    h('div', { class: 'cols3' }, h('div', { class: 'field' }, h('label', {}, 'Brand'), brandSel), h('div', { class: 'field' }, h('label', {}, `Model (${cat.stats.models.toLocaleString()} available)`), modelSel), h('div', { class: 'field' }, h('label', {}, 'RAM and storage'), cfgSel)),
    h('div', { class: 'field' }, h('label', {}, 'Search any model or model number (all brands and device types)'), mSearch, gal),
    h('div', { class: 'field' }, h('label', {}, 'Picture and features of this model (set for you)'), h('div', { class: 'specwrap' }, pvBox, specs)),
    h('div', { class: 'cols' }, h('div', { class: 'field' }, h('label', {}, 'Browser on this device'), browserSel), h('div', { class: 'field' }, h('label', {}, 'Colour'), sw)),
    touchRow,
    h('details', { class: 'adv' }, h('summary', {}, 'High configuration'),
      h('div', { class: 'cols3' }, h('div', { class: 'field' }, h('label', {}, 'Screen width'), wI), h('div', { class: 'field' }, h('label', {}, 'Screen height'), hI), h('div', { class: 'field' }, h('label', {}, 'Pixel ratio'), dI)),
      h('div', { class: 'field', style: 'margin-top:10px' }, h('label', {}, 'CPU cores the sites see'), coresI)),
    h('div', { class: 'sep' }),
    h('div', { class: 'field' }, h('label', {}, 'MAC address of this device'),
      h('div', { class: 'row' }, wifi, h('button', { class: 'btn', title: 'New random Wi-Fi MAC', onclick: () => rollMac(wifi) }, ic('reload'))),
      h('div', { class: 'row', style: 'margin-top:6px' }, bt, h('button', { class: 'btn', title: 'New random Bluetooth MAC', onclick: () => rollMac(bt) }, ic('reload'))),
      h('p', { class: 'hint' }, 'Every device has its own Wi-Fi and Bluetooth MAC (a private address, like a real phone). It is shown in the device\'s About screen.')),
    h('label', { class: 'opt' }, macOn, h('span', {}, h('b', {}, 'Also set this PC\'s network adapter to the Wi-Fi MAC when the device starts'), h('small', {}, 'Windows only. Asks for administrator and the internet drops for a few seconds. Restore it anytime in Settings > MAC.'))),
    h('div', { class: 'field' }, adapter),
    h('div', { class: 'sep' }),
    h('div', { class: 'field' }, h('label', {}, 'VPN server'), vpn),
    h('div', { class: 'field' }, h('label', {}, 'IP proxy'), px.node),
    lang.node,
    h('div', { class: 'field' }, h('label', {}, 'Start links'), start),
    isNew ? null : h('label', { class: 'opt' }, fresh, h('span', {}, h('b', {}, 'Give it a new browser identity'), h('small', {}, 'Makes a fresh, never-used user agent for this device and browser. Logins stay.' + (p && p.ua ? ' Now: ' + p.ua.slice(0, 110) : '')))),
    h('p', { class: 'hint' }, 'A cloud device is a sealed browser identity: its logins, cookies, user agent, MAC and connection never mix with your accounts or with other devices. Creating it opens it straight away in its own window. Apps open as their real websites; add more from Tab Nest Store.'),
    h('div', { class: 'row', style: 'justify-content:flex-end;flex-wrap:wrap' },
      p ? h('button', { class: 'btn', onclick: () => appsModal(p) }, ic('cloud', 15), 'Tab Nest Store') : null,
      p ? h('button', { class: 'btn', onclick: () => cloudCheck(p) }, ic('globe', 15), 'Check IP') : null,
      h('button', { class: 'btn', onclick: () => save(false) }, isNew ? 'Create only' : 'Save'),
      h('button', { class: 'btn primary', onclick: () => save(true) }, ic('power', 15), isNew ? 'Create and open' : 'Save and open'))), true);
  setTimeout(() => name.select(), 40);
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
$('#navCloud').onclick = toggleMode('cloud');
$('#lockBtn').replaceChildren(ic('lock', 16)); $('#lockBtn').onclick = () => tn.invoke('lock:now');
$('#star').replaceChildren(ic('star', 16)); $('#star').onclick = () => S.activeTabId && tn.invoke('bookmark:toggle', S.activeTabId);
$('#device').onchange = e => S.activeTabId && tn.invoke('tab:device', S.activeTabId, e.target.value);
$('#back').onclick = () => tn.invoke('nav', 'back');
$('#forward').onclick = () => tn.invoke('nav', 'forward');
$('#reload').onclick = () => tn.invoke('nav', 'reload');
$('#quickClear').onclick = clearModal;
$('#goBtn').onclick = () => { if (S.activeTabId) tn.invoke('tab:go', S.activeTabId, $('#url').value); $('#url').blur(); };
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
  const p = PP().find(x => x.id === ui.playAcc);
  if (!p) return toast('Create a Play account first');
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
  if (!PP().length) { toast('Create a Play account first'); return playAccountModal(); }
  const r = await tn.invoke('play:add', ui.playAcc || PP()[0].id, [url]);
  if (r && r.added) { e.target.value = ''; toast('Video added'); } else toast('Could not add this link');
});
$('#tabPanel').replaceChildren(ic('grid', 15), h('span', {}, 'Tab control'));
$('#tabPanel').onclick = () => tn.invoke('tpanel:open');
$('#linkLogin').replaceChildren(ic('users', 15), h('span', {}, 'Login'));
$('#linkLogin').onclick = () => quickLogin(S.activeProfileId);
$('#playAccounts').replaceChildren(ic('plus', 15), h('span', {}, 'Play accounts'));
$('#playAccounts').onclick = playAccountModal;
$('#playLogin').replaceChildren(ic('users', 15), h('span', {}, 'Login'));
$('#playLogin').onclick = () => { if (!ui.playAcc) { toast('Create a Play account first'); return playAccountModal(); } quickLogin(ui.playAcc); };
$('#playSocial').onclick = socialModal;
$('#navSocial').append(navIcon('users'), h('span', { class: 'navtext' }, 'Social accounts'));
$('#navSocial').onclick = socialModal;
$('#navBin').append(navIcon('trash'), h('span', { class: 'navtext' }, 'Recycle bin'));
$('#navBin').onclick = binModal;
$('#playPanel').replaceChildren(ic('external', 15), h('span', {}, 'Control panel'));
$('#playPanel').onclick = () => tn.invoke('panel:open');
const FEED_BTN = [['tiktok', 'TikTok'], ['youtube', 'YouTube Shorts'], ['facebook', 'Facebook Reels'], ['instagram', 'Instagram Reels']];
$('#playSize').onchange = e => { ui.size = e.target.value; renderPlay(); sendRects(); };
$('#stage').addEventListener('scroll', () => sendRects(), { passive: true });
$('#playClear').onclick = async () => { if (await ask('Remove all videos?', 'Remove all', true)) { ui.selected.clear(); tn.invoke('play:clear'); } };

window.addEventListener('resize', () => { applySide(); if (S && S.mode === 'play') { renderPlay(); sendRects(); } });
new ResizeObserver(() => { if (S && S.mode === 'play') { sendRects(); } }).observe($('#stage'));

tn.on('state', s => { S = s; render(); });
tn.on('focus-url', () => $('#url').focus());
applySide();
window.TNUI = { ask, h, openModal, closeModal, toast, ic, tn, uaField, navIcon };
/* ---------- loading screen: shown while Tabnest starts, then it melts away into the app ---------- */
const splash = { el: $('#splash'), fill: $('#splashFill'), step: $('#splashStep'), timers: [] };
function splashSet(p, text) { if (!splash.el) return; splash.fill.style.setProperty('--p', p); if (text) splash.step.textContent = text; }
function splashDone() {
  if (!splash.el) return tn.invoke('app:ready');
  const MIN = 1900, wait = Math.max(0, MIN - (performance.now() - (window.__tnBoot || 0)));
  setTimeout(() => {
    splashSet(1, 'Welcome');
    setTimeout(() => {
      splash.el.classList.add('leave');
      // the page views of the window are shown only once the loading screen has faded away
      setTimeout(() => { splash.el.remove(); splash.el = null; tn.invoke('app:ready'); pageEnter(); }, document.documentElement.classList.contains('lite') ? 80 : 640);
    }, 320);
  }, wait);
}
splashSet(0.12, 'Starting up');
splash.timers.push(setTimeout(() => splashSet(0.38, 'Preparing your workspace'), 380));
tn.invoke('state:get').then(s => { S = s; splashSet(0.72, 'Loading your accounts'); render(); splashSet(0.92, 'Almost ready'); splashDone(); }).catch(err => {
  if (splash.el) { splash.el.remove(); splash.el = null; }
  const d = document.createElement('pre');
  d.style.cssText = 'position:fixed;inset:0;margin:0;padding:24px;background:#0b0f17;color:#ff8d9b;white-space:pre-wrap;z-index:99';
  d.textContent = 'Tabnest could not start:\n' + (err && err.message || err);
  document.body.append(d);
});
})();
