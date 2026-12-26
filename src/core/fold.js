// The ball laid flat (docs/around-the-world.md, "How it is built").
//
// The world is a ball ROUND metres about, and the rest of the game works on a flat plane, x to the
// east of home and z to the south. The two meet like this. The ball's surface is a cube puffed up:
// six square faces, each SIDE metres to a side, the first with home in its middle. The plane is ruled
// into squares of the same size, and each square shows one face. Walk off a square's edge and you are
// on the face that adjoins it on the cube, unrolled beside the one you left, so nothing changes at an
// edge; go on over four squares and you are back where you began, without ever having turned.
//
// Only at a cube's corner does this fail: three faces meet there, and on the plane four squares do. So
// there is open sea round every corner (core/planet.js), and which face lies across a corner is
// settled as you go: the four squares about the one you are in are always the true ones (travel()).
//
// Whatever belongs to the land is asked by its place on the ball, never by its place on the plane:
// noise by the point of the cube (noise4 and its kin), things that stand in the squares of some grid by
// the square's own number on its face (cellOf). So it is the same whichever way you came.
import { TAU, hash, mulberry32 } from './math.js';
import { SIDE, ROUND, BALL } from './measures.js';
import { thePlanet, axesAt, aim, read, LW, LH, CW, CH } from './planet.js';

export { SIDE, ROUND, BALL };
const HALF = SIDE / 2, RAD = Math.PI / 180;
/** The planet of this visit (core/planet.js setPlanet: it is handed over before this file loads). */
export const PLANET = thePlanet();

// ── Faces and squares ──────────────────────────────────────────
// A square's frame: which of the cube's axes run along its x, its z and out of it (0 east at home, 1 south, 2 up; and which way along each).
const MUL = [374761393, 668265263, 1440662683];
const turnOver = (f, way) => (way === 0 ? { x: [f.n[0], -f.n[1]], z: f.z, n: f.x } // over the edge at +x,
  : way === 1 ? { x: f.n, z: f.z, n: [f.x[0], -f.x[1]] } // at -x,
    : way === 2 ? { x: f.x, z: [f.n[0], -f.n[1]], n: f.z } // at +z,
      : { x: f.x, z: f.n, n: [f.z[0], -f.z[1]] }); // at -z
const HOME_FRAME = { x: [0, 1], z: [1, 1], n: [2, 1] };
const walk = (f, i, j) => { for (; i > 0; i--) f = turnOver(f, 0); for (; i < 0; i++) f = turnOver(f, 1); for (; j > 0; j--) f = turnOver(f, 2); for (; j < 0; j++) f = turnOver(f, 3); return f; };
/** The six faces: home's, the three round the ball to the east of it, the northern and the southern; and where on the plane each is first met. */
export const FACES = ['A', 'B', 'C', 'D', 'N', 'S'];
const FIRST = [[0, 0], [1, 0], [2, 0], [-1, 0], [0, -1], [0, 1]], CANON = FIRST.map(([i, j]) => walk(HOME_FRAME, i, j));
const along = (a, b) => (a[0] === b[0] ? a[1] * b[1] : 0);
function squareOf(i, j, f) {
  const face = CANON.findIndex((c) => along(c.n, f.n) === 1), c = CANON[face];
  // (spin: how many quarter turns the face lies turned here from how it is numbered; a way at angle a on the plane is at a + spin * 90 degrees on the face)
  const spin = along(f.x, c.x) === 1 ? 0 : along(f.x, c.z) === 1 ? 1 : along(f.x, c.x) === -1 ? 2 : 3;
  return { i, j, x: i * SIDE, z: j * SIDE, f, face, spin, mx: Math.imul(f.x[1], MUL[f.x[0]]), mz: Math.imul(f.z[1], MUL[f.z[0]]), mn: Math.imul(f.n[1], MUL[f.n[0]]) };
}
const squares = new Map(), keyOf = (i, j) => i * 65536 + j;
let mine = squareOf(0, 0, HOME_FRAME), last = mine, x0 = -HALF, x1 = HALF, z0 = -HALF, z1 = HALF;
squares.set(keyOf(0, 0), mine);
function square(i, j) {
  const key = keyOf(i, j); let q = squares.get(key);
  if (!q) squares.set(key, (q = squareOf(i, j, walk(mine.f, i - mine.i, j - mine.j))));
  return q;
}
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], ...CORNERS]) square(i, j); // (those about the first square, as `travel` has them about every other: whoever repeats your crossings, core/beside.worker.js, must lay the sheet as you did, whatever either has looked at)
/** The square of the plane a spot is in: which face it shows, and how. */
export function squareAt(x, z) {
  if (x >= x0 && x < x1 && z >= z0 && z < z1) return last;
  last = square(Math.floor((x + HALF) / SIDE), Math.floor((z + HALF) / SIDE));
  x0 = last.x - HALF; x1 = last.x + HALF; z0 = last.z - HALF; z1 = last.z + HALF;
  return last;
}

