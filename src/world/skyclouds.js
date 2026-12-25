// Clouds drawn in the sky dome itself (world/sky.js): fair-weather cumulus that thicken toward an
// overcast as the weather turns. Two ways, by the graphics setting (systems/quality.js, Clouds):
//  - painted: one layer of cloud a kilometre and a half up, read from a noise texture and shaded
//    by how much cloud lies toward the sun from each point (a few texture reads a pixel: for weak cards);
//  - volumetric: a slab of air from 1.1 to 2.4 km up marched through in steps, each step's light
//    found by a short march toward the sun, so the clouds have lit tops, grey bellies and a silver
//    edge round the sun (24 or 40 steps: for good cards; slow on weak ones, which Auto steps down from).
// Either way the clouds wrap round the world as you travel (they are fixed to the land, drifting
// on the wind), fade into the haze toward the horizon, and hide the stars, sun and moon behind them.
// One 64³ noise texture, tiling, baked once when clouds are first asked for (a tenth of a second).
// Where the card has no WebGL 2 (no 3D textures), the old painted puffs (world/ambient.js) stay.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';
import { WIND_DIR } from '../core/materials.js';

export const cloudU = {
  cNoise: { value: null },
  cCam: { value: new THREE.Vector3() },   // the camera, in metres (the clouds stay put over the land)
  cOff: { value: new THREE.Vector2() },   // how far the wind has carried them, in metres
  cCover: { value: 0.3 },                 // 0 a few small clouds … 1 overcast
  cLit: { value: new THREE.Color('#ffffff') },   // a cloud's sunlit side
  cShade: { value: new THREE.Color('#8fa3c0') }, // its shaded side (the sky's light)
};

/** GLSL: the clouds' shapes, for whoever draws them (the sky, the water that mirrors them): `cDens` in the slab, `cFlat` of the painted layer. */
const SHAPE_GLSL = `
#if CLOUDS > 0
precision highp sampler3D;
uniform sampler3D cNoise; uniform vec3 cCam; uniform vec2 cOff; uniform float cCover; uniform vec3 cLit; uniform vec3 cShade;
const float CB = 1100.0, CT = 2400.0, TILE = 7000.0, FINE = 1300.0;
float cThresh() { return mix(0.62, 0.0, cCover); } // (all cloud at 1: an overcast)
float cHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
#endif
#if CLOUDS >= 2
// how much cloud at a point: the big shapes, cut away above (rounded tops) and below (flat bellies), the edges frayed
float cDens(vec3 p, bool fine) {
  float hf = clamp((p.y - CB) / (CT - CB), 0.0, 1.0);
  vec3 q = vec3(p.x + cOff.x, p.y * 1.6, p.z + cOff.y);
  float b = textureLod(cNoise, q / TILE, 0.0).r;
  float shape = smoothstep(0.0, 0.07, hf) * smoothstep(1.0, 0.55, hf);
  float d = (b * shape - cThresh() - hf * 0.18) / (1.0 - cThresh());
  if (fine && d > 0.0) d -= textureLod(cNoise, q / FINE, 0.0).g * 0.4 * (1.0 - d);
  return clamp(d, 0.0, 1.0);
}
#elif CLOUDS == 1
float cFlat(vec2 xz) {
  float b = textureLod(cNoise, vec3(xz / TILE, 0.37), 0.0).r;
  return clamp((b - cThresh()) / (1.0 - cThresh()), 0.0, 1.0);
}
#endif
`;
/** GLSL for the sky's fragment shader: `vec4 skyClouds(vec3 d, vec3 sunD, vec3 hz)`: colour (premultiplied) and cover. */
export const CLOUD_GLSL = SHAPE_GLSL + `
#if CLOUDS >= 2
float cHG(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
vec4 skyClouds(vec3 d, vec3 sunD, vec3 hz) {
  if (d.y < 0.012) return vec4(0.0);
  float t0 = max((CB - cCam.y) / d.y, 0.0), t1 = (CT - cCam.y) / d.y;
  t1 = min(t1, t0 + 9000.0);
  float dt = (t1 - t0) / float(CSTEPS), t = t0 + dt * cHash(gl_FragCoord.xy);
  float T = 1.0; vec3 col = vec3(0.0);
  float cs = dot(d, sunD), phase = 0.7 + 0.45 * mix(cHG(cs, 0.45), cHG(cs, -0.2), 0.5);
  vec3 sunL = normalize(sunD + vec3(0.0, 0.25, 0.0));
  for (int i = 0; i < CSTEPS; i++) {
    vec3 p = cCam + d * t;
    float k = cDens(p, true);
    if (k > 0.004) {
      float ld = 0.0;
      for (int j = 0; j < CLSTEPS; j++) ld += cDens(p + sunL * (90.0 + float(j) * 260.0), false);
      // light through the cloud toward the sun: Beer's law, with light scattered many times kept softer (no black bellies)
      float tau = ld * 2.6 * 4.0 / float(CLSTEPS), light = max(exp(-tau), exp(-tau * 0.25) * 0.55), powder = 1.0 - exp(-k * 5.0);
      float hf = clamp((p.y - CB) / (CT - CB), 0.0, 1.0);
      vec3 c = cShade * mix(0.8, 1.12, hf) + cLit * light * mix(0.75, 1.0, powder) * phase * 1.2;
      c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.3) * 1.2; // (a soft shoulder: the rim by a low sun glows, not a white blot)
      float a = 1.0 - exp(-k * dt * 0.012);
      col += T * a * c; T *= 1.0 - a;
      if (T < 0.03) break;
    }
    t += dt;
  }
  // far clouds melt into the haze, and thin out toward the horizon
  float fade = exp(-max(t0 - 1500.0, 0.0) / 16000.0) * smoothstep(0.012, 0.06, d.y);
  float cover = (1.0 - T) * fade;
  col = mix(hz * (1.0 - T), col, fade) * fade;
  return vec4(col, cover);
}
#elif CLOUDS == 1
vec4 skyClouds(vec3 d, vec3 sunD, vec3 hz) {
  if (d.y < 0.012) return vec4(0.0);
  float t0 = (CB + 500.0 - cCam.y) / d.y;
  vec2 xz = cCam.xz + d.xz * t0 + cOff;
  float k = cFlat(xz);
  k = clamp(k - textureLod(cNoise, vec3(xz / FINE, 0.71), 0.0).g * 0.3 * (1.0 - k), 0.0, 1.0);
  if (k <= 0.0) return vec4(0.0);
  // lit where there is less cloud toward the sun than here; the thick middles grey
  vec2 s = normalize(sunD.xz + vec2(1e-4));
  float toward = cFlat(xz + s * 380.0), lit = clamp(1.05 - (toward - k * 0.4) * 1.3, 0.3, 1.0);
  float cs = dot(d, sunD), rim = pow(max(cs, 0.0), 8.0) * (1.0 - k) * 1.2;
  vec3 c = mix(cShade * 0.95, cLit, lit * (1.0 - smoothstep(0.35, 1.0, k) * 0.35)) + cLit * rim;
  float fade = exp(-max(t0 - 1500.0, 0.0) / 16000.0) * smoothstep(0.012, 0.06, d.y);
  float a = smoothstep(0.0, 0.28, k) * fade;
  return vec4(mix(hz, c, fade) * a, a);
}
#endif
`;
/** GLSL for the water's shaders (world/water.js): the same clouds as a lake mirrors them, `vec4 mirrorClouds(vec3 d, vec3 sunD, vec3 hz)`. The slab in MSTEPS thick
 * steps, each lit by one look toward the sun, their bellies paler than the sky's own: a lake shows a cloud from the side. */
