'use strict';
const { app, BrowserWindow, WebContentsView, ipcMain, session, Menu, dialog, shell, Notification, safeStorage, powerSaveBlocker, clipboard, net, screen, nativeTheme, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL, fileURLToPath } = require('url');
const uagen = require('./uagen');
const ualib = require('./ualib');
const devcat = require('./devices');
const capps = require('./cloudapps');
const storeupdates = require('./storeupdates');
const realapps = require('./realapps');
let real = null;
const REAL = ['android', 'atab', 'windows']; // device types that get real apps
const isReal = p => !!(p.cloud && REAL.includes(p.cloud.preset));
const realUrl = () => pathToFileURL(path.join(UI_DIR, 'cloudreal.html')).href;
let appVersions = null; // hourly App Store version check for Tab Nest Store
const mac = require('./mac');
const sec = require('./security');
const proxy = require('./proxy');
const pagectl = require('./pagectl');
const os = require('os');
// The version always comes from package.json and is written with dots (1.5.0), whatever the app was started with.
const VERSION = (() => { try { const v = String(require('./package.json').version || '').trim().replace(/[:_]/g, '.'); if (/^\d+\.\d+\.\d+/.test(v)) return v; } catch {} return app.getVersion(); })();

nativeTheme.themeSource = 'dark';

/* ---------- crash recovery (GPU acceleration stays on) ---------- */
const logCrash = err => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'crash.log'), `[${new Date().toISOString()}] ${err && err.stack || err}\n`); } catch {} };
// GPU stays ON by default. Only if the window never paints (blank screen on some PCs) the app
// restarts itself once with GPU acceleration off and remembers that for next time.
// Extra protection for every window and page: no dev tools in the installed app, no insecure content, no pages showing endless dialogs.
const SAFE = { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, nodeIntegrationInWorker: false,
  nodeIntegrationInSubFrames: false, enableWebSQL: false, navigateOnDragDrop: false, safeDialogs: true, safeDialogsMessage: 'Stop this page from showing more messages', devTools: !app.isPackaged };
const GPU_FLAG = path.join(app.getPath('userData'), 'no-gpu');
// Level 0 = normal. 1 = no GPU acceleration. 2 = also no separate GPU process (for very old PCs/drivers).
let wantGPU = true, gpuLevel = 0;
const PREFS_FILE = path.join(app.getPath('userData'), 'tabnest-prefs.json');
try { wantGPU = JSON.parse(fs.readFileSync(PREFS_FILE, 'utf8')).gpu !== false; }
catch { try { const d = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'tabnest-data.json'), 'utf8')); wantGPU = !(d.settings && d.settings.gpu === false); } catch {} }
try { gpuLevel = parseInt(fs.readFileSync(GPU_FLAG, 'utf8'), 10) || 0; } catch {}
if (!wantGPU && gpuLevel < 1) gpuLevel = 1;
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Chromium features that send data out or identify the browser are switched off
app.commandLine.appendSwitch('disable-features', 'InterestFeedContentSuggestions,PrivacySandboxSettings4,AttributionReportingCrossAppWeb,FedCm,BackForwardCache');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('no-pings');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('disable-breakpad');
app.commandLine.appendSwitch('metrics-recording-only');
app.enableSandbox(); // every page and window runs in the Chromium sandbox
if (gpuLevel >= 1) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
  app.commandLine.appendSwitch('disable-gpu-compositing');
}
if (gpuLevel >= 2) { app.commandLine.appendSwitch('in-process-gpu'); app.commandLine.appendSwitch('disable-gpu-sandbox'); }
let uiReadyTimer = null, uiLoaded = false;
function watchFirstPaint() {
  clearTimeout(uiReadyTimer);
  uiReadyTimer = setTimeout(() => {
    logCrash(`window did not paint within 15s (loaded ${uiLoaded}, gpuLevel ${gpuLevel})`);
    if (!uiLoaded) loadUI(); // the page itself is missing: graphics settings are not the cause
    else if (gpuLevel < 2) {
      try { fs.mkdirSync(path.dirname(GPU_FLAG), { recursive: true }); fs.writeFileSync(GPU_FLAG, String(gpuLevel + 1)); } catch {}
      app.relaunch(); app.exit(0);
    } else if (win && !win.isDestroyed()) win.webContents.reload();
  }, 15000);
}
process.on('uncaughtException', logCrash);
process.on('unhandledRejection', logCrash);
// Chromium restarts a crashed GPU process by itself; reload everything so no view stays black.
app.on('child-process-gone', (_e, d) => {
  logCrash(`child-process-gone: ${d.type} ${d.reason}`);
  if (d.type === 'GPU' && d.reason !== 'clean-exit') setTimeout(reloadAll, 1000);
});
function reloadAll() {
  try { if (win && !win.isDestroyed()) win.webContents.reload(); } catch {}
  for (const t of tabs.values()) { try { t.view.webContents.reload(); } catch {} }
  for (const t of liveTiles()) { try { t.view.webContents.reload(); } catch {} }
}

// Play videos further down the list have no page yet, so they have no view.
const liveTiles = () => [...play.tiles.values()].filter(t => t.view);

/* ---------- constants ---------- */
const TOP_H = 130;         // tab strip (44) + toolbar (52) + info strip (34) in the main window
const APP_BAR = 52;        // bar above an app that is open inside the main window
const TAB_BAR = 44;        // slim toolbar of a separate tab window
const PLAY_MAX = 50;      // default for videos loaded at the same time (up to 500 can be chosen in the control panel)
const LIST_MAX = 500;     // links that can sit in the Play list
const GH = { owner: 'tanim508', repo: 'tabnest' };
const RELEASES_URL = `https://github.com/${GH.owner}/${GH.repo}/releases/latest`;
// The app pages sit next to main.js (flat layout); a renderer/ sub-folder is also accepted.
const UI_DIR = fs.existsSync(path.join(__dirname, 'index.html')) ? __dirname : path.join(__dirname, 'renderer');
const NEWTAB = path.join(UI_DIR, 'newtab.html');
const CHROME_V = process.versions.chrome.split('.')[0];
const DEVICES = {
  desktop: null,
  android: { ua: `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_V}.0.0.0 Mobile Safari/537.36`, w: 412, h: 915, dpr: 2.6 },
  iphone: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1', w: 390, h: 844, dpr: 3 },
  atab: { ua: `Mozilla/5.0 (Linux; Android 14; SM-X716B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_V}.0.0.0 Safari/537.36`, w: 800, h: 1280, dpr: 2 },
  ipad: { ua: 'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1', w: 820, h: 1180, dpr: 2 }
};
// Cloud devices: a named virtual device with its own identity, logins and connection. preset -> user agent kind, window kind, screen
// A new Tabnest starts with one ready-made device of every kind. They can be edited, deleted, and any number more can be added.
const CLOUD_DEFAULTS = [['Android Phone', 'android', 'px9', '#22d3ee'], ['Android Tab', 'atab', 'tabs9', '#a56bff'],
  ['Windows PC', 'windows', 'win1080', '#6f8cff'], ['Windows Laptop', 'windows', 'win768', '#38bdf8']];
