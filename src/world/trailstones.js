// The stones of a mountain path (the owner, 2026-12-04: "make it like real, find how paths look on mountains"). Where a
// trail climbs steeply, steps: a slab laid across it at each rise of some 30 cm, half sunk in the ground, so the path
// goes up in a stair. Where it runs along a slope, with the ground falling away beside it, a line of edging stones on its
// downhill side, as a built path's edge is held up. Both from the trail and the land alone, so the seed fixes them;
// nothing of the land changes for them, and nothing is kept in the save.
//
// Drawn as two instanced meshes, filled for the trails near the camera and refilled when you have moved a way. You walk
// (and skate) over them: they block nothing.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { trailsNear, heightAt, riverNear, lakeAt } from '../core/shape.js';
import { std, weatherize } from '../core/materials.js';
import { hash } from '../core/math.js';

const REACH = 200, MAX_STEPS = 700, MAX_EDGE = 900, RISER = 0.3, STEEP = 0.2, DROP = 0.9;
let steps = null, edges = null, lastX = NaN, lastZ = NaN;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

function build() {
  // a step: a rough slab, wider than the path's middle, its edges a little worn; an edging stone: a rounded block
  const slab = new THREE.BoxGeometry(2.3, 0.22, 0.42, 3, 1, 1), pos = slab.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setY(i, y - (y > 0 ? 0.035 * Math.abs(x) / 1.15 : 0)); }
  slab.computeVertexNormals();
  const block = new THREE.DodecahedronGeometry(0.34, 0).scale(1, 0.55, 1); // (low and rounded: a kerb, not teeth)
  const mat = weatherize(std('#ffffff', { flatShading: true }), 'std');
  steps = new THREE.InstancedMesh(slab, mat, MAX_STEPS);
  edges = new THREE.InstancedMesh(block, mat, MAX_EDGE);
  for (const m of [steps, edges]) {
    m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.userData.pooledLandmark = true;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3);
    scene.add(m);
  }
}
const wet = (x, z) => { const q = riverNear(x, z); return (!!q && q.d < q.w / 2 + 2) || lakeAt(x, z).t(x, z) < 1.3; };
const grey = (k) => C.setRGB(0.52 + 0.12 * k, 0.5 + 0.11 * k, 0.46 + 0.1 * k);

/** Steps and edging stones for the trails near a spot: [{ kind, x, y, z, ry, s }]. */
export function trailStones(x, z, r = REACH) {
  const st = [], ed = [];
  for (const t of trailsNear(x, z, r)) {
    if (t.ring || t.len < 8) continue;
    let carry = 0, edgeAt = 0;
    for (let i = 0; i + 1 < t.px.length; i++) {
      const x0 = t.px[i], z0 = t.pz[i], x1 = t.px[i + 1], z1 = t.pz[i + 1], L = Math.hypot(x1 - x0, z1 - z0) || 1;
      if (Math.hypot(x0 - x, z0 - z) > r || wet(x0, z0)) { carry = 0; continue; }
      const h0 = heightAt(x0, z0), h1 = heightAt(x1, z1), grade = Math.abs(h1 - h0) / L, ry = Math.atan2(x1 - x0, z1 - z0);
      // steps: one at each rise of RISER, where the way is steep
      if (grade > STEEP) {
        carry += Math.abs(h1 - h0);
        while (carry >= RISER) {
          carry -= RISER;
          const u = 1 - carry / Math.max(Math.abs(h1 - h0), 1e-3), sx = x0 + (x1 - x0) * u, sz = z0 + (z1 - z0) * u;
          st.push({ x: sx, y: heightAt(sx, sz) - 0.09, z: sz, ry, k: hash(Math.round(sx * 3), Math.round(sz * 3)) });
        }
      } else carry = 0;
      // edging: where the ground beside the path falls away by more than DROP, a stone every 1.4 m on that side
      const nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
      for (let d = edgeAt; d < L; d += 1.4) {
        const px = x0 + (x1 - x0) * (d / L), pz = z0 + (z1 - z0) * (d / L), hp = heightAt(px, pz);
        for (const sd of [1, -1]) {
          const ex = px + nx * sd * 2.0, ez = pz + nz * sd * 2.0, fall = hp - heightAt(px + nx * sd * 3.6, pz + nz * sd * 3.6);
          if (fall > DROP) { const k = hash(Math.round(ex * 5), Math.round(ez * 5)); ed.push({ x: ex, y: heightAt(ex, ez) - 0.06, z: ez, ry: k * 6.28, k, s: 0.75 + k * 0.5 }); }
        }
        edgeAt = d + 1.4 - L;
      }
      if (edgeAt < 0) edgeAt = 0;
    }
  }
  return { steps: st, edges: ed };
}

/** Fill the stones for the trails about a spot (when moved a way, or `now`). */
export function updateTrailStones(x, z, now = false) {
  if (!now && Math.hypot(x - lastX, z - lastZ) < 40) return;
  lastX = x; lastZ = z;
  const T = trailStones(x, z), near = (a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z);
  if (!T.steps.length && !T.edges.length && !steps) return;
  if (!steps) build();
  const list = [[steps, T.steps.sort(near).slice(0, MAX_STEPS), (q) => S.set(1, 1, 0.9 + 0.3 * q.k)], [edges, T.edges.sort(near).slice(0, MAX_EDGE), (q) => S.set(q.s * 1.3, q.s * 0.8, q.s * 1.1)]];
  for (const [m, items, size] of list) {
    items.forEach((q, i) => {
      M.compose(P.set(q.x, q.y, q.z), Q.setFromEuler(E.set(0, q.ry, (q.k - 0.5) * 0.06)), size(q));
      m.setMatrixAt(i, M); m.setColorAt(i, grey(q.k));
    });
    m.count = items.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
/** For tests and the report: how many of each are drawn. */
export const trailStonesShown = () => ({ steps: steps ? steps.count : 0, edges: edges ? edges.count : 0 });
