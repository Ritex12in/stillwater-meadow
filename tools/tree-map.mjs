// Dev tool: the wild trees seen from above (world/stands.js, wilds.js growSquare), drawn in node, without a browser and without the game running: on the left as an
// aeroplane has them, every crown as wide and as coloured as it is, with its shadow; on the right by kind, for how the stands lie. And in words: how many to the hectare, of what
// kinds, how large, and how much the kinds keep together (the share of trees whose nearest neighbour is of the same kind; mixed at random it would be `ifRandom`).
//   SEED=1 AT=-120,560 R=560 TAG=before node tools/tree-map.mjs   -> e:/Games/_assets/previews/tree-map-<tag>.png      (AT: the middle, else where you wake; R: half the side, m; PX: how wide each half)
import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

// (every kind of model is there, as in the game once it has loaded: world/wilds.js grows no kind that is not)
registerHooks({ load: (url, ctx, next) => { const r = next(url, ctx); return /\/core\/assets\.js$/.test(url) ? { ...r, source: String(r.source).replace(/export let kit = null;?/, 'export let kit = { models: { Oak_1: 1, PineTree_1: 1, MapleTree_1: 1, BirchTree_1: 1, NormalTree_1: 1, GiantTree_1: 1 }, tex: {} };') } : r; } });
const { SEED } = await import('./planet/world.mjs');
const F = await import('../src/core/fold.js'), S = await import('../src/core/shape.js'), { growSquare } = await import('../src/world/wilds.js'), { WIDE } = await import('../src/world/stands.js');
const E = process.env, [cx, cz] = (E.AT || '').includes(',') ? E.AT.split(',').map(Number) : [S.SPAWN.x, S.SPAWN.z], R = +(E.R || 400), PX = +(E.PX || 1000), k = PX / (2 * R), Q = 57.6;
F.travel(Math.hypot(cx, cz) > 9000 ? cx : 0, Math.hypot(cx, cz) > 9000 ? cz : 0);

const KINDS = { pine: '1f4d2b', slimpine: '3f8b6a', common: '7cc24a', maple: 'e0a030', birch: 'f2f2f2', normal: 'b8e070', blossom: 'ff7fb0', giant: '4a2f80', willow: '40c0c0', oak: '8a4a20', japanesemaple: 'e0201a', cloudpine: '0f8070', baobab: 'c8a070', acacia: 'c0c040', wisteria: '9060f0', bamboo: '50f050', deadtree: '505050', bonsai: 'ffb0d0' };
const trees = [], squares = (c) => [Math.floor((c - R - 12) / Q), Math.floor((c + R + 12) / Q)], [i0, i1] = squares(cx), [j0, j1] = squares(cz);
for (let iz = j0; iz <= j1; iz++) for (let ix = i0; ix <= i1; ix++) trees.push(...growSquare(ix, iz));

