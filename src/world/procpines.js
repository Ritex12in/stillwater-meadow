// Pines grown from code, in place of the downloaded ones (Pine_1..5 and PineTree_1..5: core/assets.js). The owner, 2026-12-26, of another game's trees ("why there tree looks good"),
// then of ours: "rework on every tree". The old ones wore a bough as one broad smooth leaf; these have what a fir has:
//   - a straight trunk that thins to its top, standing on roots, a few dead twigs low down, and the trunk to be seen between the tiers;
//   - thin boughs in uneven tiers, few to a tier and set unevenly round it, heavier and longer to one side; the lowest hang and turn up at their
//     tips, the highest reach upward (the proportions were measured on the old ones: docs/endless-world.md, "How the pines are grown from code");
//   - on every bough sprays of fine needles: one along its end, the others in pairs to both sides, each hanging a little, with the light on their tips
//     and the shade in toward the trunk, one a little bluer or yellower than the next.
//
// The kit's contract is kept (world/proctrees.js says what that is): `<name>_Bark` and `<name>_Leaves`, indexed, each spray and each branch its own connected
// piece, a spray's foot at the lower edge of its quarter of the picture; the picture grey with alpha (the game tints it); a spray is lit as part of its bough's round shape.
import * as THREE from 'three';
import { TAU, lerp, clamp, mulberry32 } from '../core/math.js';
import { Mesh, woodOf, leafAtlas, barkTexture } from './proctrees.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const grey = (v, a = 1) => { const k = clamp(Math.round(v), 0, 255); return a === 1 ? `rgb(${k},${k},${k})` : `rgba(${k},${k},${k},${a})`; };

/**
 * The kinds of pine, at the heights the game stands them (`H`, m). `begin`: where the boughs start, as a share of the height; `tiers`, `per`: how many tiers, and the
 * boughs to a tier (least, most). By how far up the crown a tier is (`u`: 0 the lowest .. 1 the top): `reach` how long its boughs are (m), `way` how they go
 * (up at first, how much they sag, how much their tips turn up again, all as shares of their length). `radius`: the trunk's; `lop`: how much heavier one side is.
 * `shapes`: what sets each of the five apart: { reach (times), begin (added), lop (added), lean, bend (of the height), two (a second top), gap (a tier it has lost), tiers }.
 */
export const PINES = {
  // a fir: a broad cone, its lowest boughs sweeping out over the ground
  Pine: {
    seed: 8100, H: 6.4, begin: 0.25, tiers: 12, per: [4, 5], reach: (u) => lerp(2.15, 0.26, Math.pow(u, 0.96)), way: (u) => [lerp(0.02, 0.95, u * u), lerp(0.7, 0.36, u), lerp(0.36, 0.1, u)],
    radius: 0.2, lop: 0.16, roots: 5, dead: [3, 5],
    shapes: [{}, { reach: 1.08, begin: -0.05, lop: 0.08 }, { lop: 0.2, lean: 0.07, bend: 0.03 }, { reach: 0.84, begin: -0.04, bend: 0.012 }, { reach: 1.03, begin: 0.05, two: 0.7, gap: 3 }],
  },
  // a spire: tall and slender, its short boughs hanging close about a trunk bare to a third of its height
  PineTree: {
    seed: 8300, H: 7.6, begin: 0.27, tiers: 14, per: [4, 5], reach: (u) => 0.22 + 1.08 * Math.pow(Math.sin(Math.PI * clamp(0.2 + 0.78 * u, 0, 1)), 0.95), way: (u) => [lerp(-0.2, 0.95, u * u), lerp(0.8, 0.4, u), lerp(0.26, 0.1, u)],
    radius: 0.17, lop: 0.12, roots: 4, dead: [5, 7],
    shapes: [{}, { begin: 0.09, reach: 0.95 }, { reach: 1.14, begin: -0.05, lop: 0.1, tiers: 13 }, { lean: 0.1, bend: 0.06, lop: 0.14 }, { begin: 0.04, two: 0.74, gap: 4 }],
  },
};

/**
 * One card of needles laid along `path` (its foot first), lit as if it were part of a round shape about `mid` (the crown, a pad), whichever of its faces you see; hanging to both sides of its stem as a roof hangs from its ridge (`fold`: how steeply; 0 a flat card, half
 * the triangles, for the small ones). `up`: which way it faces; `W` its breadth, `cell` its quarter of the picture, `tone` how light it
 * is, `hue` how yellow (above 0) or blue. Its tip is the year's growth, lighter and yellower.
 */
