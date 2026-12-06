'use strict';
const { app, BrowserWindow, WebContentsView, ipcMain, session, Menu, dialog, shell, Notification, safeStorage, clipboard, net, screen, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

nativeTheme.themeSource = 'dark';

/* ---------- crash recovery (GPU acceleration stays on) ---------- */
const logCrash = err => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'crash.log'), `[${new Date().toISOString()}] ${err && err.stack || err}\n`); } catch {} };
// GPU stays ON by default. Only if the window never paints (blank screen on some PCs) the app
// restarts itself once with GPU acceleration off and remembers that for next time.
const GPU_FLAG = path.join(app.getPath('userData'), 'no-gpu');
// Level 0 = normal. 1 = no GPU acceleration. 2 = also no separate GPU process (for very old PCs/drivers).
let wantGPU = true, gpuLevel = 0;
try { const d = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'tabnest-data.json'), 'utf8')); wantGPU = !(d.settings && d.settings.gpu === false); } catch {}
try { gpuLevel = parseInt(fs.readFileSync(GPU_FLAG, 'utf8'), 10) || 0; } catch {}
if (!wantGPU && gpuLevel < 1) gpuLevel = 1;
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
  for (const t of play.tiles.values()) { try { t.view.webContents.reload(); } catch {} }
}

/* ---------- constants ---------- */
const TOP_H = 96;          // tab strip (44) + toolbar (52) in the main window
const TAB_BAR = 44;        // slim toolbar of a separate tab window
const PLAY_MAX = 50;
const GH = { owner: 'tanim508', repo: 'tabnest' };
const RELEASES_URL = `https://github.com/${GH.owner}/${GH.repo}/releases/latest`;
// The app pages sit next to main.js (flat layout); a renderer/ sub-folder is also accepted.
const UI_DIR = fs.existsSync(path.join(__dirname, 'index.html')) ? __dirname : path.join(__dirname, 'renderer');
const NEWTAB = path.join(UI_DIR, 'newtab.html');
const CHROME_V = process.versions.chrome.split('.')[0];
const DEVICES = {
  desktop: null,
  android: { ua: `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_V}.0.0.0 Mobile Safari/537.36`, w: 412, h: 915, dpr: 2.6 },
  iphone: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', w: 390, h: 844, dpr: 3 }
};
const PLATFORMS = {
  other: null, facebook: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/',
  youtube: 'https://www.youtube.com/', x: 'https://x.com/', linkedin: 'https://www.linkedin.com/'
};
const SEARCH_PREFIX = 'https://duckduckgo.com/?q=';
const DEFAULT_UA = app.userAgentFallback.replace(/\s(?:Electron|tabnest)\/[\d.]+/gi, '');
const cleanUA = u => String(u || '').replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
const profileUA = pid => { const p = store.profiles.find(p => p.id === pid); return (p && p.ua) || DEFAULT_UA; };
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const isMobileUA = ua => /Mobi|Android|iPhone|iPad/i.test(ua || '');

let win = null, shownTab = null, overlayOpen = false, htmlFullscreen = false, mode = 'browse', sidebarW = 244;
let quitting = false, saveTimer = null, activeProfileId = null, extCount = 0;
let store = { profiles: [], settings: { clearOnExit: false, gpu: true }, history: {}, extensions: [] };
const tabs = new Map();                 // every browser tab (the in-app one of a profile + its separate windows)
const activeTabByProfile = {};          // profile id -> id of its in-app tab
const configured = new Set();
const play = { profileId: null, mobile: true, tiles: new Map() };

