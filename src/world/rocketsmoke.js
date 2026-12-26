// The smoke of the rocket (world/rocketfire.js): heaps of round lobes, as soft as the clouds in the sky, that roll out over the land,
// swell, rise a little and wear thin until nothing is left of them.
//
// Each puff is a picture of a small heap that faces you, but it knows which way every spot of it faces and how thick it is there. So the
// sun lights it from its own side, the flame from below, and as it grows old its thin places go first. Near the ground it thins out as
// well: nowhere is there an edge where it meets the land. They are drawn from the farthest to the nearest.
import * as THREE from 'three';
import { TAU, clamp, lerp, smooth, hash } from '../core/math.js';
import { cur } from '../systems/time.js';
import { sun, hemi, ambient } from './lights.js';

const rnd = (a, b) => a + (b - a) * Math.random(); // (its own shape each time: nothing of the world hangs on it)
const CELL = 128;
let heapTex = null;
/** Four heaps in one picture: which way a spot faces, to the right and up (red, green), whether it lies in a crease between lobes or on top of one (blue), how thick it is (alpha). */
function heaps() {
  if (heapTex) return heapTex; const W = CELL * 2, D = new Uint8Array(W * W * 4);
  const h2 = (x, y) => hash(x * 13 + 5, y * 7 + 3), vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
  for (let c = 0; c < 4; c++) {
    const L = [[0, 0, 0, 0.46]], n = 7 + (c % 2), m = 5; // (one in the middle, a ring of them round it, and a few in front)
    for (let i = 0; i < n; i++) { const a = ((i + hash(i, c * 5) * 0.55) / n) * TAU, d = 0.36 + 0.1 * hash(i, c * 5 + 1); L.push([Math.cos(a) * d, Math.sin(a) * d * 0.94, 0.02 + 0.12 * hash(i, c * 5 + 2), 0.25 + 0.12 * hash(i, c * 5 + 3)]); }
    for (let i = 0; i < m; i++) { const a = ((i + hash(i, c * 5 + 40) * 0.8) / m) * TAU, d = 0.1 + 0.2 * hash(i, c * 5 + 41); L.push([Math.cos(a) * d, Math.sin(a) * d, 0.24 + 0.08 * hash(i, c * 5 + 42), 0.2 + 0.1 * hash(i, c * 5 + 43)]); }
    for (let py = 0; py < CELL; py++) for (let px = 0; px < CELL; px++) {
      let x = ((px + 0.5) / CELL) * 2 - 1, y = ((py + 0.5) / CELL) * 2 - 1; const e = c * 31; x += (vn(x * 3.2 + e, y * 3.2) - 0.5) * 0.16 + (vn(x * 8 + e, y * 8 + 9) - 0.5) * 0.07; y += (vn(x * 3.2 + e + 17, y * 3.2) - 0.5) * 0.16 + (vn(x * 8 + e, y * 8 + 31) - 0.5) * 0.07;
      let nx = 0, ny = 0, ws = 0, thick = 0, top = 0, second = 0;
      for (const [cx, cy, cz, r] of L) { const dx = x - cx, dy = y - cy, q = r * r - dx * dx - dy * dy; if (q <= 0) continue; const z = cz + Math.sqrt(q), w = Math.exp(13 * z); nx += (dx / r) * w; ny += (dy / r) * w; ws += w; thick += q / r; if (z > top) { second = top; top = z; } else if (z > second) second = z; }
      const o = ((c >> 1) * CELL + py) * W * 4 + ((c & 1) * CELL + px) * 4; if (ws) { nx /= ws; ny /= ws; } const grain = vn(x * 7 + e, y * 7 + 60) * 0.6 + vn(x * 17 + e, y * 17 + 80) * 0.4, rim = clamp((1 - Math.hypot(x, y)) * 6, 0, 1);
      D[o] = 128 + nx * 127; D[o + 1] = 128 + ny * 127; D[o + 2] = 255 * clamp(smooth(0.02, 0.14, top - second) * 0.6 + smooth(0.2, 0.6, top) * 0.4, 0, 1); D[o + 3] = 255 * clamp((1 - Math.exp(-5.2 * thick)) * (0.72 + 0.56 * grain), 0, 1) * rim;
    }
  }
  heapTex = new THREE.DataTexture(D, W, W, THREE.RGBAFormat); heapTex.magFilter = THREE.LinearFilter; heapTex.minFilter = THREE.LinearMipmapLinearFilter; heapTex.generateMipmaps = true; heapTex.needsUpdate = true; return heapTex;
}

