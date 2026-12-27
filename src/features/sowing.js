// Seeds in the ground. A handful of one flower's seeds (or of grain, or flax) makes a small bed on open land: bare earth on the first day, sprouts by the next, and
// after three days it blooms, or stands ripe. From then on a bed of flowers goes by the year as the wild ones do: green leaves when it is not their time, nothing to
// be seen under snow. The flowers are drawn, and picked for their seeds, with the wild ones (features/flowers.js); grain and flax are cut, once.
//
// store.beds = [{ what: a flower's kind, 'grain', 'flax', or null for the bare earth of one that was cut, day: when it was sown (or cut), and where (systems/kept.js) }]
import * as THREE from 'three';
import { camera, scene } from '../core/render.js';
import { TAU, damp, lerp, mulberry32, smooth } from '../core/math.js';
import { addWind, bothSides, slotSet, std, weatherize } from '../core/materials.js';
import { clock } from '../core/clock.js';
import { hooks, obstacles, seasonState, world } from '../core/state.js';
import { onCross } from '../core/fold.js';
import { coldAt, heightAt, nearReserved, onDock, riverNear, siteAt, slopeAt, tarnDepth, trailDist, walkable, yearOf } from '../core/shape.js';
import { flowersOut, snowFrom } from '../core/year.js';
import { hero, player } from '../characters/player.js';
import { reach } from '../characters/reach.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { burst } from '../systems/audio.js';
import { dust, placeRule } from '../systems/build.js';
import { daysGone } from '../systems/clock.js';
import { ITEM, give, room } from '../systems/items.js';
import { keep } from '../systems/kept.js';
import { count, held, hold, onPack, packSlots, take } from '../systems/pack.js';
import { onQualityChange } from '../systems/quality.js';
import { saveSoon, store } from '../systems/save.js';
import { Shape } from '../world/curioshapes.js';
import { treadGrass } from '../world/grassfield.js';
import { flowerColour, flowerKinds, flowerName, treeSpots } from '../world/vegetation.js';
import { packActions } from '../ui/backpack.js';
import { registerCommand } from '../ui/console.js';
import { toast, togglePanel } from '../ui/hud.js';
import { underfoot } from './foley.js';
import { friend } from './friend.js';
import { rises } from './gatherlook.js';

/** Days until it blooms or is ripe; how wide a bed is (m, to its rim); how many a world has room for; how far off they are drawn. */
const GROWS = 3, R = 0.86, MOST = 200, SEEN = 95;
/** What is cut, and how much of it one bed gives. */
const CROPS = { grain: { gives: 4, does: 'Cut the grain' }, flax: { gives: 4, does: 'Pull the flax' } };
/** Where nothing can be sown, by what is underfoot there (features/foley.js). */
const BARREN = { wood: 'Not on planks', ice: 'Not on the ice', snow: 'The ground is frozen', path: 'Not on a path', sand: 'Nothing grows in the sand', cinder: 'Nothing grows in the cinders', rock: 'Nothing grows on bare rock' };

const beds = () => (Array.isArray(store.beds) ? store.beds : (store.beds = []));
/** What grows from a thing in the backpack: a flower's kind, 'grain', 'flax'; or null. */
const growsFrom = (it) => (!it ? null : it.type === 'flower' ? +it.key : it.type === 'item' && CROPS[it.key] ? it.key : null);
const isFlower = (what) => typeof what === 'number';
const nameIn = (what) => (isFlower(what) ? `${flowerName(what)} seeds` : ITEM[what].name).replace(/^./, (c) => c.toLowerCase());

