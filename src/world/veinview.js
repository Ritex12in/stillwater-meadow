// How what lies in the ground looks (where it lies: world/veins.js; its shapes: world/veinshapes.js). Near you each kind is drawn with one instanced mesh a part, made the
// first time one comes near, and coming up out of the ground with distance as the other things of the wild do. A vein is seen to be taken: its pieces go one
// after another as the share left in it falls (`aLeft`). From further off, to 330 m, a glint in the good's own colour says that something is there, a plume of steam stands
// over a sulphur vent, motes hang about a crystal cave.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { clamp, smooth } from '../core/math.js';
import { onRefold } from '../core/fold.js';
import { obstacles } from '../core/state.js';
import { std, weatherize, bothSides, neonAtNight, timeU, camU, windU, windWayU } from '../core/materials.js';
import { cur } from '../systems/time.js';
import { leftOf } from '../systems/taken.js';
import { treadGrass } from './grassfield.js';
import { swift } from './aloft.js';
import { VEINS, VEIN_CELL, veinOf, veinKnown } from './veins.js';
import { digGeos } from './veinshapes.js';

const SLOTS = 6, PARTS = ['still', 'gloss', 'moving', 'lit'], NEAR = 122, NEAR_LOW = 92, FAR = 330, reachU = { value: NEAR }, skyU = { value: new THREE.Color(0.7, 0.8, 0.9) };
/** The colour each good glints in. */
export const GLINT = { iron: '#ff9a63', coal: '#cfd4e6', oil: '#b59aff', copper: '#74ffc6', titanium: '#a9d0ff', sulphur: '#fff06a', obsidian: '#c3a0ff', sand: '#fff3cf', clay: '#ffb48a', bauxite: '#ff8a5c', rubber: '#fffdf0', grain: '#ffe07a', flax: '#9fd0ff', ice: '#c8f4ff', crystal: '#d3b4ff' };

// ───────────── near: the things themselves ─────────────
/** What the pieces do as a vein is taken (`pc`: a piece's own spot, and the share left at which it goes), the wind in the plants, a bubble in the oil, the jolt of a stroke; and coming up out of the ground with distance. */
const chunk = (moves, come) => `#include <begin_vertex>
  #ifdef USE_INSTANCING
  { float left = aLeft.x;
    if (pc.w < -1.5) { transformed.y *= 0.25 + 0.75 * left; transformed.xz *= 0.82 + 0.18 * left; }
    else if (pc.w > -0.5) {
      float when = pc.w; vec3 spot = pc.xyz;
      if (when > 1.5) { when -= 2.0; vec3 down = vec3(spot.x * 0.18, spot.y * 0.75, spot.z * 0.18) * (1.0 - left); transformed -= down; spot -= down + vec3(0.0, 0.25, 0.0); } // (it lies on a heap that sinks, and goes down with it)
      transformed = mix(spot, transformed, smoothstep(when, when + 0.07, left));
    }
    ${moves ? `vec2 ip = instanceMatrix[3].xz;
    if (mv.w > 3.5) { float sunk = 0.25 + 0.75 * left, q = fract(uTime * (0.16 + 0.1 * fract(mv.x * 3.7)) + mv.x * 5.3 + ip.x * 0.13), big = smoothstep(0.0, 0.7, q) * (1.0 - smoothstep(0.93, 0.96, q)) * step(0.08, left); vec3 hub = vec3(mv.x, mv.y * sunk, mv.z); transformed = hub + (transformed - vec3(mv.x * (0.82 + 0.18 * left), mv.y * sunk, mv.z * (0.82 + 0.18 * left))) * big; }
    else { float up = max(transformed.y - mv.y, 0.0), w = sin(uTime * 1.7 + (ip.x + mv.x * 2.0) * 0.31 + (ip.y + mv.z * 2.0) * 0.23) * 0.6 + sin(uTime * 3.1 + mv.x * 1.3 - mv.z * 0.9) * 0.3, g = pow(0.5 + 0.5 * sin(dot(ip + mv.xz * 2.0, uWay.xy) * 0.12 + uWay.z * 1.6 - uTime * 0.9), 4.0); vec2 lean = vec2(dot(instanceMatrix[0].xz, uWay.xy), dot(instanceMatrix[2].xz, uWay.xy)) / max(length(instanceMatrix[0].xyz), 0.001); up = min(up * up, 1.0 + up * 0.35) * 0.075 * min(uWind, 2.2); transformed.xz += (lean * (w + g * 2.0) + vec2(-lean.y, lean.x) * w * 0.3) * up; } // (with the one wind, as the vein itself is turned: core/materials.js)` : ''}
    transformed.y += dot(aBed, vec4(by, by.x * by.x - by.y * by.y, 2.0 * by.x * by.y)) + aLeft.z * dot(by, by); // (as high as the ground is there: world/veins.js bedOf)
    float jolt = aLeft.y * min(max(transformed.y, 0.0), 2.0) * 0.035; transformed.x += jolt * sin(uTime * 62.0 + transformed.z * 2.0); transformed.z += jolt * cos(uTime * 53.0 + transformed.x);
    ${come ? 'transformed *= 1.0 - smoothstep(uReach - 16.0, uReach, distance(instanceMatrix[3].xz, uCam.xz));' : ''} }
  #endif`;