// ── Going from square to square ────────────────────────────────
const watchers = [], movers = [], crossers = [], shifters = [];
/** Call `fn(changed)` when squares of the plane come to show another face: `changed(x, z)` says whether a spot lies in one. (When home has moved, the square it was in and the one it is in count as changed.) */
export const onRefold = (fn) => watchers.push(fn);
/** Home's face shows in one square after another as you go round. Home is in the one nearest you; `fn(square, before)` is called when that is another than before, ahead of the watchers of onRefold. */
export const onHomeMoved = (fn) => movers.push(fn);
/** Call `fn()` each time you have passed into another square, after all the others have been told: what is kept by its place on the ball (systems/kept.js) may show elsewhere now. */
export const onCross = (fn) => crossers.push(fn);
/** Call `fn(dx, dz)` when the plane has been laid anew (rebase): what lay at (x, z) lies at (x + dx, z + dz) from now on. For whoever keeps spots of their own near you; ahead of all the others, who are told as when home and every square have changed. (The land may not be asked yet: what is remembered of it is forgotten after this.) */
export const onRebase = (fn) => shifters.push(fn);
/**
 * For what is settled at once on arriving somewhere, and by and by as you walk (which lake you are at, which shrine stands): a test of its own for each who asks.
 * `come(x, z)`: is this more than `r` metres from where it was last asked? The plane laid anew under you is no arrival.
 */
export function arrivals(r = 60) {
  let x0 = NaN, z0 = NaN; onRebase((dx, dz) => { x0 += dx; z0 += dz; });
  return (x, z) => { const far = !(Math.hypot(x - x0, z - z0) < r); x0 = x; z0 = z; return far; };
}
/** The middle of the square you are in (as `travel` last had it). */
export const standing = () => ({ x: mine.x, z: mine.z });
let homeSquare = mine;
/** How many times you have passed from square to square: when it has gone up, a place on the ball may show elsewhere (spotOf). */
export let folds = 0;
/** Does a changed square come within `r` metres (each way) of a spot? */
export function touched(changed, x, z, r = 0) {
  if (changed(x, z)) return true;
  if (r > 0) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && changed(x + i * r, z + j * r)) return true;
  return false;
}
/** Does one lie in or within `pad` metres of a box (no wider than a face)? */
export const touchedBox = (changed, x0, z0, x1, z1, pad = 0) => { const a = [x0 - pad, (x0 + x1) / 2, x1 + pad], b = [z0 - pad, (z0 + z1) / 2, z1 + pad]; return a.some((x) => b.some((z) => changed(x, z))); };
/**
 * You are at (x, z). When that is another square than before, the squares about it are made the ones
 * that truly adjoin it. What changes lies across a corner from where you were, beyond the sea there.
 */
