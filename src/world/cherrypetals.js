// Petals falling from the wild blossom trees, in each tree's own colour, and leaves from the stands of turned ones (core/fields.js). (The owner's repainted meadow: "Cherry blossom looks better in AI generated
// image"; its cherries shed petals that drift down out of the crowns). Each petal belongs to one of the nearest blossom
// trees: it leaves the crown somewhere in it, tumbles down to the ground drifting on the wind, and starts again. All on
// the GPU; each frame only the trees' places are passed in. Not under a tree whose blossom is gone (a cherry in winter),
// fewer in the rain. The petals around you in a grove (features/seasons.js) are as they were; these are under any cherry.
import * as THREE from 'three';
import { WIND_DIR, neonU } from '../core/materials.js';
import { scene } from '../core/render.js';
import { mulberry32 } from '../core/math.js';
import { cur } from '../systems/time.js';
import { CHERRY } from './kitplants.js';
import { TREE_COLOURS } from './vegetation.js';

/** How bright a petal in the air is just now: by day as the day is; it is thin, so before an evening sky it is as light as that is, and never a dark speck; by night it glows with the crowns (core/materials.js blossomGlow). */
export const petalLight = () => { const h = cur.horizon; return Math.max(0.35 + 0.65 * Math.max(cur.day, 0.2), 0.4 + 0.6 * neonU.value, Math.min(1, 1.45 * (0.3 * h.r + 0.59 * h.g + 0.11 * h.b))); };

const TREES = 12, MAX_PER = 40, REACH = 55;
const H = 6.6 * CHERRY.tall; // (a wild cherry's height at s = 1: world/kitplants.js TREE_HEIGHT.blossom)

const vertex = `
  uniform vec4 uTree[${TREES}]; uniform vec3 uHue[${TREES}]; uniform float uTime; uniform float uPer; uniform vec2 uDrift; uniform float uScale;
  attribute vec4 aSeed; attribute float aTree;
  varying float vA; varying float vSpin; varying vec3 vCol;
  #include <fog_pars_vertex>
  void main() {
    int ti = int(aTree + 0.5); vec4 tr = vec4(0.0); vec3 hue = vec3(1.0); // (tr: the tree's foot and its height; hue: its petals')
    for (int i = 0; i < ${TREES}; i++) if (i == ti) { tr = uTree[i]; hue = uHue[i]; }
    float slot = floor(aSeed.w * 1000.0);
    float h = max(tr.w, 0.05), r = h * 0.36 * ${CHERRY.wide.toFixed(2)} / 1.32;
    float period = 4.0 + h * 0.55 + aSeed.y * 3.0, ph = uTime / period + fract(aSeed.w * 97.13 + aSeed.x * 3.1);
    float life = fract(ph), turn = floor(ph);
    // (a new place in the crown each time round)
    float a = fract(sin(dot(vec2(slot, turn), vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
    float d = sqrt(fract(sin(dot(vec2(slot + 7.0, turn), vec2(39.346, 11.135))) * 24634.6345)) * r;
    vec3 p = vec3(tr.x + cos(a) * d, tr.y + h * (0.55 + 0.35 * aSeed.x), tr.z + sin(a) * d);
    float fall = p.y - tr.y;
    p.y -= fall * life;
    float t = life * period;
    p.xz += uDrift * t * (0.7 + 0.6 * aSeed.y);
    p.x += sin(uTime * 1.3 + aSeed.w * 40.0) * 0.35;
    p.z += cos(uTime * 1.1 + aSeed.w * 23.0) * 0.25;
    vA = smoothstep(0.0, 0.06, life) * (1.0 - smoothstep(0.9, 1.0, life)) * step(aSeed.z, uPer) * step(0.001, tr.w);
    vSpin = uTime * (2.0 + 3.0 * aSeed.y) + aSeed.w * 30.0;
    vCol = mix(hue, vec3(1.0), 0.6 * aSeed.y * aSeed.y); // (deeper than they show: the picture's grade takes a third of the pink out)
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * bent(mv);
    gl_PointSize = vA > 0.0 ? 0.24 * uScale / max(-mv.z, 0.1) : 0.0;
    vec4 mvPosition = mv;
    #include <fog_vertex>
  }`;
