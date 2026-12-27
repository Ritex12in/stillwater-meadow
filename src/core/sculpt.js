// Sculpting with distance fields. A shape is a function d(x, y, z): negative inside, positive
// outside, roughly the distance to its surface. Shapes blend with smooth unions, so separate forms
// (a cheek on a skull, a lock of hair on a scalp, a sleeve into a shoulder) melt into one soft
// surface instead of meeting at a seam. `sculpt` then turns the result into a mesh (surface nets),
// with smooth normals from the field's gradient and a colour per vertex from whichever layer of
// the sculpture is nearest. Used for the characters; anything organic can be built this way.
import * as THREE from 'three';
import { known, note } from './noted.js';

const { sqrt, abs, max, min } = Math;

/** Smooth minimum: like min(a, b), but rounds the crease between two shapes over a width k. */
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

// ───────────── shapes ─────────────
export const sphere = (cx, cy, cz, r) => (x, y, z) => { x -= cx; y -= cy; z -= cz; return sqrt(x * x + y * y + z * z) - r; };
/** An ellipsoid with radii (rx, ry, rz). */
export function ellipsoid(cx, cy, cz, rx, ry, rz) {
  const a = 1 / (rx * rx), b = 1 / (ry * ry), c = 1 / (rz * rz), m = min(rx, ry, rz);
  return (x, y, z) => {
    x -= cx; y -= cy; z -= cz;
    const k0 = sqrt(x * x * a + y * y * b + z * z * c), k1 = sqrt(x * x * a * a + y * y * b * b + z * z * c * c);
    return k1 < 1e-9 ? -m : (k0 * (k0 - 1)) / k1;
  };
}
/** A capsule from A to B whose radius runs from ra to rb. */
export function capsule(A, B, ra, rb = ra) {
  const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], il = 1 / (ux * ux + uy * uy + uz * uz + 1e-12);
  return (x, y, z) => {
    x -= A[0]; y -= A[1]; z -= A[2];
    let h = (x * ux + y * uy + z * uz) * il; h = h < 0 ? 0 : h > 1 ? 1 : h;
    x -= ux * h; y -= uy * h; z -= uz * h;
    return sqrt(x * x + y * y + z * z) - (ra + (rb - ra) * h);
  };
}
/** A box with half-sizes (hx, hy, hz) and edges rounded by r. */
export const rbox = (cx, cy, cz, hx, hy, hz, r = 0) => (x, y, z) => {
  const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r, qz = abs(z - cz) - hz + r;
  const a = max(qx, 0), b = max(qy, 0), c = max(qz, 0);
  return sqrt(a * a + b * b + c * c) + min(max(qx, qy, qz), 0) - r;
};
/** Skip an expensive shape when the point is well outside a sphere that contains it. */
export const bounded = (f, cx, cy, cz, R, margin = 0.06) => (x, y, z) => {
  const a = x - cx, b = y - cy, c = z - cz, d = sqrt(a * a + b * b + c * c) - R;
  return d > margin ? d : f(x, y, z);
};
/**
 * A curved, tapering strand (a lock of hair, a strap, a tail) through three points: a quadratic
 * curve from A, bending toward B, ending at C, its radius easing from r0 to r1.
 */
export function strand(A, B, C, r0, r1, seg = 7) {
  const pts = [], rs = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t;
    pts.push([a * A[0] + b * B[0] + c * C[0], a * A[1] + b * B[1] + c * C[1], a * A[2] + b * B[2] + c * C[2]]);
    rs.push(r0 + (r1 - r0) * t);
  }
  const parts = []; for (let i = 0; i < seg; i++) parts.push(capsule(pts[i], pts[i + 1], rs[i], rs[i + 1]));
  const f = (x, y, z) => { let d = parts[0](x, y, z); for (let i = 1; i < seg; i++) { const e = parts[i](x, y, z); if (e < d) d = e; } return d; };
  const cx = (A[0] + B[0] + C[0]) / 3, cy = (A[1] + B[1] + C[1]) / 3, cz = (A[2] + B[2] + C[2]) / 3;
  let R = 0; for (const P of [A, B, C]) R = max(R, Math.hypot(P[0] - cx, P[1] - cy, P[2] - cz));
  return bounded(f, cx, cy, cz, R + max(r0, r1));
}
/**
 * A tube of cloth (a sleeve, a trouser leg, a jacket): one smooth skin through rings given from the top down, each
 * [y, rx, rz, cx = 0, cz = 0]. `o.square`: 0 the rings are ovals .. 1 nearly boxes. `o.folds(a, y)`: how far the cloth stands out
 * (metres) at the angle `a` round it (0 the front, + the figure's left) and the height y. Its ends are flat, rounded by `o.k`.
 */
