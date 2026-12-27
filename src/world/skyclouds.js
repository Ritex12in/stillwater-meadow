// Clouds drawn in the sky dome itself (world/sky.js): fair-weather clouds, of each country's own kind (main.js CLOUDS: a low
// lid over the heath, lenses over the snow, a few high streaks over the desert), that thicken toward an
// overcast as the weather turns. Two ways, by the graphics setting (systems/quality.js, Clouds):
//  - painted: one layer of cloud a kilometre and a half up, read from a noise texture and shaded
//    by how much cloud lies toward the sun from each point (a few texture reads a pixel: for weak cards);
//  - volumetric: a slab of air (over the meadow from 1.1 to 2.1 km up) marched through in steps, each step's light
//    found by a short march toward the sun, so the clouds have lit tops, grey bellies and a silver
//    edge round the sun (some 24 or 40 steps: for good cards; slow on weak ones, which Auto steps down from). They are worked out ahead of
//    each frame on a picture half as wide and half as high, which the dome lays over its blue (world/sky.js drawSkyClouds).
// Either way the clouds wrap round the world as you travel (they are fixed to the land, drifting
// on the wind), fade into the haze toward the horizon, and hide the stars, sun and moon behind them.
// One 64³ noise texture, tiling, baked once when clouds are first asked for (a tenth of a second).
// Where the card has no WebGL 2 (no 3D textures), the old painted puffs (world/ambient.js) stay.
import * as THREE from 'three';
import { mulberry32, smooth } from '../core/math.js';
import { WIND_DIR } from '../core/materials.js';

export const cloudU = {
  cNoise: { value: null },
  cCam: { value: new THREE.Vector3() },   // the camera, in metres (the clouds stay put over the land)
  cMap: { value: new THREE.Vector4(1, 0, 0, 1) }, // from the land to the clouds' pattern (two rows): smaller or bigger clouds, drawn out along the wind or across it, by country
  cOff: { value: new THREE.Vector2() },   // and how far that pattern is moved: the wind's doing
  cKind: { value: new THREE.Vector3(1100, 2400, 0.4) }, // how high their bellies and their tops are, in metres, and how frayed their edges: by country
  cCover: { value: 0.3 },                 // 0 a few small clouds … 1 a sky full of them, with gaps … 1.3 a closed lid
  cLean: { value: new THREE.Vector2() },  // how much more of the sky is covered for each metre toward +x and +z: a bank of cloud is seen to come, and to go (systems/weather.js)
  cLit: { value: new THREE.Color('#ffffff') },   // a cloud's sunlit side
  cShade: { value: new THREE.Color('#8fa3c0') }, // its shaded side (the sky's light)
  cMist: { value: 0 },                    // how thick the fog is that you stand in: it hides the sky too, all of it low down (systems/weather.js)
};
/** How hard it rains (0..1; systems/weather.js): rain falls from a shut sky, not out of the blue. */
export const rainLid = { value: 0 };

