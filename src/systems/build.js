// Building (docs/around-the-world.md, "What you make"): setting things of your own down in the world, where they stay.
//
// Every kind of thing that can be built is told here once (`buildKind`): the workbench and the furnace (features/workshop.js),
// a bed, the rocket's pad. To build one you see it in front of you as a ghost, laid to the ground: green where it can
// stand; where it cannot, it slips to the nearest place that will do, or stands red with the reason while a paler one shows
// where to go. R turns it, E sets it down, Esc lets it be. What it costs is taken then, from your backpack and from the
// chests near you.
//
// What stands is `store.built`, a list of kept things (systems/kept.js): `{ id, kind, x, z, rot, …its own state }`. Each is in
// your way, treads the grass down, is drawn whole near you, as one plain shape further off and not at all beyond that, and
// goes on with its work by the game's clock wherever you are (`tick`).
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { coarsePointer } from '../core/env.js';
import { world, obstacles, hooks } from '../core/state.js';
import { TAU, clamp, smooth, angDiff } from '../core/math.js';
import { onCross, wayFrom } from '../core/fold.js';
import { heightAt, walkable, onIce, onDock, riverNear, tarnDepth, trailDist, siteAt, shrineSiteAt, nearReserved } from '../core/shape.js';
import { glowTex, mergeStatic } from '../core/materials.js';
import { treeSpots } from '../world/vegetation.js';
import { treadGrass } from '../world/grassfield.js';
import { player } from '../characters/player.js';
import { toast } from '../ui/hud.js';
import { store, saveSoon } from './save.js';
import { keep } from './kept.js';
import { daysGone } from './clock.js';
import { activity } from './activity.js';
import { registerAction } from './actions.js';
import { camForward } from './input.js';
import { cameraWalls, bulks } from './camera.js';
import { onQualityChange } from './quality.js';
import { voice, noise } from './audio.js';
import { recipe, recipeOf } from './recipes.js';
import { TOOL, STACK, give, have, room, takeOf, costText } from './items.js';
import { packSlots, freePlaces, SLOTS, kindOf } from './pack.js';

// ───────────── kinds ─────────────
const kinds = new Map();
/** What every station does that has nothing of its own to say about it: features/workshop.js puts it in here (its jobs, and what E is for beside it). */
export const stationRules = { use: null, label: null, can: null, tick: null, fresh: null, keeps: null, till: null };
/** In how many hours from now a station has so many hours of its work done (features/workshop.js: with what works by the wind, as the wind will blow). */
export const tillDone = (it, h) => (stationRules.till && h > 0 ? stationRules.till(it, h) : h);
/**
 * A kind of thing that can be built:
 *   name, says      what it is called, and a line about it
 *   cost            what it takes, `{ item id: how many }` (systems/items.js); given back when it is taken down. With a cost it is listed in the workshop's panel
 *   r               how much ground it takes (a radius in metres): kept clear of trees, rocks, paths and other buildings
 *   tall            its height (m): how far off it is still drawn goes by it (or `near` and `hide`, in metres)
 *   blocks          `[[x, z, r], …]` in its own frame: what is in your way (one round of 0.8 r if left out, [] for nothing)
 *   grass           `[[x, z, r], …]`: where no grass grows (one round of 0.9 r if left out)
 *   dist            how far in front of you it is held while you look for its place
 *   slope, flat     the steepest ground it stands on (rise over run, 0.35); `flat`: level ground only
 *   lean            how much it leans with the ground: 0 upright (its foot must reach half a metre into the ground) to 1
 *   water           true: it may stand in water; its own `ok` says where
 *   ok(x, z, rot)   more it asks of its place: why not, in a few words, or null
 *   snap(x, z, rot)   a better spot close by that draws it to itself (a river's edge): `{ x, z, rot }`, or null
 *   make(low)       its model, a THREE object: front toward +z, foot at y = 0; `low` for the cheap form. Made once and copied, so
 *                   what `show` moves is found by name (`view.part(name)`), and a mesh with `userData.own` gets a material of its own
 *   far()           the plain shape for further off (the cheap form in one piece if left out)
 *   show(it, view, dt, t)   each frame while it is drawn whole: its moving parts (with `afar` also while only its plain shape is drawn, `view.level` 1: a furnace's smoke)
 *   tick(it, hours)  what it does by the game's clock, near or far (`hours` of the game since the last time: a night slept through comes in one piece)
 *   use(it), label(it), can(it), reach     what E does beside it, in how many words, and whether it does now
 *   fresh()         the state a new one begins with
 *   keeps(it)       why it cannot be taken down now, or null
 *   station         true: things are made at it (features/workshop.js runs its jobs, and gives it `use`, `label` and `tick`)
 *   hidden(), blocked()   as in a recipe (systems/recipes.js)
 */
export function buildKind(id, def) {
  const r = def.r || 1, K = Object.assign({ id, name: id, says: '', cost: null, tall: 1.2, slope: 0.35, lean: 0, reach: 1.5 }, def, { r });
  if (K.station) for (const k in stationRules) if (!def[k]) K[k] = (...a) => (stationRules[k] ? stationRules[k](...a) : null);
  K.blocks = def.blocks || [[0, 0, r * 0.8]]; K.grass = def.grass || [[0, 0, r * 0.9]]; K.dist = def.dist || Math.max(1.9, r + 1.2);
  K.near = def.near || clamp(38 + K.tall * 9, 45, 130); K.hide = def.hide || clamp(K.tall * 110, 130, 900);
  kinds.set(id, K);
  if (K.cost) recipe({ id, name: K.name, says: K.says, sort: 'station', at: 'hand', cost: K.cost, hours: 0, place: id, hidden: K.hidden || (() => false), blocked: K.blocked || (() => null) });
  return K;
}
export const builtKind = (id) => kinds.get(id) || null;
export const buildKinds = () => [...kinds.keys()];

