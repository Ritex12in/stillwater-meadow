// Trees grown from code instead of loaded from model files. Each one is a branching skeleton
// (tapering tubes for the wood) with leaf cards at the twig ends; the cards carry an atlas of
// leaf clusters painted on a canvas at load. The output keeps the loaded kit's contract, so
// placement, wind, seasons, far versions and impostors all work unchanged:
//   models[name] = { <Family>_Bark: geometry, <Family>_Leaves: geometry }
//   indexed; every leaf card and every branch is its own connected piece (far trees thin by piece);
//   leaf atlases are grey with alpha (each tree's colour comes from the seasons, per instance);
//   leaf vertex colours carry the shade inside the crown, leaf normals point out of the crown.
// Each tree draws from its own seeded stream, so nothing here touches the world's layout.
import * as THREE from 'three';
import { TAU, lerp, clamp, smooth, mulberry32 } from '../core/math.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// ───────────── geometry ─────────────
export class Mesh {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  vert(p, n, u, v, c) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(c, c, c);
    return this.p.length / 3 - 1;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

/** A unit vector at angle `a` round the plane square to `d`. */
function perp(d, a, out = V()) {
  const u = Math.abs(d.y) < 0.9 ? UP : V(1, 0, 0);
  const x = V().crossVectors(d, u).normalize(), y = V().crossVectors(d, x);
  return out.copy(x).multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
}

/** A tapering tube along `pts`; u goes round (`wrap` times), v runs along at `vPerM` per metre. */
export function tube(m, pts, radii, sides, shade, wrap, vPerM) {
  const n = pts.length, T = V(), N = V(0.31, 0.2, 0.93), B = V(), dir = V(), pos = V();
  const base = m.p.length / 3;
  let along = 0;
  for (let i = 0; i < n; i++) {
    T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) perp(T, 0, N); N.normalize();   // carried along, so the bark doesn't twist
    B.crossVectors(T, N);
    if (i > 0) along += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU;
      dir.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      pos.copy(pts[i]).addScaledVector(dir, radii[i]);
      m.vert(pos, dir, (j / sides) * wrap, along * vPerM, shade(pts[i], i / (n - 1)));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * (sides + 1) + j, b = a + sides + 1;
    m.i.push(a, a + 1, b, b, a + 1, b + 1); // wound so the outside is the front face
  }
}

// ───────────── the skeleton ─────────────
/**
 * Grow a tree: a trunk, optional limbs where it forks, and side branches down to `P.depth`.
 * Returns the branches (as polylines with radii) and the twig sites where leaves go.
 * With `P.bow` the limbs leave the trunk along it and bow outward, and all wood runs out to a point: for a crown one sees into.
 */
export function grow(r, P) {
  const branches = [], sites = [];
  const thick = (t, depth) => (!P.bow ? 1 - P.taper * t : depth === 0 && P.limbs ? (t === 1 ? 0.06 : t > 0.8 ? 0.7 : 1 - 0.2 * t) : depth === 0 ? 1 - P.taper * t : (1 - P.taper * t) * (1 - 0.9 * smooth(0.4, 1, t)));
  function branch(p0, d0, len, rad, depth, aim) {
    const n = P.bow ? Math.max(depth > 2 ? 2 : 3, Math.round(len / (P.step * (depth > 1 ? 1.4 : depth ? 1.15 : 1)))) : Math.max(3, Math.round(len / P.step)), pts = [p0.clone()], radii = [aim ? rad * 0.12 : rad], d = d0.clone();
    let p = p0.clone(), leafy = false;
    const w = P.wiggle[depth], rise = P.rise[depth];
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (aim && i < 7) d.lerp(aim, i < 2 ? 0.12 : 0.36); // (a limb starts inside the trunk and comes out of it as a ridge)
      d.x += (r() - 0.5) * w; d.z += (r() - 0.5) * w; d.y += rise + (r() - 0.5) * w * 0.4; d.normalize();
      p = p.clone().addScaledVector(d, len / n);
      pts.push(p); radii.push(rad * thick(t, depth) * (aim && i === 1 ? 0.92 : 1));
      if (depth < P.depth && t >= P.sideFrom[depth] && t < 0.96 && r() < P.side[depth] && !(P.clear && depth && p.y < P.clear - 0.5)) {
        const sd = perp(d, r() * TAU), ang = P.sideAngle[depth] * (0.8 + 0.4 * r());
        const cd = d.clone().multiplyScalar(Math.cos(ang)).addScaledVector(sd, Math.sin(ang)).normalize();
        if (depth === 0) cd.y = Math.max(cd.y, P.minRise); cd.normalize();
        leafy = branch(p, cd, len * P.sideLen[depth] * (1 - P.shorten * t) * (0.8 + 0.4 * r()), radii[i] * (P.bow && depth > 1 ? 0.56 : 0.62), depth + 1) || leafy;
      }
      if ((depth >= P.leafDepth && t > P.leafFrom) || (depth === 0 && P.topLeaves && t > P.topLeaves)) sites.push({ p: p.clone(), d: d.clone(), depth, t });
    }
    if (depth === 0 && P.limbs) {
      const a0 = r() * TAU;
      for (let k = 0; k < P.limbs; k++) {
        const az = a0 + (k / P.limbs) * TAU + (r() - 0.5) * 0.6, ang = P.limbAngle * (0.8 + 0.4 * r());
        const cd = UP.clone().multiplyScalar(Math.cos(ang)).addScaledVector(perp(UP, az), Math.sin(ang)).normalize();
        if (P.bow) { const lead = P.lead !== false && k === P.limbs - 1, to = lead ? V().copy(UP).addScaledVector(cd, 0.22).normalize() : cd; // the last one goes on upward and fills the middle
          branch(V().copy(pts[n - 2]).addScaledVector(perp(UP, az), rad * (lead ? 0.1 : 0.42)), V().copy(d).addScaledVector(to, 0.25).normalize(), P.limbLen * (0.8 + 0.35 * r()) * (lead ? 0.86 : 1), rad * (P.limbR || 0.55), 1, to); }
        else branch(p, cd, P.limbLen * (0.8 + 0.35 * r()), rad * (1 - P.taper) * 1.25, 1);
      }
    }
    if (depth >= P.leafDepth - 1) sites.push({ p: p.clone(), d: d.clone(), depth, end: true });
    leafy = leafy || !P.clear || depth < 2 || p.y > P.clear; // (one that ends lower than the crown begins would be a bare hand under it)
    if (leafy) branches.push({ pts, radii, depth });
    return leafy;
  }
  const lean = V((r() - 0.5) * P.lean, 1, (r() - 0.5) * P.lean).normalize();
  branch(V(0, -0.3, 0), lean, P.trunk, P.radius, 0);
  if (P.press) { // (a flat-topped crown: all that stands higher than `press[0]` m is pressed toward it, wood and leaves alike)
    const [y0, k] = P.press, all = new Set(); for (const b of branches) b.pts.forEach((p) => all.add(p)); for (const s of sites) all.add(s.p);
    for (const p of all) if (p.y > y0) p.y = y0 + (p.y - y0) * k;
  }
  return { branches, sites };
}

