// The blossom trees, grown from code: the wild cherries, the trees in a bonsai's shape, the great cherry of the home shrine and the old
// cherries at the seats of the hearts' views. All are made the same way: dark, winding wood that runs out to points and stands on roots, and sprays
// of blossom that sit on its twigs, in long clouds that follow the boughs, light on top and a deeper rose underneath, with sky
// between one cloud and the next (the owner, 2026-12-26, of another game's trees: "why there tree looks good", "rework on every tree").
//
// What the rest of the game counts on: indexed shapes; every spray and every piece of wood a piece of its own (core/bare.js puts twigs on
// the sprays in winter); a spray has its foot at the lower edge of its quarter of the picture; the picture is grey, each tree has its own
// pink (world/vegetation.js BLOSSOM_PALETTES), and a spray's vertex colours carry its light and shade. Each tree draws from its own seeded stream.
import * as THREE from 'three';
import { TAU, lerp, clamp, smooth, mulberry32 } from '../core/math.js';
import { Mesh, leafAtlas, barkTexture } from './proctrees.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const grey = (v) => { const k = clamp(Math.round(v), 0, 255); return `rgb(${k},${k},${k})`; };
/** A unit vector at angle `a` round the plane square to `d`. */
function perp(d, a) {
  const x = V().crossVectors(d, Math.abs(d.y) < 0.9 ? UP : V(1, 0, 0)).normalize(), y = V().crossVectors(d, x);
  return x.multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a));
}