export function needleCard(m, path, up, mid, W, fold, cell, tone, hue) {
  const cx = (cell % 2) * 0.5, cy = Math.floor(cell / 2) * 0.5, n = path.length, T = V(), S = V(), N = V(), p = V(), q = V(), rows = [], across = fold ? [-1, 0, 1] : [-1, 1];
  for (let i = 0; i < n; i++) {
    T.subVectors(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]).normalize(); N.copy(up).addScaledVector(T, -up.dot(T)).normalize(); S.crossVectors(T, N);
    const t = i / (n - 1), s = tone * lerp(0.86, 1.14, t), h = hue + 0.07 * t;
    rows.push(across.map((k) => {
      p.copy(path[i]).addScaledVector(S, k * W / 2).addScaledVector(N, -Math.abs(k) * W / 2 * fold);
      q.copy(p).sub(mid).normalize().multiplyScalar(0.85).addScaledVector(N, 0.36).addScaledVector(S, k * 0.2); q.y += 0.1; q.normalize();
      const at = m.vert(p, q, cx + 0.25 + k * 0.25, cy + 0.5 * (1 - t), 1), c = k ? s : s * 0.94;
      m.c[at * 3] = c * (1 + h); m.c[at * 3 + 1] = c * (1 + h * 0.3); m.c[at * 3 + 2] = c * (1 - h * 0.9);
      return at;
    }));
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < across.length - 1; j++) m.i.push(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]);
}

