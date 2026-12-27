// The rocket (docs/around-the-world.md, "The rocket"): the way off this planet, built by you in eight sections on a pad of your choice.
//
// The pad is a thing you build like any other (systems/build.js, the kind 'pad'): stakes and a rope on level ground, and over them the
// whole rocket drawn in the air in chalk. Its sections are recipes of the sort 'rocket' (systems/recipes.js); one ordered at the pad is
// a job there, that goes on by the game's clock whether you are near or not, and piece by piece the chalk becomes the thing itself
// (world/rocketmodel.js). What stands is `store.rocket.done`: it is the world's, not the pad's, so the pad can be moved until the hull
// is begun. The engine wants to be tried out; how it all ends is features/launch.js. The panel at the pad is ui/rocketpanel.js.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { world, obstacles, hooks } from '../core/state.js';
import { TAU, clamp, damp, lerp, smooth, hash } from '../core/math.js';
import { onCross } from '../core/fold.js';
import { heightAt } from '../core/shape.js';
import { reduceMotion } from '../core/env.js';
import { std, weatherize } from '../core/materials.js';
import { blow } from '../systems/weather.js';
import { player } from '../characters/player.js';
import { animals } from '../characters/animals.js';
import { store, saveSoon } from '../systems/save.js';
import { keep } from '../systems/kept.js';
import { cur } from '../systems/time.js';
import { cameraWalls } from '../systems/camera.js';
import { camState } from '../systems/input.js';
import { comeClose, goBack, inTheWay } from '../systems/closeup.js';
import { onQualityChange } from '../systems/quality.js';
import { onSailed } from '../systems/ride.js';
import { recipe, rawOf, makersOf } from '../systems/recipes.js';
import { costText } from '../systems/items.js';
import { hoursText } from '../systems/clock.js';
import { putIn } from '../systems/pack.js';
import { flown } from '../systems/flown.js';
import { buildKind, builtOf, setDown, takeDown, startPlacing, canStand, changed, spotOn, shortOf, coming, payHere, onBuilt, dust, viewOf } from '../systems/build.js';
import { passHours, busy } from '../systems/needs.js';
import { doom, noRock } from '../systems/doom.js';
import { registerCommand } from '../ui/console.js';
import { toast } from '../ui/hud.js';
import { markOnMap } from '../ui/map.js';
import { showCard } from './discovery.js';
import { friend, friendNear } from './friend.js';
import { soon } from './omens.js';
import { addGoal, comeBy, landSpot } from './goals.js';
import { seedsHere } from './crew.js';
import { longAt } from './workshop.js';
import { SECTIONS, PLACES, girth, RocketModel, rocketU, rocketMat, chalkU, farGeo, balloonGeo, sectionModel, readyAhead } from '../world/rocketmodel.js';
import { RocketFire } from '../world/rocketfire.js';
import { Shape } from '../world/curioshapes.js';
import { roar, bang, hiss, clang, arc, bell, lag } from './rocketsound.js';
import { openRocketPanel, initRocketPanel, drawRocketPanel } from '../ui/rocketpanel.js';

/** What each section is, what it takes, how many hours it is worked on, and what must stand before it. */
export const PARTS = [
  { id: 'pad', name: 'Pad and tower', says: 'A stone table for the ship to stand on, and a tower to climb up by.', cost: { stone: 120, brick: 40, steel: 30 }, hours: 8, after: [] },
  { id: 'hull', name: 'Hull', says: 'Four fins, ribs, and plates of aluminium over them.', cost: { aluminium: 60, seal: 12 }, hours: 12, after: ['pad'] },
  { id: 'tanks', name: 'Tanks', says: 'One for hydrogen, one for oxygen.', cost: { aluminium: 40, copperbar: 20 }, hours: 8, after: ['hull'] },
  { id: 'engine', name: 'Engine', says: 'A jet engine is its pump: the one out of your jet will do. Try it before you trust it, for the first tries often fail.', cost: { jetengine: 1, titaniumbar: 22, copperbar: 12, steel: 2 }, hours: 8, after: ['hull'] }, // (in all, the ore it took before the pump was one)
  { id: 'shield', name: 'Heat shield', says: 'Tiles of black glass: no fire can hurt them.', cost: { brick: 60, obsidian: 20 }, hours: 8, after: ['hull'] },
  { id: 'guidance', name: 'Guidance', says: 'The nose, with all that finds the way.', cost: { circuit: 8, wire: 10 }, hours: 6, after: ['hull'] },
  { id: 'cabin', name: 'Cabin and suits', says: 'Two seats behind a round window, two suits, food for the way, and room on the floor for the animals that follow you.', cost: { glass: 12, cloth: 16, seal: 8, ration: 10 }, hours: 8, after: ['hull'] },
  { id: 'fuel', name: 'Cold fuel', says: 'So cold that frost grows on the plates. It goes in last.', cost: { hydrogen: 60, oxygen: 30, fuel: 20 }, hours: 4, after: ['tanks', 'engine', 'shield', 'guidance', 'cabin'] },
];
export const partOf = (id) => PARTS.find((p) => p.id === id);
/** What of the last of them is split from ice, and takes the longest of all: sixty hours at one splitter. */
const GAS = { hydrogen: partOf('fuel').cost.hydrogen, oxygen: partOf('fuel').cost.oxygen };
/** How likely the engine fails at its first, second, third try and after; at a launch without a good try behind it; what a try takes, and what mending does. */
export const FAILS = [0.5, 0.25, 0.1, 0], UNTRIED = 0.4, TRY = { fuel: 4 }, MEND = { copperbar: 2, titaniumbar: 1 };

