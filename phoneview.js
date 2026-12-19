'use strict';
const P = new URLSearchParams(location.search);
if (P.get('tile')) document.body.classList.add('tile');
if (P.get('title')) document.title = P.get('title');
const cv = document.getElementById('c'), ctx = cv.getContext('2d'), msg = document.getElementById('msg');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let id = '', W = 0, H = 0;
const say = t => { msg.textContent = t || ''; msg.style.display = t ? '' : 'none'; };

async function boot() {
  for (let n = 0; ; n++) {
    try { say('ফোন চালু হচ্ছে… (প্রথমবার কয়েক মিনিট লাগতে পারে)'); id = (await tnPhone.start(P.get('avd'), P.get('url'), P.get('pkg'), P.get('via'))).id; break; }
    catch (e) {
      // not started yet: show what is happening (download progress, or the real reason it cannot start)
      let t = 'ফোন চালু হচ্ছে…'; try { const st = await tnPhone.status(); t = st.error || (st.running ? st.msg : '') || st.startError || st.msg || t; } catch {}
      say(t + (n ? '' : '')); await sleep(4000);
    }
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
    const r = document.createElement('div'); r.className = 'row'; const n = document.createElement('b'); n.textContent = x.name; if (!x.none && window.TNBrand) { const l = TNBrand.appIcon(x, 52); if (l) r.append(l); else { const f = document.createElement('span'); f.className = 'ph'; f.textContent = String(x.name).slice(0, 1).toUpperCase(); r.append(f); } } r.append(n);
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

// Cloner: always inside every phone window. Any saved app can be copied; each copy is its own phone (WhatsApp 1, WhatsApp 2 ...).
const cl = document.getElementById('cl'), cs = document.getElementById('cs'), cn = document.getElementById('cn');
const logoOf = (name, icon) => { const l = window.TNBrand && TNBrand.appIcon({ name, icon }, 30); if (l) return l; const s = document.createElement('span'); s.className = 'ph'; s.textContent = String(name).slice(0, 1).toUpperCase(); return s; };
async function loadCloner() {
  let apps = [], cls = []; try { apps = await tnPhone.apps(); cls = await tnPhone.clones(); } catch {}
  const rows = [];
  const mk = (name, icon, ...btns) => { const r = document.createElement('div'); r.className = 'row'; const n = document.createElement('b'); n.textContent = name; r.append(logoOf(name, icon), n, ...btns); return r; };
  const btn = (t, fn, c) => { const b = document.createElement('button'); b.textContent = t; if (c) b.className = c; b.onclick = async () => { b.disabled = true; try { await fn(); } catch {} setTimeout(() => { b.disabled = false; loadCloner(); }, 800); }; return b; };
  if (!apps.length) rows.push(Object.assign(document.createElement('p'), { textContent: 'এখনও কোনো অ্যাপ সেভ হয়নি। আগে ফোনে অ্যাপ ডাউনলোড করুন।' }));
  for (const a of apps) rows.push(mk(a.name, a.icon, btn('Clone', () => tnPhone.clone(a.id, Math.max(1, Math.min(10, Number(cn.value) || 1))))));
  if (cls.length) { const h = document.createElement('b'); h.textContent = 'My clones'; h.style.cssText = 'display:block;margin:12px 0 4px'; rows.push(h); }
  for (const c of cls) rows.push(mk(c.label, c.icon, btn('Open', () => tnPhone.cloneOpen(c.id)), btn('Delete', () => confirm('Delete ' + c.label + '? Everything in it is cleared.') ? tnPhone.cloneDel(c.id) : 0, 'del')));
  cs.replaceChildren(...rows);
}
document.getElementById('clonerb').onclick = () => { cl.classList.toggle('on'); if (cl.classList.contains('on')) loadCloner(); };
document.getElementById('cx').onclick = () => cl.classList.remove('on');
