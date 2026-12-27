// The shapes of what lies in the ground for you to dig (world/veins.js says where each is). Made here in code, coloured corner by corner and
// flat-shaded, and each piece says what it is of (`wear`): then it wears the picture the land itself wears there (world/veinview.js). Each is known by its shape as well as by its colour: iron lies in rusty beds, coal is a black
// band in a bank cut open, copper grows in green knobs, titanium stands in tall steel-blue slabs, black glass in a fan of blades.
//
// A vein is taken bit by bit, and you see it go: a shape is put together of pieces, each with the spot it sinks into and the share
// left at which it goes (the attribute `pc`), over a bare foot that stays. In metres, standing on y = 0, its front toward +z. The ground is not as even as
// that: each corner is raised or lowered by the ground at a spot `by`: its own for the foot, which so lies close to the land, one and the same for all of a piece, and the
// middle, where nothing is raised, for what lies level (a pool).
import * as THREE from 'three';
import { TAU, hash, smooth, lerp, clamp } from '../core/math.js';
import { Shape } from './curioshapes.js';
import { rubberTrees } from './rubbertrees.js';

const MA = new THREE.Color(), MB = new THREE.Color(), V = new THREE.Vector3(), MA2 = new THREE.Vector3();
/** A colour between two (used up at once: the same object each time). */
const mix = (a, b, t) => MA.set(a).lerp(MB.set(b), Math.min(1, Math.max(0, t)));
const fresh = (moves) => ({ p: [], n: [], c: [], mv: moves ? [] : null, pc: [], by: [], w: [] });
const STAYS = [0, 0, 0, -1];
/** What a piece is of: the land's own ROCK, whatever that is there; EARTH, TURF and SAND in the piece's colour; ICE that light goes through, white along its cracks; `ore(k)` its own colour with the light and shade of stone, so strongly (0..1); PLAIN: as it is coloured. */
const ROCK = 1, EARTH = -1, TURF = -2, SAND = -3, PLAIN = 0, ICE = 4, ore = (k) => 2 + Math.min(k, 0.99);

/** A Shape of pieces. Its parts: `still` (dull), `gloss` (what shines: glass, metal, wet clay), `moving` (plants in the wind, bubbles) and `lit` (what glows). */
class Dig extends Shape {
  constructor(low, seed) { super(low, seed); this.parts = { still: fresh(), gloss: null, moving: null, lit: null }; this.to = this.parts.still; this.pc = STAYS; this.by = null; this.wear = PLAIN; }
  into(part, fn) { const to = this.to; this.to = this.parts[part] || (this.parts[part] = fresh(part === 'moving')); fn(); this.to = to; }
  gloss(fn) { this.into('gloss', fn); }
  /** What `fn` adds is of this. (Or `o.wear` with one solid, a number or a function of where a face lies.) */
  of(wear, fn) { const was = this.wear; this.wear = wear; fn(); this.wear = was; }
  lit(fn) { this.into('lit', fn); }
  /** What `fn` adds is moved: `kind` 3 bends in the wind from its foot `hub` up, 4 is a bubble that swells at `hub` and bursts. */
  moving(hub, kind, fn) { const was = this.mv; V.fromArray(hub).applyMatrix4(this.at[this.at.length - 1]); this.mv = { hub: [V.x, V.y, V.z], kind }; this.into('moving', fn); this.mv = was; }
  add(...a) {
    const T = this.to, n = T.p.length, { pc, by, mv } = this, hub = by || (pc[3] > -0.5 ? [pc[0], pc[2]] : mv && T.mv ? [mv.hub[0], mv.hub[2]] : null); super.add(...a);
    if (a[5] && a[5].up) for (let i = n; i < T.n.length; i += 3) V.set(T.n[i], T.n[i + 1] + a[5].up, T.n[i + 2]).normalize().toArray(T.n, i); // (lit from above, as grass is)
    for (let i = n; i < T.p.length; i += 3) { T.pc.push(pc[0], pc[1], pc[2], pc[3]); if (typeof hub === 'function') T.by.push(...hub(T.p[i], T.p[i + 2])); else if (hub) T.by.push(hub[0], hub[1]); else T.by.push(T.p[i], T.p[i + 2]); }
    const wear = a[5] && a[5].wear !== undefined ? a[5].wear : this.wear, P = T.p;
    for (let i = n; i < P.length; i += 9) { const w = typeof wear === 'function' ? wear((P[i] + P[i + 3] + P[i + 6]) / 3, (P[i + 1] + P[i + 4] + P[i + 7]) / 3, (P[i + 2] + P[i + 5] + P[i + 8]) / 3) : wear; T.w.push(w, w, w); }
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
  /** A lump with no edges, as wet clay slumps: between a ball and a box. */
  loaf(w, h, d, color, at, turn, o) {
    const g = new THREE.SphereGeometry(1, this.low ? 7 : 12, this.low ? 4 : 7), q = g.attributes.position, own = ++this.id * 0.7, out = (v, e, k) => Math.sign(v) * Math.abs(v) ** e * 0.5 * k;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 1 + 0.1 * Math.sin(x * 2.3 + own) * Math.cos(z * 2.9 + own * 1.7) + 0.05 * Math.sin(y * 4 + x * 3 + own); q.setXYZ(i, out(x, 0.8, k), out(y, 0.56, k), out(z, 0.8, k)); }
    return this.add(g, color, at, turn, [w, h, d], Object.assign({ foot: false }, o));
  }
  /** What `fn` adds is lit as one round surface, and not face by face. */
  soft(fn) {
    const { p, n } = this.to, from = p.length, sum = new Map(), key = (i) => Math.round(p[i] * 400) + ',' + Math.round(p[i + 1] * 400) + ',' + Math.round(p[i + 2] * 400); fn();
    for (let i = from; i < p.length; i += 3) { const k = key(i), v = sum.get(k); if (v) { v[0] += n[i]; v[1] += n[i + 1]; v[2] += n[i + 2]; } else sum.set(k, [n[i], n[i + 1], n[i + 2]]); }
    for (let i = from; i < p.length; i += 3) V.fromArray(sum.get(key(i))).normalize().toArray(n, i);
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
    const { p, n } = this.to, from = p.length, [X, Y, Z] = o.at || [0, 0, 0];
    this.add(g, color, o.at, o.turn, 1, { jit: o.jit === undefined ? 0.14 : o.jit, foot: false, wear: o.wear === undefined ? this.wear : o.wear });
    if (!Y) for (let i = from; i < p.length; i += 3) { const k = 1.7 * smooth(0.6, 1, Math.hypot((p[i] - X) / rx, (p[i + 2] - Z) / rz)); if (k > 0) V.set(n[i], n[i + 1] + k, n[i + 2]).normalize().toArray(n, i); } // (it is lit there as the ground it runs out into)
    return this;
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

/** A grain in its husk, `l` long and `w` wide, growing along y and full toward +z: two faces that meet in a keel. */
function kernel(l, w) {
  const f = w * 0.55, y = l * 0.4; return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, w / 2, y, f * 0.25, 0, l, f * 0.6, 0, 0, 0, 0, l, f * 0.6, -w / 2, y, f * 0.25].concat([]), 3));
}
/**
 * A stand of stalks, a clump of them to a stroke of the sickle, with the stubble it leaves. A few clumps are made (`stalk(S, H, k)`: one stalk
 * `H` high) and set out, each turned and tall or low in its own way: made one by one, a stand took a fifth of a second.
 */
