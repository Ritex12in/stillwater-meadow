// Buildings made in code for the biomes (the owner: buildings are welcome where they match their
// place): pagodas in the blossom valleys, a castle on a hill in the plains, ruined arches in the
// plains and the desert, huts on stilts in the swamp, a windmill on the windy heights. Each is built
// once per variant from simple parts, then fused into one mesh per material (a few draw calls),
// and set down whole at its site like the shrine.
import * as THREE from 'three';
import { BufferGeometryUtils } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAU, mulberry32 } from '../core/math.js';
import { std, weatherize, addWind, cutoutDepth, blossomGlow } from '../core/materials.js';
import { cherryOld } from './proctrees.js';
import { palm } from './makers.js';

let M = null;
/** The shared materials (made once). */
export function buildingMats() {
  if (M) return M;
  const w = (c, o = {}) => weatherize(std(c, Object.assign({ flatShading: true }, o)), 'std');
  M = {
    stone: w('#a7a296'), darkStone: w('#7d786e'), sand: w('#d9b47c'), plaster: w('#efe6d4'), wood: w('#7a5236'), darkWood: w('#4f3726'),
    red: w('#c13b2b', { flatShading: false }), slate: w('#4a5a6a'), redRoof: w('#a8452f'), tealRoof: w('#3e6b66'), thatch: w('#b89a5a'),
    gold: std('#d9b24a', { metalness: 0.5, roughness: 0.4 }), cloth: w('#efe9dc', { side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: '#2b3540', emissive: '#ffb45e', emissiveIntensity: 0 }), // (windows: lit at dusk)
    paper: new THREE.MeshStandardMaterial({ color: '#8a6a45', emissive: '#ffb45e', emissiveIntensity: 0.9 }), // (a pagoda's paper windows: warm by day too, as in the owner's picture of the valley; brighter at dusk)
  };
  return M;
}

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const cyl = (r0, r1, h, n, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z);
const cone = (r, h, n, x = 0, y = 0, z = 0) => new THREE.ConeGeometry(r, h, n).translate(x, y + h / 2, z);
/** A square roof whose slopes sweep up at the eaves (as the shrine's). */
function sweptRoof(reach, rise, sx = 1, sz = 1) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(reach * t, rise * (1 - t) ** 2.1 + 0.16 * t ** 6)); }
  return new THREE.LatheGeometry(pts, 4).rotateY(Math.PI / 4).scale(sx, 1, sz);
}

/** Collects geometry by material, then fuses it into one mesh each. */
export class Kit {
  constructor() { this.parts = new Map(); }
  add(mat, geo, cast = true) { const k = mat.uuid + (cast ? 'c' : 'n'); if (!this.parts.has(k)) this.parts.set(k, { mat, cast, geos: [] }); this.parts.get(k).geos.push(geo.index ? geo.toNonIndexed() : geo); return this; }
  build() {
    const g = new THREE.Group();
    for (const { mat, cast, geos } of this.parts.values()) {
      geos.forEach((q) => Object.keys(q.attributes).forEach((a) => { if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); }));
      const m = new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(geos), mat);
      m.castShadow = cast; m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }
}

// ───────────── a pagoda (the blossom valleys) ─────────────
/** A tiered pagoda: a stone base, then three to five storeys, each smaller, under sweeping roofs; a gold finial. About 10-16 m tall. */
export function pagoda(variant = 0) {
  const R = mulberry32(7700 + variant * 13), m = buildingMats(), k = new Kit();
  const tiers = 3 + Math.floor(R() * 3), roof = R() < 0.5 ? m.tealRoof : m.redRoof;
  let w = 5.2, y = 0;
  k.add(m.stone, box(w + 1.6, 0.9, w + 1.6, 0, 0, 0));
  for (let i = 0; i < 3; i++) k.add(m.stone, box(2.2, 0.3, 0.6, 0, i * 0.3, w / 2 + 1.1 + (2 - i) * 0.5)); // steps
  y = 0.9;
  for (let t = 0; t < tiers; t++) {
    const h = t === 0 ? 2.6 : 1.7;
    k.add(m.plaster, box(w, h, w, 0, y, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(m.red, cyl(0.16, 0.16, h, 8, sx * w / 2, y, sz * w / 2));
    k.add(m.red, box(w + 0.3, 0.22, w + 0.3, 0, y + h - 0.22, 0));
    if (t === 0) k.add(m.darkWood, box(1.3, 1.9, 0.12, 0, y, w / 2 + 0.01)); // the door
    k.add(m.paper, box(0.8, 0.5, 0.06, -w / 4, y + h * 0.5, w / 2 + 0.02), false); k.add(m.paper, box(0.8, 0.5, 0.06, w / 4, y + h * 0.5, w / 2 + 0.02), false);
    y += h;
    k.add(roof, sweptRoof(w * 0.95, 1.3 - t * 0.1).translate(0, y, 0));
    y += 0.55;
    w *= 0.78;
  }
  k.add(m.gold, cyl(0.12, 0.05, 2.2, 6, 0, y, 0));
  for (let i = 0; i < 4; i++) k.add(m.gold, new THREE.TorusGeometry(0.22 - i * 0.03, 0.04, 4, 8).rotateX(Math.PI / 2).translate(0, y + 0.4 + i * 0.35, 0));
  return { group: k.build(), radius: 5.2, height: y + 2.2 };
}

// ───────────── a castle (a hill in the plains; an ice castle in the highlands) ─────────────
/** A small castle: a square of curtain walls with battlements, round corner towers with pointed roofs, a tall keep, a gate. About 30 m across. */
export function castle(variant = 0, ice = false) {
  const R = mulberry32(7900 + variant * 17), m = buildingMats(), k = new Kit();
  const wall = ice ? m.plaster : m.stone, roof = ice ? m.tealRoof : R() < 0.5 ? m.slate : m.tealRoof, S = 12 + R() * 4, H = 6 + R() * 2;
  // walls, with battlements along their tops
  for (const [x, z, w, d] of [[0, -S, 2 * S, 1.6], [0, S, 2 * S, 1.6], [-S, 0, 1.6, 2 * S], [S, 0, 1.6, 2 * S]]) {
    const gate = z === S;
    if (gate) { k.add(wall, box(S - 2.2, H, d, -(S + 2.2) / 2, 0, z)); k.add(wall, box(S - 2.2, H, d, (S + 2.2) / 2, 0, z)); k.add(wall, box(4.4, H - 4.2, d, 0, 4.2, z)); k.add(m.darkWood, box(4.2, 4.2, 0.3, 0, 0, z + 0.2)); }
    else k.add(wall, box(w, H, d, x, 0, z));
    const n = Math.floor((w > d ? w : d) / 1.6);
    for (let i = 0; i < n; i += 2) { const t = (i + 0.5) / n - 0.5; k.add(wall, box(0.8, 0.8, 0.8, x + (w > d ? t * w : 0), H, z + (w > d ? 0 : t * d))); }
  }
  // corner towers
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const th = H + 4 + R() * 3;
    k.add(wall, cyl(2.6, 2.3, th, 10, sx * S, 0, sz * S));
    k.add(roof, cone(3, 4.5 + R() * 2, 10, sx * S, th, sz * S));
    k.add(m.glass, box(0.5, 1, 0.1, sx * S, th - 2.5, sz * S + 2.3 * Math.sign(sz)), false);
  }
  // the keep
  const kh = H + 9 + R() * 5;
  k.add(wall, box(9, kh, 9, 0, 0, -2));
  k.add(roof, sweptRoof(6.8, 4, 1, 1).translate(0, kh, -2));
  const th = kh + 6;
  k.add(wall, cyl(1.8, 1.6, th, 10, 3, 0, -5));
  k.add(roof, cone(2.4, 5, 10, 3, th, -5));
  k.add(m.gold, cyl(0.06, 0.06, 2.5, 4, 3, th + 5, -5));
  k.add(m.cloth, new THREE.PlaneGeometry(1.6, 0.9).translate(0.8, th + 6.9, -5), false); // a pennant
  for (let i = 0; i < 6; i++) k.add(m.glass, box(0.7, 1.2, 0.1, -3 + (i % 3) * 3, H + 2 + Math.floor(i / 3) * 4, 2.55), false);
  return { group: k.build(), radius: S + 3, height: th + 7 };
}

// ───────────── the hearts of the regions (docs/beauty-and-discovery.md step 8) ─────────────
// Each heart is made for its own site (world/landmarks.js, as the ruins are): a landmark and the things round it,
// each set on the ground where it stands (`ground(lx, lz)`: the ground's height there, less the site's, in the site's
// own turned frame). `low`: the Low graphics' lighter form. The palace has a far form: a few plain shapes in their own colours.
/** A far form: a few plain shapes, each in its colour, as one mesh (world/landmarks.js shows it beyond the near reach). */
function farOf(add) {
  if (!M.far) M.far = std('#ffffff', { flatShading: true, vertexColors: true });
  const geos = [], C = new THREE.Color();
  add((geo, color = '#8e877b') => { const g = geo.index ? geo.toNonIndexed() : geo; Object.keys(g.attributes).forEach((a) => { if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); }); C.set(color); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([C.r, C.g, C.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); geos.push(g); });
  const m = new THREE.Mesh(BufferGeometryUtils.mergeBufferGeometries(geos), M.far); m.castShadow = false; m.receiveShadow = true;
  return m; // (one mesh, each part in its own colour: landmarks.js disposes of its geometry)
}
/** A palm for the hearts (makers.js palm's shape), in plain colours. */
export function palmInto(k, v, x, y, z, s = 1) {
  if (!M.palmT) { M.palmT = weatherize(std('#8a6a4a', { flatShading: true }), 'std'); M.palmC = weatherize(new THREE.MeshLambertMaterial({ color: '#5f8f3a', side: THREE.DoubleSide }), 'lam'); }
  const p = palm(v);
  const strip = (g) => { Object.keys(g.attributes).forEach((a) => { if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); }); return g.scale(s, s, s).translate(x, y, z); };
  k.add(M.palmT, strip(p.trunk)); k.add(M.palmC, strip(p.crown));
}
/**
 * The desert's heart: a domed palace over an oasis (the owner's "golden oasis at sunset"): a raised terrace, white
 * walls with a pointed doorway and lit windows, a great gold dome on a drum, four slender towers with small domes and
 * gold finials, a pool of clear water before it ringed with stone and palms, and tents by the water. Front toward +z.
 * Low: the towers and domes with fewer sides, no window rows, half the palms, one tent.
 */
