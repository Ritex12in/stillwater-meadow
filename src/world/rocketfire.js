// What burns, smokes and flies about the rocket (features/rocket.js, features/launch.js): the flame out of its bell, the clouds that
// throws up, the cold vapour off its tanks, and the sparks of the work on it.
//
// The clouds themselves are world/rocketsmoke.js: this file says where they come from and how fast they go.
import * as THREE from 'three';
import { TAU, clamp, lerp, smooth, hash } from '../core/math.js';
import { glowTex } from '../core/materials.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { Smoke } from './rocketsmoke.js';

const rnd = (a, b) => a + (b - a) * Math.random(); // (its own shape each time: nothing of the world hangs on it)
const FLAME = `
  uniform float uTime, uPower; varying vec2 vP;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main() {
    float y = vP.y, n = vn(vec2(vP.x * 5.0, y * 7.0 - uTime * 19.0)) * 0.6 + vn(vec2(vP.x * 11.0 + 3.0, y * 17.0 - uTime * 31.0)) * 0.4;
    float w = (0.42 + 0.5 * smoothstep(0.0, 0.32, y) - 0.72 * smoothstep(0.3, 1.0, y)) * (0.86 + 0.28 * n), x = abs(vP.x) / max(w, 0.02);
    float body = 1.0 - smoothstep(0.35, 1.0, x), core = 1.0 - smoothstep(0.0, 0.52, x + y * 0.55), knots = 0.5 + 0.5 * cos(y * 34.0 - 0.6);
    float a = body * (1.0 - smoothstep(0.45, 1.0, y + (n - 0.5) * 0.5)) * smoothstep(0.0, 0.015, y);
    vec3 c = mix(vec3(0.95, 0.24, 0.04), vec3(1.0, 0.58, 0.14), smoothstep(0.1, 0.65, body + (n - 0.5) * 0.5)); c = mix(c, vec3(1.0, 0.95, 0.74), core * (0.75 + 0.25 * knots));
    gl_FragColor = vec4(c * a * uPower * 1.25, a * uPower * 0.8);
  }`;
const SHEET = `
  uniform vec3 uFrom, uDown; uniform float uLong, uWide; varying vec2 vP;
  ${BEND_GLSL}
  void main() { vec3 at = uFrom + uDown * position.y * uLong, side = normalize(cross(uDown, cameraPosition - at) + vec3(1e-5, 0.0, 0.0)); at += side * position.x * uWide; vP = vec2(position.x * 2.0, position.y); gl_Position = projectionMatrix * bent(viewMatrix * vec4(at, 1.0)); }`;

/** Soft round pictures that face you, laid anew each frame: `glow` ones add their light, the others cover. */
class Soft {
  constructor(parent, most, glow) {
    const m = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: !glow, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending });
    m.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFade = aFade;'); sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vFade;'); };
    m.customProgramCacheKey = () => 'puffs';
    this.q = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, most); this.fade = new THREE.InstancedBufferAttribute(new Float32Array(most), 1); this.most = most; this.n = 0;
    this.q.geometry.setAttribute('aFade', this.fade); this.q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3); this.q.count = 0; this.q.visible = false; this.q.frustumCulled = false; this.q.renderOrder = glow ? 6 : 5; this.q.userData.pooledLandmark = true; parent.add(this.q);
  }
  put(ax, x, y, z, size, a, r, g, b) {
    if (this.n >= this.most || a < 0.004) return; const i = this.n++, m = this.q.instanceMatrix.array, o = i * 16, e = ax.elements;
    m[o] = e[0] * size; m[o + 1] = e[1] * size; m[o + 2] = e[2] * size; m[o + 3] = 0; m[o + 4] = e[4] * size; m[o + 5] = e[5] * size; m[o + 6] = e[6] * size; m[o + 7] = 0; m[o + 8] = e[8]; m[o + 9] = e[9]; m[o + 10] = e[10]; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    this.fade.array[i] = a; const c = this.q.instanceColor.array; c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b;
  }
  end() { const q = this.q, was = q.count; q.count = this.n; q.visible = this.n > 0; if (this.n || was) { q.instanceMatrix.needsUpdate = q.instanceColor.needsUpdate = this.fade.needsUpdate = true; } this.n = 0; }
}

