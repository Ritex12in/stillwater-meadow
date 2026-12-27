// The shape of the world: terrain height, lakes, the path round a lake, the jetty, and where you
// can walk. The land has no edge, for it is a ball (core/fold.js lays it flat): its height is a formula
// of the world's seed and a place on the ball, so it can be worked out anywhere, in any order (the
// ground is drawn from it in tiles: see world/terrain.js). What country a spot is in, sea or mountains,
// cold or dry, comes from the planet (core/lie.js).
//
// Whatever stands in the land belongs to a cell of some grid on the ball (fold.js cellOf): it is drawn
// by the cell's own numbers and laid in it as it lies on the ball, so it is the same whichever way you
// came, and however the cell's face lies turned on the plane. Its `id` is its name on the ball (for the
// save); its `key`, where it is on the plane now (for what is kept about it as it is drawn).
//
// Lakes and the places beside them are data, not constants: a lake is an object (makeLake) that
// knows its own outline, and the jetty, campfire, bench, chairs and starting spot are worked out
// from a lake (landmarksOf). Questions about a spot ("how far from the water is this?") go to the
// lake nearest that spot (lakeAt), so the same code holds for one lake or many. Lakes are
// scattered over the whole land by its seed (see "Lakes from the seed"); one of them is HOME, the
// lake you start beside, and the single-lake names (LAKE, lakeR, lakePoint, SPAWN, dockStart, ...)
// stand for whichever lake the landmarks are at (HOME, until they move).
import { TAU, smooth, clamp, lerp, hash, mulberry32 } from './math.js';
import { field, noise4, noise4D, cellOf, cellCache, boxCache, onRefold, onHomeMoved, placedIn, carried, angAt, SIDE, PLANET, aimAt, read } from './fold.js';
import { seaAt, rangeAt, coldBase, rainAt, swingAt, latAt, shadeWay, emberAt, landAt } from './lie.js';
import { TREES_END, ALL_TUNDRA } from './measures.js';
import { iceFrom, phaseName, phaseHere, WINTER_CHILL } from './year.js';
import { seasonState, tide } from './state.js';
import { worldSeed } from '../systems/save.js';
import { query } from './env.js';

export { seaAt, rangeAt, coldBase, rainAt };
export const PATH_T = 1.32;       // the path runs round a lake at this many lake-radii

/** The world's seed: one number decides the whole planet (the save picks it, systems/save.js: the address's `?seed=`, else your last world, else a new one at random). */
export const WORLD = { seed: worldSeed };
// the fields of noise the land is made of: how fine each is (1 / metres), and a salt of its own (core/lie.js has 11 to 14)
const MEADOW = field(0.018, 1), HILLS = field(0.0055, 2), CRESTS = field(0.0038, 3), DETAIL = field(0.021, 4), CLIFFS = field(0.0009, 5), GROVES = field(0.0042, 6), WOODS = field(0.0063, 7), WONDERS = field(0.0011, 8), KINDS = field(0.0004, 9), PLAINS = field(0.0007, 10), PEAKS = field(0.011, 15);

// ── Lakes ──────────────────────────────────────────────────────
/**
 * A lake at (x, z). Its shore is a wobbly circle, drawn out long one way: at angle `a` from the
 * centre the radius is
 *   (R0 + A3 sin(3a + P3) + A5 cos(5a + P5) + A7 sin(7a + P7)) x (1 + E cos(2(a - TH)))
 * (the lake's water shader draws its foam and shallows from the same numbers). Lakes differ in
 * more than outline: `beach` is how broad the sand round it is (1 as at home; near 0, grass or
 * snow comes down to the water), `ring` whether a path circles it, `tint` the cast of its water.
 * The angles are given as they are on the ball; `ang` is how far the lake's face lies turned on the
 * plane (fold.js cellOf), and the lake keeps them turned by it: P3, P5, P7 and TH as they are drawn.
 */
export function makeLake({ x, z, R0 = 30, A3 = 4, P3 = 0, A5 = 2.5, P5 = 1.3, A7 = 1.5, P7 = 0.4, E = 0, TH = 0, ang = 0, beach = 1, ring = true, tint = [1, 1, 1] }) {
  const rmax = (R0 + Math.abs(A3) + Math.abs(A5) + Math.abs(A7)) * (1 + E);
  // how far out its bowl runs before the land is its own again, in lake-radii: 1.6 at home, more for a small lake (or it would lie in a pit), but never past 80 m
  const bowl = Math.max(1.6, Math.min(44 / R0, 80 / rmax));
  const L = { x, z, R0, A3, P3, A5, P5, A7, P7, E, TH, ang: 0, beach, ring, tint, rmax, bowl, id: 'home', key: '0:0', own: 0.5, name: 'Stillwater', frozen: false, reach2: (rmax * 7.5) ** 2 }; // (reach2: beyond this the lake has no say in the land)
  let p3 = P3, p5 = P5, p7 = P7, th = TH;
  /** Lay the lake at a spot of the plane, turned by `turned` (as `ang` above); what is built round it (`turn`: kitOf) turns with it. */
  L.lay = (nx, nz, turned) => { L.x = nx; L.z = nz; p3 = L.P3 = P3 - 3 * turned; p5 = L.P5 = P5 - 5 * turned; p7 = L.P7 = P7 - 7 * turned; th = L.TH = TH + turned; if (L.turn !== undefined) L.turn += turned - L.ang; L.ang = turned; };
  if (ang) L.lay(x, z, ang);
  /** Shore radius at angle `a`. */
  L.r = (a) => (R0 + A3 * Math.sin(3 * a + p3) + A5 * Math.cos(5 * a + p5) + A7 * Math.sin(7 * a + p7)) * (1 + E * Math.cos(2 * (a - th)));
  /** How far out a spot is, in lake-radii: 0 at the centre, 1 on the shore. */
  L.t = (px, pz) => { const dx = px - L.x, dz = pz - L.z; return Math.hypot(dx, dz) / L.r(Math.atan2(dz, dx)); };
  /** The spot at angle `a`, `t` lake-radii out. */
  L.point = (a, t) => ({ x: L.x + Math.cos(a) * L.r(a) * t, z: L.z + Math.sin(a) * L.r(a) * t });
  /** How much a spot is on the path that circles the lake (0..1; 0 everywhere if no path does). */
  L.path = (px, pz) => {
    if (!ring) return 0;
    const dx = px - L.x, dz = pz - L.z;
    const r = L.r(Math.atan2(dz, dx)) * PATH_T;
    return 1 - smooth(1.3, 2.7, Math.abs(Math.hypot(dx, dz) - r));
  };
  return L;
}
// ── Islands ───────────────────────────────────────────────────
// Some of the bigger wild lakes (not home, nor a settled lake: the boat tours the home lake) have an
// island: a low mound of land off the lake's middle, its shore wobbling, sand round its edge and grass
// on top, a tree or two, reeds round it. Its height rises from the lake floor to `top` metres in its
// middle; the water laps it where that is 0. Fixed by the seed from the lake's own square (from its
// own draws, so the lake itself is as it was). You reach it only over the ice, when the lake freezes.
/** How far out a spot is on an island, in its radii (its shore is at `I.shore`). */
export function isleQ(I, x, z) {
  const dx = x - I.x, dz = z - I.z, a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) / (I.r * (1 + 0.16 * Math.sin(3 * a + I.p1) + 0.09 * Math.sin(5 * a + I.p2)));
}
/** The point at angle `a`, `q` island-radii out. */
export function islePoint(I, a, q) {
  const r = I.r * (1 + 0.16 * Math.sin(3 * a + I.p1) + 0.09 * Math.sin(5 * a + I.p2)) * q;
  return { x: I.x + Math.cos(a) * r, z: I.z + Math.sin(a) * r };
}
/** The island's own ground at a spot (it is the lake floor wherever that is higher). */
const isleH = (I, x, z) => { const q = isleQ(I, x, z); return I.top - (I.top + 0.9) * q * q; };
/** A lake's island, or null. (`c`: the lake's cell.) */
function isleOf(L, c) {
  const sd = WORLD.seed | 0, h = (k) => hash(c.a * 53 + k * 101 + sd, c.b * 71 + k * 37 + 907);
  if (L.R0 < 20 || h(0) > 0.7) return null;
  const a = h(1) * TAU + c.ang, r = L.R0 * (0.2 + 0.1 * h(2)), top = 1.4 + 2.2 * h(3);
  // off the middle (whose water stays deep), and well inside the shore on that side
  const I = { x: 0, z: 0, r, top, shore: Math.sqrt(top / (top + 0.9)), p1: h(5) * TAU - 3 * c.ang, p2: h(6) * TAU - 5 * c.ang };
  // with open water all round it (looked at all the way round, a little beyond its shore), moved in toward the middle if need be
  for (let off = Math.min(L.R0 * (0.34 + 0.14 * h(4)), 0.8 * L.r(a) - r * 1.25); off >= r * 1.35; off *= 0.88) { // (the lake's middle stays a metre deep or more)
    I.x = L.x + Math.cos(a) * off; I.z = L.z + Math.sin(a) * off;
    let clear = true;
    for (let k = 0; k < 16 && clear; k++) { const p = islePoint(I, (k / 16) * TAU, I.shore * 1.45); if (L.t(p.x, p.z) > 0.9) clear = false; }
    if (clear) return I;
  }
  return null;
}
/** Is a spot on an island's dry land (`margin` island-radii in from its shore)? */
export function onIsland(x, z, margin = 0) {
  const I = lakeAt(x, z).isle;
  return !!I && isleQ(I, x, z) < I.shore - margin;
}
/** The side of the cells the land is ruled into, one lake (or none) to a cell. */
export const LAKE_CELL = 420;
/**
 * The home lake: the one you start beside. Like every lake it comes from the world's seed; unlike
 * the others it is always there (in the cell by the middle of the first face), is always settled, has
 * every landmark, and lies in mild country. It is put at the flattest of a dozen spots in its
 * cell, well clear of the mountains, and kept near enough round, and big enough, that a jetty
 * always fits and the boat has room for its tour.
 */
function makeHome() {
  const R = mulberry32((Math.imul(WORLD.seed, 0x2545F491) ^ 0x1B873593) | 0);
  let spot = null;
  for (let k = 0; k < 14; k++) {
    const x = (0.2 + R() * 0.6) * LAKE_CELL, z = (0.2 + R() * 0.6) * LAKE_CELL, rough = rangeAt(x, z) + noise4(HILLS, x, z) * 0.3;
    if (!spot || rough < spot.rough) spot = { x, z, rough };
  }
  const R0 = 27 + R() * 6, wob = 0.55 + R() * 0.45;
  return makeLake({ x: spot.x, z: spot.z, R0, A3: R0 * 0.13 * wob, P3: R() * TAU, A5: R0 * 0.085 * wob, P5: R() * TAU, A7: R0 * 0.05 * wob, P7: R() * TAU, E: R() * 0.1, TH: R() * Math.PI });
}
export const HOME = makeHome();
HOME.settled = true; HOME.own = hash(WORLD.seed * 13 + 1, 29);
HOME.clime = { dry: 0, lush: 0, snow: 0 };
// Go round the ball and home comes up again in another square of the plane, turned maybe. There is one HOME, and it is
// where home shows nearest you: this moves it, 20 km from you or more (fold.js onHomeMoved), and all that hangs on it.
const HOME_AT = { a: HOME.x, b: HOME.z }, HOME_CELL = SIDE / LAKE_CELL / 2;
let HOME_CX = Math.floor(HOME.x / LAKE_CELL), HOME_CZ = Math.floor(HOME.z / LAKE_CELL);
onHomeMoved((q, was) => {
  const p = placedIn(q, HOME_AT.a, HOME_AT.b); HOME.lay(p.x, p.z, -q.spin * TAU / 4);
  HOME_CX = Math.floor(p.x / LAKE_CELL); HOME_CZ = Math.floor(p.z / LAKE_CELL); HOME.key = HOME_CX + ':' + HOME_CZ; HOME.marks = null;
  // (its shrine goes along: to look for the place again would find the same one, in 0.3 s)
  if (homeShrine) { const s = carried(was, q, homeShrine.x, homeShrine.z), k = Math.hypot(p.x - s.x, p.z - s.z); homeShrine = { ...homeShrine, key: 'home@' + HOME.key, x: s.x, z: s.z, fx: (p.x - s.x) / k, fz: (p.z - s.z) / k }; }
  if (dome) { const s = carried(was, q, dome.x, dome.z); dome = { ...dome, key: 'observatory:home@' + HOME.key, x: s.x, z: s.z, turn: Math.atan2(p.x - s.x, p.z - s.z) }; SITE_KINDS.observatory.cells.clear(); }
});

// ── Lakes from the seed ────────────────────────────────────────
// The land is ruled into cells LAKE_CELL metres wide, and each has one lake or none, decided by the
// world's seed and the cell: where in it the lake lies, how big it is and the shape of its shore: round
// ponds, long narrow waters, lakes with deep bays. A lake keeps to the middle of its cell, which keeps
// any two far enough apart that their bowls never touch; none lies among the mountains, and few in dry
// country. The country it lies in gives it its character: a broad beach in the meadows and broader
// still on the heath, where the water is clear turquoise; grass to the water's edge and dark green water
// in lush country; ice the year round in the snow. Some have a path worn round them. One cell holds HOME.
const lakeCells = cellCache(LAKE_CELL, 20000, LAKE_CELL), aroundCells = cellCache(LAKE_CELL, 20000, LAKE_CELL * 2);
const NAME_A = ['Mirror', 'Heron', 'Willow', 'Amber', 'Silver', 'Moss', 'Lark', 'Fern', 'Otter', 'Birch', 'Glass', 'Hollow', 'Mist', 'Reed', 'Thistle', 'Ember', 'Swan', 'Dawn', 'Quiet', 'Lantern'];
const NAME_COLD = ['Frost', 'Snow', 'White', 'Winter', 'Crystal', 'Pale'], NAME_B = ['water', 'mere', 'pool', 'tarn', 'deep', 'rest', 'glass', 'hollow'];
/** The first of a cell's draws: whether it has a lake and where (and the random stream, for the rest of the lake). */
function cellSpot(c) {
  const R = mulberry32((Math.floor(hash(c.a * 11 + 7, c.b * 17 - 3) * 4294967296) ^ Math.imul(WORLD.seed, 0x85EBCA6B)) | 0);
  const luck = R(), u = 0.2 + R() * 0.6, { x, z } = c.at(u, 0.2 + R() * 0.6);
  return { R, x, z, there: luck < 0.62 && luck < 0.06 + 0.56 * smooth(0.2, 0.4, rainAt(x, z)) && rangeAt(x, z) < 0.3 && seaAt(x, z) < 0.01 }; // (in the desert one in ten of them is left: an oasis)
}
// Settled lakes are the ones with things built beside them: a jetty, a fire, a bench (see kitOf).
/**
 * Whether lakes away from home are settled (with a jetty, fire, bench and lamps of their own). For
 * now they are not: away from home the lakes are wild (the owner's decision: lamps and benches out
 * in the wilds looked out of place). The rules for settled lakes are kept, and `?settlements=1`
 * turns them on (their tests use it).
 */
export const SETTLEMENTS = query.has('settlements');
// (a worker finds the land ahead of you, core/beside.worker.js: there all that is dear to find is noted as it is found, and handed over to be taken in here. See adoptLand, below)
let journal = null;
const noted = (what, a, b, c, it) => { if (journal) journal.push([what, a, b, c, it]); return it; }, endOf = (p) => ({ id: p.id, key: p.key, kind: p.kind, variant: p.variant, x: p.x, z: p.z, out: p.out, ring: p.ring });
let sitesReady = false;
// A lake is settled if it outranks every lake in the eight cells round its own, by a rank fixed
// by the seed. So no two settled lakes are neighbours: they lie half a kilometre apart at the
// least, each out of sight of the next. The home lake outranks all.
const isHomeCell = (c) => c.face === 0 && c.a === HOME_CELL && c.b === HOME_CELL;
const cellRank = (c) => (isHomeCell(c) ? 2 : hash(c.a * 5 + 1 + WORLD.seed * 3, c.b * 9 - 4));
function settledCell(cx, cz) {
  const mine = cellRank(cellOf(cx, cz, LAKE_CELL));
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dz) continue;
    const c = cellOf(cx + dx, cz + dz, LAKE_CELL);
    if (cellRank(c) > mine && (isHomeCell(c) || cellSpot(c).there)) return false;
  }
  return true;
}
function lakeOfCell(cx, cz) {
  let L = lakeCells.get(cx, cz);
  if (L !== undefined) return L;
  L = null;
  const c = cellOf(cx, cz, LAKE_CELL);
  if (cx === HOME_CX && cz === HOME_CZ) L = HOME;
  else if (!isHomeCell(c)) {
    const { R, there, x, z } = cellSpot(c), settled = SETTLEMENTS && there && settledCell(cx, cz);
    const size = R(), p3 = R() * TAU, p5 = R() * TAU, p7 = R() * TAU, wob = 0.35 + R() * 1.25, n1 = R(), n2 = R(), long = R(), th = R() * Math.PI, worn = R();
    if (there) {
      // size, how deeply the shore is scalloped, and how long and narrow it is (one in three is nearly round);
      // then scaled down, if need be, so the longest reach of the shore stays inside the lake's own cell
      let R0 = 12 + size * size * 30;
      const E = long < 0.33 ? long * 0.15 : 0.08 + (long - 0.33) * 0.42, lobes = (0.13 + 0.085 + 0.05) * wob;
      R0 *= Math.min(1, 47 / (R0 * (1 + lobes) * (1 + E)));
      // its character, from the country it lies in
      const rain = rainAt(x, z), dry = dryOf(rain), lush = lushOf(rain), snow = snowOf(coldAt(x, z, 1));
      const beach = clamp(1 + dry * 0.5 - lush * 0.8 - snow * 0.9, 0.1, 1.5);
      const tint = [1 - lush * 0.3 - dry * 0.12 - snow * 0.12, 1 + lush * 0.04 + dry * 0.16 - snow * 0.04, 1 - lush * 0.2 + dry * 0.12 + snow * 0.12];
      L = makeLake({ x, z, R0, A3: R0 * 0.13 * wob, P3: p3, A5: R0 * 0.085 * wob, P5: p5, A7: R0 * 0.05 * wob, P7: p7, E, TH: th, ang: c.ang, beach, ring: settled || (SETTLEMENTS && worn < 0.25), tint }); // (a settled lake always has its path)
      L.id = c.id; L.key = cx + ':' + cz; L.own = hash(c.a * 3 + 1, c.b * 7 + 5); // (`own`: a number of its own)
      L.settled = settled;
      L.clime = { dry, lush, snow }; // (the country it lies in: what grows and lives at it follows from this)
      L.frozen = snow > 0.6;
      if (!settled) L.isle = isleOf(L, c);
      const first = L.frozen ? NAME_COLD : NAME_A;
      L.name = first[Math.floor(n1 * first.length)] + NAME_B[Math.floor(n2 * NAME_B.length)];
    }
  }
  return lakeCells.set(cx, cz, L);
}
/** The lakes that could matter at a spot: those of its cell and the eight round it. */
let lastAround = null, lastCX = NaN, lastCZ = NaN;
function lakesAround(x, z) {
  const cx = Math.floor(x / LAKE_CELL), cz = Math.floor(z / LAKE_CELL);
  if (cx === lastCX && cz === lastCZ) return lastAround;
  let list = aroundCells.get(cx, cz);
  if (!list) {
    list = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const L = lakeOfCell(cx + dx, cz + dz); if (L) list.push(L); }
    aroundCells.set(cx, cz, list);
  }
  lastCX = cx; lastCZ = cz; lastAround = list;
  return list;
}
/** Every lake within `r` metres of a spot, nearest first. */
export function lakesNear(x, z, r) {
  const out = [], c0 = Math.floor((x - r) / LAKE_CELL), c1 = Math.floor((x + r) / LAKE_CELL), d0 = Math.floor((z - r) / LAKE_CELL), d1 = Math.floor((z + r) / LAKE_CELL);
  for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) { const L = lakeOfCell(cx, cz); if (L && Math.hypot(L.x - x, L.z - z) < r + L.R0) out.push(L); }
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}
const farCells = cellCache(LAKE_CELL, 20000, LAKE_CELL * 5);
let lastFar = null, lastFX = NaN, lastFZ = NaN;
onRefold(() => { lastCX = NaN; lastFX = NaN; });
/**
 * The lake nearest a spot that has none about it, or null: the nearest of those within four cells. They are kept for each cell: in country
 * without lakes this is asked at every spot (the ground, the grass, the woods), and going through the 81 cells each time took two thirds of the
 * time a square of woods needs to grow.
 */
function lakeFarOff(x, z) {
  const cx = Math.floor(x / LAKE_CELL), cz = Math.floor(z / LAKE_CELL);
  if (cx !== lastFX || cz !== lastFZ) {
    let list = farCells.get(cx, cz);
    if (!list) { list = []; for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const L = lakeOfCell(cx + dx, cz + dz); if (L) list.push(L); } farCells.set(cx, cz, list); }
    lastFX = cx; lastFZ = cz; lastFar = list;
  }
  let best = null, bd = Infinity;
  for (let i = 0; i < lastFar.length; i++) { const L = lastFar[i], d = Math.hypot(L.x - x, L.z - z); if (d < bd && d < LAKE_CELL * 4 + L.R0) { bd = d; best = L; } }
  return best;
}
/** The lake nearest a spot (by how far out the spot is, in that lake's own radii). There always is one, though it may be far off. */
export function lakeAt(x, z) {
  const list = lakesAround(x, z);
  let best = null, bt = Infinity;
  for (let i = 0; i < list.length; i++) {
    const L = list[i], dx = x - L.x, dz = z - L.z, d2 = dx * dx + dz * dz;
    const t = d2 > L.reach2 ? Math.sqrt(d2) / L.R0 : L.t(x, z); // (far off, the exact shore doesn't matter)
    if (t < bt) { bt = t; best = L; }
  }
  return best || lakeFarOff(x, z) || HOME;
}
/** How far out a spot is from its nearest lake, in lake-radii (1 = on the shore). */
export const lakeT = (x, z) => lakeAt(x, z).t(x, z);
/** How much a spot is on the path round its nearest lake. */
export const pathAmt = (x, z) => lakeAt(x, z).path(x, z);
// the single-lake names: the lake the landmarks stand at (the home lake, until anchorTo moves them)
export let LAKE = HOME, lakeR = HOME.r;

// ── Terrain ────────────────────────────────────────────────────
/**
 * The lie of the land before any lake is cut into it. Three layers: the gentle meadow underfoot;
 * broad rolling hills; and, in some regions, mountains with long sharp ridges. The hills and
 * mountains are held back round every lake (`open` is 0 by a lake, 1 away from any), so each lake
 * lies in its own valley. Never below 0.6 m: the only water is the lakes.
 */
/**
 * How strongly the mountains' fine relief is worn off their steep sides (see land()). Running water
 * and falling rock strip the small bumps from a steep slope and leave them on the ridges and the
 * flats; here the bumps shrink by 1 / (1 + EROSION * slope²), the slope being that of the broad
 * shape of the mountain beneath them.
 */
export const EROSION = 1.0;
/**
 * How far to either side of its line a mountain's crest is rounded, in metres. The crests are folds in the noise, sharp as knives, and the ground's points fell now on
 * such an edge, now beside it: every ridge stood against the sky as a row of teeth (until 2026-12-25). For ground drawn coarser than you walk on (`cell`: metres
 * from point to point) the crest is drawn as broad as a cell is from corner to corner, so that points lie on it all the way along: it keeps its height and its line.
 */
const CREST = 4;
const gH = [0, 0, 0], gC = [0, 0, 0];
function land(x, z, open, cell) {
  const sea = seaAt(x, z), h = landShape(x, z, open, cell);
  return sea > 0 ? h * (1 - sea) - sea * SEA_DEPTH : h; // (the hills too go under the open sea: only the islands stand out of it)
}
function landShape(x, z, open, cell) {
  const meadow = 0.6 + noise4(MEADOW, x, z) * 7.5;
  if (open <= 0) return meadow;
  const range = rangeAt(x, z);
  const steps = cliffsAt(x, z) * open; // (the windy cliffs: below)
  if (range <= 0) { const hills = noise4(HILLS, x, z); return stepped(meadow + open * hills * hills * 46 * (1 - 0.8 * plainsAt(x, z)), hills, steps); }
  // the mountains: broad hills and ridged crests (with their slopes, in metres per metre)...
  noise4D(HILLS, x, z, gH);
  noise4D(CRESTS, x, z, gC);
  const hills = gH[0], w = 2 * gC[0] - 1, per = 2 * Math.hypot(gC[1], gC[2]), e = per * CREST; // (`w` runs through 0 at a crest, `per` a metre)
  const off = Math.max(0, Math.abs(w) - per * 0.7 * cell), round = off < e;
  const crest = 1 - (round ? (off * off + e * e) / (2 * e) : off), fall = 2 * (w < 0 ? -1 : 1) * (round ? off / e : 1); // ridged: long narrow tops, rounded over a few metres
  const kx = 2 * hills * 46 * gH[1] - range * 2 * crest * 205 * fall * gC[1];
  const kz = 2 * hills * 46 * gH[2] - range * 2 * crest * 205 * fall * gC[2];
  // ...and their fine relief, worn off where that broad shape is steep
  const wear = 1 / (1 + EROSION * (kx * kx + kz * kz) * open * open);
  const detail = 0.5 + (noise4(DETAIL, x, z) - 0.5) * wear;
  const flat = range < 0.18 ? 1 - 0.8 * plainsAt(x, z) : 1;
  const h0 = meadow + open * (hills * hills * 46 * flat + range * (28 + crest * crest * 205 + detail * 24 * range));
  return stepped(h0, hills, steps);
}
/** In the windy cliffs the hills rise higher and step into plateaus. */
function stepped(h, hills, steps) {
  if (steps <= 0) return h;
  const up = h + steps * hills * hills * 40 * (1 - smooth(40, 80, h));
  return up + (terrace(up) - up) * steps;
}
/** The windy cliffs' field (0..1): hilly, mild-to-dry country stepped into high plateaus. */
export function cliffsAt(x, z) {
  const f = smooth(0.64, 0.7, noise4(CLIFFS, x, z)) * smooth(400, 800, Math.hypot(x - HOME.x, z - HOME.z)); if (f <= 0) return 0;
  const base = coldBase(x, z); return f * (1 - smooth(0.08, 0.3, rangeAt(x, z))) * (1 - smooth(0.15, 0.3, base)) * (1 - smooth(-0.3, -0.45, base));
}
/**
 * Land stepped into flat plateaus, each about 16 m above the last, with steep risers between. Below the first of them the
 * land keeps its own lie, only gentler: 1 to 4 m above the sea (its floors lay at 0.00 m until 2026-12-27, as low as
 * the sea and so nothing to walk on, some of them hundreds of metres wide).
 */
function terrace(h) {
  const S = 16, k = h / S, i = Math.floor(k), up = smooth(0.72, 0.95, k - i);
  return (i + up) * S + (i > 0 ? 0 : (1 - up) * (1 + 0.24 * Math.max(0, h)));
}
// ── The sea, and the lands in it ───────────────────────────────
// Where it is sea comes from the planet (core/lie.js seaAt: 0 on land .. 1 out at sea). The land sinks
// under it, its level the lakes' own (0): low country goes under first, hills stand out as headlands.
export const SEA_DEPTH = 26;
const LAND_A = ['Raven', 'Silver', 'Willow', 'Amber', 'Heron', 'Thistle', 'Alder', 'Hollow', 'Linden', 'Marlow', 'Bramble', 'Fallow', 'Harrow', 'Sorrel', 'Larken', 'Hazel'], LAND_B = ['moor', 'reach', 'mark', 'vale', 'fell', 'land', 'down', 'heath', 'garth', 'march'];
/** The name of a land (one of PLANET.lands), an island's too. The game says it only where somebody asks: on the map's globe (ui/map.js), and with the far goods on the keeper's list (ui/telescope.js). */
export const landName = (L) => { const sd = WORLD.seed % 100003; return LAND_A[(L.id * 7 + sd) % 16] + LAND_B[(L.id * 3 + (sd >> 4)) % 10] + (L.area > 0.01 ? '' : ' Isle'); }; // (no two of the first eighty alike)
/** The land a spot is on or lies off: `{ id, name, continent (not an island), area (its share of the globe), lat, lon (of its middle, as the planet counts them) }`. */
export function continentAt(x, z) {
  const L = landAt(x, z); if (!L || L.name) return L;
  L.continent = L.area > 0.01; L.name = landName(L); return L;
}

let shaped = false; // (did the last rawHeight() land on a lake's own shaped ground: its bowl, shore and path?)
/**
 * The land as the seed gives it, before the ground under any shrine is levelled: held down in the
 * valleys of the lakes within reach, with the nearest lake's bowl and path cut in. (Every lake's
 * valley is a smooth factor and the bowls never overlap, so the land has no seam where "the
 * nearest lake" changes from one to another.) Where a shrine may stand is decided from this.
 */
