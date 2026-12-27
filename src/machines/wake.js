// What a machine leaves behind it: a wake on the water, the lines its wheels press into snow and sand, white lines in the sky; and dust, spray, smoke.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { glowTex } from '../core/materials.js';
import { onRebase } from '../core/fold.js';
import { hooks } from '../core/state.js';
import { quality } from '../systems/quality.js';
import { waterU } from '../world/water.js';

const ribbons = [], C = new THREE.Color();
let flatMat = null;
/** One material for all that lies behind you: white, coloured and faded by the corners. */
const flat = () => flatMat || (flatMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
/**
 * A band that is laid down behind something and fades: `n` places at most, one every `gap` metres, each lasting `life` seconds, growing wider by `grow` metres a second; `soft` fades it out
 * toward both its edges (in the sky, on the water); `rough` (0..1) breaks it up, as foam is; over its first `rise` places it only comes to be (a line in the sky does not begin at the engine).
 */
export function ribbon({ n = 60, gap = 1, life = 6, grow = 0, colour = '#ffffff', soft = false, rough = 0, rise = 0 }) {
  const per = soft ? 3 : 2, pos = new Float32Array(n * per * 3), col = new Float32Array(n * per * 4), idx = [], g = new THREE.BufferGeometry();
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < per - 1; k++) { const a = i * per + k, b = a + per; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx); g.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(g, flat()); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false; mesh.userData.pooledLandmark = true; scene.add(mesh); C.set(colour);
  const R = { mesh, pts: [], n, gap, life, grow, per, rough, rise, tint: [C.r, C.g, C.b], cut: false }; ribbons.push(R);
  /** One more place: (x, y, z), `w` half as wide as the band is there, `a` how thick (0..1), and the way across it (`cx`, `cz`; `cy`: tipped, on a slope). Under 0.01 it breaks off. */
  R.lay = (x, y, z, w, a, cx, cz, cy = 0) => {
    const P = R.pts, last = P[P.length - 1]; if (a < 0.01) { if (last && !last.end) last.end = true; return; }
    if (last && !last.end && !last.live && (x - last.x) ** 2 + (z - last.z) ** 2 < R.gap * R.gap * 0.0001) return;
    const before = P[P.length - 2]; if (last && last.live && before && (x - before.x) ** 2 + (y - before.y) ** 2 + (z - before.z) ** 2 < R.gap * R.gap) Object.assign(last, { x, y, z, w, a, cx, cz, cy, t: 0 }); // (the newest place moves with the machine until it is far enough from the one before)
    else { if (last) last.live = false; P.push({ x, y, z, w, a, cx, cz, cy, t: 0, live: true, end: false, q: Math.random(), r: Math.random() - 0.5 }); if (P.length > R.n) P.shift(); }
  };
  R.clear = () => { R.pts.length = 0; mesh.visible = false; };
  return R;
}
function drawRibbon(R, dt) {
  const P = R.pts; for (const p of P) p.t += dt; while (P.length && P[0].t > R.life) P.shift(); if (P.length < 2) { R.mesh.visible = false; return; }
  const pos = R.mesh.geometry.attributes.position, col = R.mesh.geometry.attributes.color, a = pos.array, c = col.array, [r, g, b] = R.tint, soft = R.per === 3;
  P.forEach((p, i) => {
    const w = (p.w + R.grow * p.t) * (1 + R.rough * p.r), k = p.a * (1 - p.t / R.life) ** 1.4 * (p.end || (i && P[i - 1].end) || !i ? 0 : 1) * (1 - R.rough * p.q) * (R.rise ? Math.min(1, (P.length - 1 - i) / R.rise) : 1), j = i * R.per;
    for (let q = 0; q < R.per; q++) { const e = soft ? q - 1 : q * 2 - 1, v = j + q; a[v * 3] = p.x + p.cx * w * e; a[v * 3 + 1] = p.y + p.cy * w * e; a[v * 3 + 2] = p.z + p.cz * w * e; c[v * 4] = r; c[v * 4 + 1] = g; c[v * 4 + 2] = b; c[v * 4 + 3] = soft && e ? 0 : k; }
  });
  R.mesh.visible = true; R.mesh.geometry.setDrawRange(0, (P.length - 1) * (R.per - 1) * 6); pos.needsUpdate = col.needsUpdate = true;
}

/**
 * The water close about a hull: its shade, and a rim of broken foam, so that it lies in the water and not on it. `rims`: an outline for each hull, [[x, z], …] once round it; `wide`: how many times as broad as about a boat.
 * Gives `level(y)`, to be called when the machine has been put in its place: the rim lies flat at that height, however the hull heels (null: there is none).
 */
