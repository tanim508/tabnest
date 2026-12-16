'use strict';
// Builds user agent strings for many browsers on many systems. Versions are random, so the number of
// different results is practically unlimited. Use "browser:os" (for example "firefox:windows").
const { randomInt, createHash } = require('crypto');
const pick = a => a[randomInt(a.length)];
const between = (a, b) => a + randomInt(b - a + 1);

const MAX_USES = 3; // one user agent is handed out at most this many times
// Only a short fingerprint of each used one is stored, so the list is never thrown away and stays small.
const useKey = ua => createHash('sha1').update(String(ua)).digest('base64').slice(0, 16);

// Which systems each browser really exists for.
const SUPPORT = {
  chrome: ['windows', 'mac', 'linux', 'chromeos', 'android', 'iphone', 'ipad'],
  edge: ['windows', 'mac', 'linux', 'android', 'iphone', 'ipad'],
  firefox: ['windows', 'mac', 'linux', 'android', 'iphone', 'ipad'],
  safari: ['mac', 'iphone', 'ipad'],
  chromebeta: ['windows', 'mac', 'linux', 'android'],
  opera: ['windows', 'mac', 'linux', 'android'],
  brave: ['windows', 'mac', 'linux', 'android'],
  samsung: ['android'],
};
const BROWSERS = Object.keys(SUPPORT);
const SYSTEMS = ['windows', 'mac', 'linux', 'chromeos', 'android', 'iphone', 'ipad'];

// Newest versions known to the app (December 2026). "Update" moves a user agent to these.
const LATEST = { chrome: '159.0.8154.59', beta: '160.0.8195.28', base: '159.0.8154.59', firefox: 162, android: 16, safari: '27.2', ios: '27_2', edge: '159.0.4402.55', opera: '142.0.6098.32', operaAndroid: '90.0.4900.99',
  vivaldi: '8.3.4191.47', yandex: '26.8.0.2150', samsung: '29.0', uc: '17.9.9.1999' };