/* ---------- storage ---------- */
const storeFile = () => path.join(app.getPath('userData'), 'tabnest-data.json');
function sanitizeProfile(p) {
  if (!p || typeof p !== 'object' || typeof p.id !== 'string') return null;
  const proxy = p.proxy && typeof p.proxy.server === 'string' && p.proxy.server
    ? { server: p.proxy.server.slice(0, 120), user: String(p.proxy.user || '').slice(0, 100), pass: String(p.proxy.pass || '') } : null;
  return {
    id: p.id, name: String(p.name || 'Account').slice(0, 24), color: COLOR_RE.test(p.color) ? p.color : '#7c8cff',
    type: Object.hasOwn(PLATFORMS, p.type) ? p.type : 'other', ua: cleanUA(p.ua), lang: cleanLang(p.lang), notes: String(p.notes || '').slice(0, 200), proxy
  };
}
function loadStore() {
  try {
    const d = JSON.parse(fs.readFileSync(storeFile(), 'utf8'));
    store.profiles = Array.isArray(d.profiles) ? d.profiles.map(sanitizeProfile).filter(Boolean) : [];
    store.settings.clearOnExit = !!(d.settings && d.settings.clearOnExit);
    store.settings.gpu = !(d.settings && d.settings.gpu === false);
    store.history = d.history && typeof d.history === 'object' ? d.history : {};
    store.extensions = Array.isArray(d.extensions) ? d.extensions.filter(p => typeof p === 'string') : [];
  } catch {}
}
function saveNow() { try { fs.writeFileSync(storeFile(), JSON.stringify(store)); } catch {} }
function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1500); }