export class RocketFire {
  /** `parent`: what they are drawn in (the scene); `low`: fewer of them; `land(x, z)`: the ground's height; `most`: how many puffs of smoke at once. */
  constructor(parent, low = false, land = null, most = low ? 130 : 320) {
    this.parent = parent; this.low = low; this.smoke = new Smoke(parent, most, land);
    this.light = new Soft(parent, 140, true); this.mist = new Soft(parent, 60, false); this.bits = [];
    this.u = Object.assign({ uTime: { value: 0 }, uPower: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uDown: { value: new THREE.Vector3(0, -1, 0) }, uLong: { value: 6 }, uWide: { value: 3 } }, bendU);
    this.flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: SHEET, fragmentShader: FLAME, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); this.flame.frustumCulled = false; this.flame.visible = false; this.flame.renderOrder = 6; // (it shines through the smoke, whatever of that is behind it or before it)
    this.flame.userData.pooledLandmark = true; parent.add(this.flame);
    this.owe = this.roll = this.laid = this.thrown = 0; this.turned = rnd(0, TAU); this.axes = new THREE.Matrix4(); this.ground = 0; this.wind = { x: 0, z: 0 };
  }
  /** Smoke runs out over the ground in tongues, not each puff its own way: so it hangs together as heaps. The way of one of them, and how fast it is (m/s); `by`: so much of a tongue aside. */
  tongue(by = 0) { const n = this.low ? 9 : 13, i = Math.floor(rnd(0, n)); return [((i + by + rnd(-0.34, 0.34)) / n) * TAU + this.turned, 13 + 9 * hash(i, 5)]; }
  /** One puff of smoke: where, how fast, how long it lasts, how it grows, how hot, how pale, how it rises. */
  cloud(...a) { this.smoke.add(...a); }
  /** Sparks from a spot: `n` of them, `v` m/s. */
  spray(x, y, z, n, v, colour = [1, 0.7, 0.28]) { for (let i = 0; i < n && this.bits.length < 110; i++) { const a = rnd(0, TAU), u = rnd(-0.2, 1); this.bits.push([x, y, z, Math.cos(a) * v * rnd(0.3, 1), u * v, Math.sin(a) * v * rnd(0.3, 1), 0, rnd(0.35, 0.95), colour]); } }
  /** The flame: from `from` (a Vector3) along `down`, `long` metres at full power `p` (0..1); `strike`: how far below the bell it meets stone and is thrown outward (or null when it hangs in the air). */
  burn(dt, t, from, down, p, { long = 9, strike = null, floor = 0, ring = 3.1, smoke = true } = {}) {
    const U = this.u; U.uTime.value = t; U.uPower.value = p; this.flame.visible = p > 0.01; U.uFrom.value.copy(from); U.uDown.value.copy(down); U.uLong.value = Math.max(0.3, Math.min(long * (0.35 + 0.65 * p) * (0.94 + 0.06 * Math.sin(t * 37)), strike === null ? 1e9 : strike * 1.25)); U.uWide.value = 3.0 + 1.6 * p;
    if (p <= 0.01) return; const f = from, fl = 0.85 + 0.15 * Math.sin(t * 43) * Math.sin(t * 29);
    this.light.put(this.axes, f.x + down.x * 1.2, f.y + down.y * 1.2, f.z + down.z * 1.2, 13 * p * fl, 0.42 * p, 1, 0.6, 0.24); this.light.put(this.axes, f.x + down.x * 2.6, f.y + down.y * 2.6, f.z + down.z * 2.6, 26 * p * fl, 0.17 * p, 1, 0.48, 0.16);
    // what it throws up: outward through the openings of the table while it stands there, down and apart as it climbs
    if (!smoke) return; this.owe += dt * p * (this.low ? 15 : 40); while (this.owe >= 1) {
      this.owe--; const [a, far] = this.tongue(), c = Math.cos(a), s = Math.sin(a), wide = this.low ? 1.3 : 1; // (fewer of them in Low, and wider)
      if (strike !== null) { const v = (3 + far * rnd(0.45, 0.8)) * (0.4 + 0.6 * p); this.cloud(f.x + c * ring, floor + rnd(0.3, 1.0), f.z + s * ring, c * v, rnd(0.1, 1.2), s * v, rnd(7, 13), rnd(0.7, 1.1), rnd(2.2, 4) * (0.5 + 0.5 * p) * wide, rnd(0.4, 1) * p, rnd(0.9, 1), 0.5); }
      else { const k = rnd(3.5, 8), w = rnd(0.2, 1.1); this.cloud(f.x + down.x * k + c * w, f.y + down.y * k, f.z + down.z * k + s * w, down.x * 16 + c * rnd(0.5, 2.6), down.y * 16, down.z * 16 + s * rnd(0.5, 2.6), rnd(7, 12), rnd(0.8, 1.2), rnd(2.4, 4.4) * wide, 0.9 * p, rnd(0.9, 1), 0.2); }
    }
  }
  /**
   * What a whole ship throws up as it leaves: billows that roll out over the land for as long as it is low, and behind it a trail, which
   * is laid by the way it has come and not by the time, so that it stays whole however fast it goes. (x, y, z): the middle of its pad, `up`: how high it is (m).
   */
  lift(dt, x, y, z, up, p) {
    const few = this.low ? 0.4 : 1, wide = this.low ? 1.35 : 1; this.roll += dt * 58 * few * smooth(0.25, 0.8, p) * (1 - smooth(22, 62, up));
    // (every second one runs out over the grass with the front of its tongue, the others pile up behind it, about the pad)
    while (this.roll >= 1) {
      this.roll--; const front = (this.thrown = (this.thrown + 1) % 2), [a, far] = this.tongue(front ? 0 : 0.5), k = front ? rnd(0.72, 1) : rnd(0, 0.8), v = 2.5 + far * k, c = Math.cos(a), s = Math.sin(a);
      this.cloud(x + c * 5, y + rnd(0.2, 1.6), z + s * 5, c * v, rnd(1, 5.5) * (1 - k), s * v, rnd(10, 19), 1.2, rnd(3, 4.4) * (front ? 1.12 : 1) * wide, rnd(0.1, 0.5), rnd(0.94, 1), 0.5);
    }
    if (up < 1) { this.laid = 0; return; }
    for (;;) { const gap = (0.85 + up * 0.0085) * (this.low ? 1.6 : 1); if (up - this.laid < gap) break; this.laid += gap; const h = this.laid, a = rnd(0, TAU), w = rnd(0, 0.8), c = Math.cos(a), s = Math.sin(a), k = rnd(0.2, 1.1); this.cloud(x + c * w, y + Math.max(0.5, h - 5), z + s * w, c * k, rnd(-3, -1), s * k, rnd(12, 19), Math.max(1.7, gap * 0.95), Math.max((5 + Math.min(5, h * 0.012)) * rnd(0.85, 1.15), gap * 1.5), 0.8 * p, rnd(0.95, 1), 0.03); } // (each is wider than the way to the next: it is one ribbon)
  }
  /** Cold vapour that sinks off the tanks: a wisp at a spot, `u` 0..1 on its way. */
  wisp(x, y, z, size, a, day) { const l = lerp(0.42, 1, day); this.mist.put(this.axes, x, y, z, size, a, 0.94 * l, 0.97 * l, l); }
  /** Each frame, before anything is lit: how the camera stands. */
  begin(camera) { this.axes.copy(camera.matrixWorld); this.eye = camera; }
  /** Each frame, last: everything moves and is laid out. `ground`: the height of the land here; `wind` in m/s. */
  end(dt, t) {
    const K = this.smoke; K.ground = this.ground; K.wind = this.wind; K.fire.p = this.flame.visible ? this.u.uPower.value : 0; K.fire.x = this.u.uFrom.value.x; K.fire.y = this.u.uFrom.value.y - 3; K.fire.z = this.u.uFrom.value.z; K.end(dt, this.eye);
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; b[6] += dt; if (b[6] > b[7]) { this.bits.splice(i, 1); continue; } b[4] -= 9.8 * dt; b[0] += b[3] * dt; b[1] += b[4] * dt; b[2] += b[5] * dt; const u = b[6] / b[7], [r, g, l] = b[8]; this.light.put(this.axes, b[0], b[1], b[2], 0.13 * (1 - u * 0.5), (1 - u) * 1.0, r, g, l); }
    this.light.end(); this.mist.end();
  }
  /** Nothing flies any more. */
  clear() { this.smoke.clear(); this.laid = this.roll = this.owe = 0; this.bits.length = 0; this.flame.visible = false; this.u.uPower.value = 0; this.light.n = this.mist.n = 0; this.light.end(); this.mist.end(); }
  /** Is anything of it to be seen? */
  get busy() { return this.smoke.alive > 0 || this.bits.length > 0 || this.u.uPower.value > 0.01; }
  dispose() { this.smoke.dispose(); for (const m of [this.light.q, this.mist.q, this.flame]) { this.parent.remove(m); m.geometry.dispose(); m.material.dispose(); } }
}
/** How strongly something is seen in the air between two distances (m). */
export const nearness = (d, a, b) => 1 - smooth(a, b, clamp(d, 0, 1e6));
