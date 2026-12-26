// The middle layer of plants, made in code (docs/beauty-and-discovery.md step A; after the owner's pictures of 2026-12-06,
// where bushes, heather, berries and reeds fill every edge between the grass and the trees): heather on the heath, berry
// bushes in cold country (white-topped where snow lies), dry shrubs in the desert and the tundra, straw standing out of
// the snow, reeds in the swamp and along the streams. world/wilds.js growSmall decides where each grows; this file makes
// their shapes, a full one and a cheaper Low one each, and draws them from slots, as world/kitplants.js draws the kit's.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';
import { weatherize, addWind, bothSides, slotSet } from '../core/materials.js';
import { world } from '../core/state.js';

const TAU = Math.PI * 2;
const FADE = [44, 58]; // (they thin out with distance as the kit's undergrowth does)

/** A builder of one plant's triangles, with a colour at every corner. */
function builder() {
  const pos = [], col = [], idx = [];
  const v = (x, y, z, c) => { pos.push(x, y, z); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
  const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
  return {
    v, mix,
    /** A lumpy lobe: an icosahedron, its corners pushed in and out, coloured from `lo` at its foot to `hi` at its top. */
    lobe(cx, cy, cz, r, sy, lo, hi, R, detail = 0) {
      const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, base = pos.length / 3, seen = new Map();
      const ix = g.index ? g.index.array : null, n = p.count;
      for (let i = 0; i < n; i++) {
        const key = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3);
        let j = seen.get(key);
        if (j === undefined) {
          const k = 0.8 + R() * 0.4, y = p.getY(i) * sy * k;
          j = v(cx + p.getX(i) * k, Math.max(0, cy + y), cz + p.getZ(i) * k, mix(lo, hi, Math.min(1, Math.max(0, (cy + y) / (cy + r * sy)))));
          seen.set(key, j);
        }
        if (!ix) idx.push(j);
        else seen.set('i' + i, j);
      }
      if (ix) for (let t = 0; t < ix.length; t++) idx.push(seen.get('i' + ix[t]));
      g.dispose();
      return base;
    },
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
    /** A small bead (a berry, a seed head): an octahedron. */
    bead(x, y, z, r, c) {
      const t = v(x, y + r, z, c), b = v(x, y - r, z, c.map((q) => q * 0.7)), s = [v(x + r, y, z, c), v(x, y, z + r, c), v(x - r, y, z, c), v(x, y, z - r, c)];
      for (let i = 0; i < 4; i++) { idx.push(t, s[i], s[(i + 1) % 4]); idx.push(b, s[(i + 1) % 4], s[i]); }
    },
    /** A short upright cylinder of `n` sides (a cattail's head). */
    tube(x, y, z, r, h, n, c) {
      const ring = (yy) => Array.from({ length: n }, (_, i) => v(x + Math.cos((i / n) * TAU) * r, yy, z + Math.sin((i / n) * TAU) * r, c));
      const a = ring(y), b = ring(y + h), top = v(x, y + h + r, z, c);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(a[i], b[i], a[j], a[j], b[i], b[j], b[i], top, b[j]); }
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      return g;
    },
  };
}

