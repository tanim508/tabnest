'use strict';
// Real apps: Android apps in Google's Android Emulator (from Play Store), Windows apps from Microsoft Store (winget).
const { execFile, spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const list = s => s.split(',').map(x => x.split('='));
const ANDROID = list('TikTok=com.zhiliaoapp.musically,Facebook=com.facebook.katana,YouTube=com.google.android.youtube,Instagram=com.instagram.android,WhatsApp=com.whatsapp,Messenger=com.facebook.orca,Telegram=org.telegram.messenger,X=com.twitter.android,Snapchat=com.snapchat.android,Chrome=com.android.chrome,Gmail=com.google.android.gm,Google Maps=com.google.android.apps.maps,Netflix=com.netflix.mediaclient,Spotify=com.spotify.music,imo=com.imo.android.imoim,bKash=com.bKash.customerapp');
const WINDOWS = list('TikTok=9NH2GPH4JZS4,Facebook=9WZDNCRFJ2WL,Instagram=9NBLGGH5L9XT,WhatsApp=9NKSQGP7F2NH,Messenger=9WZDNCRF0083,Telegram=9NZTWSQNTD0S,Netflix=9WZDNCRFJ3TJ,Spotify=9NCBCSZSJRSB');

const PINNED = ['TikTok', 'Facebook', 'Instagram', 'YouTube'];
const first = l => [...l].sort((a, b) => PINNED.includes(b[0]) - PINNED.includes(a[0]));
function create(dir) {
  const file = path.join(dir, 'real-apps.json');
  let db = { avd: {}, win: [] };
  try { db = { ...db, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch {}
  const save = () => fs.writeFileSync(file, JSON.stringify(db));
  const run = (cmd, args, timeout = 20000) => new Promise((ok, no) => execFile(cmd, args, { timeout, windowsHide: true }, (e, out) => e ? no(e) : ok(String(out))));
  const sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
  const adb = path.join(sdk, 'platform-tools', 'adb.exe'), emu = path.join(sdk, 'emulator', 'emulator.exe');

  async function serial(avd) {
    const out = await run(adb, ['devices']);
    for (const s of out.match(/^emulator-\d+(?=\s+device)/gm) || []) if ((await run(adb, ['-s', s, 'emu', 'avd', 'name'])).split(/\r?\n/)[0] === avd) return s;
    return null;
  }
  // Permanent apps: install once in any phone; they are saved on this PC and put into every other phone.
  let sharing = false;
  async function share(s, have) {
    if (sharing) return;
    sharing = true;
    try {
      for (const [n, id] of ANDROID.filter(a => PINNED.includes(a[0]))) {
        const box = path.join(dir, 'apks', id);
        if (have.has(id) && !fs.existsSync(box)) {
          const files = (await run(adb, ['-s', s, 'shell', 'pm', 'path', id])).match(/\/\S+\.apk/g) || [];
          const tmp = box + '.tmp';
          fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
          for (const f of files) await run(adb, ['-s', s, 'pull', f, tmp], 300000);
          if (files.length) fs.renameSync(tmp, box);
        } else if (!have.has(id) && fs.existsSync(box)) {
          await run(adb, ['-s', s, 'install-multiple', '-r', ...fs.readdirSync(box).map(f => path.join(box, f))], 300000);
        }
      }
    } catch { /* phone still starting, or a different phone type: tried again at the next refresh */ }
    sharing = false;
  }
  async function state(dev, windows) {
    if (windows) {
      preinstall();
      return { windows: true, apps: [{ n: 'Microsoft Store', id: 'store', i: true, p: true }, ...first(WINDOWS).map(([n, id]) => ({ n, id, i: db.win.includes(id), p: PINNED.includes(n) }))] };
    }
    if (!fs.existsSync(emu)) return { error: 'Android Studio পাওয়া যায়নি। Android Studio ইনস্টল করে Device Manager থেকে "Google Play" সহ একটা ফোন বানান।', apps: [] };
    const avds = (await run(emu, ['-list-avds'])).split(/\r?\n/).filter(x => /^[\w.-]+$/.test(x));
    const avd = avds.includes(db.avd[dev]) ? db.avd[dev] : '';
    let s = null, pk = '';
    if (avd) try { s = await serial(avd); if (s) pk = await run(adb, ['-s', s, 'shell', 'pm', 'list', 'packages']); } catch {}
    const have = new Set(pk.split(/\r?\n/).map(x => x.replace('package:', '')));
    if (s && pk) share(s, have); // in the background
    return { avds, avd, on: !!s, apps: [['Play Store', 'com.android.vending'], ...first(ANDROID)].map(([n, id]) => ({ n, id, i: have.has(id), p: n === 'Play Store' || PINNED.includes(n) })) };
  }
  async function act(dev, windows, op, id) {
    if (windows) {
      if (id === 'store') { spawn('explorer.exe', ['ms-windows-store://home'], { detached: true }); return ''; }
      if (!WINDOWS.some(a => a[1] === id)) return 'Unknown app';
      if (op === 'open') { spawn('explorer.exe', ['shell:AppsFolder'], { detached: true }); return 'Apps ফোল্ডার থেকে অ্যাপটা খুলুন'; }
      try { await run('winget', ['install', '--id', id, '--source', 'msstore', '--exact', '--accept-package-agreements', '--accept-source-agreements'], 600000); }
      catch (e) { await run('winget', ['list', '--id', id, '--exact', '--accept-source-agreements'], 60000).catch(() => { throw e; }); } // already on this PC
      if (!db.win.includes(id)) db.win.push(id);
      save(); return 'ইনস্টল হয়েছে';
    }
    const avds = (await run(emu, ['-list-avds'])).split(/\r?\n/);
    if (op === 'pick') { if (avds.includes(id)) { db.avd[dev] = id; save(); } return ''; }
    const avd = db.avd[dev];
    if (!avd || !avds.includes(avd)) return 'আগে একটা ফোন বাছুন';
    if (op === 'start') { if (!await serial(avd)) spawn(emu, ['-avd', avd], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); return 'ফোন চালু হচ্ছে'; }
    if (id !== 'com.android.vending' && !ANDROID.some(a => a[1] === id)) return 'Unknown app';
    const s = await serial(avd);
    if (!s) return 'আগে ফোন চালু করুন';
    await run(adb, ['-s', s, 'shell', ...(op === 'open' ? ['monkey', '-p', id, '-c', 'android.intent.category.LAUNCHER', '1'] : ['am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'market://details?id=' + id])]);
    return op === 'open' ? '' : 'ফোনের Play Store-এ Install চাপুন';
  }
  // Windows: the permanent apps are installed automatically (Microsoft Store has no official YouTube app).
  let installing = false;
  const tried = new Set();
  async function preinstall() {
    if (installing) return;
    installing = true;
    for (const [n, id] of WINDOWS) if (PINNED.includes(n) && !db.win.includes(id) && !tried.has(id)) {
      tried.add(id);
      await act('', true, 'get', id).catch(() => {});
    }
    installing = false;
  }
  // Hourly: update the Microsoft Store apps installed from here. Android apps are updated by the phone's own Play Store.
  let busy = false;
  async function updateWindows() {
    if (busy) return;
    busy = true;
    for (const id of db.win) await run('winget', ['upgrade', '--id', id, '--source', 'msstore', '--exact', '--silent', '--accept-package-agreements', '--accept-source-agreements'], 600000).catch(() => {});
    busy = false;
  }
  return { state, act, start() { setTimeout(updateWindows, 60000); setInterval(updateWindows, 3600000); } };
}
module.exports = { create };
