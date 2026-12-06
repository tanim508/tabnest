'use strict';
const { app, BrowserWindow, WebContentsView, ipcMain, session, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');

/* ---------- crash recovery (GPU acceleration stays on) ---------- */
const logCrash = err => { try { fs.appendFileSync(path.join(app.getPath('userData'), 'crash.log'), `[${new Date().toISOString()}] ${err && err.stack || err}\n`); } catch {} };
// GPU stays ON by default. Only if the window never paints (blank screen on some PCs) the app
// restarts itself once with GPU acceleration off and remembers that for next time.
const GPU_FLAG = path.join(app.getPath('userData'), 'no-gpu');
// Level 0 = normal. 1 = no GPU acceleration. 2 = also no separate GPU process (for very old PCs/drivers).
// GPU acceleration is on by default. The "Use graphics acceleration" switch in Privacy and data
// turns it off, and Tabnest also switches it off by itself if the window loads but never paints.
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
}

const SIDEBAR_W = 240, TOP_H = 92;
// The app pages sit next to main.js (flat layout); a renderer/ sub-folder is also accepted.
const UI_DIR = fs.existsSync(path.join(__dirname, 'index.html')) ? __dirname : path.join(__dirname, 'renderer');
const NEWTAB = path.join(UI_DIR, 'newtab.html');
const CHROME_V = process.versions.chrome.split('.')[0];
const DEVICES = {
  desktop: null,
  android: { ua: `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_V}.0.0.0 Mobile Safari/537.36`, w: 412, h: 915, dpr: 2.6 },
  iphone: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1', w: 390, h: 844, dpr: 3 }
};
const DEFAULT_UA = app.userAgentFallback.replace(/\s(?:Electron|tabnest)\/[\d.]+/gi, '');
const cleanUA = u => String(u || '').replace(/\s+/g, ' ').trim().slice(0, 500);
const profileUA = pid => { const p = store.profiles.find(p => p.id === pid); return (p && p.ua) || DEFAULT_UA; };
const COLOR_RE = /^#[0-9a-f]{6}$/i;

let win = null, shownTab = null, overlayOpen = false, htmlFullscreen = false;
let quitting = false, updater = null, updateVersion = null, saveTimer = null, activeProfileId = null;
let store = { profiles: [], settings: { clearOnExit: false, gpu: true }, history: {}, playlist: [], extensions: [] };
const tabs = new Map();
const activeTabByProfile = {};
const configured = new Set();