export function oasisPalace(variant = 0, low = false, ground = () => 0) {
  const R = mulberry32(10100 + variant * 61), m = buildingMats(), k = new Kit(), seg = low ? 8 : 16;
  if (!M.dome) { M.dome = std('#d9ae5a', { metalness: 0.35, roughness: 0.45, flatShading: false }); M.oasis = new THREE.MeshStandardMaterial({ color: '#2f9fae', roughness: 0.08, metalness: 0.2, emissive: '#0d4a55', emissiveIntensity: 0.25 }); M.tent = weatherize(std('#e9d9b8', { flatShading: true, side: THREE.DoubleSide }), 'std'); M.tentB = weatherize(std('#b24a3a', { flatShading: true, side: THREE.DoubleSide }), 'std'); }
  const W = 18 + R() * 3, D = 12 + R() * 2, H = 6.5 + R(), PZ = -6;
  k.add(m.sand, box(W + 6, 1.1, D + 6, 0, 0, PZ));
  for (let i = 0; i < 5; i++) k.add(m.sand, box(5, 0.22, 0.6, 0, i * 0.22, PZ + D / 2 + 3 + 0.6 * (5 - i))); // (steps up from the pool)
  k.add(m.plaster, box(W, H, D, 0, 1.1, PZ));
  k.add(m.sand, box(W + 0.4, 0.5, D + 0.4, 0, 1.1 + H, PZ));
  k.add(m.darkWood, box(2.4, 3.6, 0.2, 0, 1.1, PZ + D / 2 + 0.02));
  k.add(m.sand, cone(1.7, 1.6, 4, 0, 4.7, PZ + D / 2 + 0.05).scale(1, 1, 0.12)); // (the pointed arch over the door)
  if (!low) for (let i = 0; i < 8; i++) { const x = -W / 2 + 2 + (i % 4) * ((W - 4) / 3) + (i % 4 > 1 ? 0.0 : 0); if (Math.abs(x) < 2) continue; k.add(m.glass, box(0.8, 1.4, 0.1, x, 1.1 + 1.6 + Math.floor(i / 4) * 2.4, PZ + D / 2 + 0.03), false); }
  // the great dome on its drum
  const DR = Math.min(W, D) * 0.36, drumH = 2.2, top = 1.1 + H + 0.5;
  k.add(m.plaster, cyl(DR + 0.2, DR + 0.2, drumH, seg, 0, top, PZ));
  k.add(M.dome, new THREE.SphereGeometry(DR, seg, low ? 6 : 12, 0, TAU, 0, Math.PI / 2).scale(1, 1.25, 1).translate(0, top + drumH, PZ));
  k.add(M.dome, cone(0.5, 1.6, seg / 2, 0, top + drumH + DR * 1.25 - 0.1, PZ));
  k.add(m.gold, cyl(0.07, 0.07, 1.6, 4, 0, top + drumH + DR * 1.25 + 1.4, PZ));
  // four towers
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (W / 2 + 1.2), z = PZ + sz * (D / 2 + 1.2), th = H + 7 + R() * 2;
    k.add(m.plaster, cyl(1.0, 0.85, th, seg / 2, x, 1.1, z));
    k.add(m.sand, cyl(1.25, 1.25, 0.4, seg / 2, x, 1.1 + th * 0.72, z));
    k.add(M.dome, new THREE.SphereGeometry(1.05, seg / 2, low ? 4 : 6, 0, TAU, 0, Math.PI / 2).scale(1, 1.4, 1).translate(x, 1.1 + th, z));
    k.add(m.gold, cyl(0.05, 0.05, 1.2, 4, x, 1.1 + th + 1.3, z));
    if (!low) k.add(m.glass, box(0.35, 0.9, 0.1, x, 1.1 + th * 0.55, z + sz * 0.95), false);
  }
  // the oasis: a pool before the palace, a ring of stones, palms round it, tents by the water
  const PR = 8 + R() * 2, PZc = PZ + D / 2 + 3 + 3 + PR + 1;
  k.add(M.oasis, new THREE.CircleGeometry(PR, low ? 16 : 28).rotateX(-Math.PI / 2).translate(0, ground(0, PZc) + 0.1, PZc), false);
  const nStones = low ? 12 : 26;
  for (let i = 0; i < nStones; i++) { const a = (i / nStones) * TAU, x = Math.cos(a) * (PR + 0.3), z = PZc + Math.sin(a) * (PR + 0.3); k.add(m.sand, new THREE.DodecahedronGeometry(0.45 + R() * 0.3, 0).scale(1, 0.5, 1).translate(x, ground(x, z) + 0.05, z)); }
  const nPalms = low ? 4 : 9;
  for (let i = 0; i < nPalms; i++) { const a = (i / nPalms) * TAU + 0.3 + R() * 0.3, rr = PR + 2 + R() * 2.5, x = Math.cos(a) * rr, z = PZc + Math.sin(a) * rr; if (z < PZc - PR * 0.6 && Math.abs(x) < 4) continue; palmInto(k, Math.floor(R() * 8), x, ground(x, z) - 0.1, z, 0.95 + R() * 0.3); }
  const tents = low ? [[PR + 6, PZc + 2]] : [[PR + 6, PZc + 2], [-(PR + 6.5), PZc - 1], [-(PR + 4), PZc + PR + 2]];
  tents.forEach(([x, z], i) => { const y = ground(x, z); k.add(i % 2 ? M.tentB : M.tent, new THREE.ConeGeometry(2.4, 2.6, 4).rotateY(Math.PI / 4 + i).translate(x, y + 1.3, z)); k.add(m.darkWood, box(0.08, 3.1, 0.08, x, y, z)); });
  const g = k.build();
  const outline = farOf((add) => { add(box(W + 6, 1.1, D + 6, 0, 0, PZ), '#d9b47c'); add(box(W, H, D, 0, 1.1, PZ), '#efe6d4'); add(new THREE.SphereGeometry(DR, 8, 5, 0, TAU, 0, Math.PI / 2).scale(1, 1.25, 1).translate(0, top + drumH, PZ), '#d9ae5a'); add(cyl(DR, DR, drumH, 8, 0, top, PZ), '#efe6d4'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (W / 2 + 1.2), z = PZ + sz * (D / 2 + 1.2), th = H + 8; add(cyl(1, 0.85, th, 6, x, 1.1, z), '#efe6d4'); add(cone(1.05, 1.6, 6, x, 1.1 + th, z), '#d9ae5a'); } add(new THREE.CircleGeometry(PR, 12).rotateX(-Math.PI / 2).translate(0, ground(0, PZc) + 0.1, PZc), '#2f9fae'); });
  const blocks = [[0, PZ, Math.min(W, D) / 2 + 1], [-W / 3, PZ, D / 2 + 0.5], [W / 3, PZ, D / 2 + 0.5], [0, PZc, PR - 0.5]];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) blocks.push([sx * (W / 2 + 1.2), PZ + sz * (D / 2 + 1.2), 1.3]);
  tents.forEach(([x, z]) => blocks.push([x, z, 1.8]));
  return { group: g, outline, radius: Math.max(W, D) / 2 + 4, height: top + drumH + DR * 1.25 + 3, blocks };
}
/** A burnt tree: a black trunk and bare limbs, embers glowing on their tips (the volcanic country's own). */
function burntTreeInto(k, R, x, y, z, low) {
  if (!M.char) { M.char = std('#24201d', { flatShading: true }); M.ember = new THREE.MeshStandardMaterial({ color: '#ff7a2a', emissive: '#ff4a10', emissiveIntensity: 1.4 }); }
  const h = 4 + R() * 3;
  k.add(M.char, cyl(0.32, 0.12, h, 6, x, y - 0.2, z));
  const n = low ? 2 : 4;
  for (let i = 0; i < n; i++) { const a = R() * TAU, up = h * (0.45 + R() * 0.45), L = 1.2 + R() * 1.4, ex = x + Math.cos(a) * L, ez = z + Math.sin(a) * L, ey = y + up + L * 0.6; k.add(M.char, beam(x, y + up, z, ex, ey, ez, 0.12)); k.add(M.ember, new THREE.OctahedronGeometry(0.13, 0).translate(ex, ey, ez), false); }
  k.add(M.ember, new THREE.OctahedronGeometry(0.16, 0).translate(x, y + h - 0.1, z), false);
}
/** A broken arch: two piers, one still carrying a stub of the arch. */
function brokenArchInto(k, mat, x, y, z, turn, s = 1) {
  const cs = Math.cos(turn), sn = Math.sin(turn), at = (u) => [x + u * cs, z - u * sn];
  for (const [u, h] of [[-2.2 * s, 5.2 * s], [2.2 * s, 3.4 * s]]) { const [px, pz] = at(u); k.add(mat, box(1.1 * s, h, 1.1 * s, 0, 0, 0).rotateY(turn).translate(px, y - 0.3, pz)); }
  for (let i = 0; i < 4; i++) { const a = (i / 6) * Math.PI, u = -2.2 * s + (1 - Math.cos(a)) * 2.2 * s, h = 5.2 * s + Math.sin(a) * 1.4 * s, [px, pz] = at(u); k.add(mat, box(0.95 * s, 0.7 * s, 1.0 * s, 0, 0, 0).rotateZ(-a * 0.6).rotateY(turn).translate(px, y + h - 0.6, pz)); }
}
/**
 * The volcanic country's heart: a stone bridge over a river of fire (the owner's pictures: black and orange). A channel
 * of glowing lava crosses the site between banks of black rock; an arched bridge of dark stone spans it with parapets
 * and lanterns; ruined arches stand by it and burnt trees glow at their tips. The bridge stands for looking at (the
 * lava is not to be crossed). Low: fewer rocks, one ruined arch, fewer limbs.
 */