// ───────────── what stands ─────────────
/** The world's own rocket: `done` (ids of sections), `tries` of the engine, `good` ones, `broken` (it wants mending). */
const mine = () => { const r = store.rocket || (store.rocket = {}); if (!Array.isArray(r.done)) Object.assign(r, { done: [], tries: 0, good: 0, broken: false }); return r; };
export const has = (id) => mine().done.includes(id);
/** The pad you set down (`{ id, x, z, rot, jobs }`), or null. */
export const thePad = () => builtOf('pad')[0] || null;
const jobNow = () => { const it = thePad(), j = it && it.jobs && it.jobs[0]; return j ? { id: j.r.slice(7), left: j.left, k: clamp(1 - j.left / partOf(j.r.slice(7)).hours, 0, 1) } : null; };
/** For everyone else: `{ site, x, z, done, job, k, left, tries, good, broken, ready }`; `ready`: all eight stand and nothing is broken. */
export function rocketState() {
  const it = thePad(), r = mine(), j = jobNow();
  return { site: !!it, x: it ? it.x : 0, z: it ? it.z : 0, done: r.done.slice(), job: j && j.id, k: j ? j.k : 0, left: j ? j.left : 0, tries: r.tries, good: r.good, broken: r.broken, ready: !!it && r.done.length === SECTIONS.length && !r.broken };
}
/** In how many hours a section stands that is ordered at the pad, with all that comes before it (null: it is not); without a name, all that is ordered there. */
function till(id) { const it = thePad(); let h = 0; for (const j of it ? it.jobs : []) { h += j.left; if (j.r === 'rocket-' + id) return h; } return id ? null : h; }
/** Why a section cannot be begun, apart from what it costs; or null. */
export function heldUp(id) {
  if (has(id)) return 'It stands already'; const it = thePad(); if (!it) return 'Set down a launch site first';
  if (it.jobs.some((j) => j.r === 'rocket-' + id)) return 'It is being built';
  const lacks = partOf(id).after.filter((q) => !has(q) && !it.jobs.some((j) => j.r === 'rocket-' + q)); return lacks.length ? `First: ${lacks.map((q) => partOf(q).name.toLowerCase()).join(', ')}` : null;
}
/**
 * How long it takes at the very least until all stands (hours): the sections' own work, one after another on the pad, or what their parts still want at your stations, each kind of station by itself, whichever is longer. 0: it stands.
 * (Whoever tried the engine out first and looked at the tanks on day 76 was lost, and nothing had said so: sixty hours at the splitter.)
 */
export function hoursToGo() {
  const it = thePad(), x = it ? it.x : player.x, z = it ? it.z : player.z, need = {}; let pad = 0, last = 0, still = 0;
  for (const p of PARTS) {
    if (has(p.id)) continue; const j = it && it.jobs.find((q) => q.r === 'rocket-' + p.id); pad += j ? j.left : p.hours; if (p.id === 'fuel') last = p.hours;
    if (!j) for (const id in p.cost) need[id] = (need[id] || 0) + p.cost[id];
  }
  for (const id in need) { const c = coming(id); still = Math.max(still, c.h); need[id] -= c.done + c.more; if (need[id] <= 0) delete need[id]; } // (what the stations are at already is counted by its own time)
  const by = rawOf(shortOf(need, x, z)).at; for (const at in by) still = Math.max(still, by[at] / Math.max(1, builtOf(at).length));
  return Math.max(pad, still ? still + last : 0);
}
/** A section stands. */
function stand(id) {
  const r = mine(); if (r.done.includes(id)) return true; r.done.push(id); r.done.sort((a, b) => SECTIONS.indexOf(a) - SECTIONS.indexOf(b)); saveSoon(); wake();
  if (S.on) { showCard(partOf(id).name, r.done.length === SECTIONS.length ? 'The rocket is ready' : `${r.done.length} of ${SECTIONS.length} sections stand`, true); bell(r.done.length === SECTIONS.length ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99], 0.13); }
  return true;
}
for (const p of PARTS) recipe({ id: 'rocket-' + p.id, name: p.name, says: p.says, sort: 'rocket', at: 'pad', cost: p.cost, hours: p.hours, blocked: () => heldUp(p.id), stands: () => has(p.id), made: () => stand(p.id), picture: () => sectionModel(p.id) });

