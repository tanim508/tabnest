'use strict';
const q = document.getElementById('q'), n = document.getElementById('n');
let t = 0;
const run = async (forward, again) => {
  const r = await window.find.run(q.value, forward, again);
  n.textContent = r && q.value ? (r.matches ? `${r.active}/${r.matches}` : '0') : '';
};
q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => run(true, false), 120); });
q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(!e.shiftKey, true); } else if (e.key === 'Escape') window.find.close(); });
document.getElementById('up').onclick = () => run(false, true);
document.getElementById('dn').onclick = () => run(true, true);
document.getElementById('x').onclick = () => window.find.close();
q.focus();