export function lavaBridge(variant = 0, low = false, ground = () => 0) {
  const R = mulberry32(10300 + variant * 67), m = buildingMats(), k = new Kit();
  if (!M.lavaFlow) M.lavaFlow = new THREE.MeshStandardMaterial({ color: '#ff6a1f', emissive: '#ff3c0a', emissiveIntensity: 1.5, roughness: 0.55 });
  if (!M.basalt) M.basalt = std('#2c2a2d', { flatShading: true });
  const L = 40, CW = 6 + R() * 1.5; // (the channel runs along x through the middle; the bridge along z over it)
  k.add(M.lavaFlow, new THREE.PlaneGeometry(L, CW, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.06, 0), false);
  const nR = low ? 18 : 44;
  for (let i = 0; i < nR; i++) { const side = i % 2 ? 1 : -1, x = -L / 2 + (i / nR) * L + R() * 1.2, z = side * (CW / 2 + 0.3 + R() * 0.8), s = 0.5 + R() * 0.7; k.add(M.basalt, new THREE.DodecahedronGeometry(s, 0).scale(1.3, 0.6, 1).translate(x, ground(x, z) + s * 0.15, z)); }
  // the bridge: an arched deck of stone blocks, two piers on the banks, parapets, a lantern at each end
  const span = CW + 3, rise = 2.2, n = low ? 7 : 13, BW = 3;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, z0 = -span / 2 + t0 * span, z1 = -span / 2 + t1 * span, y0 = 0.4 + rise * Math.sin(Math.PI * t0), y1 = 0.4 + rise * Math.sin(Math.PI * t1);
    k.add(m.darkStone, beam(0, y0, z0, 0, y1, z1, 0.5).scale(BW / 0.5, 1, 1));
    k.add(m.darkStone, beam(-BW / 2, y0 + 0.5, z0, -BW / 2, y1 + 0.5, z1, 0.3));
    k.add(m.darkStone, beam(BW / 2, y0 + 0.5, z0, BW / 2, y1 + 0.5, z1, 0.3));
  }
  for (const sz of [-1, 1]) { k.add(m.darkStone, box(BW + 0.8, 1.0, 2.2, 0, -0.4, sz * (span / 2 + 0.8))); k.add(m.darkWood, box(0.14, 2.2, 0.14, BW / 2 + 0.3, 0, sz * (span / 2 + 0.9))); k.add(m.glass, box(0.34, 0.42, 0.34, BW / 2 + 0.3, 2.2, sz * (span / 2 + 0.9)), false); }
  // ruined arches and burnt trees about it
  const arches = low ? [[11, -9, 0.6]] : [[11, -9, 0.6], [-12, 8, 2.2], [-15, -10, 1.3]];
  for (const [x, z, a] of arches) brokenArchInto(k, M.basalt, x, ground(x, z), z, a, 1);
  const trees = low ? 3 : 6;
  for (let i = 0; i < trees; i++) { const a = R() * TAU, rr = 9 + R() * 9, x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (Math.abs(z) < CW / 2 + 2) continue; burntTreeInto(k, R, x, ground(x, z), z, low); }
  const g = k.build();
  const blocks = [];
  for (let x = -L / 2 + 2; x <= L / 2 - 2; x += 4) blocks.push([x, 0, CW / 2 + 0.6]);
  for (const [x, z] of arches) blocks.push([x - 2.2, z, 1], [x + 2.2, z, 1]);
  return { group: g, radius: 22, height: 9, blocks, steam: { r: 14 } }; // (no far form: it is low and small, drawn whole as the castles are)
}
/** A snowy cottage: stone walls, a steep roof under snow, a chimney, warm lit windows (round the snow fortress). */
export function cottageInto(k, R, x, y, z, turn, low) {
  const m = buildingMats(); if (!M.snowCap) M.snowCap = weatherize(std('#f3f6fa', { flatShading: true }), 'std');
  const W = 4 + R() * 1.2, D = 3.4 + R(), H = 2.4, rh = 2.1, put = (g) => g.rotateY(turn).translate(x, y, z);
  k.add(m.stone, put(box(W, H, D, 0, -0.3, 0)));
  k.add(m.darkWood, put(new THREE.CylinderGeometry(0.01, (W + 0.8) * 0.72, rh, 4, 1).rotateY(Math.PI / 4).scale(1, 1, D / W).translate(0, H - 0.3 + rh / 2, 0)));
  k.add(M.snowCap, put(new THREE.CylinderGeometry(0.01, (W + 0.9) * 0.72, rh * 0.55, 4, 1).rotateY(Math.PI / 4).scale(1, 1, D / W).translate(0, H - 0.3 + rh - rh * 0.27 + 0.04, 0)));
  k.add(m.stone, put(box(0.6, 1.4, 0.6, W * 0.28, H + 0.6, -D * 0.2)));
  k.add(m.darkWood, put(box(0.9, 1.6, 0.1, -W * 0.22, -0.3, D / 2 + 0.02)));
  k.add(m.glass, put(box(0.7, 0.6, 0.08, W * 0.22, 0.9, D / 2 + 0.03)), false);
  if (!low) k.add(m.glass, put(box(0.08, 0.6, 0.7, W / 2 + 0.03, 0.9, 0)), false);
}
/**
 * The meadow's and the snow's hearts: the castle (or the ice castle) with what stands round it: two windmills and a
 * ruined arch on the slopes about a meadow castle; three snowy cottages with lit windows below a snow fortress.
 * `spots`: the places round it the site chose (world/landmarks.js, on gentle ground), in its own turned frame with
 * their ground's height. Low: one windmill, two cottages.
 */
