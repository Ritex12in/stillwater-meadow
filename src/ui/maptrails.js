// The trails on the map: thin lines in the colour of trodden earth, wherever you have explored the land; on the globe, close to, the same, fainter. None is saved: they follow from the seed, as the land itself does. They
// are found by the helper beside the page (world/landahead.js), a piece of the map at a time while the map is open and you stand or walk, the nearest to its middle first, and then kept until you leave. (Where there can be no
// helper the map has none: to find them the page itself would stand still, for seconds.)
import { smooth } from '../core/math.js';
import { SIDE } from '../core/fold.js';
import { rideCam } from '../systems/camera.js';
import { CELL, SPAN, pieceAt } from '../systems/explored.js';
import { askTrails } from '../world/landahead.js';
import { plainer } from '../world/trailsketch.js';
import { outTo, placeUnder } from './mapsheet.js';

const HALF = SIDE / 2, INKS = [['rgba(52, 38, 20, 0.5)', 3], ['#f6e6bd', 1.45]]; // (first the shade beside it, then the trail: how wide, in points of the screen)
const found = new Map(); // (by the piece, a tile of ui/mapland.js: { pts, near, far: its lines, close to and from far off, out, rev: those of them in explored land, as ways out from the ball's middle })
let asking = false;

/** Draw a line through its points into a path, round where it bends, as a pen goes (within some 14 m of the bend, so that it does not leave the trail). */
function penned(P, l) {
  const n = l.length - 1, way = l.map((_, i) => { const [a, b] = l[Math.max(0, i - 1)], [c, d] = l[Math.min(n, i + 1)], m = Math.hypot(c - a, d - b) || 1; return [(c - a) / m, (d - b) / m]; });
  l.forEach(([c, d], i) => { if (!i) { P.moveTo(c, d); return; } const [a, b] = l[i - 1], u = way[i - 1], v = way[i], h = Math.min(14, Math.hypot(c - a, d - b) / 3); P.bezierCurveTo(a + u[0] * h, b + u[1] * h, c - v[0] * h, d - v[1] * h, c, d); });
}
/** Lines (each ended by NaN, NaN) as a path to be drawn; `off`: how much plainer than they are (m). */
function pathOf(pts, off) {
  const P = new Path2D(); let way = [];
  for (let i = 0; i < pts.length; i += 2) { if (pts[i] === pts[i]) { way.push([pts[i], pts[i + 1]]); continue; } if (way.length > 1) penned(P, off ? plainer(way, off) : way); way = []; }
  return P;
}
/** Have the next of these pieces looked for, the first that has not been: `news()` when it has come. */
export function seekTrails(pieces, news) {
  if (asking || (rideCam.on && Math.abs(rideCam.v) > 5)) return; const T = pieces.find((q) => !found.has(q)); if (!T) return; // (a machine wants the ground ahead of it before anything else)
  asking = askTrails({ f: T.face, a: T.a, b: T.b, w: T.w * CELL, h: T.h * CELL }, (pts) => { asking = false; if (!pts) return; found.set(T, { pts, near: null, far: null, out: null, rev: -1 }); if (pts.length) news(); });
}
/** Draw those of some pieces, on a canvas that is laid out in metres of their face, `m` of them to a point of the screen. */
export function drawTrails(ctx, pieces, m) {
  const far = m > 4.5, plain = 1 - 0.55 * smooth(3, 10, m), list = []; for (const T of pieces) { const F = found.get(T); if (F && F.pts.length) list.push(far ? F.far || (F.far = pathOf(F.pts, 7)) : F.near || (F.near = pathOf(F.pts))); } if (!list.length) return;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'butt'; ctx.globalAlpha = plain; for (const [ink, w] of INKS) { ctx.strokeStyle = ink; ctx.lineWidth = w * m * (far ? 0.8 : 1); for (const P of list) ctx.stroke(P); } ctx.restore();
}

/** Those of a piece that lie in explored land: the way out to each point, x, y, z, each line ended by NaN. */
function outOf(T, F) {
  const E = pieceAt(T.face, T.row, T.col), rev = E ? E.rev : 0; if (F.rev === rev) return F.out; F.rev = rev; const out = []; let way = [];
  const end = () => { if (way.length > 1) { for (const [a, b] of plainer(way, 12)) out.push(...outTo({ face: T.face, a, b })); out.push(NaN, NaN, NaN); } way = []; };
  const at = (v, o) => Math.min(SPAN - 1, Math.max(0, Math.floor((v + HALF) / CELL) - o)), seen = (a, b) => { const k = at(b, T.y) * SPAN + at(a, T.x); return E && (E.bits[k >> 3] >> (k & 7)) & 1; };
  for (let i = 0; i < F.pts.length; i += 2) { const a = F.pts[i], b = F.pts[i + 1]; if (a !== a) { end(); continue; }
    const l = way[way.length - 1], n = l ? Math.max(1, Math.ceil(Math.hypot(a - l[0], b - l[1]) / 24)) : 1; for (let k = 1; k <= n; k++) { const x = l ? l[0] + (a - l[0]) * k / n : a, y = l ? l[1] + (b - l[1]) * k / n : b; if (seen(x, y)) way.push([x, y]); else end(); } }
  end(); return (F.out = Float32Array.from(out));
}
/** For tests: how many of these pieces have been looked through and how many are still to be, and how long the trails found in them are (m). */
export function trailsView(pieces) { let done = 0, long = 0; for (const T of pieces) { const F = found.get(T); if (!F) continue; done++; const P = F.pts; for (let i = 2; i < P.length; i += 2) { const d = Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]); if (d === d) long += d; } } return { done, left: pieces.length - done, long: Math.round(long), asking }; }
/** Draw all that have been found on the globe, as plain as `alpha` (and fainter the smaller it is: from far off they would only be a smudge). */
export function drawTrailsOnBall(ctx, V, W, H, alpha) {
  const a = alpha * 0.8 * smooth(0.03, 0.07, V.scale); if (a < 0.02 || !found.size) return; const R = 760 * V.scale; let any = false; ctx.beginPath();
  for (const [T, F] of found) {
    if (!F.pts.length) continue; const mid = { face: T.face, a: T.a + (T.w * CELL) / 2, b: T.b + (T.h * CELL) / 2 }, m = V.at(mid, outTo(mid)); if (!m || m.z < 0.08 || Math.abs(m.x) > W / 2 + R || Math.abs(m.y) > H / 2 + R) continue;
    const o = outOf(T, F), h = [0, 0, 0]; let last = null;
    for (let i = 0; i < o.length; i += 3) { if (o[i] !== o[i]) { last = null; continue; } h[0] = o[i]; h[1] = o[i + 1]; h[2] = o[i + 2]; const p = V.curl >= 1 ? V.ball(h) : V.at(placeUnder(h), h, m); if (p && last) { ctx.lineTo(p.x, p.y); any = true; } else if (p) ctx.moveTo(p.x, p.y); last = p; }
  }
  if (!any) return; ctx.save(); ctx.lineJoin = 'round'; ctx.globalAlpha = a; ctx.strokeStyle = INKS[0][0]; ctx.lineWidth = 2.2; ctx.stroke(); ctx.strokeStyle = INKS[1][0]; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
}
