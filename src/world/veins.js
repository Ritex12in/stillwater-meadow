// What lies in the ground for you to dig (docs/around-the-world.md, sections 3 and 4): veins of ore, banks of clay, seeps of oil,
// vents of sulphur, dunes of glass sand, stands of flax and grain, rubber trees, blocks of clean ice and caves of crystal. Few, and easy to know
// from afar; each where its good is at home (core/lodes.js), 40 to 80 units in it, and gone for good once it is taken (systems/taken.js).
//
// The land is ruled into cells of 210 m, and a cell has one vein or none. The seed and the land alone say what and where: on ground you can walk to,
// beside a trail if one runs through, clear of the water, of all that is built and of other things to come upon. Trees, boulders and small plants keep
// off it (`underVein`, which world/wilds.js asks).
import { clamp } from '../core/math.js';
import { cellOf, streamOf, cellCache } from '../core/fold.js';
import { goodsOf } from '../core/lodes.js';
import { nearWaking, height, lakeAt, lakesNear, riversNear, riverNear, clearingAt, siteAt, heartAt, gladeAt, trailDist, seaAt } from '../core/shape.js';

/** The side of a vein's cell (m), how far within it a vein keeps, how many spots are tried, and how much of all that could be there is there where the land holds many things. */
export const VEIN_CELL = 210;
const EDGE = 14, TRIES = 26, MOST = 0.72, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

/**
 * The kinds. `name`: what the thing in the land is called; `r`: the ground it takes (m); `often`: how many cells in a hundred have one, in the country it is at home in; `steep`: the steepest it
 * may stand (rise over run, across it); `lean`: 0 it stands upright .. 1 it lies along the ground; `face`: what its front looks to; `hill`: it would rather stand on a slope;
 * `level`: it lies level, whatever the ground does; `tall`: how high it stands (m: where its glint and the count go); `door`: how far before its middle you stand to get at it (m), where it has one side only that you want.
 */
export const VEINS = {
  iron: { name: 'An iron vein', looks: 'beds of rusty red stone', r: 3.0, often: 0.27, steep: 0.34, lean: 0.8, tall: 1.9 },
  coal: { name: 'A seam of coal', looks: 'a black band in a grassy bank', r: 3.0, often: 0.27, steep: 0.4, lean: 0.8, tall: 1.8, face: 'down' },
  oil: { name: 'An oil seep', looks: 'a black pool that bubbles', r: 3.1, often: 0.24, steep: 0.12, lean: 0, tall: 0.8, level: true },
  copper: { name: 'A copper vein', looks: 'green knobs on grey rock', r: 2.8, often: 0.27, steep: 0.62, lean: 0.55, tall: 2.0, face: 'down' },
  titanium: { name: 'A titanium vein', looks: 'tall slabs of steel-blue stone', r: 2.7, often: 0.27, steep: 0.72, lean: 0.5, tall: 3.2, face: 'down' },
  sulphur: { name: 'A sulphur vent', looks: 'yellow crystals round a hole that smokes', r: 2.7, often: 0.32, steep: 0.42, lean: 0.8, tall: 1.4 },
  obsidian: { name: 'Black glass', looks: 'black blades that shine, set like a fan', r: 2.4, often: 0.32, steep: 0.62, lean: 0.55, tall: 2.6 },
  sand: { name: 'Glass sand', looks: 'a pale dune with ripples on it', r: 4.2, often: 0.24, steep: 0.3, lean: 1, tall: 1.3 },
  clay: { name: 'A clay bank', looks: 'red and blue-grey lumps in a bank by the water', r: 3.0, often: 0.62, steep: 0.62, lean: 0.55, tall: 1.2, face: 'water' },
  bauxite: { name: 'Red earth', looks: 'a low hill of red earth with pale pebbles in it', r: 3.4, often: 0.26, steep: 0.36, lean: 0.9, tall: 1.6 },
  rubber: { name: 'Rubber trees', looks: 'three pale trunks close together, a cup tied to each', r: 3.2, often: 0.26, steep: 0.36, lean: 0.35, tall: 7.4 },
  grain: { name: 'Wild grain', looks: 'a golden stand, as high as your chest', r: 3.7, often: 0.24, steep: 0.24, lean: 1, tall: 1.2 },
  flax: { name: 'Wild flax', looks: 'thin stalks with sky-blue flowers', r: 3.3, often: 0.24, steep: 0.24, lean: 1, tall: 0.9 },
  ice: { name: 'Clean ice', looks: 'clear blue blocks, heaved up out of the snow', r: 2.9, often: 0.26, steep: 0.34, lean: 0.8, tall: 1.9 },
  crystal: { name: 'A crystal cave', looks: 'an arch of rock with violet crystals growing out of it', r: 4.1, often: 0.3, steep: 0.75, lean: 0.25, tall: 4.3, face: 'down', hill: true, door: 3.7 },
};
/** Every good that lies in veins. */
export const VEIN_GOODS = Object.keys(VEINS);

