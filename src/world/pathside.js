// What stands along the trails out in the wild (docs/beauty-and-discovery.md, "Along paths"; the owner lifted the
// 2026-11-22 rule for paths on 2026-12-06, after the pictures of a valley, a storybook meadow, a winter bridge and a
// snowy lookout): runs of split-rail fence beside stretches of trail in the open countries (meadow, plains, heath, the
// cold country), capped with snow where snow lies, and wooden lantern posts at each footbridge's ends and where a trail
// comes in to a place, lit at dusk. Away from the paths the wild stays wild. (The blossom groves keep their own stone
// lanterns, world/trailside.js; signposts stay out, the owner had them taken away on 2026-12-05.)
//
// The seed fixes them (from the trails, the rivers and the land), nothing is kept in the save, and nobody is shut in by them: you and your friend hop over a fence, on foot and on skates (fenceAhead), cats and dogs slip under its rails, and wheels glance off (offRails) and go round its end.
// Each has a full shape and a Low one (boxes); nothing is drawn beyond REACH.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { trailsNear, trailAt, heightAt, walkable, lakeT, riverNear, riversNear, bridgesOf, seatNear, siteAt, groveAt, moistAt, dryOf, coldAt, snowCold, snowOf, biomesAt } from '../core/shape.js';
import { std, weatherize, mergeGeos } from '../core/materials.js';
import { hash, smooth, clamp } from '../core/math.js';
import { lot } from '../core/fold.js';
import { aloft } from './aloft.js';

const REACH = 130, FENCE_MAX = 700, LAMP_MAX = 48, OFF = 2.6, BLOCK = 28;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

// ───────────── shapes ─────────────
/** One length of fence along +x from 0 to 1 m (scaled to its length): a split post at its start and two rails. The post is made a quarter as wide along the rails as it is to be, for a length is about 4 m and draws all of it out alike (else it is a board). */
const THIN = 0.25;
function fenceGeo(low) {
  const parts = [];
  if (low) {
    parts.push(new THREE.BoxGeometry(0.14 * THIN, 1.1, 0.14).translate(0, 0.55, 0));
    for (const y of [0.45, 0.85]) parts.push(new THREE.BoxGeometry(1, 0.08, 0.06).translate(0.5, y, 0));
  } else {
    // a six-sided post, a little thicker at the foot, its top cut to a shallow point
    parts.push(new THREE.CylinderGeometry(0.065, 0.08, 1.05, 6).translate(0, 0.525, 0).scale(THIN, 1, 1), new THREE.ConeGeometry(0.068, 0.1, 6).translate(0, 1.1, 0).scale(THIN, 1, 1));
    // two split rails, each a slightly twisted five-sided log, sagging a little in the middle
    for (const [y, tw] of [[0.45, 0.2], [0.86, -0.15]]) {
      const g = new THREE.CylinderGeometry(0.045, 0.05, 1, 5, 2).rotateZ(Math.PI / 2).rotateX(tw).translate(0.5, y, 0.035), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) - Math.sin(clamp(x, 0, 1) * Math.PI) * 0.03); }
      parts.push(g);
    }
  }
  const g = mergeGeos(parts.map((q) => (q.index ? q.toNonIndexed() : q))); g.computeVertexNormals();
  return g;
}
/** Snow lying on a length of fence: a white cap on the post and on each rail. */
function capGeo(low) {
  const parts = [new THREE.BoxGeometry(0.16 * THIN, 0.05, 0.16).translate(0, low ? 1.12 : 1.15, 0)];
  for (const y of [0.45, 0.86]) parts.push(new THREE.BoxGeometry(0.98, 0.05, 0.1).translate(0.5, y + (low ? 0.06 : 0.05), low ? 0 : 0.035));
  const g = mergeGeos(parts.map((q) => (q.index ? q.toNonIndexed() : q))); g.computeVertexNormals();
  return g;
}
/** A lantern post: a squared post, an arm, and a lantern hung from it (its frame; the glass is its own mesh). */
function lampGeo(low) {
  const parts = [];
  if (low) parts.push(new THREE.BoxGeometry(0.14, 2.3, 0.14).translate(0, 1.15, 0), new THREE.BoxGeometry(0.6, 0.08, 0.08).translate(0.27, 2.2, 0));
  else {
    parts.push(new THREE.BoxGeometry(0.16, 2.4, 0.16).translate(0, 1.2, 0), new THREE.BoxGeometry(0.26, 0.12, 0.26).translate(0, 0.06, 0)); // post, foot
    parts.push(new THREE.BoxGeometry(0.66, 0.08, 0.08).translate(0.3, 2.26, 0), new THREE.BoxGeometry(0.06, 0.4, 0.06).rotateZ(-0.8).translate(0.14, 2.08, 0)); // arm, brace
    parts.push(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 3).translate(0.55, 2.14, 0)); // the hook
    parts.push(new THREE.ConeGeometry(0.17, 0.12, 4).rotateY(Math.PI / 4).translate(0.55, 2.02, 0)); // the lantern's roof
    parts.push(new THREE.BoxGeometry(0.22, 0.04, 0.22).translate(0.55, 1.68, 0)); // its base
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push(new THREE.BoxGeometry(0.025, 0.3, 0.025).translate(0.55 + x * 0.1, 1.84, z * 0.1)); // its corners
  }
  const g = mergeGeos(parts.map((q) => (q.index ? q.toNonIndexed() : q))); g.computeVertexNormals();
  return g;
}
const glassGeo = (low) => new THREE.BoxGeometry(0.17, low ? 0.24 : 0.28, 0.17).translate(0.55, 1.84, 0);

