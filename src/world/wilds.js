// What grows beyond the valley. The land is cut into the same 57.6 m squares as the ground's
// finest tiles, and each square grows its own trees, boulders and small plants from its own seed
// (the world's seed and the square's place on the ball: core/fold.js cellOf), so a wood is always where it was,
// however you came to it and however long you were away.
//
// Squares within WILD.load metres of the camera are kept; further ones are forgotten and grown
// again when wanted. What a kept square shows depends on how near it is:
//   - every tree has a flat card (world/farforest.js), which is what you see from a distance;
//   - squares near you also hand their trees to the real tree models (world/vegetation.js), with
//     their shadows, their own shapes and the seasons' colours, and set out their boulders;
//   - the squares closest of all grow their small plants: bushes, ferns, mushrooms and clumps of
//     wildflowers (which fade out with distance anyway, so there is no point in more), and the
//     flowers you can pick: a few in any open country, meadows of them round a lake, and thick
//     drifts beside a lake's path and along its bank.
// What grows where follows the climate (core/shape.js): thick mixed woods in lush country, a few
// airy birches on the dry heath, pines and little else in the cold, and now and then a grove of
// blossom trees over a carpet of flowers.
// Everything is drawn from fixed slots that are refilled; nothing is made or thrown away as you
// walk.
import { TAU, mulberry32, hash, smooth, clamp } from '../core/math.js';
import { field, noise4, lot, cellOf, streamOf, onRefold, onHomeMoved } from '../core/fold.js';
import { trailDist, HOME, SPAWN, domeSite, riverNear, heartAt, gladeAt, height, lakeT, lakeAt, lakesNear, PATH_T, WORLD, northness, feltHeight, screeAt, aboveTrees, TREELINE, moistAt, snowCold, coldAt, dryOf, lushOf, snowOf, tundraOf, hotLand, frostless, groveAt, clearingAt as openGround, seaAt, coldBase, cliffsAt, islePoint, woodAt, woodedOf, woodsLeft } from '../core/shape.js';
import { col } from '../core/materials.js';
import { world, obstacles } from '../core/state.js';
import { kit } from '../core/assets.js';
import { TILE_N, CELL, rockAmt } from './terrain.js';
import { setCherryTrees } from './cherrypetals.js';
import { setWildLogs } from './logs.js';
import { setWildTrees, MODEL_FAR, TREE_COLOURS, BLOSSOM_PALETTES, dressFlower } from './vegetation.js';
import { setFarTrees } from './farforest.js';
import { treeFamily } from './kitplants.js';
import { biomesAt } from '../core/biome.js';
import { envAt, speciesAt, FAM_KEYS, PINE_KINDS } from './species.js';
import { TREE_HEIGHT } from './kitplants.js';
import { growCurio, setCurios, underCurio, curioSquare } from './curios.js';
import { turnedAt, TURNED } from '../core/fields.js';
import { store } from '../systems/save.js';
import { cutIn, leftOf, onTaken, nameOf, stoneIn } from '../systems/taken.js';
import { underVein } from './veins.js';
import { swift } from './aloft.js';

// The kinds of tree grown from code since (world/newtrees.js GROWN; the owner, 2026-12-03: "add them where you
// suggested"), each with its colour and how much room its trunk takes (`br`, times its size):
const KIND_OF = {
  oak: { color: '#58823a', br: 0.45 }, japanesemaple: { color: '#e04a30', br: 0.45, keep: true }, cloudpine: { color: '#517f4a', br: 0.3 },
  baobab: { color: '#6f9447', br: 1.35 }, acacia: { color: '#9db354', br: 0.28 }, wisteria: { color: '#6f9a45', br: 0.35 },
  bamboo: { color: '#8fba55', br: 0.75, keep: true }, deadtree: { color: '#ffffff', br: 0.3 },
};
// where trees crowd together and gather in copses, where clover, wildflowers, plants by the paths, reeds, drifts and flowers to pick grow
const CLUMPS = field(0.03, 90), COPSES = field(0.017, 91), CLOVER = field(0.08, 92), MEADOWS = field(0.021, 93), VERGES = field(0.05, 94), REEDS = field(0.09, 95), DRIFTS = field(0.03, 96), PICKS = field(0.07, 97);
const TURNED_LEAVES = TURNED.map((q) => q[1].map(col));
/** Is a camp or a lantern you have set down within 4 m (systems/save.js), or something you have built (systems/build.js)? The trees added since they were set keep off them. */
const onSaved = (x, z) => (world.taken && world.taken(x, z)) || (store.camp && (store.camp.x - x) ** 2 + (store.camp.z - z) ** 2 < 16) || (store.lanterns || []).some((l) => (l.x - x) ** 2 + (l.z - z) ** 2 < 16);

const S = TILE_N * CELL;
/**
 * Distances, in metres from the camera to a square: when squares are grown (`load`) and forgotten
 * (`drop`), when their trees are real models and their boulders are out (`nearIn`/`nearOut`), and
 * when their small plants are (`closeIn`/`closeOut`).
 */
export const WILD = { load: 235, drop: 265, nearIn: MODEL_FAR + 8, nearOut: MODEL_FAR + 30, closeIn: 66, closeOut: 86, tries: 96 };
const squares = new Map();
let logBlocks = [], logCount = 0, lostLogs = 0, curioBlocks = [], curioCount = 0, lostCurios = 0;
let biomeCount = 0, cards = 0, lost = 0, near = 0, stale = false, rockCount = 0, smallCount = 0, middleCount = 0, pickCount = 0, lostRocks = 0, lostSmall = 0, rockBlocks = [];
/** The cards show each tree's season colour: ask for them to be redone when the season has turned. */
world.refreshFarTrees = () => { stale = true; };
// (where the plane has come to show another face of the ball, what grew there goes: it lies out at sea, or is home seen from the other side of the world)
let gone = false, smallStale = false;
/** Something has been built, or taken down: no small plant grows where it stands, so they are set out again. */
world.refreshSmall = () => { smallStale = true; };
const BROAD = { bushes: 0.75, berry: 0.6, berrySnow: 0.6, shrub: 0.6, heather: 0.4 }, onBuilt = (it, k) => !!world.taken && world.taken(it.x, it.z, BROAD[k] ? BROAD[k] * (it.s || 1) : 0); // (a bush keeps off by its own breadth: one before a furnace hid its mouth)
/** Ground kept clear for something built, or a vein's own (world/veins.js): nothing else grows there. */
const clearingAt = (x, z, strand) => openGround(x, z, strand) || underVein(x, z), curioOff = (x, z) => onSaved(x, z) || underVein(x, z, 3.5);
// What you have taken (systems/taken.js, features/gather.js): a felled tree is left out of all that is handed on until it has grown again, a boulder is smaller by what was broken off
// it, a picked bush has no berries. The squares keep them all as they grew, for what grows at their feet is drawn along those lists.
let worn = false;
onTaken((id, what) => { if (id[0] === 't') { if (what !== 'left') gone = true; } else if (id[0] === 'r') worn = true; else if (id[0] === 'b') smallStale = true; });
/** Those of a square's trees that stand. */
export const standing = (trees) => { const cut = trees.length ? cutIn('t' + trees[0].cell) : undefined; return cut ? trees.filter((t) => !cut.has(t.k)) : trees; };
const picked = (b) => { const cut = b.cell && cutIn('b' + b.cell); return !!cut && cut.has(b.k); };
/** A boulder as it is now: whole, smaller, or null when it is gone. */
function asLeft(r) {
  const all = stoneIn(r), n = all ? leftOf(nameOf('r', r), all) : 0; if (n === all) return r; if (n <= 0) return null;
  if (!r.less || r.less.n !== n) { const f = 0.5 + (0.5 * n) / all; r.less = Object.assign({}, r, { of: r, n, s: r.s * f, sx: r.sx * f, sy: r.sy * f, sz: r.sz * f, y: r.y + r.s * 0.25 * (1 - f), m16: undefined, block: undefined, less: undefined }); }
  return r.less;
}
/** What stands within `r` metres of a spot (its own breadth besides) and can be felled, broken or picked: `{ sort: 'tree' | 'rock' | 'berry', id, it, x, z, d }`. */
export function takeables(x, z, r) {
  const out = [], put = (sort, id, it, wide) => { const d = Math.hypot(it.x - x, it.z - z); if (d < r + wide) out.push({ sort, id: nameOf(id, it), it, x: it.x, z: it.z, d }); };
  squares.forEach((q) => {
    if (!q.near || away(q, x, z) > r + 3) return;
    for (const t of standing(q.trees)) put('tree', 't', t, (t.br || 0.32) * t.s);
    for (const k of q.rocks) { const w = stoneIn(k) ? asLeft(k) : null; if (w) put('rock', 'r', w, w.s * 0.95); }
    if (q.close && q.middle) for (const k of ['berry', 'berrySnow']) for (const b of q.middle[k]) if (!picked(b) && !underCurio(q.curio, b) && !onBuilt(b, k)) put('berry', 'b', b, 0.3);
  });
  return out;
}
/** Set out the boulders of the squares near you: drawn, and (the bigger ones) in the way. Returns how many found no slot. */
function setRocks() {
  const rocks = []; worn = false;
  squares.forEach((q) => { if (q.near) for (const r of q.rocks) { const w = asLeft(r); if (w) rocks.push(w); } });
  rockBlocks.forEach((b) => { const i = obstacles.indexOf(b); if (i >= 0) obstacles.splice(i, 1); });
  rockBlocks = []; const none = world.setWildRocks ? world.setWildRocks(rocks) : 0; // (its shape is picked there the first time, and with it how wide it is)
  for (const r of rocks) if (r.s > (r.k >= 20 && r.k < 1000 ? 0.6 : 0.45)) { // (scree you walk over; any other as high as your knee is in the way: you walked into it, and it was all about you like green glass)
     const b = r.block || (r.block = { x: r.x, z: r.z, r: r.s * (r.wide || 0.95) }); obstacles.push(b); rockBlocks.push(b); }
  rockCount = rocks.length;
  return none;
}
onRefold((changed) => squares.forEach((q, key) => { if (changed((q.ix + 0.5) * S, (q.iz + 0.5) * S)) { squares.delete(key); gone = true; } }));