const U = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uLand: { value: new THREE.Color() } };
function smokeMat() {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uHeap: { value: heaps() } });
    sh.vertexShader = 'attribute vec4 aPuff, aGlow;\nattribute vec2 aSpot;\nvarying vec2 vSpot; varying vec3 vPuff, vRight, vTop, vBack; varying vec4 vGlow; varying float vHigh;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vSpot = (aSpot * 0.98 + 0.5 + vec2(mod(aPuff.x, 2.0), floor(aPuff.x * 0.5))) * 0.5; vPuff = aPuff.yzw; vGlow = aGlow;
  vRight = normalize(instanceMatrix[0].xyz); vTop = normalize(instanceMatrix[1].xyz); vBack = normalize(instanceMatrix[2].xyz); vHigh = (instanceMatrix * vec4(position, 1.0)).y - aPuff.w;`);
    // (the lumps in it grow softer as it wears: old smoke is only haze)
    // (vPuff: how worn, how much of it there is, the height of the ground under it)
    sh.fragmentShader = 'uniform sampler2D uHeap; uniform vec3 uSun, uSunCol, uSky, uLand;\nvarying vec2 vSpot; varying vec3 vPuff, vRight, vTop, vBack; varying vec4 vGlow; varying float vHigh;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
  vec4 heap = texture2D(uHeap, vSpot); float worn = vPuff.x * 0.74; diffuseColor.a *= smoothstep(worn, worn + mix(0.92, 0.6, vPuff.x), heap.a) * vPuff.y * smoothstep(-0.4, 3.0, vHigh);
  if (diffuseColor.a < 0.004) discard;
  vec2 lean = (heap.rg * 2.0 - 1.0) * (1.0 - 0.45 * vPuff.x); vec3 to = normalize(vRight * lean.x + vTop * lean.y + vBack * sqrt(max(0.03, 1.0 - dot(lean, lean))));
  float up = 0.5 + 0.5 * to.y, sunny = smoothstep(-0.6, 0.9, dot(to, uSun)), fold = mix(mix(0.86, 0.97, vPuff.x), 1.0, heap.b);
  vec3 light = (uSky * (1.24 + 0.4 * up) + uLand * 0.14 * (1.0 - up) + uSunCol * 0.6 * sunny) * fold;
  float glow = vGlow.w * (0.1 + 0.9 * smoothstep(-0.5, 0.9, dot(to, vGlow.xyz))), full = min(1.0, glow); light = light * (1.0 - 0.8 * full) + mix(vec3(0.95, 0.3, 0.07), vec3(1.0, 0.54, 0.18), full) * glow;
  diffuseColor.rgb *= light;`);
  };
  m.customProgramCacheKey = () => 'rocket-smoke'; return m;
}

