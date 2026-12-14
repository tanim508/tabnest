'use strict';
// PIN hashing, tracker blocking and download checks.
const { scryptSync, randomBytes, timingSafeEqual } = require('crypto');

const hashPin = (pin, salt = randomBytes(16).toString('hex')) => ({ salt, hash: scryptSync(pin, salt, 32).toString('hex') });
const checkPin = (pin, lock) => { try { return timingSafeEqual(Buffer.from(hashPin(pin, lock.salt).hash, 'hex'), Buffer.from(lock.hash, 'hex')); } catch { return false; } };
const validPin = p => /^.{4,32}$/.test(p);

const TRACKERS = ['doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'google-analytics.com', 'googletagservices.com', 'adservice.google.com',
  'scorecardresearch.com', 'quantserve.com', 'adnxs.com', 'adsrvr.org', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com', 'pubmatic.com', 'rubiconproject.com',
  'openx.net', 'amazon-adsystem.com', 'moatads.com', 'hotjar.com', 'mixpanel.com', 'fullstory.com', 'popads.net', 'popcash.net', 'propellerads.com', 'adsterra.com', 'mgid.com',
  'analytics.tiktok.com', 'bat.bing.com', 'clarity.ms', 'segment.io', 'amplitude.com', 'branch.io', 'appsflyer.com', 'adjust.com', 'nr-data.net', 'mc.yandex.ru', 'chartbeat.com', 'crazyegg.com',
  'ads-twitter.com', 'analytics.twitter.com', 'adsymptotic.com', '2mdn.net', 'serving-sys.com', 'casalemedia.com', 'smartadserver.com', 'adform.net', 'bidswitch.net',
  'demdex.net', 'everesttech.net', 'krxd.net', 'bluekai.com', 'exelator.com', 'tapad.com', 'liadm.com', '3lift.com', 'sharethrough.com', 'media.net', 'revcontent.com',
  'zedo.com', 'cloudflareinsights.com', 'heap.io', 'heapanalytics.com', 'statcounter.com', 'addthis.com', 'sharethis.com', 'yieldmo.com', 'adcolony.com', 'inmobi.com',
  'smaato.net', 'applovin.com', 'unityads.unity3d.com', 'ads.yahoo.com', 'pixel.quantserve.com', 'ib.adnxs.com', 'rlcdn.com', 'agkn.com', 'mathtag.com', 'turn.com'];
const isTracker = host => TRACKERS.some(d => host === d || host.endsWith('.' + d));
const isLocalHost = h => h === 'localhost' || h === '[::1]' || h.endsWith('.local') || h.endsWith('.localhost') || !h.includes('.') || /^(0\.|127\.|10\.|192\.168\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || /^\[(fe80|fc|fd)/i.test(h);
const isRisky = name => /\.(exe|msi|msix|msp|appx|bat|cmd|com|scr|pif|cpl|msc|ps1|psm1|vbs|vbe|vb|js|jse|wsf|wsh|hta|jar|jnlp|reg|lnk|url|scf|chm|apk|dll|iso|img|vhd|dmg|pkg|sh|app)$/i.test(String(name).trim());

const TRACK_PARAMS = /^(utm_\w+|fbclid|gclid|gclsrc|dclid|msclkid|igshid|mc_eid|mc_cid|yclid|ttclid|twclid|_ga|_gl|_hsenc|_hsmi|wickedid|oly_enc_id|oly_anon_id)$/i;
function stripTracking(url) {
  try {
    const u = new URL(url), bad = [...u.searchParams.keys()].filter(k => TRACK_PARAMS.test(k));
    if (!bad.length) return url;
    bad.forEach(k => u.searchParams.delete(k));
    return u.href;
  } catch { return url; }
}

// ---- Client hints (Sec-CH-UA...) must match the user agent, or they give the real browser away. ----
const isChromiumUA = ua => /Chrome\//.test(ua) && !/Firefox|FxiOS|CriOS|EdgiOS|iPhone|iPad|iPod/.test(ua);
function fixHints(headers) {
  const key = n => Object.keys(headers).find(k => k.toLowerCase() === n);
  const uaKey = key('user-agent'), ua = uaKey ? String(headers[uaKey]) : '';
  const hints = Object.keys(headers).filter(k => /^sec-ch-ua/i.test(k));
  if (!hints.length) return headers;
  if (!isChromiumUA(ua)) { hints.forEach(k => delete headers[k]); return headers; } // Firefox and Safari send none
  const ver = (/Chrome\/([\d.]+)/.exec(ua) || [])[1] || '140.0.0.0', mj = ver.split('.')[0];
  const brand = /Edg(?:A)?\//.test(ua) ? 'Microsoft Edge' : /OPR\//.test(ua) ? 'Opera' : /Vivaldi\//.test(ua) ? 'Vivaldi' : /YaBrowser\//.test(ua) ? 'Yandex' : /SamsungBrowser\//.test(ua) ? 'Samsung Internet' : 'Google Chrome';
  const plat = /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'Chrome OS' : 'Linux';
  const list = v => `\"Chromium\";v=\"${v}\", \"Not.A/Brand\";v=\"99\", \"${brand}\";v=\"${v}\"`;
  for (const k of hints) {
    const n = k.toLowerCase();
    if (n === 'sec-ch-ua') headers[k] = list(mj);
    else if (n === 'sec-ch-ua-mobile') headers[k] = /Mobile/.test(ua) ? '?1' : '?0';
    else if (n === 'sec-ch-ua-platform') headers[k] = `\"${plat}\"`;
    else if (n === 'sec-ch-ua-full-version-list') headers[k] = list(ver);
    else if (n === 'sec-ch-ua-full-version') headers[k] = `\"${ver}\"`;
    else delete headers[k]; // architecture, bitness, model... are never sent
  }
  return headers;
}

module.exports = { fixHints, isChromiumUA, stripTracking, hashPin, checkPin, validPin, isTracker, isLocalHost, isRisky };
