// Your tent, made in code: ochre canvas over a ridge pole, open to the front, where its flaps are tied back; two bedrolls
// in it, a lantern at the ridge, ropes and pegs. Its front looks along +z, its foot is at y = 0. (features/camp.js sets it up.)
import * as THREE from 'three';
import { TAU, damp } from '../core/math.js';
import { std, weatherize, glowTex } from '../core/materials.js';
import { painted } from './flames.js';

/** Half its width and length, and its height at the front and the back (m); and where you lie in it: `[x, z]`, your head to the back. */
export const TENT = { half: 1.2, long: 1.35, high: 1.72, back: 1.42 }; export const BEDS = [[-0.42, 0.62], [0.42, 0.62]];
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** A sheet of cloth from a rule: `at(u, v)` for u and v from 0 to 1, in `nu` by `nv` pieces. */
function cloth(nu, nv, at) {
  const pos = [], q = (u, v) => { const p = at(u / nu, v / nv); return [p.x, p.y, p.z]; };
  for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) { const a = q(u, v), b = q(u + 1, v), c = q(u + 1, v + 1), d = q(u, v + 1); pos.push(...a, ...d, ...b, ...b, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
/** A pole or a rope between two points. */
function rod(a, b, r, n = 5) { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r * 0.85, r, d.length(), n, 1).translate(0, d.length() / 2, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()))); return g.translate(a.x, a.y, a.z); }
const box = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);

