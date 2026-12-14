'use strict';
// Scripts run inside a video page when a control button is pressed.
// Sites change their layout often; a button that is not found is reported, never guessed.

// Runs in the page. Only acts when the button is in the matching state, so "like" never removes a like.
function pressInPage(action) {
  const host = location.hostname;
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
  const label = e => (e.getAttribute('aria-label') || e.innerText || '').trim().toLowerCase();
  const video = [...document.querySelectorAll('video')].find(seen);
  const centre = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const near = list => {
    if (!video) return list[0];
    const [x, y] = centre(video), far = e => { const [a, b] = centre(e); return Math.hypot(a - x, b - y); };
    return list.sort((a, b) => far(a) - far(b))[0];
  };
  const all = sel => [...document.querySelectorAll(sel)].map(e => e.closest('button,[role="button"]') || e).filter(seen);
  const byLabel = re => near(all('button,[role="button"],svg[aria-label]').filter(e => re.test(label(e) || label(e.querySelector('svg[aria-label]') || e))));
  const click = e => { if (!e) return false; e.click(); return true; };
  const tiktok = /(^|\.)tiktok\.com$/.test(host), youtube = /(^|\.)youtube\.com$/.test(host);

  if (action === 'like' || action === 'unlike') {
    const want = action === 'like';
    const b = tiktok ? near(all('[data-e2e="like-icon"],[data-e2e="browse-like-icon"]'))
      : youtube ? near(all('like-button-view-model button,#like-button button'))
      : byLabel(want ? /^like$/ : /^(unlike|remove like)$/);
    if (!b) return false;
    let pressed = b.getAttribute('aria-pressed');
    if (pressed === null && tiktok) { // TikTok shows a liked video with a red heart
      pressed = /254,\s*44,\s*85/.test([...b.querySelectorAll('svg,svg *')].map(n => { const c = getComputedStyle(n); return c.fill + ' ' + c.color; }).join(' ')) ? 'true' : 'false';
    }
    if (pressed !== null && (pressed === 'true') === want) return false;
    if (pressed === null && youtube) return false;
    return click(b);
  }
  if (action === 'follow' || action === 'unfollow') {
    const want = action === 'follow';
    if (youtube) {
      const b = near(all('yt-subscribe-button-view-model button,ytd-subscribe-button-renderer button,ytm-subscribe-button-renderer button'));
      if (!b || /^(subscribed|unsubscribe)/.test(label(b)) === want) return false;
      b.click();
      if (!want) setTimeout(() => {
        const item = [...document.querySelectorAll('tp-yt-paper-item,yt-list-item-view-model,ytm-menu-service-item-renderer')].find(e => /^unsubscribe/.test(label(e)));
        if (item) item.click();
        setTimeout(() => { const ok = document.querySelector('#confirm-button button,yt-confirm-dialog-renderer #confirm-button'); if (ok) ok.click(); }, 500);
      }, 500);
      return true;
    }
    if (tiktok) {
      const tb = near(all('[data-e2e="feed-follow"],[data-e2e="browse-follow"],[data-e2e="video-follow"],button[data-e2e*="follow"]'));
      if (!tb) return false;
      const tl = label(tb);
      if (want ? !/^follow$/.test(tl) : !/^(following|friends)$/.test(tl)) return false;
      return click(tb);
    }
    const b = byLabel(want ? /^follow( back| @?\S+)?$/ : /^(following|unfollow( @?\S+)?)$/);
    if (!click(b)) return false;
    if (!want) setTimeout(() => { const ok = [...document.querySelectorAll('button,[role="button"]')].find(e => e !== b && label(e) === 'unfollow'); if (ok) ok.click(); }, 500);
    return true;
  }
  if (action === 'share') {
    return click(tiktok ? near(all('[data-e2e="share-icon"],[data-e2e="browse-share-icon"]')) : byLabel(/^share( video)?\b/));
  }
  return false;
}

function scrollInPage(dir) {
  const video = [...document.querySelectorAll('video')].find(v => { const r = v.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; });
  const yt = document.querySelector(dir > 0 ? '#navigation-button-down button' : '#navigation-button-up button');
  if (yt && yt.getBoundingClientRect().height) { yt.click(); return true; }
  for (let e = video && video.parentElement; e; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) { e.scrollBy({ top: dir * e.clientHeight, behavior: 'smooth' }); return true; }
  }
  const page = document.scrollingElement;
  if (page && page.scrollHeight > innerHeight + 20) { scrollBy({ top: dir * innerHeight, behavior: 'smooth' }); return true; }
  return false; // the caller presses the arrow key instead
}


