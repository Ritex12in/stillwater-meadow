// Fires, as they look: a ring of stones with split logs leaning together in it, embers, flames, sparks and smoke, all made
// in code. Each fire there is (features/campfire.js: where they stand, and whether they burn) is one of these.
import * as THREE from 'three';
import { TAU, damp, mulberry32 } from '../core/math.js';
import { std, weatherize, glowTex, windWayU } from '../core/materials.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { quality } from '../systems/quality.js';

const NOISE = `
  float h1(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  float fb(vec2 p) { return vn(p) * 0.58 + vn(p * 2.1 + 7.3) * 0.29 + vn(p * 4.3 + 3.1) * 0.13; }`;
// A sheet that turns to face you: about the upright mostly, leaning back a little as you look down on it. `aAt`: its place in the fire (x, z), and a number of its own.
const SHEET = `
  uniform float uWide, uTall, uFrom, uBlow; uniform vec3 uWay; attribute vec3 aAt; varying vec2 vP; varying float vS;
  ${BEND_GLSL}
  void main() {
    vP = vec2(position.x * 2.0, position.y); vS = aAt.z;
    vec4 at = modelMatrix * vec4(aAt.x, uFrom, aAt.y, 1.0);
    vec3 to = cameraPosition - at.xyz, ahead = normalize(vec3(to.x, 0.0, to.z)), side = vec3(ahead.z, 0.0, -ahead.x);
    vec3 up = normalize(vec3(0.0, 1.0, 0.0) + 0.5 * vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
    at.xyz += side * position.x * uWide * (1.0 + 0.25 * vS) + up * position.y * uTall * (1.0 - 0.3 * vS) + ahead * 0.1 + vec3(uWay.x, 0.0, uWay.y) * uBlow * position.y * position.y;
    gl_Position = projectionMatrix * bent(viewMatrix * at);
  }`;
const FLAME = `
  uniform float uTime, uLit; varying vec2 vP; varying float vS;${NOISE}
  void main() {
    float y = vP.y, t = uTime + vS * 9.0;
    float x = vP.x + (fb(vec2(vS * 3.0 + y * 1.4, t * 1.15)) - 0.5) * 1.5 * y; // (it leans and curls, more so the higher)
    float w = 0.62 * (1.0 - y) * (0.6 + 0.85 * sqrt(y)) + 0.015;
    float n = fb(vec2(x * 2.6 + vS * 5.0, y * 2.1 - t * 2.1));
    float f = 0.95 * (1.0 - abs(x) / w) + (n - 0.5) * 1.5 * (0.3 + y) + 0.12 - (1.0 - uLit) * (0.45 + y * 2.4);
    f *= smoothstep(0.0, 0.07, y);
    float a = smoothstep(0.04, 0.16, f), k = f - y * 0.28;
    if (a < 0.01) discard;
    vec3 c = mix(vec3(0.93, 0.2, 0.03), vec3(1.0, 0.5, 0.08), smoothstep(0.06, 0.26, k));
    c = mix(c, vec3(1.0, 0.8, 0.3), smoothstep(0.26, 0.5, k));
    c = mix(c, vec3(1.0, 0.96, 0.76), smoothstep(0.5, 0.86, k));
    gl_FragColor = vec4(c * a, a * 0.7);
  }`;
const SMOKE = `
  uniform float uTime, uLit; uniform vec3 uTint; varying vec2 vP; varying float vS;${NOISE}
  void main() {
    float y = vP.y, x = vP.x + (fb(vec2(y * 2.2 - uTime * 0.22, uTime * 0.13)) - 0.5) * 1.4 * y;
    float w = 0.16 + 0.62 * y, n = fb(vec2(x * 1.7, y * 2.6 - uTime * 0.42));
    float a = smoothstep(1.0, 0.1, abs(x) / w) * smoothstep(0.0, 0.16, y) * (1.0 - y) * smoothstep(0.28, 0.75, n) * uLit;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uTint, a * 0.5);
  }`;