// ───────────── what stands ─────────────
if (!Array.isArray(store.built)) store.built = [];
/** All that stands in this world: read it, and change what it holds through `setDown`, `takeDown` and `changed`. */
export const built = () => store.built;
export const builtOf = (kind) => store.built.filter((it) => it.kind === kind);
export const builtById = (id) => store.built.find((it) => it.id === id) || null;
/** What stands within `r` metres of a spot (of one kind, or those a test picks), the nearest first. */
export function builtNear(x, z, r, kind) {
  const fits = typeof kind === 'function' ? kind : (it) => kind === undefined || it.kind === kind, out = [];
  for (const it of store.built) { const d = Math.hypot(it.x - x, it.z - z); if (d <= r && fits(it)) out.push([d, it]); }
  return out.sort((a, b) => a[0] - b[0]).map((q) => q[1]);
}
/** The thing whose ground a spot is on (or lies within `more` metres of), or null: for whatever grows, lies or is set down by itself. */
export function builtAt(x, z, more = 0) {
  for (const it of store.built) { const K = kinds.get(it.kind); if (!K || it.bare) continue; const r = K.r + more; if ((it.x - x) ** 2 + (it.z - z) ** 2 < r * r) return it; }
  return null;
}
world.taken = (x, z, more = 0) => !!builtAt(x, z, more); // (asked by the woods and the small plants, world/wilds.js, which know nothing of this file)
const listeners = new Set();
/** Call `fn(it, what)` when something has been set down ('set'), taken down ('gone') or has changed ('changed': a job, what a chest holds). */
export const onBuilt = (fn) => { listeners.add(fn); };
const tell = (it, what) => { saveSoon(); for (const fn of listeners) { try { fn(it, what); } catch (e) { console.error('built', e); } } };
/** Say that a thing's own state has changed: it is saved, and whoever shows it is told. */
export const changed = (it) => tell(it, 'changed');