// ───────────── the blossom's picture ─────────────
/** A flower of five notched petals round (0, 0), `R` from its heart to a petal's tip, `v` light (0..255): paler toward the tips, deeper at the heart, a few stamens. */
function flower(x, R, v, r) {
  const a0 = r() * TAU;
  for (let k = 0; k < 5; k++) {
    x.save(); x.rotate(a0 + (k * TAU) / 5 + (r() - 0.5) * 0.16); const l = R * (0.9 + 0.1 * r()), w = l * 0.64, g = x.createLinearGradient(0, 0, 0, -l);
    g.addColorStop(0, grey(v * 0.7)); g.addColorStop(0.4, grey(v * 0.95)); g.addColorStop(1, grey(v * 1.06));
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(w * 0.8, -l * 0.15, w * 1.12, -l * 0.82, w * 0.36, -l); x.lineTo(0, -l * 0.84); x.lineTo(-w * 0.36, -l); x.bezierCurveTo(-w * 1.12, -l * 0.82, -w * 0.8, -l * 0.15, 0, 0); x.fill();
    x.strokeStyle = grey(v * 0.86); x.lineWidth = R * 0.04; x.stroke(); x.restore();
  }
  x.fillStyle = grey(v * 0.62); x.beginPath(); x.arc(0, 0, R * 0.13, 0, TAU); x.fill();
  x.fillStyle = grey(v * 1.12); for (let k = 0; k < 7; k++) { const a = r() * TAU, l = R * (0.2 + 0.18 * r()); x.beginPath(); x.arc(Math.cos(a) * l, Math.sin(a) * l, R * 0.045, 0, TAU); x.fill(); }
}
const LIGHTS = 10, STAMP = 72;
/** The flowers a spray is made of, painted once: four of them in `LIGHTS` steps of light, and the shade one throws on those behind it. (A thousand painted one by one, petal by petal, took two seconds.) */
function stamps(r) {
  const make = (draw) => { const cv = document.createElement('canvas'); cv.width = cv.height = STAMP; const x = cv.getContext('2d', { willReadFrequently: true }); x.translate(STAMP / 2, STAMP / 2); draw(x); return cv; };
  const set = Array.from({ length: LIGHTS }, (_, l) => Array.from({ length: 4 }, () => make((x) => flower(x, STAMP / 2 - 1, lerp(192, 252, l / (LIGHTS - 1)), r))));
  return { set, shade: make((x) => { const g = x.createRadialGradient(0, 0, STAMP * 0.12, 0, 0, STAMP / 2); g.addColorStop(0, 'rgba(0,0,0,0.21)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-STAMP / 2, -STAMP / 2, STAMP, STAMP); }) };
}
/**
 * One spray of blossom, in the square at (ox, oy), `S` wide: a bowed twig up from the middle of its lower edge, side twigs in turn fanned out to a round outline, and flowers crowding along them all in
 * uneven clumps, lit from above and one side, with single ones and buds standing out at the rim, and air between one twig and the next. `sides`: how many side twigs; `full`: how thick the clumps are.
 */
function spray(x, ox, oy, S, r, { set, shade }, { sides, full, wide }) {
  const bow = (r() - 0.5) * 0.24, at = (t) => [ox + S * (0.5 + bow * t * t), oy + S * (0.998 - 0.86 * t)], fr = S * 0.03, ink = grey(66);
  const line = (pts, w0, w1) => { x.strokeStyle = ink; x.lineCap = 'round'; for (let i = 1; i < pts.length; i++) { x.lineWidth = lerp(w0, w1, i / (pts.length - 1)); x.beginPath(); x.moveTo(...pts[i - 1]); x.lineTo(...pts[i]); x.stroke(); } };
  const clumps = [], buds = [], all = [], mx = ox + S * (0.5 + bow * 0.35), my = oy + S * 0.47;
  // clumps along a twig (`on(0..1)`, `L` long, going the way `a`), from its end down to `stop`, each as far from the last as they are thick
  const along = (on, L, a, stop) => { for (let d = L, first = true; d > stop; first = false) { const R = S * (0.034 + 0.03 * r()) * full * (first ? 0.86 : 1), p = on(d / L), off = (r() - 0.5) * S * 0.04; clumps.push({ x: p[0] + Math.cos(a) * off, y: p[1] + Math.sin(a) * off, R, a, z: r(), v: (r() - 0.5) * 0.2 }); d -= R * (1.25 + 0.75 * r()); } };
  line(Array.from({ length: 11 }, (_, i) => at(i / 10)), S * 0.018, S * 0.007); along(at, S * 0.86, bow, S * 0.13);
  for (let i = 0; i < sides; i++) {
    const t = 0.1 + 0.72 * (i / (sides - 1)), s = i % 2 ? 1 : -1, a = s * (1.32 - 0.75 * t) + bow * t, p = at(t), k = s * (0.2 + 0.3 * r());
    // (as long as it takes to the outline: a round about the middle)
    let L = 0; while (L < S * 0.6 && Math.hypot((p[0] + Math.sin(a - k) * L - mx) / wide, p[1] - Math.cos(a - k) * L - my) < S * (0.4 + 0.05 * r())) L += S * 0.01; L = Math.max(S * 0.14, L * (0.82 + 0.24 * r()));
    const on = (u) => [p[0] + Math.sin(a - k * u) * L * u, p[1] - Math.cos(a - k * u) * L * u];
    line([0, 0.25, 0.5, 0.75, 1].map(on), S * 0.009, S * 0.0045); along(on, L, a - k * 0.6, S * 0.075);
    for (let j = 0, c = 1 + (r() * 2 | 0); j < c; j++) { const e = on(1), b = a + (r() - 0.5) * 1.7, l = S * (0.05 + 0.04 * r()); buds.push([e, [e[0] + Math.sin(b) * l, e[1] - Math.cos(b) * l], b]); }
  }
  const inside = (px, py, m) => [clamp(px, ox + m, ox + S - m), clamp(py, oy + m, oy + S - m)];
  for (const c of clumps) {
    const n = Math.round(3 + 2.2 * (c.R / fr) ** 2), tx = Math.sin(c.a), ty = -Math.cos(c.a);
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.35) / n) * (0.8 + 0.42 * r()), b = i * 2.39996 + r() * 1.1, u = Math.cos(b) * q * 1.22, w = Math.sin(b) * q * 0.92, nx = tx * u - ty * w, ny = ty * u + tx * w, h = Math.sqrt(Math.max(0, 1 - q * q));
      all.push({ x: c.x + nx * c.R, y: c.y + ny * c.R, R: fr * (0.78 + 0.42 * r()), z: h * c.R + c.z * S * 0.05, v: smooth(-0.75, 0.9, -0.4 * nx - 0.72 * ny + 0.56 * h) + c.v + (r() - 0.5) * 0.26, turn: Math.atan2(ny, nx), flat: 1 - 0.46 * Math.min(1, q * q) * r() ** 0.5 });
    }
    if (r() < 0.55) { const b = r() * TAU, l = c.R * (1.35 + 0.5 * r()), p = inside(c.x + Math.cos(b) * l, c.y + Math.sin(b) * l, fr); line([[c.x, c.y], p], S * 0.0045, S * 0.0035); all.push({ x: p[0], y: p[1], R: fr * (0.72 + 0.25 * r()), z: -1, v: 0.45 + 0.5 * r(), turn: b, flat: 0.55 + 0.45 * r() }); }
  }
  for (const [e, q, turn] of buds) { const p = inside(q[0], q[1], fr * 0.8); line([e, p], S * 0.0045, S * 0.0035); x.save(); x.translate(p[0], p[1]); x.rotate(turn); x.fillStyle = grey(170 + 45 * r()); x.beginPath(); x.ellipse(0, 0, fr * 0.3, fr * 0.44, 0, 0, TAU); x.fill(); x.fillStyle = grey(110); x.beginPath(); x.ellipse(0, fr * 0.34, fr * 0.18, fr * 0.16, 0, 0, TAU); x.fill(); x.restore(); }
  for (const f of all.sort((p, q) => p.z - q.z)) { // (the ones behind first, each new one throwing a little shade on them)
    const p = inside(f.x, f.y, f.R * 1.02), R = f.R; x.save(); x.translate(p[0], p[1]); x.globalCompositeOperation = 'source-atop'; x.drawImage(shade, -R * 1.4 + R * 0.12, -R * 1.4 + R * 0.3, R * 2.8, R * 2.8);
    x.globalCompositeOperation = 'source-over'; x.rotate(f.turn); x.scale(f.flat, 1); x.drawImage(set[clamp(Math.round(f.v * (LIGHTS - 1)), 0, LIGHTS - 1)][r() * 4 | 0], -R, -R, R * 2, R * 2); x.restore();
  }
}
const SPRAYS = [{ sides: 8, full: 1, wide: 1 }, { sides: 9, full: 0.92, wide: 0.94 }, { sides: 7, full: 1.1, wide: 1.02 }, { sides: 8, full: 0.94, wide: 1 }];
let picture = null;
/** Four sprays of blossom, one to a quarter: every blossom tree wears them, near and far. Made once. */
export function blossomSpray() {
  if (!picture) { const r = mulberry32(5501), st = stamps(r); picture = leafAtlas(1024, (x, S) => { SPRAYS.forEach((how, c) => spray(x, (c % 2) * S / 2, (c >> 1) * S / 2, S / 2, r, st, how)); }, [205, 205, 205]); }
  return picture;
}

// ───────────── bark ─────────────
/** A cherry's bark: dark and satiny, with rows of pale marks across it, ridges that run up it, and moss on an old one (`moss`: how many patches). */
function cherryBark(seed, base = '#4b3936', moss = 0) {
  return (x, w, h) => {
    const r = mulberry32(seed), twice = (f) => { f(0); f(-w); };
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { const cx = r() * w, wd = w * (0.03 + 0.07 * r()), dark = r() < 0.6; x.strokeStyle = dark ? `rgba(20,12,14,${0.16 + 0.2 * r()})` : `rgba(196,160,150,${0.05 + 0.07 * r()})`; x.lineWidth = wd; const s = (r() - 0.5) * w * 0.06; twice((o) => { x.beginPath(); x.moveTo(cx + o, 0); x.bezierCurveTo(cx + o + s, h * 0.33, cx + o - s, h * 0.66, cx + o, h); x.stroke(); }); }
    for (let i = 0; i < 230; i++) { const y = r() * h, cx = r() * w, l = w * (0.012 + 0.05 * r() * r() + 0.02 * r()), t = 1.4 + 1.8 * r(), a = 0.16 + 0.34 * r(); twice((o) => { x.fillStyle = `rgba(16,9,11,${a})`; x.fillRect(cx + o, y + t, l, 1.6); x.fillStyle = `rgba(178,140,128,${a})`; x.fillRect(cx + o, y, l, t); }); }
    // (moss: soft patches of many small tufts, longer up the trunk than across it, thinning out toward their rims)
    for (let i = 0; i < moss; i++) { const cx = r() * w, cy = r() * h, R = 14 + r() * 34, c = r() < 0.5 ? [104, 108, 48] : [80, 100, 48]; for (let k = 0, n = R * 2.6; k < n; k++) { const a = r() * TAU, d = r() * R, l = 0.72 + 0.5 * r(); x.fillStyle = `rgba(${c.map((v) => Math.round(v * l)).join()},${(0.5 * (1 - 0.7 * d / R)).toFixed(2)})`; twice((o) => { x.beginPath(); x.ellipse(cx + o + Math.cos(a) * d * 0.72, cy + Math.sin(a) * d * 1.5, 1.4 + 2.6 * r(), 1.8 + 3 * r(), 0, 0, TAU); x.fill(); }); } }
  };
}
let barks = null;
const barkOf = (old) => { barks ||= {}; return old === undefined ? (barks.young ||= barkTexture(512, 512, cherryBark(88))) : (barks[old] ||= barkTexture(512, 512, cherryBark(91 + old, '#483432', 46))); };

// ───────────── wood ─────────────
/**
 * The way a piece of wood takes: from `p0` along `d0`, `len` long, in `n` steps, winding (`sway`: how far off its line it turns, `quick`: how soon it turns back) and lifted or let down by `lift(t)`.
 * `close`: how much shorter its first steps are than the middle ones: there it is thick, and its bends are seen. (`shares`: how much of its length lies behind each point.)
 */
function run(r, p0, d0, len, n, sway, quick, lift = () => 0, close = 0) {
  const pts = [p0.clone()], d = V(), a = perp(d0, r() * TAU), b = V().crossVectors(d0, a), f = r() * TAU, g = r() * TAU, w = quick * (0.8 + 0.4 * r());
  pts.shares = [0];
  for (let i = 1; i <= n; i++) { const u = i / n, t = u * (1 - close + close * u), s = t * len; d.copy(d0).addScaledVector(a, sway * Math.sin(f + s * w)).addScaledVector(b, sway * 0.75 * Math.sin(g + s * w * 0.73)); d.y += lift(t); d.normalize(); pts.push(pts[i - 1].clone().addScaledVector(d, (t - pts.shares[i - 1]) * len)); pts.shares.push(t); }
  return pts;
}
/** How thick it is on its way: `r0` where it leaves (a little more at its very foot, inside the wood it comes out of, so that the two part like the arms of a Y), out to a point. */
const thin = (r0, pts, keep = 0.5) => pts.map((_, i) => { const t = pts.shares ? pts.shares[i] : i / (pts.length - 1); return Math.max(0.011, r0 * lerp(1, keep, t) * (1 - 0.94 * smooth(0.5, 1, t)) * (i ? 1 : 1.16)); });
/** A piece of wood along `pts`. */
const piece = (pts, r0, sides, shade, more = {}) => ({ pts, radii: thin(r0, pts, more.keep), sides, shade, ...more });
/** A place on a piece of wood at the share `t` of its length: { p, d (its way), rad }. */
function spot(b, t) {
  const n = b.pts.length - 1, at = b.pts.shares; let x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)); if (at) { i = 0; while (i < n - 1 && at[i + 1] <= t) i++; x = i + clamp((t - at[i]) / (at[i + 1] - at[i]), 0, 1); } const k = x - i;
  return { p: b.pts[i].clone().lerp(b.pts[i + 1], k), d: V().subVectors(b.pts[i + 1], b.pts[i]).normalize(), rad: lerp(b.radii[i], b.radii[i + 1], k) };
}
const lengthOf = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += pts[i].distanceTo(pts[i - 1]); return l; };
/** A piece of wood with `sides` sides. `flute`: how deep the ridges are that wind up a trunk (a share of its thickness); `wrap`: how often its bark goes round it. */
function limb(m, { pts, radii, sides = 4, shade = 0.86, flute = 0, wrap = 1 }) {
  const n = pts.length, T = V(), N = V(0.31, 0.2, 0.93), B = V(), dir = V(), pos = V(), nrm = V(), base = m.p.length / 3; let along = 0;
  for (let i = 0; i < n; i++) {
    T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-6) N.copy(perp(T, 0)); N.normalize(); B.crossVectors(T, N);
    if (i) along += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU, w = 3 * a + along * 1.5, k = flute * Math.cos(w), kd = -3 * flute * Math.sin(w); // (three ridges, a slow twist)
      dir.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)); pos.copy(pts[i]).addScaledVector(dir, radii[i] * (1 + k));
      nrm.copy(dir).addScaledVector(N, kd * Math.sin(a)).addScaledVector(B, -kd * Math.cos(a)).normalize();
      m.vert(pos, nrm, (j / sides) * wrap, along * 0.6, (typeof shade === 'function' ? shade(pts[i]) : shade) * (1 + 1.1 * k));
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = base + i * (sides + 1) + j, b = a + sides + 1; m.i.push(a, a + 1, b, b, a + 1, b + 1); }
}
/** The roots of a trunk (`b`, `R` thick at its foot): ridges down its foot that run out over the ground and dive into it. */
function roots(r, b, R, count, sides, reach = 1) {
  const list = [], axis = (y) => { let i = 1; while (i < b.pts.length - 1 && b.pts[i].y < y) i++; const p = b.pts[i - 1], q = b.pts[i]; return p.clone().lerp(q, clamp((y - p.y) / (q.y - p.y), 0, 1)); };
  for (let k = 0; k < count; k++) {
    const a = ((k + 0.7 * (r() - 0.5)) / count) * TAU, o = V(Math.cos(a), 0, Math.sin(a)), side = V(-o.z, 0, o.x).multiplyScalar((r() - 0.5) * 1.1), L = R * (1.9 + 1.7 * r()) * reach;
    const at = (y, out, u) => axis(y * R).addScaledVector(o, R * out + L * u).addScaledVector(side, L * u * u).setY(y * R);
    list.push({ pts: [at(2.9, 0.5, 0), at(1.35, 0.86, 0), at(0.42, 1.3, 0.04), at(-0.12, 1.4, 0.5), at(-1, 1.45, 1)], radii: [R * 0.18, R * 0.4, R * 0.36, R * 0.24, 0.02], sides, shade: (p) => lerp(0.6, 0.9, clamp(p.y / (R * 3), 0, 1)) });
  }
  return list;
}
const woodOf = (list) => { const m = new Mesh(); list.forEach((b) => limb(m, b)); return m.geometry(); };
/**
 * Side branches along a piece of wood, from the share `from` of it on, one every `step` m, to one side and the other in turn, `len` m long (shorter toward its end), `up`: how much they climb.
 * They are added to `wood`, and to `on`, the wood that bears blossom: from the share `bare` of each on, so that the blossom lies in clumps at the ends of the wood, with bare wood and sky between them.
 */