const fragment = `
  uniform vec3 uLight; uniform float uOpacity;
  varying float vA; varying float vSpin; varying vec3 vCol;
  #include <fog_pars_fragment>
  void main() {
    // (a petal: an oval with a nick at its tip, tumbling, so now broad, now edge on)
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float c = cos(vSpin * 0.37), s = sin(vSpin * 0.37);
    q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    q.x /= max(abs(cos(vSpin)), 0.25);
    float e = length(q * vec2(1.6, 1.0));
    float nick = smoothstep(0.18, 0.0, length(q - vec2(0.0, 0.95)));
    float al = (1.0 - smoothstep(0.85, 1.0, e)) * (1.0 - nick) * vA * uOpacity;
    if (al < 0.02) discard;
    gl_FragColor = vec4(vCol * uLight * (0.88 + 0.12 * q.y), al);
    #include <fog_fragment>
  }`;

let pts = null, mat = null, per = 0;
const trees = [], spots = [];

function build() {
  const n = TREES * MAX_PER, seed = new Float32Array(n * 4), tree = new Float32Array(n), r = mulberry32(8807);
  for (let i = 0; i < n; i++) {
    tree[i] = i % TREES;
    // (z: which share of the petals this one is in, so fewer are shown on lower settings without moving the rest)
    seed[i * 4] = r(); seed[i * 4 + 1] = r(); seed[i * 4 + 2] = (Math.floor(i / TREES) + r()) / MAX_PER; seed[i * 4 + 3] = (i + r() * 0.5) / 1000;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  geo.setAttribute('aTree', new THREE.BufferAttribute(tree, 1));
  mat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTree: { value: Array.from({ length: TREES }, () => new THREE.Vector4()) }, uHue: { value: Array.from({ length: TREES }, () => new THREE.Color(1, 1, 1)) }, uTime: { value: 0 }, uPer: { value: 0 },
      uDrift: { value: new THREE.Vector2() }, uScale: { value: window.innerHeight / 2 }, uLight: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 1 },
    }]),
    vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, fog: true,
  });
  pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.visible = false;
  scene.add(pts);
}

/** How many petals a tree sheds at once (0 for none): by the graphics setting. */
export function setCherryPetals(n) { per = Math.min(MAX_PER, n); if (pts) mat.uniforms.uPer.value = per / MAX_PER; }
/** The blossom trees and the turned ones drawn near you (world/wilds.js, when they change): those shed petals, or leaves. */
export function setCherryTrees(list) { trees.length = 0; for (const t of list) if (t.type === 'blossom' || t.sheds) trees.push(t); }
/** The colour of a tree's petals: the owner's pink from a pink tree; from another, its blossom's hue, a little paler; a turned tree's leaves are as they are on it. */
function hueOf(t, out) {
  if (t.type === 'blossom' && t.color.equals(TREE_COLOURS.blossom[0])) return out.setRGB(1, 0.52, 0.7);
  if (t.sheds) return out.copy(t.color);
  out.copy(t.color); return out.multiplyScalar(1 / Math.max(out.r, out.g, out.b, 0.01)).lerp(WHITE, 0.1);
}
const WHITE = new THREE.Color(1, 1, 1);
export function resizeCherryPetals(h) { if (mat) mat.uniforms.uScale.value = h / 2; }

/**
 * Once a frame, with `wind` and `rain` from the weather.
 */
export function updateCherryPetals(t, cam, wind, rain) {
  if (!per) { if (pts) pts.visible = false; return; }
  if (!pts) build();
  spots.length = 0;
  for (const it of trees) {
    if (it.leaves === 'winter') continue;
    const d = Math.hypot(it.x - cam.x, it.z - cam.z);
    if (d < REACH) spots.push([d, it]);
  }
  spots.sort((a, b) => a[0] - b[0]);
  const u = mat.uniforms.uTree.value, hue = mat.uniforms.uHue.value;
  for (let i = 0; i < TREES; i++) { const it = spots[i] && spots[i][1]; if (it) { u[i].set(it.x, it.y + 0.15, it.z, it.sheds ? it.top : H * it.s); hueOf(it, hue[i]); } else u[i].set(0, 0, 0, 0); }
  pts.visible = spots.length > 0;
  mat.uniforms.uTime.value = t % 20000;
  mat.uniforms.uPer.value = (per / MAX_PER) * (1 - rain * 0.6);
  mat.uniforms.uDrift.value.set((0.1 + wind * 0.5) * WIND_DIR[0], (0.1 + wind * 0.5) * WIND_DIR[1]); // (with the one wind: materials.js WIND_DIR)
  mat.uniforms.uLight.value.setScalar(petalLight());
}
/** For tests: petals a tree sheds at once, blossom trees drawn near, and how many of them are shedding now. */
export const cherryPetalStats = () => ({ per, near: trees.length, shedding: Math.min(TREES, spots.length), drawn: !!(pts && pts.visible) });
