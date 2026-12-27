// Small life in every country (docs/beauty-and-discovery.md step E / 7; the owner's pictures have a rabbit in the
// storybook meadow and by the snowy lookout, a bluebird on a stone in the crystal circle): rabbits in the open countries
// (brown in the meadow, the plains and the heath, white in the snow and the tundra), songbirds that perch on the fence
// posts by the trails and on the ground and flit away as you come, and lizards on the warm ground of the desert and the
// ember country that dart off. Made in code, each with a full shape and a cheaper Low one; how many by the graphics level.
// They come in round you as you go and leave as you walk on (nothing is saved). They block nothing.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { TAU, mulberry32 } from '../core/math.js';
import { heightAt, walkable, lakeT, riverNear, groveAt } from '../core/shape.js';
import { doom, shy } from '../systems/doom.js';
import { aloft } from './aloft.js';

const R = mulberry32(0xC2177E5);
const rr = (a, b) => a + (b - a) * R();
const KINDS = ['rabbit', 'bird', 'lizard'];
const MAX = { rabbit: 6, bird: 6, lizard: 4 };
/** The countries each lives in (by the moods: main.js passes the moods where you stand). */
const LIVES = {
  rabbit: (m) => (m.meadow || 0) + (m.plains || 0) + (m.heath || 0) * 0.8 + (m.lush || 0) * 0.5 + (m.snow || 0) * 0.6 + (m.tundra || 0) * 0.8 + (m.cliffs || 0) * 0.4,
  bird: (m) => 1 - (m.desert || 0) * 0.8 - (m.volcanic || 0) * 0.9 - (m.snow || 0) * 0.5,
  lizard: (m) => (m.desert || 0) + (m.volcanic || 0) * 0.6 + (m.coast || 0) * 0.3,
};
const BIRD_COLOURS = [['#3d6fd0', '#e8875a'], ['#c8402e', '#6a4a3a'], ['#e0c040', '#4a4a3a'], ['#6a5a4a', '#e8dcc8']]; // (bluebird, robin, finch, wren: back, breast)

