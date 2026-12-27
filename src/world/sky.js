// Gradient sky dome with sun, a phased moon, and a night sky drawn per pixel: stars that stay a
// pixel or two wide at any resolution and twinkle, a Milky Way band with dark dust lanes, and a
// moon with faint seas on its face; and over the cold country, the northern lights.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { readyApart } from '../core/ahead.js';
import { GRADE_GLSL, brightEnd } from '../core/atmosphere.js';
import { CLOUD_GLSL, cloudU, cloudNoise } from './skyclouds.js';
import { dipFrom } from '../core/bend.js';
import { skyTurn, poleWay } from '../systems/time.js';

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
  aurora: { value: 0 },        // how strong the northern lights are (in the far north and south, on clear nights)
  dip: { value: 0 },           // how far below the level of your eyes the horizon lies (its sine: core/bend.js)
  skyTurn: { value: skyTurn }, // (kept by systems/time.js: the stars turn about the pole)
  poleWay: { value: poleWay }, // (and which way the nearer pole lies)
};

/** The rock that is coming (world/asteroid.js sets these). rockIs: the tangent of its picture's half width; how far its disc shows; how bright it shines as a star; how its rim burns.
 * rockFlash: the way to where it came down, and how far the light of it has spread over the sky. rockDust: how far the dust of it has come over (on the far side of the ball). */
export const rockU = { rockTex: { value: null }, rockDir: { value: new THREE.Vector3(0, -1, 0) }, rockAcross: { value: new THREE.Vector3(1, 0, 0) }, rockUp: { value: new THREE.Vector3(0, 0, 1) }, rockIs: { value: new THREE.Vector4(0, 0, 0, 0) }, rockFlash: { value: new THREE.Vector4(0, 0, 0, 0) }, rockDust: { value: 0 }, rockEdge: { value: 0 } };
// GLSL for the rock in the sky: its picture is laid flat across the way to it
const ROCK_GLSL = `
uniform sampler2D rockTex; uniform vec3 rockDir, rockAcross, rockUp; uniform vec4 rockIs, rockFlash; uniform float rockEdge, rockDust;
vec4 rockOn(vec3 d) {
  float m = dot(d, rockDir); if (rockIs.y <= 0.0 || m <= 0.1) return vec4(0.0);
  vec2 q = vec2(dot(d, rockAcross), dot(d, rockUp)) / (m * rockIs.x); if (max(abs(q.x), abs(q.y)) >= 1.0) return vec4(0.0);
  // (its rim smoothed: its picture has hard edges)
  q = q * 0.5 + 0.5; float e = rockEdge, f = rockEdge * 0.4; vec4 t = texture2D(rockTex, q), s = t + texture2D(rockTex, q + vec2(e, f)) + texture2D(rockTex, q + vec2(-f, e)) + texture2D(rockTex, q - vec2(e, f)) + texture2D(rockTex, q + vec2(f, -e));
  return vec4(t.a > 0.98 ? t.rgb : s.rgb / max(s.a, 0.01), s.a * 0.2 * rockIs.y);
}
// \`h\`: how high over the horizon you see; \`rk\`: what rockOn gave
vec3 rockSky(vec3 c, vec3 d, float h, vec4 rk) {
  float m = dot(d, rockDir), above = smoothstep(-0.02, 0.02, h);
  if (rk.a > 0.0) { // (it hangs behind the air: the haze over the horizon veils its foot, and by day its dark side takes on the blue)
    float large = smoothstep(0.05, 0.3, rockIs.x), veil = rk.a * mix(0.3, 1.0, smoothstep(0.0, 0.05 + 0.25 * large, h)) * above;
    c = mix(c, c * mix(0.86, 0.2, large) + rk.rgb, veil);
  }
  if (rockIs.w > 0.0 && m > 0.05) { // (the glow about it, in the last days)
    float r = sqrt(max(1.0 / (m * m) - 1.0, 0.0)) / (rockIs.x * 0.62);
    c += vec3(1.0, 0.36, 0.12) * rockIs.w * (0.42 * exp(-max(r - 1.0, 0.0) * 5.0) + 0.16 * exp(-max(r - 1.0, 0.0) * 1.3)) * (1.0 - rk.a) * above;
  }
  if (rockIs.z > 0.01 && m > 0.99) { // (while it is a star: a glint, a little orange, larger and steadier than the others)
    vec2 q = vec2(dot(d, rockAcross), dot(d, rockUp)); float r = length(q), w = max(uPA * 1.4, 0.0013), tw = 0.9 + 0.1 * sin(uTime * 1.7);
    float ray = exp(-abs(q.x) / (w * 0.6)) * exp(-abs(q.y) / 0.0075) + exp(-abs(q.y) / (w * 0.6)) * exp(-abs(q.x) / 0.0075);
    c += (vec3(1.0, 0.8, 0.56) * exp(-r * r / (w * w)) * 2.4 + vec3(1.0, 0.5, 0.2) * (0.75 * exp(-r / 0.0052) + 0.2 * exp(-r / 0.02) + 0.65 * ray)) * rockIs.z * tw * above;
  }
  return c;
}
vec3 rockLight(vec3 c, vec3 d) { // (it has come down: the light of it, from there over the whole sky)
  float a = clamp(rockFlash.w * 2.4 - (1.0 - dot(d, rockFlash.xyz)) * 1.15, 0.0, 1.0); c = mix(c, mix(vec3(1.0, 0.62, 0.34), vec3(1.25, 1.2, 1.1), smoothstep(0.15, 0.8, a)), smoothstep(0.0, 0.7, a));
  if (rockDust > 0.0) { // (and the dust, up from the horizon all round, dark, its brow still lit)
    float n = fbm3(vec3(normalize(d.xz + 1e-4) * 3.2, d.y * 3.0 - uTime * 0.06)), under = rockDust * 1.5 - 0.17 + (n - 0.5) * 0.34 - d.y;
    c = mix(c, mix(vec3(0.62, 0.34, 0.2), vec3(0.085, 0.055, 0.06), smoothstep(-0.02, 0.34, under)) * (0.7 + 0.6 * n), smoothstep(-0.05, 0.05, under));
  }
  return c;
}
`;