const SPARKS = `
  uniform float uTime, uPx, uTall; attribute vec4 aSeed; varying float vA;
  ${BEND_GLSL}
  void main() {
    float k = fract(aSeed.x + uTime * aSeed.y), y = k * uTall;
    vec3 p = vec3(cos(aSeed.z) * 0.13 + sin(uTime * 1.9 + aSeed.z) * 0.16 * y, 0.25 + y, sin(aSeed.z) * 0.13 + cos(uTime * 1.6 + aSeed.w) * 0.16 * y);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = (1.0 - k) * step(0.35, fract(aSeed.w * 3.7 + floor(aSeed.x + uTime * aSeed.y) * 0.618));
    gl_Position = projectionMatrix * bent(mv); gl_PointSize = (0.022 + 0.02 * fract(aSeed.w)) * uPx * projectionMatrix[1][1] / max(0.2, -mv.z);
  }`;
const SPARK = 'uniform float uLit; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, a = (1.0 - d * d) * vA * uLit; if (a < 0.02) discard; gl_FragColor = vec4(vec3(1.0, 0.62, 0.22) * a, 1.0); }';

/** `n` sheets, each at its own place in the fire. */
function sheets(places) {
  const pos = [], at = [], idx = [];
  places.forEach((p, i) => { for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { pos.push(x, y, 0); at.push(...p); } idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 2.6); return g;
}
/** Some shapes in one, each with a colour of its own (`paint(y share 0..1)` for one that changes along it). */
export function painted(parts) {
  let n = 0; const G = parts.map(([g, c]) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return [q, c]; });
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), C = new THREE.Color(); let o = 0;
  for (const [g, c] of G) {
    const p = g.attributes.position.array; pos.set(p, o); g.computeBoundingBox(); const lo = g.boundingBox.min.y, up = Math.max(1e-6, g.boundingBox.max.y - lo);
    for (let i = 0; i < p.length; i += 3) { C.set(typeof c === 'function' ? c((p[i + 1] - lo) / up) : c); col[o + i] = C.r; col[o + i + 1] = C.g; col[o + i + 2] = C.b; }
    o += p.length;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.computeVertexNormals(); return out;
}
let stuff = null;
/** The materials all fires share, and the clocks in them. */
function shared() {
  if (stuff) return stuff;
  const uTime = { value: 0 }, uPx = { value: 900 }, uTint = { value: new THREE.Color('#9a9894') };
  return (stuff = { uTime, uPx, uTint, solid: weatherize(std('#ffffff', { vertexColors: true }), 'std') });
}

/**
 * A place for a fire, `r` metres to its stones: `{ g, lit, update(dt, t, on, look) }`. `g` stands with its foot at the ground;
 * `lit` (0..1) eases after `on`; `look` is `{ night: 0..1, wind: 0..1, low, near }` (near: false draws the stones and flames only).
 */