// ───────────── shapes (one merged geometry each, vertex-coloured) ─────────────
function painted(parts) {
  const geos = parts.map(([g, c]) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, col = new Float32Array(n * 3), cc = new THREE.Color(c); for (let i = 0; i < n; i++) cc.toArray(col, i * 3); q.setAttribute('color', new THREE.BufferAttribute(col, 3)); q.deleteAttribute('uv'); q.deleteAttribute('normal'); return q; });
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0; for (const g of geos) { pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.computeVertexNormals();
  return out;
}
const sph = (r, w, h, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z);
/** A rabbit, facing +z: a round body, a haunch, a head, two long ears, a white tail; `white`: a snow hare. Full ~500 tris, Low ~150. */
function rabbitGeo(low, white) {
  const fur = white ? '#f4f4f0' : '#9a7454', pale = white ? '#ffffff' : '#e8dcc8', dark = white ? '#d8d0c8' : '#6a4c34', w = low ? 6 : 10, h = low ? 4 : 7;
  const parts = [
    [sph(0.12, w, h, 0, 0.13, -0.02, 1, 0.9, 1.35), fur], // the body
    [sph(0.08, w, h, 0, 0.12, -0.11, 1.15, 1, 1), fur], // the haunch
    [sph(0.075, w, h, 0, 0.24, 0.13, 1, 1, 1.15), fur], // the head
    [sph(0.035, low ? 4 : 6, low ? 3 : 5, 0, 0.17, -0.2), pale], // the tail
  ];
  for (const s of [-1, 1]) {
    parts.push([new THREE.CylinderGeometry(0.022, 0.012, 0.16, low ? 4 : 6).scale(1, 1, 0.5).rotateX(-0.25).rotateZ(-s * 0.15).translate(s * 0.03, 0.36, 0.1), fur]); // an ear
    if (!low) parts.push([new THREE.CylinderGeometry(0.014, 0.006, 0.12, 5).scale(1, 1, 0.3).rotateX(-0.25).rotateZ(-s * 0.15).translate(s * 0.03, 0.35, 0.106), white ? '#f0d8d8' : '#d8a8a0']); // its inside
    if (!low) parts.push([sph(0.012, 5, 4, s * 0.045, 0.255, 0.19), '#1a1410']); // an eye
    parts.push([sph(0.03, low ? 4 : 6, low ? 3 : 4, s * 0.05, 0.03, 0.08, 0.8, 0.6, 1.6), dark]); // a fore foot
    parts.push([sph(0.035, low ? 4 : 6, low ? 3 : 4, s * 0.07, 0.03, -0.1, 0.8, 0.6, 2.0), dark]); // a hind foot
  }
  if (!low) parts.push([sph(0.012, 4, 3, 0, 0.235, 0.215), '#c87878']); // the nose
  return painted(parts);
}
/** A songbird, facing +z, perched: a round body, a head, a beak, a tail; back and breast colours by kind. Full ~140, Low ~50. */
function birdGeo(low, back, breast) {
  const w = low ? 5 : 8, h = low ? 4 : 6;
  const parts = [
    [sph(0.045, w, h, 0, 0.06, 0, 1, 1, 1.3), back], [sph(0.036, w, h, 0, 0.05, 0.02, 1, 1, 1), breast],
    [sph(0.03, w, h, 0, 0.11, 0.04), back],
    [new THREE.ConeGeometry(0.009, 0.03, 4).rotateX(Math.PI / 2).translate(0, 0.108, 0.075), '#2a2420'],
    [new THREE.BoxGeometry(0.04, 0.008, 0.07).rotateX(-0.4).translate(0, 0.07, -0.07), back],
  ];
  if (!low) for (const s of [-1, 1]) { parts.push([sph(0.006, 4, 3, s * 0.02, 0.118, 0.065), '#101010']); parts.push([new THREE.CylinderGeometry(0.003, 0.003, 0.03, 3).translate(s * 0.015, 0.015, 0), '#4a3a2a']); }
  return painted(parts);
}
/** A lizard, facing +z, flat to the ground: a long body, a head, a tapering tail, four splayed legs. Full ~150, Low ~50. */
function lizardGeo(low) {
  const c = '#8a7a4a', d = '#5a4a2a', w = low ? 5 : 8, h = low ? 3 : 5;
  const parts = [[sph(0.04, w, h, 0, 0.025, 0, 0.8, 0.45, 2.2), c], [sph(0.03, w, h, 0, 0.03, 0.1, 0.8, 0.55, 1.3), c], [new THREE.ConeGeometry(0.022, 0.24, low ? 4 : 6).rotateX(-Math.PI / 2).translate(0, 0.02, -0.19), d]];
  for (const [s, z] of [[-1, 0.05], [1, 0.05], [-1, -0.05], [1, -0.05]]) parts.push([new THREE.BoxGeometry(0.06, 0.012, 0.014).translate(s * 0.04, 0.012, z), d]);
  return painted(parts);
}

// ───────────── the creatures ─────────────
const all = [];
let low = false, counts = { rabbit: 0, bird: 0, lizard: 0 }, mat = null, perches = () => [];
const sq = (x) => x * x;

/** Make them (once). `perchesNear(x, z, r)`: fence posts to perch on ({ x, y, z } tops). */
export function buildCritters(perchesNear) {
  if (perchesNear) perches = perchesNear;
  mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const kind of KINDS) for (let i = 0; i < MAX[kind]; i++) {
    const make = (lo) => (kind === 'rabbit' ? [rabbitGeo(lo, false), rabbitGeo(lo, true)] : kind === 'bird' ? BIRD_COLOURS.map(([b, c]) => birdGeo(lo, b, c)) : [lizardGeo(lo)]);
    const shapes = { full: make(false), low: make(true) }, m = new THREE.Mesh(shapes.full[0], mat);
    m.visible = false; m.castShadow = kind === 'rabbit'; m.scale.setScalar({ rabbit: 1.3, bird: 1.6, lizard: 1.4 }[kind]); scene.add(m); // (a little larger than life, to read beside the child, as the pictures draw them)
    all.push({ kind, i, m, shapes, v: 0, state: 'gone', t: 0, x: 0, y: 0, z: 0, tx: 0, tz: 0, h: 0, hop: 0, perch: null, fly: 0 });
  }
}
/** How many of each are out, by the graphics level (`tier` 0 Low .. 3 Ultra), and whether Low's cheaper shapes are drawn. */
export function setCritterTier(tier) {
  low = tier === 0;
  counts = { rabbit: [2, 3, 5, 6][tier], bird: [2, 3, 5, 6][tier], lizard: [1, 2, 3, 4][tier] };
  for (const c of all) c.m.geometry = (low ? c.shapes.low : c.shapes.full)[c.v];
}
const fits = (x, z) => walkable(x, z) && lakeT(x, z) > 1.2 && !(riverNear(x, z) && riverNear(x, z).d < riverNear(x, z).w / 2 + 1);

