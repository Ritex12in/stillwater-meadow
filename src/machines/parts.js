// What the machines are put together from: beams, tubes, plates, skins over ribs, wheels, rivets, lashings, cloth. A `Build` collects such parts, each in its
// colour, and gives one mesh for everything of a kind (painted, metal, cloth, glass), so that a machine of some hundred parts is drawn in a handful of calls. What
// moves by itself (a wheel, a sail, a propeller) is a Build of its own. All of it in metres; a machine's front is toward +z, its foot at y = 0.
import * as THREE from 'three';
import { std, weatherize } from '../core/materials.js';
import { mulberry32 } from '../core/math.js';

/** The colours the machines are made in: what each stuff looks like. */
export const C = { oak: '#a9743f', pale: '#c9995e', dark: '#6f4a2b', rope: '#d6c08a', cloth: '#efe4cb', red: '#c9523a', blue: '#4f7fa3', green: '#6c8f55', mustard: '#dba23f', steel: '#98a2ab', iron: '#59616a', black: '#33343a', brass: '#cf9f4d', copper: '#c8774a', alu: '#cdd5da', titan: '#aab0ba', leather: '#8a5535', rubber: '#3a3a40', cream: '#f2ead6', glow: '#ffb45e' };

/** GLSL, instead of `lights_fragment_end`: the sun through thin cloth, `share` of what falls on its other side (a sail against the light, the balloon's envelope). */
export const sunThrough = (share) => `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float on = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += diffuseColor.rgb * (0.45 + 0.7 * diffuseColor.rgb) * directionalLights[0].color * (${share}); }
      #endif`;
/** A material whose cloth the sun shines through. */
const thin = (mat) => { mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', sunThrough('0.6 * max(-on, 0.0)')); }; mat.customProgramCacheKey = () => 'sailcloth'; return mat; };
let mats = null;
/** One material for all that is of a kind, the parts' own colours in the corners. */
const stuff = (kind) => {
  if (!mats) {
    const m = (o) => weatherize(std('#ffffff', Object.assign({ vertexColors: true, flatShading: false }, o)), 'std'); // (what is round is lit round, what is flat flat: that is in the parts, see `geo`)
    mats = { paint: m({ roughness: 0.9 }), metal: m({ roughness: 0.42, metalness: 0.25 }), cloth: m({ roughness: 0.95, side: THREE.DoubleSide }), sail: weatherize(thin(std('#ffffff', { vertexColors: true, flatShading: false, roughness: 0.95, side: THREE.DoubleSide })), 'std'),
      glass: std('#ffffff', { vertexColors: true, flatShading: false, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }) };
  }
  return mats[kind];
};
const V3 = THREE.Vector3, at = (p) => new V3(p[0], p[1], p[2]), Y = new V3(0, 1, 0), tint = new THREE.Color();

/** A place in a machine as a matrix: moved, turned (x, y, z, in that order from the inside), and made bigger. */
export const place = (pos = [0, 0, 0], rot = [0, 0, 0], size = 1) => new THREE.Matrix4().compose(at(pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])), Array.isArray(size) ? at(size) : new V3(size, size, size));

/** The way a field faces: a and b its corners on one rib, c and d those on the next. */
const across = (a, b, c, d) => { const x = [0, 1, 2].map((k) => d[k] - a[k]), y = [0, 1, 2].map((k) => c[k] - b[k]), n = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]], l = Math.hypot(...n); return l > 1e-9 ? n.map((v) => v / l) : null; };
/**
 * Which way a skin faces at each corner of each of its fields: so that it is lit round where its fields meet at a flat angle (under 41 degrees), and shows an edge where they do not.
 * Returns (i, j, di, dj) => the normal of field (i, j) at that corner.
 */
function rounded(ribs, m, closed, flip) {
  const n = ribs[0].length, L = ribs.length - 1, F = []; for (let i = 0; i < L; i++) for (let j = 0; j < m; j++) F.push(across(ribs[i][j], ribs[i][(j + 1) % n], ribs[i + 1][j], ribs[i + 1][(j + 1) % n]));
  return (i, j, di, dj) => {
    const f = F[i * m + j]; if (!f) return [0, 1, 0]; let x = 0, y = 0, z = 0;
    for (const p of [i + di - 1, i + di]) for (let q of [j + dj - 1, j + dj]) { if (closed) q = (q + m) % m; if (p < 0 || p >= L || q < 0 || q >= m) continue; const o = F[p * m + q]; if (o && o[0] * f[0] + o[1] * f[1] + o[2] * f[2] > 0.755) { x += o[0]; y += o[1]; z += o[2]; } }
    const l = Math.hypot(x, y, z) * (flip ? -1 : 1) || 1; return [x / l, y / l, z / l];
  };
}