export function castleHeart(variant = 0, ice = false, low = false, spots = []) {
  const base = castle(variant, ice), R = mulberry32(10500 + variant * 71), k = new Kit(), spin = [], blocks = [];
  const S = base.radius - 3; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; blocks.push([Math.cos(a) * S, Math.sin(a) * S, 2]); } blocks.push([0, -2, 6]);
  if (ice) spots.slice(0, low ? 2 : 3).forEach((p) => { cottageInto(k, R, p.x, p.y, p.z, p.turn, low); blocks.push([p.x, p.z, 2.6]); });
  else {
    spots.filter((p) => p.mill).slice(0, low ? 1 : 2).forEach((p) => { const w = windmill(Math.floor(R() * 2)); w.group.position.set(p.x, p.y - 0.15, p.z); w.group.rotation.y = p.turn; base.group.add(w.group); spin.push(w.sails); blocks.push([p.x, p.z, 3.2]); });
    const a = spots.find((p) => p.arch); if (a) { brokenArchInto(k, buildingMats().stone, a.x, a.y, a.z, a.turn, 0.9); blocks.push([a.x - 2, a.z, 0.9], [a.x + 2, a.z, 0.9]); }
  }
  if (k.parts.size) base.group.add(k.build());
  return Object.assign(base, { spin, blocks });
}

// (the ruins of the plains and the desert are made in world/ruins.js, each its own)

// ───────────── a hut on stilts (the swamp) ─────────────
/** A wooden hut on stilts over the water: a deck, plank walls, a steep thatched roof, a lit window, a ladder. */
export function stiltHut(variant = 0) {
  const R = mulberry32(8500 + variant * 29), m = buildingMats(), k = new Kit();
  const W = 4 + R() * 1.5, D = 3.6 + R(), lift = 1.8 + R() * 0.8, H = 2.4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(m.darkWood, cyl(0.16, 0.14, lift + 0.4, 6, sx * (W / 2 + 0.4), -0.4, sz * (D / 2 + 0.4)));
  k.add(m.wood, box(W + 1.4, 0.2, D + 1.4, 0, lift, 0));
  k.add(m.wood, box(W, H, D, 0, lift + 0.2, 0));
  k.add(m.darkWood, box(0.9, 1.7, 0.1, 0, lift + 0.2, D / 2 + 0.02));
  k.add(m.glass, box(0.7, 0.6, 0.08, W / 4, lift + 1.2, D / 2 + 0.03), false);
  const roofH = 2.2 + R() * 0.8;
  k.add(m.thatch, new THREE.ConeGeometry(Math.max(W, D) * 0.85, roofH, 4).rotateY(Math.PI / 4).scale(W / Math.max(W, D), 1, D / Math.max(W, D)).translate(0, lift + 0.2 + H + roofH / 2 - 0.1, 0));
  for (let i = 0; i < 6; i++) k.add(m.darkWood, box(0.7, 0.06, 0.06, 0, i * (lift / 6), D / 2 + 1.2)); // the ladder's rungs
  for (const sx of [-0.35, 0.35]) k.add(m.darkWood, box(0.07, lift + 0.4, 0.07, sx, 0, D / 2 + 1.2));
  return { group: k.build(), radius: Math.max(W, D) / 2 + 2, height: lift + H + roofH };
}