const slopeOf = (x, z) => Math.hypot(height(x + 1.5, z) - height(x - 1.5, z), height(x, z + 1.5) - height(x, z - 1.5)) / 3;
/** The height a spot feels (for the treeline and rock: core/shape.js). */
const feltAt = (x, z, h) => feltHeight(x, z, h, northness(x, z, h));

/**
 * Where wild cherries stand together (0 none .. 1 in the middle of a stand): about one cell in seven, 72 m across, has a
 * stand of them some 9 to 16 m across (the owner's meadow picture has its cherries in a group, not one here and one
 * there; item 4 of "what are we missing in our cherry blossom code"). The same for the same seed.
 */
const CHERRY_CELL = 72, cherryAt = { x: 0, z: 0, r: 0, c: null }, SD = (WORLD.seed | 0) % 99991;
/** The stand of a cell (its middle, how far it reaches, and the cell), or null: the same object each time. */
function cherryStand(i, j) {
  const c = cellOf(i, j, CHERRY_CELL);
  if (hash(c.a * 3 + SD, c.b * 5 - 7) > 0.14) return null;
  return Object.assign(cherryAt, c.at(0.2 + 0.6 * hash(c.a + 11, c.b * 7 + SD), 0.2 + 0.6 * hash(c.a * 13 - SD, c.b + 3)), { r: 9 + 7 * hash(c.a - 5 + SD, c.b - 9), c });
}
const GATHER = 1;
/** How far a place lets wild cherries grow: not in the desert, the volcanic country, the swamp, the snow or a savanna (`parched`: how dry it is, where it is hot). */
const mildOf = (B, snow, parched) => (1 - B.desert) * (1 - B.volcanic) * (1 - B.swamp) * (1 - snow) * (1 - parched);
export function cherryStandAt(x, z) {
  const ci = Math.floor(x / CHERRY_CELL), cj = Math.floor(z / CHERRY_CELL);
  let best = 0;
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    const s = cherryStand(i, j);
    if (s) best = Math.max(best, 1 - smooth(s.r * 0.55, s.r, Math.hypot(x - s.x, z - s.z)));
  }
  return best;
}

/**
 * A wild stand's own blossom and shape (the owner, 2026-12-12: more kinds of "flower like trees"): two stands in seven keep
 * the cherry's pink (`colour` null); the others are white, yellow, lilac, red or deep rose, every tree of a stand alike. And
 * half the stands are of trees in a bonsai's shape (`bonsai`: world/blossomtrees.js blossomBonsai; the owner of the sample:
 * "looks good to me"). Null away from a stand. The same for the same seed; the stands are where they were (cherryStandAt).
 */
const STAND_BLOSSOMS = [null, null, ['#fff4f0', 1.38], ['#ffd23c', 1.3], ['#b98cf0', 1.42], ['#f0503c', 1.28], ['#ff5fa8', 1.3]].map((q) => q && col(q[0]).multiplyScalar(q[1]));
export function standAt(x, z) {
  const ci = Math.floor(x / CHERRY_CELL), cj = Math.floor(z / CHERRY_CELL);
  let best = 0.2, stand = null;
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    const s = cherryStand(i, j), k = s ? 1 - smooth(s.r * 0.55, s.r, Math.hypot(x - s.x, z - s.z)) : 0;
    if (k > best) { const { a, b } = s.c; best = k; stand = { colour: STAND_BLOSSOMS[Math.floor(hash(a * 17 + SD, b * 29 + 5) * STAND_BLOSSOMS.length) % STAND_BLOSSOMS.length], bonsai: hash(a * 23 + SD + 7, b * 31 - 3) < 0.5 }; }
  }
  return stand;
}

/**
 * A tree at a spot that has passed its tests: its kind by its place (speciesAt), its size by the wood about it, its
 * colour. `roll`, `size`, `turn` and `tint` are its own draws; `more` adds to its size (a lone tree in the open).
 */
function dressTree(x, z, h, felt, c, roll, size, turn, tint, B, more, lone = false, bank = false) {
  const { cold, dry, lush, snow, grove, base, north } = c;
  // blossom trees in their groves (in the depth of a grove every tree is in blossom: the owner's picture of the
  // valley has no green tree in it); every other tree is the kind its place calls for (speciesAt)
  const nearLine = smooth(TREELINE - 34, TREELINE - 8, felt);
  // (a blossom tree now and then anywhere mild, but not in the desert, the volcanic country, the swamp or the snow: the
  // owner, 2026-12-04, "why is there cherry blossom in desert")
  // (in stands, cherryStandAt: most trees in one are cherries, and only now and then one alone; as many cherries in all as when they stood one by one)
  const away = smooth(160, 260, Math.hypot(x - HOME.x, z - HOME.z)); // (the home valley kept as it was: its cherries one by one)
  // (in a stand of turned trees every tree is of the stand's kind and colour, on a ridge too, where pines would stand: core/fields.js; at its edge they mingle with the green ones)
  const tn = turnedAt(x, z), turned = tn.k > 0.08 + 0.7 * lot(x, z, 5, -7, 13) ? tn.kind : -1;
  const blossom = turned < 0 && roll > 1 - ((0.025 + (0.8 * cherryStandAt(x, z) - 0.02) * away) * mildOf(B, snow, dry * hotLand(x, z, cold)) + grove * 0.8 + smooth(0.9, 1, grove) * 0.2);
  const e = blossom ? null : envAt(x, z, h, base, north, { h, cold, dry, lush, snow, grove, nearLine, lone, bank });
  const fam = blossom ? 'blossom' : turned >= 0 ? TURNED[turned][0] : FAM_KEYS[speciesAt(x, z, e, kit ? kit.models : {})], type = blossom ? 'blossom' : PINE_KINDS.has(fam) ? 'pine' : 'round';
  // how big: bigger deep in a wood, smaller at its edge, an oak in the open broad and old, and now and then a
  // veteran half as big again (blossom trees keep their own sizes, below)
  const sz = blossom ? size : clamp(0.12 + e.deep * 0.6 + (lot(x, z, 5, 3, -11) - 0.5) * 0.45 + (lot(x, z, 5, 1, 9) < 0.04 ? 0.5 : 0) + (fam === 'oak' ? e.open * 0.45 : 0) + more, 0, 1.4);
  const s = (0.8 + sz * 0.7) * (1 + lush * 0.14 - snow * 0.12 + B.enchanted * 0.6) * (1 - 0.4 * smooth(TREELINE - 28, TREELINE, felt)), cols = TREE_COLOURS[type];
  const t = { x, z, y: h - 0.15, type, s, ry: turn * TAU, color: cols[Math.floor(tint * cols.length)], top: (kit ? 6.2 : 5.2) * s, wild: true, chill: cold };
  let stand = null;
  if (type === 'blossom') { const hs = heartAt(x, z, 80); if (hs) { const P = BLOSSOM_PALETTES[hs.ch.palette]; t.color = P[Math.floor(tint * P.length)]; } else if (grove < 0.3) { stand = standAt(x, z); if (stand && stand.colour) t.color = stand.colour; } } // (round a heart, its own blossom colour; in a wild stand, the stand's)
  if (type === 'blossom') { const k = grove > 0.7 && size > 0.9 ? (2.5 + (size - 0.9) * 6) / t.s : 0.7 + 1.15 * size * size; t.s *= k; t.top *= k; } // (blossom trees of many sizes, saplings to big ones; deep in a grove, one in ten a great old cherry two or three times the rest)
  const wind = cliffsAt(x, z); if (wind > 0.2) t.rx = wind * (0.22 + 0.12 * tint); // (bent by the wind on the windy cliffs, all one way)
  if (kit) {
    t.family = fam;
    if (fam === 'giant') { t.s *= 1.7; t.top *= 1.7; }
    const K = KIND_OF[fam];
    if (K) { t.color = col(K.color); t.keep = !!K.keep; t.top = TREE_HEIGHT[fam] * t.s; t.br = K.br; }
    // (a stand of the bonsai-shaped trees: drawn by world/kitplants.js, far off as the blossom trees are. Of 4 to 9 m, not the
    // cherries' 3 to 18: the shape is a low, broad one, and at three times its size its blossom cards showed as sheets)
    if (stand && stand.bonsai) { t.family = 'bonsai'; t.s = 0.7 + (clamp(t.s, 0.56, 2.9) - 0.56) * 0.36; t.top = 6 * t.s; }
  }
  if (turned >= 0) { t.color = TURNED_LEAVES[turned][Math.floor(tint * 3)]; t.keep = t.sheds = true; } // (so all year: features/seasons.js; and its leaves fall, a few at a time: world/cherrypetals.js)
  // the last trees below the treeline low and wind-bent (the owner: "keep going"): broader than they are tall, and
  // all leaning the one way the wind takes them, as on the windy cliffs (rx turns in the world's frame, so it is
  // the same way for every tree). Only their shape: none moves
  const krum = blossom ? 0 : smooth(TREELINE - 22, TREELINE - 4, felt) * (1 - B.enchanted); // (not the blossom: a grove keeps its own shapes)
  if (krum > 0.02) {
    const flat = 1 - 0.45 * krum;
    t.sx = t.sz = t.s * (1 + 0.25 * krum); t.sy = t.s * flat; t.top *= flat;
    t.rx = Math.max(t.rx || 0, krum * (0.16 + 0.12 * tint));
  }
  return t;
}

