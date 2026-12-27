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
import { trailsNear, heightAt, riverNear, lakeAt, biomesAt, snowOf, snowCold, coldAt, moistAt } from '../core/shape.js';
import { std, weatherize } from '../core/materials.js';
import { clamp } from '../core/math.js';
import { lot, angAt } from '../core/fold.js';
import { aloft } from './aloft.js';

const REACH = 200, MAX_STEPS = 700, MAX_EDGE = 900, RISER = 0.3, STEEP = 0.2, DROP = 0.9, HALF = 1.15, STANDS = 0.3, SHEER = 1.9; // (HALF: half the length of a step; STANDS: how far an end of one may stand out of the ground, m; SHEER: no steps where the hill is steeper than this, 62°)
let steps = null, edges = null, kerb = [], lastX = NaN, lastZ = NaN; // (kerb: the edging stones that lie there now)
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

function build() {
  // a step: a rough slab, wider than the path's middle, hewn: no edge of it quite straight, its top a little worn; an edging stone: a rounded block
  const slab = new THREE.BoxGeometry(2.3, 0.34, 1, 5, 1, 2), pos = slab.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), end = Math.abs(x) > 1.14, edge = Math.abs(z) > 0.49, r = (n) => { const v = Math.sin(Math.round(x * 50) * 12.99 + Math.round(z * 50) * 78.2 + n * 37.7) * 43758.5; return v - Math.floor(v); }; // (the same for all corners that meet in one spot, so it stays shut)
    pos.setXYZ(i, x + (end ? -Math.sign(x) * 0.13 * r(1) : (r(1) - 0.5) * 0.12), y > 0 ? y - 0.035 * Math.abs(x) / 1.15 - (edge || end ? 0.035 * r(2) : 0) : y - 0.45, edge ? z - Math.sign(z) * (0.09 * r(3) + (end ? 0.08 : 0)) : z); // (deep enough that none of it hangs in the air where the ground falls away under it)
  }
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
/** Is the ground sand (the desert, a beach) or snow? */
const soft = (x, z, h) => { const B = biomesAt(x, z, h); return Math.max(B.desert * (1 - Math.min(1, Math.max(0, (h - 55) / 55))), B.beach) > 0.5 || snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))) > 0.5; };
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
      if (grade > STEEP && !soft(x0, z0, h0)) { // (none on sand or snow: there the board's jet carries you, features/journey.js)
        carry += Math.abs(h1 - h0);
        while (carry >= RISER) {
          carry -= RISER;
          const u = 1 - carry / Math.max(Math.abs(h1 - h0), 1e-3), sx = x0 + (x1 - x0) * u, sz = z0 + (z1 - z0) * u;
          // (laid by the slope of the hill, not by the trail: its long side level along the hillside, its back in the ground, its front out of it by the same all along. Laid across the trail, those of a way that runs slantwise up a steep side
          //  stood out at one end and were under the ground at the other: a player saw a row of knives. So a slanting way goes up like bricks set in the hill, each a little higher and further along)
          const gx = (heightAt(sx + 0.8, sz) - heightAt(sx - 0.8, sz)) / 1.6, gz = (heightAt(sx, sz + 0.8) - heightAt(sx, sz - 0.8)) / 1.6, G = Math.hypot(gx, gz); if (G > SHEER) continue;
          const up = G > 0.15 ? Math.atan2(gx, gz) : ry + (h1 < h0 ? Math.PI : 0), along = G > 0.15 ? Math.sqrt(Math.max(0, 1 - ((gx * (x1 - x0) + gz * (z1 - z0)) / G / L) ** 2)) : 0; // (along: how far the trail runs along the hillside, 0 straight up it … 1 level)
          const ax = Math.cos(up), az = -Math.sin(up), hr = heightAt(sx + ax * 1.1, sz + az * 1.1), hl = heightAt(sx - ax * 1.1, sz - az * 1.1), lean = clamp(Math.atan2(hr - hl, 2.2) * 0.7, -0.2, 0.2), y = heightAt(sx, sz) - 0.13, rise = Math.tan(lean);
          // (and it reaches to either side only as far as the ground carries it)
          const reach = (side, h) => {
            const far = y + 0.17 + rise * 1.1 * side - h; if (far <= STANDS) return HALF;
            const mid = y + 0.17 + rise * 0.55 * side - heightAt(sx + ax * 0.55 * side, sz + az * 0.55 * side); return mid <= STANDS ? 0.55 + 0.55 * (STANDS - mid) / (far - mid) : 0.55 * (STANDS - 0.04) / (mid - 0.04);
          };
          const r = reach(1, hr), l = reach(-1, hl), w = (l + r) / 2 / HALF, off = (r - l) / 2, k = lot(sx, sz, 3), turn = k * 7 % 1 > 0.5; if (w < 0.36) continue;
          // (as deep as the tread to the next step; deeper where the way runs along the hill, for there its depth is the width of the way; never so deep that its front hangs in the air. Every second one lies the other way round, so they are not all one stone)
          const d = clamp(RISER / Math.max(G, STEEP) * 0.96 + 0.4 * along, 0.5, Math.max(0.5, Math.min(1.6, 1.1 / G)));
          st.push({ x: sx + ax * off, y: y + rise * off, z: sz + az * off, ry: turn ? up + Math.PI : up, k, d, lean: turn ? -lean : lean, w });
        }
      } else carry = 0;
      // edging: where the ground beside the path falls away by more than DROP, a stone every 1.4 m on that side
      const nx = -(z1 - z0) / L, nz = (x1 - x0) / L;
      for (let d = edgeAt; d < L - 1e-6; d += 1.4) { // (one that falls on the very end belongs to the next length, however the numbers are rounded)
        const px = x0 + (x1 - x0) * (d / L), pz = z0 + (z1 - z0) * (d / L), hp = heightAt(px, pz);
        for (const sd of [1, -1]) {
          const ex = px + nx * sd * 2.0, ez = pz + nz * sd * 2.0, fall = hp - heightAt(px + nx * sd * 3.6, pz + nz * sd * 3.6);
          if (fall > DROP) { const k = lot(ex, ez, 5); ed.push({ x: ex, y: heightAt(ex, ez) - 0.06, z: ez, ry: k * 6.28 - angAt(ex, ez), k, s: 0.75 + k * 0.5 }); }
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
  if (!now && (aloft() || Math.hypot(x - lastX, z - lastZ) < 40)) return;
  lastX = x; lastZ = z;
  const T = trailStones(x, z), near = (a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z);
  kerb = T.edges; if (!T.steps.length && !T.edges.length && !steps) return;
  if (!steps) build();
  const list = [[steps, T.steps.sort(near).slice(0, MAX_STEPS), (q) => S.set((0.95 + 0.1 * q.k) * q.w, 1, q.d)], [edges, T.edges.sort(near).slice(0, MAX_EDGE), (q) => S.set(q.s * 1.3, q.s * 0.8, q.s * 1.1)]];
  for (const [m, items, size] of list) {
    items.forEach((q, i) => {
      M.compose(P.set(q.x, q.y, q.z), Q.setFromEuler(E.set(0, q.ry, (q.lean || 0) + (q.k - 0.5) * 0.06)), size(q));
      m.setMatrixAt(i, M); m.setColorAt(i, grey(q.k));
    });
    m.count = items.length; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
}
/** The edging stones within `r` metres of a spot: { x, y, z, s } each (features/gather.js: pieces can be broken off them). */
export const kerbNear = (x, z, r) => kerb.filter((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < r * r);
/** For tests and the report: how many of each are drawn. */
export const trailStonesShown = () => ({ steps: steps ? steps.count : 0, edges: edges ? edges.count : 0 });
