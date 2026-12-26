// Small things you come upon in the wild (docs/beauty-and-discovery.md, "Fill the world", F5: "small built and natural things every 100 to 150 m, new kinds
// with their own placement so nothing existing moves"): straw hives on a bench in the meadow country, a sheepfold on the heath, a plank walk in the swamp, clay
// jars in the sand, a house of snow. The shapes are world/curioshapes.js's.
//
// The land is ruled into cells of two squares of the wilds a side (115 m); in each, one square may have one thing (`growCurio`), the one nearest a trail if a
// trail runs through the cell. The seed and the land alone say what and where: what suits the country just there, on level ground, clear of the water, the
// trails, everything built, and of the trees and boulders that stood there first. world/wilds.js asks for them as it asks for a square's boulders, and hands
// over the ones round you (`setCurios`); the grass is trodden down about each.
//
// Each kind is drawn with one instanced mesh a part (what stands still, what the wind turns, what is lit at night), made the first time one comes near.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { TAU, hash, smooth } from '../core/math.js';
import { cellOf, streamOf, onRefold, northAt } from '../core/fold.js';
import { latAt } from '../core/lie.js';
import { belts } from '../core/climate.js';
import { WORLD, SPAWN, height, lakeT, lakeAt, lakesNear, clearingAt, trailDist, gladeAt, siteAt, heartAt, coldBase, coldAt, moistAt, dryOf, lushOf, snowOf, tundraOf, snowCold, woodAt, groveAt, cliffsAt, seaAt, beachAt, biomesAt, feltHeight, northness } from '../core/shape.js';
import { fieldAt } from '../core/fields.js';
import { std, weatherize, neonAtNight, timeU, camU, windWayU } from '../core/materials.js';
import { rockAmt, TILE_N, CELL } from './terrain.js';
import { treadGrass } from './grassfield.js';
import { curioGeos } from './curioshapes.js';

const S = TILE_N * CELL, TRIES = 30, EDGE = 5.5;

/**
 * The kinds. `name`: for the `goto` command; `r`: the ground it takes (m, a circle); `want(e)`: how much it belongs to a country (e: envAt below); `at`: 'shore' by a lake's water, 'beach' on
 * the sea's sand; `face`: what its front looks to ('path', 'water', 'wind', or anything); `lie`: it lies along the ground, not upright; `rough`: it may stand on
 * stony ground; `step`: how much the ground may rise across it (m); `sink`: how deep its foot stands; `blocks`: what of it stands in your way ([x, z, r]).
 */
