// How each new kind of tree carries its leaves (world/newtrees.js), painted on a canvas: one spray of twig
// and leaves to an atlas cell, grey (each tree is tinted per instance), the spray's foot at the middle of
// the cell's bottom edge, where the leaf card meets its twig. Studied from photographs of each tree
// (e:/Games/_assets/reference/trees, from Wikimedia Commons; docs/endless-world.md "New kinds of tree"):
//   oak            leaves with five to seven rounded lobes a side, widest past the middle, bunched in
//                  rosettes at the twig ends
//   Japanese maple stars of seven narrow toothed lobes on long thin stalks, in pairs down fine twigs,
//                  held flat and overlapping
//   ginkgo         fans, notched in the middle, on long stalks, three to five from each knobby spur
//                  down a bare branch, with gaps between
//   pine           long needles bursting all round the ends of the twigs, a pale new shoot at the tip
//   cypress        no flat leaves at all: cords of tiny scales, forking and forking again
//   baobab         hands of five to seven leaflets from one point on a long stalk, at the twig ends
//   acacia         feathery leaves twice divided into tiny leaflets, pale paired thorns down a zigzag twig
//   wisteria       long arching leaves of nine to fifteen pointed leaflets in pairs, one at the tip
//   bamboo         long narrow blades with whip-thin tips, hanging in fans of three to six from thin twigs
import { TAU, clamp } from '../core/math.js';

const grey = (v) => { const k = clamp(Math.round(v), 0, 255); return `rgb(${k},${k},${k})`; };
const dir = (a) => [Math.sin(a), -Math.cos(a)];                 // (angle 0 is up the canvas)

/** A twig: a polyline stroked thick at its foot, thin at its end. */
function twig(x, pts, w0, w1, v) {
  x.lineCap = 'round'; x.strokeStyle = grey(v);
  for (let i = 1; i < pts.length; i++) { x.lineWidth = w0 + (w1 - w0) * (i / (pts.length - 1)); x.beginPath(); x.moveTo(pts[i - 1][0], pts[i - 1][1]); x.lineTo(pts[i][0], pts[i][1]); x.stroke(); }
}
/** A wandering line from p, `n` steps of `step` along angle a, turning by up to `wig` each step. */
function walk(r, p, a, n, step, wig, bend = 0) {
  const pts = [p.slice()];
  for (let i = 0; i < n; i++) { a += (r() - 0.5) * wig + bend; const [dx, dy] = dir(a), q = pts[pts.length - 1]; pts.push([q[0] + dx * step, q[1] + dy * step]); }
  return { pts, a };
}