// ───────────── the launch site ─────────────
/** Stakes round a ring, a rope about them, and a cross in the middle: what you hold before you, and what lies there till the first stones come. */
function site() {
  const K = new Shape(true, 5), g = new THREE.Group(), n = 12, R = 7.7;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, p = [Math.sin(a) * R, Math.cos(a) * R], q = [Math.sin(b) * R, Math.cos(b) * R], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; K.stick([p[0], -0.5, p[1]], [p[0] * 1.012, 0.86, p[1] * 1.012], 0.05, 0.04, 5, i % 3 ? '#a37c52' : '#c9743c'); K.stick([p[0], 0.74, p[1]], [m[0], 0.58, m[1]], 0.018, 0.018, 3, '#d2b886', { open: true, foot: false }); K.stick([m[0], 0.58, m[1]], [q[0], 0.74, q[1]], 0.018, 0.018, 3, '#d2b886', { open: true, foot: false }); }
  K.stick([0, -0.4, 0], [0, 1.5, 0], 0.05, 0.04, 5, '#a37c52'); K.sheet(2, 1, (u, v) => [0.04 + u * 0.7, 1.06 + v * 0.36 - u * 0.05, Math.sin(u * 3) * 0.06], (i) => (i ? '#f3e8d2' : '#c9743c'));
  const m = new THREE.Mesh(K.build().still, weatherize(std('#ffffff', { vertexColors: true }), 'std')); m.castShadow = true; m.name = 'stakes'; g.add(m); return g;
}
buildKind('pad', {
  name: 'Launch site', says: 'Stakes and a rope on level ground, sixteen metres across: your rocket will stand here. It can be moved until the hull is begun.',
  cost: { plank: 4, rope: 2 }, r: 8, tall: 3, flat: true, near: 130, hide: 150, blocks: [], grass: [[0, 0, 8.05]], reach: 1.6, tone: 420, station: true,
  make: site, far: () => new THREE.Group(), blocked: () => (thePad() ? 'Yours stands already' : null),
  show: (it, v) => { const s = v.part('stakes'); if (s) s.visible = !has('pad'); },
  tick: work, can: () => !S.away,
  use: () => openRocketPanel(), label: () => { const j = jobNow(), r = rocketState(); return j ? `The rocket: ${partOf(j.id).name.toLowerCase()}, ${hoursText(j.left)}` : r.ready ? 'The rocket is ready' : mine().done.length ? `The rocket: ${mine().done.length} of 8` : 'Plan the rocket'; },
  keeps: (it) => (it.jobs.length ? 'It is at work: let it finish, or take the work off it' : mine().done.length > 1 ? 'The ship stands on it' : null),
});
/** The work goes on, by the game's clock. */
function work(it, hours) {
  if (!it.jobs) it.jobs = [];
  while (it.jobs.length && hours > 1e-7) { const j = it.jobs[0]; if (j.left > hours) { j.left -= hours; return; } hours -= j.left; it.jobs.shift(); stand(j.r.slice(7)); changed(it); }
}
/** May the pad still be moved? */
export const canMove = () => { const it = thePad(); return !!it && !it.jobs.length && mine().done.every((id) => id === 'pad'); };
/** Take the pad up and look for another place for it; let be, it stands where it stood. */
export function movePad() {
  const it = thePad(); if (!it || !canMove()) return false;
  const was = (mine().was = keep({ x: it.x, z: it.z, rot: it.rot || 0 })); takeDown(it, { force: true, free: true, quiet: true });
  const back = () => { delete mine().was; if (!thePad()) setDown('pad', was.x, was.z, was.rot, { quiet: true }); };
  if (!startPlacing('pad', { free: true, done: () => { delete mine().was; }, left: back })) back();
  return true;
}

/** Where launch.js holds the ship: how far it has risen (m), how far the arm has swung away, how far it has turned, how many are in it (0: nobody, it stands), the coat of the pet at the window (a colour, or null), and whether it flies in the cheap form (it stays as it began, whatever the quality does on the way). */
export const flight = { up: 0, arm: 0, turn: 0, crew: 0, pet: null, low: false };
let laid = 0, unpacked = 0;
/** So many seeds make a beginning in the new land. */
const SEEDS_WANTED = 12;