const near = (e, a, b) => (e.trail < 26 ? a : b);
export const CURIOS = {
  hives: { name: 'Three straw hives', r: 1.3, face: 'path', blocks: [[-0.6, 0, 0.36], [0, 0, 0.36], [0.6, 0, 0.36]], want: (e) => e.mild * (0.7 + e.lush * 0.4) * (1 - e.wood * 0.7) },
  cart: { name: 'A hand cart', r: 1.6, face: 'any', blocks: [[0, 0, 0.8]], want: (e) => e.mild * near(e, 0.9, 0.3) + e.dry * near(e, 0.4, 0.1) },
  stooks: { name: 'Sheaves set up to dry', r: 2.3, lie: true, step: 0.6, blocks: [[-1.35, -0.7, 0.5], [0.85, -1.2, 0.5], [1.5, 0.95, 0.5], [-0.5, 1.3, 0.5]], want: (e) => (e.plains * 1.5 + e.dry * 0.45 + e.mild * 0.15) * (1 - e.wood) },
  woodpile: { name: 'A woodpile', r: 1.7, face: 'path', blocks: [[-0.75, -0.35, 0.5], [0, -0.35, 0.5], [0.75, -0.35, 0.5], [0.35, 0.95, 0.3]], want: (e) => (e.mild * 0.9 + e.snow * 0.8 + e.tundra * 0.7) * e.wood },
  well: { name: 'A stone well', r: 1.4, face: 'path', blocks: [[0, 0, 0.85]], want: (e) => (e.mild * 0.6 + e.dry * 0.45 + e.plains * 0.3 + e.B.desert * 0.4) * near(e, 1, 0.35) },
  scarecrow: { name: 'A scarecrow', r: 1.1, face: 'path', blocks: [[0, 0, 0.35]], want: (e) => e.field * 2 + e.plains * 0.7 + e.mild * 0.12 * (1 - e.wood) },
  stack: { name: 'Balanced stones', r: 1.5, rough: true, step: 0.7, blocks: [[0, 0, 0.42], [0.95, 0.35, 0.34]], want: (e) => e.cliffs * 0.9 + e.tundra * 0.7 + e.high * 0.6 + e.dry * 0.25 + e.B.volcanic * 0.4 },
  fold: { name: 'An old sheepfold', r: 3.3, face: 'path', lie: true, rough: true, step: 1.0, blocks: Array.from({ length: 16 }, (_, k) => k).filter((k) => k !== 4).map((k) => [Math.cos((k / 16) * TAU) * 2.6, Math.sin((k / 16) * TAU) * 2.6, 0.45]), want: (e) => (e.dry * 0.8 + e.cliffs * 0.7 + e.tundra * 0.5) * (1 - e.wood) },
  boat: { name: 'A boat turned over', r: 1.9, at: 'shore', face: 'any', lie: true, step: 0.9, blocks: [[0, -0.8, 0.6], [0, 0, 0.65], [0, 0.8, 0.6]], want: (e) => 1 - e.snow * 0.5 },
  fisher: { name: 'A fishing place', r: 1.0, at: 'shore', face: 'water', step: 0.7, blocks: [[-0.1, -0.35, 0.25]], want: (e) => 0.9 * (1 - e.snow * 0.8) },
  ring: { name: 'A ring of mushrooms', r: 1.7, lie: true, blocks: [], want: (e) => e.mild * (e.lush * 1.1 + e.wood * 0.5) },
  glowring: { name: 'A shining ring', r: 2.1, lie: true, step: 0.7, blocks: [], want: (e) => e.B.enchanted * 1.6 },
  sled: { name: 'A sled', r: 1.5, lie: true, step: 0.6, face: 'path', blocks: [[0, 0, 0.55]], want: (e) => e.snow * 1.2 },
  jars: { name: 'Clay jars', r: 1.6, lie: true, step: 0.8, blocks: [[0, 0, 0.45], [0.98, 0.35, 0.35]], want: (e) => e.B.desert * 1.3 },
  camp: { name: 'A cold camp', r: 2.5, face: 'path', step: 0.7, blocks: [[0, 0.9, 0.6], [-1.4, 1.2, 0.45], [1.4, 1.3, 0.45], [-1.05, -0.6, 0.2], [1.05, -0.6, 0.2], [0, -1.7, 0.6]], want: (e) => e.dry * 0.35 + e.tundra * 0.55 + e.mild * 0.22 + e.snow * 0.3 + e.B.desert * 0.5 + e.B.volcanic * 0.4 },
  whirligigs: { name: 'Windmills on sticks', r: 1.2, face: 'path', step: 0.7, blocks: [], want: (e) => e.mild * 0.38 + e.plains * 0.5 + e.cliffs * 0.8 + e.dry * 0.15 },
  cat: { name: 'A stone cat', r: 1.0, face: 'path', blocks: [[0, 0, 0.55]], want: (e) => (e.lush * e.mild * 0.6 + e.grove * 0.9 + e.B.enchanted * 0.8 + e.wood * e.mild * 0.3) * near(e, 1.4, 0.6) },
  planks: { name: 'A plank walk', r: 3.3, lie: true, step: 1.0, blocks: [[0.62, -2.7, 0.15]], want: (e) => e.B.swamp * 1.7 },
  basalt: { name: 'Basalt columns', r: 2.4, lie: true, rough: true, step: 2.0, sink: 0.25, blocks: [[0, 0, 1.5]], want: (e) => e.B.volcanic * 1.5 + e.cliffs * 0.4 },
  sandcastle: { name: 'A sandcastle', r: 1.6, at: 'beach', lie: true, face: 'water', step: 0.6, blocks: [[0, 0, 0.8]], want: () => 1 },
  driftwood: { name: 'Driftwood', r: 2.3, at: 'beach', lie: true, step: 0.9, blocks: [[-1.2, 0, 0.35], [-0.3, 0, 0.35], [0.6, 0, 0.35]], want: () => 1 },
  stump: { name: 'A house in a stump', r: 1.4, face: 'path', step: 0.7, blocks: [[0, 0, 0.65]], want: (e) => e.B.enchanted * 1.3 + e.lush * e.wood * e.mild * 0.9 + e.B.swamp * 0.35 },
  ribs: { name: 'Old bones', r: 4.4, lie: true, step: 1.4, sink: 0.12, blocks: [[-1.3, -2, 0.25], [1.3, -2, 0.25], [-1.5, 0, 0.25], [1.5, 0, 0.25], [0, 4.4, 0.7]], want: (e) => e.B.desert * 0.8 + e.B.volcanic * 0.5 },
  figures: { name: 'Figures in straw hats', r: 1.3, face: 'path', blocks: [[-0.6, 0, 0.35], [0, 0, 0.35], [0.6, 0, 0.35]], want: (e) => (e.grove * 0.8 + e.snow * 0.8 + e.mild * 0.25 + e.tundra * 0.3) * near(e, 1.5, 0.6) },
  flags: { name: 'Flags on a height', r: 3.0, face: 'wind', rough: true, step: 1.3, blocks: [[-2.7, 0, 0.35], [2.7, 0, 0.35]], want: (e) => (e.tundra * 0.8 + e.snow * 0.6 + e.cliffs * 0.7 + e.dry * 0.2) * (0.6 + e.high) * (1 - e.wood * 0.7) },
  picnic: { name: 'A picnic', r: 1.5, lie: true, step: 0.35, sink: -0.025, blocks: [], want: (e) => (e.mild * 0.5 + e.field * 0.8 + e.grove * 0.9) * (1 - e.wood * 0.6) },
  easel: { name: 'An easel', r: 1.3, face: 'any', blocks: [[0, 0, 0.4]], want: (e) => e.field * 0.9 + e.cliffs * 0.5 + e.mild * 0.2 * (1 - e.wood) + e.grove * 0.4 },
  igloo: { name: 'A house of snow', r: 2.5, face: 'path', step: 0.7, sink: 0.1, blocks: [[0, 0, 1.75]], want: (e) => e.snow * 0.9 },
};
const NAMES = Object.keys(CURIOS);