export function travel(x, z) {
  const q = squareAt(x, z); if (q === mine) return false;
  for (const [i, j] of CORNERS) square(q.i + i, q.j + j); // (across a corner a square may lie either of two ways, and if there is one already it stays: so there always is one, looked at or not)
  mine = q; folds++;
  const same = (a, b) => along(a.x, b.x) === 1 && along(a.z, b.z) === 1, changed = new Set();
  for (const [key, s] of squares) {
    const di = s.i - q.i, dj = s.j - q.j; if (!di && !dj) continue;
    const f = walk(q.f, di, dj); if (same(f, s.f)) continue;
    if (Math.abs(di) === 1 && Math.abs(dj) === 1 && same(turnOver(turnOver(q.f, dj > 0 ? 2 : 3), di > 0 ? 0 : 1), s.f)) continue; // (across a corner either of two will do)
    squares.set(key, squareOf(s.i, s.j, f)); changed.add(key);
  }
  x1 = -Infinity; // (squareAt looks afresh)
  const about = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]; if (Math.abs(homeSquare.i - q.i) + Math.abs(homeSquare.j - q.j) > 2) about.push([2, 0], [-2, 0], [0, 2], [0, -2]); // (set down far round the ball at once: home is never further off than its far side)
  const h = about.map(([i, j]) => square(q.i + i, q.j + j)).find((s) => s.face === 0);
  if (h && (h.i !== homeSquare.i || h.j !== homeSquare.j || h.spin !== homeSquare.spin)) { changed.add(keyOf(homeSquare.i, homeSquare.j)); changed.add(keyOf(h.i, h.j)); const was = homeSquare; homeSquare = h; for (const fn of movers) fn(h, was); }
  if (changed.size) { for (const fn of watchers) fn((px, pz) => changed.has(keyOf(Math.floor((px + HALF) / SIDE), Math.floor((pz + HALF) / SIDE)))); }
  for (const fn of crossers) fn();
  return true;
}
/**
 * The plane laid anew, with the square you are in at its middle. Each time round the ball x or z has grown by 80 km, and a graphics card counts with seven figures: 400 km
 * out everything shakes by 3 cm. So once you, at (x, z), are over `far` metres out, all squares are moved back by as many as yours is out. Each goes on showing the same face the same
 * way round: nothing turns, nothing lies elsewhere on the ball, only the numbers are smaller. But all the land is made again, as after a journey: only for while nobody sees it (main.js).
 * Returns what to add to a spot, `{ x, z }`, or null where there was no need.
 */
export function rebase(x, z, far = 30000) {
  if (Math.max(Math.abs(x), Math.abs(z)) < far) return null;
  travel(x, z); const di = -mine.i, dj = -mine.j; if (!di && !dj) return null;
  const moved = (s) => squareOf(s.i + di, s.j + dj, s.f), near = [...squares.values()].filter((s) => Math.abs(s.i + di) < 4 && Math.abs(s.j + dj) < 4).map(moved), was = homeSquare;
  squares.clear(); for (const s of near) squares.set(keyOf(s.i, s.j), s);
  mine = last = square(0, 0); x1 = -Infinity; homeSquare = moved(was); folds++;
  for (const fn of shifters) fn(di * SIDE, dj * SIDE);
  for (const fn of movers) fn(homeSquare, was);
  for (const fn of watchers) fn(() => true);
  for (const fn of crossers) fn();
  return { x: di * SIDE, z: dj * SIDE };
}
/** What is kept for the cells of a grid, by the cell's place on the plane: forgotten where the plane comes to show another face, and within `pad` metres of there (as far as what a cell holds may hang on what lies about it). */
export function cellCache(size, most = Infinity, pad = 0) {
  const map = new Map(), key = (cx, cz) => (cx + 1048576) * 2097152 + (cz + 1048576);
  onRefold((changed) => { for (const k of map.keys()) { const cz = (k % 2097152) - 1048576, cx = Math.floor(k / 2097152) - 1048576; if (touched(changed, (cx + 0.5) * size, (cz + 0.5) * size, pad && size / 2 + pad)) map.delete(k); } });
  return { get: (cx, cz) => map.get(key(cx, cz)), has: (cx, cz) => map.has(key(cx, cz)), set: (cx, cz, v) => { if (map.size >= most) map.delete(map.keys().next().value); map.set(key(cx, cz), v); return v; }, delete: (cx, cz) => map.delete(key(cx, cz)), clear: () => map.clear(), values: () => map.values(), get size() { return map.size; } };
}