// ───────────── what is seen of it ─────────────
// Drawn here, not by systems/build.js: whole near you, the cheap form in the middle distance, a few faces far off, and high over it a
// balloon on a line, so that the place is found from beyond the horizon.
const S = { on: false, low: false, x: 0, y: 0, z: 0, rot: 0, lie: null, spot: '', full: null, mid: null, far: null, g: null, ball: null, lamp: null, line: null, fire: null, near: 1e9, away: false, blocks: [], beat: 0, busyAt: 0, day: 1, shaking: 0, heat: 0, rise: 0 };
/** The rocket as launch.js finds it: its place, its model near you, its fire. */
export const rocketHere = () => S;
/** From the rocket's own frame into the world. */
export const inWorld = (x, y, z, out = new THREE.Vector3()) => { const c = Math.cos(S.rot), s = Math.sin(S.rot); return out.set(S.x + x * c + z * s, S.y + y, S.z - x * s + z * c); };
const mean = (x, z) => { let h = heightAt(x, z); for (let i = 0; i < 8; i++) h += heightAt(x + Math.sin((i / 8) * TAU) * 3.4, z + Math.cos((i / 8) * TAU) * 3.4); return h / 9; };
/** Where it stands now; the ground under it is asked anew only for another spot. */
function layOut(it) {
  const key = `${it.id}:${(it.rot || 0).toFixed(3)}`; S.x = it.x; S.z = it.z; S.rot = it.rot || 0; S.y = mean(it.x, it.z);
  if (key !== S.spot) { S.spot = key; const y = S.y, c = Math.cos(S.rot), s = Math.sin(S.rot), H = new Map(); S.lie = (x, z) => { const k = Math.round(x * 50) * 4096 + Math.round(z * 50); let h = H.get(k); if (h === undefined) H.set(k, (h = heightAt(S.x + x * c + z * s, S.z - x * s + z * c) - y)); return h; }; S.key = ''; }
  S.g.position.set(S.x, S.y, S.z); S.g.rotation.y = S.rot; blockOff(it);
}
/** What is in your way, by what stands. */
function blockOff(it) {
  for (const b of S.blocks) { const i = obstacles.indexOf(b); if (i >= 0) obstacles.splice(i, 1); } S.blocks = []; if (!it || S.near > 160) return;
  const L = []; if (has('pad')) L.push([0, 0, PLACES.tableR + 0.05], [PLACES.tower[0], 0, 1.05], PLACES.stores); if (has('cabin') && !S.away) L.push(PLACES.rack); if (has('fuel')) L.push(...PLACES.tanks);
  for (const [x, z, r] of L) S.blocks.push(Object.assign(spotOn(it, x, z), { r, built: it.id })); obstacles.push(...S.blocks);
}
const wake = () => { S.key = ''; };
const wind = { x: 0, z: 0, speed: 0 };
/** The way the wind blows here (a unit vector), and how fast (m/s). */
const windNow = () => { const s = blow.speed || 1; wind.x = blow.x / s; wind.z = blow.z / s; wind.speed = blow.speed; return wind; };
/** What it shows of itself from where the camera is. */
function dress(cam) {
  const it = thePad(); if (!it) { if (S.g.visible) { S.g.visible = false; S.ball.visible = false; S.spot = ''; blockOff(null); } world.rocketPad = null; return null; }
  if (laid <= 0 || S.spot === '' || it.x !== S.x || it.z !== S.z) { laid = 2; layOut(it); } const d = (S.near = Math.hypot(S.x - cam.x, S.z - cam.z)), j = jobNow(), r = mine(), low = flight.crew ? flight.low : S.low; S.g.visible = !S.away;
  world.rocketPad = S.mark || (S.mark = { key: 'rocket', name: 'Your rocket', x: 0, z: 0, kind: 'home' }); S.mark.x = S.x; S.mark.z = S.z;
  const level = flight.crew && !low ? 2 : d < (low ? 0 : S.full && S.full.g.visible ? 82 : 75) ? 2 : d < (low ? (S.mid && S.mid.g.visible ? 175 : 160) : S.mid && S.mid.g.visible ? 285 : 265) ? 1 : 0, key = [level, r.done.join(), j ? j.id : '', S.look || ''].join('|');
  const next = PARTS.filter((p) => !has(p.id) && p.after.every((q) => has(q))).map((p) => p.id);
  for (const [name, L] of [['full', 2], ['mid', 1]]) { let m = S[name]; if (level === L && !m) { m = S[name] = new RocketModel(); S.g.add(m.g); } if (!m) continue; m.g.visible = level === L; if (level === L && (key !== S.key || j)) m.set({ done: r.done, job: j && j.id, k: j ? j.k : 0, low: L === 1, lie: S.lie, next, look: S.look || null }); }
  if (level === 0 && (key !== S.key || !S.far)) { if (S.far) { S.g.remove(S.far); S.far.geometry.dispose(); S.far = null; } const g = farGeo(r.done); if (g) { S.far = new THREE.Mesh(g, rocketMat()); S.g.add(S.far); } } if (S.far) S.far.visible = level === 0;
  S.key = key; S.model = level === 2 ? S.full : level === 1 ? S.mid : null; return it;
}
const TOPS = [0, 128, 0], V = new THREE.Vector3();
/** The balloon: over the tower once it stands, over the flag before. It leans with the wind; at night there is a lamp under it. */
function flyBalloon(t, cam) {
  const w = windNow(), foot = has('pad') ? inWorld(PLACES.tower[0], PLACES.towerTop + 0.5, 0, V) : inWorld(0, 1.4, 0, V), fx = foot.x, fy = foot.y, fz = foot.z, k = clamp(w.speed / 14, 0, 1), B = S.ball; B.visible = !S.away && !flight.crew; if (!B.visible) { S.line.visible = false; return; }
  const x = fx + w.x * 26 * k + Math.sin(t * 0.21) * 2.2, z = fz + w.z * 26 * k + Math.cos(t * 0.17) * 2.2, y = S.y + TOPS[1] - 14 * k * k + Math.sin(t * 0.31) * 1.2, d = Math.hypot(x - cam.x, z - cam.z), far = S.reach || 3000;
  // (beyond what the camera draws it is brought nearer and made as much smaller: it looks the same)
  const near = d > far * 0.9 ? (far * 0.9) / d : 1; B.position.set(cam.x + (x - cam.x) * near, cam.y + (y - cam.y) * near, cam.z + (z - cam.z) * near); B.scale.setScalar(near * (1 + smooth(900, 2600, d) * 0.5)); B.rotation.set(w.z * 0.16 * k, t * 0.05, -w.x * 0.16 * k);
  S.lamp.visible = rocketU.lit.value > 0.03; if (S.lamp.visible) { S.lamp.scale.setScalar(Math.max(7, d * near * 0.011) / B.scale.x); S.lamp.material.opacity = rocketU.lit.value * (0.72 + 0.28 * Math.sin(t * 1.6)); }
  S.line.visible = d < 700; if (S.line.visible) { const P = S.line.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const u = i / (P.count - 1), sag = 4 * u * (1 - u) * (2 + 5 * k); P.setXYZ(i, lerp(fx, x, u) + w.x * sag, lerp(fy, y - 11, u) - sag * 0.6, lerp(fz, z, u) + w.z * sag); } P.needsUpdate = true; }
}
/** The ground as smoke rolls over it: over water, its face. */
export const landAt = (x, z) => Math.max(0, heightAt(x, z));
const fire = () => S.fire || (S.fire = new RocketFire(scene, S.low, landAt));
/** While there is work, near you: hammering, the welder's arc and its sparks at the piece that goes on just now. */
function seeWork(dt, it) {
  const j = jobNow(), at = j && S.model ? S.model.spot() : null; if (!at || S.near > 110) return; if ((S.beat -= dt) > 0) return;
  const p = inWorld(at[0], at[1], at[2], V), n = (S.busyAt = (S.busyAt + 1) % 997), stone = j.id === 'pad' && at[1] < 1.6; S.beat = 0.28 + hash(n, 4) * (n % 7 === 0 ? 2.6 : 0.75); const r = 0.5 + hash(n, 9), a = hash(n, 2) * TAU, x = p.x + Math.cos(a) * r, y = p.y + (hash(n, 6) - 0.5) * 0.8, z = p.z + Math.sin(a) * r;
  if (stone) { clang(p.x, p.z, 900 + hash(n, 1) * 260, 0.16, 0.09, 70); if (n % 3 === 0) dust(x, z, 0.7, 4); return; }
  if (n % 3) clang(p.x, p.z, (j.id === 'shield' ? 1150 : 1650) + hash(n, 1) * 420, 0.17, 0.22, 80); else arc(p.x, p.z, 0.3, 0.1);
  fire().spray(x, y, z, S.low ? 5 : n % 3 ? 5 : 14, n % 3 ? 1.6 : 3.4, n % 3 ? [1, 0.72, 0.3] : [0.75, 0.88, 1]); S.flash = n % 3 ? 0 : 0.3; S.fx = x; S.fy = y; S.fz = z;
}
/** Cold air that sinks off the filled tanks. */
export function seeVapour(t) {
  if (!has('fuel') || S.near > 90 || S.away) return; const n = S.low ? 7 : 16, w = windNow(), F = fire();
  for (let i = 0; i < n; i++) { const u = (t * 0.11 + hash(i, 1)) % 1, a = hash(i, 7) * TAU, up = i % 2 ? 13.6 : 10.4, r = 2.62 + u * 0.7, p = inWorld(Math.sin(a) * r, up - u * 3.4, Math.cos(a) * r, V); F.wisp(p.x + w.x * u * u * 1.6, p.y, p.z + w.z * u * u * 1.6, 0.9 + u * 2.1, 0.17 * Math.sin(u * Math.PI), S.day); }
  const v = (t * 0.35) % 1; for (let i = 0; i < 3; i++) { const u = (v + i / 3) % 1, p = inWorld(PLACES.tanks[1][0] + 0.2, 3.3 + u * 0.9, PLACES.tanks[1][1], V); F.wisp(p.x + w.x * u * 1.4, p.y, p.z + w.z * u * 1.4, 0.25 + u * 1.1, 0.2 * (1 - u), S.day); }
}

