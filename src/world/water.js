// The lakes' water: sky reflection with Fresnel, layered waves, rain rings, lacy shoreline foam, stars
// glinting in it at night, and winter ice.
// Where the sea shoals its waves break and run up the sand, and on some coasts they glow blue by night (glowCoast).
// On better settings (docs/beauty-and-discovery.md U7) it mirrors the sky that is there, its clouds, a sunset's bands and the glow
// toward the sun, and its shallows are clear: you see the bed, with light nets running over it, going under as the water deepens.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { LAKE, lakesNear, lakeIce, seaAt } from '../core/shape.js';
import { maySea } from '../core/lie.js';
import { tide } from '../core/state.js';
import { smooth } from '../core/math.js';
import { field, noise4, onRefold, onRebase } from '../core/fold.js';
import { skyU, DUSK_GLSL } from './sky.js';
import { CLOUD_MIRROR_GLSL, cloudU, cloudNoise } from './skyclouds.js';
import { GRADE_GLSL, HAZE_GLSL, LAND_HAZE_GLSL, HAZE_U, brightEnd } from '../core/atmosphere.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { waterEnd } from './tilefill.js';
import { iceTexture, ICE_TILE } from './icetex.js';

/**
 * How much of the snow lies on ice at p (m), with so `much` of it about (0..1): long tongues along the wind, soft at their edges; in the deep cold it lies nearly everywhere, and the wind keeps a few
 * windows clear. The same on a lake and on the rivers that run into it, so that nobody sees where the one ends. Wants vn().
 */
export const ICE_SNOW_GLSL = `
  float iceSnow(vec2 p, float much) {
    vec2 w = vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56), b = vec2(vn(w * 0.09 + 3.0), vn(w * 0.09 + 17.0)) - 0.5;
    float drift = vn(w * vec2(0.05, 0.15) + b * 1.7) * 0.58 + vn(w * vec2(0.16, 0.5) + b * 2.7 + 9.0) * 0.3 + vn(w * vec2(0.5, 1.7) - 3.0) * 0.12;
    return min(1.0, much * 1.1 * smoothstep(0.56 - 0.34 * much, 0.76 - 0.3 * much, drift));
  }`;
export const waterU = {
  brightEnd: { value: brightEnd }, // (GRADE_GLSL's own; the rivers and tarns take it from here)
  uTime: { value: 0 },
  deep: { value: new THREE.Color() },
  shallow: { value: new THREE.Color() },
  skyTop: skyU.topColor,
  skyHorizon: skyU.horizonColor,
  sunDir: { value: new THREE.Vector3(0, 1, 0) },   // sun by day, moon by night
  sunColor: { value: new THREE.Color() },
  fogColor: { value: new THREE.Color() },
  fogGlow: { value: new THREE.Color() },
  fogSun: { value: new THREE.Vector3(0, 1, 0) },
  fogCool: THREE.UniformsLib.fog.fogCool, // (away from the sun at dusk the haze is cool: core/atmosphere.js)
  fogNear: { value: 50 },
  fogFar: { value: 220 },
  ...HAZE_U,                     // (how much of the haze it takes: LAND_HAZE_GLSL)
  lakeC: { value: new THREE.Vector2(LAKE.x, LAKE.z) },
  lakeShape: { value: new THREE.Vector4(LAKE.R0, LAKE.A3, LAKE.A5, LAKE.A7) }, // the lake's outline (see makeLake in core/shape.js)
  lakePhase: { value: new THREE.Vector3(LAKE.P3, LAKE.P5, LAKE.P7) },
  lakeStretch: { value: new THREE.Vector2(LAKE.E, LAKE.TH) },
  lakeTint: { value: new THREE.Vector3(1, 1, 1) },   // the cast of this lake's water (turquoise on the heath, dark green in lush country)
  lakeIsle: { value: new THREE.Vector4(0, 0, 0, 1) }, // the lake's island, if it has one: middle, radius (0: none), and where its shore is in its radii
  lakeIsleP: { value: new THREE.Vector2() },         // (its shore's wobble)
  lakeEnd: { value: 99 },        // where its water ends, in its own radii, for where the ground beside it is drawn too coarse to end it (world/tilefill.js); 99: it has no line of its own
  uRain: { value: 0 },
  uIce: { value: 0 },
  uIceLight: { value: 1 },
  uSnowIce: { value: 0 },
  tIce: { value: null },         // the cracks in the ice (made when the first ice comes into sight)
  uLight: { value: 1 },
  lampW: { value: [] },          // lamp lanterns, world space (set in main.js)
  lampAmt: { value: 0 },
  uStars: skyU.stars,            // the night sky's stars, glinting in the ripples
  isSea: { value: 0 },           // (the sea's sheet: drawn only where the mask says there is sea)
  seaMask: { value: null },
  seaBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  dusk: skyU.dusk,
  tGround: { value: null },      // the ground's heights round the camera, and where that map begins (world/grassfield.js keeps it): how deep the water is
  uMapOrigin: { value: new THREE.Vector2() },
  uMap: { value: new THREE.Vector2(144, 1.2) }, // (its size in dots, and a dot's in metres)
  uGlow: { value: 0 },           // how brightly the sea glows of itself (lightSea)
  ...bendU,
};