export function waterRim(group, rims, wide = 1) {
  const P = [], K = [], I = [], rnd = (i, k) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  const lay = (rows, [r, g, b]) => { for (const pts of rims) {
    const n = pts.length, o = P.length / 3, cx = pts.reduce((s, p) => s + p[0], 0) / n, cz = pts.reduce((s, p) => s + p[1], 0) / n;
    pts.forEach(([x, z], i) => {
      const [ax, az] = pts[(i + n - 1) % n], [bx, bz] = pts[(i + 1) % n]; let u = bz - az, v = ax - bx; const l = Math.hypot(u, v) || 1; if (u * (x - cx) + v * (z - cz) < 0) { u = -u; v = -v; }
      const k = 0.5 * rnd(i, 1) + 0.25 * (rnd((i + 1) % n, 1) + rnd((i + n - 1) % n, 1)); for (const row of rows) { const [o, a] = row(k), out = o * wide; P.push(x + u / l * out, 0, z + v / l * out); K.push(r, g, b, a); }
    });
    for (let i = 0; i < n; i++) for (let q = 0; q < rows.length - 1; q++) { const a = o + i * rows.length + q, b = o + (i + 1) % n * rows.length + q; I.push(a, a + 1, b, b, a + 1, b + 1); }
  } };
  lay([() => [-0.06, 0.5], () => [0.14, 0.34], () => [0.75, 0]], [0.02, 0.1, 0.17]); lay([(k) => [-0.05, 0.2 + 0.5 * k], (k) => [0.03 + 0.1 * k, 0.16 + 0.5 * k * k], (k) => [0.12 + 0.36 * k, 0]], [1, 1, 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, flat()); m.renderOrder = 2.5; m.rotation.order = 'ZXY'; m.visible = false; group.add(m); // (over the water, whose renderOrder is 2)
  return (y) => { m.visible = y !== null; if (y === null) return; m.rotation.set(-group.rotation.x, 0, -group.rotation.z); m.position.set(0, y + 0.03 - group.position.y, 0).applyEuler(m.rotation); };
}

// ── Dust, spray, smoke ─────────────────────────────────────────
const N = 220, bits = []; let cloud = null, next = 0, alive = 0, odd = false;
function buildCloud() {
  const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['color', 4], ['big', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.PointsMaterial({ map: glowTex, size: 1, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('uniform float size;', 'uniform float size;\nattribute float big;').replace('gl_PointSize = size;', 'gl_PointSize = size * big;'); };
  cloud = new THREE.Points(g, m); cloud.frustumCulled = false; cloud.renderOrder = 3; cloud.visible = false; cloud.userData.pooledLandmark = true; scene.add(cloud);
  for (let i = 0; i < N; i++) bits.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, from: 1, to: 2, a: 1, drop: 0, r: 1, g: 1, b: 1 });
}
/** A bit of something thrown up: from (x, y, z), going (vx, vy, vz) metres a second, lasting `life` seconds, `from` metres big and in the end `to`; `a` how thick; `drop` how it falls (m/s²: dust hangs, water comes down). */
export function puff(x, y, z, vx, vy, vz, { life = 1, from = 0.4, to = 1.6, colour = '#cbb89a', a = 0.4, drop = 0 } = {}) {
  if (quality.opts.grass < 0.65 && (odd = !odd)) return; // (on Low, every other one)
  if (!cloud) buildCloud(); const p = bits[next]; next = (next + 1) % N; C.set(colour); Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, from, to, a, drop, r: C.r, g: C.g, b: C.b }); alive = Math.max(alive, life);
}
function drawCloud(dt) {
  if (!cloud) return; alive -= dt; if (alive <= 0) { cloud.visible = false; return; }
  const at = cloud.geometry.attributes, P = at.position.array, K = at.color.array, B = at.big.array;
  bits.forEach((p, i) => {
    p.life -= dt; if (p.life <= 0) { B[i] = 0; K[i * 4 + 3] = 0; return; }
    const u = 1 - p.life / p.max, h = Math.exp(-dt * 1.6); p.vx *= h; p.vz *= h; p.vy = p.vy * (p.drop ? 1 : h) - p.drop * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; K[i * 4] = p.r; K[i * 4 + 1] = p.g; K[i * 4 + 2] = p.b; K[i * 4 + 3] = p.a * Math.min(1, u * 8) * (1 - u); B[i] = p.from + (p.to - p.from) * u;
  });
  at.position.needsUpdate = at.color.needsUpdate = at.big.needsUpdate = true; cloud.visible = true;
}
let going = false;
export function initWake() {
  if (going) return; going = true; hooks.frame.push((dt) => { const L = waterU.uLight.value; flat().color.setRGB(0.95 * L, 0.97 * L, L); if (cloud) cloud.material.color.setScalar(L); for (const R of ribbons) if (R.pts.length || R.mesh.visible) drawRibbon(R, dt); drawCloud(dt); });
  onRebase(() => { for (const R of ribbons) R.clear(); for (const p of bits) p.life = 0; }); // (the plane is laid anew under them; passing into another square moves nothing)
}