function dug(mat, moves, come = true) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r); sh.uniforms.uTime = timeU; sh.uniforms.uWind = windU; sh.uniforms.uWay = windWayU; if (come) { sh.uniforms.uCam = camU; sh.uniforms.uReach = reachU; }
    sh.vertexShader = `attribute vec4 pc;\nattribute vec2 by;\nattribute vec3 aLeft;\nattribute vec4 aBed;\nuniform float uTime;\n${moves ? 'attribute vec4 mv;\nuniform float uWind;\nuniform vec3 uWay;\n' : ''}${come ? 'uniform vec3 uCam;\nuniform float uReach;\n' : ''}` + sh.vertexShader.replace('#include <begin_vertex>', chunk(moves, come));
  };
  mat.customProgramCacheKey = () => key + '|dug' + (moves ? '-moves' : '') + (come ? '-come' : '');
  return mat;
}
/** Crystals glow a little by day too, in their own colour. */
function aglow(mat, k) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(2)};`); };
  mat.customProgramCacheKey = () => key + '|aglow' + k;
  return mat;
}
/** What shines mirrors the sky, the more the flatter you look along it: black glass, ice and metal are known by that. (There is no picture of the sky to mirror: the colour of the haze stands for it.) */
function shines(mat) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r); sh.uniforms.uSky = skyU;
    sh.fragmentShader = 'uniform vec3 uSky;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { vec3 eye = normalize(vViewPosition); float flat1 = 1.0 - saturate(dot(normal, eye)), up = dot(reflect(-eye, normal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); totalEmissiveRadiance += uSky * (0.12 + 0.6 * flat1 * flat1 * flat1) * smoothstep(-0.2, 0.55, up); }`);
  };
  mat.customProgramCacheKey = () => key + '|shines';
  return mat;
}
let mats = null;
function makeMats() {
  const white = (o) => std('#ffffff', Object.assign({ vertexColors: true }, o)), depth = (moves) => dug(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), moves, false);
  // (which way a face looks is in the shapes themselves, so that a dune can be smooth; what grows is lit as grass and leaves are)
  mats = {
    still: dug(weatherize(white({ flatShading: false }), 'std'), false), gloss: dug(shines(weatherize(white({ roughness: 0.24 }), 'std')), false),
    moving: dug(bothSides(weatherize(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lam')), true), lit: dug(shines(aglow(neonAtNight(white({ roughness: 0.2 }), 0.75), 0.42)), false),
    shadow: depth(false), movingShadow: depth(true),
  };
}

const kinds = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), P = new THREE.Vector3(), V = new THREE.Vector3(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
let low = false, shown = [], blocks = [], lost = 0;
const formOf = (k, good) => {
  const i = low ? 1 : 0; if (k.forms[i]) return k.forms[i];
  const g = k.forms[i] = digGeos(good, low); for (const part of PARTS) if (g[part]) { g[part].setAttribute('aLeft', k.left); g[part].setAttribute('aBed', k.bed); g[part].boundingSphere = k.ball; }
  return g;
};
function setOf(good) {
  let k = kinds.get(good); if (k) return k;
  if (!mats) makeMats();
  k = { forms: [null, null], left: new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * 3), 3).setUsage(THREE.DynamicDrawUsage), bed: new THREE.InstancedBufferAttribute(new Float32Array(SLOTS * 4), 4), ball: new THREE.Sphere() }; kinds.set(good, k); // (left: the share left, the jolt of a stroke, and the last number of its bed)
  const g = formOf(k, good);
  for (const part of PARTS) {
    if (!g[part]) continue;
    const m = k[part] = new THREE.InstancedMesh(g[part], mats[part], SLOTS);
    m.count = 0; m.visible = false; m.castShadow = part !== 'lit'; m.receiveShadow = part !== 'lit'; m.userData.pooledLandmark = true; m.customDepthMaterial = part === 'moving' ? mats.movingShadow : mats.shadow;
    scene.add(m);
  }
  return k;
}
/** What a vein has in your way: [x, z, r] in its own frame, or nothing (you walk through a stand of grain). */
const IN_WAY = { oil: [[0, 0, 2.0]], sand: [[0, -0.6, 1.9], [-2.1, 0.2, 0.9], [2.1, 0.2, 0.9]], grain: [], flax: [], rubber: [[-1.35, 0.35, 0.4], [1.3, 0.55, 0.4], [0.05, -1.35, 0.42]], clay: [[0, -0.6, 1.5], [-1.4, -0.4, 1.0], [1.4, -0.4, 1.0]], coal: [[0, -0.5, 1.7], [-1.5, -0.2, 1.05], [1.5, -0.2, 1.05], [0, -1.55, 1.3], [-1.7, -1.1, 1.05], [1.7, -1.1, 1.05]], crystal: [[0, -0.9, 1.9], [-1.4, 0.65, 0.65], [1.45, 0.6, 0.65]] };
export const STAYS = new Set(['clay', 'coal', 'crystal', 'rubber']); // (the bank, the cave and the trees stand there when all is taken; where another vein was you can walk)
export const blocksOf = (v) => { const c = Math.cos(v.ry), n = Math.sin(v.ry); return (IN_WAY[v.good] || [[0, 0, VEINS[v.good].r * 0.66]]).map(([x, z, r]) => ({ x: v.x + (x * c + z * n) * v.s, z: v.z + (z * c - x * n) * v.s, r: r * v.s })); };