export function rawHeight(x, z, cell = 0) {
  const list = lakesAround(x, z);
  let open = 1, lake = null, t = 99;
  for (let i = 0; i < list.length; i++) {
    const L = list[i], dx = x - L.x, dz = z - L.z;
    if (dx * dx + dz * dz > L.reach2) continue;
    const lt = L.t(x, z);
    open *= smooth(2.4, 7.5, lt);
    if (lt < t) { t = lt; lake = L; }
  }
  const base = land(x, z, open, cell);
  shaped = !!lake && t < lake.bowl + 0.1;
  if (!shaped) return base; // (beyond the bowl and the path)
  let floor = t < 1 ? -3.2 * (1 - t * t) : (t - 1) * 2.0;
  if (lake.isle && t < 1) floor = Math.max(floor, isleH(lake.isle, x, z)); // (an island rising out of it)
  const k = smooth(0.8, lake.bowl, t);
  return floor * (1 - k) + base * k - lake.path(x, z) * 0.08;
}

/**
 * Exact terrain height: the land, with the ground under each shrine made level (flat for PAD_FLAT
 * metres round its middle, easing back into the lie of the land by PAD_OUT). The ground's tiles
 * are built from it (those drawn coarser than you walk on give the metres between their points: see CREST). A shrine never stands on a lake's own ground, so that is
 * left as it is.
 */
export function height(x, z, cell = 0) {
  const h = heightBeforePaths(x, z, cell);
  return sitesReady ? pathShaped(x, z, h) : h; // (the land shaped to the paths: see "Paths")
}
/** The height, but for the paths (see height()). */
function heightBeforePaths(x, z, cell) {
  const h = heightBeforeRivers(x, z, cell);
  if (!sitesReady) return h;
  const r = riverNear(x, z);
  return r ? Math.min(h, riverBed(r)) : h;
}
/** The height, but for the rivers (see height()). */
function heightBeforeRivers(x, z, cell) {
  let h = rawHeight(x, z, cell);
  if (shaped) return h;
  if (sitesReady) h += peakRise(x, z); // (the snow peak behind a grove's heart)
  const s = shrineSiteAt(x, z, PAD_OUT);
  if (s) return h + (s.y - h) * (1 - smooth(PAD_FLAT, PAD_OUT, Math.hypot(x - s.x, z - s.z)));
  if (sitesReady) { const ht = heartAt(x, z); if (ht) return heartRise(ht, x, z, h); }
  if (sitesReady) { const v = volcanoAt(x, z); if (v) return h + coneRise(Math.hypot(x - v.x, z - v.z)); }
  const b = sitesReady ? siteAt(x, z) : null; // (a building's levelled ground)
  if (b && b.out > 0) return h + (b.y - h) * (1 - smooth(b.flat, b.out, Math.hypot(x - b.x, z - b.z)));
  return h;
}

// ── Climate ────────────────────────────────────────────────────
// Two numbers decide what kind of country a place is: how cold it is and how wet. Both come from the
// planet, whose sun, winds and mountains give them as Earth's do (core/climate.js, docs/earth-study.md), through
// core/lie.js: coldBase and rainAt. Everything that covers the land reads them (the ground's colour and
// snow, the grass, which trees grow and how thickly, the flowers), so the kinds of country change
// together as you travel, and blend where they meet:
//   cold  -> cold woods, then tundra, then ice          (also: the higher, the colder)
//   dry   -> golden heath, tall pale grass, a few airy trees, more boulders; then desert
//   wet   -> lush dark-green country, thick mixed woods, ferns and mushrooms
// and here and there a blossom grove. Round the home lake the country is always mild.
//
// The units of cold are the game's own: 0 where the warmest month has 18 degrees C, 1 thirty degrees
// colder, below 0 in warmer country; what is given is a place at its warmest, and the year brings it down from there
// (yearAt, core/year.js). Snow lies from about 0.5 (3 degrees). Trees give out at 0.267 (10 degrees), as on Earth.
const mild = (x, z) => smooth(140, 330, Math.hypot(x - HOME.x, z - HOME.z)); // (0 by the home lake, 1 beyond it)
/** How much colder it gets with each metre up: a metre here stands for fifteen of Earth's. */
export const COLD_UP = 0.00325;
// ── Moisture, and what temperature and moisture make together ──
// As in nature (and in Minecraft, which picks its biomes from temperature and humidity), the kind
// of country comes from how cold and how wet it is together: mild and wet, thick lush woods; mild
// and dry, golden heath; cold and wet, deep snow and dark pine woods (taiga); cold and dry, bare
// tundra where little snow lies, for snow needs moisture as well as cold. The ground is wetter near
// water, so a lake's shores are greener than the country about it.
/** How much wetter (in rain's units) dry ground is right by a lake, fading out over a few lake-radii (never past middling: water greens dry country, it does not make a swamp of mild). */
export const WATER_WET = 0.08;
/** How much less snowy cold, dry country is (in coldAt's units): the tundra. */
export const SNOW_DRY = 0.3;
/** How wet the ground is (0 parched .. 1 soaked): the rain, and, in dry country, more of it near a lake. */
export function moistAt(x, z) {
  const rain = rainAt(x, z);
  if (rain >= 0.5) return rain;
  return Math.min(0.5, rain + WATER_WET * (1 - smooth(1.2, 3.5, lakeAt(x, z).t(x, z))));
}
/** Cold, as far as snow goes (pass to snowOf): cold needs moisture to give snow. */
export const snowCold = (cold, moist) => cold - SNOW_DRY * (1 - smooth(0.33, 0.45, moist));

// ── Latitude ───────────────────────────────────────────────────
/** A spot's latitude, as a share of the way from the equator (0) to a pole (1). */
export const latitudeAt = (x, z) => Math.abs(latAt(x, z)) / 90;
/** The belt of a latitude: 'tropical' (to 23 degrees), 'subtropical' (35), 'temperate' (55), 'subpolar' (66) or 'polar'. */
export const beltOf = (L) => (L < 0.26 ? 'tropical' : L < 0.39 ? 'subtropical' : L < 0.61 ? 'temperate' : L < 0.74 ? 'subpolar' : 'polar');
const year = { A: 1, m: 0 };
/**
 * A spot's year (core/year.js): `A`, how much the year moves it (next to nothing in the tropics, and twice
 * as much in the middle of a cold continent as by the sea), and `m`, which half-year it keeps (0 the
 * north's .. 1 the south's, half a year apart, changing over across the equator).
 * The same object each call: copy what you keep (`yearOf`).
 */
export function yearAt(x, z) { year.A = swingAt(x, z) / WINTER_CHILL; year.m = smooth(2, -2, latAt(x, z)); return year; }
/** A thing's own year, worked out once and kept on it (`it.x`, `it.z`). */
export const yearOf = (it) => it.year || (it.year = Object.assign({}, yearAt(it.x, it.z)));
/** How much rain (mm) a month of this warmth needs for its land to be neither dry nor wet, by a twelfth (as core/planet.js wetness has it for a year). */
const thirst = (t) => 10 * Math.max(24, 2 * t + 16);
/**
 * How wet it is at a spot at a time of the year (0 parched .. 1 soaked, in rain's units: core/lie.js rainAt is the whole
 * year's). By the planet's own months: the tropics have their rains when the sun stands over them, the
 * lands round 35 degrees in winter, the middle of a continent in summer, the deserts next to none.
 */
export function rainNow(x, z, year) {
  const { P, T } = PLANET, m = (year * 12 + 11.7) % 12, i = Math.floor(m), f = m - i; let fell = 0, dried = 0, now = 0, need = 0; aimAt(x, z, false);
  for (let k = 0; k < 12; k++) { const p = read(P[k]), d = thirst(read(T[k])), w = k === i ? 1 - f : k === (i + 1) % 12 ? f : 0; fell += p; dried += d; now += p * w; need += d * w; }
  return clamp(rainAt(x, z) + 0.17 * Math.log2((now / need + 0.004) / (fell / dried + 0.004)), 0, 1);
}
/** The word for the season at a spot: one of the four, or in the tropics its rainy season or its dry one. (`p`: the seasons' phase in the north, core/year.js; `year`: the time of the year by the sun; `was`: what it was called a moment ago, so that it does not change to and fro along the line between them.) */
export const seasonName = (x, z, p, year, was = '') => (beltOf(latitudeAt(x, z)) !== 'tropical' ? phaseName(phaseHere(p, yearAt(x, z))) : rainNow(x, z, year) > (was === 'Wet season' ? 0.38 : was === 'Dry season' ? 0.46 : 0.42) ? 'Wet season' : 'Dry season');
/**
 * How cold a spot is at its warmest ("chill"): the country's cold and the height (`h`, the ground's height
 * there). Through the year it rises (core/year.js chillNow).
 */
export const coldAt = (x, z, h, base = coldBase(x, z)) => clamp(base + Math.max(0, h) * COLD_UP, -1, 1);

// ── Treeline, rock and the way a slope faces ─────────────────
// Air is colder the higher you go, so trees give out at a certain height, then grass, then bare
// rock, then snow. Here they all follow one quantity, the height a spot "feels": its height, raised
// in cold country (the treeline is lower there) and on slopes that face the shade, toward the nearer pole
// (core/lie.js shadeWay), which are colder and hold their snow longer; slopes facing the sun
// are warmer. Snow follows the same through coldAt(x, z, h + ASPECT * north).
/** Felt height (m) where trees give out, in country of cold 0 on level ground: where its warmest month has 10 degrees C, as on Earth. */
export const TREELINE = TREES_END / COLD_UP;
/** How much lower (m) the treeline lies for each unit of the country's cold: as cold goes with height. */
export const TREE_COLD = 1 / COLD_UP;
/** How much higher (m) a slope facing the shade feels, per unit of its rise (and lower for one facing the sun). */
export const ASPECT = 14;
const look = { north: 0, scree: 0 }, shade = [0, 0];
/**
 * How the land lies at a spot, measured over fixed distances (so it is the same at every scale the
 * ground is drawn), from one shared set of samples:
 *   north: how much it faces the shade (+) or the sun (-): how much it falls toward the nearer pole per
 *     metre, over 8 m (0 on low, mild ground, where it would change nothing, and near the equator);
 *   scree (0..1): loose rock fallen from a cliff, lying at its resting angle (about 33 to 37
 *     degrees) at the cliff's foot: a slope of about 22 to 40 degrees with ground steeper than
 *     about 42 between 9 and 15 m above it.
 * The result is reused: copy what you need before the next call. A caller that already has the
 * slope over about 8 m (`slope`: [rise per metre toward +x, toward +z]) may pass it.
 */
export function slopeLook(x, z, h, base = coldBase(x, z), slope = null) {
  look.north = 0; look.scree = 0;
  const wantNorth = h >= 18 || base >= 0.25, wantScree = h >= 10;
  if (!wantNorth && !wantScree) return look;
  const gx = slope ? slope[0] : (height(x + 4, z) - height(x - 4, z)) / 8, gz = slope ? slope[1] : (height(x, z + 4) - height(x, z - 4)) / 8;
  if (wantNorth) { shadeWay(x, z, shade); look.north = clamp(-gx * shade[0] - gz * shade[1], -1.2, 1.2); }
  if (wantScree) {
    const sl = Math.hypot(gx, gz);
    if (sl >= 0.4 && sl <= 0.85) {
      const ux = gx / sl, uz = gz / sl, cliff = (height(x + ux * 15, z + uz * 15) - height(x + ux * 9, z + uz * 9)) / 6; // (uphill)
      look.scree = smooth(0.4, 0.55, sl) * (1 - smooth(0.72, 0.85, sl)) * smooth(0.9, 1.2, cliff);
    }
  }
  return look;
}
/** How much the land at a spot faces the shade (+) or the sun (-): see slopeLook. */
export const northness = (x, z, h, base) => slopeLook(x, z, h, base).north;
/** How much a spot is scree (0..1): see slopeLook. */
export const screeAt = (x, z, h) => slopeLook(x, z, h).scree;
/** The height (m) a spot feels like: see above. `north` from northness(). */
export const feltHeight = (x, z, h, north, base = coldBase(x, z)) => h + TREE_COLD * base + ASPECT * north;
/** How far into the treeline band a spot is: 0 below it, 1 at the line and above (no trees). */
export const aboveTrees = (felt) => smooth(TREELINE - 16, TREELINE, felt);
/** The same from a spot's cold (coldAt, with the way its slope faces): too cold for any tree, however wet. What the globe calls tundra (core/goods.js kindOf) begins there. */
export const treeless = (cold) => aboveTrees(cold / COLD_UP);
/** How much a spot is tundra (0..1), from its cold (coldAt) and how much snow lies there the whole year (snowOf): all that asks, asks here (the ground, the grass, the plants, the finds, the map, the air). */
export const tundraOf = (cold, snow = 0) => smooth(TREES_END, ALL_TUNDRA, cold) * (1 - snow);
/** How much a height is a hill's or a mountain's (0 low land .. 1): above the treeline only the heights are bare rock, where frost and storms leave no soil. Low land just as cold keeps its soil, and is tundra. */
export const highGround = (h) => smooth(24, 70, h);
/** How much a spot is hot country (0..1), from its cold: the mean of its year from 17 to 19.5 degrees C (at 18 the study of climates parts the hot dry lands from the cool ones), and no frost: its coldest month from 6 to 12. What needs a winter does not grow there: no fir, no birch or maple, no heather. */
export function hotLand(x, z, cold) { const w = swingAt(x, z); return smooth(0.035, -0.05, cold + w / 2) * smooth(0.4, 0.2, cold + w); }
/** How much a spot is spared a hard winter (0..1), from its cold: its coldest month from 1.5 to 7.5 degrees C. Palms, cacti, acacias and baobabs die where it is colder: a desert with a frozen winter has none, as the Gobi has none. */
export const frostless = (x, z, cold) => smooth(0.55, 0.35, cold + swingAt(x, z));
/** From the rain: how parched (0..1) and how lush (0..1) a spot is. */
export const dryOf = (rain) => smooth(0.475, 0.37, rain), lushOf = (rain) => smooth(0.535, 0.65, rain);
/** How much a spot is part of a blossom grove (0..1): rare pockets, a hundred metres or so across, in mild country with rain enough (none in a desert, nor on its edge: the owner, 2026-12-04, "why is there cherry blossom in desert"). */
function groveRaw(x, z) {
  const g = smooth(0.675, 0.74, noise4(GROVES, x, z)) * mild(x, z); if (g <= 0) return 0;
  const base = coldBase(x, z); return g * smooth(0.32, 0.4, rainAt(x, z)) * smooth(-0.42, -0.3, base) * (1 - smooth(0.16, 0.28, base));
}
export function groveAt(x, z) {
  const g = groveRaw(x, z);
  // (round a grove's heart it is all grove, out past the way in: a heart is found in the grove as the noise has it, `groveRaw`, and then spreads it)
  if (g < 1 && sitesReady) { const s = heartAt(x, z, 10); if (s) return Math.max(g, 1 - smooth(s.R + 140, 240, Math.hypot(x - s.x, z - s.z))); } // (out past the seat of its view, core/shape.js heartSeat: it stopped at 150 m, and the view was taken from green grass under a blue sky)
  return g;
}
/**
 * Noise runs along its own grid, and woods drawn from it alone have straight sides, square to one another, which show from the air. So a spot is asked for a little way off, by a slow swirl (`swirlAt`: how far, in
 * metres, x and z; some 16, at most 50): it is the slope of another noise, turned a quarter round, which is the same however a face of the ball lies, and moves shapes about without making them larger or smaller.
 */
const SWIRL = [[0.0103, 147], [0.0164, 149], [0.0244, 150], [0.0345, 151]].map(([k, salt]) => field(k, salt)).reduce((a, F) => { a.n.push(F.n[0]); a.f.push(F.f[0]); a.s.push(F.s[0]); return a; }, { n: [], f: [], s: [] }), slope3 = [0, 0, 0], off = [0, 0];
export function swirlAt(x, z, out) { noise4D(SWIRL, x, z, slope3); out[0] = -4200 * slope3[2]; out[1] = 4200 * slope3[1]; return out; }
/** Where the woods are (0 open country .. 1 deep wood): broad patches. (`by`: the swirl there, for whoever has it.) */
export const woodAt = (x, z, by = swirlAt(x, z, off)) => smooth(0.4, 0.62, noise4(WOODS, x + by[0], z + by[1]));
/** How much of its woods a biome (B: biomesAt) leaves: a few trees even in the desert (acacias, baobabs) and the volcanic country (dead ones). */
export const woodsLeft = (B) => (1 - B.desert * 0.93) * (1 - B.volcanic * 0.85) * (1 - B.plains * 0.85);
/**
 * How thickly trees stand (0..1): woods in broad patches (`wood`: woodAt) with open country between; lush country wooded nearly everywhere, the
 * heath and the snowfields hardly at all, thinning out toward the treeline (`line`). world/wilds.js grows the trees by it, and the ground a long
 * way off takes a wood's colour by it (world/terrain.js).
 */
export const woodedOf = (wood, dry, lush, snow, grove, line, B, left = woodsLeft(B)) => Math.min(1, (0.06 + wood * 0.9) * (1 - dry * 0.8) * (1 - snow * 0.65) + lush * 0.45 * (1 - snow * 0.5) + grove * 0.6 + B.enchanted * 0.5) * (1 - line) * left;
/**
 * Where, in a country so wooded, the woods are. What woodedOf says was until 2026-12-26 how thickly trees were strewn, everywhere alike, and lush country was a thin wood without an end. Now it is a
 * share of the ground: a noise with features some hundred metres across lies over the land, spread evenly over 0 to 1 (`weaveAt`), and where it is less than the share there is a wood, with bays, islands and an
 * edge, and where it is more, open country. As much wood in all, but in woods (world/stands.js grows them, world/tilefill.js tells them from afar).
 */
const WEAVE = field(0.0095, 140);
/** Noise heaps up about its middle: this spreads it evenly over 0..1, so that a third of the ground lies under 0.33. */
export const evenly = (n) => { const z = (n - 0.5) / 0.132; return 0.5 + 0.5 * Math.tanh(z * (0.7979 + 0.0445 * z * z)); };
export function weaveAt(x, z, by = swirlAt(x, z, off)) { return evenly(noise4(WEAVE, x + by[0], z + by[1])); }
/** How much of the ground crowns cover, by how far inside a wood it is (`e`: the share less the weave, over 0 in a wood). `soft`: how blurred, for ground drawn too coarse for an edge. */
export const coverOf = (e, soft = 0) => smooth(-0.015 - soft, 0.05 + soft, e);
/** How far one is under a wood's trees (0 open ground .. 1): from the eaves inward, wholly some fifteen metres in. */
export const underOf = (e, soft = 0) => smooth(-soft, 0.14 + soft, e);
/** And how much the trees there shade the ground: that, and less in a copse, in country with a small `share` of wood. (So a wood's outermost trees stand in the light.) */
export const floorOf = (e, share, soft = 0) => underOf(e, soft) * (0.35 + 0.65 * smooth(0.12, 0.42, share));
/** How thickly trees stand (0..1), for the land seen from afar: a wood is thinner in its outermost metres, and in a copse. */
export const thickOf = (e, share, soft = 0) => coverOf(e, soft) * (0.5 + 0.5 * underOf(e, soft)) * (0.6 + 0.4 * smooth(0.12, 0.42, share));
/** How much of a grove's floor, moss and petals, lies at a spot: all of it under its trees and some ten metres about them, and wherever a heart is laid out; its glades are grass. (`grove`: groveAt; `e`: how far inside a wood.) */
export const petalsOf = (x, z, grove, e) => (grove <= 0 || e > -0.03 || heartAt(x, z, 130) ? grove : grove * smooth(-0.13, -0.03, e));
/** How far inside a wood a spot is, going by the rain and the great woods alone, not by height, cold or biome: for what wants open ground, or a wood's edge. */
export function intoWood(x, z) { const rain = moistAt(x, z), by = swirlAt(x, z, off); return Math.min(1, (0.06 + woodAt(x, z, by) * 0.9) * (1 - dryOf(rain) * 0.8) + lushOf(rain) * 0.45) - weaveAt(x, z, by); }
/** How much snow lies at a spot with this much cold (before the ragged edge the ground's shader gives it). */
export const snowOf = (cold) => smooth(0.46, 0.62, cold);

// ── The ground as drawn ────────────────────────────────────────
// The ground is drawn in tiles; where a fine tile is loaded, heights are read from its own
// vertices (with the same triangle split), so feet and paws sit exactly on the surface you see and
// a lookup costs a few multiplies instead of several noise evaluations. Anywhere else the exact
// formula answers, so every question about the land works whether or not that land is on screen.
let sampler = null;
/** The ground hands over its lookup: (x, z) -> height, or NaN where no fine tile is loaded. */
export function setGroundSampler(fn) { sampler = fn; }
/** Height of the ground at a spot. */
export function heightAt(x, z) {
  if (sampler) { const h = sampler(x, z); if (h === h) return h; }
  return height(x, z);
}
/** How steep the ground is at a spot (rise over run: 1 is a 45 degree slope). */
export function slopeAt(x, z) {
  const e = 0.6;
  return Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
}

export let lakePoint = HOME.point;

// ── Places beside a lake ───────────────────────────────────────
export let DOCK_A = Math.PI / 2 + 0.55, CHAIR_A = Math.PI / 2 - 0.95; // (where round the lake the jetty and the lawn chairs are)
export const DOCK_BACK = 1.6, DOCK_LEN = 9, DOCK_HALF = 1.05;
/**
 * Where things stand round a lake: the starting spot on the path, the jetty (where it leaves the
 * shore, which way it runs, how high its deck is), the two lawn chairs, the campfire and the bench.
 * The whole arrangement is turned round the lake by the lake's own `turn` (0 at home), so no two
 * lakes are laid out facing the same way.
 */
export function landmarksOf(lake) {
  const kit = kitOf(lake), turn = lake.turn || 0, dockA = Math.PI / 2 + 0.55 + turn, chairA = Math.PI / 2 - 0.95 + turn;
  const start = kit.dock ? lake.point(dockA, 1.03) : { x: PARK.x, z: PARK.z };
  const away = () => ({ x: PARK.x, z: PARK.z });
  return {
    dockA, chairA, kit,
    spawn: lake.point(Math.PI / 2 + turn, PATH_T + 0.04),
    dockStart: start,
    dockDir: { x: -Math.cos(dockA), z: -Math.sin(dockA) },
    dockY: kit.dock ? (lake.dockY || (lake.dockY = Math.max(0.5, height(start.x, start.z) + 0.1))) : 0.5,
    chairs: kit.bench ? [lake.point(chairA, 1.17), lake.point(chairA + 0.05, 1.17)] : [away(), away()],
    fire: kit.fire ? lake.point(Math.PI / 2 + 0.34 + turn, 1.68) : away(),
    bench: kit.bench ? lake.point(Math.PI / 2 - 0.5 + turn, 1.5) : away(),
  };
}
/**
 * Where the spots of things a lake does not have are put: far beyond anywhere you will walk. A
 * lake with no jetty has its "jetty spot" out there, so nothing can stand on a jetty that isn't
 * to be seen, sit on its chair or board its boat.
 */
export const PARK = { x: 4.0e6, z: 4.0e6 };
/** Would a jetty at this lake, with the arrangement turned this way, stand in deep water with room for the boat's tour? */
function jettyFits(lake, turn) {
  const a = Math.PI / 2 + 0.55 + turn, s0 = lake.point(a, 1.03), dx = -Math.cos(a), dz = -Math.sin(a);
  if (height(s0.x, s0.z) < 0.25) return false;                                                       // it leaves dry land
  for (const s of [3.5, 6, DOCK_LEN]) if (height(s0.x + dx * s, s0.z + dz * s) > -0.35) return false; // and runs out over water
  const mx = s0.x + dx * (DOCK_LEN + 0.85), mz = s0.z + dz * (DOCK_LEN + 0.85), tm = lake.t(mx, mz);
  if (tm > 0.82 || tm < 0.25) return false;                                                           // the mooring is well inside the lake, not across it
  for (let i = 1; i < 28; i++) { const p = lake.point(a + (i / 28) * TAU, tm); if (height(p.x, p.z) > -0.5) return false; } // and the tour floats all the way round
  return true;
}
/**
 * What is built beside a lake: `{ dock, fire, bench }`. Nothing at a lake that isn't settled; at
 * a settled one, most of them: a jetty if the shore allows (not on
 * a frozen lake), a campfire with its logs, a bench with the lawn chairs and the path lamps. Also
 * settles the lake's `turn`: which way the whole arrangement faces. Worked out when first asked
 * for (it needs the shape of the land), then kept on the lake.
 */
export function kitOf(lake) {
  if (lake.kit) return lake.kit;
  if (lake === HOME) {
    // the home lake has everything; its arrangement faces the first of sixteen ways that gives the jetty deep water
    const first = hash(WORLD.seed * 13 + 5, 77) * TAU + lake.ang;
    lake.turn = first;
    let fits = false;
    for (let k = 0; k < 16 && !fits; k++) { const t = first + (k / 16) * TAU; if (jettyFits(lake, t)) { lake.turn = t; fits = true; } }
    // (none of those: try the ways between them; in the 42 worlds checked this was never needed)
    for (let k = 0; k < 64 && !fits; k++) { const t = first + ((k + 0.5) / 64) * TAU; if (jettyFits(lake, t)) { lake.turn = t; fits = true; } }
    return (lake.kit = { dock: true, fire: true, bench: true });
  }
  if (!lake.settled) return (lake.kit = { dock: false, fire: false, bench: false });
  const R = mulberry32((Math.floor(lake.own * 4294967296) ^ 0x3C6EF372) | 0);
  const first = R() * TAU + lake.ang, wantDock = R() < 0.85, wantFire = R() < 0.8, wantBench = R() < 0.72;
  let dock = false;
  lake.turn = first;
  if (wantDock && !lake.frozen) for (let k = 0; k < 10 && !dock; k++) { const t = first + (k / 10) * TAU; if (jettyFits(lake, t)) { lake.turn = t; dock = true; } }
  return (lake.kit = { dock, fire: wantFire || (!dock && !wantBench), bench: wantBench });
}
/** The landmark spots of a lake, wherever the landmarks themselves are just now (worked out once, kept on the lake). */
const marksOf = (lake) => lake.marks || (lake.marks = landmarksOf(lake));
/** Where you wake at first, by the home lake. (SPAWN goes with the landmarks to whatever settled lake you are at: a rule of the land that asked it had other trees standing there after a visit.) */
export const wakingPlace = () => marksOf(HOME).spawn;
/** Is a spot within `r` metres of it? (Nothing to find and no ore lies there.) */
export const nearWaking = (x, z, r = 45) => { const p = wakingPlace(); return (x - p.x) ** 2 + (z - p.z) ** 2 < r * r; };
/**
 * Is a spot kept clear for something built? Trees, boulders and small plants keep off the path
 * round a settled lake and out of the way of its jetty, fire, bench, chairs and lamps, and off
 * the shrine's ground. The rule is the lake's own (its spots, not where the single set of
 * landmarks happens to be), so a square of land always grows the same things.
 */
export function clearingAt(x, z, strand = true) {
  if (shrineSiteAt(x, z, SHRINE_R + 7)) return true;
  if (sitesReady && siteAt(x, z, -1)) return true; // (and a building's ground)
  if (sitesReady) { const ht = heartAt(x, z); if (ht) { const L = heartLayout(ht); if ((x - L.big.x) ** 2 + (z - L.big.z) ** 2 < 90 || (x - L.small.x) ** 2 + (z - L.small.z) ** 2 < 64 || L.more.some((q, i) => L.show[i + 2] && (x - q.x) ** 2 + (z - q.z) ** 2 < 50)) return true; } } // (and a heart's pagodas)
  if (sitesReady && trailAt(x, z) > 0.25) return true; // (and the trails)
  if (sitesReady && tarnDepth(x, z) > 0) return true; // (and the upland lakes' water: step 9)
  if (sitesReady) { const r = riverNear(x, z); if (r && r.d < r.w / 2 + 2.5) return true; } // (and the rivers and their banks)
  if (seaAt(x, z) > 0) { const h = height(x, z); if (h < 1 || (strand && beachAt(x, z, h) > 0.4)) return true; } // (and the sea, and its sand but for the palms: `strand` false)
  const L = lakeAt(x, z);
  if (!L.settled) return false;
  const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz), r = L.r(Math.atan2(dz, dx));
  if (d > r * 2.1) return false;
  if (L.path(x, z) > 0.02 || Math.abs(d - r * (PATH_T + 0.085)) < 1.6) return true; // the path, and the lamps along it
  const m = marksOf(L), near = (p, reach) => (x - p.x) ** 2 + (z - p.z) ** 2 < reach * reach;
  return near(m.spawn, 8) || near(m.fire, 5.5) || near(m.bench, 4) || near(m.chairs[0], 3.5) || near(m.chairs[1], 3.5) || near(m.dockStart, 5.5);
}
// ── Shrines ────────────────────────────────────────────────────
// Where a shrine may stand is fixed by the land, so by the seed: one site a little way back from
// the home lake, and others out in the world, in blossom groves. The land is ruled into cells of
// SHRINE_CELL metres and a cell has a site if a grove with level, low, snowless ground lies in
// its middle half, clear of every lake. The ground under a site is levelled (see height()), and
// trees, boulders and small plants keep off it (clearingAt). There is one shrine; it stands at
// the site nearest you (world/shrine.js moves it while it is out of sight).
/**
 * How sites are chosen, in metres: the cells' side; how far out the levelled ground is flat and
 * where it has eased back into the land; the ring the shrine and its path lie within; how many
 * spots a cell tries; how much of a grove a spot must be; how far the ground may rise or fall
 * round it; and how far a site keeps from the home lake's own.
 */