/**
 * How much room a tree at a spot wants (m: half the least distance to its neighbour), by the size it will grow to
 * (dressTree's own reckoning, but for an oak's in the open): ROOM for a middling tree, as every tree had before.
 */
const ROOM = Math.sqrt(11) / 2; // (the 3.3 m apart every tree kept before)
/** How far apart (squared) two trees with these rooms must stand: exactly the 11 m² of before, for two middling trees. */
const apart2 = (a, b) => (a === ROOM && b === ROOM ? 11 : Math.max(a, b) ** 2 * 4);
function roomOf(x, z, wood, more) {
  const sz = clamp(0.12 + smooth(0.35, 0.85, wood) * 0.6 + (lot(x, z, 5, 3, -11) - 0.5) * 0.45 + (lot(x, z, 5, 1, 9) < 0.04 ? 0.5 : 0) + more, 0, 1.4);
  return ROOM * (0.8 + sz * 0.7) / 1.15;
}

/**
 * Keep a tree off a trail's verge (the owner, 2026-12-04: "reduce the trees near trail"; then "why are there so much
 * trees so close to trail"): none within 7 m of its middle, so no crown hangs over it and a camera beside you has room,
 * and fewer out to 18 m, so a trail runs through a wood in a glade of its own. By a hash of the spot, not a draw, so no
 * other tree moves.
 */
function offTrail(x, z) {
  const d = trailDist(x, z);
  return d < 7 || (d < 18 && lot(x, z, 7, 5, -3) > 0.2 + 0.8 * smooth(7, 18, d));
}

/**
 * Does a tree stand in the way of the old observatory, seen from where you wake (core/shape.js domeSite)? Those are left out, a dozen or so: the woods beyond
 * the lake part there, and between them the dome stands on its hill. (Over the ground, a straight line sinks toward its middle: the ball is 12.8 km through its half.
 * The way that is kept open widens from your eye to the breadth of the dome, and a crown reaches some 0.7 of its tree's height to either side, a lone old tree's more.)
 */
function hidesDome(t) {
  const s = domeSite(), dx = s.x - SPAWN.x, dz = s.z - SPAWN.z, d = Math.hypot(dx, dz), a = ((t.x - SPAWN.x) * dx + (t.z - SPAWN.z) * dz) / d;
  if (a < 0 || a > d - 20 || Math.abs((t.x - SPAWN.x) * dz - (t.z - SPAWN.z) * dx) / d > (7 * a) / d + (t.from === 'lone' ? 1.1 : 0.7) * t.top) return false;
  const eye = height(SPAWN.x, SPAWN.z) + 2.5; return t.y + t.top > eye + ((s.y + 2 - eye) * a) / d - (a * (d - a)) / 25668;
}