// ───────────── where they stand ─────────────
const idHash = (id) => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
/** How much a country wants fences by its trails: the open, settled-looking ones (none in the desert, swamp, ember country, enchanted wood or a blossom grove). */
function fenceWant(x, z) {
  const h = heightAt(x, z), B = biomesAt(x, z, h), rain = moistAt(x, z), cold = coldAt(x, z, h), snow = snowOf(snowCold(cold, rain));
  const wild = (1 - B.desert) * (1 - B.swamp) * (1 - B.volcanic) * (1 - B.enchanted) * (1 - smooth(0.3, 0.55, groveAt(x, z)));
  return { want: wild * (0.32 + B.plains * 0.25 + dryOf(rain) * 0.12 + snow * 0.1), snow };
}
/** Is a spot in a river or on its bank? */
const wet = (x, z) => { const q = riverNear(x, z); return !!q && q.d < q.w / 2 + 1.8; };
const clear = (x, z) => walkable(x, z) && lakeT(x, z) > 1.12 && !wet(x, z) && !seatNear(x, z) && !siteAt(x, z, -1);
/** Is a spot in a country that takes fences at all? (Asked of every length: a stretch chosen in the open can run on over a border.) */
const tame = (x, z) => { const B = biomesAt(x, z, heightAt(x, z)); return B.desert < 0.5 && B.swamp < 0.5 && B.volcanic < 0.5 && B.enchanted < 0.5 && groveAt(x, z) < 0.5; };

/**
 * The fence lengths near a spot: along each trail, in blocks of BLOCK metres; a block the hash and the country choose
 * gets a fence on one side, a length from each of the trail's points (4 m apart) to the next, OFF metres out.
 */