// ───────────── leaves ─────────────
/**
 * Leaf cards at the twig sites: each card's foot sits at its twig and it reaches outward and up,
 * tilted toward the sky. Its normals point out of the crown (so the crown lights as one soft
 * mass) and its vertex colour is the shade from the cards above it.
 */
function crown(r, P, sites) {
  // leaf clusters ("blobs") at the branch ends, each a rounded mass of cards laid over its surface
  // and facing out of it: the crown reads as a few soft, rounded masses rather than loose cards
  const ends = sites.filter((s) => s.end), rest = sites.filter((s) => !s.end);
  for (const l of [ends, rest]) for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
  const seeds = sites.filter((s) => s.keep).concat(ends.concat(rest).filter((s) => !s.keep)).slice(0, P.blobs);
  const centre = V(); seeds.forEach((s) => centre.add(s.p)); centre.divideScalar(Math.max(1, seeds.length));
  let R = 0.1; seeds.forEach((s) => { R = Math.max(R, s.p.distanceTo(centre)); });
  const quads = [], dir = V();
  let y0 = Infinity, y1 = -Infinity; seeds.forEach((s) => { y0 = Math.min(y0, s.p.y); y1 = Math.max(y1, s.p.y); });
  for (const s of seeds) {
    const up = P.coneBlobs ? clamp((s.p.y - y0) / Math.max(0.1, y1 - y0), 0, 1) : 0;
    const rb = P.blob * (0.75 + 0.5 * r()) * (P.coneBlobs ? lerp(1.2, 0.55, up) : 1);
    const bc = V().copy(s.p).addScaledVector(V().subVectors(s.p, centre).normalize(), rb * 0.35);
    const n = Math.round(P.perBlob * (rb / P.blob) ** 2);
    for (let k = 0; k < n; k++) {
      // spread evenly over the sphere (golden spiral), jittered; fewer underneath
      const y = 1 - 2 * (k + 0.5) / n, rr = Math.sqrt(1 - y * y), th = k * 2.39996 + r() * 0.6;
      dir.set(Math.cos(th) * rr, y, Math.sin(th) * rr).normalize();
      if (dir.y < -0.55 && r() < 0.6) continue;
      const mid = V().copy(bc).addScaledVector(P.flat ? V(dir.x, dir.y * P.flat, dir.z) : dir, rb * (0.72 + 0.2 * r())); // (`flat`: the mass pressed to a pad, world/proctrees.js blossomBonsai)
      const nrm = V().copy(dir).addScaledVector(V(r() - 0.5, r() - 0.5, r() - 0.5), P.scatter).normalize();
      const along = perp(nrm, r() * TAU), side = V().crossVectors(along, nrm).normalize();
      const L = P.leaf * (0.8 + 0.4 * r()), W = L * (0.9 + 0.2 * r());
      quads.push({ foot: V().copy(mid).addScaledVector(along, -L * 0.5), along, side, L, W, droop: 0, cell: Math.floor(r() * 4), mid, bc });
    }
  }
  // shade inside the crown: how much leaf hangs above each card, and how deep in it sits
  quads.forEach((q) => {
    let over = 0;
    for (const o of quads) { const dy = o.mid.y - q.mid.y; if (dy > 0.5 && Math.hypot(o.mid.x - q.mid.x, o.mid.z - q.mid.z) < 0.5 + dy * 0.25) over++; }
    const depth = q.mid.distanceTo(centre) / R;
    q.shade = clamp((0.62 + 0.38 / (1 + 0.06 * over)) * lerp(0.82, 1.06, clamp(depth, 0, 1)), 0.55, 1);
  });
  const m = new Mesh(), c = V(), n = V();
  const soft = (p, bc) => n.subVectors(p, bc).normalize().multiplyScalar(0.65).add(V().subVectors(p, centre).normalize().multiplyScalar(0.35)).add(V(0, 0.35, 0)).normalize();
  for (const q of quads) {
    const cx = (q.cell % 2) * 0.5, cy = Math.floor(q.cell / 2) * 0.5, hw = q.W / 2;
    const corners = [[-hw, 0, cx, cy + 0.5], [hw, 0, cx + 0.5, cy + 0.5], [hw, q.L, cx + 0.5, cy], [-hw, q.L, cx, cy]];
    const ids = corners.map(([x, y, u, v]) => {
      c.copy(q.foot).addScaledVector(q.side, x).addScaledVector(q.along, y);
      if (y > 0) c.y -= q.droop;
      return m.vert(c, soft(c, q.bc), u, v, q.shade);
    });
    // wind the card so its front face looks out of the crown, the way its normals do: seen from
    // behind, a double-sided card turns its normals round, and an inward one would light it dark
    const face = V().crossVectors(q.side, q.along), outward = V().subVectors(q.mid, q.bc).dot(face) >= 0;
    if (outward) m.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    else m.i.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
  }
  return m.geometry();
}

