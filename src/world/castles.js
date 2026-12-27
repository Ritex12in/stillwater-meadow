// Castles, windmills and the desert palace laid as the ruins are (docs/castles.md; the owner, 2026-12-06: "existing
// castle and windmill are also need rework as we did on ruins", then, of a first castle of bare stone with no roofs:
// "why castle like ruin, look picture on internet"). From the pictures of castles still standing and lived in: roofs
// make the outline (pointed roofs on round towers, a hipped roof inside the keep's battlements, a gabled hall in the
// yard with its chimney), the walls are often rendered and limewashed with only the dressed stone at the corners, doors
// and windows showing, there are doors in the doorways, glass in the windows and a flag over the keep.
//
// Each building has three forms, shown by distance (world/landmarks.js nearOrFar, `lods`):
// - near (High and Ultra, within NEAR_AT): laid stone by stone (world/ruins.js buildingSteps, the castle plan in
//   world/ruinplan.js); a rendered castle draws only its dressed stones, the render over the rest as slabs;
// - mid (beyond NEAR_AT, and always on Low): each wall a slab with the stone's or the render's texture, its openings
//   cut and its battlements on top;
// - far (beyond FAR_AT): plain shapes in their colours.
// The roofs, doors, glass and flags are coded parts, shown near and mid.
import * as THREE from 'three';
import { TAU, mulberry32 } from '../core/math.js';
import { std, weatherize } from '../core/materials.js';
import { planFor } from './ruinplan.js';
import { geometry } from './masonry.js';
import { buildingSteps, Mason, ruinFor } from './ruins.js';
import { buildingMats, palmInto, cottageInto, Kit } from './buildings.js';

/** Within this many metres a castle or a mill is drawn stone by stone (High; farther on Ultra). */
export const NEAR_AT = { high: 60, ultra: 90 };

// ───────────── materials and the textures painted in code ─────────────
let MAT = null;
const canvas = (S) => { const cv = Object.assign(document.createElement('canvas'), { width: S, height: S }); return [cv, cv.getContext('2d')]; };
const texOf = (cv) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
/** Cut stone in courses: four rows of blocks of their own lengths and shades, the joints sunk (dark) with a light lip;
 * one picture is three metres wide and four courses high (the slab's uv is set so the rows are the castle's courses). */
function ashlarTex() {
  const S = 512, [cv, g] = canvas(S), R = mulberry32(9071), row = S / 4;
  g.fillStyle = '#bdbab3'; g.fillRect(0, 0, S, S);
  for (let r = 0; r < 4; r++) {
    let x = R() * 200;
    const x0 = x;
    while (x < x0 + S) {
      const w = Math.min(x0 + S - x, 90 + R() * 200), v = 196 + R() * 46, y = r * row;
      for (const ox of [0, -S]) {
        const bx = x + ox;
        g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(bx + 3, y + 3, w - 5, row - 5);
        for (let i = 0; i < 18; i++) { const q = v - 20 + R() * 40; g.fillStyle = `rgba(${q},${q},${q - 4},0.35)`; g.beginPath(); g.ellipse(bx + 6 + R() * (w - 12), y + 6 + R() * (row - 12), 3 + R() * 14, 2 + R() * 7, R() * 3, 0, TAU); g.fill(); }
        g.fillStyle = 'rgba(255,255,250,0.25)'; g.fillRect(bx + 3, y + 3, w - 5, 2);
        g.fillStyle = 'rgba(40,38,34,0.25)'; g.fillRect(bx + 3, y + row - 5, w - 5, 3);
      }
      x += w;
    }
  }
  for (let i = 0; i < 6000; i++) { const v = 140 + R() * 110; g.fillStyle = `rgba(${v},${v},${v},0.25)`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  return texOf(cv);
}
/** Lime render: pale, softly blotched, speckled, a few faint streaks where rain ran; four metres a picture. */
function renderTex() {
  const S = 512, [cv, g] = canvas(S), R = mulberry32(9073);
  g.fillStyle = '#ebe9e4'; g.fillRect(0, 0, S, S);
  const wrap = (x, y, f) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) f(x + ox, y + oy); };
  for (let i = 0; i < 70; i++) { const x = R() * S, y = R() * S, r = 20 + R() * 70, v = 205 + R() * 50; wrap(x, y, (a, b) => { const gr = g.createRadialGradient(a, b, 0, a, b, r); gr.addColorStop(0, `rgba(${v},${v},${v - 4},0.35)`); gr.addColorStop(1, `rgba(${v},${v},${v - 4},0)`); g.fillStyle = gr; g.fillRect(a - r, b - r, 2 * r, 2 * r); }); }
  for (let i = 0; i < 9000; i++) { const v = 170 + R() * 85; g.fillStyle = `rgba(${v},${v},${v - 3},0.3)`; g.fillRect(R() * S, R() * S, 1 + R() * 1.5, 1 + R() * 1.5); }
  for (let i = 0; i < 14; i++) { const x = R() * S, y = R() * S, l = 60 + R() * 160; wrap(x, y, (a, b) => { const gr = g.createLinearGradient(a, b, a, b + l); gr.addColorStop(0, 'rgba(120,116,106,0.16)'); gr.addColorStop(1, 'rgba(120,116,106,0)'); g.fillStyle = gr; g.fillRect(a, b, 2 + R() * 4, l); }); }
  return texOf(cv);
}
function mats() {
  if (MAT) return MAT;
  const vc = (o = {}) => weatherize(std('#ffffff', Object.assign({ vertexColors: true }, o)), 'std');
  MAT = {
    stone: vc({ map: ashlarTex(), roughness: 0.95 }),
    render: vc({ map: renderTex(), roughness: 0.97 }),
    roof: vc({ flatShading: true, roughness: 0.85 }),
    plain: vc({ roughness: 0.9 }), // (wood, iron, the dark of a slit: coloured at their corners)
    banner: vc({ side: THREE.DoubleSide, roughness: 0.9 }),
    far: vc({ roughness: 0.97 }), // (lit as the near forms are, so nothing changes shade when it turns far)
  };
  return MAT;
}

// ───────────── geometry helpers ─────────────
/** Collects triangles by material (each with position, normal, uv and colour) and makes one mesh of each. */
class Bag {
  constructor() { this.parts = new Map(); }
  get(mat) { if (!this.parts.has(mat)) this.parts.set(mat, { p: [], n: [], u: [], c: [] }); return this.parts.get(mat); }
  /** A ready geometry, painted `col` where it has no colour of its own. */
  geo(mat, geo, col = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal || (g.computeVertexNormals(), g.attributes.normal), U = g.attributes.uv, C = g.attributes.color, B = this.get(mat);
    for (let i = 0; i < P.count; i++) { B.p.push(P.getX(i), P.getY(i), P.getZ(i)); B.n.push(N.getX(i), N.getY(i), N.getZ(i)); B.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); if (C) B.c.push(C.getX(i), C.getY(i), C.getZ(i)); else B.c.push(col[0], col[1], col[2]); }
    return this;
  }
  /** A flat four-cornered face (corners a, b, c, d in order), turned to face away from `mid`; uv per corner. */
  quad(mat, a, b, c, d, mid, col, uv = null) {
    const B = this.get(mat), e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    const out = (a[0] - mid[0]) * n[0] + (a[1] - mid[1]) * n[1] + (a[2] - mid[2]) * n[2] >= 0, P = [a, b, c, d], idx = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    if (!out) n = n.map((v) => -v);
    for (const k of idx) { const q = P[k]; B.p.push(q[0], q[1], q[2]); B.n.push(n[0], n[1], n[2]); const cc = typeof col === 'function' ? col(q, n) : col; B.c.push(cc[0], cc[1], cc[2]); B.u.push(uv ? uv[k][0] : 0, uv ? uv[k][1] : 0); }
  }
  /** A box from its eight corners (bit 1: +u, bit 2: +y, bit 4: +n), all faces. */
  box8(mat, cs, col, uvOf = null) {
    const mid = [0, 1, 2].map((k) => cs.reduce((m, c) => m + c[k], 0) / 8);
    for (const f of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) this.quad(mat, cs[f[0]], cs[f[1]], cs[f[2]], cs[f[3]], mid, col, uvOf ? f.map((i) => uvOf(cs[i], i)) : null);
  }
  build() {
    const g = new THREE.Group();
    for (const [mat, B] of this.parts) {
      if (!B.p.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); m.castShadow = mat !== MAT.banner; m.receiveShadow = true; g.add(m);
    }
    return g;
  }
}
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const SNOW = [0.93, 0.95, 0.98];
/** A box along a run, from u0 to u1, n0 to n1 through it, y0 to y1 up (its eight corners: Bag.box8). */
const runBox = (g, u0, u1, n0, n1, y0, y1) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const [x, z] = g.pos(i & 1 ? u1 : u0, i & 4 ? n1 : n0); return [x, i & 2 ? y1 : y0, z]; });
/** A plain box's eight corners: w x h x d, its foot's middle at (x, y, z), turned `ry`. */
const boxAt = (w, h, d, x, y, z, ry = 0) => { const c = Math.cos(ry), s = Math.sin(ry); return [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const lx = (i & 1 ? 0.5 : -0.5) * w, lz = (i & 4 ? 0.5 : -0.5) * d; return [x + lx * c + lz * s, y + (i & 2 ? h : 0), z - lx * s + lz * c]; }); };
/** How high a run stands at u (in courses: a gable's slope, a chimney stack, or its courses). */
const topAt = (r, u) => (r.top ? r.top(u) : r.courses);
/** The head of an opening at a point across it (metres above its sill's course): a lintel's underside, or an arch's curve. */
function headAt(o, u, ch) {
  const y1 = o.c1 * ch; if (o.head === 'flat') return y1;
  const r = (o.u1 - o.u0) / 2, dx = Math.abs(u - (o.u0 + o.u1) / 2);
  if (o.head !== 'pointed') return y1 + Math.sqrt(Math.max(0, r * r - dx * dx));
  const R2 = r * 1.5, d = R2 - r; return y1 + Math.sqrt(Math.max(0, R2 * R2 - (dx + d) ** 2));
}