function fork(r, wood, on, b, { from = 0.35, to = 0.97, step = 0.5, len = 1.4, up = 0.3, sides = 3, n = 3, twig = 0.7, sway = 0.4, shrink = 0.5, bare = 0.42 }) {
  const L = lengthOf(b.pts), made = []; let turn = r() < 0.5 ? 1 : -1, az = r() * TAU;
  for (let s = from * L; s < to * L; s += step * (0.75 + 0.5 * r())) {
    const t = s / L, { p, d, rad } = spot(b, t), a = turn * (0.65 + 0.5 * r()), f = V(d.x, 0, d.z), steep = d.y > 0.8; turn = -turn; az += 2.4;
    if (steep) f.set(Math.cos(az), 0, Math.sin(az)); else { f.normalize(); f.set(f.x * Math.cos(a) - f.z * Math.sin(a), 0, f.x * Math.sin(a) + f.z * Math.cos(a)); }
    f.y = up + (r() - 0.4) * 0.5 + (steep ? 0.25 : 0); f.normalize();
    const l = len * (1 - shrink * t) * (0.75 + 0.5 * r()), q = piece(run(r, p, f, l, n, sway, 3.2, (u) => 0.12 - 0.3 * u), Math.max(0.03, rad * 0.6), sides, 0.8);
    wood.push(q); on.push({ pts: q.pts, from: bare, w: 1.25 }); made.push(q);
    if (r() < twig) { const e = spot(q, 0.45 + 0.2 * r()), k = V(e.d.x, 0, e.d.z).normalize(), c = (r() < 0.5 ? 1 : -1) * (0.7 + 0.4 * r()), g = V(k.x * Math.cos(c) - k.z * Math.sin(c), up + 0.5 * r() - 0.1, k.x * Math.sin(c) + k.z * Math.cos(c)).normalize(), z = piece(run(r, e.p, g, l * 0.52, 2, 0.3, 4), Math.max(0.022, e.rad * 0.7), 3, 0.76); wood.push(z); on.push({ pts: z.pts, from: 0.35, w: 1.3 }); }
  }
  return made;
}

