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
import { TAU } from './math.js';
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
/** The square of the plane a spot is in: which face it shows, and how. */
export function squareAt(x, z) {
  if (x >= x0 && x < x1 && z >= z0 && z < z1) return last;
  last = square(Math.floor((x + HALF) / SIDE), Math.floor((z + HALF) / SIDE));
  x0 = last.x - HALF; x1 = last.x + HALF; z0 = last.z - HALF; z1 = last.z + HALF;
  return last;
}

// ── Going from square to square ────────────────────────────────
const watchers = [];
/** Call `fn(changed)` when squares of the plane come to show another face: `changed(x, z)` says whether a spot lies in one. */
export const onRefold = (fn) => watchers.push(fn);
/**
 * You are at (x, z). When that is another square than before, the squares about it are made the ones
 * that truly adjoin it. What changes lies across a corner from where you were, beyond the sea there.
 */
export function travel(x, z) {
  const q = squareAt(x, z); if (q === mine) return false;
  mine = q;
  const same = (a, b) => along(a.x, b.x) === 1 && along(a.z, b.z) === 1, changed = new Set();
  for (const [key, s] of squares) {
    const di = s.i - q.i, dj = s.j - q.j; if (!di && !dj) continue;
    const f = walk(q.f, di, dj); if (same(f, s.f)) continue;
    if (Math.abs(di) === 1 && Math.abs(dj) === 1 && same(turnOver(turnOver(q.f, dj > 0 ? 2 : 3), di > 0 ? 0 : 1), s.f)) continue; // (across a corner either of two will do)
    squares.set(key, squareOf(s.i, s.j, f)); changed.add(key);
  }
  if (changed.size) { x1 = -Infinity; last = null; for (const fn of watchers) fn((px, pz) => changed.has(keyOf(Math.floor((px + HALF) / SIDE), Math.floor((pz + HALF) / SIDE)))); }
  return true;
}
/** What is kept for the cells of a grid, by the cell's place on the plane: forgotten where the plane comes to show another face. */
export function cellCache(size, most = Infinity) {
  const map = new Map(), key = (cx, cz) => (cx + 1048576) * 2097152 + (cz + 1048576);
  onRefold((changed) => { for (const k of map.keys()) { const cz = (k % 2097152) - 1048576, cx = Math.floor(k / 2097152) - 1048576; if (changed((cx + 0.5) * size, (cz + 0.5) * size)) map.delete(k); } });
  return { get: (cx, cz) => map.get(key(cx, cz)), has: (cx, cz) => map.has(key(cx, cz)), set: (cx, cz, v) => { if (map.size >= most) map.delete(map.keys().next().value); map.set(key(cx, cz), v); return v; }, delete: (cx, cz) => map.delete(key(cx, cz)), clear: () => map.clear(), get size() { return map.size; } };
}

/**
 * A cell of a grid (its side must go into SIDE an even number of times): its own number on the ball,
 * `a` and `b`, whole numbers that no other cell of that grid has, and `id`, the same as a word; and ways to lay
 * things in it as they lie on the ball: `at(u, v)` the spot (0..1 each way), `ang` to add to an angle
 * drawn for it (from +x toward +z), `yaw` to add to a turn about the upright (from +z toward +x).
 */
export function cellOf(cx, cz, size) {
  const q = squareAt((cx + 0.5) * size, (cz + 0.5) * size), m = SIDE / size, p = cx - q.i * m + m / 2, r = cz - q.j * m + m / 2;
  const [a, b] = q.spin === 0 ? [p, r] : q.spin === 1 ? [m - 1 - r, p] : q.spin === 2 ? [m - 1 - p, m - 1 - r] : [r, m - 1 - p];
  const at = (u, v) => { u -= 0.5; v -= 0.5; const [s, t] = q.spin === 0 ? [u, v] : q.spin === 1 ? [v, -u] : q.spin === 2 ? [-u, -v] : [-v, u]; return { x: (cx + 0.5 + s) * size, z: (cz + 0.5 + t) * size }; };
  return { a: a + q.face * 1009, b, id: FACES[q.face] + a + ':' + b, face: q.face, spin: q.spin, at, ang: -q.spin * TAU / 4, yaw: q.spin * TAU / 4 };
}
/** A spot's place on the ball as numbers to keep: its face, and how far from the face's middle (m), as the face is numbered. */
export function placeOf(x, z) {
  const q = squareAt(x, z), u = x - q.x, v = z - q.z, [a, b] = q.spin === 0 ? [u, v] : q.spin === 1 ? [-v, u] : q.spin === 2 ? [-u, -v] : [v, -u];
  return { face: q.face, a, b };
}
/** Where on the plane a place on the ball is first met (from home). */
export const spotOf = (p) => ({ x: FIRST[p.face][0] * SIDE + p.a, z: FIRST[p.face][1] * SIDE + p.b });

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
/** Latitude (degrees, north above 0) and longitude (degrees east of home, -180..180) of a spot. */
export function latLon(x, z) {
  const p = wayOut(x, z); let lon = Math.atan2(p[2], p[0]) / RAD - PLANET.home.lon; if (lon > 180) lon -= 360; else if (lon < -180) lon += 360;
  return { lat: Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD, lon };
}
/** Which way is north at a spot: a unit vector on the plane, `{ x, z }` (at home 0, -1). */
export function northAt(x, z) {
  const p = wayOut(x, z), t = [-p[1] * p[0], 1 - p[1] * p[1], -p[1] * p[2]]; waysAlong(x, z);
  const [a, b] = onPlane(t), l = Math.hypot(a, b) || 1; return { x: a / l, z: b / l };
}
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