// ───────────── the slab form: each wall a slab, its openings cut, its battlements on top ─────────────
/**
 * The walls of a plan as slabs (the mid form; the render of a rendered castle near; the far form, plain). `colour` the
 * wall's, `inset` how far its faces stand behind the stones' (a render set back from its dressings), `merlons` whether
 * to draw the battlements' last course (near, the stones are), `far` the plain far form (coarse, its battlements in larger
 * steps, no openings but the gate: its windows lie flat on the wall; no texture), `snow` white on what faces the sky. A generator: it stops after each wall.
 */
function* slabForm(bag, mat, plan, { ground, colour, inset = 0, merlons = true, far = false, snow = false, texU = 3, texV = null, R = Math.random, parapet = true }) {
  const ch = plan.style.courseH, tv = texV || 4 * ch;
  for (const r of plan.runs) {
    const g = geometry(r), t = r.t, P = parapet ? r.parapet : null, L = r.len, shade = 0.94 + 0.1 * R(), base = mul(colour, shade);
    const col = (q, n) => { if (far) return n[1] > 0.5 ? (snow ? SNOW : mul(base, 1.05)) : mul(base, 0.82); let c = base; const gy = ground(q[0], q[2]), up = q[1] - gy; if (up < 1.4) c = mul(c, 0.8 + 0.2 * Math.max(0, up) / 1.4); if (snow && n[1] > 0.5) c = SNOW; return c; };
    const ext = (para) => {
      let a = 0, b = L;
      if (r.kind === 'line') {
        if (r.ends[0] === 'bond') a = r.parity === 0 ? -t / 2 : para ? -t / 2 + P.t : t / 2;
        if (r.ends[1] === 'bond') b = r.parity === 0 ? L + t / 2 : para ? L + t / 2 - P.t : L - t / 2;
        if (r.ends[0] === 'butt') a = r.buttIn || 0; if (r.ends[1] === 'butt') b = L - (r.buttIn || 0);
      }
      return [a, b];
    };
    const cols = (a, b, extra) => {
      const pts = new Set([a, b]);
      const step = r.kind === 'arc' ? (far ? 1.6 : 0.6) : r.top ? 0.5 : Infinity;
      if (step < Infinity) { const n = Math.max(1, Math.ceil((b - a) / step)); for (let i = 1; i < n; i++) pts.add(a + ((b - a) * i) / n); }
      for (const u of extra) if (u > a + 0.01 && u < b - 0.01) pts.add(u);
      const s = [...pts].sort((p, q) => p - q), out = [];
      for (let i = 0; i < s.length - 1; i++) if (s[i + 1] - s[i] > 0.01) out.push([s[i], s[i + 1]]);
      return out;
    };
    const opens = far ? r.openings.filter((o) => o.gate) : r.openings, cuts = [];
    for (const o of opens) { cuts.push(o.u0, o.u1); if (o.head !== 'flat') for (let k = 1; k < 8; k++) cuts.push(o.u0 + ((o.u1 - o.u0) * k) / 8); }
    const uvSide = (q, u, n) => [(u * g.wide(n)) / texU, q[1] / tv];
    // a piece of wall: u from ua to ub, n0 to n1 through, y0 up to yA (at ua) and yB (at ub); sides split at a band low down (so it darkens toward the ground)
    const piece = (ua, ub, n0, n1, y0, yA, yB, ends) => {
      if (y0 <= 0.001) { const lo = Math.min(...[[ua, n0], [ua, n1], [ub, n0], [ub, n1]].map(([u, n]) => ground(...g.pos(u, n)))); y0 = Math.min(0, lo) - 0.3; }
      const A0 = g.pos(ua, n0), A1 = g.pos(ua, n1), B0 = g.pos(ub, n0), B1 = g.pos(ub, n1), mid = [(A0[0] + B1[0]) / 2, (y0 + yA + yB) / 3, (A0[1] + B1[1]) / 2];
      const lvl = far ? [] : [Math.max(y0, ground(...g.pos((ua + ub) / 2, n1))) + 1.4].filter((y) => y > y0 + 0.05 && y < Math.min(yA, yB) - 0.05);
      for (const [n, P0, P1] of [[n1, A1, B1], [n0, A0, B0]]) {
        const ys = [y0, ...lvl];
        for (let i = 0; i < ys.length; i++) {
          const lo = ys[i], hiA = i + 1 < ys.length ? ys[i + 1] : yA, hiB = i + 1 < ys.length ? ys[i + 1] : yB;
          const q = [[P0[0], lo, P0[1]], [P1[0], lo, P1[1]], [P1[0], hiB, P1[1]], [P0[0], hiA, P0[1]]];
          bag.quad(mat, ...q, mid, col, [uvSide(q[0], ua, n), uvSide(q[1], ub, n), uvSide(q[2], ub, n), uvSide(q[3], ua, n)]);
        }
      }
      const tq = [[A0[0], yA, A0[1]], [B0[0], yB, B0[1]], [B1[0], yB, B1[1]], [A1[0], yA, A1[1]]];
      bag.quad(mat, ...tq, [mid[0], -1e4, mid[2]], col, [[ua / texU, n0 / texU], [ub / texU, n0 / texU], [ub / texU, n1 / texU], [ua / texU, n1 / texU]]);
      if (y0 > 0.01) bag.quad(mat, [A0[0], y0, A0[1]], [B0[0], y0, B0[1]], [B1[0], y0, B1[1]], [A1[0], y0, A1[1]], [mid[0], 1e4, mid[2]], col, null);
      if (ends[0]) bag.quad(mat, [A0[0], y0, A0[1]], [A1[0], y0, A1[1]], [A1[0], yA, A1[1]], [A0[0], yA, A0[1]], [B0[0] / 2 + B1[0] / 2, mid[1], B0[1] / 2 + B1[1] / 2], col, [[n0 / texU, y0 / tv], [n1 / texU, y0 / tv], [n1 / texU, yA / tv], [n0 / texU, yA / tv]]);
      if (ends[1]) bag.quad(mat, [B0[0], y0, B0[1]], [B1[0], y0, B1[1]], [B1[0], yB, B1[1]], [B0[0], yB, B0[1]], [A0[0] / 2 + A1[0] / 2, mid[1], A0[1] / 2 + A1[1] / 2], col, [[n0 / texU, y0 / tv], [n1 / texU, y0 / tv], [n1 / texU, yB / tv], [n0 / texU, yB / tv]]);
    };
    // the body
    const [a, b] = ext(false), wrap = r.ends[0] === 'wrap';
    const columns = cols(a, b, cuts).map(([ua, ub]) => {
      const um = (ua + ub) / 2, gab = !!r.top && !r.stack;
      let yA = topAt(r, ua) * ch, yB = topAt(r, ub) * ch;
      if (!gab) { yA = yB = topAt(r, um) * ch; } else if (!merlons || far) { /* (the mid and far forms: the gable's slope itself) */ } else { yA = yB = Math.floor(topAt(r, um)) * ch; } // (near, under the coping)
      if (r.stack && Math.abs(um - r.stack.u) < r.stack.w / 2) yA = yB = topAt(r, um) * ch;
      let solids = [[0, Math.min(yA, yB)]];
      for (const o of opens) if (o.u0 <= ua + 1e-6 && o.u1 >= ub - 1e-6) { const h0 = o.c0 * ch, h1 = Math.min(headAt(o, ua, ch), headAt(o, ub, ch)); solids = solids.flatMap(([p, q]) => [[p, Math.min(q, h0)], [Math.max(p, h1), q]].filter(([m, n]) => n - m > 0.02)); }
      return { ua, ub, yA, yB, solids };
    });
    const covers = (c, y0, y1) => c && c.solids.some(([p, q]) => p <= y0 + 0.02 && q >= y1 - 0.02);
    columns.forEach((c, i) => {
      const prev = columns[i - 1] || (wrap ? columns[columns.length - 1] : null), next = columns[i + 1] || (wrap ? columns[0] : null);
      for (const [p, q] of c.solids) {
        const top = q >= Math.min(c.yA, c.yB) - 1e-6, yA = top ? c.yA : q, yB = top ? c.yB : q;
        piece(c.ua, c.ub, -t / 2 + inset, t / 2 - inset, p, yA, yB, [!covers(prev, p, Math.max(yA, yB)), !covers(next, p, Math.max(yA, yB))]);
      }
    });
    // the parapet: a thinner wall on the outer face over the body, the battlements' merlons on its last course
    if (P) {
      const [pa, pb] = ext(true), yB0 = r.courses * ch, yP = yB0 + (P.courses - 1) * ch, n0 = t / 2 - P.t, n1 = t / 2 - inset;
      const big = far ? 1.7 : 1, own = P.merlon * big, gap = P.crenel * big, k = Math.max(1, Math.round((pb - pa + own) / (gap + own))), unit = (pb - pa + own) / k, cw = (unit * gap) / (gap + own), ms = [];
      for (let i = 0; i < k - 1; i++) { const m0 = pa + i * unit + cw, m1 = Math.min(pb, m0 + unit - cw); if (m1 - m0 > 0.1) ms.push([m0, m1]); }
      const pcols = cols(pa, pb, ms.flat());
      pcols.forEach(([ua, ub], i) => {
        const um = (ua + ub) / 2, merl = merlons && ms.some(([m0, m1]) => um > m0 && um < m1), top = merl ? yP + ch : yP;
        if (top > yB0 + 0.01) piece(ua, ub, n0, n1, yB0, top, top, [true, true]);
      });
    }
    if (far) for (const o of r.openings) {
      if (o.gate || o.kind === 'door') continue; const lit = o.kind === 'window', w = lit ? 0.12 : 0.1, y0 = o.c0 * ch, y1 = o.c1 * ch + (o.head === 'flat' ? 0 : (o.u1 - o.u0) * 0.35), A = g.pos(o.u0 - w, t / 2 + 0.05), B = g.pos(o.u1 + w, t / 2 + 0.05), M = g.pos((o.u0 + o.u1) / 2, 0);
      bag.quad(lit ? buildingMats().glass : mat, [A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], [M[0], (y0 + y1) / 2, M[1]], lit ? [1, 1, 1] : IRON);
    }
    yield;
  }
}

