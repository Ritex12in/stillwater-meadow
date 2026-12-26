// The old observatory (docs/around-the-world.md, "The 80 days"): one in every world, on a height near home (core/shape.js
// domeSite), left as it was when its keeper went. A round room of stone, open to the hill by three arches; over it a copper
// dome gone green, with a slit in it that still turns after what is to be seen; a stair turret beside it, so that it stands
// out against the sky from home; in it a great brass telescope, the keeper's books, a desk with a star atlas; before it a bench
// and a hammock. Laid as the castles are (world/castles.js): near, its walls stone by stone; farther off, as slabs; far, in
// plain shapes. world/landmarks.js sets it down at its site; the dome and the telescope are moved here.
//
// E at the telescope: you look through it (ui/telescope.js), and with that the story begins in earnest.
import * as THREE from 'three';
import { smooth, TAU, mulberry32, damp, angDiff } from '../core/math.js';
import { std, weatherize, glowTex } from '../core/materials.js';
import { seenFar } from '../core/atmosphere.js';
import { hooks } from '../core/state.js';
import { camera } from '../core/render.js';
import { domeSite } from '../core/shape.js';
import { cur } from '../systems/time.js';
import { doom } from '../systems/doom.js';
import { addShelter, addHaven } from '../systems/needs.js';
import { registerAction } from '../systems/actions.js';
import { addBed } from '../features/sleep.js';
import { cameraWalls } from '../systems/camera.js';
import { player } from '../characters/player.js';
import { Mason } from './ruins.js';
import { treadGrass } from './grassfield.js';
import { dry } from './particles.js';
import { Bag, castleMats, boxAt, coneRoof, mul, GREY, ROOFS, WOOD, IRON, DARK } from './castles.js';
import { buildingMats } from './buildings.js';
import { lookThrough, telescopeOpen, setTelescopeRenderer, tendTelescope } from '../ui/telescope.js';
import { goalDone } from '../features/goals.js';

// ── Its measures (m), in its own frame: its front, the door toward home, is +z ─────
const R = 5.1, THICK = 0.62, CH = 0.42, H = 11 * CH, RIM = 0.3, DR = 4.7, DY = H + RIM, SLIT = 1.5, BACK = 1.75; // (BACK: how far round over the top the slit runs, from the horizon in front)
/** The arches it is open by: the way they face, how wide, how high they spring. */
const ARCHES = [{ a: TAU / 4, w: 3, s: 1.95 }, { a: 0.245, w: 2.1, s: 1.72 }, { a: TAU / 2 - 0.245, w: 2.1, s: 1.72 }];
/** The narrow windows over the shelves. */
const PANES = [-2.129, -TAU / 4, -1.012].map((a) => ({ a, w: 0.56, y0: 7 * CH, y1: 9 * CH }));
const TURRET = { x: -5.98, z: -2.79, r: 1.62, h: 26 * CH, slits: [[4, 2], [11, 3.5], [18, 1], [22, 3]].map(([c, k]) => [c * CH, (k * TAU) / 11]) }; // (its narrow windows: course and stone)
const DESK = { a: -0.39, r: 3.35 }, POSTS = [[6.9, 3.9], [9.5, 1.3]], BENCH = { x: -3.6, z: 8.4 }, PIVOT = 2.75, LOWEST = 0.42, FLOOR = 0.065; // (the floor: world/landmarks.js sets a building 5 cm into the ground, so this is a finger's breadth over it. At 4.5 cm it lay under the grass)
/** Where one sleeps here: the keeper's cot along the wall under the chart, and a bedroll beside it for whoever comes with you; the feet toward the door. */
const COT = { a: 2.28, r: [3.86, 2.98], cloth: [[0.31, 0.45, 0.61], [0.72, 0.42, 0.47]], over: ['#7d9cc0', '#d08e9a'] };
const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], gap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const cot = (i) => { const [x, z] = at(COT.a, COT.r[i]); return { x, z, ry: Math.atan2(Math.sin(COT.a), -Math.cos(COT.a)) }; };
/** Half the width of an arch at a height over the floor, `more` wider all round (0 over its top). */
const halfAt = (A, y, more = 0) => { const r = A.w / 2 + more; return y <= A.s ? r : r * r > (y - A.s) ** 2 ? Math.sqrt(r * r - (y - A.s) ** 2) : 0; };