// ───────────── what is at hand: your backpack, and the chests near you ─────────────
/** How near a chest must be for what is in it to count (m). */
export const HAND = 30;
const holds = [];
/** Something else that holds goods (a machine's hold: systems/ride.js): `fn(x, z, r)` gives those within reach, each with `slots`, `x`, `z`. */
export const addHolds = (fn) => { holds.push(fn); };
/** The chests about a spot, the nearest first: whatever stands there and has `slots` (a list as the backpack's); then the holds. */
export const chestsNear = (x = player.x, z = player.z, r = HAND) => builtNear(x, z, r, (it) => Array.isArray(it.slots)).concat(...holds.map((fn) => fn(x, z, r)));
/** As what a thing lies in a slot (a tool is one to itself), and how many of it. */
const typeOf = (id) => (TOOL[id] ? 'tool' : 'item'), most = (id) => (TOOL[id] ? 1 : STACK), isOf = (q, id) => !!q && q.key === id && q.type === typeOf(id);
const inSlots = (slots, id) => { let n = 0; for (const q of slots) if (isOf(q, id)) n += q.n; return n; };
/** How many of an item there are at hand. */
export const atHand = (id, x = player.x, z = player.z) => chestsNear(x, z).reduce((n, c) => n + inSlots(c.slots, id), have(id));
/** What of a cost is not at hand: `{ id: how many }`, empty if all is. */
export const shortOf = (cost, x = player.x, z = player.z) => Object.fromEntries(Object.entries(cost).map(([id, n]) => [id, n - atHand(id, x, z)]).filter(([, n]) => n > 0));
/** All you own, wherever it is: on you, in your chests and in your machines' holds, done at your stations or in the making there: `{ id: how many }`. */
export function owned() {
  const all = {}, put = (id, n) => { if (n > 0) all[id] = (all[id] || 0) + n; }, slots = (list) => { for (const q of list) if (q && q.type === 'item') put(q.key, q.n); };
  slots(packSlots()); for (const it of store.built) { if (Array.isArray(it.slots)) slots(it.slots); for (const id in it.out || {}) if (id[0] !== '*') put(id, it.out[id]); for (const j of it.jobs || []) { const r = recipeOf(j.r); for (const id in (r && r.gives) || {}) put(id, j.n * r.gives[id]); } }
  for (const fn of holds) for (const h of fn(player.x, player.z, 1e9)) slots(h.slots); return all;
}
/** Every chest of yours, and every hold. */
const stores = () => [...store.built.filter((it) => Array.isArray(it.slots)), ...holds.flatMap((fn) => fn(player.x, player.z, 1e9))];
/** What of a cost lies in chests of yours too far off to be at hand: `{ it: the chest, has: { id: how many }, far (m), n (chests) }`: the one with the most kinds of it, the nearest of these, and those that stand about it; or null. (`it` may be a machine: then it is in its hold.) (Of three chests side by side only one was told of, and planks that lay in the next were said to be missing.) */
export function laidBy(cost) {
  let best = null; const all = stores();
  for (const it of all) {
    if (Math.hypot(it.x - player.x, it.z - player.z) <= HAND) continue;
    const has = {}; for (const id in cost) { const n = Math.min(cost[id], inSlots(it.slots, id)); if (n > 0) has[id] = n; }
    const k = Object.keys(has).length; if (!k) continue; const { far } = wayFrom(player.x, player.z, it.x, it.z); if (!best || k > best.k || (k === best.k && far < best.far)) best = { it, has, far, k, n: 1 };
  }
  if (best) for (const it of all) {
    if (it === best.it || Math.hypot(it.x - best.it.x, it.z - best.it.z) > 45 || Math.hypot(it.x - player.x, it.z - player.z) <= HAND) continue;
    let more = 0; for (const id in cost) { const n = Math.min(cost[id] - (best.has[id] || 0), inSlots(it.slots, id)); if (n > 0) { best.has[id] = (best.has[id] || 0) + n; more = 1; } } best.n += more;
  }
  return best;
}
/** Is such a thing in the making at one of your stations, or done and waiting there? `{ at: the station, h: hours to go }`, or null. (With what it takes paid and gone, all of it stood in the workshop in red as missing, as if the order had not been heard.) */
export function inHand(r) {
  if (!r || !r.hours) return null; let best = null;
  for (const it of store.built) {
    if (!it.jobs) continue; if (it.out && (it.out['*' + r.id] || Object.keys(r.gives || {}).some((id) => it.out[id] > 0))) return { at: it, h: 0 };
    let h = 0; for (const j of it.jobs) { const q = recipeOf(j.r); if (!q) continue; h += (j.n - 1) * q.hours + j.left; if (q === r) { if (!best || h < best.h) best = { at: it, h: Math.max(h, 0.05) }; break; } }
  }
  if (best) best.h = tillDone(best.at, best.h); return best;
}
/** How much of an item lies done at your stations, how much more is in the making there, and in how many hours the last of that is done: `{ done, more, h }`. */
export function coming(id) {
  let done = 0, more = 0, h = 0;
  for (const it of store.built) { if (!it.jobs) continue; done += (it.out && it.out[id]) || 0; let t = 0; for (const j of it.jobs) { const r = recipeOf(j.r); if (!r) continue; t += (j.n - 1) * r.hours + (j.left === undefined ? r.hours : j.left); if (r.gives && r.gives[id]) { more += j.n * r.gives[id]; h = Math.max(h, tillDone(it, t)); } } }
  return { done, more, h };
}
/** Take a cost from the backpack first, then from the chests: all of it, or nothing (false). */
export function payHere(cost, x = player.x, z = player.z) {
  if (Object.keys(shortOf(cost, x, z)).length) return false;
  for (const id in cost) {
    let left = cost[id] - takeOf(id, cost[id]);
    for (const c of left > 0 ? chestsNear(x, z) : []) {
      const was = left;
      for (let i = c.slots.length - 1; i >= 0 && left > 0; i--) { const q = c.slots[i]; if (!isOf(q, id)) continue; const k = Math.min(left, q.n); q.n -= k; left -= k; if (q.n <= 0) c.slots[i] = null; }
      if (left < was) changed(c);
    }
  }
  return true;
}
/** What a list of slots holds most of, in a few words: "iron ore, coal", "flax, cloth and more"; or ''. (Of four chests side by side none said which it was.) */
export function holdsText(slots, most = 2) {
  const n = new Map(); for (const q of slots || []) if (q) { const K = kindOf(q.type), name = (typeof K.name === 'function' ? K.name(q) : K.name).toLowerCase(), was = n.get(name) || [0, 0]; n.set(name, [was[0] + 1, was[1] + q.n]); }
  const all = [...n].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).map(([name]) => name); return all.slice(0, most).join(', ') + (all.length > most ? ' and more' : '');
}
/** Put things into a list of slots (a chest's): on the stacks there first; what does not stack (`max` 1) whole, with all it holds. Returns how many went in. */
export function intoSlots(slots, item, max) {
  let left = item.n;
  if (max > 1) for (const q of slots) if (q && left > 0 && q.type === item.type && q.key === item.key && q.n < max) { const k = Math.min(left, max - q.n); q.n += k; if (item.list) (q.list || (q.list = [])).push(...item.list.splice(0, k)); left -= k; }
  for (let i = 0; i < slots.length && left > 0; i++) if (!slots[i]) { const k = Math.min(left, max); slots[i] = max === 1 ? Object.assign({}, item, { n: 1 }) : { type: item.type, key: item.key, n: k }; if (max > 1 && item.list) slots[i].list = item.list.splice(0, k); left -= k; }
  return item.n - left;
}
/** Give `n` of an item: into the backpack, and what finds no room there into the chests near. Returns how many found a place. */
export function giveHere(id, n, x = player.x, z = player.z) {
  let left = n - give(id, n);
  for (const c of left > 0 ? chestsNear(x, z) : []) { const k = intoSlots(c.slots, { type: typeOf(id), key: id, n: left }, most(id)); if (k) { left -= k; changed(c); } }
  return n - left;
}
/** Is there room for all of these, in the backpack and the chests near? */
export function roomHere(cost, x = player.x, z = player.z) {
  let free = freePlaces();
  const all = [packSlots(), ...chestsNear(x, z).map((c) => c.slots)]; for (const s of all.slice(1)) free += s.filter((q) => !q).length;
  for (const id in cost) { let left = cost[id]; for (const s of all) for (const q of s) if (isOf(q, id)) left -= most(id) - q.n; if (left > 0) free -= Math.ceil(left / most(id)); }
  return free >= 0 || (Object.keys(cost).length === 1 && Object.entries(cost).every(([id, n]) => room(id) >= n)); // (one thing alone has its room; of several each may have room and all together not, and the last of them were lost)
}

