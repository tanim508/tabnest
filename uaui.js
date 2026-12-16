'use strict';
const { h, openModal, closeModal, toast, ic, tn, uaField, navIcon } = window.TNUI;
const $ = s => document.querySelector(s);

const tabBtn = cur => (k, l) => h('button', { class: k === cur ? 'on' : '', onclick: () => uaLibraryModal(k) }, l);
const MK_DEVICES = [['android', 'Android phone'], ['iphone', 'iPhone'], ['ipad', 'iPad'], ['windows', 'Windows PC'], ['mac', 'Mac'], ['linux', 'Linux PC'], ['chromeos', 'Chromebook']];
const MK_BROWSERS = [['chrome', 'Chrome'], ['edge', 'Edge'], ['firefox', 'Firefox'], ['safari', 'Safari'], ['samsung', 'Samsung Internet'], ['opera', 'Opera'], ['brave', 'Brave'], ['chromebeta', 'Chrome Beta']];
const mkState = { devices: new Set(['android', 'iphone']), browsers: new Set(), count: 20, key: 'uaPool', fresh: false };
function uaMakerModal() {
  const tab = tabBtn('maker');
  const info = h('p', { class: 'hint' }, 'Reading the newest browser versions...');
  const res = h('div', { class: 'stack' });
  const chip = (set, k, label, after) => {
    const b = h('button', { type: 'button', class: 'uachip' + (set.has(k) ? ' on' : ''), onclick: () => { set.has(k) ? set.delete(k) : set.add(k); b.classList.toggle('on', set.has(k)); if (after) after(); } }, label);
    return b;
  };
  const count = h('input', { class: 'text', type: 'number', min: '1', max: '100', value: String(mkState.count), style: 'width:90px' });
  count.addEventListener('change', () => { count.value = String(Math.max(1, Math.min(100, Math.round(+count.value) || 1))); mkState.count = +count.value; });
  const saveSeg = h('div', { class: 'seg' }, ...[['uaPool', 'Input list'], ['uaApp', 'App list']].map(([k, l]) => {
    const b = h('button', { class: mkState.key === k ? 'on' : '', onclick: () => { mkState.key = k; [...saveSeg.children].forEach(c => c.classList.toggle('on', c === b)); showRecent(); } }, l); return b;
  }));
  const card = x => h('div', { class: 'uamade' },
    h('div', { class: 'uahead' }, h('b', {}, x.deviceLabel), h('span', { class: 'chip' }, `${x.browserLabel} ${x.version}`), h('span', { class: 'chip' }, x.os)),
    x.model && x.model !== x.deviceLabel ? h('div', { class: 'uadet' }, x.model) : null,
    h('div', { class: 'uatext', title: x.ua }, x.ua));
  const show = (r, title) => {
    const names = Object.fromEntries(MK_DEVICES);
    res.replaceChildren(
      h('div', { class: 'row' }, h('b', { class: 'grow' }, title), h('span', { class: 'hint' }, `${r.total} saved in this list`)),
      h('div', { class: 'row wrap' }, ...Object.entries(r.counts || {}).map(([d, n]) => h('span', { class: 'chip' }, `${names[d] || d}: ${n}`))),
      h('div', { class: 'ualist tall' }, ...(r.items.length ? r.items.map(card) : [h('p', { class: 'hint' }, 'Nothing here yet. Press Create.')])));
  };
  const showRecent = async () => show(await tn.invoke('uamaker:recent', mkState.key), `Newest in the ${mkState.key === 'uaApp' ? 'App list' : 'Input list'}`);
  const create = h('button', { class: 'btn primary', onclick: async e => {
    if (!mkState.devices.size) return toast('Select at least one device');
    mkState.count = Math.max(1, Math.min(100, Math.round(+count.value) || 1)); count.value = String(mkState.count);
    const b = e.currentTarget; b.disabled = true;
    const r = await tn.invoke('uamaker:make', { devices: [...mkState.devices], browsers: [...mkState.browsers], count: mkState.count, key: mkState.key, fresh: mkState.fresh });
    b.disabled = false;
    if (!r || r.error) return toast('Select at least one device');
    toast(`${r.added} user agent${r.added === 1 ? '' : 's'} created` + (r.added < mkState.count ? ' (the rest already existed)' : ''));
    const full = await tn.invoke('uamaker:recent', mkState.key);
    show({ ...full, items: r.made.slice().reverse() }, `Just created: ${r.added}`);
  } }, ic('reload', 15), 'Create');
  const loadInfo = async () => { const i = await tn.invoke('uamaker:info'); info.textContent = `Newest known: Chrome ${i.chrome} | Chrome Beta ${i.beta} | Firefox ${i.firefox}`; };
  const upd = h('button', { class: 'btn', title: 'Downloads the newest browser versions online and moves every saved user agent to them', onclick: async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Updating...';
    const r = await tn.invoke('uamaker:update').catch(() => null);
    b.disabled = false; b.textContent = 'Update';
    toast(r ? `${r.updated} user agent${r.updated === 1 ? '' : 's'} moved to the newest versions${r.online ? '' : ' (no internet, saved versions used)'}` : 'Update failed');
    loadInfo(); showRecent();
  } }, 'Update');
  openModal('User Agent Section', h('div', { class: 'stack' },
    h('div', { class: 'seg' }, tab('maker', 'Auto UA Maker'), tab('uaPool', 'Input list'), tab('uaApp', 'App user agents')),
    h('div', { class: 'row' }, info.classList.add('grow') || info, upd),
    h('label', {}, 'Devices'), h('div', { class: 'row wrap' }, ...MK_DEVICES.map(([k, l]) => chip(mkState.devices, k, l))),
    h('label', {}, 'Browsers (none selected = automatic mix that fits each device)'), h('div', { class: 'row wrap' }, ...MK_BROWSERS.map(([k, l]) => chip(mkState.browsers, k, l))),
    h('div', { class: 'row' }, h('label', {}, 'How many (1 to 100 each time)'), count, h('span', { class: 'hint' }, 'Press again for more. There is no total limit.')),
    h('div', { class: 'row wrap' }, chip({ has: () => mkState.fresh, add: () => { mkState.fresh = true; }, delete: () => { mkState.fresh = false; } }, 'x', 'Newest browser versions only'),
      h('span', { class: 'hint' }, 'Off = a natural mix of recent versions')),
    h('div', { class: 'row' }, h('span', { class: 'hint' }, 'Save to:'), saveSeg, h('span', { class: 'grow' }), create),
    h('div', { class: 'row wrap' }, h('span', { class: 'hint' }, 'This list:'),
      h('button', { class: 'btn', onclick: async () => toast(`${await tn.invoke('uamaker:copy', mkState.key)} copied`) }, 'Copy all'),
      h('button', { class: 'btn', onclick: async () => { const n = await tn.invoke('uamaker:save', mkState.key); if (n) toast(`${n} saved to a file`); } }, 'Save .txt'),
      h('button', { class: 'btn danger', onclick: async () => { if (await window.TNUI.ask('Delete every user agent in this list?', 'Delete all', true)) { toast(`${await tn.invoke('uamaker:clear', mkState.key)} deleted`); showRecent(); } } }, 'Clear')), res), true);
  loadInfo(); showRecent();
}
function uaLibraryModal(key = 'maker') {
  if (key === 'maker') return uaMakerModal();
  const info = h('p', { class: 'hint' });
  const box = h('textarea', { class: 'text uabox', rows: '7', spellcheck: 'false', placeholder: 'Paste user agents, one per line' });
  const rows = h('div', { class: 'ualist' });
  const load = async () => {
    const r = await tn.invoke('ualib:get', key);
    info.textContent = `${r.total} saved (${r.mobile} mobile, ${r.total - r.mobile} computer). ` + (key === 'uaPool' ? 'Each one is removed after an account uses it. Reloading a page removes nothing.' : 'These replace the built-in ones for the same browser and device.');
    rows.replaceChildren(...r.items.map(u => h('div', { class: 'uarow' }, h('span', { title: u }, u), h('button', { class: 'x', title: 'Delete', onclick: async () => { await tn.invoke('ualib:del', key, u); load(); } }, ic('close')))));
  };
  const addText = async t => { const r = await tn.invoke('ualib:add', key, t); box.value = ''; await tn.invoke('ualib:update', key); toast(`${r.added} added${r.bad ? `, ${r.bad} skipped (invalid or repeated)` : ''}`); load(); };
  const file = h('input', { type: 'file', accept: '.txt', class: 'hidden', onchange: async () => { if (file.files[0]) addText(await file.files[0].text()); file.value = ''; } });
  const tab = tabBtn(key);
  openModal('User Agent Section', h('div', { class: 'stack' },
    h('div', { class: 'seg' }, tab('maker', 'Auto UA Maker'), tab('uaPool', 'Input list'), tab('uaApp', 'App user agents')), info, box,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => addText(box.value) }, 'Add'), h('button', { class: 'btn', onclick: () => file.click() }, 'Import .txt'),
      h('button', { class: 'btn', onclick: async () => { toast(`${await tn.invoke('ualib:update', key)} updated to newest versions`); load(); } }, 'Update browser versions'), file),
    h('div', { class: 'row' }, h('span', { class: 'hint' }, 'Give to accounts:'), ...[['all', 'All'], ['mobile', 'Mobile only'], ['desktop', 'Computer only']].map(([kind, label]) =>
      h('button', { class: 'btn', onclick: async () => { if (await window.TNUI.ask('This replaces the user agent of your accounts.', 'Replace')) { toast(`${await tn.invoke('ualib:give', key, kind)} accounts updated`); load(); } } }, label))), rows), true);
  load();
}
$('#navUA').append(navIcon('cpu'), h('span', { class: 'navtext' }, 'User Agent Section'));
$('#navUA').addEventListener('click', () => uaLibraryModal());

// Light / dark mode, remembered on this computer. ic() is taken from the app's icon set.
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  const b = $('#theme'); b.replaceChildren(ic(t === 'dark' ? 'sun' : 'moon'));
  b.title = t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  try { localStorage.setItem('theme', t); } catch {}
}
let savedTheme; try { savedTheme = localStorage.getItem('theme'); } catch {}
setTheme(savedTheme === 'dark' ? 'dark' : 'light');
$('#theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
