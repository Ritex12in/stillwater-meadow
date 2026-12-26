// How the workshop looks (docs/around-the-world.md, "What you make"; features/workshop.js says what each station does): a
// workbench, a furnace, a chest, a machine shop, a still, a laboratory, a windmill, a water wheel and a splitter, and what is
// made at them lying there to be fetched. All made here in code, coloured corner by corner and flat-shaded with the shape kit of
// the small things in the wild (world/curioshapes.js), to the size of someone a metre and twenty tall. In metres, on y = 0, the
// front toward +z; what stands on stones or a foot reaches down into the ground, so that it stands on a slope as well.
//
// Each is `{ make(low), show(view, dt, t, s) }`. What moves or glows is a mesh of its own with a name; the rest is one mesh.
// `s` is how it stands with the station just now: work (0 idle .. 1 at work, eased), out (what lies there, `{ id: how many }`),
// power (0..1), night and day (0..1), wind `{ v, x, z }`, into (the turn that faces the wind), rot (its own turn), open (a
// chest's lid), tintOf(id) (the colour of an item that has no little model).
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { TAU, clamp, lerp, smooth, hash } from '../core/math.js';
import { std, weatherize, glowTex } from '../core/materials.js';
import { Shape } from './curioshapes.js';

const WOOD = '#a37c52', PALE = '#c09868', DARK = '#6b4a30', CUT = '#dfbd8c', STONE = '#a19d92', DARK_STONE = '#7f7c74', MOSSY = '#8d9079', CLAY = '#b8704a', BRICK = '#b45a3c', BRICK2 = '#c46d49', BRICK3 = '#9c4b33';
const IRON = '#565a62', STEEL = '#98a2ac', BRIGHT = '#c3ccd4', COPPER = '#cf7a45', COPPER2 = '#b5653a', BRASS = '#d9aa48', RED = '#c0483a', CREAM = '#f3e8d2', TEAL = '#3f8a8c', BLUE = '#5b9bd0', CORAL = '#ef8d78', SOOT = '#2b2624', LEATHER = '#8a5a3c', ROPE = '#d2b886';
const BOARDS = [WOOD, PALE, '#ad8559'], BRICKS = [BRICK, BRICK2, BRICK3], ROCKS = [STONE, STONE, DARK_STONE, MOSSY, '#b0a898'], flat = { foot: false };

let mat = null;
/** The one material of all that stands still or turns: its colours are in its corners; the rain wets it and snow lies on top. */
const solid = () => mat || (mat = weatherize(std('#ffffff', { vertexColors: true }), 'std'));
const glows = new Map();
/** What gives light of its own: `userData.own`, so each copy is as bright as its own station makes it; `cold`: its colour while it does not. */
const lamp = (geo, name, colour, cold = '#4a423a') => { let m = glows.get(colour); if (!m) glows.set(colour, (m = new THREE.MeshStandardMaterial({ color: cold, emissive: colour, emissiveIntensity: 0, roughness: 0.6, flatShading: true }))); const q = new THREE.Mesh(geo, m); q.name = name; q.userData.own = true; return q; };
const mesh = (geo, name = '', cast = true) => { const m = new THREE.Mesh(geo, solid()); m.name = name; m.castShadow = cast; m.receiveShadow = true; return m; };
/** Build a shape with the kit: `fn(S)` puts the solids in. */
const shape = (low, seed, fn) => { const S = new Shape(low, seed); fn(S); return S.build().still; };
const group = (...parts) => { const g = new THREE.Group(); g.add(...parts.filter(Boolean)); return g; };
const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const one = (S, list) => list[Math.floor(S.R() * list.length)];

// ───────────── things used by several ─────────────
/** A course of stones or bricks round a middle: `n` of them, radius `r`, each `h` high and `d` deep; `skip(angle)` leaves some out (a mouth; the angle is a turn from the front). */
function course(S, n, r, y, h, d, colours, shift = 0, skip = null, rough = 0.06) {
  const w = (TAU * r) / n;
  for (let i = 0; i < n; i++) {
    const a = ((i + shift) / n) * TAU; if (skip && skip(Math.atan2(Math.cos(a), Math.sin(a)))) continue;
    S.box(w * S.r(0.9, 1.0), h * S.r(0.93, 1.0), d * S.r(0.9, 1.12), one(S, colours), [Math.cos(a) * r, y + h / 2, Math.sin(a) * r], [S.r(-rough, rough), -a + Math.PI / 2 + S.r(-rough, rough), S.r(-rough, rough) * 0.6]);
  }
}
/** Split wood stacked with its cut ends toward +z, `cols` wide and `rows` high. */
function logs(S, at, cols, rows, len, r = 0.075) {
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols - (j % 2); i++) {
    const x = at[0] + (i + (j % 2) * 0.5) * r * 2.05, y = at[1] + r + j * r * 1.75, l = len * S.r(0.9, 1.05);
    S.add(new THREE.CylinderGeometry(r, r, l, S.low ? 5 : 6).rotateX(Math.PI / 2), j % 2 ? '#7a5c40' : '#85664a', [x, y, at[2]], [0, S.r(-0.04, 0.04), S.r(0, 1)]);
    S.add(new THREE.CircleGeometry(r * 0.82, S.low ? 5 : 6), CUT, [x, y, at[2] + l / 2 + 0.006], undefined, 1, { jit: 0 });
  }
}
/** A heap of lumps. */
function heap(S, at, r, h, colours, n = 9) {
  S.stone(r * 2, h * 1.5, r * 2, colours[0], [at[0], at[1] + h * 0.2, at[2]], [0, S.r(0, 3), 0], 0);
  for (let k = 0; k < (S.low ? 3 : n); k++) { const a = k * 2.4, d = r * Math.sqrt((k + 0.5) / n), s = S.r(0.09, 0.15); S.stone(s * 1.2, s, s, colours[k % colours.length], [at[0] + Math.cos(a) * d, at[1] + h * (1 - (d / r) * 0.8), at[2] + Math.sin(a) * d], [k, k * 2, 0], 0); }
}
/** A cog wheel in the x-y plane, `n` teeth, its middle at `at`. */
function cog(S, r, n, thick, colour, at, turn) {
  S.within(at, turn, 1, () => {
    S.add(new THREE.CylinderGeometry(r, r, thick, S.low ? 8 : Math.max(10, n)).rotateX(Math.PI / 2), colour, undefined, undefined, 1, flat);
    const m = S.low ? Math.ceil(n / 2) : n; for (let i = 0; i < m; i++) { const a = (i / m) * TAU; S.box(r * (S.low ? 0.6 : 0.36), r * 0.34, thick * 0.96, colour, [Math.cos(a) * r * 1.06, Math.sin(a) * r * 1.06, 0], [0, 0, a + Math.PI / 2], flat); }
    S.add(new THREE.CylinderGeometry(r * 0.3, r * 0.3, thick * 1.5, 7).rotateX(Math.PI / 2), SOOT, undefined, undefined, 1, { foot: false, jit: 0 });
  });
}
/** A pipe through some points. */
const pipe = (S, pts, r, colour, n = S.low ? 4 : 7) => { for (let i = 0; i < pts.length - 1; i++) { S.stick(pts[i], pts[i + 1], r, r, n, colour, { foot: false, open: true }); if (i && !S.low) S.ball(r * 1.04, 0, colour, pts[i], 1, undefined, flat); } };
/** Points on a bow from `a` to `b` that rises `up` in the middle. */
const bow = (a, b, up, n) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + up * Math.sin(u * Math.PI), lerp(a[2], b[2], u)]; });
/** A barrel standing on its end. */
function barrel(S, r, h, at, colour = WOOD) {
  S.turned([[r * 0.84, 0], [r, h * 0.3], [r, h * 0.7], [r * 0.84, h], [r * 0.7, h], [r * 0.7, h * 0.94], [0, h * 0.94]], S.low ? 7 : 12, colour, at);
  for (const y of S.low ? [0.5] : [0.16, 0.84]) S.turned([[r * 0.97, -h * 0.045], [r * 1.025, -h * 0.045], [r * 1.025, h * 0.045], [r * 0.97, h * 0.045]], S.low ? 7 : 12, IRON, [at[0], at[1] + h * y, at[2]], undefined, 1, flat);
}
/** Feet of flat stones for something to stand on, reaching into the ground. */
const feet = (S, spots, w = 0.2, deep = 0.42) => { for (const [x, z] of spots) S.box(w * S.r(0.95, 1.15), deep, w * S.r(0.95, 1.15), S.R() < 0.4 ? DARK_STONE : STONE, [x, -deep / 2 + 0.05, z], [0, S.r(-0.4, 0.4), 0], flat); };

/** Ground made level within the corners `pts` [x, z]: a dry wall round it that reaches `deep` down, trodden earth on top. On the flat none of it is seen (unless its top is given higher: then it is a plinth); on a slope it holds up the lower side, so that what lies about a station lies on something there too. */
function terrace(S, pts, deep = 0.8, long = 0.44, top = -0.03, earth = '#8b7b64') {
  const rows = S.low ? 1 : 2, h = (deep + top) / rows, len = S.low ? long * 2 : long;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / len)), t = -Math.atan2(dz, dx);
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const u = (k + 0.5 + (j ? 0.18 : -0.12)) / n; S.box((L / n) * S.r(0.93, 1.03), h * S.r(0.94, 0.99), 0.2 * S.r(0.9, 1.25), one(S, ROCKS), [a[0] + dx * u, top - h * (j + 0.5), a[1] + dz * u], [S.r(-0.04, 0.04), t + S.r(-0.05, 0.05), S.r(-0.02, 0.02)], flat); }
  });
  S.add(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), earth, [0, top, 0], undefined, 1, { foot: false, jit: 0 });
}