// ── What it is painted with ────────────────────────────────────
let MAT = null;
const canvas = (w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); return [c, c.getContext('2d')]; };
const texOf = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
/** Copper that has stood in the rain for a hundred years: green, in sheets, streaked, brown where the water runs off the seams. */
function* copperTex() {
  const W = 1024, Hh = 512, [c, g] = canvas(W, Hh), r = mulberry32(8181); g.fillStyle = '#7fb09f'; g.fillRect(0, 0, W, Hh);
  for (let k = 0; k < 24; k++) for (let j = 0; j < 4; j++) { const v = r(); g.fillStyle = v < 0.4 ? `rgba(150,196,178,${0.1 + r() * 0.25})` : v < 0.75 ? `rgba(70,120,112,${0.1 + r() * 0.25})` : `rgba(128,98,66,${0.08 + r() * 0.22})`; g.fillRect((k * W) / 24, (j * Hh) / 4, W / 24, Hh / 4); }
  yield; for (let i = 0; i < 900; i++) { if (i % 300 === 299) yield; const x = r() * W, y = r() * Hh * 0.9, l = 20 + r() * 150, q = r(); const gr = g.createLinearGradient(0, y + l, 0, y); const col = q < 0.45 ? '205,232,216' : q < 0.8 ? '44,84,82' : '118,84,54'; gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(1, `rgba(${col},${0.08 + r() * 0.2})`); g.fillStyle = gr; g.fillRect(x, y, 1 + r() * 5, l); }
  yield; for (let i = 0; i < 5000; i++) { const v = r() < 0.5 ? '230,245,235' : '30,60,60'; g.fillStyle = `rgba(${v},0.10)`; g.fillRect(r() * W, r() * Hh, 1 + r() * 2, 1 + r() * 2); }
  for (let k = 0; k < 24; k++) { const x = (k * W) / 24; g.fillStyle = 'rgba(28,52,50,0.6)'; g.fillRect(x - 1.5, 0, 3, Hh); g.fillStyle = 'rgba(220,240,228,0.35)'; g.fillRect(x + 1.5, 0, 1.5, Hh); }
  for (let j = 1; j < 4; j++) { const y = (j * Hh) / 4; g.fillStyle = 'rgba(28,52,50,0.45)'; g.fillRect(0, y, W, 2.5); g.fillStyle = 'rgba(220,240,228,0.25)'; g.fillRect(0, y - 1.5, W, 1.5); }
  return texOf(c);
}
/** The inside of the dome: the night, painted by hand on plaster, gold on blue, and coming off in places. */
function* nightTex() {
  const W = 1024, Hh = 512, [c, g] = canvas(W, Hh), r = mulberry32(4711), gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#0f1c42'); gr.addColorStop(0.75, '#22407a'); gr.addColorStop(1, '#3c619a'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 260; i++) { if (i % 90 === 89) yield; const x = r() * W, y = r() * Hh, s = 20 + r() * 90, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(${r() < 0.5 ? '90,130,190' : '8,16,44'},0.12)`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
  const star = (x, y, s) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU - TAU / 4, q = k % 2 ? s * 0.42 : s; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  yield; g.strokeStyle = 'rgba(226,186,104,0.55)'; g.lineWidth = 1.6;
  for (let f = 0; f < 13; f++) { // (the figures the stars make)
    let x = ((f + 0.5) / 13) * W + (r() - 0.5) * 26, y = Hh * (0.3 + r() * 0.42), a = r() * TAU; const pts = [[x, y]]; for (let k = 0; k < 4 + r() * 4; k++) { a += (r() - 0.5) * 2; x += Math.cos(a) * (18 + r() * 20); y += Math.sin(a) * (18 + r() * 22); pts.push([x, y]); }
    g.beginPath(); pts.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...p)); g.stroke(); g.fillStyle = '#f0c870'; pts.forEach((p) => star(p[0], p[1], 4 + r() * 3.4));
  }
  g.fillStyle = '#e4be6a'; for (let i = 0; i < 300; i++) star(r() * W, r() * Hh, 1.2 + r() * 2.2);
  g.fillStyle = 'rgba(226,186,104,0.85)'; g.fillRect(0, Hh - 30, W, 3); g.fillRect(0, Hh - 7, W, 3); for (let k = 0; k < 72; k++) g.fillRect((k * W) / 72, Hh - 27, k % 6 ? 1.5 : 4, k % 6 ? 10 : 20);
  for (let i = 0; i < 34; i++) { const x = r() * W, y = r() * Hh, s = 4 + r() * 20; g.fillStyle = `rgba(206,196,176,${0.5 + r() * 0.4})`; g.beginPath(); for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU, q = s * (0.5 + r() * 0.6); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
  return texOf(c);
}
/** The floor: a star of two stones in a ring of the hours, worn by feet. */
function* floorTex() {
  const S = 1024, [c, g] = canvas(S, S), r = mulberry32(99), M = S / 2; g.fillStyle = '#b9b1a0'; g.fillRect(0, 0, S, S); g.translate(M, M);
  const ring = (a, b, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(0, 0, a * M, 0, TAU); g.arc(0, 0, b * M, 0, TAU, true); g.fill(); };
  ring(0.94, 0.9, '#5a6b78'); ring(0.72, 0.7, '#5a6b78'); g.strokeStyle = 'rgba(60,56,48,0.5)'; g.lineWidth = 3;
  for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 0.72 * M, Math.sin(a) * 0.72 * M); g.lineTo(Math.cos(a) * 0.9 * M, Math.sin(a) * 0.9 * M); g.stroke(); g.fillStyle = k % 6 ? '#8a7f6a' : '#a8623e'; g.beginPath(); g.arc(Math.cos(a + 0.13) * 0.81 * M, Math.sin(a + 0.13) * 0.81 * M, k % 6 ? 9 : 17, 0, TAU); g.fill(); }
  for (const [n, len, wide, off, A, B] of [[8, 0.5, 0.2, TAU / 16, '#7d8d92', '#97a4a4'], [8, 0.68, 0.17, 0, '#41586e', '#c9a25a']]) for (let k = 0; k < n; k++) { const a = off + (k / n) * TAU; for (const s of [-1, 1]) { g.fillStyle = s < 0 ? A : B; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * len * M, Math.sin(a) * len * M); g.lineTo(Math.cos(a + (s * TAU) / n / 2) * wide * M, Math.sin(a + (s * TAU) / n / 2) * wide * M); g.closePath(); g.fill(); } }
  ring(0.13, 0, '#8d8574');
  g.strokeStyle = 'rgba(70,64,54,0.35)'; g.lineWidth = 2; for (const q of [0.3, 0.5, 0.6, 0.97]) { g.beginPath(); g.arc(0, 0, q * M, 0, TAU); g.stroke(); } for (let k = 0; k < 40; k++) { const a = r() * TAU, q = [0.3, 0.5, 0.6][k % 3]; g.beginPath(); g.moveTo(Math.cos(a) * q * M, Math.sin(a) * q * M); g.lineTo(Math.cos(a) * (q + 0.1) * M, Math.sin(a) * (q + 0.1) * M); g.stroke(); }
  yield; for (let i = 0; i < 9000; i++) { if (i % 3000 === 2999) yield; const v = r() < 0.5 ? '255,250,235' : '50,44,36'; g.fillStyle = `rgba(${v},0.08)`; g.fillRect((r() - 0.5) * S, (r() - 0.5) * S, 1 + r() * 4, 1 + r() * 4); }
  yield; for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * S, y = (r() - 0.5) * S, s = 30 + r() * 110, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(84,78,58,0.20)'); q.addColorStop(1, 'rgba(84,78,58,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
  return texOf(c);
}
/** The keeper's charts, pinned to the wall: two sheets side by side in one picture. The second has the new star on it. */
function* chartTex() {
  const W = 1024, S = 512, [c, g] = canvas(W, S), r = mulberry32(80); g.fillStyle = '#e9dcbc'; g.fillRect(0, 0, W, S);
  for (let i = 0; i < 60; i++) { const x = r() * W, y = r() * S, s = 20 + r() * 80, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(150,110,50,0.10)'); q.addColorStop(1, 'rgba(150,110,50,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
  g.strokeStyle = g.fillStyle = '#4a4336';
  for (const ox of [0, S]) {
    yield; g.save(); g.translate(ox + S / 2, S / 2); g.lineWidth = 3; for (const q of [215, 205, 120]) { g.beginPath(); g.arc(0, 0, q, 0, TAU); g.stroke(); } g.lineWidth = 1; for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 205, Math.sin(a) * 205); g.stroke(); }
    const n = 46, R1 = mulberry32(17), P = Array.from({ length: n }, () => { const a = R1() * TAU, q = Math.sqrt(R1()) * 190; return [Math.cos(a) * q, Math.sin(a) * q, 2 + R1() * 4]; }); for (const p of P) { g.beginPath(); g.arc(p[0], p[1], p[2], 0, TAU); g.fill(); } g.lineWidth = 1.6; for (let k = 0; k < 24; k++) { const p = P[k], q = P.slice(24).sort((a, b) => Math.hypot(a[0] - p[0], a[1] - p[1]) - Math.hypot(b[0] - p[0], b[1] - p[1]))[0]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    if (ox) { g.strokeStyle = g.fillStyle = '#b8391f'; g.lineWidth = 5; g.beginPath(); g.arc(74, -86, 9, 0, TAU); g.fill(); g.beginPath(); g.arc(74, -86, 34, 0.2, TAU + 0.05); g.stroke(); g.beginPath(); g.moveTo(108, -112); g.lineTo(168, -170); g.stroke(); g.font = 'italic 700 58px Georgia, serif'; g.fillText('?', 172, -170); }
    g.restore();
  }
  return texOf(c);
}
/** The pictures, each painted once; the model paints them one a frame before it needs them. */
const PAINTED = {}, atOnce = (it) => { let q; while (!(q = it.next()).done); return q.value; }, painted = (k, make) => (PAINTED[k] ||= atOnce(make()));
function* paintAll() { for (const [k, make] of [['copper', copperTex], ['night', nightTex], ['floor', floorTex], ['chart', chartTex]]) { if (!PAINTED[k]) PAINTED[k] = yield* make(); yield; } }
function mats() {
  if (MAT) return MAT;
  const w = (o) => seenFar(weatherize(std('#ffffff', { flatShading: false, ...o }), 'std'));
  MAT = { copper: w({ color: '#d3ded8', map: painted('copper', copperTex), roughness: 0.6, metalness: 0.12 }), night: seenFar(std('#ffffff', { map: painted('night', nightTex), flatShading: false, roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 })), floor: std('#b4ab9b', { map: painted('floor', floorTex), flatShading: false, roughness: 0.85 }), chart: std('#ffffff', { map: painted('chart', chartTex), flatShading: false, side: THREE.DoubleSide }) };
  MAT.night.emissiveMap = MAT.night.map; return MAT;
}

// ── The dome ───────────────────────────────────────────────────
/** A half ball as a skin, radius `r`, with a slit `w` wide in it from its foot at +z to `back` (an angle) past the front horizon. `inn`: to be seen from inside. Its picture goes round it, and up it from foot to top. */
function shell(r, w, back, inn, nx, np) {
  const P = [], N = [], U = [], t0 = Math.asin(w / 2 / r);
  const spot = (s, t, y) => { const x = s * r * Math.sin(t), q = r * Math.cos(t), z = q * Math.cos(y), h = q * Math.sin(y), l = Math.hypot(x, z) || 1e-6; return { p: [x, h, z], u: (s * Math.acos(Math.max(-1, Math.min(1, z / l)))) / TAU + 0.5, v: Math.asin(Math.min(1, h / r)) / (TAU / 4) }; };
  const tri = (a, b, c) => { const e = [0, 1, 2].map((k) => b.p[k] - a.p[k]), f = [0, 1, 2].map((k) => c.p[k] - a.p[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], out = n[0] * a.p[0] + n[1] * a.p[1] + n[2] * a.p[2] > 0; for (const q of out !== inn ? [a, b, c] : [a, c, b]) { P.push(...q.p); N.push(...q.p.map((v) => (inn ? -v : v) / r)); U.push(q.u, q.v); } };
  const sheet = (s, ta, tb, ya, yb, n, m) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const T = (k) => ta + ((tb - ta) * k) / n, Y = (k) => ya + ((yb - ya) * k) / m, a = spot(s, T(i), Y(j)), b = spot(s, T(i + 1), Y(j)), c = spot(s, T(i + 1), Y(j + 1)), d = spot(s, T(i), Y(j + 1)); tri(a, b, c); tri(a, c, d); } };
  for (const s of [-1, 1]) { sheet(s, t0, TAU / 4 - 0.001, 0, TAU / 2, nx, np); sheet(s, 0, t0, back, TAU / 2, 2, Math.max(3, Math.round(np * 0.4))); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
}
/** A band that follows the dome beside its slit: from x0 to x1 across, r0 to r1 out from its middle, ya to yb round over the top. */
function rib(bag, mat, x0, x1, r0, r1, ya, yb, n, col) {
  const p = (y, r, x) => { const q = Math.sqrt(Math.max(0.01, r * r - x * x)); return [x, q * Math.sin(y), q * Math.cos(y)]; };
  for (let k = 0; k < n; k++) { const a = ya + ((yb - ya) * k) / n, b = ya + ((yb - ya) * (k + 1)) / n; bag.box8(mat, [p(a, r0, x0), p(a, r0, x1), p(a, r1, x0), p(a, r1, x1), p(b, r0, x0), p(b, r0, x1), p(b, r1, x0), p(b, r1, x1)], col); }
}
function makeDome(low) {
  const m = castleMats(), M = mats(), g = new THREE.Group(), bag = new Bag(), nx = low ? 6 : 12, np = low ? 16 : 32; g.position.y = DY;
  const add = (geo, mat, cast) => { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
  add(shell(DR, SLIT, BACK, false, nx, np), M.copper, true); add(shell(DR - 0.16, SLIT - 0.05, BACK, true, nx, np), M.night, false);
  const skirt = new THREE.CylinderGeometry(DR + 0.03, DR + 0.03, 0.34, low ? 24 : 48, 1, true).translate(0, -0.12, 0); { const U = skirt.attributes.uv; for (let i = 0; i < U.count; i++) U.setY(i, 0.02 + U.getY(i) * 0.05); } add(skirt, M.copper, true);
  // the two girders along the slit and the bar at its end, the shutters slid apart beside it, the rail it turns on
  const steps = low ? 9 : 18; for (const s of [-1, 1]) { rib(bag, m.plain, s * (SLIT / 2 - 0.05), s * (SLIT / 2 + 0.1), DR - 0.26, DR + 0.24, 0, BACK, steps, IRON); for (const k of low ? [0] : [0, 1]) rib(bag, m.plain, s * (SLIT / 2 + 0.13 + k * 0.4), s * (SLIT / 2 + 0.13 + (low ? 0.8 : 0.4 + k * 0.4)), DR + 0.1, DR + 0.19, 0.03, BACK - 0.06, steps, (q) => { const v = 0.9 + 0.2 * Math.sin(q[1] * 5 + q[0] * 3); return [0.42 * v, 0.56 * v, 0.48 * v]; }); }
  rib(bag, m.plain, -SLIT / 2, SLIT / 2, DR - 0.24, DR + 0.24, BACK - 0.05, BACK + 0.05, 1, IRON);
  bag.geo(m.plain, new THREE.TorusGeometry(DR + 0.05, 0.07, 5, low ? 28 : 56).rotateX(TAU / 4).translate(0, -0.27, 0), IRON);
  if (!low) for (let k = 0; k < 16; k++) { const [x, z] = at((k / 16) * TAU, DR + 0.12); bag.geo(m.plain, new THREE.CylinderGeometry(0.1, 0.1, 0.07, 8).rotateZ(TAU / 4).rotateY(-(k / 16) * TAU).translate(x, -0.3, z), IRON); }
  g.add(bag.build()); return g;
}

// ── The telescope ──────────────────────────────────────────────
function makeScope(low) {
  const m = castleMats(), b = buildingMats(), g = new THREE.Group(), tube = new THREE.Group(), fork = new Bag(), T = new Bag(), n = low ? 10 : 20;
  // (the fork it hangs in, on a plate that turns on the pier)
  fork.geo(b.gold, new THREE.CylinderGeometry(0.5, 0.56, 0.1, n).translate(0, 1.6, 0)); fork.box8(m.plain, boxAt(1.16, 0.14, 0.42, 0, 1.65, 0), IRON);
  for (const s of [-1, 1]) { fork.box8(m.plain, boxAt(0.11, PIVOT - 1.6, 0.34, s * 0.52, 1.7, 0), IRON); fork.geo(b.gold, new THREE.CylinderGeometry(0.15, 0.15, 0.2, n).rotateZ(TAU / 4).translate(s * 0.52, PIVOT, 0)); }
  if (!low) { fork.geo(b.gold, new THREE.TorusGeometry(0.26, 0.022, 6, 20).rotateY(TAU / 4).translate(0.68, PIVOT, 0)); for (let k = 0; k < 4; k++) fork.box8(m.plain, boxAt(0.02, 0.5, 0.02, 0.68, PIVOT - 0.25, 0), IRON); }
  g.add(fork.build());
  // the tube, along +z: the glass in front, the eyepiece behind
  const seg = (z0, z1, r0, r1, mat = b.gold, col) => T.geo(mat, new THREE.CylinderGeometry(r1, r0, z1 - z0, n, 1, false).rotateX(TAU / 4).translate(0, 0, (z0 + z1) / 2), col), ring = (z, r, t = 0.03) => T.geo(b.gold, new THREE.TorusGeometry(r, t, low ? 4 : 6, n).translate(0, 0, z));
  seg(-1.35, 2.75, 0.2, 0.27, m.plain, [0.2, 0.13, 0.09]); seg(2.75, 3.35, 0.31, 0.33); seg(-1.62, -1.35, 0.1, 0.22); seg(-2.0, -1.62, 0.075, 0.09); seg(-2.13, -2.0, 0.045, 0.06, m.plain, DARK);
  for (const [z, r] of [[-1.33, 0.215], [-0.55, 0.225], [-0.32, 0.23], [0.32, 0.242], [0.95, 0.252], [1.85, 0.264], [2.73, 0.3], [3.34, 0.33], [-1.98, 0.09]]) ring(z, r);
  T.geo(m.plain, new THREE.CircleGeometry(0.3, n).translate(0, 0, 3.3), [0.1, 0.14, 0.22]);
  if (!low) { // (its little brother on its back, the wheel to turn it by, the weight that holds it level)
    T.geo(b.gold, new THREE.CylinderGeometry(0.055, 0.045, 1.25, 10).rotateX(TAU / 4).translate(0.09, 0.36, -0.5)); for (const z of [-0.95, -0.05]) T.box8(m.plain, boxAt(0.04, 0.16, 0.05, 0.09, 0.2, z), IRON);
    T.geo(b.gold, new THREE.TorusGeometry(0.15, 0.016, 6, 18).rotateY(TAU / 4).translate(-0.3, -0.02, -1.15)); T.geo(m.plain, new THREE.CylinderGeometry(0.018, 0.018, 0.16, 6).rotateZ(TAU / 4).translate(-0.24, -0.02, -1.15), IRON);
    T.geo(m.plain, new THREE.CylinderGeometry(0.13, 0.13, 0.3, 12).rotateX(TAU / 4).translate(0, -0.34, -1.0), IRON);
  }
  tube.position.y = PIVOT; tube.add(T.build()); g.add(tube); g.userData.tube = tube; return g;
}

// ── What stands still ──────────────────────────────────────────
const BOOKS = [[0.42, 0.13, 0.11], [0.15, 0.23, 0.35], [0.19, 0.32, 0.21], [0.5, 0.35, 0.15], [0.33, 0.18, 0.28], [0.6, 0.53, 0.38], [0.2, 0.16, 0.14], [0.55, 0.24, 0.12]];
/** Puts boxes into a frame of their own: its middle at (x, z), turned by `ry`; `box(w, h, d, x, y, z, colour, turn)`. */
const framed = (bag, mat, x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return (w, h, d, lx, y, lz, col, turn = 0, m2 = mat) => bag.box8(m2, boxAt(w, h, d, x + lx * c + lz * s, y, z - lx * s + lz * c, ry + turn), col); };
/** Three bays of shelves along the back wall, with some of the books gone and some fallen over. */
function shelves(bag, m, r, low) {
  for (const { a } of PANES) {
    const [x, z] = at(a, R - THICK - 0.24), put = framed(bag, m.plain, x, z, Math.atan2(-x, -z)), W = 2.06, tall = 2.62;
    put(W, tall, 0.04, 0, 0, -0.17, mul(WOOD, 0.62)); for (const s of [-1, 1]) put(0.07, tall + 0.05, 0.36, s * (W / 2), 0, 0, WOOD); put(W + 0.2, 0.09, 0.42, 0, tall, 0, mul(WOOD, 1.15));
    for (let j = 0; j < 6; j++) {
      const y = 0.08 + j * 0.425; put(W, 0.045, 0.33, 0, y, 0, mul(WOOD, 1.1)); if (j === 5) break;
      if (low) { for (let k = 0; k < 5; k++) { const w = W / 5 - 0.03, h = 0.2 + r() * 0.1; if (r() < 0.9) put(w, h, 0.22, -W / 2 + (k + 0.5) * (W / 5), y + 0.045, 0.01, BOOKS[Math.floor(r() * 8)]); } continue; }
      let q = -W / 2 + 0.06; const gone = r() < 0.55 ? -W / 2 + 0.3 + r() * (W - 0.9) : 9;
      while (q < W / 2 - 0.1) {
        if (q > gone && q < gone + 0.36) { q += 0.12 + r() * 0.2; continue; }
        const w = 0.028 + r() * 0.05, h = 0.19 + r() * 0.15, d = 0.19 + r() * 0.07, col = mul(BOOKS[Math.floor(r() * 8)], 0.8 + r() * 0.45); put(w, h, d, q + w / 2, y + 0.045, 0.135 - d / 2, col); q += w + 0.004;
      }
    }
  }
}
/**
 * The walls as slabs, inside and out, with the arches cut in them (seen from farther off, and always on Low). `core`: the
 * mortar behind the stones of the near form instead, a little inside both faces, so that no light comes between them.
 */
function slabs(bag, m, col, low, core = false) {
  const N = low ? 48 : 96, step = TAU / N, more = core ? 0.24 : 0, ro = R - (core ? 0.12 : 0), ri = R - THICK + (core ? 0.12 : 0), mat = core ? m.plain : m.stone, turn = (a) => +(((a % TAU) + TAU) % TAU).toFixed(4), cuts = new Set();
  for (let k = 0; k < N; k++) cuts.add(turn(k * step)); for (const s of [-1, 1]) { for (const A of ARCHES) cuts.add(turn(A.a + (s * (A.w / 2 + more)) / R)); if (core) for (const P of PANES) cuts.add(turn(P.a + (s * (P.w / 2 + 0.05)) / R)); }
  const list = [...cuts].sort((a, b) => a - b), ground = (q) => (core ? col : q[1] < 1.2 ? mul(col, 0.8 + (0.2 * Math.max(0, q[1])) / 1.2) : col), inner = mul(col, core ? 1 : 0.94), p = (a, r, y) => { const [x, z] = at(a, r); return [x, y, z]; };
  const topAt = (a, A) => { const u = Math.abs(gap(a, A.a)) * R; return A.s + Math.sqrt(Math.max(0, (A.w / 2 + more) ** 2 - u * u)); };
  list.forEach((a0, i) => {
    const a1 = i + 1 < list.length ? list[i + 1] : list[0] + TAU, mid = (a0 + a1) / 2, A = ARCHES.find((q) => Math.abs(gap(mid, q.a)) * R < q.w / 2 + more - 1e-3), W = core && PANES.find((q) => Math.abs(gap(mid, q.a)) * R < q.w / 2 + 0.05), uv = (q) => q.map(([a, y]) => [(a * R) / 3, y / (4 * CH)]), y0 = A ? topAt(a0, A) : -0.5, y1 = A ? topAt(a1, A) : -0.5;
    for (const [b0, b1, t] of W ? [[-0.5, -0.5, W.y0], [W.y1, W.y1, H]] : [[y0, y1, H]]) { const k = uv([[a0, b0], [a1, b1], [a1, t], [a0, t]]); bag.quad(mat, p(a0, ro, b0), p(a1, ro, b1), p(a1, ro, t), p(a0, ro, t), p(mid, 0, H / 2), ground, k); bag.quad(mat, p(a0, ri, b0), p(a1, ri, b1), p(a1, ri, t), p(a0, ri, t), p(mid, 2 * R, H / 2), inner, k); }
    if (A) bag.quad(mat, p(a0, ri, y0), p(a1, ri, y1), p(a1, ro, y1), p(a0, ro, y0), p(mid, R - THICK / 2, H * 2), mul(col, 0.9), uv([[0, 0], [0.4, 0], [0.4, 0.6], [0, 0.6]]));
    if (!core) { const o = R + 0.14, n = R - 0.7, c = mul(col, 1.05), k = uv([[a0, 0], [a1, 0], [a1, RIM], [a0, RIM]]), mm = p(mid, (o + n) / 2, H + RIM / 2); bag.quad(mat, p(a0, o, H), p(a1, o, H), p(a1, o, DY), p(a0, o, DY), mm, c, k); bag.quad(mat, p(a0, n, H), p(a1, n, H), p(a1, n, DY), p(a0, n, DY), mm, c, k); bag.quad(mat, p(a0, n, DY), p(a1, n, DY), p(a1, o, DY), p(a0, o, DY), mm, c, k); for (const [e, f] of [[R, o], [n, R - THICK]]) bag.quad(mat, p(a0, e, H), p(a1, e, H), p(a1, f, H), p(a0, f, H), mm, mul(c, 0.7), k); }
  });
  for (const A of ARCHES) for (const s of [-1, 1]) { const a = A.a + (s * (A.w / 2 + more)) / R, q = (r, y) => p(a, r, y), [cx, cz] = at(a + s * 0.1, R - 0.3); bag.quad(mat, q(ri, -0.4), q(ro, -0.4), q(ro, A.s + 0.05), q(ri, A.s + 0.05), [cx, 1, cz], mul(col, 0.9), [[0, 0], [0.2, 0], [0.2, A.s / (4 * CH)], [0, A.s / (4 * CH)]]); }
  const T = TURRET; if (core) { bag.geo(mat, new THREE.CylinderGeometry(T.r * 0.94 - 0.13, T.r - 0.13, T.h + 0.4, 22, 1, true).translate(T.x, T.h / 2 - 0.25, T.z), col); return; }
  bag.geo(mat, tower(T.r, T.r * 0.94, T.h, low ? 14 : 22).translate(T.x, 0, T.z), mul(col, 0.97));
  // the dressed ring round each arch, a little proud; glass where the narrow windows and the turret's slits are
  for (const A of ARCHES) { const n = low ? 9 : 15; for (let k = 0; k < n; k++) { const w = (y, r) => { const u = r * Math.cos(y), a = A.a + u / R; return (d) => p(a, d, A.s + r * Math.sin(y)); }, y0 = (k / n) * (TAU / 2), y1 = ((k + 1) / n) * (TAU / 2), a = w(y0, A.w / 2), b = w(y1, A.w / 2), c = w(y1, A.w / 2 + 0.4), d = w(y0, A.w / 2 + 0.4), o = R + 0.05, [mx, mz] = at(A.a, 0); bag.quad(mat, a(o), b(o), c(o), d(o), [mx, A.s, mz], mul(col, k % 2 ? 1.08 : 1.02), [[0, 0], [0.13, 0], [0.13, 0.25], [0, 0.25]]); } }
  const glass = buildingMats().glass; for (const P of PANES) { const [x, z] = at(P.a, R - 0.01); bag.box8(glass, boxAt(P.w, P.y1 - P.y0, 0.05, x, P.y0, z, Math.atan2(x, z)), [1, 1, 1]); } for (const [y, a] of T.slits) { const q = T.r * (1 - (0.06 * y) / T.h) - 0.01, x = Math.cos(a) * q, z = Math.sin(a) * q; bag.box8(glass, boxAt(0.4, 0.95 * CH, 0.06, T.x + x, y, T.z + z, Math.atan2(x, z)), [1, 1, 1]); }
}
/** A round tower's skin with the stone's picture on it to its scale. */
function tower(r0, r1, h, seg) { const g = new THREE.CylinderGeometry(r1, r0, h + 0.5, seg, 1, true).translate(0, h / 2 - 0.25, 0), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, (U.getX(i) * TAU * r0) / 3, (U.getY(i) * h) / (4 * CH)); return g; }

/** The walls stone by stone (High and Ultra, near). */
function* stones(s, col) {
  const M = new Mason(8080, false, () => 0); M.exact = true; M.base = col; M.tone2 = mul(col, 1.04);
  M.weather = { age: 0.45, nx: Math.sin(s.turn), nz: -Math.cos(s.turn), sandy: false };
  const wear = (lichen = 0) => ({ lichen, lc: [0.72, 0.78, 0.46], wet: null }), plain = () => ({ dressed: false, gap: 0.06, rough: 0.09, wear: wear(M.R() < 0.2 ? 0.2 : 0), bevel: 0.022 }), cut = { dressed: true, gap: 0.03, rough: 0.025, wear: wear(), bevel: 0.022 }, rr = R - THICK / 2;
  const lay = (a, w, y, h, d, look, out = 0) => { const [x, z] = at(a, rr + out); M.stone(w, h, d, x, y, z, -a - TAU / 4, 0.3, 0, 0, look); };
  for (let c = 0; c < 11; c++) {
    const y = c * CH, gone = []; // (the stretches of this course that belong to the arches and the windows, with the dressed stones beside them)
    for (const A of ARCHES) {
      const ring = halfAt(A, y + CH, 0.4), q = y < A.s - 0.1 ? (c % 2 ? 0.6 : 0.38) : 0; if (y < A.s - 0.1) { for (const e of [-1, 1]) lay(A.a + (e * (A.w / 2 + q / 2)) / rr, q, y, Math.min(CH, A.s - y), THICK + 0.06, cut, 0.01); gone.push([A.a, (A.w / 2 + q) / rr]); } else if (ring > 0) gone.push([A.a, ring / rr]);
    }
    for (const P of PANES) if (y > P.y0 - 0.1 && y < P.y1 - 0.1) { for (const e of [-1, 1]) lay(P.a + (e * (P.w / 2 + 0.13)) / rr, 0.26, y, CH, THICK + 0.04, cut); gone.push([P.a, (P.w / 2 + 0.26) / rr]); } else if (Math.abs(y - P.y1) < 0.1) { lay(P.a, P.w + 0.62, y, CH, THICK + 0.05, cut); gone.push([P.a, (P.w / 2 + 0.31) / rr]); }
    gone.forEach((q) => { q[0] = ((q[0] % TAU) + TAU) % TAU; }); gone.sort((a, b) => a[0] - b[0]);
    const runs = gone.length ? gone.map((q, i) => { const n = gone[(i + 1) % gone.length], a = q[0] + q[1]; return [a, (((n[0] - n[1] - a) % TAU) + TAU) % TAU]; }) : [[0.1 + c, TAU]];
    for (const [a, len] of runs) { if (len * rr < 0.08) continue; const n = Math.max(1, Math.round((len * rr) / (0.78 + 0.14 * M.R()))), shift = n > 2 && c % 2 ? 0.28 : 0; let p = a; for (let k = 0; k < n; k++) { const w = (len / n) * (n > 2 && k === 0 ? 1 - shift : n > 2 && k === n - 1 ? 1 + shift : 1); lay(p + w / 2, w * rr + 0.015, y, CH, THICK, plain()); p += w; } }
    if (c % 2) yield;
  }
  // the rings of the arches, wedge by wedge
  for (const A of ARCHES) { const r1 = A.w / 2, n = A.w > 2.5 ? 13 : 9; for (let k = 0; k < n; k++) { const y = ((k + 0.5) / n) * (TAU / 2), a = A.a + (r1 * Math.cos(y)) / rr, [x, z] = at(a, rr + 0.02); M.stone(((r1 + 0.18) * TAU) / 2 / n, k === (n - 1) / 2 ? 0.5 : 0.4, THICK + 0.09, x, A.s + r1 * Math.sin(y), z, -a - TAU / 4, 0.2, 0, y - TAU / 4, cut); } }
  for (let k = 0; k < 34; k++) lay(((k + 0.5) / 34) * TAU, (TAU * (R + 0.05)) / 34, H, RIM, THICK + 0.24, cut, 0.04); // (the ring the dome turns on)
  yield;
  const T = TURRET; for (let c = 0; c < 26; c++) {
    const y = c * CH, r = T.r * (1 - (0.06 * c) / 26) - 0.22, n = 11, band = c === 25 || c === 12; for (let k = 0; k < n; k++) { const a = ((k + (c % 2) / 2) / n) * TAU, x = Math.cos(a) * (r + (band ? 0.06 : 0)), z = Math.sin(a) * (r + (band ? 0.06 : 0)); if (Math.hypot(T.x + x, T.z + z) < R - 0.1 && y < H) continue; if (T.slits.some(([q, w]) => Math.abs(y - q) < 0.1 && Math.abs(gap(a, w)) < 0.29)) { for (const e of [-1, 1]) { const f = a + e * 0.2, u = Math.cos(f) * r, v = Math.sin(f) * r; M.stone(0.27, CH, 0.44, T.x + u, y, T.z + v, -f - TAU / 4, 0.2, 0, 0, cut); } continue; } M.stone((TAU * r) / n + 0.05, CH, 0.44, T.x + x, y, T.z + z, -a - TAU / 4, 0.3, 0, 0, band ? cut : plain()); }
    if (c % 5 === 4) yield;
  }
  const b = yield* M.buildSteps(R + 1, 'castle'); return b.group;
}

/** The hammock's cloth between its posts: it hangs as a chain does, and is gathered at its ends. */
function hammock(low) {
  const [a, b] = POSTS, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, n = low ? 8 : 18, k = low ? 2 : 6, P = [], C = [], tint = [[0.72, 0.24, 0.18], [0.9, 0.84, 0.7], [0.24, 0.38, 0.5], [0.9, 0.84, 0.7]];
  const spot = (i, j) => { const t = 0.1 + (0.8 * i) / n, q = (j / k) * 2 - 1, wide = 0.5 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.07) / 0.86))) ** 0.45, sag = 1.42 - 0.95 * (1 - (2 * t - 1) ** 2) + 0.16 * q * q * wide * 2; return [a[0] + ux * t * L - uz * q * wide, sag, a[1] + uz * t * L + ux * q * wide]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const q = [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)], c = tint[(low ? j * 2 : j) % 4]; for (const f of [0, 1, 2, 0, 2, 3]) { P.push(...q[f]); C.push(...c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
/** A straight rod from one spot to another. */
const rod = (a, b, r, n = 5) => { const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = v.length(); return new THREE.CylinderGeometry(r, r, l, n).translate(0, l / 2, 0).applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()))).translate(...a); };