// ───────────── trying the engine out ─────────────
let T = null;
/** Is the engine burning, or about to? */
export const trying = () => !!T;
/** Why the engine cannot be tried now, or null. */
export function noTry() {
  const it = thePad(), r = mine(); if (!it || !has('engine')) return 'There is no engine yet'; if (T || S.away) return 'It is burning'; if (r.broken) return 'The engine has to be mended first';
  if (it.jobs.length) return 'There is work on it: wait till that is done'; const short = shortOf(TRY, it.x, it.z); return Object.keys(short).length ? `You need ${costText(short)} more` : null;
}
/** Burn the engine where it stands, for a few seconds. `o.free`: without fuel; `o.bad`: how it comes out (else by chance). Gives why not, or null. */
export function tryEngine(o = {}) {
  const it = thePad(); if (!o.free) { const why = noTry(); if (why) return why; if (!payHere(TRY, it.x, it.z)) return 'Something is missing'; } else if (!it || !has('engine')) return 'There is no engine yet';
  const r = mine(), bad = o.bad === undefined ? Math.random() < FAILS[Math.min(FAILS.length - 1, r.tries)] : o.bad; r.tries++; saveSoon();
  T = { t: 0, bad, lit: 3.4, end: bad ? 3.4 + 1.5 + Math.random() * 1.6 : 3.4 + 7.5, p: 0, step: 0, roar: null }; toast('Stand back. Three …', 3); bell([523.25], 0.12); lookToPad(); return null;
}
/** The view turns to the ship, by a way that is clear of trees, while its engine is tried: on a telephone held upright there was nothing of it in the picture. (It is yours again as soon as you take it.) */
function lookToPad() {
  const to = Math.atan2(player.x - S.x, player.z - S.z), pitch = 0.12, up = 1.3 + Math.sin(pitch) * camState.dist, far = Math.cos(pitch) * camState.dist; let yaw = to, least = Infinity;
  for (const turn of [0, 0.22, -0.22, 0.45, -0.45, 0.7, -0.7]) { const a = to + turn, bad = Math.abs(turn) * 1.5 + inTheWay(player.x + Math.sin(a) * far, player.y + up, player.z + Math.cos(a) * far, S.x, S.y + 3, S.z); if (bad < least) { least = bad; yaw = a; } }
  comeClose({ yaw, pitch });
}
/** Mend the engine by hand, if there was nothing to mend it with on the day. */
export function mendEngine() { const it = thePad(), r = mine(); if (!r.broken || !it) return null; const short = shortOf(MEND, it.x, it.z); if (Object.keys(short).length || !payHere(MEND, it.x, it.z)) return `You need ${costText(shortOf(MEND, it.x, it.z))} more`; r.broken = false; saveSoon(); clang(it.x, it.z, 1500, 0.3); toast('The engine is mended.'); return null; }
const from = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
function burnTest(dt, t) {
  T.t += dt; const it = thePad(), F = fire(); if (!it) { T = null; F.clear(); goBack(); return; }
  if (T.step === 0 && T.t > 1.1) { T.step = 1; toast('Two …', 2); bell([523.25], 0.12); hiss(S.x, S.z, 2.2, 0.4); } if (T.step === 1 && T.t > 2.2) { T.step = 2; toast('One …', 2); bell([523.25], 0.12); }
  if (T.step === 2 && T.t > T.lit) { T.step = 3; bell([1046.5], 0.12); T.roar = roar(S.x, S.z, T.end - T.lit + 0.6, 1); T.late = lag(S.x, S.z); S.shaking = 0; }
  const on = T.t > T.lit && T.t < T.end, wild = T.bad && T.t > T.end - 0.9; T.p = damp(T.p, on ? (wild ? 0.35 + 0.65 * Math.random() : 1) : 0, on ? 5 : 7, dt); S.heat = Math.max(S.heat, T.p);
  inWorld(0, PLACES.bell, 0, from); F.burn(dt, t, from, DOWN, T.p, { long: 9, strike: 1.5, floor: S.y + 0.2, ring: 4.4 });
  // the ground shakes as soon as it burns; the sound is on its way
  S.shaking = Math.max(S.shaking, T.p * clamp(1 - S.near / 240, 0, 1) ** 1.5);
  if (T.step === 3 && T.t >= T.end) {
    T.step = 4; const r = mine();
    if (T.bad) { if (T.roar) T.roar.stop(0.1); bang(S.x, S.z, 1); S.shaking = clamp(1.4 - S.near / 200, 0, 1.4); F.spray(from.x, from.y + 1, from.z, 60, 9, [1, 0.6, 0.22]); for (let i = 0; i < 34; i++) { const a = Math.random() * TAU, v = 2 + Math.random() * 7; F.cloud(from.x + Math.cos(a) * 1.4, from.y + 0.5 + Math.random() * 2, from.z + Math.sin(a) * 1.4, Math.cos(a) * v, 1.5 + Math.random() * 4, Math.sin(a) * v, 4 + Math.random() * 5, 0.6, 1.4 + Math.random() * 2.2, i < 12 ? 0.9 : 0.2, 0.16 + Math.random() * 0.2, 1.1); } }
    const wrong = T.bad; if (friendNear(30)) soon(wrong ? 6 : 3, () => { if (!wrong) friend.st.cheerT = 3; friend.say(wrong ? (r.tries === 1 ? 'It went wrong. So now we laugh, and do it again.' : 'Again! It cannot go wrong for ever.') : r.good === 1 ? 'It works! Did you hear that? It works!' : 'It still works. I could listen to it all day.', 5, wrong ? 'worried' : 'wow'); });
    if (!wrong) { r.good++; saveSoon(); toast(r.good === 1 ? 'It burns as it should. The engine can be trusted.' : 'It burns as it should.', 6); setTimeout(() => bell([659.25, 783.99, 1046.5], 0.12), 900); }
  }
  if (T.step === 4 && T.t > T.end + (T.bad ? 4.2 : 1.5)) { const bad = T.bad; T = null; goBack(); if (bad) lostDay('The engine burst a pipe.'); }
}
/** A day goes by with mending; what it takes comes from what is at hand, or the engine waits for it. Nothing else is ever lost. */
export async function lostDay(what) {
  const it = thePad(), r = mine(), paid = it && !Object.keys(shortOf(MEND, it.x, it.z)).length && payHere(MEND, it.x, it.z); r.broken = !paid; saveSoon();
  await passHours(24, { text: `${what} ${paid ? `Mending it takes a day, ${costText(MEND)}.` : 'A day goes by looking for the fault.'}` }); if (S.fire) S.fire.clear();
  toast(paid ? 'The engine is whole again. The next try will go better.' : `The engine still wants ${costText(MEND)}. Bring them, and mend it at the pad.`, 7);
}