/** One pine: { <name>_Bark, <name>_Leaves }. */
export function buildPine(name, P, variant) {
  const r = mulberry32(P.seed + variant * 977), H = P.H, A = P.shapes[variant - 1], branches = [], leaf = new Mesh(), UP = V(0, 1, 0);
  // the trunk: a slight lean and one slow bend, thinning to the top
  const N = 10, la = r() * TAU, lean = A.lean || 0.012 + 0.02 * r(), ba = r() * TAU, bend = A.bend || 0.008 + 0.012 * r(), trunk = [], radii = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, k = Math.sin(Math.PI * t) * bend * H;
    trunk.push(V(Math.cos(la) * lean * H * t + Math.cos(ba) * k, t * H - 0.3 * (1 - t), Math.sin(la) * lean * H * t + Math.sin(ba) * k)); radii.push(Math.max(0.01, P.radius * Math.pow(1 - t, 1.2)));
  }
  branches.push({ pts: trunk, radii, depth: 0 });
  const along = (pts) => (y) => { let i = 1; while (i < pts.length - 1 && pts[i].y < y) i++; return V().lerpVectors(pts[i - 1], pts[i], clamp((y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y), 0, 1)); }, at = along(trunk);
  // dead twigs below the living boughs: thin, crooked, level or hanging
  const y0 = (P.begin + (A.begin || 0)) * H, dead = P.dead[0] + Math.floor(r() * (P.dead[1] - P.dead[0] + 1));
  for (let k = 0; k < dead; k++) {
    const az = k * 2.4 + r(), len = 0.3 + r() * 0.6, pts = [at(lerp(0.45 * y0, y0 * 1.2, (k + r()) / dead))], d = V(Math.cos(az), (r() - 0.6) * 0.5, Math.sin(az)).normalize();
    for (let i = 1; i <= 2; i++) { d.add(V((r() - 0.5) * 0.8, (r() - 0.6) * 0.7, (r() - 0.5) * 0.8)).normalize(); pts.push(pts[i - 1].clone().addScaledVector(d, len / 2)); }
    branches.push({ pts, radii: [0.024, 0.015, 0.004], depth: 3 });
  }
  // a bough from `base`, going `az`, `len` long, `u` up the crown
  const bough = (base, az, len, u) => {
    const out = V(Math.cos(az), 0, Math.sin(az)), aside = V(-out.z, 0, out.x), sway = (r() - 0.5) * 0.35, way0 = P.way(u).map((q) => q * (0.8 + 0.4 * r())), low = base.y + len * (way0[0] - way0[1] + way0[2] - 0.3), [rise, sag, tip] = [way0[0], way0[1] - Math.max(0, 0.3 - low) / len, way0[2]]; // (the lowest hang close over the ground, not into it)
    const on = (s) => V().copy(base).addScaledVector(out, len * s).addScaledVector(aside, sway * len * s * s).add(V(0, len * (rise * s - sag * s * s + tip * s * s * s), 0));
    if (len > 0.42) branches.push(len > 1.05 ? { pts: [on(0), on(0.42), on(0.84)], radii: [0.018 + len * 0.012, 0.014 + len * 0.007, 0.005], depth: 3 } : { pts: [on(0), on(0.72)], radii: [0.022, 0.006], depth: 3 });
    const mid = V().copy(base).add(V(0, -0.3 * len, 0)), light = lerp(1.14, 1.03, u) * (0.94 + 0.12 * r()), shade = (s) => light * lerp(0.9, 1, clamp(s, 0, 1)), hue = () => (r() - 0.5) * 0.2, big = (l) => (l > 0.62 ? 0 : 2) + (r() < 0.5 ? 0 : 1);
    // the sprays to its sides, in pairs, then the one along its end. They hang, as a spruce's do: laid out flat they were gone when seen from the side
    const pairs = len > 1.45 ? [0.17, 0.4, 0.63] : len > 0.9 ? [0.17, 0.5] : len > 0.4 ? [0.1, 0.46] : [0.2];
    pairs.forEach((s0) => [-1, 1].forEach((sd) => {
      const s = s0 + (r() - 0.5) * 0.1, foot = on(s), dir = on(s + 0.05).sub(foot).normalize(), a = 0.95 + 0.25 * (r() - 0.5) - 0.2 * s, l = (0.14 + len * (0.62 - 0.42 * s)) * (0.84 + 0.32 * r());
      const way = V().copy(dir).multiplyScalar(Math.cos(a)).addScaledVector(aside, sd * Math.sin(a)); way.y -= (0.42 + 0.4 * r()) * lerp(1, 0.7, u); way.normalize();
      const up = V().copy(UP).addScaledVector(aside, sd * 0.75).addScaledVector(out, 0.2).add(V((r() - 0.5) * 0.6, 0, (r() - 0.5) * 0.6));
      needleCard(leaf, [foot, V().copy(foot).addScaledVector(way, l).add(V(0, -l * 0.08, 0))], up, mid, l * 0.84, l > 0.56 ? 0.3 : 0, big(l), shade(s + 0.3), hue());
    }));
    const f = len > 0.9 ? 0.48 : 0.3, up = V().copy(UP).addScaledVector(out, 0.2).add(V((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4)), L = len * (1.05 - f);
    needleCard(leaf, len > 1.45 ? [on(f), on(f + (1.05 - f) / 2), on(1.05)] : [on(f), on(1.05)], up, mid, Math.max(0.34, L * 0.86), 0.6, big(L), shade(1), hue());
  };
  // the tiers: uneven gaps, closer together toward the top; the boughs of a tier spread round, not straight over those below; heavier to one side
  const heavy = r() * TAU, lop = P.lop + (A.lop || 0);
  const crown = (axis, from, to, tiers, u0, grow, lost) => {
    const gaps = Array.from({ length: tiers - 1 }, (_, i) => (0.74 + 0.52 * r()) * lerp(1.35, 0.55, i / (tiers - 2))), sum = gaps.reduce((a, g) => a + g, 0); let y = from, turn = r() * TAU;
    for (let k = 0; k < tiers; k++) {
      const u = lerp(u0, 1, k / (tiers - 1)), n = P.per[0] + Math.floor(r() * (P.per[1] - P.per[0] + 1) * 0.999); turn += 2.4;
      if (k !== lost) for (let j = 0; j < n; j++) {
        const az = turn + (j + (r() - 0.5) * 0.55) / n * TAU, len = P.reach(u) * (A.reach || 1) * grow * (0.76 + 0.34 * r()) * (1 + lop * Math.cos(az - heavy));
        if (u < 0.8 && r() < 0.08 - 0.1 * Math.cos(az - heavy)) continue; // (here and there one is missing, on the lighter side)
        bough(axis(y + (r() - 0.5) * 0.18 * (1 - u)), az, Math.max(0.24, len), u);
      }
      if (k < tiers - 1) y += gaps[k] / sum * (to - from);
    }
    // the leader: the last shoot, upright
    const foot = axis(to - 0.02 * H), end = V().copy(axis(to + 0.05 * H)).add(V(0, 0.16, 0));
    for (let j = 0; j < 2; j++) { const a = heavy + j * Math.PI / 2, o = V(Math.cos(a), 0, Math.sin(a)); needleCard(leaf, [foot, end], o, V().copy(foot).addScaledVector(o, -0.3), 0.24, 0, 2 + j, 1, 0.03); }
  };
  crown(at, y0 + 0.02 * H, 0.95 * H, A.tiers || P.tiers, 0, 1, A.gap);
  if (A.two) { // a second top: a bough that turned upward when the first was hurt
    const y = A.two * H, a = heavy + 2.2, o = V(Math.cos(a), 0, Math.sin(a)), b = at(y), top = 0.9 * H, pts = [b, V().copy(b).addScaledVector(o, 0.3).add(V(0, 0.16, 0)), V().copy(b).addScaledVector(o, 0.42).add(V(0, 0.5, 0)), V().copy(b).addScaledVector(o, 0.46).setY(top + 0.05 * H)];
    branches.push({ pts, radii: [0.07, 0.055, 0.045, 0.008], depth: 2 }); crown(along(pts), y + 0.5, top, 4, 0.72, 0.8);
  }
  return { [name + '_Bark']: woodOf(r, { radius: P.radius, roots: P.roots, round: 7, bow: true, flare: 0.6 }, branches), [name + '_Leaves']: leaf.geometry() };
}