const cells = cellCache(VEIN_CELL, 6000, 1500);
/** The vein of a cell, or null: `{ id, good, x, z, y, r, all (units in it at first), ry (which way it faces), s, nx, nz (how it leans), bed (how the ground lies under it), seed, cx, cz }`. The same answer every time, however you came there. */
export function veinOf(cx, cz) { const known = cells.get(cx, cz); return known !== undefined ? known : cells.set(cx, cz, findVein(cx, cz)); }
/** Has a cell been worked out? (That takes a millisecond or two: world/veinview.js does it a cell a frame.) */
export const veinKnown = (cx, cz) => cells.get(cx, cz) !== undefined;

const rich = {};
function findVein(cx, cz) {
  const c = cellOf(cx, cz, VEIN_CELL), R = streamOf(c, 201), mid = c.at(0.5, 0.5);
  const byWater = R(), roll = R(), units = R(), turn = R(), size = R(), seed = Math.floor(R() * 1e6), g = goodsOf(mid.x, mid.z, rich);
  if (!g) return null; // (at sea)
  // clay lies at the water: so first, is there a bank of it here?
  if (byWater < VEINS.clay.often * smooth(0.15, 0.6, g.clay)) { const s = bankIn(c, mid, streamOf(c, 202)); if (s) return setDown(c, cx, cz, 'clay', s, units, turn, size, seed); }
  const list = []; let sum = 0;
  for (const good of VEIN_GOODS) { if (good === 'clay') continue; const w = VEINS[good].often * smooth(0.15, 0.7, g[good]); if (w > 0.004) { list.push([good, w]); sum += w; } }
  let left = roll / Math.min(1, MOST / (sum || 1)), good = null;
  for (const [id, w] of list) if ((left -= w) < 0) { good = id; break; }
  if (!good) return null;
  const K = VEINS[good], D = streamOf(c, 203), spots = [];
  for (let k = 0; k < TRIES; k++) {
    const u = (EDGE + D() * (VEIN_CELL - 2 * EDGE)) / VEIN_CELL, v = (EDGE + D() * (VEIN_CELL - 2 * EDGE)) / VEIN_CELL, own = D(), { x, z } = c.at(u, v), td = trailDist(x, z);
    if (td < K.r + 4 || !clearOf(x, z, K.r)) continue;
    const h = height(x, z); if (h < 0.8 || (h < 2.4 && seaAt(x, z) > 0)) continue;
    spots.push({ x, z, h, score: (td < 50 ? 1 - td / 90 : 0.3) + own * 0.35 });
  }
  if (K.hill) for (const s of spots) s.score += Math.min(0.6, lieAt(s.x, s.z, K.r).steep) * 1.2;
  spots.sort((a, b) => b.score - a.score);
  for (const s of spots) { const lie = lieAt(s.x, s.z, K.r); if (lie.steep < K.steep && lie.bump < 0.3 + K.r * 0.16 && dryAbout(s.x, s.z, K.r, c.ang)) return setDown(c, cx, cz, good, s, units, turn, size, seed); }
  return null;
}
/** Is a spot clear of everything that has a place of its own? */
const clearOf = (x, z, r) => !nearWaking(x, z) && !clearingAt(x, z) && !siteAt(x, z, r + 14) && !heartAt(x, z, 10) && !gladeAt(x, z);
/** How the ground lies across `r` metres either way: which way it falls, how steep it is, and how uneven (m). */
function lieAt(x, z, r) {
  const a = height(x + r, z), b = height(x - r, z), c = height(x, z + r), d = height(x, z - r), h = height(x, z);
  return { nx: (b - a) / (2 * r), nz: (d - c) / (2 * r), steep: Math.hypot(b - a, d - c) / (2 * r), bump: Math.max(Math.abs((a + b) / 2 - h), Math.abs((c + d) / 2 - h)), h };
}
/** No water, no trail and nothing built under its edges either. */
function dryAbout(x, z, r, ang) { // (ang: how the face lies turned here, so that the same six spots are asked whichever way round it is seen)
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + ang, px = x + Math.cos(a) * (r + 0.8), pz = z + Math.sin(a) * (r + 0.8); if (clearingAt(px, pz) || lakeAt(px, pz).t(px, pz) < 1.22) return false; }
  return true;
}
/** A spot for a bank of clay in a cell: just above the water of a lake or a river, facing it. */
function bankIn(c, mid, R) {
  const half = VEIN_CELL / 2, inside = (x, z) => Math.abs(x - mid.x) < half - EDGE && Math.abs(z - mid.z) < half - EDGE, spots = [], K = VEINS.clay;
  const add = (x, z, wx, wz) => { const own = R(); if (inside(x, z)) spots.push({ x, z, ry: Math.atan2(wx - x, wz - z), own }); };
  for (const L of lakesNear(mid.x, mid.z, half * 1.5).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (L.t(mid.x, mid.z) > 1 + (half * 1.5) / L.R0) continue;
    for (let k = 0; k < 24; k++) { const a = ((k + R()) / 24) * TAU + (L.ang || 0), r = L.r(a), p = L.point(a, 1 + 2.9 / r), q = L.point(a, 0.6); add(p.x, p.z, q.x, q.z); }
  }
  for (const r of riversNear(mid.x, mid.z, half * 1.5).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    for (let i = 2; i < r.n - 3; i += 6) { const side = R() < 0.5 ? -1 : 1, dx = r.x[i + 1] - r.x[i - 1], dz = r.z[i + 1] - r.z[i - 1], l = Math.hypot(dx, dz) || 1, far = r.w[i] / 2 + 2.9; add(r.x[i] - (dz / l) * far * side, r.z[i] + (dx / l) * far * side, r.x[i], r.z[i]); }
  }
  spots.sort((a, b) => a.own - b.own);
  let asked = 0;
  for (const s of spots) {
    if (++asked > 14) break;
    const { x, z } = s, td = trailDist(x, z); if (td < K.r + 3.2 || nearWaking(x, z) || siteAt(x, z, K.r + 14) || heartAt(x, z, 10) || gladeAt(x, z)) continue;
    const L = lakeAt(x, z); if (L.settled && (L.path(x, z) > 0.02 || clearingAt(x, z))) continue;
    if (L.t(x, z) < 1.01) continue; const rv = riverNear(x, z); if (rv && rv.d < rv.w / 2 + 1.9) continue; // (its own water in front of it, but not another's under it)
    const h = height(x, z), lie = lieAt(x, z, 2); if (h < 0.3 || lie.steep > K.steep || (seaAt(x, z) > 0 && h < 1)) continue;
    // (you must be able to come to it from behind: the ground there is no cliff and no water)
    const bx = x - Math.sin(s.ry) * (K.r + 2.5), bz = z - Math.cos(s.ry) * (K.r + 2.5); if (Math.abs(height(bx, bz) - h) > 3 || lakeAt(bx, bz).t(bx, bz) < 1.02) continue;
    return Object.assign(s, { h });
  }
  return null;
}
function setDown(c, cx, cz, good, { x, z, h, ry }, units, turn, size, seed) {
  const K = VEINS[good], lie = lieAt(x, z, K.r * 0.8);
  if (ry === undefined) ry = K.face === 'down' && lie.steep > 0.06 ? Math.atan2(lie.nx, lie.nz) + (turn - 0.5) * 0.5 : turn * TAU + c.yaw;
  const s = 0.94 + size * 0.14;
  if (K.level) for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; h = Math.max(h, height(x + Math.cos(a) * K.r * 0.66, z + Math.sin(a) * K.r * 0.66)); } // (what lies level stands on the highest ground under it)
  const v = { id: 'v' + c.id, good, x, z, y: h, ry, s, r: K.r * s, all: 40 + 2 * Math.floor(units * 21), nx: lie.nx * K.lean, nz: lie.nz * K.lean, steep: lie.steep, seed, cx, cz };
  v.bed = bedOf(v, K.r * 0.85); return v;
}
/**
 * How the ground under a vein departs from the plane it leans with, in its own frame: `[a, b, c, d, k]`, for a height of `a x + b z + c (x² - z²) + d 2xz + k (x² + z²)` at (x, z).
 * Asked at eight points round it; world/veinview.js lays its foot and its pieces by this, so that no edge of it hangs in the air.
 */