// ── what a setting asks of all the water there is (lakes, sea, tarns, rivers): one set of defines, shared by their materials ──
const LOOK = { MIRROR: 0, CLOUDS: 0, MSTEPS: 3, CLEAR: 0, SURF: 0 }, kin = new Set();
/** Make a material one of the water's: it takes the look of the setting, and changes with it. */
export function asWater(mat) {
  mat.defines = LOOK; kin.add(mat); dress(mat); mat.addEventListener('dispose', () => kin.delete(mat));
  Object.assign(mat.uniforms, cloudU);
  return mat;
}
function dress(mat) {
  if (mat.transparent) return; // (a river's: it thins out at its edges as it is)
  // (it stays among the solid things, drawn after the ground it lets through: see `renderOrder`)
  mat.blending = LOOK.CLEAR ? THREE.CustomBlending : THREE.NormalBlending;
  mat.blendSrc = THREE.SrcAlphaFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.ZeroFactor; mat.blendDstAlpha = THREE.OneFactor;
}
/** How the water looks: `clouds` in its mirror (0 none, and then two sky colours only; 1 the painted layer; 2 the slab, in `steps`), whether its shallows are `clear`, and whether waves break on the sea's shore (`surf`: wherever a picture can be read dot by dot). Says whether they are (for the ground under them: world/terrain.js setGroundClear). */
export function setWaterLook(clouds, steps, clear, surf) {
  const want = { MIRROR: clouds > 0 ? 1 : 0, CLOUDS: Math.min(clouds, 2), MSTEPS: steps, CLEAR: clear && waterU.tGround.value ? 1 : 0, SURF: surf && waterU.tGround.value ? 1 : 0 };
  if (Object.keys(want).every((k) => LOOK[k] === want[k])) return !!want.CLEAR;
  if (clouds > 0) cloudU.cNoise.value = cloudNoise();
  Object.assign(LOOK, want);
  for (const m of kin) { dress(m); m.needsUpdate = true; }
  return !!want.CLEAR;
}
/**
 * GLSL: the sky a ray of light thrown back by the water comes from. `r`: that ray; `calm`: the same thrown back by the swell alone, without the small ripples (a cloud ten
 * kilometres off would break into dots). Wants skyTop, skyHorizon, fogGlow and fogSun declared before it.
 */
export const MIRROR_GLSL = DUSK_GLSL + CLOUD_MIRROR_GLSL + `
uniform float dusk;
vec3 mirrorSky(vec3 r, vec3 calm) {
  #if MIRROR > 0
  float h = clamp(r.y, 0.0, 1.0); vec3 sd = normalize(fogSun), c = mix(skyHorizon, skyTop, 1.0 - pow(1.0 - h, 4.0)); // (the dome's own colours: world/sky.js)
  if (dusk > 0.01) c = duskBands(c, r, sd, dusk);
  float s = max(dot(r, sd), 0.0);
  c += fogGlow * (pow(s, 5.0) * 0.16 + pow(s, 40.0) * 0.3 + pow(s, 2.0) * 0.08) * (1.0 - 0.4 * h);
  #if CLOUDS > 0
  // (the clouds mirrored are those from higher up the sky than the ray would truly meet: seen from a shore, that one goes into the far haze, or into hills, which this water
  // does not show)
  vec4 cl = mirrorClouds(normalize(vec3(calm.x, calm.y * 1.15 + 0.12, calm.z)), sd, skyHorizon); c = c * (1.0 - cl.a) + cl.rgb;
  #endif
  return c;
  #else
  return mix(skyHorizon, skyTop, pow(clamp(r.y, 0.0, 1.0), 0.5));
  #endif
}`;
const MASK_N = 128, MASK_SPAN = 8000;
const maskData = new Uint8Array(MASK_N * MASK_N * 4), maskNext = new Uint8Array(MASK_N * MASK_N * 4);
const maskTex = new THREE.DataTexture(maskData, MASK_N, MASK_N, THREE.RGBAFormat);
maskTex.magFilter = THREE.LinearFilter; maskTex.minFilter = THREE.LinearFilter;
waterU.seaMask.value = maskTex;
let maskX = NaN, maskZ = NaN, maskSpan = 0, drawing = null; // (the middle and the width of the mask as it is, or as it is being drawn)
// (the plane laid anew, core/fold.js: the mask lies over the same land, by the new numbers; one half drawn is begun again)
let laid = false; onRebase((dx, dz) => { const b = waterU.seaBox.value; b.x += dx; b.y += dz; if (drawing) { drawing = null; maskX = NaN; } else { maskX += dx; maskZ += dz; } laid = true; });
onRefold(() => { if (!laid) maskX = NaN; laid = false; for (const s of sheets) s.lake = null; }); // (drawn afresh: the land across a corner of the sheet may be another; and the home lake, one and the same thing for good, may lie elsewhere)
/** The sea mask round a spot, drawn a quarter of a row at a time (8 km square, 62 m cells; from high up, where you see to a horizon six kilometres off, 16 km). A whole one of new land takes a quarter of a second; its cells lie where the last one's lay, so that only the land that is new has to be worked out. */
function* drawMask(x, z, span) {
  const c = span / MASK_N, x0 = Math.floor((x - span / 2) / c) * c, z0 = Math.floor((z - span / 2) / c) * c;
  for (let j = 0; j < MASK_N; j++) for (let i = 0; i < MASK_N; i++) { const v = seaAt(x0 + (i + 0.5) * c, z0 + (j + 0.5) * c); maskNext[(j * MASK_N + i) * 4] = Math.min(255, Math.round(v * 2550)); if ((i & 31) === 31) yield; }
  maskData.set(maskNext); maskTex.needsUpdate = true;
  waterU.seaBox.value.set(x0, z0, span, span);
}
/** Once a frame: a new mask when you have come some way, or climbed; `now`: at once, else a little of it a frame. */
function keepMask(x, z, now, look) {
  if (look) {
    const span = camera.position.y > (maskSpan > MASK_SPAN ? 200 : 260) ? 2 * MASK_SPAN : MASK_SPAN;
    if (span !== maskSpan || !(Math.abs(x - maskX) < 800 && Math.abs(z - maskZ) < 800)) { maskX = x; maskZ = z; maskSpan = span; drawing = drawMask(x, z, span); }
  }
  const until = performance.now() + 1.5; while (drawing && (now || performance.now() < until)) if (drawing.next().done) drawing = null;
}

