// A planet's land from a seed, by plates: as many plates and continents as the seed gives.
import { W, H, RAD, TAU, clamp, smooth, latOf, lonOf } from './climate.mjs';
const rngOf = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function planet(seed) {
  const R = rngOf(seed * 7919 + 13), h3 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ seed * 97) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), L = (a, b, t) => a + (b - a) * t, c = (a, b, d) => h3(i + a, j + b, k + d);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w); };
  const fbm = (p, f, o = 5) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { s += a * noise(p[0] * f + 37 * k, p[1] * f - 11 * k, p[2] * f + 5 * k); t += a; a *= 0.5; f *= 2; } return s / t - 0.5; };
  const dir = () => { const z = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; };
  const plates = Array.from({ length: 7 + Math.floor(R() * 10) }, () => { const ax = dir(), sp = 0.4 + R(); return { p: dir(), w: ax.map((v) => v * sp), crust: R() < 0.55 ? 0.12 + R() * 0.2 : -0.14 }; });
  const N = W * H, crust = new Float32Array(N), push = new Float32Array(N), near = new Float32Array(N), other = new Float32Array(N), pos = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = j * W + i, a = latOf(j) * RAD, b = lonOf(i) * RAD, p = [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)]; pos.push(p);
    const q = [p[0] + 0.5 * fbm(p, 2.1), p[1] + 0.5 * fbm([p[1], p[2], p[0]], 2.1), p[2] + 0.5 * fbm([p[2], p[0], p[1]], 2.1)], l = Math.hypot(...q); q.forEach((v, k) => { q[k] = v / l; });
    let A = null, B = null, da = 9, db = 9; for (const P of plates) { const d = Math.acos(clamp(dot(q, P.p), -1, 1)); if (d < da) { db = da; B = A; da = d; A = P; } else if (d < db) { db = d; B = P; } }
    const d = (db - da) / 2 / RAD, k = smooth(0, 14, d); near[n] = d; // (degrees from the edge of the plate)
    const e = B.p.map((v, i2) => v - A.p[i2]), el = Math.hypot(...e), va = cross(A.w, p), vb = cross(B.w, p); push[n] = (dot(va, e) - dot(vb, e)) / el; // (above 0: they close)
    crust[n] = A.crust * (0.5 + 0.5 * k) + B.crust * 0.5 * (1 - k) + fbm(p, 1.7) * 0.75 + fbm(p, 6) * 0.22; other[n] = B.crust;
  }
  const share = 0.24 + R() * 0.16, order = Array.from(crust.keys()).sort((a, b) => crust[b] - crust[a]); let area = 0, all = 0, sea = 0; for (let j = 0; j < H; j++) all += Math.cos(latOf(j) * RAD) * W;
  for (const n of order) { area += Math.cos(latOf(Math.floor(n / W)) * RAD); if (area > share * all) { sea = crust[n]; break; } }
  const land = new Float32Array(N), elev = new Float32Array(N), fire = [];
  for (let n = 0; n < N; n++) {
    const c = crust[n] - sea, p = pos[n], ridge = 1 - Math.abs(fbm(p, 9, 3)) * 4, close = smooth(0.15, 1.1, push[n]), wide = other[n] > 0 ? 6 : 3.5; // (two lands meeting make broad highlands, a sea floor diving under makes a narrow range)
    let h = c > 0 ? 120 + 900 * smooth(0, 0.5, c) + 500 * fbm(p, 5) : -4200 * smooth(0, 0.16, -c) - 40;
    h += close * Math.exp(-((near[n] / wide) ** 2)) * (c > -0.05 ? 3600 * (0.55 + 0.45 * ridge) : 3900 * (ridge > 0.75 ? 1.12 : 0.5));
    if (push[n] < -0.4 && near[n] < 2 && c > 0) h -= 500; // (a rift)
    if (c > 0 && h < 20) h = 20; elev[n] = h; land[n] = h > 0 ? 1 : 0;
    if (h > 0 && close > 0.45 && near[n] < 3 && other[n] < 0 && R() < 0.05) fire.push(n);
  }
  return { land, elev, plates: plates.length, share, fire };
}
/** Pieces of land that hang together, largest first, as shares of the globe. */
export function lands(land) { const seen = new Uint8Array(W * H), out = []; for (let s = 0; s < W * H; s++) { if (!land[s] || seen[s]) continue; const st = [s]; seen[s] = 1; let a = 0; while (st.length) { const n = st.pop(), j = Math.floor(n / W), i = n % W; a += Math.cos(latOf(j) * RAD); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (j + y < 0 || j + y >= H) continue; const m = (j + y) * W + (i + x + W) % W; if (land[m] && !seen[m]) { seen[m] = 1; st.push(m); } } } out.push(a / (W * H * 2 / Math.PI)); } return out.sort((a, b) => b - a); }
