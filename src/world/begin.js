// Where you begin. The page asks it as the world comes up (main.js), and so does the helper that makes the land there ready beforehand (core/beside.worker.js): both fold the
// plane by the same steps, one after another, so that it lies the same for both (core/fold.js).
import { travel, rebase, spotOf, squareAt, SIDE } from '../core/fold.js';
import { SPAWN, walkable, landNear } from '../core/shape.js';

/** To a spot. (A square across a cube's corner from it may be laid either of two ways, by whether anybody has looked there before you went. So it is always looked at.) */
function go(x, z) { const q = squareAt(x, z); for (const i of [-1, 1]) for (const j of [-1, 1]) squareAt(q.x + i * SIDE, q.z + j * SIDE); travel(x, z); }

/**
 * `last`: where you last were (systems/save.js lastSpot: a place on the ball, or a spot on the plane), or null: by the home lake. Gives the spot, on the plane as it lies
 * now, and `known`: what the land had to be asked for it, which takes a second or more; whoever is given that goes the same way without asking.
 */
export function beginAt(last, known = null) {
  let at = last, near = null; const now = () => (at.face === undefined ? at : spotOf(at)), dry = (p) => at.aboard || walkable(p.x, p.z); // (a place on the ball may show elsewhere after each step; aboard: out on the water, on the machine you were on, systems/ride.js)
  if (at) { let p = now(); go(p.x, p.z); p = now(); near = known ? known.near : dry(p) ? null : landNear(p.x, p.z); if (near) at = near; } // (a hair beyond the water's edge: on the nearest ground, not home on the other side of the world)
  let p = at && now(); const home = known ? known.home : !p || !dry(p); if (home) p = SPAWN; // (SPAWN afresh: home may show elsewhere on the plane by now)
  const { x, z } = p; go(x, z); const by = rebase(x, z) || { x: 0, z: 0 }; // (the other side of the world is by small numbers from the start, too)
  return { x: x + by.x, z: z + by.z, known: { near, home } };
}