/**
 * How each of the five garden pines stands. `lean`: how far its top is from its foot (m); `swing`: how far the trunk swings to and fro on the way; `boughs`: where a
 * bough leaves the trunk (share of the height), which way it goes (in half turns from the lean), how far (m), and how wide the pad at its end is (m, its radius); `top`:
 * the pad on the trunk's end. Composed by hand, as a gardener would: a bough at the outer side of a bend, long ones low, no pad straight over another.
 */
const CLOUDS = [
  { lean: 0.9, swing: 0.42, top: 0.95, boughs: [[0.34, 1.0, 1.75, 0.9], [0.48, 0.12, 1.5, 0.84], [0.6, -0.62, 1.35, 0.76], [0.72, 0.62, 1.15, 0.72], [0.84, -0.95, 0.9, 0.62]] },
  { lean: 1.7, swing: 0.3, top: 0.92, boughs: [[0.3, 0.15, 1.6, 0.86], [0.44, -0.4, 1.5, 0.82], [0.57, 0.85, 1.4, 0.8], [0.7, 0.3, 1.2, 0.72], [0.82, -0.75, 0.95, 0.64]] },
  { lean: 0.35, swing: 0.34, top: 0.82, boughs: [[0.3, 0.1, 1.6, 0.88], [0.42, 0.98, 1.5, 0.84], [0.56, -0.5, 1.3, 0.76], [0.68, 0.5, 1.15, 0.7], [0.8, -0.95, 0.85, 0.62]] },
  { lean: 0.7, swing: 0.5, top: 0.98, boughs: [[0.32, 0.9, 2.5, 0.95], [0.48, -0.2, 1.45, 0.8], [0.6, 0.42, 1.3, 0.74], [0.72, -0.85, 1.15, 0.7], [0.84, 0.2, 0.9, 0.62]] },
  { lean: 1.1, swing: 0.36, top: 0.86, boughs: [[0.38, 0.0, 1.5, 0.86], [0.52, 1.1, 1.6, 0.86], [0.66, 0.45, 1.15, 0.74], [0.8, -0.6, 0.95, 0.68]], two: true },
];
/**
 * The cloud pine, the garden pine of the blossom country: a thick trunk that swings as it goes up, level boughs, and at the end of each a pad: twigs fanning out,
 * and on them sprays of long needles, a ring lying outward for its rim and a dome of others standing up over it. The sky shows between the pads.
 */
