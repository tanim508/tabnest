'use strict';
(() => {
  const cp = window.panel;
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

  const picked = new Set();
  let st = { tiles: [], auto: { acts: {} }, log: [] };
  let target = 'all';
  const say = m => { $('#msg').textContent = m; };
  const targets = () => st.tiles.filter(t => t.live && (target === 'all' || picked.has(t.id))).map(t => t.id);
  const ASK = { like: 'Like', unlike: 'Remove the like on', follow: 'Follow on', unfollow: 'Unfollow on', share: 'Open share on', sharecopy: 'Share and copy the link of' };

  async function act(a, label) {
    const ids = targets();
    if (!ids.length) return say(target === 'sel' ? 'Select videos first.' : 'No loaded video. Open Play Video in the main window first.');
    if (ASK[a] && ids.length > 1 && !confirm(`${ASK[a]} ${ids.length} videos with the account "${st.account}"?`)) return;
    say('Working...');
    const r = await cp.invoke('cp:ctl', a, ids);
    if (!r) return say('Not available');
    say(r.busy ? 'Still working on the last command.' : `${label || a}: done on ${r.done} of ${r.total}${r.skipped ? `, ${r.skipped} already followed before` : ''}${r.done + (r.skipped || 0) < r.total ? ' (button not found or already set on the rest)' : ''}`);
  }
  const cbtn = (ic, label, a, cls = '') => { const b = el('button', 'cbtn ' + cls, icon(ic), el('span', '', txt(label))); b.dataset.need = '1'; b.onclick = () => act(a, label); return b; };
  const card = (ic, title, ...kids) => el('section', 'card2', el('h3', '', icon(ic), txt(title)), ...kids);
  const tgl = (ic, title, sub, key) => { const i = el('input'); i.type = 'checkbox'; i.dataset.key = key; const l = el('label', 'tgl', i, icon(ic), el('span', 'tx', el('b', '', txt(title)), el('small', '', txt(sub))), el('span', 'sw')); return { node: l, input: i }; };

  /* ---------- build once ---------- */
  const root = $('#root');
  $('#logo').append(icon('grid', 'ic2'));
  $('#pin').append(icon('pin'));

  // 1. which videos
  const segAll = el('button', 'on', txt('All videos')), segSel = el('button', '', txt('Selected 0'));
  segAll.onclick = () => { target = 'all'; draw(); }; segSel.onclick = () => { target = 'sel'; draw(); };
  const selAll = el('button', 'mini2', icon('check'), txt('Select all')), selNone = el('button', 'mini2', txt('None'));
  selAll.onclick = () => { st.tiles.forEach(t => picked.add(t.id)); target = 'sel'; draw(); };
  selNone.onclick = () => { picked.clear(); draw(); };
  const list = el('div', 'vlist');
  root.append(card('list', 'Videos', el('div', 'row2', el('div', 'seg2', segAll, segSel), selAll, selNone), list));

  // 2. playback
  const speed = el('select'); for (const v of ['0.5', '0.75', '1', '1.25', '1.5', '2']) speed.append(Object.assign(el('option'), { value: v, textContent: v + 'x' })); speed.value = '1';
  speed.onchange = () => act('speed:' + speed.value, 'Speed ' + speed.value + 'x');
  const vol = el('input'); vol.type = 'range'; vol.min = 0; vol.max = 100; vol.value = 100;
  vol.onchange = () => act('vol:' + vol.value, 'Volume ' + vol.value);
  const loopB = el('button', 'mini2', icon('loop'), txt('Loop on')), loopOff = el('button', 'mini2', txt('Loop off'));
  loopB.onclick = () => act('loopon', 'Loop on'); loopOff.onclick = () => act('loopoff', 'Loop off');
  root.append(card('play', 'Play and sound',
    el('div', 'grid4', cbtn('play', 'Play', 'play', 'good'), cbtn('pause', 'Pause', 'pause'), cbtn('mute', 'Mute', 'mute'), cbtn('volume', 'Unmute', 'unmute'),
      cbtn('rew', '-10 s', 'rewind'), cbtn('fwd', '+10 s', 'forward'), cbtn('restart', 'Restart', 'restart'), cbtn('wrench', 'Fix stuck', 'revive', 'warn')),
    el('div', 'row2', el('div', 'field2', el('span', 'lbl', txt('Volume')), vol), el('div', 'field2', el('span', 'lbl', txt('Speed')), speed)),
    el('div', 'row2', loopB, loopOff)));

  // 3. move
  root.append(card('down', 'Move',
    el('div', 'grid4', cbtn('up', 'Up', 'prev'), cbtn('down', 'Down', 'next'), cbtn('back', 'Back', 'back'), cbtn('reload', 'Reload', 'reload'))));

  // 4. actions
  root.append(card('heart', 'Actions on the account',
    el('div', 'grid4', cbtn('heart', 'Like', 'like', 'like'), cbtn('heartx', 'Unlike', 'unlike'), cbtn('uplus', 'Follow', 'follow', 'follow'), cbtn('uminus', 'Unfollow', 'unfollow')),
    el('div', 'grid3', cbtn('share', 'Open share', 'share'), cbtn('copy', 'Share + copy link', 'sharecopy', 'yellow'), cbtn('link', 'Copy link', 'copy')),
    el('p', 'hint2', txt('Yellow = the site\u2019s own Copy link button (TikTok\u2019s yellow one). Plain Copy link copies the video address. Follow skips an account that was followed before.'))));

  // 5. automation
  const sec = el('input'); sec.type = 'number'; sec.min = 10; sec.max = 3600; sec.step = 1; sec.value = 10;
  const chips = el('div', 'chips2');
  for (const v of [10, 15, 20, 30, 45, 60]) { const c = el('button', 'chip2', txt(v + ' s')); c.onclick = () => { sec.value = v; apply(); syncChips(); }; c.dataset.v = v; chips.append(c); }
  const syncChips = () => { for (const c of chips.children) c.classList.toggle('on', c.dataset.v === String(sec.value)); };
  sec.oninput = syncChips;
  const T = { scroll: tgl('down', 'Auto scroll', 'Next video every round', 'scroll'), like: tgl('heart', 'Auto like', 'Like the video on screen', 'like'), follow: tgl('uplus', 'Auto follow (once)', 'An account is never followed twice', 'follow'),
    share: tgl('copy', 'Auto share + copy link', 'Presses Share, then the yellow Copy link', 'share'), link: tgl('link', 'Auto copy link', 'Plain address of the video', 'link') };
  const jitter = tgl('dice', 'Random timing', 'A little different each round (never under 10 s)', 'jitter');
  const stopAfter = el('input'); stopAfter.type = 'number'; stopAfter.min = 0; stopAfter.max = 100000; stopAfter.value = 0;
  const chance = el('select'); for (const v of [100, 75, 50, 25]) chance.append(Object.assign(el('option'), { value: v, textContent: v === 100 ? 'Every round' : `${v}% of rounds` }));
  const num = (min, max, v = 0) => { const i = el('input'); i.type = 'number'; i.min = min; i.max = max; i.value = v; return i; };
  const stopMin = num(0, 1440), capLike = num(0, 100000), capFollow = num(0, 100000), capShare = num(0, 100000);
  const revive = tgl('wrench', 'Keep videos playing', 'Starts a video again if it stopped by itself', 'revive'); revive.input.checked = true;
  const limits = el('div', 'grid2',
    el('div', 'field2', el('span', 'lbl', txt('Like / follow / share how often')), chance), el('div', 'field2', el('span', 'lbl', txt('Stop after minutes (0 = never)')), stopMin),
    el('div', 'field2', el('span', 'lbl', txt('Max likes (0 = no limit)')), capLike), el('div', 'field2', el('span', 'lbl', txt('Max follows (0 = no limit)')), capFollow),
    el('div', 'field2', el('span', 'lbl', txt('Max shares (0 = no limit)')), capShare));
  // saved setups: remembered on this computer
  const KEY = 'tn-auto-presets';
  const store = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const keep = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} };
  const presetSel = el('select'), presetName = el('input'); presetName.type = 'text'; presetName.placeholder = 'Name for this setup'; presetName.maxLength = 30;
  presetName.className = 'cp-text';
  const fillPresets = () => { presetSel.replaceChildren(Object.assign(el('option'), { value: '', textContent: 'Saved setups...' }), ...Object.keys(store()).map(k => Object.assign(el('option'), { value: k, textContent: k }))); };
  const startB = el('button', 'startbtn', icon('bolt'), el('span', '', txt('Start automation')));
  const bar = el('div', 'bar2', el('i')), left = el('span', 'lbl', txt(''));
  const stats = el('div', 'stats'); const S_ = {};
  for (const [k, l] of [['scroll', 'Scroll'], ['like', 'Like'], ['follow', 'Follow'], ['share', 'Share'], ['link', 'Link']]) { const b = el('b', '', txt('0')); S_[k] = b; stats.append(el('div', 'stat', b, el('span', '', txt(l)))); }
  const forget = el('button', 'mini2 danger', icon('trash'), txt('Forget followed accounts'));
  forget.onclick = () => { if (confirm('Forget which accounts were followed? Auto follow may follow them again.')) cp.invoke('cp:forget').then(() => say('Followed list cleared.')); };
  const readCfg = () => {
    let s = Math.round(Number(sec.value) || 10);
    if (s < 10) { s = 10; sec.value = 10; say('The shortest time is 10 seconds.'); }
    const acts = {}; for (const k of Object.keys(T)) acts[k] = T[k].input.checked;
    return { sec: s, acts, jitter: jitter.input.checked, stopAfter: Number(stopAfter.value) || 0, chance: Number(chance.value), stopMin: Number(stopMin.value) || 0,
      capLike: Number(capLike.value) || 0, capFollow: Number(capFollow.value) || 0, capShare: Number(capShare.value) || 0, revive: revive.input.checked, ids: target === 'sel' && picked.size ? [...picked] : null };
  };
  const apply = () => { if (st.auto && st.auto.running) cp.invoke('cp:auto', readCfg()); };
  startB.onclick = async () => {
    if (st.auto && st.auto.running) return cp.invoke('cp:auto', { sec: 0 });
    const c = readCfg();
    if (!Object.values(c.acts).some(Boolean)) return say('Switch on at least one automation first.');
    if ((c.acts.like || c.acts.follow || c.acts.share) && !confirm(`Run automatic like / follow / share with the account "${st.account}" every ${c.sec} seconds?`)) return;
    await cp.invoke('cp:auto', c);
  };
  for (const k of Object.keys(T)) T[k].input.onchange = apply;
  for (const i of [chance, stopMin, capLike, capFollow, capShare]) i.onchange = apply;
  revive.input.onchange = apply;
  const setCfg = c => {
    sec.value = c.sec || 10; for (const k of Object.keys(T)) T[k].input.checked = !!(c.acts || {})[k];
    jitter.input.checked = !!c.jitter; stopAfter.value = c.stopAfter || 0; chance.value = String(c.chance || 100); stopMin.value = c.stopMin || 0;
    capLike.value = c.capLike || 0; capFollow.value = c.capFollow || 0; capShare.value = c.capShare || 0; revive.input.checked = c.revive !== false; syncChips(); apply();
  };
  const saveP = el('button', 'mini2', icon('save'), txt('Save')), delP = el('button', 'mini2 danger', icon('trash'), txt('Delete'));
  saveP.onclick = () => { const n = presetName.value.trim(); if (!n) return say('Type a name first.'); const o = store(); const c = readCfg(); delete c.ids; o[n] = c; keep(o); fillPresets(); presetSel.value = n; say(`Setup "${n}" saved.`); };
  delP.onclick = () => { if (!presetSel.value) return; const o = store(); delete o[presetSel.value]; keep(o); fillPresets(); say('Setup deleted.'); };
  presetSel.onchange = () => { const c = store()[presetSel.value]; if (c) { setCfg(c); presetName.value = presetSel.value; say(`Setup "${presetSel.value}" loaded.`); } };
  fillPresets();
  const presetsRow = el('div', 'grid2', el('div', 'field2', el('span', 'lbl', txt('Saved setups')), presetSel), el('div', 'field2', el('span', 'lbl', txt('Name')), presetName), saveP, delP);
  jitter.input.onchange = apply; sec.onchange = () => { readCfg(); syncChips(); apply(); }; stopAfter.onchange = apply;
  root.append(card('bolt', 'Automation',
    el('div', 'row2', el('div', 'field2', el('span', 'lbl', txt('Every (seconds, 10 or more)')), sec), el('div', 'field2', el('span', 'lbl', txt('Stop after (rounds, 0 = never)')), stopAfter)),
    chips, T.scroll.node, T.like.node, T.follow.node, T.share.node, T.link.node, jitter.node, revive.node, limits, presetsRow, startB, bar, left, stats, el('div', 'row2', forget)));

  // 6. loading and system
  const load = el('select'); for (const v of [10, 20, 30, 50, 100, 200, 300, 500]) load.append(Object.assign(el('option'), { value: v, textContent: v + ' videos together' }));
  load.onchange = async () => { const n = await cp.invoke('cp:limit', Number(load.value)); say(`Up to ${n} videos load together. The list can hold 500.`); };
  const loadInfo = el('p', 'hint2', txt(''));
  const phone = tgl('phone', 'Phone screen size', 'Show every video in a phone-sized screen', 'phone');
  phone.input.onchange = () => cp.invoke('cp:mobile', phone.input.checked);
  const awake = tgl('moon', 'Keep screen awake', 'The computer does not sleep while this runs', 'awake');
  awake.input.onchange = () => cp.invoke('cp:awake', awake.input.checked);
  root.append(card('grid', 'Videos and computer',
    el('div', 'field2', el('span', 'lbl', txt('Loaded at the same time (500 is the highest)')), load), loadInfo, phone.node, awake.node));

  // 7. copied links
  const linkCount = el('b', '', txt('0 links'));
  const lc = el('button', 'mini2', icon('copy'), txt('Copy all')), ls = el('button', 'mini2', icon('save'), txt('Save .txt')), lx = el('button', 'mini2 danger', icon('trash'), txt('Clear'));
  lc.onclick = () => cp.invoke('cp:links', 'copy').then(() => say('All copied links are on the clipboard.')); ls.onclick = () => cp.invoke('cp:links', 'save'); lx.onclick = () => cp.invoke('cp:links', 'clear');
  root.append(card('link', 'Copied links', el('div', 'row2', linkCount, el('span', 'grow'), lc, ls, lx),
    el('p', 'hint2', txt('Every link that Copy link or Share + copy link collects is kept here, without repeats.'))));

  // 8. log
  const log = el('div', 'log');
  root.append(card('list', 'Activity', log));

  const all = () => [...document.querySelectorAll('[data-need]')];
  function draw(s) {
    if (s) st = s;
    s = st;
    for (const id of picked) if (!s.tiles.some(t => t.id === id)) picked.delete(id);
    $('#who').textContent = s.account ? `Account: ${s.account}` : 'No account yet';
    const a = s.auto || {};
    $('#pill').textContent = a.running ? `Auto every ${a.sec} s` : 'Idle'; $('#pill').classList.toggle('run', !!a.running);
    $('#pin').classList.toggle('on', !!s.pinned);
    segAll.classList.toggle('on', target === 'all'); segSel.classList.toggle('on', target === 'sel'); segSel.textContent = `Selected ${picked.size}`;
    const none = !s.tiles.some(t => t.live);
    for (const b of all()) b.disabled = none;
    // controls the person is not typing in follow the real state
    if (document.activeElement !== sec && a.sec) { sec.value = a.sec; syncChips(); }
    if (a.acts) for (const k of Object.keys(T)) if (document.activeElement !== T[k].input) T[k].input.checked = !!a.acts[k];
    if (document.activeElement !== jitter.input) jitter.input.checked = !!a.jitter;
    if (a.running) {
      if (document.activeElement !== chance) chance.value = String(a.chance || 100);
      if (document.activeElement !== stopMin) stopMin.value = a.stopMin || 0;
      const cp_ = a.cap || {};
      if (document.activeElement !== capLike) capLike.value = cp_.like || 0;
      if (document.activeElement !== capFollow) capFollow.value = cp_.follow || 0;
      if (document.activeElement !== capShare) capShare.value = cp_.share || 0;
      if (document.activeElement !== revive.input) revive.input.checked = a.revive !== false;
    }
    if (document.activeElement !== stopAfter && a.running) stopAfter.value = a.stopAfter || 0;
    startB.classList.toggle('stop', !!a.running);
    startB.replaceChildren(icon(a.running ? 'stop' : 'bolt'), el('span', '', txt(a.running ? 'Stop automation' : 'Start automation')));
    for (const k of Object.keys(S_)) S_[k].textContent = (a.counts || {})[k] || 0;
    if (document.activeElement !== load) load.value = String(s.load);
    if (![...load.options].some(o => o.value === String(s.load))) load.append(Object.assign(el('option'), { value: s.load, textContent: s.load + ' videos together' })), load.value = String(s.load);
    loadInfo.textContent = `${s.loaded} of ${s.total} videos loaded now. A big number needs a strong computer: 50 is a good start.`;
    phone.input.checked = !!s.mobile; awake.input.checked = !!s.awake;
    linkCount.textContent = `${s.links} link${s.links === 1 ? '' : 's'}`; lc.disabled = ls.disabled = lx.disabled = !s.links;
    log.textContent = (s.log && s.log.length ? s.log.join('\n') : 'Nothing yet.'); log.scrollTop = log.scrollHeight;
    list.replaceChildren(...(s.tiles.length ? s.tiles.map(t => {
      const row = el('label', 'vrow' + (t.live ? '' : ' off')), box = el('input');
      box.type = 'checkbox'; box.checked = picked.has(t.id);
      box.onchange = () => { if (box.checked) picked.add(t.id); else picked.delete(t.id); if (picked.size) target = 'sel'; draw(); };
      row.append(box, el('span', '', txt(`${t.n}. ${t.title}`)), el('em', '', txt(t.muted ? 'muted' : t.live ? t.host : 'waiting')));
      return row;
    }) : [el('p', 'hint2', txt('No videos yet. Add videos in Play Video.'))]));
  }
  // countdown to the next round
  setInterval(() => {
    const a = st.auto || {};
    if (a.running && a.next) {
      const rem = Math.max(0, a.next - Date.now()), total = (a.sec || 10) * 1000;
      bar.firstChild.style.width = Math.min(100, (1 - rem / total) * 100) + '%';
      left.textContent = `Next round in ${Math.ceil(rem / 1000)} s | rounds done: ${a.cycles}${a.until ? ` | time left ${Math.max(0, Math.ceil((a.until - Date.now()) / 60000))} min` : ''}`;
    } else { bar.firstChild.style.width = '0%'; left.textContent = a.running ? 'Working on this round...' : 'Not running.'; }
  }, 250);

  $('#pin').onclick = () => cp.invoke('cp:pin');
  // Keyboard: space = play, P = pause, arrows = up / down / -10s / +10s, M = mute, U = unmute, L = like
  const KEYS = { ' ': 'play', p: 'pause', m: 'mute', u: 'unmute', ArrowUp: 'prev', ArrowDown: 'next', ArrowLeft: 'rewind', ArrowRight: 'forward' };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || ['SELECT', 'INPUT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName) || !Object.hasOwn(KEYS, e.key)) return;
    e.preventDefault(); act(KEYS[e.key]);
  });
  cp.onState(draw);
  cp.invoke('cp:state').then(draw);
})();
