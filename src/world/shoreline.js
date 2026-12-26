// What the sea leaves on its beaches (docs/beauty-and-discovery.md, S1): a ragged line of weed and sticks where the last tide turned, an older one above
// it, shells and starfish strewn over the sand, pebbles in patches, and tall marram grass on the dunes behind. For show only, never to pick.
// Placed by the graphics card as the meadow's flowers are (world/grassfield.js): each kind is a field of its own round the camera, and a copy shows
// where the ground's map says there is a beach, by how high the sand lies there above the sea. With no beach on the map none of it is worked out.
import * as THREE from 'three';
import { TAU, mulberry32 } from '../core/math.js';
import { weatherize, bothSides, timeU, windU, gustU, camU, wxU, windWayU } from '../core/materials.js';
import { GROUND_GLSL, driftOf, layOut, takeUp, groundMaps } from './grassfield.js';
import { farHaze } from './terrain.js';

// ── the shapes, each about a metre across and scaled where it is put; a colour whose blue is 2 is one of the kind's three, times its red ──
function shape() {
  const pos = [], col = [], idx = [], S = {
    v: (x, y, z, c) => { pos.push(x, y, z); col.push(...(typeof c === 'number' ? [c, 1, 2] : c)); return pos.length / 3 - 1; },
    tri: (...i) => { idx.push(...i); },
    quad: (a, b, c, d) => { idx.push(a, b, c, a, c, d); },
    /** A flat strip from one point to the next, `w` to either side near its beginning, running out toward its end. */
    strip(pts, w, c0, c1, taper = 1) {
      let prev = null; const n = pts.length - 1;
      pts.forEach((p, k) => {
        const q = pts[Math.min(k + 1, n)], o = pts[Math.max(k - 1, 0)], dx = q[0] - o[0], dz = q[2] - o[2], l = Math.hypot(dx, dz) || 1, t = k / n, ww = w * (1 - taper * t ** 1.5) * (k ? 1 : 0.35), c = typeof c0 === 'number' ? c0 + (c1 - c0) * t : c0.map((v, i) => v + (c1[i] - v) * t);
        const row = [S.v(p[0] - (dz / l) * ww, p[1], p[2] + (dx / l) * ww, c), S.v(p[0] + (dz / l) * ww, p[1], p[2] - (dx / l) * ww, c)];
        if (prev) S.quad(prev[0], prev[1], row[1], row[0]); prev = row;
      });
    },
    build() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g; // (lit from above, as the sand: what shows its shape is in its colours)
    },
  };
  return S;
}
const SHAPES = {
  /** A scallop, lying hollow side down: ribs from its hinge to a scalloped edge. */
  fan(S, low) {
    const n = low ? 5 : 9, hinge = S.v(0, 0.06, -0.62, 0.72), mid = [], rim = [];
    for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * 2.5, rib = i % 2, r = 1.12 * (1 - 0.1 * (1 - rib)) * (1 - 0.1 * Math.abs(i / n - 0.5) * 2), k = rib ? 1.1 : 0.8; mid.push(S.v(Math.sin(a) * r * 0.6, 0.3 - 0.12 * Math.abs(i / n - 0.5) * 2, -0.62 + Math.cos(a) * r * 0.6, k * 0.96)); rim.push(S.v(Math.sin(a) * r, 0.02, -0.62 + Math.cos(a) * r, k * 1.08)); }
    for (let i = 0; i < n; i++) { S.tri(hinge, mid[i], mid[i + 1]); S.quad(mid[i], rim[i], rim[i + 1], mid[i + 1]); }
    if (!low) for (const s of [-1, 1]) S.tri(hinge, S.v(s * 0.3, 0.05, -0.72, 0.8), S.v(s * 0.24, 0.07, -0.4, 0.95));
  },
  /** A whelk on its side: whorls, each narrower than the last, and a dark mouth. */
  whelk(S, low) {
    const rings = low ? [[-1, 0.02], [-0.2, 0.26], [0.3, 0.44], [0.85, 0.12]] : [[-1, 0.02], [-0.72, 0.12], [-0.68, 0.17], [-0.36, 0.23], [-0.3, 0.31], [0.06, 0.37], [0.14, 0.47], [0.5, 0.36], [0.92, 0.1]], n = low ? 4 : 6; let prev = null;
    rings.forEach(([x, r], k) => { const row = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; row.push(S.v(x + 0.06 * Math.sin(a * 2), Math.sin(a) * r + 0.02, Math.cos(a) * r, (k % 2 ? 0.84 : 1.08) * (0.72 + 0.28 * Math.sin(a)))); } if (prev) for (let i = 0; i < n; i++) S.quad(prev[i], prev[i + 1], row[i + 1], row[i]); prev = row; });
    if (!low) { const m = [[0.2, 0.3], [0.62, 0.36], [0.84, 0.2], [0.5, 0.12]].map(([x, z]) => S.v(x, 0.17, z, [0.42, 0.24, 0.2])); S.quad(m[0], m[1], m[2], m[3]); }
  },
  /** A starfish: five arms with a ridge along each, paler toward the ends. */
  star(S, low) {
    const top = S.v(0, 0.2, 0, 1.12); for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU, bend = Math.sin(i * 2.4) * 0.18, p = (r, da, y, k) => S.v(Math.cos(a + da) * r, y, Math.sin(a + da) * r, k), l = p(0.36, -0.62, 0.02, 0.62), r = p(0.36, 0.62, 0.02, 0.7), tip = p(1, bend, 0.04, 1.0);
      if (low) { S.tri(top, l, tip); S.tri(top, tip, r); continue; }
      const m = p(0.56, bend * 0.4, 0.15, 1.18), l2 = p(0.66, -0.2 + bend * 0.6, 0.02, 0.7), r2 = p(0.66, 0.2 + bend * 0.6, 0.02, 0.78);
      S.tri(top, l, m); S.tri(top, m, r); S.tri(l, l2, m); S.tri(m, r2, r); S.tri(l2, tip, m); S.tri(m, tip, r2);
    }
  },
  /** Weed: a low, matted wisp the tide has rolled together: broad ribbons over one another, most of them lying along the shore (its z), a few astray; dry and paler toward their ends. */
  weed(S, low) {
    const R = mulberry32(77), n = low ? 7 : 20, segs = low ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const pts = [], astray = i % 5 === 3, dir = R() < 0.5 ? 1 : -1, len = (astray ? 0.4 : 0.75) + 0.5 * R(), ph = R() * TAU, up = 0.012 + 0.085 * (i / n); let x = (R() + R() - 1) * 0.27, z = (R() - 0.5) * 0.95 - dir * len * 0.5, a = (R() - 0.5) * (astray ? 2.2 : 0.5);
      for (let k = 0; k <= segs; k++) { const t = k / segs, side = Math.min(1, Math.abs(x) * 1.6); pts.push([x, up * (1 - 0.75 * side) * (1 - 0.6 * (2 * t - 1) ** 2) + 0.008, z]); a += Math.sin(k * 1.9 + ph) * 0.38; x += Math.sin(a) * (len / segs) * 0.8; z += dir * Math.cos(a) * (len / segs); }
      S.strip(pts, (low ? 0.085 : 0.046) + 0.03 * R(), 0.62 + 0.38 * R(), 0.9 + 0.45 * R(), 0.6);
    }
  },
  /** Pebbles: a handful of round stones, sunk a little. */
  pebble(S, low) {
    const R = mulberry32(31), n = low ? 3 : 6, m = low ? 4 : 6;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = 0.16 + 0.75 * Math.sqrt(i / n), r = 0.14 + 0.2 * R(), x = Math.cos(a) * d, z = Math.sin(a) * d, tone = 0.8 + 0.4 * R(), flat = 0.5 + 0.25 * R(), top = S.v(x, r * flat, z, tone * 1.15), one = [], two = [];
      for (let k = 0; k < m; k++) { const b = (k / m) * TAU + i, c = Math.cos(b) * r, s = Math.sin(b) * r * 0.8; one.push(S.v(x + c * 0.72, r * flat * 0.72, z + s * 0.72, tone * 0.98)); two.push(S.v(x + c, -0.02, z + s, tone * 0.6)); }
      for (let k = 0; k < m; k++) { const q = (k + 1) % m; S.tri(top, one[k], one[q]); S.quad(one[k], two[k], two[q], one[q]); }
    }
  },
  /** Sticks the sea brought: two or three, bleached. */
  stick(S, low) {
    const R = mulberry32(5);
    for (let i = 0; i < (low ? 1 : 3); i++) {
      const a = 0.4 + i * 1.3, L = 0.9 - i * 0.22, w = 0.055 - i * 0.012, n = low ? 2 : 4; let prev = null;
      for (let k = 0; k <= n; k++) { const t = k / n - 0.5, x = Math.cos(a) * t * 2 * L + 0.1 * i, z = Math.sin(a) * t * 2 * L + 0.16 * Math.sin(t * 5 + i) - 0.1 * i, r = w * (1 - 0.45 * Math.abs(t + 0.3)), y = 0.02 + 0.03 * i + 0.03 * Math.sin(t * 4 + R()), nx = -Math.sin(a), nz = Math.cos(a); const row = [S.v(x + nx * r, y, z + nz * r, 0.7), S.v(x, y + r * 1.5, z, 1.12), S.v(x - nx * r, y, z - nz * r, 0.82)]; if (prev) { S.quad(prev[0], row[0], row[1], prev[1]); S.quad(prev[1], row[1], row[2], prev[2]); } prev = row; }
    }
  },
  /** Marram: a tussock of stiff, narrow blades, grey-green, gone to straw at the ends, leaning over with the wind; a few seed heads. */
  marram(S, low) {
    const R = mulberry32(12), n = low ? 9 : 34, segs = low ? 2 : 4, foot = [0.27, 0.33, 0.17], end = [0.6, 0.63, 0.36];
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = 0.19 * Math.sqrt(R()), h = 0.45 + 0.55 * R(), la = a + (R() - 0.5) * 1.2, lean = 0.08 + 0.5 * R() * R(), w = (low ? 0.02 : 0.0088) * (0.8 + 0.5 * R()), ca = Math.cos(la), sa = Math.sin(la), fa = R() * Math.PI, fx = Math.cos(fa) * w, fz = Math.sin(fa) * w, tone = 0.85 + 0.3 * R(); let prev = null;
      for (let k = 0; k <= segs; k++) { const t = k / segs, y = h * t * (1 - 0.5 * lean * t), x = Math.cos(a) * d + ca * lean * t * t, z = Math.sin(a) * d + sa * lean * t * t, c = foot.map((v, j) => (v + (end[j] - v) * t ** 1.3) * tone), s = 1 - t ** 1.6 * 0.94, row = [S.v(x - fx * s, y, z - fz * s, c), S.v(x + fx * s, y, z + fz * s, c)]; if (prev) S.quad(prev[0], prev[1], row[1], row[0]); prev = row; }
    }
    if (!low) for (let i = 0; i < 3; i++) { // (its seed heads: slim spindles, each on a stalk)
      const a = i * 2.2 + 0.4, x = Math.cos(a) * 0.08, z = Math.sin(a) * 0.08, ca = Math.cos(a), sa = Math.sin(a), at = (y) => [x + ca * 0.09 * y * y, y, z + sa * 0.09 * y * y], tall = 0.94 + 0.08 * i, put = (y, r, q, c) => { const p = at(y); return S.v(p[0] + Math.cos(q) * r, p[1], p[2] + Math.sin(q) * r, c); };
      S.quad(put(0, 0.007, 1, foot), put(0, 0.007, 4.1, foot), put(tall, 0.006, 4.1, [0.5, 0.48, 0.28]), put(tall, 0.006, 1, [0.5, 0.48, 0.28]));
      const b = put(tall - 0.03, 0, 0, [0.42, 0.36, 0.22]), t = put(tall + 0.15, 0, 0, [0.58, 0.5, 0.33]), ring = [0, 2.09, 4.19].map((q) => put(tall + 0.05, 0.011, q, [0.5, 0.42, 0.26])); for (let k = 0; k < 3; k++) { const m = (k + 1) % 3; S.tri(b, ring[k], ring[m]); S.tri(ring[k], t, ring[m]); }
    }
  },
};

