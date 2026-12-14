'use strict';
// Runs before any script of a website. Makes the browser details a site can read (platform, user agent data,
// canvas and graphics card name) agree with the chosen user agent, and stops them being a stable fingerprint.
const { contextBridge, ipcRenderer } = require('electron');
let fingerprintGuard = true;
try { fingerprintGuard = ipcRenderer.sendSync('tn:fp') !== false; } catch (e) { /* keep it on */ }
try {
  if (!fingerprintGuard) throw new Error('off for this account');
  contextBridge.executeInMainWorld({
    func: () => {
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
      def(N, 'hardwareConcurrency', ios ? 6 : 8);
      if ('deviceMemory' in N) def(N, 'deviceMemory', chromium ? (mobile ? 4 : 8) : undefined);
      def(N, 'maxTouchPoints', mobile ? 5 : 0);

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

      // graphics card name: the same plausible name for the chosen system instead of the real card
      safe(() => {
        const vendor = ios || /Macintosh/.test(ua) ? 'Apple Inc.' : 'Google Inc. (Intel)';
        const renderer = ios || /Macintosh/.test(ua) ? 'Apple GPU' : android ? 'Adreno (TM) 730' : 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)';
        for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
          if (!C) continue;
          const orig = C.prototype.getParameter;
          C.prototype.getParameter = function (p) { return p === 37445 ? vendor : p === 37446 ? renderer : orig.call(this, p); };
        }
      });
    }
  });
} catch (e) { /* older engine: pages simply keep their normal values */ }
