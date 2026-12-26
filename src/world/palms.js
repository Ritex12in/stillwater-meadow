// The palm of the warm beaches, and of the desert heart's oasis (world/biomethings.js draws the wild ones, world/buildings.js borrows it). The owner,
// 2026-12-26: "rework on every tree". It had been a post with ten flat triangles. Now: a trunk that leans out from a swollen foot and rises to the light, ringed
// with the scars of the leaves it has dropped; a crown of feathered fronds, every one a strip that bends down under its own weight with its leaflets
// hanging to both sides of the rib, the young ones upright in the middle; under them a few dead ones, brown, hanging against the trunk, and the nuts.
import * as THREE from 'three';
import { TAU, lerp, clamp, mulberry32 } from '../core/math.js';
import { cutoutDepth } from '../core/materials.js';
import { Mesh, tube, leafAtlas, barkTexture } from './proctrees.js';
import { crownStd, barkStd } from './kitplants.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), GREEN = [1, 1, 1], DEAD = [1.72, 0.84, 1.42]; // (a dead frond is brown under the green its tree is tinted with)
const grey = (v, a = 1) => { const k = clamp(Math.round(v), 0, 255); return a === 1 ? `rgb(${k},${k},${k})` : `rgba(${k},${k},${k},${a})`; };

/**
 * One frond: a strip along the rib, folded along it like a roof (`fold`: how steeply at the foot, at the tip). It sets out from `from` the way `az`, rising at
 * `up` (radians), and has turned down by `fall` at its tip; `roll` lays it over to one side. `cell`: which of the four pictures; its foot at the picture's lower edge.
 */
function frond(m, mid, from, az, len, W, up, fall, roll, fold, cell, tint, tone, n) {
  const o = V(Math.cos(az), 0, Math.sin(az)), side = V(-o.z, 0, o.x), p = from.clone(), T = V(), N = V(), S = V(), q = V(), at = V(), rows = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, e = up - fall * Math.pow(t, 1.25), twist = roll * t;
    if (i) p.addScaledVector(o, len / n * Math.cos(e + fall * 0.06)).add(at.set(0, len / n * Math.sin(e + fall * 0.06), 0));
    T.copy(o).multiplyScalar(Math.cos(e)).add(at.set(0, Math.sin(e), 0)); N.crossVectors(side, T).negate(); if (N.y < 0 && Math.cos(e) > 0) N.negate();
    S.crossVectors(T, N); N.multiplyScalar(Math.cos(twist)).addScaledVector(S, Math.sin(twist)); S.crossVectors(T, N);
    const f = lerp(fold[0], fold[1], t), w = W / 2 / Math.hypot(1, f), c = tone * lerp(0.72, 1.1, clamp(t * 1.7, 0, 1)), h = 0.1 * t;
    rows.push([-1, 0, 1].map((k) => {
      at.copy(p).addScaledVector(S, k * w).addScaledVector(N, -Math.abs(k) * w * f);
      q.copy(at).sub(mid).normalize().multiplyScalar(0.7).addScaledVector(N, 0.45).addScaledVector(S, k * f * 0.4); q.y += 0.12; q.normalize(); // (lit as the crown is lit there, whichever face of it you see)
      const j = m.vert(at, q, (cell + 0.5 + k * 0.48) / 4, 1 - t, 1); m.c[j * 3] = c * tint[0] * (1 + h); m.c[j * 3 + 1] = c * tint[1]; m.c[j * 3 + 2] = c * tint[2] * (1 - h);
      return j;
    }));
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) m.i.push(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i][k], rows[i + 1][k + 1], rows[i + 1][k]);
}

