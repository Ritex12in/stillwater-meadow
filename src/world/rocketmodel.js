// The rocket (docs/around-the-world.md, "The rocket"): what it looks like, from the bare stones of its pad to the whole ship with frost on
// its tanks. features/rocket.js says where it stands and how far it is built, features/launch.js flies it.
//
// It has eight sections, and each is a list of pieces in the order they are put on. So a section half done is its first few pieces, and
// no state of the work needs a model of its own. What is still missing is drawn in the air in chalk, at its true size.
//
// Made in code with the shape kit of the small things in the wild (world/curioshapes.js), in metres: y = 0 is the ground in the middle of
// the pad, the front (the round window, the open bay) looks toward +z, the tower stands at -x. An angle goes round from the front toward +x.
import * as THREE from 'three';
import { Shape } from './curioshapes.js';
import { TAU, clamp, lerp, smooth, hash } from '../core/math.js';
import { std, weatherize, glowTex } from '../core/materials.js';

/** The sections, in the order they are told in. */
export const SECTIONS = ['pad', 'hull', 'tanks', 'engine', 'shield', 'guidance', 'cabin', 'fuel'];

const WHITE = ['#f5ecda', '#f1e6d1', '#ece0ca', '#f7f0e1'], INSIDE = '#5b4f48', COPPER = '#bd6838', COPPER2 = '#a9572c', COPPER3 = '#cc7d48', BRASS = '#d9aa48', ALU = '#cdd3d4', ALU2 = '#b9c1c4';
const STEEL = '#50606f', STEEL2 = '#5d6e7d', IRON = '#3b434b', TILE = ['#2b2732', '#332d3c', '#231f29', '#3a3345'], EMBER = '#b1512f', RUBBER = '#33343a', HOSE = '#5a5f66';
const STONE = ['#a9a498', '#9b968a', '#b3ad9f', '#918c81', '#a59f90'], SLAB = ['#a39d8f', '#968f82', '#aea797', '#8c867a', '#9f9a8d'], SOOT = '#2e2926', BRICK = ['#b45a3c', '#c46d49', '#9c4b33'], WOOD = ['#a37c52', '#b58d60', '#8f6a45'], DARK = '#6b4a30', ROPE = '#d2b886', CLOTH = '#e9dcc0';
const BLUE = '#7fbfe6', CORAL = '#ef9d84', FROST = '#eaf5fc', GLASS = '#2f5160', LEATHER = '#a2543a';

/** How a surface takes the light: its shine, whether it lights up at dusk, whether it glows when the engine has burned, and how much of a metal it is. */
const FINISH = { dull: [0, 0, 0, 0], paint: [0.5, 0, 0, 0], copper: [0.7, 0, 0, 0.45], brass: [0.75, 0, 0, 0.5], steel: [0.35, 0, 0, 0.25], alu: [0.7, 0, 0, 0.45], tile: [0.85, 0, 0, 0], bell: [0.6, 0, 1, 0.5], glass: [1, 1, 0, 0], pane: [1, 0.6, 0, 0], lamp: [0.4, 0.6, 0, 0], face: [0.1, 0.45, 0, 0], cable: [0.2, 0, 0, 0] };

// ───────────── its shape ─────────────
const PROFILE = [[4.3, 1.96], [5.6, 2.25], [7.5, 2.48], [10.5, 2.6], [13.5, 2.53], [16, 2.31], [18.2, 1.99], [20, 1.66], [21.4, 1.35], [22.8, 0.98], [24, 0.6], [24.9, 0.27], [25.4, 0.06]];
/** How wide the ship is at a height: the one line everything on it follows. */
export function girth(y) {
  const P = PROFILE, n = P.length; if (y <= P[0][0]) return P[0][1]; if (y >= P[n - 1][0]) return P[n - 1][1];
  let i = 0; while (P[i + 1][0] < y) i++;
  const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)], h = c[0] - b[0], t = (y - b[0]) / h;
  const m0 = ((c[1] - a[1]) / (c[0] - a[0])) * h, m1 = ((d[1] - b[1]) / (d[0] - b[0])) * h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m1;
}
/** Heights and places other files need: the top of the stone table the ship stands on, where flame comes out, the window, the tower, the lamps. */
export const PLACES = { table: 1.35, tableR: 4.6, apron: 8, bell: 1.75, top: 25.4, tip: 27, window: [0, 19.1, 2.1], tower: [-6.4, 0], towerTop: 23, arm: 17.55, tanks: [[-3.9, -5.3, 0.9], [-5.75, -3.7, 0.9]], stores: [5.35, 3.3, 1.2], rack: [-4.6, 4.5, 0.65] };
const T = PLACES.tower[0], TOP = PLACES.towerTop, ARM = PLACES.arm;
const at = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
const FINS = [1, 3, 5, 7].map((k) => (k * TAU) / 8);

// ───────────── the kit ─────────────
/** The shape kit, with a finish to each corner, parts by name (what moves is a part of its own), and pieces: `piece()` ends one. */
export class Kit extends Shape {
  constructor(low, seed) { super(low, seed); this.parts = {}; this.finish = FINISH.dull; this.cuts = []; this.spots = []; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; this.on('ground'); }
  on(name) { this.to = this.parts[name] || (this.parts[name] = { p: [], n: [], c: [], f: [], mv: null }); this.name = name; return this; }
  use(name) { this.finish = FINISH[name]; return this; }
  add(geo, color, where, turn, s, o) {
    const n = this.to.p.length, from = (JOINTS[this.name] || [0, [0, 0, 0]])[1]; super.add(geo, color, where, turn, s, o);
    for (let i = n; i < this.to.p.length; i += 3) { this.to.f.push(...this.finish); for (let k = 0; k < 3; k++) { const v = this.to.p[i + k] + from[k]; if (v < this.lo[k]) this.lo[k] = v; if (v > this.hi[k]) this.hi[k] = v; } }
    return this;
  }
  /** What was put in since the last call is one piece of the work: it comes at once, and the sparks fly about its middle. */
  piece() {
    const cut = {}; for (const k in this.parts) cut[k] = this.parts[k].p.length / 3;
    this.cuts.push(cut); this.spots.push(this.lo[0] > this.hi[0] ? [0, 0, 0] : this.lo.map((v, k) => (v + this.hi[k]) / 2)); this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9];
  }
  /** Four-cornered faces, each `[a, b, c, d]` seen anticlockwise from its front. */
  faces(list, color, o) {
    const p = []; for (const [a, b, c, d] of list) { p.push(...a, ...b, ...c); if (d) p.push(...a, ...c, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    return this.add(g, color, undefined, undefined, 1, Object.assign({ foot: false, jit: 0.04 }, o));
  }
  /** A thing between two surfaces: `front(i, j)` and `back(i, j)` give their corners, i to `nx` rightward, j to `ny` upward. */
  slab(nx, ny, front, back, color, behind = color, o = {}) {
    const F = [], B = [], R = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { F.push([front(i, j), front(i + 1, j), front(i + 1, j + 1), front(i, j + 1)]); if (behind) B.push([back(i + 1, j), back(i, j), back(i, j + 1), back(i + 1, j + 1)]); }
    for (let i = 0; i < nx; i++) R.push([back(i, 0), back(i + 1, 0), front(i + 1, 0), front(i, 0)], [front(i, ny), front(i + 1, ny), back(i + 1, ny), back(i, ny)]);
    for (let j = 0; j < ny; j++) R.push([back(0, j), front(0, j), front(0, j + 1), back(0, j + 1)], [front(nx, j), back(nx, j), back(nx, j + 1), front(nx, j + 1)]);
    this.faces(F, color, o); if (behind) { const was = this.name; if (o.hidden) this.on(o.hidden); this.faces(B, behind, o); this.on(was); } this.faces(R, o.rim || color, o);
    return this;
  }
  /** A plate bent to the ship's side: between two angles and two heights, `out` metres off it and `thick` deep. */
  plate(a0, a1, y0, y1, color, { out = 0, thick = 0.07, nx = 3, ny = 1, behind = INSIDE, gap = 0.016, rim, jit } = {}) {
    const g = gap / girth((y0 + y1) / 2), A = (i) => lerp(a0 + g, a1 - g, i / nx), Y = (j) => lerp(y0 + gap, y1 - gap, j / ny);
    return this.slab(nx, ny, (i, j) => at(A(i), girth(Y(j)) + out, Y(j)), (i, j) => at(A(i), girth(Y(j)) + out - thick, Y(j)), color, behind, { rim, jit, hidden: this.name === 'ship' ? 'inner' : null });
  }
  /** A ring lying round the ship's axis: `pts` are [radius, height] of its section, seen anticlockwise. */
  ring(pts, n, color, o = {}) {
    const L = [], from = o.from || 0, to = o.to === undefined ? TAU : o.to;
    for (let i = 0; i < n; i++) { const a = lerp(from, to, i / n), b = lerp(from, to, (i + 1) / n); for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; L.push([at(a, p[0], p[1]), at(b, p[0], p[1]), at(b, q[0], q[1]), at(a, q[0], q[1])]); } }
    return this.faces(L, color, o);
  }
  /** A band round the ship (its corners are where the plates have theirs, half a step round: else a thin one sinks into them). */
  band(y, h, out, n, color, o) { const r = girth(y); return this.ring([[r - 0.05, y - h / 2], [r + out, y - h / 2 + 0.03], [r + out, y + h / 2 - 0.03], [r - 0.05, y + h / 2]], n, color, Object.assign({ from: Math.PI / n, to: Math.PI / n + TAU }, o)); }
  /** Heads of rivets on the ship's side. */
  rivets(list, color = COPPER2, s = 0.032, out = 0.004) {
    const L = []; for (const [a, y] of list) { const r = girth(y) + out, d = s / r, m = at(a, r + s * 0.55, y), p = at(a - d, r, y), q = at(a + d, r, y), u = at(a, r, y + s), l = at(a, r, y - s); L.push([l, q, m], [q, u, m], [u, p, m], [p, l, m]); }
    return this.faces(L, color, { jit: 0.1 });
  }
  /** A bent pipe or hose through points. */
  pipe(pts, r, n, color, o) { for (let i = 0; i + 1 < pts.length; i++) { this.stick(pts[i], pts[i + 1], r, r, n, color, Object.assign({ open: true, foot: false }, o)); if (i && r > 0.03) this.ball(r * 1.04, 0, color, pts[i], 1, undefined, { foot: false }); } return this; }
}
/** A hose hanging between two points, `sag` metres deep, in `n` lengths. */
const hang = (a, b, sag, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]; });
const shade = new THREE.Color();
const mixed = (a, b, k) => '#' + shade.set(a).lerp(new THREE.Color(b), clamp(k, 0, 1)).getHexString();

// ───────────── the eight sections ─────────────
/** How far the open bay reaches to each side of the front (the plates end on the ship's own edges: `facets` round). */
const facets = (S) => (S.low ? 16 : 24), bay = (S) => (S.low ? 1.5 : 2.5) * (TAU / facets(S));
const BAY = [7.6, 14.2], COURSES = [4.4, 6, 7.6, 9.2, 10.8, 12.4, 14.2, 15.8, 17.4];
/** The heights of the plates that go round the ship between two angles, `per` edges wide, staggered as bricks are. */
function plates(S, from, count, per, shift, fn) {
  const w = TAU / facets(S); let i = 0, first = shift ? Math.max(1, per - shift) : per;
  while (i < count) { const n = Math.min(first, count - i); first = per; fn(from + i * w, from + (i + n) * w, n); i += n; }
}