export function tube(rings, o = {}) {
  const N = 48, n = rings.length, top = rings[0][0], low = rings[n - 1][0], step = (top - low) / N, inv = 1 / step, k = o.k || 0.015, sq = o.square || 0, folds = o.folds;
  // the rings' numbers read off even steps once, by a curve through them that does not swing past them
  const [RX, RZ, CX, CZ] = [1, 2, 3, 4].map((c) => {
    const v = rings.map((r) => r[c] || 0), h = [], m = [], t = [], out = new Float64Array(N + 2);
    for (let i = 0; i < n - 1; i++) { h[i] = rings[i][0] - rings[i + 1][0]; m[i] = (v[i + 1] - v[i]) / h[i]; }
    for (let i = 0; i < n; i++) t[i] = i === 0 ? m[0] : i === n - 1 ? m[n - 2] : m[i - 1] * m[i] <= 0 ? 0 : (2 * m[i - 1] * m[i]) / (m[i - 1] + m[i]);
    for (let j = 0, i = 0; j <= N; j++) {
      const q = j * step; let q0 = rings[0][0] - rings[i][0]; while (i < n - 2 && q > q0 + h[i]) { q0 += h[i]; i++; }
      const u = min(1, (q - q0) / h[i]), u2 = u * u, u3 = u2 * u;
      out[j] = v[i] * (2 * u3 - 3 * u2 + 1) + v[i + 1] * (3 * u2 - 2 * u3) + h[i] * (t[i] * (u3 - 2 * u2 + u) + t[i + 1] * (u3 - u2));
    }
    out[N + 1] = out[N]; return out;
  });
  const C = new Float64Array(N + 2).fill(1); // (where the skin leans, its nearest point is nearer than straight across)
  for (let j = 0; j < N; j++) { const a = (max(abs(RX[j + 1] - RX[j]), abs(RZ[j + 1] - RZ[j])) + max(abs(CX[j + 1] - CX[j]), abs(CZ[j + 1] - CZ[j]))) * inv; C[j] = 1 / sqrt(1 + a * a); }
  C[N] = C[N + 1] = C[N - 1];
  return (x, y, z) => {
    const q = (top - y) * inv, i = q <= 0 ? 0 : q >= N ? N : q | 0, g = q <= 0 || q >= N ? 0 : q - i;
    const rx = RX[i] + (RX[i + 1] - RX[i]) * g, rz = RZ[i] + (RZ[i + 1] - RZ[i]) * g;
    x -= CX[i] + (CX[i + 1] - CX[i]) * g; z -= CZ[i] + (CZ[i + 1] - CZ[i]) * g;
    const u = (x * x) / (rx * rx), w = (z * z) / (rz * rz), r2 = u + w, m = sqrt(sq ? r2 - (sq * u * w) / (r2 + 1e-9) : r2);
    let d; if (m > 1e-3) { const rho = sqrt(x * x + z * z); d = rho - rho / m; } else d = -min(rx, rz);
    if (folds && d > -0.03 && d < 0.03) d -= folds(Math.atan2(x, z), y);
    d *= C[i];
    const e = max(y - top, low - y);
    return e > -k ? smax(d, e, k) : d;
  };
}
/** A ring (torus) lying flat round the y axis at height cy: ring radius R, thickness r. */
export const ring = (cx, cy, cz, R, r) => (x, y, z) => { const q = sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz)) - R; return sqrt(q * q + (y - cy) * (y - cy)) - r; };