/** Circles in the way along each wall (local [x, z, r]), leaving its doors as ways through. */
function blocksOfPlan(plan) {
  const out = [];
  for (const r of plan.runs) {
    const g = geometry(r), rad = Math.max(0.35, r.t / 2 + 0.05), step = rad * 1.4;
    let spans = [[0, r.len]];
    for (const o of r.openings) if (o.kind === 'door') spans = spans.flatMap(([a, b]) => (o.u1 <= a || o.u0 >= b ? [[a, b]] : [[a, o.u0 - 0.05], [o.u1 + 0.05, b]].filter(([p, q]) => q - p > 0.1)));
    for (const [a, b] of spans) {
      if (b - a < 2 * rad) { const [x, z] = g.pos((a + b) / 2, 0); out.push([+x.toFixed(2), +z.toFixed(2), +Math.max(0.25, (b - a) / 2).toFixed(2)]); continue; }
      const k = Math.ceil((b - a - 2 * rad) / step);
      for (let i = 0; i <= k; i++) { const [x, z] = g.pos(a + rad + ((b - a - 2 * rad) * i) / Math.max(1, k), 0); out.push([+x.toFixed(2), +z.toFixed(2), +rad.toFixed(2)]); }
    }
  }
  return out;
}

// ───────────── the coded parts: roofs, doors, glass, a flag ─────────────
/** A pointed roof on a round tower (or, with 4 sides turned, a pyramid on a square one): rows of slates, each stepping out
 * a little over the one above, a bellcast at the eaves, a ball and spike at the top. Coloured at its corners. */
function coneRoof(rEave, h, seg, colour, snow, rows = 12, square = false) {
  const pts = [new THREE.Vector2(rEave + 0.12, -0.06)], dy = (h - 0.4) / rows, rr = (y) => rEave * (1 - y / h) * (square ? 1 : 1);
  pts.push(new THREE.Vector2(rEave + 0.1, 0.06));
  for (let i = 0; i < rows; i++) { const ya = 0.06 + i * dy, yb = ya + dy; pts.push(new THREE.Vector2(rr(ya) + 0.06, ya + 0.01), new THREE.Vector2(rr(yb) + 0.005, yb)); }
  pts.push(new THREE.Vector2(0, h));
  const g = new THREE.LatheGeometry(pts, seg).toNonIndexed();
  if (square) g.rotateY(Math.PI / 4).scale(Math.SQRT2, 1, Math.SQRT2);
  const P = g.attributes.position, c = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const y = P.getY(i), row = Math.floor(y / dy) % 2 ? 0.93 : 1.04, s = snow && y > h * 0.18 ? SNOW : mul(colour, row * (0.92 + 0.12 * (y / h))); c.set(s, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  return g;
}
/** A hipped roof w x d, h high (the ridge along the longer side), its eaves at y = 0. */
function hipRoof(w, d, h, colour, snow) {
  const long = w >= d, e = Math.abs(w - d) / 2, R1 = long ? [-e, h, 0] : [0, h, -e], R2 = long ? [e, h, 0] : [0, h, e];
  const c = [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2]], tris = [], col = snow ? SNOW : colour;
  if (long) tris.push([c[0], c[1], R2], [c[0], R2, R1], [c[1], c[2], R2], [c[2], c[3], R1], [c[2], R1, R2], [c[3], c[0], R1]);
  else tris.push([c[0], c[1], R1], [c[1], c[2], R2], [c[1], R2, R1], [c[2], c[3], R2], [c[3], c[0], R1], [c[3], R1, R2]);
  const P = [], N = [], C = [];
  for (const [a, b, q] of tris) {
    const e1 = b.map((v, i) => v - a[i]), e2 = q.map((v, i) => v - a[i]); let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n); n = n.map((v) => v / l);
    const flip = n[1] < 0, list = flip ? [a, q, b] : [a, b, q]; if (flip) n = n.map((v) => -v);
    for (const p of list) { P.push(...p); N.push(...n); C.push(...mul(col, 0.95 + 0.1 * (p[1] / h))); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}
/** A slab between two points (x, y) of its top across a roof, from z0 to z1, th thick: one side of a gabled roof. */
function roofSide(bag, mat, p0, p1, z0, z1, th, colour, snow) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy), nx = -dy / l * Math.sign(dx || 1), ny = Math.abs(dx / l), o = [-nx * th, -ny * th];
  const cs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const p = i & 1 ? p1 : p0, down = !(i & 2); return [p[0] + (down ? o[0] : 0), p[1] + (down ? o[1] : 0), i & 4 ? z1 : z0]; });
  bag.box8(mat, cs, (q, n) => (snow && n[1] > 0.3 ? SNOW : mul(colour, n[1] > 0.3 ? 1 : 0.7)));
}
const ROOFS = [[0.36, 0.42, 0.5], [0.33, 0.37, 0.44], [0.6, 0.3, 0.22], [0.36, 0.54, 0.5]]; // (blue-grey slate, dark slate, red tiles, copper gone green)
const BANNERS = [[[0.72, 0.14, 0.12], [0.95, 0.82, 0.3]], [[0.15, 0.26, 0.6], [0.95, 0.92, 0.85]], [[0.18, 0.45, 0.25], [0.95, 0.82, 0.3]], [[0.95, 0.92, 0.85], [0.72, 0.14, 0.12]]];
const WOOD = [0.36, 0.25, 0.17], IRON = [0.16, 0.15, 0.15], DARK = [0.07, 0.065, 0.06];

