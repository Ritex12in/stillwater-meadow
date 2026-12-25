// The woods out to the horizon (Ultra to 1200 m, High to 500; docs/beauty-and-discovery.md U5). world/wilds.js keeps the squares within 235 m
// of you; beyond them every hill was bare. Here the same squares are grown further out, and of each tree only its card is kept (world/farforest.js).
// growSquare gives the same trees every time, so a wood seen from a hilltop is there, tree for tree, when you reach it.
// Squares are taken SIDE x SIDE at a time, the nearest first, for a millisecond or two of each frame. The meshes that show them are made
// once, when the setting asks for them, and used again and again.
// Where no tree is drawn any more (and on Medium and Low past the squares about you) the ground itself takes a wood's colour: world/terrain.js.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { seasonState } from '../core/state.js';
import { camU, timeU } from '../core/materials.js';
import { TILE_N, CELL, groundU } from './terrain.js';
import { growSquare, WILD } from './wilds.js';
import { cardBlock, hasCards, writeCard, farForest, woodsU, NEAR_WOODS } from './farforest.js';

const S = TILE_N * CELL, SIDE = 4, B = S * SIDE, SLOTS = 1100; // (SLOTS: the most trees one block can show)
const group = new THREE.Group(), blocks = new Map(), spare = [], line = [];
let reach = 0, job = null, dropped = 0, seenX = Infinity, seenZ = Infinity, made = 0, season = null;

/** Distance from a spot to a block (0 inside it), and to its furthest corner. */
const near = (b, x, z) => Math.hypot(Math.max(b.ix * B - x, 0, x - b.ix * B - B), Math.max(b.iz * B - z, 0, z - b.iz * B - B));
const furthest = (b, x, z) => Math.hypot(Math.max(Math.abs(b.ix * B - x), Math.abs(b.ix * B + B - x)), Math.max(Math.abs(b.iz * B - z), Math.abs(b.iz * B + B - z)));
const wanted = (b, x, z, more = 0) => near(b, x, z) < reach + more && furthest(b, x, z) > NEAR_WOODS;

/** How far the woods are drawn (metres; 0: only the squares about you). */
export function setWoodReach(m) {
  if (!hasCards()) m = 0;
  groundU.woods.value.set(m || WILD.load, m ? 0.5 : 1);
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
/** Grow one block's squares and lay out its cards. A generator: it rests after each square. */
function* grow(b) {
  const trees = [];
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) { for (const t of growSquare(b.ix * SIDE + i, b.iz * SIDE + j)) trees.push(t); yield; }
  if (!trees.length) return;
  const card = spare.pop() || newCard(), n = Math.min(trees.length, SLOTS), born = timeU.value; b.card = card;
  dropped += trees.length - n;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const t = trees[i]; writeCard(card.arr, i, t); card.arr.aBorn[i] = born; if (t.y < lo) lo = t.y; if (t.y + 16 > hi) hi = t.y + 16; if (i % 200 === 199) yield; }
  card.geo.instanceCount = n;
  for (const k in card.arr) { const at = card.geo.attributes[k]; at.updateRange.count = n * at.itemSize; at.needsUpdate = true; }
  card.geo.boundingSphere.center.set((b.ix + 0.5) * B, (lo + hi) / 2, (b.iz + 0.5) * B); card.geo.boundingSphere.radius = Math.hypot(B * 0.72, (hi - lo) / 2) + 6;
  card.mesh.visible = true;
}
function newCard() { made++; const c = cardBlock(SLOTS); c.geo.boundingSphere = new THREE.Sphere(); group.add(c.mesh); return c; }

/** Once a frame: let go of the blocks left behind, ask for the ones come within reach, and grow for up to `ms` milliseconds. */
export function updateFarWoods(x, z, ms) {
  if (!reach) return;
  if (season !== seasonState.season) { season = seasonState.season; blocks.forEach(release); seenX = Infinity; } // (another season held, a debug command: every tree has another colour)
  let fresh = false;
  if (Math.hypot(x - seenX, z - seenZ) > 12) {
    seenX = x; seenZ = z;
    blocks.forEach((b, k) => { if (!wanted(b, x, z, B)) release(b, k); });
    fresh = !blocks.size;
    const i0 = Math.floor((x - reach) / B), i1 = Math.floor((x + reach) / B), j0 = Math.floor((z - reach) / B), j1 = Math.floor((z + reach) / B);
    for (let iz = j0; iz <= j1; iz++) for (let ix = i0; ix <= i1; ix++) { const k = ix + ':' + iz; if (blocks.has(k)) continue; const b = { ix, iz, card: null }; if (wanted(b, x, z)) { blocks.set(k, b); line.push(b); } }
    line.sort((a, b) => near(b, x, z) - near(a, x, z)); // (the nearest last: it is taken from the end)
  }
  const until = performance.now() + (fresh ? Math.max(ms, 300) : ms); // (nothing here yet: at the start, or carried off to another place. The nearest woods at once)
  while (performance.now() < until) {
    if (!job) { const b = line.pop(); if (!b) return; job = grow(b); job.of = b; }
    if (job.next().done) job = null;
  }
}
/** For tests and the debug panel. */
export const farWoodsStats = () => { let trees = 0; blocks.forEach((b) => { if (b.card) trees += b.card.geo.instanceCount; }); return { reach, blocks: blocks.size, waiting: line.length + (job ? 1 : 0), trees, meshes: made, dropped }; };
