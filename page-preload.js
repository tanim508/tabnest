'use strict';
// Runs before any script of a website. Makes the browser details a site can read (platform, user agent data,
// canvas and graphics card name) agree with the chosen user agent, and stops them being a stable fingerprint.
const { contextBridge, ipcRenderer } = require('electron');
// The home screen and Tab Nest Store of a Cloud device (local pages) may talk to the app; main.js checks who is calling again.
if (location.protocol === 'file:' && /\/(clouddevice|cloudstore|cloudreal)\.html$/.test(location.pathname)) {
  const DEV = new Set(['cdev:state', 'cdev:real', 'cdev:install', 'cdev:uninstall', 'cdev:import', 'cdev:go', 'cdev:browser', 'cdev:clone']);
  contextBridge.exposeInMainWorld('tnDevice', { invoke: (ch, ...a) => DEV.has(ch) ? ipcRenderer.invoke(ch, ...a) : Promise.reject(new Error('blocked')) });
}
let fingerprintGuard = true, hw = null;
try { hw = ipcRenderer.sendSync('tn:hw'); } catch (e) { /* default values */ }
try { fingerprintGuard = ipcRenderer.sendSync('tn:fp') !== false; } catch (e) { /* keep it on */ }
try {
  if (!fingerprintGuard) throw new Error('off for this account');
  contextBridge.executeInMainWorld({
    func: (hwArg) => {
      const hwc = hwArg && hwArg.cores, hwm = hwArg && hwArg.mem, hwd = hwArg && hwArg.dpr;
      const safe = fn => { try { fn(); } catch (e) { /* a page must never break because of this */ } };
      const ua = String(navigator.userAgent), N = Navigator.prototype;
      const ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua), mobile = ios || android || /Mobi/.test(ua);
      const chromium = /Chrome\//.test(ua) && !/Firefox|FxiOS|CriOS|EdgiOS|iPhone|iPad|iPod/.test(ua);
      const firefox = /Firefox|FxiOS/.test(ua);
      const platform = ios ? (/iPad/.test(ua) ? 'iPad' : 'iPhone') : android ? 'Linux armv81' : /Windows/.test(ua) ? 'Win32' : /Macintosh/.test(ua) ? 'MacIntel' : 'Linux x86_64';
      const osName = android ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'Chrome OS' : 'Linux';
      const def = (obj, name, value) => safe(() => Object.defineProperty(obj, name, { get: () => value, configurable: true, enumerable: true }));

      def(N, 'platform', platform);
      def(N, 'vendor', chromium ? 'Google Inc.' : firefox ? '' : 'Apple Computer, Inc.');
      def(N, 'hardwareConcurrency', hwc || (ios ? 6 : 8));
      if ('deviceMemory' in N) def(N, 'deviceMemory', chromium ? (hwm || (mobile ? 4 : 8)) : undefined);
      def(N, 'maxTouchPoints', mobile ? 5 : 0);
      if (hwd && !mobile) safe(() => Object.defineProperty(window, 'devicePixelRatio', { get: () => hwd, configurable: true }));

      // navigator.userAgentData tells the real Chromium version; make it match the user agent (or hide it for Firefox / Safari)
      safe(() => {
        if (!('userAgentData' in N)) return;
        if (!chromium) return def(N, 'userAgentData', undefined);
        const full = (/Chrome\/([\d.]+)/.exec(ua) || [])[1] || '140.0.0.0', mj = full.split('.')[0];
        const name = /Edg(?:A)?\//.test(ua) ? 'Microsoft Edge' : /OPR\//.test(ua) ? 'Opera' : /Vivaldi\//.test(ua) ? 'Vivaldi' : /YaBrowser\//.test(ua) ? 'Yandex' : 'Google Chrome';
        const brands = [{ brand: 'Chromium', version: mj }, { brand: 'Not.A/Brand', version: '99' }, { brand: name, version: mj }];
        const fullList = brands.map(b => ({ brand: b.brand, version: b.brand === 'Not.A/Brand' ? '99.0.0.0' : full }));
        const data = Object.create(typeof NavigatorUAData !== 'undefined' ? NavigatorUAData.prototype : Object.prototype);
        const high = { brands, fullVersionList: fullList, mobile, platform: osName, platformVersion: android ? '14.0.0' : osName === 'Windows' ? '10.0.0' : '15.0.0',
          architecture: mobile ? '' : 'x86', bitness: mobile ? '' : '64', model: '', uaFullVersion: full, wow64: false };
        Object.defineProperties(data, {
          brands: { get: () => brands, enumerable: true }, mobile: { get: () => mobile, enumerable: true }, platform: { get: () => osName, enumerable: true },
          getHighEntropyValues: { value: hints => Promise.resolve(Object.fromEntries([['brands', brands], ['mobile', mobile], ['platform', osName],
            ...(Array.isArray(hints) ? hints : []).filter(h => Object.hasOwn(high, h)).map(h => [h, high[h]])])) },
          toJSON: { value: () => ({ brands, mobile, platform: osName }) }
        });
        def(N, 'userAgentData', data);
      });

      // no automation marker, languages of the account, plugin list like a real browser, no device names for cameras / microphones, no installed voices
      def(N, 'webdriver', false);
      const lng = String(hwArg && hwArg.lang || '').split(',').map(x => x.split(';')[0].trim()).filter(Boolean);
      if (lng.length) { def(N, 'language', lng[0]); def(N, 'languages', Object.freeze(lng.slice())); }
      safe(() => {
        if (mobile || !chromium) { def(N, 'plugins', Object.freeze([])); def(N, 'mimeTypes', Object.freeze([])); }
      });
      safe(() => {
        const MD = navigator.mediaDevices && Object.getPrototypeOf(navigator.mediaDevices);
        if (MD && MD.enumerateDevices) {
          const orig = MD.enumerateDevices;
          MD.enumerateDevices = function () { return orig.apply(this, arguments).then(l => l.map(d => ({ kind: d.kind, label: '', deviceId: '', groupId: '', toJSON() { return { kind: d.kind, label: '', deviceId: '', groupId: '' }; } }))); };
        }
      });
      safe(() => { if (window.speechSynthesis) window.speechSynthesis.getVoices = () => []; });
      safe(() => {
        const st = hwArg && hwArg.st; if (!st || !navigator.storage || !navigator.storage.estimate) return;
        const quota = Math.round(st * 1024 * 1024 * 1024 * 0.6), used = 1024 * 1024 * (30 + Math.floor(Math.random() * 400));
        navigator.storage.estimate = () => Promise.resolve({ quota, usage: used, usageDetails: {} });
      });
      safe(() => { if (navigator.permissions && navigator.permissions.query) { const q = navigator.permissions.query.bind(navigator.permissions); navigator.permissions.query = d => (d && ['camera', 'microphone', 'geolocation', 'notifications', 'midi', 'clipboard-read'].includes(d.name)) ? Promise.resolve(Object.assign(new EventTarget(), { name: d.name, state: 'prompt', onchange: null })) : q(d); } });

      // screen size of the chosen device, battery and network details that look like a real phone/PC instead of the real machine
      const hwW = hwArg && hwArg.w, hwH = hwArg && hwArg.h;
      if (hwW && hwH) safe(() => {
        const sp = Screen.prototype;
        for (const [k, v] of [['width', hwW], ['height', hwH], ['availWidth', hwW], ['availHeight', mobile ? hwH - 24 : hwH - 40], ['colorDepth', 24], ['pixelDepth', 24]]) def(sp, k, v);
      });
      if (hwArg) {
        safe(() => { if ('getBattery' in N) N.getBattery = function () { return Promise.resolve(Object.assign(new EventTarget(), { charging: !mobile, level: mobile ? 0.82 : 1, chargingTime: mobile ? Infinity : 0, dischargingTime: mobile ? 21600 : Infinity })); }; });
        safe(() => { if ('connection' in N) def(N, 'connection', Object.assign(new EventTarget(), { effectiveType: '4g', rtt: 50, downlink: 10, saveData: false, type: mobile ? 'cellular' : 'wifi' })); });
      }

      // a random mark that is the same only inside this one page load
      // TikTok signs its video requests from canvas and graphics data: changing them stops the videos. Only the browser identity is kept there.
      const relaxed = /(^|\.)(tiktok|tiktokv|tiktokcdn)\.com$/.test(location.hostname);
      if (relaxed) return;
      const seed = (Math.random() * 0xffffffff) >>> 0;
      const rnd = i => { let x = (seed ^ (i * 2654435761)) >>> 0; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; return x >>> 0; };

      // canvas: reading the picture back gets a few invisible changes, drawing on screen is untouched
      safe(() => {
        const Ctx = CanvasRenderingContext2D.prototype, Cv = HTMLCanvasElement.prototype;
        const getData = Ctx.getImageData, toURL = Cv.toDataURL, toBlob = Cv.toBlob;
        const mark = img => { const d = img.data, n = d.length; if (n < 64) return img; for (let i = 0; i < 12; i++) { const p = (rnd(i) % (n / 4)) * 4; d[p] = d[p] ^ 1; } return img; };
        const marked = cv => {
          if (cv.width < 16 || cv.height < 16 || cv.width * cv.height > 4096 * 4096) return null;
          const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
          const x = c.getContext('2d'); if (!x) return null;
          x.drawImage(cv, 0, 0);
          x.putImageData(mark(getData.call(x, 0, 0, c.width, c.height)), 0, 0);
          return c;
        };
        Ctx.getImageData = function (...a) { return mark(getData.apply(this, a)); };
        Cv.toDataURL = function (...a) { let c = null; try { c = marked(this); } catch (e) { c = null; } return toURL.apply(c || this, a); };
        Cv.toBlob = function (...a) { let c = null; try { c = marked(this); } catch (e) { c = null; } return toBlob.apply(c || this, a); };
      });

      // graphics card name: a plausible one that matches the chip of the chosen device instead of the real card
      safe(() => {
        const chip = String(hwArg && hwArg.chip || '');
        const apple = ios || /Macintosh/.test(ua) || /^Apple/.test(chip);
        let vendor = 'Google Inc. (Intel)', renderer = 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)';
        if (apple) { vendor = 'Apple Inc.'; renderer = 'Apple GPU'; }
        else if (android) {
          vendor = 'Qualcomm'; renderer = 'Adreno (TM) 730';
          if (/Snapdragon 8 Elite/.test(chip)) renderer = 'Adreno (TM) 830';
          else if (/Snapdragon 8 Gen 3|8s Gen 3/.test(chip)) renderer = 'Adreno (TM) 750';
          else if (/Snapdragon 8\+? Gen 2|7\+ Gen 3/.test(chip)) renderer = 'Adreno (TM) 740';
          else if (/Snapdragon 8\+? Gen 1|888/.test(chip)) renderer = 'Adreno (TM) 730';
          else if (/Snapdragon 8|7 Gen|7s Gen|870|865|778G|780G/.test(chip)) renderer = 'Adreno (TM) 650';
          else if (/Snapdragon/.test(chip)) renderer = 'Adreno (TM) 619';
          else if (/Exynos 2[1-9]\d\d|Exynos 2600|Exynos 2500|Tensor/.test(chip)) { vendor = 'ARM'; renderer = 'Mali-G715'; }
          else if (/Dimensity 9/.test(chip)) { vendor = 'ARM'; renderer = 'Mali-G720-Immortalis MC12'; }
          else if (/Dimensity|Helio|Exynos|Kirin|Unisoc|Tiger/.test(chip)) { vendor = 'ARM'; renderer = 'Mali-G57 MC2'; }
        }
        else if (/AMD|Ryzen/.test(chip)) renderer = 'ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)';
        else if (/Snapdragon X/.test(chip)) renderer = 'ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-85 GPU Direct3D11 vs_5_0 ps_5_0, D3D11)';
        else if (/Ultra [79]|i9|i7/.test(chip)) renderer = 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)';
        for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
          if (!C) continue;
          const orig = C.prototype.getParameter;
          C.prototype.getParameter = function (p) { return p === 37445 ? vendor : p === 37446 ? renderer : orig.call(this, p); };
        }
      });

      // audio: reading sound data back gets a tiny invisible change, so the audio fingerprint is not stable
      safe(() => {
        if (typeof AudioBuffer === 'undefined') return;
        const gcd = AudioBuffer.prototype.getChannelData;
        AudioBuffer.prototype.getChannelData = function (...a) {
          const d = gcd.apply(this, a);
          if (!this.__tnMarked && d.length > 64) { this.__tnMarked = true; for (let i = 0; i < 8; i++) { const k = rnd(i + 40) % d.length; d[k] += (rnd(i + 80) % 7 - 3) * 1e-7; } }
          return d;
        };
      });
    },
    args: [hw]
  });
} catch (e) { /* older engine: pages simply keep their normal values */ }