export let sky = null;

/** GLSL: a sunset's bands over a sky's colour `c` along a ray `d` (toward the sun a red-orange line on the horizon under gold, then pink; across the sky from it the
 * earth's blue-grey shadow on the horizon with the pink "belt of Venus" above it). The dome's own, and the water's that mirrors it (world/water.js). */
export const DUSK_GLSL = `
vec3 duskBands(vec3 c, vec3 d, vec3 sunDir, float dusk) {
  vec2 sh = normalize(sunDir.xz + vec2(1e-4)), dh = normalize(d.xz + vec2(1e-4));
  float above = smoothstep(-0.035, -0.012, d.y), toward = clamp(0.5 + 0.5 * dot(sh, dh), 0.0, 1.0), hb = max(d.y, 0.0); // (just across from the sun it was a hair below nothing, and its power no number: black specks down the sky and the sea, in a line)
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
// a star of its own at a place by the pole (the stars' globe seen from above): larger than the others and steady
float lone(vec2 d, vec2 at) { float r = length(d - at) / uPA; return exp(-r * r * 0.3) + exp(-r * r * 0.02) * 0.08; }
vec3 nightSky(vec3 d) {                                       // (d: a way among the stars, the north pole at y)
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
  c *= 1.0 - lane * 0.5;
  // the star that never moves, over the north pole: it shows you north, and stands as high as you are north. In the south a small cross, whose long beam points at the pole
  if (d.y > 0.97) c += vec3(0.86, 0.93, 1.0) * 3.2 * lone(d.xz, vec2(0.0));
  if (d.y < -0.95) c += vec3(0.9, 0.94, 1.0) * 2.4 * (lone(d.xz, vec2(0.0, 0.09)) + lone(d.xz, vec2(0.008, 0.2)) + lone(d.xz, vec2(-0.05, 0.14)) + 0.7 * lone(d.xz, vec2(0.055, 0.15)));
  return c;
}
`;

/** GLSL: a way to look, measured up from the horizon you see and not from the level of your eyes: from a height the horizon lies well below that, and all that stands over
 * it (the pale band, a sunset's colours, the last clouds) has to come down to it, or a wide belt of bare haze lies between it and the land. Near the zenith nothing moves. */