/** Bring one in, round (cx, cz), in its country; false if the country has no room for it here. */
function place(c, cx, cz, moods) {
  for (let k = 0; k < 8; k++) {
    const a = R() * TAU, d = rr(14, 34), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!fits(x, z) || (c.kind !== 'bird' && groveAt(x, z) > 0.7)) continue;
    c.x = c.tx = x; c.z = c.tz = z; c.y = heightAt(x, z); c.h = R() * TAU; c.state = 'idle'; c.t = rr(1, 4); c.perch = null; c.fly = 0;
    if (c.kind === 'rabbit') c.v = (moods.snow || 0) + (moods.tundra || 0) * 0.7 > 0.45 ? 1 : 0;
    if (c.kind === 'bird') {
      c.v = Math.floor(R() * BIRD_COLOURS.length);
      const ps = perches(cx, cz, 40);
      if (ps.length && R() < 0.75) { const p = ps[Math.floor(R() * ps.length)]; c.perch = p; c.x = c.tx = p.x; c.z = c.tz = p.z; c.y = p.y; }
    }
    c.m.geometry = (low ? c.shapes.low : c.shapes.full)[c.v];
    return true;
  }
  return false;
}

/** Once a frame: `who` is where you are (they keep away from it), `moods` the country there as its air is now, `day` 0..1, `land` the country as it is. */
export function updateCritters(dt, who, moods = {}, day = 1, land = moods) {
  const seen = { rabbit: 0, bird: 0, lizard: 0 }, room = {};
  for (const k of KINDS) room[k] = Math.round(counts[k] * Math.max(0, Math.min(1, LIVES[k](moods)))); // (as many as the country has room for)
  if (doom.stage >= 4) room.bird = 0; // (the last two weeks: features/omens.js)
  for (const c of all) {
    const allowed = !aloft() && seen[c.kind] < room[c.kind] && (c.kind === 'rabbit' ? day > 0.15 : day > 0.3);
    if (!allowed) { c.m.visible = false; c.state = 'gone'; continue; }
    seen[c.kind]++;
    if (c.state !== 'gone' && sq(c.x - who.x) + sq(c.z - who.z) > 60 * 60) { c.state = 'gone'; c.t = rr(1, 4); } // (left behind: another comes in)
    if (c.state === 'gone') {
      c.t -= dt; c.m.visible = false;
      if (c.t > 0) continue;
      if (!place(c, who.x, who.z, land)) { c.t = rr(4, 10); continue; }
    }
    const near = Math.hypot(c.x - who.x, c.z - who.z);
    c.t -= dt;
    if (c.kind === 'rabbit') rabbit(c, dt, who, near);
    else if (c.kind === 'bird') bird(c, dt, who, near);
    else lizard(c, dt, who, near);
    c.m.visible = c.state !== 'gone';
    c.m.position.set(c.x, c.y + (c.lift || 0), c.z);
  }
}
const away = (c, who) => Math.atan2(c.x - who.x, c.z - who.z);
/** A rabbit: sits nibbling, its ears turning; hops a little way now and then; bolts in long hops when you come near. */
function rabbit(c, dt, who, near) {
  if (near < 7 * shy() && c.state !== 'flee') { c.state = 'flee'; c.t = rr(2.5, 4); c.h = away(c, who) + rr(-0.5, 0.5); }
  if (c.state === 'idle' && c.t <= 0) { c.state = 'hop'; c.h += rr(-1.4, 1.4); c.t = rr(0.6, 1.6); }
  if (c.state === 'hop' && c.t <= 0) { c.state = 'idle'; c.t = rr(2, 6); }
  if (c.state === 'flee' && c.t <= 0) { c.state = near > 30 ? 'gone' : 'idle'; c.t = rr(3, 8); }
  const moving = c.state === 'hop' || c.state === 'flee', sp = c.state === 'flee' ? 6 : 1.6;
  let lift = 0;
  if (moving) {
    const nx = c.x + Math.sin(c.h) * sp * dt, nz = c.z + Math.cos(c.h) * sp * dt;
    if (fits(nx, nz)) { c.x = nx; c.z = nz; } else c.h += 1.7;
    c.hop += dt * (c.state === 'flee' ? 7 : 4.5);
    lift = Math.abs(Math.sin(c.hop * Math.PI)) * (c.state === 'flee' ? 0.22 : 0.1);
  }
  c.y = heightAt(c.x, c.z); c.lift = lift;
  c.m.rotation.set(moving ? -Math.sin(c.hop * Math.PI) * 0.25 : Math.sin(c.t * 9) * 0.03, c.h, 0); // (a nibble: the head bobbing a little)
}
/** A songbird: sits on its perch (a fence post, or the ground), hops and pecks, turns its head; flits off when you come near, to another perch. */
function bird(c, dt, who, near) {
  if (near < 5 && c.state !== 'fly') {
    c.state = 'fly'; c.fly = 0; const ps = perches(c.x, c.z, 30).filter((p) => Math.hypot(p.x - who.x, p.z - who.z) > 10);
    if (ps.length) { const p = ps[Math.floor(R() * ps.length)]; c.tx = p.x; c.tz = p.z; c.perch = p; } else { const a = away(c, who); c.tx = c.x + Math.sin(a) * 16; c.tz = c.z + Math.cos(a) * 16; c.perch = null; }
    c.sx = c.x; c.sz = c.z; c.sy = c.y;
  }
  if (c.state === 'fly') {
    const d = Math.hypot(c.tx - c.sx, c.tz - c.sz) || 1;
    c.fly = Math.min(1, c.fly + dt * 7 / d);
    const ty = c.perch ? c.perch.y : heightAt(c.tx, c.tz);
    c.x = c.sx + (c.tx - c.sx) * c.fly; c.z = c.sz + (c.tz - c.sz) * c.fly; c.y = c.sy + (ty - c.sy) * c.fly + Math.sin(c.fly * Math.PI) * (1.5 + d * 0.08);
    c.h = Math.atan2(c.tx - c.sx, c.tz - c.sz);
    c.m.rotation.set(0.2, c.h, Math.sin(c.fly * 60) * 0.3); // (wings a blur: the body rocks)
    if (c.fly >= 1) { c.state = 'idle'; c.t = rr(2, 5); }
    return;
  }
  if (c.t <= 0) { c.t = rr(0.8, 3); c.h += rr(-1.2, 1.2); if (!c.perch && R() < 0.5) { const nx = c.x + Math.sin(c.h) * 0.25, nz = c.z + Math.cos(c.h) * 0.25; if (fits(nx, nz)) { c.x = nx; c.z = nz; } } }
  if (!c.perch) c.y = heightAt(c.x, c.z);
  const peck = !c.perch && Math.sin(c.t * 7) > 0.6;
  c.m.rotation.set(peck ? 0.5 : 0, c.h + Math.sin(c.t * 3) * 0.3, 0);
}
/** A lizard: lies still on the warm ground, darts a metre or two now and then, and away fast when you come near. */
function lizard(c, dt, who, near) {
  if (near < 4 && c.state !== 'flee') { c.state = 'flee'; c.t = rr(0.6, 1.2); c.h = away(c, who) + rr(-0.8, 0.8); }
  if (c.state === 'idle' && c.t <= 0) { c.state = 'dart'; c.h += rr(-2, 2); c.t = rr(0.15, 0.4); }
  if (c.state === 'dart' && c.t <= 0) { c.state = 'idle'; c.t = rr(2, 7); }
  if (c.state === 'flee' && c.t <= 0) { c.state = 'gone'; c.t = rr(4, 9); }
  if (c.state === 'dart' || c.state === 'flee') { const sp = c.state === 'flee' ? 7 : 4, nx = c.x + Math.sin(c.h) * sp * dt, nz = c.z + Math.cos(c.h) * sp * dt; if (fits(nx, nz)) { c.x = nx; c.z = nz; } }
  c.y = heightAt(c.x, c.z);
  c.m.rotation.set(0, c.h + (c.state === 'idle' ? 0 : Math.sin(c.t * 60) * 0.15), 0);
}
/** For tests: what is out just now, and each shape's triangles. */
export const critterView = () => ({
  low,
  out: all.filter((c) => c.m.visible).map((c) => ({ kind: c.kind, v: c.v, state: c.state, x: c.x, z: c.z, perched: !!c.perch })),
  tris: Object.fromEntries(KINDS.map((k) => { const c = all.find((q) => q.kind === k); return [k, c ? { full: c.shapes.full[0].attributes.position.count / 3, low: c.shapes.low[0].attributes.position.count / 3 } : null]; })),
});
