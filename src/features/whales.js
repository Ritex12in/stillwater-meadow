// Whales off some coasts (docs/beauty-and-discovery.md, "Rare creatures"): on two stretches of shore in five, if you stay by the sea a while, one comes up
// a hundred metres and more out: it blows, rolls its back through the surface two or three times, then lifts its tail and is gone; now and then
// one leaps clear of the water instead. The first you see goes in the journal.
// It is one body made in code. Its spine follows a way through the water worked out beforehand (`course`), so that every part of it comes up where the
// one before it did, as a whale's does; for a leap the whole of it is thrown. Its foam and spray are a handful of soft dots. Nothing is worked out while there is none.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { seenFar } from '../core/atmosphere.js';
import { TAU, clamp, lerp, smooth, mulberry32 } from '../core/math.js';
import { field, noise4 } from '../core/fold.js';
import { seaAt, height } from '../core/shape.js';
import { hooks, tide } from '../core/state.js';
import { player } from '../characters/player.js';
import { WIND_DIR, windU } from '../core/materials.js';
import { seaShown, waterU } from '../world/water.js';
import { burst } from '../systems/audio.js';
import { cur } from '../systems/time.js';
import { quality } from '../systems/quality.js';
import { foundCreature } from './places.js';

/** Do whales come to this stretch of coast (0..1)? */
const COASTS = field(0.0007, 51);
export const whaleCoast = (x, z) => smooth(0.5, 0.56, noise4(COASTS, x, z));