// ───────────── its looks ─────────────
const EARTH = ['#3a2a1f', '#463326', '#523d2c', '#402e22', '#4b3728'];
/** Dug earth: a low round heap in furrows, its rim under the grass, some clods about it. */
function earthGeo(low) {
  const S = new Shape(low, 511), n = low ? 12 : 19, D = mulberry32(77), rim = Array.from({ length: n }, () => D() - 0.5), rings = low ? [[0.42, 0.075], [0.8, 0.045], [1.12, -0.1]] : [[0.3, 0.085], [0.58, 0.075], [0.86, 0.045], [1, 0.005], [1.14, -0.1]];
  const at = (i, j) => { const k = i % n, a = (k / n) * TAU, r = rings[j][0] * R * (1 + rim[k] * 0.3 * ((j + 1) / rings.length)), x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, rings[j][1] + (j < rings.length - 2 ? 0.024 * Math.cos(x * 13) : 0), z]; };
  const face = (a, b, c) => S.add(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)), EARTH[Math.floor(D() * EARTH.length)], undefined, undefined, 1, { foot: false, jit: 0.24 });
  for (let i = 0; i < n; i++) { face([0, 0.08, 0], at(i + 1, 0), at(i, 0)); for (let j = 0; j + 1 < rings.length; j++) { face(at(i, j), at(i + 1, j), at(i + 1, j + 1)); face(at(i, j), at(i + 1, j + 1), at(i, j + 1)); } }
  if (!low) for (let k = 0; k < 13; k++) { const a = D() * TAU, r = R * (0.25 + 0.8 * D()), s = 0.05 + 0.05 * D(); S.stone(s * 1.5, s, s * 1.3, EARTH[k % 5], [Math.cos(a) * r, 0.075 - 0.075 * (r / R) ** 3, Math.sin(a) * r], [D(), D() * 6, 0], 0); }
  return S.build().still;
}
/** A blade or a leaf through `pts`, `w` wide at its foot and `end` at its tip, its breadth across `turn`. */
const blade = (S, pts, w, turn, colour, end = 0) => { const n = pts.length - 1, c = Math.cos(turn), s = Math.sin(turn); S.sheet(1, n, (u, v) => { const p = pts[Math.round(v * n)], k = (u - 0.5) * lerp(w, end, v); return [p[0] + c * k, p[1], p[2] + s * k]; }, (i, j) => (typeof colour === 'function' ? colour(j / n) : colour), { sheet: false }); };
/** (what is thin is lit as the ground it stands on, a little by its own sides too) */
const lit = (S, up) => { const g = S.build().still, q = g.attributes.normal, V = new THREE.Vector3(); for (let i = 0; i < q.count; i++) { V.fromBufferAttribute(q, i); if (V.y < 0) V.negate(); V.y += up; V.normalize(); q.setXYZ(i, V.x, V.y, V.z); } return g; };
/** A sprout: a stem with two pairs of leaves (from farther off, or on Low, one pair). */
function sproutGeo(low) {
  const S = new Shape(low, 512), pairs = low ? [[0.13, 0.4, 0.2, 0.12]] : [[0.085, 0.3, 0.19, 0.085], [0.18, 1.9, 0.15, 0.07]]; S.stick([0, -0.03, 0], [0.008, low ? 0.13 : 0.185, 0], 0.0085, 0.006, 3, '#9dbb62', { foot: false, open: true });
  for (const [y, a, l, w] of pairs) for (const b of [a, a + Math.PI]) { const c = Math.cos(b), s = Math.sin(b); blade(S, [[0, y, 0], [c * l * 0.5, y + l * 0.42, s * l * 0.5], [c * l, y + l * 0.36, s * l]], w * 0.55, b + Math.PI / 2, (v) => (v < 0.4 ? '#78a83f' : '#93c253'), low ? 0.05 : 0.02); }
  return lit(S, 1.1);
}
/** Some stalks of grain with their ears, or of flax with its blue flowers. */
function cropGeo(what, low) {
  const S = new Shape(low, 513 + what.length), n = low ? 4 : 6, gold = ['#d9a53f', '#e2b450', '#cf9836'], tall = what === 'grain' ? 0.86 : 0.64;
  for (let k = 0; k < n; k++) {
    const a = k * 2.4, h = tall * S.r(0.84, 1.1); S.within([Math.cos(a) * 0.12, -0.03, Math.sin(a) * 0.12], [S.r(-0.13, 0.13), a, S.r(-0.13, 0.13)], 1, () => {
      const stalk = what === 'grain' ? '#c9ab55' : '#7fae62'; if (low) blade(S, [[0, 0, 0], [0, h, 0]], 0.04, a, stalk, 0.026); else S.post(0.0095, 0.0065, h, 3, stalk, undefined, undefined, { foot: false, open: true });
      if (what === 'grain') { S.turned([[0, 0], [0.042, 0.07], [0.036, 0.16], [0, 0.25]], low ? 3 : 5, gold[k % 3], [0, h - 0.02, 0], [S.r(0.3, 0.8), a, 0], 1, { foot: false, jit: 0.2 }); if (!low || k % 2) for (const [y, w] of low ? [[0.3, a]] : [[0.2, a], [0.45, a + 2.6]]) blade(S, [[0, h * y, 0], [Math.cos(w) * 0.09, h * y + 0.2, Math.sin(w) * 0.09], [Math.cos(w) * 0.24, h * y + 0.15, Math.sin(w) * 0.24]], 0.032, w + 1.57, '#bfae55'); }
      else { for (let i = 0; i < (low ? 1 : 4); i++) { const w = a + i * 2.4, y = h * (0.3 + 0.16 * i); blade(S, [[0, y, 0], [Math.cos(w) * 0.12, y + 0.1, Math.sin(w) * 0.12]], low ? 0.045 : 0.026, w + 1.57, '#8db96c'); } S.turned([[0, 0], [0.075, 0.03]], 5, k % 2 ? '#6ba9f4' : '#5593e6', [0, h, 0], [S.r(-0.3, 0.4), a, 0], 1, { foot: false, jit: 0.1 }); }
    });
  }
  return lit(S, 1.0);
}
/** The little sack in your hand, with a patch in the colour of what is in it. */
function sackGeo() {
  const S = new Shape(false, 514); S.turned([[0, 0], [0.043, 0.004], [0.058, 0.04], [0.05, 0.078], [0.02, 0.104], [0.034, 0.132]], 9, '#cdb286', [0, -0.128, 0], undefined, 1, { foot: false, jit: 0.16 }); S.add(new THREE.TorusGeometry(0.022, 0.006, 4, 9).rotateX(Math.PI / 2), '#8a5a36', [0, -0.024, 0], undefined, 1, { foot: false }); return S.build().still;
}