/* ---------- storage ---------- */
const storeFile = () => path.join(app.getPath('userData'), 'tabnest-data.json');
function loadStore() {
  try {
    const d = JSON.parse(fs.readFileSync(storeFile(), 'utf8'));
    store.profiles = Array.isArray(d.profiles) ? d.profiles : [];
    store.settings.clearOnExit = !!(d.settings && d.settings.clearOnExit);
    store.settings.gpu = !(d.settings && d.settings.gpu === false);
    store.history = d.history && typeof d.history === 'object' ? d.history : {};
    store.playlist = Array.isArray(d.playlist) ? d.playlist.filter(isWeb).slice(0, 100) : [];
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
  return 'https://duckduckgo.com/?q=' + encodeURIComponent(s);
}
function getSession(pid) {
  const ses = session.fromPartition(`persist:profile-${pid}`);
  if (!configured.has(pid)) {
    configured.add(pid);
    // Present as plain Chromium so sign-in pages treat it like a normal browser.
    ses.setUserAgent(profileUA(pid)); // the account's own user agent, or plain Chromium
    for (const p of store.extensions) ses.loadExtension(p, { allowFileAccess: true }).catch(() => {});
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(['fullscreen', 'clipboard-sanitized-write'].includes(perm)));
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

/* ---------- state ---------- */
function snapshot() {
  const counts = {};
  for (const t of tabs.values()) counts[t.profileId] = (counts[t.profileId] || 0) + 1;
  const mine = [...tabs.values()].filter(t => t.profileId === activeProfileId);
  return {
    version: app.getVersion(),
    profiles: store.profiles, playlist: store.playlist, extensions: store.extensions, counts, settings: store.settings, updateVersion,
    activeProfileId, activeTabId: activeTabByProfile[activeProfileId] || null,
    tabs: mine.map(t => {
      const h = t.view.webContents.navigationHistory;
      return { id: t.id, device: t.device, title: t.title, favicon: t.favicon, loading: t.loading,
        url: t.url.startsWith('file:') ? '' : t.url, canBack: h.canGoBack(), canForward: h.canGoForward() };
    })
  };
}
function push() { if (win && !win.isDestroyed()) win.webContents.send('state', snapshot()); }

/* ---------- layout / tabs ---------- */
function layout() {
  if (!win || !shownTab) return;
  const [w, h] = win.getContentSize();
  shownTab.view.setBounds(htmlFullscreen
    ? { x: 0, y: 0, width: w, height: h }
    : { x: SIDEBAR_W, y: TOP_H, width: Math.max(0, w - SIDEBAR_W), height: Math.max(0, h - TOP_H) });
}
function detach() {
  if (shownTab) { try { win.contentView.removeChildView(shownTab.view); } catch {} shownTab = null; }
}
function showTab(id) {
  detach();
  const tab = tabs.get(id);
  if (tab && !overlayOpen) { win.contentView.addChildView(tab.view); shownTab = tab; layout(); tab.view.webContents.focus(); }
  push();
}
function shortcuts(wc) {
  wc.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || !(i.control || i.meta)) return;
    const k = i.key.toLowerCase(), cur = activeTabByProfile[activeProfileId];
    if (k === 't') { e.preventDefault(); openTab(activeProfileId); }
    else if (k === 'w') { e.preventDefault(); if (cur) closeTab(cur); }
    else if (k === 'r' && cur) { e.preventDefault(); tabs.get(cur).view.webContents.reload(); }
    else if (k === 'l') { e.preventDefault(); win.webContents.focus(); win.webContents.send('focus-url'); }
  });
}
function setDevice(tab, mode) {
  const wc = tab.view.webContents, d = DEVICES[mode];
  tab.device = mode;
  if (!d) { wc.disableDeviceEmulation(); wc.setUserAgent(profileUA(tab.profileId)); }
  else {
    wc.setUserAgent(d.ua);
    wc.enableDeviceEmulation({ screenPosition: 'mobile', screenSize: { width: d.w, height: d.h }, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: d.dpr, viewSize: { width: d.w, height: d.h }, scale: 1 });
  }
  wc.reload();
}
function openTab(pid, url) {
  if (!store.profiles.find(p => p.id === pid)) return;
  const id = crypto.randomUUID();
  const view = new WebContentsView({ webPreferences: { session: getSession(pid), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  const tab = { id, profileId: pid, view, title: 'New tab', url: '', favicon: '', loading: false, device: 'desktop' };
  tabs.set(id, tab);
  const wc = view.webContents;
  wc.setUserAgent(profileUA(pid)); // every tab of this account runs under its user agent
  wc.setWindowOpenHandler(d => {
    if (d.disposition === 'new-window' && d.features) // login pop-ups keep their opener
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } };
    if (isWeb(d.url)) openTab(pid, d.url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (e, u) => { if (!isWeb(u)) e.preventDefault(); });
  wc.on('page-title-updated', (_e, t) => {
    tab.title = t || tab.title;
    const h = store.history[pid];
    if (h && h[0] && h[0].url === tab.url) { h[0].title = tab.title; saveSoon(); }
    push();
  });
  wc.on('page-favicon-updated', (_e, f) => { tab.favicon = isWeb(f[0] || '') ? f[0] : ''; push(); });
  wc.on('did-start-loading', () => { tab.loading = true; push(); });
  wc.on('did-stop-loading', () => { tab.loading = false; push(); });
  wc.on('did-navigate', (_e, u) => { tab.url = u; recordHistory(pid, tab.title, u); push(); });
  wc.on('did-navigate-in-page', (_e, u, main) => { if (main) { tab.url = u; push(); } });
  wc.on('enter-html-full-screen', () => { htmlFullscreen = true; win.setFullScreen(true); layout(); });
  wc.on('leave-html-full-screen', () => { htmlFullscreen = false; win.setFullScreen(false); layout(); });
  wc.on('render-process-gone', (_e, d) => { // a crashed tab comes back by itself
    logCrash('tab render-process-gone: ' + d.reason);
    if (d.reason !== 'clean-exit' && tabs.has(id)) setTimeout(() => { try { wc.reload(); } catch {} }, 500);
  });
  wc.on('unresponsive', () => setTimeout(() => { try { if (tabs.has(id) && wc.isCrashed()) wc.reload(); } catch {} }, 8000));
  shortcuts(wc);
  if (url && isWeb(url)) wc.loadURL(url).catch(() => {}); else wc.loadURL(pathToFileURL(NEWTAB).href).catch(() => {});
  if (pid === activeProfileId) { activeTabByProfile[pid] = id; showTab(id); }
  else { if (!activeTabByProfile[pid]) activeTabByProfile[pid] = id; push(); }
}
function destroyTab(tab) {
  if (shownTab === tab) detach();
  tabs.delete(tab.id);
  try { tab.view.webContents.close(); } catch {}
}
function closeTab(id) {
  const tab = tabs.get(id);
  if (!tab) return;
  const pid = tab.profileId;
  const sib = [...tabs.values()].filter(t => t.profileId === pid);
  const idx = sib.indexOf(tab);
  destroyTab(tab);
  if (activeTabByProfile[pid] === id) {
    const rest = sib.filter(t => t !== tab);
    const next = rest[Math.min(idx, rest.length - 1)];
    activeTabByProfile[pid] = next ? next.id : null;
    if (pid === activeProfileId) { if (next) showTab(next.id); else openTab(pid); return; }
  }
  push();
}
function selectProfile(pid) {
  if (!store.profiles.find(p => p.id === pid)) return;
  activeProfileId = pid;
  const mine = [...tabs.values()].filter(t => t.profileId === pid);
  if (!mine.length) return openTab(pid);
  showTab(activeTabByProfile[pid] && tabs.has(activeTabByProfile[pid]) ? activeTabByProfile[pid] : mine[0].id);
}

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
      if (reload) for (const t of tabs.values()) if (t.profileId === pid) t.view.webContents.reload();
    }
  } catch {}
}
async function clearTarget(target, what, reload = true) {
  const ids = target === 'all' ? store.profiles.map(p => p.id) : store.profiles.some(p => p.id === target) ? [target] : [];
  for (const id of ids) await clearProfile(id, what, reload);
}
async function deleteProfile(pid) {
  for (const t of [...tabs.values()].filter(t => t.profileId === pid)) destroyTab(t);
  await clearProfile(pid, 'everything', false);
  store.profiles = store.profiles.filter(p => p.id !== pid);
  delete store.history[pid]; delete activeTabByProfile[pid]; saveNow();
  if (activeProfileId === pid) {
    activeProfileId = null; detach();
    if (store.profiles.length) selectProfile(store.profiles[0].id);
  }
  push();
}

