// Plants of the water's edge, made in code: reeds (long blades that stand close and bow over at their tips), bulrushes (a stalk with its brown head and a thin spike on it) and lily pads. They grow
// at every lake (world/lakelife.js says where), in the swamp and along the streams (world/undergrowth.js). Each has a full form and a cheaper one.
import * as THREE from 'three';
import { TAU, lerp, smooth, mulberry32 } from '../core/math.js';

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }, mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
const WHITE = [1, 1, 1], GREEN = rgb('#79934a'), STALK = rgb('#8f9150'), BROWN = rgb('#5f3b20'), LIGHT = rgb('#875c36'), SPIKE = rgb('#c4a45f');

/** Corners, each with the way it is lit and a colour, and the triangles between them. */
class Plant {
  constructor(seed) { this.p = []; this.n = []; this.c = []; this.i = []; this.R = mulberry32(seed); }
  r(a, b) { return a + (b - a) * this.R(); }
  v(x, y, z, n, c) { const l = Math.hypot(...n); this.p.push(x, y, z); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(...c); return this.p.length / 3 - 1; }
  /**
   * A blade out of (`x`, `z`), `h` long and `w` wide, going out by `out` toward `a`, its tip nodding by `nod` of its height: dark at its foot, where the others shade it, and yellower at its tip.
   * (It is lit as the ground it stands on, a little by its own side too, so that a bed of reeds is one green and not a heap of light and dark strips.)
   */
  blade(x, z, a, h, w, out, nod, segs, color, lum = 1) {
    const ca = Math.cos(a), sa = Math.sin(a); let last = null;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, off = out * t ** 2.2, y = h * (t - nod * t ** 4), half = (w / 2) * Math.min(1, 0.55 + t * 1.8) * Math.sqrt(1 - t ** 3), n = [ca * (0.2 + 0.5 * t), 1, sa * (0.2 + 0.5 * t)];
      const own = lum * lerp(0.46, 1.1, smooth(0, 0.6, t)), tip = [1.17, 1.07, 0.84], c = color.map((q, i) => q * own * lerp(1, tip[i], t * t)), cx = x + ca * off, cz = z + sa * off;
      const row = k < segs ? [this.v(cx - sa * half, y, cz + ca * half, n, c), this.v(cx + sa * half, y, cz - ca * half, n, c)] : [this.v(cx, y, cz, n, c)];
      if (last) { this.i.push(last[0], last[1], row[0]); if (row.length > 1) this.i.push(last[1], row[1], row[0]); }
      last = row;
    }
  }
  /** What is turned round a line that leans `lean` toward `a` by the height `h`: `rows` of [height, radius, colour], `sides` to each, coming to a point where the radius is 0. */
  turned(x, z, a, h, lean, sides, rows) {
    let last = null;
    for (const [y, r, c] of rows) {
      const cx = x + Math.cos(a) * lean * (y / h), cz = z + Math.sin(a) * lean * (y / h), ring = r ? Array.from({ length: sides }, (_, k) => { const b = (k / sides) * TAU; return this.v(cx + Math.cos(b) * r, y, cz + Math.sin(b) * r, [Math.cos(b), 0.55, Math.sin(b)], c); }) : [this.v(cx, y, cz, [0, 1, 0], c)];
      if (last) for (let k = 0; k < sides; k++) { const m = (k + 1) % sides; if (ring.length === 1) this.i.push(last[k], ring[0], last[m]); else if (last.length === 1) this.i.push(last[0], ring[k], ring[m]); else this.i.push(last[k], ring[k], last[m], last[m], ring[k], ring[m]); }
      last = ring;
    }
  }
  /** A bulrush, its stalk `h` high. */
  rush(x, z, a, h, lean, low) {
    if (low) this.blade(x, z, a, h + 0.02, 0.022, lean, 0, 1, STALK); else this.turned(x, z, a, h, lean, 3, [[0, 0.013, STALK.map((q) => q * 0.55)], [h, 0.01, STALK]]);
    this.turned(x, z, a, h, lean, low ? 4 : 6, low ? [[h - 0.01, 0.038, BROWN], [h + 0.23, 0.037, LIGHT], [h + 0.33, 0, SPIKE]] : [[h - 0.02, 0.012, BROWN], [h + 0.015, 0.036, BROWN], [h + 0.13, 0.04, mix(BROWN, LIGHT, 0.6)], [h + 0.24, 0.034, LIGHT], [h + 0.265, 0.01, SPIKE], [h + 0.43, 0, SPIKE]]);
  }
  build() {
    const g = new THREE.BufferGeometry(); for (const [k, list] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(list, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

/** A tuft of reeds about 1.5 m high, white: each takes its colour where it stands. `kind`: 0 or 1, two that differ. */
export function reedTuft(low, kind = 0) {
  const S = new Plant(0x2EED + kind * 77), n = low ? 3 : 6;
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU + S.r(-0.5, 0.5), d = S.r(0.02, 0.13), tall = k % 3 ? S.r(0.95, 1.35) : S.r(1.35, 1.62); S.blade(Math.cos(a) * d, Math.sin(a) * d, a, tall, low ? 0.062 : S.r(0.038, 0.054), S.r(0.16, 0.5) * (tall / 1.5), S.r(0.02, 0.2), low ? 2 : 4, WHITE, S.r(0.86, 1.14)); }
  return S.build();
}
/** A bulrush by itself, 1.55 m high with its spike. */
export function bulrush(low) { const S = new Plant(5); S.rush(0, 0, 0.6, 1.14, 0.03, low); return S.build(); }
/** A clump of the swamp's reeds, in their own green, with bulrushes among them. */
export function reedClump(low) {
  const S = new Plant(0x2EED), n = low ? 6 : 13;
  for (let k = 0; k < n; k++) { const a = k * 2.4 + S.r(-0.3, 0.3), d = 0.05 + 0.22 * Math.sqrt((k + 0.5) / n), h = S.r(0.75, 1.4); S.blade(Math.cos(a) * d, Math.sin(a) * d, a, h, low ? 0.06 : S.r(0.034, 0.05), S.r(0.12, 0.42), S.r(0.02, 0.2), low ? 2 : 4, GREEN, S.r(0.84, 1.14)); }
  for (let k = 0; k < (low ? 1 : 3); k++) { const a = k * 2.1 + 0.7; S.rush(Math.cos(a) * 0.12, Math.sin(a) * 0.12, a, S.r(1.0, 1.32), S.r(0.02, 0.09), low); }
  return S.build();
}
/** A lily pad, about 1.1 m across, white: round but for the cut to where its stalk is, with ribs, its rim turned up and red. It lies on y = 0. */
export function lilyPad(low) {
  const S = new Plant(9), n = low ? 9 : 16, cut = 0.42, RIM = [1.32, 0.86, 0.82], hub = S.v(0, 0.014, 0, [0, 1, 0], [1.18, 1.16, 1.0]);
  const ring = (q, y, up, color) => Array.from({ length: n + 1 }, (_, k) => { const a = cut / 2 + (k / n) * (TAU - cut), end = k === 0 || k === n, r = 0.56 * q * (1 + 0.035 * Math.sin(k * 2.4) - (end && q > 0.9 ? 0.05 : 0)), rib = k % 2 ? 0.93 : 1.09; return S.v(Math.cos(a) * r, y + (up ? 0.016 * Math.sin(k * 1.9) : 0), Math.sin(a) * r, [-Math.cos(a) * up, 1, -Math.sin(a) * up], color.map((c) => c * (up ? 1 : rib))); });
  const rows = low ? [ring(1, 0.022, 0.12, [1.06, 0.98, 0.92])] : [ring(0.55, 0.013, 0, WHITE), ring(0.9, 0.018, 0, [0.98, 1, 0.96]), ring(1, 0.05, 0.5, RIM)];
  for (let k = 0; k < n; k++) { S.i.push(hub, rows[0][k + 1], rows[0][k]); for (let j = 1; j < rows.length; j++) S.i.push(rows[j - 1][k], rows[j - 1][k + 1], rows[j][k], rows[j - 1][k + 1], rows[j][k + 1], rows[j][k]); }
  return S.build();
}