/**
 * An open crown: sprays of leaves on the twigs themselves, each with its foot on its twig, fanned out
 * from it and hanging a little, so the wood shows and the sky comes through between them. A spray keeps something
 * of its own slope to the light: one is bright, the next in shade; and one is a little yellower than the next.
 * `fan`: how many sprays at the end of a twig (two fewer at a place along one: `along`, the share of those that have any);
 * `leaf`: a spray's length (m), `wide` its breadth as a share of it; `hang`: how much it points down (3: straight down);
 * `tip`: how much its face is tilted at random; `out`, `follow`: how much it points away from the crown's middle, and along
 * its twig; `clear`: no leaves lower than this (m); `fold`: how much its two halves are bent.
 */
export function openCrown(r, P, sites) {
  const { along: SHARE = 0.5, wide = 0.92, hang = 0.12, tip = 1.5, out: OUT = 0.7, follow = 0.45, fold = 0.24, hue: HUE = 0.16 } = P;
  const pool = sites.filter((s) => s.end).concat(sites.filter((s) => !s.end && (s.depth > 1 || s.t > 0.72) && r() < SHARE)).filter((s) => s.p.y > (P.clear || 0)), quads = [], centre = V();
  pool.forEach((s) => centre.add(s.p)); centre.divideScalar(Math.max(1, pool.length));
  let R = 0.1; pool.forEach((s) => { R = Math.max(R, s.p.distanceTo(centre)); });
  for (const s of pool) {
    const out = V().subVectors(s.p, centre); out.y *= 0.3; out.normalize();
    const n = s.end ? P.fan : Math.max(1, P.fan - 2), a0 = r() * TAU;
    for (let k = 0; k < n; k++) {
      const az = a0 + (k / n) * TAU + (r() - 0.5) * 0.7;
      const along = V(Math.cos(az), (r() - 0.5) * 0.75 - hang, Math.sin(az)).addScaledVector(out, OUT).addScaledVector(s.d, follow).normalize();
      const nrm = V((r() - 0.5) * tip, 1, (r() - 0.5) * tip); nrm.addScaledVector(along, -nrm.dot(along)).normalize();
      const side = V().crossVectors(along, nrm).normalize(), L = P.leaf * (0.75 + 0.5 * r()), W = L * wide;
      quads.push({ foot: s.p, along, side, nrm, L, W, cell: Math.floor(r() * 4), mid: V().copy(s.p).addScaledVector(along, L * 0.5), hue: r() - 0.5 });
    }
  }
  quads.forEach((q) => {
    let over = 0; for (const o of quads) { const dy = o.mid.y - q.mid.y; if (dy > 0.35 && Math.hypot(o.mid.x - q.mid.x, o.mid.z - q.mid.z) < 0.45 + dy * 0.25) over++; }
    q.shade = clamp((0.62 + 0.42 / (1 + 0.08 * over)) * lerp(0.84, 1.06, clamp(q.mid.distanceTo(centre) / R, 0, 1)) * (0.92 + 0.16 * r()), 0.56, 1.08);
  });
  const m = new Mesh(), c = V(), n = V(), o = V();
  for (const q of quads) {
    const cx = (q.cell % 2) * 0.5, cy = Math.floor(q.cell / 2) * 0.5, hw = q.W / 2, h = q.hue * HUE + (q.shade - 0.75) * 0.16;
    // two halves, bent along the middle twig
    const row = [0, 1].map((t) => [-1, 0, 1].map((x) => {
      c.copy(q.foot).addScaledVector(q.side, x * hw).addScaledVector(q.along, t * q.L).addScaledVector(q.nrm, Math.abs(x) * hw * fold);
      n.copy(o.subVectors(c, centre).normalize()).multiplyScalar(0.85).addScaledVector(q.nrm, 0.4).addScaledVector(q.side, -x * 0.22); n.y += 0.1; n.normalize();
      const at = m.vert(c, n, cx + (x + 1) * 0.25, cy + 0.5 * (1 - t), 1), s = q.shade * (0.88 + 0.12 * t);
      m.c[at * 3] = s * (1 + h); m.c[at * 3 + 1] = s * (1 + h * 0.25); m.c[at * 3 + 2] = s * (1 - h);
      return at;
    }));
    for (let j = 0; j < 2; j++) m.i.push(row[0][j], row[0][j + 1], row[1][j + 1], row[0][j], row[1][j + 1], row[1][j]);
  }
  return m.geometry();
}

