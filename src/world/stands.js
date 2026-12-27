// Where the wild trees stand: woods that have grown, not trees strewn about (the owner, 2026-12-26: "rework on tree distribution and clustering"). Before, each square of land threw
// 96 trees at itself and kept those that found room: dots of one size, evenly apart, bare ground between them and no edge to a wood. What makes a wood look grown is that its trees
// came one after another and took each other's room. So here they are set in four layers, the greatest first, and each goes by those above it:
//   0  old trees, few and far apart, broad;      1  full-grown ones between them;      2  half-grown ones, where the light still comes in;      3  the young, close about their parents.
// Each layer has a grid of its own (LAYER) with one seed to a cell. A seed comes up by the chance its place gives it (`sown`); of two of the same layer that would share their crowns' room the
// more vigorous stays, and none stays under the crown of a greater one (`standing`). That needs only the seeds round about, never the order they are asked in, so every square of land comes out
// the same whichever way you come to it, and there is no seam between two squares or two faces of the ball.
//
// What a place gives them: how far inside a wood it is (core/shape.js weaveAt: a wood has an edge, with a mantle of low young trees before the full height); how old the wood is there (old wood
// high and open, young wood low and close, by a slow noise); gaps where an old tree fell, with young ones crowding in; and in open country families, a broad old tree with some of its young to one
// side of it, single old trees, copses, and rows along the brooks and the shores. The kinds go by the ground, asked every 14.4 m (`nodeAt`): a wood is of one kind with a companion in clumps, its
// young are of their parents' kind, and the ones that want light stand at its edge.
//
// Here is only which trees would stand and what they are. Whether the very spot will have them (water, trails, rock, somebody's camp), and how each looks, is world/wilds.js growSquare.
import { TAU, mulberry32, hash, smooth, clamp } from '../core/math.js';
import { field, noise1, noise4, cellOf, cellCache, onHomeMoved, onRefold, PLANET } from '../core/fold.js';
import { height, coldBase, moistAt, coldAt, snowCold, dryOf, lushOf, snowOf, hotLand, slopeLook, feltHeight, aboveTrees, TREELINE, groveAt, woodAt, woodedOf, weaveAt, swirlAt, evenly, coverOf, lakeAt, trailDist, riverNear, WORLD } from '../core/shape.js';
import { biomesAt } from '../core/biome.js';
import { fieldAt, turnedAt, TURNED } from '../core/fields.js';
import { col } from '../core/materials.js';
import { deepOf, openOf, rowAt, kindsAt, crooked, FAM_KEYS } from './species.js';

/** The side (m) of a tile, for which the seeds are worked out and kept together: a quarter of a square's. Nothing looks further than this, so a tile hangs on the eight about it and no more. */
export const TILE = 14.4;
/**
 * The layers: `n` by `n` cells to a tile; the first of its trees' numbers in a square (they are what a felled tree is remembered by: systems/taken.js); how large its trees are; how much of their
 * two crowns' reach two of the same layer keep between them; how much of a greater one's crown is closed to them, and how much of their own must be clear of it; and the widest crown reckoned with.
 */