const F = 17; // x y z, vx vy vz, age, life, size at birth and full grown, heat, tone, turn, rise, height of the ground, which heap, how it turns
export class Smoke {
  /** `parent`: what it is drawn in; `most`: how many puffs at once; `land(x, z)`: the ground's height. */
  constructor(parent, most, land = null) {
    this.parent = parent; this.most = most; this.land = land; this.next = 0; this.alive = 0; this.beat = 0; this.P = new Float32Array(most * F); this.fire = { x: 0, y: 0, z: 0, p: 0 }; this.wind = { x: 0, z: 0 }; this.ground = 0;
    const g = new THREE.PlaneGeometry(2, 2); this.puff = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); this.glow = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); g.setAttribute('aPuff', this.puff); g.setAttribute('aGlow', this.glow); g.setAttribute('aSpot', new THREE.Float32BufferAttribute([-0.5, 0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5], 2));
    this.mesh = new THREE.InstancedMesh(g, smokeMat(), most); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3); this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.userData.pooledLandmark = true; parent.add(this.mesh);
    this.order = []; this.far = new Float32Array(most);
  }
  /** One puff: where, how fast (m/s), for how long (s), how wide at birth and full grown (m from its middle), how hot, how pale, and how it rises. */
  add(x, y, z, vx, vy, vz, life, r0, r1, hot, tone, rise = 0.6) { const o = this.next * F; this.next = (this.next + 1) % this.most; this.P.set([x, y, z, vx, vy, vz, 0, life, r0, r1, hot, tone, rnd(0, TAU), rise, this.land ? this.land(x, z) : this.ground, Math.floor(rnd(0, 4)), rnd(-1, 1)], o); this.alive = 1; }
  /** Each frame: they move, and are laid out from the farthest to the nearest. `camera`: whose picture it is. */
  end(dt, camera) {
    if (!this.alive) { this.mesh.visible = false; return; }
    const P = this.P, e = camera.matrixWorld.elements, drag = Math.exp(-dt * 1.05), order = this.order, W = this.wind, fire = this.fire; order.length = 0; this.beat = (this.beat + 1) % 12;
    for (let i = 0; i < this.most; i++) {
      const o = i * F; if (P[o + 7] <= 0) continue; const age = (P[o + 6] += dt), u = age / P[o + 7]; if (u >= 1) { P[o + 7] = 0; continue; }
      P[o + 3] *= drag; P[o + 4] = P[o + 4] * drag + P[o + 13] * smooth(0.6, 3.5, age) * dt; P[o + 5] *= drag; P[o] += (P[o + 3] + W.x * u) * dt; P[o + 1] += P[o + 4] * dt; P[o + 2] += (P[o + 5] + W.z * u) * dt;
      if (this.land && i % 12 === this.beat && P[o + 1] < P[o + 14] + 25) P[o + 14] = this.land(P[o], P[o + 2]); // (the land under it goes up and down as it rolls)
      this.far[i] = (P[o] - e[12]) * e[8] + (P[o + 1] - e[13]) * e[9] + (P[o + 2] - e[14]) * e[10]; order.push(i); // (along the way the camera looks back: the farthest is the least)
    }
    order.sort((a, b) => this.far[a] - this.far[b]);
    const M = this.mesh.instanceMatrix.array, C = this.mesh.instanceColor.array, A = this.puff.array, G = this.glow.array; let n = 0;
    for (const i of order) {
      const o = i * F, age = P[o + 6], u = age / P[o + 7], r = lerp(P[o + 8], P[o + 9], 1 - (1 - Math.min(1, u * 1.7)) ** 2.6) * (1 + 0.45 * u), near = -this.far[i]; if (near < 0.5) continue; const low = P[o + 14] + r * 0.42; if (P[o + 1] < low) P[o + 1] = lerp(P[o + 1], low, 1 - Math.exp(-dt * 6));
      const x = P[o], y = P[o + 1], z = P[o + 2], a = P[o + 12] + P[o + 16] * (1.6 * (1 - Math.exp(-age * 0.9)) + age * 0.05), c = Math.cos(a) * r, s = Math.sin(a) * r, q = n * 16, toward = Math.min(r * 0.4, near * 0.3); // (a little toward you: the ground does not cut into it)
      M[q] = e[0] * c + e[4] * s; M[q + 1] = e[1] * c + e[5] * s; M[q + 2] = e[2] * c + e[6] * s; M[q + 3] = 0; M[q + 4] = e[4] * c - e[0] * s; M[q + 5] = e[5] * c - e[1] * s; M[q + 6] = e[6] * c - e[2] * s; M[q + 7] = 0; M[q + 8] = e[8]; M[q + 9] = e[9]; M[q + 10] = e[10]; M[q + 11] = 0; M[q + 12] = x + e[8] * toward; M[q + 13] = y + e[9] * toward; M[q + 14] = z + e[10] * toward; M[q + 15] = 1;
      const k = P[o + 11], w = n * 4, fx = fire.x - x, fy = fire.y - y, fz = fire.z - z, d = Math.hypot(fx, fy, fz) || 1; C[n * 3] = 0.97 * k; C[n * 3 + 1] = 0.965 * k; C[n * 3 + 2] = 0.96 * k;
      A[w] = P[o + 15]; A[w + 1] = smooth(0.22, 1, u); A[w + 2] = 0.94 * smooth(0, 0.07, age + 0.03) * (1 - smooth(0.72, 1, u)) * smooth(1.2, 8, near); A[w + 3] = P[o + 14];
      G[w] = fx / d; G[w + 1] = fy / d; G[w + 2] = fz / d; G[w + 3] = Math.min(1.5, (1.5 * fire.p) / (1 + (d / 11) ** 2) + P[o + 10] * Math.max(0, 1 - age * 1.1) ** 1.8); n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0; this.alive = order.length; for (const q of [this.mesh.instanceMatrix, this.mesh.instanceColor, this.puff, this.glow]) q.needsUpdate = true;
    U.uSun.value.copy(sun.position).sub(sun.target.position).normalize(); U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity); U.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity * 1.5).add(tint.copy(ambient.color).multiplyScalar(ambient.intensity * 1.5)); U.uLand.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);
    // (as bright as the clouds of the hour, and no brighter: in the evening, once the lamps are lit, all that is near white shines (systems/post.js), and the smoke was one white blaze in which nothing of the flame's light was to be seen)
    const most = 0.62 + 0.93 * pale(cur.cloud) ** 6, k = Math.min(1, most / (pale(U.uSky.value) * 1.64 + pale(U.uSunCol.value) * 0.6 || 1)); U.uSunCol.value.multiplyScalar(k); U.uSky.value.multiplyScalar(k); U.uLand.value.multiplyScalar(k);
  }
  clear() { this.P.fill(0); this.alive = 0; this.mesh.count = 0; this.mesh.visible = false; }
  dispose() { this.parent.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const tint = new THREE.Color(), pale = (c) => c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
