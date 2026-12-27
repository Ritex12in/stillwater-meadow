// What the game tells the opening as it comes up (opening/opening.js), the full-screen button, and the "turn your
// phone sideways" prompt. Without an opening (a test's browser: boot.js) there is nobody to tell, and you are in at once.
const $ = (id) => document.getElementById(id);
let opening = null;
export const useOpening = (o) => { opening = o; };

/** How far the world is (0..1), and if given, what is being done to it. */
export function loadingStep(frac, text) { if (opening) opening.step(frac, text); }
/** Let the browser draw what has changed before the next (blocking) piece of work. */
export const paint = () => new Promise((resolve) => {
  let done = false;
  const go = () => { if (!done) { done = true; resolve(); } };
  requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 60); // a hidden tab gets no animation frames: don't wait for one forever
});
/** The world is on screen, behind the opening: `onStart({ first })` is called as you come into it (`first`: for the first time). */
export function loadingDone(onStart = () => {}) { if (opening) opening.ready(onStart); else onStart({ first: false, plain: true }); }
/** Is the opening's picture over everything? The world then stands still and is not drawn. */
export const covered = () => !!(opening && opening.covering);

export function initScreen() {
  // ── full screen ──
  const btn = $('fullscreenBtn'), root = document.documentElement;
  const request = root.requestFullscreen || root.webkitRequestFullscreen;
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  if (btn && request && exit) { // (iPhone browsers have no full screen for pages: the button stays hidden there)
    btn.hidden = false;
    const goFull = async () => {
      try {
        await request.call(root);
        // on a phone, full screen is also the moment the browser lets a page hold the screen sideways
        if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape').catch(() => {});
      } catch (e) { /* refused (not from a tap, or not allowed): nothing to do */ }
    };
    btn.addEventListener('click', () => { if (isFull()) exit.call(document); else goFull(); btn.blur(); });
    const sync = () => { btn.setAttribute('aria-pressed', String(isFull())); btn.title = isFull() ? 'Leave full screen' : 'Full screen'; btn.setAttribute('aria-label', btn.title); };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
  }

  // ── a phone held upright ──
  // (asked once, as the page opens. It came over the picture whenever the phone was turned while you walked, and under it the game went on; and every page is laid out for either way)
  const rotate = $('rotate'), skip = $('rotateSkip');
  if (rotate && window.matchMedia) {
    const upright = window.matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 600px)');
    let skipped = false;
    try { skipped = sessionStorage.getItem('meadow-upright') === '1'; } catch (e) { /* private window */ }
    const sync = () => { if (!upright.matches) skipped = true; rotate.hidden = skipped; };
    (upright.addEventListener ? upright.addEventListener('change', sync) : upright.addListener(sync));
    window.addEventListener('resize', sync); window.addEventListener('orientationchange', sync); // (some phones only report the turn this way)
    skip.addEventListener('click', () => { skipped = true; try { sessionStorage.setItem('meadow-upright', '1'); } catch (e) { /* private window */ } sync(); });
    sync();
  }
}