const CLOUD_PRESETS = {
  android: { ua: 'chrome:android', device: 'android', label: 'Android phone' },
  atab: { ua: 'chrome:android', device: 'atab', label: 'Android tablet' },
  windows: { ua: 'chrome:windows', device: undefined, label: 'Windows PC' }
};
const PLATFORMS = {
  other: null, facebook: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/',
  youtube: 'https://www.youtube.com/', x: 'https://x.com/', linkedin: 'https://www.linkedin.com/', google: 'https://mail.google.com/'
};
// "App" mode: the platform opens like its phone app (phone-sized window, mobile layout, no address bar).
const PLATFORM_APPS = {
  facebook: { name: 'Facebook', url: 'https://m.facebook.com/' },
  instagram: { name: 'Instagram', url: 'https://www.instagram.com/' },
  tiktok: { name: 'TikTok', url: 'https://www.tiktok.com/' },
  youtube: { name: 'YouTube', url: 'https://m.youtube.com/' },
  x: { name: 'X', url: 'https://x.com/' },
  linkedin: { name: 'LinkedIn', url: 'https://www.linkedin.com/' },
  reddit: { name: 'Reddit', url: 'https://www.reddit.com/' },
  pinterest: { name: 'Pinterest', url: 'https://www.pinterest.com/' }
};
// Search engines (the address bar, the Web page and new tabs all use the chosen one).
const ENGINES = {
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=', suggest: 'https://duckduckgo.com/ac/?type=list&q=' },
  google: { name: 'Google', url: 'https://www.google.com/search?q=', suggest: 'https://suggestqueries.google.com/complete/search?client=firefox&q=' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=', suggest: 'https://api.bing.com/osjson.aspx?query=' },
  brave: { name: 'Brave', url: 'https://search.brave.com/search?q=', suggest: 'https://search.brave.com/api/suggest?q=' },
  yahoo: { name: 'Yahoo', url: 'https://search.yahoo.com/search?p=', suggest: '' },
  youtube: { name: 'YouTube', url: 'https://www.youtube.com/results?search_query=', suggest: 'https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=' }
};
// Type "g cats", "yt song", "bing news", "ddg x", "brave x" or "yahoo x" in any address bar to search that engine once.
const BANGS = { g: 'google', google: 'google', yt: 'youtube', bing: 'bing', ddg: 'duckduckgo', brave: 'brave', yahoo: 'yahoo' };
const engineKey = () => (store.settings && Object.hasOwn(ENGINES, store.settings.engine)) ? store.settings.engine : 'duckduckgo';
const searchPrefix = () => ENGINES[engineKey()].url;
const isSearchUrl = u => Object.values(ENGINES).some(e => u.startsWith(e.url));
const newtabUrl = () => pathToFileURL(NEWTAB).href + '?e=' + engineKey();
const DEFAULT_UA = app.userAgentFallback.replace(/\s(?:Electron|tabnest)\/[\d.]+/gi, '');
app.userAgentFallback = DEFAULT_UA; // nothing the app does ever shows the word Electron
const cleanUA = u => String(u || '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
const profileUA = pid => { const p = store.profiles.find(p => p.id === pid); return (p && p.ua) || DEFAULT_UA; };
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const isMobileUA = ua => /Mobi|Android|iPhone|iPad/i.test(ua || '');

let win = null, shownTab = null, overlayOpen = false, splashHold = true, htmlFullscreen = false, mode = 'browse', sidebarW = 244;
let locked = false, activeAppTabId = null;
let quitting = false, saveTimer = null, activeProfileId = null, extCount = 0;
let store = { profiles: [], settings: { clearOnExit: false, gpu: true, openMode: 'web', engine: 'duckduckgo', appDevice: 'auto', httpsOnly: true, blockTrackers: true, secureDns: true, autoLock: 0, playLoad: 50 }, history: {}, extensions: [], uaUses: {},
  apps: [], bookmarks: [], trash: [], emails: [], followed: {}, vpn: { servers: [], active: '' }, lock: null };
const tabs = new Map();                 // every browser tab (the in-app one of a profile + its separate windows)
const activeTabByProfile = {};          // profile id -> id of its in-app tab
const configured = new Set();
const play = { profileId: null, mobile: false, tiles: new Map(), focusId: null };

/* ---------- storage ---------- */
const storeFile = () => path.join(app.getPath('userData'), 'tabnest-data.json');
// The link that opens by itself in every new tab of an account ("" = the normal new tab page)
function cleanStart(v) {
  const out = [];
  for (let s of String(v || '').split(/[\n\r]+/)) {
    s = s.trim().slice(0, 500);
    if (!s) continue;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
    if (isWeb(s) && !out.includes(s)) out.push(s);
    if (out.length >= 5) break; // 5 links at most, the rest is opened by hand
  }
  return out.join('\n');
}
// One link = one tab, two links = two tabs ... up to five. No link = the normal new tab page.
function openStartTabs(pid, opts = {}) {
  const pr = store.profiles.find(p => p.id === pid), links = pr && pr.startUrl ? pr.startUrl.split('\n').filter(Boolean) : [];
  if (!links.length) return openTab(pid, null, opts);
  for (const l of links) openTab(pid, l, { ...opts, external: true });
}
// High configuration of a cloud device: screen size, pixel ratio, CPU cores, memory and its own app links.
const clampN = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
function cleanCloudApps(v) {
  const out = [];
  for (const line of (Array.isArray(v) ? v.map(x => `${x.name}|${x.url}`) : String(v || '').split('\n'))) {
    const [n, ...r] = line.split('|'), u = r.join('|').trim();
    if (n && u && /^https?:\/\//i.test(u) && !out.some(x => x.url === u.slice(0, 300))) out.push({ name: n.trim().slice(0, 30), url: u.slice(0, 300) });
    if (out.length >= 300) break;
  }
  return out;
}
const CLOUD_BROWSERS = ['chrome', 'chromebeta', 'edge', 'firefox', 'safari', 'samsung', 'opera', 'brave'];
const MAC_HEX = /^[0-9A-F]{12}$/;
const cleanMac = v => { const m = String(v || '').replace(/[^0-9a-f]/gi, '').toUpperCase(); return MAC_HEX.test(m) ? m : ''; };
function cleanCloudHw(c) {
  const o = { catalogId: devcat.byId(c.catalogId) ? c.catalogId : '', apps: cleanCloudApps(c.apps) };
  if (c.w && c.h) { o.w = Math.round(clampN(c.w, 280, 4000, 412)); o.h = Math.round(clampN(c.h, 400, 4000, 915)); o.dpr = clampN(c.dpr, 1, 5, 2.6); }
  if (c.cores) o.cores = Math.round(clampN(c.cores, 2, 64, 8));
  if (c.mem) o.mem = [0.5, 1, 2, 4, 8].includes(Number(c.mem)) ? Number(c.mem) : 4; // what navigator.deviceMemory may say
  if (c.ram) o.ram = Math.round(clampN(c.ram, 1, 512, 4));
  if (c.st) o.st = Math.round(clampN(c.st, 4, 16384, 64));
  o.browser = CLOUD_BROWSERS.includes(c.browser) ? c.browser : '';
  const w = cleanMac(c.mac && c.mac.wifi), b = cleanMac(c.mac && c.mac.bt);
  if (w || b) o.mac = { wifi: w, bt: b };
  o.adapter = /^\{[0-9A-Fa-f-]{36}\}$/.test(c.adapter || '') ? c.adapter : '';
  o.macApply = c.macApply === true && !!o.adapter && !!w;
  o.touch = c.touch !== false;
  if (Array.isArray(c.installed)) o.installed = [...new Set(c.installed.filter(k => typeof k === 'string' && /^[\w-]{1,60}$/.test(k)))].slice(0, 700);
  return o;
}
// 2.5.0: Apple cloud devices become Android / Windows ones; name and logins are kept.
const APPLE_MOVE = { iphone: ['android', 'px9'], ipad: ['atab', 'tabs9'], mac: ['windows', 'win768'] };
function moveApple(p) {
  if (p.kind !== 'cloud' || !p.cloud || !Object.hasOwn(APPLE_MOVE, p.cloud.preset)) return p;
  const [preset, id] = APPLE_MOVE[p.cloud.preset], c = devcat.byId(id);
  return { ...p, ua: DEVICES[preset] ? DEVICES[preset].ua : '', cloud: { ...p.cloud, preset, catalogId: id, model: c ? c.name : '', w: c && c.w, h: c && c.h, dpr: c && c.dpr, browser: 'chrome', touch: preset !== 'windows' } };
}
function sanitizeProfile(p) {
  if (!p || typeof p !== 'object' || typeof p.id !== 'string') return null;
  p = moveApple(p);
  const proxy = p.proxy && typeof p.proxy.server === 'string' && p.proxy.server
    ? { server: p.proxy.server.slice(0, 120), user: String(p.proxy.user || '').slice(0, 100), pass: String(p.proxy.pass || '') } : null;
  return {
    id: p.id, name: String(p.name || 'Account').slice(0, 24), color: COLOR_RE.test(p.color) ? p.color : '#7c8cff',
    type: Object.hasOwn(PLATFORMS, p.type) ? p.type : 'other', ua: cleanUA(p.ua), lang: cleanLang(p.lang), notes: String(p.notes || '').slice(0, 200), vpnId: String(p.vpnId || '').slice(0, 60), proxy,
    bypass: cleanBypass(p.bypass), antiFp: p.antiFp !== false, strictRtc: p.strictRtc === true, wipeOnExit: p.wipeOnExit === true,
    startUrl: cleanStart(p.startUrl),
    kind: ['linked', 'email', 'play', 'cloud'].includes(p.kind) ? p.kind : '', // linked / email = saved logins of the whole app, play = only for Play Video, cloud = a Cloud device
    cloud: p.kind === 'cloud' && p.cloud && Object.hasOwn(CLOUD_PRESETS, p.cloud.preset) ? { preset: p.cloud.preset, model: String(p.cloud.model || '').slice(0, 40), created: Number(p.cloud.created) || Date.now(), ...cleanCloudHw(p.cloud) } : null
  };
}
const ENC_MAGIC = 'TNENC1:';
// The data file is encrypted with the operating system (Windows DPAPI), so other programs and other Windows users cannot read it.
function readStoreText() {
  const raw = fs.readFileSync(storeFile(), 'utf8');
  return raw.startsWith(ENC_MAGIC) ? safeStorage.decryptString(Buffer.from(raw.slice(ENC_MAGIC.length), 'base64')) : raw;
}
function loadStore() {
  try {
    let text;
    try { text = readStoreText(); }
    catch (err) {
      if (err && err.code === 'ENOENT') return;
      logCrash('data file unreadable: ' + err);
      try { fs.copyFileSync(storeFile(), storeFile() + '.unreadable'); } catch {} // never lose the old file
      return;
    }
    const d = JSON.parse(text);
    store.profiles = Array.isArray(d.profiles) ? d.profiles.map(sanitizeProfile).filter(Boolean) : [];
    store.settings.clearOnExit = !!(d.settings && d.settings.clearOnExit);
    store.settings.gpu = !(d.settings && d.settings.gpu === false);
    store.settings.openMode = d.settings && d.settings.openMode === 'app' ? 'app' : 'web';
    store.settings.engine = d.settings && Object.hasOwn(ENGINES, d.settings.engine) ? d.settings.engine : 'duckduckgo';
    store.settings.appDevice = d.settings && ['android', 'iphone', 'desktop'].includes(d.settings.appDevice) ? d.settings.appDevice : 'auto';
    store.settings.httpsOnly = !(d.settings && d.settings.httpsOnly === false);
    store.settings.blockTrackers = !(d.settings && d.settings.blockTrackers === false);
    store.settings.secureDns = !(d.settings && d.settings.secureDns === false);
    // 2.0.0: every protection is switched on automatically once, the user can still turn each one off
    if (!d.settings || d.settings.secVer !== 3) { store.settings.httpsOnly = store.settings.blockTrackers = store.settings.secureDns = true; }
    for (const k of ['webrtcProtect', 'strictReferrer', 'riskyWarn']) store.settings[k] = !(d.settings && d.settings.secVer === 3 && d.settings[k] === false);
    store.settings.secVer = 3;
    store.settings.playLoad = Math.max(1, Math.min(500, Math.round(Number(d.settings && d.settings.playLoad)) || 50));
    store.emails = Array.isArray(d.emails) ? d.emails.filter(e => e && e.id && /@/.test(String(e.email))).map(e => ({ id: String(e.id).slice(0, 60), email: String(e.email).slice(0, 120), pass: String(e.pass || '').slice(0, 2000), profileId: String(e.profileId || '').slice(0, 60) })) : [];
    for (const e of store.emails) { const ep = store.profiles.find(p => p.id === e.profileId); if (ep && !ep.kind) ep.kind = 'email'; }
    store.followed = {};
    for (const [k, v] of Object.entries(d.followed && typeof d.followed === 'object' ? d.followed : {})) if (Array.isArray(v)) store.followed[k] = v.filter(x => typeof x === 'string').slice(-20000);
    store.trash = Array.isArray(d.trash) ? d.trash.filter(t => t && t.id && t.kind && t.data) : [];
    store.settings.autoLock = [5, 15, 30].includes(d.settings && d.settings.autoLock) ? d.settings.autoLock : 0;
    store.apps = Array.isArray(d.apps) ? d.apps.filter(a => a && typeof a.id === 'string' && isWeb(a.url)) : [];
    store.bookmarks = Array.isArray(d.bookmarks) ? d.bookmarks.filter(b => b && isWeb(b.url)) : [];
    if (d.vpn && Array.isArray(d.vpn.servers)) store.vpn = { servers: d.vpn.servers.filter(v => v && normalizeProxy(v.server)), active: String(d.vpn.active || '') };
    if (d.lock && d.lock.salt && d.lock.hash) { store.lock = d.lock; locked = true; }
    for (const k of ['uaPool', 'uaApp']) store[k] = (Array.isArray(d[k]) ? d[k] : []).filter(ualib.valid);
    store.uaUses = {};
    // older versions saved the whole user agent; those counts are kept under the short key
    for (const [k, n] of Object.entries(d.uaUses && typeof d.uaUses === 'object' ? d.uaUses : {})) store.uaUses[k.startsWith('Mozilla/') ? uagen.useKey(k) : k] = n;
    store.history = d.history && typeof d.history === 'object' ? d.history : {};
    store.extensions = Array.isArray(d.extensions) ? d.extensions.filter(p => typeof p === 'string') : [];
    collected.splice(0, collected.length, ...(Array.isArray(d.links) ? d.links.filter(u => typeof u === 'string' && isWeb(u)).slice(-5000) : []));
    store.cloudSeeded = d.cloudSeeded === true;
    const cu = d.cloudUpd && typeof d.cloudUpd === 'object' ? d.cloudUpd : {};
    store.cloudUpd = { at: Number(cu.at) || 0, chrome: String(cu.chrome || '').slice(0, 20), beta: String(cu.beta || '').slice(0, 20), firefox: Number(cu.firefox) || 0, count: Number(cu.count) || 0, online: cu.online === true,
      edge: String(cu.edge || '').slice(0, 24), ios: String(cu.ios || '').slice(0, 12), android: Number(cu.android) || 0, checks: Number(cu.checks) || 0,
      log: (Array.isArray(cu.log) ? cu.log : []).slice(0, 30).map(x => ({ at: Number(x && x.at) || 0, devices: Number(x && x.devices) || 0, changes: (Array.isArray(x && x.changes) ? x.changes : []).slice(0, 8).map(c => String(c).slice(0, 60)) })) };
  } catch {}
}
function saveNow() {
  try {
    const json = JSON.stringify(store);
    let out = json;
    try { if (safeStorage.isEncryptionAvailable()) out = ENC_MAGIC + safeStorage.encryptString(json).toString('base64'); } catch {}
    const f = storeFile(), tmp = f + '.tmp';
    fs.writeFileSync(tmp, out, { mode: 0o600 }); // written to a temp file first, so a crash can never leave a half file
    fs.renameSync(tmp, f);
  } catch (e) { logCrash('save: ' + e); }
}
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1500); }

/* ---------- helpers ---------- */
function isWeb(u) { try { const p = new URL(u).protocol; return p === 'http:' || p === 'https:'; } catch { return false; } }
function normalize(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return isWeb(s) ? s : null;
  if (!/\s/.test(s) && /^([\w-]+\.)+[a-z]{2,}(:\d+)?([\/?#].*)?$/i.test(s)) return 'https://' + s;
  if (/^localhost(:\d+)?([\/?#].*)?$/i.test(s)) return 'http://' + s;
  const bang = /^(\w+)\s+(.+)$/.exec(s);
  if (bang && Object.hasOwn(BANGS, bang[1].toLowerCase())) return ENGINES[BANGS[bang[1].toLowerCase()]].url + encodeURIComponent(bang[2].trim());
  return searchPrefix() + encodeURIComponent(s);
}
// Addresses that skip the proxy: comma separated, e.g. *.example.com, 192.168.0.1
function cleanBypass(b) { return String(b || '').replace(/[\n;\s]+/g, ',').replace(/[^A-Za-z0-9.*,:\-_<>\[\]]/g, '').replace(/,+/g, ',').replace(/^,|,$/g, '').slice(0, 300); }
function cleanLang(l) { return String(l || '').replace(/[^a-zA-Z0-9,;=.\-\s]/g, '').trim().slice(0, 60); }
function normalizeProxy(s) {
  s = String(s || '').trim();
  if (!s) return '';
  if (!/^[a-z0-9]+:\/\//i.test(s)) s = 'http://' + s;
  return /^(https?|socks4|socks5):\/\/[A-Za-z0-9.\-_\[\]:]{1,100}$/i.test(s) ? s : null;
}
const encPass = s => { if (!s) return ''; try { if (safeStorage.isEncryptionAvailable()) return 'enc:' + safeStorage.encryptString(s).toString('base64'); } catch {} return 'raw:' + Buffer.from(s).toString('base64'); };
const decPass = s => { try { if (s.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(s.slice(4), 'base64')); if (s.startsWith('raw:')) return Buffer.from(s.slice(4), 'base64').toString(); } catch {} return ''; };
const serverById = id => store.vpn.servers.find(v => v.id === id) || null;
const activeVpn = () => serverById(store.vpn.active);
// The account's own proxy, else its chosen VPN server, else the server connected for the whole browser.
const proxyFor = pid => { const p = store.profiles.find(p => p.id === pid); return (p && (p.proxy || serverById(p.vpnId))) || activeVpn(); };
const relayAuth = new Map(); // 127.0.0.1:port -> credentials of a local relay
// cfg = { server, user, pass (plain) } -> what the browser engine should actually connect to
async function usable(cfg) {
  if (!cfg.server.startsWith('socks5://') || !cfg.user) return cfg;
  const p = proxy.parse(cfg.server);
  const r = await proxy.relay({ host: p.host, port: p.port, user: cfg.user, pass: cfg.pass });
  relayAuth.set(r.server.slice(7), r);
  return r;
}
async function setSessionProxy(ses, px, bypass) {
  // A relay that cannot start must not fall back to the direct connection.
  const rules = px ? await usable({ server: px.server, user: px.user, pass: decPass(px.pass) }).then(c => c.server).catch(() => 'http://127.0.0.1:9') : '';
  await ses.setProxy(px ? { proxyRules: rules, proxyBypassRules: bypass || '' } : { mode: 'system' });
  await ses.closeAllConnections();
}
const netReady = {}; // profile id -> promise that resolves when its proxy is in place (pages wait for it)
function applyNetwork(pid) {
  const p = store.profiles.find(p => p.id === pid);
  const ses = session.fromPartition(`persist:profile-${pid}`);
  ses.setUserAgent(profileUA(pid), (p && p.lang) || undefined);
  netReady[pid] = setSessionProxy(ses, proxyFor(pid), p && p.bypass).catch(() => {});
  return netReady[pid];
}
// Stops video-call technology (WebRTC) from revealing the real IP address while a proxy is in use.
const guardWebRTC = (wc, pid) => { const p = store.profiles.find(p => p.id === pid); wc.setWebRTCIPHandlingPolicy(proxyFor(pid) || (p && p.strictRtc) || store.settings.webrtcProtect !== false ? 'disable_non_proxied_udp' : 'default_public_interface_only'); };
// The page preload asks, before any script of a page runs, whether the account wants the anti-fingerprint layer.
ipcMain.on('tn:hw', e => {
  const t = [...tabs.values(), ...liveTiles()].find(t => t.view && !t.view.webContents.isDestroyed() && t.view.webContents === e.sender);
  const p = t && store.profiles.find(p => p.id === t.profileId);
  const cat = p && p.kind === 'cloud' && p.cloud ? devcat.byId(p.cloud.catalogId) : null;
  e.returnValue = p && p.kind === 'cloud' && p.cloud ? { cores: p.cloud.cores || 0, mem: p.cloud.mem || 0, dpr: p.cloud.dpr || 0, chip: (cat && cat.chip) || '', w: p.cloud.w || 0, h: p.cloud.h || 0, seed: String(p.id), lang: p.lang || '', st: p.cloud.st || 0 } : null;
});
ipcMain.on('tn:fp', e => {
  const t = [...tabs.values(), ...liveTiles()].find(t => t.view && !t.view.webContents.isDestroyed() && t.view.webContents === e.sender);
  const p = t && store.profiles.find(p => p.id === t.profileId);
  e.returnValue = !p || p.antiFp !== false;
});
const allowHttp = new Set(), upgraded = new Set(), downloads = [];
let blockedCount = 0;
function protect(ses) {
  ses.webRequest.onBeforeRequest((d, cb) => {
    let u; try { u = new URL(d.url); } catch { return cb({}); }
    if (store.settings.blockTrackers && d.resourceType !== 'mainFrame' && sec.isTracker(u.hostname)) { blockedCount++; return cb({ cancel: true }); }
    if (store.settings.httpsOnly && d.resourceType === 'mainFrame' && u.protocol === 'http:' && !allowHttp.has(u.hostname) && !sec.isLocalHost(u.hostname)) {
      upgraded.add(u.hostname); u.protocol = 'https:'; return cb({ redirectURL: u.href });
    }
    if (store.settings.blockTrackers && d.resourceType === 'mainFrame' && d.method === 'GET') {
      const clean = sec.stripTracking(d.url);
      if (clean !== d.url) return cb({ redirectURL: clean });
    }
    cb({});
  });
  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    if (store.settings.blockTrackers) { d.requestHeaders.DNT = '1'; d.requestHeaders['Sec-GPC'] = '1'; }
    for (const k of Object.keys(d.requestHeaders)) if (/^x-client-data$/i.test(k)) delete d.requestHeaders[k]; // Chrome's own tracking id
    const ref = d.requestHeaders.Referer;
    if (ref && store.settings.strictReferrer !== false) { try { const r = new URL(ref), u = new URL(d.url); if (r.origin !== u.origin) d.requestHeaders.Referer = r.origin + '/'; } catch {} } // other sites only learn the site, never the page you came from
    cb({ requestHeaders: sec.fixHints(d.requestHeaders) });
  });
  ses.on('will-download', (e, item) => {
    const name = item.getFilename();
    if (locked) return e.preventDefault();
    if (store.settings.riskyWarn !== false && sec.isRisky(name) && dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Cancel', 'Download anyway'], defaultId: 0, cancelId: 0,
      title: 'Risky file', message: `"${name}" can run programs on your computer.`, detail: 'Download it only if you trust the website.' }) !== 1) return e.preventDefault();
    const d = { id: crypto.randomUUID(), name, state: 'downloading', path: '' };
    downloads.unshift(d); if (downloads.length > 50) downloads.length = 50;
    item.once('done', (_e, state) => { d.state = state; d.path = item.getSavePath(); });
  });
}
function getSession(pid) {
  const ses = session.fromPartition(`persist:profile-${pid}`);
  if (!configured.has(pid)) {
    configured.add(pid);
    applyNetwork(pid); // the account's own user agent / language / proxy
    protect(ses);
    for (const p of store.extensions) (ses.extensions || ses).loadExtension(p, { allowFileAccess: true }).catch(() => {});
    const ok = ['fullscreen', 'clipboard-sanitized-write'];
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(ok.includes(perm)));
    ses.setPermissionCheckHandler((_wc, perm) => ok.includes(perm));
    try { ses.setDevicePermissionHandler(() => false); ses.setDisplayMediaRequestHandler((_r, cb) => cb({})); } catch {}
  }
  return ses;
}
const loadWhenReady = (wc, pid, url) => (netReady[pid] || Promise.resolve()).then(() => { if (!wc.isDestroyed()) return wc.loadURL(url); }).catch(() => {});
// Offers plain http when a site has no working https.
function httpFallback(wc, code, url, isMain) {
  if (!isMain || code === -3 || !win) return;
  let u; try { u = new URL(url); } catch { return; }
  if (u.protocol !== 'https:' || !upgraded.has(u.hostname)) return;
  upgraded.delete(u.hostname);
  dialog.showMessageBox(win, { type: 'warning', buttons: ['Cancel', 'Open anyway'], defaultId: 0, cancelId: 0, title: 'Not secure',
    message: `${u.hostname} has no secure (https) connection.`, detail: 'Others on the network could read what you send.' }).then(r => {
    if (r.response !== 1 || wc.isDestroyed()) return;
    allowHttp.add(u.hostname); u.protocol = 'http:'; wc.loadURL(u.href).catch(() => {});
  });
}
function recordHistory(pid, title, url) {
  if (!isWeb(url)) return;
  const list = store.history[pid] || (store.history[pid] = []);
  if (list[0] && list[0].url === url) return;
  list.unshift({ title: title || url, url, time: Date.now() });
  if (list.length > 200) list.length = 200;
  saveSoon();
}
const newerVersion = (a, b) => {
  const pa = String(a).split('.').map(n => parseInt(n, 10) || 0), pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
};

/* ---------- state ---------- */
const upd = { state: 'idle', version: null, percent: 0, auto: false, error: null };
function publicProfile(p) {
  return { id: p.id, name: p.name, color: p.color, type: p.type, ua: p.ua, lang: p.lang, notes: p.notes,
    bypass: p.bypass || '', antiFp: p.antiFp !== false, strictRtc: p.strictRtc === true, wipeOnExit: p.wipeOnExit === true, kind: p.kind || '', startUrl: p.startUrl || '', cloud: p.cloud || null,
    vpnId: p.vpnId || '', proxy: p.proxy ? { server: p.proxy.server, user: p.proxy.user, hasPass: !!p.proxy.pass } : null };
}
function tabInfo(t) {
  const h = t.view.webContents.navigationHistory;
  return { id: t.id, device: t.device, title: t.title, favicon: t.favicon, loading: t.loading, external: !!t.win, app: t.appName,
    url: t.url.startsWith('file:') ? '' : t.url, bookmarked: store.bookmarks.some(b => b.url === t.url), canBack: h.canGoBack(), canForward: h.canGoForward() };
}
function allApps() {
  return [...Object.entries(PLATFORM_APPS).map(([key, v]) => ({ key, name: v.name, url: v.url })),
    ...store.apps.map(a => ({ key: a.id, name: a.name, url: a.url, view: a.view, pid: a.pid || '', custom: true }))];
}
const getApp = key => allApps().find(a => a.key === key) || null;
function snapshot() {
  if (locked) return { locked: true, version: VERSION, mode: 'browse', profiles: [], extensions: [], counts: {}, settings: store.settings, update: { ...upd, url: RELEASES_URL },
    engines: [], apps: [], openApps: [], activeAppId: null, tabs: [], bookmarks: [], vpn: { servers: [], active: '' }, hasPin: true, play: { tiles: [], max: LIST_MAX, live: 0, limit: PLAY_MAX, mobile: false } };
  const counts = {};
  for (const t of tabs.values()) if (!t.embed) counts[t.profileId] = (counts[t.profileId] || 0) + 1;
  const mine = [...tabs.values()].filter(t => t.profileId === activeProfileId && !t.embed);
  return {
    version: VERSION, mode, profiles: store.profiles.map(publicProfile), extensions: store.extensions, counts,
    settings: store.settings, update: { ...upd, url: RELEASES_URL },
    engines: Object.entries(ENGINES).map(([key, v]) => ({ key, name: v.name })),
    apps: allApps(), cloudUpd: store.cloudUpd || null, cloudInfo: { defaults: capps.DEFAULT_KEYS.length, total: capps.CATALOG.length, models: devcat.STATS.models, configs: devcat.STATS.configs, brands: devcat.STATS.brands }, bookmarks: store.bookmarks, linkCount: collected.length, locked: false, hasPin: !!store.lock, blocked: blockedCount,
    vpn: { active: store.vpn.active, servers: store.vpn.servers.map(v => ({ id: v.id, name: v.name, server: v.server, user: v.user })) },
    appDevice: appDeviceFor(activeProfileId),
    openApps: [...tabs.values()].filter(t => t.embed).map(t => { const wc = t.view.webContents, nh = wc.navigationHistory;
      return { id: t.id, key: t.app, pid: t.profileId, device: t.appDev, title: t.title, loading: t.loading, mobile: !!t.mobile, wide: !!t.wide,
        canBack: nh.canGoBack(), canForward: nh.canGoForward(), muted: wc.isAudioMuted(), zoom: Math.round(wc.getZoomFactor() * 100) }; }),
    activeAppId: activeAppTabId,
    activeProfileId, activeTabId: activeTabByProfile[activeProfileId] || null,
    tabs: mine.map(tabInfo),
    play: { profileId: play.profileId, mobile: play.mobile, max: LIST_MAX, live: liveTiles().length, limit: playLimit(),
      focusId: play.focusId || null,
      tiles: [...play.tiles.values()].map(t => { const wc = t.view && !t.view.webContents.isDestroyed() ? t.view.webContents : null, nh = wc && wc.navigationHistory;
        return { id: t.id, url: t.url, title: t.title, loading: t.loading, muted: t.muted, live: !!t.view, canBack: !!(nh && nh.canGoBack()), canForward: !!(nh && nh.canGoForward()) }; }) }
  };
}
let pushTimer = null, pushedAt = 0;
function pushNow() { pushTimer = null; pushedAt = Date.now(); if (win && !win.isDestroyed()) win.webContents.send('state', snapshot()); pushPanel(); }
// Many pages change title and loading state at once; the screen is redrawn at most once every 80 ms.
function push() { if (pushTimer) return; const wait = pushedAt + 80 - Date.now(); if (wait <= 0) pushNow(); else pushTimer = setTimeout(pushNow, wait); }
function twState(t) {
  const wc = t.view.webContents, h = wc.navigationHistory;
  return { url: t.url.startsWith('file:') ? '' : t.url, title: t.title, app: t.wide ? '' : t.appName, cloud: !!t.cloud, loading: t.loading, canBack: h.canGoBack(), canForward: h.canGoForward(),
    device: t.device, muted: wc.isAudioMuted(), pinned: !!(t.win && !t.win.isDestroyed() && t.win.isAlwaysOnTop()), zoom: Math.round(wc.getZoomFactor() * 100) };
}
function pushTW(t) { if (t.win && !t.win.isDestroyed()) t.win.webContents.send('tw:state', twState(t)); }
function touch(t) { push(); pushTW(t); if (t.win && !t.win.isDestroyed()) { const pr = store.profiles.find(p => p.id === t.profileId); t.win.setTitle(t.app ? t.appName : `${t.title || 'Tabnest'} - ${pr && pr.kind === 'cloud' ? pr.name : 'Tabnest'}`); } }

/* ---------- views: layout of the in-app tab and the Play tiles ---------- */
function layout() {
  if (!win || !shownTab) return;
  const [w, h] = win.getContentSize(), t = shownTab;
  if (htmlFullscreen) return t.view.setBounds({ x: 0, y: 0, width: w, height: h });
  if (t.embed) { // an app inside the window: full width, or a phone-wide column for a phone user agent
    const aw = Math.max(0, w - sidebarW), ah = Math.max(0, h - APP_BAR), bw = t.mobile ? Math.min(aw, 430) : aw;
    const b = { x: sidebarW + Math.round((aw - bw) / 2), y: APP_BAR, width: bw, height: ah };
    t.view.setBounds(b);
    if (t.mobile && b.width > 50 && b.height > 50 && (t.emuW !== b.width || t.emuH !== b.height)) { t.emuW = b.width; t.emuH = b.height; t.emu = phoneScreen(b.width, b.height, 0); emulate(t); }
    else if (!t.mobile && t.emu) { t.emu = null; t.emuW = 0; t.emuH = 0; emulate(t); }
    return;
  }
  t.view.setBounds({ x: sidebarW, y: TOP_H, width: Math.max(0, w - sidebarW), height: Math.max(0, h - TOP_H) });
}
let splashTimer = null;
function releaseSplash() { clearTimeout(splashTimer); if (!splashHold) return; splashHold = false; refreshViews(); push(); }
function holdSplash() { splashHold = true; clearTimeout(splashTimer); splashTimer = setTimeout(releaseSplash, 9000); } // never stays stuck behind the loading screen
function detach() {
  if (shownTab) { try { win.contentView.removeChildView(shownTab.view); } catch {} shownTab = null; }
}
function refreshViews() {
  if (!win || win.isDestroyed()) return;
  let want = null;
  if (!overlayOpen && !splashHold && !locked) {
    if (mode === 'browse') want = tabs.get(activeTabByProfile[activeProfileId]) || null;
    else if (mode === 'app') want = tabs.get(activeAppTabId) || null;
  }
  if (shownTab && shownTab !== want) detach();
  if (want && shownTab !== want && !want.win) { win.contentView.addChildView(want.view); shownTab = want; want.view.webContents.focus(); }
  layout();
  for (const t of liveTiles()) {
    const show = mode === 'play' && !overlayOpen && !splashHold && !locked && t.rect && t.rect.width > 20 && t.rect.height > 20;
    if (show) {
      if (!t.attached) { win.contentView.addChildView(t.view); t.attached = true; }
      t.view.setBounds(t.rect);
    } else if (t.attached) { try { win.contentView.removeChildView(t.view); } catch {} t.attached = false; }
  }
}
function showTab(id) {
  const t = tabs.get(id);
  if (t && !t.win && !t.embed) activeTabByProfile[t.profileId] = id;
  refreshViews(); push();
}

/* ---------- tabs ---------- */
function shortcuts(wc, tab) {
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || !(i.control || i.meta)) return;
    const k = i.key.toLowerCase(), cur = tab || tabs.get(activeTabByProfile[activeProfileId]);
    if (locked) return e.preventDefault();
    if (k === 'd' && cur) { e.preventDefault(); toggleBookmark(cur.id); }
    else if ((k === '=' || k === '+' || k === '-' || k === '0') && cur) {
      e.preventDefault();
      const c = cur.view.webContents, z = k === '0' ? 1 : c.getZoomFactor() + (k === '-' ? -0.1 : 0.1);
      c.setZoomFactor(Math.min(2, Math.max(0.5, Math.round(z * 10) / 10))); pushTW(cur);
    }
    else if (k === 't') { e.preventDefault(); openStartTabs(tab ? tab.profileId : activeProfileId, { external: true, device: cur && !cur.app ? cur.device : undefined }); }
    else if (k === 'w') { if (tab && (tab.win || tab.embed)) { e.preventDefault(); closeTab(tab.id); } }
    else if (k === 'r' && cur) { e.preventDefault(); cur.view.webContents.reload(); }
    else if (k === 'f' && cur) { e.preventDefault(); openFind(cur); }
    else if (k === 'p' && cur) { e.preventDefault(); cur.view.webContents.print(); }
    else if (k === 'l') {
      e.preventDefault();
      if (tab && tab.win && !tab.win.isDestroyed()) { tab.win.webContents.focus(); tab.win.webContents.send('tw:focus-url'); }
      else if (win) { win.webContents.focus(); win.webContents.send('focus-url'); }
    }
  });
}
/* ---------- find in page ---------- */
let findWin = null, findTarget = null;
function closeFind() { if (findTarget && findTarget.view && !findTarget.view.webContents.isDestroyed()) findTarget.view.webContents.stopFindInPage('clearSelection'); findTarget = null; if (findWin && !findWin.isDestroyed()) findWin.close(); findWin = null; }
function openFind(tab) {
  if (locked || !tab || !tab.view) return;
  if (findWin && !findWin.isDestroyed()) closeFind();
  const parent = tab.win && !tab.win.isDestroyed() ? tab.win : win;
  if (!parent) return;
  findTarget = tab;
  const b = parent.getBounds();
  findWin = new BrowserWindow({ parent, width: 360, height: 54, x: b.x + b.width - 390, y: b.y + (tab.win ? 52 : TOP_H + 12), frame: false, resizable: false, minimizable: false, maximizable: false, skipTaskbar: true, show: false,
    backgroundColor: '#0e111d', webPreferences: { ...SAFE, preload: path.join(__dirname, 'find-preload.js') } });
  findWin.setMenu(null);
  findWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  findWin.webContents.on('will-navigate', e => e.preventDefault());
  findWin.once('ready-to-show', () => findWin && findWin.show());
  findWin.on('blur', () => setTimeout(() => { if (findWin && !findWin.isDestroyed() && !findWin.isFocused()) closeFind(); }, 250));
  findWin.loadFile(path.join(UI_DIR, 'find.html')).catch(() => {});
}
ipcMain.handle('find:run', (e, text, forward, again) => {
  if (!findWin || findWin.isDestroyed() || e.sender !== findWin.webContents || !ownFrame(e) || !findTarget || findTarget.view.webContents.isDestroyed()) return null;
  const wc = findTarget.view.webContents, q = String(text || '').slice(0, 200);
  if (!q) { wc.stopFindInPage('clearSelection'); return { matches: 0, active: 0 }; }
  return new Promise(res => {
    const done = (_ev, r) => { if (r.finalUpdate) { wc.off('found-in-page', done); res({ matches: r.matches, active: r.activeMatchOrdinal }); } };
    wc.on('found-in-page', done);
    wc.findInPage(q, { forward: forward !== false, findNext: !!again });
    setTimeout(() => { wc.off('found-in-page', done); res({ matches: 0, active: 0 }); }, 1500);
  });
});
ipcMain.on('find:close', e => { if (findWin && !findWin.isDestroyed() && e.sender === findWin.webContents) closeFind(); });
function deviceUA(pid, m) {
  const own = profileUA(pid);
  const match = m === 'iphone' ? /iPhone/.test(own) : m === 'ipad' ? /iPad/.test(own) : m === 'atab' ? /Android/.test(own) && !/Mobile/.test(own) : /Android.*Mobile/.test(own);
  return match ? own : DEVICES[m].ua;
}
// Screen emulation is only safe once the page has a renderer (calling it earlier can close the app).
function emulate(x) {
  if (x.app) return;
  const wc = x.view.webContents;
  if (!x.ready || wc.isDestroyed()) return;
  if (x.emu) wc.enableDeviceEmulation(x.emu); else wc.disableDeviceEmulation();
}
const phoneScreen = (width, height, dpr) => ({ screenPosition: 'mobile', screenSize: { width, height }, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: dpr, viewSize: { width, height }, scale: 1 });
function setDevice(tab, m, reload = true) {
  const wc = tab.view.webContents, d = DEVICES[m];
  tab.device = m;
  wc.setUserAgent(d ? deviceUA(tab.profileId, m) : profileUA(tab.profileId));
  tab.emu = d ? (tab.screen ? phoneScreen(tab.screen.w, tab.screen.h, tab.screen.dpr) : phoneScreen(d.w, d.h, d.dpr)) : null;
  emulate(tab);
  if (reload) wc.reload();
}
const PAGE_PRELOAD = path.join(__dirname, 'page-preload.js');
function makeView(pid, steady) {
  return new WebContentsView({ webPreferences: { ...SAFE, session: getSession(pid), preload: PAGE_PRELOAD, backgroundThrottling: !steady } }); // video tiles are never slowed down
}
// Which user agent an app uses: the account's own, or a phone / computer chosen for apps.
function appUA(tab) {
  const pid = tab.profileId, own = profileUA(pid);
  if (tab.appDev === 'android') return deviceUA(pid, 'android');
  if (tab.appDev === 'iphone') return deviceUA(pid, 'iphone');
  if (tab.appDev === 'desktop') return isMobileUA(own) ? DEFAULT_UA : own;
  return own;
}
function applyAppDevice(tab, reload = true) {
  const wc = tab.view.webContents, ua = appUA(tab);
  wc.setUserAgent(ua);
  tab.mobile = isMobileUA(ua); tab.emu = null; tab.emuW = 0; tab.emuH = 0;
  emulate(tab);
  if (shownTab === tab) layout();
  if (reload) wc.reload();
}
// A separate, small window for an extra tab. Its size follows the account's user agent
// (phone-sized for a mobile user agent, a compact desktop window otherwise).
function createTabWindow(tab, device) {
  const d = tab.screen ? { w: tab.screen.w, h: tab.screen.h } : DEVICES[device];
  let w = 1040, h = 720;
  if (tab.app && !tab.wide) { w = d ? d.w : 412; h = d ? d.h : 860; }
  else if (d) { w = d.w; h = d.h; } else if (isMobileUA(profileUA(tab.profileId))) { w = 412; h = 860; }
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  w = Math.min(w, wa.width - 40); h = Math.min(h, wa.height - 40 - TAB_BAR);
  const n = extCount++ % 8;
  const bw = new BrowserWindow({
    width: w, height: h + TAB_BAR, useContentSize: true, minWidth: 320, minHeight: 300,
    x: Math.max(wa.x, wa.x + wa.width - w - 24 - n * 28), y: wa.y + 24 + n * 28,
    backgroundColor: '#0b0f17', title: 'Tabnest', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { ...SAFE, preload: path.join(__dirname, 'tabwin-preload.js') }
  });
  bw.setMenu(null);
  tab.win = bw;
  const fit = () => {
    if (bw.isDestroyed()) return;
    const [cw, ch] = bw.getContentSize();
    const b = tab.fs ? { x: 0, y: 0, width: cw, height: ch } : { x: 0, y: TAB_BAR, width: cw, height: Math.max(0, ch - TAB_BAR) };
    tab.view.setBounds(b);
    if (tab.app && !tab.wide && b.width > 50 && b.height > 50 && (tab.emuW !== b.width || tab.emuH !== b.height)) { // the page sees a phone screen of exactly this size
      tab.emuW = b.width; tab.emuH = b.height;
      tab.emu = phoneScreen(b.width, b.height, 0);
      emulate(tab);
    }
  };
  tab.fit = fit;
  bw.contentView.addChildView(tab.view);
  bw.on('resize', fit);
  bw.on('closed', () => dropTab(tab));
  bw.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  bw.webContents.on('will-navigate', e => e.preventDefault());
  bw.webContents.once('did-finish-load', () => pushTW(tab));
  shortcuts(bw.webContents, tab);
  bw.loadFile(path.join(UI_DIR, 'tabwin.html')).catch(() => {});
  fit();
}
function openRealPhone(p, url) { // the phone-shaped window (own screen, Play Store, Cloner), one per device
  (async () => {
    const avd = (real && (db_avdOf(p) || await real.phone.defaultAvd())) || '';
    const old = [...phoneWins].find(w => !w.isDestroyed() && w.tnDev === p.id);
    if (old) { if (old.isMinimized()) old.restore(); old.focus(); return; }
    openPhoneWindow(avd, url && isWeb(url) ? url : '', '', p.name, p.id);
  })().catch(() => {});
}
const db_avdOf = p => (real && real.phone.avdOf) ? real.phone.avdOf(p.id) : '';
function openTab(pid, url, opts = {}) {
  if (locked || !store.profiles.find(p => p.id === pid)) return;
  { const pr = store.profiles.find(p => p.id === pid); if (pr && isReal(pr) && real && !opts.app && !opts.external) return openRealPhone(pr, url); }
  const appDef = opts.app && getApp(opts.app);
  const embed = !!appDef; // an app opens inside the main window, not in a separate one
  const hasMain = [...tabs.values()].some(t => t.profileId === pid && !t.win && !t.embed);
  const external = !embed && (hasMain || opts.external === true);
  const id = crypto.randomUUID();
  const view = makeView(pid);
  const wide = !!appDef && appDef.view === 'desktop';
  if (appDef) url = appDef.url;
  else if (!url) { const pr = store.profiles.find(p => p.id === pid); if (pr && pr.startUrl) url = pr.startUrl.split('\n')[0]; } // the account's own start link
  const tab = { id, profileId: pid, view, win: null, fs: false, embed, title: appDef ? appDef.name : 'New tab', url: '', favicon: '', loading: false, device: 'desktop', app: appDef ? opts.app : '', appName: appDef ? appDef.name : '', appHome: appDef ? appDef.url : '', wide,
    appDev: embed ? (wide ? 'desktop' : store.settings.appDevice) : '', mobile: false };
  if (opts.screen && typeof opts.screen === 'object') tab.screen = { w: Math.round(clampN(opts.screen.w, 280, 3000, 412)), h: Math.round(clampN(opts.screen.h, 400, 3000, 915)), dpr: clampN(opts.screen.dpr, 1, 5, 2) };
  tabs.set(id, tab);
  const prof0 = store.profiles.find(p => p.id === pid);
  if (prof0 && prof0.kind === 'cloud') { tab.cloud = true; tab.appHome = cloudHomeUrl(prof0); } // the Home button returns to the device screen
  const wc = view.webContents;
  if (tab.cloud) wc.on('dom-ready', () => cloudTouch(tab));
  wc.setUserAgent(profileUA(pid)); // every tab of this account runs under its user agent
  guardWebRTC(wc, pid);
  wc.on('did-fail-load', (_e, code, _d, u, main) => httpFallback(wc, code, u, main));
  if (embed) applyAppDevice(tab, false); // the app runs under this account's user agent (or the phone chosen for apps)
  else if (opts.device && Object.hasOwn(DEVICES, opts.device) && opts.device !== 'desktop') setDevice(tab, opts.device, false);
  wc.setWindowOpenHandler(d => {
    if (d.disposition === 'new-window' && d.features) // login pop-ups keep their opener
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { ...SAFE, session: getSession(pid), preload: PAGE_PRELOAD } } };
    if (tab.app && isWeb(d.url)) wc.loadURL(d.url).catch(() => {}); // an app stays one window
    else if (isWeb(d.url)) openTab(pid, d.url, { external: true, device: tab.device, screen: tab.screen });
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, u) => { if (!isWeb(u)) e.preventDefault(); });
  wc.on('page-title-updated', (_e, t) => {
    tab.title = t || tab.title;
    const h = store.history[pid];
    if (h && h[0] && h[0].url === tab.url) { h[0].title = tab.title; saveSoon(); }
    touch(tab);
  });
  wc.on('page-favicon-updated', (_e, f) => { tab.favicon = isWeb(f[0] || '') ? f[0] : ''; touch(tab); });
  wc.on('dom-ready', () => { tab.ready = true; emulate(tab); });
  wc.on('did-start-loading', () => { tab.loading = true; touch(tab); });
  wc.on('did-stop-loading', () => { tab.loading = false; touch(tab); });
  wc.on('did-navigate', (_e, u) => { tab.url = u; recordHistory(pid, tab.title, u); touch(tab); });
  wc.on('did-navigate-in-page', (_e, u, main) => { if (main) { tab.url = u; touch(tab); } });
  wc.on('enter-html-full-screen', () => {
    if (tab.win && !tab.win.isDestroyed()) { tab.fs = true; tab.win.setFullScreen(true); tab.fit(); }
    else if (shownTab === tab) { htmlFullscreen = true; win.setFullScreen(true); layout(); }
    else wc.executeJavaScript('document.exitFullscreen&&document.exitFullscreen()').catch(() => {}); // a hidden page cannot take over the screen
  });
  wc.on('leave-html-full-screen', () => {
    if (tab.win && !tab.win.isDestroyed()) { tab.fs = false; tab.win.setFullScreen(false); tab.fit(); }
    else if (htmlFullscreen) { htmlFullscreen = false; if (win && !win.isDestroyed()) win.setFullScreen(false); layout(); }
  });
  wc.on('render-process-gone', (_e, d) => { // a crashed tab comes back by itself
    logCrash('tab render-process-gone: ' + d.reason);
    if (d.reason !== 'clean-exit' && tabs.has(id)) setTimeout(() => { try { wc.reload(); } catch {} }, 500);
  });
  wc.on('unresponsive', () => setTimeout(() => { try { if (tabs.has(id) && wc.isCrashed()) wc.reload(); } catch {} }, 8000));
  wc.on('context-menu', (_e, p) => {
    const items = [];
    if (p.linkURL && isWeb(p.linkURL)) items.push(
      { label: 'Open link in new window', click: () => openTab(pid, p.linkURL, { external: true, device: tab.device, screen: tab.screen }) },
      { label: 'Copy link address', click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' });
    if (p.isEditable) items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }, { type: 'separator' });
    else if (p.selectionText) items.push({ role: 'copy' }, { type: 'separator' });
    const nh = wc.navigationHistory;
    items.push({ label: 'Back', enabled: nh.canGoBack(), click: () => nh.goBack() },
      { label: 'Forward', enabled: nh.canGoForward(), click: () => nh.goForward() },
      { label: 'Reload', click: () => wc.reload() });
    Menu.buildFromTemplate(items).popup({ window: tab.win && !tab.win.isDestroyed() ? tab.win : win });
  });
  shortcuts(wc, tab);
  if (external) createTabWindow(tab, opts.device);
  loadWhenReady(wc, pid, url && isWeb(url) ? url : tab.cloud ? tab.appHome : newtabUrl());
  if (embed) { activeAppTabId = id; mode = 'app'; refreshViews(); push(); }
  else if (!external) { activeTabByProfile[pid] = id; if (pid === activeProfileId) showTab(id); else push(); }
  else push();
}
function dropTab(t) {
  if (!tabs.has(t.id)) return;
  if (shownTab === t) detach();
  if (activeAppTabId === t.id) activeAppTabId = null;
  tabs.delete(t.id);
  try { t.view.webContents.close(); } catch {}
  push();
}
function destroyTab(t) {
  if (shownTab === t) detach();
  if (activeAppTabId === t.id) activeAppTabId = null;
  tabs.delete(t.id);
  try { t.view.webContents.close(); } catch {}
  if (t.win && !t.win.isDestroyed()) t.win.destroy();
}
function closeTab(id) {
  const t = tabs.get(id);
  if (!t) return;
  if (t.embed) { destroyTab(t); refreshViews(); push(); return; }
  if (t.win) { if (!t.win.isDestroyed()) t.win.close(); else dropTab(t); return; }
  t.view.webContents.loadURL(newtabUrl()).catch(() => {}); // the in-app tab just goes back to the start page
}
// Which user agent apps use: the account's own (Auto), or a chosen phone / computer.
function appDeviceFor(pid) {
  const pref = store.settings.appDevice;
  if (pref === 'android' || pref === 'iphone' || pref === 'desktop') return pref;
  return isMobileUA(pid ? profileUA(pid) : DEFAULT_UA) ? (/iPhone|iPad|iPod/i.test(profileUA(pid)) ? 'iphone' : 'android') : 'desktop';
}
function openApp(pid, key) {
  const def = getApp(key);
  if (def && def.pid) { // this app has its own connection
    if (!store.profiles.some(p => p.id === def.pid)) return;
    pid = def.pid;
  }
  if (!pid || !def) return;
  const old = [...tabs.values()].find(t => t.profileId === pid && t.app === key && t.embed);
  if (old) { activeAppTabId = old.id; mode = 'app'; refreshViews(); push(); return; } // one app per account: just show it
  openTab(pid, null, { app: key });
}
function selectProfile(pid) {
  if (!store.profiles.find(p => p.id === pid)) return;
  activeProfileId = pid; mode = 'browse';
  const main = [...tabs.values()].find(t => t.profileId === pid && !t.win && !t.embed);
  if (!main) return openTab(pid, null, { external: false });
  showTab(main.id);
}

