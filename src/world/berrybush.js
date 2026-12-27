// A berry bush: the first thing the game sends you to, and what you live on in cold country. Shoots that arch over on all sides under painted leaves, breast high, and berries in thick
// red clusters that hang out of it, large enough to be made out from across a meadow. (Until 2026-12-27 it was a dark clump as high as your ankle with berries like pinheads, lost among
// the daisies: a first-time player stood before four green shrubs, and gave up.) world/undergrowth.js draws it, world/wilds.js says where they grow.
import * as THREE from 'three';
import { TAU, lerp, clamp, mulberry32 } from '../core/math.js';
import { leafAtlas, LEAF } from './proctrees.js';

/** The picture: 2 by 2 cells, three of them a shoot in leaf; in the fourth one berry, and a white spot: a stalk and the dark within are drawn with that. */
const SIZE = 1024, BERRY = { at: 640, r: 64 }, WHITE = { at: 960, r: 24 }, SPOT = [WHITE.at / SIZE, WHITE.at / SIZE];
const DEEP = [38, 74, 30], FRESH = [96, 148, 62], YOUNG = [142, 178, 84], STEM = [92, 66, 44];
const css = (c, k = 1) => `rgb(${c.map((q) => clamp(Math.round(q * k), 0, 255)).join(',')})`, mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);

/** A shoot in the cell at (ox, oy), `S` wide, its foot in the middle of the lower edge: side twigs to the left and right, and a pointed leaf at every knot. */
function paintShoot(x, ox, oy, S, r) {
  const bow = (r() - 0.5) * 0.2, at = (t) => [ox + S * (0.5 + bow * Math.sin(t * 2.6)), oy + S * (0.995 - 0.83 * t)], leaves = [];
  const line = (a, b, w, k) => { x.strokeStyle = css(STEM, k); x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
  for (let i = 0; i < 14; i++) line(at(i / 14), at((i + 1) / 14), S * lerp(0.022, 0.009, i / 14), 0.8 + 0.3 * (i / 14));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = 0.16 + 0.76 * (i / (n - 1)), p = at(t), s = i % 2 ? 1 : -1, L = S * (0.36 - 0.24 * t) * (0.85 + 0.3 * r()); let a = s * (1.12 - 0.4 * t) + bow, q = p;
    for (let k = 1; k <= 3; k++) {
      a -= s * 0.12; const e = [q[0] + Math.sin(a) * L / 3, q[1] - Math.cos(a) * L / 3]; line(q, e, S * 0.007, 1); q = e;
      for (const w of [1, -1]) if (r() < 0.86) leaves.push([e[0], e[1], a + w * (0.75 + 0.35 * r()), S * (0.142 - 0.034 * t) * (0.8 + 0.4 * r()), r()]);
      if (k === 3) leaves.push([e[0], e[1], a, S * (0.15 - 0.03 * t), 0.75 + 0.25 * r()]);
    }
    leaves.push([p[0], p[1], -s * (0.9 + 0.3 * r()), S * (0.14 - 0.03 * t) * (0.8 + 0.3 * r()), r()]);
  }
  for (const w of [-0.55, 0.55, 0]) leaves.push([...at(1), w + bow, S * 0.13, 0.85 + 0.15 * r()]);
  // (the darkest behind, the lightest on top: a spray with depth in it)
  leaves.sort((p, q) => p[4] - q[4]);
  for (const [px, py, a, len, front] of leaves) {
    const w = 0.42, high = clamp((oy + S - py) / S, 0, 1), c = mix(mix(DEEP, FRESH, 0.25 + 0.75 * front), YOUNG, 0.6 * Math.max(0, high - 0.55) * front * 2), k = 0.72 + 0.34 * front;
    x.save(); x.translate(clamp(px, ox + 6, ox + S - 6), clamp(py, oy + 6, oy + S - 4)); x.rotate(a); x.scale(0.78 + 0.22 * r(), 1);
    // (one half of a leaf turns more to the light than the other)
    x.save(); x.beginPath(); x.rect(-len, -len * 1.1, len, len * 1.2); x.clip(); x.fillStyle = css(c, k * 0.84); LEAF.oval(x, len, w); x.restore();
    x.save(); x.beginPath(); x.rect(0, -len * 1.1, len, len * 1.2); x.clip(); const g = x.createLinearGradient(0, 0, 0, -len); g.addColorStop(0, css(c, k * 0.88)); g.addColorStop(0.55, css(c, k * 1.14)); g.addColorStop(1, css(c, k)); x.fillStyle = g; LEAF.oval(x, len, w); x.restore();
    x.strokeStyle = css(c, k * 0.56); x.lineWidth = Math.max(1, S * 0.0028); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(len * w, -len * 0.2, len * w * 0.8, -len * 0.75, 0, -len); x.bezierCurveTo(-len * w * 0.8, -len * 0.75, -len * w, -len * 0.2, 0, 0); x.stroke();
    x.strokeStyle = css(mix(c, [226, 236, 168], 0.45), k); x.lineWidth = Math.max(1, len * 0.03); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * 0.88); for (const v of [0.26, 0.44, 0.62]) for (const s of [-1, 1]) { x.moveTo(0, -len * v); x.lineTo(s * len * w * (0.62 - 0.4 * v), -len * (v + 0.15)); } x.lineWidth *= 0.7; x.stroke(); x.restore();
  }
}
/** One berry, `r` wide, about (c, c): lit from above, dark beneath, a gleam on it, and at its lower end the dry tip of its flower. */
function paintBerry(x, c, r) {
  const g = x.createRadialGradient(c - r * 0.28, c - r * 0.36, r * 0.05, c, c, r); g.addColorStop(0, '#f4664f'); g.addColorStop(0.2, '#e2322f'); g.addColorStop(0.62, '#c21a26'); g.addColorStop(1, '#730a18');
  x.fillStyle = g; x.beginPath(); x.arc(c, c, r, 0, TAU); x.fill();
  x.fillStyle = '#5a1216'; x.beginPath(); x.ellipse(c + r * 0.12, c + r * 0.72, r * 0.16, r * 0.09, -0.2, 0, TAU); x.fill();
  x.fillStyle = 'rgba(255,238,228,0.9)'; x.beginPath(); x.ellipse(c - r * 0.36, c - r * 0.44, r * 0.17, r * 0.1, -0.7, 0, TAU); x.fill();
}
/** The picture of the leaves, ready for use (painted with the trees' leaves, beside the page: world/alltrees.js). */
export function berrySprays() {
  const r = mulberry32(0xBE77);
  return leafAtlas(SIZE, (x, S) => {
    for (let q = 0; q < 3; q++) { x.save(); x.beginPath(); x.rect((q % 2) * S / 2 + 3, (q >> 1) * S / 2 + 3, S / 2 - 6, S / 2 - 4); x.clip(); paintShoot(x, (q % 2) * S / 2, (q >> 1) * S / 2, S / 2, r); x.restore(); }
    x.fillStyle = '#ffffff'; x.fillRect(WHITE.at - WHITE.r, WHITE.at - WHITE.r, WHITE.r * 2, WHITE.r * 2); paintBerry(x, BERRY.at, BERRY.r);
  }, [66, 108, 46]);
}