/** A round sheet with a ring of points at each of these radii. (It has to bend with the ball, core/bend.js: from its middle straight to its rim it would hang as a cone.) */
function disc(radii, spokes = 160) {
  const P = [0, 0, 0], I = [];
  radii.forEach((r, k) => { const o = 1 + k * spokes; for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2, j = (i + 1) % spokes; P.push(Math.cos(a) * r, 0, -Math.sin(a) * r);
    if (k) I.push(o - spokes + i, o + i, o + j, o - spokes + i, o + j, o - spokes + j); else I.push(0, o + i, o + j);
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}
export function buildWater() {
  const lakeSheet = disc(Array.from({ length: 12 }, (_, i) => (i + 1) * 4)), rings = [];
  for (let r = 0; r < 6144;) rings.push((r = Math.min(6144, r + Math.min(r < 1200 ? 60 : 150, Math.max(4, r * 0.15)))) / 64); // (the sea's: 4 m apart by you, 60 and then 150 further out; between two rings it then lies no more than 4 cm, and far out 22 cm, off the curve)
  const make = (uniforms, geo = lakeSheet) => new THREE.Mesh(geo, asWater(new THREE.ShaderMaterial({
    uniforms,
    vertexShader: BEND_GLSL + `
      varying vec3 vWP;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWP = wp.xyz;
        gl_Position = projectionMatrix * bent(viewMatrix * wp);
      }`,
    fragmentShader: GRADE_GLSL + HAZE_GLSL + LAND_HAZE_GLSL + `
      uniform vec2 bendInfo;
      uniform float uTime; uniform float uRain; uniform float uIce; uniform float uIceLight; uniform float uSnowIce; uniform float uLight; uniform sampler2D tIce;
      uniform vec3 deep; uniform vec3 shallow; uniform vec3 skyTop; uniform vec3 skyHorizon;
      uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 fogColor; uniform vec3 fogGlow; uniform vec3 fogSun; uniform vec4 fogCool;
      uniform float fogNear; uniform float fogFar; uniform vec2 lakeC; uniform vec4 lakeShape; uniform vec3 lakePhase; uniform vec2 lakeStretch; uniform vec3 lakeTint; uniform vec4 lakeIsle; uniform vec2 lakeIsleP; uniform float lakeEnd;
      uniform vec3 lampW[12]; uniform float lampAmt; uniform float uStars;
      uniform float isSea; uniform sampler2D seaMask; uniform vec4 seaBox;
      varying vec3 vWP;
      ` + MIRROR_GLSL + `
      uniform float uGlow;
      #if CLEAR > 0 || SURF > 0
      // how high the ground lies at a spot, on the drawn ground's own triangles (each cell split as world/terrain.js splits it); and how sure that is, 0 past the map's edge
      uniform sampler2D tGround; uniform vec2 uMapOrigin; uniform vec2 uMap;
      vec2 groundH(vec2 p) {
        vec2 f = (p - uMapOrigin) / uMap.y, e = abs(f / uMap.x - 0.5) * 2.0; float sure = 1.0 - smoothstep(0.78, 0.96, max(e.x, e.y));
        if (sure <= 0.0) return vec2(0.0);
        ivec2 i = ivec2(floor(f)); vec2 u = f - floor(f);
        float a = texelFetch(tGround, i, 0).r, b = texelFetch(tGround, i + ivec2(1, 0), 0).r, c = texelFetch(tGround, i + ivec2(0, 1), 0).r, d = texelFetch(tGround, i + ivec2(1, 1), 0).r;
        return vec2(u.x + u.y <= 1.0 ? a + u.x * (b - a) + u.y * (c - a) : d + (1.0 - u.x) * (c - d) + (1.0 - u.y) * (b - d), sure);
      }
      #endif
      vec2 wave(vec2 p, vec2 d, float f, float s, float a) {
        return d * cos(dot(p, d) * f + uTime * s) * f * a;
      }
      float vn(vec2 q) {
        vec2 i = mod(floor(q), 1024.0), j = mod(i + 1.0, 1024.0), f = fract(q); f = f * f * (3.0 - 2.0 * f); // (wrapped: far from the middle of the plane the numbers get too big for sin() to scatter)
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(vec2(j.x, i.y), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(vec2(i.x, j.y), vec2(127.1, 311.7))) * 43758.5453), d = fract(sin(dot(j, vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      ${ICE_SNOW_GLSL}
      vec2 turned(vec2 q) { return vec2(q.x * 0.8 - q.y * 0.6, q.x * 0.6 + q.y * 0.8); }
      vec2 ripH(vec2 q) { // x: the broad ripples, a metre or two across; y: the small ones on them
        return vec2(vn(q * 0.55 + vec2(uTime * 0.11, uTime * 0.05)) * 0.5
             + vn(q * 1.3 - vec2(uTime * 0.09, -uTime * 0.13)) * 0.3,
               vn(q * 3.1 + vec2(-uTime * 0.21, uTime * 0.17)) * 0.14
             + vn(q * 7.0 + vec2(uTime * 0.3, uTime * 0.26)) * 0.06);
      }
      vec4 rippleGrad(vec2 q) { // (the slope of either: xy, zw)
        float e = 0.06; vec2 h0 = ripH(q), hx = ripH(q + vec2(e, 0.0)) - h0, hz = ripH(q + vec2(0.0, e)) - h0;
        return vec4(hx.x, hz.x, hx.y, hz.y) / e * 0.09;
      }
      float hash21(vec2 q) { q = fract(mod(q, 512.0) * vec2(123.34, 456.21)); /* (wrapped: 17 km out the product had no fraction left, and the rings of the rain stood in rows) */ q += dot(q, q + 45.32); return fract(q.x * q.y); }
      vec2 ripples(vec2 p) {
        vec2 g = vec2(0.0);
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          vec2 q = p * 1.1 + fk * 17.3;
          vec2 id = floor(q);
          vec2 f = fract(q) - 0.5;
          float ph = fract(uTime * 0.8 + hash21(id + fk * 3.1));
          vec2 c = (vec2(hash21(id + 1.7), hash21(id + 5.3)) - 0.5) * 0.5;
          vec2 dv = f - c;
          float d = length(dv) + 1e-4;
          float r = ph * 0.45;
          g += dv / d * sin((d - r) * 45.0) * smoothstep(0.07, 0.0, abs(d - r)) * (1.0 - ph);
        }
        return g * 0.5;
      }
      float lakeT(vec2 p) {
        vec2 d = p - lakeC;
        float a = atan(d.y, d.x);
        float R = (lakeShape.x + lakeShape.y * sin(3.0 * a + lakePhase.x) + lakeShape.z * cos(5.0 * a + lakePhase.y) + lakeShape.w * sin(7.0 * a + lakePhase.z)) * (1.0 + lakeStretch.x * cos(2.0 * (a - lakeStretch.y)));
        return length(d) / R;
      }
      void main() {
        vec2 p = vWP.xz;
        if (isSea > 0.5 && texture2D(seaMask, (p - seaBox.xy) / seaBox.zw).r < 0.004) discard; // (only over the sea)
        // (near you the bank ends the water, further off its own line does: the ground there is drawn too coarse, and lies a little under it)
        float rim = 1.0;
        if (lakeEnd < 50.0) { float off = length(cameraPosition - vWP), w = 0.0016 * off / lakeShape.x; rim = 1.0 - smoothstep(52.0, 80.0, off) * smoothstep(-w, w, lakeT(p) - lakeEnd); if (rim < 0.01) discard; }
        // soft, irregular ripples: a few octaves of drifting noise, plus a long gentle swell
        vec4 rg = rippleGrad(p); vec2 swell = wave(p, normalize(vec2(1.0, 0.3)), 0.35, 0.6, 0.03), rings = ripples(p) * uRain * (1.0 - uIce);
        float still = 1.0 - uIce * 0.9;
        vec2 g = (rg.xy + rg.zw + swell + rings) * still;
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        // (from there, you stand lower by as much as the ball curves away between: at the horizon your look runs level with the water, which then is all mirror)
        vec3 away = cameraPosition - vWP; float curve = dot(away.xz, away.xz) * bendInfo.x * 0.5, dist = length(away);
        vec3 v = normalize(vec3(away.x, max(away.y - curve, 0.0002 * dist), away.z));
        vec3 r = reflect(-v, n);
        // The open sea is never as calm as a mirror: of its waves you see, far off, the sides turned to you, and those mirror the blue higher up. So it lies darker than the
        // sky to its very edge, and you see where that is.
        vec2 toYou = isSea > 0.5 ? normalize(away.xz + 1e-4) * 0.1 * still : vec2(0.0);
        #if MIRROR > 0
        // Far off a ripple is smaller than a dot of the screen, and drawn all the same it only glitters: there the water is as calm as it looks from afar. (Glints of the sun,
        // the lamps and the stars keep every ripple.) And the clouds are mirrored by the broad ripples alone.
        float dot1 = max(length(dFdx(p)), length(dFdy(p))), small = 1.0 - smoothstep(0.05, 0.3, dot1), broad = 1.0 - smoothstep(0.35, 1.6, dot1);
        vec2 gc = (rg.xy * broad + swell * (1.0 - smoothstep(2.0, 7.0, dot1))) * still - toYou * (1.0 - broad), gf = gc + (rg.zw * small + rings * small) * still;
        vec3 nf = normalize(vec3(-gf.x, 1.0, -gf.y));
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(nf, v), 0.0), 5.0);
        vec3 rf = reflect(-v, nf); rf.y = abs(rf.y);
        vec3 calm = reflect(-v, normalize(vec3(-gc.x * 0.4, 1.0, -gc.y * 0.4))); calm.y = abs(calm.y);
        { vec2 across = normalize(vec2(-v.z, v.x)); calm.xz += across * dot(gc, across) * 1.2; } // (and pushed about sideways, more than water would: a cloud's upright side was a ruled line down the lake)
        vec3 skyc = mirrorSky(rf, calm);
        #else
        float whole = 1.0 - smoothstep(0.4, 2.5, dist * dist / max(away.y, 1.0) * 0.0012); vec2 gf = g * whole - toYou * (1.0 - whole); // (whole: the ripples are larger than a dot of the screen)
        vec3 nf = normalize(vec3(-gf.x, 1.0, -gf.y)), rf = reflect(-v, nf); rf.y = abs(rf.y);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(nf, v), 0.0), 5.0);
        vec3 skyc = mirrorSky(rf, rf);
        #endif
        float t = lakeT(p);
        vec3 base = mix(deep, shallow, smoothstep(0.5, 0.95, t)) * lakeTint;
        // k: how much of the sky it throws back; seen: how much of the bed comes up through it; A: what is left of what lies under it (from here on c is the water's own
        // light, already weighed by that)
        float k = clamp(fres * 0.85 + 0.12, 0.0, 1.0), seen = 0.0, A = 1.0, depth = 9.0;
        #if CLEAR > 0
        vec2 gh = groundH(p); depth = mix(9.0, max(vWP.y - gh.x, 0.0), gh.y);
        // (the way through it is longer than the depth, the flatter you look, but never by more than half: light bends down as it goes in. Murkier in lush country)
        seen = gh.y * exp(-depth / sqrt(1.0 - (1.0 - v.y * v.y) * 0.565) * (0.75 + 4.0 * max(1.0 - lakeTint.x, 0.0))) * (1.0 - uIce);
        k = clamp(fres * 0.85 + mix(0.12, 0.03, seen), 0.0, 1.0); A = 1.0 - seen * (1.0 - k);
        #elif SURF > 0
        if (isSea > 0.5) { vec2 gh = groundH(p); depth = mix(9.0, max(vWP.y - gh.x, 0.0), gh.y); }
        #endif
        vec3 c = base * (1.0 - seen) * (1.0 - k) + skyc * k;
        #if MIRROR > 0
        c += sunColor * pow(max(dot(r, normalize(sunDir)), 0.0), 2500.0) * 2.4; // (every ripple that faces the sun flashes: a broken path, where one wide lobe burnt a white hole into a sunset's lake)
        #else
        c += sunColor * pow(max(dot(r, normalize(sunDir)), 0.0), 220.0) * 1.8;
        #endif
        // the sun's or moon's glitter path: a long, broken streak of light running toward you
        {
          vec3 sd = normalize(sunDir);
          vec3 rq = normalize(vec3(r.x, r.y * 0.3, r.z)), sq = normalize(vec3(sd.x, sd.y * 0.3, sd.z));
          float path = pow(max(dot(rq, sq), 0.0), 700.0);
          float sparkle = 0.55 + 0.45 * sin(dot(p, vec2(7.3, 5.1)) + uTime * 2.3 + g.x * 40.0);
          c += sunColor * path * sparkle * (MIRROR > 0 ? 0.2 : 1.1) * (1.0 - uIce * 0.6);
        }
        vec3 lampGlint = vec3(0.0);
        // the lamps' reflections: long wavering streaks of warm light across the water
        if (lampAmt > 0.01) {
          vec3 rs = normalize(vec3(r.x, r.y * 0.35, r.z)); // squashed: the streaks run toward you
          for (int i = 0; i < 12; i++) {
            vec3 L = lampW[i] - vWP; float off = dot(L, L); if (off > 48400.0) continue; // (none from more than 220 m away: home's twelve, a kilometre off behind the hills, laid a broad golden path on every sea)
            vec3 Ls = normalize(vec3(L.x, L.y * 0.35, L.z));
            float k = pow(max(dot(rs, Ls), 0.0), 3000.0);
            lampGlint += vec3(1.0, 0.66, 0.32) * k * 1.3 * lampAmt * (1.0 - smoothstep(8100.0, 48400.0, off));
          }
        }
        c += lampGlint * (1.0 - uIce);
        // stars in the water: the reflected sky broken into cells, a few holding a star that the
        // ripples make wink on and off
        if (uStars > 0.01 && r.y > 0.0) {
          vec2 sp = r.xz / (r.y + 0.15) * 48.0, sid = floor(sp);
          float sh = hash21(sid);
          vec2 sf = fract(sp) - 0.5 - (vec2(hash21(sid + 3.1), hash21(sid + 7.7)) - 0.5) * 0.6;
          float glint = pow(sh, 11.0) * exp(-dot(sf, sf) * 55.0) * (0.55 + 0.45 * sin(uTime * 2.6 + sh * 90.0));
          c += vec3(0.8, 0.88, 1.0) * glint * 2.2 * uStars * (0.4 + fres) * (1.0 - uIce);
        }
        // gentle foam where the water laps the shore
        float band = smoothstep(0.86, 0.95, t) * (1.0 - smoothstep(0.985, 1.03, t));
        float lap = 0.55 + 0.45 * sin(t * 140.0 - uTime * 1.3 + sin(p.x * 0.7 + p.y * 0.5) * 2.0);
        // lacy foam: thin ridges of drifting noise, so the edge breaks into threads and holes
        float l1 = 1.0 - abs(2.0 * vn(p * 1.6 + vec2(uTime * 0.12, -uTime * 0.09)) - 1.0);
        float l2 = 1.0 - abs(2.0 * vn(p * 3.7 - vec2(uTime * 0.2, uTime * 0.15) + 4.0) - 1.0);
        float lace = clamp(pow(l1, 7.0) + pow(l2, 9.0) * 0.7 + pow(l1 * l2, 2.5) * 0.5, 0.0, 1.0);
        // and round an island's shore
        if (lakeIsle.z > 0.0) {
          vec2 di = p - lakeIsle.xy; float ai = atan(di.y, di.x);
          float qi = length(di) / (lakeIsle.z * (1.0 + 0.16 * sin(3.0 * ai + lakeIsleP.x) + 0.09 * sin(5.0 * ai + lakeIsleP.y))) / lakeIsle.w;
          band = max(band, smoothstep(1.32, 1.06, qi) * (1.0 - smoothstep(1.0, 0.94, qi)));
        }
        float foam = band * clamp(lap * 0.45 + lace * 0.8, 0.0, 1.0) * 0.4;
        float lit = 0.0; // (how much of the sea's own light by night there is here)
        #if CLEAR > 0 || SURF > 0
        // surf: where the sea shoals, waves break and run up the sand in lines, one after another, and leave lace behind them
        if (isSea > 0.5 && depth < 1.4) {
          float run = depth * 5.5 + uTime * 0.75 + vn(p * 0.11) * 5.0, roll = pow(0.5 + 0.5 * sin(run), 6.0) * smoothstep(1.3, 0.3, depth);
          vec2 fp = turned(p) + 0.4 * vec2(vn(p * 1.3 + 3.7), vn(p * 1.3 - 8.1)); // (bent, and the finer noise turned against the coarser: both square with the land, they drew a chequered shore)
          float froth = smoothstep(0.28, 0.72, vn(fp * 2.1 + vec2(uTime * 0.16, -uTime * 0.12)) * 0.5 + vn(turned(fp) * 6.3 - vec2(uTime * 0.2, uTime * 0.17)) * 0.5); // (froth in patches: lace alone drew white rings)
          foam = max(foam, max(roll * (0.2 + 0.6 * froth + 0.3 * lace), 0.9 * smoothstep(0.18, 0.03, depth) * (0.4 + 0.6 * froth)) * 0.9);
          lit = roll * (0.25 + 0.75 * froth) + 0.5 * smoothstep(0.16, 0.02, depth) * froth;
        }
        // the sea that glows (on some coasts, by night): what lives in it lights up blue where the water is stirred, in the breakers and in sparks on the ripples
        if (uGlow > 0.002 && isSea > 0.5) {
          vec2 q = turned(p) * 2.6 + 1.5 * vec2(vn(p * 0.7), vn(p * 0.7 + 4.0)) + vec2(uTime * 0.1, -uTime * 0.07), id = floor(q); float h = hash21(id);
          vec2 o = fract(q) - 0.5 - (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.7;
          float spark = step(0.5, h) * pow(max(sin(uTime * (0.7 + h) + h * 60.0), 0.0), 5.0) * exp(-dot(o, o) * 45.0);
          lit = min(1.4, lit + 1.3 * spark * (0.25 + 0.75 * smoothstep(3.0, 0.3, depth)) * smoothstep(60.0, 18.0, length(cameraPosition - vWP))) * uGlow;
        } else lit = 0.0;
        #endif
        foam *= 1.0 - uIce; c = mix(c, vec3(0.93, 0.95, 0.96) * uLight, foam); A = mix(A, 1.0, foam);
        c += mix(vec3(0.02, 0.34, 0.95), vec3(0.35, 0.95, 1.0), min(lit, 1.0)) * lit;
        // winter: clear blue ice, white cracks where its plates meet, and snow blown over it in streaks (until 2026-12-25 the snow lay on it in squares, like tiles)
        if (uIce > 0.002) {
          vec3 ice = mix(vec3(0.36, 0.5, 0.58), vec3(0.62, 0.74, 0.8), vn(p * 0.13) * 0.6 + vn(p * 0.4 + 5.0) * 0.4);
          ice = mix(ice, vec3(0.93, 0.97, 1.0), 0.9 * texture2D(tIce, p / ${ICE_TILE.toFixed(1)}).r); // (great plates, and finer cracks across them: world/icetex.js)
          float lies = iceSnow(p, uSnowIce);
          ice = mix(ice, vec3(0.95, 0.975, 1.01), lies) * uIceLight;
          // (ice is a dull mirror: it takes on the sky and far shore, and the lamps glow on it; snow does not)
          ice += sunColor * pow(max(dot(r, normalize(sunDir)), 0.0), 60.0) * 0.5 * (1.0 - lies);
          ice = mix(ice, skyc * vec3(0.95, 1.0, 1.06), (0.12 + 0.3 * fres) * (1.0 - 0.8 * lies)) + lampGlint * 0.7;
          c = mix(c, ice, uIce); A = mix(A, 1.0, uIce);
        }
        // (it is hazed as the land beside it is: never all the way, or the hills beyond the horizon would stand on nothing)
        vec3 seenAt = -away - vec3(0.0, curve, 0.0);
        c = mix(c, meadowHazeCool(meadowHaze(fogColor, fogGlow, seenAt, fogSun), seenAt, fogSun, fogCool) * A, landHaze(smoothstep(fogNear, fogFar, dist), dist, -away.y, cameraPosition.y));
        A = clamp(max(A, dot(c, vec3(0.34))), 0.0, 1.0); // (a glint is as bright over clear water as over deep)
        gl_FragColor = vec4(meadowGrade(c / max(A, 0.002)), A * rim);
      }`,
  })));
  // A few sheets of water, lent to whichever lakes are nearest. Each has its own lake outline and
  // ice (a lake in snow country is frozen whatever the season); everything else is shared.
  for (let i = 0; i < SHEETS; i++) {
    const u = Object.assign({}, waterU, { lakeC: { value: new THREE.Vector2() }, lakeShape: { value: new THREE.Vector4() }, lakePhase: { value: new THREE.Vector3() }, lakeStretch: { value: new THREE.Vector2() }, lakeTint: { value: new THREE.Vector3(1, 1, 1) }, lakeIsle: { value: new THREE.Vector4(0, 0, 0, 1) }, lakeIsleP: { value: new THREE.Vector2() }, uIce: { value: 0 }, lakeEnd: { value: 99 } });
    const mesh = make(u);
    mesh.receiveShadow = false;
    mesh.visible = false;
    mesh.renderOrder = 2; // (after the ground, which hides much of a sheet: world/terrain.js updateGround)
    scene.add(mesh);
    sheets.push({ mesh, u, lake: null });
  }
  // the sea: the same water, without a shore of its own (the land makes its shore), a little bluer
  const su = Object.assign({}, waterU, { lakeC: { value: new THREE.Vector2() }, lakeShape: { value: new THREE.Vector4(1e6, 0, 0, 0) }, lakePhase: { value: new THREE.Vector3() }, lakeStretch: { value: new THREE.Vector2() }, lakeTint: { value: new THREE.Vector3(0.78, 1.02, 1.12) }, uIce: { value: 0 }, isSea: { value: 1 } });
  sea = make(su, disc(rings));
  sea.scale.set(64, 1, 64); // (6 km round: as far as the horizon from the highest you can fly, more or less)
  sea.position.y = -0.04;
  sea.visible = false;
  sea.renderOrder = 2;
  sea.frustumCulled = false;
  scene.add(sea);
  updateWater(LAKE.x, LAKE.z);
}
let sea = null, seaIn = 0;
/** Does the sea glow by night on this stretch of coast (0..1)? One stretch in three or so, a kilometre or two long: something to come upon after dark. */
const GLOWING = field(0.00083, 50);
export const glowCoast = (x, z) => smooth(0.54, 0.62, noise4(GLOWING, x, z));
/** Once a frame: how brightly the sea glows where you are; `night` 0..1. */
export function lightSea(night, x, z) { waterU.uGlow.value = sea && sea.visible && night > 0.02 ? night * glowCoast(x, z) : 0; }
/** Whether there is sea within `n` steps of 900 m of a spot. */
function seaNear(x, z, n) {
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const px = x + i * 900, pz = z + j * 900; if (maySea(px, pz) && seaAt(px, pz) > 0.08) return true; }
  return false;
}

const SHEETS = 4, WATER_REACH = 620, sheets = [];
/** Once a frame: the sheets of water go to the lakes nearest (x, z). */
export function updateWater(x, z, now = false) {
  if (sea) { const look = now || --seaIn <= 0; if (look) { seaIn = 60; sea.visible = seaNear(x, z, camera.position.y > 260 ? 6 : 3); } if (sea.visible) { keepMask(x, z, now, look); sea.position.set(x, tide.up - 0.04, z); } }
  const near = lakesNear(x, z, WATER_REACH).slice(0, SHEETS);
  for (const s of sheets) if (s.lake && !near.includes(s.lake)) s.lake = null;
  for (const L of near) {
    if (sheets.some((s) => s.lake === L)) continue;
    const s = sheets.find((q) => !q.lake);
    s.lake = L;
    s.mesh.position.set(L.x, 0.02, L.z);
    s.mesh.scale.set(L.rmax / 38, 1, L.rmax / 38); // (the sheet is cut for the home lake, whose shore reaches 38 m, with room to spare)
    s.u.lakeC.value.set(L.x, L.z);
    s.u.lakeShape.value.set(L.R0, L.A3, L.A5, L.A7);
    s.u.lakePhase.value.set(L.P3, L.P5, L.P7);
    s.u.lakeStretch.value.set(L.E, L.TH);
    s.u.lakeTint.value.fromArray(L.tint); s.u.lakeEnd.value = waterEnd(L);
    if (L.isle) { s.u.lakeIsle.value.set(L.isle.x, L.isle.z, L.isle.r, L.isle.shore); s.u.lakeIsleP.value.set(L.isle.p1, L.isle.p2); } else s.u.lakeIsle.value.set(0, 0, 0, 1);
  }
  for (const s of sheets) { s.mesh.visible = !!s.lake; if (s.lake && (s.u.uIce.value = lakeIce(s.lake)) > 0) waterU.tIce.value = iceTexture(); }
}
/** For tests: which lakes have water drawn just now. */
export const seaShown = () => !!(sea && sea.visible);
/** For tests: whether the sea's sheet is drawn at a spot (its mask there; 0 where it is cut away). */
export function seaDrawnAt(x, z) {
  const b = waterU.seaBox.value, i = Math.floor((x - b.x) / b.z * MASK_N), j = Math.floor((z - b.y) / b.w * MASK_N);
  return i >= 0 && j >= 0 && i < MASK_N && j < MASK_N ? maskData[(j * MASK_N + i) * 4] : 0;
}
export const waterLakes = () => sheets.filter((s) => s.lake).map((s) => s.lake.id);
/**
 * A water material for the upland lakes (world/tarns.js, docs/beauty-and-discovery.md step 9): the lakes' and the sea's
 * own shader, sharing the water's light, sky, wind and rain, with no shore of its own (the land makes its shore, as the
 * sea's does) and its own ice (`frozen` 0..1: a tarn in snow country is frozen, as a lake there is).
 */
export function tarnMaterial(frozen = 0) {
  const m = sea.material; if (frozen) waterU.tIce.value = iceTexture();
  return asWater(new THREE.ShaderMaterial({ uniforms: Object.assign({}, m.uniforms, { isSea: { value: 0 }, uIce: { value: frozen }, lakeTint: { value: new THREE.Vector3(0.86, 1.0, 1.05) } }), vertexShader: m.vertexShader, fragmentShader: m.fragmentShader }));
}