const SHRINE_CELL = 630, PAD_FLAT = 25, PAD_OUT = 46, SHRINE_R = 17, SHRINE_TRIES = 14, SHRINE_GROVE = 0.6, SHRINE_RELIEF = 5, SHRINE_APART = 320;
const shrineCells = cellCache(SHRINE_CELL, 20000, 400);
const SHRINE_NAMES = ['Petalfall', 'Mistbloom', 'Quietbough', 'Rosecloud', 'Lanternhill', 'Softrain', 'Paleblossom', 'Windchime', 'Moonpetal', 'Hollowcherry', 'Dawnbloom', 'Silkpetal', 'Stillbranch', 'Cloudcherry', 'Duskpetal', 'Fernbloom'];
let homeShrine = null, lastShrine = null, lastSX = NaN, lastSZ = NaN, dome = null;
onRefold(() => { lastSX = NaN; });
/** How much the land rises or falls round a spot (the worst of twelve looks, 18, 26 and 34 m out by turns). */
function reliefAt(x, z, h) {
  let worst = 0;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, d = 18 + 8 * (k % 3); worst = Math.max(worst, Math.abs(rawHeight(x + Math.cos(a) * d, z + Math.sin(a) * d) - h)); }
  return worst;
}
/** Would levelled ground round this spot keep off every lake's own shaped ground (its bowl, shore and path)? */
function clearOfLakes(x, z) {
  const lakes = lakesNear(x, z, 220);
  for (const L of lakes) {
    if (L.t(x, z) < L.bowl + 0.2) return false;
    for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; if (L.t(x + Math.cos(a) * (PAD_OUT + 2), z + Math.sin(a) * (PAD_OUT + 2)) < L.bowl + 0.2) return false; }
  }
  return true;
}
/**
 * The site by the home lake: the most level place back from it, looking toward the water. Near
 * the lake where the country is gentle; where the home lake lies among steep hills, as far off
 * as it takes to find level ground (a few hundred metres at most). `{ id, x, z, y, fx, fz, r }`: its name, its middle, the height its ground is levelled
 * to, the way it faces, and the radius of the ring it lies within.
 */
export function homeShrineSite() {
  if (homeShrine) return homeShrine;
  const L = HOME;
  let best = null;
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * TAU + L.ang;
    for (let r = L.rmax * 2.4; r <= L.rmax * 12; r += 7) {
      const x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r, h = rawHeight(x, z);
      if (h < 0.8 || h > 70 || snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))) > 0.15 || !clearOfLakes(x, z)) continue;
      const score = reliefAt(x, z, h) + (r / L.rmax) * 0.45; // (level first; of two as level, the nearer)
      if (!best || score < best.score) best = { x, z, score };
    }
  }
  if (!best) best = { x: L.x - Math.cos(L.ang) * L.rmax * 3.4, z: L.z - Math.sin(L.ang) * L.rmax * 3.4 };
  const d = Math.hypot(L.x - best.x, L.z - best.z);
  return (homeShrine = { id: 'home', key: 'home@' + L.key, name: HOME.name + ' Shrine', x: best.x, z: best.z, y: rawHeight(best.x, best.z), fx: (L.x - best.x) / d, fz: (L.z - best.z) / d, r: SHRINE_R });
}
/** The shrine site of one cell of the land, or null: most have none. Worked out once, then kept. */
function shrineOfCell(cx, cz) {
  const known = shrineCells.get(cx, cz); if (known !== undefined) return known;
  const c = cellOf(cx, cz, SHRINE_CELL), R = mulberry32((Math.floor(hash(c.a * 5 + 17, c.b * 11 - 3) * 4294967296) ^ Math.imul(WORLD.seed, 0x85EBCA6B) ^ 0x51A7E) | 0), home = homeShrineSite();
  let best = null;
  for (let k = 0; k < SHRINE_TRIES; k++) {
    // (in the cell's middle half, so two sites are never close and levelled ground never crosses into the next cell)
    const u = 0.25 + R() * 0.5, { x, z } = c.at(u, 0.25 + R() * 0.5);
    if (groveRaw(x, z) < SHRINE_GROVE) continue;
    const h = rawHeight(x, z);
    if (h < 1 || h > 48 || snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))) > 0.15 || Math.hypot(x - home.x, z - home.z) < SHRINE_APART || !clearOfLakes(x, z)) continue;
    const relief = reliefAt(x, z, h);
    if (relief < SHRINE_RELIEF && (!best || relief < best.relief)) best = { x, z, h, relief };
  }
  let site = null;
  if (best) {
    // it looks down the gentlest way out: its path climbs to it from the lowest ground about
    let low = Infinity, fx = 0, fz = 1;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU + c.ang, y = rawHeight(best.x + Math.cos(a) * 34, best.z + Math.sin(a) * 34); if (y < low) { low = y; fx = Math.cos(a); fz = Math.sin(a); } }
    site = { id: c.id, key: cx + ':' + cz, name: SHRINE_NAMES[Math.floor(hash(c.a * 3 - 41, c.b * 7 + 19) * SHRINE_NAMES.length) % SHRINE_NAMES.length] + ' Shrine', x: best.x, z: best.z, y: best.h, fx, fz, r: SHRINE_R };
  }
  return noted('shrine', cx, cz, 0, shrineCells.set(cx, cz, site));
}
/** The shrine site whose middle is within `reach` metres of a spot (at most PAD_OUT), or null. */
export function shrineSiteAt(x, z, reach = PAD_OUT) {
  const h = homeShrineSite();
  if ((x - h.x) ** 2 + (z - h.z) ** 2 < reach * reach) return h;
  const cx = Math.floor(x / SHRINE_CELL), cz = Math.floor(z / SHRINE_CELL);
  if (cx !== lastSX || cz !== lastSZ) { lastSX = cx; lastSZ = cz; lastShrine = shrineOfCell(cx, cz); }
  const s = lastShrine;
  return s && (x - s.x) ** 2 + (z - s.z) ** 2 < reach * reach ? s : null;
}
/** Every shrine site within `r` metres of a spot, nearest first. */
export function shrineSitesNear(x, z, r) {
  const out = [], h = homeShrineSite(), near = (s) => Math.hypot(s.x - x, s.z - z);
  if (near(h) < r) out.push(h);
  for (let cz = Math.floor((z - r) / SHRINE_CELL); cz <= Math.floor((z + r) / SHRINE_CELL); cz++) for (let cx = Math.floor((x - r) / SHRINE_CELL); cx <= Math.floor((x + r) / SHRINE_CELL); cx++) { const s = shrineOfCell(cx, cz); if (s && near(s) < r) out.push(s); }
  return out.sort((a, b) => near(a) - near(b));
}
// ── Biomes ─────────────────────────────────────────────────────
// (core/biome.js explains them; their weights live here so the land's height can use them for the
// buildings' levelled ground without the two modules needing each other.)
const awayFromHome = (x, z) => smooth(450, 900, Math.hypot(x - HOME.x, z - HOME.z));
/** Wonders, rare pockets a few hundred metres across: `a` (0..1) of the enchanted kind, by the seed's noise; `b` the ember country round the planet's volcanoes (core/planet.js). */
export function wonderAt(x, z) {
  const w = smooth(0.66, 0.74, noise4(WONDERS, x, z)) * awayFromHome(x, z);
  return { a: w > 0 ? w * smooth(0.45, 0.55, noise4(KINDS, x, z)) : 0, b: emberAt(x, z) };
}
/** The plains (0..1): broad, low country with too little rain for woods and too much for desert, as Earth's steppes and prairies are; the land there lies flatter (land()). */
export function plainsAt(x, z, base = coldBase(x, z), rain = rainAt(x, z)) {
  const dry = smooth(0.27, 0.33, rain) * (1 - smooth(0.5, 0.56, rain)) * (1 - smooth(0.15, 0.3, base)); if (dry <= 0) return 0;
  return dry * smooth(0.44, 0.54, noise4(PLAINS, x, z)) * awayFromHome(x, z) * (1 - smooth(0.06, 0.18, rangeAt(x, z)));
}
/** A beach (0..1): low ground by the sea. */
export function beachAt(x, z, h) {
  const sea = seaAt(x, z);
  return sea > 0 ? smooth(0.005, 0.04, sea) * smooth(3.4, 1.6, h) : 0;
}
/** The biomes' weights at a spot (0..1 each): desert, swamp, enchanted, volcanic. `base` and `rain` may be passed when known. */
export function biomesAt(x, z, h, base = coldBase(x, z), rain = rainAt(x, z)) {
  const away = awayFromHome(x, z), wonder = wonderAt(x, z), range = rangeAt(x, z);
  return {
    // (hot ones and cold ones alike, as the Gobi is: less than half the rain that would keep grass)
    desert: smooth(0.31, 0.21, rain) * (1 - smooth(0.05, 0.25, base)) * away,
    swamp: smooth(0.6, 0.68, rain) * (1 - smooth(8, 22, h)) * (1 - range) * (1 - smooth(0.1, 0.25, base)) * away,
    enchanted: wonder.a * smooth(0.5, 0.58, rain) * (1 - smooth(0.12, 0.26, base)),
    volcanic: wonder.b * smooth(0.06, 0.25, range),
    // open grassland with lone trees: flat, neither wet nor parched, in broad stretches
    plains: plainsAt(x, z, base, rain),
    // sand where the land meets the sea
    beach: beachAt(x, z, h),
  };
}
/** The strongest biome at a spot and its weight, or null in ordinary country. */
export function biomeAt(x, z, h, min = 0.5) {
  const w = biomesAt(x, z, h);
  let best = null, bw = min;
  for (const k in w) if (w[k] > bw) { bw = w[k]; best = k; }
  return best ? { id: best, w: bw } : null;
}

// ── Buildings' sites ───────────────────────────────────────────
// Where the biomes' buildings stand (world/landmarks.js builds and sets them down): fixed by the
// land, so by the seed, each kind by its own rule, one or none to a cell of its own size, in the
// cell's middle half (so two are never close), on ground levelled for it (see height()), clear
// of every lake, of the shrines and of the start. `flat`/`out`: the levelled ground's radii. Of a cell's tries that
// pass, the flattest is taken (`score`, if a kind has one, weighs other things in).
/** The side (m) of the cell a waystone has to itself (the map looks them up cell by cell). */
export const WAYSTONE_CELL = 1440;
/** Country with a warmest month of about 12 to 27 degrees C. */
const mildLand = (x, z) => { const b = coldBase(x, z); return b > -0.3 && b < 0.2; };
const SITE_KINDS = {
  // a pagoda in a blossom grove
  pagoda: { cell: 720, flat: 10, out: 18, salt: 0x9A60D, tries: 10, chance: 0.6, rule: (x, z, h) => groveRaw(x, z) > 0.6 && h > 1 && h < 45 },
  // a castle on a hilltop in mild, open country
  castle: { cell: 1440, flat: 20, out: 34, relief: 10, salt: 0x2C451E, tries: 16, chance: 0.6, rule: (x, z, h) => mildLand(x, z) && rangeAt(x, z) < 0.15 && h > 8 && h < 60 && hilltop(x, z, h) > 5 },
  // ruins: in the plains, and sandstone ones in the desert; in the plains on a rise where there is one (docs/ruins.md
  // step 7: of its tries, the one with the least relief, less 0.6 for each metre it stands above the ground about it (plus
  // 0.6 for each it stands below), up to 8 either way: so on a rise rather than in a hollow)
  ruin: { cell: 840, flat: 7, out: 12, salt: 0x5017, tries: 10, chance: 0.35, rule: (x, z, h) => h > 1 && h < 50 && (biomesAt(x, z, h).desert > 0.5 || (rangeAt(x, z) < 0.2 && mildLand(x, z))),
    score: (x, z, h, relief) => (biomesAt(x, z, h).desert > 0.5 ? relief : relief - 0.6 * Math.max(-8, Math.min(8, hilltop(x, z, h)))),
    // (and a plains ruin looks at 10 more spots for a rise, 2026-12-06: only where the first 10 found it a site, so no
    // site is added or lost, nor any in the desert moved)
    more: (best) => (biomesAt(best.x, best.z, best.h).desert > 0.5 ? 0 : 10) },
  // a hut on stilts in the swamp (no levelled ground: it stands over the water)
  hut: { cell: 420, flat: 0, out: 0, salt: 0x4D7, tries: 12, rule: (x, z, h) => h < 4 && biomesAt(x, z, h).swamp > 0.5 },
  // a windmill on an open, windy rise
  windmill: { cell: 1008, flat: 6, out: 12, salt: 0x3111, tries: 12, chance: 0.7, rule: (x, z, h) => h > 14 && h < 140 && rangeAt(x, z) < 0.5 && mildLand(x, z) && (hilltop(x, z, h) > 3 || cliffsAt(x, z) > 0.5) },
  // places to find: a ring of standing stones on a hilltop; a cairn on a summit; a hot spring in the tundra and the ice
  circle: { cell: 1260, flat: 9, out: 15, salt: 0x51C1E, tries: 14, chance: 0.75, rule: (x, z, h) => h > 10 && h < 90 && hilltop(x, z, h) > 7 },
  cairn: { cell: 1120, flat: 3, out: 6, relief: 60, salt: 0xCA12, tries: 20, chance: 0.4, rule: (x, z, h) => h > 90 && hilltop(x, z, h) > 22 },
  spring: { cell: 1008, flat: 4, out: 8, salt: 0x5B21, tries: 14, chance: 0.4, rule: (x, z, h) => h > 2 && h < 90 && coldAt(x, z, h) > 0.24 },
  // a lookout tower on an overlook (docs/beauty-and-discovery.md step 6, WORLD_GEN 6): on a hill standing well above the
  // land round it, outside the high mountains; of its tries the one with the widest view (higher over its surroundings),
  // less the ground's relief
  tower: { cell: 1260, flat: 4, out: 8, relief: 14, salt: 0x70E3, tries: 22, chance: 0.7, rule: (x, z, h) => h > 12 && h < 170 && rangeAt(x, z) < 0.55 && hilltop(x, z, h) > 4,
    score: (x, z, h, relief) => relief - 0.4 * Math.min(20, hilltop(x, z, h)) },
  // the hearts of the desert and the volcanic country (docs/beauty-and-discovery.md step 8): a domed palace over an oasis
  // on level sand deep in the desert; a stone bridge over a river of fire in the ember country round a volcano
  palace: { cell: 2520, flat: 24, out: 40, relief: 8, salt: 0x9A1ACE, tries: 16, chance: 0.85, rule: (x, z, h) => h > 3 && h < 90 && coldBase(x, z) < 0 && biomesAt(x, z, h).desert > 0.65 && groveAt(x, z) < 0.15 },
  lavabridge: { cell: 1120, flat: 18, out: 30, relief: 22, salt: 0x1A7AB, tries: 30, chance: 0.6, rule: (x, z, h) => h > 3 && h < 420 && wonderAt(x, z).b > 0.25 && volcanoNear(x, z, 520) }, // (in the ember country round a volcano, below its cone)
  // an ice castle on a snowy height
  icecastle: { cell: 1680, flat: 20, out: 34, relief: 20, salt: 0x1CE, tries: 24, chance: 0.8, rule: (x, z, h) => h > 6 && h < 170 && coldAt(x, z, h) > 0.42 && hilltop(x, z, h) > 2 },
  // a crystal grotto: a basin sunk into the ground and ringed with great glowing crystals (in a wonder)
  grotto: { cell: 1260, flat: 11, out: 24, sink: 6, salt: 0x6207, tries: 12, rule: (x, z, h) => h > 3 && h < 80 && wonderAt(x, z).a > 0.35 },
  // the heart of a blossom grove (see "The heart of a grove" below): a terrace raised over the grove, a cliff on its
  // downhill side with a waterfall off it, pagodas on top (no levelled ground: its terrace, see height())
  heart: { cell: 1120, flat: 0, out: 0, mesa: true, salt: 0x4EA27, tries: 16, chance: 0.8, rule: (x, z, h) => heartFits(x, z, h) },
  // a volcano: a great cone with a crater, raised in the ember country in the mountains (no levelled ground: its cone, see height())
  volcano: { cell: 2016, flat: 0, out: 0, cone: 430, salt: 0xB01C, tries: 10, rule: (x, z, h) => wonderAt(x, z).b > 0.55 && rangeAt(x, z) > 0.2 },
  // by the sea: a hut on stilts on the beach, and ships riding at anchor offshore (on the water, no levelled ground)
  beachhut: { cell: 720, flat: 5, out: 9, salt: 0xBEAC4, tries: 14, chance: 0.6, rule: (x, z, h) => h > 1.2 && h < 4.5 && seaAt(x, z) > 0.03 && coldAt(x, z, h) < 0.2 },
  ship: { cell: 1440, flat: 0, out: 0, ship: true, salt: 0x5419, tries: 12, chance: 0.7, rule: (x, z, h) => h < -6 && seaAt(x, z) > 0.5 },
  // the old observatory of the story: one in every world, near home (domeSite). Its ground is eased over a wide ring: rivers, which keep off it, ran in a gorge 26 m from the door
  observatory: { cell: 1440, flat: 12, out: 34, one: () => domeSite() },
  // a waystone (features/waypoints.js): a standing stone, one to a cell in every kind of country, on fairly level dry ground clear of water, rivers and the other buildings (no levelled ground: it changes nothing of the land)
  waystone: { cell: WAYSTONE_CELL, flat: 0, out: 0, salt: 0x3A75, tries: 48, rule: (x, z, h) => h > 1.5 && h < 220 && seaAt(x, z) < 0.02 && reliefAt(x, z, h) < 5 && !otherSiteNear(x, z, 70) && !riverHere(x, z) },
};
for (const k in SITE_KINDS) SITE_KINDS[k].cells = cellCache(SITE_KINDS[k].cell, 20000, 1400); // (as far as what stands on one cell may hang on what stands about it: a peak reaches 1300 m from its heart)
/** The volcano's cone: how much it raises the land (m) at a distance `r` from its middle; a crater at the top. */
export const VOLCANO = { height: 160, radius: 430, crater: 58, deep: 46 };
const coneRise = (r) => (r >= VOLCANO.radius ? 0 : VOLCANO.height * (1 - r / VOLCANO.radius) ** 1.6 - (r < VOLCANO.crater ? VOLCANO.deep * (1 - (r / VOLCANO.crater) ** 2) : 0));
// ── The heart of a grove ───────────────────────────────────────
// (docs/endless-world.md, "The cherry blossom valley".) A blossom grove's heart is a terrace: the land
// within a rim (about 50 m out, wavering) is raised to one level, `T`. On the side facing downhill the
// rim is a cliff (the level falls away over 4.5 m); round the back it eases down over 75 m, the way up.
// A stream runs across the top to the cliff, pours off it into a pool at its foot (a river laid by
// hand: heartRiver), and pagodas stand on the top (world/landmarks.js). Like the volcano's cone it is
// added to the land after the sites are chosen from the land beneath (`rawHeight`), and everything
// else keeps off it. `th`: the way the cliff faces; `R`: the rim; `T`: the top's level.
export const HEART = { reach: 235, rise: 24 }; // (reach: as far as its land is shaped, out past the seat of its view; 150 before the shelf was carried out to the seat)
/** Is this a place for a heart: deep in a grove, mild, dry, gently rolling, clear of every lake and the sea out to its foot? */
function heartFits(x, z, h) {
  if (groveRaw(x, z) < 0.7 || h < 4 || h > 70 || rangeAt(x, z) > 0.3 || seaAt(x, z) > 0 || snowOf(coldAt(x, z, h)) > 0.25) return false;
  if (lakesNear(x, z, 220).length) return false;
  for (let k = 0; k < 16; k++) {
    const a = (k / 8) * TAU, d = k < 8 ? 60 : 135, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (seaAt(px, pz) > 0 || Math.abs(rawHeight(px, pz) - h) > (k < 8 ? 14 : 26)) return false;
  }
  return true;
}
/** A heart's shape, from the land beneath it: which way its cliff faces (downhill; on level ground its own way, turned by `ang` as its cell is), its rim, its top's level. */
function heartShape(s, ang) {
  const gx = rawHeight(s.x + 50, s.z) - rawHeight(s.x - 50, s.z), gz = rawHeight(s.x, s.z + 50) - rawHeight(s.x, s.z - 50);
  // (its kind of shape, the owner (2026-11-29, "still all look same"): a round drum; a bay, its cliff curving round the pool like a horseshoe; or a long wall, broad
  // across and shallow, its falls spread along it)
  const q = (k) => hash(s.variant, k), kq = q(131), kind = kq < 0.34 ? 'drum' : kq < 0.67 ? 'bay' : 'wall';
  const th = Math.hypot(gx, gz) > 0.5 ? Math.atan2(-gz, -gx) : (s.variant / 1000) * TAU + ang, R = kind === 'wall' ? 70 + 16 * q(71) : kind === 'bay' ? 52 + 12 * q(71) : 44 + 14 * q(71);
  let top = rawHeight(s.x, s.z) + 9;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; top = Math.max(top, rawHeight(s.x + Math.cos(a) * R * 0.7, s.z + Math.sin(a) * R * 0.7) + 2); }
  // (each heart its own, after the owner (2026-11-29): "let every heart different with same feeling". Every heart has the same things: a cliff with falls into a pool,
  // a stream stepping down past a bridge, the old cherry at the seat of the view, pagodas, lanterns, the pink grove. How many falls, how high the cliff, whether a crag
  // stands by the stream, how many pagodas, how the stream winds and steps, and which old cherry, are its own, by its own numbers.)
  const fk = q(103);
  const fw = q(137), ch = { rise: 18 + 18 * q(101), fallW: fw < 0.35 ? 3.4 : fw < 0.7 ? 7 : 12, // (its great fall: a ribbon, a broad one, or a curtain)
    falls: fk < 0.3 ? 3 : fk < 0.72 ? 5 : 7, gap: 6.5 + 2.5 * q(105), crag: q(107) < 0.72, cragH: 12 + 9 * q(109), cragOut: 58 + 8 * q(111), cragAcross: 33 + 4 * q(113),
    extra: [q(115) < 0.75, q(117) < 0.6, q(119) < 0.6], wind: 2.5 + 2.5 * q(121), phase: q(123) * TAU, steps: 1 + Math.floor(q(125) * 2.99),
    kind, bay: kind === 'bay' ? 0.32 + 0.1 * q(133) : 0, wall: kind === 'wall' ? 0.26 + 0.06 * q(135) : 0, palette: s.variant % 4 }; // (palette: the colour of its blossom, world/vegetation.js BLOSSOM_PALETTES; the same number picks its pagodas and old cherry)
  const T = Math.max(top, rawHeight(s.x + Math.cos(th) * (R + 10), s.z + Math.sin(th) * (R + 10)) + ch.rise);
  // (the level of the shelf before the cliff: the meadow the pool lies in and the way in crosses)
  const F = Math.max(1.5, rawHeight(s.x + Math.cos(th) * (R + 30), s.z + Math.sin(th) * (R + 30)));
  return { th, R, ch, T: Math.max(T, F + ch.rise), F, p1: hash(s.variant, 73) * TAU, p2: hash(s.variant, 79) * TAU, side: hash(s.variant, 83) < 0.5 ? -1 : 1 };
}
/** How far a heart's rim is from its middle at angle `phi` from its front: wobbling; drawn in round the pool into a bay (`ch.bay`); or pulled out at the sides into a long wall (`ch.wall`). */
const rimOf = (s, phi) => {
  let d = phi - 0.5 * s.side; d = Math.atan2(Math.sin(d), Math.cos(d));
  return s.R * (1 + 0.13 * Math.sin(3 * phi + s.p1) + 0.07 * Math.sin(5 * phi + s.p2) - s.ch.bay * Math.exp(-d * d / 0.18) - s.ch.wall * Math.cos(2 * d));
};
/** The land at a spot within a heart's reach, raised toward its top's level (never lowered). */
/** Where a heart's crag stands, if it has one (`ch.crag`): on the shelf, 58 to 66 m out from the rim along the stream's line and 33 to 37 m across it (room for the far bank's path between it and the stream: at 27 the path ran into its foot in seeds 7 and 42), on the side away from the front door. */
function cragOf(s) {
  if (s.crag !== undefined) return s.crag;
  if (!s.ch.crag) return (s.crag = null);
  const a = s.th + s.side * 0.5, ux = Math.cos(a), uz = Math.sin(a), r = Math.max(rimOf(s, s.side * 0.5), s.R) + s.ch.cragOut; // (from the heart's full size: a bay or a long wall draws the rim in there, and the crag stood on the way in)
  //  // (at least 58 m out, clear of the heart's own way from the bridge round to the slope behind, which is kept 40 m from the rim there: at 42 m the way ran through it)
  return (s.crag = { x: s.x + ux * r - s.side * uz * s.ch.cragAcross, z: s.z + uz * r + s.side * ux * s.ch.cragAcross }); // (at least 27 m across: at 21 the stream's own banks cut a ramp into its side)
}
function heartRise(s, x, z, h) {
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
  let phi = Math.atan2(dz, dx) - s.th; phi = Math.atan2(Math.sin(phi), Math.cos(phi));
  // (before the cliff, toward the stream's side, a level shelf: the land eased to one height, so the pool, the stream and the way in lie on a meadow whatever was there)
  const shelf = (1 - smooth(s.R + 132, s.R + 176, d)) * (1 - smooth(0.55, 0.95, Math.abs(phi - s.side * 0.3))); // (out past the stream's end and the seat of the view: it stopped 58 m from the rim, and in seed 42 the stream ran off it down a hillside in one long chute)
  if (shelf > 0) h += shelf * (s.F - h);
  // (a crag standing out of the shelf across the stream from the way in, a lesser pagoda on it: the second, nearer cliff of the owner's picture)
  { const c = cragOf(s), ex = c ? x - c.x : 99, ez = c ? z - c.z : 99, e = Math.hypot(ex, ez); if (e < 19) { const w = e * (1 + 0.16 * Math.sin(3 * (Math.atan2(ez, ex) - s.th) + s.p1)), k = 1 - smooth(10.5, 14, w); if (k > 0) return h + k * s.ch.cragH * (0.9 + 0.1 * smooth(10.5, 0, w)); } }
  if (h >= s.T) return h;
  const Rr = rimOf(s, phi), f = smooth(1.9, 1.15, Math.abs(phi)), k = 1 - smooth(Rr, Rr + 75 - 70.5 * f, d); // (a cliff in front, a long slope behind)
  return k > 0 ? h + k * (s.T - h) : h;
}
/**
 * How a heart is laid out, so that the way in gives the view (docs: "Step 4: the way in"). All by
 * angle round from the cliff's front (`phi`, toward the stream's side) and distance from the middle:
 *   big, small  the pagodas, at the lip either side of the fall, so they show from below
 *   view        the front door: where a trail from in front ends, below the pool, looking up at the fall
 *   back        the back door: where a trail from behind ends, at the foot of the slope
 *   way         the path between: from the view, over the stream (a bridge), round the side, up the slope
 *               behind to the middle of the top; and from the back door up to the same
 */