/* ---------- Play: many videos at once ---------- */
const VIDEO = `(()=>{let b=null,m=0;for(const v of document.querySelectorAll('video')){const r=v.getBoundingClientRect();const w=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0)),h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));if(w*h>m){m=w*h;b=v}}return b})()`;
const sendKey = (wc, key) => { try { wc.sendInputEvent({ type: 'keyDown', keyCode: key }); wc.sendInputEvent({ type: 'keyUp', keyCode: key }); } catch {} };
function tileDevice(t, reload) {
  if (t.app) return;
  const wc = t.view.webContents;
  wc.setUserAgent(play.mobile ? deviceUA(t.profileId, 'android') : profileUA(t.profileId));
  t.emu = play.mobile && t.rect && t.rect.width > 20 && t.rect.height > 20 ? phoneScreen(t.rect.width, t.rect.height, 0) : null;
  emulate(t);
  if (reload) wc.reload();
}
// Videos start a few at a time: loading dozens together can run the computer out of memory.
const queue = [];
let starting = 0;
const playLimit = () => Math.max(1, Math.min(LIST_MAX, Number(store.settings.playLoad) || PLAY_MAX)); // videos loaded together: chosen in the control panel, 500 at most
function pump() {
  while (starting < 3 && queue.length) {
    const t = queue.shift();
    if (!play.tiles.has(t.id) || !t.view) continue;
    starting++;
    let done = false;
    const next = () => { if (done) return; done = true; clearTimeout(timer); starting--; pump(); };
    const timer = setTimeout(next, 12000);
    t.view.webContents.once('did-stop-loading', next);
    loadWhenReady(t.view.webContents, t.profileId, t.url);
  }
}
function addTile(pid, url) {
  const id = crypto.randomUUID();
  play.tiles.set(id, { id, profileId: pid, view: null, url, title: '', loading: false, muted: true, rect: null, attached: false, seen: 0 });
}
// A video gets its page only when it is scrolled into view.
function loadTile(t) {
  if (t.app) return loadAppTile(t);
  const id = t.id, pid = t.profileId;
  const view = makeView(pid, true);
  Object.assign(t, { view, loading: true, ready: false, attached: false });
  const wc = view.webContents;
  wc.setAudioMuted(t.muted);
  wc.setWindowOpenHandler(d => {
    if (d.disposition === 'new-window' && d.features && isWeb(d.url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { ...SAFE, session: getSession(t.profileId), preload: PAGE_PRELOAD } } };
    if (isWeb(d.url)) wc.loadURL(d.url).catch(() => {});
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, u) => { if (!isWeb(u)) e.preventDefault(); });
  wc.on('page-title-updated', (_e, title) => { t.title = title; push(); });
  wc.on('dom-ready', () => { t.ready = true; emulate(t); });
  wc.on('did-start-loading', () => { t.loading = true; push(); });
  wc.on('did-stop-loading', () => {
    t.loading = false; push();
    if (play.focusId && play.focusId !== t.id) { t.hold = true; return; } // another video is enlarged: this one waits
    wc.executeJavaScript(pagectl.keepPlaying(t.id !== play.focusId), true).catch(() => {}); // keeps trying for a minute: TikTok starts late
  });
  wc.on('did-navigate', (_e, u) => { t.url = u; push(); });
  wc.on('did-navigate-in-page', (_e, u, main) => { if (main && isWeb(u)) { t.url = u; push(); } });
  wc.on('enter-html-full-screen', () => { wc.executeJavaScript('document.exitFullscreen&&document.exitFullscreen()').catch(() => {}); });
  wc.on('render-process-gone', (_e, d) => {
    logCrash('video render-process-gone: ' + d.reason);
    t.crashes = (t.crashes || 0) + 1; // do not reload forever when memory is short
    if (d.reason !== 'clean-exit' && t.crashes <= 2) setTimeout(() => { if (t.view === view) wc.reload(); }, 1500);
    else { t.title = 'Stopped (low memory?)'; push(); }
  });
  tileDevice(t, false);
  guardWebRTC(wc, pid);
  wc.on('did-fail-load', (_e, code, desc, u, main) => { if (main && code !== -3) { t.title = 'Could not load: ' + desc; push(); } httpFallback(wc, code, u, main); });
  queue.push(t); pump();
}
// App View: a tile that shows a real phone app (running in the Android phone inside Tab Nest) instead of a web page.
function addAppTile(url, pkg) {
  const id = crypto.randomUUID();
  play.tiles.set(id, { id, profileId: null, app: true, pkg: pkg || '', avd: '', view: null, url, title: 'Phone app', loading: false, muted: false, rect: null, attached: false, seen: 0 });
  return id;
}
async function loadAppTile(t) {
  const view = new WebContentsView({ webPreferences: { ...SAFE, preload: path.join(__dirname, 'phone-preload.js') } });
  Object.assign(t, { view, loading: false, ready: true, attached: false });
  try { t.avd = t.avd || (real ? await real.phone.defaultAvd() : ''); } catch {}
  if (t.view !== view) return;
  let host = ''; try { host = new URL(t.url).hostname.replace(/^www\./, ''); } catch {}
  t.title = 'Phone app: ' + ((t.pkg && real && real.phone.nameOf(t.pkg)) || host || 'app');
  view.webContents.loadFile(path.join(__dirname, 'phoneview.html'), { query: { avd: t.avd, url: t.url, via: t.pkg || '', tile: '1' } }).catch(() => {});
  push();
}
// Control panel -> phone. Returns true when the phone did it.
function appPkgOf(t) { // the app this video tile belongs to
  if (t.pkg) return t.pkg;
  let h = ''; try { h = new URL(t.url).hostname; } catch {}
  return /tiktok/.test(h) ? 'com.zhiliaoapp.musically' : /youtu/.test(h) ? 'com.google.android.youtube' : /instagram/.test(h) ? 'com.instagram.android' : /facebook|fb\.watch/.test(h) ? 'com.facebook.katana' : '';
}
async function appTileAct(t, act) {
  if (!real) return false;
  const s = await real.phone.ensure(t.avd).catch(() => null); if (!s) return false;
  const P = real.phone, sz = await P.size(s), W = sz.w, H = sz.h, cx = W / 2, y1 = H * 0.74, y2 = H * 0.26, my = H * 0.5;
  const dbl = async (x, y) => { await P.tap(s, x, y); await sleep(70); await P.tap(s, x, y); };
  if (act === 'play') await P.key(s, 126); else if (act === 'pause') await P.key(s, 127); else if (act === 'toggle') await P.key(s, 85);
  else if (act === 'next' || act === 'scroll') await P.drag(s, cx, y1, cx, y2, 260);
  else if (act === 'prev') await P.drag(s, cx, y2, cx, y1, 260);
  else if (act === 'like') { if (!await P.button(s, /^(like|like video|like this video|পছন্দ)$/i, /liked|unlike/i)) await dbl(cx, my); }
  else if (act === 'unlike') { if (!await P.button(s, /(liked|unlike|remove like)/i)) await dbl(cx, my); }
  else if (act === 'follow') { if (!await P.button(s, /^(follow|follow back|ফলো)$/i)) return false; }
  else if (act === 'unfollow') { if (!await P.button(s, /^(following|ফলোয়িং)$/i)) return false; await sleep(600); await P.button(s, /^(unfollow|unfollow\b.*)$/i); }
  else if (act === 'share') { if (!await P.button(s, /share/i)) await P.rail(s, appPkgOf(t), 'share'); }
  else if (act === 'sharecopy') { if (!await P.button(s, /share/i)) await P.rail(s, appPkgOf(t), 'share'); await sleep(1500); if (!await P.button(s, /copy link|copy url|লিংক কপি/i)) { await P.key(s, 4); return false; } }
  else if (act.startsWith('speed:')) { // apps have no speed switch: hold a finger on the screen (2x in YouTube, Instagram and Facebook)
    if (numIn(act.slice(6), 0.25, 4, 1) > 1) await P.swipe(s, W * 0.78, my, W * 0.78, my, 2500); else return false;
  }
  else if (act === 'rewind') await dbl(W * 0.14, my); else if (act === 'forward') await dbl(W * 0.86, my);
  else if (act === 'restart') await P.open(s, t.url, t.pkg);
  else if (act === 'mute' || act === 'unmute') { if ((act === 'mute') !== t.muted) await P.key(s, 164); t.muted = act === 'mute'; }
  else if (act.startsWith('vol:')) await P.volume(s, numIn(act.slice(4), 0, 100, 100));
  else if (act === 'reload') await P.open(s, t.url, t.pkg);
  else if (act === 'back') await P.key(s, 4);
  else if (act === 'revive' || act === 'loopon' || act === 'loopoff') return true;
  else return false;
  return true;
}
function unloadTile(t) {
  if (!t.view) return;
  if (t.attached) { try { win.contentView.removeChildView(t.view); } catch {} t.attached = false; }
  const view = t.view;
  Object.assign(t, { view: null, ready: false, loading: false, emu: null });
  try { view.webContents.close(); } catch {}
}
function destroyTile(t) { unloadTile(t); play.tiles.delete(t.id); }
function clearPlay() { for (const t of [...play.tiles.values()]) destroyTile(t); play.profileId = null; play.focusId = null; setAuto(0); } // collected links stay until the person clears them
// One video enlarged: the others pause (they keep their place) and carry on when it is closed.
const PAUSE_JS = `(()=>{const v=${VIDEO}||document.querySelector('video');if(v&&!v.paused){window.__tnPaused=true;v.pause();return true}return false})()`;
const RESUME_JS = `(()=>{const v=${VIDEO}||document.querySelector('video');if(v){window.__tnPaused=false;v.play().catch(()=>{});return true}return false})()`;
function focusTile(id) {
  const next = id && play.tiles.has(id) ? id : null;
  if (next === play.focusId) return;
  play.focusId = next;
  for (const t of liveTiles()) {
    if (!t.view || t.view.webContents.isDestroyed()) continue;
    const wc = t.view.webContents;
    if (next && t.id !== next) wc.executeJavaScript(PAUSE_JS, true).then(was => { if (was) t.hold = true; }).catch(() => {});
    else if (!next && t.hold) { t.hold = false; wc.executeJavaScript(RESUME_JS, true).catch(() => {}); }
  }
}
// Memory stays bounded: the videos seen longest ago and now off screen are closed first.
function trimTiles() {
  const off = liveTiles().filter(t => !(t.rect && t.rect.width > 20)).sort((a, b) => a.seen - b.seen);
  for (let extra = liveTiles().length - playLimit(); extra > 0 && off.length; extra--) unloadTile(off.shift());
}