const BUILD = {
  /** 1: the stones it stands on, the ground about them laid with slabs, the tower with its ladder, its arm and its lamps. `lie(x, z)` is the ground's height there. */
  pad(S, lie) {
    S.on('ground').use('dull');
    // the foot of the table goes down into the ground
    const n = S.low ? 12 : 16, piers = 8;
    for (let k = 0; k < piers; k += 2) { for (const j of [k, k + 1]) { const a = ((j + 0.5) / piers) * TAU; S.within([Math.sin(a) * 3.35, 0, Math.cos(a) * 3.35], [0, a, 0], 1, () => { S.box(1.5, 1.5, 2.2, STONE[j % 5], [0, -0.75, 0]); S.box(1.22, 0.52, 2.1, STONE[(j + 1) % 5], [0, 0.26, 0], undefined, { foot: false }); S.box(1.26, 0.46, 2.16, STONE[(j + 3) % 5], [0, 0.74, 0], [0, 0.02, 0], { foot: false }); }); } S.piece(); }
    // what the flame falls on, and is parted by
    S.turned([[2.2, -0.2], [2.05, 0.08], [1.1, 0.42], [0.5, 0.95], [0.12, 1.12]], S.low ? 8 : 12, (x, y) => mixed('#6f675d', SOOT, 0.3 + y * 0.5)); S.piece();
    // the top: a ring of wedge stones, with a course of brick under their edge
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * TAU + 0.006, a1 = ((k + 1) / n) * TAU - 0.006, h = 1.35 - S.r(0, 0.012), c = STONE[(k * 3) % 5], q = (r, y) => [at(a0, r, y), at(a1, r, y)];
      const [a, b] = q(4.6, 0.96), [d, e] = q(4.6, h - 0.05), [f, g] = q(4.53, h), [i, j] = q(1.95, h), [l, m] = q(1.95, 0.96);
      S.faces([[a, b, e, d], [d, e, g, f], [f, g, j, i], [i, j, m, l], [l, m, b, a], [a, d, i, l], [d, f, i], [b, m, j, e], [e, j, g]], (x, y, z) => mixed(c, SOOT, smooth(3.1, 1.9, Math.hypot(x, z)) * 0.75), { jit: 0.1 });
      if (k % 4 === 3) S.piece();
    }
    S.use('copper'); S.ring([[4.62, 1.12], [4.68, 1.13], [4.68, 1.2], [4.62, 1.21]], n, COPPER2); S.use('dull');
    // slabs over the ground, each lying as the ground lies under it
    for (const [r0, r1, m, sh] of [[4.78, 5.84, S.low ? 14 : 18, 0], [5.9, 6.92, S.low ? 17 : 22, 0.4], [6.98, 7.95, S.low ? 20 : 26, 0.1]]) {
      for (let k = 0; k < m; k++) {
        const a0 = ((k + sh) / m) * TAU + 0.05 / r0, a1 = ((k + 1 + sh) / m) * TAU - 0.05 / r0, up = S.r(0.035, 0.075), wide = r1 - S.r(0, 0.05), in0 = r0 + S.r(0, 0.05), c = r0 > 6.9 && k % 2 ? SLAB[3] : SLAB[Math.floor(S.r(0, 5))];
        const am = (a0 + a1) / 2, p = (a, r, e = 0) => { const x = Math.sin(a) * r, z = Math.cos(a) * r; return [x, lie(x, z) + up - e, z]; }, o = [p(a0, in0), p(a0, wide), p(am, wide), p(a1, wide), p(a1, in0), p(am, in0)], u = [p(a0, in0, 0.2), p(a0, wide, 0.2), p(am, wide, 0.2), p(a1, wide, 0.2), p(a1, in0, 0.2), p(am, in0, 0.2)];
        S.faces([[o[0], o[1], o[2], o[5]], [o[5], o[2], o[3], o[4]], ...(S.low ? [1, 2] : [0, 1, 2, 3, 4, 5]).map((i) => { const j = (i + 1) % 6; return [u[i], u[j], o[j], o[i]]; })], c, { jit: 0.06 });
        if (k % 9 === 8) S.piece();
      }
      S.piece();
    }
    // the tower: a footing, four legs with their crossings, lift by lift, and a deck now and then
    S.box(2.3, 1.5, 2.3, STONE[1], [T, -0.55, 0]); S.box(2.05, 0.18, 2.05, STONE[2], [T, 0.28, 0]); S.piece();
    const lifts = 9, w = 0.72, leg = [[-1, -1], [1, -1], [1, 1], [-1, 1]], y = (k) => lerp(0.3, TOP, k / lifts); S.use('steel');
    for (let k = 0; k < lifts; k++) {
      const a = y(k), b = y(k + 1), m = 4;
      for (const [i, j] of leg) S.box(0.13, b - a, 0.13, k % 2 ? STEEL : STEEL2, [T + i * w, (a + b) / 2, j * w], undefined, { foot: false });
      for (let s = 0; s < 4; s++) { const p = leg[s], q = leg[(s + 1) % 4], P0 = [T + p[0] * w, 0, p[1] * w], Q0 = [T + q[0] * w, 0, q[1] * w]; S.stick([P0[0], b - 0.05, P0[2]], [Q0[0], b - 0.05, Q0[2]], 0.045, 0.045, m, STEEL2, { open: true, foot: false }); const f = k % 2 ? [P0, Q0] : [Q0, P0]; S.stick([f[0][0], a, f[0][2]], [f[1][0], b - 0.05, f[1][2]], 0.032, 0.032, 3, STEEL, { open: true, foot: false }); if (!S.low) S.stick([f[1][0], a, f[1][2]], [f[0][0], b - 0.05, f[0][2]], 0.032, 0.032, 3, STEEL, { open: true, foot: false }); }
      if (!S.low) { S.use('copper'); for (const [i, j] of leg) S.box(0.17, 0.1, 0.17, COPPER2, [T + i * w, b - 0.05, j * w], undefined, { foot: false }); S.use('steel'); }
      if (k % 3 === 2) { S.use('dull'); const d = b + 0.02; for (let i = 0; i < 4; i++) S.box(0.5, 0.06, 2.1, WOOD[i % 3], [T - 0.78 + i * 0.52, d, 0], undefined, { foot: false }); S.use('steel'); for (const [i, j] of leg) S.stick([T + i * 0.99, d, j * 0.99], [T + i * 0.99, d + 0.95, j * 0.99], 0.028, 0.028, 4, IRON, { foot: false }); for (let s = 0; s < 4; s++) { if (s === 1 && k === 5) continue; const p = leg[s], q = leg[(s + 1) % 4]; for (const h of S.low ? [0.92] : [0.5, 0.92]) S.stick([T + p[0] * 0.99, d + h, p[1] * 0.99], [T + q[0] * 0.99, d + h, q[1] * 0.99], 0.022, 0.022, 3, IRON, { open: true, foot: false }); } }
      S.piece();
    }
    // the ladder on its front
    for (const sx of [-0.2, 0.2]) S.stick([T + sx, 0.35, w + 0.14], [T + sx, TOP + 0.6, w + 0.14], 0.026, 0.026, 4, BRASS, { foot: false });
    for (let q = 0.6, e = S.low ? 0.66 : 0.36; q < TOP + 0.4; q += e) S.stick([T - 0.2, q, w + 0.14], [T + 0.2, q, w + 0.14], 0.018, 0.018, 3, BRASS, { open: true, foot: false });
    S.piece();
    // the arm to the hatch, with a small striped roof at its end; it swings about its hinge at the tower (`arm` is a part of its own, its hinge at 0)
    S.on('arm'); S.use('dull'); for (let i = 0; i < 6; i++) S.box(0.52, 0.06, 1.0, WOOD[i % 3], [0.3 + i * 0.54, 0, 0], undefined, { foot: false });
    S.use('steel'); for (const z of [-0.5, 0.5]) {
      S.stick([0, -0.06, z], [3.36, -0.06, z], 0.05, 0.05, 4, STEEL, { foot: false }); S.stick([0, 0.95, z], [2.3, 0.95, z], 0.026, 0.026, 4, IRON, { foot: false }); S.stick([0, -0.75, z * 0.6], [2.5, -0.08, z], 0.036, 0.036, 4, STEEL2, { foot: false });
      for (let i = 0; i < 5; i++) S.stick([0.05 + i * 0.56, 0, z], [0.05 + i * 0.56, 0.95, z], 0.02, 0.02, 3, IRON, { open: true, foot: false });
      for (const x of [2.35, 3.25]) S.stick([x, 0, z], [x, 2.0, z], 0.035, 0.035, 4, BRASS, { foot: false });
    }
    S.use('dull'); { const k = S.low ? 4 : 6, p = (i, e) => { const u = i / k; return [2.22 + e * 1.16, 2.0 + Math.sin(u * Math.PI) * 0.34, lerp(-0.62, 0.62, u)]; }; for (let i = 0; i < k; i++) S.faces([[p(i, 0), p(i + 1, 0), p(i + 1, 1), p(i, 1)], [p(i, 1), p(i + 1, 1), p(i + 1, 0), p(i, 0)]], i % 2 ? COPPER : CLOTH); for (const e of [0, 1]) for (let i = 0; i < k; i++) { const a = p(i, e), b = p(i + 1, e), m = [a[0], (a[1] + b[1]) / 2 - 0.2, (a[2] + b[2]) / 2]; S.faces([[a, b, m], [b, a, m]], i % 2 ? COPPER : CLOTH); } }
    S.piece();
    // the crane on top: a mast, and a boom that lies over the ship while work goes on (`crane`, turning about the mast)
    S.on('ground').use('steel'); S.box(1.1, 0.3, 1.1, STEEL, [T, TOP + 0.2, 0], undefined, { foot: false }); S.on('crane'); S.post(0.16, 0.12, 1.7, 6, STEEL2, [0, 0, 0], undefined, { foot: false });
    for (const [oy, oz] of [[0, 0.2], [0, -0.2], [0.34, 0]]) S.stick([0.1, 0.35 + oy, oz], [8.6, 7.0 + oy * 0.4, oz * 0.3], 0.045, 0.035, 4, BRASS, { foot: false });
    for (let i = 0; i < (S.low ? 6 : 11); i++) { const m = S.low ? 6 : 11, p = (t, oy, oz) => [0.1 + 8.5 * t, 0.35 + 6.65 * t + oy * (1 - 0.6 * t), oz * (1 - 0.7 * t)], a = i / m, b = (i + 0.5) / m, c = (i + 1) / m; S.stick(p(a, 0, 0.2), p(b, 0.34, 0), 0.02, 0.02, 3, BRASS, { open: true, foot: false }); S.stick(p(b, 0.34, 0), p(c, 0, 0.2), 0.02, 0.02, 3, BRASS, { open: true, foot: false }); S.stick(p(a, 0, -0.2), p(b, 0.34, 0), 0.02, 0.02, 3, BRASS, { open: true, foot: false }); }
    S.box(1.0, 0.7, 0.8, IRON, [-0.95, 0.45, 0], undefined, { foot: false }); S.use('cable'); S.stick([0, 1.7, 0], [8.5, 7.05, 0], 0.014, 0.014, 3, RUBBER, { open: true, foot: false }); S.stick([0, 1.7, 0], [-1.2, 0.8, 0], 0.014, 0.014, 3, RUBBER, { open: true, foot: false }); S.piece();
    // lamps: storm lanterns about the edge of the slabs, and three up the tower
    S.on('ground'); for (const [a, r] of LAMPS) { const x = Math.sin(a) * r, z = Math.cos(a) * r, h = lie(x, z); S.within([x, h, z], [0, a, 0], 1, () => lantern(S, true)); } S.piece();
    for (const h of TOWER_LAMPS) { S.within([T + 1.02, h, 0.82], [0, 0.7, 0], 1, () => lantern(S, false)); } S.piece();
    // what is to be used, lying ready: crates, a barrel, a coil of rope, planks
    { const [x, z] = PLACES.stores, h = lie(x, z) + 0.05; S.use('dull').within([x, h, z], [0, -0.5, 0], 1, () => stores(S)); } S.piece();
  },
  /** 2: four fins that it stands on, ribs, and plates over them, all but a bay in the front where the tanks go in, and the cabin. */
  hull(S) {
    S.on('ship'); const n = facets(S), w = TAU / n, half = bay(S);
    for (const a of FINS) { fin(S, a); S.piece(); }
    S.on('inner').use('alu'); // ribs: hoops first, then what runs up (what lies inside is a part of its own: once the bay is closed nobody sees it)
    for (const y of [4.45, 6, 7.6, 9.2, 10.8, 12.4, 14.2, 15.8, 17.4, 19.2, 21]) { const r = girth(y) - 0.09; S.ring([[r - 0.13, y - 0.05], [r, y - 0.05], [r, y + 0.05], [r - 0.13, y + 0.05]], n, y % 2 > 1 ? ALU : ALU2); if (y > 6 && y !== 9.2 && y !== 12.4) S.piece(); }
    for (let k = 0; k < 12; k++) { const a = ((k + 0.5) / 12) * TAU, m = S.low ? 5 : 9, L = []; for (let j = 0; j < m; j++) { const y0 = lerp(4.4, 21, j / m), y1 = lerp(4.4, 21, (j + 1) / m), p = (s, y, d) => at(a + (s * 0.05) / girth(y), girth(y) - 0.09 - d, y); L.push([p(-1, y0, 0), p(1, y0, 0), p(1, y1, 0), p(-1, y1, 0)], [p(1, y0, 0.09), p(-1, y0, 0.09), p(-1, y1, 0.09), p(1, y1, 0.09)], [p(1, y0, 0), p(1, y0, 0.09), p(1, y1, 0.09), p(1, y1, 0)], [p(-1, y0, 0.09), p(-1, y0, 0), p(-1, y1, 0), p(-1, y1, 0.09)]); } S.faces(L, k % 2 ? ALU : ALU2); if (k % 3 === 2) S.piece(); }
    S.on('ship'); // plates, course by course from the bottom
    for (let c = 0; c + 1 < COURSES.length; c++) {
      const y0 = COURSES[c], y1 = COURSES[c + 1], open = y0 >= BAY[0] - 0.01 && y1 <= BAY[1] + 0.01, from = open ? half : -half + (c % 2) * w, count = open ? n - Math.round((2 * half) / w) : n; let k = 0; const riv = [];
      plates(S, from, count, 3, open && c % 2 ? 1 : 0, (a0, a1, m) => {
        S.use('paint'); const odd = hash(c * 7 + k, 31); S.plate(a0, a1, y0, y1, odd > 0.93 && !S.low ? ALU : WHITE[Math.floor(odd * 3.99)], { nx: m });
        if (!S.low) for (let i = 0; i <= 3; i++) { const y = lerp(y0 + 0.14, y1 - 0.14, i / 3); riv.push([a0 + 0.1 / girth(y), y], [a1 - 0.1 / girth(y), y]); if (i < 3) riv.push([lerp(a0, a1, (i + 0.5) / 3), y0 + 0.14], [lerp(a0, a1, (i + 0.5) / 3), y1 - 0.14]); }
        if (++k % 3 === 0) S.piece();
      });
      S.use('copper'); if (riv.length) S.rivets(riv, COPPER); S.piece();
    }
    // copper bands, and a frame round the bay
    S.use('copper'); for (const [y, h, o] of [[6, 0.16, 0.05], [14.2, 0.2, 0.06], [15.02, 0.07, 0.035], [17.4, 0.24, 0.07]]) S.band(y, h, o, n, COPPER);
    for (const s of [-1, 1]) { const m = S.low ? 3 : 5, a = s * half; S.slab(1, m, (i, j) => { const y = lerp(BAY[0], BAY[1], j / m); return at(a + ((i - 0.5) * 0.17) / girth(y), girth(y) + 0.045, y); }, (i, j) => { const y = lerp(BAY[0], BAY[1], j / m); return at(a + ((i - 0.5) * 0.17) / girth(y), girth(y) - 0.2, y); }, COPPER2); }
    S.band(BAY[0], 0.16, 0.05, S.low ? 3 : 5, COPPER2, { from: -half, to: half }); S.piece();
  },
  /** 3: the two tanks, one above the other, and the pipes down from them. */
  tanks(S) {
    S.on('inner'); const n = S.low ? 12 : 20, dome = (r, y, h, up, m) => Array.from({ length: m + 1 }, (_, i) => { const t = (i / m) * (Math.PI / 2); return up ? [Math.cos(t) * r, y + Math.sin(t) * h] : [Math.sin(t) * r, y - Math.cos(t) * h]; }), m = S.low ? 3 : 5;
    S.use('alu'); S.turned(dome(1.98, 7.5, 1.0, false, m), n, ALU2, undefined, undefined, 1, { foot: false }); S.piece();
    S.turned([[1.98, 7.5], [1.98, 8.5]], n, ALU); S.piece(); S.use('paint').turned([[1.99, 8.5], [1.99, 9.2]], n, BLUE); S.piece(); S.use('alu').turned([[1.98, 9.2], [1.98, 9.75]], n, ALU); S.turned(dome(1.98, 9.75, 0.85, true, m), n, ALU2); S.piece();
    S.use('copper'); for (const y of [7.55, 8.5, 9.2, 9.72]) S.ring([[1.96, y - 0.05], [2.04, y - 0.05], [2.04, y + 0.05], [1.96, y + 0.05]], n, COPPER); S.piece();
    S.use('alu'); S.turned(dome(1.86, 12.3, 1.45, false, m + 1), n, ALU, undefined, undefined, 1, { foot: false }); S.piece(); S.use('paint').turned([[1.87, 12.3], [1.87, 12.72]], n, CORAL); S.use('alu').turned(dome(1.86, 12.72, 1.3, true, m + 1), n, ALU2); S.piece();
    S.use('copper'); for (const y of [12.28, 12.74]) S.ring([[1.84, y - 0.05], [1.93, y - 0.05], [1.93, y + 0.05], [1.84, y + 0.05]], n, COPPER); S.piece();
    const p = S.low ? 5 : 8; S.pipe([at(0.42, 1.7, 13.2), at(0.44, 2.2, 12.6), at(0.44, 2.24, 11), at(0.44, 2.22, 9), at(0.44, 2.14, 7.6), at(0.44, 1.6, 6.6), at(0.44, 0.9, 5.2)], 0.085, p, COPPER); S.pipe([at(-0.4, 0.9, 6.55), at(-0.4, 1.3, 6.2), at(-0.4, 1.0, 5)], 0.11, p, COPPER3); S.piece();
    S.use('brass'); for (const y of [11, 8.8]) S.box(0.34, 0.14, 0.2, BRASS, at(0.44, 2.2, y), [0, 0.44, 0], { foot: false }); S.stick(at(0.2, 2.02, 10.75), at(0.2, 2.3, 10.75), 0.1, 0.1, p, BRASS, { foot: false }); S.use('dull').add(new THREE.CircleGeometry(0.17, S.low ? 8 : 12), '#f4efe0', at(0.2, 2.31, 10.75), [0, 0.2, 0], 1, { jit: 0, foot: false }); S.piece();
  },
  /** 4: the engine: a chamber with its pumps, and the bell under it, cooled by pipes that run down it. */
  engine(S) {
    S.on('ship'); const n = S.low ? 14 : 24, p = S.low ? 5 : 8, bell = [[0.42, 3.42], [0.5, 3.2], [0.72, 2.85], [0.96, 2.45], [1.16, 2.1], [1.3, 1.75]];
    S.use('steel'); S.turned([[0.1, 3.95], [0.72, 4.02], [0.8, 4.35], [0.62, 4.7], [0.1, 4.8]], n / 2, IRON); S.piece();
    S.use('copper'); S.turned([[0.42, 3.42], [0.5, 3.6], [0.62, 3.8], [0.6, 4.05]], n / 2, COPPER2); S.piece();
    S.use('bell'); for (let j = 0; j + 1 < bell.length; j++) { const L = [], D = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, k = S.low ? 0 : 0.03, q = (e, h, s) => at(e, h[0] + s, h[1]), m = (a + b) / 2, A = bell[j + 1], B = bell[j]; if (S.low) L.push([q(a, A, 0), q(b, A, 0), q(b, B, 0), q(a, B, 0)]); else L.push([q(a, A, 0), q(m, A, k), q(m, B, k), q(a, B, 0)], [q(m, A, k), q(b, A, 0), q(b, B, 0), q(m, B, k)]); D.push([q(b, A, -0.05), q(a, A, -0.05), q(a, B, -0.05), q(b, B, -0.05)]); } S.faces(L, (x, y) => mixed(COPPER, '#5d3a34', smooth(2.5, 1.7, y) * 0.75), { jit: 0.1 }); S.faces(D, (x, y) => mixed('#6b4a3e', SOOT, smooth(3.2, 1.9, y)), { jit: 0.06 }); if (j % 2) S.piece(); }
    S.use('copper'); for (const y of [3.0, 2.45, 1.8]) { const r = lerp(...(y > 2.9 ? [0.62, 0.62] : y > 2 ? [0.96, 0.96] : [1.3, 1.3]), 0); S.ring([[r, y - 0.05], [r + 0.075, y - 0.05], [r + 0.075, y + 0.05], [r, y + 0.05]], n, y < 2 ? COPPER3 : BRASS); } S.piece();
    for (const s of [-1, 1]) { S.use('brass'); S.within([s * 0.95, 4.02, 0.36], [0, 0, 0], 1, () => { S.post(0.27, 0.27, 0.62, p + 2, BRASS, [0, -0.3, 0], undefined, { foot: false }); S.post(0.32, 0.32, 0.07, p + 4, COPPER2, [0, 0.02, 0], undefined, { foot: false }); S.ball(0.27, 0, IRON, [0, 0.36, 0], [1, 0.6, 1], undefined, { foot: false }); }); S.use('copper').pipe([[s * 0.95, 3.7, 0.36], [s * 1.0, 3.35, 0.3], [s * 0.72, 3.05, 0.12]], 0.07, p, COPPER3); S.pipe([[s * 0.95, 4.3, 0.36], [s * 0.8, 4.75, 0.2], [s * 0.5, 5.0, 0]], 0.08, p, COPPER); S.piece(); }
  },
  /** 5: the heat shield: black glass in tiles that overlap like a roof's, flaring out over the engine, the last row of brick. */
  shield(S) {
    S.on('ship').use('tile'); const n = facets(S), row = [[3.72, 2.66], [4.3, 2.46], [4.9, 2.36], [5.5, 2.4], [6.02, 2.47]], r = (y) => { let i = 0; while (i < 3 && row[i + 1][0] < y) i++; return lerp(row[i][1], row[i + 1][1], clamp((y - row[i][0]) / (row[i + 1][0] - row[i][0]), 0, 1)); };
    S.ring([[1.55, 4.12], [2.5, 3.92], [2.36, 4.5], [1.6, 4.3]], n, '#4a4048'); S.piece(); // the plate the tiles hang on
    for (let j = 0; j < 4; j++) {
      const y0 = [3.66, 4.2, 4.74, 5.28][j], y1 = y0 + 0.78;
      for (let i = 0; i < n; i++) {
        const a0 = ((i + (j % 2) * 0.5) / n) * TAU + 0.007, a1 = a0 + TAU / n - 0.014, am = (a0 + a1) / 2, drop = j ? 0.14 : 0, q = (a, y, o) => at(a, r(y) + o, y), lift = 0.075, c = j === 0 ? BRICK[i % 3] : TILE[Math.floor(hash(i, j * 17) * 4)]; S.use(j ? 'tile' : 'dull');
        const A = q(a0, y0, lift), B = q(am, y0 - drop, lift), D = q(a1, y0, lift), E = q(a1, y1, 0.02), F = q(am, y1, 0.02), G = q(a0, y1, 0.02), a = q(a0, y0, 0), b = q(am, y0 - drop, 0), d = q(a1, y0, 0);
        S.faces([[A, B, F, G], [B, D, E, F], [a, b, B, A], [b, d, D, B], [a, A, G], [D, d, E]], c, { jit: 0.09 }); if (!j) S.faces([[d, b, F, E], [b, a, G, F]], '#5a3a34', { jit: 0.09 }); if (i % (n / 4) === n / 4 - 1) S.piece();
      }
    }
    S.use('copper').band(6.06, 0.16, 0.12, n, COPPER); S.piece();
  },
  /** 6: guidance: the nose, with its copper tip, instruments behind small round panes, the antenna and a dish that looks about (`dish`). */
  guidance(S) {
    S.on('ship'); const n = facets(S), ys = [21.05, 21.9, 22.8, 23.7, 24.35];
    S.use('copper').band(21, 0.2, 0.06, n, COPPER); S.piece();
    for (let q = 0; q < 4; q++) { S.use('paint'); for (let j = 0; j < 3; j++) S.plate((q / 4) * TAU, ((q + 1) / 4) * TAU, ys[j], ys[j + 1], WHITE[(q + j) % 4], { nx: n / 4 }); S.piece(); }
    S.use('copper'); for (let j = 0; j < 4; j++) { const y0 = lerp(23.7, 25.4, j / 4), y1 = lerp(23.7, 25.4, (j + 1) / 4), L = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; L.push([at(a, girth(y0) + 0.03, y0), at(b, girth(y0) + 0.03, y0), at(b, girth(y1) + 0.03, y1), at(a, girth(y1) + 0.03, y1)]); } S.faces(L, j % 2 ? COPPER3 : COPPER, { jit: 0.08 }); } S.band(23.7, 0.12, 0.06, n, COPPER2); S.piece();
    for (const a of [-0.62, 0, 0.62, Math.PI]) { const y = 21.62, r = girth(y) + 0.02; S.within(at(a, r, y), [-0.38, a, 0], 1, () => port(S, 0.17, S.low ? 8 : 12, a ? BLUE : CORAL)); } S.piece();
    S.use('brass'); S.stick([0, 25.3, 0], [0, 26.8, 0], 0.045, 0.022, 5, BRASS, { foot: false }); for (const [y, l] of [[25.95, 0.34], [26.3, 0.22]]) S.stick([-l, y, 0], [l, y, 0], 0.016, 0.016, 4, BRASS, { foot: false }); S.use('lamp').ball(0.085, S.low ? 0 : 1, '#ff9a5a', [0, 26.86, 0], 1, undefined, { foot: false, jit: 0 }); S.piece();
    { const y = 22.35, r = girth(y); S.use('steel').stick(at(1.05, r - 0.05, y - 0.1), at(1.05, r + 0.42, y + 0.18), 0.05, 0.04, 5, IRON, { foot: false }); S.on('dish'); const m = S.low ? 10 : 16; S.use('alu'); S.add(new THREE.LatheGeometry([[0.02, 0], [0.24, 0.05], [0.42, 0.15], [0.55, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), m).rotateX(Math.PI / 2), '#f0e8d8', [0, 0, 0.08], undefined, 1, { foot: false, sheet: true }); S.use('copper'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; S.stick([Math.sin(a) * 0.4, Math.cos(a) * 0.4, 0.24], [0, 0, 0.62], 0.012, 0.012, 3, COPPER, { open: true, foot: false }); } S.ball(0.06, 0, COPPER, [0, 0, 0.62], 1, undefined, { foot: false }); S.ball(0.1, 0, IRON, [0, 0, 0], 1, undefined, { foot: false }); } S.piece();
  },
  /** 7: the cabin: plates, the round window, a hatch on the tower's side, two seats that show against the light; and two suits on a rack by the tower (`suits`: worn on the way). */
  cabin(S, lie) {
    S.on('ship'); const n = facets(S), w = TAU / n, y0 = 17.4, y1 = 21; const rows = [17.5, 18.7, 19.85, 20.95];
    S.use('dull'); S.ring([[0.3, 17.5], [girth(17.6) - 0.24, 17.5], [girth(17.6) - 0.24, 17.6], [0.3, 17.6]], n / 2, WOOD[1]); for (const s of [-0.5, 0.5]) S.within([s, 17.6, 0.15], [0, 0, 0], 1, () => { S.box(0.62, 0.3, 0.62, LEATHER, [0, 0.25, 0.1], undefined, { foot: false }); S.box(0.62, 0.95, 0.18, LEATHER, [0, 0.72, -0.24], [-0.14, 0, 0], { foot: false }); S.box(0.36, 0.26, 0.16, '#c9704e', [0, 1.3, -0.33], [-0.14, 0, 0], { foot: false }); S.box(0.5, 0.12, 0.5, IRON, [0, 0.05, 0.05], undefined, { foot: false }); }); S.piece();
    for (let j = 0; j < 3; j++) { let k = 0; const riv = []; plates(S, (j % 2) * w - w * 1.5, n, 3, 0, (a0, a1, m) => { S.use('paint').plate(a0, a1, rows[j], rows[j + 1], WHITE[(k * 5 + j) % 4], { nx: m }); if (!S.low) for (let i = 0; i < 3; i++) { const y = lerp(rows[j] + 0.16, rows[j + 1] - 0.16, i / 2); riv.push([a0 + 0.09 / girth(y), y], [a1 - 0.09 / girth(y), y]); } if (++k % 4 === 0) S.piece(); }); if (riv.length) { S.use('copper').rivets(riv, COPPER); } }
    // the window: a collar like a diver's helmet, bolts round it, and glass
    S.within([0, 19.1, 0], undefined, 1, () => {
      const m = S.low ? 14 : 24, ring = (pts, c) => S.faces(Array.from({ length: m }, (_, i) => pts.slice(0, -1).map((p, k) => { const q = pts[k + 1], a = (i / m) * TAU, b = ((i + 1) / m) * TAU, P = (e, [r, z]) => [Math.cos(e) * r, Math.sin(e) * r, z]; return [P(a, p), P(b, p), P(b, q), P(a, q)]; })).flat(), c, { jit: 0.07 });
      S.use('copper'); ring([[1.06, 1.42], [1.06, 2.0], [1.0, 2.12], [0.88, 2.14], [0.8, 2.04], [0.8, 1.94]], COPPER); S.piece();
      if (!S.low) for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; S.use('brass').add(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 6).rotateX(Math.PI / 2), BRASS, [Math.cos(a) * 0.94, Math.sin(a) * 0.94, 2.14], undefined, 1, { foot: false }); }
      // (glass: a shallow dome, lighter where the sky would show in it, and a streak of light painted across)
      S.use('glass'); const D = [], q = (r, a) => [Math.cos(a) * r, Math.sin(a) * r, 1.97 + 0.1 * (1 - (r / 0.82) ** 2)], rs = [0, 0.3, 0.58, 0.82]; for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) { const a = (i / m) * TAU, b = ((i + 1) / m) * TAU; D.push([q(rs[k], a), q(rs[k + 1], a), q(rs[k + 1], b), q(rs[k], b)]); }
      S.faces(D, (x, y) => mixed(mixed('#21404e', '#4d7f90', smooth(-0.8, 0.8, y + x * 0.2)), '#cfe8ea', smooth(0.09, 0.03, Math.abs(x - y * 0.6 + 0.36)) * 0.55), { jit: 0.05 });
      S.on('crew1'); atWindow(S, -0.29, 0.06, { hair: '#4a2c20', ring: COPPER }); S.on('crew2'); atWindow(S, 0.31, -0.01, { hair: '#4a2c21', ring: '#4f8aa6', bun: true }); S.on('crew3'); petAtWindow(S, 0.02, -0.4); S.on('ship');
    }); S.piece();
    for (const a of [-0.98, 0.98]) S.within(at(a, girth(19.3) - 0.02, 19.3), [-0.17, a, 0], 1, () => port(S, 0.33, S.low ? 10 : 16)); S.piece();
    // the hatch, a step under it, and its wheel
    S.within(at(-Math.PI / 2, girth(18.55) - 0.05, 18.5), [-0.13, -Math.PI / 2, 0], 1, () => { S.use('copper').box(1.12, 1.86, 0.2, COPPER, undefined, undefined, { foot: false }); S.use('paint').box(0.92, 1.66, 0.27, WHITE[1], undefined, undefined, { foot: false }); S.use('brass').add(new THREE.TorusGeometry(0.19, 0.03, 4, S.low ? 8 : 14), BRASS, [0, 0.05, 0.2], undefined, 1, { foot: false }); for (const a of [0, 1.05, 2.1]) S.stick([Math.cos(a) * 0.19, 0.05 + Math.sin(a) * 0.19, 0.2], [-Math.cos(a) * 0.19, 0.05 - Math.sin(a) * 0.19, 0.2], 0.016, 0.016, 3, BRASS, { foot: false }); for (const y of [-0.6, 0.6]) S.box(0.14, 0.2, 0.32, COPPER2, [-0.48, y, 0], undefined, { foot: false }); }); S.piece();
    S.use('copper').band(y0 + 0.02, 0.1, 0.09, n, COPPER2); S.band(y1 - 0.03, 0.1, 0.045, n, COPPER2); S.piece();
    { const [x, z] = PLACES.rack; S.on('suits'); S.within([x, lie(x, z) + 0.06, z], [0, -0.55, 0], 1, () => { S.use('dull'); for (const s of [-0.85, 0.85]) { S.stick([s, -0.3, -0.15], [s, 1.62, -0.15], 0.05, 0.045, 5, WOOD[0]); S.box(0.1, 0.1, 0.7, DARK, [s, 0.05, -0.1]); } S.stick([-0.95, 1.56, -0.15], [0.95, 1.56, -0.15], 0.04, 0.04, 5, WOOD[1]); suit(S, -0.42, '#f1e8d6', COPPER); suit(S, 0.42, '#f1e8d6', '#4f8aa6'); }); } S.piece();
  },
  /** 8: fuel: two tanks beside the tower with hoses to the ship, plates over the bay with a pane for each tank, and frost where it is cold. */
  fuel(S, lie) {
    S.on('ground'); const m = S.low ? 10 : 16;
    PLACES.tanks.forEach(([x, z], k) => { const h = lie(x, z), c = k ? CORAL : BLUE, r = 0.78; S.within([x, h, z], [0, -0.7, 0], 1, () => {
      S.use('dull'); S.box(1.7, 0.7, 1.7, STONE[k + 1], [0, -0.2, 0]); S.use('steel'); for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) S.stick([i * 0.55, 0.1, j * 0.55], [i * 0.5, 0.75, j * 0.5], 0.06, 0.06, 5, IRON);
      S.use('paint'); S.turned([[0.05, 0.42], [0.42, 0.48], [0.68, 0.62], [r, 0.9], [r, 1.7]], m, WHITE[1], undefined, undefined, 1, { foot: false }); S.turned([[r + 0.01, 1.7], [r + 0.01, 2.2]], m, c); S.turned([[r, 2.2], [r, 2.6], [0.68, 2.88], [0.42, 3.02], [0.05, 3.08]], m, WHITE[0]); S.use('copper'); for (const y of [0.92, 1.7, 2.2, 2.58]) S.ring([[r - 0.02, y - 0.035], [r + 0.045, y - 0.035], [r + 0.045, y + 0.035], [r - 0.02, y + 0.035]], m, COPPER);
      S.use('brass').post(0.12, 0.12, 0.3, 6, BRASS, [0, 3.0, 0], undefined, { foot: false }); S.box(0.36, 0.06, 0.06, EMBER, [0, 3.36, 0], undefined, { foot: false }); S.use('dull'); S.add(new THREE.CircleGeometry(0.15, 10), '#f4efe0', [0, 1.35, r + 0.02], undefined, 1, { jit: 0, foot: false });
    }); S.use('cable'); S.pipe(hang([x, h + 3.2, z], [T + (k ? -0.3 : 0.3), 8 + k * 0.5, -0.86], 1.1, S.low ? 5 : 9), 0.075, S.low ? 4 : 6, k ? '#8f6f68' : HOSE); S.piece(); });
    // up the tower, and across: these fall away at the launch (`hoses`, two of them, each hung from the tower)
    S.use('cable'); [[0.3, 9.6, HOSE], [-0.3, 12.6, '#8f6f68']].forEach(([x, y, c], k) => { S.on('ground').pipe([[T + x, 8 + k * 0.5, -0.86], [T + x, y - 0.4, -0.86], [T + x + 0.2, y + 0.2, -0.7], [T + 0.8, y + 0.3, 0]], 0.075, S.low ? 4 : 6, c); S.on('hose' + k); S.pipe(hang([0, 0, 0], [-T - 0.8 - girth(y - 0.3) - 0.06, -0.6, 0], 0.7, S.low ? 5 : 10), 0.09, S.low ? 5 : 7, c); S.use('brass'); S.post(0.13, 0.13, 0.22, 7, BRASS, [-T - 0.8 - girth(y - 0.3) - 0.14, -0.6, 0], [0, 0, -Math.PI / 2], { foot: false }); S.use('cable'); S.piece(); });
    // the bay is closed: two leaves, with a pane for each tank
    S.on('ship'); const half = bay(S), mid = S.low ? 1 : 2, w = TAU / facets(S);
    for (const [y0, y1] of [[7.6, 9.2], [9.2, 10.8], [10.8, 12.4], [12.4, 14.2]]) { S.use('paint'); const a = S.low ? [-half, -half + w, half] : [-half, -half + w * mid, half]; for (let i = 0; i < 2; i++) S.plate(a[i], a[i + 1], y0, y1, WHITE[(i + Math.round(y0)) % 4], { nx: Math.round((a[i + 1] - a[i]) / w) }); if (!S.low) { const L = []; for (let i = 0; i < 4; i++) for (const e of [a[0] + 0.07, a[1] - 0.045, a[1] + 0.045, a[2] - 0.07]) L.push([e, lerp(y0 + 0.15, y1 - 0.15, i / 3)]); S.use('copper').rivets(L, COPPER); } S.piece(); }
    for (const [y, c] of [[9.1, '#8fd0ff'], [12.55, '#ffb3a0']]) S.within(at(0, girth(y) + 0.0, y), [girthTilt(y), 0, 0], 1, () => port(S, 0.3, S.low ? 10 : 16, c)); S.piece();
    // frost: a rime on the plates where the cold tanks are, thickest under the bands, with small icicles
    for (const [y0, y1, m0, most] of [[7.7, 10.7, 6, 0.8], [11.1, 14.08, 6, 0.95]]) { const N = facets(S), cold = (i, j) => { const u = j / m0; return clamp(most * (0.35 + 0.75 * u * u) * (0.62 + 0.55 * hash(i % N, Math.round(y0) + j * 3)) * smooth(0, 0.14, u), 0, 1); }, C = [], D = [], Y = (j) => lerp(y0, y1, j / m0);
      for (let i = 0; i < N; i++) for (let j = 0; j < m0; j++) { const p = (a, b) => at(((a + 0.5) / N) * TAU, girth(Y(b)) + 0.014, Y(b)); C.push([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]); D.push([cold(i, j), cold(i + 1, j), cold(i + 1, j + 1), cold(i, j + 1)]); }
      S.finish = [0.3, 0, 0, 0.75]; const n0 = S.to.f.length; S.faces(C, FROST, { jit: 0 }); D.forEach((d, q) => [0, 1, 2, 0, 2, 3].forEach((e, k) => { S.to.f[n0 + (q * 6 + k) * 4 + 3] = 0.75 + 0.25 * d[e]; })); }
    S.use('paint'); for (const y of [14.08, 5.9]) for (let i = 0; i < (S.low ? 18 : 46); i++) { const a = ((i + hash(i, 3) * 0.7) / (S.low ? 18 : 46)) * TAU, l = 0.1 + 0.26 * hash(i, y); S.add(new THREE.ConeGeometry(0.028, l, 4).rotateX(Math.PI), '#dff0fa', at(a, girth(y) + (y < 6 ? 0.15 : 0.045), y - l / 2), undefined, 1, { foot: false }); } S.piece();
  },
};
const girthTilt = (y) => Math.atan((girth(y + 0.2) - girth(y - 0.2)) / 0.4);
/** Where the storm lanterns stand on the slabs `[angle, radius]`, and how high the tower's own hang. */
const LAMPS = [0.42, 1.32, 2.2, 3.0, 5.35, 5.86].map((a) => [a, 7.62]), TOWER_LAMPS = [7.2, 15.1, 22.2];
/** Every lamp's flame, for the light about it: `[x, y, z, how wide]`. */
export const FLAMES = [...LAMPS.map(([a, r]) => [Math.sin(a) * r, 1.24, Math.cos(a) * r, 2.3]), ...TOWER_LAMPS.map((h) => [T + 1.24, h - 0.02, 1.02, 2.6])];

