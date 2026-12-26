// The rock in the sky (docs/around-the-world.md, "The 80 days"), from the first new star to the last red evening. Where it
// stands and how large it looks is reckoned in systems/doom.js; here it is made to be seen.
//
// It is the rock of the opening (opening/rock.js), turning slowly, lit by the sun from where the sun stands. It is drawn
// into a picture of its own, and the sky's dome lays that picture into the sky it paints (world/sky.js: rockSky), in front
// of the stars and behind the clouds, so no mountain and no far plane ever cuts it. While it is only a star the dome draws
// a glint. Its stone is worked out once, into a cube of pictures about it: so it may be as large as a quarter of the sky and
// turn in every frame, and costs no more than any other thing.
//
// With it come the red days: from the 60th on the light and the colours of the sky turn, slowly, and in the last nights the
// rock itself is the brightest light there is (redden, called by main.js before the colours are handed out).
import * as THREE from 'three';
import { clamp, smooth, lerp } from '../core/math.js';
import { hooks } from '../core/state.js';
import { player } from '../characters/player.js';
import { daysGone } from '../systems/clock.js';
import { doom, stepDoom } from '../systems/doom.js';
import { sunDir, lightDir, solar } from '../systems/time.js';
import { onQualityChange } from '../systems/quality.js';
import { wx } from '../systems/weather.js';
import { rockData, ROCK_STONE, ROCK_LIGHT } from '../opening/rock.js';
import { NOISE3 } from './globelook.js';
import { rockU } from './sky.js';
import { flashNow } from './meteors.js';

const HEAD = 'precision highp float; precision highp int;';
/** How much of its picture the rock fills: its middle radius, to half the picture's width. */
export const FILLS = 0.62; // (larger, and its longest corner, 1.56 of its radius out, is cut off by the edge)
const U = { uSun: { value: new THREE.Vector3(0, 0, 1) }, uTurn: { value: new THREE.Matrix3() }, uStone: { value: null }, uGlow: { value: 0 }, uFit: { value: FILLS }, uFine: { value: 0 }, uDim: { value: new THREE.Vector3(1, 1, 1) } };

// ── Its stone, once ────────────────────────────────────────────
// Each face of the cube sees the rock from its middle outward: its grain (how it turns the way the stone faces) in three channels, how light the stone is in the fourth.
// Small craters, thousands of them, are what tells you how large it is. Each lies in a cell of space of its own, so one look finds it: a bowl with a sharp lip.
const POCKS = `
vec3 lot3(ivec3 p) { uvec3 v = uvec3(p) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v & 65535u) / 65535.0; }
vec4 pocks(vec3 x, float share) {
  vec3 c = floor(x), a = lot3(ivec3(c)), b = lot3(ivec3(c) + 71); if (b.x > share) return vec4(0.0);
  float r = 0.13 + 0.21 * b.y * b.y; vec3 v = x - c - 0.5 - (a - 0.5) * (1.0 - 2.6 * r); float d = length(v) / r; if (d > 1.3) return vec4(0.0);
  return vec4(v / (d * r + 1e-4) * (d < 1.0 ? 1.25 * d : -0.7 * (1.3 - d) / 0.3), d < 1.0 ? -0.3 * (1.0 - d * d) : 0.35 * (1.3 - d) / 0.3);
}`;
const BAKE = new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, uniforms: { uFace: { value: new THREE.Matrix3() } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  vertexShader: `${HEAD} in vec3 aAt; uniform mat3 uFace; out vec3 vAt; void main() { vec3 p = uFace * aAt; vAt = aAt; gl_Position = vec4(p.xy, 0.0, p.z); }`,
  fragmentShader: `${HEAD} in vec3 vAt; out vec4 o; ${NOISE3}${ROCK_STONE}${POCKS} void main() {
    float s = skin(vAt); vec4 p = pocks(vAt * 3.6, 0.8) + pocks(vAt.zxy * 5.0 + 3.4, 0.85) + pocks(vAt.yzx * 8.0 + 9.7, 0.85) + pocks(vAt * 13.0 + 5.2, 0.8) * 0.95 + pocks(vAt.zxy * 21.0 + 1.6, 0.75) * 0.9;
    o = vec4((grain(vAt, s) * 0.72 + p.xyz * 0.8) * 0.4 + 0.5, clamp(s + p.w, 0.0, 1.0)); }`,
});
/** The six faces as a cube map has them: which way of the rock runs across, which up, and which out. */
const SIDES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];

