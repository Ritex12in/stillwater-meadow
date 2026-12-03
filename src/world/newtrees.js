// New kinds of tree grown from code, for the owner to judge before any goes into the world (the owner,
// 2026-12-03: "show in coded tree before using, and i asked for new kind of trees"). Nothing in the game
// loads this file: tools/studio/newtrees.html sets them out, tools/newtrees-sheet.mjs takes the pictures.
//
// Each is grown the way world/proctrees.js grows the meadow's trees (a seeded skeleton of tapering
// tubes, rounded clumps of leaf cards at its twigs, leaves and bark painted on a canvas), with what each
// kind needs of its own:
//   Oak            broad and low, gnarled limbs reaching out nearly level, lobed leaves
//   JapaneseMaple  small, several stems, its crown in thin flat layers, fine seven-fingered leaves (red)
//   Ginkgo         tall and upright, short level branches, fan-shaped leaves (gold)
//   CloudPine      a leaning, crooked trunk, its needles in flat pads at the ends of level boughs (the garden pine)
//   Cypress        a narrow flame of dark green, tight to its trunk
//   Baobab         a vast bottle of a trunk, short crooked limbs, a sparse crown on top
//   Acacia         a leaning trunk forking up into a wide, flat-topped umbrella of tiny leaves
//   Wisteria       a twisted trunk, arching limbs, and long hanging spikes of violet flowers
//   Bamboo         a clump of tall green ringed canes, sprays of long thin leaves up their tops
//   DeadTree       bare and crooked, its bark charred grey (for the volcanic country)
// The output is in the kit's shape, as procTrees' is: models[<Kind>_<1..5>] = { <Kind>_Bark, <Kind>_Leaves
// (and Wisteria_Flowers) }, tex[<kind>_bark | _leaves | _flowers], the leaves grey (tinted per tree).
import * as THREE from 'three';
import { TAU, lerp, clamp, mulberry32 } from '../core/math.js';
import { Mesh, tube, leafAtlas, barkTexture, furrowed, grow, cluster, LEAF } from './proctrees.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ───────────── more leaves (drawn pointing up the canvas from the stalk at 0, 0, `len` long) ─────────────
// oak: an oblong leaf with rounded lobes down both sides
LEAF.lobed = (x, len) => {
  const N = 14, L = [], R = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, w = len * 0.3 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7) * (0.72 + 0.28 * Math.abs(Math.cos(t * Math.PI * 4.5)));
    R.push([w, -len * t]); L.push([-w, -len * t]);
  }
  x.beginPath(); x.moveTo(0, 0);
  R.forEach(([a, b]) => x.lineTo(a, b)); L.reverse().forEach(([a, b]) => x.lineTo(a, b));
  x.closePath(); x.fill();
};
// ginkgo: a fan on a stalk, notched in the middle of its rim
LEAF.fan = (x, len) => {
  const s = len * 0.35, R = len * 0.65;
  x.beginPath(); x.moveTo(-len * 0.02, 0); x.lineTo(-len * 0.02, -s);
  x.lineTo(Math.sin(-0.95) * R, -s - Math.cos(-0.95) * R * 0.9);
  x.quadraticCurveTo(Math.sin(-0.45) * R * 1.1, -s - R * 1.05, -len * 0.04, -s - R * 0.82);
  x.lineTo(len * 0.04, -s - R * 0.82);
  x.quadraticCurveTo(Math.sin(0.45) * R * 1.1, -s - R * 1.05, Math.sin(0.95) * R, -s - Math.cos(0.95) * R * 0.9);
  x.lineTo(len * 0.02, -s); x.lineTo(len * 0.02, 0); x.closePath(); x.fill();
};
// Japanese maple: seven narrow pointed fingers spread round from the stalk
LEAF.hand = (x, len) => {
  x.beginPath();
  for (let k = 0; k < 7; k++) {
    const a = (k - 3) * 0.48, l = len * (1 - Math.abs(k - 3) * 0.13), tip = [Math.sin(a) * l, -Math.cos(a) * l], sa = Math.cos(a), ca = Math.sin(a), w = len * 0.11;
    x.moveTo(0, 0);
    x.quadraticCurveTo(tip[0] * 0.45 + sa * w, tip[1] * 0.45 + ca * w, tip[0], tip[1]);
    x.quadraticCurveTo(tip[0] * 0.45 - sa * w, tip[1] * 0.45 - ca * w, 0, 0);
  }
  x.fill();
};
// pine: a tuft of needles fanning out from one point
LEAF.needles = (x, len) => {
  x.beginPath();
  for (let k = 0; k < 15; k++) {
    const a = (k / 14 - 0.5) * 1.5, l = len * (0.75 + 0.25 * Math.cos(a * 1.6)), w = len * 0.022;
    x.moveTo(-w, 0); x.lineTo(Math.sin(a) * l, -Math.cos(a) * l); x.lineTo(w, 0);
  }
  x.fill();
};
// bamboo: a long narrow blade
LEAF.blade = (x, len) => {
  x.beginPath(); x.moveTo(0, 0);
  x.bezierCurveTo(len * 0.12, -len * 0.25, len * 0.1, -len * 0.7, 0, -len);
  x.bezierCurveTo(-len * 0.1, -len * 0.7, -len * 0.12, -len * 0.25, 0, 0);
  x.fill();
};
// acacia and wisteria leaves: a leaf of many tiny leaflets in pairs down a stalk
LEAF.tiny = (x, len) => {
  x.beginPath(); x.rect(-len * 0.015, -len, len * 0.03, len);
  for (let k = 1; k <= 8; k++) {
    const y = -len * (0.12 + 0.86 * (k / 8)), r = len * 0.075 * (1 - 0.25 * (k / 8));
    x.moveTo(r * 2.6, y); x.ellipse(r * 1.4, y, r * 1.3, r * 0.65, -0.3, 0, TAU);
    x.moveTo(-r * 0.2, y); x.ellipse(-r * 1.4, y, r * 1.3, r * 0.65, 0.3, 0, TAU);
  }
  x.fill();
};

