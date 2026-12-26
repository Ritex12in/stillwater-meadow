// Lakes in the uplands (docs/beauty-and-discovery.md step 9): tarns, each a hollow in the high ground filled with
// water to the height of the lowest pass in its rim, as rain would fill it, and spilling over that pass in a small
// stream running downhill. Found from the land alone (so the same ones every time), drawn with the lakes' own water
// (frozen in snow country), each its own level: the lakes of the lowlands all lie at level 0 (core/shape.js), and
// these are drawn apart from them, so nothing that reads those lakes changes.
// The finding of them is the land's (core/shape.js tarnsNear). Full form: up to six round you out to 500 m, each with its outlet stream. Low: three out to 300 m, no streams.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { heightAt, lakeT, coldAt, snowOf, tarnsNear, TARN_GRID as GRID, TARN_N as N } from '../core/shape.js';
import { obstacles } from '../core/state.js';
import { tarnMaterial } from './water.js';
import { swift } from './aloft.js';
export { tarnsNear, tarnDepth } from '../core/shape.js';

/** The water's sheet: a square for each wet cell and each cell next to one (the land hides what reaches under it). */
function sheetGeo(t) {
  const P = [], grow = new Uint8Array(N * N);
  for (let o = 0; o < N * N; o++) if (t.wet[o]) { grow[o] = 1; const i = o % N; if (i > 0) grow[o - 1] = 1; if (i < N - 1) grow[o + 1] = 1; if (o >= N) grow[o - N] = 1; if (o < N * N - N) grow[o + N] = 1; }
  for (let o = 0; o < N * N; o++) if (grow[o]) {
    const i = o % N, j = (o - i) / N, ax = t.x0 + i * GRID, az = t.z0 + j * GRID, bx = ax + GRID, bz = az + GRID, y = t.level;
    P.push(ax, y, az, ax, y, bz, bx, y, bz, ax, y, az, bx, y, bz, bx, y, az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  return g;
}
/** The outlet: a narrow ribbon of water from the pass, down the steepest way, 60 m or until it levels out. */
function outletGeo(t) {
  const pts = []; let x = t.pass.x + Math.cos(t.pass.a) * 2, z = t.pass.z + Math.sin(t.pass.a) * 2, dx = Math.cos(t.pass.a), dz = Math.sin(t.pass.a);
  for (let s = 0; s < 30; s++) {
    pts.push([x, heightAt(x, z) + 0.06, z]);
    let bx = dx, bz = dz, bh = Infinity;
    for (let k = -2; k <= 2; k++) { const a = Math.atan2(dz, dx) + k * 0.35, ex = x + Math.cos(a) * 2, ez = z + Math.sin(a) * 2, h = heightAt(ex, ez); if (h < bh) { bh = h; bx = Math.cos(a); bz = Math.sin(a); } }
    if (bh > heightAt(x, z) - 0.02 || lakeT(x, z) < 1) break;
    dx = bx; dz = bz; x += dx * 2; z += dz * 2;
  }
  if (pts.length < 3) return null;
  const P = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, w = 0.55 + 0.25 * (i / pts.length), nx = -(bz - az) / l * w, nz = (bx - ax) / l * w;
    P.push(ax + nx, ay, az + nz, bx + nx, by, bz + nz, bx - nx, by, bz - nz, ax + nx, ay, az + nz, bx - nx, by, bz - nz, ax - nx, ay, az - nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  return g;
}
/** Stones in the water's way: circles over the deeper water, so you walk round a tarn, not through it. */
function blocksOf(t) {
  const out = [], STEP = 3;
  for (let j = 1; j < N - 1; j += STEP) for (let i = 1; i < N - 1; i += STEP) { const o = j * N + i; if (t.wet[o] && t.level - t.H[o] > 0.35) out.push({ x: t.x0 + (i + 0.5) * GRID, z: t.z0 + (j + 0.5) * GRID, r: GRID * STEP * 0.62, tarn: true }); }
  return out;
}

const shown = new Map(); // key (its id, and where on the plane it shows) -> { t, sheet, outlet, blocks }
const keyOf = (t) => t.id + '@' + Math.round(t.x) + ':' + Math.round(t.z);
let low = false, lastX = NaN, lastZ = NaN;
function show(t) {
  const frozen = snowOf(coldAt(t.x, t.z, t.level)) > 0.5 ? 1 : 0, mat = tarnMaterial(frozen);
  const sheet = new THREE.Mesh(sheetGeo(t), mat); sheet.frustumCulled = true; sheet.geometry.computeBoundingSphere(); sheet.renderOrder = 2; scene.add(sheet); // (after the ground, as all water: world/water.js)
  let outlet = null;
  if (!low && !frozen) { const g = outletGeo(t); if (g) { outlet = new THREE.Mesh(g, mat); outlet.geometry.computeBoundingSphere(); outlet.renderOrder = 2; scene.add(outlet); } }
  const blocks = blocksOf(t); obstacles.push(...blocks);
  shown.set(keyOf(t), { t, sheet, outlet, blocks, frozen });
}
function hide(id) {
  const s = shown.get(id);
  scene.remove(s.sheet); s.sheet.geometry.dispose(); s.sheet.material.dispose();
  if (s.outlet) { scene.remove(s.outlet); s.outlet.geometry.dispose(); }
  for (const b of s.blocks) { const i = obstacles.indexOf(b); if (i >= 0) obstacles.splice(i, 1); }
  shown.delete(id);
}
/** Once a frame (cheap unless you have walked 40 m): the tarns round you shown, those left behind let go. */
export function updateTarns(x, z, force = false) {
  if (!force && (swift() || Math.hypot(x - lastX, z - lastZ) < 40)) return;
  lastX = x; lastZ = z;
  const want = tarnsNear(x, z, low ? 300 : 500).slice(0, low ? 3 : 6), ids = new Set(want.map(keyOf));
  for (const id of [...shown.keys()]) if (!ids.has(id)) hide(id);
  for (const t of want) if (!shown.has(keyOf(t))) show(t);
}
/** The Low form (fewer, nearer, no outlet streams): from the graphics level. */
export function setTarnsLow(v) {
  if (v === low) return;
  low = v;
  for (const id of [...shown.keys()]) hide(id);
  updateTarns(lastX, lastZ, true);
}
/** For tests: the tarns shown, each with its level, floor, area, outlet and ice. */
export const tarnsView = () => [...shown.values()].map((s) => ({ id: s.t.id, x: s.t.x, z: s.t.z, level: s.t.level, floor: s.t.floor, area: s.t.area, outlet: !!s.outlet, frozen: s.frozen, blocks: s.blocks.length }));