/** Glass, doors and the dark of slits in a plan's openings; the gate's leaves standing open. */
function openingsInto(bag, plan, low) {
  const m = mats(), gl = buildingMats().glass, ch = plan.style.courseH;
  for (const r of plan.runs) {
    const g = geometry(r), t = r.t;
    for (const o of r.openings) {
      const mid = (o.u0 + o.u1) / 2, rad = (o.u1 - o.u0) / 2, y0 = o.c0 * ch, y1 = o.c1 * ch, arched = o.head !== 'flat';
      if (o.gate) continue;
      const [nx, nz] = (() => { const [ax, az] = g.pos(mid, 0), [bx, bz] = g.pos(mid, 1); return [bx - ax, bz - az]; })();
      const disc = (mat, n, col) => { if (!arched) return; const [x, z] = g.pos(mid, n), d = new THREE.CircleGeometry(rad * (o.head === 'pointed' ? 1.05 : 1), low ? 6 : 10, 0, Math.PI).rotateY(Math.atan2(nx, nz)).translate(x, y1, z); bag.geo(mat, d, col); };
      if (o.kind === 'window') { bag.box8(gl, runBox(g, o.u0, o.u1, t / 2 - 0.34, t / 2 - 0.28, y0, y1), [1, 1, 1]); disc(gl, t / 2 - 0.31, [1, 1, 1]); if (!low) bag.box8(m.plain, runBox(g, mid - 0.03, mid + 0.03, t / 2 - 0.3, t / 2 - 0.25, y0, y1), WOOD); }
      else if (o.kind === 'door') { bag.box8(m.plain, runBox(g, o.u0, o.u1, t / 2 - 0.4, t / 2 - 0.26, Math.max(0, y0) - 0.3, y1), WOOD); disc(m.plain, t / 2 - 0.33, WOOD); if (!low) for (const f of [0.25, 0.7]) bag.box8(m.plain, runBox(g, o.u0 + 0.05, o.u1 - 0.05, t / 2 - 0.27, t / 2 - 0.24, y0 + (y1 - y0) * f, y0 + (y1 - y0) * f + 0.08), IRON); }
      else bag.box8(m.plain, runBox(g, o.u0, o.u1, -0.12, 0.12, y0, y1), DARK); // (a slit: dark within)
    }
  }
}

/**
 * The castle's roofs and furnishings (shown near and mid): pointed roofs on the corner towers (or none, battlements),
 * the keep's roof inside its parapet and its flag, the hall's gabled roof, the gate's leaves standing open, glass and
 * doors. `far`: the roofs only, plain. A generator, as slabForm.
 */
function* castlePartsInto(bag, plan, { low, far, roof, banner, snow, R }) {
  const C = plan.castle, m = mats(), rm = far ? m.far : m.roof, seg = far ? (snow ? 8 : 6) : low ? 10 : 18, rows = far ? (snow ? 5 : 0) : low ? 6 : 12; // (under snow the far roofs too are white but for their eaves)
  if (C.coned) for (const tw of C.towers) {
    const h = tw.outer * (2.1 + 0.6 * R()), geo = coneRoof(tw.outer + 0.35, h, tw.round ? seg : 4, roof, snow, Math.max(1, rows), !tw.round).translate(tw.cx, tw.top, tw.cz);
    bag.geo(rm, geo);
    if (!far) { bag.geo(buildingMats().gold, new THREE.SphereGeometry(0.16, 8, 6).translate(tw.cx, tw.top + h + 0.1, tw.cz)); bag.geo(m.plain, new THREE.ConeGeometry(0.05, 1.0, 5).translate(tw.cx, tw.top + h + 0.7, tw.cz), IRON); }
    yield;
  }
  const K = C.keep, kt = K.t, iw = K.x1 - K.x0 - kt, id = K.z1 - K.z0 - kt, kx = (K.x0 + K.x1) / 2, kz = (K.z0 + K.z1) / 2;
  let flagY = K.top + 0.05;
  if (K.roof === 'hip') { const h = Math.min(iw, id) * 0.5; bag.geo(rm, hipRoof(iw + 0.1, id + 0.1, h, roof, snow).translate(kx, K.top - 0.05, kz)); flagY = K.top + h - 0.1; }
  if (C.hall) {
    const H = C.hall, xm = (H.x0 + H.x1) / 2, half = (H.x1 - H.x0) / 2 + H.t / 2, rise = half * Math.tan(H.slope), eave = H.eave;
    for (const s of [-1, 1]) roofSide(bag, rm, [xm + s * (half + 0.35), eave - 0.35 * Math.tan(H.slope)], [xm, eave + rise - 0.12], H.z0 + H.t / 2 - 0.02, H.z1 - H.t / 2 + 0.02, 0.16, roof, snow);
  }
  if (far) return;
  // the flag over the keep
  const pole = 4.5, [bc0, bc1] = banner;
  bag.box8(m.plain, boxAt(0.09, pole, 0.09, kx, flagY, kz), WOOD);
  bag.geo(buildingMats().gold, new THREE.SphereGeometry(0.11, 6, 4).translate(kx, flagY + pole + 0.05, kz));
  const fl = new THREE.PlaneGeometry(1.9, 1.15, low ? 2 : 8, 2).translate(0.98, flagY + pole - 0.65, 0), fp = fl.attributes.position, fc = new Float32Array(fp.count * 3);
  for (let i = 0; i < fp.count; i++) { const x = fp.getX(i) - kx * 0, y = fp.getY(i) - (flagY + pole - 0.65); fp.setZ(i, Math.sin(x * 3.1) * 0.12 * x / 1.9); fc.set(y > 0.12 - x * 0.25 && y < 0.38 - x * 0.25 ? bc1 : bc0, i * 3); }
  fl.setAttribute('color', new THREE.BufferAttribute(fc, 3)); fl.computeVertexNormals(); fl.translate(kx, 0, kz);
  bag.geo(m.banner, fl);
  // the gate's two leaves, standing open into the yard (iron-strapped)
  const G = C.gate, gz = G.z + C.t / 2 + 0.05, lw = G.w / 2 - 0.04, lh = G.top + G.w * 0.3;
  for (const s of [-1, 1]) {
    const hx = s * G.w / 2, a = (s < 0 ? -1 : 1) * 1.25, lg = new THREE.BoxGeometry(lw, lh, 0.14).translate(-s * lw / 2, lh / 2, 0.07).rotateY(a).translate(hx, -0.05, gz);
    bag.geo(m.plain, lg, WOOD);
    if (!low) for (const f of [0.2, 0.55, 0.85]) bag.geo(m.plain, new THREE.BoxGeometry(lw * 0.96, 0.09, 0.03).translate(-s * lw / 2, lh * f, 0.16).rotateY(a).translate(hx, -0.05, gz), IRON);
  }
  yield; openingsInto(bag, plan, low);
}

// ───────────── the castle ─────────────
const GREY = [[0.74, 0.72, 0.67], [0.68, 0.68, 0.66], [0.76, 0.71, 0.62]], DRESS = [[0.78, 0.66, 0.52], [0.72, 0.7, 0.66], [0.66, 0.6, 0.52]];
const RENDER = [[0.98, 0.97, 0.93], [0.98, 0.93, 0.81], [0.97, 0.87, 0.81], [0.96, 0.86, 0.67]]; // (limewash white, cream, a pink harl, ochre)
const ICE = [0.84, 0.92, 1.04], ICE_RENDER = [[0.93, 0.97, 1.03], [0.82, 0.9, 1.02], [0.98, 0.99, 1.01]]; // (in the snow: cold pale stone; or limed a cold white, a pale blue)
/**
 * A castle made for its site, over frames (a generator: world/landmarks.js runs it a few ms a frame). `ground(lx, lz)`:
 * the ground under a point of it, from its foot. `turn`: how the site turns it. `spots`: where its windmills, its ruined
 * arch or its cottages stand (landmarks.js heartSpots). Returns { group, blocks, spin (the mills' sails), radius,
 * height, lods, plan }: `lods` says which part shows at which distance (landmarks.js nearOrFar).
 */