export function fenceSpots(x, z, r = REACH) {
  const out = [];
  for (const s of trailsNear(x, z, r)) {
    if (s.inner || s.ring) continue; // (not on a heart's own paths: they have their own look)
    const sh = idHash(String(s.id)), n = s.px.length;
    let block = -1, on = false, side = 1, snow = 0;
    const off = (k) => { const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), dx = s.px[b] - s.px[a], dz = s.pz[b] - s.pz[a], dl = Math.hypot(dx, dz) || 1; return [s.px[k] - (dz / dl) * OFF * side, s.pz[k] + (dx / dl) * OFF * side]; };
    for (let k = 0; k < n - 1; k++) {
      const b = Math.floor(s.cum[k] / BLOCK);
      if (b !== block) {
        block = b;
        const roll = hash(Math.floor(sh * 9973) + b * 31, b * 17 - 5), mid = Math.min(n - 1, k + 3);
        if (Math.hypot(s.px[mid] - x, s.pz[mid] - z) > r + BLOCK) { on = false; continue; }
        const w = fenceWant(s.px[mid], s.pz[mid]);
        on = roll < w.want; side = hash(b * 7 + 1, Math.floor(sh * 7919)) < 0.5 ? 1 : -1; snow = w.snow;
      }
      if (!on || Math.hypot(s.px[k] - x, s.pz[k] - z) > r) continue;
      const [ax, az] = off(k), [bx, bz] = off(k + 1), len = Math.hypot(bx - ax, bz - az);
      if (len < 1 || len > 7 || !clear(ax, az) || !clear(bx, bz) || !clear((ax + bx) / 2, (az + bz) / 2) || !tame(ax, az) || !tame(bx, bz)) continue;
      if ([0, 0.25, 0.5, 0.75, 1].some((q) => trailAt(ax + (bx - ax) * q, az + (bz - az) * q) > 0.5)) continue; // (nor across another path that comes in here: it would shut it for wheels)
      const ya = heightAt(ax, az), yb = heightAt(bx, bz);
      if (Math.abs(yb - ya) > len * 0.3 || Math.abs(ya - heightAt(s.px[k], s.pz[k])) > 0.9) continue; // (only on gentle ground: not down a steep bank, nor above or below the trail on a hillside)
      out.push({ x: ax, z: az, y: ya - 0.05, len, ry: Math.atan2(-(bz - az), bx - ax), pitch: Math.atan2(yb - ya, len), snow: snow > 0.5, tint: 0.85 + 0.3 * lot(ax, az, 3) });
    }
  }
  return out;
}
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** The lantern posts near a spot: at each end of each footbridge (one side, by turns), and where a trail comes in to a place. (Of two within 6 m of each other the first stands: by name, however the face lies.) */
export function lampSpots(x, z, r = REACH) {
  const out = [];
  const put = (px, pz, ry) => { if (Math.hypot(px - x, pz - z) <= r && walkable(px, pz) && !wet(px, pz) && groveAt(px, pz) < 0.5 && !out.some((o) => Math.hypot(o.x - px, o.z - pz) < 6)) out.push({ x: px, z: pz, y: heightAt(px, pz) - 0.05, ry }); };
  for (const rv of riversNear(x, z, r + 20).slice().sort(byId)) for (const b of bridgesOf(rv)) {
    if (b.grove > 0.5) continue; // (a garden bridge in a grove is lit by the grove's own lanterns)
    for (const e of [-1, 1]) { const d = b.half + 1.2, side = e, px = b.x + b.ux * d * e - b.uz * 1.5 * side, pz = b.z + b.uz * d * e + b.ux * 1.5 * side; put(px, pz, Math.atan2(b.ux, b.uz) + (side > 0 ? 0 : Math.PI)); }
  }
  for (const s of trailsNear(x, z, r).slice().sort(byId)) {
    if (s.inner || s.ring) continue;
    const n = s.px.length, at = (end) => Math.ceil(((end && end.out) || 6) + 4) / 4 | 0; // (just beyond the place's levelled ground)
    for (const [end, k] of [[s.a, at(s.a)], [s.b, n - 1 - at(s.b)]]) {
      if (!end || k < 1 || k >= n - 1 || !(end.kind || end.shrine)) continue; // (at a place or a shrine)
      const dx = s.px[k + 1] - s.px[k - 1], dz = s.pz[k + 1] - s.pz[k - 1], dl = Math.hypot(dx, dz) || 1;
      put(s.px[k] - (dz / dl) * 2.2, s.pz[k] + (dx / dl) * 2.2, Math.atan2(dx, dz));
    }
  }
  return out;
}