export const CLOUD_MIRROR_GLSL = SHAPE_GLSL + `
#if CLOUDS > 0
vec4 mirrorClouds(vec3 d, vec3 sunD, vec3 hz) {
  if (d.y < 0.02) return vec4(0.0);
  #if CLOUDS >= 2
  float t0 = max((CB - cCam.y) / d.y, 0.0), t1 = min((CT - cCam.y) / d.y, t0 + 9000.0), dt = (t1 - t0) / float(MSTEPS), t = t0 + dt * 0.4, T = 1.0;
  vec3 col = vec3(0.0), sunL = normalize(sunD + vec3(0.0, 0.25, 0.0));
  for (int i = 0; i < MSTEPS; i++) {
    vec3 p = cCam + d * t; float k = cDens(p, true); k *= smoothstep(0.0, 0.3, k); // (frayed as the sky's own: a cloud's smooth side draws a ruler-straight line down a lake)
    if (k > 0.004) {
      float tau = cDens(p + sunL * 300.0, false) * 4.5, light = max(exp(-tau), exp(-tau * 0.25) * 0.55);
      vec3 c = cShade * mix(1.0, 1.25, clamp((p.y - CB) / (CT - CB), 0.0, 1.0)) + cLit * light * 1.2;
      float a = 1.0 - exp(-k * dt * 0.012);
      col += T * a * c / (1.0 + max(max(c.r, c.g), c.b) * 0.3) * 1.2; T *= 1.0 - a;
    }
    t += dt;
  }
  #else
  float t0 = (CB + 500.0 - cCam.y) / d.y; vec2 xz = cCam.xz + d.xz * t0 + cOff;
  float k = cFlat(xz); k = smoothstep(0.0, 0.28, k - 0.15 * (1.0 - k));
  float toward = cFlat(xz + normalize(sunD.xz + vec2(1e-4)) * 380.0), T = 1.0 - k;
  vec3 col = mix(cShade * 0.95, cLit, clamp(1.05 - toward * 0.9, 0.3, 1.0)) * k;
  #endif
  float fade = exp(-max(t0 - 1500.0, 0.0) / 16000.0) * smoothstep(0.02, 0.09, d.y);
  return vec4(mix(hz * (1.0 - T), col, fade) * fade, (1.0 - T) * fade);
}
#endif
`;