// ───────────── combining ─────────────
export const union = (...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) { const e = f[i](x, y, z); if (e < d) d = e; } return d; };
/** Union with the creases between shapes rounded over a width k. */
export const blend = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
/** a with b carved out of it (the cut's edge rounded by k). */
export const carve = (a, b, k = 0) => (k ? (x, y, z) => smax(a(x, y, z), -b(x, y, z), k) : (x, y, z) => max(a(x, y, z), -b(x, y, z)));
/** Only where both a and b are. */
export const both = (a, b, k = 0) => (k ? (x, y, z) => smax(a(x, y, z), b(x, y, z), k) : (x, y, z) => max(a(x, y, z), b(x, y, z)));
/** Grow (d > 0) or shrink a shape by d. */
export const grow = (f, d) => (x, y, z) => f(x, y, z) - d;
/** A shape that remembers its last answer: for one that several layers are made from (a body, under its jacket, hem and straps). */
export const once = (f) => { let X = NaN, Y = NaN, Z = NaN, D = 0; return (x, y, z) => { if (x !== X || y !== Y || z !== Z) { D = f(x, y, z); X = x; Y = y; Z = z; } return D; }; };
/** The same shape on both sides: built for x >= 0, mirrored to x < 0. */
export const mirror = (f) => (x, y, z) => f(abs(x), y, z);
/** Turn a shape by (rx, ry, rz) about a pivot. */
export function turned(f, rx, ry, rz, px = 0, py = 0, pz = 0) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).transpose().elements; // inverse rotation
  return (x, y, z) => { x -= px; y -= py; z -= pz; return f(m[0] * x + m[4] * y + m[8] * z + px, m[1] * x + m[5] * y + m[9] * z + py, m[2] * x + m[6] * y + m[10] * z + pz); };
}
/** Everything below (or with `above`, above) a plane y = h(x, z): a half-space to cut shapes with. */
export const below = (h) => (x, y, z) => y - h(x, z);
export const above = (h) => (x, y, z) => h(x, z) - y;

/** Where the surface of f is, looking from the front (+z) at (x, y); null if nothing is there. */
export function frontOf(f, x, y, z0 = 0.6, zMin = -0.2) {
  let z = z0;
  for (let i = 0; i < 80; i++) { const d = f(x, y, z); if (d < 3e-4) return z; z -= max(d * 0.85, 2e-4); if (z < zMin) return null; }
  return z;
}

// ───────────── meshing ─────────────
const FORM = [['position', 3], ['normal', 3], ['color', 3], ['aKind', 1]];
/** A mesh from its lists of numbers, in the order of FORM, and its triangles. */
function meshOf(lists, I) {
  const geo = new THREE.BufferGeometry(); FORM.forEach(([name, size], i) => geo.setAttribute(name, new THREE.BufferAttribute(lists[i], size)));
  geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingBox(); geo.computeBoundingSphere(); return geo;
}
/**
 * Mesh a sculpture. (It may have been worked out beforehand: noted.js.) `layers` is a list of { f, color } (colour as '#rrggbb' or a function of the
 * point returning one); the surface is their union, blended over `k`, and each vertex takes the
 * colour of its nearest layer. `box` is [x0, y0, z0, x1, y1, z1]; `n` cells span its longest side.
 * A layer's `kind` (a number, 1 if not given) goes to every vertex as `aKind`, for a material to tell
 * cloth from skin; `o.ao` (0..1) darkens the colours in creases (see creases). `o.hide(x, y, z)`: true where nothing is seen (the
 * skull under the hair): no triangles there. `o.size(x, y, z)`: how long an edge may be there, for a small feature on a large shape
 * (a nose on a head): see finer. `o.shade`: the field the surface is lit by, if not its own shape: a softer one keeps a strong
 * relief from throwing hard shades.
 */