/* ---------- Play controls (control panel) ---------- */
const ENGAGE = ['like', 'unlike', 'follow', 'unfollow', 'share', 'sharecopy'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const collected = [];            // links copied by the control panel: saved on disk, kept until cleared
store.links = collected;
let ctlBusy = false;
const followedKeys = pid => (store.followed[pid] = store.followed[pid] || []);
const numIn = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
function addLink(u) { if (u && isWeb(u) && !collected.includes(u)) { collected.push(u); if (collected.length > 5000) collected.shift(); saveSoon(); push(); } }
async function playCtl(action, ids, opts = {}) {
  const list = liveTiles().filter(t => Array.isArray(ids) && ids.includes(t.id));
  const result = { total: list.length, done: 0, skipped: 0 };
  const run = body => `(()=>{const v=${VIDEO}||document.querySelector('video');if(v){${body};return true}return false})()`;
  const js = {
    play: 'window.__tnPaused=false;v.play().catch(()=>{})', pause: 'window.__tnPaused=true;v.pause()',
    toggle: 'if(v.paused){window.__tnPaused=false;v.play().catch(()=>{})}else{window.__tnPaused=true;v.pause()}',
    rewind: 'v.currentTime=Math.max(0,v.currentTime-10)', forward: 'v.currentTime+=10', restart: 'v.currentTime=0;window.__tnPaused=false;v.play().catch(()=>{})',
    loopon: 'v.loop=true', loopoff: 'v.loop=false'
  };
  const act = String(action);
  if (act.startsWith('speed:')) js[act] = `v.playbackRate=${numIn(act.slice(6), 0.25, 4, 1)}`;
  if (act.startsWith('vol:')) js[act] = `v.volume=${numIn(act.slice(4), 0, 100, 100) / 100}`;
  if (act === 'copy') {
    const urls = list.map(t => t.app ? t.url : (t.view.webContents.getURL() || t.url));
    if (urls.length) { clipboard.writeText(urls.join('\n')); urls.forEach(addLink); }
    result.done = list.length; push(); return result;
  }
  if (ENGAGE.includes(act)) { if (ctlBusy) return { ...result, busy: true }; ctlBusy = true; }
  try {
    for (const t of list) {
      if (!t.view || t.view.webContents.isDestroyed()) continue;
      if (t.app) { try { if (await appTileAct(t, act)) result.done++; } catch {} continue; }
      const wc = t.view.webContents;
      try {
        if (act === 'mute' || act === 'unmute') { t.muted = act === 'mute'; wc.setAudioMuted(t.muted); }
        else if (act === 'reload') wc.reload();
        else if (act === 'revive') { if (!await wc.executeJavaScript(pagectl.keepPlaying(t.id !== play.focusId), true)) continue; if (!await wc.executeJavaScript(`!!document.querySelector('video')`, true)) { wc.reload(); } }
        else if (act === 'back') { if (!wc.navigationHistory.canGoBack()) continue; wc.navigationHistory.goBack(); }
        else if (act === 'next' || act === 'prev') { if (!await wc.executeJavaScript(pagectl.scroll(act === 'next' ? 1 : -1), true)) sendKey(wc, act === 'next' ? 'Down' : 'Up'); }
        else if (act === 'follow' || act === 'unfollow') {
          // an account that was followed once is never followed again
          const who = await wc.executeJavaScript(pagectl.info(), true).catch(() => null), key = who && who.key, mine = followedKeys(t.profileId);
          if (act === 'follow' && key && mine.includes(key)) { result.skipped++; continue; }
          if (!await wc.executeJavaScript(pagectl.press(act), true)) continue;
          if (key) { const i = mine.indexOf(key); if (act === 'follow' && i < 0) { mine.push(key); saveSoon(); } else if (act === 'unfollow' && i >= 0) { mine.splice(i, 1); saveSoon(); } }
        }
        else if (act === 'sharecopy') {
          if (!await wc.executeJavaScript(pagectl.shareCopy(), true)) continue;
          const c = clipboard.readText().trim();
          addLink(isWeb(c) ? c : wc.getURL());
        }
        else if (ENGAGE.includes(act)) { if (!await wc.executeJavaScript(pagectl.press(act), true)) continue; }
        else if (Object.hasOwn(js, act)) { if (!await wc.executeJavaScript(run(js[act]), true)) continue; }
        else continue;
        result.done++;
        if (opts.auto || ENGAGE.includes(act)) await sleep(250 + Math.random() * 350);
      } catch {}
    }
  } finally { if (ENGAGE.includes(act)) ctlBusy = false; }
  push();
  return result;
}

/* ---------- Automation: scroll, like, follow, share and copy link every few seconds ---------- */
const AUTO_KEYS = ['scroll', 'like', 'follow', 'share', 'link'];
const auto = { sec: 0, ids: null, timer: null, next: 0, chance: 100, stopMin: 0, until: 0, cap: { like: 0, follow: 0, share: 0 }, revive: true, idle: 0, acts: { scroll: true, like: false, follow: false, share: false, link: false }, jitter: false, stopAfter: 0, cycles: 0,
  counts: { scroll: 0, like: 0, follow: 0, share: 0, link: 0 }, log: [] };
function autoLog(msg) { auto.log.push(`${new Date().toTimeString().slice(0, 8)}  ${msg}`); if (auto.log.length > 40) auto.log.shift(); }
async function autoTick() {
  if (locked) return;
  if (auto.until && Date.now() >= auto.until) { autoLog(`Time is over (${auto.stopMin} min)`); return setAuto(0); }
  const ids = liveTiles().filter(t => t.view && !t.view.webContents.isDestroyed() && (!auto.ids || auto.ids.includes(t.id))).map(t => t.id);
  if (!ids.length) return autoLog('No loaded video. Add videos in Play Video first');
  if (auto.reloadEvery && auto.cycles > 0 && auto.cycles % auto.reloadEvery === 0) { await playCtl('reload', ids, { auto: true }); autoLog(`Reloaded ${ids.length} videos`); await sleep(3000); }
  let did = 0;
  const step = async (act, label) => {
    if (!auto.sec) return;
    if (auto.cap[label] && auto.counts[label] >= auto.cap[label]) return autoLog(`${label}: limit of ${auto.cap[label]} reached`);
    if (['like', 'follow', 'share'].includes(label) && Math.random() * 100 >= auto.chance) return autoLog(`${label}: skipped this round (chance ${auto.chance}%)`);
    const r = await playCtl(act, ids, { auto: true });
    if (r.busy) return autoLog(`${label}: waiting, another command is running`);
    auto.counts[label] += r.done; did += r.done;
    autoLog(`${label}: ${r.done} of ${r.total}${r.skipped ? `, ${r.skipped} already followed` : ''}`);
    await sleep(500 + Math.random() * 600);
  };
  if (auto.revive) await playCtl('revive', ids, { auto: true }); // a video that stopped by itself is started again
  const A = auto.acts; // engage first, scroll last, so the action lands on the video that is on screen
  if (A.like) await step('like', 'like');
  if (A.follow) await step('follow', 'follow');
  if (A.share) await step('sharecopy', 'share');
  if (A.link) await step('copy', 'link');
  if (A.scroll) { const span = auto.down + auto.up, goUp = auto.up > 0 && (auto.pos % span) >= auto.down; auto.pos++; await step(goUp ? 'prev' : 'next', 'scroll'); }
  auto.cycles++;
  auto.idle = did ? 0 : auto.idle + 1;
  if (auto.idle >= 5 && auto.sec) { autoLog('Nothing worked for 5 rounds in a row: stopped. Check that the videos are loaded and logged in.'); return setAuto(0); }
  if (auto.stopAfter && auto.cycles >= auto.stopAfter && auto.sec) { autoLog(`Finished ${auto.cycles} rounds`); setAuto(0); }
}
function scheduleAuto() {
  clearTimeout(auto.timer); auto.timer = null;
  if (!auto.sec) { auto.next = 0; return; }
  let ms = auto.sec * 1000;
  if (auto.jitter) ms += Math.round((Math.random() * 0.4 - 0.2) * ms); // a little random, still never under 5 seconds
  ms = Math.max(5000, ms);
  if (auto.delay && !auto.started) { ms = Math.max(ms, auto.delay * 1000); auto.started = true; }
  auto.next = Date.now() + ms;
  auto.timer = setTimeout(async () => { auto.next = 0; try { await autoTick(); } catch {} if (auto.sec) scheduleAuto(); pushPanel(); }, ms);
}
// cfg: { sec (10 or more, 0 = stop), ids, acts: {scroll, like, follow, share, link}, jitter, stopAfter }
function setAuto(cfg) {
  clearTimeout(auto.timer); auto.timer = null;
  const was = auto.sec, c = cfg && typeof cfg === 'object' ? cfg : {};
  const sec = Number(c.sec) || 0;
  auto.sec = sec > 0 ? Math.round(numIn(sec, 5, 3600, 5)) : 0;
  auto.delay = Math.round(numIn(c.delay, 0, 600, 0));
  auto.reloadEvery = Math.round(numIn(c.reloadEvery, 0, 10000, 0));
  auto.down = Math.round(numIn(c.down, 1, 50, 1)); auto.up = Math.round(numIn(c.up, 0, 50, 0)); auto.pos = 0;
  auto.ids = Array.isArray(c.ids) && c.ids.length ? c.ids.filter(x => typeof x === 'string') : null;
  for (const k of AUTO_KEYS) if (c.acts && typeof c.acts === 'object') auto.acts[k] = !!c.acts[k];
  auto.jitter = !!c.jitter;
  auto.stopAfter = Math.round(numIn(c.stopAfter, 0, 100000, 0));
  auto.chance = Math.round(numIn(c.chance, 5, 100, 100));
  auto.stopMin = Math.round(numIn(c.stopMin, 0, 1440, 0));
  auto.cap = { like: Math.round(numIn(c.capLike, 0, 100000, 0)), follow: Math.round(numIn(c.capFollow, 0, 100000, 0)), share: Math.round(numIn(c.capShare, 0, 100000, 0)) };
  auto.revive = c.revive !== false;
  if (auto.sec) { if (!was) auto.started = false; auto.cycles = 0; auto.idle = 0; auto.until = auto.stopMin ? Date.now() + auto.stopMin * 60000 : 0; for (const k of AUTO_KEYS) auto.counts[k] = 0; autoLog(`Started: every ${auto.sec} s (${AUTO_KEYS.filter(k => auto.acts[k]).join(', ') || 'nothing chosen'})`); scheduleAuto(); }
  else { auto.next = 0; if (was) autoLog('Stopped'); }
  pushPanel();
}

/* ---------- Swing: every chosen time the short video goes up once and down once ----------
   Works on the loaded videos (or the ticked ones). Its time can be seconds, minutes or hours, and it runs on its own, next to the Automation. */
const swing = { ms: 0, unit: 's', value: 0, order: 'down-up', gap: 3, stopAfter: 0, now: false, ids: null, timer: null, next: 0, cycles: 0, running: false, busy: false };
const SWING_UNIT = { s: 1000, m: 60000, h: 3600000 };
async function swingTick() {
  if (locked || swing.busy) return;
  const ids = liveTiles().filter(t => t.view && !t.view.webContents.isDestroyed() && (!swing.ids || swing.ids.includes(t.id))).map(t => t.id);
  if (!ids.length) return autoLog('Up/down: no loaded video');
  swing.busy = true;
  try {
    const [a, b] = swing.order === 'up-down' ? ['prev', 'next'] : ['next', 'prev'];
    for (const [i, act] of [a, b].entries()) {
      if (!swing.running) break;
      let r = await playCtl(act, ids, { auto: true });
      if (r.busy) { await sleep(1500); r = await playCtl(act, ids, { auto: true }); }
      autoLog(`Up/down: ${act === 'next' ? 'down' : 'up'} on ${r.done || 0} of ${r.total || ids.length}`);
      if (i === 0) await sleep(swing.gap * 1000);
    }
    swing.cycles++;
  } finally { swing.busy = false; }
  if (swing.stopAfter && swing.cycles >= swing.stopAfter) { autoLog(`Up/down: finished ${swing.cycles} rounds`); setSwing({ value: 0 }); }
}
function scheduleSwing() {
  clearTimeout(swing.timer); swing.timer = null;
  if (!swing.running) { swing.next = 0; return; }
  swing.next = Date.now() + swing.ms;
  swing.timer = setTimeout(async () => { swing.next = 0; try { await swingTick(); } catch {} if (swing.running) scheduleSwing(); pushPanel(); }, swing.ms);
}
// cfg: { value, unit: s|m|h, order: down-up|up-down, gap (s), stopAfter, now, ids }
function setSwing(cfg) {
  clearTimeout(swing.timer); swing.timer = null;
  const c = cfg && typeof cfg === 'object' ? cfg : {}, was = swing.running;
  const unit = Object.hasOwn(SWING_UNIT, c.unit) ? c.unit : 's', value = Number(c.value) || 0;
  const ms = Math.round(value * SWING_UNIT[unit]);
  swing.running = value > 0 && ms >= 10000 && ms <= 48 * 3600000; // from 10 seconds up to 48 hours
  if (value > 0 && !swing.running) autoLog('Up/down: the time must be between 10 seconds and 48 hours');
  swing.unit = unit; swing.value = value; swing.ms = ms;
  swing.order = c.order === 'up-down' ? 'up-down' : 'down-up';
  swing.gap = Math.round(numIn(c.gap, 1, 600, 3)); swing.stopAfter = Math.round(numIn(c.stopAfter, 0, 100000, 0)); swing.now = !!c.now;
  swing.ids = Array.isArray(c.ids) && c.ids.length ? c.ids.filter(x => typeof x === 'string') : null;
  if (swing.running) {
    if (!was) swing.cycles = 0;
    autoLog(`Up/down: ${swing.order === 'up-down' ? 'up then down' : 'down then up'} every ${value} ${{ s: 'second', m: 'minute', h: 'hour' }[unit]}${value === 1 ? '' : 's'}`);
    scheduleSwing();
    if (swing.now) swingTick().then(pushPanel).catch(() => {});
  } else { swing.next = 0; if (was) autoLog('Up/down: stopped'); }
  pushPanel();
}

/* ---------- control panel window ---------- */
let panel = null, awakeId = null;
const panelState = () => ({
  auto: { sec: auto.sec, delay: auto.delay || 0, reloadEvery: auto.reloadEvery || 0, running: !!auto.sec, acts: auto.acts, jitter: auto.jitter, stopAfter: auto.stopAfter, chance: auto.chance, stopMin: auto.stopMin, until: auto.until, cap: auto.cap, revive: auto.revive, cycles: auto.cycles, counts: auto.counts, next: auto.next, ids: auto.ids },
  swing: { running: swing.running, value: swing.value, unit: swing.unit, order: swing.order, gap: swing.gap, stopAfter: swing.stopAfter, next: swing.next, cycles: swing.cycles, ms: swing.ms },
  pinned: !!panel && panel.isAlwaysOnTop(), awake: awakeId !== null, mode,
  account: (store.profiles.find(p => p.id === play.profileId) || {}).name || '',
  load: playLimit(), maxLoad: LIST_MAX, loaded: liveTiles().length, total: play.tiles.size, cmd: { running: cmdState.play.running, line: cmdState.play.line }, links: collected.length, linkList: collected.slice(-300), log: auto.log.slice(-14),
  focus: play.focusId || null, mobile: play.mobile,
  tiles: [...play.tiles.values()].map((t, i) => { let host = ''; try { host = new URL(t.url).hostname.replace(/^www\./, ''); } catch {} return { id: t.id, n: i + 1, title: t.title || t.url, host, muted: t.muted, live: !!t.view, app: !!t.app, appName: t.app && real ? (real.phone.nameOf(appPkgOf(t)) || host) : '' }; }) });
function pushPanel() { if (panel && !panel.isDestroyed() && !locked) panel.webContents.send('cp:state', panelState()); }
/* ---------- command box: a short script of moves and waits, run on the chosen videos or tabs ----------
   One command per line (or separated by ;):  up   down   wait 5   reload ...   Lines that start with # are notes. */
function parseScript(text, allowed) {
  const steps = [], bad = [];
  for (let line of String(text || '').slice(0, 4000).split(/[\n;]+/)) {
    line = line.trim().toLowerCase();
    if (!line || line[0] === '#') continue;
    const w = line.match(/^(?:wait|sleep)\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?$/);
    if (w) { steps.push({ wait: Math.min(3600, Math.max(0.5, Number(w[1]))) }); }
    else if (Object.hasOwn(allowed, line)) steps.push({ cmd: line, act: allowed[line] });
    else bad.push(line.slice(0, 30));
    if (steps.length >= 200) break;
  }
  return { steps, bad };
}
async function runScript(steps, loops, exec, log, stopped) {
  let round = 0;
  while (!stopped()) {
    for (const s of steps) {
      if (stopped()) break;
      if (s.wait != null) { log(`wait ${s.wait} s`); for (let i = 0; i < s.wait * 10 && !stopped(); i++) await sleep(100); }
      else { await exec(s); }
    }
    round++;
    if (loops && round >= loops) break;
    if (!steps.some(s => s.wait != null)) await sleep(1000); // never a tight loop
  }
  return round;
}
const PLAY_WORDS = { up: 'prev', down: 'next', next: 'next', prev: 'prev', previous: 'prev', play: 'play', pause: 'pause', mute: 'mute', unmute: 'unmute', reload: 'reload', back: 'back', restart: 'restart', rewind: 'rewind', forward: 'forward' };
const TAB_WORDS = { up: 'up', down: 'down', top: 'top', bottom: 'bottom', reload: 'reload', back: 'back', forward: 'forward', stop: 'stop', mute: 'mute', unmute: 'unmute', pause: 'pausemedia', play: 'playmedia', 'zoom in': 'zoomin', 'zoom out': 'zoomout', 'zoom reset': 'zoomreset' };
const cmdState = { play: { running: false, stop: false, line: '', round: 0 }, tab: { running: false, stop: false, line: '', round: 0 } };

/* ---------- tab control panel: controls the tabs opened with + in an account ---------- */
let tpanel = null;
const tauto = { sec: 0, timer: null, cycles: 0, next: 0, until: 0, pos: 0, cfg: {}, log: [] };
const tLog = msg => { tauto.log.unshift(`${new Date().toLocaleTimeString()}  ${msg}`); tauto.log.length = Math.min(tauto.log.length, 40); };
const panelTabs = () => [...tabs.values()].filter(t => t.profileId === activeProfileId && !t.embed && t.view && !t.view.webContents.isDestroyed());
function tpState() {
  const p = store.profiles.find(x => x.id === activeProfileId);
  return { account: p ? p.name : '', startLinks: p && p.startUrl ? p.startUrl.split('\n').length : 0,
    tabs: panelTabs().map(t => { let host = ''; try { host = new URL(t.url).hostname; } catch {} return { id: t.id, title: t.title, host, url: t.url.startsWith('file:') ? '' : t.url, loading: t.loading, muted: t.view.webContents.isAudioMuted(), win: !!t.win }; }),
    auto: { running: !!tauto.sec, sec: tauto.sec, cycles: tauto.cycles, next: tauto.next, cfg: tauto.cfg }, cmd: { running: cmdState.tab.running, line: cmdState.tab.line }, log: tauto.log };
}
function pushTP() { if (tpanel && !tpanel.isDestroyed() && !locked) tpanel.webContents.send('tp:state', tpState()); }
const scrollJs = dir => `(()=>{const h=Math.round(innerHeight*0.85);const d=${JSON.stringify(dir)};if(d==='top')scrollTo({top:0,behavior:'smooth'});else if(d==='bottom')scrollTo({top:document.documentElement.scrollHeight,behavior:'smooth'});else scrollBy({top:d==='down'?h:-h,behavior:'smooth'});return true})()`;
async function tpCtl(action, ids) {
  const want = Array.isArray(ids) && ids.length ? ids : null;
  const list = panelTabs().filter(t => !want || want.includes(t.id));
  let done = 0;
  for (const t of list) {
    const wc = t.view.webContents;
    try {
      switch (action) {
        case 'reload': wc.reload(); break;
        case 'stop': wc.stop(); break;
        case 'back': if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); break;
        case 'forward': if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); break;
        case 'mute': wc.setAudioMuted(true); break;
        case 'unmute': wc.setAudioMuted(false); break;
        case 'pausemedia': await wc.executeJavaScript("document.querySelectorAll('video,audio').forEach(v=>v.pause());true", true); break;
        case 'playmedia': await wc.executeJavaScript("document.querySelectorAll('video,audio').forEach(v=>v.play&&v.play().catch(()=>{}));true", true); break;
        case 'top': case 'bottom': case 'up': case 'down': await wc.executeJavaScript(scrollJs(action), true); break;
        case 'zoomin': wc.setZoomFactor(Math.min(2, Math.round((wc.getZoomFactor() + 0.1) * 10) / 10)); break;
        case 'zoomout': wc.setZoomFactor(Math.max(0.5, Math.round((wc.getZoomFactor() - 0.1) * 10) / 10)); break;
        case 'zoomreset': wc.setZoomFactor(1); break;
        case 'duplicate': if (isWeb(t.url)) openTab(t.profileId, t.url, { external: true }); break;
        case 'close': closeTab(t.id); break;
        case 'show': if (t.win && !t.win.isDestroyed()) { if (t.win.isMinimized()) t.win.restore(); t.win.show(); } else showTab(t.id); break;
        default: continue;
      }
      done++;
    } catch {}
  }
  pushTP();
  return { total: list.length, done };
}
async function tTick() {
  if (locked) return;
  const c = tauto.cfg;
  if (tauto.until && Date.now() >= tauto.until) { tLog('Time is over'); return tSet(0); }
  const list = panelTabs().filter(t => !c.ids || c.ids.includes(t.id));
  if (!list.length) return tLog('No open tab to work on');
  const ids = list.map(t => t.id);
  if (c.reload && tauto.cycles > 0 && tauto.cycles % c.reloadEvery === 0) { await tpCtl('reload', ids); tLog(`Reloaded ${ids.length} tabs`); }
  else if (c.scroll && c.down + c.up > 0) { const dir = tauto.pos % (c.down + c.up) < c.down ? 'down' : 'up'; tauto.pos++; await tpCtl(dir, ids); tLog(`Scrolled ${dir} on ${ids.length} tabs`); }
  if (c.rotate && list.length > 1) { const t = list[tauto.cycles % list.length]; if (t.win && !t.win.isDestroyed()) { t.win.showInactive(); t.win.moveTop(); } else showTab(t.id); tLog(`Showing: ${String(t.title).slice(0, 50)}`); }
  tauto.cycles++;
  if (c.stopAfter && tauto.cycles >= c.stopAfter) { tLog(`Finished ${tauto.cycles} rounds`); tSet(0); }
}
function scheduleT() {
  clearTimeout(tauto.timer); tauto.timer = null;
  if (!tauto.sec) { tauto.next = 0; return; }
  const ms = tauto.sec * 1000; tauto.next = Date.now() + ms;
  tauto.timer = setTimeout(async () => { tauto.next = 0; try { await tTick(); } catch {} if (tauto.sec) scheduleT(); pushTP(); }, ms);
}
function tSet(cfg) {
  clearTimeout(tauto.timer); tauto.timer = null;
  const c = cfg && typeof cfg === 'object' ? cfg : {}, a = c.acts && typeof c.acts === 'object' ? c.acts : {}, sec = Number(c.sec) || 0, was = tauto.sec;
  tauto.sec = sec > 0 ? Math.round(numIn(sec, 3, 3600, 3)) : 0;
  tauto.cfg = { scroll: !!a.scroll, reload: !!a.reload, rotate: !!a.rotate, down: Math.round(numIn(c.down, 0, 50, 3)), up: Math.round(numIn(c.up, 0, 50, 1)), reloadEvery: Math.round(numIn(c.reloadEvery, 1, 1000, 5)),
    stopAfter: Math.round(numIn(c.stopAfter, 0, 100000, 0)), stopMin: Math.round(numIn(c.stopMin, 0, 1440, 0)), ids: Array.isArray(c.ids) && c.ids.length ? c.ids.filter(x => typeof x === 'string').slice(0, 300) : null };
  if (tauto.sec) { if (!was) { tauto.cycles = 0; tauto.pos = 0; tLog(`Started: every ${tauto.sec} seconds`); } tauto.until = tauto.cfg.stopMin ? Date.now() + tauto.cfg.stopMin * 60000 : 0; scheduleT(); }
  else { tauto.until = 0; tauto.next = 0; if (was) tLog('Stopped'); }
  pushTP();
}
/* ---------- IPC (only the app's own UI may call these) ---------- */
// A call is accepted only from the top frame of the app's own page (never from a website or a sub-frame).
const ownFrame = e => { try { return !!e.senderFrame && e.senderFrame === e.sender.mainFrame && e.senderFrame.url.startsWith('file:'); } catch { return false; } };
const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => {
  if (!win || e.sender !== win.webContents || !ownFrame(e)) throw new Error('Forbidden');
  if (locked && !['state:get', 'app:ready', 'lock:unlock', 'ui:metrics'].includes(ch)) return null;
  return fn(...a);
});
const str = (v, n) => String(v == null ? '' : v).slice(0, n);

function openTPanel() {
  if (tpanel && !tpanel.isDestroyed()) { if (tpanel.isMinimized()) tpanel.restore(); tpanel.show(); tpanel.focus(); return; }
  tpanel = new BrowserWindow({ width: 400, height: 760, minWidth: 340, minHeight: 440, backgroundColor: '#0b0f17', title: 'Tab control panel', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { ...SAFE, preload: path.join(__dirname, 'tpanel-preload.js') } });
  tpanel.setMenu(null);
  tpanel.setAlwaysOnTop(true, 'floating');
  tpanel.on('closed', () => { tpanel = null; tSet(0); });
  tpanel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  tpanel.webContents.on('will-navigate', e => e.preventDefault());
  tpanel.loadFile(path.join(UI_DIR, 'tpanel.html')).catch(() => {});
}
const tpHandle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => {
  if (locked || !tpanel || tpanel.isDestroyed() || e.sender !== tpanel.webContents || !ownFrame(e)) return null;
  return fn(...a);
});
tpHandle('tp:state', () => tpState());
tpHandle('tp:ctl', async (action, ids) => { try { return await tpCtl(String(action).slice(0, 20), ids); } catch (err) { return { total: 0, done: 0, error: String(err && err.message || err) }; } });
tpHandle('tp:script', async (text, loops, ids, on) => {
  const st = cmdState.tab;
  if (text === null) { st.stop = true; tLog('Command stopped'); pushTP(); return tpState(); }
  if (on !== true) return { error: 'Commands are off. Tick the blue box to turn them on.' };
  if (st.running) return { error: 'A command is already running. Stop it first.' };
  const { steps, bad } = parseScript(text, TAB_WORDS);
  if (bad.length) return { error: `Unknown command: ${bad[0]}` };
  if (!steps.length) return { error: 'Write at least one command.' };
  if (!panelTabs().length) return { error: 'No open tab. Press + in the main window first.' };
  st.running = true; st.stop = false; tLog(`Command started (${steps.length} steps${loops ? `, ${loops} times` : ', until stopped'})`); pushTP();
  runScript(steps, Math.round(numIn(loops, 0, 100000, 1)), async s => { const r = await tpCtl(s.act, ids); st.line = s.cmd; tLog(`${s.cmd}: ${r.done} of ${r.total}`); await sleep(300); }, tLog, () => st.stop || locked || !tpanel)
    .then(n => tLog(`Command finished (${n} rounds)`)).catch(() => {}).finally(() => { st.running = false; st.stop = false; pushTP(); });
  return tpState();
});
tpHandle('tp:auto', cfg => { tSet(cfg); return tpState(); });
tpHandle('tp:pin', () => { tpanel.setAlwaysOnTop(!tpanel.isAlwaysOnTop(), 'floating'); return tpanel.isAlwaysOnTop(); });
tpHandle('tp:open', urls => { // up to 5 links, each in its own tab of this account
  const list = (Array.isArray(urls) ? urls : []).map(u => String(u).trim()).filter(Boolean).slice(0, 5);
  let n = 0;
  for (const u of list) { const url = normalize(u); if (url && isWeb(url)) { openTab(activeProfileId, url, { external: true }); n++; } }
  pushTP(); return { opened: n };
});
handle('tpanel:open', () => openTPanel());
function openPanel() {
  if (panel && !panel.isDestroyed()) { if (panel.isMinimized()) panel.restore(); panel.show(); panel.focus(); return; }
  panel = new BrowserWindow({
    width: 380, height: 760, minWidth: 330, minHeight: 440, backgroundColor: '#0b0f17', title: 'Control panel', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { ...SAFE, preload: path.join(__dirname, 'panel-preload.js') }
  });
  panel.setMenu(null);
  panel.setAlwaysOnTop(true, 'floating');
  panel.on('closed', () => { panel = null; setAuto(0); });
  panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  panel.webContents.on('will-navigate', e => e.preventDefault());
  panel.loadFile(path.join(UI_DIR, 'panel.html')).catch(() => {});
}
const panelHandle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => {
  if (locked || !panel || panel.isDestroyed() || e.sender !== panel.webContents || !ownFrame(e)) return null;
  return fn(...a);
});
panelHandle('cp:state', () => panelState());
panelHandle('cp:ctl', async (action, ids) => { try { return await playCtl(String(action).slice(0, 24), ids); } catch (err) { logCrash('cp:ctl ' + err); return { total: 0, done: 0, skipped: 0, error: String(err && err.message || err) }; } });
panelHandle('cp:script', async (text, loops, ids, on) => {
  const st = cmdState.play;
  if (text === null) { st.stop = true; autoLog('Command stopped'); pushPanel(); return panelState(); }
  if (on !== true) return { error: 'Commands are off. Tick the blue box to turn them on.' };
  if (st.running) return { error: 'A command is already running. Stop it first.' };
  const { steps, bad } = parseScript(text, PLAY_WORDS);
  if (bad.length) return { error: `Unknown command: ${bad[0]}` };
  if (!steps.length) return { error: 'Write at least one command.' };
  const tiles = () => liveTiles().filter(t => !Array.isArray(ids) || !ids.length || ids.includes(t.id)).map(t => t.id);
  if (!tiles().length) return { error: 'No loaded video. Add videos in Play Video first.' };
  st.running = true; st.stop = false; st.round = 0; autoLog(`Command started (${steps.length} steps${loops ? `, ${loops} times` : ', until stopped'})`); pushPanel();
  runScript(steps, Math.round(numIn(loops, 0, 100000, 1)), async s => { const r = await playCtl(s.act, tiles(), { auto: true }); st.line = s.cmd; autoLog(`${s.cmd}: ${r.done} of ${r.total}`); pushPanel(); await sleep(400); }, autoLog, () => st.stop || locked || !panel)
    .then(n => { st.round = n; autoLog(`Command finished (${n} rounds)`); }).catch(() => {}).finally(() => { st.running = false; st.stop = false; pushPanel(); });
  return panelState();
});
// Log in to the account of ONE app video (never all at once). The email / password / code are used right now and are never saved or written to the log.
let loginBusy = false;
panelHandle('cp:login', async (ids, cfg) => {
  if (loginBusy) return { ok: false, msg: 'আগের লগইন চলছে, একটু অপেক্ষা করুন' };
  if (!real || !Array.isArray(ids) || ids.length !== 1) return { ok: false, msg: 'ঠিক একটা ভিডিও সিলেক্ট করুন (All videos দিলে হবে না)' };
  const t = play.tiles.get(String(ids[0]));
  if (!t || !t.app || !t.view) return { ok: false, msg: 'এটা অ্যাপ ভিডিও না। App View-এর একটা ভিডিও সিলেক্ট করুন' };
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  const pkg = appPkgOf(t); if (!pkg) return { ok: false, msg: 'অ্যাপ চেনা যায়নি' };
  loginBusy = true;
  try {
    const s = await real.phone.ensure(t.avd);
    const name = real.phone.nameOf(pkg) || 'app';
    autoLog(`Login (${name}): started`);
    const r = await real.phone.login(s, pkg, { method: c.method === 'google' ? 'google' : 'password', user: str(c.user, 200), pass: str(c.pass, 200), code: str(c.code, 20) }, m => autoLog(`Login (${name}): ${m}`));
    autoLog(`Login (${name}): ${r.msg}`); pushPanel();
    return r;
  } catch { return { ok: false, msg: 'ফোন পাওয়া যায়নি। আগে ভিডিও লোড হতে দিন' }; }
  finally { loginBusy = false; }
});
panelHandle('cp:auto', cfg => { setAuto(cfg); return panelState(); });
panelHandle('cp:swing', cfg => { setSwing(cfg); return panelState(); });
panelHandle('cp:pin', () => { panel.setAlwaysOnTop(!panel.isAlwaysOnTop(), 'floating'); pushPanel(); });
panelHandle('cp:limit', n => { store.settings.playLoad = Math.round(numIn(n, 1, LIST_MAX, PLAY_MAX)); saveNow(); trimTiles(); push(); return playLimit(); });
panelHandle('cp:awake', on => {
  if (on && awakeId === null) awakeId = powerSaveBlocker.start('prevent-display-sleep');
  else if (!on && awakeId !== null) { powerSaveBlocker.stop(awakeId); awakeId = null; }
  pushPanel(); return awakeId !== null;
});
panelHandle('cp:mobile', on => { play.mobile = !!on; for (const t of liveTiles()) tileDevice(t, true); push(); });
panelHandle('cp:focus', id => { focusTile(typeof id === 'string' ? id : null); pushPanel(); });
panelHandle('cp:links', async (what, idx) => {
  if (what === 'del') { const i = Number(idx); if (Number.isInteger(i) && i >= 0 && i < collected.length) collected.splice(i, 1); }
  else if (what === 'copy') { if (collected.length) clipboard.writeText(collected.join('\n')); }
  else if (what === 'clear') collected.length = 0;
  else if (what === 'save' && collected.length) {
    const r = await dialog.showSaveDialog(panel, { title: 'Save copied links', defaultPath: 'tabnest-links.txt', filters: [{ name: 'Text', extensions: ['txt'] }] });
    if (!r.canceled && r.filePath) { try { fs.writeFileSync(r.filePath, collected.join('\n') + '\n'); } catch {} }
  }
  saveSoon(); push(); pushPanel(); return collected.length;
});
panelHandle('cp:forget', () => { if (play.profileId) { store.followed[play.profileId] = []; saveNow(); } return true; });