export function* castleSteps(variant, { ground, turn = 0, low = false, ice = false, spots = [] }) {
  const plan = planFor(variant, false, 'castle', 20), C = plan.castle, R = mulberry32((plan.seed ^ 0xca57) >>> 0); yield;
  const render = R() < (ice ? 0.3 : 0.5), limes = ice ? ICE_RENDER : RENDER, wallCol = render ? limes[Math.floor(R() * limes.length)] : null;
  const stoneCol = ice ? ICE : render ? DRESS[Math.floor(R() * DRESS.length)] : GREY[Math.floor(R() * GREY.length)];
  const roof = ice ? [0.3, 0.5, 0.52] : ROOFS[Math.floor(R() * ROOFS.length)], banner = BANNERS[Math.floor(R() * BANNERS.length)], wear = 0.2 + 0.3 * R();
  // (the plan's gate is on its -z wall; the site's front, where the way comes in, is +z: the body turned half round)
  const site = ground; ground = (lx, lz) => site(-lx, -lz);
  const m = mats(), group = new THREE.Group(), body = new THREE.Group(), lods = [], blocks = blocksOfPlan(plan).map(([x, z, r]) => [-x, -z, r]), spin = [];
  body.rotation.y = Math.PI; group.add(body);
  // near: stone by stone (High)
  if (!low) {
    const b = yield* buildingSteps(variant, false, { type: 'castle', reach: 20, age: 0, whole: true, weather: wear, ground, turn: turn + Math.PI, render, palette: stoneCol, snow: ice, far: false });
    if (b.outline) b.outline.geometry.dispose();
    const near = b.group;
    yield;
    if (render) { const bag = new Bag(); yield* slabForm(bag, m.render, plan, { ground, colour: wallCol, inset: 0.045, merlons: false, snow: ice, texU: 4, texV: 4, R: mulberry32(plan.seed) }); near.add(bag.build()); }
    body.add(near); lods.push({ obj: near, form: 'near', x: 0, z: 0 });
  }
  yield;
  // mid: slabs (Low: always, but far)
  const midBag = new Bag();
  yield* slabForm(midBag, render ? m.render : m.stone, plan, render ? { ground, colour: wallCol, snow: ice, texU: 4, texV: 4, R: mulberry32(plan.seed) } : { ground, colour: mul(stoneCol, 0.92), snow: ice, R: mulberry32(plan.seed) });
  const mid = midBag.build(); body.add(mid); lods.push({ obj: mid, form: 'mid', x: 0, z: 0, hasNear: !low });
  if (!low) lods[0].hasNear = true;
  yield;
  // the parts, near and mid
  const pb = new Bag(); yield* castlePartsInto(pb, plan, { low, far: false, roof, banner, snow: ice, R: mulberry32(plan.seed ^ 7) });
  const parts = pb.build(); body.add(parts); lods.push({ obj: parts, form: 'notfar', x: 0, z: 0 });
  yield;
  // far: plain
  const fb = new Bag(); yield* slabForm(fb, m.far, plan, { ground, colour: render ? mul(wallCol, 0.88) : mul(stoneCol, 0.9), far: true, snow: ice, R: mulberry32(plan.seed) }); yield; yield* castlePartsInto(fb, plan, { low: true, far: true, roof, banner, snow: ice, R: mulberry32(plan.seed ^ 7) });
  const far = fb.build(); far.visible = false; body.add(far); lods.push({ obj: far, form: 'far', x: 0, z: 0 });
  yield;
  // what stands round it: windmills and a ruined arch round a meadow castle, cottages below a snow fortress
  if (ice) {
    const k = new Kit(), RR = mulberry32(10500 + variant * 71);
    spots.slice(0, low ? 2 : 3).forEach((p) => { cottageInto(k, RR, p.x, p.y, p.z, p.turn, low); blocks.push([p.x, p.z, 2.6]); });
    if (k.parts.size) { const cg = k.build(); group.add(cg); lods.push({ obj: cg, form: 'notfar', x: 0, z: 0 }); }
  } else {
    const mills = spots.filter((p) => p.mill).slice(0, low ? 1 : 2);
    for (const p of mills) {
      const cs = Math.cos(p.turn), sn = Math.sin(p.turn), mg = (lx, lz) => site(p.x + lx * cs + lz * sn, p.z - lx * sn + lz * cs) - (p.y - 0.15);
      const w = yield* millSteps(Math.floor(R() * 1e6), { ground: mg, low, turn: turn + p.turn });
      w.group.position.set(p.x, p.y - 0.15, p.z); w.group.rotation.y = p.turn; group.add(w.group); spin.push(w.sails);
      for (const e of w.lods) lods.push({ ...e, x: p.x, z: p.z });
      blocks.push([p.x, p.z, w.radius]);
    }
    const a = spots.find((p) => p.arch);
    if (a) {
      const cs = Math.cos(a.turn), sn = Math.sin(a.turn), ag = (lx, lz) => site(a.x + lx * cs + lz * sn, a.z - lx * sn + lz * cs) - (a.y - 0.05), ru = ruinFor(variant * 7 + 3, false, { kind: 'arcade', ground: ag });
      ru.group.position.set(a.x, a.y - 0.05, a.z); ru.group.rotation.y = a.turn; group.add(ru.group); lods.push({ obj: ru.group, form: 'notfar', x: a.x, z: a.z });
      for (const [bx, bz, br] of ru.blocks) blocks.push([a.x + bx * cs + bz * sn, a.z - bx * sn + bz * cs, br]);
    }
  }
  group.userData.lods = lods;
  const top = Math.max(C.keep.top + C.keep.parapet + 6, ...C.towers.map((t) => t.top + (C.coned ? t.outer * 2.7 : 0)));
  return { group, blocks, spin, radius: C.half + 4, height: top, lods, plan, low, render, wear };
}

// ───────────── the windmill: a stone tower mill ─────────────
/**
 * A tower mill (from the pictures of mills still standing): a round stone tower narrowing as it rises, laid stone by
 * stone near (or limewashed white, its dressed door and window surrounds showing), a door and small windows, a wooden
 * cap turned into the wind with a tail pole down to the ground behind, and four sails of a lattice frame with cloth on
 * it, turning (`sails`, about its local z). Front (the sails) toward +z. Low: no stones (a tapered tower with the
 * stone's texture), plain sails. Far: plain shapes.
 */
