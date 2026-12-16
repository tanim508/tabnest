'use strict';
// Runs before the first paint: the saved light / dark choice and the animation preference are applied at once, so the loading screen never flashes the wrong colours.
(() => {
  const root = document.documentElement;
  let theme = 'light', lite = false;
  try { theme = localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'; lite = localStorage.getItem('tn-lite') === '1'; } catch {}
  root.dataset.theme = theme;
  if (lite) root.classList.add('lite');
  window.__tnBoot = performance.now();
})();
