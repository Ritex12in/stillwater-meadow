// Butterflies, made in code (the owner: "life, but existing one are not detailed"; step 6 of the meadow shot,
// docs/endless-world.md; the repainted meadow has orange ones over the flowers). Seven kinds, each wing painted in code
// (a monarch's orange with black veins and white-dotted edges, a cabbage white's black tips and spots, a common blue,
// a pale brimstone, a peacock's eyes, a small tortoiseshell, an orange tip), fore and hind wings shaped, on a body with a
// furred thorax and clubbed antennae. They flutter in fits, glide now and then, wander over the meadow and settle on
// the grass a while, slowly opening and closing their wings, then go on. Out by day in fair weather (main.js says when);
// 8 on Low, 14 on Medium, 20 on High, 24 on Ultra, round you as you go. All of them are one draw: their wings are painted side by side on one picture, and the shader opens and
// closes them (as a body and two wings each, they were seventy).
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../core/render.js';
import { TAU, mulberry32 } from '../core/math.js';
import { heightAt } from '../core/shape.js';
import { aloft } from './aloft.js';

const MAX = 24, SPAN = 0.12; // (how long one side's wings are, of a kind of size 1)
/** The kinds: name, how big, and how its wings are painted (on a 128-square, the hinge on the left edge, the head up). */
const KINDS = [
  { name: 'monarch', size: 1.2, paint: (g) => wings(g, '#ee8a1e', { veins: '#1d140e', edge: '#1d140e', dots: '#fff6e8', base: '#c76a12' }) },
  { name: 'cabbage white', size: 0.95, paint: (g) => { wings(g, '#f7f4ec', { base: '#e9e4d8' }); tip(g, '#2a2622'); spot(g, 70, 44, 6, '#2a2622'); spot(g, 52, 50, 5, '#2a2622'); } },
  { name: 'common blue', size: 0.75, paint: (g) => wings(g, '#6f9fec', { base: '#4a6fb8', edge: '#f4f4f8' }) },
  { name: 'brimstone', size: 1.0, paint: (g) => { wings(g, '#ece47c', { base: '#dcd468' }); spot(g, 58, 46, 3, '#e08a2a'); spot(g, 46, 92, 3, '#e08a2a'); } },
  { name: 'peacock', size: 1.05, paint: (g) => { wings(g, '#a8352b', { base: '#6e2a22', edge: '#3a2a26' }); eye(g, 84, 34, 11); eye(g, 54, 100, 10); } },
  { name: 'small tortoiseshell', size: 0.9, paint: (g) => { wings(g, '#e5772c', { base: '#5a3a26', edge: '#2a1e18', dots: '#5aa0e0' }); for (const [x, y] of [[60, 40], [78, 30], [92, 50]]) spot(g, x, y, 6, '#1e1612'); spot(g, 104, 30, 5, '#f4e6a0'); } },
  { name: 'orange tip', size: 0.85, paint: (g) => { wings(g, '#f6f4ee', { base: '#e6e8de' }); tip(g, '#f08a2a', 0.5); spot(g, 62, 44, 3, '#2a2622'); } },
];