const LOOK = new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, uniforms: U, side: THREE.DoubleSide, blending: THREE.NoBlending,
  vertexShader: `${HEAD} in vec3 aAt; in vec3 aOut; in float aOpen; uniform mat3 uTurn; uniform float uFit; out vec3 vAt, vOut; out float vOpen, vRust; ${NOISE3}${ROCK_STONE}
    void main() { vec3 p = uTurn * aAt; vAt = aAt; vOut = uTurn * aOut; vOpen = aOpen; vRust = rusty(aAt); gl_Position = vec4(p.xy * uFit / (1.0 - p.z * 0.16), -p.z * 0.4, 1.0); }`,
  fragmentShader: `${HEAD} precision highp samplerCube; in vec3 vAt, vOut; in float vOpen, vRust; out vec4 o; uniform vec3 uSun; uniform mat3 uTurn; uniform samplerCube uStone; uniform float uGlow, uFine; uniform vec3 uDim; ${ROCK_LIGHT}
    // (its stone once more, much finer, for when it fills the sky: a noise and which way it rises)
    float hh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
    vec4 finer(vec3 x) {
      vec3 i = floor(x), f = fract(x), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f); vec2 o = vec2(0.0, 1.0);
      float a = hh(i), b = hh(i + o.yxx), c = hh(i + o.xyx), d = hh(i + o.yyx), e = hh(i + o.xxy), g = hh(i + o.yxy), h = hh(i + o.xyy), k = hh(i + o.yyy);
      float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = b + c + e - a - d - g - h + k;
      return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z, du * (vec3(k1, k2, k3) + u.yzx * vec3(k4, k5, k6) + u.zxy * vec3(k6, k4, k5) + k7 * u.yzx * u.zxy));
    }
    void main() {
      vec4 q = texture(uStone, vAt); vec3 face = normalize(vOut), g = (q.xyz - 0.5) * 2.5;
      if (uFine > 0.0) { vec4 a = finer(vAt * 31.0), b = finer(vAt * 74.0 + 7.0), c = finer(vAt * 173.0 + 3.0); g += (a.yzw * 0.2 + b.yzw * 0.2 + c.yzw * 0.24) * uFine; q.w = clamp(q.w + ((a.x - 0.5) * 0.3 + (b.x - 0.5) * 0.24 + (c.x - 0.5) * 0.2) * uFine - 0.16 * uFine * smoothstep(0.1, 0.0, abs(a.x - 0.5)), 0.0, 1.0); }
      vec3 n = normalize(face - uTurn * g);
      vec3 c = rockLight(q.w, vRust, n, face, uSun, vOpen, 1.0 + uGlow * 5.0);
      // (the nearer, the darker its stone beside the sky it covers, and a little of the red air is before it)
      c = pow(1.0 - exp(log(1.0 - min(pow(c, vec3(2.2)), 0.996)) * uDim), vec3(0.4545));
      // (in the last days its rim burns, and the deep places in it with it)
      float edge = pow(1.0 - clamp(face.z, 0.0, 1.0), 2.4), deep = smoothstep(0.62, 0.26, vOpen);
      c += vec3(1.0, 0.33, 0.09) * uGlow * uGlow * (edge * 0.55 + deep * 0.5 * (0.4 + 0.6 * q.w));
      o = vec4(c, 1.0);
    }`,
});