// ── the body ──
const LONG = 13.2, RINGS = 30, ROUND = 18;
// (how far from the snout, half its width there, how far its back rises over the spine and its belly hangs under it: metres)
const GIRTH = [[0, 0.08, 0.05, 0.08], [0.3, 0.5, 0.22, 0.4], [1.2, 0.84, 0.42, 0.78], [2.6, 1.16, 0.72, 1.16], [4.2, 1.32, 0.98, 1.32], [5.8, 1.26, 1.06, 1.24], [7.4, 1.04, 1.0, 1.0], [9, 0.74, 0.82, 0.7], [10.4, 0.45, 0.58, 0.45], [11.6, 0.23, 0.36, 0.27], [12.6, 0.12, 0.2, 0.16], [LONG, 0.07, 0.1, 0.09]];
function girthAt(b, k) { let i = 0; while (i < GIRTH.length - 2 && b > GIRTH[i + 1][0]) i++; const p = GIRTH[i], q = GIRTH[i + 1], t = clamp((b - p[0]) / (q[0] - p[0]), 0, 1); return lerp(p[k], q[k], k === 0 ? t : t * (2 - t) * (i === 0 ? 1 : 0) + (i === 0 ? 0 : t)); }
const BACK = new THREE.Color('#17212c'), FLANK = new THREE.Color('#263543'), PALE = new THREE.Color('#edf2f1'), GROOVE = new THREE.Color('#93a3a9');
let whale = null;
function makeWhale() {
  const n = RINGS * (ROUND + 1), g = new THREE.BufferGeometry(), idx = [], col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < RINGS; i++) for (let j = 0; j <= ROUND; j++) {
    const a = (j / ROUND) * TAU, up = Math.sin(a), b = (i / (RINGS - 1)) * LONG, belly = smooth(0.05, -0.35, up) * smooth(10.5, 7, b); // (a pale, pleated throat and belly)
    c.copy(BACK).lerp(FLANK, smooth(0.75, -0.1, up)).lerp(j % 2 ? PALE : GROOVE, belly); if (Math.sin(b * 7.3 + j * 2.1) > 0.93 && belly < 0.2) c.lerp(PALE, 0.35); // (and barnacles)
    c.toArray(col, (i * (ROUND + 1) + j) * 3);
    if (i && j) { const p = (i - 1) * (ROUND + 1) + j - 1, q = i * (ROUND + 1) + j - 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const wet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0, side: THREE.DoubleSide });
  wet.onBeforeCompile = (sh) => { sh.uniforms.uDay = dayU; sh.fragmentShader = 'uniform float uDay;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor * vec3(0.06, 0.19, 0.25) * uDay * (0.5 - 0.5 * dot(normal, viewMatrix[1].xyz)); // (the light the sea throws up at it)'); }; wet.customProgramCacheKey = () => 'whale'; seenFar(wet);
  const body = new THREE.Mesh(g, wet), group = new THREE.Group(); body.frustumCulled = false; group.add(body);
  // flat parts, dark above and pale below: an outline, half of it mirrored for the tail; `mid` its raised middle line
  const flat = (outline, mid, thick, both) => {
    const pos = [], cc = [], ix = [], put = (x, y, z, k) => { pos.push(x, y, z); k.toArray(cc, cc.length); return pos.length / 3 - 1; };
    for (const s of both ? [1, -1] : [1]) for (const face of [1, -1]) {
      const k = face > 0 ? BACK : PALE, m = mid.map(([x, z]) => put(x * s, face * thick, z, face > 0 ? FLANK : PALE)), o = outline.map(([x, z], i) => put(x * s, 0, z, i % 3 || face > 0 ? k : GROOVE));
      for (let i = 0; i + 1 < o.length; i++) { const near = (e) => { let best = 0, d = 1e9; mid.forEach(([x, z], q) => { const D = (x - outline[e][0]) ** 2 + (z - outline[e][1]) ** 2; if (D < d) { d = D; best = q; } }); return m[best]; }, p = near(i), q = near(i + 1); ix.push(p, o[i], o[i + 1]); if (p !== q) ix.push(p, o[i + 1], q); }
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); G.setIndex(ix); G.computeVertexNormals(); return new THREE.Mesh(G, wet);
  };
  const tail = flat([[0, 0.35], [0.45, 0.3], [1.05, 0.06], [1.65, -0.42], [2.2, -1.12], [1.72, -1.02], [1.2, -1.02], [0.7, -1.12], [0.3, -1.1], [0, -0.8]], [[0, 0], [0.7, -0.35], [1.5, -0.7]], 0.09, true);
  const fins = [1, -1].map((s) => { const f = flat([[0, 0.35], [0.9, 0.32], [1.7, 0.18], [2.6, -0.02], [3.4, -0.34], [3.7, -0.62], [3.1, -0.66], [2.1, -0.6], [1.0, -0.5], [0, -0.35]], [[0, 0], [1.2, -0.08], [2.6, -0.32]], 0.08, false); f.scale.x = s; return f; });
  const fin = flat([[0, 0.55], [0.3, 0.1], [0.5, -0.4], [0.22, -0.42], [0, -0.5]], [[0.12, 0]], 0.05, false); // (the small fin on its back)
  group.add(tail, fin, ...fins); group.visible = false; scene.add(group);
  return { group, body, tail, fins, fin };
}

// ── its way through the water: a line of points a quarter of a metre apart, `x` along its heading and `y` above the sea, with the slope there ──
const DU = 0.25, deg = Math.PI / 180;
/**
 * `n` times up through the surface, then the dive. Each time its spine tops out 0.35 m under the surface, so that its back stands a good half metre out; at the last it arches
 * over a metre above it and goes steeply down. `dive`: how far along that is.
 */
function course(n) {
  const X = [], Y = [], A = [], apart = 34, low = -3.4, last = 24 + n * apart;
  const at = (x) => { let y = low, slope = 0; for (let i = 0; i <= n; i++) { const top = i < n ? 3.05 : 4.6, w = i < n ? 7.4 : 8, q = (x - 24 - i * apart) / w, e = top * Math.exp(-q * q); y += e; slope -= (2 * q / w) * e; } return [y, slope]; };
  let x = 0, y = 0, a = 0; const put = () => { X.push(x); Y.push(y); A.push(a); };
  while (x < last) { const [h, s] = at(x); y = h; a = Math.atan(s); put(); x += Math.cos(a) * DU; }
  const dive = X.length * DU, down = (far, to) => { const from = a; for (let i = 1, k = far / DU; i <= k; i++) { const q = i / k; a = from + (to - from) * q * q * (3 - 2 * q); x += Math.cos(a) * DU; y += Math.sin(a) * DU; put(); } };
  down(5.5, -70 * deg); down(30, -80 * deg);
  return { X, Y, A, dive, long: (X.length - 1) * DU };
}