export function heartLayout(s) {
  if (s.lay) return s.lay;
  const sd = s.side, at = (r, phi) => ({ x: s.x + Math.cos(s.th + phi * sd) * r, z: s.z + Math.sin(s.th + phi * sd) * r }), rim = (phi) => rimOf(s, phi * sd);
  const fall = at(rim(0.5), 0.5), view = at(s.R + 52, 0.12), back = at(s.R + 85, Math.PI), top = at(rim(2.95) - 16, 2.95), mid = { x: s.x, z: s.z };
  // (a thinner fall either side of the main one, 7.5 m along the rim from it: where each leaves the lip, and which way is out)
  // (since the owner's "add more falls" there were two more; now each heart has three, five or seven, `ch.gap` apart along the rim)
  const gap = s.ch.gap * (s.ch.falls === 7 ? 0.85 : 1), sides = { 3: [-1, 1], 5: [-1, 1, -2.6, 2.6], 7: [-1, 1, -2.2, 2.2, -3.4, 3.4] }[s.ch.falls].map((k) => { const phi = 0.5 + k * gap / rim(0.5),
    p = at(rim(phi) - 0.3, phi); return { x: p.x, z: p.z, ox: Math.cos(s.th + phi * sd), oz: Math.sin(s.th + phi * sd) }; });
  // (and two lesser pagodas farther round the rim either way, so that the seat of the view sees four along the cliff's top: the owner's picture has them on every height)
  const more = [at(rim(-0.44) - 8, -0.44), cragOf(s) || at(rim(1.7) - 9, 1.7), at(rim(1.38) - 8, 1.38), at(rim(0.3) - 24, 0.3), at(rim(-0.8) - 9, -0.8)]; // (and since "add more ... pagodas": one farther round each way, and a tall one back from the lip behind the falls) // (the second stands on the crag below, core/shape.js cragOf)
  // (which stand: the great one, the lesser, the first of `more` always; the crag's if there is a crag; the other three by `ch.extra`)
  const show = [true, true, true, !!cragOf(s), ...s.ch.extra];
  return (s.lay = { fall, sides, big: at(rim(-0.12) - 11, -0.12), small: at(rim(0.95) - 10, 0.95), more, show, view, back,
    ways: [[view, at(s.R + 40, 0.85), at(rim(1.45) + 54, 1.45), at(rim(1.95) + 50, 1.95), at(rim(2.5) + 16, 2.5), top, mid], [back, top]] });
}
/**
 * The seat of a heart's view (after the owner's picture of the valley: an old cherry in the near
 * corner, the stream running to you from the bridge, the falls and the pagodas over it): where the
 * great cherry stands, just past the stream's end and to the path's side of it, and where you stand
 * by it. { cherry, seat, end (the stream's end), ux, uz (the way the stream runs, out from the cliff) }.
 */
export function heartSeat(s) {
  if (s.seat) return s.seat;
  riversReady(s.x, s.z);
  const a = s.th + s.side * 0.5, ux = Math.cos(a), uz = Math.sin(a), r = s.river, Rr = rimOf(s, s.side * 0.5);
  const end = r ? r.seatAt || { x: r.x[r.n - 1], z: r.z[r.n - 1] } : { x: s.x + ux * (Rr + 80), z: s.z + uz * (Rr + 80) };
  const px = s.side * uz, pz = -s.side * ux; // (across the stream, toward the front door's side)
  // (a path from the seat up the stream's bank to the bridge: it joins the way in 9 m short of where that crosses the water)
  const W = heartLayout(s).ways[0], wx = W[1].x - W[0].x, wz = W[1].z - W[0].z, den = ux * wz - uz * wx, cross = Math.abs(den) > 1e-6 ? ((W[0].x - s.x) * wz - (W[0].z - s.z) * wx) / den : s.R + 45;
  const cx = s.x + ux * cross, cz = s.z + uz * cross, wl = Math.hypot(wx, wz), E = (a, b) => ({ x: end.x + ux * a + px * b, z: end.z + uz * a + pz * b }), cg = cragOf(s);
  // (more paths, since the owner's "add paths": down the far bank from the bridge past the great lantern and round below the seat, over the lower stream, back to the seat's path: a loop; a spur from the bridge up to the pool under the falls; and one from the far bank to the crag's foot)
  const far = { x: cx + wx / wl * 9, z: cz + wz / wl * 9 }, Rr2 = rimOf(s, s.side * 0.5);
  const ways = [[far, E(-15, -12.5), E(2, -14.5), E(25, 0), E(15, 2.5)], [{ x: cx - wx / wl * 9, z: cz - wz / wl * 9 }, { x: s.x + ux * (Rr2 + 28) + px * 7, z: s.z + uz * (Rr2 + 28) + pz * 7 }]].concat(cg ? [[E(-15, -12.5), { x: cg.x + px * 18, z: cg.z + pz * 18 }]] : []);
  const way = [{ x: end.x + ux * 15 + px * 2.5, z: end.z + uz * 15 + pz * 2.5 }, { x: end.x + ux * 2 + px * 6.2, z: end.z + uz * 2 + pz * 6.2 }, { x: end.x - ux * 16 + px * 8.5, z: end.z - uz * 16 + pz * 8.5 }, { x: cx - wx / wl * 9, z: cz - wz / wl * 9 }];
  const deer = [[-19, 4.6], [-24, 6]].map(([a, b]) => ({ x: end.x + ux * a + px * b, z: end.z + uz * a + pz * b })); // (where its deer grazes: in the glade, either side of the stream)
  ways.unshift(way);
  return (s.seat = { end, ux, uz, way, ways, deer, cherry: { x: end.x - ux * 2 + px * 10.4, z: end.z - uz * 2 + pz * 10.4 }, seat: { x: end.x + ux * 6 + px * 3.5, z: end.z + uz * 6 + pz * 3.5 } });
}
/** Is a spot within `r` metres of the seat of a heart's view? (Nothing is set down there: world/trailside.js.) */
export function seatNear(x, z, r = 5) { const s = sitesReady ? heartAt(x, z) : null; if (!s) return false; const q = heartSeat(s).seat; return (x - q.x) ** 2 + (z - q.z) ** 2 < r * r; }
/** Is a spot in a heart's glade: the open ground in front of its cliff, where no tree hides the fall from the way in? */
export function gladeAt(x, z) {
  if (!sitesReady) return false;
  const s = heartAt(x, z); if (!s) return false;
  // (a lane 15 m either side of the line from the view to the fall, a little way on behind the view; the trees stand to its sides and frame it)
  const L = heartLayout(s), ax = L.fall.x, az = L.fall.z, bx = L.view.x + (L.view.x - ax) * 0.45, bz = L.view.z + (L.view.z - az) * 0.45, ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
  if ((x - ax - ux * t) ** 2 + (z - az - uz * t) ** 2 < 225) return true;
  { const c = cragOf(s); if (c && (x - c.x) ** 2 + (z - c.z) ** 2 < 300) return true; } // (no tree on the crag or against its foot)
  // (and a lane down the stream to the seat of the view; nothing within 10 m of the great cherry there)
  const Q = heartSeat(s), ex = Q.seat.x + Q.ux * 6, ez = Q.seat.z + Q.uz * 6, vx = ex - ax, vz = ez - az, t2 = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
  const far = ((x - ax) * vz - (z - az) * vx) * s.side < 0 ? 16 * smooth(0.3, 0.8, t2) : 0; // (wider on the side away from the front door, near the seat: open sky in that upper corner, as the picture has)
  const half = 10 + far + 17 * (1 - t2) * smooth(0, 0.25, t2 + 0.25); // (a funnel: 10 m either side at the seat, opening to 27 m before the cliff, so the whole face, its pagodas and the peak behind show from there)
  return (x - ax - vx * t2) ** 2 + (z - az - vz * t2) ** 2 < half * half || (x - Q.cherry.x) ** 2 + (z - Q.cherry.z) ** 2 < 100;
}
/**
 * The snow peak behind a grove's heart (the owner's picture of the valley: one cone over the falls,
 * the sun by it): land raised into a cone straight behind the falls as the seat of the view sees
 * them. Real ground: you can climb it; it is high enough to be bare rock and snow. A heart has one
 * only where no sea, shrine, other heart or home lies under it, and no lake near its top. Like a heart it is settled
 * from the land as it was (rawHeight), and asks after no other kind of place.
 */
export const PEAK = { back: 620, radius: 520, height: 420 }; // (at 240 m high it did not show over the cliff and its trees from the seat of the view)
export function peakOf(s) {
  if (s.peak !== undefined) return s.peak;
  s.peak = null;
  // (straight behind the falls if the land allows; else a little to one side, or nearer, or farther)
  for (const [da, back] of [[0, PEAK.back], [0.22, PEAK.back], [-0.22, PEAK.back], [0, PEAK.back + 150], [0.2, PEAK.back + 150], [-0.2, PEAK.back + 150], [0.42, PEAK.back], [-0.42, PEAK.back], [0, PEAK.back + 320], [0.3, PEAK.back + 300], [-0.3, PEAK.back + 300], [0.6, PEAK.back + 100], [-0.6, PEAK.back + 100]] /* (and farther, or farther round, before going without) */) { const p = peakTry(s, s.th + s.side * 0.5 + da, back); if (p) return (s.peak = p); }
  return null;
}
function peakTry(s, a, back) {
  const x = s.x - Math.cos(a) * back, z = s.z - Math.sin(a) * back, R = PEAK.radius;
  // (lakes are everywhere: one may lie on its flank, in a hollow of its own, but its own ground not within 75 m of the top)
  const lakes = lakesNear(x, z, R + 60).map((L) => ({ x: L.x, z: L.z, r: (L.rmax || L.R0 * 1.4) * (L.bowl || 1.6) + 12 }));
  if (Math.hypot(x - HOME.x, z - HOME.z) < R + 500 || lakes.some((L) => Math.hypot(L.x - x, L.z - z) < L.r + 75) || shrineSitesNear(x, z, R + 60).length) return null;
  for (let k = 0; k < 24; k++) { const b = a + k * 2.4, d = R * Math.sqrt((k + 0.5) / 24), px = x + Math.cos(b) * d, pz = z + Math.sin(b) * d; if (rawHeight(px, pz) < 2) return null; }
  const K = SITE_KINDS.heart, cx = Math.floor(x / K.cell), cz = Math.floor(z / K.cell);
  for (let j = cz - 1; j <= cz + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) { const o = siteOfCell('heart', i, j); if (o && o !== s && Math.hypot(o.x - x, o.z - z) < R + HEART.reach + 20) return null; }
  return { x, z, lakes };
}
let peakCell = null, lastHeart = null, lastVolcano = null;
onRefold(() => { peakCell = lastHeart = lastVolcano = null; for (const m of lastSite) m.cx = NaN; });
/** How much a heart's peak raises a spot (m; 0 off every peak). */
export const peakRiseAt = (x, z) => (sitesReady ? peakRise(x, z) : 0);
/** How much the peaks behind the hearts about raise a spot (m). */
function peakRise(x, z) {
  const K = SITE_KINDS.heart, cx = Math.floor(x / K.cell), cz = Math.floor(z / K.cell);
  if (!peakCell || peakCell.cx !== cx || peakCell.cz !== cz) {
    const list = [];
    for (let j = cz - 2; j <= cz + 2; j++) for (let i = cx - 2; i <= cx + 2; i++) { const s = siteOfCell('heart', i, j), p = s && peakOf(s); if (p) list.push(p); } // (a peak may stand 770 m behind its heart and reach 520 m: two squares off)
    peakCell = { cx, cz, list };
  }
  let add = 0;
  for (const p of peakCell.list) {
    const d = Math.hypot(x - p.x, z - p.z); if (d >= PEAK.radius) continue;
    const t = d / PEAK.radius; // (a cone with a sharp top and a long foot, its flanks ridged)
    let k = PEAK.height * (1 - t) ** 1.7 * (0.8 + 0.4 * noise4(PEAKS, x, z) * smooth(0, 0.25, t)) * smooth(1, 0.8, t);
    for (const L of p.lakes) k *= smooth(L.r, L.r + 90, Math.hypot(x - L.x, z - L.z)); // (down to a lake's own ground round it)
    add = Math.max(add, k);
  }
  return add;
}
/** The heart whose terrace reaches a spot (or comes within `pad` metres of it), or null. */
export function heartAt(x, z, pad = 0) {
  const K = SITE_KINDS.heart, cx = Math.floor(x / K.cell), cz = Math.floor(z / K.cell);
  if (!lastHeart || lastHeart.cx !== cx || lastHeart.cz !== cz) lastHeart = { cx, cz, s: siteOfCell('heart', cx, cz) };
  const s = lastHeart.s, far = HEART.reach + pad;
  return s && (x - s.x) ** 2 + (z - s.z) ** 2 < far * far ? s : null;
}
/** Is a heart's terrace within `pad` metres of a spot? (Looks in the cells about, for a wide `pad`.) */
function heartNear(x, z, pad) {
  if (pad <= 110) return !!heartAt(x, z, pad);
  const K = SITE_KINDS.heart, far = HEART.reach + pad;
  for (let cz = Math.floor((z - far) / K.cell); cz <= Math.floor((z + far) / K.cell); cz++) for (let cx = Math.floor((x - far) / K.cell); cx <= Math.floor((x + far) / K.cell); cx++) { const s = siteOfCell('heart', cx, cz); if (s && Math.hypot(s.x - x, s.z - z) < far) return true; }
  return false;
}
/** Is a volcano's cone within `pad` metres of a spot (looking in the cells about it, not just its own)? */
function volcanoNear(x, z, pad) {
  const K = SITE_KINDS.volcano, cx = Math.floor(x / K.cell), cz = Math.floor(z / K.cell);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const v = siteOfCell('volcano', cx + dx, cz + dz); if (v && Math.hypot(x - v.x, z - v.z) < VOLCANO.radius + pad) return true; }
  return false;
}
/** The volcano whose cone reaches a spot, or null. */
function volcanoAt(x, z) {
  const K = SITE_KINDS.volcano, cx = Math.floor(x / K.cell), cz = Math.floor(z / K.cell);
  if (!lastVolcano || lastVolcano.cx !== cx || lastVolcano.cz !== cz) lastVolcano = { cx, cz, s: siteOfCell('volcano', cx, cz) };
  const s = lastVolcano.s;
  return s && (x - s.x) ** 2 + (z - s.z) ** 2 < VOLCANO.radius * VOLCANO.radius ? s : null;
}
/** How much higher a spot is than the ground about it (m, the mean of eight looks 70 m out). */
function hilltop(x, z, h) {
  let s = 0;
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; s += rawHeight(x + Math.cos(a) * 70, z + Math.sin(a) * 70); }
  return h - s / 8;
}
/**
 * The old observatory (world/observatory.js builds it; the story sends you there first): one in every world, on a hill
 * that shows from where you wake, 600 to 1,500 m from home; or nearer (400 m, and 300 at the least), where the hills about home hide all
 * that lies farther off. The land is looked over once from there, all round: along each way out, how high a spot stands in your view
 * (its height, less what the ball's curve takes: 31 m at 900 m), and how much of what stands on it the land before it
 * hides. Of the best hills the one is taken that is fairly level, clear of lakes, hearts, volcanoes and shrines, with no sea on
 * the way, and sky behind it, not higher land. (45 m up is enough: it is a walk, not a climb.) Found once; it goes along with
 * home (onHomeMoved). Only rawHeight, home's own marks and its shrine are asked: height() asks for the sites, and so for this.
 */
export function domeSite() {
  if (dome) return dome;
  const NEAREST = 290, K = SITE_KINDS.observatory, P = marksOf(HOME).spawn, eye = rawHeight(P.x, P.z) + 2.5, over = (h, r) => h - (r * r * Math.PI) / (4 * SIDE) - eye; // (how far it stands over the level you look out at, r metres off)
  const away = (x, z) => Math.hypot(x - HOME.x, z - HOME.z), inCell = (v) => { const m = ((v % K.cell) + K.cell) % K.cell; return m > K.out + 20 && m < K.cell - K.out - 20; };
  const tall = (s) => Math.min(s, 45) - Math.max(0, s - 60) * 0.3, near = (d) => Math.max(0, 600 - d) * 0.05 + Math.max(0, 400 - d) * 0.15 + Math.abs(d - 850) * 0.012;
  const veiled = (hid) => (hid < 3.5 ? 0.6 * Math.max(0, hid) : 2.1 + 15 * Math.min(8, hid - 3.5) + Math.max(0, hid - 11.5)); // (its wall is 5 m high, and its dome as much again: that is to be seen whole)
  const steep = (x, z, h) => { const r = reliefAt(x, z, h); return 3 * Math.max(0, r - 4) + 5 * Math.max(0, r - 7); }, best = (list, n) => { list.sort((p, q) => q.s - p.s); if (list.length > n) list.length = n; };
  const shrine = homeShrineSite(), ground = (x, z) => { const h = rawHeight(x, z), e = Math.hypot(x - shrine.x, z - shrine.z); return e < PAD_OUT ? h + (shrine.y - h) * (1 - smooth(PAD_FLAT, PAD_OUT, e)) : h; }; // (its levelled ground lies near: half a metre there is three metres at the dome)
  const all = [], some = [];
  for (let k = 0; k < 200; k++) {
    const a = (k / 200) * TAU + HOME.ang, c = Math.cos(a), s = Math.sin(a); let top = -9;
    for (let r = 16; r < 1540; r += r < 240 ? 14 : 24) { const x = P.x + c * r, z = P.z + s * r, h = ground(x, z), up = over(h, r), d = away(x, z); if (d > NEAREST && d < 1500 && h > 3 && inCell(x) && inCell(z)) all.push({ x, z, h, s: tall(up) - veiled(top * r - up) - near(d) }); top = Math.max(top, up / r); }
  }
  all.sort((p, q) => q.s - p.s);
  for (const q of all) { if (some.length >= 32) break; if (!some.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 110)) some.push(q); } // (the best of them, no two on the same hill)
  for (const q of some) q.s -= steep(q.x, q.z, q.h);
  best(some, 14);
  /** How many metres of it the land hides, seen from there (its own ground eased to its level). */
  const hidden = (x, z, y) => {
    const d = Math.hypot(x - P.x, z - P.z), ux = (x - P.x) / d, uz = (z - P.z) / d; let top = -9, at = 0;
    const look = (r) => { const e = d - r, raw = ground(P.x + ux * r, P.z + uz * r), s = over(e < K.out ? raw + (y - raw) * (1 - smooth(K.flat, K.out, e)) : raw, r) / r; if (s > top) { top = s; at = r; } };
    for (let r = 16; r < d - 8; r += r < 240 ? 11 : 18) look(r); for (const e of [6, 3, 1.5]) { const r = at; look(Math.min(d - 7, r + e)); look(r - e); } // (and closer round the brow that hides the most)
    return top * d - over(y, d);
  };
  /** How far the land behind it stands over its foot. */
  const behind = (x, z, y) => { const d = Math.hypot(x - P.x, z - P.z); let back = -99; for (let r = d + 60; r < d + 1500; r += 60) back = Math.max(back, (over(rawHeight(P.x + (x - P.x) * r / d, P.z + (z - P.z) * r / d), r) / r) * d - over(y, d)); return back; };
  const judge = (x, z, sky) => { const y = rawHeight(x, z); return tall(over(y, Math.hypot(x - P.x, z - P.z))) - steep(x, z, y) + 0.8 * Math.min(12, hilltop(x, z, y)) - veiled(hidden(x, z, y)) - near(away(x, z)) - sky; };
  for (const q of some) { q.sky = 14 * smooth(3, 12, behind(q.x, q.z, q.h)); q.s = judge(q.x, q.z, q.sky); }
  best(some, 7);
  for (const q of some) for (const step of [28, 11]) for (let n = 0; n < 3; n++) { // (to the best spot of its hill)
    let to = null;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, x = q.x + Math.cos(a) * step, z = q.z + Math.sin(a) * step, d = away(x, z), s = d > NEAREST && d < 1520 && inCell(x) && inCell(z) ? judge(x, z, q.sky) : -1e9; if (s > (to ? to.s : q.s)) to = { x, z, s }; }
    if (!to) break; q.x = to.x; q.z = to.z; q.s = to.s;
  }
  some.sort((p, q) => q.s - p.s);
  let D = null;
  for (const q of some) { // (what is dearer to ask, of the best first: it can only take away)
    if (D && D.s >= q.s) break;
    const { x, z } = q, y = rawHeight(x, z), s = q.s - (snowOf(snowCold(coldAt(x, z, y), moistAt(x, z))) > 0.3 ? 25 : 0) - (clearOfLakes(x, z) ? 0 : 150) - (heartNear(x, z, 60) || peakRise(x, z) > 0 || volcanoNear(x, z, 60) ? 150 : 0) - (shrineSitesNear(x, z, 100).length ? 150 : 0) - (overSea(HOME, q) ? 150 : 0);
    if (!D || s > D.s) D = { x, z, y, s };
  }
  return (dome = noted('dome', 0, 0, 0, { id: 'observatory:home', key: 'observatory:home@' + HOME.key, kind: 'observatory', name: 'The old observatory', x: D.x, z: D.z, y: D.y, turn: Math.atan2(HOME.x - D.x, HOME.z - D.z), variant: 0, flat: K.flat, out: K.out }));
}
const lastSite = Object.entries(SITE_KINDS).map(([kind, K]) => ({ kind, K, cx: NaN, cz: NaN, s: null })); // (of each kind, the cell last asked about)
/** Is a river within reach of its banks at a spot? (riverNear's shared result is left as it was: a site's rule may run in the middle of someone else's look at a river.) */
function riverHere(x, z) { const keep = Object.assign({}, near), hit = !!riverNear(x, z); Object.assign(near, keep); return hit; }
/** Is a building of another kind (not a waystone) within `r` metres? */
function otherSiteNear(x, z, r) {
  for (const k in SITE_KINDS) {
    if (k === 'waystone') continue;
    const K = SITE_KINDS[k], far = r + (k === 'volcano' ? VOLCANO.radius : k === 'heart' ? 90 : K.out);
    for (let cz = Math.floor((z - far) / K.cell); cz <= Math.floor((z + far) / K.cell); cz++) for (let cx = Math.floor((x - far) / K.cell); cx <= Math.floor((x + far) / K.cell); cx++) { const s = siteOfCell(k, cx, cz); if (s && Math.hypot(s.x - x, s.z - z) < far) return true; }
  }
  return false;
}
function siteOfCell(kind, cx, cz) {
  const K = SITE_KINDS[kind], known = K.cells.get(cx, cz); if (known !== undefined) return known;
  if (K.one) { const s = K.one(); return K.cells.set(cx, cz, Math.floor(s.x / K.cell) === cx && Math.floor(s.z / K.cell) === cz ? s : null); }
  const c = cellOf(cx, cz, K.cell), R = mulberry32((Math.floor(hash(c.a * 13 + 7, c.b * 5 - 11) * 4294967296) ^ Math.imul(WORLD.seed, 0x27D4EB2F) ^ K.salt) | 0);
  let site = null;
  const chance = R(), home = homeShrineSite();
  if (chance < (K.chance === undefined ? 1 : K.chance)) {
    let best = null;
    for (let k = 0, n = K.tries; k < n || (k === K.tries && best && K.more && (n += K.more(best)) > k); k++) { // (a kind may look at more spots once its first tries found one; the first ones stay the same)
      const u = 0.25 + R() * 0.5, { x, z } = c.at(u, 0.25 + R() * 0.5), turn = R(), variant = R();
      if (Math.hypot(x - HOME.x, z - HOME.z) < 600 || Math.hypot(x - home.x, z - home.z) < 120) continue;
      if (kind !== 'heart' && heartNear(x, z, (K.cone || K.out || 0) + 14)) continue;
      if (kind !== 'volcano' && kind !== 'heart' && K.flat > 0 && Math.hypot(x - domeSite().x, z - domeSite().z) < K.out + 110) continue; // (nor beside the old observatory, which asks only after those two)
      if (kind !== 'volcano' && kind !== 'heart' && volcanoNear(x, z, (K.out || 10) + 10)) continue; // (nothing on a volcano's cone: placed on the land before the cone rose, a swamp hut stood stranded on its flank, never drawn, its paths running straight over the mountain; not asked of a heart, whose place a volcano's own asks after)
      if (kind !== 'heart' && kind !== 'cairn' && peakRise(x, z) > 0) continue; // (nor on the peak behind one, but a summit's cairn) // (nothing else on a heart's terrace: its own pagodas stand there. A heart asks after no other kind, so the two never chase each other.)
      const h = rawHeight(x, z);
      if (!K.ship && h < 1 && seaAt(x, z) > 0) continue; // (nothing but ships out at sea)
      if (K.sink && h - K.sink < 1.5) continue; // (a sunk basin stays above the water)
      if (!K.rule(x, z, h)) continue;
      if (K.flat > 0 && !clearOfLakes(x, z)) continue;
      if (K.flat === 0 && lakeAt(x, z).t(x, z) < (K.cone ? 12 : 2.2)) continue;
      const relief = K.flat > 0 ? reliefAt(x, z, h) : 0;
      if (relief > (K.relief || 6)) continue; // (how far the ground about may rise or fall: a summit's cairn allows a steep one)
      const near = shrineSitesNear(x, z, K.mesa ? 200 : 80);
      if (near.length) continue;
      const score = K.score ? K.score(x, z, h, relief) : relief; // (by default the flattest try; a kind may weigh others in)
      if (!best || score < best.score) best = { x, z, h, relief, score, turn, variant };
    }
    if (best) site = { id: kind + ':' + c.id, key: kind + ':' + cx + ':' + cz, kind, x: best.x, z: best.z, y: K.ship ? 0 : best.h - (K.sink || 0), turn: best.turn * TAU + c.yaw, variant: Math.floor(best.variant * 1000), flat: K.flat, out: K.out };
    if (site && K.mesa) { Object.assign(site, heartShape(site, c.ang)); site.y = site.T; site.turn = Math.atan2(Math.cos(site.th), Math.sin(site.th)); } // (it stands at its top's level, its own front toward the cliff)
  }
  return noted('site', kind, cx, cz, K.cells.set(cx, cz, site));
}
/** The building site whose levelled ground reaches a spot (within its `out`, or `reach` if given), or null. */
export function siteAt(x, z, reach, more = 0) { // (`more`: metres beyond its levelled ground, for a wide river's breadth)
  for (let i = 0; i < lastSite.length; i++) {
    const m = lastSite[i], K = m.K;
    if (reach === undefined && !K.out) continue; // (no levelled ground: nothing to reach; and a river being traced never asks after a waystone, whose place depends on the rivers)
    const cx = Math.floor(x / K.cell), cz = Math.floor(z / K.cell);
    if (m.cx !== cx || m.cz !== cz) { const found = siteOfCell(m.kind, cx, cz); m.cx = cx; m.cz = cz; m.s = found; }
    const s = m.s; if (!s) continue;
    const r = reach === undefined ? s.out + more : reach < 0 ? Math.max(s.flat, 8) + 4 : reach; // (reach < 0: the ground kept clear round it)
    if (r > 0 && (x - s.x) ** 2 + (z - s.z) ** 2 < r * r) return s;
  }
  return null;
}
/** Every building site of a kind (or all kinds) within `r` metres of a spot, nearest first. */
export function sitesNear(x, z, r, kind) {
  const out = [], dist = (s) => Math.hypot(s.x - x, s.z - z);
  for (const k in SITE_KINDS) {
    if (kind && k !== kind) continue;
    const K = SITE_KINDS[k];
    for (let cz = Math.floor((z - r) / K.cell); cz <= Math.floor((z + r) / K.cell); cz++) for (let cx = Math.floor((x - r) / K.cell); cx <= Math.floor((x + r) / K.cell); cx++) { const s = siteOfCell(k, cx, cz); if (s && dist(s) < r) out.push(s); }
  }
  return out.sort((a, b) => dist(a) - dist(b));
}
const HOME_PLACES = landmarksOf(HOME);
DOCK_A = HOME_PLACES.dockA; CHAIR_A = HOME_PLACES.chairA;
export const SPAWN = HOME_PLACES.spawn;

// ── Jetty ──────────────────────────────────────────────────────
export const dockStart = HOME_PLACES.dockStart;
export const dockDir = HOME_PLACES.dockDir;
export let DOCK_Y = HOME_PLACES.dockY;
export function onDock(x, z) {
  const rx = x - dockStart.x, rz = z - dockStart.z;
  const s = rx * dockDir.x + rz * dockDir.z;
  const w = rx * dockDir.z - rz * dockDir.x;
  return s > -DOCK_BACK && s < DOCK_LEN && Math.abs(w) < DOCK_HALF;
}
/** A point on the jetty: `s` metres out along it, `w` metres to the side. */
export const dockAt = (s, w) => ({ x: dockStart.x + dockDir.x * s + dockDir.z * w, z: dockStart.z + dockDir.z * s - dockDir.x * w });

// ── Walking ────────────────────────────────────────────────────
/** True when the lake is frozen solid enough to walk on, and (x, z) is over it. */
/** A lake's chill (its place's cold in summer, at the water), kept on the lake. */
export const lakeChill = (L) => (L.chill !== undefined ? L.chill : (L.chill = coldAt(L.x, L.z, 1)));
/**
 * How frozen a lake is just now (0 open water .. 1 ice you can walk on): each by its own place and
 * the season a few weeks back; a lake of the snowfields is frozen all year. The home lake's ice is
 * kept by features/seasons.js (it waits for the boat to be moored).
 */