function stand(S, { clumps, r, h, stubble, stalk, part = 0.42 }) {
  const n = S.low ? Math.round(clumps * part) : clumps, bits = [], gold = Math.PI * (3 - Math.sqrt(5)), forms = S.low ? 3 : 7, to = S.parts.moving = fresh(true);
  const make = (v, fn) => { const D = new Dig(S.low, 31 + v * 7); fn(D); return D.parts.still; };
  const grown = Array.from({ length: forms }, (_, v) => make(v, (D) => { const m = S.low ? 3 : 4, way = D.r(0, TAU), lean = D.r(0.04, 0.2); for (let k = 0; k < m; k++) D.within([Math.cos(k * 2.3 + v) * 0.13, 0, Math.sin(k * 2.3 + v) * 0.13], [Math.cos(way + k) * lean, 0, Math.sin(way + k) * lean], 1, () => stalk(D, D.r(0.86, 1.14), k + v)); }));
  const mown = Array.from({ length: forms }, (_, v) => make(v + 50, (D) => { for (let k = 0; k < (S.low ? 1 : 3); k++) D.post(0.021, 0.015, D.r(0.1, 0.17), 3, stubble, [D.r(-0.12, 0.12), 0, D.r(-0.12, 0.12)], [D.r(-0.2, 0.2), 0, D.r(-0.2, 0.2)], { foot: false, open: true }); }));
  // (the light falls on a stalk as on the ground it stands on, a little by its own sides too: a stand is golden from wherever you see it, as the grass is green)
  const put = (T, from, x, z, turn, wide, tall, lum, t) => {
    const c = Math.cos(turn), s = Math.sin(turn), { p, n: N, c: C } = from, up = T.mv ? 1.5 : 0;
    for (let i = 0; i < p.length; i += 3) {
      T.p.push(x + (p[i] * c + p[i + 2] * s) * wide, p[i + 1] * tall - 0.04, z + (p[i + 2] * c - p[i] * s) * wide); V.set(N[i] * c + N[i + 2] * s, N[i + 1] + up, N[i + 2] * c - N[i] * s).normalize(); T.n.push(V.x, V.y, V.z); T.c.push(C[i] * lum, C[i + 1] * lum, C[i + 2] * lum);
      T.pc.push(x, -0.05, z, t); T.by.push(x, z); T.w.push(PLAIN); if (T.mv) T.mv.push(x, 0, z, 3);
    }
  };
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.4) / n), a = i * gold + S.r(-0.2, 0.2), x = Math.cos(a) * q * r, z = Math.sin(a) * q * r, tall = h * S.r(0.82, 1.12) * (1 - 0.22 * q ** 4), turn = S.r(0, TAU), wide = S.r(0.9, 1.25), lum = S.r(0.88, 1.1), v = Math.floor(S.r(0, forms));
    put(S.parts.still, mown[v], x, z, turn, 1, 1, lum, -1);
    bits.push([z * 0.8 + x * 0.25 + S.r(-0.4, 0.4), (t) => put(to, grown[v], x, z, turn, wide, tall, lum, t)]);
  }
  S.bits(bits);
}

/** The colour at a height: `list` of [height, colour] from the top down, one going over into the next. */
const ramp = (list, y) => { let i = 0; while (i < list.length - 2 && y < list[i + 1][0]) i++; const [a, b] = [list[i], list[i + 1]]; return mix(a[1], b[1], (a[0] - y) / (a[0] - b[0])); };
/**
 * A bank of earth under turf, worn open toward the front: highest over the cut, running out into the land at both sides and behind, its turf ending in a lip that hangs over a little.
 * `X`: half its width; `high`: its height in the middle; `deep`: how far it goes back; `cut(x)`: where the cut stands (z); `rows(x, top)`: the cut itself from under the turf down, a list of [z, y];
 * `face(y, x, top)`: its colour, `wear(x, y)`: what it is of; `soft`: worn smooth. Returns `up(x, z)`, how high its turf is there, and `back(x)`, how far it goes back.
 */
function bank(S, { X, high, deep, cut, rows, face, wear = EARTH, soft }) {
  const nx = S.low ? 9 : 17, nz = S.low ? 3 : 6, own = ++S.id * 19, by = (i, j) => hash(i + own, j * 7 + 3), xOf = (i) => X * ((2 * i) / nx - 1), last = rows(0, high).length - 1;
  const top = (x) => high * Math.max(0, 1 - Math.abs(x / X) ** 2.4) * (1 + 0.06 * Math.sin(x * 1.7 + 0.6)), back = (x) => deep * Math.sqrt(Math.max(0.06, 1 - (x / X) ** 2)), up = (x, z) => top(x) * (1 - clamp((cut(x) - z) / back(x), 0, 1) ** 1.8);
  const sink = (T) => 0.35 * (1 - smooth(0, 0.35, T)); // (its ends go down into the ground)
  S.sheetOf(nx, nz + 1, (i, j) => {
    const x = xOf(i) + (i && i < nx ? (by(i, 40) - 0.5) * 0.09 * X : 0), T = top(x), over = (0.08 + 0.2 * by(i, 50)) * Math.min(1, T), t = 1 - Math.min(j, nz) / nz;
    if (j > nz) return [x, T - 0.16 - 0.16 * by(i, 60) - sink(T), cut(x) + over * 0.4];
    return [x, (j ? T * (1 - t ** 1.8) * (1 + 0.1 * (by(i, j) - 0.5)) : -0.35) - (j === nz ? 0.05 : 0) - sink(T), cut(x) + over - t * (back(x) + over) + (j && j < nz ? (by(j, i) - 0.5) * 0.2 : 0)];
  }, (x, y, z) => (z > cut(x) && y < top(x) - 0.12 ? '#69753c' : mix('#7f9f4b', '#9abb60', y * 0.25 + hash(Math.round(x * 3), Math.round(z * 3)) * 0.45)), undefined, { up: 1.3, wear: TURF, deep: true, jit: 0.1 });
  const open = () => S.sheetOf(nx, last, (i, j) => { const x = xOf(i), T = top(x), [z, y] = rows(x, T)[j]; return [x, y - sink(T), z + (by(i, j + 80) - 0.5) * 0.1]; }, (x, y) => face(y, x, top(x)), undefined, { wear, deep: true, jit: 0.08 });
  if (soft) S.soft(open); else open();
  if (!S.low) for (let k = 0; k < 34; k++) { const x = S.r(-0.84, 0.84) * X, edge = k % 2, z = cut(x) + (edge ? S.r(0.02, 0.16) : -S.r(0.1, 0.8) * back(x)), h = S.r(0.16, 0.34); S.add(new THREE.ConeGeometry(0.04, h, 3), k % 3 ? '#7a9b45' : '#94b358', [x, up(x, z) + h * 0.32, z], [edge ? S.r(0.3, 1.2) : S.r(-0.2, 0.4), S.r(-0.5, 0.5), S.r(-0.3, 0.3)], 1, { foot: false, wear: PLAIN }); } // (grass, some of it hanging over the edge)
  return { up, back };
}