function bedOf(v, q) {
  const l = Math.hypot(v.nx, 1, v.nz), n = { x: v.nx / l, y: 1 / l, z: v.nz / l }, s = Math.hypot(n.x, n.z), kx = s > 1e-6 ? n.z / s : 0, kz = s > 1e-6 ? -n.x / s : 0, cr = Math.cos(v.ry), sr = Math.sin(v.ry), bed = [0, 0, 0, 0, 0];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, lx = Math.cos(a) * q, lz = Math.sin(a) * q, px = lx * cr + lz * sr, pz = lz * cr - lx * sr, along = (kx * px + kz * pz) * (1 - n.y); // (turned to its front, then tipped with the ground)
    const off = ((height(v.x + (px * n.y + kx * along) * v.s, v.z + (pz * n.y + kz * along) * v.s) - v.y + (n.x * px + n.z * pz) * v.s) * n.y) / v.s;
    bed[0] += (off * Math.cos(a)) / (4 * q); bed[1] += (off * Math.sin(a)) / (4 * q); bed[2] += (off * Math.cos(2 * a)) / (4 * q * q); bed[3] += (off * Math.sin(2 * a)) / (4 * q * q); bed[4] += off / (8 * q * q);
  }
  return bed;
}

/** The veins within `r` metres of a spot, nearest first. */
export function veinsNear(x, z, r) {
  const out = [];
  for (let cz = Math.floor((z - r) / VEIN_CELL); cz <= Math.floor((z + r) / VEIN_CELL); cz++) for (let cx = Math.floor((x - r) / VEIN_CELL); cx <= Math.floor((x + r) / VEIN_CELL); cx++) { const v = veinOf(cx, cz); if (v && (v.x - x) ** 2 + (v.z - z) ** 2 < r * r) out.push(v); }
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}
/** Is a spot on a vein's ground (and `pad` metres about it)? Asked of every tree and plant, so quick; a vein keeps well within its own cell, so only that one is looked at. */
export function underVein(x, z, pad = 1.2) { const v = veinOf(Math.floor(x / VEIN_CELL), Math.floor(z / VEIN_CELL)); return !!v && (v.x - x) ** 2 + (v.z - z) ** 2 < (v.r + pad) ** 2; }
/** Where you go to get at a vein, `{ x, z }`: before the mouth of a cave, else to its middle. `v`: the vein, or what is kept of it (`x`, `z`). */
export function doorOf(v) {
  const q = v.ry === undefined ? veinOf(Math.floor(v.x / VEIN_CELL), Math.floor(v.z / VEIN_CELL)) : v, out = q ? VEINS[q.good].door : 0;
  return out ? { x: q.x + Math.sin(q.ry) * out * q.s, z: q.z + Math.cos(q.ry) * out * q.s } : { x: v.x, z: v.z };
}
/** The nearest vein of a good, looking `rings` cells about (5 is a kilometre), or null. `ok(v)`: which will do. */
export function nearestVein(x, z, good, rings = 5, ok = () => true) {
  const c0 = Math.floor(x / VEIN_CELL), d0 = Math.floor(z / VEIN_CELL); let best = null, bd = Infinity;
  for (let n = 0; n <= rings; n++) {
    if (best && bd < (n - 1) * VEIN_CELL) break;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i += Math.abs(j) === n || !n ? 1 : 2 * n) { const v = veinOf(c0 + i, d0 + j); if (!v || (good && v.good !== good) || !ok(v)) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < bd) { bd = d; best = v; } }
  }
  return best;
}