// ───────────── what is made, lying there ─────────────
const bars = (c, c2) => (S) => { for (const [x, y, z, a] of S.low ? [[0, 0.05, 0, 0]] : [[-0.09, 0.035, 0, 0.05], [0.09, 0.035, 0.01, -0.04], [0, 0.105, 0, 0.12]]) S.add(new THREE.CylinderGeometry(0.052, 0.075, 0.34, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2), y > 0.08 ? c2 : c, [x, y, z], [0, a, 0], [1.1, 0.9, 1], flat); };
const flask = (c) => (S) => { S.turned([[0.07, 0], [0.075, 0.03], [0.075, 0.27], [0.045, 0.33], [0.024, 0.35], [0.024, 0.39], [0, 0.39]], S.low ? 6 : 10, c, undefined, undefined, 1, flat); S.box(0.07, 0.02, 0.02, BRASS, [0, 0.4, 0], undefined, flat); };
const sack = (S, tint) => S.turned([[0.1, 0], [0.14, 0.05], [0.13, 0.17], [0.05, 0.24], [0.07, 0.29], [0, 0.28]], S.low ? 6 : 9, (x, y) => (y > 0.2 && y < 0.26 ? ROPE : tint), undefined, undefined, 1, flat);
/** Little models of things, about a hand wide, standing on y = 0; anything without one of its own is a small sack of its colour. */
const GOODS = {
  plank(S) { for (let k = 0; k < (S.low ? 2 : 4); k++) S.box(0.17, 0.035, 0.5, k % 2 ? PALE : CUT, [(k % 2) * 0.05 - 0.02, 0.02 + k * 0.037, 0], [0, S.r(-0.12, 0.12), 0], flat); },
  brick(S) { for (const [x, y, a] of S.low ? [[0, 0.07, 0]] : [[-0.09, 0.04, 0], [0.09, 0.04, 0], [0, 0.115, 1.5]]) S.box(S.low ? 0.32 : 0.15, S.low ? 0.13 : 0.072, 0.28, one(S, BRICKS), [x, y, 0], [0, a + S.r(-0.08, 0.08), 0], flat); },
  rope(S) { for (let k = 0; k < (S.low ? 1 : 3); k++) S.add(new THREE.TorusGeometry(0.12 - k * 0.012, 0.032, S.low ? 3 : 5, S.low ? 7 : 12).rotateX(Math.PI / 2), k % 2 ? ROPE : '#c2a672', [0, 0.032 + k * 0.05, 0], undefined, 1, flat); },
  cloth(S) { S.add(new THREE.CylinderGeometry(0.085, 0.085, 0.44, S.low ? 6 : 10).rotateX(Math.PI / 2), CREAM, [0, 0.085, 0], undefined, 1, flat); S.box(0.15, 0.012, 0.42, '#e4d8bd', [0.1, 0.008, 0], undefined, flat); },
  steel: bars(STEEL, BRIGHT), copperbar: bars(COPPER2, COPPER), titaniumbar: bars('#a9b0bd', '#cdd3dc'),
  aluminium(S) { for (let k = 0; k < (S.low ? 2 : 4); k++) S.box(0.32, 0.014, 0.36, k % 2 ? '#d5dade' : '#e8ecee', [S.r(-0.02, 0.02), 0.01 + k * 0.024, S.r(-0.02, 0.02)], [0, S.r(-0.1, 0.1), 0], flat); },
  glass(S) { for (let k = 0; k < (S.low ? 1 : 3); k++) S.box(0.3, 0.34, 0.014, k % 2 ? '#c9efee' : '#aee0e2', [0, 0.17, -0.05 + k * 0.05], [-0.16, 0, 0], flat); S.box(0.34, 0.03, 0.2, DARK, [0, 0.015, 0], undefined, flat); },
  seal(S) { for (let k = 0; k < (S.low ? 1 : 3); k++) S.add(new THREE.TorusGeometry(0.095, 0.028, S.low ? 3 : 5, S.low ? 7 : 11).rotateX(Math.PI / 2), k % 2 ? '#46464c' : '#35353a', [k * 0.025 - 0.02, 0.028 + k * 0.05, 0], undefined, 1, flat); },
  gear(S) { cog(S, 0.105, 8, 0.045, STEEL, [-0.05, 0.03, 0], [Math.PI / 2, 0, 0]); cog(S, 0.075, 7, 0.045, '#7d858c', [0.09, 0.075, 0.05], [Math.PI / 2 - 0.2, 0, 0.2]); },
  wire(S) { S.add(new THREE.CylinderGeometry(0.085, 0.085, 0.14, S.low ? 7 : 12), COPPER, [0, 0.09, 0], undefined, 1, flat); for (const y of [0.012, 0.168]) S.add(new THREE.CylinderGeometry(0.125, 0.125, 0.024, S.low ? 7 : 12), PALE, [0, y, 0], undefined, 1, flat); },
  circuit(S) { S.box(0.28, 0.022, 0.2, '#3f8a5c', [0, 0.02, 0], [0, 0.2, 0], flat); if (!S.low) for (const [x, z, c] of [[-0.06, -0.03, SOOT], [0.05, 0.03, SOOT], [0.07, -0.05, BRASS], [-0.08, 0.05, '#b9a2f2']]) S.box(0.055, 0.03, 0.045, c, [x, 0.045, z], [0, 0.2, 0], flat); },
  engine(S) { S.box(0.42, 0.24, 0.3, IRON, [0, 0.16, 0], undefined, flat); for (const x of S.low ? [0] : [-0.13, 0, 0.13]) { S.add(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 7), STEEL, [x, 0.36, 0], undefined, 1, flat); S.add(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 6), COPPER, [x, 0.47, 0], undefined, 1, flat); } S.add(new THREE.CylinderGeometry(0.13, 0.13, 0.05, S.low ? 7 : 12).rotateZ(Math.PI / 2), BRIGHT, [0.25, 0.17, 0], undefined, 1, flat); S.box(0.5, 0.05, 0.36, DARK, [0, 0.02, 0], undefined, flat); },
  jetengine(S) { S.add(new THREE.CylinderGeometry(0.16, 0.12, 0.62, S.low ? 7 : 12).rotateX(Math.PI / 2), BRIGHT, [0, 0.22, 0], undefined, 1, flat); S.add(new THREE.CylinderGeometry(0.175, 0.175, 0.08, S.low ? 7 : 12).rotateX(Math.PI / 2), RED, [0, 0.22, 0.29], undefined, 1, flat); S.add(new THREE.ConeGeometry(0.06, 0.12, 7).rotateX(Math.PI / 2), SOOT, [0, 0.22, 0.36], undefined, 1, flat); for (const z of [-0.18, 0.16]) S.box(0.3, 0.09, 0.06, DARK, [0, 0.045, z], undefined, flat); },
  fuel(S) { S.box(0.2, 0.27, 0.13, RED, [0, 0.135, 0], undefined, flat); S.box(0.1, 0.03, 0.03, RED, [-0.02, 0.31, 0], undefined, flat); S.add(new THREE.CylinderGeometry(0.022, 0.028, 0.07, 6), BRASS, [0.07, 0.3, 0], [0, 0, -0.4], 1, flat); if (!S.low) S.box(0.13, 0.13, 0.134, '#a83c30', [0, 0.13, 0], undefined, flat); },
  hydrogen: flask(BLUE), oxygen: flask(CORAL),
};
const BIG = ['engine', 'jetengine'], goodsGeos = new Map();
/** The geometry of what lies at some spots `[[x, y, z, turn], …]`, a kind at each (a taller pile for more than five), or null for none. */
function goodsOn(out, spots, low, tintOf) {
  const ids = Object.keys(out).filter((id) => out[id] > 0).slice(0, spots.length); if (!ids.length) return null;
  const key = spots.map((p) => p.join()).join(';') + '|' + ids.map((id) => id + (out[id] > 5 ? '+' : '')).join() + low; let g = goodsGeos.get(key);
  if (!g) {
    g = shape(low, 77, (S) => ids.forEach((id, i) => { const [x, y, z, a = 0] = spots[i], lay = () => (GOODS[id] ? GOODS[id](S) : sack(S, tintOf ? tintOf(id) : CREAM)); S.within([x, y, z], [0, a, 0], 1, lay); if (out[id] > 5 && !BIG.includes(id)) S.within([x + 0.02, y, z], [0, a + 0.25, 0], [1.02, 1.75, 1.02], lay); }));
    if (goodsGeos.size > 60) { const [k, old] = goodsGeos.entries().next().value; old.dispose(); goodsGeos.delete(k); }
    goodsGeos.set(key, g);
  }
  return g;
}