const OVER_GLSL = 'uniform float dip; vec3 over(vec3 d) { float h = (d.y + dip) / (1.0 + dip), k = sqrt(max(1.0 - h * h, 0.0) / max(1.0 - d.y * d.y, 1e-5)); return vec3(d.x * k, h, d.z * k); }\n';

export function buildSky() {
  sky = new THREE.Mesh(
    new THREE.SphereGeometry(700, 32, 18),
    new THREE.ShaderMaterial({
      uniforms: Object.assign({}, skyU, rockU, cloudU, laidU),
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
        uniform sampler2D cPicture; uniform vec4 cPix;
        varying vec3 vDir;
        ` + OVER_GLSL + DUSK_GLSL + NIGHT_GLSL + ROCK_GLSL + CLOUD_GLSL + `
        uniform mat3 skyTurn; uniform vec2 poleWay;
        // the northern lights: curtains hanging in the sky toward the nearer pole, folding slowly,
        // green below and fading to violet at their tops, made of fine vertical rays
        vec3 auroraSky(vec3 d) {
          float az = atan(d.z * poleWay.x - d.x * poleWay.y, dot(d.xz, poleWay)); // 0 toward the pole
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
          vec3 d = normalize(vDir), o = over(d);
          float h = o.y;
          float above = smoothstep(-0.035, -0.012, h); // (a little below the horizon, or a strip of bare haze showed between a sunset's red and the edge of the sea)
          vec3 c = mix(horizonColor, topColor, 1.0 - pow(1.0 - clamp(h, 0.0, 1.0), 4.0)); // (the blue comes well down the sky: pale only in a band over the horizon)
          c = mix(c, horizonColor * 0.92, smoothstep(-0.12, -0.5, h)); // (just under the horizon it is the haze's own colour, so that no line shows where the land or the sea ends)
          float s = max(dot(d, normalize(sunDir)), 0.0);
          if (dusk > 0.01) c = duskBands(c, o, sunDir, dusk);
          vec4 rk = rockOn(d); // (the rock on its way stands before the stars, the sun and the moon, and behind the clouds)
          if (stars > 0.01) c += nightSky(skyTurn * d) * stars * smoothstep(0.0, 0.12, h) * (1.0 - rk.a);
          if (aurora > 0.01) c += auroraSky(o) * aurora * stars;
          float near = pow(s, 40.0), hi = smoothstep(0.12, 0.3, sunDir.y) * sunDisc;
          c += sunColor * (pow(s, 5.0) * 0.16 + near * 0.3 * (1.0 - hi) + pow(s, 2.0) * 0.08) * (1.0 - 0.4 * max(h, 0.0)); // same glow as meadowHaze (core/atmosphere.js)
          c = mix(c, vec3(1.12, 1.07, 0.98), near * 0.45 * hi); // (a sun well up turns the blue about it white: laid on top of the blue, its light filled the green before the red, and the halo was minty)
          c += sunColor * pow(s, 700.0) * 0.5 * above * sunDisc; // (the light close about the disc)
          c = mix(c, vec3(1.0, 0.97, 0.9) * (0.6 + 0.6 * sunColor) * mix(1.05, 2.6, smoothstep(0.03, 0.25, sunDir.y)), smoothstep(0.99935, 0.9997, s) * above * sunDisc * (1.0 - rk.a)); // (blinding high up; near the horizon a disc you can look at, in its own orange)
          // moon: a ball lit from where the sun stands, so its phase and the way its horns point come of themselves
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
          vec3 sd = normalize(sunDir), sunSide = vec3(dot(sd, right), dot(sd, up), -dot(sd, md));
          float lit = smoothstep(-0.08, 0.08, dot(vec3(q, z), sunSide));
          float maria = fbm3(vec3(q * 2.6, 3.0));               // darker seas on the bright side
          vec3 moonCol = mix(vec3(0.16, 0.18, 0.24), vec3(0.97, 0.95, 0.87) * (1.0 - 0.2 * smoothstep(0.4, 0.68, maria)), lit);
          c = mix(c, moonCol, disc * moonAmt * above * mix(0.3, 1.0, lit) * (1.0 - rk.a)); // (the dark side only dims the sky behind it: in a twilight sky it is not a black disc)
          if (rockIs.y + rockIs.z > 0.0) c = rockSky(c, d, h, rk);
          #if CLOUDS >= 2
          vec2 at = gl_FragCoord.xy * cPix.xy, e1 = cPix.zw, e2 = vec2(e1.x, -e1.y); // (four looks close about the place: what one dot of the small picture has more than the next is not seen)
          vec4 cl = 0.25 * (texture2D(cPicture, at + e1) + texture2D(cPicture, at - e1) + texture2D(cPicture, at + e2) + texture2D(cPicture, at - e2));
          #elif CLOUDS == 1
          vec4 cl = skyClouds(o, over(normalize(sunDir)), horizonColor);
          #endif
          #if CLOUDS > 0
          c = c * (1.0 - cl.a) + cl.rgb;
          #endif
          c = skyMist(c, h, horizonColor + sunColor * (pow(s, 5.0) * 0.16 + near * 0.3 + s * s * 0.08)); // (or a hill lost in the fog stood out against a blue sky)
          if (rockFlash.w + rockDust > 0.0) c = rockLight(c, d);
          gl_FragColor = vec4(meadowGrade(c), 0.5 - 0.5 * smoothstep(-0.14, -0.05, sunDir.y) * (1.0 - disc * moonAmt * above * lit)); // (its alpha: what may shine as a lamp does, systems/post.js SHINE. The moon and the stars, but not the bright sky about a low sun. A half is all of it, and never more: by that the clouds know where the sky is seen, below)
        }`,
    })
  );
  sky.renderOrder = 3; // (last of the solid things, so its clouds are worked out only where the sky shows: world/terrain.js updateGround)
  // keep the stars one or two pixels wide whatever the resolution or zoom
  sky.onBeforeRender = (renderer, _scene, cam) => {
    if (!cam.isPerspectiveCamera) return;
    renderer.getDrawingBufferSize(px); skyU.dip.value = dipFrom(cam.matrixWorld.elements[13]);
    skyU.uPA.value = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / cam.zoom) / 2) / Math.max(px.y, 1);
  };
  scene.add(sky);
  buildClouds();
}
const px = new THREE.Vector2();

// ── The volumetric clouds, ahead of the picture ──
// They are worked out before each frame on a picture of their own, half as wide and half as high, and the dome lays that over its blue. A quarter of the dots, so each may be looked into more closely than dot for
// dot in the dome (as it was until 2026-12-27), where the edge of every cloud was a pattern of dots. A cloud has no line so sharp that it would be missed.
// Behind trees and hills they need not be known. Where the sky did not show in the last frame, nor close by, what was there is carried on, turned with the view, and looked into anew a patch at a time; if a trunk
// has just moved out of the way, that is what one sees for the length of a frame.
const apart = { mesh: null, stage: new THREE.Scene(), pictures: [], had: 0, turn: 0, view: new THREE.Matrix4() }; // (two pictures by turns, this frame's and the last; had: how many hold something; view: the last frame's, without where it stood)
/** How the dome finds them: the picture, one over the size of what is drawn, and how far apart the four looks into it are. */
const laidU = { cPicture: { value: null }, cPix: { value: new THREE.Vector4() } };
function buildClouds() {
  apart.mesh = new THREE.Mesh(sky.geometry, new THREE.RawShaderMaterial({ // (a raw one, or its shader would be made twice: core/ahead.js readyApart)
    glslVersion: THREE.GLSL3, side: THREE.BackSide, depthTest: false, depthWrite: false, defines: { CLOUDS: 2, CSTEPS: 24, CLSTEPS: 2 },
    uniforms: Object.assign({ dip: skyU.dip, sunDir: skyU.sunDir, horizonColor: skyU.horizonColor, cScene: { value: null }, cLast: { value: null }, cWas: { value: apart.view }, cDot: { value: new THREE.Vector3() }, cTurnOf: { value: 0 } }, cloudU),
    vertexShader: 'uniform mat4 modelViewMatrix, projectionMatrix; in vec3 position; out vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = 0.0; }',
    fragmentShader: `precision highp float; precision highp int; uniform vec3 sunDir, horizonColor, cDot; uniform sampler2D cScene, cLast; uniform mat4 cWas; uniform int cTurnOf; in vec3 vDir; out vec4 oColor;
      ` + OVER_GLSL + CLOUD_GLSL + `
      // (cDot: one over the size of the frame, and whether there was one before this. Of each sixteen patches of eight dots square one is looked into anew, seen or not)
      bool hidden(vec3 d, out vec2 at) {
        vec4 q = cWas * vec4(d, 0.0); at = q.xy / q.w * 0.5 + 0.5; ivec2 c = ivec2(gl_FragCoord.xy) >> 3;
        if (cDot.z < 0.5 || q.w <= 0.0 || min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0 || (c.x + c.y * 5 + cTurnOf) % 16 == 0) return false;
        for (int i = 0; i < 5; i++) if (textureLod(cScene, at + (i < 4 ? vec2(i & 1, i >> 1) * 7.0 - 3.5 : vec2(0.0)) * cDot.xy, 0.0).a < 0.7) return false;
        return true;
      }
      void main() { vec2 at; vec3 d = over(normalize(vDir)); oColor = d.y < 0.012 ? vec4(0.0) : hidden(vDir, at) ? textureLod(cLast, at, 0.0) : skyClouds(d, over(normalize(sunDir)), horizonColor); }`,
  }));
  apart.mesh.material.userData.slow = true; apart.mesh.frustumCulled = false; apart.stage.add(apart.mesh);
}
/** What is to have its shader made at the start though it is not in the scene (main.js askAll). */
export const cloudsApart = () => (sky.material.defines.CLOUDS >= 2 ? [apart.mesh] : []);
/** Before each frame: the volumetric clouds as this camera sees them. `last`: the frame before this one, if it is at hand (systems/post.js lastPicture). */
export function drawSkyClouds(renderer, camera, last) {
  if (sky.material.defines.CLOUDS < 2) return; if (!readyApart(apart.mesh, camera)) { laidU.cPicture.value = null; return; } // (a clear sky for the second it takes, when they have just been chosen)
  renderer.getDrawingBufferSize(px); const w = Math.ceil(px.x / 2), h = Math.ceil(px.y / 2), ext = renderer.extensions, U = apart.mesh.material.uniforms, P = apart.pictures;
  if (!P.length) for (let k = 0; k < 2; k++) P.push(new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType })); // (a silver edge is brighter than white)
  else if (P[0].width !== w || P[0].height !== h) { P.forEach((t) => t.setSize(w, h)); apart.had = 0; }
  if (camera.parent === null) camera.updateMatrixWorld(); skyU.dip.value = dipFrom(camera.matrixWorld.elements[13]); P.reverse();
  U.cScene.value = last; U.cLast.value = P[1].texture; U.cDot.value.set(1 / px.x, 1 / px.y, last && apart.had ? 1 : 0); U.cTurnOf.value = apart.turn = (apart.turn + 1) % 16;
  laidU.cPicture.value = P[0].texture; laidU.cPix.value.set(1 / px.x, 1 / px.y, 0.3 / w, 0.3 / h); apart.mesh.position.copy(sky.position);
  const was = renderer.getRenderTarget(); renderer.setRenderTarget(P[0]); renderer.render(apart.stage, camera); renderer.setRenderTarget(was); apart.had = 1;
  apart.view.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix);
}

/** The clouds in the dome: 0 none (the painted puffs of world/ambient.js instead), 1 painted, 2 volumetric, 3 finer. */
export function setSkyClouds(level) {
  const m = sky.material, D = m.defines, want = { CLOUDS: Math.min(level, 2), CSTEPS: level >= 3 ? 40 : 24, CLSTEPS: level >= 3 ? 4 : 2 };
  if (level > 0) cloudU.cNoise.value = cloudNoise();
  if (D.CLOUDS === want.CLOUDS && D.CSTEPS === want.CSTEPS && D.CLSTEPS === want.CLSTEPS) return;
  Object.assign(D, want); m.needsUpdate = true;
  if (level >= 2) { Object.assign(apart.mesh.material.defines, want); apart.mesh.material.needsUpdate = true; }
}
