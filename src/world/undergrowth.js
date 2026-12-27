// The middle layer of plants, made in code (docs/beauty-and-discovery.md step A; after the owner's pictures of 2026-12-06,
// where bushes, heather, berries and reeds fill every edge between the grass and the trees): heather on the heath, berry
// bushes in cold country (white-topped where snow lies), dry shrubs in the desert and the tundra, straw standing out of
// the snow, reeds in the swamp and along the streams. world/wilds.js growSmall decides where each grows; this file makes
// their shapes, a full one and a cheaper Low one each, and draws them from slots, as world/kitplants.js draws the kit's.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';
import { weatherize, addWind, bothSides, slotSet, softEdges, underSnow, cutoutDepth } from '../core/materials.js';
import { kit } from '../core/assets.js';
import { heathSprays } from './heathsprays.js';
import { berryBush, berrySprays, bushLook } from './berrybush.js';
import { reedClump } from './reeds.js';
import { world } from '../core/state.js';

const TAU = Math.PI * 2;
const FADE = [44, 58]; // (they thin out with distance as the kit's undergrowth does)

/** A builder of one plant's triangles, with a colour at every corner. */
function builder() {
  const pos = [], col = [], uv = [], idx = [], own = new Map(); // (own: corners that say themselves which way they are lit)
  const v = (x, y, z, c, n) => { pos.push(x, y, z); col.push(c[0], c[1], c[2]); if (n) own.set(pos.length / 3 - 1, n); return pos.length / 3 - 1; };
  const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
  return {
    v, mix,
    /** A blade or stem: a strip from (x0, z0) up `h`, `w` wide at its foot, leaning `lean` toward `a`. */
    blade(x0, z0, y0, h, w, a, lean, c0, c1, segs = 2) {
      const ca = Math.cos(a), sa = Math.sin(a);
      let prev = null;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs, ww = w * (1 - t * 0.85), off = lean * t * t, cx = x0 + ca * off, cz = z0 + sa * off, y = y0 + h * t, c = mix(c0, c1, t);
        const row = s < segs ? [v(cx - sa * ww, y, cz + ca * ww, c), v(cx + sa * ww, y, cz - ca * ww, c)] : [v(cx, y, cz, c)];
        if (prev) { if (row.length === 2) idx.push(prev[0], prev[1], row[0], prev[1], row[1], row[0]); else idx.push(prev[0], prev[1], row[0]); }
        prev = row;
      }
    },
    /**
     * A card with one of the four painted sprays on it (`q`, world/heathsprays.js; `flip`: turned round), `wide` and `high`: its foot `d` from the middle of the plant toward `a`, across that way, leaning
     * out by `lean` at its top. Darker at its foot, and lit as the round cushion it is part of. (A plant is all cards, or none.)
     */
    card(d, a, wide, high, lean, q, flip, shade, segs) {
      const ca = Math.cos(a), sa = Math.sin(a); let prev = null;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs, out = d + lean * t * t, k = shade * (0.62 + 0.46 * t), row = [-0.5, 0.5].map((e) => {
          const x = ca * out - sa * e * wide, z = sa * out + ca * e * wide, up = 0.5 + 0.9 * t, l = Math.hypot(x * 1.6, up, z * 1.6);
          uv.push((q % 2) * 0.5 + 0.25 + (flip ? -e : e) * 0.49, (q >> 1) * 0.5 + 0.005 + (1 - t) * 0.49); return v(x, high * t, z, [k, k, k], [x * 1.6 / l, up / l, z * 1.6 / l]);
        });
        if (prev) idx.push(prev[0], prev[1], row[0], prev[1], row[1], row[0]);
        prev = row;
      }
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      if (uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals(); own.forEach((n, i) => g.attributes.normal.setXYZ(i, n[0], n[1], n[2]));
      g.computeBoundingSphere();
      return g;
    },
  };
}

