'use strict';
// Drawn previews of a device model (front and back), made from the model's own size and type, so every model has a picture
// without needing the internet. window.TNPreview.svg(model, colour, {side:'front'|'back'|'both', px}) -> an <svg> or <div> element.
(() => {
let uid = 0;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function mix(hex, to, k) {
  const p = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)), a = p(/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#6f8cff'), b = p(to);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('');
}
// What kind of phone or tablet it is, from the name, brand and year
function traits(m) {
  const n = (m.name || '').toLowerCase(), b = m.brand, y = m.year || 2020;
  const t = { kind: m.kind, brand: b, year: y, name: n };
  t.tri = /trifold|mate xts?\b|ultimate g fold/.test(n);
  t.duo = /surface duo/.test(n);
  t.flip = !t.tri && /flip|razr/.test(n);
  t.fold = !t.tri && !t.flip && !t.duo && (/fold|oneplus open|pura x\b|samsung w2\d|find n\d?( |$)|find n$|magic v\d?( |$)|magic v$|mate x\d?( |$)|mate xs|nova flip/.test(n)) && !/flip|lite|fold fe/.test(n);
  t.gaming = /rog phone|redmagic|black shark|legion phone|legion y\d+$/.test(n);
  t.rugged = /^(Cat|Sonim|Kyocera)$/.test(b) || /armor|xcover|tab active|duraforce|torque|kingkong|doogee (v|s)|blackview b[lv]|oukitel wp|rugged/.test(n);
  t.luxury = b === 'Vertu' || /porsche|rs ultimate|rsr|samsung w2|special edition|ultimate|ultra|trifold|metavertu/.test(n) && /porsche|rs ultimate|rsr|samsung w|metavertu|special edition|ultimate/.test(n);
  t.keypad = /blackberry key|titan/.test(n) || (b === 'BlackBerry' && /key/.test(n));
  t.pro = /pro|ultra|max|plus|\+|fold|flip|premier|rs\b/.test(n);
  t.ultra = /ultra|pro max|rs ultimate|rsr|ultimate/.test(n);
  t.cheap = /\b(a0\d|a1\d|m0\d|m1\d|f0\d|f1\d|c\d\d|y0\d|y1\d|y2\d|go|pop|smart|spark go|hot \d+i|redmi a|redmi \d+a|poco c|nokia c|itel|primo|lava z|alcatel 1|j2|j4)\b/.test(n) || ['itel', 'Walton', 'Symphony', 'Jio', 'Micromax', 'Lava'].includes(b) && !/agni/.test(n);
  t.lenses = t.ultra ? 4 : t.cheap ? (y >= 2022 ? 1 : 1) : t.pro ? 3 : 2;
  // body colour
  t.body = t.luxury ? '#c8a24a' : t.rugged ? '#f0b323' : t.gaming ? '#15161a' : b === 'Apple' ? (/pro|air/.test(n) ? '#8d8c88' : '#2c2d31') : '#26282e';
  t.rim = t.luxury ? '#f3d98a' : t.rugged ? '#2b2b2b' : t.gaming ? '#ff3b5c' : b === 'Apple' ? '#cfcfcb' : '#4a4d57';
  // front
  const gen = /\((\d+)(?:st|nd|rd|th) gen\)/.exec(n), gn = gen ? +gen[1] : 0;
  t.homeBtn = b === 'Apple' && (m.kind === 'iphone' ? /iphone (se|[4-8]\b|[4-8][sc]\b|[67]s? plus|8 plus)/.test(n)
    : /^ipad \(/.test(n) ? gn > 0 && gn <= 9 : /ipad air (2|\(1st|\(3rd)|ipad air 2/.test(n) || /ipad mini( [2-4]|.*\(5th)/.test(n) || /pro 9\.7|pro 10\.5|pro 12\.9" \((1st|2nd) gen/.test(n));
  t.island = b === 'Apple' && m.kind === 'iphone' && (/iphone (1[5-9])\b|iphone air|iphone 14 pro/.test(n)) && !/16e/.test(n);
  t.notch = b === 'Apple' && m.kind === 'iphone' && !t.homeBtn && !t.island;
  t.waterdrop = b !== 'Apple' && m.kind === 'android' && y <= 2019 && !t.flip && !t.fold;
  t.oldBezel = b !== 'Apple' && y <= 2017;
  // back camera arrangement
  t.cam = b === 'Apple' ? 'apple' : b === 'Google' && y >= 2021 ? 'bar' : (b === 'Samsung' && !/fold|flip|w2/.test(n) && y >= 2019 && !t.cheap) || b === 'Sony' ? 'stack' : /Huawei|Honor/.test(b) && t.pro ? 'round' : b === 'Nothing' ? 'nothing' : 'island';
  return t;
}
function wallpaper(id, col) { return `<linearGradient id="w${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(col, '#ffffff', .25)}"/><stop offset=".55" stop-color="${col}"/><stop offset="1" stop-color="${mix(col, '#10122a', .65)}"/></linearGradient>`; }
function screenContent(x, y, w, h, id, t, small) {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) * .06}" fill="url(#w${id})"/>`;
  if (small) return s;
  const cx = x + w / 2;
  s += `<text x="${cx}" y="${y + h * .22}" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="${Math.max(8, w * .17)}" font-weight="300" fill="#fff" opacity=".92">9:41</text>`;
  const cols = 4, gap = w * .06, sz = (w - gap * (cols + 1)) / cols, top = y + h * .38;
  for (let r = 0; r < 3; r++) for (let c = 0; c < cols; c++) s += `<rect x="${x + gap + c * (sz + gap)}" y="${top + r * (sz + gap)}" width="${sz}" height="${sz}" rx="${sz * .26}" fill="#fff" opacity="${.16 + ((r * 3 + c) % 4) * .05}"/>`;
  s += `<rect x="${x + w * .12}" y="${y + h * .9}" width="${w * .76}" height="${Math.max(3, h * .045)}" rx="${h * .03}" fill="#fff" opacity=".18"/>`;
  return s;
}
// phone / tablet seen from the front, inside a box of bw x bh
function front(m, t, col, bw, bh, id, small) {
  const ar = m.w / m.h;
  let W, H;
  if (t.tri) { W = Math.min(bw, bh * 1.08); H = W / 1.08; }
  else { H = bh; W = H * (t.flip ? 0.46 : ar); if (W > bw) { W = bw; H = W / (t.flip ? .46 : ar); } }
  if (t.flip) { W = Math.min(bw * .78, bh * .46); H = W / .46; }
  const x0 = (bw - W) / 2, y0 = (bh - H) / 2, tab = m.kind === 'atab' || m.kind === 'ipad';
  const r = Math.min(W, H) * (tab ? .07 : t.fold || t.tri ? .08 : .15);
  const bez = tab ? Math.min(W, H) * .045 : t.oldBezel ? W * .07 : t.homeBtn ? W * .05 : W * .035;
  const topB = t.oldBezel || t.homeBtn ? (tab ? bez : H * .075) : bez, botB = t.oldBezel || t.homeBtn ? (tab ? bez : H * .09) : bez, sideB = bez;
  let s = '';
  s += `<rect x="${x0}" y="${y0}" width="${W}" height="${H}" rx="${r}" fill="${t.body}" stroke="${t.rim}" stroke-width="${small ? 1.2 : 2}"/>`;
  if (t.rugged) s += `<rect x="${x0 + 1}" y="${y0 + 1}" width="${W - 2}" height="${H - 2}" rx="${r}" fill="none" stroke="#111" stroke-width="${W * .05}" opacity=".55"/>`;
  const sx = x0 + sideB, sy = y0 + topB, sw = W - sideB * 2, sh = H - topB - botB;
  if (t.fold || t.duo) {
    const half = sw / 2;
    s += screenContent(sx, sy, half - .5, sh, id, t, small) + screenContent(sx + half + .5, sy, half - .5, sh, id, t, true);
    s += `<rect x="${sx + half - 1.5}" y="${sy - 1}" width="3" height="${sh + 2}" fill="#000" opacity=".5"/>`;
  } else if (t.tri) {
    const th = sw / 3;
    for (let i = 0; i < 3; i++) s += screenContent(sx + i * th + (i ? .5 : 0), sy, th - (i === 2 ? 0 : .5), sh, id, t, i > 0 || small);
    s += `<rect x="${sx + th - 1}" y="${sy}" width="2" height="${sh}" fill="#000" opacity=".5"/><rect x="${sx + 2 * th - 1}" y="${sy}" width="2" height="${sh}" fill="#000" opacity=".5"/>`;
  } else {
    s += screenContent(sx, sy, sw, sh, id, t, small);
    if (t.flip) s += `<rect x="${sx}" y="${sy + sh / 2 - 1}" width="${sw}" height="2" fill="#000" opacity=".35"/>`;
  }
  // front camera, notch, island, home button
  const cx = x0 + W / 2;
  if (t.island) s += `<rect x="${cx - W * .15}" y="${sy + H * .012}" width="${W * .3}" height="${H * .032}" rx="${H * .016}" fill="#000"/>`;
  else if (t.notch) s += `<path d="M${cx - W * .2} ${sy} h${W * .4} v${H * .02} q0 ${H * .03} ${-H * .03} ${H * .03} h${-W * .34} q${-H * .03} 0 ${-H * .03} ${-H * .03} z" fill="#000"/>`;
  else if (t.waterdrop) s += `<path d="M${cx - W * .07} ${sy} h${W * .14} q0 ${H * .035} ${-W * .07} ${H * .035} q${-W * .07} 0 ${-W * .07} ${-H * .035}z" fill="#000"/>`;
  else if (t.homeBtn || t.oldBezel) {
    s += `<rect x="${cx - W * .13}" y="${y0 + topB * .45}" width="${W * .26}" height="${Math.max(1.5, topB * .12)}" rx="2" fill="#000" opacity=".7"/>`;
    if (!tab || t.homeBtn) s += `<circle cx="${cx}" cy="${y0 + H - botB / 2}" r="${Math.min(botB, W) * .3}" fill="none" stroke="${t.rim}" stroke-width="1.4"/>`;
  } else if (!t.fold && !t.tri && !t.duo) s += `<circle cx="${cx}" cy="${sy + Math.max(5, H * .026)}" r="${Math.max(2, W * .022)}" fill="#000"/>`;
  else s += `<circle cx="${sx + sw * .78}" cy="${sy + 6}" r="${Math.max(2, W * .02)}" fill="#000"/>`;
  if (t.keypad) s += `<rect x="${sx}" y="${sy + sh * .72}" width="${sw}" height="${sh * .28}" fill="#0c0c0e"/>` + Array.from({ length: 12 }, (_, i) => `<rect x="${sx + sw * (.05 + (i % 6) * .155)}" y="${sy + sh * (.755 + Math.floor(i / 6) * .115)}" width="${sw * .13}" height="${sh * .09}" rx="2" fill="#2a2a30"/>`).join('');
  if (t.gaming) s += `<rect x="${x0 - 2}" y="${y0 + H * .2}" width="3" height="${H * .09}" rx="1.5" fill="${t.rim}"/><rect x="${x0 + W - 1}" y="${y0 + H * .2}" width="3" height="${H * .09}" rx="1.5" fill="${t.rim}"/>`;
  // side buttons
  if (!small && !tab) s += `<rect x="${x0 + W - 1}" y="${y0 + H * .3}" width="2.5" height="${H * .1}" rx="1" fill="${t.rim}"/>`;
  return s;
}
function back(m, t, col, bw, bh, id, small) {
  const ar = m.w / m.h, tab = m.kind === 'atab' || m.kind === 'ipad';
  let W, H;
  if (t.tri || t.fold || t.duo) { H = bh; W = H * (t.fold ? .46 : .5); } else if (t.flip) { W = Math.min(bw * .78, bh * .46); H = W / .46; } else { H = bh; W = H * ar; }
  if (W > bw) { W = bw; H = W * (t.fold || t.tri ? 2.2 : t.flip ? 1 / .46 : 1 / ar); }
  const x0 = (bw - W) / 2, y0 = (bh - H) / 2, r = Math.min(W, H) * (tab ? .07 : .15);
  const base = t.luxury ? t.body : mix(col, '#101225', .2);
  let s = `<rect x="${x0}" y="${y0}" width="${W}" height="${H}" rx="${r}" fill="url(#b${id})" stroke="${t.rim}" stroke-width="${small ? 1.2 : 2}"/>`;
  const lens = (cx, cy, rr) => `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#0b0b0e" stroke="#555" stroke-width="${Math.max(.8, rr * .14)}"/><circle cx="${cx - rr * .25}" cy="${cy - rr * .25}" r="${rr * .22}" fill="#fff" opacity=".35"/>`;
  const n = t.lenses, cs = Math.max(4, W * .1);
  if (t.cam === 'apple') {
    const a = W * (t.pro && n >= 3 ? .46 : n === 1 ? .22 : .34), ax = x0 + W * .06, ay = y0 + W * .06, rr = a * .2;
    if (/iphone air/.test(t.name)) s += `<rect x="${x0 + W * .06}" y="${y0 + W * .06}" width="${W * .88}" height="${a * .62}" rx="${a * .2}" fill="#1b1b1f" opacity=".9"/>` + lens(x0 + W * .22, y0 + W * .06 + a * .31, a * .2);
    else if (n === 1 || t.homeBtn) s += lens(x0 + W * .18, y0 + W * .12, W * .07) + `<circle cx="${x0 + W * .32}" cy="${y0 + W * .12}" r="${W * .025}" fill="#fff" opacity=".7"/>`;
    else { s += `<rect x="${ax}" y="${ay}" width="${a}" height="${a}" rx="${a * .26}" fill="#1b1b1f" opacity=".85"/>`; const pts = n >= 3 ? [[.3, .3], [.3, .7], [.7, .5]] : [[.3, .3], [.7, .7]]; for (const [px, py] of pts) s += lens(ax + a * px, ay + a * py, rr); }
    s += `<path d="M${x0 + W * .5 - 7} ${y0 + H * .52} a7 7 0 1 1 14 0 a7 7 0 1 1 -14 0 z" fill="#fff" opacity=".0"/><circle cx="${x0 + W / 2}" cy="${y0 + H * .52}" r="${W * .055}" fill="#fff" opacity=".35"/>`;
  } else if (t.cam === 'bar') {
    s += `<rect x="${x0}" y="${y0 + H * .12}" width="${W}" height="${H * .09}" fill="#15161a"/>`; for (let i = 0; i < Math.min(n, 3); i++) s += lens(x0 + W * (.28 + i * .22), y0 + H * .165, W * .07);
  } else if (t.cam === 'stack') {
    for (let i = 0; i < n; i++) s += lens(x0 + W * .2, y0 + H * (.08 + i * .075), cs * .62);
  } else if (t.cam === 'round') {
    const R = W * .26, cx = x0 + W * .5, cy = y0 + W * .5; s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#15161a" stroke="${t.rim}" stroke-width="1.5"/>`;
    const pts = n >= 3 ? [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]].slice(0, n === 3 ? 3 : 4) : [[-.4, 0], [.4, 0]]; for (const [px, py] of pts) s += lens(cx + R * px, cy + R * py, R * .26);
  } else if (t.cam === 'nothing') {
    s += `<rect x="${x0 + W * .1}" y="${y0 + H * .35}" width="${W * .8}" height="${H * .3}" rx="${W * .08}" fill="#fff" opacity=".08"/>` + lens(x0 + W * .22, y0 + H * .08, cs * .7) + lens(x0 + W * .22, y0 + H * .15, cs * .7);
  } else {
    const a = W * (n === 1 ? .28 : n >= 3 ? .5 : .4), ax = x0 + W * .08, ay = y0 + W * .08; s += `<rect x="${ax}" y="${ay}" width="${a}" height="${n === 1 ? a : a * (n >= 4 ? 1.1 : 1)}" rx="${a * .24}" fill="#15161a" opacity=".92"/>`;
    const pts = n >= 4 ? [[.3, .27], [.3, .6], [.7, .27], [.7, .6]] : n === 3 ? [[.3, .3], [.3, .7], [.7, .5]] : n === 2 ? [[.5, .3], [.5, .7]] : [[.5, .5]]; for (const [px, py] of pts) s += lens(ax + a * px, ay + a * py * (n >= 4 ? 1.1 : 1), a * .14);
  }
  if (!small) s += `<text x="${x0 + W / 2}" y="${y0 + H * .86}" text-anchor="middle" font-family="Segoe UI,Arial,sans-serif" font-size="${Math.max(7, W * .09)}" font-weight="600" fill="#fff" opacity=".55">${esc(m.brand === 'Apple' ? '' : m.brand.toUpperCase())}</text>`;
  if (m.brand === 'Apple') s += `<path d="M${x0 + W / 2 - W * .04} ${y0 + H * .6} q${W * .04} ${-W * .06} ${W * .08} 0 q${-W * .04} ${W * .06} ${-W * .08} 0z" fill="#fff" opacity=".4"/>`;
  return { s, base };
}
function monitor(m, col, id, mac) {
  const w = 150, h = 96;
  return `<rect x="10" y="12" width="${w - 20}" height="${h - 30}" rx="6" fill="#16171c" stroke="#555" stroke-width="2"/>` + screenContent(14, 16, w - 28, h - 38, id, {}, true)
    + (mac ? `<path d="M60 ${h - 18} h30 l4 12 h-38z" fill="#9a9a9e"/><rect x="50" y="${h - 8}" width="50" height="3" rx="1.5" fill="#bdbdc2"/>` : `<rect x="68" y="${h - 18}" width="14" height="9" fill="#777"/><rect x="52" y="${h - 9}" width="46" height="4" rx="2" fill="#999"/>`);
}
// px = height in px of one picture. side: front | back | both
function svg(m, col, o = {}) {
  const side = o.side || 'front', px = o.px || 120, small = !!o.small, id = ++uid, c = /^#[0-9a-f]{6}$/i.test(col) ? col : '#6f8cff';
  const kind = m.kind, desk = kind === 'windows' || kind === 'mac';
  const t = desk ? { rim: '#555', body: '#222', name: '' } : traits(m);
  const bh = 200, bw = desk ? 150 : (kind === 'atab' || kind === 'ipad' ? 170 : t.fold || t.tri || t.duo ? 170 : 110);
  const panels = side === 'both' && !desk ? ['front', 'back'] : [side === 'both' ? 'front' : side];
  const vw = bw * panels.length + (panels.length - 1) * 14, vh = desk ? 100 : bh;
  let body = '', defs = wallpaper(id, c);
  panels.forEach((p, i) => {
    let g;
    if (desk) g = monitor(m, c, id, kind === 'mac');
    else if (p === 'front') g = front(m, t, c, bw, bh, id, small);
    else { const r = back(m, t, c, bw, bh, id, small); g = r.s; defs += `<linearGradient id="b${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(r.base, '#ffffff', .22)}"/><stop offset="1" stop-color="${r.base}"/></linearGradient>`; }
    body += `<g transform="translate(${i * (bw + 14)},0)">${g}</g>`;
  });
  const wrap = document.createElement('div');
  wrap.className = 'devpv' + (small ? ' sm' : '');
  const w = Math.round(px * (vw + 6) / (vh + 6));
  wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 ${vw + 6} ${vh + 6}" width="${w}" height="${px}" role="img" aria-label="${esc(m.name)}"><defs>${defs}</defs><g>${body}</g></svg>`;
  return wrap;
}
window.TNPreview = { svg, traits };
})();
