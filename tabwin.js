'use strict';
(() => {
  const tw = window.tabwin;
  if (!tw) return;
  const $ = s => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const ICONS = { back: 'M19 12H5|M12 19l-7-7 7-7', forward: 'M5 12h14|M12 5l7 7-7 7', reload: 'M23 4v6h-6|M1 20v-6h6|M3.5 9a9 9 0 0114.85-3.36L23 10|M1 14l4.64 4.36A9 9 0 0020.5 15', stop: 'M18 6L6 18|M6 6l12 12', lock: 'M5 11h14v10H5z|M8 11V7a4 4 0 018 0v4' };
  const ic = n => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '16'); s.setAttribute('height', '16'); s.setAttribute('class', 'ic'); for (const d of ICONS[n].split('|')) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); } return s; };
  let st = { loading: false };
  const draw = s => {
    st = s || st;
    $('#back').disabled = !st.canBack; $('#forward').disabled = !st.canForward;
    $('#reload').replaceChildren(ic(st.loading ? 'stop' : 'reload'));
    $('#reload').title = st.loading ? 'Stop' : 'Reload';
    $('#lock').replaceChildren(/^https:/.test(st.url || '') ? ic('lock') : '');
    if (document.activeElement !== $('#url')) $('#url').value = st.url || '';
  };
  $('#back').replaceChildren(ic('back')); $('#forward').replaceChildren(ic('forward')); $('#reload').replaceChildren(ic('reload'));
  $('#back').onclick = () => tw.invoke('tw:nav', 'back');
  $('#forward').onclick = () => tw.invoke('tw:nav', 'forward');
  $('#reload').onclick = () => tw.invoke('tw:nav', st.loading ? 'stop' : 'reload');
  $('#url').addEventListener('keydown', e => { if (e.key === 'Enter') { tw.invoke('tw:go', e.target.value); e.target.blur(); } });
  $('#url').addEventListener('focus', e => e.target.select());
  tw.on('tw:state', draw);
  tw.on('tw:focus-url', () => $('#url').focus());
  tw.invoke('tw:state').then(draw).catch(() => {});
})();