// ── painting ──
function forePath(g) { g.beginPath(); g.moveTo(4, 50); g.bezierCurveTo(30, 24, 80, 4, 116, 6); g.bezierCurveTo(124, 26, 118, 52, 106, 72); g.bezierCurveTo(70, 76, 30, 74, 4, 72); g.closePath(); }
function hindPath(g) { g.beginPath(); g.moveTo(4, 64); g.bezierCurveTo(50, 60, 100, 74, 100, 96); g.bezierCurveTo(100, 120, 56, 126, 30, 120); g.bezierCurveTo(12, 114, 4, 96, 4, 80); g.closePath(); }
function wings(g, col, o = {}) {
  for (const path of [hindPath, forePath]) {
    path(g);
    const rg = g.createRadialGradient(4, 66, 4, 4, 66, 110);
    rg.addColorStop(0, o.base || col); rg.addColorStop(0.35, col); rg.addColorStop(1, col);
    g.fillStyle = rg; g.fill();
    if (o.edge) { g.save(); path(g); g.clip(); g.lineWidth = 10; g.strokeStyle = o.edge; path(g); g.stroke(); g.restore(); }
    if (o.veins) { g.save(); path(g); g.clip(); g.strokeStyle = o.veins; g.lineWidth = 2; for (let k = 0; k < 7; k++) { const a = -0.9 + k * 0.32; g.beginPath(); g.moveTo(4, 66); g.quadraticCurveTo(50 * Math.cos(a) + 10, 66 + 40 * Math.sin(a), 130 * Math.cos(a), 66 + 90 * Math.sin(a)); g.stroke(); } g.restore(); }
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(30, 22, 16, 0.6)'; path(g); g.stroke();
  }
  if (o.dots) { g.fillStyle = o.dots; for (const [x, y] of [[114, 12], [119, 28], [114, 46], [107, 62], [96, 104], [80, 116], [58, 121], [38, 118]]) { g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill(); } }
}
function tip(g, col, k = 0.4) { g.save(); forePath(g); g.clip(); g.fillStyle = col; g.beginPath(); g.ellipse(122, 14, 128 * k, 34, -0.5, 0, TAU); g.fill(); g.restore(); }
function spot(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function eye(g, x, y, r) { spot(g, x, y, r, '#1a1410'); spot(g, x, y, r * 0.75, '#e9d27a'); spot(g, x, y, r * 0.5, '#3b6fc0'); spot(g, x - r * 0.15, y - r * 0.1, r * 0.25, '#1a1410'); }

/** All the kinds' wings on one picture, four to a row, each with a margin round it; the last field is the body's fur. */
function wingsPicture() {
  const cv = Object.assign(document.createElement('canvas'), { width: 640, height: 320 }), g = cv.getContext('2d');
  KINDS.forEach((kind, k) => { g.save(); g.translate((k % 4) * 160 + 16, (k >> 2) * 160 + 16); kind.paint(g); g.restore(); });
  g.fillStyle = '#241d18'; g.fillRect(480, 160, 160, 160);
  return new THREE.CanvasTexture(cv);
}

// ── shapes ──
/** What the shader has to know of a part: which wing it is (-1 the left one, 1 the right one, 0 the body). */
const part = (geo, wing) => geo.setAttribute('aWing', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(wing), 1));
/** One side's wings: a square, hinged at its inner edge, lying flat, the forewing toward the head (+z). */
function wingGeo(left) {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0).rotateX(Math.PI / 2).toNonIndexed(); // (the painting's top, the forewing, toward the head)
  if (left) for (const { array: a, itemSize: s } of Object.values(geo.attributes)) for (let i = 0; i < a.length; i += s * 3) for (let k = 0; k < s; k++) { const q = a[i + s + k]; a[i + s + k] = a[i + 2 * s + k]; a[i + 2 * s + k] = q; } // (the same way out as the right one)
  const p = geo.attributes.position; if (left) for (let i = 0; i < p.count; i++) p.setX(i, -p.getX(i));
  return part(geo, left ? -1 : 1);
}
function bodyGeo() {
  const parts = [
    new THREE.CylinderGeometry(0.008, 0.0045, 0.055, 6).rotateX(Math.PI / 2).translate(0, 0, -0.033), // the abdomen (as long as the hind wings)
    new THREE.SphereGeometry(0.014, 8, 6).scale(1, 0.9, 1.3).translate(0, 0, 0.004), // the furred thorax
    new THREE.SphereGeometry(0.009, 8, 6).translate(0, 0.002, 0.026), // the head
  ];
  for (const s of [-1, 1]) {
    parts.push(new THREE.CylinderGeometry(0.0012, 0.0012, 0.05, 3).translate(0, 0.025, 0).rotateX(1.0).rotateZ(-s * 0.35).translate(s * 0.004, 0.006, 0.03));
    parts.push(new THREE.SphereGeometry(0.0032, 5, 4).translate(0, 0.05, 0).rotateX(1.0).rotateZ(-s * 0.35).translate(s * 0.004, 0.006, 0.03));
  }
  const geo = BufferGeometryUtils.mergeBufferGeometries(parts.map((g) => g.toNonIndexed())).scale(1 / SPAN, 1 / SPAN, 1 / SPAN), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.875, 0.25);
  return part(geo, 0);
}

