// The balloon: an envelope of sixteen gores, each sewn from strips of cloth, ropes over it, a woven basket under a burner. It stays up and tied down when you leave it.
import * as THREE from 'three';
import { Build, C, pivot, spot, sunThrough } from '../parts.js';
import { damp } from '../../core/math.js';
import { std, timeU, weatherize } from '../../core/materials.js';
import { fire as makeFire } from '../flame.js';
import { handTo, trunk } from '../pose.js';

const TAU = Math.PI * 2, G = 16, HANG = 2.5, FLOOR = 0.13, W = 0.74, RIM = 1.08;
/** The envelope's outline along a seam, from its mouth to its crown: how far out, how high. */
const curve = new THREE.CatmullRomCurve3([[0.74, 4.15], [1.2, 4.95], [1.95, 6.0], [2.85, 7.2], [3.7, 8.5], [4.25, 9.8], [4.4, 10.9], [4.1, 11.95], [3.35, 12.85], [2.25, 13.5], [1.05, 13.85], [0.03, 13.93]].map(([r, y]) => new THREE.Vector3(r, y, 0)));
const LONG = curve.getLength(), ROWS = 30, ACROSS = 7, outline = Array.from({ length: ROWS + 1 }, (_, i) => curve.getPointAt(i / ROWS));
/** How far along the cloth from the mouth (metres) a height is. */
const along = (y) => { let i = 0; while (i < ROWS - 1 && outline[i + 1].y < y) i++; return ((i + (y - outline[i].y) / (outline[i + 1].y - outline[i].y)) / ROWS) * LONG; };
/** How far a gore bulges between its seams, as a share of how far out it is: little at the mouth, where it is drawn tight. */
const bulge = (i) => 0.018 + 0.036 * Math.min(1, i / (ROWS * 0.45));

/**
 * What is sewn and painted on it, worked out dot by dot of the picture, so that every edge is sharp from near and calm from afar (metres on the cloth all through): stripes below, a
 * scalloped valance, a belt of diamonds round the widest, scallops again, stripes to the crown; and before and behind an 80, as many days as there are.
 * vCloth: across the gore (0..1), along it from the mouth, which gore; vBag: the place in the balloon.
 */