// ───────────── smoke, fire and sparks ─────────────
// All of them everywhere are two draw calls: soft round pictures that face you, laid anew each frame.
const MOST = 150, Q = new THREE.Matrix4(), RIGHT = new THREE.Vector3(), UP = new THREE.Vector3(), OUT = new THREE.Vector3(), EYE = new THREE.Vector3(), V = new THREE.Vector3();
let smoke = null, light = null;
function pool(glow) {
  const m = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: !glow, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vFade = aFade;'); sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vFade;'); };
  m.customProgramCacheKey = () => 'puffs';
  const q = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, MOST), fade = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
  q.geometry.setAttribute('aFade', fade); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3).fill(1), 3);
  q.count = 0; q.visible = false; q.frustumCulled = false; q.renderOrder = glow ? 6 : 5; q.userData.pooledLandmark = true; scene.add(q);
  return { q, fade, n: 0 };
}
function puff(p, x, y, z, size, a, r, g, b) {
  if (p.n >= MOST || a < 0.004) return; const i = p.n++;
  Q.set(RIGHT.x * size, UP.x * size, OUT.x, x, RIGHT.y * size, UP.y * size, OUT.y, y, RIGHT.z * size, UP.z * size, OUT.z, z, 0, 0, 0, 1);
  p.q.setMatrixAt(i, Q); p.fade.array[i] = a; const c = p.q.instanceColor.array; c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b;
}
/** Before the stations are shown: a new frame, seen through this camera. */
export function beginPuffs(camera) { if (!smoke) { smoke = pool(false); light = pool(true); } const e = camera.matrixWorld.elements; RIGHT.set(e[0], e[1], e[2]); UP.set(e[4], e[5], e[6]); OUT.set(e[8], e[9], e[10]); EYE.set(e[12], e[13], e[14]); smoke.n = light.n = 0; }
/** After them. */
export function endPuffs() { if (!smoke) return; for (const p of [smoke, light]) { const was = p.q.count; p.q.count = p.n; p.q.visible = p.n > 0; if (p.n || was) { p.q.instanceMatrix.needsUpdate = true; p.q.instanceColor.needsUpdate = true; p.fade.needsUpdate = true; } } }
/** A spot of a station's own frame in the world. */
const at = (view, x, y, z) => V.set(x, y, z).applyMatrix4(view.g.matrixWorld);
/** Smoke going up from a spot and away on the wind: `n` puffs, each a little further on its way. `o`: rise (m), size `from` and `to`, how thick (`a`), how pale (`grey`), how fast (`rate`), and how much the fire below lights it by night (`lit`). */
function plume(view, x, y, z, t, s, o) {
  const p = at(view, x, y, z), px = p.x, py = p.y, pz = p.z, n = o.n, rate = o.rate || 0.22, lum = lerp(0.4, 1, s.day) * o.grey;
  for (let k = 0; k < n; k++) {
    const way = t * rate + k / n, i = Math.floor(way), u = way - i, w = hash(i * 7 + k, 3) - 0.5, v = hash(i * 5 + k, 9) - 0.5, blow = u ** 1.5 * (0.5 + s.wind.v * 0.13) * o.rise * 0.6, lit = o.lit ? o.lit * s.night * (1 - smooth(0, 0.45, u)) : 0;
    puff(smoke, px + s.wind.x * blow + w * 0.3 * u, py + o.rise * u * (1.15 - 0.3 * u), pz + s.wind.z * blow + v * 0.3 * u, lerp(o.from, o.to, u), o.a * smooth(0, 0.12, u) * (1 - u) ** 1.2 * s.work, lum + lit, lum + lit * 0.46, lum * 1.02 + lit * 0.14);
  }
}
/** A small fire at a spot, `h` high. */
function flame(view, x, y, z, t, h, k, n = 4) {
  const p = at(view, x, y, z), px = p.x, py = p.y, pz = p.z;
  for (let i = 0; i < n; i++) { const u = (t * 1.5 + i / n) % 1, w = Math.sin(t * 5 + i * 2.6) * 0.1 * h; puff(light, px + w, py + u * h, pz + Math.cos(t * 4.1 + i) * 0.07 * h, h * lerp(0.95, 0.3, u), (1 - u) * 0.85 * k, 1, lerp(0.72, 0.36, u), lerp(0.28, 0.06, u)); }
}
/** A soft light about a spot, drawn a little nearer to you than it is, so that it is not cut by what stands about it. `front`: it shines out of a mouth, toward the station's front only. */
function halo(view, x, y, z, size, a, r, g, b, front = false) {
  const p = at(view, x, y, z), far = Math.hypot(EYE.x - p.x, EYE.y - p.y, EYE.z - p.z) || 1, pull = Math.min(size * 0.4, far * 0.4);
  if (front) { const e = view.g.matrixWorld.elements; a *= smooth(-0.15, 0.45, ((EYE.x - p.x) * e[8] + (EYE.z - p.z) * e[10]) / far); }
  puff(light, p.x + OUT.x * pull, p.y + OUT.y * pull, p.z + OUT.z * pull, size * (1 - pull / far), a, r, g, b);
}
/** Sparks flying up from a spot in bursts. */
function sparks(view, x, y, z, t, k, r = 1, g = 0.72, b = 0.3) {
  const beat = t * 0.9, i = Math.floor(beat), u = (beat - i) / 0.55; if (k < 0.05 || u > 1) return;
  const p = at(view, x, y, z), px = p.x, py = p.y, pz = p.z;
  for (let j = 0; j < 6; j++) { const a = hash(i, j) * TAU, v = 0.5 + hash(i + 3, j) * 0.9; puff(light, px + Math.cos(a) * v * u * 0.6, py + v * u * 0.7 - u * u * 0.8, pz + Math.sin(a) * v * u * 0.6, 0.07, (1 - u) * k, r, g, b); }
}
/** The light in a lamp or in a mouth of fire: `k` 0 dark .. 1 and more. */
const shine = (view, name, k) => { const m = view.part(name); if (m) m.material.emissiveIntensity = k; };
/** What lies there to be fetched is laid out anew when it is not what it was. */
function layGoods(view, s, spots) {
  const key = Object.entries(s.out).map(([id, n]) => id + (n > 5 ? '+' : '')).join(); if (view.goodsKey === key && view.goodsIn === view.body) return;
  view.goodsKey = key; view.goodsIn = view.body; let m = view.part('goods'); const g = goodsOn(s.out, spots, view.low, s.tintOf);
  if (!m) { m = mesh(new THREE.BufferGeometry(), 'goods', !view.low); view.body.add(m); view.parts.set('goods', m); }
  m.visible = !!g; if (g) m.geometry = g;
}