export function cloudPine(v) {
  const r = mulberry32(9400 + v * 977), C = CLOUDS[v - 1], leaf = new Mesh(), branches = [], UP = V(0, 1, 0), la = r() * TAU, L = V(Math.cos(la), 0, Math.sin(la)), X = V(-L.z, 0, L.x);
  const N = 9, H = 4.5, trunk = [], radii = [];
  for (let i = 0; i <= N; i++) { const t = i / N, s = Math.sin(t * 5.4 - 0.4) * C.swing * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.9))); trunk.push(V().addScaledVector(L, C.lean * Math.pow(t, 1.2) + s).addScaledVector(X, C.swing * 0.6 * Math.sin(t * 4.2)).setY(t * H - 0.3 * (1 - t))); radii.push(0.2 * (1 - 0.66 * t)); }
  branches.push({ pts: trunk, radii, depth: 0 });
  const at = (t) => { const k = clamp(t, 0, 1) * N, i = Math.min(N - 1, Math.floor(k)); return V().lerpVectors(trunk[i], trunk[i + 1], k - i); };
  /** A pad round `c`, `R` wide: its twigs leave the last piece of its bough, `back` to `from`, one after the other. */
  const pad = (c, R0, back, from) => {
    const R = R0 * 1.3, mid = V().copy(c).add(V(0, -0.45 * R, 0)), light = 0.86 + 0.1 * r(), hue = () => (r() - 0.5) * 0.2 - 0.02, n = R > 0.8 ? 5 : 4, a0 = r() * TAU, dir = (a) => V(Math.cos(a), 0, Math.sin(a)), p = V();
    for (let k = 0; k < n; k++) branches.push({ pts: [V().lerpVectors(back, from, lerp(0.2, 0.97, k / (n - 1))), V().copy(c).addScaledVector(dir(a0 + (k + (r() - 0.5) * 0.5) / n * TAU), R * 0.58)], radii: [0.024, 0.008], depth: 3 });
    const rim = Math.round(4 + R * 6), a1 = r() * TAU;
    for (let k = 0; k < rim; k++) { const d = dir(a1 + (k + (r() - 0.5) * 0.5) / rim * TAU), l = R * (0.72 + 0.26 * r()), foot = p.copy(c).addScaledVector(d, R * 0.16).clone(), end = V().copy(foot).addScaledVector(d, l).add(V(0, l * (0.02 + 0.2 * r()), 0)); needleCard(leaf, [foot, end], V().copy(UP).addScaledVector(d, 0.1).add(V((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5)), mid, l * 1.1, 0.26, r() < 0.5 ? 0 : 1, light * 0.9, hue()); }
    const dome = Math.round(5 + R * 10), a2 = r() * TAU;
    for (let k = 0; k < dome; k++) { const d = dir(a2 + k * 2.4), in_ = k / dome, e = lerp(0.45, 1.25, in_), l = R * lerp(0.72, 0.46, in_) * (0.88 + 0.24 * r()), foot = V().copy(c).addScaledVector(d, R * lerp(0.34, 0.06, in_)).add(V(0, R * 0.04, 0)), end = V().copy(foot).addScaledVector(d, l * Math.cos(e)).add(V(0, l * Math.sin(e), 0)); needleCard(leaf, [foot, end], V().copy(UP).multiplyScalar(0.6).addScaledVector(d, -0.5), mid, l * 1.1, 0, r() < 0.5 ? 2 : 3, light * lerp(0.98, 1.06, in_), hue()); }
  };
  for (const [t, way, len, R] of C.boughs) { // level and a little crooked, its end turned up under the pad
    const a = la + way * Math.PI + (r() - 0.5) * 0.3, o = V(Math.cos(a), 0, Math.sin(a)), s = V(-o.z, 0, o.x), b = at(t), k = (r() - 0.5) * 0.5, w = 0.05 + len * 0.016, on = (u, y) => V().copy(b).addScaledVector(o, len * u).addScaledVector(s, len * k * Math.sin(u * 3)).add(V(0, y * len, 0));
    const pts = [b, on(0.2, 0.075), on(0.42, 0.08), on(0.66, 0.05), on(0.95, 0.12)]; branches.push({ pts, radii: [w * 1.15, w * 0.9, w * 0.74, w * 0.58, w * 0.36], depth: 2 });
    pad(V().copy(pts[4]).add(V(0, 0.08, 0)), R, pts[3], pts[4]);
    if (len > 1.55) pad(V().copy(on(0.56, 0.1)).addScaledVector(s, (r() < 0.5 ? -1 : 1) * 0.42).add(V(0, 0.16, 0)), R * 0.62, on(0.42, 0.08), on(0.62, 0.055)); // (a small one halfway, to the side)
  }
  if (C.two) { const b = at(0.44), a = la + 0.7 * Math.PI, o = V(Math.cos(a), 0, Math.sin(a)), q = [b, V().copy(b).addScaledVector(o, 0.34).add(V(0, 0.5, 0)), V().copy(b).addScaledVector(o, 0.3).add(V(0, 1.2, 0)), V().copy(b).addScaledVector(o, 0.62).add(V(0, 1.75, 0))]; branches.push({ pts: q, radii: [0.12, 0.1, 0.075, 0.045], depth: 1 }); pad(V().copy(q[3]).add(V(0, 0.06, 0)), 0.74, V().lerpVectors(q[2], q[3], 0.4), q[3]); }
  pad(V().copy(trunk[N]).add(V(0, 0.06, 0)), C.top, trunk[N - 1], trunk[N]);
  return { wood: woodOf(r, { radius: 0.2, roots: 4, round: 8, bow: true, flare: 0.6, reach: 1.25 }, branches), leaves: leaf.geometry() };
}

