// The figures, worked out beside the page. To sculpt you, your friend, the skipper and the pets takes the better part of ten seconds (core/sculpt.js), and your warm clothes
// later (features/clothes.js) halted the game for five. A helper (core/beside.js) does it beforehand: it builds each figure by the page's own code, and sends over what its
// sculptures came to (core/noted.js). What has not come when the page wants it, the page sculpts itself.
import { HANDS, early, helper } from '../core/beside.js';
import { keep, kept, onWithout } from '../core/noted.js';

const asked = new Map(), waiting = new Set(), hands = new Set(); let own = false; // (asked: name → has it come?; hands: the helpers at it; own: by one that does nothing else)
onWithout((is) => hands.forEach((h) => h.say({ made: is }))); // (it need not be made any more)
const news = () => waiting.forEach((look) => look());
/** Have these figures made (their names in cast.js), one after another: by a helper taken on for it and let go when it is done, or on a small computer by the land's, when that has nothing else to do. */
export function askFigures(names) {
  names = names.filter((n) => !asked.has(n)); if (!names.length) return;
  own = HANDS > 1 || !early.land || early.land.gone; const mine = own, h = mine ? helper() : early.land; if (!h) return; let left = names.length; hands.add(h);
  names.forEach((n) => asked.set(n, false));
  h.hear('figure', (m) => { keep(m.is, m.figure); asked.set(m.name, true); if (!--left) { hands.delete(h); if (mine) h.end(); } news(); });
  h.whenGone(() => { hands.delete(h); names.forEach((n) => { if (!asked.get(n)) asked.delete(n); }); news(); });
  h.say({ figures: names });
}
/** Wait until these have come: true if they have, false if they never will, or not within `most` seconds. */
export const figuresHere = (names, most = 30) => new Promise((done) => {
  const end = (yes) => { clearTimeout(late); waiting.delete(look); done(yes); }, late = setTimeout(() => end(false), most * 1000);
  const look = () => { if (names.some((n) => !asked.has(n))) end(false); else if (names.every((n) => asked.get(n))) end(true); };
  waiting.add(look); look();
});
/** As the world comes up (main.js): wait for the last of those the page needs next, if they are being made by a helper that does nothing else: to sculpt them here would take as long. */
export const figuresReady = (last) => (own && asked.has(last) ? figuresHere([last], 8) : null);
/** For tests: who has come, who is still to come, and how many are still to be built. */
export const figuresView = () => ({ come: [...asked].filter(([, y]) => y).map(([n]) => n), coming: [...asked].filter(([, y]) => !y).map(([n]) => n), kept: kept() });