// ───────────── a ship at anchor (the coast) ─────────────
/** A sailing ship riding at anchor: a pointed hull, a deck and a cabin aft, one or two masts with sails. About 15 m long. */
export function ship(variant = 0) {
  const R = mulberry32(9100 + variant * 37), m = buildingMats(), k = new Kit();
  const L = 13 + R() * 4, W = 3.6 + R() * 0.8, masts = variant % 2 ? 2 : 1;
  const hull = new THREE.Shape();
  hull.moveTo(-W / 2, -L / 2); hull.lineTo(W / 2, -L / 2); hull.quadraticCurveTo(W / 2 + 0.3, L * 0.2, 0, L / 2); hull.quadraticCurveTo(-W / 2 - 0.3, L * 0.2, -W / 2, -L / 2);
  // the hull's outline, extruded: the hull itself, a red band round it, and the deck inside it
  const slab = (sc, depth, top) => new THREE.ExtrudeGeometry(hull, { depth, bevelEnabled: false }).rotateX(Math.PI / 2).scale(sc, 1, sc).translate(0, top, 0);
  k.add(m.darkWood, slab(1, 2.4, 1.3));
  k.add(m.red, slab(1.025, 0.28, 0.95));
  k.add(m.wood, slab(0.93, 0.12, 1.36));
  k.add(m.wood, box(W * 0.8, 1.6, L * 0.2, 0, 1.4, -L * 0.36));
  k.add(m.glass, box(0.6, 0.5, 0.08, 0, 2.2, -L * 0.26 + 0.02), false);
  for (let i = 0; i < masts; i++) {
    const z = masts === 1 ? L * 0.05 : (i ? L * 0.22 : -L * 0.1), H = 9 + R() * 2 - i * 1.5;
    k.add(m.darkWood, cyl(0.16, 0.11, H, 6, 0, 1.3, z));
    k.add(m.darkWood, box(W * 1.1, 0.12, 0.12, 0, 1.3 + H * 0.82, z));
    k.add(m.darkWood, box(W * 0.9, 0.1, 0.1, 0, 1.3 + H * 0.4, z));
    k.add(m.cloth, new THREE.PlaneGeometry(W * 1.05, H * 0.4).translate(0, 1.3 + H * 0.61, z + 0.15), false);
  }
  k.add(m.red, new THREE.PlaneGeometry(0.9, 0.5).translate(0.45, 1.3 + 10.2, L * 0.05 + 0.05), false);
  return { group: k.build(), radius: W / 2 + 1, height: 12 };
}