const LAYER = [
  { n: 1, first: 0, s: [1.6, 2.05], apart: 0.72, under: 0, own: 0, wide: 8.7 },
  { n: 2, first: 16, s: [1.3, 1.65], apart: 0.6, under: 0.84, own: 0.5, wide: 7 },
  { n: 3, first: 80, s: [0.8, 1.05], apart: 0.68, under: 0.8, own: 0.38, wide: 4.6 },
  { n: 4, first: 224, s: [0.42, 0.64], apart: 0.7, under: 0.7, own: 0.35, wide: 3 },
];
/** How far (m) a tree of size 1 spreads its crown, by its kind (all but the last few leaves). */
export const WIDE = { common: 2.0, maple: 3.6, birch: 2.05, normal: 2.8, giant: 4.3, willow: 3.6, oak: 5.3, japanesemaple: 2.8, cloudpine: 3.5, baobab: 3.4, acacia: 4.6, wisteria: 4.3, bamboo: 2.9, deadtree: 2.4, pine: 1.9, slimpine: 1.65, blossom: 2.9, bonsai: 2.9 };
/** Which kinds grow taller than the rest, and by how much: the narrow ones, so that a wood of them closes overhead with no more trees than one of maples. */
const TALL = { common: 1.22, birch: 1.22, pine: 1.28, slimpine: 1.32, normal: 1.08, deadtree: 1.15 };
/** Blossom trees keep sizes of their own, saplings to great old ones; the greatest only deep in a grove. */
const BLOSSOM = [[1.7, 2.2], [1.15, 1.6], [0.72, 1.02], [0.46, 0.66]], GREAT = [2.4, 3.1];
/** How many of a layer's seeds come up: in a young wood, a full-grown one, an old one, in a copse in open country, and (the younger layers) along a wood's edge; and how many more where the wood is of a narrow kind (NARROW): its old trees leave more light, and it takes more of them to close it. */
const YOUNG = [0.02, 0.42, 0.55, 0.05], GROWN = [0.34, 0.95, 0.1, 0.03], OLD = [0.92, 0.55, 0.06, 0.04], COPSE = [0.5, 0.55, 0.34, 0.2], EDGE = [0, 0, 0.4, 0.16], NARROW = [0, 0.45, 0.1, 0];
/** The young of a lone old tree, and a row by the water: as many at most; and the most of a layer's seeds that can come up anywhere (the rest need not be asked about). */
const KIN = [0, 0.22, 0.34, 0.26], ROW = [0.4, 0.66, 0.4, 0.22], MOST = LAYER.map((_, l) => Math.max(YOUNG[l], OLD[l] + NARROW[l], GROWN[l] + NARROW[l], COPSE[l], 1.1 * EDGE[l], KIN[l], ROW[l]));

const AGES = field(0.0085, 141), GAPS = field(0.045, 142), MIX = field(0.06, 144), MATES = field(0.038, 148), RAGGED = field(0.07, 146), CHERRIES = field(0.045, 152);
/** The kinds whose woods wild cherries come up in, where it is light. */
const LEAFY = new Set(['common', 'maple', 'birch', 'normal', 'oak', 'willow']);