function lantern(S, post) {
  const y = post ? 1.05 : -0.16; S.use('dull'); if (post) { S.stick([0, -0.35, 0], [0, 1.02, 0], 0.07, 0.05, 5, DARK); S.box(0.24, 0.05, 0.24, WOOD[0], [0, 1.03, 0]); } else S.use('steel').stick([-0.25, 0.32, 0], [0.02, 0.32, 0], 0.02, 0.02, 4, IRON, { foot: false });
  S.use('steel').box(0.2, 0.04, 0.2, IRON, [0, y + 0.02, 0], undefined, { foot: false }); S.use('lamp').box(0.15, 0.27, 0.15, '#fff0cf', [0, y + 0.18, 0], undefined, { foot: false, jit: 0 }); S.use('copper').post(0.17, 0.05, 0.13, 4, COPPER2, [0, y + 0.32, 0], [0, Math.PI / 4, 0], { foot: false });
  if (!S.low) for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) S.box(0.022, 0.28, 0.022, IRON, [i * 0.082, y + 0.18, j * 0.082], undefined, { foot: false });
}
/** A small round pane in a copper rim, looking toward +z. */
function port(S, r, n, tint = null) {
  const P = (e, q, z) => [Math.cos(e) * q, Math.sin(e) * q, z], ring = [[r * 1.42, -0.12], [r * 1.42, 0.05], [r * 1.24, 0.1], [r, 0.05], [r, -0.01]], L = [], G = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU; for (let k = 0; k < 4; k++) L.push([P(a, ...ring[k]), P(b, ...ring[k]), P(b, ...ring[k + 1]), P(a, ...ring[k + 1])]); G.push([[0, 0, 0.03], P(a, r, 0.005), P(b, r, 0.005)]); }
  S.use('copper').faces(L, COPPER, { jit: 0.07 }); S.use(tint ? 'pane' : 'glass').faces(G, tint ? (x, y) => mixed(tint, '#24485a', smooth(r * 0.35, -r, y) * 0.55) : (x, y) => mixed('#24485a', '#6fa3b0', smooth(-r, r, y + x * 0.3)), { jit: 0.05 });
}
function stores(S) {
  const crate = (x, y, z, s, turn, c) => S.within([x, y, z], [0, turn, 0], 1, () => { S.box(s, s, s, c, [0, s / 2, 0]); if (!S.low) for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.box(0.09, s + 0.03, 0.09, DARK, [sx * (s / 2 - 0.02), s / 2, sz * (s / 2 - 0.02)]); S.box(s + 0.05, 0.09, s + 0.05, DARK, [0, s - 0.02, 0], undefined, { foot: false }); });
  crate(-0.35, 0, -0.35, 0.92, 0.1, WOOD[0]); crate(-0.28, 0.94, -0.32, 0.66, 0.42, WOOD[1]); crate(0.62, 0, -0.5, 0.7, -0.24, WOOD[2]);
  S.turned([[0.26, 0], [0.34, 0.24], [0.36, 0.45], [0.34, 0.66], [0.26, 0.9]], S.low ? 7 : 10, WOOD[0], [0.62, 0, 0.42]); S.add(new THREE.CircleGeometry(0.26, S.low ? 7 : 10).rotateX(-Math.PI / 2), WOOD[1], [0.62, 0.885, 0.42]); S.use('copper'); for (const [y, r] of [[0.2, 0.34], [0.7, 0.34]]) S.post(r, r, 0.07, S.low ? 7 : 10, COPPER2, [0.62, y - 0.03, 0.42], undefined, { open: true }); S.use('dull');
  for (let i = 0; i < (S.low ? 2 : 4); i++) S.add(new THREE.TorusGeometry(0.27 - i * 0.012, 0.045, 4, S.low ? 8 : 12).rotateX(Math.PI / 2), ROPE, [-0.42, 0.05 + i * 0.075, 0.6]); for (let i = 0; i < 4; i++) S.box(1.9, 0.06, 0.24, WOOD[i % 3], [0.05 + (i % 2) * 0.06, 0.04 + (i >> 1) * 0.07, 1.12 + (i % 2) * 0.27], [0, 0.03 * i, 0]);
}
/** A suit for the way, hanging by its shoulders, its helmet over it. */
function suit(S, x, c, trim) {
  const n = S.low ? 6 : 9; S.use('dull'); S.turned([[0.12, 0.62], [0.17, 0.7], [0.19, 0.95], [0.21, 1.22], [0.15, 1.36], [0.09, 1.4]], n, c, [x, 0, 0], undefined, [1, 1, 0.72], { foot: false });
  for (const s of [-1, 1]) { S.stick([x + s * 0.09, 0.66, 0], [x + s * 0.11, 0.2, 0.02], 0.085, 0.075, n - 2, c, { foot: false }); S.box(0.15, 0.13, 0.24, trim, [x + s * 0.11, 0.13, 0.05], undefined, { foot: false }); S.stick([x + s * 0.18, 1.3, 0], [x + s * 0.27, 0.82, 0.03], 0.07, 0.055, n - 2, c, { foot: false }); S.ball(0.07, 0, trim, [x + s * 0.275, 0.77, 0.03], 1, undefined, { foot: false }); }
  S.box(0.2, 0.15, 0.05, trim, [x, 1.1, 0.15], undefined, { foot: false }); S.use('copper').add(new THREE.TorusGeometry(0.13, 0.03, 4, n).rotateX(Math.PI / 2), trim === COPPER ? COPPER : BRASS, [x, 1.4, 0], undefined, 1, { foot: false });
  S.use('paint').ball(0.19, 1, c, [x, 1.58, 0], 1, undefined, { foot: false }); S.use('glass').ball(0.155, 1, '#3f7383', [x, 1.58, 0.062], [1, 0.82, 0.92], undefined, { foot: false });
}
/** Somebody at the window looking out, as heads and shoulders in low relief on its glass (a dome that rises 0.1 in its middle); `x`, `y`: where on it the face is. (They were two flat dark discs: from the ship's side, three metres off, two black blots.) */
function atWindow(S, x, y, { hair, ring, bun }) {
  const n = S.low ? 1 : 2, o = { foot: false, jit: 0.02 }, on = (a, b, d) => [x + a, y + b, 1.985 + 0.1 * Math.max(0, 1 - ((x + a) ** 2 + (y + b) ** 2) / 0.67) + d], put = (r, c, a, b, d, s, k = n) => S.ball(r, k, c, on(a, b, d), s, undefined, o);
  S.use('face'); put(0.26, '#e6dcc8', 0, -0.42, 0, [1, 0.84, 0.2]); put(0.15, ring, 0, -0.215, 0.03, [1, 0.34, 0.26]);
  put(0.205, hair, 0, 0.035, 0.005, [1, 1.02, 0.28]); if (bun) { put(0.09, hair, 0.03, 0.255, 0.01, [1.1, 0.95, 0.4]); put(0.07, '#f2a0ad', 0.02, 0.19, 0.03, [1.2, 0.4, 0.4], 1); }
  put(0.165, '#f3c7a3', 0, -0.025, 0.035, [1, 0.98, 0.28]); put(0.16, hair, 0.01, 0.085, 0.052, [1.02, 0.44, 0.24]); for (const s of [-1, 1]) put(0.05, hair, s * 0.158, 0.0, 0.05, [0.6, 1.5, 0.4], 1);
  const eye = S.low ? 0 : 1; for (const s of [-1, 1]) { put(0.028, '#3a241b', s * 0.062, -0.035, 0.079, [1, 1.35, 0.45], eye); if (!S.low) { put(0.0085, '#ffffff', s * 0.062 + 0.009, -0.02, 0.09, 1, 0); put(0.032, '#ee9f8d', s * 0.098, -0.085, 0.062, [1, 0.62, 0.3], 1); } } put(0.028, '#a34d40', 0, -0.098, 0.075, [1, 0.42, 0.35], eye);
}
/** And the pet between them, in white: its coat is laid over it (RocketModel.coat). */
function petAtWindow(S, x, y) {
  const n = S.low ? 0 : 1, o = { foot: false, jit: 0.02 }, on = (a, b, d) => [x + a, y + b, 1.985 + 0.1 * Math.max(0, 1 - ((x + a) ** 2 + (y + b) ** 2) / 0.67) + d], put = (r, c, a, b, d, s, k = n, turn) => S.ball(r, k, c, on(a, b, d), s, turn, o);
  S.use('face'); put(0.15, '#f6f2ee', 0, -0.17, 0.06, [1.05, 0.9, 0.3]); for (const s of [-1, 1]) put(0.066, '#cfc6c0', s * 0.115, 0.085, 0.085, [0.62, 1.25, 0.4], n, [0, 0, -s * 0.5]); put(0.135, '#ffffff', 0, 0, 0.09, [1, 0.92, 0.34]); put(0.068, '#ffffff', 0, -0.05, 0.135, [1, 0.74, 0.5]);
  put(0.022, '#241b18', 0, -0.026, 0.172, [1.2, 0.8, 0.6], n); for (const s of [-1, 1]) put(0.021, '#241b18', s * 0.055, 0.03, 0.13, [1, 1.2, 0.5], n);
}
/** One fin: a sheet of copper with a ridge down its middle, cream along its outer edge, and the foot it stands on. */
function fin(S, a) {
  const Y = S.low ? [10.4, 8.4, 6.6, 4.9, 3.4, 1.9] : [10.4, 9.5, 8.4, 7.4, 6.4, 5.5, 4.8, 4.0, 3.2, 2.5, 1.9], O = [[10.4, 2.66], [9.5, 3.04], [8.4, 3.5], [7.4, 3.84], [6.4, 4.09], [5.5, 4.24], [4.8, 4.31], [4, 4.34], [3.2, 4.34], [2.5, 4.31], [1.9, 4.27]], I = [[4.8, 2.02], [4, 2.96], [3.2, 3.38], [2.5, 3.6], [1.9, 3.74]];
  const line = (P, y) => { if (y >= P[0][0]) return P[0][1]; let i = 0; while (i < P.length - 2 && P[i + 1][0] > y) i++; return lerp(P[i][1], P[i + 1][1], (P[i][0] - y) / (P[i][0] - P[i + 1][0])); }, out = (y) => line(O, y), inn = (y) => (y > 4.8 ? girth(y) - 0.08 : line(I, y));
  const n = Y.length - 1, R = (y, u) => lerp(inn(y), out(y), u), thick = (y, u) => lerp(0.21, 0.085, u) * (y > 9 ? lerp(1, 0.55, (y - 9) / 1.4) : 1), U = [0, 0.42, 0.86], p = (y, u, s) => { const r = R(y, u), t = thick(y, u) * s * (u === 0.42 ? 1.12 : 1); return [Math.sin(a) * r + Math.cos(a) * t, y, Math.cos(a) * r - Math.sin(a) * t]; };
  S.use('copper'); const L = [], M2 = [], E = [], In = [];
  for (let j = 0; j < n; j++) { const y1 = Y[j], y0 = Y[j + 1]; for (let k = 0; k < 2; k++) { const u = U[k], v = U[k + 1], to = k ? L : M2; to.push([p(y0, v, 1), p(y0, u, 1), p(y1, u, 1), p(y1, v, 1)], [p(y0, u, -1), p(y0, v, -1), p(y1, v, -1), p(y1, u, -1)]); } E.push([p(y0, 1, 1), p(y0, 0.86, 1), p(y1, 0.86, 1), p(y1, 1, 1)], [p(y0, 0.86, -1), p(y0, 1, -1), p(y1, 1, -1), p(y1, 0.86, -1)], [p(y0, 1, -1), p(y0, 1, 1), p(y1, 1, 1), p(y1, 1, -1)]); if (y0 < 4.8) In.push([p(y0, 0, 1), p(y0, 0, -1), p(y1, 0, -1), p(y1, 0, 1)]); }
  const tone = (c) => (x, y) => mixed(c, '#7a4030', smooth(4.6, 1.7, y) * 0.55); S.faces(M2, tone(COPPER), { jit: 0.09 }); S.faces(L, tone(COPPER3), { jit: 0.09 }); S.faces(In, tone(COPPER2)); S.use('paint').faces([...E, [p(10.4, 1, 1), p(10.4, 0, 1), p(10.4, 0, -1), p(10.4, 1, -1)]], WHITE[0], { jit: 0.05 });
  // the foot: a strut, and a pad of rubber in a brass ring
  const m = S.low ? 8 : 12, c = at(a, 4.0, 0); S.use('steel').post(0.13, 0.17, 0.42, 8, IRON, [c[0], 1.56, c[2]], undefined, { foot: false }); S.use('brass').post(0.36, 0.24, 0.16, m, BRASS, [c[0], 1.47, c[2]], undefined, { foot: false }); S.use('dull').post(0.42, 0.42, 0.13, m, RUBBER, [c[0], 1.352, c[2]], undefined, { foot: false });
  if (!S.low) { S.use('brass'); for (const y of [8.6, 7.2, 5.8]) for (const s of [-1, 1]) { const q = p(y, 0.2, s); S.add(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6).rotateX(Math.PI / 2).rotateY(a + (s * Math.PI) / 2), BRASS, q, undefined, 1, { foot: false }); } }
}

