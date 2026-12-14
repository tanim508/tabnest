'use strict';
const { h, openModal, closeModal, toast, ic, tn, uaField } = window.TNUI;
const $ = s => document.querySelector(s);
function uaLibraryModal(key = 'uaPool') {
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
  const tab = (k, l) => h('button', { class: k === key ? 'on' : '', onclick: () => uaLibraryModal(k) }, l);
  openModal('User Agent Input', h('div', { class: 'stack' },
    h('div', { class: 'seg' }, tab('uaPool', 'Input list'), tab('uaApp', 'App user agents')), info, box,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => addText(box.value) }, 'Add'), h('button', { class: 'btn', onclick: () => file.click() }, 'Import .txt'),
      h('button', { class: 'btn', onclick: async () => { toast(`${await tn.invoke('ualib:update', key)} updated to newest versions`); load(); } }, 'Update browser versions'), file),
    h('div', { class: 'row' }, h('span', { class: 'hint' }, 'Give to accounts:'), ...[['all', 'All'], ['mobile', 'Mobile only'], ['desktop', 'Computer only']].map(([kind, label]) =>
      h('button', { class: 'btn', onclick: async () => { if (await window.TNUI.ask('This replaces the user agent of your accounts.', 'Replace')) { toast(`${await tn.invoke('ualib:give', key, kind)} accounts updated`); load(); } } }, label))), rows), true);
  load();
}
$('#navUA').append(ic('grid'), h('span', { class: 'navtext' }, 'User Agent Input'));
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