/** The trees of one square. The same answer every time. */
export function growSquare(ix, iz) {
  const c = cellOf(ix, iz, S), R = streamOf(c);
  const x0 = ix * S, z0 = iz * S, trees = [];
  // the biome at the square's middle: no woods in the desert, thick old woods in the enchanted wood
  const B = biomesAt(x0 + S / 2, z0 + S / 2, height(x0 + S / 2, z0 + S / 2)), biomeWood = woodsLeft(B);
  for (let k = 0; k < WILD.tries; k++) {
    // (every try takes the same draws, so turning one spot down never moves the trees after it)
    const u = R(), v = R(), roll = R(), size = R(), turn = R() + c.spin / 4, tint = R(), keep = R(), { x, z } = c.at(u, v);
    if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < t.room * t.room * 3.999)) continue; // (closer to a tree than it lets any other stand: the least of the test below)
    if (lakeT(x, z) < 1.22) continue; // (not in the water)
    // (the lie of the land is dear to ask for, and most spots are turned down for want of woods there. So first the most that could be
    // wanted, whatever the height and the cold: each time with a little more known. It never turns down a spot that the test below would take)
    const wood = woodAt(x, z), clump = noise4(CLUMPS, x, z), copse = smooth(0.42, 0.62, noise4(COPSES, x, z)), tk = turnedAt(x, z).k, cherries = Math.max(cherryStandAt(x, z), tk), groves = groveAt(x, z);
    const thick = Math.max(0.35 + clump, 0.1 + 2.2 * Math.max(copse, cherries)) * (1 + smooth(0.3, 0.7, wood) * smooth(0.56, 0.68, clump));
    if (keep > Math.max(Math.min(1, 0.51 + wood * 0.9 + groves * 0.6 + B.enchanted * 0.5) * biomeWood, cherries * 0.9) * thick) continue;
    const rain = moistAt(x, z), dry = dryOf(rain), lush = lushOf(rain);
    if (keep > Math.max(Math.min(1, (0.06 + wood * 0.9) * (1 - dry * 0.8) + lush * 0.45 + groves * 0.6 + B.enchanted * 0.5) * biomeWood, cherries * 0.9) * thick) continue;
    if (clearingAt(x, z) || offTrail(x, z)) continue; // (nor where a lake's path, jetty, fire and bench are, nor on the shrine's ground, nor by a trail)
    const h = height(x, z), base = coldBase(x, z), north = northness(x, z, h, base), felt = feltHeight(x, z, h, north, base), line = aboveTrees(felt);
    if (line >= 1) continue; // (above the treeline)
    const cold = coldAt(x, z, h, base), snow = snowOf(snowCold(cold, rain)), grove = groves * (1 - snowOf(cold)); // (no blossom in the cold, snowy or not)
    // (woods in broad patches: woodedOf; and clumps and clearings inside a wood)
    const wooded = woodedOf(wood, dry, lush, snow, grove, line, B, biomeWood);
    // inside a wood, gaps and thickets (the owner: "keep going"): where a big tree fell, a gap of open ground
    // some 20 to 40 m across; elsewhere a thicket, young trees crowding in, smaller and closer. Read from the same clumping the
    // woods always had, made sharper in the depth of a wood (not in the groves, nor in the home valley, kept as it is)
    const far = smooth(160, 260, Math.hypot(x - HOME.x, z - HOME.z)) * (1 - grove), inner = smooth(0.3, 0.7, wood) * far;
    const gap = inner * (1 - smooth(0.34, 0.42, clump)), thicket = inner * smooth(0.56, 0.68, clump);
    const stand = Math.max(cherryStandAt(x, z) * mildOf(B, snow, dry * hotLand(x, z, cold)) * far, tk * (1 - snow)), stood = wooded; // (far: none in the home valley, nor in a grove) // (a cherry stand is a stand of trees, in open country too; and so is one of turned trees, core/fields.js)
    // (outside the deep woods trees gather in copses with open meadow between, as in the owner's repainted meadow, not
    // spread evenly over it: as many in all, drawn to where a broad noise says; not in the home valley, a grove, the enchanted wood)
    const open = Math.max(tk, (1 - smooth(0.35, 0.75, wooded)) * far * (1 - B.enchanted) * GATHER);
    const gather = (0.35 + clump) * (1 - open) + (0.1 + 2.2 * Math.max(copse, stand)) * open; // (a cherry stand is a copse of its own)
    if (keep > Math.max(wooded, stand * 0.9) * gather * (1 - gap) * (1 + thicket)) continue;
    // not on rock, cliffs or the high peaks (the same test the grass and the ground's texture use)
    const slope = slopeOf(x, z);
    if (slope > 0.62 || rockAmt(h, slope, felt) > 0.3) continue;
    if (gladeAt(x, z)) continue; // (the open ground before a heart's cliff)
    // room by size: a big tree keeps its neighbours further off than a young one does (roomOf: by the size it will grow to)
    const young = -0.6 * thicket, room = ROOM + (roomOf(x, z, wood, young) - ROOM) * far;
    if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < apart2(t.room || ROOM, room))) continue;
    // (a tree that would not have stood here before, a thicket's, does not stand on a camp or a lantern you have set down; one that always stood here stays)
    if ((keep > stood * (0.35 + clump) || trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 11)) && onSaved(x, z)) continue;
    const t = dressTree(x, z, h, felt, { cold, dry, lush, snow, grove, base, north }, roll, size, turn, tint, B, young);
    t.room = room; t.open = open; t.copse = copse * open; t.cell = c.id; t.k = k;
    trees.push(t);
  }
  // more trees where the land calls for them (the owner: "keep going", after the trees' kinds were set by their
  // place), from a stream of their own so every tree above keeps its place (and none in the home valley): a line of trees along a river's banks
  // and round a lake's shore (willows, maples and birches, as speciesAt has it by water), and now and then a lone
  // tree in open country, broad and old (an oak, mostly). None on a camp or a lantern you have set down.
  const Q = streamOf(c, 0x7A11E5);
  for (let k = 0; k < 44; k++) {
    const u = Q(), v = Q(), roll = Q(), size = Q(), turn = Q() + c.spin / 4, tint = Q(), keep = Q(), lone = k >= 38, { x, z } = c.at(u, v);
    if ((x - HOME.x) ** 2 + (z - HOME.z) ** 2 < 220 * 220) continue; // (not in the home valley: its lake is set as it is)
    // (the cheap tests first: most tries are far from water, or in a wood, and go no further)
    const lt = lakeT(x, z);
    if (lt < 1.22) continue;
    let want;
    if (lone) want = 0.22 * smooth(0.25, 0.08, woodAt(x, z));
    else { const rv = riverNear(x, z), river = rv ? smooth(rv.w / 2 + 16, rv.w / 2 + 4, rv.d) : 0; want = Math.max(river, smooth(1.7, 1.3, lt)) * 0.85; }
    if (!(want > 0.01) || keep > want || clearingAt(x, z) || offTrail(x, z)) continue;
    const h = height(x, z), base = coldBase(x, z), north = northness(x, z, h, base), felt = feltHeight(x, z, h, north, base), line = aboveTrees(felt);
    if (line >= 1) continue;
    const cold = coldAt(x, z, h, base), rain = moistAt(x, z), dry = dryOf(rain), lush = lushOf(rain), snow = snowOf(snowCold(cold, rain)), grove = groveAt(x, z) * (1 - snowOf(cold));
    if (keep > want * (1 - line) * biomeWood * (1 - snow * 0.6) * (1 - dry * 0.5)) continue;
    const slope = slopeOf(x, z);
    if (slope > 0.62 || rockAmt(h, slope, felt) > 0.3 || gladeAt(x, z)) continue;
    if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (lone ? 400 : 11))) continue;
    if (onSaved(x, z)) continue;
    const t = dressTree(x, z, h, felt, { cold, dry, lush, snow, grove, base, north }, lone ? 0 : roll, size, turn, tint, B, lone ? 0.55 : 0, lone, !lone);
    t.from = lone ? 'lone' : 'bank'; t.cell = c.id; t.k = 200 + k; // (from: for tools/tree-map.mjs)
    trees.push(t);
  }
  // an island whose middle is in this square: a tree or two on it (pines in the cold)
  for (const L of lakesNear(x0 + S / 2, z0 + S / 2, S)) {
    const I = L.isle;
    if (!I || I.x < x0 || I.x >= x0 + S || I.z < z0 || I.z >= z0 + S) continue;
    const Q = streamOf(c, 7), n = 1 + Math.floor(Q() * 2.6 * Math.min(1, I.r / 6));
    for (let k = 0; k < n; k++) {
      const p = k ? islePoint(I, Q() * TAU + c.ang, (0.25 + 0.3 * Q()) * I.shore) : islePoint(I, Q() * TAU + c.ang, 0.12 * I.shore), h = height(p.x, p.z);
      if (h < 0.6 || trees.some((t) => (t.x - p.x) ** 2 + (t.z - p.z) ** 2 < 9)) continue;
      const cold = coldAt(p.x, p.z, h), type = Q() < (0.35 + cold * 0.8) * (1 - hotLand(p.x, p.z, cold)) ? 'pine' : 'round', cols = TREE_COLOURS[type], s = 0.75 + Q() * 0.5;
      const t = { x: p.x, z: p.z, y: h - 0.15, type, s, ry: Q() * TAU + c.yaw, color: cols[Math.floor(Q() * cols.length)], top: (kit ? 6.2 : 5.2) * s, wild: true, chill: cold };
      if (kit) t.family = treeFamily(t);
      t.cell = c.id; t.k = 300 + k;
      trees.push(t);
    }
  }
  return trees.some(hidesDome) ? trees.filter((t) => !hidesDome(t)) : trees;
}

/** How many spots a square tries for scree stones (most squares have no scree, and take none). */
const SCREE_TRIES = 40;
const ROCK_COLS = ['#8f8d82', '#7d7c73', '#a09d90', '#6f6e68'].map(col);
/** The boulders of one square: a few in the meadows, many where the ground turns to rock and scree. */
export function growRocks(ix, iz, trees = []) {
  const q = cellOf(ix, iz, S), R = streamOf(q, 0x51ED27), rocks = [];
  for (let k = 0; k < 16; k++) {
    const u = R(), v = R(), size = R(), a = R(), b = R(), c = R(), turn = R() + q.spin / 4, tilt = R(), tint = R(), keep = R(), { x, z } = q.at(u, v);
    if (lakeT(x, z) < 1.15 || clearingAt(x, z)) continue;
    const h = height(x, z), sl = slopeOf(x, z), rocky = rockAmt(h, sl, feltAt(x, z, h));
    if (sl > 1.05) continue; // (none where it would roll down: to 1.6 before, and on the mountains' pale stone the mossy boulders showed as if glued to it)
    // (more of them on the dry heath and in the cold, where little else stands)
    if (keep > 0.07 + rocky * 0.8 + smooth(30, 70, h) * 0.15 + dryOf(moistAt(x, z)) * 0.16 + snowOf(coldAt(x, z, h)) * 0.08) continue;
    const s = 0.4 + size * size * (1.1 + rocky * 1.3);
    rocks.push({ cell: q.id, k, x, z, y: h - s * 0.25, s, sx: s * (0.9 + a * 0.6), sy: s * (0.55 + b * 0.35), sz: s * (0.9 + c * 0.4), ry: turn * TAU, rx: tilt * 0.4 - 0.2, color: ROCK_COLS[Math.floor(tint * ROCK_COLS.length)] });
  }
  // scree: many smaller stones heaped at the foot of a cliff (after the boulders, from the same
  // stream, so they move none of them; small enough not to stand in your way)
  for (let k = 0; k < SCREE_TRIES; k++) {
    const u = R(), v = R(), size = R(), a = R(), b = R(), c = R(), turn = R() + q.spin / 4, tilt = R(), tint = R(), keep = R(), { x, z } = q.at(u, v);
    const h = height(x, z);
    if (h < 10 || lakeT(x, z) < 1.15 || clearingAt(x, z)) continue;
    const scree = screeAt(x, z, h);
    if (keep > scree * 1.4) continue;
    const s = 0.22 + size * 0.36;
    rocks.push({ cell: q.id, k: 20 + k, x, z, y: h - s * 0.3, s, sx: s * (0.9 + a * 0.6), sy: s * (0.5 + b * 0.3), sz: s * (0.9 + c * 0.4), ry: turn * TAU, rx: tilt * 0.6 - 0.3, color: ROCK_COLS[Math.floor(tint * ROCK_COLS.length)] });
  }
  // a mossy stone or two at the feet of a copse's trees (the owner's repainted meadow: trees in groups with rocks at
  // their feet), from a stream of their own so no boulder above moves; most too small to stand in your way
  const F = streamOf(q, 0x60D5EE);
  for (const t of trees) {
    const a = F() * TAU + q.ang, d = 1.3 + F() * 1.4, size = F(), b = F(), c = F(), turn = F() + q.spin / 4, tilt = F(), tint = F(), keep = F();
    if (!(keep < 0.3 * (t.copse || 0))) continue;
    const x = t.x + Math.cos(a) * d * t.s, z = t.z + Math.sin(a) * d * t.s;
    if (lakeT(x, z) < 1.15 || clearingAt(x, z) || trailDist(x, z) < 4 || onSaved(x, z)) continue;
    const h = height(x, z);
    if (slopeOf(x, z) > 0.6) continue;
    const s = 0.32 + size * size * 0.5;
    rocks.push({ cell: q.id, k: 1000 + t.k, x, z, y: h - s * 0.3, s, sx: s * (1 + b * 0.5), sy: s * (0.5 + c * 0.3), sz: s * (0.9 + b * 0.3), ry: turn * TAU, rx: tilt * 0.3 - 0.15, color: ROCK_COLS[Math.floor(tint * ROCK_COLS.length)] });
  }
  return rocks;
}