// ───────────── the stations ─────────────
export const LOOKS = {
  /** A heavy table of three planks on stone feet: a vice, a saw and hammers on the board behind, a shelf with what is left over. */
  bench: {
    make(low) {
      return group(mesh(shape(low, 11, (S) => {
        feet(S, [[-0.72, -0.27], [0.72, -0.27], [-0.72, 0.27], [0.72, 0.27]]);
        for (const x of [-0.7, 0.7]) { for (const z of [-0.25, 0.25]) S.box(0.11, 0.58, 0.11, DARK, [x, 0.33, z], [z > 0 ? -0.06 : 0.06, 0, x > 0 ? 0.05 : -0.05]); S.box(0.08, 0.1, 0.62, DARK, [x, 0.53, 0]); }
        S.box(1.32, 0.09, 0.09, DARK, [0, 0.22, -0.24]); S.box(1.32, 0.09, 0.09, DARK, [0, 0.22, 0.24]);
        for (let k = 0; k < 3; k++) S.box(1.78 + S.r(-0.05, 0.05), 0.085, 0.235, BOARDS[k], [S.r(-0.02, 0.02), 0.62, -0.245 + k * 0.245], [0, S.r(-0.008, 0.008), 0]);
        for (let k = 0; k < (low ? 1 : 4); k++) S.box(1.26, 0.03, low ? 0.5 : 0.12, k % 2 ? WOOD : PALE, [0, 0.28, low ? 0 : -0.2 + k * 0.135]);
        // the board behind, and the tools on it
        for (const x of [-0.78, 0.78]) S.box(0.075, 1.32, 0.075, DARK, [x, 0.7, -0.4]);
        for (let k = 0; k < (low ? 1 : 3); k++) S.box(1.62, low ? 0.48 : 0.155, 0.035, k % 2 ? PALE : WOOD, [0, low ? 1.06 : 0.9 + k * 0.16, -0.385], [0, 0, S.r(-0.006, 0.006)]);
        S.box(1.86, 0.045, 0.3, '#8a5f40', [0, 1.4, -0.34], [0.22, 0, 0]);
        S.within([-0.42, 1.08, -0.35], [0, 0, 0.12], 1, () => { S.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.24, 0.07, 0, -0.24, -0.06, 0, 0.26, -0.03, 0, -0.24, 0.07, 0, 0.26, -0.03, 0, 0.26, 0.05, 0], 3)), BRIGHT, [0, 0, 0.012], undefined, 1, { sheet: true, foot: false }); S.box(0.13, 0.17, 0.035, RED, [-0.3, 0.02, 0.01], [0, 0, 0.2]); });
        for (const [x, c, l] of low ? [[0.16, IRON, 0.32]] : [[0.12, IRON, 0.32], [0.33, STEEL, 0.27]]) { S.stick([x, 0.9, -0.34], [x, 0.9 + l, -0.34], 0.017, 0.015, 5, CUT, flat); S.box(0.15, 0.065, 0.06, c, [x, 0.92 + l, -0.335], undefined, flat); }
        if (!low) { S.add(new THREE.TorusGeometry(0.08, 0.016, 4, 10), ROPE, [0.58, 1.06, -0.35], undefined, 1, flat); S.add(new THREE.TorusGeometry(0.07, 0.016, 4, 10), '#c2a672', [0.585, 1.05, -0.33], undefined, 1, flat); }
        // the vice at the front corner
        S.box(0.2, 0.17, 0.07, PALE, [0.6, 0.58, 0.42]); S.stick([0.6, 0.56, 0.38], [0.6, 0.56, 0.6], 0.02, 0.02, 6, STEEL, flat); S.stick([0.52, 0.56, 0.58], [0.68, 0.56, 0.58], 0.011, 0.011, 4, STEEL, flat);
        // a plane with its shavings, a jug, offcuts below
        S.box(0.26, 0.06, 0.075, '#8a5f40', [0.42, 0.695, 0.08], [0, 0.5, 0], flat); if (!low) { S.box(0.03, 0.07, 0.05, IRON, [0.42, 0.74, 0.08], [0, 0.5, 0.5], flat); for (let k = 0; k < 5; k++) S.add(new THREE.TorusGeometry(S.r(0.022, 0.035), 0.008, 3, 6, 4.6), CUT, [0.24 + k * 0.04, 0.685, 0.2 - (k % 3) * 0.07], [S.r(0, 3), S.r(0, 3), 0], 1, flat); }
        S.turned([[0.045, 0], [0.065, 0.06], [0.04, 0.12], [0.05, 0.15]], low ? 6 : 9, TEAL, [0.72, 0.665, -0.2], undefined, 1, flat);
        for (let k = 0; k < (low ? 2 : 5); k++) S.box(0.09, 0.06, S.r(0.3, 0.5), k % 2 ? CUT : PALE, [-0.42 + k * 0.13, 0.33 + (k % 2) * 0.05, S.r(-0.05, 0.05)], [0, S.r(-0.15, 0.15), 0]);
      }), 'body'));
    },
    show(view, dt, t, s) { layGoods(view, s, [[-0.55, 0.665, 0.05, 1.5], [-0.1, 0.665, 0.1, 0.4], [0.2, 0.665, -0.14, 1.2]]); },
  },

  /** An oven of field stones and clay, wide below and drawn in to a chimney; its mouth glows while it burns, and a bellows at its side breathes. */
  furnace: {
    make(low) {
      const wide = (u) => 0.86 - 0.2 * u - 0.27 * smooth(0.35, 0.95, u), mouth = (a, y) => Math.abs(a) < 0.44 && y < 0.6, rows = low ? 6 : 9; // (how wide it is at a height of u, 0..1)
      const body = shape(low, 23, (S) => {
        const clay = (us) => us.map((u) => new THREE.Vector2(wide(Math.max(0, u)) - 0.05, u * 1.5)), n = low ? 9 : 14; // (the clay between the stones, open where the mouth is)
        S.add(new THREE.LatheGeometry(clay([-0.4, 0, 0.2, 0.4]), n, 0.42, TAU - 0.84), '#96694a', undefined, undefined, 1, { jit: 0.2 }); S.add(new THREE.LatheGeometry([...clay([0.4, 0.6, 0.8, 1]), new THREE.Vector2(0.2, 1.6)], n), '#96694a', undefined, undefined, 1, { jit: 0.2 });
        for (let j = 0; j < rows; j++) { const u = (j + 0.5) / rows, r = wide(u) + 0.02, h = 1.5 / rows; course(S, Math.max(6, Math.round((TAU * r) / (low ? 0.5 : 0.3))), r, j ? j * h : -0.05, h * 0.95 + (j ? 0 : 0.05), 0.2, ROCKS, (j % 2) * 0.5, (a) => mouth(a, u * 1.5), 0.08); }
        terrace(S, [[-1.46, 0], [-1.32, 1.2], [-0.55, 1.28], [0.55, 1.26], [1.2, 0.92], [1.46, 0.1], [0.95, -0.5], [0.35, -0.98], [-0.35, -0.98], [-0.98, -0.5]]);
        // the mouth: two standing stones and one across, the dark behind them, and a hearthstone before it
        for (const x of [-0.36, 0.36]) S.box(0.16, 0.6, 0.26, DARK_STONE, [x, 0.28, 0.8], [0, -x * 0.5, x * 0.12]);
        S.box(0.96, 0.17, 0.3, STONE, [0, 0.655, 0.75], [0.06, 0, 0.015]); S.box(1.0, 0.14, 0.42, STONE, [0, 0, 0.98], [0.02, 0.03, 0]);
        const soot = { foot: false, jit: 0.1 }; S.box(0.7, 0.62, 0.04, SOOT, [0, 0.29, 0.36], undefined, soot); for (const x of [-0.32, 0.32]) S.box(0.04, 0.62, 0.5, SOOT, [x, 0.29, 0.6], undefined, soot); S.box(0.7, 0.04, 0.5, SOOT, [0, 0.59, 0.6], undefined, soot); S.box(0.7, 0.06, 0.6, '#4a3f38', [0, 0.05, 0.6], undefined, soot);
        for (const [x, z, a] of low ? [[0, 0.6, 1.2]] : [[-0.1, 0.62, 1.1], [0.12, 0.58, 1.9], [0.02, 0.5, 1.5]]) S.stick([x - Math.sin(a) * 0.16, 0.11, z - Math.cos(a) * 0.16], [x + Math.sin(a) * 0.16, 0.14, z + Math.cos(a) * 0.16], 0.035, 0.03, 5, '#3a2c22', flat);
        // the chimney of fired clay, with a collar
        S.turned([[0.25, 1.46], [0.235, 1.62], [0.2, 2.15], [0.24, 2.16], [0.24, 2.25], [0.17, 2.26], [0.16, 1.9]], low ? 7 : 11, CLAY, undefined, undefined, 1, flat);
        // a flat stone at its side for what is done, wood and coal at the other
        S.box(0.62, 0.34, 0.56, DARK_STONE, [1.02, 0.03, 0.42], [0, 0.35, 0]); S.box(0.7, 0.09, 0.64, '#b0a898', [1.02, 0.24, 0.42], [0, 0.35, 0.01]);
        logs(S, [-1.36, -0.02, 0.35], 3, low ? 2 : 3, 0.55, 0.08); heap(S, [-0.98, 0, 0.95], 0.24, 0.16, ['#2c2a2e', '#3a373c', '#232126']);
        if (!low) { S.stick([0.4, 0.07, 1.08], [0.46, 1.0, 0.79], 0.018, 0.018, 5, IRON); S.box(0.13, 0.03, 0.17, IRON, [0.4, 0.085, 1.12], [0.2, 0, 0]); }
      });
      const bellows = shape(low, 24, (S) => { // (its hinge at the nose, toward the oven)
        S.box(0.4, 0.035, 0.3, PALE, [-0.3, 0.13, 0], undefined, flat); S.box(0.14, 0.03, 0.05, PALE, [-0.56, 0.13, 0], undefined, flat);
        for (const [y0, y1, c] of [[0, 0.06, LEATHER], [0.06, 0.12, '#744a30']]) S.add(new THREE.CylinderGeometry(0.17, 0.19, 1, low ? 5 : 8), c, [-0.29, (y0 + y1) / 2, 0], undefined, [1, y1 - y0, 0.72], flat);
      });
      const stand = shape(low, 25, (S) => { S.box(0.5, 0.035, 0.3, WOOD, [-1.0, 0.4, 0.16]); S.stick([-0.72, 0.42, 0.16], [-0.5, 0.36, 0.14], 0.03, 0.022, 6, IRON, flat); for (const x of [-1.18, -0.86]) S.box(0.07, 0.75, 0.24, DARK, [x, 0.02, 0.16]); });
      return group(mesh(body, 'body'), put(lamp(new THREE.PlaneGeometry(0.6, 0.55), 'fire', '#ff5a14', '#1d1613'), 0, 0.3, 0.39), put(mesh(bellows, 'bellows', !low), -0.72, 0.42, 0.16), mesh(stand, 'stand', false));
    },
    show(view, dt, t, s) {
      const k = s.work, b = view.part('bellows'), breath = 0.5 + 0.5 * Math.sin(t * 2.6);
      if (b) b.scale.y = lerp(1, 0.55 + 0.6 * breath, k);
      shine(view, 'fire', k * (1.0 + 0.16 * Math.sin(t * 7.3) + 0.12 * Math.sin(t * 11.7) + 0.2 * (1 - breath)));
      if (k > 0.02) { flame(view, 0, 0.13, 0.58, t, 0.36, k * 0.75, view.low ? 3 : 5); this.afar(view, dt, t, s, view.low ? 6 : 10); if (!view.low || s.night > 0.4) sparks(view, 0, 2.3, 0, t, k * 0.8); }
      layGoods(view, s, [[0.92, 0.285, 0.5, 0.4], [1.16, 0.285, 0.34, 0.2]]);
    },
    /** What tells from far off that it is at work: its smoke, and by night the glow of its mouth and in its chimney. (Coming back in the dark one saw nothing of it.) */
    afar(view, dt, t, s, n = 6) {
      const k = s.work, beat = 0.9 + 0.1 * Math.sin(t * 9); if (k < 0.02) return;
      halo(view, 0, 0.32, 0.8, 2.5, k * (0.16 + 0.34 * s.night) * beat, 1, 0.5, 0.18, true); halo(view, 0, 2.36, 0, 1.15, k * 0.5 * s.night * beat, 1, 0.44, 0.14);
      plume(view, 0, 2.25, 0, t, s, { n, rise: 4.6, from: 0.32, to: 2.3, a: 0.55, grey: 0.5, lit: 0.62 });
    },
  },

  /** A chest of planks with a bowed lid and iron bands. */
  chest: {
    make(low) {
      const box = shape(low, 31, (S) => {
        for (const z of [-0.19, 0.19]) S.box(0.9, 0.3, 0.09, DARK, [0, -0.07, z]);
        S.box(0.9, 0.36, 0.52, '#5a3f2a', [0, 0.25, 0]);
        if (low) S.box(0.94, 0.35, 0.56, WOOD, [0, 0.25, 0]);
        else for (let k = 0; k < 3; k++) { for (const z of [-0.27, 0.27]) S.box(0.94, 0.11, 0.03, BOARDS[k], [0, 0.125 + k * 0.118, z], [0, 0, S.r(-0.006, 0.006)]); for (const x of [-0.46, 0.46]) S.box(0.03, 0.11, 0.52, BOARDS[(k + 1) % 3], [x, 0.125 + k * 0.118, 0]); }
        for (const x of [-0.33, 0.33]) S.box(0.07, 0.38, 0.6, IRON, [x, 0.25, 0], undefined, { jit: 0.05 }); S.box(0.98, 0.04, 0.6, DARK, [0, 0.42, 0]);
        S.box(0.86, 0.02, 0.48, '#3a2a1e', [0, 0.442, 0], undefined, { foot: false, jit: 0 });
      });
      const lid = shape(low, 32, (S) => { // (its hinge along the back edge, at x = y = z = 0; it reaches forward over the box)
        const n = low ? 3 : 5, r = 0.3, wide = (Math.PI * 0.8 * r) / n;
        for (let k = 0; k < n; k++) {
          const a = Math.PI * (0.1 + (0.8 * (k + 0.5)) / n), tilt = [Math.atan2(Math.cos(a), Math.sin(a) * 0.9), 0, 0]; S.box(0.97, 0.04, wide * 1.05, BOARDS[k % 3], [0, Math.sin(a) * r * 0.72, 0.3 + Math.cos(a) * r], tilt, flat);
          for (const x of [-0.33, 0.33]) S.box(0.075, 0.046, wide * 1.12, IRON, [x, Math.sin(a) * r * 0.76, 0.3 + Math.cos(a) * r * 1.02], tilt, { foot: false, jit: 0.05 });
        }
        for (const x of [-0.475, 0.475]) S.add(new THREE.CylinderGeometry(0.29, 0.29, 0.03, low ? 6 : 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), WOOD, [x, 0, 0.3], undefined, [1, 0.72, 1], flat); // (the half rounds that close it at its ends, standing up)
        S.box(0.12, 0.13, 0.03, BRASS, [0, 0, 0.605], undefined, flat); S.box(0.03, 0.045, 0.034, SOOT, [0, -0.015, 0.607], undefined, { foot: false, jit: 0 });
      });
      return group(mesh(box, 'body'), put(mesh(lid, 'lid'), 0, 0.44, -0.3));
    },
    show(view, dt, t, s) { view.lift = (view.lift || 0) + ((s.open ? 1 : 0) - (view.lift || 0)) * Math.min(1, dt * 7); const l = view.part('lid'); if (l) l.rotation.x = -1.25 * view.lift; },
  },

  /** An open shed on a floor of bricks: a shaft under the ridge turns the lathe and the drill by belts, and is turned by a flywheel at its end. */
  machineshop: {
    make(low) {
      const body = shape(low, 41, (S) => {
        // the floor, on a bed that reaches down
        terrace(S, [[-1.68, -1.28], [-1.68, 1.28], [1.68, 1.28], [1.68, -1.28]], 0.98, 0.62, 0.012, DARK_STONE); const nx = low ? 5 : 11, nz = low ? 3 : 9;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) S.box((3.42 / nx) * 0.96, 0.05, (2.62 / nz) * 0.94, one(S, [...BRICKS, '#b8664a']), [-1.71 + ((i + 0.5) * 3.42) / nx, 0.035 + S.r(-0.006, 0.006), -1.31 + ((j + 0.5) * 2.62) / nz], undefined, flat);
        // posts and beams, and a wall of bricks at the back as high as your chin, with an opening over it
        for (const x of [-1.6, 1.6]) for (const z of [-1.2, 1.2]) { S.box(0.15, 1.95, 0.15, DARK, [x, 1.0, z]); S.stick([x, 1.45, z], [x * 0.78, 1.92, z], 0.045, 0.045, 4, DARK, flat); }
        for (const z of [-1.2, 1.2]) S.box(3.5, 0.13, 0.13, DARK, [0, 1.97, z]); for (const x of [-1.6, 0, 1.6]) S.box(0.12, 0.13, 2.6, DARK, [x, 1.99, 0]);
        const rows = low ? 3 : 7, n = low ? 4 : 9, w = 3.05 / n; for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) S.box(w * 0.96, (0.95 / rows) * 0.94, 0.17, one(S, BRICKS), [clamp(-1.52 + (i + 0.5 + (j % 2 ? 0.22 : -0.22)) * w, -1.5 + w / 2, 1.5 - w / 2), 0.06 + ((j + 0.5) * 0.95) / rows, -1.2]);
        S.box(3.1, 0.06, 0.24, DARK, [0, 1.05, -1.2]); if (!low) for (const x of [-0.8, 0, 0.8]) S.box(0.06, 0.86, 0.06, DARK, [x, 1.5, -1.2]);
        // the roof: red tin in strips, and the gables under it
        for (const side of [-1, 1]) { const m = low ? 3 : 7; for (let k = 0; k < m; k++) S.box((4.0 / m) * 0.985, 0.045, 1.72, k % 2 ? '#a8452f' : '#b8523a', [-2.0 + ((k + 0.5) * 4.0) / m, 2.36, side * 0.77], [side * 0.5, 0, 0], { foot: false, jit: 0.08 }); }
        S.box(4.02, 0.09, 0.2, '#8a3826', [0, 2.79, 0], undefined, flat); for (const x of [-1.62, 1.62]) S.add(new THREE.CylinderGeometry(0.02, 1.88, 0.7, 4, 1).rotateY(Math.PI / 4), PALE, [x, 2.37, 0], undefined, [0.034, 1, 1], flat);
        // the lathe on its bed, left; the drill, right
        S.box(1.25, 0.5, 0.42, IRON, [-0.95, 0.3, -0.72]); S.box(1.4, 0.1, 0.5, STEEL, [-0.95, 0.6, -0.72]); S.box(0.3, 0.3, 0.36, TEAL, [-1.42, 0.8, -0.72]); S.box(0.16, 0.2, 0.26, TEAL, [-0.42, 0.75, -0.72]);
        S.box(0.52, 0.16, 0.5, IRON, [1.12, 0.12, -0.72]); S.box(0.16, 1.15, 0.18, TEAL, [1.12, 0.75, -0.9]); S.box(0.24, 0.28, 0.5, TEAL, [1.12, 1.3, -0.72]); S.box(0.4, 0.06, 0.36, STEEL, [1.12, 0.66, -0.62]);
        // the anvil on its stump, a table with a drawer, a barrel of oil
        S.post(0.23, 0.2, 0.36, low ? 6 : 9, '#7a5c40', [0.72, 0.05, 0.72]); S.box(0.17, 0.12, 0.2, IRON, [0.72, 0.46, 0.72]); S.box(0.46, 0.11, 0.18, IRON, [0.72, 0.57, 0.72], [0, 0.3, 0]); S.add(new THREE.ConeGeometry(0.08, 0.24, 6).rotateZ(-Math.PI / 2), IRON, [1.02, 0.58, 0.63], [0, 0.3, 0]);
        S.box(1.12, 0.07, 0.56, PALE, [-0.72, 0.66, 0.74]); for (const x of [-1.2, -0.24]) for (const z of [0.52, 0.96]) S.box(0.07, 0.6, 0.07, DARK, [x, 0.34, z]); S.box(1.0, 0.16, 0.05, WOOD, [-0.72, 0.55, 0.98]); if (!low) S.ball(0.025, 0, BRASS, [-0.72, 0.55, 1.02]);
        barrel(S, 0.23, 0.62, [1.36, 0.05, 0.15], '#5d7a8c');
        if (!low) { S.stick([1.3, 0.05, 1.05], [1.52, 1.3, 1.16], 0.018, 0.018, 5, CUT); S.box(0.24, 0.1, 0.1, IRON, [1.52, 1.32, 1.16], [0, 0.4, 0.2]); for (let k = 0; k < 4; k++) S.stick([-1.42 + k * 0.17, 1.16, -1.08], [-1.42 + k * 0.17, 1.42 + (k % 2) * 0.08, -1.09], 0.014, 0.014, 4, k % 2 ? CUT : STEEL, flat); }
        S.stick([0, 2.0, 0.55], [0, 1.72, 0.55], 0.01, 0.01, 3, SOOT, flat); S.add(new THREE.ConeGeometry(0.17, 0.12, low ? 6 : 10, 1, true), '#3f6a5c', [0, 1.72, 0.55], undefined, 1, { sheet: true, foot: false });
        // what carries the flywheel's axle outside
        S.box(0.1, 1.7, 0.12, DARK, [1.8, -0.15, -0.25]); S.stick([1.6, 0.78, -0.25], [2.02, 0.78, -0.25], 0.035, 0.035, 6, STEEL, flat);
        for (const [x, y0] of [[-1.42, 0.82], [1.12, 1.42]]) for (const d of [-0.12, 0.12]) S.stick([x, y0, -0.72 + d], [x, 1.82, -0.25 + d * 1.4], 0.018, 0.018, 3, LEATHER, flat); // (the belts)
      });
      const shaft = shape(low, 42, (S) => { // (along x through its own middle)
        S.add(new THREE.CylinderGeometry(0.04, 0.04, 3.1, 7).rotateZ(Math.PI / 2), STEEL, undefined, undefined, 1, flat);
        for (const [x, r, c] of [[-1.42, 0.2, WOOD], [1.12, 0.17, WOOD], [0.3, 0.26, RED]]) { S.add(new THREE.CylinderGeometry(r, r, 0.12, low ? 7 : 12).rotateZ(Math.PI / 2), c, [x, 0, 0], undefined, 1, flat); if (!low) for (let k = 0; k < 3; k++) S.box(0.125, r * 1.7, 0.045, DARK, [x, 0, 0], [(k * Math.PI) / 3, 0, 0], flat); }
      });
      const spin = shape(low, 43, (S) => { S.add(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 6).rotateZ(Math.PI / 2), CUT, undefined, undefined, 1, flat); S.add(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 6).rotateZ(Math.PI / 2), STEEL, [-0.36, 0, 0], undefined, 1, flat); if (!low) for (const x of [-0.12, 0.1]) S.add(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 8).rotateZ(Math.PI / 2), CUT, [x, 0, 0], undefined, 1, flat); });
      const fly = shape(low, 44, (S) => { const m = low ? 2 : 3; S.add(new THREE.TorusGeometry(0.62, 0.055, low ? 4 : 6, low ? 12 : 24).rotateY(Math.PI / 2), RED, undefined, undefined, 1, flat); for (let k = 0; k < m; k++) S.box(0.05, 1.22, 0.08, '#a03a2e', undefined, [(k * Math.PI) / m, 0, 0], flat); S.add(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 8).rotateZ(Math.PI / 2), IRON, undefined, undefined, 1, flat); });
      const drill = shape(low, 46, (S) => { S.stick([0, 0.5, 0], [0, 0, 0], 0.022, 0.012, 5, BRIGHT, flat); S.add(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 6), IRON, [0, 0.4, 0], undefined, 1, flat); });
      return group(mesh(body, 'body'), put(mesh(shaft, 'shaft', !low), 0, 1.82, -0.25), put(mesh(spin, 'spin', false), -0.88, 0.82, -0.72), put(mesh(fly, 'fly'), 1.92, 0.78, -0.25), put(mesh(drill, 'drill', false), 1.12, 0.72, -0.6), put(lamp(new THREE.SphereGeometry(0.06, 7, 5), 'bulb', '#ffd08a'), 0, 1.65, 0.55));
    },
    show(view, dt, t, s) {
      const k = s.work, l = Math.max(s.night, k * 0.3); view.turn = (view.turn || 0) + dt * k * 5.5;
      for (const [n, m] of [['shaft', 1], ['spin', 2.4], ['fly', 0.8]]) { const p = view.part(n); if (p) p.rotation.x = view.turn * m; }
      const d = view.part('drill'); if (d) { d.rotation.y = view.turn * 4; d.position.y = 0.72 + 0.1 * k * (0.5 + 0.5 * Math.sin(t * 1.4)); }
      shine(view, 'bulb', Math.max(k * 0.9, s.night) * 1.4); if (l > 0.05) halo(view, 0, 1.62, 0.55, 1.9, l * 0.4, 1, 0.76, 0.42);
      if (k > 0.1 && !view.low) sparks(view, -0.88, 0.84, -0.6, t, k);
      layGoods(view, s, [[-1.0, 0.695, 0.74, 1.4], [-0.52, 0.695, 0.76, 0.3]]);
    },
  },

  /** A copper kettle on a brick hearth, its neck bent over into a barrel of cold water, and a can under the spout. */
  still: {
    make(low) {
      const X = -0.34, rows = low ? 2 : 4; // (where the kettle stands)
      const body = shape(low, 51, (S) => {
        terrace(S, [[-1.32, -0.4], [-1.34, 0.62], [-0.72, 1.02], [0.2, 1.0], [1.02, 0.9], [1.1, 0], [0.95, -0.45], [0.1, -0.55], [-0.9, -0.55]]);
        S.within([X, 0, 0], undefined, 1, () => {
          S.box(1.02, 0.6, 0.96, DARK_STONE, [0, -0.27, 0], undefined, flat); S.turned([[0.4, 0.46], [0.4, 0]], 10, SOOT, undefined, undefined, [-1, 1, 1], flat);
          for (let j = 0; j < rows; j++) course(S, low ? 9 : 14, 0.44, 0.02 + (j * 0.46) / rows, (0.46 / rows) * 0.95, 0.16, BRICKS, (j % 2) * 0.5, (a) => Math.abs(a) < 0.42 && j < rows - 1, 0.03);
        });
        pipe(S, low ? [[X, 1.52, 0], [-0.1, 1.72, 0], [0.66, 1.06, 0], [0.7, 0.84, 0]] : [[X, 1.54, 0], [-0.3, 1.66, 0], [-0.19, 1.73, 0], [-0.05, 1.72, 0], [0.62, 1.12, 0], [0.7, 1.0, 0], [0.7, 0.86, 0]], 0.05, COPPER);
        feet(S, [[0.7, 0]], 0.62); barrel(S, 0.33, 0.8, [0.7, 0.05, 0]); S.add(new THREE.CircleGeometry(0.25, 9).rotateX(-Math.PI / 2), '#5b98a8', [0.7, 0.835, 0], undefined, 1, { foot: false, jit: 0 });
        pipe(S, [[0.7, 0.28, 0.3], [0.7, 0.28, 0.5], [0.7, 0.22, 0.54]], 0.022, COPPER, 5); S.box(0.52, 0.3, 0.42, STONE, [0.7, -0.09, 0.62], [0, 0.1, 0]);
        // the steel drum for the oil, a funnel on it; wood and bricks to spare
        S.turned([[0.21, -0.2], [0.21, 0.2], [0.225, 0.21], [0.225, 0.24], [0.21, 0.25], [0.21, 0.5], [0, 0.5]], low ? 8 : 13, (x, y) => (y > 0.2 && y < 0.26 ? '#3c4a58' : '#4d6072'), [-1.05, -0.02, 0.36]); if (!low) S.turned([[0.03, 0.5], [0.035, 0.6], [0.11, 0.7]], 8, STEEL, [-1.05, -0.02, 0.36], undefined, 1, { sheet: true, foot: false });
        logs(S, [-0.62, -0.03, 0.82], 3, low ? 1 : 2, 0.32, 0.055); if (!low) for (let k = 0; k < 4; k++) S.box(0.2, 0.08, 0.1, one(S, BRICKS), [-1.12 + (k % 2) * 0.12, 0.01 + Math.floor(k / 2) * 0.085, -0.3 + (k % 2) * 0.1], [0, S.r(-0.3, 0.3), 0]);
      });
      const pot = shape(low, 52, (S) => S.within([X, 0, 0], undefined, 1, () => {
        S.turned([[0.36, 0.44], [0.46, 0.52], [0.48, 0.74], [0.4, 0.92], [0.2, 1.0], [0.19, 1.04]], low ? 9 : 16, COPPER, undefined, undefined, 1, flat);
        S.turned([[0.2, 1.03], [0.24, 1.05], [0.24, 1.09], [0.2, 1.1], [0.27, 1.2], [0.28, 1.3], [0.2, 1.42], [0.09, 1.5], [0.075, 1.56]], low ? 9 : 14, (x, y) => (y < 1.095 ? BRASS : COPPER), undefined, undefined, 1, flat);
        if (!low) { S.turned([[0.475, 0.7], [0.495, 0.71], [0.495, 0.77], [0.47, 0.78]], 16, COPPER2, undefined, undefined, 1, flat); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; S.ball(0.018, 0, BRASS, [Math.cos(a) * 0.495, 0.74, Math.sin(a) * 0.495], 1, undefined, flat); } }
      }));
      return group(mesh(body, 'body'), mesh(pot, 'pot'), put(lamp(new THREE.PlaneGeometry(0.34, 0.3), 'fire', '#ff5a14', '#1d1613'), X, 0.17, 0.36));
    },
    show(view, dt, t, s) {
      const k = s.work, p = view.part('pot'); shine(view, 'fire', k * (1.0 + 0.2 * Math.sin(t * 8.1) + 0.12 * Math.sin(t * 13)));
      if (p) p.position.y = k * 0.006 * Math.sin(t * 23); // (it trembles as it boils)
      if (k > 0.02) { flame(view, -0.34, 0.08, 0.42, t, 0.26, k * 0.7, 3); halo(view, -0.34, 0.2, 0.55, 1.5, k * (0.13 + 0.3 * s.night), 1, 0.5, 0.18, true); plume(view, 0.7, 0.86, 0, t, s, { n: view.low ? 4 : 7, rise: 1.5, from: 0.22, to: 0.95, a: 0.34, grey: 0.95, rate: 0.3 }); const u = (t * 0.8) % 1; halo(view, 0.7, 0.2 - 0.12 * u * u, 0.56, 0.07, k * 0.9, 1, 0.75, 0.35); }
      layGoods(view, s, [[0.62, 0.06, 0.66, 0.3], [0.86, 0.06, 0.62, 0.8]]);
    },
  },

  /** A desk under an awning: jars on a shelf, a crystal under a coil of wire, a lens on a brass arm, a book lying open. */
  lab: {
    make(low) {
      const JARS = ['#e07a5a', '#5bb0c4', '#e8c04a', '#8f7ad0', '#6fb87a', '#d96a94'], FRAME = '#4d6b74', stripe = (i) => (i % 2 ? CREAM : '#7fb2b0');
      const body = shape(low, 61, (S) => {
        feet(S, [[-0.82, -0.3], [0.82, -0.3], [-0.82, 0.3], [0.82, 0.3]], 0.18, 0.64);
        for (const x of [-0.82, 0.82]) for (const z of [-0.3, 0.3]) S.box(0.075, 0.62, 0.075, FRAME, [x, 0.33, z]);
        S.box(1.86, 0.065, 0.78, PALE, [0, 0.65, 0]); S.box(1.7, 0.13, 0.66, '#5d7f88', [0, 0.56, 0]); if (!low) for (const x of [-0.5, 0, 0.5]) { S.box(0.44, 0.09, 0.02, '#6d929c', [x, 0.56, 0.335]); S.ball(0.02, 0, BRASS, [x, 0.56, 0.35]); }
        // the shelf behind with its jars
        for (const x of [-0.86, 0.86]) S.box(0.07, 1.95, 0.07, FRAME, [x, 0.98, -0.42]); for (const y of [0.98, 1.3]) S.box(1.72, 0.035, 0.2, PALE, [0, y, -0.4]);
        for (let k = 0; k < (low ? 5 : 11); k++) { const x = -0.72 + (k * 1.44) / (low ? 4 : 10), h = S.r(0.13, 0.2), r = S.r(0.045, 0.062); S.within([x, k % 2 ? 1.318 : 0.998, -0.4], undefined, 1, () => { S.post(r, r * 0.96, h, low ? 5 : 8, JARS[k % JARS.length], undefined, undefined, flat); S.post(r * 0.7, r * 0.75, 0.035, low ? 5 : 7, CUT, [0, h, 0], undefined, flat); }); }
        // the awning on its two front poles
        for (const x of [-0.95, 0.95]) S.stick([x, -0.64, 0.6], [x, 1.72, 0.66], 0.03, 0.025, 5, FRAME);
        const n = low ? 4 : 8; S.sheet(n, low ? 2 : 4, (u, v) => [lerp(-1.02, 1.02, u), lerp(2.02, 1.74, v) - 0.07 * Math.sin(v * Math.PI), lerp(-0.5, 0.74, v)], stripe); S.sheet(n, 1, (u, v) => [lerp(-1.02, 1.02, u), 1.74 - v * 0.15, 0.74 + v * 0.02], stripe);
        // the lamp over the table (it hung behind the awning's edge once, and only its glow was seen, at a corner where nothing was)
        S.stick([-0.22, 1.84, 0.12], [-0.22, 1.5, 0.12], 0.008, 0.008, 3, SOOT, flat); S.add(new THREE.ConeGeometry(0.14, 0.1, low ? 6 : 10, 1, true), RED, [-0.22, 1.5, 0.12], undefined, 1, { sheet: true, foot: false });
        // the stand with its coil, the lens, the book
        S.post(0.17, 0.15, 0.06, low ? 7 : 12, DARK, [0.36, 0.68, 0.03], undefined, flat); if (!low) for (let k = 0; k < 5; k++) S.add(new THREE.TorusGeometry(0.135, 0.011, 4, 14).rotateX(Math.PI / 2), COPPER, [0.36, 0.78 + k * 0.05, 0.03], undefined, 1, flat);
        S.stick([0.19, 0.68, 0.03], [0.19, 1.15, 0.03], 0.014, 0.014, 5, BRASS, flat); S.stick([0.19, 1.14, 0.03], [0.36, 1.14, 0.03], 0.014, 0.014, 5, BRASS, flat); S.ball(0.045, low ? 0 : 1, BRASS, [0.36, 1.12, 0.03], 1, undefined, flat);
        S.post(0.09, 0.075, 0.03, 9, BRASS, [-0.58, 0.68, 0.06], undefined, flat); S.stick([-0.58, 0.7, 0.06], [-0.63, 1.0, 0.02], 0.014, 0.014, 5, BRASS, flat); S.stick([-0.66, 0.86, 0.16], [-0.6, 1.1, -0.02], 0.03, 0.036, low ? 5 : 8, BRASS, flat);
        S.box(0.17, 0.018, 0.22, CREAM, [-0.2, 0.695, 0.17], [0, 0.15, 0.06], flat); S.box(0.17, 0.018, 0.22, '#e9dcc0', [-0.035, 0.695, 0.145], [0, 0.15, -0.06], flat);
        if (!low) { S.turned([[0.09, 0], [0.1, 0.03], [0.035, 0.14], [0.03, 0.2], [0.04, 0.21]], 9, '#a8dfe4', [0.72, 0.68, -0.05], undefined, 1, flat); S.post(0.18, 0.16, 0.9, 9, '#7a5c40', [-0.35, -0.6, 0.78]); S.add(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 10), RED, [-0.35, 0.32, 0.78], undefined, 1, flat); }
      });
      return group(mesh(body, 'body'), put(lamp(new THREE.OctahedronGeometry(0.085, 0).scale(0.75, 1.25, 0.75), 'gem', '#8f7bff'), 0.36, 0.9, 0.03), put(lamp(new THREE.SphereGeometry(0.045, 6, 5), 'bulb', '#ffd08a'), -0.22, 1.44, 0.12));
    },
    show(view, dt, t, s) {
      const k = s.work, g = view.part('gem'), beat = 0.6 + 0.4 * Math.sin(t * 3.1) + (hash(Math.floor(t * 9), 4) > 0.8 ? 0.7 : 0);
      if (g) g.rotation.y = t * (0.25 + k * 1.8); shine(view, 'gem', 0.35 + k * 0.95 * beat); shine(view, 'bulb', Math.max(s.night, k * 0.25) * 1.4);
      if (k > 0.03) halo(view, 0.36, 0.95, 0.05, 1.25, k * (0.2 + 0.25 * s.night) * beat, 0.62, 0.55, 1); if (s.night > 0.05) halo(view, -0.22, 1.4, 0.12, 1.5, s.night * 0.42, 1, 0.76, 0.42); if (k > 0.1 && !view.low) sparks(view, 0.36, 1.12, 0.03, t * 1.7, k * 0.8, 0.7, 0.75, 1);
      layGoods(view, s, [[0.02, 0.685, -0.17, 0.2], [0.66, 0.685, 0.2, 0.9]]);
    },
  },

  /** A small windmill as a storybook has it: a foot of field stones, a tower of boards, a red cap that turns into the wind, four sails of cloth. */
  windmill: {
    make(low) {
      const y0 = 0.78, y1 = 4.35, r0 = 1.12, r1 = 0.7, wide = (y) => lerp(r0, r1, (y - y0) / (y1 - y0)), panes = low ? [[0, 2.6]] : [[0, 2.55], [Math.PI / 2, 1.9], [-Math.PI / 2, 3.1]];
      const body = shape(low, 71, (S) => {
        const rows = low ? 2 : 4, foot = [STONE, DARK_STONE, MOSSY, '#b0a898']; for (let j = 0; j < rows; j++) course(S, low ? 9 : 15, 1.2 - (j * 0.2) / rows, -0.02 + (j * 0.8) / rows, (0.8 / rows) * 0.96, 0.34, foot, (j % 2) * 0.5, (a) => Math.abs(a) < 0.3 && j > 0, 0.05); for (let j = 0; j < (low ? 1 : 2); j++) course(S, low ? 9 : 14, 1.24 + j * 0.03, low ? -0.94 : -0.47 * (j + 1), low ? 0.94 : 0.47, 0.36, [DARK_STONE, STONE], 0.3 + j * 0.5); S.post(1.12, 1.05, 0.8, 9, DARK_STONE, undefined, undefined, { open: true });
        // the tower: boards in rows on eight sides, narrowing, with a band of blue near the top
        const rings = low ? 1 : 9; for (let j = 0; j < rings; j++) { const u = j / rings, v = (j + 1) / rings; S.add(new THREE.CylinderGeometry(lerp(r0, r1, v), lerp(r0, r1, u) * 1.02, (y1 - y0) / rings, 8, 1, true).rotateY(Math.PI / 8), j === rings - 2 ? '#7fa6b8' : j % 2 ? '#efe4cd' : '#e6d8bc', [0, lerp(y0, y1, (u + v) / 2), 0], undefined, 1, { foot: false, jit: 0.09 }); }
        for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + Math.PI / 8; S.stick([Math.sin(a) * r0 * 1.03, y0, Math.cos(a) * r0 * 1.03], [Math.sin(a) * r1 * 1.03, y1, Math.cos(a) * r1 * 1.03], 0.05, 0.04, 4, DARK, flat); }
        S.turned([[0.72, y1 - 0.04], [0.84, y1], [0.84, y1 + 0.09], [0.6, y1 + 0.1]], 8, DARK, undefined, [0, Math.PI / 8, 0], 1, flat);
        // the door with its step, and the frames of the windows
        S.box(0.66, 1.0, 0.42, STONE, [0, -0.41, 1.24]); S.box(0.62, 1.12, 0.12, '#4a7f8c', [0, 0.64, 1.1], [-0.11, 0, 0]); for (const x of [-0.34, 0.34]) S.box(0.07, 1.2, 0.16, DARK, [x, 0.66, 1.11], [-0.11, 0, 0]); S.box(0.76, 0.08, 0.2, DARK, [0, 1.25, 1.06], [-0.11, 0, 0]); S.ball(0.035, 0, BRASS, [0.2, 0.62, 1.18], 1, undefined, flat); if (!low) for (const x of [-0.1, 0.1]) S.box(0.02, 1.08, 0.02, '#3b6872', [x, 0.64, 1.165], [-0.11, 0, 0], flat);
        for (const [a, y] of panes) S.within([0, y, 0], [0, a, 0], 1, () => { const r = wide(y) * 0.95; S.box(0.36, 0.44, 0.08, DARK, [0, 0, r], [-0.11, 0, 0], flat); S.box(0.03, 0.34, 0.1, DARK, [0, 0, r + 0.012], [-0.11, 0, 0], flat); S.box(0.27, 0.03, 0.1, DARK, [0, 0, r + 0.012], [-0.11, 0, 0], flat); });
        // the pole at its side that carries the power down, a box on it for the wires; sacks by the door
        S.stick([1.42, -0.95, 0.75], [1.42, 1.9, 0.75], 0.05, 0.035, 5, DARK); S.box(0.34, 0.05, 0.05, DARK, [1.42, 1.78, 0.75]); for (const x of [1.3, 1.54]) S.post(0.025, 0.03, 0.07, 6, CREAM, [x, 1.8, 0.75], undefined, flat); if (!low) pipe(S, bow([0.82, 3.2, 0.42], [1.3, 1.87, 0.75], -0.18, 5), 0.011, SOOT, 3); S.box(0.24, 0.3, 0.16, '#5d7f88', [1.42, 0.85, 0.8]);
        if (!low) { for (const [x, z, a, c] of [[-0.7, 1.34, 0.5, STONE], [-1.01, 1.04, 0.85, MOSSY]]) S.box(0.5, 0.9, 0.48, c, [x, -0.47, z], [0, a, 0]); S.within([-0.72, -0.02, 1.32], [0, 0.4, 0], 1.6, () => sack(S, '#d8c49a')); S.within([-0.98, -0.02, 1.05], [0, 1.4, 0.1], 1.45, () => sack(S, '#cbb384')); }
      });
      const lit = shape(low, 74, (S) => { for (const [a, y] of panes) S.within([0, y, 0], [0, a, 0], 1, () => S.box(0.27, 0.34, 0.09, CREAM, [0, 0, wide(y) * 0.95 + 0.006], [-0.11, 0, 0], { foot: false, jit: 0 })); });
      const cap = shape(low, 72, (S) => {
        S.turned([[0.84, 0], [0.86, 0.12], [0.72, 0.5], [0.42, 0.82], [0.14, 0.98], [0, 1.0]], low ? 7 : 10, '#b04d36', undefined, undefined, [1, 1, 1.12], { foot: false, jit: 0.16 });
        S.ball(0.07, 0, BRASS, [0, 1.05, 0], 1, undefined, flat); S.stick([0, 0.34, 0.3], [0, 0.42, 1.2], 0.085, 0.075, 7, DARK, flat); S.box(0.5, 0.42, 0.1, DARK, [0, 0.3, 0.84], [-0.1, 0, 0], flat);
        for (const x of [-0.26, 0.26]) S.stick([x, 0.2, -0.75], [0, 0.32, -1.72], 0.035, 0.03, 4, DARK, flat); S.box(0.03, 0.62, 0.6, '#7fa6b8', [0, 0.42, -1.78], undefined, flat); // (the tail that turns it)
      });
      const rotor = shape(low, 73, (S) => {
        S.add(new THREE.ConeGeometry(0.17, 0.26, low ? 6 : 9).rotateX(Math.PI / 2), RED, [0, 0, 0.12], undefined, 1, flat); S.add(new THREE.CylinderGeometry(0.17, 0.17, 0.16, low ? 6 : 9).rotateX(Math.PI / 2), DARK, undefined, undefined, 1, flat);
        for (let k = 0; k < 4; k++) S.within([0, 0, 0.02], [0, 0, (k * TAU) / 4], 1, () => {
          const L = 2.55, w = 0.56, nx = low ? 1 : 3, ny = low ? 1 : 5; S.stick([0, 0.1, 0], [0, L, 0], 0.05, 0.03, low ? 4 : 5, DARK, flat);
          if (!low) { for (let i = 0; i < 7; i++) S.box(w + 0.08, 0.028, 0.028, PALE, [w / 2 + 0.01, 0.6 + (i * (L - 0.68)) / 6, 0.02], undefined, flat); S.stick([w + 0.03, 0.58, 0.02], [w + 0.03, L - 0.05, 0.02], 0.016, 0.016, 3, PALE, flat); }
          S.sheet(nx, ny, (u, v) => [0.05 + u * w, 0.62 + v * (L - 0.72), -0.02 - 0.07 * Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(v * Math.PI))], (i, j) => ((i + j) % 2 ? '#f7efdd' : '#efe4cb'), { jit: 0.02 }); // (the cloth is behind its lattice, pressed out by the wind)
        });
      });
      const top = put(mesh(cap, 'cap'), 0, 4.44, 0); top.add(put(mesh(rotor, 'rotor'), 0, 0.42, 1.24)); // (the sails turn with the cap)
      return group(mesh(body, 'body'), top, lamp(lit, 'panes', '#ffcf7a'), put(lamp(new THREE.SphereGeometry(0.075, 7, 6), 'lamp', '#ffe08a'), 1.42, 2.0, 0.75));
    },
    show(view, dt, t, s) {
      const c = view.part('cap'), r = view.part('rotor'); if (!c || !r) return;
      if (view.yaw === undefined) view.yaw = s.into; let d = (s.into - view.yaw) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; view.yaw += clamp(d, -dt * 0.25, dt * 0.25); c.rotation.y = view.yaw - s.rot; // (it faces where the wind comes from)
      view.turn = (view.turn || 0) + dt * clamp(s.wind.v - 1, 0, 12) * 0.27; r.rotation.z = -view.turn;
      shine(view, 'lamp', s.power * 1.5); shine(view, 'panes', s.night * Math.min(1, s.power * 2) * 1.3); if (s.power > 0.03) halo(view, 1.42, 2.0, 0.75, 0.7 + s.night * 1.1, s.power * (0.3 + 0.35 * s.night), 1, 0.85, 0.45);
    },
  },

  /** A wheel in the river on a frame of beams, for power where no wind blows. Its middle stands a metre out in the water; the river runs along x, the land is toward +z. */
  waterwheel: {
    make(low) {
      const body = shape(low, 81, (S) => {
        for (const z of [-0.42, 0.42]) { for (const x of [-0.75, 0.75]) S.stick([x, -1.5, z], [x * 0.16, 1.28, z], 0.085, 0.07, 5, DARK, flat); S.box(1.5, 0.09, 0.09, DARK, [0, 0.3, z]); } S.box(0.12, 0.1, 1.0, DARK, [0, 1.3, 0]);
        // the box ashore with the wheels in it, a lamp over its roof
        S.box(0.78, 1.6, 0.66, STONE, [0, -0.5, 1.36], undefined, flat); S.box(0.7, 0.82, 0.58, WOOD, [0, 0.68, 1.36]); for (const q of [-1, 1]) S.box(0.86, 0.05, 0.46, '#a8452f', [0, 1.2, 1.36 + q * 0.18], [q * 0.5, 0, 0], flat); if (!low) { S.box(0.34, 0.5, 0.02, '#4a7f8c', [0, 0.62, 1.66]); S.ball(0.022, 0, BRASS, [0.11, 0.62, 1.68]); }
        S.stick([0, 1.3, 1.36], [0, 1.56, 1.36], 0.02, 0.02, 4, SOOT, flat); S.box(1.1, 0.07, 0.42, PALE, [0, 0.3, 0.75]); // (a plank from the bank to the axle, to grease it from)
      });
      const rotor = shape(low, 82, (S) => { // (it turns about z)
        const R = 1.12, n = low ? 8 : 12, m = low ? 2 : 4; S.add(new THREE.CylinderGeometry(0.07, 0.07, 1.75, 7).rotateX(Math.PI / 2), IRON, [0, 0, 0.36], undefined, 1, flat);
        for (const z of [-0.26, 0.26]) { S.add(new THREE.TorusGeometry(R, 0.045, 4, low ? 10 : 20), DARK, [0, 0, z], undefined, 1, flat); if (!low) S.add(new THREE.TorusGeometry(R * 0.55, 0.03, 4, 14), WOOD, [0, 0, z], undefined, 1, flat); for (let k = 0; k < m; k++) S.box(0.075, R * 2, 0.05, WOOD, [0, 0, z], [0, 0, (k * Math.PI) / m], flat); }
        for (let k = 0; k < n; k++) { const a = (k / n) * TAU; S.box(0.05, 0.36, 0.62, k % 2 ? PALE : WOOD, [Math.sin(a) * (R + 0.02), Math.cos(a) * (R + 0.02), 0], [0, 0, -a], flat); }
      });
      return group(mesh(body, 'body'), put(mesh(rotor, 'rotor'), 0, 0.92, 0), put(lamp(new THREE.SphereGeometry(0.06, 7, 6), 'lamp', '#ffe08a'), 0, 1.6, 1.36));
    },
    show(view, dt, t, s) {
      const r = view.part('rotor'), way = view.g.userData.flow || 1, n = view.low ? 4 : 10, lum = lerp(0.3, 1, s.day); view.turn = (view.turn || 0) + dt * s.power * 1.5 * way; if (r) r.rotation.z = view.turn; shine(view, 'lamp', s.power * 1.5);
      if (s.power > 0.03) for (let i = 0; i < n; i++) { const go = t * (0.7 + 0.11 * (i % 4)) + i / n, u = go % 1, v = hash(i * 3, Math.floor(go)) - 0.5, p = at(view, way * (0.3 + 0.85 * u + v * 0.3), 0.05 + 1.2 * u * (1 - u) * (0.8 + v), v * 0.62); puff(smoke, p.x, p.y, p.z, 0.16 + 0.26 * u, 0.55 * (1 - u) * s.power, lum, lum, lum); } // (what the paddles throw up behind them)
      if (s.power > 0.03) halo(view, 0, 1.6, 1.36, 0.6 + s.night * 0.9, s.power * (0.3 + 0.35 * s.night), 1, 0.85, 0.45); },
  },

  /** A tall glass of water between two round tanks: power goes in below, bubbles go up, blue to the one side and red to the other. */
  splitter: {
    make(low) {
      const body = shape(low, 91, (S) => {
        terrace(S, [[-0.96, -0.41], [0.96, -0.41], [0.96, 0.41], [-0.96, 0.41]], 0.6, 0.4, 0.075); S.box(2.0, 0.11, 0.9, COPPER2, [0, 0.12, 0]); if (!low) for (let k = 0; k < 7; k++) S.box(0.26, 0.03, 0.84, k % 2 ? '#b9875a' : PALE, [-0.84 + k * 0.28, 0.185, 0], undefined, flat);
        // the two tanks on their legs
        for (const [x, c, r] of [[-0.68, BLUE, 0.33], [0.7, CORAL, 0.27]]) { for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; S.stick([x + Math.cos(a) * r * 0.85, 0.18, Math.sin(a) * r * 0.85], [x + Math.cos(a) * r * 0.7, 0.62, Math.sin(a) * r * 0.7], 0.025, 0.025, 4, IRON); } S.ball(r, low ? 1 : 2, c, [x, 0.84, 0], 1, undefined, { foot: false, jit: 0.07 }); S.add(new THREE.TorusGeometry(r * 1.005, 0.022, 4, low ? 8 : 18).rotateX(Math.PI / 2), BRIGHT, [x, 0.84, 0], undefined, 1, flat); S.post(0.05, 0.05, 0.08, 7, BRASS, [x, 0.84 + r * 0.97, 0], undefined, flat); }
        // the foot and the head of the glass, the two rods in it, and the pipes from its head to the tanks
        S.turned([[0.24, 0.18], [0.25, 0.3], [0.2, 0.33]], low ? 8 : 14, COPPER); S.turned([[0.2, 1.3], [0.24, 1.33], [0.24, 1.4], [0.1, 1.5], [0, 1.5]], low ? 8 : 14, COPPER, undefined, undefined, 1, flat);
        pipe(S, bow([-0.09, 1.46, 0], [-0.68, 1.22, 0], 0.26, low ? 3 : 7), 0.032, COPPER); pipe(S, bow([0.09, 1.46, 0], [0.7, 1.16, 0], 0.26, low ? 3 : 7), 0.032, COPPER);
        for (const [x, c] of [[-0.075, BRIGHT], [0.075, BRASS]]) S.stick([x, 0.33, 0], [x, 1.12, 0], 0.018, 0.018, 5, c, flat);
        // the box with the switch, its wire coiled beside it, and where the bottles stand
        S.box(0.36, 0.3, 0.14, '#3f8a5c', [0.05, 0.36, 0.38], [-0.2, 0, 0], flat); if (!low) { S.box(0.1, 0.1, 0.02, CREAM, [-0.05, 0.4, 0.456], [-0.2, 0, 0], flat); S.stick([0.12, 0.36, 0.45], [0.15, 0.44, 0.5], 0.012, 0.012, 4, RED, flat); for (let k = 0; k < 3; k++) S.add(new THREE.TorusGeometry(0.11, 0.016, 4, 11).rotateX(Math.PI / 2), COPPER, [-0.32, 0.215 + k * 0.03, 0.34], undefined, 1, flat); }
        S.box(0.4, 0.05, 0.34, STEEL, [0.55, 0.215, 0.32], undefined, flat);
      });
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.98, low ? 8 : 14), new THREE.MeshStandardMaterial({ color: '#8fdcf0', emissive: '#2c86a8', emissiveIntensity: 0.25, transparent: true, opacity: 0.5, roughness: 0.15, flatShading: true, depthWrite: false })); glass.name = 'glass'; glass.userData.own = true;
      return group(mesh(body, 'body'), put(glass, 0, 0.82, 0), put(lamp(new THREE.SphereGeometry(0.035, 6, 5), 'lamp', '#8dff9a'), 0.14, 0.53, 0.4));
    },
    show(view, dt, t, s) {
      const k = s.work, g = view.part('glass'), n = view.low ? 5 : 12; if (g) g.material.emissiveIntensity = 0.25 + k * (0.75 + 0.15 * Math.sin(t * 5)); shine(view, 'lamp', s.power > 0.02 ? 0.6 + s.power * 0.6 : 0);
      if (k > 0.03) { for (let i = 0; i < n; i++) { const u = (t * (0.55 + 0.1 * (i % 3)) + i / n) % 1, blue = i % 3 > 0, p = at(view, (blue ? -1 : 1) * 0.085 + Math.sin(t * 4 + i * 2) * 0.02, 0.38 + u * 0.86, Math.cos(i * 2.4) * 0.07); puff(light, p.x, p.y, p.z, 0.05 + 0.03 * u, k * 0.9 * (1 - u * 0.4), blue ? 0.75 : 1, blue ? 0.93 : 0.78, blue ? 1 : 0.72); } halo(view, 0, 0.85, 0, 1.7, k * (0.14 + 0.3 * s.night), 0.45, 0.8, 1); }
      layGoods(view, s, [[0.46, 0.24, 0.32, 0.2], [0.64, 0.24, 0.32, 0.9]]);
    },
  },
};
/** For tools: how many triangles a station's model has, whole and cheap. */
export const stationTris = (id, low) => { let n = 0; LOOKS[id].make(low).traverse((o) => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return n; };
export const puffView = () => (smoke ? { smoke: smoke.n, light: light.n } : null);