// ───────────── leaf shapes, each pointing up the canvas from its foot at (0, 0), `len` long ─────────────
const SHAPE = {
  // the oak: rounded lobes, four or five a side, widest past the middle, a rounded lobe at the tip; built as
  // circles about a narrow middle, so the lobes are round and the notches between them deep. `j` holds its
  // jitter (drawn once, so the rim and the leaf are the same shape) and `d` how much wider (its dark rim).
  oak(x, len, r, o) {
    const { j, d = 0 } = o, e = (t) => len * 0.36 * Math.sin(Math.PI * Math.pow(t, 1.15));
    // the middle, half as wide as the leaf: the notches reach half way in
    x.beginPath(); x.moveTo(0, d);
    for (let i = 1; i <= 20; i++) { const t = i / 20; x.lineTo(-e(t) * 0.48 - d * (1 - t * 0.5), -len * t); } // (round the same way as the lobes' circles, so where they overlap they add)
    for (let i = 20; i >= 1; i--) { const t = i / 20; x.lineTo(e(t) * 0.48 + d * (1 - t * 0.5), -len * t); }
    x.closePath();
    // four round lobes a side, apart from each other, and one at the tip
    [0.3, 0.47, 0.63, 0.78].forEach((t, k) => {
      for (const sd of [-1, 1]) {
        const tt = t + (sd > 0 ? 0 : 0.05) + (j[k] - 0.5) * 0.04, w = e(tt) * (0.9 + 0.2 * j[k + 5]), cx = sd * w * 0.64, cy = -len * tt - w * 0.12, rr = w * 0.32 + d;
        x.moveTo(cx + rr, cy); x.arc(cx, cy, rr, 0, TAU);
      }
    });
    x.moveTo(len * 0.1 + d, -len * 0.9); x.arc(0, -len * 0.9, len * 0.1 + d, 0, TAU);
  },
  // the Japanese maple: seven narrow lobes from the middle, toothed, the lowest pair small and turned back
  maple(x, len, r) {
    const A = [-2.25, -1.45, -0.72, 0, 0.72, 1.45, 2.25], Lf = [0.45, 0.78, 0.95, 1, 0.95, 0.78, 0.45];
    x.beginPath(); x.arc(0, 0, len * 0.2, 0, TAU);
    A.forEach((a0, k) => {
      const a = a0 + (r() - 0.5) * 0.12, L = len * Lf[k], w = len * 0.11 * (0.6 + 0.4 * Lf[k]), [dx, dy] = dir(a), nx = -dy, ny = dx, R = [], Lp = [];
      for (let i = 0; i <= 12; i++) { const s = i / 12, rr = L * s, hw = w * Math.sin(Math.PI * Math.min(1, 0.25 + s * 0.85)) * (i % 2 ? 1.15 : 0.85); R.push([dx * rr + nx * hw, dy * rr + ny * hw]); Lp.push([dx * rr - nx * hw, dy * rr - ny * hw]); }
      x.moveTo(0, 0); R.forEach(([p, q]) => x.lineTo(p, q)); x.lineTo(dx * L * 1.04, dy * L * 1.04); Lp.reverse().forEach(([p, q]) => x.lineTo(p, q)); x.closePath();
    });
    x.fill();
  },
  // the ginkgo: a fan, its rim a little wavy, notched in the middle (the blade only: its stalk is the twig's)
  fan(x, len, r) {
    const A = 0.95 + r() * 0.15, rim = (t) => len * (0.97 + 0.04 * Math.sin(t * 17 + r()));
    x.beginPath(); x.moveTo(0, 0);
    for (let i = 0; i <= 24; i++) { const t = -A + (A - 0.05) * (i / 24), [dx, dy] = dir(t); x.lineTo(dx * rim(t), dy * rim(t)); }
    x.lineTo(0, -len * (0.68 + r() * 0.15));
    for (let i = 0; i <= 24; i++) { const t = 0.05 + (A - 0.05) * (i / 24), [dx, dy] = dir(t); x.lineTo(dx * rim(t), dy * rim(t)); }
    x.closePath(); x.fill();
  },
  // a leaflet (baobab, wisteria): an oval drawn to a point
  leaflet(x, len, r, wide = 0.3) {
    const w = len * wide;
    x.beginPath(); x.moveTo(0, 0);
    x.bezierCurveTo(w * 1.3, -len * 0.15, w * 1.15, -len * 0.7, 0, -len);
    x.bezierCurveTo(-w * 1.15, -len * 0.7, -w * 1.3, -len * 0.15, 0, 0);
    x.fill();
  },
  // a bamboo blade: narrow, widest a third of the way, drawn out to a long fine point
  blade(x, len) {
    const w = len * 0.1;
    x.beginPath(); x.moveTo(0, 0);
    x.bezierCurveTo(w * 1.1, -len * 0.06, w * 1.05, -len * 0.38, w * 0.55, -len * 0.62);
    x.quadraticCurveTo(w * 0.2, -len * 0.85, 0, -len);
    x.quadraticCurveTo(-w * 0.2, -len * 0.85, -w * 0.55, -len * 0.62);
    x.bezierCurveTo(-w * 1.05, -len * 0.38, -w * 1.1, -len * 0.06, 0, 0);
    x.fill();
  },
};
/** One leaf at (px, py) turned by a, `v` its grey: shaded darker toward its foot, a darker rim and veins. */
function leaf(x, r, shape, px, py, a, len, v, veins = 'mid', arg) {
  x.save(); x.translate(px, py); x.rotate(a);
  const g = x.createLinearGradient(0, 0, 0, -len); g.addColorStop(0, grey(v * 0.8)); g.addColorStop(1, grey(v)); x.fillStyle = g;
  if (shape === 'oak') {
    const o = { j: Array.from({ length: 10 }, () => r()), d: len * 0.018 }, f = x.fillStyle;
    x.fillStyle = grey(v * 0.68); SHAPE.oak(x, len, r, o); x.fill('nonzero');
    o.d = 0; x.fillStyle = f; SHAPE.oak(x, len, r, o); x.fill('nonzero');
  } else {
    SHAPE[shape](x, len, r, arg);
    x.strokeStyle = grey(v * 0.7); x.lineWidth = Math.max(0.7, len * 0.025); x.stroke();
  }
  x.clip(); // (the veins stay inside the leaf)
  x.strokeStyle = grey(v * 0.78); x.lineWidth = Math.max(0.6, len * 0.018);
  if (veins === 'mid') { x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * 0.85); x.stroke(); }
  if (veins === 'fan') for (let k = -5; k <= 5; k++) { const [dx, dy] = dir(k * 0.17); x.beginPath(); x.moveTo(0, 0); x.lineTo(dx * len * 0.9, dy * len * 0.9); x.stroke(); }
  if (veins === 'oak') { x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * 0.92); for (let k = 1; k <= 5; k++) { const y = -len * (0.12 + k * 0.15); x.moveTo(0, y); x.lineTo(len * 0.3, y - len * 0.1); x.moveTo(0, y + len * 0.03); x.lineTo(-len * 0.3, y - len * 0.07); } x.stroke(); }
  if (veins === 'star') { for (const a0 of [-1.45, -0.72, 0, 0.72, 1.45]) { const [dx, dy] = dir(a0); x.beginPath(); x.moveTo(0, 0); x.lineTo(dx * len * 0.8, dy * len * 0.8); x.stroke(); } }
  if (veins === 'lines') for (const o of [-0.035, 0, 0.035]) { x.beginPath(); x.moveTo(len * o, -len * 0.05); x.lineTo(len * o * 0.4, -len * 0.85); x.stroke(); }
  x.restore();
}
const shuffle = (r, l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; } return l; };

