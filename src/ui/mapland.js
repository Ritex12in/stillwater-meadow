// The map's pictures of the land you have been in, close to. None is saved: they are worked out from the seed, as the land itself is.
// Each piece of a face of the ball (about a kilometre square: systems/explored.js) has a small picture of its own, PX
// pixels to a cell, painted a cell at a time and only for explored cells and those beside them, a few milliseconds a frame
// while the map is open, nearest the middle of the view first, and all of them roughly before any is painted finely. A picture belongs to its place on the ball, so it stays good
// however the plane you walk on is laid out, and it is turned and laid with its face (ui/mapsheet.js). A painted cell is never
// painted again: what hides the unexplored land is a mask laid over the pictures when the map is drawn (one soft-edged dot
// a cell, all of them put side by side unturned and only then turned and smoothed, so that no seam shows between the pieces),
// so walking on only adds cells. The trails are drawn over the pictures and lie under the same mask (ui/maptrails.js). The colours are the country's own in summer (meadow, lush wood, heath, grove, snow, desert,
// swamp and the rest), lit from the north-west so the hills stand out, with a faint line every 20 m of height. Over them lies the snow of the season, thin enough for the country to show, and the ice of the lakes: those come and
// go with the year, so of each piece it is kept how cold it is there, and once the season has moved its picture is put together anew.
import { clamp, smooth } from '../core/math.js';
import * as fold from '../core/fold.js';
import { seasonState } from '../core/state.js';
import { iceFrom, snowFrom } from '../core/year.js';
import { shadeWay } from '../core/lie.js';
import { rawHeight, seaAt, lakeAt, coldBase, coldAt, moistAt, snowCold, snowOf, tundraOf, treeless, highGround, dryOf, lushOf, groveAt, biomesAt, aboveTrees, feltHeight, ASPECT, riverNear, lakeChill, yearAt } from '../core/shape.js';
import { CELL, SPAN, CELLS, ROW, pieceAt } from '../systems/explored.js';
import { drawTrails } from './maptrails.js';

const { SIDE, squareBeside, placedIn, placeIn, spotOf, squareAt, northAt } = fold, FACE = fold.faceSquares(), HALF = SIDE / 2;
const PX = 8, M = CELL / PX, PIECE = CELL * SPAN, MOST = 220, REACH = 700; // pixels to a cell; metres to a pixel; a piece's side (m); how many pictures are kept; how far a river may reach over a face's edge (m)
const DOTS = 4, COLD0 = -0.4, COLD1 = 0.0065; // of the season's snow: dots to a cell; and how a dot's cold is kept, in a byte (0: no snow can lie there)

