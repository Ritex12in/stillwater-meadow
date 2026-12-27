// Still pools in the swamp's low ground: dark peaty water lying in the land, its rim a little mud that runs out into the grass, the sky in it broken by the leaves above, duckweed on some.
// (Until 2026-12-27 each was a pale blue disc with fourteen corners, set level on the highest ground at its edge: its other side hung half a metre over the grass, and a player asked
// whether they were sheets of paper.) Where they lie is worked out with the rest of a square (world/wilds.js growBiome, poolIn here); drawn from fixed slots (world/biomethings.js).
import * as THREE from 'three';
import { TAU, mulberry32 } from '../core/math.js';
import { height } from '../core/shape.js';
import { snowU } from '../core/materials.js';
import { GRADE_GLSL, HAZE_GLSL, LAND_HAZE_GLSL } from '../core/atmosphere.js';
import { BEND_GLSL } from '../core/bend.js';
import { waterU, asWater, MIRROR_GLSL } from './water.js';
import { NOISE } from './rivers.js';

/** The ground may rise or fall by this much over one step, and stand out of the water's plane by this much (m): what is steeper or rougher holds no water. */
const TILT = 0.06, ROUGH = 0.07, WET = 0.72;
/**
 * Water in the ground at (x, z), `most` metres wide from its middle, or less where only less of the ground is even; null where none would stand. It lies as the ground there does (a pool that leans by
 * a hand's breadth over its whole width is seen by nobody, one that hangs over the grass by everybody). `turn`: which way its outline looks.
 */
export function poolIn(x, z, most, turn, v) {
  const mid = height(x, z), C = Math.cos(turn), Z = Math.sin(turn);
  for (const r of [most, most * 0.72, most * 0.52]) {
    if (r < 1) return null;
    const h = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => height(x + Math.cos(i * TAU / 8) * r * 0.9, z + Math.sin(i * TAU / 8) * r * 0.9)), m = h.reduce((a, b) => a + b, 0) / 8;
    const gx = h.reduce((a, b, i) => a + b * Math.cos(i * TAU / 8), 0) / 4 / (r * 0.9), gz = h.reduce((a, b, i) => a + b * Math.sin(i * TAU / 8), 0) / 4 / (r * 0.9);
    if (Math.hypot(gx, gz) > TILT || Math.abs(mid - m) > ROUGH || h.some((q, i) => Math.abs(q - m - (gx * Math.cos(i * TAU / 8) + gz * Math.sin(i * TAU / 8)) * r * 0.9) > ROUGH)) continue;
    const y = m + 0.05, lie = (a, b) => y + gx * a + gz * b;
    return { x, z, y, s: r, v, gx, gz, m16: new Float32Array([C * r, (gx * C - gz * Z) * r, -Z * r, 0, 0, 1, 0, 0, Z * r, (gx * Z + gz * C) * r, C * r, 0, x, y, z, 1]), at: (a, d) => ({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, y: lie(Math.cos(a) * d, Math.sin(a) * d) }) };
  }
  return null;
}
/** Is (x, z) in the water of one of these pools (`pad`: or so near it, m)? */
export const inPool = (pools, x, z, pad = 0) => pools.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (p.s * WET + pad) ** 2);

/** The sheet of a pool a metre wide from its middle: rings out to an uneven outline, each corner with how near the rim it is (0 middle .. 1 rim). */
export function poolSheet(variant) {
  const R = mulberry32(9700 + variant * 43), N = 24, P = [], rim = [], idx = [], w = [2, 3, 5].map((k) => [k, R() * TAU, 0.24 / k + R() * 0.12 / k]);
  const out = Array.from({ length: N }, (_, i) => w.reduce((a, [k, p, s]) => a + Math.sin((i / N) * TAU * k + p) * s, 1)), top = Math.max(...out);
  P.push(0, 0, 0); rim.push(0);
  for (const k of [0.5, 0.76, 1]) for (let i = 0; i < N; i++) { const a = (i / N) * TAU, r = out[i] / top * k; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); rim.push(k); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(0, 1 + j, 1 + i); for (let k = 0; k < 2; k++) { const a = 1 + k * N, b = a + N; idx.push(a + i, a + j, b + i, a + j, b + j, b + i); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 1)); g.setIndex(idx);
  return g;
}
const VERT = BEND_GLSL + `
  attribute float rim; uniform sampler2D tSnowLies; uniform vec3 uSnowLies;
  varying vec3 vWP; varying float vRim; varying float vSnowOn;
  void main() {
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWP = wp.xyz; vRim = rim; vSnowOn = texture2D(tSnowLies, (instanceMatrix[3].xz - uSnowLies.xy) * uSnowLies.z).r;
    gl_Position = projectionMatrix * bent(viewMatrix * wp);
  }`;