// ───────────── a windmill (the windy heights) ─────────────
/** A windmill: a tapering stone tower, a turning cap of thatch, four sails. `sails` is the part that turns. */
export function windmill(variant = 0) {
  const R = mulberry32(8700 + variant * 31), m = buildingMats(), k = new Kit(), s = new Kit();
  const H = 8 + R() * 2;
  k.add(m.plaster, cyl(3, 2.1, H, 12));
  k.add(m.darkWood, box(1.2, 2, 0.2, 0, 0, 2.9));
  k.add(m.glass, box(0.6, 0.8, 0.1, 0, H * 0.6, 2.5), false);
  k.add(m.thatch, cone(2.6, 2.6, 12, 0, H, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    s.add(m.darkWood, new THREE.BoxGeometry(0.18, 5.6, 0.12).translate(0, 2.8, 0).rotateZ(a));
    s.add(m.cloth, new THREE.PlaneGeometry(1.3, 4.6).translate(0.75, 3.1, 0).rotateZ(a), false);
  }
  const sails = s.build();
  sails.position.set(0, H - 0.4, 3.1);
  const g = k.build();
  g.add(sails);
  return { group: g, sails, radius: 4, height: H + 6 };
}

// ───────────── places to find ─────────────
/** A ring of standing stones on a hilltop, a flat altar stone in the middle; runes on the stones glow at night. */
export function stoneCircle(variant = 0) {
  const R = mulberry32(8900 + variant * 37), m = buildingMats(), k = new Kit();
  const n = 7 + Math.floor(R() * 5), r = 6 + R() * 3;
  if (!M.rune) M.rune = new THREE.MeshStandardMaterial({ color: '#2a3a44', emissive: '#7fe3ff', emissiveIntensity: 0 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R() * 0.15, h = 2.4 + R() * 1.6, w = 0.9 + R() * 0.4, lean = (R() - 0.5) * 0.12;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    k.add(m.darkStone, new THREE.BoxGeometry(w, h, 0.6).translate(0, h / 2, 0).rotateZ(lean).rotateY(-a + Math.PI / 2).translate(x, -0.2, z));
    k.add(M.rune, new THREE.PlaneGeometry(0.35, 0.9).translate(0, h * 0.55, 0.31).rotateY(-a - Math.PI / 2).translate(x * 0.98, -0.2, z * 0.98), false);
  }
  k.add(m.stone, box(2.2, 0.7, 1.2, 0, 0, 0));
  return { group: k.build(), radius: r + 1.5, height: 4 };
}
/**
 * A waystone (features/waypoints.js): a tall leaning stone on a ring of small ones, a rune cut into
 * each broad face. Asleep, the runes are dark (they glow a little at night, as the circles' do); woken,
 * the bright runes show instead (`on`, its own mesh, shown by world/landmarks.js).
 */
export function waystone(variant = 0) {
  const R = mulberry32(9700 + variant * 53), m = buildingMats(), k = new Kit();
  if (!M.rune) M.rune = new THREE.MeshStandardMaterial({ color: '#2a3a44', emissive: '#7fe3ff', emissiveIntensity: 0 });
  if (!M.wayOn) M.wayOn = new THREE.MeshStandardMaterial({ color: '#bff4ff', emissive: '#7fe3ff', emissiveIntensity: 1.6 });
  const h = 3.1 + R() * 0.9, w = 1.0 + R() * 0.25, d = 0.55, lean = (R() - 0.5) * 0.1, sink = 0.15;
  // the stone: a slab, broader than it is thick, narrowing to its top
  k.add(m.darkStone, new THREE.CylinderGeometry(0.55, 0.8, h, 4).rotateY(Math.PI / 4).scale(w, 1, d).translate(0, h / 2 - sink, 0).rotateZ(lean));
  k.add(m.stone, cyl(1.45, 1.3, 0.22, 9, 0, -0.08, 0));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + R() * 0.5, q = 0.2 + R() * 0.16; k.add(m.stone, new THREE.DodecahedronGeometry(q, 0).scale(1, 0.7, 1).translate(Math.cos(a) * 1.25, 0.16, Math.sin(a) * 1.25)); }
  // the runes: three strokes and a dot up each broad face, lying on the face (which leans in toward the top):
  // dark ones, and a hair in front of them bright ones
  const face = (y) => d * (0.566 - 0.177 * ((y + sink) / h)), tilt = -Math.atan((d * 0.177) / h);
  for (const side of [0, Math.PI]) for (const [mat, off] of [[M.rune, 0.012], [M.wayOn, 0.024]]) {
    const put = (g, x, y) => k.add(mat, g.rotateX(tilt).translate(x, y, face(y) + off).rotateY(side).rotateZ(lean), false);
    put(new THREE.PlaneGeometry(0.1, h * 0.4), 0, h * 0.48);
    put(new THREE.PlaneGeometry(0.34, 0.09).rotateZ(0.6), 0.1, h * 0.6);
    put(new THREE.PlaneGeometry(0.34, 0.09).rotateZ(-0.6), -0.1, h * 0.42);
    put(new THREE.CircleGeometry(0.085, 10), 0, h * 0.78);
  }
  const group = k.build();
  group.children.find((c) => c.material === M.wayOn).name = 'wayOn';
  return { group, radius: 1.5, height: h };
}
/** A cairn on a summit: a heap of stones stacked to a point, and a plain bench beside it looking out. */
export function cairn(variant = 0) {
  const R = mulberry32(9100 + variant * 41), m = buildingMats(), k = new Kit();
  let y = 0, r = 1.2;
  while (r > 0.2) { const n = Math.max(1, Math.round(r * 6)); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R(); k.add(m.stone, new THREE.DodecahedronGeometry(0.28 + R() * 0.12, 0).translate(Math.cos(a) * r * 0.7, y + 0.2, Math.sin(a) * r * 0.7)); } y += 0.32; r -= 0.18; }
  k.add(m.wood, box(1.8, 0.1, 0.45, 0, 0.45, 2.4)); for (const sx of [-0.75, 0.75]) k.add(m.darkWood, box(0.1, 0.45, 0.4, sx, 0, 2.4));
  return { group: k.build(), radius: 3.2, height: y + 0.5, seats: [{ x: 0, z: 2.4, rot: 0, top: 0.5 }] };
}
/** A timber beam from one point to another, `t` thick. */
const UP = new THREE.Vector3(0, 1, 0), BV = new THREE.Vector3(), BQ = new THREE.Quaternion(), BM = new THREE.Matrix4();
function beam(x0, y0, z0, x1, y1, z1, t) {
  BV.set(x1 - x0, y1 - y0, z1 - z0); const len = BV.length(); BV.multiplyScalar(1 / len);
  return new THREE.BoxGeometry(t, len, t).applyMatrix4(BM.makeRotationFromQuaternion(BQ.setFromUnitVectors(UP, BV))).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
/**
 * A lookout tower on an overlook (docs/beauty-and-discovery.md step 6 and step B, from the owner's "snowy lookout"
 * picture): four timber legs leaning in, braced crosswise, a railed platform at 6.5 to 8.5 m with a peaked roof on
 * corner posts, a lantern hung under it (lit at dusk with the windows), a ladder up the back, a flag, and a bench at its
 * foot. `low` (the Low graphics): one tier of braces, no slats in the railing, fewer rungs, no flag. `snowy`: snow on the
 * roof. Variants differ in height and roof (red tiles, slate, thatch).
 */
export function lookoutTower(variant = 0, low = false, snowy = false) {
  const R = mulberry32(9900 + variant * 59), m = buildingMats(), k = new Kit();
  if (!M.snowCap) M.snowCap = weatherize(std('#f3f6fa', { flatShading: true }), 'std');
  const H = 6.5 + (variant % 3) * 0.8 + R() * 0.5, foot = 1.9, top = 1.4, P = 1.9, PY = H + 0.22;
  const leg = (sx, sz, f) => [sx * (foot + (top - foot) * f), f * H, sz * (foot + (top - foot) * f)];
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of C) k.add(m.darkWood, beam(...leg(sx, sz, 0), ...leg(sx, sz, 1), 0.26));
  // braces crosswise on each face, and a ring beam at each tier's top
  const tiers = low ? [[0.12, 0.62]] : [[0.04, 0.5], [0.5, 0.96]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4];
    for (const [a, b] of tiers) {
      k.add(m.wood, beam(...leg(ax, az, a), ...leg(bx, bz, b), 0.13));
      if (!low) k.add(m.wood, beam(...leg(bx, bz, a), ...leg(ax, az, b), 0.13));
      k.add(m.wood, beam(...leg(ax, az, b), ...leg(bx, bz, b), 0.15));
    }
  }
  // the platform, its rim, and the railing
  k.add(m.wood, box(2 * P + 0.3, 0.22, 2 * P + 0.3, 0, H, 0));
  k.add(m.darkWood, box(2 * P + 0.42, 0.12, 2 * P + 0.42, 0, H - 0.04, 0));
  const RH = 1.0;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4];
    k.add(m.darkWood, box(0.14, RH, 0.14, ax * P, PY, az * P));
    k.add(m.darkWood, box(0.12, RH, 0.12, (ax + bx) / 2 * P, PY, (az + bz) / 2 * P));
    k.add(m.wood, beam(ax * P, PY + RH, az * P, bx * P, PY + RH, bz * P, 0.1));
    if (!low) {
      k.add(m.wood, beam(ax * P, PY + RH * 0.5, az * P, bx * P, PY + RH * 0.5, bz * P, 0.07));
      for (let j = 1; j < 8; j++) { if (j === 4) continue; const f = j / 8, x = (ax + (bx - ax) * f) * P, z = (az + (bz - az) * f) * P; k.add(m.wood, box(0.05, RH * 0.5, 0.05, x, PY, z)); }
    }
  }
  // the roof on its corner posts (the cone's four corners turned to the posts), snow on it in the cold
  const RP = 2.5, RR = P * 1.62, RHt = 1.5 + R() * 0.3, roofMat = [m.redRoof, m.slate, m.thatch][variant % 3];
  for (const [sx, sz] of C) k.add(m.darkWood, box(0.13, RP, 0.13, sx * (P - 0.08), PY, sz * (P - 0.08)));
  k.add(roofMat, new THREE.ConeGeometry(RR, RHt, 4).rotateY(Math.PI / 4).translate(0, PY + RP + RHt / 2, 0));
  k.add(m.darkWood, box(2 * P + 0.1, 0.12, 2 * P + 0.1, 0, PY + RP - 0.06, 0));
  if (snowy) { const rs = RR * 0.72, hs = RHt * 0.72; k.add(M.snowCap, new THREE.ConeGeometry(rs * 1.04, hs, 4).rotateY(Math.PI / 4).translate(0, PY + RP + RHt - hs / 2 + 0.06, 0)); }
  // a lantern hung under the roof
  k.add(m.darkWood, box(0.03, 0.4, 0.03, 0, PY + RP - 0.45, 0), false);
  k.add(m.glass, box(0.26, 0.32, 0.26, 0, PY + RP - 0.78, 0), false);
  // the ladder up the back (-z), from the ground to the platform's edge
  const lz0 = -(foot + 0.95), lz1 = -(P + 0.12), step = low ? 0.8 : 0.36;
  for (const lx of [-0.34, 0.34]) k.add(m.darkWood, beam(lx, 0, lz0, lx, PY + 0.9, lz1, 0.09));
  for (let y = 0.35; y < PY; y += step) { const z = lz0 + (lz1 - lz0) * (y / (PY + 0.9)); k.add(m.wood, box(0.68, 0.06, 0.07, 0, y, z)); }
  // a flag on the roof's peak
  if (!low) {
    const ty = PY + RP + RHt;
    k.add(m.darkWood, box(0.05, 1.3, 0.05, 0, ty - 0.1, 0));
    k.add(m.cloth, new THREE.CircleGeometry(0.42, 3).scale(1.25, 0.6, 1).translate(0.5, ty + 0.92, 0), false);
  }
  // a bench at its foot, looking out
  k.add(m.wood, box(1.8, 0.1, 0.45, 0, 0.45, 3.0)); for (const sx of [-0.75, 0.75]) k.add(m.darkWood, box(0.1, 0.45, 0.4, sx, 0, 3.0));
  return { group: k.build(), radius: 3.2, height: PY + RP + RHt + (low ? 0 : 1.2), seats: [{ x: 0, z: 3.0, rot: 0, top: 0.5 }] };
}
/** A hot spring in the snow: a round pool of milky blue water ringed by rocks (steam rises from it: world/landmarks.js). */
export function hotSpring(variant = 0) {
  const R = mulberry32(9300 + variant * 43), m = buildingMats(), k = new Kit();
  const r = 2.6 + R() * 0.8;
  if (!M.spring) M.spring = new THREE.MeshStandardMaterial({ color: '#8fd2d6', roughness: 0.15, metalness: 0.1, emissive: '#2a6c70', emissiveIntensity: 0.25 });
  k.add(M.spring, new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2).translate(0, 0.12, 0), false);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + R() * 0.2, s = 0.45 + R() * 0.35; k.add(m.darkStone, new THREE.DodecahedronGeometry(s, 0).scale(1, 0.6, 1).translate(Math.cos(a) * (r + 0.3), 0.1, Math.sin(a) * (r + 0.3))); }
  return { group: k.build(), radius: r + 1, height: 1, steam: { r }, seats: [0, 1, 2].map((i) => ({ x: Math.cos(i * 2.1) * (r - 0.8), z: Math.sin(i * 2.1) * (r - 0.8), rot: i * 2.1 + Math.PI / 2, top: -0.15, warm: true })) };
}

