// What the land holds at a spot: the rule of core/goods.js, told by the game's own land, so that there is glass sand where
// you see the desert begin, copper where the mountains rise, and nothing under the sea. For whoever puts something
// in the ground (a vein, a seep, a stand of flax) or says what a place is good for. It changes over hundreds of metres, as the
// land does: ask it at the middle of a cell, not at every step.
import { PLANET, aimAt, read, noise4 } from './fold.js';
import { FOOT, DEGREES, shoreAt, coldBase, rainAt, swingAt, emberAt, homeFar } from './lie.js';
import { FOOT_BY, RANGE_FROM } from './measures.js';
import { goodsAt, heartOf } from './goods.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, like = { high: 0, inland: 0, warm: 0, cold: 0, wet: 0, fire: 0 };
/** What a spot is like, as goodsAt() wants it told (one object, used again at the next call), or null at sea. (`dry`: the ground stands out of the water there: hills by the coast do so beyond the planet's own shore line.) */
export function likeAt(x, z, dry = false) {
  if (shoreAt(x, z) <= 0 && !dry) return null;
  const warm = 18 - DEGREES * coldBase(x, z), d = homeFar(x, z); aimAt(x, z, true);
  let high = read(PLANET.high) + (noise4(FOOT, x, z) - 0.5) * FOOT_BY * 0.5; // (half of what wanders the feet of the ranges: with all of it every hill had its speck of copper)
  if (d < 1000 && high > RANGE_FROM) high = RANGE_FROM + (high - RANGE_FROM) * smooth(300, 1000, d); // (there are no mountains close about home, whatever the planet says: core/lie.js)
  like.high = Math.max(0, high); like.inland = Math.max(0, read(PLANET.shore)) / heartOf(PLANET); like.warm = warm; like.cold = warm - DEGREES * swingAt(x, z); like.wet = rainAt(x, z); like.fire = emberAt(x, z);
  return like;
}
/** How rich a spot is in each of the GOODS (core/goods.js), 0 (none) .. 1, into `out`; null at sea. From RICH on it is the country that thing is at home in. */
export function goodsOf(x, z, out = {}) { const c = likeAt(x, z); return c && goodsAt(c, out); }