/**
 * A spray of a garden pine in one quarter of the picture: a stem, twigs leaving it in pairs, and at the end of every shoot a star of long needles. The needles stand in
 * bundles with clear gaps between them, dark at the star's heart and light at the tips: so it is needles close by, and still a star with points at twenty metres, where
 * single needles would run together into a leaf. `flat`: a wide spray, for a pad's rim; else a narrower one, for its dome.
 */
export function pineTufts(x, ox, oy, S, r, flat) {
  const lo = 2, hi = S - 2, bow = (r() - 0.5) * 0.12, at = (t) => [ox + S * (0.5 + bow * t * t), oy + S * (0.985 - 0.93 * t)], to = (p, a, l) => [p[0] + Math.sin(a) * l, p[1] - Math.cos(a) * l], stars = [];
  const line = (p, q, w) => { x.strokeStyle = grey(90); x.lineWidth = S * w; x.lineCap = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); };
  const needle = (p, a, l, w) => { const e = to(p, a, l), ex = clamp(e[0], ox + lo, ox + hi), ey = clamp(e[1], oy + lo, oy + hi), mx = p[0] + (ex - p[0]) * 0.5, my = p[1] + (ey - p[1]) * 0.5, cx = Math.cos(a) * w, cy = Math.sin(a) * w; x.beginPath(); x.moveTo(p[0], p[1]); x.quadraticCurveTo(mx + cx, my + cy, ex, ey); x.quadraticCurveTo(mx - cx, my - cy, p[0], p[1]); x.fill(); };
  const twig = (p, a, l, side) => { const e = to(p, a, l); line(p, e, 0.0095); stars.push([e, a, 1]); for (const [t, sd] of side) { const q = to(p, a, l * t), b = a + sd * (0.95 + 0.3 * r()), s = to(q, b, S * 0.07); line(q, s, 0.007); stars.push([s, b, 0.84]); } };
  line(at(0), at(0.4), 0.018); line(at(0.4), at(0.8), 0.013);
  for (let i = 0; i < 3; i++) for (const sd of i % 2 ? [-1, 1] : [1, -1]) { const t = 0.15 + 0.23 * i + (sd > 0 ? 0.07 : 0); twig(at(t), sd * (1.12 - 0.5 * t + (r() - 0.5) * 0.16) + bow * t, S * (flat ? 0.3 : 0.23) * (1 - 0.3 * t) * (0.9 + 0.2 * r()), i < 2 ? [[0.45, sd], [0.62, -sd]] : [[0.5, -sd]]); }
  twig(at(0.7), bow * 1.5, S * 0.12, [[0.2, 1], [0.35, -1]]);
  stars.sort((p, q) => q[0][1] - p[0][1]).forEach(([e, a, k]) => { // (the lower ones first, the upper over them)
    const R = S * 0.142 * k * (0.92 + 0.16 * r()), v = 214 + 30 * r(), n = 9 + Math.floor(r() * 3), glow = [0.86, 1, 1.1].map((q) => { const g = x.createRadialGradient(e[0], e[1], R * 0.12, e[0], e[1], R); g.addColorStop(0, grey(v * q * 0.56)); g.addColorStop(0.55, grey(v * q * 0.9)); g.addColorStop(1, grey(v * q * 1.1)); return g; });
    const points = Array.from({ length: n }, (_, i) => { const u = (i + 0.5 + (r() - 0.5) * 0.4) / n * 2 - 1; return [u, a + u * 1.95]; }).sort((p, q) => Math.abs(q[0]) - Math.abs(p[0])); // (those standing off first, those pointing on over them)
    for (const [u, b] of points) { const from = to(e, a, -R * 0.42 * Math.abs(u)), l = R * lerp(1.12, 0.74, u * u); for (const o of [-1, 1, 0]) { x.fillStyle = glow[Math.floor(r() * 3)]; needle(from, b + o * (0.05 + 0.03 * r()), l * (o ? 0.82 + 0.14 * r() : 1), S * 0.0062); } }
  });
}