/* ---------- linked social accounts ---------- */
const LOGIN = {
  google: { url: 'https://accounts.google.com/', site: 'https://www.google.com', cookie: 'SAPISID' },
  facebook: { url: 'https://www.facebook.com/login', site: 'https://www.facebook.com', cookie: 'c_user' },
  instagram: { url: 'https://www.instagram.com/accounts/login/', site: 'https://www.instagram.com', cookie: 'sessionid' },
  tiktok: { url: 'https://www.tiktok.com/login/phone-or-email/email', site: 'https://www.tiktok.com', cookie: 'sessionid' },
  youtube: { url: 'https://accounts.google.com/ServiceLogin?service=youtube', site: 'https://www.youtube.com', cookie: 'SAPISID' },
  x: { url: 'https://x.com/i/flow/login', site: 'https://x.com', cookie: 'auth_token' },
  linkedin: { url: 'https://www.linkedin.com/login', site: 'https://www.linkedin.com', cookie: 'li_at' }
};
const openLogin = p => { try { getSession(p.id).preconnect({ url: LOGIN[p.type].site, numSockets: 2 }); } catch {} openTab(p.id, LOGIN[p.type].url, { external: true }); }; // the connection is opened first, so the login page appears sooner

/* ---------- clearing data ---------- */
async function clearProfile(pid, what, reload = true) {
  const ses = getSession(pid);
  try {
    if (what === 'history' || what === 'everything') {
      store.history[pid] = []; saveNow();
      await ses.clearCache(); await ses.clearCodeCaches({});
    }
    if (what === 'logins' || what === 'everything') {
      await ses.clearStorageData(); await ses.clearAuthCache();
      if (reload) {
        for (const t of tabs.values()) if (t.profileId === pid) t.view.webContents.reload();
        for (const t of liveTiles()) if (t.profileId === pid) t.view.webContents.reload();
      }
    }
  } catch {}
}
async function clearTarget(target, what, reload = true) {
  const ids = target === 'all' ? store.profiles.filter(p => p.kind !== 'linked' && p.kind !== 'email').map(p => p.id) : store.profiles.some(p => p.id === target) ? [target] : [];
  for (const id of ids) await clearProfile(id, what, reload);
}
const toBin = (kind, name, data) => store.trash.unshift({ id: crypto.randomUUID(), kind, name: String(name).slice(0, 100), time: Date.now(), data });
// An account in the bin keeps its logins on disk until it is deleted for good.
function deleteProfile(pid) {
  const profile = store.profiles.find(p => p.id === pid);
  if (!profile) return;
  for (const t of [...tabs.values()].filter(t => t.profileId === pid)) destroyTab(t);
  if (play.profileId === pid) clearPlay();
  toBin('account', profile.name, { profile, history: store.history[pid] || [] });
  store.profiles = store.profiles.filter(p => p.id !== pid);
  delete store.history[pid]; delete activeTabByProfile[pid]; saveNow();
  if (activeProfileId === pid) {
    activeProfileId = null; detach();
    const next = store.profiles.find(p => !p.kind);
    if (next) selectProfile(next.id);
  }
  refreshViews(); push();
}
function removeApp(id) {
  const a = store.apps.find(a => a.id === id); if (!a) return;
  for (const t of [...tabs.values()]) if (t.app === id) destroyTab(t);
  toBin('app', a.name, a); store.apps = store.apps.filter(x => x !== a);
}
function removeBookmark(url) {
  const b = store.bookmarks.find(b => b.url === url); if (!b) return;
  toBin('bookmark', b.title, b); store.bookmarks = store.bookmarks.filter(x => x !== b);
}
async function removeServer(id) {
  const v = serverById(id); if (!v) return;
  // Accounts using this server keep the same address, so they never switch to the direct connection by surprise.
  for (const p of store.profiles) if (p.vpnId === id) { p.vpnId = ''; if (!p.proxy) p.proxy = { server: v.server, user: v.user, pass: v.pass }; }
  const was = store.vpn.active === id;
  toBin('server', v.name, v); store.vpn.servers = store.vpn.servers.filter(x => x !== v);
  if (was) { store.vpn.active = ''; await reconnect(); }
}
function removeHistory(pid, url) {
  const list = store.history[pid] || [];
  const gone = url ? list.filter(h => h.url === url) : list;
  if (!gone.length) return;
  const p = store.profiles.find(p => p.id === pid);
  toBin('history', url ? gone[0].title : `History of ${p ? p.name : 'account'} (${gone.length})`, { pid, items: gone });
  store.history[pid] = url ? list.filter(h => h.url !== url) : [];
}
function restore(id) {
  const t = store.trash.find(t => t.id === id); if (!t) return 'missing';
  const d = t.data;
  if (t.kind === 'account') { store.profiles.push(d.profile); store.history[d.profile.id] = d.history; }
  else if (t.kind === 'app') store.apps.push(d);
  else if (t.kind === 'bookmark') store.bookmarks.unshift(d);
  else if (t.kind === 'server') store.vpn.servers.push(d);
  else if (t.kind === 'history') {
    if (!store.profiles.some(p => p.id === d.pid)) return 'account';
    store.history[d.pid] = [...d.items, ...(store.history[d.pid] || [])].sort((a, b) => b.time - a.time).slice(0, 200);
  }
  store.trash = store.trash.filter(x => x !== t);
  return 'ok';
}
// Permanent: wipes the disk data of accounts that are in the bin. id '' = the whole bin.
async function purge(id) {
  for (const t of store.trash.filter(t => !id || t.id === id)) {
    if (t.kind === 'account') await clearProfile(t.data.profile.id, 'everything', false);
    store.trash = store.trash.filter(x => x !== t);
  }
  saveNow();
}