const TINT = [[1, 1, 1], [1.12, 1.25, 1.1], [0.84, 0.72, 0.82], [1.06, 1.5, 1.05]], DARK = [0.075, 0.14, 0.05];
/**
 * The bush itself, about 1.1 m high and 1.6 m across: 35 shoots in four rings, each lower and leaning out more than the one within it (Low 12 in three), the dark in the middle (without it you
 * looked through it at the meadow behind), and 16 clusters of six to eight berries (Low 9 of three), each a small card that turns to you; `bare`: picked, the berries gone.
 */
export function berryBush(low, bare = false) {
  const R = mulberry32(0xBE11), pos = [], col = [], uv = [], nor = [], off = [], idx = []; // (off: how far a corner of a berry's card lies from its middle, to the right and up as you see it)
  const v = (x, y, z, c, n, u = SPOT, o = [0, 0]) => { pos.push(x, y, z); col.push(...c); nor.push(...n); uv.push(...u); off.push(...o); return pos.length / 3 - 1; };
  const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }, round = (x, y, z) => unit(x * 1.25, y * 0.9 + 0.3, z * 1.25);
  // the dark within
  { const g = new THREE.IcosahedronGeometry(1, low ? 0 : 1), p = g.attributes.position, seen = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)], key = k.map((q) => q.toFixed(3)).join(); if (!seen.has(key)) { const m = 0.86 + 0.28 * R(), x = k[0] * 0.38 * m, y = Math.max(0, 0.3 + k[1] * 0.34 * m), z = k[2] * 0.38 * m; seen.set(key, v(x, y, z, DARK.map((q) => q * (0.6 + 0.9 * y)), round(x, y, z))); } idx.push(seen.get(key)); } g.dispose(); }
  // the shoots: [how many, how far out the foot stands, how much farther the tip, how high, how wide]
  const shoots = [], segs = low ? 2 : 3;
  for (const [n, d, reach, high, wide] of low ? [[2, 0.05, 0.2, 1.12, 0.92], [5, 0.2, 0.36, 0.9, 0.9], [5, 0.32, 0.46, 0.54, 0.9]] : [[4, 0.07, 0.17, 1.14, 0.7], [8, 0.2, 0.3, 0.98, 0.7], [11, 0.32, 0.4, 0.74, 0.66], [12, 0.38, 0.46, 0.46, 0.6]]) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.4 * R()) / n + d * 2.3) * TAU, S = { a, d: d * (0.9 + 0.2 * R()), reach: reach * (0.8 + 0.4 * R()), high: high * (0.88 + 0.22 * R()), wide: wide * (0.9 + 0.22 * R()), turn: (R() - 0.5) * 0.6, tip: (R() - 0.5) * 0.24, q: Math.floor(R() * 3), flip: R() < 0.5 };
      // (it goes up, then out, and its tip hangs a little; it also leans to one side: no two alike)
      S.at = (t) => { const o = S.d + S.reach * Math.pow(t, 1.7), y = S.high * (t - 0.12 * t * t * t) / 0.88 - 0.03, w = S.tip * t; return [Math.cos(S.a) * o - Math.sin(S.a) * w, y, Math.sin(S.a) * o + Math.cos(S.a) * w]; };
      shoots.push(S); let prev = null; const b = a + Math.PI / 2 + S.turn, shade = 0.86 + 0.28 * R();
      for (let s = 0; s <= segs; s++) {
        const t = s / segs, m = S.at(t), row = [-0.5, 0, 0.5].map((e) => { // (folded a little along its middle: from no side a mere line)
          const fold = e ? 0 : 0.17 * S.wide * (0.3 + 0.7 * t), x = m[0] + Math.cos(b) * e * S.wide + Math.cos(a) * fold, z = m[2] + Math.sin(b) * e * S.wide + Math.sin(a) * fold, y = m[1], c = shade * lerp(0.36, 1.12, clamp(t * 0.75 + 0.3 * y, 0, 1)) * (e ? 1 : 0.94);
          return v(x, y, z, [c, c, c], round(x, y, z), [(S.q % 2) * 0.5 + 0.25 + (S.flip ? -e : e) * 0.485, (S.q >> 1) * 0.5 + 0.006 + (1 - t) * 0.488]);
        });
        if (prev) for (const j of [0, 1]) idx.push(prev[j], prev[j + 1], row[j], prev[j + 1], row[j + 1], row[j]); prev = row;
      }
    }
  }
  if (!bare) {
    const berry = (x, y, z, r, c, n) => { const [a, b, d, e] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => v(x, y, z, c, n, [(BERRY.at + p * (BERRY.r + 2)) / SIZE, (BERRY.at - q * (BERRY.r + 2)) / SIZE], [p * r, q * r])); idx.push(a, b, d, a, d, e); };
    const want = low ? 9 : 16, inner = low ? 2 : 4; let made = 0;
    for (let i = 0; made < want && i < want * 6; i++) {
      const S = shoots[inner + (i * 7) % (shoots.length - inner)], t = 0.55 + 0.38 * R(), m = S.at(t), side = (R() - 0.5) * 0.6 * S.wide, b = S.a + Math.PI / 2, u = round(...m), h = [m[0] + Math.cos(b) * side + u[0] * 0.075, m[1] + 0.03, m[2] + Math.sin(b) * side + u[2] * 0.075];
      if (h[1] < 0.3) continue; made++;
      // a stalk that hangs, and the berries round it, the lowest one alone at its end
      const n = low ? 3 : 6 + Math.floor(R() * 3), long = 0.11 + 0.05 * R(), c0 = TINT[Math.floor(R() * 4)];
      if (!low) { const g = [0.1, 0.16, 0.04], o = round(...m), a = v(h[0] - 0.006, h[1] + 0.05, h[2], g, o), e = v(h[0] + 0.006, h[1] + 0.05, h[2] + 0.006, g, o), f = v(h[0], h[1] - long, h[2], g, o); idx.push(a, e, f); }
      for (let j = 0; j < n; j++) { const f = j / Math.max(1, n - 1), w = j * 2.4 + i, o = (low ? 0.06 : 0.05) * (1 - 0.72 * f), r = (low ? 0.064 : 0.046) * (0.86 + 0.28 * R()); berry(h[0] + Math.cos(w) * o, h[1] - long * f, h[2] + Math.sin(w) * o, r, R() < 0.7 ? c0 : TINT[Math.floor(R() * 4)], u); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 2));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
/**
 * Its berries turn to you, whichever way the bush is turned; and the snow lies on what is high up on it, by how much there is where it stands, and not on the berries: they are what one
 * looks for in the white. (Laid on after weatherize, core/materials.js.)
 */
export function bushLook(mat) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    sh.vertexShader = 'attribute vec2 aOff;\nvarying float vHigh;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vHigh = position.y;
      {
        #ifdef USE_INSTANCING
        mat3 turned = mat3(instanceMatrix);
        #else
        mat3 turned = mat3(modelMatrix);
        #endif
        vec3 across = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        transformed += transpose(turned) * (across * aOff.x + up * aOff.y) / max(length(turned[0]), 0.001);
      }`);
    sh.fragmentShader = 'varying float vHigh;\n' + sh.fragmentShader.replace('snowOn = SNOW_AMOUNT * 0.85;', 'snowOn = SNOW_AMOUNT * (min(vUv.x, vUv.y) > 0.5 ? 0.05 : 0.12 + 0.78 * smoothstep(0.3, 0.95, vHigh));');
  };
  mat.customProgramCacheKey = () => key + '|bush'; return mat;
}