/** A palm, 5 to 8 m high: `trunk` and `crown` (tinted by its instance), each with its own picture (palmPictures). */
export function palm(variant) {
  const r = mulberry32(9900 + variant * 47), wood = new Mesh(), leaf = new Mesh(), H = 5.2 + r() * 2.4, lean = 0.8 + r(), la = r() * TAU, L = V(Math.cos(la), 0, Math.sin(la)), X = V(-L.z, 0, L.x), N = 12, pts = [], radii = [], sway = (r() - 0.5) * 0.5;
  for (let i = 0; i <= N; i++) { const t = i / N, y = H * t; pts.push(V().addScaledVector(L, lean * (1 - (1 - t) * (1 - t))).addScaledVector(X, sway * Math.sin(t * 3.4)).setY(y - 0.12 * (1 - t))); radii.push(0.115 + 0.045 * (1 - t) + 0.17 * Math.exp(-y / 0.34) + 0.05 * Math.exp(-(H - y) / 0.25)); }
  tube(wood, pts, radii, 8, (q) => lerp(0.62, 1, clamp(q.y / 1.1, 0, 1)) * lerp(1, 0.7, clamp((q.y - H + 0.6) / 0.6, 0, 1)), 1, 0.5);
  const top = pts[N], mid = V().copy(top).add(V(0, -1.1, 0)), turn = r() * TAU, live = 15 + Math.floor(r() * 2), dead = 3;
  for (let k = 0; k < live; k++) { // (from the oldest, lowest, to the youngest, upright in the middle)
    const u = k / (live - 1), az = turn + k * 2.4 + (r() - 0.5) * 0.3, len = (2.75 + 0.75 * r()) * lerp(1, 0.78, u * u), o = V(Math.cos(az), 0, Math.sin(az)), hue = (r() - 0.5) * 0.16 + 0.1 * (1 - u) * (1 - u);
    frond(leaf, mid, V().copy(top).addScaledVector(o, 0.09).add(V(0, -0.1 + 0.16 * u, 0)), az, len, 1.1, lerp(-0.1, 1.28, Math.pow(u, 1.05)) + (r() - 0.5) * 0.16, lerp(1.25, 1.05, u) + r() * 0.3, (r() - 0.5) * 1.3, [0.25, 0.8], Math.floor(r() * 3), [GREEN[0] * (1 + hue), GREEN[1] * (1 + hue * 0.2), GREEN[2] * (1 - hue)], lerp(0.82, 1.04, u) * (0.94 + 0.12 * r()), 5);
  }
  for (let k = 0; k < dead; k++) { const az = turn + 1.1 + k * TAU / dead + r(), o = V(Math.cos(az), 0, Math.sin(az)); frond(leaf, mid, V().copy(top).addScaledVector(o, 0.12).add(V(0, -0.2, 0)), az, 1.7 + 0.7 * r(), 0.72, -0.55 - 0.35 * r(), 0.75, (r() - 0.5) * 1.6, [0.5, 1.3], 3, DEAD, 0.8 + 0.2 * r(), 4); }
  const bare = wood.p.length;
  for (let k = 0, n = 3 + Math.floor(r() * 2); k < n; k++) { const az = turn + 0.4 + k * 1.7 + r() * 0.5, c = V().copy(top).add(V(Math.cos(az) * 0.21, -0.26 - 0.1 * r(), Math.sin(az) * 0.21)), R = 0.1 + 0.02 * r(), t = lerp(0.85, 1.5, r()); tube(wood, [V().copy(c).add(V(0, R * 1.15, 0)), V().copy(c).add(V(0, R * 0.5, 0)), V().copy(c).add(V(0, -R * 0.5, 0)), V().copy(c).add(V(0, -R * 1.15, 0))], [R * 0.2, R * 0.95, R * 0.95, R * 0.15], 6, () => t, 0.2, 0.1); }
  for (let i = bare; i < wood.p.length; i += 3) { wood.c[i] *= 1.02; wood.c[i + 1] *= 1.06; wood.c[i + 2] *= 0.42; } // (the nuts golden green, not the trunk's grey)
  return { trunk: wood.geometry(), crown: leaf.geometry() };
}