/** Would a closed skin laid over these ribs show its inside? (By the room it holds: less than none means yes.) */
function insideOut(ribs) {
  const n = ribs[0].length, all = ribs.flat(), o = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length); let v = 0;
  const add = (a, b, c) => { const [x, y, z] = [0, 1, 2].map((k) => a[k] - o[k]), [p, q, r] = [0, 1, 2].map((k) => b[k] - o[k]), [s, t, u] = [0, 1, 2].map((k) => c[k] - o[k]); v += x * (q * u - r * t) - y * (p * u - r * s) + z * (p * t - q * s); };
  for (let i = 0; i < ribs.length - 1; i++) for (let j = 0; j < n; j++) { const a = ribs[i][j], b = ribs[i][(j + 1) % n], c = ribs[i + 1][j], d = ribs[i + 1][(j + 1) % n]; add(a, c, b); add(b, c, d); }
  return v < 0;
}
export class Build {
  constructor(seed = 7) { this.lists = {}; this.roll = mulberry32(seed); }
  /** Any shape, in a colour (a hex, or `(x, y, z) => hex` asked at the middle of each face), of a kind of stuff; each part a shade of its own, as made by hand (`even`: not).
   * A shape that knows which way it faces at each corner (three's tubes, rings and balls do) is lit so; the others get flat faces.
   */
  geo(g, color, kind = 'paint', m = null, even = false) {
    const q = g.index ? g.toNonIndexed() : g; if (m) q.applyMatrix4(m);
    for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); if (!q.attributes.normal) q.computeVertexNormals();
    const n = q.attributes.position.count, p = q.attributes.position.array, col = new Float32Array(n * 3), k = even ? 1 : 0.95 + this.roll() * 0.1;
    if (typeof color !== 'function') { tint.set(color).multiplyScalar(k); for (let i = 0; i < n; i++) { col[i * 3] = tint.r; col[i * 3 + 1] = tint.g; col[i * 3 + 2] = tint.b; } } else {
      for (let i = 0; i < n; i += 3) {
        const a = i * 3; tint.set(color((p[a] + p[a + 3] + p[a + 6]) / 3, (p[a + 1] + p[a + 4] + p[a + 7]) / 3, (p[a + 2] + p[a + 5] + p[a + 8]) / 3)).multiplyScalar(k);
        for (let j = 0; j < 3; j++) { col[a + j * 3] = tint.r; col[a + j * 3 + 1] = tint.g; col[a + j * 3 + 2] = tint.b; }
      }
    }
    q.setAttribute('color', new THREE.BufferAttribute(col, 3)); (this.lists[kind] || (this.lists[kind] = [])).push(q); return this;
  }
  /** A block: its size, where its middle is, how it is turned. */
  box(size, pos, color, { rot, kind } = {}) { return this.geo(new THREE.BoxGeometry(size[0], size[1], size[2]), color, kind, place(pos, rot)); }
  /** A round beam or tube from one place to another; `r2` its thickness at the far end. */
  rod(a, b, r, color, { sides = 6, r2 = r, kind, open = false } = {}) {
    const p = at(a), q = at(b), d = q.clone().sub(p), len = d.length();
    const m = new THREE.Matrix4().compose(p.add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), new V3(1, 1, 1));
    return this.geo(new THREE.CylinderGeometry(r2, r, len, sides, 1, open), color, kind, m);
  }
  /** A squared beam from one place to another: how wide, how high. */
  beam(a, b, w, h, color, { kind, up = [0, 1, 0] } = {}) {
    const p = at(a), q = at(b), z = q.clone().sub(p), len = z.length(); z.normalize(); const x = at(up).cross(z).normalize(), y = z.clone().cross(x), m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(p.add(q).multiplyScalar(0.5));
    return this.geo(new THREE.BoxGeometry(w, h, len), color, kind, m);
  }
  /** A tube bent through some places. */
  pipe(pts, r, color, { steps = pts.length * 4, sides = 6, kind = 'metal', closed = false } = {}) { return this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(at), closed), steps, r, sides, closed), color, kind); }
  /** A ring about an axis (0 x, 1 y, 2 z). */
  ring(pos, R, r, color, { axis = 0, around = 20, sides = 5, kind = 'metal', arc = Math.PI * 2 } = {}) { return this.geo(new THREE.TorusGeometry(R, r, sides, around, arc), color, kind, place(pos, axis === 0 ? [0, Math.PI / 2, 0] : axis === 1 ? [Math.PI / 2, 0, 0] : [0, 0, 0])); }
  /** A round plate or drum about an axis. */
  drum(pos, r, len, color, { axis = 0, sides = 12, r2 = r, kind = 'metal' } = {}) { return this.geo(new THREE.CylinderGeometry(r2, r, len, sides), color, kind, place(pos, axis === 0 ? [0, 0, -Math.PI / 2] : axis === 1 ? [0, 0, 0] : [Math.PI / 2, 0, 0])); }
  /** A ball (few faces, as all here). */
  ball(pos, r, color, { kind, size = [1, 1, 1], detail = 1 } = {}) { return this.geo(new THREE.IcosahedronGeometry(r, detail), color, kind, place(pos, [0, 0, 0], size)); }
  /** A turned shape: [how far out, how high] from the bottom up, round the upright through `pos`. */
  turned(profile, pos, color, { around = 12, kind, rot } = {}) { return this.geo(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), around), color, kind, place(pos, rot)); }
  /**
   * A skin over ribs: `ribs` are rings of places, each with the same number of them, one behind the other; `closed` joins each ring's end to its beginning; `caps` closes the first
   * and the last. `color` a hex, or `(rib, along the ring) => hex`: so a hull is laid in planks and a wing in plates.
   */
  skin(ribs, color, { closed = true, caps = true, kind = 'paint', flip = false } = {}) {
    if (closed) flip = insideOut(ribs); // (a body knows its own outside; a sheet is told)
    const n = ribs[0].length, m = closed ? n : n - 1, by = new Map(), faces = rounded(ribs, m, closed, flip), put = (c, a, b, d, A, B, D) => { if (!by.has(c)) by.set(c, [[], []]); const [p, q] = by.get(c), own = across(a, a, flip ? d : b, flip ? b : d) || [0, 1, 0], fit = (v) => (v && v[0] * own[0] + v[1] * own[1] + v[2] * own[2] > 0.2 ? v : own); p.push(...a, ...(flip ? d : b), ...(flip ? b : d)); q.push(...fit(A), ...fit(flip ? D : B), ...fit(flip ? B : D)); }; // (a field may be twisted: then each half shows its own face)
    for (let i = 0; i < ribs.length - 1; i++) for (let j = 0; j < m; j++) { const a = ribs[i][j], b = ribs[i][(j + 1) % n], c = ribs[i + 1][j], d = ribs[i + 1][(j + 1) % n], col = typeof color === 'function' ? color(i, j) : color; if (col) { const A = faces(i, j, 0, 0), B = faces(i, j, 0, 1), D = faces(i, j, 1, 0), E = faces(i, j, 1, 1); put(col, a, c, b, A, D, B); put(col, b, c, d, B, D, E); } } // (no colour: left open)
    if (closed && caps) [[ribs[0], 1], [ribs[ribs.length - 1], -1]].forEach(([r, s], e) => { const mid = [0, 1, 2].map((k) => r.reduce((v, p) => v + p[k], 0) / n), col = typeof color === 'function' ? color(e ? ribs.length - 2 : 0, 0) : color; for (let j = 0; j < n; j++) { const a = r[j], b = r[(j + 1) % n]; if (s > 0) put(col, mid, a, b); else put(col, mid, b, a); } });
    for (const [c, [p, q]] of by) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); this.geo(g, c, kind); }
    return this;
  }
  /** A flat shape (corners in turn) with a thickness, all its corners in space. */
  plate(corners, thick, color, { kind = 'paint' } = {}) {
    const p = corners.map(at), nrm = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize().multiplyScalar(thick / 2), up = p.map((q) => q.clone().add(nrm).toArray()), dn = p.map((q) => q.clone().sub(nrm).toArray()), t = [], n = p.length;
    for (let i = 1; i < n - 1; i++) { t.push(...up[0], ...up[i], ...up[i + 1], ...dn[0], ...dn[i + 1], ...dn[i]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push(...up[i], ...dn[i], ...dn[j], ...up[i], ...dn[j], ...up[j]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); return this.geo(g, color, kind);
  }
  /** Rivets, or nail heads: small knobs at some places. */
  rivets(pts, color = C.steel, r = 0.014, kind = 'metal') { for (const p of pts) this.geo(new THREE.OctahedronGeometry(r, 0), color, kind, place(p, [this.roll() * 3, this.roll() * 3, 0])); return this; }
  /** A row of places from one to another, for rivets. */
  static row(a, b, n) { return Array.from({ length: n }, (_, i) => a.map((v, k) => v + (b[k] - v) * (n > 1 ? i / (n - 1) : 0.5))); }
  /** A lashing of rope round a joint: some turns about the line from a to b. */
  lash(a, b, r, turns = 4, color = C.rope) { const p = at(a), q = at(b), d = q.clone().sub(p).normalize(), m = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), d); for (let i = 0; i < turns; i++) { const w = p.clone().lerp(q, turns > 1 ? i / (turns - 1) : 0.5); this.geo(new THREE.TorusGeometry(r, 0.011, 4, 9), color, 'paint', new THREE.Matrix4().compose(w, m, new V3(1, 1, 1))); } return this; }
  /** All of it as meshes in a group (or put into one that is there: `of`, what `pivot` gave, if its parts were given where they are in the machine and the group turns about a place of its own). */
  into(group = new THREE.Group(), { shadow = true, of = null } = {}) {
    if (of) group = of.g;
    for (const kind in this.lists) {
      const list = this.lists[kind]; let n = 0; if (of) for (const g of list) g.applyMatrix4(of.inv); for (const g of list) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), nrm = new Float32Array(n * 3); let o = 0; for (const g of list) { pos.set(g.attributes.position.array, o); col.set(g.attributes.color.array, o); nrm.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; g.dispose(); }
      const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.computeBoundingSphere();
      const mesh = new THREE.Mesh(out, stuff(kind)); mesh.castShadow = shadow && kind !== 'glass'; mesh.receiveShadow = kind !== 'glass'; if (kind === 'glass') mesh.renderOrder = 3; group.add(mesh);
    }
    this.lists = {}; return group;
  }
}

