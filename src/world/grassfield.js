// The meadow's grass, made on the GPU. A few draw calls cover everything: a dense field of tufts
// near you and a coarser one further out. Each is one tuft shape drawn many times; the vertex
// shader puts every copy on a grid that moves with the camera, at a spot jittered by a hash of
// its *world* grid cell (so blades stay put as you walk), reads the ground height and whether
// grass grows there from a small map of the ground round the camera, and sways it in the wind. Nothing per blade lives on
// the CPU, and the blades are plain solid shapes (no cut-out textures), so they are cheap to draw.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { smooth } from '../core/math.js';
import { SEASON_GLSL, seasonU, yearHereU } from '../core/year.js';
import { biomesAt } from '../core/biome.js';
import { countryTint, shadeTint, fieldAt, FIELDS, DRIFTING } from '../core/fields.js';
import { field as noiseField, noise1 } from '../core/fold.js';
import { cliffsAt, lushOf, groveAt, heightAt, slopeAt, lakeAt, trailAt, riverBank, isleQ, nearReserved, onDock, BENCH_SPOT, coldBase, coldAt, dryOf, slopeLook, feltHeight, ASPECT, moistAt, snowCold, snowOf, tundraOf, woodAt, woodedOf, swirlAt, weaveAt, floorOf, petalsOf, aboveTrees, trailDist } from '../core/shape.js';
import { weatherize, bothSides, timeU, windU, camU, gustU, wxU, windWayU, windowU } from '../core/materials.js';
import { onShrineGround } from './shrine.js';
import { rockAmt, groundU, farHaze } from './terrain.js';
import { waterU } from './water.js';
import { aloft } from './aloft.js';

const TAU = Math.PI * 2;
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Share of the tufts drawn (the grass-density setting). */
export const grassU = { density: { value: 1 } };