const S = (y) => along(y).toFixed(3), hex = (c) => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(3)}, ${q.g.toFixed(3)}, ${q.b.toFixed(3)})`; };
const PATTERN = `
  float bagHash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float bagRing(vec2 p, vec2 r, float w) { return max((length(p / r) - 1.0) * min(r.x, r.y), -(length(p / (r - w)) - 1.0) * (min(r.x, r.y) - w)); }
  vec3 bagCloth() {
    float px = max(length(fwidth(vBag)) * 0.75, 0.002), u = vCloth.x, s = vCloth.y, k = floor(vCloth.z + 0.5), r = length(vBag.xz), wide = r * ${(TAU / G).toFixed(4)}, mid = sqrt(max(0.0, 1.0 - pow(2.0 * u - 1.0, 2.0)));
    #define OVER(d) clamp(0.5 - (d) / px, 0.0, 1.0)
    vec3 cream = ${hex(C.cream)}, red = ${hex(C.red)}, clay = ${hex('#d97a4e')}, gold = ${hex(C.mustard)}, deep = ${hex('#a8432f')}, blue = ${hex('#2f5d8c')};
    vec3 c = mod(k, 2.0) < 0.5 ? clay : cream;
    float e = s - ${S(4.98)}; c = mix(c, gold, OVER(e)); c = mix(c, deep, OVER(e + 0.08)); // (the skirt, and its hem)
    float v = ${S(8.62)} - 0.62 * mid - s; c = mix(c, gold, OVER(v - 0.1)); c = mix(c, red, OVER(v)); // (the valance)
    float b = s - ${S(9.72)}; c = mix(c, gold, OVER(-b)); c = mix(c, cream, OVER(0.1 - b));
    float half_ = ${((along(11.9) - along(9.82)) / 2).toFixed(3)}, q = (abs(s - ${((along(11.9) + along(9.82)) / 2).toFixed(3)}) / half_ + abs(2.0 * u - 1.0) - 0.9) * 0.6; if (abs(mod(k, 8.0) - 3.5) > 1.0) { c = mix(c, gold, OVER(q)); c = mix(c, red, OVER(q + 0.34)); } // (none under the 80)
    float t = s - ${S(11.9)}; c = mix(c, gold, OVER(-t)); c = mix(c, red, OVER(0.1 - t));
    float w = s - (${S(12.72)} + 0.5 * mid); c = mix(c, gold, OVER(0.0 - w)); c = mix(c, mod(k, 2.0) < 0.5 ? cream : clay, OVER(0.1 - w));
    c = mix(c, gold, OVER(r - 0.98)); c = mix(c, red, OVER(r - 0.9));
    // the 80, on a round of cream cloth in a blue ring
    vec2 p = vec2(atan(vBag.x * sign(vBag.z), abs(vBag.z)) * 4.45, s - ${S(10.86)}); float d = length(p) - 1.52;
    c = mix(c, gold, OVER(d - 0.09)); c = mix(c, blue, OVER(d)); c = mix(c, cream, OVER(d + 0.12));
    float ink = min(min(bagRing(p - vec2(-0.56, 0.4), vec2(0.36, 0.38), 0.17), bagRing(p - vec2(-0.56, -0.36), vec2(0.45, 0.46), 0.18)), bagRing(p - vec2(0.56, 0.0), vec2(0.45, 0.8), 0.19)); c = mix(c, blue, OVER(ink));
    // sewn from strips, no two of quite the same dye; the seams between them; here and there a patch, and its stitches
    float strip = s / 0.66 + 0.5 * mod(k, 2.0), at = floor(strip); c *= 0.955 + 0.075 * bagHash(vec2(at, k));
    float fine = clamp(0.02 / px, 0.0, 1.0); c *= 1.0 - 0.22 * fine * OVER((0.5 - abs(fract(strip) - 0.5)) * 0.66 - 0.009);
    float edge = min(u, 1.0 - u) * wide; c *= 1.0 - 0.34 * OVER(edge - 0.028);
    vec2 m = vec2((u - 0.52) * wide, s - ${S(7.1)}); m = mat2(0.985, -0.174, 0.174, 0.985) * m; float patch_ = max(abs(m.x), abs(m.y) * 1.15) - 0.24;
    if (abs(k - 3.0) < 0.5 || abs(k - 10.0) < 0.5) { c = mix(c, k < 5.0 ? gold : blue, OVER(patch_)); c = mix(c, cream, fine * OVER(abs(patch_ + 0.035) - 0.009) * step(0.45, fract((abs(m.x) > abs(m.y) * 1.15 ? m.y : m.x) * 14.0))); }
    return c;
  }`;
/** Its cloth: smooth, and thin enough for the sun to come through and for the fire within to light it up at night (`fire`: how brightly, 0..1). One for each balloon. */
function envelopeMat(fire) {
  const m = std('#ffffff', { flatShading: false, roughness: 0.92, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBagFire = fire; sh.uniforms.uBagTime = timeU;
    sh.vertexShader = 'attribute vec3 aCloth;\nuniform float uBagTime;\nvarying vec3 vCloth;\nvarying vec3 vBag;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCloth = aCloth; vBag = vec3(position.x, position.y + ${HANG.toFixed(1)}, position.z);
      transformed += normal * 0.022 * sin(aCloth.y * 2.3 - uBagTime * 2.1 + aCloth.z * 1.9) * aCloth.x * (1.0 - aCloth.x) * 4.0;`); // (it breathes, between the seams)
    sh.fragmentShader = 'uniform float uBagFire;\nvarying vec3 vCloth;\nvarying vec3 vBag;\n' + sh.fragmentShader.replace('void main() {', PATTERN + '\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb = bagCloth();')
      .replace('#include <lights_fragment_end>', `${sunThrough('gl_FrontFacing ? 0.2 * smoothstep(0.45, -0.55, on) : 0.72 * max(-on, 0.0) + 0.12')} // (from outside: what has come in on its other side)
      totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.44, 0.13), smoothstep(8.0, 4.2, vBag.y)) * uBagFire * (0.42 + 0.58 * exp(-0.2 * max(0.0, vBag.y - 4.2)));`);
  };
  m.customProgramCacheKey = () => 'envelope'; return weatherize(m, 'std');
}
/** Its shape: sixteen gores, each bulging between its seams, where the light breaks. */
function envelopeShape() {
  const pos = [], nrm = [], cloth = [], idx = [], N = ACROSS + 1, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const at = (k, u, v, to) => { const i = Math.min(ROWS, Math.max(0, v)), j = Math.min(ROWS - 1, Math.floor(i)), f = i - j, P = outline[j], Q = outline[j + 1], r = (P.x + (Q.x - P.x) * f) * (1 + bulge(i) * (1 - (2 * u - 1) ** 2)), g = ((k + u) / G) * TAU; return to.set(Math.cos(g) * r, P.y + (Q.y - P.y) * f - HANG, Math.sin(g) * r); };
  for (let k = 0; k < G; k++) {
    const from = pos.length / 3;
    for (let i = 0; i <= ROWS; i++) for (let j = 0; j < N; j++) {
      const u = j / ACROSS; at(k, u, i, a); pos.push(a.x, a.y, a.z); cloth.push(u, (i / ROWS) * LONG, k);
      at(k, u + 0.04, i, b).sub(at(k, u - 0.04, i, c)); n.copy(b); at(k, u, i + 0.5, b).sub(at(k, u, i - 0.5, c)); n.crossVectors(b, n); if (i === ROWS) n.set(0, 1, 0); n.normalize(); nrm.push(n.x, n.y, n.z);
      if (i < ROWS && j < ACROSS) { const o = from + i * N + j; idx.push(o, o + N, o + 1, o + 1, o + N, o + N + 1); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('aCloth', new THREE.Float32BufferAttribute(cloth, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/** A wall of the basket, woven: a strand goes before one stake and behind the next, the one above it the other way about. `way` along the wall, `out` away from the basket. */
function weave(b, corner, way, out, rows) {
  const stakes = 9, h = (RIM - FLOOR - 0.04) / rows, on = (t, y, o) => [corner[0] + way[0] * t + out[0] * o, y, corner[2] + way[2] * t + out[2] * o];
  for (let r = 0; r < rows; r++) {
    const y = FLOOR + 0.02 + r * h, colour = ['#c79f63', '#b98e54', '#cda76c', '#b0834a'][(r * 3 + (corner[0] > 0 ? 1 : 0)) % 4];
    b.skin(Array.from({ length: stakes }, (_, i) => { const o = 0.017 * ((i + r) % 2 ? 1 : -1), t = (i / (stakes - 1)) * W * 2; return [[0, 0], [0.22, 0.016], [0.78, 0.016], [1, 0], [0.78, -0.016], [0.22, -0.016]].map(([v, d]) => on(t, y + v * h * 0.97, o + d)); }), colour, { caps: false });
  }
  for (let i = 0; i < stakes; i++) b.rod(on((i / (stakes - 1)) * W * 2, FLOOR, 0), on((i / (stakes - 1)) * W * 2, RIM, 0), 0.015, C.oak, { sides: 5 });
}
export function make() {
  const g = new THREE.Group(), body = pivot(g, [0, HANG, 0]), e = new Build(31), glow = { value: 0 }, bag = new THREE.Mesh(envelopeShape(), envelopeMat(glow)); bag.castShadow = bag.receiveShadow = true; body.g.add(bag);
  // ropes down every other seam, from the ring at the crown over the widest to the mouth, and on to the burner's ring
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU, c = Math.cos(a), s = Math.sin(a); e.pipe(outline.filter((_, i) => i % 2 === 0 && i < ROWS - 1).map((p) => [c * (p.x + 0.02), p.y, s * (p.x + 0.02)]), 0.02, C.rope, { steps: 24, sides: 4, kind: 'paint' });
    e.rod([c * 0.77, 4.17, s * 0.77], [c * 0.5, 2.62, s * 0.5], 0.014, C.rope, { sides: 4 });
  }
  e.ring([0, 4.16, 0], 0.765, 0.028, C.rope, { axis: 1, around: 32, sides: 5, kind: 'paint' }); { const p = outline[ROWS - 2]; e.ring([0, p.y + 0.02, 0], p.x + 0.02, 0.028, C.rope, { axis: 1, around: 28, sides: 5, kind: 'paint' }); }
  for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, b = ((i + 1) / 32) * TAU, m = (a + b) / 2, q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([Math.cos(a) * 0.765, 4.15, Math.sin(a) * 0.765, Math.cos(b) * 0.765, 4.15, Math.sin(b) * 0.765, Math.cos(m) * 0.74, 3.97, Math.sin(m) * 0.74], 3)); e.geo(q, i % 2 ? C.cream : C.mustard, 'cloth'); } // (a fringe at its mouth)
  // a cap of wood on the crown, and a pennant that shows the wind
  e.turned([[0.001, 13.9], [0.16, 13.9], [0.17, 13.96], [0.07, 14.0], [0.035, 14.06], [0.001, 14.06]], [0, 0, 0], C.oak, { around: 10 }); e.rod([0, 14.02, 0], [0, 14.62, 0], 0.016, C.pale, { sides: 5 }); e.ball([0, 14.64, 0], 0.034, C.brass, { kind: 'metal' });
  e.into(null, { of: body });
  const flag = new THREE.Group(), f = new Build(34), rag = [0, 0.16, 0.34, 0.54, 0.76].map((x, i) => [[x, 0.13 * (1 - x / 0.8), 0.03 * Math.sin(i * 1.9)], [x, -0.13 * (1 - x / 0.8), 0.03 * Math.sin(i * 1.9 + 0.5)]]); f.skin(rag, (i) => (i % 2 ? C.cream : C.red), { closed: false, kind: 'cloth' }); f.into(flag); flag.position.set(0, 14.47 - HANG, 0); body.g.add(flag);
  // the frame over the basket: four posts, a ring, the burner with its coil
  const b = new Build(32); b.ring([0, 2.62, 0], 0.5, 0.026, C.steel, { axis: 1, around: 28, sides: 6 });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.rod([x * W, FLOOR, z * W], [x * W, RIM, z * W], 0.036, C.oak); b.rod([x * W, RIM - 0.05, z * W], [x * 0.355, 2.62, z * 0.355], 0.022, C.steel, { kind: 'metal' }); b.lash([x * W, 0.95, z * W], [x * (W - 0.02), 1.05, z * (W - 0.02)], 0.045, 4); }
  for (const s of [-1, 1]) b.rod([s * 0.5, 2.62, 0], [s * 0.1, 2.36, 0], 0.014, C.steel, { kind: 'metal' });
  b.turned([[0.07, 2.1], [0.12, 2.13], [0.135, 2.18], [0.135, 2.32], [0.165, 2.37], [0.15, 2.39], [0.11, 2.36]], [0, 0, 0], C.iron, { around: 14, kind: 'metal' }); for (let i = 0; i < 4; i++) b.ring([0, 2.4 + i * 0.045, 0], 0.13 - i * 0.012, 0.017, C.copper, { axis: 1, around: 18 }); b.drum([0, 2.09, 0], 0.07, 0.09, C.brass, { axis: 1 }); b.rod([0.13, 2.2, 0.02], [0.2, 2.2, 0.06], 0.014, C.brass, { kind: 'metal' }); b.ring([0.21, 2.2, 0.065], 0.035, 0.009, C.red, { axis: 0, around: 10 });
  // the basket: planks for a floor, four woven walls, a leather rim
  for (let i = 0; i < 6; i++) b.box([W * 2, 0.05, 0.235], [0, FLOOR - 0.025, -0.62 + i * 0.248], i % 2 ? C.oak : C.pale); for (const s of [-1, 1]) b.box([0.09, 0.08, W * 2 + 0.1], [s * 0.5, 0.04, 0], C.dark);
  const rows = 11; weave(b, [-W, 0, W], [1, 0, 0], [0, 0, 1], rows); weave(b, [W, 0, -W], [-1, 0, 0], [0, 0, -1], rows); weave(b, [W, 0, W], [0, 0, -1], [1, 0, 0], rows); weave(b, [-W, 0, -W], [0, 0, 1], [-1, 0, 0], rows);
  b.pipe([[-W, RIM, -W], [0, RIM, -W - 0.02], [W, RIM, -W], [W + 0.02, RIM, 0], [W, RIM, W], [0, RIM, W + 0.02], [-W, RIM, W], [-W - 0.02, RIM, 0]], 0.05, C.leather, { steps: 40, sides: 7, kind: 'paint', closed: true });
  // little flags on a string round the rim; sandbags outside, wood for the burner and a sack of coal within, a coil of rope at the side
  const flags = [C.red, C.cream, C.mustard, '#4f7fa3'], O = W + 0.075; for (let q = 0; q < 4; q++) { const c = Math.round(Math.cos((q * Math.PI) / 2)), s = Math.round(Math.sin((q * Math.PI) / 2)), P = (t, y, o = 0) => [c * t + s * (O + o), y, -s * t + c * (O + o)]; b.pipe(Array.from({ length: 7 }, (_, i) => P(-W + (i / 6) * 2 * W, 1.0 - 0.05 * Math.sin((i / 6) * Math.PI))), 0.006, C.rope, { steps: 12, sides: 3, kind: 'paint' }); for (let i = 0; i < 7; i++) { const t = -W + ((i + 0.5) / 7) * 2 * W, y = 1.0 - 0.05 * Math.sin(((i + 0.5) / 7) * Math.PI), n = new THREE.BufferGeometry(); n.setAttribute('position', new THREE.Float32BufferAttribute([...P(t - 0.078, y), ...P(t + 0.078, y), ...P(t, y - 0.19, 0.012)], 3)); b.geo(n, flags[(i + q) % 4], 'cloth'); } }
  for (const [x, z, r] of [[-0.42, 1, 0], [0.42, 1, 0], [-0.42, -1, 0], [0.4, -1, 0], [1, 0.4, 1], [-1, -0.36, 1]]) { const p = r ? [x * (W + 0.13), 0, z] : [x, 0, z * (W + 0.13)]; b.turned([[0.001, 0.42], [0.07, 0.43], [0.108, 0.49], [0.112, 0.58], [0.09, 0.67], [0.04, 0.725], [0.028, 0.745], [0.05, 0.79], [0.001, 0.785]], p, C.cloth, { around: 9 }); b.rod([p[0], 0.76, p[2]], [r ? x * (W + 0.05) : x, RIM + 0.02, r ? z : z * (W + 0.05)], 0.01, C.rope, { sides: 4 }); b.ring([p[0], 0.742, p[2]], 0.036, 0.012, C.rope, { axis: 1, around: 8, kind: 'paint' }); }
  for (let i = 0; i < 4; i++) b.ring([W + 0.075 + i * 0.012, 0.62 - i * 0.004, -0.36], 0.15 - i * 0.006, 0.016, C.rope, { around: 18, sides: 5, kind: 'paint' });
  for (let i = 0; i < 5; i++) b.rod([-0.62 + (i % 3) * 0.09, FLOOR + 0.05 + Math.floor(i / 3) * 0.08, -0.62], [-0.6 + (i % 3) * 0.09, FLOOR + 0.05 + Math.floor(i / 3) * 0.08, -0.12], 0.042, i % 2 ? '#8a5f35' : '#9c6b3c'); b.ball([0.52, FLOOR + 0.15, -0.5], 0.17, C.iron, { size: [1, 1.05, 1] });
  b.into(g);
  const cord = new Build(3); cord.rod([0.16, 2.16, 0.12], [0.16, 1.52, 0.14], 0.009, C.rope, { sides: 4 }); cord.ball([0.16, 1.5, 0.14], 0.03, C.red); cord.into(g);
  // the flame, and the four ropes and pegs that hold it while nobody is in it
  const fire = new THREE.Group(), flame = makeFire({ wild: 0.22 }); flame.scale.set(0.17, 1.95, 0.17); fire.add(flame); fire.position.set(0, 2.5, 0); g.add(fire);
  const tied = new THREE.Group(), t = new Build(33); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { t.rod([x * W, RIM - 0.08, z * W], [x * 2.5, 0.06, z * 2.5], 0.012, C.rope, { sides: 4 }); t.rod([x * 2.46, 0.2, z * 2.46], [x * 2.56, -0.25, z * 2.56], 0.03, C.oak, { sides: 5, r2: 0.012 }); } t.into(tied); g.add(tied);
  return { g, body: body.g, fire, tied, flag, glow, hang: spot(g, [0.16, 1.53, 0.14]), rims: [[-0.42, RIM + 0.05, W - 0.02], [0.42, RIM + 0.05, W - 0.02]].map((p) => spot(g, p)), rims2: [[-0.42, RIM + 0.05, W - 0.02], [-W + 0.02, RIM + 0.05, 0.2]].map((p) => spot(g, p)), swing: [0, 0], lamps: [spot(g, [0, 2.6, 0])] };
}
/** Is a spot, seen from its foot, in the envelope? (The view keeps out of it: systems/ride.js.) */
export const wall = (x, y, z) => y > 3.9 && y < 14.1 && Math.hypot(x, z) < (y > 10.6 ? 4.8 * Math.sqrt(1 - ((y - 10.6) / 3.5) ** 2) : 1 + (y - 3.9) * 0.57);
export const look = { air: true, alt: 7, burn: 1, blow: [0.5, 0.3] };
/** `s.burn` how high the flame is, `s.blow` how hard the wind drags the envelope ahead of the basket (x and z in its own frame), `s.tied` it stands. */
export function move(m, s, dt) {
  const t = s.t || 0, b = s.burn || 0, [x, z] = s.blow || [0, 0];
  m.swing[0] = damp(m.swing[0], x * 0.045, 0.8, dt); m.swing[1] = damp(m.swing[1], z * 0.045, 0.8, dt);
  m.body.rotation.z = -m.swing[0] + Math.sin(t * 0.7) * 0.012; m.body.rotation.x = m.swing[1] + Math.sin(t * 0.53 + 1) * 0.012; m.body.scale.set(1 + 0.008 * Math.sin(t * 1.1), 1, 1 + 0.008 * Math.cos(t * 1.1));
  m.flag.rotation.y = Math.atan2(-m.swing[1], m.swing[0] + 1e-4) + Math.sin(t * 2.9) * 0.2; m.heat = b; // (how that lights up the cloth: machines/lights.js)
  m.fire.visible = b > 0.03; m.fire.scale.set(0.8 + 0.3 * b, b * (0.9 + 0.12 * Math.sin(t * 43) * Math.sin(t * 27)), 0.8 + 0.3 * b); m.tied.visible = !!s.tied;
}
const you = (k, s, dt, m) => { const b = Math.min(1, (s.burn || 0) * 1.6); trunk(k, { lean: 0.1 * (1 - b), look: 0.4 * Math.sin((s.t || 0) * 0.21), nod: -0.35 * b + (s.vy < -0.5 ? 0.3 : 0) }); handTo(k, 0, m.rims[0], 0.95); handTo(k, 1, m.rims[1], 0.95 * (1 - b)); if (b > 0.01) handTo(k, 1, m.hang, b); };
const mate = (k, s, dt, m) => { trunk(k, { lean: 0.08, look: 0.7 * Math.sin((s.t || 0) * 0.17 + 2) }); handTo(k, 0, m.rims2[1], 0.9); handTo(k, 1, m.rims2[0], 0.9); };
export const seats = [{ x: 0.2, y: FLOOR + 0.01, z: 0.42, stand: true, pose: you }, { x: -0.38, y: FLOOR + 0.01, z: 0.36, stand: true, pose: mate }];
