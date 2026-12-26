// What is cooked at a fire, and what you hold as you eat and drink, made in code (features/meals.js). Over the fire: a fish or
// a twist of bread at the end of a stick you hold, a pot hanging from three poles, or a flat stone at the edge of the embers.
import * as THREE from 'three';
import { TAU, lerp } from '../core/math.js';
import { std, weatherize, glowTex } from '../core/materials.js';
import { painted } from './flames.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
/** A stick or a pole from one point to another. */
function rod(a, b, r, n = 5) { const d = b.clone().sub(a); return new THREE.CylinderGeometry(r * 0.85, r, d.length(), n, 1).translate(0, d.length() / 2, 0).applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()))).translate(a.x, a.y, a.z); }
let plain = null;
const mat = () => (plain = plain || weatherize(std('#ffffff', { vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), 'std'));
const mesh = (parts, m) => { const o = new THREE.Mesh(painted(parts), m || mat()); o.castShadow = o.receiveShadow = true; return o; };
/** A thing whose look changes as it cooks: `raw` is the light its colours are seen in at first. */
const cooking = (parts, raw) => { const m = mat().clone(), o = mesh(parts, m), from = new THREE.Color(...raw), white = new THREE.Color(1, 1, 1); o.userData.cook = (k) => m.color.copy(from).lerp(white, k); o.userData.cook(0); return o; };

// (each about the middle of what you eat; the fish and the bread lie along z, as the stick does)
const fishParts = () => [
  [ball(1, 2).scale(0.052, 0.085, 0.19), (y) => (y > 0.72 ? '#7c4524' : y > 0.4 ? '#c4803e' : '#e7b878')],
  [new THREE.ConeGeometry(0.085, 0.12, 4, 1).scale(0.35, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.235), () => '#8a4f2a'],
  [new THREE.ConeGeometry(0.04, 0.1, 4, 1).scale(0.3, 1, 1).rotateX(0.7).translate(0, 0.092, -0.01), () => '#8a4f2a'],
  ...[-0.07, 0, 0.07].map((z) => [new THREE.TorusGeometry(1, 0.09, 3, 10).scale(0.05 * Math.sqrt(1 - (z / 0.19) ** 2), 0.083 * Math.sqrt(1 - (z / 0.19) ** 2), 0.06).translate(0, 0, z), () => '#4b2816']),
  ...[-1, 1].map((s) => [ball(0.012, 0).translate(s * 0.041, 0.022, -0.125), () => '#241a16']),
];
const breadParts = () => Array.from({ length: 7 }, (_, i) => [ball(0.052 - Math.abs(i - 3) * 0.005, 1).scale(1.12, 1, 0.72).rotateY(0.5).translate(Math.cos(i * 1.9) * 0.02, Math.sin(i * 1.9) * 0.02, (i - 3) * 0.052), (y) => (y > 0.62 ? '#a8602a' : y > 0.25 ? '#d08f48' : '#e6b87a')]);
const cakeParts = (x = 0, y = 0, z = 0) => [[new THREE.CylinderGeometry(0.062, 0.068, 0.034, 9, 1).translate(x, y, z), (q) => (q > 0.6 ? '#b98548' : '#96632f')], ...[0, 1, 2, 3].map((i) => [ball(0.011, 0).translate(x + Math.cos(i * 1.7) * 0.034, y + 0.018, z + Math.sin(i * 1.7) * 0.034), () => '#6d2f63'])];
const bottleParts = (k = 1) => [[ball(0.085 * k, 2).scale(1, 1.05, 1), (y) => (y > 0.75 ? '#c98458' : '#a96440')], [new THREE.CylinderGeometry(0.026 * k, 0.036 * k, 0.075 * k, 8).translate(0, 0.11 * k, 0), () => '#b87048'], [new THREE.CylinderGeometry(0.021 * k, 0.017 * k, 0.04 * k, 7).translate(0, 0.16 * k, 0), () => '#8a6a42'], [new THREE.TorusGeometry(0.083 * k, 0.009 * k, 4, 12).rotateX(Math.PI / 2).translate(0, 0.005, 0), () => '#d9caa4']];
const berryParts = () => [...Array.from({ length: 9 }, (_, i) => [ball(0.021, 1).translate(Math.cos(i * 2.4) * 0.026 * Math.sqrt(i / 3), 0.012 + 0.012 * ((i * 7) % 3), Math.sin(i * 2.4) * 0.026 * Math.sqrt(i / 3)), (y) => (y > 0.7 ? '#b85fa2' : i % 3 ? '#7d2f6c' : '#93326b')]), [new THREE.ConeGeometry(0.03, 0.07, 4).scale(1, 1, 0.25).rotateX(1.2).translate(0.03, 0.03, -0.03), () => '#5f8a45']];
const bowl = () => [[new THREE.SphereGeometry(0.095, 12, 6, 0, TAU, Math.PI / 2, Math.PI / 2), () => '#8a5c36'], [new THREE.TorusGeometry(0.094, 0.009, 4, 14).rotateX(Math.PI / 2), () => '#a87446'], [new THREE.CircleGeometry(0.086, 12).rotateX(-Math.PI / 2).translate(0, -0.016, 0), () => '#d9923c'],
  ...[0, 1, 2, 3, 4].map((i) => [ball(0.016, 0).translate(Math.cos(i * 2.1) * 0.045, -0.012, Math.sin(i * 2.1) * 0.045), () => ['#7da04a', '#e9d9b0', '#c4552a', '#e9d9b0', '#7da04a'][i]]), [rod(V(0.02, -0.02, 0), V(0.1, 0.085, 0.03), 0.007, 4), () => '#a87446']];

const pailParts = () => [[new THREE.CylinderGeometry(0.09, 0.07, 0.14, 10, 1, true), (y) => (y > 0.5 ? '#9a7146' : '#855d38')], [new THREE.CircleGeometry(0.07, 10).rotateX(Math.PI / 2).translate(0, -0.069, 0), () => '#6f4c2c'], ...[0.045, -0.035].map((y) => [new THREE.TorusGeometry(y > 0 ? 0.088 : 0.078, 0.006, 4, 12).rotateX(Math.PI / 2).translate(0, y, 0), () => '#4d4b50']), [new THREE.CircleGeometry(0.082, 10).rotateX(-Math.PI / 2).translate(0, 0.045, 0), () => '#9ed3e6']];

/** What you hold as you eat it: its middle at the origin. */
export function makeBite(id) {
  const g = new THREE.Group(), parts = id === 'cooked' ? [...fishParts(), [rod(V(0, 0, 0.16), V(0, -0.02, 0.42), 0.009, 4), () => '#7a5636']] : id === 'bread' ? breadParts() : id === 'soup' ? bowl() : id === 'berries' ? berryParts() : id === 'pail' ? pailParts() : id === 'flask' ? bottleParts() : cakeParts();
  const o = mesh(parts); if (id === 'cooked') { o.rotation.set(0, Math.PI / 2, 0); o.scale.setScalar(0.72); } else if (id === 'bread') { o.rotation.set(0, Math.PI / 2, 0); o.scale.setScalar(0.85); } g.add(o);
  return g;
}

/**
 * What stands at the fire while a dish cooks: `{ g, stick (is it held out on a stick), update(dt, k, hand, over) }`.
 * `g` belongs to the scene, its place is the middle of the fire on the ground. k: how far it is done, 0 to 1. For a stick, `hand` and `over` are where you hold it and where its end is.
 * `n`: how many are on; `toward`: which way you are from the fire (radians); `r`: how far out the fire's stones are.
 */
export function makeCooking(id, { n = 1, toward = 0, r = 0.6 } = {}) {
  const g = new THREE.Group(), stick = id === 'cooked' || id === 'bread', tx = Math.sin(toward), tz = Math.cos(toward); let food = null, wand = null, puffs = [], swing = null;
  if (stick) {
    wand = new THREE.Group(); const long = mesh([[rod(V(0, 0, 0), V(0, 0, 1), 0.012, 5), () => '#6f4e33']]); wand.add(long); wand.userData.long = long;
    food = new THREE.Group(); const parts = id === 'cooked' ? fishParts() : breadParts();
    for (let i = 0; i < Math.min(3, n); i++) { const f = cooking(parts, id === 'cooked' ? [0.62, 0.86, 1.25] : [1.5, 1.5, 1.5]); f.position.z = -i * (id === 'cooked' ? 0.36 : 0.4); f.rotation.z = id === 'cooked' ? 0.12 * (i - 1) : i; food.add(f); }
    wand.add(food); g.add(wand);
  } else if (id === 'soup' || id === 'snow') {
    // three poles tied together, and the pot on a chain between them
    const top = V(0, 1.5, 0), feet = [0, 1, 2].map((i) => { const a = toward + Math.PI / 3 + (i * TAU) / 3; return V(Math.sin(a) * (r + 0.28), -0.03, Math.cos(a) * (r + 0.28)); });
    g.add(mesh([...feet.map((f) => [rod(f, top.clone().add(f.clone().setY(0).multiplyScalar(-0.13)).add(V(0, 0.1, 0)), 0.021), () => '#76543a']), [new THREE.TorusGeometry(0.04, 0.014, 4, 9).rotateX(Math.PI / 2).translate(0, 1.47, 0), () => '#d9caa4']]));
    swing = new THREE.Group(); swing.position.y = 1.46; const hang = -0.72;
    swing.add(mesh([[rod(V(0, hang + 0.33, 0), V(0, 0, 0), 0.008, 4), () => '#3b3b42'], [new THREE.TorusGeometry(0.2, 0.009, 4, 12, Math.PI).translate(0, hang + 0.12, 0), () => '#3b3b42'],
      [new THREE.SphereGeometry(0.215, 14, 7, 0, TAU, Math.PI * 0.42, Math.PI * 0.58).scale(1, 0.92, 1).translate(0, hang + 0.05, 0), (y) => (y > 0.86 ? '#5a5a62' : '#2e2e34')], [new THREE.TorusGeometry(0.21, 0.014, 5, 16).rotateX(Math.PI / 2).translate(0, hang + 0.1, 0), () => '#55555e']]));
    food = cooking([[new THREE.CircleGeometry(0.2, 14).rotateX(-Math.PI / 2).translate(0, hang + 0.075, 0), () => (id === 'soup' ? '#d9923c' : '#8fb6c8')], ...(id === 'soup' ? [0, 1, 2, 3, 4, 5, 6] : []).map((i) => [ball(0.028, 0).translate(Math.cos(i * 2.4) * 0.05 * Math.sqrt(i + 1), hang + 0.082, Math.sin(i * 2.4) * 0.05 * Math.sqrt(i + 1)), () => ['#7da04a', '#ecdcb4', '#c4552a'][i % 3]])], id === 'soup' ? [0.75, 0.8, 0.8] : [1.7, 1.45, 1.35]);
    swing.add(food); g.add(swing);
    puffs = [0, 1, 2].map((i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#f4f1ec', transparent: true, opacity: 0, depthWrite: false })); s.userData.at = i / 3; g.add(s); return s; });
  } else {
    // a flat stone, half on the fire's ring, on your side of it
    const at = V(tx * (r - 0.02), 0.2, tz * (r - 0.02)); g.add(mesh([[new THREE.CylinderGeometry(0.27, 0.24, 0.07, 8).scale(1.15, 1, 0.9).rotateY(toward).translate(at.x, at.y, at.z), (y) => (y > 0.5 ? '#8c877e' : '#66625c')]]));
    const parts = []; for (let i = 0; i < Math.min(5, id === 'flask' ? n : n * 2); i++) { const a = i * 1.9 + 0.4, d = i ? 0.13 : 0, x = at.x + Math.sin(a) * d, z = at.z + Math.cos(a) * d; parts.push(...(id === 'flask' ? bottleParts().map(([q, c]) => [q.translate(x, at.y + 0.12, z), c]) : cakeParts(x, at.y + 0.055, z))); }
    food = cooking(parts, id === 'flask' ? [0.72, 0.78, 0.82] : [1.35, 1.35, 1.3]); g.add(food);
  }
  let t = 0; const cook = (k) => (food.userData.cook ? [food] : food.children).forEach((f) => f.userData.cook(k));
  return {
    g, stick,
    update(dt, k, hand, over) {
      t += dt; cook(k);
      if (wand && hand && over) { const a = g.worldToLocal(hand.clone()), b = g.worldToLocal(over.clone()), L = a.distanceTo(b); wand.position.copy(a); wand.lookAt(over); wand.userData.long.scale.set(1, 1, L); food.position.z = L - 0.06; food.rotation.z = Math.sin(t * 0.9) * 0.5 + k * 6; }
      if (swing) swing.rotation.set(Math.sin(t * 1.3) * 0.02, 0, Math.cos(t * 1.1) * 0.025);
      for (const s of puffs) { const q = (s.userData.at + t * 0.34) % 1; s.position.set(Math.sin(t + s.userData.at * 9) * 0.05, 0.86 + q * 0.95, Math.cos(t * 0.8 + s.userData.at * 7) * 0.05); s.scale.setScalar(lerp(0.22, 0.75, q)); s.material.opacity = 0.34 * Math.min(1, k * 3) * Math.sin(Math.PI * q); }
    },
    dispose() { g.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.isSprite) o.material.dispose(); }); },
  };
}