// ───────────── painted textures ─────────────
/** A picture of `w` by `h` painted points, four numbers each (`again`: it goes on beyond its edges). */
export function pixels(data, w, h, again = false) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; if (again) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4; t.flipY = false; t.needsUpdate = true;
  return t;
}
/** A canvas painted by `draw`, turned into a texture whose empty texels carry leaf grey (no dark mip fringes). */
export function leafAtlas(size, draw, bleed = [196, 196, 196], toGrey = false) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const x = cv.getContext('2d', { willReadFrequently: true });
  draw(x, size);
  const img = x.getImageData(0, 0, size, size), d = img.data;
  if (toGrey) for (let i = 0; i < d.length; i += 4) { const l = Math.min(255, 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2] + 40); d[i] = d[i + 1] = d[i + 2] = l; }
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 10) { d[i] = bleed[0]; d[i + 1] = bleed[1]; d[i + 2] = bleed[2]; d[i + 3] = 0; }
  return pixels(new Uint8Array(d.buffer), size, size);
}
/** Bark, painted by `draw`. */
export function barkTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d', { willReadFrequently: true }); draw(x, w, h);
  return pixels(new Uint8Array(x.getImageData(0, 0, w, h).data.buffer), w, h, true);
}
const grey = (v) => { const k = clamp(Math.round(v), 0, 255); return `rgb(${k},${k},${k})`; };

/** One leaf, drawn pointing up the canvas from its stalk at (0, 0), `len` long. */
export const LEAF = {
  // a broad leaf with five pointed lobes
  palm(x, len) {
    const lobes = [[0, 1, 0.34], [0.95, 0.82, 0.3], [-0.95, 0.82, 0.3], [1.85, 0.5, 0.24], [-1.85, 0.5, 0.24]];
    x.beginPath();
    lobes.forEach(([a, l, w]) => {
      const tip = [Math.sin(a) * len * l, -Math.cos(a) * len * l], sa = Math.sin(a + 1.5708), ca = -Math.cos(a + 1.5708);
      x.moveTo(0, 0);
      x.quadraticCurveTo(tip[0] * 0.5 + sa * len * w, tip[1] * 0.5 + ca * len * w, tip[0], tip[1]);
      x.quadraticCurveTo(tip[0] * 0.5 - sa * len * w, tip[1] * 0.5 - ca * len * w, 0, 0);
    });
    x.fill();
  },
  // a pointed oval
  oval(x, len, wide = 0.42) {
    x.beginPath(); x.moveTo(0, 0);
    x.bezierCurveTo(len * wide, -len * 0.2, len * wide * 0.8, -len * 0.75, 0, -len);
    x.bezierCurveTo(-len * wide * 0.8, -len * 0.75, -len * wide, -len * 0.2, 0, 0);
    x.fill();
  },
};

/**
 * A cluster of leaves in one atlas cell: a twig up the middle with side twigs, leaves at every node,
 * lighter toward the top and the rim of the cluster. The cell's bottom edge is the twig's foot.
 */
