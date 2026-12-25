// A lake's ice, drawn in code: the white cracks where its plates meet, great ones and finer ones across them, on a tile 52 m wide that repeats without a seam.
// (Worked out for every dot of the lake at first, 2026-12-25: a sixth of the frame on Ultra with a frozen lake in view. A picture is one look-up, and its own
// smaller copies keep the far cracks from flickering.) Made once, when the first ice comes into sight (1024 px).
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';

const N = 1024;
/** How wide the tile lies on the ice (m). */
export const ICE_TILE = 52;
let tex = null;
export function iceTexture() {
  if (tex) return tex;
  const R = mulberry32(90417), c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = g.lineJoin = 'round';
  // a little sideways push for every spot of the tile, so that the cracks are not ruled lines (sines that fit the tile)
  const W = [2, 3, 5, 7, 11].map((n) => [n, R() * 6.28, R() * 6.28, [1, 2, 3][R() * 3 | 0], 5 / n]), K = Math.PI * 2 / N;
  const push = (x, y) => { let a = 0, b = 0; for (const [n, p, q, m, s] of W) { a += Math.sin(y * K * n + x * K * m + p) * s; b += Math.sin(x * K * n - y * K * m + q) * s; } return [x + a * 3, y + b * 3]; };
  // the plates: each is what lies nearest to one point of a scattered grid, cut out by the lines half way to its neighbours
  const plates = (per, draw) => {
    const s = N / per, at = []; for (let i = 0; i < per * per; i++) at.push([R(), R()]);
    const site = (i, j) => { const a = at[((j % per) + per) % per * per + ((i % per) + per) % per]; return [(i + 0.5 + (a[0] - 0.5) * 0.9) * s, (j + 0.5 + (a[1] - 0.5) * 0.9) * s]; };
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
      const [x, y] = site(i, j); let poly = [[x - 3 * s, y - 3 * s], [x + 3 * s, y - 3 * s], [x + 3 * s, y + 3 * s], [x - 3 * s, y + 3 * s]];
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        if (!a && !b) continue;
        const [u, v] = site(i + a, j + b), dx = u - x, dy = v - y, m = (u * u + v * v - x * x - y * y) / 2, side = (p) => p[0] * dx + p[1] * dy - m, out = [];
        poly.forEach((p, k) => { const q = poly[(k + 1) % poly.length], sp = side(p), sq = side(q); if (sp <= 0) out.push(p); if (sp * sq < 0) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
        poly = out;
      }
      poly.forEach((p, k) => { const q = poly[(k + 1) % poly.length]; if (p[0] + p[1] * 1.0001 < q[0] + q[1] * 1.0001) draw(p, q); }); // (each side once: its other plate has it the other way round)
    }
  };
  const line = (p, q, width, alpha) => {
    const n = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 14)), pts = []; for (let k = 0; k <= n; k++) pts.push(push(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n));
    g.lineWidth = width; g.strokeStyle = `rgba(255,255,255,${alpha})`;
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (pts.every(([a, b]) => a + ox < -9 || a + ox > N + 9 || b + oy < -9 || b + oy > N + 9)) continue; g.beginPath(); pts.forEach(([a, b], k) => (k ? g.lineTo(a + ox, b + oy) : g.moveTo(a + ox, b + oy))); g.stroke(); }
  };
  plates(20, (p, q) => { if (R() < 0.8) line(p, q, 1.5, 0.28 + 0.34 * R()); });
  plates(5, (p, q) => { line(p, q, 6, 0.16); line(p, q, 2.4, 0.85); });
  tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  return tex;
}
