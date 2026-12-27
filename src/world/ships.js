// The ships that lie at anchor off the coasts (world/landmarks.js sets them down), put together from planks, spars and ropes as the machines are (machines/parts.js): a coaster with one mast
// and a house on deck, a brig with two, and a ship with three and windows across her stern, lit in the evening. At anchor nobody sails: the lower sails are rolled up on their yards, the upper
// ones hang loose to dry, and the cable leads from the bow down into the water. (They were a flat slab with a box on it.) The front is toward +z, the water at y = 0.
import * as THREE from 'three';
import { Build, C } from '../machines/parts.js';
import { TAU, clamp, lerp, smooth, mulberry32 } from '../core/math.js';
import { buildingMats } from './buildings.js';

/** Length, breadth, the height of the side amidships, how much it rises to the bow and to the stern, how deep it lies; `after`: how much of the length the raised deck aft takes, and how high it is; the masts: where (of the length, from the middle), how high, and their yards from the lowest: how high (of the mast), half as long as (of the breadth), and is its sail rolled up or loose; `hang`: how far before the middle the basket hangs at her side (of the length), clear of the ropes that hold the masts. */
const KINDS = [
  { L: 15, W: 4.8, side: 1.3, bow: 0.95, stern: 0.5, deep: 1.2, after: 0, up: 0, hang: -0.115, masts: [{ z: 0.08, h: 12.6, yards: [[0.5, 0.98, 'loose'], [0.86, 0.66, 'rolled']] }] },
  { L: 21, W: 5.8, side: 1.6, bow: 1.15, stern: 0.6, deep: 1.6, after: 0.25, up: 1.15, hang: 0.02, masts: [{ z: 0.2, h: 14.6, yards: [[0.44, 0.96, 'rolled'], [0.8, 0.78, 'loose']] }, { z: -0.12, h: 16, yards: [[0.42, 0.98, 'rolled'], [0.79, 0.8, 'loose']], gaff: true }] },
  { L: 27, W: 6.8, side: 1.85, bow: 1.35, stern: 0.8, deep: 1.9, after: 0.28, up: 1.45, hang: 0.09, masts: [{ z: 0.27, h: 16.8, yards: [[0.4, 0.94, 'rolled'], [0.68, 0.78, 'loose'], [0.88, 0.52, 'rolled']] }, { z: 0.02, h: 19, yards: [[0.38, 1, 'rolled'], [0.67, 0.82, 'loose'], [0.88, 0.56, 'loose']] }, { z: -0.27, h: 14, yards: [[0.72, 0.62, 'rolled']], gaff: true }] },
];
/** The colours one is painted in: the band along the side, the line over it, the flag; and its cloth. */
const PAINT = [['#3f6f8f', '#e6d9b8', '#c9523a'], ['#a8452f', '#e8d6a6', '#3f6f8f'], ['#4e7350', '#e9dcb9', '#dba23f'], ['#c08a35', '#5a2f28', '#a8452f'], ['#2f3b46', '#e3d3a2', '#dba23f']], CLOTH = [['#efe4cb', '#e4d6b8'], ['#e9dcc2', '#dccbaa'], ['#b9683f', '#ad5d38']];
const OAK = ['#6b4a30', '#74512f', '#624227', '#7a5636'], TAR = '#3a2c22', DECK = ['#c39a63', '#b98f58', '#cba46f', '#b48a54'], ROPE = '#55452f', GOLD = '#d9b24a', WET = '#7a4034';

/** The lines of a hull: how wide it is, how high its rail, where its skin is at a height. `t`: 0 at the stern, 1 at the bow. */
function lines(K) {
  const { L, W } = K, wide = (t) => W / 2 * (t < 0.4 ? lerp(0.68, 1, Math.sin(t / 0.4 * Math.PI / 2)) : t < 0.54 ? 1 : Math.max(0, Math.cos((t - 0.54) / 0.46 * Math.PI / 2)) ** 0.62);
  const rail = (t) => K.side + K.bow * Math.max(0, (t - 0.45) / 0.55) ** 2.1 + K.stern * Math.max(0, (0.45 - t) / 0.45) ** 2, keel = (t) => -K.deep * (1 - 0.75 * smooth(0.84, 1, t) - 0.35 * smooth(0.2, 0, t));
  /** How far out the skin is at a height, and where along the ship (the stem leans forward, the stern aft). */
  const v = (t, y) => (y - keel(t)) / (rail(t) - keel(t)), half = (t, y) => { const k = v(t, y), p = 0.34 + 0.62 * smooth(0.58, 1, t) + 0.5 * smooth(0.26, 0, t); return wide(t) * Math.max(0, Math.min(1, k)) ** p * (1 - 0.09 * smooth(0.7, 1, k) * (1 - smooth(0.7, 0.92, t)) - 0.1 * Math.max(0, k - 1)); };
  const along = (t, y) => { const k = v(t, y); return lerp(-L / 2, L / 2, t) + L * (0.075 * smooth(0.72, 1, t) * (k * k - 0.4) - 0.035 * smooth(0.22, 0, t) * k); }, at = (t, y, s, out = 0) => [s * (half(t, y) + out), y, along(t, y) + (t > 0.97 ? out * 0.7 : 0)];
  return { wide, rail, keel, half, along, at, zt: (z) => clamp(z / L + 0.5, 0, 1) };
}

