// The ground, without an edge. It is drawn as square tiles in a quadtree round the camera: fine
// tiles (a vertex every 1.2 m) where you are, and tiles twice as wide at each step outward, so the
// same number of triangles covers the meadow at your feet and a mountain range two kilometres
// off. Every tile is the same grid of vertices, filled in from the land's formula (core/shape.js),
// so any tile can be made at any time and always comes out the same.
//
// Tiles are made a little at a time (a few milliseconds a frame), nearest first; a coarse tile
// stays on show until the finer ones that replace it are all ready, and the other way round, so
// there is never a hole. Finished tiles go back into a pool to be refilled, so walking for hours
// uses no more memory than standing still. Each tile hangs a skirt down from its edges to hide the
// hairline gaps where a fine tile meets a coarse one.
//
// With the assets loaded the ground is textured: hand-painted grass, soil, sand and rock blended
// by per-vertex weights (sand by a lake, soil on the path, rock on steep and high ground), sampled
// in world space at two scales so the tiling doesn't show. Without them it falls back to painted
// vertex colours. Either way broad patches of colour vary across the land.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { mulberry32 } from '../core/math.js';
import { onRefold, touchedBox } from '../core/fold.js';
import { SEASON_GLSL, NOISE_GLSL, seasonU, shadeWayU } from '../core/year.js';
import { quality } from '../systems/quality.js';
import { wxU, neonU } from '../core/materials.js';
import { heartSeat, heartLayout, setGroundSampler, sitesNear, SNOW_DRY } from '../core/shape.js';
import { TREES_END, ALL_TUNDRA } from '../core/measures.js';
import { weatherize, camU, farCasters } from '../core/materials.js';
import { askAll } from '../core/ahead.js';
import { world } from '../core/state.js';
import { kit } from '../core/assets.js';
import { sandTexture } from './sandtex.js';
import { rockTexture } from './rocktex.js';
import { waterU } from './water.js';
import { setLand, horizon } from '../core/bend.js';
import { TILE_N, CELL, V, GRID, KIN, KIN_STEP, TURNED_KIN, LEVELS, SPLIT, tileSize, keyOf, tilesAbout, EDGE_OF, tileArrays, fillTile } from './tilefill.js';
import { startLandWorker, landWorkerReady, inHand, askTile, takeFirst, hasFirst, firstDue, mine, dropFirst, fitFirst, landLearnt, landNews } from './landahead.js';
import { air, noteAir, noAir, aloft } from './aloft.js';
import { treeShadeU } from './treeshade.js';

/**
 * Shared with the seasons and the sky: how much of the meadow is in flower, how far into autumn
 * (0..1), and how much of the ordinary haze the far ground takes (below 1 the distant hills and
 * mountains show through as pale shapes; 1 in fog, when they are lost). `woods`: how far off the last
 * trees are drawn (m), and how much of a wood's colour the land takes nearer than that (world/farwoods.js).
 * `mix`: over how much of the way from one size of a far picture to the next both are drawn (groundDetail's laidFar; little on Low).
 * `high`: how much of a view from the air this is, 0 to 1 (world/aloft.js). `flowers`: how far out the field flowers are drawn one by one (m; world/grassfield.js). `grass`: from where to where (m) the ground stops being the floor under blades of grass.
 */
export const groundU = { bloom: { value: 1 }, autumn: { value: 0 }, woods: { value: new THREE.Vector3(235, 1, 235) }, mix: { value: 0.5 }, high: { value: 0 }, flowers: { value: 0 }, grass: { value: new THREE.Vector2(18, 75) }, dug: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, earth: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) } }; // (dug, earth: what lies in the ground near you, world/veinview.js: x, z, how far its ground reaches, 1: it fades; the colour of its earth and how much of it, none: bare rock)

// ── the grid every tile shares ──
// (the numbers of a tile, and how it is filled: world/tilefill.js)
export { TILE_N, CELL, tileSize, rockAmt } from './tilefill.js';
const HIGHEST = 6;                                     // (seen from high up, two sizes more than the LEVELS on foot: 1.8 and 3.7 km)
const tileIndex = (() => {
  const idx = [];
  for (let j = 0; j < TILE_N; j++) for (let i = 0; i < TILE_N; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; idx.push(a, c, b, c, d, b); }
  // skirts: a strip hanging from each edge (both windings, so it shows from either side)
  EDGE_OF.forEach((at, e) => { for (let k = 0; k < TILE_N; k++) { const a = at(k), b = at(k + 1), sa = GRID + e * V + k, sb = sa + 1; idx.push(a, b, sa, b, sb, sa, a, sa, b, b, sa, sb); } });
  return new THREE.BufferAttribute(new Uint16Array(idx), 1);
})();

// What the ground casts its shadow with: without the skirts at the tiles' borders. A sun a few degrees up grazes the snow, and a wall three metres deep whose top lies level with the ground behind it
// put the first metres behind each border in shade, more than half of the light gone within a step: a line across the land as straight as a ruler. (The skirt's lower corners are drawn at its upper ones.)
const castMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
castMat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec3 grove;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tif ( grove.y < - 999.0 ) transformed.y -= grove.y + 1000.0;'); };
castMat.customProgramCacheKey = () => 'groundcast';
let groundMat = null, textured = false, clearBed = false; // (clearBed: setGroundClear)

// ── tiles ──
const tiles = new Map(), pool = [], queue = [], fine = new Map();
const fineKey = (ix, iz) => (ix + 32768) * 65536 + (iz + 32768);
let frameNo = 0, camX = 0, camZ = 0, job = null, shown = new Set(), madeTotal = 0, partsMade = 0;

function tileAt(lv, ix, iz) {
  const k = keyOf(lv, ix, iz);
  let t = tiles.get(k);
  if (!t) { t = { lv, ix, iz, key: k, part: null, built: false, queued: false, used: frameNo }; tiles.set(k, t); }
  return t;
}
const kidsOf = (t) => [tileAt(t.lv - 1, t.ix * 2, t.iz * 2), tileAt(t.lv - 1, t.ix * 2 + 1, t.iz * 2), tileAt(t.lv - 1, t.ix * 2, t.iz * 2 + 1), tileAt(t.lv - 1, t.ix * 2 + 1, t.iz * 2 + 1)];
const kidsMade = (t) => (t.lv === 0 ? [] : [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => tiles.get(keyOf(t.lv - 1, t.ix * 2 + a, t.iz * 2 + b))).filter(Boolean));
/**
 * How near a tile's square comes to the camera (0 inside it): now, or on its way through the next moments, where that is fast; and from high up it is no nearer than
 * the land under you. So the ground is ready, and as fine as it need be, where you are about to be.
 */
let far = 0, low = 0, quick = 0, wayX = 0, wayZ = 0; // (far: how high over the land; low: the finest tiles made at this speed; quick: metres ahead that count)
const near2 = (x0, z0, s, x, z) => { const dx = Math.max(x0 - x, 0, x - x0 - s), dz = Math.max(z0 - z, 0, z - z0 - s); return dx * dx + dz * dz; };
function away(t) {
  const s = tileSize(t.lv), x0 = t.ix * s, z0 = t.iz * s; let d = near2(x0, z0, s, camX, camZ);
  if (quick) for (let i = 1; i < 5; i++) d = Math.min(d, near2(x0, z0, s, camX + wayX * quick * i / 4, camZ + wayZ * quick * i / 4));
  return Math.sqrt(d + far * far);
}
const wantsSplit = (t) => t.lv > low && away(t) < SPLIT * tileSize(t.lv);
/** Is this tile's square fully drawable, by itself or by finer tiles? */
function covered(t) {
  if (t.built) return true;
  const ks = kidsMade(t);
  return ks.length === 4 && ks.every(covered);
}
function request(t, bare = false) { if (bare) t.bare = frameNo; if (!t.built && !t.queued) { t.queued = true; queue.push(t); } }
/** Ask for the tiles that should end up on show under this one. */
function requestLeaves(t) {
  t.used = frameNo;
  if (wantsSplit(t)) kidsOf(t).forEach(requestLeaves); else request(t);
}
/** Show whatever is ready under a tile that isn't itself. */
function showReady(t) {
  t.used = frameNo;
  if (t.built) { shown.add(t); return; }
  kidsMade(t).forEach(showReady);
}
function select(t) {
  t.used = frameNo;
  if (wantsSplit(t)) {
    const ks = kidsOf(t);
    if (ks.every(covered)) { ks.forEach(select); return; }
    if (quick && !t.built) request(t, true); // (at speed, first one coarse tile that covers it all: a hole is worse than a plain hill)
    ks.forEach(requestLeaves);
  } else request(t, quick > 0 && !kidsMade(t).length);
  showReady(t);
}