// ── made ahead of time, so that nothing stops when the first vein comes in sight ──
let warm = null, soon = false;
/** The shaders of all the parts, at the beginning, behind the loading picture: each is drawn for a few frames with nothing in it. */
function warmUp() {
  if (!mats) makeMats();
  const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['pc', 4], ['by', 2], ['mv', 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(3 * n), n)); for (const [k, n] of [['aLeft', 3], ['aBed', 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n), n));
  warm = { frames: 0, list: PARTS.map((part) => { const m = new THREE.InstancedMesh(g, mats[part], 1); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = part !== 'lit'; m.customDepthMaterial = part === 'moving' ? mats.movingShadow : mats.shadow; m.userData.pooledLandmark = true; scene.add(m); return m; }) };
}
/** The shapes of the kinds that glint further off, one at a time, when there is a moment to spare (each takes some hundredths of a second). */
function makeAhead(list) {
  const next = list.find((v) => !kinds.has(v.good)); if (!next || soon) return; soon = true;
  const go = () => { soon = false; setOf(next.good); makeAhead(far); }; if (window.requestIdleCallback) window.requestIdleCallback(go, { timeout: 6000 }); else setTimeout(go, 700);
}

const share = (v) => clamp(leftOf(v.id, v.all) / v.all, 0, 1), lively = new Map(); // (veins being worked: `share` as it is drawn just now, `jolt` of the last stroke)
/** A stroke has struck a vein: it jolts, and the pieces it lost sink away. */
export function struck(v) { const was = lively.get(v.id); lively.set(v.id, { share: was ? was.share : v.seen === undefined ? 1 : v.seen, jolt: 1 }); }
function setNear(list) {
  shown = list; lost = 0;
  const by = new Map(); for (const v of list) { if (!by.has(v.good)) by.set(v.good, []); by.get(v.good).push(v); }
  for (const [good, k] of kinds) { k.of = by.get(good) || []; if (!k.of.length) for (const part of PARTS) if (k[part]) { k[part].count = 0; k[part].visible = false; } }
  for (const [good, vs] of by) {
    const k = setOf(good), n = Math.min(SLOTS, vs.length); k.of = vs; lost += vs.length - n;
    k.ball.center.set(0, 0, 0); for (let i = 0; i < n; i++) k.ball.center.add(V.set(vs[i].x, vs[i].y, vs[i].z)); k.ball.center.multiplyScalar(1 / n); k.ball.radius = 0; for (let i = 0; i < n; i++) k.ball.radius = Math.max(k.ball.radius, k.ball.center.distanceTo(V.set(vs[i].x, vs[i].y, vs[i].z)) + vs[i].r + 6);
    for (const part of PARTS) {
      const m = k[part]; if (!m) continue;
      for (let i = 0; i < n; i++) { const v = vs[i]; M.compose(P.set(v.x, v.y, v.z), T.setFromUnitVectors(UP, N.set(v.nx, 1, v.nz).normalize()).multiply(Q.setFromAxisAngle(UP, v.ry)), V.setScalar(v.s)); m.setMatrixAt(i, M); }
      m.count = n; m.visible = true; m.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < n; i++) k.bed.setXYZW(i, ...vs[i].bed.slice(0, 4)); k.bed.needsUpdate = true; setLeft(k);
  }
  for (const b of blocks) { const i = obstacles.indexOf(b); if (i >= 0) obstacles.splice(i, 1); }
  blocks = []; for (const v of list) if (STAYS.has(v.good) || share(v) > 0) for (const b of v.blocks || (v.blocks = blocksOf(v))) { obstacles.push(b); blocks.push(b); }
  treadGrass(list, 'veins');
}
function setLeft(k) { k.of.forEach((v, i) => { if (i >= SLOTS) return; const l = lively.get(v.id); if (!l) v.seen = share(v); k.left.setXYZ(i, l ? l.share : v.seen, l ? l.jolt : 0, v.bed[4]); }); k.left.needsUpdate = true; }