/** The hull: planks laid over one another above the water, tarred below; the wale, the painted band and the rail; the deck and what holds it in. */
function* hull(b, K, H, look, low) {
  const N = low ? 12 : 26, ts = Array.from({ length: N + 1 }, (_, i) => i / N), rows = low ? 5 : 10, [band, line] = look.paint, R = mulberry32(look.seed + 5), shade = Array.from({ length: 90 }, () => OAK[Math.floor(R() * OAK.length)]);
  const strip = (s, lo, hi, color, lap = 0, base = 0) => b.skin(ts.map((t) => [H.at(t, hi(t), s, base), H.at(t, lo(t), s, base + lap)]), color, { closed: false, flip: s < 0 });
  const WL = 0.08, BOOT = 0.24;
  for (const s of [1, -1]) {
    const under = low ? 1 : 3; for (let j = 0; j < under; j++) strip(s, (t) => lerp(H.keel(t) + 0.01, WL, j / under), (t) => lerp(H.keel(t) + 0.01, WL, (j + 1) / under), WET);
    strip(s, () => WL, () => BOOT, '#d8cfba'); yield;
    for (let j = 0; j < rows; j++) {
      const f = (j + 0.5) / rows, a = j / rows, c = (j + 1) / rows, wale = f > 0.36 && f < 0.5, painted = f > 0.62 && f < 0.88; // (from the water up: oak, the wale, oak, the band, the top plank)
      strip(s, (t) => lerp(BOOT, H.rail(t), a) - (j ? 0.02 : 0), (t) => lerp(BOOT, H.rail(t), c), wale ? TAR : painted ? band : f >= 0.88 ? '#5a3d28' : (i) => shade[(j * 7 + Math.floor((i + j * 3) / (low ? 4 : 6))) % 90], low ? 0 : 0.028, wale ? 0.035 : 0); if (j % 3 === 2) yield;
    }
    yield;
    const top = (t) => H.rail(t), foot = (t) => H.rail(t) - 0.85, m = low ? 1 : 2; for (let j = 0; j < m; j++) b.skin(ts.map((t) => [H.at(t, lerp(foot(t), top(t), (j + 1) / m), s, -0.13), H.at(t, lerp(foot(t), top(t), j / m), s, -0.13)]), j ? band : line, { closed: false, flip: s > 0 }); // (the inside of the bulwark)
    const l = ts.filter((t) => t < 0.985).map((t) => H.at(t, H.rail(t), s, -0.03)); b.skin(l.map((q) => [[q[0] + s * 0.1, q[1] + 0.02, q[2]], [q[0] + s * 0.08, q[1] + 0.1, q[2]], [q[0] - s * 0.12, q[1] + 0.1, q[2]], [q[0] - s * 0.13, q[1] + 0.02, q[2]]]), TAR, { closed: false, flip: s > 0 });
    if (!low) b.pipe(ts.map((t) => H.at(t, lerp(BOOT, H.rail(t), 0.895), s, 0.02)), 0.026, line, { steps: 40, sides: 4, kind: 'paint' });
  }
  // the stem, and a curl of gold at its head; the keel is under water
  const stem = Array.from({ length: low ? 4 : 8 }, (_, i) => { const y = lerp(-K.deep * 0.2, H.rail(1) + 0.35, i / (low ? 3 : 7)); return [0, y, H.along(1, y) + 0.05]; }); b.pipe(stem, 0.11, TAR, { steps: low ? 6 : 16, sides: 5, kind: 'paint' });
  { const e = stem[stem.length - 1]; b.ball([0, e[1] + 0.06, e[2] + 0.06], 0.17, GOLD, { kind: 'metal' }); if (!low) b.pipe([[0, e[1] - 0.45, e[2] + 0.02], [0, e[1] - 0.2, e[2] + 0.32], [0, e[1] + 0.12, e[2] + 0.34], [0, e[1] + 0.2, e[2] + 0.12]], 0.05, GOLD, { steps: 12, sides: 5 }); }
  yield;
  // the deck, plank beside plank
  const cols = low ? 4 : 14, d = ts.filter((t) => t > 0.015 && t < 0.975), y = (t) => H.rail(t) - 0.85; b.skin(d.map((t) => Array.from({ length: cols + 1 }, (_, i) => { const w = H.half(t, y(t)) - 0.1; return [lerp(-w, w, i / cols), y(t) + 0.06 * (1 - (2 * i / cols - 1) ** 2), H.along(t, y(t))]; })), (i, j) => DECK[(j * 5 + Math.floor((i + j * 2) / 5)) % 4], { closed: false });
}
/** The board across the stern, up to a height, with windows in it if there is a cabin behind; the rudder. `glass`: where the lit panes go. */
function sternBoard(b, K, H, look, low, glass) {
  const top = H.rail(0) + K.up, rows = low ? 5 : 11, [band, line] = look.paint, z = (y) => H.along(0, y) - 0.02, ys = Array.from({ length: rows + 1 }, (_, i) => lerp(-0.6, top, i / rows)), w = (y) => H.half(0, Math.min(y, H.rail(0))) * (1 - 0.05 * Math.max(0, y - H.rail(0)));
  for (let j = 0; j < rows; j++) { const a = ys[j], c = ys[j + 1], f = (a + c) / 2; b.skin([[[-w(c), c, z(c)], [-w(a), a, z(a) - 0.02]], [[w(c), c, z(c)], [w(a), a, z(a) - 0.02]]], f < 0.1 ? WET : f < K.side * 0.75 ? OAK[j % 4] : K.up && f > H.rail(0) - 0.35 ? band : j % 2 ? '#5a3d28' : '#65452c', { closed: false }); }
  // (its corners, and its inner side over the deck there)
  for (const s of [-1, 1]) b.pipe(Array.from({ length: low ? 3 : 7 }, (_, i) => { const y = lerp(-0.5, top, i / (low ? 2 : 6)); return [s * (w(y) + 0.01), y, z(y) + 0.02]; }), 0.075, TAR, { steps: low ? 4 : 12, sides: 5, kind: 'paint' }); { const y = top - (K.up ? 0.7 : 0.86), a = w(top) - 0.02; b.skin([-a, a].map((x) => [[x, top, z(top) + 0.12], [x, y, z(y) + 0.12]]), line, { closed: false, flip: true }); }
  if (K.up) {
    const n = K.W > 6 ? 5 : 3, y = H.rail(0) + 0.12, half = w(y) * 0.84, e = half * 2 / n, h = Math.min(0.78, K.up * 0.6);
    for (let i = 0; i < n; i++) { const x = -half + e * (i + 0.5); pane(b, glass, [x, y + h / 2 + 0.08, z(y + h / 2) - 0.03], e * 0.7, h, 'back', line, low); }
    b.box([half * 2 + 0.5, 0.09, 0.2], [0, y - 0.02, z(y) - 0.08], GOLD); b.box([half * 2 + 0.6, 0.11, 0.24], [0, y + h + 0.24, z(y + h) - 0.08], GOLD);
    if (!low) { b.box([half * 0.95, 0.24, 0.06], [0, y - 0.34, z(y - 0.34) - 0.06], '#2f4a5a'); b.box([half * 0.82, 0.05, 0.02], [0, y - 0.34, z(y - 0.34) - 0.1], GOLD); for (const s of [-1, 1]) b.pipe([[s * (half + 0.18), y + h + 0.24, z(y) - 0.05], [s * (half + 0.3), y + 0.3, z(y) - 0.1], [s * (half + 0.08), y - 0.35, z(y) - 0.03], [s * (half - 0.35), y - 0.75, z(y - 0.7)]], 0.05, GOLD, { steps: 12, sides: 5 }); }
    // the crest of it: a low arch
    const m = low ? 5 : 11, arch = Array.from({ length: m }, (_, i) => { const x = lerp(-w(top), w(top), i / (m - 1)); return [x, top + 0.42 * Math.cos(x / w(top) * Math.PI / 2) ** 0.8, z(top)]; }); b.skin(arch.map((p) => [p, [p[0], top - 0.05, p[2]]]), band, { closed: false }); b.skin(arch.map((p) => [p, [p[0], top - 0.05, p[2] + 0.1]].map((q) => [q[0], q[1], q[2] + 0.02])), line, { closed: false, flip: true }); b.pipe(arch, 0.055, GOLD, { steps: m * 2, sides: 5 });
  }
  b.plate([[0, H.rail(0) * 0.75, z(H.rail(0) * 0.75) - 0.08], [0, H.rail(0) * 0.75, z(H.rail(0) * 0.75) - 0.42], [0, 0.2, z(0.2) - 0.75], [0, -K.deep * 0.8, z(0) - 0.95], [0, -K.deep * 0.8, z(0) - 0.05]], 0.13, '#54392a');
}
/** A window: its frame, its bars, and the pane that is lit at dusk (`glass`: a list of [corner, …] fields). `to`: which way it looks. */
function pane(b, glass, [x, y, z], w, h, to, color, low) {
  const s = to === 'back' ? -1 : to === 'front' ? 1 : 0, X = to === 'left' ? 1 : -1, o = 0.035, P = (a, c, q = 0) => (s ? [x + a * w / 2, y + c * h / 2, z + s * (o + q)] : [x + X * (o + q), y + c * h / 2, z + a * w / 2]), f = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)]; glass.push(to === 'back' || to === 'left' ? [f[1], f[0], f[3], f[2]] : f);
  const t = 0.06, bar = (p, q, r) => b.beam(p, q, r, 0.05, color, { up: s ? [0, 0, 1] : [1, 0, 0] }); if (to === 'right' || to === 'left' || s) { bar(P(-1.06, -1, 0.01), P(1.06, -1, 0.01), t); bar(P(-1.06, 1, 0.01), P(1.06, 1, 0.01), t); bar(P(-1, -1, 0.01), P(-1, 1, 0.01), t); bar(P(1, -1, 0.01), P(1, 1, 0.01), t); if (!low) { bar(P(0, -1, 0.01), P(0, 1, 0.01), 0.03); bar(P(-1, 0.05, 0.01), P(1, 0.05, 0.01), 0.03); } }
}
/** The raised deck aft: its sides, the wall before it with the door, its floor, the rail along its edge, the steps up, the wheel, a lantern at the stern. */
function* afterdeck(b, K, H, look, low, glass) {
  const [band, line] = look.paint, tq = K.after, n = low ? 4 : 8, ts = Array.from({ length: n + 1 }, (_, i) => lerp(0, tq, i / n)), up = (t) => H.rail(t) + K.up, floor = (t) => up(t) - 0.62, rows = low ? 2 : 4;
  for (const s of [1, -1]) {
    for (let j = 0; j < rows; j++) b.skin(ts.map((t) => [H.at(t, lerp(H.rail(t) + 0.08, up(t), (j + 1) / rows), s), H.at(t, lerp(H.rail(t) + 0.08, up(t), j / rows), s, low ? 0 : 0.025)]), j === rows - 1 ? '#5a3d28' : j === rows - 2 ? line : band, { closed: false, flip: s < 0 });
    b.skin(ts.map((t) => [H.at(t, up(t), s, -0.12), H.at(t, floor(t), s, -0.12)]), line, { closed: false, flip: s > 0 }); b.skin(ts.map((t) => { const q = H.at(t, up(t), s, -0.03); return [[q[0] + s * 0.09, q[1], q[2]], [q[0] + s * 0.07, q[1] + 0.09, q[2]], [q[0] - s * 0.11, q[1] + 0.09, q[2]], [q[0] - s * 0.11, q[1], q[2]]]; }), TAR, { closed: false, flip: s > 0 });
    for (const t of K.W > 6 ? [tq * 0.28, tq * 0.55, tq * 0.82] : [tq * 0.4, tq * 0.75]) { const q = H.at(t, H.rail(t) + K.up * 0.38, s, 0.02); pane(b, glass, q, 0.5, Math.min(0.5, K.up * 0.42), s > 0 ? 'left' : 'right', GOLD, low); }
  }
  const zq = H.along(tq, H.rail(tq)), y0 = H.rail(tq) - 0.85, y1 = floor(tq), wq = H.half(tq, H.rail(tq)) - 0.06, m = low ? 6 : 14; yield;
  for (let i = 0; i < m; i++) { const a = lerp(-wq, wq, i / m), c = lerp(-wq, wq, (i + 1) / m); b.box([c - a - (low ? 0 : 0.015), y1 - y0, 0.09], [(a + c) / 2, (y0 + y1) / 2, zq], i % 2 ? '#8a623d' : '#7d5836'); }
  b.box([0.86, Math.min(1.6, y1 - y0 - 0.1), 0.06], [0, y0 + Math.min(1.6, y1 - y0 - 0.1) / 2, zq + 0.06], band); b.ball([0.3, y0 + 0.75, zq + 0.11], 0.04, GOLD, { kind: 'metal' }); for (const s of [-1, 1]) pane(b, glass, [s * wq * 0.62, y0 + (y1 - y0) * 0.58, zq + 0.03], 0.62, 0.52, 'front', line, low);
  { const cols = low ? 4 : 12, d = ts.map((t) => Math.max(0.004, t)); b.skin(d.map((t) => Array.from({ length: cols + 1 }, (_, i) => { const w = H.half(t, up(t)) - 0.1; return [lerp(-w, w, i / cols), floor(t), H.along(t, up(t)) + (t === d[d.length - 1] ? 0.16 : 0)]; })), (i, j) => DECK[(j * 5 + Math.floor((i + j) / 3)) % 4], { closed: false }); }
  b.box([wq * 2, 0.16, 0.12], [0, y1 - 0.06, zq + 0.12], TAR); b.beam([-wq + 0.1, y1 + 0.62, zq + 0.08], [wq - 0.1, y1 + 0.62, zq + 0.08], 0.13, 0.08, TAR); if (!low) for (let i = 0; i <= 12; i++) { const x = lerp(-wq + 0.16, wq - 0.16, i / 12); b.turned([[0.035, 0], [0.05, 0.14], [0.03, 0.3], [0.045, 0.46], [0.035, 0.58]], [x, y1 + 0.02, zq + 0.08], line, { around: 6 }); }
  // (the steps up, by the left side)
  for (const s of low ? [1] : [1, -1]) { const x = s * (wq - 0.62), k = low ? 3 : 6; for (let i = 0; i < k; i++) b.box([0.72, 0.05, 0.22], [x, lerp(y0, y1, (i + 0.6) / k), zq + lerp(0.95, 0.16, i / (k - 1))], C.pale); for (const q of [-0.38, 0.38]) b.beam([x + q, y0, zq + 1.15], [x + q, y1, zq + 0.1], 0.06, 0.16, TAR); }
  yield; if (low) return; const tw = tq * 0.62, yw = floor(tw) + 0.72, zw = H.along(tw, up(tw)); b.ring([0, yw, zw], 0.42, 0.035, C.oak, { axis: 2, around: 16, kind: 'paint' }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.rod([Math.cos(a) * 0.05, yw + Math.sin(a) * 0.05, zw], [Math.cos(a) * 0.6, yw + Math.sin(a) * 0.6, zw], 0.022, C.pale, { sides: 4 }); } b.ball([0, yw, zw], 0.09, GOLD, { kind: 'metal' }); b.box([0.14, 0.72, 0.4], [0, yw - 0.36, zw - 0.28], C.dark); b.box([0.36, 0.7, 0.3], [0, yw - 0.36, zw + 0.55], C.oak); b.ball([0, yw + 0.04, zw + 0.55], 0.13, GOLD, { kind: 'metal' });
}
/** The coaster's house on deck: planked walls, a rounded roof, a stovepipe. */
function house(b, K, H, look, low, glass) {
  const [band, line] = look.paint, t = 0.2, z = H.along(t, H.rail(t)), y0 = H.rail(t) - 0.85, w = H.half(t, H.rail(t)) * 1.12, l = 2.9, h = 1.55, m = low ? 4 : 9;
  for (const s of [-1, 1]) for (let i = 0; i < m; i++) b.box([0.08, h, l / m - (low ? 0 : 0.012)], [s * w / 2, y0 + h / 2, z - l / 2 + (i + 0.5) * l / m], i % 2 ? '#8a623d' : '#7d5836'); for (const s of [-1, 1]) b.box([w, h, 0.08], [0, y0 + h / 2, z + s * l / 2], '#84603c');
  const n = low ? 4 : 9; b.skin([-1, 1].map((s) => Array.from({ length: n + 1 }, (_, i) => { const x = lerp(-w / 2 - 0.16, w / 2 + 0.16, i / n); return [x, y0 + h + 0.3 * Math.cos(x / w * 2.6), z + s * (l / 2 + 0.18)]; })), (i, j) => (j % 2 ? '#8f5a3c' : '#7f4e34'), { closed: false }); for (const s of [-1, 1]) b.skin(Array.from({ length: n + 1 }, (_, i) => { const x = lerp(-w / 2, w / 2, i / n); return [[x, y0 + h + 0.3 * Math.cos(x / w * 2.6), z + s * (l / 2 + 0.04)], [x, y0 + h - 0.02, z + s * (l / 2 + 0.04)]]; }), line, { closed: false, flip: s > 0 });
  b.box([0.74, 1.3, 0.05], [0, y0 + 0.66, z + l / 2 + 0.06], band); b.ball([0.25, y0 + 0.68, z + l / 2 + 0.11], 0.035, GOLD, { kind: 'metal' }); for (const s of [-1, 1]) for (const q of [-0.75, 0.65]) pane(b, glass, [s * (w / 2 + 0.03), y0 + 0.95, z + q], 0.6, 0.5, s > 0 ? 'left' : 'right', line, low);
  b.rod([w * 0.28, y0 + h + 0.1, z - l * 0.28], [w * 0.28, y0 + h + 0.95, z - l * 0.28], 0.085, C.iron, { sides: 8, kind: 'metal' }); b.drum([w * 0.28, y0 + h + 1.02, z - l * 0.28], 0.15, 0.06, C.iron, { axis: 1, sides: 8 });
  if (!low) { const zt = z - l / 2 - 1.05, yt = H.rail(0.05) + 0.1; b.rod([0, yt - 0.1, H.along(0, yt) + 0.1], [0, yt + 0.25, zt + 0.35], 0.045, C.pale, { r2: 0.032 }); }
}
/** What stands about on deck: a hatch, the boat lying over it, casks, a chest, coils of rope, the windlass. */
function clutter(b, K, H, low) {
  const y = (z) => H.rail(H.zt(z)) - 0.79, zh = K.L * (K.masts.length > 2 ? 0.13 : K.masts.length > 1 ? 0.04 : -0.06), w = K.W * 0.2; b.box([w * 2, 0.22, K.L * 0.11], [0, y(zh) + 0.1, zh], C.dark); if (low) return;
  for (let i = -3; i <= 3; i++) b.box([0.05, 0.05, K.L * 0.105], [i * w / 3.4, y(zh) + 0.23, zh], C.pale);
  { const l = K.L * 0.075, ribs = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * 2 - 1, q = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6)); return Array.from({ length: 9 }, (_, j) => { const a = j / 8 * Math.PI; return [Math.cos(a) * 0.62 * q, y(zh) + 0.27 + Math.sin(a) ** 0.8 * 0.5 * Math.max(0.12, q), zh + t * l]; }); }); b.skin(ribs, (i, j) => (j === 0 || j === 7 ? C.blue : j % 2 ? C.oak : '#b57e46'), { closed: false, flip: true }); b.rod([0, y(zh) + 0.79, zh - l * 0.92], [0, y(zh) + 0.79, zh + l * 0.92], 0.035, C.dark); } // (keel up)
  const R = mulberry32(31), side = (s, z, off) => s * (H.half(H.zt(z), y(z)) - off); for (const [s, z] of [[1, zh - K.L * 0.1], [1, zh - K.L * 0.135], [-1, zh + K.L * 0.1]]) { const x = side(s, z, 0.62); b.turned([[0, 0], [0.24, 0], [0.31, 0.25], [0.31, 0.42], [0.24, 0.68], [0, 0.68]], [x, y(z) - 0.05, z], C.oak, { around: 10 }); for (const q of [0.12, 0.56]) b.ring([x, y(z) - 0.05 + q, z], 0.285, 0.018, C.iron, { axis: 1, around: 12 }); }
  { const z = zh - K.L * 0.09, x = side(-1, z, 0.7); b.box([0.62, 0.5, 0.95], [x, y(z) + 0.18, z], '#b98a52', { rot: [0, 0.2, 0] }); for (const q of [-0.3, 0.3]) b.box([0.65, 0.53, 0.07], [x + q * 0.2, y(z) + 0.18, z + q], C.dark, { rot: [0, 0.2, 0] }); } for (const m of K.masts) for (const s of [-1, 1]) { const z = m.z * K.L + 0.5 + R() * 0.4; for (let i = 0; i < 3; i++) b.ring([side(s, z, 0.5), y(z) + 0.02 + i * 0.045, z], 0.24 - (i % 2) * 0.03, 0.028, C.rope, { axis: 1, around: 12, kind: 'paint' }); }
  const zw = K.L * 0.365; b.drum([0, y(zw) + 0.36, zw], 0.2, K.W * 0.36, C.oak, { axis: 0, sides: 8, kind: 'paint' }); for (const s of [-1, 1]) b.box([0.14, 0.8, 0.34], [s * K.W * 0.19, y(zw) + 0.32, zw], TAR);
}