/**
 * Now and then a fallen log at the feet of a copse (world/logs.js draws them). From a stream of its own; not across a
 * trail, nor on water, a clearing, a camp or a lantern, nor through a tree. It lies along the ground, its ends at the
 * ground's height, and stands in your way.
 */
export function growLogs(ix, iz, trees = []) {
  const q = cellOf(ix, iz, S), F = streamOf(q, 0x10C5), logs = [];
  for (const t of trees) {
    const a = F() * TAU + q.ang, d = 2.4 + F() * 2.2, turn = F() * TAU + q.yaw, len = 2.4 + F() * 2.0, girth = F(), shape = F(), tint = F(), keep = F();
    if (!(keep < 0.11 * (t.copse || 0))) continue;
    const x = t.x + Math.cos(a) * d * Math.max(1, t.s), z = t.z + Math.sin(a) * d * Math.max(1, t.s), dx = Math.cos(turn), dz = -Math.sin(turn);
    const ends = [[x - dx * len * 0.5, z - dz * len * 0.5], [x, z], [x + dx * len * 0.5, z + dz * len * 0.5]];
    if (ends.some(([ex, ez]) => lakeT(ex, ez) < 1.2 || clearingAt(ex, ez) || trailDist(ex, ez) < 7 || onSaved(ex, ez) || gladeAt(ex, ez))) continue;
    const h0 = height(ends[0][0], ends[0][1]), h1 = height(ends[2][0], ends[2][1]), hm = height(x, z);
    if (Math.abs(h1 - h0) > len * 0.45 || slopeOf(x, z) > 0.55) continue;
    // (clear of every tree's trunk along its length)
    const clear = trees.every((o) => { const px = o.x - x, pz = o.z - z, u = Math.max(-len / 2, Math.min(len / 2, px * dx + pz * dz)); return (px - u * dx) ** 2 + (pz - u * dz) ** 2 > (0.9 + 0.25 * o.s) ** 2; });
    if (!clear || logs.some((l) => (l.x - x) ** 2 + (l.z - z) ** 2 < 16)) continue;
    const rad = 0.2 + girth * 0.14;
    logs.push({ x, z, y: Math.min((h0 + h1) / 2, hm) + rad * 0.62, sx: len, sy: rad, sz: rad, ry: turn, rz: Math.atan2(h1 - h0, len), len, rad, shape: Math.floor(shape * 3), color: col('#ffffff').multiplyScalar(0.85 + tint * 0.3) });
  }
  return logs;
}