// ───────────── the sprays on it ─────────────
/**
 * `count` sprays on the wood that bears them (`on`: [{ pts, from (the share of its length they begin at), w (how close they sit) }]), going round it in a spiral, each with its foot on it. `leaf`: how long one is (m);
 * `follow`: how much it leans along its twig; `out`: away from the middle of the crown; `hang`: the share of them that hang; `under`: how much of its way down a spray under a twig keeps (the clouds are flatter below).
 */
function dress(r, on, { count, leaf, follow = 0.72, out: OUT = 0.22, up = 0.14, hang = 0.12, under = 0.6, folded = 0.45, squeeze = 0.72 }) {
  const list = [], lens = on.map((b) => lengthOf(b.pts) * (1 - b.from) * b.w), gap = lens.reduce((a, b) => a + b, 0) / count, centre = V(); let left = gap * r(), n = 0;
  on.forEach((b) => { centre.add(b.pts[b.pts.length - 1]); n++; }); centre.divideScalar(n);
  on.forEach((b, k) => {
    let turn = r() * TAU;
    for (; left < lens[k]; left += gap * (0.7 + 0.6 * r())) {
      const t = b.from + (1 - b.from) * (left / lens[k]), { p, d } = spot({ pts: b.pts, radii: b.pts.map(() => 0) }, t), o = V().subVectors(p, centre); o.y *= 0.35; o.normalize(); turn += 2.4 + (r() - 0.5) * 0.8;
      const end = smooth(0.8, 1, t), q = perp(d, turn), a = V(), hangs = r() < hang;
      if (hangs) a.set(0, -1, 0).addScaledVector(q, 0.5).addScaledVector(d, 0.2); else { a.copy(q).multiplyScalar(squeeze * (1 - 0.55 * end)).addScaledVector(d, follow + 0.5 * end).addScaledVector(o, OUT); a.y += up; if (a.y < 0) a.y *= under; }
      a.x += (r() - 0.5) * 0.35; a.y += (r() - 0.5) * 0.25; a.z += (r() - 0.5) * 0.35; a.normalize();
      // (its face away from the wood it sits on, so that from wherever one looks at a cloud most of its sprays are seen broad: lying at all angles, half of them were streaks)
      const nrm = V((r() - 0.5) * 1.1, 0.25 + (r() - 0.5) * 0.9, (r() - 0.5) * 1.1).addScaledVector(q, 0.95).addScaledVector(o, 0.25); nrm.addScaledVector(a, -nrm.dot(a)).normalize();
      const L = leaf * (0.76 + 0.46 * r()), foot = p.clone().addScaledVector(a, -0.04 * L);
      list.push({ foot, along: a, nrm, L, W: L * 0.96, cell: Math.floor(r() * 4), mid: foot.clone().addScaledVector(a, L * 0.5), hangs, own: r(), fold: r() < folded ? 0.22 : 0, o });
    }
    left -= lens[k];
  });
  return shadeAll(list, centre, leaf);
}
/** Light and shade of each spray (0..1, at its foot and at its tip): how much blossom hangs over it, how it stands on its twig, how far out of the crown it is, and something of its own. */
function shadeAll(list, centre, leaf) {
  const N = list.length, X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N); let R = 0.1; list.forEach((q, i) => { R = Math.max(R, q.mid.distanceTo(centre)); X[i] = q.mid.x; Y[i] = q.mid.y; Z[i] = q.mid.z; });
  list.forEach((q, i) => {
    let over = 0; for (let j = 0; j < N; j++) { const dy = Y[j] - Y[i]; if (dy <= leaf * 0.3 || dy >= leaf * 4) continue; const dx = X[j] - X[i], dz = Z[j] - Z[i], w = leaf * (0.42 + 0.12 * dy); if (dx * dx + dz * dz < w * w) over++; }
    const s = 0.2 + 0.46 / (1 + 0.16 * over) + 0.2 * smooth(0.35, 1, q.mid.distanceTo(centre) / R) + 0.2 * (q.lift === undefined ? (q.hangs ? 0 : q.along.y) : q.lift) + 0.22 * (q.own - 0.5);
    q.s0 = clamp(s - 0.22, 0, 1); q.s1 = clamp(s + 0.12, 0, 1);
  });
  list.centre = centre; return list;
}
/** The sprays as one shape. `few`: only this share of them, each flat and as much larger: a tree far off. */
function sprays(list, few = 1) {
  const m = new Mesh(), c = V(), n = V(), side = V(), grow = few < 1 ? 1 / Math.sqrt(few) * 0.95 : 1;
  list.forEach((q, k) => {
    if (few < 1 && ((k * 0.61803399) % 1) >= few) return;
    side.crossVectors(q.along, q.nrm).normalize(); const L = q.L * grow, hw = q.W * grow / 2, cx = (q.cell % 2) * 0.5, cy = (q.cell >> 1) * 0.5, foot = q.mid.clone().addScaledVector(q.along, -L / 2), xs = q.fold && few === 1 ? [-1, 0, 1] : [-1, 1];
    const rows = [0, 1].map((t) => xs.map((x) => {
      c.copy(foot).addScaledVector(side, x * hw).addScaledVector(q.along, t * L); if (xs.length > 2) c.addScaledVector(q.nrm, (Math.abs(x) - 0.5) * hw * q.fold * 2);
      n.subVectors(c, list.centre).normalize().multiplyScalar(0.85).addScaledVector(q.along, 0.2).addScaledVector(q.nrm, 0.25); n.y += 0.15; n.normalize();
      const at = m.vert(c, n, cx + (x + 1) * 0.25, cy + 0.5 * (1 - t), 1), s = t ? q.s1 : q.s0;
      m.c[at * 3] = lerp(0.9, 1.1, s); m.c[at * 3 + 1] = lerp(0.78, 1.16, s); m.c[at * 3 + 2] = lerp(0.83, 1.14, s); // (its shade a deeper rose, its light nearer white)
      return at;
    }));
    for (let j = 0; j < xs.length - 1; j++) m.i.push(rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[0][j], rows[1][j + 1], rows[1][j]);
  });
  return m.geometry();
}

