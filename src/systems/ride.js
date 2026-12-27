// Riding: one way for every machine that carries you (docs/around-the-world.md, section 5), from skates to a plane that is as
// fast as sound. What each is like (its model, its parts, how it goes) is in machines/*.js; here is what they share: getting on
// and off (E), the seat you and your friend sit in, fuel, the hold, what stands parked in the world, and never being stranded.
//
// While you ride, you are where the machine is: `player.x, y, z` is the middle of its foot and `player.rot` the way it heads (main.js
// turns that a little as you go, so that straight on is straight on over the ball: core/fold.js drift). A machine left behind is a kept
// thing in `store.machines` (systems/kept.js), so it stands at its place on the ball whichever way round you come back to it. What you wear
// (skates, the board) is in that list too, `worn`: it goes where you go.
import * as THREE from 'three';
import { scene, renderer } from '../core/render.js';
import { damp, clamp, angDiff } from '../core/math.js';
import { coarsePointer, say } from '../core/env.js';
import { hooks, obstacles, pushOut } from '../core/state.js';
import { WORLD, heightAt, groundAt, seaAt, lakeAt, riverNear, riverIce, walkable, landNear, nearestShore, trailAt, pathAmt, crossingAt, onIce, onDock, groveAt } from '../core/shape.js';
import { onCross, travel, wayFrom } from '../core/fold.js';
import { maySea } from '../core/lie.js';
import { player, hero } from '../characters/player.js';
import { mv } from '../characters/moves.js';
import { activity } from './activity.js';
import { registerAction } from './actions.js';
import { camState, keys, joy } from './input.js';
import { rideCam, endRideView, lookTo, cameraWalls } from './camera.js';
import { store, saveSoon, onSave } from './save.js';
import { keep } from './kept.js';
import { have, takeOf, costText } from './items.js';
import { recipeOf } from './recipes.js';
import { addHolds, HAND, builtNear, builtKind, roomHere, giveHere, knocks, standsBy } from './build.js';
import { passHours, onClosed, addShelter, veil, needs, lowest, busy, play, advance, newWeather, hurry, WAKE_AT } from './needs.js';
import { seaLift } from './doom.js';
import { pointOf, farWords, hourWords } from './course.js';
import { soonAt, soonOver, readyThere } from './setdown.js';
import { friend } from '../features/friend.js';
import { registerCommand } from '../ui/console.js';
import { toast, untoast } from '../ui/hud.js';
import { openChest } from '../ui/workshop.js';
import { landUnder } from '../world/terrain.js';
import { lookAhead } from '../world/landahead.js';
import { offRails, fenceAhead } from '../world/pathside.js';
import { aloft } from '../world/aloft.js';
import { waterRim } from '../machines/wake.js';

// ── The kinds ──────────────────────────────────────────────────
const kinds = new Map();
/**
 * Add a kind of machine:
 *   { id, name, the ('the bicycle'), says,
 *     home: where it is left ('ground' | 'water' | 'worn'), blocks: [[x, z, r]] what is in your way while it stands (its own frame, from its front to its back), out: how far its floats stand out, sink: how deep it lies in the water, rims: its outline there, strip: how long a run it needs to lift off, show: drawn within so many metres,
 *     hold: slots, tank: how much it holds of what it burns, burns: { item id: how much one gives }, range: how many metres a full tank carries it at `cruise` with all its power, usual: how much of that it takes as a rule (1), cruise, top: speeds (m/s),
 *     seats: [{ x, y, z (its top, from the machine's foot), stand, pose(k, s, dt, m, hero) }, … the friend's],
 *     view: { dist, up, pitch, lead } (systems/camera.js), closed: its cockpit keeps wind, cold and thin air out,
 *     make() -> { g: THREE.Group, …its moving parts }, rest: what `move` is told while it stands, wall(x, y, z): is a spot, from its foot, in what the view must keep out of,
 *     start(s), step(s, c, dt): moves the player and `s` by what you press (`c`), move(m, s, dt): turns its parts,
 *     wind, engine: what moves it without a tank and without your legs (true), canLeave(s) -> true, or why not, keys: what does what (said once), hum: its sound (machines/sound.js),
 *     paces: slow, cruise and fast are chosen with buttons on a touch screen, tap: { say, icon, secs, first }: what the held key does there (the hand brake, the bell) }
 */