const geometry = (M) => {
  const { data, index } = rockData(5, M), g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(data, 7);
  g.setAttribute('aAt', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aOut', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('aOpen', new THREE.InterleavedBufferAttribute(b, 1, 6)); g.setAttribute('position', g.attributes.aAt);
  g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
};
let renderer = null, able = false, /* (its shaders need WebGL2; without it, it stays a star, a bright one) */ stone = null, fine = null, plain = null, picture = null, stage = null, eye = null, mesh = null, tier = 2, drawnAt = -1;
/** Draw with the renderer, and leave it as it was. */
function aside(fn) {
  const to = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), was = renderer.autoClear, alpha = renderer.getClearAlpha(), c = renderer.getClearColor(new THREE.Color());
  renderer.autoClear = true; renderer.setClearColor(0x000000, 0); fn(); renderer.setRenderTarget(to, face); renderer.autoClear = was; renderer.setClearColor(c, alpha);
}
function make() {
  fine = geometry(tier > 1 ? 84 : 56); plain = geometry(26); stage = new THREE.Scene(); stage.autoUpdate = false; eye = new THREE.Camera(); mesh = new THREE.Mesh(fine, LOOK); mesh.frustumCulled = false; stage.add(mesh);
  const n = [256, 512, 768, 1024][tier]; stone = new THREE.WebGLCubeRenderTarget(n, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  aside(() => {
    mesh.material = BAKE; SIDES.forEach(([a, b, c], k) => { BAKE.uniforms.uFace.value.set(...a, ...b, ...c); BAKE.uniformsNeedUpdate = true; stone.texture.generateMipmaps = k === 5; renderer.setRenderTarget(stone, k); renderer.render(stage, eye); });
    mesh.material = LOOK;
  });
  U.uStone.value = stone.texture;
}
/** How fine its picture must be for how large it looks. */
const fineness = (size) => { const deg = size * 57.3, n = deg < 3.2 ? 256 : deg < 8 ? 512 : deg < 17 ? 1024 : 2048; return Math.min(n, [512, 1024, 1536, 2048][tier]); };

// ── The frame it is drawn in: toward you, across and up ────────
const across = new THREE.Vector3(), upward = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), s3 = new THREE.Vector3();
function frame() {
  // (its own upright turns with the sky, as a thing among the stars: near enough the way the sun's path runs)
  across.crossVectors(doom.dir, Y); if (across.lengthSq() < 1e-4) across.set(1, 0, 0); across.normalize(); upward.crossVectors(across, doom.dir);
}
/** How far it has turned: a turn in five minutes while it is small; the larger it looks, the slower, as great things do. */
const turned = (gone) => { const t = gone * 1200, slow = 80 * 1200; return (t * 0.021 * (1 - 0.42 * (t / slow))) % (Math.PI * 2); };
const T = { a: 0 };
function draw() {
  const size = doom.size, n = fineness(size);
  if (!picture || picture.width !== n) { if (picture) picture.dispose(); const small = n <= 512; picture = new THREE.WebGLRenderTarget(n, n, { generateMipmaps: small, minFilter: small ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter }); rockU.rockTex.value = picture.texture; drawnAt = -1; }
  mesh.geometry = size * 57.3 < 4 ? plain : fine;
  // the light: from where the sun stands, but never quite from behind, or for a week there would be nothing to see
  s3.set(sunDir.dot(across), sunDir.dot(upward), -sunDir.dot(doom.dir)); s3.z = Math.max(s3.z, 0.12 + 0.2 * smooth(0.6, 1, -s3.z)); U.uSun.value.copy(s3.normalize());
  const a = (T.a = turned(daysGone())), c = Math.cos(a), s = Math.sin(a), c2 = Math.cos(0.5), s2 = Math.sin(0.5); U.uTurn.value.set(c, 0, s, s * s2, c2, -c * s2, -s * c2, s2, c * c2);
  const near = smooth(0.05, 0.22, size), e = 1 - near * (0.4 + 0.26 * smooth(-4, 14, solar.sunElev)); U.uDim.value.set(e, e * (1 - 0.1 * near), e * (1 - 0.18 * near)); // (a white mountain in a bright sky looked like foil)
  U.uGlow.value = doom.glow; U.uFit.value = FILLS; U.uFine.value = tier ? smooth(0.05, 0.2, size) : 0; rockU.rockEdge.value = 0.75 / n;
  aside(() => { renderer.setRenderTarget(picture); renderer.render(stage, eye); });
}
/** Its picture as it stands now (`null` while it is only a star), and the way to the sun in it (z toward you). For a telescope: features/observatory and the like. */
export const rockPicture = () => (picture ? { texture: picture.texture, sun: U.uSun.value } : null);
/** It drawn into a picture of your own, `fit` of its half width large, whatever it looks like in the sky (the telescope shows it before it is a disc). `sun`: the way to the sun, z toward you. */
export function drawRock(target, { fit = FILLS, sun = null, glow = doom.glow } = {}) {
  if (!able) return; if (!mesh) make(); mesh.geometry = fine; const was = U.uSun.value.clone(); if (sun) U.uSun.value.copy(sun).normalize(); U.uFit.value = fit; U.uGlow.value = glow; U.uFine.value = 0.35; U.uDim.value.set(1, 1, 1);
  const a = turned(daysGone()), c = Math.cos(a), s = Math.sin(a), c2 = Math.cos(0.5), s2 = Math.sin(0.5); U.uTurn.value.set(c, 0, s, s * s2, c2, -c * s2, -s * c2, s2, c * c2);
  aside(() => { renderer.setRenderTarget(target); renderer.render(stage, eye); }); U.uSun.value.copy(was); U.uFit.value = FILLS;
}