export const DIGS = {
  /** Old beds of ore worn out of a rusty hummock, rust, ochre and grey metal by turns, all tipped one way. */
  iron(S) {
    S.heap(2.95, 2.55, 0.72, (x, y, z) => mix('#7c4634', '#ad6845', y * 1.1 + hash(Math.round(x * 2.5), Math.round(z * 2.5)) * 0.35), { rings: 4, sides: 15, rough: 0.22, wear: EARTH }); S.wear = ore(0.9);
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

  /** A bank worn open: a black seam between brown earth and grey shale, broken into blocks. On its back the seam breaks through the turf. */
  coal(S) {
    const cut = (x) => 0.72 - 0.15 * x * x, along = (x) => Math.atan(0.3 * x), SHALE = ['#85817a', '#96907f', '#7a766f'], seam = (T) => { const lo = Math.min(0.34, T * 0.45); return [lo, Math.max(lo, Math.min(1.32, T - 0.3))]; };
    const { up, back } = bank(S, { X: 3.15, high: 1.95, deep: 2.5, cut, wear: (x, y) => (y < 0.3 ? ROCK : EARTH),
      rows: (x, T) => { const [lo, hi] = seam(T), k = Math.min(1, T), z = cut(x); return [[z - 0.08, Math.max(hi, T - 0.1)], [z - 0.02, hi + 0.01], [z - 0.5 * k, hi - 0.01], [z - 0.5 * k, lo], [z + 0.12 * k, lo - 0.04], [z + 0.4 * k, -0.9]]; },
      face: (y, x, T) => { const [lo, hi] = seam(T); return y > hi ? mix('#5d4330', '#8a6846', (y - hi) * 1.5 + hash(Math.round(x * 2.4), Math.round(y * 5)) * 0.3) : y > lo - 0.02 ? '#3b3029' : '#85817a'; } });
    S.wear = ROCK; for (let k = 0, n = S.low ? 4 : 7; k < n; k++) { const x = -2.35 + ((k + 0.5) / n) * 4.7 + S.r(-0.1, 0.1), end = 1 - 0.35 * (x / 2.35) ** 2; S.hewn((4.7 / n) * S.r(1.05, 1.4), 0.75 * end, S.r(0.75, 1.15), SHALE[k % 3], [x, 0.3 * end - 0.375 * end + S.r(-0.05, 0.05), cut(x) + S.r(-0.02, 0.14)], [S.r(-0.05, 0.05), along(x) + S.r(-0.22, 0.22), S.r(-0.05, 0.05)], 0.1, { foot: false }); } // (the shale it lies on stands out as a ledge)
    if (!S.low) {
      for (const [x, y, w] of [[-1.15, 0.16, 0.3], [0.35, 0.2, 0.22], [1.25, 0.14, 0.26]]) S.stone(w * 1.3, w * 0.8, w, '#8f887a', [x, up(x, cut(x)) - 0.28 - y, cut(x) - 0.02], [0.2, x, 0], 0);
      S.wear = PLAIN; for (let k = 0; k < 8; k++) { const x = -1.9 + k * 0.54 + S.r(-0.2, 0.2), y = up(x, cut(x)) - 0.12, z = cut(x); S.stick([x, y, z], [x + S.r(-0.14, 0.14), y - S.r(0.22, 0.44), z + S.r(0.04, 0.12)], 0.02, 0.007, 3, k % 2 ? '#5a4330' : '#8d6d4b', { foot: false }); } // (roots)
    }
    S.wear = ore(0.75); const bits = [], BLACK = ['#26242a', '#1d1b21', '#35323c', '#222026'], cols = S.low ? 4 : 7, w = 4.4 / cols;
    const block = (x, y, z, w, h, d, when, rx = S.r(-0.06, 0.06)) => { const c = BLACK[Math.floor(S.r(0, 4))], turn = [rx, along(x) + S.r(-0.13, 0.13), S.r(-0.06, 0.06)]; bits.push([when, (t) => S.piece(t, [x, y - h * 0.4, z - d * 0.4], () => S.gloss(() => S.hewn(w, h, d, c, [x, y, z], turn, 0.11, { foot: false, jit: 0.4 })))]); };
    for (let row = 0; row < 2; row++) for (let k = 0; k < cols; k++) { const x = -2.2 + (k + 0.5) * w + (row ? 0.1 : 0), foot = 0.33 + row * 0.49, h = Math.min(0.53, up(x, cut(x)) - 0.24 - foot); if (h > 0.2) block(x, foot + h / 2, cut(x) - 0.22 + S.r(-0.09, 0.14), w * S.r(1, 1.12), h, 0.74, row + S.r(0, 0.9)); }
    for (let k = 0, n = S.low ? 3 : 6; k < n; k++) { const x = -1.75 + ((k + 0.5) / n) * 3.5 + S.r(-0.12, 0.12), z = cut(x) - back(x) * S.r(0.6, 0.72); block(x, up(x, z) - 0.02, z, S.r(0.5, 0.8), S.r(0.32, 0.46), 0.5, S.r(-0.2, 1.8), -0.35); } // (its back)
    for (let k = 0; k < (S.low ? 3 : 9); k++) { const x = S.r(-1.9, 1.9), z = cut(x) + S.r(0.62, 1.4), w = S.r(0.16, 0.36); bits.push([S.r(-0.5, 1), (t) => S.piece(t, [x, 0, z], () => S.gloss(() => S.stone(w * 1.2, w * 0.85, w, BLACK[k % 4], [x, w * 0.3, z], [S.r(0, 1), S.r(0, 6), 0], 0)))]); }
    S.bits(bits);
  },

  /** A still black pool with a rim of tarry stones; bubbles come up in it. */
  oil(S) {
    const down = (x, z) => { const k = smooth(0.7, 1, Math.hypot(x / 3.1, z / 2.8)); return [x * k, z * k]; }; // (level within its rim; outside it goes down to the land)
    S.wear = ore(0.8); S.by = down; S.heap(3.1, 2.8, 0.42, (x, y, z) => { const q = Math.hypot(x / 2.2, z / 1.95); return mix('#241d18', '#6d5c45', smooth(1.02, 1.42, q) + hash(Math.round(x * 3), Math.round(z * 3)) * 0.12); }, { rings: 6, sides: 18, rough: 0.09, skirt: 1.1, wear: EARTH, form: (q) => (q < 0.68 ? -0.9 + 1.25 * smooth(0.3, 0.68, q) + 0.65 * smooth(0.56, 0.7, q) : 1 - smooth(0.7, 1, q) * 0.98) });
    // (the pool falls as it is taken, and draws in from its rim)
    S.by = [0, 0]; S.sinks(() => S.gloss(() => {
      const n = S.low ? 11 : 20, P = Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU, w = 1 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5); return [Math.cos(a) * 2.2 * w, 0.2, Math.sin(a) * 1.97 * w]; }), out = [], half = P.map(([x, y, z]) => [x * 0.55 + 0.1, y, z * 0.55]);
      for (let k = 0; k < n; k++) { const m = (k + 1) % n; out.push(...half[k], ...P[m], ...P[k], ...half[k], ...half[m], ...P[m], 0, 0.2, 0, ...half[m], ...half[k]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); S.add(g, (x, y, z) => { const q = hash(Math.round(x * 2.2 + 9), Math.round(z * 2.2 + 9)); return q > 0.86 ? '#2e2440' : q > 0.74 ? '#1c2f33' : q > 0.66 ? '#33261a' : '#0f0d10'; }, undefined, undefined, 1, { foot: false, jit: 0, wear: PLAIN });
    }));
    for (const [a, p, q] of round(S, S.low ? 7 : 13)) { const d = 1.02 + p * 0.12, w = 0.3 + q * 0.42; S.by = down(Math.cos(a) * 2.2 * d, Math.sin(a) * 1.98 * d); S.stone(w * 1.25, w * 0.8, w, q > 0.6 ? '#3a332c' : p > 0.5 ? '#574b3d' : '#2b2521', [Math.cos(a) * 2.2 * d, 0.36, Math.sin(a) * 1.98 * d], [p, a, q], S.low ? 0 : 1); }
    if (!S.low) for (const [a, p] of round(S, 6, 2.2, 4.1)) { const x = Math.cos(a) * 2.55, z = Math.sin(a) * 2.25; S.by = down(x, z); S.stick([x, 0.1, z], [x + (p - 0.5) * 0.3, 0.75 + p * 0.5, z - 0.12], 0.022, 0.01, 3, '#3d342a', { foot: false, wear: PLAIN }); }
    S.by = [0, 0]; for (const [x, z, r] of [[0.35, 0.25, 0.22], [-0.7, -0.2, 0.16], [0.9, -0.55, 0.13], [-0.25, 0.8, 0.14]].slice(0, S.low ? 2 : 4)) S.sinks(() => S.moving([x, 0.2, z], 4, () => S.add(new THREE.SphereGeometry(r, S.low ? 5 : 8, S.low ? 3 : 4, 0, TAU, 0, Math.PI / 2), '#231c26', [x, 0.2, z], undefined, 1, { foot: false, jit: 0.3 })));
    S.by = null;
  },

  /** Green knobs crowded over grey boulders, with bright metal between them. */
  copper(S) {
    const rocks = [[-0.45, 0.42, -0.35, 2.7, 1.75, 2.1, '#8d8172'], [1.3, 0.28, 0.15, 1.7, 1.3, 1.6, '#9b8d7b'], [-1.65, 0.18, 0.5, 1.3, 1.0, 1.2, '#81766a']];
    S.wear = ROCK; for (const [x, y, z, w, h, d, c] of rocks) S.stone(w, h + 0.8, d, c, [x, y - 0.3, z], [0.1, x * 2, 0.05]);
    S.heap(2.7, 2.2, 0.3, (x, y) => mix('#7d7264', '#6f8a72', y * 2), { rings: 2, sides: 13, rough: 0.2 });
    S.wear = ore(0.6); const bits = [], GREEN = ['#2f9a76', '#43b38b', '#23825f', '#66c7a0', '#3a87b0'], n = S.low ? 14 : 50, patches = Array.from({ length: S.low ? 6 : 9 }, (_, k) => [k % 5 < 3 ? 0 : k % 5 < 4 ? 1 : 2, S.r() < 0.78 ? S.r(-0.2, Math.PI + 0.2) : S.r(0, TAU), S.r(0.15, 1.05), S.r()]);
    for (let i = 0; i < n; i++) {
      const [of, pa, pu, blue] = patches[i % patches.length], [x, y, z, w, h, d] = rocks[of], off = S.r(-1, 1), a = pa + off * 0.5, up = clamp(pu + S.r(-0.42, 0.42), 0.04, 1.3), cx = Math.cos(a) * Math.cos(up), cz = Math.sin(a) * Math.cos(up), cy = Math.sin(up), r = S.r(0.17, 0.37) * (1 - 0.3 * Math.abs(off)) * (S.low ? 1.5 : 1), // (on: on Low a stone's faces are flat, and lie further in)
        on = S.low ? 0.4 : 0.455, at = [x + cx * w * on, y - 0.3 + cy * (h + 0.8) * on, z + cz * d * on], c = GREEN[blue > 0.8 ? 4 : Math.floor(S.r() * 4)]; if (at[1] < 0.02) at[1] = 0.05 + S.r(0, 0.2);
      bits.push([cy * 2 + S.r(0, 1.4), (t) => S.piece(t, at, () => S.ball(r, S.low ? 0 : 1, (px, py) => mix(c, blue > 0.8 ? '#8fc4e4' : '#a5e3c4', smooth(0.1, 1, py / r) * 0.4), at, [1, S.low ? 0.72 : 0.6, 1], [Math.atan2(cz, cy), 0, -Math.asin(cx)], { foot: false, jit: 0.16 }))]);
      if (i % 4 === 0) bits.push([S.r(0, 2.4), (t) => S.piece(t, at, () => S.gloss(() => { for (let k = 0; k < (S.low ? 1 : 3); k++) S.stone(0.26, 0.16, 0.2, k % 2 ? '#e08a4c' : '#c8693a', [at[0] + S.r(-0.3, 0.3), at[1] + S.r(-0.1, 0.22), at[2] + S.r(0, 0.3)], [S.r(0, 3), S.r(0, 3), 0], 0); }))]);
    }
    S.bits(bits);
  },

  /** Tall steel-blue slabs leaning together, banded with white quartz. */
  titanium(S) {
    const bits = [], BLUE = ['#7488a9', '#8b9dbb', '#62749a', '#a3b3ca'];
    S.wear = ROCK; S.heap(2.5, 2.1, 0.34, (x, y) => mix('#7f8086', '#a6a5a2', y * 2), { rings: 2, sides: 12, rough: 0.24 });
    for (const [a, p, q] of round(S, S.low ? 6 : 13)) { const w = 0.35 + q * 0.6, d = 1.55 + p * 0.75; S.of(p > 0.6 ? ore(0.5) : ROCK, () => S.stone(w * 1.2, w * 0.9, w, p > 0.6 ? '#efeae0' : q > 0.5 ? '#8c8d92' : '#a09f9c', [Math.cos(a) * d, 0.12, Math.sin(a) * d * 0.85], [p, a, q], S.low ? 0 : 1)); }
    S.wear = ore(0.6);
    for (const [x, z, h, w, d, yaw] of [[0.05, -0.35, 3.3, 1.0, 0.5, 0.1], [-0.8, 0.05, 2.65, 0.85, 0.42, -0.25], [0.95, -0.05, 2.5, 0.9, 0.4, 0.35], [-1.5, -0.45, 1.75, 0.7, 0.4, -0.1], [1.65, -0.55, 1.7, 0.7, 0.36, 0.5], [0.4, 0.7, 1.55, 0.7, 0.36, -0.1], [-0.5, 0.9, 1.1, 0.6, 0.34, 0.3], [1.35, 0.75, 0.95, 0.5, 0.3, 0.1]]) {
      const parts = S.low ? Math.min(2, Math.ceil(h / 1.3)) : Math.ceil(h / 0.95), one = h / parts, tip = 0.24 + S.r(-0.06, 0.08), c0 = Math.floor(S.r(0, 4));
      for (let i = 0; i < parts; i++) {
        const top = i === parts - 1, k = 1 - i * 0.09, c = BLUE[(c0 + i) % 4], y = -0.2 + i * one;
        bits.push([y + one + S.r(0, 0.5), (t) => S.whole(x, z, () => S.within([x, 0, z], [0.07, yaw, -tip], 1, () => S.piece(t, [0, y, 0], () => S.gloss(() => {
          if (top) { const g = new THREE.CylinderGeometry(0.2, 0.7, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0), q = g.attributes.position; for (let j = 0; j < q.count; j++) if (q.getY(j) > 0.5) { q.setX(j, q.getX(j) - 0.24); q.setY(j, q.getY(j) + q.getX(j) * 0.55); } S.add(g, c, [0, y, 0], [0, S.r(-0.05, 0.05), 0], [w * k, one * 1.05, d * k], { foot: false, jit: 0.3 }); }
          else S.hewn(w * k, one * 1.03, d * k, c, [0, y + one / 2, 0], [0, S.r(-0.06, 0.06), 0], 0.05, { foot: false, jit: 0.3 });
        }))))]);
        if (i) bits.push([y + one + 0.02, (t) => S.whole(x, z, () => S.within([x, 0, z], [0.07, yaw, -tip], 1, () => S.piece(t, [0, y, 0], () => S.hewn(w * k * 1.1, 0.09, d * k * 1.16, '#f4f0e6', [0, y + 0.02, 0], [0, 0, S.r(-0.1, 0.1)], 0.05, { foot: false, jit: 0.05 }))))]);
      }
    }
    S.bits(bits);
  },

  /** A small steaming vent, its lip crusted yellow. */
  sulphur(S) {
    S.heap(2.75, 2.45, 1.0, (x, y, z) => { const q = Math.hypot(x / 2.75, z / 2.45); return q < 0.2 ? '#2c241d' : y > 0.42 ? mix('#f6d322', '#fff39a', hash(Math.round(x * 4), Math.round(z * 4))) : mix('#7a6d5f', '#e0c65a', y * 2.1); }, { rings: 6, sides: 17, rough: 0.13, skirt: 1, wear: (x, y) => (y > 0.4 ? ore(0.7) : EARTH), form: (q) => (q < 0.36 ? 0.12 + 0.88 * smooth(0.08, 0.36, q) : (1 - smooth(0.36, 1.04, q)) ** 1.3) });
    S.wear = ore(0.5); const bits = [], n = S.low ? 9 : 25, YELLOW = ['#ffe41f', '#fff16a', '#f8d00c', '#fff9b0'];
    for (const [i, [a, p, q]] of round(S, n).entries()) {
      const d = i % 3 ? 0.4 + p * 0.16 : 0.62 + p * 0.3, x = Math.cos(a) * 2.75 * d, z = Math.sin(a) * 2.45 * d, y = (1 - smooth(0.36, 1.04, d)) ** 1.3 - 0.06, big = 0.62 + q * 0.6;
      bits.push([y + S.r(0, 0.8), (t) => S.piece(t, [x, y - 0.1, z], () => { S.stone(0.42 * big, 0.22 * big, 0.36 * big, YELLOW[(i + 2) % 4], [x, y + 0.03, z], [0, a, 0], 0); S.gloss(() => { for (let k = 0; k < (S.low ? 2 : 5); k++) S.prism(0.075 * big, S.r(0.24, 0.52) * big, 4, YELLOW[(k + i) % 4], [x + S.r(-0.13, 0.13), y, z + S.r(-0.13, 0.13)], [S.r(-0.6, 0.6), S.r(0, 3), S.r(-0.6, 0.6)]); }); })]);
    }
    S.bits(bits); S.wear = ROCK;
    for (const [a, p, q] of round(S, S.low ? 3 : 7)) { const w = 0.3 + q * 0.4; S.stone(w * 1.2, w * 0.8, w, p > 0.5 ? '#6b5d52' : '#8c7d6a', [Math.cos(a) * 2.35, 0.08, Math.sin(a) * 2.1], [p, a, q], 0); }
  },

  /** A fan of black glass blades out of dark lava. */
  obsidian(S) {
    S.wear = ore(0.95); S.heap(2.35, 2.0, 0.4, (x, y) => mix('#3b3436', '#5a4c4c', y * 2), { rings: 3, sides: 13, rough: 0.3 });
    for (const [a, p, q] of round(S, S.low ? 5 : 9)) { const w = 0.45 + q * 0.5; S.stone(w * 1.3, w * 0.85, w, p > 0.5 ? '#4a4042' : '#332d30', [Math.cos(a) * (1.4 + p * 0.6), 0.14, Math.sin(a) * (1.2 + p * 0.5)], [p, a, q], S.low ? 0 : 1); }
    S.wear = PLAIN; const bits = [], n = S.low ? 9 : 19, GLASS = ['#1b1623', '#2a2238', '#14111a', '#3a2f4e'];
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
    S.of(SAND, () => S.sinks(() => S.sheetOf(nx, wind + lee, (i, j) => { const x = -X + (2 * X * i) / nx, z = row(x, j); return [x, H(x, z), z]; }, (x, y, z) => { const u = x / X, s = crest(x) - z; const k = smooth(0.0, 0.42, y); return s < 0.004 ? mix('#d2b98c', '#e0d2b2', k) : mix('#d9bd88', '#efe6cf', k * 0.8 + (Math.round((s / (1.07 * (2.7 - 0.9 * u * u))) * wind) % 2 ? 0.2 : 0)); },
      // (sand lies smooth: no facets but the crest between its two sides)
      (x, z, mx, mz) => { const windy = mz < crest(mx), e = 0.04; return [(H(x - e, z, windy) - H(x + e, z, windy)) / (2 * e), 1.35, (H(x, z - e, windy) - H(x, z + e, windy)) / (2 * e)]; })));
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

  /** A bank the water has worn open: clay in level bands, red over grey-blue, slumped in soft lumps down to the water, wet at its foot. */
  clay(S) {
    const cut = (x) => 0.05 - 0.12 * x * x, BANDS = [[0.95, '#553828'], [0.8, '#85492f'], [0.66, '#b1623e'], [0.54, '#bd6f47'], [0.47, '#dcab7b'], [0.4, '#d39a69'], [0.33, '#a9573a'], [0.16, '#98503a'], [0.06, '#8b7169'], [-0.03, '#7c858c'], [-0.2, '#949da1'], [-0.32, '#79838a'], [-0.7, '#6a737a']];
    const band = (y, x) => ramp(BANDS, y + 0.045 * Math.sin(x * 1.4 + 0.8) + 0.02 * Math.sin(x * 4.1));
    // (under the lumps the cut goes down in one slick slope)
    bank(S, { X: 3.05, high: 1.12, deep: 2.0, cut, soft: true, face: (y, x) => band(y, x),
      rows: (x, T) => { const k = Math.min(1, T / 0.8), z = cut(x); return [[z - 0.1, T - 0.07], [z - 0.06, Math.max(0.6, T * 0.74) * k], [z + 0.1 * k, 0.4 * k], [z + 0.72 * k, 0.0], [z + 1.42 * k, -0.34], [z + 2.0 * k, -0.85]]; } });
    const bits = [], lump = (wet, x, y, z, w, h, d, turn, when) => bits.push([when, (t) => S.piece(t, [x, y - h * 0.4, z - d * 0.35], () => S.into(wet ? 'gloss' : 'still', () => S.soft(() => S.loaf(w, h, d, (a, b) => band(y + b * h, x + a * w), [x, y, z], turn, { jit: 0.04, wear: wet ? PLAIN : EARTH }))))]);
    for (const [row, [n, few, wide, y, off, h, d]] of [[4, 3, 4.0, 0.4, 0.02, 0.6, 0.86], [7, 4, 4.9, 0.02, 0.78, 0.54, 1.2], [5, 3, 4.4, -0.27, 1.52, 0.46, 1.4]].entries()) {
      const m = S.low ? few : n, one = wide / m; for (let k = 0; k < m; k++) { const u = (k + 0.5) / m - 0.5 + S.r(-0.3, 0.3) / m, x = u * wide, s = (1 - 0.8 * u * u) * S.r(0.72, 1.22); lump(row === 2, x, y * (1 - u * u) + S.r(-0.12, 0.09), cut(x) + (off + S.r(-0.24, 0.24)) * (1 - 0.5 * u * u), one * S.r(1.25, 1.95) * s, h * s, d * s, [0.12 + S.r(0, 0.22), -x * 0.14 + S.r(-0.45, 0.45), S.r(-0.14, 0.14)], (2 - row) * 0.6 + S.r(0, 1.1)); }
    }
    for (let k = 0; k < (S.low ? 2 : 7); k++) { const x = S.r(-1.8, 1.8), w = S.r(0.2, 0.42); lump(k % 3 > 0, x, 0.02 - w * 0.1, cut(x) + S.r(1.9, 2.5), w * 1.2, w * 0.7, w, [0, S.r(0, 3), 0], S.r(0, 1.4)); } // (what has rolled down)
    S.bits(bits);
  },

  /** A gullied hummock of red earth in level bands, worn by the rain; hard lumps of it have rolled to its foot. */
  bauxite(S) {
    const n = S.low ? 17 : 38, m = S.low ? 4 : 8, own = ++S.id * 23, BANDS = [[1.75, '#8a3420'], [1.35, '#b2452a'], [1.16, '#e3a57c'], [1.06, '#d98f62'], [0.96, '#b8482b'], [0.66, '#9c3a24'], [0.52, '#dd9a55'], [0.42, '#c9703c'], [0.32, '#a83f26'], [-0.3, '#93402a']];
    const high = (t) => 1.66 * (1 - t ** 2.1), gully = (a, t) => (0.5 + 0.5 * Math.sin(8 * a + 1.7 * Math.sin(2 * a + 0.7) + 1.2 * Math.sin(3 * a + 2.1) + 0.7 * t * Math.sin(5 * a))) ** 1.3 * smooth(0.08, 0.7, t); // (no two gullies as wide or as deep as each other)
    const on = (a, t) => { const G = gully(a, t), r = t * (1 - 0.27 * G) * (1 + 0.1 * Math.sin(a * 2 + 1)); return [Math.cos(a) * 3.15 * r + 0.18 * (1 - t), high(t) * (1 - 0.13 * G + 0.07 * Math.sin(a * 3 + 0.4) * t), Math.sin(a) * 2.8 * r]; };
    S.wear = EARTH; S.sinks(() => S.sheetOf(n, m, (i, j) => { const k = i % n, [x, y, z] = on(-((k + (hash(k + own, 2) - 0.5) * 0.6) / n) * TAU, j / m), w = 1 + 0.05 * (hash(k + own, j * 5) - 0.5); return [x * w, j === m ? -0.4 : y + (j > 1 ? (hash(k + own, j * 9) - 0.5) * 0.08 : 0), z * w]; }, (x, y) => ramp(BANDS, y + 0.06 * Math.sin(x * 1.7)), undefined, { deep: true, jit: 0.14 }));
    S.heap(3.3, 2.95, 0.13, '#a84a2e', { rings: 2, sides: 17, rough: 0.28 });
    const bits = [], RED = ['#b9492b', '#9a3a24', '#c8633a', '#8c3a28'];
    for (const [a, p, q] of round(S, S.low ? 5 : 12)) { const w = 0.26 + q * 0.5, d = 0.86 + p * 0.22, x = Math.cos(a) * 3.05 * d, z = Math.sin(a) * 2.7 * d; bits.push([S.r(0, 1.6), (t) => S.piece(t, [x, 0, z], () => S.stone(w * 1.25, w * 0.85, w, RED[Math.floor(p * 4) % 4], [x, 0.06 + w * 0.12, z], [p, a, q], S.low ? 0 : 1))]); }
    S.wear = ore(0.9); const PALE = ['#e0b48c', '#c98d62', '#ecd0ae', '#b96f4a'], beds = round(S, 3, 0.2, 4.2); // (round pale pebbles, washed out of it, in three beds in the gullies)
    for (let k = 0, all = S.low ? 6 : 27; k < all; k++) { const [a0, p] = beds[k % 3], a = a0 + S.r(-0.2, 0.2), r = S.r(0.06, 0.13) * (S.low ? 1.6 : 1), [x, y, z] = on(a, Math.min(0.97, 0.62 + 0.24 * p + S.r(-0.1, 0.16))); bits.push([y + S.r(0, 0.7), (t) => S.rides(t, [x, y, z], () => S.ball(r, S.low ? 0 : 1, PALE[k % 4], [x, y, z], [1.1, 0.8, 1], [S.r(-0.4, 0.4), S.r(0, 3), 0], { foot: false }))]); }
    S.bits(bits);
  },

  /** Three tall trees (world/rubbertrees.js), their pale trunks cut in spirals, a cup of white sap on each. */
  rubber(S) {
    const bits = []; S.trees = rubberTrees(S.low);
    S.trees.trunks.forEach(({ x, z, at, rad }, i) => S.whole(x, z, () => {
      const sap = (when, fn) => bits.push([when, (t) => S.whole(x, z, () => fn(t))]);
      // the cuts wind down half of the trunk to a spout, and a cup hangs under it
      const face = Math.atan2(z, x) + 0.35, cup = 0.85, on = (a, y, more) => { const c = at(y), q = rad(y) + more; return [c[0] - x + Math.cos(a) * q, y, c[2] - z + Math.sin(a) * q]; }, put = (fn) => S.within([x, 0, z], undefined, 1, fn);
      put(() => {
        for (let m = 0; m < (S.low ? 2 : 4); m++) { const y0 = cup + 0.45 + m * 0.34, N = S.low ? 4 : 8, line = Array.from({ length: N + 1 }, (_, k) => on(face + (k / N) * 2.5, y0 + (k / N) * 0.42, 0.002)); for (let k = 0; k < N; k++) S.stick(line[k], line[k + 1], 0.026, 0.026, 3, '#6b4a36', { foot: false }); sap(m, (t) => put(() => S.piece(t, line[0], () => S.gloss(() => { for (let k = 0; k < N; k++) S.stick(line[k].map((v, j) => (j === 1 ? v - 0.023 : v)), line[k + 1].map((v, j) => (j === 1 ? v - 0.023 : v)), 0.021, 0.021, 3, '#fffaf0', { foot: false, jit: 0 }); })))); }
        const top = on(face, cup + 1.85, 0.006), low = on(face, cup + 0.28, 0.01), c = on(face, cup, 0.15);
        sap(-1, (t) => put(() => S.piece(t, low, () => S.gloss(() => S.stick(low, top, 0.018, 0.012, 3, '#fffaf0', { foot: false, jit: 0 })))));
        S.stick(on(face, cup + 0.24, -0.02), on(face, cup + 0.17, 0.14), 0.03, 0.02, 4, '#8b8f92', { foot: false });
        S.turned([[0.06, 0], [0.15, 0.08], [0.17, 0.17], [0.145, 0.17], [0.12, 0.1]], S.low ? 6 : 10, '#7a5138', c, undefined, 1, { foot: false }); const m0 = at(cup + 0.12); S.add(new THREE.TorusGeometry(rad(cup) + 0.012, 0.012, 3, S.low ? 7 : 12).rotateX(Math.PI / 2), '#5f6266', [m0[0] - x, m0[1], m0[2] - z], undefined, 1, { foot: false });
        sap(-2 - i * 0.1, (t) => put(() => S.piece(t, [c[0], c[1] + 0.05, c[2]], () => S.gloss(() => S.add(new THREE.CircleGeometry(0.145, S.low ? 6 : 10).rotateX(-Math.PI / 2), '#fffdf6', [c[0], c[1] + 0.145, c[2]], undefined, 1, { foot: false, jit: 0 })))));
      });
    }));
    S.bits(bits);
  },

  /** A golden stand, its ears nodding; mown from the front, it leaves stubble. */
  grain(S) {
    stand(S, { clumps: 124, r: 3.45, h: 1.1, stubble: '#c9a55a', part: 0.58, stalk: (D, H, k) => {
      const straw = (x, y) => mix('#a5964a', '#dbb458', y * 1.1), a = k * 2.4, c = Math.cos(a), s = Math.sin(a), neck = H * 0.8, green = k % 5 === 3, husk = green ? '#a08a35' : '#b57a26', ripe = green ? '#e2d27c' : '#f7d883';
      if (D.low) D.ribbon([[0, 0, 0], [0, neck + 0.02, 0]], 0.036, a, straw, 0.022); else D.post(0.012, 0.008, neck + 0.01, 3, straw, undefined, undefined, { foot: false, open: true });
      // (long leaves that bend over)
      for (const [y, w, l] of D.low ? (k % 2 ? [[0.16, a, 1]] : []) : [[0.14, a, 1], [0.4, a + 2.6, 0.8]]) { const cx = Math.cos(w), cz = Math.sin(w); D.ribbon([[0, H * y, 0], [cx * 0.09 * l, H * y + 0.25 * l, cz * 0.09 * l], [cx * 0.29 * l, H * y + 0.17 * l, cz * 0.29 * l]], D.low ? 0.055 : 0.038, w + 1.57, (x, h) => mix('#a3a34c', '#dcc566', h * 1.2)); }
      // the neck and the ear lie on one arc that bends over: a frame at each step along it, its y the way the ear grows
      const bow = D.r(0.95, 1.75), long = D.r(0.3, 0.37), from = D.r(0.1, 0.3); let y = neck, z = 0;
      const step = (d, t, fn) => { const q = from + bow * t; D.within([s * z, y, c * z], [q, a, 0], 1, fn); y += Math.cos(q) * d; z += Math.sin(q) * d; };
      step(0.09, 0.1, () => D.ribbon([[0, 0, 0], [0, 0.1, 0]], D.low ? 0.026 : 0.017, 0, '#d2ab50', D.low ? 0.026 : 0.017));
      if (D.low) { // (two lengths of one body: seen edge on, flat grains were wisps)
        const L = long * 0.52, skin = (at) => (x, h) => mix(husk, ripe, at + h * 2.4); step(L, 0.45, () => D.turned([[0.014, 0], [0.044, L * 0.62], [0.043, L]], 3, skin(0.1), undefined, [0, k, 0], 1, { foot: false, jit: 0.3 }));
        step(0, 1, () => D.turned([[0.043, -0.012], [0.036, L * 0.62], [0, L * 1.2]], 3, skin(0.4), undefined, [0, k, 0], 1, { foot: false, jit: 0.3 })); return;
      }
      const rows = 5, d = long / (rows + 0.6), grain = (at, turn, l, w) => D.add(kernel(l, w), (x, h) => mix(husk, ripe, h / l * 1.15), at, turn, 1, { foot: false, jit: 0.16 });
      for (let i = 0; i < rows; i++) step(d, 0.25 + 0.75 * i / rows, () => {
        const w = 1 - 0.3 * Math.abs(i / (rows - 1) * 2 - 0.75); // (fullest a little below its middle)
        for (const e of [-1, 1]) { grain([e * 0.012, 0, 0], [0, e * 1.57, 0], d * 1.7, 0.052 * w, e); grain([0, d * 0.5, e * 0.012], [e > 0 ? 0.12 : -0.12, e > 0 ? 0 : Math.PI, 0], d * 1.6, 0.05 * w); }
      });
      step(0, 1, () => { grain([0, -d * 0.1, 0], [0, 0.6, 0], d * 1.6, 0.036); for (let i = 0; i < 4; i++) { const b = (i - 1.5) * 0.2; D.ribbon([[b * 0.06, -d * (0.6 + i % 2), 0], [b * 0.34, d * 2.2, (i % 2 - 0.5) * 0.07]], 0.009, i * 0.8, '#f3dc97'); } });
    } });
  },

  /** A slender blue-green stand with flowers like bits of sky. */
  flax(S) {
    stand(S, { clumps: 116, r: 3.05, h: 0.8, stubble: '#9aa86a', part: 0.55, stalk: (D, H, k) => {
      const green = (x, y) => mix('#527f4a', '#93b976', y * 1.3), a = k * 2.4;
      if (D.low) D.ribbon([[0, 0, 0], [0, H, 0]], 0.038, a, green, 0.02); else D.post(0.011, 0.007, H, 3, green, undefined, undefined, { foot: false, open: true });
      for (let i = 0; i < (D.low ? 2 : 6); i++) { const y = H * (D.low ? 0.16 + i * 0.3 : 0.12 + i * 0.135), w = a + i * 2.4, l = (D.low ? 0.24 : 0.19) - i * 0.017; D.ribbon([[0, y, 0], [Math.cos(w) * l * 0.8, y + l * 0.9, Math.sin(w) * l * 0.8]], D.low ? 0.062 : 0.034, w + 1.57, i % 2 ? '#7da763' : '#659455'); } // (small narrow leaves up the stem)
      if (k % 4 < 3) D.within([0, H, 0], [D.r(0.1, 0.65), a, 0], 1, () => { D.add(petals(D.low ? 0.125 : 0.1, 0.045, D.low), (x, y, z) => mix(k % 3 ? '#3f86e6' : '#66a9f8', '#b4dafe', Math.hypot(x, z) * 9), undefined, [0, k, 0], 1, { foot: false, jit: 0.1 }); if (!D.low) D.add(new THREE.ConeGeometry(0.02, 0.035, 3, 1, true).translate(0, 0.017, 0), '#fff3b0', undefined, undefined, 1, { foot: false }); });
      else D.ball(0.03, 0, '#a9b870', [0, H + 0.02, 0], [1, 1.4, 1], undefined, { foot: false });
      if (!D.low && k % 2) { const w = a + 1, x = Math.cos(w) * 0.13, z = Math.sin(w) * 0.13; D.stick([0, H * 0.62, 0], [x, H * 0.86, z], 0.007, 0.005, 3, '#86ad68', { foot: false, open: true }); D.ball(0.022, 0, k % 4 === 1 ? '#6f9fe2' : '#9db56a', [x, H * 0.86 + 0.018, z], [1, 1.5, 1], undefined, { foot: false }); } // (a bud, or the boll it leaves)
    } });
  },

  /** Clear blue blocks heaved up out of the white. */
  ice(S) {
    S.heap(2.8, 2.4, 0.34, (x, y) => mix('#cfe6f2', '#f6fbff', y * 2.8), { rings: 4, sides: 20, rough: 0.09, form: (q) => 1 - smooth(0.25, 1, q) });
    S.wear = ICE; const bits = [];
    for (const [x, y, z, w, h, d, ry, tip] of [[-0.35, 0.55, -0.45, 1.55, 1.5, 1.3, 0.3, 0.1], [1.05, 0.42, -0.2, 1.15, 1.15, 1.1, -0.35, -0.16], [-1.5, 0.35, 0.25, 1.05, 0.95, 1.0, 0.7, 0.2], [0.25, 0.32, 0.95, 1.1, 0.85, 0.9, 0.12, -0.1], [-0.15, 1.5, -0.5, 1.0, 0.85, 0.9, -0.3, 0.12], [1.85, 0.22, 0.75, 0.7, 0.65, 0.7, 0.5, 0.25], [-0.85, 0.24, 1.35, 0.65, 0.6, 0.6, -0.5, 0.1], [0.95, 1.18, -0.25, 0.72, 0.55, 0.7, 0.9, -0.1]].slice(0, S.low ? 6 : 8)) {
      const parts = !S.low && w > 1 ? 4 : 1; // (a big block goes in quarters)
      for (let k = 0; k < parts; k++) { const px = parts > 1 ? (k % 2 ? 0.25 : -0.25) * w : 0, py = parts > 1 ? (k > 1 ? 0.25 : -0.25) * h : 0, pw = parts > 1 ? 0.5 : 1; bits.push([y + py + S.r(0, 0.6), (t) => S.whole(x * 0.8, z * 0.8, () => S.within([x, y - 0.17, z], [tip * 0.6, ry, tip], 1, () => S.piece(t, [px, py - h * pw * 0.45, 0], () => S.gloss(() => S.hewn(w * pw * 0.985, h * pw * 0.985, d, (a, b) => mix('#6cc0e6', '#e6f8ff', smooth(-0.55, 0.6, b) * (0.55 + 0.45 * (y + py))), [px, py, 0], [0, S.r(-0.04, 0.04), 0], 0.06, { foot: false, jit: 0.3 })))))]); }
      if (!S.low && y < 1.1) bits.push([y + h * 0.5 + 0.7, (t) => S.whole(x * 0.8, z * 0.8, () => S.within([x, y - 0.17, z], [tip * 0.6, ry, tip], 1, () => S.piece(t, [0, h * 0.4, 0], () => S.slab(w * 1.0, 0.13, d * 0.98, 7, '#fbfdff', [0, h * 0.47, 0], undefined, { foot: false }))))]);
    }
    for (const [a, p, q] of round(S, S.low ? 3 : 10)) { const h = 0.24 + q * 0.42, x = Math.cos(a) * (1.9 + p * 0.6), z = Math.sin(a) * (1.7 + p * 0.5); bits.push([S.r(0, 1), (t) => S.piece(t, [x, 0, z], () => S.gloss(() => S.prism(0.13 + 0.08 * p, h, 4, q > 0.5 ? '#a5dcf5' : '#d8f2ff', [x, 0, z], [Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5])))]); }
    S.bits(bits);
  },

  /**
   * A cave you can step into: a hollow under an arch of rock, dark, its walls lit by the crystals that grow in it. Some break out of the rock at its mouth, on top and behind, so that it is known from every side.
   * (It was a mossy boulder with a slit: a player went up to it from behind and did not know what it was.)
   */
  crystal(S) {
    S.wear = ROCK; const VIOLET = ['#b59cf6', '#9a78ee', '#d7c8ff', '#7f5fe0', '#e6b8ff'], N = S.low ? 9 : 19;
    // the rock is one skin: from the end of the hollow out to its mouth, round the rim, and over the outside to the ground behind. A row of it: [half its width, its height, how far out]
    const SKIN = [[0.05, 0.1, -1.6], [0.8, 1.3, -1.5], [1.2, 2.0, -0.85], [1.32, 2.3, 0.1], [1.38, 2.45, 1.05], [1.62, 2.75, 1.8], [2.2, 3.1, 1.95], [2.9, 3.6, 1.25], [3.55, 3.95, 0.1], [3.75, 3.65, -1.05], [3.25, 2.95, -2.2], [2.15, 1.9, -3.1], [0.05, 0.1, -3.5]].filter((_, i) => !S.low || ![1, 4, 7, 11].includes(i)), P = [], out = [];
    SKIN.forEach(([w, h, z], i) => {
      const side = z > 1.4 || w > 1.5, end = i === 0 || i === SKIN.length - 1;
      for (let k = 0; k <= N; k++) {
        const a = -0.13 + (k / N) * (Math.PI + 0.26), own = 1 + (hash(i * 7 + 3, k * 5) - 0.5) * (side ? 0.24 : 0.15), hump = side ? 1 + 0.11 * Math.sin(a * 3 + 0.8) : 1;
        P.push(Math.cos(a) * w * own, Math.sin(a) * h * own * hump - (k === 0 || k === N ? 0.6 : 0), z + (end ? 0 : (hash(i * 3, k * 11 + 1) - 0.5) * (side ? 0.55 : 0.2)));
      }
    });
    const at = (i, k) => { const j = (i * (N + 1) + k) * 3; return [P[j], P[j + 1], P[j + 2]]; };
    /** How high the rock is at (x, z), seen from above: what lies on it, and what grows out of it, begins there. */
    const roof = (x, z) => { const o = SKIN.filter(([w, , q]) => w > 2 || q < -2.5); let i = 0; while (i < o.length - 2 && z < o[i + 1][2]) i++; const k = clamp((o[i][2] - z) / (o[i][2] - o[i + 1][2]), 0, 1), w = lerp(o[i][0], o[i + 1][0], k), h = lerp(o[i][1], o[i + 1][1], k), a = Math.acos(clamp(x / w, -1, 1)); return Math.sin(a) * h * (1 + 0.11 * Math.sin(a * 3 + 0.8)); };
    for (let i = 0; i < SKIN.length - 1; i++) for (let k = 0; k < N; k++) { const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1); if ((i + k) % 2) out.push(...a, ...b, ...c, ...a, ...c, ...d); else out.push(...a, ...b, ...d, ...b, ...c, ...d); }
    const hollow = (x, y, z) => z > -1.95 && z < 1.4 && (x / 1.66) ** 2 + (y / 2.95) ** 2 < 1, dark = ore(0.8);
    S.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3)), (x, y, z) => (hollow(x, y, z) ? mix('#7355c0', '#151020', smooth(0.1, 2.0, y) + smooth(0.5, 1.5, z) * 0.3) : mix('#5f5a62', '#8b8790', y * 0.22 + hash(Math.round(x * 2), Math.round(z * 2)) * 0.3)), undefined, undefined, 1, { jit: 0.18, wear: (x, y, z) => (hollow(x, y, z) ? dark : ROCK) });
    { const g = new THREE.CircleGeometry(1.4, S.low ? 9 : 17).rotateX(-Math.PI / 2), q = g.attributes.position; for (let i = 1; i < q.count; i++) { const k = 0.8 + 0.3 * hash((i - 1) % (q.count - 2), 77); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } S.add(g, (x, y, z) => mix('#6a4fb0', '#241d33', smooth(-0.9, 1.0, z)), [0, 0.05, -0.12], undefined, [1, 1, 1.05], { foot: false, wear: ore(0.7) }); }
    for (const [x, y, z, w, h, d, ry, c] of [[-1.98, 0.5, 1.8, 1.25, 2.1, 1.15, 0.3, '#6d6871'], [2.05, 0.4, 1.75, 1.4, 1.75, 1.2, -0.4, '#7b7680'], [-0.55, 3.0, 1.55, 2.3, 0.9, 1.3, 0.1, '#837e88'], [1.25, 2.72, 1.7, 1.3, 1.0, 1.0, 0.6, '#6f6a73'], [-3.2, 0.3, 0.9, 1.4, 1.6, 1.4, 0.5, '#77727b'], [3.35, 0.2, 0.6, 1.2, 1.3, 1.3, -0.4, '#8a858d'], [0.95, roof(0.95, -0.5) - 0.1, -0.5, 1.9, 1.1, 1.7, 0.4, '#77727c'], [-1.5, roof(-1.5, -0.9) - 0.1, -0.9, 2.0, 1.2, 1.9, 1.1, '#7a757e'], [-1.2, 0, 2.75, 0.6, 0.45, 0.55, 0.2, '#7a757e'], [1.35, -0.02, 2.9, 0.7, 0.5, 0.6, 0.9, '#6b666f']].slice(0, S.low ? 8 : 10)) S.stone(w, h, d, c, [x, y, z], [0, ry, 0]);
    // what is taken: crystals, each from its own foot, a share of them at a stroke; the ones that stand outside go last
    const bits = [], grow = (when, [x, y, z], [dx, dy, dz], h, thick, sides) => {
      const l = Math.hypot(dx, dy, dz), c = VIOLET[bits.length % 5], r = h * thick; bits.push([when, (t) => S.piece(t, [x, y, z], () => S.lit(() => S.prism(r, h, sides, (px, py) => mix(c, '#f6f0ff', smooth(0.45, 1, py / h) * 0.6), [x, y, z], [Math.acos(dy / l), Math.atan2(dx, dz), 0], { jit: 0.3 })))]);
    }, SIDES = S.low ? 4 : 6;
    for (let i = 0, n = S.low ? 7 : 15; i < n; i++) { const a = ((i + 0.5 + S.r(-0.3, 0.3)) / n) * Math.PI, k = i % 2 ? S.r(0.82, 1) : S.r(0.55, 0.8), deep = Math.sin(a), h = (0.45 + 0.85 * deep * S.r(0.6, 1.15) + S.r(0, 0.25)) * (S.low ? 1.15 : 1); grow(1 + h, [Math.cos(a) * 1.12 * k, -0.05, 0.75 - deep * 2.0 * k], [-Math.cos(a) * S.r(-0.1, 0.4), 1, S.r(0.05, 0.35)], h, S.r(0.12, 0.17), SIDES); }
    if (!S.low) for (const [x, z, h] of [[-0.6, 0.9, 0.55], [0.35, 0.55, 0.85], [0.75, -0.3, 0.6], [-0.35, -0.5, 0.75]]) grow(1.4 + h, [x, 2.28 - 0.3 * Math.abs(x), z], [x * 0.2, -1, 0.1], h, 0.14, SIDES); // (some hang)
    // a stand of them: the tallest in the middle, the others leaning away from it
    const stand = (when, [x, y, z], [dx, dy, dz], h, n) => { grow(when, [x, y, z], [dx, dy, dz], h, 0.15, SIDES); for (let i = 1, m = S.low ? Math.ceil(n / 2) : n; i < m; i++) { const a = (i / (m - 1)) * TAU + S.r(-0.4, 0.4), k = S.r(0.42, 0.72), off = h * 0.13; grow(when - 0.05 * i, [x + Math.cos(a) * off, y, z + Math.sin(a) * off], [dx + Math.cos(a) * 0.55, dy, dz + Math.sin(a) * 0.55], h * k, S.r(0.14, 0.18), SIDES); } };
    stand(0.9, [-1.72, -0.05, 2.3], [-0.3, 1, 0.42], 1.7, 6); stand(0.8, [1.82, -0.05, 2.25], [0.42, 1, 0.38], 1.35, 5); stand(0.7, [-2.95, 0.3, 1.55], [-0.6, 0.8, 0.5], 0.9, 4);
    const on = (x, z, k = 0.35) => [x, roof(x, z) - k, z]; stand(0.5, on(1.45, 0.75), [0.4, 0.9, 0.5], 1.25, 4); stand(0.4, on(-1.95, -1.4), [-0.55, 0.9, -0.35], 1.6, 5); stand(0.3, on(1.15, -2.35), [0.3, 0.7, -0.7], 1.45, 5); stand(0.2, on(2.9, -1.3), [0.9, 0.6, -0.4], 1.2, 4); stand(0.1, [-1.5, 0.35, -2.95], [-0.4, 0.7, -0.75], 1.15, 4);
    S.bits(bits);
  },
};
/** A sheet of ground laid through `at(i, j)`, its cells under the ground left out (unless `o.deep`). `normal(x, z, mx, mz)`: which way it faces there, in the facet with its middle at (mx, mz), if it is to be smooth. */
Dig.prototype.sheetOf = function (nx, nz, at, color, normal, o = {}) {
  const out = [], g = new THREE.BufferGeometry();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); if (!o.deep && Math.max(a[1], b[1], c[1], d[1]) < -0.02) continue; if ((i + j) % 2) out.push(...a, ...d, ...b, ...b, ...d, ...c); else out.push(...a, ...d, ...c, ...a, ...c, ...b); }
  const { p, n } = this.to, from = p.length; g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); this.add(g, color, undefined, undefined, 1, Object.assign({ foot: false, jit: normal ? 0 : 0.05 }, o));
  if (normal) for (let i = from; i < p.length; i += 3) { const f = i - ((i - from) % 9); V.fromArray(normal(p[i], p[i + 2], (p[f] + p[f + 3] + p[f + 6]) / 3, (p[f + 2] + p[f + 5] + p[f + 8]) / 3)).normalize().toArray(n, i); }
  return this;
};