// ── The ground, every 14.4 m ───────────────────────────────────
const heights = cellCache(TILE, 16000, TILE * 2), nodes = cellCache(TILE, 9000, TILE * 3), tiles = cellCache(TILE, 4000, TILE * 5);
let models = null;
/** The models there are (core/assets.js): kinds that are not there are not grown. */
function withKinds(m) { if (m !== models) { models = m; letGo(); } }
/** The tiles last asked for, by the last five bits of their two numbers: one is asked for some hundred times to a square, and a look into the great cache is dear. */
const lately = new Array(1024).fill(null);
function letGo() { nodes.clear(); tiles.clear(); lately.fill(null); }
onHomeMoved(letGo); onRefold(() => lately.fill(null));
const heightAt = (i, j) => { const h = heights.get(i, j); return h === undefined ? heights.set(i, j, height(i * TILE, j * TILE)) : h; };
const lie = [0, 0], BARE = { bank: 99, trail: 99, turned: 0 };
/** What the seeds take from between the nodes about them (`mix`), each its place in a node's row of numbers `v`: how much of the ground is wood, and the weave there; the swirl; how old the woods are; and so on, see nodeAt. */
const SHARE = 0, WAVE = 1, SX = 2, SZ = 3, AGE = 4, MILD = 5, SOLO = 6, THRIVE = 7, GROVE = 8, LINE = 9, COLD = 10, FIELD = 11, NOTHING = [0, 1, 0, 0, 0.5, 0, 0, 0.6, 0, 1, 0, 0];
function nodeAt(i, j) {
  const known = nodes.get(i, j); if (known) return known;
  const x = i * TILE, z = j * TILE, h = heightAt(i, j), lt = lakeAt(x, z).t(x, z), n = Object.assign({ i, j, x, z, h, lt, barren: true, kinds: null, narrow: -1, v: Float64Array.from(NOTHING) }, BARE), v = n.v;
  if (h < 0.2 && lt > 1.4) return nodes.set(i, j, n); // (the sea)
  const base = coldBase(x, z); lie[0] = (heightAt(i + 1, j) - heightAt(i - 1, j)) / (2 * TILE); lie[1] = (heightAt(i, j + 1) - heightAt(i, j - 1)) / (2 * TILE);
  const north = slopeLook(x, z, h, base, lie).north, felt = feltHeight(x, z, h, north, base), line = aboveTrees(felt);
  if (line >= 1) return nodes.set(i, j, n); // (above the treeline)
  const rain = moistAt(x, z), dry = dryOf(rain), lush = lushOf(rain), cold = coldAt(x, z, h, base), snow = snowOf(snowCold(cold, rain)), grove = groveAt(x, z) * (1 - snowOf(cold)), B = biomesAt(x, z, h, base, rain), swirl = swirlAt(x, z, [0, 0]), wood = woodAt(x, z, swirl), savanna = hotLand(x, z, cold) * dry, rv = riverNear(x, z);
  n.barren = false; n.north = north; n.felt = felt; n.dry = dry; n.lush = lush; n.snow = snow; n.B = B; n.wood = wood; v[COLD] = cold; v[GROVE] = grove; v[LINE] = line; v[SX] = swirl[0]; v[SZ] = swirl[1];
  v[SHARE] = h < 0.3 && lt > 1.3 ? 0 : woodedOf(wood, dry, lush, snow, grove, line, B);
  v[WAVE] = weaveAt(x, z, swirl); v[AGE] = Math.max(evenly(noise4(AGES, x, z)), B.enchanted * 0.9);
  n.bank = rv ? rv.d - rv.w / 2 : 99; n.trail = trailDist(x, z); n.turned = turnedAt(x, z).k; v[FIELD] = fieldAt(x, z).amount; // (how far it is to a river's bank; to a trail; how deep in a stand of turned trees, and in a field of flowers)
  v[MILD] = (1 - B.desert) * (1 - B.volcanic) * (1 - B.swamp) * (1 - snow) * (1 - savanna) * (1 - 0.5 * dry); // (where wild cherries grow: the owner, 2026-12-04, "why is there cherry blossom in desert"; on the dry heath only their own stands)
  v[SOLO] = (1 - snow * 0.7) * (1 - line) * (1 - B.desert * 0.75) * (1 - B.volcanic * 0.4) * (1 + 1.6 * savanna) * (1 - B.beach); // (how readily a tree stands alone there)
  v[THRIVE] = (1 + lush * 0.14 - snow * 0.12 + B.enchanted * 0.6) * (1 - 0.4 * smooth(TREELINE - 28, TREELINE, felt)); // (how large they grow there)
  return nodes.set(i, j, n);
}
/** What grows at a node (world/species.js kindsAt), worked out when a tree first asks. */
function kindsOf(n) {
  if (n.kinds) return n.kinds;
  const { i, j, h } = n, around = (heightAt(i + 2, j) + heightAt(i - 2, j) + heightAt(i, j + 2) + heightAt(i, j - 2)) / 4;
  return (n.kinds = kindsAt(n.x, n.z, { h, cold: n.v[COLD], dry: n.dry, lush: n.lush, snow: n.snow, grove: n.v[GROVE], nearLine: smooth(TREELINE - 34, TREELINE - 8, n.felt), B: n.B, deep: deepOf(n.wood), open: openOf(n.wood), north: n.north, ridge: clamp((h - around) / 8, -1, 1), water: Math.max(smooth(1.9, 1.3, n.lt), smooth(30, 4, n.bank)) }, models));
}

// ── Cherry stands ──────────────────────────────────────────────
/**
 * Where wild cherries stand together: about one cell in seven, 72 m across, has a stand of them some 9 to 16 m across (the owner's meadow picture has its cherries in a group, not one here and one
 * there). Two stands in seven keep the cherry's pink; the others are white, yellow, lilac, red or deep rose, every tree of a stand alike (the owner, 2026-12-12: more kinds of "flower like trees"),
 * and half the stands are of trees in a bonsai's shape (`bonsai`: world/blossomtrees.js blossomBonsai; the owner of the sample: "looks good to me"). The same for the same seed.
 */