// the noise: red, billowy cells (value noise carved by cells) for the shapes; green, finer cells for the frayed edges
let baked = null;
function bake() {
  const N = 64, data = new Uint8Array(N * N * N * 4), R = mulberry32(90210);
  const lattice = (P) => { const a = new Float32Array(P * P * P); for (let i = 0; i < a.length; i++) a[i] = R(); return a; };
  const points = (C) => { const a = new Float32Array(C * C * C * 3); for (let i = 0; i < a.length; i++) a[i] = R(); return a; };
  const V = [4, 8, 16].map((P) => ({ P, a: lattice(P) })), W = [4, 8, 16, 32].map((C) => ({ C, a: points(C) }));
  const sm = (t) => t * t * (3 - 2 * t);
  const value = ({ P, a }, x, y, z) => {
    const fx = x * P, fy = y * P, fz = z * P, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), tx = sm(fx - ix), ty = sm(fy - iy), tz = sm(fz - iz);
    const at = (i, j, k) => a[((i % P) * P + (j % P)) * P + (k % P)];
    const l = (j, k) => at(ix, j, k) + (at(ix + 1, j, k) - at(ix, j, k)) * tx;
    const p = (k) => l(iy, k) + (l(iy + 1, k) - l(iy, k)) * ty;
    return p(iz) + (p(iz + 1) - p(iz)) * tz;
  };
  const worley = ({ C, a }, x, y, z) => {
    const fx = x * C, fy = y * C, fz = z * C, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    let best = 9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const cx = ix + i, cy = iy + j, cz = iz + k, o = ((((cx % C) + C) % C) * C + (((cy % C) + C) % C)) * C + (((cz % C) + C) % C);
      const dx = cx + a[o * 3] - fx, dy = cy + a[o * 3 + 1] - fy, dz = cz + a[o * 3 + 2] - fz, dd = dx * dx + dy * dy + dz * dz;
      if (dd < best) best = dd;
    }
    return Math.min(1, Math.sqrt(best));
  };
  const r = new Float32Array(N * N * N), g = new Float32Array(N * N * N);
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
    const u = x / N, v = y / N, w = z / N;
    const base = value(V[0], u, v, w) * 0.55 + value(V[1], u, v, w) * 0.3 + value(V[2], u, v, w) * 0.15;
    const cells = 1 - (worley(W[0], u, v, w) * 0.625 + worley(W[1], u, v, w) * 0.25 + worley(W[2], u, v, w) * 0.125);
    r[o] = Math.max(0, (base - (1 - cells)) / Math.max(cells, 0.05)) * 0.6 + cells * 0.4;
    g[o] = 1 - (worley(W[1], u, v, w) * 0.5 + worley(W[2], u, v, w) * 0.3 + worley(W[3], u, v, w) * 0.2);
  }
  const span = (a) => { let lo = 1e9, hi = -1e9; for (const x of a) { if (x < lo) lo = x; if (x > hi) hi = x; } return [lo, hi - lo || 1]; };
  const [rl, rs] = span(r), [gl, gs] = span(g);
  for (let i = 0; i < r.length; i++) { data[i * 4] = Math.round(((r[i] - rl) / rs) * 255); data[i * 4 + 1] = Math.round(((g[i] - gl) / gs) * 255); data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture3D(data, N, N, N);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.generateMipmaps = false; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return tex;
}
/** The noise texture (baked on first call). */
export function cloudNoise() { if (!baked) baked = bake(); return baked; }

/** Once a frame: follow the camera, drift on the wind, thicken with the weather, take the sky's light. */
export function updateSkyClouds(dt, camPos, wind, cover, lit, top, horizon) {
  const U = cloudU;
  U.cCam.value.copy(camPos);
  const gone = dt * (4 + wind * 14); U.cOff.value.x -= WIND_DIR[0] * gone; U.cOff.value.y -= WIND_DIR[1] * gone; // (with the one wind, as the grass bends; until 2026-12-25 they went against it)
  U.cCover.value += (cover - U.cCover.value) * Math.min(1, dt * 0.5);
  U.cLit.value.copy(lit);
  U.cShade.value.copy(top).lerp(horizon, 0.6).multiplyScalar(0.8 - 0.25 * U.cCover.value * U.cCover.value); // (heavier bellies as it clouds over)
}
