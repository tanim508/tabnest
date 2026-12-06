'use strict';
const api = window.api;
const COLORS = ['#7c8cff', '#ff7a90', '#4fd1a5', '#ffb454', '#c084fc', '#38bdf8', '#f472b6', '#a3e635'];
const $ = s => document.querySelector(s);
let S = null;

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
function toast(msg) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t); setTimeout(() => t.remove(), 2200);
}
const active = () => S.profiles.find(p => p.id === S.activeProfileId);

/* ---------- modal ---------- */
function openModal(title, body) {
  const m = $('#modal');
  m.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', {}, title), h('button', { class: 'x', onclick: closeModal, title: 'Close' }, '\u2715')), body));
  m.classList.remove('hidden');
  api.invoke('ui:overlay', true);
}
function closeModal() { $('#modal').classList.add('hidden'); api.invoke('ui:overlay', false); }
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); });

async function clearData(target, what, done) {
  await api.invoke('clear', target, what);
  toast(done);
}

function newProfileModal() {
  let color = COLORS[S.profiles.length % COLORS.length];
  const input = h('input', { class: 'text', placeholder: 'Profile name', maxlength: '24' });
  const sw = h('div', { class: 'swatches' });
  const draw = () => sw.replaceChildren(...COLORS.map(c => h('button', { class: 'sw' + (c === color ? ' on' : ''), style: `background:${c}`, title: c, onclick: () => { color = c; draw(); } })));
  draw();
  const create = async () => { const n = input.value.trim(); if (!n) return input.focus(); await api.invoke('profile:create', n, color); closeModal(); };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') create(); });
  openModal('New profile', h('div', { class: 'stack' },
    h('label', {}, 'Name'), input, h('label', {}, 'Colour'), sw,
    h('p', { class: 'hint' }, 'Each profile keeps its own logins, cookies and site data, separate from every other profile.'),
    h('button', { class: 'btn primary', onclick: create }, 'Create profile')));
  setTimeout(() => input.focus(), 40);
}

function profileModal(p) {
  const input = h('input', { class: 'text', value: p.name, maxlength: '24' });
  const save = async () => { await api.invoke('profile:rename', p.id, input.value); closeModal(); };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
  openModal(p.name, h('div', { class: 'stack' },
    h('label', {}, 'Name'), h('div', { class: 'row' }, input, h('button', { class: 'btn', onclick: save }, 'Save')),
    h('button', { class: 'btn', onclick: async () => { await clearData(p.id, 'history', 'History cleared'); closeModal(); } }, 'Clear history and cache'),
    h('button', { class: 'btn', onclick: async () => { if (confirm('Sign out of every site in this profile?')) { await clearData(p.id, 'logins', 'Signed out'); closeModal(); } } }, 'Sign out of all sites'),
    h('button', { class: 'btn danger', onclick: async () => { if (confirm(`Delete "${p.name}" and all its data?`)) { await api.invoke('profile:delete', p.id); closeModal(); } } }, 'Delete profile')));
}

async function privacyModal() {
  const p = active();
  const scope = h('select', {}, p ? h('option', { value: p.id }, `Profile: ${p.name}`) : null, h('option', { value: 'all' }, 'All profiles'));
  const hist = p ? await api.invoke('history:list', p.id) : [];
  const toggle = h('input', { type: 'checkbox', checked: S.settings.clearOnExit ? 'checked' : null });
  toggle.addEventListener('change', () => api.invoke('settings:set', 'clearOnExit', toggle.checked));
  const sure = (msg, fn) => () => confirm(msg) && fn();
  openModal('Privacy and data', h('div', { class: 'stack' },
    h('label', {}, 'Clear data for'), scope,
    h('button', { class: 'btn', onclick: async () => { await clearData(scope.value, 'history', 'History cleared'); closeModal(); } }, 'Clear history and cache'),
    h('button', { class: 'btn', onclick: sure('Sign out of every site?', async () => { await clearData(scope.value, 'logins', 'Signed out'); closeModal(); }) }, 'Sign out of all sites'),
    h('button', { class: 'btn danger', onclick: sure('Erase history, logins and site data?', async () => { await clearData(scope.value, 'everything', 'Everything erased'); closeModal(); }) }, 'Erase everything'),
    h('label', { class: 'row' }, toggle, 'Erase everything when I close Tabnest'),
    h('p', { class: 'hint' }, 'Data stays on this computer. Websites you sign in to still keep their own records on their servers.'),
    hist.length ? h('label', {}, 'Recent history') : null,
    hist.length ? h('div', { class: 'hist' }, hist.slice(0, 30).map(i => h('button', { title: i.url, onclick: async () => { closeModal(); await api.invoke('tab:new', i.url); } }, i.title))) : null));
}