export function lakeIce(L) {
  if (L === HOME) return seasonState.ice;
  return L.frozen ? 1 : iceFrom(lakeChill(L), seasonState.lagged || 0, yearOf(L));
}
export const onIce = (x, z) => { const lake = lakeAt(x, z); return lakeIce(lake) > 0.85 && lake.t(x, z) < 1.12 && heightAt(x, z) < 0.3; }; // (1.12: up to the land. Only to the shoreline itself, 1, a small lake kept a strip all round that was neither ice nor land, and nobody came off it before the thaw) 
export const ICE_Y = 0.09;
/** A river's chill (its middle's cold in summer, at the lakes' height, as the lakes' is taken), kept on the river. */
export const riverChill = (r) => (r.chill !== undefined ? r.chill : (r.chill = coldAt(r.x[r.n >> 1], r.z[r.n >> 1], 1)));
/** How frozen a river is just now (0 running .. 1 ice you can walk on), as its lakes freeze. */
export const riverIce = (r) => r.heart ? 0 : iceFrom(riverChill(r), seasonState.lagged || 0, r.year || (r.year = Object.assign({}, yearAt(r.x[r.n >> 1], r.z[r.n >> 1]))));
/** The ice's top where (x, z) is on a frozen river, or null. */
function riverIceAt(x, z) {
  const r = riverNear(x, z);
  if (!r) return null;
  const own = r.river, lv = r.d < r.w / 2 + 0.3 ? r.lv : null, d = deckAt(x, z, own); // (lv kept: finding a river's bridges asks for rivers again, and the answer is one object)
  if (d !== null) return d; // (on a bridge)
  return lv !== null && riverIce(own) > 0.85 ? lv : null;
}
/** The deck of a bridge at a spot by the river `own`, or null. */
function deckAt(x, z, own) {
  let d = bridgeAt(x, z, own);
  if (d !== null) return d;
  // (or on a bridge another river built, where two run in one channel: see sharedWith. Of the rivers filed for this square alone, which are all whose bridges reach it: you, your friend and every animal near ask each frame)
  const a = riverIdx.get(ikey(Math.floor(x / RIVER_IDX), Math.floor(z / RIVER_IDX))); let was = own;
  for (let k = 0; k < a.length; k += 2) { const v = a[k]; if (v === was || v === own) continue; was = v; if ((d = bridgeAt(x, z, v)) !== null) return d; }
  return null;
}
/** Is a bridge underfoot here? */
export const onBridge = (x, z) => { const r = riverNear(x, z); return !!r && deckAt(x, z, r.river) !== null; };
/** Over water you can walk on: a bridge's deck, a stepping stone, or a frozen river's ice (its height), or null. */
export function crossingAt(x, z) {
  const st = stonesAt(x, z);
  return st !== null ? st : riverIceAt(x, z);
}
/** The steps and the deck of a shrine's hall (world/shrine.js): how high what one stands on there is, or null. */
export function shrineFloor(x, z) {
  const s = shrineSiteAt(x, z, 5); if (!s) return null; const dx = x - s.x, dz = z - s.z, a = dx * s.fx + dz * s.fz, c = Math.abs(dx * s.fz - dz * s.fx);
  if (a > 3.71 || a < -2.4 || c > (a > 2.45 ? 1.2 : 3.1)) return null; return s.y + (a > 3.29 ? 0.1 : a > 2.87 ? 0.36 : a > 2.45 ? 0.62 : 0.81);
}
export const groundAt = (x, z) => { if (onDock(x, z)) return Math.max(DOCK_Y + 0.05, heightAt(x, z)); const sf = shrineFloor(x, z); if (sf !== null) return sf; const ri = crossingAt(x, z); if (ri !== null) return Math.max(heightAt(x, z), ri); return onIce(x, z) ? Math.max(heightAt(x, z), ICE_Y) : heightAt(x, z); }; // (a stone or a bridge stands above the ice)
export const MAX_SLOPE = 1.25;    // steeper than this (about 51 degrees) is a cliff, not a hillside
const PATH_SLOPE = 2;             // but a path is trodden, and has steps where it climbs (world/trailstones.js): up to this you keep your feet on it. (Where a mountainside is steeper than a path may be cut into it, its middle came out too steep to walk, some metres at a time)
/** Too steep to walk on? */
export function tooSteep(x, z) { const s = slopeAt(x, z); return s >= MAX_SLOPE && (s >= PATH_SLOPE || trailAt(x, z) < 0.5); }
/**
 * How high the ground lies where your way ends at the water: by a lake or a river a hand over it; by the sea where your feet get wet, for the sea is drawn 0.04 lower than nothing (world/water.js), and in a flat bay the sand between
 * that and a hand over it is twenty metres wide. (A player stood before it as before a wall, their seaplane in sight, 2026-12-27.) In the last weeks the sea comes up over its beaches, and goes down again.
 */
const EBB = -0.08;
export const brink = (x, z) => (seaAt(x, z) < 0.02 ? 0.22 : EBB + tide.up);
/** Anywhere that is dry land and not too steep to climb (or the jetty, or solid ice). */
export function walkable(x, z) {
  if (onDock(x, z) || onIce(x, z) || stonesAt(x, z) !== null) return true;
  const h = heightAt(x, z);
  if ((h > 0.22 + tide.up || (h > EBB && h > brink(x, z))) && !tooSteep(x, z)) return true;
  return onBridge(x, z); // (whatever lies under its deck: the edge of the sea, or a fall right beside it)
}
export const animalWalkable = (x, z) => onDock(x, z) || (walkable(x, z) && !onIce(x, z) && heightAt(x, z) > 0.35);

/**
 * Somewhere to stand, for someone who is where they can't: out over water (the ice just thawed),
 * the nearest shore going outward from the lake's centre; up on a cliff, the nearest gentler ground.
 */
export function nearestShore(x, z) {
  const lake = lakeAt(x, z);
  if (lake.t(x, z) < 1.4) {
    const a = Math.atan2(z - lake.z, x - lake.x);
    for (let t = Math.max(lake.t(x, z), 0.5); t < 1.8; t += 0.02) {
      const p = lake.point(a, t);
      if (walkable(p.x, p.z) && !onIce(p.x, p.z)) return p;
    }
    return lake.point(a, 1.3);
  }
  for (let r = 1.5; r < 60; r += 1.5) {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (walkable(px, pz)) return { x: px, z: pz };
    }
  }
  return { x, z };
}

/** The walkable ground nearest a spot, out to about a kilometre (a ship's place, say, is out at sea). */
export function landNear(x, z) {
  if (walkable(x, z)) return { x, z };
  for (let r = 4; r < 1200; r += r < 60 ? 4 : 12) for (let k = 0; k < 32; k++) {
    const a = (k / 32) * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (walkable(px, pz) && !onIce(px, pz)) return { x: px, z: pz };
  }
  return { x, z };
}
/** First point straight ahead (dir = {x, z}) that is open water, trying several distances. */
export function waterAhead(from, dir, dists = [4.5, 3.5, 6, 7.5, 2.5]) {
  for (const d of dists) {
    const x = from.x + dir.x * d, z = from.z + dir.z * d;
    if (lakeT(x, z) < 0.97 && heightAt(x, z) < -0.05 && !onDock(x, z)) return { x, z };
  }
  return null;
}

// ── Reserved spots: lawn chairs and the campfire ───────────────
export const chairSpots = HOME_PLACES.chairs;
export const FIRE_SPOT = HOME_PLACES.fire;
export const BENCH_SPOT = HOME_PLACES.bench;

// ── Moving the landmarks to another lake ───────────────────────
/** The lake the jetty, the fire and the bench stand at just now, and which of them it has. */
export let ANCHOR = HOME;
export const KIT = { dock: true, fire: true, bench: true };
/**
 * Point the single-lake names at another lake: LAKE, lakeR and lakePoint become that lake, and
 * the landmark spots (SPAWN, dockStart, dockDir, DOCK_Y, chairSpots, FIRE_SPOT, BENCH_SPOT) are
 * worked out afresh round it. The spots are the same objects as before with new numbers in them,
 * so whoever holds one sees it move. This moves only the *places*: the things standing on them
 * are moved by whoever built them, through hooks.anchor (see core/state.js).
 */
export function anchorTo(lake) {
  const m = landmarksOf(lake);
  ANCHOR = LAKE = lake; lakeR = lake.r; lakePoint = lake.point;
  Object.assign(KIT, m.kit);
  DOCK_A = m.dockA; CHAIR_A = m.chairA; DOCK_Y = m.dockY;
  Object.assign(SPAWN, m.spawn); Object.assign(dockStart, m.dockStart); Object.assign(dockDir, m.dockDir);
  Object.assign(FIRE_SPOT, m.fire); Object.assign(BENCH_SPOT, m.bench);
  chairSpots.forEach((c, i) => Object.assign(c, m.chairs[i]));
}
let homeMoved = false;
onHomeMoved(() => { homeMoved = true; });
onRefold(() => { if (homeMoved && ANCHOR === HOME) anchorTo(HOME); homeMoved = false; });
export const nearReserved = (x, z, r) => chairSpots.some((c) => Math.hypot(x - c.x, z - c.z) < r) || Math.hypot(x - FIRE_SPOT.x, z - FIRE_SPOT.z) < r + 1.6;
// ── Paths ──────────────────────────────────────────────────────
// One network of walkable paths joining every place worth going to (the owner, 2026-11-30: "walkable
// path which connects all waypoints and important locations ... where world shape according to path
// also"): the waystones, the home lake, the shrines and the buildings (TRAIL_KINDS).
//
// Which places are joined: two are, when no third place is nearer to both of them than they are to each
// other (the relative neighbourhood graph), they are no more than PATH_MAX apart, and the straight way
// between them does not cross the sea. That is decided from the places near the two alone, so it is
// the same however the world is walked, and it joins every place to the rest wherever they lie closer
// than PATH_MAX (it holds the shortest tree that joins them all). Each place has two or three paths.
// (Before, each place was joined to its nearest one only: in seed 1, within 5 km of home, 83 places
// fell into 21 groups that no path joined, and no waystone had a path.)
//
// How a path runs: found over a grid of ROUTE metres about the straight line between its doors, each
// step costing its length, more the steeper it climbs (four times over at PATH_GRADE, seventeen at twice
// it), more again where it crosses a river and for every metre over it (so square on, where it is narrow); lakes, the sea, hearts' terraces, the volcano, shrines' and
// other buildings' ground not crossed at all. So it follows the land round hills and zigzags up them.
// Where no way is found it runs straight, pushed out of what it should not cross. Then it is smoothed.
//
// The land is shaped to it: along each path a grade is worked out from the land (the land smoothed, and
// no steeper than PATH_GRADE where cutting PATH_CUT or filling PATH_FILL metres will do), and the
// ground about the path is eased to that grade, over banks as wide as the cut is deep. Not over a river
// or a lake (a bridge or the shore takes it), not on any place's own ground (a shrine's, a building's
// levelled ground, a heart's land), not at its ends, and not on a heart's own paths.
//
// What it costs: each path is worked out once (the network per place, the run and grade per path),
// and then drawn into a grid per cell of TRAIL_CELL metres: at every GRID metres, which 4 m length of
// path is nearest. `trailAt` and the land measure a spot against the lengths named at the four corners
// about it: a look-up, exact, whatever the number of paths. (Before, every look measured a spot against
// every trail near it, sine wander and all: the ground asks at every point it draws, the trees, grass
// and flowers at each of theirs.) The grids last used are kept (GRID_KEEP), the others made again when wanted.
// (cut and fill as deep as a mountain path's: the owner, 2026-12-04, "shape the environment also, not only trail ... find how paths look on mountains": a path climbs a mountain in a shelf cut into its side, built up on the downhill edge)
const TRAIL_CELL = 840, TRAIL_W = 2.2, PATH_MAX = 2600, PATH_GRADE = 0.16, PATH_CUT = 16, PATH_FILL = 10, NODE_TILE = 1008;
const GRID = 4, GN = TRAIL_CELL / GRID + 1, GR = 24, GRID_KEEP = 100, ROUTE = 20, ROUTE_M = ROUTE;
const TRAIL_KINDS = new Set(['observatory', 'heart', 'beachhut', 'pagoda', 'castle', 'ruin', 'hut', 'windmill', 'circle', 'cairn', 'spring', 'icecastle', 'grotto', 'waystone', 'tower', 'palace', 'lavabridge']);
function placesAbout(x, z, r) {
  const out = [];
  if (Math.hypot(HOME.x - x, HOME.z - z) < r) { const p = marksOf(HOME).spawn, d = Math.max(1, Math.hypot(p.x - HOME.x, p.z - HOME.z)); out.push({ id: 'home', key: 'home@' + HOME.key, name: HOME.name, x: p.x + (p.x - HOME.x) / d * 6, z: p.z + (p.z - HOME.z) / d * 6 }); }
  for (const s of shrineSitesNear(x, z, r)) out.push({ id: 'shrine:' + s.id, key: 'shrine:' + s.key, name: s.name, x: s.x + s.fx * 24, z: s.z + s.fz * 24, shrine: s });
  for (const s of sitesNear(x, z, r)) if (TRAIL_KINDS.has(s.kind)) out.push({ id: s.id, key: s.key, kind: s.kind, variant: s.variant, x: s.x, z: s.z, out: s.kind === 'waystone' ? 3 : s.out || 10, site: s.kind === 'heart' ? s : null, at: s, ring: s.kind === 'heart' ? 0 : ringOf(s) });
  return out;
}
/**
 * How far from a place's middle its trails end, and the path round it runs (the owner, 2026-12-04: "structures are in
 * between trail": every trail ran to the middle of the place it joins, so a waystone, a hut, a ruin stood in the path).
 * Outside what stands there: a waystone in a small round clearing, a building with a path round its yard.
 */
const RING_MORE = { grotto: 6, circle: 4.5, cairn: 0.5, tower: 1.5, palace: 12, lavabridge: 6 }; // (outside a grotto's ring of crystals, a circle's stones; a summit's cairn's on its own levelled top, not down the steep below it)
const ringOf = (s) => (s.kind === 'waystone' ? 3.2 : (SITE_KINDS[s.kind] ? SITE_KINDS[s.kind].flat || 3 : 3) + (RING_MORE[s.kind] || 1.5));
/** Where a trail to a place ends: on its ring, on the side the other end lies; at a heart, at its front door (the view) or its back one, whichever the other end is on the side of. */
function doorOf(p, q) {
  if (!p.site && p.ring) { const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1; return { id: p.id, key: p.key, kind: p.kind, variant: p.variant, x: p.x + dx / d * p.ring, z: p.z + dz / d * p.ring, out: 2, at: p.at, ring: p.ring }; }
  if (!p.site) return p;
  const L = heartLayout(p.site);
  let phi = Math.atan2(q.z - p.z, q.x - p.x) - p.site.th; phi = Math.atan2(Math.sin(phi), Math.cos(phi));
  const d = Math.abs(phi) < 1.75 ? L.view : L.back;
  return { id: p.id, key: p.key, kind: p.kind, variant: p.variant, x: d.x, z: d.z, out: 3, site: p.site, at: p.at };
}

// the places, by cells of NODE_TILE metres (forgotten as far out as a place in them may have been: SITE_KINDS' cells)
const nodeTiles = cellCache(NODE_TILE, 8000, 4000);
function nodesOfTile(tx, tz) {
  const known = nodeTiles.get(tx, tz); if (known) return known;
  const x0 = tx * NODE_TILE, z0 = tz * NODE_TILE, mx = x0 + NODE_TILE / 2, mz = z0 + NODE_TILE / 2, inTile = (q) => q.x >= x0 && q.x < x0 + NODE_TILE && q.z >= z0 && q.z < z0 + NODE_TILE;
  return nodeTiles.set(tx, tz, placesAbout(mx, mz, NODE_TILE * 0.75).filter(inTile));
}
function nodesNear(x, z, r) {
  const out = [];
  for (let tz = Math.floor((z - r) / NODE_TILE); tz <= Math.floor((z + r) / NODE_TILE); tz++) for (let tx = Math.floor((x - r) / NODE_TILE); tx <= Math.floor((x + r) / NODE_TILE); tx++) for (const q of nodesOfTile(tx, tz)) if (Math.hypot(q.x - x, q.z - z) <= r) out.push(q);
  return out;
}
/** Does the straight way between two places cross the sea? */
function overSea(a, b) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 40);
  for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (seaAt(x, z) > 0.02 && rawHeight(x, z) < 1) return true; }
  return false;
}
// the places each place is joined to (the relative neighbourhood graph: see above)
const nodeLinks = boxCache(), linkKeys = boxCache();
function linksOf(a) {
  const known = nodeLinks.get(a.key); if (known) return known;
  const near = nodesNear(a.x, a.z, PATH_MAX).filter((q) => q.key !== a.key), out = [], told = linkKeys.get(a.key);
  if (told) { const list = told.map((k) => near.find((q) => q.key === k)); if (list.every(Boolean)) return nodeLinks.set(a.key, list, [a.x, a.z, a.x, a.z], PATH_MAX + 5100); } // (a worker has found which: adoptLand)
  for (const b of near) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    // (a summit's cairn stands between no two places: the way between them goes round the mountain, and the cairn is a
    // climb of its own off it; a journey between two waystones went over a summit 217 m up)
    if (d < 1 || near.some((c) => c !== b && c.kind !== 'cairn' && Math.hypot(c.x - a.x, c.z - a.z) < d && Math.hypot(c.x - b.x, c.z - b.z) < d)) continue;
    if (!overSea(a, b)) out.push(b);
  }
  if (journal) noted('links', a.key, a.x, a.z, out.map((q) => q.key));
  return nodeLinks.set(a.key, out, [a.x, a.z, a.x, a.z], PATH_MAX + 5100); // (as far as the places it was chosen from)
}

// a path's run and grade, worked out once
/** A height rounded to a quarter of a millimetre, so that a path chosen by heights comes out the same though they were added up in another order (its face lying turned). */
const even = (h) => Math.round(h * 4096) / 4096;
/** Into how many lengths of `step` a way of `l` metres goes, up or to the nearest (a hair under, for the same reason: ways of 20 m are common). */
const lengthsUp = (l, step) => Math.ceil(l / step - 1e-6), lengthsIn = (l, step) => Math.max(1, Math.round(l / step - 1e-6));
/** A heap of [cost, node] for routeFind. */
function heapPush(h, c, n) { h.push([c, n]); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
function heapPop(h) { const top = h[0], last = h.pop(); if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } } return top; }
/**
 * The way from `a` to `b` over the land (see "Paths"): points every ROUTE metres or so, or null if there
 * is none in the band searched (as wide as 0.35 of the way, 150 to 450 m either side of the straight line).
 */
const STEPS16 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
function routeFind(a, b, ends, noRiver = false, ROUTE = ROUTE_M) {
  const L = Math.hypot(b.x - a.x, b.z - a.z); if (L < ROUTE * 2) return null;
  const ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, NI = lengthsUp(L, ROUTE), NJ = Math.ceil(Math.min(450, Math.max(150, L * 0.35)) / ROUTE), W = 2 * NJ + 1, S = L / NI;
  const own = (s) => ends.some((e) => e && (e.at === s || e.site === s || e.shrine === s));
  const at = (i, j) => [a.x + ux * S * i - uz * ROUTE * j, a.z + uz * S * i + ux * ROUTE * j];
  const H = new Float32Array((NI + 1) * W).fill(NaN), B = new Uint8Array((NI + 1) * W); // (height; 1 blocked, 2 a river, 3 open: 0 not looked at yet)
  const look = (o, i, j) => {
    if (B[o]) return;
    const [x, z] = at(i, j), h = even(heightBeforeRivers(x, z)), endNear = Math.min(Math.hypot(x - a.x, z - a.z), Math.hypot(x - b.x, z - b.z)) < 30;
    H[o] = h; B[o] = 3;
    if (endNear) return;
    // (a lake's water not crossed; its shore, at a cost: a place by a mountain tarn was boxed in by its shore, no way out
    // was found, and its paths ran straight over the mountain: the owner, 2026-12-04, "it just skate on vertical rocks")
    const lt = lakeAt(x, z).t(x, z);
    if ((seaAt(x, z) > 0.02 && h < 1) || lt < 1.2) { B[o] = 1; return; }
    if (lt < 1.42) B[o] = 4;
    const ht = heartAt(x, z, 40); if (ht && !own(ht) && Math.hypot(x - ht.x, z - ht.z) < ht.R * 1.6 + 12) { B[o] = 1; return; }
    const vo = volcanoAt(x, z); if (vo && Math.hypot(x - vo.x, z - vo.z) < VOLCANO.radius * 0.7) { B[o] = 1; return; }
    const sh = shrineSiteAt(x, z, PAD_OUT + 6); if (sh && !own(sh)) { B[o] = 1; return; }
    const st = siteAt(x, z, undefined, 4); if (st && !own(st) && (st.out > 0 || st.kind === 'hut')) { B[o] = 1; return; } // (nor a swamp hut on its stilts, which has no levelled ground)
    const rv = riverNear(x, z); if (rv && rv.d < rv.w / 2 + 2) B[o] = noRiver ? 1 : 2;
  };
  // (the height half way between two points, kept once found: a ridge narrower than the points' spacing, its crest
  // between two of them, had been crossed as if flat, and a trail went straight over a crest 40 m high: the owner, "ok fix")
  const half = new Map(), hh = (I2, J2) => {
    if (!(I2 & 1) && !(J2 & 1)) { const i = I2 / 2, j = J2 / 2, o = i * W + j + NJ; look(o, i, j); return H[o]; }
    const key = I2 * 4096 + J2; let h = half.get(key);
    if (h === undefined) { const [x, z] = at(I2 / 2, J2 / 2); h = even(heightBeforeRivers(x, z)); half.set(key, h); }
    return h;
  };
  /** The steepest grade along a straight step from (i, j) to (i2, j2), its half points looked at too. */
  const steepest = (i, j, i2, j2) => {
    const n = Math.max(Math.abs(i2 - i), Math.abs(j2 - j)) * 2, d = Math.hypot((i2 - i) * S, (j2 - j) * ROUTE) / n;
    let s = 0, prev = hh(i * 2, j * 2);
    for (let k = 1; k <= n; k++) { const h = hh(i * 2 + ((i2 - i) * 2 * k) / n, j * 2 + ((j2 - j) * 2 * k) / n); s = Math.max(s, Math.abs(h - prev) / d); prev = h; }
    return s;
  };
  const goal = NI * W + NJ, G2 = new Float32Array((NI + 1) * W).fill(Infinity), from = new Int32Array((NI + 1) * W).fill(-1), heap = [];
  G2[NJ] = 0; look(NJ, 0, 0); heapPush(heap, L, NJ);
  let seen = 0;
  while (heap.length) {
    const [f, o] = heapPop(heap), i = Math.floor(o / W), j = o % W - NJ;
    if (o === goal) break;
    if (f - Math.hypot((NI - i) * S, j * ROUTE) > G2[o] + 1e-3) continue;
    if (++seen > 40000) return null;
    // (sixteen ways out of each point, not eight: the knight's moves let a path climb a slope across it, as a mountain
    // path does, at a gentle grade, where eight ways could do no better than half way between up it and along it)
    for (const [di, dj] of STEPS16) {
      const i2 = i + di, j2 = j + dj; if (i2 < 0 || i2 > NI || j2 < -NJ || j2 > NJ) continue;
      const o2 = i2 * W + j2 + NJ; look(o2, i2, j2); if (B[o2] === 1) continue;
      const d = Math.hypot(di * S, dj * ROUTE);
      if (Math.abs(di) === 2 || Math.abs(dj) === 2) {
        // (a long step: the point half way along it open too)
        const im = i + (Math.abs(di) === 2 ? Math.sign(di) : 0), jm = j + (Math.abs(dj) === 2 ? Math.sign(dj) : 0), om = im * W + jm + NJ;
        look(om, im, jm); if (B[om] === 1) continue;
      }
      // (a knight's move, two and one, is not straight through grid points: taken as its two halves, each looked along)
      let s;
      if (Math.abs(di) + Math.abs(dj) === 3) { const im = i + (Math.abs(di) === 2 ? Math.sign(di) : 0), jm = j + (Math.abs(dj) === 2 ? Math.sign(dj) : 0); s = Math.max(steepest(i, j, im, jm), steepest(im, jm, i2, j2)); }
      else s = steepest(i, j, i2, j2);
      const c = Math.fround(G2[o] + d * (1 + (s / PATH_GRADE) ** 4) + (B[o2] === 2 ? (B[o] !== 2 ? 40 : 0) + d * 4 : 0) + (B[o2] === 4 ? d * 3 : 0)); // (a river: crossed where it is narrowest and square on, as a bridge would be; a lake's shore, kept to as little as may be)
      if (c < G2[o2]) { G2[o2] = c; from[o2] = o; heapPush(heap, Math.fround(c + Math.hypot((NI - i2) * S, j2 * ROUTE)), o2); }
    }
  }
  if (from[goal] < 0) return null;
  const out = []; for (let o = goal; o >= 0; o = from[o]) { const i = Math.floor(o / W), j = o % W - NJ; out.push(at(i, j)); }
  out.reverse(); out[0] = [a.x, a.z]; out[out.length - 1] = [b.x, b.z];
  return out;
}
/**
 * Where a way climbs a wall straight up it, steeper than SB_STEEP over 12 m, the way up that stretch found again on a
 * fine grid (5 m, where the way's own is 20 m), free to wind across the wall as a mountain path does (the owner,
 * 2026-12-04: "make it like real, find how paths look on mountains"; then, of a trail that climbed 31 m in 28 m, "ok
 * fix"). Taken where its steepest comes out well under the straight climb's: where a band of cliff runs right across,
 * there is no gentler way, and the stairs stay (world/trailstones.js).
 */
const SB_STEEP = 0.4, SB_STEP = 4, SB_FINE = 5;
/** A line's points every SB_STEP metres. */
function every4(P) {
  const X = [P[0][0]], Z = [P[0][1]];
  for (let i = 1; i < P.length; i++) { const sx = P[i - 1][0], sz = P[i - 1][1], dx = P[i][0] - sx, dz = P[i][1] - sz, m = lengthsIn(Math.hypot(dx, dz), SB_STEP); for (let k = 1; k <= m; k++) { X.push(sx + dx * k / m); Z.push(sz + dz * k / m); } }
  return { X, Z, H: X.map((x, i) => even(heightBeforePaths(x, Z[i]))) };
}
/** The grade over 12 m at each point of such a line. */
const grade12 = (L, i) => Math.abs(L.H[i + 3] - L.H[i]) / (SB_STEP * 3);
function switchbacks(P, ends) {
  const L = every4(P), { X, Z } = L, N = X.length;
  if (N < 8) return P;
  // the steep stretches, joined where close, each with its steepest grade
  const steep = []; let run = null;
  for (let i = 0; i + 3 < N; i++) {
    const g = grade12(L, i);
    if (g > SB_STEEP) { if (run && i - run[1] <= 4) { run[1] = i + 3; run[2] = Math.max(run[2], g); } else { run = [i, i + 3, g]; steep.push(run); } }
  }
  if (!steep.length) return P;
  const out = []; let from = 0;
  for (const [r0, r1, g0] of steep) {
    const i0 = Math.max(from, r0 - 2), i1 = Math.min(N - 1, r1 + 2), x0 = X[i0], z0 = Z[i0], x1 = X[i1], z1 = Z[i1];
    if (Math.hypot(x1 - x0, z1 - z0) < 12) continue;
    const R = routeFind({ x: x0, z: z0 }, { x: x1, z: z1 }, ends, false, SB_FINE);
    if (!R) continue;
    const F = every4(R); let worst = 0; for (let m = 0; m + 3 < F.X.length; m++) worst = Math.max(worst, grade12(F, m));
    if (worst > g0 * 0.75) continue;
    for (let k = from; k <= i0; k++) out.push([X[k], Z[k]]);
    out.push(...R.slice(1, -1));
    from = i1;
  }
  if (!out.length) return P;
  for (let k = from; k < N; k++) out.push([X[k], Z[k]]);
  return out;
}
let pathBusy = false;
/** A word as a whole number. */
const numberOf = (word) => { let h = 0x811C9DC5; for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 0x01000193); return h ^ (h >>> 15); };
/**
 * A path from `a` to `b` (each a place, or a point): its points every GRID metres (`px`, `pz`), how far
 * along each is (`cum`), its grade's height there (`gy`) and how much the land is shaped to it (`gk`).
 * `inner`: one of a heart's own paths (laid by hand: not pushed about, the land not shaped).
 */