/* ---------- IPC (only the app's own UI may call these) ---------- */
const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => {
  if (!win || e.sender !== win.webContents) throw new Error('Forbidden');
  return fn(...a);
});
handle('state:get', () => snapshot());
handle('app:ready', () => { clearTimeout(uiReadyTimer); });
handle('profile:create', (name, color, ua) => {
  name = String(name || '').trim().slice(0, 24);
  if (!name) return;
  const p = { id: crypto.randomUUID(), name, color: COLOR_RE.test(color) ? color : '#7c8cff', ua: cleanUA(ua) };
  store.profiles.push(p); saveNow(); selectProfile(p.id);
});
handle('profile:rename', (id, name) => {
  const p = store.profiles.find(p => p.id === id); name = String(name || '').trim().slice(0, 24);
  if (p && name) { p.name = name; saveNow(); push(); }
});
handle('profile:ua', (id, ua) => {
  const p = store.profiles.find(p => p.id === id); if (!p) return;
  p.ua = cleanUA(ua); saveNow();
  getSession(id).setUserAgent(profileUA(id));
  for (const t of tabs.values()) if (t.profileId === id) {
    if (t.device === 'desktop') { t.view.webContents.setUserAgent(profileUA(id)); t.view.webContents.reload(); }
  }
  push();
});
handle('profile:select', id => selectProfile(id));
handle('profile:delete', id => deleteProfile(id));
handle('tab:new', url => openTab(activeProfileId, url ? normalize(url) : null));
handle('tab:close', id => closeTab(id));
handle('tab:select', id => { const t = tabs.get(id); if (t && t.profileId === activeProfileId) { activeTabByProfile[activeProfileId] = id; showTab(id); } });
handle('tab:go', (id, input) => { const t = tabs.get(id), u = normalize(input); if (t && u) t.view.webContents.loadURL(u).catch(() => {}); });
handle('nav', action => {
  const t = tabs.get(activeTabByProfile[activeProfileId]); if (!t) return;
  const wc = t.view.webContents;
  if (action === 'back') wc.navigationHistory.goBack();
  else if (action === 'forward') wc.navigationHistory.goForward();
  else if (action === 'reload') wc.reload();
});
handle('history:list', pid => (store.history[pid] || []).slice(0, 50));
handle('clear', async (target, what) => {
  if (['history', 'logins', 'everything'].includes(what)) await clearTarget(target, what);
});
handle('settings:set', (key, val) => {
  if (key === 'clearOnExit') { store.settings.clearOnExit = !!val; saveNow(); push(); }
  else if (key === 'gpu') { store.settings.gpu = !!val; try { fs.unlinkSync(GPU_FLAG); } catch {} saveNow(); push(); }
});
handle('ui:overlay', open => { overlayOpen = !!open; if (overlayOpen) detach(); else showTab(activeTabByProfile[activeProfileId]); });
handle('player:add', url => {
  const u = normalize(url);
  if (!u || u.startsWith('https://duckduckgo.com/?q=') || store.playlist.includes(u) || store.playlist.length >= 100) return;
  store.playlist.push(u); saveNow(); push();
});
handle('player:remove', i => { if (Number.isInteger(i)) { store.playlist.splice(i, 1); saveNow(); push(); } });
handle('player:play', url => {
  const u = normalize(url);
  if (!u || !activeProfileId) return;
  const t = [...tabs.values()].find(t => t.isPlayer && t.profileId === activeProfileId);
  if (t) { t.view.webContents.loadURL(u).catch(() => {}); activeTabByProfile[activeProfileId] = t.id; showTab(t.id); return; }
  openTab(activeProfileId, u);
  const nt = tabs.get(activeTabByProfile[activeProfileId]);
  if (nt) nt.isPlayer = true;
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
handle('tab:device', (id, mode) => { const t = tabs.get(id); if (t && Object.hasOwn(DEVICES, mode)) setDevice(t, mode); });
handle('app:install-update', () => { if (updater) updater.quitAndInstall(); });

/* ---------- window / lifecycle ---------- */
let loadTries = 0;
const listDir = d => { try { return fs.readdirSync(d).join(', '); } catch (e) { return `(cannot read: ${e.code})`; } };
// Shows a readable message instead of a blank window, and records what is inside the install folder.
function showProblem(msg) {
  const info = `${msg}\n\nApp folder: ${__dirname}\nFiles: ${listDir(__dirname)}\nVersion: ${app.getVersion()}`;
  logCrash(info); clearTimeout(uiReadyTimer);
  if (!win || win.isDestroyed()) return;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  win.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<body style="margin:0;padding:28px;background:#12141c;color:#e8eaf2;font:14px Segoe UI,sans-serif"><h2 style="color:#ff8d9b">Tabnest could not start</h2><pre style="white-space:pre-wrap;color:#8b90a8">${esc(info)}</pre><p>Please send a photo of this screen.</p></body>`)).catch(() => {});
}
function loadUI() {
  const file = path.join(UI_DIR, 'index.html');
  if (!fs.existsSync(file)) return showProblem('The file index.html is missing from the installed app.');
  win.loadURL(pathToFileURL(file).href).catch(err => logCrash('loadUI: ' + err));
}
function createWindow() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 600, backgroundColor: '#12141c', title: 'Tabnest', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.on('resize', layout);
  win.webContents.on('render-process-gone', (_e, d) => { logCrash('window render-process-gone: ' + d.reason); if (!win.isDestroyed()) win.reload(); });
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
  shortcuts(win.webContents);
  win.webContents.once('did-finish-load', () => store.profiles.length ? selectProfile(store.profiles[0].id) : push());
  watchFirstPaint();
  loadUI();
}
function setupUpdater() {
  if (!app.isPackaged) return;
  try {
    const { autoUpdater } = require('electron-updater');
    updater = autoUpdater;
    autoUpdater.on('update-downloaded', info => { updateVersion = info.version; push(); });
    const check = () => autoUpdater.checkForUpdates().catch(() => {});
    check(); setInterval(check, 4 * 60 * 60 * 1000);
  } catch {}
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('web-contents-created', (_e, c) => c.on('will-attach-webview', e => e.preventDefault()));
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', async e => {
    if (quitting || !store.settings.clearOnExit) { saveNow(); return; }
    e.preventDefault(); quitting = true;
    await clearTarget('all', 'everything', false); saveNow(); app.quit();
  });
  app.whenReady().then(() => { loadStore(); Menu.setApplicationMenu(null); createWindow(); setupUpdater(); });
}