// Each Chrome version has its own build number. A version is only used together with its real build.
const BUILDS = { 150: 7871, 151: 7922, 152: 7977, 153: 8010, 154: 8037, 155: 8059, 156: 8078, 157: 8103, 158: 8127, 159: 8154 };
const EDGE = { 152: 4188, 155: 4283, 156: 4314, 158: 4370, 159: 4402 };
const chromeMajor = () => parseInt(LATEST.chrome, 10);
function setLatest(o) {
  if (o && /^\d+\.\d+\.\d+\.\d+$/.test(o.chrome || '') && parseInt(o.chrome, 10) >= chromeMajor()) {
    LATEST.chrome = o.chrome; BUILDS[parseInt(o.chrome, 10)] = +o.chrome.split('.')[2];
  }
  if (o && /^\d+\.\d+\.\d+\.\d+$/.test(o.beta || '') && parseInt(o.beta, 10) >= parseInt(LATEST.beta, 10) && parseInt(o.beta, 10) >= chromeMajor()) LATEST.beta = o.beta;
  if (o && Number.isInteger(o.firefox) && o.firefox >= LATEST.firefox) LATEST.firefox = o.firefox;
  if (o && /^\d+\.\d+\.\d+\.\d+$/.test(o.edge || '') && parseInt(o.edge, 10) >= parseInt(LATEST.edge, 10)) { LATEST.edge = o.edge; EDGE[parseInt(o.edge, 10)] = +o.edge.split('.')[2]; }
  // iOS and Safari move together: "27.2" -> ios 27_2, safari 27.2 (never backwards)
  if (o && /^\d+\.\d+$/.test(o.ios || '')) {
    const [a, b] = o.ios.split('.').map(Number), [ca, cb] = LATEST.ios.split('_').map(Number);
    if (a > ca || (a === ca && b >= cb)) { LATEST.ios = `${a}_${b}`; LATEST.safari = `${a}.${b}`; if (!IOS.includes(LATEST.ios)) IOS.push(LATEST.ios); if (!SAFARI.includes(LATEST.safari)) SAFARI.push(LATEST.safari); }
  }
  if (o && Number.isInteger(o.android) && o.android >= (LATEST.android || 0)) LATEST.android = o.android;
}
const WK = 'AppleWebKit/537.36 (KHTML, like Gecko)';
let SPREAD = 10; // how many of the newest Chrome versions may be picked (3 = only the freshest)
const setSpread = n => { SPREAD = Math.max(1, Math.min(10, n | 0 || 10)); };
const major = () => pick(Object.keys(BUILDS).map(Number).slice(-SPREAD));
const full = (m = major()) => `${m}.0.${BUILDS[m]}.${between(30, 199)}`;
const edgeMajor = () => +pick(Object.keys(EDGE));
const edgeVer = m => `${m}.0.${EDGE[m]}.${between(20, 199)}`;
const IOS = ['18_7', '26_0', '26_1', '26_2', '26_3', '26_4', '26_5', '27_0', '27_1', '27_2'];
const SAFARI = ['18.5', '18.6', '26.0', '26.0.1', '26.1', '26.2', '26.3', '26.4', '26.5', '27.0', '27.0.1', '27.1', '27.2'];
const ANDROID = [
  'Pixel 7', 'Pixel 7a', 'Pixel 8', 'Pixel 8 Pro', 'Pixel 8a', 'Pixel 9', 'Pixel 9 Pro',
  'SM-S918B', 'SM-S921B', 'SM-S928B', 'SM-S931B', 'SM-A155F', 'SM-A256E', 'SM-A356E', 'SM-A556E', 'SM-M346B', 'SM-F946B',
  '23129RAA4G', '2312DRA50G', '23090RA98G', '24040RN64Y', 'CPH2591', 'CPH2625', 'V2309', 'V2339', 'RMX3870', 'RMX3999', 'Infinix X6871', 'TECNO CK7n'
];
const SAMSUNG = ['SM-S918B', 'SM-S921B', 'SM-S928B', 'SM-S931B', 'SM-A155F', 'SM-A256E', 'SM-A356E', 'SM-A556E', 'SM-M346B', 'SM-F946B'];
const androidVer = () => between(13, 15);
const safariVer = () => pick(SAFARI);
const ffVer = () => between(LATEST.firefox - 19, LATEST.firefox);

const DESK = {
  windows: () => 'Windows NT 10.0; Win64; x64',
  mac: () => 'Macintosh; Intel Mac OS X 10_15_7',
  linux: () => pick(['X11; Linux x86_64', 'X11; Ubuntu; Linux x86_64']),
  chromeos: () => 'X11; CrOS x86_64 14541.0.0'
};

// Chrome, Edge, Opera, Vivaldi, Brave, Yandex on a computer
function chromiumDesktop(os, tail) {
  const m = os && tail === DESKTOP_TAIL.edge ? edgeMajor() : major();
  return `Mozilla/5.0 (${DESK[os]()}) ${WK} Chrome/${full(m)} Safari/537.36${tail ? tail(m) : ''}`;
}
const DESKTOP_TAIL = {
  chrome: null, brave: null,
  edge: m => ` Edg/${edgeVer(m)}`,
  opera: m => ` OPR/${m - 17}.0.${between(6030, 6098)}.${between(10, 99)}`,
  vivaldi: () => ` Vivaldi/8.${between(0, 3)}.${between(4000, 4199)}.${between(10, 99)}`,
  yandex: () => ` YaBrowser/${between(25, 26)}.${between(2, 12)}.0.${between(1000, 3999)} Yowser/2.5`
};
function firefoxDesktop(os) {
  const v = ffVer();
  const sys = os === 'windows' ? 'Windows NT 10.0; Win64; x64' : os === 'mac' ? 'Macintosh; Intel Mac OS X 10.15' : pick(['X11; Linux x86_64', 'X11; Ubuntu; Linux x86_64']);
  return `Mozilla/5.0 (${sys}; rv:${v}.0) Gecko/20100101 Firefox/${v}.0`;
}
const safariMac = () => `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${safariVer()} Safari/605.1.15`;

