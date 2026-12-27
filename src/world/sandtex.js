// Sand, drawn in code (the owner, 2026-12-04: "sand need a real texture"): a tile that repeats without a seam, of fine
// grains of many shades, wind ripples that wander, darker in their troughs and catching the light on their crests, and
// a scatter of small pebbles and shell bits. Its colour is a warm, middling sand; the ground tints it for the desert,
// a beach and a packed path. Made once (512 px, about 40 ms).
// In its fourth channel lies something else: how high the snow stands, for the ground's shader (world/terrain.js snowLean; it has no room for one more picture): soft hollows, long low ridges with a
// sharp edge as the wind cuts them, ripples where it has combed the snow, and smooth places between.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';

const N = 512;
/** Smooth noise that tiles over `per` cells (`down`: as many the other way). */
function tileNoise(R, per, down = per) {
  const g = new Float32Array(per * down).map(() => R());
  return (u, v) => {
    const x = u * per, y = v * down, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => g[((b % down) + down) % down * per + ((a % per) + per) % per];
    return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
  };
}
let tex = null;
export function sandTexture() {
  if (tex) return tex;
  const R = mulberry32(51217), c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const warp = tileNoise(R, 4), warp2 = tileNoise(R, 9), patch = tileNoise(R, 6), fine = tileNoise(R, 64);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    // wind ripples: bands across the tile (a whole number of them, so it tiles), bent by the warp
    const w = warp(u, v) * 2.4 + warp2(u, v) * 0.9, ph = (v * 11 + u * 3 + w) * Math.PI * 2;
    const rip = Math.sin(ph), crest = Math.pow(Math.max(0, Math.sin(ph + 0.6)), 6);
    let l = 0.92 + 0.07 * rip + 0.1 * crest + (patch(u, v) - 0.5) * 0.12 + (fine(u, v) - 0.5) * 0.08;
    // the grains: each pixel its own shade, a few dark and a few bright ones
    const gr = R();
    l *= 0.9 + gr * 0.2;
    if (gr > 0.985) l *= 1.18; else if (gr < 0.012) l *= 0.7;
    const o = (y * N + x) * 4, warm = (patch(u + 0.37, v + 0.21) - 0.5) * 0.08;
    d[o] = Math.min(255, 222 * l * (1 + warm)); d[o + 1] = Math.min(255, 190 * l); d[o + 2] = Math.min(255, 142 * l * (1 - warm)); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // pebbles and bits of shell: small, soft, a shade off the sand (drawn round the tile's edges as well, so they tile)
  for (let k = 0; k < 140; k++) {
    const x = R() * N, y = R() * N, r = 0.8 + R() * R() * 2.6, s = R(), col = s < 0.6 ? `rgba(${120 + R() * 40 | 0},${100 + R() * 30 | 0},${80 + R() * 20 | 0},0.55)` : `rgba(250,240,225,0.6)`;
    for (const [dx, dy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) { g.fillStyle = col; g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (0.6 + R() * 0.4), R() * 3, 0, Math.PI * 2); g.fill(); }
  }
  const S = mulberry32(8803), hollow = tileNoise(S, 4), long = tileNoise(S, 5, 16), longer = tileNoise(S, 3, 9), where = tileNoise(S, 5), bend = tileNoise(S, 6), all = new Uint8Array(g.getImageData(0, 0, N, N).data.buffer);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, b = bend(u, v), n = 1 - Math.abs(2 * long(u, v + 0.05 * b) - 1), m = 1 - Math.abs(2 * longer(u, v + 0.07 * b) - 1), w = where(u, v), cut = Math.max(0, Math.min(1, (w - 0.3) * 2.5));
    const rip = Math.sin((v * 46 + u * 5 + b * 3) * Math.PI * 2) * Math.max(0, Math.min(1, (0.45 - w) * 5));
    all[(y * N + x) * 4 + 3] = Math.max(0, Math.min(255, 255 * (0.08 + 0.4 * hollow(u, v) + cut * (0.2 * n * n + 0.22 * m * m) + 0.007 * rip) + (S() - 0.5) * 3));
  }
  tex = new THREE.DataTexture(all, N, N, THREE.RGBAFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