// ───────────── wonders ─────────────
/** A crystal grotto: great glowing crystal clusters round a sunken basin, and a pool at its heart. */
export function crystalGrotto(variant = 0) {
  const R = mulberry32(9500 + variant * 47), k = new Kit();
  if (!M.crystal) M.crystal = new THREE.MeshStandardMaterial({ color: '#9fe8ff', roughness: 0.15, metalness: 0.2, emissive: '#5fd0ff', emissiveIntensity: 0.4, flatShading: true });
  if (!M.crystalV) M.crystalV = new THREE.MeshStandardMaterial({ color: '#d6b0ff', roughness: 0.15, metalness: 0.2, emissive: '#b07cff', emissiveIntensity: 0.4, flatShading: true });
  const n = 9 + Math.floor(R() * 5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R() * 0.3, d = 9 + R() * 5, h = 3 + R() * 6, r = h * 0.16, tilt = 0.15 + R() * 0.35;
    const g = new THREE.CylinderGeometry(0.001, r, h * 0.25, 6).translate(0, h * 1.125, 0);
    const body = new THREE.CylinderGeometry(r, r * 1.1, h, 6).translate(0, h / 2, 0);
    for (const q of [g, body]) { q.rotateZ(-tilt); q.rotateY(-a); q.translate(Math.cos(a) * d, -0.4, Math.sin(a) * d); }
    const mat = R() < 0.6 ? M.crystal : M.crystalV;
    k.add(mat, body); k.add(mat, g);
  }
  if (!M.pool) M.pool = new THREE.MeshStandardMaterial({ color: '#163a4a', roughness: 0.08, metalness: 0.4, emissive: '#1e6a8a', emissiveIntensity: 0.5 });
  k.add(M.pool, new THREE.CircleGeometry(4.5, 20).rotateX(-Math.PI / 2).translate(0, 0.08, 0), false);
  return { group: k.build(), radius: 15, height: 10 };
}
/** The volcano's top: a glowing lava lake in its crater (the cone itself is the land: core/shape.js), and smoke. */
export function volcanoTop() {
  const k = new Kit();
  if (!M.lava) M.lava = new THREE.MeshStandardMaterial({ color: '#ff5a1f', emissive: '#ff3a0a', emissiveIntensity: 1.6, roughness: 0.6 });
  k.add(M.lava, new THREE.CircleGeometry(30, 24).rotateX(-Math.PI / 2).translate(0, 1.5, 0), false);
  return { group: k.build(), radius: 40, height: 10, steam: { r: 26 } };
}

/**
 * What stands on the heart of a blossom grove (core/shape.js: a terrace with a cliff before it): a
 * tall pagoda toward the back and a lesser one to one side, a stone lantern or two between. Local +z
 * is the way the cliff faces; the stream crosses the top on the other side from the lesser pagoda.
 */
const HEROS = []; // (one old cherry for each kind of heart: world/proctrees.js cherryOld(n))
/**
 * The great cherry at the seat of a heart's view (world/landmarks.js sets it down by the stream's end,
 * core/shape.js heartSeat): an old spreading tree grown from code (world/proctrees.js cherryOld), whose
 * trunk and boughs frame the falls from under it. It glows by night as the grove does.
 */
function greatCherry(n = 0) {
  const t = HEROS[n] || (HEROS[n] = cherryOld(n)), g = new THREE.Group();
  const blossom = blossomGlow(weatherize(addWind(std('#ffffff', { map: t.blossomTex, alphaTest: 0.5, side: THREE.DoubleSide, flatShading: false, vertexColors: true, emissive: '#ff8db4', emissiveIntensity: 0.14 }), 0.0007, null, null, 0.12), 'std')); // (a little light of its own: seen from beneath, its blossom was in its own shade and a third darker than the picture's)
  blossom.color.set(['#ff8db4', '#fff2f6', '#ff8db4', '#ffa0bf'][n]).multiply(new THREE.Color(1.5, 1.24, 1.34)); blossom.emissive.set(blossom.color).multiplyScalar(0.6); // (its heart's blossom colour: world/vegetation.js BLOSSOM_PALETTES)
  const bark = weatherize(std('#ffffff', { map: t.barkTex, flatShading: false, vertexColors: true }), 'std');
  [[t.blossom, blossom], [t.bark, bark]].forEach(([geo, mat]) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    if (mat === blossom) m.customDepthMaterial = cutoutDepth(t.blossomTex);
    g.add(m);
  });
  // (five bushes in flower by the seat: the group's last child, each set on its own ground by world/landmarks.js)
  const bushes = new THREE.Group();
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(t.bush, blossom); m.scale.setScalar(0.7 + 0.14 * ((i * 7) % 4)); m.rotation.y = i * 1.9; m.castShadow = true; m.customDepthMaterial = cutoutDepth(t.blossomTex); bushes.add(m); }
  g.userData.bushes = bushes;
  return g;
}
export function heartPlace(variant = 0) {
  // (four kinds of heart, each with its own pagodas and its own old cherry: the first two as they were)
  const off = variant < 2 ? 0 : variant * 11, g = new THREE.Group(), big = pagoda(variant < 2 ? variant : off), small = pagoda(2 + off), m = buildingMats(), k = new Kit();
  // (the two pagodas are the group's first two children: world/landmarks.js sets each at the lip of its own heart, core/shape.js heartLayout)
  big.group.position.set(0, 0, -11); big.group.scale.setScalar(1.25); // (half as big again as they were, all four: from the seat of the view they were toys beside the picture's)
  small.group.scale.setScalar(1.0); small.group.position.set(variant ? 19 : -19, 0, 5); small.group.rotation.y = variant ? -0.5 : 0.5;
  // stone lanterns by the way between them and at the cliff's edge
  for (const [x, z] of [[4.5, 2], [-4.5, 2], [4.5, -7], [-4.5, -7]]) { // (a court in the middle of the top, where the way up ends)
    k.add(m.stone, cyl(0.34, 0.28, 0.18, 6, x, 0, z)); k.add(m.stone, cyl(0.14, 0.11, 0.8, 6, x, 0.18, z)); k.add(m.stone, cyl(0.17, 0.29, 0.13, 6, x, 0.98, z));
    k.add(m.glass, box(0.3, 0.3, 0.3, x, 1.12, z), false); k.add(m.stone, cone(0.44, 0.28, 6, x, 1.44, z));
  }
  const tree = greatCherry(variant);
  const more = [0, 1].map((i) => { const p = pagoda(2 - i + off); p.group.scale.setScalar(0.95 - 0.07 * i); p.group.rotation.y = i ? 0.7 : -0.6; return p.group; }); // (two lesser ones, farther round the rim: core/shape.js heartLayout `more`)
  // (a great stone lantern by the water, across the pond from the seat: the group's last child, set down by world/landmarks.js)
  const kl = new Kit(), x = 0, z = 0;
  kl.add(m.stone, cyl(0.62, 0.52, 0.3, 6, x, 0, z)); kl.add(m.stone, cyl(0.24, 0.2, 1.3, 6, x, 0.3, z)); kl.add(m.stone, cyl(0.3, 0.52, 0.22, 6, x, 1.6, z));
  kl.add(m.paper, box(0.56, 0.5, 0.56, x, 1.82, z), false); kl.add(m.stone, cone(0.86, 0.5, 6, x, 2.32, z)); kl.add(m.stone, cyl(0.1, 0.1, 0.2, 6, x, 2.8, z));
  const extra = [1, 0, 2].map((v, i) => { const p = pagoda(v + off); p.group.scale.setScalar([0.9, 1.35, 0.8][i]); p.group.rotation.y = [0.9, 0.1, -0.8][i]; return p.group; }); // (three more: core/shape.js heartLayout `more`, the last three)
  g.add(big.group, small.group, k.build(), tree, tree.userData.bushes, more[0], more[1], kl.build(), ...extra);
  return { group: g, radius: 26, height: big.height || 16, small: variant ? 19 : -19 };
}

