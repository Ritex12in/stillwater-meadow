// The rock that is on its way: a lump the size of a mountain, pocked with craters. Made once, as a mesh round a
// ball; the grain of its stone is worked out where it is drawn. (The rock in the game's own sky is this one too: world/asteroid.js.)
import { mesh } from '../core/gl2.js';
import { NOISE3 } from '../world/globelook.js';

/** Its shape: how far out its skin lies the way `d` (about 1). */
function shaper(seed) {
  let a = seed | 0; const R = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const h = (x, y, z) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, f = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = f(x - i), v = f(y - j), w = f(z - k), m = (p, q, t) => p + (q - p) * t; return m(m(m(h(i, j, k), h(i + 1, j, k), u), m(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), m(m(h(i, j, k + 1), h(i + 1, j, k + 1), u), m(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w); };
  const pits = Array.from({ length: 70 }, (_, n) => { const z = R() * 2 - 1, g = R() * Math.PI * 2, r = Math.sqrt(1 - z * z); return { c: [r * Math.cos(g), z, r * Math.sin(g)], s: n < 5 ? 0.30 + R() * 0.18 : 0.05 + 0.16 * R() ** 2.4 }; });
  return (d) => {
    const [x, y, z] = d; let q = 1 + (noise(x * 1.3 + 9, y * 1.3, z * 1.3) - 0.5) * 0.62 + (noise(x * 2.9, y * 2.9 + 5, z * 2.9) - 0.5) * 0.26 + (1 - Math.abs(noise(x * 5.6 - 3, y * 5.6, z * 5.6) * 2 - 1)) * 0.055 + (noise(x * 13, y * 13, z * 13) - 0.5) * 0.026;
    for (const p of pits) { const g = Math.acos(Math.min(1, Math.max(-1, x * p.c[0] + y * p.c[1] + z * p.c[2]))) / p.s; if (g > 1.7) continue; const bowl = g < 1 ? (g * g - 1) * 0.42 : 0, lip = 0.13 * Math.exp(-(((g - 1.03) / 0.2) ** 2)); q += (bowl + lip) * p.s * 0.62; }
    return q;
  };
}
/** The mesh as numbers: `data`, seven to a point (its place, the way its skin faces, and how open to the light it is), and `index`. `M`: how finely it is cut. */
export function rockData(seed = 5, M = 84) {
  const shape = shaper(seed), W = M + 1, V = 6 * W * W, at = new Float32Array(V * 3), data = new Float32Array(V * 7), index = new Uint32Array(6 * M * M * 6); let k = 0, n = 0;
  const FACES = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  const spot = (F, u, v) => { const d = [0, 1, 2].map((i) => F[0][i] + F[1][i] * Math.tan(u * Math.PI / 4) + F[2][i] * Math.tan(v * Math.PI / 4)), l = Math.hypot(...d); d.forEach((q, i) => { d[i] = q / l; }); const r = shape(d); return [d[0] * r * 1.22, d[1] * r * 0.9, d[2] * r, r]; };
  FACES.forEach((F) => {
    const e = 2 / M;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const u = i / M * 2 - 1, v = j / M * 2 - 1, p = spot(F, u, v), a = spot(F, u + e, v), b = spot(F, u - e, v), c = spot(F, u, v + e), d = spot(F, u, v - e), s = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], q = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], l = Math.hypot(...q) || 1;
      const open = Math.min(1, Math.max(0.25, 0.8 + (p[3] - (a[3] + b[3] + c[3] + d[3]) / 4) * 26)); at.set(p.slice(0, 3), k * 3); data.set([p[0], p[1], p[2], q[0] / l, q[1] / l, q[2] / l, open], k * 7); k++;
    }
  });
  for (let f = 0; f < 6; f++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = f * W * W + j * W + i; index.set([a, a + 1, a + W, a + 1, a + W + 1, a + W], n); n += 6; }
  return { data, index };
}
export const rockMesh = (gl, seed, M) => { const R = rockData(seed, M); return mesh(gl, [3, 3, 1], R.data, R.index); };
export const ROCK_VERT = `#version 300 es
layout(location=0) in vec3 aAt; layout(location=1) in vec3 aOut; layout(location=2) in float aOpen; uniform vec4 uPlace; uniform mat3 uTurn; out vec3 vAt, vOut; out float vOpen;
void main() { vec3 p = uTurn * aAt; vAt = aAt; vOut = uTurn * aOut; vOpen = aOpen; float near = 1.0 / (1.0 - p.z * 0.16); gl_Position = vec4((uPlace.x + p.x * uPlace.z * near) / uPlace.w, uPlace.y + p.y * uPlace.z * near, -p.z * 0.4, 1.0); }`;
/** Its stone, at a spot `p` of it: how light it is (0..1), how rusty, and how its grain turns the way it faces (needs NOISE3). */
export const ROCK_STONE = `
float skin(vec3 p) { return fbm3(p * 9.0, 4) * 0.7 + fbm3(p * 34.0, 3) * 0.3; }
float rusty(vec3 p) { return smoothstep(0.52, 0.7, fbm3(p * 2.6 + 4.0, 4)); }
vec3 grain(vec3 p, float s) { float e = 0.012; return (vec3(skin(p + vec3(e, 0.0, 0.0)), skin(p + vec3(0.0, e, 0.0)), skin(p + vec3(0.0, 0.0, e))) - s) / e * 0.085; }`;
/** The light that comes from it: `n` the way it faces with its grain and `face` without, z toward you; `glow`: how much its rim burns (1 in the opening). */
export const ROCK_LIGHT = `
vec3 rockLight(float s, float rust, vec3 n, vec3 face, vec3 sun, float open, float glow) {
  float lit = max(dot(n, sun), 0.0) * smoothstep(-0.05, 0.22, dot(face, sun)); vec3 c = mix(vec3(0.118, 0.108, 0.102), vec3(0.235, 0.205, 0.178), smoothstep(0.35, 0.65, s)); c = mix(c, vec3(0.27, 0.150, 0.095), rust * 0.6);
  vec3 col = c * (lit * vec3(3.5, 3.2, 2.85) * (0.35 + 0.65 * open) + vec3(0.016, 0.022, 0.036) * open); float rim = pow(1.0 - max(n.z, 0.0), 3.0); col += c * vec3(1.0, 0.36, 0.14) * rim * 0.55 * smoothstep(0.1, -0.7, dot(n, sun)) * glow;
  return pow(1.0 - exp(-col * 1.25), vec3(0.4545));
}`;
export const ROCK_FRAG = `#version 300 es
precision highp float; precision highp int; in vec3 vAt, vOut; in float vOpen; out vec4 o; uniform vec3 uSun; uniform mat3 uTurn; uniform float uLight, uTime;
${NOISE3}${ROCK_STONE}${ROCK_LIGHT}
void main() { float s = skin(vAt); vec3 face = normalize(vOut), n = normalize(face - uTurn * grain(vAt, s)); o = vec4(rockLight(s, rusty(vAt), n, face, uSun, vOpen, 1.0) * uLight, 1.0); }`;