/** Cloth rolled up along a line: thinner to its ends, and closed there. */
function roll(b, pts, r, color, low) {
  const n = pts.length - 1, k = low ? 5 : 8; b.skin(pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n, i + 1)], d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize(), x = new THREE.Vector3(0, 1, 0).cross(d); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize(); const y = d.clone().cross(x), q = i === 0 || i === n ? 0.45 : 1; return Array.from({ length: k }, (_, j) => { const t = j / k * TAU, e = r(i / n) * q * (1 + 0.07 * Math.sin(j * 2.3 + i * 1.7)); return [p[0] + (x.x * Math.cos(t) + y.x * Math.sin(t)) * e, p[1] + (x.y * Math.cos(t) + y.y * Math.sin(t)) * e, p[2] + (x.z * Math.cos(t) + y.z * Math.sin(t)) * e]; }); }), color, { kind: 'cloth' });
}
/** The spars and the cloth of one mast, turned a little about it as the yards are braced. */
function* mast(b, K, H, M, look, low, brace) {
  const z = M.z * K.L, foot = H.rail(H.zt(z)) - 0.85, h = M.h, mid = foot + h * 0.52, r = 0.012 * h, cos = Math.cos(brace), sin = Math.sin(brace), at = (x, y, q) => [x * cos + q * sin, y, z + 0.16 + q * cos - x * sin], sides = low ? 5 : 8, [c0, c1] = look.cloth;
  b.rod([0, foot, z], [0, mid + h * 0.06, z], r, C.pale, { sides, r2: r * 0.82 }); b.rod([0, mid - h * 0.04, z + r * 1.7], [0, foot + h, z + r * 1.2], r * 0.66, C.oak, { sides, r2: r * 0.26 }); b.ball([0, foot + h + 0.05, z + r * 1.2], 0.1, GOLD, { kind: 'metal' });
  if (!M.gaff || M.yards.length > 1) { b.drum([0, mid, z], K.W * 0.115, 0.09, C.dark, { axis: 1, sides: low ? 7 : 12, kind: 'paint' }); if (!low) { b.ring([0, mid + 0.06, z], K.W * 0.112, 0.03, TAR, { axis: 1, around: 14, kind: 'paint' }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; b.rod([0, mid - 0.55, z], [Math.cos(a) * K.W * 0.1, mid - 0.04, z + Math.sin(a) * K.W * 0.1], 0.028, TAR, { sides: 4 }); } } }
  if (!low) for (const q of [0.12, 0.3]) b.ring([0, foot + h * q, z], r * 1.02, 0.03, C.iron, { axis: 1, around: 12 }); yield;
  for (let k = 0; k < M.yards.length; k++) {
    const [f, w, how] = M.yards[k], y = foot + h * f, a = K.W * w; for (const s of [-1, 1]) b.rod(at(0, y, 0), at(s * a, y, 0), 0.02 * a + 0.045, C.oak, { sides: low ? 4 : 6, r2: 0.045 });
    if (!low) for (const s of [-1, 1]) b.rod(at(s * a * 0.96, y + 0.03, 0), [0, y + a * 0.42, z + 0.1], 0.013, ROPE, { sides: 3, open: true });
    if (how === 'rolled') {
      const n = low ? 6 : 14, pts = Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 2 - 1; return at(u * a * 0.9, y - 0.15 - 0.05 * Math.cos(u * 2.2) - (i % 2 && !low ? 0.03 : 0), 0.05); }); roll(b, pts, (f) => (0.032 * a + 0.07) * (0.5 + 0.5 * Math.sin(Math.PI * clamp(f, 0.04, 0.96)) ** 0.6), c0, low); b.ball(at(0, y - 0.25, 0.1), 0.05 * a + 0.08, c1, { kind: 'cloth', size: [1.8, 1, 1] });
      if (!low) for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7 * 2 - 1, p = at(u * a * 0.9, y - 0.12 - 0.05 * Math.cos(u * 2.2), 0.05); b.geo(new THREE.TorusGeometry(0.03 * a + 0.075, 0.016, 4, 9), C.rope, 'paint', new THREE.Matrix4().makeRotationY(Math.PI / 2 + brace).setPosition(...p)); }
    } else {
      // loose: it hangs from its yard, drawn up a little by three lines, so its foot falls in swags; the wind just fills it
      const below = k ? foot + h * M.yards[k - 1][0] : foot + 1.6, deep = Math.min(y - below - 0.35, h * 0.34), b2 = k ? K.W * M.yards[k - 1][1] : a, nu = low ? 6 : 18, nv = low ? 3 : 8, P = (u, v) => {
        const fall = 0.7 + 0.24 * Math.abs(Math.sin(1.5 * Math.PI * (u + 1))) ** 0.8, x = u * lerp(a * 0.93, Math.min(b2, a * 1.12) * 0.9, v * fall), fold = Math.cos(3 * Math.PI * (u + 1)); return at(x, y - 0.1 - deep * v * fall, 0.08 + 0.32 * Math.sin(Math.PI * Math.min(1, v * 0.85)) * (1 - u * u * 0.6) * (deep / 4) + 0.11 * fold * v);
      };
      b.skin(Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => P(i / nu * 2 - 1, j / nv))), (i) => (Math.floor(i / (low ? 1 : 2)) % 2 ? c0 : c1), { closed: false, kind: 'sail' });
      if (look.sign && k === look.sign[0] && !low) { const [, color] = look.sign, R0 = Math.min(a * 0.3, deep * 0.25), v0 = 0.42, disc = (r0, r1, o) => b.skin([r0, r1].map((q) => Array.from({ length: 21 }, (_, i) => { const t = i / 20 * TAU, p = P(Math.cos(t) * q / (a * 0.93), v0 + Math.sin(t) * q / deep), n = [sin * o, 0, cos * o]; return p.map((e, j) => e + n[j]); })), color, { closed: false, kind: 'cloth' }); disc(0.02, R0 * 0.62, 0.035); disc(R0 * 0.8, R0, 0.035); } // (her sign: a disc in a ring)
      if (!low) for (const u of [-1 / 3, 1 / 3]) { const l = Array.from({ length: 5 }, (_, j) => { const p = P(u, j / 4); return [p[0] + sin * 0.03, p[1], p[2] + cos * 0.03]; }); b.pipe(l, 0.012, ROPE, { steps: 6, sides: 3, kind: 'paint' }); }
    }
    yield;
  }
  if (M.gaff) { // the sail behind the last mast: its gaff and boom, the cloth drawn up to them
    const y0 = foot + K.up * 0.6 + 1.7, y1 = foot + h * 0.44, l = K.L * 0.2; b.rod([0, y0, z - r], [0, y0 + 0.25, z - l * 1.12], 0.085, C.oak, { sides: low ? 4 : 6, r2: 0.055 }); b.rod([0, y1, z - r], [0, y1 + l * 0.42, z - l * 0.86], 0.07, C.oak, { sides: low ? 4 : 6, r2: 0.045 });
    { const line = new THREE.CatmullRomCurve3([[0, y0 + 0.5, z - r * 2.2], [0, lerp(y0, y1, 0.5), z - r * 2.6], [0, y1 - 0.25, z - r * 3], [0, y1 + l * 0.12, z - l * 0.36], [0, y1 + l * 0.36, z - l * 0.8]].map((p) => new THREE.Vector3(...p))), m = low ? 7 : 16; roll(b, line.getPoints(m).map((p) => p.toArray()), (f) => 0.13 + 0.07 * Math.sin(Math.PI * Math.min(1, f * 1.1)), c0, low); } if (!low) { for (const [q, e] of [[0.35, 0.9], [0.7, 0.5]]) b.rod([0, y1 + l * 0.42 * q, z - l * 0.86 * q], [0, lerp(y0, y1, e - 0.3), z - r * 2], 0.012, ROPE, { sides: 3, open: true }); b.rod([0, y1 + l * 0.42, z - l * 0.86], [0, y0 + 0.25, z - l * 1.1], 0.012, ROPE, { sides: 3, open: true }); }
  }
}
/** The ropes that hold a mast: from the rail to the top on either side, with the rungs across them; from the top to its head; and down fore and aft. */
function* stays(b, K, H, M, low) {
  const z = M.z * K.L, foot = H.rail(H.zt(z)) - 0.85, h = M.h, mid = foot + h * 0.52, n = low ? 2 : 4, over = K.after && H.zt(z - 1) < K.after ? K.up : 0;
  for (const s of [-1, 1]) {
    const at = (k) => { const q = z - 0.15 - k * (low ? 1.2 : 0.42), t = H.zt(q); return [s * (H.half(t, H.rail(t)) + 0.14), H.rail(t) + over - 0.05, q]; }, to = (k) => [s * K.W * 0.085, mid - 0.05, z - 0.05 - k * 0.05], a = at(0), c = at(n - 1); b.box([0.3, 0.07, Math.abs(c[2] - a[2]) + 0.3], [(a[0] + c[0]) / 2, a[1] - 0.1, (a[2] + c[2]) / 2], TAR);
    for (let k = 0; k < n; k++) { b.rod(at(k), to(k), 0.021, ROPE, { sides: 3, open: true }); if (!low) b.ball([at(k)[0], at(k)[1] + 0.1, at(k)[2]], 0.055, TAR, { detail: 0 }); }
    if (!low) for (let y = a[1] + 0.6; y < mid - 0.5; y += 0.46) { const f = (y - a[1]) / (mid - 0.05 - a[1]), p = at(0).map((v, i) => lerp(v, to(0)[i], f)), q = at(n - 1).map((v, i) => lerp(v, to(n - 1)[i], f)); b.rod(p, q, 0.011, ROPE, { sides: 3, open: true }); }
    for (let k = 0; k < (low ? 1 : 2); k++) b.rod([s * K.W * 0.105, mid + 0.04, z - k * 0.25], [s * 0.05, foot + h * 0.93, z], 0.015, ROPE, { sides: 3, open: true });
    const tb = H.zt(z - h * 0.2); if (!low) b.rod([s * (H.half(tb, H.rail(tb)) + 0.02), H.rail(tb) + (tb < K.after ? K.up : 0), H.along(tb, H.rail(tb))], [0, foot + h * 0.9, z], 0.014, ROPE, { sides: 3, open: true });
    yield;
  }
}
/**
 * What hangs at her side for whoever comes by in a small boat: a basket on a line from a spar, just over the water, a cloth over it and a note on it (what is in it: features/comeupon.js); and beside it a ladder of rope.
 * The same on either side. Returns where one hangs: how far out, how far before the middle.
 */