/** What a spot is like, for the kinds' wants (each 0..1). */
function envAt(x, z, h, trail) {
  const base = coldBase(x, z), rain = moistAt(x, z), cold = coldAt(x, z, h, base), snow = snowOf(snowCold(cold, rain)), B = biomesAt(x, z, h, base, rain), odd = Math.max(B.desert, B.swamp, B.volcanic, B.enchanted, B.beach);
  const tundra = tundraOf(cold, snow) * (1 - odd), dry = dryOf(rain) * (1 - snow) * (1 - tundra) * (1 - odd), wood = woodAt(x, z), grove = groveAt(x, z) * (1 - snow), f = fieldAt(x, z);
  return { B, snow: snow * (1 - B.desert), tundra, dry, lush: lushOf(rain), wood, grove, plains: B.plains, cliffs: cliffsAt(x, z), high: smooth(26, 60, h), field: f.amount, trail, mild: (1 - snow) * (1 - tundra) * (1 - odd) * (1 - dry) * (1 - grove * 0.7) };
}

const hosts = new Map();
onRefold(() => hosts.clear());
/** The pair of squares a square belongs to, each way along its own face of the ball, and which of the four it is (0..3). */
const pairOf = (c) => { const a = c.a - c.face * 1009; return { p: (a >> 1) + c.face * 1009, r: c.b >> 1, k: (a & 1) + (c.b & 1) * 2 }; };
/** Is a square the one of its cell that may have a thing: the one with a trail nearest its middle, or any? */
export function curioSquare(ix, iz) {
  const c = cellOf(ix, iz, S), { p, r, k: mine } = pairOf(c), key = p * 1000 + r; let h = hosts.get(key);
  if (h === undefined) {
    h = Math.floor(hash(p * 11 + (WORLD.seed | 0) % 9973, r * 17 + 41) * 4) % 4;
    let best = 34;
    for (let k = 0; k < 4; k++) { const da = (k & 1) - (mine & 1), db = (k >> 1) - (mine >> 1), d = trailDist((ix + 0.5 + da * c.ax[0] + db * c.az[0]) * S, (iz + 0.5 + da * c.ax[1] + db * c.az[1]) * S); if (d < best) { best = d; h = k; } }
    if (hosts.size > 3000) hosts.clear();
    hosts.set(key, h);
  }
  return h === mine;
}