// ───────────── the wild cherry ─────────────
const WILD = { seed: 6100, count: 560, leaf: 0.92, tall: 5.676 }; // (tall: world/kitplants.js TREE_HEIGHT.blossom)
function wildSkeleton(r, n) {
  const wood = [], on = [], az = r() * TAU, forks = 1.35 + 0.5 * r(), R = 0.29 + 0.06 * r(), lean = 0.22 + 0.3 * r(), nb = 4 + (n % 2);
  // the trunk winds up out of the ground, leaning, and goes on as the middle bough of the crown
  const len = forks + 3.2 + 0.4 * r() + 0.35, N = 15, trunk = { pts: run(r, V(0, -0.35, 0), V(Math.cos(az) * lean, 1, Math.sin(az) * lean).normalize(), len, N, 0.42, 1.8, undefined, 0.35), sides: 9, flute: 0.1, wrap: 2, big: 6, shade: (p) => lerp(0.6, 0.9, clamp(p.y / 1.2, 0, 1)) };
  trunk.radii = trunk.pts.shares.map((t) => { const s = t * len - 0.35, u = clamp((s - forks) / (len - 0.35 - forks), 0, 1); return Math.max(0.012, R * (1 + 0.5 * Math.exp(-Math.max(0, s) / 0.26)) * lerp(1, 0.8, clamp(s / forks, 0, 1)) * (1 - 0.5 * smooth(0, 0.6, u)) * (1 - 0.94 * smooth(0.5, 1, u))); });
  wood.push(trunk, ...roots(r, trunk, R, 5, 4));
  const share = (s) => (s + 0.35) / len; on.push({ pts: trunk.pts, from: share(forks + 1.9), w: 1 }); fork(r, wood, on, trunk, { from: share(forks + 1.75), step: 0.42, len: 1.45, up: 0.12, twig: 0.55 });
  // its great boughs: out of it one above the other, each to another side, rising, then level, winding all the way
  for (let k = 0; k < nb; k++) {
    const u = k / (nb - 1), { p, rad } = spot(trunk, share(forks * 0.86 + k * 0.42 * (0.8 + 0.4 * r()))), a = az + Math.PI + k * 2.4 + (r() - 0.5) * 0.5, d = V(Math.cos(a), lerp(0.62, 0.95, u), Math.sin(a)).normalize(), L = lerp(4.1, 2.8, u) * (0.9 + 0.2 * r());
    const b = piece(run(r, p, d, L, 9, 0.46, 1.8, (t) => 0.42 - 1.0 * t + 0.95 * Math.exp(-11 * t), 0.45), rad * lerp(0.74, 0.62, u), k < 3 ? 6 : 5, 0.88, { big: 4 });
    wood.push(b); on.push({ pts: b.pts, from: 0.5, w: 0.75 }); fork(r, wood, on, b, { from: 0.4, step: 0.62, len: 1.7, up: 0.14, twig: 0.55 });
  }
  return { wood, on };
}
/** A wild cherry, number `n` (0..4), in metres: { bark, blossom, farBark, farBlossom }. The far one is the same tree, its trunk and boughs alone, and fewer, larger sprays. */
export function wildCherry(n = 0) {
  const r = mulberry32(WILD.seed + n * 977), { wood, on } = wildSkeleton(r, n), list = dress(r, on, WILD);
  const t = { bark: woodOf(wood), blossom: sprays(list), farBark: woodOf(wood.filter((b) => b.big).map((b) => ({ ...b, sides: b.big, flute: 0 }))), farBlossom: sprays(list, 0.5) };
  const k = WILD.tall / t.blossom.boundingBox.max.y; // (each stands as tall as the next)
  Object.values(t).forEach((g) => { g.scale(k, k, k); g.translate(0, -0.15, 0); g.computeBoundingBox(); g.computeBoundingSphere(); });
  return t;
}
/** The picture and the young bark, if they were painted elsewhere (world/alltrees.js). */
export const takeBlossom = (tex) => { picture = tex.cherry_leaves; (barks ||= {}).young = tex.cherry_bark; };
/** The wild cherries in the kit's shape (core/assets.js): { models, tex }. */
export function blossomTrees() {
  const models = {};
  for (let n = 0; n < 5; n++) { const t = wildCherry(n); models['CherryTree_' + (n + 1)] = { CherryTree_Bark: t.bark, CherryTree_Leaves: t.blossom }; models['CherryFar_' + (n + 1)] = { CherryFar_Bark: t.farBark, CherryFar_Leaves: t.farBlossom }; }
  return { models, tex: { cherry_leaves: blossomSpray(), cherry_bark: barkOf() } };
}

