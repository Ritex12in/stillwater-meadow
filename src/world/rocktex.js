// Rock, drawn in code: a tile that repeats without a seam, of a weathered mountain face seen from the front. Slabs of all sizes lean out of it one over
// another, each a flat facet of its own shade: its top edge catches the light, its foot lies in shade; clefts between them, streaks down them, grain.
// The ground lays it on from above and from the sides (world/terrain.js), so its up is the hill's up. Made once (512 px, about 0.1 s).
// (Before, the ground wore nature/rocks.png, the picture the small rock models are cut from: patches of moss and stone lying anyhow.)
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';

const N = 512, NN = N * N;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, wrap = (i) => i & (N - 1);
/** Smooth noise (0 to 1, less a half) over the whole tile, `per` by `per2` cells, joining at the edges. */
function field(R, per, per2 = per) {
  const g = new Float32Array(per * per2).map(() => R() - 0.5), out = new Float32Array(NN), i0 = new Uint16Array(N), i1 = new Uint16Array(N), f = new Float32Array(N);
  for (let x = 0; x < N; x++) { const a = x / N * per, i = Math.floor(a), t = a - i; i0[x] = i; i1[x] = (i + 1) % per; f[x] = t * t * (3 - 2 * t); }
  for (let y = 0; y < N; y++) {
    const b = y / N * per2, j = Math.floor(b), t = b - j, s = t * t * (3 - 2 * t), r0 = j * per, r1 = (j + 1) % per2 * per;
    for (let x = 0; x < N; x++) { const p = g[r0 + i0[x]], q = g[r1 + i0[x]], top = p + (g[r0 + i1[x]] - p) * f[x]; out[y * N + x] = top + (q + (g[r1 + i1[x]] - q) * f[x] - top) * s; }
  }
  return out;
}
/** A picture smoothed over 2r + 1 dots both ways, round the tile's edges. */
function blurred(h, r) {
  let a = h;
  for (const [step, line] of [[1, N], [N, 1]]) {
    const o = new Float32Array(NN), w = 1 / (2 * r + 1);
    for (let j = 0; j < N; j++) {
      const at = j * line; let s = 0;
      for (let k = -r; k <= r; k++) s += a[at + wrap(k) * step];
      for (let i = 0; i < N; i++) { o[at + i * step] = s * w; s += a[at + wrap(i + r + 1) * step] - a[at + wrap(i - r) * step]; }
    }
    a = o;
  }
  return a;
}
/** The tile's dots, N by N, four numbers each. (The fourth: how far the stone stands out there, for the edge of grass and snow lying on it.) */
export function rockPixels() {
  const R = mulberry32(33), h = new Float32Array(NN).fill(-9), own = new Float32Array(NN), d = new Uint8Array(NN * 4);
  const bx = field(R, 5), by = field(R, 6), b2 = field(R, 17), b3 = field(R, 15);
  for (let k = 0; k < NN; k++) { bx[k] = bx[k] * 0.05 + b2[k] * 0.013; by[k] = by[k] * 0.05 + b3[k] * 0.013; }
  // the slabs, the big ones first: how far each stands out, how it leans, and its steep sides
  const slabs = (n, a0, a1, b0, b1, turn, out0, out1, leanX, leanY) => {
    for (; n > 0; n--) {
      const X = R() * N | 0, Y = R() * N | 0, a = a0 + R() * a1, b = b0 + R() * b1, t = (R() - 0.5) * turn, base = out0 + R() * out1, gx = (R() - 0.5) * leanX, gy = (R() - 0.68) * leanY, shade = R();
      const c = Math.cos(t), s = Math.sin(t), rx = Math.ceil((a * c + b * Math.abs(s) + 0.07) * N), ry = Math.ceil((b * c + a * Math.abs(s) + 0.07) * N);
      for (let j = -ry; j <= ry; j++) {
        const row = wrap(Y + j) * N;
        for (let i = -rx; i <= rx; i++) {
          const k = row + wrap(X + i), dx = i / N + bx[k], dy = j / N + by[k], q = c * dy - s * dx, over = Math.max(Math.abs(c * dx + s * dy + q * 0.18) - a, Math.abs(q) - b, 0), v = base + gx * dx + gy * dy - over * 1.5;
          if (v > h[k]) { h[k] = v; own[k] = shade; }
        }
      }
    }
  };
  slabs(44, 0.07, 0.075, 0.09, 0.1, 0.75, 0, 0.05, 0.62, 0.56); slabs(90, 0.03, 0.055, 0.045, 0.075, 0.9, 0.01, 0.055, 0.66, 0.6); slabs(120, 0.012, 0.026, 0.016, 0.034, 1.3, 0.02, 0.045, 0.9, 0.8);
  const wide = blurred(blurred(h, 14), 14), soft = blurred(h, 1), hue = field(R, 5), wear = field(R, 8), patch = field(R, 3), fine = field(R, 128), streak = field(R, 40, 5), grit = field(R, 60);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // (v runs up the face: the picture's first row is its foot, as the graphics card has it)
    const k = y * N + x, gx = (soft[y * N + wrap(x + 1)] - soft[y * N + wrap(x - 1)]) * N / 2, gy = (soft[wrap(y + 1) * N + x] - soft[wrap(y - 1) * N + x]) * N / 2;
    const lit = (gx * 0.38 - gy * 0.72 + 0.58) / Math.sqrt(gx * gx + gy * gy + 1), deep = h[k] - wide[k];
    let l = (0.28 + 0.52 * smooth(-0.45, 1.1, lit) + (own[k] - 0.5) * 0.13) * (1 + Math.max(-0.3, Math.min(0.14, deep * 6))); // (in the clefts between slabs it is dark)
    l += streak[k] * 0.08 + wear[k] * 0.1 + patch[k] * 0.08 + fine[k] * 0.05 + grit[k] * 0.04;
    // grey stone, warm in the light and toward violet in the shade
    const t = hue[k] * 1.2 + (own[k] - 0.5) * 0.7, m = smooth(0.25, 0.8, l), o = k * 4, L = 255 * Math.min(1, Math.max(0, l));
    d[o] = Math.min(255, L * (0.93 + 0.1 * m + 0.035 * t)); d[o + 1] = L * (0.925 + 0.06 * m + 0.01 * t); d[o + 2] = Math.min(255, L * (1.02 - 0.09 * m - 0.045 * t));
    d[o + 3] = 255 * Math.min(1, Math.max(0, 0.5 + deep * 5 + (lit - 0.6) * 0.25));
  }
  return d;
}
let tex = null;
/** The picture, made the first time it is asked for. */
export function rockTexture() {
  if (tex) return tex;
  tex = new THREE.DataTexture(rockPixels(), N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}
