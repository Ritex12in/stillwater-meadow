// The seaplane: a flying boat. One hull to sit in the water with, a high wing on struts, two engines between them, a float under each wingtip, tail feathers of cloth.
import * as THREE from 'three';
import { Build, C, hoop, lampAt, pivot, spot, wing } from '../parts.js';
import { handTo, legTo, trunk } from '../pose.js';
import { lerp } from '../../core/math.js';

const PAINT = '#d9603b', HULL = C.cream, WY = 2.62, EX = 1.62;
/** A round engine with a propeller before it: `at` its middle. Gives the group that turns. */
export function engineAt(g, b, [x, y, z], r, blades = 3) {
  b.skin([hoop(z - 1.25, y - 0.02, 0.05, 0.05), hoop(z - 0.8, y, r * 0.62, r * 0.62), hoop(z - 0.2, y, r * 0.96, r * 0.96), hoop(z + 0.42, y, r, r), hoop(z + 0.52, y, r * 0.86, r * 0.86)], (i, j) => (i === 2 ? C.alu : i === 3 ? C.iron : j % 2 ? PAINT : '#cf5834'), { kind: 'metal' });
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; b.drum([x + 0, y, z], 0.001, 0.001, C.iron); b.box([0.1, r * 0.5, 0.13], [x + Math.sin(a) * r * 0.55, y + Math.cos(a) * r * 0.55, z + 0.5], C.steel, { kind: 'metal', rot: [0, 0, -a] }); }
  const prop = new THREE.Group(); prop.position.set(x, y, z + 0.66); const q = new Build(4); q.turned([[0, 0.3], [0.05, 0.27], [0.1, 0.16], [0.125, 0], [0.1, -0.05]], [0, 0, 0], PAINT, { rot: [Math.PI / 2, 0, 0], around: 10 });
  for (let i = 0; i < blades; i++) { const a = i / blades * Math.PI * 2, u = [Math.sin(a), Math.cos(a)], v = [u[1], -u[0]], P = (l, w, t) => [u[0] * l + v[0] * w, u[1] * l + v[1] * w, t]; q.plate([P(0.08, -0.05, 0.05), P(0.45, -0.1, 0.06), P(0.92, -0.05, 0.02), P(0.94, 0.04, -0.02), P(0.45, 0.08, -0.04), P(0.08, 0.05, -0.03)], 0.02, C.oak); q.plate([P(0.84, -0.066, 0.034), P(0.925, -0.052, 0.022), P(0.945, 0.042, -0.024), P(0.84, 0.056, -0.03)], 0.026, C.mustard); }
  q.into(prop); const disc = new THREE.Mesh(new THREE.CircleGeometry(0.95, 28), new THREE.MeshBasicMaterial({ color: '#e9e2cf', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); prop.add(disc); g.add(prop); return { prop, disc };
}
// The hull from its tail to its nose: how far along, its top, half its width, its keel, its chine.
const S = [[-4.9, 1.5, 0.12, 1.24, 1.26], [-3.6, 1.42, 0.3, 0.72, 0.86], [-2.1, 1.3, 0.5, 0.24, 0.52], [-0.75, 1.24, 0.66, -0.12, 0.34], [-0.7, 1.24, 0.67, -0.38, 0.12], [0.0, 1.23, 0.71, -0.4, 0.11], [0.9, 1.22, 0.74, -0.42, 0.1], [2.0, 1.2, 0.72, -0.38, 0.14], [2.6, 1.17, 0.65, -0.28, 0.2], [3.1, 1.12, 0.56, -0.16, 0.26], [3.9, 0.98, 0.3, 0.2, 0.44], [4.25, 0.84, 0.06, 0.52, 0.62]];
/** How deep it lies, and its outline and its floats' there. */
export const sink = 0.2, rims = [[1, -1].flatMap((s) => { const l = Array.from({ length: 25 }, (_, i) => { const z = lerp(-1.95, 3.3, i / 24), q = Math.max(1, S.findIndex((e) => e[0] >= z)), A = S[q - 1], B = S[q], k = (z - A[0]) / (B[0] - A[0]), w = lerp(A[2], B[2], k), low = lerp(A[3], B[3], k), ch = lerp(A[4], B[4], k); return [s * Math.max(0.02, w * Math.min(1, Math.max(0, (sink - low) / Math.max(0.05, ch - low)))), z]; }); return s > 0 ? l : l.reverse(); }),
  ...[4.7, -4.7].map((x) => [[0.02, -0.5], [0.13, -0.3], [0.19, 0.2], [0.2, 0.6], [0.13, 1.0], [0.02, 1.25], [-0.13, 1.0], [-0.2, 0.6], [-0.19, 0.2], [-0.13, -0.3]].map(([u, z]) => [x + u, z]))];
export function make() {
  const g = new THREE.Group(), b = new Build(51), both = (f) => { f(1); f(-1); };
  // the hull: a keel, a step under it, up to the tail
  const ribs = S.map(([z, top, w, k, ch]) => [[0, k, z], [-w * 0.55, k + (ch - k) * 0.62, z], [-w, ch, z], [-w, ch + (top - ch) * 0.55, z], [-w * 0.72, top - 0.06, z], [0, top, z], [w * 0.72, top - 0.06, z], [w, ch + (top - ch) * 0.55, z], [w, ch, z], [w * 0.55, k + (ch - k) * 0.62, z]]);
  b.skin(ribs, (i, j) => (i > 4 && i < 8 && (j === 4 || j === 5) ? null : j < 2 || j > 7 ? PAINT : j === 2 || j === 7 ? (i % 2 ? HULL : '#e9dcc4') : i % 2 ? '#efe4cd' : HULL), { kind: 'metal', flip: true });
  both((s) => { for (let i = 1; i < S.length - 1; i++) { const [z, top, w, , ch] = S[i]; if (i !== 4) b.rivets(Build.row([s * (w + 0.006), ch + 0.04, z], [s * (w * 0.9 + 0.006), ch + (top - ch) * 0.75, z], 4), '#b9ae98', 0.013); } b.beam([s * 0.672, 0.5, -0.7], [s * 0.745, 0.5, 2.0], 0.012, 0.1, C.blue); b.beam([s * 0.51, 0.72, -2.1], [s * 0.672, 0.5, -0.72], 0.012, 0.1, C.blue); });
  // the cockpit under a greenhouse of glass, the seats in it, a hatch behind to the hold
  const roof = [[2.62, 1.2, 0.3], [2.28, 1.72, 0.42], [1.5, 2.1, 0.5], [0.72, 2.14, 0.5], [0.2, 1.76, 0.42], [-0.05, 1.24, 0.34]], arch = ([z, y, w]) => [[-0.52, 1.17, z], [-w - 0.03, 1.17 + (y - 1.17) * 0.6, z], [-w * 0.55, y, z], [w * 0.55, y, z], [w + 0.03, 1.17 + (y - 1.17) * 0.6, z], [0.52, 1.17, z]];
  b.skin(roof.map(arch), '#bfe3e8', { closed: false, kind: 'glass' }); roof.forEach((q, i) => { if (i && i < 5) b.pipe(arch(q), 0.018, C.steel, { steps: 12, sides: 5 }); }); for (const j of [1, 2, 3, 4]) b.pipe(roof.map((q) => arch(q)[j]), 0.013, C.steel, { steps: 14, sides: 5 }); b.pipe([[-0.52, 1.17, 2.6], [-0.53, 1.18, 1.3], [-0.5, 1.19, -0.05]], 0.02, C.steel, { steps: 8 }); b.pipe([[0.52, 1.17, 2.6], [0.53, 1.18, 1.3], [0.5, 1.19, -0.05]], 0.02, C.steel, { steps: 8 });
  // (the hull is open under the glass: a trough lined with wood, a floor, two seats)
  b.skin([0.0, 2.6].map((z) => [[-0.5, 1.19, z], [-0.5, 0.42, z], [0.5, 0.42, z], [0.5, 1.19, z]]), (i, j) => (j === 1 ? '#6b5138' : '#7d6143'), { closed: false, kind: 'cloth' }); for (const z of [0.01, 2.59]) b.plate([[-0.5, 0.42, z], [0.5, 0.42, z], [0.5, 1.19, z], [-0.5, 1.19, z]], 0.02, '#5c4632');
  both((s) => { b.plate([[s * 0.49, 1.19, 0], [s * 0.72 * 0.71, 1.17, 0], [s * 0.72 * 0.72, 1.14, 2.6], [s * 0.45, 1.15, 2.6]], 0.02, HULL); for (let i = 0; i < 5; i++) b.box([0.02, 0.7, 0.05], [s * 0.492, 0.8, 0.3 + i * 0.5], '#8f714e'); b.box([0.38, 0.62, 0.09], [s * 0.25, 1.06, 0.62], C.leather, { rot: [-0.14, 0, 0] }); b.box([0.36, 0.1, 0.38], [s * 0.25, 0.71, 0.84], C.leather); b.box([0.3, 0.24, 0.3], [s * 0.25, 0.54, 0.84], C.oak); for (let i = 0; i < 3; i++) b.box([0.3, 0.014, 0.012], [s * 0.25, 0.94 + i * 0.13, 0.694 - i * 0.019], '#6d4228'); });
  b.box([0.98, 0.2, 0.1], [0, 1.16, 2.02], C.oak); for (const [x, r] of [[-0.32, 0.05], [-0.18, 0.05], [0.18, 0.05], [0.32, 0.05], [0, 0.036]]) { b.drum([x, 1.17, 1.965], r, 0.02, C.cream, { axis: 2, kind: 'paint' }); b.ring([x, 1.17, 1.953], r, 0.007, C.brass, { axis: 2, around: 10 }); }
  b.box([0.62, 0.03, 0.72], [0, 1.262, -0.75], C.alu, { kind: 'metal' }); b.rivets([].concat(Build.row([-0.27, 1.28, -0.46], [0.27, 1.28, -0.46], 5), Build.row([-0.27, 1.28, -1.05], [0.27, 1.28, -1.05], 5)), C.iron, 0.012); b.ring([0, 1.3, -0.5], 0.05, 0.01, C.brass, { axis: 1, around: 10 });
  // the wing on its struts, ribs under the cloth of the flaps
  both((s) => {
    wing(b, [[0, WY, 1.2, 1.9, 0.26], [s * 2.6, WY + 0.02, 1.2, 1.9, 0.26], [s * 5.4, WY + 0.14, 1.05, 1.6, 0.2], [s * 6.5, WY + 0.2, 0.75, 1.05, 0.1]], (i, j) => (i === 2 ? C.cream : j === 0 || j === 7 ? '#c9532f' : i % 2 ? PAINT : '#d15a36'));
    for (let i = 0; i < 6; i++) { const x = s * (1.0 + i * 0.82); b.box([0.79, 0.045, 0.34], [x, WY + 0.02 + Math.max(0, Math.abs(x) - 2.6) * 0.043, -0.78 + Math.max(0, Math.abs(x) - 2.6) * 0.05], i % 2 ? C.cloth : '#e7d8ba', { kind: 'cloth' }); }
    b.rod([s * 0.5, 1.2, 1.0], [s * EX, WY - 0.12, 0.75], 0.045, C.steel, { kind: 'metal' }); b.rod([s * 0.5, 1.2, -0.3], [s * EX, WY - 0.12, -0.3], 0.045, C.steel, { kind: 'metal' }); b.rod([s * 0.42, 1.2, 0.2], [s * 0.42, WY - 0.08, 0.35], 0.04, C.steel, { kind: 'metal' }); b.rod([s * 0.62, 0.95, 0.2], [s * 3.5, WY - 0.06, 0.45], 0.034, C.steel, { kind: 'metal' }); b.rod([s * 0.62, 0.95, -0.3], [s * 3.5, WY - 0.06, -0.3], 0.034, C.steel, { kind: 'metal' });
    // the floats
    b.skin([[-1.0, 0.5, 0.02, 0.44], [-0.5, 0.52, 0.17, 0.12], [0.35, 0.52, 0.2, 0.06], [0.95, 0.5, 0.14, 0.2], [1.2, 0.46, 0.02, 0.4]].map(([z, t, w, k]) => [[s * 4.7, k, z + 0.2], [s * 4.7 - w, k + 0.16, z + 0.2], [s * 4.7 - w * 0.8, t, z + 0.2], [s * 4.7 + w * 0.8, t, z + 0.2], [s * 4.7 + w, k + 0.16, z + 0.2]]), (i, j) => (j === 0 || j === 4 ? PAINT : HULL), { kind: 'metal', flip: true });
    for (const z of [-0.15, 0.6]) b.rod([s * 4.7, 0.5, z], [s * 4.7, WY + 0.05, z + 0.05], 0.028, C.steel, { kind: 'metal' }); b.rod([s * 4.7, 0.5, 0.2], [s * 3.6, WY, 0.2], 0.02, C.steel, { kind: 'metal' });
    // the tailplane
    wing(b, [[0, 2.25, -3.95, 1.15, 0.12], [s * 1.5, 2.27, -4.1, 0.9, 0.1], [s * 2.05, 2.28, -4.35, 0.5, 0.05]], (i, j) => (j === 3 || j === 4 ? C.cloth : i ? C.cream : PAINT)); b.rod([s * 0.16, 1.5, -4.2], [s * 1.0, 2.23, -4.45], 0.022, C.steel, { kind: 'metal' });
  });
  wing(b, [[0, 1.42, -3.3, 1.6, 0.16], [0, 2.3, -3.85, 1.25, 0.13], [0, 3.1, -4.3, 0.8, 0.07]], (i, j) => (j === 3 || j === 4 ? C.cloth : i ? PAINT : HULL), { up: true });
  const L = engineAt(g, b, [EX, WY - 0.36, 1.0], 0.36), Rr = engineAt(g, b, [-EX, WY - 0.36, 1.0], 0.36); both((s) => b.pipe([[s * (EX + 0.3), WY - 0.45, 0.9], [s * (EX + 0.4), WY - 0.4, 0.5], [s * (EX + 0.36), WY - 0.3, -0.1]], 0.04, C.copper, { steps: 8 }));
  // a mooring ring, a lamp in the nose, a boathook along the deck
  b.ring([0, 0.92, 4.0], 0.06, 0.013, C.brass, { axis: 0, around: 10 }); lampAt(b, [0, 0.95, 4.2], 0.08); b.rod([0.3, 1.28, -0.2], [0.24, 1.36, -2.2], 0.016, C.pale); b.lash([0.28, 1.3, -0.7], [0.275, 1.31, -0.78], 0.03, 3);
  b.into(g);
  const stick = pivot(g, [0.25, 0.44, 1.56]), w = new Build(5); w.rod([0.25, 0.44, 1.56], [0.25, 1.02, 1.4], 0.016, C.iron); w.pipe([[0.13, 1.12, 1.38], [0.15, 1.04, 1.39], [0.25, 1.02, 1.4], [0.35, 1.04, 1.39], [0.37, 1.12, 1.38]], 0.014, C.leather, { steps: 8, kind: 'paint' }); w.into(null, { of: stick });
  return { g, props: [L, Rr], stick: stick.g, grips: [spot(stick.g, [0.13, 1.1, 1.38], stick), spot(stick.g, [0.37, 1.1, 1.38], stick)], feet: [[0.15, 0.47, 1.36], [0.35, 0.47, 1.36]].map((p) => spot(g, p)), feet2: [[-0.35, 0.47, 1.34], [-0.15, 0.47, 1.34]].map((p) => spot(g, p)), lamps: [spot(g, [0, 0.95, 4.25])], tips: [spot(g, [6.5, WY + 0.2, 0]), spot(g, [-6.5, WY + 0.2, 0])], turn: 0 };
}
export const look = { wet: true };
export function move(m, s, dt) {
  const rev = s.power * 34 + (s.on === false ? 0 : 5) * (s.fuel === 0 ? 0 : 1); m.turn += rev * dt; m.props.forEach(({ prop, disc }, i) => { prop.rotation.z = (i ? -1 : 1) * m.turn; disc.material.opacity = Math.min(0.2, Math.max(0, rev - 9) * 0.012); }); m.stick.rotation.set(-(s.vy || 0) * 0.015, 0, -s.steer * 0.3);
}
const fly = (k, s, dt, m) => { trunk(k, { chest: 0.08, look: -s.steer * 0.5, nod: s.pitch * 0.4 }); for (const i of [0, 1]) { legTo(k, i, m.feet[i], 1); handTo(k, i, m.grips[i], 1); } };
const mate = (k, s, dt, m) => { trunk(k, { chest: 0.04, look: -0.55 + 0.6 * Math.sin((s.t || 0) * 0.19) }); for (const i of [0, 1]) legTo(k, i, m.feet2[i], 1); };
export const seats = [{ x: 0.25, y: 0.765, z: 0.86, pose: fly }, { x: -0.25, y: 0.765, z: 0.86, pose: mate }];