// ───────────── the sprays ─────────────
export const SPRAY = {
  oak(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98], main = walk(r, foot, (r() - 0.5) * 0.3, 6, S * 0.085, 0.5);
    const sd0 = r() < 0.5 ? -1 : 1, side = walk(r, main.pts[3], main.a + sd0 * (0.6 + 0.3 * r()), 3, S * 0.08, 0.5), side2 = walk(r, main.pts[2], main.a - sd0 * (0.7 + 0.3 * r()), 3, S * 0.07, 0.5);
    twig(x, main.pts, S * 0.03, S * 0.016, 105); twig(x, side.pts, S * 0.018, S * 0.01, 105); twig(x, side2.pts, S * 0.016, S * 0.009, 105);
    const L = [];
    const rosette = (p, a, n, len) => { for (let k = 0; k < n; k++) L.push([p, a + (k / (n - 1) - 0.5) * 3.2 + (r() - 0.5) * 0.3, len * (0.8 + 0.35 * r())]); };
    rosette(main.pts[main.pts.length - 1], main.a, 6 + Math.floor(r() * 2), S * 0.24);
    rosette(side.pts[side.pts.length - 1], side.a, 5 + Math.floor(r() * 2), S * 0.21);
    rosette(side2.pts[side2.pts.length - 1], side2.a, 4 + Math.floor(r() * 2), S * 0.19);
    L.push([main.pts[4], main.a + 1.3, S * 0.16], [main.pts[5], main.a - 1.2, S * 0.17]);
    shuffle(r, L).forEach(([p, a, len], i) => { const [dx, dy] = dir(a); twig(x, [p, [p[0] + dx * S * 0.03, p[1] + dy * S * 0.03]], S * 0.008, S * 0.006, 120); leaf(x, r, 'oak', p[0] + dx * S * 0.03, p[1] + dy * S * 0.03, a, len, 150 + 70 * (i / L.length) + 25 * r(), 'oak'); });
  },
  maple(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98], main = walk(r, foot, (r() - 0.5) * 0.3, 10, S * 0.085, 0.25);
    twig(x, main.pts, S * 0.014, S * 0.007, 95);
    const L = [];
    for (let i = 2; i <= 10; i += 2) {
      const p = main.pts[i];
      for (const sd of [-1, 1]) {
        const b = walk(r, p, main.a + sd * (0.85 + 0.35 * r()), 3, S * 0.05 * (1.2 - i / 14), 0.3); twig(x, b.pts, S * 0.007, S * 0.004, 95);
        const e = b.pts[b.pts.length - 1];
        for (const s2 of [-1, 1]) L.push([e, b.a + s2 * (0.5 + 0.4 * r()), S * (0.07 + 0.03 * r()), S * (0.12 + 0.04 * r())]);
        L.push([p, main.a + sd * (1.4 + 0.3 * r()), S * 0.05, S * 0.11]);
      }
    }
    L.push([main.pts[10], main.a, S * 0.04, S * 0.14]);
    shuffle(r, L).forEach(([p, a, stalk, len]) => {
      const [dx, dy] = dir(a), q = [p[0] + dx * stalk, p[1] + dy * stalk];
      twig(x, [p, q], S * 0.004, S * 0.003, 120);
      leaf(x, r, 'maple', q[0], q[1], a + (r() - 0.5) * 0.4, len, 150 + 95 * r(), 'star');
    });
  },
  ginkgo(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98], main = walk(r, foot, (r() - 0.5) * 0.25, 9, S * 0.1, 0.2);
    twig(x, main.pts, S * 0.03, S * 0.014, 100);
    const spurs = [];
    for (let i = 2; i <= 9; i += 2) spurs.push([main.pts[i], main.a + (i % 4 ? 1 : -1) * (0.9 + 0.3 * r())]);
    spurs.push([main.pts[9], main.a]);
    for (const [p, a] of spurs) {
      const [dx, dy] = dir(a), k = [p[0] + dx * S * 0.025, p[1] + dy * S * 0.025];
      x.fillStyle = grey(85); x.beginPath(); x.ellipse(k[0], k[1], S * 0.022, S * 0.016, a, 0, TAU); x.fill();
      const n = 3 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) {
        const b = a + (j / Math.max(1, n - 1) - 0.5) * 1.6 + (r() - 0.5) * 0.3, st = S * (0.07 + 0.05 * r()), [ex, ey] = dir(b), e = [k[0] + ex * st, k[1] + ey * st];
        twig(x, [k, e], S * 0.005, S * 0.004, 125);
        leaf(x, r, 'fan', e[0], e[1], b, S * (0.11 + 0.03 * r()), 165 + 75 * r(), 'fan');
      }
    }
  },
  pine(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98];
    for (const a0 of [-0.42, 0.05, 0.45].map((a) => a + (r() - 0.5) * 0.2)) {
      const t = walk(r, foot, a0, 7, S * (0.065 + 0.015 * r()), 0.15);
      twig(x, t.pts, S * 0.022, S * 0.014, 95);
      const N = [];
      for (let k = 0; k < 170; k++) {
        const u = 0.3 + 0.7 * Math.pow(r(), 0.7), i = Math.min(t.pts.length - 2, Math.floor(u * (t.pts.length - 1))), f = u * (t.pts.length - 1) - i;
        const p = [t.pts[i][0] + (t.pts[i + 1][0] - t.pts[i][0]) * f, t.pts[i][1] + (t.pts[i + 1][1] - t.pts[i][1]) * f], ph = (r() - 0.5) * 3.1 * (1.1 - 0.4 * u);
        N.push([p, t.a + ph, S * (0.15 + 0.08 * r()) * (0.75 + 0.25 * Math.cos(ph)), Math.abs(ph)]);
      }
      N.sort((a, b) => b[3] - a[3]); // (the needles splayed sideways behind, those along the twig in front)
      for (const [p, a, len, s] of N) {
        const [dx, dy] = dir(a), [ux, uy] = dir(a - 0.25 * Math.sign(a - t.a)), m = [p[0] + dx * len * 0.5, p[1] + dy * len * 0.5], e = [p[0] + ux * len, p[1] + uy * len];
        x.strokeStyle = grey(130 + 100 * (1 - s / 1.6) * (0.7 + 0.3 * r())); x.lineWidth = S * 0.0065; x.lineCap = 'round';
        x.beginPath(); x.moveTo(p[0], p[1]); x.quadraticCurveTo(m[0], m[1], e[0], e[1]); x.stroke();
      }
      // the new shoot at the tip ("candle"): pale, scaled
      const e = t.pts[t.pts.length - 1], [dx, dy] = dir(t.a);
      x.save(); x.translate(e[0] + dx * S * 0.04, e[1] + dy * S * 0.04); x.rotate(t.a);
      x.fillStyle = grey(232); x.beginPath(); x.ellipse(0, 0, S * 0.014, S * 0.05, 0, 0, TAU); x.fill();
      x.strokeStyle = grey(190); x.lineWidth = 1; for (let k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(-S * 0.012, k * S * 0.012); x.lineTo(S * 0.012, k * S * 0.012 - S * 0.006); x.stroke(); }
      x.restore();
    }
  },
  cypress(x, ox, oy, S, r) {
    // cords of scales forking again and again: each a dark edge, its body, a light ridge and the scales' ticks
    const cords = [];
    const fork = (p, a, len, w, depth) => {
      const t = walk(r, p, a, 3, len / 3, 0.25); cords.push([t.pts, w, depth]);
      const e = t.pts[t.pts.length - 1];
      if (depth > 0) for (const s of r() < 0.3 ? [-1, 0, 1] : [-1, 1]) fork(e, t.a * 0.85 + s * (0.25 + 0.2 * r()), len * (0.72 + 0.15 * r()), w * 0.85, depth - 1);
      if (depth > 1 && r() < 0.6) fork(t.pts[1], t.a + (r() < 0.5 ? -1 : 1) * 0.9, len * 0.55, w * 0.7, depth - 2);
    };
    const foot = [ox + S * 0.5, oy + S * 0.98];
    for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) fork(foot, a + (r() - 0.5) * 0.2, S * 0.17, S * 0.024, 5);
    cords.sort((a, b) => b[1] - a[1]);
    for (const [pts, w, depth] of cords) {
      twig(x, pts, w * 1.3, w * 1.1, 135);
      twig(x, pts, w, w * 0.85, 195 + 8 * (5 - depth) + 25 * r());
      x.strokeStyle = grey(250); x.lineWidth = w * 0.3;
      x.beginPath(); x.moveTo(pts[0][0] - w * 0.2, pts[0][1]); pts.forEach(([p, q]) => x.lineTo(p - w * 0.2, q)); x.stroke();
      x.strokeStyle = grey(150); x.lineWidth = Math.max(0.6, w * 0.12);
      for (let i = 1; i < pts.length; i++) for (let k = 0; k < 4; k++) { const f = k / 4, p = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, q = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f; x.beginPath(); x.moveTo(p - w * 0.4, q); x.lineTo(p, q - w * 0.3); x.lineTo(p + w * 0.4, q); x.stroke(); }
    }
  },
  baobab(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98], main = walk(r, foot, (r() - 0.5) * 0.3, 4, S * 0.08, 0.3);
    twig(x, main.pts, S * 0.035, S * 0.022, 115);
    const e = main.pts[main.pts.length - 1], n = 4 + Math.floor(r() * 2), H = [];
    for (let k = 0; k < n; k++) H.push(main.a + (k / (n - 1) - 0.5) * 2.6 + (r() - 0.5) * 0.3);
    for (const a of shuffle(r, H)) {
      const st = S * (0.13 + 0.07 * r()), [dx, dy] = dir(a), q = [e[0] + dx * st, e[1] + dy * st], m = 5 + Math.floor(r() * 3);
      twig(x, [e, q], S * 0.007, S * 0.005, 130);
      for (let j = 0; j < m; j++) { const b = a + (j / (m - 1) - 0.5) * 2.2, mid = 1 - Math.abs(j / (m - 1) - 0.5) * 0.7; leaf(x, r, 'leaflet', q[0], q[1], b, S * 0.21 * mid * (0.9 + 0.2 * r()), 155 + 80 * r(), 'mid', 0.22); }
    }
  },
  acacia(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98], pts = [foot.slice()];
    let a = (r() - 0.5) * 0.2;
    for (let i = 0; i < 6; i++) { a += (i % 2 ? 0.35 : -0.35); const [dx, dy] = dir(a), q = pts[pts.length - 1]; pts.push([q[0] + dx * S * 0.14, q[1] + dy * S * 0.14]); }
    const leaves = [];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i], up = Math.atan2(p[0] - pts[i - 1][0], -(p[1] - pts[i - 1][1]));
      for (const sd of [-1, 1]) if (r() < 0.85) leaves.push([p, up + sd * (0.9 + 0.5 * r())]);
    }
    for (const [p, a0] of leaves) {
      const L = S * (0.13 + 0.06 * r()), [dx, dy] = dir(a0), e = [p[0] + dx * L, p[1] + dy * L];
      twig(x, [p, e], S * 0.004, S * 0.003, 130);
      const pairs = 3 + Math.floor(r() * 3);
      for (let k = 1; k <= pairs; k++) {
        const f = 0.2 + 0.8 * (k / pairs), c = [p[0] + dx * L * f, p[1] + dy * L * f];
        for (const sd of [-1, 1]) {
          const b = a0 + sd * (0.9 + 0.2 * r()), pl = S * (0.05 + 0.02 * r()), [bx, by] = dir(b);
          x.strokeStyle = grey(140); x.lineWidth = S * 0.0025; x.beginPath(); x.moveTo(c[0], c[1]); x.lineTo(c[0] + bx * pl, c[1] + by * pl); x.stroke();
          for (let j = 1; j <= 15; j++) {
            const g = j / 15.5, q = [c[0] + bx * pl * g, c[1] + by * pl * g];
            for (const s2 of [-1, 1]) { const [lx, ly] = dir(b + s2 * 1.25); x.fillStyle = grey(165 + 70 * r()); x.beginPath(); x.ellipse(q[0] + lx * S * 0.006, q[1] + ly * S * 0.006, S * 0.0065, S * 0.0022, b + s2 * 1.25 + Math.PI / 2, 0, TAU); x.fill(); }
          }
        }
      }
    }
    twig(x, pts, S * 0.016, S * 0.01, 75);
    for (let i = 1; i < pts.length; i++) for (const sd of [-1, 1]) { // (the paired thorns, long, straight and white)
      const p = pts[i], up = Math.atan2(p[0] - pts[i - 1][0], -(p[1] - pts[i - 1][1])), [tx, ty] = dir(up + sd * (0.55 + 0.25 * r())), l = S * (0.08 + 0.05 * r());
      twig(x, [p, [p[0] + tx * l, p[1] + ty * l]], S * 0.009, S * 0.002, 252);
    }
  },
  wisteria(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98], n = 3 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) {
      const a0 = (k / Math.max(1, n - 1) - 0.5) * 1.3 + (r() - 0.5) * 0.3, t = walk(r, foot, a0, 12, S * (0.05 + 0.01 * r()), 0.06, a0 > 0 ? 0.045 : -0.045);
      twig(x, t.pts, S * 0.008, S * 0.004, 140);
      const m = 6 + Math.floor(r() * 2);
      for (let j = 1; j <= m; j++) {
        const i = Math.round(2 + (j / m) * 9), p = t.pts[i], q = t.pts[i - 1], up = Math.atan2(p[0] - q[0], -(p[1] - q[1])), mid = 1 - Math.abs(j / m - 0.55) * 0.6;
        for (const sd of [-1, 1]) leaf(x, r, 'leaflet', p[0], p[1], up + sd * (0.8 + 0.2 * r()), S * 0.13 * mid * (0.9 + 0.2 * r()), 160 + 80 * r(), 'mid', 0.24);
      }
      const e = t.pts[t.pts.length - 1];
      leaf(x, r, 'leaflet', e[0], e[1], t.a, S * 0.13, 175 + 60 * r(), 'mid', 0.24);
    }
  },
  bamboo(x, ox, oy, S, r) {
    const foot = [ox + S * 0.5, oy + S * 0.98], sd = r() < 0.5 ? -1 : 1, t = walk(r, foot, sd * (0.15 + 0.15 * r()), 8, S * 0.075, 0.2);
    twig(x, t.pts, S * 0.012, S * 0.007, 125);
    const L = [];
    for (const i of [3, 5, 8]) {
      const p = t.pts[i], m = 3 + Math.floor(r() * 3), side = i === 8 ? sd : (i === 5 ? -sd : sd);
      for (let j = 0; j < m; j++) L.push([p, side * (1.2 + (j / Math.max(1, m - 1)) * 1.4) + (r() - 0.5) * 0.25, S * (0.32 + 0.12 * r())]);
    }
    shuffle(r, L).forEach(([p, a, len]) => { const [dx, dy] = dir(a), q = [p[0] + dx * S * 0.02, p[1] + dy * S * 0.02]; twig(x, [p, q], S * 0.005, S * 0.004, 125); leaf(x, r, 'blade', q[0], q[1], a, len, 155 + 85 * r(), 'lines'); });
  },
};

/** Paint four sprays of a kind into an atlas (2 x 2 cells), each kept inside its own cell. */
export function paintSprays(kind, r) {
  return (x, S) => {
    for (let c = 0; c < 4; c++) {
      const ox = (c % 2) * S / 2, oy = Math.floor(c / 2) * S / 2;
      x.save(); x.beginPath(); x.rect(ox, oy, S / 2, S / 2); x.clip();
      SPRAY[kind](x, ox, oy, S / 2, r);
      x.restore();
    }
  };
}
