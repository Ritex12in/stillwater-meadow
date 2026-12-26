// The shapes of what lies in the ground for you to dig (world/veins.js says where each is). Made here in code, coloured corner by corner and
// flat-shaded, as what stands about them is. Each is known by its shape as well as by its colour: iron lies in rusty beds, coal is a black
// band in a bank cut open, copper grows in green knobs, titanium stands in tall steel-blue slabs, black glass in a fan of blades.
//
// A vein is taken bit by bit, and you see it go: a shape is put together of pieces, each with the spot it sinks into and the share
// left at which it goes (the attribute `pc`), over a bare foot that stays. In metres, standing on y = 0, its front toward +z. The ground is not as even as
// that: each corner is raised or lowered by the ground at a spot `by`: its own for the foot, which so lies close to the land, one and the same for all of a piece, and the
// middle, where nothing is raised, for what lies level (a pool).
import * as THREE from 'three';
import { TAU, hash, smooth, lerp } from '../core/math.js';
import { Shape } from './curioshapes.js';

const MA = new THREE.Color(), MB = new THREE.Color(), V = new THREE.Vector3();
/** A colour between two (used up at once: the same object each time). */
const mix = (a, b, t) => MA.set(a).lerp(MB.set(b), Math.min(1, Math.max(0, t)));
const fresh = (moves) => ({ p: [], n: [], c: [], mv: moves ? [] : null, pc: [], by: [] });
const STAYS = [0, 0, 0, -1];

/** A Shape of pieces. Its parts: `still` (dull), `gloss` (what shines: glass, metal, wet clay), `moving` (plants in the wind, bubbles) and `lit` (what glows). */
class Dig extends Shape {
  constructor(low, seed) { super(low, seed); this.parts = { still: fresh(), gloss: null, moving: null, lit: null }; this.to = this.parts.still; this.pc = STAYS; this.by = null; }
  into(part, fn) { const to = this.to; this.to = this.parts[part] || (this.parts[part] = fresh(part === 'moving')); fn(); this.to = to; }
  gloss(fn) { this.into('gloss', fn); }
  lit(fn) { this.into('lit', fn); }
  /** What `fn` adds is moved: `kind` 3 bends in the wind from its foot `hub` up, 4 is a bubble that swells at `hub` and bursts. */
  moving(hub, kind, fn) { const was = this.mv; V.fromArray(hub).applyMatrix4(this.at[this.at.length - 1]); this.mv = { hub: [V.x, V.y, V.z], kind }; this.into('moving', fn); this.mv = was; }
  add(...a) {
    const T = this.to, n = T.p.length, { pc, by, mv } = this, hub = by || (pc[3] > -0.5 ? [pc[0], pc[2]] : mv && T.mv ? [mv.hub[0], mv.hub[2]] : null); super.add(...a);
    if (a[5] && a[5].up) for (let i = n; i < T.n.length; i += 3) V.set(T.n[i], T.n[i + 1] + a[5].up, T.n[i + 2]).normalize().toArray(T.n, i); // (lit from above, as grass is)
    for (let i = n; i < T.p.length; i += 3) { T.pc.push(pc[0], pc[1], pc[2], pc[3]); if (typeof hub === 'function') T.by.push(...hub(T.p[i], T.p[i + 2])); else if (hub) T.by.push(hub[0], hub[1]); else T.by.push(T.p[i], T.p[i + 2]); }
    return this;
  }
  /** All that `fn` adds stands on the ground at (`x`, `z`): a tree with all that hangs on it, a stack of slabs. */
  whole(x, z, fn) { const was = this.by; V.set(x, 0, z).applyMatrix4(this.at[this.at.length - 1]); this.by = [V.x, V.z]; fn(); this.by = was; }
  /** What `fn` adds goes when the share left falls to `t`, sinking into `at`. */
  piece(t, at, fn) { const was = this.pc; V.fromArray(at).applyMatrix4(this.at[this.at.length - 1]); this.pc = [V.x, V.y, V.z, t]; fn(); this.pc = was; }
  /** The same for what lies on a heap that sinks (`sinks`), at a spot `at` of its surface: it goes down with it. */
  rides(t, at, fn) { this.piece(t + 2, at, fn); }
  /** What `fn` adds sinks slowly as the vein is taken, to a quarter of its height. */
  sinks(fn) { const was = this.pc; this.pc = [0, 0, 0, -2]; fn(); this.pc = was; }
  /** The bits a vein is taken by: `[when, put(t)]`, the ones with the highest `when` first. */
  bits(list) { const n = list.length; list.map((b, i) => [b[0] + i * 1e-6, b[1]]).sort((a, b) => b[0] - a[0]).forEach(([, put], i) => put(0.93 * (1 - i / Math.max(1, n - 1)))); }
  /** A rough-hewn block: a box with its corners knocked about. */
  hewn(w, h, d, color, at, turn, rough = 0.12, o) {
    const g = new THREE.BoxGeometry(1, 1, 1), q = g.attributes.position, seed = ++this.id * 11;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0) + seed; q.setXYZ(i, x + (hash(k, 1) - 0.5) * rough * 2, y + (hash(k, 2) - 0.5) * rough * 2, z + (hash(k, 3) - 0.5) * rough * 2); }
    return this.add(g, color, at, turn, [w, h, d], o);
  }
  /** A flat slab with `n` uneven sides, its foot at `at`. */
  slab(w, h, d, n, color, at, turn, o) {
    const g = new THREE.CylinderGeometry(0.47, 0.5, 1, n, 1).translate(0, 0.5, 0), q = g.attributes.position, seed = ++this.id * 7;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i); if (Math.abs(x) + Math.abs(z) < 0.01) continue; const k = 0.84 + 0.32 * hash(Math.round(Math.atan2(z, x) * 50) + seed, 5); q.setX(i, x * k); q.setZ(i, z * k); }
    return this.add(g, color, at, turn, [w, h, d], o);
  }
  /** A crystal: `n` sides, `r` thick, `h` long, with a point. */
  prism(r, h, n, color, at, turn, o) { return this.turned([[r * 0.8, -0.06 * h], [r, h * (0.7 + 0.1 * hash(this.id, 3))], [r * 0.12, h]], n, color, at, turn, 1, Object.assign({ foot: false }, o)); }
  /** A leaf or a stalk: a ribbon through `pts`, `w` wide where it grows and `end` wide at its tip, its breadth lying across `turn`. (Seen from both sides only in `moving`.) */
  ribbon(pts, w, turn, color, end = 0, o) {
    const c = Math.cos(turn) / 2, s = Math.sin(turn) / 2, n = pts.length - 1, P = [], at = (k, q) => { const h = lerp(w, end, k / n) * q; return [pts[k][0] + c * h, pts[k][1], pts[k][2] + s * h]; };
    for (let k = 0; k < n; k++) { const a = at(k, -1), b = at(k, 1), e = at(k + 1, 1); P.push(...a, ...b, ...e); if (end || k < n - 1) P.push(...a, ...e, ...at(k + 1, -1)); }
    return this.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)), color, undefined, undefined, 1, Object.assign({ foot: false }, o));
  }
  /** A heap of earth `rx` by `rz` and `h` high, its foot `skirt` under the ground. `o.form(q)`: its height from the middle (0) to its edge (1); `o.reach(a)`: how far it goes that way (1: all the way). */
  heap(rx, rz, h, color, o = {}) {
    const rings = this.low ? Math.max(2, Math.ceil((o.rings || 4) * 0.6)) : o.rings || 4, sides = this.low ? Math.round((o.sides || 15) * 0.62) : o.sides || 15, rough = o.rough === undefined ? 0.16 : o.rough, form = o.form || ((q) => (1 - q * q) ** 1.15), seed = ++this.id * 17, P = [], g = new THREE.BufferGeometry(), out = [];
    for (let i = 0; i <= rings + 1; i++) for (let k = 0; k < sides; k++) {
      const edge = i > rings, q = Math.min(1, i / rings), a = ((k + (i % 2) * 0.5) / sides) * TAU, w = (1 + (hash(k * 3 + seed, i * 7) - 0.5) * rough * 1.4) * (o.reach ? o.reach(a) : 1) * (edge ? 1.12 : 1);
      P.push([Math.cos(a) * rx * q * w, edge ? -(o.skirt === undefined ? 0.8 : o.skirt) : h * form(q) * (1 + (i ? hash(k + seed, i * 11) - 0.5 : 0) * rough) - (q === 1 ? 0.06 : 0), Math.sin(a) * rz * q * w]);
    }
    const at = (i, k) => P[i * sides + ((k % sides) + sides) % sides], tri = (a, b, c) => out.push(...a, ...b, ...c);
    for (let i = 0; i <= rings; i++) for (let k = 0; k < sides; k++) { const s = i % 2, a = at(i, k), b = at(i, k + 1), c = at(i + 1, k + s), d = at(i + 1, k + 1 + s); if (s) { tri(a, c, at(i + 1, k)); tri(a, b, c); } else { tri(a, d, c); tri(a, b, d); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    return this.add(g, color, o.at, o.turn, 1, { jit: o.jit === undefined ? 0.14 : o.jit, foot: false });
  }
}
/** Spots round a ring, unevenly: [angle, a draw, a draw]. */
const round = (S, n, from = 0, to = TAU) => Array.from({ length: n }, (_, k) => [from + ((k + 0.5 + S.r(-0.3, 0.3)) / n) * (to - from), S.r(), S.r()]);

/** Five petals, `r` long, their tips `lift` higher than the middle. */
function petals(r, lift, low) {
  const P = [], at = (a, q, y) => [Math.cos(a) * r * q, y, Math.sin(a) * r * q];
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, l = at(a - 0.52, 0.78, lift * 0.6), m = at(a + 0.52, 0.78, lift * 0.6), t = at(a, 1.06, lift); if (low) P.push(0, 0, 0, ...at(a + 0.5, 1, lift), ...at(a - 0.5, 1, lift)); else P.push(0, 0, 0, ...t, ...l, 0, 0, 0, ...m, ...t); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}

/**
 * A stand of stalks, a clump of them to a stroke of the sickle, with the stubble it leaves. A few clumps are made (`stalk(S, H, k)`: one stalk
 * `H` high) and set out, each turned and tall or low in its own way: made one by one, a stand took a fifth of a second.
 */
function stand(S, { clumps, r, h, stubble, stalk }) {
  const n = S.low ? Math.round(clumps * 0.42) : clumps, bits = [], gold = Math.PI * (3 - Math.sqrt(5)), forms = S.low ? 3 : 7, to = S.parts.moving = fresh(true);
  const make = (v, fn) => { const D = new Dig(S.low, 31 + v * 7); fn(D); return D.parts.still; };
  const grown = Array.from({ length: forms }, (_, v) => make(v, (D) => { const m = S.low ? 3 : 4, way = D.r(0, TAU), lean = D.r(0.04, 0.2); for (let k = 0; k < m; k++) D.within([Math.cos(k * 2.3 + v) * 0.13, 0, Math.sin(k * 2.3 + v) * 0.13], [Math.cos(way + k) * lean, 0, Math.sin(way + k) * lean], 1, () => stalk(D, D.r(0.86, 1.14), k + v)); }));
  const mown = Array.from({ length: forms }, (_, v) => make(v + 50, (D) => { for (let k = 0; k < (S.low ? 1 : 3); k++) D.post(0.021, 0.015, D.r(0.1, 0.17), 3, stubble, [D.r(-0.12, 0.12), 0, D.r(-0.12, 0.12)], [D.r(-0.2, 0.2), 0, D.r(-0.2, 0.2)], { foot: false, open: true }); }));
  // (the light falls on a stalk as on the ground it stands on, a little by its own sides too: a stand is golden from wherever you see it, as the grass is green)
  const put = (T, from, x, z, turn, wide, tall, lum, t) => {
    const c = Math.cos(turn), s = Math.sin(turn), { p, n: N, c: C } = from, up = T.mv ? 1.5 : 0;
    for (let i = 0; i < p.length; i += 3) {
      T.p.push(x + (p[i] * c + p[i + 2] * s) * wide, p[i + 1] * tall - 0.04, z + (p[i + 2] * c - p[i] * s) * wide); V.set(N[i] * c + N[i + 2] * s, N[i + 1] + up, N[i + 2] * c - N[i] * s).normalize(); T.n.push(V.x, V.y, V.z); T.c.push(C[i] * lum, C[i + 1] * lum, C[i + 2] * lum);
      T.pc.push(x, -0.05, z, t); T.by.push(x, z); if (T.mv) T.mv.push(x, 0, z, 3);
    }
  };
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.4) / n), a = i * gold + S.r(-0.2, 0.2), x = Math.cos(a) * q * r, z = Math.sin(a) * q * r, tall = h * S.r(0.82, 1.12) * (1 - 0.22 * q ** 4), turn = S.r(0, TAU), wide = S.r(0.9, 1.25), lum = S.r(0.88, 1.1), v = Math.floor(S.r(0, forms));
    put(S.parts.still, mown[v], x, z, turn, 1, 1, lum, -1);
    bits.push([z * 0.8 + x * 0.25 + S.r(-0.4, 0.4), (t) => put(to, grown[v], x, z, turn, wide, tall, lum, t)]);
  }
  S.bits(bits);
}