/** One tent: `{ g, update(dt, { night, lit, slept }) }`. `lit`: is someone in it, so that its canvas glows; `slept`: are the blankets drawn up. */
export function makeTent() {
  const { half: W, long: L, high: H, back: B } = TENT, g = new THREE.Group(), S = Math.sin, PI = Math.PI;
  const ridge = (u) => V(0, H + (B - H) * u - 0.06 * S(PI * u), L - 2 * L * u), eave = (s, u) => V(s * W * (1 - 0.06 * u), 0.03, L - 2 * L * u + (u < 0.5 ? 1 : -1) * 0.02);
  // the canvas: it hangs a little between the ridge and the pegs
  const side = (s) => cloth(9, 7, (u, v) => { const a = ridge(u), b = eave(s, u), p = a.clone().lerp(b, v), k = S(PI * v) * (0.09 + 0.05 * S(PI * u)) + 0.012 * S(u * PI * 5) * v; return p.add(V(-s * k * 0.8, -k * 0.55, 0)); });
  const rear = cloth(6, 5, (u, v) => { const x = (u - 0.5) * 2 * W * 0.94 * v, y = B - (B - 0.03) * v; return V(x, y, -L - 0.05 * S(PI * v) * S(PI * u)); });
  /** A flap, drawn back and tied at half its height. */
  const flap = (s) => cloth(4, 7, (u, v) => { const x0 = W * v, tie = 1 - 0.72 * Math.exp(-(((v - 0.62) / 0.16) ** 2)), wide = (0.12 + 0.42 * v) * tie; return V(s * (x0 - wide * u), H - (H - 0.03) * v, L + 0.03 + 0.09 * S(PI * u) * v + 0.05 * u); });
  const band = '#a8452f', ochre = ['#dfae5c', '#e4b768', '#d9a552'], parts = [[side(-1), (y) => (y > 0.93 || y < 0.08 ? band : ochre[0])], [side(1), (y) => (y > 0.93 || y < 0.08 ? band : ochre[1])], [rear, (y) => (y < 0.08 ? band : ochre[2])], [flap(-1), () => '#cf9a4c'], [flap(1), () => '#cf9a4c']];
  const canvasMat = weatherize(std('#ffffff', { vertexColors: true, side: THREE.DoubleSide, emissive: '#ff9a3c', emissiveIntensity: 0 }), 'std');
  const canvas = new THREE.Mesh(painted(parts), canvasMat); canvas.castShadow = canvas.receiveShadow = true; g.add(canvas);

  const wood = '#6b4a2e', rope = '#d9caa4', f = [];
  for (const z of [L, -L]) { const h = z > 0 ? H : B; for (const s of [-1, 1]) f.push([rod(V(s * (W + 0.02), 0, z + Math.sign(z) * 0.05), V(-s * 0.13, h + 0.2, z + Math.sign(z) * 0.05), 0.03), wood]); }
  f.push([rod(V(0, H + 0.02, L + 0.16), V(0, B + 0.02, -L - 0.14), 0.026), wood]);
  for (const s of [-1, 1]) for (const [z, y, out] of [[L * 0.62, 0.62, 0.72], [-L * 0.62, 0.56, 0.68]]) { const a = V(s * W * 0.63, y, z), b = V(s * (W + out), 0.02, z * 1.12); f.push([rod(a, b, 0.009, 4), rope], [rod(b.clone().add(V(-s * 0.03, 0.13, 0)), b.clone().add(V(s * 0.03, -0.08, 0)), 0.018, 4), wood]); }
  f.push([rod(V(0, B + 0.12, -L - 0.05), V(0, 0.02, -L - 1.05), 0.009, 4), rope], [rod(V(0, 0.15, -L - 1.02), V(0, -0.06, -L - 1.09), 0.018, 4), wood]);
  // a pennant at the front, and inside: a groundsheet, two bedrolls with pillows
  f.push([rod(V(0, H, L + 0.05), V(0, H + 0.62, L + 0.05), 0.012, 4), wood], [cloth(5, 1, (u, v) => V(0.5 * u, H + 0.6 - 0.24 * v * (1 - u) - 0.12 * u * (1 - v) - 0.12 * u * v, L + 0.05 + 0.05 * S(u * 7))), band]);
  f.push([box(W * 1.86, 0.03, L * 1.94, 0, 0.012, 0), '#6d5136']);
  BEDS.forEach(([x], i) => f.push([box(0.74, 0.1, 2.2, x, 0.075, -0.06), i ? '#b86a78' : '#4f739c'], [box(0.76, 0.05, 0.16, x, 0.13, 0.96), i ? '#d79aa4' : '#86a3c4'], [new THREE.SphereGeometry(0.2, 7, 5).scale(1.35, 0.42, 0.85).translate(x, 0.17, -0.92), '#efe6d2']));
  const frame = new THREE.Mesh(painted(f), weatherize(std('#ffffff', { vertexColors: true, side: THREE.DoubleSide }), 'std')); frame.castShadow = frame.receiveShadow = true; g.add(frame);
  // the blankets, drawn up over whoever sleeps
  const blanket = (x, c) => [new THREE.CylinderGeometry(0.4, 0.44, 1.32, 9, 1, false, 0, TAU / 2).rotateZ(PI / 2).rotateY(PI / 2).scale(0.98, 0.62, 1).translate(x, 0.09, 0.28), c];
  const over = new THREE.Mesh(painted([blanket(BEDS[0][0], '#7d9cc0'), blanket(BEDS[1][0], '#d08e9a')]), std('#ffffff', { vertexColors: true, side: THREE.DoubleSide })); over.visible = false; over.receiveShadow = true; g.add(over);
  // the lantern
  const glass = new THREE.MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffb45e', emissiveIntensity: 0 }), at = V(0, H - 0.34, L - 0.12);
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.17, 0.12).translate(at.x, at.y, at.z), glass)); g.add(new THREE.Mesh(painted([[new THREE.ConeGeometry(0.11, 0.09, 4).rotateY(PI / 4).translate(at.x, at.y + 0.13, at.z), '#4f3726'], [box(0.15, 0.03, 0.15, at.x, at.y - 0.1, at.z), '#4f3726'], [rod(V(0, at.y + 0.17, at.z), V(0, H - 0.03, at.z), 0.008, 4), '#4f3726']]), frame.material));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffb866', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); halo.position.copy(at); halo.scale.set(1.5, 1.5, 1); g.add(halo);
  let glow = 0;
  return {
    g,
    update(dt, { night = 0, lit = false, slept = false } = {}) {
      glow = damp(glow, night * (lit ? 1 : 0.35), 1.6, dt); over.visible = slept;
      canvasMat.emissiveIntensity = glow * 0.42; glass.emissiveIntensity = 0.1 + glow * 2.2; halo.material.opacity = glow * 0.7;
    },
  };
}