const BUSH_GREENS = ['#7aa84a', '#86b352', '#6b9a40', '#93bb5a'].map(col);
/** The small plants of one square: bushes at the woods' edges, ferns under pines, mushrooms under broadleaf trees, drifts of wildflowers in the open. */
export function growSmall(ix, iz, trees) {
  const c = cellOf(ix, iz, S), R = streamOf(c, 0x2C1B3F), r = (a, b) => a + (b - a) * R(), x0 = ix * S, z0 = iz * S;
  const out = { bushes: [], ferns: [], shrooms: [], clover: [], flowers: [] };
  // (the land's own formula, not the drawn tiles: a square must come out the same whether or not its ground is loaded)
  const fits = (x, z) => { if (lakeT(x, z) <= 1.16 || clearingAt(x, z)) return false; const h = height(x, z); return rockAmt(h, slopeOf(x, z), feltAt(x, z, h)) < 0.2; };
  // the climate, taken once at the square's middle (it changes over hundreds of metres)
  const mx = x0 + S / 2, mz = z0 + S / 2, mh = height(mx, mz), rain = moistAt(mx, mz), dry = dryOf(rain), lush = lushOf(rain), snow = snowOf(snowCold(coldAt(mx, mz, mh), rain));
  for (const t of trees) {
    const bush = R(), fern = R(), shroom = R(), a1 = R() * TAU + c.ang, d1 = r(2.2, 3.6), a2 = R() * TAU + c.ang, d2 = r(1.0, 2.2), a3 = R() * TAU + c.ang;
    if (snow > 0.5) continue; // (under snow: nothing small)
    if (bush < (0.16 + 0.42 * (t.copse || 0)) * (1 - dry * 0.6)) { const x = t.x + Math.cos(a1) * d1, z = t.z + Math.sin(a1) * d1; if (fits(x, z)) out.bushes.push({ x, z, y: height(x, z) - 0.05, s: r(0.75, 1.3), ry: r(0, TAU) + c.yaw, color: BUSH_GREENS[Math.floor(R() * BUSH_GREENS.length)], flowers: R() < 0.3 }); } // (some bushes are in flower)
    if (t.type === 'pine' && fern < 0.3 + lush * 0.4) { const x = t.x + Math.cos(a2) * d2, z = t.z + Math.sin(a2) * d2; if (fits(x, z)) out.ferns.push({ x, z, y: height(x, z) - 0.03, s: r(0.8, 1.3), ry: r(0, TAU) + c.yaw }); }
    if (t.type !== 'pine' && shroom < 0.12 + lush * 0.18) for (let k = 0; k < 2; k++) { const d = r(0.7, 1.4), x = t.x + Math.cos(a3 + k * 2.1) * d, z = t.z + Math.sin(a3 + k * 2.1) * d; if (fits(x, z)) out.shrooms.push({ x, z, y: height(x, z) - 0.02, s: r(0.7, 1.3), ry: r(0, TAU) + c.yaw }); }
  }
  // clover: low patches in the open, where a fine noise says so
  for (let k = 0; k < 10; k++) {
    const u = R(), v = R(), s = r(0.8, 1.4), ry = r(0, TAU) + c.yaw, { x, z } = c.at(u, v);
    if (snow > 0.4 || noise4(CLOVER, x, z) < 0.55 - lush * 0.1 + dry * 0.12 || !fits(x, z)) continue;
    out.clover.push({ x, z, y: height(x, z) - 0.02, s, ry });
  }
  // wildflowers: drifts in the open meadow (where a broad patch of noise says so), each with a favourite kind
  const lupin = world.lupinColours || [];
  for (let k = 0; k < 5; k++) {
    const u = R(), v = R(), fav = Math.floor(R() * 3), n = 6 + Math.floor(R() * 9), rad = r(2, 5), keep = R(), { x: cx, z: cz } = c.at(u, v);
    // (few on the heath, none in the snow; a blossom grove is carpeted, mostly with tulips)
    const grove = groveAt(cx, cz) * (1 - snowOf(coldAt(cx, cz, mh)));
    const meadow = Math.max(smooth(0.46, 0.6, noise4(MEADOWS, cx, cz)) * (1 - woodAt(cx, cz) * 0.8) * (1 - dry * 0.7), grove) * (1 - snow);
    for (let m = 0; m < n; m++) {
      const a = R() * TAU + c.ang, d = rad * Math.sqrt(R()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, any = R() < 0.65 ? fav : Math.floor(R() * 3), s = r(0.8, 1.25), ry = r(0, TAU) + c.yaw, tint = R();
      const kind = grove > 0.5 && tint < 0.7 ? 2 : any;
      if (keep > meadow || !fits(x, z)) continue;
      out.flowers.push({ x, z, y: height(x, z) - 0.02, s, ry, kind, color: kind === 1 && lupin.length ? lupin[Math.floor(tint * lupin.length)] : null });
    }
  }
  return out;
}

/**
 * The middle layer (docs/beauty-and-discovery.md step A; the owner's pictures of 2026-12-06 have plants between the
 * grass and the trees everywhere): what each country grows at the feet of its boulders, along the edges of its trails,
 * by its streams and lakes and in drifts in the open. Heather on the heath, dry shrubs in the desert and the tundra,
 * berry bushes in the cold (white-topped in the snow), straw standing out of the snow, reeds in the swamp and at the
 * water's edge; and in the mild countries more bushes and ferns (ferns under every tree in lush country, not only under
 * pines). From a stream of its own, so nothing else moves; drawn by world/undergrowth.js, the bushes and ferns by the kit.
 */
const MIDDLE_KEYS = ['heather', 'berry', 'berrySnow', 'shrub', 'snowgrass', 'reeds', 'bushes', 'ferns'];
export function growMiddle(ix, iz, trees = [], rocks = []) {
  const c = cellOf(ix, iz, S), F = streamOf(c, 0x3A1DD1E), r = (a, b) => a + (b - a) * F(), x0 = ix * S, z0 = iz * S, out = {};
  for (const k of MIDDLE_KEYS) out[k] = [];
  const mx = x0 + S / 2, mz = z0 + S / 2, mh = height(mx, mz), rain = moistAt(mx, mz), dry = dryOf(rain), lush = lushOf(rain);
  const cold = coldAt(mx, mz, mh), snow = snowOf(snowCold(cold, rain)), B = biomesAt(mx, mz, mh), tundra = tundraOf(cold, snow), hot = hotLand(mx, mz, cold);
  // how much each kind belongs to this country (they need not sum to one: the open drifts take the largest)
  const want = {
    heather: dry * (1 - B.desert) * (1 - snow) * (1 - B.volcanic) * (1 - hot) * (1 - tundra * 0.7), // (none in a savanna: its mounds stood there like purple stones; little in the tundra)
    shrub: Math.max(B.desert, tundra * 0.6, B.volcanic * 0.5, dry * hot * 0.7),
    snowgrass: snow,
    berrySnow: snow * 0.35,
    berry: (tundra * 0.5 + lush * 0.12 + (1 - dry) * (1 - tundra) * (1 - B.volcanic) * 0.02) * (1 - snow) * (1 - B.desert), // (a thicket here and there in mild country too: something to eat within a few minutes' walk of home)
    reeds: B.swamp,
    bushes: (1 - dry * 0.7) * (1 - snow) * (1 - B.desert) * (1 - B.volcanic) * (1 - tundra * 0.6) * 0.35,
    ferns: Math.max(lush, B.enchanted) * (1 - snow) * (1 - tundra) * 0.6,
  };
  const ranked = Object.entries(want).sort((a, b) => b[1] - a[1]);
  const pickKind = (roll) => { let sum = 0; for (const [, v] of ranked) sum += v; let t = roll * sum; for (const [k, v] of ranked) { t -= v; if (t <= 0) return k; } return ranked[0][0]; };
  const total = ranked.reduce((a, [, v]) => a + v, 0);
  const HARDY = { snowgrass: 1, berrySnow: 1, shrub: 1 }; // (these stand on the high stony ground too, where the land counts as rock: straw and berries out of the snow)
  const ground = (x, z, wet = false, k = '') => {
    if (clearingAt(x, z) || onSaved(x, z) || trailDist(x, z) < 1.6) return false;
    const lt = lakeT(x, z);
    if (wet ? lt < 1.02 || lt > 1.3 : lt <= 1.16) return false;
    const h = height(x, z);
    return rockAmt(h, slopeOf(x, z), feltAt(x, z, h)) < 0.35 || (!!HARDY[k] && slopeOf(x, z) < 0.75);
  };
  const SIZE = { heather: [1.0, 1.7], berry: [0.7, 1.15], berrySnow: [0.7, 1.15], shrub: [0.6, 1.2], snowgrass: [0.9, 1.6], reeds: [0.75, 1.3], bushes: [0.55, 0.95], ferns: [0.7, 1.2] };
  const put = (k, x, z) => {
    const [a, b] = SIZE[k], y = height(x, z) - (k === 'reeds' ? 0.08 : 0.04), s = r(a, b), ry = r(0, TAU) + c.yaw, tint = F(), keep = F();
    if (k === 'bushes') out.bushes.push({ x, z, y: y - 0.01, s, ry, color: BUSH_GREENS[Math.floor(tint * BUSH_GREENS.length)], flowers: keep < 0.2 });
    else if (k === 'ferns') out.ferns.push({ x, z, y, s, ry });
    else out[k].push(Object.assign({ x, z, y, s, ry, keep, color: col('#ffffff').multiplyScalar(0.82 + tint * 0.32) }, k[0] === 'b' ? { cell: c.id, k: Math.floor(lot(x, z, 3, 41, 7) * 1e7) } : null)); // (a berry bush has a name, to be picked by)
  };
  // 1. at the feet of the boulders: one to three of the country's plants round each stone big enough to shelter them
  for (const rk of rocks) {
    const roll = F(), n = 1 + Math.floor(F() * 3), a0 = F() * TAU + c.ang;
    if (rk.s < 0.55 || roll > 0.75 || total < 0.05) continue;
    for (let m = 0; m < n; m++) {
      const a = a0 + m * 2.1 + F() * 0.6, d = Math.max(rk.sx, rk.sz) * 0.55 + 0.35 + F() * 0.4, x = rk.x + Math.cos(a) * d, z = rk.z + Math.sin(a) * d, k = pickKind(F());
      if (k !== 'reeds' && ground(x, z, false, k)) put(k, x, z);
    }
  }
  // 2. along the trails: runs of plants just off the tread, 2.2 to 4.5 m from its middle, where a long noise says so
  for (let k = 0; k < 40; k++) {
    const u = F(), v = F(), roll = F(), { x, z } = c.at(u, v);
    const td = trailDist(x, z);
    if (!(td > 2.2 && td < 4.5) || noise4(VERGES, x, z) < 0.47 || roll > 0.8 || total < 0.05) continue;
    const kind = pickKind(F());
    if (kind !== 'reeds' && ground(x, z, false, kind)) put(kind, x, z);
  }
  // 3. by the water: reeds along the streams and at the lakes' edges (not where the lake is frozen or the land is dry)
  const watery = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([u, v]) => { const x = x0 + u * S, z = z0 + v * S; return riverNear(x, z) || lakeT(x, z) < 1.8; });
  if (watery && snow < 0.5 && B.desert < 0.5) for (let k = 0; k < 150; k++) { // (only where there is water, then many tries: the banks are a thin band)
    const u = F(), v = F(), roll = F(), { x, z } = c.at(u, v);
    const rv = riverNear(x, z), byRiver = rv && rv.d > rv.w / 2 + 0.2 && rv.d < rv.w / 2 + 2.6, lt = lakeT(x, z), byLake = lt > 1.02 && lt < 1.3;
    if (!(byRiver || byLake) || roll > 0.55 + B.swamp * 0.4 - dry * 0.3 || noise4(REEDS, x, z) < 0.42) continue;
    if (ground(x, z, true) || (byRiver && ground(x, z))) put('reeds', x, z);
  }
  // 4. in the open: drifts of the country's plant, each a patch of a few to a dozen, where a broad noise says so
  for (let k = 0; k < 9; k++) {
    const u = F(), v = F(), n = 4 + Math.floor(F() * 10), rad = r(1.5, 4.5), kind = pickKind(F()), keep = F(), { x: cx, z: cz } = c.at(u, v);
    const patch = smooth(0.4, 0.6, noise4(DRIFTS, cx, cz));
    if (keep > patch * Math.min(1, total * 1.4) || kind === 'bushes') continue;
    for (let m = 0; m < n; m++) {
      const a = F() * TAU + c.ang, d = rad * Math.sqrt(F()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (kind === 'reeds' ? ground(x, z, true) || (B.swamp > 0.3 && ground(x, z)) : ground(x, z, false, kind)) put(kind, x, z);
    }
  }
  // 5. under the trees: ferns under any tree in lush country (not only under pines), berries under the cold country's trees
  for (const t of trees) {
    const roll = F(), a = F() * TAU + c.ang, d = r(1.2, 2.6), x = t.x + Math.cos(a) * d * Math.max(1, t.s), z = t.z + Math.sin(a) * d * Math.max(1, t.s);
    if (snow > 0.3 ? roll < 0.18 * snow : false) { if (ground(x, z, false, 'berrySnow')) put('berrySnow', x, z); continue; }
    if (t.type !== 'pine' && roll < Math.max(lush, B.enchanted) * 0.45 && ground(x, z)) put('ferns', x, z);
    else if (roll > 1 - tundra * 0.25 && ground(x, z)) put('berry', x, z);
  }
  return out;
}

/**
 * How many spots a square tries for flowers to pick: a few anywhere, many more where it lies in
 * the meadow round a lake (within `meadow` lake-radii of one).
 */
const PICK = { tries: 70, lakeTries: 1100, meadow: 2.4 };
/** Where a lake's sand ends and its grass begins, in lake-radii. */
const sandEnd = (L) => Math.max(1.06, 1 + 0.14 * L.beach);
/**
 * Where a lake's drifts of flowers are: two in three beside its path if it has one (either side),
 * the rest on the bank just above the sand. More round a bigger lake, fewer on the heath, none
 * round a frozen one. The same every time; kept on the lake.
 */
function driftsOf(lake) {
  if (lake.drifts) return lake.drifts;
  const R = mulberry32((Math.floor(lake.own * 4294967296) ^ Math.imul(WORLD.seed, 0x9E3779B1) ^ 0x3D4F1A) | 0);
  const c = lake.clime || { dry: 0, lush: 0, snow: 0 }, n = lake.frozen || c.snow > 0.3 ? 0 : Math.round(40 * (lake.R0 / 30) * (1 - c.dry * 0.6)), out = [];
  for (let i = 0; i < n; i++) {
    const a = R() * TAU + lake.ang, side = R() < 0.5 ? -1 : 1, off = R(), kind = Math.floor(R() * 64), size = 1.3 + R() * 1.3, count = 30 + Math.floor(R() * 26), seed = Math.floor(R() * 4294967296) | 0;
    const t = lake.ring && i % 3 < 2 ? PATH_T + side * (3.4 + off * 2.5) / lake.r(a) : sandEnd(lake) + 0.03 + off * 0.07, p = lake.point(a, t);
    out.push({ i, x: p.x, z: p.z, kind, size, count, seed });
  }
  return (lake.drifts = out);
}
onHomeMoved(() => { HOME.drifts = null; });
/**
 * The flowers you can pick in one square. The same answer every time, and each flower has a name
 * of its own (`id`) that it keeps, so a picked one can be remembered while its square is away.
 * Only the land's own rules decide (the lakes, their paths and clearings, the climate): never
 * where the landmarks happen to stand, nor which ground is loaded.
 */
export function growPicks(ix, iz) {
  const q = cellOf(ix, iz, S), R = streamOf(q, 0x7A11E5), x0 = ix * S, z0 = iz * S, out = [];
  const mx = x0 + S / 2, mz = z0 + S / 2, wet = moistAt(mx, mz), dry = dryOf(wet), chill = coldAt(mx, mz, height(mx, mz)), snow = snowOf(snowCold(chill, wet));
  if (snow > 0.4) return out; // (none under snow)
  const lakes = lakesNear(mx, mz, 220).filter((L) => Math.hypot(L.x - mx, L.z - mz) < L.rmax * PICK.meadow + S * 0.75);
  const tries = lakes.length ? PICK.lakeTries : PICK.tries, thin = 1 - dry * 0.6;
  for (let k = 0; k < tries; k++) {
    // (every try takes the same draws, so turning one spot down never moves or renames the flowers after it)
    const u = R(), v = R(), s = 0.8 + R() * 0.6, ry = R() * TAU + q.yaw, a = R(), b = R(), c = R(), keep = R(), stay = R(), { x, z } = q.at(u, v);
    if (noise4(PICKS, x, z) < 0.56) continue; // they grow in patches
    const L = lakeAt(x, z), lt = L.t(x, z), meadow = lt < PICK.meadow;
    if (k >= PICK.tries && !meadow) continue;
    // (a settled lake's meadow is thick with them; a wild lake's less so; open country has a few, fewer in the woods)
    if (stay > (meadow ? (L.settled ? 1 : 0.6) : 1 - woodAt(x, z) * 0.6) * thin) continue;
    if (lt < sandEnd(L) || L.path(x, z) > 0.2 || clearingAt(x, z)) continue;
    const h = height(x, z);
    if (rockAmt(h, slopeOf(x, z), feltAt(x, z, h)) > 0.2) continue;
    out.push(dressFlower({ id: q.id + ':' + k, x, z, y: h - 0.02, s, ry, keep, chill }, undefined, a, b, c));
  }
  // the drifts of the lakes here whose middle lies in this square
  for (const L of lakes) {
    for (const d of driftsOf(L)) {
      if (d.x < x0 || d.x >= x0 + S || d.z < z0 || d.z >= z0 + S) continue;
      const D = mulberry32(d.seed);
      for (let m = 0; m < d.count; m++) {
        const a = D() * TAU, far = d.size * Math.sqrt(D()) * (0.6 + 0.4 * D()), s = 0.8 + D() * 0.6, ry = D() * TAU + q.yaw, c = D(), keep = D();
        const du = Math.cos(a) * far * 1.4, dv = Math.sin(a) * far, x = d.x + du * q.ax[0] + dv * q.az[0], z = d.z + du * q.ax[1] + dv * q.az[1]; // drifts are a little long
        const N = lakeAt(x, z);
        if (N.t(x, z) < sandEnd(N) + 0.01 || N.path(x, z) > 0.15 || clearingAt(x, z)) continue;
        out.push(dressFlower({ id: L.id + ':d' + d.i + ':' + m, x, z, y: height(x, z) - 0.02, s, ry, keep, chill }, d.kind, 0, 0, c));
      }
    }
  }
  return out;
}
/** For tests and tools: every flower to pick within `r` metres of a spot, whether or not its square is loaded. */
export function picksNear(x, z, r) {
  const out = [];
  for (let iz = Math.floor((z - r) / S); iz <= Math.floor((z + r) / S); iz++) for (let ix = Math.floor((x - r) / S); ix <= Math.floor((x + r) / S); ix++) for (const f of growPicks(ix, iz)) if (Math.hypot(f.x - x, f.z - z) < r) out.push(f);
  return out;
}

/**
 * The biomes' own things in one square (core/biome.js): palms on the beaches and cacti in the desert, where no hard frost comes; crystals and glowing
 * mushrooms in the enchanted wood. From a stream of its own, so nothing else moves.
 */
export function growBiome(ix, iz) {
  const c = cellOf(ix, iz, S), R = streamOf(c, 0x6B10E), x0 = ix * S, z0 = iz * S, out = { palms: [], cacti: [], crystals: [], mushrooms: [], pools: [], lotus: [] };
  const mx = x0 + S / 2, mz = z0 + S / 2, B = biomesAt(mx, mz, height(mx, mz));
  if (B.desert < 0.05 && B.enchanted < 0.05 && B.swamp < 0.05 && !(seaAt(mx, mz) > 0)) return out;
  const PALM = ['#4f8a3a', '#5b9440', '#46803a'].map(col);
  const MUSH = [0xb8f4ff, 0x9fffd0, 0xffa6f0, 0xc7b0ff].map((c) => col('#' + c.toString(16).padStart(6, '0')));
  const CRYS = [0x7fe3ff, 0xb48cff, 0xff8fd6, 0x8fffd9].map((c) => col('#' + c.toString(16).padStart(6, '0')));
  const CACT = ['#5f8a3e', '#6d9645', '#557d38'].map(col), LOTUS = ['#ffd6ec', '#ffffff', '#f6b8ff', '#c9e8ff'].map(col);
  const mild = B.desert > 0 || seaAt(mx, mz) > 0 ? frostless(mx, mz, coldAt(mx, mz, height(mx, mz))) : 0;
  for (let k = 0; k < 60; k++) {
    const p = R(), q = R(), roll = R(), size = R(), turn = R() + c.spin / 4, v = Math.floor(R() * 4), tint = R(), { x, z } = c.at(p, q);
    if (lakeT(x, z) < 1.15 || clearingAt(x, z, false)) continue;
    const h = height(x, z), b = biomesAt(x, z, h);
    if (rockAmt(h, slopeOf(x, z), feltAt(x, z, h)) > 0.4) continue;
    if (b.beach > 0.3 && roll < 0.12 * mild) { out.palms.push({ x, z, y: h - 0.1, s: 0.85 + size * 0.4, ry: turn * TAU, v, color: PALM[Math.floor(tint * PALM.length)] }); continue; }
    if (roll < b.desert * 0.12 * mild) out.cacti.push({ x, z, y: h - 0.1, s: 0.8 + size * 0.6, ry: turn * TAU, v, color: CACT[Math.floor(tint * CACT.length)] });
    else if (roll > 1 - b.enchanted * 0.5) {
      if (size < 0.3) out.crystals.push({ x, z, y: h - 0.05, s: 0.6 + size * 2.4, ry: turn * TAU, v, color: CRYS[Math.floor(tint * CRYS.length)] });
      else out.mushrooms.push({ x, z, y: h - 0.02, s: 0.8 + size * 1.2, ry: turn * TAU, v, color: MUSH[Math.floor(tint * MUSH.length)] });
    } else if (roll < b.swamp * 0.3 && slopeOf(x, z) < 0.08) {
      // a still pool in the swamp's low ground (on level ground only, standing on its highest edge), and lotus on some
      const ps = 0.9 + size * 1.3;
      let top = h; for (let e = 0; e < 6; e++) { const a = e * 1.047 + c.ang; top = Math.max(top, height(x + Math.cos(a) * ps * 1.6, z + Math.sin(a) * ps * 1.6)); }
      if (top - h > 0.35) continue;
      out.pools.push({ x, z, y: top + 0.1, s: ps, ry: turn * TAU, v });
      for (let m = 0; m < Math.floor(tint * 4); m++) { const a = m * 2.4 - turn * TAU, d = ps * (0.3 + 0.15 * m); out.lotus.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, y: top + 0.12, s: 1 + size * 0.5, ry: a, v: m, color: LOTUS[(v + m) % LOTUS.length] }); }
    }
  }
  return out;
}