let unseen = null;
/**
 * What keeps the water out of an open hull: a lid that nobody sees, from rail to rail (`pairs`: [left, right] places, from one end to the other). It is drawn after all that is
 * solid and before the water (whose renderOrder is 2: world/water.js), and only into the depth of the picture: so no water is drawn inside the hull, however it heels.
 */
export function dryLid(group, pairs) {
  const p = []; for (let i = 0; i < pairs.length - 1; i++) { const [a, b] = pairs[i], [c, d] = pairs[i + 1]; p.push(...a, ...b, ...c, ...b, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, unseen || (unseen = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }))); m.renderOrder = 1; group.add(m); return m;
}
/** A group that turns about a place of its own in a machine: `{ g, inv }` (see `into`). Its y is the line it turns about if `rot` tips it so. */
export function pivot(parent, pos = [0, 0, 0], rot = [0, 0, 0]) { const g = new THREE.Group(); g.position.set(pos[0], pos[1], pos[2]); g.rotation.set(rot[0], rot[1], rot[2]); g.updateMatrix(); parent.add(g); const inner = new THREE.Group(); g.add(inner); return { g: inner, inv: new THREE.Matrix4().copy(g.matrix).invert() }; }
/** A place in a group that a hand holds or a foot stands on. */
export function spot(group, pos, of = null) { const o = new THREE.Object3D(), p = at(pos); if (of) p.applyMatrix4(of.inv); o.position.copy(p); group.add(o); return o; }