/**
 * A spray of fir in one quarter of the picture: a stem from the foot at the lower edge, twigs in pairs to both sides, each set with needles all along. `o.pairs` of twigs, `o.reach`
 * the longest (as a share of the quarter), `o.len` a needle. Under the needles lies a thin veil, too thin to be seen close by: far off, where the needles are finer than
 * a dot, it keeps the spray from melting away.
 */
export function firSpray(x, ox, oy, S, r, o) {
  const bow = (r() - 0.5) * 0.14, at = (t) => [ox + S * (0.5 + bow * t * t), oy + S * (0.985 - 0.93 * t)], lo = 3, hi = S - 3;
  const needle = (px, py, a, l, w, v) => {
    const ex = clamp(px + Math.sin(a) * l, ox + lo, ox + hi), ey = clamp(py - Math.cos(a) * l, oy + lo, oy + hi), mx = px + (ex - px) * 0.45, my = py + (ey - py) * 0.45, cx = Math.cos(a) * w, cy = Math.sin(a) * w;
    x.fillStyle = grey(v); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(mx + cx, my + cy, ex, ey); x.quadraticCurveTo(mx - cx, my - cy, px, py); x.fill();
  };
  const twig = (p, a, L, v, fine) => {
    const e = [p[0] + Math.sin(a) * L, p[1] - Math.cos(a) * L], l0 = S * o.len * fine, n = Math.max(4, Math.round(L / (S * o.step * fine))), nx = Math.cos(a), ny = Math.sin(a);
    x.fillStyle = grey(196, 0.3); x.beginPath(); x.moveTo(p[0] - nx * l0 * 0.55, p[1] - ny * l0 * 0.55); x.lineTo(p[0] + nx * l0 * 0.55, p[1] + ny * l0 * 0.55); x.lineTo(e[0] + nx * l0 * 0.4, e[1] + ny * l0 * 0.4); x.lineTo(e[0] + Math.sin(a) * l0 * 0.6, e[1] - Math.cos(a) * l0 * 0.6); x.lineTo(e[0] - nx * l0 * 0.4, e[1] - ny * l0 * 0.4); x.fill();
    x.strokeStyle = grey(104); x.lineWidth = Math.max(1.5, S * 0.007); x.lineCap = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(e[0], e[1]); x.stroke();
    for (let i = 0; i <= n; i++) {
      const t = i / n, q = [p[0] + (e[0] - p[0]) * t, p[1] + (e[1] - p[1]) * t], w = v * lerp(0.84, 1.1, t);
      for (const sd of [-1, 1]) needle(q[0], q[1], a + sd * (lerp(1.05, 0.42, t) + (r() - 0.5) * 0.22), l0 * lerp(1, 0.72, t) * (0.86 + 0.28 * r()), S * o.wide, w * (sd > 0 ? 0.93 : 1.03) + 18 * (r() - 0.5));
    }
    needle(e[0], e[1], a, l0 * 0.8, S * o.wide, v * 1.14);
  };
  x.strokeStyle = grey(92); x.lineWidth = S * 0.016; x.beginPath(); for (let i = 0; i <= 8; i++) { const p = at(i / 8); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); } x.stroke();
  for (let i = 0; i < o.pairs; i++) {
    const t = 0.07 + 0.78 * (i / (o.pairs - 1)), L = S * o.reach * Math.pow(Math.sin(Math.PI * (0.24 + 0.68 * t)), 0.9);
    for (const sd of i % 2 ? [-1, 1] : [1, -1]) twig(at(t + (sd > 0 ? 0.03 : 0)), sd * (1.0 - 0.32 * t + (r() - 0.5) * 0.12) + bow * t, L * (0.86 + 0.24 * r()), 208 + 32 * r() + 18 * t, 1);
  }
  twig(at(0.72), bow * 1.4, S * 0.235, 236, 1);
}