// ── the ground map: height, how grassy each spot is, and its climate (cold, dry), on the ground's own 1.2 m grid ──
// A window onto the endless ground, MAP_N texels square, that keeps itself round the camera: once
// the camera has moved a few texels the window shifts, keeping what it already knows and working
// out only the strip that has come into it, a few spots each frame; until it is done the blades read the window before it (it is wider than the grass reaches).
// (Until 2026-12-25 the whole strip in one frame: 8 to 16 ms gone every 7 m you walked, and with Ultra's wider map 13 to 27.)
const MAP_STEP = 1.2, MAP_SHIFT = 6, MAPS = [144, 144, 144, 204]; // (as wide as the grass reaches: 86 m to either side, 122 on Ultra)
let MAP_N = MAPS[0];
const mapU = { origin: waterU.uMapOrigin, size: waterU.uMap }; // (the water reads the map too, for how deep it is: world/water.js)
let mapTex = null, mapData = new Float32Array(MAP_N * MAP_N * 4), mapNext = new Float32Array(MAP_N * MAP_N * 4), mapIx = null, mapIz = 0;
// (and a second one of the same spots: the country's own green, half of it so it fits a byte, and the field of flowers that lies here: which, times 32, and how much of it, 1 to 31. core/fields.js. Where
// none lies: how much of a beach it is, 0 to 7, times 32)
let lookTex = null, lookData = new Uint8Array(MAP_N * MAP_N * 4), lookNext = new Uint8Array(MAP_N * MAP_N * 4);
const green = [1, 1, 1];
// (and a third: what grows in drifts, twelve numbers to a spot, as three pictures one under the other. From the noise of the ball itself (core/fold.js), so a meadow has the same flowers whichever way
// round the planet you come to it: until 2026-12-26 the graphics card made the drifts up from where a spot lay on the sheet, and home had other flowers when you came back to it. One look here also costs it less.)
const DRIFTS = ['lush', 'long', 'tone', 'pebbles', 'daisy', 'buttercup', 'spike', 'seedgrass', 'daisy hue', 'buttercup hue', 'spike hue', 'rosette'];
/** How a shader with GROUND_GLSL asks for one of the drifts at `base` (0..1, mostly round 0.5): how lush the grass is, where it stands long, its tone, a beach's banks of pebbles; how thick a plant grows; which of its colours it has. */
export const driftOf = (name) => { const k = DRIFTS.indexOf(name); return `driftAt(base, ${k >> 2}.0).${'xyzw'[k & 3]}`; };
/** The two layers of noise each is made of: how wide they are (m), and the share of the first. */
const layersOf = (name) => (KINDS[name] ? [KINDS[name].patch, KINDS[name].patch * 0.37, 0.75] : name.endsWith('hue') ? [74, 31, 0.7] : { lush: [9, 3.3, 0.6], long: [14, 14, 1], tone: [21, 6.5, 0.7], pebbles: [10, 10, 1] }[name]);
let driftTex = null, layers = null, driftData = new Uint8Array(MAP_N * MAP_N * 12), driftNext = new Uint8Array(MAP_N * MAP_N * 12);
// (and in a wood's shade, `floor` 0..1, how much less of each: low grass, no long hay, few flowers but the tall blue ones, more broad leaves. The flowers stand in the open, at the eaves and in the gaps)
const SHADY = { lush: -0.2, long: -0.35, daisy: -0.15, buttercup: -0.17, spike: -0.03, seedgrass: -0.4, rosette: 0.1 }, shady = DRIFTS.map((name) => SHADY[name] || 0), swirl = [0, 0];
function driftsAt(drift, o, x, z, floor) {
  layers = layers || DRIFTS.map((name, k) => { const [a, b, w] = layersOf(name); return [noiseField(1 / a, 120 + k * 2), noiseField(1 / b, 121 + k * 2), w]; });
  for (let k = 0; k < 12; k++) { const [a, b, w] = layers[k]; drift[o + (k >> 2) * MAP_N * MAP_N * 4 + (k & 3)] = Math.max(0, Math.min(255, 0.5 + 255 * ((w < 1 ? noise1(a, x, z) * w + noise1(b, x, z) * (1 - w) : noise1(a, x, z)) + shady[k] * floor))); }
}
let beaches = 0; // (how many spots of the map are beach)
/** The maps, where they begin and how large they are, and how much beach is on them: for what else is strewn over the ground by the graphics card (world/shoreline.js). */
export const groundMaps = () => ({ ground: mapTex, look: lookTex, drift: driftTex, at: mapU, beaches });
/** How well grass grows at a spot (0..1): not in the water, on the path, on rock, or where something stands. */
function grassy(x, z, h, north, base) {
  if (onDock(x, z) || nearReserved(x, z, 1.2) || Math.hypot(x - BENCH_SPOT.x, z - BENCH_SPOT.z) < 1.3 || onShrineGround(x, z)) return 0;
  const lake = lakeAt(x, z), b = Math.min(lake.beach, 1); // (grass begins where that lake's sand ends)
  const lt = lake.t(x, z), dry = lake.isle && lt < 1 ? 1 - smooth(0.62, 0.8, isleQ(lake.isle, x, z) / lake.isle.shore) : smooth(1.02 + 0.1 * b, 1.1 + 0.12 * b, lt); // (an island's top is grassy)
  return dry * (1 - smooth(0.15, 0.5, lake.path(x, z))) * (1 - smooth(0.12, 0.45, trailAt(x, z))) /* (no grass on a trail: a sixth of its tufts grew on it, and trails looked green in places) */ * (1 - riverBank(x, z, 1.5)) * (1 - rockAmt(h, slopeAt(x, z), feltHeight(x, z, h, north, base)));
}
/** How much grass a biome lets grow: none on the desert's sand, sparse in the swamp's peat (its pools show). */
const biomeGrass = (b) => (1 - 0.9 * Math.max(b.desert, b.beach)) * (1 - 0.65 * b.swamp);
/** How wide the map is, in texels. */
function setMapSize(n) {
  if (n === MAP_N) return;
  MAP_N = n; mapData = new Float32Array(n * n * 4); mapNext = new Float32Array(n * n * 4); lookData = new Uint8Array(n * n * 4); lookNext = new Uint8Array(n * n * 4); driftData = new Uint8Array(n * n * 12); driftNext = new Uint8Array(n * n * 12);
  mapTex.image = { data: mapData, width: n, height: n }; lookTex.image = { data: lookData, width: n, height: n }; driftTex.image = { data: driftData, width: n, height: n * 3 };
  mapU.size.value.set(n, MAP_STEP);
  resetGrassMap(); // (filled at the next frame, before it is drawn)
}
let landed = false; // (high up or fast there is no grass; once you have come down it shows when the map is there again: world/aloft.js)
let job = null, todo = new Int32Array(0); // (the next window, while it is being worked out: where it begins, how many of its spots are new (`todo`), and how many of those are done)
/** Work the whole map out again at the next update (the jetty, the fire or the bench has moved, and it remembers where they were). */
export function resetGrassMap() { mapIx = null; job = null; }
// what stands on the grass and has it trodden down about it (world/curios.js): `{ x, z, r }` each
let trod = []; const treads = new Map(); // (treads: whose, each with a list of its own: what is come upon in the wild, what you have built)
function trodden(x, z) {
  let k = 1;
  for (const t of trod) { const d = (x - t.x) ** 2 + (z - t.z) ** 2, far = t.r + 1.3; if (d < far * far) k = Math.min(k, 0.05 + 0.95 * smooth(t.r * 0.75, far, Math.sqrt(d))); }
  return k;
}
/** One spot of the maps worked out, into `map`, `look` and `drift` at `o`. */
function spotAt(map, look, drift, o, x, z) {
  const h = heightAt(x, z), base = coldBase(x, z), lie = slopeLook(x, z, h, base), north = lie.north, scree = lie.scree, wet = moistAt(x, z), chill = coldAt(x, z, h + ASPECT * north, base), cold = snowCold(chill, wet);
  // (on the tundra, cold country too dry for snow, the grass is sparse, low and tawny)
  const snow = snowOf(cold), tundra = tundraOf(chill, snow), B = biomesAt(x, z, h, base, wet), grove = groveAt(x, z);
  // (how far into a wood's shade: by the rule that grows the trees; a trail through it lies in the light)
  swirlAt(x, z, swirl); const share = woodedOf(woodAt(x, z, swirl), dryOf(wet), lushOf(wet), snow, grove * (1 - snow), aboveTrees(feltHeight(x, z, h, north, base)), B), inside = share - weaveAt(x, z, swirl), floor = inside > 0 ? floorOf(inside, share) * smooth(3, 9, trailDist(x, z)) : 0;
  // (and little grass on scree)
  map[o] = h; map[o + 1] = grassy(x, z, h, north, base) * (1 - 0.55 * tundra) * (1 - 0.85 * scree) * biomeGrass(B) * (1 - 0.7 * petalsOf(x, z, grove, inside)) * trodden(x, z); // (in a blossom grove the grass is thin: moss and petals show)
  map[o + 2] = cold; map[o + 3] = Math.max(dryOf(wet), tundra * 0.85); // (the climate: these went unwritten behind the comment above from a93329c to 2026-12-04, so cold and dry read 0)
  countryTint(green, lushOf(wet) * (1 - B.enchanted), B.plains, cliffsAt(x, z), B.swamp); shadeTint(green, floor); const f = fieldAt(x, z);
  for (let k = 0; k < 3; k++) look[o + k] = Math.min(255, Math.round(green[k] * 127.5));
  { const n = Math.round(f.amount * 31); look[o + 3] = n > 0 && B.beach < 0.35 ? f.kind * 32 + n : Math.round(B.beach * 7) * 32; }
  driftsAt(drift, o, x, z, floor);
}
/** These things of `who`'s stand on the grass now, and no others: the map's spots round each that came or went are worked out again. */
export function treadGrass(own, who = 'curios') {
  treads.set(who, own); const list = [].concat(...treads.values()), was = trod, changed = [...list.filter((t) => !was.includes(t)), ...was.filter((t) => !list.includes(t))];
  trod = list;
  if (!mapTex || mapIx === null || !changed.length) return;
  job = null; // (begun with what stood there before)
  for (const t of changed) {
    const r = t.r + 1.3, i0 = Math.max(0, Math.ceil((t.x - r) / MAP_STEP) - mapIx), i1 = Math.min(MAP_N - 1, Math.floor((t.x + r) / MAP_STEP) - mapIx), j0 = Math.max(0, Math.ceil((t.z - r) / MAP_STEP) - mapIz), j1 = Math.min(MAP_N - 1, Math.floor((t.z + r) / MAP_STEP) - mapIz);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) spotAt(mapData, lookData, driftData, (j * MAP_N + i) * 4, (mapIx + i) * MAP_STEP, (mapIz + j) * MAP_STEP);
  }
  mapTex.needsUpdate = true; lookTex.needsUpdate = true;
}
/** Keep the map round (cx, cz). Call once a frame; it only does work when the camera has moved on. */
export function updateGrassMap(cx, cz) {
  if (!mapTex) return;
  const ix = Math.round(cx / MAP_STEP) - MAP_N / 2, iz = Math.round(cz / MAP_STEP) - MAP_N / 2;
  if (aloft()) { if (!landed) { landed = true; camera.layers.disable(1); groundU.grass.value.set(-2, -1); } job = null; return; } // (nothing small is drawn, and the ground is not the grass's dark floor)
  const at = landed && job ? job.ix : mapIx, off = at === null ? MAP_N : Math.max(Math.abs(ix - at), Math.abs(iz - (landed && job ? job.iz : mapIz)));
  if (!job || off > MAP_N / 4) { if (off < MAP_SHIFT && !landed) return; beginMap(ix, iz); }
  // (a millisecond and a bit each frame; the further you have got ahead of it, the more; after a journey all at once)
  const until = landed ? performance.now() + 6 : off > MAP_N / 4 ? Infinity : performance.now() + 1.2 * Math.max(1, (off / 8) ** 3);
  while (job.done < job.count) {
    for (const end = Math.min(job.count, job.done + 12); job.done < end; job.done++) { const n = todo[job.done], i = n % MAP_N; spotAt(mapNext, lookNext, driftNext, n * 4, (job.ix + i) * MAP_STEP, (job.iz + (n - i) / MAP_N) * MAP_STEP); }
    if (job.done < job.count && performance.now() > until) return;
  }
  finishMap(); if (landed) { landed = false; camera.layers.enable(1); darkFloor(); }
}
/** How far out the ground is the grass's own dark floor (world/terrain.js). */
function darkFloor() { groundU.grass.value.set(...(OUTER.blades[tier] ? [26, 95] : [18, 75])); }
/** Begin on the window from texel (ix, iz) on: what it shares with the one before is copied, row by row, and the rest listed. */
function beginMap(ix, iz) {
  const first = mapIx === null, dx = first ? MAP_N : ix - mapIx, dz = first ? MAP_N : iz - mapIz, i0 = Math.min(MAP_N, Math.max(0, -dx)), i1 = Math.max(i0, Math.min(MAP_N, MAP_N - dx)); let count = 0;
  if (todo.length !== MAP_N * MAP_N) todo = new Int32Array(MAP_N * MAP_N);
  for (let j = 0; j < MAP_N; j++) {
    const known = j + dz >= 0 && j + dz < MAP_N, a = known ? i0 : MAP_N, b = known ? i1 : MAP_N;
    if (b > a) { const o = (j * MAP_N + a) * 4, q = ((j + dz) * MAP_N + a + dx) * 4, n = (b - a) * 4; mapNext.set(mapData.subarray(q, q + n), o); lookNext.set(lookData.subarray(q, q + n), o); for (let k = 0; k < 3; k++) { const p = k * MAP_N * MAP_N * 4; driftNext.set(driftData.subarray(q + p, q + p + n), o + p); } }
    for (let i = 0; i < a; i++) todo[count++] = j * MAP_N + i; for (let i = b; i < MAP_N; i++) todo[count++] = j * MAP_N + i;
  }
  job = { ix, iz, count, done: 0 };
}
/** The window that was being worked out is the one the blades read from now on. */
function finishMap() {
  const { ix, iz } = job; job = null;
  [mapData, mapNext] = [mapNext, mapData]; [lookData, lookNext] = [lookNext, lookData]; [driftData, driftNext] = [driftNext, driftData];
  mapIx = ix; mapIz = iz;
  mapU.origin.value.set(ix * MAP_STEP, iz * MAP_STEP);
  mapTex.image.data = mapData;
  mapTex.needsUpdate = true;
  lookTex.image.data = lookData; lookTex.needsUpdate = true; driftTex.image.data = driftData; driftTex.needsUpdate = true;
  beaches = 0; for (let o = 3; o < lookData.length; o += 4) if (lookData[o] && !(lookData[o] & 31)) beaches++;
}
function groundMap() {
  mapTex = new THREE.DataTexture(mapData, MAP_N, MAP_N, THREE.RGBAFormat, THREE.FloatType);
  mapTex.magFilter = mapTex.minFilter = THREE.NearestFilter; // filtered by hand in the shader (float filtering isn't everywhere)
  lookTex = new THREE.DataTexture(lookData, MAP_N, MAP_N, THREE.RGBAFormat); lookTex.magFilter = lookTex.minFilter = THREE.NearestFilter;
  driftTex = new THREE.DataTexture(driftData, MAP_N, MAP_N * 3, THREE.RGBAFormat); driftTex.magFilter = driftTex.minFilter = THREE.LinearFilter;
  waterU.tGround.value = mapTex; mapU.size.value.set(MAP_N, MAP_STEP);
  return mapTex;
}

