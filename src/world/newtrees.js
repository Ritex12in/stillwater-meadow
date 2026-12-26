// New kinds of tree grown from code (the owner, 2026-12-03: "show in coded tree before using, and i asked for
// new kind of trees", then "add them where you suggested"). Eight of them grow in the world (`GROWN`, loaded with
// the meadow's trees by core/assets.js; world/wilds.js says where); the ginkgo and the cypress are only seen in
// tools/studio/newtrees.html. tools/newtrees-sheet.mjs takes the studio's pictures, tools/newtrees-world.mjs the world's.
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
import { Mesh, tube, leafAtlas, barkTexture, furrowed, grow, woodOf, openCrown } from './proctrees.js';
import { paintSprays } from './leafsprays.js';
import { cloudPine, pineTufts, scaly } from './procpines.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// (how each kind carries its leaves, studied from photographs: world/leafsprays.js)

// ───────────── bark ─────────────
/** Baobab bark: smooth, grey with a pinkish cast, folded in soft horizontal wrinkles. */
function baobabBark(seed) {
  return (x, w, h) => {
    const r = mulberry32(seed);
    x.fillStyle = '#9c8a80'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { const y = r() * h, cx = r() * w, l = 30 + r() * 120; x.strokeStyle = r() < 0.6 ? 'rgba(70,58,52,0.35)' : 'rgba(220,205,195,0.25)'; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(cx, y); x.quadraticCurveTo(cx + l / 2, y + (r() - 0.5) * 8, cx + l, y + (r() - 0.5) * 6); x.stroke(); x.beginPath(); x.moveTo(cx - w, y); x.lineTo(cx - w + l, y); x.stroke(); }
    for (let i = 0; i < 7; i++) { x.fillStyle = `rgba(60,50,45,${0.04 + 0.05 * r()})`; x.fillRect(r() * w, 0, 8 + r() * 14, h); }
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

/**
 * Hanging flower spikes (wisteria): from the twigs of the crown, the more the nearer its rim, each two cards crossed that hang straight down, cut to the spike's own shape
 * (wide at the top, drawn to a point), and lit as the crown is lit where they hang: a card lit by its own face was bright on one side of the cross and black on the other.
 */
const SPIKE = 0.25, POINT = 0.26; // (how wide for its length, and how much of that is left at the tip)
function hangers(r, sites, n, len) {
  const m = new Mesh(), pool = sites.slice(), mid = V();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  pool.forEach((s) => mid.add(s.p)); mid.divideScalar(Math.max(1, pool.length));
  let R = 0.1; pool.forEach((s) => { R = Math.max(R, Math.hypot(s.p.x - mid.x, s.p.z - mid.z)); });
  let left = n;
  for (const s of pool) {
    if (left <= 0) break;
    if (r() > 0.3 + 0.8 * Math.hypot(s.p.x - mid.x, s.p.z - mid.z) / R) continue;
    const top = V().copy(s.p).add(V((r() - 0.5) * 0.5, -0.1 - r() * 0.25, (r() - 0.5) * 0.5)), L = Math.min(len * (0.6 + 0.75 * r()), top.y - 1.1), W = L * SPIKE, a0 = r() * TAU, cx = Math.floor(r() * 4) * 0.25;
    if (L < 0.45) continue;
    left--;
    const round = V(top.x - mid.x, 0, top.z - mid.z).normalize(); round.y = 0.45;
    for (const a of [a0, a0 + Math.PI / 2]) {
      const sx = Math.cos(a), sz = Math.sin(a), nr = V(-sz, 0, sx); if (nr.dot(round) < 0) nr.negate(); nr.multiplyScalar(0.3).add(round).normalize();
      const ids = [[-0.5, 0], [0.5, 0], [0.5 * POINT, 1], [-0.5 * POINT, 1]].map(([u, v]) => m.vert(V(top.x + sx * u * W, top.y - v * L, top.z + sz * u * W), nr, cx + (u + 0.5) * 0.25, v, 0.98 - 0.1 * v));
      m.i.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
    }
  }
  return m.geometry();
}
/**
 * The wisteria's spikes, four side by side in the picture: pea flowers in rings down a drooping stalk, wide open and pale at the top, deep violet buds at the tip. Each has a broad
 * petal standing up behind, a light spot on it, and a darker one folded in front. In their own colours, not in grey.
 */
function racemes(x, S, r) {
  const mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t), of = (c, k) => `rgb(${c.map((q) => Math.min(255, Math.max(0, Math.round(q * k)))).join(',')})`;
  const hue = (t) => (t < 0.5 ? mix([228, 206, 255], [190, 150, 248], t / 0.5) : mix([190, 150, 248], [124, 86, 206], (t - 0.5) / 0.5));
  const w = S / 4, H = S;
  for (let c = 0; c < 4; c++) {
    const fl = [], lean = (r() - 0.5) * 0.1, sway = (t) => w * (lean * t + 0.03 * Math.sin(t * 5 + c * 2)), wide = (t) => w * (0.345 - 0.27 * Math.pow(t, 1.05)) * Math.min(1, 0.35 + 6 * t);
    for (let t = 0.04; t < 0.965; t += 0.05 - 0.022 * t) {
      const n = t > 0.9 ? 1 : t > 0.72 ? 3 : t > 0.4 ? 4 : 5, a0 = r() * TAU;
      for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU + 0.5 * (r() - 0.5); fl.push([sway(t) + Math.cos(a) * wide(t) * (n < 2 ? 0.2 : 0.75 + 0.4 * r()), H * (t + 0.028 * (r() - 0.5)), Math.sin(a), t, Math.cos(a)]); }
    }
    fl.sort((a, b) => a[2] - b[2]);
    x.save(); x.beginPath(); x.rect(c * w + 2, 0, w - 4, H); x.clip(); x.translate((c + 0.5) * w, 0); x.lineCap = 'round';
    x.strokeStyle = '#7f9a58'; x.lineWidth = w * 0.03; x.beginPath(); for (let i = 0; i <= 14; i++) x.lineTo(sway(i / 14), H * 0.96 * i / 14); x.stroke();
    for (const [fx, fy, z, t, side] of fl) {
      const R = w * (0.162 - 0.098 * t) * (0.85 + 0.35 * r()), k = (z < -0.2 ? 0.74 : 0.98) + 0.1 * (r() - 0.5), h = hue(clamp(t + 0.16 * (r() - 0.5), 0, 1));
      x.save(); x.translate(fx, fy);
      if (z > -0.2) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = of(hue(1), 0.62); x.globalAlpha = 0.5; x.beginPath(); x.ellipse(0, R * 0.22, R * 1.2, R * 1.2, 0, 0, TAU); x.fill(); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } // (the shade it casts on those behind it)
      x.rotate(side * -0.5 + 0.8 * (r() - 0.5)); x.scale(0.74 + 0.26 * Math.abs(z), 1);
      if (t > 0.84) { x.fillStyle = of(h, k); x.beginPath(); x.ellipse(0, 0, R * 0.66, R * 1.2, 0, 0, TAU); x.fill(); x.restore(); continue; } // (a bud)
      x.fillStyle = of(h, k); x.beginPath(); x.moveTo(0, R * 0.6); x.bezierCurveTo(R * 1.55, R * 0.3, R * 1.25, -R * 1.2, 0, -R * 0.84); x.bezierCurveTo(-R * 1.25, -R * 1.2, -R * 1.55, R * 0.3, 0, R * 0.6); x.fill();
      x.fillStyle = of([255, 248, 240], k); x.beginPath(); x.ellipse(0, -R * 0.24, R * 0.2, R * 0.28, 0, 0, TAU); x.fill();
      x.fillStyle = of(mix(h, hue(1), 0.75), k * 0.94); x.beginPath(); x.ellipse(side * R * 0.2, R * 0.5, R * 0.42, R * 0.6, side * 0.5, 0, TAU); x.fill();
      x.restore();
    }
    x.restore();
  }
}