const lieOf = (x, z, r) => { const a = height(x + r, z), b = height(x - r, z), c = height(x, z + r), d = height(x, z - r); return { rise: Math.max(a, b, c, d) - Math.min(a, b, c, d), low: Math.min(a, b, c, d), nx: (b - a) / (2 * r), nz: (d - c) / (2 * r) }; };
/**
 * The thing a square has, or null: the same answer every time. `trees`, `rocks`, `logs`: what stands in it already; `kept(x, z)`: is a camp or a lantern of
 * yours there.
 */
export function growCurio(ix, iz, trees = [], rocks = [], logs = [], kept = () => false) {
  if (!curioSquare(ix, iz)) return null;
  const c = cellOf(ix, iz, S), R = streamOf(c, 0x5C0F1E), x0 = ix * S, z0 = iz * S, rolls = [R(), R(), R()], turn = R(), size = R(), tint = R();
  if (siteAt(x0 + S / 2, z0 + S / 2, 46) || heartAt(x0 + S / 2, z0 + S / 2, 40)) return null; // (a place has things enough of its own)
  // the spots it could stand on, the best first: beside a trail if there is one, where you will pass it
  const spots = [], lakes = lakesNear(x0 + S / 2, z0 + S / 2, S * 2).length > 0;
  for (let k = 0; k < TRIES; k++) {
    const u = (EDGE + R() * (S - 2 * EDGE)) / S, v = (EDGE + R() * (S - 2 * EDGE)) / S, own = R(), { x, z } = c.at(u, v);
    const lt = lakes ? lakeT(x, z) : 9, shore = lt > 1.05 && lt < 1.24, sea = seaAt(x, z) > 0;
    if (lt <= 1.05 || (lt < 1.34 && !shore) || (x - SPAWN.x) ** 2 + (z - SPAWN.z) ** 2 < 45 * 45) continue;
    const td = trailDist(x, z);
    if (td < 4.6 || clearingAt(x, z, false) || gladeAt(x, z) || kept(x, z)) continue;
    const h = height(x, z), beach = sea && beachAt(x, z, h) > 0.45 && h > 0.9;
    if (sea && !beach && h < 2.2) continue;
    spots.push({ x, z, h, td, at: shore ? 'shore' : beach ? 'beach' : undefined, score: (td < 24 ? 1 - td / 40 : 0.25) + own * 0.3 + (shore ? 0.35 : beach ? 0.5 : 0) });
  }
  spots.sort((a, b) => b.score - a.score);
  const { p, r } = pairOf(c), bias = (p + 2 * r) % 5; // (each cell leans to a fifth of the kinds, and its neighbours to other fifths: the same thing twice in sight looks made)
  for (const roll of rolls) {
    if (!spots.length) return null;
    const s0 = spots[0], e = envAt(s0.x, s0.z, s0.h, s0.td), want = NAMES.map((n, i) => (CURIOS[n].at === s0.at ? Math.max(0, CURIOS[n].want(e)) * (i % 5 === bias ? 3 : 1) : 0)), sum = want.reduce((a, b) => a + b, 0);
    if (sum < 0.05) { spots.shift(); continue; }
    let t = roll * sum, i = 0; while (i < want.length - 1 && (t -= want[i]) > 0) i++;
    const kind = NAMES[i], K = CURIOS[kind], s = spots.find((q) => q.at === K.at && fits(q, K, x0, z0, trees, rocks, logs));
    if (s) return Object.assign(setDown(s, kind, K, turn, size, tint, c.yaw), { id: c.id });
  }
  return null;
}
/** Is there room for a kind at a spot, on ground it can stand on? */
function fits(q, K, x0, z0, trees, rocks, logs) {
  const { x, z } = q, r = K.r;
  if (q.td < 3.4 + r || x < x0 + r + 1 || x > x0 + S - r - 1 || z < z0 + r + 1 || z > z0 + S - r - 1) return false;
  const lie = lieOf(x, z, r);
  if (lie.rise > (K.step || 0.5) || lie.rise / (2 * r) > (K.rough ? 0.42 : 0.3)) return false;
  if (!K.rough && rockAmt(q.h, lie.rise / (2 * r), feltHeight(x, z, q.h, northness(x, z, q.h))) > 0.25) return false;
  for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { if (clearingAt(x + dx, z + dz, false)) return false; const lt = lakeT(x + dx, z + dz); if (K.at === 'shore' ? lt < 0.995 : lt < 1.2) return false; if (seaAt(x + dx, z + dz) > 0 && height(x + dx, z + dz) < 0.5) return false; }
  if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (r + 1.4 + (t.br || 0)) ** 2)) return false;
  if (rocks.some((k) => (k.x - x) ** 2 + (k.z - z) ** 2 < (r + k.s * 0.9) ** 2)) return false;
  return !logs.some((l) => (l.x - x) ** 2 + (l.z - z) ** 2 < (r + l.len / 2) ** 2);
}
/** Which way the wind mostly blows at a spot (radians, as a thing is turned): by the belts of wind round the ball, not by the weather of the moment, or the same thing would stand another way each time you come. */
function mostlyTo(x, z) { const N = northAt(x, z), { u, v } = belts(latAt(x, z), 0); return Math.atan2(N.x * v - N.z * u, N.z * v + N.x * u); }
function setDown(q, kind, K, turn, size, tint, yaw) {
  const { x, z } = q, lie = lieOf(x, z, K.r); let ry = turn * TAU + yaw;
  if (K.face === 'path' && q.td < 40) { const gx = trailDist(x + 1, z) - trailDist(x - 1, z), gz = trailDist(x, z + 1) - trailDist(x, z - 1); if (Math.hypot(gx, gz) > 0.2) ry = Math.atan2(-gx, -gz) + (turn - 0.5) * 0.7; }
  else if (K.face === 'water') { const L = lakeAt(x, z); ry = q.at === 'shore' ? Math.atan2(L.x - x, L.z - z) : Math.atan2(lie.nx, lie.nz); }
  else if (K.face === 'wind') ry = mostlyTo(x, z) + (turn - 0.5) * 0.6;
  const s = 0.93 + size * 0.16, c = Math.cos(ry), n = Math.sin(ry);
  return {
    kind, x, z, y: (K.lie ? q.h : Math.min(q.h, (q.h + lie.low) / 2)) - (K.sink || 0.04), ry, s, r: K.r * s, nx: K.lie ? lie.nx : 0, nz: K.lie ? lie.nz : 0, tint: 0.92 + tint * 0.16,
    blocks: K.blocks.map(([bx, bz, br]) => ({ x: x + (bx * c + bz * n) * s, z: z + (bz * c - bx * n) * s, r: br * s })),
  };
}
/** Does a small plant grow where a thing stands? (Left out there: world/wilds.js.) */
export const underCurio = (q, it) => !!q && (it.x - q.x) ** 2 + (it.z - q.z) ** 2 < (q.r + 0.15) ** 2;

