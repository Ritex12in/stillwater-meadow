// Things kept at a place: where you last stood, your camp, the lanterns you have set down, the places you have found.
// The save holds where on the ball each is (its face, and how far from the face's middle: core/fold.js); its `x` and
// `z` say where that shows on the plane just now, which is another place each time you have gone round the ball (and
// `rot`, a turn about the upright, which way it faces there).
import { store } from './save.js';
import { placeOf, spotOf, angAt, folds } from '../core/fold.js';

const NOW = Symbol('now');
const where = (it) => { const n = it[NOW]; if (n.folds !== folds) { const p = spotOf(it); n.x = p.x; n.z = p.z; n.rot = it.turn === undefined ? undefined : it.turn - angAt(p.x, p.z); n.folds = folds; } return n; };
const place = { get x() { return where(this).x; }, get z() { return where(this).z; }, get rot() { return where(this).rot; } };
const cm = (v) => Math.round(v * 100) / 100;
/** A thing to be kept: `it` with the spot it is at now as `x` and `z`, or, out of the save, with its place on the ball. (Its `x`, `z` and `rot` cannot be set: to move it, keep another.) */
export function keep(it) {
  if (!it || it[NOW]) return it;
  const { x, z, rot, ...rest } = it, p = it.face === undefined ? placeOf(x, z) : it, k = Object.assign(Object.create(place), rest, { face: p.face, a: cm(p.a), b: cm(p.b) }); if (rot !== undefined && p !== it) k.turn = Math.round((rot + angAt(x, z)) * 1000) / 1000;
  Object.defineProperty(k, NOW, { value: { folds: -1, x: 0, z: 0, rot: 0 } });
  return k;
}
/** A plain copy of a kept thing: its own fields, with where it shows now. */
export const plain = (it) => (it ? Object.assign({}, it, { x: it.x, z: it.z }) : it);
/** The name of a kept place, or of a mark, in the middle of a sentence: "the old dome", "your furnace"; and what a goal leads to is mostly no place but a thing, "the iron ore". */
export const nameIn = ({ id = '', name }) => (/^(goal|land|vein):/.test(id) && !/ [A-Z]/.test(name) ? (/^(the|your|an?) /i.test(name) ? '' : 'the ') + name[0].toLowerCase() + name.slice(1) : String(name).replace(/^(The|Your|An?) /, (w) => w.toLowerCase()));
const good = (it) => it && Number.isFinite(it.a) && Number.isFinite(it.b) && it.face >= 0 && it.face < 6;
for (const k of ['where', 'camp', 'track', 'aside', 'crew']) if (store[k]) { if (good(store[k])) store[k] = keep(store[k]); else delete store[k]; }
if (store.landed && store.landed.at) { if (good(store.landed.at)) store.landed.at = keep(store.landed.at); else delete store.landed.at; }
for (const k of ['lanterns', 'found', 'waypoints', 'built', 'machines', 'beds']) if (Array.isArray(store[k])) store[k] = store[k].filter(good).map(keep);