const CHERRY_CELL = 72, SD = (WORLD.seed | 0) % 99991, cherries = cellCache(CHERRY_CELL, 3000);
const STAND_BLOSSOMS = [null, null, ['#fff4f0', 1.38], ['#ffd23c', 1.3], ['#b98cf0', 1.42], ['#f0503c', 1.28], ['#ff5fa8', 1.3]].map((q) => q && col(q[0]).multiplyScalar(q[1]));
function cherryStand(i, j) {
  if (cherries.has(i, j)) return cherries.get(i, j);
  const c = cellOf(i, j, CHERRY_CELL), { a, b } = c;
  if (hash(a * 3 + SD, b * 5 - 7) > 0.14) return cherries.set(i, j, null);
  const { x, z } = c.at(0.2 + 0.6 * hash(a + 11, b * 7 + SD), 0.2 + 0.6 * hash(a * 13 - SD, b + 3));
  return cherries.set(i, j, { x, z, r: 9 + 7 * hash(a - 5 + SD, b - 9), colour: STAND_BLOSSOMS[Math.floor(hash(a * 17 + SD, b * 29 + 5) * STAND_BLOSSOMS.length) % STAND_BLOSSOMS.length], bonsai: hash(a * 23 + SD + 7, b * 31 - 3) < 0.5 });
}
/** The stand a spot is in, or nearest within `within` metres of its reach, or null. */
function cherriesBy(x, z, within) {
  const ci = Math.floor(x / CHERRY_CELL), cj = Math.floor(z / CHERRY_CELL); let best = null, least = within;
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) { const s = cherryStand(i, j); if (s) { const d = Math.hypot(x - s.x, z - s.z) - s.r; if (d < least) { least = d; best = s; } } }
  return best;
}
/** How deep in a cherry stand a spot is (0 out of it .. 1 in its middle). */
export function cherryStandAt(x, z) { const s = cherriesBy(x, z, 0); return s ? 1 - smooth(s.r * 0.55, s.r, Math.hypot(x - s.x, z - s.z)) : 0; }