// ── foam and spray: soft dots ──
const DOTS = 480, dots = { at: new Float32Array(DOTS * 3), look: new Float32Array(DOTS * 3), v: new Float32Array(DOTS * 3), t: new Float32Array(DOTS).fill(9), life: new Float32Array(DOTS).fill(1), size: new Float32Array(DOTS), kind: new Uint8Array(DOTS), next: 0, mesh: null };
const lightU = { value: new THREE.Color() }, tallU = { value: 1 }, dayU = { value: 1 };
function makeDots() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dots.at, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('look', new THREE.BufferAttribute(dots.look, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { light: lightU, tall: tallU, ...bendU },
    // look: how wide it is (m), how much of it shows, and its kind: 1 lies on the water (foam: seen as flat as the water is), 0 mist, -1 to -2 thrown water: a ragged patch of white strands, which falls apart into drops as it flies
    vertexShader: BEND_GLSL + `uniform float tall; attribute vec3 look; varying vec4 vLook; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * bent(p); gl_PointSize = min(200.0, look.x * tall * projectionMatrix[1][1] / max(1.0, -p.z)); vLook = vec4(look.y, look.z > 0.5 ? clamp((cameraPosition.y - position.y) / length(cameraPosition - position), 0.06, 1.0) : 1.0, look.z < -0.5 ? 1.0 : 0.0, -look.z); }`,
    fragmentShader: `uniform vec3 light; varying vec4 vLook; float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; q.y /= vLook.y; float r = dot(q, q); if (r > 1.0) discard; float a = vLook.x * (1.0 - r) * (1.0 - r);
        if (vLook.z > 0.5) { vec2 p = q * vec2(4.6, 2.7) + vLook.w * 57.0; float w = noise(p) * 0.55 + noise(p * 2.9) * 0.45, from = 0.86 - 0.7 * vLook.x * (1.0 - r); a = 0.92 * smoothstep(from, from + 0.16, w); }
        gl_FragColor = vec4(light, a); }` }));
  m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m); dots.mesh = m;
}
const own = mulberry32(0x3A1E), rnd = (a, b) => a + (b - a) * own();
/** One dot: `kind` 0 mist, 1 thrown water, 2 foam on the sea. */
function dot(kind, x, y, z, vx, vy, vz, size, life) { const i = dots.next; dots.next = (i + 1) % DOTS; dots.at.set([x, y, z], i * 3); dots.v.set([vx, vy, vz], i * 3); dots.t[i] = 0; dots.life[i] = life; dots.size[i] = size; dots.kind[i] = kind; }
function moveDots(dt) {
  let any = false; const wx = WIND_DIR[0] * windU.value * 1.4, wz = WIND_DIR[1] * windU.value * 1.4;
  for (let i = 0; i < DOTS; i++) {
    if (dots.t[i] >= dots.life[i]) { dots.look[i * 3 + 1] = 0; continue; }
    any = true; dots.t[i] += dt; const t = Math.min(1, dots.t[i] / dots.life[i]), k = dots.kind[i], o = i * 3;
    if (k === 0) { const drag = Math.exp(-1.7 * dt); dots.v[o] = wx + (dots.v[o] - wx) * drag; dots.v[o + 1] = dots.v[o + 1] * drag - 0.5 * dt; dots.v[o + 2] = wz + (dots.v[o + 2] - wz) * drag; } else if (k === 1) dots.v[o + 1] -= 9.8 * dt;
    for (let c = 0; c < 3; c++) dots.at[o + c] += dots.v[o + c] * dt;
    if (k === 1 && dots.at[o + 1] < 0) dots.t[i] = dots.life[i];
    dots.look[o] = dots.size[i] * (k === 1 ? 0.75 + 0.6 * t : 0.4 + 0.9 * Math.sqrt(t)); dots.look[o + 1] = (k === 0 ? 0.42 : k === 1 ? 1 : 0.5) * smooth(0, 0.06, t) * (1 - t) ** (k === 2 ? 1 : k === 1 ? 0.8 : 1.4); dots.look[o + 2] = k === 2 ? 1 : k === 0 ? 0 : -1 - (i * 0.618) % 1;
  }
  dots.mesh.visible = any; if (!any) return;
  dots.mesh.geometry.attributes.position.needsUpdate = true; dots.mesh.geometry.attributes.look.needsUpdate = true;
  const day = clamp(cur.day ?? 1, 0, 1), glow = waterU.uGlow.value; lightU.value.copy(scene.fog.color).lerp(new THREE.Color(1, 1, 1), 0.15 + 0.6 * day).lerp(new THREE.Color(0.25, 0.85, 1), glow * 0.8); tallU.value = window.innerHeight * quality.dpr / 2;
}