export const DIGS = {
  /** Old beds of ore worn out of a rusty hummock, rust, ochre and grey metal by turns, all tipped one way. */
  iron(S) {
    S.heap(2.95, 2.55, 0.72, (x, y, z) => mix('#7c4634', '#ad6845', y * 1.1 + hash(Math.round(x * 2.5), Math.round(z * 2.5)) * 0.35), { rings: 4, sides: 15, rough: 0.22 });
    const bits = [], BED = [['still', '#a4512f'], ['gloss', '#5d5a60'], ['still', '#c9803f'], ['still', '#8c3f29'], ['gloss', '#77727a'], ['still', '#b8623a']];
    for (const [k, [x, z, w, n, yaw]] of [[0.5, -0.65, 1.75, 6, 0.2], [-0.95, -0.25, 1.45, 5, -0.15], [1.5, 0.4, 1.1, 4, 0.5], [-0.2, 0.85, 1.15, 4, 0.05], [-1.85, 0.75, 0.75, 3, -0.4]].entries()) { // (they go from the top down, the small ones first)
      const lean = 0.36 + S.r(-0.05, 0.05); let y = -0.1;
      for (let i = 0; i < n; i++) {
        const h = S.r(0.2, 0.32) * (S.low ? 1.25 : 1), [part, c] = BED[(i + Math.round(x * 2 + 8)) % BED.length], s = w * (1.04 - 0.07 * i) * S.r(0.92, 1.08), at = [S.r(-0.07, 0.07), y, S.r(-0.07, 0.07)], ry = S.r(0, TAU); y += h * 0.94;
        bits.push([i * 0.45 + k * 0.9 + S.r(0, 0.3), (t) => S.whole(x, z, () => S.within([x, 0, z], [0.1, yaw, lean], 1, () => S.piece(t, [at[0], at[1], at[2]], () => S.into(part, () => S.slab(s, h, s * 0.82, S.low ? 5 : 7, c, at, [0, ry, 0], { foot: false, jit: 0.2 })))))]);
        if (S.low && i > 2) break;
      }
    }
    for (const [a, p, q] of round(S, S.low ? 3 : 8)) { const d = 2.1 + p * 0.6, w = 0.22 + q * 0.26; bits.push([S.r(0, 3), (t) => S.piece(t, [Math.cos(a) * d, 0, Math.sin(a) * d * 0.9], () => S.stone(w * 1.2, w * 0.8, w, q > 0.5 ? '#9a4c30' : '#6a5550', [Math.cos(a) * d, w * 0.25 + 0.05, Math.sin(a) * d * 0.9], [p, q * 6, 0], 0))]); }
    S.bits(bits);
  },

  /** A bank cut open: grey shale at its foot, the black seam, brown earth over it with its turf. On its back the seam breaks through the turf. */
  coal(S) {
    S.heap(3.0, 2.1, 1.35, (x, y) => (y > 0.75 ? mix('#7c9a4c', '#8fae58', hash(Math.round(x * 3), 4)) : mix('#74563d', '#8a6a4a', y)), { at: [0, 0, -1.05], rings: 4, sides: 15, form: (q) => 1 - q ** 3, rough: 0.12, reach: (a) => 1 - 0.52 * smooth(0.25, 0.9, Math.sin(a)) }); // (it keeps behind the cut)
    // (a layer is laid of blocks, no two alike, so that it has no ruled edge)
    const layer = (n, wide, y, h, d, z, cols, up = 0.05) => { const w = wide / n; for (let k = 0; k < n; k++) S.hewn(w * S.r(1.0, 1.12), h * S.r(0.92, 1.1), d * S.r(0.95, 1.05), cols[k % cols.length], [(k + 0.5) * w - wide / 2, y + S.r(-up, up), z + S.r(-0.08, 0.08)], [S.r(-0.03, 0.03), S.r(-0.07, 0.07), S.r(-0.04, 0.04)], 0.045, { foot: false }); };
    layer(S.low ? 3 : 5, 4.8, -0.28, 1.0, 2.2, 0, ['#85817a', '#918b81', '#7a766f']); layer(S.low ? 2 : 4, 4.5, 0.25, 0.2, 2.05, 0, ['#9c968b', '#a8a196'], 0.02);
    S.hewn(4.0, 1.0, 1.2, '#3b3029', [0, 0.8, -0.35], undefined, 0.03, { foot: false }); // (what is behind the coal: when it is all taken, the cut is brown and dull)
    layer(S.low ? 3 : 5, 4.5, 1.42, 0.36, 1.95, -0.25, ['#6f5139', '#7d5d41', '#654932'], 0.03); layer(S.low ? 2 : 4, 4.15, 1.58, 0.22, 1.75, -0.32, ['#86643f', '#917049'], 0.02);
    S.heap(2.42, 1.2, 0.3, (x, y) => (y < 0.0 ? '#6f7f3f' : mix('#7f9f4b', '#9abb60', y * 2.4 + hash(Math.round(x * 3), 9) * 0.35)), { at: [0, 1.62, -0.36], rings: 3, sides: 17, rough: 0.2, skirt: 0.13 }); // (its turf hangs over the edge)
    if (!S.low) {
      for (let k = 0; k < 7; k++) { const x = -2.0 + k * 0.65 + S.r(-0.2, 0.2), z = 0.7 + S.r(-0.05, 0.08); S.stick([x, 1.6, z - 0.1], [x + S.r(-0.12, 0.12), 1.28 + S.r(-0.06, 0.1), z + 0.05], 0.022, 0.008, 3, k % 2 ? '#5a4330' : '#8d6d4b', { foot: false }); } // (roots)
      for (let k = 0; k < 34; k++) { const a = S.r(0, TAU), q = S.r(0.35, 0.98), h = S.r(0.16, 0.32); S.add(new THREE.ConeGeometry(0.042, h, 3), k % 3 ? '#7a9b45' : '#94b358', [Math.cos(a) * 2.42 * q, 1.6 + 0.3 * (1 - q * q) ** 1.15 + h * 0.4, -0.36 + Math.sin(a) * 1.2 * q], [S.r(-0.1, 0.6), S.r(0, 3), S.r(-0.4, 0.4)], 1, { foot: false }); }
    }
    const bits = [], BLACK = ['#26242a', '#1d1b21', '#35323c', '#222026'];
    const block = (x, y, z, w, h, d, when) => { const c = BLACK[Math.floor(S.r(0, 4))], ry = S.r(-0.13, 0.13), rz = S.r(-0.06, 0.06); bits.push([when, (t) => S.piece(t, [x, y - h * 0.4, z - d * 0.4], () => S.gloss(() => S.hewn(w, h, d, c, [x, y, z], [rz, ry, rz], 0.11, { foot: false, jit: 0.4 })))]); };
    const cols = S.low ? 4 : 7;
    for (let row = 0; row < 2; row++) for (let k = 0; k < cols; k++) { const w = 4.15 / cols; block(-2.08 + (k + 0.5) * w + (row ? 0.12 : 0), 0.6 + row * 0.46, 0.5 + S.r(-0.07, 0.17), w * S.r(0.94, 1.04), 0.49, 0.75, row + S.r(0, 0.9)); }
    for (const side of [-1, 1]) for (let row = 0; row < 2; row++) block(side * 2.08, 0.6 + row * 0.46, -0.32, 0.46, 0.49, 0.9, row + S.r(0, 0.9));
    for (let k = 0, n = S.low ? 4 : 9; k < n; k++) { // (its back: a broken black band along the slope, as high up as the seam lies in front)
      const a = Math.PI - 0.12 + ((k + 0.5) / n) * (Math.PI + 0.24), q = 0.74 + S.r(-0.05, 0.05), x = Math.cos(a) * 3.0 * q, z = -1.05 + Math.sin(a) * 2.1 * q, y = 1.35 * (1 - q ** 3) + 0.02, w = S.r(0.62, 0.86) * (S.low ? 1.5 : 1), h = S.r(0.36, 0.5), ry = Math.atan2(x / 9, (z + 1.05) / 4.41), c = BLACK[k % 4];
      bits.push([S.r(-0.2, 1.8), (t) => S.piece(t, [x * 0.86, y - h * 0.6, -1.05 + (z + 1.05) * 0.86], () => S.gloss(() => S.hewn(w, h, 0.5, c, [x, y, z], [0.16, ry + S.r(-0.15, 0.15), S.r(-0.08, 0.08)], 0.13, { foot: false, jit: 0.4 })))]);
    }
    for (let k = 0; k < (S.low ? 3 : 9); k++) { const x = S.r(-1.9, 1.9), z = 1.35 + S.r(0, 0.75), w = S.r(0.16, 0.36); bits.push([S.r(-0.5, 1), (t) => S.piece(t, [x, 0, z], () => S.gloss(() => S.stone(w * 1.2, w * 0.85, w, BLACK[k % 4], [x, w * 0.3, z], [S.r(0, 1), S.r(0, 6), 0], 0)))]); }
    S.bits(bits);
  },

  /** A still black pool with a rim of tarry stones; bubbles come up in it. */
  oil(S) {
    const down = (x, z) => { const k = smooth(0.7, 1, Math.hypot(x / 3.1, z / 2.8)); return [x * k, z * k]; }; // (level within its rim; outside it goes down to the land)
    S.by = down; S.heap(3.1, 2.8, 0.42, (x, y, z) => { const q = Math.hypot(x / 2.2, z / 1.95); return mix('#241d18', '#6d5c45', smooth(1.02, 1.42, q) + hash(Math.round(x * 3), Math.round(z * 3)) * 0.12); }, { rings: 6, sides: 18, rough: 0.09, skirt: 1.1, form: (q) => (q < 0.68 ? -0.9 + 1.25 * smooth(0.3, 0.68, q) + 0.65 * smooth(0.56, 0.7, q) : 1 - smooth(0.7, 1, q) * 0.98) });
    // (the pool falls as it is taken, and draws in from its rim)
    S.by = [0, 0]; S.sinks(() => S.gloss(() => {
      const n = S.low ? 11 : 20, P = Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU, w = 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5); return [Math.cos(a) * 2.2 * w, 0.2, Math.sin(a) * 1.97 * w]; }), out = [], half = P.map(([x, y, z]) => [x * 0.55 + 0.1, y, z * 0.55]);
      for (let k = 0; k < n; k++) { const m = (k + 1) % n; out.push(...half[k], ...P[m], ...P[k], ...half[k], ...half[m], ...P[m], 0, 0.2, 0, ...half[m], ...half[k]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); S.add(g, (x, y, z) => { const q = hash(Math.round(x * 2.2 + 9), Math.round(z * 2.2 + 9)); return q > 0.86 ? '#2e2440' : q > 0.74 ? '#1c2f33' : q > 0.66 ? '#33261a' : '#0f0d10'; }, undefined, undefined, 1, { foot: false, jit: 0 });
    }));
    for (const [a, p, q] of round(S, S.low ? 7 : 13)) { const d = 1.02 + p * 0.12, w = 0.3 + q * 0.42; S.by = down(Math.cos(a) * 2.2 * d, Math.sin(a) * 1.98 * d); S.stone(w * 1.25, w * 0.8, w, q > 0.6 ? '#3a332c' : p > 0.5 ? '#574b3d' : '#2b2521', [Math.cos(a) * 2.2 * d, 0.36, Math.sin(a) * 1.98 * d], [p, a, q], S.low ? 0 : 1); }
    if (!S.low) for (const [a, p] of round(S, 6, 2.2, 4.1)) { const x = Math.cos(a) * 2.55, z = Math.sin(a) * 2.25; S.by = down(x, z); S.stick([x, 0.1, z], [x + (p - 0.5) * 0.3, 0.75 + p * 0.5, z - 0.12], 0.022, 0.01, 3, '#3d342a', { foot: false }); }
    S.by = [0, 0]; for (const [x, z, r] of [[0.35, 0.25, 0.22], [-0.7, -0.2, 0.16], [0.9, -0.55, 0.13], [-0.25, 0.8, 0.14]].slice(0, S.low ? 2 : 4)) S.sinks(() => S.moving([x, 0.2, z], 4, () => S.add(new THREE.SphereGeometry(r, S.low ? 5 : 8, S.low ? 3 : 4, 0, TAU, 0, Math.PI / 2), '#231c26', [x, 0.2, z], undefined, 1, { foot: false, jit: 0.3 })));
    S.by = null;
  },

  /** Green knobs crowded over grey boulders, with bright metal between them. */
  copper(S) {
    const rocks = [[-0.45, 0.42, -0.35, 2.7, 1.75, 2.1, '#8d8172'], [1.3, 0.28, 0.15, 1.7, 1.3, 1.6, '#9b8d7b'], [-1.65, 0.18, 0.5, 1.3, 1.0, 1.2, '#81766a']];
    for (const [x, y, z, w, h, d, c] of rocks) S.stone(w, h + 0.8, d, c, [x, y - 0.3, z], [0.1, x * 2, 0.05]);
    S.heap(2.7, 2.2, 0.3, (x, y) => mix('#7d7264', '#6f8a72', y * 2), { rings: 2, sides: 13, rough: 0.2 });
    const bits = [], GREEN = ['#2f9a76', '#43b38b', '#23825f', '#66c7a0', '#3a87b0'], n = S.low ? 13 : 38;
    for (let i = 0; i < n; i++) {
      const [x, y, z, w, h, d] = rocks[i % 7 < 4 ? 0 : i % 7 < 6 ? 1 : 2], a = S.r(0, TAU), up = S.r(0.05, 1.25), cx = Math.cos(a) * Math.cos(up), cz = Math.sin(a) * Math.cos(up) * (S.r() < 0.72 ? Math.sign(Math.sin(a)) || 1 : 1), cy = Math.sin(up), r = S.r(0.17, 0.4) * (S.low ? 1.45 : 1);
      const at = [x + cx * w * 0.47, y - 0.3 + cy * (h + 0.8) * 0.47, z + cz * d * 0.47], c = GREEN[Math.floor(S.r() ** 1.3 * 5)]; if (at[1] < 0.02) at[1] = 0.05 + S.r(0, 0.2);
      bits.push([cy * 2 + S.r(0, 1.4), (t) => S.piece(t, at, () => S.ball(r, S.low ? 0 : 1, (px, py) => mix(c, '#a5e3c4', smooth(0.1, 1, py / r) * 0.45), at, [1, 0.86, 1], [a, up, 0], { foot: false, jit: 0.16 }))]);
      if (i % 4 === 0) bits.push([S.r(0, 2.4), (t) => S.piece(t, at, () => S.gloss(() => { for (let k = 0; k < (S.low ? 1 : 3); k++) S.stone(0.26, 0.16, 0.2, k % 2 ? '#e08a4c' : '#c8693a', [at[0] + S.r(-0.3, 0.3), at[1] + S.r(-0.1, 0.22), at[2] + S.r(0, 0.3)], [S.r(0, 3), S.r(0, 3), 0], 0); }))]);
    }
    S.bits(bits);
  },

  /** Tall steel-blue slabs leaning together, banded with white quartz. */
  titanium(S) {
    const bits = [], BLUE = ['#7488a9', '#8b9dbb', '#62749a', '#a3b3ca'];
    S.heap(2.5, 2.1, 0.34, (x, y) => mix('#7f8086', '#a6a5a2', y * 2), { rings: 2, sides: 12, rough: 0.24 });
    for (const [a, p, q] of round(S, S.low ? 6 : 13)) { const w = 0.35 + q * 0.6, d = 1.55 + p * 0.75; S.stone(w * 1.2, w * 0.9, w, p > 0.6 ? '#efeae0' : q > 0.5 ? '#8c8d92' : '#a09f9c', [Math.cos(a) * d, 0.12, Math.sin(a) * d * 0.85], [p, a, q], S.low ? 0 : 1); }
    for (const [x, z, h, w, d, yaw] of [[0.05, -0.35, 3.3, 1.0, 0.5, 0.1], [-0.8, 0.05, 2.65, 0.85, 0.42, -0.25], [0.95, -0.05, 2.5, 0.9, 0.4, 0.35], [-1.5, -0.45, 1.75, 0.7, 0.4, -0.1], [1.65, -0.55, 1.7, 0.7, 0.36, 0.5], [0.4, 0.7, 1.55, 0.7, 0.36, -0.1], [-0.5, 0.9, 1.1, 0.6, 0.34, 0.3], [1.35, 0.75, 0.95, 0.5, 0.3, 0.1]]) {
      const parts = S.low ? Math.min(2, Math.ceil(h / 1.3)) : Math.ceil(h / 0.95), one = h / parts, tip = 0.24 + S.r(-0.06, 0.08), c0 = Math.floor(S.r(0, 4));
      for (let i = 0; i < parts; i++) {
        const top = i === parts - 1, k = 1 - i * 0.09, c = BLUE[(c0 + i) % 4], y = -0.2 + i * one;
        bits.push([y + one + S.r(0, 0.5), (t) => S.whole(x, z, () => S.within([x, 0, z], [0.07, yaw, -tip], 1, () => S.piece(t, [0, y, 0], () => S.gloss(() => {
          if (top) { const g = new THREE.CylinderGeometry(0.2, 0.7, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), q = g.attributes.position; for (let j = 0; j < q.count; j++) if (q.getY(j) > 0.5) { q.setX(j, q.getX(j) - 0.24); q.setY(j, q.getY(j) + q.getX(j) * 0.55); } S.add(g, c, [0, y, 0], [0, S.r(-0.05, 0.05), 0], [w * k, one * 1.05, d * k], { foot: false, jit: 0.3 }); }
          else S.hewn(w * k, one * 1.03, d * k, c, [0, y + one / 2, 0], [0, S.r(-0.06, 0.06), 0], 0.05, { foot: false, jit: 0.3 });
        }))))]);
        if (i && !S.low) bits.push([y + one + 0.02, (t) => S.whole(x, z, () => S.within([x, 0, z], [0.07, yaw, -tip], 1, () => S.piece(t, [0, y, 0], () => S.hewn(w * k * 1.1, 0.09, d * k * 1.16, '#f4f0e6', [0, y + 0.02, 0], [0, 0, S.r(-0.1, 0.1)], 0.05, { foot: false, jit: 0.05 }))))]);
      }
    }
    S.bits(bits);
  },

  /** A small steaming vent, its lip crusted yellow. */
  sulphur(S) {
    S.heap(2.75, 2.45, 1.0, (x, y, z) => { const q = Math.hypot(x / 2.75, z / 2.45); return q < 0.2 ? '#2c241d' : y > 0.42 ? mix('#f6d322', '#fff39a', hash(Math.round(x * 4), Math.round(z * 4))) : mix('#7a6d5f', '#e0c65a', y * 2.1); }, { rings: 6, sides: 17, rough: 0.13, skirt: 1, form: (q) => (q < 0.36 ? 0.12 + 0.88 * smooth(0.08, 0.36, q) : (1 - smooth(0.36, 1.04, q)) ** 1.3) });
    const bits = [], n = S.low ? 9 : 25, YELLOW = ['#ffe41f', '#fff16a', '#f8d00c', '#fff9b0'];
    for (const [i, [a, p, q]] of round(S, n).entries()) {
      const d = i % 3 ? 0.4 + p * 0.16 : 0.62 + p * 0.3, x = Math.cos(a) * 2.75 * d, z = Math.sin(a) * 2.45 * d, y = (1 - smooth(0.36, 1.04, d)) ** 1.3 - 0.06, big = 0.62 + q * 0.6;
      bits.push([y + S.r(0, 0.8), (t) => S.piece(t, [x, y - 0.1, z], () => { S.stone(0.42 * big, 0.22 * big, 0.36 * big, YELLOW[(i + 2) % 4], [x, y + 0.03, z], [0, a, 0], 0); S.gloss(() => { for (let k = 0; k < (S.low ? 2 : 5); k++) S.prism(0.075 * big, S.r(0.24, 0.52) * big, 4, YELLOW[(k + i) % 4], [x + S.r(-0.13, 0.13), y, z + S.r(-0.13, 0.13)], [S.r(-0.6, 0.6), S.r(0, 3), S.r(-0.6, 0.6)]); }); })]);
    }
    S.bits(bits);
    for (const [a, p, q] of round(S, S.low ? 3 : 7)) { const w = 0.3 + q * 0.4; S.stone(w * 1.2, w * 0.8, w, p > 0.5 ? '#6b5d52' : '#8c7d6a', [Math.cos(a) * 2.35, 0.08, Math.sin(a) * 2.1], [p, a, q], 0); }
  },

  /** A fan of black glass blades out of dark lava. */
  obsidian(S) {
    S.heap(2.35, 2.0, 0.4, (x, y) => mix('#3b3436', '#5a4c4c', y * 2), { rings: 3, sides: 13, rough: 0.3 });
    for (const [a, p, q] of round(S, S.low ? 5 : 9)) { const w = 0.45 + q * 0.5; S.stone(w * 1.3, w * 0.85, w, p > 0.5 ? '#4a4042' : '#332d30', [Math.cos(a) * (1.4 + p * 0.6), 0.14, Math.sin(a) * (1.2 + p * 0.5)], [p, a, q], S.low ? 0 : 1); }
    const bits = [], n = S.low ? 9 : 19, GLASS = ['#1b1623', '#2a2238', '#14111a', '#3a2f4e'];
    for (let i = 0; i < n; i++) {
      const q = i / n, a = i * 2.4 + S.r(-0.2, 0.2), out = 0.08 + 0.62 * q, h = lerp(2.75, 0.75, q ** 0.8) * S.r(0.88, 1.1), w = lerp(0.74, 0.44, q), x = Math.cos(a) * (0.12 + q * 1.2), z = Math.sin(a) * (0.12 + q * 1.0), c = GLASS[i % 4];
      bits.push([h + S.r(0, 0.9), (t) => S.piece(t, [x, -0.05, z], () => S.gloss(() => {
        const g = new THREE.LatheGeometry([[0.34, 0], [0.5, 0.3], [0.37, 0.68], [0.0001, 1]].map(([r, y]) => new THREE.Vector2(r, y)), S.low ? 4 : 5), p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) + 0.3 * p.getY(j) ** 2);
        S.add(g, (px, py) => mix(c, '#6d5a94', py * py * 0.5), [x, -0.2, z], [Math.sin(a) * out, -a + 1.2, -Math.cos(a) * out], [w, h + 0.2, w * 0.46], { foot: false, jit: 0.75 });
      }))]);
    }
    for (let k = 0; k < (S.low ? 2 : 8); k++) { const a = S.r(0, TAU), d = S.r(1.7, 2.3), w = S.r(0.14, 0.3); bits.push([S.r(0, 2), (t) => S.piece(t, [Math.cos(a) * d, 0, Math.sin(a) * d], () => S.gloss(() => S.stone(w * 1.5, w * 0.5, w, GLASS[k % 4], [Math.cos(a) * d, w * 0.2 + 0.05, Math.sin(a) * d], [0.3, a, 0.4], 0)))]); }
    S.bits(bits);
  },

  /** A pale crescent of the finest sand, with twigs of glass where lightning struck it. */
  sand(S) {
    // (its rows run along the crest, which so is one clean line: the wind's side rises to it gently, the lee falls steeply; the rows are ripples, light and less light by turns)
    const nx = S.low ? 12 : 24, wind = S.low ? 4 : 9, lee = S.low ? 2 : 4, X = 4.1, crest = (x) => -0.75 + 0.2 * x * x;
    const H = (x, z, windy = z < crest(x)) => { const u = x / X, s = z - crest(x), A = 1.42 * Math.max(0, 1 - Math.abs(u) ** 2.4), q = windy ? 1 - (s / (2.7 - 0.9 * u * u)) ** 2 : 1 - s / (1.8 - 0.7 * Math.abs(u)); return A * Math.max(-0.25, q) - 0.04; };
    const row = (x, j) => { const u = x / X; return crest(x) + (j < wind ? -(1 - j / wind) * 1.07 * (2.7 - 0.9 * u * u) : ((j - wind) / lee) * 1.12 * (1.8 - 0.7 * Math.abs(u))); };
    S.sinks(() => S.sheetOf(nx, wind + lee, (i, j) => { const x = -X + (2 * X * i) / nx, z = row(x, j); return [x, H(x, z), z]; }, (x, y, z) => { const u = x / X, s = crest(x) - z; return s < 0.004 ? mix('#efd9aa', '#fdefd0', y + 0.15).multiplyScalar(1.06) : mix('#f6e6c0', '#fffaec', y * 0.55 + (Math.round((s / (1.07 * (2.7 - 0.9 * u * u))) * wind) % 2 ? 0.42 : 0.02)); },
      // (sand lies smooth: no facets but the crest between its two sides)
      (x, z, mx, mz) => { const windy = mz < crest(mx), e = 0.04; return [(H(x - e, z, windy) - H(x + e, z, windy)) / (2 * e), 1.35, (H(x, z - e, windy) - H(x, z + e, windy)) / (2 * e)]; }));
    const bits = [];
    for (const [x, z, s] of [[-0.9, 0.55, 1.1], [1.15, 0.85, 0.85], [0.15, 1.35, 0.7], [-2.3, 1.7, 0.6], [2.5, 1.9, 0.55]].slice(0, S.low ? 3 : 5)) {
      const way = S.r(0, TAU), y = Math.max(0, H(x, z)) * 0.6;
      bits.push([S.r(0, 1), (t) => S.piece(t, [x, y - 0.1, z], () => S.gloss(() => {
        const twig = (from, dir, len, r, deep) => { const to = [from[0] + dir[0] * len, from[1] + dir[1] * len, from[2] + dir[2] * len]; S.stick(from, to, r, r * 0.72, S.low ? 3 : 5, deep % 2 ? '#e9fff4' : '#d2f2e6', { foot: false, jit: 0.3 }); if (deep < (S.low ? 1 : 3)) for (let k = 0; k < (deep ? 2 : 3); k++) { const b = way + k * 2.2 + deep; twig(to, [Math.cos(b) * 0.55, 0.8 - deep * 0.12, Math.sin(b) * 0.55], len * 0.62, r * 0.66, deep + 1); } };
        twig([x, y - 0.12, z], [0.1, 1, 0.06], 0.5 * s, 0.075 * s, 0);
      }))]);
    }
    S.bits(bits);
  },

  /** Clay cut in steps down to the water, red over grey-blue, wet at its foot. */
  clay(S) {
    S.heap(2.9, 1.9, 1.05, (x, y) => (y > 0.72 ? mix('#7d9a4c', '#90ae5a', hash(Math.round(x * 3), 2)) : mix('#8a5a40', '#a56f4e', y)), { at: [0, 0, -1.15], rings: 4, sides: 14, form: (q) => 1 - q ** 3, rough: 0.13, skirt: 1, reach: (a) => 1 - 0.4 * smooth(0.25, 0.9, Math.sin(a)) });
    S.hewn(4.4, 1.5, 1.5, '#8d5238', [0, 0.02, -0.45], undefined, 0.04, { foot: false }); S.hewn(4.5, 1.3, 1.4, '#7c4d3b', [0, -0.35, 0.45], undefined, 0.04, { foot: false }); S.gloss(() => S.hewn(3.9, 1.2, 1.3, '#716a68', [0.05, -0.74, 1.35], undefined, 0.05, { foot: false }));
    const bits = [], ROWS = [[4.5, 0.62, -0.2, ['#bd7048', '#c98259', '#b0643f']], [4.7, 0.2, 0.68, ['#a65a3b', '#b56a47', '#984f34']], [3.9, -0.14, 1.5, ['#8b8683', '#7d8286', '#99908a']]];
    ROWS.forEach(([wide, y, z, cols], row) => {
      const n = S.low ? 4 : 8 - row;
      for (let k = 0; k < n; k++) { const w = wide / n, u = (k + 0.5) / n - 0.5, x = u * wide, zz = z - u * u * 1.1 + S.r(-0.06, 0.06), h = 0.46 + S.r(-0.03, 0.05), c = cols[Math.floor(S.r(0, 3))], d = 1.02; bits.push([(2 - row) * 0.6 + S.r(0, 1.1), (t) => S.piece(t, [x, y - 0.2, zz - 0.45], () => S.into(row === 2 ? 'gloss' : 'still', () => S.hewn(w * 0.985, h, d, c, [x, y, zz], [0.05, S.r(-0.05, 0.05), 0], 0.07, { foot: false, jit: 0.16 })))]); }
    });
    if (!S.low) for (let k = 0; k < 18; k++) { const x = S.r(-2.0, 2.0), z = -1.15 + S.r(-0.5, 0.35), h = S.r(0.14, 0.3); S.add(new THREE.ConeGeometry(0.045, h, 3), k % 3 ? '#7a9b45' : '#94b358', [x, 1.02 * (1 - Math.hypot(x / 2.9, (z + 1.15) / 1.9) ** 3) + h * 0.35, z], [S.r(-0.2, 0.5), S.r(0, 3), S.r(-0.3, 0.3)], 1, { foot: false }); }
    S.bits(bits);
  },

  /** A mound of the reddest earth, studded with round pale pebbles. */
  bauxite(S) {
    const gully = (a) => 1 - 0.09 * (0.5 + 0.5 * Math.cos(a * 7)), form = (q) => (1 - q * q) ** 0.9;
    S.sinks(() => S.heap(3.0, 2.65, 1.65, (x, y, z) => { const a = Math.atan2(z, x); return mix('#a93c22', '#d8663a', y * 0.42 + 0.35 * (0.5 - 0.5 * Math.cos(a * 7)) + 0.12); }, { rings: 6, sides: 21, rough: 0.13, form, reach: gully }));
    S.heap(3.3, 2.9, 0.16, '#b1502f', { rings: 2, sides: 15, rough: 0.25 });
    const bits = [], n = S.low ? 14 : 52, PALE = ['#f0d6b4', '#e6b78c', '#fbe9d0', '#d98f66'];
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n) * 0.96, a = i * 2.4, r = S.r(0.09, 0.19) * (S.low ? 1.5 : 1), x = Math.cos(a) * 3.0 * q * 0.94, z = Math.sin(a) * 2.65 * q * 0.94, y = 1.65 * form(q) * 0.97; bits.push([y + S.r(0, 0.7), (t) => S.rides(t, [x, y, z], () => S.ball(r, S.low ? 0 : 1, PALE[i % 4], [x, y + r * 0.2, z], [1, 0.85, 1], undefined, { foot: false }))]); }
    for (const [a, p, q] of round(S, S.low ? 3 : 7)) { const w = 0.34 + q * 0.4; bits.push([S.r(0, 1), (t) => S.piece(t, [Math.cos(a) * 2.7, 0, Math.sin(a) * 2.4], () => S.stone(w * 1.2, w * 0.85, w, p > 0.5 ? '#c4532f' : '#9d3c24', [Math.cos(a) * 2.7, 0.14, Math.sin(a) * 2.4], [p, a, q], S.low ? 0 : 1))]); }
    S.bits(bits);
  },

  /** Three pale trunks cut in spirals, a cup of white sap on each, under dark shining crowns. */
  rubber(S) {
    const bits = [];
    [[-1.35, 0.35, 5.2, 0.25, -0.05], [1.3, 0.55, 5.6, 0.27, 0.06], [0.05, -1.35, 6.1, 0.29, 0.01]].forEach(([x, z, h, r, lean], i) => S.whole(x, z, () => {
      const sap = (when, fn) => bits.push([when, (t) => S.whole(x, z, () => fn(t))]);
      const at = (y) => { const u = y / h; return [x + lean * y + Math.sin(u * 3 + i) * 0.07, y, z + Math.cos(u * 2.4 + i * 2) * 0.06]; }, rad = (y) => r * (1.28 - 0.62 * smooth(0, h, y) - 0.2 * smooth(0, 0.6, y)), n = S.low ? 3 : 6, sides = S.low ? 6 : 9;
      for (let k = 0; k < n; k++) { const a = (k / n) * h - (k ? 0 : 0.4), b = ((k + 1) / n) * h; S.stick(at(a), at(b), rad(Math.max(0, a)), rad(b), sides, k % 2 ? '#c4b69f' : '#b5a68e', { foot: false, open: true, jit: 0.1 }); }
      // the cuts wind down half of the trunk to a spout, and a cup hangs under it
      const face = Math.atan2(z, x) + 0.35, cup = 0.85, on = (a, y, more) => { const c = at(y), q = rad(y) + more; return [c[0] + Math.cos(a) * q, y, c[2] + Math.sin(a) * q]; };
      for (let m = 0; m < (S.low ? 2 : 4); m++) { const y0 = cup + 0.45 + m * 0.34, N = S.low ? 3 : 6, line = Array.from({ length: N + 1 }, (_, k) => on(face + (k / N) * 2.5, y0 + (k / N) * 0.42, 0.004)); for (let k = 0; k < N; k++) S.stick(line[k], line[k + 1], 0.03, 0.03, 3, '#6b4a36', { foot: false }); sap(m, (t) => S.piece(t, line[0], () => S.gloss(() => { for (let k = 0; k < N; k++) S.stick(line[k].map((v, j) => (j === 1 ? v - 0.025 : v)), line[k + 1].map((v, j) => (j === 1 ? v - 0.025 : v)), 0.024, 0.024, 3, '#fffaf0', { foot: false, jit: 0 }); }))); }
      const top = on(face, cup + 1.85, 0.006), low = on(face, cup + 0.28, 0.01), c = on(face, cup, 0.15);
      sap(-1, (t) => S.piece(t, low, () => S.gloss(() => S.stick(low, top, 0.02, 0.014, 3, '#fffaf0', { foot: false, jit: 0 }))));
      S.stick(on(face, cup + 0.24, -0.02), on(face, cup + 0.17, 0.14), 0.03, 0.02, 4, '#8b8f92', { foot: false });
      S.turned([[0.06, 0], [0.15, 0.08], [0.17, 0.17], [0.145, 0.17], [0.12, 0.1]], S.low ? 6 : 10, '#7a5138', c, undefined, 1, { foot: false }); S.add(new THREE.TorusGeometry(rad(cup) + 0.015, 0.014, 3, S.low ? 7 : 12).rotateX(Math.PI / 2), '#5f6266', at(cup + 0.12), undefined, 1, { foot: false });
      sap(-2 - i * 0.1, (t) => S.piece(t, [c[0], c[1] + 0.05, c[2]], () => S.gloss(() => S.add(new THREE.CircleGeometry(0.145, S.low ? 6 : 10).rotateX(-Math.PI / 2), '#fffdf6', [c[0], c[1] + 0.145, c[2]], undefined, 1, { foot: false, jit: 0 }))));
      const crown = at(h), LEAF = ['#2d6a3d', '#3a7f48', '#235632', '#4a9254'];
      S.moving([crown[0], 1.2, crown[2]], 3, () => { for (let k = 0; k < (S.low ? 3 : 7); k++) { const a = k * 2.4 + i, d = k ? 0.72 + 0.12 * (k % 3) : 0, w = (k ? 0.82 : 1.05) * (S.low ? 1.3 : 1) * S.r(0.9, 1.12); S.stone(w * 2, w * 1.15, w * 2, (px, py) => mix(LEAF[k % 4], '#6fae5c', smooth(0.05, 0.5, py) * 0.5), [crown[0] + Math.cos(a) * d, crown[1] + 0.12 + (k ? S.r(-0.25, 0.2) : 0.5), crown[2] + Math.sin(a) * d], [0.1, a, 0.1], 1); } });
    }));
    for (const [a, p, q] of round(S, S.low ? 5 : 14)) { const d = 1.0 + p * 1.9; S.within([Math.cos(a) * d, 0.02, Math.sin(a) * d], [0, a, 0], 0.7 + q * 0.6, () => S.moving([0, 0, 0], 3, () => { for (let k = 0; k < 4; k++) S.within([0, 0, 0], [0, k * 1.57 + p, 0], 1, () => S.add(new THREE.ConeGeometry(0.09, 0.5, 3).translate(0, 0.25, 0), k % 2 ? '#3f8147' : '#57985a', [0.05, 0, 0], [0, 0, -0.85], [1, 1, 0.5], { foot: false, up: 1.2 })); })); }
    S.bits(bits);
  },

  /** A golden stand, its ears nodding; mown from the front, it leaves stubble. */
  grain(S) {
    stand(S, { clumps: 118, r: 3.45, h: 1.08, stubble: '#c9a55a', stalk: (D, H, k) => {
      const straw = (x, y) => mix('#9c8a40', '#d6ac52', y * 1.1), a = k * 2.4, tilt = D.r(0.35, 1.05), bow = D.r(0.05, 0.12), EAR = ['#cf9634', '#dba842', '#e3b754', '#ebc76c'], c = Math.cos(a), s = Math.sin(a);
      // (a stalk that bends over at its top, two long leaves, and an ear of four rows of grains with its beard)
      if (D.low) { D.ribbon([[0, 0, 0], [0, H * 0.94, 0]], 0.034, a, straw, 0.02); D.turned([[0, 0], [0.047, 0.1], [0, 0.36]], 3, k % 3 ? '#e0b24a' : '#d09a38', [0, H * 0.92, 0], [tilt, a, 0], 1, { foot: false, jit: 0.2 }); if (k % 2) D.ribbon([[0, H * 0.2, 0], [c * 0.12, H * 0.62, s * 0.12], [c * 0.3, H * 0.6, s * 0.3]], 0.05, a + 1.57, '#c6b254'); return; }
      D.post(0.012, 0.008, H * 0.93, 3, straw, undefined, undefined, { foot: false, open: true });
      for (const [y, w, l] of [[0.18, a, 1], [0.42, a + 2.6, 0.75]]) { const cx = Math.cos(w), cz = Math.sin(w); D.ribbon([[0, H * y, 0], [cx * 0.09 * l, H * y + 0.24 * l, cz * 0.09 * l], [cx * 0.27 * l, H * y + (0.2 - bow) * l, cz * 0.27 * l]], 0.036, w + 1.57, (x, h) => mix('#9fa04a', '#d8bf60', h * 1.2)); }
      D.within([0, H * 0.92, 0], [tilt, a, 0], 1, () => {
        for (const [i, [r, h, y]] of [[0.028, 0.1, -0.01], [0.037, 0.1, 0.04], [0.036, 0.1, 0.09], [0.028, 0.14, 0.14]].entries()) D.add(new THREE.ConeGeometry(r, h, 4, 1, true).translate(0, h / 2, 0), EAR[i], [0, y, 0], [0, i * 0.8, 0], 1, { foot: false, jit: 0.22 });
        for (let i = 0; i < 3; i++) { const b = i * 2.1 + k; D.ribbon([[Math.cos(b) * 0.02, 0.12, Math.sin(b) * 0.02], [Math.cos(b) * 0.08, 0.4, Math.sin(b) * 0.08]], 0.012, b + 1.57, '#ecd085'); }
      });
    } });
  },

  /** A slender blue-green stand with flowers like bits of sky. */
  flax(S) {
    stand(S, { clumps: 112, r: 3.05, h: 0.8, stubble: '#9aa86a', stalk: (D, H, k) => {
      const green = (x, y) => mix('#5f8f52', '#9cc07c', y * 1.3), a = k * 2.4;
      if (D.low) D.ribbon([[0, 0, 0], [0, H, 0]], 0.03, a, green, 0.018); else D.post(0.011, 0.007, H, 3, green, undefined, undefined, { foot: false, open: true });
      for (let i = 0; i < (D.low ? 1 : 4); i++) { const y = H * (0.2 + i * 0.17), w = a + i * 2.4, l = 0.17 - i * 0.02; D.ribbon([[0, y, 0], [Math.cos(w) * l, y + l * 0.85, Math.sin(w) * l]], D.low ? 0.05 : 0.028, w + 1.57, i % 2 ? '#84ad68' : '#6f9d5c'); } // (small narrow leaves up the stem)
      if (k % 4 < 3) D.within([0, H, 0], [D.r(-0.15, 0.5), 0, D.r(-0.1, 0.5)], 1, () => { D.add(petals(D.low ? 0.125 : 0.105, 0.035, D.low), (x, y, z) => mix(k % 3 ? '#4f97ee' : '#74b4fb', '#a9d3ff', Math.hypot(x, z) * 8), undefined, [0, k, 0], 1, { foot: false, jit: 0.1 }); if (!D.low) D.add(new THREE.ConeGeometry(0.02, 0.035, 3, 1, true).translate(0, 0.017, 0), '#fff3b0', undefined, undefined, 1, { foot: false }); });
      else D.ball(0.03, 0, '#a9b870', [0, H + 0.02, 0], [1, 1.4, 1], undefined, { foot: false });
    } });
  },

  /** Clear blue blocks heaved up out of the white. */
  ice(S) {
    S.heap(2.8, 2.4, 0.34, (x, y) => mix('#cfe6f2', '#f6fbff', y * 2.8), { rings: 4, sides: 20, rough: 0.09, form: (q) => 1 - smooth(0.25, 1, q) });
    const bits = [];
    for (const [x, y, z, w, h, d, ry, tip] of [[-0.35, 0.55, -0.45, 1.55, 1.5, 1.3, 0.3, 0.1], [1.05, 0.42, -0.2, 1.15, 1.15, 1.1, -0.35, -0.16], [-1.5, 0.35, 0.25, 1.05, 0.95, 1.0, 0.7, 0.2], [0.25, 0.32, 0.95, 1.1, 0.85, 0.9, 0.12, -0.1], [-0.15, 1.5, -0.5, 1.0, 0.85, 0.9, -0.3, 0.12], [1.85, 0.22, 0.75, 0.7, 0.65, 0.7, 0.5, 0.25], [-0.85, 0.24, 1.35, 0.65, 0.6, 0.6, -0.5, 0.1], [0.95, 1.18, -0.25, 0.72, 0.55, 0.7, 0.9, -0.1]].slice(0, S.low ? 6 : 8)) {
      const parts = !S.low && w > 1 ? 4 : 1; // (a big block goes in quarters)
      for (let k = 0; k < parts; k++) { const px = parts > 1 ? (k % 2 ? 0.25 : -0.25) * w : 0, py = parts > 1 ? (k > 1 ? 0.25 : -0.25) * h : 0, pw = parts > 1 ? 0.5 : 1; bits.push([y + py + S.r(0, 0.6), (t) => S.whole(x * 0.8, z * 0.8, () => S.within([x, y, z], [tip * 0.6, ry, tip], 1, () => S.piece(t, [px, py - h * pw * 0.45, 0], () => S.gloss(() => S.hewn(w * pw * 0.985, h * pw * 0.985, d, (a, b) => mix('#58b2dd', '#dff5ff', smooth(-0.55, 0.6, b) * (0.55 + 0.45 * (y + py))), [px, py, 0], [0, S.r(-0.04, 0.04), 0], 0.06, { foot: false, jit: 0.3 })))))]); }
      if (!S.low && y < 1.1) bits.push([y + h * 0.5 + 0.7, (t) => S.whole(x * 0.8, z * 0.8, () => S.within([x, y, z], [tip * 0.6, ry, tip], 1, () => S.piece(t, [0, h * 0.4, 0], () => S.slab(w * 1.0, 0.13, d * 0.98, 7, '#fbfdff', [0, h * 0.47, 0], undefined, { foot: false }))))]);
    }
    for (const [a, p, q] of round(S, S.low ? 3 : 10)) { const h = 0.24 + q * 0.42, x = Math.cos(a) * (1.9 + p * 0.6), z = Math.sin(a) * (1.7 + p * 0.5); bits.push([S.r(0, 1), (t) => S.piece(t, [x, 0, z], () => S.gloss(() => S.prism(0.13 + 0.08 * p, h, 4, q > 0.5 ? '#a5dcf5' : '#d8f2ff', [x, 0, z], [Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5])))]); }
    S.bits(bits);
  },

  /** The mouth of a cave between great dark stones, with crystals that glow in it. */
  crystal(S) {
    S.heap(3.1, 2.5, 2.35, (x, y, z) => mix('#5f5a62', '#8b8790', y * 0.4 + hash(Math.round(x * 2), Math.round(z * 2)) * 0.3), { at: [0, 0, -1.0], rings: 5, sides: 17, rough: 0.2, skirt: 1.1, form: (q) => (1 - q ** 2.6) ** 0.9, reach: (a) => 1 - 0.87 * smooth(0.5, 0.9, Math.sin(a)) }); // (it keeps out of the hollow)
    // the hollow, dark, with the crystals' light on its walls
    S.add(new THREE.CylinderGeometry(0.75, 1.18, 2.0, S.low ? 7 : 12, 3, true, Math.PI / 2, Math.PI).translate(0, 0.9, 0), (x, y, z) => mix('#6a51a8', '#141019', smooth(-0.1, 1.15, y) + (z > -0.35 ? 0.35 : 0)), [0, 0, 0.62], undefined, [1, 1, 1.05], { sheet: true, foot: false, jit: 0.2 });
    S.add(new THREE.CircleGeometry(1.3, 10).rotateX(-Math.PI / 2), '#3d315c', [0, 0.05, 0.55], undefined, 1, { foot: false });
    for (const [x, y, z, w, h, d, ry, rz, c] of [[-1.35, 0.55, 0.75, 0.95, 2.5, 1.0, 0.25, 0.1, '#6d6871'], [1.4, 0.5, 0.7, 1.05, 2.3, 0.95, -0.3, -0.09, '#7b7680'], [-0.2, 2.05, 0.55, 2.5, 0.75, 1.25, 0.05, 0.05, '#837e88'], [0.1, 2.12, -0.5, 2.3, 0.75, 1.1, 0.3, 0.03, '#77727c'], [0.95, 2.45, 0.1, 1.2, 0.7, 1.0, 0.5, -0.12, '#6f6a73'], [-2.15, 0.1, 0.5, 0.95, 1.2, 0.9, 0.5, 0.2, '#77727b'], [2.2, 0.05, 0.35, 0.85, 1.05, 0.9, -0.4, -0.2, '#8a858d'], [-0.95, 0.0, 1.55, 0.55, 0.5, 0.5, 0.2, 0, '#7a757e'], [1.15, -0.02, 1.5, 0.45, 0.4, 0.45, 0.9, 0, '#6b666f']]) S.stone(w * 1.15, h * 1.1, d * 1.15, c, [x, y, z], [0, ry, rz]);
    if (!S.low) for (let k = 0; k < 16; k++) { const a = S.r(0, TAU), d = S.r(0.2, 0.62); S.ball(S.r(0.12, 0.24), 0, k % 2 ? '#6f8f4a' : '#86a558', [Math.cos(a) * 3.0 * d, 2.3 * (1 - d ** 2.6) ** 0.9 - 0.03, -1.0 + Math.sin(a) * 2.4 * d * (Math.sin(a) > 0.5 ? 0.5 : 1)], [1.3, 0.45, 1.2], undefined, { foot: false }); } // (moss)
    const bits = [], n = S.low ? 11 : 25, VIOLET = ['#b59cf6', '#9a78ee', '#d7c8ff', '#7f5fe0', '#e6b8ff'];
    for (let i = 0; i < n; i++) {
      const deep = i < n * 0.62, a = deep ? S.r(-0.05, Math.PI + 0.05) : S.r(-0.2, Math.PI + 0.2), d = deep ? S.r(0.55, 0.98) : S.r(1.15, 1.75), x = Math.cos(a) * d, z = 0.6 + (deep ? -Math.sin(a) * d * 0.75 : Math.sin(a) * d * 0.55 + 0.25), h = (deep ? S.r(0.55, 1.35) : S.r(0.28, 0.62)) * (S.low ? 1.15 : 1), r = h * S.r(0.12, 0.17), c = VIOLET[i % 5];
      if (!deep && Math.abs(x) > 0.75 && z < 1.35) continue;
      bits.push([h + S.r(0, 0.9), (t) => S.piece(t, [x, -0.05, z], () => S.lit(() => S.prism(r, h, S.low ? 4 : 6, (px, py) => mix(c, '#f6f0ff', smooth(0.45, 1, py / h) * 0.6), [x, 0, z], [Math.sin(a) * (deep ? 0.32 : 0.45), a, -Math.cos(a) * (deep ? 0.4 : 0.5) + (deep ? 0.75 * Math.cos(a) : 0)], { jit: 0.3 })))]);
    }
    if (!S.low) for (const [x, h] of [[-0.45, 0.6], [0.15, 0.8], [0.6, 0.5]]) bits.push([h + 0.4, (t) => S.piece(t, [x, 1.85, 0.35], () => S.lit(() => S.prism(h * 0.13, h, 6, VIOLET[Math.round(h * 10) % 5], [x, 1.9, 0.35], [Math.PI, 0, 0.1], { jit: 0.3 })))]); // (some hang)
    S.bits(bits);
  },
};
/** A sheet of ground laid through `at(i, j)`, its cells under the ground left out. `normal(x, z, mx, mz)`: which way it faces there, in the facet with its middle at (mx, mz), if it is to be smooth. */
Dig.prototype.sheetOf = function (nx, nz, at, color, normal) {
  const out = [], g = new THREE.BufferGeometry();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); if (Math.max(a[1], b[1], c[1], d[1]) < -0.02) continue; if ((i + j) % 2) out.push(...a, ...d, ...b, ...b, ...d, ...c); else out.push(...a, ...d, ...c, ...a, ...c, ...b); }
  const { p, n } = this.to, from = p.length; g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); this.add(g, color, undefined, undefined, 1, { foot: false, jit: normal ? 0 : 0.05 });
  if (normal) for (let i = from; i < p.length; i += 3) { const f = i - ((i - from) % 9); V.fromArray(normal(p[i], p[i + 2], (p[f] + p[f + 3] + p[f + 6]) / 3, (p[f + 2] + p[f + 5] + p[f + 8]) / 3)).normalize().toArray(n, i); }
  return this;
};

/** A kind's shape as geometries, one a part (null where it has none): `{ still, gloss, moving, lit }`, each with `pc` beside place, normal and colour. */
export function digGeos(good, low) {
  const S = new Dig(low, 7 + Object.keys(DIGS).indexOf(good) * 101); DIGS[good](S);
  const out = S.build(); for (const k in out) if (out[k]) { out[k].setAttribute('pc', new THREE.Float32BufferAttribute(S.parts[k].pc, 4)); out[k].setAttribute('by', new THREE.Float32BufferAttribute(S.parts[k].by, 2)); }
  return out;
}