// ───────────── where it can stand ─────────────
/** The ground under a round of radius `r`: its height in the middle, how it slopes, its highest point, and how far it is from a plane. */
function lieOf(x, z, r) {
  const h = heightAt(x, z), e = Math.max(0.5, r * 0.8), nx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), nz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), rings = r > 2.5 ? [0.45, 0.95] : [0.9];
  let top = h, low = h, bump = 0;
  for (const q of rings) for (let k = 0; k < 8; k++) { const dx = Math.cos(k * TAU / 8) * r * q, dz = Math.sin(k * TAU / 8) * r * q, p = heightAt(x + dx, z + dz); top = Math.max(top, p); low = Math.min(low, p); bump = Math.max(bump, Math.abs(p - h - nx * dx - nz * dz)); }
  return { h, nx, nz, slope: Math.hypot(nx, nz), top, low, bump };
}
const rules = [];
/** One more rule for every place something is to be set down on: `fn(x, z, r, kind)` gives why not, or null. */
export const placeRule = (fn) => rules.push(fn);
/** Can a thing of this kind stand here? `{ ok, why }`, the reason in a few words. */
export function canStand(kind, x, z, rot = 0) {
  const K = kinds.get(kind), no = (why) => ({ ok: false, why }), r = K.r, lie = lieOf(x, z, r);
  if (!K.water) {
    if (onDock(x, z)) return no('Not on the jetty');
    if (onIce(x, z)) return no('Not on the ice');
    if (lie.low < 0.4 || tarnDepth(x, z) > 0) return no('Not in the water');
    const rv = riverNear(x, z); if (rv && rv.d < rv.w / 2 + r * 0.8) return no('Not in the river');
  }
  const own = K.ok && K.ok(x, z, rot); if (own) return no(own);
  if (!K.water && (lie.slope > (K.flat ? 0.1 : K.slope) || !walkable(x, z))) return no(K.flat ? 'This needs level ground' : 'The ground is too steep here');
  if (!K.water && lie.bump > 0.16 + r * (K.flat ? 0.05 : 0.12)) return no('The ground is too rough here');
  if (trailDist(x, z) < r + 1.1) return no('A path runs here');
  for (const it of store.built) { const O = kinds.get(it.kind); if (O && !it.bare && Math.hypot(it.x - x, it.z - z) < (O.r + r) * 0.92) return no(`Too near the ${O.name.toLowerCase()}`); }
  if (store.camp && Math.hypot(store.camp.x - x, store.camp.z - z) < r + 3.3) return no('Too near your tent');
  if (nearReserved(x, z, r + 0.8)) return no('Something stands here already');
  if (siteAt(x, z, -1) || shrineSiteAt(x, z, 20 + r)) return no('Too near a building');
  for (const t of treeSpots) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (r + (t.br || 0.32) * t.s + 0.15) ** 2) return no('A tree is in the way');
  for (const o of obstacles) if (!o.built && (o.x - x) ** 2 + (o.z - z) ** 2 < (r * 0.95 + o.r) ** 2) return no('Something is in the way');
  for (const fn of rules) { const why = fn(x, z, r, kind); if (why) return no(why); }
  return { ok: true, why: '' };
}

// ───────────── how it is drawn ─────────────
const forms = new Map(), views = new Map(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), T = new THREE.Quaternion(), Y = new THREE.Quaternion();
let low = false, awakeKey = '';
/** A kind's model, made once and copied: 'full', 'low' or 'far'. */
function formOf(K, form) {
  const key = K.id + ':' + form; let f = forms.get(key);
  if (!f) {
    if (form === 'far') { f = K.far ? K.far() : mergeStatic(K.make(true), { plain: true, deep: true }); f.traverse((o) => { if (o.isSprite) o.visible = false; if (o.isMesh) o.castShadow = false; }); }
    else f = K.make(form === 'low');
    forms.set(key, f);
  }
  const g = f.clone(true); g.traverse((o) => { if (o.userData.own && o.material) o.material = o.material.clone(); });
  return g;
}
/** A copy of a kind's model, to take a picture of (ui/workshop.js). */
export const modelOf = (kind) => { const K = kinds.get(kind); return K && K.make ? formOf(K, 'full') : null; };
/** Where a thing stands, and how it lies on the ground there. */
function layOut(g, K, x, z, rot) {
  const lie = lieOf(x, z, K.r), up = lie.h + (lie.top - lie.h) * 0.6 * (1 - K.lean);
  g.position.set(x, K.water ? 0 : up, z);
  g.quaternion.copy(T.setFromUnitVectors(UP, N.set(-lie.nx * K.lean, 1, -lie.nz * K.lean).normalize())).multiply(Y.setFromAxisAngle(UP, rot));
  if (K.settle) K.settle(g, x, z, rot);
}
/** A spot of its own frame on the plane. */
export const spotOn = (it, lx, lz) => { const c = Math.cos(it.rot), s = Math.sin(it.rot); return { x: it.x + lx * c + lz * s, z: it.z - lx * s + lz * c }; };
/** How a thing is drawn just now (`{ it, g, level, part(name) }`; level 2 whole, 1 a plain shape), or null where it is too far off. */
export const viewOf = (it) => { const v = views.get(it.id); return v && v.level ? v : null; };
function viewFor(it) {
  let v = views.get(it.id);
  if (!v) {
    const root = new THREE.Group(); root.userData.pooledLandmark = true; root.visible = false; scene.add(root);
    v = { it, K: kinds.get(it.kind), g: root, body: null, level: 0, rise: 1, laid: 0, parts: new Map(), blocks: [], tread: [], awake: false, low };
    v.part = (name) => { let p = v.parts.get(name); if (p === undefined) { p = (v.body && v.body.getObjectByName(name)) || null; v.parts.set(name, p); } return p; };
    views.set(it.id, v);
  }
  v.it = it;
  return v;
}
function setLevel(v, level) {
  if (v.level === level && v.low === low && (v.body || !level)) return;
  v.level = level; v.low = low; v.parts.clear();
  if (v.body) { v.g.remove(v.body); v.body.traverse((o) => { if (o.userData.own && o.material) o.material.dispose(); }); v.body = null; }
  if (level) { v.body = formOf(v.K, level === 1 ? 'far' : low ? 'low' : 'full'); v.g.add(v.body); layOut(v.g, v.K, v.it.x, v.it.z, v.it.rot || 0); v.laid = 0; }
  v.g.visible = !!level;
}
function drop(v) { setLevel(v, 0); wake(v, false); scene.remove(v.g); views.delete(v.it.id); }
/** In your way, and on the grass, while you are anywhere near. */
function wake(v, on) {
  for (const b of v.blocks) { const i = obstacles.indexOf(b); if (i >= 0) obstacles.splice(i, 1); }
  v.awake = on; v.blocks = []; v.tread = [];
  if (!on || v.it.bare) return;
  v.blocks = v.K.blocks.map(([x, z, r]) => Object.assign(spotOn(v.it, x, z), { r, built: v.it.id })); obstacles.push(...v.blocks);
  v.tread = v.K.grass.map(([x, z, r]) => Object.assign(spotOn(v.it, x, z), { r }));
}
function treadAll() {
  const key = [...views.values()].filter((v) => v.awake).map((v) => v.it.id + ':' + v.it.x.toFixed(1) + ':' + v.it.z.toFixed(1)).join(); if (key === awakeKey) return;
  awakeKey = key; const list = []; for (const v of views.values()) list.push(...v.tread);
  treadGrass(list, 'built'); if (world.refreshSmall) world.refreshSmall();
}
let looked = 0;
/** Which things are near enough to be drawn, whole or plainly; a few times a second is enough. */
function lookAbout(cam) {
  for (const it of store.built) {
    const K = kinds.get(it.kind); if (!K) continue; // (a kind this version of the game does not know: kept, not shown)
    const d = Math.hypot(it.x - cam.x, it.z - cam.z), was = views.get(it.id); if (!was && d > K.hide && d > 170) continue;
    const v = viewFor(it), near = K.near * (low ? 0.7 : 1), hide = K.hide * (low ? 0.6 : 1);
    if (!it.bare) setLevel(v, d < near + (v.level === 2 ? 5 : 0) ? 2 : d < hide ? 1 : 0);
    const awake = d < 150 + (v.awake ? 15 : 0); if (awake !== v.awake) wake(v, awake);
    if (!v.level && !v.awake) drop(v);
  }
  for (const [id, v] of views) if (!store.built.includes(v.it) && !builtById(id)) drop(v);
  treadAll();
}
onQualityChange((o) => { const was = low; low = o.grass < 0.65; if (was !== low) looked = 0; });
onCross(() => { for (const v of views.values()) { if (v.level) layOut(v.g, v.K, v.it.x, v.it.z, v.it.rot || 0); if (v.awake) wake(v, true); } awakeKey = ''; looked = 0; }); // (they stand where they stood on the ball, which may show elsewhere on the plane now)