export function sculpt(layers, box, n = 40, k = 0.02, o = {}) {
  const how = [layers.length, n, k, ...box].join(), had = known(how); if (had) return meshOf(had, had[FORM.length]);
  const geo = meshed(layers, box, n, k, o); note(how, () => [...FORM.map(([name]) => geo.attributes[name].array.slice()), geo.index.array.slice()]); return geo;
}
function meshed(layers, box, n, k, o) {
  const fs = layers.map((l) => l.f);
  const f = fs.length === 1 ? fs[0] : (k > 0 ? blend(k, ...fs) : union(...fs));
  // (a margin of two cells all round: a surface within a cell of the box's edge would otherwise be left open)
  const h = max(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / n, x0 = box[0] - 2 * h, y0 = box[1] - 2 * h, z0 = box[2] - 2 * h;
  const nx = Math.ceil((box[3] - x0) / h) + 4, ny = Math.ceil((box[4] - y0) / h) + 4, nz = Math.ceil((box[5] - z0) / h) + 4, nxy = nx * ny;
  const g = new Float32Array(nxy * nz);
  for (let kk = 0, p = 0; kk < nz; kk++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, p++) g[p] = f(x0 + i * h, y0 + j * h, z0 + kk * h);
  // surface nets: one vertex in every cell the surface crosses, placed at the average of its edge crossings
  const vi = new Int32Array(nxy * nz).fill(-1), P = []; let I = [];
  const co = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1], ox = [0, 1, 0, 1, 0, 1, 0, 1], oy = [0, 0, 1, 1, 0, 0, 1, 1], oz = [0, 0, 0, 0, 1, 1, 1, 1];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float64Array(8);
  for (let kk = 0; kk < nz - 1; kk++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const p = i + nx * j + nxy * kk; let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = g[p + co[c]]; if (v[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (let e = 0; e < 12; e++) {
      const a = E[e][0], b = E[e][1]; if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += ox[a] + (ox[b] - ox[a]) * t; sy += oy[a] + (oy[b] - oy[a]) * t; sz += oz[a] + (oz[b] - oz[a]) * t; cnt++;
    }
    vi[p] = P.length / 3; P.push(x0 + (i + sx / cnt) * h, y0 + (j + sy / cnt) * h, z0 + (kk + sz / cnt) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, d, c, a, c, b); else I.push(a, b, c, a, c, d); };
  for (let kk = 1; kk < nz - 1; kk++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const p = i + nx * j + nxy * kk, a = g[p] < 0;
    if (a !== (g[p + 1] < 0)) quad(vi[p - nx - nxy], vi[p - nxy], vi[p], vi[p - nx], !a);
    if (a !== (g[p + nx] < 0)) quad(vi[p - 1 - nxy], vi[p - nxy], vi[p], vi[p - 1], a);
    if (a !== (g[p + nxy] < 0)) quad(vi[p - 1 - nx], vi[p - nx], vi[p], vi[p - 1], !a);
  }
  if (o.hide) { const gone = new Uint8Array(P.length / 3).map((_, i) => o.hide(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); I = I.filter((_, t) => { const a = t - (t % 3); return !(gone[I[a]] && gone[I[a + 1]] && gone[I[a + 2]]); }); }
  if (o.size) I = finer(P, I, o.size);
  // snap each vertex onto the surface, take its normal from the gradient and its colour from the nearest layer
  const pos = new Float32Array(P), nor = new Float32Array(P.length), col = new Float32Array(P.length), e = h * 0.5, C = new THREE.Color();
  const colors = layers.map((l) => (typeof l.color === 'function' ? l.color : new THREE.Color(l.color)));
  const lab = new Int32Array(P.length / 3);
  for (let q = 0; q < pos.length; q += 3) {
    let x = pos[q], y = pos[q + 1], z = pos[q + 2], gx = 0, gy = 1, gz = 0;
    for (let it = 0; it < 3; it++) {
      const s = it === 2 && o.shade ? o.shade : f;
      gx = s(x + e, y, z) - s(x - e, y, z); gy = s(x, y + e, z) - s(x, y - e, z); gz = s(x, y, z + e) - s(x, y, z - e);
      const l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
      if (it === 2) break;
      const d = max(-h, min(h, f(x, y, z))); x -= gx * d; y -= gy * d; z -= gz * d;
    }
    pos[q] = x; pos[q + 1] = y; pos[q + 2] = z; nor[q] = gx; nor[q + 1] = gy; nor[q + 2] = gz;
    let best = 0, bd = Infinity;
    for (let i = 0; i < fs.length; i++) { const d = fs[i](x, y, z); if (d < bd) { bd = d; best = i; } }
    lab[q / 3] = best;
    const c = colors[best]; if (typeof c === 'function') C.set(c(x, y, z)); else C.copy(c);
    col[q] = C.r; col[q + 1] = C.g; col[q + 2] = C.b;
  }
  const kinds = layers.map((l) => (l.kind === undefined ? 1 : l.kind));
  if (fs.length > 1) return creases(crispColours({ f, fs, colors, kinds, pos, nor, lab, I, h }), f, o.ao);
  return creases(meshOf([pos, nor, col, Float32Array.from(lab, (L) => kinds[L])], new Uint32Array(I)), f, o.ao);
}

/**
 * Cells of one size are too coarse for a small feature or too many for the rest: every edge longer than `size` allows at its middle is cut
 * in two there, twice over, before the points are laid on the surface. (An edge is cut for both the triangles on it, so nothing opens.)
 */
function finer(P, I, size) {
  for (let pass = 0; pass < 2; pass++) {
    const cuts = new Map(), out = [];
    const cut = (a, b) => { // the point that halves the edge a-b, or -1 if it is short enough
      const key = a < b ? a * 4194304 + b : b * 4194304 + a; let m = cuts.get(key); if (m !== undefined) return m;
      const x = (P[a * 3] + P[b * 3]) / 2, y = (P[a * 3 + 1] + P[b * 3 + 1]) / 2, z = (P[a * 3 + 2] + P[b * 3 + 2]) / 2;
      m = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) > size(x, y, z) ? P.push(x, y, z) / 3 - 1 : -1;
      cuts.set(key, m); return m;
    };
    for (let t = 0; t < I.length; t += 3) {
      let a = I[t], b = I[t + 1], c = I[t + 2], ab = cut(a, b), bc = cut(b, c), ca = cut(c, a); const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!n) { out.push(a, b, c); continue; }
      if (n === 3) { out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); continue; }
      while (n === 1 ? ab < 0 : ca >= 0) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab]; // (turned until the one cut edge is a-b, or the whole one c-a)
      if (n === 1) out.push(a, ab, c, ab, b, c); else out.push(ab, b, bc, a, ab, bc, a, bc, c);
    }
    I = out;
  }
  return I;
}

