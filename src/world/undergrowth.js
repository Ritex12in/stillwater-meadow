// The middle layer of plants, made in code (docs/beauty-and-discovery.md step A; after the owner's pictures of 2026-12-06,
// where bushes, heather, berries and reeds fill every edge between the grass and the trees): heather on the heath, berry
// bushes in cold country (white-topped where snow lies), dry shrubs in the desert and the tundra, straw standing out of
// the snow, reeds in the swamp and along the streams. world/wilds.js growSmall decides where each grows; this file makes
// their shapes, a full one and a cheaper Low one each, and draws them from slots, as world/kitplants.js draws the kit's.
import * as THREE from 'three';
import { mulberry32 } from '../core/math.js';
import { weatherize, addWind, bothSides, slotSet, softEdges, underSnow } from '../core/materials.js';
import { kit } from '../core/assets.js';
import { heathSprays } from './heathsprays.js';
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
    /** A leaf: a small boat of two triangles out of `p` along `d`, lit as the roundness it sits on (its normal `n`). */
    leaf(p, d, n, long, wide, c0, c1) {
      const s = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], k = wide / 2 / (Math.hypot(...s) || 1), at = (along, side, up) => p.map((q, i) => q + d[i] * along + s[i] * k * side + n[i] * up);
      const root = v(...p, c0, n), a = v(...at(long * 0.48, 1, long * 0.1), mix(c0, c1, 0.7), n), b = v(...at(long * 0.48, -1, long * 0.1), mix(c0, c1, 0.7), n), tip = v(...at(long, 0, 0), c1, n);
      idx.push(root, a, tip, root, tip, b);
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
/**
 * A berry bush: leaves about a few dark lobes, and red berries by twos and threes among them; `snowy`, white on its top; `bare`, picked of them. Full 5 lobes, 210 leaves
 * and 15 berries, Low 3, 34 and 6. (It was lobes alone, smooth and dark, and its berries hung in the air beside them: the first thing the game sends you to.)
 */
function berryBush(low, snowy, bare = false) {
  const B = builder(), R = mulberry32(snowy ? 0xBE77 : 0xBE11), n = low ? 3 : 5, tall = 0.85, lobes = [], white = C('#eef2f8');
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R(), d = i === 0 ? 0 : 0.27 + R() * 0.13, o = { x: Math.cos(a) * d, y: (i === 0 ? 0.42 : 0.28) + R() * 0.08, z: Math.sin(a) * d, r: (low ? 0.36 : 0.3) + R() * 0.08 };
    lobes.push(o); B.lobe(o.x, o.y, o.z, o.r * (low ? 0.84 : 0.74), tall, C('#142210'), snowy ? C('#a4b0ae') : C('#26401b'), R);
  }
  /** A spot on the outside of it: on a lobe, in no other. */
  const outside = (least, most) => {
    for (let k = 0; k < 40; k++) {
      const o = lobes[Math.floor(R() * n)], y = least + R() * (most - least), a = R() * TAU, q = Math.sqrt(1 - y * y), u = [Math.cos(a) * q, y, Math.sin(a) * q], p = [o.x + u[0] * o.r, o.y + u[1] * o.r * tall, o.z + u[2] * o.r];
      if (p[1] > 0.05 && !lobes.some((w) => w !== o && (p[0] - w.x) ** 2 + ((p[1] - w.y) / tall) ** 2 + (p[2] - w.z) ** 2 < (w.r * 0.93) ** 2)) return { p, u };
    }
    return null;
  };
  for (let i = 0, m = low ? 34 : 210; i < m; i++) {
    const at = outside(-0.45, 1); if (!at) continue;
    const { p, u } = at, a = R() * TAU, e = [Math.cos(a), R() - 0.35, Math.sin(a)], on = e[0] * u[0] + e[1] * u[1] + e[2] * u[2], d = e.map((q, j) => (q - u[j] * on) * 0.9 + u[j] * 0.3), k = 1 / Math.hypot(...d), f = 0.82 + R() * 0.36, h = Math.min(1, p[1] / 0.75), lie = snowy ? Math.min(1, Math.max(0, u[1] * 1.8 - 0.35)) : 0;
    const long = (low ? 0.27 : 0.16) + R() * 0.07; B.leaf(p.map((q, j) => q - u[j] * 0.05), d.map((q) => q * k), u, long, long * 0.66, B.mix(C('#27421d').map((q) => q * f), white, lie * 0.8), B.mix(B.mix(C('#3f6a2c'), C('#6f9f48'), h).map((q) => q * f), white, lie));
  }
  for (let i = 0, m = bare ? 0 : low ? 3 : 6; i < m; i++) {
    const at = outside(-0.1, 0.8); if (!at) continue;
    for (let j = 0, some = low ? 2 : 2 + (i % 2); j < some; j++) { const a = (j / some) * TAU + i, r = 0.036 + R() * 0.01; B.bead(at.p[0] + at.u[0] * 0.05 + Math.cos(a) * 0.036, at.p[1] + at.u[1] * 0.05 - 0.015 * j, at.p[2] + at.u[2] * 0.05 + Math.sin(a) * 0.036, r, C(R() < 0.75 ? '#d4222c' : '#ee4b3c')); }
  }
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
  heather: { make: heather, cap: 1000, wind: 0.16, cast: false, painted: true, snow: 'sinks' },
  berry: { make: (low) => berryBush(low, false), cap: 260, wind: 0.04, cast: true },
  berrySnow: { make: (low) => berryBush(low, true), cap: 260, wind: 0.03, cast: true },
  berryBare: { make: (low) => berryBush(low, false, true), cap: 60, wind: 0.04, cast: true },
  berrySnowBare: { make: (low) => berryBush(low, true, true), cap: 60, wind: 0.03, cast: true },
  shrub: { make: dryShrub, cap: 700, wind: 0.1, cast: false, painted: true },
  snowgrass: { make: snowGrass, cap: 900, wind: 0.25, cast: false },
  reeds: { make: reeds, cap: 600, wind: 0.12, cast: false, snow: 'straw' },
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
  const sprays = (kit && kit.tex.heath_sprays) || heathSprays(), leafy = (K) => softEdges(weatherize(keepsLeaves(bothSides(addWind(new THREE.MeshLambertMaterial({ vertexColors: true, map: sprays, alphaTest: 0.42 }), K.wind, FADE))), 'lam'));
  for (const [k, K] of Object.entries(KINDS)) {
    K.full = K.make(false); K.low = K.make(true);
    const mat = K.painted ? leafy(K) : weatherize(bothSides(addWind(new THREE.MeshLambertMaterial({ vertexColors: true }), K.wind, FADE)), 'lam');
    if (K.snow) underSnow(mat, K.snow);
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