export function cluster(x, ox, oy, S, r, o) {
  const twig = (a, b, wdt) => { if (!o.twigs) return; x.strokeStyle = grey(120); x.lineWidth = wdt; x.lineCap = 'round'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
  const leaves = [];
  const bend = (r() - 0.5) * 0.25, spine = (t) => [ox + S * (0.5 + bend * Math.sin(t * 2.5)), oy + S * (0.98 - 0.86 * t)];
  let prev = spine(0);
  for (let i = 1; i <= 16; i++) { const p = spine(i / 16); twig(prev, p, S * (0.02 - 0.012 * i / 16)); prev = p; }
  for (let i = 0; i < o.nodes; i++) {
    const t = 0.12 + 0.88 * (i / (o.nodes - 1)), p = spine(t), sd = i % 2 ? 1 : -1;
    const a = sd * (0.7 + 0.5 * r()) + bend, L = S * o.reach * (1 - 0.45 * t) * (0.7 + 0.5 * r());
    let pp = p;
    for (let k = 1; k <= 4; k++) {
      const e = [p[0] + Math.sin(a) * L * (k / 4), p[1] - Math.cos(a) * L * (k / 4)];
      twig(pp, e, S * 0.008); pp = e;
      leaves.push([e[0], e[1], a + 0.9 + r() * 0.5], [e[0], e[1], a - 0.9 - r() * 0.5]);
      if (k === 4) leaves.push([e[0], e[1], a]);
    }
    leaves.push([p[0], p[1], sd * (0.9 + 0.5 * r())]);
  }
  leaves.push([...spine(1), (r() - 0.5) * 0.4]);
  // fill in: more leaves inside the spray's teardrop outline, so the cell reads as a leafy mass
  for (let i = 0; i < o.fill; i++) {
    const t = Math.pow(r(), 0.8), sp = spine(t), half = S * o.reach * 1.05 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (1 - 0.35 * t);
    leaves.push([sp[0] + (r() * 2 - 1) * half, sp[1] + (r() - 0.5) * S * 0.06, (r() - 0.5) * 2.6]);
  }
  for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = leaves[i]; leaves[i] = leaves[j]; leaves[j] = t; }
  for (const [lx, ly, a] of leaves) {
    const len = S * o.size * (0.8 + 0.45 * r());
    const rim = Math.hypot((lx - ox) / S - 0.5, (ly - oy) / S - 0.55) * 2, high = 1 - (ly - oy) / S;
    const v = 170 + 70 * r() + 16 * rim + 12 * high;
    x.save(); x.translate(clamp(lx, ox + len, ox + S - len), clamp(ly, oy + len, oy + S - 2)); x.rotate(a);
    const g = x.createLinearGradient(0, 0, 0, -len); g.addColorStop(0, grey(v * 0.82)); g.addColorStop(1, grey(v));
    x.fillStyle = g;
    LEAF[o.shape](x, len, o.wide);
    x.strokeStyle = grey(v * 0.8); x.lineWidth = Math.max(1, len * 0.05); x.stroke();                    // a darker rim keeps the leaves apart
    x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * 0.75); x.stroke();
    x.restore();
  }
}

/**
 * An open spray in one atlas cell: a bowed twig, side twigs in turn, and leaves in turn along each, with air between them. Every leaf has its own size, and hangs turned its own way
 * (a leaf turned from you is narrow): in rows of equal pairs it was a fern.
 */
function feather(x, ox, oy, S, r, o) {
  const bow = (r() - 0.5) * 0.34, at = (t) => [ox + S * (0.5 + bow * t * t), oy + S * (0.985 - 0.66 * t)], leaves = [];
  const line = (pts, w) => { x.strokeStyle = grey(92); x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke(); };
  const leaf = (px, py, a, len, v, turned) => {
    x.save(); x.translate(clamp(px, ox + 4, ox + S - 4), clamp(py, oy + 4, oy + S - 1)); x.rotate(a); x.scale(turned, 1);
    const g = x.createLinearGradient(-len * o.wide * 0.6, 0, len * o.wide * 0.6, -len); g.addColorStop(0, grey(v * 0.7)); g.addColorStop(0.55, grey(v * 0.94)); g.addColorStop(1, grey(v * 1.06)); x.fillStyle = g; LEAF.oval(x, len, o.wide);
    x.strokeStyle = grey(v * 0.62); x.lineWidth = Math.max(0.8, S * 0.0026); x.stroke();                                                                       // (a darker rim keeps them apart)
    x.strokeStyle = grey(v * 0.74); x.lineWidth = Math.max(1, len * 0.04); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * 0.85); x.stroke(); x.restore();
  };
  const twig = (p, a, L, n, v) => {
    const bend = (r() - 0.5) * 0.5, pts = [p]; let h = a, q = p;
    for (let i = 1; i <= n; i++) {
      h = a + bend * (i / n); q = [q[0] + (Math.sin(h) * L) / n, q[1] - (Math.cos(h) * L) / n]; pts.push(q);
      const t = i / n, len = S * o.size * (1.16 - 0.4 * t) * (0.78 + 0.46 * r()), s = i % 2 ? 1 : -1;
      if (i < n) leaves.push([q[0], q[1], h + s * (0.95 - 0.25 * t + 0.4 * (r() - 0.5)), len, v + 44 * (r() - 0.5), 0.55 + 0.45 * r()]);
      if (i < n && r() < 0.62) leaves.push([q[0], q[1], h - s * (0.8 + 0.5 * (r() - 0.5)), len * 0.86, v - 16 + 40 * (r() - 0.5), 0.5 + 0.5 * r()]);
    }
    leaves.push([q[0], q[1], h, S * o.size * 0.98, v + 18, 0.85]); line(pts, Math.max(1.4, S * 0.007));
  };
  line(Array.from({ length: 11 }, (_, i) => at(i / 10)), S * 0.012);
  for (let i = 0; i < o.sides; i++) { const t = 0.12 + 0.8 * ((i + 0.5 * (r() - 0.5)) / (o.sides - 1)), s = i % 2 ? 1 : -1; twig(at(t), s * (1.08 - 0.5 * t + 0.24 * (r() - 0.5)) + bow * t, S * o.reach * (1 - 0.36 * t) * (0.82 + 0.3 * r()), o.pairs, 184 + 44 * (r() - 0.5)); }
  twig(at(1), bow, S * 0.21, o.pairs - 1, 206);
  for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = leaves[i]; leaves[i] = leaves[j]; leaves[j] = t; } // (none lies on top because its twig was drawn last)
  for (const l of leaves) leaf(...l);
}
/** Strands in one atlas cell, as a willow and a birch hang them: `o.strings` thin whips that spring from one foot, arch apart and hang side by side, slim leaves in turn down each. */
function strands(x, ox, oy, S, r, o) {
  for (let k = 0; k < o.strings; k++) {
    const u = (k + 0.5) / o.strings - 0.5, len = S * (0.6 + 0.36 * r()), lean = u * 0.84 + (r() - 0.5) * 0.06, sway = (r() - 0.5) * 0.1, n = Math.round(len / (S * o.size * (o.thin || 0.46))), v = 158 + 56 * r();
    const at = (t) => [clamp(ox + S * (0.5 + lean * (1 - Math.exp(-7 * t)) + sway * Math.sin(t * 3)), ox + 5, ox + S - 5), oy + S * 0.99 - len * t];
    x.strokeStyle = grey(104); x.lineWidth = Math.max(1.1, S * 0.005); x.beginPath(); for (let i = 0; i <= 24; i++) { const p = at(i / 24); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); } x.stroke();
    for (let i = 1; i <= n; i++) {
      const p = at(i / n), s = i % 2 ? 1 : -1, l = S * o.size * (0.8 + 0.4 * r()) * (1 - 0.3 * i / n), a = i === n ? 0 : s * ((o.spread || 0.35) + 0.4 * r()), w = v + 44 * (r() - 0.35);
      x.save(); x.translate(p[0], clamp(p[1], oy + l + 2, oy + S)); x.rotate(a); x.scale(0.6 + 0.4 * r(), 1); const g = x.createLinearGradient(0, 0, 0, -l); g.addColorStop(0, grey(w * 0.74)); g.addColorStop(1, grey(w)); x.fillStyle = g; LEAF.oval(x, l, o.wide); x.restore();
    }
  }
}
const PAINTERS = { feather, strands };