/* ---------- helpers ---------- */
function isWeb(u) { try { const p = new URL(u).protocol; return p === 'http:' || p === 'https:'; } catch { return false; } }
function normalize(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return isWeb(s) ? s : null;
  if (!/\s/.test(s) && /^([\w-]+\.)+[a-z]{2,}(:\d+)?([\/?#].*)?$/i.test(s)) return 'https://' + s;
  if (/^localhost(:\d+)?([\/?#].*)?$/i.test(s)) return 'http://' + s;
  return SEARCH_PREFIX + encodeURIComponent(s);
}
function cleanLang(l) { return String(l || '').replace(/[^a-zA-Z0-9,;=.\-\s]/g, '').trim().slice(0, 60); }
function normalizeProxy(s) {
  s = String(s || '').trim();
  if (!s) return '';
  if (!/^[a-z0-9]+:\/\//i.test(s)) s = 'http://' + s;
  return /^(https?|socks4|socks5):\/\/[A-Za-z0-9.\-_\[\]:]{1,100}$/i.test(s) ? s : null;
}
const encPass = s => { if (!s) return ''; try { if (safeStorage.isEncryptionAvailable()) return 'enc:' + safeStorage.encryptString(s).toString('base64'); } catch {} return 'raw:' + Buffer.from(s).toString('base64'); };
const decPass = s => { try { if (s.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(s.slice(4), 'base64')); if (s.startsWith('raw:')) return Buffer.from(s.slice(4), 'base64').toString(); } catch {} return ''; };
function applyNetwork(pid) {
  const p = store.profiles.find(p => p.id === pid);
  const ses = session.fromPartition(`persist:profile-${pid}`);
  ses.setUserAgent(profileUA(pid), (p && p.lang) || undefined);
  if (p && p.proxy && p.proxy.server) ses.setProxy({ proxyRules: p.proxy.server }).catch(() => {});
  else ses.setProxy({ mode: 'system' }).catch(() => {});
}
function getSession(pid) {
  const ses = session.fromPartition(`persist:profile-${pid}`);
  if (!configured.has(pid)) {
    configured.add(pid);
    applyNetwork(pid); // the account's own user agent / language / proxy
    for (const p of store.extensions) ses.loadExtension(p, { allowFileAccess: true }).catch(() => {});
    const ok = ['fullscreen', 'clipboard-sanitized-write'];
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(ok.includes(perm)));
    ses.setPermissionCheckHandler((_wc, perm) => ok.includes(perm));
  }
  return ses;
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
    proxy: p.proxy ? { server: p.proxy.server, user: p.proxy.user, hasPass: !!p.proxy.pass } : null };
}
function tabInfo(t) {
  const h = t.view.webContents.navigationHistory;
  return { id: t.id, device: t.device, title: t.title, favicon: t.favicon, loading: t.loading, external: !!t.win,
    url: t.url.startsWith('file:') ? '' : t.url, canBack: h.canGoBack(), canForward: h.canGoForward() };
}
function snapshot() {
  const counts = {};
  for (const t of tabs.values()) counts[t.profileId] = (counts[t.profileId] || 0) + 1;
  const mine = [...tabs.values()].filter(t => t.profileId === activeProfileId);
  return {
    version: app.getVersion(), mode, profiles: store.profiles.map(publicProfile), extensions: store.extensions, counts,
    settings: store.settings, update: { ...upd, url: RELEASES_URL },
    activeProfileId, activeTabId: activeTabByProfile[activeProfileId] || null,
    tabs: mine.map(tabInfo),
    play: { profileId: play.profileId, mobile: play.mobile, max: PLAY_MAX,
      tiles: [...play.tiles.values()].map(t => ({ id: t.id, url: t.url, title: t.title, loading: t.loading, muted: t.muted })) }
  };
}
function push() { if (win && !win.isDestroyed()) win.webContents.send('state', snapshot()); }
function twState(t) {
  const h = t.view.webContents.navigationHistory;
  return { url: t.url.startsWith('file:') ? '' : t.url, title: t.title, loading: t.loading, canBack: h.canGoBack(), canForward: h.canGoForward() };
}
function pushTW(t) { if (t.win && !t.win.isDestroyed()) t.win.webContents.send('tw:state', twState(t)); }
function touch(t) { push(); pushTW(t); if (t.win && !t.win.isDestroyed()) t.win.setTitle(`${t.title || 'Tabnest'} - Tabnest`); }

/* ---------- views: layout of the in-app tab and the Play tiles ---------- */
function layout() {
  if (!win || !shownTab) return;
  const [w, h] = win.getContentSize();
  shownTab.view.setBounds(htmlFullscreen
    ? { x: 0, y: 0, width: w, height: h }
    : { x: sidebarW, y: TOP_H, width: Math.max(0, w - sidebarW), height: Math.max(0, h - TOP_H) });
}
function detach() {
  if (shownTab) { try { win.contentView.removeChildView(shownTab.view); } catch {} shownTab = null; }
}
function refreshViews() {
  if (!win || win.isDestroyed()) return;
  const want = mode === 'browse' && !overlayOpen ? tabs.get(activeTabByProfile[activeProfileId]) : null;
  if (shownTab && shownTab !== want) detach();
  if (want && shownTab !== want && !want.win) { win.contentView.addChildView(want.view); shownTab = want; want.view.webContents.focus(); }
  layout();
  for (const t of play.tiles.values()) {
    const show = mode === 'play' && !overlayOpen && t.rect && t.rect.width > 20 && t.rect.height > 20;
    if (show) {
      if (!t.attached) { win.contentView.addChildView(t.view); t.attached = true; }
      t.view.setBounds(t.rect);
    } else if (t.attached) { try { win.contentView.removeChildView(t.view); } catch {} t.attached = false; }
  }
}
function showTab(id) {
  const t = tabs.get(id);
  if (t && !t.win) activeTabByProfile[t.profileId] = id;
  refreshViews(); push();
}

/* ---------- tabs ---------- */
function shortcuts(wc, tab) {
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || !(i.control || i.meta)) return;
    const k = i.key.toLowerCase(), cur = tab || tabs.get(activeTabByProfile[activeProfileId]);
    if (k === 't') { e.preventDefault(); openTab(tab ? tab.profileId : activeProfileId, null, { external: true, device: cur && cur.device }); }
    else if (k === 'w') { if (tab && tab.win) { e.preventDefault(); closeTab(tab.id); } }
    else if (k === 'r' && cur) { e.preventDefault(); cur.view.webContents.reload(); }
    else if (k === 'l') {
      e.preventDefault();
      if (tab && tab.win && !tab.win.isDestroyed()) { tab.win.webContents.focus(); tab.win.webContents.send('tw:focus-url'); }
      else if (win) { win.webContents.focus(); win.webContents.send('focus-url'); }
    }
  });
}
function setDevice(tab, m, reload = true) {
  const wc = tab.view.webContents, d = DEVICES[m];
  tab.device = m;
  if (!d) { wc.disableDeviceEmulation(); wc.setUserAgent(profileUA(tab.profileId)); }
  else {
    wc.setUserAgent(d.ua);
    wc.enableDeviceEmulation({ screenPosition: 'mobile', screenSize: { width: d.w, height: d.h }, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: d.dpr, viewSize: { width: d.w, height: d.h }, scale: 1 });
  }
  if (reload) wc.reload();
}
function makeView(pid) {
  return new WebContentsView({ webPreferences: { session: getSession(pid), contextIsolation: true, nodeIntegration: false, sandbox: true } });
}
// A separate, small window for an extra tab. Its size follows the account's user agent
// (phone-sized for a mobile user agent, a compact desktop window otherwise).
function createTabWindow(tab, device) {
  const d = DEVICES[device];
  let w = 1040, h = 720;
  if (d) { w = d.w; h = d.h; } else if (isMobileUA(profileUA(tab.profileId))) { w = 412; h = 860; }
  const wa = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  w = Math.min(w, wa.width - 40); h = Math.min(h, wa.height - 40 - TAB_BAR);
  const n = extCount++ % 8;
  const bw = new BrowserWindow({
    width: w, height: h + TAB_BAR, useContentSize: true, minWidth: 320, minHeight: 300,
    x: Math.max(wa.x, wa.x + wa.width - w - 24 - n * 28), y: wa.y + 24 + n * 28,
    backgroundColor: '#0b0f17', title: 'Tabnest', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'tabwin-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  bw.setMenu(null);
  tab.win = bw;
  const fit = () => {
    if (bw.isDestroyed()) return;
    const [cw, ch] = bw.getContentSize();
    tab.view.setBounds(tab.fs ? { x: 0, y: 0, width: cw, height: ch } : { x: 0, y: TAB_BAR, width: cw, height: Math.max(0, ch - TAB_BAR) });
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
function openTab(pid, url, opts = {}) {
  if (!store.profiles.find(p => p.id === pid)) return;
  const hasMain = [...tabs.values()].some(t => t.profileId === pid && !t.win);
  const external = hasMain || opts.external === true;
  const id = crypto.randomUUID();
  const view = makeView(pid);
  const tab = { id, profileId: pid, view, win: null, fs: false, title: 'New tab', url: '', favicon: '', loading: false, device: 'desktop' };
  tabs.set(id, tab);
  const wc = view.webContents;
  wc.setUserAgent(profileUA(pid)); // every tab of this account runs under its user agent
  if (opts.device && Object.hasOwn(DEVICES, opts.device) && opts.device !== 'desktop') setDevice(tab, opts.device, false);
  wc.setWindowOpenHandler(d => {
    if (d.disposition === 'new-window' && d.features) // login pop-ups keep their opener
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } } };
    if (isWeb(d.url)) openTab(pid, d.url, { external: true, device: tab.device });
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
  wc.on('did-start-loading', () => { tab.loading = true; touch(tab); });
  wc.on('did-stop-loading', () => { tab.loading = false; touch(tab); });
  wc.on('did-navigate', (_e, u) => { tab.url = u; recordHistory(pid, tab.title, u); touch(tab); });
  wc.on('did-navigate-in-page', (_e, u, main) => { if (main) { tab.url = u; touch(tab); } });
  wc.on('enter-html-full-screen', () => {
    if (tab.win && !tab.win.isDestroyed()) { tab.fs = true; tab.win.setFullScreen(true); tab.fit(); }
    else { htmlFullscreen = true; win.setFullScreen(true); layout(); }
  });
  wc.on('leave-html-full-screen', () => {
    if (tab.win && !tab.win.isDestroyed()) { tab.fs = false; tab.win.setFullScreen(false); tab.fit(); }
    else { htmlFullscreen = false; win.setFullScreen(false); layout(); }
  });
  wc.on('render-process-gone', (_e, d) => { // a crashed tab comes back by itself
    logCrash('tab render-process-gone: ' + d.reason);
    if (d.reason !== 'clean-exit' && tabs.has(id)) setTimeout(() => { try { wc.reload(); } catch {} }, 500);
  });
  wc.on('unresponsive', () => setTimeout(() => { try { if (tabs.has(id) && wc.isCrashed()) wc.reload(); } catch {} }, 8000));
  wc.on('context-menu', (_e, p) => {
    const items = [];
    if (p.linkURL && isWeb(p.linkURL)) items.push(
      { label: 'Open link in new window', click: () => openTab(pid, p.linkURL, { external: true, device: tab.device }) },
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
  if (url && isWeb(url)) wc.loadURL(url).catch(() => {}); else wc.loadURL(pathToFileURL(NEWTAB).href).catch(() => {});
  if (!external) { activeTabByProfile[pid] = id; if (pid === activeProfileId) showTab(id); else push(); }
  else push();
}
function dropTab(t) {
  if (!tabs.has(t.id)) return;
  if (shownTab === t) detach();
  tabs.delete(t.id);
  try { t.view.webContents.close(); } catch {}
  push();
}
function destroyTab(t) {
  if (shownTab === t) detach();
  tabs.delete(t.id);
  try { t.view.webContents.close(); } catch {}
  if (t.win && !t.win.isDestroyed()) t.win.destroy();
}
function closeTab(id) {
  const t = tabs.get(id);
  if (!t) return;
  if (t.win) { if (!t.win.isDestroyed()) t.win.close(); else dropTab(t); return; }
  t.view.webContents.loadURL(pathToFileURL(NEWTAB).href).catch(() => {}); // the in-app tab just goes back to the start page
}
function selectProfile(pid) {
  if (!store.profiles.find(p => p.id === pid)) return;
  activeProfileId = pid; mode = 'browse';
  const main = [...tabs.values()].find(t => t.profileId === pid && !t.win);
  if (!main) return openTab(pid, null, { external: false });
  showTab(main.id);
}

/* ---------- Play: many videos at once ---------- */
const VIDEO = `(()=>{let b=null,m=0;for(const v of document.querySelectorAll('video')){const r=v.getBoundingClientRect();const w=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0)),h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));if(w*h>m){m=w*h;b=v}}return b})()`;
const sendKey = (wc, key) => { try { wc.sendInputEvent({ type: 'keyDown', keyCode: key }); wc.sendInputEvent({ type: 'keyUp', keyCode: key }); } catch {} };
function tileDevice(t, reload) {
  const wc = t.view.webContents;
  wc.setUserAgent(play.mobile ? DEVICES.android.ua : profileUA(t.profileId));
  if (play.mobile && t.rect && t.rect.width > 20 && t.rect.height > 20) {
    const s = { width: t.rect.width, height: t.rect.height };
    wc.enableDeviceEmulation({ screenPosition: 'mobile', screenSize: s, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: 0, viewSize: s, scale: 1 });
  } else wc.disableDeviceEmulation();
  if (reload) wc.reload();
}
function addTile(pid, url) {
  const id = crypto.randomUUID();
  const view = makeView(pid);
  const t = { id, profileId: pid, view, url, title: '', loading: true, muted: true, rect: null, attached: false };
  play.tiles.set(id, t);
  const wc = view.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(d => { if (isWeb(d.url)) wc.loadURL(d.url).catch(() => {}); return { action: 'deny' }; });
  wc.on('will-navigate', (e, u) => { if (!isWeb(u)) e.preventDefault(); });
  wc.on('page-title-updated', (_e, title) => { t.title = title; push(); });
  wc.on('did-start-loading', () => { t.loading = true; push(); });
  wc.on('did-stop-loading', () => { t.loading = false; push(); });
  wc.on('did-navigate', (_e, u) => { t.url = u; push(); });
  wc.on('enter-html-full-screen', () => { wc.executeJavaScript('document.exitFullscreen&&document.exitFullscreen()').catch(() => {}); });
  wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && play.tiles.has(id)) setTimeout(() => { try { wc.reload(); } catch {} }, 800); });
  tileDevice(t, false);
  wc.loadURL(url).catch(() => {});
}
function destroyTile(t) {
  if (t.attached) { try { win.contentView.removeChildView(t.view); } catch {} t.attached = false; }
  play.tiles.delete(t.id);
  try { t.view.webContents.close(); } catch {}
}
function clearPlay() { for (const t of [...play.tiles.values()]) destroyTile(t); play.profileId = null; }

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
        for (const t of play.tiles.values()) if (t.profileId === pid) t.view.webContents.reload();
      }
    }
  } catch {}
}
async function clearTarget(target, what, reload = true) {
  const ids = target === 'all' ? store.profiles.map(p => p.id) : store.profiles.some(p => p.id === target) ? [target] : [];
  for (const id of ids) await clearProfile(id, what, reload);
}
async function deleteProfile(pid) {
  for (const t of [...tabs.values()].filter(t => t.profileId === pid)) destroyTab(t);
  if (play.profileId === pid) clearPlay();
  await clearProfile(pid, 'everything', false);
  store.profiles = store.profiles.filter(p => p.id !== pid);
  delete store.history[pid]; delete activeTabByProfile[pid]; saveNow();
  if (activeProfileId === pid) {
    activeProfileId = null; detach();
    if (store.profiles.length) selectProfile(store.profiles[0].id);
  }
  refreshViews(); push();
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
    if (v && newerVersion(v, app.getVersion())) { setUpd({ state: 'available', version: v, error: null }); announce(v, false); }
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
    setInterval(() => checkUpdates(false), 4 * 60 * 60 * 1000);
  }
}