// ───────────── the kinds ─────────────
const T = (o) => Object.assign({ step: 0.4, taper: 0.6, lean: 0.2, limbs: 0, limbAngle: 0.7, limbLen: 3, minRise: 0.2, leafDepth: 1, leafFrom: 0.4, scatter: 0.8 }, o);
export const KINDS = {
  Oak: {
    h: 8.5, leaf: '#58823a', note: 'broad and low; gnarled limbs reaching out nearly level; lobed leaves',
    P: T({ seed: 9100, trunk: 2.6, radius: 0.44, lean: 0.2, limbs: 7, limbAngle: 1.12, limbLen: 5.4, taper: 0.42, step: 0.46, bow: true, roots: 6, round: 11, depth: 3, side: [0, 0.75, 0.75], sideFrom: [0.5, 0.32, 0.15], sideAngle: [0.9, 0.85, 0.8], sideLen: [0.5, 0.45, 0.5], shorten: 0.4, wiggle: [0.25, 0.55, 0.6, 0.65], rise: [0.02, 0.01, 0.04, 0.05], minRise: 0.1, leafFrom: 0.45 }),
    O: { along: 0.4, fan: 4, leaf: 1.15, wide: 0.95, hang: 0.0, tip: 1.6, clear: 2.8 },
    spray: 'oak', bark: furrowed('#544538', 'rgba(22,17,13,0.85)', 911),
  },
  JapaneseMaple: {
    h: 4.8, leaf: '#e04a30', note: 'small, several stems; the crown in thin flat layers; fine seven-fingered leaves',
    P: T({ seed: 9200, trunk: 1.1, radius: 0.17, lean: 0.35, limbs: 6, limbAngle: 0.8, limbLen: 3.0, taper: 0.45, step: 0.32, bow: true, roots: 5, depth: 3, side: [0, 0.75, 0.75], sideFrom: [0.5, 0.3, 0.15], sideAngle: [0.9, 1.0, 0.9], sideLen: [0.55, 0.45, 0.5], shorten: 0.4, wiggle: [0.2, 0.42, 0.5, 0.6], rise: [0.02, -0.02, -0.02, 0], minRise: 0.05, leafDepth: 1, leafFrom: 0.4 }),
    O: { along: 0.5, fan: 4, leaf: 0.78, wide: 0.95, hang: 0.06, tip: 0.55, out: 0.6, clear: 1.3 },
    spray: 'maple', bark: furrowed('#5c4f4a', 'rgba(34,27,25,0.6)', 921),
  },
  Ginkgo: {
    h: 10, leaf: '#f2c83c', note: 'tall and upright; short level branches; fan-shaped leaves',
    P: T({ seed: 9300, trunk: 8, radius: 0.22, lean: 0.05, taper: 0.8, depth: 2, side: [0.6, 0.45], sideFrom: [0.3, 0.25], sideAngle: [0.85, 0.7], sideLen: [0.3, 0.45], shorten: 0.8, wiggle: [0.05, 0.2, 0.3], rise: [0.02, 0.02, 0.01], minRise: 0.35, leafFrom: 0.3, topLeaves: 0.5 }),
    C: { blobs: 34, blob: 0.8, perBlob: 26, leaf: 0.7, scatter: 0.8 },
    spray: 'ginkgo', bark: furrowed('#857565', 'rgba(40,32,26,0.8)', 931),
  },
  CloudPine: {
    h: 5.5, leaf: '#517f4a', note: 'a leaning, crooked trunk; needles in flat pads at the ends of level boughs (the garden pine)',
    build: cloudPine, spray: (r) => (x, S) => { for (let c = 0; c < 4; c++) pineTufts(x, (c % 2) * S / 2, Math.floor(c / 2) * S / 2, S / 2, r, c < 2); }, bark: scaly('#46382f', ['#665144', '#6f594a', '#5c493d', '#7a6453'], 941, 7, 15), // (world/procpines.js)
  },
  Cypress: {
    h: 11, leaf: '#5d8c58', note: 'a narrow flame of dark green, tight to its trunk',
    P: T({ seed: 9500, trunk: 10, radius: 0.22, lean: 0.04, taper: 0.85, depth: 1, side: [0.5], sideFrom: [0.1], sideAngle: [0.45], sideLen: [0.08], shorten: 0.6, wiggle: [0.03, 0.2], rise: [0.0, 0.02], leafFrom: 2 }),
    C: { blobs: 40, blob: 0.8, perBlob: 46, leaf: 0.62, flat: 1.2, scatter: 0.5 }, column: true,
    spray: 'cypress', bark: furrowed('#7a5a45', 'rgba(40,26,18,0.8)', 951),
  },
  Baobab: {
    h: 9, leaf: '#6f9447', note: 'a vast bottle of a trunk; short crooked limbs; a sparse crown on top',
    P: T({ seed: 9600, trunk: 6.2, radius: 1.25, lean: 0.05, taper: 0.5, limbs: 8, limbAngle: 1.05, limbLen: 4.6, limbR: 0.34, step: 0.5, bow: true, round: 14, flare: 0.3, depth: 3, side: [0, 0.75, 0.7], sideFrom: [1, 0.35, 0.2], sideAngle: [0, 0.85, 0.8], sideLen: [0, 0.42, 0.5], shorten: 0.35, wiggle: [0.03, 0.5, 0.6, 0.6], rise: [0.0, 0.04, 0.06, 0.05], minRise: 0.1, leafFrom: 0.6 }),
    O: { along: 0.6, fan: 5, leaf: 1.1, wide: 0.95, hang: -0.05, tip: 1.4, clear: 5.6 }, bottle: true,
    spray: 'baobab', bark: baobabBark(961),
  },
  Acacia: {
    h: 7, leaf: '#9db354', note: 'a leaning trunk forking up into a wide, flat-topped umbrella of tiny leaves',
    P: T({ seed: 9700, trunk: 2.6, radius: 0.22, lean: 0.5, limbs: 6, limbAngle: 0.92, limbLen: 5.0, taper: 0.45, step: 0.45, bow: true, roots: 4, depth: 3, side: [0, 0.85, 0.8], sideFrom: [0.6, 0.45, 0.2], sideAngle: [0.8, 0.9, 0.9], sideLen: [0.4, 0.42, 0.5], shorten: 0.3, wiggle: [0.25, 0.36, 0.5, 0.5], rise: [0.02, 0.03, 0.03, 0.0], minRise: 0.1, leafDepth: 1, leafFrom: 0.58, press: [4.1, 0.34] }),
    O: { along: 1, fan: 5, leaf: 1.4, wide: 1, hang: -0.06, tip: 0.6, out: 0.5, clear: 3.8 },
    spray: 'acacia', bark: furrowed('#4c3e32', 'rgba(20,14,11,0.85)', 971),
  },
  Wisteria: {
    h: 5.8, leaf: '#6f9a45', flowers: '#ffffff', note: 'a twisted trunk, arching limbs, and long hanging spikes of violet flowers',
    P: T({ seed: 9800, trunk: 2.4, radius: 0.28, lean: 0.5, limbs: 6, lead: false, limbAngle: 0.98, limbLen: 4.2, taper: 0.45, step: 0.4, bow: true, roots: 5, depth: 3, side: [0, 0.8, 0.75], sideFrom: [0.4, 0.3, 0.15], sideAngle: [0.8, 0.95, 0.9], sideLen: [0.5, 0.42, 0.5], shorten: 0.35, wiggle: [0.5, 0.6, 0.6, 0.6], rise: [0.02, -0.02, -0.03, -0.03], minRise: 0.05, leafFrom: 0.4, press: [3.1, 0.4] }),
    O: { along: 0.6, fan: 4, leaf: 0.95, wide: 0.9, hang: 0.1, tip: 1.0, clear: 2.1 }, hang: [230, 1.15],
    spray: 'wisteria', bark: furrowed('#5f564c', 'rgba(30,26,22,0.78)', 981),
  },
  Bamboo: {
    h: 9, leaf: '#8fba55', note: 'a clump of tall green ringed canes, sprays of long thin leaves up their tops',
    O: { along: 1, fan: 4, leaf: 0.95, wide: 0.85, hang: 0.55, tip: 1.4, out: 0.8, follow: 0.1 }, canes: true,
    spray: 'bamboo', bark: bambooBark,
  },
  DeadTree: {
    h: 6, note: 'bare and crooked, its bark charred grey (for the volcanic country)',
    P: T({ seed: 9900, trunk: 2.8, radius: 0.32, lean: 0.5, limbs: 4, lead: false, limbAngle: 0.86, limbLen: 4.1, taper: 0.45, bow: true, roots: 6, reach: 1.2, depth: 3, side: [0, 0.6, 0.7], sideFrom: [0.4, 0.3, 0.2], sideAngle: [0.8, 0.95, 0.9], sideLen: [0.5, 0.45, 0.5], shorten: 0.35, wiggle: [0.35, 0.6, 0.75, 0.8], rise: [0.02, 0.01, 0.03, 0.02], minRise: 0.0 }),
    bare: true, bark: charredBark(991),
  },
};

