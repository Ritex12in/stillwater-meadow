// What you came to this planet in (features/landed.js): the top of the rocket with its cabin and the round window. It stands where it came down, on the
// black bowl of its heat shield, burned about the foot by the air it fell through, the hatch open and a step let down before it, in a ring of earth it threw
// up, on scorched ground. Its parachute is open over it on the way down and lies in the grass afterwards.
//
// It is the rocket's own shape (world/rocketmodel.js) from the cabin up, with a doorway cut into its side; the rest is made with the same kit. In metres:
// y = 0 is the ground in the middle, the hatch looks toward +z and the window toward +x.
import * as THREE from 'three';
import { RocketModel, Kit, packed, girth, rocketMat, farGeo } from './rocketmodel.js';
import { TAU, clamp, lerp, smooth, hash, mulberry32 } from '../core/math.js';

/** Where the ship's own heights lie here (the cabin's floor is at 17.6 on the rocket), and the measures others need: how wide it stands, the floor's height, the foot of its step, its nose. */
const DOWN = 16.9, SIDE = -Math.PI / 2;
export const CAPSULE = { r: 2.2, floor: 0.7, sill: 2.05, foot: 2.95, nose: 8.45 };
/** How wide it is at a height over the ground. */
export const wideAt = (y) => (y < 0.6 ? CAPSULE.r : girth(y + DOWN));
const CREAM = ['#f5ecda', '#f1e6d1', '#ece0ca'], COPPER = '#bd6838', COPPER2 = '#a9572c', BRASS = '#d9aa48', IRON = '#3b434b', TILE = ['#2b2732', '#332d3c', '#231f29', '#3a3345'], WOOD = ['#a37c52', '#b58d60', '#8f6a45'], ROPE = '#d2b886';
const EARTH = ['#2b211b', '#3b2c22', '#54402f', '#6b5440', '#5a4736', '#463a2d'];
const at = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];