// ── The red days ───────────────────────────────────────────────
const c1 = new THREE.Color(), RED = { top: '#6a2a34', horizon: '#ff7a48', glow: '#ff5a2a', light: '#ff9a6a', sky: '#d07a6a', ground: '#6a3a2c', cloud: '#ff9a78' }, lum = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
/** Turn a colour toward another by a share, keeping how light it is (so night stays night). */
const toward = (c, hex, k, lift = 1) => { c1.set(hex); c.lerp(c1.multiplyScalar(Math.min(2.2, ((lum(c) + 0.015) / lum(c1)) * lift)), k); };
let nightLit = 0;
/** How much of the light by night comes from the rock (0..1). */
export const rockLit = () => nightLit;
/** The colours of the sky and the light as the last weeks have them; called by main.js once the weather and the country have had their say. */
export function redden(cur) {
  const k = doom.red, low = 1 - smooth(4, 40, solar.sunElev);
  if (k > 0.002) {
    const day = k * (0.42 + 0.3 * low); // (most in the mornings and the evenings: at noon there is still some blue, till the end)
    toward(cur.top, RED.top, day * 0.8); toward(cur.horizon, RED.horizon, day, 0.98); toward(cur.glow, RED.glow, k * 0.6); toward(cur.light, RED.light, day * 0.85, 0.98);
    toward(cur.hemiSky, RED.sky, day * 0.8); toward(cur.hemiGround, RED.ground, day * 0.6); toward(cur.cloud, RED.cloud, day * 0.8);
    cur.fogFar *= 1 - 0.18 * k; cur.lightI *= 1 - 0.1 * k * cur.day;
  }
  // by night: as much of it as the sun lights, and as large as it is
  const dark = 1 - smooth(-7, 1, solar.sunElev), up = smooth(-0.3 * doom.size, 0.15 + 0.6 * doom.size, doom.dir.y), full = 0.5 - 0.5 * doom.dir.dot(sunDir), big = clamp((doom.size / 0.06) ** 0.8, 0, 1.6);
  nightLit = doom.on ? dark * up * (0.25 + 0.75 * full) * Math.min(1, big) : 0;
  if (nightLit > 0.01) {
    const s = nightLit * smooth(0.02, 0.09, doom.size); lightDir.lerp(s3.set(doom.dir.x, Math.max(0.22, doom.dir.y), doom.dir.z).normalize(), s * 0.85); lightDir.y = Math.max(0.08, lightDir.y); lightDir.normalize();
    cur.lightI += 0.34 * s * Math.min(1.6, big); toward(cur.light, '#ffa070', s * 0.75); toward(cur.hemiSky, '#d88a6c', s * (0.25 + 0.4 * k)); toward(cur.hemiGround, '#8a4c36', s * (0.25 + 0.4 * k)); cur.hemiI += 0.07 * s; cur.stars *= 1 - 0.55 * s;
  }
  // in its last seconds it burns, and the land takes the light of that from where it goes down
  const burn = doom.fall > 0 ? smooth(0.3, 1, doom.fall) : 0;
  if (burn > 0.01) { cur.hemiI += 0.4 * burn; cur.lightI += 0.35 * burn; cur.light.lerp(FIRE, 0.7 * burn); cur.hemiSky.lerp(FIRE, 0.4 * burn); cur.hemiGround.lerp(FIRE, 0.25 * burn); cur.horizon.lerp(FIRE, 0.4 * burn); cur.stars *= 1 - burn; }
  // a piece that has just come down lights the land for a moment
  const f = flashNow(); if (f > 0.01) { const k = f * (1 - 0.6 * cur.day); cur.hemiI += 1.1 * k; cur.hemiSky.lerp(FLASH, 0.7 * k); cur.hemiGround.lerp(FLASH, 0.4 * k); cur.horizon.lerp(FLASH, 0.3 * k); }
  // and when it has come down itself: its light is over everything, the far land white in it; on the far side of the ball the dust comes after, and takes the light away (features/ending.js)
  const blaze = Math.min(1, rockU.rockFlash.value.w), dust = rockU.rockDust.value;
  if (blaze > 0.01) { cur.hemiI += 1.25 * blaze; cur.hemiSky.lerp(FLASH, 0.8 * blaze); cur.hemiGround.lerp(FLASH, 0.5 * blaze); cur.light.lerp(FLASH, 0.6 * blaze); cur.horizon.lerp(FLASH, 0.85 * blaze); }
  if (dust > 0.01) { const k = 1 - 0.88 * smooth(0.2, 0.95, dust); cur.hemiI *= k; cur.lightI *= k * k; cur.amb *= k; cur.horizon.lerp(DUST, smooth(0, 0.55, dust)); cur.top.lerp(DUST, smooth(0.3, 0.9, dust)); cur.fogNear *= 1 - 0.8 * dust; cur.fogFar *= 1 - 0.66 * dust; }
}

