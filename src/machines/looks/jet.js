// The jet: a small aeroplane of riveted aluminium, swept wings, two mouths for the air, a bubble of glass over two seats one behind the other. It needs flat ground to run on.
import * as THREE from 'three';
import { Build, C, hoop, lampAt, pivot, spot, wheel, wing } from '../parts.js';
import { damp } from '../../core/math.js';
import { handTo, trunk } from '../pose.js';

const SKIN = C.alu, TRIM = C.red, UP = 1.62; // (UP: how high the middle of its body stands on its wheels)
/** The flame behind an engine: two cones, the inner one white. `z` where the nozzle ends. */
export function flameAt(g, [x, y, z], r, long, colour = '#ff9a4a') {
  const f = new THREE.Group(); f.position.set(x, y, z); for (const [R, l, c, o] of [[r, long, colour, 0.42], [r * 0.6, long * 0.55, '#fff2c4', 0.7], [r * 0.8, long * 0.25, '#7db4ff', 0.5]]) f.add(new THREE.Mesh(new THREE.ConeGeometry(R, l, 12, 1, true).translate(0, l / 2, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); g.add(f); return f;
}
/** One rib of a canopy: `z` along the body, `y` how high over the body's middle, `w` half its width at its foot (at height `foot`); a little wider above, as a bubble is. */
export const bubble = ([z, y, w], up, foot) => { const at = (x, k) => [x * w, up + foot + (y - foot) * k, z]; return [at(-1, 0), at(-1.08, 0.45), at(-0.9, 0.8), at(-0.42, 1), at(0.42, 1), at(0.9, 0.8), at(1.08, 0.45), at(1, 0)]; };
/** A leg with its wheel, folding up about its top: `out` 1 down .. 0 away. */
export function legAt(g, top, len, r, back = 1) {
  const p = pivot(g, top), b = new Build(6), [x, y, z] = top; b.rod(top, [x, y - len + r, z], 0.045, C.steel, { kind: 'metal' }); b.rod([x, y - len * 0.42, z], [x, y - 0.06, z - 0.38 * back], 0.024, C.iron, { kind: 'metal' }); b.rod([x - 0.09, y - len + r, z], [x + 0.09, y - len + r, z], 0.026, C.iron, { kind: 'metal' }); b.into(null, { of: p });
  const w = wheel(r, { solid: true, tyre: r * 0.32, wide: 0.15, color: C.cream }); const at = spot(p.g, [x, y - len + r, z], p); at.add(w); return { g: p.g, wheel: w, back, len };
}
export function make() {
  const g = new THREE.Group(), body = pivot(g, [0, UP, 0]), b = new Build(61), both = (f) => { f(1); f(-1); };
  const P = [[6.0, 0.02, 0.03, 0.03], [5.5, 0.03, 0.16, 0.16], [4.6, 0.05, 0.34, 0.33], [3.4, 0.06, 0.52, 0.48], [2.0, 0.05, 0.64, 0.55], [0.6, 0.04, 0.7, 0.62], [-1.0, 0.04, 0.68, 0.62], [-2.6, 0.05, 0.6, 0.57], [-3.8, 0.06, 0.52, 0.51], [-4.6, 0.06, 0.46, 0.46]];
  b.skin(P.map(([z, y, rx, ry]) => hoop(z, UP + y, rx, ry, { n: 16 })), (i, j) => (i < 2 ? TRIM : j === 3 || j === 12 ? C.mustard : (i + Math.floor(j / 2)) % 2 ? SKIN : '#c3ccd2'), { kind: 'metal' });
  for (const i of [3, 4, 5, 6, 7]) { const [z, y, rx, ry] = P[i], ring = hoop(z, UP + y, rx + 0.004, ry + 0.004, { n: 22 }); b.rivets(ring, '#8f989f', 0.013); }
  // the mouths, dark within; the fairing behind them
  both((s) => {
    b.skin([[2.3, 0.72, 0.2, 0.36], [1.6, 0.76, 0.24, 0.4], [0.2, 0.74, 0.22, 0.38], [-1.4, 0.62, 0.12, 0.3]].map(([z, x, rx, ry]) => hoop(z, UP + 0.02, rx, ry, { n: 10, x: s * x })), (i, j) => (i === 0 ? TRIM : j % 2 ? SKIN : '#c3ccd2'), { kind: 'metal' }); b.geo(new THREE.CircleGeometry(1, 10), C.black, 'paint', new THREE.Matrix4().makeScale(0.17, 0.32, 1).setPosition(s * 0.72, UP + 0.02, 2.312));
    // wings, their flaps, a tip light
    wing(b, [[s * 0.5, UP - 0.16, 1.5, 3.3, 0.24], [s * 2.2, UP - 0.12, 0.1, 2.1, 0.17], [s * 4.1, UP - 0.06, -1.45, 1.05, 0.08]], (i, j) => (j === 0 || j === 7 ? TRIM : j === 3 || j === 4 ? '#b9c2c8' : i ? SKIN : '#c3ccd2'));
    b.rivets([].concat(Build.row([s * 0.9, UP - 0.02, 0.3], [s * 3.7, UP - 0.01, -1.75], 12), Build.row([s * 0.9, UP - 0.035, -1.0], [s * 3.7, UP - 0.01, -2.05], 12)), '#8f989f', 0.012); b.ball([s * 4.13, UP - 0.05, -1.9], 0.055, s > 0 ? C.red : C.green);
    b.skin([hoop(-0.6, UP - 0.06, 0.02, 0.02, { n: 7, x: s * 4.12 }), hoop(-1.2, UP - 0.06, 0.1, 0.1, { n: 7, x: s * 4.12 }), hoop(-2.7, UP - 0.06, 0.09, 0.09, { n: 7, x: s * 4.12 }), hoop(-3.1, UP - 0.06, 0.02, 0.02, { n: 7, x: s * 4.12 })], C.mustard, { kind: 'metal' });
    wing(b, [[s * 0.4, UP + 0.12, -3.35, 1.35, 0.12], [s * 1.9, UP + 0.16, -4.25, 0.7, 0.05]], (i, j) => (j === 0 || j === 7 ? TRIM : SKIN));
  });
  wing(b, [[0, UP + 0.5, -2.5, 2.2, 0.17], [0, UP + 1.25, -3.45, 1.4, 0.12], [0, UP + 1.95, -4.2, 0.85, 0.06]], (i, j) => (i ? TRIM : j === 0 || j === 7 ? C.mustard : SKIN), { up: true }); b.skin([hoop(-1.4, UP + 0.6, 0.03, 0.03, { n: 6 }), hoop(-2.4, UP + 0.63, 0.1, 0.12, { n: 6 }), hoop(-3.4, UP + 0.62, 0.05, 0.1, { n: 6 })], SKIN, { kind: 'metal' });
  // the nozzle: rings of titanium, burnt
  b.skin([hoop(-4.55, UP + 0.06, 0.45, 0.45, { n: 14 }), hoop(-4.85, UP + 0.06, 0.42, 0.42, { n: 14 }), hoop(-5.15, UP + 0.06, 0.35, 0.35, { n: 14 })], (i, j) => (i ? (j % 2 ? '#8a7f86' : C.titan) : j % 2 ? '#a08a72' : C.titan), { kind: 'metal', caps: false }); b.geo(new THREE.CircleGeometry(0.36, 14).rotateY(Math.PI), '#2a2320', 'paint', new THREE.Matrix4().setPosition(0, UP + 0.06, -5.05));
  // the seats' place: a dark tub, two seats, the dash; the glass over it
  b.box([0.74, 0.02, 2.6], [0, UP + 0.53, 2.25], '#3a3230'); for (const z of [2.52, 1.42]) { b.box([0.4, 0.6, 0.1], [0, UP + 0.68, z], C.leather, { rot: [-0.2, 0, 0] }); b.box([0.24, 0.14, 0.08], [0, UP + 0.98, z - 0.05], C.leather, { rot: [-0.2, 0, 0] }); }
  b.skin([[3.52, 0.3, 0.5, 0.56], [3.25, 0.32, 0.5, 0.68]].map(([z, w, lo, hi]) => [[-w, UP + lo, z], [-w * 0.8, UP + hi, z], [w * 0.8, UP + hi, z], [w, UP + lo, z]]), '#4a3f3a');
  const roof = [[3.85, 0.5, 0.2], [3.4, 1.04, 0.36], [2.9, 1.48, 0.45], [2.1, 1.7, 0.48], [1.4, 1.7, 0.48], [0.7, 1.26, 0.42], [-0.1, 0.6, 0.2]], arch = (q) => bubble(q, UP, 0.42); // (a bubble as big as two big heads want)
  b.skin(roof.map(arch), '#bfe3e8', { closed: false, kind: 'glass' }); for (const i of [1, 3]) b.pipe(arch(roof[i]), 0.018, C.steel, { steps: 14, sides: 5 }); both((s) => b.pipe(roof.slice(0, 5).map((q) => [s * (q[2] + 0.01), UP + 0.42, q[0]]), 0.022, C.steel, { steps: 14, sides: 5 }));
  lampAt(b, [0, UP - 0.2, 4.95], 0.07); b.rod([0, UP + 0.03, 6.0], [0, UP + 0.03, 6.45], 0.012, C.iron, { kind: 'metal' });
  b.into(null, { of: body });
  const legs = [legAt(body.g, [0, -0.36, 3.7], 1.26, 0.2, -1), legAt(body.g, [0.95, -0.2, -0.7], 1.42, 0.25), legAt(body.g, [-0.95, -0.2, -0.7], 1.42, 0.25)], fire = flameAt(body.g, [0, 0.06, -5.0], 0.3, 3.2);
  return { g, body: body.g, legs, fire, down: 1, stick: spot(body.g, [0.06, 0.68, 3.0]), grips: [spot(body.g, [-0.2, 0.7, 2.98]), spot(body.g, [0.08, 0.68, 3.0])], lamps: [spot(body.g, [0, -0.2, 5.0])], tips: [spot(body.g, [4.12, -0.06, -3.0]), spot(body.g, [-4.12, -0.06, -3.0])], tail: spot(body.g, [0, 0.06, -5.1]) };
}
export const look = { fast: 1 };
/** `s.fast` how far the fire burns behind it (0..1), `s.gear` whether its wheels are out. */
export function move(m, s, dt) {
  m.down = damp(m.down, s.gear === false ? 0 : 1, 2.2, dt); m.legs.forEach((l) => { l.g.rotation.x = (1 - m.down) * 1.62 * l.back; l.g.visible = m.down > 0.05; l.wheel.rotation.x = (s.gone || 0) / 0.25; });
  const f = (s.fuel === 0 ? 0 : 1) * (s.power * 0.4 + (s.fast || 0) * 0.75), t = s.t || 0; m.fire.visible = f > 0.05; m.fire.scale.set(0.8 + f * 0.25, 0.8 + f * 0.25, f * (0.88 + 0.14 * Math.sin(t * 61) * Math.sin(t * 37)));
}
const fly = (k, s, dt, m) => { trunk(k, { lean: -0.1, chest: 0.08, look: -s.steer * 0.5, nod: s.pitch * 0.3 }); for (const i of [0, 1]) handTo(k, i, m.grips[i], 1); };
const mate = (k, s) => trunk(k, { lean: -0.1, chest: 0.04, look: 0.8 * Math.sin((s.t || 0) * 0.2) });
export const seats = [{ x: 0, y: UP + 0.1, z: 2.72, pose: fly }, { x: 0, y: UP + 0.1, z: 1.62, pose: mate }];