// ───────────── its shell ─────────────
/** Several geometries of the rocket's kind as one: each `[geometry, matrix or null, keep(x, y, z) or null]`, a triangle kept by its middle. */
function joined(list) {
  const P = [], N = [], C = [], F = [], v = new THREE.Vector3();
  for (const [g, m, keep] of list) {
    const A = g.attributes, p = A.position, n = A.normal, turn = m && new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < p.count; i += 3) {
      if (keep && !keep((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3)) continue;
      for (let k = i; k < i + 3; k++) {
        v.set(p.getX(k), p.getY(k), p.getZ(k)); if (m) v.applyMatrix4(m); P.push(v.x, v.y, v.z); v.set(n.getX(k), n.getY(k), n.getZ(k)); if (turn) v.applyMatrix3(turn).normalize(); N.push(v.x * 127, v.y * 127, v.z * 127, 0);
        for (let e = 0; e < 4; e++) { C.push(A.color.array[k * 4 + e]); F.push(A.own.array[k * 4 + e]); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(N, Math.round), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(C), 4, true)); g.setAttribute('own', new THREE.BufferAttribute(Uint8Array.from(F), 4, true)); g.computeBoundingSphere(); return g;
}
/** The air it fell through has burned it: black at the foot, in tongues that reach up its side, more on the one side than on the other. */
function burn(g) {
  const p = g.attributes.position, c = g.attributes.color.array, f = g.attributes.own.array;
  for (let i = 0; i < p.count; i++) {
    if (f[i * 4 + 1] > 40) continue; // (glass, lamps and faces are clean)
    const a = Math.atan2(p.getX(i), p.getZ(i)), tongue = 0.5 + 0.28 * Math.sin(a * 5 + 1.3) + 0.22 * Math.sin(a * 11 + 0.4), k = 0.84 * smooth(18.1 + 1.9 * tongue + 0.7 * Math.sin(a - 1.1), 17.15, p.getY(i)) + 0.05;
    c[i * 4] += (44 - c[i * 4]) * k; c[i * 4 + 1] += (36 - c[i * 4 + 1]) * k; c[i * 4 + 2] += (33 - c[i * 4 + 2]) * k; if (k > 0.3) { f[i * 4] *= 1 - k * 0.8; f[i * 4 + 3] *= 1 - k * 0.8; }
  }
  return g;
}
function shell(low) {
  const m = new RocketModel(), w = TAU / (low ? 16 : 24), half = (low ? 0.5 : 1.5) * w, hw = low ? 0.37 : 0.46; m.set({ done: ['cabin', 'guidance'], low, lie: () => 0, plan: false });
  const S = new Kit(low, 733); S.on('ship');
  // the wall beside and over the doorway, where the closed hatch was, and the frame about it
  if (!low) { const d = Math.asin(hw / girth(18.4)); S.use('paint'); for (const s of [-1, 1]) S.plate(SIDE + (s < 0 ? -half : d), SIDE + (s < 0 ? -d : half), 17.5, 19.85, CREAM[1], { nx: 1, ny: 2 }); S.plate(SIDE - d, SIDE + d, 19.38, 19.85, CREAM[0], { nx: 2 }); } else S.use('paint').plate(SIDE - half, SIDE + half, 19.38, 19.85, CREAM[0], { nx: 1 });
  // soot in tongues up its side, a paler one behind each, but for the doorway and the window
  { const R = mulberry32(64), N = low ? 15 : 30; S.use('dull'); for (let i = 0; i < N * 2; i++) { const pale = i < N, a = ((i % N + R() * 0.7) / N) * TAU, gone = (b, c) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < c, w = (0.5 + R() * 0.5) * (pale ? 0.17 : 0.13), h = (pale ? 1.1 : 0.65) + R() ** 2 * (pale ? 1.5 : 1.0), out = pale ? 0.007 : 0.013, lean = (R() - 0.5) * 0.12, top = gone(0, 0.62) ? Math.min(h, 0.62) : h; if (gone(SIDE, half + 0.06)) continue; const p = (e, k) => at(a + e + lean * k * k, girth(17.5 + top * k) + out, 17.5 + top * k), L = []; for (let k = 0; k < 3; k++) { const u = k / 3, v = (k + 1) / 3, r = w * (1 - u ** 1.6), s = w * (1 - v ** 1.6); L.push([p(-r, u), p(r, u), p(s, v), p(-s, v)]); } S.faces(L, pale ? '#94887a' : '#3a322d', { jit: 0.06 }); } }
  S.within(at(SIDE, girth(18.55) - 0.05, 18.5), [-0.13, SIDE, 0], 1, () => {
    S.use('copper'); for (const s of [-1, 1]) S.box(0.1, 1.92, 0.36, s < 0 ? COPPER : COPPER2, [s * (hw + 0.05), 0, 0], undefined, { foot: false }); S.box(hw * 2 + 0.3, 0.12, 0.4, COPPER, [0, 0.95, 0], undefined, { foot: false }); S.use('steel').box(hw * 2 + 0.2, 0.1, 0.46, IRON, [0, -0.93, 0.04], undefined, { foot: false });
    if (!low) { S.use('brass'); for (const s of [-1, 1]) for (const y of [-0.7, -0.35, 0, 0.35, 0.7]) S.box(0.045, 0.045, 0.03, BRASS, [s * (hw + 0.05), y, 0.185], undefined, { foot: false }); }
  });
  // the bowl of its heat shield, in tiles
  S.use('tile'); const n = low ? 12 : 24, rows = [[2.19, 17.5], [2.15, 17.2], [1.9, 16.92], [1.35, 16.7], [0.6, 16.56], [0.01, 16.53]], R = mulberry32(51);
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const [r0, y0] = rows[j], [r1, y1] = rows[j + 1], a = ((i + (j % 2) * 0.5) / n) * TAU, b = a + TAU / n; S.faces([[at(a, r1, y1), at(b, r1, y1), at(b, r0, y0), at(a, r0, y0)]], TILE[Math.floor(R() * 4)], { jit: 0.1 }); }
  // inside: a lamp over the seats, a chest and two blankets by the far wall
  S.use('lamp').ball(0.11, low ? 0 : 1, '#ffcf8a', [0, 20.55, 0], 1, undefined, { foot: false, jit: 0 }); S.use('dull').box(0.5, 0.42, 0.8, WOOD[0], [1.25, 17.82, 0.1], [0, 0.1, 0], { foot: false }); S.box(0.44, 0.13, 0.62, '#b85c4a', [1.25, 18.1, 0.12], [0, 0.2, 0], { foot: false }); S.box(0.4, 0.12, 0.56, '#5f8fa8', [1.24, 18.22, 0.1], [0, 0.05, 0], { foot: false });
  const hatch = (x, y, z) => { let a = Math.atan2(x, z) - SIDE; a -= Math.round(a / TAU) * TAU; return !(Math.abs(a) < half + 0.02 && y > 17.45 && y < 19.88 && Math.hypot(x, z) > 1.45); }, list = [];
  for (const q of m.meshes) { if (q.name === 'ship' || q.name === 'inner') list.push([q.geometry, null, hatch]); if (q.name === 'dish') list.push([q.geometry, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.35, 1.05, 0)).setPosition(m.nodes.dish.position), null]); }
  for (const k in S.parts) if (S.parts[k].p.length) list.push([packed(S.parts[k]), null, null]);
  const g = burn(joined(list)); m.dispose(); return { g, hw };
}
/** The hatch by itself, about its hinge: closed it lies toward +x. */
function hatchGeo(low, hw) {
  const S = new Kit(low, 734), w = hw * 2 + 0.12, x = hw + 0.05; S.on('door'); S.use('copper').box(w, 1.86, 0.08, COPPER, [x, 0, 0], undefined, { foot: false }); S.use('paint').box(w - 0.2, 1.66, 0.14, '#ded2bd', [x, 0, 0], undefined, { foot: false });
  S.use('brass'); for (const z of low ? [0.12] : [0.12, -0.12]) { S.add(new THREE.TorusGeometry(0.17, 0.028, 4, low ? 8 : 14), BRASS, [x, 0.05, z], undefined, 1, { foot: false }); for (const a of [0, 1.05, 2.1]) S.stick([x + Math.cos(a) * 0.17, 0.05 + Math.sin(a) * 0.17, z], [x - Math.cos(a) * 0.17, 0.05 - Math.sin(a) * 0.17, z], 0.015, 0.015, 3, BRASS, { foot: false }); }
  for (const y of [-0.6, 0.6]) S.use('copper').box(0.14, 0.2, 0.16, COPPER2, [0, y, -0.02], undefined, { foot: false }); return packed(S.parts.door);
}
/** The step let down before the hatch, about its upper edge. */
function stepGeo(low) {
  const S = new Kit(low, 735), y = -CAPSULE.floor + 0.06, z = CAPSULE.foot - CAPSULE.sill - 0.1; S.on('step').use('steel'); for (const s of [-0.36, 0.36]) S.stick([s, 0, 0], [s, y, z], 0.03, 0.03, 4, IRON, { foot: false }); S.use('dull'); [0.3, 0.64, 0.95].forEach((k, i) => S.box(0.74, 0.045, 0.2, WOOD[i], [0, y * k, z * k], undefined, { foot: false })); return packed(S.parts.step);
}
/** The earth it threw up, as the ground lies (`lie(x, z)`: its height above the middle), lower before the hatch; with clods and a few stones. */
function earthGeo(low, lie) {
  const S = new Kit(low, 736), n = low ? 18 : 34, R = mulberry32(93), bump = Array.from({ length: n }, () => R()), rings = [[1.5, -0.12], [2.02, 0.1], [2.34, 0.34], [2.66, 0.26], [3.06, 0.1], [3.6, -0.05]]; S.on('ground').use('dull');
  const spot = (i, j) => { const k = i % n, a = (k / n) * TAU, q = (bump[k] + bump[(k + 1) % n] + bump[(k + n - 1) % n]) / 1.5 - 1, open = smooth(0.62, 0.22, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))), r = rings[j][0] * (1 + q * 0.09 * j / 5), y = rings[j][1] * (rings[j][1] > 0 ? (1 + q * 0.8) * (1 - 0.86 * open) : 1), x = Math.sin(a) * r, z = Math.cos(a) * r; return [x, lie(x, z) + y, z]; };
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) S.faces([[spot(i, j + 1), spot(i + 1, j + 1), spot(i + 1, j), spot(i, j)]], EARTH[Math.min(5, j + (R() < 0.3 ? 1 : 0))], { jit: 0.16 });
  for (let k = 0; k < (low ? 10 : 26); k++) { const a = R() * TAU, r = 2.6 + R() ** 1.5 * 2.6, s = 0.08 + R() ** 2 * 0.24; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.3) continue; const x = Math.sin(a) * r, z = Math.cos(a) * r; S.stone(s * 1.6, s, s * 1.4, EARTH[Math.floor(R() * 4) + 1], [x, lie(x, z) + s * 0.2, z], [R(), R() * 6, 0], 0); }
  return packed(S.parts.ground);
}
/** Blackened ground about it, in rays: laid on the land, clear at its edge. (17.3 dots of it are a metre; the thrown-up earth ends at 62.) */
let burnt = null;
function burntMat() {
  if (burnt) return burnt; const k = document.createElement('canvas'); k.width = k.height = 256; const g = k.getContext('2d'), R = mulberry32(28); g.translate(128, 128);
  const soot = g.createRadialGradient(0, 0, 50, 0, 0, 101); soot.addColorStop(0, 'rgba(23,17,13,0.96)'); soot.addColorStop(0.4, 'rgba(29,22,16,0.88)'); soot.addColorStop(0.72, 'rgba(41,31,21,0.5)'); soot.addColorStop(1, 'rgba(52,40,26,0)'); g.fillStyle = soot; g.fillRect(-128, -128, 256, 256);
  for (let i = 0; i < 40; i++) { const a = ((i + R() * 0.8) / 40) * TAU, l = 82 + R() ** 1.5 * 45, w = 3 + R() * 7, q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0.5, `rgba(27,20,15,${0.5 + R() * 0.35})`); q.addColorStop(1, 'rgba(48,38,26,0)'); g.save(); g.rotate(a); g.fillStyle = q; g.beginPath(); g.moveTo(24, -w); g.lineTo(l, -w * 0.3); g.lineTo(l, w * 0.3); g.lineTo(24, w); g.fill(); g.restore(); }
  burnt = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }); return burnt;
}
function burntGeo(lie, w = 7.4, N = 14) {
  const P = [], U = [], I = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i / N - 0.5) * 2 * w, z = (j / N - 0.5) * 2 * w; P.push(x, lie(x, z) + 0.06, z); U.push(i / N, j / N); if (i < N && j < N) { const a = j * (N + 1) + i; I.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ───────────── its parachute ─────────────
/** The parachute: open over it (`lay(0)`), sinking aside, lying on the ground (`lay(1)`); its lines lead to the nose. `side`: which way from the capsule it comes to lie (as an angle from +z toward +x), and how far. */
export class Parachute {
  constructor(low, lie, side, far = 8.6) {
    this.C = low ? 20 : 32; this.M = low ? 5 : 8; this.lie = lie; this.sag = low ? 3 : 6; const C = this.C, M = this.M, open = (this.open = []), down = (this.down = []), wait = (this.wait = []), d = [Math.sin(side), Math.cos(side)], e = [d[1], -d[0]], mid = [d[0] * far, d[1] * far];
    for (let i = 0; i < C; i++) for (let j = 0; j <= M; j++) {
      const a = (i / C) * TAU, t = j / M, seam = i % 2 === 0, th = lerp(0.15, 1.74, t), r = 5.3 * Math.sin(th) * (seam ? 1 : 1.05); open.push([Math.sin(a) * r, 16.4 + 4.2 * Math.cos(th) + (seam ? 0 : 0.42 * t ** 5), Math.cos(a) * r]);
      // lying: a wide crumpled heap, each strip of cloth between two seams a fold of its own, a little air still caught in the middle
      const h = hash(i * 7 + 3, 11), q = 0.1 + 0.9 * t, u = Math.cos(a) * q * (4.6 + 1.2 * h), v = Math.sin(a) * q * (3.5 + 1.1 * hash(i * 5, 29)), x = mid[0] + d[0] * u + e[0] * v, z = mid[1] + d[1] * u + e[1] * v;
      const fold = seam ? 0.05 : 0.1 + (0.16 + 0.5 * hash(i, 3)) * Math.sin(Math.PI * clamp(0.12 + t * 0.86, 0, 1)) * (0.7 + 0.6 * hash(i * 3 + j, 17)), air = 0.75 * Math.exp(-((u - 0.7) ** 2 + (v + 0.5) ** 2) / 2.2); down.push([x, lie(x, z) + fold + air * (seam ? 0.8 : 1.1), z]); wait.push(0.2 * (1 - t) ** 1.3 + 0.13 * (0.5 - 0.5 * Math.cos(a - side)));
    }
    this.lines = Array.from({ length: low ? 5 : 8 }, (_, k) => Math.round((k * C) / (low ? 5 : 8) / 2) * 2 % C); this.now = open.map((p) => p.slice());
    const tris = C * M * 4 + this.lines.length * this.sag * 6, n = tris * 3, col = new Uint8Array(n * 4), own = new Uint8Array(n * 4), c = new THREE.Color(); this.p = new Float32Array(n * 3); this.n = new Float32Array(n * 3); let o = 0; const paint = (hex, m, k) => { c.set(hex).multiplyScalar(k); for (let i = 0; i < m; i++, o += 4) { col[o] = Math.min(255, c.r * 255); col[o + 1] = Math.min(255, c.g * 255); col[o + 2] = Math.min(255, c.b * 255); col[o + 3] = 255; } };
    for (let i = 0; i < C; i++) for (let j = 0; j < M; j++) { const strip = Math.floor(i / 2) % 2, band = j === M - 2, hex = (strip ? !band : band) ? '#cf6a38' : '#f5ecda'; paint(hex, 6, 0.97 + 0.06 * hash(i, j)); paint(hex, 6, 0.8 + 0.05 * hash(i, j)); } paint(ROPE, n - o / 4, 1);
    const g = (this.geo = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('own', new THREE.BufferAttribute(own, 4, true));
    this.mesh = new THREE.Mesh(g, rocketMat()); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.name = 'parachute'; this.k = -1;
  }
  /** How far it has come down: 0 (open over the capsule) .. 1 (lying on the ground). */
  lay(k) {
    if (k === this.k) return; this.k = k; const { C, M, open, down, wait, now, p, n } = this; let o = 0;
    now.forEach((v, i) => { const s = clamp((k - wait[i]) / 0.66, 0, 1), a = open[i], b = down[i], over = smooth(0, 1, s), fall = s * s * (1.9 - 0.9 * s); v[0] = lerp(a[0], b[0], over) + (i % 2 ? 0.35 : -0.35) * Math.sin(i * 1.7 + k * 6) * Math.sin(s * Math.PI); v[2] = lerp(a[2], b[2], over) + 0.35 * Math.cos(i * 2.3 + k * 5) * Math.sin(s * Math.PI); v[1] = Math.max(lerp(a[1], b[1], fall), k > 0 ? this.lie(v[0], v[2]) + 0.03 : -9); });
    const tri = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; for (const q of [a, b, c]) { p[o] = q[0]; p[o + 1] = q[1]; p[o + 2] = q[2]; n[o] = x; n[o + 1] = y; n[o + 2] = z; o += 3; } };
    for (let i = 0; i < C; i++) for (let j = 0; j < M; j++) { const a = now[i * (M + 1) + j], b = now[((i + 1) % C) * (M + 1) + j], c = now[((i + 1) % C) * (M + 1) + j + 1], d = now[i * (M + 1) + j + 1]; tri(a, d, c); tri(a, c, b); tri(a, c, d); tri(a, b, c); }
    const top = [0, CAPSULE.nose - 0.1, 0], r = 0.022, N = this.sag, slack = 2.6 * smooth(0.1, 0.8, k); for (const i of this.lines) { const e = now[i * (M + 1) + M], at3 = (u) => { const x = lerp(top[0], e[0], u), z = lerp(top[2], e[2], u), y = lerp(top[1], e[1], u) - slack * 4 * u * (1 - u); return [x, k > 0 ? Math.max(y, this.lie(x, z) + 0.05) : y, z]; }; for (let s = 0; s < N; s++) { const a = at3(s / N), b = at3((s + 1) / N), off = [[r, 0, 0], [-r * 0.5, 0, r * 0.87], [-r * 0.5, 0, -r * 0.87]], q = (v, f) => [v[0] + f[0], v[1] + (slack ? Math.abs(f[2]) * 0.8 : 0), v[2] + f[2]]; for (let f = 0; f < 3; f++) { const A = off[f], B = off[(f + 1) % 3]; tri(q(a, A), q(a, B), q(b, B)); tri(q(a, A), q(b, B), q(b, A)); } } }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true; this.geo.computeBoundingSphere();
  }
  dispose() { this.geo.dispose(); }
}

// ───────────── all of it ─────────────
/** The capsule, its nodes to be moved: `g` holds all of it; `ship` leans and comes down, `door` turns open about its hinge (`open(k)`: 0 shut .. 1), `step` is let down with it; `earth` and `burnt` are the ground's. `side`: where its parachute lies. */
export class CapsuleModel {
  constructor(low, lie, side, far) {
    const mat = rocketMat(), G = () => new THREE.Group(), mesh = (g, m = mat) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; return q; }; this.g = G(); this.g.name = 'capsule'; this.ship = G(); this.g.add(this.ship); this.low = low;
    const { g, hw } = shell(low), body = G(); body.rotation.y = Math.PI / 2; body.position.y = -DOWN; body.add(mesh(g)); this.ship.add(body); // (the rocket's hatch is on the side of its tower)
    const hinge = G(); hinge.position.set(...at(SIDE, girth(18.55) - 0.05, 18.5)); hinge.rotation.set(-0.13, SIDE, 0, 'YXZ'); this.door = G(); this.door.position.set(-(hw + 0.07), 0, 0.2); this.door.add(mesh(hatchGeo(low, hw))); hinge.add(this.door); body.add(hinge);
    this.step = G(); this.step.position.set(0, CAPSULE.floor - 0.04, CAPSULE.sill + 0.04); this.step.add(mesh(stepGeo(low))); this.ship.add(this.step);
    this.earth = mesh(earthGeo(low, lie)); this.earth.castShadow = false; this.burnt = new THREE.Mesh(burntGeo(lie, 7.4, low ? 9 : 14), burntMat()); this.burnt.renderOrder = 1; this.burnt.receiveShadow = true; this.g.add(this.earth, this.burnt); this.chute = new Parachute(low, lie, side, far); this.g.add(this.chute.mesh); this.open(1);
  }
  open(k) { this.door.rotation.y = -2.05 * k; this.step.rotation.x = lerp(-2.5, 0, smooth(0.35, 1, k)); this.step.visible = k > 0.3; }
  get tris() { let n = 0; this.g.traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return Math.round(n); }
  dispose() { this.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
}
/** Its plain form, for far off. */
export const farCapsule = () => farGeo(['cabin', 'guidance']).translate(0, -DOWN, 0).rotateY(Math.PI / 2);
