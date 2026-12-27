// The bicycle: a frame of planks lashed and plated together, steel wheels, a saddle on springs, a basket in front and a cushioned rack behind for a friend.
import * as THREE from 'three';
import { Build, C, wheel, lampAt, pivot, spot } from '../parts.js';
import { legTo, handTo, trunk } from '../pose.js';

const R = 0.31, REAR = [0, R, -0.46], FRONT = [0, R, 0.57], BB = [0, 0.3, -0.02], HEAD = [0, 0.62, 0.42], TOP = [0, 0.81, 0.357], ARM = 0.105;
/** A mudguard: a strip bent over a wheel. */
const guard = (b, c, r, from, to, w, color) => b.skin(Array.from({ length: 9 }, (_, i) => { const a = from + (to - from) * i / 8, y = c[1] + Math.cos(a) * r, z = c[2] + Math.sin(a) * r, y2 = c[1] + Math.cos(a) * (r + 0.012), z2 = c[2] + Math.sin(a) * (r + 0.012); return [[-w, y, z], [0, y2, z2], [w, y, z], [w, y - 0.004, z], [0, y2 - 0.006, z2], [-w, y - 0.004, z]]; }), color, { flip: true });

export function make() {
  const g = new THREE.Group(), b = new Build(11);
  // the frame: three beams, plates where they meet, rope round the joints
  b.beam(BB, [0, 0.6, 0.385], 0.052, 0.07, C.oak); b.beam([0, 0.53, -0.14], [0, 0.735, 0.35], 0.046, 0.055, C.pale); b.beam([0, 0.25, -0.005], [0, 0.63, -0.175], 0.05, 0.056, C.oak);
  for (const s of [-1, 1]) { b.box([0.006, 0.11, 0.13], [s * 0.028, 0.32, 0], C.steel, { kind: 'metal', rot: [-0.35, 0, 0] }); b.rivets([[s * 0.033, 0.355, 0.03], [s * 0.033, 0.35, -0.045], [s * 0.033, 0.27, 0.02]], C.iron, 0.011); }
  b.lash([0, 0.5, -0.135], [0, 0.565, -0.16], 0.043, 4); b.lash([0, 0.64, 0.29], [0, 0.67, 0.36], 0.044, 3);
  b.rod(HEAD, TOP, 0.034, C.steel, { sides: 8, kind: 'metal' }); b.ring(HEAD, 0.034, 0.008, C.brass, { axis: 1 }); b.ring(TOP, 0.034, 0.008, C.brass, { axis: 1 });
  // steel stays to the back wheel, the rack on them
  for (const s of [-1, 1]) {
    b.rod([s * 0.03, 0.29, -0.03], [s * 0.062, R, -0.46], 0.011, C.steel, { kind: 'metal' }); b.rod([s * 0.03, 0.6, -0.17], [s * 0.062, R, -0.46], 0.01, C.steel, { kind: 'metal' });
    b.rod([s * 0.09, 0.665, -0.66], [s * 0.064, R, -0.46], 0.009, C.steel, { kind: 'metal' }); b.rod([s * 0.09, 0.665, -0.3], [s * 0.09, 0.665, -0.76], 0.01, C.steel, { kind: 'metal' });
  }
  for (let i = 0; i < 5; i++) b.box([0.25, 0.016, 0.072], [0, 0.683, -0.33 - i * 0.092], i % 2 ? C.oak : C.pale);
  b.box([0.23, 0.05, 0.27], [0, 0.714, -0.5], C.blue); b.box([0.235, 0.012, 0.03], [0, 0.735, -0.42], C.cream); b.box([0.235, 0.012, 0.03], [0, 0.735, -0.58], C.cream); // (a cushion, strapped down)
  guard(b, REAR, R + 0.035, -1.9, 0.75, 0.042, C.red);
  // the saddle, on two coils
  b.rod([0, 0.62, -0.17], [0, 0.71, -0.2], 0.014, C.steel, { kind: 'metal' }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.ring([s * 0.045, 0.69 + i * 0.013, -0.255], 0.017, 0.005, C.steel, { axis: 1, around: 8, sides: 4 });
  b.skin([[-0.295, 0.075, 0.742], [-0.24, 0.088, 0.752], [-0.15, 0.055, 0.748], [-0.07, 0.026, 0.735]].map(([z, w, y]) => [[-w, y - 0.03, z], [-w * 0.8, y, z], [0, y + 0.006, z], [w * 0.8, y, z], [w, y - 0.03, z], [0, y - 0.036, z]]), C.leather);
  // the chain, its two wheels
  b.rod([0.04, 0.3 + 0.075, -0.03], [0.04, R + 0.036, -0.46], 0.006, C.black, { sides: 4 }); b.rod([0.04, 0.3 - 0.075, -0.03], [0.04, R - 0.036, -0.46], 0.006, C.black, { sides: 4 }); b.ring([0.04, R, -0.46], 0.034, 0.007, C.iron, { around: 10, sides: 4 });
  b.box([0.012, 0.2, 0.014], [0.075, 0.2, -0.18], C.steel, { kind: 'metal', rot: [0.5, 0, 0.2] }); // (what it leans on when it stands)
  b.into(g);
  const back = wheel(R, { tyre: 0.026, rim: 0.012, spokes: 14, wide: 0.09 }); back.position.set(...REAR); g.add(back);
  // the crank, its pedals level whatever it does
  const crank = pivot(g, BB), c = new Build(5); c.ring([0.04, 0.3, -0.02], 0.075, 0.008, C.brass, { around: 16, sides: 4 }); c.rod([-0.06, 0.3, -0.02], [0.06, 0.3, -0.02], 0.016, C.iron, { kind: 'metal' });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; c.rod([0.04, 0.3, -0.02], [0.04, 0.3 + Math.cos(a) * 0.072, -0.02 + Math.sin(a) * 0.072], 0.006, C.brass, { kind: 'metal', sides: 4 }); }
  const pedals = [], feet = [];
  for (const s of [-1, 1]) { c.rod([s * 0.06, 0.3, -0.02], [s * 0.07, 0.3 + s * ARM, -0.02], 0.011, C.steel, { kind: 'metal' }); const p = new THREE.Group(), q = new Build(3); q.box([0.1, 0.02, 0.075], [s * 0.05, 0, 0], C.oak); q.box([0.1, 0.01, 0.014], [s * 0.05, 0.013, 0.03], C.rubber); q.box([0.1, 0.01, 0.014], [s * 0.05, 0.013, -0.03], C.rubber); q.into(p); p.position.set(s * 0.07, s * ARM, 0); crank.g.add(p); pedals.push(p); feet.push(spot(p, [s * 0.04, 0.02, -0.03])); }
  c.into(null, { of: crank });
  // what turns with the handlebar: the fork, the front wheel, the basket, the lamp
  const fork = pivot(g, HEAD, [-0.32, 0, 0]), f = new Build(8);
  for (const s of [-1, 1]) { f.rod([s * 0.05, 0.6, 0.43], [s * 0.056, R, 0.57], 0.012, C.steel, { kind: 'metal' }); }
  f.box([0.13, 0.026, 0.045], [0, 0.605, 0.428], C.iron, { kind: 'metal', rot: [-0.32, 0, 0] });
  f.rod(TOP, [0, 0.965, 0.305], 0.014, C.steel, { kind: 'metal' }); f.pipe([[-0.235, 0.94, 0.08], [-0.225, 0.965, 0.2], [-0.1, 0.985, 0.3], [0.1, 0.985, 0.3], [0.225, 0.965, 0.2], [0.235, 0.94, 0.08]], 0.011, C.steel, { steps: 16 });
  for (const s of [-1, 1]) f.rod([s * 0.236, 0.939, 0.07], [s * 0.23, 0.957, 0.165], 0.018, C.leather, { sides: 7 });
  f.ball([0.1, 1.005, 0.285], 0.026, C.brass, { kind: 'metal', size: [1, 0.75, 1] });
  guard(f, FRONT, R + 0.035, -1.15, 0.6, 0.042, C.red);
  const B0 = 0.71, B1 = 0.9, z0 = 0.4, z1 = 0.66; // (the basket: withies woven round eight uprights)
  for (let i = 0; i < 5; i++) { const y = B0 + (B1 - B0) * i / 4, k = 0.115 + 0.022 * i / 4, d = 0.01 * i / 4; for (const [p, q] of [[[-k, y, z0 - d], [k, y, z0 - d]], [[-k, y, z1 + d], [k, y, z1 + d]], [[-k, y, z0 - d], [-k, y, z1 + d]], [[k, y, z0 - d], [k, y, z1 + d]]]) f.rod(p, q, i === 4 ? 0.013 : 0.0095, i % 2 ? C.pale : C.rope, { sides: 5 }); }
  for (const x of [-1, 0, 1]) for (const z of [z0, (z0 + z1) / 2, z1]) if (x || z !== (z0 + z1) / 2) f.rod([x * 0.115, B0 - 0.01, z], [x * 0.137, B1, z + (z === z0 ? -0.01 : z === z1 ? 0.01 : 0)], 0.007, C.oak, { sides: 4 });
  f.box([0.24, 0.012, 0.27], [0, B0 - 0.004, 0.53], C.oak); f.rod([0, B0 - 0.01, 0.5], [0, 0.6, 0.46], 0.01, C.steel, { kind: 'metal' });
  lampAt(f, [0, 0.655, 0.575], 0.045); f.into(null, { of: fork });
  const lamp = spot(fork.g, [0, 0.655, 0.6], fork); lamp.rotation.x = 0.32; // (the fork leans back; the lamp shines level)
  const front = wheel(R, { tyre: 0.026, rim: 0.012, spokes: 14, wide: 0.09 }), at = spot(fork.g, FRONT, fork); at.rotation.x = 0.32; at.add(front);
  return { g, back, front, crank: crank.g, pedals, feet, fork: fork.g, grips: [spot(fork.g, [-0.235, 0.955, 0.11], fork), spot(fork.g, [0.235, 0.955, 0.11], fork)], rack: [spot(g, [-0.14, 0.24, -0.45]), spot(g, [0.14, 0.24, -0.45])], lamps: [lamp] };
}
/** Its wheels, crank and bar, by how far it has rolled (`s.roll`ed metres) and how it is steered. */
export function move(m, s) { m.back.rotation.x = m.front.rotation.x = s.gone / R; m.crank.rotation.x = s.crank; m.pedals.forEach((p) => { p.rotation.x = -s.crank; }); m.fork.rotation.y = -s.bar; }
function ride(k, s, dt, m) {
  const push = s.push || 0, sway = Math.sin(s.crank) * 0.05 * push;
  trunk(k, { lean: 0.2 + 0.16 * push, chest: 0.14 + 0.1 * push, side: sway, look: -s.bar * 0.8 });
  for (const i of [0, 1]) legTo(k, i, m.feet[i], 1); for (const i of [0, 1]) handTo(k, i, m.grips[i], 1, PULL[i]);
}
const PULL = [new THREE.Vector3(-0.9, -0.6, -0.4), new THREE.Vector3(0.9, -0.6, -0.4)];
/** Your friend behind you: hands about your waist, feet on the stays. */
function behind(k, s, dt, m, hero) {
  trunk(k, { lean: 0.12, chest: 0.12, look: 0.35 * Math.sin((s.t || 0) * 0.3) }); for (const i of [0, 1]) legTo(k, i, m.rack[i], 1);
  if (hero) for (const i of [0, 1]) { W.set((i ? 1 : -1) * 0.135, 0.12, 0.02); hero.chest.localToWorld(W); handTo(k, i, W, 1); }
}
const W = new THREE.Vector3();
export const seats = [{ x: 0, y: 0.755, z: -0.2, pose: ride }, { x: 0, y: 0.74, z: -0.53, pose: behind }];