// ── The land's colours ─────────────────────────────────────────
const C = {
  meadow: [128, 174, 94], lush: [70, 130, 74], dry: [204, 184, 112], grove: [233, 170, 198], plains: [162, 200, 110],
  desert: [231, 204, 143], swamp: [84, 104, 70], enchanted: [60, 150, 140], volcanic: [62, 54, 58], beach: [237, 221, 171],
  tundra: [176, 160, 128], rock: [150, 146, 138], high: [222, 217, 194], snow: [240, 245, 252],
  lake: [92, 166, 226], lakeDeep: [54, 122, 200], ice: [208, 230, 244], sea: [58, 122, 192], seaDeep: [30, 74, 142], river: [84, 156, 224],
};
let r = 0, g = 0, b = 0, chill = NaN, light = 0; // (chill: how cold it is there in its warmest month, for the snow and the ice of the season; NaN: none can lie. light: how the land is lit there; 0: it is a lake)
const set = (c) => { r = c[0]; g = c[1]; b = c[2]; };
const mix = (c, t) => { if (t <= 0) return; if (t > 1) t = 1; r += (c[0] - r) * t; g += (c[1] - g) * t; b += (c[2] - b) * t; };
/** The colour (into r, g, b) of the land at a spot of the plane: `h` its height, `steep` its slope, `shaded` how much of it faces the nearer pole, `lit` how much of it falls away to the north-west. */
function colour(x, z, h, steep, shaded, lit, contour) {
  const L = lakeAt(x, z), lt = L.t(x, z); chill = NaN; light = 0;
  if (h < 0) { // water: a lake (ice in frozen country), or the sea
    if (lt < 1.1 || seaAt(x, z) <= 0) { if (L.frozen) set(C.ice); else { set(C.lake); mix(C.lakeDeep, -h / 3); chill = lakeChill(L); } } else { set(C.sea); mix(C.seaDeep, -h / 22); }
    return;
  }
  const base = coldBase(x, z), rain = moistAt(x, z), cold = coldAt(x, z, h + ASPECT * shaded, base), snow = snowOf(snowCold(cold, rain)), bio = biomesAt(x, z, h, base, rain);
  set(C.meadow);
  mix(C.lush, lushOf(rain) * (1 - treeless(cold))); mix(C.dry, dryOf(rain)); mix(C.plains, bio.plains * 0.8);
  mix(C.desert, bio.desert * (1 - smooth(170, 280, h))); mix(C.swamp, bio.swamp); mix(C.enchanted, bio.enchanted); mix(C.volcanic, bio.volcanic);
  mix(C.grove, groveAt(x, z) * 0.85);
  mix(C.tundra, tundraOf(cold, snow));
  mix(C.rock, Math.max(aboveTrees(feltHeight(x, z, h, shaded, base)) * highGround(h) * 0.75, smooth(0.75, 1.2, steep)));
  mix(C.beach, Math.max(bio.beach, (1 - smooth(1.02, 1.16, lt)) * Math.min(1, L.beach)));
  mix(C.snow, snow); chill = snowCold(cold, rain);
  const rv = riverNear(x, z);
  if (rv) { const half = Math.max(2, rv.w * 0.5); mix(C.river, 1 - smooth(half, half + 4, rv.d)); if (rv.d < half + 3) chill = NaN; } // (a river stays a blue line in white land)
  mix(C.high, 0.26 * smooth(20, 170, h)); // (higher is paler)
  let k = 0.93 * clamp(1 + lit * 0.5, 0.6, 1.2);
  if (contour) k *= 0.93;
  r *= k; g *= k; b *= k; light = k;
}

// ── The pieces ─────────────────────────────────────────────────
const tiles = [], over = []; // (by face, row and column; and the squares that lie across each edge of a face)
let drawn = 0;
/** The cell that lies at column `i` and row `j` of a face, where those run over its edge: `[face, column, row]` on the face beside it. */
function overEdge(f, i, j) {
  const q = FACE[f], s = placedIn(q, (i + 0.5) * CELL - HALF, (j + 0.5) * CELL - HALF), di = Math.round((s.x - q.x) / SIDE), dj = Math.round((s.z - q.z) / SIDE), k = f * 9 + di * 3 + dj + 4, n = over[k] || (over[k] = squareBeside(q, di, dj)), p = placeIn(n, s.x, s.z);
  return [n.face, Math.floor((p.a + HALF) / CELL), Math.floor((p.b + HALF) / CELL)];
}
const inside = (i, j) => i >= 0 && j >= 0 && i < CELLS && j < CELLS;
function seenIn(f, i, j) { const P = pieceAt(f, (j / SPAN) | 0, (i / SPAN) | 0); if (!P) return 0; const k = (j % SPAN) * SPAN + (i % SPAN); return (P.bits[k >> 3] >> (k & 7)) & 1; }
const seen = (f, i, j) => (inside(i, j) ? seenIn(f, i, j) : seenIn(...overEdge(f, i, j)));
function tileAt(face, row, col) {
  const k = (face * ROW + row) * ROW + col; if (tiles[k]) return tiles[k];
  const x = col * SPAN, y = row * SPAN, w = Math.min(SPAN, CELLS - x), h = Math.min(SPAN, CELLS - y), round = new Map(), some = (n) => [-2, -1, 0, 8, 16, 24, n - 1, n, n + 1].filter((v) => v < n + 2);
  for (const j of some(h)) for (const i of some(w)) { const [f, c, d] = inside(x + i, y + j) ? [face, x + i, y + j] : overEdge(face, x + i, y + j), at = [f, (d / SPAN) | 0, (c / SPAN) | 0]; round.set(at.join(), at); } // (the pieces that lie within two cells of it, itself among them: over an edge they do not stand in line with it)
  return (tiles[k] = { face, row, col, x, y, w, h, a: x * CELL - HALF, b: y * CELL - HALF, round: [...round.values()], looked: -1, any: false, want: null, pending: [], rough: [], canvas: null, ctx: null, cold: null, lit: null, year: null, white: null, mask: null, mctx: null, used: 0, folds: -1, sure: true, doubt: false });
}
const W = SPAN + 4, near = new Uint8Array(W * W);
/**
 * Look a piece over (again only once a cell in it or beside it has been marked): the cells to be painted are every explored one
 * and those within two of it, as the mask fades out over those. The mask is a dot a cell: a cell shows in full when most of the
 * cells about it are explored, and half when a few are, so the explored land has a soft, rounded edge reaching a cell or two beyond it.
 */
