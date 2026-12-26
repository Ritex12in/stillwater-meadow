// Ruins made in code, each one its own (the owner, 2026-12-05: "yes build, add details", then "why fixed shape, let these
// have variations, generate procedural, also give texture"). A ruin is made from its site's number: which kind it is, its
// size, how much of it has fallen and where, its windows and doors, and every stone's shade, so no two are alike.
// Every ruin is laid stone by stone: each stone a little out of true, its own shade, darker toward the ground, moss on
// what faces the sky, gaps where stones have fallen, and those stones lying about it half in the grass. The stone has a
// face painted in code (mottling, pits, cracks and lichen) that also gives it relief. Ivy hangs down the walls; grass
// grows at their feet and in the cracks of a floor.
// Kinds: an arcade (one to three arches, round or pointed, whole or fallen), a colonnade (fluted columns in one row or
// two on a broken floor, lintels across those still standing), a broken wall (arched windows, a door, a gable end or a
// corner of the room it was), a tower (round or square, its top fallen away on one side) and a keep (a wall with a tower
// at one end or both). In grey stone, or warm sandstone in the desert. Each is made for its own site and fitted to its
// ground (the owner: "make sure they fit on ground perfectly, no floating"): every stone laid on the ground reaches down
// into it wherever the ground falls away, and the fallen stones, drums and grass lie on the slope. ruinFor() returns { group, radius, height, blocks,
// kind } (blocks: circles [x, z, r] that stand in your way).
import * as THREE from 'three';
import { TAU, mulberry32 } from '../core/math.js';
import { std, weatherize, bothSides } from '../core/materials.js';
import { planFor, REACH } from './ruinplan.js';
const REACH0 = REACH;
import { decaySteps, ageOf } from './decay.js';
import { layMasonry, supportOf, geometry } from './masonry.js';