// ───────────── where, and how far they are ─────────────
const views = new Map(), GOLD = Math.PI * (3 - Math.sqrt(5)), UP = new THREE.Vector3(0, 1, 0), GREEN = new THREE.Color(0.7, 1.12, 0.6), WHITE = new THREE.Color(1, 1, 1);
let near = [], spots = [], stale = true, low = false, look = '', set = '', sets = null, sown = { up: [], young: [] }, drawn = { sprouts: 0, crops: 0 };
const aged = (b) => daysGone() - b.day, ripe = (b) => b.what !== null && aged(b) >= GROWS;
/** Is a spot on a bed (or within `more` metres of one)? */
const bedAt = (x, z, more = 0) => { const r = R + more; for (const s of spots) if ((s.x - x) ** 2 + (s.z - z) ** 2 < r * r) return true; return false; };
/** All about a bed that stays: where its plants stand and how large each will be. */
function viewOf(b) {
  let v = views.get(b); if (v) return v; const x = b.x, z = b.z, y = heightAt(x, z), D = mulberry32((Math.round(b.a * 100) * 31 + Math.round(b.b * 100) * 17 + b.face * 7919) >>> 0), e = 0.7, nx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), nz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  const lie = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(-nx, 1, -nz).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, D() * TAU)), chill = coldAt(x, z, y), flower = isFlower(b.what), n = flower ? 11 : 13;
  v = { b, chill, year: yearOf({ x, z }), out: 1, snow: 0, trod: { x, z, r: 0.42 }, soil: { x, y, z, m16: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), lie, new THREE.Vector3(1, 1, 1)).toArray(new Float32Array(16)) }, plants: [] };
  for (let i = 0; i < n; i++) {
    const a = i * GOLD + D() * 0.5, q = Math.sqrt((i + 0.35) / n) * R * 0.86, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, py = heightAt(px, pz) + 0.05 * (1 - (q / R) ** 2), s = (flower ? 1.05 : 0.9) + D() * 0.38, tall = s * (0.82 + 0.4 * D()), ry = D() * TAU;
    const p = { it: { id: `bed${b.face}:${b.a}:${b.b}:${i}`, x: px, z: pz, y: py, ry, s0: s, t0: tall, keep: (i * 0.618 + 0.31) % 1, chill, kind: flower ? b.what : 0, color: flower ? flowerColour(b.what) : new THREE.Color(1, 1, 1) }, green: [] };
    for (let k = 0; k < (flower ? 3 : 2); k++) { const w = D() * TAU, d = k ? 0.07 + D() * 0.12 : 0, g = 0.9 + D() * 0.55; p.green.push({ x: px + Math.cos(w) * d, z: pz + Math.sin(w) * d, y: py, ry: D() * TAU, s0: g, t0: g * (0.85 + 0.4 * D()) }); }
    v.plants.push(p);
  }
  views.set(b, v); return v;
}
const size = (it, k, tall = k) => { if (it.k === k && it.t === tall) return it; it.k = k; it.t = tall; it.s = it.s0 * k; it.sy = it.t0 * tall; it.m16 = undefined; return it; };
/** What is seen of the beds near you. */
function draw() {
  const soil = [], green = [], crops = []; sown = { up: [], young: [] };
  for (const b of near) {
    const v = viewOf(b), age = aged(b), leaf = smooth(0.4, 2.1, age), out = smooth(1.7, GROWS, age); soil.push(v.soil); if (b.what === null || v.snow > 0.5) continue;
    if (!isFlower(b.what)) { const t = smooth(1.2, GROWS, age); v.plants.forEach((p, i) => { if (low && i > 8) return; if (age < 1.5) { if (leaf > 0.03) for (const g of low ? p.green.slice(0, 1) : p.green) green.push(size(g, 0.35 + 0.65 * leaf)); return; } p.it.color.copy(GREEN).lerp(WHITE, smooth(1.9, GROWS, age)); crops.push(size(p.it, 0.6 + 0.4 * t, 0.3 + 0.7 * t)); }); continue; }
    v.plants.forEach((p, i) => {
      if (low && i > 7) return; const now = p.it.keep < v.out; if (out > 0.02 && now) (out >= 1 ? sown.up : sown.young).push(size(p.it, 0.25 + 0.75 * out));
      const k = leaf * (now ? 1 - 0.35 * out : 1); if (k > 0.03) for (const g of low ? p.green.slice(0, 2) : p.green) green.push(size(g, 0.3 + 0.7 * k));
    });
  }
  sets.soil.setItems(soil, () => (low ? 1 : 0)); sets.green.setItems(green, () => (low ? 1 : 0)); sets.crops.setItems(crops, (it) => (cropOf.get(it) === 'flax' ? 2 : 0) + (low ? 1 : 0)); drawn = { sprouts: green.length, crops: crops.length };
  world.sown = sown; if (world.refreshPicks) world.refreshPicks();
}
const cropOf = new WeakMap();
/** Has one come within sight, or grown a step, or has its season turned? (Twice a second.) */
function check() {
  const s = seasonState.season, cool = seasonState.cooling, cx = camera.position.x, cz = camera.position.z; if (stale) { for (const b of views.keys()) if (!beds().includes(b)) views.delete(b); spots = beds().map((b) => ({ x: b.x, z: b.z })); }
  near = beds().map((b) => [Math.hypot(b.x - cx, b.z - cz), b]).filter(([d]) => d < SEEN).sort((a, b) => a[0] - b[0]).slice(0, 60).map(([, b]) => b); let key = low ? 'l' : 'h';
  for (const b of near) { const v = viewOf(b), age = aged(b); if (!isFlower(b.what) && b.what) for (const p of v.plants) cropOf.set(p.it, b.what); v.out = flowersOut(v.chill, s, cool, v.year); v.snow = snowFrom(v.chill, s, v.year); key += `|${v.plants[0].it.id}${b.what}:${age < GROWS ? Math.floor(age * 24) : 'x'}:${Math.round(v.out * 9)}${v.snow > 0.5 ? 's' : ''}`; }
  const all = near.map((b) => viewOf(b).trod), at = near.map((b) => viewOf(b).plants[0].it.id).sort().join(); if (at !== set) { set = at; treadGrass(all, 'beds'); }
  if (key !== look || stale) { look = key; stale = false; draw(); }
}
const changed = () => { stale = true; saveSoon(); check(); if (world.refreshSmall) world.refreshSmall(); };