function basket(b, K, H, look, low) {
  const z = K.hang * K.L, t = H.zt(z), top = H.rail(t), edge = H.half(t, top), out = edge + 0.66, y = 0.62, up = z + 0.86, WICKER = '#b98a4e', BAND = '#8d6236', line = { sides: 3, open: true };
  for (const s of [1, -1]) {
    for (const k of [-0.2, 0.2]) { b.rod([s * (edge - 0.1), top + 0.14, up + k], [s * (edge + 0.16), top + 0.03, up + k], 0.016, C.rope, line); b.rod([s * (edge + 0.16), top + 0.03, up + k], [s * (edge + 0.16), 0.08, up + k], 0.016, C.rope, line); }
    const gap = low ? 0.5 : 0.32; for (let h = 0.2; h < top - 0.12; h += gap) b.rod([s * (edge + 0.16), h, up - 0.24], [s * (edge + 0.16), h, up + 0.24], 0.022, C.pale, { sides: low ? 3 : 5 });
    b.rod([s * (edge - 0.5), top + 0.12, z], [s * (out + 0.08), top + 0.3, z], 0.05, C.oak, { sides: low ? 4 : 7, r2: 0.034 }); b.rod([s * out, top + 0.27, z], [s * out, y + 0.5, z], 0.014, C.rope, line);
    b.turned([[0, 0], [0.18, 0], [0.23, 0.1], [0.265, 0.27], [0.23, 0.27]], [s * out, y, z], WICKER, { around: low ? 7 : 14 }); b.turned([[0.255, 0.265], [0.2, 0.335], [0.1, 0.375], [0, 0.385]], [s * out, y, z], look.paint[2], { around: low ? 7 : 14 });
    b.ring([s * out, y + 0.27, z], 0.235, 0.017, BAND, { axis: 2, around: low ? 5 : 12, sides: low ? 3 : 5, kind: 'paint', arc: Math.PI }); b.box([0.016, 0.17, 0.13], [s * (out + 0.275), y + 0.15, z], C.cream);
    if (!low) { for (const [h, r] of [[0.03, 0.192], [0.1, 0.236], [0.18, 0.254], [0.262, 0.268]]) b.ring([s * out, y + h, z], r, 0.013, BAND, { axis: 1, around: 14, sides: 4, kind: 'paint' }); b.ball([s * (out + 0.287), y + 0.12, z], 0.02, '#b8402f', { detail: 0 }); }
  }
  return [out, z];
}
/** The bowsprit, the stays that come down to it, a loose jib, the cable down to the anchor. */
function bow(b, K, H, look, low) {
  const y = H.rail(1) + 0.05, z = H.along(1, H.rail(1)), out = K.L * 0.2, tip = [0, y + out * 0.36, z + out], M = K.masts[0], zm = M.z * K.L, foot = H.rail(H.zt(zm)) - 0.85, on = (k) => [0, lerp(y - 0.25, tip[1], k), lerp(z - 1.1, tip[2], k)], [c0, c1] = look.cloth, open = { sides: 3, open: true };
  b.rod(on(0), tip, 0.13, C.oak, { sides: low ? 5 : 8, r2: 0.055 }); b.ball(tip, 0.08, GOLD, { kind: 'metal' }); const t1 = [0, foot + M.h * 0.52, zm + 0.2], t2 = [0, foot + M.h * 0.9, zm + 0.15]; b.rod(on(0.55), t1, 0.022, ROPE, open); b.rod(on(0.97), t2, 0.018, ROPE, open); b.rod(on(0.95), [0, 0.35, H.along(1, 0.35) + 0.06], 0.02, ROPE, open);
  { const p = on(0.95), n = low ? 3 : 8, P = (u, v) => { const a = [0, 1, 2].map((i) => lerp(p[i], t2[i], 0.04 + 0.6 * v)), l = (1 - v) * K.L * 0.17 * u; return [0.1 + 0.28 * Math.sin(Math.PI * u) * (1 - v) + 0.05 * Math.sin(u * 14) * (1 - v), a[1] - l * 0.18 - 0.2 * Math.sin(Math.PI * u) * (1 - v), a[2] - l]; }; b.skin(Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => P(i / n, j / n * 0.98))), (j) => (j % 2 ? c0 : c1), { closed: false, kind: 'sail' }); }
  const tc = 0.93, yc = H.rail(tc) - 0.75, q = H.at(tc, yc, 1, 0.02); b.ring(q, 0.12, 0.035, C.iron, { axis: 0, around: 10 }); b.pipe([q, [q[0] + 0.35, yc * 0.45, q[2] + 1.1], [q[0] + 0.6, -0.5, q[2] + 2.6], [q[0] + 0.8, -1.4, q[2] + 4.2]], 0.045, C.iron, { steps: low ? 5 : 12, sides: 5 }); // (at anchor)
  if (!low && K.masts.length > 1) { const t = 0.86, a = H.at(t, H.rail(t) + 0.05, -1, -0.2), e = [a[0] - 0.9, a[1] + 0.12, a[2] + 0.25]; b.beam(a, e, 0.16, 0.16, TAR); b.rod(e, [e[0], e[1] - 1.5, e[2]], 0.05, C.iron, { kind: 'metal' }); b.rod([e[0], e[1] - 0.45, e[2] - 0.42], [e[0], e[1] - 0.45, e[2] + 0.42], 0.05, C.dark); b.pipe([[e[0], e[1] - 1.1, e[2] - 0.5], [e[0], e[1] - 1.45, e[2] - 0.28], [e[0], e[1] - 1.55, e[2]], [e[0], e[1] - 1.45, e[2] + 0.28], [e[0], e[1] - 1.1, e[2] + 0.5]], 0.05, C.iron, { steps: 12, sides: 5 }); } // (the other one hangs at the side)
}
/** A flag, waving: `l` long, `h` high, from its staff aft. */
function flag(b, [x, y, z], l, h, colors, low, point = false) { const n = low ? 3 : 8; for (let k = 0; k < colors.length; k++) b.skin(Array.from({ length: n + 1 }, (_, i) => { const u = i / n, w = point ? 1 - u * 0.9 : 1; return [0, 1].map((e) => [x + 0.1 * l * u * Math.sin(u * 6.5 + 0.6), y - h * (0.5 + ((k + e) / colors.length - 0.5) * w) - 0.12 * l * u * u, z - l * u]); }), colors[k], { closed: false, kind: 'cloth' }); }
/** One mesh of the lit panes. */
function panes(list) { const p = []; for (const [a, c, d, e] of list) p.push(...a, ...c, ...d, ...a, ...d, ...e); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, buildingMats().glass); m.receiveShadow = false; return m; }