/** Several sculptures as one thing to draw. */
export function join(geos) {
  const out = new THREE.BufferGeometry(), n = geos.reduce((a, g) => a + g.attributes.position.count, 0), ni = geos.reduce((a, g) => a + g.index.count, 0);
  for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aKind', 1]]) {
    const v = new Float32Array(n * size); let o = 0; for (const g of geos) { v.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(v, size));
  }
  const I = new Uint32Array(ni); let o = 0, at = 0; for (const g of geos) { const a = g.index.array; for (let i = 0; i < a.length; i++) I[o + i] = a[i] + at; o += a.length; at += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
/**
 * A strap lying on a sculpture: a flat band along the points `pts`, moved onto the surface of `f` all across its width. `o.w`: half its
 * width (a number, or a function of how far along it is, 0..1); `o.t`: how far it stands out; `o.color`, `o.kind` as a layer's.
 * (As a layer of the sculpture a strap is thinner than the cells it is meshed in, and its edges come out torn.)
 */
export function ribbon(f, pts, o) {
  const seg = o.seg || 40, w = typeof o.w === 'function' ? o.w : () => o.w, t = o.t || 0.01, e = 0.004;
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal'), P = curve.getSpacedPoints(seg);
  const slope = (v, g) => g.set(f(v.x + e, v.y, v.z) - f(v.x - e, v.y, v.z), f(v.x, v.y + e, v.z) - f(v.x, v.y - e, v.z), f(v.x, v.y, v.z + e) - f(v.x, v.y, v.z - e)).normalize();
  const onto = (v, g) => { for (let i = 0; i < 6; i++) v.addScaledVector(slope(v, g), -f(v.x, v.y, v.z)); return slope(v, g); };
  const g = new THREE.Vector3(), q = new THREE.Vector3(), along = new THREE.Vector3(), side = new THREE.Vector3(), section = [[-1, -0.6], [-1, 0.6], [-0.84, 1], [0, 1.05], [0.84, 1], [1, 0.6], [1, -0.6]], n = section.length;
  P.forEach((p) => onto(p, g));
  const pos = [], I = [];
  for (let i = 0; i <= seg; i++) {
    along.subVectors(P[Math.min(seg, i + 1)], P[Math.max(0, i - 1)]).normalize(); side.crossVectors(along, slope(P[i], g)).normalize();
    for (const [s, up] of section) { q.copy(P[i]).addScaledVector(side, s * w(i / seg)); onto(q, g); q.addScaledVector(g, up * t); pos.push(q.x, q.y, q.z); }
    if (i) for (let j = 0; j < n - 1; j++) { const a = (i - 1) * n + j, b = i * n + j; I.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const geo = new THREE.BufferGeometry(), c = new THREE.Color(o.color), m = pos.length / 3;
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: m }, () => [c.r, c.g, c.b]).flat(), 3)); geo.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(m).fill(o.kind === undefined ? 1 : o.kind), 1));
  return geo;
}
/** A sculpture's mirror image: the other arm, the other leg. */
export function flipped(geo) {
  const g = geo.clone();
  for (const name of ['position', 'normal']) { const v = g.attributes[name].array; for (let i = 0; i < v.length; i += 3) v[i] = -v[i]; }
  const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// ───────────── two forms of one mesh ─────────────
/**
 * A lighter list of triangles over a sculpture's own points, for its shadow and for when it is small on the screen. The points are gathered
 * into cells `k` times as long as its edges (those facing another way apart, or a thin edge would be pinched flat, and those of another
 * colour, or a painted stripe would break up); a cell keeps one of them, and a triangle left without three corners goes. Where two colours
 * meet both keep the same point, or a crack would open; where three meet, and in patches and pieces too small to spare any (a zip pull, a
 * lace), all are kept.
 */
export function lighter(geo, k = 2) {
  const how = `lighter ${geo.attributes.position.count} ${geo.index.count} ${k}`, had = known(how); if (had) return had;
  const few = lightened(geo, k); note(how, () => new Uint32Array(few)); return few;
}
function lightened(geo, k) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, C = geo.attributes.color.array, I = geo.index.array, n = P.length / 3, T = I.length, PIECE = 500, PATCH = 260; // (triangles)
  // the places: points of different colours that lie at one place are one place
  const place = new Int32Array(n).fill(-1), at = [], next = new Int32Array(n).fill(-1), seen = new Map(), q = (v) => Math.round(v * 5e4) + 65536;
  for (let t = 0; t < T; t++) {
    const v = I[t]; if (place[v] >= 0) continue;
    const key = (q(P[v * 3]) * 131072 + q(P[v * 3 + 1])) * 131072 + q(P[v * 3 + 2]); let p = seen.get(key);
    if (p === undefined) { seen.set(key, p = at.length); at.push(v); } else { next[v] = at[p]; at[p] = v; }
    place[v] = p;
  }
  // what hangs together: pieces (by place), and in them patches of one colour (by point)
  const sets = (m) => { const up = new Int32Array(m); for (let i = 0; i < m; i++) up[i] = i; const find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; return { find, tie: (a, b) => { up[find(b)] = find(a); } }; };
  const piece = sets(at.length), patch = sets(n);
  for (let t = 0; t < T; t += 3) for (let j = 1; j < 3; j++) { patch.tie(I[t], I[t + j]); piece.tie(place[I[t]], place[I[t + j]]); }
  const inPatch = new Int32Array(n), inPiece = new Int32Array(at.length), edges = new Float64Array(at.length);
  for (let t = 0; t < T; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, s = piece.find(place[I[t]]); inPatch[patch.find(I[t])]++; inPiece[s]++; edges[s] += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); }
  const cells = new Map(), groups = [];
  for (let p = 0; p < at.length; p++) {
    const s = piece.find(p); if (inPiece[s] < PIECE) continue;
    let few = false; for (let v = at[p]; v >= 0; v = next[v]) if (inPatch[patch.find(v)] < PATCH) few = true; if (few) continue;
    const v = at[p] * 3, c = inPiece[s] / (k * edges[s]), key = ((s * 512 + Math.floor(P[v] * c + 256)) * 512 + Math.floor(P[v + 1] * c + 256)) * 512 + Math.floor(P[v + 2] * c + 256);
    let L = cells.get(key); if (!L) cells.set(key, L = []);
    let g = L.find(({ v: e }) => N[e] * N[v] + N[e + 1] * N[v + 1] + N[e + 2] * N[v + 2] > 0.25 && abs(C[e] - C[v]) + abs(C[e + 1] - C[v + 1]) + abs(C[e + 2] - C[v + 2]) < 0.4); if (!g) { g = { v, places: [] }; L.push(g); groups.push(g); }
    g.places.push(p);
  }
  // which point each goes to: the one nearest the middle of its group, in its own colour
  const to = new Int32Array(n); for (let v = 0; v < n; v++) to[v] = v;
  const middle = (list) => {
    let x = 0, y = 0, z = 0, best = -1, bd = Infinity; const m = list.length;
    for (const p of list) { const v = at[p] * 3; x += P[v] / m; y += P[v + 1] / m; z += P[v + 2] / m; }
    for (const p of list) { const v = at[p] * 3, d = (P[v] - x) ** 2 + (P[v + 1] - y) ** 2 + (P[v + 2] - z) ** 2; if (d < bd) { bd = d; best = p; } }
    return best;
  };
  const send = (list, r) => { for (const p of list) for (let v = at[p]; v >= 0; v = next[v]) { const f = patch.find(v); for (let w = at[r]; w >= 0; w = next[w]) if (patch.find(w) === f) { to[v] = w; break; } } };
  for (const g of groups) {
    const colours = new Set(), border = []; for (const p of g.places) { for (let v = at[p]; v >= 0; v = next[v]) colours.add(patch.find(v)); if (next[at[p]] >= 0) border.push(p); }
    if (colours.size === 1) send(g.places, middle(g.places));
    else if (colours.size === 2 && border.length) send(g.places, middle(border));
    else for (const f of colours) { const own = g.places.filter((p) => next[at[p]] < 0 && patch.find(at[p]) === f); if (own.length) send(own, middle(own)); }
  }
  const out = []; for (let t = 0; t < T; t += 3) { const a = to[I[t]], b = to[I[t + 1]], c = to[I[t + 2]]; if (place[a] !== place[b] && place[b] !== place[c] && place[c] !== place[a]) out.push(a, b, c); }
  return out;
}
/** `full`: how many pixels a metre of a figure must take on the screen for its full form (the graphics level sets it: main.js). */
export const forms = { full: 110 };
const eye = new THREE.Vector3(), here = new THREE.Vector3(), screen = new THREE.Vector2();
/**
 * Give a mesh its lighter form as well (`few`: triangles over the same points, if it knows them itself). Both lie one after the other in one
 * list, and which part is drawn is set just before each draw, so changing over costs nothing. The shadow map always takes the lighter one: a
 * draw into it asks nobody. (Nothing for a mesh too small to be worth it.)
 */
