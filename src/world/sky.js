// Gradient sky dome with sun, a phased moon, and a night sky drawn per pixel: stars that stay a
// pixel or two wide at any resolution and twinkle, a Milky Way band with dark dust lanes, and a
// moon with faint seas on its face; and over the cold country, the northern lights.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { GRADE_GLSL, brightEnd } from '../core/atmosphere.js';
import { CLOUD_GLSL, cloudU, cloudNoise } from './skyclouds.js';

export const skyU = {
  brightEnd: { value: brightEnd }, // (GRADE_GLSL's own)
  topColor: { value: new THREE.Color() },
  horizonColor: { value: new THREE.Color() },
  sunColor: { value: new THREE.Color() },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  moonDir: { value: new THREE.Vector3(0, 1, 0) },
  moonAmt: { value: 0 },
  moonPhase: { value: 0.5 },   // 0 new, 0.5 full, 1 new again
  stars: { value: 0 },         // how much of the night sky shows (0 by day or under cloud)
  sunDisc: { value: 1 },       // how much the sun's disc shows (none behind rain clouds)
  dusk: { value: 0 },          // how much a sunset's bands show (0 by day and night, and under rain clouds)
  uTime: { value: 0 },         // star twinkle clock (set with the lake's, so it slows with reduced motion)
  uPA: { value: 0.001 },       // the angle one screen pixel covers, so stars stay pin sharp
  aurora: { value: 0 },        // how strong the northern lights are (over cold country, on clear nights)
};

export let sky = null;

/** GLSL: a sunset's bands over a sky's colour `c` along a ray `d` (toward the sun a red-orange line on the horizon under gold, then pink; across the sky from it the
 * earth's blue-grey shadow on the horizon with the pink "belt of Venus" above it). The dome's own, and the water's that mirrors it (world/water.js). */
export const DUSK_GLSL = `
vec3 duskBands(vec3 c, vec3 d, vec3 sunDir, float dusk) {
  vec2 sh = normalize(sunDir.xz + vec2(1e-4)), dh = normalize(d.xz + vec2(1e-4));
  float above = smoothstep(-0.01, 0.015, d.y), toward = 0.5 + 0.5 * dot(sh, dh), hb = max(d.y, 0.0);
  float side = pow(toward, 2.2), away = pow(1.0 - toward, 2.0);
  vec3 band = mix(vec3(1.0, 0.36, 0.16), vec3(1.0, 0.66, 0.3), smoothstep(0.0, 0.06, hb));
  band = mix(band, vec3(0.96, 0.5, 0.62), smoothstep(0.06, 0.2, hb));
  c = mix(c, band, side * dusk * (1.0 - smoothstep(0.1, 0.34, hb)) * 0.75 * above);
  float belt = smoothstep(0.035, 0.09, hb) * (1.0 - smoothstep(0.12, 0.26, hb));
  c = mix(c, vec3(0.93, 0.6, 0.72), away * belt * dusk * 0.6);
  return mix(c, vec3(0.36, 0.4, 0.6), away * (1.0 - smoothstep(0.0, 0.05, hb)) * dusk * 0.45 * (1.0 - smoothstep(-3.0, 1.0, sunDir.y * 57.3)));
}
`;