// each kind: how far apart its places lie (m), how large it is, its three colours, how far out it is drawn (a share of the reach), and where on the beach it lies. In `where`: `h` the
// height above the sea, `line` how high the last tide came just there, `r` a number of the copy's own (0..1); the answer is how much it shows. (`along`: it lies along the shore.)
const KINDS = {
  weed: { spacing: 0.62, size: [0.55, 1.0], colours: ['#6d6a34', '#7c6034', '#74482f'], out: 1, along: true, where: 'max(smoothstep(0.13, 0.05, abs(h - line)) * step(r, 0.82), smoothstep(0.1, 0.03, abs(h - line - 0.62)) * step(r, 0.24))' },
  stick: { spacing: 1.5, size: [0.35, 0.8], colours: ['#cdc3b4', '#b9aea0', '#a48f74'], out: 1, where: 'max(smoothstep(0.2, 0.08, abs(h - line)) * step(r, 0.5), step(r, 0.03) * step(0.3, h))' },
  fan: { spacing: 0.95, size: [0.07, 0.125], colours: ['#f2b9a0', '#fbead2', '#e58f86'], out: 0.8, where: 'smoothstep(0.08, 0.16, h) * step(r, 0.05 + 0.4 * smoothstep(0.34, 0.06, abs(h - line)))' },
  whelk: { spacing: 1.25, size: [0.07, 0.13], colours: ['#e6c193', '#f4ead8', '#c98e6c'], out: 0.8, where: 'smoothstep(0.08, 0.16, h) * step(r, 0.04 + 0.32 * smoothstep(0.34, 0.06, abs(h - line)))' },
  star: { spacing: 2.3, size: [0.13, 0.24], colours: ['#ec6a3c', '#e2505a', '#f2a640'], out: 1, where: 'smoothstep(0.06, 0.13, h) * smoothstep(line + 0.12, line - 0.08, h) * step(r, 0.34)' },
  pebble: { spacing: 0.7, size: [0.16, 0.34], colours: ['#8d9298', '#bdb6a8', '#76808a'], out: 0.8, where: `smoothstep(0.57, 0.68, ${driftOf('pebbles')}) * step(r, 0.75) * smoothstep(1.25, 0.95, h) * smoothstep(-0.25, -0.1, h)` },
  marram: { spacing: 0.72, size: [0.42, 1.12], colours: ['#ffffff', '#ffffff', '#ffffff'], out: 2, tall: true, where: `smoothstep(1.15, 1.75, h) * smoothstep(0.46, 0.7, ${driftOf('lush')}) * step(r, 0.72)` }, // (thick and tall in the middle of a patch, small and few at its edge)
};
const reachU = {};
function material(kind, K) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), M = groundMaps();
  reachU[kind] = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tGround: { value: M.ground }, tLook: { value: M.look }, tDrift: { value: M.drift }, uMapOrigin: M.at.origin, uMap: M.at.size, uTime: timeU, uWind: windU, uGusts: gustU, uWay: windWayU, uCamG: camU, uFade: reachU[kind], uFreshSnow: wxU.fresh, uPal: { value: K.colours.map((c) => new THREE.Color(c)) } });
    sh.vertexShader = `uniform sampler2D tGround; uniform vec2 uMapOrigin; uniform float uTime; uniform float uWind; uniform float uGusts; uniform vec3 uWay; uniform vec3 uCamG; uniform float uFade; uniform vec3 uPal[3];
      attribute vec2 aCell;
      ` + GROUND_GLSL + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          const float SEED = ${(Object.keys(KINDS).indexOf(kind) * 37.3 + 211.7).toFixed(1)};
          vec2 cell = floor(uCamG.xz / ${K.spacing.toFixed(2)}) + aCell; float h1 = pick(cell + SEED), h2 = pick(cell + SEED + 17.13), h3 = pick(cell + SEED + 31.71), r = pick(cell + SEED + 53.7);
          vec2 base = (cell + vec2(h1, h2)) * ${K.spacing.toFixed(2)};
          float k = 1.0 - smoothstep(uFade * 0.75, uFade, distance(base, uCamG.xz)); vec4 g = vec4(0.0);
          if (k > 0.0) {
            float field; int beach; countryAt(base, field, beach); // (where no flowers grow it says how much of a beach it is, in sevenths: world/grassfield.js)
            k *= field > 0.0 ? 0.0 : smoothstep(${K.tall ? '0.05, 0.3' : '0.4, 0.8'}, float(beach) / 7.0);
            if (k > 0.0) {
              g = groundAt(base); transformedNormal = normalMatrix * vec3(-groundTilt.x, 1.0, -groundTilt.y); float h = g.x, line = 0.62 + 0.3 * (vn2(base / 13.0 + 3.0) - 0.5) + 0.14 * (vn2(base / 2.7) - 0.5); // (the reach of the last tide, now a little higher, now lower)
              k *= clamp(${K.where}, 0.0, 1.0) * (1.0 - smoothstep(0.36, 0.5, g.z)); // (none under the snow)
            }
          }
          if (k <= 0.02) transformed = vec3(base.x, -1e4, base.y);
          else {
            float ang = ${K.along ? 'atan(groundTilt.y, groundTilt.x + 1e-5) + (h1 - 0.5) * 0.9 + step(0.5, h2) * 3.1416' : 'h1 * 6.2832'}, sz = mix(${K.size[0].toFixed(3)}, ${K.size[1].toFixed(3)}, h3) * smoothstep(0.0, 0.3, k); vec3 p = position * sz;
            p.xz = vec2(cos(ang) * p.x - sin(ang) * p.z, sin(ang) * p.x + cos(ang) * p.z);
            ${K.tall ? `float wv = sin(uTime * 1.7 + base.x * 0.31 + base.y * 0.23) * 0.6 + sin(uTime * 3.1 + base.x * 0.8 - base.y * 0.5) * 0.25, gb = dot(base, uWay.xy) * 0.075 + uWay.z - uTime * 0.9 + sin(base.x * 0.043 - base.y * 0.061 + uTime * 0.13) * 2.2; // (the one wind, as the grass has it)
            float gust = pow(0.5 + 0.5 * sin(gb), 4.0) * (0.55 + 0.45 * sin(base.y * 0.021 + base.x * 0.013 + uTime * 0.07)) * uGusts, bend = (0.35 + (wv + gust * 1.8) * uWind * 0.4) * p.y * p.y;
            p.xz += uWay.xy * bend; p.y -= bend * bend * 0.35;` : ''}
            // (what lies there lies on the slope)
            ${K.tall ? '' : 'p.y += dot(p.xz, groundTilt);'}
            transformed = vec3(base.x + p.x, g.x ${K.tall ? '- 0.03' : '- 0.004'} + p.y, base.y + p.z);
            leafThin = ${K.tall ? 'p.y' : '0.0'};
            vec3 own = uPal[h2 < 0.34 ? 0 : h2 < 0.67 ? 1 : 2]; vColor.rgb = (color.b > 1.5 ? own * color.r : color.rgb) * (0.88 + 0.24 * h3);
          }
        }`);
    farHaze(sh);
    sh.fragmentShader = 'uniform float uFreshSnow;\n#define SNOW_AMOUNT uFreshSnow\n' + sh.fragmentShader;
  };
  mat.customProgramCacheKey = () => 'shore-' + kind;
  return bothSides(weatherize(mat, 'lam'));
}
const fields = []; let tier = -1, mats = null;
/** How much of it is drawn: 0 (Low) to 3 (Ultra). */
export function setShoreTier(t) {
  if (t === tier || !groundMaps().ground) return;
  tier = t; for (const f of fields) takeUp(f.meshes); fields.length = 0;
  const reach = [15, 20, 26, 32][t], low = t < 1; mats = mats || Object.fromEntries(Object.entries(KINDS).map(([kind, K]) => [kind, material(kind, K)]));
  for (const [kind, K] of Object.entries(KINDS)) {
    const make = (light) => { const S = shape(); SHAPES[kind](S, light); return S.build(); }, far = reach * K.out; reachU[kind].value = far;
    fields.push({ kind, meshes: layOut(make(low), mats[kind], { spacing: K.spacing, reach: far, grow: K.size[1] * 1.3, lean: 0.8, far: make(true), from: K.tall ? 2 : 1 }) });
  }
  shown = true;
}
let shown = true;
/** Once a frame, after the ground's map: nothing of it is worked out where there is no beach on the map. */
export function updateShoreline() {
  const on = groundMaps().beaches > 0; if (on === shown) return;
  shown = on; for (const f of fields) for (const m of f.meshes) m.visible = on;
}
/** For tests: the tier, whether it is worked out here, and each kind's places and corners. */
export const shoreView = () => ({ tier, shown, kinds: Object.fromEntries(fields.map((f) => [f.kind, { places: f.meshes.reduce((n, m) => n + m.userData.copies, 0), corners: f.meshes[0].geometry.attributes.position.count }])) });