/**
 * Bark in plates (a fir's, a pine's): scales in staggered rows, no two alike, each a little lit above and shaded below, with thin cracks between them. The picture is
 * stretched upward on the trunk, about twice at its foot: a scale as broad as it is high here stands twice as high there. `cols`, `rows`: how many there are.
 */
export function scaly(crack, plates, seed, cols = 8, rows = 15) {
  return (x, w, h) => {
    const r = mulberry32(seed), pw = w / cols, ph = h / rows; x.fillStyle = crack; x.fillRect(0, 0, w, h);
    const cells = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cells.push([(i + (j % 2) / 2 + (r() - 0.5) * 0.8) * pw, (j + 0.5 + (r() - 0.5) * 0.9) * ph, 0.34 + 0.34 * r(), 0.42 + 0.44 * r(), plates[Math.floor(r() * plates.length)], Array.from({ length: 9 }, () => 0.66 + 0.5 * r())]);
    for (const [cx, cy, a, b, c, rim] of cells) for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) {
      if (cx + dx < -pw || cx + dx > w + pw || cy + dy < -ph || cy + dy > h + ph) continue;
      const shape = (k, ox, oy) => { x.beginPath(); rim.forEach((q, i) => { const t = i / rim.length * TAU, X = cx + dx + ox + Math.cos(t) * pw * a * q * k, Y = cy + dy + oy + Math.sin(t) * ph * b * q * k; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); }); x.closePath(); x.fill(); };
      x.fillStyle = crack; shape(1.1, 0, 1); x.fillStyle = c; shape(1, 0, 0); x.globalAlpha = 0.07; x.fillStyle = '#fff'; shape(0.62, -pw * 0.05, -ph * 0.12); x.globalAlpha = 1;
    }
    for (let i = 0; i < 46; i++) { x.globalAlpha = 0.1 + 0.12 * r(); x.fillStyle = r() < 0.6 ? crack : '#c9b7a4'; x.fillRect(r() * w, r() * h - h * 0.1, 1 + r() * 3, h * (0.08 + 0.2 * r())); }
    x.globalAlpha = 1;
  };
}

/** The pines and their textures, in the kit's shape: { models, tex }, under the names the loaded ones had. */
export function procPines() {
  const models = {}, tex = {};
  for (const [name, P] of Object.entries(PINES)) for (let v = 1; v <= 5; v++) models[name + '_' + v] = buildPine(name, P, v);
  // (two quarters with many fine twigs, for the large sprays, and two with fewer and coarser ones for the small)
  const atlas = (seed, o) => { const r = mulberry32(seed); return leafAtlas(1024, (x, S) => { for (let c = 0; c < 4; c++) firSpray(x, (c % 2) * S / 2, Math.floor(c / 2) * S / 2, S / 2, r, c < 2 ? o[0] : o[1]); }, [222, 222, 222]); };
  tex.pine_leaves = atlas(8111, [{ pairs: 8, reach: 0.36, len: 0.062, step: 0.0165, wide: 0.0078 }, { pairs: 6, reach: 0.36, len: 0.085, step: 0.022, wide: 0.0105 }]);
  tex.slimpine_leaves = atlas(8311, [{ pairs: 7, reach: 0.34, len: 0.07, step: 0.018, wide: 0.008 }, { pairs: 5, reach: 0.34, len: 0.095, step: 0.024, wide: 0.0115 }]);
  tex.pine_bark = barkTexture(256, 512, scaly('#4a3c33', ['#6b574a', '#766154', '#61503f', '#7f6b5c', '#6a5a50'], 81));
  tex.slimpine_bark = barkTexture(256, 512, scaly('#57392c', ['#80594a', '#8d6350', '#74503f', '#996e57', '#7a5a4b'], 83, 7, 13));
  return { models, tex };
}