function things(low, r) {
  const m = castleMats(), M = mats(), b = buildingMats(), bag = new Bag(), stone = mul(GREY[2], 1.02);
  bag.geo(M.floor, new THREE.CircleGeometry(R - 0.2, low ? 28 : 56).rotateX(-TAU / 4).translate(0, FLOOR, 0));
  bag.geo(m.stone, new THREE.CylinderGeometry(0.44, 0.58, 1.5, low ? 8 : 12).translate(0, 0.8, 0), stone); bag.geo(m.stone, new THREE.CylinderGeometry(0.7, 0.74, 0.16, low ? 8 : 12).translate(0, 0.1, 0), mul(stone, 0.9));
  // (a doorstep each, of three stones worn hollow)
  for (const A of ARCHES) for (let k = -1; k < 2; k++) { const w = A.w / 3, [x, z] = at(A.a + (k * w) / R, R + 0.16 + 0.03 * k), t = Math.atan2(x, z); bag.box8(m.stone, boxAt(w - 0.03, 0.16, 0.66 + 0.05 * Math.abs(k), x, FLOOR - 0.145 - 0.012 * (k ? 0 : 1), z, t + 0.02 * k), mul(stone, 0.88 + 0.06 * ((k + 5) % 3)), (c) => [(c[0] * Math.cos(t) - c[2] * Math.sin(t)) / 3, (c[0] * Math.sin(t) + c[2] * Math.cos(t) + c[1]) / (4 * CH)]); }
  shelves(bag, m, r, low);
  // the desk: an open atlas, sheets, a ball of brass rings, a lamp; the stool pushed back
  { const [x, z] = at(DESK.a, DESK.r), ry = Math.atan2(-x, -z), put = framed(bag, m.plain, x, z, ry), y = 0.8, to = (lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
    put(1.66, 0.07, 0.82, 0, y - 0.07, 0, mul(WOOD, 1.15)); for (const sx of [-1, 1]) { put(0.08, y - 0.07, 0.7, sx * 0.72, 0, 0, WOOD); } put(1.4, 0.16, 0.05, 0, y - 0.24, 0.34, WOOD);
    for (const s of [-1, 1]) { put(0.34, 0.035, 0.46, s * 0.175 - 0.1, y, 0.05, [0.86, 0.8, 0.66]); put(0.36, 0.012, 0.49, s * 0.18 - 0.1, y, 0.05, [0.34, 0.12, 0.1]); }
    if (!low) { put(0.3, 0.006, 0.4, 0.42, y, 0.14, [0.88, 0.83, 0.7], 0.4); put(0.28, 0.006, 0.36, 0.5, y + 0.005, 0.02, [0.84, 0.78, 0.64], -0.25); put(0.22, 0.05, 0.3, -0.6, y, -0.12, BOOKS[1], 0.2); put(0.2, 0.05, 0.28, -0.59, y + 0.05, -0.13, BOOKS[0], -0.1);
      const [ax, az] = to(0.58, -0.2); for (const [q, w] of [[0, 0], [TAU / 6, 0.4], [-TAU / 5, 1.2]]) bag.geo(b.gold, new THREE.TorusGeometry(0.19, 0.011, 5, 26).rotateX(q).rotateY(w).translate(ax, y + 0.27, az)); bag.geo(b.gold, new THREE.SphereGeometry(0.055, 10, 8).translate(ax, y + 0.27, az)); bag.geo(b.gold, new THREE.CylinderGeometry(0.02, 0.09, 0.09, 10).translate(ax, y + 0.045, az)); }
    { const [lx, lz] = to(-0.32, -0.24); bag.geo(b.glass, new THREE.CylinderGeometry(0.06, 0.07, 0.17, 8).translate(lx, y + 0.12, lz)); bag.geo(m.plain, new THREE.ConeGeometry(0.09, 0.08, 8).translate(lx, y + 0.25, lz), IRON); bag.geo(m.plain, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8).translate(lx, y + 0.015, lz), IRON); }
    const [sx, sz] = to(0.35, 0.95); bag.geo(m.plain, new THREE.CylinderGeometry(0.19, 0.19, 0.05, 10).translate(sx, 0.5, sz), WOOD); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; bag.geo(m.plain, rod([sx + Math.cos(a) * 0.2, 0.04, sz + Math.sin(a) * 0.2], [sx + Math.cos(a) * 0.1, 0.5, sz + Math.sin(a) * 0.1], 0.022), WOOD); }
  }
  // books in heaps on the floor
  for (const [a, q, n] of low ? [[-2.75, 3.75, 4]] : [[-2.78, 3.8, 6], [-0.72, 3.95, 4], [-2.62, 3.35, 3], [0.84, 4.05, 5]]) { const [x, z] = at(a, q); let y = FLOOR; for (let k = 0; k < n; k++) { const h = 0.045 + r() * 0.04; bag.box8(m.plain, boxAt(0.24 + r() * 0.08, h, 0.32 + r() * 0.08, x + (r() - 0.5) * 0.05, y, z + (r() - 0.5) * 0.05, r() * 0.9 - 0.4 + a), mul(BOOKS[Math.floor(r() * 8)], 0.9 + r() * 0.3)); y += h; } }
  // the cot, and the bedroll beside it: straw under a blanket, a pillow, the edge turned down
  for (const i of [0, 1]) {
    const q = cot(i), put = framed(bag, m.plain, q.x, q.z, q.ry), y = FLOOR + (i ? 0 : 0.045), c = COT.cloth[i], [px, pz] = [q.x - Math.sin(q.ry) * 0.76, q.z - Math.cos(q.ry) * 0.76];
    if (!i) put(0.86, 0.07, 2.32, 0, FLOOR - 0.02, -0.06, WOOD); put(0.74, 0.085, 2.2, 0, y, -0.06, c); put(0.76, 0.05, 0.16, 0, y + 0.055, 0.96, c.map((v) => Math.min(1, v * 1.25)));
    bag.geo(m.plain, new THREE.SphereGeometry(0.2, low ? 6 : 9, low ? 4 : 6).scale(1.35, 0.42, 0.85).rotateY(q.ry).translate(px, y + 0.1, pz), [0.94, 0.9, 0.82]);
  }
  // the charts on the wall, either side of the front arch
  [[0.86, 0], [TAU / 2 - 0.86, 0.5]].forEach(([a, u]) => { const w = 1.28, n = 5; for (let k = 0; k < n; k++) { const f = (q) => { const [x, z] = at(a + ((q / n - 0.5) * w) / (R - THICK), R - THICK - 0.03 - 0.02 * Math.sin((q / n) * 9)); return [x, z]; }, [x0, z0] = f(k), [x1, z1] = f(k + 1), v = (q) => u + 0.5 * (q / n); bag.quad(M.chart, [x0, 1.45, z0], [x1, 1.45, z1], [x1, 2.6, z1], [x0, 2.6, z0], [x0 * 2, 2, z0 * 2], [1, 1, 1], [[v(k), 0.04], [v(k + 1), 0.04], [v(k + 1), 0.96], [v(k), 0.96]]); } });
  // glass in the narrow windows and in the turret's slits; a lamp on a bracket either side of the front arch
  for (const P of PANES) { const [x, z] = at(P.a, R - 0.24), t = Math.atan2(x, z); bag.box8(b.glass, boxAt(P.w + 0.04, P.y1 - P.y0, 0.05, x, P.y0, z, t), [1, 1, 1]); { const [u, v] = at(P.a, R - 0.29); bag.box8(m.plain, boxAt(P.w + 0.04, P.y1 - P.y0, 0.03, u, P.y0, v, t), [0.09, 0.12, 0.2]); } if (!low) for (const q of [-0.14, 0.14]) bag.box8(m.plain, boxAt(0.03, P.y1 - P.y0, 0.07, x + q * Math.cos(t), P.y0, z - q * Math.sin(t), t), IRON); }
  const T = TURRET; /* (from inside, the night is behind that glass, not the lamp) */ if (!low) for (const [y, a] of T.slits) { const q = T.r * (1 - (0.06 * y) / T.h) - 0.17, x = Math.cos(a) * q, z = Math.sin(a) * q; bag.box8(b.glass, boxAt(0.5, CH, 0.12, T.x + x, y, T.z + z, Math.atan2(x, z)), [1, 1, 1]); }
  for (const s of [-1, 1]) { const a = TAU / 4 + s * 0.44, [x, z] = at(a, R + 0.36), [x0, z0] = at(a, R - 0.05), y = 2.5; bag.geo(m.plain, rod([x0, y + 0.42, z0], [x, y + 0.42, z], 0.022), IRON); bag.geo(m.plain, rod([x0, y + 0.1, z0], [x, y + 0.42, z], 0.016), IRON); bag.box8(b.glass, boxAt(0.15, 0.24, 0.15, x, y, z, a), [1, 1, 1]); bag.geo(m.plain, new THREE.ConeGeometry(0.15, 0.13, 4).rotateY(a).translate(x, y + 0.3, z), IRON); bag.box8(m.plain, boxAt(0.2, 0.03, 0.2, x, y - 0.03, z, a), IRON); }
  // the turret's roof, and on it, for a weathervane, a star with a tail
  bag.geo(m.roof, coneRoof(T.r + 0.3, 3.3, low ? 10 : 18, ROOFS[0], false, low ? 4 : 10).translate(T.x, T.h - 0.16, T.z));
  bag.geo(m.plain, rod([T.x, T.h + 3.2, T.z], [T.x, T.h + 4.35, T.z], 0.028), IRON); { const y = T.h + 4.3, star = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU + TAU / 4, q = k % 2 ? 0.11 : 0.27; star[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } bag.geo(b.gold, new THREE.ExtrudeGeometry(star, { depth: 0.05, bevelEnabled: false, steps: 1 }).translate(0.3, 0, -0.025).rotateY(0.5).translate(T.x, y, T.z)); for (const [q, l] of [[0.1, 0.62], [0, 0.85], [-0.1, 0.6]]) bag.geo(b.gold, new THREE.BoxGeometry(l, 0.035, 0.03).translate(-l / 2 + 0.12, q, 0).rotateY(0.5).translate(T.x, y, T.z)); }
  // the turret's door, inside, shut for good
  { const a = Math.atan2(T.z, T.x), [x, z] = at(a, R - THICK - 0.03), put = framed(bag, m.plain, x, z, Math.atan2(-x, -z)); put(0.92, 1.92, 0.09, 0, 0.04, 0, WOOD); for (const y of [0.4, 1.4]) put(0.8, 0.07, 0.12, 0, y, 0, IRON); put(0.08, 0.12, 0.15, 0.32, 0.98, 0, IRON); }
  // the hammock between its posts, and the bench that looks out
  bag.geo(m.banner, hammock(low)); for (const [i, p] of POSTS.entries()) { bag.geo(m.plain, new THREE.CylinderGeometry(0.075, 0.095, 2.7, 8).translate(p[0], 0.95, p[1]), WOOD); const q = POSTS[1 - i], d = Math.hypot(q[0] - p[0], q[1] - p[1]), e = [p[0] + ((q[0] - p[0]) / d) * 0.4, 1.1, p[1] + ((q[1] - p[1]) / d) * 0.38]; bag.geo(m.plain, rod([p[0], 1.72, p[1]], e, 0.014), [0.75, 0.68, 0.52]); }
  { const put = framed(bag, m.stone, BENCH.x, BENCH.z, 0); put(2.1, 0.13, 0.55, 0, 0.42, 0, stone); for (const s of [-1, 1]) put(0.34, 0.6, 0.46, s * 0.72, -0.18, 0, mul(stone, 0.9)); }
  return bag.build();
}
/** From far off: plain shapes in their colours; its dome by itself (the second child), as that turns. */
function outline(col) {
  const m = castleMats(), bag = new Bag(), top = new Bag(), T = TURRET, g = [0.3, 0.45, 0.37], all = new THREE.Group();
  bag.geo(m.far, new THREE.CylinderGeometry(R, R, H + 0.4, 18).translate(0, H / 2 - 0.2, 0), col); bag.geo(m.far, new THREE.CylinderGeometry(R + 0.14, R + 0.14, RIM, 18).translate(0, H + RIM / 2, 0), mul(col, 1.08));
  for (const A of ARCHES) { const [x, z] = at(A.a, R - 0.15); bag.box8(m.far, boxAt(A.w, A.s + A.w * 0.4, 0.5, x, 0, z, Math.atan2(x, z)), DARK); }
  bag.geo(m.far, new THREE.CylinderGeometry(T.r, T.r, T.h + 0.4, 10).translate(T.x, T.h / 2 - 0.2, T.z), mul(col, 0.97)); bag.geo(m.far, new THREE.ConeGeometry(T.r + 0.35, 3.3, 10).translate(T.x, T.h + 1.65, T.z), ROOFS[0]);
  top.geo(m.far, new THREE.SphereGeometry(DR + 0.04, 18, 7, 0, TAU, 0, TAU / 4), g); rib(top, m.far, -SLIT / 2, SLIT / 2, DR, DR + 0.14, 0.03, BACK, 8, DARK); for (const s of [-1, 1]) rib(top, m.far, s * (SLIT / 2), s * (SLIT / 2 + 0.75), DR, DR + 0.2, 0.03, BACK, 8, mul(g, 1.12));
  all.add(bag.build(), top.build()); all.children[1].position.y = DY; return all;
}
/** What is in your way: the walls but for the arches, the turret, the pier, the shelves, the desk, the posts, the bench ([x, z, r]). */
function blocks() {
  const out = [[TURRET.x, TURRET.z, 1.7], [0, 0, 0.62], [...at(DESK.a, DESK.r), 0.62], ...POSTS.map((p) => [...p, 0.16]), [(POSTS[0][0] + POSTS[1][0]) / 2, (POSTS[0][1] + POSTS[1][1]) / 2, 0.55], [BENCH.x - 0.5, BENCH.z, 0.4], [BENCH.x + 0.5, BENCH.z, 0.4]];
  for (let k = 0; k < 42; k++) { const a = (k / 42) * TAU, r = R - THICK / 2; if (ARCHES.some((A) => Math.abs(gap(a, A.a)) * r < A.w / 2 + 0.34)) continue; out.push([...at(a, r), 0.42]); }
  for (let a = -2.42; a < -0.72; a += 0.13) out.push([...at(a, R - THICK - 0.22), 0.3]);
  return out;
}

