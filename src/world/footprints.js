// Footprints in the snow (docs/beauty-and-discovery.md step 1; the owner's winter bridge and snowy lookout pictures), and on the sand of a beach or a desert (S1):
// soft prints left behind you as you walk where it lies, left and right by turns, fading over 40 seconds. A pool
// of flat soles, drawn as one instanced mesh; 60 on the full form, 30 on Low.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { heightAt } from '../core/shape.js';

const MAX = 60, LIFE = 40, STRIDE = 0.42;
let mesh = null, cap = MAX, next = 0, side = 1, lastX = NaN, lastZ = NaN, made = 0;
const prints = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Make the pool (once): the print of a shoe, sole and heel, deepest in its middle and soft at its rim. */
export function buildFootprints() {
  const pos = [], colour = [], N = 14;
  for (const [cz, rx, rz, narrow] of [[0.17, 0.42, 0.31, 0.12], [-0.33, 0.33, 0.17, 0]]) { // (sole and heel: 1 wide and 1 long in all)
    const at = (i, k) => { const a = (i / N) * Math.PI * 2, s = Math.cos(a); return [Math.sin(a) * rx * k * (1 + narrow * s), 0, cz + s * rz * k]; }, put = (p, alpha) => { pos.push(...p); colour.push(1, 1, 1, alpha); };
    for (let i = 0; i < N; i++) {
      put([0, 0, cz], 1); put(at(i, 0.62), 0.92); put(at(i + 1, 0.62), 0.92);
      put(at(i, 0.62), 0.92); put(at(i, 1), 0); put(at(i + 1, 1), 0); put(at(i, 0.62), 0.92); put(at(i + 1, 1), 0); put(at(i + 1, 0.62), 0.92);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  mesh = new THREE.InstancedMesh(g, mat, MAX);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  for (let i = 0; i < MAX; i++) prints.push({ x: 0, z: 0, y: 0, q: new THREE.Quaternion(), age: LIFE + 1 });
}
/** Low keeps half as many. */
export function setFootprintsLow(low) { cap = low ? MAX / 2 : MAX; }
/** Once a frame: `who` is the walker (x, z, rot), `snowy` whether snow lies where they are, `moving` whether they walk on foot, `sandAt(x, z)` whether a spot is bare sand (asked once a stride). */
export function updateFootprints(dt, who, snowy, moving, sandAt) {
  if (!mesh) return;
  if (moving && !(Math.hypot(who.x - lastX, who.z - lastZ) < STRIDE)) {
    const sand = !snowy && !!sandAt && sandAt(who.x, who.z);
    const dx = who.x - lastX, dz = who.z - lastZ, ok = Number.isFinite(dx) && Math.hypot(dx, dz) < 3;
    lastX = who.x; lastZ = who.z;
    if (ok && (snowy || sand)) {
      const ry = Math.atan2(dx, dz), px = who.x + Math.cos(ry) * 0.1 * side, pz = who.z - Math.sin(ry) * 0.1 * side, p = prints[next % cap];
      p.x = px; p.z = pz; p.y = heightAt(px, pz) + 0.02; p.age = 0; p.sand = sand;
      N.set(heightAt(px - 0.15, pz) - heightAt(px + 0.15, pz), 0.3, heightAt(px, pz - 0.15) - heightAt(px, pz + 0.15)).normalize(); // (along the slope)
      p.q.setFromUnitVectors(UP, N).multiply(Q.setFromAxisAngle(UP, ry));
      side = -side; next = (next + 1) % cap; made++;
    }
  }
  let n = 0;
  for (let i = 0; i < cap; i++) {
    const p = prints[i];
    p.age += dt;
    if (p.age > LIFE) continue;
    const fade = 1 - p.age / LIFE;
    M.compose(P.set(p.x, p.y, p.z), p.q, S.set(0.15, 1, 0.27));
    mesh.setMatrixAt(n, M); mesh.setColorAt(n, C.copy(p.sand ? SAND : SNOW).lerp(p.sand ? SAND_OUT : WHITE_ISH, 1 - fade));
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
}
const C = new THREE.Color(), SNOW = new THREE.Color(0.52, 0.62, 0.82), WHITE_ISH = new THREE.Color(1.1, 1.14, 1.22), SAND = new THREE.Color(0.6, 0.45, 0.25), SAND_OUT = new THREE.Color(1.0, 0.82, 0.52); // (an old print goes back to the colour of the snow or the sand round it)
/** For tests: how many prints lie behind you, and how many were ever made. */
export const footprintsView = () => ({ shown: mesh ? mesh.count : 0, made });