/** From afar: its outline and its colours, all in one mesh, and the lit panes. (Its spars and shrouds stouter than they are: a kilometre off a mast as thick as it is came to a fifth of a dot of the screen, and the sails hung in the air above the hull.) */
function outlined(K, H, look, glass) {
  const b = new Build(3), ts = [0, 0.15, 0.4, 0.65, 0.85, 0.95, 1], [band] = look.paint, kind = 'cloth', o = { closed: false, kind };
  for (const s of [1, -1]) { for (const [lo, hi, c] of [[() => -0.5, () => 0.24, WET], [() => 0.24, (t) => H.rail(t) * 0.62, OAK[0]], [(t) => H.rail(t) * 0.62, (t) => H.rail(t) + 0.1, band]]) b.skin(ts.map((t) => [H.at(t, hi(t), s), H.at(t, lo(t), s)]), c, { ...o, flip: s < 0 }); if (K.up) b.skin([0, K.after / 2, K.after].map((t) => [H.at(t, H.rail(t) + K.up, s), H.at(t, H.rail(t), s)]), band, { ...o, flip: s < 0 }); }
  b.skin(ts.map((t) => [-1, 1].map((s) => H.at(t, H.rail(t) - 0.3, s))), DECK[0], { ...o, flip: true }); const top = H.rail(0) + K.up, zb = H.along(0, top), w = H.half(0, H.rail(0)); b.skin([[[-w, top, zb], [-w * 0.6, -0.4, H.along(0, 0)]], [[w, top, zb], [w * 0.6, -0.4, H.along(0, 0)]]], '#65452c', { ...o, flip: true });
  if (K.up) { const t = K.after, z = H.along(t, H.rail(t)), a = H.half(t, H.rail(t)), y = H.rail(t) + K.up - 0.4; b.skin([[[-a, y, z], [-a, y - 1.6, z]], [[a, y, z], [a, y - 1.6, z]]], '#7d5836', o); b.skin([0, t].map((q) => [-1, 1].map((s) => H.at(q, H.rail(q) + K.up - 0.4, s))), DECK[1], { ...o, flip: true }); } else b.box([w * 1.4, 1.7, 2.9], [0, H.rail(0.2), H.along(0.2, 1)], '#7d5836', { kind });
  for (const M of K.masts) {
    const z = M.z * K.L, foot = H.rail(H.zt(z)) - 0.85, rod = (p, q, r) => b.rod(p, q, r, C.oak, { sides: 3, open: true, kind }); rod([0, foot, z], [0, foot + M.h, z], 0.3); for (const s of [-1, 1]) { const t = H.zt(z - 0.8); b.skin([[[s * H.half(t, H.rail(t)), H.rail(t), z + 0.2], [s * (H.half(t, H.rail(t)) - 0.6), H.rail(t), z - 1]], [[s * 0.45, foot + M.h * 0.54, z + 0.05], [s * 0.1, foot + M.h * 0.54, z - 0.35]]], ROPE, o); }
    M.yards.forEach(([f, a, how], k) => { const y = foot + M.h * f, l = a * K.W; rod([-l, y, z + 0.16], [l, y, z + 0.16], how === 'rolled' ? 0.34 : 0.2); if (how !== 'rolled') { const below = k ? foot + M.h * M.yards[k - 1][0] : foot + 1.6, deep = Math.min(y - below - 0.35, M.h * 0.34) * 0.86; b.skin([-1, 0, 1].map((u) => [0, 0.5, 1].map((v) => [u * l * 0.93, y - deep * v * (u ? 1 : 0.9), z + 0.2 + 0.3 * Math.sin(v * Math.PI)])), look.cloth[0], o); } });
    if (M.gaff) { const l = K.L * 0.2, y = foot + M.h * 0.44; rod([0, y, z], [0, y + l * 0.42, z - l * 0.86], 0.24); rod([0, foot + K.up * 0.6 + 1.7, z], [0, foot + K.up * 0.6 + 1.95, z - l * 1.12], 0.18); }
  }
  const y = H.rail(1), z = H.along(1, y), out = K.L * 0.2; b.rod([0, y - 0.2, z - 0.8], [0, y + 0.05 + out * 0.36, z + out], 0.22, C.oak, { sides: 3, open: true, kind }); const g = new THREE.Group(); b.into(g, { shadow: false }); const mesh = g.children[0]; mesh.add(panes(glass)); return mesh;
}