// ───────────── each frame ─────────────
const last = { x: NaN, z: 0 };
/** How far you have come in this world, for the last page: every step, on whatever you ride, but not where you are set down somewhere else. */
const wentBy = (far) => { mine().way = (mine().way || 0) + far; last.x = player.x; last.z = player.z; }; // (a night under sail is one step: systems/ride.js)
function goAlong() { const d = Math.hypot(player.x - last.x, player.z - last.z); if (d > 0.5 || !(d >= 0)) { if (d < 60) mine().way = (mine().way || 0) + d; last.x = player.x; last.z = player.z; } }
function frame(dt, t, camera) {
  goAlong(); if (unpacked > 0 && (unpacked -= dt) <= 0) toast(`What you brought in the rocket is in your backpack.${flown() && flown().rest ? ' What found no room there is still where you came down.' : ''}`, 6);
  chalkU.pix.value.set(window.innerWidth / 2, window.innerHeight / 2); rocketU.lit.value = smooth(0.25, 0.8, cur.eve); S.day = cur.day; S.reach = camera.far;
  const it = dress(camera.position); if (!it) { if (S.fire && S.fire.busy) { S.fire.begin(camera); S.fire.end(dt, t); } return; }
  laid -= dt; flyBalloon(t, camera.position);
  S.heat = damp(S.heat, 0, T ? 0.02 : 0.14, dt); rocketU.heat.value = Math.min(1, S.heat) * 0.9; const F = S.fire, m = S.model;
  if (m) { const N = m.nodes; N.ship.position.y = flight.up; N.ship.rotation.y = flight.turn; N.suits.visible = !flight.crew; N.crew1.visible = flight.crew > 0; N.crew2.visible = flight.crew > 1; N.crew3.visible = !!flight.pet; if (flight.pet) m.coat(flight.pet); m.move(dt, t, { working: !!jobNow(), away: flight.arm }); }
  if (F) { F.begin(camera); const w = windNow(); F.ground = S.y; F.wind.x = w.x * w.speed * 0.4; F.wind.z = w.z * w.speed * 0.4; }
  if (!flight.crew) { seeWork(dt, it); seeVapour(t); if (T) burnTest(dt, t); if (S.flash > 0 && F) { S.flash -= dt; F.light.put(F.axes, S.fx, S.fy, S.fz, 1.6 + Math.random(), 0.8, 0.8, 0.9, 1); } }
  if (hooks.rocketFire) hooks.rocketFire(dt, t, camera); // (features/launch.js puts its flame in here)
  if (F) F.end(dt, t);
  if (S.shaking > 0.002) { if (!reduceMotion) { const k = S.shaking * 0.012; camera.rotation.x += (Math.random() - 0.5) * k; camera.rotation.y += (Math.random() - 0.5) * k; camera.rotation.z += (Math.random() - 0.5) * k * 0.6; } S.shaking = damp(S.shaking, 0, 2.2, dt); }
  drawRocketPanel(dt);
}