// ───────────── a blossom tree in a bonsai's shape ─────────────
// (the owner, 2026-12-12: more "flower like trees", and "bosai algo to generate tree": a trunk that bends in an S and tapers fast, roots showing at its foot, four or five heavy limbs
// reaching out to alternate sides, and the blossom in flat pads at their ends, in layers with the sky between them, a last pad over the top.)
const BONSAI = { seed: 9700, leaf: 0.92, thick: 12.5 };
function bonsaiSkeleton(r) {
  const wood = [], pads = [];
  // the trunk: an S to one side and back, leaning a little the way it started, thick and flared at the foot
  const TH = 4.2 + 1.6 * r(), sway = 0.55 + 0.5 * r(), az0 = r() * TAU, ph = r() * 0.8, R0 = 0.34 + 0.1 * r(), N = 11, ax = Math.cos(az0), az = Math.sin(az0), pts = [], radii = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, s = (Math.sin(t * Math.PI * 1.5 + ph) - Math.sin(ph)) * sway + 0.5 * t * t, w = Math.sin(t * 5.1 + ph) * 0.1;
    pts.push(V(ax * s - az * w, -0.4 + (TH + 0.4) * t, az * s + ax * w)); radii.push(Math.max(0.02, R0 * (1 - 0.68 * t) * (1 + 0.6 * Math.exp(-i * 0.9)) * (1 - 0.8 * smooth(0.86, 1, t))));
  }
  const trunk = { pts, radii, sides: 9, flute: 0.12, wrap: 2, shade: (p) => lerp(0.62, 1, clamp(p.y / 1.2, 0, 1)), depth: 0 };
  wood.push(trunk, ...roots(r, trunk, R0 * 1.05, 4 + Math.floor(r() * 2), 4, 0.9).map((b) => ({ ...b, depth: 1 })));
  // a pad `R` wide on the end of a limb, on ribs that fan out under it
  const pad = (b, from, c, R, ribs) => {
    pads.push({ c, R });
    for (let j = 0; j < ribs; j++) { const e = spot(b, from + (0.96 - from) * (j / Math.max(1, ribs - 1))), a = Math.atan2(c.z - e.p.z, c.x - e.p.x) + (j % 2 ? 1 : -1) * (0.45 + 0.6 * r()) * (j ? 1 : 0.4), to = V(c.x + Math.cos(a) * R * 0.72, c.y - 0.02, c.z + Math.sin(a) * R * 0.72), d = to.clone().sub(e.p), l = d.length(); wood.push(piece(run(r, e.p, d.normalize(), l, 2, 0.26, 3), Math.max(0.026, e.rad * 0.6), 3, 0.8, { depth: 2 })); }
  };
  // the limbs: from a third of the way up, to alternate sides, each shorter than the one below
  const nl = 4 + Math.floor(r() * 2); let side = r() < 0.5 ? 1 : -1;
  for (let k = 0; k < nl; k++) {
    const u = k / (nl - 1), { p, rad } = spot(trunk, 0.36 + 0.56 * u), a = az0 + (side > 0 ? 0 : Math.PI) + (r() - 0.5) * 1.4 + k * 0.55, L = (2.5 - 1.3 * u) * (0.85 + 0.3 * r()), R = (1.5 - 0.55 * u) * (0.85 + 0.3 * r()); side = -side;
    const b = piece(run(r, p, V(Math.cos(a), 0.3, Math.sin(a)).normalize(), L, 5, 0.32, 2.4, (t) => 0.22 - 0.42 * t, 0.3), rad * 0.62, 5, 0.88, { keep: 0.6, depth: 1 }), end = b.pts[5];
    wood.push(b); pad(b, 0.5, V(end.x, end.y + 0.2, end.z), R, 4);
  }
  pad(trunk, 0.86, V(pts[N].x, pts[N].y + 0.22, pts[N].z), 1.25 * (0.85 + 0.3 * r()), 4);
  return { wood, pads, height: TH + 1 };
}
/** The sprays of a bonsai's pads: laid outward from the middle of each, standing up there and flat at its rim, a few hanging over it. */
function dressPads(r, pads, { leaf, thick }) {
  const list = [], centre = V(); pads.forEach((p) => centre.add(p.c)); centre.divideScalar(pads.length);
  for (const { c, R } of pads) for (let i = 0, n = Math.max(12, Math.round(R * R * thick * 2.6)); i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = i * 2.39996 + r() * 0.9, o = V(Math.cos(a), 0, Math.sin(a)), hangs = q > 0.6 && r() < 0.16;
    const al = o.clone().multiplyScalar(0.3 + 0.75 * q).add(V((r() - 0.5) * 0.7, hangs ? -0.9 : 0.85 * (1 - q) + 0.12 + 0.3 * (r() - 0.5), (r() - 0.5) * 0.7)).normalize(), nrm = V((r() - 0.5) * 1.3, 0.8, (r() - 0.5) * 1.3).addScaledVector(o, 0.35); nrm.addScaledVector(al, -nrm.dot(al)).normalize();
    const L = leaf * (0.78 + 0.44 * r()), foot = V(c.x + o.x * R * q * 0.62, c.y + (r() - 0.55) * 0.2 + 0.1 * (1 - q), c.z + o.z * R * q * 0.62);
    list.push({ foot, along: al, nrm, L, W: L * 0.96, cell: Math.floor(r() * 4), mid: foot.clone().addScaledVector(al, L * 0.5), hangs, own: r(), fold: 0, o });
  }
  return shadeAll(list, centre, leaf);
}
const BON = [];
/**
 * A blossom tree in a bonsai's shape, number `n`: { bark, blossom } geometries in metres (its foot at the origin), their textures (shared by them all) and its height.
 * `low`: the form far off and on Low, the ribs under its pads left out, fewer and larger sprays, fewer sides to the wood.
 */
export function blossomBonsai(n = 0, low = false) {
  const T = (BON[n] ||= (() => { const r = mulberry32(BONSAI.seed + n * 613), s = bonsaiSkeleton(r); return { ...s, list: dressPads(r, s.pads, BONSAI) }; })());
  const wood = low ? T.wood.filter((b) => b.depth < 2).map((b) => ({ ...b, sides: b.depth ? 3 : 6, flute: 0 })) : T.wood;
  return { bark: woodOf(wood), blossom: sprays(T.list, low ? 0.45 : 1), blossomTex: blossomSpray(), barkTex: barkOf(), height: T.height };
}