export function twoForms(mesh, few = null) {
  const g = mesh.geometry, I = g.index ? g.index.array : []; if (I.length < 1500) return;
  const light = few || lighter(g), all = new Uint32Array(I.length + light.length), full = { start: 0, count: I.length }, less = { start: I.length, count: light.length };
  all.set(I); all.set(light, I.length); g.setIndex(new THREE.BufferAttribute(all, 1)); g.drawRange = less;
  let near = false;
  mesh.onBeforeRender = (r, _s, cam) => {
    const px = r.getDrawingBufferSize(screen).y * cam.projectionMatrix.elements[5] / 2 / Math.max(0.01, eye.setFromMatrixPosition(cam.matrixWorld).distanceTo(here.setFromMatrixPosition(mesh.matrixWorld)));
    near = px > forms.full * (near ? 0.9 : 1); g.drawRange = near ? full : less; // (once near, near a little longer: no flicker at the change)
  };
  mesh.onAfterRender = () => { g.drawRange = less; };
}

/**
 * Clean edges between colours: a triangle whose corners belong to two layers is cut along the line
 * where the two layers meet (found on its edges, then laid on the surface), each side taking its own
 * colour, so a sleeve ends at its cuff on a clean line instead of fading into it across a triangle.
 * (Corners of three layers, where a jacket's edge meets its hem: first cut in three from its middle, so each piece has two layers
 * to part. Taking one corner's colour for all of it left specks there.)
 * A point is made once for each colour that meets there, and shared by all its triangles: made anew for every triangle, a figure had
 * five times the points, each worked out again for the picture and for the shadow.
 */