/** A set of buffers and a mesh for one tile, new or from the pool. (`filled`: these buffers, with a tile in them already.) */
function takePart(filled = null) {
  const p = filled ? null : pool.pop();
  if (p) return p;
  partsMade++;
  const geo = new THREE.BufferGeometry(), part = Object.assign({ geo }, filled || tileArrays(textured));
  geo.setAttribute('position', new THREE.BufferAttribute(part.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(part.nrm, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(part.col, 3));
  geo.setAttribute('clime', new THREE.BufferAttribute(part.clm, 3));
  geo.setAttribute('yearly', new THREE.BufferAttribute(part.yr, 2)); // (each spot's year: how much it moves it, and which half-year: core/shape.js yearAt)
  geo.setAttribute('field', new THREE.BufferAttribute(part.fld, 4, true)); // (how much of a field of flowers, and its colour, times that: core/fields.js. Its number would turn into another flower's half way to the next field)
  geo.setAttribute('look', new THREE.BufferAttribute(part.look, 4));
  geo.setAttribute('grove', new THREE.BufferAttribute(part.grv, 3)); // (how much of a blossom grove: its petals lie on the ground; how sheer; how thickly trees stand) // (the biomes here: desert, swamp, enchanted, volcanic: core/biome.js)
  if (textured) geo.setAttribute('splat', new THREE.BufferAttribute(part.spl, 4));
  geo.setIndex(tileIndex);
  geo.boundingSphere = new THREE.Sphere();
  part.mesh = new THREE.Mesh(geo, groundMat); part.mesh.customDepthMaterial = castMat;
  part.mesh.receiveShadow = true;
  farCasters.add(part.mesh); // (it casts in the near shadow map only: world/lights.js)
  part.mesh.visible = false;
  part.mesh.matrixAutoUpdate = false;
  scene.add(part.mesh);
  return part;
}

/** Fill a tile's buffers from the land's formula, here on the page. A generator: it yields every few rows so the work can be spread over frames. (One of the first may have been made beside the page.) */
function* fill(t) {
  const made = takeFirst(t.key), part = takePart(made && made.part); t.plain = trackless(t); if (!made) mine(t.key);
  put(t, part, made || (yield* fillTile(part, t.lv, t.ix, t.iz, t.plain)));
}
/** Many kilometres off, or where one flies past in no time, a tile is laid without its trails: they take most of the time. */
const trackless = (t) => t.lv >= LEVELS;
/** A tile's buffers are filled (`end`: its lowest and highest ground, how far its skirt hangs): it can be shown. */
function put(t, part, { lo, hi, drop }) {
  const { geo, mesh, h } = part, s = tileSize(t.lv); let sum = 0; for (let i = 0; i < GRID; i++) if (h[i] > 0) sum += h[i];
  for (const name in geo.attributes) geo.attributes[name].needsUpdate = true;
  geo.boundingSphere.center.set(s / 2, (lo - drop + hi) / 2, s / 2);
  geo.boundingSphere.radius = Math.hypot(s / 2, s / 2, (hi - lo + drop) / 2); geo.boundingSphere.top = hi; // (top: so that a square behind the horizon is left out, core/bend.js)
  mesh.position.set(t.ix * s, 0, t.iz * s);
  mesh.updateMatrix();
  mesh.castShadow = mesh.userData.castsNear = t.lv <= 1;   // only the ground near you is inside the shadow square. (The next size too: where the finer tiles were not ready yet, or toward a low sun, a tile that cast lay beside one that did not, and along their border the snow was cut into light and shade by a ruler)
  t.part = part; t.built = true; t.queued = false; t.mean = sum / GRID;
  if (t.lv === 0) fine.set(fineKey(t.ix, t.iz), t);
  madeTotal++;
  if (t.old) release(t); // (the sheet was refolded there while it was being made)
}
/** Hand a tile to the worker (world/landahead.js): its buffers go there empty and come back filled. */
const NAMES = { pos: 'position', nrm: 'normal', col: 'color', clm: 'clime', yr: 'yearly', fld: 'field', look: 'look', grv: 'grove', spl: 'splat' }, out = new Set();
function handOver(t) {
  const part = takePart(), arrays = { h: part.h, kin: part.kin, trn: part.trn }; for (const k in NAMES) if (part[k]) arrays[k] = part[k];
  const turn = t.turn = {}; out.add(t); t.plain = trackless(t);
  askTile(t.lv, t.ix, t.iz, arrays, t.plain, (q) => {
    const back = q ? q.part : tileArrays(textured); for (const k in back) { part[k] = back[k]; if (NAMES[k] && back[k]) part.geo.attributes[NAMES[k]].array = back[k]; }
    if (t.turn !== turn) { pool.push(part); return; } // (it was wanted at once in the meantime, and made here: takeBack)
    t.turn = null; out.delete(t); if (q) put(t, part, q); else { pool.push(part); t.queued = false; }
  });
}
/** What the worker has in hand is wanted now: it is made here instead, and what comes back later is let go. */
function takeBack() { out.forEach((t) => { t.turn = null; queue.push(t); }); out.clear(); }

function release(t) {
  if (t.part) { t.part.mesh.visible = false; pool.push(t.part); t.part = null; }
  if (t.lv === 0) fine.delete(fineKey(t.ix, t.iz));
  t.built = t.old = false;
  tiles.delete(t.key);
}
// Where the plane comes to show another face of the ball (beyond the sea at a corner, or on the far side of the world), its ground is laid anew.
onRefold((changed) => tiles.forEach((t) => { const s = tileSize(t.lv); if (touchedBox(changed, t.ix * s, t.iz * s, (t.ix + 1) * s, (t.iz + 1) * s, 100)) { if ((job && job.of === t) || out.has(t)) t.old = true; else if (!t.queued) release(t); } }));

/** How far the land is drawn (the view distance setting, systems/quality.js): 0 near (the second-largest tiles, 3 x 3), 1 (the largest, 3 x 3), 2 far (the largest, 5 x 5). */
/** Once a frame: choose which tiles are on show round (x, z), and queue the ones still to be made. `seen`: what the picture looks at; how fast that goes is how fast you go (world/aloft.js). */
// Where a heart's falls leave its lip (the nearest heart's, within 600 m): the ground's shader wets the rock by them.
const fallsU = { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] };
const shadeU = { value: new THREE.Vector3() }; // (where the nearest heart's old cherry stands: the ground is in its shade, whatever the hour)
let fallsX = NaN, fallsZ = NaN;
function fallsNear(x, z) {
  if (Math.hypot(x - fallsX, z - fallsZ) < 60) return;
  fallsX = x; fallsZ = z;
  const s = sitesNear(x, z, 600, 'heart').sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0], L = s ? heartLayout(s) : null, ps = L ? [L.fall, ...L.sides] : [];
  fallsU.value.forEach((v, i) => (ps[i] ? v.set(ps[i].x, ps[i].z, 1) : v.set(0, 0, 0)));
  if (s) { const q = heartSeat(s).cherry; shadeU.value.set(q.x, q.z, 1); } else shadeU.value.set(0, 0, 0);
}
/** How high the land lies about you, the sea as 0: the ground on show, by its area, the nearer the more. (Where the sky's horizon is depends on it: core/bend.js.) */
function landAbout(now) { let a = 0, s = 0; shown.forEach((t) => { const w = tileSize(t.lv) ** 2 / (1 + (away(t) / 700) ** 2); a += w; s += w * t.mean; }); if (a) setLand(s / a, now); }
export function updateGround(x, z, seen = null) {
  fallsNear(x, z);
  frameNo++; camX = x; camZ = z;
  if (Math.hypot(camera.position.x - x, camera.position.z - z) < 1) {
    // (how high: over the land under the picture, or under what it looks at, whichever is higher. On the brink of a cliff the camera hangs over the drop, and you stand in the grass)
    const by = seen || camera.position; noteAir(by.x, camera.position.y, by.z, Math.max(landUnder(x, z), landUnder(by.x, by.z)));
  } else noAir();
  groundU.high.value = air.high;
  // (on foot, and in anything slow and low, this changes nothing: as fine as ever, by how far off it is)
  far = Math.max(0, air.over - 14); quick = air.v > 14 ? Math.min(1400, air.v * 2.6) : 0; wayX = air.fx; wayZ = air.fz; low = 0; while (low < 3 && tileSize(low) < air.v * 0.8) low++;
  const next = new Set(), was = shown;
  shown = next;
  const reach = quality.opts.view === undefined ? 1 : quality.opts.view, top = reach === 0 ? LEVELS - 2 : LEVELS - 1, n = reach === 2 ? 2 : 1, s = tileSize(top), rx = Math.floor(x / s), rz = Math.floor(z / s); ends = s * n;
  if (air.over < 45 && air.v < 40) { wide = 0; for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) select(tileAt(top, rx + dx, rz + dz)); } else {
    // from high up you see much further: as far as the horizon, or to where the haze closes
    wide = Math.min([2600, 4300, 5600][reach], Math.max(tileSize(top) * (n + 0.5), horizon(air.over) * 1.08 + 300)); const S = tileSize(HIGHEST), k = Math.ceil((wide + quick) / S);
    for (let dz = -k; dz <= k; dz++) for (let dx = -k; dx <= k; dx++) { const ix = Math.floor(x / S) + dx, iz = Math.floor(z / S) + dz; if (near2(ix * S, iz * S, S, x + wayX * quick * 0.5, z + wayZ * quick * 0.5) < (wide + quick * 0.5) ** 2) select(tileAt(HIGHEST, ix, iz)); }
  }
  was.forEach((t) => { if (!next.has(t) && t.part) t.part.mesh.visible = false; });
  // (drawn after all that stands on it, the nearest tile first: its pixels are the dearest in the picture, and what is hidden by grass, trees or
  // a nearer hill is then never worked out. three draws in the order the shaders were made, which put the ground first. Then the water, then the sky)
  next.forEach((t) => { t.part.mesh.visible = true; t.part.mesh.renderOrder = 1 + away(t) / 1e4; });
  if (frameNo % 20 === 0) landAbout();
  // tiles nobody has asked about for a while go back to the pool (not the one being made)
  if (frameNo % 30 === 0) tiles.forEach((t) => { if (t.used < frameNo - 90 && !t.queued) release(t); });
}

/** How far the ground reaches just now, where that is further than from the ground (m; else 0): the camera must see as far. */
export const landReach = () => wide;
/** How far out there is sure to be land in the picture just now (m): the haze has to have closed by then (core/atmosphere.js clearAir). */
export const landEnd = () => wide || ends;
let wide = 0, ends = 900; const eye = new THREE.Vector3();
/** Of two tiles still to be made: how much it matters. The larger in the picture first; what is bare before what would only be finer; what is behind you last. */
function matters(t) {
  const s = tileSize(t.lv), x = (t.ix + 0.5) * s - camX, z = (t.iz + 0.5) * s - camZ, behind = x * eye.x + z * eye.z < -s * 0.7;
  return s / Math.max(s * 0.2, away(t)) * (t.bare >= frameNo - 2 ? 6 : 1) * (behind ? 0.2 : 1);
}
/** Spend up to `ms` milliseconds making queued tiles, nearest first. Returns how many are still to do. */
export function pumpGround(ms) {
  const until = performance.now() + ms;
  if (ms === Infinity) { if (out.size) takeBack(); } else if (landWorkerReady()) {
    // the worker makes them, while the picture goes on: two in its hands, so that it never waits
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].used < frameNo - 2 || !tiles.has(queue[i].key)) { queue[i].queued = false; queue.splice(i, 1); }
    if (inHand() < 2 && queue.length) {
      camera.getWorldDirection(eye);
      while (inHand() < 2 && queue.length) { let best = 0, bw = -Infinity; queue.forEach((t, i) => { const w = matters(t); if (w > bw) { bw = w; best = i; } }); handOver(queue.splice(best, 1)[0]); }
    }
    if (!job) return queue.length + out.size;
  }
  for (;;) {
    if (!job) {
      if (ms !== Infinity && landWorkerReady()) return queue.length + out.size;
      // drop requests nobody wants any more, then take the nearest
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].used < frameNo - 2 || !tiles.has(queue[i].key)) { queue[i].queued = false; queue.splice(i, 1); }
      if (!queue.length) return 0;
      let best = 0, bd = Infinity;
      queue.forEach((t, i) => { const d = away(t) + t.lv * 0.01; if (d < bd) { bd = d; best = i; } });
      const t = queue.splice(best, 1)[0];
      job = fill(t); job.of = t;
    }
    for (;;) {
      if (job.next().done) { job = null; break; }
      if (performance.now() >= until) return queue.length + 1;
    }
    if (performance.now() >= until) return queue.length + (job ? 1 : 0);
  }
}

/**
 * The first ground is made beside the page, from the nearest tile outward, since there is a planet (world/landahead.js). What is set on it reads its height off the finest
 * tiles alone (sample), so the start waits for these, and the others go on coming while the page builds the rest. This waits for some of them (asked for by then, updateGround);
 * from the far end of the list the page makes them too, until the two meet.
 */
