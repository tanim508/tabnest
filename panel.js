'use strict';
(() => {
  const cp = window.panel;
  const $ = s => document.querySelector(s);
  const picked = new Set();
  let st = { tiles: [], auto: 0 };
  // These change something on the account, so several at once are confirmed first.
  const ASK = { like: 'Like', unlike: 'Remove the like on', follow: 'Follow / subscribe on', unfollow: 'Unfollow / unsubscribe on', share: 'Open share on' };
  const targets = () => st.tiles.filter(t => t.live && (!picked.size || picked.has(t.id))).map(t => t.id);
  const say = m => { $('#msg').textContent = m; };

  async function act(a) {
    const ids = targets();
    if (!ids.length) return say('No loaded video. Open Play Video in the main window first.');
    if (ASK[a] && ids.length > 1 && !confirm(`${ASK[a]} ${ids.length} videos with the account "${st.account}"?`)) return;
    say('Working...');
    const r = await cp.invoke('cp:ctl', a, ids);
    if (!r) return say('Not available');
    say(r.busy ? 'Still working on the last command' : `Done on ${r.done} of ${r.total}${r.done < r.total ? ' (button not found or already set on the rest)' : ''}`);
  }
  function draw(s) {
    if (!s) return;
    st = s;
    for (const id of picked) if (!s.tiles.some(t => t.id === id)) picked.delete(id);
    $('#who').textContent = s.account ? `Account: ${s.account}` : 'Control panel';
    $('#auto').value = String(s.auto);
    $('#pin').classList.toggle('primary', s.pinned);
    $('#list').replaceChildren(...s.tiles.map(t => {
      const row = document.createElement('label'), box = document.createElement('input'), name = document.createElement('span');
      row.className = 'cprow' + (t.live ? '' : ' off');
      box.type = 'checkbox'; box.checked = picked.has(t.id);
      box.onchange = () => { if (box.checked) picked.add(t.id); else picked.delete(t.id); };
      name.textContent = `${t.n}. ${t.title}${t.live ? '' : ' (not loaded)'}`;
      row.append(box, name);
      return row;
    }));
  }
  for (const b of $('#buttons').children) b.onclick = () => act(b.dataset.a);
  $('#auto').onchange = e => cp.invoke('cp:auto', Number(e.target.value), picked.size ? [...picked] : null);
  $('#pin').onclick = () => cp.invoke('cp:pin');
  // Keyboard: space = play, P = pause, arrows = up / down, M = mute, U = unmute
  const KEYS = { ' ': 'play', p: 'pause', m: 'mute', u: 'unmute', ArrowUp: 'prev', ArrowDown: 'next', ArrowLeft: 'rewind', ArrowRight: 'forward' };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.tagName === 'SELECT' || !Object.hasOwn(KEYS, e.key)) return;
    e.preventDefault(); act(KEYS[e.key]);
  });
  cp.onState(draw);
  cp.invoke('cp:state').then(draw);
})();