// ───────────── chalk: what is still missing ─────────────
/** The lines of a section, as pairs of points. */
function chalk(id) {
  const L = [], line = (...p) => { for (let i = 0; i + 1 < p.length; i++) L.push([p[i], p[i + 1]]); }, hoop = (y, r, n = 32, a0 = 0, a1 = TAU) => line(...Array.from({ length: n + 1 }, (_, i) => at(lerp(a0, a1, i / n), r, y))), side = (a, y0, y1, n, out = 0) => line(...Array.from({ length: n + 1 }, (_, i) => { const y = lerp(y0, y1, i / n); return at(a, girth(y) + out, y); }));
  const round = (P, r, n) => line(...Array.from({ length: n + 1 }, (_, i) => P(Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r)));
  if (id === 'pad') { hoop(0.1, 7.9, 56); hoop(1.35, 4.6, 40); hoop(1.35, 1.95, 24); for (let k = 0; k < 8; k++) line(at((k / 8) * TAU, 4.6, 0.1), at((k / 8) * TAU, 4.6, 1.35)); const c = [[-0.72, -0.72], [0.72, -0.72], [0.72, 0.72], [-0.72, 0.72]]; for (let s = 0; s < 4; s++) { const p = c[s], q = c[(s + 1) % 4]; line([T + p[0], 0.1, p[1]], [T + p[0], TOP, p[1]]); for (let k = 0; k <= 9; k++) { const y = lerp(0.3, TOP, k / 9); line([T + p[0], y, p[1]], [T + q[0], y, q[1]]); if (k < 9) line([T + p[0], y, p[1]], [T + q[0], lerp(0.3, TOP, (k + 1) / 9), q[1]]); } } for (const z of [-0.5, 0.5]) line([T + 0.75, ARM, z], [-2.15, ARM, z], [-2.15, ARM + 2, z], [T + 0.75, ARM + 0.95, z]); }
  if (id === 'hull') { for (const y of [4.4, 7.6, 10.8, 14.2, 17.4, 21]) hoop(y, girth(y)); for (let k = 0; k < 8; k++) side((k / 8) * TAU, 4.4, 21, 14); for (const a of FINS) line(...[[10.4, 2.66], [9.5, 3.04], [8.4, 3.5], [7.4, 3.84], [6.4, 4.09], [5.5, 4.24], [4.8, 4.31], [3.2, 4.34], [1.4, 4.24], [1.4, 3.76], [2.5, 3.6], [3.2, 3.38], [4, 2.96], [4.8, 2.05]].map(([y, r]) => at(a, r, y))); }
  if (id === 'tanks') { for (const a of [0, 1, 2, 3].map((k) => (k * TAU) / 8)) for (const [y0, y1, r, h0, h1] of [[7.5, 9.75, 1.98, 1, 0.85], [12.3, 12.72, 1.86, 1.45, 1.3]]) line(...Array.from({ length: 33 }, (_, i) => { const t = (i / 32) * TAU, s = Math.sin(t), q = Math.cos(t) * r, y = s > 0 ? y1 + s * h1 : y0 + s * h0; return [Math.sin(a) * q, y, Math.cos(a) * q]; })); hoop(8.6, 1.98); hoop(12.5, 1.86); }
  if (id === 'engine') { for (const [y, r] of [[1.75, 1.3], [2.45, 0.96], [3.42, 0.42], [4.35, 0.8]]) hoop(y, r, 24); for (let k = 0; k < 8; k++) line(...[[1.75, 1.3], [2.1, 1.16], [2.45, 0.96], [2.85, 0.72], [3.42, 0.42], [3.8, 0.62], [4.35, 0.8], [4.7, 0.6]].map(([y, r]) => at((k / 8) * TAU, r, y))); }
  if (id === 'shield') { for (const [y, r] of [[3.66, 2.74], [4.3, 2.5], [6.02, 2.5]]) hoop(y, r); for (let j = 0; j < 3; j++) line(...Array.from({ length: 49 }, (_, i) => at((i / 48) * TAU, [2.62, 2.44, 2.44][j], [4.2, 4.74, 5.28][j] - (i % 2 ? 0.16 : 0)))); }
  if (id === 'guidance') { hoop(21, girth(21)); hoop(22.8, girth(22.8), 24); hoop(23.7, girth(23.7), 16); for (let k = 0; k < 8; k++) side((k / 8) * TAU, 21, 25.4, 8); line([0, 25.4, 0], [0, 26.9, 0]); line([-0.34, 25.95, 0], [0.34, 25.95, 0]); const o = at(1.05, girth(22.35) + 0.5, 22.55); round((u, v) => [o[0] + u * 0.86, o[1] + v, o[2] - u * 0.5], 0.55, 16); }
  if (id === 'cabin') { hoop(17.45, girth(17.45)); hoop(19.2, girth(19.2) - 0.02, 26, 0.62, TAU - 0.62); hoop(20.95, girth(20.95)); round((u, v) => [u, 19.1 + v, 2.12], 1.04, 28); round((u, v) => [u, 19.1 + v, 2.05], 0.82, 24); for (const a of [-0.98, 0.98]) round((u, v) => { const p = at(a, girth(19.3) + 0.06, 19.3); return [p[0] + Math.cos(a) * u, 19.3 + v, p[2] - Math.sin(a) * u]; }, 0.4, 16); line(...[[-0.55, 17.6], [0.55, 17.6], [0.55, 19.4], [-0.55, 19.4], [-0.55, 17.6]].map(([z, y]) => [-girth(18.5) - 0.1, y, z])); }
  if (id === 'fuel') { for (const [x, z] of PLACES.tanks) { for (const y of [0.9, 1.7, 2.2, 2.6]) round((u, v) => [x + u, y, z + v], 0.78, 16); for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; line([x + Math.cos(a) * 0.78, 0.1, z + Math.sin(a) * 0.78], [x + Math.cos(a) * 0.78, 2.6, z + Math.sin(a) * 0.78], [x, 3.1, z]); } } for (const y of [9.6, 12.6]) line(...hang([T + 0.8, y + 0.3, 0], [-girth(y - 0.3), y - 0.3, 0], 0.7, 10)); }
  return L;
}