const FRAG = GRADE_GLSL + HAZE_GLSL + LAND_HAZE_GLSL + `
  uniform float uTime; uniform float uLight; uniform vec3 skyTop; uniform vec3 skyHorizon; uniform vec3 sunDir; uniform vec3 sunColor; uniform vec3 fogColor; uniform vec3 fogGlow; uniform vec3 fogSun;
  uniform float fogNear; uniform float fogFar;
  varying vec3 vWP; varying float vRim; varying float vSnowOn;` + NOISE + MIRROR_GLSL + `
  void main() {
    vec2 p = vWP.xz; float dist = length(cameraPosition - vWP);
    // the shore: uneven, the water first, then mud that runs out into the grass
    float e = vRim + (vn(p * 1.3) - 0.5) * 0.3 + (vn(p * 4.1 + 7.0) - 0.5) * 0.14, water = 1.0 - smoothstep(0.66, 0.73, e), a = (1.0 - smoothstep(0.78, 1.0, max(e, vRim))) * (1.0 - smoothstep(0.25, 0.55, vSnowOn));
    if (a < 0.01) discard;
    vec3 v = normalize(cameraPosition - vWP), n = normalize(vec3((vn(p * 2.1 + uTime * 0.12) - 0.5) * 0.05, 1.0, (vn(p * 2.1 + 31.0 - uTime * 0.1) - 0.5) * 0.05)), r = reflect(-v, n); r.y = abs(r.y);
    float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    // the sky in it, broken by the leaves of the wood it lies in
    vec3 skyc = mix(mirrorSky(r, r), vec3(0.12, 0.17, 0.08) * uLight, 0.2 + 0.6 * smoothstep(0.35, 0.65, vn(r.xz / (r.y + 0.25) * 1.7 + p * 0.12)));
    // brown-black over peat, the bed showing toward the shore
    vec3 c = mix(mix(vec3(0.075, 0.09, 0.055), vec3(0.23, 0.2, 0.12), smoothstep(0.38, 0.73, e)) * uLight, skyc, clamp(fres * 0.9 + 0.08, 0.0, 1.0));
    c += sunColor * pow(max(dot(r, normalize(sunDir)), 0.0), 220.0) * 0.8;
    // duckweed, drifted together in the corners of some
    float weed = smoothstep(0.55, 0.64, vn(p * 0.5 + 3.0) * 0.72 + vn(p * 2.3) * 0.28) * mix(1.0, smoothstep(0.3, 0.6, vn(p * 19.0)), smoothstep(30.0, 6.0, dist));
    c = mix(c, vec3(0.33, 0.42, 0.14) * (0.72 + 0.5 * vn(p * 27.0)) * uLight, weed * 0.88);
    c = mix(vec3(0.2, 0.18, 0.125) * (0.7 + 0.5 * vn(p * 6.0)) * uLight, c, water);
    c = mix(c, meadowHaze(fogColor, fogGlow, vWP - cameraPosition, fogSun), landHaze(smoothstep(fogNear, fogFar, dist), dist, vWP.y - cameraPosition.y, cameraPosition.y));
    gl_FragColor = vec4(meadowGrade(c), a);
  }`;
/** The one material of all the pools: one of the water's (it mirrors as much as the setting asks, world/water.js). */
export const poolMaterial = () => asWater(new THREE.ShaderMaterial({ uniforms: Object.assign({}, waterU, { tSnowLies: snowU.map, uSnowLies: snowU.at }), vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