/**
 * The kinds that grow in the world (the owner, 2026-12-03: "add them where you suggested"), by family (world/wilds.js
 * says where): the oak in the meadows, the Japanese maple and the cloud pine about the hearts and shrines, the
 * baobab and the acacia at the desert's edge, the wisteria in the enchanted wood, the bamboo in lush woods and
 * the dead tree in the volcanic country. (The ginkgo and the cypress are not grown: only seen in the studio.)
 */
export const GROWN = { oak: 'Oak', japanesemaple: 'JapaneseMaple', cloudpine: 'CloudPine', baobab: 'Baobab', acacia: 'Acacia', wisteria: 'Wisteria', bamboo: 'Bamboo', deadtree: 'DeadTree' };

/** A clump of bamboo: canes leaning a little out from the clump's middle, leaf sprays up their tops. */
function canes(r) {
  const wood = new Mesh(), sites = [], N = 18 + Math.floor(r() * 8);
  for (let k = 0; k < N; k++) {
    const a = r() * TAU, d = 0.9 * Math.sqrt(r()), x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, H = (8 + 3 * r()) * (1 - 0.2 * d), lean = 0.06 + 0.16 * d + 0.06 * r(), bend = 0.06 + 0.1 * r(), rad = 0.04 + 0.025 * r();
    const pts = [], radii = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(V(x0 + Math.cos(a) * (lean * t + bend * t * t) * H, -0.2 + t * H, z0 + Math.sin(a) * (lean * t + bend * t * t) * H)); radii.push(rad * (1 - 0.35 * t)); }
    tube(wood, pts, radii, 5, () => 1, 1, 1 / 0.45);
    for (let i = 6; i <= 12; i++) { const b = a + (r() - 0.5) * 4; if (i < 12 && r() < 0.35) continue; sites.push({ p: pts[i].clone(), d: V(Math.cos(b), 0.2, Math.sin(b)), depth: 2, end: true }); }
  }
  return { wood: wood.geometry(), sites };
}
/** The cypress's flame: clumps up and round its trunk, widest two-fifths of the way up, to a point. */
function flame(r, H) {
  const sites = [];
  for (let k = 0; k < 40; k++) {
    const u = 0.08 + 0.9 * (k / 39), R = 1.0 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)), 0.6) * (u > 0.4 ? 1 - (u - 0.4) * 1.1 : 1) + 0.15, a = k * 2.4 + r() * 0.5;
    sites.push({ p: V(Math.cos(a) * R * 0.35, u * H, Math.sin(a) * R * 0.35), d: V(0, 1, 0), end: true, rb: Math.max(0.3, R * 0.85 * (0.6 + 0.4 * Math.min(1, u / 0.35))) });
  }
  return sites;
}