/** A frond in one of the four strips of the picture: the rib from the foot at the lower edge to the tip, and leaflets close along both sides, longest in the middle. `dead`: dry, curled, many gone. */
function paintFrond(x, ox, W, H, r, dead) {
  const at = (t) => [ox + W * (0.5 + 0.035 * Math.sin(t * 5 + ox)), H * (0.995 - 0.975 * t)], lo = ox + 2, hi = ox + W - 2, n = dead ? 34 : 50;
  const reach = (t) => 0.47 * W * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.84 * t, 0, 1)), 0.55);
  // (a thin veil under the leaflets, so that the frond does not melt away far off, where they are finer than a dot)
  x.fillStyle = grey(196, dead ? 0.06 : 0.15); x.beginPath(); for (let i = 0; i <= 24; i++) { const t = 0.1 + 0.88 * i / 24, p = at(t); x.lineTo(p[0] - reach(t) * 0.86, p[1] - reach(t) * 0.5); } for (let i = 24; i >= 0; i--) { const t = 0.1 + 0.88 * i / 24, p = at(t); x.lineTo(p[0] + reach(t) * 0.86, p[1] - reach(t) * 0.5); } x.fill();
  const list = []; for (let i = 0; i < n; i++) for (const sd of [-1, 1]) if (r() > (dead ? 0.24 : 0.03)) list.push([0.09 + 0.9 * Math.pow((i + 0.5 * r()) / n, 0.94), sd]);
  for (const [t, sd] of list) {
    const p = at(t), a = lerp(1.2, 0.42, Math.pow(t, 1.4)) + (r() - 0.5) * (dead ? 0.8 : 0.16), l = reach(t) / Math.sin(Math.max(a, 0.5)) * (0.86 + 0.18 * r()) * (dead ? 0.8 : 1), w = W * (dead ? 0.027 : 0.034) * lerp(1, 0.62, t), bend = (dead ? 0.5 : 0.22) * (0.5 + r());
    const e = [clamp(p[0] + sd * Math.sin(a) * l, lo, hi), p[1] - Math.cos(a) * l + l * bend * 0.35], c = [p[0] + sd * Math.sin(a) * l * 0.5, p[1] - Math.cos(a) * l * 0.5 - l * bend * 0.12], nx = Math.cos(a) * w, ny = Math.sin(a) * w * sd, v = (dead ? 176 : 196) + 44 * r();
    for (const [k, s] of [[-1, 0.82], [1, 1.06]]) { x.fillStyle = grey(v * s); x.beginPath(); x.moveTo(p[0], p[1]); x.quadraticCurveTo(c[0] + nx * k, c[1] + ny * k, e[0], e[1]); x.quadraticCurveTo(c[0], c[1], p[0], p[1]); x.fill(); } // (its two halves, one in the other's shade)
  }
  for (let i = 0; i < 40; i++) { const a = at(i / 40), b = at((i + 1) / 40); x.strokeStyle = grey(dead ? 170 : lerp(238, 214, i / 40)); x.lineWidth = lerp(W * 0.055, W * 0.012, Math.pow(i / 40, 0.6)); x.lineCap = 'round'; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
}
/** The trunk's bark: grey-brown, a ring at every fallen leaf's scar, fine cracks down between them. (1 is 2 m of trunk.) */
function paintTrunk(x, w, h) {
  const r = mulberry32(9931); x.fillStyle = '#94806a'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 520; i++) { x.globalAlpha = 0.1 + 0.16 * r(); x.fillStyle = r() < 0.55 ? '#5e4d3d' : '#c0ab92'; x.fillRect(r() * w, r() * h, 1 + r() * 2, 5 + r() * 26); }
  for (let i = 0; i < 18; i++) { const y = (i + 0.5 + (r() - 0.5) * 0.4) / 18 * h, d = 3 + 3 * r(); for (const [dy, c, a, k] of [[0, '#4d3e30', 0.62, d], [-d, '#c9b69d', 0.5, d * 0.8], [d, '#6d5a48', 0.35, d * 1.4]]) { x.globalAlpha = a; x.strokeStyle = c; x.lineWidth = k; x.beginPath(); for (let j = 0; j <= 16; j++) x.lineTo(j / 16 * w, y + dy + Math.sin(j / 16 * TAU + i * 1.7) * 2.4 + Math.sin(j / 16 * TAU * 3 + i) * 1.2); x.stroke(); } }
  x.globalAlpha = 1;
}

let pics = null;
/** What the palms wear, made once: { fronds, bark }. */
export function palmPictures() {
  if (!pics) { const r = mulberry32(9917); pics = { fronds: leafAtlas(1024, (x, S) => { for (let c = 0; c < 4; c++) paintFrond(x, c * S / 4, S / 4, S, r, c === 3); }, [206, 206, 206]), bark: barkTexture(256, 512, paintTrunk) }; }
  return pics;
}
/** Its materials: bark and fronds like any other tree's (world/kitplants.js), and what the fronds' shadow is cut by. `color`: for one that is not tinted by its instance. */
export function palmMats(color = '#ffffff') {
  const { fronds, bark } = palmPictures(), crown = crownStd(fronds, true); crown.color.set(color);
  return { trunk: barkStd(bark), crown, depth: cutoutDepth(fronds) };
}