function lookOver(T) {
  let rev = 0; for (const [f, row, col] of T.round) { const P = pieceAt(f, row, col); if (P) rev += P.rev; }
  if (rev === T.looked) return; T.looked = rev; let any = 0;
  for (let j = 0; j < T.h + 4; j++) for (let i = 0; i < T.w + 4; i++) any |= near[j * W + i] = rev ? seen(T.face, T.x + i - 2, T.y + j - 2) : 0;
  T.any = any > 0; if (!any) return; if (!T.want) T.want = new Uint8Array(SPAN * SPAN);
  if (!T.mask) { T.mask = document.createElement('canvas'); T.mask.width = T.w; T.mask.height = T.h; T.mctx = T.mask.getContext('2d'); }
  const img = T.mctx.createImageData(T.w, T.h), d = img.data;
  for (let j = 0; j < T.h; j++) for (let i = 0; i < T.w; i++) {
    let m = 0, n = 0; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (near[(j + y) * W + i + x]) { m++; if (x > 0 && y > 0 && x < 4 && y < 4) n++; }
    const k = j * SPAN + i, o = (j * T.w + i) * 4; if (m && !T.want[k]) { T.want[k] = 1; T.pending.push(k); }
    d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = Math.min(255, n * 43);
  }
  T.mctx.putImageData(img, 0, 0);
}
/** Does the plane, as it is laid out now, show about a piece what truly lies there? It does all round the face you are on (core/fold.js), and a river may reach over an edge from there: a picture painted without is painted again when it does. */
function sureOf(T) {
  const s = spotOf({ face: T.face, a: T.a + 1, b: T.b + 1 }), q = squareAt(s.x, s.z), a = T.a + (T.w * CELL) / 2, c = T.b + (T.h * CELL) / 2;
  return [[1, 0, a], [-1, 0, a], [0, 1, c], [0, -1, c]].every(([i, j, at]) => {
    if (HALF - (i + j) * at > REACH + PIECE / 2) return true;
    const p = i ? placedIn(q, i * (HALF + 8), clamp(c, 9 - HALF, HALF - 9)) : placedIn(q, clamp(a, 9 - HALF, HALF - 9), j * (HALF + 8)), has = squareAt(p.x, p.z), is = squareBeside(q, Math.round((p.x - q.x) / SIDE), Math.round((p.z - q.z) / SIDE)); return has.face === is.face && has.spin === is.spin;
  });
}

