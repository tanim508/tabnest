'use strict';
// Reads a one-line proxy, and relays SOCKS5 proxies that need a password
// (the browser engine cannot send a SOCKS password by itself).
const net = require('net');
const http = require('http');
const { randomBytes } = require('crypto');

const TYPES = ['http', 'https', 'socks4', 'socks5'];
const ALIAS = { http: 'http', https: 'https', socks: 'socks5', socks5: 'socks5', socks5h: 'socks5', socks4: 'socks4', socks4a: 'socks4' };
const isPort = p => /^\d{1,5}$/.test(p) && +p > 0 && +p < 65536;
const isHost = h => /^(\[[0-9a-fA-F:]+\]|[A-Za-z0-9._-]{1,100})$/.test(h || '');

// Accepts: scheme://user:pass@host:port, user:pass@host:port, host:port:user:pass, user:pass:host:port, host:port,
// the same with spaces or |, and a leading word such as "socks5 ".
function parse(line) {
  let s = String(line || '').trim().slice(0, 500), type = '';
  const m = /^(https?|socks4a?|socks5h?|socks)(?::\/\/|\s*[|,]\s*|\s+)/i.exec(s);
  if (m) { type = ALIAS[m[1].toLowerCase()]; s = s.slice(m[0].length).trim(); }
  s = s.replace(/\/+$/, '');
  let user = '', pass = '', host, port;
  const hp = x => /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(x);
  const at = s.lastIndexOf('@');
  if (at >= 0) {
    let a = s.slice(0, at), b = s.slice(at + 1);
    if (!hp(b) && hp(a)) [a, b] = [b, a]; // host:port@user:pass
    const h = hp(b); if (!h) return null;
    [, host, port] = h;
    const i = a.indexOf(':'); user = i < 0 ? a : a.slice(0, i); pass = i < 0 ? '' : a.slice(i + 1);
  } else {
    const p = /[\s|]/.test(s) ? s.split(/[\s|]+/) : s.startsWith('[') ? (hp(s) || []).slice(1) : s.split(':');
    if (p.length === 1 && hp(p[0])) return parse((type ? type + '://' : '') + p[0]);
    if (p.length === 2 && hp(p[0])) { const h = hp(p[0]); [host, port] = [h[1], h[2]]; [user, pass = ''] = p[1].split(':'); }
    else if (p.length === 2) [host, port] = p;
    else if (p.length >= 3 && isPort(p[1])) { [host, port, user] = p; pass = p.slice(3).join(':'); }
    else if (p.length === 4 && isPort(p[3])) [user, pass, host, port] = p;
    else return null;
  }
  return isHost(host) && isPort(port) ? { type, host, port: +port, user, pass } : null;
}

/* ---------- local relay ---------- */
function reader(sock) {
  let buf = Buffer.alloc(0), want = null;
  const feed = () => { if (want && buf.length >= want.n) { const out = buf.subarray(0, want.n); buf = buf.subarray(want.n); const { ok } = want; want = null; ok(out); } };
  const onData = d => { buf = Buffer.concat([buf, d]); feed(); };
  let fail = () => {};
  const onEnd = () => fail(new Error('closed'));
  sock.on('data', onData); sock.on('error', onEnd); sock.on('close', onEnd);
  return {
    read: n => new Promise((ok, no) => { fail = no; want = { n, ok }; feed(); }),
    done() { sock.off('data', onData); sock.off('close', onEnd); if (buf.length) sock.unshift(buf); }
  };
}
async function socks5(up, host, port) {
  const sock = net.connect(up.port, up.host.replace(/^\[|\]$/g, ''));
  sock.on('error', () => {});
  sock.setTimeout(20000, () => sock.destroy());
  const r = reader(sock);
  try {
    sock.write(Buffer.from([5, 1, 2]));
    if ((await r.read(2))[1] !== 2) throw new Error('method');
    const u = Buffer.from(up.user), p = Buffer.from(up.pass);
    sock.write(Buffer.concat([Buffer.from([1, u.length]), u, Buffer.from([p.length]), p]));
    if ((await r.read(2))[1] !== 0) throw new Error('wrong user or password');
    const h = Buffer.from(host.replace(/^\[|\]$/g, ''));
    sock.write(Buffer.concat([Buffer.from([5, 1, 0, 3, h.length]), h, Buffer.from([port >> 8, port & 255])]));
    const head = await r.read(4);
    if (head[1] !== 0) throw new Error('refused');
    await r.read(head[3] === 1 ? 6 : head[3] === 4 ? 18 : (await r.read(1))[0] + 2);
  } catch (e) { sock.destroy(); throw e; }
  r.done(); sock.setTimeout(0);
  return sock;
}
const relays = new Map();
// Returns { server, user, pass } of a password protected relay on this computer only.
function relay(up) {
  const key = JSON.stringify([up.host, up.port, up.user, up.pass]);
  if (relays.has(key)) return relays.get(key);
  const user = 'tn', pass = randomBytes(18).toString('hex');
  const token = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
  const srv = http.createServer((req, res) => {
    if (req.headers['proxy-authorization'] !== token) { res.writeHead(407, { 'Proxy-Authenticate': 'Basic realm="Tabnest"' }); return res.end(); }
    let u; try { u = new URL(req.url); } catch { res.writeHead(400); return res.end(); }
    socks5(up, u.hostname, +u.port || 80).then(sock => {
      const headers = { ...req.headers }; delete headers['proxy-authorization']; delete headers['proxy-connection'];
      const out = http.request({ createConnection: () => sock, method: req.method, path: u.pathname + u.search, headers }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
      out.on('error', () => res.destroy());
      req.pipe(out);
    }).catch(() => { res.writeHead(502); res.end(); });
  });
  srv.on('connect', (req, client, head) => {
    client.on('error', () => {});
    if (req.headers['proxy-authorization'] !== token) return client.end('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="Tabnest"\r\nContent-Length: 0\r\n\r\n');
    const i = req.url.lastIndexOf(':');
    socks5(up, req.url.slice(0, i), +req.url.slice(i + 1)).then(sock => {
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) sock.write(head);
      sock.pipe(client).pipe(sock);
      sock.on('close', () => client.destroy()); client.on('close', () => sock.destroy());
    }).catch(() => client.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'));
  });
  const ready = new Promise((ok, no) => { srv.on('error', no); srv.listen(0, '127.0.0.1', () => ok({ server: `http://127.0.0.1:${srv.address().port}`, user, pass })); });
  relays.set(key, ready);
  return ready;
}
module.exports = { TYPES, parse, relay };
