// What you have taken from the land, and what is left of it (docs/around-the-world.md, section 3). A vein and a rock, once
// taken, are gone for good; a felled tree stands again after ten days, and a picked bush has berries again after three. Only what
// has been touched is saved, each by its own name on the ball: all else is as the land grows it (world/veins.js, world/wilds.js).
//
// store.veins = { left: { id: units left, 0 for gone }, cut: { id: the day it was felled or picked }, got: { good: how many you have gathered in all },
//   known: [the veins you have found: { id, good, and where }], heard: { good: the find of it nearest to your workshop that a page has told you of }, heaps: [what you have put down: { type, key, n, list, and where }] }
import { store } from './save.js';
import { keep } from './kept.js';
import { daysGone } from './clock.js';

/** After how many days a thing is there again, by the first letter of its name: a tree, a bush's berries. */
export const AGAIN = { t: 10, b: 3 };
const V = store.veins = Object.assign({ left: {}, cut: {}, got: {}, known: [], heaps: [], heard: {} }, store.veins);
const sound = (it) => it && Number.isFinite(it.a) && Number.isFinite(it.b) && it.face >= 0 && it.face < 6;
V.known = V.known.filter(sound).map(keep); V.heaps = V.heaps.filter(sound).map(keep); for (const k in V.heard) if (sound(V.heard[k])) V.heard[k] = keep(V.heard[k]); else delete V.heard[k];
for (const id in V.left) if (id[0] === 't') delete V.left[id]; // (a tree with a notch in it has healed)

const cuts = new Map(), told = new Set(); // (what is felled or picked, by the square it stands in: asked of every tree, so quick to say no)
const note = (id) => { const dot = id.indexOf('.'), cell = id.slice(0, dot); if (!cuts.has(cell)) cuts.set(cell, new Set()); cuts.get(cell).add(+id.slice(dot + 1)); };
for (const id in V.cut) note(id);
const tell = (id, what) => { for (const fn of told) fn(id, what); };
/** Be told when something was taken (`what`: 'left' some of it, 'gone' all of it, 'back' it stands there again). */
export const onTaken = (fn) => { told.add(fn); };

/** How many units are left in a thing that had `all`. */
export const leftOf = (id, all) => { const n = V.left[id]; return n === undefined ? all : n; };
/** Take up to `n` units out of a thing that had `all`: how many it gave. */
export function takeFrom(id, all, n) {
  const was = leftOf(id, all), got = Math.min(was, n); if (got <= 0) return 0;
  V.left[id] = was - got; tell(id, was > got ? 'left' : 'gone');
  return got;
}
/** A tree falls, or a bush is picked: gone for so many days. */
export function cut(id) { delete V.left[id]; V.cut[id] = Math.round(daysGone() * 100) / 100; note(id); tell(id, 'gone'); }
/** What is cut in a square, as the set of its numbers there, or undefined: `cell` is 't' or 'b' and the square's own name (core/fold.js cellOf). */
export const cutIn = (cell) => cuts.get(cell);
/** Let stand again what has had its time. (Once a few seconds is enough. If the clock was put back, a felled tree is not older than now.) */
export function growBack() {
  const now = daysGone();
  for (const id in V.cut) { if (V.cut[id] > now) V.cut[id] = now; if (now - V.cut[id] < AGAIN[id[0]]) continue; delete V.cut[id]; const dot = id.indexOf('.'), cell = id.slice(0, dot), s = cuts.get(cell); if (s) { s.delete(+id.slice(dot + 1)); if (!s.size) cuts.delete(cell); } tell(id, 'back'); }
}

/** What a thing of the land is called here: 't' a tree, 'r' a boulder, 'b' a berry bush, then the square it grew in and its number there. */
export const nameOf = (sort, it) => sort + it.cell + '.' + it.k;
const even = (v, least, most) => 2 * Math.round(Math.min(most, Math.max(least, v)) / 2);
/** How much wood a tree has, stone a boulder, berries a bush: by its size. (The small ones that lie about: a few pieces, by hand in a moment. They gave nothing, and said nothing, and were the first anybody tried.) */
export const woodIn = (t) => even(8 * t.s * t.s + 4 * t.s, 8, 40), stoneIn = (r) => (r.s > 0.5 ? even(4 + 10 * r.s * r.s, 6, 60) : even(10 * r.s, 2, 4)), berriesIn = (b) => 2 + Math.round(b.s * 3);

/** The whole of it, for features/gather.js and tests. */
export const taken = V;