/** Where each corner lies on the picture it wears (m; from above on what lies flat, else from the side the face looks to), and what it is of. */
function laidOn({ p, w }) {
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 9) {
    V.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]).cross(MA2.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2])).normalize(); const flat = Math.abs(V.y) > 0.62, side = Math.abs(V.x) > Math.abs(V.z);
    for (let k = i; k < i + 9; k += 3) { out[k] = flat || !side ? p[k] : p[k + 2]; out[k + 1] = flat ? p[k + 2] : p[k + 1]; out[k + 2] = w[k / 3]; }
  }
  return out;
}

/** Grown shapes (`[shape, x, z]`: where each stands) as one, with a picture's place at each corner. Each stands on the ground at its own spot, and stays there. */
function planted(list) {
  const out = { position: [], normal: [], uv: [], color: [], pc: [], by: [] }, index = [];
  for (const [g, x, z] of list) {
    const from = out.position.length / 3, a = g.attributes, n = a.position.count; for (const i of g.index.array) index.push(i + from);
    for (let i = 0; i < n; i++) { out.position.push(a.position.getX(i) + x, a.position.getY(i), a.position.getZ(i) + z); out.normal.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); out.uv.push(a.uv.getX(i), a.uv.getY(i)); out.color.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); out.pc.push(...STAYS); out.by.push(x, z); }
  }
  const all = new THREE.BufferGeometry(); all.setIndex(index); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['pc', 4], ['by', 2]]) all.setAttribute(k, new THREE.Float32BufferAttribute(out[k], n)); return all;
}

/** A kind's shape as geometries, one a part (null where it has none): `{ still, gloss, moving, lit }`, each with `pc` beside place, normal and colour; and `{ wood, crown }` where trees stand. */
export function digGeos(good, low) {
  const S = new Dig(low, 7 + Object.keys(DIGS).indexOf(good) * 101); DIGS[good](S);
  const out = S.build(); for (const k in out) if (out[k]) { out[k].setAttribute('pc', new THREE.Float32BufferAttribute(S.parts[k].pc, 4)); out[k].setAttribute('by', new THREE.Float32BufferAttribute(S.parts[k].by, 2)); if (k === 'still' || k === 'gloss') out[k].setAttribute('pat', new THREE.Float32BufferAttribute(laidOn(S.parts[k]), 3)); }
  if (S.trees) { out.wood = planted(S.trees.wood); out.crown = planted(S.trees.crown); }
  return out;
}