// ───────────── what there is to do ─────────────
function tellGoals() {
  const where = () => { const it = thePad(); return it ? { x: it.x, z: it.z, name: 'your rocket' } : null; }, lacks = (id) => { const p = partOf(id), it = thePad(), why = heldUp(id), s = shortOf(p.cost, it ? it.x : player.x, it ? it.z : player.z); return why && why !== 'It is being built' && !why.startsWith('First') ? `${why}.` : why ? `${why}.` : Object.keys(s).length ? `Still missing: ${costText(s)}. ${comeBy(s)}` : 'All it takes is at hand: begin at the pad.'; };
  // the gas for the tanks, as soon as there is something to split ice with: it is the longest work of all, and goes on by itself
  const gas = () => { const p = thePad() || player, short = shortOf(GAS, p.x, p.z), left = {}; let h = 0, done = 0; for (const id in short) { const c = coming(id), n = short[id] - c.done - c.more; if (n > 0) left[id] = n; h = Math.max(h, c.h); done += c.done; } return { short, left, h, done, q: makersOf(left).by[0] || null }; };
  const splitter = () => { const it = builtOf('splitter')[0]; return it ? { x: it.x, z: it.z, name: 'Your splitter' } : null; }, noIce = (q) => !!q && Object.keys(shortOf(q.cost)).length > 0;
  addGoal({
    id: 'gas', order: 505, part: 'rocket', says: 'Split ice for the tanks', pic: { item: 'hydrogen' }, offers: ['make:split'], skip: () => has('fuel'), ready: () => builtOf('splitter').length > 0, done: () => !Object.keys(shortOf(GAS, (thePad() || player).x, (thePad() || player).z)).length,
    of: () => { const s = gas().short, all = GAS.hydrogen + GAS.oxygen; return [all - Object.values(s).reduce((a, b) => a + b, 0), all]; }, waits: () => { const g = gas(); return !g.q && g.h > 1.5 ? `The splitter is at it: ${hoursText(g.h)} to go` : null; },
    more: () => { const { q, left } = gas(); return !q ? 'It is done: take it from the splitter.' : `The rocket flies on ${GAS.hydrogen} hydrogen and ${GAS.oxygen} oxygen. ${left.hydrogen === GAS.hydrogen ? 'That' : 'What is left of it'} takes ${costText(q.cost)}, and ${longAt(q)}. It goes on while you are away or asleep, so begin early.`; }, makes: () => { const { q } = gas(); return q ? q.n : 1; },
    where: () => (noIce(gas().q) ? landSpot('ice') : splitter()),
  });
  addGoal({ id: 'site', order: 700, part: 'rocket', says: 'Choose the place your rocket will stand', more: 'Level ground, sixteen metres across. In the workshop (N), under Build: the launch site.', done: () => !!thePad() || mine().done.length > 0, where, pic: 'rocket' });
  PARTS.forEach((p, i) => addGoal({ id: p.id, order: 710 + i * 5, part: 'rocket', says: p.id === 'fuel' ? 'Fill the tanks' : `Build the ${p.name.toLowerCase()}`, more: () => lacks(p.id), done: () => has(p.id), ready: () => !!thePad() && p.after.every((q) => has(q) || till(q) !== null), waits: () => { const h = till(p.id); return h === null ? null : `In the making: ${hoursText(h)} to go`; }, of: () => { const c = p.cost, it = thePad(), s = shortOf(c, it ? it.x : player.x, it ? it.z : player.z), all = Object.values(c).reduce((a, b) => a + b, 0); return [all - Object.values(s).reduce((a, b) => a + b, 0), all]; }, where, pic: { make: 'rocket-' + p.id } }));
  addGoal({ id: 'test', order: 727, part: 'rocket', says: 'Try out the engine', more: () => `At the pad, with ${costText(TRY)}. The first tries often fail; that costs a day, never the rocket.`, done: () => mine().good > 0, ready: () => has('engine'), waits: () => { const h = till(); return h ? `There is work on the pad: ${hoursText(h)} to go` : null; }, where, pic: { make: 'rocket-engine' } });
  // for the hours in which the pad and the stations are at work: who and what comes along. (It was told only at the very last, with the ship steaming on its pad)
  const meanwhile = () => has('cabin') && !rocketState().ready, nearest = () => { const L = animals.filter((a) => !a.tamed).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - (a.kind === 'dog' ? 400 : 0) - (Math.hypot(b.x - player.x, b.z - player.z) - (b.kind === 'dog' ? 400 : 0))); return L[0] || null; };
  addGoal({ id: 'seeds', order: 750, part: 'rocket', says: 'Gather seeds for the new land', more: 'Of flowers, grain or flax. All that is in your backpack when you climb in comes with you.', pic: { item: 'grain' }, of: () => [Math.min(SEEDS_WANTED, seedsHere()), SEEDS_WANTED], done: () => seedsHere() >= SEEDS_WANTED, ready: meanwhile, skip: () => rocketState().ready });
  addGoal({ id: 'company', order: 752, part: 'rocket', says: 'Make friends with a dog or a cat', more: 'Whoever is by you when you climb in comes along. A dog eats from your hand; a cat wants patience.', pic: 'dog', done: () => animals.some((a) => a.tamed), ready: meanwhile, skip: () => rocketState().ready, where: () => { const a = nearest(); return a ? { x: a.x, z: a.z, name: `The ${a.desc || a.kind}` } : null; } });
  addGoal({ id: 'launch', order: 760, part: 'rocket', says: 'Climb in, and leave', more: 'Your friend and your pets come if they are by you, and so does all that is in your backpack. Machines and chests stay.', done: () => !!mine().left, ready: () => rocketState().ready, where, pic: 'launch' });
}

