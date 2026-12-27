// The woods out to the horizon (Ultra to 1200 m, High to 500; docs/beauty-and-discovery.md U5). world/wilds.js keeps the squares within 235 m
// of you; beyond them every hill was bare. Here the same squares are grown further out, and of each tree only its card is kept (world/farforest.js).
// growSquare gives the same trees every time, so a wood seen from a hilltop is there, tree for tree, when you reach it.
// Each block keeps its broadleaf trees: as the year turns they turn, each on a day of its own (features/seasons.js), and only their cards are written anew.
// Squares are taken SIDE x SIDE at a time, the nearest first, for a millisecond or two of each frame. The meshes that show them are made
// once, when the setting asks for them, and used again and again.
// Where no tree is drawn any more (and on Medium and Low past the squares about you) the ground itself takes a wood's colour: world/terrain.js.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { seasonState, world } from '../core/state.js';
import { camU, timeU } from '../core/materials.js';
import { TILE_N, CELL, groundU } from './terrain.js';
import { onRefold, touchedBox } from '../core/fold.js';
import { onTaken } from '../systems/taken.js';
import { growSquare, standing, WILD } from './wilds.js';
import { cardBlock, hasCards, writeCard, farForest, woodsU, NEAR_WOODS } from './farforest.js';
import { air, swift } from './aloft.js';

const S = TILE_N * CELL, SIDE = 4, B = S * SIDE, SLOTS = 1500; // (SLOTS: the most trees one block can show)
const group = new THREE.Group(), blocks = new Map(), spare = [], line = [];
let reach = 0, job = null, dropped = 0, seenX = Infinity, seenZ = Infinity, made = 0, season = NaN, round = null;

/** Distance from a spot to a block (0 inside it), and to its furthest corner. */
const near = (b, x, z) => Math.hypot(Math.max(b.ix * B - x, 0, x - b.ix * B - B), Math.max(b.iz * B - z, 0, z - b.iz * B - B));
const furthest = (b, x, z) => Math.hypot(Math.max(Math.abs(b.ix * B - x), Math.abs(b.ix * B + B - x)), Math.max(Math.abs(b.iz * B - z), Math.abs(b.iz * B + B - z)));
const wanted = (b, x, z, more = 0) => near(b, x, z) < reach + more && furthest(b, x, z) > NEAR_WOODS;

/** How far the woods are drawn (metres; 0: only the squares about you). */
export function setWoodReach(m) {
  if (!hasCards()) m = 0;
  groundU.woods.value.set(m || WILD.load, m ? 0.5 : 1, m || WILD.load);
  if (m === reach) return;
  reach = m; woodsU.value = m; seenX = Infinity;
  if (m && !group.parent) { scene.add(group); farForest.push(group); }
  blocks.forEach((b, k) => { if (!m || !wanted(b, camU.value.x, camU.value.z, B)) release(b, k); });
}
function release(b, k) {
  blocks.delete(k);
  if (b.card) { b.card.mesh.visible = false; spare.push(b.card); b.card = null; }
  const i = line.indexOf(b); if (i >= 0) line.splice(i, 1);
  if (job && job.of === b) job = null;
}
// (where the plane comes to show another face of the ball, its woods are grown anew)
onRefold((changed) => blocks.forEach((b, k) => { if (touchedBox(changed, b.ix * B, b.iz * B, (b.ix + 1) * B, (b.iz + 1) * B)) { release(b, k); seenX = Infinity; } }));
/** Grow one block's squares and lay out its cards. A generator: it rests after each square. */
function* grow(b) {
  const trees = [];
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { const all = growSquare(b.ix * SIDE + i, b.iz * SIDE + j), up = standing(all); if (up !== all) b.cut = true; for (const t of up) trees.push(t); yield; }
  if (!trees.length) return;
  const card = spare.pop() || newCard(), n = Math.min(trees.length, SLOTS), born = timeU.value; b.card = card;
  dropped += trees.length - n;
  let lo = Infinity, hi = -Infinity; b.leafy = []; b.season = seasonState.season;
  for (let i = 0; i < n; i++) { const t = trees[i]; writeCard(card.arr, i, t); if (t.type !== 'pine') b.leafy.push(i, t); card.arr.aBorn[i] = born; if (t.y < lo) lo = t.y; if (t.y + 16 > hi) hi = t.y + 16; if (i % 200 === 199) yield; }
  card.geo.instanceCount = n;
  for (const k in card.arr) { const at = card.geo.attributes[k]; at.updateRange.count = n * at.itemSize; at.needsUpdate = true; }
  card.geo.boundingSphere.center.set((b.ix + 0.5) * B, (lo + hi) / 2, (b.iz + 0.5) * B); card.geo.boundingSphere.radius = Math.hypot(B * 0.72, (hi - lo) / 2) + 6; card.geo.boundingSphere.top = hi;
  card.mesh.visible = true;
}
/** The next block in turn: give those of its trees that have turned since the last time their new colour. */
function turnLeaves() {
  const { value: b, done } = (round || (round = blocks.values())).next();
  if (done) round = null; else if (b.card && b.card.mesh.visible && b.season !== seasonState.season) {
    b.season = seasonState.season; let any = false;
    for (let k = 0; k < b.leafy.length; k += 2) if (world.tintTree(b.leafy[k + 1])) { writeCard(b.card.arr, b.leafy[k], b.leafy[k + 1]); any = true; }
    if (any) b.card.geo.attributes.aTint.needsUpdate = true;
  }
}
function newCard() { made++; const c = cardBlock(SLOTS); c.geo.boundingSphere = new THREE.Sphere(); group.add(c.mesh); return c; }