// ───────────── drawing ─────────────
let posts = [], rails = [];
/** The tops of the fence posts standing near a spot (for the songbirds to perch on, world/critters.js). */
export const fencePostsNear = (x, z, r) => posts.filter((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r);
/** How far off a rail fence crosses your way (dx, dz: which way you go, of length 1), if it does within `far` metres; else null. (You hop over it: characters/moves.js. Until 2026-12-26 one walked through it as through air.) */
export function fenceAhead(x, z, dx, dz, far) {
  let at = null;
  for (const [ax, az, ux, uz] of rails) {
    const px = ax - x, pz = az - z; if (px * px + pz * pz > 100) continue;
    const across = dx * uz - dz * ux; if (Math.abs(across) < 1e-3) continue; // (it runs the way you go)
    const d = (px * uz - pz * ux) / across, k = (px * dz - pz * dx) / across;
    if (d >= 0 && d <= far && k >= 0 && k <= 1 && (at === null || d < at)) at = d;
  }
  return at;
}
/**
 * Keep something round (`p`: its middle, `r`: how wide) on its own side of the rails: that is the side it came from, (x0, z0), however fast it goes. `fx, fz, long`: which way it points, and how far it reaches that way. True if a rail held it. Wheels are held so (systems/ride.js rollOn).
 */
export function offRails(p, wide, x0, z0, fx = 0, fz = 0, long = wide) {
  let held = false;
  for (const [ax, az, ux, uz] of rails) {
    const px = p.x - ax, pz = p.z - az; if (px * px + pz * pz > 144) continue; const l = Math.hypot(ux, uz), dx = ux / l, dz = uz / l, on = px * dx + pz * dz, off = px * dz - pz * dx, was = (x0 - ax) * dz - (z0 - az) * dx, sd = was < 0 ? -1 : 1, r = wide + (long - wide) * Math.abs(fx * dz - fz * dx);
    if (off * sd >= r) continue; // (on its side, and clear of it)
    if (on >= 0 && on <= l) { const by = sd * r - off; p.x += dz * by; p.z -= dx * by; held = true; continue; }
    const ex = p.x - ax - (on < 0 ? 0 : ux), ez = p.z - az - (on < 0 ? 0 : uz), d = Math.hypot(ex, ez); if (d < wide && d > 1e-4) { p.x += ex / d * (wide - d); p.z += ez / d * (wide - d); held = true; } // (by the post at its end)
  }
  return held;
}
/** How high the upper rail runs of a fence that passes within `r` metres of a spot (the highest of them), or null where there is none: the camera looks over it (systems/camera.js). */
export function railBy(x, z, r) {
  let top = null;
  for (const [ax, az, ux, uz, y, up] of rails) {
    const px = x - ax, pz = z - az; if (px * px + pz * pz > 100) continue;
    const k = clamp((px * ux + pz * uz) / (ux * ux + uz * uz), 0, 1); if ((px - ux * k) ** 2 + (pz - uz * k) ** 2 < r * r) top = Math.max(top === null ? -1e9 : top, y + up * k + 0.92);
  }
  return top;
}
let fence = null, caps = null, lamp = null, glass = null, low = false, lastX = NaN, lastZ = NaN, nFence = 0, nLamp = 0, shapes = null;
function build() {
  shapes = { fence: [fenceGeo(false), fenceGeo(true)], cap: [capGeo(false), capGeo(true)], lamp: [lampGeo(false), lampGeo(true)], glass: [glassGeo(false), glassGeo(true)] };
  const wood = weatherize(std('#8a6e4e', { flatShading: true }), 'std');
  const inst = (geo, mat, max, cast) => { const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.userData.pooledLandmark = true; scene.add(m); return m; };
  fence = inst(shapes.fence[0], wood, FENCE_MAX, true);
  fence.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FENCE_MAX * 3).fill(1), 3);
  caps = inst(shapes.cap[0], std('#f2f5fa'), FENCE_MAX, false);
  lamp = inst(shapes.lamp[0], std('#5e4a36', { flatShading: true }), LAMP_MAX, true);
  glass = inst(shapes.glass[0], new THREE.MeshStandardMaterial({ color: '#4a3a26', emissive: '#ff9238', emissiveIntensity: 0.15 }), LAMP_MAX, false);
  if (low) setPathsideLow(true, true);
}
/** Fences and lanterns by the trails near (x, z) set out (refilled when you have moved 30 m). */
export function updatePathside(x, z, now = false) {
  if (!now && (aloft() || Math.hypot(x - lastX, z - lastZ) < 30)) return;
  lastX = x; lastZ = z;
  const fs = fenceSpots(x, z), ls = lampSpots(x, z);
  if (!fs.length && !ls.length && !fence) return;
  if (!fence) build();
  fs.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  let nc = 0;
  nFence = Math.min(FENCE_MAX, fs.length);
  posts = fs.slice(0, nFence).map((f) => ({ x: f.x, y: f.y + 1.15, z: f.z })); rails = fs.slice(0, nFence).map((f) => [f.x, f.z, Math.cos(f.ry) * f.len, -Math.sin(f.ry) * f.len, f.y, Math.sin(f.pitch) * f.len]);
  for (let i = 0; i < nFence; i++) {
    const f = fs[i];
    M.compose(P.set(f.x, f.y, f.z), Q.setFromEuler(E.set(0, f.ry, f.pitch, 'YZX')), S.set(f.len, 1, 1));
    fence.setMatrixAt(i, M); fence.setColorAt(i, C.setScalar(f.tint));
    if (f.snow) caps.setMatrixAt(nc++, M);
  }
  nLamp = Math.min(LAMP_MAX, ls.length);
  for (let i = 0; i < nLamp; i++) { const l = ls[i]; M.compose(P.set(l.x, l.y, l.z), Q.setFromEuler(E.set(0, l.ry, 0)), S.set(1, 1, 1)); lamp.setMatrixAt(i, M); glass.setMatrixAt(i, M); }
  fence.count = nFence; caps.count = nc; lamp.count = nLamp; glass.count = nLamp;
  for (const m of [fence, caps, lamp, glass]) m.instanceMatrix.needsUpdate = true;
  fence.instanceColor.needsUpdate = true;
}
/** The lanterns' glass: lit as the evening comes on (`eve` 0..1), a faint warmth by day. */
export function lightPathside(eve) { if (glass) glass.material.emissiveIntensity = 0.15 + eve * 1.3; }
/** The graphics level: Low draws the boxes. */
export function setPathsideLow(isLow, force = false) {
  if (isLow === low && !force) return;
  low = isLow;
  if (!fence) return;
  const i = low ? 1 : 0;
  fence.geometry = shapes.fence[i]; caps.geometry = shapes.cap[i]; lamp.geometry = shapes.lamp[i]; glass.geometry = shapes.glass[i];
}
/** For tests: how many fence lengths and lantern posts stand just now, and the triangles of each shape. */
export const pathsideView = () => ({
  fences: nFence, caps: caps ? caps.count : 0, lamps: nLamp, low,
  tris: shapes && Object.fromEntries(Object.entries(shapes).map(([k, [f, l]]) => [k, { full: f.attributes.position.count / 3, low: l.attributes.position.count / 3 }])),
});