// ───────────── the great cherry ─────────────
// A cone, as in the reference photo: a clear trunk, then a crown widest a third of the way up that tapers to a rounded point. A leader, three great limbs that climb beside it, and from these branches
// that go out in a spiral to the cone's outline, one over the other, each to a cloud of blossom that lies on the ribs of its end, with the dark wood and the sky between one cloud and the next.
const HERO = { seed: 8800, H: 12.7, base: 3.6, reach: 5.6, radius: 0.62, clouds: 17, count: 818, leaf: 1.36 };
const coneRadius = (u) => HERO.reach * Math.pow(1 - clamp(u, 0, 1), 0.8) * (0.72 + 0.28 * clamp(u / 0.25, 0, 1));
/** A way from `p` to `q` in `n` steps, that sets out along `d` and winds a little to its sides. */
function wayTo(r, p, q, d, n, sway) {
  const D = p.distanceTo(q), mid = p.clone().addScaledVector(d, D * 0.55), a = V(-d.z, 0, d.x).multiplyScalar(r() < 0.5 ? 1 : -1), f = r() * TAU, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(p.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(mid, 2 * t * (1 - t)).addScaledVector(q, t * t).addScaledVector(a, sway * D * 0.2 * Math.sin(Math.PI * t) * Math.sin(f + 4 * t))); }
  return pts;
}
function coneSkeleton(r) {
  const { H, base, radius } = HERO, wood = [], puffs = [], lean = V((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5), f = r() * TAU, N = 15, top = H - 1.3;
  const lead = { pts: [], radii: [], sides: 10, flute: 0.09, wrap: 2, shade: (p) => lerp(0.6, 0.92, clamp(p.y / 2, 0, 1)) };
  for (let i = 0; i <= N; i++) { const t = i / N, y = -0.6 + (top + 0.6) * t, k = smooth(0.05, 0.4, t) * (1 - 0.4 * t) * 0.34; lead.pts.push(V(lean.x * t * t + Math.sin(f + y * 0.95) * k, y, lean.z * t * t + Math.cos(f * 1.7 + y * 0.8) * k)); lead.radii.push(Math.max(0.015, radius * (1 + 0.55 * Math.exp(-Math.max(0, y) / 0.5)) * (1 - 0.72 * smooth(0.1, 0.95, t)) * (1 - 0.9 * smooth(0.8, 1, t)))); }
  wood.push(lead, ...roots(r, lead, radius, 7, 5));
  const stems = [lead], a0 = r() * TAU;
  for (let k = 0; k < 3; k++) {
    const a = a0 + (k * TAU) / 3 + (r() - 0.5) * 0.5, { p, rad } = spot(lead, (base - 0.7 + 0.4 * k + 0.6) / (top + 0.6)), d = V(Math.cos(a) * 0.66, 1, Math.sin(a) * 0.66).normalize();
    const b = piece(run(r, p, d, (H - base) * (0.5 + 0.12 * r()), 7, 0.24, 1.2, (t) => 0.3 * t, 0.3), rad * 0.7, 6, 0.88, { keep: 0.6 }); wood.push(b); stems.push(b);
  }
  for (let i = 0; i < HERO.clouds; i++) {
    const u = i === HERO.clouds - 1 ? 0.9 : 0.05 + 0.84 * (1 - Math.pow(1 - i / (HERO.clouds - 1), 0.7)), R = lerp(2, 1.4, u) * (0.88 + 0.24 * r()), a = a0 + 0.6 + i * 2.39996 + (r() - 0.5) * 0.35, far = u > 0.88 ? 0.1 : Math.max(0.35, coneRadius(u) - R * 0.72);
    const c = V(Math.cos(a) * far + lean.x * u, base + u * (H - base) + (r() - 0.5) * 0.4, Math.sin(a) * far + lean.z * u); puffs.push({ c, R });
    // (its branch: out of the nearest stem from which it can climb to it)
    let from = null, best = Infinity;
    for (const s of stems) for (let t = 0.2; t < 0.97; t += 0.04) { const e = spot(s, t), h = Math.hypot(e.p.x - c.x, e.p.z - c.z), rise = c.y - 0.25 - e.p.y, cost = Math.hypot(h, rise) + 4 * Math.max(0, 0.3 * h - rise) + (e.p.y < base - 0.9 ? 9 : 0); if (cost < best) { best = cost; from = e; } }
    const h = V(c.x - from.p.x, 0, c.z - from.p.z), to = V(c.x, c.y - 0.2, c.z), d = (h.lengthSq() > 0.01 ? h.normalize() : V(1, 0, 0)).multiplyScalar(0.85).setY(0.52).normalize();
    const b = piece(wayTo(r, from.p, to, d, 5, 0.8), Math.max(0.07, from.rad * 0.6), 5, 0.84, { keep: 0.62 }); wood.push(b);
    for (let j = 0; j < 4; j++) { const e = spot(b, 0.55 + 0.13 * j), w = a + (j - 1.5) * 1.25 + (r() - 0.5) * 0.6, q = V(c.x + Math.cos(w) * R * 0.66, c.y + 0.1 + 0.3 * R * r(), c.z + Math.sin(w) * R * 0.66), g = q.clone().sub(e.p).normalize(); g.y *= 0.4; wood.push(piece(wayTo(r, e.p, q, g.normalize(), 3, 0.8), Math.max(0.035, e.rad * 0.6), 3, 0.8)); }
  }
  return { wood, puffs };
}
/** The sprays of a crown that lies in round clouds (`puffs`: [{ c, R }]): laid over each like tiles, from its top out and down to its rim, their faces outward; a few hang under it. */
function dressPuffs(r, puffs, { count, leaf }) {
  const list = [], centre = V(), all = puffs.reduce((s, p) => s + p.R * p.R, 0); puffs.forEach((p) => centre.addScaledVector(p.c, 1 / puffs.length));
  for (const { c, R } of puffs) for (let i = 0, n = Math.round(count * R * R / all), f = r() * TAU; i < n; i++) {
    const cy = lerp(1, -0.42, (i + 0.5) / n), s = Math.sqrt(1 - cy * cy), a = f + i * 2.39996 + (r() - 0.5) * 0.5, o = V(Math.cos(a) * s, cy, Math.sin(a) * s), round = V(-Math.sin(a), 0, Math.cos(a)), down = V(Math.cos(a) * cy, -s, Math.sin(a) * cy), low = smooth(0.35, -0.3, cy), hangs = low > 0.4 && r() < 0.4;
    const al = o.clone().multiplyScalar(0.62).addScaledVector(down, hangs ? 0.9 : lerp(0.75, -0.25, low)).addScaledVector(round, (r() - 0.5) * 1.5).normalize(), nrm = o.clone().add(V((r() - 0.5) * 0.9, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9)); nrm.addScaledVector(al, -nrm.dot(al)).normalize();
    const L = leaf * (0.78 + 0.44 * r()), mid = c.clone().add(V(o.x * R * 0.72, o.y * R * 0.56, o.z * R * 0.72)), foot = mid.clone().addScaledVector(al, -L * 0.5);
    list.push({ foot, along: al, nrm, L, W: L * 0.96, cell: Math.floor(r() * 4), mid, hangs, own: r(), fold: 0, o, lift: 0.75 * cy });
  }
  return shadeAll(list, centre, leaf);
}
/** The great cherry of the shrine grove (world/shrine.js): { bark, blossom } geometries in metres, and their textures. */
export function cherryHero() {
  const r = mulberry32(HERO.seed), { wood, puffs } = coneSkeleton(r);
  return { bark: woodOf(wood), blossom: sprays(dressPuffs(r, puffs, HERO)), barkTex: barkOf(), blossomTex: blossomSpray() };
}

// ───────────── the old cherry of a heart's view ─────────────
// After the tree in the near corner of the owner's picture of the valley: a short, thick, leaning trunk with moss on it, and long boughs reaching out nearly level from where it forks,
// blossom along them and hanging from their ends. Built at its real size (metres): about 16 m to the top and 33 m across, so you stand under it.
const OLD = { seed: 9100, count: 1290, leaf: 1.84 };
function oldSkeleton(r, n = 0) {
  const wood = [], on = [];
  // (each heart's old cherry its own, `n`: forking higher or lower, leaning more or less; the first is the one the target shot was built round)
  const vr = mulberry32(OLD.seed * 3 + n), TH = n ? 6.1 + 1.8 * vr() : 7, lean = n ? 1.2 + 1.3 * vr() : 1.9, trunk = { pts: [], radii: [], sides: 12, flute: 0.11, wrap: 3, shade: (p) => lerp(0.62, 0.95, clamp(p.y / 1.8, 0, 1)) };
  for (let i = 0; i <= 11; i++) { const t = i / 11; trunk.pts.push(V(-lean * t * t + Math.sin(t * 4) * 0.18, -0.7 + (TH + 0.7) * t, 0.5 * t * t + Math.cos(t * 3.1) * 0.14)); trunk.radii.push(1.12 * (1 - 0.36 * t) * (1 + 0.5 * Math.exp(-i * 0.85)) * (1 - 0.72 * smooth(0.84, 1, t))); }
  wood.push(trunk, ...roots(r, trunk, 0.98, 7, 5));
  const top = trunk.pts[11], a0 = r() * TAU;
  // a great bough from the fork, `sides` of side branches along it
  const bough = (from, d, L, rad, up, bend, start, len) => {
    const steps = Math.round(L / 1.25), b = piece(run(r, spot(trunk, from).p, d.normalize(), L, steps, 0.26, 0.75, (t) => up - bend * t - 0.3 * smooth(0.75, 1, t), 0.25), rad, 7, 0.9);
    wood.push(b); on.push({ pts: b.pts, from: start + 0.2, w: 0.9 }); fork(r, wood, on, b, { from: start - 0.05, step: 1.7, len, up: 0.36, sides: 3, n: 4, twig: 0.7, sway: 0.36, shrink: 0.35, bare: 0.3 });
  };
  // five from the fork, reaching out and a little up, levelling off and drooping at their ends
  for (let k = 0; k < 5; k++) { const a = a0 + (k * TAU) / 5 + (r() - 0.5) * 0.5; bough(0.9 - 0.07 * (k % 2), V(Math.cos(a), 0.6 + 0.2 * r(), Math.sin(a)), 12 + 4.5 * r(), 0.5 + 0.1 * r(), 0.12, 0.4, 0.3, 4.3); }
  // two more, longer and nearly level, both to one side (-x: world/landmarks.js turns that toward the stream), so that from the seat the blossom lies across the top of the view
  for (const [x, z] of [[-1, 0.28], [-0.85, -0.5]]) bough(0.86, V(x, 0.42, z), 18 + 2 * r(), 0.56, 0.1, 0.36, 0.22, 4.4);
  // and two going up from the fork, to fill the middle of the crown
  for (let k = 0; k < 2; k++) { const a = a0 + 1 + k * 3.3, b = piece(run(r, spot(trunk, 0.88).p, V(Math.cos(a) * 0.42, 1, Math.sin(a) * 0.42).normalize(), 7.4 + r(), 8, 0.3, 1.1, undefined, 0.25), 0.42, 6, 0.9); wood.push(b); on.push({ pts: b.pts, from: 0.45, w: 1 }); fork(r, wood, on, b, { from: 0.35, step: 0.9, len: 3, up: 0.25, sides: 3, n: 3, twig: 0.6, shrink: 0.3 }); }
  return { wood, on, top };
}
/** The old cherry at the seat of a heart's view (world/buildings.js): { bark, blossom } geometries in metres, a low bush in flower, and their textures. */
export function cherryOld(n = 0) {
  const r = mulberry32(OLD.seed + n * 977), { wood, on } = oldSkeleton(r, n), blossom = sprays(dress(r, on, { ...OLD, follow: 0.6, hang: 0.22, folded: 0.2, up: 0.2 }));
  // (the bush: sprays standing in a round out of the ground; a few of them stand by the seat, the pink in the near corner of the owner's picture)
  const rb = mulberry32(OLD.seed + 7 + n * 977), list = [];
  for (let k = 0; k < 90; k++) {
    const q = Math.sqrt((k + 0.5) / 90), a = k * 2.39996 + rb() * 0.8, o = V(Math.cos(a), 0, Math.sin(a)), al = o.clone().multiplyScalar(0.2 + 0.85 * q).add(V((rb() - 0.5) * 0.5, 1 - 0.55 * q, (rb() - 0.5) * 0.5)).normalize(), nrm = V((rb() - 0.5) * 1.6, 0.5, (rb() - 0.5) * 1.6).addScaledVector(o, 0.6); nrm.addScaledVector(al, -nrm.dot(al)).normalize();
    const L = 0.62 * (0.8 + 0.5 * rb()), foot = V(o.x * q * 0.62, 0.04 + 0.42 * rb() * (1 - 0.5 * q), o.z * q * 0.62); list.push({ foot, along: al, nrm, L, W: L * 0.96, cell: Math.floor(rb() * 4), mid: foot.clone().addScaledVector(al, L * 0.5), hangs: false, own: rb(), fold: 0, o });
  }
  return { bark: woodOf(wood), blossom, bush: sprays(shadeAll(list, V(0, 0.3, 0), 0.62)), barkTex: barkOf(n), blossomTex: blossomSpray() };
}