/* ---------- IPC (only the app's own UI may call these) ---------- */
const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => {
  if (!win || e.sender !== win.webContents) throw new Error('Forbidden');
  return fn(...a);
});
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
handle('state:get', () => snapshot());
handle('app:ready', () => { clearTimeout(uiReadyTimer); });
handle('mode:set', m => { if (m === 'play' || m === 'browse') { mode = m; refreshViews(); push(); } });
handle('ui:overlay', open => { overlayOpen = !!open; refreshViews(); });
handle('ui:metrics', m => { const w = Number(m && m.sidebar); if (w >= 48 && w <= 400) { sidebarW = Math.round(w); layout(); } });
handle('profile:save', (id, d) => {
  d = d && typeof d === 'object' ? d : {};
  const name = str(d.name, 24).trim();
  if (!name) return 'name';
  const srv = normalizeProxy(d.proxyServer);
  if (srv === null) return 'proxy';
  let p = id ? store.profiles.find(p => p.id === id) : null;
  if (id && !p) return 'missing';
  const isNew = !p;
  if (isNew) p = { id: crypto.randomUUID(), proxy: null };
  const before = JSON.stringify([p.ua, p.lang, p.proxy && p.proxy.server, p.proxy && p.proxy.user, p.proxy && p.proxy.pass]);
  p.name = name;
  p.color = COLOR_RE.test(d.color) ? d.color : '#7c8cff';
  p.type = Object.hasOwn(PLATFORMS, d.type) ? d.type : 'other';
  p.ua = cleanUA(d.ua); p.lang = cleanLang(d.lang); p.notes = str(d.notes, 200);
  if (srv) {
    const prev = p.proxy || {};
    const user = str(d.proxyUser, 100);
    p.proxy = { server: srv, user, pass: !user ? '' : d.proxyPass === undefined || d.proxyPass === null ? prev.pass || '' : encPass(str(d.proxyPass, 200)) };
  } else p.proxy = null;
  if (isNew) store.profiles.push(p);
  saveNow();
  if (isNew) { activeProfileId = p.id; mode = 'browse'; openTab(p.id, PLATFORMS[p.type] || null, { external: false }); }
  else {
    if (configured.has(p.id)) applyNetwork(p.id);
    const after = JSON.stringify([p.ua, p.lang, p.proxy && p.proxy.server, p.proxy && p.proxy.user, p.proxy && p.proxy.pass]);
    if (after !== before) {
      for (const t of tabs.values()) if (t.profileId === p.id) {
        if (t.device === 'desktop') t.view.webContents.setUserAgent(profileUA(p.id));
        t.view.webContents.reload();
      }
      for (const t of play.tiles.values()) if (t.profileId === p.id) tileDevice(t, true);
    }
    push();
  }
  return 'ok';
});
handle('profile:select', id => selectProfile(id));
handle('profile:delete', id => deleteProfile(id));
handle('tab:new', url => { const cur = tabs.get(activeTabByProfile[activeProfileId]); openTab(activeProfileId, url ? normalize(url) : null, { external: true, device: cur && cur.device }); });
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
  else if (key === 'gpu') { store.settings.gpu = !!val; try { fs.unlinkSync(GPU_FLAG); } catch {} saveNow(); push(); }
});
handle('update:check', () => checkUpdates(true));
handle('update:install', () => { if (autoUpdater && upd.state === 'ready') autoUpdater.quitAndInstall(); });
handle('update:open', () => shell.openExternal(RELEASES_URL));
handle('play:add', (pid, urls) => {
  if (!store.profiles.some(p => p.id === pid)) return { added: 0, error: 'account' };
  if (play.tiles.size && play.profileId !== pid) return { added: 0, error: 'mismatch' };
  play.profileId = pid;
  let added = 0;
  for (const raw of (Array.isArray(urls) ? urls : []).slice(0, PLAY_MAX)) {
    if (play.tiles.size >= PLAY_MAX) break;
    const u = normalize(str(raw, 2000));
    if (!u || u.startsWith(SEARCH_PREFIX)) continue;
    addTile(pid, u); added++;
  }
  if (!play.tiles.size) play.profileId = null;
  push();
  return { added, full: play.tiles.size >= PLAY_MAX };
});
handle('play:remove', id => { const t = play.tiles.get(id); if (t) { destroyTile(t); if (!play.tiles.size) play.profileId = null; push(); } });
handle('play:clear', () => { clearPlay(); push(); });
handle('play:layout', rects => {
  if (!Array.isArray(rects)) return;
  for (const r of rects) {
    const t = r && play.tiles.get(r.id);
    if (!t) continue;
    const rect = { x: Math.round(+r.x) || 0, y: Math.round(+r.y) || 0, width: Math.max(0, Math.round(+r.w) || 0), height: Math.max(0, Math.round(+r.h) || 0) };
    const resized = !t.rect || t.rect.width !== rect.width || t.rect.height !== rect.height;
    t.rect = rect;
    if (resized && play.mobile) tileDevice(t, false);
  }
  refreshViews();
});
handle('play:mobile', on => { play.mobile = !!on; for (const t of play.tiles.values()) tileDevice(t, true); push(); });
handle('play:ctl', (action, ids) => {
  const list = [...play.tiles.values()].filter(t => Array.isArray(ids) && ids.includes(t.id));
  const run = body => `(()=>{const v=${VIDEO};if(v){${body}}})()`;
  for (const t of list) {
    const wc = t.view.webContents;
    if (action === 'play') wc.executeJavaScript(run('v.play().catch(()=>{})')).catch(() => {});
    else if (action === 'pause') wc.executeJavaScript(run('v.pause()')).catch(() => {});
    else if (action === 'mute') { t.muted = true; wc.setAudioMuted(true); }
    else if (action === 'unmute') { t.muted = false; wc.setAudioMuted(false); }
    else if (action === 'next') sendKey(wc, 'Down');
    else if (action === 'prev') sendKey(wc, 'Up');
    else if (action === 'reload') wc.reload();
  }
  push();
});
handle('ext:add', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose an unpacked extension folder', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return '';
  const p = r.filePaths[0];
  if (!fs.existsSync(path.join(p, 'manifest.json')) || store.extensions.includes(p)) return 'invalid';
  store.extensions.push(p); saveNow();
  for (const id of configured) session.fromPartition(`persist:profile-${id}`).loadExtension(p, { allowFileAccess: true }).catch(() => {});
  push(); return 'ok';
});
handle('ext:remove', p => { store.extensions = store.extensions.filter(x => x !== p); saveNow(); push(); });