const FLASH = new THREE.Color('#ffd9b0'), FIRE = new THREE.Color('#ff8348'), DUST = new THREE.Color('#3a2219');
/** Is it to be seen in the sky just now, and how (for the tests and for whoever wants you to look at it)? `shows` 0..1. */
export const rockSeen = () => ({ size: doom.size, star: doom.star, up: doom.dir.y, shows: rockU.rockIs.value.y, picture: picture ? picture.width : 0, turn: T.a });

export function initAsteroid(r) {
  renderer = r; able = r.capabilities.isWebGL2;
  onQualityChange((o) => { const t = o.grass >= 1 ? (o.view >= 2 ? 3 : 2) : o.grass >= 0.65 ? 1 : 0; if (t !== tier && mesh) { fine.dispose(); plain.dispose(); stone.dispose(); mesh = null; } tier = t; });
  hooks.frame.push((dt) => {
    stepDoom(dt, player.x, player.z);
    const R = rockU.rockIs.value, half = Math.atan(Math.tan(doom.size) / FILLS), above = doom.dir.y > -Math.sin(Math.min(1.5, half)) - 0.02, disc = able && doom.on && doom.size > 0.0024 && above;
    frame(); rockU.rockDir.value.copy(doom.dir); rockU.rockAcross.value.copy(across); rockU.rockUp.value.copy(upward);
    R.set(Math.tan(doom.size) / FILLS, disc ? smooth(0.0024, 0.008, doom.size) : 0, doom.on ? (able ? doom.star : Math.max(doom.star, smooth(0.001, 0.01, doom.size))) * (0.45 + 0.55 * (1 - cur01())) : 0, doom.on ? doom.glow : 0);
    if (!disc) return;
    if (!mesh) make();
    // (it is drawn ten times a second: at its largest it turns by half a dot of the screen in that time)
    if (drawnAt < 0 || (drawnAt += dt) > 0.095) { draw(); drawnAt = 0; }
  });
}
/** How closed the sky is (0..1): the glint does not shine through rain clouds. */
const cur01 = () => clamp(lerp(0, 1.1, smooth(0.45, 0.8, wx.cloud)), 0, 1);
