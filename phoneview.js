'use strict';
const P = new URLSearchParams(location.search);
if (P.get('tile')) document.body.classList.add('tile');
if (P.get('title')) document.title = P.get('title');
const cv = document.getElementById('c'), ctx = cv.getContext('2d'), msg = document.getElementById('msg');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let id = '', W = 0, H = 0;
const say = t => { msg.textContent = t || ''; msg.style.display = t ? '' : 'none'; };

async function boot() {
  for (;;) {
    try { say('ফোন চালু হচ্ছে… (প্রথমবার কয়েক মিনিট লাগতে পারে)'); id = (await tnPhone.start(P.get('avd'), P.get('url'), P.get('pkg'))).id; break; }
    catch (e) { say('ফোন চালু হয়নি। আবার চেষ্টা হচ্ছে… (আগে অটো সেটআপ শেষ হতে দিন)'); await sleep(6000); }
  }
  loop();
}
async function loop() {
  let bad = 0;
  for (;;) {
    if (document.visibilityState === 'hidden') { await sleep(400); continue; }
    const t0 = Date.now();
    try {
      const f = await tnPhone.frame(id);
      if (f.w !== W || f.h !== H) { W = cv.width = f.w; H = cv.height = f.h; document.getElementById('ph').style.aspectRatio = W + ' / ' + H; }
      ctx.putImageData(new ImageData(new Uint8ClampedArray(f.data.buffer, f.data.byteOffset, f.w * f.h * 4), f.w, f.h), 0, 0);
      say(''); bad = 0;
    } catch { if (++bad > 3) say('ফোনের স্ক্রিন পাওয়া যাচ্ছে না…'); await sleep(700); }
    const left = 40 - (Date.now() - t0); if (left > 0) await sleep(left);
  }
}
const send = (kind, a) => id && tnPhone.input(id, kind, a).catch(() => {});
const pos = e => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(W, (e.clientX - r.left) * W / r.width)), Math.max(0, Math.min(H, (e.clientY - r.top) * H / r.height))]; };
let down = null;
cv.addEventListener('pointerdown', e => { cv.focus(); cv.setPointerCapture(e.pointerId); down = { p: pos(e), t: Date.now() }; });
cv.addEventListener('pointerup', e => {
  if (!down) return; const [x, y] = pos(e), [x0, y0] = down.p, ms = Date.now() - down.t; down = null;
  const moved = Math.hypot(x - x0, y - y0) > 14;
  if (!moved) return ms > 500 ? send('swipe', { x1: x0, y1: y0, x2: x0, y2: y0, ms: 700 }) : send('tap', { x: x0, y: y0 });
  send('swipe', { x1: x0, y1: y0, x2: x, y2: y, ms: Math.max(80, Math.min(600, ms)) });
});
let wheelAt = 0;
cv.addEventListener('wheel', e => {
  e.preventDefault(); if (Date.now() - wheelAt < 280) return; wheelAt = Date.now();
  const x = W / 2, a = H * 0.68, b = H * 0.32;
  send('swipe', e.deltaY > 0 ? { x1: x, y1: a, x2: x, y2: b, ms: 220 } : { x1: x, y1: b, x2: x, y2: a, ms: 220 });
}, { passive: false });
let buf = '', bt = 0;
const flush = () => { if (buf) { send('text', { t: buf }); buf = ''; } };
cv.addEventListener('keydown', e => {
  const k = { Enter: 66, Backspace: 67, Escape: 4, Tab: 61, ArrowUp: 19, ArrowDown: 20, ArrowLeft: 21, ArrowRight: 22, Delete: 112 }[e.key];
  if (k) { e.preventDefault(); flush(); return send('key', { code: k }); }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); buf += e.key; clearTimeout(bt); bt = setTimeout(flush, 120); }
});
document.getElementById('shot').onclick = () => cv.toBlob(b => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'phone-' + Date.now() + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
document.getElementById('top').onclick = async e => { const on = await tnPhone.top(); e.currentTarget.classList.toggle('on', !!on); };
document.getElementById('pop').onclick = () => tnPhone.popout(P.get('avd'), P.get('title') || 'Video');
for (const b of document.querySelectorAll('#bar button, #side button[data-k]')) b.onclick = () => send('key', { code: Number(b.dataset.k) });
const st = document.getElementById('store'), sl = document.getElementById('sl');
async function loadStore() {
  let a = []; try { a = await tnPhone.store(id); } catch {}
  sl.replaceChildren(...(a.length ? a : [{ name: 'এখনও কোনো অ্যাপ সেভ হয়নি', none: 1 }]).map(x => {
    const r = document.createElement('div'); r.className = 'row'; const n = document.createElement('b'); n.textContent = x.name; r.append(n);
    if (!x.none) { const b = document.createElement('button'); b.textContent = x.installed ? 'Open' : 'Get';
      b.onclick = async () => { b.disabled = true; if (x.installed) await tnPhone.launch(id, x.id); else { b.textContent = '...'; await tnPhone.get(id, x.id); loadStore(); } setTimeout(() => { b.disabled = false; }, 1500); };
      r.append(b); }
    return r;
  }));
}
document.getElementById('storeb').onclick = () => { st.classList.toggle('on'); if (st.classList.contains('on')) loadStore(); };
document.getElementById('sx').onclick = () => st.classList.remove('on');
document.getElementById('sw').onclick = () => tnPhone.storeWeb(id);
boot();