/** The same for things kept by a key of their own, each with the box of the plane it hangs on (and `pad` metres about it). */
export function boxCache() {
  const map = new Map();
  onRefold((changed) => { for (const [k, v] of map) if (touchedBox(changed, v.box[0], v.box[1], v.box[2], v.box[3], v.pad)) map.delete(k); });
  return { get: (k) => { const v = map.get(k); return v === undefined ? undefined : v.it; }, set: (k, it, box, pad = 0) => { map.set(k, { it, box, pad }); return it; }, clear: () => map.clear(), get size() { return map.size; } };
}

/**
 * A cell of a grid (its side must go into SIDE an even number of times): its own number on the ball,
 * `a` and `b`, whole numbers that no other cell of that grid has, and `id`, the same as a word; and ways to lay
 * things in it as they lie on the ball: `at(u, v)` the spot (0..1 each way), `ang` to add to an angle
 * drawn for it (from +x toward +z), `yaw` to add to a turn about the upright (from +z toward +x), `ax` and
 * `az` the ways its own x and z run on the plane.
 */
const TURNED = [[[1, 0], [0, 1]], [[0, -1], [1, 0]], [[-1, 0], [0, -1]], [[0, 1], [-1, 0]]];
export function cellOf(cx, cz, size) {
  const q = squareAt((cx + 0.5) * size, (cz + 0.5) * size), m = Math.round(SIDE / size) /* (whole: 48 squares of 1.2 m come to 57.599999999999994, and a turned face's cells fell a hair short of their numbers) */, p = cx - q.i * m + m / 2, r = cz - q.j * m + m / 2;
  const [a, b] = q.spin === 0 ? [p, r] : q.spin === 1 ? [m - 1 - r, p] : q.spin === 2 ? [m - 1 - p, m - 1 - r] : [r, m - 1 - p];
  const at = (u, v) => { u -= 0.5; v -= 0.5; const [s, t] = q.spin === 0 ? [u, v] : q.spin === 1 ? [v, -u] : q.spin === 2 ? [-u, -v] : [-v, u]; return { x: (cx + 0.5 + s) * size, z: (cz + 0.5 + t) * size }; };
  return { a: a + q.face * 1009, b, id: FACES[q.face] + a + ':' + b, face: q.face, spin: q.spin, at, ang: -q.spin * TAU / 4, yaw: q.spin * TAU / 4, ax: TURNED[q.spin][0], az: TURNED[q.spin][1] };
}
/** How far the face at a spot lies turned: what to add to an angle (from +x toward +z) that is given as on the ball (and taken from a turn about the upright, from +z toward +x). */
export const angAt = (x, z) => -squareAt(x, z).spin * TAU / 4;
/** A spot's place on the ball as numbers to keep: its face, and how far from the face's middle (m), as the face is numbered. */
export const placeOf = (x, z) => placeIn(squareAt(x, z), x, z);
/** The same as a square has it: this one or another, whatever the plane shows there just now. */
export function placeIn(q, x, z) {
  const u = x - q.x, v = z - q.z, [a, b] = q.spin === 0 ? [u, v] : q.spin === 1 ? [-v, u] : q.spin === 2 ? [-u, -v] : [v, -u];
  return { face: q.face, a, b };
}
/** Where a spot about a square's middle lies when that face is seen in another square instead: `{ x, z, yaw }` (`yaw` to add to a turn about the upright, from +z toward +x). For what lives about home, when home has moved. */
export function carried(from, to, x, z) { const p = placeIn(from, x, z), s = placedIn(to, p.a, p.b); return { x: s.x, z: s.z, yaw: (to.spin - from.spin) * TAU / 4 }; }
/** A lot (0..1) drawn for a spot itself, spots `1 / k` metres apart each having their own: the same however its face shows. `s` and `t`, whole numbers, make it another lot. */
export function lot(x, z, k, s = 0, t = 0) {
  const q = squareAt(x, z), u = Math.round((x - q.x) * k), v = Math.round((z - q.z) * k), n = q.face * 700001 + s;
  return q.spin === 0 ? hash(u + n, v + t) : q.spin === 1 ? hash(n - v, u + t) : q.spin === 2 ? hash(n - u, t - v) : hash(v + n, t - u);
}
/** A random stream of a cell's own (cellOf); each `salt` another. */
export const streamOf = (c, salt = 0) => mulberry32((Math.floor(hash(c.a * 7 + 3, c.b * 13 - 5) * 4294967296) ^ Math.imul(PLANET.seed, 0x9E3779B1) ^ salt) | 0);
/** Where a place on a face (`a`, `b` metres from its middle) lies in a square that shows it. */
export const placedIn = (q, a, b) => (q.spin === 0 ? { x: q.x + a, z: q.z + b } : q.spin === 1 ? { x: q.x + b, z: q.z - a } : q.spin === 2 ? { x: q.x - a, z: q.z - b } : { x: q.x - b, z: q.z + a });
/** Where on the plane a place on the ball lies: of all the squares that show its face, in the one nearest the one you are in. */
export function spotOf(p) {
  let best = null, least = Infinity;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const d = i * i + j * j + (i < 0 ? 0.1 : 0) + (j ? 0.01 : 0); if (d >= least) continue;
    const q = square(mine.i + i, mine.j + j); if (q.face === p.face) { least = d; best = q; }
  }
  return placedIn(best, p.a, p.b);
}