const flutters = [], D = new THREE.Object3D();
let count = MAX, all = null, fly = null, weights = [1, 1, 1, 1, 1, 1, 1], share = 1;
/**
 * The country you are in (its moods, main.js): which kinds come in, and how many (docs/beauty-and-discovery.md step E).
 * Monarchs, whites, blues and peacocks in the meadow; monarchs, brimstones and whites on the plains; peacocks,
 * brimstones and orange tips in lush country; tortoiseshells and blues on the heath; whites and blues by the sea; blues
 * and peacocks in the enchanted wood; a few tortoiseshells in the north. None in the desert, the ember country or the snow.
 */
export function setButterflyCountry(m) {
  const g = (k) => m[k] || 0, w = [0, 0, 0, 0, 0, 0, 0], add = (v, ...ks) => { for (const [k, x] of ks) w[k] += v * x; };
  add(g('meadow'), [0, 0.3], [1, 0.3], [2, 0.2], [4, 0.2]); add(g('plains'), [0, 0.4], [3, 0.3], [1, 0.3]); add(g('lush'), [4, 0.3], [3, 0.3], [6, 0.2], [2, 0.2]);
  add(g('heath'), [5, 0.5], [2, 0.5]); add(g('cliffs') + g('coast'), [1, 0.5], [2, 0.5]); add(g('enchanted'), [2, 0.6], [4, 0.4]); add(g('tundra'), [5, 0.6], [1, 0.4]);
  const listed = Object.keys(m).reduce((a, k) => a + (m[k] || 0), 0), grove = Math.max(0, 1 - listed); // (the blossom grove's share: whites and orange tips)
  add(grove, [6, 0.5], [1, 0.5]);
  weights = w.some((x) => x > 0) ? w : [1, 1, 1, 1, 1, 1, 1];
  share = Math.max(0, Math.min(1, g('meadow') + g('plains') + g('lush') + g('heath') * 0.6 + (g('cliffs') + g('coast')) * 0.45 + g('enchanted') * 0.7 + g('tundra') * 0.3 + g('swamp') * 0.25 + grove));
}
const pickKind = (r) => { let s = 0; for (const x of weights) s += x; let t = r * s; for (let k = 0; k < weights.length; k++) { t -= weights[k]; if (t <= 0) return k; } return 0; };

/** Make the butterflies (once). */
export function buildButterflies() {
  const r = mulberry32(5150), picture = wingsPicture();
  const mat = new THREE.MeshLambertMaterial({ map: picture, emissiveMap: picture, emissive: '#3a3a3a', alphaTest: 0.5, side: THREE.DoubleSide }); // (a little light of their own: thin wings glow through, and a tilted white stays white)
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aWing;\nattribute vec3 iFly; // (how far its wings are closed, and which field of the picture they are painted on)\n' + sh.vertexShader
      .replace('#include <uv_vertex>', 'vUv = aWing == 0.0 ? uv : (iFly.yz + 0.1 + 0.8 * uv) / vec2(4.0, 2.0);')
      .replace('#include <beginnormal_vertex>', 'float fa = aWing * iFly.x, fc = cos(fa), fs = sin(fa); // (each wing turns about the body)\n\tvec3 objectNormal = vec3(normal.x * fc - normal.y * fs, normal.x * fs + normal.y * fc, normal.z);')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x * fc - position.y * fs, position.x * fs + position.y * fc, position.z);');
  };
  mat.customProgramCacheKey = () => 'butterflies';
  const geo = BufferGeometryUtils.mergeBufferGeometries([bodyGeo(), wingGeo(true), wingGeo(false)]);
  fly = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iFly', fly);
  all = new THREE.InstancedMesh(geo, mat, MAX); all.instanceMatrix.setUsage(THREE.DynamicDrawUsage); all.frustumCulled = false; all.visible = false; scene.add(all);
  // (monarchs and whites most often, as in the owner's picture and any meadow)
  const pick = [0, 0, 1, 1, 0, 2, 3, 4, 5, 6, 0, 1, 2, 0, 5, 1, 0, 4, 3, 0, 1, 6, 2, 0];
  for (let i = 0; i < MAX; i++) flutters.push({ k: pick[i % pick.length], out: false, big: 0.9 + r() * 0.2, x: 0, y: 0, z: 0, h: r() * TAU, sp: 1.1 + r() * 0.7, alt: 0.6 + r() * 0.9, f: 11 + r() * 5, ph: r() * TAU, state: 'fly', t: 2 + r() * 10, placed: false, rnd: mulberry32(9000 + i) });
}
/** How many are out, by the settings. */
export function setButterflyCount(n) { count = Math.max(0, Math.min(MAX, n)); }