let MATS = null;
/** The stone's face, painted in code: its colour multiplies each stone's own, and the same picture gives it relief. */
function stoneFace() {
  const S = 256, cv = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = cv.getContext('2d'), R = mulberry32(4711);
  g.fillStyle = '#ececea'; g.fillRect(0, 0, S, S);
  // (drawn three times over, offset by the picture's size, so it repeats without a seam)
  const wrap = (x, y, f) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) f(x + ox, y + oy); };
  for (let i = 0; i < 420; i++) { const x = R() * S, y = R() * S, r = 4 + R() * 22, v = 170 + R() * 80; g.fillStyle = `rgba(${v},${v},${v * 0.98},0.28)`; wrap(x, y, (a, b) => { g.beginPath(); g.ellipse(a, b, r, r * (0.5 + R() * 0.5), R() * 3, 0, TAU); g.fill(); }); }
  for (let i = 0; i < 5000; i++) { const v = 150 + R() * 105; g.fillStyle = `rgba(${v},${v},${v},0.4)`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
  for (let i = 0; i < 160; i++) { const x = R() * S, y = R() * S, r = 0.8 + R() * 2.6; g.fillStyle = 'rgba(90,88,84,0.5)'; wrap(x, y, (a, b) => { g.beginPath(); g.arc(a, b, r, 0, TAU); g.fill(); }); } // (pits)
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) { // (cracks: wandering dark lines, a lighter lip beside them)
    let x = R() * S, y = R() * S, a = R() * TAU; const pts = [[x, y]];
    for (let k = 0; k < 8 + R() * 10; k++) { a += (R() - 0.5) * 1.1; x += Math.cos(a) * 6; y += Math.sin(a) * 6; pts.push([x, y]); }
    for (const [col, w, dx] of [['rgba(235,235,230,0.18)', 1.6, 1], ['rgba(70,66,60,0.4)', 0.9, 0]]) wrap(0, 0, (ox, oy) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([px, py], j) => (j ? g.lineTo : g.moveTo).call(g, px + ox + dx, py + oy + dx)); g.stroke(); });
  }
  for (let i = 0; i < 40; i++) { // (lichen: crusts of pale grey-green and a few of orange)
    const x = R() * S, y = R() * S, orange = R() < 0.1, n = 6 + R() * 14, rr = 3 + R() * 9;
    g.fillStyle = orange ? 'rgba(214,160,90,0.3)' : 'rgba(210,216,180,0.35)';
    for (let k = 0; k < n; k++) { const a = R() * TAU, d = R() * rr, r = 0.8 + R() * 2.4; wrap(x + Math.cos(a) * d, y + Math.sin(a) * d, (p, q) => { g.beginPath(); g.arc(p, q, r, 0, TAU); g.fill(); }); }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
export function mats() {
  if (MATS) return MATS;
  const face = stoneFace();
  MATS = {
    stone: weatherize(std('#ffffff', { vertexColors: true, map: face, bumpMap: face, bumpScale: 0.035, roughness: 0.97 }), 'std'),
    green: bothSides(weatherize(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lam')),
    far: weatherize(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lam'), // (a building's far form: plain boxes)
  };
  return MATS;
}

const STONE = { grey: [[0.74, 0.72, 0.67], [0.68, 0.68, 0.66], [0.76, 0.71, 0.62]], sand: [[0.86, 0.72, 0.5], [0.82, 0.64, 0.44], [0.9, 0.78, 0.58]] };
const MOSS = [[0.3, 0.42, 0.16], [0.38, 0.5, 0.2], [0.24, 0.36, 0.14]];
const PER_M = 0.4;
// (a ruin's walls and columns stand within SPAN / 2 of its middle: the trails round a ruin run 8.5 m out, core/shape.js ringOf)
const SPAN = 15; // (the stone's face repeats every 2.5 m)

// A box's faces: for each, its four corners (bit 1 +x, bit 2 +y, bit 4 +z), its outward normal and its corners' uv;
// the two triangles' corner order is found once, so each faces outward.
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3();
const BOX_QUADS = [[1, 5, 7, 3], [0, 4, 6, 2], [2, 3, 7, 6], [0, 1, 5, 4], [4, 5, 7, 6], [0, 1, 3, 2]]; // (the first edge along the face's u)
const BOX_FACES = BOX_QUADS.map((quad, f) => {
  const normal = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][f], P = (i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
  const [a, b, c] = quad.slice(0, 3).map(P), e1 = b.map((v, i) => v - a[i]), e2 = c.map((v, i) => v - a[i]);
  const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], out = cr[0] * normal[0] + cr[1] * normal[1] + cr[2] * normal[2] > 0;
  const order = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
  return [order, normal, uvs];
});

/** Collects a ruin's stones and its greenery, each as plain triangles with a colour at every corner. */
export class Mason {
  constructor(seed, sandy, ground) {
    this.R = mulberry32(seed); this.sandy = sandy; this.ground = ground || (() => 0); // (ground(x, z): the ground's height under a point of the ruin, from its foot)
    const pal = sandy ? STONE.sand : STONE.grey; this.base = pal[Math.floor(this.R() * pal.length)]; // (each ruin quarried its own stone)
    this.tone2 = this.base.map((v, i) => v * [0.92, 0.84, 0.74][i]); // (a second stone, warmer and darker, for bands and dressings in some styles)
    this.mossiness = sandy ? 0.3 : this.r(0.5, 1.1); // (some ruins mossier than others: older, damper)
    this.s = { p: [], n: [], c: [], u: [] }; this.gr = { p: [], n: [], c: [] }; this.blocks = []; this.top = 0;
    this.pieces = []; this.tuftAt = []; this.leafAt = []; // (each stone's run of points, and where each tuft and leaf is: for floatingParts())
  }
  r(a = 0, b = 1) { return a + (b - a) * this.R(); }
  pick(a) { return a[Math.floor(this.R() * a.length)]; }
  /** A stone's colour at a point: its own shade, darker toward the ground, mossed where it faces the sky. */
  tint(shade, warm, mossy, mc, vy, up, sideMoss) {
    const low = 1 - 0.28 * Math.max(0, 1 - vy / 1.4);
    const m = Math.min(1, mossy * (up > 0.5 ? 1 : sideMoss)) * (this.sandy ? 0.35 : 0.85);
    return this.base.map((b, ch) => { const q = b * shade * low * (1 + (ch === 0 ? warm : ch === 2 ? -warm : 0)); return q + (mc[ch] - q) * m; });
  }
  /**
   * A weathered stone's colour at a point (a building's, docs/ruins.md step 4; `this.weather` { age, nx, nz: which way
   * is north here, sandy }): darker near the ground, more so with age (rain splash, rising damp); moss on its top, on
   * faces turned north and low down where it is damp; stained under a ledge or a broken top (`w.wet`: [top, foot], how
   * stained its top and its foot are); lichen on what faces the sky and the sun (`w.lichen`, colour `w.lc`).
   */
  tintW(shade, warm, mossy, mc, px, py, pz, nx, ny, nz, y, h, w) {
    const W = this.weather, A = W.age, above = py - this.ground(px, pz), facing = (nx * W.nx + nz * W.nz) * (1 - Math.abs(ny)), north = Math.max(0, facing), south = Math.max(0, -facing);
    const damp = Math.max(0, 1 - above / (0.5 + 0.8 * A)), t = h > 0.01 ? Math.min(1, Math.max(0, (py - y) / h)) : 1;
    const wet = w.wet ? (w.wet[1] + (w.wet[0] - w.wet[1]) * t) * (1 - Math.max(0, ny)) : 0;
    const dark = (1 - (0.16 + 0.22 * A) * damp) * (1 - 0.6 * wet), v = (warm + 0.07) / 0.14; // (v: the stone's own, 0..1, so the moss is patchy)
    const m = W.sandy ? 0 : 0.85 * Math.min(1, (ny > 0.5 ? mossy * (0.2 + 0.8 * A) : this.mossiness * A * north * (0.2 + 0.8 * v)) + 0.45 * A * damp * (0.4 + north) + 0.3 * wet);
    const l = W.sandy || !w.lichen ? 0 : w.lichen * (ny > 0.5 ? 1 : 0.1 + 0.5 * south);
    const snow = this.snow && ny > 0.55 ? Math.min(1, (ny - 0.55) / 0.3) : 0; // (snow lying on what faces the sky: the ice castle's)
    return this.base.map((b, ch) => { let q = b * shade * dark * (1 + (ch === 0 ? warm : ch === 2 ? -warm : 0)); q += (mc[ch] - q) * m; if (l) q += (w.lc[ch] - q) * l; return snow ? q + ([0.93, 0.95, 0.98][ch] - q) * snow : q; });
  }
  /**
   * One stone: w x h x d, its foot's middle at (x, y, z), turned `ry` about the upright (and `rx`, `rz` if fallen).
   * `moss` 0..1: how mossy its top is. Its corners are pushed a little out of true, and it is set a little smaller than
   * its place, so the joints show.
   */
  stone(w, h, d, x, y, z, ry = 0, moss = 0.5, rx = 0, rz = 0, look = null) {
    if (y < 0.05 && Math.abs(rx) < 0.1 && Math.abs(rz) < 0.1) { // (laid on the ground: its foot goes down into the ground wherever that falls away, so nothing stands on air)
      const e = Math.max(w, d) / 2, low = Math.min(...[[0, 0], [e, 0], [-e, 0], [0, e], [0, -e], [e, e], [-e, -e], [e, -e], [-e, e]].map(([a, b]) => this.ground(x + a, z + b))) - 0.3;
      if (low < y) { h += y - low; y = low; }
    }
    // (its eight corners, each pushed a little out of true, the same on every face that shares it, so the stone stays
    // whole; set a little smaller than its place, so the joints show; written straight out, as so many are laid)
    const gap = look && look.gap !== undefined ? look.gap : 0.05, W = Math.max(0.05, w - gap), Hh = Math.max(0.05, h - gap * 0.8), D = Math.max(0.05, d - (look && look.flat ? 0 : 0.05)), J = Math.min(w, h, d) * (look && look.rough !== undefined ? look.rough : look && look.dressed ? 0.04 : 0.1);
    const q = _q.setFromEuler(_e.set(rx, ry, rz)), cs = [], loc = [];
    for (let i = 0; i < 8; i++) { _v.set((i & 1 ? 0.5 : -0.5) * W + (this.R() - 0.5) * J, (i & 2 ? Hh : 0) + 0.02 + (this.R() - 0.5) * J, (i & 4 ? 0.5 : -0.5) * D + (this.R() - 0.5) * J); loc.push([_v.x, _v.y, _v.z]); _v.applyQuaternion(q); cs.push([_v.x + x, _v.y + y, _v.z + z]); }
    const tone = look && look.tone ? this.tone2 : this.base, dressed = look && look.dressed;
    const shade = dressed ? this.r(1.02, 1.14) : this.r(0.76, 1.1) * (this.R() < 0.1 ? 0.84 : 1), warm = this.r(-0.07, 0.07), mossy = moss * this.mossiness * this.r(0.5, 1.3), mc = this.pick(MOSS);
    const u0 = this.R(), v0 = this.R(), dims = [[D, Hh], [D, Hh], [W, D], [W, D], [W, Hh], [W, Hh]]; // (the face's size, so the picture keeps its scale)
    const first = this.s.p.length / 3, base = this.base; this.base = tone;
    const wear = look && look.wear && this.weather ? look.wear : null;
    const colour = (px, py, pz, nx, ny, nz) => (look && look.flat ? look.flat : wear ? this.tintW(shade, warm, mossy, mc, px, py, pz, nx, ny, nz, y, h, wear) : this.tint(shade, warm, mossy, mc, py, ny, (1 - Math.abs(ny)) * 0.35 * Math.max(0, (py - y) / Math.max(h, 0.1))));
    // (faces no one can see, in a wall that stands whole: `hide` the faces covered by the stones beside it, their worn
    // edges toward a face that shows kept; `gone` the face against the wall's core, and all that touches it. A bit a
    // face: +x, -x, top, bottom, +z, -z. It holds and is held by the box it was cut from.)
    const hide = look ? look.hide | 0 : 0, gone = look ? look.gone | 0 : 0;
    if (look && (look.bevel > 0 || ((hide | gone) && !look.noBox))) (this.boxOf ||= new Map()).set(first, [0, 1, 2].map((k) => Math.min(...cs.map((c) => c[k]))).concat([0, 1, 2].map((k) => Math.max(...cs.map((c) => c[k])))));
    if (look && look.bevel > 0) { this.bevelled(loc, q, x, y, z, W, Hh, D, Math.min(look.bevel, 0.3 * Math.min(W, Hh, D)), u0, v0, colour, hide, gone); this.base = base; this.pieces.push([first, this.s.p.length / 3]); if (this.check === 'list') (this.tags ||= []).push(this.tag); return this.s.p.length / 3; }
    BOX_FACES.forEach(([order, normal, uvs], f) => {
      if (((hide | gone) >> f) & 1) return;
      _n.set(normal[0], normal[1], normal[2]).applyQuaternion(q);
      for (const k of order) {
        const [px, py, pz] = cs[BOX_QUADS[f][k]];
        this.s.p.push(px, py, pz); this.s.n.push(_n.x, _n.y, _n.z); this.s.u.push(u0 + uvs[k][0] * dims[f][0] * PER_M, v0 + uvs[k][1] * dims[f][1] * PER_M);
        const c = colour(px, py, pz, _n.x, _n.y, _n.z);
        this.s.c.push(c[0], c[1], c[2]);
        if (py > this.top) this.top = py;
      }
    });
    this.base = base;
    this.pieces.push([first, this.s.p.length / 3]); if (this.check === 'list') (this.tags ||= []).push(this.tag);
    return this.s.p.length / 3; // (where its corners end, for one to be turned after)
  }
  /**
   * A stone with its edges worn off: the box's six faces where they were (so it holds and is held as before), each a
   * little smaller, a slope `b` wide along each edge and a little three-cornered facet at each corner. `loc`: its eight
   * corners (out of true) before it is turned by `q` and set at (x, y, z).
   */
  bevelled(loc, q, x, y, z, W, Hh, D, b, u0, v0, colour, hide = 0, gone = 0) {
    const S = (i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
    // (each corner's three points: on its x face, its y face and its z face, pulled in along the other two)
    const P = loc.map((L, i) => { const s = S(i); return [0, 1, 2].map((a) => L.map((v, k) => (k === a ? v : v - s[k] * b))); });
    const W2 = [W / 2, 0, D / 2], put = (pts, nl, axis) => {
      _n.set(nl[0], nl[1], nl[2]).normalize().applyQuaternion(q);
      const w = pts.map((p) => { _v.set(p[0], p[1], p[2]).applyQuaternion(q); return [_v.x + x, _v.y + y, _v.z + z]; });
      const e1 = [0, 1, 2].map((k) => w[1][k] - w[0][k]), e2 = [0, 1, 2].map((k) => w[2][k] - w[0][k]);
      const flip = (e1[1] * e2[2] - e1[2] * e2[1]) * _n.x + (e1[2] * e2[0] - e1[0] * e2[2]) * _n.y + (e1[0] * e2[1] - e1[1] * e2[0]) * _n.z < 0;
      const [ua, va] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
      for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
        const p = w[k], l = pts[k], c = colour(p[0], p[1], p[2], _n.x, _n.y, _n.z);
        this.s.p.push(p[0], p[1], p[2]); this.s.n.push(_n.x, _n.y, _n.z); this.s.c.push(c[0], c[1], c[2]);
        this.s.u.push(u0 + (l[ua] + W2[ua]) * PER_M, v0 + (l[va] + W2[va]) * PER_M);
        if (p[1] > this.top) this.top = p[1];
      }
    };
    const quad = (a, b2, c, d, nl, axis) => { put([a, b2, c], nl, axis); put([a, c, d], nl, axis); };
    const fOf = (a, s) => a * 2 + (s < 0 ? 1 : 0); // (the face on axis a, on its + or - side)
    BOX_QUADS.forEach((qd, f) => { if (((hide | gone) >> f) & 1) return; const axis = f >> 1, nl = [0, 0, 0]; nl[axis] = f & 1 ? -1 : 1; quad(...qd.map((i) => P[i][axis]), nl, axis); });
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) {
      if (i & bit) continue;
      const j = i | bit, e = bit === 1 ? 0 : bit === 2 ? 1 : 2, [a1, a2] = [0, 1, 2].filter((k) => k !== e), s = S(i), nl = [0, 0, 0]; nl[a1] = s[a1]; nl[a2] = s[a2];
      if (hide | gone) { const fa = fOf(a1, s[a1]), fb = fOf(a2, s[a2]); if (((gone >> fa) | (gone >> fb)) & 1 || (hide >> fa) & (hide >> fb) & 1) continue; }
      quad(P[i][a1], P[j][a1], P[j][a2], P[i][a2], nl, a1);
    }
    for (let i = 0; i < 8; i++) { const s = S(i); if (gone && [0, 1, 2].some((a) => (gone >> fOf(a, s[a])) & 1)) continue; put([P[i][0], P[i][1], P[i][2]], s, 1); }
  }
  /** Turns the stone points from `first` to `last` by `q` about `pc`. */
  turn(first, last, q, pc) {
    const v = new THREE.Vector3(), P = this.s.p, N = this.s.n;
    for (let k = first; k < last; k++) {
      v.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).sub(pc).applyQuaternion(q).add(pc); P[k * 3] = v.x; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z;
      v.set(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]).applyQuaternion(q); N[k * 3] = v.x; N[k * 3 + 1] = v.y; N[k * 3 + 2] = v.z;
    }
  }
  /** A geometry (made at the origin, its middle at its middle) added as a stone of the ruin at (x, y, z); `us` the metres its uv's u spans. */
  geo(geo, x, y, z, moss, us = 3) {
    const p = geo.attributes.position, nr = geo.attributes.normal, uv = geo.attributes.uv, shade = this.r(0.78, 1.1), warm = this.r(-0.05, 0.05), mc = this.pick(MOSS), mossy = moss * this.mossiness;
    const u0 = this.R(), v0 = this.R();
    geo.computeBoundingBox(); const hh = geo.boundingBox.max.y - geo.boundingBox.min.y, first = this.s.p.length / 3;
    for (let i = 0; i < p.count; i++) {
      const vy = p.getY(i) + y;
      this.s.p.push(p.getX(i) + x, vy, p.getZ(i) + z); this.s.n.push(nr.getX(i), nr.getY(i), nr.getZ(i)); this.s.u.push(u0 + (uv ? uv.getX(i) : 0) * us * PER_M, v0 + (uv ? uv.getY(i) : 0) * hh * PER_M);
      const c = this.tint(shade, warm, mossy, mc, vy, nr.getY(i), 0.1);
      this.s.c.push(c[0], c[1], c[2]); this.top = Math.max(this.top, vy);
    }
    this.pieces.push([first, this.s.p.length / 3]); if (this.check === 'list') (this.tags ||= []).push(this.tag);
  }
  /** A leaf: a little diamond, in the plane of (ax, ay, az) and (bx, by, bz) at (x, y, z), size s, colour c. */
  leaf(x, y, z, ax, ay, az, bx, by, bz, s, c, n) {
    const P = (u, w) => [x + ax * u * s + bx * w * s, y + ay * u * s + by * w * s, z + az * u * s + bz * w * s];
    const a = P(0, -0.5), b = P(0.45, 0), cc = P(0, 0.6), d = P(-0.45, 0), first = this.gr.p.length / 3;
    for (const t of [[a, b, cc], [a, cc, d]]) for (const q of t) { this.gr.p.push(...q); this.gr.n.push(...n); this.gr.c.push(...c); }
    this.leafAt.push([x, y, z, first, this.gr.p.length / 3]);
  }
  /**
   * Ivy hanging down a wall from (x, top, z) (the wall's face looks along (nx, nz); it runs along (tx, tz)): a few
   * strands wandering down, leaves crowding along them, thinning toward their ends.
   */
  ivy(x, top, z, nx, nz, tx, tz, reach, spread, leaves) {
    const hue = this.r(0.85, 1.1);
    for (let s = 0; s < 4; s++) {
      let px = x + tx * this.r(-spread, spread), pz = z + tz * this.r(-spread, spread), py = top - this.r(0, 0.3);
      const len = reach * this.r(0.5, 1), per = Math.ceil(leaves / 4);
      for (let i = 0; i < per; i++) {
        if (this.R() < (i / per) * 0.5) continue; // (thinner toward the strand's end)
        py -= len / per; const sway = this.r(-0.14, 0.14); px += tx * sway; pz += tz * sway;
        if (py < this.ground(px, pz) + 0.15) break;
        const off = 0.04 + this.R() * 0.06, lx = px + tx * this.r(-0.18, 0.18) + nx * off, lz = pz + tz * this.r(-0.18, 0.18) + nz * off, ly = py + this.r(-0.1, 0.1);
        const g = this.r(0.7, 1.15), c = [0.2 * g * hue, 0.4 * g, 0.13 * g], tilt = this.r(-0.6, 0.6);
        // (each leaf in the wall's plane, turned this way or that, and tipped out from it a little)
        const ax = tx * Math.cos(tilt), az = tz * Math.cos(tilt), ay = Math.sin(tilt);
        this.leaf(lx, ly, lz, ax + nx * 0.25, ay, az + nz * 0.25, nx * 0.2, 1, nz * 0.2, this.r(0.14, 0.24), c, [nx, 0.3, nz]);
      }
    }
  }
  /** A tuft of grass at (x, y, z): thin blades, dark at the root and sunlit at the tip. */
  tuft(x, y, z, h = 0.35, n = 7) {
    if (y < 0.1) y += this.ground(x, z) - 0.03; // (on the ground, not on a stone: where the ground is)
    const first = this.gr.p.length / 3;
    for (let i = 0; i < n; i++) {
      const a = this.R() * TAU, ca = Math.cos(a), sa = Math.sin(a), hh = h * this.r(0.5, 1), lean = this.r(0.05, 0.18), w = 0.018;
      const r0 = this.R() * 0.08, bx = x + ca * r0, bz = z + sa * r0;
      const pts = [[bx - sa * w, y, bz + ca * w], [bx + sa * w, y, bz - ca * w], [bx + ca * lean * 0.5 - sa * w * 0.5, y + hh * 0.55, bz + sa * lean * 0.5 + ca * w * 0.5], [bx + ca * lean * 0.5 + sa * w * 0.5, y + hh * 0.55, bz + sa * lean * 0.5 - ca * w * 0.5], [bx + ca * lean, y + hh, bz + sa * lean]];
      const col = (t) => [0.14 + 0.5 * t, 0.26 + 0.5 * t, 0.08 + 0.18 * t], cs = [col(0), col(0), col(0.55), col(0.55), col(1)];
      for (const tri of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) for (const k of tri) { this.gr.p.push(...pts[k]); this.gr.n.push(0, 1, 0); this.gr.c.push(...cs[k]); }
    }
    this.tuftAt.push([x, y, z, first, this.gr.p.length / 3, this.tag]);
  }
  /** A green box (w x h x d, its foot's middle at (x, y, z), turned `ry`), its top corners a little out of true; `top`
   * and `side` its colours. Counted as one tuft (it stands on what is under its foot). */
  greenBox(w, h, d, x, y, z, ry, top, side, rx = 0, rz = 0, jit = h * 0.25) {
    const q = _q.setFromEuler(_e.set(rx, ry, rz)), cs = [], first = this.gr.p.length / 3;
    for (let i = 0; i < 8; i++) { const j = i & 2 ? jit : 0; _v.set((i & 1 ? 0.5 : -0.5) * w + (this.R() - 0.5) * j, (i & 2 ? h : 0) + (this.R() - 0.5) * j, (i & 4 ? 0.5 : -0.5) * d + (this.R() - 0.5) * j).applyQuaternion(q); cs.push([_v.x + x, _v.y + y, _v.z + z]); }
    BOX_FACES.forEach(([order, normal], f) => {
      _n.set(normal[0], normal[1], normal[2]).applyQuaternion(q); const c = _n.y > 0.5 ? top : side;
      for (const k of order) { this.gr.p.push(...cs[BOX_QUADS[f][k]]); this.gr.n.push(_n.x, _n.y, _n.z); this.gr.c.push(c[0], c[1], c[2]); }
    });
    this.tuftAt.push([x, y + 0.02, z, first, this.gr.p.length / 3, this.tag]);
  }
  /** A turf sod on a broken wall top: grass green on top, darker and earthy at its sides. */
  sod(w, h, d, x, y, z, ry) {
    const g = this.r(0.75, 1.1), y2 = this.r(-0.03, 0.04), top = [(0.25 + y2) * g, 0.37 * g, (0.12 - y2 * 0.5) * g], side = [0.27 * g, 0.31 * g, 0.15 * g];
    this.greenBox(w, h, d, x, y, z, ry, top, side);
  }
  /** A flower head on the last tuft, at (x, y, z): a little cross of petals facing up, one with the tuft. */
  flower(x, y, z) {
    const c = this.pick([[0.95, 0.95, 0.9], [0.98, 0.85, 0.25], [0.65, 0.5, 0.9], [0.95, 0.6, 0.75]]), s = this.r(0.03, 0.05);
    for (const [ax, az] of [[1, 0], [0, 1]]) for (const t of [[[x - ax * s, y, z - az * s], [x + ax * s, y, z + az * s], [x - az * s * 0.5, y + 0.005, z + ax * s * 0.5]], [[x - ax * s, y, z - az * s], [x + az * s * 0.5, y + 0.005, z - ax * s * 0.5], [x + ax * s, y, z + az * s]]]) for (const p of t) { this.gr.p.push(...p); this.gr.n.push(0, 1, 0); this.gr.c.push(...c); }
    this.tuftAt[this.tuftAt.length - 1][4] = this.gr.p.length / 3;
  }
  /** A young elder or ash rooted in an old wall's top at (x, y, z), `H` m tall: a leaning stem, a few twigs, leaves in
   * sprays at their ends. Counted as one tuft (it stands on its root). */
  sapling(x, y, z, H) {
    const first = this.gr.p.length / 3, tuftsBefore = this.tuftAt.length, bark = [0.36, 0.31, 0.25], lean = this.r(0.05, 0.25), la = this.R() * TAU, ash = this.R() < 0.5;
    let px = x, py = y - 0.05, pz = z; const tips = [];
    for (let k = 0; k < 3; k++) { // (the stem, in three pieces, leaning more as it goes)
      const len = H / 3, th = lean * (k + 1) * 0.5, rx = Math.sin(la) * th, rz = -Math.cos(la) * th, w = 0.07 - k * 0.018;
      this.greenBox(w, len, w, px, py, pz, 0, bark, bark, rx, rz, 0.01);
      px += -Math.sin(rz) * len; py += Math.cos(rz) * Math.cos(rx) * len * 0.97; pz += Math.cos(rz) * Math.sin(rx) * len;
      if (k) for (let b = 0; b < 2; b++) { const a = this.R() * TAU, r = this.r(0.25, 0.5); tips.push([px + Math.cos(a) * r, py - this.r(0, 0.2) + r * 0.4, pz + Math.sin(a) * r]); }
    }
    tips.push([px, py + 0.1, pz]);
    const hue = this.r(0.9, 1.1);
    for (const [tx, ty, tz] of tips) for (let i = 0; i < (ash ? 26 : 34); i++) {
      const a = this.R() * TAU, r = this.r(0, 0.32), lx = tx + Math.cos(a) * r, lz = tz + Math.sin(a) * r, ly = ty + this.r(-0.18, 0.18), g = this.r(0.75, 1.15), c = [0.3 * g * hue, 0.5 * g, 0.16 * g], t = this.R() * TAU;
      const P = (u, v) => [lx + Math.cos(t) * u * 0.12 + Math.sin(t) * 0.3 * v * 0.12, ly + v * 0.12 * 0.4, lz + Math.sin(t) * u * 0.12 - Math.cos(t) * 0.3 * v * 0.12];
      const s = ash ? 0.7 : 1, A = P(-0.5 * s, 0), B = P(0, 0.4 * s), C = P(0.6 * s, 0), D = P(0, -0.4 * s);
      for (const p of [A, B, C, A, C, D]) { this.gr.p.push(...p); this.gr.n.push(0, 1, 0); this.gr.c.push(...c); }
    }
    this.tuftAt.length = tuftsBefore; this.tuftAt.push([x, y, z, first, this.gr.p.length / 3, this.tag]);
  }
  /** Stones fallen from the ruin, lying about it, sunk a little into the ground, mossy; grass round some. */
  rubble(cx, cz, rIn, rOut, n, size = 0.7) {
    for (let i = 0; i < n; i++) {
      const a = this.R() * TAU, d = this.r(rIn, rOut), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = size * this.r(0.5, 1.2);
      this.stone(s * this.r(1, 1.6), s * this.r(0.6, 0.9), s, x, this.ground(x, z) - s * 0.25, z, this.R() * TAU, 0.9, this.r(-0.25, 0.25), this.r(-0.25, 0.25));
      if (this.R() < 0.6) this.tuft(x + this.r(-0.4, 0.4), 0, z + this.r(-0.4, 0.4), 0.3, 6);
    }
  }
  /** Grass along a ruin's foot: tufts scattered over the box (x0..x1, z0..z1). */
  tufts(n, x0, x1, z0, z1, h = 0.42) { for (let i = 0; i < n; i++) this.tuft(this.r(x0, x1), 0, this.r(z0, z1), h, 8); }
  block(x, z, r) { this.blocks.push([+x.toFixed(2), +z.toFixed(2), +r.toFixed(2)]); }
  /**
   * Which stones are held up: those resting on the ground, and those touching a held stone lower than themselves, and
   * so on up (a stone with nothing under it would have fallen). `near(x, y, z, m)`: is a point within m of a held stone.
   */
  support() {
    const P = this.s.p, g = this.trueGround || this.ground, C = 1.5, grid = new Map(), cell = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`;
    const boxes = this.pieces.map(([a, b]) => {
      const bx = this.boxOf && this.boxOf.get(a); if (bx) return { lo: bx.slice(0, 3), hi: bx.slice(3) }; // (a worn stone: judged by the box it was cut from, its corners only worn)
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let k = a; k < b; k++) for (let c = 0; c < 3; c++) { const v = P[k * 3 + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
      return { lo, hi };
    });
    const cellsOf = (b, m) => { const out = []; for (let i = Math.floor((b.lo[0] - m) / C); i <= Math.floor((b.hi[0] + m) / C); i++) for (let j = Math.floor((b.lo[2] - m) / C); j <= Math.floor((b.hi[2] + m) / C); j++) out.push(`${i},${j}`); return out; };
    boxes.forEach((b, i) => { for (const k of cellsOf(b, 0)) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
    const around = (b, m) => { const set = new Set(); for (const k of cellsOf(b, m)) for (const i of grid.get(k) || []) set.add(i); return set; };
    const gapY = this.gapY || 0.12; // (how far apart two stones may be and still touch: more in a building of short rubble set in mortar)
    const onGround = ({ lo, hi }) => lo[1] <= Math.max(g(lo[0], lo[2]), g(hi[0], lo[2]), g(lo[0], hi[2]), g(hi[0], hi[2]), g((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2)) + 0.08;
    const touch = (A, B) => A.lo[0] < B.hi[0] + 0.06 && B.lo[0] < A.hi[0] + 0.06 && A.lo[2] < B.hi[2] + 0.06 && B.lo[2] < A.hi[2] + 0.06 && A.lo[1] < B.hi[1] + gapY && B.lo[1] < A.hi[1] + gapY;
    const held = boxes.map(onGround), queue = boxes.map((_, i) => i).filter((i) => held[i]);
    while (queue.length) {
      const j = queue.pop(), B = boxes[j];
      for (const i of around(B, 0.1)) if (!held[i] && B.lo[1] < boxes[i].lo[1] - 0.01 && touch(boxes[i], B)) { held[i] = true; queue.push(i); }
    }
    const near = (x, y, z, m) => { for (const i of grid.get(cell(x, z)) || []) { const b = boxes[i]; if (held[i] && x > b.lo[0] - m && x < b.hi[0] + m && y > b.lo[1] - m && y < b.hi[1] + m && z > b.lo[2] - m && z < b.hi[2] + m) return true; } return [[m, 0], [-m, 0], [0, m], [0, -m]].some(([dx, dz]) => (grid.get(cell(x + dx, z + dz)) || []).some((i) => { const b = boxes[i]; return held[i] && x > b.lo[0] - m && x < b.hi[0] + m && y > b.lo[1] - m && y < b.hi[1] + m && z > b.lo[2] - m && z < b.hi[2] + m; })); };
    return { boxes, held, near };
  }
  /** Is a tuft standing on something (the ground, or a held stone); is a leaf against a held stone. */
  tuftOk(t, near) { return Math.abs(t[1] - (this.trueGround || this.ground)(t[0], t[2])) < 0.15 || near(t[0], t[1], t[2], 0.12); }
  leafOk(l, near) { return near(l[0], l[1], l[2], this.leafNear || 0.45); }
  /**
   * The last pass: a stone nothing holds up has fallen, and the ivy and grass that were on it with it (the rules that lay
   * the stones should leave few; `dropped` says how many). So no ruin has anything hanging in the air.
   */
  settle() {
    const { held, near } = this.support();
    const keepRun = (src, runs, dims) => { const out = Object.fromEntries(Object.keys(src).map((k) => [k, []])), moved = []; for (const [a, b] of runs) { const start = out.p.length / 3; for (const k of Object.keys(src)) { const d = dims[k]; for (let q = a * d; q < b * d; q++) out[k].push(src[k][q]); } moved.push([start, out.p.length / 3]); } return { out, moved }; };
    const sd = { p: 3, n: 3, c: 3, u: 2 }, gd = { p: 3, n: 3, c: 3 };
    const keptStones = this.pieces.filter((_, i) => held[i]);
    this.dropped = { stones: this.pieces.length - keptStones.length, of: this.pieces.length };
    const st = keepRun(this.s, keptStones, sd); this.s = st.out; this.pieces = st.moved;
    const tufts = this.tuftAt.filter((t) => this.tuftOk(t, near)), leaves = this.leafAt.filter((l) => this.leafOk(l, near));
    this.dropped.tufts = this.tuftAt.length - tufts.length; this.dropped.leaves = this.leafAt.length - leaves.length;
    const gr = keepRun(this.gr, [...tufts, ...leaves].map((t) => [t[3], t[4]]), gd); this.gr = gr.out;
    let k = 0; for (const t of tufts) { [t[3], t[4]] = gr.moved[k++]; } for (const l of leaves) { [l[3], l[4]] = gr.moved[k++]; }
    this.tuftAt = tufts; this.leafAt = leaves;
    this.top = 0; for (let q = 1; q < this.s.p.length; q += 3) this.top = Math.max(this.top, this.s.p[q]);
  }
  /** For tests: what would hang in the air now (after settle(), nothing should). */
  floatingParts() {
    const { boxes, held, near } = this.support(), out = { stones: 0, tufts: 0, leaves: 0, at: null };
    boxes.forEach((b, i) => { if (!held[i]) { out.stones++; out.at = out.at || b.lo.map((v, c) => +((v + b.hi[c]) / 2).toFixed(1)); if (this.check === 'list') (out.list ||= []).push([this.tags[i], ...[...b.lo, ...b.hi].map((v) => +v.toFixed(2)), +this.ground((b.lo[0] + b.hi[0]) / 2, (b.lo[2] + b.hi[2]) / 2).toFixed(2), boxes.map((q, j) => [q, j]).filter(([q]) => q.lo[0] < b.hi[0] + 0.1 && b.lo[0] < q.hi[0] + 0.1 && q.lo[2] < b.hi[2] + 0.1 && b.lo[2] < q.hi[2] + 0.1 && q.lo[1] < b.hi[1] + 0.3 && b.lo[1] < q.hi[1] + 0.3 && q !== b).map(([q, j]) => `${this.tags[j]} ${held[j] ? 'H' : '-'} y${q.lo[1].toFixed(2)}..${q.hi[1].toFixed(2)}`).join('; ')]); } });
    out.tufts = this.tuftAt.filter((t) => !this.tuftOk(t, near)).length; if (this.check === 'list') out.tuftList = this.tuftAt.filter((t) => !this.tuftOk(t, near)).map((t) => [t[5], ...t.slice(0, 3).map((v) => +v.toFixed(2)), +(this.trueGround || this.ground)(t[0], t[2]).toFixed(2)]); out.leaves = this.leafAt.filter((l) => !this.leafOk(l, near)).length;
    return out;
  }
  build(radius, kind) { const it = this.buildSteps(radius, kind); let r; while (!(r = it.next()).done); return r.value; }
  /** build(), a step at a time (the checks, then each mesh). */
  *buildSteps(radius, kind) {
    const before = this.check ? this.floatingParts() : null; // (for tests: what the laying rules left unheld)
    if (this.check === 'paint') { // (for tools/ruin-view.mjs PAINT=1: what would fall shown red, nothing taken away)
      const { held, near } = this.support();
      this.pieces.forEach(([a, b], i) => { if (!held[i]) for (let k = a; k < b; k++) this.s.c.splice(k * 3, 3, 1, 0.05, 0.05); });
      this.leafAt.forEach((l) => { if (!this.leafOk(l, near)) for (let k = l[3]; k < l[4]; k++) this.gr.c.splice(k * 3, 3, 1, 0.1, 0.9); });
      this.dropped = { stones: 0, of: this.pieces.length };
    } else if (!this.exact) this.settle(); // (a building laid from a plan knows exactly what holds each stone: world/masonry.js)
    const M = mats(), g = new THREE.Group();
    const mk = (b, mat, uv) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; return m;
    };
    yield;
    const VMAX = 60000, nv = this.s.p.length / 3; // (a castle's tens of thousands of stones: in pieces of 20,000 triangles, one a step)
    if (nv <= VMAX) g.add(mk(this.s, M.stone, true));
    else for (let a = 0; a < nv; a += VMAX) { const b = Math.min(nv, a + VMAX), S = this.s; g.add(mk({ p: S.p.slice(a * 3, b * 3), n: S.n.slice(a * 3, b * 3), c: S.c.slice(a * 3, b * 3), u: S.u.slice(a * 2, b * 2) }, M.stone, true)); yield; }
    yield;
    yield;
    if (this.gr.p.length) { const m = mk(this.gr, M.green, false); m.castShadow = false; g.add(m); }
    const floating = this.check ? (yield, this.floatingParts()) : undefined;
    return { group: g, radius, height: this.top, blocks: this.blocks, kind, floating, unheld: before || undefined, dropped: this.dropped };
  }
}

const wrapA = (a) => Math.abs(((a + Math.PI) % TAU + TAU) % TAU - Math.PI); // (an angle's distance from 0, 0..pi)

/**
 * A run of wall: from (x0, z0) along (dx, dz) for `len` m, `thick` m through, its height along it given by `hAt(t)`
 * (t 0..1); openings: [{ t0, t1, y0, y1, arch }] (a window or a door; `arch`, its head arched, else a lintel stone).
 * Laid in courses of the ruin's own height, the joints staggered.
 */
function wall(M, x0, z0, dx, dz, len, thick, hAt, openings = [], courseH = 0.5) {
  const nx = -dz, nz = dx, ry = Math.atan2(-dz, dx);
  const tallest = Math.max(...Array.from({ length: 41 }, (_, i) => hAt(i / 40)));
  // (each opening's sill and head on a course line; if the wall over it has fallen too low to hold its arch or lintel, it is
  // open to the top, a breach, so nothing is left over it on air)
  for (const o of openings) {
    o.y0 = Math.round(o.y0 / courseH) * courseH; o.y1 = Math.max(o.y0 + 2 * courseH, Math.round(o.y1 / courseH) * courseH);
    const r = (o.t1 - o.t0) * len * 0.5, h = hAt((o.t0 + o.t1) / 2);
    o.breach = o.arch ? h < o.y1 + r + 0.3 : h < o.y1 + 2 * courseH;
  }
  // (where a course is open: along a window or door below its head, under an arch's curve, the lintel's own course a
  // little wider than its opening, and a breach all the way up; the course's stones are cut to these, not dropped)
  const blocked = (y) => {
    const out = [];
    for (const o of openings) {
      const oa = o.t0 * len, ob = o.t1 * len, r = (ob - oa) / 2, mid = (oa + ob) / 2;
      if (y + courseH <= o.y0 + 0.05) continue;
      if (y < o.y1 - 0.01 || o.breach) { out.push([oa, ob]); continue; }
      if (!o.arch) { if (Math.abs(y - o.y1) < 0.01) out.push([oa - 0.35, ob + 0.35]); continue; }
      const dy = y - o.y1; // (under the arch: the curve's width at the course's foot, and the ring of wedge stones round it)
      if (dy < r + 0.4) { const h = Math.sqrt(Math.max(0, (r + 0.4) ** 2 - dy * dy)); out.push([mid - h, mid + h]); }
    }
    return out;
  };
  const cut = (a, b, spans) => { let parts = [[a, b]]; for (const [p, q] of spans) parts = parts.flatMap(([u, w]) => (q <= u || p >= w ? [[u, w]] : [[u, Math.min(w, p)], [Math.max(u, q), w]].filter(([m, n]) => n - m > 0))); return parts; };
  for (let c = 0; c * courseH < tallest; c++) {
    const y = c * courseH, spans = blocked(y);
    let s = c % 2 ? -M.r(0.3, 0.6) : 0; // (each course starts part a stone along: the joints do not line up)
    while (s < len) {
      const w = M.r(0.8, 1.7) * courseH / 0.55, a0 = Math.max(0, s), b0 = Math.min(len, s + w);
      s += w;
      for (const [a, b] of cut(a0, b0, spans)) {
        if (b - a < 0.25) continue;
        const top = hAt((a + b) / 2 / len);
        if (y + courseH > top + 0.05) continue;
        if (M.R() < 0.035 && y > 1) continue; // (a stone missing here and there)
        const mx = x0 + dx * (a + b) / 2, mz = z0 + dz * (a + b) / 2, isTop = y + 2 * courseH > top;
        M.stone(b - a, courseH, thick * M.r(0.92, 1.02), mx + nx * M.r(-0.04, 0.04), y, mz + nz * M.r(-0.04, 0.04), ry, isTop ? 1 : 0.15);
      }
    }
  }
  // the heads of the openings: wedge stones round an arch, or one long stone across
  for (const o of openings) {
    const r = (o.t1 - o.t0) * len * 0.5, tc = (o.t0 + o.t1) / 2, cx = x0 + dx * tc * len, cz = z0 + dz * tc * len;
    if (o.breach) continue; // (its head fell with the wall over it)
    if (!o.arch) { M.stone(r * 2 + 0.7, courseH, thick * 1.03, cx, o.y1, cz, ry, 0.4); continue; }
    const n = Math.max(5, Math.round(r * 5));
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI, rr = r + 0.18, px = cx + dx * Math.cos(a) * rr, py = o.y1 + Math.sin(a) * rr, pz = cz + dz * Math.cos(a) * rr;
      const first = M.s.p.length / 3, last = M.stone((Math.PI * rr) / (n + 1) + 0.02, 0.4, thick * 1.03, px, py - 0.2, pz, ry, 0.3);
      M.turn(first, last, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(nx, 0, nz), a - Math.PI / 2), new THREE.Vector3(px, py, pz));
    }
  }
  // what stands in your way: circles along it
  for (let t = 0.5; t < len; t += Math.max(0.8, thick)) if (hAt(t / len) > 0.6) M.block(x0 + dx * t, z0 + dz * t, Math.max(0.55, thick * 0.6));
  return { nx, nz };
}

/** A round tower of radius `rad`, `hAt(a)` its height round it; slits for windows, a door facing `door`. */
function roundTower(M, cx, cz, rad, hAt, door, thick = 0.85) {
  const courseH = M.r(0.5, 0.7), n = Math.max(9, Math.round((TAU * rad) / M.r(1, 1.4))), slits = 2 + Math.floor(M.R() * 3), slitY = M.r(2.8, 4);
  const tallest = Math.max(...Array.from({ length: 36 }, (_, i) => hAt((i / 36) * TAU)));
  const doorTop = Math.ceil(2.2 / courseH) * courseH, doorHead = hAt(door) >= doorTop + 2 * courseH;
  for (let c = 0; c * courseH < tallest; c++) {
    const y = c * courseH, off = (c % 2) * 0.5;
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * TAU, top = hAt(a);
      if (y + courseH > top + 0.05) continue;
      const dd = wrapA(a - door);
      if (dd < 0.75 / rad && (y < doorTop || !doorHead)) continue; // (the door; open to the top if the wall over it is gone)
      if (doorHead && dd < 1.1 / rad && Math.abs(y - doorTop) < 0.01) continue; // (the lintel's course)
      if (y > slitY && y < slitY + 1.4 && Array.from({ length: slits }, (_, k) => door + Math.PI * 0.4 + (k / slits) * TAU * 0.8).some((sa) => wrapA(a - sa) < 0.5 / rad)) continue; // (slits)
      if (y > 1 && M.R() < 0.03) continue;
      M.stone((TAU * rad) / n + 0.05, courseH, thick, cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad, -a + Math.PI / 2, y + 2 * courseH > top ? 1 : 0.15);
    }
  }
  // the door's lintel
  if (doorHead) M.stone(2.1, courseH, thick * 1.05, cx + Math.cos(door) * rad, doorTop, cz + Math.sin(door) * rad, -door + Math.PI / 2, 0.4);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (wrapA(a - door) > 0.5) M.block(cx + Math.cos(a) * rad, cz + Math.sin(a) * rad, 0.7); }
  return tallest;
}

/** The ivy on a straight wall: a few curtains from its top, on the face looking along (nx, nz). */
function ivyOn(M, x0, z0, dx, dz, len, hAt, nx, nz, n, thick) {
  for (let i = 0; i < n; i++) {
    const t = M.r(0.08, 0.92), h = hAt(t);
    if (h < 1.5) continue;
    M.ivy(x0 + dx * t * len + nx * thick / 2, h, z0 + dz * t * len + nz * thick / 2, nx, nz, dx, dz, h * M.r(0.5, 0.95), M.r(0.4, 0.8), Math.round(M.r(40, 80)));
  }
}

/** A broken height along a wall (t 0..1 to metres): high in places, fallen to a stump in others, stepped as stones fall. */
function brokenTop(M, H, low = 0.25, courseH = 0.5) {
  const n = 3 + Math.floor(M.R() * 4), k = Array.from({ length: n + 1 }, () => low + (1 - low) * M.R() ** 0.8);
  k[1 + Math.floor(M.R() * (n - 1))] = 1;
  return (t) => { const f = t * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, s = u * u * (3 - 2 * u); return Math.round((H * (k[i] + (k[i + 1] - k[i]) * s)) / courseH) * courseH; };
}
/** A gable end: the wall rising to a peak in its middle, its tip broken off, maybe a fall in one shoulder. */
function gableTop(M, H, courseH = 0.5) {
  const eaves = H * M.r(0.5, 0.65), tip = H * M.r(0.82, 1), bite = M.R() < 0.6 ? M.r(0.15, 0.85) : -1, bw = M.r(0.1, 0.2), bd = M.r(0.3, 0.6);
  return (t) => { let h = eaves + (H - eaves) * (1 - Math.abs(t - 0.5) * 2); h = Math.min(h, tip); if (bite >= 0 && Math.abs(t - bite) < bw) h *= 1 - bd * (1 - Math.abs(t - bite) / bw); return Math.round(h / courseH) * courseH; };
}

// ───────────── the kinds ─────────────

/** An arcade: one to three arches on pillars, round or pointed, whole or part fallen. */
function arcade(M) {
  const count = M.pick([1, 1, 2, 2, 3]), P = M.r(1, 1.5), span = Math.min(M.r(3, 4.8), (SPAN - P) / count - P), H = M.r(3.6, 5.4), pointed = M.R() < 0.35;
  const step = span + P, x0 = -(count * step) / 2, courseH = M.r(0.45, 0.6);
  // how far it stands: the pillars' heights, the whole of it on some, falling away toward one end on others
  const fallSide = M.R() < 0.5 ? 0 : count, gone = M.R() < 0.3 ? 0 : M.r(0.3, 1.2);
  const pillarH = Array.from({ length: count + 1 }, (_, i) => { const d = Math.abs(i - fallSide) / Math.max(1, count); return d < gone / Math.max(1, count) * 0.9 && gone > 0 ? H * M.r(0.3, 0.75) : H; });
  for (let i = 0; i <= count; i++) {
    const x = x0 + i * step, h = pillarH[i];
    for (let y = 0, c = 0; y < h - 0.1; y += courseH, c++) {
      // (each course two stones, laid crosswise course by course)
      const m = y + courseH * 2 > h ? 1 : 0.2;
      if (c % 2) { M.stone(P, courseH, P / 2, x, y, -P / 4, 0, m); M.stone(P, courseH, P / 2, x, y, P / 4, 0, m); }
      else { M.stone(P / 2, courseH, P, x - P / 4, y, 0, 0, m); M.stone(P / 2, courseH, P, x + P / 4, y, 0, 0, m); }
    }
    M.stone(P * 1.3, 0.4, P * 1.3, x, -0.15, 0, 0, 0.6); // (its footing)
    if (h >= H - 0.01) M.stone(P * 1.15, 0.3, P * 1.15, x, H - 0.05, 0, 0, 0.5); // (the impost the arch springs from)
    M.block(x, 0, P * 0.75);
    if (M.R() < 0.7) M.ivy(x + M.r(-0.3, 0.3), h, P / 2, 0, 1, 1, 0, h * M.r(0.5, 0.9), 0.35, 60);
    if (M.R() < 0.4) M.ivy(x + M.r(-0.3, 0.3), h, -P / 2, 0, -1, 1, 0, h * M.r(0.4, 0.8), 0.35, 40);
    M.tuft(x - P * 0.6, 0, P * 0.6, 0.42, 9); M.tuft(x + P * 0.5, 0, -P * 0.6, 0.42, 9);
  }
  // each arch: wedge stones round its curve, from the pillars still at full height; a stone with none under it has fallen
  const ri = span / 2, n = Math.max(7, Math.round(span * 2.4));
  // (a pointed arch: two arcs of radius R2, each centred d off toward the other side, meeting at a point over the middle)
  const R2 = ri * M.r(1.35, 1.7), d = R2 - ri, thMax = Math.acos(d / R2);
  const along = pointed ? 2 * R2 * thMax : Math.PI * ri, wedge = (along * (ri + P / 2)) / ri / (n + 1) - 0.03;
  const curve = (t) => {
    if (!pointed) { const a = t * Math.PI; return [Math.cos(a) * ri, Math.sin(a) * ri, a]; }
    const th = (t < 0.5 ? t : 1 - t) * 2 * thMax;
    return t < 0.5 ? [-d + R2 * Math.cos(th), R2 * Math.sin(th), th] : [d - R2 * Math.cos(th), R2 * Math.sin(th), Math.PI - th];
  };
  for (let i = 0; i < count; i++) {
    const cx = x0 + i * step + step / 2, left = pillarH[i] >= H - 0.01, right = pillarH[i + 1] >= H - 0.01;
    if (!left && !right) continue;
    const stones = [];
    for (let k = 0; k <= n; k++) { const [x, y, ang] = curve((k + 0.5) / (n + 1)); stones.push([cx + x, H + 0.25 + y, ang]); }
    // (an arch stands whole or not at all: take one stone and it falls, but for its springers, the lowest stone or two on
    // each side, held by the pillar under them; the list runs from the right-hand pillar, where the curve starts)
    const whole = left && right && M.R() < 0.7, lay = ([x, y, ang]) => M.stone(wedge, P * 0.9, P * 0.95, x, y, 0, 0, 0.8, 0, ang - Math.PI / 2);
    if (whole) stones.forEach(lay);
    else {
      if (right) stones.slice(0, 1 + Math.floor(M.R() * 2)).forEach(lay);
      if (left) stones.slice().reverse().slice(0, 1 + Math.floor(M.R() * 2)).forEach(lay);
    }
  }
  M.rubble(x0 + fallSide * step, 0, 0.5, 4, 6 + count * 4, 0.6);
  M.rubble(0, 0, 1, count * step / 2 + 3, 4 + count * 2, 0.5);
  M.tufts(6 + count * 3, x0 - 1, -x0 + 1, -2, 2);
  return M.build(count * step / 2 + 5, 'arcade');
}

/** A colonnade: fluted columns in one row or two on a broken floor, lintels across those still standing, fallen drums. */
function colonnade(M) {
  const rows = M.R() < 0.4 ? 2 : 1, gap = M.r(2.6, 3.4), n = Math.min(3 + Math.floor(M.R() * 5), Math.floor((SPAN - 1.5) / gap)), H = M.r(4.2, 6), dr = M.r(0.4, 0.55), fall = M.r(0.25, 0.6);
  const L = n * gap + 1.5, Wd = rows === 2 ? gap * 1.6 + 3 : 5, flutes = M.pick([8, 10, 12]);
  // the floor: slabs, some cracked, tipped or gone, grass in the cracks; a step round its edge
  const slab = M.r(1.2, 1.7);
  for (let x = -L / 2; x < L / 2 - 0.4; x += slab) for (let z = -Wd / 2; z < Wd / 2 - 0.4; z += slab) {
    if (M.R() < 0.16) { M.tuft(x + slab / 2, 0.05, z + slab / 2, 0.32, 9); continue; }
    M.stone(slab, 0.35, slab, x + slab / 2, 0, z + slab / 2, M.r(-0.03, 0.03), 0.4, M.r(-0.04, 0.04), M.r(-0.04, 0.04));
    if (M.R() < 0.3) M.tuft(x + M.r(0.1, slab - 0.1), 0.33, z + (M.R() < 0.5 ? 0.1 : slab - 0.1), 0.25, 5);
  }
  const standing = [];
  const rowZ = rows === 2 ? [-gap * 0.8, gap * 0.8] : [0];
  rowZ.forEach((z, ri) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * gap, broken = M.R() < fall, h = broken ? H * M.r(0.2, 0.7) : H;
      if (broken && M.R() < 0.25) { M.stone(1.3, 0.35, 1.3, x, 0.35, z, 0, 0.9); continue; } // (gone, but for its base)
      M.stone(1.3, 0.35, 1.3, x, 0.35, z, 0, 0.5); // (its base)
      // the shaft: drums, fluted, each a little out of line
      let y = 0.7;
      while (y < h - 0.1) {
        const dh = Math.min(M.r(0.8, 1.2), h - y), geo = new THREE.CylinderGeometry(dr * 0.97, dr, dh - 0.03, flutes * 2, 1).toNonIndexed(), p = geo.attributes.position;
        for (let k = 0; k < p.count; k++) { const px = p.getX(k), pz = p.getZ(k), f = 1 - 0.08 * (0.5 + 0.5 * Math.cos(Math.atan2(pz, px) * flutes)); if (Math.hypot(px, pz) > 0.01) { p.setX(k, px * f); p.setZ(k, pz * f); } }
        geo.computeVertexNormals();
        M.geo(geo, x + M.r(-0.03, 0.03), y + dh / 2, z + M.r(-0.03, 0.03), y + dh + 0.5 > h ? 0.9 : 0.1, TAU * dr);
        y += dh;
      }
      if (!broken) { M.stone(0.95, 0.22, 0.95, x, h - 0.2, z, 0, 0.3); M.stone(1.25, 0.3, 1.25, x, h, z, 0, 0.8); standing.push([ri, i]); } // (its capital)
      else if (M.R() < 0.75) { const a = M.r(-0.6, 0.6), sx = M.R() < 0.5 ? 1 : -1; for (let k = 0; k < 2 + Math.floor(M.R() * 2); k++) M.geo(new THREE.CylinderGeometry(dr, dr, 0.95, flutes * 2).rotateZ(Math.PI / 2).rotateY(a).toNonIndexed(), x + sx * (1.4 + k * 1.0 * Math.cos(a)), M.ground(x + sx * (1.4 + k * Math.cos(a)), z + (rows === 2 ? 0 : 2) - k * Math.sin(a)) + dr - 0.15, z + (rows === 2 ? 0 : 2) - k * 1.0 * Math.sin(a), 0.9, TAU * dr); }
      M.block(x, z, dr + 0.25);
      if (M.R() < 0.45) M.ivy(x, h, z + dr, 0, 1, 1, 0, h * M.r(0.5, 0.85), 0.25, 40);
    }
  });
  // lintels across neighbours still standing in a row
  const has = (ri, i) => standing.some(([a, b]) => a === ri && b === i);
  rowZ.forEach((z, ri) => { for (let i = 0; i + 1 < n; i++) if (has(ri, i) && has(ri, i + 1) && M.R() < 0.7) M.stone(gap + 0.9, 0.6, 1.1, ((i + 0.5) - (n - 1) / 2) * gap, H + 0.3, z, 0, 1); });
  M.rubble(0, 0, Math.max(L, Wd) / 2, Math.max(L, Wd) / 2 + 3, 10, 0.55);
  M.tufts(10, -L / 2 - 1, L / 2 + 1, -Wd / 2 - 1, Wd / 2 + 1, 0.4);
  return M.build(Math.hypot(L, Wd) / 2 + 3, 'colonnade');
}

/** Openings along a wall of length `len`: arched windows high up and maybe a door, spaced so they do not meet. */
function openingsFor(M, len, H) {
  const out = [], winW = M.r(0.9, 1.5), winY = M.r(2.6, 3.4), winH = M.r(1, 1.6), arch = M.R() < 0.75, wins = Math.max(0, Math.min(Math.floor((len - 2) / 3), Math.floor(M.r(0, 3.99))));
  for (let i = 0; i < wins; i++) { const c = (i + 0.5 + M.r(-0.15, 0.15)) / wins; out.push({ t0: c - winW / 2 / len, t1: c + winW / 2 / len, y0: winY, y1: winY + winH, arch }); }
  if (M.R() < 0.65) { // (a door below, between the windows)
    const dw = M.r(1.2, 1.8), c = wins ? (Math.floor(M.R() * (wins + 1)) / wins) * 0.8 + 0.1 : M.r(0.3, 0.7);
    if (!out.some((o) => Math.abs((o.t0 + o.t1) / 2 - c) * len < 0.2)) out.push({ t0: c - dw / 2 / len, t1: c + dw / 2 / len, y0: 0, y1: M.r(1.9, 2.4), arch: M.R() < 0.6 });
  }
  return out.filter((o) => o.t0 > 0.04 && o.t1 < 0.96 && o.y1 < H - 0.5);
}

/** A broken wall: windows and a door, its top fallen away in steps or a gable end; maybe a corner of the room it was. */
function ruinWall(M) {
  const len = M.r(8, 13), H = M.r(5, 8), thick = M.r(0.8, 1.2), courseH = M.r(0.5, 0.72), x0 = -len / 2;
  const hAt = M.R() < 0.3 ? gableTop(M, H, courseH) : brokenTop(M, H, 0.25, courseH);
  const { nx, nz } = wall(M, x0, 0, 1, 0, len, thick, hAt, openingsFor(M, len, H), courseH);
  ivyOn(M, x0, 0, 1, 0, len, hAt, nx, nz, 1 + Math.floor(M.R() * 4), thick); ivyOn(M, x0, 0, 1, 0, len, hAt, -nx, -nz, Math.floor(M.R() * 3), thick);
  // stubs of the side walls, as of a room once: at one end, both or none, going back one way
  const back = M.R() < 0.5 ? 1 : -1, ends = M.pick([[0], [1], [0, 1], []]);
  for (const e of ends) {
    const sl = M.r(2.5, 4.5), side = brokenTop(M, H * M.r(0.4, 0.8), 0.15, courseH), sx = e ? -x0 - thick / 2 : x0 + thick / 2;
    wall(M, sx, back * thick / 2, 0, back, sl, thick, (t) => Math.min(side(t), hAt(e ? 0.98 : 0.02)) * (1 - 0.5 * t), [], courseH);
  }
  M.tufts(12, x0, -x0, -1.4, 1.4);
  M.rubble(0, back * 2, 1, len / 2 + 2, 14 + Math.floor(M.R() * 10), 0.6);
  return M.build(len / 2 + 4, 'wall');
}

/** A tower, round or square, its top fallen away on one side: slits, a door, rubble where its top came down. */
function ruinTower(M) {
  const square = M.R() < 0.35, rad = M.r(2.2, 3.3), H = M.r(8, 13), fall = M.R() * TAU, low = M.r(0.25, 0.55), sharp = M.r(0.5, 1.4), door = fall + Math.PI + M.r(-1, 1);
  const hAt = (a) => Math.round((H * (low + (1 - low) * (wrapA(a - fall) / Math.PI) ** sharp)) / 0.5) * 0.5;
  let crown = 0;
  if (square) {
    const S = rad * 1.8, thick = 1, courseH = M.r(0.5, 0.7);
    // (four walls, each its height from where it faces the fall; the door in the side away from it)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU, dx = -Math.sin(a), dz = Math.cos(a), ox = Math.cos(a) * S / 2 - dx * S / 2, oz = Math.sin(a) * S / 2 - dz * S / 2;
      const hh = (t) => hAt(Math.atan2(oz + dz * t * S, ox + dx * t * S));
      const facing = wrapA(a - door) < Math.PI / 4;
      const op = facing ? [{ t0: 0.38, t1: 0.62, y0: 0, y1: 2.3, arch: M.R() < 0.6 }] : [{ t0: 0.44, t1: 0.56, y0: M.r(3, 4.5), y1: M.r(5, 6), arch: false }];
      const { nx, nz } = wall(M, ox, oz, dx, dz, S, thick, hh, op, courseH);
      if (!facing && M.R() < 0.6) ivyOn(M, ox, oz, dx, dz, S, hh, -nx, -nz, 2, thick);
      crown = Math.max(crown, hh(0.5));
    }
  } else {
    crown = roundTower(M, 0, 0, rad, hAt, door);
    for (let i = 0; i < 2 + Math.floor(M.R() * 4); i++) { const a = fall + Math.PI + M.r(-1.8, 1.8), h = hAt(a); M.ivy(Math.cos(a) * (rad + 0.45), h, Math.sin(a) * (rad + 0.45), Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), h * M.r(0.5, 0.9), 0.5, 70); }
  }
  M.rubble(Math.cos(fall) * (rad + 2.5), Math.sin(fall) * (rad + 2.5), 0, 3.5, 14 + Math.floor(M.R() * 10), 0.65); // (where its top came down)
  for (let i = 0; i < 10; i++) { const a = M.R() * TAU; M.tuft(Math.cos(a) * (rad + 0.8), 0, Math.sin(a) * (rad + 0.8), 0.45, 8); }
  void crown;
  return M.build(rad + 7, 'tower');
}

/** A keep: a broken wall with its windows, a round tower at one end or both. */
function ruinKeep(M) {
  // (wall and towers together at most SPAN m end to end, centred, so the path round the place passes clear of it)
  const both = M.R() < 0.3, ends = both ? [-1, 1] : [M.R() < 0.5 ? -1 : 1], rads = ends.map(() => (both ? M.r(2.1, 2.6) : M.r(2.3, 3.1)));
  const out = rads.map((r) => r * 1.6), len = Math.min(M.r(8, 12), SPAN - out.reduce((a, q) => a + q, 0)), H = M.r(5.5, 7.5), thick = M.r(0.95, 1.2), courseH = M.r(0.5, 0.7);
  const left = ends.includes(-1) ? out[0] : 0, right = ends.includes(1) ? out[out.length - 1] : 0, x0 = -(left + len + right) / 2 + left;
  const hAt = brokenTop(M, H, 0.3, courseH);
  const { nx, nz } = wall(M, x0, 0, 1, 0, len, thick, (t) => ((left && t < 0.06) || (right && t > 0.94) ? H : hAt(t)), openingsFor(M, len, H), courseH);
  ivyOn(M, x0, 0, 1, 0, len, hAt, nx, nz, 1 + Math.floor(M.R() * 3), thick); ivyOn(M, x0, 0, 1, 0, len, hAt, -nx, -nz, Math.floor(M.R() * 3), thick);
  ends.forEach((end, k) => {
    const rad = rads[k], TH = H * M.r(1.3, 1.8), fall = M.R() * TAU, low = M.r(0.4, 0.7), cx = end < 0 ? x0 - rad * 0.6 : x0 + len + rad * 0.6;
    roundTower(M, cx, 0, rad, (a) => Math.round((TH * (low + (1 - low) * wrapA(a - fall) / Math.PI)) / 0.5) * 0.5, end > 0 ? 0 : Math.PI);
    for (let i = 0; i < 1 + Math.floor(M.R() * 3); i++) { const a = M.r(-1.4, 1.4) + (end > 0 ? 0 : Math.PI), h = TH * low; M.ivy(cx + Math.cos(a) * (rad + 0.45), h, Math.sin(a) * (rad + 0.45), Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), h * 0.85, 0.5, 70); }
    M.rubble(cx + Math.cos(fall) * (rad + 1.5), Math.sin(fall) * (rad + 1.5), 0, 2.5, 10, 0.6);
  });
  M.tufts(12, -SPAN / 2, SPAN / 2, -1.5, 1.5);
  M.rubble(0, 0, 1.4, SPAN / 2 + 1, 12, 0.65);
  return M.build(SPAN / 2 + 4, 'keep');
}

const MAKERS = { arcade, colonnade, wall: ruinWall, tower: ruinTower, keep: ruinKeep };
// (how often each kind: the plains have every kind; the desert's sandstone ruins are temples and their walls, few towers)
const ODDS = { plains: [['arcade', 3], ['colonnade', 2], ['wall', 3], ['tower', 2], ['keep', 2]], desert: [['arcade', 3], ['colonnade', 4], ['wall', 3], ['tower', 1]] };

/** The ruin for a site's number `variant` (any whole number), in sandstone if `sandy`: its kind and every stone from it. */
export function ruinFor(variant, sandy = false, { kind = null, ground = null, check = false } = {}) {
  const seed = (Math.imul(variant + 1, 2654435761) ^ (sandy ? 0x5a17 : 0x3e1)) >>> 0, R = mulberry32(seed);
  if (!kind) { const odds = ODDS[sandy ? 'desert' : 'plains'], sum = odds.reduce((a, [, w]) => a + w, 0); let x = R() * sum; kind = odds.find(([, w]) => (x -= w) < 0)[0]; }
  const M = new Mason(seed ^ 0x9e37, sandy, ground);
  M.check = check; // (for tests: say what would float, world/ruins.js floatingParts)
  return MAKERS[kind](M);
}
export const RUIN_KINDS = Object.keys(MAKERS);

/** The ground under a building looked up on a grid (every `S` metres), each corner of it once, when it is first asked for, and read between: a stone
 * asks for it many times. */
export function gridded(ground, S = 0.5) {
  const known = new Map(), at = (i, j) => { const k = i * 8192 + j; let h = known.get(k); if (h === undefined) known.set(k, h = ground(i * S, j * S)); return h; };
  return (x, z) => {
    const i = Math.floor(x / S), j = Math.floor(z / S), a = x / S - i, b = z / S - j;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

const LICHEN = [[0.72, 0.78, 0.46], [0.9, 0.9, 0.84], [0.9, 0.56, 0.22]]; // (yellow-green, grey-white and orange crusts)
/** Intervals [[a, b], ...] less the stretches the stones in `list` cover. */
const minus = (iv, list) => list.reduce((parts, q) => parts.flatMap(([a, b]) => (q.b <= a || q.a >= b ? [[a, b]] : [[a, Math.min(b, q.a)], [Math.max(a, q.b), b]].filter(([p, r]) => r - p > 0.02))), iv);

/**
 * What the weather has done to a building's stones (docs/ruins.md step 4), with its own random numbers so the ruin itself
 * (what stands, what fell and where it lies) is as it was:
 * - wear(i): how stained stone i is under a sill, a string course or a broken top above it ([top, foot]), and its lichen;
 * - bevel(s, y): how worn its edges are, more with age and height (none in Low);
 * - bare(s): where its top is open to the sky though stone was laid on it, a broken top: where turf grows.
 */
function* weathering(plan, stones, keep, sink, age, low) { // (a generator: it stops every 150 stones, for buildingSteps)
  const ch = plan.style.courseH, runs = Object.fromEntries(plan.runs.map((r) => [r.id, r])), R = mulberry32((plan.seed ^ 0x9a0e) >>> 0);
  const all = new Map(), kept = new Map(), put = (m, s) => { const k = s.run * 1000 + s.c; if (!m.has(k)) m.set(k, []); m.get(k).push(s); };
  stones.forEach((s, i) => { if (s.c >= 0) { put(all, s); if (keep[i]) put(kept, s); } });
  const band = (s) => (q) => q.n0 < s.n1 - 0.01 && q.n1 > s.n0 + 0.01;
  const bare = (s) => {
    if (s.c < 0) return [];
    const f = band(s), laid = (all.get(s.run * 1000 + s.c + 1) || []).filter(f), still = kept.get(s.run * 1000 + s.c + 1) || []; // (open to the sky: nothing left over it right through the wall, not a robbed hole in a face)
    const under = minus([[s.a, s.b]], minus([[s.a, s.b]], laid).map(([a, b]) => ({ a, b }))); // (what was under stone)
    return minus(under, still).filter(([a, b]) => b - a > 0.1);
  };
  const sides = (s) => { const t = runs[s.run].t, out = []; if (s.n1 > t / 2 - 0.08) out.push(1); if (s.n0 < -t / 2 + 0.08) out.push(-1); return out; };
  // (what water runs down from: a sill, a string course, a broken top; per run and face)
  const src = new Map(), add = (run, side, a, b, y, k) => { const key = run * 2 + (side > 0 ? 1 : 0); if (!src.has(key)) src.set(key, []); src.get(key).push([a, b, y, k]); };
  for (let i = 0; i < stones.length; i++) {
    if (i % 150 === 149) yield;
    const s = stones[i];
    if (!keep[i] || s.c < 0) continue;
    const y = (s.c + 1) * ch - sink, sd = s.kind === 'core' ? [1, -1] : sides(s);
    if (s.kind === 'sill') for (const d of sd) add(s.run, d, s.a, s.b, y, 1);
    if (s.band) for (const d of sd) add(s.run, d, s.a, s.b, y, 0.7);
    for (const [a, b] of bare(s)) for (const d of sd) add(s.run, d, a, b, y, s.kind === 'core' ? 0.55 : 0.8);
  }
  const L = 0.5 + 1.5 * age, k = 0.2 + 0.8 * age;
  const wear = [];
  for (let i = 0; i < stones.length; i++) {
    if (i % 150 === 149) yield;
    const s = stones[i];
    const lichen = R() < 0.1 + 0.3 * age ? 0.1 + 0.25 * R() : 0, lc = LICHEN[R() < 0.15 ? 2 : R() < 0.5 ? 0 : 1];
    if (!keep[i] || s.c < 0) { wear.push({ lichen, lc, wet: null }); continue; }
    const y0 = s.c * ch - sink, y1 = y0 + ch; let top = 0, foot = 0;
    for (const d of sides(s)) for (const [a, b, y, str] of src.get(s.run * 2 + (d > 0 ? 1 : 0)) || []) {
      if (y <= y1 + 0.02) continue;
      const f = Math.max(0, Math.min(b, s.b) - Math.max(a, s.a)) / (s.b - s.a); if (!f) continue;
      top = Math.max(top, f * str * Math.exp(-(y - y1) / L)); foot = Math.max(foot, f * str * Math.exp(-(y - y0) / L));
    }
    wear.push({ lichen, lc, wet: top > 0.02 ? [Math.min(1, top * k), Math.min(1, foot * k)] : null });
  }
  const bevel = (s, y) => (low ? 0 : (s.dressed || s.band ? 0.008 + 0.03 * age : 0.015 + 0.055 * age) * (0.5 + 0.5 * Math.min(1, Math.max(0, y) / 5)));
  return { wear: (i) => wear[i], bevel, bare, kept };
}

/**
 * A building laid from its plan and ruined by its age (docs/ruins.md, steps 2 and 3; not yet set down in the world):
 * world/ruinplan.js plans it, world/masonry.js lays its stones, world/decay.js ruins it, and here each stone left
 * becomes a box. The rubble core shows where nothing hides it (in a whole building, nowhere). What fell lies in heaps at
 * the walls' feet, thrown out by how high it fell from; the ground has risen against the walls, burying the lowest
 * courses. Weathered (step 4): stained, mossed and lichened by where each face looks and what drips on it, its edges
 * worn; turf on its broken tops, ivy climbing its shady faces, now and then a sapling, grass about it (none of that in
 * the desert yet). `age`: 0 as it stood, 1 nearly gone (its own, from its number, if not given). `turn`: how it will be
 * turned where it stands (so it knows which way is north). `low`: the Low form (no worn edges, half the leaves and
 * grass; the same ruin). `check`: also say what holds each stone up, and what would float.
 */
/** How far off a building is drawn as its far form instead (metres; nearer on Low). */
export const FAR_AT = { full: 150, low: 100 };
/**
 * A building's far form (docs/ruins.md step 6): what still stands of each wall as plain boxes, 1.5 m along it and in
 * bands a metre high (an empty band leaves a gap, so a high window or a fallen middle shows), the lowest reaching down
 * into the ground. One mesh of some hundreds of triangles in the stone's colour, without its face; world/landmarks.js
 * shows it in place of the building from FAR_AT, never with it.
 */
function farForm(plan, stones, keep, sink, geo, M) {
  const P = [], N = [], C = [], side = M.base.map((v) => v * 0.68), top = M.base.map((v) => v * 0.8), BAND = 0.5, COL = 0.75;
  const quad = (a, b, c, d, col, mid) => { // (two triangles, turned to face away from the box's middle)
    const e1 = [0, 1, 2].map((k) => b[k] - a[k]), e2 = [0, 1, 2].map((k) => c[k] - a[k]);
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    const out = (a[0] - mid[0]) * n[0] + (a[1] - mid[1]) * n[1] + (a[2] - mid[2]) * n[2] > 0, q = out ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    if (!out) n = n.map((v) => -v);
    for (const p of q) { P.push(...p); N.push(...n); C.push(...col); }
  };
  for (const r of plan.runs) {
    const g = geo[r.id], seg = Math.max(1, Math.round(r.len / COL)), du = r.len / seg, cols = Array.from({ length: seg }, () => new Map());
    stones.forEach((s, i) => {
      if (!keep[i] || s.run !== r.id) return;
      const u0 = s.c >= 0 ? s.a : s.cu - s.w / 2, u1 = s.c >= 0 ? s.b : s.cu + s.w / 2, y0 = (s.c >= 0 ? s.c * plan.style.courseH : s.cy) - sink, y1 = y0 + (s.c >= 0 ? plan.style.courseH : s.h);
      if (y1 < 0.1) return;
      for (let j = Math.max(0, Math.floor(u0 / du)); j <= Math.min(seg - 1, Math.floor((u1 - 0.01) / du)); j++) {
        const a = Math.max(u0, j * du), b = Math.min(u1, (j + 1) * du); if (b <= a) continue;
        for (let k = Math.floor(Math.max(0, y0) / BAND); k <= Math.floor((y1 - 0.01) / BAND); k++) { const q = cols[j].get(k) || { top: 0, iv: [] }; q.top = Math.max(q.top, y1); q.iv.push([a, b]); cols[j].set(k, q); }
      }
    });
    // (a band of a column is filled where the stones in it, side by side, cover half its length or more: a pier of narrow
    // stones fills it, a stone only just reaching into it does not)
    for (const bands of cols) for (const [k, q] of bands) {
      q.iv.sort((p, r) => p[0] - r[0]); let len = 0, end = -Infinity;
      for (const [a, b] of q.iv) { if (b > end) { len += b - Math.max(a, end); end = b; } }
      if (len < du * 0.5) bands.delete(k); else bands.set(k, q.top);
    }
    cols.forEach((bands, j) => {
      const ks = [...bands.keys()].sort((a, b) => a - b), ua = j * du, ub = (j + 1) * du, t = r.t / 2;
      for (let q = 0; q < ks.length;) {
        let e = q; while (e + 1 < ks.length && ks[e + 1] === ks[e] + 1) e++;
        const c4 = [[ua, -t], [ub, -t], [ub, t], [ua, t]].map(([u, n]) => g.pos(u, n));
        const yb = ks[q] === 0 ? Math.min(...c4.map(([x, z]) => M.ground(x, z))) - 0.3 : ks[q] * BAND, yt = Math.min(bands.get(ks[e]), (ks[e] + 1) * BAND + 0.25);
        const lo = c4.map(([x, z]) => [x, yb, z]), hi = c4.map(([x, z]) => [x, yt, z]), mid = [c4.reduce((m, p) => m + p[0], 0) / 4, (yb + yt) / 2, c4.reduce((m, p) => m + p[1], 0) / 4];
        for (let f = 0; f < 4; f++) quad(lo[f], lo[(f + 1) % 4], hi[(f + 1) % 4], hi[f], side, mid);
        quad(hi[0], hi[1], hi[2], hi[3], top, mid);
        if (ks[q] > 0) quad(lo[0], lo[1], lo[2], lo[3], side, mid); // (the underside of a piece over a gap)
        q = e + 1;
      }
    });
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geom.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geom.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  geom.computeBoundingSphere();
  const m = new THREE.Mesh(geom, mats().far); m.castShadow = true; m.receiveShadow = true; m.name = 'far';
  return m;
}

/**
 * The building at a ruin site, as world/landmarks.js makes it (and the tests, the same way): its type picked from its
 * biome's list by the site's number (world/ruinplan.js planFor), turned as the site turns it, fitted to `ground` (the
 * ground under a point of it, from its foot). A generator, as buildingSteps.
 */
export const siteBuilding = (s, sandy, ground, low = false, check = false) => buildingSteps(s.variant, sandy, { ground, turn: s.turn, low, check });

/** A building made all at once (see buildingSteps). */
export function buildingFor(variant, sandy = false, opts = {}) {
  const it = buildingSteps(variant, sandy, opts); let r;
  while (!(r = it.next()).done);
  return r.value;
}
/**
 * A building made a little at a time (docs/ruins.md step 6): a generator that stops after each small piece of the work
 * (a few dozen stones), so world/landmarks.js can make it over several frames, spending a few milliseconds on each. What
 * it makes is the same however it is spread. Its result: { group, outline (the far form, a mesh of plain boxes, not in
 * the group), blocks, plan, age, ruin, green, ... }.
 */
export function* buildingSteps(variant, sandy = false, { type = null, ground = null, check = false, age = null, turn = 0, low = false, reach = REACH, weather: wearAge = null, render = false, palette = null, snow = false, far = true, whole = false } = {}) {
  const T0 = performance.now(), plan = planFor(variant, sandy, type, reach), REACH = reach; yield; // (a castle's reach is wider than a ruin's: docs/castles.md)
  const stones = layMasonry(plan), ch = plan.style.courseH; yield;
  if (age === null) age = ageOf(plan);
  // (a castle stands whole but is old: no decay, its weathering its own; docs/castles.md)
  const wAge = wearAge === null ? age : wearAge;
  const ruin = yield* decaySteps(plan, stones, age), keep = ruin.keep, sink = ruin.bury; yield;
  const T1 = performance.now(), M = new Mason(plan.seed ^ 0x51ed, sandy, ground && gridded(ground)); M.exact = true; M.check = check; M.trueGround = ground; const T2 = performance.now();
  if (palette) { M.base = palette; M.tone2 = palette.map((v, i) => v * [0.92, 0.86, 0.8][i]); } // (a stone of its own: the ice castle's pale one)
  M.snow = snow; yield; // (what floats is judged on the ground itself, not the grid)
  // (weathering, step 4: north is -z in the world; the building is turned `turn` about the upright where it stands)
  M.weather = { age: wAge, nx: Math.sin(turn), nz: -Math.cos(turn), sandy }; M.leafNear = 0.2;
  const wear = yield* weathering(plan, stones, keep, sink, wAge, low);
  const runOf = Object.fromEntries(plan.runs.map((r) => [r.id, r])), geo = Object.fromEntries(plan.runs.map((r) => [r.id, geometry(r)]));
  const MOSSY = { coping: 1, merlon: 1, skew: 1, sill: 0.8, hood: 0.7, lintel: 0.5, voussoir: 0.5, buttress: 0.4 };
  // (how a face stone sits, by the style: cut stone fills its place, tight; coursed rubble a little short of it; rubble
  // well short, uneven in height and set in or out, the mortar showing round it. Dressed stones are always crisp.)
  const S = plan.style, sit = { ashlar: { h: [0.97, 1], gap: 0.04, rough: 0.05, out: 0.01 }, coursed: { h: [0.82, 0.97], gap: 0.07, rough: 0.1, out: 0.025 }, rubble: { h: [0.6, 0.94], gap: 0.1, rough: 0.2, out: 0.045 } }[S.masonry];
  M.gapY = 0.12 + (1 - sit.h[0]) * ch; // (a short rough stone sits that much under the course above, the mortar between)
  const mortar = (sandy ? [0.8, 0.7, 0.55] : M.base.map((v) => v * 0.95 + 0.06)), coreMortar = mortar.map((v) => v * 0.8), beds = new Map();
  /** A box along run `run` from a to b, n0 to n1 through, y up, h high (cut into pieces round a curve, so it follows
   * it); not drawn where it is all under the ground. */
  const lay = (run, a, b, n0, n1, y, h, moss, look) => {
    const g = geo[run], nm = (n0 + n1) / 2, k = runOf[run].kind === 'arc' ? Math.max(1, Math.ceil(((b - a) * g.wide(nm)) / 0.45)) : 1, step = (b - a) / k;
    const p0 = M.pieces.length;
    const low = (u0, u1) => Math.min(...[[u0, n0], [u1, n0], [u0, n1], [u1, n1]].map(([u, n]) => M.ground(...g.pos(u, n)))); // (the lowest ground under it)
    if (k > 1 && look && look.bevel) look = { ...look, bevel: 0 }; // (a stone drawn in pieces round a curve: not worn at the pieces' joints)
    // (a whole wall's stone in pieces: the joints between its own pieces not drawn, its two ends kept, so its box is whole)
    const piece = (i) => (k > 1 && look && look.cull ? { ...look, hide: (look.hide & ~3) | (i > 0 ? 2 : 0) | (i < k - 1 ? 1 : 0), noBox: true } : look);
    for (let i = 0; i < k; i++) { const um = a + (i + 0.5) * step, [x, z] = g.pos(um, nm); if (y + h < low(um - step / 2, um + step / 2) - 0.03) continue; M.stone(step * g.wide(nm) + (k > 1 ? 0.03 : 0), h, n1 - n0, x, y, z, g.ry(um), moss, 0, 0, piece(i)); }
    if (M.pieces.length - p0 > 1) { const ps = M.pieces.splice(p0); M.pieces.push([ps[0][0], ps[ps.length - 1][1]]); if (M.tags) M.tags.splice(p0 + 1); } // (one stone, though drawn in pieces round the curve)
  };
  // (where the core shows: a face in front of it gone, or the course over it, or the wall beside it at a breach)
  const at = new Map(); stones.forEach((s, i) => { if (keep[i] && s.c >= 0) { const key = s.run * 1000 + s.c; if (!at.has(key)) at.set(key, []); at.get(key).push(s); } });
  const cover = (list, a, b, ok) => { let m = 0; for (const q of list) if (ok(q)) m += Math.max(0, Math.min(b, q.b) - Math.max(a, q.a)); return m / (b - a); };
  const shows = (s) => {
    const here = at.get(s.run * 1000 + s.c) || [], over = at.get(s.run * 1000 + s.c + 1) || [], under = s.c ? at.get(s.run * 1000 + s.c - 1) || [] : null, band = (q) => q.n0 < s.n1 - 0.01 && q.n1 > s.n0 + 0.01;
    const front = (q) => q.n1 > s.n1 + 0.05, back = (q) => q.n0 < s.n0 - 0.05;
    // (and where the face under the one in front is gone: that face is held by this core, so it must be there)
    if (under && (cover(under, s.a, s.b, front) < 0.9 || cover(under, s.a, s.b, back) < 0.9)) return true;
    return cover(here, s.a, s.b, front) < 0.9 || cover(here, s.a, s.b, back) < 0.9 || cover(over, s.a, s.b, band) < 0.9 || cover(here, s.a - 0.15, s.a, band) < 0.9 || cover(here, s.b, s.b + 0.15, band) < 0.9;
  };
  let drawn = 0; const tops = [];
  const drawStone = (st, i) => {
    if (!keep[i]) return;
    if (render && st.c >= 0 && !st.dressed && !st.band) { tops[i] = (st.c + 1) * ch - sink; return; } // (a rendered wall: only its dressed stones show, the render over the rest: world/castles.js)
    const g = geo[st.run], moss = MOSSY[st.kind] || 0.15; M.tag = st.kind + ' ' + i;
    if (st.c < 0) { // (set on a slant: an arch's wedge stone, a hood mould, a gable's coping)
      const [x, z] = g.pos(st.cu, (st.n0 + st.n1) / 2);
      M.stone(st.w, st.h, st.n1 - st.n0, x, st.cy - sink, z, g.ry(st.cu), moss, 0, st.ang - Math.PI / 2, { dressed: true, tone: st.kind === 'hood' && S.band >= 0, wear: wear.wear(i), bevel: wear.bevel(st, st.cy) });
      if (st.kind === 'voussoir' && !render) { // (the spandrel over it, straight up from its top to the course above: rubble in mortar, set back from the faces)
        const ca = Math.cos(st.ang), sa = Math.sin(st.ang), cs = [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([k, q]) => [st.cu + k * sa * st.w / 2 + q * ca * st.h, st.cy - k * ca * st.w / 2 + q * sa * st.h]);
        const u0 = Math.min(...cs.map((p) => p[0])), u1 = Math.max(...cs.map((p) => p[0])), by = Math.max(...cs.map((p) => p[1])), top = (Math.floor(by / ch + 1e-6) + 1) * ch, [sx, sz] = g.pos((u0 + u1) / 2, (st.n0 + st.n1) / 2);
        M.stone((u1 - u0) * 0.9, top - by + 0.18, st.n1 - st.n0 - 0.12, sx, by - sink - 0.14, sz, g.ry((u0 + u1) / 2), 0, 0, 0, { flat: coreMortar, gap: 0, rough: 0 });
      }
      drawn++; return;
    }
    const y0 = st.c * ch - sink;
    if (st.kind === 'core') { // (rubble in plenty of mortar: a mortar block with a rough stone in it)
      if (!shows(st)) return;
      const lap = st.b - st.a < 0.25 ? 0.05 : 0; // (a sliver beside an arch: its mortar runs into the joints about it, so it sits on the jamb)
      lay(st.run, st.a - lap, st.b + lap, st.n0 - 0.03, st.n1 + 0.03, y0 - 0.03, ch + 0.03, 0, { flat: coreMortar, gap: 0, rough: 0 }); // (one with the core under it)
      const w = st.b - st.a, m = (st.a + st.b) / 2 + M.r(-0.1, 0.1) * w;
      lay(st.run, m - w * 0.36, m + w * 0.36, st.n0 - 0.02, st.n1 + 0.02, y0 + ch * M.r(0.05, 0.25), ch * M.r(0.55, 0.75), 0.3, { gap: 0.04, rough: 0.3, tone: true, wear: wear.wear(i) });
      tops[i] = y0 + ch;
      drawn++; return;
    }
    const rough = !st.dressed && st.kind === 'face' && !st.band;
    let n0 = st.n0, n1 = st.n1, h = ch, y = y0, look = { dressed: true, wear: wear.wear(i), bevel: wear.bevel(st, y0) };
    if (st.band) { n1 += 0.04; look.tone = true; } // (a string course: a second stone, standing a little proud)
    else if (rough) {
      h = ch * M.r(sit.h[0], sit.h[1]); if (st.c > 0) y += M.r(0, ch - h) * 0.5; // (the first course on its bed, so it reaches into the ground)
      const o = (st.n1 > 0 ? 1 : -1) * M.r(-sit.out, sit.out); n0 += o; n1 += o;
      look = { gap: sit.gap, rough: sit.rough, wear: wear.wear(i), bevel: wear.bevel(st, y0) };
      // (the mortar bed behind it: one slab along each stretch of a face's course, set back so the joints show it)
      const key = `${st.run}|${st.c}|${st.n1 > 0 ? 1 : 0}`; if (!beds.has(key)) beds.set(key, []); beds.get(key).push([st.a, st.b, st.n0, st.n1]);
      if (whole) { // (a castle, standing whole: what the stones beside it cover is not drawn, nor its back against the core; the mortar bed behind closes every joint)
        const hw = runOf[st.run].t / 2, out = st.n1 > 0, thru = st.n0 < -hw + 0.05 && st.n1 > hw - 0.05;
        if (!thru) {
          const k0 = st.run * 1000 + st.c, here = at.get(k0) || [], side = (q) => q !== st && q.kind !== 'core' && (out ? q.n1 > hw - 0.25 : q.n0 < -hw + 0.25), behind = (q) => (out ? q.n0 < st.n0 - 0.05 : q.n1 > st.n1 + 0.05);
          look.cull = true;
          look.hide = (cover(here, st.b, st.b + 0.15, side) >= 0.9 ? 1 : 0) | (cover(here, st.a - 0.15, st.a, side) >= 0.9 ? 2 : 0) | (cover(at.get(k0 + 1) || [], st.a, st.b, side) >= 0.9 ? 4 : 0) | (st.c === 0 || cover(at.get(k0 - 1) || [], st.a, st.b, side) >= 0.9 ? 8 : 0);
          if (cover(here, st.a, st.b, behind) >= 0.9) look.gone = out ? 16 : 32;
        }
      }
    }
    if (sandy && age > 0 && y0 > -ch && y0 < 0.5) { // (in the desert the wind cuts the stone back just above the sand)
      const cut = 0.03 + 0.07 * age, hw = runOf[st.run].t / 2; if (st.n1 > hw - 0.05) n1 -= cut; if (st.n0 < -hw + 0.05) n0 += cut;
    }
    lay(st.run, st.a, st.b, n0, n1, y, h, moss, look);
    tops[i] = y + h; st.top = y + h; drawn++; // (st.top: where it ends as drawn, a short rough stone well under its course's top; the ivy keeps to it)
  };
  for (let i = 0; i < stones.length; i++) { drawStone(stones[i], i); if (i % 40 === 39) yield; }
  yield;
  const half = (run) => runOf[run].t / 2; M.tag = 'bed';
  let nb = 0, laid = M.pieces.length;
  for (const [key, list] of beds) {
    if (++nb % 12 === 0 || M.pieces.length - laid > 40) { laid = M.pieces.length; yield; } // (a round tower's course is many pieces: a step by what was laid, too)
    const [run, c, out] = key.split('|').map(Number);
    list.sort((p, q) => p[0] - q[0]);
    const merged = []; for (const q of list) { const m = merged[merged.length - 1]; if (m && q[0] - m[1] < 0.03) m[1] = q[1]; else merged.push(q.slice()); }
    // (only over what still stands under it: where the course below on this face is gone, so is its bed)
    const under = c === 0 ? null : (at.get(run * 1000 + c - 1) || []).filter((q) => (out ? q.n1 >= half(run) - 0.25 : q.n0 <= -half(run) + 0.25));
    for (const [a, b, n0, n1] of merged) {
      const face = out ? n1 : n0, nm = face + (out ? -1 : 1) * 0.12;
      const parts = under ? under.map((q) => [Math.max(a, q.a), Math.min(b, q.b)]).filter(([p, q]) => q - p > 0.1) : [[a, b]];
      // (in a wall standing whole only its front shows through the joints: its back and its foot not drawn, nor its top under the course above)
      const sideOf = (s) => s.kind !== 'core' && (out ? s.n1 > half(run) - 0.25 : s.n0 < -half(run) + 0.25), over = whole ? at.get(run * 1000 + c + 1) || [] : null;
      for (const [p, q] of parts) lay(run, p, q, nm - 0.08, nm + 0.08, c * ch - sink - 0.03, ch + 0.03, 0, whole ? { flat: mortar, gap: 0, rough: 0, cull: true, hide: 8 | (out ? 16 : 32) | (cover(over, p, q, sideOf) >= 0.95 ? 4 : 0) } : { flat: mortar, gap: 0, rough: 0 }); // (reaching a little into the bed under it: the mortar is one with the course below)
    }
  }
  // what fell: thrown out from the face it fell from, farther the higher it was, heaped where much landed; a share of it
  // drawn, the larger stones, half sunk into the heap (inside the walls too, from the inner faces)
  const fell = stones.map((s, i) => i).filter((i) => ruin.fell[i]), take = Math.min(1, 240 / Math.max(1, fell.length)), pile = new Map();
  const inWall = (x, z) => plan.runs.some((r) => { const [u, n] = geo[r.id].un(x, z); return u > -r.t / 2 && u < r.len + r.t / 2 && Math.abs(n) < r.t / 2 + 0.15; });
  let heaped = 0, nf = 0; const heap = []; M.tag = 'fallen'; yield;
  for (const i of fell) {
    if (++nf % 60 === 0) yield;
    if (M.R() > take) continue;
    const s = stones[i], run = runOf[s.run], g = geo[s.run], nm = (s.n0 + s.n1) / 2, side = nm > 0.05 ? 1 : nm < -0.05 ? -1 : M.R() < 0.6 ? 1 : -1;
    const top = (s.c >= 0 ? (s.c + 1) * ch : s.cy + s.h) - sink, d = Math.min(side > 0 ? 3.5 : 2, 0.2 + Math.sqrt(Math.max(0.1, top)) * M.r(0.15, 0.75));
    let [x, z] = g.pos((s.c >= 0 ? (s.a + s.b) / 2 : s.cu) + M.r(-0.4, 0.4), side * (run.t / 2 + d));
    const far = Math.hypot(x, z); if (far > REACH - 0.3) { x *= (REACH - 0.3) / far; z *= (REACH - 0.3) / far; }
    if (inWall(x, z)) continue;
    const w = Math.min(0.9, Math.max(0.25, s.c >= 0 ? s.b - s.a : s.w)) * M.r(0.6, 1), h = ch * M.r(0.6, 1), key = `${Math.floor(x / 0.7)},${Math.floor(z / 0.7)}`, p = pile.get(key) || 0;
    const bev = low ? 0 : 0.04 + 0.05 * age; // (worn round; set that much deeper, so its worn corners still rest on what is under it)
    M.stone(w, h, M.r(0.25, 0.55), x, M.ground(x, z) + p - h * 0.45 - bev, z, M.R() * TAU, 0.3, M.r(-0.35, 0.35), M.r(-0.35, 0.35), { gap: 0.03, rough: 0.12, wear: wear.wear(i), bevel: bev });
    heap.push([x, z, p + h * 0.55]);
    pile.set(key, Math.min(0.8, p + h * 0.3)); heaped++;
  }
  // where it blocks the way: circles along each stretch of wall whose low courses still stand, kept inside the stretch,
  // so doors and breaches are ways through (a door's sill course, a step, does not block)
  yield;
  for (const r of plan.runs) {
    const doors = r.openings.filter((o) => o.kind === 'door');
    const low = stones.filter((s, i) => keep[i] && s.run === r.id && s.c >= 0 && (s.c + 1) * ch - sink > 0.35 && s.c * ch - sink < 1.2)
      .flatMap((s) => doors.filter((o) => s.c < o.c0).reduce((parts, o) => parts.flatMap(([a, b]) => (o.u1 <= a || o.u0 >= b ? [[a, b]] : [[a, Math.min(b, o.u0)], [Math.max(a, o.u1), b]].filter(([p, q]) => q - p > 0.05))), [[s.a, s.b]]))
      .sort((p, q) => p[0] - q[0]);
    const spans = []; for (const [a, b] of low) { const m = spans[spans.length - 1]; if (m && a < m[1] + 0.1) m[1] = Math.max(m[1], b); else spans.push([a, b]); }
    const rad = Math.max(0.35, r.t / 2 + 0.05), step = rad * 1.4;
    for (const [a, b] of spans) {
      if (b - a < 2 * rad) { const [x, z] = geo[r.id].pos((a + b) / 2, 0); M.block(x, z, Math.max(0.25, (b - a) / 2)); continue; }
      const k = Math.ceil((b - a - 2 * rad) / step);
      for (let i = 0; i <= k; i++) { const [x, z] = geo[r.id].pos(a + rad + ((b - a - 2 * rad) * i) / Math.max(1, k), 0); M.block(x, z, rad); }
    }
  }
  yield;
  const outline = far ? farForm(plan, stones, keep, sink, geo, M) : null; yield; // (a castle makes its own far form: world/castles.js)
  // growth (step 4; drawn after all the above, so what stands, what fell and what blocks the way are as they were): turf
  // on the broken tops, ivy climbing from the ground (more on the shady faces), now and then a sapling on an old wall's
  // top, grass inside and among the heaps. None on a building as it stood, and none in the desert (step 5).
  const green = { sods: 0, leaves: 0, tufts: 0, sapling: 0, drifts: 0 }, few = low ? 0.5 : 1, caps = [];
  if (!sandy && age > 0.12) {
    M.tag = 'turf';
    const share = Math.min(1, (age - 0.1) * 1.8);
    for (let i = 0; i < stones.length; i++) {
      if (i % 80 === 79) yield;
      const st = stones[i];
      if (!keep[i] || tops[i] === undefined || tops[i] < 0.15) continue;
      const run = runOf[st.run], g = geo[st.run], t = run.t;
      for (const [a, b] of wear.bare(st)) {
        if (M.R() > share) continue;
        const n0 = st.n0 - (st.n0 < -t / 2 + 0.08 ? 0.03 : 0), n1 = st.n1 + (st.n1 > t / 2 - 0.08 ? 0.03 : 0), nm = (n0 + n1) / 2, top = tops[i] + M.r(0.01, 0.06), bot = tops[i] - 0.12;
        const k = run.kind === 'arc' ? Math.max(1, Math.ceil(((b - a) * g.wide(nm)) / 0.45)) : 1, step = (b - a) / k;
        for (let j = 0; j < k; j++) { const um = a + (j + 0.5) * step, [x, z] = g.pos(um, nm); M.sod(step * g.wide(nm) + 0.02, top - bot, n1 - n0, x, bot, z, g.ry(um)); green.sods++; }
        caps.push([st.run, a, b, top, i]);
        for (let q = 0; q < Math.ceil((b - a) * (n1 - n0) * 16 * few); q++) {
          const [x, z] = g.pos(M.r(a, b), M.r(n0 + 0.05, n1 - 0.05)), hh = M.r(0.12, 0.3);
          M.tuft(x, top - 0.02, z, hh, 6); green.tufts++;
          if (M.R() < 0.15) M.flower(x + M.r(-0.03, 0.03), top - 0.02 + hh * M.r(0.7, 1), z + M.r(-0.03, 0.03));
        }
      }
    }
  }
  yield;
  // ivy: rooted at a wall's foot (not in a doorway), climbing only while there is wall on that face to climb
  const faceAt = (r, side, u, y) => {
    const c = Math.max(0, Math.floor((y + sink) / ch)); // (where the ground falls away the lowest course reaches down to it, but not across an arch or a doorway)
    const t = runOf[r].t; return (at.get(r * 1000 + c) || []).some((s) => s.a - 0.02 <= u && u <= s.b + 0.02 && (side > 0 ? s.n1 > t / 2 - 0.12 : s.n0 < -t / 2 + 0.12));
  };
  /** The top, as drawn, of the stone of that face at (u, y): a leaf keeps within reach of it (a short rubble stone ends well under its course). */
  const topAt = (r, side, u, y) => {
    const c = Math.floor((y + sink) / ch), t = runOf[r].t, s = c < 0 ? null : (at.get(r * 1000 + c) || []).find((q) => q.a - 0.02 <= u && u <= q.b + 0.02 && (side > 0 ? q.n1 > t / 2 - 0.12 : q.n0 < -t / 2 + 0.12));
    return s && s.top !== undefined ? s.top : Infinity;
  };
  if (!sandy && wAge > 0.25) {
    M.tag = 'ivy';
    const faces = [];
    for (const r of plan.runs) for (const side of [1, -1]) { const g = geo[r.id], [x0, z0] = g.pos(r.len / 2, 0), [x1, z1] = g.pos(r.len / 2, side); faces.push([r, side, r.len * (0.15 + Math.max(0, (x1 - x0) * M.weather.nx + (z1 - z0) * M.weather.nz))]); }
    const sum = faces.reduce((m, f) => m + f[2], 0), plants = Math.round(wAge * M.r(3, 8) + wAge * wAge * 6) * (reach > REACH0 ? 3 : 1); // (a castle's walls are long: more of it)
    for (let p = 0; p < plants; p++) {
      yield;
      let pick = M.R() * sum; const [r, side] = faces.find((f) => (pick -= f[2]) < 0) || faces[0];
      const g = geo[r.id], t = r.t, root = M.r(0.3, r.len - 0.3);
      if (r.openings.some((o) => o.kind === 'door' && root > o.u0 - 0.3 && root < o.u1 + 0.3)) continue;
      const foot = M.ground(...g.pos(root, side * t / 2)), high = foot + Math.min(5.5, M.r(0.8, 2) + wAge * M.r(0.5, 3)), hue = M.r(0.85, 1.1);
      for (let sN = 0, ns = 3 + Math.floor(M.R() * 4); sN < ns; sN++) {
        let u = root + M.r(-0.3, 0.3), y = foot - 0.05; const drift = M.r(-0.1, 0.1);
        while (y < high) {
          y += 0.12; u += drift + M.r(-0.07, 0.07);
          if (u < 0.05 || u > r.len - 0.05) break;
          if (!faceAt(r.id, side, u, y)) { const alt = u + (M.R() < 0.5 ? -0.25 : 0.25); if (alt > 0.05 && alt < r.len - 0.05 && faceAt(r.id, side, alt, y)) u = alt; else break; }
          const per = M.R() < 1 - 0.6 * Math.min(1, (y - foot) / (high - foot)) ? Math.round((y - foot < 1 ? 8 : 5) * few) : 0; // (thickest low down)
          for (let q = 0; q < per; q++) {
            const lu = u + M.r(-0.22, 0.22); let ly = y + M.r(-0.08, 0.08); const off = 0.06 + M.R() * 0.07; // (drawn in this order, as before)
            if (lu < 0.02 || lu > r.len - 0.02 || !faceAt(r.id, side, lu, ly)) continue;
            const [lx, lz] = g.pos(lu, side * (t / 2 + off)), lg = M.ground(lx, lz); if (ly < lg + 0.05) continue;
            ly = Math.min(ly, Math.max(topAt(r.id, side, lu, ly) + 0.1, lg + 0.05)); // (against its stone, not over the joint above a short one)
            const [ox, oz] = g.pos(lu, 0), [qx, qz] = g.pos(lu, 1), nl = Math.hypot(qx - ox, qz - oz), nx = (side * (qx - ox)) / nl, nz = (side * (qz - oz)) / nl, tx = -nz, tz = nx;
            const gg = M.r(0.7, 1.15), young = M.R() < 0.15, c = young ? [0.32 * gg, 0.5 * gg, 0.16 * gg] : [0.15 * gg * hue, 0.33 * gg, 0.11 * gg], tilt = M.r(-0.6, 0.6), ax = tx * Math.cos(tilt), az = tz * Math.cos(tilt), ay = Math.sin(tilt);
            M.leaf(lx, ly, lz, ax + nx * 0.25, ay, az + nz * 0.25, nx * 0.2, 1, nz * 0.2, M.r(0.1, 0.18), c, [nx, 0.3, nz]); green.leaves++;
          }
        }
      }
    }
  }
  // a sapling: only on a wide old wall's top, with wall all round under it (never on a narrow stack)
  if (!sandy && age > 0.5 && M.R() < 0.4) {
    const mid = (q) => q.n0 < 0.1 && q.n1 > -0.1;
    const spots = caps.filter(([r, a, b, top, i]) => top > 1.4 && runOf[r].t >= 0.85 && b - a > 0.4 && stones[i].kind === 'core').filter(([r, a, b, , i]) => {
      const u = (a + b) / 2, c = stones[i].c, t = runOf[r].t, all3 = [mid, (q) => q.n1 > t / 2 - 0.1, (q) => q.n0 < -t / 2 + 0.1];
      return u > 1.2 && u < runOf[r].len - 1.2 && cover(at.get(r * 1000 + c) || [], u - 0.8, u + 0.8, mid) > 0.95 && [c - 1, c - 2].every((cc) => all3.every((f) => cover(at.get(r * 1000 + cc) || [], u - 1, u + 1, f) > 0.95)); // (wall whole under it, both faces, a metre each way)
    });
    if (spots.length) { const [r, a, b, top] = M.pick(spots), [x, z] = geo[r].pos((a + b) / 2, 0); M.tag = 'sapling'; M.sapling(x, top - 0.02, z, M.r(0.9, 2)); green.sapling++; }
  }
  // grass inside the walls and among the fallen stone
  if (!sandy) {
    M.tag = 'grass';
    for (let q = 0, n = Math.round((8 + 40 * age) * few); q < n; q++) { const a = M.R() * TAU, d = Math.sqrt(M.R()) * (REACH - 0.4), x = Math.cos(a) * d, z = Math.sin(a) * d; if (inWall(x, z)) continue; M.tuft(x, 0, z, M.r(0.2, 0.45), 7); green.tufts++; }
    for (const [x, z] of heap) if (M.R() < 0.35 * age * few) { M.tuft(x + M.r(-0.3, 0.3), 0, z + M.r(-0.3, 0.3), M.r(0.2, 0.4), 7); green.tufts++; }
  }
  // sand: drifts banked against the walls, deepest on the faces the wind comes at (from the west), where wall stands
  if (sandy && age > 0.1) {
    M.tag = 'drift';
    const wind = [-Math.cos(turn), -Math.sin(turn)], sand = M.base.map((v, i) => v * [1.02, 1.02, 0.98][i] + 0.04);
    for (const r of plan.runs) for (const side of [1, -1]) {
      yield;
      const g = geo[r.id], t = r.t, [ax, az] = g.pos(r.len / 2, 0), [bx, bz] = g.pos(r.len / 2, side), deep = age * (0.25 + 0.75 * Math.max(0, (bx - ax) * wind[0] + (bz - az) * wind[1])) * M.r(0.5, 1.1);
      if (deep < 0.1) continue;
      const n = Math.max(2, Math.ceil(r.len / 0.4)), ph = M.R() * 6;
      let hs = Array.from({ length: n + 1 }, (_, i) => { const u = (i / n) * r.len, [x, z] = g.pos(u, side * (t / 2 + 0.1)), gy = M.ground(x, z); return faceAt(r.id, side, u, gy + 0.15) && faceAt(r.id, side, u, gy + deep * 0.8) ? deep * (0.6 + 0.4 * Math.sin(u * 1.3 + ph)) : 0; });
      for (let k = 0; k < 2; k++) hs = hs.map((h, i) => (h ? (h + (hs[i - 1] || 0) + (hs[i + 1] || 0)) / 3 : 0)); // (tapering where the wall ends or has a way through)
      const pt = (i) => {
        const u = (i / n) * r.len, h = hs[i]; let out = t / 2 + 0.05 + 2.4 * h;
        const [fx, fz] = g.pos(u, side * (t / 2 + 0.02)); let [ox, oz] = g.pos(u, side * out);
        while (Math.hypot(ox, oz) > REACH - 0.2 && out > t / 2 + 0.3) { out -= 0.1; [ox, oz] = g.pos(u, side * out); } // (kept inside the trails' ring)
        return [[fx, M.ground(fx, fz) + h - 0.03, fz], [ox, M.ground(ox, oz) - 0.04, oz]];
      };
      for (let i = 0; i < n; i++) {
        if (hs[i] < 0.03 && hs[i + 1] < 0.03) continue;
        const [A0, B0] = pt(i), [A1, B1] = pt(i + 1), first = M.gr.p.length / 3, sh = M.r(0.95, 1.05);
        for (const tri of [[A0, A1, B1], [A0, B1, B0]]) {
          const e1 = [0, 1, 2].map((k) => tri[1][k] - tri[0][k]), e2 = [0, 1, 2].map((k) => tri[2][k] - tri[0][k]);
          let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const flip = ny < 0, l = Math.hypot(nx, ny, nz) || 1;
          if (flip) { nx = -nx; ny = -ny; nz = -nz; }
          for (const q of flip ? [tri[0], tri[2], tri[1]] : tri) { M.gr.p.push(...q); M.gr.n.push(nx / l, ny / l, nz / l); M.gr.c.push(...sand.map((v) => v * sh * (q === A0 || q === A1 ? 0.93 : 1))); }
        }
        M.tuftAt.push([B0[0], B0[1], B0[2], first, M.gr.p.length / 3, 'drift']); green.drifts++;
      }
    }
  }
  yield;
  const T3 = performance.now(), out = yield* M.buildSteps(REACH + 1, plan.type);
  out.outline = outline; out.green = green; green.stained = stones.filter((s, i) => keep[i] && wear.wear(i).wet && wear.wear(i).wet[0] > 0.2).length; green.lichen = stones.filter((s, i) => keep[i] && wear.wear(i).lichen).length;
  out.ms = { plan: +(T1 - T0).toFixed(1), ground: +(T2 - T1).toFixed(1), stones: +(T3 - T2).toFixed(1), mesh: +(performance.now() - T3).toFixed(1) };
  out.plan = plan; out.stones = stones.length; out.drawn = drawn; out.age = age; out.wear = wAge; out.low = low;
  out.ruin = { kept: keep.filter(Boolean).length, fell: fell.length, robbed: ruin.robbed, heaped, bury: +sink.toFixed(2) };
  if (check) { const sp = supportOf(plan, stones, age > 0 ? { keep, half: true } : {}); out.support = { unheld: sp.unheld, weak: sp.share.filter((v, i) => keep[i] && v < 0.5).length }; }
  return out;
}