// ───────────── sowing and cutting ─────────────
let others = () => false;
/** Why nothing can be sown at a spot, in a few words, or null. */
function whyNot(x, z) {
  if (onDock(x, z)) return 'Not on the jetty'; const rv = riverNear(x, z); if (heightAt(x, z) < 0.35 || tarnDepth(x, z) > 0 || (rv && rv.d < rv.w / 2 + R)) return 'Not in the water';
  const no = BARREN[underfoot(x, z)]; if (no) return no; if (trailDist(x, z) < R + 0.7) return 'Not on a path'; if (slopeAt(x, z) > 0.5 || !walkable(x, z)) return 'The ground is too steep here';
  if (beds().some((b) => b.what !== null && Math.hypot(b.x - x, b.z - z) < R * 1.9)) return 'Too near the other bed';
  if (siteAt(x, z, -1) || nearReserved(x, z, R) || others(x, z, R) || (store.camp && Math.hypot(store.camp.x - x, store.camp.z - z) < R + 1.7)) return 'Something stands here already';
  for (const t of treeSpots) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (R + (t.br || 0.32) * t.s) ** 2) return 'A tree is in the way'; for (const o of obstacles) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (R * 0.9 + o.r) ** 2) return 'Something is in the way';
  return null;
}
/** Room for a bed before you: straight ahead if it can be, else a little to one side. `{ x, z }`, or `{ why }`. */
function before() {
  let why = null; for (let i = 0; i < 7; i++) { const a = player.rot + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42, x = player.x + Math.sin(a) * 1.4, z = player.z + Math.cos(a) * 1.4, no = whyNot(x, z); if (!no) return { x, z }; why = why || no; } return { why };
}
/** A bed at `at`, `old` days old. (Into the bare earth of one that was cut, if there is one.) */
function lay(what, at, old = 0) { store.beds = beds().filter((b) => b.what !== null || Math.hypot(b.x - at.x, b.z - at.z) > R * 1.5); beds().push(keep({ x: at.x, z: at.z, what, day: Math.round((daysGone() - old) * 1000) / 1000 })); changed(); }
/** Sow a bed of it where you stand, or say why it cannot be. */
function sow(what) {
  if (beds().length >= MOST) { toast(`${MOST} beds are all one world has room for.`, 4); return; } const at = before(); if (at.why) { toast(`${at.why}. Sow on open ground, where grass grows.`, 4); return; }
  const type = isFlower(what) ? 'flower' : 'item'; if (!take(type, what)) return; if (!held()) { const more = packSlots().find((it) => it && it.type === type && growsFrom(it) === what); if (more) hold(more.uid); } // (one stack is used up: the next)
  player.pickT = 0.6; player.rot = Math.atan2(at.x - player.x, at.z - player.z); lay(what, at); dust(at.x, at.z, 0.6, 6, '#7a6048'); for (let i = 0; i < 3; i++) setTimeout(() => burst(at.x, at.z, { range: 14, vol: 0.13, type: 'lowpass', freq: 620 + i * 170, q: 0.8, attack: 0.03, release: 0.13 }), 90 + i * 150);
  if (store.sownOnce) return; store.sownOnce = true; const v = viewOf(beds()[beds().length - 1]); toast(!isFlower(what) ? 'Sown. It sprouts tomorrow, and is ripe in about three days.' : v.out < 0.3 ? 'Sown. They sprout tomorrow, but it is too cold for them to bloom before spring.' : 'Sown. They sprout tomorrow, and bloom in about three days.', 5);
}
const ripeNear = () => { let best = null, bd = R + 0.9; for (const b of near) { if (isFlower(b.what) || !ripe(b)) continue; const d = Math.hypot(b.x - player.x, b.z - player.z); if (d < bd) { bd = d; best = b; } } return best; };