function androidUA(browser) {
  const m = browser === 'edge' ? edgeMajor() : major(), v = androidVer();
  if (browser === 'firefox') { const f = ffVer(); return `Mozilla/5.0 (Android ${v}; Mobile; rv:${f}.0) Gecko/${f}.0 Firefox/${f}.0`; }
  if (browser === 'samsung') return `Mozilla/5.0 (Linux; Android ${v}; SAMSUNG ${pick(SAMSUNG)}) ${WK} SamsungBrowser/${between(24, 28)}.0 Chrome/${m}.0.0.0 Mobile Safari/537.36`;
  if (browser === 'uc') return `Mozilla/5.0 (Linux; U; Android ${v}; en-US; ${pick(ANDROID)} Build/TP1A.220624.014) ${WK} Version/4.0 Chrome/${m}.0.0.0 UCBrowser/${between(15, 17)}.${between(0, 9)}.${between(0, 9)}.${between(1000, 1999)} Mobile Safari/537.36`;
  const head = `Mozilla/5.0 (Linux; Android ${v}; ${pick(ANDROID)}) ${WK} Chrome/${full(m)} Mobile Safari/537.36`;
  if (browser === 'edge') return `${head.replace(' Mobile Safari/537.36', '')} Mobile Safari/537.36 EdgA/${edgeVer(m)}`;
  if (browser === 'opera') return `${head} OPR/${between(80, 90)}.${between(0, 9)}.${between(4000, 5000)}.${between(10, 99)}`;
  if (browser === 'yandex') return `${head.replace(' Mobile Safari/537.36', '')} YaBrowser/${between(25, 26)}.${between(2, 12)}.0.${between(100, 999)}.00 SA/3 Mobile Safari/537.36`;
  if (browser === 'duckduckgo') return `${head} DuckDuckGo/5`;
  return head; // chrome, brave
}
function iosUA(browser, kind) {
  // Since iOS 26 Safari always reports iOS 18_7; only the Version number moves. Other iPhone browsers report the real iOS.
  const webkit = browser === 'safari' || browser === 'duckduckgo';
  const os = webkit ? '18_7' : pick(IOS), ver = webkit ? safariVer() : os.replace('_', '.');
  const head = kind === 'ipad' ? `iPad; CPU OS ${os}` : `iPhone; CPU iPhone OS ${os}`;
  let tail;
  if (browser === 'chrome') tail = `CriOS/${full()} Mobile/15E148 Safari/604.1`;
  else if (browser === 'edge') tail = `EdgiOS/${edgeVer(edgeMajor())} Version/${ver} Mobile/15E148 Safari/605.1.15`;
  else if (browser === 'firefox') tail = `FxiOS/${ffVer()}.${between(0, 3)} Mobile/15E148 Safari/605.1.15`;
  else if (browser === 'duckduckgo') tail = `Version/${ver} Mobile/15E148 Safari/604.1 Ddg/${ver}`;
  else tail = `Version/${ver} Mobile/15E148 Safari/604.1`;
  return `Mozilla/5.0 (${head} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${tail}`;
}

function build(browser, os) {
  if (!Object.hasOwn(SUPPORT, browser) || !SUPPORT[browser].includes(os)) return '';
  if (browser === 'chromebeta') { const [m, , b] = LATEST.beta.split('.'); return build('chrome', os).replace(/Chrome\/[\d.]+/, `Chrome/${m}.0.${b}.${between(20, 60)}`); }
  if (os === 'android') return androidUA(browser);
  if (os === 'iphone' || os === 'ipad') return iosUA(browser, os);
  if (browser === 'firefox') return firefoxDesktop(os);
  if (browser === 'safari') return safariMac();
  return chromiumDesktop(os, DESKTOP_TAIL[browser]);
}
// A system alone (old style) picks a common browser for it.
const COMMON = { windows: ['chrome', 'chrome', 'chrome', 'edge', 'firefox', 'opera'], mac: ['chrome', 'chrome', 'safari', 'safari', 'firefox', 'edge'],
  linux: ['chrome', 'chrome', 'firefox', 'edge'], chromeos: ['chrome'], android: ['chrome', 'chrome', 'chrome', 'samsung', 'firefox', 'edge'],
  iphone: ['safari', 'safari', 'chrome', 'edge', 'firefox'], ipad: ['safari', 'safari', 'chrome'] };