/* ---------- updates ---------- */
let autoUpdater = null, notifiedFor = null;
function setUpd(patch) { Object.assign(upd, patch); push(); }
function notify(title, body) {
  try { if (Notification.isSupported()) new Notification({ title, body, icon: path.join(__dirname, 'icon.png') }).show(); } catch {}
}
function announce(version, ready) {
  if (notifiedFor === version + ready) return;
  notifiedFor = version + ready;
  notify('Tabnest update', ready ? `Version ${version} is ready. Open Tabnest and press "Restart to update".` : `Version ${version} is available.`);
}
// Plain GitHub check: used by portable builds, development runs, and when the auto-updater fails.
async function githubCheck(manual) {
  try {
    const r = await net.fetch(`https://api.github.com/repos/${GH.owner}/${GH.repo}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Tabnest' } });
    if (!r.ok) throw new Error('GitHub answered ' + r.status);
    const j = await r.json(), v = String(j.tag_name || '').replace(/^v/i, '');
    if (v && newerVersion(v, VERSION)) { setUpd({ state: 'available', version: v, error: null }); announce(v, false); }
    else setUpd({ state: 'none', error: null });
  } catch (err) { setUpd({ state: manual ? 'error' : 'idle', error: String(err && err.message || err) }); }
}
function checkUpdates(manual) {
  if (autoUpdater) {
    if (upd.state === 'downloading' || upd.state === 'ready') return;
    setUpd({ state: 'checking', error: null });
    autoUpdater.checkForUpdates().catch(() => githubCheck(manual));
  } else githubCheck(manual);
}
function setupUpdater() {
  const portable = !!process.env.PORTABLE_EXECUTABLE_DIR;
  if (app.isPackaged && !portable) {
    try {
      autoUpdater = require('electron-updater').autoUpdater;
      upd.auto = true;
      autoUpdater.autoDownload = true;
      autoUpdater.autoInstallOnAppQuit = true; // even if nobody presses the button, it installs when the app is closed
      autoUpdater.on('update-available', info => { setUpd({ state: 'downloading', version: info.version, percent: 0 }); announce(info.version, false); });
      autoUpdater.on('update-not-available', () => setUpd({ state: 'none' }));
      autoUpdater.on('download-progress', p => setUpd({ state: 'downloading', percent: Math.round(p.percent || 0) }));
      autoUpdater.on('update-downloaded', info => { setUpd({ state: 'ready', version: info.version, percent: 100 }); announce(info.version, true); });
      autoUpdater.on('error', err => { logCrash('updater: ' + (err && err.message || err)); githubCheck(false); });
    } catch (err) { logCrash('updater setup: ' + err); autoUpdater = null; }
  }
  if (app.isPackaged) {
    setTimeout(() => checkUpdates(false), 5000);
    setInterval(() => checkUpdates(false), 60 * 60 * 1000);
  }
}

handle('state:get', () => snapshot());
// The loading screen is drawn by the window itself; page views wait behind it until the UI says it is ready.
handle('app:ready', () => { clearTimeout(uiReadyTimer); releaseSplash(); });
handle('mode:set', m => { if (['browse', 'play', 'app', 'web', 'vpn', 'cloud'].includes(m)) { mode = m; refreshViews(); push(); } });
handle('ui:overlay', open => { overlayOpen = !!open; refreshViews(); });
handle('ui:metrics', m => { const w = Number(m && m.sidebar); if (w >= 48 && w <= 400) { sidebarW = Math.round(w); layout(); } });
handle('profile:save', async (id, d) => {
  d = d && typeof d === 'object' ? d : {};
  const name = str(d.name, 24).trim();
  if (!name) return 'name';
  const cfg = await readProxy(d.proxy);
  if (cfg && cfg.error) return cfg.error;
  let p = id ? store.profiles.find(p => p.id === id) : null;
  if (id && !p) return 'missing';
  const isNew = !p;
  if (isNew) p = { id: crypto.randomUUID(), proxy: null };
  const before = JSON.stringify([p.ua, p.vpnId, p.lang, p.bypass, p.strictRtc, p.antiFp, p.proxy && p.proxy.server, p.proxy && p.proxy.user, p.proxy && p.proxy.pass]);
  p.name = name;
  p.color = COLOR_RE.test(d.color) ? d.color : '#7c8cff';
  p.type = Object.hasOwn(PLATFORMS, d.type) ? d.type : 'other';
  p.ua = cleanUA(d.ua); p.lang = cleanLang(d.lang); p.notes = str(d.notes, 200);
  p.startUrl = cleanStart(d.startUrl !== undefined ? d.startUrl : p.startUrl);
  p.vpnId = serverById(d.vpnId) ? d.vpnId : '';
  p.bypass = cleanBypass(d.bypass !== undefined ? d.bypass : p.bypass);
  p.antiFp = d.antiFp !== undefined ? d.antiFp !== false : p.antiFp !== false;
  p.strictRtc = d.strictRtc !== undefined ? d.strictRtc === true : p.strictRtc === true;
  p.wipeOnExit = d.wipeOnExit !== undefined ? d.wipeOnExit === true : p.wipeOnExit === true;
  if (cfg) {
    const keep = cfg.pass === null && p.proxy && p.proxy.server === cfg.server && p.proxy.user === cfg.user;
    p.proxy = { server: cfg.server, user: cfg.user, pass: keep ? p.proxy.pass : cfg.user ? encPass(cfg.pass || '') : '' };
  } else p.proxy = null;
  if (isNew) store.profiles.push(p);
  ualib.consume(store, p.ua); saveNow();
  if (isNew) { activeProfileId = p.id; mode = 'browse';
    openTab(p.id, PLATFORMS[p.type] || null, { external: false }); }
  else {
    const after = JSON.stringify([p.ua, p.vpnId, p.lang, p.bypass, p.strictRtc, p.antiFp, p.proxy && p.proxy.server, p.proxy && p.proxy.user, p.proxy && p.proxy.pass]);
    if (after !== before) reapplyProfile(p); else push();
  }
  return 'ok';
});
// After the user agent, language or connection of an account changed: every page of it follows and reloads.
function reapplyProfile(p) {
  const ready = configured.has(p.id) ? applyNetwork(p.id) : Promise.resolve();
  ready.then(() => {
    for (const t of tabs.values()) if (t.profileId === p.id) {
      const wc = t.view.webContents;
      if (wc.isDestroyed()) continue;
      if (t.embed) applyAppDevice(t, false); else if (t.device === 'desktop') wc.setUserAgent(profileUA(p.id));
      guardWebRTC(wc, p.id);
      wc.reload();
    }
    for (const t of liveTiles()) if (t.profileId === p.id) { guardWebRTC(t.view.webContents, p.id); tileDevice(t, true); }
    push();
  });
}
// Play: change the user agent from the top bar. The videos reload at once under the new one.
handle('play:ua', (pid, ua) => {
  const p = store.profiles.find(p => p.id === str(pid, 60));
  if (!p) return false;
  p.ua = cleanUA(ua); ualib.consume(store, p.ua); saveNow(); reapplyProfile(p); return true;
});
handle('ua:generate', (device, current) => {
  const ua = ualib.fromApp(store, String(device).slice(0, 40), str(current, 500)) || uagen.generate(String(device).slice(0, 40), store.uaUses, str(current, 500));
  refreshLatest().catch(() => {}); // in the background, so the button never waits for the internet
  if (ua) { const k = uagen.useKey(ua); store.uaUses[k] = (store.uaUses[k] || 0) + 1; saveSoon(); }
  return ua;
});
// Newest Chrome and Firefox versions are read online (a few seconds at most); without internet the built-in newest ones are used.
let latestAt = 0;
async function refreshLatest() {
  if (Date.now() - latestAt < 50 * 60 * 1000) return true; // the hourly check always gets fresh data
  const get = url => Promise.race([net.fetch(url, { headers: { 'User-Agent': DEFAULT_UA } }).then(r => r.ok ? r.json() : null), new Promise(ok => setTimeout(() => ok(null), 6000))]).catch(() => null);
  const [ch, ff, cb, ed, ios, andr] = await Promise.all([
    get('https://versionhistory.googleapis.com/v1/chrome/platforms/win/channels/stable/versions'), get('https://product-details.mozilla.org/1.0/firefox_versions.json'),
    get('https://versionhistory.googleapis.com/v1/chrome/platforms/win/channels/beta/versions'), get('https://edgeupdates.microsoft.com/api/products'),
    get('https://endoflife.date/api/ios.json'), get('https://endoflife.date/api/android.json')]);
  const num = v => String(v).split('.').map(n => +n || 0);
  const cmp = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); return 0; };
  const newestOf = r => (r && Array.isArray(r.versions) ? r.versions : []).map(v => String(v.version)).filter(v => /^\d+\.\d+\.\d+\.\d+$/.test(v)).sort(cmp)[0];
  const newest = newestOf(ch), beta = newestOf(cb);
  const fox = ff && /^\d+/.test(String(ff.LATEST_FIREFOX_VERSION)) ? parseInt(ff.LATEST_FIREFOX_VERSION, 10) : 0;
  let edge = '';
  try { edge = (Array.isArray(ed) ? ed : []).filter(x => x && x.Product === 'Stable').flatMap(x => x.Releases || []).filter(r => r && r.Platform === 'Windows' && /^\d+\.\d+\.\d+\.\d+$/.test(String(r.ProductVersion))).map(r => String(r.ProductVersion)).sort(cmp)[0] || ''; } catch {}
  let iosV = '', androidV = 0;
  try { const l = (Array.isArray(ios) ? ios : []).map(x => String(x && x.latest || '')).filter(v => /^\d+\.\d+/.test(v)).sort(cmp)[0]; if (l) iosV = l.split('.').slice(0, 2).join('.'); } catch {}
  try { const l = (Array.isArray(andr) ? andr : []).map(x => parseInt(x && x.cycle, 10)).filter(Number.isInteger).sort((a, b) => b - a)[0]; if (l) androidV = l; } catch {}
  if (newest || fox || beta || edge || iosV || androidV) { uagen.setLatest({ chrome: newest, beta, firefox: fox || undefined, edge, ios: iosV, android: androidV || undefined }); latestAt = Date.now(); return true; }
  return false;
}
handle('ua:update', async current => {
  const online = await refreshLatest().catch(() => false);
  const r = uagen.latestUA(str(current, 500));
  return { ua: r.ua, changed: r.changed, online, chrome: uagen.LATEST.chrome, firefox: uagen.LATEST.firefox };
});
const uamaker = require('./uamaker');
handle('uamaker:make', (o) => { const r = uamaker.make(store, o || {}); saveNow(); return r; });
handle('uamaker:recent', (k) => uamaker.recent(store, k, 100));
// Downloads the newest browser versions online, then moves both saved lists to them
handle('uamaker:update', async () => {
  latestAt = 0;
  const online = await refreshLatest().catch(() => false);
  const n = ualib.update(store, 'uaPool') + ualib.update(store, 'uaApp'); saveNow();
  return { online, updated: n, chrome: uagen.LATEST.chrome, beta: uagen.LATEST.beta, firefox: uagen.LATEST.firefox };
});
handle('uamaker:copy', (k) => { const l = ualib.list(store, k === 'uaApp' ? 'uaApp' : 'uaPool'); if (l.length) clipboard.writeText(l.join('\n')); return l.length; });
handle('uamaker:save', async (k) => {
  const l = ualib.list(store, k === 'uaApp' ? 'uaApp' : 'uaPool'); if (!l.length) return 0;
  const r = await dialog.showSaveDialog(win, { title: 'Save user agents', defaultPath: 'tabnest-user-agents.txt', filters: [{ name: 'Text', extensions: ['txt'] }] });
  if (r.canceled || !r.filePath) return 0;
  try { fs.writeFileSync(r.filePath, l.join('\n') + '\n'); return l.length; } catch { return 0; }
});
handle('uamaker:clear', (k) => { const key = k === 'uaApp' ? 'uaApp' : 'uaPool'; const n = ualib.list(store, key).length; store[key] = []; saveNow(); return n; });
handle('uamaker:info', () => ({ chrome: uagen.LATEST.chrome, beta: uagen.LATEST.beta, firefox: uagen.LATEST.firefox, max: uamaker.MAX_PER_PRESS }));
handle('ualib:get', k => { const l = ualib.list(store, k === 'uaApp' ? k : 'uaPool'); return { mobile: l.filter(ualib.mobile).length, total: l.length, items: l.slice(0, 100) }; });
handle('ualib:add', (k, t) => { const r = ualib.add(store, k === 'uaApp' ? k : 'uaPool', str(t, 20e6)); saveNow(); return r; });
handle('ualib:del', (k, u) => { const key = k === 'uaApp' ? k : 'uaPool'; store[key] = ualib.list(store, key).filter(x => x !== u); saveNow(); });
handle('ualib:update', async k => { await refreshLatest().catch(() => false); const n = ualib.update(store, k === 'uaApp' ? k : 'uaPool'); saveNow(); return n; });
// Hand the list out to the accounts: phone, computer or any. Input-list entries are used once.
handle('ualib:give', (k, kind) => {
  const key = k === 'uaApp' ? k : 'uaPool';
  const fit = ualib.list(store, key).filter(u => kind === 'mobile' ? ualib.mobile(u) : kind === 'desktop' ? !ualib.mobile(u) : true);
  let n = 0;
  for (const p of store.profiles) {
    if (!fit.length || (key === 'uaPool' && n >= fit.length)) break;
    p.ua = cleanUA(fit[n % fit.length]); if (key === 'uaPool') ualib.consume(store, p.ua);
    reapplyProfile(p); n++;
  }
  saveNow(); push(); return n;
});
handle('link:import', text => {
  let n = 0;
  for (const line of str(text, 20000).split(/\r?\n/)) {
    const [type, ...rest] = line.split(','), t = type.trim().toLowerCase(), name = rest.join(',').trim().slice(0, 24);
    if (!Object.hasOwn(LOGIN, t) || !name || n >= 200) continue;
    store.profiles.push({ id: crypto.randomUUID(), name, color: '#6f8cff', type: t, ua: '', lang: 'en-US,en;q=0.9', notes: '', vpnId: '', proxy: null }); n++;
  }
  saveNow(); push(); return n;
});
// Open the connection early so an app loads sooner after the click (uses the account's own proxy).
handle('net:warm', (pid, url) => {
  const p = store.profiles.find(p => p.id === pid);
  if (p && !p.proxy && !p.vpnId && !store.vpn.active && /^https:\/\//.test(String(url))) getSession(pid).preconnect({ url: String(url), numSockets: 2 });
});
handle('mac:list', () => mac.list().then(adapters => ({ supported: process.platform === 'win32', adapters })).catch(() => ({ supported: true, adapters: [] })));
handle('mac:random', () => mac.randomMac());
handle('mac:set', (guid, value) => mac.set(str(guid, 40), str(value, 12)));
handle('profile:select', id => selectProfile(id));
handle('profile:delete', id => deleteProfile(id));
function seedCloud() {
  if (store.cloudSeeded) return;
  store.cloudSeeded = true;
  for (const [name, preset, catId, color] of CLOUD_DEFAULTS) addReadyDevice(name, preset, catId, color);
  saveNow();
}
// One ready-made device (also used by the "Add ready-made devices" button)
function addReadyDevice(name, preset, catId, color) {
  const cat = devcat.byId(catId), browser = CLOUD_BROWSER_DEFAULT[preset];
  const idn = newCloudIdentity(preset, browser, cat, ''), ua = idn.ua || '';
  const hw = cleanCloudHw({ catalogId: catId, w: cat && cat.w, h: cat && cat.h, dpr: cat && cat.dpr, cores: cat && cat.cores, ram: cat && cat.ram[0], st: cat && cat.st[0], mem: cat ? Math.min(8, [8, 4, 2, 1].find(x => x <= cat.ram[0]) || 4) : 0, browser, mac: { wifi: randomMac(), bt: randomMac() } });
  const p = { id: crypto.randomUUID(), name, color, type: 'other', ua: cleanUA(ua), lang: 'en-US,en;q=0.9', notes: 'Cloud device', vpnId: '', proxy: null, bypass: '', antiFp: true, strictRtc: false, wipeOnExit: false, startUrl: '', kind: 'cloud',
    cloud: { preset, model: (cat && cat.name) || CLOUD_PRESETS[preset].label, created: Date.now(), uaOff: idn.off, ...hw } };
  store.profiles.push(p);
  return p;
}
const CLOUD_OS = { android: 'android', atab: 'android', iphone: 'iphone', ipad: 'ipad', windows: 'windows', mac: 'mac' };
const CLOUD_BROWSER_DEFAULT = { android: 'chrome', atab: 'chrome', iphone: 'safari', ipad: 'safari', windows: 'chrome', mac: 'safari' };
const cloudBrowser = (preset, b) => (uagen.SUPPORT[b] && uagen.SUPPORT[b].includes(CLOUD_OS[preset]) ? b : CLOUD_BROWSER_DEFAULT[preset]);
const randomMac = () => mac.randomMac();
// A browser identity (user agent) for a device: browser + system + the model's own code and Android version
function makeCloudUA(preset, browser, cat, off) {
  const spec = `${cloudBrowser(preset, browser)}:${CLOUD_OS[preset]}`;
  let ua = uagen.generate(spec, {}, ''); // always freshly made: the supply never runs out and no list is used up
  if (!ua) return '';
  if (/Android/.test(ua) && cat && cat.uaModel) ua = ua.replace(/(Android [\d.]+; )(?:SAMSUNG )?[^;)]+\)/, `$1${cat.uaModel})`).replace(/Android \d+;/, `Android ${cat.os};`);
  if (preset === 'atab') ua = ua.replace(' Mobile Safari', ' Safari').replace('; Mobile;', ';');
  ua = uagen.latestUA(ua, { beta: cloudBrowser(preset, browser) === 'chromebeta' }).ua || ua; // a new device always starts on the newest browser version
  return applyOff(ua, off);
}
// Each device keeps its own small build offset behind the newest Chrome patch number, so every device has a different text even on the same model
function applyOff(ua, off) {
  if (!(off > 0)) return ua;
  const db = Math.floor(off / 1000), dp = off % 1000; // builds behind the newest one, patches behind
  return ua.replace(/(Chrome|CriOS)\/(\d+\.\d+)\.(?!0\b)(\d+)\.(\d+)/, (m, n, a, bd, pt) => `${n}/${a}.${Math.max(1, +bd - db)}.${Math.max(1, +pt - dp)}`);
}
// A user agent no other profile has, made on the spot. Returns {ua, off}.
function newCloudIdentity(preset, browser, cat, selfId) {
  const taken = new Set(store.profiles.filter(x => x.id !== selfId && x.ua).map(x => x.ua));
  let last = '';
  for (let i = 0; i < 200; i++) {
    const off = i < 2 ? 0 : Math.floor(Math.random() * 60) * 1000 + Math.floor(Math.random() * 58);
    const ua = makeCloudUA(preset, browser, cat, off);
    if (!ua) return { ua: '', off: 0 };
    last = ua;
    if (!taken.has(ua)) return { ua, off };
  }
  return { ua: last, off: 0 };
}
// The home screen of a cloud device: a local page that looks like the device and lists the apps already installed in Tabnest.
const cloudHomeUrl = p => isReal(p) ? realUrl() : webHomeUrl(p);
function webHomeUrl(p) {
  const c = p.cloud || {}, cat = devcat.byId(c.catalogId), m = /Chrome\/([\d.]+)/.exec(p.ua || '');
  const info = { mac: (c.mac && c.mac.wifi) || '', bt: (c.mac && c.mac.bt) || '', browser: c.browser || '', chromeNow: m ? m[1] : '', chrome: uagen.LATEST.chrome, beta: uagen.LATEST.beta,
    ram: c.ram || (cat && cat.ram[0]) || 0, st: c.st || (cat && cat.st[0]) || 0, chip: cat ? cat.chip : '', os: cat ? cat.os : '', year: cat ? cat.year : 0, brand: cat ? cat.brand : '',
    w: c.w || 0, h: c.h || 0, dpr: c.dpr || 0, cores: c.cores || 0, code: cat ? cat.uaModel : '' };
  const q = new URLSearchParams({ n: p.name, k: c.preset || 'android', c: p.color, m: c.model || '', i: JSON.stringify(info) });
  return pathToFileURL(path.join(UI_DIR, 'clouddevice.html')).href + '?' + q.toString();
}
/* ---------- Cloud devices: named virtual phones, tablets and PCs, each with its own identity, logins and connection ---------- */
handle('cloud:save', async d => {
  d = d && typeof d === 'object' ? d : {};
  const name = str(d.name, 24).trim();
  if (!name) return 'name';
  const preset = Object.hasOwn(CLOUD_PRESETS, d.preset) ? d.preset : 'android';
  const cfg = await readProxy(d.proxy);
  if (cfg && cfg.error) return cfg.error;
  let p = d.id ? store.profiles.find(x => x.id === d.id && x.kind === 'cloud') : null;
  if (d.id && !p) return 'missing';
  const isNew = !p;
  if (isNew && store.profiles.filter(x => x.kind === 'cloud').length >= 5000) return 'full'; // practically unlimited
  if (isNew) p = { id: crypto.randomUUID(), proxy: null, kind: 'cloud', type: 'other', ua: '', antiFp: true, strictRtc: false, wipeOnExit: false, bypass: '', notes: 'Cloud device', cloud: null };
  const prev = p.cloud || {};
  const presetChanged = isNew || !p.cloud || p.cloud.preset !== preset;
  if (!isNew) for (const t of [...tabs.values()].filter(t => t.profileId === p.id)) closeTab(t.id); // changes apply the next time it starts
  p.name = name;
  p.color = COLOR_RE.test(d.color) ? d.color : '#38bdf8';
  p.lang = cleanLang(d.lang) || 'en-US,en;q=0.9';
  p.vpnId = serverById(d.vpnId) ? d.vpnId : '';
  p.startUrl = cleanStart(d.startUrl);
  const cat = devcat.byId(d.catalogId), oldCat = prev.catalogId;
  const browser = cloudBrowser(preset, CLOUD_BROWSERS.includes(d.browser) ? d.browser : CLOUD_BROWSER_DEFAULT[preset]);
  const ram = Number(d.ram) || (cat && cat.ram[0]) || 0;
  const hw = cleanCloudHw({ catalogId: cat ? cat.id : '', w: d.w || (cat && cat.w), h: d.h || (cat && cat.h), dpr: d.dpr || (cat && cat.dpr), cores: d.cores || (cat && cat.cores), ram, st: Number(d.st) || (cat && cat.st[0]) || 0,
    mem: d.mem || (ram ? Math.min(8, [8, 4, 2, 1].find(x => x <= ram) || 4) : 0), browser, mac: d.mac || prev.mac, adapter: d.adapter !== undefined ? d.adapter : prev.adapter, macApply: d.macApply !== undefined ? d.macApply === true : prev.macApply,
    touch: d.touch !== undefined ? d.touch !== false : prev.touch, apps: d.apps !== undefined ? d.apps : prev.apps, installed: d.installed !== undefined ? d.installed : prev.installed });
  if (!hw.mac) hw.mac = { wifi: randomMac(), bt: randomMac() };
  p.cloud = { preset, model: str(d.model, 40).trim() || (cat && cat.name) || CLOUD_PRESETS[preset].label, created: prev.created || Date.now(), uaOff: prev.uaOff || 0, ...hw };
  const catChanged = !!(cat && oldCat !== cat.id), browserChanged = (prev.browser || '') !== browser;
  if (presetChanged || catChanged || browserChanged || d.newUA || !p.ua) {
    const idn = newCloudIdentity(preset, browser, cat, p.id);
    if (idn.ua) { p.ua = cleanUA(idn.ua); p.cloud.uaOff = idn.off; }
  }
  if (cfg) {
    const keep = cfg.pass === null && p.proxy && p.proxy.server === cfg.server && p.proxy.user === cfg.user;
    p.proxy = { server: cfg.server, user: cfg.user, pass: keep ? p.proxy.pass : cfg.user ? encPass(cfg.pass || '') : '' };
  } else if (d.proxy && d.proxy.keep && p.proxy) { /* proxy left as it was */ } else p.proxy = null;
  if (isNew) store.profiles.push(p);
  saveNow();
  if (configured.has(p.id)) applyNetwork(p.id);
  push(); return { ok: true, id: p.id };
});
handle('cloud:catalog', () => ({ list: devcat.CATALOG.filter(x => !x.hide), brands: devcat.BRANDS, kinds: devcat.KINDS, stats: devcat.STATS }));
handle('cloud:ready', () => { for (const [name, preset, catId, color] of CLOUD_DEFAULTS) addReadyDevice(name, preset, catId, color); saveNow(); push(); return CLOUD_DEFAULTS.length; });
handle('cloud:launch', async id => {
  const p = store.profiles.find(x => x.id === id && x.kind === 'cloud');
  if (!p) return false;
  const open = [...tabs.values()].filter(t => t.profileId === p.id && t.win && !t.win.isDestroyed());
  if (open.length) { for (const t of open) { if (t.win.isMinimized()) t.win.restore(); t.win.show(); } open[0].win.focus(); return { ok: true, mac: '' }; } // already running: bring it forward
  let macRes = '';
  const c = p.cloud || {};
  if (c.macApply && c.adapter && c.mac && c.mac.wifi) { // optional: also give this PC's network adapter the device's MAC (Windows, asks for administrator)
    const cur = (await mac.list().catch(() => [])).find(a => a.guid === c.adapter);
    macRes = cur && cur.mac === c.mac.wifi ? 'same' : await mac.set(c.adapter, c.mac.wifi).catch(() => 'failed');
  }
  const preset = CLOUD_PRESETS[c.preset || 'android'] || CLOUD_PRESETS.android;
  openStartTabs(p.id, { external: true, device: preset.device, screen: c.w ? { w: c.w, h: c.h, dpr: c.dpr } : undefined });
  return { ok: true, mac: macRes };
});
// Saved links (every Copy link / Share + copy link): shown and cleared from the main window
handle('links:list', () => collected.slice().reverse());
handle('links:del', u => { const i = collected.indexOf(String(u)); if (i >= 0) { collected.splice(i, 1); saveSoon(); push(); } return collected.length; });
handle('links:clear', () => { collected.length = 0; saveNow(); push(); return 0; });
handle('links:copy', () => { if (collected.length) clipboard.writeText(collected.join('\n')); return collected.length; });
handle('links:save', async () => {
  if (!collected.length) return false;
  const r = await dialog.showSaveDialog(win, { title: 'Save links', defaultPath: 'tabnest-links.txt', filters: [{ name: 'Text', extensions: ['txt'] }] });
  if (r.canceled || !r.filePath) return false;
  try { fs.writeFileSync(r.filePath, collected.join('\n') + '\n'); return true; } catch { return false; }
});
handle('cloud:stop', id => { for (const t of [...tabs.values()].filter(t => t.profileId === str(id, 60))) closeTab(t.id); });
handle('cloud:stopAll', () => { for (const t of [...tabs.values()].filter(t => t.cloud)) closeTab(t.id); });

/* ---------- Cloud devices: daily update of the browser versions ---------- */
async function cloudUpdate(force) {
  const u = store.cloudUpd || (store.cloudUpd = { at: 0, chrome: '', beta: '', firefox: 0, count: 0, online: false });
  if (!force && Date.now() - u.at < 50 * 60 * 1000) return u;
  latestAt = 0;
  const online = await refreshLatest().catch(() => false);
  let n = 0;
  for (const p of store.profiles) if (p.kind === 'cloud' && p.cloud && p.ua) {
    const r = uagen.latestUA(p.ua, { beta: p.cloud.browser === 'chromebeta' }), nu = applyOff(r.ua, p.cloud.uaOff || 0);
    if (nu === p.ua) continue;
    p.ua = cleanUA(nu); n++;
    for (const t of tabs.values()) if (t.profileId === p.id && !t.view.webContents.isDestroyed() && t.device === 'desktop') t.view.webContents.setUserAgent(p.ua); // takes effect on the next page, nothing reloads
    if (configured.has(p.id)) applyNetwork(p.id);
  }
  Object.assign(u, { at: Date.now(), chrome: uagen.LATEST.chrome, beta: uagen.LATEST.beta, firefox: uagen.LATEST.firefox, edge: uagen.LATEST.edge, ios: uagen.LATEST.ios.replace('_', '.'), android: uagen.LATEST.android || 0, count: n, online, checks: (u.checks || 0) + 1 });
  saveNow(); push();
  return u;
}
// The online update system: every hour, and the moment the internet comes back, the newest browser / system versions are read online and every cloud device is moved to them.
let onlineBusy = false;
const verText = L => ({ Chrome: L.chrome.split('.')[0], 'Chrome Beta': L.beta.split('.')[0], Firefox: String(L.firefox), Edge: L.edge.split('.')[0], 'iOS and Safari': L.ios.replace('_', '.'), Android: String(L.android || '') });
async function onlineUpdate(manual) {
  if (onlineBusy) return store.cloudUpd;
  onlineBusy = true;
  try {
    const before = verText(uagen.LATEST), u = await cloudUpdate(true), after = verText(uagen.LATEST);
    const changes = Object.keys(after).filter(k => after[k] && before[k] !== after[k]).map(k => `${k} ${before[k]} to ${after[k]}`);
    if (changes.length || (u.count && !manual)) {
      u.log = [{ at: Date.now(), devices: u.count || 0, changes }, ...(u.log || [])].slice(0, 30);
      saveNow(); push();
      if (changes.length) notify('Tabnest', `New versions found online: ${changes.slice(0, 3).join(', ')}. ${u.count ? u.count + ' cloud device' + (u.count === 1 ? '' : 's') + ' updated.' : 'Cloud devices are already on them.'}`);
    }
    return u;
  } finally { onlineBusy = false; }
}
let wasOnline = true;
function watchInternet() {
  setInterval(() => { let on = true; try { on = net.isOnline(); } catch {} if (on && !wasOnline) { onlineUpdate(false).catch(() => {}); if (appVersions && appVersions.due()) appVersions.check(); } wasOnline = on; }, 20 * 1000);
}
handle('cloud:update', () => onlineUpdate(true));
// Settings > Updates > "Update everything": app update (GitHub), newest browser versions for every cloud device, and the saved user agent lists
// Settings > Updates > "Full app update": the app itself, every browser version, the user agent lists, store app versions, the Android emulator/tools and the app icons, all in one go
handle('update:full', async () => {
  const out = await updateAllCore();
  out.android = real ? await real.phone.updateAll().catch(() => 'error') : 'skipped';
  return out;
});
async function updateAllCore() {
  const out = { app: 'idle', devices: 0, online: false, lists: 0 };
  try { checkUpdates(true); } catch {}
  if (appVersions) appVersions.check(); // store app versions, in the background
  try { const r = await onlineUpdate(true); out.devices = r.count || 0; out.online = !!r.online; out.chrome = r.chrome; out.beta = r.beta; } catch {}
  try { out.lists = (ualib.update(store, 'uaPool') || 0) + (ualib.update(store, 'uaApp') || 0); saveNow(); } catch {}
  out.app = upd.state;
  return out;
}
handle('update:all', () => updateAllCore());
// New identity: a freshly made user agent (and, if asked, new MAC addresses) for one device or all of them
function renewDevice(p, macToo) {
  const idn = newCloudIdentity(p.cloud.preset, p.cloud.browser, devcat.byId(p.cloud.catalogId), p.id);
  if (!idn.ua) return false;
  p.ua = cleanUA(idn.ua); p.cloud.uaOff = idn.off;
  if (macToo) p.cloud.mac = { wifi: randomMac(), bt: randomMac() };
  for (const t of tabs.values()) if (t.profileId === p.id && !t.view.webContents.isDestroyed()) t.view.webContents.setUserAgent(p.ua);
  if (configured.has(p.id)) applyNetwork(p.id);
  return true;
}
handle('cloud:renew', (id, macToo) => {
  const p = store.profiles.find(x => x.id === str(id, 60) && x.kind === 'cloud');
  if (!p || !p.cloud || !renewDevice(p, macToo === true)) return null;
  saveNow(); push(); return p.ua;
});
handle('cloud:renewAll', macToo => {
  let n = 0;
  for (const p of store.profiles) if (p.kind === 'cloud' && p.cloud && renewDevice(p, macToo === true)) n++;
  saveNow(); push(); return n;
});
// Arrange every running device window in a tidy grid on the screen (like a wall of phones)
handle('cloud:tile', () => {
  const { screen } = require('electron');
  const wins = [], seen = new Set();
  for (const t of tabs.values()) { const p = store.profiles.find(x => x.id === t.profileId); if (p && p.kind === 'cloud' && t.win && !t.win.isDestroyed() && !seen.has(t.win)) { seen.add(t.win); wins.push({ w: t.win, p }); } }
  if (!wins.length) return 0;
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, n = wins.length;
  const ph = wins.filter(x => ['android', 'iphone'].includes(x.p.cloud.preset)).length > n / 2;
  const cw = ph ? 390 : 640, ch = ph ? 780 : 520, gap = 8;
  let cols = Math.max(1, Math.floor((a.width + gap) / (cw + gap))), rows = Math.ceil(n / cols);
  const fw = Math.min(cw, Math.floor((a.width - gap * (cols + 1)) / cols)), fh = Math.min(ch, Math.floor((a.height - gap * (rows + 1)) / rows));
  wins.forEach((x, i) => {
    if (x.w.isMinimized()) x.w.restore();
    if (x.w.isMaximized() || x.w.isFullScreen()) { x.w.setFullScreen(false); x.w.unmaximize(); }
    x.w.setBounds({ x: a.x + gap + (i % cols) * (fw + gap), y: a.y + gap + Math.floor(i / cols) * (fh + gap), width: fw, height: fh });
    x.w.show();
  });
  return n;
});

/* ---------- Cloud devices: connection check (IP, country flag, server) through the device's own network ---------- */
handle('cloud:check', async id => {
  const p = store.profiles.find(x => x.id === str(id, 60) && x.kind === 'cloud');
  if (!p) return null;
  const ses = getSession(p.id);
  await (netReady[p.id] || Promise.resolve());
  const px = proxyFor(p.id);
  const r = await trace(ses, (h, port) => relayAuth.get(`${h}:${port}`) || (px && px.user ? { user: px.user, pass: decPass(px.pass) } : null));
  const v = store.vpn.servers.find(x => x.id === p.vpnId);
  const via = p.proxy ? 'Proxy ' + p.proxy.server.replace(/^\w+:\/\//, '') : v ? 'VPN ' + v.name : store.vpn.active ? 'App VPN' : 'Direct (this PC\'s VPN, if any)';
  return r ? { ...r, via } : { ip: '', country: '', via, error: true };
});

/* ---------- Cloud devices: touch with the mouse (drag to scroll, click to tap) on phones and tablets ---------- */
function cloudTouch(tab) {
  const p = store.profiles.find(x => x.id === tab.profileId);
  if (!p || p.kind !== 'cloud' || !p.cloud || !['android', 'iphone', 'ipad', 'atab'].includes(p.cloud.preset) || p.cloud.touch === false) return;
  const wc = tab.view.webContents;
  if (wc.isDestroyed()) return;
  try {
    if (!wc.debugger.isAttached()) wc.debugger.attach('1.3');
    wc.debugger.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }).catch(() => {});
    wc.debugger.sendCommand('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' }).catch(() => {});
  } catch { /* another tool holds the debugger: the mouse simply works as a mouse */ }
}

/* ---------- Cloud devices: apps (installed on the home screen) and Tab Nest Store ---------- */
const PINNED_WEB = ['a_tiktok', 'a_facebook', 'a_instagram', 'a_youtube']; // permanent on every device
const pinnedFor = p => p.cloud && ['iphone', 'ipad', 'mac'].includes(p.cloud.preset) ? [...PINNED_WEB, 'a_app_store'] : PINNED_WEB;
const ownKey = url => 'i_' + crypto.createHash('sha1').update(String(url)).digest('hex').slice(0, 10);
const validAppKey = k => capps.byKey.has(k) || (typeof k === 'string' && k.startsWith('t_') && store.apps.some(a => 't_' + a.id === k));
function deviceApps(p) {
  const c = p.cloud || {}, keys = [...new Set([...pinnedFor(p), ...(Array.isArray(c.installed) ? c.installed : capps.DEFAULT_KEYS)])], set = new Set(keys);
  const mine = store.apps.map(a => ({ k: 't_' + a.id, n: a.name, u: a.url, c: 'Your Tabnest apps', b: '' }));
  const all = capps.CATALOG.map(a => ({ k: a.key, n: a.name, u: a.url, c: a.cat, b: a.browser })).concat(mine);
  const known = new Map(all.map(a => [a.k, a]));
  const own = (c.apps || []).map(a => ({ k: ownKey(a.url), n: a.name, u: a.url, c: 'Imported', b: '', own: true }));
  const home = keys.map(k => known.get(k)).filter(Boolean).concat(own);
  return { home, checkedAt: appVersions ? appVersions.checkedAt() : 0, store: all.map(a => ({ ...a, ...(appVersions && appVersions.info(a.k)), i: set.has(a.k) })).concat(own.map(a => ({ ...a, i: true }))), cats: [...capps.CATS, ...(mine.length ? ['Your Tabnest apps'] : []), ...(own.length ? ['Imported'] : [])] };
}
function appsMutate(p, op, a, b) {
  const c = p.cloud;
  if (!c) return false;
  if (!Array.isArray(c.installed)) c.installed = [...capps.DEFAULT_KEYS];
  if (op === 'install') { if (!validAppKey(a)) return false; if (!c.installed.includes(a) && c.installed.length < 700) c.installed.push(a); }
  else if (op === 'uninstall') { if (pinnedFor(p).includes(a)) return false; c.installed = c.installed.filter(k => k !== a); c.apps = (c.apps || []).filter(x => ownKey(x.url) !== a); }
  else if (op === 'installAll') { c.installed = capps.CATALOG.map(x => x.key); }
  else if (op === 'reset') { c.installed = [...capps.DEFAULT_KEYS]; }
  else if (op === 'import') {
    const name = str(a, 30).trim(); let url = str(b, 300).trim();
    if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && /^[^\s/]+\.[^\s/]{2,}/.test(url)) url = 'https://' + url;
    if (!name || !isWeb(url)) return false;
    c.apps = c.apps || [];
    if (!c.apps.some(x => x.url === url) && c.apps.length < 300) c.apps.push({ name, url });
  } else return false;
  saveNow(); push();
  return true;
}
const cloudDev = id => store.profiles.find(x => x.id === str(id, 60) && x.kind === 'cloud');
handle('cloud:apps', id => { const p = cloudDev(id); return p ? { ...deviceApps(p), defaults: capps.DEFAULT_KEYS.length } : null; });
handle('cloud:appset', (id, op, a, b) => { const p = cloudDev(id); return p ? appsMutate(p, str(op, 20), str(a, 300), str(b, 300)) : false; });

// The device's own home screen and Tab Nest Store are local pages; only they (and only inside a cloud device) may use these calls.
const DEV_PAGES = ['clouddevice.html', 'cloudstore.html', 'cloudreal.html'].map(f => pathToFileURL(path.join(UI_DIR, f)).href);
function devCaller(e) {
  try {
    const t = [...tabs.values()].find(t => t.cloud && !t.view.webContents.isDestroyed() && t.view.webContents === e.sender);
    if (!t || !e.senderFrame || e.senderFrame !== e.sender.mainFrame) return null;
    const u = e.senderFrame.url || '';
    if (!DEV_PAGES.some(pg => u === pg || u.startsWith(pg + '?') || u.startsWith(pg + '#'))) return null;
    const p = store.profiles.find(x => x.id === t.profileId && x.kind === 'cloud');
    return p ? { t, p } : null;
  } catch { return null; }
}
const dev = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { const c = devCaller(e); if (!c) throw new Error('Forbidden'); return fn(c, ...a); });
const storeUrl = p => isReal(p) ? realUrl() : pathToFileURL(path.join(UI_DIR, 'cloudstore.html')).href + '?' + new URLSearchParams({ n: p.name, k: p.cloud ? p.cloud.preset : 'android', c: p.color }).toString();
dev('cdev:state', ({ t, p }) => { t.view.webContents.setUserAgent(p.ua || DEFAULT_UA); return { ...deviceApps(p), defaults: capps.DEFAULT_KEYS.length }; });
dev('cdev:real', async ({ p }, op, id) => {
  if (!isReal(p) || !real) return { apps: [] };
  const win = p.cloud.preset === 'windows';
  try { return op === 'state' ? await real.state(p.id, win) : await real.act(p.id, win, str(op, 10), str(id, 80)); }
  catch (e) { return op === 'state' ? { error: 'চেক করা যায়নি', apps: [] } : 'কাজটা হয়নি: ' + str(e.message, 120); }
});
dev('cdev:clone', (_c, pkg, count) => cloneApps(pkg, count));
dev('cdev:install', ({ p }, k) => appsMutate(p, 'install', str(k, 80)));
dev('cdev:uninstall', ({ p }, k) => appsMutate(p, 'uninstall', str(k, 80)));
dev('cdev:import', ({ p }, n, u) => appsMutate(p, 'import', str(n, 30), str(u, 300)));
dev('cdev:go', ({ t, p }, where) => { const wc = t.view.webContents; wc.setUserAgent(p.ua || DEFAULT_UA); wc.loadURL(where === 'store' ? storeUrl(p) : cloudHomeUrl(p)).catch(() => {}); });
// Chrome and Chrome Beta icons: the page opens under that browser's identity (the other channel's number, same phone)
function appBrowserUA(p, which) {
  const preset = p.cloud.preset, beta = which === 'chromebeta', own = p.ua || '';
  if (/Chrome\//.test(own) && !/Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS|Version\/[\d.]+ Mobile/.test(own)) return uagen.asChannel(own, beta);
  const ios = preset === 'iphone' || preset === 'ipad';
  return makeCloudUA(preset, ios ? 'chrome' : which, devcat.byId(p.cloud.catalogId)) || own;
}
dev('cdev:browser', ({ t, p }, which, url) => {
  url = str(url, 500);
  if (!isWeb(url)) url = 'https://www.google.com/';
  const wc = t.view.webContents;
  wc.setUserAgent(appBrowserUA(p, which === 'chromebeta' ? 'chromebeta' : 'chrome'));
  wc.loadURL(url).catch(() => {});
});

handle('tab:new', url => { const cur = tabs.get(activeTabByProfile[activeProfileId]); (url ? openTab : (pid, _u, o) => openStartTabs(pid, o))(activeProfileId, url ? normalize(url) : null, { external: true, device: cur && !cur.app ? cur.device : undefined }); });
handle('app:open', (key, pid) => openApp(store.profiles.some(p => p.id === pid) ? pid : activeProfileId, String(key)));
handle('apps:closeAll', () => { for (const t of [...tabs.values()]) if (t.embed) destroyTab(t); activeAppTabId = null; refreshViews(); push(); });
// Show one open app (or the app list when id is empty).
handle('app:show', id => {
  const t = typeof id === 'string' ? tabs.get(id) : null;
  activeAppTabId = t && t.embed ? t.id : null;
  mode = 'app'; refreshViews(); push();
});
// Buttons of the bar above an open app.
handle('app:ctl', (action, arg) => {
  const t = tabs.get(activeAppTabId);
  if (!t || !t.embed) return;
  const wc = t.view.webContents, nh = wc.navigationHistory;
  if (action === 'back') { if (nh.canGoBack()) nh.goBack(); }
  else if (action === 'forward') { if (nh.canGoForward()) nh.goForward(); }
  else if (action === 'reload') wc.reload();
  else if (action === 'stop') wc.stop();
  else if (action === 'home') wc.loadURL(t.appHome).catch(() => {});
  else if (action === 'zoom') wc.setZoomFactor(Math.min(2, Math.max(0.5, Math.round((arg === 'in' ? wc.getZoomFactor() + 0.1 : arg === 'out' ? wc.getZoomFactor() - 0.1 : 1) * 10) / 10)));
  else if (action === 'mute') wc.setAudioMuted(!wc.isAudioMuted());
  else if (action === 'device') { if (!t.wide && ['auto', 'android', 'iphone', 'desktop'].includes(arg)) { t.appDev = arg; applyAppDevice(t, true); } }
  else if (action === 'close') { destroyTab(t); refreshViews(); }
  push();
});
// Search suggestions for the Web page (fetched here because the app page itself may not reach the network).
handle('suggest', async (q, key) => {
  q = str(q, 200).trim();
  const e = ENGINES[Object.hasOwn(ENGINES, key) ? key : engineKey()];
  if (!q || !e.suggest) return [];
  try {
    const r = await Promise.race([net.fetch(e.suggest + encodeURIComponent(q), { headers: { 'User-Agent': DEFAULT_UA } }), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 3000))]);
    if (!r.ok) return [];
    const j = await r.json();
    return (Array.isArray(j) && Array.isArray(j[1]) ? j[1] : []).filter(s => typeof s === 'string').slice(0, 8).map(s => s.slice(0, 120));
  } catch { return []; }
});
handle('tab:close', id => closeTab(id));
handle('tab:select', id => { const t = tabs.get(id); if (!t || t.profileId !== activeProfileId) return; if (t.win && !t.win.isDestroyed()) { if (t.win.isMinimized()) t.win.restore(); t.win.show(); t.win.focus(); } else showTab(id); });
handle('tab:go', (id, input) => { const t = tabs.get(id), u = normalize(input); if (t && u) t.view.webContents.loadURL(u).catch(() => {}); });
handle('tab:device', (id, m) => { const t = tabs.get(id); if (t && Object.hasOwn(DEVICES, m)) setDevice(t, m); });
handle('nav', action => {
  const t = tabs.get(activeTabByProfile[activeProfileId]); if (!t) return;
  const wc = t.view.webContents;
  if (action === 'back') wc.navigationHistory.goBack();
  else if (action === 'forward') wc.navigationHistory.goForward();
  else if (action === 'reload') wc.reload();
});
handle('history:list', pid => (store.history[pid] || []).slice(0, 50));
handle('clear', async (target, what) => { if (['history', 'logins', 'everything'].includes(what)) await clearTarget(target, what); });
handle('clear:site', async id => {
  const t = tabs.get(id);
  if (!t || !isWeb(t.url)) return false;
  const origin = new URL(t.url).origin, pid = t.profileId;
  try { await getSession(pid).clearStorageData({ origin }); } catch {}
  store.history[pid] = (store.history[pid] || []).filter(h => { try { return new URL(h.url).origin !== origin; } catch { return true; } });
  saveNow(); t.view.webContents.reload();
  return true;
});
handle('settings:set', (key, val) => {
  if (key === 'clearOnExit') { store.settings.clearOnExit = !!val; saveNow(); push(); }
  else if (key === 'engine') { if (Object.hasOwn(ENGINES, val)) { store.settings.engine = val; saveNow(); push(); } }
  else if (key === 'appDevice') { store.settings.appDevice = ['android', 'iphone', 'desktop'].includes(val) ? val : 'auto'; saveNow(); push(); }
  else if (key === 'openMode') { store.settings.openMode = val === 'app' ? 'app' : 'web'; saveNow(); push(); }
  else if (key === 'httpsOnly' || key === 'blockTrackers' || key === 'webrtcProtect' || key === 'strictReferrer' || key === 'riskyWarn') { store.settings[key] = !!val; saveNow(); push(); }
  else if (key === 'secureDns') { store.settings.secureDns = !!val; applyDns(); saveNow(); push(); }
  else if (key === 'autoLock') { store.settings.autoLock = [5, 15, 30].includes(val) ? val : 0; saveNow(); push(); }
  else if (key === 'gpu') { store.settings.gpu = !!val; try { fs.unlinkSync(GPU_FLAG); } catch {} try { fs.writeFileSync(PREFS_FILE, JSON.stringify({ gpu: !!val })); } catch {} saveNow(); push(); }
});
handle('update:check', () => checkUpdates(true));
handle('update:install', () => { if (autoUpdater && upd.state === 'ready') autoUpdater.quitAndInstall(); });
handle('update:open', () => shell.openExternal(RELEASES_URL));
handle('play:add', (pid, urls, feed) => {
  if (!store.profiles.some(p => p.id === pid)) return { added: 0, error: 'account' };
  if ([...play.tiles.values()].some(t => !t.app) && play.profileId !== pid) return { added: 0, error: 'mismatch' };
  play.profileId = pid;
  let added = 0, skipped = 0;
  for (const raw of (Array.isArray(urls) ? urls : []).slice(0, LIST_MAX)) {
    if (play.tiles.size >= LIST_MAX) break;
    const line = str(raw, 2000), found = /https?:\/\/[^\s"'<>]+/i.exec(line); // a pasted line may contain extra words
    const u = normalize(found ? found[0] : line);
    if (!u || isSearchUrl(u)) continue;
    addTile(pid, u); added++; // the same link can be added again and again, each gets its own window
  }
  if (!play.tiles.size) play.profileId = null;
  push();
  return { added, skipped, full: play.tiles.size >= LIST_MAX };
});
handle('play:addApp', async (urls, pkg) => {
  if (!real) return { error: 'wait' };
  if (!(await real.phone.defaultAvd())) return { error: 'setup', setup: real.phone.setup() };
  pkg = str(pkg, 200);
  if (!pkg) return { error: 'pick' }; // an app must be chosen: only that app opens the links
  if (!real.phone.canClone(pkg)) return { error: 'nosaved' };
  let added = 0;
  for (const raw of (Array.isArray(urls) ? urls : []).slice(0, LIST_MAX)) {
    if (play.tiles.size >= LIST_MAX) break;
    const line = str(raw, 2000), found = /https?:\/\/[^\s"'<>]+/i.exec(line);
    const u = found ? found[0] : '';
    if (!u) continue;
    addAppTile(u, pkg); added++;
  }
  push();
  return { added, skipped: 0, full: play.tiles.size >= LIST_MAX };
});
handle('phone:remove', id => real ? real.phone.remove(str(id, 200)) : false);
handle('phone:setup', () => real ? real.phone.setupStatus() : null);
handle('phone:apps', () => real ? real.phone.apps() : []);
// Cloner: each copy of an app is its own phone window ("WhatsApp 1", "WhatsApp 2" ...), logged out, kept until it is deleted.
async function cloneApps(pkg, count) {
  if (!real) return { error: 'wait' };
  if (!(await real.phone.defaultAvd())) return { error: 'setup', setup: real.phone.setup() };
  pkg = str(pkg, 200);
  if (!real.phone.canClone(pkg)) return { error: 'nosaved' }; // download the app once in the main phone first
  const made = [];
  for (let i = 0, n = Math.max(1, Math.min(10, Number(count) | 0 || 1)); i < n; i++) {
    const c = await real.phone.cloneApp(pkg).catch(() => null);
    if (!c) break;
    made.push(c.label); openPhoneWindow(c.avd, '', c.pkg, c.label);
  }
  return made.length ? { ok: true, made } : { error: 'fail' };
}
handle('phone:clone', (pkg, count) => cloneApps(pkg, count));
handle('phone:clones', () => real ? real.phone.clones() : []);
function cloneOpen(id) {
  const c = real && real.phone.cloneGet(str(id, 120)); if (!c) return false;
  const open = [...phoneWins].find(w => !w.isDestroyed() && w.tnAvd === c.avd);
  if (open) { if (open.isMinimized()) open.restore(); open.focus(); return true; }
  openPhoneWindow(c.avd, '', c.pkg, c.label); return true;
}
async function cloneDelete(id) {
  const c = real && real.phone.cloneGet(str(id, 120)); if (!c) return false;
  for (const w of [...phoneWins]) if (w.tnAvd === c.avd && !w.isDestroyed()) w.destroy();
  return real.phone.deleteClone(c.id);
}
handle('phone:cloneOpen', id => cloneOpen(id));
handle('phone:cloneDelete', id => cloneDelete(id));
handle('phone:open', async (pkg, clone) => {
  if (clone) return cloneApps(pkg, 1);
  if (!real) return { error: 'wait' };
  const avd = await real.phone.defaultAvd();
  if (!avd) return { error: 'setup', setup: real.phone.setup() };
  const known = real.phone.apps().find(x => x.id === pkg);
  if (known && known.fixed && !known.saved) return (openPhoneWindow(avd, 'market://details?id=' + known.id, '', known.name), { ok: true }); // not downloaded yet: opens its Play Store page
  openPhoneWindow(avd, '', str(pkg, 200), known ? known.name : 'Phone');
  return { ok: true };
});
// The phone screen page (window or video tile): only pages Tab Nest itself made may use these.
const phoneSender = e => /phoneview\.html/.test(e.sender.getURL());
const phoneSerial = new Map();
ipcMain.handle('phoneview:start', async (e, avd, url, pkg, via) => {
  if (!phoneSender(e) || !real) throw new Error('Forbidden');
  if (!avd) avd = await real.phone.defaultAvd();
  if (!avd || real.phone.missing().length) { real.phone.setup(); throw new Error('setup'); }
  const s = await real.phone.ensure(avd);
  phoneSerial.set(s, avd);
  (async () => { // saved apps come into this phone by themselves; the link / app opens as soon as it can
    try {
      await real.phone.fill(s);
      if (pkg) { for (let i = 0; i < 80 && !(await real.phone.installed(s, pkg)); i++) { if (i % 10 === 0) await real.phone.getApp(avd, pkg).catch(() => {}); await sleep(3000); } await real.phone.launch(s, pkg); }
      else if (url) {
        via = typeof via === 'string' && /^[\w.]+$/.test(via) ? via : '';
        if (via) for (let i = 0; i < 80 && !(await real.phone.installed(s, via)); i++) { if (i % 10 === 0) await real.phone.getApp(avd, via).catch(() => {}); await sleep(3000); }
        await real.phone.open(s, url, via);
      }
    } catch {}
  })();
  return { id: s };
});
ipcMain.handle('phoneview:status', e => { if (!phoneSender(e) || !real) throw new Error('Forbidden'); return real.phone.setupStatus(); });
ipcMain.handle('phoneview:frame', async (e, id) => { if (!phoneSender(e) || !real || !phoneSerial.has(id)) throw new Error('Forbidden'); return real.phone.frame(id); });
ipcMain.handle('phoneview:input', async (e, id, kind, a) => {
  if (!phoneSender(e) || !real || !phoneSerial.has(id)) throw new Error('Forbidden');
  const n = v => Number(v) || 0;
  if (kind === 'tap') await real.phone.tap(id, n(a.x), n(a.y));
  else if (kind === 'swipe') await real.phone.swipe(id, n(a.x1), n(a.y1), n(a.x2), n(a.y2), n(a.ms));
  else if (kind === 'key') await real.phone.key(id, n(a.code));
  else if (kind === 'text') await real.phone.text(id, str(a.t, 200));
});
// Every phone comes out of Tab Nest as its own window (like separate real phones on the desktop) and they line up side by side.
const phoneWins = new Set();
let phoneNo = 0;
function openPhoneWindow(avd, url, pkg, label, dev) {
  // The phone keeps its real shape (720x1600, like a Pixel) at a steady size; the side panel sits beside it.
  const wa = screen.getPrimaryDisplay().workArea, dispH = Math.max(480, Math.min(wa.height - 130, 860)), dispW = Math.round(dispH * 0.45);
  const cw = dispW + 66, ch = dispH + 62, ww = cw + 16;
  const per = Math.max(1, Math.floor(wa.width / (ww + 6))), slot = phoneWins.size % per, row = Math.floor(phoneWins.size / per) % 3;
  const no = ++phoneNo, title = `#${no} Tabnest Phone | ${label || 'Phone'}`;
  const w = new BrowserWindow({ x: wa.x + 4 + slot * (ww + 6), y: wa.y + 6 + row * 30, width: cw, height: ch, useContentSize: true, title, autoHideMenuBar: true, backgroundColor: '#0b0f17', webPreferences: { ...SAFE, preload: path.join(__dirname, 'phone-preload.js') } });
  try { w.setAspectRatio(0.45, { width: 66, height: 62 }); w.setMinimumSize(300, 520); } catch {}
  w.setMenuBarVisibility(false);
  w.tnAvd = avd; w.tnDev = dev || '';
  phoneWins.add(w);
  w.on('closed', () => {
    phoneWins.delete(w);
    if (real && /^Tabnest_Clone_/.test(avd) && ![...phoneWins].some(x => x.tnAvd === avd)) real.phone.stopAvd(avd).catch(() => {}); // frees RAM; logins and chats stay saved
  });
  w.loadFile(path.join(__dirname, 'phoneview.html'), { query: { avd, url: url || '', pkg: pkg || '', title } }).catch(() => {});
}
ipcMain.handle('phoneview:store', async (e, id) => { if (!phoneSender(e) || !real || !phoneSerial.has(id)) throw new Error('Forbidden'); return real.phone.storeApps(phoneSerial.get(id)); });
ipcMain.handle('phoneview:get', async (e, id, pkg) => { if (!phoneSender(e) || !real || !phoneSerial.has(id)) throw new Error('Forbidden'); return real.phone.getApp(phoneSerial.get(id), str(pkg, 200)); });
ipcMain.handle('phoneview:launch', async (e, id, pkg) => { if (!phoneSender(e) || !real || !phoneSerial.has(id)) throw new Error('Forbidden'); await real.phone.launch(id, str(pkg, 200)); return true; });
ipcMain.handle('phoneview:storeweb', async (e, id) => { if (!phoneSender(e) || !real || !phoneSerial.has(id)) throw new Error('Forbidden'); const u = real.phone.storeWebUrl(phoneSerial.get(id)); if (u) await real.phone.open(id, u); return !!u; });
ipcMain.handle('phoneview:apps', e => { if (!phoneSender(e) || !real) throw new Error('Forbidden'); return real.phone.apps().filter(a => real.phone.canClone(a.id)); });
ipcMain.handle('phoneview:clones', e => { if (!phoneSender(e) || !real) throw new Error('Forbidden'); return real.phone.clones(); });
ipcMain.handle('phoneview:clone', (e, pkg, count) => { if (!phoneSender(e)) throw new Error('Forbidden'); return cloneApps(pkg, count); });
ipcMain.handle('phoneview:cloneopen', (e, id) => { if (!phoneSender(e)) throw new Error('Forbidden'); return cloneOpen(id); });
ipcMain.handle('phoneview:clonedel', (e, id) => { if (!phoneSender(e)) throw new Error('Forbidden'); return cloneDelete(id); });
ipcMain.handle('phoneview:top', e => { if (!phoneSender(e)) throw new Error('Forbidden'); const w = BrowserWindow.fromWebContents(e.sender); if (!w || w.isDestroyed()) return false; w.setAlwaysOnTop(!w.isAlwaysOnTop()); return w.isAlwaysOnTop(); });
ipcMain.handle('phoneview:popout', (e, avd, label) => { if (!phoneSender(e)) throw new Error('Forbidden'); openPhoneWindow(str(avd, 80), '', '', str(label, 80)); return true; });
handle('play:remove', id => { const t = play.tiles.get(id); if (t) { if (play.focusId === t.id) play.focusId = null; destroyTile(t); if (!play.tiles.size) { play.profileId = null; setAuto(0); } push(); } });
handle('play:clear', () => { clearPlay(); push(); });
handle('play:layout', rects => {
  if (!Array.isArray(rects)) return;
  let loaded = false;
  for (const r of rects) {
    const t = r && play.tiles.get(r.id);
    if (!t) continue;
    const rect = { x: Math.round(+r.x) || 0, y: Math.round(+r.y) || 0, width: Math.max(0, Math.round(+r.w) || 0), height: Math.max(0, Math.round(+r.h) || 0) };
    const resized = !t.rect || t.rect.width !== rect.width || t.rect.height !== rect.height;
    t.rect = rect;
    if (rect.width > 20 && rect.height > 20 && mode === 'play') {
      t.seen = Date.now();
      if (!t.view) { loadTile(t); loaded = true; continue; }
    }
    if (t.view && resized && play.mobile) tileDevice(t, false);
  }
  trimTiles();
  refreshViews();
  if (loaded) push();
});
handle('play:mobile', on => { play.mobile = !!on; for (const t of liveTiles()) tileDevice(t, true); push(); });
handle('play:ctl', (action, ids) => playCtl(String(action), ids));
handle('play:focus', id => { focusTile(typeof id === 'string' ? id : null); });
// Fix a wrong video: open another link in one tile, or step back / forward inside it.
handle('play:go', (id, input) => {
  const t = play.tiles.get(String(id)), u = normalize(str(input, 2000).trim());
  if (!t || !u || !isWeb(u)) return false;
  t.url = u; t.title = '';
  if (t.view) loadWhenReady(t.view.webContents, t.profileId, u);
  push(); return true;
});
handle('play:nav', (id, dir) => {
  const t = play.tiles.get(String(id)); if (!t || !t.view) return false;
  const nh = t.view.webContents.navigationHistory;
  if (dir === 'back' && nh.canGoBack()) nh.goBack(); else if (dir === 'forward' && nh.canGoForward()) nh.goForward(); else return false;
  return true;
});
handle('panel:open', () => openPanel());
handle('link:list', () => Promise.all(store.profiles.filter(p => Object.hasOwn(LOGIN, p.type)).map(async p => {
  const l = LOGIN[p.type];
  const found = await getSession(p.id).cookies.get({ url: l.site, name: l.cookie }).catch(() => []);
  return { id: p.id, name: p.name, type: p.type, color: p.color, signedIn: found.length > 0 };
})));
handle('link:add', (type, name) => {
  name = str(name, 24).trim();
  if (!Object.hasOwn(LOGIN, type) || !name) return 'name';
  const p = { id: crypto.randomUUID(), name, color: '#6f8cff', type, ua: '', lang: 'en-US,en;q=0.9', notes: '', vpnId: '', proxy: null, kind: 'linked' };
  store.profiles.push(p); saveNow(); push(); openLogin(p);
  return 'ok';
});
handle('play:account', (name, type) => {
  name = str(name, 24).trim();
  if (!name) return null;
  const p = sanitizeProfile({ id: crypto.randomUUID(), name, color: '#6f8cff', type: Object.hasOwn(PLATFORMS, type) ? type : 'other', ua: '', lang: 'en-US,en;q=0.9', notes: 'Play Video only', vpnId: '', proxy: null, kind: 'play' });
  store.profiles.push(p); saveNow(); push();
  return { id: p.id };
});
handle('link:login', id => { const p = store.profiles.find(p => p.id === id); if (p && Object.hasOwn(LOGIN, p.type)) openLogin(p); });
handle('link:logout', async id => { if (store.profiles.some(p => p.id === id)) await clearProfile(id, 'logins'); });

/* ---------- email login: every email keeps its own Google login, and can open other accounts with "Continue with Google" ---------- */
const GOOGLE_SIGNIN = 'https://accounts.google.com/signin/v2/identifier?service=mail&flowName=GlifWebSignIn&flowEntry=ServiceLogin&Email=';
const emailProfile = e => store.profiles.find(p => p.id === e.profileId);
// Types the saved email and password into Google's own sign-in page (the page is the real one; nothing is sent anywhere else).
function autofillGoogle(wc, email, pass) {
  let tries = 0, sentEmail = false, sentPass = false;
  const script = (doEmail, doPass) => `(()=>{const E=${JSON.stringify(email)},P=${JSON.stringify(pass)};
    const vis=e=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
    const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};
    const press=sel=>{const b=document.querySelector(sel+' button')||document.querySelector(sel);if(b)b.click()};
    const pw=document.querySelector('input[type=password]:not([aria-hidden=true])');
    if(${doPass}&&vis(pw)&&P){set(pw,P);setTimeout(()=>press('#passwordNext'),300);return 'pass'}
    const em=document.querySelector('input[type=email]');
    if(${doEmail}&&vis(em)){if(!em.value)set(em,E);setTimeout(()=>press('#identifierNext'),300);return 'email'}
    return 'none'})()`;
  const tick = async () => {
    if (sentPass || wc.isDestroyed() || ++tries > 60) return;
    try {
      const r = await wc.executeJavaScript(script(!sentEmail, true), true);
      if (r === 'email') { sentEmail = true; }
      else if (r === 'pass') { sentPass = true; return; }
    } catch {}
    setTimeout(tick, 1500);
  };
  setTimeout(tick, 2000);
}
function openEmailLogin(e) {
  const p = emailProfile(e);
  if (!p) return false;
  openTab(p.id, GOOGLE_SIGNIN + encodeURIComponent(e.email), { external: true });
  const t = [...tabs.values()].filter(t => t.profileId === p.id && t.win).pop();
  if (t && e.pass) autofillGoogle(t.view.webContents, e.email, decPass(e.pass));
  return true;
}
// A new account gets a copy of the Google login, so its own "Continue with Google" button works at once.
async function cloneGoogleLogin(fromPid, toPid) {
  const from = getSession(fromPid).cookies, to = getSession(toPid).cookies;
  let n = 0;
  for (const domain of ['google.com', 'youtube.com']) {
    for (const c of await from.get({ domain }).catch(() => [])) {
      try {
        const host = c.domain.replace(/^\./, '');
        await to.set({ url: `https://${host}${c.path || '/'}`, name: c.name, value: c.value, domain: c.domain.startsWith('.') ? c.domain : undefined, path: c.path || '/',
          secure: c.secure, httpOnly: c.httpOnly, expirationDate: c.expirationDate, sameSite: c.sameSite });
        n++;
      } catch {}
    }
  }
  return n;
}
const LOGIN_DOMAINS = { google: ['google.com', 'youtube.com', 'gmail.com'], youtube: ['google.com', 'youtube.com'], facebook: ['facebook.com', 'fb.com', 'messenger.com'], instagram: ['instagram.com', 'facebook.com'],
  tiktok: ['tiktok.com', 'tiktokv.com', 'tiktokcdn.com'], x: ['x.com', 'twitter.com'], linkedin: ['linkedin.com'] };
// Copies the logins of a logged-in account into another account, so one login can be used everywhere.
async function cloneLogin(fromPid, toPid, type) {
  if (fromPid === toPid) return 0;
  const from = getSession(fromPid).cookies, to = getSession(toPid).cookies;
  let n = 0;
  for (const domain of LOGIN_DOMAINS[type] || []) {
    for (const c of await from.get({ domain }).catch(() => [])) {
      try {
        const host = c.domain.replace(/^\./, '');
        await to.set({ url: `https://${host}${c.path || '/'}`, name: c.name, value: c.value, domain: c.hostOnly ? undefined : c.domain, path: c.path || '/',
          secure: c.secure, httpOnly: c.httpOnly, expirationDate: c.expirationDate, sameSite: c.sameSite });
        n++;
      } catch {}
    }
  }
  if (n) { for (const t of tabs.values()) if (t.profileId === toPid) { try { t.view.webContents.reload(); } catch {} } for (const t of liveTiles()) if (t.profileId === toPid) { try { t.view.webContents.reload(); } catch {} } }
  return n;
}
handle('link:apply', async (srcId, dstId) => {
  const src = store.profiles.find(p => p.id === srcId), dst = store.profiles.find(p => p.id === dstId);
  if (!src || !dst || !Object.hasOwn(LOGIN, src.type)) return 'bad';
  return (await cloneLogin(src.id, dst.id, src.type)) ? 'ok' : 'none';
});
handle('email:apply', async (id, dstId) => {
  const e = store.emails.find(x => x.id === id), src = e && emailProfile(e), dst = store.profiles.find(p => p.id === dstId);
  if (!src || !dst) return 'bad';
  return (await cloneLogin(src.id, dst.id, 'google')) ? 'ok' : 'none';
});
handle('email:list', () => Promise.all(store.emails.map(async e => {
  const p = emailProfile(e);
  const signedIn = p ? (await getSession(p.id).cookies.get({ url: 'https://www.google.com', name: 'SAPISID' }).catch(() => [])).length > 0 : false;
  return { id: e.id, email: e.email, hasPass: !!e.pass, signedIn, hasProfile: !!p, profileId: e.profileId };
})));
handle('email:add', (email, pass) => {
  email = str(email, 120).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'bad';
  if (store.emails.some(e => e.email === email)) return 'dup';
  const p = { id: crypto.randomUUID(), name: email.slice(0, 24), color: '#ea4335', type: 'google', ua: '', lang: 'en-US,en;q=0.9', notes: 'Email login', vpnId: '', proxy: null, kind: 'email' };
  store.profiles.push(p);
  const e = { id: crypto.randomUUID(), email, pass: encPass(str(pass, 200)), profileId: p.id };
  store.emails.push(e); saveNow(); push();
  openEmailLogin(e);
  return 'ok';
});
handle('email:login', id => { const e = store.emails.find(e => e.id === id); if (!e) return false; if (!emailProfile(e)) return 'gone'; return openEmailLogin(e); });
handle('email:pass', (id, pass) => { const e = store.emails.find(e => e.id === id); if (!e) return false; e.pass = encPass(str(pass, 200)); saveNow(); return true; });
// platform: tiktok, facebook, instagram, youtube, x, linkedin
handle('email:account', async (id, platform, name) => {
  const e = store.emails.find(e => e.id === id), src = e && emailProfile(e);
  platform = str(platform, 20); name = str(name, 24).trim();
  if (!src || !Object.hasOwn(LOGIN, platform) || platform === 'google') return 'bad';
  const p = { id: crypto.randomUUID(), name: name || `${e.email.split('@')[0]} ${platform}`.slice(0, 24), color: '#6f8cff', type: platform, ua: '', lang: 'en-US,en;q=0.9', notes: `From ${e.email}`, vpnId: '', proxy: null };
  store.profiles.push(p); saveNow(); push();
  await cloneGoogleLogin(src.id, p.id);
  openLogin(p);
  return 'ok';
});
handle('email:remove', (id, alsoAccount) => {
  const e = store.emails.find(e => e.id === id); if (!e) return false;
  store.emails = store.emails.filter(x => x.id !== id);
  if (alsoAccount && emailProfile(e)) deleteProfile(e.profileId); else saveNow();
  return true;
});
handle('ext:add', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose an unpacked extension folder', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return '';
  const p = r.filePaths[0];
  if (!fs.existsSync(path.join(p, 'manifest.json')) || store.extensions.includes(p)) return 'invalid';
  store.extensions.push(p); saveNow();
  for (const id of configured) (x => x.extensions || x)(session.fromPartition(`persist:profile-${id}`)).loadExtension(p, { allowFileAccess: true }).catch(() => {});
  push(); return 'ok';
});
handle('ext:remove', p => { store.extensions = store.extensions.filter(x => x !== p); saveNow(); push(); });

