// The map's grid: latitude and longitude, as they lie on the ball. Every 30 degrees a bold line, every 10 a faint one, and closer
// in finer ones between, each coming in softly as there is room for it. Degrees east and west are counted from home. While the map is
// flat, or on its way to being a globe, the lines are found by looking how the degrees run over a coarse net of knots, so they bend
// as they do on the ball; on the globe each line is drawn as the circle it is.
import { BALL } from '../core/fold.js';
import { smooth } from '../core/math.js';
import { POLE, degreesOf, outAt, placeUnder } from './mapsheet.js';

const RAD = Math.PI / 180, DEGREE = BALL * RAD, { abs, acos, atan2, ceil, cos, floor, hypot, max, min, sin, sqrt } = Math;
// each finer set of lines: how many degrees apart, how plain, how thick
const SETS = [[30, 0.42, 1.4], [10, 0.23, 1], [5, 0.17, 1], [1, 0.15, 1], [0.5, 0.11, 1]], setOf = (L) => (L % 30 === 0 ? 0 : L % 10 === 0 ? 1 : L % 5 === 0 ? 2 : L % 1 === 0 ? 3 : 4);
const POLES = [1, -1].map((s) => { const h = POLE.map((n) => n * s); return [placeUnder(h), h]; });
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180, named = (v, a, b) => (v === 0 ? '0°' : `${+abs(v).toFixed(1)}° ${v > 0 ? a : b}`), latName = (v) => (v === 0 ? 'Equator' : named(v, 'N', 'S')), lonName = (v) => (abs(v) === 180 ? '180°' : named(v, 'E', 'W'));

/** How plain each set of lines is where a degree is `px` pixels wide (`thin`: how much closer the lines of longitude are there than at the equator), and up to which latitude its lines of longitude run: they stop where they would run together. */
function plan(px, thin) {
  const on = SETS.map(([by], k) => (k === 0 ? 1 : k === 1 ? smooth(14, 34, by * px) : smooth(55, 110, by * px * thin))), last = on.reduce((m, v, k) => (v > 0.02 ? k : m), 0);
  return { on, by: SETS[last][0], end: SETS.map(([by], k) => { if (!k) return 90; const e = acos(min(1, 8 / (by * px))) / RAD; return e < 85 ? floor(e / 5) * 5 : e; }) };
}

// ── Flat, or curling up ────────────────────────────────────────
function flatGrid(V, W, H, lat, lon, labels) {
  const KNOT = abs(V.lat) > 84 ? 24 : V.scale > 0.25 ? 72 : 36, m = V.curl > 0 ? 1.35 : 1, nx = ceil((W * m) / KNOT) + 1, ny = ceil((H * m) / KNOT) + 1, x0 = (-W * m) / 2, y0 = (-H * m) / 2, at = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = V.curled(x0 + i * KNOT, y0 + j * KNOT); if (c) { const d = degreesOf(c.h); c.lat = d.lat; c.lon = d.lon; } at.push(c); }
  const pole = POLES.map(([p, h], k) => (abs(V.lat - (k ? -90 : 90)) < 60 ? V.at(p, h) : null));
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = j * nx + i, c = [at[o], at[o + 1], at[o + nx + 1], at[o + nx]]; if (!c[0] || !c[1] || !c[2] || !c[3]) continue;
    // where a line of value `L` cuts the edges of this square of the net, `v` being the values at its corners
    const cuts = (v, L) => { const out = []; for (let k = 0; k < 4; k++) { const p = v[k], q = k < 3 ? v[k + 1] : v.close; if (p < L === q < L) continue; const t = (L - p) / (q - p), a = c[k], b = c[(k + 1) % 4]; out.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, k, a.lat + (b.lat - a.lat) * t]); } return out; };
    const v = c.map((p) => p.lat); v.close = v[0];
    for (let L = ceil(min(...v) / lat.by) * lat.by, top = max(...v); L <= top; L += lat.by) {
      const e = cuts(v, L), set = setOf(L); if (e.length < 2 || abs(L) >= 90) continue; lat.path[set].moveTo(e[0][0], e[0][1]); lat.path[set].lineTo(e[1][0], e[1][1]);
      if (!i) { const l = e.find((q) => q[2] === 3); if (l) labels.push([latName(L), l[0] + 8, l[1] - 5, 'left', lat.on[set]]); }
    }
    const w = [c[0].lon]; for (let k = 1; k < 4; k++) w.push(w[k - 1] + wrap(c[k].lon - w[k - 1])); w.close = w[3] + wrap(c[0].lon - w[3]);
    const round = abs(w.close - w[0]) > 180 && pole[c[0].lat > 0 ? 0 : 1]; // (the pole lies in it: its lines run out from there)
    for (let L = ceil(min(...w, w.close) / lon.by) * lon.by, top = max(...w, w.close); L <= top; L += lon.by) {
      const e = cuts(w, L), set = setOf(L), P = lon.path[set], end = lon.end[set];
      if (round) { if (set === 0) for (const q of e) { P.moveTo(round.x, round.y); P.lineTo(q[0], q[1]); } } else if (e.length > 1) {
        let [p, q] = e; if (abs(p[3]) > abs(q[3])) [p, q] = [q, p]; if (abs(p[3]) >= end) continue;
        const t = abs(q[3]) > end ? (end - abs(p[3])) / (abs(q[3]) - abs(p[3])) : 1; P.moveTo(p[0], p[1]); P.lineTo(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
      }
      if (!j) { const l = e.find((q) => q[2] === 0); if (l && abs(l[3]) < end) labels.push([lonName(wrap(L) || 0), l[0], l[1] + 15, 'center', lon.on[set]]); }
    }
  }
}

