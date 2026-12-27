// Where in a far country a thing of the ground truly lies (world/veins.js), looked for by the helper beside the page (core/beside.worker.js, asked by world/landahead.js): on land nobody has asked about yet that takes from
// some milliseconds to some seconds. So a mark leads to a find from the first moment on. It led to the middle of a country rich in the thing, and jumped from there to whatever lay nearest when you came: over the ice of a
// pole, by night, it ran away from a flyer four times.
import { VEIN_CELL, veinOf } from './veins.js';
import { placeOf, spotOf } from '../core/fold.js';

/** How far about a place it is looked for (cells of 210 m), and how many finds are enough to choose from. */
const RINGS = 5, ENOUGH = 6;
const ROUND = []; for (let j = -RINGS; j <= RINGS; j++) for (let i = -RINGS; i <= RINGS; i++) if (Math.hypot(i, j) <= RINGS + 0.3) ROUND.push([i, j]); ROUND.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
/**
 * Look for the veins of a good about a place on the ball, a cell at a time, so that whoever asks can do something else between: true when it is done, and then `q.list` holds them, nearest that place first: `{ id, all, face, a, b }`.
 * `q`: `{ key, face, a, b }`. What it has got so far it keeps in `q` itself, by places on the ball: the plane may be laid anew between two cells.
 */
export function seekVeins(q) {
  const got = q.list || (q.list = []), n = q.n | 0, c = ROUND[n]; if (!c || got.length >= ENOUGH) return true; q.n = n + 1;
  const s = spotOf(q), v = veinOf(Math.floor(s.x / VEIN_CELL) + c[0], Math.floor(s.z / VEIN_CELL) + c[1]);
  if (v && v.good === q.key && !got.some((k) => k.id === v.id)) got.push({ id: v.id, all: v.all, ...placeOf(v.x, v.z) });
  return false;
}