/** Is there room for all that a ripe bed of it gives? (It is cut once: what found no room was lost.) */
const takes = (what) => room(what) >= CROPS[what].gives;

export function initSowing() {
  const plant = (wind, fade) => bothSides(weatherize(addWind(new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true }), wind, fade), 'lam')), earth = weatherize(std('#ffffff', { vertexColors: true }), 'std');
  sets = { soil: slotSet([earthGeo(false), earthGeo(true)], earth, 60), green: slotSet([sproutGeo(false), sproutGeo(true)], plant(0.45, [34, 62]), 1600), crops: slotSet([cropGeo('grain', false), cropGeo('grain', true), cropGeo('flax', false), cropGeo('flax', true)], plant(0.5, [55, 90]), 800, { colored: true }) };
  beds(); others = world.taken || others; const was = others; world.taken = (x, z, more = 0) => was(x, z, more) || bedAt(x, z, more); placeRule((x, z, r) => (bedAt(x, z, r) ? 'What you sowed grows here' : null)); // (no fern and no flower of the wild in a bed)
  onQualityChange((o) => { const now = (o.grass || 0) < 0.65; if (now === low) return; low = now; stale = true; }); onCross(() => { views.clear(); set = ''; stale = true; });

  let seeds = null, place = { why: null }, from = '', when = -9;
  /** Where it would go now (looked for again five times a second as you walk, and every other second while you stand). */
  const spot = () => { const now = clock.elapsed, q = `${player.x.toFixed(1)}:${player.z.toFixed(1)}:${player.rot.toFixed(1)}:${beds().length}`; if (now < when || now - when > (q === from ? 2 : 0.2)) { when = now; from = q; place = before(); } return place; };
  registerAction({
    id: 'sow', key: 'KeyE', keyLabel: 'E', score: () => (spot().why ? -60 : -6) /* (after all else that E does where you stand: with seeds in the hand it sowed beside a machine instead of getting in) */, icon: () => '<path d="M12 20v-8M12 13c-1-3.600-3.600-5.200-7-5.200 0 3.600 2.600 5.700 7 5.200zM12 11.200c.6-3.900 3-6 6.800-6.200.2 3.900-2.300 6.300-6.800 6.200z"/><path d="M5 20.500c4.400-1.300 9.600-1.300 14 0"/>',
    available: () => activity.free && !player.mode && !player.ride && (seeds = growsFrom(held())) !== null, disabled: () => !!spot().why, label: () => spot().why || `Sow ${nameIn(seeds)}`, run: () => sow(seeds),
  });
  registerAction({
    id: 'reap', key: 'KeyE', keyLabel: 'E', score: () => 5, icon: () => '<path d="M12 21V9M12 9c-2-1.200-2.600-3.200-2-5.500C11 4 12 5 12 6.500 12 5 13 4 14 3.500c.6 2.300 0 4.300-2 5.500zM12 14c-2 0-3.500-1-4-3 2 0 3.500 1 4 3zM12 14c2 0 3.500-1 4-3-2 0-3.500 1-4 3z"/>',
    available: () => activity.free && !player.mode && !player.ride && !!ripeNear(), disabled: () => { const b = ripeNear(); return !!b && !takes(b.what); }, label: () => { const b = ripeNear(); return !b ? '' : takes(b.what) ? CROPS[b.what].does : 'Backpack is full'; },
    run: () => { const b = ripeNear(); if (!b) return; const n = give(b.what, CROPS[b.what].gives); if (!n) return; const i = beds().indexOf(b), at = { x: b.x, z: b.z }; rises(at.x, heightAt(at.x, at.z) + 0.7, at.z, b.what, `+${n}`); if (!store.reapedOnce) { store.reapedOnce = true; toast('Sow one of them again, and in three days there is more.', 4.5); } player.pickT = 0.6; beds().splice(i, 1, keep({ ...at, what: null, day: Math.round(daysGone() * 1000) / 1000 })); burst(at.x, at.z, { range: 16, vol: 0.16, type: 'bandpass', freq: 2600, q: 0.7, attack: 0.02, release: 0.2 }); changed(); },
  });
  packActions((it) => { const what = growsFrom(it); return what === null ? [] : [{ label: 'Sow a bed here', primary: true, run: () => { togglePanel('backpack', false); if (!activity.free || player.mode || player.ride) { toast('You sow on your own two feet.', 3); return; } hold(it.uid); sow(what); } }]; });
  registerCommand('sow', 'sow [0-6 | grain | flax] [days old]: a bed before you, without seeds', (a) => {
    const what = CROPS[a[0]] ? a[0] : Math.max(0, Math.min(flowerKinds() - 1, parseInt(a[0], 10) || 0)), at = before(); if (at.why) return `${at.why}.`; lay(what, at, parseFloat(a[1]) || 0); return `A bed of ${isFlower(what) ? flowerName(what) : what}, ${parseFloat(a[1]) || 0} days old.`;
  });

  // the sack in your hand (in your pocket, while you do something else with it: sit, ride, walk hand in hand)
  const sack = new THREE.Mesh(sackGeo(), earth), patch = new THREE.Mesh(new THREE.CircleGeometry(0.021, 7).translate(0, -0.078, 0.0565), new THREE.MeshLambertMaterial({ color: '#ffffff' })); sack.castShadow = true; sack.visible = false; sack.add(patch); (hero ? hero.hands[1] : scene).add(sack);
  let some = false, carry = 0; const P = new THREE.Vector3(), Q = new THREE.Quaternion(), inHand = () => { const what = growsFrom(held()); some = what !== null; if (some) patch.material.color.copy(isFlower(what) ? flowerColour(what) : new THREE.Color(ITEM[what].tint)); }; onPack(inHand); inHand();
  hooks.pose.push((dt) => {
    const bent = player.pickT > 0; carry = damp(carry, some && !bent && activity.free && !player.mode && !player.ride && !player.seat && !player.asleep && !(friend && friend.st.hold > 0.2) ? 1 : 0, 9, dt); sack.visible = some && (carry > 0.3 || bent); if (!sack.visible) return;
    if (sack.parent !== hero.hands[1]) hero.hands[1].add(sack); // (you may have changed your clothes: another figure, with hands of its own)
    if (!bent) { hero.root.updateMatrixWorld(true); hero.chest.localToWorld(P.set(0.19, 0.8 - hero.dims.hip, 0.27)); reach(hero, 1, P, carry); } hero.root.getWorldQuaternion(Q); hero.hands[1].getWorldQuaternion(sack.quaternion).invert().multiply(Q); // (it hangs straight down)
  });

  let wait = 0; check(); if (beds().length && world.refreshSmall) world.refreshSmall();
  hooks.frame.push((dt) => {
    if ((wait -= dt) > 0) return; wait = 0.5; const old = beds().filter((b) => b.what === null && aged(b) > 1 && Math.hypot(b.x - player.x, b.z - player.z) > 25); if (old.length) { store.beds = beds().filter((b) => !old.includes(b)); changed(); } else check(); // (the grass has closed over it)
  });
}
/** For the tests: every bed, and what is drawn of those near you. */
export const bedsView = () => ({ beds: beds().map((b) => ({ what: b.what, x: b.x, z: b.z, age: aged(b), ripe: ripe(b) })), near: near.length, up: sown.up.length, young: sown.young.length, ...drawn, why: whyNot, seeds: count('flower') });