function makeRun(id, a, b, inner, ends, spur = false) {
  const L0 = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L0, uz = (b.z - a.z) / L0, phase = hash(numberOf(id), 17) * TAU, n = Math.max(2, Math.ceil(L0 / 12));
  let P = inner ? null : routeFind(a, b, ends, spur); const found = !!P;
  if (spur && !P) return null; // (a journey's own short way goes only where one is found: never straight over a river)
  if (P) {
    // (smoothed: corners cut a third of the way along each length, twice)
    for (let it = 0; it < 2; it++) { const Q = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const [x0, z0] = P[i], [x1, z1] = P[i + 1]; if (i > 0) Q.push([x0 * 0.7 + x1 * 0.3, z0 * 0.7 + z1 * 0.3]); if (i < P.length - 2) Q.push([x0 * 0.3 + x1 * 0.7, z0 * 0.3 + z1 * 0.7]); } Q.push(P[P.length - 1]); P = Q; }
    P = switchbacks(P, ends);
  } else {
  P = [];
  for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * L0 / 90 + phase) * Math.min(14, L0 * 0.03) * Math.sin(Math.PI * t); P.push([a.x + ux * L0 * t - uz * w, a.z + uz * L0 * t + ux * w]); }
  if (!inner) {
    // pushed out of what it should not cross, a few times over, smoothing between
    const own = (s) => ends.some((e) => e && (e.at === s || e.site === s || e.shrine === s));
    for (let it = 0; it < 5; it++) {
      for (let i = 1; i < n; i++) {
        let [x, z] = P[i];
        for (const Lk of lakesNear(x, z, 40)) { const t = Lk.t(x, z); if (t < 1.42) { const dx = x - Lk.x, dz = z - Lk.z, d = Math.hypot(dx, dz) || 1, k = 1.44 / Math.max(t, 0.05); x = Lk.x + dx * k; z = Lk.z + dz * k; if (d < 0.5) x += 1; } }
        const ht = heartAt(x, z, 40); if (ht && !own(ht)) { const dx = x - ht.x, dz = z - ht.z, d = Math.hypot(dx, dz) || 1, R = ht.R * 1.6 + 12; if (d < R) { x = ht.x + dx / d * R; z = ht.z + dz / d * R; } }
        const vo = volcanoAt(x, z); if (vo) { const dx = x - vo.x, dz = z - vo.z, d = Math.hypot(dx, dz) || 1, R = VOLCANO.radius * 0.7; if (d < R) { x = vo.x + dx / d * R; z = vo.z + dz / d * R; } }
        const sh = shrineSiteAt(x, z, PAD_OUT + 6); if (sh && !own(sh)) { const dx = x - sh.x, dz = z - sh.z, d = Math.hypot(dx, dz) || 1, R = PAD_OUT + 8; if (d < R) { x = sh.x + dx / d * R; z = sh.z + dz / d * R; } }
        const st = siteAt(x, z, undefined, 4); if (st && !own(st) && (st.out > 0 || st.kind === 'hut')) { const dx = x - st.x, dz = z - st.z, d = Math.hypot(dx, dz) || 1, R = (st.out || 4) + 6; if (d < R) { x = st.x + dx / d * R; z = st.z + dz / d * R; } }
        P[i] = [x, z];
      }
      const Q = P.map((p) => p.slice());
      for (let i = 1; i < n; i++) { Q[i][0] = (P[i - 1][0] + 2 * P[i][0] + P[i + 1][0]) / 4; Q[i][1] = (P[i - 1][1] + 2 * P[i][1] + P[i + 1][1]) / 4; }
      P = Q;
    }
  }
  }
  // its points every GRID metres
  const px = [P[0][0]], pz = [P[0][1]], cum = [0];
  for (let i = 1; i < P.length; i++) {
    const sx = P[i - 1][0], sz = P[i - 1][1], dx = P[i][0] - sx, dz = P[i][1] - sz, l = Math.hypot(dx, dz), m = lengthsIn(l, GRID);
    for (let k = 1; k <= m; k++) { px.push(sx + dx * k / m); pz.push(sz + dz * k / m); cum.push(cum[cum.length - 1] + l / m); }
  }
  const N = px.length, gy = new Float32Array(N), gk = new Float32Array(N);
  if (!inner && !spur) {
    // the grade: the land along it smoothed, then no steeper than PATH_GRADE, cutting and filling no more than PATH_CUT and PATH_FILL
    const base = new Float32Array(N), wet = new Uint8Array(N);
    for (let i = 0; i < N; i++) { base[i] = heightBeforePaths(px[i], pz[i]); const rv = riverNear(px[i], pz[i]), st = siteAt(px[i], pz[i]); wet[i] = (rv && rv.d < rv.w / 2 + 4) || lakeAt(px[i], pz[i]).t(px[i], pz[i]) < 1.38 || shrineSiteAt(px[i], pz[i], PAD_OUT + 4) || (st && st.out > 0) || heartAt(px[i], pz[i]) ? 1 : 0; } // (`wet`: not shaped there: a river, a lake, or a place's own ground, a shrine's, a building's, a heart's)
    for (let i = 0; i < N; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - 6); j <= Math.min(N - 1, i + 6); j++) { s += base[j]; c++; } gy[i] = s / c; }
    gy[0] = base[0]; gy[N - 1] = base[N - 1];
    const step = PATH_GRADE * GRID;
    for (let i = 1; i < N; i++) gy[i] = Math.min(Math.max(gy[i], gy[i - 1] - step), gy[i - 1] + step);
    for (let i = N - 2; i >= 0; i--) gy[i] = Math.min(Math.max(gy[i], gy[i + 1] - step), gy[i + 1] + step);
    // (at its ends the place's own ground; over water none, easing back over 24 m either side)
    const endA = ((ends[0] && ends[0].out) || 6) + 10, endB = ((ends[1] && ends[1].out) || 6) + 10, L = cum[N - 1];
    for (let i = 0; i < N; i++) { gy[i] = Math.min(Math.max(gy[i], base[i] - PATH_CUT), base[i] + PATH_FILL); gk[i] = wet[i] ? 0 : smooth(endA - 6, endA + 10, cum[i]) * smooth(endB - 6, endB + 10, L - cum[i]); }
    const k0 = gk.slice();
    for (let i = 0; i < N; i++) { let m = 1; for (let j = Math.max(0, i - 6); j <= Math.min(N - 1, i + 6); j++) m = Math.min(m, k0[j] + Math.abs(j - i) / 6); gk[i] = Math.min(k0[i], m); }
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, px[i]); x1 = Math.max(x1, px[i]); z0 = Math.min(z0, pz[i]); z1 = Math.max(z1, pz[i]); }
  return { id, key: id, a, b, len: cum[N - 1], ux, uz, px, pz, cum, gy, gk, bb: [x0, z0, x1, z1], inner: !!inner, fell: !inner && !found }; // (`fell`: no way was found, and it runs straight)
}
// (kept until the land in the band about it changes; and found again should a place at its end have moved)
const runs = boxCache(), RUN_PAD = 1500;
function runBetween(p, q) {
  const a0 = p.id < q.id ? p : q, b0 = a0 === p ? q : p, key = a0.key + '|' + b0.key, a = doorOf(a0, b0), b = doorOf(b0, a0), was = runs.get(key);
  if (was && Math.abs(was.a.x - a.x) + Math.abs(was.a.z - a.z) + Math.abs(was.b.x - b.x) + Math.abs(was.b.z - b.z) < 0.01) return was;
  const busy = pathBusy; pathBusy = true;
  try { const r = makeRun(a0.id + '|' + b0.id, a, b, false, [a, b]); r.key = key; noted('run', key, 0, 0, journal && Object.assign({}, r, { a: endOf(r.a), b: endOf(r.b) })); return runs.set(key, r, r.bb, RUN_PAD); } finally { pathBusy = busy; }
}
const rings = boxCache();
function ringRun(p) {
  const known = rings.get(p.key); if (known && known.a.x === p.x && known.a.z === p.z) return known;
  const R = p.ring, n = 4 * Math.max(3, Math.ceil((TAU * R) / GRID / 4)), px = [], pz = [], cum = [], a0 = angAt(p.x, p.z);
  for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * TAU; px.push(p.x + Math.cos(a) * R); pz.push(p.z + Math.sin(a) * R); cum.push((i / n) * TAU * R); }
  const r = { id: 'ring:' + p.id, key: 'ring:' + p.key, a: p, b: p, len: TAU * R, ux: 0, uz: 0, px, pz, cum, gy: new Float32Array(n + 1), gk: new Float32Array(n + 1), bb: [p.x - R, p.z - R, p.x + R, p.z + R], inner: true, ring: true };
  return rings.set(p.key, r, r.bb, RUN_PAD);
}
function innerRun(p, w, k, way) {
  const a = { id: p.id + '~' + w + k, x: way[k].x, z: way[k].z }, b = { id: p.id + '~' + w + (k + 1), x: way[k + 1].x, z: way[k + 1].z }, key = p.key + '~' + w + k, was = runs.get(key);
  if (was && was.a.x === a.x && was.a.z === a.z && was.b.x === b.x && was.b.z === b.z) return was;
  const r = makeRun(a.id + '|' + b.id, a, b, true, []); r.key = key; return runs.set(key, r, r.bb, RUN_PAD);
}


// ── Journeys (features/journey.js) ─────────────────────────────
// The owner, 2026-12-03: "travel from one waypoint to another or harbour ... instead of teleporting player can now go
// through walkable path with cinematic camera movement ... with skate". The way is the network's own paths: the places
// it passes are found over the network by their straight distances (a path's run is worked out only for those taken),
// then their paths are joined, with a short way of its own from where you stand onto the network, and from the network
// to a camp.
/** How much a way between two places climbs (m), from the land along the straight line between them: up only, either way round. */
const climbs = new Map();
onRefold(() => climbs.clear());
function climbOf(p, q) {
  const key = p.key < q.key ? p.key + '|' + q.key : q.key + '|' + p.key;
  if (climbs.has(key)) return climbs.get(key);
  const n = Math.max(4, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 60));
  let up = 0, dn = 0, last = rawHeight(p.x, p.z);
  for (let i = 1; i <= n; i++) { const h = rawHeight(p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n); if (h > last) up += h - last; else dn += last - h; last = h; }
  const c = Math.max(up, dn); climbs.set(key, c); return c;
}
/** A short way of its own (a found run: no river crossed, the land not shaped), or straight. */
function legBetween(id, a, b) {
  const was = pathBusy; pathBusy = true;
  try {
    const r = Math.hypot(b.x - a.x, b.z - a.z) > 30 ? makeRun(id, a, b, false, [null, null], true) : null;
    if (r) return r.px.map((x, i) => [x, r.pz[i]]);
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / GRID)), out = [];
    for (let i = 0; i <= n; i++) out.push([a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n]);
    return out;
  } finally { pathBusy = was; }
}
const runPts = (r, rev) => { const out = r.px.map((x, i) => [x, r.pz[i]]); return rev ? out.reverse() : out; };
/**
 * From anywhere on a heart's ground to one of its doors by its own paths: onto the nearest of them (whatever point of it),
 * along it to whichever of its ends is the shorter way on, then on by its paths (innerWay); else a way found over the land.
 */
function fromHeart(sx, sz, door) {
  let best = null, bd = 60;
  for (const r of trailsNear(sx, sz, 80)) { if (!r.inner || r.ring) continue; for (let i = 0; i < r.px.length; i++) { const d = Math.hypot(r.px[i] - sx, r.pz[i] - sz); if (d < bd) { bd = d; best = { r, i }; } } }
  if (best) {
    const { r, i } = best, pts = runPts(r, false);
    let way = null, wl = Infinity;
    for (const part of [pts.slice(0, i + 1).reverse(), pts.slice(i)]) {
      const e = part[part.length - 1], rest = Math.hypot(e[0] - door.x, e[1] - door.z) < 3 ? [e, [door.x, door.z]] : innerWay(e, [door.x, door.z]);
      if (!rest) continue;
      const all = part.concat(rest); let l = 0; for (let k = 1; k < all.length; k++) l += Math.hypot(all[k][0] - all[k - 1][0], all[k][1] - all[k - 1][1]);
      if (l < wl) { wl = l; way = all; }
    }
    if (way) return [[sx, sz]].concat(way);
  }
  return innerWay([sx, sz], [door.x, door.z]) || legBetween('journey:on', { id: 'journey:me', x: sx, z: sz }, door);
}
/**
 * From one door of a place to another by its own paths (a heart's: front, seat and back are joined by trails of their
 * own, `inner`), or null: the lengths of path about it joined end to end, and the shortest way over them.
 */
function innerWay(l, f) {
  const mx = (l[0] + f[0]) / 2, mz = (l[1] + f[1]) / 2, R = Math.hypot(f[0] - l[0], f[1] - l[1]) / 2 + 60;
  const runs = trailsNear(mx, mz, R).filter((r) => r.inner), ends = [];
  if (!runs.length) return null;
  // (an end of a length of path is one node with every other end within 3 m of it)
  const nodeOf = (x, z) => { let k = ends.findIndex((e) => Math.hypot(e.x - x, e.z - z) < 3); if (k < 0) { k = ends.length; ends.push({ x, z, out: [] }); } return k; };
  for (const r of runs) { const n = r.px.length - 1, a = nodeOf(r.px[0], r.pz[0]), b = nodeOf(r.px[n], r.pz[n]); ends[a].out.push({ to: b, r, rev: false }); ends[b].out.push({ to: a, r, rev: true }); }
  const near = (p) => { let k = -1, d = 25; ends.forEach((e, i) => { const q = Math.hypot(e.x - p[0], e.z - p[1]); if (q < d) { d = q; k = i; } }); return k; };
  const A = near(l), B = near(f);
  if (A < 0 || B < 0) return null;
  const dist = ends.map(() => Infinity), via = ends.map(() => null), done = new Set();
  dist[A] = 0;
  for (;;) {
    let u = -1; dist.forEach((d, i) => { if (!done.has(i) && d < Infinity && (u < 0 || d < dist[u])) u = i; });
    if (u < 0 || u === B) break;
    done.add(u);
    for (const e of ends[u].out) { const d = dist[u] + e.r.len; if (d < dist[e.to]) { dist[e.to] = d; via[e.to] = { from: u, e }; } }
  }
  if (dist[B] === Infinity) return null;
  const out = [];
  for (let u = B; via[u]; u = via[u].from) out.unshift(runPts(via[u].e.r, via[u].e.rev));
  return [l].concat(...out, [f]);
}
/**
 * The way a journey takes from a spot to a place you can travel to (`to`: `{ id, kind, x, z, ax, az }`, as
 * features/waypoints.js travelPoints has them). A generator: each `yield` follows a step that may take some
 * milliseconds (a path worked out), so the work can be spread over frames. Its value at the end: `{ pts: [[x, z], ...]
 * about every 4 m, len, passes: [{ x, z, name, kind }] the places on the way }`, or null when there is no way over
 * the land (across the sea, or off the network).
 */
export function* journeyWay(sx, sz, to) {
  if (!sitesReady) return null;
  const end = { x: to.ax ?? to.x, z: to.az ?? to.z };
  // where it leaves the network at the far end: the place itself, or the place nearest a camp
  let goal = null;
  if (to.kind === 'waystone' || to.kind === 'home') {
    goal = nodesNear(to.x, to.z, 400).find((q) => q.id === to.id) || null;
  } else {
    let bd = Infinity;
    for (const q of nodesNear(end.x, end.z, PATH_MAX)) { const d = Math.hypot(q.x - end.x, q.z - end.z); if (d < bd && !overSea(q, end)) { bd = d; goal = q; } }
  }
  if (!goal) return null;
  // the places it passes: a search over the network, from the ends of the trail you are on
  const me = { x: sx, z: sz }, byId = new Map(), g = new Map(), from = new Map(), heap = [], hd = (q) => Math.hypot(q.x - goal.x, q.z - goal.z);
  const seed = (q, c) => { byId.set(q.id, q); if (c < (g.get(q.id) ?? Infinity)) { g.set(q.id, c); heapPush(heap, c + hd(q), q.id); return true; } return false; };
  // (the owner: "every waypoint is connected through trails": you set off along the trail you are on, or the nearest
  // one, to the place at one end of it or the other, never across the land to a place)
  const onto = new Map();
  let best = null, bd = 300;
  for (const r of trailsNear(sx, sz, 300)) {
    if (r.inner) continue;
    for (let i = 0; i < r.px.length; i += 2) { const d = Math.hypot(r.px[i] - sx, r.pz[i] - sz); if (d < bd) { bd = d; best = { r, i }; } }
  }
  yield;
  // (on a heart's ground you set off by its own paths, to whichever of its doors the way leaves by: the owner found a
  // journey from a heart going straight over the mountain to the nearest trail)
  const ht = heartAt(sx, sz, 8), hn = ht ? nodesNear(ht.x, ht.z, 300).find((n) => n.site === ht) : null;
  if (hn) { seed(hn, 0); onto.set(hn.id, 'heart'); }
  else if (best) {
    // (onto the nearest trail; from further than a step or two off it, by a way found over the land, not straight)
    const { r, i } = best, pts = runPts(r, false), along = r.cum[i];
    const lead = bd > 10 ? legBetween('journey:to', { id: 'journey:me', x: sx, z: sz }, { id: 'journey:at', x: r.px[i], z: r.pz[i] }) : [[sx, sz]];
    for (const [end, part, far] of [[r.a, pts.slice(0, i + 1).reverse(), along], [r.b, pts.slice(i), r.len - along]]) {
      const q = nodesNear(end.x, end.z, 400).find((n) => n.id === end.id);
      let up = 0, dn = 0; for (let k = 5; k < part.length; k += 5) { const d = rawHeight(part[k][0], part[k][1]) - rawHeight(part[k - 5][0], part[k - 5][1]); if (d > 0) up += d; else dn -= d; } // (its climb, as for the way on: climbOf)
      if (q && seed(q, bd * 4 + far + Math.max(up, dn) * 12)) onto.set(q.id, lead.concat(part));
    }
  }
  if (!onto.size) { let about = nodesNear(sx, sz, 700); if (!about.length) about = nodesNear(sx, sz, PATH_MAX); for (const q of about) if (!overSea(me, q)) seed(q, Math.hypot(q.x - sx, q.z - sz) * 4); }
  let found = false, n = 0;
  while (heap.length) {
    const [, id] = heapPop(heap), q = byId.get(id);
    if (id === goal.id) { found = true; break; }
    if (++n > 3000) break;
    if (n % 12 === 0) yield;
    for (const w of linksOf(q)) {
      const c = g.get(id) + Math.hypot(w.x - q.x, w.z - q.z) * 1.1 + climbOf(q, w) * 12; // (and every metre climbed on the way costs as much as 12 along: a journey keeps low, round a summit rather than over its cairn)
      if (c < (g.get(w.id) ?? Infinity)) { g.set(w.id, c); from.set(w.id, id); byId.set(w.id, w); heapPush(heap, c + hd(w), w.id); }
    }
  }
  if (!found) return null;
  const chain = [];
  for (let id = goal.id; id !== undefined; id = from.get(id)) chain.push(byId.get(id));
  chain.reverse();
  // the paths: onto the network, along it place by place, and off it
  const parts = [], joins = []; // (joins[k]: the place where part k meets the one before it)
  const first = chain[0], next = chain[1] || end;
  const on = onto.get(first.id), door = doorOf(first, next);
  parts.push(on === 'heart' ? fromHeart(sx, sz, door) : on || legBetween('journey:on', { id: 'journey:me', x: sx, z: sz }, door)); yield;
  joins.push(null);
  for (let i = 0; i + 1 < chain.length; i++) {
    const p = chain[i], q = chain[i + 1], r = runBetween(p, q);
    parts.push(runPts(r, r.a.id !== p.id)); joins.push(p); yield;
  }
  if (to.kind === 'camp') { parts.push(legBetween('journey:off', doorOf(goal, end), { id: 'journey:camp', x: end.x, z: end.z })); joins.push(goal); yield; }
  else if (goal.ring && !goal.site) {
    // (to a waystone: off its trail onto its ring, and round to the side you arrive at, facing it)
    const lastPart = parts[parts.length - 1], q = lastPart[lastPart.length - 1], a0 = Math.atan2(q[1] - goal.z, q[0] - goal.x), want = Math.atan2((to.az ?? goal.z) - goal.z, (to.ax ?? goal.x) - goal.x);
    let da = want - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
    const n = Math.max(1, Math.ceil(Math.abs(da) * goal.ring / GRID)), arc = [];
    for (let k = 1; k <= n; k++) arc.push([goal.x + Math.cos(a0 + da * k / n) * goal.ring, goal.z + Math.sin(a0 + da * k / n) * goal.ring]);
    parts.push(arc); joins.push(null);
  }
  // joined (straight across a place's own ground, door to door), then every 4 m
  const raw = [];
  for (let pi = 0; pi < parts.length; pi++) {
    const part = parts[pi], at = joins[pi];
    // (where one trail ends at a place's door and the next leaves by another, as at a heart's front and back: through it
    // by its own paths, or else a way found round its ground; not straight over its terraces)
    const l = raw[raw.length - 1], f = part[0];
    if (l && at && at.ring && !at.site && Math.hypot(f[0] - l[0], f[1] - l[1]) > 0.5) {
      // (round the place's ring, the shorter way)
      const a0 = Math.atan2(l[1] - at.z, l[0] - at.x); let da = Math.atan2(f[1] - at.z, f[0] - at.x) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
      const n = Math.max(1, Math.ceil(Math.abs(da) * at.ring / GRID));
      for (let k = 1; k < n; k++) raw.push([at.x + Math.cos(a0 + da * k / n) * at.ring, at.z + Math.sin(a0 + da * k / n) * at.ring]);
    } else if (l && Math.hypot(f[0] - l[0], f[1] - l[1]) > 20) { for (const p of innerWay(l, f) || legBetween('journey:round', { id: 'journey:r0', x: l[0], z: l[1] }, { id: 'journey:r1', x: f[0], z: f[1] })) raw.push(p); yield; }
    for (const p of part) { const q = raw[raw.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5) raw.push(p); }
  }
  const pts = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const [x0, z0] = raw[i - 1], [x1, z1] = raw[i], m = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / GRID));
    for (let k = 1; k <= m; k++) pts.push([x0 + (x1 - x0) * k / m, z0 + (z1 - z0) * k / m]);
  }
  // (smoothed only a little, so it keeps to the trail: the trails are smoothed already, and a journey slows for their bends)
  { const c = pts.map((p) => p.slice()); for (let i = 1; i < pts.length - 1; i++) { pts[i][0] = (c[i - 1][0] + 2 * c[i][0] + c[i + 1][0]) / 4; pts[i][1] = (c[i - 1][1] + 2 * c[i][1] + c[i + 1][1]) / 4; } }
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const passes = chain.map((q) => ({ x: q.x, z: q.z, name: q.name || (q.at && q.at.name) || '', kind: q.kind || q.id.split(':')[0] }));
  return { pts, len, passes };
}
/** The paths that pass near a cell (each a run: see makeRun), worked out once. (All asked again when the sheet is refolded: the paths themselves are kept, so that costs little.) */
const trailCells = new Map();
onRefold(() => { trailCells.clear(); grids.clear(); lastGX = NaN; });
function trailsOfCell(cx, cz) {
  const key = cx + ':' + cz;
  if (trailCells.has(key)) return trailCells.get(key);
  const x0 = cx * TRAIL_CELL, z0 = cz * TRAIL_CELL, x1 = x0 + TRAIL_CELL, z1 = z0 + TRAIL_CELL, mx = x0 + TRAIL_CELL / 2, mz = z0 + TRAIL_CELL / 2;
  const meets = (bb, pad) => bb[2] >= x0 - pad && bb[0] <= x1 + pad && bb[3] >= z0 - pad && bb[1] <= z1 + pad;
  const ps = nodesNear(mx, mz, PATH_MAX / 2 + TRAIL_CELL + 260), segs = [], seen = new Set();
  for (const p of ps) for (const q of linksOf(p)) {
    const pair = p.key < q.key ? p.key + '|' + q.key : q.key + '|' + p.key;
    if (seen.has(pair)) continue;
    seen.add(pair);
    // (the straight way first: a path is pushed at most a few hundred metres from it)
    if (!meets([Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z)], 300)) continue;
    const r = runBetween(p, q);
    if (meets(r.bb, GR + 4)) segs.push(r);
  }
  // (the path round a place, where its trails end: see ringOf)
  for (const p of ps) if (p.ring && !p.site) { const r = ringRun(p); if (meets(r.bb, GR + 4)) segs.push(r); }
  // (a heart's own path: short lengths, trails like the others but with no signposts and the land left as it is: `inner`)
  for (const p of ps) if (p.site) heartLayout(p.site).ways.concat(heartSeat(p.site).ways).forEach((way, w) => {
    for (let k = 0; k < way.length - 1; k++) { const r = innerRun(p, w, k, way); if (meets(r.bb, GR + 4)) segs.push(r); }
  });
  trailCells.set(key, segs);
  return segs;
}