// ── a show: where, which way, and what it does ──
const show = { on: false, kind: '', x: 0, z: 0, hx: 0, hz: 1, s: 0, way: null, t: 0, legs: 0, blown: false, seen: 0, count: 0 };
const T = new THREE.Vector3(), UP = new THREE.Vector3(), SIDE = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4();
/** Where the spine is `b` metres behind the snout: P; the way it points there: T; its own up: UP. */
function spine(b) {
  if (show.kind === 'leap') {
    // thrown: it comes up steeply, turning over on its side, and falls along its length
    const t = show.t, pitch = lerp(66, -8, smooth(0.5, 2.5, t)) * deg, half = LONG * 0.45, cx = 2.6 * t, cy = -7.4 + 11.4 * t - 3.05 * t * t, bend = (b - half) ** 2 * 0.011 * smooth(0.2, 1.4, t), roll = smooth(0.7, 2.6, t) * 2.0;
    const c = Math.cos(pitch), s = Math.sin(pitch), l = half - b; P.set(cx + c * l + s * bend, cy + s * l - c * bend, 0); T.set(c - s * 0.022 * (b - half), s + c * 0.022 * (b - half), 0).normalize(); UP.set(-T.y, T.x, 0).applyAxisAngle(T, roll);
  } else {
    const w = show.way, u = clamp((show.s - b) / DU, 0, w.X.length - 1.001), i = Math.floor(u), f = u - i, a = lerp(w.A[i], w.A[i + 1], f), before = Math.min(0, (show.s - b) / DU) * DU;
    P.set(lerp(w.X[i], w.X[i + 1], f) + before * Math.cos(w.A[0]), lerp(w.Y[i], w.Y[i + 1], f) + before * Math.sin(w.A[0]), 0); T.set(Math.cos(a), Math.sin(a), 0); UP.set(-T.y, T.x, 0);
    P.y += 2.1 * smooth(6.5, 13, b) * smooth(w.dive - 5, w.dive + 3, show.s - b); // (and its tail is lifted higher than its back was: the last you see of it stands upright)
  }
  // from its own upright plane (along, up) into the world
  const turn = (v) => { const along = v.x, over = v.z; v.x = show.hx * along + show.hz * over; v.z = show.hz * along - show.hx * over; return v; };
  turn(P); P.x += show.x; P.z += show.z; turn(T); turn(UP); SIDE.crossVectors(UP, T);
}
function pose() {
  const pos = whale.body.geometry.attributes.position, nor = whale.body.geometry.attributes.normal; let wet = 0;
  const put = (m, b, dx, dy, tilt = 0) => { spine(b); M.makeBasis(SIDE, UP, T); m.quaternion.setFromRotationMatrix(M); m.position.copy(P).addScaledVector(SIDE, dx).addScaledVector(UP, dy); if (tilt) m.rotateZ(tilt); };
  for (let i = 0; i < RINGS; i++) {
    const b = (i / (RINGS - 1)) * LONG, w = girthAt(b, 1), up = girthAt(b, 2), low = girthAt(b, 3); spine(b); if (P.y - low < 0 && P.y + up > 0) wet++;
    for (let j = 0; j <= ROUND; j++) { const a = (j / ROUND) * TAU, c = Math.cos(a), s = Math.sin(a), h = s > 0 ? up : low, k = i * (ROUND + 1) + j; pos.setXYZ(k, P.x + SIDE.x * c * w + UP.x * s * h, P.y + SIDE.y * c * w + UP.y * s * h, P.z + SIDE.z * c * w + UP.z * s * h); const nx = SIDE.x * c / w + UP.x * s / h, ny = SIDE.y * c / w + UP.y * s / h, nz = SIDE.z * c / w + UP.z * s / h, l = Math.hypot(nx, ny, nz) || 1; nor.setXYZ(k, nx / l, ny / l, nz / l); }
  }
  pos.needsUpdate = nor.needsUpdate = true;
  put(whale.tail, LONG - 0.15, 0, 0); put(whale.fin, 8.7, 0, girthAt(8.7, 2) - 0.12, Math.PI / 2);
  const flap = show.kind === 'leap' ? -0.35 + 0.5 * Math.sin(show.t * 2.2) : -0.75; whale.fins.forEach((f, i) => { const s = i ? -1 : 1; put(f, 3.9, s * 1.05, -0.35, s * flap); f.rotateY(s * 0.5); });
  return wet;
}
/** Deep water before you, `far` metres off, with room for it to go by across your view; false: none here. */
function findDeep(tries = 6) {
  const look = Math.atan2(-camera.matrixWorld.elements[8], -camera.matrixWorld.elements[10]);
  for (let i = 0; i < tries; i++) {
    const a = look + rnd(-0.55, 0.55) * (i < tries / 2 ? 1 : 3), r = rnd(95, 175), x = player.x + Math.sin(a) * r, z = player.z + Math.cos(a) * r; if (seaAt(x, z) < 0.3 || height(x, z) > -7) continue;
    const side = own() < 0.5 ? 1 : -1, h = a + side * (Math.PI / 2 + rnd(-0.35, 0.45)), hx = Math.sin(h), hz = Math.cos(h); let deep = true;
    for (const f of [-45, -22, 22, 45]) deep = deep && height(x + hx * f, z + hz * f) < -5.5; for (const f of [0.5, 0.8]) deep = deep && height(player.x + (x - player.x) * f, player.z + (z - player.z) * f) < 1.5;
    if (deep) return { x, z, hx, hz };
  }
  return null;
}
function begin(at, kind) {
  if (!whale) { whale = makeWhale(); makeDots(); }
  Object.assign(show, at, { on: true, kind, t: 0, s: LONG * 0.2, blown: false, seen: 0, splashed: false }); show.count++;
  if (kind === 'roll') { const n = own() < 0.5 ? 2 : 3; show.way = course(n); show.x -= show.hx * (24 + n * 17); show.z -= show.hz * (24 + n * 17); }
  whale.group.visible = true; whale.group.position.y = dots.mesh.position.y = tide.up; // (it all goes by the water, which stands higher in the last weeks)
}
let wait = 6, last = 0, owed = 0;
function updateWhales(dt) {
  if (dots.mesh && (show.on || dots.mesh.visible)) moveDots(dt);
  if (!show.on) {
    if ((wait -= dt) > 0) return; wait = 2.5;
    if (!seaShown() || whaleCoast(player.x, player.z) < 0.5) return;
    const at = findDeep(); if (at) begin(at, show.count > 0 && last !== 2 && own() < 0.3 ? 'leap' : 'roll'); last = show.kind === 'leap' ? 2 : 1;
    return;
  }
  show.t += dt;
  dayU.value = clamp(cur.day ?? 1, 0, 1); if (show.kind === 'roll') show.s += dt * 3.4; const wet = pose();
  // spray and foam: a breath as its head comes up, white water where it goes through the surface, a great splash when it falls
  if (show.kind === 'roll') {
    spine(2.3); const out = P.y + girthAt(2.3, 2);
    if (out > 0.18 && !show.blown) { show.blown = true; for (let k = 0; k < 34; k++) { const v = rnd(4, 11.5); dot(0, P.x, P.y + 0.8, P.z, T.x * 2 + rnd(-0.7, 0.7), v, T.z * 2 + rnd(-0.7, 0.7), rnd(1.1, 2.4), rnd(1.5, 3.1)); } burst(P.x, P.z, { range: 420, vol: 0.5, freq: 620, q: 0.5, attack: 0.06, release: 1.5 }); }
    if (out < -0.4) show.blown = false;
    if (wet && own() < dt * 16) { const b = rnd(1, LONG); spine(b); if (Math.abs(P.y) < 1.4) dot(2, P.x + SIDE.x * rnd(-1.4, 1.4), 0.06, P.z + SIDE.z * rnd(-1.4, 1.4), 0, 0, 0, rnd(1.8, 3.6), rnd(2.5, 5)); }
    if (show.s > show.way.long + LONG) end();
  } else {
    // water streams off it on the way up; where it falls through the surface it goes up on both sides, from the first touch to the last
    const up = show.t > 0.3 && show.t < 1.7, down = show.t > 2.5 && show.t < 4; owed = up || down ? owed + dt * (up ? 60 : 420) : 0;
    for (; owed > 1; owed--) {
      spine(rnd(0.3, LONG)); const s = own() < 0.5 ? -1 : 1;
      if (up) { if (P.y > 0 && P.y < 4) dot(1, P.x + SIDE.x * s * 0.8, P.y - 0.3, P.z + SIDE.z * s * 0.8, rnd(-0.8, 0.8), rnd(-1, 1.5), rnd(-0.8, 0.8), rnd(0.7, 1.5), 1.2); continue; }
      if (Math.abs(P.y) > 1.1) continue; const v = rnd(0.8, 4.2), a = rnd(-0.9, 0.9), ox = show.hz * s, oz = -show.hx * s, mist = own() < 0.3, high = own() ** 1.7;
      dot(mist ? 0 : 1, P.x + ox * rnd(0.6, 1.6), 0.15, P.z + oz * rnd(0.6, 1.6), ox * v + show.hx * a, 2.4 + high * (mist ? 6.5 : 9), oz * v + show.hz * a, mist ? rnd(1.6, 3.4) : lerp(2.9, 1.3, high) * rnd(0.8, 1.2), rnd(1.4, 2.4));
    }
    if (show.t > 2.9 && !show.splashed) { show.splashed = true; for (let k = 0; k < 34; k++) { spine(rnd(0, LONG)); dot(2, P.x + rnd(-2.8, 2.8), 0.06, P.z + rnd(-2.8, 2.8), 0, 0, 0, rnd(1.6, 5), rnd(4, 8)); } burst(P.x, P.z, { range: 520, vol: 0.9, type: 'lowpass', freq: 420, q: 0.4, attack: 0.05, release: 2.6 }); }
    if (show.t > 6) end();
  }
  // seen for a second and a half, in the picture: the first goes in the journal
  spine(4); if (P.y > -1) { P.project(camera); if (P.z < 1 && Math.abs(P.x) < 0.95 && Math.abs(P.y) < 0.95 && (show.seen += dt) > 1.5 && show.seen - dt <= 1.5) foundCreature('whale', 'A whale off the coast'); }
}
function end() { show.on = false; whale.group.visible = false; wait = rnd(45, 110); }
export function initWhales() { hooks.frame.push(updateWhales); }
/** One comes up now, if there is deep water before you ('leap': clear of the water). For the `whale` command and tests. */
export function callWhale(kind = 'roll') { const at = findDeep(60); if (at) begin(at, kind); return at; }
/** For tests: whether one is up, what it does, how far along, where the middle of it is, how high its highest part stands over the sea, how many have come, and how many dots of foam and spray there are. */
export const whaleView = () => ({ on: show.on, mid: show.on ? (spine(LONG / 2), P.toArray()) : null, top: whale ? whale.body.geometry.attributes.position.array.reduce((n, v, i) => (i % 3 === 1 && v > n ? v : n), -99) : -99, kind: show.kind, t: show.t, x: show.x, z: show.z, along: show.s, count: show.count, dots: dots.t.reduce((n, t, i) => n + (t < dots.life[i] ? 1 : 0), 0) });