const C = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/** Painted sprays standing in rings about the middle of a plant: `n` to a ring, `d` from the middle; `q` the spray they carry, some of them (`other`, 0..1) the one after it. */
const ringOf = (B, R, q, segs) => (n, d, wide, high, lean, other) => { for (let i = 0; i < n; i++) B.card(d, ((i + 0.3 * R()) / n + d * 1.7) * TAU, wide * (0.9 + 0.2 * R()), high * (0.84 + 0.32 * R()), lean, R() < other ? q + 1 : q, R() < 0.5, 0.92 + 0.16 * R(), segs); };
/** Heather: a cushion of sprays in bloom, those at its edge shorter and leaning out, some still green. Full 16 cards, Low 5. (Until 2026-12-27 eight smooth lobes: they looked like painted stones.) */
function heather(low) {
  const B = builder(), ring = ringOf(B, mulberry32(0x4EA7), 0, low ? 1 : 2);
  if (low) { ring(2, 0.03, 0.62, 0.44, 0.02, 0); ring(3, 0.2, 0.6, 0.34, 0.16, 0.3); }
  else { ring(3, 0.03, 0.5, 0.46, 0.02, 0); ring(6, 0.17, 0.46, 0.4, 0.13, 0.3); ring(7, 0.3, 0.4, 0.28, 0.17, 0.4); }
  return B.build();
}
/** A dry shrub: forked grey twigs with small silver-green leaves, some of its sprays all but bare. Full 8 cards, Low 3. (It was a tuft of dark blades.) */
function dryShrub(low) {
  const B = builder(), ring = ringOf(B, mulberry32(0xD5B1), 2, low ? 1 : 2);
  if (low) ring(3, 0.04, 0.85, 0.62, 0.06, 0.3);
  else { ring(3, 0.04, 0.78, 0.68, 0.05, 0.3); ring(5, 0.12, 0.62, 0.46, 0.26, 0.4); }
  return B.build();
}
/** Straw standing out of the snow: pale dry blades. Full 9, Low 4. */
function snowGrass(low) {
  const B = builder(), R = mulberry32(0x5A0E), n = low ? 4 : 9;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = R() * 0.12;
    B.blade(Math.cos(a) * d, Math.sin(a) * d, 0, 0.3 + R() * 0.3, 0.012, a, 0.08 + R() * 0.1, C('#8a7a52'), C('#d8c48c'), low ? 1 : 2);
  }
  return B.build();
}
/** The kinds: their shapes (full, Low), how many can be drawn at once, how much they sway, and whether they cast shadows. */
const KINDS = {
  heather: { make: heather, cap: 1000, wind: 0.16, cast: false, painted: true, snow: 'sinks' },
  berry: { make: (low) => berryBush(low), cap: 200, wind: 0.05, cast: true, berries: true }, // (in the snow the same plant: the snow lies on it by itself)
  berrySnow: { make: (low) => berryBush(low), cap: 200, wind: 0.05, cast: true, berries: true },
  berryBare: { make: (low) => berryBush(low, true), cap: 60, wind: 0.05, cast: true, berries: true },
  berrySnowBare: { make: (low) => berryBush(low, true), cap: 60, wind: 0.05, cast: true, berries: true },
  shrub: { make: dryShrub, cap: 700, wind: 0.1, cast: false, painted: true },
  snowgrass: { make: snowGrass, cap: 900, wind: 0.25, cast: false },
  reeds: { make: reedClump, cap: 600, wind: 0.12, cast: false, snow: 'straw' },
};
export const UNDERGROWTH_KINDS = Object.keys(KINDS);

/** Painted leaves far off: in the small copies of the picture a thin sprig is only half there, and the cut-off took it away. */
function keepsLeaves(mat) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', '{ vec2 ux = dFdx(vUv) * 512.0, uy = dFdy(vUv) * 512.0; diffuseColor.a *= 1.0 + 0.16 * max(0.0, 0.5 * log2(max(max(dot(ux, ux), dot(uy, uy)), 1.0))); }\n#include <alphatest_fragment>'); };
  mat.customProgramCacheKey = () => key + '|keeps'; return mat;
}
let sets = null, low = false, last = null;
/** Make the slots (once). */
export function buildMiddleLayer() {
  sets = {};
  const sprays = (kit && kit.tex.heath_sprays) || heathSprays(), berries = (kit && kit.tex.berry_sprays) || berrySprays(), painted = (K, map) => weatherize(keepsLeaves(bothSides(addWind(new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.42 }), K.wind, FADE))), 'lam');
  const leafy = (K) => softEdges(K.berries ? bushLook(painted(K, berries)) : painted(K, sprays)), bushMat = leafy(KINDS.berry), bushDepth = cutoutDepth(berries, 0.42);
  for (const [k, K] of Object.entries(KINDS)) {
    K.full = K.make(false); K.low = K.make(true);
    const thin = () => bothSides(addWind(new THREE.MeshLambertMaterial({ vertexColors: true }), K.wind, FADE)), mat = K.berries ? bushMat : K.painted ? leafy(K) : K.snow === 'straw' ? thin() : weatherize(thin(), 'lam'); // (what stands out of the snow as straw is not white with it)
    if (K.snow) underSnow(mat, K.snow);
    sets[k] = slotSet([K.full], mat, K.cap, { cast: K.cast, colored: true, depthMat: K.berries ? bushDepth : undefined });
  }
  world.setMiddleLayer = setMiddleLayer;
}
/**
 * Draw these items: { heather: [...], berry: [...], ... }, each { x, y, z, s, ry, color?, keep }. On Low only half are
 * drawn (those whose `keep` is under 0.5), but every berry bush: it can be picked. Returns how many found no slot (should be 0).
 */
export function setMiddleLayer(lists) {
  if (!sets) return 0;
  last = lists;
  let dropped = 0;
  for (const k in sets) { sets[k].setItems(lists[k] || [], (it) => (low && it.keep > 0.5 && !KINDS[k].berries ? -1 : 0)); dropped += sets[k].dropped; }
  return dropped;
}
/** The graphics level changed: Low draws the cheaper shapes, and half as many. */
export function setMiddleLayerLow(isLow) {
  if (!sets || isLow === low) return;
  low = isLow;
  for (const [k, K] of Object.entries(KINDS)) sets[k].meshes[0].geometry = low ? K.low : K.full;
  if (last) setMiddleLayer(last);
}
/** For tests: how many of each kind are drawn, the triangles of each shape, and whether the Low shapes are in use. */
export const middleLayerView = () => sets && ({
  low,
  drawn: Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, s.meshes[0].count])),
  tris: Object.fromEntries(Object.entries(KINDS).map(([k, K]) => [k, { full: K.full.index.count / 3, low: K.low.index.count / 3 }])),
});