/** A tree has been felled (features/gather.js): its card goes, or, while its block is still growing, the block begins again. */
export function fellFar(t) {
  const k = Math.floor(t.x / B) + ':' + Math.floor(t.z / B), b = blocks.get(k); if (!b) return;
  if (!b.card) { if (job && job.of === b) { release(b, k); seenX = Infinity; } return; }
  const { arr, geo } = b.card, x = Math.fround(t.x), z = Math.fround(t.z);
  for (let i = 0; i < geo.instanceCount; i++) if (arr.aPos[i * 4] === x && arr.aPos[i * 4 + 2] === z) { arr.aSize[i * 4] = arr.aSize[i * 4 + 1] = 0; geo.attributes.aSize.needsUpdate = true; b.cut = true; return; }
}
// (one that has grown again: the blocks with felled trees in them are grown anew)
onTaken((id, what) => { if (id[0] !== 't' || what !== 'back') return; blocks.forEach((b, k) => { if (b.cut) release(b, k); }); seenX = Infinity; });

/** Once a frame: let go of the blocks left behind, ask for the ones come within reach, and grow for up to `ms` milliseconds. */
export function updateFarWoods(x, z, ms) {
  if (!reach) return;
  if (Math.abs(season - seasonState.season) > 0.05) { blocks.forEach(release); seenX = Infinity; } // (a season held for a look, or let go: every tree has another colour)
  season = seasonState.season; turnLeaves();
  let fresh = false;
  if (Math.hypot(x - seenX, z - seenZ) > 12) {
    seenX = x; seenZ = z;
    blocks.forEach((b, k) => { if (!wanted(b, x, z, B)) release(b, k); });
    if (swift()) { line.length = 0; blocks.forEach((b, k) => { if (!b.card) release(b, k); }); return; } // (at an aeroplane's speed none are grown: world/skywoods.js)
    fresh = !blocks.size && air.since > 30; // (come down from there, a little each frame)
    const i0 = Math.floor((x - reach) / B), i1 = Math.floor((x + reach) / B), j0 = Math.floor((z - reach) / B), j1 = Math.floor((z + reach) / B);
    for (let iz = j0; iz <= j1; iz++) for (let ix = i0; ix <= i1; ix++) { const k = ix + ':' + iz; if (blocks.has(k)) continue; const b = { ix, iz, card: null }; if (wanted(b, x, z)) { blocks.set(k, b); line.push(b); } }
    line.sort((a, b) => near(b, x, z) - near(a, x, z)); // (the nearest last: it is taken from the end)
  }
  if (swift()) return;
  const until = performance.now() + (fresh ? Math.max(ms, 300) : ms); // (nothing here yet: at the start, or carried off to another place. The nearest woods at once)
  while (performance.now() < until) {
    if (!job) { const b = line.pop(); if (!b) return; job = grow(b); job.of = b; }
    if (job.next().done) job = null;
  }
}
/** For tests and the debug panel. */
export const farWoodsStats = () => { let trees = 0; blocks.forEach((b) => { if (b.card) trees += b.card.geo.instanceCount; }); return { reach, blocks: blocks.size, waiting: line.length + (job ? 1 : 0), trees, meshes: made, dropped }; };