// ───────────── further off: glints, steam, motes ─────────────
const DOTS = 170, PUFFS = 9, PUFFS_LOW = 4, dots = { at: new Float32Array(DOTS * 3), tint: new Float32Array(DOTS * 3), how: new Float32Array(DOTS * 3), mesh: null }, lightU = { value: new THREE.Color(1, 1, 1) };
function makeDots() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, n] of [['aAt', 'at'], ['aTint', 'tint'], ['aHow', 'how']]) g.setAttribute(k, new THREE.InstancedBufferAttribute(dots[n], 3));
  // (aHow: what it is, 0 a glint, 1 steam, 2 a mote; its own moment; its size. The colours are laid on as light where the alpha is 0, and as mist where it is not)
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime: timeU, uCam: camU, uWind: windU, uWay: windWayU, uLight: lightU, ...bendU },
    vertexShader: BEND_GLSL + `attribute vec3 aAt; attribute vec3 aTint; attribute vec3 aHow; uniform float uTime; uniform vec3 uCam, uWay; uniform float uWind; varying vec2 vP; varying vec4 vC; varying float vKind;
      void main() {
        vP = position.xy; vKind = aHow.x; vec3 at = aAt; float d = distance(at.xz, uCam.xz), own = aHow.y, size = aHow.z, a = 1.0 - smoothstep(${(FAR - 50).toFixed(1)}, ${FAR.toFixed(1)}, d);
        if (aHow.x < 0.5) { float w = uTime * 0.9 + own * 40.0; a *= (0.25 + 0.75 * pow(0.5 + 0.5 * sin(w), 3.0)) * smoothstep(6.0, 26.0, d); size *= 0.5 + d * 0.021; }
        else if (aHow.x < 1.5) { float t = fract(uTime * 0.07 + own); at.y += t * 10.5; at.xz += uWay.xy * t * t * (1.6 + 3.0 * uWind) + vec2(sin(own * 50.0 + uTime * 0.7), cos(own * 31.0 + uTime * 0.6)) * 0.45 * t; size *= (0.42 + 2.7 * t) * (1.0 + d * 0.0022); a *= 0.62 * smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - 0.2 * t); }
        else { float t = uTime * 0.23 + own * 30.0; at += vec3(sin(t * 1.3 + own * 9.0) * 1.5, 0.5 + 0.8 * sin(t * 0.9 + own * 21.0), cos(t + own * 17.0) * 1.1); a *= 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * 5.0), 3.0); size *= 1.0 + d * 0.006; }
        vC = vec4(aTint, a); vec4 p = bent(viewMatrix * vec4(at, 1.0)); p.xy += position.xy * size; gl_Position = projectionMatrix * p; if (a < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 0.0);
      }`,
    fragmentShader: `uniform vec3 uLight; varying vec2 vP; varying vec4 vC; varying float vKind;
      void main() {
        float r = length(vP); if (r > 1.0) discard;
        if (vKind < 0.5) { float star = pow(max(0.0, 1.0 - r), 2.0) * (0.55 / (0.55 + 60.0 * vP.x * vP.x * vP.y * vP.y * 40.0)) * 0.75 + exp(-r * r * 42.0) * 1.1; gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), exp(-r * r * 60.0)) * star, min(1.0, star) * 0.7) * vC.a; }
        else if (vKind < 1.5) { float a = vC.a * (1.0 - r * r) * (1.0 - r * r); gl_FragColor = vec4(vC.rgb * uLight * a, a); }
        else gl_FragColor = vec4(vC.rgb * (exp(-r * r * 30.0) * 1.3 + pow(1.0 - r, 3.0) * 0.35) * vC.a, 0.0);
      }` });
  const m = dots.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 4; scene.add(m);
}
const C = new THREE.Color();
/** The glints of all veins within reach that have something left in them. */
function setFar(list) {
  if (!dots.mesh) makeDots();
  let n = 0; const put = (x, y, z, tint, kind, own, size) => { if (n >= DOTS) return; dots.at.set([x, y, z], n * 3); C.set(tint); dots.tint.set([C.r, C.g, C.b], n * 3); dots.how.set([kind, own, size], n * 3); n++; };
  for (const v of list) {
    const own = (v.seed % 997) / 997, full = share(v), top = v.y + VEINS[v.good].tall * v.s;
    if (full > 0) put(v.x, top + 0.35, v.z, GLINT[v.good], 0, own, 1);
    if (v.good === 'sulphur') for (let k = 0, n = low ? PUFFS_LOW : PUFFS; k < n; k++) put(v.x, v.y + 0.55, v.z, '#f7f5e6', 1, own + k / n, 1.25);
    if (v.good === 'crystal' && full > 0) for (let k = 0; k < (low ? 2 : 6); k++) put(v.x + Math.sin(v.ry) * 1.3, v.y + 1.1, v.z + Math.cos(v.ry) * 1.3, k % 2 ? '#c9a4ff' : '#9fb4ff', 2, own + k * 0.17, 0.2);
  }
  const g = dots.mesh.geometry; g.instanceCount = n; dots.mesh.visible = n > 0; for (const k of ['aAt', 'aTint', 'aHow']) g.attributes[k].needsUpdate = true;
}

