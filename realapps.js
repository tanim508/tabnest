'use strict';
// Real apps: Android apps in Google's Android Emulator (from Play Store), Windows apps from Microsoft Store (winget).
const { execFile, spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const { Readable } = require('stream'), { pipeline } = require('stream/promises');
const list = s => s.split(',').map(x => x.split('='));
const ANDROID = list('TikTok=com.zhiliaoapp.musically,Facebook=com.facebook.katana,YouTube=com.google.android.youtube,Instagram=com.instagram.android,WhatsApp=com.whatsapp,Messenger=com.facebook.orca,Telegram=org.telegram.messenger,X=com.twitter.android,WhatsApp Business=com.whatsapp.w4b,Snapchat=com.snapchat.android,Chrome=com.android.chrome,Gmail=com.google.android.gm,Google Maps=com.google.android.apps.maps,Netflix=com.netflix.mediaclient,Spotify=com.spotify.music,imo=com.imo.android.imoim,bKash=com.bKash.customerapp');
const WINDOWS = list('TikTok=9NH2GPH4JZS4,Facebook=9WZDNCRFJ2WL,Instagram=9NBLGGH5L9XT,WhatsApp=9NKSQGP7F2NH,Messenger=9WZDNCRF0083,Telegram=9NZTWSQNTD0S,Netflix=9WZDNCRFJ3TJ,Spotify=9NCBCSZSJRSB');

const PINNED = ['TikTok', 'Facebook', 'Instagram', 'YouTube', 'X', 'WhatsApp', 'WhatsApp Business']; // the 7 permanent apps: saved in Tab Nest Store, copied into every phone
const PINNED_WIN = ['TikTok', 'Facebook', 'Instagram', 'YouTube', 'X']; // Windows PC apps that install by themselves (WhatsApp stays your choice)
const FIXED = [['TikTok', 'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill'], ['Facebook', 'com.facebook.katana'], ['YouTube', 'com.google.android.youtube'], ['Instagram', 'com.instagram.android'], ['X (Twitter)', 'com.twitter.android'], ['WhatsApp', 'com.whatsapp'], ['WhatsApp Business', 'com.whatsapp.w4b']];
const FIXED_IDS = new Set(FIXED.flatMap(f => f.slice(1)));
const first = l => [...l].sort((a, b) => PINNED.includes(b[0]) - PINNED.includes(a[0]));
function create(dir) {
  const file = path.join(dir, 'real-apps.json');
  let db = { avd: {}, win: [], lib: {}, winLib: {}, ver: {}, seeded: {}, pre: {}, gone: {}, clones: {} };
  try { db = { ...db, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch {}
  const save = () => { try { fs.writeFileSync(file + '.tmp', JSON.stringify(db)); fs.renameSync(file + '.tmp', file); } catch {} };
  const run = (cmd, args, timeout = 20000) => new Promise((ok, no) => execFile(cmd, args, { timeout, windowsHide: true }, (e, out) => e ? no(e) : ok(String(out))));
  const sdk = process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
  const adb = path.join(sdk, 'platform-tools', 'adb.exe'), emu = path.join(sdk, 'emulator', 'emulator.exe');

  async function serial(avd) {
    const out = await run(adb, ['devices']);
    for (const s of out.match(/^emulator-\d+(?=\s+device)/gm) || []) if ((await run(adb, ['-s', s, 'emu', 'avd', 'name'])).split(/\r?\n/)[0] === avd) return s;
    return null;
  }
  // Every app installed in any phone is saved on this PC, listed in Tab Nest Store and put into every other phone.
  const PKG = /^[A-Za-z]\w*(\.\w+)+$/;
  const nameOf = id => { const k = ANDROID.find(a => a[1] === id); if (k) return k[0]; const w = id.split('.').filter(x => !/^(com|org|net|android|app|apps|client|mobile)$/i.test(x)).pop() || id; return w[0].toUpperCase() + w.slice(1); };
  const AUTO = new Set(['com.android.vending', ...FIXED_IDS]); // these come into every phone by themselves
  let sharing = false;
  const installFrom = (s, box) => run(adb, ['-s', s, 'install-multiple', '-r', ...fs.readdirSync(box).map(f => path.join(box, f))], 300000);
  async function share(s) {
    if (sharing) return;
    sharing = true;
    try {
      const avd = (await run(adb, ['-s', s, 'emu', 'avd', 'name'])).split(/\r?\n/)[0].trim();
      // package + versionCode of every app the phone has installed by itself (Play Store downloads)
      const have = new Map();
      for (const l of (await run(adb, ['-s', s, 'shell', 'pm', 'list', 'packages', '-3', '--show-versioncode'])).split(/\r?\n/)) {
        const m = /^package:(\S+)\s+versionCode:(\d+)/.exec(l.trim()) || /^package:(\S+)/.exec(l.trim());
        if (m && PKG.test(m[1])) have.set(m[1], Number(m[2]) || 0);
      }
      const pin = new Set([...ANDROID.filter(a => PINNED.includes(a[0])).map(a => a[1]), 'com.ss.android.ugc.trill']);
      for (const l of (await run(adb, ['-s', s, 'shell', 'pm', 'list', 'packages', '--show-versioncode']).catch(() => '')).split(/\r?\n/)) {
        const m = /^package:(\S+)\s+versionCode:(\d+)/.exec(l.trim());
        if (m && pin.has(m[1]) && !have.has(m[1])) have.set(m[1], Number(m[2]) || 0); // YouTube comes with the phone: still saved for ever
      }
      for (const id of [...have.keys()]) if (db.gone[id]) { if (!have.has(id)) delete db.gone[id]; have.delete(id); } // removed by the person: not saved again
      const seeded = db.seeded[avd] || (db.seeded[avd] = []);
      // 1) phone -> PC: save every new app, and save again when the phone has a newer version (Play Store updated it)
      for (const [id, v] of have) {
        const box = path.join(dir, 'apks', id);
        if (!fs.existsSync(box) || v > (db.ver[id] || 0)) try {
          const files = (await run(adb, ['-s', s, 'shell', 'pm', 'path', id])).match(/\/\S+\.apk/g) || [];
          if (!files.length) continue;
          const tmp = box + '.tmp';
          fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
          for (const f of files) await run(adb, ['-s', s, 'pull', f, tmp], 300000);
          fs.rmSync(box, { recursive: true, force: true });
          fs.renameSync(tmp, box);
          db.ver[id] = v;
        } catch { continue; }
        if (fs.existsSync(box)) { if (!db.lib[id]) db.lib[id] = nameOf(id); if (!seeded.includes(id)) seeded.push(id); }
      }
      save();
      // 2) PC -> phone: a new phone gets every saved app once; a phone with an older version gets the newest one.
      //    An app the person removed from this phone on purpose is not put back.
      for (const id of Object.keys(db.lib)) {
        const box = path.join(dir, 'apks', id);
        if (!fs.existsSync(box)) continue;
        const onPhone = have.has(id), old = onPhone && have.get(id) < (db.ver[id] || 0);
        if (onPhone ? !old : (!AUTO.has(id) || seeded.includes(id))) continue;
        // one app that does not fit this phone must not stop the others
        await installFrom(s, box).then(() => { if (!seeded.includes(id)) seeded.push(id); }).catch(() => {});
      }
      save();
    } catch { /* phone still starting: tried again at the next refresh */ }
    sharing = false;
  }
  // Windows apps installed from Microsoft Store (also by hand) are added to Tab Nest Store.
  async function scanWindows() {
    try {
      const out = await run('winget', ['list', '--source', 'msstore', '--accept-source-agreements'], 60000);
      const now = [];
      for (const line of out.split(/\r?\n/)) {
        const m = /^(.*?)\s{1,}(9[A-Z0-9]{11}|XP[A-Z0-9]{10,})\s/.exec(line.replace(/^.*\r/, ''));
        if (!m) continue;
        db.winLib[m[2]] = m[1].trim().slice(0, 60); // stays in Tab Nest Store for ever, even after it is removed from Windows
        now.push(m[2]);
      }
      if (now.length) db.win = now; // "installed" follows what is really on this PC, so a removed app shows Get again
      save();
    } catch { /* winget missing or busy */ }
  }

  // ---- One-click Android setup: no Android Studio needed. ----
  // Downloads Google's command-line tools + a Java runtime, then the emulator and a "Google Play" phone image, and makes a phone.
  const S = { running: false, msg: '', error: '', done: false };
  const AVD_NAME = 'Tabnest_Phone', ARCH = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64';
  const IMG = `system-images;android-34;google_apis_playstore;${ARCH}`;
  const JAVA = path.join(dir, 'jdk');
  const SM = path.join(sdk, 'cmdline-tools', 'latest', 'bin', 'sdkmanager.bat'), AM = path.join(sdk, 'cmdline-tools', 'latest', 'bin', 'avdmanager.bat');
  const javaExe = () => path.join(JAVA, 'bin', 'java.exe');
  async function download(url, to, label) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('Download failed: HTTP ' + r.status);
    const total = Number(r.headers.get('content-length')) || 0; let got = 0;
    const src = Readable.fromWeb(r.body);
    src.on('data', c => { got += c.length; if (total) S.msg = `${label} ${Math.round(got * 100 / total)}%`; });
    await pipeline(src, fs.createWriteStream(to));
  }
  function tool(bat, args, input, label) {
    return new Promise((ok, no) => {
      const env = { ...process.env, JAVA_HOME: JAVA, ANDROID_SDK_ROOT: sdk, ANDROID_HOME: sdk };
      const c = spawn(`"${bat}"`, args.map(a => `"${a}"`), { shell: true, env, windowsHide: true });
      let out = '';
      const on = d => { out += d; if (out.length > 20000) out = out.slice(-8000); const m = String(d).match(/(\d+)%/g); if (m && label) S.msg = `${label} ${m[m.length - 1]}`; };
      c.stdout.on('data', on); c.stderr.on('data', on);
      c.stdin.on('error', () => {});
      if (input) c.stdin.write(input);
      c.stdin.end();
      c.on('error', no);
      c.on('close', code => code === 0 ? ok(out) : no(new Error(out.slice(-300) || 'exit ' + code)));
    });
  }
  async function doSetup(dev) {
    const tmp = path.join(dir, 'setup-tmp');
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    fs.mkdirSync(sdk, { recursive: true });
    if (!fs.existsSync(javaExe())) {
      const zip = path.join(tmp, 'jdk.zip');
      await download(`https://aka.ms/download-jdk/microsoft-jdk-17-windows-${process.arch === 'arm64' ? 'aarch64' : 'x64'}.zip`, zip, 'Java ডাউনলোড হচ্ছে');
      S.msg = 'Java খোলা হচ্ছে…';
      const out = path.join(tmp, 'jdk'); fs.mkdirSync(out);
      await run('tar', ['-xf', zip, '-C', out], 600000);
      const inner = fs.readdirSync(out).find(n => fs.existsSync(path.join(out, n, 'bin', 'java.exe')));
      if (!inner) throw new Error('Java পাওয়া যায়নি');
      fs.rmSync(JAVA, { recursive: true, force: true });
      fs.renameSync(path.join(out, inner), JAVA);
    }
    if (!fs.existsSync(SM)) {
      let n = 11076708; // fallback; the newest number is read from Google's list
      try { const xml = await (await fetch('https://dl.google.com/android/repository/repository2-3.xml')).text(); const all = [...xml.matchAll(/commandlinetools-win-(\d+)_latest\.zip/g)].map(m => Number(m[1])); if (all.length) n = Math.max(...all); } catch {}
      const zip = path.join(tmp, 'cmd.zip');
      await download(`https://dl.google.com/android/repository/commandlinetools-win-${n}_latest.zip`, zip, 'Google-এর টুলস ডাউনলোড হচ্ছে');
      S.msg = 'টুলস খোলা হচ্ছে…';
      const out = path.join(tmp, 'cmd'); fs.mkdirSync(out);
      await run('tar', ['-xf', zip, '-C', out], 600000);
      const dest = path.join(sdk, 'cmdline-tools', 'latest');
      fs.rmSync(dest, { recursive: true, force: true }); fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.renameSync(path.join(out, 'cmdline-tools'), dest);
    }
    S.msg = 'লাইসেন্স গ্রহণ করা হচ্ছে…';
    await tool(SM, ['--sdk_root=' + sdk, '--licenses'], 'y\n'.repeat(80));
    if (!fs.existsSync(emu) || !fs.existsSync(path.join(sdk, 'system-images', 'android-34', 'google_apis_playstore', ARCH))) {
      S.msg = 'ইমুলেটার আর ফোনের ইমেজ নামছে (বড় ফাইল, সময় লাগবে)…';
      await tool(SM, ['--sdk_root=' + sdk, 'platform-tools', 'emulator', IMG], 'y\n'.repeat(20), 'ইমুলেটার ও ফোনের ইমেজ');
    }
    if (!(await run(emu, ['-list-avds']).catch(() => '')).split(/\r?\n/).includes(AVD_NAME)) {
      S.msg = 'ফোন বানানো হচ্ছে…';
      await makeAvd(AVD_NAME);
    }
    if (dev) db.avd[dev] = AVD_NAME; save();
    fs.rmSync(tmp, { recursive: true, force: true });
    let accel = '';
    try { await run(emu, ['-accel-check'], 20000); } catch (e) { accel = String((e && e.stdout) || e.message || ''); }
    S.msg = 'ফোন চালু হচ্ছে (প্রথমবার কয়েক মিনিট লাগে)…';
    tweakAvd(AVD_NAME); ensure(AVD_NAME).catch(() => {});
    S.done = true;
    S.msg = /not|fail|cannot|unavailable/i.test(accel) ? 'ফোন বানানো হয়েছে, কিন্তু পিসিতে Virtualization চালু নেই। BIOS-এ Virtualization (VT-x / SVM) চালু করুন, তারপর Windows Features-এ "Windows Hypervisor Platform" চালু করে পিসি রিস্টার্ট দিন।' : 'সেটআপ শেষ! ফোন চালু হচ্ছে। বাঁ দিকের মেনুর Apps-এ গিয়ে "Phone" চাপুন, ফোনের স্ক্রিন খুলবে। সেখানে Play Store-এ Google অ্যাকাউন্টে লগইন করুন।';
  }
  function startSetup(dev) {
    if (S.running) return;
    if (process.platform !== 'win32') { S.error = 'Android ফোন শুধু Windows-এ চলে'; return; }
    S.running = true; S.error = ''; S.done = false; S.msg = 'শুরু হচ্ছে…';
    doSetup(dev).catch(e => { S.error = 'সেটআপ হয়নি: ' + String(e && e.message || e).slice(0, 200); }).finally(() => { S.running = false; });
  }

  // ---- Phone inside Tab Nest: the phone runs without its own window; its screen is shown and controlled from Tab Nest ----
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const avdHome = () => process.env.ANDROID_AVD_HOME || path.join(os.homedir(), '.android', 'avd');
  function tweakAvd(name) { // a sharper-than-tiny but light screen (720x1600), keyboard on, no frame
    try {
      const f = path.join(avdHome(), name + '.avd', 'config.ini');
      const want = { 'hw.lcd.width': 720, 'hw.lcd.height': 1600, 'hw.lcd.density': 300, 'hw.keyboard': 'yes', 'showDeviceFrame': 'no', 'hw.ramSize': 2048 };
      let t = fs.readFileSync(f, 'utf8');
      for (const [k, v] of Object.entries(want)) { const re = new RegExp('^' + k.replace('.', '\\.') + '\\s*=.*$', 'm'); t = re.test(t) ? t.replace(re, `${k}=${v}`) : t.replace(/\s*$/, `\n${k}=${v}\n`); }
      fs.writeFileSync(f, t);
    } catch {}
  }
  async function makeAvd(name) {
    await tool(AM, ['create', 'avd', '-n', name, '-k', IMG, '-d', 'pixel_6', '--force'], 'no\n')
      .catch(() => tool(AM, ['create', 'avd', '-n', name, '-k', IMG, '--force'], 'no\n'));
    tweakAvd(name);
  }
  const avdList = async () => (await run(emu, ['-list-avds']).catch(() => '')).split(/\r?\n/).filter(x => /^[\w.-]+$/.test(x));
  const CLONE_PRE = 'Tabnest_Clone_'; // every cloned app lives in its own phone with this name
  const defaultAvd = async () => { const l = (await avdList()).filter(x => !x.startsWith(CLONE_PRE)); return l.includes(AVD_NAME) ? AVD_NAME : l[0] || ''; };
  const starting = new Map();
  async function ensure(avd) { // the phone is running and booted (started without a window if needed)
    let s = await serial(avd).catch(() => null);
    if (!s) {
      if (!starting.has(avd) || Date.now() - starting.get(avd) > 120000) {
        starting.set(avd, Date.now());
        spawn(emu, ['-avd', avd, '-no-window', '-no-boot-anim', '-netdelay', 'none', '-netspeed', 'full'], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
      }
      for (let i = 0; i < 90 && !s; i++) { await sleep(2000); s = await serial(avd).catch(() => null); }
      if (!s) throw new Error('phone did not start');
    }
    for (let i = 0; i < 120; i++) { if ((await run(adb, ['-s', s, 'shell', 'getprop', 'sys.boot_completed']).catch(() => '')).trim() === '1') { starting.delete(avd); return s; } await sleep(2000); }
    throw new Error('phone is still starting');
  }
  const adbBuf = (args, ms = 10000) => new Promise((ok, no) => execFile(adb, args, { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024, timeout: ms, windowsHide: true }, (e, out) => e ? no(e) : ok(out)));
  const q = v => "'" + String(v).replace(/'/g, "'\\''") + "'";
  const sh = (s, ...a) => run(adb, ['-s', s, 'shell', ...a], 15000).catch(() => '');
  const phone = {
    ensure, defaultAvd, avdList,
    async frame(s) { // raw screen: 12 or 16 byte header (width, height, format) then RGBA pixels
      const b = await adbBuf(['-s', s, 'exec-out', 'screencap']);
      if (b.length < 16) throw new Error('no frame');
      const w = b.readUInt32LE(0), h = b.readUInt32LE(4), off = b.length - w * h * 4;
      if (!w || !h || off < 12 || off > 64) throw new Error('bad frame');
      return { w, h, data: b.subarray(off) };
    },
    tap: (s, x, y) => sh(s, 'input', 'tap', String(Math.round(x)), String(Math.round(y))),
    swipe: (s, a, b, c, d, ms) => sh(s, 'input', 'swipe', ...[a, b, c, d].map(n => String(Math.round(n))), String(Math.max(30, Math.min(3000, Math.round(ms) || 200)))),
    key: (s, code) => sh(s, 'input', 'keyevent', String(code | 0)),
    text: (s, t) => sh(s, 'input', 'text', q(String(t).replace(/ /g, '%s').slice(0, 200))),
    volume: (s, pct) => sh(s, 'media', 'volume', '--stream', '3', '--set', String(Math.round(Math.max(0, Math.min(100, pct)) * 15 / 100))),
    async open(s, url) { // opens a link in the real app that owns it (TikTok link -> TikTok app), else the phone browser
      if (!/^(https?|market):\/\//i.test(url)) return;
      const host = (() => { try { return new URL(url).hostname.replace(/^(www|m|vm|vt)\./, ''); } catch { return ''; } })();
      const map = { 'tiktok.com': 'com.zhiliaoapp.musically', 'youtube.com': 'com.google.android.youtube', 'youtu.be': 'com.google.android.youtube', 'whatsapp.com': 'com.whatsapp', 'wa.me': 'com.whatsapp', 'instagram.com': 'com.instagram.android', 'facebook.com': 'com.facebook.katana', 'fb.watch': 'com.facebook.katana', 'x.com': 'com.twitter.android', 'twitter.com': 'com.twitter.android' };
      const pkg = Object.entries(map).find(([h]) => host === h || host.endsWith('.' + h));
      const has = pkg ? (await sh(s, 'pm', 'path', pkg[1])).includes('package:') || (await sh(s, 'pm', 'path', pkg[1] === 'com.zhiliaoapp.musically' ? 'com.ss.android.ugc.trill' : pkg[1])).includes('package:') : false;
      const p = pkg && has ? ((await sh(s, 'pm', 'path', pkg[1])).includes('package:') ? pkg[1] : 'com.ss.android.ugc.trill') : '';
      await sh(s, 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', q(url), ...(p ? ['-p', p] : []));
    },
    launch: (s, pkg) => PKG.test(pkg) ? sh(s, 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1') : '',
    remove(id) {
      if (!PKG.test(id) || FIXED_IDS.has(id)) return false; // the five main apps stay for ever
      delete db.lib[id]; delete db.ver[id]; db.gone[id] = 1;
      fs.rmSync(path.join(dir, 'apks', id), { recursive: true, force: true });
      for (const k of Object.keys(db.seeded)) db.seeded[k] = db.seeded[k].filter(x => x !== id);
      save(); return true;
    },
    apps: () => {
      const fixed = FIXED.map(([name, ...ids]) => { const id = ids.find(i => Object.hasOwn(db.lib, i)); return { id: id || ids[0], name, fixed: true, saved: !!id, icon: iconOf(id || ids[0]) }; });
      return [...fixed, ...Object.entries(db.lib).filter(([id]) => !FIXED_IDS.has(id)).map(([id, name]) => ({ id, name, icon: iconOf(id) }))];
    },
    async installed(s, pkg) { return (await sh(s, 'pm', 'path', pkg)).includes('package:'); },
    async clone() { // another phone: same apps (the saved ones install by themselves), its own logins
      const have = await avdList(); let n = 2; while (have.includes(`${AVD_NAME}_${n}`)) n++;
      const name = `${AVD_NAME}_${n}`; await makeAvd(name); return name;
    },
    async fill(s) { await share(s); }
  };


  // ---- Real app icons: the same icon the Play Store shows. Saved on this PC the first time an app is seen, then used everywhere. ----
  let nimg = null; try { nimg = require('electron').nativeImage; } catch {}
  const iconDir = path.join(dir, 'icons'), iconMem = new Map(), iconTry = new Map();
  function iconOf(id) {
    if (iconMem.has(id)) return iconMem.get(id);
    try { const u = 'data:image/png;base64,' + fs.readFileSync(path.join(iconDir, id + '.png')).toString('base64'); iconMem.set(id, u); return u; } catch { return ''; }
  }
  async function fetchIcon(id) {
    if (!PKG.test(id) || iconOf(id) || Date.now() - (iconTry.get(id) || 0) < 3600e3) return;
    iconTry.set(id, Date.now());
    try {
      const html = await (await fetch('https://play.google.com/store/apps/details?id=' + id + '&hl=en')).text();
      const m = /<meta property="og:image" content="([^"]+)"/.exec(html) || /itemprop="image" content="([^"]+)"/.exec(html);
      if (!m) return;
      const url = m[1].replace(/&amp;/g, '&').replace(/=[^=\/]*$/, '') + '=s256';
      if (!/^https:\/\/[\w.-]+\.(googleusercontent|ggpht)\.com\//.test(url)) return;
      const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
      let out = buf; const img = nimg ? nimg.createFromBuffer(buf) : null;
      if (img && !img.isEmpty()) out = img.resize({ width: 96, height: 96, quality: 'best' }).toPNG();
      if (out.length < 200) return;
      fs.mkdirSync(iconDir, { recursive: true }); fs.writeFileSync(path.join(iconDir, id + '.png'), out);
      iconMem.set(id, 'data:image/png;base64,' + out.toString('base64'));
    } catch { /* offline or blocked: the app keeps its plain logo, tried again later */ }
  }
  async function fetchIcons() { for (const id of new Set([...FIXED.map(f => f[1]), ...Object.keys(db.lib)])) await fetchIcon(id); }
  phone.icon = iconOf;

  // ---- Cloner: another copy of any app = its own phone with the same app, nothing logged in. ----
  // Real app = "WhatsApp"; copies = "WhatsApp 1", "WhatsApp 2" ... Closing the window keeps everything; deleting the clone clears it.
  const cloneSlug = x => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const appName = id => { const f = FIXED.find(x => x.slice(1).includes(id)); if (f) return f[0].replace(/\s*\(Twitter\)$/, ''); return db.lib[id] || nameOf(id); };
  const canClone = id => PKG.test(id) && (FIXED_IDS.has(id) || Object.hasOwn(db.lib, id)) && fs.existsSync(path.join(dir, 'apks', id));
  async function stopAvd(avd) {
    const s = await serial(avd).catch(() => null);
    if (s) await run(adb, ['-s', s, 'emu', 'kill'], 15000).catch(() => {});
  }
  Object.assign(phone, {
    canClone, stopAvd,
    async cloneApp(pkg) {
      if (!canClone(pkg)) throw new Error('not saved');
      const app = appName(pkg), used = new Set(Object.values(db.clones).filter(c => c.pkg === pkg).map(c => c.n));
      let n = 1; while (used.has(n)) n++;
      const avd = `${CLONE_PRE}${cloneSlug(app) || 'app'}_${n}`;
      if (!(await avdList()).includes(avd)) await makeAvd(avd);
      db.clones[avd] = { id: avd, pkg, app, n, avd, label: `${app} ${n}` };
      save(); return db.clones[avd];
    },
    clones: () => Object.values(db.clones).sort((a, b) => a.app.localeCompare(b.app) || a.n - b.n).map(c => ({ id: c.id, pkg: c.pkg, app: c.app, n: c.n, label: c.label, icon: iconOf(c.pkg) })),
    cloneGet: id => db.clones[id] || null,
    async deleteClone(id) {
      const c = db.clones[id]; if (!c) return false;
      await stopAvd(c.avd); await sleep(3000);
      await tool(AM, ['delete', 'avd', '-n', c.avd], '').catch(() => {});
      try { fs.rmSync(path.join(avdHome(), c.avd + '.avd'), { recursive: true, force: true }); fs.rmSync(path.join(avdHome(), c.avd + '.ini'), { force: true }); } catch {}
      delete db.clones[id]; delete db.seeded[c.avd]; save(); return true;
    }
  });
  // ---- Buttons inside real apps (Follow, Share ...): found on the screen like a person would, then tapped ----
  async function uiNodes(s) {
    const xml = await run(adb, ['-s', s, 'exec-out', 'uiautomator', 'dump', '/dev/tty'], 20000).catch(() => '');
    const out = [];
    for (const m of xml.matchAll(/<node [^>]*>/g)) {
      const t = m[0], g = k => ((new RegExp(`\\s${k}="([^"]*)"`)).exec(t) || [, ''])[1];
      const b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(t); if (!b) continue;
      out.push({ text: g('text'), desc: g('content-desc'), x: (+b[1] + +b[3]) / 2, y: (+b[2] + +b[4]) / 2, w: b[3] - b[1] });
    }
    return out;
  }
  async function tapButton(s, re, not) {
    const n = (await uiNodes(s)).find(x => (re.test(x.text) || re.test(x.desc)) && !(not && (not.test(x.text) || not.test(x.desc))));
    if (!n) return false;
    await phone.tap(s, n.x, n.y); return true;
  }
  phone.button = tapButton;
  // ---- Tab Nest Store inside the phone: a small page on this PC, opened in the phone's browser (10.0.2.2 = this PC) ----
  const TOKEN = require('crypto').randomBytes(12).toString('hex');
  let storePort = 0;
  async function storeApps(avd) {
    const s = await serial(avd).catch(() => null);
    const pk = s ? new Set((await run(adb, ['-s', s, 'shell', 'pm', 'list', 'packages']).catch(() => '')).split(/\r?\n/).map(x => x.replace('package:', '').trim())) : new Set();
    return Object.entries(db.lib).map(([id, name]) => ({ id, name, icon: iconOf(id), installed: pk.has(id) })).sort((a, b) => a.name.localeCompare(b.name));
  }
  async function getApp(avd, id) {
    const s = await serial(avd).catch(() => null), box = path.join(dir, 'apks', id);
    if (!s || !PKG.test(id) || !Object.hasOwn(db.lib, id) || !fs.existsSync(box)) return false;
    await installFrom(s, box); return true;
  }
  const PAGE = `<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><title>Tab Nest Store</title><body style="font:16px sans-serif;margin:0;background:#0b0f17;color:#dbe4ff"><h2 style="padding:14px 16px;margin:0;background:#10151f">Tab Nest Store</h2><div id=l style="padding:8px"></div><script>
const q=location.search;async function L(){const a=await (await fetch('api/apps'+q)).json();l.innerHTML=a.length?'':'<p style=padding:12px>No saved apps yet.</p>';for(const x of a){const d=document.createElement('div');d.style='display:flex;align-items:center;gap:10px;padding:12px;border-bottom:1px solid #1d2636';d.innerHTML='<b style=flex:1></b>';d.firstChild.textContent=x.name;const b=document.createElement('button');b.style='padding:9px 18px;border:0;border-radius:18px;background:#3b5bdb;color:#fff;font-size:15px';b.textContent=x.installed?'Installed':'Get';b.disabled=x.installed;b.onclick=async()=>{b.textContent='...';b.disabled=true;const r=await fetch('api/get'+q+'&id='+encodeURIComponent(x.id),{method:'POST'});b.textContent=(await r.json()).ok?'Installed':'Failed';};d.append(b);l.append(d);}}L();</script>`;
  const srv = require('http').createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x'), pre = '/' + TOKEN + '/';
      if (!u.pathname.startsWith(pre)) { res.writeHead(404).end(); return; }
      const p = u.pathname.slice(pre.length), avd = u.searchParams.get('avd') || '';
      if (p === '') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE); return; }
      if (p === 'api/apps') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(await storeApps(avd))); return; }
      if (p === 'api/get' && req.method === 'POST') { const ok = await getApp(avd, u.searchParams.get('id') || '').catch(() => false); res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok })); return; }
      res.writeHead(404).end();
    } catch { try { res.writeHead(500).end(); } catch {} }
  });
  srv.on('error', () => {});
  srv.listen(0, '127.0.0.1', () => { storePort = srv.address().port; });
  phone.storeApps = storeApps; phone.getApp = getApp;
  phone.setup = () => { startSetup(null); return { ...S }; };
  phone.setupStatus = () => ({ ...S });
  phone.storeWebUrl = avd => storePort ? `http://10.0.2.2:${storePort}/${TOKEN}/?avd=${encodeURIComponent(avd)}` : '';
  async function state(dev, windows) {
    if (windows) {
      preinstall();
      scanWindows(); // in the background, shown at the next refresh
      const all = new Map(Object.entries(db.winLib).map(([id, n]) => [id, n]));
      for (const [n, id] of WINDOWS) all.set(id, n);
      return { windows: true, apps: [{ n: 'Microsoft Store', id: 'store', i: true, p: true }, ...first([...all].map(([id, n]) => [n, id])).map(([n, id]) => ({ n, id, i: db.win.includes(id), saved: Object.hasOwn(db.winLib, id), p: PINNED.includes(n) }))] };
    }
    if (S.running || S.error || (S.done && S.msg && !fs.existsSync(adb))) return { needSetup: true, setup: { ...S }, apps: [] };
    if (!fs.existsSync(emu)) { startSetup(dev); return { needSetup: true, setup: { ...S }, apps: [] }; }
    const avds = (await run(emu, ['-list-avds'])).split(/\r?\n/).filter(x => /^[\w.-]+$/.test(x) && !x.startsWith(CLONE_PRE));
    if (!avds.length) { startSetup(dev); return { needSetup: true, setup: { ...S }, apps: [] }; }
    if (!avds.includes(db.avd[dev])) { db.avd[dev] = avds.includes(AVD_NAME) ? AVD_NAME : avds[0]; save(); } // the phone is chosen automatically
    const avd = db.avd[dev];
    if (avd && !S.autoOn && !(await serial(avd).catch(() => null))) { S.autoOn = true; ensure(avd).catch(() => {}); } // and started automatically, once
    let s = null, pk = '';
    if (avd) try { s = await serial(avd); if (s) pk = await run(adb, ['-s', s, 'shell', 'pm', 'list', 'packages']); } catch {}
    const have = new Set(pk.split(/\r?\n/).map(x => x.replace('package:', '')));
    if (s && pk) share(s); // in the background
    return { avds, avd, on: !!s, apps: [['Play Store', 'com.android.vending'], ...first(ANDROID), ...Object.entries(db.lib).filter(([id]) => !ANDROID.some(a => a[1] === id)).map(([id, n]) => [n, id])].map(([n, id]) => ({ n, id, i: have.has(id), saved: fs.existsSync(path.join(dir, 'apks', id)), icon: iconOf(id), p: n === 'Play Store' || PINNED.includes(n) })) };
  }
  async function act(dev, windows, op, id) {
    if (windows) {
      if (id === 'store') { spawn('explorer.exe', ['ms-windows-store://home'], { detached: true }); return ''; }
      if (!WINDOWS.some(a => a[1] === id) && !Object.hasOwn(db.winLib, id)) return 'Unknown app';
      if (op === 'open') { spawn('explorer.exe', ['shell:AppsFolder'], { detached: true }); return 'Apps ফোল্ডার থেকে অ্যাপটা খুলুন'; }
      try { await run('winget', ['install', '--id', id, '--source', 'msstore', '--exact', '--accept-package-agreements', '--accept-source-agreements'], 600000); }
      catch (e) { await run('winget', ['list', '--id', id, '--exact', '--accept-source-agreements'], 60000).catch(() => { throw e; }); } // already on this PC
      if (!db.win.includes(id)) db.win.push(id);
      save(); return 'ইনস্টল হয়েছে';
    }
    if (op === 'setup') { startSetup(dev); return 'সেটআপ শুরু হয়েছে, অপেক্ষা করুন…'; }
    const avds = (await run(emu, ['-list-avds'])).split(/\r?\n/);
    if (op === 'pick') { if (avds.includes(id)) { db.avd[dev] = id; save(); } return ''; }
    const avd = db.avd[dev];
    if (!avd || !avds.includes(avd)) return 'আগে একটা ফোন বাছুন';
    if (op === 'start') { ensure(avd).catch(() => {}); return 'ফোন চালু হচ্ছে'; }
    if (id !== 'com.android.vending' && !ANDROID.some(a => a[1] === id) && !Object.hasOwn(db.lib, id)) return 'Unknown app';
    const s = await serial(avd);
    if (!s) return 'আগে ফোন চালু করুন';
    if (op === 'get' && Object.hasOwn(db.lib, id)) {
      const box = path.join(dir, 'apks', id);
      if (fs.existsSync(box)) { await run(adb, ['-s', s, 'install-multiple', '-r', ...fs.readdirSync(box).map(f => path.join(box, f))], 300000); return 'ইনস্টল হয়েছে'; }
    }
    await run(adb, ['-s', s, 'shell', ...(op === 'open' ? ['monkey', '-p', id, '-c', 'android.intent.category.LAUNCHER', '1'] : ['am', 'start', '-a', 'android.intent.action.VIEW', '-d', 'market://details?id=' + id])]);
    return op === 'open' ? '' : 'ফোনের Play Store-এ Install চাপুন';
  }
  // Windows: the permanent apps are installed automatically (Microsoft Store has no official YouTube app).
  let installing = false;
  const tried = new Set();
  async function preinstall() {
    if (installing) return;
    installing = true;
    for (const [n, id] of WINDOWS) if (PINNED_WIN.includes(n) && !db.win.includes(id) && !tried.has(id) && !db.pre[id]) {
      tried.add(id); db.pre[id] = 1; save();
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
  // Saves newly downloaded apps from every running phone, even when the store page is closed.
  async function watch() {
    if (!fs.existsSync(adb)) return fetchIcons();
    try { for (const s of (await run(adb, ['devices'])).match(/^emulator-\d+(?=\s+device)/gm) || []) await share(s); } catch { /* adb not ready */ }
    fetchIcons();
  }
  return { state, act, phone, start() { setTimeout(async () => { if (os.totalmem() >= 8 * 1024 ** 3 && fs.existsSync(emu)) { const a = await defaultAvd().catch(() => ''); if (a) ensure(a).catch(() => {}); } }, 30000); // the phone starts with Tab Nest, so Play Store keeps the apps updated
    setTimeout(fetchIcons, 3000); setTimeout(watch, 5000); setInterval(watch, 30000); setTimeout(scanWindows, 15000); setInterval(scanWindows, 600000); setTimeout(updateWindows, 60000); setInterval(updateWindows, 3600000); } };
}
module.exports = { create };
