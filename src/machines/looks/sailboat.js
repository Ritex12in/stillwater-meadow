// The sailing boat: planks laid over one another on a keel, a mast with a gaff sail and a jib sewn of strips, a tiller, a hold under the foredeck. The boom swings,
// the sails belly to the side the wind blows them, and the pennant at the masthead shows where it comes from.
import * as THREE from 'three';
import { Build, C, dryLid, lampAt, pivot, spot, line } from '../parts.js';
import { clamp, damp, lerp } from '../../core/math.js';
import { handTo, legTo, trunk } from '../pose.js';

const STERN = -2.7, BOW = 3.1, MAST = 0.8, FOOT = 1.32, N = 14, S = 6;
const wide = (t) => 1.06 * (t < 0.42 ? lerp(0.76, 1, Math.sin(t / 0.42 * Math.PI / 2)) : Math.pow(Math.max(0, Math.cos((t - 0.42) / 0.58 * Math.PI / 2)), 0.72));
const rail = (t) => 0.5 + (t > 0.4 ? 0.42 * ((t - 0.4) / 0.6) ** 2 : 0.16 * ((0.4 - t) / 0.4) ** 2), keel = (t) => -0.44 + 0.26 * Math.max(0, (t - 0.55) / 0.45) ** 3 + 0.2 * Math.max(0, (0.25 - t) / 0.25) ** 2;
const zOf = (t) => STERN + (BOW - STERN) * t + 0.1 * Math.max(0, (t - 0.8) / 0.2), tOf = (z) => (z - STERN) / (BOW - STERN);
/** A place on the skin: `u` 0 at the keel to 1 at the rail. */
const skinAt = (t, u, s, out = 0) => { const w = wide(t) + 0.025, y = keel(t) + (rail(t) - keel(t)) * u ** 1.9, x = w * u ** 0.58; return [s * (x + out), y - out * 0.4, zOf(t)]; };
/** How wide it is inside at a height. */
const inside = (z, y) => { const t = tOf(z), u = clamp((y - keel(t)) / (rail(t) - keel(t)), 0, 1) ** (1 / 1.9); return wide(t) * u ** 0.58; };

/** How deep it lies, and its outline there. */
export const sink = 0.14, rims = [[1, -1].flatMap((s) => { const l = Array.from({ length: 25 }, (_, i) => { const z = lerp(STERN, BOW + 0.06, i / 24); return [s * (keel(tOf(z)) < sink ? inside(z, sink) + 0.03 : 0.02), z]; }); return s > 0 ? l : l.reverse(); })];