/**
 * One tuft of meadow grass, made in code (the owner, 2026-12-04: "grasses need rework": many thin curved blades, not a
 * few broad ones). `blades` thin blades rise from a small clump, each its own height, lean and twist, curving out and
 * over; `width` is a blade's half-width at its foot, `spread` how far from the middle they rise (m). The colour channels carry, for the shader: red, root (0) to tip
 * (1); green, a number of the blade's own (its hue, and the odd dry blade). x and z are in metres, y runs 0..1.
 */
function tuftGeo(blades, segs, width, spread, seed = 7) {
  const R = mulberry(seed), pos = [], col = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a0 = R() * TAU, r0 = Math.sqrt(R()) * spread, x0 = Math.cos(a0) * r0, z0 = Math.sin(a0) * r0;
    // (taller blades in the middle of the clump, shorter round its edge; leaning out, a few far over)
    const h = (0.5 + 0.5 * R()) * (1 - 0.35 * (r0 / spread)), la = a0 + (R() - 0.5) * 1.4, lean = (0.06 + 0.2 * R() * R()) * (0.6 + h);
    const ca = Math.cos(la), sa = Math.sin(la), tw = (R() - 0.5) * 1.2, w = width * (0.75 + 0.5 * R()), own = R();
    const first = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, off = lean * t * t, cx = x0 + ca * off, cz = z0 + sa * off, y = h * t * (1 - 0.6 * t * lean); // (a blade far over droops a little)
      const ww = w * (1 - t ** 1.4), fa = la + Math.PI / 2 + tw * t, fx = Math.cos(fa) * ww, fz = Math.sin(fa) * ww;
      if (s < segs) { pos.push(cx - fx, y, cz - fz, cx + fx, y, cz + fz); col.push(t, own, 0, t, own, 0); } else { pos.push(cx, y, cz); col.push(1, own, 0); }
    }
    for (let s = 0; s < segs - 1; s++) { const i = first + s * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    const last = first + (segs - 1) * 2;
    idx.push(last, last + 1, last + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // (lit from above, as the ground under it)
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// the ground map's reading and the hashes, for the grass and the meadow's plants
export const GROUND_GLSL = `
      // (the cell is wrapped first: far from the middle of the world the numbers get too big for sin() to scatter)
      float gh(vec2 p) { return fract(sin(dot(mod(p, 512.0), vec2(127.1, 311.7))) * 43758.5453); }
      // a tuft's own numbers (where in its cell it stands, whether it is one of those left out): not by sin(), which in places falls into rows. On Low, where two
      // tufts in five are left out, the heath's straw stood like a sown field
      float pick(vec2 p) { vec3 a = fract(vec3(mod(p, 512.0).xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
      // smooth noise (0..1) for patches that flow into each other, not squares
      float vn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(gh(i), gh(i + vec2(1.0, 0.0)), f.x), mix(gh(i + vec2(0.0, 1.0)), gh(i + vec2(1.0, 1.0)), f.x), f.y); }
      uniform vec2 uMap; // (the map's width in texels, and a texel's in metres)
      vec2 groundTilt = vec2(0.0); // (how steeply the ground rises to +x and to +z where it was last asked)
      vec4 groundAt(vec2 p) {
        vec2 f = (p - uMapOrigin) / uMap.y;
        vec2 i = floor(f), u = f - i;
        float px = 1.0 / uMap.x;
        vec4 a = texture2D(tGround, (i + vec2(0.5, 0.5)) * px), b = texture2D(tGround, (i + vec2(1.5, 0.5)) * px);
        vec4 c = texture2D(tGround, (i + vec2(0.5, 1.5)) * px), d = texture2D(tGround, (i + vec2(1.5, 1.5)) * px);
        groundTilt = vec2(b.x - a.x + d.x - c.x, c.x - a.x + d.x - b.x) * 0.5 / uMap.y;
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }
      // the country's own green there (rgb), and the field of flowers it lies in (core/fields.js): how much of it, and which
      uniform sampler2D tLook;
      vec3 countryAt(vec2 p, out float field, out int which) {
        vec4 l = texture2D(tLook, ((p - uMapOrigin) / uMap.y + 0.5) / uMap.x);
        float f = floor(l.a * 255.0 + 0.5); which = int(floor(f / 32.0)); field = mod(f, 32.0) / 31.0; return l.rgb * 2.0;
      }
      // what grows in drifts there: one of the three pictures of it (DRIFTS)
      uniform sampler2D tDrift;
      vec4 driftAt(vec2 p, float which) { vec2 t = ((p - uMapOrigin) / uMap.y + 0.5) / uMap.x; return texture2D(tDrift, vec2(t.x, (t.y + which) / 3.0)); }
`;

/** The material both fields share: a Lambert material whose vertex shader places the tufts. */
function grassMaterial(map) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGround: { value: map }, tLook: { value: lookTex }, tDrift: { value: driftTex }, uMapOrigin: mapU.origin, uMap: mapU.size, uTime: timeU, uWind: windU, uGusts: gustU, uWay: windWayU, uCamG: camU, uSeason: seasonU, uYearHere: yearHereU, uFreshSnow: wxU.fresh, uFieldAt: groundU.flowers, uFieldOut: groundU.bloom, uFieldCol: { value: FIELDS.map((f) => new THREE.Vector3(...f[3])) } });
    sh.vertexShader = SEASON_GLSL + 'uniform vec2 uYearHere;\n' + `
      uniform sampler2D tGround; uniform vec2 uMapOrigin; uniform float uTime; uniform float uWind; uniform float uGusts; uniform vec3 uWay; uniform vec3 uCamG;
      uniform float uFieldAt; uniform float uFieldOut; uniform vec3 uFieldCol[${FIELDS.length}];
      uniform float uSpacing; uniform float uInner; uniform vec2 uFade; uniform float uScale; uniform float uDensity; uniform float uCalm;
      attribute vec2 aCell;
      varying float vGust;
      uniform float uFreshSnow; varying float vSnowy;
    ` + GROUND_GLSL + `
      // how cold a spot is as the ground's snow has it, in the same broad drifts (world/terrain.js, seasonIn): white tufts stand on white ground, green ones on green.
      // (Until 2026-12-25 every tuft wore the snow of the spot where you stood: at the edge of the cold a green slope bore white grass)
      float cn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 s = vec4(i, i + 1.0);
        vec4 h = fract(sin(vec4(dot(mod(s.xy, 1024.0), vec2(127.1, 311.7)), dot(mod(s.zy, 1024.0), vec2(127.1, 311.7)), dot(mod(s.xw, 1024.0), vec2(127.1, 311.7)), dot(mod(s.zw, 1024.0), vec2(127.1, 311.7)))) * 43758.5453);
        return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
      float coldOf(float c, vec2 p) { c = chillNow(c, uYearHere); return c < 0.25 ? c : c + (cn(p * 0.045) * 0.6 + cn(p * 0.11) * 0.4 - 0.5) * 0.3; }

    ` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          // which world cell this copy stands in, and where in it
          vec2 cell = floor(uCamG.xz / uSpacing) + aCell;
          float h1 = pick(cell), h2 = pick(cell + 17.13), h3 = pick(cell + 31.71);
          vec2 base = (cell + vec2(h1, h2)) * uSpacing;
          float d = distance(base, uCamG.xz);
          // thin out with distance (each tuft at its own distance), and leave the middle to the dense field
          float cut = mix(uFade.x, uFade.y, sqrt(h3));
          float k = (1.0 - smoothstep(cut - 5.0, cut, d)) * smoothstep(uInner - 3.0, uInner, d);
          k *= step(pick(cell + 53.7), uDensity); // the settings keep this share of the tufts (by the tier: setGrassTier)
          vec4 g = vec4(0.0); float chill = 0.0, field = 0.0; vec3 own3 = vec3(1.0); int which = 0;
          if (k > 0.0) {
            g = groundAt(base); own3 = countryAt(base, field, which);
            transformedNormal = normalMatrix * vec3(-groundTilt.x, 1.0, -groundTilt.y); // (lit as the slope it grows on; as level ground until 2026-12-25, and where the tufts ended the hill changed its tone)
            k *= smoothstep(0.25, 0.6, g.y); // (keep off paths, sand and rock)
            // the climate (g.z cold, g.w dry): grass thins out where snow lies, tuft by tuft, and is gone under a snowfield
            chill = coldOf(g.z, base); k *= 1.0 - smoothstep(0.4, 0.62, chill + (h1 - 0.5) * 0.16);
          }
          vGust = 0.0; vSnowy = max(uFreshSnow, 0.79 * smoothstep(0.47, 0.6, chill));
          if (k <= 0.0) transformed = vec3(base.x, -1e4, base.y); // (does not show: nothing more to work out)
          else {
          // meadow patches that flow into each other: lush, dark, taller grass in drifts, sunlit shorter turf between, and
          // here and there a stand of long meadow grass (where the seed heads grow: plantField's 'seedgrass')
          vec4 grown = driftAt(base, 0.0); // (lush, long, tone: DRIFTS)
          float drift = grown.x, stand = smoothstep(0.56, 0.74, grown.y);
          float tall = mix(0.22, 0.44, h3 * 0.4 + drift * 0.6) /* (the short turf between the drifts was 13 cm and showed as a bare lawn) */ * (1.0 + stand * 1.1) * uScale * k * (1.0 + g.w * 0.45) * (1.0 - 0.3 * field); // (taller on the heath; shorter in a field of flowers, which stand over it)
          float ang = h1 * 6.2832;
          vec3 p = position;
          // (thinned-away tufts shrink to nothing sideways too: flat, they would stick out of a slope)
          p.xz *= mix(0.8, 1.3, h2) * uScale * (1.0 + smoothstep(uFade.x, uFade.y, d) * 0.8) * smoothstep(0.0, 0.2, k);
          p.y *= tall;
          p.xz = vec2(cos(ang) * p.x - sin(ang) * p.z, sin(ang) * p.x + cos(ang) * p.z);
          // wind: the same sway and rolling gusts as the other plants
          float wv = sin(uTime * 1.7 + base.x * 0.31 + base.y * 0.23) * 0.6 + sin(uTime * 3.1 + base.x * 0.8 - base.y * 0.5) * 0.25;
          float gb = dot(base, uWay.xy) * 0.075 + uWay.z - uTime * 0.9 + sin(base.x * 0.043 - base.y * 0.061 + uTime * 0.13) * 2.2;
          float gust = pow(0.5 + 0.5 * sin(gb), 4.0) * (0.55 + 0.45 * sin(base.y * 0.021 + base.x * 0.013 + uTime * 0.07)) * uGusts;
          vGust = gust * min(uWind, 1.6);
          float bend = (wv + gust * 1.8) * uWind * position.y * position.y * tall * 0.55;
          p.xz += uWay.xy * bend * 1.12;
          transformed = vec3(base.x + p.x, g.x - 0.04 + p.y, base.y + p.z);
          // dark roots, sunlit tips, and a little colour drift from tuft to tuft
          // (deep green where the grass is lush, warm yellow-green where it is short and sunlit, gold-tipped in a stand)
          vec3 tuftTint = mix(vec3(0.66, 0.86, 0.68), vec3(1.14, 1.05, 0.78), smoothstep(0.2, 0.8, drift * 0.75 + h2 * 0.25)) * (0.82 + 0.3 * h2);
          tuftTint = mix(tuftTint, vec3(1.22, 1.08, 0.66), stand * 0.35) * own3;
          { float tone = grown.z; // (emerald, sage, gold: patches you can see across a slope)
            tuftTint *= mix(mix(vec3(0.72, 1.0, 0.74), vec3(0.92, 0.96, 0.86), smoothstep(0.25, 0.5, tone)), vec3(1.18, 1.08, 0.72), smoothstep(0.55, 0.8, tone)); }
          { vec2 wq = base / 46.0 + 11.0; float wn = vn2(wq); tuftTint *= mix(vec3(0.86, 0.98, 0.9), vec3(1.24, 1.07, 0.66), smoothstep(0.3, 0.72, wn)); } // (MEADOW_WARM: as the ground under it, world/terrain.js meadowWarm)
          float dryK = smoothstep(0.2, 0.75, clamp(g.w + droughtNow(g.z, uYearHere), 0.0, 1.0));
          tuftTint *= mix(vec3(1.0), vec3(1.34, 1.1, 0.6), dryK); // gold on the heath (and in a warm country's drought); (by the ground's own curve, world/terrain.js: half-dry heath grew lime blades on gold ground)
          tuftTint = mix(tuftTint, vec3(1.05, 1.1, 1.0), smoothstep(0.25, 0.5, chill) * 0.5); // frosted pale toward the snow
          // a blade: dark at its root, down in the shade of the others (the deeper the grass, the darker), a fresh green up its
          // length, sunlit at the tip; each blade a little its own hue, warmer or cooler, and here and there a dry one
          float bt = color.r, own = color.g;
          leafThin = bt * bt; // (light comes through the upper half of a blade)
          vec3 bc = mix(vec3(0.12, 0.2, 0.06), vec3(0.4, 0.54, 0.17), smoothstep(0.0, 0.5, bt));
          bc = mix(bc, vec3(0.86, 0.86, 0.38), smoothstep(0.4, 1.0, bt)); // (a warm, sunlit gold-green tip)
          bc = mix(bc, bc * vec3(0.62, 0.7, 0.6), (1.0 - smoothstep(0.0, 0.45, bt)) * smoothstep(0.15, 0.4, tall)); // (the deep grass's dark floor)
          bc *= mix(vec3(0.9, 1.0, 1.08), vec3(1.12, 1.04, 0.8), own);
          bc = mix(bc, vec3(0.62, 0.56, 0.3) * (0.55 + 0.6 * bt), step(0.94, own) * 0.8);
          bc = mix(bc, vec3(0.66, 0.6, 0.36) * (0.5 + 0.62 * bt), dryK * 0.55); // (dry country's blades are straw themselves: a green blade under a gold tint came out lime, most of all on Low's thin grass)
          bc = mix(bc, mix(vec3(0.4, 0.5, 0.16), vec3(0.62, 0.52, 0.25), dryK), uCalm);
          vColor.rgb = bc * tuftTint;
          // (the tints multiply: a warm tip, the meadow's warmth and the heath's gold together went lemon yellow; keep a blade's
          // colour no more saturated than a ripe straw, and no brighter than white)
          { float mx = max(vColor.r, max(vColor.g, vColor.b)), mn = min(vColor.r, min(vColor.g, vColor.b)), sat = (mx - mn) / max(mx, 0.001);
            if (sat > 0.68) vColor.rgb = mx - (mx - vColor.rgb) * (0.68 / sat);
            vColor.rgb *= min(1.0, 1.0 / max(mx, 0.001)); }
          vColor.rgb = mix(vec3(dot(vColor.rgb, vec3(0.299, 0.587, 0.114))), vColor.rgb, 0.86); // (a little softer, as the ground under it)
          // (in a field of flowers, further off than they are drawn one by one, nearly every tuft carries their colour: plain green ones hid the field that the ground wears from there on)
          if (field > 0.02) {
            float bl = field * uFieldOut * smoothstep(uFieldAt * 0.6, uFieldAt + 4.0, d) * step(pick(cell + 71.9), 0.9) * smoothstep(-0.1, 0.3, bt);
            vColor.rgb = mix(vColor.rgb, uFieldCol[which] * (0.8 + 0.3 * own), bl); leafThin *= 1.0 - bl;
          }
          }
        }`);
    sh.fragmentShader = 'varying float vGust;\nvarying float vSnowy;\n#define SNOW_AMOUNT vSnowy\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1.0 + vGust * 0.2;`);
    farHaze(sh); // (the same haze as the ground it grows on: until 2026-12-25 it had more, the haze that pools in low ground, and from 50 m off it stood pale on a deep green or golden hill)
    sh.uniforms.uSpacing = { value: mat.userData.spacing };
    sh.uniforms.uDensity = mat.userData.keep; sh.uniforms.uCalm = mat.userData.even;
    sh.uniforms.uInner = { value: mat.userData.inner };
    sh.uniforms.uFade = { value: new THREE.Vector2(...mat.userData.fade) };
    sh.uniforms.uScale = mat.userData.size;
  };
  return mat;
}