export function* millSteps(variant, { ground = () => 0, low = false, turn = 0 } = {}) {
  const R = mulberry32(8700 + variant * 31), m = mats(), bm = buildingMats(), group = new THREE.Group(), lods = [];
  const white = R() < 0.35, H = 9.5 + R() * 2.5, r0 = 2.7 + R() * 0.4, r1 = r0 * (0.68 + R() * 0.08), thick = 0.6, ch = 0.36 + R() * 0.1, stoneCol = GREY[Math.floor(R() * 3)], wash = [0.95, 0.94, 0.9];
  const rAt = (y) => r0 + (r1 - r0) * (y / H), doorA = Math.PI / 2, doorW = 1.1, doorH = 2.1;
  const wins = [[3.4, doorA + 2.3], [6.1, doorA - 2.1], [8.4, doorA + 0.5]].filter(([y]) => y < H - 1);
  const isOpen = (a, y, rr) => { const d = (p) => Math.abs(Math.atan2(Math.sin(a - p), Math.cos(a - p))) * rr; if (y < doorH && d(doorA) < doorW / 2) return 'door'; for (const [wy, wa] of wins) if (y > wy - 0.05 && y < wy + 0.85 && d(wa) < 0.32) return 'win'; return null; };
  yield;
  // near: the tower laid stone by stone (or its render and its dressed stones)
  if (!low) {
    const M = new Mason((8700 + variant * 31) ^ 0x51ed, false, ground); M.exact = true; M.base = white ? [0.74, 0.7, 0.62] : stoneCol; M.tone2 = M.base;
    M.weather = { age: 0.3 + 0.3 * R(), nx: Math.sin(turn), nz: -Math.cos(turn), sandy: false };
    const nC = Math.ceil(H / ch);
    for (let c = 0; c < nC; c++) {
      const y = c * ch, rr = rAt(y + ch / 2) - thick / 2, n = Math.max(10, Math.round((TAU * rr) / (white ? 0.5 : 0.8 + R() * 0.2))), off = (c % 2) * (0.5 / n) * TAU + R() * 0.05;
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * TAU + (TAU / n) / 2, op = isOpen(a, y + ch / 2, rr), w = (TAU / n) * rr;
        const near = (p, lim) => Math.abs(Math.atan2(Math.sin(a - p), Math.cos(a - p))) * rr < lim;
        const lintel = (y >= doorH && y < doorH + ch && near(doorA, doorW / 2 + 0.4)) || wins.some(([wy, wa]) => y >= wy + 0.85 && y < wy + 0.85 + ch && near(wa, 0.6));
        const jamb = !op && ((y < doorH && near(doorA, doorW / 2 + 0.45)) || wins.some(([wy, wa]) => y > wy - 0.3 && y < wy + 0.9 && near(wa, 0.62)));
        if (op) continue;
        if (white && !lintel && !jamb && c > 0) continue; // (a whitewashed mill: only its dressings are stone; the render is over the rest)
        M.stone(w + 0.02, ch, thick, Math.cos(a) * rr, y, Math.sin(a) * rr, -a - Math.PI / 2, 0.3, 0, 0, { dressed: lintel || jamb, gap: lintel || jamb ? 0.04 : 0.06, rough: lintel || jamb ? 0.03 : 0.09, wear: { lichen: R() < 0.2 ? 0.2 : 0, lc: [0.72, 0.78, 0.46], wet: null }, bevel: 0.02 });
      }
      if (c % 3 === 2) yield;
    }
    const b = yield* M.buildSteps(r0 + 1, 'windmill');
    const near = b.group;
    if (white) { const tw = taper(r0 - 0.03, r1 - 0.03, H, 28, m.render, wash, ground, true, (a, y) => isOpen(a, y, rAt(y))); near.add(tw); }
    group.add(near); lods.push({ obj: near, form: 'near', hasNear: true });
  }
  // mid: a tapered tower with the stone's (or the render's) texture, its openings dark
  const mid = taper(r0, r1, H, low ? 16 : 24, white ? m.render : m.stone, white ? wash : mul(stoneCol, 0.92), ground, white, null, ch);
  group.add(mid); lods.push({ obj: mid, form: 'mid', hasNear: !low });
  yield;
  // the parts: the door, the windows, the cap, the tail pole, the sails
  const bag = new Bag();
  const at = (a, rr) => [Math.cos(a) * rr, Math.sin(a) * rr];
  { const [x, z] = at(doorA, rAt(1) - 0.25); bag.box8(m.plain, boxAt(doorW, doorH + 0.3, 0.12, x, -0.3, z, Math.atan2(Math.cos(doorA), Math.sin(doorA))), WOOD); }
  for (const [wy, wa] of wins) { const [x, z] = at(wa, rAt(wy) - 0.3); bag.box8(bm.glass, boxAt(0.62, 0.85, 0.06, x, wy, z, Math.atan2(Math.cos(wa), Math.sin(wa))), [1, 1, 1]); }
  const capCol = R() < 0.5 ? [0.42, 0.3, 0.2] : [0.6, 0.5, 0.32];
  bag.geo(m.roof, coneRoof(r1 + 0.35, 2.4 + R() * 0.6, low ? 10 : 16, capCol, false, low ? 4 : 8).translate(0, H, 0));
  // (the tail pole: from under the cap at the back down to the ground, with its cart wheel)
  const tb = new THREE.Vector3(0, H - 0.2, -(r1 + 0.1)), te = new THREE.Vector3(0, ground(0, -(r0 + 3.4)) + 0.6, -(r0 + 3.4)), tl = tb.distanceTo(te);
  bag.geo(m.plain, new THREE.BoxGeometry(0.16, tl, 0.16).translate(0, tl / 2, 0).applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), te.clone().sub(tb).normalize()))).translate(tb.x, tb.y, tb.z), WOOD);
  if (!low) bag.geo(m.plain, new THREE.TorusGeometry(0.55, 0.06, 4, 12).rotateY(Math.PI / 2).translate(0, te.y, te.z), WOOD);
  const parts = bag.build(); group.add(parts); lods.push({ obj: parts, form: 'notfar' });
  // the sails, turning about the hub
  const sb = new Bag(), L = H * 0.62, hubZ = r1 + 0.55;
  sb.geo(m.plain, new THREE.CylinderGeometry(0.28, 0.28, 0.5, 8).rotateX(Math.PI / 2).translate(0, 0, 0), WOOD);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + R() * 0.0, rot = (g) => g.rotateZ(a);
    sb.geo(m.plain, rot(new THREE.BoxGeometry(0.2, L, 0.2).translate(0, L / 2 + 0.2, 0.1)), WOOD);
    const fw = 1.7, f0 = 1.3;
    if (!low) {
      for (let y = f0; y <= L; y += 0.5) sb.geo(m.plain, rot(new THREE.BoxGeometry(fw, 0.06, 0.06).translate(fw / 2 + 0.1, y, 0.12)), WOOD);
      sb.geo(m.plain, rot(new THREE.BoxGeometry(0.07, L - f0, 0.07).translate(fw + 0.1, f0 + (L - f0) / 2, 0.12)), WOOD);
    }
    const reef = R() < 0.25 ? 0.55 : 1, cl = new THREE.PlaneGeometry(fw - 0.1, (L - f0) * reef).translate(fw / 2 + 0.12, f0 + ((L - f0) * reef) / 2, 0.17);
    sb.geo(m.banner, rot(cl), [0.93, 0.9, 0.82]);
  }
  const sails = sb.build(); sails.position.set(0, H + 0.9, hubZ); sails.rotation.z = R() * TAU; group.add(sails); lods.push({ obj: sails, form: 'notfar' });
  // far
  const fb = new Bag();
  fb.geo(m.far, new THREE.CylinderGeometry(r1, r0, H, 8).translate(0, H / 2, 0), white ? wash : mul(stoneCol, 0.85));
  fb.geo(m.far, new THREE.ConeGeometry(r1 + 0.35, 2.6, 8).translate(0, H + 1.3, 0), capCol);
  fb.geo(m.far, new THREE.BoxGeometry(0.4, 2 * L, 0.2).translate(0, H + 0.9, hubZ), [0.85, 0.82, 0.75]); fb.geo(m.far, new THREE.BoxGeometry(2 * L, 0.4, 0.2).translate(0, H + 0.9, hubZ), [0.85, 0.82, 0.75]);
  const far = fb.build(); far.visible = false; group.add(far); lods.push({ obj: far, form: 'far' });
  for (const e of lods) { e.x = e.x || 0; e.z = e.z || 0; }
  group.userData.lods = lods;
  return { group, sails, spin: [sails], radius: r0 + 0.3, height: H + 1 + L, blocks: [[0, 0, r0 + 0.2], [0, -(r0 + 3.4), 0.6]], lods, white, low };
}
/** A tower narrowing from radius r0 at its foot to r1 at H, open at its ends, with the stone's or the render's texture
 * (uv in metres: three metres across, four courses up), darker toward the ground; `holes(a, y)` leaves its openings. */
function taper(r0, r1, H, seg, mat, colour, ground, render, holes = null, ch = 0.4) {
  const bag = new Bag(), rows = [0, 1.4, ...Array.from({ length: Math.ceil(H / 2.2) }, (_, i) => 1.4 + ((H - 1.4) * (i + 1)) / Math.ceil(H / 2.2))];
  const tv = render ? 4 : 4 * ch, tu = render ? 4 : 3;
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU, y0 = j === 0 ? -0.4 : rows[j], y1 = rows[j + 1], ra = r0 + (r1 - r0) * (Math.max(0, y0) / H), rb = r0 + (r1 - r0) * (y1 / H);
    if (holes && holes((a0 + a1) / 2, (y0 + y1) / 2)) continue;
    const p = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r], q = [p(a0, ra, y0), p(a1, ra, y0), p(a1, rb, y1), p(a0, rb, y1)];
    const u = (a, r) => (a * (r0 + r1)) / 2 / tu;
    bag.quad(mat, ...q, [0, (y0 + y1) / 2, 0], (pt) => { const up = pt[1] - ground(pt[0], pt[2]); return up < 1.4 ? mul(colour, 0.8 + 0.2 * Math.max(0, up) / 1.4) : colour; }, [[u(a0), y0 / tv], [u(a1), y0 / tv], [u(a1), y1 / tv], [u(a0), y1 / tv]]);
  }
  return bag.build();
}