// GLSL for the night sky (hash noise only, so it also runs on WebGL 1)
const NIGHT_GLSL = `
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vn3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h33(i).x, h33(i + vec3(1.0, 0.0, 0.0)).x, f.x), mix(h33(i + vec3(0.0, 1.0, 0.0)).x, h33(i + vec3(1.0, 1.0, 0.0)).x, f.x), f.y),
             mix(mix(h33(i + vec3(0.0, 0.0, 1.0)).x, h33(i + vec3(1.0, 0.0, 1.0)).x, f.x), mix(h33(i + vec3(0.0, 1.0, 1.0)).x, h33(i + vec3(1.0, 1.0, 1.0)).x, f.x), f.y), f.z);
}
float fbm3(vec3 p) { return vn3(p) * 0.5 + vn3(p * 2.03 + 5.1) * 0.3 + vn3(p * 4.1 + 9.7) * 0.2; }
// one shell of stars: one candidate per cell of a grid laid over the sky, most of them too faint to see
vec3 starShell(vec3 d, float sc, float pw, float gain, float seed, float boost) {
  vec3 p = d * sc, h = h33(floor(p) + seed);
  vec3 q = fract(p) - 0.5 - (h - 0.5) * 0.5;
  float r0 = uPA * sc, r2 = dot(q, q) / (r0 * r0);          // distance in pixels, squared
  float b = pow(h.x, pw) * gain * boost;
  float tw = 0.75 + 0.25 * sin(uTime * (1.3 + h.y * 3.5) + h.z * 60.0);
  vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.88, 0.72), h.z * h.z);
  return tint * b * tw * (exp(-r2 * 1.4) + exp(-r2 * 0.25) * 0.05);
}
vec3 nightSky(vec3 d) {
  // Milky Way: a warped band across the sky, brighter in a clumpy core, cut by dark dust lanes
  vec3 G = normalize(vec3(0.42, 0.38, 0.82));
  float f1 = fbm3(d * 3.0 + 1.7), f2 = fbm3(d * 7.5 + f1 * 2.0);
  float gw = dot(d, G) + (f1 - 0.5) * 0.16, band = exp(-gw * gw * 13.0);
  float core = band * smoothstep(0.3, 0.75, f1 * 0.5 + f2 * 0.6);
  float lane = smoothstep(0.45, 0.62, fbm3(d * 5.0 + vec3(9.0, 2.0, 5.0) + f2 * 1.2)) * exp(-gw * gw * 40.0);
  vec3 c = mix(vec3(0.09, 0.12, 0.24), vec3(0.2, 0.19, 0.24), smoothstep(0.45, 0.8, f2)) * (band * 0.25 + core * 0.55) * (1.0 - lane * 0.75);
  float boost = 1.0 + 1.5 * core;                            // more stars where the band is
  c += starShell(d, 150.0, 9.0, 0.55, 0.0, boost);
  c += starShell(d, 95.0, 15.0, 1.3, 17.3, boost);
  c += starShell(d, 52.0, 24.0, 2.6, 41.9, 1.0);
  return c * (1.0 - lane * 0.5);
}
`;