/** How one ship is painted and rigged: by its site's own number. */
const lookOf = (variant) => { const R = mulberry32(4100 + variant * 29), paint = PAINT[Math.floor(R() * PAINT.length)], cloth = CLOTH[Math.floor(R() * CLOTH.length)]; return { seed: variant, paint, cloth, sign: R() < 0.6 ? [1, cloth[0] === '#b9683f' ? '#ecdfc2' : paint[2]] : null, brace: (R() < 0.5 ? -1 : 1) * (0.1 + R() * 0.16) }; };
/** A ship made for its site a little at a time (world/landmarks.js runs it over frames); on Low a plainer one: broad planks, few ropes, nothing lying about on deck. */
export function* shipSteps(variant, low = false) {
  const base = KINDS[variant % KINDS.length], big = 0.94 + (variant % 7) * 0.02, K = { ...base, L: base.L * big, W: base.W * (0.98 + (variant % 5) * 0.012) }, H = lines(K), look = lookOf(variant), b = new Build(variant + 3), glass = [];
  yield* hull(b, K, H, look, low); yield; sternBoard(b, K, H, look, low, glass); yield; if (K.after) yield* afterdeck(b, K, H, look, low, glass); else house(b, K, H, look, low, glass); yield; clutter(b, K, H, low); yield; bow(b, K, H, look, low); const hangs = basket(b, K, H, look, low); yield;
  for (const M of K.masts) { yield* mast(b, K, H, M, look, low, look.brace); yield* stays(b, K, H, M, low); }
  // the flag at the stern, a pennant at the highest mast; a lantern
  const top = H.rail(0) + K.up, z0 = H.along(0, top), main = K.masts.reduce((p, q) => (q.h > p.h ? q : p)), ym = H.rail(H.zt(main.z * K.L)) - 0.85 + main.h; b.rod([0, top, z0 + 0.08], [0, top + 2.3, z0 - 0.35], 0.035, C.pale, { sides: 5 }); flag(b, [0, top + 2.25, z0 - 0.36], 1.5, 0.95, [look.paint[2], look.paint[1], look.paint[2]], low); flag(b, [0, ym + 0.45, main.z * K.L], 2.6, 0.3, [look.paint[2]], low, true); b.rod([0, ym, main.z * K.L], [0, ym + 0.5, main.z * K.L], 0.02, C.oak, { sides: 4 });
  { const x = K.up ? H.half(0, H.rail(0)) * 0.55 : 0.4, y = top + (K.up ? 0.55 : 0.5), z = z0 - 0.12; b.rod([x, top - 0.1, z0], [x, y, z], 0.03, C.iron, { kind: 'metal' }); b.drum([x, y + 0.42, z], 0.16, 0.08, GOLD, { axis: 1, sides: 6, r2: 0.05 }); b.drum([x, y + 0.02, z], 0.13, 0.05, GOLD, { axis: 1, sides: 6 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = (i + 1) / 6 * TAU, P = (q, e) => [x + Math.cos(q) * 0.12, y + e, z + Math.sin(q) * 0.12]; glass.push([P(c, 0.04), P(a, 0.04), P(a, 0.4), P(c, 0.4)]); } }
  yield; const group = new THREE.Group(); b.into(group); group.add(panes(glass)); yield; const outline = outlined(K, H, look, glass), blocks = []; for (let z = -K.L / 2 + 0.6; z < K.L / 2; z += K.W * 0.32) blocks.push([0, z, Math.max(0.7, H.half(H.zt(z), 0.6))]);
  const side = (s) => Array.from({ length: low ? 12 : 26 }, (_, i, n = low ? 11 : 25) => { const [x, , z] = H.at(i / n, 0.06, s); return [x, z]; }), line = [...side(1), ...side(-1).reverse().slice(H.half(1, 0.06) < 0.05 ? 1 : 0)]; // (where the water meets her side)
  return { group, outline, blocks, line, basket: hangs, radius: K.L / 2, height: main.h + K.side };
}