function crispColours({ f, fs, colors, kinds, pos, nor, lab, I, h }) {
  const P = [], N = [], Cc = [], K = [], out = [], C = new THREE.Color(), e = h * 0.5;
  const nearest = (x, y, z) => { let best = 0, bd = Infinity; for (let i = 0; i < fs.length; i++) { const d = fs[i](x, y, z); if (d < bd) { bd = d; best = i; } } return best; };
  const mixed = (a, b, c) => lab[a] !== lab[b] && lab[b] !== lab[c] && lab[a] !== lab[c];
  for (let t = 0, n = I.length, own = false; t < n; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2]; if (!mixed(a, b, c)) continue;
    if (!own) { pos = Array.from(pos); nor = Array.from(nor); lab = Array.from(lab); I = I.slice(); own = true; }
    const m = lab.length, q = [0, 1, 2].map((j) => (pos[a * 3 + j] + pos[b * 3 + j] + pos[c * 3 + j]) / 3), g = [0, 1, 2].map((j) => nor[a * 3 + j] + nor[b * 3 + j] + nor[c * 3 + j]), l = Math.hypot(...g) || 1;
    pos.push(...q); nor.push(g[0] / l, g[1] / l, g[2] / l); lab.push(nearest(...q));
    I[t + 2] = m; I.push(b, c, m, c, a, m);
  }
  const colourOf = (L, x, y, z) => { const c = colors[L]; if (typeof c === 'function') C.set(c(x, y, z)); else C.copy(c); return C; };
  const put = (x, y, z, nx, ny, nz, L) => { P.push(x, y, z); N.push(nx, ny, nz); const c = colourOf(L, x, y, z); Cc.push(c.r, c.g, c.b); return K.push(kinds[L]) - 1; };
  const made = new Map(), cuts = new Map(), many = lab.length;
  const corner = (i, L) => { const key = i * fs.length + L; let n = made.get(key); if (n === undefined) made.set(key, n = put(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], L)); out.push(n); };
  // the point on edge i->j where layers A and B are equally near, laid on the surface: [x, y, z, nx, ny, nz]
  const meet = (i, j, A, B) => {
    const ax = pos[i * 3], ay = pos[i * 3 + 1], az = pos[i * 3 + 2], bx = pos[j * 3], by = pos[j * 3 + 1], bz = pos[j * 3 + 2];
    let lo = 0, hi = 1;
    for (let it = 0; it < 7; it++) {
      const t = (lo + hi) / 2, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (fs[A](x, y, z) - fs[B](x, y, z) < 0) lo = t; else hi = t; // (A nearer at i's end)
    }
    const t = (lo + hi) / 2;
    let x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t, gx = 0, gy = 1, gz = 0;
    for (let it = 0; it < 3; it++) {
      gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
      if (it === 2) break;
      const d = Math.max(-h, Math.min(h, f(x, y, z))); x -= gx * d; y -= gy * d; z -= gz * d;
    }
    return [x, y, z, gx, gy, gz];
  };
  const border = (i, j, A, B) => { const key = i < j ? i * many + j : j * many + i; let c = cuts.get(key); if (!c) cuts.set(key, c = { q: meet(i, j, A, B), n: {} }); return c; }; // (an edge is cut once for both its triangles)
  const at = (c, L) => { if (c.n[L] === undefined) c.n[L] = put(...c.q, L); out.push(c.n[L]); };
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]], L = [lab[v[0]], lab[v[1]], lab[v[2]]];
    if (L[0] === L[1] && L[1] === L[2]) { for (let k = 0; k < 3; k++) corner(v[k], L[k]); continue; }
    if (L[0] !== L[1] && L[1] !== L[2] && L[0] !== L[2]) { const j = v.map((i) => i * 3), mid = nearest(...[0, 1, 2].map((q) => (pos[j[0] + q] + pos[j[1] + q] + pos[j[2] + q]) / 3)); for (let k = 0; k < 3; k++) corner(v[k], mid); continue; }
    // the odd corner first, keeping the triangle's turn
    const o = L[0] !== L[1] && L[0] !== L[2] ? 0 : L[1] !== L[0] && L[1] !== L[2] ? 1 : 2;
    const vo = v[o], va = v[(o + 1) % 3], vb = v[(o + 2) % 3], B = lab[vo], A = lab[va];
    const p1 = border(va, vo, A, B), p2 = border(vb, vo, A, B);
    corner(vo, B); at(p1, B); at(p2, B);
    at(p1, A); corner(va, A); corner(vb, A);
    at(p1, A); corner(vb, A); at(p2, A);
  }
  return meshOf([P, N, Cc, K].map((v) => new Float32Array(v)), new Uint32Array(out));
}

/**
 * Shade the creases into a sculpture's colours: a vertex is darkened by how much surface crowds in
 * front of it (the field, sampled a little way out along the normal, is nearer than open air would
 * be), so folds, the seam under a collar or a pocket's edge are darker without any light. `amt`: how dark.
 */
function creases(geo, f, amt = 0) {
  if (!(amt > 0)) return geo;
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, C = geo.attributes.color.array, S = [0.012, 0.03, 0.06];
  for (let q = 0; q < P.length; q += 3) {
    let a = 0;
    for (let i = 0; i < 3; i++) a += min(1, max(0, f(P[q] + N[q] * S[i], P[q + 1] + N[q + 1] * S[i], P[q + 2] + N[q + 2] * S[i]) / S[i]));
    const m = 1 - amt * (1 - a / 3);
    C[q] *= m; C[q + 1] *= m; C[q + 2] *= m;
  }
  return geo;
}