// ── The globe ──────────────────────────────────────────────────
const circles = new Map(); // (the points of a line, kept: they are always the same)
function circle(kind, L, end) {
  const key = kind + L + ':' + end; let c = circles.get(key); if (c) return c; c = [];
  if (kind === 'lat') for (let d = 0; d <= 360; d += 4) c.push(outAt(L, d)); else for (let k = 0, n = ceil(end / 1.5); k <= n; k++) c.push(outAt(-end + (2 * end * k) / n, L));
  if (circles.size > 400) circles.clear(); circles.set(key, c); return c;
}
function ballGrid(V, W, H, lat, lon, labels) {
  const R = BALL * V.scale, w = W / 2, h = H / 2, row = V.lat > 50 ? 60 : V.lat < -50 ? -60 : 0, cm = cos(V.lat * RAD), within = (p) => abs(p.x) < w - 24 && p.y > 24 - h && p.y < h - 26;
  /** Draw a line's near side into a path; tells `cut(p, q)` each piece of it. */
  const draw = (path, pts, cut) => {
    let last = null; for (const u of pts) {
      const p = V.ball(u); if (last && (p.z > 0 || last.z > 0)) {
        const at = (a, b) => { const t = a.z / (a.z - b.z), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, r = R / (hypot(x, y) || 1); return { x: x * r, y: y * r, z: 0 }; }, a = last.z > 0 ? last : at(p, last), b = p.z > 0 ? p : at(last, p);
        path.moveTo(a.x, a.y); path.lineTo(b.x, b.y); if (cut) cut(a, b);
      } last = p;
    }
  };
  for (let L = -90 + lat.by; L < 90; L += lat.by) {
    const set = setOf(L), near = lat.on[set]; let side = null; draw(lat.path[set], circle('lat', L, 0), (a, b) => { const e = 6 - w; if (a.x < e !== b.x < e && min(a.z, b.z) > 0.12) side = a.y + ((b.y - a.y) * (e - a.x)) / (b.x - a.x); });
    if (set > 1 || (set === 1 && (10 * R) / 57.3 < 74)) continue; const s = sin(L * RAD) / cm, y = -R * s, x = -sqrt(max(0, 1 - s * s)) * R;
    if (side !== null) labels.push([named(L, 'N', 'S'), 8 - w, side - 5, 'left', near]);
    else if (abs(s) < 0.97) { if (x > 44 - w && abs(y) < h - 14) labels.push([named(L, 'N', 'S'), x - 9, y + 4 - 5 * s, 'right', near]); } // (just outside the globe's left edge)
    else { const p = V.ball(outAt(L, V.lon)); if (p.z > 0 && within(p)) labels.push([named(L, 'N', 'S'), p.x, p.y - 5, 'center', near]); } // (a ring about the pole, all of it in view)
  }
  const mid = V.ball(outAt(row, V.lon)), low = within(mid);
  for (let L = -180 + lon.by; L <= 180; L += lon.by) {
    const set = setOf(L), near = lon.on[set]; let top = null; draw(lon.path[set], circle('lon', L, lon.end[set]), low ? null : (a, b) => { const e = 4 - h; if (a.y < e !== b.y < e && min(a.z, b.z) > 0.1) top = a.x + ((b.x - a.x) * (e - a.y)) / (b.y - a.y); });
    if (set > 1 || (set === 1 && ((10 * R) / 57.3) * cos(row * RAD) < 74)) continue;
    if (top !== null) labels.push([lonName(L), top, 17 - h, 'center', near]);
    else if (low) { const p = V.ball(outAt(row, L)); if (p.z > 0.32 && within(p)) labels.push([lonName(L), p.x + 5, p.y + 13, 'left', near]); }
  }
  // (the equator has its name lying along it, half-way between two meridians, whose names stand beside them)
  const gap = (10 * R) / 57.3 < 74 ? 30 : 10;
  for (const d of [-38, 38, -14, 14, -64, 64]) { const L = (floor((V.lon + d) / gap) + 0.5) * gap, p = V.ball(outAt(0, L)), q = V.ball(outAt(0, L + 1)); if (p.z < 0.2 || !within(p) || abs(p.x) > w - 60) continue; labels.push(['Equator', p.x, p.y, 'center', 1, atan2(q.y - p.y, q.x - p.x)]); break; }
}

