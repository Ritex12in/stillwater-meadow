// The height of the ground under what stands somewhere: asked of the land once, and known from then on by its place on the ball.
// Go far enough round (core/fold.js) and home comes to show in another square of the plane, with all that is built there. It is set down
// anew then, but it stands on the same ground: to work that land out again for it, its paths and rivers first, would hold the picture
// for some seconds, with you 10 km away.
//
// And what lies far from you is not asked about at all before you come. Begin a game far from home, and home's jetty, lamps and fire would
// have all of home's land worked out, for nobody to see. When you do come, the ground there has been made ready long since (world/landahead.js),
// and whatever is asked about it is known.
import { height, rawHeight } from './shape.js';
import { placeOf, spotOf } from './fold.js';
import { hooks } from './state.js';

const SEEN = 600, known = new Map(), waiting = new Map(); // (metres; waiting: what is to be done -> the spots it is waiting for)
let you = null, since = 0;
/** Whose coming it is that counts (`{ x, z }`: characters/player.js). */
export const seenBy = (who) => { you = who; };
const far = (x, z) => !!you && Math.hypot(x - you.x, z - you.z) > SEEN;
const keyOf = (p) => p.face + ':' + Math.round(p.a * 100) + ':' + Math.round(p.b * 100);
const later = (fn, p) => { if (!waiting.has(fn)) waiting.set(fn, new Map()); waiting.get(fn).set(keyOf(p), p); };
/** Do `fn` once you are near (x, z): now if you are, or else when you come. For what asks about the land there. */
export function whenNear(x, z, fn) { if (far(x, z)) later(fn, placeOf(x, z)); else fn(); }
/**
 * The ground's height at (x, z), for something that stands there (not for what walks about: each spot is kept). `ask`: whom to ask the first time.
 * `again`: what sets the thing down. With it, a spot far from you gets the bare land's height for now, a step or so from the right one, and `again` is called when you come.
 */
export function footing(x, z, ask = height, again = null) {
  const p = placeOf(x, z), k = keyOf(p);
  let y = known.get(k); if (y !== undefined) return y;
  if (again && far(x, z)) { later(again, p); return rawHeight(x, z); }
  known.set(k, (y = ask(x, z)));
  return y;
}
hooks.frame.push((dt) => {
  if (!waiting.size || (since += dt) < 0.4) return; since = 0;
  for (const [fn, spots] of [...waiting]) {
    let here = false; for (const [k, p] of spots) { const s = spotOf(p); if (!far(s.x, s.z)) { spots.delete(k); here = true; } }
    if (!spots.size) waiting.delete(fn); if (here) fn();
  }
});
