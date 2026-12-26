// The balloon: an envelope of sixteen gores sewn from strips of cloth, a net of ropes over it, a wicker basket under a burner. It stays up and tied down when you leave it.
import * as THREE from 'three';
import { Build, C, pivot, spot } from '../parts.js';
import { damp } from '../../core/math.js';
import { handTo, trunk } from '../pose.js';

const G = 16, PROFILE = [[0.74, 4.15], [1.2, 4.95], [1.95, 6.0], [2.85, 7.2], [3.7, 8.5], [4.25, 9.8], [4.4, 10.9], [4.1, 11.95], [3.35, 12.85], [2.25, 13.5], [1.05, 13.85], [0, 13.92]];
const HANG = 2.5, FLOOR = 0.13, W = 0.74, RIM = 1.08;
export function make() {
  const g = new THREE.Group(), body = pivot(g, [0, HANG, 0]), e = new Build(31), last = PROFILE.length - 1;
  // gores: each bulges between its seams; a band of zigzag round the widest, stripes above and below
  const colour = (row, gore) => (row >= last - 2 ? C.red : row === 5 || row === 6 ? (Math.abs(((gore + 0.5 - G / 4) + G / 4) % (G / 2) - G / 4) < 2 ? C.cream : (gore + row) % 2 ? C.mustard : C.cream) : row === 4 || row === 7 ? C.red : row === 0 ? '#a8432f' : gore % 2 ? C.cream : '#d97a4e');
  for (let k = 0; k < G; k++) {
    const a0 = k / G * Math.PI * 2, a1 = (k + 1) / G * Math.PI * 2, am = (a0 + a1) / 2, ribs = PROFILE.map(([r, y]) => [[Math.cos(a0) * r, y, Math.sin(a0) * r], [Math.cos(am) * r * 1.055, y, Math.sin(am) * r * 1.055], [Math.cos(a1) * r, y, Math.sin(a1) * r]]);
    e.skin(ribs, (i) => colour(i, k), { closed: false, kind: 'cloth', flip: true });
    if (k % 2 === 0) for (let i = 0; i < last; i++) { const [r, y] = PROFILE[i], [r2, y2] = PROFILE[i + 1]; e.rod([Math.cos(a0) * (r + 0.03), y, Math.sin(a0) * (r + 0.03)], [Math.cos(a0) * (r2 + 0.03), y2 + (r2 ? 0 : 0.03), Math.sin(a0) * (r2 + 0.03)], 0.022, C.rope, { sides: 3 }); }
  }
  for (const i of [0, 4, 8]) e.ring([0, PROFILE[i][1], 0], PROFILE[i][0] + 0.035, 0.024, C.rope, { axis: 1, around: 32, sides: 3, kind: 'paint' });
  // (an 80, sewn on before and behind: as many days as there are)
  const on = (a, y, out = 0.045) => { const w = Math.PI * 2 / G, k = Math.floor(a / w), f = a / w - k, i = Math.max(0, PROFILE.findIndex((p) => p[1] > y) - 1), [r1, y1] = PROFILE[i], [r2, y2] = PROFILE[i + 1], r = r1 + (r2 - r1) * (y - y1) / (y2 - y1), P = (v, m = 1) => [Math.cos(v) * r * m, Math.sin(v) * r * m], mid = P((k + 0.5) * w, 1.055), [p, q, t] = f < 0.5 ? [P(k * w), mid, f * 2] : [mid, P((k + 1) * w), f * 2 - 1], x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, l = Math.hypot(x, z); return [x * (1 + out / l), y, z * (1 + out / l)]; };
  const hoopOn = (c, x, y, rx, ry, s) => { const N = 26, at = (i, d) => { const t = i / N * Math.PI * 2; return on(c - (x + Math.cos(t) * (rx - d)) / 4.45, y + Math.sin(t) * (ry - d)); }; e.skin([0, s].map((d) => Array.from({ length: N + 1 }, (_, i) => at(i, d))), '#2f5d8c', { closed: false, kind: 'cloth' }); };
  for (const c of [Math.PI / 2, Math.PI * 1.5]) { hoopOn(c, -0.66, 11.32, 0.42, 0.44, 0.19); hoopOn(c, -0.66, 10.5, 0.52, 0.53, 0.2); hoopOn(c, 0.62, 10.87, 0.52, 0.9, 0.21); }
  // the ropes from the net to the burner's ring
  for (let k = 0; k < 8; k++) { const a = (k + 0.0) / 8 * Math.PI * 2; e.rod([Math.cos(a) * 0.77, 4.17, Math.sin(a) * 0.77], [Math.cos(a) * 0.5, 2.62, Math.sin(a) * 0.5], 0.014, C.rope, { sides: 4 }); }
  e.into(null, { of: body });
  // the frame over the basket: four posts, a ring, the burner with its coil
  const b = new Build(32); b.ring([0, 2.62, 0], 0.5, 0.026, C.steel, { axis: 1, around: 18 });
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.rod([x * W, FLOOR, z * W], [x * W, RIM, z * W], 0.034, C.oak); b.rod([x * W, RIM - 0.05, z * W], [x * 0.355, 2.62, z * 0.355], 0.022, C.steel, { kind: 'metal' }); b.lash([x * W, 0.95, z * W], [x * (W - 0.02), 1.05, z * (W - 0.02)], 0.043, 4); }
  for (const s of [-1, 1]) b.rod([s * 0.5, 2.62, 0], [s * 0.1, 2.36, 0], 0.014, C.steel, { kind: 'metal' });
  b.drum([0, 2.27, 0], 0.13, 0.2, C.iron, { axis: 1, r2: 0.16 }); for (let i = 0; i < 4; i++) b.ring([0, 2.4 + i * 0.045, 0], 0.13 - i * 0.012, 0.017, C.copper, { axis: 1, around: 14 }); b.drum([0, 2.14, 0], 0.07, 0.1, C.brass, { axis: 1 });
  // the basket, woven round uprights: planks for a floor, a leather rim
  for (let i = 0; i < 6; i++) b.box([W * 2, 0.05, 0.235], [0, FLOOR - 0.025, -0.62 + i * 0.248], i % 2 ? C.oak : C.pale); for (const s of [-1, 1]) b.box([0.09, 0.08, W * 2 + 0.1], [s * 0.5, 0.04, 0], C.dark);
  const rows = 11; for (let i = 0; i < rows; i++) { const y = FLOOR + 0.03 + i * (RIM - FLOOR - 0.05) / (rows - 1), o = i % 2 ? 0.012 : -0.012, c = i % 4 === 1 ? '#a37a45' : i % 2 ? '#c79f63' : '#b98e54'; for (const s of [-1, 1]) { b.box([W * 2 + 0.03, 0.078, 0.03], [0, y, s * (W + o)], c); b.box([0.03, 0.078, W * 2 + 0.03], [s * (W + o), y, 0], c); } }
  for (const s of [-1, 1]) for (const q of [-0.45, -0.15, 0.15, 0.45]) { b.rod([q, FLOOR, s * (W + 0.022)], [q, RIM, s * (W + 0.022)], 0.014, C.oak, { sides: 4 }); b.rod([s * (W + 0.022), FLOOR, q], [s * (W + 0.022), RIM, q], 0.014, C.oak, { sides: 4 }); }
  b.pipe([[-W, RIM, -W], [0, RIM, -W - 0.02], [W, RIM, -W], [W + 0.02, RIM, 0], [W, RIM, W], [0, RIM, W + 0.02], [-W, RIM, W], [-W - 0.02, RIM, 0]], 0.05, C.leather, { steps: 32, kind: 'paint', closed: true });
  // sandbags outside, wood for the burner and a sack of coal within
  for (const [x, z, r] of [[-0.35, 1, 0], [0.4, 1, 0], [-0.4, -1, 0], [0.35, -1, 0], [1, 0.35, 1], [-1, -0.3, 1]]) { const p = r ? [x * (W + 0.12), 0.62, z] : [x, 0.62, z * (W + 0.12)]; b.ball(p, 0.12, C.cloth, { size: [0.85, 1.35, 0.85] }); b.rod([p[0], 0.76, p[2]], [r ? x * (W + 0.03) : x, RIM + 0.02, r ? z : z * (W + 0.03)], 0.01, C.rope, { sides: 4 }); b.ring([p[0], 0.745, p[2]], 0.04, 0.012, C.rope, { axis: 1, around: 8, kind: 'paint' }); }
  for (let i = 0; i < 5; i++) b.rod([-0.62 + (i % 3) * 0.09, FLOOR + 0.05 + Math.floor(i / 3) * 0.08, -0.62], [-0.6 + (i % 3) * 0.09, FLOOR + 0.05 + Math.floor(i / 3) * 0.08, -0.12], 0.042, i % 2 ? '#8a5f35' : '#9c6b3c'); b.ball([0.52, FLOOR + 0.15, -0.5], 0.17, C.iron, { size: [1, 1.05, 1] });
  b.into(g);
  const cord = new Build(3); cord.rod([0.16, 2.16, 0.12], [0.16, 1.52, 0.14], 0.009, C.rope, { sides: 4 }); cord.ball([0.16, 1.5, 0.14], 0.03, C.red); cord.into(g);
  // the flame, and the four ropes and pegs that hold it while nobody is in it
  const fire = new THREE.Group(), glow = (r, h, c, o) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9, 1, true).translate(0, h / 2, 0), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); fire.add(m); return m; };
  glow(0.13, 1.5, '#ff8a3a', 0.55); glow(0.075, 0.95, '#ffe9a8', 0.75); glow(0.15, 0.4, '#69a8ff', 0.4); fire.position.set(0, 2.52, 0); g.add(fire);
  const tied = new THREE.Group(), t = new Build(33); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { t.rod([x * W, RIM - 0.08, z * W], [x * 2.5, 0.06, z * 2.5], 0.012, C.rope, { sides: 4 }); t.rod([x * 2.46, 0.2, z * 2.46], [x * 2.56, -0.25, z * 2.56], 0.03, C.oak, { sides: 5, r2: 0.012 }); } t.into(tied); g.add(tied);
  return { g, body: body.g, fire, tied, hang: spot(g, [0.16, 1.53, 0.14]), rims: [[-0.42, RIM + 0.05, W - 0.02], [0.42, RIM + 0.05, W - 0.02]].map((p) => spot(g, p)), rims2: [[-0.42, RIM + 0.05, W - 0.02], [-W + 0.02, RIM + 0.05, 0.2]].map((p) => spot(g, p)), swing: [0, 0], lamps: [spot(g, [0, 2.6, 0])] };
}
/** Is a spot, seen from its foot, in the envelope? (The view keeps out of it: systems/ride.js.) */
export const wall = (x, y, z) => y > 3.9 && y < 14.1 && Math.hypot(x, z) < (y > 10.6 ? 4.8 * Math.sqrt(1 - ((y - 10.6) / 3.5) ** 2) : 1 + (y - 3.9) * 0.57);
export const look = { air: true, alt: 7, burn: 1, blow: [0.5, 0.3] };
/** `s.burn` how high the flame is, `s.blow` how hard the wind drags the envelope ahead of the basket (x and z in its own frame), `s.tied` it stands. */
export function move(m, s, dt) {
  const t = s.t || 0, b = s.burn || 0, [x, z] = s.blow || [0, 0];
  m.swing[0] = damp(m.swing[0], x * 0.045, 0.8, dt); m.swing[1] = damp(m.swing[1], z * 0.045, 0.8, dt);
  m.body.rotation.z = -m.swing[0] + Math.sin(t * 0.7) * 0.012; m.body.rotation.x = m.swing[1] + Math.sin(t * 0.53 + 1) * 0.012; m.body.scale.set(1 + 0.008 * Math.sin(t * 1.1), 1, 1 + 0.008 * Math.cos(t * 1.1));
  m.fire.visible = b > 0.03; m.fire.scale.set(0.8 + 0.3 * b, b * (0.86 + 0.18 * Math.sin(t * 43) * Math.sin(t * 27)), 0.8 + 0.3 * b); m.tied.visible = !!s.tied;
}
const you = (k, s, dt, m) => { const b = Math.min(1, (s.burn || 0) * 1.6); trunk(k, { lean: 0.1 * (1 - b), look: 0.4 * Math.sin((s.t || 0) * 0.21), nod: -0.35 * b + (s.vy < -0.5 ? 0.3 : 0) }); handTo(k, 0, m.rims[0], 0.95); handTo(k, 1, m.rims[1], 0.95 * (1 - b)); if (b > 0.01) handTo(k, 1, m.hang, b); };
const mate = (k, s, dt, m) => { trunk(k, { lean: 0.08, look: 0.7 * Math.sin((s.t || 0) * 0.17 + 2) }); handTo(k, 0, m.rims2[1], 0.9); handTo(k, 1, m.rims2[0], 0.9); };
export const seats = [{ x: 0.2, y: FLOOR + 0.01, z: 0.42, stand: true, pose: you }, { x: -0.38, y: FLOOR + 0.01, z: 0.36, stand: true, pose: mate }];