const hs = new Float32Array((PX + 1) * (PX + 1)), few = new Float32Array(PX * PX * 3), shade = [0, 0]; let img = null;
/** The few spots of a first rough look run into one another (and on to the cell's edge, so that the next cell goes on from there). In squares it looked like another map. */
function melt(d, N, big) {
  for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
    const X = (x + 0.5) / big - 0.5, Y = (y + 0.5) / big - 0.5, i = clamp(Math.floor(X), 0, N - 2), j = clamp(Math.floor(Y), 0, N - 2), u = X - i, v = Y - j, p = (j * N + i) * 3, q = p + N * 3, at = (y * PX + x) * 4;
    for (let k = 0; k < 3; k++) { const e = few[p + k] + (few[p + 3 + k] - few[p + k]) * u, f = few[q + k] + (few[q + 3 + k] - few[q + k]) * u; d[at + k] = e + (f - e) * v; } d[at + 3] = 255;
  }
}
/** Paint a cell, worked out at `N` x `N` spots of it: 2 for a first rough look, PX for good. */
function paintCell(T, k, N) {
  if (!T.canvas) { T.canvas = document.createElement('canvas'); T.canvas.width = T.w * PX; T.canvas.height = T.h * PX; T.ctx = T.canvas.getContext('2d'); }
  if (!T.cold) { T.cold = new Uint8Array(T.w * T.h * DOTS * DOTS); T.lit = new Uint8Array(T.cold.length); T.year = new Float32Array(T.w * T.h * 2); }
  img = img || new ImageData(PX, PX); if (!T.sure) T.doubt = true;
  const Q = N + 1, gap = CELL / N, big = PX / N, lx = k % SPAN, ly = (k / SPAN) | 0, a = T.a + lx * CELL, c = T.b + ly * CELL, mid = spotOf({ face: T.face, a: a + CELL / 2, b: c + CELL / 2 }), q = squareAt(mid.x, mid.z);
  // (how the picture's way across and its way down run over the plane, and which way there is north, and shade)
  const o = placedIn(q, a, c), i = placedIn(q, a + 1, c), j = placedIn(q, a, c + 1), ax = i.x - o.x, az = i.z - o.z, bx = j.x - o.x, bz = j.z - o.z, n = northAt(mid.x, mid.z), d = img.data, x0 = q.x - HALF + 0.02, x1 = q.x + HALF - 0.02, z0 = q.z - HALF + 0.02, z1 = q.z + HALF - 0.02; shadeWay(mid.x, mid.z, shade);
  { const y = yearAt(mid.x, mid.z), at = (ly * T.w + lx) * 2; T.year[at] = y.A; T.year[at + 1] = y.m; if (T.white) T.white.s = NaN; } const every = Math.max(1, N / DOTS), wide = Math.max(1, DOTS / N);
  for (let v = 0; v < Q; v++) for (let u = 0; u < Q; u++) hs[v * Q + u] = rawHeight(clamp(o.x + (ax * u + bx * v) * gap, x0, x1), clamp(o.z + (az * u + bz * v) * gap, z0, z1));
  for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
    const p = hs[v * Q + u], e = hs[v * Q + u + 1], f = hs[(v + 1) * Q + u], w = hs[(v + 1) * Q + u + 1], da = (e + w - p - f) / (2 * gap), db = (f + w - p - e) / (2 * gap), gx = da * ax + db * bx, gz = da * az + db * bz;
    colour(o.x + (ax * (u + 0.5) + bx * (v + 0.5)) * gap, o.z + (az * (u + 0.5) + bz * (v + 0.5)) * gap, (p + e + f + w) / 4, Math.hypot(da, db), clamp(-gx * shade[0] - gz * shade[1], -1.2, 1.2), gz * n.x - gx * n.z - gx * n.x - gz * n.z, N === PX && (Math.floor(p / 20) !== Math.floor(w / 20) || Math.floor(e / 20) !== Math.floor(f / 20)));
    if (big > 1) { const at = (v * N + u) * 3; few[at] = r; few[at + 1] = g; few[at + 2] = b; } else { const at = (v * PX + u) * 4; d[at] = r; d[at + 1] = g; d[at + 2] = b; d[at + 3] = 255; }
    if (u % every || v % every) continue; const c = chill === chill ? clamp(Math.round((chill - COLD0) / COLD1), 1, 255) : 0, l = Math.round(light * 200);
    for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) { const at = (ly * DOTS + (v / every) * wide + y) * T.w * DOTS + lx * DOTS + (u / every) * wide + x; T.cold[at] = c; T.lit[at] = l; }
  }
  if (big > 1) melt(d, N, big); T.ctx.putImageData(img, lx * PX, ly * PX); if (N < PX) T.rough.push(k);
}