// ───────────── the desert's heart: a kasbah over an oasis ─────────────
/** A box whose sides lean in as it rises (a battered wall): w x d at its foot, `inset` in on each side at its top, h high. */
function battered(bag, mat, x, y, z, w, d, h, inset, col, uvScale = 4) {
  const cs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const up = i & 2, s = up ? inset : 0; return [x + (i & 1 ? w / 2 - s : -w / 2 + s), y + (up ? h : 0), z + (i & 4 ? d / 2 - s : -d / 2 + s)]; });
  bag.box8(mat, cs, col, (q, i) => [((i & 1 ? 1 : 0) * w + (i & 4 ? 1 : 0) * d) / uvScale, q[1] / uvScale]);
}
/**
 * The desert's heart (docs/castles.md; in place of the domed palace the owner was told looked like a mosque): a kasbah,
 * the fortified house of the desert's lords as the pictures show them, of earth rendered smooth: a great block of three
 * storeys whose walls lean in as they rise, a taller square tower at each corner leaning in more, their tops stepped
 * battlements over bands of lozenges in relief, small windows with wooden grilles, the ends of the roof beams showing
 * under the parapet, an arched gate in a raised frame, an arcade along the front. Before it the oasis: a pool ringed with
 * stone, palms, and low dark tents of woven goat hair on their poles. Front toward +z. Low: no relief, no beam ends, fewer
 * palms, one tent. Far: plain shapes.
 */
export function* kasbahSteps(variant, { ground = () => 0, low = false } = {}) {
  const R = mulberry32(10100 + variant * 61), m = mats(), bm = buildingMats(), bag = new Bag(), lods = [], group = new THREE.Group();
  const earth = [[0.8, 0.56, 0.4], [0.86, 0.68, 0.48], [0.9, 0.8, 0.62]][Math.floor(R() * 3)];
  const W = 17 + R() * 3, D = 14 + R() * 2, H = 9.5 + R() * 1.5, PZ = -8, bat = 0.45, T = 4.4, TH = H + 4 + R() * 1.5, tin = 0.55;
  const foot = Math.min(...[[-W / 2, PZ - D / 2], [W / 2, PZ - D / 2], [W / 2, PZ + D / 2], [-W / 2, PZ + D / 2], [0, PZ]].map(([x, z]) => ground(x, z))) - 0.4;
  const col = (q, n) => { const up = q[1] - ground(q[0], q[2]); return up < 1.2 ? mul(earth, 0.82 + 0.18 * Math.max(0, up) / 1.2) : n[1] > 0.5 ? mul(earth, 1.04) : earth; };
  // the body and the corner towers
  battered(bag, m.render, 0, foot, PZ, W, D, H - foot, bat, col);
  const towers = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [sx * (W / 2 - T / 2 + 0.6), PZ + sz * (D / 2 - T / 2 + 0.6)]);
  for (const [x, z] of towers) battered(bag, m.render, x, foot, z, T, T, TH - foot, tin, col);
  yield;
  // stepped battlements: on the towers' tops and along the body's parapet
  const merlon = (x, z, y, s, ry) => { for (let k = 0; k < 3; k++) bag.box8(m.render, boxAt(s * (1 - k * 0.3), s * 0.42, s * 0.35 * (1 - k * 0.2), x, y + k * s * 0.42, z, ry), col); };
  const edge = (x0, z0, x1, z1, y, s, gap) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / gap)), ry = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i <= n; i++) { const f = i / n; merlon(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, y, s, ry); } };
  for (const [x, z] of towers) { const h = T / 2 - tin - 0.15; edge(x - h, z - h, x + h, z - h, TH, 0.7, 0.9); edge(x + h, z - h, x + h, z + h, TH, 0.7, 0.9); edge(x + h, z + h, x - h, z + h, TH, 0.7, 0.9); edge(x - h, z + h, x - h, z - h, TH, 0.7, 0.9); }
  { const hx = W / 2 - bat - 0.15, hz = D / 2 - bat - 0.15; bag.box8(m.render, boxAt(2 * hx + 0.3, 0.6, 0.3, 0, H, PZ + hz), col); bag.box8(m.render, boxAt(2 * hx + 0.3, 0.6, 0.3, 0, H, PZ - hz), col); bag.box8(m.render, boxAt(0.3, 0.6, 2 * hz, -hx, H, PZ), col); bag.box8(m.render, boxAt(0.3, 0.6, 2 * hz, hx, H, PZ), col); edge(-hx + 2.5, PZ + hz, hx - 2.5, PZ + hz, H + 0.6, 0.55, 1.1); edge(-hx + 2.5, PZ - hz, hx - 2.5, PZ - hz, H + 0.6, 0.55, 1.1); }
  yield;
  // relief on the towers: two ledges and a band of lozenges between them, on each face, high up
  if (!low) for (const [x, z] of towers) for (const [fx, fz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
    const y0 = TH - 3.2, half = T / 2 - tin * ((y0 - foot) / (TH - foot)) + 0.02, ry = Math.atan2(fx, fz);
    for (const yy of [y0, y0 + 1.5]) bag.box8(m.render, boxAt(2 * half - 0.3, 0.14, 0.12, x + fx * half, yy, z + fz * half, ry), mul(earth, 1.02));
    for (let i = -2; i <= 2; i++) { const cx = x + fx * (half + 0.02) + (fz !== 0 ? i * 0.62 : 0), cz = z + fz * (half + 0.02) + (fx !== 0 ? -i * 0.62 * fx : 0); bag.geo(m.render, new THREE.BoxGeometry(0.36, 0.36, 0.1).rotateZ(Math.PI / 4).rotateY(ry).translate(cx, y0 + 0.77, cz), mul(earth, 0.94)); }
  }
  yield;
  // windows: small, high, wooden grilles over warm light; slits low on the towers
  const front = PZ + D / 2, winX = [-W / 2 + 3.2, -W / 2 + 6, W / 2 - 6, W / 2 - 3.2];
  for (const wy of [4.2, 7.0]) for (const x of winX) { const zf = front - bat * (wy / H) + 0.02; bag.box8(bm.glass, boxAt(0.7, 1.0, 0.08, x, wy, zf), [1, 1, 1]); if (!low) for (const dx of [-0.2, 0, 0.2]) bag.box8(m.plain, boxAt(0.05, 1.0, 0.05, x + dx, wy, zf + 0.05), WOOD); }
  for (const [x, z] of towers) for (const wy of [5, 8.5]) { const zf = z + T / 2 - tin * ((wy - foot) / (TH - foot)) + 0.02; bag.box8(bm.glass, boxAt(0.45, 0.8, 0.08, x, wy, zf), [1, 1, 1]); }
  // the beam ends under the parapet, front and sides
  if (!low) for (let x = -W / 2 + 1.2; x < W / 2 - 1; x += 0.85) bag.box8(m.plain, boxAt(0.13, 0.13, 0.4, x, H - 0.6, front - bat + 0.1), WOOD);
  // the gate: an arched doorway in a raised frame, a studded door
  const GW = 2.6, GH = 3.6;
  bag.box8(m.render, boxAt(GW + 2.2, GH + 2.4, 0.35, 0, foot, front - 0.05), (q, n) => (n[2] > 0.5 ? mul(earth, 1.06) : earth));
  bag.box8(m.plain, boxAt(GW, GH - GW / 2 - foot, 0.15, 0, foot, front + 0.2), WOOD);
  bag.geo(m.plain, new THREE.CircleGeometry(GW / 2, 10, 0, Math.PI).translate(0, GH - GW / 2, front + 0.28), WOOD);
  yield;
  // the arcade along the front: arches on piers, a terrace over them
  const AD = 2.6, nA = 5, AW = Math.min(W - 6, nA * 2.6), az = front + AD;
  const shape = new THREE.Shape(); shape.moveTo(-AW / 2, foot); shape.lineTo(AW / 2, foot); shape.lineTo(AW / 2, 4.2); shape.lineTo(-AW / 2, 4.2); shape.lineTo(-AW / 2, foot);
  const bay = AW / nA;
  for (let i = 0; i < nA; i++) { const cx = -AW / 2 + bay * (i + 0.5), hw = bay / 2 - 0.35; const hole = new THREE.Path(); hole.moveTo(cx - hw, foot + 0.02); hole.lineTo(cx + hw, foot + 0.02); hole.lineTo(cx + hw, 2.4); hole.absarc(cx, 2.4, hw, 0, Math.PI, false); hole.lineTo(cx - hw, foot + 0.02); shape.holes.push(hole); }
  const arc = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false, curveSegments: low ? 4 : 8 });
  const ua = arc.attributes.uv; for (let i = 0; i < ua.count; i++) ua.setXY(i, ua.getX(i) / 4, ua.getY(i) / 4);
  bag.geo(m.render, arc.translate(0, 0, az - 0.5), earth);
  bag.box8(m.render, boxAt(AW, 0.35, AD, 0, 4.2, front + AD / 2 - 0.1), col);
  edge(-AW / 2 + 0.3, az - 0.15, AW / 2 - 0.3, az - 0.15, 4.55, 0.45, 0.9);
  yield;
  // the oasis: a pool ringed with stone, palms, tents
  const PR = 7.5 + R() * 2, PZc = az + 3 + PR;
  if (!M2.oasis) M2.oasis = new THREE.MeshStandardMaterial({ color: '#2f9fae', roughness: 0.08, metalness: 0.2, emissive: '#0d4a55', emissiveIntensity: 0.25 });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(PR, low ? 16 : 28).rotateX(-Math.PI / 2).translate(0, ground(0, PZc) + 0.1, PZc), M2.oasis); pool.receiveShadow = true;
  const nS = low ? 12 : 26;
  for (let i = 0; i < nS; i++) { const a = (i / nS) * TAU, x = Math.cos(a) * (PR + 0.3), z = PZc + Math.sin(a) * (PR + 0.3); bag.geo(m.render, new THREE.DodecahedronGeometry(0.45 + R() * 0.3, 0).scale(1, 0.5, 1).translate(x, ground(x, z) + 0.05, z), mul(earth, 0.92)); }
  const k = new Kit(), nP = low ? 4 : 10;
  for (let i = 0; i < nP; i++) { const a = (i / nP) * TAU + 0.3 + R() * 0.3, rr = PR + 2 + R() * 3, x = Math.cos(a) * rr, z = PZc + Math.sin(a) * rr; if (z < PZc - PR * 0.5 && Math.abs(x) < 5) continue; palmInto(k, Math.floor(R() * 8), x, ground(x, z) - 0.1, z, 1.0 + R() * 0.35); }
  const tents = low ? [[PR + 7, PZc + 1, 0.4]] : [[PR + 7, PZc + 1, 0.4], [-(PR + 7.5), PZc - 2, -0.5], [-(PR + 4), PZc + PR + 3, 0.2]];
  yield;
  for (const [x, z, a] of tents) tentInto(bag, x, ground(x, z), z, a, low, R);
  yield;
  const near = new THREE.Group(); near.add(bag.build(), pool, k.build()); group.add(near); lods.push({ obj: near, form: 'notfar', x: 0, z: 0 });
  yield;
  // far
  const fb = new Bag();
  const fe = mul(earth, 0.88); // (the render's texture darkens the near walls a little)
  battered(fb, m.far, 0, foot, PZ, W, D, H - foot, bat, fe);
  for (const [x, z] of towers) battered(fb, m.far, x, foot, z, T, T, TH - foot, tin, fe);
  fb.box8(m.far, boxAt(AW, 4.5, AD, 0, 0, front + AD / 2), fe);
  fb.geo(m.far, new THREE.CircleGeometry(PR, 10).rotateX(-Math.PI / 2).translate(0, ground(0, PZc) + 0.1, PZc), [0.18, 0.62, 0.68]);
  const far = fb.build(); far.visible = false; group.add(far); lods.push({ obj: far, form: 'far', x: 0, z: 0 });
  group.userData.lods = lods;
  const blocks = [];
  for (let x = -W / 2 + 1; x <= W / 2 - 1; x += 2) blocks.push([x, PZ - D / 2 + 1, 1.2], [x, front - 1, 1.2]);
  for (let z = PZ - D / 2 + 1; z <= front - 1; z += 2) blocks.push([-W / 2 + 1, z, 1.2], [W / 2 - 1, z, 1.2]);
  blocks.push([0, PZ, Math.min(W, D) / 2 - 1]);
  for (const [x, z] of towers) blocks.push([x, z, T / 2 + 0.2]);
  for (let i = 0; i <= nA; i++) { const x = -AW / 2 + (AW / nA) * i; if (Math.abs(x) > GW / 2 + 0.3) blocks.push([x, az - 0.25, 0.45]); }
  blocks.push([0, PZc, PR - 0.5]);
  for (const [x, z] of tents) blocks.push([x, z, 2.2]);
  return { group, blocks, radius: Math.max(W, D) / 2 + 6, height: TH + 1.5, lods, low };
}
const M2 = {};
/** A desert tent of dark woven goat hair: a long low cloth pitched over poles, sagging between them, open at the front,
 * stripes of a lighter weave across it, its ends pegged down. */