const C = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/** Heather: a low mound of lobes, dark green-brown below and purple-pink at the top. Full 8 lobes, Low 3. */
function heather(low) {
  const B = builder(), R = mulberry32(0x4EA7), n = low ? 3 : 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R(), d = i === 0 ? 0 : 0.22 + R() * 0.18, r = 0.2 + R() * 0.12;
    B.lobe(Math.cos(a) * d, r * 0.5, Math.sin(a) * d, r, 0.75, C('#3d4a2a'), R() < 0.5 ? C('#b06aa8') : C('#c784b8'), R);
  }
  return B.build();
}
/** A berry bush: a rounded dark shrub with red berries; `snowy`, white on its top; `bare`, picked of them. Full 6 lobes and 16 berries, Low 3 and 6. */
function berryBush(low, snowy, bare = false) {
  const B = builder(), R = mulberry32(snowy ? 0xBE77 : 0xBE11), n = low ? 3 : 6, top = snowy ? C('#eef2f8') : C('#4f7a3a');
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R(), d = i === 0 ? 0 : 0.25 + R() * 0.15, r = 0.28 + R() * 0.14;
    B.lobe(Math.cos(a) * d, 0.3 + R() * 0.2, Math.sin(a) * d, r, 0.85, C('#22381c'), top, R, low ? 0 : 1); // (the full form's lobes rounder)
  }
  for (let i = 0, m = bare ? 0 : low ? 6 : 16; i < m; i++) {
    const a = R() * TAU, h = 0.25 + R() * 0.45, d = 0.35 + R() * 0.2;
    B.bead(Math.cos(a) * d, h, Math.sin(a) * d, 0.035 + R() * 0.015, C(R() < 0.8 ? '#c8202a' : '#e04040'));
  }
  return B.build();
}
/** A dry shrub: a ball of thin bent grey-green twigs. Full 14 twigs, Low 6. */
function dryShrub(low) {
  const B = builder(), R = mulberry32(0xD5B1), n = low ? 6 : 14;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, h = 0.35 + R() * 0.35;
    B.blade(Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0, h, 0.035, a, 0.25 + R() * 0.2, C('#6b5a40'), R() < 0.5 ? C('#9aa07a') : C('#b0a27a'), low ? 1 : 3);
  }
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
/** Reeds: tall green strips, some with a cattail's brown head. Full 12 reeds and 3 heads, Low 6 and 1. */
function reeds(low) {
  const B = builder(), R = mulberry32(0x2EED), n = low ? 6 : 12, heads = low ? 1 : 3;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = R() * 0.22, h = 0.8 + R() * 0.6;
    B.blade(Math.cos(a) * d, Math.sin(a) * d, 0, h, 0.022, a, 0.1 + R() * 0.15, C('#3e5a2a'), C('#8aa45a'), low ? 1 : 3);
    if (i < heads) { B.blade(Math.cos(a) * d, Math.sin(a) * d, 0, h + 0.15, 0.008, a, 0.0, C('#4a6a30'), C('#6a8a40'), 1); B.tube(Math.cos(a) * d, h - 0.1, Math.sin(a) * d, 0.035, 0.2, low ? 4 : 6, C('#5a3a22')); }
  }
  return B.build();
}

/** The kinds: their shapes (full, Low), how many can be drawn at once, how much they sway, and whether they cast shadows. */
const KINDS = {
  heather: { make: heather, cap: 1000, wind: 0.05, cast: false },
  berry: { make: (low) => berryBush(low, false), cap: 260, wind: 0.04, cast: true },
  berrySnow: { make: (low) => berryBush(low, true), cap: 260, wind: 0.03, cast: true },
  berryBare: { make: (low) => berryBush(low, false, true), cap: 60, wind: 0.04, cast: true },
  berrySnowBare: { make: (low) => berryBush(low, true, true), cap: 60, wind: 0.03, cast: true },
  shrub: { make: dryShrub, cap: 700, wind: 0.08, cast: false },
  snowgrass: { make: snowGrass, cap: 900, wind: 0.25, cast: false },
  reeds: { make: reeds, cap: 600, wind: 0.12, cast: false },
};
export const UNDERGROWTH_KINDS = Object.keys(KINDS);

let sets = null, low = false, last = null;
/** Make the slots (once). */
export function buildMiddleLayer() {
  sets = {};
  for (const [k, K] of Object.entries(KINDS)) {
    K.full = K.make(false); K.low = K.make(true);
    const mat = weatherize(bothSides(addWind(new THREE.MeshLambertMaterial({ vertexColors: true }), K.wind, FADE)), 'lam');
    sets[k] = slotSet([K.full], mat, K.cap, { cast: K.cast, colored: true });
  }
  world.setMiddleLayer = setMiddleLayer;
}
/**
 * Draw these items: { heather: [...], berry: [...], ... }, each { x, y, z, s, ry, color?, keep }. On Low only half are
 * drawn (those whose `keep` is under 0.5). Returns how many found no slot (should be 0).
 */
export function setMiddleLayer(lists) {
  if (!sets) return 0;
  last = lists;
  let dropped = 0;
  for (const k in sets) { sets[k].setItems(lists[k] || [], (it) => (low && it.keep > 0.5 ? -1 : 0)); dropped += sets[k].dropped; }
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