export function buildSky() {
  sky = new THREE.Mesh(
    new THREE.SphereGeometry(700, 32, 18),
    new THREE.ShaderMaterial({
      uniforms: Object.assign({}, skyU, cloudU),
      defines: { CLOUDS: 0, CSTEPS: 24, CLSTEPS: 2 },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position.z = gl_Position.w; // (behind everything, however far)
        }`,
      fragmentShader: GRADE_GLSL + `
        uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDir;
        uniform vec3 moonDir; uniform float moonAmt; uniform float moonPhase;
        uniform float stars; uniform float uTime; uniform float uPA; uniform float aurora; uniform float sunDisc; uniform float dusk;
        varying vec3 vDir;
        ` + DUSK_GLSL + NIGHT_GLSL + CLOUD_GLSL + `
        // the northern lights: curtains hanging in the northern sky (north is -z), folding slowly,
        // green below and fading to violet at their tops, made of fine vertical rays
        vec3 auroraSky(vec3 d) {
          float az = atan(d.x, -d.z);                       // 0 toward the north
          float north = smoothstep(1.9, 0.4, abs(az));      // mostly in the northern half of the sky
          float h = d.y;
          if (h < 0.02 || north <= 0.0) return vec3(0.0);
          float t = uTime * 0.035;
          float c = 0.0, top = 0.0;
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            // where the curtain hangs (its lower edge), wandering across the sky
            float edge = 0.1 + 0.16 * fi + 0.09 * (fbm3(vec3(az * 1.3 + fi * 4.7, t + fi, 2.0)) - 0.5) * 2.0;
            float above = h - edge;
            float sheet = smoothstep(-0.015, 0.02, above) * exp(-max(above, 0.0) * (5.0 - fi));
            float rays = 0.55 + 0.45 * vn3(vec3(az * 60.0 + fi * 13.0, t * 6.0, fi));
            float fold = smoothstep(0.35, 0.75, fbm3(vec3(az * 2.2 - t * 0.7 + fi * 9.1, fi * 3.3, t * 0.5)));
            c += sheet * rays * fold * (1.0 - fi * 0.25);
            top += sheet * rays * fold * smoothstep(0.0, 0.25, above);
          }
          vec3 green = vec3(0.25, 1.0, 0.55), violet = vec3(0.55, 0.35, 1.0);
          return (green * (c - top * 0.6) + violet * top) * north * 0.85;
        }
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          float above = smoothstep(-0.01, 0.015, h);
          vec3 c = mix(horizonColor, topColor, 1.0 - pow(1.0 - clamp(h, 0.0, 1.0), 4.0)); // (the blue comes well down the sky: pale only in a band over the horizon)
          c = mix(c, horizonColor * 0.92, smoothstep(0.0, -0.3, h));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          if (dusk > 0.01) c = duskBands(c, d, sunDir, dusk);
          if (stars > 0.01) c += nightSky(d) * stars * smoothstep(0.0, 0.12, h);
          if (aurora > 0.01) c += auroraSky(d) * aurora * stars;
          c += sunColor * (pow(s, 5.0) * 0.16 + pow(s, 40.0) * 0.3 + pow(s, 2.0) * 0.08) * (1.0 - 0.4 * max(h, 0.0)); // same glow as meadowHaze (core/atmosphere.js)
          c += sunColor * pow(s, 700.0) * 0.5 * above * sunDisc; // (the light close about the disc)
          c = mix(c, vec3(1.0, 0.97, 0.9) * (0.6 + 0.6 * sunColor) * mix(1.05, 2.6, smoothstep(0.03, 0.25, sunDir.y)), smoothstep(0.99935, 0.9997, s) * above * sunDisc); // (blinding high up; near the horizon a disc you can look at, in its own orange)
          // moon: a disc lit from one side according to its phase
          vec3 md = normalize(moonDir);
          float m = max(dot(d, md), 0.0);
          float illum = 0.5 - 0.5 * cos(moonPhase * 6.2831853);
          c += vec3(0.55, 0.64, 0.9) * (pow(m, 400.0) * 0.5 + pow(m, 60.0) * 0.3 + pow(m, 8.0) * 0.08) * moonAmt * above * (0.25 + 0.75 * illum);
          vec3 right = normalize(cross(md, vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(right, md);
          vec3 off = d - md * dot(d, md);
          float R = 0.042;                        // angular radius of the disc drawn below
          vec2 q = vec2(dot(off, right), dot(off, up)) / R;
          float disc = smoothstep(0.99905, 0.99918, m);
          float z = sqrt(max(0.0, 1.0 - dot(q, q)));
          float a = moonPhase * 6.2831853;
          vec3 sunSide = vec3(sin(a), 0.0, -cos(a));  // lit hemisphere turns as the phase advances
          float lit = smoothstep(-0.08, 0.08, dot(vec3(q, z), sunSide));
          float maria = fbm3(vec3(q * 2.6, 3.0));               // darker seas on the bright side
          vec3 moonCol = mix(vec3(0.16, 0.18, 0.24), vec3(0.97, 0.95, 0.87) * (1.0 - 0.2 * smoothstep(0.4, 0.68, maria)), lit);
          c = mix(c, moonCol, disc * moonAmt * above * mix(0.3, 1.0, lit)); // (the dark side only dims the sky behind it: in a twilight sky it is not a black disc)
          #if CLOUDS > 0
          vec4 cl = skyClouds(d, normalize(sunDir), horizonColor);
          c = c * (1.0 - cl.a) + cl.rgb;
          #endif
          gl_FragColor = vec4(meadowGrade(c), 1.0);
        }`,
    })
  );
  sky.renderOrder = 3; // (last of the solid things, so its clouds are worked out only where the sky shows: world/terrain.js updateGround)
  // keep the stars one or two pixels wide whatever the resolution or zoom
  const px = new THREE.Vector2();
  sky.onBeforeRender = (renderer, _scene, cam) => {
    if (!cam.isPerspectiveCamera) return;
    renderer.getDrawingBufferSize(px);
    skyU.uPA.value = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / cam.zoom) / 2) / Math.max(px.y, 1);
  };
  scene.add(sky);
}

/** The clouds in the dome: 0 none (the painted puffs of world/ambient.js instead), 1 painted, 2 volumetric, 3 finer. */
export function setSkyClouds(level) {
  const m = sky.material, D = m.defines, want = { CLOUDS: Math.min(level, 2), CSTEPS: level >= 3 ? 40 : 24, CLSTEPS: level >= 3 ? 4 : 2 };
  if (level > 0) cloudU.cNoise.value = cloudNoise();
  if (D.CLOUDS === want.CLOUDS && D.CSTEPS === want.CSTEPS && D.CLSTEPS === want.CLSTEPS) return;
  Object.assign(D, want); m.needsUpdate = true;
}

/** Moon phase for a date: 0 = new, 0.5 = full. */
export function moonPhaseOn(date) {
  const synodic = 29.530588853;
  const knownNew = Date.UTC(2000, 0, 6, 18, 14);
  const days = (date.getTime() - knownNew) / 86400000;
  return ((days / synodic) % 1 + 1) % 1;
}