// ───────────── each frame ─────────────
let at = null, waiting = [], far = [], stale = true;
onRefold(() => { at = null; });
/** The veins are to be laid out again (one was used up, or stands again after a new beginning). */
export const refreshVeins = () => { at = null; shown = []; };
/** Keep the veins round a spot: work out the cells that have come within reach (the nearest first, for about a millisecond), and show what is near. */
export function updateVeins(x, z, dt, now = false) {
  if (!warm) warmUp(); else if (warm.list && ++warm.frames > 4) { for (const m of warm.list) { scene.remove(m); m.dispose(); } warm.list[0].geometry.dispose(); warm.list = null; }
  if (swift() && !now) return; // (at the speed of an aeroplane they are behind you before they could be laid out)
  if (!at || (x - at.x) ** 2 + (z - at.z) ** 2 > 64) {
    at = { x, z }; waiting = []; stale = true;
    for (let cz = Math.floor((z - FAR) / VEIN_CELL); cz <= Math.floor((z + FAR) / VEIN_CELL); cz++) for (let cx = Math.floor((x - FAR) / VEIN_CELL); cx <= Math.floor((x + FAR) / VEIN_CELL); cx++) if (!veinKnown(cx, cz)) waiting.push([Math.hypot((cx + 0.5) * VEIN_CELL - x, (cz + 0.5) * VEIN_CELL - z), cx, cz]);
    waiting.sort((a, b) => b[0] - a[0]);
  }
  for (const until = performance.now() + 1; waiting.length;) { const [, cx, cz] = waiting.pop(); if (veinOf(cx, cz)) stale = true; if (!now && performance.now() > until) break; }
  if (stale) {
    stale = false; far = []; const near = [], reach = (low ? NEAR_LOW : NEAR) + 12;
    for (let cz = Math.floor((z - FAR) / VEIN_CELL); cz <= Math.floor((z + FAR) / VEIN_CELL); cz++) for (let cx = Math.floor((x - FAR) / VEIN_CELL); cx <= Math.floor((x + FAR) / VEIN_CELL); cx++) { const v = veinKnown(cx, cz) && veinOf(cx, cz); if (!v) continue; const d = Math.hypot(v.x - x, v.z - z); if (d < FAR + 10) far.push(v); if (d < reach) near.push(v); }
    if (near.length !== shown.length || near.some((v) => !shown.includes(v))) setNear(near); setFar(far); makeAhead(far);
  }
  if (lively.size) {
    let gone = false;
    for (const [id, l] of lively) { const v = shown.find((q) => q.id === id), to = v ? share(v) : l.share; l.jolt = Math.max(0, l.jolt - dt * 3.2); l.share += (to - l.share) * Math.min(1, dt * 7); if (!v || (l.jolt <= 0 && Math.abs(l.share - to) < 0.002)) { lively.delete(id); if (v) { v.seen = to; if (to <= 0) gone = true; } } }
    if (gone) { stale = true; shown = []; } // (all of it is laid out again: nothing stands in your way there now)
    for (const k of kinds.values()) if (k.of && k.of.length) setLeft(k);
  }
  if (shown.length || (dots.mesh && dots.mesh.visible)) { const day = smooth(0, 1, clamp(cur.day ?? 1, 0, 1)); lightU.value.copy(scene.fog.color).lerp(C.set('#ffffff'), 0.1 + 0.6 * day); skyU.value.copy(scene.fog.color).lerp(C, 0.3 * day); }
}
/** The graphics level: Low draws the simpler shapes, and from less far. */
export function setVeinsLow(isLow) {
  reachU.value = isLow ? NEAR_LOW : NEAR; if (isLow === low) return; low = isLow; at = null;
  for (const [good, k] of kinds) { const g = formOf(k, good); for (const part of PARTS) if (k[part] && g[part]) k[part].geometry = g[part]; }
  const list = shown; shown = []; setNear(list);
}
/** For tests: what is laid out just now. */
export const veinsView = () => ({ near: shown.map((v) => ({ id: v.id, good: v.good, x: v.x, z: v.z, y: v.y, left: leftOf(v.id, v.all), all: v.all })), far: far.length, dots: dots.mesh ? dots.mesh.geometry.instanceCount : 0, waiting: waiting.length, lost, low, blocks: blocks.length, tris: [...kinds].reduce((n, [, k]) => n + PARTS.reduce((m, p) => m + (k[p] && k[p].visible ? (k[p].geometry.attributes.position.count / 3) * k[p].count : 0), 0), 0) });
