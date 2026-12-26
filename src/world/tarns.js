// Lakes in the uplands (docs/beauty-and-discovery.md step 9): tarns, each a hollow in the high ground filled with
// water to the height of the lowest pass in its rim, as rain would fill it, and spilling over that pass in a small
// stream running downhill (where that would drown a trail or a building, or be too wide, it stands lower and has no stream). Found from the land alone (so the same ones every time), drawn with the lakes' own water
// (frozen in snow country), each its own level: the lakes of the lowlands all lie at level 0 (core/shape.js), and
// these are drawn apart from them, so nothing that reads those lakes changes.
// The finding of them is the land's (core/shape.js tarnsNear). Full form: up to six round you out to 500 m, each with its outlet stream. Low: three out to 300 m, no streams.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { height, heightAt, lakeT, trailDist, coldAt, snowOf, tarnsNear, TARN_GRID as GRID, TARN_N as N } from '../core/shape.js';
import { obstacles } from '../core/state.js';
import { tarnMaterial } from './water.js';
import { swift } from './aloft.js';
import { CELL } from './tilefill.js';
export { tarnsNear, tarnDepth } from '../core/shape.js';

/**
 * The water's sheet: cut along the shore, in the squares between the middles of four cells. Of each, the corners that are wet, and between a wet one and a dry one the spot where the
 * ground comes up to the water, and half a metre on, so that the land covers its edge (drawn by whole cells it hung out over the slope beyond the pass, with corners).
 */
function sheetGeo(t) {
  const P = [], w = t.wet, H = t.H, y = t.level, C = [[0, 0], [0, 1], [1, 1], [1, 0]], shore = (p, q) => Math.min(1, (y - H[p]) / Math.max(0.02, H[q] - H[p]) + 0.2); // (from a wet one to a dry one)
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const o = j * N + i, n = w[o] + w[o + N] + w[o + N + 1] + w[o + 1], ax = t.x0 + (i + 0.5) * GRID, az = t.z0 + (j + 0.5) * GRID, bx = ax + GRID, bz = az + GRID; if (!n) continue;
    if (n === 4) { P.push(ax, y, az, ax, y, bz, bx, y, bz, ax, y, az, bx, y, bz, bx, y, az); continue; }
    const k = [o, o + N, o + N + 1, o + 1], of = [];
    for (let a = 0; a < 4; a++) { const b = (a + 1) % 4, p = k[a], q = k[b]; if (w[p]) of.push(C[a]); if (w[p] !== w[q]) { const u = w[p] ? shore(p, q) : 1 - shore(q, p); of.push([C[a][0] + (C[b][0] - C[a][0]) * u, C[a][1] + (C[b][1] - C[a][1]) * u]); } }
    for (let a = 1; a < of.length - 1; a++) for (const [u, v] of [of[0], of[a], of[a + 1]]) P.push(ax + u * GRID, y, az + v * GRID);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  return g;
}
/** The ground as it is drawn a little way off, in squares of 2.4 m: in a hollow it lies over the true one, and water laid on that was seen in pieces. */
function drawnAt(x, z) {
  const c = 2 * CELL, i = Math.floor(x / c), j = Math.floor(z / c), u = x / c - i, v = z / c - j, h = (a, b) => height((i + a) * c, (j + b) * c), p = h(1, 0), q = h(0, 1);
  return u + v < 1 ? h(0, 0) * (1 - u - v) + p * u + q * v : h(1, 1) * (u + v - 1) + p * (1 - v) + q * (1 - u);
}
/** The outlet: a narrow ribbon of water, out of the lake, over its pass and on down along the lowest ground, 60 m or until it levels out, where it seeps away. Null if the water does not stand at a pass, or a trail lies in its way at once. */
function outletGeo(t) {
  if (!t.full) return null; const n = t.way.length / 2, q = Array.from({ length: n }, (_, i) => [t.way[2 * i], t.way[2 * i + 1]]), pts = [];
  for (let k = 0; k < 2; k++) for (let i = 1, [ax, az] = q[0]; i < n - 1; i++) { const [x, z] = q[i]; q[i] = [(ax + 2 * x + q[i + 1][0]) / 4, (az + 2 * z + q[i + 1][1]) / 4]; ax = x; az = z; } // (the way goes from cell to cell of a grid: rounded)
  // (and beyond the lake's own grid down the steepest way)
  for (let [x, z] = q[n - 1], a = Math.atan2(z - q[n - 2][1], x - q[n - 2][0]), k = 0; k < 24; k++) {
    let low = heightAt(x, z) - 0.02, to = null; for (let j = -3; j <= 3; j++) { const b = a + j * 0.35, h = heightAt(x + Math.cos(b) * 2.5, z + Math.sin(b) * 2.5); if (h < low) { low = h; to = b; } }
    if (to === null) break; a = to; x += Math.cos(a) * 2.5; z += Math.sin(a) * 2.5; q.push([x, z]);
  }
  for (let i = 0, y = t.level + 0.03, l = 0; i < q.length && l < 60; i++) {
    const [x, z] = q[i], h = heightAt(x, z); if (i) l += Math.hypot(x - q[i - 1][0], z - q[i - 1][1]);
    if (i > 1) { if (h > y + 0.1 || lakeT(x, z) < 1 || trailDist(x, z) < 3) break; y = Math.min(y, h + 0.06); }
    pts.push([x, Math.max(y, h + 0.05), z]);
  }
  if (pts.length < 4) return null;
  const P = [], last = pts.length - 1, wide = (i) => (0.6 + 0.25 * i / last) * Math.min(1, 0.12 + (last - i) / 3);
  const edge = (i, s) => { const [ax, , az] = pts[Math.max(0, i - 1)], [bx, , bz] = pts[Math.min(last, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, w = wide(i) * s, [x, y, z] = pts[i], X = x - (bz - az) / l * w, Z = z + (bx - ax) / l * w; return [X, Math.max(y, drawnAt(X, Z) + 0.06), Z]; };
  const L = pts.map((_, i) => edge(i, 1)), R = pts.map((_, i) => edge(i, -1)); for (let i = 0; i < last; i++) P.push(...L[i], ...L[i + 1], ...R[i + 1], ...L[i], ...R[i + 1], ...R[i]);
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
export const tarnsView = () => [...shown.values()].map((s) => ({ id: s.t.id, x: s.t.x, z: s.t.z, level: s.t.level, floor: s.t.floor, area: s.t.area, full: s.t.full, outlet: !!s.outlet, frozen: s.frozen, blocks: s.blocks.length }));
