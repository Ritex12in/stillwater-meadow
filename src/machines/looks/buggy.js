// The buggy: a cage of steel tubes on four long springs, an engine behind with its pipes in the air, two seats, a rack for what you carry, a spare wheel.
import * as THREE from 'three';
import { Build, C, wheel, lampAt, pivot, spot, line, spring } from '../parts.js';
import { handTo, legTo, trunk } from '../pose.js';

const R = 0.4, X = 0.86, FZ = 1.16, BZ = -1.04, HUBS = [[X, R, FZ], [-X, R, FZ], [X, R, BZ], [-X, R, BZ]], PAINT = C.mustard;
export function make() {
  const g = new THREE.Group(), body = pivot(g), b = new Build(41), T = (p, r = 0.03, c = C.iron) => b.pipe(p, r, c, { steps: p.length * 5, sides: 6, kind: 'paint' }), both = (f) => { f(1); f(-1); };
  // the cage
  both((s) => {
    T([[s * 0.36, 0.44, 1.5], [s * 0.6, 0.42, 0.9], [s * 0.64, 0.42, -0.6], [s * 0.42, 0.46, -1.45]], 0.034); T([[s * 0.4, 0.72, 1.45], [s * 0.64, 0.8, 0.75], [s * 0.68, 0.84, 0], [s * 0.66, 0.9, -0.6], [s * 0.42, 0.95, -1.4]], 0.03);
    T([[s * 0.64, 0.8, 0.72], [s * 0.6, 1.36, 0.42], [s * 0.53, 1.86, 0.05], [s * 0.53, 1.9, -0.5], [s * 0.56, 1.46, -0.8], [s * 0.42, 0.95, -1.4]], 0.034);
    b.rod([s * 0.64, 0.42, 0.62], [s * 0.66, 0.82, 0.62], 0.026, C.iron); b.rod([s * 0.64, 0.42, -0.62], [s * 0.655, 0.9, -0.62], 0.026, C.iron); b.rod([s * 0.64, 0.42, 0.62], [s * 0.67, 0.84, 0], 0.02, C.iron); b.rod([s * 0.655, 0.9, -0.6], [s * 0.53, 1.5, -0.72], 0.026, C.iron);
  });
  for (const [y, z, w] of [[1.87, 0.03, 0.53], [1.9, -0.48, 0.53], [0.95, -1.4, 0.42], [0.46, -1.45, 0.42], [0.8, 0.72, 0.64], [0.42, 0.62, 0.64], [0.42, -0.62, 0.64]]) b.rod([-w, y, z], [w, y, z], 0.028, C.iron);
  T([[-0.4, 0.72, 1.45], [-0.3, 0.76, 1.62], [0.3, 0.76, 1.62], [0.4, 0.72, 1.45]], 0.034, C.steel); T([[-0.36, 0.44, 1.5], [-0.28, 0.5, 1.66], [0.28, 0.5, 1.66], [0.36, 0.44, 1.5]], 0.034, C.steel);
  // plates: the nose, the floor, the doors, a roof of slats
  b.skin([[1.52, 0.3, 0.52, 0.74], [1.2, 0.44, 0.5, 0.86], [0.74, 0.58, 0.46, 0.93]].map(([z, w, lo, hi]) => [[-w, lo, z], [-w, hi - 0.08, z], [-w * 0.7, hi, z], [w * 0.7, hi, z], [w, hi - 0.08, z], [w, lo, z]]), (i, j) => (j === 2 ? '#e4b04c' : PAINT));
  b.rivets([].concat(Build.row([-0.39, 0.945, 0.76], [0.39, 0.945, 0.76], 7), Build.row([-0.21, 0.755, 1.5], [0.21, 0.755, 1.5], 4)), C.iron, 0.014); b.box([0.16, 0.012, 0.5], [0, 0.9, 1.14], C.cream, { rot: [0.22, 0, 0] });
  b.box([1.24, 0.025, 1.7], [0, 0.4, 0], '#7d858c', { kind: 'metal' }); both((s) => { b.plate([[s * 0.665, 0.46, 0.6], [s * 0.69, 0.79, 0.6], [s * 0.7, 0.84, 0], [s * 0.67, 0.86, -0.56], [s * 0.665, 0.46, -0.56]], 0.018, PAINT); b.rivets([[s * 0.7, 0.75, 0.52], [s * 0.71, 0.78, -0.02], [s * 0.69, 0.8, -0.48], [s * 0.685, 0.52, 0.5], [s * 0.69, 0.52, -0.46]], C.iron, 0.014); });
  for (let i = 0; i < 4; i++) b.box([1.0, 0.02, 0.11], [0, 1.915 + 0.004 * i, -0.02 - i * 0.14], i % 2 ? C.cream : PAINT);
  // the seats, the dash, the pedals
  both((s) => { b.box([0.42, 0.1, 0.42], [s * 0.32, 0.575, -0.12], C.leather); b.box([0.42, 0.62, 0.1], [s * 0.32, 0.9, -0.38], C.leather, { rot: [-0.18, 0, 0] }); for (const q of [-1, 1]) b.box([0.06, 0.13, 0.4], [s * 0.32 + q * 0.2, 0.63, -0.12], '#7a492c'); for (let i = 0; i < 3; i++) b.box([0.33, 0.014, 0.012], [s * 0.32, 0.76 + i * 0.13, -0.302 - i * 0.024], '#6d4228'); b.box([0.3, 0.13, 0.08], [s * 0.32, 1.26, -0.47], C.leather, { rot: [-0.18, 0, 0] }); });
  b.box([1.12, 0.2, 0.08], [0, 0.87, 0.66], C.oak); for (const [x, r] of [[0.44, 0.05], [0.2, 0.05], [0.32, 0.034]]) { b.drum([x, 0.89, 0.615], r, 0.02, C.cream, { axis: 2, kind: 'paint' }); b.ring([x, 0.89, 0.603], r, 0.008, C.brass, { axis: 2, around: 12 }); }
  // the windscreen, folded forward a little
  b.plate([[-0.55, 0.93, 0.7], [0.55, 0.93, 0.7], [0.5, 1.4, 0.36], [-0.5, 1.4, 0.36]], 0.012, '#bfe0e6', { kind: 'glass' }); b.rod([-0.5, 1.41, 0.355], [0.5, 1.41, 0.355], 0.014, C.brass, { kind: 'metal' }); b.rod([0, 0.93, 0.705], [0, 1.41, 0.355], 0.01, C.brass, { kind: 'metal' });
  // the engine
  b.box([0.5, 0.3, 0.52], [0, 0.64, -1.06], C.iron, { kind: 'metal' }); both((s) => { b.box([0.17, 0.24, 0.46], [s * 0.21, 0.86, -1.06], C.steel, { kind: 'metal', rot: [0, 0, -s * 0.5] }); for (let i = 0; i < 5; i++) b.box([0.2, 0.22, 0.02], [s * 0.225, 0.87, -0.87 - i * 0.095], '#7f8891', { kind: 'metal', rot: [0, 0, -s * 0.5] }); T([[s * 0.32, 0.8, -1.12], [s * 0.46, 0.74, -1.25], [s * 0.4, 0.8, -1.52], [s * 0.36, 1.2, -1.62]], 0.036, C.copper); b.ring([s * 0.36, 1.2, -1.62], 0.038, 0.01, C.iron, { axis: 1, around: 10 }); });
  b.drum([0, 0.74, -1.37], 0.17, 0.05, C.red, { axis: 2 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.box([0.05, 0.12, 0.012], [Math.cos(a) * 0.09, 0.74 + Math.sin(a) * 0.09, -1.405], C.cream, { rot: [0.3, 0, a - Math.PI / 2] }); } b.drum([0, 1.03, -1.0], 0.12, 0.09, C.brass, { axis: 1 });
  // the rack over it: crates strapped down, a can of fuel, the spare wheel behind
  for (let i = 0; i < 5; i++) b.box([0.94, 0.02, 0.09], [0, 1.2, -0.82 - i * 0.13], i % 2 ? C.oak : C.pale); both((s) => { b.rod([s * 0.42, 0.95, -1.38], [s * 0.42, 1.2, -1.38], 0.022, C.iron); b.rod([s * 0.47, 1.21, -0.78], [s * 0.47, 1.21, -1.42], 0.02, C.iron); });
  b.box([0.44, 0.28, 0.42], [-0.2, 1.36, -1.1], '#b98a52'); for (const z of [-0.95, -1.25]) b.box([0.46, 0.3, 0.04], [-0.2, 1.36, z], C.dark); b.box([0.3, 0.22, 0.36], [0.24, 1.325, -1.08], C.green); b.rod([-0.45, 1.51, -1.1], [0.42, 1.45, -1.08], 0.012, C.rope, { sides: 4 }); b.box([0.12, 0.32, 0.24], [0.73, 0.7, -0.86], C.red); b.box([0.05, 0.05, 0.08], [0.73, 0.885, -0.8], C.iron);
  for (const s of [-1, 1]) lampAt(b, [s * 0.27, 0.86, 1.56], 0.075); lampAt(b, [0.24, 1.97, 0.1], 0.055); lampAt(b, [-0.24, 1.97, 0.1], 0.055);
  b.into(null, { of: body });
  const spare = wheel(0.34, { solid: true, tyre: 0.09, wide: 0.16, color: C.cream, knobs: 14 }); spare.position.set(0, 1.02, -1.68); spare.rotation.y = Math.PI / 2; body.g.add(spare);
  // the steering wheel
  const steer = pivot(body.g, [0.32, 0.98, 0.42], [-1.05, 0, 0]), w = new Build(42); steer.inv.identity(); w.ring([0, 0, 0], 0.155, 0.016, C.leather, { axis: 1, around: 18, kind: 'paint' }); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; w.rod([0, 0, 0], [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], 0.01, C.steel, { kind: 'metal' }); } w.drum([0, 0, 0], 0.035, 0.03, C.brass, { axis: 1 }); w.rod([0, 0, 0], [0, -0.3, 0], 0.016, C.iron); w.into(steer.g);
  // wheels, each on two arms and a spring
  const wheels = HUBS.map(([x, y, z], i) => { const hub = new THREE.Group(); hub.position.set(x, y, z); g.add(hub); const turn = new THREE.Group(); hub.add(turn); const t = wheel(R, { solid: true, tyre: 0.105, wide: 0.2, color: C.cream, knobs: 18 }); turn.add(t); const s = Math.sign(x), arms = [0.16, -0.16].map((d) => [line(g, 0.02, C.steel, 'metal'), spot(body.g, [s * 0.5, 0.5, z + d])]), coil = [spring(g, 0.062, 0.013, 6, C.red), spot(body.g, [s * 0.5, i < 2 ? 0.86 : 0.98, z]), spot(hub, [-s * 0.14, 0.02, 0])]; return { hub, turn, t, arms, coil, y }; });
  return { g, body: body.g, steer: steer.g, wheels, grips: [spot(steer.g, [-0.15, 0.02, -0.03]), spot(steer.g, [0.15, 0.02, -0.03])], feet: [[0.21, 0.46, 0.42], [0.42, 0.46, 0.42]].map((p) => spot(body.g, p)), feet2: [[-0.42, 0.45, 0.4], [-0.21, 0.45, 0.4]].map((p) => spot(body.g, p)), bar: spot(body.g, [-0.55, 0.9, 0.42]), lamps: [[-0.27, 0.86, 1.6], [0.27, 0.86, 1.6], [-0.24, 1.97, 0.14], [0.24, 1.97, 0.14]].map((p) => spot(body.g, p)), pipes: [[0.36, 1.24, -1.62], [-0.36, 1.24, -1.62]].map((p) => spot(body.g, p)) };
}
export const look = { gone: 0.2, dips: [0.03, -0.02, 0, 0.05], lean: [0.02, 0.03] };
/** `s.dips` how far each wheel stands above or below where it is on level ground, `s.lean` how the body rocks on its springs (pitch, roll), `s.heave` up and down. */
export function move(m, s) {
  m.body.rotation.set(s.lean[0], 0, s.lean[1]); m.body.position.y = s.heave || 0; m.steer.rotation.y = -s.steer * 1.4;
  m.wheels.forEach((w, i) => { w.hub.position.y = w.y + s.dips[i]; if (i < 2) w.turn.rotation.y = -s.steer * 0.5; w.t.rotation.x = s.gone / R; });
  m.g.updateMatrixWorld(true); m.wheels.forEach((w) => { w.arms.forEach(([l, from]) => l.between(from, w.coil[2])); w.coil[0].between(w.coil[2], w.coil[1]); });
}
const drive = (k, s, dt, m) => { trunk(k, { lean: -0.06, chest: 0.1, side: -s.steer * 0.08, look: -s.steer * 0.5 }); for (const i of [0, 1]) { legTo(k, i, m.feet[i], 1); handTo(k, i, m.grips[i], 1); } };
const mate = (k, s, dt, m) => { trunk(k, { lean: -0.08, chest: 0.05, side: -s.steer * 0.1, look: -0.5 + 0.5 * Math.sin((s.t || 0) * 0.25) }); for (const i of [0, 1]) legTo(k, i, m.feet2[i], 1); handTo(k, 0, m.bar, 0.9); };
export const seats = [{ x: 0.32, y: 0.625, z: -0.1, pose: drive }, { x: -0.32, y: 0.625, z: -0.1, pose: mate }];