// Who owns the video on screen: used so "auto follow" never follows the same account twice.
function infoInPage() {
  const host = location.hostname.replace(/^www\./, '');
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
  const video = [...document.querySelectorAll('video')].find(seen);
  const vc = video ? (r => [r.left + r.width / 2, r.top + r.height / 2])(video.getBoundingClientRect()) : [innerWidth / 2, innerHeight / 2];
  const near = list => list.filter(seen).sort((a, b) => {
    const d = e => { const r = e.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - vc[0], r.top + r.height / 2 - vc[1]); };
    return d(a) - d(b);
  })[0];
  let author = '';
  const fromPath = /\/@([\w.\-]+)/.exec(location.pathname);
  if (/tiktok\.com$/.test(host)) {
    const e = near([...document.querySelectorAll('[data-e2e="video-author-uniqueid"],[data-e2e="browse-username"],[data-e2e="video-author-avatar"],a[href^="/@"]')]);
    if (e) { const m = /\/@([\w.\-]+)/.exec(e.getAttribute('href') || '') || null; author = m ? m[1] : (e.textContent || '').trim().replace(/^@/, ''); }
    if (!author && fromPath) author = fromPath[1];
  } else if (/youtube\.com$/.test(host)) {
    const e = near([...document.querySelectorAll('ytd-channel-name a,#channel-name a,a[href^="/@"],a[href^="/channel/"]')]);
    if (e) author = (e.getAttribute('href') || '').replace(/^\//, '');
  } else if (/instagram\.com$/.test(host)) {
    const e = near([...document.querySelectorAll('a[role="link"][href^="/"]')].filter(a => /^\/[\w.]+\/$/.test(a.getAttribute('href') || '')));
    if (e) author = e.getAttribute('href').replace(/\//g, '');
  } else if (/facebook\.com$/.test(host)) {
    const e = near([...document.querySelectorAll('h2 a[role="link"],h3 a[role="link"],a[aria-label][href*="facebook.com/"]')]);
    if (e) { try { author = new URL(e.href).pathname.replace(/^\//, '').split('/')[0] + (new URL(e.href).searchParams.get('id') || ''); } catch (_) {} }
  }
  if (!author && fromPath) author = fromPath[1];
  const key = author ? host + '|' + author.toLowerCase() : '';
  return { host, author, key, url: location.href };
}

// Share, then press the site's own "Copy link" button (the yellow one on TikTok). Returns true when it was pressed.
async function shareCopyInPage() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const label = e => (e.getAttribute('aria-label') || e.innerText || '').trim().toLowerCase();
  const tiktok = /(^|\.)tiktok\.com$/.test(location.hostname);
  const video = [...document.querySelectorAll('video')].find(v => { const r = v.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; });
  const centre = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const near = list => {
    if (!video) return list[0];
    const [x, y] = centre(video);
    return list.sort((a, b) => Math.hypot(...centre(a).map((v, i) => v - [x, y][i])) - Math.hypot(...centre(b).map((v, i) => v - [x, y][i])))[0];
  };
  const shareBtn = tiktok ? near([...document.querySelectorAll('[data-e2e="share-icon"],[data-e2e="browse-share-icon"]')].map(e => e.closest('button,[role="button"]') || e).filter(seen))
    : near([...document.querySelectorAll('button,[role="button"]')].filter(e => seen(e) && /^share( video)?\b/.test(label(e))));
  if (!shareBtn) return false;
  shareBtn.click();
  for (let i = 0; i < 12; i++) {
    await wait(250);
    const copy = [...document.querySelectorAll('[data-e2e="share-copy"],[data-e2e="share-link"],button,[role="button"],li,div[role="menuitem"]')]
      .find(e => seen(e) && (e.getAttribute('data-e2e') === 'share-copy' || /^copy( video)? link$/.test(label(e)) || /^copy link$/i.test((e.textContent || '').trim())));
    if (copy) {
      copy.click();
      await wait(500);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      const x = document.querySelector('[data-e2e="modal-close-inner-button"],button[aria-label="Close"],[aria-label="close"]');
      if (x && seen(x)) x.click();
      return true;
    }
  }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
  return false;
}

// Keeps a video playing: some sites (TikTok) start a moment after the page says it has loaded.
function keepPlayingInPage(wantMuted) {
  const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
  let n = 0;
  const go = () => {
    const vids = [...document.querySelectorAll('video')];
    const v = vids.find(seen) || vids[0];
    if (v) {
      if (wantMuted) v.muted = true;
      if (v.paused && !v.ended && !window.__tnPaused) v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
    }
    if (++n < 40) setTimeout(go, 1500);
  };
  go();
  return true;
}

const press = action => `(${pressInPage})(${JSON.stringify(String(action))})`;
const scroll = dir => `(${scrollInPage})(${dir > 0 ? 1 : -1})`;
const info = () => `(${infoInPage})()`;
const shareCopy = () => `(${shareCopyInPage})()`;
const keepPlaying = wantMuted => `(${keepPlayingInPage})(${wantMuted ? 'true' : 'false'})`;
module.exports = { press, scroll, info, shareCopy, keepPlaying };