// ── The season on them ─────────────────────────────────────────
const thin = document.createElement('canvas'), year = { A: 1, m: 0 };
/** A piece's picture as it is at this time of the year: with snow on it, or, where there is none, as it was painted. (Put together again once the season has moved by a hundredth, some hours of play.) */
function asItIs(T) {
  const s = seasonState.season, lag = seasonState.lagged, W = T.white || (T.white = { s: NaN, lag: 0, any: false, canvas: null }); if (!T.cold) return T.canvas;
  if (!(Math.abs(W.s - s) < 0.01 && Math.abs(W.lag - lag) < 0.01)) {
    const w = T.w * DOTS, h = T.h * DOTS, im = new ImageData(w, h), d = im.data; Object.assign(W, { s, lag, any: false });
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
      if (!T.cold[k]) continue; const c = COLD0 + T.cold[k] * COLD1, l = T.lit[k], y = (((j / DOTS) | 0) * T.w + ((i / DOTS) | 0)) * 2; year.A = T.year[y]; year.m = T.year[y + 1];
      const a = l ? 0.8 * snowFrom(c, s, year) : 0.85 * iceFrom(c, lag, year); if (a < 0.02) continue; const q = l ? C.snow : C.ice, m = l ? l / 200 : 1, o = k * 4; W.any = true; d[o] = q[0] * m; d[o + 1] = q[1] * m; d[o + 2] = q[2] * m; d[o + 3] = a * 255;
    }
    if (W.any) {
      if (!W.canvas) { W.canvas = document.createElement('canvas'); W.canvas.width = T.w * PX; W.canvas.height = T.h * PX; } thin.width = w; thin.height = h; thin.getContext('2d').putImageData(im, 0, 0);
      const c = W.canvas.getContext('2d'); c.clearRect(0, 0, T.w * PX, T.h * PX); c.drawImage(T.canvas, 0, 0); c.globalCompositeOperation = 'source-atop'; c.drawImage(thin, 0, 0, T.w * PX, T.h * PX); c.globalCompositeOperation = 'source-over';
    } else W.canvas = null;
  }
  return W.any ? W.canvas : T.canvas;
}

// ── In view ────────────────────────────────────────────────────
/** What of a square of the flat map lies in a picture `w` x `h` large, and `pad` metres more: from and to, across and down (m from the face's middle). */
export function reachOf({ m: [xx, yx, xy, yy, x, y] }, w, h, pad = 0) {
  const d = xx * yy - xy * yx, u = [-w / 2 - x, w / 2 - x], v = [-h / 2 - y, h / 2 - y], a = u.flatMap((p) => v.map((q) => (yy * p - xy * q) / d)), b = u.flatMap((p) => v.map((q) => (xx * q - yx * p) / d));
  return [Math.max(-HALF, Math.min(...a) - pad), Math.min(HALF - 1, Math.max(...a) + pad), Math.max(-HALF, Math.min(...b) - pad), Math.min(HALF - 1, Math.max(...b) + pad)];
}
/** Each square of the map with its pieces in view that hold explored land, or land beside it. */
function inView(V, w, h) {
  const out = [];
  for (const S of V.squares()) {
    const [a0, a1, b0, b1] = reachOf(S, w, h, 2 * CELL), list = []; if (a0 > a1 || b0 > b1) continue;
    for (let row = Math.floor((b0 + HALF) / PIECE); row <= Math.floor((b1 + HALF) / PIECE); row++) for (let col = Math.floor((a0 + HALF) / PIECE); col <= Math.floor((a1 + HALF) / PIECE); col++) { const T = tileAt(S.face, row, col); lookOver(T); if (T.any) list.push(T); }
    if (list.length) out.push([S, list]);
  }
  return out;
}
/** How far a piece's middle lies from the picture's (in points of the screen). */
const awayOf = ({ m }, T) => { const a = T.a + (T.w * CELL) / 2, c = T.b + (T.h * CELL) / 2; return Math.hypot(m[0] * a + m[2] * c + m[4], m[1] * a + m[3] * c + m[5]); };
/** The pieces in view that hold explored land, or land beside it, nearest the middle first. */
export const piecesInView = (V, w, h) => inView(V, w, h).flatMap(([S, list]) => list.map((T) => [awayOf(S, T), T])).sort((p, q) => p[0] - q[0]).map(([, T]) => T);

/** Paint what is still to be painted in view, nearest the middle first, for `ms` milliseconds; once all of it has been painted roughly, `then` milliseconds. Says whether anything was painted. */
export function paintLand(V, w, h, ms, then = ms) {
  const t0 = performance.now(), todo = []; let did = false;
  for (const [S, list] of inView(V, w, h)) for (const T of list) {
    if (T.folds !== fold.folds) { T.folds = fold.folds; T.sure = sureOf(T); if (T.sure && T.doubt) { T.doubt = false; T.pending = []; T.rough = []; T.want.forEach((v, k) => { if (v) T.rough.push(k); }); } }
    if (T.pending.length || T.rough.length) todo.push([awayOf(S, T), T]);
  }
  todo.sort((p, q) => p[0] - q[0]);
  for (const [which, N, most] of [['pending', 2, ms], ['rough', PX, then]]) for (const [, T] of todo) while (T[which].length) { paintCell(T, T[which].pop(), N); did = true; if (performance.now() - t0 > most) return true; }
  return did;
}
export const landLeft = (V, w, h) => inView(V, w, h).reduce((n, [, list]) => n + list.reduce((m, T) => m + T.pending.length + T.rough.length, 0), 0);

