// Footprints in the snow (docs/beauty-and-discovery.md step 1; the owner's winter bridge and snowy lookout pictures), and on the sand of a beach or a desert (S1):
// soft prints left behind you as you walk where it lies, left and right by turns, fading over 40 seconds. A pool
// of flat ovals, drawn as one instanced mesh; 60 on the full form, 30 on Low.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { heightAt } from '../core/shape.js';

const MAX = 60, LIFE = 40, STRIDE = 0.42;
let mesh = null, cap = MAX, next = 0, side = 1, lastX = NaN, lastZ = NaN, made = 0;
const prints = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

/** Make the pool (once): a soft blue-grey oval, darker toward its middle. */
export function buildFootprints() {
  const g = new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const r = Math.hypot(g.attributes.position.getX(i), g.attributes.position.getZ(i)) * 2, v = 0.55 + r * 0.4; col.set([v * 0.86, v * 0.9, v], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  mesh = new THREE.InstancedMesh(g, mat, MAX);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  for (let i = 0; i < MAX; i++) prints.push({ x: 0, z: 0, y: 0, ry: 0, age: LIFE + 1 });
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
      p.x = px; p.z = pz; p.y = heightAt(px, pz) + 0.02; p.ry = ry; p.age = 0; p.sand = sand; side = -side; next = (next + 1) % cap; made++;
    }
  }
  let n = 0;
  for (let i = 0; i < cap; i++) {
    const p = prints[i];
    p.age += dt;
    if (p.age > LIFE) continue;
    const fade = 1 - p.age / LIFE;
    M.compose(P.set(p.x, p.y, p.z), Q.setFromEuler(E.set(0, p.ry, 0)), S.set(0.16, 1, 0.28));
    mesh.setMatrixAt(n, M); mesh.setColorAt(n, C.copy(p.sand ? SAND : SNOW).lerp(p.sand ? SAND_OUT : WHITE_ISH, 1 - fade));
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
}
const C = new THREE.Color(), SNOW = new THREE.Color(1, 1, 1), WHITE_ISH = new THREE.Color(1.6, 1.6, 1.6), SAND = new THREE.Color(0.86, 0.68, 0.4), SAND_OUT = new THREE.Color(1.3, 1.06, 0.68); // (an old print goes back to the colour of the snow or the sand round it)
/** For tests: how many prints lie behind you, and how many were ever made. */
export const footprintsView = () => ({ shown: mesh ? mesh.count : 0, made });