// ───────────── drawing ─────────────
const SLOTS = 8, reachU = { value: 122 };
let mats = null, low = false, shown = [], lost = 0;
const kinds = new Map(); // kind -> { forms: [full, low], still, moving, lit }
/** Coming up out of the ground with distance, so nothing pops; and what the wind does (`mv`: a hub and what it does there). */
function come(mat, moves) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.uniforms.uCam = camU; sh.uniforms.uReach = reachU; if (moves) Object.assign(sh.uniforms, { uTime: timeU, uWay: windWayU });
    sh.vertexShader = 'uniform vec3 uCam;\nuniform float uReach;\n' + (moves ? 'attribute vec4 mv;\nuniform float uTime;\nuniform vec3 uWay;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      ${moves ? `{ vec2 ip = instanceMatrix[3].xz;
        if (mv.w > 1.5) { float down = mv.y - transformed.y, w = uTime * 4.2 + mv.z * 1.7 + ip.x; // (a flag streams the way the wind blows now, however its line hangs)
          transformed.xz += normalize(vec2(dot(instanceMatrix[0].xz, uWay.xy), dot(instanceMatrix[2].xz, uWay.xy)) + 1e-5) * down * (0.75 + 0.35 * sin(w - down * 6.0)); transformed.y += down * (0.2 + 0.12 * sin(w)); }
        else { float a = uTime * (1.7 + 1.9 * fract(mv.x * 7.31 + ip.y * 0.37)), c = cos(a), s = sin(a); vec2 d = transformed.xy - mv.xy; transformed.xy = mv.xy + vec2(d.x * c + d.y * s, d.y * c - d.x * s); } }` : ''}
      transformed *= 1.0 - smoothstep(uReach - 16.0, uReach, distance(instanceMatrix[3].xz, uCam.xz));
      #endif`);
  };
  mat.customProgramCacheKey = () => key + '|come' + (moves ? '-moves' : '');
  return mat;
}
function setOf(kind) {
  let k = kinds.get(kind); if (k) return k;
  if (!mats) mats = { still: come(weatherize(std('#ffffff', { vertexColors: true }), 'std'), false), moving: come(weatherize(std('#ffffff', { vertexColors: true }), 'std'), true), lit: come(neonAtNight(std('#ffffff', { vertexColors: true }), 0.6), false) };
  k = { forms: [null, null] }; kinds.set(kind, k);
  const g = formOf(k, kind);
  for (const part of ['still', 'moving', 'lit']) {
    if (!g[part]) continue;
    const m = k[part] = new THREE.InstancedMesh(g[part], mats[part], SLOTS);
    m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = part !== 'lit'; m.receiveShadow = part !== 'lit'; m.userData.pooledLandmark = true;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * 3).fill(1), 3);
    scene.add(m);
  }
  return k;
}
const formOf = (k, kind) => k.forms[low ? 1 : 0] || (k.forms[low ? 1 : 0] = curioGeos(kind, low));
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
/** Show these things and no others (growCurio's), and tread the grass down about them. Returns how many found no place to be drawn. */
export function setCurios(list) {
  shown = list; lost = 0;
  const by = new Map(); for (const q of list) { if (!by.has(q.kind)) by.set(q.kind, []); by.get(q.kind).push(q); }
  for (const [kind, k] of kinds) if (!by.has(kind)) for (const part of ['still', 'moving', 'lit']) if (k[part]) { k[part].count = 0; k[part].visible = false; }
  for (const [kind, qs] of by) {
    const k = setOf(kind), n = Math.min(SLOTS, qs.length); lost += qs.length - n;
    for (const part of ['still', 'moving', 'lit']) {
      const m = k[part]; if (!m) continue;
      for (let i = 0; i < n; i++) { const q = qs[i]; M.compose(P.set(q.x, q.y, q.z), T.setFromUnitVectors(UP, N.set(q.nx, 1, q.nz).normalize()).multiply(Q.setFromAxisAngle(UP, q.ry)), V.setScalar(q.s)); m.setMatrixAt(i, M); m.setColorAt(i, C.setScalar(part === 'lit' ? 1 : q.tint)); }
      m.count = n; m.visible = true; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    }
  }
  treadGrass(list);
  return lost;
}
/** Those that stand within `r` metres of a spot (their own breadth besides). */
export const curiosNear = (x, z, r) => shown.filter((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < (r + q.r) ** 2);
/** The graphics level: Low draws the simpler shapes, and from less far. */
export function setCuriosLow(isLow) {
  reachU.value = isLow ? 92 : 122;
  if (isLow === low) return;
  low = isLow;
  for (const [kind, k] of kinds) { const g = formOf(k, kind); for (const part of ['still', 'moving', 'lit']) if (k[part] && g[part]) k[part].geometry = g[part]; }
}
/** For tests: the things that stand just now, and how many triangles each kind takes in the full and the Low form. */
export const curiosView = () => ({ things: shown.map((q) => ({ kind: q.kind, x: q.x, z: q.z, y: q.y, r: q.r })), lost, low, drawn: [...kinds].filter(([, k]) => k.still && k.still.count).map(([kind]) => kind) });
/** For tests and tools: the triangles of a kind's form. */
export const curioTris = (kind, isLow) => Object.values(curioGeos(kind, isLow)).reduce((n, g) => n + (g ? g.attributes.position.count / 3 : 0), 0);
export const CURIO_KINDS = NAMES;