// the grid per cell: at every GRID metres, which length of path (4 m, from the runs' points) is nearest within GR, or none.
// A look measures the spot against the lengths named at the four corners about it: exact, whatever the grid's size.
const grids = new Map(), NONE = 65535;
let lastG = null, lastGX = NaN, lastGZ = NaN; // (the one last asked for: every height asks)
function gridOf(cx, cz) {
  if (cx === lastGX && cz === lastGZ) return lastG;
  const key = cx + ':' + cz;
  if (grids.has(key)) { const g = grids.get(key); grids.delete(key); grids.set(key, g); lastG = g; lastGX = cx; lastGZ = cz; return g; }
  const was = pathBusy; pathBusy = true;
  let g = null;
  try {
    const segs = trailsOfCell(cx, cz), x0 = cx * TRAIL_CELL, z0 = cz * TRAIL_CELL;
    if (segs.length) {
      // the lengths near the cell, each [ax, az, bx, bz (all from the cell's corner), grade at a, grade at b, shaping at a, shaping at b]
      const L = [], W = []; // (W: for each length, which trail and how far along it, to tell another stretch of the way from this one)
      segs.forEach((s, w) => {
        let along = 0;
        for (let i = 0; i < s.px.length - 1; i++) {
          const ax = s.px[i], az = s.pz[i], bx = s.px[i + 1], bz = s.pz[i + 1];
          const at = along; along += Math.hypot(bx - ax, bz - az);
          if (Math.max(ax, bx) < x0 - GR || Math.min(ax, bx) > x0 + TRAIL_CELL + GR || Math.max(az, bz) < z0 - GR || Math.min(az, bz) > z0 + TRAIL_CELL + GR) continue;
          L.push(ax - x0, az - z0, bx - x0, bz - z0, s.gy[i], s.gy[i + 1], s.gk[i], s.gk[i + 1]); W.push(w, at);
        }
      });
      const n = L.length / 8;
      if (n && n < NONE) {
        // each point of the grid keeps the nearest length, and the nearest of any other stretch of the way: where two legs
        // of a zigzag pass close, a point between them knowing only one, the land beside the other was shaped down (or up)
        // to it, a pit 5 m deep in a mountain trail (the owner, 2026-12-04: "yes fix the pit")
        g = { P: new Float32Array(L), I: new Uint16Array(GN * GN).fill(NONE), I2: new Uint16Array(GN * GN).fill(NONE) };
        const best = new Float32Array(GN * GN).fill(GR), best2 = new Float32Array(GN * GN).fill(GR);
        const sameStretch = (q, r) => W[q * 2] === W[r * 2] && Math.abs(W[q * 2 + 1] - W[r * 2 + 1]) < 30;
        for (let q = 0; q < n; q++) {
          const ax = L[q * 8], az = L[q * 8 + 1], bx = L[q * 8 + 2], bz = L[q * 8 + 3], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-6;
          const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - GR) / GRID)), i1 = Math.min(GN - 1, Math.ceil((Math.max(ax, bx) + GR) / GRID));
          const j0 = Math.max(0, Math.floor((Math.min(az, bz) - GR) / GRID)), j1 = Math.min(GN - 1, Math.ceil((Math.max(az, bz) + GR) / GRID));
          for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
            const x = ii * GRID, z = j * GRID, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t), o = j * GN + ii;
            if (d < best[o]) {
              const was = g.I[o];
              if (was !== NONE && !sameStretch(was, q)) { best2[o] = best[o]; g.I2[o] = was; }
              else if (g.I2[o] !== NONE && sameStretch(g.I2[o], q)) { best2[o] = GR; g.I2[o] = NONE; }
              best[o] = d; g.I[o] = q;
            } else if (d < best2[o] && !sameStretch(g.I[o], q)) { best2[o] = d; g.I2[o] = q; }
          }
        }
      }
    }
  } finally { pathBusy = was; }
  grids.set(key, g); noted('grid', cx, cz, 0, g);
  if (grids.size > GRID_KEEP) grids.delete(grids.keys().next().value);
  lastG = g; lastGX = cx; lastGZ = cz;
  return g;
}
/** The nearest path at a spot: `d` how far (m), `y` its grade's height, `k` how much the land is shaped to it. False if none within GR. */
const G = { d: 0, y: 0, k: 0 };
/** How far a spot is from the middle of the nearest trail (m), or Infinity beyond 24 m (a look-up, as trailAt is). */
export function trailDist(x, z) { return sitesReady && pathGridAt(x, z) ? G.d : Infinity; }
let trackless = false;
/** The land without its trails, for as long as this is on: a tile many kilometres off is laid without them (world/tilefill.js), for finding a trail takes ten times as long as all the rest. */
export const withoutTrails = (on) => { trackless = on; };
function pathGridAt(x, z) {
  if (trackless) return false;
  const cx = Math.floor(x / TRAIL_CELL), cz = Math.floor(z / TRAIL_CELL), g = gridOf(cx, cz);
  if (!g) return false;
  x -= cx * TRAIL_CELL; z -= cz * TRAIL_CELL;
  const i = Math.min(GN - 2, Math.floor(x / GRID)), j = Math.min(GN - 2, Math.floor(z / GRID)), o = j * GN + i;
  const P = g.P;
  let bd = Infinity, n = 0;
  const take = (oo) => {
    for (const q of [g.I[oo], g.I2[oo]]) {
      if (q === NONE || n >= CQ.length) continue;
      let dup = false; for (let m = 0; m < n; m++) if (CQ[m] === q) dup = true;
      if (dup) continue;
      const ax = P[q * 8], az = P[q * 8 + 1], dx = P[q * 8 + 2] - ax, dz = P[q * 8 + 3] - az, l2 = dx * dx + dz * dz || 1e-6, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      CQ[n] = q; CD[n] = d; CT[n] = t; n++;
      if (d < bd) bd = d;
    }
  };
  take(o); take(o + 1); take(o + GN); take(o + GN + 1);
  if (!n || bd >= GR) return false;
  // (two stretches of the way within a few metres as near: look wider, the grid points about these four too, so that
  // none of them is in the blend at one spot and gone from it at the next, a step in the ground)
  let near = 0; for (let m = 0; m < n; m++) if (CD[m] - bd < BLEND) near++;
  if (near > 1) for (let jj = Math.max(0, j - 1); jj <= Math.min(GN - 1, j + 2); jj++) for (let ii = Math.max(0, i - 1); ii <= Math.min(GN - 1, i + 2); ii++) if (ii < i || ii > i + 1 || jj < j || jj > j + 1) take(jj * GN + ii);
  // the height the land is shaped to: the nearest length's, blended with any other within a few metres as near (two
  // trails run in one corridor, each graded its own way: taking whichever was a hair nearer, the ground had stepped 5 m
  // between them, the owner's pit; blended, it passes from one to the other smoothly)
  let wy = 0, wk = 0, ws = 0;
  for (let m = 0; m < n; m++) {
    const u = 1 - (CD[m] - bd) / BLEND; if (u <= 0) continue;
    const w = u * u, q = CQ[m], t = CT[m];
    wy += w * (P[q * 8 + 4] + (P[q * 8 + 5] - P[q * 8 + 4]) * t); wk += w * (P[q * 8 + 6] + (P[q * 8 + 7] - P[q * 8 + 6]) * t); ws += w;
  }
  G.d = bd; G.y = wy / ws; G.k = wk / ws;
  return true;
}
const CQ = new Int32Array(32), CD = new Float32Array(32), CT = new Float32Array(32), BLEND = 4;
/** How much a spot is on a trail (0 off it .. 1 in its middle). */
export function trailAt(x, z) {
  if (!sitesReady || !pathGridAt(x, z)) return 0;
  const w = 1 - smooth(TRAIL_W * 0.55, TRAIL_W * 1.6, G.d);
  if (w > 0 && lakeAt(x, z).t(x, z) < 1.35) return 0; // (not through a lake, nor its shore)
  return w;
}
/** The land shaped to the paths (see "Paths"): the height before them, eased toward the nearest path's grade. */
function pathShaped(x, z, h) {
  if (pathBusy || !pathGridAt(x, z) || G.k <= 0) return h;
  const lt = lakeAt(x, z).t(x, z); if (lt < 1.7) return h; // (a lake's own ground, its bowl, shore and path, is as the seed gave it: the banks of a path beside it reached onto it)
  const bank = 2.5 + 1.6 * Math.abs(G.y - h), w = G.k * (1 - smooth(TRAIL_W * 0.7, TRAIL_W * 0.7 + bank, G.d)) * smooth(1.7, 1.9, lt);
  return w > 0 ? h + (G.y - h) * w : h;
}
/** The trails that pass within about `r` metres of a spot (each: `id`, `len`, and its ends `a`, `b`). */
export function trailsNear(x, z, r) {
  const segs = new Map();
  if (!sitesReady) return [];
  for (let cz = Math.floor((z - r) / TRAIL_CELL); cz <= Math.floor((z + r) / TRAIL_CELL); cz++) for (let cx = Math.floor((x - r) / TRAIL_CELL); cx <= Math.floor((x + r) / TRAIL_CELL); cx++) for (const s of trailsOfCell(cx, cz)) segs.set(s.key, s);
  return [...segs.values()];
}
/** The point `t` (0..1) of the way along a trail. */
export const trailPoint = (s, t) => {
  const want = Math.max(0, Math.min(1, t)) * s.len, c = s.cum;
  let lo = 0, hi = c.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= want) lo = m; else hi = m; }
  const u = c[hi] > c[lo] ? (want - c[lo]) / (c[hi] - c[lo]) : 0;
  return { x: s.px[lo] + (s.px[hi] - s.px[lo]) * u, z: s.pz[lo] + (s.pz[hi] - s.pz[lo]) * u };
};
/** The trails leaving places near a spot, each with the place at its far end (and where a signpost stood, 6 m out: the owner had them taken away, 2026-12-05). */
export function trailEndsNear(x, z, r) {
  const out = [];
  for (const s of trailsNear(x, z, r)) for (const [from, to, dir] of [[s.a, s.b, 1], [s.b, s.a, -1]]) {
    if (s.inner || Math.hypot(from.x - x, from.z - z) > r) continue;
    const off = (from.out || 8) + 6, t = dir > 0 ? off / s.len : 1 - off / s.len, p = trailPoint(s, t), q = trailPoint(s, t + 2 * dir / s.len), dx = q.x - p.x, dz = q.z - p.z, dl = Math.hypot(dx, dz) || 1;
    out.push({ id: s.id + ':' + dir, x: p.x + (dz / dl) * 2.4, z: p.z - (dx / dl) * 2.4, toward: Math.atan2(dx, dz), to, far: Math.round(s.len) });
  }
  return out;
}
// ── Rivers ─────────────────────────────────────────────────────
// Rivers run downhill from springs in the hills to a lake or the sea. The land is ruled into cells
// of RIVER_CELL metres; a cell may hold a spring (fixed by the seed), on high ground. From it the
// water is traced down the slope of the land (before any river), step by step, carrying on a little
// in the way it was going so it rolls through small hollows instead of stopping; a river is kept
// only if it reaches a lake or the sea within RIVER_MAX metres, and only if it keeps off the home
// neighbourhood, the shrines' and buildings' ground, the volcano, and the settled lakes.
// Its water level never rises on the way down (where the land rises ahead it is cut through, up to
// RIVER_CUT metres; deeper than that, the river is not kept). Every river is worked out from its own
// cell alone, so it is the same whichever way you come; each is kept once worked out, and the
// stretches of it are filed by 32 m squares so the ground can find the river beside it quickly.
const RIVER_CELL = 840, RIVER_STEP = 6, RIVER_MAX = 2000, RIVER_HOME = 450, RIVER_CUT = 9;
/** Below the land along its middle, the water (m); how deep the water is in the middle; how steeply the banks rise from the water's edge. */
export const RIVER_SINK = 0.15, RIVER_DEPTH = 0.35, RIVER_BANK = 0.35;
const RIVER_IDX = 32, RIVER_PAD = 26, RIVER_SPAN = Math.ceil((RIVER_MAX + RIVER_CELL) / RIVER_CELL);
/** How wide a river is `along` metres from its spring (the owner, 2026-11-28: "I want wide rivers and waterfalls"): a rill at the spring, a wide river (20 m) by the time it has run half a kilometre. It was 2.4 m to 5.8 m, over 1.6 km. */
export const riverWidth = (along) => 2.4 + 17.6 * smooth(20, 500, along);
/** How much wider or narrower a river runs for the rain of the land it rises in (step 6, WORLD_GEN 6): a river from wet country carries more water; one from dry country less (0.7 .. 1.3). */
/**
 * The rare places (docs/beauty-and-discovery.md step 6, WORLD_GEN 6): the land is ruled into cells RARE_CELL wide, and
 * about one in six holds a rare valley (on land), round a point near its middle, RARE_R across: 'golden' (the sun held
 * low there at any hour of the day: the owner's "a rare place may hold the sun low"), 'misty' (mist and haze lie thick
 * there at every hour) or 'autumn' (the leaves turned for good: a place that keeps its season, never one that turns).
 * None within RARE_HOME of the home lake. Returns the nearest one's kind, its strength k here (1 inside, 0 outside,
 * easing over the last 150 m), and its middle; kind null and k 0 where there is none.
 */
export const RARE_CELL = 1680, RARE_R = 420, RARE_HOME = 1000, RARE_KINDS = ['golden', 'misty', 'autumn'];
const rareCells = cellCache(1680, 4000, 100), NO_RARE = { kind: null, k: 0, x: 0, z: 0, name: '' };
// (each rare valley's name, by rule from its square: step 5's name card and journal)
const RARE_NAMES = { golden: ['Golden Vale', 'Amber Dale', 'Sunset Combe', 'Honey Vale', 'Lantern Dale', 'Evenlight Vale'], misty: ['Misty Hollow', 'Veiled Mere', 'Fogwater Vale', 'Greymist Dale', 'Whisper Hollow', 'Cloudfold'], autumn: ['Ember Vale', 'Russet Dale', 'Maple Hollow', 'Copper Combe', 'Rowan Dale', 'Goldleaf Vale'] };
function rareOfCell(cx, cz) {
  const known = rareCells.get(cx, cz); if (known !== undefined) return known;
  const c = cellOf(cx, cz, RARE_CELL); let r = null;
  if (hash(c.a * 31 + WORLD.seed, c.b * 17 + 0x5A) < 0.17) for (let t = 0; t < 4 && !r; t++) { // (on land: of four spots in the cell's middle, the first above the sea)
    const { x, z } = c.at(0.25 + 0.5 * hash(c.a * 7 - 3 + t * 101, c.b * 5 + WORLD.seed), 0.25 + 0.5 * hash(c.a * 11 + WORLD.seed, c.b * 13 - 9 + t * 97));
    if (Math.hypot(x - HOME.x, z - HOME.z) > RARE_HOME && seaAt(x, z) < 0.02 && rawHeight(x, z) > 2) { const kind = RARE_KINDS[Math.floor(hash(c.a * 3 + 1, c.b * 19 + WORLD.seed) * 3) % 3], names = RARE_NAMES[kind]; r = { kind, x, z, id: c.id, cx, cz, name: names[Math.floor(hash(c.a * 5 + 2, c.b * 7 - 1) * names.length) % names.length] }; }
  }
  return rareCells.set(cx, cz, r);
}
export function rareAt(x, z) {
  const cx = Math.floor(x / RARE_CELL), cz = Math.floor(z / RARE_CELL);
  let best = NO_RARE, bk = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const r = rareOfCell(cx + dx, cz + dz);
    if (!r) continue;
    const k = 1 - smooth(RARE_R - 150, RARE_R, Math.hypot(x - r.x, z - r.z));
    if (k > bk) { bk = k; best = { kind: r.kind, k, id: r.id, x: r.x, z: r.z, name: r.name }; }
  }
  return best;
}
/** The rare places' middles in a box (for tests, tools and the journal's "heard of"). */
export function rarePlacesNear(x, z, reach) {
  const out = [], n = Math.ceil(reach / RARE_CELL);
  const cx = Math.floor(x / RARE_CELL), cz = Math.floor(z / RARE_CELL);
  for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) { const r = rareOfCell(cx + dx, cz + dz); if (r && Math.hypot(r.x - x, r.z - z) <= reach) out.push(r); }
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}
// ── Lakes in the uplands (docs/beauty-and-discovery.md step 9) ──
// Tarns: hollows in the high ground, with water up to the lowest pass in their rim (world/tarns.js draws them). Each at its own
// level, apart from the lowland lakes (which all lie at level 0): nothing that reads those lakes changes.
export const TARN_GRID = 2.5, TARN_R = 70, TARN_N = Math.round((2 * TARN_R) / TARN_GRID);
const TARN_CELL = 420, TARN_UPLAND = 22, tarnCells = cellCache(420, 4000, 4000);
/**
 * The tarn in a cell of TARN_CELL metres, or null. About half the tarnCells are looked at: of 7 x 7 points over the cell's
 * middle, the one lying deepest below every point 30 m round it (2 m or more), in the uplands (above TARN_UPLAND), clear of
 * the lowland lakes, the sea, rivers, trails and buildings.
 */
function tarnOfCell(cx, cz) {
  const known = tarnCells.get(cx, cz); if (known !== undefined) return known;
  tarnCells.set(cx, cz, null); // (while it is worked out: a look at the trails or the rivers that asks after the clearings again finds none here)
  const c = cellOf(cx, cz, TARN_CELL); let t = null;
  if (hash(c.a * 19 + 3, c.b * 7 - 5) < 0.5) {
    let best = null;
    for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
      const { x, z } = c.at(0.2 + 0.6 * (i / 6), 0.2 + 0.6 * (j / 6)), h = height(x, z);
      if (h < TARN_UPLAND) continue;
      let ring = Infinity; for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; ring = Math.min(ring, height(x + Math.cos(a) * 30, z + Math.sin(a) * 30)); }
      if (ring - h > 2 && (!best || ring - h > best.deep)) best = { x, z, h, deep: ring - h };
    }
    if (best && lakeT(best.x, best.z) > 3 && seaAt(best.x, best.z) < 0.01 && trailDist(best.x, best.z) > 12 && !siteAt(best.x, best.z, 40) && !riverNear(best.x, best.z)) t = fillTarn(c, best);
    if (t) t.key = cx + ':' + cz;
  }
  return tarnCells.set(cx, cz, t);
}
/** Would water here cover a trail, a building's ground, a river, or home? */
const drowns = (x, z) => { if (trailDist(x, z) < 4 || siteAt(x, z, -1) || Math.hypot(x - HOME.x, z - HOME.z) < 320) return true; const r = riverNear(x, z); return !!r && r.d < r.w / 2 + 3; };
/**
 * The water in a hollow, on a grid of TARN_GRID metres about its floor. As on Earth it rises to the lowest pass there is, and that is where it runs out (`full`, and `way`: from
 * the last of the water over the pass and on down, x, z, x, z ...). Where the pass lies beyond the grid, or the water up there would cover what must stay dry, it stands
 * lower, 5 m over the floor at the most, and nothing runs out of it.
 */
function fillTarn(c, b) {
  const G = TARN_GRID, N = TARN_N, x0 = b.x - TARN_R, z0 = b.z - TARN_R, X = (o) => x0 + ((o % N) + 0.5) * G, Z = (o) => z0 + (Math.floor(o / N) + 0.5) * G, H = new Float32Array(N * N);
  for (let o = 0; o < N * N; o++) H[o] = even(height(X(o), Z(o)));
  // the lowest way out: the ground is taken in the order of its height, from the floor on, till the grid's edge is reached. The highest spot on that way is the pass, and what was taken before it lies under water
  const m = N / 2, start = [m * N + m, m * N + m - 1, m * N - N + m, m * N - N + m - 1].sort((p, q) => H[p] - H[q])[0], from = new Int16Array(N * N).fill(-1), heap = [], taken = [];
  let pass = -Infinity, sill = start, before = 0, out = -1; from[start] = start; heapPush(heap, H[start], start);
  while (out < 0) {
    const o = heapPop(heap)[1], i = o % N; if (H[o] >= pass) { pass = H[o]; sill = o; before = taken.length; } // (as high as the last one, and only now its turn: a hollow lay behind that one, and it is full)
    taken.push(o); if (i === 0 || i === N - 1 || o < N || o >= N * N - N) { out = o; break; }
    for (const p of [o - 1, o + 1, o - N, o + N]) if (from[p] < 0) { from[p] = o; heapPush(heap, H[p], p); }
  }
  let pool = taken.slice(0, before), level = pass + 0.03; const dry = (list) => list.length * G * G >= 60 && !list.some((o, k) => k % 2 === 0 && drowns(X(o), Z(o))), full = H[out] < pass - 0.4 && dry(pool); // (beyond a true pass the ground goes down)
  if (!full) { level = Math.min(pass - 0.12, b.h + 5); const end = taken.findIndex((o) => H[o] >= level); pool = taken.slice(0, end); if (!dry(pool)) return null; }
  const wet = new Uint8Array(N * N); let sx = 0, sz = 0, floor = Infinity; for (const o of pool) { wet[o] = 1; sx += X(o); sz += Z(o); floor = Math.min(floor, H[o]); }
  if (level - floor < 0.6) return null;
  const way = []; if (full) { for (let o = out; ; o = from[o]) { way.unshift(X(o), Z(o)); if (wet[o]) break; } }
  return { id: `tarn:${c.id}`, key: '', x: b.x, z: b.z, floor, level, x0, z0, wet, H, area: pool.length * G * G, mid: { x: sx / pool.length, z: sz / pool.length }, full, pass: { x: X(sill), z: Z(sill) }, way };
}
/** The tarns within `r` of a spot, nearest first. */
export function tarnsNear(x, z, r) {
  const out = [];
  for (let cz = Math.floor((z - r) / TARN_CELL); cz <= Math.floor((z + r) / TARN_CELL); cz++) for (let cx = Math.floor((x - r) / TARN_CELL); cx <= Math.floor((x + r) / TARN_CELL); cx++) {
    const t = tarnOfCell(cx, cz);
    if (t && Math.hypot(t.x - x, t.z - z) < r) out.push(t);
  }
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}
/** Is a spot under a tarn's water (and how deep)? 0 if not. */
export function tarnDepth(x, z) {
  for (const t of tarnsNear(x, z, TARN_R * 1.42)) { // (as far as its grid's corners)
    const i = Math.floor((x - t.x0) / TARN_GRID), j = Math.floor((z - t.z0) / TARN_GRID);
    if (i >= 0 && j >= 0 && i < TARN_N && j < TARN_N && t.wet[j * TARN_N + i]) return Math.max(0, t.level - heightAt(x, z));
  }
  return 0;
}

export const riverFlow = (x, z) => 0.7 + 0.6 * smooth(0.36, 0.64, rainAt(x, z));
/** How deep the water is in its middle, by its width: a rill ankle-deep, a wide river waist-deep (you can still wade it). */
const riverDepth = (w) => RIVER_DEPTH + 0.022 * Math.max(0, w - 2.4);
const riverCells = cellCache(RIVER_CELL, 20000, 2100), riverIdx = new Map(), riverRegions = new Set();
export const rivers = []; // every river worked out so far
// (when the sheet is refolded, the rivers whose land has changed are forgotten with their cells, and what is left is filed anew)
onRefold(() => {
  const left = rivers.filter((r) => (r.heart ? SITE_KINDS.heart.cells.get(Math.floor(r.site.x / SITE_KINDS.heart.cell), Math.floor(r.site.z / SITE_KINDS.heart.cell)) === r.site : riverCells.get(r.cx, r.cz) === r));
  rivers.length = 0; riverIdx.clear(); riverRegions.clear(); left.forEach(fileRiver);
});
const ikey = (i, j) => (i + 1048576) * 2097152 + (j + 1048576);
/** The spring in a cell (`c`: fold.js cellOf), if it has one: the highest of a few spots, on high, dry, open ground. */
function springOf(c) {
  const sd = WORLD.seed | 0;
  if (hash(c.a * 31 + sd, c.b * 17 + 4049) > 0.85) return null;
  let best = null;
  for (let k = 0; k < 4; k++) {
    const { x, z } = c.at(0.2 + 0.6 * hash(c.a * 7 + k * 101 + sd, c.b * 13 + 77), 0.2 + 0.6 * hash(c.a * 11 + 5, c.b * 19 + k * 97 + sd));
    if (Math.hypot(x - HOME.x, z - HOME.z) < RIVER_HOME + 200 || seaAt(x, z) > 0 || lakeAt(x, z).t(x, z) < 2) continue;
    const h = rawHeight(x, z);
    if (h > 10 && (!best || h > best.h)) best = { x, z, h };
  }
  return best;
}
/** Is a spot somewhere a river must not run (see above)? */
function riverBarred(x, z, hw = 0) {
  if (Math.hypot(x - HOME.x, z - HOME.z) < RIVER_HOME + hw) return true;
  if (shrineSiteAt(x, z, PAD_OUT + 8 + hw) || siteAt(x, z, undefined, hw) || volcanoAt(x, z) || heartAt(x, z, 20 + hw)) return true; // (`hw`: half its width, so a wide river keeps its whole breadth off them)
  const L = lakeAt(x, z);
  return !!L.settled && L.t(x, z) < 2.3; // (a settled lake's shore, path and landmarks: kept clear altogether, since where they stand is worked out from the height rivers change)
}
/**
 * Water caught in a hollow at (x, z), ground height g, rises until it spills over the lowest point of
 * the hollow's rim. That way out, found by flooding outward over 10 m squares from the lowest rim up
 * (as water would), as far as lower ground, a lake or the sea, within 300 m: a list of [x, z] from
 * here (`end` set if it ended in a lake or the sea), or null if the hollow is deeper and wider. (The squares
 * lie along the ways `A` and `B`, the spring's cell's own.)
 */
function spillFrom(x, z, g, A, B) {
  const C = 10, Rn = 30, N = 2 * Rn + 1, H = new Float32Array(N * N).fill(NaN), from = new Int32Array(N * N).fill(-2);
  const hp = [], key = [];  // a binary heap of squares by the level the water must reach to get there
  const push = (k, v) => { hp.push(v); key.push(k); let i = hp.length - 1; while (i > 0) { const pi = (i - 1) >> 1; if (hp[pi] <= hp[i]) break; [hp[pi], hp[i]] = [hp[i], hp[pi]]; [key[pi], key[i]] = [key[i], key[pi]]; i = pi; } };
  const pop = () => { const k = key[0], v = hp[0], lv = hp.pop(), lk = key.pop(); if (hp.length) { hp[0] = lv; key[0] = lk; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l] < hp[m]) m = l; if (r < hp.length && hp[r] < hp[m]) m = r; if (m === i) break; [hp[m], hp[i]] = [hp[i], hp[m]]; [key[m], key[i]] = [key[i], key[m]]; i = m; } } return [k, v]; };
  const at = (i, j) => [x + ((i - Rn) * A[0] + (j - Rn) * B[0]) * C, z + ((i - Rn) * A[1] + (j - Rn) * B[1]) * C];
  const c0 = Rn * N + Rn; from[c0] = -1; H[c0] = g; push(c0, g);
  let found = -1, end = null;
  while (hp.length) {
    const [k, lvl] = pop(), i = k % N, j = (k - i) / N, [px, pz] = at(i, j);
    if (k !== c0) {
      if (lakeAt(px, pz).t(px, pz) < 0.95) { found = k; end = 'lake:' + lakeAt(px, pz).id; break; }
      if (H[k] < 0.2 && seaAt(px, pz) > 0.2) { found = k; end = 'sea'; break; }
      if (H[k] < g - 1) { found = k; break; } // (lower ground beyond the rim: downhill from here on)
    }
    if (lvl - g > RIVER_CUT) return null;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj;
      if ((!di && !dj) || ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
      const kk = jj * N + ii;
      if (from[kk] !== -2) continue;
      const [qx, qz] = at(ii, jj);
      H[kk] = rawHeight(qx, qz); from[kk] = k; push(kk, Math.max(lvl, H[kk]));
    }
  }
  if (found < 0) return null;
  const way = [];
  for (let k = found; k >= 0; k = from[k]) { const i = k % N; way.push(at(i, (k - i) / N)); }
  way.reverse();
  way.end = end;
  return way;
}
/**
 * A traced course that comes back beside itself is cut short there. (Where water caught in a hollow found its way out beside its way in, the river
 * made a hairpin: two arms a few metres apart with a cracked wall between them.) From the spring down, each point looks for the last one within a
 * river's breadth or two of it, and if the way there is more than a bow round, the river goes straight across. Then the long steps are parted, so all are about as long.
 */