// ── what is drawn of a field ──
// Its copies stand on a grid round the camera, in rings. A ring is sorted by direction and listed twice over, so that the slice of it the camera sees
// is one run in the list, wherever it begins: one draw, and nothing behind you is worked out (2026-12-25: until then every copy was, all round you,
// and seven in ten were behind you or beside the picture). Close about the camera all are drawn: there a copy is wider than a slice.
const RINGS = [0, 5, 20, Infinity], SLICES = 720, corner = new THREE.Vector3();
/** The slice of the directions round it that a camera's picture holds, whatever the height of the land: [from, how wide]. (Looking steeply down, all.) */
function sliceSeen(cam) {
  const e = cam.matrixWorld.elements, ahead = Math.atan2(-e[10], -e[8]); let lo = 0, hi = 0;
  if (!cam.isPerspectiveCamera || Math.hypot(e[12] - camU.value.x, e[14] - camU.value.z) > 0.5) return [0, TAU]; // (the grid lies round the player's own camera)
  for (let i = 0; i < 4; i++) {
    corner.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).applyMatrix4(cam.projectionMatrixInverse).transformDirection(cam.matrixWorld);
    const a = Math.atan2(corner.z, corner.x) - ahead, b = a - TAU * Math.round(a / TAU); if (b < lo) lo = b; if (b > hi) hi = b;
  }
  return hi - lo > 3 ? [0, TAU] : [ahead + lo, hi - lo];
}
/** The meshes of a field: `tuft` once in every cell from `inner` to `reach` metres round the camera (`far`: a lighter one of the same size, for the rings from `from` on); `lean`: how far the wind may carry its tips (m), `grow`: how many times its size it may be drawn. */
export function layOut(tuft, mat, { spacing, inner = 0, reach, grow, lean, far = tuft, rings = RINGS, from = rings.length - 2 }) {
  tuft.computeBoundingBox(); const bb = tuft.boundingBox, off = spacing * Math.SQRT2; // (a copy may stand that far from where its cell is reckoned)
  const wide = off + lean + grow * Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z), out = [];
  for (let q = 0; q < rings.length - 1; q++) {
    const r0 = Math.max(rings[q], inner - off), r1 = Math.min(rings[q + 1], reach + off), list = [], n = Math.ceil(r1 / spacing); if (r1 <= r0) continue;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const d = Math.hypot(i, j) * spacing; if (d >= r0 && d < r1) list.push([i, j, (Math.atan2(j, i) + TAU) % TAU]); }
    list.sort((a, b) => a[2] - b[2]);
    const N = list.length, cells = new Float32Array(N * 4), at = new Uint32Array(SLICES * 2 + 1); // (`at`: how many of the list come before each half degree)
    for (let k = 0; k < N * 2; k++) { const c = list[k % N]; cells[k * 2] = c[0]; cells[k * 2 + 1] = c[1]; }
    for (let s = 0, k = 0; s <= SLICES * 2; s++) { while (k < N * 2 && list[k % N][2] + (k < N ? 0 : TAU) < (s / SLICES) * TAU) k++; at[s] = k; }
    const g = new THREE.InstancedBufferGeometry(), data = new THREE.InstancedInterleavedBuffer(cells, 2), m = new THREE.Mesh(g, mat);
    { const it = q >= from ? far : tuft; g.index = it.index; Object.entries(it.attributes).forEach(([name, v]) => g.setAttribute(name, v)); }
    let now = new THREE.InterleavedBufferAttribute(data, 2, 0), spare = new THREE.InterleavedBufferAttribute(data, 2, 0); // (two, taking turns: three looks whether it is another one, not whether it begins elsewhere)
    g.setAttribute('aCell', now); g.instanceCount = N; m.userData.copies = N;
    const pad = r0 > wide ? Math.asin(wide / r0) : Math.PI;
    if (pad < 1.2) m.onBeforeRender = (_r, _s, cam) => {
      const [from, width] = sliceSeen(cam), all = width + pad * 2 >= TAU, a = (((from - pad) % TAU) + TAU) % TAU;
      const k0 = all ? 0 : at[Math.floor((a / TAU) * SLICES)], k1 = all ? N : at[Math.min(SLICES * 2, Math.ceil(((a + width + pad * 2) / TAU) * SLICES))];
      g.instanceCount = k1 - k0;
      if (now.offset !== k0 * 2) { [now, spare] = [spare, now]; now.offset = k0 * 2; g.setAttribute('aCell', now); }
    };
    m.frustumCulled = false; // placed in the shader round the camera
    m.layers.set(1);         // small plants live on layer 1
    m.receiveShadow = true;
    scene.add(m); out.push(m);
  }
  return out;
}
export const takeUp = (list) => { for (const m of list) { scene.remove(m); m.geometry.dispose(); } list.length = 0; };
function field(map, color, F) {
  const mat = bothSides(weatherize(grassMaterial(map), 'lam'));
  mat.userData = F;
  F.keep = { value: 1 }; F.size = { value: 1 }; F.even = { value: 0 };
  mat.color = color; // shared, so the seasons tint both fields at once
  mat.customProgramCacheKey = () => 'grassfield-' + F.spacing;
  return { meshes: [], mat, F };
}