/** Furrowed bark: vertical ridges of varying darkness over a base colour, and a few cross cracks. */
export function furrowed(base, dark, seed) {
  return (x, w, h) => {
    const r = mulberry32(seed);
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const cx = r() * w, len = h * (0.1 + 0.4 * r()), y0 = r() * h, wd = 1 + r() * 4;
      x.strokeStyle = r() < 0.6 ? dark : 'rgba(255,255,255,0.08)'; x.lineWidth = wd; x.globalAlpha = 0.25 + 0.5 * r();
      x.beginPath(); x.moveTo(cx, y0);
      for (let k = 1; k <= 6; k++) x.lineTo(cx + (r() - 0.5) * 6, y0 + (len * k) / 6);
      x.stroke();
      [cx - w, cx + w].forEach((xx) => { x.beginPath(); x.moveTo(xx, y0); x.lineTo(xx, y0 + len); x.stroke(); }); // wraps round the trunk
    }
    x.globalAlpha = 1;
  };
}
/** Birch: chalk white, dark horizontal lenticels and a few black scars. */
function birchBark(seed) {
  return (x, w, h) => {
    const r = mulberry32(seed);
    x.fillStyle = '#d8d3c8'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(150,140,125,${0.08 + 0.12 * r()})`; x.fillRect(0, r() * h, w, 2 + r() * 10); }
    for (let i = 0; i < 180; i++) { x.fillStyle = `rgba(40,34,30,${0.35 + 0.5 * r()})`; const y = r() * h, cx = r() * w, l = 4 + r() * 22; x.fillRect(cx, y, l, 1 + r() * 2.5); x.fillRect(cx - w, y, l, 1 + r() * 2.5); }
    for (let i = 0; i < 9; i++) {
      const cx = r() * w, cy = r() * h, s = 6 + r() * 16;
      x.fillStyle = 'rgba(28,24,22,0.85)'; x.beginPath(); x.moveTo(cx - s, cy); x.lineTo(cx, cy - s * 0.45); x.lineTo(cx + s, cy); x.lineTo(cx, cy + s * 0.45); x.fill();
    }
  };
}

// ───────────── the families ─────────────
// Proportions only: the meadow scales each model to its family's height when it plants it.
const FAMILIES = {
  // broad and spreading: a short trunk forking into a few big limbs, its crown open, sprays of leaves with sky between them (the owner, 2026-12-26, of another game's
  // trees: "why there tree looks good")
  MapleTree: {
    seed: 4100, trunk: 2.5, radius: 0.3, lean: 0.35, limbs: 5, limbAngle: 0.92, limbLen: 4.7, step: 0.42, taper: 0.4, bow: true, roots: 5,
    depth: 3, side: [0, 0.72, 0.8], sideFrom: [0.5, 0.36, 0.15], sideAngle: [0.9, 0.8, 0.8], sideLen: [0.5, 0.5, 0.5], shorten: 0.4,
    wiggle: [0.24, 0.4, 0.6, 0.7], rise: [0.02, 0.0, 0.05, 0.05], minRise: 0.2, leafDepth: 1, leafFrom: 0.45,
    open: true, along: 0.55, fan: 4, leaf: 1.2, clear: 2.7, hang: 0.12, tip: 1.5,
    leaves: { as: 'feather', wide: 0.4, size: 0.112, sides: 9, pairs: 6, reach: 0.43 }, atlas: 1024, bark: furrowed('#574a42', 'rgba(22,17,14,0.8)', 41),
  },
  // the wood's own tree, a beech: a tall clear trunk, limbs going up more than out, an oval crown in layers
  CommonTree: {
    seed: 6700, trunk: 3.5, radius: 0.26, lean: 0.2, limbs: 6, limbAngle: 0.46, limbLen: 4.7, step: 0.44, taper: 0.42, bow: true, roots: 5,
    depth: 3, side: [0, 0.8, 0.8], sideFrom: [0.5, 0.26, 0.15], sideAngle: [0.9, 0.95, 0.8], sideLen: [0.5, 0.46, 0.5], shorten: 0.5,
    wiggle: [0.2, 0.3, 0.45, 0.6], rise: [0.03, 0.02, 0.0, 0.04], minRise: 0.25, leafDepth: 1, leafFrom: 0.42,
    open: true, along: 0.55, fan: 4, leaf: 1.12, hang: 0.1, tip: 1.3, clear: 2.9,
    leaves: { as: 'feather', wide: 0.6, size: 0.088, sides: 9, pairs: 6, reach: 0.42 }, atlas: 1024, bark: furrowed('#5b5148', 'rgba(26,22,18,0.7)', 67),
  },
  // tall and slender, the leader running to the top, thin branches whose twigs hang
  BirchTree: {
    seed: 5200, trunk: 6.8, radius: 0.17, lean: 0.2, limbs: 0, step: 0.42, taper: 0.88, bow: true, roots: 4,
    depth: 2, side: [1, 0.9], sideFrom: [0.27, 0.15], sideAngle: [0.8, 0.75], sideLen: [0.36, 0.5], shorten: 0.7,
    wiggle: [0.09, 0.34, 0.5], rise: [0.03, -0.01, -0.12], minRise: 0.45, leafDepth: 1, leafFrom: 0.3, topLeaves: 0.6,
    open: true, along: 0.9, fan: 3, leaf: 1.3, wide: 0.62, hang: 1.3, tip: 1.8, out: 0.5, follow: 0.3, fold: 0.16, clear: 2.0,
    leaves: { as: 'strands', wide: 0.52, size: 0.07, strings: 8, spread: 0.6, thin: 0.6 }, atlas: 1024, bark: birchBark(52),
  },
  // a rounded crown: a leader with limbs round it
  NormalTree: {
    seed: 6300, trunk: 3.0, radius: 0.24, lean: 0.24, limbs: 5, limbAngle: 0.72, limbLen: 3.9, step: 0.42, taper: 0.45, bow: true, roots: 4,
    depth: 3, side: [0, 0.72, 0.8], sideFrom: [0.5, 0.3, 0.15], sideAngle: [0.9, 0.8, 0.75], sideLen: [0.5, 0.5, 0.5], shorten: 0.45,
    wiggle: [0.18, 0.34, 0.5, 0.6], rise: [0.03, 0.02, 0.05, 0.05], minRise: 0.25, leafDepth: 1, leafFrom: 0.45,
    open: true, along: 0.65, fan: 5, leaf: 1.0, hang: 0.05, tip: 1.6, clear: 2.8,
    leaves: { as: 'feather', wide: 0.52, size: 0.092, sides: 8, pairs: 6, reach: 0.44 }, atlas: 1024, bark: furrowed('#6d5140', 'rgba(32,20,14,0.8)', 63),
  },
  // the enchanted wood's giants: a vast flared trunk on great roots, great limbs reaching out and up, a deep crown
  GiantTree: {
    seed: 7100, trunk: 3.4, radius: 0.5, lean: 0.16, limbs: 7, limbAngle: 0.98, limbLen: 5.6, step: 0.5, taper: 0.42, bow: true, roots: 7, reach: 1.15, round: 12,
    depth: 3, side: [0, 0.75, 0.75], sideFrom: [0.4, 0.34, 0.15], sideAngle: [0.85, 0.8, 0.75], sideLen: [0.55, 0.48, 0.5], shorten: 0.4,
    wiggle: [0.25, 0.4, 0.5, 0.6], rise: [0.03, 0.0, 0.03, 0.04], minRise: 0.15, leafDepth: 1, leafFrom: 0.5,
    open: true, along: 0.45, fan: 4, leaf: 1.45, hang: 0.2, tip: 1.4, clear: 3,
    leaves: { as: 'feather', wide: 0.42, size: 0.1, sides: 10, pairs: 7, reach: 0.44 }, atlas: 1024, bark: furrowed('#54493f', 'rgba(24,20,17,0.85)', 71),
  },
  // the swamp's willows: a short trunk, long limbs arching out, and long strands hanging from them like a curtain
  WillowTree: {
    seed: 7300, trunk: 2.2, radius: 0.3, lean: 0.35, limbs: 6, limbAngle: 0.8, limbLen: 4.4, step: 0.42, taper: 0.45, bow: true, roots: 5,
    depth: 3, side: [0, 0.85, 0.7], sideFrom: [0.35, 0.25, 0.2], sideAngle: [0.9, 0.9, 0.8], sideLen: [0.6, 0.38, 0.5], shorten: 0.35,
    wiggle: [0.2, 0.34, 0.4, 0.4], rise: [0.02, -0.04, -0.03, -0.04], minRise: -0.9, leafDepth: 1, leafFrom: 0.3,
    open: true, along: 0.8, fan: 3, leaf: 1.9, wide: 0.62, hang: 3.2, tip: 1.6, out: 0.4, follow: 0.1, fold: 0.12, clear: 2.0,
    leaves: { as: 'strands', wide: 0.2, size: 0.088, strings: 9 }, atlas: 1024, bark: furrowed('#544736', 'rgba(26,21,15,0.8)', 73),
  },
};
const TEX_NAMES = { CommonTree: 'common', MapleTree: 'maple', BirchTree: 'birch', NormalTree: 'normal', GiantTree: 'giant', WillowTree: 'willow' };

/** The wood of a skeleton: a tapering tube to a branch, the trunk flared into the ground, and its roots if it has any (`P.roots`: how many). */
export function woodOf(r, P, branches) {
  const wood = new Mesh(), base = (p) => lerp(0.62, 1, clamp(p.y / 1.2, 0, 1)), flare = P.flare === undefined ? 0.5 : P.flare;
  for (const b of branches) {
    if (Math.max(b.radii[0], b.radii[1]) < 0.02) continue;
    const radii = b.radii.slice(), sides = b.depth === 0 ? P.round || 9 : b.depth === 1 ? 6 : b.depth === 3 && P.bow ? 3 : 4;
    let pts = b.pts;
    if (b.depth === 0) {
      for (let i = 0; i < Math.min(3, radii.length); i++) radii[i] *= 1 + flare * Math.exp(-i * (P.roots ? 0.75 : 1.2)); // the trunk flares into the ground
      const f = pts[0]; pts = [V(f.x, f.y - 0.25 - radii[0] * 0.9, f.z), ...pts]; radii.unshift(radii[0] * 1.03); // (and goes on in it as deep as it is thick: on a slope the downhill side of a baobab hung in the air, cut off level)
    }
    tube(wood, pts, radii, sides, b.depth === 0 ? base : () => 0.9, b.depth === 0 ? 2 : 1, 0.35);
  }
  if (P.roots) { // its roots: ridges down the foot of the trunk that run out and dive into the ground
    const q = branches.find((b) => b.depth === 0).pts, R = P.radius, far = P.reach || 1, axis = (y) => { let i = 1; while (i < q.length - 1 && q[i].y < y) i++; return V().copy(q[i - 1]).lerp(q[i], clamp((y - q[i - 1].y) / (q[i].y - q[i - 1].y), 0, 1)); };
    for (let k = 0; k < P.roots; k++) {
      const a = (k / P.roots) * TAU + (r() - 0.5) * 0.7, o = V(Math.cos(a), 0, Math.sin(a)), bend = V(-o.z, 0, o.x).multiplyScalar((r() - 0.5) * 0.9), L = R * (2 + 1.6 * r()) * far, h = P.rootH || R / 0.3, w = P.rootR || 1;
      const at = (y, f, u) => axis(y * h).addScaledVector(o, R * f + L * u).addScaledVector(bend, L * u).setY(y * h);
      tube(wood, [at(0.95, 0.55, 0), at(0.46, 0.9, 0), at(0.13, 1.5, 0), at(-0.08, 1.5, 0.5), at(-0.36, 1.5, 1)], [R * 0.08, R * 0.42 * w, R * 0.38 * w, R * 0.26 * w, 0.03], 6, base, 1, 0.35);
    }
  }
  return wood.geometry();
}
function buildTree(name, P, variant) {
  const r = mulberry32(P.seed + variant * 977), { branches, sites } = grow(r, P);
  return { [name + '_Bark']: woodOf(r, P, branches), [name + '_Leaves']: (P.open ? openCrown : crown)(r, P, sites) };
}

/** Generated trees and their textures, in the kit's shape: { models, tex }. */
export function procTrees() {
  const models = {}, tex = {};
  for (const [name, P] of Object.entries(FAMILIES)) {
    for (let v = 1; v <= 5; v++) models[name + '_' + v] = buildTree(name, P, v);
    const t = TEX_NAMES[name], r = mulberry32(P.seed + 13);
    tex[t + '_leaves'] = leafAtlas(P.atlas || 512, (x, S) => { for (let c = 0; c < 4; c++) (PAINTERS[P.leaves.as] || cluster)(x, (c % 2) * S / 2, Math.floor(c / 2) * S / 2, S / 2, r, P.leaves); });
    tex[t + '_bark'] = barkTexture(256, 256, P.bark);
  }
  return { models, tex };
}