// ── Seeds and trees ────────────────────────────────────────────
function tileAt(i, j) {
  const at = (i & 31) | ((j & 31) << 5), last = lately[at]; if (last && last.i === i && last.j === j) return last;
  return (lately[at] = tiles.get(i, j) || newTile(i, j));
}
function newTile(i, j) {
  const c = cellOf(i, j, TILE), a = c.a - c.face * 1009; // (its number along the face: cellOf's own is not another on every face where the cells are this small)
  return tiles.set(i, j, { i, j, c, a, b: c.b, seed: (Math.floor(hash(a * 7 + c.face * 70001 + 3, c.b * 13 - 5) * 4294967296) ^ Math.imul(PLANET.seed, 0x9E3779B1)) | 0, g: null, kin: null, sown: [null, null, null, null], trees: [null, null, null, null] });
}
/** What the four corners of a tile have in common, so that most of what is asked of a seed need not be asked. */
function groundOf(t) {
  if (t.g) return t.g;
  const n = [nodeAt(t.i, t.j), nodeAt(t.i + 1, t.j), nodeAt(t.i, t.j + 1), nodeAt(t.i + 1, t.j + 1)], g = (t.g = { n, none: n.every((q) => q.barren || q.lt < 0.9), wood: false, deep: false, turned: false, cherry: null, river: false, shore: false });
  if (g.none) return g;
  g.wood = Math.max(n[0].v[SHARE], n[1].v[SHARE], n[2].v[SHARE], n[3].v[SHARE]) - Math.min(n[0].v[WAVE], n[1].v[WAVE], n[2].v[WAVE], n[3].v[WAVE]) > -0.32;
  g.deep = n.every((q) => q.v[SHARE] - q.v[WAVE] > 0.38); // (so far inside a wood that nothing here asks how far)
  g.turned = n.some((q) => q.turned > 0); g.river = n.some((q) => q.bank < 24); g.shore = n.some((q) => q.lt < 2.4);
  if (n.some((q) => q.v[MILD] > 0.3 && q.v[GROVE] < 0.7)) g.cherry = cherriesBy((t.i + 0.5) * TILE, (t.j + 0.5) * TILE, TILE * 0.71);
  return g;
}
const by = [0, 0], W = [0, 0, 0, 0], mix = (n, k) => n[0].v[k] * W[0] + n[1].v[k] * W[1] + n[2].v[k] * W[2] + n[3].v[k] * W[3];
/** Of what kind a tree is: `which` of a node's kinds (main, mate, edge, lone, bank), by the corner nearest to it, with a crooked border between two stands. */
function kindBy(n, which, x, z) {
  let best = -1, most = -1;
  for (let q = 0; q < 4; q++) {
    if (n[q].barren) continue; // (nothing grows there)
    const k = kindsOf(n[q])[which]; let v = 0;
    if (k === best) continue;
    for (let o = q; o < 4; o++) if (!n[o].barren && kindsOf(n[o])[which] === k) v += W[o];
    if (v > 0.999) return FAM_KEYS[k];
    v += 0.9 * crooked(k, x, z);
    if (v > most) { most = v; best = k; }
  }
  return FAM_KEYS[best < 0 ? 2 : best];
}
const narrowAt = (q) => { if (q.barren) return 0; if (q.narrow < 0) q.narrow = 1 - smooth(2.1, 3.4, WIDE[FAM_KEYS[kindsOf(q).main]]); return q.narrow; };
/** How much a wood here is of a narrow kind (0..1). */
const narrow = (n) => narrowAt(n[0]) * W[0] + narrowAt(n[1]) * W[1] + narrowAt(n[2]) * W[2] + narrowAt(n[3]) * W[3];
/** The old trees in the open that have young about them, within reach of a tile. */
function mothers(t) {
  if (t.kin) return t.kin;
  const out = [], x0 = t.i * TILE, z0 = t.j * TILE;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) for (const o of standing(tileAt(t.i + di, t.j + dj), 0)) if (o.kids > 0 && Math.max(x0 - o.x, 0, o.x - x0 - TILE) ** 2 + Math.max(z0 - o.z, 0, o.z - z0 - TILE) ** 2 < o.reach * o.reach) out.push(o);
  return (t.kin = out);
}
/** The seeds of one layer that come up in a tile, and may stay if none of their own layer is in their way. */
function sown(t, l) {
  if (t.sown[l]) return t.sown[l];
  const out = [], g = groundOf(t), { n: N, first, s: SIZE, under, own, wide } = LAYER[l];
  if (g.none) return (t.sown[l] = out);
  const kin = l ? mothers(t) : null; if (l && !g.wood && !g.turned && !g.cherry && !g.river && !g.shore && !kin.length) return (t.sown[l] = out);
  const R = mulberry32(t.seed ^ Math.imul(l + 1, 0x3C6EF372)), n = g.n, name = first + ((t.b & 3) * 4 + (t.a & 3)) * N * N;
  for (let q = 0; q < N; q++) for (let p = 0; p < N; p++) {
    // (every seed takes the same draws, so that none changes for another's sake)
    const u = (p + 0.1 + 0.8 * R()) / N, v = (q + 0.1 + 0.8 * R()) / N, vigour = R(), luck = R(), odd = R(), turn = R(); if (luck >= MOST[l]) continue;
    const { x, z } = t.c.at(u, v), fx = x / TILE - t.i, fz = z / TILE - t.j;
    W[0] = (1 - fx) * (1 - fz); W[1] = fx * (1 - fz); W[2] = (1 - fx) * fz; W[3] = fx * fz;
    // how far inside a wood it is; a stand of turned trees and one of cherries are woods of their own
    const share = mix(n, SHARE); let e = -1, from = 'wood', stand = null, turned = -1, much = 0;
    if (g.deep) e = share - mix(n, WAVE); else if (g.wood) { by[0] = mix(n, SX); by[1] = mix(n, SZ); e = share - weaveAt(x, z, by); } // (the swirl changes slowly: it is asked at the nodes)
    if (g.turned) { const tn = turnedAt(x, z), et = (tn.k * (1 - mix(n, LINE)) - 0.3) * 0.45; if (tn.k > 0.3) turned = tn.kind; if (et > e) { e = et; much = 1; } }
    if (g.cherry) { const s = g.cherry, d = Math.hypot(x - s.x, z - s.z) / (s.r * (0.72 + 0.6 * noise1(RAGGED, x, z))); if (d < 1 && mix(n, MILD) > 0.3) { stand = s; e = Math.max(e, 0.35 * (1 - d)); much = 1; } }
    const cover = coverOf(e); let chance = 0, rim = 0, airy = 0, hole = 0;
    if (cover > 0) {
      airy = much ? 0.6 : 1 - smooth(0.12, 0.42, share); rim = (1 - smooth(0.03, 0.17, e)) * (1 - airy);
      const age = mix(n, AGE), young = smooth(0.24, 0.14, age), old = smooth(0.68, 0.78, age), more = NARROW[l] && airy < 1 ? NARROW[l] * narrow(n) : 0;
      chance = (YOUNG[l] * young + (OLD[l] + (l === 1 ? more : 0)) * old + (GROWN[l] + (l === 2 ? more : 0)) * (1 - young - old)) * (1 - airy) + COPSE[l] * airy;
      if (rim > 0) chance = l === 0 ? chance * (1 - rim) : l === 1 ? chance * (1 - 0.55 * rim) : chance + (EDGE[l] - chance) * rim;
      if (e > 0.12 && airy < 0.8 && luck < Math.max(chance, 1.1 * EDGE[l])) { const w = evenly(noise4(GAPS, x, z)); if (w > 0.9) { hole = smooth(0.9, 0.93, w) * smooth(0.12, 0.2, e) * (1 - airy); chance = l < 2 ? chance * (1 - hole) : chance + (1.1 * EDGE[l] * (1 - smooth(0.95, 0.98, w)) - chance) * hole; } } // (where an old tree fell: open in the middle, the young crowding in round it)
      chance *= cover;
    } else if (l && e > -0.12 && share > 0.03) chance = [0, 0.02, 0.05, 0.08][l] * smooth(-0.12, 0, e) * (1 - mix(n, FIELD)); // (a few before the edge)
    // in the open: an old tree by itself, or with its young about it, more of them to one side
    if (cover < 0.5) {
      const free = 1 - mix(n, FIELD); // (none in a field of flowers)
      if (l === 0) { if (luck < 0.03 * mix(n, SOLO) * (1 - cover) * free) { from = 'lone'; chance = 1; } }
      else for (const o of kin) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); if (d < o.reach && d > o.r * 0.8) { const c = free * o.kids * KIN[l] * (0.55 + 0.45 * Math.cos(Math.atan2(dz, dx) - o.lean)) ** 2 * smooth(o.reach, o.reach * 0.7, d); if (c > chance) { chance = c; from = 'kin'; } } }
    }
    if (luck >= chance && (g.river || g.shore)) { // by the water: rows, with breaks in them
      const L = g.shore ? lakeAt(x, z) : null, row = rowAt(x, z, g.river ? riverNear(x, z) : null, L, L ? L.t(x, z) : 0);
      if (row > 0 && row * Math.min(1, mix(n, SOLO)) * ROW[l] > luck) { chance = 1; from = 'bank'; }
    }
    if (luck >= chance) continue;
    // under a greater tree none comes up; and the greater one nearest to it is its parent
    let clear = 99, near = 9, parent = null;
    if (l) {
      const i0 = Math.floor((x - 9) / TILE), i1 = Math.floor((x + 9) / TILE), j0 = Math.floor((z - 9) / TILE), j1 = Math.floor((z + 9) / TILE);
      for (let m = 0; m < l && clear > 0; m++) for (let tj = j0; tj <= j1; tj++) for (let ti = i0; ti <= i1; ti++) for (const o of standing(tileAt(ti, tj), m)) {
        const d = Math.hypot(o.x - x, o.z - z), c = d - under * o.r; if (c < clear) clear = c;
        if (m < 2 && d - o.r * 0.5 < near) { near = d - o.r * 0.5; parent = o; }
      }
      if (clear <= 0.3) continue;
    }
    // what it is
    W[0] = (1 - fx) * (1 - fz); W[1] = fx * (1 - fz); W[2] = (1 - fx) * fz; W[3] = fx * fz; // (the greater ones, asked for the first time, have used it)
    const thrive = mix(n, THRIVE), grove = mix(n, GROVE), mingle = 0.5 * (odd + evenly(noise1(MIX, x, z, 1))); let fam;
    if (turned >= 0 && !stand) fam = TURNED[turned][0];
    else if (stand ? mingle < 0.86 : grove > 0.02 && mingle < grove * 0.8 + 0.2 * smooth(0.9, 1, grove)) fam = 'blossom'; // (they mingle in clumps where a grove begins; in the depth of it every tree is in blossom)
    else if (from === 'lone') fam = odd < 0.12 && mix(n, MILD) > 0.6 && mix(n, COLD) < 0.2 ? 'blossom' : kindBy(n, 'lone', x, z); // (now and then a wild cherry by itself in the open)
    else if (from === 'bank') fam = kindBy(n, 'bank', x, z);
    else if (l < 3 && (rim > 0.3 || hole > 0.2) && evenly(noise1(CHERRIES, x, z)) > 0.88 && mix(n, MILD) > 0.6 && mix(n, COLD) < 0.2 && LEAFY.has(kindBy(n, 'main', x, z))) fam = 'blossom'; // (wild cherries at the sunny edge of a leafy wood and round its clearings: one of them, or two or three together)
    else if (l > 1 && parent && odd < (parent.fam === 'blossom' ? 0.7 : 0.88)) fam = parent.fam;
    else if (l > 1 || (rim > 0.35 && evenly(noise1(MIX, x, z)) > 0.45)) fam = kindBy(n, 'edge', x, z);
    else fam = kindBy(n, noise1(MATES, x, z) > 0.7 ? 'mate' : 'main', x, z);
    // how large; and how wide its crown
    const great = fam === 'blossom' && l === 0 && grove > 0.7, [lo, hi] = fam === 'blossom' ? (great ? GREAT : BLOSSOM[l]) : SIZE;
    const s = (lo + (hi - lo) * (0.65 * vigour + 0.35 * odd)) * (great ? 1 : thrive) * (fam === 'giant' ? 1.7 : TALL[fam] || 1), r = Math.min(wide, WIDE[fam] * s);
    if (clear < own * r) continue;
    const c = { k: name + q * N + p, l, x, z, vigour, odd, turn: turn + t.c.spin / 4, fam, s, r, from, turned: fam === 'blossom' ? -1 : turned, stand: fam === 'blossom' ? stand : null, copse: from === 'wood' ? Math.max(rim, airy * cover) : from === 'bank' ? 0.4 : 0.7, kids: 0, reach: 0, lean: 0, stays: null };
    if (from === 'lone' && turn > 0.3) { c.kids = 0.55 + 0.65 * (turn - 0.3); c.reach = Math.min(TILE, r * 2.2 + 3); c.lean = (vigour * 77) % TAU + t.c.ang; }
    out.push(c);
  }
  return (t.sown[l] = out);
}
/**
 * Whether a seed of tile `t` that has come up stays: unless a more vigorous one of its layer, which stays itself, has its room. (So one is asked after another, but always a more vigorous one, and
 * that soon has an end. To let every more vigorous one count, whether it stays or not, is simpler, and leaves gaps where nobody stands: the woods did not close.)
 */
