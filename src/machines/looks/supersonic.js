// The supersonic: a needle of titanium with one long wing, two great engines under it, on tall legs. Nothing on it that the air could catch.
import * as THREE from 'three';
import { Build, C, hoop, pivot, spot } from '../parts.js';
import { damp } from '../../core/math.js';
import { trunk, handTo } from '../pose.js';
import { bubble, flameAt, legAt } from './jet.js';

const UP = 2.25, WHITE = '#eef0ee', EDGE = '#e0843a';
export function make() {
  const g = new THREE.Group(), body = pivot(g, [0, UP, 0]), b = new Build(71), both = (f) => { f(1); f(-1); };
  const P = [[11.2, -0.32, 0.015, 0.015], [10.2, -0.26, 0.1, 0.1], [8.8, -0.16, 0.24, 0.24], [7.2, -0.05, 0.42, 0.42], [5.8, 0, 0.56, 0.56], [4.0, 0.02, 0.66, 0.66], [1.0, 0.02, 0.7, 0.7], [-2.0, 0.04, 0.7, 0.68], [-4.8, 0.12, 0.6, 0.56], [-7.0, 0.24, 0.36, 0.34], [-8.4, 0.34, 0.06, 0.06]];
  b.skin(P.map(([z, y, rx, ry]) => hoop(z, UP + y, rx, ry, { n: 16 })), (i, j) => (i < 2 ? C.iron : j === 3 || j === 12 ? EDGE : j > 4 && j < 11 ? (i % 2 ? C.titan : '#b6bcc5') : i % 2 ? WHITE : '#e2e5e4'), { kind: 'metal' });
  for (const i of [3, 4, 5, 6, 7, 8]) { const [z, y, rx, ry] = P[i]; b.rivets(hoop(z, UP + y, rx + 0.004, ry + 0.004, { n: 24 }), '#8b929b', 0.014); }
  // the wing: a long curve from the neck out to the tips, thin as a blade; its edges carry the heat
  const plan = [[0.5, 4.9], [0.85, 3.2], [1.35, 1.2], [2.0, -1.0], [2.9, -3.0], [3.9, -4.7], [4.35, -5.5]], back = [[0.5, -6.6], [0.85, -6.6], [1.35, -6.65], [2.0, -6.7], [2.9, -6.7], [3.9, -6.5], [4.35, -6.2]];
  both((s) => {
    const y = UP - 0.22, ribs = plan.map(([x, z], i) => { const e = back[i][1], d = z - e, t = 0.12 * (1 - i / 7.5) + 0.02; return [[s * x, y, z], [s * x, y + t * 0.6, z - Math.min(0.35, d * 0.2)], [s * x, y + t, z - d * 0.45], [s * x, y + t * 0.5, e + d * 0.14], [s * x, y, e], [s * x, y - t * 0.4, e + d * 0.14], [s * x, y - t * 0.7, z - d * 0.45], [s * x, y - t * 0.4, z - Math.min(0.35, d * 0.2)]]; });
    b.skin(ribs, (i, j) => (j === 0 || j === 7 ? EDGE : j === 3 || j === 4 ? C.titan : (i + j) % 2 ? WHITE : '#e2e5e4'), { kind: 'metal', flip: s < 0 });
    for (const [q, n] of [[0.35, 9], [0.7, 9]]) b.rivets(Array.from({ length: n }, (_, i) => { const u = (i / (n - 1)) * 5.6, k = Math.min(5, Math.floor(u)), f = u - k, x = plan[k][0] + (plan[k + 1][0] - plan[k][0]) * f, z = plan[k][1] + (plan[k + 1][1] - plan[k][1]) * f, e = back[k][1]; return [s * x, y + (0.12 * (1 - u / 7.5) + 0.02) * 0.9, z + (e - z) * q]; }), '#8b929b', 0.013);
    // an engine in its box: a mouth cut slanting, dark inside; a nozzle blued by the fire
    const ex = s * 1.72, top = UP - 0.24, box = (z, w, h, dy = 0) => [[ex - w, top - 0.02, z], [ex - w, top - h, z - dy], [ex + w, top - h, z - dy], [ex + w, top - 0.02, z]];
    b.skin([box(-0.6, 0.52, 0.04), box(-0.95, 0.52, 0.72, 0.35), box(-3.4, 0.56, 0.84), box(-6.0, 0.52, 0.78)], (i, j) => (i === 0 ? EDGE : j === 1 ? '#a5abb4' : i % 2 ? C.titan : '#b6bcc5'), { kind: 'metal', flip: s < 0 ? true : true }); b.box([0.92, 0.5, 0.02], [ex, top - 0.38, -1.36], C.black);
    b.skin([hoop(-5.95, top - 0.4, 0.42, 0.38, { n: 14, x: ex }), hoop(-6.6, top - 0.4, 0.44, 0.42, { n: 14, x: ex }), hoop(-7.3, top - 0.4, 0.36, 0.36, { n: 14, x: ex })], (i, j) => (i ? (j % 2 ? '#7f86a8' : '#9a8f86') : j % 2 ? '#b08a62' : C.titan), { kind: 'metal', caps: false }); b.geo(new THREE.CircleGeometry(0.37, 14).rotateY(Math.PI), '#241f1e', 'paint', new THREE.Matrix4().setPosition(ex, top - 0.4, -7.15));
  });
  { const f = [[0.55, -3.3, 4.2, 0.18], [1.3, -4.9, 2.7, 0.13], [2.35, -6.4, 1.3, 0.05]].map(([h, z, d, t]) => [[0, UP + h, z], [0.42 * t, UP + h, z - 0.12 * d], [0.5 * t, UP + h, z - 0.45 * d], [0, UP + h, z - d], [-0.5 * t, UP + h, z - 0.45 * d], [-0.42 * t, UP + h, z - 0.12 * d]]); b.skin(f, (i, j) => (j === 0 || j === 5 ? EDGE : i ? WHITE : '#e2e5e4'), { kind: 'metal' }); }
  // the windows of the cockpit, low in the neck
  b.box([0.6, 0.02, 1.9], [0, UP + 0.46, 5.1], '#3a3230'); for (const z of [5.35, 4.5]) b.box([0.36, 0.55, 0.09], [0, UP + 0.52, z], C.leather, { rot: [-0.25, 0, 0] });
  const roof = [[6.9, 0.38, 0.14], [6.45, 0.84, 0.32], [5.95, 1.26, 0.44], [5.4, 1.46, 0.48], [4.9, 1.54, 0.48], [4.1, 1.5, 0.47], [3.4, 1.12, 0.42], [2.2, 0.84, 0.3], [0.6, 0.66, 0.12]], arch = (q) => bubble(q, UP, 0.36);
  b.skin(roof.slice(0, 7).map(arch), '#b8dfe8', { closed: false, kind: 'glass' }); b.skin(roof.slice(6).map(arch), WHITE, { closed: false, kind: 'metal' }); for (const i of [1, 4, 6]) b.pipe(arch(roof[i]), 0.02, C.titan, { steps: 14, sides: 5 }); both((s) => b.pipe(roof.slice(0, 7).map((q) => [s * (q[2] + 0.01), UP + 0.37, q[0]]), 0.024, C.titan, { steps: 12, sides: 5 }));
  b.rod([0, UP - 0.32, 11.2], [0, UP - 0.33, 11.75], 0.012, C.iron, { kind: 'metal' });
  b.into(null, { of: body });
  const legs = [legAt(body.g, [0, -0.5, 5.4], 1.75, 0.24, -1), legAt(body.g, [1.05, -0.3, -2.4], 1.95, 0.3), legAt(body.g, [-1.05, -0.3, -2.4], 1.95, 0.3)], fires = [1, -1].map((s) => flameAt(body.g, [s * 1.72, -0.64, -7.1], 0.33, 5, '#ff8d5a'));
  // the cone of mist that stands round it as it breaks through
  const mist = new THREE.CylinderGeometry(1.0, 6.2, 4.6, 40, 6, true).rotateX(Math.PI / 2), thick = [0, 0.1, 0.28, 0.5, 0.75, 1, 0], c4 = new Float32Array(mist.attributes.position.count * 4).fill(1);
  for (let i = 0; i < c4.length / 4; i++) { const u = (i % 41) % 40; c4[i * 4 + 3] = thick[Math.floor(i / 41)] * (0.68 + 0.32 * Math.sin(u * 2.4) * Math.sin(u * 5.1 + 1)); } // (thicker toward its rim, in streaks, gone at its edges)
  mist.setAttribute('color', new THREE.BufferAttribute(c4, 4));
  const cone = new THREE.Mesh(mist, new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); cone.position.set(0, 0, 0.4); cone.rotation.y = 0; cone.visible = false; body.g.add(cone);
  return { g, body: body.g, legs, fires, cone, down: 1, grips: [spot(body.g, [-0.17, 0.52, 5.86]), spot(body.g, [0.17, 0.52, 5.86])], lamps: [spot(body.g, [0, -0.5, 7.4])], tips: [spot(body.g, [4.35, -0.22, -6.2]), spot(body.g, [-4.35, -0.22, -6.2])], tail: spot(body.g, [0, -0.6, -7.4]) };
}
export const look = { fast: 1, cone: 0 };
/** As the jet's; `s.cone` how thick the mist stands round it (0..1). */
export function move(m, s, dt) {
  m.down = damp(m.down, s.gear === false ? 0 : 1, 1.8, dt); m.legs.forEach((l) => { l.g.rotation.x = (1 - m.down) * 1.62 * l.back; l.g.visible = m.down > 0.05; l.wheel.rotation.x = (s.gone || 0) / 0.3; });
  const f = (s.fuel === 0 ? 0 : 1) * (s.power * 0.35 + (s.fast || 0) * 0.85), t = s.t || 0; m.fires.forEach((q, i) => { q.visible = f > 0.05; q.scale.set(0.8 + f * 0.25, 0.8 + f * 0.25, f * (0.9 + 0.12 * Math.sin(t * 57 + i) * Math.sin(t * 33))); });
  m.cone.visible = (s.cone || 0) > 0.02; m.cone.material.opacity = 0.5 * (s.cone || 0); m.cone.scale.set(1, 1, 0.7 + 0.5 * (s.cone || 0));
}
const fly = (k, s, dt, m) => { trunk(k, { lean: -0.12, chest: 0.06, look: -s.steer * 0.45, nod: s.pitch * 0.3 }); for (const i of [0, 1]) handTo(k, i, m.grips[i], 1); };
const mate = (k, s) => trunk(k, { lean: -0.12, chest: 0.04, look: 0.7 * Math.sin((s.t || 0) * 0.2) });
export const seats = [{ x: 0, y: UP - 0.12, z: 5.55, pose: fly }, { x: 0, y: UP - 0.12, z: 4.7, pose: mate }];