// the land: its height as light and shade, water, trails
const air = new Float32Array(PX * PX * 3), kinds = new Float32Array(PX * PX * 3), STEP = 3, n = Math.ceil(PX / STEP) + 1, hs = new Float32Array(n * n), at = (i, j) => hs[j * n + i];
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) hs[j * n + i] = S.height(cx - R + i * STEP / k, cz - R + j * STEP / k);
for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
  const x = cx - R + i * STEP / k, z = cz - R + j * STEP / k, h = at(i, j), rv = S.riverNear(x, z), wet = S.lakeT(x, z) < 1 || h < 0.1 || (rv && rv.d < rv.w / 2), trail = S.trailDist(x, z) < 1.6;
  const lit = wet ? 1 : Math.max(0.55, Math.min(1.35, 1 + 0.33 * (2 * h - at(i + 1, j) - at(i, j + 1)) / (STEP / k))), c = (wet ? [52, 92, 120] : trail ? [176, 156, 112] : [126 + h * 0.35, 146 + h * 0.2, 78 + h * 0.4]).map((v) => v * lit);
  for (let b = 0; b < STEP; b++) for (let a = 0; a < STEP; a++) { const px = i * STEP + a, py = j * STEP + b; if (px >= PX || py >= PX) continue; const o = (py * PX + px) * 3; for (let q = 0; q < 3; q++) { air[o + q] = c[q]; kinds[o + q] = wet ? [90, 140, 200][q] : trail ? 150 : 205 + h * 0.2; } }
}
/** A round spot of `r` dots about (x, y): `paint(where, how much of the dot it covers, across, down, how far out)`. */
function spot(x, y, r, paint) {
  for (let j = Math.max(0, Math.floor(y - r - 1)); j <= Math.min(PX - 1, Math.ceil(y + r + 1)); j++) for (let i = Math.max(0, Math.floor(x - r - 1)); i <= Math.min(PX - 1, Math.ceil(x + r + 1)); i++) {
    const dx = (i + 0.5 - x) / r, dy = (j + 0.5 - y) / r, d = Math.hypot(dx, dy), a = Math.min(1, Math.max(0, (1 - d) * r + 0.5)); if (a > 0) paint((j * PX + i) * 3, a, dx, dy, Math.min(1, d));
  }
}
trees.sort((a, b) => a.top - b.top); const inside = trees.filter((t) => Math.abs(t.x - cx) < R && Math.abs(t.z - cz) < R), count = {};
for (const t of inside) count[t.family] = (count[t.family] || 0) + 1;
for (const t of trees) { t.X = (t.x - cx + R) * k; t.Y = (t.z - cz + R) * k; t.R = (WIDE[t.family] || 2.5) * 1.09 * (t.sx || t.s) * k; spot(t.X + t.top * 0.32 * k, t.Y + t.top * 0.32 * k, t.R * 0.95, (o, a) => { for (let q = 0; q < 3; q++) air[o + q] *= 1 - 0.45 * a; }); }
for (const t of trees) {
  const c = [t.color.r, t.color.g, t.color.b].map((v) => Math.min(255, v * 255)), own = Math.abs(Math.sin(t.x * 12.9 + t.z * 78.2)) * 9, e = [0, 2, 4].map((q) => parseInt((KINDS[t.family] || '000000').slice(q, q + 2), 16)), r = Math.max(1.3, t.R);
  spot(t.X, t.Y, t.R, (o, a, dx, dy, d) => { const lit = 0.86 - 0.294 * (dx + dy) - 0.25 * d * d + 0.1 * Math.sin(dx * 7 + own) * Math.sin(dy * 7 + own * 2); for (let q = 0; q < 3; q++) air[o + q] += (Math.min(255, c[q] * lit * 1.12) - air[o + q]) * a * 0.96; });
  spot(t.X, t.Y, r, (o, a, dx, dy, d) => { const rim = d > 1 - 1.2 / r ? 0.55 : 1; for (let q = 0; q < 3; q++) kinds[o + q] += (e[q] * rim - kinds[o + q]) * a; });
}

// the two side by side, as a PNG
const wide = PX * 2 + 6, raw = Buffer.alloc((wide * 3 + 1) * PX, 255), dot = (v) => Math.max(0, Math.min(255, v));
for (let j = 0; j < PX; j++) { const line = j * (wide * 3 + 1); raw[line] = 0; for (let i = 0; i < PX * 3; i++) { raw[line + 1 + i] = dot(air[j * PX * 3 + i]); raw[line + 1 + (PX + 6) * 3 + i] = dot(kinds[j * PX * 3 + i]); } }
const table = Array.from({ length: 256 }, (_, c) => { for (let q = 0; q < 8; q++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = (b) => { let c = 0xFFFFFFFF; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const chunk = (name, data) => { const t = Buffer.concat([Buffer.from(name), data]), o = Buffer.alloc(8 + t.length); o.writeUInt32BE(data.length, 0); t.copy(o, 4); o.writeUInt32BE(crc(t), 4 + t.length); return o; };
const head = Buffer.alloc(13); head.writeUInt32BE(wide, 0); head.writeUInt32BE(PX, 4); head[8] = 8; head[9] = 2;
const file = E.OUT || 'e:/Games/_assets/previews/tree-map' + (E.TAG ? '-' + E.TAG : '') + '.png';
writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));

// how much the kinds keep together
const near = new Map(), G = 20, key = (a, b) => a * 1e5 + b; inside.forEach((t) => { const c = key(Math.floor(t.x / G), Math.floor(t.z / G)); if (!near.has(c)) near.set(c, []); near.get(c).push(t); });
let same = 0, asked = 0;
for (const t of inside) { let best = null, least = Infinity; const a = Math.floor(t.x / G), b = Math.floor(t.z / G); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of near.get(key(a + i, b + j)) || []) { const d = o === t ? Infinity : (o.x - t.x) ** 2 + (o.z - t.z) ** 2; if (d < least) { least = d; best = o; } } if (best) { asked++; if (best.family === t.family) same++; } }
const sizes = inside.map((t) => t.s).sort((a, b) => a - b);
console.log(file, JSON.stringify({ seed: SEED, middle: [Math.round(cx), Math.round(cz)], trees: inside.length, toTheHectare: Math.round(inside.length / (R * R * 4 / 1e4)), sameNeighbour: +(same / asked).toFixed(3), ifRandom: +Object.values(count).reduce((a, c) => a + (c / inside.length) ** 2, 0).toFixed(3), sizes10_50_90: [0.1, 0.5, 0.9].map((q) => +(sizes[Math.floor(sizes.length * q)] || 0).toFixed(2)), count }));
process.exit();