// ── Noise over the whole ball ──────────────────────────────────
// Value noise on a lattice through the cube: on a face it is plain noise of two coordinates, the third being a whole number
// (so a frequency is rounded to go into a face evenly), and at an edge both faces read the same lattice points.
const mixed = (h) => { h = Math.imul(h ^ (h >>> 16), 0x45D9F3B); h = Math.imul(h ^ (h >>> 16), 0x45D9F3B); return h ^ (h >>> 16); };
/** A field of noise with features about 1/`k` metres across, one of its own for each `salt`. */
export function field(k, salt) {
  const n = [], f = [], s = [];
  for (let o = 0; o < 4; o++) { n.push(Math.max(1, Math.round(k * HALF * 2.03 ** o))); f.push(n[o] / HALF); s.push(mixed(mixed((PLANET.seed | 0) ^ Math.imul(salt, 0x9E3779B1 | 0)) + Math.imul(o + 1, 0x27D4EB2F))); }
  return { n, f, s };
}
const scr = (h) => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** One layer of a field (0..1), its finest feature 1/k across. */
export function noise1(F, x, z, o = 0) {
  const q = squareAt(x, z), X = (x - q.x) * F.f[o], Y = (z - q.z) * F.f[o], xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const A = Math.imul(q.mx, xi), A1 = (A + q.mx) | 0, B = Math.imul(q.mz, yi), B1 = (B + q.mz) | 0, C = Math.imul(q.mn, F.n[o]) ^ F.s[o];
  const a = scr(A ^ B ^ C), b = scr(A1 ^ B ^ C), c = scr(A ^ B1 ^ C), d = scr(A1 ^ B1 ^ C);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** All four layers of a field together (0..1, mostly 0.25 to 0.75). */
export function noise4(F, x, z) {
  const q = squareAt(x, z), dx = x - q.x, dz = z - q.z; let s = 0, amp = 0.5;
  for (let o = 0; o < 4; o++) {
    const X = dx * F.f[o], Y = dz * F.f[o], xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const A = Math.imul(q.mx, xi), A1 = (A + q.mx) | 0, B = Math.imul(q.mz, yi), B1 = (B + q.mz) | 0, C = Math.imul(q.mn, F.n[o]) ^ F.s[o];
    const a = scr(A ^ B ^ C), b = scr(A1 ^ B ^ C), c = scr(A ^ B1 ^ C), d = scr(A1 ^ B1 ^ C);
    s += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v); amp *= 0.5;
  }
  return s / 0.9375;
}
/** noise4 with its slope: `out` gets [value, per metre toward +x, per metre toward +z]. */
export function noise4D(F, x, z, out) {
  const q = squareAt(x, z), dx = x - q.x, dz = z - q.z; let s = 0, amp = 0.5, gx = 0, gz = 0;
  for (let o = 0; o < 4; o++) {
    const k = F.f[o], X = dx * k, Y = dz * k, xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const A = Math.imul(q.mx, xi), A1 = (A + q.mx) | 0, B = Math.imul(q.mz, yi), B1 = (B + q.mz) | 0, C = Math.imul(q.mn, F.n[o]) ^ F.s[o];
    const a = scr(A ^ B ^ C), b = scr(A1 ^ B ^ C), c = scr(A ^ B1 ^ C), d = scr(A1 ^ B1 ^ C), e = a - b - c + d;
    s += amp * (a + (b - a) * u + (c - a) * v + e * u * v); gx += amp * k * (b - a + e * v) * 6 * xf * (1 - xf); gz += amp * k * (c - a + e * u) * 6 * yf * (1 - yf); amp *= 0.5;
  }
  out[0] = s / 0.9375; out[1] = gx / 0.9375; out[2] = gz / 0.9375;
  return out;
}

