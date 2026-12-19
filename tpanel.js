'use strict';
(() => {
  const tp = window.tpanel;
  const $ = s => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const IC = {
    play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
    volume: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z',
    mute: 'M3 9v6h4l5 5V4L7 9H3zm12.6 1.4 1.4-1.4 2.5 2.5L22 9l1.4 1.4-2.5 2.5 2.5 2.5L22 16.8l-2.5-2.5-2.5 2.5-1.4-1.4 2.5-2.5z',
    restart: 'M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z', rew: 'M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z', fwd: 'M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z',
    up: 'M7.4 15.4 12 10.8l4.6 4.6L18 14l-6-6-6 6z', down: 'M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z',
    back: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z', reload: 'M17.7 6.3A8 8 0 1 0 19.9 13h-2.1A6 6 0 1 1 12 6c1.7 0 3.1.7 4.2 1.8L13 11h7V4z',
    heart: 'M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3 5.5 6.2 5.5c1.9 0 3.2 1 3.8 2 .6-1 1.9-2 3.8-2 3.2 0 5 3.1 3.7 6.3C19.5 16.4 12 21 12 21z',
    heartx: 'M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3 5.5 6.2 5.5c1.9 0 3.2 1 3.8 2 .6-1 1.9-2 3.8-2 3.2 0 5 3.1 3.7 6.3C19.5 16.4 12 21 12 21zM5 3.6 3.6 5 19 20.4l1.4-1.4z',
    uplus: 'M15 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM4 19c0-2.7 4-4 6-4s6 1.3 6 4v1H4zm14-10V6h-2v3h-3v2h3v3h2v-3h3V9z',
    uminus: 'M15 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM4 19c0-2.7 4-4 6-4s6 1.3 6 4v1H4zm9-10h8v2h-8z',
    share: 'M18 16a3 3 0 0 0-2 .8L8.9 12.7a3 3 0 0 0 0-1.4L16 7.2A3 3 0 1 0 15 5a3 3 0 0 0 .1.7L8 9.8a3 3 0 1 0 0 4.4l7.1 4.1A3 3 0 1 0 18 16z',
    link: 'M3.9 12a3.1 3.1 0 0 1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7A3.1 3.1 0 0 1 3.9 12zM8 13h8v-2H8zm9-6h-4v1.9h4a3.1 3.1 0 0 1 0 6.2h-4V17h4a5 5 0 0 0 0-10z',
    copy: 'M16 1H4a2 2 0 0 0-2 2v14h2V3h12zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11z',
    bolt: 'M11 21h-1l1-7H7.5c-.6 0-.6-.3-.4-.7L13 3h1l-1 7h3.5c.5 0 .6.3.5.7z', stop: 'M6 6h12v12H6z',
    pin: 'M16 9V4h1V2H7v2h1v5l-2 3v2h5.2v7h1.6v-7H18v-2z', save: 'M5 20h14v-2H5zm7-4 5-5h-3V4h-4v7H7z', trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z',
    check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z', wrench: 'M22.7 19 13.6 9.9a5.5 5.5 0 0 0-7.4-6.6l3.5 3.5-2.9 2.9-3.5-3.5A5.5 5.5 0 0 0 9.9 13.6L19 22.7a1.5 1.5 0 0 0 2.1 0l1.6-1.6a1.5 1.5 0 0 0 0-2.1z',
    loop: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z', grid: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z', phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm5 18a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
    moon: 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z', dice: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm8 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z', list: 'M3 5h2v2H3zm4 0h14v2H7zM3 11h2v2H3zm4 0h14v2H7zM3 17h2v2H3zm4 0h14v2H7z'
  };
  const icon = (n, cls = 'ic2') => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('fill', 'currentColor'); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', IC[n]); s.append(p); return s; };
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) if (k != null) e.append(k); return e; };
  const txt = s => document.createTextNode(s);
  Object.assign(IC, {
    top: 'M5 4h14v2H5zm7 4-7 7 1.4 1.4L11 11.8V20h2v-8.2l4.6 4.6L19 15z', bottom: 'M5 18h14v2H5zm7-2 7-7-1.4-1.4L13 12.2V4h-2v8.2L6.4 7.6 5 9z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z', close: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
    zin: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5zM9.5 14A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14zM10 7H9v2H7v1h2v2h1v-2h2V9h-2z',
    zout: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5zM9.5 14A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14zM7 9h5v1H7z',
    eye: 'M12 5C7 5 2.7 8.1 1 12.5 2.7 16.9 7 20 12 20s9.3-3.1 11-7.5C21.3 8.1 17 5 12 5zm0 12.5a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'
  });

  const picked = new Set();
  let st = { tabs: [], auto: { cfg: {} }, log: [] };
  let target = 'all';
  const say = m => { $('#msg').textContent = m; };
  const targets = () => st.tabs.filter(t => target === 'all' || picked.has(t.id)).map(t => t.id);

  async function act(a, label) {
    if (!st.tabs.length) return say('No open tab. Press + in the main window to open tabs.');
    const ids = targets();
    if (!ids.length) return say('Select tabs first.');
    const r = await tp.invoke('tp:ctl', a, ids);
    if (!r) return say('The main window did not answer. Close this panel and open it again.');
    if (r.error) return say('Error: ' + r.error);
    say(`${label || a}: done on ${r.done} of ${r.total} tabs`);
  }
  const cbtn = (ic, label, a, cls = '') => { const b = el('button', 'cbtn ' + cls, icon(ic), el('span', '', txt(label))); b.dataset.need = '1'; b.onclick = () => act(a, label); return b; };
  const card = (ic, title, ...kids) => { const h3 = el('h3', '', icon(ic), txt(title), el('span', 'chev', icon('down'))); const s = el('section', 'card2', h3, el('div', 'cbody', ...kids)); h3.onclick = () => s.classList.toggle('shut'); return s; };
  const sec = t => el('div', 'sec2', el('span', '', txt(t)));
  const tgl = (ic, title, sub, key) => { const i = el('input'); i.type = 'checkbox'; i.dataset.key = key; return Object.assign(el('label', 'tgl', i, icon(ic), el('span', 'tx', el('b', '', txt(title)), el('small', '', txt(sub))), el('span', 'tsw')), { input: i }); };
  const num = (lo, hi, v) => { const i = el('input'); i.type = 'number'; i.min = lo; i.max = hi; i.step = 1; i.value = v; return i; };
  const field = (label, input) => el('div', 'field2', el('span', 'lbl', txt(label)), input);

  const root = $('#root');
  $('#logo').append(icon('grid', 'ic2'));
  $('#pin').append(icon('pin'));

  /* ---------- MANUAL ---------- */
  root.append(sec('Manual'));
  const segAll = el('button', 'on', txt('All tabs')), segSel = el('button', '', txt('Selected 0'));
  segAll.onclick = () => { target = 'all'; draw(); }; segSel.onclick = () => { target = 'sel'; draw(); };
  const selAll = el('button', 'mini2', icon('check'), txt('Select all')), selNone = el('button', 'mini2', txt('None'));
  selAll.onclick = () => { st.tabs.forEach(t => picked.add(t.id)); target = 'sel'; draw(); };
  selNone.onclick = () => { picked.clear(); target = 'all'; draw(); };
  const list = el('div', 'vlist');
  root.append(card('list', 'Tabs', el('div', 'row2', el('div', 'seg2', segAll, segSel), selAll, selNone), list));

  const linkBox = el('textarea', 'lnk'); linkBox.rows = 3; linkBox.placeholder = 'One link per line, up to 5. Each link opens in its own tab.';
  const openBtn = el('button', 'mini2 on', icon('plus'), txt('Open in new tabs'));
  openBtn.onclick = async () => {
    const urls = linkBox.value.split(/\n+/).map(s => s.trim()).filter(Boolean);
    if (!urls.length) return say('Write at least one link.');
    if (urls.length > 5) say('Only the first 5 links are opened. Open the rest by hand.');
    const r = await tp.invoke('tp:open', urls.slice(0, 5));
    say(r ? `Opened ${r.opened} tab${r.opened === 1 ? '' : 's'}.` : 'The main window did not answer.');
    if (r && r.opened) linkBox.value = '';
  };
  root.append(card('plus', 'Open links', linkBox, el('div', 'row2', openBtn)));

  const zoomLbl = el('span', 'lbl', txt('Zoom'));
  root.append(card('play', 'Tab commands',
    el('div', 'grid4', cbtn('reload', 'Reload', 'reload'), cbtn('stop', 'Stop', 'stop'), cbtn('back', 'Back', 'back'), cbtn('fwd', 'Forward', 'forward')),
    el('div', 'grid4', cbtn('top', 'Top', 'top'), cbtn('up', 'Up', 'up'), cbtn('down', 'Down', 'down'), cbtn('bottom', 'Bottom', 'bottom')),
    el('div', 'grid4', cbtn('mute', 'Mute', 'mute'), cbtn('volume', 'Unmute', 'unmute'), cbtn('pause', 'Pause', 'pausemedia'), cbtn('play', 'Play', 'playmedia')),
    el('div', 'grid4', cbtn('zin', 'Zoom +', 'zoomin'), cbtn('zout', 'Zoom -', 'zoomout'), cbtn('restart', 'Zoom 100', 'zoomreset'), cbtn('copy', 'Duplicate', 'duplicate')),
    el('div', 'grid2', cbtn('eye', 'Show window', 'show', 'good'), cbtn('close', 'Close tabs', 'close', 'warn'))));

  /* ---------- AUTOMATION ---------- */
  root.append(sec('Automation'));
  const sec_ = num(3, 3600, 10), down = num(0, 50, 3), up = num(0, 50, 1), reloadEvery = num(1, 1000, 5), stopAfter = num(0, 100000, 0), stopMin = num(0, 1440, 0);
  const aScroll = tgl('down', 'Auto scroll', 'Down a few times, then up, round after round', 'scroll');
  const aReload = tgl('reload', 'Auto reload', 'Reload the tabs every few rounds', 'reload');
  const aRotate = tgl('eye', 'Rotate tabs', 'Bring the next tab to the front each round', 'rotate');
  const startBtn = el('button', 'startbtn', icon('bolt'), txt('Start automation'));
  const readCfg = () => ({ sec: Math.max(3, Math.round(Number(sec_.value) || 10)), acts: { scroll: aScroll.input.checked, reload: aReload.input.checked, rotate: aRotate.input.checked },
    down: Number(down.value) || 0, up: Number(up.value) || 0, reloadEvery: Number(reloadEvery.value) || 5, stopAfter: Number(stopAfter.value) || 0, stopMin: Number(stopMin.value) || 0, ids: target === 'sel' && picked.size ? [...picked] : null });
  startBtn.onclick = async () => {
    if (st.auto.running) { await tp.invoke('tp:auto', { sec: 0 }); return say('Automation stopped.'); }
    const c = readCfg();
    if (!c.acts.scroll && !c.acts.reload && !c.acts.rotate) return say('Switch on at least one automation first.');
    if (!st.tabs.length) return say('No open tab. Press + in the main window first.');
    await tp.invoke('tp:auto', c); say(`Automation runs every ${c.sec} seconds.`);
  };
  root.append(card('bolt', 'Automation',
    field('Every (seconds, 3 or more)', sec_), aScroll, el('div', 'grid2', field('Scroll down times', down), field('Then up times', up)),
    aReload, field('Reload every N rounds', reloadEvery), aRotate,
    el('div', 'grid2', field('Stop after rounds (0 = never)', stopAfter), field('Stop after minutes (0 = never)', stopMin)), startBtn));
  root.append(sec('Command'));
  const cmdBox = el('textarea', 'lnk'); cmdBox.rows = 6; cmdBox.value = 'up\nwait 5\ndown\nwait 5';
  cmdBox.placeholder = 'One command per line, for example:\nup\nwait 5\ndown';
  const cmdOn = el('input'); cmdOn.type = 'checkbox'; try { cmdOn.checked = localStorage.getItem('tp-cmd-on') === '1'; } catch {}
  const cmdOnRow = el('label', 'bluetick', cmdOn, el('span', 'box'), el('span', 'tx', el('b', '', txt('Turn commands on')), el('small', '', txt('Commands run only while this blue tick is on'))));
  cmdOn.onchange = async () => { try { localStorage.setItem('tp-cmd-on', cmdOn.checked ? '1' : '0'); } catch {} if (!cmdOn.checked && st.cmd && st.cmd.running) { await tp.invoke('tp:script', null); say('Commands are off. The running command was stopped.'); } else say(cmdOn.checked ? 'Commands are on.' : 'Commands are off.'); draw(); };
  const cmdLoops = num(0, 100000, 1);
  const cmdBtn = el('button', 'startbtn', icon('play'), txt('Run command'));
  cmdBtn.onclick = async () => {
    if (st.cmd && st.cmd.running) { await tp.invoke('tp:script', null); return say('Command stopped.'); }
    if (!cmdOn.checked) return say('Tick the blue box to turn commands on first.');
    const r = await tp.invoke('tp:script', cmdBox.value, Number(cmdLoops.value) || 0, target === 'sel' && picked.size ? [...picked] : null, true);
    if (!r) return say('The main window did not answer. Close this panel and open it again.');
    say(r.error ? r.error : 'Command is running.');
  };
  root.append(card('wrench', 'Command', cmdOnRow, cmdBox, field('Run how many times (0 = until stopped)', cmdLoops), cmdBtn,
    el('p', 'hint2', txt('Words: up, down, top, bottom, reload, back, forward, stop, mute, unmute, pause, play, zoom in, zoom out, zoom reset. "wait 5" waits 5 seconds. More commands will come later.'))));
  const logBox = el('div', 'logbox');
  root.append(card('list', 'Activity', logBox));

  function draw() {
    const s = st;
    $('#who').textContent = s.account ? `${s.account} | ${s.tabs.length} tab${s.tabs.length === 1 ? '' : 's'}` : 'No account';
    const run = !!(s.auto && s.auto.running);
    $('#pill').textContent = run ? `Running ${s.auto.cycles} rounds` : 'Idle'; $('#pill').classList.toggle('run', run);
    for (const id of [...picked]) if (!s.tabs.some(t => t.id === id)) picked.delete(id);
    if (!picked.size && target === 'sel') target = 'all';
    segAll.classList.toggle('on', target === 'all'); segSel.classList.toggle('on', target === 'sel'); segSel.textContent = `Selected ${picked.size}`;
    list.replaceChildren(...(s.tabs.length ? s.tabs.map(t => {
      const box = el('input'); box.type = 'checkbox'; box.checked = picked.has(t.id);
      box.onchange = () => { if (box.checked) picked.add(t.id); else picked.delete(t.id); target = picked.size ? 'sel' : 'all'; draw(); };
      return el('label', 'vrow', box, el('span', '', txt(`${t.loading ? '... ' : ''}${t.title || t.host || 'New tab'}${t.muted ? ' (muted)' : ''}`)));
    }) : [el('p', 'hint2', txt('No tab is open. Press + in the main window.'))]));
    for (const b of document.querySelectorAll('[data-need]')) b.disabled = !s.tabs.length;
    { const cr = !!(s.cmd && s.cmd.running); cmdBtn.replaceChildren(icon(cr ? 'stop' : 'play'), txt(cr ? 'Stop command' : 'Run command')); cmdBtn.classList.toggle('stop', cr); cmdBtn.disabled = !cr && !cmdOn.checked; cmdBox.disabled = !cmdOn.checked && !cr; }
    startBtn.replaceChildren(icon(run ? 'stop' : 'bolt'), txt(run ? 'Stop automation' : 'Start automation')); startBtn.classList.toggle('stop', run);
    logBox.replaceChildren(...(s.log && s.log.length ? s.log.slice(0, 25).map(l => el('div', 'logrow', txt(l))) : [el('p', 'hint2', txt('Nothing yet.'))]));
  }
  tp.onState(s => { st = s; draw(); });
  tp.invoke('tp:state').then(s => { if (s) { st = s; draw(); } });
  setInterval(() => tp.invoke('tp:state').then(s => { if (s) { st = s; if (!document.activeElement || document.activeElement.tagName !== 'INPUT') draw(); } }).catch(() => {}), 2000);
  $('#pin').onclick = () => tp.invoke('tp:pin');
})();