/** One tree of a kind, variant 1..5: its geometries by part name. */
function buildKind(name, K, v) {
  const r = mulberry32((K.P ? K.P.seed : 9050) + v * 977), out = {};
  if (K.build) { const t = K.build(v); return { [name + '_Bark']: t.wood, [name + '_Leaves']: t.leaves }; }
  if (K.canes) {
    const { wood, sites } = canes(r);
    out[name + '_Bark'] = wood; out[name + '_Leaves'] = openCrown(r, K.O, sites);
    return out;
  }
  const { branches, sites } = grow(r, K.O && K.O.clear ? { clear: K.O.clear, ...K.P } : K.P);
  if (K.bottle) { // (the trunk as a bottle: swelling a little to the middle, narrowing fast at the top)
    const tr = branches.find((b) => b.depth === 0);
    tr.radii = tr.radii.map((_, i) => { const t = i / (tr.radii.length - 1); return K.P.radius * (1.08 - 0.12 * t + 0.1 * Math.sin(Math.PI * t)) * (t < 0.72 ? 1 : 1 - (t - 0.72) * 1.7); });
  }
  out[name + '_Bark'] = woodOf(r, K.P, branches);
  if (K.bare) return out;
  const top = Math.max(...branches.find((b) => b.depth === 0).pts.map((p) => p.y));
  out[name + '_Leaves'] = K.O ? openCrown(r, K.O, sites) : crown(r, K.C, K.column ? flame(r, top) : sites);
  if (K.hang) out[name + '_Flowers'] = hangers(r, sites.filter((s) => s.depth >= 1), K.hang[0], K.hang[1]);
  return out;
}

/** Every new kind, five of each, and their textures. */
export function newTrees(only = null) {
  const models = {}, tex = {};
  for (const [name, K] of Object.entries(KINDS)) {
    if (only && !only.includes(name)) continue;
    for (let v = 1; v <= 5; v++) models[name + '_' + v] = buildKind(name, K, v);
    const t = name.toLowerCase(), r = mulberry32((K.P ? K.P.seed : 9050) + 13);
    if (K.spray) tex[t + '_leaves'] = leafAtlas(1024, K.build ? K.spray(r) : paintSprays(K.spray, r));
    if (K.hang) tex[t + '_flowers'] = leafAtlas(1024, (x, S) => racemes(x, S, r), [186, 156, 236]);
    tex[t + '_bark'] = barkTexture(256, 256, K.bark);
  }
  return { models, tex };
}