// ── Places on the globe ────────────────────────────────────────
// How a face is laid on the ball: so that angles stay true everywhere (the conformal cube of Rancic, Purser and Mesinger, 1996).
// With any simpler way of doing it a straight line has a kink at every edge between faces, up to 40 degrees, and with it the
// compass and the sun would jump as you cross. What gives instead is the size: a metre on the sheet is a little over a metre on the
// ball in the middle of a face, less toward its edges, and least at the corners, where it is sea.
const A = [1.47713062600964, -0.381835105101736, -0.0557305800119107, -0.00895883606821796, -0.00791315785231139, -0.00486625436006496, -0.00329251705187289, -0.00235480745688331, -0.00175862301369321, -0.00135621594937031, -0.00107199265043606, -0.000863276712026112, -0.000710063626581156, -0.00059869243613, -0.00050696402446, -0.00043418115349, -0.00037537743098, -0.00032745130951, -0.00028769063795, -0.00025464473946, -0.00022659577923, -0.00020297175587, -0.00018247947703, -0.00016510295548, -0.00014967258633, -0.00013660647356, -0.00012466390509, -0.00011468147908, -0.00010518717478, -0.00009749136078];
const RA = Math.sqrt(3) - 1, on = [0, 0, 0];
/** The ball's surface over a face: `u` and `v` (-1..1) across it, to `[along u, along v, out]`. */
export function puff(u, v, out = on) {
  const p = Math.abs(u), q = Math.abs(v), flip = q > p; let a = (1 - (flip ? q : p)) / 2, b = (1 - (flip ? p : q)) / 2, t;
  t = a * a - b * b; b = 2 * a * b; a = t; t = a * a - b * b; b = 2 * a * b; a = t; // (to the fourth power)
  let r = 0, i = 0; for (let k = A.length - 1; k >= 0; k--) { const e = r + A[k]; r = e * a - i * b; i = e * b + i * a; }
  const m = Math.cbrt(Math.hypot(r, i)), g = Math.atan2(r, -i) / 3 + Math.PI / 6; // (the cube root of W times i, turned by the cube root of i)
  const wr = m * Math.cos(g), wi = m * Math.sin(g), c = RA / 2, nr = wr - RA, ni = wi, dr = -1 - c * (wr + wi), di = 1 + c * (wr - wi), d = dr * dr + di * di;
  let X = (nr * dr + ni * di) / d, Y = (ni * dr - nr * di) / d; const h = 2 / (1 + X * X + Y * Y); X *= h; Y *= h;
  if (flip) { t = X; X = Y; Y = t; }
  out[0] = u < 0 ? -X : X; out[1] = v < 0 ? -Y : Y; out[2] = h - 1; return out;
}
const AX = axesAt(PLANET.home.lat, PLANET.home.lon), AXES = [AX.east, AX.south, AX.up];
const v3 = [0, 0, 0], sx = [0, 0, 0], sz = [0, 0, 0], far = [0, 0, 0];
/** The way out from the planet's middle at a spot (a unit vector, y the north pole), into `out`. */
export function wayOut(x, z, out = v3) {
  const { f, x: cx, z: cz } = squareAt(x, z), w = puff((x - cx) / HALF, (z - cz) / HALF), a = w[0] * f.x[1], b = w[1] * f.z[1], c = w[2] * f.n[1], X = AXES[f.x[0]], Z = AXES[f.z[0]], N = AXES[f.n[0]];
  out[0] = a * X[0] + b * Z[0] + c * N[0]; out[1] = a * X[1] + b * Z[1] + c * N[1]; out[2] = a * X[2] + b * Z[2] + c * N[2]; return out;
}
/** Which ways +x and +z run on the ball at a spot (into sx and sz: metres on the ball to a metre on the plane). */
function waysAlong(x, z) {
  const e = 2, k = BALL / (2 * e); wayOut(x + e, z, sx); wayOut(x - e, z, far); for (let i = 0; i < 3; i++) sx[i] = (sx[i] - far[i]) * k;
  wayOut(x, z + e, sz); wayOut(x, z - e, far); for (let i = 0; i < 3; i++) sz[i] = (sz[i] - far[i]) * k;
}
/** The way on the plane (x, z) that a way `t` on the ball is at a spot (after waysAlong there; angles are true, so each way by itself will do). */
const onPlane = (t) => [(sx[0] * t[0] + sx[1] * t[1] + sx[2] * t[2]) / (sx[0] * sx[0] + sx[1] * sx[1] + sx[2] * sx[2]), (sz[0] * t[0] + sz[1] * t[1] + sz[2] * t[2]) / (sz[0] * sz[0] + sz[1] * sz[1] + sz[2] * sz[2])];
/** The same for others to keep: `{ x, z }`, two ways on the ball. */
export function waysAt(x, z) { waysAlong(x, z); return { x: sx.slice(), z: sz.slice() }; }
/** Home's own axes on the planet: the ways east, south and out of the ground there. */
export const HOME_AXES = AXES;
/** The six faces as squares of the plane, each as it is first met from home. */
export const faceSquares = () => FIRST.map(([i, j], k) => squareOf(i, j, CANON[k]));
/** The square that truly lies `i` and `j` squares from another on the ball (for a map with a middle of its own: ui/mapsheet.js). `down`: gone to by z first and then by x, which across a corner comes out on another face. */
export const squareBeside = (q, i, j, down = false) => squareOf(q.i + i, q.j + j, down ? walk(walk(q.f, 0, j), i, 0) : walk(q.f, i, j));
/** The way out at a spot of a square (`u` and `v` -1..1 across it), in home's own axes. */
export function outIn({ f }, u, v, out = [0, 0, 0]) { const w = puff(u, v); out[f.x[0]] = w[0] * f.x[1]; out[f.z[0]] = w[1] * f.z[1]; out[f.n[0]] = w[2] * f.n[1]; return out; }
/** Latitude (degrees, north above 0) and longitude (degrees east of home, -180..180) of a spot. */
export function latLon(x, z) {
  const p = wayOut(x, z); let lon = Math.atan2(p[2], p[0]) / RAD - PLANET.home.lon; if (lon > 180) lon -= 360; else if (lon < -180) lon += 360;
  return { lat: Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD, lon };
}
/** The place on the ball (as placeOf gives it) under a way out from the planet's middle (a unit vector, y the north pole): puff() the other way round, by feeling for it. */
export function placeOfWay(p) {
  const dot = (a) => (p[0] * AXES[a[0]][0] + p[1] * AXES[a[0]][1] + p[2] * AXES[a[0]][2]) * a[1], out = CANON.map((c) => dot(c.n)), face = out.indexOf(Math.max(...out)), t = [dot(CANON[face].x), dot(CANON[face].z), out[face]];
  let u = Math.atan(t[0] / t[2]) * 4 / Math.PI, v = Math.atan(t[1] / t[2]) * 4 / Math.PI; const w = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0], e = 1e-5;
  for (let n = 0; n < 24; n++) {
    puff(u, v, w); puff(u + (u > 0 ? -e : e), v, a); puff(u, v + (v > 0 ? -e : e), b); let du = 0, uu = 0, dv = 0, vv = 0;
    for (let k = 0; k < 3; k++) { const d = t[k] - w[k], p1 = (a[k] - w[k]) / (u > 0 ? -e : e), q1 = (b[k] - w[k]) / (v > 0 ? -e : e); du += d * p1; uu += p1 * p1; dv += d * q1; vv += q1 * q1; }
    du /= uu; dv /= vv; u = Math.max(-1, Math.min(1, u + du)); v = Math.max(-1, Math.min(1, v + dv)); if (Math.abs(du) + Math.abs(dv) < 1e-9) break;
  }
  return { face, a: u * HALF, b: v * HALF };
}
/** The place on the ball at a latitude and longitude (degrees; east of home). */
export function placeAt(lat, lon) { const l = lat * RAD, o = (lon + PLANET.home.lon) * RAD, c = Math.cos(l); return placeOfWay([c * Math.cos(o), Math.sin(l), c * Math.sin(o)]); }
/** Which way is north at a spot: a unit vector on the plane, `{ x, z }` (at home 0, -1). */
export function northAt(x, z) {
  const p = wayOut(x, z), t = [-p[1] * p[0], 1 - p[1] * p[1], -p[1] * p[2]]; waysAlong(x, z);
  const [a, b] = onPlane(t), l = Math.hypot(a, b) || 1; return { x: a / l, z: b / l };
}
/** How far (tx, tz) is from (x, z) over the ball (m; near by, as the plane has it), and which way it lies on the plane from there (a unit vector). */
export function wayFrom(x, z, tx, tz) {
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1e-9; if (d < 500) return { far: d, x: dx / d, z: dz / d };
  const p = wayOut(x, z, []), q = wayOut(tx, tz, []), m = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; waysAlong(x, z);
  const [a, b] = onPlane(q.map((v, k) => v - p[k] * m)), l = Math.hypot(a, b) || 1, k = Math.min(1, (d - 500) / 1500);
  return { far: d < 2000 ? d + (BALL * Math.acos(Math.min(1, m)) - d) * k : BALL * Math.acos(Math.max(-1, Math.min(1, m))), x: a / l, z: b / l };
}
/** A way (dx, dz) at a spot as a compass has it: degrees from north, east being 90. */
export function bearingOf(x, z, dx, dz) { const n = northAt(x, z); return ((Math.atan2(dz * n.x - dx * n.z, dx * n.x + dz * n.z) / RAD) + 360) % 360; }
/**
 * How much a heading turns on the plane while you go straight on over the ball from (x, z) by
 * (dx, dz): the angle to add to it (from +x toward +z). Nothing you would notice on foot, but with it a straight
 * way is a great circle, whichever way you set out, and brings you back to where you began.
 */