export function machineKind(def) { if (def.tank && !def.wind) def.says += ` A full tank takes it ${farOf(def.tank * goesOn(def))}.`; kinds.set(def.id, Object.assign({ says: '', home: 'ground', blocks: [[0, 0, 0.8]], show: 420, hold: 0, tank: 0, burns: { fuel: 1 }, range: 1, cruise: 10, top: 10, seats: [{ x: 0, y: 0.5, z: 0 }], view: {}, rest: {}, start: () => {}, move: () => {}, canLeave: () => true }, def)); return def; }
export const kindOf = (id) => kinds.get(id) || null;
export { say };
/** How far a machine goes on a unit of what it burns (m), at its usual pace over the usual ground (`usual`: what it takes for that, of all it can). */
export const goesOn = (K) => K.range / K.tank / (K.usual || 1);
/** So many metres, as one says how far the fuel takes you: "800 m", "4.5 km", "32 km". */
export const farOf = (m) => (m < 950 ? `${Math.max(50, Math.round(m / 50) * 50)} m` : m < 9500 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000)} km`);
export const kindList = () => [...kinds.values()];

// ── How the one you are on stands ──────────────────────────────
/** v: speed ahead (m/s), vy: up, pitch and roll: how it leans (radians; nose up is minus, leaning right is plus), steer: how far its wheel is turned (right is plus), power: how hard its engine works (0..1), air: off the ground, wet: on water, alt: metres above the land or water under it. head: the way it goes (player.rot, but for what you wear: on the board you stand across it, and in a spin you face every way). */
export const ride = { on: false, kind: null, it: null, m: null, friend: false, watch: false, doze: 0, head: 0, face: 0, leaving: false, v: 0, vy: 0, pitch: 0, roll: 0, steer: 0, power: 0, air: false, wet: false, alt: 0, fuel: 0, t: 0, safe: null, said: 0 };
/** The seat you are in (0) or your friend is in (1): the other way round while she has the watch (`ride.watch`: the night under sail, features/sleep.js). */
const seatOf = (i) => { const S = ride.kind.seats; return S[ride.watch && S[1] ? 1 - i : i]; };
let hold = false; // (Space, held: input.js has no name for it)
window.addEventListener('keydown', (e) => { if (e.code === 'Space') hold = true; });
window.addEventListener('keyup', (e) => { if (e.code === 'Space') hold = false; });
window.addEventListener('blur', () => { hold = false; });
/** What you press: x -1..1 (left, right), z -1..1 (back, ahead), fast (Shift), slow (Space). */
const press = { x: 0, z: 0, fast: false, slow: false };
// With a finger: on the ground the stick at its rim is fast, as on foot (input.js). In the air it is your height and your turn, and a hard turn is not to be a burst of speed: there two round buttons set the pace.
// (its middle is a little numb: a thumb never pushes quite straight, and a plane would turn on and on)
const thumb = { pace: 0, held: 0 }, numb = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.12) / 0.88;
function read(dt) {
  if (!ride.air) thumb.pace = 0; thumb.held = Math.max(0, thumb.held - dt); const rim = joy.id !== null && joy.y > 0.4 && Math.hypot(joy.x, joy.y) > 0.92 && !ride.kind.paces;
  press.x = clamp((keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + numb(joy.x), -1, 1); press.z = clamp((keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) + numb(joy.y), -1, 1);
  press.fast = keys.has('run') || rim || thumb.pace > 0; press.slow = hold || thumb.pace < 0 || thumb.held > 0; return press;
}

// ── What is under it ───────────────────────────────────────────
/** Is there open water here (the sea, a lake that is not frozen over, a river wide enough)? Gives its level, or null. (The sea stands higher on the tides of the last weeks: doom.js.) */
export function waterAt(x, z, wide = 0) {
  const up = seaLift(), sea = seaAt(x, z), deep = heightAt(x, z) < up - 0.35; if (sea > 0.4 && deep) return up;
  const L = lakeAt(x, z); if (L && L.t(x, z) < 0.97 && heightAt(x, z) < -0.25) return onIce(x, z) ? null : 0;
  const r = riverNear(x, z); if (r && r.d < r.w / 2 - 0.3 && r.w > wide) { const lv = r.lv; return riverIce(r.river) > 0.85 ? null : lv; } return sea > 0.02 && deep ? up : null; // (close by the shore the sea is still a little of a thing: it is drawn there, world/water.js)
}
/** The top of whatever is under a spot: the land, or the water over it. */
export function topAt(x, z) {
  const up = seaLift(); if (aloft()) { const h = landUnder(x, z); if (player.y - h > 30) return Math.max(0, up, h); } // (from high over it the tiles that are made will do: where nobody has been, the land itself takes a tenth of a second and more to work out)
  const h = heightAt(x, z); return Math.max(h, up && h < up && seaAt(x, z) > 0.02 ? up : 0);
}
/** How much a spot is on a made way: a trail, the path round a lake, a bridge, a jetty (0..1). (By a lake its own path takes the trail's place: skates were not offered there, and crept.) */
export const wayAt = (x, z) => (crossingAt(x, z) !== null ? 1 : Math.max(trailAt(x, z), pathAmt(x, z)));
/** The highest land within the next `secs` of flight, a little to both sides too, so that it climbs over a hill in time by itself: by the tiles of ground that are drawn there (nothing is worked out for it). */
export function landAhead(s, secs = 4) {
  const reach = Math.max(60, s.v * secs), fx = Math.sin(player.rot), fz = Math.cos(player.rot), side = 12 + s.v * 0.12; let top = topAt(player.x, player.z);
  for (let i = 1; i <= 10; i++) { const d = reach * i / 10, x = player.x + fx * d, z = player.z + fz * d; top = Math.max(top, landUnder(x, z), landUnder(x + fz * side, z - fx * side), landUnder(x - fz * side, z + fx * side)); }
  return top;
}
/** Go on by `d` metres the way you head. */
export function goOn(d) { player.x += Math.sin(player.rot) * d; player.z += Math.cos(player.rot) * d; }
/** How far a machine reaches from its middle, to its nose or its tail (`r`: how wide it is). */
const longOf = (K, r) => Math.max(r, K.base ? K.base + 0.34 : 0, ...(K.blocks || []).map(([, q, w]) => Math.abs(q) + w));
const spotP = { x: 0, z: 0 }, SQUARE = 0.38, TURNS = 0.24; // (how far to the side of its middle, in radians, it must head to do more than hit a thing square: 22 degrees; and by how much a trunk turns it at the most: 14)
/**
 * Roll on over the ground for this frame: round what stands in the way, stopped by water, a cliff, a wall. True if it has just hit something. `r`: how wide it is. `glances`: it has a wheel to turn. A trunk that it does not hit
 * square it slides past: that takes the more of its speed the more it headed for it, and turns it a little (until 2026-12-27 it was turned till it was past, by up to 68 degrees, and in a wood one was sent hither and thither). Square, it
 * stops; and while you press on it works its way round. Along a fence it is turned till it goes with the rails. `over`: it is in the air just now, and no rail holds it.
 */
export function rollOn(s, dt, r = 0.4, glances = false, over = false) {
  const x0 = player.x, z0 = player.z, d = s.v * dt, fx = Math.sin(player.rot), fz = Math.cos(player.rot), x = x0 + fx * d, z = z0 + fz * d, wheel = d && s.kind.base && onDock(x0, z0) ? d + Math.sign(d) * s.kind.base : 0; let bump = false;
  if (wheel && !walkable(x0 + fx * wheel, z0 + fz * wheel)) { bump = Math.abs(s.v) > 0.8; s.v *= -0.2; } else if (walkable(x, z)) { // (on a jetty its wheels stay on the planks as well)
     player.x = x; player.z = z; } else if (walkable(x, player.z)) { player.x = x; s.v *= 1 - 2 * dt; } else if (walkable(player.x, z)) { player.z = z; s.v *= 1 - 2 * dt; } else { bump = Math.abs(s.v) > 0.8; s.v *= -0.2; }
  spotP.x = player.x; spotP.z = player.z; pushOut(spotP, r); const rail = !over && offRails(spotP, r, x0, z0, Math.sin(player.rot), Math.cos(player.rot), longOf(s.kind, r)), gone = Math.hypot(spotP.x - player.x, spotP.z - player.z);
  if (gone > 1e-4 && walkable(spotP.x, spotP.z)) {
    const off = angDiff(Math.atan2(player.x - spotP.x, player.z - spotP.z), player.rot + (s.v < 0 ? Math.PI : 0)), by = Math.PI / 2 - Math.abs(off); player.x = spotP.x; player.z = spotP.z; // (`off`: how far to the side of its middle it heads; `by`: how far it is from going past it)
    if (by > 0.02) {
      const first = !(s.t - s.hit < 0.4), square = Math.abs(off) < SQUARE; if (first || Math.abs(off) > 0.5) s.aside = off < 0 ? -1 : 1; s.hit = s.t; // (between two trunks it keeps to the side it has begun with)
      if (first) { s.turned = 0; bump = Math.abs(s.v) * Math.sin(by) > 2.5; s.v *= square ? 0.12 : 1 - 0.8 * (1 - Math.cos(by)); }
      const turn = glances ? Math.min(by, (rail && !square ? 0.8 : TURNS) - s.turned, (1.2 + 0.3 * Math.abs(s.v)) * dt) : 0; if (turn > 0 && Math.abs(s.v) > 0.05) { player.rot += s.aside * turn; s.turned += turn; }
      s.v *= square ? Math.max(0, 1 - 4 * dt) : Math.exp(-3 * (1 - Math.cos(by)) * dt);
    }
  }
  return bump;
}

// ── Each frame, on one ─────────────────────────────────────────
const quat = new THREE.Quaternion(), tilt = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), hop = { x: 0, y: 0, z: 0, k: 0 };
const seated = (seat, s) => at.set(seat.x, seat.stand ? seat.y : 0, seat.z).applyQuaternion(quat.setFromEuler(tilt.set(s.pitch, player.rot, s.roll)));
function step(dt) {
  if (!ride.on) return false;
  const s = ride, K = s.kind; if (K.own) s.head += angDiff(s.face, player.rot); else s.head = player.rot; // (what straight on over the ball turned it by since: main.js)
  if (activity.is('ride')) {
    const was = s.head; s.t += dt; K.step(s, read(dt), dt); if (!ride.on) return false; // (it may set you down itself)
    if (!K.own) s.head = player.rot;
    if (K.tank) {
      const had = s.fuel, use = K.tank * K.cruise / K.range * (s.idle ? 0.12 : 0.15 + 0.85 * s.power) * (s.power > 0 || s.air ? 1 : 0); s.fuel = Math.max(0, s.fuel - use * dt);
      if (!K.wind) { const g = goesOn(K); if (use > 0 && Math.abs(s.v) > (s.air ? 0.7 * K.cruise : 4) && Math.abs(s.vy) < 1.5) s.per = damp(s.per, clamp(Math.abs(s.v) / use, 0.6 * g, 1.3 * g), 0.025, dt); s.far = s.fuel * s.per; } // (how far that still takes you, as you have gone this last minute. A take-off and a climb do not count: 107 km had become 92 and then 117)
      if (had > 0 && !s.fuel) toast(`${K.name}: out of ${K.burnt || 'fuel'}.${s.air ? ' It holds just long enough to come down.' : ''}`, 5);
    }
    // (the view turns with the machine: systems/camera.js brings it round a little later)
    const turned = angDiff(was, s.head); if (!K.free) { camState.yaw += turned; rideCam.turned += turned; }
  }
  player.move = 0; player.skating = false; player.vx = player.vz = 0; player.lastGX = player.x; player.lastGZ = player.z; player.lastGY = player.y;
  s.face = player.rot; rideCam.rot = s.head; rideCam.v = s.v; rideCam.vy = s.vy; rideCam.air = s.air && !!K.flies; // (a leap over a crest is no flight)
  hop.k = Math.max(0, hop.k - dt * 1.9); const e = hop.k * hop.k * (3 - 2 * hop.k); rideCam.ox = hop.x * e; rideCam.oy = hop.y * e; rideCam.oz = hop.z * e;
  if (s.m) { s.m.g.position.set(player.x, player.y, player.z); s.m.g.rotation.set(s.pitch, player.rot, s.roll); K.move(s.m, s, dt); if (s.m.rim) s.m.rim(s.wet ? s.level || 0 : null); s.m.g.updateMatrixWorld(true); }
  // you, in its seat (and on the way there from where you stood)
  const seat = seatOf(0);
  if (seat && !K.own) {
    player.sitAmt = damp(player.sitAmt, seat.stand ? 0 : 1, 8, dt); player.seatTop = seat.y; player.turn = 0;
    seated(seat, s); mv.ox = at.x + hop.x * e; mv.oy = at.y + hop.y * e + 0.5 * Math.sin(Math.PI * hop.k); mv.oz = at.z + hop.z * e;
    hero.root.rotation.order = 'YXZ'; hero.root.rotation.x = s.pitch * (1 - e); hero.root.rotation.z = s.roll * (1 - e);
  }
  // where it will stand if you leave the game now: here, or, from the air, where it last stood or lay
  s.said -= dt; if (s.said <= 0) {
    s.said = 0.5; if (rests()) { if (!s.safe || Math.hypot(s.safe.x - player.x, s.safe.z - player.z) > 0.3) s.safe = keep({ x: player.x, z: player.z, rot: player.rot }); if (s.it) s.it = replace(s.it, { x: player.x, z: player.z, rot: player.rot, fuel: s.fuel }); } else if (s.safe) beginAt(s.safe);
  }
  if (s.stuck > 0 && K.home !== 'worn') s.stuck -= dt;
  return true;
}
/** Could it be left just here: lying on the water, or on the ground (what flies: once it stands still)? */
const rests = () => !ride.air && (ride.kind.home === 'water' || !ride.kind.flies || canLeave() === true);
/** Where you begin if you leave the game on it: on your feet beside it, or ashore if that is within reach; out on the water, aboard (boardAgain). Found once a spot, and while you are still by it: from far off the land there is slow to answer. */
function beginAt(q, down) {
  if (q.to) return q.to; const K = ride.kind, wet = K.home === 'water', side = K.blocks.reduce((m, [a, , r]) => Math.max(m, Math.abs(a) + r), 0);
  const p = K.home === 'worn' ? q : wet ? heightAt(q.x, q.z) > -9 && ashore(K, q.x, q.z, q.rot) : stepOff(q.x, q.z, Math.max(5, K.wide || 0), groundAt(q.x, q.z), side + 0.35, q.rot);
  return (q.to = keep({ seed: WORLD.seed, x: (p || q).x, z: (p || q).z, rot: q.rot, ...(down ? { down } : {}), ...(wet && !p ? { aboard: true, machine: ride.it.id } : {}) }));
}
const downs = [];
/** Told when the game has been left in the air and the machine set down for you, and where: `fn({ x, z })`. */
export const onComeDown = (fn) => downs.push(fn);
/**
 * The game is left in the air. The machine comes down by itself, on the nearest ground where it can stand (a seaplane on water by a shore), with the fuel that is left, and you begin beside it. (You began where it had last
 * stood, and a flight half round the world was lost.) False if there is no such place. If the page only lay behind another you fly on: nothing but the save has changed.
 */
function setDownFar(s) {
  const K = ride.kind, { x, z, rot } = player; if (!ride.air || K.bare || K.home === 'worn' || !ride.it) return false;
  const sea = K.home === 'water', to = sea ? coastNear(x, z) : landFrom(x, z), p = sea ? to : to && groundFor(K.id, to.x, to.z, 0, 60); if (!p) return false;
  const q = keep({ x: p.x, z: p.z, rot: p.rot === undefined ? rot : p.rot }); ride.it = replace(ride.it, { x: q.x, z: q.z, rot: q.rot, fuel: ride.fuel }); s.where = beginAt(q, K.id); for (const fn of downs) fn(q); return true;
}
/** What is said when you come back to it, or ''. (Asked at the start: the save's place is soon written anew.) */
export function cameDown() { const w = store.where, K = w && w.down && w.seed === WORLD.seed && kinds.get(w.down); return K ? `You left in the air. ${K.the[0].toUpperCase()}${K.the.slice(1)} came down here.` : ''; }
/** After a reload: back on the machine that you were on out on the water (`store.where.aboard`). It lies where it lay, its engine off, its sail down. False if you were on none; if it is gone, you are on the nearest land. */
export function boardAgain() {
  const w = store.where; if (!w || !w.aboard || w.seed !== WORLD.seed || ride.on) return false;
  travel(w.x, w.z); const it = byId(w.machine); if (it && getOn(it, true)) { hop.k = 0; return true; } // (you sit in it at once: no hop from where you stood)
  const p = landFrom(w.x, w.z) || w; travel(p.x, p.z); player.x = p.x; player.z = p.z; player.y = groundAt(p.x, p.z); return false;
}
/** Set the figure where it will be this frame, so that its hands and feet can be put on things (poses are laid before the figure is moved: characters/player.js). */
const cast = { x: 0, z: 0 };
/** The sun's shadow is drawn anew only every few frames (systems/quality.js). Of what goes fast it came along behind, up to a metre, and a skater seemed to hover (sky2/708): near the ground it is drawn for every quarter metre of the way. */
function castAnew() { if (ride.alt > 4 || Math.hypot(player.x - cast.x, player.z - cast.z) < Math.max(0.25, Math.abs(ride.v) * 0.035)) return; cast.x = player.x; cast.z = player.z; renderer.shadowMap.needsUpdate = true; }
function placeRoot(k, x, y, z) { k.root.position.set(x, y, z); k.root.rotation.y = player.rot; k.root.updateMatrixWorld(true); }
hooks.pose.push((dt) => { const seat = ride.on && seatOf(0); if (!seat || !seat.pose || ride.kind.own) return; placeRoot(hero, player.x + mv.ox, player.y + mv.oy, player.z + mv.oz); if (hop.k < 0.5) seat.pose(hero, ride, dt, ride.m, hero); });

// ── Your friend beside you ─────────────────────────────────────
// (features/friend.js leaves the figure alone while `dancing` is set, as when you dance together)
let mate = null;
function takeFriend(K) { const f = friend; mate = null; if (!K.seats[1] || !f || !f.st.together || Math.hypot(f.st.x - player.x, f.st.z - player.z) > 14) return false; mate = f; f.st.dancing = true; return true; }
function poseMate(dt) {
  if (!mate || !ride.on) return; const f = mate, seat = seatOf(1), k = f.k, s = ride; f.st.dancing = true;
  seated(seat, s); const x = player.x + at.x, y = player.y + at.y, z = player.z + at.z; Object.assign(f.st, { x, z, y, rot: player.rot, move: 0, sitAmt: damp(f.st.sitAmt, seat.stand ? 0 : 1, 6, dt), seatTop: seat.y, t: s.t, idleT: 0 });
  matePose(k, f.st, dt); k.root.rotation.order = 'YXZ'; k.root.rotation.x = s.pitch; k.root.rotation.z = s.roll; placeRoot(k, x, y, z); if (seat.pose) seat.pose(k, s, dt, s.m, hero); k.root.visible = true; k.root.updateMatrixWorld(true);
}
let matePose = () => {};
function dropFriend(x, z) { if (!mate) return; const f = mate; mate = null; f.st.dancing = false; f.st.sitAmt = 0; f.k.root.rotation.x = f.k.root.rotation.z = 0; const p = landFrom(x, z) || { x, z }; f.st.x = p.x; f.st.z = p.z; f.st.y = groundAt(p.x, p.z); }

// ── Getting on and off ─────────────────────────────────────────
let hum = () => {}, dial = () => {};
/** What is told when you get on (`true`) and off, and each frame: the sound and the dial (machines/). */
export const rideParts = (o) => { if (o.hum) hum = o.hum; if (o.dial) dial = o.dial; if (o.pose) matePose = o.pose; };
const told = new Set();
function begin(kind, it, m) {
  if (!activity.enter('ride')) return false;
  const from = { x: player.x, y: player.y, z: player.z }; if (it && kind.home !== 'worn') { player.x = it.x; player.z = it.z; player.rot = it.rot || 0; player.y = m ? m.g.position.y : player.y; }
  Object.assign(ride, { on: true, kind, it, m, v: 0, vy: 0, pitch: 0, roll: 0, steer: 0, power: 0, air: false, wet: kind.home === 'water', alt: 0, t: 0, gone: 0, idle: false, stuck: 0, safe: null, said: 0, leaving: false, watch: false, doze: 0, head: player.rot, face: player.rot, fuel: it ? it.fuel || 0 : 0, per: kind.tank ? goesOn(kind) : 0, far: 0, hit: -9, aside: 1, turned: 0 });
  Object.assign(hop, { x: from.x - player.x, y: from.y - player.y, z: from.z - player.z, k: kind.bare || kind.home === 'worn' ? 0 : 1 });
  player.ride = step; player.riding = true; player.carried = !!(kind.tank || kind.wind || kind.engine); player.slide = null; player.petting = null; ride.friend = takeFriend(kind);
  Object.assign(rideCam, { on: true, back: kind.flies || kind.home === 'water' ? 0 : 0.2 + Math.max(0, ...kind.blocks.map(([, z, r]) => Math.abs(z) + r)), dist: 9, up: 1.4, pitch: 0.3, lead: 0, top: kind.top, turned: 0, rot: player.rot, v: 0, vy: 0, ox: 0, oy: 0, oz: 0, jolt: 0 }, kind.view);
  if (kind.bare) hero.root.visible = false; else if (kind.home !== 'worn') { const to = player.rot + Math.PI; rideCam.turned += angDiff(camState.yaw, to); camState.yaw += angDiff(camState.yaw, to); }
  thumb.pace = thumb.held = 0; kind.start(ride); hum(true); if (kind.keys && !told.has(kind.id)) { told.add(kind.id); toast(kind.keys, 7); } return true;
}
function end() {
  const K = ride.kind; hum(false); ride.on = false; player.ride = null; player.riding = player.carried = false; mv.ox = mv.oy = mv.oz = 0; hero.root.rotation.x = hero.root.rotation.z = 0; hero.root.visible = true; player.sitAmt = 0; endRideView(); activity.leave('ride'); dial(null); if (K && K.stop) K.stop(ride); dropFriend(player.x, player.z);
}
const canLeave = () => (ride.kind ? ride.kind.canLeave(ride) : true);
/** The nearest place to stand, off a machine at (x, z), at most `far` metres away: beside it, or on the shore. */
export function stepOff(x, z, far, y = player.y, near = 0.9, rot = player.rot) {
  for (let r = near; r <= far; r += r < 4 ? 0.45 : 0.9) for (let k = 0; k < 24; k++) {
    const a = rot + Math.PI / 2 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI / 12, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
    if (walkable(px, pz) && Math.abs(groundAt(px, pz) - y) < 2.4 && !obstacles.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + 0.28)) return { x: px, z: pz };
  }
  return null;
}
/** Get on a machine that stands in the world, or put on one that you wear. */
export function getOn(it, there = false) {
  const K = it && kinds.get(it.kind); if (!K || ride.on || !activity.free || player.mode) return false;
  if (K.home === 'water' && !there) { const h = hullSide(it, K); if (h.d > 2.6) { if (!wade) wadeTo(h.x, h.z, (waterAt(it.x, it.z) || 0) - DEEP_IN, () => getOn(byId(it.id), true)); return true; } }
  const e = shown.get(it.id), m = K.home === 'worn' ? null : e ? e.m : wake(it).m; unblock(it.id); if (!begin(K, it, m)) { block(it.id); return false; } saveSoon(); return true;
}
/** The spot beside its hull that is nearest to you, and how far that is. */
function hullSide(it, K) {
  const n = Math.sin(it.rot || 0), c = Math.cos(it.rot || 0); let best = null; for (const [a, b, r] of K.blocks) { const x = it.x + c * a + n * b, z = it.z - n * a + c * b, d = Math.hypot(player.x - x, player.z - z), k = (r + 0.4) / Math.max(d, 0.01); if (!best || d - r < best.d) best = { d: d - r, x: x + (player.x - x) * k, z: z + (player.z - z) * k }; } return best;
}
/** Why you could not get off when you last asked, as it was said. */
let refused = '';
/** Get off. True, or why not. What you wear you brake with first, but for `now`. */
export function getOff(now = false) {
  if (!ride.on) return false; const ok = canLeave(); if (ok !== true && !now) { toast(ok, 3); return ok; }
  if (refused) { untoast(refused); refused = ''; } const s = ride, K = s.kind, it = s.it; if (K.bare) return flyOff();
  if (K.home === 'worn') { if (s.v > 2.5 && !now) { s.leaving = true; return true; } end(); s.it = replace(it, { fuel: s.fuel }); return true; }
  const seat = K.seats[0]; seated(seat, s); const sx = player.x + at.x, sz = player.z + at.z, sy = player.y + (seat.stand ? at.y : Math.max(0, seat.y - 0.3)), from = { x: player.x, z: player.z }, rolls = rollsTo(K, player.x, player.z), mine = replace(it, { ...(rolls || from), rot: player.rot, fuel: s.fuel });
  block(mine.id); const wet = K.home === 'water', p = (wet ? ashore(K, player.x, player.z, player.rot) : stepOff(sx, sz, Math.max(5, K.wide || 0), player.y)) || landFrom(sx, sz) || landNear(sx, sz), old = { x: player.x, z: player.z }, low = (wet && waterAt(old.x, old.z)) || 0;
  end(); { const e = shown.get(mine.id); if (rolls && e) { const far = Math.hypot(rolls.x - from.x, rolls.z - from.z); e.roll = { ...from, t: 0, T: 0.6 + far / 5 }; if (!now && far > 1.5) toast(`${K.the[0].toUpperCase()}${K.the.slice(1)} rolls down to where it can stand.`, 4); } lay(e); } player.x = sx; player.z = sz; player.y = Math.max(sy, groundAt(sx, sz)); const d = Math.hypot(p.x - sx, p.z - sz); if (d > (wet ? 4.5 : 8)) wadeTo(p.x, p.z, wet ? low - DEEP_IN : -99); else player.slide = { x: p.x, z: p.z, minY: -99 }; left = { id: mine.id, t: 30 }; saveSoon(); if (wet && !now) lookOn(p, old); return true;
}
/** Stepping ashore from `from` to `p`, the view turns to the way on: to the mark you follow, if the way there begins on this land, else inland; till you turn it yourself. (It went on looking along the beach, as from the tiller, and along the beach a player ran.) */
function lookOn(p, from) {
  const T = store.track; let a = Math.atan2(p.x - from.x, p.z - from.z);
  if (T) { const w = wayFrom(p.x, p.z, T.x, T.z), q = Math.atan2(w.x, w.z); if (w.far > 12 && [30, 80, 150].every((r) => r > w.far || seaAt(p.x + Math.sin(q) * r, p.z + Math.cos(q) * r) < 0.5)) a = q; }
  lookTo(a + Math.PI, p);
}
/** Where something on wheels comes to rest that is left on a steep slope: straight down it, until the ground is all but level; or null, if it may stay where it is, or there is no such place within forty metres. */
function rollsTo(K, x, z) {
  if (K.home !== 'ground') return null; const e = 0.8, r = Math.max(...K.blocks.map(([, , q]) => q)), free = () => walkable(x, z) && waterAt(x, z) === null && !obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 0.2);
  const tilt = () => { const a = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), b = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e); return [a, b, Math.hypot(a, b)]; }; let [a, b, s] = tilt(); if (s < 0.5) return null;
  for (let i = 0; i < 80 && s > 0.02; i++) { x -= (a / s) * 0.5; z -= (b / s) * 0.5; [a, b, s] = tilt(); if (s < 0.3 && free()) return { x, z }; }
  return null;
}
/** What you fell from, or beside, comes along to where you wake, if it goes on wheels: your friend brings it. What it is called, or ''. */
export function bringAlong(from, to) {
  const by = (it) => { const K = kinds.get(it.kind); return K && K.home === 'ground' && !K.flies ? Math.hypot(it.x - from.x, it.z - from.z) : Infinity; }, it = list().filter((q) => by(q) < 40).sort((p, q) => by(p) - by(q))[0], p = it && groundFor(it.kind, to.x, to.z, 3, 34); if (!p) return '';
  const e = shown.get(it.id); if (e) away(e); replace(it, { x: p.x, z: p.z, rot: p.rot }); saveSoon(); soon = 0; return kinds.get(it.kind).name.toLowerCase();
}
/** You faint at the wheel (features/sleep.js): it comes to stand by itself, on the nearest land or in the water by the nearest shore, and you are off it. */
player.putDown = () => {
  const s = ride, K = s.kind; if (!s.on) { wade = null; return true; }
  if (!K.bare && canLeave() !== true) {
    // (over land with no water near, a seaplane goes back to where it last lay)
    const sea = K.home === 'water', to = sea ? coastNear(player.x, player.z) || s.safe : landFrom(player.x, player.z), p = (!sea && K.flies && to && groundFor(K.id, to.x, to.z, 0, 60)) || to || player, x = p.x, z = p.z, rot = p.rot;
    player.x = x; player.z = z; if (rot !== undefined) player.rot = rot; travel(x, z); Object.assign(s, { v: 0, vy: 0, pitch: 0, roll: 0, air: false, alt: 0, wet: sea, lookedAt: -9 }); player.y = sea ? waterAt(x, z) || 0 : groundAt(x, z);
  }
  getOff(true); if (s.on) { if (s.it) s.it = replace(s.it, { x: player.x, z: player.z, rot: player.rot, fuel: s.fuel }); end(); }
  const at = wade || player.slide || (!walkable(player.x, player.z) && landFrom(player.x, player.z)); if (at) { player.x = at.x; player.z = at.z; player.y = groundAt(at.x, at.z); } wade = null; player.slide = null; return true; // (you are off it at once, on dry land: nothing is to pull you there later, away from where you wake)
};

// ── What stands in the world ───────────────────────────────────
const list = () => (Array.isArray(store.machines) ? store.machines : (store.machines = []));
const shown = new Map(); // id -> { it, K, m, ob: [obstacles], y }
/** Those of them that are drawn just now, the one you are on among them: `{ it, K, m: its model }`. */
export const inSight = () => shown.values();
/** All your machines, as they are (read only). */
export const machines = () => list();
export const owns = (kind) => list().find((it) => it.kind === kind) || null;
/** The same machine with something changed: its place, its fuel (a kept thing's place cannot be set: systems/kept.js). */
function replace(it, more) {
  const { face, a, b, turn, ...rest } = it, l = list(), i = l.findIndex((q) => q.id === it.id), n = keep(Object.assign(rest, { x: it.x, z: it.z, rot: it.rot }, more)); void [face, a, b, turn];
  if (i < 0) l.push(n); else l[i] = n; const e = shown.get(it.id); if (e) e.it = n; return n;
}
/** A new machine of a kind, standing at a spot. */
export function addMachine(kind, x, z, rot = 0, fuel = 0) {
  const K = kinds.get(kind), it = keep({ id: list().reduce((m, q) => Math.max(m, q.id || 0), 0) + 1, kind, x, z, rot, fuel, ...(K.hold ? { hold: Array(K.hold).fill(null) } : {}), ...(K.home === 'worn' ? { worn: true } : {}) });
  list().push(it); saveSoon(); soon = 0; return it;
}
/**
 * Take a machine of yours apart: all it was built of is yours again, with the fuel that is left in it. So none is a loss: its engine goes into the next, and the jet's at last into the rocket (features/rocket.js:
 * until 2026-12-27 a jet cost four days and gave back one). It stands near you: a seaplane lies at the shore, and its machine shop may be some way up it. If you sit in it you get off. Null, or why not; with `ask` nothing is done: only whether it could be.
 */
const REACH_APART = 190;
export function takeApart(kind, ask = false) {
  const K = kinds.get(kind), r = recipeOf(kind); if (!K || !r) return 'That cannot be taken apart'; const far = (q) => (q.worn ? 0 : Math.hypot(q.x - player.x, q.z - player.z));
  const on = (q) => ride.on && ride.it && ride.it.id === q.id, mine = list().filter((q) => q.kind === kind).sort((a, b) => (on(b) ? 1 : 0) - (on(a) ? 1 : 0) || far(a) - far(b)); let it = mine[0]; if (!it) return 'You have none'; if (!on(it) && far(it) > REACH_APART) return `bring it here first: ${K.home === 'water' ? 'it lies' : 'it stands'} ${farOf(far(it))} away`;
  if ((it.hold || []).some(Boolean)) return 'empty its hold first'; if (on(it) && !ask) { const id = it.id; if (getOff() !== true || ride.on) return 'come to a stand first'; it = list().find((q) => q.id === id) || it; }
  const back = Object.assign({}, r.cost), burns = K.tank ? K.burnt || 'fuel' : ''; delete back[burns]; const left = burns ? Math.floor((it.fuel || 0) / K.burns[burns] + 0.02) : 0; if (left > 0) back[burns] = (back[burns] || 0) + left;
  const l = list(), i = l.findIndex((q) => q.id === it.id), e = shown.get(it.id); l.splice(i, 1); const fits = roomHere(back); if (!fits || ask) l.splice(i, 0, it); if (!fits) return `make room for what it is made of: ${costText(back)}`; if (ask) return null; // (asked when it is off the list: its own hold is no room for it)
  if (e) away(e); boxes.delete(it.id); for (const id in back) giveHere(id, back[id]);
  knocks(player.x, player.z, 3, 380); saveSoon(); toast(`${K.name} taken apart. You have ${costText(back)} back.`, 4); return null;
}
function block(id) { const e = shown.get(id); if (!e || e.ob.length) return; e.ob = e.K.blocks.map(([, , r]) => ({ x: 0, z: 0, r })); obstacles.push(...e.ob); lay(e); }
function unblock(id) { const e = shown.get(id); if (!e) return; for (const o of e.ob) { const i = obstacles.indexOf(o); if (i >= 0) obstacles.splice(i, 1); } e.ob = []; }
/** One that belongs on land and has come to stand in the water, for the ice it was left on has gone or the tide has come up: it is brought to the shore. (It stood on the bed of the lake, out of reach, with all it held.) */
function outOfWater(e) {
  const { it, K } = e, w = K.home === 'ground' ? waterAt(it.x, it.z) : null; if (w === null || groundAt(it.x, it.z) > w - 0.25) return;
  let p = nearestShore(it.x, it.z); if (!walkable(p.x, p.z)) p = landNear(it.x, it.z); if (!walkable(p.x, p.z)) return;
  const seen = !e.wet && Math.hypot(it.x - player.x, it.z - player.z) < 200; e.wet = true; replace(it, { x: p.x, z: p.z }); saveSoon(); if (seen) toast(`${K.the[0].toUpperCase()}${K.the.slice(1)} was coming to stand in the water. It is on the shore now.`, 5);
}
/** Put a parked one where it stands: on the ground as it slopes, or on the water; one that rolls down a slope, where it has got to. */
function lay(e) {
  if (!e || (ride.on && ride.it && ride.it.id === e.it.id)) return; outOfWater(e); const { K, m } = e, R = e.roll, k = R && Math.min(1, R.t / R.T), it = R ? Object.assign({}, e.it, { x: R.x + (e.it.x - R.x) * k * k * (3 - 2 * k), z: R.z + (e.it.z - R.z) * k * k * (3 - 2 * k) }) : e.it, r = it.rot || 0, c = Math.cos(r), n = Math.sin(r), g = m.g;
  if (K.home === 'water') { const w = e.lv = waterAt(it.x, it.z); e.y = w === null ? Math.max(0, groundAt(it.x, it.z)) : w - (K.sink || 0); g.rotation.set(0, r, 0); } else {
    const L = K.base || 0.6, f = groundAt(it.x + n * L, it.z + c * L), b = groundAt(it.x - n * L, it.z - c * L), W = K.track || 0.4, l = groundAt(it.x + c * W, it.z - n * W), q = groundAt(it.x - c * W, it.z + n * W);
    e.y = K.track ? (f + b + l + q) / 4 : Math.max((f + b) / 2, groundAt(it.x, it.z) - 0.05); g.rotation.set(-Math.atan2(f - b, 2 * L), r, K.lean || (K.track ? Math.atan2(l - q, 2 * W) : 0));
  }
  g.position.set(it.x, e.y, it.z); e.ob.forEach((o, i) => { const [x, z] = K.blocks[i]; o.x = it.x + c * x + n * z; o.z = it.z - n * x + c * z; });
  e.K.move(m, Object.assign({ on: false, v: 0, vy: 0, pitch: 0, roll: 0, steer: 0, power: 0, gone: 0, t: 0, fuel: it.fuel }, K.rest), 1); g.updateMatrixWorld(true);
}
function wake(it) { const K = kinds.get(it.kind), m = K.make(); if (K.rims) m.rim = waterRim(m.g, K.rims); const e = { it, K, m, ob: [], y: 0 }; m.g.rotation.order = 'YXZ'; scene.add(m.g); shown.set(it.id, e); block(it.id); return e; }
function away(e) { unblock(e.it.id); scene.remove(e.m.g); e.m.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); shown.delete(e.it.id); }
let soon = 0;
function parked(dt, t) {
  for (const e of shown.values()) if (e.roll) { e.roll.t += dt; if (e.roll.t >= e.roll.T) e.roll = null; lay(e); }
  soon -= dt;
  if (soon <= 0) {
    soon = 0.5; const mine = ride.on && ride.it ? ride.it.id : -1;
    for (const it of list()) { const K = kinds.get(it.kind); if (!K || K.home === 'worn' || it.id === mine) continue; const d = Math.hypot(it.x - player.x, it.z - player.z), e = shown.get(it.id); if (!e && d < K.show && player.riding !== 2) { wake(it); break; } else if (e) { if (d > K.show * 1.15) away(e); else if (d < 60 || (e.far = !e.far)) lay(e); } }
    for (const e of [...shown.values()]) if (!list().some((it) => it.id === e.it.id)) away(e);
  }
  for (const e of shown.values()) { if (ride.on && ride.it && ride.it.id === e.it.id) continue; if (e.K.home === 'water') { e.m.g.position.y = e.y + Math.sin(t * 1.1 + e.it.id) * 0.03; e.m.g.rotation.z = Math.sin(t * 0.7 + e.it.id * 2) * 0.02; if (e.m.rim) e.m.rim(e.lv); } if (e.K.alive) e.K.move(e.m, Object.assign({ on: false, v: 0, vy: 0, pitch: 0, roll: 0, steer: 0, power: 0, gone: 0, t, fuel: e.it.fuel }, e.K.rest), dt); }
}
/** For the map and the compass: every machine that stands somewhere, but the one you are on. */
export const machinesView = () => list().filter((it) => !it.worn && !(ride.on && ride.it && ride.it.id === it.id)).map((it) => ({ id: it.id, kind: it.kind, name: (kinds.get(it.kind) || {}).name || it.kind, x: it.x, z: it.z, fuel: it.fuel || 0 }));

/** How far you are from the outline of a machine that stands on land (m): it is as long and as wide as what it blocks, and has its wings (`wings`: how far out, from where to where along it). `only`: from its wings alone. */
function offIt({ it, K }, only = false) {
  const q = it.rot || 0, c = Math.cos(q), n = Math.sin(q), dx = player.x - it.x, dz = player.z - it.z, a = Math.abs(c * dx - n * dz), b = n * dx + c * dz, B = K.blocks, to = ([w, from, till]) => Math.hypot(Math.max(0, a - w), Math.max(0, from - b, b - till));
  return Math.min(only ? Infinity : to([Math.max(...B.map(([x, , r]) => Math.abs(x) + r)), Math.min(...B.map(([, z, r]) => z - r)), Math.max(...B.map(([, z, r]) => z + r))]), K.wings ? to(K.wings) : Infinity);
}
/** The machine you stand by, and how far off its nearest part is: a step or two, all round it. */
function beside(more = 0) {
  let best = null, bd = Infinity;
  for (const e of shown.values()) { const wet = e.K.home === 'water', hull = wet ? Math.min(...e.K.blocks.map(([x, z, r]) => { const q = e.it.rot || 0; return Math.hypot(e.it.x + Math.cos(q) * x + Math.sin(q) * z - player.x, e.it.z - Math.sin(q) * x + Math.cos(q) * z - player.z) - r; })) : offIt(e), d = wet ? Math.min(hull, offIt(e, true)) : hull; if (hull < (wet ? SWIM : 2.2) + more && d < bd) { bd = d; best = e; } }
  return best && { e: best, it: best.it, K: best.K, d: bd };
}

/** The machine you have just got off, as long as you stand by it and have done nothing else, half a minute at most: meanwhile E is for what you came for, and for getting on again only if there is nothing. */
let left = null;
function leftBy(dt) { const b = beside(); if (!b || b.it.id !== left.id || !activity.free || (left.t -= dt) < 0) left = null; }
/** Is it meant: a step or two away, or before your eyes? (Somebody stood in a berry bush, faint with hunger, and E put them into the seaplane that lay twenty metres behind them.) */
const meant = (b) => { if (b.d < 3.2) return true; const dx = b.it.x - player.x, dz = b.it.z - player.z; return dx * Math.sin(player.rot) + dz * Math.cos(player.rot) > 0.35 * Math.hypot(dx, dz); };
/** How near it is, as systems/build.js reckons a station: a little more if you do not look at it. */
const nearOf = (b) => { const dx = b.it.x - player.x, dz = b.it.z - player.z; return Math.max(0, b.d) + 0.6 * (1 - (dx * Math.sin(player.rot) + dz * Math.cos(player.rot)) / (Math.hypot(dx, dz) || 1)); };

// ── The hold ───────────────────────────────────────────────────
// What a machine carries for you: shown as a chest is (ui/workshop.js), and counted as at hand near it, as what lies in a chest is (systems/build.js).
const boxes = new Map(), byId = (id) => list().find((it) => it.id === id) || null, where = (it) => (ride.on && ride.it && ride.it.id === it.id ? player : it);
function boxOf(it) {
  let b = boxes.get(it.id); if (b) return b; const id = it.id, K = kinds.get(it.kind);
  boxes.set(id, b = { id: 'machine-' + id, kind: it.kind, name: K.name, get slots() { const m = byId(id); return m ? m.hold || (m.hold = Array(K.hold).fill(null)) : []; }, get x() { return where(byId(id) || it).x; }, get z() { return where(byId(id) || it).z; }, near() { const m = byId(id); return !!m && (where(m) === player ? Math.abs(ride.v) < 1.5 && !ride.air : Math.hypot(m.x - player.x, m.z - player.z) < 11); } }); return b;
}
const holding = (it) => { const K = kinds.get(it.kind); return !!K && K.hold > 0; };
const holdHere = () => { if (ride.on) return ride.it && holding(ride.it) && Math.abs(ride.v) < 1.5 && !ride.air ? ride.it : null; const b = activity.free && beside(); return b && holding(b.it) && boxOf(b.it).near() ? b.it : null; }; // (offered where it opens, and no further off: ten metres away it was on the screen, and T did nothing)

// ── Fuel ───────────────────────────────────────────────────────
/** What would go into a tank out of the backpack: `[[item, how many], …]`. */
function filling(it, K, fuel) { let room = K.tank - fuel; const out = []; for (const id of Object.keys(K.burns).sort((a, b) => K.burns[b] - K.burns[a])) { const n = Math.min(have(id), Math.floor(room / K.burns[id] + 0.02)); if (n > 0) { out.push([id, n]); room -= n * K.burns[id]; } } return out; }
const tankHere = () => { if (ride.on) return ride.kind.tank && ride.v < 1.5 && !ride.air && ride.it ? { it: ride.it, K: ride.kind, fuel: ride.fuel } : null; const b = activity.free && beside(); return b && b.K.tank && b.d < WADE ? { it: b.it, K: b.K, fuel: b.it.fuel || 0 } : null; };
function fillUp() { const t = tankHere(); if (!t) return; let n = 0; const got = filling(t.it, t.K, t.fuel); for (const [id, k] of got) n += takeOf(id, k) * t.K.burns[id]; if (!n) return; const fuel = Math.min(t.K.tank, t.fuel + n); if (ride.on) ride.fuel = fuel; replaceRide(t.it, fuel); const full = fuel > t.K.tank * 0.97, far = t.K.wind ? '' : `, enough for ${farOf(fuel * (ride.on ? ride.per : goesOn(t.K)))}`; toast(`${costText(Object.fromEntries(got))} put in. The tank is ${full ? 'full' : fuel > t.K.tank * 0.6 ? 'more than half full' : fuel > t.K.tank * 0.4 ? 'half full' : 'less than half full'}${far}.`, 4.2); saveSoon(); }
function replaceRide(it, fuel) { const n = replace(it, { fuel }); if (ride.on && ride.it && ride.it.id === it.id) ride.it = n; }

// ── Stranded ───────────────────────────────────────────────────
/** On water with nothing to move you (no fuel, no wind to use): let it drift ashore. The day goes, you do not. (You come to the shore while the picture is closed.) */
let drifts = false, waits = 0;
const farOut = (x, z) => (seaAt(x, z) < 0.5 ? 300 : (coasts(x, z).next().value || [])[2]);
/** How long that takes (hours): about as fast as a middling wind would sail you there. (It was three times as fast as that: whoever lay in a calm was better off than under sail.) */
const driftHours = (far) => clamp(far / 300, 3, 24);
let ashoreAt = null, seeking = null; // (the nearest coast, once it is found: { by: where from, at, d, words }; and the search for it, some of it each frame: far out it takes a while)
function seekShore() {
  if (!adrift()) { seeking = null; return; } const { x, z } = player; if (ashoreAt && Math.hypot(ashoreAt.by.x - x, ashoreAt.by.z - z) < 400) return;
  if (!seeking || Math.hypot(seeking.x - x, seeking.z - z) > 400) { ashoreAt = null; seeking = { x, z, it: coasts(x, z, true) }; }
  for (const until = performance.now() + 1.2; performance.now() < until;) { const q = seeking.it.next(); if (q.done) return; if (!q.value) continue; const [px, pz, d] = q.value, by = keep({ x, z }); ashoreAt = { by, at: keep({ x: px, z: pz }), d, words: () => { const w = wayFrom(player.x, player.z, ashoreAt.at.x, ashoreAt.at.z); return `about ${hourWords(driftHours(w.far))}, ${farWords(w.far)} to the ${pointOf(player.x, player.z, w)}`; } }; seeking = null; return; }
}
async function driftAshore() {
  if (!ride.on) return; const q = ashoreAt, far = q ? wayFrom(player.x, player.z, q.at.x, q.at.z).far : farOut(player.x, player.z); if (!far) { toast('No land is near. Wait for wind, or for a sail.', 4); return; }
  const hours = driftHours(far), night = hours >= 6 ? hours / 3 : 0, text = 'It drifts, and you with it. In the end there is land.'; drifts = true; waits = 0; if (q) soonAt(q.at.x, q.at.z);
  await play([
    { secs: 1.1, each: (k) => veil.set(k, '') },
    { secs: 0, done: () => { advance(hours - night, { least: WAKE_AT }); if (night) advance(night, { asleep: true, least: WAKE_AT }); newWeather(); } },
    { secs: 9, each: (k) => { veil.set(1, text); if (k > 0.3 && readyThere()) hurry(); } }, // (till the land there is made)
    { secs: 1.3, each: (k) => veil.set(1 - k, text), done: () => { veil.set(0, ''); saveSoon(); } },
  ]);
  soonOver(); if (!drifts && ride.on) getOff(); drifts = false;
}
/** What flies has nothing left to fly with, and has come down to the sea, the woods or a hillside, where it cannot stand: the picture closes while it goes on, and you are beside it on the nearest land that will do. */
export function comeDown() {
  if (drifts || !ride.on) return; const wet = waterAt(player.x, player.z) !== null, far = wet ? farOut(player.x, player.z) || 9000 : 0; drifts = true; waits = 0;
  passHours(wet ? clamp(far / 900, 3, 24) : 1, { riding: true, text: wet ? 'It comes down on the water, and drifts. In the end there is land.' : 'It comes down hard, where it can. You are whole, and so is it.' }).then(() => { drifts = false; });
}
/** `fn(how far)`: a long way was gone on the water in one step, while the picture was closed (features/around.js and rocket.js count it like any other way). */
const sailed = []; export const onSailed = (fn) => sailed.push(fn);
/** (The picture is closed.) You are somewhere else now on the water, with the boat that you are in, heading `rot`; what lies about there is made ready. */
export function boatTo(x, z, rot = player.rot) {
  const far = Math.hypot(x - player.x, z - player.z); player.x = x; player.z = z; player.rot = rot; travel(x, z); Object.assign(ride, { v: 0, vy: 0, lookedAt: -9, head: rot, face: rot }); player.y = waterAt(x, z) || 0;
  if (far > 60) for (const fn of hooks.landed) fn(player.x, player.z); for (const fn of sailed) fn(far);
}
/** (The picture is closed.) A boat lies at the shore now, and you are in it still; anything else stands on land, and you are off it. */
function setAshore() {
  if (!drifts) return; drifts = false; if (!ride.on) return; const { x, z } = player;
  if (ride.kind.home === 'water' && !ride.air) {
    const p = coastNear(x, z); if (p) boatTo(p.x, p.z, p.rot); return;
  } player.putDown();
  const far = Math.hypot(player.x - x, player.z - z); if (far > 60) for (const fn of hooks.landed) fn(player.x, player.z); for (const fn of sailed) fn(far);
}
onClosed(setAshore);
/**
 * Spots a little way up the nearest coasts, ring by ring round one out at sea: `[x, z, how far]`. Far off it is the planet's own cells that are asked first (maySea): seaAt keeps a block of numbers for every two kilometres it is
 * asked about (core/lie.js), and there may be a thousand of those between you and the land. (`slow`: null after each ring, so that the search can be spread over some frames.)
 */
export function* coasts(x, z, slow = false) {
  for (let r = 60; r < 42000; r *= 1.1) for (let k = 0; k < 32; k++) {
    if (slow && !k) yield null; const a = k / 32 * Math.PI * 2, n = Math.sin(a), c = Math.cos(a), px = x + n * r, pz = z + c * r; if (r < 3500 ? seaAt(px, pz) >= 0.5 : maySea(px, pz)) continue;
    for (let d = r; d < r + 500; d += 12) if (seaAt(x + n * d, z + c * d) < 0.02) { yield [x + n * d, z + c * d, r]; break; }
  }
}
/** The nearest dry land, however far: `{ x, z, d }`, or null. (main.js travelTo asks it too, for a place out at sea.) The land itself is asked only on a coast. (landNear alone asks it at thousands of spots, which takes seconds out at sea, and looks no further than 1200 m.) */
export function landFrom(x, z) {
  if (seaAt(x, z) < 0.5) { const q = landNear(x, z); return walkable(q.x, q.z) ? { x: q.x, z: q.z, d: Math.hypot(q.x - x, q.z - z) } : null; }
  for (const [px, pz, d] of coasts(x, z)) { const q = landNear(px, pz); if (walkable(q.x, q.z)) return { x: q.x, z: q.z, d }; } return null;
}
/**
 * You will be set down before long: a need of yours is at nothing, or the picture is closing (you faint, or drift). Meanwhile the worker looks at the land where that will be, or the picture would stand still for some
 * seconds behind your closed eyes. (Over land, only once they close: it has the land ahead of you to make till then.)
 */
let looked = null, nextLook = 0;
function lookOut(dt) {
  if (drifts && ride.air && (waits += dt) > 2 && !veil.at) setAshore(); // (nothing closes the picture just now: then without)
  const shut = veil.at > 0.02; if (!ride.on || ride.kind.home === 'worn' || (!shut && needs[lowest()] > 0)) { looked = null; return; }
  nextLook -= dt; if (looked && nextLook > 0) return; const { x, z } = player, sea = seaAt(x, z) >= 0.5; if (!sea && !shut) return;
  nextLook = 3; const q = sea ? coasts(x, z).next().value : [x, z]; if (q && !(looked && Math.hypot(looked[0] - q[0], looked[1] - q[1]) < 300)) { looked = q; lookAhead(q[0], q[1]); }
}
/** Water by the nearest shore, where the boat you are in can lie and you can get off it (a seaplane that comes down over land: where it can take off again); or null. (Kept: while the hours pass the plane may be laid anew, core/fold.js.) */
function coastNear(x, z) {
  const K = ride.kind, salt = seaAt(x, z) > 0.4, inland = K.flies && !salt, q = landFrom(x, z), by = (p) => p && berthFor(K.id, p.x, p.z, 150, salt && !K.flies), b = by(q) || (inland && by(seaShore(x, z)));
  if (b) return keep(b); if (!q || inland) return null; const far = Math.max(1, Math.hypot(q.x - x, q.z - z)); for (let d = 0; d < far; d += 2) { const px = q.x + (x - q.x) / far * d, pz = q.z + (z - q.z) / far * d; if (waterAt(px, pz, 5) !== null) return keep({ x: px, z: pz }); } return null;
}
const adrift = () => ride.on && !ride.air && ride.wet && ride.t > 6 && ride.v < (ride.kind.becalmed ? 3.8 : 2.5) && ride.kind.home !== 'worn' && canLeave() !== true && (ride.kind.tank ? ride.fuel <= 0 : ride.kind.becalmed && ride.kind.becalmed(ride));

// ── The bare test plane (typed: `fly 200 600`) ─────────────────
/** Set off in the bare test plane from where you are, `v` metres a second, `alt` metres over the land. */
export function fly(v = 200, alt = 200) {
  const K = kinds.get('bare'); if (ride.on && ride.kind !== K) return false;
  if (!ride.on) { const m = K.make(); m.g.rotation.order = 'YXZ'; if (!begin(K, null, m)) return false; scene.add(m.g); player.y = topAt(player.x, player.z) + alt; }
  ride.v = v; ride.want = alt; return true;
}
export function flyOff() {
  if (!ride.on || !ride.kind.bare) return false;
  const p = landFrom(player.x, player.z) || player; scene.remove(ride.m.g); end();
  player.x = p.x; player.z = p.z; travel(p.x, p.z); player.y = groundAt(p.x, p.z); return true;
}
/** Set a machine down near you, its tank full, and get on it (typed: `ride bicycle`; tests). For a boat you are taken to the nearest shore of the sea, for the seaplane to the nearest open water. */
export function rideNow(kind) {
  const K = kinds.get(kind); if (!K || K.bare) return `There is: ${kindList().filter((k) => !k.bare).map((k) => k.id).join(', ')}.`;
  if (ride.on) { if (getOff() !== true) return 'You cannot get off here.'; player.slide = null; }
  if (!activity.free || player.mode) return 'Finish what you are doing first.'; if (K.home === 'worn') { const it = owns(kind) || addMachine(kind, player.x, player.z, player.rot, K.tank); if (K.tank) replace(it, { fuel: K.tank }); return getOn(owns(kind)) ? `On ${K.the}.` : 'Not now.'; }
  const by = K.home === 'water' && !K.flies ? seaShore(player.x, player.z) || player : player, p = K.home === 'water' ? berthFor(kind, by.x, by.z, by === player ? 4000 : 400) : groundFor(kind, player.x, player.z, 1, 60) || { x: player.x, z: player.z };
  if (!p) return 'No water near enough.'; if (K.home === 'water') { player.x = p.x; player.z = p.z; travel(p.x, p.z); }
  return getOn(addMachine(kind, p.x, p.z, p.rot === undefined ? player.rot : p.rot, K.tank)) ? `On ${K.the}.` : 'Not now.';
}
/**
 * What has been set down by hand about a spot, as circles on the ground: what you built, your tent, your machines (but the one you are on). (`obstacles` holds only what stands within some 150 m of you, and a machine
 * may be done while you are far away.)
 */
function things(x, z, far) {
  const out = [], add = (it, B) => { const c = Math.cos(it.rot || 0), n = Math.sin(it.rot || 0); for (const [a, b, r] of B) out.push({ x: it.x + c * a + n * b, z: it.z - n * a + c * b, r }); };
  for (const it of builtNear(x, z, far + 12)) { const B = builtKind(it.kind); if (B && !it.bare) add(it, B.blocks); }
  for (const it of list()) { const K = kinds.get(it.kind); if (K && !it.worn && !(ride.on && ride.it && ride.it.id === it.id) && Math.hypot(it.x - x, it.z - z) < far + 16) add(it, K.blocks); }
  if (store.camp && Math.hypot(store.camp.x - x, store.camp.z - z) < far + 5) add(store.camp, [[0, 0, 2.6]]); return out;
}
/** Is there level, open ground for `far` metres from a spot, one way, for what is `r` metres wide? */
export function openRun(x, z, rot, from, far, r, own = []) {
  const n = Math.sin(rot), c = Math.cos(rot), ahead = (o) => { const dx = o.x - x, dz = o.z - z, a = dx * n + dz * c; return a > 0 && a < far && Math.abs(dx * c - dz * n) < o.r + r + 0.4; }; let last = groundAt(x, z);
  for (let d = from; d <= far; d += 7) { const px = x + n * d, pz = z + c * d, h = groundAt(px, pz); if (!walkable(px, pz) || groveAt(px, pz) > 0.45 || Math.abs(h - last) > 1.6 || fenceAhead(px, pz, n, c, 7) !== null) return false; last = h; }
  return !obstacles.some(ahead) && !own.some(ahead);
}
/** Level ground for a machine to stand on, near a spot, clear of all that stands there: `{ x, z, rot }`, or null. What needs a run to lift off (`strip` metres) points along one, if there is one near; and it is in the open, if there is open country near (far from you no tree is known one by one). */
export function groundFor(kind, x, z, from = 3, far = 45) {
  const { strip } = kinds.get(kind), own = things(x, z, far); for (const [run, wood] of [...(strip ? [[strip, 0.4]] : []), [0, 0.4], [0, 1]]) { const p = placeFor(kind, x, z, from, far, run, wood, own); if (p) return p; } return null;
}
function placeFor(kind, x, z, from, far, strip, wood, own) {
  const K = kinds.get(kind), long = Math.max(...K.blocks.map(([, q, r]) => Math.abs(q) + r)), fits = (px, pz, rot) => { const c = Math.cos(rot), n = Math.sin(rot); let low = Infinity, high = -Infinity; for (const [bx, bz, r] of K.blocks) { const qx = px + c * bx + n * bz, qz = pz - n * bx + c * bz; if (!walkable(qx, qz) || Math.hypot(qx - x, qz - z) < from + r * 0.5 || offRails({ x: qx, z: qz }, r + 0.1, qx, qz) || obstacles.some((o) => Math.hypot(o.x - qx, o.z - qz) < o.r + r + 0.15) || own.some((o) => Math.hypot(o.x - qx, o.z - qz) < o.r + r + 0.4)) return false; const h = groundAt(qx, qz); low = Math.min(low, h); high = Math.max(high, h); } return high - low < 0.25 + long * 0.16; };
  for (let r = from + long * 0.7; r < far; r += 2) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (wood < 1 && groveAt(px, pz) > wood) continue; for (const turn of strip ? [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8] : [0, 0.8, -0.8, Math.PI / 2]) if (fits(px, pz, a + turn) && (!strip || openRun(px, pz, a + turn, long, strip, 1.4, own))) return { x: px, z: pz, rot: a + turn }; }
  return null;
}
// ── Where a boat lies ──────────────────────────────────────────
// Its stern to the shore, as near to it as it floats, and open water before it. From there it is a few steps through the shallows to dry land.
/** Is there open water for `far` metres from a spot, one way, as wide as a boat? */
const openWay = (x, z, a, far) => { const n = Math.sin(a), c = Math.cos(a); for (let d = far; d > 8; d -= 12) for (const q of [-5, 5]) if (waterAt(x + n * d + c * q, z + c * d - n * q, 12) === null) return false; return true; };
/** Does all of it float here, headed so, with nothing in its way? (`out`: how far out to its sides its floats are.) */
function floats(K, x, z, rot, own) {
  const n = Math.sin(rot), c = Math.cos(rot), B = K.blocks, E = B[B.length - 1], at = (a, b) => [x + c * a + n * b, z - n * a + c * b], wet = (a, b) => waterAt(...at(a, b), 5) !== null, free = (a, b, r) => { const [px, pz] = at(a, b), hit = (o) => Math.hypot(o.x - px, o.z - pz) < o.r + r + 0.3; return !obstacles.some(hit) && !own.some(hit); };
  return B.every(([a, b, r]) => wet(a + r, b) && wet(a - r, b) && free(a, b, r)) && wet(0, B[0][1] + B[0][2]) && wet(0, E[1] - E[2]) && (!K.out || [K.out, -K.out].every((a) => wet(a, 0) && free(a, 0, 0.4)));
}
/**
 * The nearest spot to one at which all of a hull floats, headed as it is if it can be, with water before it to go on; or null. (A way that was only reckoned, features/sleep.js, knows the coast but roughly: after six hours under sail
 * the boat stood in a beach, all its sail up, and could go neither on nor back. And the sea goes out from under a boat in the last weeks, on its tides.)
 */
export function afloatBy(x, z, rot = player.rot, K = ride.kind) {
  const own = things(x, z, 260), on = (px, pz, a) => floats(K, px, pz, a, own) && [9, 18].every((d) => waterAt(px + Math.sin(a) * d, pz + Math.cos(a) * d, 5) !== null);
  for (const turns of [[0], [0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]]) for (let r = 0; r <= 240; r += r < 40 ? 4 : 10) for (let k = 0; k < (r ? 16 : 1); k++) { const px = x + Math.sin(rot + k * Math.PI / 8) * r, pz = z + Math.cos(rot + k * Math.PI / 8) * r; if (waterAt(px, pz, 5) === null) continue; for (const t of turns) if (on(px, pz, rot + t)) return { x: px, z: pz, rot: rot + t }; }
  return null;
}
/** (A few times a second, for a hull on the water.) It lies dry: you push it off, and it floats. */
export function pushedOff(s, dt) {
  s.dryAt = (s.dryAt || 0) - dt; if (s.dryAt > 0) return; s.dryAt = 0.5; if (waterAt(player.x, player.z, 5) !== null) { s.dry = 0; return; }
  if ((s.dry = (s.dry || 0) + 1) < 3) return; s.dry = 0; const q = afloatBy(player.x, player.z); if (!q) return; boatTo(q.x, q.z, q.rot); toast('You push it off the sand, and it floats.', 3.5);
}
/** How far you wade, at most, from a hull to the shore; and out to one that you see lying there (over the corner of a bay, say). */
const WADE = 13, SWIM = 18;
/** The nearest place to stand off a hull that lies at (x, z), from any part of it; or null. */
export function ashore(K, x, z, rot, far = WADE) {
  const n = Math.sin(rot), c = Math.cos(rot), lv = waterAt(x, z) || 0, B = K.blocks, from = [B[B.length - 1], B[0], B[B.length >> 1]], beside = (px, pz) => B.every(([a, b, r]) => Math.hypot(x + c * a + n * b - px, z - n * a + c * b - pz) > r + 0.3);
  for (let r = 1.5; r <= far; r += r < 4 ? 0.6 : 1.1) for (const [a, b] of from) for (let k = 0; k < 14; k++) {
    const q = rot + k * Math.PI / 7, px = x + c * a + n * b + Math.sin(q) * r, pz = z - n * a + c * b + Math.cos(q) * r;
    if (walkable(px, pz) && beside(px, pz) && Math.abs(groundAt(px, pz) - lv) < 2.4 && !obstacles.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + 0.28)) return { x: px, z: pz };
  }
  return null;
}
/** Is dry land within a few steps of the hull you are in? (Looked for a few times a second only.) */
export function shoreNear(s) { if (!(Math.abs(s.t - s.lookedAt) < 0.4)) { s.lookedAt = s.t; s.shore = heightAt(player.x, player.z) > -9 && !!ashore(s.kind, player.x, player.z, player.rot); } return s.shore; }
const WAYS = 48;
/** Out from a spot every way, to each shore within `far` metres, the nearest first: `[how far, which way]`, where the water begins. */
function* shores(x, z, far) {
  const dry = Array(WAYS).fill(waterAt(x, z, 8) === null ? 0 : null);
  for (let d = 3; d < far; d += Math.max(3, d * 0.03)) for (let k = 0; k < WAYS; k++) {
    const a = k / WAYS * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a); if (waterAt(x + sx * d, z + sz * d, 8) === null) { dry[k] = d; continue; } if (dry[k] === null) continue;
    let lo = dry[k], hi = d; dry[k] = null; while (hi - lo > 0.3) { const m = (lo + hi) / 2; if (waterAt(x + sx * m, z + sz * m, 8) === null) lo = m; else hi = m; } yield [x + sx * hi, z + sz * hi, a];
  }
}
/** Would a boat lie at such a shore, headed where it can go on for `run` metres (0: wherever it floats)? `{ x, z, rot }`, or null. */
function lieBy(K, [x, z, a], run, own) {
  const back = K.blocks[K.blocks.length - 1], stern = back[2] - back[1] + 0.2;
  for (let i = 0; i < 9; i++) {
    const b = a + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 8, n = Math.sin(b), c = Math.cos(b); if (run && !openWay(x, z, b, run)) continue;
    for (let o = stern; o < stern + 5; o += 0.8) { const px = x + n * o, pz = z + c * o; if (!floats(K, px, pz, b, own)) continue; if (ashore(K, px, pz, b)) return { x: px, z: pz, rot: b }; break; }
  }
  return null;
}
/** From a berth by the sea, does a boat get out to open water, half a kilometre away and more? (`shut`: what is known by now to lie in bays with no way out.) */
function getsOut(b, shut) {
  const U = 14, key = (i, j) => i * 1e5 + j, I = Math.round((b.x + Math.sin(b.rot) * 22) / U), J = Math.round((b.z + Math.cos(b.rot) * 22) / U), seen = new Set([key(I, J)]), left = [[0, I, J]]; if (shut.has(key(I, J))) return false;
  while (left.length) {
    const [d, i, j] = left.pop(); if (d * U > 500) return true; // (the farthest first: on an open coast that is straight out)
    for (const [p, q] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const k = key(p, q); if (seen.has(k) || waterAt(p * U, q * U, 5) === null) continue; seen.add(k); left.push([Math.hypot(p - I, q - J), p, q]); } left.sort((m, n) => m[0] - n[0]);
  }
  for (const k of seen) shut.add(k); return false;
}
/** A place near a spot for a boat of a kind to lie: with room to sail on or to take off (`RUN` metres), if there is any; else a boat lies on what water there is, and what must take off, nowhere. `sea`: only where it gets out to the open sea: that is where a sailing boat belongs, for a lake has no way out. */
const RUN = 170;
export function berthFor(kind, x, z, far = 150, sea = !kinds.get(kind).flies) {
  const K = kinds.get(kind), seen = [], more = shores(x, z, far), own = things(x, z, Math.min(far, 400)), shut = new Set(), salt = (b) => [0, 40, 80].some((d) => seaAt(b.x + Math.sin(b.rot) * d, b.z + Math.cos(b.rot) * d) > 0.4) && getsOut(b, shut);
  const any = (run) => { for (let i = 0; ; i++) { if (i === seen.length) { const n = more.next(); if (n.done) return null; seen.push(n.value); } const [sx, sz, a] = seen[i]; if (sea && !(seaAt(sx + Math.sin(a) * 60, sz + Math.cos(a) * 60) > 0.05)) continue; const b = lieBy(K, seen[i], run, own); if (b && (!sea || salt(b))) return b; } };
  if (sea) { let near = false; for (let d = 0; d < far + 60 && !near; d += 30) for (let k = 0; k < 16 && !near; k++) near = seaAt(x + Math.sin(k * 0.393) * d, z + Math.cos(k * 0.393) * d) > 0.05; if (!near) return null; } // (inland it is soon told)
  return any(RUN) || (K.flies ? null : any(40) || (sea ? null : any(0)));
}
/** Dry spots by the sea round a place, the nearest first, by the planet's rough picture alone (core/lie.js). */
function* seaside(x, z) {
  if (seaAt(x, z) > 0.4) { for (const [px, pz] of coasts(x, z)) yield { x: px, z: pz }; return; }
  for (let r = 30; r < 42000; r *= 1.07) for (let k = 0; k < 48; k++) {
    const n = Math.sin(k * Math.PI / 24), c = Math.cos(k * Math.PI / 24); if (!maySea(x + n * r, z + c * r) || seaAt(x + n * r, z + c * r) < 0.4) continue;
    let d = r; while (d > 0 && seaAt(x + n * d, z + c * d) > 0.02) d -= 6; d = Math.max(0, d - 10); yield { x: x + n * d, z: z + c * d };
  }
}
let shore = null; // (what seaShore said last: `by`, where it was asked from; `at`, the spot; `sure`, that a boat can lie there)
const barred = []; // (spots by the sea with no place for a boat about them)
/**
 * The nearest dry spot by the sea where a sailing boat can lie, however far: `{ x, z, d }`, or null. For the mark of a goal (a workbench there makes the boat): asked again from about the same place it costs nothing. From far off it goes
 * by the rough picture (to ask the land itself, on a coast that nobody has seen, would hold up the picture for seconds); once you are near it looks closely, at one shore an asking, and if no boat can lie there the mark goes on to the next.
 */
export function seaShore(x, z) {
  const off = (p) => Math.hypot(p.x - x, p.z - z), told = () => shore && { x: shore.at.x, z: shore.at.z, d: off(shore.at) };
  if (shore && off(shore.by) < Math.max(200, off(shore.at) * 0.2) && (shore.sure || off(shore.at) > 400)) return told();
  let p = null, sure = false, close = false; for (const q of seaside(x, z)) {
    if (barred.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 110)) continue; if (close || off(q) > 400) { p = q; break; } close = true;
    const b = berthFor('sailboat', q.x, q.z); if (b) { p = ashore(kinds.get('sailboat'), b.x, b.z, b.rot) || q; sure = true; break; } barred.push(keep({ x: q.x, z: q.z }));
  }
  if (!p) return null; shore = { by: keep({ x, z }), at: keep({ x: p.x, z: p.z }), sure }; return told();
}

// (on your way through the shallows, at a wading pace: to the shore, or out to a boat to get on)
let wade = null;
/** How deep you go in, at most (m): up to the hips. (Up to the knees it looked, over deep water, as if one walked on it.) */
const DEEP_IN = 0.72;
function wadeTo(x, z, low, then = null) { wade = { x, z, low, then, t: 0, far: Math.hypot(x - player.x, z - player.z) + 5 }; wading(0); }
function wading(dt) {
  if (!wade) return; const w = wade, dx = w.x - player.x, dz = w.z - player.z, d = Math.hypot(dx, dz); w.t += dt; if (ride.on || player.mode || player.asleep || w.t > 9 || d > w.far) { wade = null; return; }
  if (d < 0.4) { wade = null; player.slide = null; if (w.then) w.then(); return; } const k = Math.min(1, 1.7 / d); player.slide = { x: player.x + dx * k, z: player.z + dz * k, minY: w.low, rescue: true };
}

// (what the round buttons of a touch screen show: 24 x 24, drawn in the button's colour)
const ICON = {
  on: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M12 14v6M10.200 11.200L4.500 9.500M13.800 11.200l5.700-1.700"/>', off: '<path d="M12 4v11M7.500 10.500L12 15l4.500-4.500M5 20h14"/>', worn: '<path d="M6 4h5v6.500l7 3V17H6z"/><circle cx="8.500" cy="19.700" r="1.400"/><circle cx="15.500" cy="19.700" r="1.400"/>',
  fill: '<path d="M12 3.500c3.500 4.500 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.500 5.500-10z"/>', hold: '<path d="M4 10h16v9H4zM4 10l2-5h12l2 5M10 13.500h4"/>', drift: '<path d="M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  slow: '<path d="M4 18a8.500 8.500 0 1 1 16 0M12 16.500L6.800 11.500"/>', cruise: '<path d="M4 18a8.500 8.500 0 1 1 16 0M12 16.500V9.500"/>', fast: '<path d="M4 18a8.500 8.500 0 1 1 16 0M12 16.500l5.200-5"/>',
};
let begun = false;
export function initRide() {
  if (begun) return; begun = true;
  if (coarsePointer) { // (what a key is held for elsewhere)
    const on = () => activity.is('ride') && ride.on, pace = (id, to, word) => registerAction({ id: 'ride-' + id, key: 'ride-' + id, keyLabel: '', score: () => 2000 - to, available: () => on() && ride.air && ride.kind.paces, label: () => (thumb.pace === to ? 'Cruise' : word), icon: () => (thumb.pace === to ? ICON.cruise : ICON[id]), run: () => { thumb.pace = thumb.pace === to ? 0 : to; } });
    pace('slow', -1, 'Slow down'); pace('fast', 1, 'Flat out');
    registerAction({ id: 'ride-tap', key: 'ride-tap', keyLabel: '', score: () => (ride.kind.tap.first ? 2000 : 900), available: () => on() && ride.kind.tap, label: () => ride.kind.tap.say, icon: () => ride.kind.tap.icon, run: () => { thumb.held = ride.kind.tap.secs; } });
  }
  registerAction({ id: 'ride-on', icon: () => ICON.on, key: 'KeyE', keyLabel: 'E', available: () => { const b = activity.free && !player.mode && !wade && beside(); return !!b && meant(b); }, label: () => { const b = beside(); return b ? (b.K.verb || 'Get on') + ' ' + b.K.the : ''; }, score: () => { const b = beside(); if (!b) return -9; if (left && left.id === b.it.id) return -1.5; const by = standsBy(); return by < Infinity && nearOf(b) < by ? 41 : 1.5 - Math.max(0, b.d) * 0.5; }, run: () => { const b = beside(); if (b) getOn(b.it); } });
  registerAction({ id: 'ride-off', icon: () => ICON.off, key: 'KeyE', keyLabel: 'E', available: () => activity.is('ride') && ride.on && !ride.doze && ride.t > 1.2 && canLeave() === true, label: () => ride.kind.off || 'Get off', score: () => 1000, small: () => Math.abs(ride.v) > 2.5, run: () => getOff() });
  window.addEventListener('keydown', (e) => { if (e.code !== 'KeyE' || e.defaultPrevented || e.repeat || !activity.is('ride') || !ride.on || busy() || ride.t < 0.5 || (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return; const ok = canLeave(); if (ok !== true) { refused = `${ok}.`; toast(refused, 2.4); } }); // (no button for what cannot be done: asked for all the same, it says why)
  registerAction({ id: 'ride-worn', icon: () => ICON.worn, key: 'KeyE', keyLabel: 'E', available: () => activity.free && !player.mode && wearable(), label: () => { const it = wearable(), K = it && kinds.get(it.kind); return K ? `${K.verb || 'Put on'} ${K.the}` : ''; }, light: true, score: () => (kinds.get((wearable() || {}).kind || '') || {}).fits ? -3.2 : -40, run: () => { const it = wearable(); if (it) getOn(it); } });
  registerAction({ id: 'ride-fill', icon: () => ICON.fill, key: 'KeyF', keyLabel: 'F', available: () => { const t = tankHere(); return t && t.fuel < t.K.tank * 0.97 && filling(t.it, t.K, t.fuel).length; }, label: () => { const t = tankHere(); return t ? `Fill it up (${costText(Object.fromEntries(filling(t.it, t.K, t.fuel)))})` : ''; }, score: () => -5, run: fillUp });
  registerAction({ id: 'ride-hold', icon: () => ICON.hold, key: 'KeyT', keyLabel: 'T', available: () => !!holdHere(), label: () => 'Open its hold', score: () => -6, run: () => { const it = holdHere(); if (it) openChest(boxOf(it)); } });
  registerAction({ id: 'ride-drift', icon: () => ICON.drift, key: 'KeyG', keyLabel: 'G', available: () => adrift() && !busy(), light: () => !!ride.kind.becalmed && !!ride.blows && ride.blows.speed > 3.6, label: () => `Let it drift ashore (${ashoreAt ? ashoreAt.words() : 'hours go by'})`, score: () => 50, run: driftAshore }); // (with wind to sail by it is there too, but nobody needs it)
  hooks.frame.push((dt, t) => { parked(dt, t); wading(dt); if (left && !player.slide) leftBy(dt); lookOut(dt); seekShore(); if (ride.on) { poseMate(dt); dial(ride); castAnew(); } hum(null, dt); });
  onCross(() => { for (const e of shown.values()) lay(e); });
  cameraWalls.push((x, y, z) => { for (const e of shown.values()) if (e.K.wall && !(ride.on && e.m === ride.m)) { const p = e.m.g.position; if (e.K.wall(x - p.x, y - p.y, z - p.z)) return true; } return false; });
  addHolds((x, z, r = HAND) => list().filter((it) => holding(it) && Math.hypot(where(it).x - x, where(it).z - z) <= r).map(boxOf));
  addShelter((x, z) => (ride.on && ride.kind.closed && Math.abs(x - player.x) + Math.abs(z - player.z) < 4 ? { wind: 1, warm: 14, bed: false, air: true } : null));
  onSave((s, leaving) => { if (ride.on && !(leaving && setDownFar(s)) && ride.safe) s.where = beginAt(ride.safe); });
  registerCommand('fly', 'fly 70|200|340 [height] | fly off: a bare test plane (A D turn, W S height)', (a) => {
    if (a[0] === 'off') return flyOff() ? 'Down.' : 'You are not flying.';
    const v = +a[0] || 200, alt = +a[1] || 200; return fly(clamp(v, 5, 470), clamp(alt, 5, 4000)) ? `Flying at ${v} m/s, ${alt} m over the land. "fly off" sets you down.` : 'Get off first.';
  });
  registerCommand('ride', 'ride <kind> | ride off: a machine, its tank full, and you on it (' + kindList().filter((k) => !k.bare).map((k) => k.id).join(', ') + ')', (a) => (a[0] === 'off' ? (getOff(true) ? 'You are off it.' : 'You are on nothing.') : rideNow((a[0] || '').toLowerCase())));
  registerCommand('fuel', 'fuel full | fuel empty: of the machine you are on, or stand by', (a) => { const t = ride.on ? { it: ride.it, K: ride.kind } : beside(); if (!t || !t.it || !t.K.tank) return 'Nothing here burns fuel.'; const f = a[0] === 'empty' ? 0 : t.K.tank; if (ride.on) ride.fuel = f; replaceRide(t.it, f); return `${t.K.name}: ${f} of ${t.K.tank}.`; });
}
/** What you wear and could put on here: skates wherever they go (a trail, a lake's path, ice), at every stand; the board goes anywhere, so it is offered once you have been going for a while. */
let wearT = 0, wearIt = null, going = 0;
function wearable() {
  const now = performance.now(); if (now - wearT < 250) return wearIt; going = player.move > 0.4 ? Math.min(6, going + 0.25) : Math.max(0, going - 0.1); wearT = now;
  const on = list().filter((it) => it.worn && kinds.get(it.kind)).sort((a, b) => kinds.get(b.kind).top - kinds.get(a.kind).top); return (wearIt = on.find((it) => (kinds.get(it.kind).fits ? kinds.get(it.kind).fits(player.x, player.z) : going > 1)) || null);
}
/** For tests: how the one you are on stands. */
export const rideView = () => ({ on: ride.on, kind: ride.on ? ride.kind.id : null, v: ride.v, vy: ride.vy, alt: ride.alt, air: ride.air, wet: ride.wet, fuel: ride.fuel, power: ride.power, pitch: ride.pitch, roll: ride.roll, friend: !!mate, parked: [...shown.values()].map((e) => ({ id: e.it.id, kind: e.it.kind, x: e.it.x, y: e.m.g.position.y, z: e.it.z })) });