function tentInto(bag, x, y, z, ry, low, R) {
  // a goat-hair tent: a long low roof sagging between its poles, closed at the back and the ends, its front held open on poles
  const m = mats(), w = 6 + R() * 2, d = 4, nx = low ? 6 : 14, nz = low ? 3 : 6, base = [0.2, 0.15, 0.12], stripe = [0.62, 0.5, 0.36];
  const poles = [-w / 3, 0, w / 3], hAt = (lx, lz) => { let sag = Infinity; for (const px of poles) sag = Math.min(sag, Math.abs(lx - px)); return 1.85 - 0.12 * sag * sag - 0.16 * Math.abs(lz) - (lz < 0 ? 0.1 : 0); };
  const col = (lx) => (Math.abs((((lx + w) % 1.6) + 1.6) % 1.6 - 0.8) < 0.12 ? stripe : base);
  const g = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2), P = g.attributes.position, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const lx = P.getX(i), lz = P.getZ(i); P.setY(i, hAt(lx, lz)); C.set(col(lx), i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); g.rotateY(ry).translate(x, y, z);
  bag.geo(m.banner, g);
  // the walls hang from the roof's edge to the ground: the back, and both ends
  const edge = []; for (let i = 0; i <= nx; i++) edge.push([-w / 2 + (w * i) / nx, d / 2]);
  const ends = []; for (let k = 0; k <= nz; k++) ends.push(-d / 2 + 0.6 + ((d - 0.6) * k) / nz);
  const wall = (pts) => { const p = [], c = []; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], ha = hAt(ax, az), hb = hAt(bx, bz);
      p.push(ax, 0, az, bx, 0, bz, bx, hb, bz, ax, 0, az, bx, hb, bz, ax, ha, az); for (let j = 0; j < 6; j++) c.push(...base.map((v) => v * 0.85)); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.computeVertexNormals(); q.rotateY(ry).translate(x, y - 0.05, z); bag.geo(m.banner, q); };
  wall(edge); wall(ends.map((lz) => [-w / 2, lz])); wall(ends.map((lz) => [w / 2, lz]));
  const cs = Math.cos(ry), sn = Math.sin(ry), at = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
  for (const px of poles) { const [px0, pz0] = at(px, 0); bag.box8(m.plain, boxAt(0.08, 1.9, 0.08, px0, y - 0.05, pz0), WOOD); }
  for (const px of [-w / 2 + 0.2, -w / 6, w / 6, w / 2 - 0.2]) { const [px0, pz0] = at(px, -d / 2), h = hAt(px, -d / 2); bag.box8(m.plain, boxAt(0.06, h + 0.05, 0.06, px0, y - 0.05, pz0), WOOD); }
}

// (for what is built in their look elsewhere: world/observatory.js)
export { Bag, mats as castleMats, boxAt, coneRoof, mul, GREY, ROOFS, WOOD, IRON, DARK };