// Toolbar of a separate tab window
const twTab = e => locked ? undefined : [...tabs.values()].find(t => t.win && !t.win.isDestroyed() && t.win.webContents === e.sender);
/* ---------- own apps and bookmarks ---------- */
handle('app:save', async d => {
  const name = str(d && d.name, 24).trim();
  let url = str(d && d.url, 500).trim();
  if (url && !/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
  if (!name) return 'name';
  if (!isWeb(url)) return 'url';
  if (store.apps.length >= 100) return 'full';
  const cfg = await readProxy(d.proxy);
  if (cfg && cfg.error) return cfg.error;
  let pid = '';
  if (cfg || serverById(d.vpnId)) { // its own connection needs its own storage: a separate account
    pid = crypto.randomUUID();
    store.profiles.push({ id: pid, name, color: '#b36bff', type: 'other', ua: '', lang: '', notes: 'Made for an app', vpnId: cfg ? '' : d.vpnId,
      proxy: cfg ? { server: cfg.server, user: cfg.user, pass: cfg.user ? encPass(cfg.pass || '') : '' } : null });
  }
  store.apps.push({ id: 'c_' + crypto.randomUUID(), name, url, view: d.view === 'desktop' ? 'desktop' : 'phone', pid });
  saveNow(); push(); return 'ok';
});
handle('app:remove', id => { removeApp(id); saveNow(); push(); });
function toggleBookmark(tabId) {
  const t = tabs.get(tabId);
  if (locked || !t || !isWeb(t.url)) return;
  const i = store.bookmarks.findIndex(b => b.url === t.url);
  if (i >= 0) store.bookmarks.splice(i, 1); else store.bookmarks.unshift({ title: str(t.title || t.url, 100), url: t.url });
  if (store.bookmarks.length > 200) store.bookmarks.length = 200;
  saveNow(); touch(t);
}
handle('bookmark:toggle', id => toggleBookmark(id));
handle('bookmark:remove', url => { removeBookmark(url); saveNow(); push(); });
handle('history:remove', (pid, url) => { removeHistory(str(pid, 60), str(url, 4000)); saveNow(); push(); });
handle('trash:list', () => store.trash.map(t => ({ id: t.id, kind: t.kind, name: t.name, time: t.time })));
handle('trash:restore', id => { const r = restore(id); saveNow(); push(); return r; });
handle('trash:purge', async id => { await purge(str(id, 60)); push(); });
handle('data:binAll', async () => {
  for (const p of [...store.profiles]) deleteProfile(p.id);
  for (const a of [...store.apps]) removeApp(a.id);
  for (const b of [...store.bookmarks]) removeBookmark(b.url);
  for (const v of [...store.vpn.servers]) await removeServer(v.id);
  saveNow(); push();
});
handle('downloads:list', () => downloads.map(d => ({ id: d.id, name: d.name, state: d.state })));
handle('downloads:show', id => { const d = downloads.find(d => d.id === id); if (d && d.path) shell.showItemInFolder(d.path); });

/* ---------- VPN (proxy) servers ---------- */
async function reconnect() {
  await Promise.all([...configured].map(applyNetwork));
  await setSessionProxy(session.defaultSession, activeVpn()).catch(() => {});
  for (const t of [...tabs.values(), ...liveTiles()]) { guardWebRTC(t.view.webContents, t.profileId); t.view.webContents.reload(); }
}
handle('vpn:save', async d => {
  const cfg = await readProxy(d && d.proxy);
  if (!cfg) return 'server';
  if (cfg.error) return cfg.error;
  if (store.vpn.servers.length >= 100) return 'full';
  store.vpn.servers.push({ id: crypto.randomUUID(), name: str(d.name, 24).trim() || cfg.server.replace(/^\w+:\/\//, ''), server: cfg.server, user: cfg.user, pass: cfg.user ? encPass(cfg.pass || '') : '' });
  saveNow(); push(); return 'ok';
});
handle('vpn:remove', async id => { await removeServer(id); saveNow(); push(); });
handle('vpn:connect', async id => {
  store.vpn.active = store.vpn.servers.some(v => v.id === id) ? id : '';
  saveNow(); await reconnect(); push();
});
// Which user and password a proxy challenge needs. The page asking decides which account it is.
function proxyCreds(host, port, wc) {
  const local = relayAuth.get(`${host}:${port}`);
  if (local) return local;
  const matches = x => x && x.user && x.server.toLowerCase().endsWith(`${host}:${port}`.toLowerCase());
  const owner = wc && [...tabs.values(), ...liveTiles()].find(t => t.view.webContents === wc);
  const found = owner ? [proxyFor(owner.profileId)].find(matches) : [...store.profiles.map(p => p.proxy), ...store.vpn.servers].find(matches);
  return found ? { user: found.user, pass: decPass(found.pass) } : null;
}
// Reads IP and country from a public trace page through the given session.
function trace(ses, creds) {
  return new Promise(resolve => {
    const req = net.request({ url: 'https://www.cloudflare.com/cdn-cgi/trace', session: ses, useSessionCookies: false, cache: 'no-store' });
    const timer = setTimeout(() => { resolve(null); req.abort(); }, 12000);
    const done = v => { clearTimeout(timer); resolve(v); };
    let tried = false;
    req.on('login', (info, cb) => { const c = !tried && creds(info.host, info.port); tried = true; if (c) cb(c.user, c.pass); else cb(); });
    req.on('error', () => done(null));
    req.on('response', res => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => { const ip = /^ip=(.+)$/m.exec(body), loc = /^loc=([A-Z]{2})$/m.exec(body); done(ip ? { ip: ip[1].trim(), country: loc ? loc[1] : '' } : null); });
    });
    req.end();
  });
}
let testNo = 0;
async function testProxy(server, user, pass) {
  const ses = session.fromPartition(`proxy-test-${++testNo}`); // memory only, no cookies of any account
  const start = Date.now();
  try {
    const c = await usable({ server, user, pass });
    await ses.setProxy({ proxyRules: c.server });
    const r = await trace(ses, () => (c.user ? c : null));
    return r ? { ...r, ms: Date.now() - start, server } : null;
  } catch { return null; }
}
// input = { type: 'auto'|'http'|..., line, user, pass, id (saved account) }.
// Returns null (no proxy), { error } or { server, user, pass, info }. pass null = keep the saved one.
async function readProxy(input, mustTest) {
  if (!input || !String(input.line || '').trim()) return null;
  const p = proxy.parse(input.line);
  if (!p) return { error: 'proxy' };
  let user = p.user || str(input.user, 100), pass = p.user ? p.pass : str(input.pass, 200) || null;
  const chosen = p.type || (proxy.TYPES.includes(input.type) ? input.type : '');
  const server = type => `${type}://${p.host}:${p.port}`;
  if (chosen && !mustTest) return { server: server(chosen), user, pass };
  const saved = store.profiles.find(x => x.id === input.id);
  const secret = pass !== null ? pass : saved && saved.proxy && saved.proxy.user === user ? decPass(saved.proxy.pass) : '';
  const types = chosen ? [chosen] : ['http', 'socks5', 'socks4', 'https'];
  try {
    const info = await Promise.any(types.map(t => testProxy(server(t), user, secret).then(r => r || Promise.reject(new Error('no')))));
    return { server: info.server, user, pass, info };
  } catch { return { error: chosen ? 'dead' : 'detect' }; }
}
handle('proxy:test', async input => {
  const r = await readProxy(input, true);
  if (!r) return { error: 'proxy' };
  return r.error ? { error: r.error } : { ...r.info, type: r.server.split(':')[0] };
});
handle('proxy:parse', line => { const p = proxy.parse(str(line, 500)); return p ? { type: p.type, line: `${p.host}:${p.port}`, user: p.user, pass: p.pass } : null; });
handle('vpn:check', async () => {
  const ses = activeProfileId ? getSession(activeProfileId) : session.defaultSession;
  if (activeProfileId) await netReady[activeProfileId];
  const px = activeProfileId ? proxyFor(activeProfileId) : activeVpn();
  return trace(ses, (h, p) => relayAuth.get(`${h}:${p}`) || (px && px.user ? { user: px.user, pass: decPass(px.pass) } : null));
});

/* ---------- app lock ---------- */
let hidden = [], wrong = 0, waitUntil = 0, lockouts = 0;
function lockNow() {
  if (!store.lock || locked) return;
  locked = true; refreshViews();
  hidden = BrowserWindow.getAllWindows().filter(w => w !== win && w.isVisible());
  for (const w of hidden) w.hide();
  setAuto(0);
  for (const t of [...tabs.values(), ...liveTiles()]) { const wc = t.view.webContents; t.wasMuted = wc.isAudioMuted(); wc.setAudioMuted(true); }
  push();
}
handle('lock:now', () => lockNow());
handle('lock:unlock', pin => {
  if (!locked) return 'ok';
  if (Date.now() < waitUntil) return 'wait:' + Math.ceil((waitUntil - Date.now()) / 1000);
  if (!sec.checkPin(str(pin, 32), store.lock)) { if (++wrong >= 5) { waitUntil = Date.now() + Math.min(900000, 30000 * 2 ** lockouts++); wrong = 0; return 'wait:' + Math.ceil((waitUntil - Date.now()) / 1000); } return 'wrong'; }
  locked = false; wrong = 0; lockouts = 0;
  for (const w of hidden) if (!w.isDestroyed()) w.showInactive();
  hidden = [];
  const first = activeProfileId || (store.profiles[0] && store.profiles[0].id);
  if (first && ![...tabs.values()].some(t => t.profileId === first && !t.win && !t.embed)) selectProfile(first);
  for (const t of tabs.values()) t.view.webContents.setAudioMuted(!!t.wasMuted);
  for (const t of liveTiles()) t.view.webContents.setAudioMuted(t.muted);
  refreshViews(); push(); return 'ok';
});
// pin '' removes the lock. The current PIN is needed to change or remove it.
handle('lock:set', (pin, old) => {
  if (store.lock && !sec.checkPin(str(old, 32), store.lock)) return 'wrong';
  pin = str(pin, 32);
  if (pin && !sec.validPin(pin)) return 'short';
  store.lock = pin ? sec.hashPin(pin) : null;
  saveNow(); push(); return 'ok';
});

ipcMain.handle('tw:state', e => { const t = twTab(e); return t ? twState(t) : null; });
ipcMain.handle('tw:go', (e, input) => { const t = twTab(e), u = normalize(input); if (t && u) t.view.webContents.loadURL(u).catch(() => {}); });
ipcMain.handle('tw:home', e => {
  const t = twTab(e); if (!t) return;
  t.view.webContents.loadURL(t.appHome || newtabUrl()).catch(() => {});
});
ipcMain.handle('tw:mute', e => { const t = twTab(e); if (!t) return; const wc = t.view.webContents; wc.setAudioMuted(!wc.isAudioMuted()); pushTW(t); });
ipcMain.handle('tw:pin', e => { const t = twTab(e); if (!t) return; t.win.setAlwaysOnTop(!t.win.isAlwaysOnTop(), 'floating'); pushTW(t); });
ipcMain.handle('tw:zoom', (e, dir) => {
  const t = twTab(e); if (!t) return;
  const wc = t.view.webContents, cur = wc.getZoomFactor();
  const next = dir === 'in' ? cur + 0.1 : dir === 'out' ? cur - 0.1 : 1;
  wc.setZoomFactor(Math.min(2, Math.max(0.5, Math.round(next * 10) / 10)));
  pushTW(t);
});
ipcMain.handle('tw:close', e => { const t = twTab(e); if (t) closeTab(t.id); });
// An App window can switch between the Android phone and the iPhone: window size, user agent and the page reload to match.
ipcMain.handle('tw:device', (e, m) => {
  const t = twTab(e);
  if (!t || !t.app || t.wide || !['android', 'iphone'].includes(m)) return;
  const d = DEVICES[m], wa = screen.getDisplayMatching(t.win.getBounds()).workArea;
  setDevice(t, m, false);
  t.win.setContentSize(Math.min(d.w, wa.width - 40), Math.min(d.h, wa.height - 40 - TAB_BAR) + TAB_BAR);
  t.emuW = 0; t.fit();
  t.view.webContents.reload();
  pushTW(t);
});
ipcMain.handle('tw:nav', (e, action) => {
  const t = twTab(e); if (!t) return;
  const wc = t.view.webContents;
  if (action === 'back') wc.navigationHistory.goBack();
  else if (action === 'forward') wc.navigationHistory.goForward();
  else if (action === 'reload') wc.reload();
  else if (action === 'stop') wc.stop();
});

/* ---------- window / lifecycle ---------- */
// Encrypted DNS: the network provider cannot read which site names are looked up.
function applyDns() {
  try { app.configureHostResolver(store.settings.secureDns ? { secureDnsMode: 'automatic', secureDnsServers: ['https://cloudflare-dns.com/dns-query', 'https://dns.google/dns-query'] } : { secureDnsMode: 'off' }); } catch (e) { logCrash('dns: ' + e); }
}
let loadTries = 0;
const listDir = d => { try { return fs.readdirSync(d).join(', '); } catch (e) { return `(cannot read: ${e.code})`; } };
// Shows a readable message instead of a blank window, and records what is inside the install folder.
function showProblem(msg) {
  const info = `${msg}\n\nApp folder: ${__dirname}\nFiles: ${listDir(__dirname)}\nVersion: ${VERSION}`;
  logCrash(info); clearTimeout(uiReadyTimer);
  if (!win || win.isDestroyed()) return;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  win.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<body style="margin:0;padding:28px;background:#0b0f17;color:#e7ecf5;font:14px Segoe UI,sans-serif"><h2 style="color:#ff8d9b">Tabnest could not start</h2><pre style="white-space:pre-wrap;color:#8a96ad">${esc(info)}</pre><p>Please send a photo of this screen.</p></body>`)).catch(() => {});
}
function loadUI() {
  const file = path.join(UI_DIR, 'index.html');
  if (!fs.existsSync(file)) return showProblem('The file index.html is missing from the installed app.');
  win.loadURL(pathToFileURL(file).href).catch(err => logCrash('loadUI: ' + err));
}
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 720, minHeight: 560, backgroundColor: '#0b0f17', title: 'Tabnest', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { ...SAFE, preload: path.join(__dirname, 'preload.js') }
  });
  win.on('resize', () => { layout(); });
  win.on('closed', () => { win = null; app.quit(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('file:')) e.preventDefault(); });
  win.webContents.on('render-process-gone', (_e, d) => { logCrash('window render-process-gone: ' + d.reason); if (win && !win.isDestroyed()) win.reload(); });
  win.webContents.on('did-start-loading', holdSplash);
  win.webContents.on('did-finish-load', () => { uiLoaded = true; logCrash('window loaded'); });
  win.webContents.on('preload-error', (_e, p, err) => logCrash('preload-error: ' + (err && err.stack || err)));
  win.webContents.on('console-message', ({ level, message: msg, lineNumber: line, sourceId: src }) => { if (level === 'error') logCrash(`renderer error: ${msg} (${src}:${line})`); });
  let hangTimer = null;
  win.on('unresponsive', () => { hangTimer = setTimeout(() => { if (win && !win.isDestroyed()) win.webContents.reload(); }, 8000); });
  win.on('responsive', () => clearTimeout(hangTimer));
  win.webContents.on('did-fail-load', (_e, code, desc, _u, isMain) => {
    if (!isMain || code === -3) return;
    logCrash(`window did-fail-load: ${code} ${desc}`);
    if (++loadTries <= 3) setTimeout(() => { if (win && !win.isDestroyed()) loadUI(); }, 1000);
    else showProblem(`The window failed to load (${desc}).`);
  });
  shortcuts(win.webContents, null);
  win.webContents.once('did-finish-load', () => { const first = store.profiles.find(p => !p.kind); if (first) selectProfile(first.id); else push(); });
  watchFirstPaint();
  loadUI();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('web-contents-created', (_e, c) => {
    c.on('will-attach-webview', e => e.preventDefault());
    // No page can send itself to a local file, a script address or a data page (only the app's own files are allowed).
    const guard = (e, u) => {
      if (/^(javascript|vbscript|blob|filesystem):/i.test(u)) return e.preventDefault();
      if (/^file:/i.test(u)) { try { const f = path.resolve(fileURLToPath(u)); if (!(f === __dirname || f.startsWith(__dirname + path.sep) || f === UI_DIR || f.startsWith(UI_DIR + path.sep))) e.preventDefault(); } catch { e.preventDefault(); } }
    };
    c.on('will-navigate', guard); c.on('will-redirect', guard);
  });
  app.on('certificate-error', (e, _wc, _url, _err, _cert, cb) => { e.preventDefault(); cb(false); }); // a site with a bad certificate is never opened
  // Proxy sign-in: answered from the account's own (encrypted) proxy credentials.
  app.on('login', (e, wc, _req, info, cb) => {
    if (!info.isProxy) return;
    const c = proxyCreds(info.host, info.port, wc);
    if (c) { e.preventDefault(); cb(c.user, c.pass); }
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', async e => {
    const wipe = store.profiles.filter(p => p.wipeOnExit).map(p => p.id);
    if (quitting || (!store.settings.clearOnExit && !wipe.length)) { saveNow(); return; }
    e.preventDefault(); quitting = true;
    if (store.settings.clearOnExit) await clearTarget('all', 'everything', false);
    else for (const id of wipe) await clearProfile(id, 'everything', false); store.trash = store.trash.filter(t => t.kind !== 'history'); saveNow(); app.quit();
  });
  app.whenReady().then(() => {
    loadStore(); seedCloud(); Menu.setApplicationMenu(null);
    session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false)); session.defaultSession.setPermissionCheckHandler(() => false);
    applyDns();
    if (activeVpn()) setSessionProxy(session.defaultSession, activeVpn()).catch(() => {});
    createWindow(); setupUpdater();
    appVersions = storeupdates.create({
      catalog: capps.CATALOG, file: path.join(app.getPath('userData'), 'store-versions.json'),
      fetchJson: async url => { const r = await net.fetch(url, { headers: { 'User-Agent': DEFAULT_UA }, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); },
    });
    appVersions.start();
    real = realapps.create(app.getPath('userData')); real.start(); setTimeout(() => real.phone.autoSetup().catch(() => {}), 6000); // Android tools + phone download by themselves
    refreshLatest().catch(() => {});
    setTimeout(() => onlineUpdate(false).catch(() => {}), 2500); setInterval(() => onlineUpdate(false).catch(() => {}), 3600 * 1000); watchInternet(); // forced once at every start, then hourly checks (once a day when nothing changed) // Cloud devices: browser versions are brought up to date once a day
    setInterval(() => { const m = store.settings.autoLock; if (m && powerMonitor.getSystemIdleTime() >= m * 60) lockNow(); }, 15000);
  });
}