/** Distance from the camera to a square (0 inside it). */
const away = (q, cx, cz) => Math.hypot(Math.max(q.ix * S - cx, 0, cx - q.ix * S - S), Math.max(q.iz * S - cz, 0, cz - q.iz * S - S));

/**
 * Once a frame: grow the squares that have come within reach (a couple a frame, or all of them
 * at once with `all`), forget the ones left behind, and pass on what they hold. Returns true if
 * anything changed.
 */
export function updateWilds(cx, cz, all = false) {
  let cardsDirty = gone, modelsDirty = gone, smallDirty = gone || smallStale, made = 0;
  gone = false; smallStale = false; const past = swift() && !all; // (at an aeroplane's speed none are grown, and what stands is let go as it falls behind: world/aloft.js, world/skywoods.js)
  const i0 = Math.floor((cx - WILD.load) / S), i1 = Math.floor((cx + WILD.load) / S), j0 = Math.floor((cz - WILD.load) / S), j1 = Math.floor((cz + WILD.load) / S);
  for (let iz = j0; iz <= j1 && !past; iz++) {
    for (let ix = i0; ix <= i1; ix++) {
      const key = ix + ':' + iz;
      if (squares.has(key) || (!all && made >= 2)) continue;
      const q = { ix, iz, trees: null, rocks: null, small: null, picks: null, biome: null, near: false, close: false };
      if (away(q, cx, cz) >= WILD.load) continue;
      q.trees = growSquare(ix, iz);
      squares.set(key, q);
      made++;
      if (q.trees.length) cardsDirty = true;
    }
  }
  squares.forEach((q, key) => {
    const d = away(q, cx, cz);
    if (d > WILD.drop) { squares.delete(key); if (q.trees.length) cardsDirty = true; if (q.near) modelsDirty = true; if (q.close) smallDirty = true; return; }
    if (past) return;
    const isNear = q.near ? d < WILD.nearOut : d < WILD.nearIn;
    if (isNear !== q.near) { q.near = isNear; modelsDirty = true; if (isNear && !q.rocks) { q.rocks = growRocks(q.ix, q.iz, q.trees); q.logs = growLogs(q.ix, q.iz, q.trees); q.biome = growBiome(q.ix, q.iz); q.curio = growCurio(q.ix, q.iz, q.trees, q.rocks, q.logs, curioOff); } }
    const isClose = q.close ? d < WILD.closeOut : d < WILD.closeIn;
    if (isClose !== q.close) { q.close = isClose; smallDirty = true; if (isClose && !q.small && kit) q.small = growSmall(q.ix, q.iz, q.trees); if (isClose && !q.middle && kit) q.middle = growMiddle(q.ix, q.iz, q.trees, q.rocks || growRocks(q.ix, q.iz, q.trees)); if (isClose && !q.picks) q.picks = growPicks(q.ix, q.iz); }
  });
  if (cardsDirty || stale || cards === 0) {
    stale = false;
    const list = [];
    squares.forEach((q) => { for (const t of standing(q.trees)) list.push(t); });
    cards = list.length;
    lost = setFarTrees(list);
  }
  if (modelsDirty) {
    const list = [], stumps = [];
    squares.forEach((q) => {
      if (!q.near) return;
      const up = standing(q.trees); for (const t of up) { if (world.tintTree) world.tintTree(t); list.push(t); }
      if (up !== q.trees) for (const t of q.trees) if (!up.includes(t)) stumps.push(t);
    });
    if (world.setStumps) world.setStumps(stumps); // (features/gather.js)
    near = list.length;
    setWildTrees(list);
    setCherryTrees(list); // (the cherries among them shed petals: world/cherrypetals.js)
    // fallen logs: drawn, and in the way along their length
    const logs = [];
    squares.forEach((q) => { if (q.near && q.logs) for (const l of q.logs) logs.push(l); });
    logBlocks.forEach((b) => { const i = obstacles.indexOf(b); if (i >= 0) obstacles.splice(i, 1); });
    logBlocks = [];
    for (const l of logs) {
      if (!l.blocks) { const n = Math.ceil(l.len / 0.8), dx = Math.cos(l.ry), dz = -Math.sin(l.ry); l.blocks = []; for (let k = 0; k <= n; k++) { const u = (k / n - 0.5) * (l.len - 0.3); l.blocks.push({ x: l.x + dx * u, z: l.z + dz * u, r: l.rad + 0.2 }); } }
      for (const b of l.blocks) { obstacles.push(b); logBlocks.push(b); }
    }
    logCount = logs.length;
    lostLogs = setWildLogs(logs);
    // the small things to come upon: drawn, and in the way where they are solid
    const curios = [];
    squares.forEach((q) => { if (q.near && q.curio) curios.push(q.curio); });
    curioBlocks.forEach((b) => { const i = obstacles.indexOf(b); if (i >= 0) obstacles.splice(i, 1); });
    curioBlocks = [];
    for (const c of curios) for (const b of c.blocks) { obstacles.push(b); curioBlocks.push(b); }
    curioCount = curios.length;
    lostCurios = setCurios(curios);
    lostRocks = setRocks();
    // the biomes' own things, with the boulders
    const things = { palms: [], cacti: [], crystals: [], mushrooms: [], pools: [], lotus: [] };
    squares.forEach((q) => { if (q.near && q.biome) for (const k in things) for (const it of q.biome[k]) things[k].push(it); });
    biomeCount = things.palms.length + things.cacti.length + things.crystals.length + things.mushrooms.length + things.pools.length + things.lotus.length;
    lostRocks += world.setBiomeThings ? world.setBiomeThings(things) : 0;
  }
  if (worn) setRocks();
  if (smallDirty) {
    const all4 = { bushes: [], ferns: [], shrooms: [], clover: [], flowers: [] };
    const mid = { heather: [], berry: [], berrySnow: [], berryBare: [], berrySnowBare: [], shrub: [], snowgrass: [], reeds: [] };
    squares.forEach((q) => {
      if (!q.close) return;
      if (q.small) for (const k in all4) for (const it of q.small[k]) if (!underCurio(q.curio, it) && !onBuilt(it, k)) all4[k].push(it);
      if (q.middle) for (const k in q.middle) { const to = all4[k] || mid[k]; for (const it of q.middle[k]) if (!underCurio(q.curio, it) && !onBuilt(it, k)) (picked(it) ? mid[k + 'Bare'] : to).push(it); }
    });
    smallCount = all4.bushes.length + all4.ferns.length + all4.shrooms.length + all4.clover.length + all4.flowers.length;
    middleCount = Object.values(mid).reduce((a, l) => a + l.length, 0);
    lostSmall = (world.setWildUndergrowth ? world.setWildUndergrowth(all4) : 0) + (world.setWildFlowers ? world.setWildFlowers(all4.flowers) : 0) + (world.setMiddleLayer ? world.setMiddleLayer(mid) : 0);
    // the flowers to pick: features/flowers.js keeps them, and says which are drawn
    const picks = [];
    squares.forEach((q) => { if (q.close && q.picks) for (const f of q.picks) if (!underCurio(q.curio, f) && !onBuilt(f)) picks.push(f); });
    pickCount = picks.length;
    world.picks = picks;
    if (world.setPicks) world.setPicks(picks);
  }
  return cardsDirty || modelsDirty || smallDirty;
}