async function firstTiles(list) {
  for (let left; (left = list.filter((q) => firstDue(q.key))).length;) {
    if (left.length < 2 || !landLearnt()) { await landNews(); continue; }
    const { key } = left[left.length - 1], i = queue.indexOf(tiles.get(key)); if (i < 0) mine(key); else makeNow(queue.splice(i, 1)[0]);
    await new Promise((done) => setTimeout(done)); // (what has come meanwhile is heard)
  }
}
const makeNow = (t) => { for (const it = fill(t); !it.next().done;); };
/** Lay out what is made already of the tiles wanted about (x, z). */
function layFirst(x, z) { updateGround(x, z); for (const t of queue.filter((q) => hasFirst(q.key))) { queue.splice(queue.indexOf(t), 1); makeNow(t); } updateGround(x, z); }
/** Wait until the ground about (x, z) is made, most of it beside the page: settleGround then finds it all there. */
export async function groundComes(x, z) {
  layFirst(x, z); await firstTiles(tilesAbout(x, z)); layFirst(x, z); dropFirst(); if (!landWorkerReady()) return;
  for (const t of queue.splice(0).sort((a, b) => away(a) - away(b))) handOver(t);
  while (out.size && landWorkerReady()) await landNews();
}

/** Make everything wanted round (x, z) right now (at load, and after being moved a long way). */
export function settleGround(x, z) {
  for (let i = 0; i < 12; i++) {
    updateGround(x, z);
    if (!pumpGround(Infinity) && i) break;
  }
  updateGround(x, z); landAbout(true);
}

/** How high the land lies under a spot, by the finest tile made there (0 if there is none): rough from high up, and asked without a thought. */
export function landUnder(x, z) {
  for (let lv = 0; lv <= HIGHEST; lv++) {
    const s = tileSize(lv), ix = Math.floor(x / s), iz = Math.floor(z / s), t = tiles.get(keyOf(lv, ix, iz)); if (!t || !t.built) continue;
    const cs = s / TILE_N, i = Math.min(TILE_N, Math.round((x - ix * s) / cs)), j = Math.min(TILE_N, Math.round((z - iz * s) / cs)); return t.part.h[j * V + i];
  }
  return 0;
}
/**
 * What lies under a row of spots (`n` of them from (x, z) on, `dx` apart), by the tiles made there: of each, into `out` from `o` on, its height, how thickly
 * trees stand (0..1; 0 where no tile is made yet), and by `mix(cold, dry, grove, share of the year, half-year)` two numbers more. For what is drawn over the land from afar (world/skywoods.js).
 */
export function landRow(x, z, dx, n, out, o, mix) {
  let t = null, s = 0, cs = 1;
  for (let i = 0; i < n; i++, o += 4, x += dx) {
    if (!t || x < t.ix * s || x >= (t.ix + 1) * s) {
      t = null; for (const lv of ROW_LEVELS) { s = tileSize(lv); const q = tiles.get(keyOf(lv, Math.floor(x / s), Math.floor(z / s))); if (q && q.built) { t = q; break; } }
      if (!t) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; continue; } cs = s / TILE_N;
    }
    const fx = (x - t.ix * s) / cs, fz = (z - t.iz * s) / cs, a = Math.min(TILE_N - 1, Math.floor(fx)), b = Math.min(TILE_N - 1, Math.floor(fz)), u = fx - a, v = fz - b, k = b * V + a, { h, grv, clm, yr, kin, trn } = t.part, q = (b + (v > 0.5 ? 1 : 0)) * V + a + (u > 0.5 ? 1 : 0);
    out[o] = (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + V] * (1 - u) + h[k + V + 1] * u) * v;
    out[o + 1] = Math.min(0.98, (grv[k * 3 + 2] * (1 - u) + grv[k * 3 + 5] * u) * (1 - v) + (grv[(k + V) * 3 + 2] * (1 - u) + grv[(k + V) * 3 + 5] * u) * v) + (trn[q] ? TURNED_KIN + trn[q] - 1 : kin[Math.round(fz / KIN_STEP) * KIN + Math.round(fx / KIN_STEP)]);
    mix(out, o + 2, clm[q * 3], clm[q * 3 + 1], grv[q * 3], yr[q * 2], yr[q * 2 + 1]);
  }
}
const ROW_LEVELS = [2, 3, 4, 5, 6, 1, 0];
/** Height from the fine tile under a spot, read with the tile's own triangle split; NaN where none is loaded. */
let lastFine = null;
function sample(x, z) {
  const s = TILE_N * CELL, ix = Math.floor(x / s), iz = Math.floor(z / s);
  let t = lastFine;
  if (!t || t.ix !== ix || t.iz !== iz || !t.built) { t = fine.get(fineKey(ix, iz)); if (!t) return NaN; lastFine = t; }
  const fx = Math.min((x - ix * s) / CELL, TILE_N - 1e-6), fz = Math.min((z - iz * s) / CELL, TILE_N - 1e-6);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = t.part.h, a = j * V + i;
  const ha = h[a], hb = h[a + 1], hc = h[a + V], hd = h[a + V + 1];
  // each cell is split along the b–c diagonal
  return u + v <= 1 ? ha + u * (hb - ha) + v * (hc - ha) : hd + (1 - u) * (hc - hd) + (1 - v) * (hb - hd);
}

/**
 * For tests and the debug panel: what the ground is holding. `parts` is how many sets of tile
 * buffers exist in all (on show, kept ready, or pooled): the number that must stop growing.
 */
export const groundStats = () => ({ tiles: tiles.size, shown: shown.size, pooled: pool.length, parts: partsMade, queued: queue.length + (job ? 1 : 0) + out.size, fine: fine.size, made: madeTotal, reach: Math.round(wide), over: Math.round(air.over), speed: Math.round(air.v), aloft: aloft() });

/** Lay the first ground, round the starting spot: as much of it as what stands there needs (firstTiles); at the end of the start settleGround sees to the rest. */
export async function buildGround(x, z) {
  textured = !!(kit && kit.tex.grass_lush);
  groundMat = weatherize(groundDetail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), textured), 'std');
  if (clearBed) groundMat.defines.CLEAR_BED = '';
  // (its shader takes the browser ten seconds, by far the longest of all: it is asked for now, before there is any ground, and with it those of all that stands there already)
  const like = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('color', new THREE.BufferAttribute(new Float32Array(3), 3)), groundMat); like.receiveShadow = true; groundMat.userData.slow = true; askAll(camera, like);
  world.terrain = { material: groundMat };   // (the seasons tint the ground through this)
  const near = tilesAbout(x, z).filter((q) => !q.lv); fitFirst(textured);
  updateGround(x, z); if (near.some((q) => firstDue(q.key))) await firstTiles(near);
  setGroundSampler(sample);
  layFirst(x, z); if (near.some((q) => !tiles.get(q.key).built)) { settleGround(x, z); dropFirst(); } // (no helper: all of it here and now)
  startLandWorker();
}

/**
 * Petals lying on the ground, as a picture laid over it (the owner: "why can't we just use petals as fake
 * painted on the ground, like grass"): a square of scattered petals made here in code, which repeats
 * every way. Drawn small and far off the graphics card uses the picture's smaller copies, so a petal
 * never flickers on and off, and nothing about it depends on where the camera is.
 * What it holds, for each point: green, how much of it a petal covers; red, that petal's shade (pale to
 * deep pink); blue, a number of its own (0..1), by which the shader leaves it out where few have drifted.
 * Red and blue are stored times the cover, so the smaller copies average them over the petals alone.
 */
const PETAL_TILE = 6; // (metres of ground one copy of the picture covers)
let petalsTex = null;
function petalTexture() {
  if (petalsTex) return petalsTex;
  const S = 1024, c = document.createElement('canvas'), R = mulberry32(0x9E7A15);
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const px = S / PETAL_TILE; // (pixels to a metre)
  for (let i = 0; i < 4200; i++) {
    const x = R() * S, y = R() * S, long = (0.042 + 0.028 * R()) * px / 2, wide = long * (0.5 + 0.12 * R()), turn = R() * Math.PI, shade = R(), own = R();
    g.fillStyle = `rgb(${Math.round(shade * 255)},255,${Math.round(own * 255)})`;
    // (again across each edge it overhangs, so the picture joins itself)
    for (const ox of [0, x < 16 ? S : x > S - 16 ? -S : null]) for (const oy of [0, y < 16 ? S : y > S - 16 ? -S : null]) {
      if (ox === null || oy === null) continue;
      g.beginPath(); g.ellipse(x + ox, y + oy, long, wide, turn, 0, Math.PI * 2); g.fill();
    }
  }
  petalsTex = new THREE.CanvasTexture(c);
  petalsTex.wrapS = petalsTex.wrapT = THREE.RepeatWrapping;
  petalsTex.minFilter = THREE.LinearMipmapLinearFilter; petalsTex.magFilter = THREE.LinearFilter;
  petalsTex.anisotropy = 8; // (the ground is seen at a low angle: without this the petals blur a few metres off)
  return petalsTex;
}

/**
 * Per-pixel variation on top of the vertex colours: broad patches of lighter and darker grass,
 * metre-scale mottling, and a fine grain that fades out with distance (so it doesn't shimmer).
 */
