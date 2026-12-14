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
    const pressed = b.getAttribute('aria-pressed');
    if (pressed !== null && (pressed === 'true') === want) return false;
    if (pressed === null && (tiktok || youtube)) return false;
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

const press = action => `(${pressInPage})(${JSON.stringify(String(action))})`;
const scroll = dir => `(${scrollInPage})(${dir > 0 ? 1 : -1})`;
module.exports = { press, scroll };