// ── the dust it throws up ──
const puffs = [];
/** A little dust from the ground about a spot, `r` metres wide. */
export function dust(x, z, r = 1, n = 9, colour = '#b9a88c') {
  for (let i = 0; i < n; i++) {
    let p = puffs.find((q) => q.life <= 0);
    if (!p) { if (puffs.length > 26) return; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0 })); s.userData.pooledLandmark = true; s.visible = false; scene.add(s); puffs.push(p = { s, life: 0 }); }
    const a = (i + Math.random() * 0.7) / n * TAU, k = 0.7 + Math.random() * 0.5; // (its own shape each time: nothing of the world hangs on it)
    p.s.material.color.set(colour); p.s.position.set(x + Math.cos(a) * r * k, heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r) + 0.12, z + Math.sin(a) * r * k);
    p.vx = Math.cos(a) * (0.5 + r * 0.35); p.vz = Math.sin(a) * (0.5 + r * 0.35); p.vy = 0.35 + Math.random() * 0.5; p.size = 0.5 + r * 0.45; p.max = p.life = 0.8 + Math.random() * 0.5; p.s.visible = true;
  }
}
function blowDust(dt) {
  for (const p of puffs) {
    if (p.life <= 0) continue;
    p.life -= dt; if (p.life <= 0) { p.s.visible = false; continue; }
    const k = 1 - p.life / p.max; p.vx *= 1 - dt * 2.2; p.vz *= 1 - dt * 2.2; p.s.position.x += p.vx * dt; p.s.position.z += p.vz * dt; p.s.position.y += p.vy * dt * (1 - k);
    p.s.scale.setScalar(p.size * (0.5 + k)); p.s.material.opacity = 0.42 * smooth(0, 0.12, k) * (1 - k);
  }
}
/** Blows of a hammer on wood (`tone` about 420), stone (900) or iron (1800), and the thump of it coming to rest. */
export function knocks(x, z, n = 3, tone = 420, gap = 0.13) {
  const v = voice(x, z, 45, 0.55, 'ambience'); if (!v) return; const { ctx, out, t } = v;
  for (let i = 0; i <= n; i++) {
    const at = t + i * gap + (i === n ? 0.03 : 0), last = i === n, s = noise(ctx), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = last ? 'lowpass' : 'bandpass'; f.frequency.value = last ? 190 : tone * (0.92 + i * 0.07); f.Q.value = last ? 0.8 : 5;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(last ? 0.9 : 1.3, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + (last ? 0.26 : 0.09));
    s.connect(f).connect(g).connect(out); s.start(at, Math.random() * 3); s.stop(at + 0.35);
  }
}

// ───────────── setting down and taking down ─────────────
/** Set a thing down at a spot, facing `rot`, without asking whether it can stand there and without cost. `o.state`: of its own; `o.quiet`: no dust, no sound; `o.bare`: nothing to be seen of it (the jobs of a fire that stands there already). Returns it. */
export function setDown(kind, x, z, rot = 0, o = {}) {
  const K = kinds.get(kind); if (!K) return null;
  const it = keep(Object.assign({ id: store.built.reduce((n, q) => Math.max(n, q.id || 0), 0) + 1, kind, x, z, rot }, o.bare ? { bare: true } : {}, K.fresh ? K.fresh() : {}, o.state || {}));
  store.built.push(it);
  if (!o.bare) { const v = viewFor(it); if (!o.quiet) { v.rise = 0; dust(x, z, K.r * 0.8); knocks(x, z, 3, K.tone); } }
  looked = 0; tell(it, 'set');
  return it;
}
/** Take a thing down; what it cost is given back. Returns null, or why it cannot be done. */
export function takeDown(it, o = {}) {
  const K = kinds.get(it.kind), i = store.built.indexOf(it); if (i < 0) return 'It is not there any more';
  const why = !o.force && K && K.keeps && K.keeps(it); if (why) return why;
  const back = !o.free && K && K.cost; store.built.splice(i, 1); if (back && !roomHere(back)) { store.built.splice(i, 0, it); return 'There is no room for what it is made of'; } // (asked when it is off the list: an empty chest is no room for its own planks)
  const { x, z } = it, v = views.get(it.id); if (v) drop(v);
  if (!it.bare && !o.quiet && K) { dust(x, z, K.r * 0.8); knocks(x, z, 2, K.tone); }
  if (back) { for (const id in back) giveHere(id, back[id], player.x, player.z); if (!o.quiet) toast(`${K.name} taken down. You have ${costText(back)} back.`, 3); }
  looked = 0; tell(it, 'gone');
  return null;
}