/** How high the blanket stands over a sleeper, from the hips to the toes: along the bed, and up (m; measured on the sleeper). */
const DRAPE = [[0.14, 0.44], [0.2, 0.485], [0.28, 0.46], [0.4, 0.415], [0.6, 0.41], [0.71, 0.5], [0.86, 0.525], [0.97, 0.44], [1.06, 0.13]];
/** The blanket of a bed, drawn up over whoever sleeps there: down to the bed at both sides and round the feet, its upper edge turned down. */
function blanket(i) {
  const q = cot(i), n = 12, P = [], C = [], F = [], own = new THREE.Color(COT.over[i]);
  DRAPE.forEach(([z, top], j) => {
    for (let k = 0; k <= n; k++) {
      const s = (k / n) * 2 - 1, on = 1 - smooth(0.42, 1, Math.abs(s)), legs = smooth(0.25, 0.4, z) * (1 - smooth(0.62, 0.7, z)), fold = 0.011 * Math.sin(s * 8 + j * 2.1 + i) + 0.008 * Math.sin(s * 19 - j * 1.3);
      P.push(s * (0.43 + 0.012 * Math.sin(j * 2.3 + i)), 0.1 + (top - 0.1) * on + fold * (0.4 + on) - 0.035 * legs * Math.exp(-((s / 0.16) ** 2)), z + 0.02 * Math.sin(s * 5 + i) * (j < 3 ? 1 : 0));
      const c = j < 3 ? [0.9, 0.87, 0.8] : [own.r, own.g, own.b]; C.push(...c);
    }
  });
  for (let j = 0; j < DRAPE.length - 1; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k, b = a + n + 1; F.push(a, b, a + 1, a + 1, b, b + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(F);
  g = g.toNonIndexed(); { const c = g.attributes.color.array; for (let t = 0; t < c.length; t += 9) for (let v = 3; v < 9; v++) c[t + v] = c[t + (v % 3)]; } // (each face of one colour: the edge of the sheet is a clean line)
  const o = new THREE.Mesh(g.rotateY(q.ry).translate(q.x, 0, q.z), std('#ffffff', { vertexColors: true, side: THREE.DoubleSide })); g.computeVertexNormals(); o.visible = false; o.receiveShadow = true; return o;
}

let now = null;
/** The observatory for its site, made over some frames (world/landmarks.js). */
export function* observatorySteps(s, low) {
  const col = GREY[2], r = mulberry32(80), group = new THREE.Group(), lods = [], put = (obj, form, more = {}) => { group.add(obj); lods.push({ obj, form, x: 0, z: 0, ...more }); return obj; };
  yield; if (!low) { const near = yield* stones(s, col), c = new Bag(); slabs(c, castleMats(), mul(col, 0.5), false, true); near.add(c.build()); put(near, 'near', { hasNear: true }); yield; }
  const bag = new Bag(); slabs(bag, castleMats(), col, low); put(bag.build(), 'mid', { hasNear: !low }); yield; yield* paintAll();
  const room = things(low, r), overs = [0, 1].map(blanket);
  room.add(...overs); put(room, 'notfar'); yield;
  const dome = put(makeDome(low), 'notfar'); yield; const scope = put(makeScope(low), 'notfar'); yield;
  const far = put(outline(mul(col, 0.78)), 'far'); far.visible = false;
  // its light by night, to be seen from home
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffc37a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.position.set(0, DY + 2, 0); glow.scale.setScalar(11); group.add(glow);
  const [dx, dz] = at(DESK.a, DESK.r), lamps = [[dx, 0.98, dz, 1.7], ...[-1, 1].map((k) => { const [x, z] = at(TAU / 4 + k * 0.44, R + 0.36); return [x, 2.62, z, 1.5]; })].map(([x, y, z, k]) => { const o = new THREE.Sprite(glow.material.clone()); o.position.set(x, y, z); o.scale.setScalar(k); group.add(o); return o; }); // (the lamp on the desk, and the two by the door)
  group.userData.lods = lods; now = { group, dome, farDome: far.children[1], scope, glow, lamps, overs, yaw: null, lift: 0.7 };
  return { group, radius: R + 1, height: TURRET.h + 4, blocks: blocks(), seats: [{ x: BENCH.x, z: BENCH.z, rot: 0, top: 0.55 }], lods, low };
}

// ── Where things are, on the plane ─────────────────────────────
/** A spot of its own frame on the plane. */
export const domeSpot = (lx, lz) => { const s = domeSite(), c = Math.cos(s.turn), n = Math.sin(s.turn); return { x: s.x + lx * c + lz * n, z: s.z - lx * n + lz * c }; };
/** How far a spot of the plane is from its middle, and whether it is in the round room. */
const awayFrom = (x, z) => { const s = domeSite(); return Math.hypot(x - s.x, z - s.z); };
export const inDome = (x, z) => awayFrom(x, z) < R - THICK;
/** The cot for features/sleep.js: where you lie and which way (your feet that way), she beside you, where you stand up, and from where you are seen meanwhile. */
function bedOfDome() {
  const s = domeSite(), lie = (i) => { const q = cot(i), p = domeSpot(q.x + Math.sin(q.ry) * 0.87, q.z + Math.cos(q.ry) * 0.87); return { x: p.x, z: p.z, rot: q.ry + s.turn }; }, up = domeSpot(...at(COT.a - 0.06, 2.1)), eye = domeSpot(0.95, 1.05), to = domeSpot(...at(COT.a, 3.5));
  return { ...lie(0), her: lie(1), up: { x: up.x, z: up.z, rot: s.turn + 0.5 }, eye: [eye.x, s.y + 1.25, eye.z], to: [to.x, s.y + 0.95, to.z], tucked: (you, her) => { if (now) [you, her].forEach((on, i) => { now.overs[i].visible = !!on; }); } };
}
const cotNear = (x, z) => { const q = cot(0), p = domeSpot(q.x, q.z); return Math.hypot(x - p.x, z - p.z) < 1.4; };
const hammockAt = () => domeSpot((POSTS[0][0] + POSTS[1][0]) / 2, (POSTS[0][1] + POSTS[1][1]) / 2);
/** The camera keeps out of its walls and its roof (systems/camera.js). */
function walls(x, y, z) {
  const s = domeSite(), dx = x - s.x, dz = z - s.z, d2 = dx * dx + dz * dz; if (d2 > 90) return false; const h = y - s.y, d = Math.sqrt(d2);
  if (h > DY) return Math.abs(Math.hypot(d, h - DY) - DR) < 0.45; if (d < R - THICK - 0.4 || d > R + 0.3 || h < 0) return false;
  const c = Math.cos(s.turn), n = Math.sin(s.turn), a = Math.atan2(dx * n + dz * c, dx * c - dz * n); return !ARCHES.some((A) => Math.abs(gap(a, A.a)) * R < halfAt(A, h + 0.15) - 0.15);
}

export function initObservatory(renderer) {
  setTelescopeRenderer(renderer); cameraWalls.push(walls);
  addShelter((x, z) => (inDome(x, z) ? { wind: 0.85, warm: 5, bed: cotNear(x, z) } : Math.hypot(x - hammockAt().x, z - hammockAt().z) < 1.5 ? { wind: 0.2, warm: 2, bed: true } : null));
  addBed((x, z) => (inDome(x, z) && Math.abs(player.y - domeSite().y) < 2 ? bedOfDome() : null));
  addHaven(() => { const p = domeSpot(1.6, 2.6); return { x: p.x, z: p.z, rot: domeSite().turn, name: 'the old observatory' }; });
  registerAction({ id: 'telescope', key: 'KeyE', keyLabel: 'E', score: () => 60, available: () => awayFrom(player.x, player.z) < 2.7 && Math.abs(player.y - domeSite().y) < 3 && !telescopeOpen(), label: () => 'Look through the telescope', run: () => lookThrough() });
  registerAction({ id: 'keepers-list', key: 'KeyE', keyLabel: 'E', score: () => 61, available: () => { if (telescopeOpen() || !goalDone('scope') || Math.abs(player.y - domeSite().y) > 3) return false; const p = domeSpot(...at(DESK.a, DESK.r)); return Math.hypot(player.x - p.x, player.z - p.z) < 1.3; }, label: () => 'Read the keeper\'s list', run: () => lookThrough(true) }); // (the open book on the desk; before you have looked through the telescope that comes first)
  let trodden = null; // (no grass and no flowers in the room, and little by its walls)
  hooks.frame.push((dt) => {
    if (!trodden || trodden.x !== domeSite().x || trodden.z !== domeSite().z) treadGrass([trodden = { x: domeSite().x, z: domeSite().z, r: R + 0.6 }], 'dome');
    tendTelescope(dt); const V = now, s = domeSite(), far = Math.hypot(camera.position.x - s.x, camera.position.z - s.z); dry.set(s.x, s.z, far < 90 ? R - THICK / 2 : 0, s.y + DY + DR); // (no rain or snow falls in the round room)
    if (!V || !V.group.parent || !V.group.visible) return;
    const up = doom.on && doom.dir.y > 0.02, D = doom.dir;
    // it turns after the rock while that is up, and waits for it where it will come up
    const yaw = Math.atan2(D.x, D.z) - s.turn, lift = up ? Math.max(LOWEST, Math.asin(D.y)) : 0.62; if (V.yaw === null) { V.yaw = yaw; V.lift = lift; }
    V.yaw += Math.max(-0.12 * dt, Math.min(0.12 * dt, angDiff(V.yaw, yaw))); V.lift = damp(V.lift, lift, 0.4, dt);
    V.dome.rotation.y = V.farDome.rotation.y = V.scope.rotation.y = V.yaw; V.scope.userData.tube.rotation.x = -V.lift;
    const M = mats(), eve = cur.eve; M.night.emissiveIntensity = 0.05 + 0.3 * eve; V.glow.material.opacity = 0.5 * eve * Math.min(1, Math.max(0, (far - 25) / 60)); V.glow.scale.setScalar(9 + Math.min(16, far * 0.018)); for (const o of V.lamps) { o.material.opacity = 0.55 * eve; o.visible = eve > 0.02 && far < 120; }
  });
}