/** A sail: strips of cloth between four corners [z, y] (luff foot, luff head, leech head, leech foot), bellied to +x. */
function sail(b, [a, d, c2, e], belly, strips, colors) {
  const nu = 8, at = (u, v) => { const p = [0, 1].map((k) => lerp(lerp(a[k], d[k], v), lerp(e[k], c2[k], v), u)); return [belly * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.07)) * Math.sin(Math.PI * (0.12 + 0.8 * v)) ** 0.7, p[1], p[0]]; };
  for (let j = 0; j < strips; j++) b.skin([0, 1].map((k) => Array.from({ length: nu + 1 }, (_, i) => at(i / nu, (j + k) / strips))), colors[j % colors.length], { closed: false, kind: 'cloth' });
  return at;
}
export function make() {
  const g = new THREE.Group(), b = new Build(21), hull = [C.oak, '#b57e46', C.oak, '#a26e3c', '#b57e46', C.blue];
  // the planks, each lying over the one below
  for (const s of [-1, 1]) for (let j = 0; j < S; j++) b.skin(Array.from({ length: N + 1 }, (_, i) => [skinAt(i / N, (j + 1) / S, s, 0), skinAt(i / N, Math.max(0.02, j / S), s, j ? 0.022 : 0)]), hull[j], { closed: false, flip: s < 0 });
  for (const s of [-1, 1]) for (let j = 1; j < S; j++) b.skin(Array.from({ length: N + 1 }, (_, i) => [skinAt(i / N, (j + 1) / S, s, -0.035), skinAt(i / N, j / S, s, -0.035)]), j % 2 ? '#95683a' : '#8a5f35', { closed: false, flip: s > 0 });
  { const t0 = 0, pts = []; for (let i = -S; i <= S; i++) pts.push(skinAt(t0, Math.max(0.02, Math.abs(i) / S), Math.sign(i) || 1)); pts.forEach((q) => { q[2] -= 0.015; }); b.plate(pts, 0.04, C.oak); b.plate(pts.map((q) => [q[0] * 0.6, q[1] * 0.55 + 0.16, q[2] - 0.03]), 0.02, C.blue); } // (the board across the stern)
  for (const s of [-1, 1]) { b.pipe(Array.from({ length: 9 }, (_, i) => skinAt(i / 8, 1, s, 0.004)).map((q) => [q[0], q[1] + 0.015, q[2]]), 0.036, C.dark, { steps: 20, kind: 'paint' }); }
  b.pipe([[0, -0.3, STERN], [0, -0.47, -1.6], [0, -0.48, 0.6], [0, -0.4, 2], [0, -0.16, 2.96], [0, 0.5, 3.2], [0, 1.12, 3.28]], 0.045, C.dark, { steps: 22, kind: 'paint' });
  dryLid(g, Array.from({ length: N + 1 }, (_, i) => [-1, 1].map((s) => skinAt(i / N, 0.985, s, -0.02))));
  // ribs inside, floor, benches
  for (const z of [-2, -1.2, -0.3, 0.5, 1.3]) for (const s of [-1, 1]) { const t = tOf(z); b.pipe([0.45, 0.62, 0.8, 0.97].map((u) => skinAt(t, u, s, -0.055)), 0.022, C.pale, { steps: 5, kind: 'paint', sides: 4 }); }
  for (let z = -2.55; z < 2; z += 0.185) { const w = inside(z, 0.1) - 0.03; b.box([w * 2, 0.03, 0.17], [0, 0.1, z], Math.round(z * 10) % 2 ? C.pale : '#bd8b54'); }
  for (const [z, y, d, c] of [[-1.85, 0.44, 0.42, C.pale], [-0.5, 0.42, 0.34, C.pale], [MAST, 0.45, 0.26, C.oak]]) { const w = inside(z, y) - 0.02; b.box([w * 2, 0.045, d], [0, y, z], c); for (const s of [-1, 1]) b.box([0.05, y - 0.1, 0.05], [s * w * 0.62, (y + 0.1) / 2, z], C.dark); b.rivets([-1, 1].map((s) => [s * (w - 0.06), y + 0.025, z]), C.iron, 0.012); }
  // the foredeck, a hatch in it, what is stowed under its edge
  for (let i = 0; i < 7; i++) { const z = 1.72 + i * 0.2, t = tOf(z), w = wide(t); if (w > 0.06) b.box([w * 2, 0.03, 0.19], [0, rail(t) - 0.03, z], i % 2 ? C.pale : '#bd8b54'); }
  b.box([0.5, 0.05, 0.42], [0, rail(tOf(2)) + 0.005, 2], C.oak); b.ring([0, rail(tOf(2)) + 0.04, 2.1], 0.04, 0.008, C.iron, { axis: 1, around: 10 });
  const crate = (x, y, z, w, h, r) => { b.box([w, h, w], [x, y + h / 2, z], '#b98a52', { rot: [0, r, 0] }); for (const q of [0.12, 0.88]) b.box([w + 0.02, 0.045, w + 0.02], [x, y + h * q, z], C.dark, { rot: [0, r, 0] }); };
  crate(-0.32, 0.115, 1.36, 0.42, 0.36, 0.1); crate(0.24, 0.115, 1.42, 0.36, 0.3, -0.2); b.turned([[0, 0], [0.15, 0], [0.185, 0.16], [0.185, 0.24], [0.15, 0.4], [0, 0.4]], [0.52, 0.115, 0.98], C.oak, { around: 10 }); for (const y of [0.2, 0.41]) b.ring([0.52, y, 0.98], 0.18, 0.012, C.iron, { axis: 1, around: 12 });
  for (let i = 0; i < 4; i++) b.ring([-0.45, 0.13 + i * 0.024, 0.35], 0.17 - (i % 2) * 0.015, 0.016, C.rope, { axis: 1, around: 14, kind: 'paint' }); // (a coil of rope)
  for (const s of [-1, 1]) { b.rod([s * (wide(tOf(-1.1)) + 0.02), 0.56, -1.3], [s * (wide(tOf(0.6)) - 0.02), 0.56, 0.5], 0.02, C.pale); }  // (the oars lie along the rails)
  // the mast, its stays, the rope through its blocks
  b.rod([0, 0.1, MAST], [0, 6.25, MAST - 0.05], 0.07, C.pale, { sides: 8, r2: 0.04 }); b.ball([0, 6.3, MAST - 0.05], 0.055, C.brass, { kind: 'metal' }); b.lash([0, 0.52, MAST], [0, 0.68, MAST], 0.074, 5);
  b.rod([0, 1.1, 3.27], [0, 5.55, MAST + 0.02], 0.011, C.rope, { sides: 4 }); for (const s of [-1, 1]) { const w = wide(tOf(0.35)); b.rod([s * w, 0.56, 0.35], [s * 0.03, 5.55, MAST - 0.04], 0.011, C.rope, { sides: 4 }); b.box([0.03, 0.1, 0.07], [s * w, 0.6, 0.35], C.dark); }
  for (const y of [5.6, 5.5]) b.ring([0, y, MAST - 0.045], 0.05, 0.012, C.iron, { axis: 1, around: 9 });
  b.rod([0, 0.6, STERN + 0.03], [0, 1.45, STERN - 0.02], 0.018, C.iron, { kind: 'metal' }); lampAt(b, [0, 1.5, STERN + 0.03], 0.07);
  b.into(g);
  // the boom and all that swings with it: sail and gaff (hoisted together), the roll it makes when it is down
  const boom = pivot(g, [0, FOOT, MAST - 0.1]), q = new Build(22), L = 3.0, z0 = MAST - 0.1;
  q.rod([0, FOOT, z0], [0, FOOT + 0.08, z0 - L], 0.042, C.pale, { sides: 7, r2: 0.032 }); q.ring([0, FOOT, z0 + 0.1], 0.085, 0.016, C.iron, { axis: 1, around: 10 }); q.lash([0, FOOT + 0.07, z0 - L + 0.12], [0, FOOT + 0.075, z0 - L + 0.22], 0.04, 3); q.into(null, { of: boom });
  const cloth = new THREE.Group(); boom.g.add(cloth); const c = new Build(23), corners = [[-0.03, 0.06], [-0.03, 3.0], [-1.95, 4.35], [-L + 0.12, 0.16]];
  const strips = [C.cloth, '#e7d8ba', C.cloth, C.red, C.cloth, '#e7d8ba', C.cloth, C.red, C.cloth], sew = sail(c, corners, 0.46, 9, strips);
  c.rod([0, 2.98, 0.02], [0, 4.42, -2.05], 0.034, C.pale, { sides: 6, r2: 0.024 }); for (let i = 0; i < 6; i++) { const v = (i + 0.5) / 6; c.ring([0, 0.06 + v * 2.94, 0.06], 0.085, 0.011, C.rope, { axis: 1, around: 9, kind: 'paint' }); }
  { const p = sew(0.62, 0.28), o = 0.012; c.plate([[p[0] + o, p[1] - 0.14, p[2] - 0.16], [p[0] + o, p[1] + 0.13, p[2] - 0.13], [p[0] + o + 0.01, p[1] + 0.15, p[2] + 0.15], [p[0] + o + 0.01, p[1] - 0.12, p[2] + 0.17]], 0.008, C.mustard, { kind: 'cloth' }); } // (a patch)
  c.into(cloth);
  const roll = new THREE.Group(), r = new Build(24); for (let i = 0; i < 7; i++) r.ball([0, 0.1 + 0.02 * (i % 2), -0.3 - i * 0.4], 0.13, i % 3 === 1 ? C.red : C.cloth, { size: [0.85, 0.8, 1.9] }); for (let i = 0; i < 5; i++) r.ring([0, 0.09, -0.5 - i * 0.5], 0.12, 0.012, C.rope, { axis: 2, around: 9, kind: 'paint' }); r.into(roll); boom.g.add(roll);
  const jib = pivot(g, [0, 1.12, 3.2], [-0.5, 0, 0]), jc = new Build(25), jg = new THREE.Group(); sail(jc, [[3.2, 1.15], [MAST + 0.12, 5.35], [MAST + 0.1, 5.3], [1.08, 1.2]], 0.3, 6, [C.cloth, '#e7d8ba']); jc.into(null, { of: jib }); void jg;
  // rudder and tiller
  const rudder = pivot(g, [0, 0.3, STERN - 0.06]), u = new Build(26); u.plate([[0, 0.66, -2.74], [0, 0.6, -2.94], [0, -0.1, -3.05], [0, -0.55, -3.12], [0, -0.6, -2.78]], 0.045, C.oak); u.rod([0, 0.66, -2.8], [0, 0.7, -1.98], 0.026, C.pale, { r2: 0.02 }); u.ball([0, 0.702, -1.97], 0.034, C.dark); for (const y of [0.05, 0.42]) u.box([0.08, 0.05, 0.12], [0, y, -2.78], C.iron, { kind: 'metal' }); u.into(null, { of: rudder });
  // the pennant
  const flag = new THREE.Group(); flag.position.set(0, 6.42, MAST - 0.05); const w = new Build(27); w.rod([0, -0.14, 0], [0, 0.18, 0], 0.012, C.iron, { kind: 'metal' }); w.skin([0, 1, 2, 3, 4].map((i) => { const k = 1 - i / 4.4; return [[0.03 * Math.sin(i * 1.7), 0.17 * k, i * 0.17], [0.03 * Math.sin(i * 1.7 + 0.4), -0.05 * k, i * 0.17]]; }), C.red, { closed: false, kind: 'cloth' }); w.into(flag); g.add(flag);
  const m = { g, boom: boom.g, cloth, jib: jib.g, roll, rudder: rudder.g, flag, tiller: spot(rudder.g, [0, 0.71, -2.02], rudder), sheet: line(g, 0.012, C.rope), sheetFrom: spot(boom.g, [0, FOOT + 0.05, z0 - L + 0.17], boom), hand: spot(g, [0.42, 0.72, -1.62]), feet: [[-0.42, 0.12, -1.42], [-0.14, 0.12, -1.38]].map((p) => spot(g, p)), feet2: [[0.12, 0.12, -0.1], [0.38, 0.12, -0.1]].map((p) => spot(g, p)), lamps: [spot(g, [0, 1.5, STERN + 0.03])], belly: 1 };
  return m;
}
export const look = { sail: 1, boom: 0.5, side: 1, wind: 0.9, wet: true, y: 0, roll: 0.08 };
/** `s.boom` how far the boom is out (radians), `s.side` which side (1: +x), `s.sail` how far it is hoisted, `s.wind` where the wind blows to, from the way it heads, `s.luff` how the sail shakes. */
export function move(m, s, dt) {
  const up = s.sail || 0, shake = s.luff ? Math.sin((s.t || 0) * 17) * 0.35 * s.luff : 0;
  m.belly = damp(m.belly, s.side * (1 - 0.6 * (s.luff || 0)), 4, dt); const k = m.belly + shake, b = Math.abs(k) < 0.12 ? 0.12 * (k < 0 ? -1 : 1) : k;
  m.boom.rotation.y = -s.boom * s.side; m.cloth.scale.set(b, Math.max(0.03, up), 1); m.cloth.visible = up > 0.04; m.roll.visible = up < 0.35; m.roll.scale.y = 1 - up; m.jib.scale.set(b, 1, 1); m.jib.visible = up > 0.5; m.jib.rotation.y = -s.boom * s.side * 0.35;
  m.rudder.rotation.y = s.steer * 0.55; m.flag.rotation.y = s.wind + Math.sin((s.t || 0) * 5) * 0.12;
  m.sheet.between(m.sheetFrom, m.hand);
}
/** How far whoever sits here has nodded off: only you ever do (`s.doze`). */
const dozing = (k, s, you) => (k === you ? s.doze || 0 : 0);
function helm(k, s, dt, m, you) {
  const z = dozing(k, s, you); trunk(k, { lean: 0.02 + 0.05 * z, chest: 0.05 + 0.14 * z, turn: 0.18, side: s.roll * 0.5, look: -s.steer * 0.4 + 0.1, nod: z * (0.42 + 0.04 * Math.sin((s.t || 0) * 1.3)) });
  legTo(k, 0, m.feet[0], 1); legTo(k, 1, m.feet[1], 1); handTo(k, 1, m.tiller, 1); handTo(k, 0, m.hand, 0);
}
function crew(k, s, dt, m, you) { const z = dozing(k, s, you); trunk(k, { lean: 0.05 * z, chest: 0.05 + 0.14 * z, side: s.roll * 0.5, look: (1 - z) * 0.5 * Math.sin((s.t || 0) * 0.23) + 0.25 * z, nod: z * (0.42 + 0.04 * Math.sin((s.t || 0) * 1.3)) }); legTo(k, 0, m.feet2[0], 1); legTo(k, 1, m.feet2[1], 1); }
export const seats = [{ x: -0.3, y: 0.465, z: -1.82, pose: helm }, { x: 0.25, y: 0.445, z: -0.5, pose: crew }];
