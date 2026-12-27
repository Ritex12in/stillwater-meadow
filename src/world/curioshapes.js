// The shapes of the small things you come upon in the wild (docs/beauty-and-discovery.md, "Fill the world", F5; world/curios.js says where each stands): straw
// hives on a bench, a hand cart, a woodpile, a ring of mushrooms, prayer flags on a height, a stump somebody lives in. All made here in code, coloured corner by
// corner, flat-shaded as the rest of the built things are.
//
// Each is a function that puts solids into a Shape; `S.low` asks for the cheaper form (fewer sides, small parts left out). A shape has up to three parts: what
// stands still, what the wind moves (`S.moving`), and what is lit at night (`S.lit`). In metres, standing on y = 0, its front toward +z.
import * as THREE from 'three';
import { TAU, mulberry32, hash, smooth, lerp } from '../core/math.js';

const STRAW = '#dcb65e', STRAW_DARK = '#b88c3c', WOOD = '#94714c', OLD_WOOD = '#a3968a', DARK_WOOD = '#64492f', CUT = '#dfbd8c', STONE = '#a19d92', DARK_STONE = '#7f7c74', IRON = '#55555a';
const RED = '#c8402f', CREAM = '#f3e8d2', BLUE = '#4a78a8', GREEN = '#5d8a4c', GOLD = '#e8b23a', SOOT = '#2b2624', ROPE = '#c2a672', WARM = '#ffb44e';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3();
const place = (at, turn = [0, 0, 0], s = 1, out = new THREE.Matrix4()) => out.compose(P.set(at[0], at[1], at[2]), Q.setFromEuler(E.set(turn[0], turn[1], turn[2], 'YXZ')), typeof s === 'number' ? Z.set(s, s, s) : Z.set(s[0], s[1], s[2]));

/** Solids put together into one geometry a part, each corner with its own colour. (Also for what you build: world/stations.js.) */
export class Shape {
  constructor(low, seed) { this.low = low; this.R = mulberry32(seed); this.parts = { still: { p: [], n: [], c: [], mv: null }, moving: null, lit: null }; this.to = this.parts.still; this.at = [new THREE.Matrix4()]; this.id = 0; this.mv = null; }
  /** A draw between `a` and `b`. */
  r(a = 0, b = 1) { return a + (b - a) * this.R(); }
  /** What `fn` adds stands at `at`, turned (about x and z, then y) and scaled. */
  within(at, turn, s, fn) { this.at.push(new THREE.Matrix4().multiplyMatrices(this.at[this.at.length - 1], place(at, turn, s))); fn(); this.at.pop(); }
  /** What `fn` adds is moved by the wind: `kind` 1 turns about its hub (a line toward +z through `hub`), 2 hangs from the height hub[1] and flutters. */
  moving(hub, kind, fn) {
    const to = this.to, was = this.mv; this.to = this.parts.moving || (this.parts.moving = { p: [], n: [], c: [], mv: [] });
    this.mv = { hub, kind }; fn(); this.mv = was; this.to = to;
  }
  /** What `fn` adds lights up at night, in its own colour. */
  lit(fn) { const to = this.to; this.to = this.parts.lit || (this.parts.lit = { p: [], n: [], c: [], mv: null }); fn(); this.to = to; }
  /** A solid of colour `color` (a colour, or a function of a corner's place in the solid). `o.jit`: how much its faces differ, `o.foot`: false keeps its foot from being darker, `o.sheet`: seen from both sides. */
  add(geo, color, at = [0, 0, 0], turn = [0, 0, 0], s = 1, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, q = g.attributes.position, T = this.to, id = ++this.id, jit = o.jit === undefined ? 0.12 : o.jit;
    M.multiplyMatrices(this.at[this.at.length - 1], place(at, turn, s));
    const flip = M.determinant() < 0, fn = typeof color === 'function' ? color : null, base = fn ? null : C.set(color).clone(), v = [A, B, D], raw = [[], [], []];
    for (let i = 0; i < q.count; i += 3) {
      for (let k = 0; k < 3; k++) { const j = i + (flip && k ? 3 - k : k); raw[k][0] = q.getX(j); raw[k][1] = q.getY(j); raw[k][2] = q.getZ(j); v[k].fromArray(raw[k]).applyMatrix4(M); }
      U.subVectors(B, A).cross(W.subVectors(D, A));
      const area = U.length(); if (area < 1e-9) continue;
      U.multiplyScalar(1 / area);
      const own = 1 + (hash(Math.round(U.x * 6) + id * 7, Math.round(U.y * 6 + U.z * 40) - id * 3) - 0.5) * jit;
      for (let side = 0; side < (o.sheet ? 2 : 1); side++) for (let e = 0; e < 3; e++) {
        const k = side ? 2 - e : e, c = fn ? C.set(fn(raw[k][0], raw[k][1], raw[k][2])) : C.copy(base), y = v[k].y;
        const lum = own * (o.foot === false ? 1 : 0.74 + 0.26 * smooth(-0.04, 0.34, y));
        T.p.push(v[k].x, v[k].y, v[k].z); T.n.push(side ? -U.x : U.x, side ? -U.y : U.y, side ? -U.z : U.z); T.c.push(c.r * lum, c.g * lum, c.b * lum);
        if (T.mv) T.mv.push(this.mv.hub[0], this.mv.hub[1], this.mv.hub[2], this.mv.kind);
      }
    }
    return this;
  }
  box(w, h, d, color, at, turn, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, at, turn, 1, o); }
  /** A round post, `r0` at its foot (at `at`), `r1` at its top. */
  post(r0, r1, h, n, color, at, turn, o) { return this.add(new THREE.CylinderGeometry(r1, r0, h, n, 1, !!(o && o.open)).translate(0, h / 2, 0), color, at, turn, 1, o); }
  /** A stick from `a` to `b` (`o.open`: without its ends, as one length of a bent one). */
  stick(a, b, r0, r1, n, color, o) {
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = A.length(), g = new THREE.CylinderGeometry(r1, r0, len, n, 1, !!(o && o.open)).translate(0, len / 2, 0);
    g.applyMatrix4(M.makeRotationFromQuaternion(Q.setFromUnitVectors(UP, A.normalize())));
    return this.add(g, color, a, undefined, 1, o);
  }
  ball(r, detail, color, at, s = 1, turn, o) { return this.add(new THREE.IcosahedronGeometry(r, detail), color, at, turn, s, o); }
  /** A turned shape: `pts` are [radius, height] from its foot up. */
  turned(pts, n, color, at, turn, s, o) { return this.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0001), y)), n), color, at, turn, s, o); }
  /** A stone, no two alike: a ball pushed about. */
  stone(w, h, d, color, at, turn, detail = this.low ? 0 : 1) {
    const g = new THREE.IcosahedronGeometry(0.5, detail), q = g.attributes.position, seed = ++this.id * 13;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 0.86 + 0.28 * hash(Math.round(x * 90) + seed, Math.round(y * 90 + z * 370)); q.setXYZ(i, x * k, y * k, z * k); }
    return this.add(g, color, at, turn, [w, h, d]);
  }
  /** A flat sheet of `nx` by `ny` squares, seen from both sides: `at(u, v)` gives a corner's place, `color(i, j)` a square's colour. */
  sheet(nx, ny, at, color, o = {}) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = at(i / nx, j / ny), b = at((i + 1) / nx, j / ny), c = at((i + 1) / nx, (j + 1) / ny), d = at(i / nx, (j + 1) / ny), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
      this.add(g, color(i, j), undefined, undefined, 1, Object.assign({ sheet: true, jit: 0, foot: false }, o));
    }
    return this;
  }
  /** The parts as geometries: `{ still, moving, lit }`, null where a shape has none. */
  build() {
    const out = {};
    for (const k in this.parts) {
      const t = this.parts[k];
      if (!t || !t.p.length) { out[k] = null; continue; }
      const g = out[k] = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(t.c, 3));
      if (t.mv) g.setAttribute('mv', new THREE.Float32BufferAttribute(t.mv, 4));
    }
    return out;
  }
}

// ───────────── things used by several ─────────────
/** A wheel in the y-z plane, its middle at `at`. */
function wheel(S, r, at) {
  if (S.low) { S.add(new THREE.CylinderGeometry(r, r, 0.07, 9).rotateZ(Math.PI / 2), WOOD, at); return; }
  S.add(new THREE.TorusGeometry(r - 0.035, 0.04, 4, 14).rotateY(Math.PI / 2), DARK_WOOD, at);
  S.add(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 7).rotateZ(Math.PI / 2), WOOD, at);
  for (let k = 0; k < 4; k++) S.box(0.035, r * 1.9, 0.05, WOOD, at, [k * Math.PI / 4 + 0.2, 0, 0]);
}
/** A mushroom `h` high. */
function mushroom(S, h, cap, dots, at, tilt = 0) {
  S.within(at, [tilt, S.r(0, TAU), 0], h, () => {
    S.post(0.1, 0.075, 0.72, S.low ? 4 : 6, CREAM, [0, -0.04, 0]);
    const top = () => S.turned(S.low ? [[0.4, 0.62], [0.3, 0.88], [0, 1]] : [[0.1, 0.66], [0.42, 0.6], [0.4, 0.74], [0.25, 0.92], [0, 1]], S.low ? 5 : 8, cap, undefined, undefined, 1, { foot: false });
    if (dots === 'lit') S.lit(top); else top();
    if (dots === true && !S.low) for (let k = 0; k < 4; k++) { const a = k * 2.1 + 0.4, d = k ? 0.27 : 0.02; S.add(new THREE.ConeGeometry(0.075, 0.03, 5, 1, true), CREAM, [Math.cos(a) * d, k ? 0.895 : 1.0, Math.sin(a) * d], [k ? Math.sin(a) * 0.7 : 0, 0, k ? -Math.cos(a) * 0.7 : 0], 1, { foot: false }); }
  });
}
/** A pail with its hoops and handle. */
function pail(S, at, r = 0.13, h = 0.24) {
  S.within(at, [0, S.r(0, TAU), 0], 1, () => {
    S.turned([[r * 0.8, 0], [r, h], [r * 0.86, h], [r * 0.7, h * 0.55]], S.low ? 6 : 9, (x, y) => (y > h * 0.62 && y < h * 0.8 ? IRON : WOOD));
    S.add(new THREE.CircleGeometry(r * 0.8, 7).rotateX(-Math.PI / 2), '#3c5a68', [0, h * 0.6, 0]);
    if (!S.low) S.add(new THREE.TorusGeometry(r, 0.01, 3, 8, Math.PI), IRON, [0, h, 0], [0.5, 0, 0]);
  });
}
/** A pumpkin, ribbed. */
function pumpkin(S, r, at) {
  S.within(at, [S.r(-0.2, 0.2), S.r(0, TAU), 0], r, () => {
    S.add(new THREE.SphereGeometry(1, S.low ? 6 : 12, S.low ? 4 : 6), (x, y, z) => (S.low || Math.cos(Math.atan2(z, x) * 6) > 0 ? '#e27a24' : '#c4601a'), [0, 0.7, 0], undefined, [1, 0.76, 1]);
    S.post(0.16, 0.1, 0.3, 4, '#6d7a3a', [0, 1.4, 0], [0.3, 0, 0], { foot: false });
  });
}
/** A lantern's glass and frame hung at `at` (its top). */
function lantern(S, at, s = 1) {
  S.within(at, undefined, s, () => {
    S.add(new THREE.ConeGeometry(0.16, 0.12, 4).rotateY(Math.PI / 4), DARK_WOOD, [0, -0.06, 0], undefined, 1, { foot: false });
    S.box(0.2, 0.035, 0.2, DARK_WOOD, [0, -0.4, 0], undefined, { foot: false });
    if (!S.low) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) S.box(0.022, 0.28, 0.022, DARK_WOOD, [x * 0.085, -0.25, z * 0.085], undefined, { foot: false });
    S.lit(() => S.box(0.14, 0.26, 0.14, WARM, [0, -0.25, 0], undefined, { jit: 0, foot: false }));
  });
}

