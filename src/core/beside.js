// The page's helpers: workers that work something out beside it while it is busy with other things (beside.worker.js). One makes the land ready (world/landahead.js), another
// the figures (characters/figures.js), a third grows the trees (world/alltrees.js), from the first moment on (boot.js). Where there can be none, or one fails, the page does all of it itself, as it always did.

/** How many may be at work while the world comes up: two where there are cores enough, else one, for the land first and then the figures. */
export const HANDS = (navigator.hardwareConcurrency || 4) > 4 ? 2 : 1;
/** The land's helper: set going before the land's own files are loaded (boot.js), then in the hands of world/landahead.js. And the one that grows the trees, until they have come (core/assets.js). */
export const early = { land: null, trees: null };

/**
 * A helper, or null where there can be none. `say(message, goes)`: tell it something (`goes`: the buffers that are handed over, not copied). `hear(word, fn)`: listen to what it
 * says; the first word of a message says what it is, and what comes before anybody listens is kept. `end()`: let it go. `whenGone(fn)`: it was let go, or it failed.
 */
export function helper() {
  let w; try { w = new Worker(new URL('./beside.worker.js', import.meta.url), { type: 'module' }); } catch (e) { return null; }
  const ears = {}, unheard = {}, tell = [], h = {
    gone: false,
    say: (m, goes = []) => { if (!h.gone) w.postMessage(m, goes); },
    hear: (word, fn) => { ears[word] = fn; (unheard[word] || []).splice(0).forEach(fn); },
    whenGone: (fn) => { if (h.gone) fn(); else tell.push(fn); },
    end: () => { if (h.gone) return; h.gone = true; w.terminate(); tell.forEach((fn) => fn()); },
  };
  const lost = (why) => { if (!h.gone) console.warn('A helper beside the page: ' + why); h.end(); };
  w.onerror = (e) => lost(e.message || 'could not be started');
  w.onmessage = (e) => { const word = Object.keys(e.data)[0]; if (word === 'failed') lost(e.data.failed); else if (ears[word]) ears[word](e.data); else (unheard[word] ||= []).push(e.data); };
  return h;
}