/**
 * A harbour (features/harbours.js): a plank jetty on posts running out to sea from the shore, a
 * lantern at its end (lit at dusk), a little sailing boat moored alongside with its sail furled, and
 * crates, barrels and a signboard where it meets the land. Local +z runs out to sea; the deck stands
 * 1.4 m above the water (the group sits at the sea's level).
 */
export function harbour(variant = 0) {
  const R = mulberry32(9900 + variant * 61), m = buildingMats(), k = new Kit();
  const L = 15 + R() * 4, deck = 1.4, W = 2.4;
  // the deck: planks across, a little apart, each a shade off straight
  for (let z = -2; z < L; z += 0.8) k.add(R() < 0.5 ? m.wood : m.darkWood, box(W, 0.12, 0.72, 0, deck - 0.12, z + 0.36).rotateY((R() - 0.5) * 0.03));
  for (const sx of [-1, 1]) k.add(m.darkWood, box(0.18, 0.2, L + 2, sx * (W / 2 - 0.15), deck - 0.32, L / 2 - 1)); // (the beams under it)
  // the posts, down into the sea bed; taller ones at the end
  for (let z = 1; z < L + 0.1; z += 3.2) for (const sx of [-1, 1]) k.add(m.darkWood, cyl(0.15, 0.13, deck + 4.6 + (z > L - 3 ? 0.7 : 0), 6, sx * (W / 2 + 0.05), -4.5, Math.min(z, L - 0.2)));
  // a rope along each side at the far end
  if (!M.rope) M.rope = weatherize(std('#c9b48a', { flatShading: true }), 'std');
  for (const sx of [-1, 1]) k.add(M.rope, new THREE.CylinderGeometry(0.03, 0.03, 6.4, 4).rotateX(Math.PI / 2).translate(sx * (W / 2 + 0.05), deck + 0.6, L - 3.4), false);
  // the lantern at the end: a post, an arm and a lamp with glass that lights at dusk
  k.add(m.darkWood, box(0.16, 3.0, 0.16, W / 2 - 0.2, deck, L - 0.3));
  k.add(m.darkWood, box(0.7, 0.1, 0.1, W / 2 - 0.45, deck + 2.9, L - 0.3));
  k.add(m.glass, box(0.34, 0.42, 0.34, W / 2 - 0.75, deck + 2.42, L - 0.3), false);
  k.add(m.darkStone, cone(0.3, 0.22, 4, W / 2 - 0.75, deck + 2.84, L - 0.3).rotateY(0));
  // the boat, moored alongside: a hull that narrows to its bow, a thwart, a mast, its sail furled on the boom
  const bx = -(W / 2 + 1.3), bz = L * 0.55, hullLen = 4.4 + R() * 0.8, paint = [m.red, m.tealRoof, m.slate][variant % 3];
  const hull = new THREE.CylinderGeometry(0.85, 0.55, hullLen, 8, 1, true).rotateX(Math.PI / 2).scale(1, 0.62, 1);
  k.add(m.wood, hull.clone().translate(bx, 0.32, bz));
  k.add(paint, new THREE.CylinderGeometry(0.88, 0.58, hullLen * 0.98, 8, 1, true).rotateX(Math.PI / 2).scale(1, 0.2, 1).translate(bx, 0.52, bz));
  k.add(m.wood, cone(0.62, 1.1, 8, 0, 0, 0).rotateX(Math.PI / 2).scale(1, 0.62, 1).translate(bx, 0.32, bz + hullLen / 2 + 0.55));
  k.add(m.darkWood, box(1.3, 0.08, 0.3, bx, 0.45, bz - 0.4));
  k.add(m.darkWood, cyl(0.06, 0.05, 5.4, 5, bx, 0.3, bz + 0.6));
  k.add(m.darkWood, new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5).rotateX(Math.PI / 2).translate(bx, 1.5, bz - 0.6));
  k.add(m.cloth, new THREE.CylinderGeometry(0.16, 0.12, 2.3, 6).rotateX(Math.PI / 2).translate(bx, 1.68, bz - 0.6));
  k.add(M.rope, new THREE.CylinderGeometry(0.025, 0.025, 1.5, 4).rotateZ(Math.PI / 2 - 0.35).translate(bx + 0.75, 0.95, bz + 1.8), false);
  // on the shore: crates and barrels, and a signboard on a post
  k.add(m.wood, box(0.8, 0.8, 0.8, 1.9, -0.4, -1.6).rotateY(0.1));
  k.add(m.darkWood, box(0.6, 0.6, 0.6, 2.0, 0.4, -1.55));
  for (const [x, z] of [[2.9, -0.8], [2.6, -2.5]]) { k.add(m.darkWood, cyl(0.32, 0.36, 0.95, 9, x, -0.3, z)); k.add(m.wood, cyl(0.37, 0.37, 0.08, 9, x, 0.25, z)); }
  k.add(m.darkWood, box(0.12, 2.6, 0.12, -1.9, -0.6, -1.4));
  k.add(m.wood, box(1.2, 0.5, 0.08, -1.9, 1.35, -1.36));
  return { group: k.build(), radius: L + 2, height: deck + 3 };
}