/** A rope or a rod between two things that move: `.between(a, b)` each frame (Object3Ds of the same machine). */
export function line(group, r, color, kind = 'paint') {
  const b = new Build(1); b.geo(new THREE.CylinderGeometry(r, r, 1, 5).translate(0, 0.5, 0), color, kind); const g = b.into(), p = new V3(), q = new V3(); group.add(g);
  g.between = (from, to) => { from.getWorldPosition(p); to.getWorldPosition(q); group.worldToLocal(p); group.worldToLocal(q); g.position.copy(p); q.sub(p); const d = q.length() || 0.01; g.quaternion.setFromUnitVectors(Y, q.multiplyScalar(1 / d)); g.scale.set(1, d, 1); };
  return g;
}

/** A coiled spring between two things that move, as `line`. */
export function spring(group, R, r, turns, color) {
  const pts = Array.from({ length: turns * 8 + 1 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [Math.cos(a) * R, i / (turns * 8), Math.sin(a) * R]; }), b = new Build(1); b.pipe(pts, r, color, { steps: turns * 8, sides: 4 }); const g = b.into(), p = new V3(), q = new V3(); group.add(g);
  g.between = (from, to) => { from.getWorldPosition(p); to.getWorldPosition(q); group.worldToLocal(p); group.worldToLocal(q); g.position.copy(p); q.sub(p); const d = q.length() || 0.01; g.quaternion.setFromUnitVectors(Y, q.multiplyScalar(1 / d)); g.scale.set(1, d, 1); };
  return g;
}
/** A ring of places round a body: at `z`, its middle `y` high, `rx` wide and `ry` high (`low`: how high below the middle); `sq` over 1 squares it off. */
export const hoop = (z, y, rx, ry, { n = 14, low = ry, sq = 1, x = 0 } = {}) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (2 * sq); return [x + Math.sign(s) * Math.abs(s) ** e * rx, y + Math.sign(c) * Math.abs(c) ** e * (c > 0 ? ry : low), z]; });
/** One half of a wing (or a fin: `up`): from its root to its tip, each `[x, y, z of its front edge, how deep, how thick]`; `color(i, j)` by strip along and across. */
export function wing(b, stations, color, { up = false, kind = 'metal' } = {}) {
  const ribs = stations.map(([x, y, z, d, t]) => [[0, 0], [-0.12, 0.42], [-0.38, 0.5], [-0.7, 0.3], [-1, 0], [-0.7, -0.22], [-0.38, -0.36], [-0.12, -0.32]].map(([q, h]) => (up ? [x + h * t, y, z + q * d] : [x, y + h * t, z + q * d]))), way = stations[stations.length - 1][0] - stations[0][0];
  b.skin(ribs, color, { kind, flip: up ? false : way < 0 }); return b;
}