/** Grow everything within reach of (x, z) now (at load, and after being moved a long way). */
export function settleWilds(x, z) { updateWilds(x, z, true); }

/** The nearest small thing to a spot (of a kind, if one is named; world/curios.js) within `r` metres, or null: for the `goto` command and tests. Looks square by square, so a rare kind takes a while. */
export function nearestCurio(x, z, kind = null, r = 1500) {
  const cx = Math.floor(x / S), cz = Math.floor(z / S), n = Math.ceil(r / S), list = [];
  for (let iz = cz - n; iz <= cz + n; iz++) for (let ix = cx - n; ix <= cx + n; ix++) { const d = Math.hypot((ix + 0.5) * S - x, (iz + 0.5) * S - z); if (d < r) list.push([d, ix, iz]); }
  list.sort((a, b) => a[0] - b[0]);
  for (const [, ix, iz] of list) { if (!curioSquare(ix, iz)) continue; const c = curioOf(ix, iz); if (c && (!kind || c.kind === kind)) return c; }
  return null;
}
/** The small thing of one square, or null, worked out afresh. */
export function curioOf(ix, iz) { if (!curioSquare(ix, iz)) return null; const trees = growSquare(ix, iz); return growCurio(ix, iz, trees, growRocks(ix, iz, trees), growLogs(ix, iz, trees), curioOff); }

/**
 * For tests and the debug panel: squares kept, trees with a card, trees drawn as models, boulders,
 * small plants and flowers to pick set out. `dropped` is things that found no free slot to be drawn in: it should stay 0.
 */
export const wildStats = () => ({ squares: squares.size, cards, near, rocks: rockCount, things: biomeCount, small: smallCount, middle: middleCount, picks: pickCount, logs: logCount, curios: curioCount, dropped: lost + lostRocks + lostLogs + lostCurios + lostSmall + (world.picksDropped || 0) + ((world.roundTop && world.roundTop.dropped) || 0) });