// ───────────── bark ─────────────
const grey = (v) => { const k = clamp(Math.round(v), 0, 255); return `rgb(${k},${k},${k})`; };
/** Pine bark: dark grey-brown broken into plates by deep cracks. */
function platedBark(seed) {
  return (x, w, h) => {
    const r = mulberry32(seed);
    x.fillStyle = '#4a3d34'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const cx = r() * w, cy = r() * h, pw = 14 + r() * 26, ph = 22 + r() * 46, c = 90 + r() * 50;
      x.fillStyle = `rgb(${c},${c * 0.82},${c * 0.68})`;
      for (const dx of [0, -w, w]) { x.beginPath(); x.ellipse(cx + dx, cy, pw / 2, ph / 2, (r() - 0.5) * 0.3, 0, TAU); x.fill(); }
    }
    x.strokeStyle = 'rgba(20,16,14,0.8)'; x.lineWidth = 2;
    for (let i = 0; i < 40; i++) { const cx = r() * w; x.beginPath(); x.moveTo(cx, 0); for (let k = 1; k <= 8; k++) x.lineTo(cx + (r() - 0.5) * 12, (h * k) / 8); x.stroke(); }
  };
}
/** Baobab bark: smooth, grey with a pinkish cast, folded in soft horizontal wrinkles. */
function baobabBark(seed) {
  return (x, w, h) => {
    const r = mulberry32(seed);
    x.fillStyle = '#9c8a80'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { const y = r() * h, cx = r() * w, l = 30 + r() * 120; x.strokeStyle = r() < 0.6 ? 'rgba(70,58,52,0.35)' : 'rgba(220,205,195,0.25)'; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(cx, y); x.quadraticCurveTo(cx + l / 2, y + (r() - 0.5) * 8, cx + l, y + (r() - 0.5) * 6); x.stroke(); x.beginPath(); x.moveTo(cx - w, y); x.lineTo(cx - w + l, y); x.stroke(); }
    for (let i = 0; i < 10; i++) { x.fillStyle = `rgba(60,50,45,${0.08 + 0.1 * r()})`; x.fillRect(r() * w, 0, 3 + r() * 6, h); }
  };
}
/** Bamboo: green canes with a pale ring at each joint (one joint per texture height). */
function bambooBark(x, w, h) {
  const r = mulberry32(951);
  const g = x.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#6f8f3a'); g.addColorStop(0.5, '#a3b85a'); g.addColorStop(1, '#6f8f3a');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(60,80,30,0.25)'; x.fillRect(r() * w, 0, 1, h); }
  x.fillStyle = '#d7d29a'; x.fillRect(0, h * 0.92, w, h * 0.03);
  x.fillStyle = 'rgba(50,60,25,0.7)'; x.fillRect(0, h * 0.95, w, h * 0.03);
}
/** Charred: near black, cracked, a few grey patches where the bark has fallen away. */
function charredBark(seed) {
  return (x, w, h) => {
    const r = mulberry32(seed);
    furrowed('#3c3632', 'rgba(10,8,8,0.85)', seed)(x, w, h);
    for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(150,140,130,${0.3 + 0.3 * r()})`; x.beginPath(); x.ellipse(r() * w, r() * h, 6 + r() * 14, 14 + r() * 30, 0, 0, TAU); x.fill(); }
  };
}

// ───────────── a crown with more ways to it ─────────────
/**
 * As proctrees' crown, and: `flat` squashes each clump (thin layers, pads, an umbrella), `level` pulls
 * the clumps toward the highest (a flat top), `above` keeps only clumps above that share of the height,
 * and a site may carry its own clump size (`rb`).
 */
function crown(r, P, sites) {
  const ends = sites.filter((s) => s.end), rest = sites.filter((s) => !s.end);
  for (const l of [ends, rest]) for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = l[i]; l[i] = l[j]; l[j] = t; }
  let pool = sites.filter((s) => s.keep).concat(ends.concat(rest).filter((s) => !s.keep));
  if (P.above) { const top = Math.max(...sites.map((s) => s.p.y)); pool = pool.filter((s) => s.p.y > top * P.above); }
  const seeds = pool.slice(0, P.blobs), flat = P.flat || 1;
  const centre = V(); seeds.forEach((s) => centre.add(s.p)); centre.divideScalar(Math.max(1, seeds.length));
  let R = 0.1, yTop = -Infinity; seeds.forEach((s) => { R = Math.max(R, s.p.distanceTo(centre)); yTop = Math.max(yTop, s.p.y); });
  const quads = [], dir = V();
  for (const s of seeds) {
    const rb = (s.rb || P.blob) * (0.75 + 0.5 * r());
    const out = V().subVectors(s.p, centre); out.y = 0; if (out.lengthSq() < 1e-6) out.set(1, 0, 0); out.normalize();
    const bc = V().copy(s.p).addScaledVector(out, rb * 0.3);
    if (P.level) bc.y = lerp(bc.y, yTop, P.level);
    bc.y += rb * flat * (P.lift || 0);
    const n = Math.round(P.perBlob * ((s.rb || P.blob) * (0.75 + 0.5 * r()) / P.blob) ** 2);
    for (let k = 0; k < n; k++) {
      const y = 1 - 2 * (k + 0.5) / n, rr = Math.sqrt(1 - y * y), th = k * 2.39996 + r() * 0.6;
      dir.set(Math.cos(th) * rr, y, Math.sin(th) * rr).normalize();
      if (dir.y < -0.55 && r() < 0.6) continue;
      const k2 = rb * (0.72 + 0.2 * r()), mid = V(bc.x + dir.x * k2, bc.y + dir.y * k2 * flat, bc.z + dir.z * k2);
      const nrm = V(dir.x, dir.y / Math.max(0.3, flat), dir.z).normalize().addScaledVector(V(r() - 0.5, r() - 0.5, r() - 0.5), P.scatter === undefined ? 0.8 : P.scatter).normalize();
      const along = new THREE.Vector3(); { const u = Math.abs(nrm.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0), a = V().crossVectors(nrm, u).normalize(), b = V().crossVectors(nrm, a), t = r() * TAU; along.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); }
      const side = V().crossVectors(along, nrm).normalize(), L = P.leaf * (0.8 + 0.4 * r()), W = L * (0.9 + 0.2 * r());
      quads.push({ foot: V().copy(mid).addScaledVector(along, -L * 0.5), along, side, L, W, cell: Math.floor(r() * 4), mid, bc });
    }
  }
  quads.forEach((q) => {
    let over = 0;
    for (const o of quads) { const dy = o.mid.y - q.mid.y; if (dy > 0.5 && Math.hypot(o.mid.x - q.mid.x, o.mid.z - q.mid.z) < 0.5 + dy * 0.25) over++; }
    q.shade = clamp((0.62 + 0.38 / (1 + 0.06 * over)) * lerp(0.82, 1.06, clamp(q.mid.distanceTo(centre) / R, 0, 1)), 0.55, 1);
  });
  const m = new Mesh(), c = V(), n = V();
  const soft = (p, bc) => n.subVectors(p, bc).normalize().multiplyScalar(0.65).add(V().subVectors(p, centre).normalize().multiplyScalar(0.35)).add(V(0, 0.35, 0)).normalize();
  for (const q of quads) {
    const cx = (q.cell % 2) * 0.5, cy = Math.floor(q.cell / 2) * 0.5, hw = q.W / 2;
    const ids = [[-hw, 0, cx, cy + 0.5], [hw, 0, cx + 0.5, cy + 0.5], [hw, q.L, cx + 0.5, cy], [-hw, q.L, cx, cy]].map(([x, y, u, v]) => {
      c.copy(q.foot).addScaledVector(q.side, x).addScaledVector(q.along, y);
      return m.vert(c, soft(c, q.bc), u, v, q.shade);
    });
    const face = V().crossVectors(q.side, q.along), outward = V().subVectors(q.mid, q.bc).dot(face) >= 0;
    if (outward) m.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    else m.i.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
  }
  return m.geometry();
}

/** The wood of a skeleton: tubes, more sides on the trunk, the trunk flared into the ground. */
function woodOf(branches, flare = 0.5, vPerM = 0.35) {
  const wood = new Mesh();
  for (const b of branches) {
    if (b.radii[0] < 0.02) continue;
    const radii = b.radii.slice();
    if (b.depth === 0) for (let i = 0; i < Math.min(3, radii.length); i++) radii[i] *= 1 + flare * Math.exp(-i * 1.2);
    tube(wood, b.pts, radii, b.depth === 0 ? 10 : b.depth === 1 ? 6 : 4, (p) => (b.depth === 0 ? lerp(0.62, 1, clamp(p.y / 1.2, 0, 1)) : 0.9), b.depth === 0 ? 2 : 1, vPerM);
  }
  return wood.geometry();
}

/**
 * Hanging flower spikes (wisteria): from twig sites on the underside of the crown, each two cards
 * crossed, hanging straight down, its picture a spike of flowers widest at the top.
 */
function hangers(r, sites, n, len) {
  const m = new Mesh(), pool = sites.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  for (const s of pool.slice(0, n)) {
    const L = len * (0.7 + 0.6 * r()), W = L * 0.36, top = V().copy(s.p).add(V((r() - 0.5) * 0.6, -0.15 - r() * 0.3, (r() - 0.5) * 0.6)), a0 = r() * TAU, cell = Math.floor(r() * 4);
    const cx = (cell % 2) * 0.5, cy = Math.floor(cell / 2) * 0.5;
    for (const a of [a0, a0 + Math.PI / 2]) {
      const sx = Math.cos(a), sz = Math.sin(a), nr = V(-sz, 0.25, sx).normalize();
      const ids = [[-W / 2, 0, cx, cy], [W / 2, 0, cx + 0.5, cy], [W / 2, -L, cx + 0.5, cy + 0.5], [-W / 2, -L, cx, cy + 0.5]]
        .map(([x, y, u, v]) => m.vert(V(top.x + sx * x, top.y + y, top.z + sz * x), nr, u, v, lerp(1, 0.85, -y / L)));
      m.i.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
    }
  }
  return m.geometry();
}
/** The wisteria's spikes, four to the atlas: small pea flowers down a drooping stalk, the buds paler at the tip. */
function racemeCell(x, ox, oy, S, r) {
  const fl = [];
  for (let i = 0; i < 120; i++) { const t = Math.pow(r(), 0.85), w = S * 0.2 * (1 - 0.82 * t) + S * 0.02; fl.push([ox + S * 0.5 + (r() * 2 - 1) * w + Math.sin(t * 3) * S * 0.03, oy + S * (0.03 + 0.92 * t), t]); }
  fl.sort((a, b) => b[2] - a[2]);
  x.strokeStyle = grey(120); x.lineWidth = S * 0.01; x.beginPath(); x.moveTo(ox + S * 0.5, oy); x.quadraticCurveTo(ox + S * 0.53, oy + S * 0.5, ox + S * 0.5, oy + S * 0.95); x.stroke();
  for (const [fx, fy, t] of fl) {
    const R = S * (0.035 - 0.018 * t) * (0.8 + 0.4 * r()), v = 150 + 70 * t + 30 * r();
    x.fillStyle = grey(v); x.beginPath(); x.ellipse(fx, fy, R, R * 0.8, r() * TAU, 0, TAU); x.fill();
    x.fillStyle = grey(Math.min(255, v + 45)); x.beginPath(); x.ellipse(fx - R * 0.2, fy - R * 0.25, R * 0.5, R * 0.4, 0, 0, TAU); x.fill();
  }
}

// ───────────── the kinds ─────────────
const T = (o) => Object.assign({ step: 0.4, taper: 0.6, lean: 0.2, limbs: 0, limbAngle: 0.7, limbLen: 3, minRise: 0.2, leafDepth: 1, leafFrom: 0.4, scatter: 0.8 }, o);
export const KINDS = {
  Oak: {
    h: 8.5, leaf: '#58823a', note: 'broad and low; gnarled limbs reaching out nearly level; lobed leaves',
    P: T({ seed: 9100, trunk: 2.4, radius: 0.36, lean: 0.15, limbs: 5, limbAngle: 1.0, limbLen: 4.4, depth: 3, side: [0.15, 0.6, 0.55], sideFrom: [0.5, 0.15, 0.1], sideAngle: [0.9, 0.9, 0.8], sideLen: [0.5, 0.55, 0.5], shorten: 0.5, wiggle: [0.25, 0.45, 0.5, 0.55], rise: [0.02, 0.0, 0.0, 0.0], minRise: 0.1, leafFrom: 0.45 }),
    C: { blobs: 22, blob: 1.35, perBlob: 28, leaf: 1.0, flat: 0.8 },
    leaves: { shape: 'lobed', size: 0.15, nodes: 8, reach: 0.42, fill: 60 }, bark: furrowed('#6e5d4c', 'rgba(30,24,20,0.85)', 911),
  },
  JapaneseMaple: {
    h: 4.8, leaf: '#c4402c', note: 'small, several stems; the crown in thin flat layers; fine seven-fingered leaves',
    P: T({ seed: 9200, trunk: 1.0, radius: 0.14, lean: 0.3, limbs: 5, limbAngle: 0.55, limbLen: 2.8, step: 0.3, depth: 3, side: [0.2, 0.6, 0.55], sideFrom: [0.5, 0.2, 0.1], sideAngle: [0.9, 1.1, 1.0], sideLen: [0.55, 0.5, 0.45], shorten: 0.5, wiggle: [0.15, 0.3, 0.4, 0.5], rise: [0.02, -0.015, -0.01, 0], minRise: 0.25, leafDepth: 2, leafFrom: 0.3 }),
    C: { blobs: 36, blob: 0.72, perBlob: 22, leaf: 0.48, flat: 0.32, lift: 0.3, scatter: 0.45 },
    leaves: { shape: 'hand', size: 0.12, nodes: 9, reach: 0.42, fill: 80 }, bark: furrowed('#7a6c66', 'rgba(50,42,40,0.5)', 921),
  },
  Ginkgo: {
    h: 10, leaf: '#d9b23a', note: 'tall and upright; short level branches; fan-shaped leaves',
    P: T({ seed: 9300, trunk: 8, radius: 0.22, lean: 0.05, taper: 0.8, depth: 2, side: [0.6, 0.45], sideFrom: [0.3, 0.25], sideAngle: [0.85, 0.7], sideLen: [0.3, 0.45], shorten: 0.8, wiggle: [0.05, 0.2, 0.3], rise: [0.02, 0.02, 0.01], minRise: 0.35, leafFrom: 0.3, topLeaves: 0.5 }),
    C: { blobs: 32, blob: 0.75, perBlob: 16, leaf: 0.65, scatter: 0.9 },
    leaves: { shape: 'fan', size: 0.13, nodes: 8, reach: 0.4, fill: 50 }, bark: furrowed('#857565', 'rgba(40,32,26,0.8)', 931),
  },
  CloudPine: {
    h: 5.5, leaf: '#3d6a3e', note: 'a leaning, crooked trunk; needles in flat pads at the ends of level boughs (the garden pine)',
    P: T({ seed: 9400, trunk: 4.6, radius: 0.22, lean: 0.8, taper: 0.7, depth: 1, side: [0.5], sideFrom: [0.28], sideAngle: [1.4], sideLen: [0.45], shorten: 0.45, wiggle: [0.32, 0.3], rise: [0.0, -0.005], minRise: -0.05, leafFrom: 0.82, topLeaves: 0.92 }),
    C: { blobs: 9, blob: 1.3, perBlob: 34, leaf: 0.8, flat: 0.36, lift: 0.4, scatter: 0.5 },
    leaves: { shape: 'needles', size: 0.2, nodes: 8, reach: 0.38, fill: 40 }, bark: platedBark(941),
  },
  Cypress: {
    h: 11, leaf: '#34573b', note: 'a narrow flame of dark green, tight to its trunk',
    P: T({ seed: 9500, trunk: 10, radius: 0.22, lean: 0.04, taper: 0.85, depth: 1, side: [0.5], sideFrom: [0.1], sideAngle: [0.45], sideLen: [0.08], shorten: 0.6, wiggle: [0.03, 0.2], rise: [0.0, 0.02], leafFrom: 2 }),
    C: { blobs: 40, blob: 0.8, perBlob: 30, leaf: 0.45, flat: 1.25, scatter: 0.7 }, column: true,
    leaves: { shape: 'needles', size: 0.16, nodes: 9, reach: 0.36, fill: 60 }, bark: furrowed('#7a5a45', 'rgba(40,26,18,0.8)', 951),
  },
  Baobab: {
    h: 9, leaf: '#6f9447', note: 'a vast bottle of a trunk; short crooked limbs; a sparse crown on top',
    P: T({ seed: 9600, trunk: 6.2, radius: 1.25, lean: 0.04, taper: 0.55, limbs: 7, limbAngle: 1.1, limbLen: 4.0, step: 0.45, depth: 2, side: [0, 0.6], sideFrom: [1, 0.2], sideAngle: [0, 0.8], sideLen: [0, 0.5], shorten: 0.4, wiggle: [0.02, 0.4, 0.45], rise: [0.0, 0.02, 0.02], minRise: 0.2, leafFrom: 0.6 }),
    C: { blobs: 20, blob: 1.0, perBlob: 16, leaf: 0.8, flat: 0.6, scatter: 0.9 }, bottle: true,
    leaves: { shape: 'hand', size: 0.13, nodes: 7, reach: 0.38, fill: 30 }, bark: baobabBark(961),
  },
  Acacia: {
    h: 7, leaf: '#859a48', note: 'a leaning trunk forking up into a wide, flat-topped umbrella of tiny leaves',
    P: T({ seed: 9700, trunk: 2.2, radius: 0.2, lean: 0.35, limbs: 3, limbAngle: 0.6, limbLen: 4.0, depth: 3, side: [0.1, 0.35, 0.3], sideFrom: [0.6, 0.6, 0.3], sideAngle: [0.8, 1.0, 1.0], sideLen: [0.4, 0.45, 0.4], shorten: 0.4, wiggle: [0.2, 0.3, 0.3, 0.35], rise: [0.02, 0.01, 0.0, 0.0], minRise: 0.35, leafDepth: 1, leafFrom: 0.7 }),
    C: { blobs: 20, blob: 1.6, perBlob: 36, leaf: 0.8, flat: 0.32, level: 0.75, above: 0.62, scatter: 0.6 },
    leaves: { shape: 'tiny', size: 0.16, nodes: 8, reach: 0.42, fill: 40 }, bark: furrowed('#5a4a3c', 'rgba(25,18,14,0.85)', 971),
  },
  Wisteria: {
    h: 5.8, leaf: '#6f9a45', flowers: '#a68be6', note: 'a twisted trunk, arching limbs, and long hanging spikes of violet flowers',
    P: T({ seed: 9800, trunk: 2.6, radius: 0.24, lean: 0.4, limbs: 4, limbAngle: 1.0, limbLen: 3.4, step: 0.35, depth: 3, side: [0.25, 0.55, 0.5], sideFrom: [0.4, 0.2, 0.1], sideAngle: [0.8, 1.0, 1.0], sideLen: [0.5, 0.5, 0.45], shorten: 0.5, wiggle: [0.45, 0.5, 0.5, 0.5], rise: [0.02, -0.03, -0.04, -0.03], minRise: 0.15, leafFrom: 0.4 }),
    C: { blobs: 18, blob: 1.0, perBlob: 16, leaf: 0.7, flat: 0.55 }, hang: [90, 1.2],
    leaves: { shape: 'tiny', size: 0.16, nodes: 8, reach: 0.42, fill: 40 }, bark: furrowed('#857c70', 'rgba(40,36,30,0.75)', 981),
  },
  Bamboo: {
    h: 9, leaf: '#7fa64a', note: 'a clump of tall green ringed canes, sprays of long thin leaves up their tops',
    C: { blobs: 110, blob: 0.42, perBlob: 7, leaf: 0.62, flat: 0.7, scatter: 1.0 }, canes: true,
    leaves: { shape: 'blade', size: 0.26, nodes: 7, reach: 0.4, fill: 20 }, bark: bambooBark,
  },
  DeadTree: {
    h: 6, note: 'bare and crooked, its bark charred grey (for the volcanic country)',
    P: T({ seed: 9900, trunk: 3.0, radius: 0.26, lean: 0.35, limbs: 3, limbAngle: 0.7, limbLen: 3.0, depth: 2, side: [0.3, 0.5], sideFrom: [0.4, 0.2], sideAngle: [0.8, 0.9], sideLen: [0.5, 0.5], shorten: 0.5, wiggle: [0.3, 0.45, 0.55], rise: [0.02, 0.01, 0.01], minRise: 0.2 }),
    bare: true, bark: charredBark(991),
  },
};

/** A clump of bamboo: canes leaning a little out from the clump's middle, leaf sprays up their tops. */
function canes(r) {
  const wood = new Mesh(), sites = [], N = 18 + Math.floor(r() * 8);
  for (let k = 0; k < N; k++) {
    const a = r() * TAU, d = 0.9 * Math.sqrt(r()), x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, H = (8 + 3 * r()) * (1 - 0.2 * d), lean = 0.06 + 0.16 * d + 0.06 * r(), bend = 0.06 + 0.1 * r(), rad = 0.04 + 0.025 * r();
    const pts = [], radii = [];
    for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(V(x0 + Math.cos(a) * (lean * t + bend * t * t) * H, -0.2 + t * H, z0 + Math.sin(a) * (lean * t + bend * t * t) * H)); radii.push(rad * (1 - 0.35 * t)); }
    tube(wood, pts, radii, 7, () => 1, 1, 1 / 0.45);
    for (let i = 11; i <= 18; i++) { const b = a + (r() - 0.5) * 3, o = 0.25 + 0.35 * r(); sites.push({ p: pts[i].clone().add(V(Math.cos(b) * o, -0.15, Math.sin(b) * o)), d: V(0, 1, 0), end: i === 18 }); }
  }
  return { wood: wood.geometry(), sites };
}
/** The cypress's flame: clumps up and round its trunk, widest two-fifths of the way up, to a point. */
function flame(r, H) {
  const sites = [];
  for (let k = 0; k < 40; k++) {
    const u = 0.08 + 0.9 * (k / 39), R = 1.0 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)), 0.6) * (u > 0.4 ? 1 - (u - 0.4) * 1.1 : 1) + 0.15, a = k * 2.4 + r() * 0.5;
    sites.push({ p: V(Math.cos(a) * R * 0.45, u * H, Math.sin(a) * R * 0.45), d: V(0, 1, 0), end: true, rb: Math.max(0.3, R * 0.75) });
  }
  return sites;
}

/** One tree of a kind, variant 1..5: its geometries by part name. */
function buildKind(name, K, v) {
  const r = mulberry32((K.P ? K.P.seed : 9050) + v * 977), out = {};
  if (K.canes) {
    const { wood, sites } = canes(r);
    out[name + '_Bark'] = wood; out[name + '_Leaves'] = crown(r, K.C, sites);
    return out;
  }
  const { branches, sites } = grow(r, K.P);
  if (K.bottle) { // (the trunk as a bottle: swelling a little to the middle, narrowing fast at the top)
    const tr = branches.find((b) => b.depth === 0);
    tr.radii = tr.radii.map((_, i) => { const t = i / (tr.radii.length - 1); return K.P.radius * (1.08 - 0.12 * t + 0.1 * Math.sin(Math.PI * t)) * (t < 0.72 ? 1 : 1 - (t - 0.72) * 1.7); });
  }
  out[name + '_Bark'] = woodOf(branches, K.bottle ? 0.25 : 0.5);
  if (K.bare) return out;
  const top = Math.max(...branches.find((b) => b.depth === 0).pts.map((p) => p.y));
  out[name + '_Leaves'] = crown(r, K.C, K.column ? flame(r, top) : sites);
  if (K.hang) out[name + '_Flowers'] = hangers(r, sites.filter((s) => s.depth >= 1), K.hang[0], K.hang[1]);
  return out;
}

/** Every new kind, five of each, and their textures. */
export function newTrees() {
  const models = {}, tex = {};
  for (const [name, K] of Object.entries(KINDS)) {
    for (let v = 1; v <= 5; v++) models[name + '_' + v] = buildKind(name, K, v);
    const t = name.toLowerCase(), r = mulberry32((K.P ? K.P.seed : 9050) + 13);
    if (K.leaves) tex[t + '_leaves'] = leafAtlas(512, (x, S) => { for (let c = 0; c < 4; c++) cluster(x, (c % 2) * S / 2, Math.floor(c / 2) * S / 2, S / 2, r, K.leaves); });
    if (K.hang) tex[t + '_flowers'] = leafAtlas(512, (x, S) => { for (let c = 0; c < 4; c++) racemeCell(x, (c % 2) * S / 2, Math.floor(c / 2) * S / 2, S / 2, r); });
    tex[t + '_bark'] = barkTexture(256, 256, K.bark);
  }
  return { models, tex };
}
