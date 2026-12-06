'use strict';
// Wrapped in a function so no top-level name can ever clash with what the preload exposes.
(() => {
const tn = window.tabnest;
if (!tn) { document.body.textContent = 'Tabnest could not start: the preload script did not load.'; return; }

const COLORS = ['#6f8cff', '#ff7a90', '#4fd1a5', '#ffb454', '#c084fc', '#38bdf8', '#f472b6', '#a3e635'];
const PLATFORMS = [['other', 'Other'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['x', 'X'], ['linkedin', 'LinkedIn']];
const platLabel = k => (PLATFORMS.find(p => p[0] === k) || PLATFORMS[0])[1];
const SITES = [['Facebook', 'https://www.facebook.com/'], ['Instagram', 'https://www.instagram.com/'], ['TikTok', 'https://www.tiktok.com/'], ['X', 'https://x.com/'], ['YouTube', 'https://www.youtube.com/']];
const UA_TEMPLATES = [
  ['Chrome (Windows)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'],
  ['Edge (Windows)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'],
  ['Firefox (Windows)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0'],
  ['Safari (macOS)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15'],
  ['Chrome (Linux)', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'],
  ['Chrome (Android)', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'],
  ['Safari (iPhone)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1']
];
const LANGS = [['English (US)', 'en-US,en;q=0.9'], ['Bangla', 'bn-BD,bn;q=0.9,en;q=0.8'], ['Hindi', 'hi-IN,hi;q=0.9,en;q=0.8'], ['Arabic', 'ar-SA,ar;q=0.9,en;q=0.8'], ['Spanish', 'es-ES,es;q=0.9,en;q=0.8'], ['French', 'fr-FR,fr;q=0.9,en;q=0.8'], ['Portuguese (BR)', 'pt-BR,pt;q=0.9,en;q=0.8'], ['Indonesian', 'id-ID,id;q=0.9,en;q=0.8'], ['Turkish', 'tr-TR,tr;q=0.9,en;q=0.8']];

const $ = s => document.querySelector(s);
let S = null;
const ui = { collapsed: false, selected: new Set(), target: 'all', playAcc: null };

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
});

async function clearData(target, what, done) { await tn.invoke('clear', target, what); toast(done); }

/* ---------- account form ---------- */
function uaField(initial) {
  const str = h('input', { class: 'text', placeholder: 'Default (normal Chrome). Or paste a user agent', spellcheck: 'false', value: initial || '' });
  const tpl = h('select', {}, h('option', { value: '' }, 'Pick a template...'), ...UA_TEMPLATES.map(([n], i) => h('option', { value: i }, n)));
  tpl.addEventListener('change', () => { const t = UA_TEMPLATES[tpl.value]; if (t) str.value = t[1]; });
  return { nodes: [h('div', { class: 'field' }, h('label', {}, 'User agent'), tpl, str)], get: () => str.value.trim() };
}
function langField(initial) {
  const str = h('input', { class: 'text', placeholder: 'Default (system). e.g. en-US,en;q=0.9', spellcheck: 'false', value: initial || '' });
  const tpl = h('select', {}, h('option', { value: '' }, 'Pick a language...'), ...LANGS.map(([n], i) => h('option', { value: i }, n)));
  tpl.addEventListener('change', () => { const t = LANGS[tpl.value]; if (t) str.value = t[1]; });
  return { node: h('div', { class: 'field' }, h('label', {}, 'Language sent to websites'), tpl, str), get: () => str.value.trim() };
}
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
  const px = p && p.proxy;
  const proxy = h('input', { class: 'text', placeholder: 'host:port or socks5://host:port', spellcheck: 'false', value: px ? px.server : '' });
  const puser = h('input', { class: 'text', placeholder: 'Proxy user (optional)', spellcheck: 'false', value: px ? px.user : '' });
  const ppass = h('input', { class: 'text', type: 'password', placeholder: px && px.hasPass ? 'Saved (leave empty to keep)' : 'Proxy password (optional)' });
  const notes = h('input', { class: 'text', placeholder: 'Note (optional)', maxlength: '200', value: p ? p.notes : '' });
  const save = async () => {
    if (!name.value.trim()) return name.focus();
    const r = await tn.invoke('profile:save', p ? p.id : null, {
      name: name.value, type: type.value, color, ua: ua.get(), lang: lang.get(), notes: notes.value,
      proxyServer: proxy.value, proxyUser: puser.value, proxyPass: ppass.value ? ppass.value : undefined
    });
    if (r === 'proxy') return toast('Proxy address is not valid');
    if (r !== 'ok') return toast('Could not save');
    closeModal(); toast(isNew ? 'Account added' : 'Saved');
  };
  name.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  const extra = isNew ? [] : [
    h('div', { class: 'sep' }),
    h('div', { class: 'cols' },
      h('button', { class: 'btn', onclick: async () => { await clearData(p.id, 'history', 'History and cache cleared'); closeModal(); } }, 'Clear history and cache'),
      h('button', { class: 'btn', onclick: async () => { if (await ask('Sign out of every site in this account?', 'Sign out')) { await clearData(p.id, 'logins', 'Signed out'); closeModal(); } } }, 'Sign out of all sites')),
    h('button', { class: 'btn danger', onclick: async () => { if (await ask(`Delete "${p.name}" and all its data?`, 'Delete', true)) { await tn.invoke('profile:delete', p.id); closeModal(); } } }, 'Remove account')
  ];
  openModal(isNew ? 'New account' : p.name, h('div', { class: 'stack' },
    h('div', { class: 'cols' }, h('div', { class: 'field' }, h('label', {}, 'Name'), name), h('div', { class: 'field' }, h('label', {}, 'Platform'), type)),
    h('div', { class: 'field' }, h('label', {}, 'Colour'), sw),
    ...ua.nodes, lang.node,
    h('div', { class: 'field' }, h('label', {}, 'Proxy (optional)'), proxy, h('div', { class: 'cols' }, puser, ppass)),
    h('div', { class: 'field' }, h('label', {}, 'Note'), notes),
    h('p', { class: 'hint' }, 'Every tab of this account uses this user agent, language and proxy. Each account keeps its own logins, cookies and site data, separate from every other account. Changing these reloads this account\'s tabs.'),
    h('button', { class: 'btn primary', onclick: save }, isNew ? 'Add account' : 'Save'), ...extra), true);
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
  const sections = { general: 'General', updates: 'Updates', privacy: 'Privacy and data', extensions: 'Extensions', about: 'About' };
  const show = async t => {
    tab = t;
    head.replaceChildren(...Object.entries(sections).map(([k, l]) => h('button', { class: k === t ? 'on' : '', onclick: () => show(k) }, l)));
    body.replaceChildren(await sectionBody(t));
  };
  openModal('Settings', h('div', {}, head, body), true);
  show(tab);
}
async function sectionBody(t) {
  if (t === 'general') {
    const toggle = h('input', { type: 'checkbox', checked: S.settings.clearOnExit });
    toggle.addEventListener('change', () => tn.invoke('settings:set', 'clearOnExit', toggle.checked));
    const gpu = h('input', { type: 'checkbox', checked: S.settings.gpu });
    gpu.addEventListener('change', () => { tn.invoke('settings:set', 'gpu', gpu.checked); toast('Restart Tabnest to apply'); });
    return h('div', { class: 'stack' },
      h('label', { class: 'row' }, toggle, 'Erase everything when I close Tabnest'),
      h('label', { class: 'row' }, gpu, 'Use graphics acceleration (turn off if the window is blank, restart needed)'),
      h('p', { class: 'hint' }, 'New tabs open in their own small window. Its size follows the account\'s user agent (phone-sized for a mobile user agent).'));
  }
  if (t === 'updates') {
    const u = S.update;
    const status = h('p', { id: 'updStatus', class: 'hint' }, updText());
    return h('div', { class: 'stack' },
      h('div', {}, `Installed version: ${S.version}`), status,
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
      hist.length ? h('div', { class: 'hist' }, hist.slice(0, 30).map(i => h('button', { title: i.url, onclick: async () => { closeModal(); await tn.invoke('tab:new', i.url); } }, i.title))) : null);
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
    h('p', { style: 'margin:0' }, `Tabnest ${S.version}`),
    h('p', { class: 'hint' }, 'Security: the app UI runs sandboxed with no Node access, only a fixed list of messages can reach the main process, websites cannot open non-web addresses, every account has its own isolated storage, and proxy passwords are stored encrypted by your operating system.'));
}
function show2(t) { closeModal(); settingsModal(t); }

/* ---------- Play ---------- */
const CTL = [['play', 'play', 'Play'], ['pause', 'pause', 'Pause'], ['mute', 'mute', 'Mute'], ['unmute', 'volume', 'Unmute'], ['prev', 'up', 'Previous video (scroll up)'], ['next', 'down', 'Next video (scroll down)'], ['reload', 'reload', 'Reload']];
function playTargets() {
  const all = S.play.tiles.map(t => t.id);
  return ui.target === 'all' ? all : all.filter(id => ui.selected.has(id));
}
function addVideosModal() {
  if (!S.profiles.length) { toast('Add an account first'); return profileModal(); }
  const left = S.play.max - S.play.tiles.length;
  if (left <= 0) return toast(`Maximum ${S.play.max} videos`);
  const acc = ui.playAcc || S.activeProfileId || S.profiles[0].id;
  const ta = h('textarea', { class: 'text', placeholder: 'Paste video links, one per line', spellcheck: 'false' });
  const go = async () => {
    const urls = ta.value.split(/\s*\n\s*/).map(s => s.trim()).filter(Boolean);
    if (!urls.length) return ta.focus();
    const r = await tn.invoke('play:add', acc, urls);
    if (r.error === 'mismatch') return toast('Clear the current videos before using another account');
    if (!r.added) return toast('No valid links found');
    closeModal(); toast(r.full ? `${r.added} added (maximum reached)` : `${r.added} added`);
  };
  openModal('Add videos', h('div', { class: 'stack' },
    h('p', { class: 'hint' }, `Account: ${(S.profiles.find(p => p.id === acc) || {}).name}. You can add ${left} more (maximum ${S.play.max}).`),
    ta, h('button', { class: 'btn primary', onclick: go }, 'Add')));
  setTimeout(() => ta.focus(), 40);
}
function gridFor(n, W, H) {
  let best = { cols: 1, rows: n, s: Infinity };
  for (let c = 1; c <= n; c++) {
    const r = Math.ceil(n / c), cw = (W - (c - 1) * 8) / c, ch = (H - (r - 1) * 8) / r - 31;
    if (cw <= 0 || ch <= 0) continue;
    const s = Math.abs(Math.log((cw / ch) / 0.56)) + (c * r - n) * 0.03;
    if (s < best.s) best = { cols: c, rows: r, s };
  }
  return best;
}
let rectRaf = 0;
function sendRects() {
  cancelAnimationFrame(rectRaf);
  rectRaf = requestAnimationFrame(() => {
    if (!S || S.mode !== 'play') return;
    const rects = [...document.querySelectorAll('.tbody')].map(el => { const r = el.getBoundingClientRect(); return { id: el.dataset.id, x: r.left, y: r.top, w: r.width, h: r.height }; });
    tn.invoke('play:layout', rects);
  });
}
function renderPlay() {
  const P = S.play, tiles = P.tiles, stage = $('#stage');
  ui.selected = new Set([...ui.selected].filter(id => tiles.some(t => t.id === id)));
  // account choice is fixed while videos are running
  const accSel = $('#playAcc');
  if (!ui.playAcc || !S.profiles.some(p => p.id === ui.playAcc)) ui.playAcc = P.profileId || S.activeProfileId || (S.profiles[0] && S.profiles[0].id) || null;
  if (P.profileId) ui.playAcc = P.profileId;
  accSel.replaceChildren(...S.profiles.map(p => h('option', { value: p.id }, `${p.name} (${platLabel(p.type)})`)));
  if (ui.playAcc) accSel.value = ui.playAcc;
  $('#playMobile').checked = P.mobile;
  for (const b of $('#playTarget').children) b.classList.toggle('on', b.dataset.t === ui.target);
  $('#selCount').textContent = ui.selected.size;
  $('#playCount').textContent = `${tiles.length} / ${P.max}`;
  $('#playAdd').disabled = tiles.length >= P.max;
  $('#playClear').disabled = !tiles.length;
  for (const b of $('#playCtl').children) b.disabled = !tiles.length;

  if (!tiles.length) {
    stage.className = 'stage empty'; stage.style.gridTemplateColumns = ''; stage.style.gridTemplateRows = '';
    stage.replaceChildren(h('div', { class: 'bigadd' }, h('div', { class: 'bigicon' }, ic('grid', 34)), h('h2', {}, 'Play'),
      h('p', { class: 'hint' }, 'Add video links and watch many of them at once. Minimum 1, maximum 50.'),
      h('button', { class: 'btn primary big', onclick: addVideosModal }, 'Add')));
    return;
  }
  const W = stage.clientWidth - 24, H = stage.clientHeight - 24;
  const { cols, rows } = gridFor(tiles.length, W, H);
  stage.className = 'stage'; stage.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`; stage.style.gridTemplateRows = `repeat(${rows},minmax(0,1fr))`;
  stage.replaceChildren(...tiles.map((t, i) => {
    const sel = ui.selected.has(t.id);
    let host = t.url; try { host = new URL(t.url).hostname.replace(/^www\./, ''); } catch {}
    const toggle = () => { if (sel) ui.selected.delete(t.id); else ui.selected.add(t.id); renderPlay(); };
    return h('div', { class: 'tile' + (sel ? ' sel' : ''), 'data-id': t.id },
      h('div', { class: 'thead', onclick: toggle },
        h('button', { class: 'pick', title: 'Select', 'aria-label': 'Select video' }, sel ? ic('check', 11) : null),
        h('span', { class: 'tt', title: t.url }, `${i + 1}. ${t.title || host}`),
        h('button', { title: t.muted ? 'Unmute' : 'Mute', onclick: e => { e.stopPropagation(); tn.invoke('play:ctl', t.muted ? 'unmute' : 'mute', [t.id]); } }, ic(t.muted ? 'mute' : 'volume', 14)),
        h('button', { title: 'Remove', onclick: e => { e.stopPropagation(); tn.invoke('play:remove', t.id); } }, ic('close', 14))),
      h('div', { class: 'tbody', 'data-id': t.id }, t.loading ? h('span', { class: 'spin' }) : host));
  }));
}

/* ---------- main render ---------- */
function renderSide() {
  const p = active();
  document.documentElement.style.setProperty('--accent', p ? p.color : COLORS[0]);
  $('#version').textContent = 'v' + S.version;
  $('#profiles').replaceChildren(...S.profiles.map(pr => h('div', { class: 'pwrap' + (pr.id === S.activeProfileId && S.mode === 'browse' ? ' active' : ''), style: `--pc:${pr.color}` },
    h('button', { class: 'pmain', title: pr.name, onclick: () => tn.invoke('profile:select', pr.id) },
      h('span', { class: 'avatar', style: `background:${pr.color}` }, pr.name.trim().charAt(0).toUpperCase() || '?'),
      h('span', { class: 'ptext' }, h('span', { class: 'pname' }, pr.name), h('span', { class: 'psub' }, platLabel(pr.type))),
      S.counts[pr.id] ? h('span', { class: 'count' }, S.counts[pr.id]) : null),
    h('button', { class: 'more', title: 'Account settings', onclick: () => profileModal(pr) }, ic('gear', 15)))));
  const nav = $('#navPlay');
  nav.classList.toggle('active', S.mode === 'play');
  nav.replaceChildren(ic('grid', 18), h('span', {}, 'Play'));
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
    t.external ? ic('external', 13) : null,
    t.external ? h('button', { class: 'x', title: 'Close tab', onclick: e => { e.stopPropagation(); tn.invoke('tab:close', t.id); } }, ic('close', 13)) : null)),
    p ? h('button', { class: 'plus', title: 'New tab in its own window (Ctrl+T)', onclick: () => tn.invoke('tab:new') }, ic('plus')) : null);
  const cur = curTab();
  $('#back').disabled = !cur || !cur.canBack;
  $('#forward').disabled = !cur || !cur.canForward;
  $('#reload').disabled = !cur;
  $('#quickClear').disabled = !p;
  $('#device').disabled = !cur;
  $('#device').value = cur ? cur.device : 'desktop';
  $('#lock').replaceChildren(cur && /^https:/.test(cur.url) ? ic('lock', 14) : '');
  const url = $('#url');
  if (document.activeElement !== url) url.value = cur ? cur.url : '';
  const empty = $('#empty');
  empty.classList.toggle('hidden', !!cur);
  if (!cur) empty.replaceChildren(h('img', { class: 'logo', src: 'icon.png', alt: '' }),
    h('h2', {}, p ? 'Starting...' : 'Add your first account'),
    h('p', { class: 'hint' }, 'An account is a separate browser identity with its own logins, user agent and proxy.'),
    p ? null : h('button', { class: 'btn primary big', onclick: () => profileModal() }, 'New account'));
}
function render() {
  renderSide();
  const playing = S.mode === 'play';
  $('#browse').classList.toggle('hidden', playing);
  $('#play').classList.toggle('hidden', !playing);
  renderBrowse();
  if (playing) { renderPlay(); sendRects(); }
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
$('#addProfile').replaceChildren(ic('plus', 13), h('span', {}, 'New'));
$('#addProfile').onclick = () => profileModal();
$('#settings').replaceChildren(ic('gear', 18));
$('#settings').onclick = () => settingsModal();
$('#collapse').onclick = () => { ui.collapsed = !ui.collapsed; applySide(); sendRects(); };
$('#back').replaceChildren(ic('back')); $('#forward').replaceChildren(ic('forward')); $('#reload').replaceChildren(ic('reload'));
$('#quickClear').replaceChildren(ic('trash', 15), h('span', {}, 'Clear'));
$('#playAdd').replaceChildren(ic('plus', 15), h('span', {}, 'Add'));
$('#playClear').replaceChildren(ic('trash', 15), h('span', {}, 'Clear all'));
$('#navPlay').onclick = () => tn.invoke('mode:set', S && S.mode === 'play' ? 'browse' : 'play');
$('#quick').replaceChildren(...SITES.map(([n, u]) => h('button', { class: 'btn', onclick: () => {
  if (!active() || !S.activeTabId) return toast('Add an account first');
  tn.invoke('profile:select', S.activeProfileId).then(() => tn.invoke('tab:go', S.activeTabId, u));
} }, n)));
$('#device').onchange = e => S.activeTabId && tn.invoke('tab:device', S.activeTabId, e.target.value);
$('#back').onclick = () => tn.invoke('nav', 'back');
$('#forward').onclick = () => tn.invoke('nav', 'forward');
$('#reload').onclick = () => tn.invoke('nav', 'reload');
$('#quickClear').onclick = clearModal;
$('#url').addEventListener('keydown', e => { if (e.key === 'Enter' && S.activeTabId) { tn.invoke('tab:go', S.activeTabId, e.target.value); e.target.blur(); } });
$('#url').addEventListener('focus', e => e.target.select());

$('#playCtl').replaceChildren(...CTL.map(([act, icon, label]) => h('button', { class: 'btn', title: label, onclick: () => {
  const ids = playTargets();
  if (!ids.length) return toast(ui.target === 'sel' ? 'Select videos first' : 'Add videos first');
  tn.invoke('play:ctl', act, ids);
} }, ic(icon, 15), h('span', {}, label.split(' ')[0]))));
for (const b of $('#playTarget').children) b.onclick = () => { ui.target = b.dataset.t; renderPlay(); };
$('#playMobile').onchange = e => tn.invoke('play:mobile', e.target.checked);
$('#playAcc').onchange = async e => {
  const id = e.target.value;
  if (S.play.tiles.length && S.play.profileId !== id) {
    if (await ask('Videos are running with another account. Remove them and switch?', 'Switch')) { await tn.invoke('play:clear'); ui.playAcc = id; }
    else e.target.value = S.play.profileId;
  } else ui.playAcc = id;
};
$('#playAdd').onclick = addVideosModal;
$('#playClear').onclick = async () => { if (await ask('Remove all videos?', 'Remove all', true)) { ui.selected.clear(); tn.invoke('play:clear'); } };

window.addEventListener('resize', () => { applySide(); if (S && S.mode === 'play') { renderPlay(); sendRects(); } });
new ResizeObserver(() => { if (S && S.mode === 'play') { sendRects(); } }).observe($('#stage'));

tn.on('state', s => { S = s; render(); });
tn.on('focus-url', () => $('#url').focus());
applySide();
tn.invoke('state:get').then(s => { S = s; render(); tn.invoke('app:ready'); }).catch(err => {
  const d = document.createElement('pre');
  d.style.cssText = 'position:fixed;inset:0;margin:0;padding:24px;background:#0b0f17;color:#ff8d9b;white-space:pre-wrap;z-index:99';
  d.textContent = 'Tabnest could not start:\n' + (err && err.message || err);
  document.body.append(d);
});
})();
