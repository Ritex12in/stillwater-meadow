// Footprints in the snow (docs/beauty-and-discovery.md step 1; the owner's winter bridge and snowy lookout pictures), and on the sand of a beach or a desert (S1): soft prints
// left behind by you and your friend where it lies, left and right by turns, as far apart as each really steps. They fade after a minute; falling snow fills them sooner, and with the snow they are
// gone. A pool of flat soles in one draw, that darkens what it lies on and has no light of its own: so a print is a print in sun and shade, by day and by night, on whatever white the snow has. 110
// of them, 50 on Low. (Until 2026-12-27 there were two kinds of prints over each other, the second one square and grey: features/foley.js.)
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { clamp, smooth } from '../core/math.js';
import { heightAt } from '../core/shape.js';

const MAX = 110, LIFE = 75, SANDY = 45 /* s: in the sand they run in sooner */;
let mesh = null, cap = MAX, next = 0, made = 0;
const prints = [], walkers = new Map(), sun = { value: new THREE.Vector2() };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(0.15, 1, 0.27), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** What a print leaves of the light where it is deepest: of the snow's a clear blue, of the sand's a damp brown. */
const SNOW = new THREE.Color(0.63, 0.735, 0.91), SAND = new THREE.Color(0.7, 0.6, 0.46);

/** Make the pool (once): the print of a shoe, sole and heel, deepest in its middle and soft at its rim. */
export function buildFootprints() {
  const pos = [], deep = [], n = 14;
  for (const [cz, rx, rz, narrow] of [[0.17, 0.42, 0.31, 0.12], [-0.33, 0.33, 0.17, 0]]) { // (sole and heel: 1 wide and 1 long in all)
    const at = (i, k) => { const a = (i / n) * Math.PI * 2, s = Math.cos(a); return [Math.sin(a) * rx * k * (1 + narrow * s), 0, cz + s * rz * k]; }, put = (p, d) => { pos.push(...p); deep.push(d); };
    for (let i = 0; i < n; i++) {
      put([0, 0, cz], 1); put(at(i, 0.62), 0.92); put(at(i + 1, 0.62), 0.92);
      put(at(i, 0.62), 0.92); put(at(i, 1), 0); put(at(i + 1, 1), 0); put(at(i, 0.62), 0.92); put(at(i + 1, 1), 0); put(at(i + 1, 0.62), 0.92);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(deep, 1));
  g.setAttribute('aFresh', new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSun: sun }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.MultiplyBlending, side: THREE.DoubleSide,
    vertexShader: `attribute float aDeep, aFresh; uniform vec2 uSun; varying float vDark; varying vec3 vTint;
      void main() {
        // (the rim toward the sun throws its shade into the hollow; the far side of it lies in the light: all the more the lower the sun stands)
        vec3 out3 = mat3(instanceMatrix) * position; vDark = aDeep * aFresh * clamp(0.82 + dot(out3.xz, uSun), 0.2, 1.0); vTint = instanceColor;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: 'varying float vDark; varying vec3 vTint; void main() { gl_FragColor = vec4(mix(vec3(1.0), vTint, clamp(vDark, 0.0, 1.0)), 1.0); }',
  });
  mesh = new THREE.InstancedMesh(g, mat, MAX); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  for (let i = 0; i < MAX; i++) prints.push({ x: 0, z: 0, y: 0, q: new THREE.Quaternion(), age: 1 });
}
/** Low keeps half as many. */
export function setFootprintsLow(low) { cap = low ? 50 : MAX; }
/** A step is as long as you are fast: 45 cm at a stroll, over a metre at a run. */
const stride = (v) => clamp(0.25 + v * 0.16, 0.42, 1.15);
/**
 * Once a frame. `who`: who walks, `[{ at: { x, z }, on: () => do they walk on foot on the ground just now? }]` (asked once a stride); `snow`: does snow lie here?; `sandAt(x, z)`: is a spot bare sand (asked
 * once a stride); `falls`: how hard it snows (0..1); `to`: the way to the sun.
 */
export function updateFootprints(dt, who, snow, sandAt, falls = 0, to = null) {
  if (!mesh) return;
  if (to) { const flat = Math.hypot(to.x, to.z) || 1, low = to.y > 0.02 ? smooth(0.9, 0.12, to.y) : 0; sun.value.set(to.x / flat, to.z / flat).multiplyScalar(4.5 * low); }
  for (const w of who) {
    let me = walkers.get(w.at); if (!me) walkers.set(w.at, me = { x: w.at.x, z: w.at.z, px: w.at.x, pz: w.at.z, v: 0, side: 1 });
    const step = Math.hypot(w.at.x - me.px, w.at.z - me.pz); me.px = w.at.x; me.pz = w.at.z; if (step > 2) { me.x = w.at.x; me.z = w.at.z; me.v = 0; continue; } // (set down somewhere else)
    if (dt > 0) me.v += (step / dt - me.v) * Math.min(1, dt * 8); const dx = w.at.x - me.x, dz = w.at.z - me.z; if (Math.hypot(dx, dz) < stride(me.v)) continue;
    me.x = w.at.x; me.z = w.at.z; me.side = -me.side; if (!w.on()) continue; const sand = !snow && !!sandAt && sandAt(w.at.x, w.at.z); if (!snow && !sand) continue;
    const ry = Math.atan2(dx, dz), x = w.at.x + Math.cos(ry) * 0.1 * me.side, z = w.at.z - Math.sin(ry) * 0.1 * me.side, p = prints[next % cap];
    N.set(heightAt(x - 0.15, z) - heightAt(x + 0.15, z), 0.3, heightAt(x, z - 0.15) - heightAt(x, z + 0.15)).normalize(); // (along the slope)
    p.x = x; p.z = z; p.y = heightAt(x, z) + 0.02; p.age = 0; p.sand = sand; p.q.setFromUnitVectors(UP, N).multiply(Q.setFromAxisAngle(UP, ry)); next = (next + 1) % cap; made++;
  }
  const fresh = mesh.geometry.attributes.aFresh; let n = 0;
  for (let i = 0; i < cap; i++) {
    const p = prints[i]; if (p.age >= 1) continue;
    p.age += dt / (p.sand ? SANDY : LIFE) * (p.sand ? 1 : (snow ? 1 : 6) + 4 * falls); if (p.age >= 1) continue; // (they go with the snow, and falling snow fills them)
    mesh.setMatrixAt(n, M.compose(P.set(p.x, p.y, p.z), p.q, S)); mesh.setColorAt(n, p.sand ? SAND : SNOW); fresh.setX(n, 1 - smooth(0.35, 1, p.age)); n++;
  }
  mesh.count = n; if (!n) return;
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; fresh.needsUpdate = true;
}
/** For tests: how many prints lie behind you, and how many were ever made. */
export const footprintsView = () => ({ shown: mesh ? mesh.count : 0, made });