// The fields: thick grass near you (a tuft every 0.32 m, each spread over its own cell and its neighbours', out to about 17 m), further tufts out to 70 m, broader
// bladed so they do not shimmer, and on Ultra a third, broader still, out to 110 m: the slopes across a valley have grass on them, not a picture of it. By the settings (0 Low .. 3 Ultra), more blades to a tuft and more bends in a blade;
// broader blades on the lower settings, drawn at a lower resolution (thin ones fell between the pixels and were lost), and on Low broader, taller tufts too: with
// a third of the blades, the same number has to cover the ground.
// (The kit's grass clump, broad textured blades, is no longer drawn: the owner asked for thin ones, 2026-12-04.)
const NEAR = { spacing: 0.32, inner: -10, fade: [8, 17], scale: [1.35, 1.25, 1.2, 1.2], width: [0.021, 0.014, 0.0085, 0.0085], spread: [0.24, 0.2, 0.17, 0.17], blades: [8, 12, 16, 20], segs: [3, 3, 4, 4], calm: [0, 0, 0, 0] };
const FAR = { spacing: 0.85, inner: 12, fade: [30, 70], scale: [1.75, 1.55, 1.45, 1.45], width: [0.042, 0.026, 0.016, 0.016], spread: [0.46, 0.38, 0.3, 0.3], blades: [5, 6, 8, 10], segs: [2, 2, 3, 3], calm: [0.35, 0.2, 0, 0] };
const OUTER = { spacing: 1.25, inner: 46, fade: [74, 110], scale: [1, 1, 1, 1.9], width: [0, 0, 0, 0.036], spread: [0, 0, 0, 0.42], blades: [0, 0, 0, 8], segs: [2, 2, 2, 2], calm: [0, 0, 0, 0.6] }; // (calm: how far its blades keep to one colour from foot to tip. Pale tips over a dark floor, a hundred metres off, looked like frost)
// (the share of the tufts kept: on Low more than the old sparse setting's third, as each has fewer blades; the gaps showed)
const KEEP = [0.6, 0.8, 1, 1];
const fields = [];
let tier = -1;
/** Build the fields; returns the material whose colour the seasons tint. */
export function buildGrassField() {
  const map = groundMap(), color = new THREE.Color(1, 1, 1);
  fields.push(field(map, color, NEAR), field(map, color, FAR), field(map, color, OUTER));
  setGrassTier(3);
  return fields[0].mat;
}
/** The grass's detail by the settings: 0 (Low, or drawn without a graphics card) to 3 (Ultra). */
export function setGrassTier(t) {
  if (t === tier || !fields.length) return;
  tier = t; setMapSize(MAPS[t]);
  if (!landed) darkFloor();
  for (const f of fields) {
    const { F, mat, meshes } = f;
    F.keep.value = KEEP[t]; F.size.value = F.scale[t]; F.even.value = F.calm[t];
    takeUp(meshes); f.tuft = null;
    if (!F.blades[t]) continue;
    f.tuft = tuftGeo(F.blades[t], F.segs[t], F.width[t], F.spread[t], 7 + t);
    meshes.push(...layOut(f.tuft, mat, { spacing: F.spacing, inner: Math.max(0, F.inner - 3), reach: F.fade[1], grow: 1.3 * F.scale[t], lean: 1 }));
  }
}
/** For tests: what the grass knows of a spot: its country's green (red, green, blue, each round 1), which field of flowers it lies in and how much (0..1), how well grass grows there (0..1), and what grows in drifts (DRIFTS, 0..1); null off the map. */
export function grassLookAt(x, z) {
  const i = Math.round(x / MAP_STEP) - mapIx, j = Math.round(z / MAP_STEP) - mapIz, o = (j * MAP_N + i) * 4;
  return i >= 0 && j >= 0 && i < MAP_N && j < MAP_N ? { green: [0, 1, 2].map((k) => lookData[o + k] / 127.5), kind: lookData[o + 3] >> 5, amount: (lookData[o + 3] & 31) / 31, grass: mapData[o + 1], drifts: Object.fromEntries(DRIFTS.map((name, k) => [name, driftData[o + (k >> 2) * MAP_N * MAP_N * 4 + (k & 3)] / 255])) } : null;
}
/** For tests and tools: the grass's tier, and each field's copies, blades and points. */
export const grassView = () => ({ tier, map: MAP_N, fields: fields.filter((f) => f.tuft).map(({ meshes, tuft, F }) => ({ spacing: F.spacing, copies: meshes.reduce((n, m) => n + m.userData.copies, 0), drawn: meshes.reduce((n, m) => n + m.geometry.instanceCount, 0), blades: F.blades[tier], wide: F.spread[tier], points: tuft.attributes.position.count })) });