function stays(c, t, l) {
  if (c.stays !== null) return c.stays;
  const { apart, wide } = LAYER[l], far = Math.min(TILE, apart * (c.r + wide)), i0 = Math.floor((c.x - far) / TILE), i1 = Math.floor((c.x + far) / TILE), j0 = Math.floor((c.z - far) / TILE), j1 = Math.floor((c.z + far) / TILE);
  for (let tj = j0; tj <= j1; tj++) for (let ti = i0; ti <= i1; ti++) {
    const by = ti === t.i && tj === t.j ? t : tileAt(ti, tj);
    for (const o of sown(by, l)) if (o.vigour > c.vigour) { const d = apart * (c.r + o.r); if ((o.x - c.x) ** 2 + (o.z - c.z) ** 2 < d * d && stays(o, by, l)) return (c.stays = false); }
  }
  return (c.stays = true);
}
/** The trees of one layer that stand in a tile. */
const standing = (t, l) => t.trees[l] || (t.trees[l] = sown(t, l).filter((c) => stays(c, t, l)));
/**
 * The trees of one square of 57.6 m, before the very spot has its say (world/wilds.js): in the order of their numbers `k`, which go by the ball and not by the plane, so whatever is drawn
 * along the list comes out the same however the ball lies. Each: { k, l its layer, x, z, fam, s, r its crown, turn, odd, vigour, from ('wood', 'lone', 'kin' the young of a lone one, 'bank'), copse (how much of a
 * small group's or an edge's tree it is, 0..1), turned (which stand of core/fields.js TURNED, or -1), stand (its cherry stand) }.
 */
export function standsOf(ix, iz, m) {
  withKinds(m); const out = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const t = tileAt(ix * 4 + i, iz * 4 + j); for (let l = 0; l < 4; l++) for (const c of standing(t, l)) out.push(c); }
  return out.sort((a, b) => a.k - b.k);
}
/** For tools and tests: let go of all that is kept; and how much that is. */
export function forgetStands() { heights.clear(); letGo(); }
export const standsKept = () => ({ nodes: nodes.size, tiles: tiles.size, heights: heights.size });