// ───────────── the shapes ─────────────
export const SHAPES = {
  /** Three straw hives on a bench. */
  hives(S) {
    S.box(1.95, 0.07, 0.56, WOOD, [0, 0.42, 0]);
    for (const x of [-0.76, 0.76]) { S.box(0.09, 0.4, 0.46, DARK_WOOD, [x, 0.2, 0]); if (!S.low) S.box(0.05, 0.05, 0.6, DARK_WOOD, [x * 0.92, 0.1, 0]); }
    for (let i = 0; i < 3; i++) S.within([(i - 1) * 0.62, 0.455, S.r(-0.03, 0.03)], [0, 0, 0], [1, 1.12, 0.9][i], () => {
      const n = S.low ? 3 : 7, H = 0.5, at = (t) => 0.27 * Math.sqrt(Math.max(0, 1 - 0.99 * t ** 2.4)), pts = [];
      for (let k = 0; k < n; k++) { pts.push([at(k / n) * (S.low ? 1 : 0.9), (k / n) * H]); if (!S.low) pts.push([at((k + 0.5) / n) * 1.03, ((k + 0.5) / n) * H]); }
      pts.push([0, H + 0.02]);
      S.turned(pts, S.low ? 7 : 12, (x, y) => { const f = (y / H) * n, k = Math.abs(f - Math.round(f)); return S.low || k > 0.25 ? STRAW : STRAW_DARK; }, undefined, undefined, 1, { foot: false });
      S.box(0.11, 0.08, 0.05, SOOT, [0, 0.055, 0.25], undefined, { foot: false });
      if (!S.low) { S.box(0.2, 0.025, 0.1, WOOD, [0, 0.012, 0.31], undefined, { foot: false }); S.add(new THREE.TorusGeometry(0.035, 0.014, 4, 7), STRAW_DARK, [0, H + 0.045, 0], undefined, 1, { foot: false }); }
    });
  },
  /** A two-wheeled hand cart set down on its shafts, with straw and pumpkins in it. */
  cart(S) {
    for (const x of [-0.56, 0.56]) wheel(S, 0.44, [x, 0.42, 0]);
    S.within([0, 0.42, 0], [0.2, 0, 0], 1, () => {
      S.box(1.0, 0.07, 0.07, DARK_WOOD, [0, 0, 0]);
      if (S.low) S.box(0.9, 0.34, 1.5, WOOD, [0, 0.22, 0]);
      else {
        for (let k = 0; k < 5; k++) S.box(0.17, 0.045, 1.52, k % 2 ? WOOD : '#a07d56', [-0.36 + k * 0.18, 0.07, 0]);
        for (const x of [-0.45, 0.45]) { for (const y of [0.17, 0.35]) S.box(0.035, 0.13, 1.54, y > 0.2 ? '#a07d56' : WOOD, [x, y, 0], [0, 0, -Math.sign(x) * 0.12]); for (const z of [-0.62, 0, 0.62]) S.box(0.05, 0.42, 0.06, DARK_WOOD, [x * 1.04, 0.24, z], [0, 0, -Math.sign(x) * 0.12]); }
        for (const z of [-0.76, 0.76]) for (const y of [0.17, 0.34]) S.box(0.92, 0.13, 0.035, WOOD, [0, y, z]);
      }
      for (const x of [-0.34, 0.34]) S.stick([x, 0.05, 0.5], [x * 1.1, 0.02, 1.85], 0.035, 0.028, S.low ? 4 : 6, DARK_WOOD, { foot: false });
      S.stone(1.0, 0.62, 1.4, STRAW, [0, 0.4, -0.05]);
      if (!S.low) for (let k = 0; k < 9; k++) { const a = S.r(0, TAU); S.stick([Math.cos(a) * 0.3, 0.55, Math.sin(a) * 0.55], [Math.cos(a) * 0.58, S.r(0.5, 0.8), Math.sin(a) * 0.95], 0.018, 0.006, 3, STRAW_DARK, { foot: false }); }
      pumpkin(S, 0.2, [-0.18, 0.56, 0.42]); pumpkin(S, 0.17, [0.22, 0.57, 0.3]); if (!S.low) pumpkin(S, 0.14, [0.02, 0.66, 0.02]);
    });
    pumpkin(S, 0.22, [0.95, -0.02, 0.75]);
  },
  /** Sheaves set up to dry, five leaning together in each stook: tied at the waist, the ears standing out over it every way. */
  stooks(S) {
    const ears = (n, at, r, out) => { for (let j = 0; j < n; j++) S.turned([[r * 0.3, 0], [r, 0.27], [0, 0.5]], 3, j % 3 ? '#eccb78' : '#f4dc94', at, [S.r(-0.55, 0.55), S.r(-0.4, 0.4), -out + S.r(-0.42, 0.42)], S.r(0.85, 1.12), { jit: 0.3, foot: false }); };
    for (const [x, z, s] of [[-1.35, -0.7, 1], [0.85, -1.2, 1.08], [1.5, 0.95, 0.95], [-0.5, 1.3, 1.04]]) S.within([x, -0.02, z], [0, S.r(0, TAU), 0], s, () => {
      if (S.low) { S.turned([[0.46, 0], [0.3, 0.46], [0.15, 0.74], [0.17, 0.82]], 7, (px, y) => (y > 0.6 ? STRAW_DARK : STRAW)); for (let k = 0; k < 6; k++) S.within([0, 0.72, 0], [0, k * 1.05, 0], 1, () => ears(1, [0.05, 0, 0], 0.1, 0.5)); return; }
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + S.r(-0.15, 0.15); S.within([Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34], [0, -a, 0], S.r(0.94, 1.06), () => {
        S.turned([[0.18, 0], [0.125, 0.4], [0.07, 0.68], [0.085, 0.78]], 6, (px, y) => (y > 0.6 && y < 0.72 ? STRAW_DARK : STRAW), undefined, [0, 0, 0.29], 1, { jit: 0.26 });
        ears(5, [-0.2, 0.7, 0], 0.055, 0.32);
      }); }
    });
  },
  /** Firewood stacked between posts, a chopping block with the axe left in it. */
  woodpile(S) {
    const r = S.low ? 0.2 : 0.115, rows = S.low ? 3 : 5, step = r * 1.74;
    for (let j = 0; j < rows; j++) { const n = Math.floor((2.3 - (j % 2) * r) / (r * 2)); for (let i = 0; i < n; i++) {
      const x = -1.15 + r + (j % 2) * r + i * r * 2, len = S.r(0.5, 0.62), tone = S.r(0.86, 1.1), bark = C.set(j % 3 ? '#7a5c40' : '#8d7a66').multiplyScalar(tone).getHex(), cut = C.set(CUT).multiplyScalar(tone).getHex();
      S.add(new THREE.CylinderGeometry(r * 0.97, r * 0.97, len, S.low ? 5 : 6).rotateX(Math.PI / 2), (px, py, pz) => bark, [x, r + j * step, -0.35 + S.r(-0.03, 0.03)], [0, 0, S.r(0, 1)]);
      S.add(new THREE.CircleGeometry(r * 0.8, S.low ? 5 : 6), cut, [x, r + j * step, -0.35 + len / 2 + 0.034], undefined, 1, { jit: 0 });
    } }
    for (const x of [-1.2, 1.2]) S.box(0.08, 1.3, 0.09, DARK_WOOD, [x, 0.63, -0.35], [0, 0, x * 0.03]);
    const top = r + rows * step; for (const x of S.low ? [0] : [-0.78, 0, 0.78]) S.box(S.low ? 2.5 : 0.8, 0.03, 0.78, '#6a5440', [x, top + 0.02 + Math.abs(x) * 0.01, -0.34], [0.09, 0, S.r(-0.03, 0.03)]);
    S.post(0.27, 0.24, 0.42, S.low ? 7 : 10, (x, y) => (y > 0.2 ? '#8b6b4a' : '#6e5236'), [0.35, 0, 0.95]); S.add(new THREE.CircleGeometry(0.235, 9).rotateX(-Math.PI / 2), CUT, [0.35, 0.424, 0.95], undefined, 1, { jit: 0 });
    S.stick([0.33, 0.5, 0.93], [-0.22, 0.92, 1.12], 0.022, 0.018, 5, '#b58a58'); S.box(0.05, 0.13, 0.2, IRON, [0.35, 0.47, 0.93], [0.1, 0.35, 0.55]);
    for (let k = 0; k < (S.low ? 2 : 6); k++) { const a = k * 1.3 + 0.7; S.add(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 3).rotateZ(Math.PI / 2), CUT, [0.35 + Math.cos(a) * S.r(0.45, 0.75), 0.06, 0.95 + Math.sin(a) * S.r(0.3, 0.55)], [S.r(0, 3), S.r(0, 3), 0]); }
  },
  /** A stone well under a little roof. */
  well(S) {
    if (S.low) S.post(0.74, 0.7, 0.66, 9, STONE, undefined, undefined, { open: true });
    else for (let j = 0; j < 3; j++) for (let i = 0; i < 11; i++) { const a = ((i + (j % 2) * 0.5) / 11) * TAU; S.box(0.39 * S.r(0.9, 1.04), 0.21, 0.24, S.R() < 0.25 ? '#8f8f7a' : S.R() < 0.4 ? DARK_STONE : STONE, [Math.cos(a) * 0.64, 0.1 + j * 0.2, Math.sin(a) * 0.64], [0, -a + Math.PI / 2 + S.r(-0.05, 0.05), 0]); }
    S.turned([[0.52, 0.6], [0.78, 0.6], [0.79, 0.7], [0.52, 0.71]], S.low ? 9 : 14, '#b1ada2');
    S.turned([[0.54, 0.7], [0.54, 0.2]], S.low ? 9 : 12, '#4e4c48', undefined, undefined, [-1, 1, 1], { foot: false });
    S.add(new THREE.CircleGeometry(0.55, 10).rotateX(-Math.PI / 2), '#22343f', [0, 0.36, 0], undefined, 1, { foot: false });
    for (const x of [-0.66, 0.66]) S.box(0.1, 1.45, 0.1, DARK_WOOD, [x, 1.36, 0]);
    S.add(new THREE.CylinderGeometry(0.055, 0.055, 1.36, S.low ? 5 : 8).rotateZ(Math.PI / 2), WOOD, [0, 1.52, 0]);
    if (!S.low) { S.add(new THREE.CylinderGeometry(0.085, 0.085, 0.34, 8).rotateZ(Math.PI / 2), ROPE, [0.05, 1.52, 0]); S.box(0.035, 0.24, 0.035, IRON, [0.8, 1.42, 0]); S.box(0.16, 0.035, 0.035, IRON, [0.87, 1.32, 0]); }
    for (const side of [-1, 1]) { if (S.low) S.box(1.75, 0.06, 0.74, '#7a4f3a', [0, 2.2, side * 0.3], [side * 0.68, 0, 0]); else for (let k = 0; k < 4; k++) S.box(1.78 - (k % 2) * 0.04, 0.045, 0.24, ['#84543c', '#74482f', '#8d5d43', '#7a4f3a'][k], [0, 2.36 - k * 0.115, side * (0.1 + k * 0.142)], [side * 0.6, 0, 0]); }
    S.box(1.82, 0.07, 0.1, DARK_WOOD, [0, 2.42, 0]);
    S.stick([0.05, 1.5, 0], [0.05, 0.98, 0], 0.012, 0.012, 3, ROPE); pail(S, [0.05, 0.76, 0]);
    pail(S, [1.02, 0, 0.5], 0.15, 0.27);
  },
  /** A scarecrow, and the crow that does not mind. */
  scarecrow(S) {
    S.post(0.05, 0.04, 1.95, S.low ? 4 : 6, WOOD); S.stick([-0.78, 1.42, 0], [0.78, 1.46, 0], 0.03, 0.03, 4, WOOD);
    // (a coat over the bar, its sleeves hanging a little, straw out of the cuffs)
    S.turned([[0.36, 0.62], [0.3, 0.9], [0.25, 1.2], [0.29, 1.4], [0.12, 1.55]], S.low ? 6 : 9, (x, y) => (y < 0.8 ? '#47698c' : BLUE), undefined, undefined, [1, 1, 0.62], { jit: 0.2 });
    for (const s of [-1, 1]) {
      S.stick([s * 0.2, 1.45, 0], [s * 0.72, 1.36, 0], 0.12, 0.1, S.low ? 5 : 7, BLUE, { jit: 0.2 });
      const n = S.low ? 2 : 6; for (let k = 0; k < n; k++) { const a = (k / n) * TAU; S.stick([s * 0.7, 1.37, 0], [s * 0.94, 1.33 + Math.cos(a) * 0.1, Math.sin(a) * 0.1], 0.022, 0.006, 3, STRAW); }
    }
    if (!S.low) { for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; S.stick([Math.cos(a) * 0.26, 0.68, Math.sin(a) * 0.15], [Math.cos(a) * 0.36, 0.42, Math.sin(a) * 0.24], 0.024, 0.006, 3, STRAW); } S.box(0.15, 0.16, 0.02, '#b5563c', [0.12, 1.02, 0.18], [-0.12, 0.2, 0.1]); S.box(0.12, 0.12, 0.02, '#d9c27a', [-0.13, 1.24, 0.155], [0, -0.2, -0.15]); for (const y of [0.98, 1.14, 1.3]) S.ball(0.02, 0, CREAM, [0, y, 0.19]); }
    S.add(new THREE.TorusGeometry(0.13, 0.055, S.low ? 3 : 5, S.low ? 6 : 9).rotateX(Math.PI / 2), RED, [0, 1.56, 0]); S.box(0.1, 0.34, 0.03, RED, [0.1, 1.38, 0.17], [-0.1, 0, -0.12]);
    S.ball(0.19, S.low ? 0 : 1, '#dcc79c', [0, 1.76, 0.01], [1, 1.08, 0.95]);
    for (const s of [-1, 1]) S.ball(0.026, 0, SOOT, [s * 0.07, 1.8, 0.175]);
    if (!S.low) { S.box(0.13, 0.014, 0.012, SOOT, [0, 1.695, 0.183]); for (const x of [-0.045, 0, 0.045]) S.box(0.01, 0.035, 0.012, SOOT, [x, 1.695, 0.186]); S.add(new THREE.ConeGeometry(0.025, 0.09, 4).rotateX(Math.PI / 2), '#c98a4a', [0, 1.755, 0.22]); }
    S.turned([[0.4, 1.87], [0.39, 1.89], [0.18, 1.93], [0.15, 2.08], [0.05, 2.18], [0, 2.18]], S.low ? 7 : 11, (x, y) => (y > 1.92 && y < 1.99 ? RED : STRAW), undefined, [0.06, 0, 0.1]);
    S.within([0.58, 1.6, 0.0], [0, 0.6, 0], 1, () => { const K = '#26262c'; S.ball(0.1, S.low ? 0 : 1, K, [0, 0, 0], [0.8, 0.8, 1.35], [-0.35, 0, 0]); S.ball(0.062, S.low ? 0 : 1, K, [0, 0.1, 0.13]); S.add(new THREE.ConeGeometry(0.022, 0.1, 4).rotateX(Math.PI / 2), '#8a7a4a', [0, 0.095, 0.22]); S.box(0.09, 0.02, 0.18, K, [0, -0.05, -0.19], [0.35, 0, 0]); });
  },
  /** Stones balanced one on another by somebody with an afternoon to spare. */
  stack(S) {
    for (const [x, z, n, w] of [[0, 0, 6, 0.62], [0.95, 0.35, 4, 0.5], [-0.62, 0.85, 3, 0.4]]) {
      let y = -0.05, k = w; const lean = S.r(-0.04, 0.04);
      for (let i = 0; i < n; i++) { const h = k * S.r(0.4, 0.62); S.stone(k * S.r(0.95, 1.15), h * 1.1, k * S.r(0.8, 1), S.R() < 0.3 ? '#b4ab9a' : S.R() < 0.5 ? DARK_STONE : STONE, [x + lean * i + S.r(-0.02, 0.02), y + h / 2, z + S.r(-0.02, 0.02)], [S.r(-0.08, 0.08), S.r(0, TAU), S.r(-0.08, 0.08)]); y += h * 0.93; k *= S.r(0.68, 0.84); }
    }
    for (let k = 0; k < (S.low ? 2 : 6); k++) { const a = S.r(0, TAU), d = S.r(0.7, 1.4), s = S.r(0.12, 0.26); S.stone(s * 1.3, s * 0.7, s, DARK_STONE, [Math.cos(a) * d, s * 0.2, Math.sin(a) * d], undefined, 0); }
  },
  /** An old sheepfold: a ring of dry-stone wall with a way in, part of it down. */
  fold(S) {
    const Rr = 2.6, n = S.low ? 15 : 27;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = t * TAU; if (t > 0.21 && t < 0.29) continue; // (the way in, at the front)
      const tall = S.low ? 1 : 1 + 2 * smooth(0.32, 0.6, 0.5 + 0.5 * Math.sin(a * 2.3 + 1)) + 0.6;
      if (S.low) { S.box(1.12, lerp(0.35, 0.85, 0.5 + 0.5 * Math.sin(a * 2.3 + 1)), 0.42, i % 2 ? STONE : DARK_STONE, [Math.cos(a) * Rr, 0.25, Math.sin(a) * Rr], [0, -a + Math.PI / 2, 0]); continue; }
      for (let j = 0; j < Math.round(tall); j++) S.box(0.62 * S.r(0.82, 1.05), 0.25, 0.4 * S.r(0.85, 1.1), S.R() < 0.3 ? '#8e9079' : S.R() < 0.45 ? DARK_STONE : STONE, [Math.cos(a + (j % 2) * 0.11) * Rr, 0.1 + j * 0.235, Math.sin(a + (j % 2) * 0.11) * Rr], [S.r(-0.06, 0.06), -a - (j % 2) * 0.11 + Math.PI / 2 + S.r(-0.07, 0.07), S.r(-0.05, 0.05)]);
    }
    for (let k = 0; k < (S.low ? 4 : 11); k++) { const a = S.r(3.4, 5.2), d = Rr + S.r(-0.9, 1.1), s = S.r(0.24, 0.42); S.stone(s * 1.4, s * 0.8, s, k % 2 ? STONE : DARK_STONE, [Math.cos(a) * d, s * 0.2, Math.sin(a) * d], [S.r(-0.3, 0.3), S.r(0, 3), 0], 0); }
    if (!S.low) { S.stick([0.62, 0, 2.52], [0.66, 1.05, 2.5], 0.05, 0.045, 5, OLD_WOOD); S.stick([-0.6, 0.1, 2.9], [0.5, 0.55, 2.62], 0.035, 0.03, 5, OLD_WOOD); }
  },
  /** A rowing boat turned over on two logs, its oars beside it. */
  boat(S) {
    const L = 1.75, nu = S.low ? 6 : 12, nv = S.low ? 4 : 8, at = (u, v) => { const t = u * 2 - 1, a = v * Math.PI, w = 0.66 * (1 - Math.abs(t) ** 2.4) ** 0.62, d = 0.56 * (0.35 + 0.65 * (1 - Math.abs(t) ** 3)); return [Math.cos(a) * w, 0.2 + Math.sin(a) ** 0.72 * d * (Math.abs(t) > 0.999 ? 0.75 : 1) + 0.12 * t * t * (1 - Math.sin(a)), t * L]; };
    S.sheet(nu, nv, at, (i, j) => (j === 0 || j === nv - 1 ? '#efe6d2' : j % 2 ? '#3f8a8c' : '#4a9896'), { jit: 0.1, foot: true });
    for (let k = 0; k < (S.low ? 3 : 7); k++) { const m = S.low ? 3 : 7, a = at(k / m, 0.5), b = at((k + 1) / m, 0.5); S.stick([a[0], a[1] + 0.02, a[2]], [b[0], b[1] + 0.02, b[2]], 0.035, 0.035, 4, WOOD); }
    for (const z of [-0.9, 0.9]) S.add(new THREE.CylinderGeometry(0.11, 0.11, 1.7, S.low ? 5 : 7).rotateZ(Math.PI / 2), '#7b6248', [0, 0.1, z]);
    for (const [x, z, a] of [[0.98, 0.1, 0.12], [1.14, -0.05, 0.03]]) S.within([x, 0.06, z], [0, a, 0], 1, () => { S.stick([0, 0, -1.2], [0, 0.03, 0.7], 0.028, 0.024, S.low ? 4 : 5, CUT); S.box(0.15, 0.025, 0.55, CUT, [0, 0.03, 0.95]); });
    if (!S.low) { S.add(new THREE.TorusGeometry(0.2, 0.035, 5, 11).rotateX(Math.PI / 2), ROPE, [-0.98, 0.04, 0.6]); S.add(new THREE.TorusGeometry(0.15, 0.035, 5, 9).rotateX(Math.PI / 2), ROPE, [-0.98, 0.1, 0.6]); }
  },
  /** A fishing place: a stool, a rod on a forked stick, a pail. It looks at the water. */
  fisher(S) {
    S.within([-0.1, 0, -0.35], [0, 0.4, 0], 1, () => { S.post(0.2, 0.19, 0.055, S.low ? 7 : 10, CUT, [0, 0.38, 0]); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; S.stick([Math.cos(a) * 0.21, 0, Math.sin(a) * 0.21], [Math.cos(a) * 0.11, 0.39, Math.sin(a) * 0.11], 0.022, 0.024, 4, DARK_WOOD); } });
    S.stick([0.42, -0.02, 0.55], [0.42, 0.62, 0.6], 0.022, 0.018, 4, DARK_WOOD); for (const s of [-1, 1]) S.stick([0.42, 0.6, 0.6], [0.42 + s * 0.09, 0.76, 0.62], 0.016, 0.01, 3, DARK_WOOD);
    S.stick([0.4, 0.17, -0.35], [0.43, 1.02, 1.55], 0.02, 0.013, 4, '#b98d58'); S.stick([0.43, 1.02, 1.55], [0.45, 1.5, 3.1], 0.013, 0.005, 3, '#b98d58'); S.stick([0.45, 1.5, 3.1], [0.45, -0.3, 3.3], 0.003, 0.003, 3, CREAM); S.ball(0.045, 0, RED, [0.45, 0.02, 3.27]);
    pail(S, [0.85, 0, 0.0], 0.16, 0.28); if (!S.low) { S.add(new THREE.ConeGeometry(0.07, 0.14, 3), '#8fa6b4', [0.87, 0.36, 0.02], [0.3, 0.4, 2.7], [1, 1, 0.3]); S.box(0.36, 0.18, 0.22, GREEN, [-0.72, 0.09, 0.05], [0, 0.3, 0]); S.box(0.37, 0.03, 0.23, '#4d7440', [-0.72, 0.19, 0.05], [0, 0.3, 0]); }
  },
  /** A ring of mushrooms, as they come up overnight. */
  ring(S) { const n = S.low ? 10 : 15; for (let k = 0; k < n; k++) { const a = (k / n) * TAU + S.r(-0.1, 0.1), d = 1.35 + S.r(-0.12, 0.12); mushroom(S, S.r(0.2, 0.42), RED, true, [Math.cos(a) * d, 0, Math.sin(a) * d], S.r(-0.15, 0.15)); if (!S.low && k % 3 === 0) mushroom(S, S.r(0.1, 0.17), '#d8573f', false, [Math.cos(a + 0.12) * (d + 0.14), 0, Math.sin(a + 0.12) * (d + 0.14)]); } },
  /** The same in the enchanted wood, where they shine. */
  glowring(S) { const n = S.low ? 10 : 14, caps = ['#7fe3ff', '#b48cff', '#8fffd9', '#ff9fe0']; for (let k = 0; k < n; k++) { const a = (k / n) * TAU + S.r(-0.1, 0.1), d = 1.7 + S.r(-0.15, 0.15); mushroom(S, S.r(0.3, 0.72), caps[k % 4], 'lit', [Math.cos(a) * d, 0, Math.sin(a) * d], S.r(-0.15, 0.15)); } S.stone(0.7, 0.42, 0.6, '#8d9c92', [0, 0.12, 0], [0, 0.5, 0]); },
  /** A sled with its load, and a pair of skis stood in the snow. */
  sled(S) {
    for (const x of [-0.3, 0.3]) { S.box(0.05, 0.07, 1.35, '#a8472f', [x, 0.05, -0.1]); let p = [x, 0.05, 0.56]; for (let k = 1; k <= (S.low ? 2 : 4); k++) { const m = S.low ? 2 : 4, a = (k / m) * 1.9, q = [x, 0.05 + 0.24 * (1 - Math.cos(a)), 0.56 + 0.26 * Math.sin(a)]; S.stick(p, q, 0.034, 0.034, 4, '#a8472f'); p = q; } for (const z of [-0.55, 0.05, 0.42]) S.box(0.05, 0.2, 0.06, DARK_WOOD, [x, 0.18, z]); }
    if (S.low) S.box(0.74, 0.05, 1.3, WOOD, [0, 0.3, -0.08]); else for (let k = 0; k < 6; k++) S.box(0.74, 0.04, 0.17, k % 2 ? WOOD : '#a98660', [0, 0.3, -0.62 + k * 0.215]);
    S.stone(0.62, 0.52, 0.66, '#c9a673', [0, 0.52, -0.36], [0, 0.3, 0]); // (a sack)
    S.add(new THREE.CylinderGeometry(0.14, 0.14, 0.68, S.low ? 6 : 10).rotateZ(Math.PI / 2), (x) => (Math.abs(x) > 0.2 && Math.abs(x) < 0.3 ? CREAM : RED), [0, 0.45, 0.2]);
    if (!S.low) { S.add(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 10).rotateZ(Math.PI / 2), ROPE, [0.12, 0.45, 0.2]); S.add(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 10).rotateZ(Math.PI / 2), ROPE, [-0.12, 0.45, 0.2]); S.post(0.06, 0.07, 0.1, 5, CREAM, [0.02, 0.76, -0.36]); }
    S.stick([-0.3, 0.42, 0.7], [0.05, 0.03, 1.35], 0.012, 0.012, 3, ROPE); S.stick([0.3, 0.42, 0.7], [0.05, 0.03, 1.35], 0.012, 0.012, 3, ROPE);
    for (const s of [0, 1]) S.within([0.95 + s * 0.16, -0.05, -0.5 + s * 0.04], [-0.1 + s * 0.05, 0.3, s ? 0.08 : -0.03], 1, () => { S.box(0.09, 1.65, 0.025, s ? '#d8a23c' : '#e0b04a', [0, 0.82, 0]); S.box(0.085, 0.2, 0.022, '#d8a23c', [0, 1.72, 0.04], [0.42, 0, 0]); });
    for (const s of [0, 1]) { S.stick([1.32 + s * 0.12, 0, -0.42], [1.27 + s * 0.2, 1.15, -0.46], 0.012, 0.014, 4, '#c98f54'); if (!S.low) S.add(new THREE.TorusGeometry(0.06, 0.01, 3, 7).rotateX(Math.PI / 2), IRON, [1.32 + s * 0.12, 0.12, -0.42]); }
  },
  /** Clay jars, taller than your knee, half sunk in the sand, one of them broken. */
  jars(S) {
    const n = S.low ? 7 : 12, body = [[0.12, 0], [0.3, 0.2], [0.4, 0.48], [0.38, 0.72], [0.22, 0.94], [0.13, 1.02], [0.14, 1.12], [0.19, 1.17], [0.13, 1.16]], tone = (c) => (x, y) => (y > 0.56 && y < 0.66 ? '#e6cfa4' : y > 0.68 && y < 0.72 ? '#7d3f26' : c);
    const ears = () => { if (!S.low) for (const s of [-1, 1]) S.add(new THREE.TorusGeometry(0.12, 0.028, 4, 7, Math.PI).rotateZ(-Math.PI / 2 * s), '#b5653d', [s * 0.17, 0.95, 0]); };
    S.within([0, -0.16, 0], [0.04, 0.3, 0.05], 1.15, () => { S.turned(body, n, tone('#c4703f')); ears(); });
    S.within([0.98, -0.2, 0.35], [0.12, 1, -0.1], 0.85, () => { S.turned(body, n, tone('#b9653a')); ears(); });
    S.within([-0.75, 0.2, 0.75], [1.45, 0.5, 0.0], 0.95, () => { S.turned(body, n, tone('#cd7c49')); ears(); });
    S.within([-0.85, -0.12, -0.6], [0, 0, 0], 1.05, () => { S.turned(body.slice(0, 4), n, tone('#b9653a')); S.turned([[0.37, 0.7], [0.27, 0.2]], n, '#6b3420', undefined, undefined, [-1, 1, 1]); if (!S.low) for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; S.add(new THREE.ConeGeometry(0.17, S.r(0.1, 0.3), 3).scale(1, 1, 0.22), '#b9653a', [Math.cos(a) * 0.36, 0.76, Math.sin(a) * 0.36], [0, -a + Math.PI / 2, 0]); } });
    for (let k = 0; k < (S.low ? 2 : 7); k++) { const a = S.r(1.6, 4), d = S.r(0.9, 1.5), s = S.r(0.1, 0.24); S.box(s, 0.03, s * 0.7, '#c4703f', [Math.cos(a) * d, 0.02, Math.sin(a) * d], [S.r(-0.3, 0.3), S.r(0, 3), S.r(-0.3, 0.3)]); }
  },
  /** A camp somebody slept in: a fire burnt down to its embers, two logs to sit on, a sheet stretched over a pole. */
  camp(S) {
    for (let k = 0; k < (S.low ? 7 : 11); k++) { const m = S.low ? 7 : 11, a = (k / m) * TAU, s = S.r(0.18, 0.27); S.stone(s * 1.2, s, s, k % 3 ? DARK_STONE : STONE, [Math.cos(a) * 0.55, s * 0.3, 0.9 + Math.sin(a) * 0.55], [0, a, 0], 0); }
    S.add(new THREE.CircleGeometry(0.5, 9).rotateX(-Math.PI / 2), '#4a4542', [0, 0.03, 0.9]);
    for (const [a, l] of [[0.3, 0.7], [1.5, 0.62], [2.5, 0.66]]) S.stick([-Math.cos(a) * l * 0.5, 0.07, 0.9 - Math.sin(a) * l * 0.5], [Math.cos(a) * l * 0.4, 0.17, 0.9 + Math.sin(a) * l * 0.4], 0.055, 0.045, 5, SOOT);
    S.lit(() => { for (let k = 0; k < (S.low ? 5 : 11); k++) { const a = k * 2.4, d = 0.07 + 0.025 * k * (S.low ? 2 : 1), s = S.r(0.09, 0.15); S.stone(s, s * 0.7, s, ['#e8481a', '#ff7a26', '#c93414'][k % 3], [Math.cos(a) * d, 0.075, 0.9 + Math.sin(a) * d], [0, a, 0], 0); } });
    S.stick([-1.6, 0.17, 0.5], [-1.15, 0.17, 1.9], 0.18, 0.17, S.low ? 6 : 8, '#7a5d42'); S.stick([1.2, 0.16, 1.9], [1.62, 0.16, 0.75], 0.17, 0.16, S.low ? 6 : 8, '#806347');
    // the lean-to, its open side to the fire
    for (const x of [-1.05, 1.05]) { S.stick([x, 0, -0.55], [x * 0.98, 1.42, -0.62], 0.045, 0.035, 5, DARK_WOOD); }
    S.stick([-1.25, 1.36, -0.62], [1.25, 1.38, -0.62], 0.035, 0.03, 5, DARK_WOOD);
    const nx = S.low ? 3 : 7, ny = S.low ? 2 : 5; S.sheet(nx, ny, (u, v) => [lerp(-1.15, 1.15, u), lerp(1.41, 0.05, v) - 0.13 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), lerp(-0.6, -2.05, v)], (i, j) => ((i + j) % 2 ? '#cdb98c' : '#d6c497'));
    for (const x of [-1.15, 1.15]) S.stick([x, 0.02, -2.08], [x, 0.2, -2.0], 0.02, 0.02, 3, DARK_WOOD);
    S.box(1.7, 0.09, 0.72, '#7c5a46', [0, 0.05, -1.1]); S.add(new THREE.CylinderGeometry(0.13, 0.13, 0.62, S.low ? 6 : 9).rotateX(Math.PI / 2), '#a24a38', [-0.72, 0.2, -1.1]);
    if (!S.low) { S.post(0.12, 0.13, 0.17, 9, IRON, [0.62, 0, 0.55]); S.add(new THREE.TorusGeometry(0.12, 0.01, 3, 8, Math.PI), IRON, [0.62, 0.17, 0.55]); S.box(0.24, 0.3, 0.2, '#6f7a4a', [0.78, 0.17, -1.15], [0, 0.4, 0.1]); S.box(0.26, 0.1, 0.22, '#5f6a3e', [0.78, 0.32, -1.13], [0.1, 0.4, 0.1]); }
  },
  /** Windmills on sticks, a small crowd of them, all turning. */
  whirligigs(S) {
    const cols = [[RED, CREAM], [GOLD, '#e8863a'], [BLUE, '#8ec4d8'], ['#d86a9a', CREAM], [GREEN, GOLD], ['#8a62b0', '#d8b4e0']];
    [[0, 0, 1.65, 0.36], [0.62, 0.3, 1.2, 0.28], [-0.58, 0.22, 1.32, 0.3], [0.25, 0.75, 0.86, 0.22], [-0.3, 0.8, 0.98, 0.23], [0.95, -0.25, 1.42, 0.27]].slice(0, S.low ? 4 : 6).forEach(([x, z, h, r], k) => {
      S.stick([x, -0.05, z], [x + S.r(-0.05, 0.05), h, z], 0.022, 0.017, S.low ? 3 : 5, CREAM); const c = cols[k % 6], hub = [x, h, z + 0.07];
      S.moving(hub, 1, () => {
        for (let b = 0; b < (S.low ? 4 : 6); b++) { const m = S.low ? 4 : 6, a = (b / m) * TAU, p = (d, t, o) => [hub[0] + Math.cos(a + t) * d, hub[1] + Math.sin(a + t) * d, hub[2] + o], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...p(0.02, 0, 0), ...p(r, 0, 0), ...p(r * 0.86, 0.62, 0.07), ...p(0.02, 0, 0), ...p(r * 0.86, 0.62, 0.07), ...p(r * 0.4, 0.75, 0.09)], 3)); S.add(g, c[b % 2], undefined, undefined, 1, { sheet: true, jit: 0, foot: false }); }
        S.ball(0.035, 0, GOLD, [hub[0], hub[1], hub[2] + 0.04], 1, undefined, { foot: false });
      });
    });
  },
  /** A stone cat on a step, a red collar round its neck; somebody has left it a bowl. */
  cat(S) {
    const d = S.low ? 0 : 1, F = '#a8a69c', T = '#97a084';
    S.box(1.05, 0.22, 0.95, DARK_STONE, [0, 0.08, 0]); S.box(0.82, 0.14, 0.76, STONE, [0, 0.25, -0.02]);
    S.within([0, 0.31, -0.05], undefined, 1, () => {
      S.ball(0.3, d + (S.low ? 1 : 0), (x, y) => (y > 0.1 ? T : F), [0, 0.26, -0.06], [0.86, 0.95, 1.05]); S.ball(0.21, 1, F, [0, 0.52, 0.03], [0.86, 1.35, 0.9]); // (haunches, chest)
      S.ball(0.2, 1, (x, y) => (y > 0.13 ? T : F), [0, 0.86, 0.09], [1.06, 0.9, 0.98]); S.ball(0.085, S.low ? 0 : 1, F, [0, 0.81, 0.26], [1.15, 0.72, 0.8]);
      for (const s of [-1, 1]) { S.add(new THREE.ConeGeometry(0.08, 0.17, 4).rotateY(Math.PI / 4), F, [s * 0.115, 1.06, 0.07], [0.05, 0, -s * 0.2]); S.stick([s * 0.09, 0.0, 0.22], [s * 0.1, 0.5, 0.14], 0.06, 0.075, S.low ? 5 : 7, F); S.ball(0.075, S.low ? 0 : 1, F, [s * 0.09, 0.045, 0.27], [1, 0.7, 1.3]); if (!S.low) { S.ball(0.024, 0, '#44423c', [s * 0.078, 0.885, 0.266], [1.3, 0.55, 0.5]); S.ball(0.17, 1, F, [s * 0.2, 0.16, -0.02], [0.7, 0.95, 1.2]); } }
      let p = [0.2, 0.08, -0.25]; for (let k = 1; k <= (S.low ? 3 : 6); k++) { const m = S.low ? 3 : 6, a = -1.0 + (k / m) * 2.3, q = [0.1 + Math.cos(a) * 0.3, 0.07, Math.sin(a) * 0.33 + 0.02]; S.stick(p, q, 0.055, 0.05, S.low ? 4 : 6, F, { open: k < (S.low ? 3 : 6) }); p = q; }
      S.add(new THREE.TorusGeometry(0.158, 0.03, S.low ? 3 : 5, S.low ? 7 : 12).rotateX(Math.PI / 2 + 0.2), RED, [0, 0.69, 0.055]); S.ball(0.042, S.low ? 0 : 1, GOLD, [0, 0.645, 0.225]);
    });
    S.turned([[0.07, 0], [0.12, 0.07], [0.1, 0.07], [0.02, 0.03]], S.low ? 6 : 10, '#5a86a4', [0.3, 0.32, 0.27]); if (!S.low) for (const [x, z] of [[-0.62, 0.5], [0.66, -0.3], [-0.55, -0.45]]) S.stone(0.3, 0.16, 0.26, '#7c9160', [x, 0.02, z], undefined, 0);
  },
  /** A plank walk over the wet, with a lantern at its end. */
  planks(S) {
    const n = S.low ? 8 : 17, L = 6.2;
    for (let k = 0; k < n; k++) { const z = -L / 2 + (k + 0.5) * (L / n); if (!S.low && (k === 5 || k === 12)) continue; S.box(1.15 * S.r(0.92, 1.05), 0.055, (L / n) * 0.84, S.R() < 0.5 ? OLD_WOOD : S.R() < 0.4 ? '#7d8a6a' : '#8f8375', [S.r(-0.05, 0.05), 0.36 + 0.03 * Math.sin(z * 1.3), z], [S.r(-0.03, 0.03), S.r(-0.05, 0.05), S.r(-0.05, 0.05)]); }
    if (!S.low) S.box(1.1, 0.05, 0.28, OLD_WOOD, [0.75, 0.06, -1.1], [0.2, 0.7, 0.24]);
    for (const x of [-0.42, 0.42]) S.box(0.08, 0.09, L, '#7a6c5e', [x, 0.29, 0]);
    for (const z of [-2.9, -1, 1, 2.9]) for (const x of [-0.5, 0.5]) S.stick([x * 1.06, -0.4, z], [x, S.low ? 0.4 : 0.44 + 0.12 * S.R(), z], 0.055, 0.05, S.low ? 4 : 6, '#6d5f50');
    S.box(0.11, 2.2, 0.11, '#6d5f50', [0.62, 1.1, -2.7]); S.box(0.5, 0.07, 0.07, '#6d5f50', [0.42, 2.12, -2.7]); lantern(S, [0.24, 2.09, -2.7]);
    if (!S.low) S.ball(0.1, 1, '#7da04a', [-0.2, 0.44, 0.35], [1, 0.62, 1.2]); // (a frog)
  },
  /** Columns of basalt, six-sided, as lava leaves them. */
  basalt(S) {
    const r = 0.42, rows = S.low ? 2 : 3;
    for (let q = -rows; q <= rows; q++) for (let p = -rows; p <= rows; p++) {
      if (Math.abs(q + p) > rows) continue;
      const x = r * 1.5 * q, z = r * Math.sqrt(3) * (p + q / 2), d = Math.hypot(x + 0.3, z - 0.2), h = Math.max(0.16, 2.35 * Math.exp(-d * d * 0.42) * S.r(0.72, 1.18)), top = S.R() < 0.4 ? '#8c8f8a' : '#7b7d80';
      S.add(new THREE.CylinderGeometry(r * 0.97, r * 1.0, h, 6).rotateY(Math.PI / 6).translate(0, h / 2 - 0.05, 0), (cx, cy) => (cy > h - 0.07 ? top : '#52545c'), [x, 0, z], [S.r(-0.03, 0.03), 0, S.r(-0.03, 0.03)], 1, { jit: 0.24 });
    }
    for (let k = 0; k < (S.low ? 2 : 6); k++) { const a = S.r(0, TAU), d = S.r(1.8, 2.5); S.add(new THREE.CylinderGeometry(0.22, 0.22, S.r(0.3, 0.6), 6).rotateZ(Math.PI / 2), '#5a5c63', [Math.cos(a) * d, 0.12, Math.sin(a) * d], [0, S.r(0, 3), 0]); }
  },
  /** A sandcastle with a flag on every tower, the pail and the spade left lying. */
  sandcastle(S) {
    const s1 = '#e6cf9c', s2 = '#d6bb82', n = S.low ? 6 : 10;
    S.turned([[1.02, 0], [0.86, 0.12], [0.6, 0.16], [0, 0.17]], n + 2, s2); if (!S.low) S.add(new THREE.TorusGeometry(1.12, 0.09, 4, 16).rotateX(Math.PI / 2), s1, [0, 0, 0], undefined, [1, 0.6, 1]);
    const tower = (x, z, r, h, c) => { S.post(r * 1.1, r * 0.94, h, n, s1, [x, 0.12, z]); S.turned([[r * 1.12, 0], [r * 1.12, 0.05], [0, 0.05 + r * 1.5]], n, s2, [x, 0.12 + h, z]); S.stick([x, 0.12 + h + r * 1.3, z], [x, 0.4 + h + r * 1.3, z], 0.008, 0.008, 3, WOOD); S.add(new THREE.CylinderGeometry(0.0001, 0.07, 0.16, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.12), c, [x + 0.08, 0.35 + h + r * 1.3, z]); };
    tower(0, 0, 0.23, 0.62, RED); for (const [x, z, c] of [[0.5, 0.5, GOLD], [-0.5, 0.5, BLUE], [0.5, -0.5, GREEN], [-0.5, -0.5, '#d86a9a']]) tower(x, z, 0.15, 0.36, c);
    for (const [x, z, w, d] of [[0, 0.5, 0.75, 0.13], [0, -0.5, 0.75, 0.13], [0.5, 0, 0.13, 0.75], [-0.5, 0, 0.13, 0.75]]) { S.box(w, 0.24, d, s1, [x, 0.24, z]); if (!S.low) for (const k of [-1, 0, 1]) S.box(w > d ? 0.13 : 0.14, 0.07, w > d ? 0.14 : 0.13, s1, [x + (w > d ? k * 0.23 : 0), 0.39, z + (w > d ? 0 : k * 0.23)]); }
    S.box(0.16, 0.17, 0.02, '#8a6f45', [0, 0.21, 0.57]);
    S.within([1.35, 0.1, 0.65], [1.35, 0.8, 0], 1, () => S.turned([[0.12, 0], [0.16, 0.26], [0.145, 0.26], [0.11, 0.03]], n, BLUE)); S.within([-1.3, 0.03, 0.7], [0, 0.7, 0], 1, () => { S.stick([0, 0, -0.3], [0, 0.02, 0.15], 0.017, 0.017, 4, WOOD); S.box(0.14, 0.02, 0.2, RED, [0, 0.02, 0.26]); });
  },
  /** A tree the sea brought, bleached like bone. */
  driftwood(S) {
    const c = '#cdc3b4', c2 = '#b9aea0', pts = [[-1.9, 0.14, 0.1], [-0.9, 0.2, -0.08], [0.2, 0.24, 0.05], [1.2, 0.34, -0.1], [2.0, 0.62, 0.02]]; for (let k = 0; k < 4; k++) S.stick(pts[k], pts[k + 1], 0.21 - k * 0.035, 0.18 - k * 0.035, S.low ? 5 : 8, k % 2 ? c2 : c, { jit: 0.2 });
    const arm = (a, b, e, r) => { S.stick(a, b, r, r * 0.65, S.low ? 4 : 6, c, { jit: 0.2 }); S.stick(b, e, r * 0.65, 0.012, S.low ? 3 : 5, c2); };
    arm([1.1, 0.33, -0.1], [1.5, 0.95, -0.3], [1.42, 1.5, -0.55], 0.08); arm([0.5, 0.27, 0.0], [0.72, 0.8, 0.4], [1.05, 1.05, 0.75], 0.07); arm([1.9, 0.58, 0.0], [2.4, 0.95, 0.25], [2.6, 1.42, 0.2], 0.06); if (!S.low) { arm([-0.2, 0.24, 0], [-0.15, 0.6, -0.45], [-0.35, 0.82, -0.8], 0.055); arm([1.5, 0.95, -0.3], [1.8, 1.2, -0.42], [1.95, 1.55, -0.38], 0.035); }
    for (let k = 0; k < (S.low ? 4 : 8); k++) { const m = S.low ? 4 : 8, a = (k / m) * TAU; S.stick([-1.85, 0.16, 0.1], [-2.15 - 0.15 * S.R(), 0.2 + Math.sin(a) * 0.42, 0.1 + Math.cos(a) * 0.46], 0.07, 0.015, 4, c2); }
    for (const [x, z, s] of [[-0.6, 0.55, 0.13], [0.2, 0.7, 0.1], [0.75, -0.6, 0.12]]) S.turned([[s, 0], [s * 0.7, s * 0.35], [0, s * 0.6]], S.low ? 5 : 9, s > 0.12 ? '#f2d6c4' : '#e9b9a0', [x, 0.01, z]); // (shells)
  },
  /** A stump with a door in it, and light in the windows after dark. */
  stump(S) {
    const n = S.low ? 7 : 13, bark = '#7a5c40', bark2 = '#684d35';
    S.add(new THREE.CylinderGeometry(0.42, 0.52, 0.92, n, S.low ? 1 : 3).translate(0, 0.46, 0), (x, y, z) => (Math.sin(Math.atan2(z, x) * 9) > 0.1 ? bark : bark2), undefined, undefined, 1, { jit: 0.2 });
    for (let k = 0; k < (S.low ? 4 : 7); k++) { const m = S.low ? 4 : 7, a = (k / m) * TAU + 0.45; if (Math.abs(Math.sin(a) - 1) < 0.16) continue; S.stick([Math.cos(a) * 0.4, 0.26, Math.sin(a) * 0.4], [Math.cos(a) * 0.92, -0.05, Math.sin(a) * 0.92], 0.14, 0.05, S.low ? 4 : 6, k % 2 ? bark : bark2); }
    // the roof: a mushroom's cap, with a chimney through it
    S.turned(S.low ? [[0.4, 0.86], [0.86, 0.84], [0.6, 1.2], [0, 1.42]] : [[0.38, 0.9], [0.86, 0.82], [0.88, 0.9], [0.76, 1.08], [0.5, 1.28], [0.22, 1.4], [0, 1.43]], S.low ? 8 : 15, (x, y) => (Math.hypot(x) < 5 && y < 0.88 && y > 0.83 ? CREAM : RED), undefined, undefined, 1, { foot: false });
    if (!S.low) for (const [a, d, s] of [[0.4, 0.55, 0.1], [1.7, 0.6, 0.12], [2.9, 0.42, 0.09], [4.1, 0.6, 0.11], [5.3, 0.36, 0.08], [3.4, 0.7, 0.07]]) S.ball(s, 0, CREAM, [Math.cos(a) * d, 1.43 - d * d * 0.72, Math.sin(a) * d], [1, 0.4, 1], [Math.sin(a) * d * 0.9, 0, -Math.cos(a) * d * 0.9], { foot: false });
    S.stick([0.3, 1.15, -0.2], [0.34, 1.62, -0.22], 0.07, 0.065, S.low ? 5 : 7, STONE, { foot: false }); S.add(new THREE.ConeGeometry(0.12, 0.1, S.low ? 5 : 8), DARK_STONE, [0.345, 1.7, -0.22], undefined, 1, { foot: false });
    // the door, round-topped, on a step; two windows
    S.box(0.27, 0.4, 0.06, '#4c7f6c', [0, 0.27, 0.5], [-0.09, 0, 0], { foot: false }); S.add(new THREE.CylinderGeometry(0.135, 0.135, 0.06, S.low ? 6 : 10, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), '#4c7f6c', [0, 0.465, 0.483], [-0.09, 0, 0], 1, { foot: false }); S.ball(0.02, 0, GOLD, [0.09, 0.28, 0.538]); S.stone(0.46, 0.13, 0.3, STONE, [0, 0.02, 0.66], undefined, 0);
    for (const a of [0.75, 2.35, 4.4]) { const x = Math.cos(a) * 0.475, z = Math.sin(a) * 0.475; S.add(new THREE.TorusGeometry(0.105, 0.022, S.low ? 3 : 5, S.low ? 6 : 10), CREAM, [x, 0.6, z], [0, Math.PI / 2 - a, 0], 1, { foot: false }); S.lit(() => S.add(new THREE.CircleGeometry(0.1, S.low ? 6 : 10), WARM, [x * 1.02, 0.6, z * 1.02], [0, Math.PI / 2 - a, 0], 1, { jit: 0, foot: false })); }
    if (!S.low) { for (let k = 0; k < 5; k++) S.stone(0.16, 0.06, 0.13, k % 2 ? STONE : DARK_STONE, [0.1 * Math.sin(k * 1.4), 0.01, 0.92 + k * 0.2], undefined, 0); for (let k = 0; k < 5; k++) S.box(0.045, 0.24, 0.02, CREAM, [0.5 + k * 0.095, 0.1, 0.72 - k * 0.05], [0, 0.4, S.r(-0.08, 0.08)]); mushroom(S, 0.2, '#d9a24a', false, [-0.62, 0, 0.55]); mushroom(S, 0.14, '#d9a24a', false, [-0.76, 0, 0.45]); }
  },
  /** The ribs of something very large, long ago. */
  ribs(S) {
    const bone = '#e9dfc8', bone2 = '#d3c6a8', n = S.low ? 5 : 8, seg = S.low ? 3 : 6;
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), z = lerp(-3.4, 2.9, u), big = 0.55 + 0.55 * Math.sin(lerp(0.35, 2.75, u)), h = 2.5 * big, w = 1.5 * big;
      for (const s of [-1, 1]) { if (!S.low && ((k === 2 && s > 0) || (k === 6 && s < 0))) { S.stick([s * w, -0.1, z], [s * w * 1.06, 0.55, z], 0.12, 0.09, 6, bone2); continue; } let p = [s * w * 0.92, -0.25, z]; for (let i = 1; i <= seg; i++) { const a = (i / seg) * 2.2, q = [s * w * (0.92 + 0.16 * Math.sin(a) - 0.86 * (i / seg) ** 2.6), -0.25 + h * Math.sin(a * 0.69), z + 0.28 * (i / seg)]; S.stick(p, q, 0.125 * (1 - 0.75 * ((i - 1) / seg)), 0.125 * (1 - 0.75 * (i / seg)), S.low ? 4 : 6, i % 2 ? bone : bone2, { open: true }); p = q; } }
    }
    for (let k = 0; k < (S.low ? 4 : 9); k++) { const m = S.low ? 4 : 9, z = lerp(-3.6, 3.2, k / (m - 1)); S.stone(0.44, 0.34, 0.42, bone, [0.05 * Math.sin(k), 0.02, z], [0, 0.2 * k, 0], 0); if (!S.low) S.add(new THREE.ConeGeometry(0.11, 0.42, 4), bone2, [0.05 * Math.sin(k), 0.28, z], [-0.35, 0, 0]); }
    // the skull, its snout in the sand
    S.within([0, 0.05, 4.35], [0.2, 0.12, 0.1], 1, () => { S.stone(1.05, 0.85, 1.2, bone, [0, 0.3, 0]); S.stone(0.66, 0.5, 1.1, bone2, [0, 0.12, 0.8]); for (const s of [-1, 1]) { S.ball(0.17, S.low ? 0 : 1, '#3b332c', [s * 0.37, 0.42, 0.28], [0.6, 1, 1]); let p = [s * 0.36, 0.6, -0.3]; for (let i = 1; i <= 3; i++) { const q = [s * (0.36 + 0.24 * i), 0.6 + 0.2 * i - 0.03 * i * i, -0.3 - 0.22 * i]; S.stick(p, q, 0.12 - 0.03 * (i - 1), 0.12 - 0.03 * i, S.low ? 4 : 6, bone2); p = q; } } });
  },
  /** Three small stone figures by the way, in straw hats and red bibs, against the weather. */
  figures(S) {
    S.box(2.0, 0.16, 0.62, DARK_STONE, [0, 0.05, 0]); const F = '#a9a8a0';
    [[-0.62, 0.86], [0.02, 1], [0.64, 0.92]].forEach(([x, s], i) => S.within([x, 0.13, S.r(-0.03, 0.03)], [0, S.r(-0.18, 0.18), S.r(-0.04, 0.04)], s, () => {
      S.turned([[0.2, 0], [0.23, 0.08], [0.2, 0.3], [0.15, 0.5], [0.07, 0.57]], S.low ? 7 : 12, F); S.ball(0.165, S.low ? 0 : 1, F, [0, 0.69, 0.01], [1, 1.04, 0.98]);
      S.turned([[0.235, 0.33], [0.13, 0.55]], S.low ? 6 : 12, i === 1 ? '#d0402e' : RED, [0, 0, 0.012], undefined, 1, { foot: false }); // (the bib)
      if (!S.low) { S.box(0.12, 0.05, 0.08, F, [0, 0.29, 0.2]); for (const e of [-1, 1]) S.box(0.045, 0.01, 0.01, '#55534c', [e * 0.055, 0.7, 0.165]); S.box(0.035, 0.01, 0.01, '#55534c', [0, 0.635, 0.168]); }
      if (i === 2) { S.turned([[0.18, 0.74], [0.185, 0.8], [0.12, 0.9], [0, 0.93]], S.low ? 7 : 12, RED, undefined, undefined, 1, { foot: false }); S.ball(0.045, 0, CREAM, [0, 0.95, 0], 1, undefined, { foot: false }); } // (a knitted cap)
      else S.turned([[0.36, 0.76], [0.2, 0.87], [0, 0.98], [0, 0.95], [0.19, 0.84], [0.355, 0.745]], S.low ? 8 : 14, (px, y) => (Math.floor(y * 40) % 2 ? STRAW : '#cfa651'), undefined, [0.05, 0, 0.04], 1, { foot: false });
    }));
    S.post(0.04, 0.034, 0.08, S.low ? 5 : 7, CREAM, [-0.16, 0.13, 0.26]); S.lit(() => S.ball(0.03, 0, WARM, [-0.16, 0.25, 0.26], [0.8, 1.7, 0.8], undefined, { jit: 0, foot: false })); // (a candle)
    S.turned([[0.05, 0], [0.065, 0.1], [0.045, 0.16]], S.low ? 5 : 8, '#5a86a4', [0.33, 0.13, 0.23]); for (let k = 0; k < 3; k++) { const a = k * 2.1; S.stick([0.33, 0.26, 0.23], [0.33 + Math.cos(a) * 0.06, 0.42, 0.23 + Math.sin(a) * 0.05], 0.006, 0.006, 3, GREEN); S.ball(0.03, 0, ['#f0a0b8', GOLD, CREAM][k], [0.33 + Math.cos(a) * 0.06, 0.43, 0.23 + Math.sin(a) * 0.05]); }
    if (!S.low) { let y = 0.15; for (const s of [0.16, 0.12, 0.08]) { S.stone(s, s * 0.55, s, STONE, [-0.3, y + s * 0.2, 0.22], [0, s * 20, 0], 0); y += s * 0.48; } }
  },
  /** A line of small flags between two poles on a height, for the wind to read. */
  flags(S) {
    const cols = ['#3f6fb0', '#f2eee2', '#c93c34', '#4c9a58', '#efc23e'], n = S.low ? 9 : 15, L = 5.4, at = (u) => [lerp(-L / 2, L / 2, u), 2.75 - 0.62 * 4 * u * (1 - u), 0];
    for (const x of [-L / 2, L / 2]) { S.stick([x, -0.1, 0], [x * 1.01, 2.85, 0], 0.055, 0.04, S.low ? 4 : 6, WOOD); for (let k = 0; k < (S.low ? 3 : 7); k++) { const a = k * 2.4, d = k < 3 ? 0.2 : 0.3, s = S.r(0.26, 0.42) * (k > 4 ? 0.8 : 1); S.stone(s * 1.2, s * 0.8, s, k % 2 ? STONE : DARK_STONE, [x + Math.cos(a) * d, k > 4 ? 0.34 : 0.1, Math.sin(a) * d], [0, a, 0], 0); } if (!S.low) S.ball(0.07, 1, GOLD, [x * 1.01, 2.9, 0]); }
    const m = S.low ? 4 : 9; for (let k = 0; k < m; k++) S.stick(at(k / m), at((k + 1) / m), 0.01, 0.01, 3, ROPE);
    for (let k = 0; k < n; k++) { const u = (k + 0.7) / (n + 0.4), a = at(u), w = (L / n) * 0.42, h = 0.4; S.moving([a[0], a[1], k], 2, () => S.sheet(1, S.low ? 1 : 3, (p, v) => [a[0] + (p * 2 - 1) * w, a[1] - v * h, 0], () => cols[k % 5])); }
  },
  /** A cloth spread on the grass, with tea. */
  picnic(S) {
    const nx = S.low ? 4 : 9, ny = S.low ? 3 : 7;
    S.sheet(nx, ny, (u, v) => [lerp(-1.1, 1.1, u), 0.035 + 0.02 * Math.sin(u * 9 + v * 4) - (u * (1 - u) * v * (1 - v) < 1e-6 ? 0.08 : 0), lerp(0.85, -0.85, v)], (i, j) => (i % 2 && j % 2 ? '#c23a30' : i % 2 || j % 2 ? '#e58a80' : '#fbf3ea'));
    S.within([-0.62, 0.05, -0.35], [0, 0.4, 0], 1, () => { const o = { jit: 0.24 }; S.turned([[0.2, 0], [0.25, 0.24], [0.23, 0.24], [0.18, 0.05]], S.low ? 7 : 11, (x, y) => (y > 0.18 || (y > 0.08 && y < 0.13) ? '#b98548' : '#a06d38'), undefined, undefined, [1.3, 1, 0.9], o); S.add(new THREE.TorusGeometry(0.25, 0.018, S.low ? 3 : 4, S.low ? 5 : 9, Math.PI), '#a06d38', [0, 0.22, 0]); S.ball(0.1, S.low ? 0 : 1, '#d9a05a', [0.08, 0.22, 0], [1.9, 0.7, 0.8]); if (!S.low) S.sheet(2, 1, (u, v) => [lerp(-0.3, 0.02, u), 0.25 - v * 0.12, 0.13 + v * 0.11], () => CREAM); });
    S.within([0.25, 0.05, 0.05], [0, -0.7, 0], 1, () => { const c = '#6fa6b8'; S.ball(0.12, S.low ? 0 : 1, c, [0, 0.11, 0], [1, 0.9, 1]); S.post(0.07, 0.05, 0.035, 7, c, [0, 0.21, 0]); S.ball(0.02, 0, CREAM, [0, 0.26, 0]); S.stick([0.09, 0.1, 0], [0.22, 0.2, 0], 0.03, 0.014, 5, c); if (!S.low) S.add(new THREE.TorusGeometry(0.065, 0.014, 4, 8, Math.PI).rotateZ(Math.PI / 2), c, [-0.1, 0.12, 0]); });
    for (const [x, z] of [[0.6, 0.35], [0.05, 0.5]]) { S.turned([[0.03, 0], [0.055, 0.075], [0.045, 0.075], [0.02, 0.02]], S.low ? 5 : 9, CREAM, [x, 0.055, z]); if (!S.low) S.post(0.085, 0.09, 0.012, 9, CREAM, [x, 0.045, z]); }
    S.post(0.16, 0.17, 0.018, S.low ? 7 : 11, CREAM, [0.72, 0.05, -0.32]); for (const [x, z, c] of [[0.66, -0.3, RED], [0.77, -0.27, '#d8a23c'], [0.73, -0.39, RED]]) S.ball(0.05, S.low ? 0 : 1, c, [x, 0.11, z]);
    if (!S.low) { S.within([-0.2, 0.055, 0.5], [0, 0.5, 0], 1, () => { for (const s of [-1, 1]) S.box(0.17, 0.02, 0.24, CREAM, [s * 0.088, 0.02, 0], [0, 0, s * 0.12]); S.box(0.37, 0.008, 0.26, '#7a4a6a', [0, 0.003, 0]); }); S.turned([[0.25, 0.0], [0.24, 0.015], [0.12, 0.03], [0.11, 0.1], [0.05, 0.14], [0, 0.14]], 13, (x, y) => (y > 0.025 && y < 0.055 ? '#7a9ac0' : STRAW), [-0.85, 0.05, 0.45]); }
  },
  /** A painter's easel, the picture on it nearly done, and nobody there. */
  easel(S) {
    for (const x of [-1, 1]) S.stick([x * 0.42, 0, 0.18], [x * 0.09, 1.72, -0.12], 0.022, 0.018, 4, WOOD); S.stick([0, 0, -0.72], [0, 1.68, -0.14], 0.022, 0.018, 4, WOOD); S.box(0.82, 0.04, 0.1, WOOD, [0, 0.76, 0.1]);
    // the picture: a sky with two clouds in it and a small orange dot high up, far hills, a wood, a field in flower that is not finished (features/comeupon.js tells of both)
    const nx = S.low ? 7 : 22, ny = S.low ? 6 : 16; S.within([0, 0.8, 0.075], [-0.17, 0, 0], 1, () => {
      S.box(0.9, 0.66, 0.025, CREAM, [0, 0.33, -0.016]);
      S.sheet(nx, ny, (u, v) => [lerp(-0.42, 0.42, u), lerp(0.03, 0.63, v), 0.002], (i, j) => {
        const u = (i + 0.5) / nx, v = (j + 0.5) / ny, dab = Math.sin(i * 12.9 + j * 7.3) * 0.5 + 0.5, far = 0.5 + 0.09 * Math.sin(u * 6 + 0.6) + 0.03 * Math.sin(u * 17), near = 0.38 + 0.04 * Math.sin(u * 5 + 2);
        if (i === Math.floor(0.7 * nx) && j === Math.floor(0.84 * ny)) return '#ff7a1c';
        if (v > far) { const cloud = Math.max(1 - Math.hypot((u - 0.27) / 0.17, (v - 0.79) / 0.07), 1 - Math.hypot((u - 0.52) / 0.12, (v - 0.68) / 0.045)); return cloud > 0 ? (cloud > 0.45 ? '#fbf8ef' : '#dfeaf2') : v > 0.86 ? (dab > 0.5 ? '#5f97d2' : '#6ba1d8') : v > 0.72 ? (dab > 0.5 ? '#7fb0de' : '#8bb8e2') : dab > 0.5 ? '#a9cce8' : '#b9d6ea'; }
        if (v > near) return v > far - 0.06 ? '#8d9fc0' : dab > 0.6 ? '#6f86a6' : '#7890ad'; if (v > near - 0.07) return dab > 0.5 ? '#3f6b45' : '#4f7d4a';
        if (u > 0.74 && v < 0.2 + 0.1 * Math.sin(u * 9)) return dab > 0.7 ? '#e9dcc0' : '#f3e8d2'; // (bare canvas still)
        return dab > 0.86 ? '#e9c34a' : dab > 0.72 ? '#d8574a' : dab > 0.62 ? '#f4efe2' : dab > 0.3 ? '#6d9a48' : '#7fae54';
      });
    });
    S.within([0.25, 0, 0.95], [0, 0.3, 0], 1, () => { S.post(0.19, 0.18, 0.05, S.low ? 7 : 10, CUT, [0, 0.42, 0]); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; S.stick([Math.cos(a) * 0.21, 0, Math.sin(a) * 0.21], [Math.cos(a) * 0.1, 0.43, Math.sin(a) * 0.1], 0.02, 0.022, 4, DARK_WOOD); } });
    S.within([0.92, 0, 0.35], [0, -0.35, 0], 1, () => { S.box(0.46, 0.12, 0.32, DARK_WOOD, [0, 0.06, 0]); const c = [RED, GOLD, BLUE, GREEN, CREAM, '#8a62b0']; for (let k = 0; k < (S.low ? 3 : 6); k++) S.box(0.06, 0.02, 0.1, c[k], [-0.17 + k * 0.068, 0.128, 0.02]); S.box(0.46, 0.02, 0.32, WOOD, [0, 0.27, -0.17], [-1.2, 0, 0]); });
    S.turned([[0.06, 0], [0.07, 0.16], [0.055, 0.16], [0.05, 0.03]], S.low ? 5 : 8, '#8fb4bc', [-0.62, 0, 0.45]); for (let k = 0; k < 3; k++) S.stick([-0.62, 0.05, 0.45], [-0.62 + (k - 1) * 0.07, 0.36, 0.44 + k * 0.03], 0.009, 0.013, 3, [WOOD, RED, BLUE][k]);
  },
  /** A house of snow blocks, just big enough. */
  igloo(S) {
    const r = 1.75, rings = S.low ? 3 : 5, c = ['#e4edf6', '#d6e2f0', '#eef4fa', '#cad9ea'];
    for (let j = 0; j < rings; j++) { const e0 = (j / rings) * 1.36, e1 = ((j + 1) / rings) * 1.36, n = Math.max(5, Math.round((S.low ? 11 : 17) * Math.cos((e0 + e1) / 2) + 1)); for (let i = 0; i < n; i++) {
      const a0 = ((i + (j % 2) * 0.5) / n) * TAU, a1 = a0 + (TAU / n) * (S.low ? 1 : 0.97), mid = (a0 + a1) / 2, off = Math.abs(Math.atan2(Math.sin(mid - Math.PI / 2), Math.cos(mid - Math.PI / 2))); if (j < (S.low ? 1 : 2) && off < 0.32) continue; // (the way in)
      const pane = j === (S.low ? 1 : 2) && off > (S.low ? 0.5 : 0.62) && off < (S.low ? 1.1 : 1.02); // (a small window in it, and a lamp behind)
      const p = (a, e, k) => [Math.cos(a) * Math.cos(e) * r * k, Math.sin(e) * r * 0.98 * k - 0.04, Math.sin(a) * Math.cos(e) * r * k], ee = e1 - (S.low ? 0 : 0.012), col = c[Math.floor(S.R() * 4)], q = [p(a0, e0, 1), p(a1, e0, 1), p(a1, ee, 1), p(a0, ee, 1), p(a0, e0, 0.86), p(a1, e0, 0.86), p(a1, ee, 0.86), p(a0, ee, 0.86)], g = new THREE.BufferGeometry(), f = (a, b, d, h) => [...q[a], ...q[d], ...q[b], ...q[a], ...q[h], ...q[d]];
      g.setAttribute('position', new THREE.Float32BufferAttribute([...f(0, 1, 2, 3), ...(S.low ? [] : [...f(3, 2, 6, 7), ...f(1, 5, 6, 2), ...f(4, 0, 3, 7)]), ...f(5, 4, 7, 6)], 3)); S.add(g, col, undefined, undefined, 1, { jit: 0.07 });
      if (pane) { const wa = (a1 - a0) * 0.24, em = (e0 + ee) / 2, we = (ee - e0) * 0.27, l = [p(mid - wa, em - we, 1.012), p(mid + wa, em - we, 1.012), p(mid + wa * 0.94, em + we, 1.012), p(mid - wa * 0.94, em + we, 1.012)], w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute([...l[0], ...l[2], ...l[1], ...l[0], ...l[3], ...l[2]], 3)); S.lit(() => S.add(w, WARM, undefined, undefined, 1, { jit: 0, foot: false })); }
    } }
    S.ball(0.42, 0, c[2], [0, r * 0.95, 0], [1, 0.36, 1]);
    // the way in: an arch of blocks, and where it meets the house a broader one lying back against the wall
    const m = S.low ? 5 : 7; for (let k = 0; k < m; k++) { const a = ((k + 0.5) / m) * Math.PI; S.within([Math.cos(a) * 0.84, Math.sin(a) * 0.9 - 0.02, 1.47], [0, 0, a - Math.PI / 2], 1, () => S.box(S.low ? 0.66 : 0.5, 0.62, 0.3, c[(k * 3) % 4], undefined, [-0.6, 0, 0], { jit: 0.07 })); }
    for (const z of S.low ? [1.95] : [1.72, 2.1]) for (let k = 0; k < m; k++) { const a = ((k + 0.5) / m) * Math.PI; S.box(S.low ? 0.42 : 0.33, 0.24, S.low ? 0.8 : 0.36, c[(k + (z > 2 ? 1 : 0)) % 4], [Math.cos(a) * 0.62, Math.sin(a) * 0.68 - 0.02, z], [0, 0, a - Math.PI / 2], { jit: 0.07 }); }
    S.lit(() => S.add(new THREE.CircleGeometry(0.55, 9), '#6b4218', [0, 0.18, 1.3], undefined, 1, { jit: 0, foot: false })); S.stone(0.5, 0.2, 0.36, c[1], [1.2, 0.05, 2.0], [0, 0.4, 0], 0); S.box(0.44, 0.24, 0.3, c[2], [-1.35, 0.1, 1.95], [0, 0.5, 0]);
  },
};

/** The geometries of a kind: `{ still, moving, lit }` (null where it has none), the full form or the Low one. */
export function curioGeos(kind, low) {
  const names = Object.keys(SHAPES), S = new Shape(low, 9001 + names.indexOf(kind) * 131);
  SHAPES[kind](S);
  return S.build();
}