/**
 * Draw the grid over the map. `ctx` has its zero in the middle of the picture, which is `W` x `H`; `V`: the eye (ui/mapsheet.js). `clear`: whether a
 * label may stand at a spot (what lies in the picture's corners is not written over).
 */
export function drawGrid(ctx, V, W, H, clear = () => true) {
  const px = DEGREE * V.scale, thin = max(0.03, cos(V.lat * RAD)), make = (p) => Object.assign(p, { path: SETS.map(() => new Path2D()) }), lat = make(plan(px, 1)), lon = make(plan(px, thin)), labels = [];
  (V.curl >= 1 ? ballGrid : flatGrid)(V, W, H, lat, lon, labels);
  ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  SETS.forEach(([, plain, thick], k) => { for (const f of [lat, lon]) { const a = plain * f.on[k]; if (a < 0.01) continue; ctx.strokeStyle = `rgba(10, 18, 26, ${(a * 0.5).toFixed(3)})`; ctx.lineWidth = thick + 1.6; ctx.stroke(f.path[k]); ctx.strokeStyle = `rgba(255, 252, 244, ${a.toFixed(3)})`; ctx.lineWidth = thick; ctx.stroke(f.path[k]); } });
  ctx.font = '600 10px Manrope, system-ui, sans-serif'; ctx.lineWidth = 3; const flat = V.curl >= 1 ? 1 : max(0, 1 - V.curl / 0.3);
  for (const [text, x, y, side, near, turn] of labels) {
    if (near * flat < 0.3 || !clear(x, y)) continue; ctx.globalAlpha = near * flat; ctx.strokeStyle = 'rgba(12, 18, 22, 0.72)'; ctx.fillStyle = 'rgba(247, 244, 236, 0.78)'; ctx.textAlign = side;
    if (turn === undefined) { ctx.strokeText(text, x, y); ctx.fillText(text, x, y); } else { ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.strokeText(text, 0, -5); ctx.fillText(text, 0, -5); ctx.restore(); }
  }
  ctx.restore();
}