function straighten(X, Z, flow) {
  const S = [0]; for (let i = 1; i < X.length; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
  const x = [X[0]], z = [Z[0]]; let along = 0;
  for (let i = 0; i < X.length - 1;) {
    const by = 14 + 1.3 * riverWidth(along) * flow; let k = X.length - 1;
    for (; k > i + 1; k--) { const d = Math.hypot(X[k] - X[i], Z[k] - Z[i]); if (d < by && S[k] - S[i] > 2 * d + 14) break; }
    const d = Math.hypot(X[k] - X[i], Z[k] - Z[i]), m = d > RIVER_STEP * 1.4 ? Math.round(d / RIVER_STEP) : 1;
    for (let q = 1; q <= m; q++) { x.push(X[i] + (X[k] - X[i]) * q / m); z.push(Z[i] + (Z[k] - Z[i]) * q / m); }
    along += d; i = k;
  }
  return [x, z];
}
/** Bends sharper than a river's breadth allows are eased, and nothing else: its banks folded over one another. (No more than 19 degrees from one step to the next.) */
function easeBends(X, Z) {
  for (let pass = 0, sharp = true; sharp && pass < 80; pass++) { sharp = false;
    for (let i = 1; i < X.length - 1; i++) {
      const ax = X[i] - X[i - 1], az = Z[i] - Z[i - 1], bx = X[i + 1] - X[i], bz = Z[i + 1] - Z[i];
      if (Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) < 0.33) continue;
      sharp = true; X[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4; Z[i] = (Z[i - 1] + 2 * Z[i] + Z[i + 1]) / 4;
    }
  }
}
/** The river from a cell's spring, or null. (Every look round is along the cell's own ways, `A` and `B`, so it runs the same however its face lies turned.) */
const rfail = () => null; // (why a trace failed is passed for reading the code: 'stuck', 'pit', 'cut' ...)
function traceRiver(cx, cz) {
  const c = cellOf(cx, cz, RIVER_CELL), A = c.ax, B = c.az, src = springOf(c);
  if (!src) return rfail('nospring');
  let x = src.x, z = src.z, dx = 0, dz = 0, end = null, low = Infinity;
  let X = [], Z = [];
  for (let n = 0; n * RIVER_STEP < RIVER_MAX; n++) {
    const L = lakeAt(x, z);
    if (L.t(x, z) < 0.95) { end = 'lake:' + L.id; X.push(x); Z.push(z); break; }
    const g = rawHeight(x, z);
    if (seaAt(x, z) > 0.2 && g < 0.2) { end = 'sea'; X.push(x); Z.push(z); break; }
    X.push(x); Z.push(z);
    low = Math.min(low, g - RIVER_SINK);
    if (g - low > RIVER_CUT) return rfail('cut');
    // downhill, carrying on a little the way it was going (and straight on across the flat)
    const ga = (rawHeight(x + 4 * A[0], z + 4 * A[1]) - g) / 4, gb = (rawHeight(x + 4 * B[0], z + 4 * B[1]) - g) / 4, gx = ga * A[0] + gb * B[0], gz = ga * A[1] + gb * B[1];
    let m = Math.hypot(gx, gz);
    let ux = m > 1e-4 ? -gx / m : dx, uz = m > 1e-4 ? -gz / m : dz;
    if (n > 0) { ux = dx * 0.55 + ux * 0.45; uz = dz * 0.55 + uz * 0.45; }
    m = Math.hypot(ux, uz) || 1; ux /= m; uz /= m;
    // in a hollow (the way on climbs): the water fills it and spills out at its lowest side, so look
    // round, not back, for the lowest ground a few steps on, and go that way (cutting through the rim)
    if (n > 0 && rawHeight(x + ux * RIVER_STEP, z + uz * RIVER_STEP) > g + 0.05) {
      const head = Math.atan2(dz, dx);
      let bh = Infinity;
      for (let k = -6; k <= 6; k++) {
        const a = head + k * 0.29, px = Math.cos(a), pz = Math.sin(a), hh = rawHeight(x + px * 3 * RIVER_STEP, z + pz * 3 * RIVER_STEP);
        if (hh < bh) { bh = hh; ux = px; uz = pz; }
      }
      if (bh > g) { // a hollow wider than that: find where it spills over, and go there
        const way = spillFrom(x, z, g, A, B);
        if (!way) return rfail('pit');
        for (let k = 1; k < way.length; k++) { X.push(way[k][0]); Z.push(way[k][1]); }
        const a = way[way.length - 1], b = way[way.length - 2] || [x, z];
        x = a[0]; z = a[1]; m = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; dx = (a[0] - b[0]) / m; dz = (a[1] - b[1]) / m;
        if (way.end) { end = way.end; break; }
        n += way.length; continue;
      }
    }
    dx = ux; dz = uz;
    x += dx * RIVER_STEP; z += dz * RIVER_STEP;
    // (going round in circles, or stuck: not a river)
    if (n > 40 && Math.hypot(x - X[n - 40], z - Z[n - 40]) < 60) return rfail('stuck');
  }
  if (!end) return rfail('noend'); const flow = riverFlow(X[0], Z[0]); [X, Z] = straighten(X, Z, flow); if (X.length < 25) return rfail('short');
  // smoothed (the trace zigzags), then the water level along it, never rising
  for (let pass = 0; pass < 4; pass++) for (let i = 1; i < X.length - 1; i++) { X[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4; Z[i] = (Z[i - 1] + 2 * Z[i] + Z[i + 1]) / 4; }
  easeBends(X, Z);
  const n = X.length, lv = new Float32Array(n), gr = new Float32Array(n), w = new Float32Array(n), S = new Float32Array(n);
  let lvl = Infinity, along = 0;
  for (let i = 0; i < n; i++) {
    if (riverBarred(X[i], Z[i], riverWidth(along) * flow / 2)) return rfail('barred'); // (every point: a small building's ground could lie between every fourth)
    if (i > 0) along += Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
    // (below the land in its middle, and below both banks, so the water never stands above the ground beside it)
    const g = rawHeight(X[i], Z[i]), a = Math.max(0, i - 1), b = Math.min(X.length - 1, i + 1), tx = X[b] - X[a], tz = Z[b] - Z[a], tl = Math.hypot(tx, tz) || 1, hw = riverWidth(along) * flow / 2 + 0.6;
    const gl = rawHeight(X[i] - tz / tl * hw, Z[i] + tx / tl * hw), gr2 = rawHeight(X[i] + tz / tl * hw, Z[i] - tx / tl * hw);
    lvl = Math.max(0, Math.min(lvl, g - RIVER_SINK, gl - 0.08, gr2 - 0.08));
    if (g - lvl > RIVER_CUT && i < n - 3) return rfail('cut');
    lv[i] = lvl; gr[i] = g; S[i] = along; w[i] = riverWidth(along) * flow;
  }
  // Its mouth: the sea, or the lake, stands in its lowest stretch, and it comes in nearly level, in a bed it has cut through the beach. (It came down the last twelve metres like a slide, three metres high.)
  // Over a cliff it still falls. In the last metres it widens, as the sand gives way on both sides.
  for (let i = n - 1; i >= 0 && along - S[i] < 90; i--) { const d = along - S[i], most = 0.02 * d + 0.0009 * d * d; if (lv[i] <= most) continue; if (gr[i] - most > 5) break; lv[i] = most; }
  { const wide = (i) => w[i] + (0.7 * w[i] + 5) * (end === 'sea' ? 1 : 0.5) * Math.max(0, 1 - (along - S[i]) / 36) ** 2.5; let from = n, free = true; while (from > 1 && along - S[from - 1] < 36) from--;
    for (let i = from; i < n; i++) free = free && !riverBarred(X[i], Z[i], wide(i) / 2); if (free) for (let i = from; i < n; i++) w[i] = wide(i); }
  // (a spring on a brink: the river begins below the drop, not pouring off the top into the air)
  let s0 = 0;
  while (s0 < n - 25 && lv[s0] - lv[s0 + 1] > 6) s0++; // (only a drop taller than any fall: a cascade below the spring is kept)
  if (s0 > 0) {
    const cut = (A) => A.slice(s0), base = S[s0];
    const r = { X: X.slice(s0), Z: Z.slice(s0), lv: cut(lv), g: cut(gr), w: cut(w), S: cut(S).map((v) => v - base) };
    return finishRiver(c, cx, cz, src, end, r.X, r.Z, r.lv, r.g, r.w, r.S);
  }
  return finishRiver(c, cx, cz, src, end, X, Z, lv, gr, w, S);
}
/** A traced river's falls (see below), and the river as it is kept. */
function finishRiver(c, cx, cz, src, end, X, Z, lv, gr, w, S) {
  const n = X.length, along = S[n - 1];
  // Waterfalls: where the water runs steeply it goes down in steps, as a stream does over rock: a lip,
  // a fall of up to FALL_H metres, a pool, the next lip. (The pool is cut into the slope below the lip,
  // its banks steeper there.) `fall` marks the stretch that is a fall; `bk` is how steeply the banks rise.
  // (a wide river falls further in one go: up to 3.2 m from a rill, up to about 10 m from a wide river, so its falls are broad and tall)
  const FALL_W = (i) => 3.2 + 0.38 * Math.max(0, w[i] - 2.4), seg = (i) => Math.max(0.5, S[i] - S[i - 1]), bk = new Float32Array(n).fill(RIVER_BANK), fall = new Uint8Array(n);
  for (let i = 1; i < n;) {
    if ((lv[i - 1] - lv[i]) / seg(i) <= 0.6) { i++; continue; }
    let b = i;
    while (b < n - 1 && (lv[b] - lv[b + 1]) / seg(b + 1) > 0.3) b++;
    let top = i - 1;
    for (let k = i; k <= b; k++) {
      if (lv[top] - lv[k] < FALL_W(top) && k < b) continue;
      if (lv[top] - lv[k] > 1.2) { fall[top] = 1; for (let q = top + 1; q <= k; q++) { lv[q] = lv[k]; bk[q] = 0.75; } }
      top = k;
    }
    i = b + 1;
  }
  return { id: c.id, key: cx + ':' + cz, cx, cz, n, x: Float64Array.from(X), z: Float64Array.from(Z), lv, g: gr, w, bk, fall, s: S, len: along, end, spring: src };
}
/** File a river's stretches by the 32 m squares within reach of them. */
function fileRiver(r) {
  rivers.push(r);
  for (let i = 0; i < r.n - 1; i++) {
    const pad = r.w[i] / 2 + RIVER_PAD;
    const i0 = Math.floor((Math.min(r.x[i], r.x[i + 1]) - pad) / RIVER_IDX), i1 = Math.floor((Math.max(r.x[i], r.x[i + 1]) + pad) / RIVER_IDX);
    const j0 = Math.floor((Math.min(r.z[i], r.z[i + 1]) - pad) / RIVER_IDX), j1 = Math.floor((Math.max(r.z[i], r.z[i + 1]) + pad) / RIVER_IDX);
    for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) { const k = ikey(ii, j); let a = riverIdx.get(k); if (!a) riverIdx.set(k, (a = [])); a.push(r, i); }
  }
}
/**
 * A heart's stream and its fall, laid by hand (not traced: a traced river steps its falls at three
 * metres, and must reach a lake or the sea): from a spring on the terrace, across the top to the cliff,
 * down its face in one fall, into a pool at its foot, where it ends. A river like the others to
 * everything that reads rivers (`heart: true`, `end: 'pool'`).
 */
function heartRiver(s) {
  let seatRow = -1;
  const a = s.th + s.side * 0.5, ca = Math.cos(a), sa = Math.sin(a), Rr = rimOf(s, s.side * 0.5);
  const rows = [], PW = { 3: 28, 5: 46, 7: 60 }[s.ch.falls]; // [how far out, width, how steep its banks, is it the fall]
  for (let r = Rr - 21; r < Rr - 1.4; r += 3.1) rows.push([r, lerp(2 + 0.8 * (r - Rr + 21) / 20, s.ch.fallW, smooth(Rr - 11, Rr - 1.4, r)), RIVER_BANK, 0]); // (widening to its great fall's breadth at the lip)
  // (how far out the way in crosses it: the first length of the path, from the view, cut by this line; no step is put there, so a bridge can stand)
  const W = heartLayout(s).ways[0], wx = W[1].x - W[0].x, wz = W[1].z - W[0].z, den = ca * wz - sa * wx, cross = Math.abs(den) > 1e-6 ? ((W[0].x - s.x) * wz - (W[0].z - s.z) * wx) / den : s.R + 45;
  rows.push([Rr - 0.4, s.ch.fallW, 1.5, 1], [Rr + 5.0, Math.max(7, s.ch.fallW + 3), 5, 0], [Rr + 5.3, PW * 0.92, 5, 0], [Rr + 9.5, PW, 5, 0], [Rr + 14, PW * 0.87, 5, 0], [Rr + 19.5, 5, 2.5, 0]); // (as broad as its falls need: 28 m under three, 46 under five, 60 under seven) // (46 m across since the falls became five: it was 22) // (a pool 22 m across, reaching the cliff's foot under all three falls) // (the lip, and the face in one length: one sheet of water; the pool)
  // (and on down the glade, past the way in, as far as the ground goes on falling: it ends in a small pool of its own)
  { let low = Infinity; for (let r = Rr + 9.5; r < Rr + 20; r += 4.5) low = Math.min(low, heightBeforeRivers(s.x + ca * r, s.z + sa * r) - 0.45);
    let steps = 0;
    for (let r = Rr + 26; r < Rr + 68; r += 8) { const gr = heightBeforeRivers(s.x + ca * r, s.z + sa * r) - RIVER_SINK; if (gr > low + 0.9 && r > cross + 28) break; low = Math.min(low, gr); rows.push([r, 3.6 + 3.4 * smooth(cross + 8, cross + 30, r), RIVER_BANK, 0, s.ch.wind * Math.sin((r - cross) / 15 + s.ch.phase) * smooth(5, 16, Math.abs(r - cross))]); // (how much it winds, and where, the heart's own)
      if (r > cross + 10 + steps * 14 && steps < s.ch.steps) { /* (one to three low steps, the heart's own) */ steps++; const q = rows[rows.length - 1]; rows.push([r + 1.6, q[1], q[2], 0, q[4], 0.45]); } } // (two low steps below the bridge, 0.45 m each: the stream comes down to you over them)
    // (always as far as the bridge, and a way past it; broader below the bridge, and winding a little either side of it: after the owner's picture of the valley. It was a straight ditch 3.4 m wide.)
    // (it ends in a pond by the seat of the view, core/shape.js heartSeat)
    const last = rows[rows.length - 1]; if (last[0] > Rr + 21) { const r = last[0], off = last[4] || 0; last[1] = 9; last[2] = 3; rows.push([r + 6, 14, 3.5, 0, off], [r + 12, 13, 3.5, 0, off], [r + 17, 7, 3.5, 0, off]); seatRow = rows.length - 1;
      // (and on past the seat: it bends away from the path's side and runs 35 m more to a round pond of its own. The owner, 2026-11-28: "why is river ending like that": it stopped in a straight edge at the seat.)
      const o2 = (k) => off + s.side * k;
      rows.push([r + 22, 5, RIVER_BANK, 0, o2(3)], [r + 28, 5, RIVER_BANK, 0, o2(7)], [r + 34, 5, RIVER_BANK, 0, o2(10)], // (a stream's ordinary banks here: under the loop's footbridge steeper ones could not be walked, at a heart 6 km from home in seed 1)
        [r + 39, 8, 3.5, 0, o2(10)], [r + 44, 11, 3.5, 0, o2(10)], [r + 48.5, 10, 3.5, 0, o2(10)], [r + 52, 5, 3.5, 0, o2(10)]); } }
  const n = rows.length, X = new Float64Array(n), Z = new Float64Array(n), lv = new Float32Array(n), g = new Float32Array(n), w = new Float32Array(n), bk = new Float32Array(n), fall = new Uint8Array(n), S = new Float32Array(n);
  let pool = Infinity, lvl = Infinity, lip = 0;
  rows.forEach(([r, wd, b, f, off = 0], i) => { X[i] = s.x + ca * r - sa * off; Z[i] = s.z + sa * r + ca * off; g[i] = heightBeforeRivers(X[i], Z[i]); w[i] = wd; bk[i] = b; S[i] = i ? S[i - 1] + (r - rows[i - 1][0]) : 0; if (f && !lip) lip = i; if (r > Rr + 5.1 && r < Rr + 20) pool = Math.min(pool, g[i] - 0.45); });
  for (let i = 0; i < n; i++) {
    if (i <= lip) { lvl = Math.min(lvl, g[i] - RIVER_SINK); lv[i] = lvl; fall[i] = i === lip ? 1 : 0; continue; }
    const u = Math.min(1, (rows[i][0] - rows[lip][0]) / (Rr + 5.0 - rows[lip][0])); // (down the face in one fall, to the pool's level)
    lv[i] = rows[i][0] < Rr + 20 ? Math.min(lvl, lvl + (pool - lvl) * u) : Math.min(lv[i - 1], g[i] - RIVER_SINK) - (rows[i][5] || 0); fall[i] = u < 1 ? 1 : 0;
    if (rows[i][5]) fall[i - 1] = 1;
    if (rows[i][0] > Rr + 20 && lv[i - 1] - lv[i] > 1.3 && (rows[i][0] < cross - 9 || rows[i - 1][0] > cross + 9)) fall[i - 1] = 1; // (a low step where the ground drops)
  }
  // (the side falls: drawn by world/rivers.js from the lip down the face to the pool, each fed by a rill from the stream on top)
  const sides = heartLayout(s).sides.map((q) => ({ x: q.x, z: q.z, ox: q.ox, oz: q.oz, w: 1.3, bx: s.x + ca * (Rr - 13), bz: s.z + sa * (Rr - 13), pool }));
  // (and two falls off the crag, toward the stream: each from a spring at its top's middle)
  { const c = cragOf(s), tx = s.side * sa, tz = -s.side * ca; if (c) for (const da of [-0.42, 0.42]) { const ox = tx * Math.cos(da) - tz * Math.sin(da), oz = tx * Math.sin(da) + tz * Math.cos(da); sides.push({ x: c.x + ox * 9.6, z: c.z + oz * 9.6, ox, oz, w: 1.1, bx: c.x, bz: c.z, pool: s.F - 0.5 }); } }
  return { id: 'heart:' + s.id, key: 'heart:' + s.key, heart: true, site: s, seatAt: seatRow > 0 ? { x: X[seatRow], z: Z[seatRow] } : null, sides, n, x: X, z: Z, lv, g, w, bk, fall, s: S, len: S[n - 1], end: 'pool', spring: { x: X[0], z: Z[0], h: g[0] }, drop: lv[lip] - pool };
}
function riverOfCell(cx, cz) {
  const known = riverCells.get(cx, cz); if (known !== undefined) return known;
  const r = noted('river', cx, cz, 0, riverCells.set(cx, cz, traceRiver(cx, cz)));
  if (r) fileRiver(r);
  return r;
}
/** Make sure every river that could pass near a spot has been worked out. */
function riversReady(x, z) {
  const rx = Math.floor(x / RIVER_CELL), rz = Math.floor(z / RIVER_CELL), k = ikey(rx, rz);
  if (riverRegions.has(k)) return;
  riverRegions.add(k);
  for (let j = rz - RIVER_SPAN; j <= rz + RIVER_SPAN; j++) for (let i = rx - RIVER_SPAN; i <= rx + RIVER_SPAN; i++) riverOfCell(i, j);
  for (const s of sitesNear((rx + 0.5) * RIVER_CELL, (rz + 0.5) * RIVER_CELL, (RIVER_SPAN + 1) * RIVER_CELL, 'heart')) if (!s.river) { s.river = heartRiver(s); fileRiver(s.river); } // (and the hearts' own streams)
}
const near = { d: 0, lv: 0, w: 0, bk: RIVER_BANK, drop: 0, river: null, i: 0, t: 0 };
/**
 * The river nearest a spot within reach of its banks, or null: `d` how far from its middle (m),
 * `lv` its water level there, `w` its width, `drop` how steeply its water falls there (m per m),
 * and which river and stretch. (The same object each call: copy what you keep.)
 */
export function riverNear(x, z) {
  if (!sitesReady) return null;
  riversReady(x, z);
  const a = riverIdx.get(ikey(Math.floor(x / RIVER_IDX), Math.floor(z / RIVER_IDX)));
  if (!a) return null;
  let best = Infinity;
  for (let k = 0; k < a.length; k += 2) {
    const r = a[k], i = a[k + 1], ax = r.x[i], az = r.z[i], bx = r.x[i + 1] - ax, bz = r.z[i + 1] - az, l2 = bx * bx + bz * bz || 1;
    const t = clamp(((x - ax) * bx + (z - az) * bz) / l2, 0, 1), ex = ax + bx * t - x, ez = az + bz * t - z, d2 = ex * ex + ez * ez;
    if (d2 < best) { best = d2; near.river = r; near.i = i; near.t = t; }
  }
  const r = near.river, i = near.i, t = near.t;
  near.d = Math.sqrt(best);
  near.lv = r.lv[i] + (r.lv[i + 1] - r.lv[i]) * t;
  near.w = r.w[i] + (r.w[i + 1] - r.w[i]) * t;
  near.bk = r.bk[i] + (r.bk[i + 1] - r.bk[i]) * t;
  near.drop = (r.lv[i] - r.lv[i + 1]) / Math.max(0.5, Math.hypot(r.x[i + 1] - r.x[i], r.z[i + 1] - r.z[i]));
  return near.d < near.w / 2 + RIVER_PAD ? near : null;
}
/**
 * The ground a river leaves at a spot near it: its bed, below the water, and banks rising from the water's edge (only ever lower than the land).
 * It falls away under the water as steeply as the bank rises: the ground is drawn as flat triangles between points 1.2 m apart, and only where it slopes evenly
 * do they meet the water in a straight line. (Level at the water's edge, as it was, the edge went in teeth like a saw's, a foot deep along a broad river.)
 */
function riverBed(r) {
  const out = r.d - r.w / 2, deep = riverDepth(r.w);
  return r.lv + (out > 0 ? r.bk * out : -deep * Math.tanh(-r.bk * out / deep));
}
/** How much a spot is in a river or on its bank (0 dry land .. 1 in the water), for the ground's look: `bank` metres of wet bank beyond the water. */
export function riverBank(x, z, bank = 2.5) {
  const r = riverNear(x, z);
  return r ? 1 - smooth(r.w / 2, r.w / 2 + bank, r.d) : 0;
}
/** How much a spot is in a river (0 on dry land .. 1 in the water). */
export function riverAt(x, z) {
  const r = riverNear(x, z);
  return r ? 1 - smooth(r.w * 0.45, r.w * 0.5 + 1.2, r.d) : 0;
}
/** The rivers within `r` metres of a spot (worked out if need be). */
export function riversNear(x, z, r) {
  for (let j = Math.floor((z - r) / RIVER_CELL); j <= Math.floor((z + r) / RIVER_CELL); j++) for (let i = Math.floor((x - r) / RIVER_CELL); i <= Math.floor((x + r) / RIVER_CELL); i++) riversReady(i * RIVER_CELL, j * RIVER_CELL);
  return rivers.filter((v) => { for (let i = 0; i < v.n; i += 5) if (Math.hypot(v.x[i] - x, v.z[i] - z) < r) return true; return false; });
}

// ── Ways across water ─────────────────────────────────────────
// A wooden footbridge wherever a trail crosses a river (not over a fall), and a line of stepping stones
// from the nearest shore out to each island. You walk on both, as on the jetty. Worked out from the
// river, the trails and the island alone, so they are the same whichever way you come; kept once found.
const BRIDGE_W = 1.0, STONE_W = 0.62, STONE_TOP = 0.2;
/** Where the trails cross a river: [{ x, z, ux, uz (along the trail), half (half its span), y (its deck at the ends), arch }]. */
/** Does a river numbered before `r` run through this spot too (so its bridge is the one there)? */
function sharedWith(r, x, z) {
  for (const v of riversNear(x, z, 40)) { if (v === r || !(v.id < r.id)) continue; for (let i = 0; i < v.n; i++) if (Math.hypot(v.x[i] - x, v.z[i] - z) < v.w[i] / 2 + 4) return true; }
  return false;
}
export function bridgesOf(r) {
  if (r.bridges) return r.bridges;
  const out = (r.bridges = []);
  if (!sitesReady) return out;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < r.n; i++) { x0 = Math.min(x0, r.x[i]); x1 = Math.max(x1, r.x[i]); z0 = Math.min(z0, r.z[i]); z1 = Math.max(z1, r.z[i]); }
  const segs = new Map();
  for (let cz = Math.floor(z0 / TRAIL_CELL); cz <= Math.floor(z1 / TRAIL_CELL); cz++) for (let cx = Math.floor(x0 / TRAIL_CELL); cx <= Math.floor(x1 / TRAIL_CELL); cx++) for (const s of trailsOfCell(cx, cz)) segs.set(s.key, s);
  for (const s of segs.values()) {
    // the trail as a line of points 4 m apart (its run's own)
    let px = null, pz = null;
    for (let k = 0; k < s.px.length; k++) {
      const qx = s.px[k], qz = s.pz[k];
      if (px !== null && qx >= x0 - 8 && qx <= x1 + 8 && qz >= z0 - 8 && qz <= z1 + 8) {
        for (let i = 0; i < r.n - 1; i++) {
          const ax = r.x[i], az = r.z[i], bx = r.x[i + 1] - ax, bz = r.z[i + 1] - az, cx = qx - px, cz = qz - pz, den = bx * cz - bz * cx;
          if (Math.abs(den) < 1e-6) continue;
          const u = ((px - ax) * cz - (pz - az) * cx) / den, v = ((px - ax) * bz - (pz - az) * bx) / den;
          if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          // The bridge reaches from the path on one bank to the path on the other: it is laid through two points of the path, about as far
          // either side as the bridge is long, and stands where the line between them meets the river. (Through the crossing itself and
          // along the path's run there, a long bridge over a river that the path takes at a slant came down 4 m beside it.)
          const lay = (m) => {
            const k0 = Math.max(0, k - 1 - m), k1 = Math.min(s.px.length - 1, k + m), ox = s.px[k0], oz = s.pz[k0], wx = s.px[k1] - ox, wz = s.pz[k1] - oz, wl = Math.hypot(wx, wz) || 1;
            let j = i, t = u, x = ax + bx * u, z = az + bz * u, near = Infinity; const X = x, Z = z;
            for (let q = Math.max(0, i - 12); q < Math.min(r.n - 1, i + 13); q++) {
              const fx = r.x[q + 1] - r.x[q], fz = r.z[q + 1] - r.z[q], D = fx * wz - fz * wx; if (Math.abs(D) < 1e-6) continue;
              const a = ((ox - r.x[q]) * wz - (oz - r.z[q]) * wx) / D, b = ((ox - r.x[q]) * fz - (oz - r.z[q]) * fx) / D, d = Math.hypot(r.x[q] + fx * a - X, r.z[q] + fz * a - Z);
              if (a >= 0 && a <= 1 && b >= 0 && b <= 1 && d < near) { near = d; j = q; t = a; x = r.x[q] + fx * a; z = r.z[q] + fz * a; }
            }
            const ux = wx / wl, uz = wz / wl, fx = r.x[j + 1] - r.x[j], fz = r.z[j + 1] - r.z[j], w2 = r.w[j] + (r.w[j + 1] - r.w[j]) * t;
            return { j, x, z, ux, uz, lv: r.lv[j] + (r.lv[j + 1] - r.lv[j]) * t, half: w2 / 2 / Math.max(0.35, Math.abs(uz * fx - ux * fz) / Math.hypot(fx, fz)) + 1.8 }; // (over the water from bank to bank)
          };
          let way = lay(4); for (let n = 0; n < 2; n++) way = lay(Math.max(2, Math.round((way.half + 2) / 4)));
          const { j, x, z, ux, uz, lv, half } = way;
          if (r.fall[i] || (i && r.fall[i - 1]) || r.fall[j] || (j && r.fall[j - 1])) continue; // (not over a fall)
          // (each end resting on the ground as it is there, the path's grade and all: they were set on the ground before
          // the rivers and paths shaped it, and stood up to 3 m in the air; the owner: "bridges also they are floating in air")
          const ya = height(x - ux * half, z - uz * half), yb = height(x + ux * half, z + uz * half);
          if (out.some((b) => Math.hypot(b.x - x, b.z - z) < 12) || sharedWith(r, x, z)) continue; // (and one bridge only where two rivers run in one channel: the one of the river first numbered, whichever is asked first)
          const grove = r.heart ? 1 : smooth(0.35, 0.6, groveAt(x, z)); // (in a blossom grove the bridge is a garden bridge: a high arch, lacquered red; world/crossings.js)
          out.push({ x, z, ux, uz, half, ya, yb, lv, arch: (0.3 + 0.04 * half) * (1 + 1.5 * grove), grove });
        }
      }
      px = qx; pz = qz;
    }
  }
  return out;
}
/** The deck of a bridge at a spot, or null. */
function bridgeAt(x, z, r) {
  for (const b of bridgesOf(r)) {
    const dx = x - b.x, dz = z - b.z, along = dx * b.ux + dz * b.uz, across = -dx * b.uz + dz * b.ux;
    if (Math.abs(along) > b.half || Math.abs(across) > BRIDGE_W) continue;
    return deckY(b, along);
  }
  return null;
}
/** A bridge's deck height `along` metres from its middle: from one bank to the other, arching over the water. */
export const deckY = (b, along) => { const t = (along + b.half) / (2 * b.half); return Math.max(b.ya + (b.yb - b.ya) * t, b.lv + 0.35) + b.arch * Math.sin(Math.PI * t) + 0.12; };
/** An island's stepping stones, from the nearest shore out to it: { ax, az (on the shore), bx, bz (on the island), stones: [{ x, z, s, ry }] }. */
export function stonesOf(L) {
  const I = L.isle;
  if (!I) return null;
  if (I.stones) return I.stones;
  // the shore nearest the island's edge
  let best = null;
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * TAU + L.ang, p = L.point(a, 1.0), toward = Math.atan2(p.z - I.z, p.x - I.x), q = islePoint(I, toward, I.shore), d = Math.hypot(p.x - q.x, p.z - q.z);
    if (!best || d < best.d) best = { d, a, toward };
  }
  const A = L.point(best.a, 1.03), B = islePoint(I, best.toward, I.shore * 0.92), len = Math.hypot(A.x - B.x, A.z - B.z), n = Math.max(2, Math.round(len / 0.95));
  const stones = [], own = Math.floor(L.own * 1e6), ux = (B.x - A.x) / len, uz = (B.z - A.z) / len;
  for (let i = 0; i <= n; i++) {
    const t = i / n, j = hash(own + i * 13, 29 - i * 7), on = len * t + (j - 0.5) * 0.18, off = (hash(i * 31 + 5, own) - 0.5) * 0.18; // (each a hand's breadth out of line)
    stones.push({ x: A.x + ux * on - uz * off, z: A.z + uz * on + ux * off, s: 0.82 + 0.3 * j, ry: j * TAU + L.ang });
  }
  return (I.stones = { ax: A.x, az: A.z, bx: B.x, bz: B.z, len, stones });
}
/** The top of a stepping stone at a spot, or null. */
function stonesAt(x, z) {
  const L = lakeAt(x, z);
  if (!L.isle || L.t(x, z) > 1.15) return null;
  const S = stonesOf(L), dx = S.bx - S.ax, dz = S.bz - S.az, t = ((x - S.ax) * dx + (z - S.az) * dz) / (S.len * S.len);
  if (t < -0.02 || t > 1.02) return null;
  return Math.hypot(S.ax + dx * t - x, S.az + dz * t - z) < STONE_W ? STONE_TOP : null;
}

// ── Found by a worker ──────────────────────────────────────────
// Which places lie in a cell, where its rivers run, how its trails go: finding that out on land nobody has asked about yet takes from some milliseconds to some
// seconds, and then it is known. core/beside.worker.js finds it ahead of you, by these same rules, and hands it over as it is: plain numbers.
/** (In the worker.) All that was found since the last call; from the first call on it is noted. */
export function landFound() { const j = journal || []; journal = []; return j; }
/** Take in what a worker has found. What is known here already stays as it is. */
export function adoptLand(list) {
  for (const [what, a, b, c, it] of list) {
    if (what === 'site') { const C = SITE_KINDS[a].cells; if (C.get(b, c) === undefined) { C.set(b, c, it); if (it && it.river) fileRiver(it.river); } }
    else if (what === 'shrine') { if (shrineCells.get(a, b) === undefined) shrineCells.set(a, b, it); }
    else if (what === 'dome') dome ||= it;
    else if (what === 'river') { if (riverCells.get(a, b) === undefined) { riverCells.set(a, b, it); if (it) fileRiver(it); } }
    else if (what === 'run') { if (!runs.get(a)) runs.set(a, it, it.bb, RUN_PAD); }
    else if (what === 'links') { if (!nodeLinks.get(a)) linkKeys.set(a, it, [b, c, b, c], PATH_MAX + 5100); }
    else if (what === 'grid') { const key = a + ':' + b; if (!grids.has(key)) { grids.set(key, it); if (grids.size > GRID_KEEP) grids.delete(grids.keys().next().value); } }
  }
}
sitesReady = true; // (from here on the land's height levels the buildings' ground)