let mask = null, mctx = null;
/** Keep to one side of a square's corner-to-corner line, where two squares of the ball share one of the map. */
function halfOf(c, { q, cut }) { if (!cut) return; const ok = [[-1, -1], [1, -1], [1, 1], [-1, 1]].filter(([u, v]) => { const s = placedIn(q, u * HALF, v * HALF); return cut[0] * s.x + cut[1] * s.z + cut[2] > -1; }); c.beginPath(); ok.forEach(([u, v], k) => c[k ? 'lineTo' : 'moveTo'](u * HALF, v * HALF)); c.closePath(); c.clip(); }
/** Draw the explored land over an empty canvas, `w` x `h` large with `dots` pixels to a point, as plain as `alpha`. */
export function drawLand(ctx, V, w, h, dots, alpha) {
  if (alpha <= 0) return; const list = inView(V, w, h); drawn++; if (!list.length) return;
  const r2 = Math.hypot(w, h) / 2 / (V.scale * V.k) + CELL, i0 = Math.floor((V.x - r2) / CELL), j0 = Math.floor((V.z - r2) / CELL), n = Math.ceil((2 * r2) / CELL) + 2, size = 2 ** Math.ceil(Math.log2(Math.max(64, n))), o = 0.75 / V.scale / dots, W2 = (w / 2) * dots, H2 = (h / 2) * dots;
  if (!mask) { mask = document.createElement('canvas'); mctx = mask.getContext('2d'); } if (mask.width !== size) mask.width = mask.height = size;
  mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, size, size); ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = V.scale * M * dots < 0.6 ? 'medium' : 'low';
  for (const [S, pieces] of list) {
    const m = S.m, p = placedIn(S.q, 0, 0), u = placedIn(S.q, CELL, 0), v = placedIn(S.q, 0, CELL);
    ctx.save(); ctx.setTransform(m[0] * dots, m[1] * dots, m[2] * dots, m[3] * dots, m[4] * dots + W2, m[5] * dots + H2); halfOf(ctx, S);
    mctx.save(); mctx.setTransform((u.x - p.x) / CELL / CELL, (u.z - p.z) / CELL / CELL, (v.x - p.x) / CELL / CELL, (v.z - p.z) / CELL / CELL, p.x / CELL - i0, p.z / CELL - j0); halfOf(mctx, S); mctx.imageSmoothingEnabled = false;
    // (each a hair wider than it is, so that they meet without a seam)
    for (const T of pieces) { T.used = drawn; if (T.canvas) ctx.drawImage(asItIs(T), T.a - o, T.b - o, T.w * CELL + 2 * o, T.h * CELL + 2 * o); mctx.drawImage(T.mask, T.a, T.b, T.w * CELL, T.h * CELL); }
    drawTrails(ctx, pieces, 1 / (V.scale * V.k)); ctx.restore(); mctx.restore();
  }
  // the mask over them: cells of the map's own plane, turned with it
  const f = V.flat(i0 * CELL, j0 * CELL), k = V.scale * V.k * CELL * dots; ctx.setTransform(V.c * k, V.s * k, -V.s * k, V.c * k, f.x * dots + W2, f.y * dots + H2);
  ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = alpha; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(mask, 0, 0); ctx.restore();
  // (more pictures than are kept: those not drawn for the longest time are given up)
  const kept = tiles.filter((T) => T && T.canvas); if (kept.length > MOST) for (const T of kept.sort((p, q) => p.used - q.used).slice(0, kept.length - MOST)) { if (T.used === drawn) break; T.canvas = T.ctx = T.cold = T.lit = T.year = T.white = null; T.want = null; T.pending = []; T.rough = []; T.looked = -1; T.doubt = false; }
}