/** GLSL: the clouds' shapes, for whoever draws them (the sky, the water that mirrors them): `cDens` in the slab, `cFlat` of the painted layer. */
const SHAPE_GLSL = `
#if CLOUDS > 0
precision highp sampler3D;
uniform sampler3D cNoise; uniform vec3 cCam; uniform vec4 cMap; uniform vec2 cOff; uniform vec3 cKind; uniform float cCover; uniform vec2 cLean; uniform vec3 cLit; uniform vec3 cShade;
const float TILE = 7000.0, FINE = 1300.0;
vec2 cTurn(vec2 v) { return vec2(dot(cMap.xy, v), dot(cMap.zw, v)); }
vec2 cAt(vec2 p) { return cTurn(p) + cOff; } // (a place on the land, in the clouds' pattern)
float cUp(float y) { return clamp((y - cKind.x) / (cKind.y - cKind.x), 0.0, 1.0); } // (how far up the layer)
float cMore = 0.0; // (how much more cover than overhead there is where one is just looking)
void cOver(vec2 p) { cMore = clamp(dot(cLean, p - cCam.xz), -0.7, 0.7); }
float cThresh() { return mix(0.62, 0.0, clamp(cCover + cMore, 0.0, 1.3)); }
float cNear = 0.0; // (how near a cloud is to the last point looked at, as the big shapes have it: under 0 outside one)
float cGrain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); } // (neighbouring pixels start as far apart as can be: with chance numbers a cloud's edge looked like sand)
#endif
#if CLOUDS >= 2
// how deep in a cloud a point lies, under 0 outside: the big shapes, cut away above (rounded tops) and below (flat bellies), the edges frayed
float cDeep(vec2 at, float y, bool fine) {
  float hf = cUp(y);
  vec3 q = vec3(at.x, y * 1.6, at.y);
  float b = textureLod(cNoise, q / TILE, 0.0).r, th = cThresh();
  float shape = smoothstep(0.0, 0.07, hf) * smoothstep(1.0, 0.55, hf);
  cNear = b - th - hf * 0.18;
  float d = (b * shape - th - hf * 0.18) / (1.0 - th);
  if (fine && d > 0.0) d -= textureLod(cNoise, q / FINE, 0.0).g * cKind.z * (1.0 - d);
  return min(d, 1.0);
}
float cDensAt(vec2 at, float y, bool fine) { return max(cDeep(at, y, fine), 0.0); } // (how much cloud there is at it)
float cDens(vec3 p, bool fine) { cOver(p.xz); return cDensAt(cAt(p.xz), p.y, fine); }
#elif CLOUDS == 1
float cFlat(vec2 xz) {
  float b = textureLod(cNoise, vec3(xz / TILE, 0.37), 0.0).r;
  return clamp((b - cThresh()) / (1.0 - cThresh()), 0.0, 1.0);
}
#endif
`;
/** GLSL for the sky's fragment shader: `vec4 skyClouds(vec3 d, vec3 sunD, vec3 hz)`: colour (premultiplied) and cover. */
export const CLOUD_GLSL = SHAPE_GLSL + `
uniform float cMist;
// the fog between you and the sky (h: how high over the horizon; hz: the haze's own colour): a thin layer, seen through overhead, but not aslant
vec3 skyMist(vec3 c, float h, vec3 hz) { return cMist > 0.01 ? mix(c, hz, 1.0 - exp(-1.2 * cMist * cMist / max(h, 0.04))) : c; }
#if CLOUDS >= 2
// how much cloud lies between two points, on the whole, that are so deep in one: as on an even slope from the one to the other, of which what is under 0 does not count
float cPart(float a, float b) { float m = max(a, b), n = min(a, b); return m <= 0.0 ? 0.0 : 0.5 * (n >= 0.0 ? m + n : m * m / (m - n)); }
float cHG(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
vec4 skyClouds(vec3 d, vec3 sunD, vec3 hz) {
  if (d.y < 0.012 || cCam.y > cKind.y - 1.0) return vec4(0.0); // (you fly over their tops: there are none above you)
  float t0 = max((cKind.x - cCam.y) / d.y, 0.0), t1 = (cKind.y - cCam.y) / d.y;
  t1 = min(t1, t0 + 9000.0);
  float fade = exp(-max(t0 - 1500.0, 0.0) / 16000.0) * smoothstep(0.012, 0.06, d.y); if (fade < 0.02) return vec4(0.0); // (far clouds melt into the haze, and thin out toward the horizon)
  float n = max(0.4, min(1.0, (cKind.y - cKind.x) / 1300.0)) * float(CSTEPS), big = inversesqrt(max(dot(cMap.xy, cMap.xy), dot(cMap.zw, cMap.zw))), dt = min((t1 - t0) / n, 300.0 * big); // (a thin layer needs fewer steps; low down one looks a long way through it, and small clouds would fall between them. big: the size of this country's clouds)
  float s = dt * cGrain(gl_FragCoord.xy), t = t0 + s, k0 = -1.0, l0 = -1.0, T = 1.0; vec3 col = vec3(0.0);
  float cs = dot(d, sunD), phase = 0.7 + 0.45 * mix(cHG(cs, 0.45), cHG(cs, -0.2), 0.5);
  vec3 sunL = normalize(sunD + vec3(0.0, 0.25, 0.0));
  // Long strides through clear air, as far as there is hardly a cloud, and short steps near one and in it, as long as you see into it. (Until 2026-12-27 all were of one length, and a point was in a cloud
  // or out of it: a thin edge was there for one dot and not for the next, and round every cloud ran a pattern of them.)
  for (int i = 0; i < CSTEPS * 2; i++) {
    vec3 p = cCam + d * t; cOver(p.xz);
    float k = cDeep(cAt(p.xz), p.y, true), near = cNear, m = cPart(k0, k), a = 1.0 - exp(-m * s * 0.012);
    if (a > 0.0004) {
      float ld = 0.0;
      for (int j = 0; j < CLSTEPS; j++) ld += cDens(p + sunL * (90.0 + float(j) * 260.0), false);
      // light through the cloud toward the sun: Beer's law, with light scattered many times kept softer (no black bellies); of the two ends of the stretch the mean
      float tau = ld * 2.6 * 4.0 / float(CLSTEPS), l1 = max(exp(-tau), exp(-tau * 0.25) * 0.55), light = l0 < 0.0 ? l1 : 0.5 * (l0 + l1), powder = 1.0 - exp(-max(k, m) * 5.0); l0 = l1;
      vec3 c = cShade * mix(0.8, 1.12, cUp(p.y)) + cLit * light * mix(0.75, 1.0, powder) * phase * 1.2;
      c = c / (1.0 + max(max(c.r, c.g), c.b) * 0.3) * 1.2; // (a soft shoulder: the rim by a low sun glows, not a white blot)
      col += T * a * c; T *= 1.0 - a;
      if (T < 0.03) break;
    }
    if (t >= t1) break;
    k0 = k; s = max(clamp(-near * 1300.0 * big, dt * mix(1.0, 0.28, T), dt * 1.6), (t1 - t) / float(CSTEPS * 2 - i)); t += s;
  }
  float cover = (1.0 - T) * fade;
  col = mix(hz * (1.0 - T), col, fade) * fade;
  return vec4(col, cover);
}
#elif CLOUDS == 1
vec4 skyClouds(vec3 d, vec3 sunD, vec3 hz) {
  if (d.y < 0.012 || cCam.y > cKind.x + 499.0) return vec4(0.0);
  float t0 = (cKind.x + 500.0 - cCam.y) / d.y;
  cOver(cCam.xz + d.xz * t0);
  vec2 xz = cAt(cCam.xz + d.xz * t0);
  float k = cFlat(xz);
  k = clamp(k - textureLod(cNoise, vec3(xz / FINE, 0.71), 0.0).g * cKind.z * 0.75 * (1.0 - k), 0.0, 1.0);
  if (k <= 0.0) return vec4(0.0);
  // lit where there is less cloud toward the sun than here; the thick middles grey
  float toward = cFlat(xz + cTurn(normalize(sunD.xz + vec2(1e-4)) * 380.0)), lit = clamp(1.05 - (toward - k * 0.4) * 1.3, 0.3, 1.0);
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
  float t0 = max((cKind.x - cCam.y) / d.y, 0.0), t1 = min((cKind.y - cCam.y) / d.y, t0 + 9000.0), dt = (t1 - t0) / float(MSTEPS), t = t0 + dt * 0.4, T = 1.0;
  vec3 col = vec3(0.0), sunL = normalize(sunD + vec3(0.0, 0.25, 0.0));
  for (int i = 0; i < MSTEPS; i++) {
    vec3 p = cCam + d * t; float k = cDens(p, true); k *= smoothstep(0.0, 0.3, k); // (frayed as the sky's own: a cloud's smooth side draws a ruler-straight line down a lake)
    if (k > 0.004) {
      float tau = cDens(p + sunL * 300.0, false) * 4.5, light = max(exp(-tau), exp(-tau * 0.25) * 0.55);
      vec3 c = cShade * mix(1.0, 1.25, cUp(p.y)) + cLit * light * 1.2;
      float a = 1.0 - exp(-k * dt * 0.012);
      col += T * a * c / (1.0 + max(max(c.r, c.g), c.b) * 0.3) * 1.2; T *= 1.0 - a;
    }
    t += dt;
  }
  #else
  float t0 = (cKind.x + 500.0 - cCam.y) / d.y; cOver(cCam.xz + d.xz * t0); vec2 xz = cAt(cCam.xz + d.xz * t0);
  float k = cFlat(xz); k = smoothstep(0.0, 0.28, k - 0.15 * (1.0 - k));
  float toward = cFlat(xz + cTurn(normalize(sunD.xz + vec2(1e-4)) * 380.0)), T = 1.0 - k;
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
  // (each field for the whole texture at once: what the points of a row or a cell have in common is looked up once)
  /** Numbers on a lattice, smoothed between. */
  const value = ({ P, a }) => {
    const out = new Float64Array(N * N * N), lo = new Int32Array(N), hi = new Int32Array(N), T = new Float64Array(N);
    for (let x = 0; x < N; x++) { const f = x / N * P, i = Math.floor(f), t = f - i; lo[x] = i % P; hi[x] = (i + 1) % P; T[x] = t * t * (3 - 2 * t); }
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) {
      const a0 = lo[y] * P + lo[z], b0 = hi[y] * P + lo[z], a1 = lo[y] * P + hi[z], b1 = hi[y] * P + hi[z];
      for (let x = 0; x < N; x++, o++) {
        const i = lo[x] * P * P, j = hi[x] * P * P, t = T[x], c0 = a[i + a0] + (a[j + a0] - a[i + a0]) * t, d0 = a[i + b0] + (a[j + b0] - a[i + b0]) * t, c1 = a[i + a1] + (a[j + a1] - a[i + a1]) * t, d1 = a[i + b1] + (a[j + b1] - a[i + b1]) * t;
        const p0 = c0 + (d0 - c0) * T[y], p1 = c1 + (d1 - c1) * T[y]; out[o] = p0 + (p1 - p0) * T[z];
      }
    }
    return out;
  };
  /** How far it is to the nearest of the points, of which each cell has one. */
  const worley = ({ C, a }) => {
    const S = N / C, out = new Float64Array(N * N * N), near = [0, 1, -1], Q = new Float64Array(81);
    for (let cz = 0; cz < C; cz++) for (let cy = 0; cy < C; cy++) for (let cx = 0; cx < C; cx++) {
      let n = 0; for (const i of near) for (const j of near) for (const k of near) { const x = cx + i, y = cy + j, z = cz + k, o = (((x + C) % C * C + (y + C) % C) * C + (z + C) % C) * 3; Q[n++] = x + a[o]; Q[n++] = y + a[o + 1]; Q[n++] = z + a[o + 2]; }
      for (let z = cz * S; z < (cz + 1) * S; z++) for (let y = cy * S; y < (cy + 1) * S; y++) for (let x = cx * S; x < (cx + 1) * S; x++) {
        const fx = x / S, fy = y / S, fz = z / S; let best = 9;
        for (let q = 0; q < 81; q += 3) { const dx = Q[q] - fx; let d = dx * dx; if (d >= best) continue; const dy = Q[q + 1] - fy; d += dy * dy; if (d >= best) continue; const dz = Q[q + 2] - fz; d += dz * dz; if (d < best) best = d; }
        out[(z * N + y) * N + x] = Math.min(1, Math.sqrt(best));
      }
    }
    return out;
  };
  const r = new Float32Array(N * N * N), g = new Float32Array(N * N * N), v = V.map(value), w = W.map(worley);
  for (let o = 0; o < r.length; o++) {
    const base = v[0][o] * 0.55 + v[1][o] * 0.3 + v[2][o] * 0.15;
    const cells = 1 - (w[0][o] * 0.625 + w[1][o] * 0.25 + w[2][o] * 0.125);
    r[o] = Math.max(0, (base - (1 - cells)) / Math.max(cells, 0.05)) * 0.6 + cells * 0.4;
    g[o] = 1 - (w[1][o] * 0.5 + w[2][o] * 0.3 + w[3][o] * 0.2);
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

/** The country's clouds as they stand: how much more of the sky they cover than the weather has it, bellies, tops, fraying, size, how drawn out along the wind (under 1: across it), how light their bellies are. */
const kind = [0, 1100, 2400, 0.4, 1, 1, 1];
/**
 * Once a frame: follow the camera, drift on the wind, thicken with the weather, take the sky's light and the country's own kind of cloud
 * (`want`: as `kind`). From one country to the next they change over a minute or so, so that you see no cloud swell; after a journey, at once (`jump`).
 */
export function updateSkyClouds(dt, camPos, wind, cover, lit, top, horizon, want = kind, jump = false) {
  const U = cloudU, cam = U.cCam.value, ease = jump ? 1 : Math.min(1, dt / 25);
  cam.copy(camPos);
  for (let i = 0; i < kind.length; i++) kind[i] += (want[i] - kind[i]) * ease;
  const [more, low, high, fray, size, long, belly] = kind, [u, v] = WIND_DIR, M = U.cMap.value, along = 1 / (size * long), across = 1 / size;
  const a = along * u * u + across * v * v, b = (along - across) * u * v, d = along * v * v + across * u * u, off = U.cOff.value;
  off.x += (M.x - a) * cam.x + (M.y - b) * cam.z; off.y += (M.z - b) * cam.x + (M.w - d) * cam.z; M.set(a, b, b, d); // (they grow and shrink about the place overhead, not about the middle of the world)
  const gone = dt * (4 + wind * 14) * along; off.x -= u * gone; off.y -= v * gone; // (with the one wind, as the grass bends; until 2026-12-25 they went against it)
  U.cKind.value.set(low, high, fray); cover = Math.max(0, cover + more) + 0.34 * smooth(0.04, 0.5, rainLid.value); if (cover > 1) cover = Math.min(1.3, 1 + (cover - 1) * 2.3); // (at 1 a fifth of the sky is still open: rain does not fall out of the blue)
  U.cCover.value += (cover - U.cCover.value) * (jump ? 1 : Math.min(1, dt * 0.5));
  U.cLit.value.copy(lit);
  U.cShade.value.copy(top).lerp(horizon, 0.6).multiplyScalar((0.8 - 0.25 * Math.min(1, U.cCover.value) ** 2) * belly); // (heavier bellies as it clouds over)
}