/** Once a frame: `on` says if it is butterfly weather (day, fair, the season's insects about). */
export function updateButterflies(dt, t, center, on) {
  let n = 0;
  flutters.forEach((b, i) => {
    const show = on && !aloft() && i < Math.round(count * share);
    b.out = show;
    if (!show) { b.placed = false; return; }
    const R = b.rnd;
    // (a new one comes in from round about you when one is far behind)
    if (!b.placed || Math.hypot(b.x - center.x, b.z - center.z) > 34) {
      b.k = pickKind(R()); // (a kind of this country)
      const a = R() * TAU, d = 6 + R() * 18; b.x = center.x + Math.cos(a) * d; b.z = center.z + Math.sin(a) * d; b.y = heightAt(b.x, b.z) + b.alt; b.state = 'fly'; b.t = 3 + R() * 10; b.placed = true;
    }
    const ground = Math.max(heightAt(b.x, b.z), 0);
    b.t -= dt;
    let open;
    if (b.state === 'fly') {
      // wandering: the heading drifts, back toward you when far off; up and down in little hops
      b.h += (Math.sin(t * 0.9 + b.ph) * 1.6 + (R() - 0.5) * 3) * dt;
      const away = Math.hypot(b.x - center.x, b.z - center.z);
      if (away > 22) { const back = Math.atan2(center.x - b.x, center.z - b.z); const dh = ((back - b.h + Math.PI) % TAU + TAU) % TAU - Math.PI; b.h += dh * Math.min(1, dt * 0.8); }
      b.x += Math.sin(b.h) * b.sp * dt; b.z += Math.cos(b.h) * b.sp * dt;
      const want = ground + b.alt + Math.sin(t * 2.1 + b.ph) * 0.25;
      b.y += (want - b.y) * Math.min(1, dt * 2) + Math.sin(t * b.f * 0.5 + b.ph) * 0.012;
      const glide = Math.sin(t * 0.7 + b.ph * 3) > 0.8; // (now and then a glide, wings held up)
      open = glide ? 0.35 : Math.sin(t * b.f + b.ph) * 1.05 + 0.25;
      D.rotation.set(-0.25, b.h, Math.sin(t * 1.3 + b.ph) * 0.15);
      if (b.t <= 0) { b.state = 'land'; b.t = 3 + R() * 6; }
    } else {
      // settled on the grass: wings slowly opening and closing
      const top = ground + 0.3 + (b.ph % 0.2);
      b.y += (top - b.y) * Math.min(1, dt * 3);
      open = 0.15 + (0.5 + 0.5 * Math.sin(t * 2.2 + b.ph)) * 1.2;
      D.rotation.set(0, b.h, 0);
      if (b.t <= 0) { b.state = 'fly'; b.t = 5 + R() * 12; b.alt = 0.5 + R() * 1.0; }
    }
    // (open: 0 flat out, up to near-closed over the back)
    D.position.set(b.x, b.y, b.z); D.scale.setScalar(SPAN * KINDS[b.k].size * b.big); D.updateMatrix(); D.matrix.toArray(all.instanceMatrix.array, n * 16);
    fly.setXYZ(n++, open, b.k % 4, b.k < 4 ? 1 : 0);
  });
  all.count = n; all.visible = n > 0; if (n) all.instanceMatrix.needsUpdate = fly.needsUpdate = true;
}
/** For tests: how many are out, and of what kinds. */
export const butterflyView = () => { const out = flutters.filter((b) => b.out); return { out: out.length, kinds: [...new Set(out.map((b) => KINDS[b.k].name))], at: out.map((b) => [b.x, b.y, b.z]) }; };