// spec: "browser:os" or just a system. uses: { userAgent: times already handed out }.
// Never returns one that reached the limit or equals `current`.
function generate(spec, uses, current) {
  let [a, b] = String(spec || '').toLowerCase().split(':');
  if (!b) { if (!Object.hasOwn(COMMON, a)) return ''; b = a; a = ''; }
  for (let i = 0; i < 500; i++) {
    const ua = build(a || pick(COMMON[b]), b);
    if (!ua) return '';
    if (ua !== current && (uses[useKey(ua)] || 0) < MAX_USES) return ua;
  }
  return '';
}
// Moves the browser version inside a user agent to the newest one and leaves everything else (device, system) alone.
function latestUA(ua, opts) {
  let out = String(ua || '');
  const L = opts && opts.beta ? { ...LATEST, chrome: LATEST.beta } : LATEST, ff = L.firefox, android = /Android/.test(out);
  // Edge and Opera follow their own release, so their Chrome number stays the one that release is built on.
  const own = /Edg(A|iOS)?\/|OPR\//.test(out) && !android, chrome = own ? L.base : L.chrome, cm = parseInt(chrome, 10);
  const webkit = /iPhone|iPad/.test(out) && !/CriOS|FxiOS|EdgiOS/.test(out);
  const r = (re, fn) => { out = out.replace(re, fn); };
  r(/Chrome\/\d+\.0\.0\.0/, `Chrome/${cm}.0.0.0`);                       // short form kept short
  if (!(parseInt((/Chrome\/(\d+)/.exec(out) || [])[1], 10) > cm)) r(/(Chrome|CriOS)\/\d+\.(?!0\.0\.0)[\d.]+/, (_, n) => `${n}/${chrome}`);
  r(/(Edg|EdgA|EdgiOS)\/[\d.]+/, (_, n) => `${n}/${L.edge}`);
  r(/OPR\/[\d.]+/, `OPR/${android ? L.operaAndroid : L.opera}`);
  r(/Vivaldi\/[\d.]+/, `Vivaldi/${L.vivaldi}`);
  r(/YaBrowser\/[\d.]+/, `YaBrowser/${L.yandex}`);
  r(/SamsungBrowser\/[\d.]+/, `SamsungBrowser/${L.samsung}`);
  r(/UCBrowser\/[\d.]+/, `UCBrowser/${L.uc}`);
  r(/rv:\d+\.0/, `rv:${ff}.0`); r(/Firefox\/\d+\.0/, `Firefox/${ff}.0`); r(/Gecko\/\d+\.0/, `Gecko/${ff}.0`); r(/FxiOS\/[\d.]+/, `FxiOS/${ff}.0`);
  r(/(iPhone OS|CPU OS) \d+_\d+/, (_, n) => `${n} ${webkit ? '18_7' : L.ios}`);
  r(/Version\/[\d.]+ Mobile/, `Version/${L.safari} Mobile`);
  r(/Ddg\/[\d.]+/, `Ddg/${L.safari}`);
  r(/Version\/[\d.]+ Safari/, `Version/${L.safari} Safari`);
  return { ua: out, changed: out !== String(ua || '') };
}
// The same user agent on the other Chrome channel (stable <-> beta): only the Chrome number changes.
function asChannel(ua, beta) {
  const v = beta ? LATEST.beta : LATEST.chrome, m = parseInt(v, 10);
  return String(ua || '').replace(/(Chrome|CriOS)\/\d+\.0\.0\.0/, (_, n) => `${n}/${m}.0.0.0`).replace(/(Chrome|CriOS)\/\d+\.(?!0\.0\.0)[\d.]+/, (_, n) => `${n}/${v}`);
}
module.exports = { setSpread, asChannel, latestUA, setLatest, LATEST, generate, build, MAX_USES, useKey, SUPPORT, BROWSERS, SYSTEMS, DEVICE_TYPES: SYSTEMS };