// ── the meadow's plants: flowers and herbs among the grass, everywhere it grows ──
// (the owner's meadow picture, 2026-12-04: daisies, buttercups, purple and pink spikes, broad-leaved weeds and long grass in
// seed, in drifts across all the open land.) Placed on the GPU as the grass is, each kind its own field of copies on a
// grid round the camera, kept where that kind's patch of noise says so (and a few strays), and where the country suits it.
// The vertex colours are the plant's own; a vertex whose blue is above 1.5 takes one of the kind's three colours
// (chosen per clump), times its red (so a spike can be dark at its foot and pale at its tip).
export const plantU = { bloom: { value: 1 }, flowers: { value: 1 } };
const V3 = (r, g, b) => [r, g, b];
function geo(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // (lit from above, as the grass)
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
/** A builder of one plant's triangles. */
function shape() {
  const pos = [], col = [], idx = [];
  const v = (x, y, z, c) => { pos.push(x, y, z); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
  return {
    /** A blade, stem or leaf: a strip from (x0, z0) at y0 up to a point, `w` wide at its foot, bent `lean` toward `a`. */
    blade(x0, z0, y0, h, w, a, lean, c0, c1, segs = 2, bumps = 0) {
      const ca = Math.cos(a), sa = Math.sin(a);
      let prev = null;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs, ww = w * (1 - t) * (bumps ? 0.55 + 0.45 * Math.abs(Math.sin(t * Math.PI * bumps)) : 1), off = lean * t * t, cx = x0 + ca * off, cz = z0 + sa * off, y = y0 + h * t, c = c0.map((q, i) => q + (c1[i] - q) * t);
        const row = s < segs ? [v(cx - sa * ww, y, cz + ca * ww, c), v(cx + sa * ww, y, cz - ca * ww, c)] : [v(cx, y, cz, c)];
        if (prev) { if (row.length === 2) idx.push(prev[0], prev[1], row[0], prev[1], row[1], row[0]); else idx.push(prev[0], prev[1], row[0]); }
        prev = row;
      }
    },
    /**
     * A flower's face: `n` petals, broad and rounded at their ends, round a raised eye; tipped `tilt`, turned `a`, at (x, y, z). `cup` lifts the petals' ends, `eye` is the
     * eye's size. Every petal is folded along its middle, one half a shade darker: all is lit from above alike, so what is not in its colours does not show.
     * (A star of spikes until 2026-12-25; as many triangles.) `light`: its petals grown together at their feet, and a flat eye, for half the points.
     */
    flower(x, y, z, r, n, tilt, a, cEye, mark, { cup = 0, eye = 0.24, wide = 0.94, light = false } = {}) {
      const ct = Math.cos(tilt), st = Math.sin(tilt), ca = Math.cos(a), sa = Math.sin(a), shade = (k) => [k, 1, mark];
      const put = (dx, dy, dz, c) => { const yy = dy * ct - dz * st, zz = dy * st + dz * ct; return v(x + dx * ca - zz * sa, y + yy, z + dx * sa + zz * ca, c); };
      const foot = put(0, 0, 0, shade(0.7)), half = (Math.PI / n) * wide;
      if (light) {
        const edge = [], q = [0, 1, 2, 3].map((k) => [Math.cos(k * Math.PI / 2) * eye * r, Math.sin(k * Math.PI / 2) * eye * r]);
        for (let i = 0; i < n * 2; i++) { const b = (i / (n * 2)) * TAU, out = i % 2 ? 0.66 : 1; edge.push(put(Math.cos(b) * out * r, out * cup * r, Math.sin(b) * out * r, shade(i % 2 ? 0.84 : 1))); }
        edge.forEach((e, i) => idx.push(foot, e, edge[(i + 1) % edge.length]));
        const m = q.map(([ex, ez]) => put(ex, (0.05 + cup * 0.3) * r + 0.004, ez, cEye)); idx.push(m[0], m[1], m[2], m[0], m[2], m[3]);
        return;
      }
      for (let i = 0; i < n; i++) {
        const q = (i / n) * TAU, own = i % 2 ? 0.05 : -0.03, at = (rr, da, up, k) => put(Math.cos(q + da) * rr * r, up * cup * r, Math.sin(q + da) * rr * r, shade(k + own));
        const L = at(0.78, -half, 0.75, 0.86), T = at(1, 0, 1, 1), R = at(0.78, half, 0.75, 1);
        idx.push(foot, L, T, foot, T, R);
      }
      const up = 0.07 + cup * 0.3, top = put(0, up * r + 0.004, 0, cEye), rim = [0, 1, 2, 3].map((k) => put(Math.cos(k * Math.PI / 2) * eye * r, (up - 0.05) * r + 0.004, Math.sin(k * Math.PI / 2) * eye * r, cEye.map((c) => c * 0.82)));
      for (let k = 0; k < 4; k++) idx.push(top, rim[k], rim[(k + 1) % 4]);
    },
    /**
     * A spike of florets from y0 up: `rows` whorls of `per` petals, broad at the foot, closing to a point; each hangs over the one below, turned half a petal from it,
     * dark at the stem and in the notches between its petals, bright at their ends.
     */
    spike(x, z, y0, h, r, turn, rows, per) {
      const step = h / rows;
      for (let k = 0; k < rows; k++) {
        const t = k / (rows - 1), y = y0 + h * t * 0.93, rr = r * (1 - 0.8 * t ** 1.5), a0 = turn + (k % 2) * (Math.PI / per), top = v(x, y + step * 1.25, z, [0.5 + 0.4 * t, 1, 2]), ring = [];
        for (let i = 0; i < per * 2; i++) { const a = a0 + (i / (per * 2)) * TAU, out = i % 2 ? 0.5 : 1; ring.push(v(x + Math.cos(a) * rr * out, y + step * (i % 2 ? 0.35 : -0.15), z + Math.sin(a) * rr * out, [i % 2 ? 0.55 + 0.3 * t : 0.95 + 0.35 * t, 1, 2])); }
        for (let i = 0; i < ring.length; i++) idx.push(top, ring[i], ring[(i + 1) % ring.length]);
      }
    },
    build: () => geo(pos, col, idx),
  };
}
const STEM = V3(0.3, 0.5, 0.2), LEAF = V3(0.26, 0.46, 0.18), LEAF2 = V3(0.4, 0.62, 0.26);
/** A clump of one kind (`light`: fewer petals and florets, the same flowers in the same places: for those more than 20 m off, and on Low for all but the nearest). */
function plantGeo(kind, light) {
  const S = shape(), R = mulberry(kind.length * 977 + 13);
  if (kind === 'daisy' || kind === 'buttercup') {
    const daisy = kind === 'daisy', n = daisy ? 5 : 6;
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * 0.22, x = Math.cos(a) * d, z = Math.sin(a) * d, h = (daisy ? 0.2 : 0.24) + R() * 0.22, la = R() * TAU;
      S.blade(x, z, 0, h, 0.007, la, 0.03, STEM, STEM, 1);
      // (the petals are the field's colour, as the spike's: a blue over 1.5 marks them, and red is their shade)
      if (daisy) S.flower(x + Math.cos(la) * 0.03, h, z + Math.sin(la) * 0.03, 0.07, light ? 6 : 9, 0.25 + R() * 0.4, R() * TAU, V3(1.2, 0.85, 0.15), 2, { cup: -0.06, eye: 0.3, light });
      else S.flower(x + Math.cos(la) * 0.03, h, z + Math.sin(la) * 0.03, 0.05, 5, 0.25 + R() * 0.4, R() * TAU, V3(1.1, 0.75, 0.05), 2, { cup: 0.42, eye: 0.26, wide: 1.06, light });
    }
    for (let i = 0; i < 5; i++) S.blade(0, 0, 0, 0.1, 0.02, (i / 5) * TAU + R(), 0.09, LEAF, LEAF2, 1);
  } else if (kind === 'spike') {
    for (let i = 0; i < 3; i++) {
      const a = R() * TAU, d = R() * 0.14, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.5 + R() * 0.35, turn = R() * TAU;
      S.blade(x, z, 0, h * 0.6, 0.008, turn, 0.0, STEM, STEM, 1);
      S.spike(x, z, h * 0.4, h * 0.6, 0.056, turn, light ? 5 : 8, light ? 3 : 4); // (florets in whorls. Three crossed strips until 2026-12-25: close by, plain flat blades of blue)
    }
    for (let i = 0; i < 7; i++) S.blade(0, 0, 0, 0.16, 0.025, (i / 7) * TAU + R(), 0.12, LEAF, LEAF2, 1);
  } else if (kind === 'rosette') {
    // a broad-leaved weed (a plantain): leaves lying out low round the middle
    for (let i = 0; i < 7; i++) S.blade(0, 0, 0.01, 0.07 + R() * 0.05, 0.05 + R() * 0.02, (i / 7) * TAU + R() * 0.5, 0.17 + R() * 0.06, LEAF, LEAF2, 2);
  } else if (kind === 'seedgrass') {
    // long grass gone to seed (reworked 2026-12-04, the owner: "grasses need rework"; the heads were broad cream plumes):
    // tall hair-thin stalks, each with a slender head of small green-gold spikelets, nodding over a little
    for (let i = 0; i < 4; i++) {
      const a = R() * TAU, d = R() * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.55 + R() * 0.4, la = R() * TAU, lean = 0.05 + R() * 0.1;
      S.blade(x, z, 0, h, 0.0035, la, lean, V3(0.36, 0.5, 0.2), V3(0.6, 0.62, 0.32), 3);
      const tx = x + Math.cos(la) * lean, tz = z + Math.sin(la) * lean;
      for (let k = 0; k < 2; k++) S.blade(tx, tz, h - 0.015, 0.075 + R() * 0.035, 0.0065, la + k * Math.PI / 2, 0.035, V3(0.5, 0.56, 0.27), V3(0.78, 0.74, 0.44), 4, 3);
    }
    for (let i = 0; i < 4; i++) S.blade(0, 0, 0, 0.18 + R() * 0.1, 0.008, (i / 4) * TAU + R(), 0.1, LEAF, LEAF2, 2);
  }
  return S.build();
}