export function drift(x, z, dx, dz) {
  if (!dx && !dz) return 0;
  const p = wayOut(x, z, []); waysAlong(x, z);
  const t = [0, 1, 2].map((k) => sx[k] * dx + sz[k] * dz), e = wayOut(x + dx, z + dz, []), d = t[0] * e[0] + t[1] * e[1] + t[2] * e[2], l = Math.hypot(t[0], t[1], t[2]), m = p[0] * e[0] + p[1] * e[1] + p[2] * e[2];
  // (the great circle's own way on, at the far end: the way it left, carried along)
  const u = t.map((v, k) => v * m - l * Math.sqrt(Math.max(0, 1 - m * m)) * p[k]), w = m > 0.99999 ? t.map((v, k) => v - d * e[k]) : u;
  waysAlong(x + dx, z + dz); const [a, b] = onPlane(w); let r = Math.atan2(b, a) - Math.atan2(dz, dx); if (r > Math.PI) r -= TAU; else if (r < -Math.PI) r += TAU; return r;
}
/** Metres along the plane's x and z to a metre on the ball at a spot, and the angle between them: how far the sheet is stretched there. */
export function stretchAt(x, z) { waysAlong(x, z); const a = Math.hypot(...sx), b = Math.hypot(...sz); return { x: a, z: b, angle: Math.acos((sx[0] * sz[0] + sx[1] * sz[1] + sx[2] * sz[2]) / a / b) / RAD }; }

/** Set the planet's land grid (`land` true) or its climate's to be read at a spot: then `read(grid)` (core/planet.js). */
export function aimAt(x, z, land) { const p = wayOut(x, z), lat = Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD, lon = Math.atan2(p[2], p[0]) / RAD; if (land) aim(lat, lon, LW, LH); else aim(lat, lon, CW, CH); return lat; }
export { read };

/** How far (m) a spot is from the nearest corner of its square. */
export function cornerFar(x, z) { const q = squareAt(x, z); return Math.hypot(HALF - Math.abs(x - q.x), HALF - Math.abs(z - q.z)); }