/** Whether the ground carries the lines for a bed seen through clear water. (A switch for the making of the shader: turned off by a number, a graphics card works them out all the same, 1 ms a frame on Low.) */
export function setGroundClear(on) {
  clearBed = on;
  if (!groundMat || 'CLEAR_BED' in groundMat.defines === on) return;
  if (on) groundMat.defines.CLEAR_BED = ''; else delete groundMat.defines.CLEAR_BED;
  groundMat.needsUpdate = true;
}
function groundDetail(mat, textured) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCam = camU;
    sh.uniforms.uFalls = fallsU; sh.uniforms.uShade = shadeU;
    sh.uniforms.uSeason = seasonU; sh.uniforms.uShadeWay = shadeWayU;
    sh.uniforms.uFreshSnow = wxU.fresh; sh.uniforms.uWoods = groundU.woods; sh.uniforms.uTreeShade = treeShadeU;
    sh.uniforms.uFieldAt = groundU.flowers; sh.uniforms.uHigh = groundU.high; sh.uniforms.uGrass = groundU.grass; sh.uniforms.uFieldOut = groundU.bloom;
    if (textured) {
      Object.assign(sh.uniforms, {
        tLush: { value: kit.tex.grass_lush }, tFlowers: { value: kit.tex.grass_flowers }, tFine: { value: kit.tex.grass_fine },
        tSoil: { value: kit.tex.soil }, tRock: { value: rockTexture() }, uMix: groundU.mix, uWaterT: waterU.uTime,
        tViolet: { value: kit.tex.bloom_violet }, tOrange: { value: kit.tex.bloom_orange }, uBloom: groundU.bloom,
        tLeaves: { value: kit.tex.leaves_litter }, uAutumn: groundU.autumn, uDug: groundU.dug, uEarth: groundU.earth,
      });
    }
    sh.uniforms.uNightGlow = neonU;
    sh.uniforms.tPetals = { value: petalTexture() }; sh.uniforms.tSand = { value: sandTexture() }; // (both made in code: they are there without the nature pictures too)
    sh.vertexShader = 'varying vec3 vGround;\nattribute vec3 clime;\nvarying vec3 vClime;\nattribute vec2 yearly;\nvarying vec2 vYear;\nattribute vec4 field;\nvarying vec4 vField;\nattribute vec4 look;\nvarying vec4 vLook;\nattribute vec3 grove;\nvarying float vGrove;\nvarying float vSheer;\nvarying float vWoods;\n' + (textured ? 'attribute vec4 splat;\nvarying vec4 vSplat;\n' : '') + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vGround = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vClime = clime;
      vYear = yearly; vField = field;
      vLook = look;
      vGrove = grove.x; vSheer = grove.y; vWoods = grove.z;
      ${textured ? 'vSplat = splat;' : ''}`).replace('#include <shadowmap_vertex>', `#ifdef USE_SHADOWMAP
      if (grove.y < -999.0) worldPosition.y -= grove.y + 1000.0; // (the hem under a tile's edge asks for its shade at the edge, as the ground above it does: down where it hangs it lay in the shade of that ground, and drew the tiles' edges on the snow in thin dark lines)
      #endif
      #include <shadowmap_vertex>`);
    sh.fragmentShader = 'uniform vec2 uGrass; uniform float uHigh; uniform float uFieldAt; uniform float uFieldOut; varying vec4 vField;\nvarying vec3 vGround;\nvarying vec3 vClime;\nvarying vec2 vYear;\nvarying vec4 vLook;\nvarying float vGrove;\nvarying float vSheer;\nvarying float vWoods;\nuniform vec3 uWoods;\nuniform vec3 uFalls[3];\nuniform vec3 uCam; uniform vec3 uShade; uniform vec2 uShadeWay;\nuniform float uFreshSnow;\nuniform float uNightGlow;\nuniform sampler2D tPetals, tSand;\n' + SEASON_GLSL + '#define SNOW_AMOUNT gSnowAmt\n#define TREE_SHADE vGround.xz, gWoodShade, distance(vGround.xz, uCam.xz)\nfloat gWoodShade = 0.0;\nvec2 gCrown = vec2(0.0);\nfloat gSnowAmt = 0.0;\nfloat gPetal = 0.0;\nfloat gStone = 0.48;\nfloat gWall = 0.0, gSheer = 0.0, gHem = 0.0, gField = 0.0, gGlint = 0.0;\n#define SNOW_HOLDS gField\nvec3 gFace = vec3(0.0, 1.0, 0.0);\n' + (textured ? 'varying vec4 vSplat;\nuniform sampler2D tLush, tFlowers, tFine, tSoil, tRock, tViolet, tOrange, tLeaves;\nuniform float uBloom, uAutumn, uMix, uWaterT; uniform vec4 uDug[4], uEarth[4];\n#define SNOW_COLOR gSnow\nvec3 gSnow = vec3(0.93, 0.95, 0.99);\n' : '') + `${NOISE_GLSL}      #define gPick gHash
      // the meadow's sunlit golden stretches and deep green ones, broad (the same noise the grass's tufts take: world/grassfield.js MEADOW_WARM)
      float mwH(vec2 p) { return fract(sin(dot(mod(p, 512.0), vec2(127.1, 311.7))) * 43758.5453); }
      float meadowWarm(vec2 p) { p = p / 46.0 + 11.0; vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float n = mix(mix(mwH(i), mwH(i + vec2(1.0, 0.0)), f.x), mix(mwH(i + vec2(0.0, 1.0)), mwH(i + vec2(1.0, 1.0)), f.x), f.y);
        return smoothstep(0.3, 0.72, n); }
      vec2 gRot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
      // dots strewn about, one at most to a square (p: in squares, much: how many of the squares have one, r: how large they are, w: how much of a square a point of the screen covers)
      float gDots(vec2 p, float much, float r, float w) {
        p.x += 7.0 * gHash(vec2(floor(p.y), 5.3)); vec2 i = floor(p); float h = gHash(i), s = r * (0.8 + 0.4 * fract(h * 57.3));
        float one = step(h, much) * (1.0 - smoothstep(s - w, s + w, length(p - i - 0.5 - max(0.5 - s, 0.0) * (2.0 * vec2(fract(h * 311.7), fract(h * 971.3)) - 1.0))));
        return mix(one, min(much * 3.3 * r * r, 1.0), smoothstep(0.3, 0.75, w)); // (too small to be seen one by one: what they come to)
      }
      // flowers from farther off: plants (s metres from one to the next), and on each its blossoms. Across a field you see flower behind flower (k: 1), from above the grass between them (0)
      float gFlowers(vec2 q, float s, float much, float k, float w) {
        float plant = gDots(q / s, much, mix(0.34, 0.39, k), w / s); if (plant <= 0.0) return 0.0;
        return plant * gDots(gRot(q, 1.1) / (s * 0.27), mix(0.75, 0.92, k), mix(0.4, 0.46, k), w / (s * 0.27));
      }
      // a picture with its slope on the screen given; and one laid on the ground (q), turned, \`size\` metres wide
      #if __VERSION__ >= 300
      #define SLOPED(t, p, px, py) textureGrad(t, p, px, py)
      #else
      #define SLOPED(t, p, px, py) texture2D(t, p)
      #endif
      #define LAID(t, turn, size) SLOPED(t, gRot(q, turn) / size, gRot(qx, turn) / size, gRot(qy, turn) / size)
      ${textured ? `// a picture for land a long way off, laid larger the further it lies (\`lv\`: 0 its own size, 1 twice that, 2 four times): over from one size to the next by
      // degrees, each turned and shifted its own way, so it never shows as rows of one picture (uMix: over how much of the way both are looked up)
      vec4 laidFar(sampler2D t, vec2 p, vec2 px, vec2 py, float size, float lv, float turn, vec2 at) { // (at: where in the picture it begins)
        float l0 = floor(lv), k = smoothstep(0.5 - uMix, 0.5 + uMix, lv - l0), s = 1.0 / (size * exp2(l0)), a = turn * l0; vec4 c = vec4(0.0);
        if (k < 1.0) c = SLOPED(t, gRot(p, a) * s + 0.37 * l0 + at, gRot(px, a) * s, gRot(py, a) * s) * (1.0 - k);
        if (k > 0.0) { a += turn; s *= 0.5; c += SLOPED(t, gRot(p, a) * s + 0.37 * (l0 + 1.0) + at, gRot(px, a) * s, gRot(py, a) * s) * k; }
        return c;
      }` : ''}
      // a trail through the snow (the owner, 2026-12-04: "trail in snow region needs it's own texture"): trodden snow,
      // packed grey-white and a little blue in its dips, with footprints pressed in, and here and there the earth
      // showing through as slush
      vec3 trodSnow(vec2 q, vec3 soilC) {
        float pack = 0.9 + 0.14 * gNoise(q * 1.7) + 0.06 * gNoise(q * 6.0);
        vec3 c = mix(vec3(0.66, 0.7, 0.78), vec3(0.84, 0.86, 0.9), smoothstep(0.35, 0.7, gNoise(q * 0.6 + 4.0))) * pack;
        float prints = smoothstep(0.64, 0.74, gNoise(q * 5.5 + 9.0)) * smoothstep(0.4, 0.6, gNoise(q * 0.9 - 2.0));
        c *= 1.0 - 0.13 * prints;
        return mix(c, soilC * vec3(0.8, 0.78, 0.78), 0.3 * smoothstep(0.62, 0.85, gNoise(q * 0.45 + 13.0)));
      }
      // how the snow's relief leans at a spot (its height lies beside the sand's picture: world/sandtex.js), from three looks at it; turned back by the angle the picture is laid at (a). What is smaller on it than (least) is smoothed out
      vec2 snowLean(vec2 p, vec2 px, vec2 py, float a, float least) {
        float w = max(length(px), length(py)), f = max(1.0, least / max(w, 1e-6)); px *= f; py *= f;
        float e = max(0.004, 0.7 * w * f), h = SLOPED(tSand, p, px, py).a;
        return gRot(vec2(SLOPED(tSand, p + vec2(e, 0.0), px, py).a - h, SLOPED(tSand, p + vec2(0.0, e), px, py).a - h) * (0.021 / e), -a);
      }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 q = vGround.xz;
        float d = length(vGround - uCam);
        // (vSheer below 0: the hem that hangs from a tile's edge, world/tilefill.js, and shows through the hair's breadth between a finer tile and a coarser. It goes on as the
        // ground above it does: as a wall of rock it drew the tiles' edges in dark dashes on the land seen from the air. Far above 1 is the hem too: along its upper edge the
        // graphics card reads a little past it)
        gHem = vSheer < -0.01 || vSheer > 1.5 ? 1.0 : 0.0; gSheer = clamp(vSheer, 0.0, 1.0) * (1.0 - gHem);
        float n11 = gNoise(q * 0.11), broad = gNoise(q * 0.045) * 0.6 + n11 * 0.4;
        float mid = d < 200.0 ? mix(gNoise(q * 0.8), 0.5, smoothstep(80.0, 200.0, d)) : 0.5; // (mottling a metre wide: far off it only flickered)
        // (each layer below is worked out only where it shows: most of the land has no path, sand, rock, lake bed or snow, and grass far off is one
        // picture. A picture looked up inside such a branch is told its slope on the screen (LAID): else the graphics card looks it up everywhere)
        vec3 g3x = dFdx(vFogPos) * mat3(viewMatrix), g3y = dFdy(vFogPos) * mat3(viewMatrix); vec2 qx = g3x.xz, qy = g3y.xz; // (from where it lies before the camera, not in the world: tens of kilometres out the world's own numbers go in steps of millimetres, and steep snow at your feet was covered in rings of black dots)
        ${textured ? `// what lies in the ground for you to dig, near you: the ground about it is bare rock, or its own earth, ragged to where the grass begins
        float bare = 0.0, earthK = 0.0; vec3 earthC = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec2 off = q - uDug[i].xy; float reach = uDug[i].z;
          if (dot(off, off) < reach * reach) {
            float k = 1.0 - length(off) / reach;
            if (uEarth[i].a > 0.0) { k = (uDug[i].w > 0.5 ? smoothstep(0.0, 0.62, k + 0.1 * (gNoise(q * 0.9) - 0.5)) : smoothstep(0.06, 0.3, k + 0.42 * (gNoise(q * 1.3) - 0.5) + 0.24 * (gNoise(q * 4.7) - 0.5))) * uEarth[i].a * smoothstep(0.0, 0.08, k); if (k > earthK) { earthK = k; earthC = uEarth[i].rgb; } }
            else bare = max(bare, min(1.0, k * 2.3));
          }
        }` : ''}
        float rockK = 0.0, stands = 0.5, level = 1.0; // (how much of what you see here is bare rock, how far this bit of it stands out, and whether anything could lie on it)
        ${textured ? `// rock: a picture made in code (world/rocktex.js), laid on from above and from the sides, whichever way the face looks (from above alone it smeared
        // down every slope), and larger the further off, so that a mountain a mile away still shows its crags. Grass gives way to it stone by stone
        vec3 rockC = vec3(0.0);
        // (rock is reckoned at the corners of the ground's cells. Where a cliff's line steps over by a cell, a strip of its face hangs between corners that all lie level,
        // and wore the meadow's grass from top to bottom: so how sheer the face itself is counts too, and such a strip is lit as the wall it is)
        vec3 face = cross(g3y, g3x); float fl = max(length(face), 1e-9), wall = smoothstep(0.45, 0.28, abs(face.y) / fl) * (1.0 - gHem), sheer = max(max(vSplat.w, 0.85 * wall), bare);
        if (sheer > 0.01 || vLook.w > 0.2) {
          vec3 fn = inverseTransformDirection(vNormal, viewMatrix), fw;
          gWall = wall * smoothstep(0.35, 0.7, fn.y); gFace = face / (dot(face, vGround - uCam) > 0.0 ? -fl : fl); fn = normalize(mix(fn, gFace, gWall)); fw = fn * fn; fw = (fw * fw + 0.02) * smoothstep(vec3(0.12), vec3(0.42), abs(gFace)); fw = max(fw / (fw.x + fw.y + fw.z) - (uMix < 0.2 ? 0.3 : 0.1), 0.0); // (Low: from one side nearly everywhere)
          // (but from no side that the face itself is seen edge-on from: where two walls meet, the slope at the corner looks between them, and the picture was drawn out into stripes over a whole pillar)
          // (never smaller than 24 m a picture: at 12 a crag nearby looked like a roof, shingle on shingle)
          float lv = max(1.0, 0.8 * log2(max(d, 1.0) / 30.0) + 1.2 * (broad - 0.5)), sum = 0.0, k; vec4 rk = vec4(0.0), r1;
          // (the two sides at different heights of the picture: at the same one, a wall that runs slantwise showed each block beside its own mirror image)
          if (fw.x > 0.0) { r1 = laidFar(tRock, vGround.zy, g3x.zy, g3y.zy, 12.0, lv, 0.0, vec2(0.0)); k = fw.x * (0.25 + r1.a); rk += r1 * k; sum += k; }
          if (fw.z > 0.0) { r1 = laidFar(tRock, vGround.xy, g3x.xy, g3y.xy, 12.0, lv, 0.0, vec2(0.41, 0.58)); k = fw.z * (0.25 + r1.a); rk += r1 * k; sum += k; }
          if (fw.y > 0.0) { r1 = laidFar(tRock, q, qx, qy, 12.0, lv, 2.4, vec2(0.0)); k = fw.y * (0.25 + r1.a); rk += r1 * k; sum += k; }
          rk /= sum; stands = rk.a; level = smoothstep(0.6, 0.85, fn.y);
          if (d < 40.0) { // (close by, the same picture small over it, from the side it looks to most: else a slab a stride wide has nothing on it)
            vec2 pu = q, pux = qx, puy = qy; if (fw.x > max(fw.y, fw.z)) { pu = vGround.zy; pux = g3x.zy; puy = g3y.zy; } else if (fw.z > fw.y) { pu = vGround.xy; pux = g3x.xy; puy = g3y.xy; }
            rk.rgb *= mix(1.0, 0.62 + 0.65 * SLOPED(tRock, pu / 2.6, pux / 2.6, puy / 2.6).g, 1.0 - smoothstep(12.0, 40.0, d));
          }
          // (on a slope a goat could climb, in country neither cold nor dry, grass holds on in the clefts and on the ledges)
          float hold = smoothstep(0.26, 0.58, fn.y * fn.y) * (1.0 - smoothstep(0.08, 0.3, vClime.x)) * (1.0 - 0.7 * clamp(vClime.y, 0.0, 1.0)) * (0.35 + 1.3 * broad);
          rockK = clamp((sheer / 0.85 * (1.0 - 0.42 * hold) - 0.75 * (1.0 - stands)) * 12.0, 0.0, 1.0);
          rockK = max(rockK, smoothstep(0.2, 0.6, vLook.w)); gStone = stands; // (a volcano's country is crust all over, level or not)
          // (beds of stone a dozen metres deep, paler and darker; and warm sandstone in dry country)
          float beds = gNoise(vec2(vGround.y * 0.085 + 0.6 * broad, dot(q, vec2(0.011, 0.007))));
          rockC = rk.rgb * rk.rgb * (0.98 + 0.5 * beds) * mix(mix(vec3(1.0), vec3(1.2, 1.0, 0.78), clamp(vClime.y, 0.0, 1.0)), vec3(1.05, 1.04, 1.42), smoothstep(0.2, 0.8, vGrove)); // (and a grove's cliffs lilac, as in the owner's picture)
        }` : ''}
        // the season's snow, by this spot's own chill today (core/year.js), or fresh snow from the sky. Where there is only a little of it, it does not thin to a veil over the grass (it did until
        // 2026-12-27, and a thaw was milk spilt on a meadow): it draws back into patches, each with an edge as sharp as the screen can show, which hold out longest on what leans from the sun, in a hollow (world/tilefill.js) and in a wood.
        // (The grass reckons its tufts' snow the same way: world/grassfield.js coldOf)
        float coolNow = chillNow(vClime.x, vYear), foot = max(length(qx), length(qy)), lie = (broad - 0.5) * 0.3 + (mid - 0.5) * 0.14 * (1.0 - smoothstep(0.5, 1.5, foot));
        if (min(abs(coolNow - 0.53), abs(vClime.x - 0.53)) < 0.32) {
          vec3 un = inverseTransformDirection(vNormal, viewMatrix); lie += 0.25 * clamp(dot(un.xz, uShadeWay) / max(un.y, 0.3), -0.4, 0.4) + 0.05 * vWoods;
          if (d < 45.0) lie += 0.045 * (gNoise(q * 3.3) - 0.5) * (1.0 - smoothstep(20.0, 45.0, d));
          if (d < 18.0) lie += 0.018 * (gNoise(q * 11.0) - 0.5) * (1.0 - smoothstep(7.0, 18.0, d)); // (ragged, close by)
        }
        float seasonIn = coolNow + lie, edge = mix(clamp(0.7 * fwidth(seasonIn), 0.004, 0.065), 0.065, max(rockK, smoothstep(2.5, 8.0, foot))), snowK = smoothstep(0.535 - edge, 0.535 + edge, seasonIn);
        vec2 rise = vec2(dFdx(seasonIn), dFdy(seasonIn)); // (how it goes up over the screen: which way a patch's edge faces)
        gSnowAmt = max(uFreshSnow, snowK * (0.9 + 0.1 * smoothstep(0.6, 0.76, seasonIn))) * (1.0 - smoothstep(0.2, 0.6, vLook.w)); // (a thin cover where the winter is a mild one, and nothing seen through it in the deep cold; no snow lies on the volcano's warm black rock)
        gField = smoothstep(0.535 - edge, 0.535 + edge, vClime.x + lie + (stands - 0.5) * 0.4 * rockK - vLook.w) * (1.0 - gWall); gSnowAmt = max(gSnowAmt, gField); // (the snowfields of cold country, on the high peaks all year: they lie on steep land too)
        ${textured ? "gSnowAmt *= 1.0 - mix(0.15, 0.04, smoothstep(30.0, 180.0, d)) * smoothstep(0.3, 0.7, vSplat.z); // (a path is trodden: its snow packed, drawn below as trodSnow, so it shows through the snowfields)" : ''}
        ${textured ? `
        float deserted = clamp(vLook.x / max(1.0 - vSplat.z, 0.15), 0.0, 1.0); // (the desert's weight is taken off the path: put back)
        float onPath = smoothstep(0.3, 0.65, vSplat.z); // (what is laid over the ground below keeps off a trail: no green on it)
        vec3 alb = vec3(0.0), soil = vec3(0.0), sandT = vec3(0.0);
        if (vSplat.y + vSplat.z + earthK > 0.0) soil = LAID(tSoil, 0.0, 3.2).rgb;
        // sand: a picture of its own, drawn in code (world/sandtex.js), at two scales and angles so it does not repeat
        if (vSplat.x > 0.0 || deserted > 0.15) sandT = mix(LAID(tSand, 0.0, 6.0).rgb, LAID(tSand, 1.1, 15.0).rgb, 0.35);
        // grass: two scales and angles of the lush texture (so no tile repeats), patches of the
        // flowery one, and the fine one far off where the others would shimmer
        if ((1.0 - vSplat.x) * (1.0 - vSplat.y) * (1.0 - vSplat.z) * (1.0 - rockK) > 0.0 && deserted < 0.7 && gField < 1.0) {
          vec3 grass = vec3(0.0); float farK = smoothstep(28.0, 70.0, d);
          if (farK < 1.0) {
            grass = mix(LAID(tLush, 0.0, 4.2).rgb, LAID(tLush, 0.83, 9.7).rgb, 0.45);
            float flowery = smoothstep(0.5, 0.68, gNoise(q * 0.07 + 3.0)) * 0.85;
            if (flowery > 0.0) grass = mix(grass, LAID(tFlowers, 2.1, 5.3).rgb, flowery);
            // drifts of colour: violet-and-pink and orange meadow flowers in broad patches
            // (as many as the season allows: full in spring and summer, few in autumn, none in winter)
            float bloomP = uBloom > 0.01 ? smoothstep(0.66, 0.8, gNoise(q * 0.045 + 17.0)) * uBloom : 0.0;
            if (bloomP > 0.0) {
              vec3 bloom; if (gNoise(q * 0.012 - 5.0) < 0.55) bloom = LAID(tViolet, 1.3, 4.6).rgb; else bloom = LAID(tOrange, 0.4, 4.6).rgb;
              grass = mix(grass, bloom * 1.12, bloomP * 0.9);
            }
            grass *= vec3(1.03, 1.0, 0.84); // the painted grasses lean cool; warm them toward the meadow
            grass *= mix(vec3(0.86, 0.98, 0.9), vec3(1.24, 1.07, 0.66), meadowWarm(q));
            grass = mix(vec3(dot(grass, vec3(0.299, 0.587, 0.114))), grass, 0.86); // (and a little softer: the painted greens are loud) // (golden-green in broad sunlit stretches, deeper green between: the owner's meadow picture)
          }
          // (far off: larger and larger, and golden-green stretches and deep green ones over it, as near you, and broader)
          if (farK > 0.0) grass = mix(grass, laidFar(tFine, q, qx, qy, 7.0, max(0.0, 0.5 * log2(d / 45.0) + 1.4 * (broad - 0.5)), 2.4, vec2(0.0)).rgb * mix(vec3(0.9, 0.96, 0.93), vec3(1.17, 1.05, 0.82), meadowWarm(q) * 0.5 + gNoise(q * 0.0075 + 3.0) * 0.5), farK);
          // under the grass's blades (out to their reach) the ground is the deep grass's floor: darker, greener and less mottled, so
          // what shows between the blades reads as grass in its own shade, not bare turf (the owner, 2026-12-04: "grasses need rework")
          grass = mix(grass, mix(grass, vec3(dot(grass, vec3(0.299, 0.587, 0.114))), 0.35) * vec3(0.68, 0.74, 0.5), 0.75 * (1.0 - smoothstep(uGrass.x, uGrass.y, d))
            * (1.0 - vGrove) * (1.0 - max(smoothstep(${TREES_END}, ${ALL_TUNDRA}, vClime.x + ${SNOW_DRY} * vClime.y * vClime.y), smoothstep(0.42, 0.65, chillNow(vClime.x, vYear)))) * (1.0 - vLook.x) * (1.0 - vLook.y)); // (not where the grass is thin by design: a grove's moss, the tundra, the desert, the swamp)
          // autumn: drifts of fallen leaves over the grass, thickest in hollows of a broad noise
          if (uAutumn > 0.01) {
            vec4 lf = LAID(tLeaves, 0.6, 3.4);
            float litter = lf.a * smoothstep(0.25, 0.65, gNoise(q * 0.09 + 41.0) * 0.7 + gNoise(q * 0.4) * 0.3) * uAutumn;
            grass = mix(grass, lf.rgb * 0.95, litter);
          }
          alb = grass;
        }
        // winter: snow with soft drifts, wind ripples, blue in the hollows and glints of sparkle
        if (gSnowAmt > 0.01) {
          float drift = gNoise(q * 0.08 + 7.0) * 0.6 + gNoise(q * 0.3) * 0.4;
          float ripple = sin(q.x * 1.7 + q.y * 0.6 + gNoise(q * 0.5) * 4.0) * 0.5 + 0.5;
          // (white all over, the hollows hardly less so: what is blue on snow is the shade. It wore blue and white in patches, and in a low sun's yellow light those were blue and tan)
          gSnow = mix(vec3(0.9, 0.93, 0.975), vec3(0.97, 0.98, 0.995), smoothstep(0.2, 0.75, drift)) * (0.985 + 0.015 * ripple);
          // its relief: ripples, and the ridges the wind has cut, close by; the same again ten times as large, which are the drifts one sees from further off. By the slope of each it is lit: under a low sun that is all there is to see on it
          float lies = gSnowAmt * (1.0 - gHem) * (1.0 - smoothstep(0.3, 0.6, vSplat.z)), nearBy = 1.0 - smoothstep(22.0, 70.0, d), wide = 1.0 - smoothstep(220.0, 700.0, d);
          if (lies * nearBy > 0.0) gCrown -= snowLean(gRot(q, 0.5) / 7.0, gRot(qx, 0.5) / 7.0, gRot(qy, 0.5) / 7.0, 0.5, 0.008) * (nearBy * lies);
          if (lies * wide > 0.0) gCrown -= snowLean(gRot(q, 0.62) / 71.0, gRot(qx, 0.62) / 71.0, gRot(qy, 0.62) / 71.0, 0.62, 0.014) * (1.1 * wide * lies); // (without the ripples: a metre from one to the next they were a ploughed field)
          // (and a patch's edge: a hand high and rounded, bright toward the sun and dark on its other side)
          if (nearBy > 0.0 && snowK * (1.0 - snowK) > 0.0) { float det = qx.x * qy.y - qx.y * qy.x; vec2 up = vec2(rise.x * qy.y - rise.y * qx.y, rise.y * qx.x - rise.x * qy.x) / (abs(det) < 1e-8 ? 1e-8 : det); gCrown -= up * min(0.2 * snowK * (1.0 - snowK) / edge, 0.6 / max(length(up), 1e-5)) * nearBy; }
          vec2 cell = floor(q * 22.0), spot = fract(q * 22.0) - 0.5;
          float glint = step(0.99, gPick(cell)) * smoothstep(0.42, 0.12, length(spot)) * (1.0 - smoothstep(4.0, 22.0, d));
          gGlint = glint * (0.5 + 0.5 * sin(dot(uCam.xz, vec2(3.1, 2.3)) + gPick(cell + 3.0) * 30.0)); // (a crystal that throws the sun back at you: only where the sun shines)
          if (vSplat.z > 0.3) gSnow = mix(gSnow, mix(trodSnow(q, soil), vec3(0.79, 0.82, 0.88), 0.75 * smoothstep(30.0, 180.0, d)), smoothstep(0.3, 0.7, vSplat.z)); // (on a trail: trodden. From far off no earth shows in it: a grey crack ran over the white land)
        }
        // the colour textures carry their own colour; the lake bed is the soil, paled
        // (the vertex tint is for grass; the other grounds divide it back out)
        vec3 untint = 1.0 / max(vColor, vec3(0.2));
        alb = mix(alb, sandT * vec3(1.12, 1.1, 1.08) * untint, vSplat.x);               // sand
        alb = mix(alb, mix(vec3(dot(soil, vec3(0.299, 0.587, 0.114))), soil, 0.35) * vec3(1.1, 1.15, 0.95) * untint, vSplat.y); // lake bed
        alb = mix(alb, rockC * untint, rockK); // rock up high
        if (earthK > 0.0) alb = mix(alb, earthC * (0.2 + 0.8 * dot(soil, vec3(0.3, 0.59, 0.11)) / 0.38) * untint, earthK); // and the earth about a find
        // the path: its ground is the country's (the owner, 2026-12-04: "trails texture should vary place to place"):
        // earth in the meadows, pale and dusty on the dry heath, dark and damp in the cold, gravel up among the rocks,
        // packed sand in the desert, dark mud in the swamp, mossy in the enchanted wood; worn paler down its middle,
        // and a scatter of small stones
        // (laid over the rock: a mountain trail is gravel, not bare rock)
        if (vSplat.z > 0.0) {
          vec3 pathC = soil * vec3(1.3, 1.2, 1.05);
          pathC = mix(pathC, soil * vec3(1.42, 1.32, 1.08) + vec3(0.07, 0.06, 0.03), clamp(vClime.y, 0.0, 1.0) * 0.8);
          pathC = mix(pathC, soil * vec3(0.92, 0.9, 0.88), smoothstep(0.3, 0.55, vClime.x) * 0.7);
          if (vSplat.w > 0.2) pathC = mix(pathC, LAID(tRock, 0.0, 1.7).rgb * vec3(0.72, 0.7, 0.67), smoothstep(0.2, 0.7, vSplat.w) * 0.85);
          pathC = mix(pathC, sandT * vec3(1.02, 0.95, 0.86), smoothstep(0.2, 0.7, deserted));
          if (vLook.y > 0.2) pathC = mix(pathC, vec3(0.34, 0.28, 0.2) * (0.85 + 0.3 * gNoise(q * 0.7)), smoothstep(0.2, 0.8, vLook.y) * 0.8);
          pathC = mix(pathC, pathC * vec3(0.82, 0.76, 0.72), smoothstep(0.2, 0.8, vLook.z) * 0.5); // (the enchanted wood's: dark loam, not green)
          pathC *= mix(0.86, 1.05, smoothstep(0.45, 0.85, vSplat.z)) * (0.94 + 0.12 * gNoise(q * 3.1));
          alb = mix(alb, pathC * untint, vSplat.z);
        }
        diffuseColor.rgb *= alb;
        float shade = (broad - 0.5) * 0.14 + (mid - 0.5) * 0.08;` : `
        float grain = gNoise(q * 4.0) * 0.5 + gNoise(q * 9.0) * 0.5;
        float nearK = 1.0 - smoothstep(12.0, 40.0, d);
        float shade = (broad - 0.5) * 0.18 + (mid - 0.5) * 0.24 + (grain - 0.5) * 0.22 * nearK;`}
        diffuseColor.rgb *= 1.0 + shade;
        // sunlit patches lean yellow-green, shaded ones blue-green
        diffuseColor.rgb += vec3(0.025, 0.02, -0.02) * (broad - 0.5) * 2.0 * diffuseColor.g;
        ${textured ? `// the climate: parched heath turns the grass gold (clumps of it paler, patches greener)
        // (in warm country there is a drought: gold then, green in the rains: core/year.js droughtNow)
        float dryNow = clamp(vClime.y + droughtNow(vClime.x, vYear), 0.0, 1.0) * (1.0 - max(0.85 * rockK, earthK)); // (grass, not stone)
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.3, 1.07, 0.64) * (0.92 + 0.16 * mid), dryNow);
        // (and the heath's own ground is straw, not a tinted green: where the grass is thin (Low) or beyond its reach the ground is
        // all there is to see, and a green ground under gold grass read as the meadow again; docs/beauty-and-discovery.md "Fill the world")
        { float gl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); // (the ground's own light and dark kept, so it is turf and not sand)
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.63, 0.34) * (1.0 + shade * 1.5) * clamp(gl / 0.42, 0.72, 1.22), smoothstep(0.25, 0.75, dryNow) * 0.7);
          // (from the air the gold is gone: that is the light in the blades about you. Between dry tufts there is shade and earth)
          if (uHigh > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * vec3(0.75, 0.74, 0.44), smoothstep(0.1, 0.6, dryNow) * 0.75 * uHigh); }` : ''}
        // a field of flowers (core/fields.js): from afar its colour lies over the grass, at every graphics level; where they are drawn one by one (out to uFieldAt)
        // there is only a breath of it between them
        if (vField.a > 0.004) {
          float far = smoothstep(uFieldAt * 0.4, uFieldAt + 4.0, d), fl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          // (thick and thin in swathes. The small drifts of a meadow (world/tilefill.js: they are thinner than a field) are lost by a third of a kilometre, or from high up the land was a carnival;
          // a field stays, its rim drawn in to where it stands thick: the rim follows the swathes, not the ground's own squares, which from the air were wedges of flat red)
          float wide = gNoise(mat2(0.92, -0.39, 0.39, 0.92) * q * 0.05 + 3.7), tufts = gNoise(mat2(0.34, 0.94, -0.94, 0.34) * q * 0.19 + 9.1), lost = 0.46 * smoothstep(60.0, 330.0, d);
          float swathe = smoothstep(0.34, 0.64, wide * 0.55 + mix(tufts, 0.5, smoothstep(400.0, 1100.0, d)) * 0.45), much = clamp(max(vField.a - lost, 0.0) / (1.0 - lost) * 2.1 - (1.0 - swathe) * 0.75 * smoothstep(30.0, 100.0, d), 0.0, 1.0) * 0.9 * mix(0.42, 1.1, smoothstep(0.28, 0.66, tufts)); // (and in tufts within a few metres: evenly strewn it was a woven cloth)
          // a dot to every blossom, as they stand near you; farther off to every handful, so that a plant is never smaller than a few points of the screen: laid on even, red over green was the brown of clay,
          // and in patches it was spilt paint
          float across = 1.0 - smoothstep(0.06, 0.42, (uCam.y - vGround.y) / max(d, 1.0)), lx = length(qx), ly = length(qy), lv = max(log2(sqrt(max(lx * ly, 1e-8)) * 7.0 / 0.66), 0.0), s0 = 0.66 * exp2(floor(lv)), k = smoothstep(0.25, 0.75, fract(lv)), w = 0.5 * max(lx, ly), strewn = 0.0;
          vec2 qa = mat2(0.8, 0.6, -0.6, 0.8) * q, qb = mat2(0.92, -0.39, 0.39, 0.92) * q + 31.7;
          if (much > 0.0) {
            if (k < 1.0) strewn = (1.0 - (1.0 - gFlowers(qa, s0, much, across, w)) * (1.0 - gFlowers(qb, s0 * 1.31, much, across, w))) * (1.0 - k);
            if (k > 0.0) strewn += (1.0 - (1.0 - gFlowers(qa, s0 * 2.0, much, across, w)) * (1.0 - gFlowers(qb, s0 * 2.62, much, across, w))) * k;
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vField.rgb / vField.a * (0.62 + 0.9 * fl), uFieldOut * strewn * mix(0.1, 0.94, far) * (1.0 - 0.25 * uHigh) * (1.0 - rockK)); // (near you only a breath of it: lilac over green is grey)
        }
        // the biomes' grounds (core/biome.js): desert sand in wind ripples, dark peaty swamp, the
        // enchanted wood's blue-green moss (glowing faintly here and there at night), black volcanic rock
        {
          ${textured ? '' : 'float ripple = 0.9 + 0.1 * sin(dot(q, vec2(0.83, 0.31)) * 2.3 + gNoise(q * 0.2) * 5.0);'}
          vec3 sand = ${textured ? 'sandT * vec3(1.08, 1.0, 0.9) * (0.94 + 0.12 * broad)' : 'vec3(0.93, 0.76, 0.5) * ripple * (0.92 + 0.16 * broad)'}; // (the desert in its own sand picture: world/sandtex.js)
          ${textured ? "diffuseColor.rgb = mix(diffuseColor.rgb, mix(sand, sand * vec3(0.84, 0.78, 0.7), smoothstep(0.3, 0.8, vSplat.z)), smoothstep(0.15, 0.7, deserted) * (1.0 - max(0.8 * rockK * (1.0 - onPath), earthK))); // (a path over the desert: packed sand, darker, the sand's own weight put back on it)" : 'diffuseColor.rgb = mix(diffuseColor.rgb, sand, smoothstep(0.15, 0.7, vLook.x));'}
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.31, 0.18) * (0.85 + 0.3 * broad), smoothstep(0.2, 0.8, vLook.y) * 0.75${textured ? ' * (1.0 - onPath) * (1.0 - earthK)' : ''});
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.82, 0.86), smoothstep(0.2, 0.8, vLook.z)${textured ? ' * (1.0 - onPath)' : ''});
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.12, 0.13) * (0.85 + 0.3 * mid) * mix(1.0, 0.15 + 1.75 * stands, rockK), smoothstep(0.2, 0.75, vLook.w)${textured ? ' * (1.0 - 0.85 * earthK)' : ''});
        }
        // a blossom grove: the ground mossy and dark in the trees' shade, petals lying on it in drifts
        // (after the owner's picture: almost no green, pink over everything)
        if (vGrove > 0.05) {
          float gv = smoothstep(0.25, 0.8, vGrove);
          float gl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(gl), 0.6) * vec3(0.63, 0.59, 0.57) + vec3(0.045, 0.02, 0.045), gv * 0.8 * (1.0 - 0.9 * rockK)); // (moss in shadow, toward mauve: the picture's ground is 473a3d, not olive)
          // (and moss in the light: patches of yellow-green over it, as the banks and the path's edges are in the owner's picture)
          float mossy = smoothstep(0.4, 0.62, gNoise(vGround.xz * 0.06 + 3.0) * 0.6 + gNoise(vGround.xz * 0.27 + 11.0) * 0.4);
          diffuseColor.rgb *= 1.0 - 0.06 * gv; // (the whole floor of a grove darker, as under trees: measured against the picture, ours was twice as bright in the near ground)
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.35, 0.1) * (0.8 + 0.4 * gNoise(vGround.xz * 1.3)), gv * mossy * 0.62 * (1.0 - smoothstep(0.05, 0.4, gSheer))${textured ? ' * (1.0 - onPath) * (1.0 - rockK)' : ''});
          ${textured ? 'if (rockK > 0.0) { float mp = smoothstep(0.48, 0.66, gNoise(vec2(q.x + q.y, vGround.y) * 0.11 + 5.0) * 0.6 + gNoise(vec2(q.x * 0.8 + q.y * 0.6, vGround.y * 0.7) * 0.4) * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.38, 0.16) * (0.5 + 0.8 * stands), rockK * gv * mp * smoothstep(0.85, 0.35, stands) * 0.8); } // (and on its rock moss in patches, thickest in the clefts)' : ''}
          ${textured ? "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.48, 0.34) * (0.86 + 0.28 * gNoise(vGround.xz * 2.1)), gv * smoothstep(0.3, 0.75, vSplat.z) * 0.8); { vec2 sl = vec2(vGround.x * 0.8 + vGround.z * 0.6, vGround.z * 0.8 - vGround.x * 0.6) / 1.15; sl.x += 0.5 * mod(floor(sl.y), 2.0) + 0.3 * gNoise(vec2(floor(sl.y) * 7.3, 1.0)); vec2 fr = abs(fract(sl) - 0.5); float joint = smoothstep(0.42, 0.48, max(fr.x, fr.y)); float each = gNoise(floor(sl) * 3.7 + 5.0); diffuseColor.rgb *= 1.0 - gv * smoothstep(0.3, 0.75, vSplat.z) * (0.38 * joint + 0.16 * (each - 0.5)); } // (a path in a grove: pale worn stone laid in slabs, each its own shade, dark in the joints: the picture's; it was dark earth)" : ''}
          // petals: painted on the ground as the grass is (the picture above, laid twice at two sizes and turns so it is not seen to repeat),
          // fewer of them where few have drifted. The picture's own smaller copies do the work of distance: no flicker, and nothing here reads the camera.
          float drift = smoothstep(0.3, 0.72, gNoise(vGround.xz * 0.09 + 7.0) * 0.6 + gNoise(vGround.xz * 0.37 + 2.0) * 0.5);
          float dens = 0.14 + 0.52 * drift;
          mat2 pt = mat2(0.8, -0.6, 0.6, 0.8) / ${(PETAL_TILE * 1.62).toFixed(2)}; // (turned)
          vec4 pa = SLOPED(tPetals, q / ${PETAL_TILE.toFixed(1)}, qx / ${PETAL_TILE.toFixed(1)}, qy / ${PETAL_TILE.toFixed(1)}), pb = SLOPED(tPetals, pt * q + 0.37, pt * qx, pt * qy);
          float va = pa.g * smoothstep(-0.12, 0.12, dens - pa.b / max(pa.g, 1e-3)), vb = pb.g * smoothstep(-0.12, 0.12, dens - pb.b / max(pb.g, 1e-3));
          float petals = (va + vb - va * vb) * mix(1.0, level, rockK) * (1.0 - smoothstep(0.05, 0.55, gSheer)); // (few on a slope of rock, none on a sheer face)
          vec3 pink = mix(vec3(0.98, 0.6, 0.75), vec3(1.0, 0.86, 0.92), clamp((pa.r * va + pb.r * vb) / max(pa.g * va + pb.g * vb, 1e-3), 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, pink, gv * petals * 0.92);
          diffuseColor.rgb *= 1.0 - 0.38 * uShade.z * (1.0 - smoothstep(4.0, 16.0, length(vGround.xz - uShade.xy))); // (deep shade under a heart's old cherry, over ground, path and petals alike: the dark near corner of the picture)
          gPetal = gv * petals; // (they glow by night: below)
        }
        // a sheer face (the cliff of a grove's heart) wears the rock above, in the grove's lilac. By a heart's falls it is wet and dark, with moss in streaks down
        // it (by the pixel, from where the falls leave the lip)
        ${textured ? `if (rockK > 0.0) {
          float wet = 0.0, along = vGround.x * 0.8 + vGround.z * 0.6;
          for (int i = 0; i < 3; i++) wet = max(wet, uFalls[i].z * (1.0 - smoothstep(3.0, 9.5, length(vGround.xz - uFalls[i].xy))));
          if (wet > 0.0) {
            wet *= rockK; float streak = smoothstep(0.5, 0.72, gNoise(vec2(along * 2.6, vGround.y * 0.1 + 3.0))) * (0.5 + 0.5 * gNoise(vec2(along * 0.7, vGround.y * 0.6)));
            diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), vec3(0.56, 0.57, 0.64), wet), vec3(0.2, 0.3, 0.13) * (0.7 + 0.6 * stands), wet * streak * 0.8);
          }
        }` : `// (without the nature models there is no rock picture: bare stone in level beds, weathered, darker in its seams, drawn by height)
        if (gSheer > 0.02) {
          float along = vGround.x * 0.8 + vGround.z * 0.6;
          float lay = vGround.y * 0.3 + gNoise(vGround.xz * 0.05) * 2.2 + gNoise(vGround.xz * 0.31 + 9.0) * 0.45; // (the beds dip and waver)
          float nb = floor(lay), kb = fract(sin(nb * 91.7) * 43758.5453);                                           // (each bed its own shade)
          float seam = smoothstep(0.09, 0.0, fract(lay)) * (0.5 + 0.5 * gNoise(vec2(along * 0.4, nb)));           // (a dark seam under each, broken along its length)
          float joint = smoothstep(0.035, 0.0, abs(fract(along * (0.1 + 0.08 * kb) + kb * 7.0) - 0.5)) * step(0.35, gNoise(vec2(floor(along * (0.1 + 0.08 * kb) + kb * 7.0) * 3.1, nb * 5.3))); // (upright cracks, not through every bed)
          float grit = gNoise(vec2(along * 1.3, vGround.y * 2.6)) * 0.6 + gNoise(vec2(along * 0.21, vGround.y * 0.5 + 5.0)) * 0.4;
          vec3 stone = mix(vec3(0.43, 0.41, 0.43), vec3(0.64, 0.6, 0.57), kb * 0.6 + grit * 0.4) * (0.84 + 0.3 * grit) * (1.0 - 0.42 * max(seam, joint * 0.8));
          // in a blossom grove the rock is darker and warmer, with moss on it in patches (the cliffs of the owner's picture: grey-brown under green)
          float gRock = smoothstep(0.2, 0.8, vGrove);
          stone = mix(stone, stone * vec3(1.14, 1.13, 1.4), gRock); // (pale lilac in the light, as the picture's cliffs are) // (grey-violet: measured against the picture, a warm dark brown was a quarter too dark and not blue enough)
          float mossP = smoothstep(0.5, 0.72, gNoise(vGround.xz * 0.09 + vGround.y * 0.07) * 0.6 + gNoise(vec2(along * 0.5, vGround.y * 0.35)) * 0.5);
          float damp = (1.0 - vLook.x) * (1.0 - vLook.w) * (1.0 - smoothstep(0.42, 0.6, chillNow(vClime.x, vYear))) * (1.0 - smoothstep(0.3, 0.7, vClime.y));
          stone = mix(stone, vec3(0.3, 0.38, 0.16) * (0.75 + 0.5 * grit), mossP * mix(0.55 * damp, 0.5, gRock));
          { float ivy = smoothstep(0.6, 0.78, gNoise(vec2(along * 1.6, 3.0)) * 0.7 + gNoise(vec2(along * 0.4, vGround.y * 0.12)) * 0.3) * (0.6 + 0.4 * gNoise(vec2(along * 3.0, vGround.y * 0.5)));
            stone = mix(stone, mix(vec3(0.16, 0.27, 0.09), vec3(0.3, 0.42, 0.15), grit), ivy * 0.85 * damp * (1.0 - gRock)); } // (hanging in strands down the face)
          // by a heart's falls the rock is wet and dark, with moss in streaks down it (by the pixel, from where the falls leave the lip)
          float wet = 0.0;
          for (int i = 0; i < 3; i++) wet = max(wet, uFalls[i].z * (1.0 - smoothstep(3.0, 9.5, length(vGround.xz - uFalls[i].xy))));
          float streak = smoothstep(0.5, 0.72, gNoise(vec2(along * 2.6, vGround.y * 0.1 + 3.0))) * (0.5 + 0.5 * gNoise(vec2(along * 0.7, vGround.y * 0.6)));
          stone = mix(stone, stone * vec3(0.56, 0.57, 0.64), wet);
          stone = mix(stone, vec3(0.2, 0.3, 0.13) * (0.8 + 0.4 * grit), wet * streak * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, stone, smoothstep(0.05, 0.55, gSheer) * (1.0 - max(vLook.x, vLook.w))); // (not over desert sand or a volcano's black rock)
        }`}
        // a lake a long way off: no sheet of water is spared for it, so its bed is painted the colour of water
        // (frozen over when the season is cold there, as a near lake's sheet of water would be)
        vec3 farWater = mix(vec3(0.2, 0.42, 0.58), vec3(0.8, 0.86, 0.92), smoothstep(0.5, 0.6, chillNow(vClime.x, vYear)));
        diffuseColor.rgb = mix(diffuseColor.rgb, farWater, smoothstep(0.3, 0.7, vClime.z));
        ${textured ? `// under clear water (world/water.js; the lowlands' lakes and the sea, all at level 0): the bed loses its red, then its green with depth, nets of light run over it,
        // and the sand just above the water is dark with wet
        #ifdef CLEAR_BED
        if (vGround.y < 0.2) {
          float under = max(0.0, 0.01 - vGround.y), here = (1.0 - smoothstep(0.3, 0.7, vClime.z)) * (1.0 - smoothstep(60.0, 85.0, d));
          if (under > 0.0 && here > 0.0) {
            float wt = uWaterT; vec2 w = vec2(gNoise(q * 0.7 + wt * 0.1), gNoise(q * 0.7 - wt * 0.09 + 7.0));
            float n1 = 1.0 - abs(2.0 * gNoise(q * 1.5 + w * 1.6 + vec2(wt * 0.16, -wt * 0.12)) - 1.0), n2 = 1.0 - abs(2.0 * gNoise(q * 2.1 - w * 1.4 + vec2(-wt * 0.13, wt * 0.15) + 3.0) - 1.0);
            float net = (pow(n1, 7.0) * 0.6 + pow(n2, 7.0) * 0.5 + pow(n1 * n2, 3.0) * 1.2) * exp(-under * 0.5) * smoothstep(0.0, 0.25, under) * (1.0 - smoothstep(25.0, 60.0, d));
            diffuseColor.rgb *= mix(vec3(1.0), exp(-under * vec3(1.0, 0.3, 0.24)) * (0.84 + 1.3 * net), here);
          } else diffuseColor.rgb *= 1.0 - 0.32 * here * max(vSplat.x, vSplat.y) * (1.0 - smoothstep(0.02, 0.15, vGround.y + 0.06 * (gNoise(q * 1.7) - 0.5)));
        }
        #else
        if (vGround.y < 0.2 && d < 85.0) diffuseColor.rgb *= 1.0 - 0.32 * (1.0 - smoothstep(0.3, 0.7, vClime.z)) * (1.0 - smoothstep(60.0, 85.0, d)) * max(vSplat.x, vSplat.y) * (1.0 - smoothstep(0.02, 0.15, vGround.y + 0.06 * (gNoise(q * 1.7) - 0.5))); // (wet)
        #endif` : ''}
        // in the cold, snow lies in ragged drifts that close up into snowfields (and on the high peaks all year)
        // (it is laid on with all other snow: core/materials.js weatherize)
        // a wood a long way off (docs/beauty-and-discovery.md U5): past the last tree drawn the land takes the colour of its crowns, in clumps, more of
        // them the thicker it stands; and some of it nearer, between the last trees
        // (and past the sun's own shadow map its floor lies in the trees' shade: world/treeshade.js. Where they stand bare, core/year.js seasonMix, most of the light comes through)
        float leafless = 0.0;
        if (vWoods > 0.01) {
          float most = vClime.x + 0.75 * vYear.x, fall = most < 0.24 || vYear.x < 0.25 ? 0.47 : min(0.47, most - 0.05);
          leafless = smoothstep(fall - 0.05, fall + 0.04, chillNow(vClime.x, vYear)) * (1.0 - smoothstep(0.1, 0.5, vClime.x)); gWoodShade = (1.0 - exp(-0.9 * vWoods)) * (1.0 - 0.6 * leafless);
        }
        if (vWoods > 0.12 && d > 215.0) {
          float seen = smoothstep(215.0, 300.0, d) * mix(uWoods.y, 1.0, smoothstep(uWoods.x * 0.75, uWoods.x, d));
          vec2 at3 = q * 0.3 + 7.0; float n3 = gNoise(at3), tops = n11 * 0.55 + n3 * 0.45, soft = 0.07 + 0.25 * smoothstep(300.0, 1200.0, d), least = 0.9 - 0.75 * vWoods;
          vec3 crown = mix(vec3(0.24, 0.38, 0.13), vec3(0.17, 0.3, 0.18), smoothstep(0.1, 0.5, vClime.x)); // (pines where it is cold)
          ${textured ? 'crown = mix(crown, vec3(0.72, 0.4, 0.14), uAutumn * 0.7 * (1.0 - smoothstep(0.1, 0.5, vClime.x)));' : ''}
          if (vField.a > 0.45) crown = mix(crown, vField.rgb / vField.a, smoothstep(0.45, 0.7, vField.a)); // (a stand of turned trees; the drifts of a meadow are thinner: world/tilefill.js)
          crown = mix(crown, vec3(0.9, 0.56, 0.68), smoothstep(0.3, 0.8, vGrove)); crown = mix(crown, vec3(0.42, 0.38, 0.35), leafless) * (0.62 + 0.76 * tops);
          float stand = smoothstep(least - soft, least + soft, tops) * seen * (0.9 - 0.35 * leafless);
          // (seen along the ground as round crowns side by side, each with its light side and its shady one: gCrown leans the ground's normal. From the air the trees themselves stand there: world/skywoods.js)
          float along = 1.0 - smoothstep(0.1, 0.3, (uCam.y - vGround.y) / d);
          crown *= 1.0 - 0.45 * (1.0 - along) * (1.0 - smoothstep(uWoods.z * 0.75, uWoods.z, d)); // (as far as trees are drawn on it, this is what one sees between them from above: the lower leaves, in the shade. In the crowns' own colour a grove was a pink sheet with trees on it)
          if (along > 0.0) { vec3 dome = abs(2.0 * vec3(n3, gNoise(at3 + vec2(0.4, 0.0)), gNoise(at3 + vec2(0.0, 0.4))) - 1.0); crown *= 1.0 + along * (0.5 * dome.x - 0.22); gCrown = mix(gCrown, (dome.x - dome.yz) * 1.1 * along, stand); }
          diffuseColor.rgb = mix(diffuseColor.rgb, crown, stand);
          gSnowAmt *= 1.0 - 0.6 * stand; gWoodShade *= 1.0 - stand;
        }
      }`);
    if (textured) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if (gWall > 0.0) normal = normalize(mix(normal, normalize((viewMatrix * vec4(gFace, 0.0)).xyz), gWall));`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', 'normal = normalize(normal + (viewMatrix * vec4(gCrown.x, 0.0, gCrown.y, 0.0)).xyz);\n#include <lights_fragment_begin>').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular += 2.2 * gGlint * reflectedLight.directDiffuse;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        // (a heart's falls glow by night: their light on the rock beside them and the ground about the pool)
        totalEmissiveRadiance += vec3(0.95, 0.42, 0.68) * gPetal * uNightGlow * 0.5; // (the petals lying in a grove glow by night, as its trees do)
        if (uNightGlow > 0.0) {
          float fallGlow = 0.0;
          for (int i = 0; i < 3; i++) { float fd = length(vGround.xz - uFalls[i].xy); fallGlow += uFalls[i].z * (1.0 - smoothstep(1.5, 24.0, fd)) * (1.0 - smoothstep(1.5, 24.0, fd)); }
          totalEmissiveRadiance += vec3(0.05, 0.13, 0.27) * min(fallGlow, 1.6) * uNightGlow;
          float wide = clamp(length(fwidth(vGround.xz)) * 1.2, 0.0, 0.4); // (how much ground a dot of the screen covers)
          if (vLook.z > 0.4) { // (the enchanted wood's moss: small round lights with a soft ring about them, in two of a hundred patches. Until 2026-12-25 they were lit squares)
            vec2 sc = vGround.xz * 1.7, si = floor(sc); float sr = length(fract(sc) - 0.5 - (vec2(gPick(si + 3.1), gPick(si + 7.7)) - 0.5) * 0.45);
            totalEmissiveRadiance += vec3(0.3, 0.9, 1.0) * step(0.975, gPick(si)) * (smoothstep(0.1 + wide, 0.03, sr) / (1.0 + wide * wide * 60.0) + 0.16 * smoothstep(0.5, 0.05, sr)) * smoothstep(0.4, 0.9, vLook.z) * uNightGlow * 1.6 * (1.0 - smoothstep(0.2, 0.6, vLook.x))${textured ? ' * (1.0 - vSplat.x) * (1.0 - vSplat.y) * (1.0 - vSplat.z)' : ''}; // (not on a beach, a lake's sand or bed, or a path)
          }
        }
        // and the lava's glow in the cracks of volcanic rock
        if (vLook.w > 0.5) {
          // (it runs out along the clefts between the plates of crust, and plates lie on it: gStone, how far the stone stands out there)
          float ridge = 1.0 - abs(gNoise(vGround.xz * 0.09) * 2.0 - 1.0) + (0.48 - gStone) * 0.3, crack = smoothstep(0.92, 0.985, ridge) * smoothstep(0.4, 0.6, gNoise(vGround.xz * 0.013 + 7.0)) * (1.0 - 0.85 * smoothstep(0.46, 0.6, gStone));
          totalEmissiveRadiance += mix(vec3(0.9, 0.18, 0.03), vec3(1.0, 0.45, 0.1), crack) * crack * smoothstep(0.5, 0.9, vLook.w) * (0.5 + uNightGlow);
        }
      }`);
  };
  mat.customProgramCacheKey = () => 'ground' + (textured ? '-tex' : '');
  return mat;
}