/** A wheel with a tyre, a rim, spokes and a hub, turning about its own x: a group. */
export function wheel(R, { tyre = 0.03, rim = 0.02, spokes = 10, wide = 0.08, hub = 0.03, color = C.steel, dark = C.rubber, solid = false, knobs = 0 } = {}) {
  const b = new Build(Math.round(R * 1000));
  b.ring([0, 0, 0], R - tyre, tyre, dark, { around: 22, sides: 6, kind: 'paint' }); b.ring([0, 0, 0], R - tyre * 2.1, rim, color, { around: 20 });
  if (solid) { b.drum([0, 0, 0], R - tyre * 2, wide * 0.5, color, { sides: 14 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.drum([0, Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42], 0.022, wide * 0.62, C.iron, { sides: 6 }); } } else for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2, s = i % 2 ? 1 : -1; b.rod([s * wide * 0.4, 0, 0], [0, Math.cos(a) * (R - tyre * 2), Math.sin(a) * (R - tyre * 2)], 0.0045, color, { sides: 3, kind: 'metal' }); }
  for (let i = 0; i < knobs; i++) { const a = (i / knobs) * Math.PI * 2; for (const s of [-1, 1]) b.box([tyre * 0.75, tyre * 0.3, tyre * 0.55], [s * tyre * 0.45, Math.cos(a + s * 0.09) * (R + tyre * 0.02), Math.sin(a + s * 0.09) * (R + tyre * 0.02)], dark, { rot: [a + s * 0.09, 0, 0] }); }
  b.drum([0, 0, 0], hub, wide, C.iron, { sides: 8 }); return b.into();
}
/** A light that shows at dusk: a small round glass in a ring. */
export const lampAt = (b, pos, r = 0.06) => { b.drum([pos[0], pos[1], pos[2] - r * 0.6], r * 0.7, r * 1.4, C.brass, { axis: 2, r2: r * 1.05, sides: 9 }); b.drum(pos, r * 0.86, 0.012, C.glow, { axis: 2, kind: 'paint', sides: 9 }); };