// ───────────── the ghost in front of you ─────────────
const ghostMat = new THREE.MeshStandardMaterial({ color: '#7fd68a', emissive: '#2f7a3c', emissiveIntensity: 0.55, transparent: true, opacity: 0.62, roughness: 1, flatShading: true });
const thereMat = ghostMat.clone();
const ringGeo = new THREE.RingGeometry(0.93, 1, 48, 1), ringMat = new THREE.MeshBasicMaterial({ color: '#9dffb0', transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
const GOOD = [new THREE.Color('#8fe39a'), new THREE.Color('#2f7a3c')], BAD = [new THREE.Color('#f08a78'), new THREE.Color('#8a2a1c')];
let P = null;
const placers = new Set(), FIRST = { ride: 'Get off first.', sit: 'Get up first.', lie: 'Get up first.', fish: 'Take in your line first.' }; // (what to do before you can build)
/** Call `fn(state)` when you begin to look for a place, when what the ghost says changes, and with null when it is over (ui/workshop.js). */
export const onPlacing = (fn) => { placers.add(fn); };
const tellPlacing = () => { const s = placing(); for (const fn of placers) fn(s); };
/** Where E sets it down although it cannot stand where you look: where the second, paler ghost stands. Null if there is none, or something else is wrong. */
const elsewhere = () => (P && !P.ok && P.to && !P.short ? P.to : null);
/** What you are looking for a place for, and where it would stand now: `{ kind, name, ok, why, there (elsewhere), cost, x, z, rot }`, or null. */
export const placing = () => (P ? { kind: P.kind, name: P.K.name, ok: P.ok, why: P.why, there: elsewhere(), cost: P.o.free ? null : P.K.cost, x: P.x, z: P.z, rot: P.rot } : null);
/**
 * Hold a thing of this kind in front of you, to set it down. `o.free`: it costs nothing; `o.state`: its own state from the start;
 * `o.done(it)` when it stands; `o.left()` when you let it be. False if it cannot be paid for.
 */
export function startPlacing(kind, o = {}) {
  const K = kinds.get(kind); if (!K) return false;
  if (!o.free && K.cost && Object.keys(shortOf(K.cost)).length) { toast(`You need ${costText(shortOf(K.cost))} more for that.`); return false; }
  if (!activity.free) { toast(FIRST[activity.current] || 'Not just now.', 3); return false; } // (the ghost was gone again with the next frame, without a word)
  stopPlacing();
  const g = new THREE.Group(), body = formOf(K, 'low'), ring = new THREE.Mesh(ringGeo.clone().rotateX(-Math.PI / 2), ringMat); g.userData.pooledLandmark = true;
  body.traverse((q) => { if (q.isSprite || q.isPoints || q.userData.lightOnly) q.visible = false; if (q.isMesh) { q.material = ghostMat; q.castShadow = q.receiveShadow = false; q.renderOrder = 3; } });
  ring.frustumCulled = false; g.add(body); scene.add(g, ring);
  P = { kind, K, o, g, body, ring, turn: 0, rot: 0, x: player.x, z: player.z, ok: false, why: '', bad: '', short: '', to: null, hunt: null, there: null, t: 0, from: { x: player.x, z: player.z }, locked: !!document.pointerLockElement, wait: 0 };
  aimGhost(0); tellPlacing();
  return true;
}
export function stopPlacing() {
  if (!P) return; const was = P; P = null; scene.remove(was.g, was.ring); if (was.there) scene.remove(was.there); was.ring.geometry.dispose();
  if (!was.done && was.o.left) was.o.left();
  tellPlacing();
}
/**
 * Where it could stand, when it cannot where you look: the nearest such place, looked for ring by ring, a little each frame. Within SLIP
 * metres the ghost goes there of itself; further off a second, paler one stands there, the words say which way, and E sets it down there: nobody has to walk to it. (Between ground that will
 * do and ground that is too steep the eye sees no difference: somebody new tried a whole beach, spot by spot.)
 */
const RINGS = [1, 2, 3, 4.5, 6, 8, 10.5, 13.5, 17, 21, 26], SLIP = 3.2;
function seek(x, z, rot, f) {
  const up = heightAt(player.x, player.z), good = (a, b) => Math.abs(heightAt(a, b) - up) < 1.5 + 0.55 * Math.hypot(a - player.x, b - player.z) && canStand(P.kind, a, b, rot).ok; // (not at the top of a cliff, nor at its foot)
  if (P.wait === 0.08 && P.to && !good(P.to.x, P.to.z)) P.to = null;
  let H = P.hunt; if (!H || Math.hypot(H.x - x, H.z - z) > 3) H = P.hunt = { x, z, ring: 0, k: 0 };
  for (const t0 = performance.now(); H.ring < RINGS.length && performance.now() - t0 < 1.2;) {
    const R = RINGS[H.ring], n = Math.max(8, Math.round(TAU * R / 2)), a = Math.atan2(f.x, f.z) + (H.k % 2 ? 1 : -1) * Math.ceil(H.k / 2) * TAU / n, px = H.x + Math.sin(a) * R, pz = H.z + Math.cos(a) * R; // (before you first, then to either side)
    if (++H.k >= n) { H.k = 0; H.ring++; }
    if (P.to && Math.hypot(P.to.x - x, P.to.z - z) <= Math.hypot(px - x, pz - z)) H.ring = RINGS.length; else if (good(px, pz)) { P.to = { x: px, z: pz }; H.ring = RINGS.length; }
  }
}
/** Which way a spot lies, and how far: "12 m to your left". */
function whichWay(q, f) {
  const dx = q.x - player.x, dz = q.z - player.z, a = Math.atan2(dz * f.x - dx * f.z, dx * f.x + dz * f.z), d = Math.max(1, Math.round(Math.hypot(dx, dz)));
  return `${d} m ${Math.abs(a) < 0.6 ? 'ahead' : Math.abs(a) > 2.5 ? 'behind you' : a > 0 ? 'to your right' : 'to your left'}`;
}
/** The ghost goes where you look, a step or two before you; by another thing it falls in line with that (a yard looks better straight). */
function aimGhost(dt) {
  const f = camForward(), K = P.K; let x = player.x + f.x * K.dist, z = player.z + f.z * K.dist;
  let rot = Math.atan2(-f.x, -f.z) + P.turn; const by = builtNear(x, z, 9, (it) => !it.bare)[0];
  if (by) { const q = by.rot + Math.round((rot - by.rot) / (TAU / 8)) * (TAU / 8); if (Math.abs(angDiff(rot, q)) < 0.24) rot = q; }
  const to = K.snap && K.snap(x, z, rot); if (to) ({ x, z, rot } = to);
  if ((P.wait -= dt) <= 0) {
    P.wait = 0.08; const s = canStand(P.kind, x, z, rot), short = P.o.free || !K.cost ? {} : shortOf(K.cost);
    P.bad = s.ok ? '' : s.why; P.short = Object.keys(short).length ? `You need ${costText(short)} more` : '';
  }
  if (P.bad && !K.snap && !K.water) seek(x, z, rot, f); else P.to = P.hunt = null;
  const slips = P.to && Math.hypot(P.to.x - x, P.to.z - z) < SLIP; if (slips) ({ x, z } = P.to);
  P.x = x; P.z = z; P.rot = rot; layOut(P.g, K, x, z, rot);
  const why = P.bad && !slips ? P.bad + (P.to ? `. It can stand ${whichWay(P.to, f)}` : '') : P.short;
  if ((why === '') !== P.ok || why !== P.why) { P.ok = why === ''; P.why = why; tellPlacing(); }
  if (P.to && !slips && !P.there) { const there = P.there = new THREE.Group(); there.userData.pooledLandmark = true; there.add(P.body.clone(true)); there.traverse((q) => { if (q.isMesh) q.material = thereMat; }); scene.add(there); }
  if (P.there) { P.there.visible = !!P.to && !slips; if (P.there.visible) { layOut(P.there, K, P.to.x, P.to.z, rot); thereMat.opacity = 0.42 + 0.16 * Math.sin((P.t += dt) * 4); } }
  const [c, e] = P.ok ? GOOD : BAD; ghostMat.color.copy(c); ghostMat.emissive.copy(e); ringMat.color.copy(c);
  const q = P.ring.geometry.attributes.position; // (the ring lies on the ground, however that goes)
  if (!P.unit) P.unit = Float32Array.from(q.array);
  for (let i = 0; i < q.count; i++) { const rx = x + P.unit[i * 3] * K.r, rz = z + P.unit[i * 3 + 2] * K.r; q.setXYZ(i, rx, heightAt(rx, rz) + 0.05, rz); }
  q.needsUpdate = true;
}
/** Set the ghost down where it is, if it can stand there; or where the second one shows that it can (E). */
export function putHere() {
  const to = elsewhere(); if (!P || (!P.ok && !to)) return; const { K, kind, rot, o } = P, { x, z } = to || P;
  if (!canStand(kind, x, z, rot).ok) return;
  if (!o.free && K.cost && !payHere(K.cost)) return;
  P.done = true; stopPlacing();
  const it = setDown(kind, x, z, rot, { state: o.state }); if (to) toast(`${K.name} set down, ${whichWay(to, camForward())}.`, 4); if (o.done) o.done(it);
}
/** Turn the ghost by an eighth (R). */
export const turnIt = (way = 1) => { if (P) { P.turn += way * TAU / 8; P.wait = 0; } };

// ───────────── each frame ─────────────
let days = daysGone(), ticked = 0, here = null;
/** What E would work on: the nearest thing with a use, by its edge, and rather one before you than one at your back (in a close yard you may stand nearer to the furnace than to the shop you are looking at). */
let hereBy = Infinity, turned = 1;
/** How near what E is for here is to you (m, a little more for what you do not look at, less if something lies done in it), or Infinity: a machine that stands nearer has the key (systems/ride.js). */
export const standsBy = () => (here ? hereBy : Infinity);
function besideYou() {
  let best = null, bd = 1e9;
  for (const v of views.values()) { const K = v.K; if (!K.use || v.level !== 2) continue; const dx = v.it.x - player.x, dz = v.it.z - player.z, D = Math.hypot(dx, dz), d = D - K.r, faced = (dx * Math.sin(player.rot) + dz * Math.cos(player.rot)) / (D || 1); if (d >= K.reach + (faced > 0.7 ? 1.6 : faced > -0.4 ? 0.7 : 0) || (K.can && !K.can(v.it))) continue; const by = d + 0.6 * (1 - faced); if (by < bd) { bd = by; best = v.it; turned = faced; } }
  hereBy = best && best.out && Object.keys(best.out).length ? bd - 0.6 : bd; return best;
}
let begun = false;
/** Once, when the game begins (features/workshop.js does it; a second call does nothing). */
const rounds = [];
/** What is laid anew each frame by all that is shown (smoke, sparks): `begin(camera)` is called before the first of them shows itself, `end()` after the last. (Two frame hooks would not do: their order is not the order they were given in.) */
export const roundShow = (begin, end) => { rounds.push([begin, end]); };

export function initBuild() {
  if (begun) return; begun = true;
  bulks.push((x, y, z) => {
    for (const it of store.built) { const dx = it.x - x, dz = it.z - z; if (dx > 4 || dx < -4 || dz > 4 || dz < -4 || it.bare) continue; const K = kinds.get(it.kind); if (!K || !K.blocks.length || dx * dx + dz * dz > (K.r * 0.95) ** 2) continue; const top = heightAt(it.x, it.z) + K.tall; if (y < top) return top; }
    return null;
  });
  // what stands is in the camera's way as a wall is (low down, to see the sky, it stood behind the furnace); but for what is close by you: over that it looks, and a camp is full of such things
  cameraWalls.push((x, y, z, you) => (x - you.x) ** 2 + (z - you.z) ** 2 > 15 && store.built.some((it) => {
    const dx = it.x - x, dz = it.z - z; if (dx > 4 || dx < -4 || dz > 4 || dz < -4) return false;
    const K = kinds.get(it.kind); return !!K && !it.bare && K.blocks.length > 0 && dx * dx + dz * dz < (K.r * 0.9) ** 2 && y < heightAt(it.x, it.z) + K.tall;
  }));
  hooks.frame.push((dt, t, camera) => {
    // the work goes on by the game's clock, a little at a time or a whole night at once
    if ((ticked -= dt) <= 0 || Math.abs(daysGone() - days) > 0.01) {
      ticked = 0.25; const hours = Math.max(0, daysGone() - days) * 24; days = daysGone();
      if (hours > 0) for (const it of store.built.slice()) { const K = kinds.get(it.kind); if (K && K.tick) K.tick(it, hours); }
    }
    if ((looked -= dt) <= 0) { looked = 0.3; lookAbout(camera.position); }
    for (const [begin] of rounds) begin(camera);
    for (const v of views.values()) {
      if (!v.level) continue;
      if (v.rise < 1) { v.rise = Math.min(1, v.rise + dt / 0.5); const k = v.rise, up = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; v.g.scale.set(0.86 + 0.14 * k, Math.max(0.04, up), 0.86 + 0.14 * k); if (k >= 1) v.g.scale.setScalar(1); }
      else if (v.level === 1) { const d = Math.hypot(v.it.x - camera.position.x, v.it.z - camera.position.z), hide = v.K.hide * (low ? 0.6 : 1); v.g.scale.setScalar(Math.max(0.001, 1 - smooth(hide - 24, hide, d))); } // (comes up out of the ground with distance, so nothing pops)
      else if (v.g.scale.y !== 1) v.g.scale.setScalar(1);
      if (v.level === 2 && (v.laid -= dt) <= 0) { v.laid = 2; layOut(v.g, v.K, v.it.x, v.it.z, v.it.rot || 0); } // (laid again now and then: the ground under it is drawn finer as you come near)
      if (v.K.show && (v.level === 2 || v.K.afar)) v.K.show(v.it, v, dt, t);
    }
    for (const [, end] of rounds) end();
    blowDust(dt);
    if (P) { // (you may look for a place as long as you like; over a log or up a rock it waits)
      if (Math.hypot(player.x - P.from.x, player.z - P.from.z) > 160) { toast(`${P.K.name} put away again. It is to be had on the workshop's page.`, 5); stopPlacing(); } else if (activity.free) aimGhost(dt); else if (activity.current !== 'aloft') stopPlacing();
    }
    here = !P && activity.free ? besideYou() : null;
  });
  registerAction({ id: 'work-use', key: 'KeyE', keyLabel: 'E', score: () => (turned < -0.3 ? -6 : 40), /* (with your back to it, E is for whatever is before you) */ available: () => !!here && store.built.includes(here), label: () => { const K = kinds.get(here.kind); return (K.label && K.label(here)) || K.name; }, run: () => { const it = here; if (it) kinds.get(it.kind).use(it); } });
  // (the bar of ui/workshop.js says the three keys, with the cost or the word why not, so they are not prompted for a second time; on a touch screen it has a button for each: the pad's are pictures, all alike for these)
  const quiet = () => true;
  registerAction({ id: 'build-set', key: 'KeyE', keyLabel: 'E', quiet, score: () => 5000, available: () => !!P && !coarsePointer, disabled: () => !P || (!P.ok && !elsewhere()), label: () => (!P ? '' : P.ok || elsewhere() ? `Set the ${P.K.name.toLowerCase()} down ${P.ok ? 'here' : 'there'}` : P.why), run: putHere });
  registerAction({ id: 'build-turn', key: 'KeyR', keyLabel: 'R', quiet, score: () => 4000, available: () => !!P && !coarsePointer, label: () => 'Turn it', run: () => turnIt() });
  registerAction({ id: 'build-stop', key: 'Escape', keyLabel: 'Esc', quiet, score: () => 3000, available: () => !!P && !coarsePointer, label: () => 'Not now', run: stopPlacing });
  // (while you hold a ghost these three keys are the ghost's, ahead of the fishing rod and whatever else listens for R)
  window.addEventListener('keydown', (e) => {
    if (!P || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const fn = { KeyE: putHere, KeyR: () => turnIt(e.shiftKey ? -1 : 1), Escape: stopPlacing }[e.code]; if (!fn) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) fn();
  }, true);
  // (with the mouse held by the picture, the browser takes Esc for itself and lets the mouse go: that says the same)
  document.addEventListener('pointerlockchange', () => { if (!P) return; if (document.pointerLockElement) P.locked = true; else if (P.locked) stopPlacing(); });
}
/** For tests: what stands and how it is drawn. */
export const buildView = () => ({ standing: store.built.length, drawn: [...views.values()].filter((v) => v.level).map((v) => ({ id: v.it.id, kind: v.it.kind, level: v.level, y: +v.g.position.y.toFixed(2), scale: +v.g.scale.y.toFixed(2) })), blocks: [...views.values()].reduce((n, v) => n + v.blocks.length, 0), placing: placing(), low });
export { SLOTS };