// ───────────── the beginning ─────────────
/** Put a pad down near you without asking for its cost: on the nearest level ground, or where you stand. */
function anyPad() {
  if (thePad()) return thePad(); let best = null;
  for (let r = 14; r < 420 && !best; r += 9) for (let i = 0; i < 16 && !best; i++) { const a = (i / 16) * TAU + r, x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r; if (canStand('pad', x, z, 0).ok) best = { x, z }; }
  const p = best || { x: player.x + 14, z: player.z }; return setDown('pad', p.x, p.z, Math.atan2(player.x - p.x, player.z - p.z), { quiet: true });
}
export function initRocket() {
  if (S.on) return; mine(); S.g = new THREE.Group(); S.g.userData.pooledLandmark = true; S.g.visible = false; scene.add(S.g);
  S.ball = new THREE.Group(); S.ball.userData.pooledLandmark = true; S.ball.visible = false; S.ball.add(new THREE.Mesh(balloonGeo(), rocketMat())); S.lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: rocketGlow(), color: '#ffb45a', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); S.lamp.position.y = -10.9; S.ball.add(S.lamp); scene.add(S.ball);
  S.line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(17 * 3), 3)), new THREE.LineBasicMaterial({ color: '#6b5a48', transparent: true, opacity: 0.75 })); S.line.frustumCulled = false; S.line.userData.pooledLandmark = true; scene.add(S.line);
  const r = mine(); if (r.was) { const w = keep(r.was); if (!thePad()) setDown('pad', w.x, w.z, w.rot || 0, { quiet: true }); delete r.was; } // (you left while you were moving it)
  onQualityChange((o) => { const low = o.grass < 0.65; if (low === S.low) return; S.low = low; S.key = ''; if (S.fire && !flight.crew && !T) { S.fire.dispose(); S.fire = null; } }); // (in the middle of a launch or a try it burns on as it began)
  onCross(() => { laid = 0; }); onBuilt((it) => { if (it.kind === 'pad') { wake(); laid = 0; } });
  // its table, the ship and the tower are in the camera's way as walls are (with your back to it, it stood inside the hull)
  cameraWalls.push((x, y, z) => {
    if (S.near > 60 || !has('pad')) return false;
    const d2 = (x - S.x) ** 2 + (z - S.z) ** 2, up = y - S.y; if (d2 > 90) return false;
    if (up < PLACES.table + 0.2 && d2 < PLACES.tableR ** 2) return true;
    if (has('hull') && !S.away && up < PLACES.top && d2 < Math.max(girth(up) + 0.35, 4.5 - 0.17 * up) ** 2) return true; // (with the fins it stands on)
    const t = spotOn(S, ...PLACES.tower); return up < PLACES.towerTop && (x - t.x) ** 2 + (z - t.z) ** 2 < 1.2;
  });
  initRocketPanel({ PARTS, partOf, has, heldUp, thePad, rocketState, jobNow, hoursText, hoursToGo, daysLeft: () => (noRock() ? Infinity : doom.left), canMove, movePad, noTry, tryEngine, mendEngine, TRY, MEND, look: (id) => { if (S.look !== id) { S.look = id; wake(); } }, launch: () => startLaunch() });
  if (store.brought && !store.begun) { // (you came here in the rocket: what you had with you is unpacked. What finds no room waits in what you came in: features/landed.js)
    const rest = store.brought.map(putIn).filter(Boolean); if (store.brought.length) unpacked = 40; delete store.brought; if (rest.length && flown()) flown().rest = rest; saveSoon();
  }
  markOnMap(() => { const it = thePad(); return it ? [{ id: 'rocket', kind: 'rocket', name: 'Your rocket', x: it.x, z: it.z, icon: 'M8 1.2c2 1.700 2.900 3.900 2.900 6.300v2.600l2 2v2.200l-2.900-1.300H6l-2.900 1.300v-2.200l2-2V7.500C5.100 5.100 6 2.900 8 1.200z', what: rocketState().ready ? 'It is ready' : `${mine().done.length} of 8 sections stand`, ink: '#ffd9a0', far: true }] : []; });
  { const it = thePad(), j = jobNow(); if (it) { layOut(it); readyAhead([...r.done, ...(j ? [j.id] : [])], S.lie, S.low); } } // (a third of a second when all stands: now, behind the opening, not as you walk up to it)
  tellGoals(); hooks.frame.push(frame); onSailed(wentBy); S.on = true;
  registerCommand('rocket', 'rocket <0..8> | test [good|bad] | launch [good|bad] | hurry: so many sections stand; try the engine; fly; the work under way is done', (a) => {
    const q = (a[0] || '').toLowerCase(), r = mine();
    if (q === 'test') return tryEngine({ free: true, bad: a[1] === 'bad' ? true : a[1] === 'good' ? false : undefined }) || 'Stand back.';
    if (q === 'launch') { if (r.done.length < 8) { anyPad(); r.done = SECTIONS.slice(); r.broken = false; wake(); } startLaunch({ fail: a[1] === 'bad' ? true : a[1] === 'good' ? false : undefined, now: true }); return 'Here you go.'; }
    if (q === 'hurry') { const it = thePad(); if (!it || !it.jobs.length) return 'There is no work under way.'; work(it, 1e4); return 'Done.'; }
    const n = parseInt(q, 10); if (!(n >= 0 && n <= 8)) return `${r.done.length} of 8 sections stand${r.done.length ? ': ' + r.done.join(', ') : ''}. ${thePad() ? '' : 'There is no pad.'}`;
    const it = anyPad(); it.jobs = []; r.done = SECTIONS.slice(0, n); r.broken = false; wake(); changed(it); return `${n} sections stand, ${Math.round(Math.hypot(it.x - player.x, it.z - player.z))} m from you.`;
  });
}
const rocketGlow = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.16, 'rgba(255,240,210,0.85)'); q.addColorStop(0.45, 'rgba(255,210,150,0.22)'); q.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
let going = false;
/** Leave: features/launch.js takes over from here (it is fetched only now). */
export async function startLaunch(o = {}) {
  if (going || T || busy()) return; if (!o.now && !rocketState().ready) return; going = true;
  try { const { launch } = await import('./launch.js'); await launch(o); } catch (e) { console.error('launch', e); toast('The launch did not work. You are still here.', 6); } finally { going = false; wake(); }
}
/** For tests: how the rocket stands and is shown. */
export const rocketView = () => Object.assign(rocketState(), { y: +S.y.toFixed(2), near: Math.round(S.near), level: S.model === S.full && S.full ? 2 : S.model ? 1 : 0, tris: S.model ? S.model.tris : 0, trying: !!T, shows: S.g ? S.g.visible : false, balloon: S.ball ? S.ball.visible : false, viewed: thePad() ? !!viewOf(thePad()) : false });