// Toolbar of a separate tab window
const twTab = e => [...tabs.values()].find(t => t.win && !t.win.isDestroyed() && t.win.webContents === e.sender);
ipcMain.handle('tw:state', e => { const t = twTab(e); return t ? twState(t) : null; });
ipcMain.handle('tw:go', (e, input) => { const t = twTab(e), u = normalize(input); if (t && u) t.view.webContents.loadURL(u).catch(() => {}); });
ipcMain.handle('tw:nav', (e, action) => {
  const t = twTab(e); if (!t) return;
  const wc = t.view.webContents;
  if (action === 'back') wc.navigationHistory.goBack();
  else if (action === 'forward') wc.navigationHistory.goForward();
  else if (action === 'reload') wc.reload();
  else if (action === 'stop') wc.stop();
});

/* ---------- window / lifecycle ---------- */
let loadTries = 0;
const listDir = d => { try { return fs.readdirSync(d).join(', '); } catch (e) { return `(cannot read: ${e.code})`; } };
// Shows a readable message instead of a blank window, and records what is inside the install folder.
function showProblem(msg) {
  const info = `${msg}\n\nApp folder: ${__dirname}\nFiles: ${listDir(__dirname)}\nVersion: ${app.getVersion()}`;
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
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.on('resize', () => { layout(); });
  win.on('closed', () => { win = null; app.quit(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, u) => { if (!u.startsWith('file:')) e.preventDefault(); });
  win.webContents.on('render-process-gone', (_e, d) => { logCrash('window render-process-gone: ' + d.reason); if (win && !win.isDestroyed()) win.reload(); });
  win.webContents.on('did-finish-load', () => { uiLoaded = true; logCrash('window loaded'); });
  win.webContents.on('preload-error', (_e, p, err) => logCrash('preload-error: ' + (err && err.stack || err)));
  win.webContents.on('console-message', (_e, level, msg, line, src) => { if (level >= 2) logCrash(`renderer error: ${msg} (${src}:${line})`); });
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
  win.webContents.once('did-finish-load', () => store.profiles.length ? selectProfile(store.profiles[0].id) : push());
  watchFirstPaint();
  loadUI();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('web-contents-created', (_e, c) => c.on('will-attach-webview', e => e.preventDefault()));
  // Proxy sign-in: answered from the account's own (encrypted) proxy credentials.
  app.on('login', (e, _wc, _req, info, cb) => {
    if (!info.isProxy) return;
    const p = store.profiles.find(p => p.proxy && p.proxy.user && p.proxy.server.includes(info.host));
    if (p) { e.preventDefault(); cb(p.proxy.user, decPass(p.proxy.pass)); }
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', async e => {
    if (quitting || !store.settings.clearOnExit) { saveNow(); return; }
    e.preventDefault(); quitting = true;
    await clearTarget('all', 'everything', false); saveNow(); app.quit();
  });
  app.whenReady().then(() => { loadStore(); Menu.setApplicationMenu(null); createWindow(); setupUpdater(); });
}