// ───────────── the material ─────────────
/** For all copies of it at once: how much the lamps give (0..1), and how hot the bell is. */
export const rocketU = { lit: { value: 0 }, heat: { value: 0 } };
let mat = null, chalkMat = null;
/**
 * One material for all of it. How a corner takes the light is in its `own` (see FINISH): paint, copper and glass show a little of the sky
 * and the ground, made up from the colours of the light that falls from there (there is no picture of the world to mirror).
 */
export function rocketMat() {
  if (mat) return mat;
  mat = weatherize(std('#ffffff', { vertexColors: true, flatShading: false }), 'std'); const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r); sh.uniforms.uLit = rocketU.lit; sh.uniforms.uHeat = rocketU.heat;
    sh.vertexShader = 'attribute vec4 own;\nvarying vec4 vOwn; varying vec3 vSpot;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOwn = own; vSpot = position;');
    sh.fragmentShader = `varying vec4 vOwn; varying vec3 vSpot;
uniform float uLit, uHeat;
      float rimeCell(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float rimeAt(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rimeCell(i), rimeCell(i + vec3(1, 0, 0)), f.x), mix(rimeCell(i + vec3(0, 1, 0)), rimeCell(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rimeCell(i + vec3(0, 0, 1)), rimeCell(i + vec3(1, 0, 1)), f.x), mix(rimeCell(i + vec3(0, 1, 1)), rimeCell(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (vOwn.w > 0.74) { float cold = (vOwn.w - 0.75) * 4.0, g = rimeAt(vSpot * vec3(5.0, 3.2, 5.0)) * 0.55 + rimeAt(vSpot * 14.0) * 0.3 + rimeAt(vSpot * 38.0) * 0.15; if (g > cold) discard; diffuseColor.rgb = mix(vec3(0.72, 0.86, 0.95), diffuseColor.rgb, smoothstep(0.0, 0.22, cold - g)); } // (rime: thick where it is coldest, in grains toward its edge)`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.34, vOwn.x);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = vOwn.w > 0.74 ? 0.0 : vOwn.w;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float on = step(0.3, vOwn.y) * uLit, warm = step(0.8, vOwn.y); totalEmissiveRadiance += mix(diffuseColor.rgb * 0.92, vec3(1.0, 0.66, 0.29) * (0.62 + 0.75 * diffuseColor.g), warm) * on + vec3(1.0, 0.3, 0.07) * vOwn.z * uHeat; diffuseColor.rgb *= 1.0 - 0.85 * warm * on; }')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_HEMI_LIGHTS > 0
      {
        vec3 away = inverseTransformDirection(reflect(-geometry.viewDir, geometry.normal), viewMatrix); float edge = pow(1.0 - saturate(dot(geometry.normal, geometry.viewDir)), 4.0);
        vec3 sky = hemisphereLights[0].skyColor, seen = mix(hemisphereLights[0].groundColor * 0.7, sky, smoothstep(-0.22, 0.16, away.y)) + sky * 0.8 * exp(-abs(away.y - 0.04) * 7.0);
        reflectedLight.indirectSpecular += seen * mix(vec3(0.05 + 0.5 * edge), diffuseColor.rgb * 1.5, vOwn.w) * vOwn.x * 1.35;
      }
      #endif`);
  };
  mat.customProgramCacheKey = () => key + '|rocket';
  return mat;
}
/** Chalk: a stroke some three hundredths of a metre wide and never thinner than a pixel and a half, broken here and there, with a darker edge so that it shows on snow and on a pale sky. */
function chalkStroke() {
  if (chalkMat) return chalkMat;
  chalkMat = new THREE.MeshBasicMaterial({ color: '#fbf3e2', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  chalkMat.onBeforeCompile = (sh) => {
    sh.uniforms.uChalk = chalkU.bright; sh.uniforms.uPix = chalkU.pix;
    sh.vertexShader = 'attribute vec3 along;\nattribute vec4 stroke;\nuniform vec4 uChalk;\nuniform vec2 uPix;\nvarying vec4 vStroke;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 further = projectionMatrix * bent(modelViewMatrix * vec4(transformed + along, 1.0)); vec2 way = (further.xy / max(further.w, 0.01) - gl_Position.xy / max(gl_Position.w, 0.01)) * uPix;
      way = length(way) > 1e-5 ? normalize(way) : vec2(1.0, 0.0); float wide = max(1.7, 0.034 * uPix.y * projectionMatrix[1][1] / max(gl_Position.w, 0.01));
      gl_Position.xy += vec2(-way.y, way.x) * stroke.x * wide / uPix * gl_Position.w; vStroke = vec4(stroke.x, stroke.y, stroke.z < 0.5 ? uChalk.x : stroke.z < 1.5 ? uChalk.y : uChalk.z, gl_Position.w);`);
    sh.fragmentShader = 'varying vec4 vStroke;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float grain = fract(sin(floor(vStroke.y * 26.0) * 12.9898) * 43758.5453), gap = smoothstep(0.1, 0.2, abs(fract(vStroke.y * 0.9) - 0.5)); float rim = abs(vStroke.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.16), smoothstep(0.5, 0.8, rim) * 0.75); diffuseColor.a *= vStroke.z * (0.55 + 0.45 * gap) * (0.75 + 0.25 * grain) * (1.0 - smoothstep(0.8, 1.0, rim)) * (1.0 - smoothstep(70.0, 130.0, vStroke.w));`);
  };
  chalkMat.customProgramCacheKey = () => 'rocket-chalk';
  return chalkMat;
}
/** How strongly chalk shows: what cannot be begun yet, what could be begun now, what you look at in the panel; and the picture's size in pixels. */
export const chalkU = { bright: { value: new THREE.Vector4(0.42, 0.95, 1.3, 0) }, pix: { value: new THREE.Vector2(960, 540) } };

// ───────────── put together ─────────────
const sections = new Map(), LAID = ['pad', 'cabin', 'fuel']; // (those that lie on the ground as it lies are made anew for another place)
/** A section's pieces: `{ parts: { name: { p, n, c, f } }, cuts: [{ name: corners so far }], spots: [[x, y, z]] }`, made once (the pad's once for each place: it lies as the ground does). */
function sectionOf(id, low, lie) {
  const key = id + (low ? ':low' : ''); let s = sections.get(key); if (s && s.lie === (LAID.includes(id) ? lie : null)) return s;
  const S = new Kit(low, 4200 + SECTIONS.indexOf(id) * 97); BUILD[id](S, lie); S.piece();
  s = { parts: {}, cuts: S.cuts, spots: S.spots, lie: LAID.includes(id) ? lie : null };
  for (const k in S.parts) { const q = S.parts[k], m = q.p.length / 3; if (!m) continue; const n = new Int8Array(m * 4), c = new Uint8Array(m * 4), f = new Uint8Array(m * 4); for (let i = 0; i < m; i++) { for (let e = 0; e < 3; e++) { n[i * 4 + e] = Math.round(q.n[i * 3 + e] * 127); c[i * 4 + e] = Math.round(clamp(q.c[i * 3 + e], 0, 1) * 255); } c[i * 4 + 3] = 255; for (let e = 0; e < 4; e++) f[i * 4 + e] = Math.round(q.f[i * 4 + e] * 255); } s.parts[k] = { p: new Float32Array(q.p), n, c, f, m }; }
  sections.set(key, s); return s;
}
/** Have the shapes of these sections made now, in both forms or only the cheap one: while the game loads, not as you walk up. */
export function readyAhead(ids, lie, low) { for (const id of ids) { sectionOf(id, true, lie); if (!low) sectionOf(id, false, lie); } }
/** A part of a kit as one geometry. */
export function packed(q) {
  const m = q.p.length / 3, n = new Int8Array(m * 4), c = new Uint8Array(m * 4), f = new Uint8Array(m * 4);
  for (let i = 0; i < m; i++) { for (let e = 0; e < 3; e++) { n[i * 4 + e] = Math.round(q.n[i * 3 + e] * 127); c[i * 4 + e] = Math.round(clamp(q.c[i * 3 + e], 0, 1) * 255); } c[i * 4 + 3] = 255; for (let e = 0; e < 4; e++) f[i * 4 + e] = Math.round(q.f[i * 4 + e] * 255); }
  return geoOf([{ p: new Float32Array(q.p), n, c, f, m }]);
}
function geoOf(list) {
  const m = list.reduce((a, q) => a + q.m, 0), g = new THREE.BufferGeometry(), p = new Float32Array(m * 3), n = new Int8Array(m * 4), c = new Uint8Array(m * 4), f = new Uint8Array(m * 4); let at3 = 0;
  for (const q of list) { p.set(q.p, at3 * 3); n.set(q.n, at3 * 4); c.set(q.c, at3 * 4); f.set(q.f, at3 * 4); at3 += q.m; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('own', new THREE.BufferAttribute(f, 4, true));
  g.computeBoundingSphere(); return g;
}
/** Where each part that moves has its middle, in the frame of what carries it ('ground' stays, 'ship' flies). */
const JOINTS = { arm: ['ground', [T + 0.78, ARM, 0]], crane: ['ground', [T, TOP + 0.35, 0]], hose0: ['ground', [T + 0.8, 9.9, 0]], hose1: ['ground', [T + 0.8, 12.9, 0]], dish: ['ship', at(1.05, girth(22.35) + 0.5, 22.6)], suits: ['ground', [0, 0, 0]], crew1: ['ship', [0, 0, 0]], crew2: ['ship', [0, 0, 0]], crew3: ['ship', [0, 0, 0]] };

/** One rocket to be shown: `g` holds it. `set` says how much of it stands, `move` is for each frame. */
export class RocketModel {
  constructor() {
    this.g = new THREE.Group(); this.g.name = 'rocket'; this.key = ''; this.nodes = {}; this.meshes = []; this.job = null; this.lie = () => 0; this.out = 0; this.turnCrane = 2.4; this.swing = 0;
    for (const k of ['ground', 'ship']) { const o = (this.nodes[k] = new THREE.Group()); o.name = k; this.g.add(o); }
    for (const k in JOINTS) { const [by, p] = JOINTS[k], o = (this.nodes[k] = new THREE.Group()); o.name = k; o.position.set(...p); this.nodes[by].add(o); if (k.startsWith('crew')) o.visible = false; }
    this.nodes.inner = this.nodes.ship; this.chalk = null; this.work = null; this.lamps = null; this.high = 4;
  }
  /** `done`: ids of the sections that stand, `job`: the one being made or null, `k`: how far (0..1), `low`: the cheap form, `lie(x, z)`: the ground's height about the pad's middle, `next`: ids that could be begun, `look`: one to be shown more strongly. */
  set({ done, job = null, k = 0, low = false, lie = this.lie, next = [], look = null, plan = true }) {
    const key = done.join() + '|' + job + '|' + low, fresh = key !== this.key || lie !== this.lie;
    if (fresh) {
      this.key = key; this.lie = lie; for (const m of this.meshes) { m.parent.remove(m); m.geometry.dispose(); } this.meshes = []; this.job = null; this.tris = 0;
      const all = {}; for (const id of done) { const s = sectionOf(id, low, lie); for (const name in s.parts) if (name !== 'inner' || !done.includes('fuel')) (all[name] || (all[name] = [])).push(s.parts[name]); }
      const show = (name, list) => { const m = new THREE.Mesh(geoOf(list), rocketMat()); m.castShadow = m.receiveShadow = true; m.name = name; this.nodes[name].add(m); this.meshes.push(m); this.tris += m.geometry.attributes.position.count / 3; return m; };
      for (const name in all) show(name, all[name]);
      if (job) { const s = sectionOf(job, low, lie); this.job = { id: job, s, n: -1, meshes: Object.keys(s.parts).map((name) => show(name, [s.parts[name]])) }; }
    }
    if (this.job) { const s = this.job.s, n = Math.min(s.cuts.length, Math.floor(k * s.cuts.length)); if (n !== this.job.n) { this.job.n = n; for (const m of this.job.meshes) { const c = n ? s.cuts[n - 1][m.name] || 0 : 0; m.geometry.setDrawRange(0, c); m.visible = c > 0; } } }
    if (fresh) this.light(done.includes('pad'), lie);
    const ck = plan ? SECTIONS.filter((id) => !done.includes(id)).map((id) => id + (id === look ? 2 : id === job || next.includes(id) ? 1 : 0)).join() : ''; if (ck !== this.chalkKey) { this.chalkKey = ck; this.drawChalk(ck); }
    return fresh;
  }
  /** The pet at the window has this coat. */
  coat(color) {
    const m = this.nodes.crew3.children[0]; if (!m || m.userData.coat === color) return; const A = m.geometry.attributes.color, raw = m.userData.raw || (m.userData.raw = A.array.slice()), c = shade.set(color);
    m.userData.coat = color; for (let i = 0; i < raw.length; i += 4) { A.array[i] = raw[i] * c.r; A.array[i + 1] = raw[i + 1] * c.g; A.array[i + 2] = raw[i + 2] * c.b; } A.needsUpdate = true;
  }
  /** The missing sections in chalk. */
  drawChalk(key) {
    if (this.chalk) { this.g.remove(this.chalk); this.chalk.geometry.dispose(); this.chalk = null; } if (!key) return;
    const P = [], W = [], K = [], I = []; let n = 0, run = 0;
    for (const e of key.split(',')) { const id = e.slice(0, -1), tone = +e.slice(-1); for (const [a, b] of chalk(id)) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); for (const [q, s] of [[a, -1], [a, 1], [b, 1], [b, -1]]) { P.push(...q); W.push(...d); K.push(s, run + (q === b ? l : 0), tone, 0); } run += l; I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('along', new THREE.Float32BufferAttribute(W, 3)); g.setAttribute('stroke', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I); g.computeBoundingSphere();
    this.chalk = new THREE.Mesh(g, chalkStroke()); this.chalk.renderOrder = 4; this.g.add(this.chalk);
  }
  /** The middle of the piece that goes on now (in the rocket's own frame), or null: where the sparks fly. */
  spot() { const j = this.job; return j ? j.s.spots[clamp(j.n, 0, j.s.spots.length - 1)] : null; }
  /** Each frame: the crane over the ship while work goes on, the dish looking about, the arm (`out` 0 at the hatch .. 1 swung away), hoses that have let go. */
  move(dt, t, { working = false, away = 0 } = {}) {
    const N = this.nodes, to = working ? 0 : 2.4; this.hang(dt, t, working);
    if (this.lamps) { const lit = rocketU.lit.value; this.lamps.visible = lit > 0.02; this.lamps.children[0].material.opacity = lit * 0.75; this.lamps.children[1].material.opacity = lit * 0.3; }
    this.turnCrane += clamp(to - this.turnCrane, -dt * 0.35, dt * 0.35); N.crane.rotation.y = this.turnCrane + Math.sin(t * 0.13) * 0.02;
    N.arm.rotation.y = smooth(0, 1, away) * 1.75; N.dish.rotation.set(-0.35 + Math.sin(t * 0.11) * 0.12, 1.05 + Math.sin(t * 0.07) * 0.7, 0);
    for (const [k, w] of [['hose0', 1], ['hose1', 1.12]]) { const q = clamp(away * 1.6, 0, 1), swing = q <= 0 ? 0 : -1.42 * (1 - Math.cos(Math.min(1, q) * Math.PI * 0.5)) - Math.sin(q * 9 * w) * 0.16 * q * (1.4 - q); N[k].rotation.z = swing + Math.sin(t * 0.9 * w) * 0.006; }
  }
  /** While there is work on the ship: three stages for whoever works, hung from the crane's boom by ropes, beside the piece that goes on now. */
  hang(dt, t, working) {
    const on = working && this.job && this.job.id !== 'pad' && this.turnCrane < 0.35; if (!on) { if (this.work) this.work.visible = false; return; }
    if (!this.work) {
      const S = new Kit(false, 61); S.on('far'); S.use('dull'); for (const a of [0, Math.PI / 2, Math.PI]) S.within([Math.sin(a) * 3.4, 0, Math.cos(a) * 3.4], [0, a, 0], 1, () => { for (let i = 0; i < 3; i++) S.box(2.5, 0.06, 0.25, WOOD[i], [0, 0, -0.27 + i * 0.27], undefined, { foot: false }); for (const s of [-1, 1]) for (const z of [-0.36, 0.36]) S.box(0.07, 1.0, 0.07, DARK, [s * 1.2, 0.47, z], undefined, { foot: false }); for (const h of [0.5, 0.95]) { S.box(2.5, 0.05, 0.05, WOOD[1], [0, h, 0.36], undefined, { foot: false }); for (const s of [-1, 1]) S.box(0.05, 0.05, 0.72, WOOD[1], [s * 1.2, h, 0], undefined, { foot: false }); } S.turned([[0.13, 0], [0.16, 0.14], [0.15, 0.3]], 7, '#7a8790', [0.75, 0.03, 0.12], undefined, 1, { foot: false }); });
      const m = new THREE.Mesh(packed(S.parts.far), rocketMat()), L = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3)), new THREE.LineBasicMaterial({ color: '#6e5a3c' })); m.castShadow = m.receiveShadow = true; L.frustumCulled = false; this.work = new THREE.Group(); this.work.add(m, L); this.g.add(this.work);
    }
    const s = this.spot(), y = clamp(s ? s[1] - 1.1 : 4, 2.5, 23); this.high += clamp(y - this.high, -dt * 0.8, dt * 0.8); const [m, L] = this.work.children, k = (girth(this.high + 0.6) + 0.82) / 3.4, P = L.geometry.attributes.position; this.work.visible = true; m.position.y = this.high; m.scale.set(k, 1, k); m.rotation.y = Math.sin(t * 0.5) * 0.012;
    let i = 0; for (const a of [0, Math.PI / 2, Math.PI]) for (const e of [-1.2, 1.2]) { P.setXYZ(i++, (Math.sin(a) * 3.4 + Math.cos(a) * e) * k, this.high + 0.95, (Math.cos(a) * 3.4 - Math.sin(a) * e) * k); P.setXYZ(i++, 0, 28.5, 0); } P.needsUpdate = true;
  }
  /** The light about the lamps: a glow at each flame, and a pool of it on the slabs under those round the edge. */
  light(on, lie) {
    if (this.lamps) { this.g.remove(this.lamps); for (const c of this.lamps.children) { c.geometry.dispose(); c.material.dispose(); } this.lamps = null; } if (!on) return;
    const o = { map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }, lift = (f, i) => (i < LAMPS.length ? lie(f[0], f[2]) : 0), P = [], U = [], I = [];
    const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(FLAMES.flatMap((f, i) => [f[0], f[1] + lift(f, i), f[2]]), 3)), new THREE.PointsMaterial(Object.assign({ color: '#ffc070', size: 2.5 }, o)));
    LAMPS.forEach(([a, r], i) => { const x = Math.sin(a) * r, z = Math.cos(a) * r, n = P.length / 3, M = 4; for (let j = 0; j <= M; j++) for (let k = 0; k <= M; k++) { const u = k / M, v = j / M, px = x + (u - 0.5) * 6.4, pz = z + (v - 0.5) * 6.4; P.push(px, lie(px, pz) + 0.13, pz); U.push(u, v); } for (let j = 0; j < M; j++) for (let k = 0; k < M; k++) { const q = n + j * (M + 1) + k; I.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    this.lamps = new THREE.Group(); this.lamps.add(dots, new THREE.Mesh(g, new THREE.MeshBasicMaterial(Object.assign({ color: '#ff9c48' }, o)))); this.lamps.children.forEach((c) => { c.renderOrder = 3; }); this.lamps.visible = false; this.g.add(this.lamps);
  }
  dispose() { for (const m of this.meshes) m.geometry.dispose(); if (this.chalk) this.chalk.geometry.dispose(); }
}

/** One section by itself, for a picture of it. */
export function sectionModel(id) {
  const g = new THREE.Group(), s = sectionOf(id, true, () => 0); for (const k in s.parts) { if (k.startsWith('crew')) continue; const m = new THREE.Mesh(geoOf([s.parts[k]]), rocketMat()), j = JOINTS[k]; if (j) m.position.set(...j[1]); if (id === 'cabin' && k === 'suits') m.position.set(3.3 - PLACES.rack[0], 17.4, 1.4 - PLACES.rack[1]); /* (beside it: they hang on the ground, seventeen metres under it, and the picture was two specks) */ g.add(m); } sections.delete(id + ':low'); return g;
}
/** The plain form for far off: the ship's body in a few faces, the tower a lattice of sticks. Of the sections that stand. */
export function farGeo(done) {
  const S = new Kit(true, 77), has = (id) => done.includes(id), body = (y0, y1, m, c, out = 0) => S.turned(Array.from({ length: m + 1 }, (_, i) => { const y = lerp(y0, y1, i / m); return [girth(y) + out, y]; }), 9, c, undefined, undefined, 1, { foot: false }); S.on('far');
  if (has('pad')) { S.use('dull'); S.turned([[4.6, -0.6], [4.6, 1.35], [0.1, 1.36]], 10, STONE[0]); S.use('steel'); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) S.stick([T + i * 0.72, 0, j * 0.72], [T + i * 0.72, TOP, j * 0.72], 0.1, 0.1, 3, STEEL, { foot: false }); for (let k = 0; k < 6; k++) for (const z of [-0.72, 0.72]) S.stick([T - 0.72, (k / 6) * TOP, z], [T + 0.72, ((k + 1) / 6) * TOP, z], 0.07, 0.07, 3, STEEL2, { open: true, foot: false }); S.box(3.3, 0.35, 0.9, STEEL, [T + 2.4, ARM, 0], undefined, { foot: false }); S.stick([T, TOP, 0], [T - 6, TOP + 6, 4], 0.14, 0.1, 3, BRASS, { foot: false }); }
  if (has('hull')) { S.use('paint'); body(4.4, 17.4, 5, WHITE[0]); S.use('copper'); S.band(14.2, 0.3, 0.06, 9, COPPER); S.band(17.4, 0.3, 0.06, 9, COPPER); for (const a of FINS) { const p = (y, r, s) => [Math.sin(a) * r + Math.cos(a) * s, y, Math.cos(a) * r - Math.sin(a) * s], O = [[10.4, 2.6], [7.4, 3.84], [4.8, 4.31], [1.4, 4.3]], I = [[10.4, 2.3], [7.4, 2.4], [4.8, 2.05], [1.4, 3.7]]; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const q = [p(I[i + 1][0], I[i + 1][1], s * 0.14), p(O[i + 1][0], O[i + 1][1], s * 0.14), p(O[i][0], O[i][1], s * 0.14), p(I[i][0], I[i][1], s * 0.14)]; S.faces([s < 0 ? q : q.reverse()], COPPER); } S.faces([0, 1, 2].map((i) => [p(O[i + 1][0], O[i + 1][1], -0.14), p(O[i + 1][0], O[i + 1][1], 0.14), p(O[i][0], O[i][1], 0.14), p(O[i][0], O[i][1], -0.14)]), WHITE[0]); } if (!has('fuel')) { S.use('dull'); S.plate(-0.65, 0.65, 7.6, 14.2, has('tanks') ? ALU : INSIDE, { out: 0.03, nx: 2, ny: 2 }); } }
  if (has('engine')) { S.use('copper'); S.turned([[1.3, 1.75], [0.96, 2.45], [0.42, 3.42], [0.8, 4.3]], 7, COPPER, undefined, undefined, 1, { foot: false }); }
  if (has('shield')) { S.use('tile'); S.turned([[2.7, 3.7], [2.5, 4.4], [2.52, 6.0]], 9, TILE[0], undefined, undefined, 1, { foot: false }); }
  if (has('cabin')) { S.use('paint'); body(17.4, 21, 2, WHITE[1]); S.use('glass').add(new THREE.CircleGeometry(0.95, 8), GLASS, [0, 19.1, 2.0], undefined, 1, { foot: false, jit: 0 }); }
  if (has('guidance')) { S.use('paint'); body(21, 23.7, 2, WHITE[0]); S.use('copper'); body(23.7, 25.4, 1, COPPER, 0.03); S.stick([0, 25.3, 0], [0, 26.9, 0], 0.07, 0.05, 3, BRASS, { foot: false }); }
  if (has('fuel')) { S.use('paint'); for (const [x, z] of PLACES.tanks) S.turned([[0.78, 0.3], [0.78, 2.6], [0.05, 3.1]], 6, WHITE[0], [x, 0, z]); }
  return S.parts.far.p.length ? packed(S.parts.far) : null;
}