// each kind: how far apart its copies stand (m), its patches (size in m, and the noise's cut: how much of the land), the
// strays beyond them, its size, its three colours, whether it is a flower (the wildflower setting, the bloom where you
// are), the country it likes (`dry`: more on the heath, or fewer), and whether it grows in the grass's stands of long grass
const KINDS = {
  // (`fields`: the flower's colours, three shades each, one set to a field some 60 to 100 m across: white daisies here, pink
  // cosmos over the rise, then orange, then blue. The owner, 2026-12-12: "more different kind of flower", for show only, not
  // to pick. The same three shapes and the same cost: only the colour changes. docs/beauty-and-discovery.md F3)
  daisy: { ...DRIFTING.daisy, spacing: 0.75, size: [1.15, 1.7], flower: true, lift: 1.15,
    fields: [['#ffffff', '#fff7e6', '#f3f7ff'], ['#ff8fc7', '#ffb6dc', '#f06aa8'], ['#ffb030', '#ff8c2a', '#ffd23c'], ['#6f8cff', '#8fa8ff', '#5a6fe0']] }, // daisies, cosmos, marigolds, cornflowers
  buttercup: { ...DRIFTING.buttercup, spacing: 0.8, size: [1.1, 1.6], flower: true, lift: 1.15,
    fields: [['#ffd91f', '#ffc81a', '#ffe45c'], ['#f0402a', '#ff5a36', '#d92b2b'], ['#fff0f5', '#ffd0e0', '#ffffff'], ['#9a6be0', '#b48af0', '#7c4fd0']] }, // buttercups, poppies, anemones, violets
  spike: { ...DRIFTING.spike, spacing: 1.2, size: [1.05, 1.6], flower: true,
    fields: [['#7b5bd6', '#c46fd0', '#e58fc9'], ['#ff8fb8', '#ffc0d8', '#fff4f8'], ['#4a66e0', '#6f8cf0', '#8fb0ff'], ['#ffc428', '#ff9a2e', '#ff6a3a']] }, // lupins, foxgloves, delphiniums, red-hot pokers
  rosette: { spacing: 1.5, patch: 5, cut: 0.5, stray: 0.08, size: [1.3, 2.0], flower: false, dry: -0.05 },
  seedgrass: { spacing: 0.95, patch: 14, cut: 0.6, stray: 0.02, size: [0.85, 1.2], flower: false, dry: 0.1, stand: true },
};
function plantMaterial(map, kind, K, fade) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const fields = K.fields || [['#ffffff', '#ffffff', '#ffffff']];
  const pal = []; for (let f = 0; f < 4; f++) for (const c of fields[f % fields.length]) pal.push(new THREE.Color(c).multiplyScalar(K.lift || 1));
  const stand = K.stand ? `drift = max(drift, smoothstep(0.56, 0.74, ${driftOf('long')}) * 0.9);` : '';
  // (the flowers are not thinned with the grass: every copy is worked out by the graphics card whether it shows or not, so on
  // Low, where the grass is at a third, two flowers in three were paid for and hidden, and the land was the greener for it)
  const dens = K.flower ? 'max(uDensity, 0.85)' : 'uDensity';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tGround: { value: map }, tLook: { value: lookTex }, tDrift: { value: driftTex }, uMapOrigin: mapU.origin, uMap: mapU.size, uTime: timeU, uMine: { value: FIELDS.map((f) => (f[1] === kind ? f[2] : -1)) }, uWith: { value: FIELDS.map((f) => (f[4][0] === kind ? f[4][1] + f[4][2] : -1)) }, uWind: windU, uGusts: gustU, uWay: windWayU, uCamG: camU, uSeason: seasonU, uYearHere: yearHereU, uFreshSnow: wxU.fresh,
      uSpacing: { value: K.spacing }, uOpen: windowU, uDensity: grassU.density, uFade: fade, uBloom: K.flower ? plantU.bloom : { value: 1 }, uShow: K.flower ? plantU.flowers : { value: 1 },
      uPatch: { value: new THREE.Vector3(K.cut, K.stray, K.dry) }, uSize: { value: new THREE.Vector2(K.size[0], K.size[1]) },
      uSeed: { value: Object.keys(KINDS).indexOf(kind) * 41.7 + 3.3 }, uPal: { value: pal },
    });
    sh.vertexShader = SEASON_GLSL + 'uniform vec2 uYearHere;\n' + `
      uniform sampler2D tGround; uniform vec2 uMapOrigin; uniform float uTime; uniform float uWind; uniform float uGusts; uniform vec3 uWay; uniform vec3 uCamG;
      uniform float uSpacing; uniform float uDensity; uniform float uFade; uniform float uBloom; uniform float uShow; uniform vec4 uOpen;
      uniform vec3 uPatch; uniform vec2 uSize; uniform float uSeed; uniform vec3 uPal[12]; uniform float uMine[${FIELDS.length}]; uniform float uWith[${FIELDS.length}];
      attribute vec2 aCell;
    ` + GROUND_GLSL + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec2 cell = floor(uCamG.xz / uSpacing) + aCell;
          float h1 = pick(cell + uSeed), h2 = pick(cell + uSeed + 17.13), h3 = pick(cell + uSeed + 31.71);
          vec2 base = (cell + vec2(h1, h2)) * uSpacing;
          float d = distance(base, uCamG.xz);
          // (of the flowers, only as many as are out where you are)
          float k = (1.0 - smoothstep(uFade * 0.6, uFade, d)) * step(pick(cell + uSeed + 53.7), ${dens}) * step(h3, uBloom) * uShow;
          vec4 g = vec4(0.0); float mine = -1.0;
          if (k > 0.0) {
            g = groundAt(base);
            k *= smoothstep(0.45, 0.75, g.y);
            float field; int which; countryAt(base, field, which); bool within = field > 0.02 && pick(cell + uSeed + 23.9) < field * 1.1; // (its edge frays)
            // its patches (and a few strays), more or fewer by the country (g.w: how dry)
            float drift = ${driftOf(kind)};
            ${stand}
            // (in a field of flowers its own kind stands thick, all in its colour, its companion between (uWith: which colour, and how thick behind the point), and hardly any other)
            if (within) { mine = uMine[which]; if (mine < 0.0) { mine = uWith[which]; k *= step(pick(cell + uSeed + 91.3), mine < 0.0 ? 0.05 : fract(mine)); mine = floor(mine); } }
            else k *= max(smoothstep(uPatch.x, uPatch.x + 0.08, drift + (g.w - 0.35) * uPatch.z), step(pick(cell + uSeed + 91.3), uPatch.y));
            // none where it is cold enough for snow
            k *= 1.0 - smoothstep(0.36, 0.5, chillNow(g.z, uYearHere) + (h1 - 0.5) * 0.1);
          }
          if (k <= 0.0) transformed = vec3(base.x, -1e4, base.y); // (does not show, as most copies: nothing more to work out)
          else {
          float sz = mix(uSize.x, uSize.y, h3) * smoothstep(0.0, 0.25, k);
          if (uOpen.w > 0.0) sz *= smoothstep(0.45, 1.25, length(vec2(d, max(0.0, uCamG.y - g.x - uSize.y)))); // (right before the lens it ducks: core/materials.js addWind)
          float ang = h1 * 6.2832;
          vec3 p = position * sz;
          p.xz = vec2(cos(ang) * p.x - sin(ang) * p.z, sin(ang) * p.x + cos(ang) * p.z);
          float wv = sin(uTime * 1.7 + base.x * 0.31 + base.y * 0.23) * 0.6 + sin(uTime * 3.1 + base.x * 0.8 - base.y * 0.5) * 0.25;
          // (the same rolling gusts as the grass, so a gust crosses flowers and grass alike: one wind)
          float fgb = dot(base, uWay.xy) * 0.075 + uWay.z - uTime * 0.9 + sin(base.x * 0.043 - base.y * 0.061 + uTime * 0.13) * 2.2;
          float fgust = pow(0.5 + 0.5 * sin(fgb), 4.0) * (0.55 + 0.45 * sin(base.y * 0.021 + base.x * 0.013 + uTime * 0.07)) * uGusts;
          float bend = (wv + fgust * 1.8) * uWind * p.y * p.y * 0.35;
          p.xz += uWay.xy * bend * 1.12;
          transformed = vec3(base.x + p.x, g.x - 0.03 + p.y, base.y + p.z);
          // its own colours, or (blue over 1.5) one of the kind's three, chosen per clump
          // (which of the kind's four colours: by the field it stands in, a broad noise of its own; a clump in twelve is a stray of another)
          float fld = ${K.flower ? driftOf(kind + ' hue') : '0.5'};
          int fi = int(clamp(floor((fld - 0.26) / 0.48 * 4.0 + step(0.92, pick(cell + uSeed + 7.7)) * (1.0 + floor(h3 * 3.0))), 0.0, 7.0));
          if (fi > 3) fi -= 4;
          if (mine >= 0.0) fi = int(mine + 0.5);
          int pi = fi * 3 + (h2 < 0.34 ? 0 : h2 < 0.67 ? 1 : 2);
          vec3 pc = uPal[pi];
          vColor.rgb = color.b > 1.5 ? pc * color.r : color.rgb * (0.9 + 0.2 * h2);
          }
        }`);
    farHaze(sh);
    sh.fragmentShader = 'uniform float uFreshSnow;\n#define SNOW_AMOUNT uFreshSnow\n' + sh.fragmentShader; // (none grow where the season's snow lies)
  };
  mat.customProgramCacheKey = () => 'meadowplant-' + kind;
  return mat;
}
const plants = [], plantFade = { value: 0 };
/** The meadow's plants out to `reach` metres (rebuilt when the setting changes it; 0: none). */
export function setMeadowReach(reach) {
  if (!mapTex || plantFade.value === reach) return;
  plantFade.value = groundU.flowers.value = reach;
  takeUp(plants);
  if (!reach) return;
  for (const [kind, K] of Object.entries(KINDS)) {
    const mat = K.mat || (K.mat = bothSides(weatherize(plantMaterial(mapTex, kind, K, plantFade), 'lam')));
    plants.push(...layOut(plantGeo(kind), mat, { spacing: K.spacing, reach, grow: K.size[1], lean: 0.8, far: plantGeo(kind, true), from: reach < 20 ? 1 : 2 }));
  }
}