/* ---------- render ---------- */
function render() {
  const p = active();
  document.documentElement.style.setProperty('--accent', p ? p.color : '#7c8cff');
  $('#version').textContent = 'Version ' + S.version;

  $('#profiles').replaceChildren(...S.profiles.map(pr => h('div', { class: 'profile' + (pr.id === S.activeProfileId ? ' active' : ''), onclick: () => api.invoke('profile:select', pr.id) },
    h('span', { class: 'dot', style: `background:${pr.color}` }),
    h('span', { class: 'pname' }, pr.name),
    S.counts[pr.id] ? h('span', { class: 'count' }, S.counts[pr.id]) : null,
    h('button', { class: 'more', title: 'Profile options', onclick: e => { e.stopPropagation(); profileModal(pr); } }, '\u22EF'))));

  $('#tabs').replaceChildren(...S.tabs.map(t => h('div', { class: 'tab' + (t.id === S.activeTabId ? ' active' : ''), onclick: () => api.invoke('tab:select', t.id) },
    t.loading ? h('span', { class: 'spin' }) : (t.favicon ? h('img', { src: t.favicon, alt: '' }) : null),
    h('span', { class: 't' }, t.title),
    h('button', { class: 'x', title: 'Close tab', onclick: e => { e.stopPropagation(); api.invoke('tab:close', t.id); } }, '\u2715'))),
    p ? h('button', { class: 'plus', title: 'New tab', onclick: () => api.invoke('tab:new') }, '+') : null);

  const cur = S.tabs.find(t => t.id === S.activeTabId);
  $('#back').disabled = !cur || !cur.canBack;
  $('#forward').disabled = !cur || !cur.canForward;
  $('#reload').disabled = !cur;
  $('#quickClear').disabled = !p;
  const url = $('#url');
  if (document.activeElement !== url) url.value = cur ? cur.url : '';

  const empty = $('#empty');
  empty.classList.toggle('hidden', !!cur);
  if (!cur) empty.replaceChildren(h('h2', {}, 'Create your first profile'), h('p', { class: 'hint' }, 'A profile is a separate browser identity with its own logins.'), h('button', { class: 'btn primary', onclick: newProfileModal }, 'New profile'));

  const up = $('#update');
  up.classList.toggle('hidden', !S.updateVersion);
  if (S.updateVersion) up.replaceChildren(h('span', {}, `Version ${S.updateVersion} is ready.`), h('button', { class: 'btn', onclick: () => api.invoke('app:install-update') }, 'Restart to update'));
}

/* ---------- wiring ---------- */
$('#addProfile').onclick = newProfileModal;
$('#privacy').onclick = privacyModal;
$('#back').onclick = () => api.invoke('nav', 'back');
$('#forward').onclick = () => api.invoke('nav', 'forward');
$('#reload').onclick = () => api.invoke('nav', 'reload');
$('#quickClear').onclick = async () => { const p = active(); if (p) await clearData(p.id, 'history', 'History cleared'); };
$('#url').addEventListener('keydown', e => {
  if (e.key === 'Enter' && S.activeTabId) { api.invoke('tab:go', S.activeTabId, e.target.value); e.target.blur(); }
});
$('#url').addEventListener('focus', e => e.target.select());
api.on('state', s => { S = s; render(); });
api.on('focus-url', () => $('#url').focus());
api.invoke('state:get').then(s => { S = s; render(); });