export function makeHearth({ r = 0.72, seed = 7 } = {}) {
  const M = shared(), R = mulberry32(seed), g = new THREE.Group(), k = r / 0.72, parts = [], greys = ['#8d8a82', '#7e7b75', '#9a958a', '#86827c'];
  const n = Math.round(11 * Math.sqrt(k));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (R() - 0.5) * 0.16, s = 0.13 + R() * 0.06, q = new THREE.DodecahedronGeometry(s, 0).scale(1.15, 0.72 + R() * 0.2, 0.95).rotateY(R() * TAU).translate(Math.cos(a) * r, 0.05 + R() * 0.02, Math.sin(a) * r), c = greys[i % 4];
    parts.push([q, c]);
  }
  parts.push([new THREE.CylinderGeometry(r * 0.8, r * 0.88, 0.05, 12).translate(0, 0.01, 0), '#2b2723']);
  const wood = (y) => (y < 0.45 ? '#7a5433' : y < 0.72 ? '#4a3020' : '#1d1613'); // (charred where they meet over the fire)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + R() * 0.4, lean = 0.62 + R() * 0.12, l = 0.62 * k * (0.9 + R() * 0.25), t = 0.05 + R() * 0.018;
    parts.push([new THREE.CylinderGeometry(t * 0.8, t, l, 5).translate(0, l / 2, 0).rotateZ(lean).rotateY(-a).translate(Math.cos(a) * l * Math.sin(lean) * 0.92, 0.03, Math.sin(a) * l * Math.sin(lean) * 0.92), wood]);
  }
  const solid = new THREE.Mesh(painted(parts), M.solid); solid.castShadow = solid.receiveShadow = true; g.add(solid);
  const emberMat = new THREE.MeshStandardMaterial({ color: '#2a1410', emissive: '#ff4a12', emissiveIntensity: 0, flatShading: true, roughness: 1 });
  const embers = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24 * k, 1).scale(1, 0.34, 1).translate(0, 0.05, 0), emberMat); g.add(embers);

  const uLit = { value: 0 }, uBlow = { value: 0 }, sheet = (frag, places, wide, tall, from, extra) => new THREE.Mesh(sheets(places), new THREE.ShaderMaterial(Object.assign({
    uniforms: Object.assign({ uTime: M.uTime, uTint: M.uTint, uLit, uBlow, uWay: windWayU, uWide: { value: wide }, uTall: { value: tall }, uFrom: { value: from } }, bendU), vertexShader: SHEET, fragmentShader: frag, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
  }, extra)));
  // (put over the picture by their own light, with a little of what is behind them kept: they show by day and glow by night)
  const flames = sheet(FLAME, [[0, 0, 0], [-0.13 * k, 0.08 * k, 0.55], [0.12 * k, 0.06 * k, 0.8], [0.02, -0.13 * k, 0.95]], 0.92 * k, 1.25 * k, 0.05, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const smoke = sheet(SMOKE, [[0, 0, 0]], 2.4 * k, 4.6 * k, 0.65 * k); flames.renderOrder = 3; smoke.renderOrder = 2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff8a3c', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); glow.position.y = 0.55 * k; glow.scale.set(4.6 * k, 4.2 * k, 1);
  const N = 34, seeds = new Float32Array(N * 4); for (let i = 0; i < N; i++) seeds.set([R(), 0.28 + R() * 0.4, R() * TAU, R() * 40], i * 4);
  const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); dots.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4)); dots.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2.4);
  const sparks = new THREE.Points(dots, new THREE.ShaderMaterial({ uniforms: Object.assign({ uTime: M.uTime, uPx: M.uPx, uLit, uTall: { value: 2.7 * k } }, bendU), vertexShader: SPARKS, fragmentShader: SPARK, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sparks.renderOrder = 4; g.add(flames, smoke, glow, sparks);
  const f = {
    g, lit: 0, flick: 1,
    update(dt, t, on, { night = 0, wind = 0.3, low = false, near = true } = {}) {
      f.lit = damp(f.lit, on ? 1 : 0, on ? 0.9 : 0.6, dt); const L = f.lit < 0.004 && !on ? (f.lit = 0) : f.lit;
      f.flick = 0.86 + Math.sin(t * 13 + seed) * 0.07 + Math.sin(t * 23.7) * 0.05 + Math.sin(t * 5.3 + seed) * 0.05;
      M.uTime.value = t; M.uPx.value = window.innerHeight * quality.dpr * 0.5; M.uTint.value.setRGB(0.6, 0.6, 0.59).multiplyScalar(0.28 + 0.72 * (1 - night)); // (one clock and one light for all of them)
      uLit.value = L; uBlow.value = (0.1 + wind * 0.7) * k; emberMat.emissiveIntensity = L > 0 ? 0.4 + L * 1.5 * f.flick : 0;
      flames.visible = L > 0.01; smoke.visible = near && !low && L > 0.02; sparks.visible = near && !low && L > 0.15; glow.visible = L > 0.01;
      glow.material.opacity = L * (0.16 + 0.42 * night) * f.flick;
    },
  };
  return f;
}