/** The signal balloon that rides on a line high over the tower, so that the place is found from kilometres off: `{ balloon, line }`, the balloon about its own middle, 11 m wide. */
export function balloonGeo() {
  const S = new Kit(false, 91); S.on('far'); const n = 16, m = 9, R = 5.6, prof = (k) => { const t = (k / m) * Math.PI; return [Math.sin(t) * R * (t > Math.PI / 2 ? 1 : 1 - 0.18 * Math.cos(t) ** 2), -Math.cos(t) * R * (t > Math.PI / 2 ? 0.92 : 1.22)]; };
  S.use('paint'); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, L = []; for (let k = 0; k < m; k++) { const [r0, y0] = prof(k), [r1, y1] = prof(k + 1); L.push([at(a, r0, y0), at(b, r0, y0), at(b, r1, y1), at(a, r1, y1)]); } S.faces(L, i % 2 ? '#f6ead2' : '#cf6a38', { jit: 0.05 }); }
  S.use('dull'); S.ring([[5.55, -0.35], [5.72, -0.35], [5.72, 0.1], [5.55, 0.1]], n, '#8a4a2c'); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; S.stick(at(a, 4.6, -3.9), [0, -10.4, 0], 0.05, 0.05, 3, DARK, { open: true, foot: false }); }
  S.use('lamp').ball(0.8, 1, '#ffb46a', [0, -10.9, 0], 1, undefined, { foot: false, jit: 0 }); S.use('copper').post(0.95, 0.3, 0.5, 8, COPPER2, [0, -10.4, 0], undefined, { foot: false });
  return packed(S.parts.far);
}
export { glowTex };
