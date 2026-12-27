// You: walking, sitting, the pose blend, and getting safely off thawing ice.
import { scene } from '../core/render.js';
import { damp, turnTo } from '../core/math.js';
import { clock } from '../core/clock.js';
import { SPAWN, LAKE, rawHeight, groundAt, walkable, trailAt, onIce, nearestShore, ICE_Y } from '../core/shape.js';
import { onRebase } from '../core/fold.js';
import { seenBy } from '../core/footing.js';
import { timeU, windU } from '../core/materials.js';
import { seats, pushOut, hooks } from '../core/state.js';
import { makeKid, KIDS, moveAttachments } from './kid.js';
import { poseKid, STRIDE_RATE } from './kidpose.js';
import { poseMoves } from './movepose.js';
import { updateMoves, initMoves, mv } from './moves.js';
import { activity } from '../systems/activity.js';
import { pace } from '../systems/needs.js';
import { registerAction } from '../systems/actions.js';
import { camState, moveInput } from '../systems/input.js';
import { toast } from '../ui/hud.js';

export const player = {
  x: SPAWN.x, z: SPAWN.z, y: rawHeight(SPAWN.x, SPAWN.z), // (the bare land's height: to ask for its paths and places too takes seconds, as this file loads, and you may begin elsewhere)
  rot: Math.atan2(LAKE.x - SPAWN.x, LAKE.z - SPAWN.z),
  phase: 0, move: 0, seat: null, sitAmt: 0, seatTop: 0.44, slide: null,
  petting: null, petTimer: 0, petAmt: 0, heartT: 0,
  idleT: 0, turn: 0, lastRot: 0, t: 0,
};
seenBy(player);
export let hero = null;
/** Which way you want to go just now (a step of length one), if you do, and how much of it you get, 0 to 1 (features/wayround.js says what holds you up). */
export const push = { on: false, x: 0, z: 0, got: 1 };
// (the plane laid anew behind a closed picture: you are where you were, by other numbers)
onRebase((dx, dz) => { for (const p of [player, player.slide, player.seat, hero && hero.root.position]) if (p) { p.x += dx; p.z += dz; } });
const stepListeners = new Set();
/** Called with (foot 0|1, x, z) each time a foot lands. */
export const onStep = (fn) => stepListeners.add(fn);

export function buildPlayer() {
  hero = makeKid(KIDS.boy);
  scene.add(hero.root);
  registerSeatActions();
  initMoves(player);
}
/** Change your clothes: another rig takes over, carrying anything held or worn. */
export function setHeroRig(k) {
  if (!hero || k === hero) return;
  moveAttachments(hero, k);
  k.root.position.copy(hero.root.position); k.root.rotation.copy(hero.root.rotation); k.root.visible = hero.root.visible;
  scene.remove(hero.root); scene.add(k.root);
  hero = k;
  poseHero(0); // (posed at once, so it is never drawn standing stiff for a frame)
}

// ── Sitting ────────────────────────────────────────────────────
const SIT_RANGE = 1.9;
export function sitDown(seat) {
  if (!activity.enter('sit')) return false;
  player.seat = seat;
  player.seatTop = seat.top;
  player.slide = null;
  return true;
}
export function standUp() {
  const seat = player.seat;
  if (!seat || (seat.locked && seat.locked())) return;
  player.seat = null;
  activity.leave('sit');
  const tx = seat.standTo ? seat.standTo.x : seat.x + Math.sin(seat.rot) * seat.standOff;
  const tz = seat.standTo ? seat.standTo.z : seat.z + Math.cos(seat.rot) * seat.standOff;
  if (walkable(tx, tz)) player.slide = { x: tx, z: tz, minY: seat.slideMinY !== undefined ? seat.slideMinY : -99 };
}
const nearestSeat = () => {
  let best = null, bd = SIT_RANGE;
  for (const s of seats) {
    const d = Math.hypot(s.x - player.x, s.z - player.z);
    if (d < bd) { bd = d; best = s; }
  }
  return best && { seat: best, d: bd };
};
function registerSeatActions() {
  registerAction({
    id: 'stand', key: 'KeyE', keyLabel: 'E',
    available: () => activity.is('sit') && player.seat,
    label: () => 'Stand up', score: () => 1000, run: standUp,
  });
  registerAction({
    id: 'sit', key: 'KeyE', keyLabel: 'E',
    available: () => activity.free && nearestSeat(),
    label: () => `Sit on the ${nearestSeat().seat.name}`,
    score: () => -nearestSeat().d,
    run: () => { const n = nearestSeat(); if (n) sitDown(n.seat); },
  });
}

// ── Each frame ─────────────────────────────────────────────────
let wasOnIce = false;
let rescued = false;
export function updatePlayer(dt, petting) {
  const input = moveInput();
  // on a journey (features/journey.js), it carries you; false once it has ended
  if (player.ride && player.ride(dt, input)) { poseHero(dt); return; }
  const locked = activity.locksMovement();
  const mag = locked ? 0 : input.mag;
  const speed = (input.running ? 5.4 : 2.7) * mag * clock.walk * pace(); // (clock.walk: the `speed` debug command; pace: slower when you are hungry, tired or cold)
  const yaw = camState.yaw;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const dx = fx * input.iz + rx * input.ix, dz = fz * input.iz + rz * input.ix;

  push.on = false;
  if (player.seat && mag > 0.3 && player.sitAmt > 0.6) standUp();

  if (player.seat) {
    const seat = player.seat;
    const hx = seat.x - Math.sin(seat.rot) * 0.1, hz = seat.z - Math.cos(seat.rot) * 0.1;
    player.x = damp(player.x, hx, 8, dt);
    player.z = damp(player.z, hz, 8, dt);
    player.y = damp(player.y, seat.baseY, 12, dt);
    player.rot = turnTo(player.rot, seat.rot, dt * 6);
    player.move = damp(player.move, 0, 8, dt);
    player.sitAmt = damp(player.sitAmt, 1, 5, dt);
    poseHero(dt);
    return;
  }
  player.sitAmt = damp(player.sitAmt, 0, 7, dt);
  if (player.petting && petting(dt, input.mag)) { poseHero(dt); return; }
  player.petAmt = damp(player.petAmt, 0, 6, dt);

  // off the ground (jumping, falling, climbing, sliding, gliding: characters/moves.js), or about to be
  if (updateMoves(player, dt, { dx, dz, mag, speed, ix: locked ? 0 : input.ix, iz: locked ? 0 : input.iz })) { poseHero(dt); return; }

  // Standing somewhere you can't (the ice just thawed under you): head for the nearest shore.
  const canStand = walkable(player.x, player.z);
  if (canStand) wasOnIce = onIce(player.x, player.z);
  if (!canStand && !player.slide) {
    const p = nearestShore(player.x, player.z);
    player.slide = { x: p.x, z: p.z, minY: ICE_Y, rescue: true };
    if (!rescued && wasOnIce) { toast('The ice is thawing. You hurry back to the shore.'); rescued = true; }
  }
  if (player.slide) {
    if (player.slide.walk) { const go = Math.min(1, (3.2 * dt) / (Math.hypot(player.slide.x - player.x, player.slide.z - player.z) || 1)); player.x += (player.slide.x - player.x) * go; player.z += (player.slide.z - player.z) * go; } // (a few steps to a thing, on your feet)
    else { const k = player.slide.rescue ? 2.2 : 10; player.x = damp(player.x, player.slide.x, k, dt); player.z = damp(player.z, player.slide.z, k, dt); }
    if (player.slide.rescue) { player.move = 2.7; player.rot = turnTo(player.rot, Math.atan2(player.slide.x - player.x, player.slide.z - player.z), dt * 9); }
    const left = Math.hypot(player.slide.x - player.x, player.slide.z - player.z);
    if ((!player.slide.rescue && mag > 0.05) || left < 0.05) { player.slide = null; rescued = false; }
  }

  // on a frozen lake you skate: you gather speed, and glide on when you let go
  const skating = !player.slide && onIce(player.x, player.z);
  player.skating = skating;
  if (skating) {
    const k = mag > 0.05 ? 1.4 : 0.35; // (pushing off, or gliding)
    player.vx = damp(player.vx || 0, mag > 0.05 ? dx * speed * 1.4 : 0, k, dt);
    player.vz = damp(player.vz || 0, mag > 0.05 ? dz * speed * 1.4 : 0, k, dt);
    const v = Math.hypot(player.vx, player.vz), nx = player.x + player.vx * dt, nz = player.z + player.vz * dt;
    if (walkable(nx, player.z)) player.x = nx; else player.vx *= -0.3;
    if (walkable(player.x, nz)) player.z = nz; else player.vz *= -0.3;
    if (v > 0.2) player.rot = turnTo(player.rot, Math.atan2(player.vx, player.vz), dt * 5);
    player.move = damp(player.move, Math.min(v, 4), 6, dt);
    const floor0 = player.slide ? player.slide.minY : -99;
    player.y = damp(player.y, Math.max(groundAt(player.x, player.z), ICE_Y, floor0), 14, dt);
    poseHero(dt);
    return;
  }
  player.vx = 0; player.vz = 0;
  if (mag > 0.05 && !(player.slide && player.slide.rescue)) {
    const x0 = player.x, z0 = player.z; goAlong(dx, dz, speed * dt);
    const p = { x: player.x, z: player.z };
    pushOut(p, 0.3);
    if (walkable(p.x, p.z)) { player.x = p.x; player.z = p.z; }
    const ox = player.x - x0, oz = player.z - z0; if (dt > 0) got = Math.min(1, (Math.hypot(ox, oz) / (speed * dt)) * 1.1); // (how much of what you want to go you do: against water, a steep face or a trunk the legs do not run on)
    player.rot = turnTo(player.rot, got > 0.3 ? Math.atan2(ox, oz) : Math.atan2(dx, dz), dt * 9);
    const d = Math.hypot(dx, dz) || 1; push.on = true; push.x = dx / d; push.z = dz / d; push.got = got;
  }
  if (!(player.slide && player.slide.rescue)) player.move = damp(player.move, mag > 0.05 ? speed * got : player.slide && player.slide.walk ? 2.6 : 0, 8, dt);
  const floor = player.slide ? player.slide.minY : -99;
  // (the height follows the ground: closely over a slope, whatever the speed, so you neither sink into a hill climbing it nor float
  // over it going down (at the `speed` command's 10 a fixed rate fell 0.8 m behind up a slope and 0.5 m above one going down);
  // smoothly only over a real step, a ledge or the edge of a jetty, so that is not a jerk)
  const gy = Math.max(groundAt(player.x, player.z), onIce(player.x, player.z) ? ICE_Y : -99, floor);
  // (a slope, not a step, is ground that changed no more than walking up or down a slope can change it, for how far you went this frame)
  const went = Math.hypot(player.x - (player.lastGX ?? player.x), player.z - (player.lastGZ ?? player.z));
  const was = player.lastGY ?? gy, rose = Math.abs(gy - was) - 0.05, slope = rose <= went * 1.3 || (rose <= went * 2.1 && trailAt(player.x, player.z) >= 0.5); // (just over the steepest you can walk, on the open land and on a path: MAX_SLOPE and PATH_SLOPE, core/shape.js)
  // (and you stood on it a frame ago. Asked of the ground come to, the slope itself counted: in one slow frame at a high speed that was over the 0.6 m, and you
  // floated 0.4 m above a hill for the first strides down it)
  const stood = Math.abs(player.y - was) < 0.6;
  player.lastGX = player.x; player.lastGZ = player.z; player.lastGY = gy;
  const eased = damp(player.y, gy, 14 * Math.max(1, player.move / 5.4), dt);
  player.y = slope && stood ? Math.min(Math.max(eased, gy - 0.03), gy + 0.03) : Math.max(eased, gy - 0.03);
  poseHero(dt);
}

/** `d` metres on toward (dx, dz). Where the land ends there (water, a steep face), along its edge, the slower the more that leads aside; straight against it you stand. */
function goAlong(dx, dz, d) {
  if (walkable(player.x + dx * d, player.z + dz * d)) { player.x += dx * d; player.z += dz * d; return; }
  for (const a of ASIDE) for (const s of [side, -side]) {
    const c = Math.cos(a), n = Math.sin(a) * s, x = player.x + (dx * c + dz * n) * d * c, z = player.z + (dz * c - dx * n) * d * c;
    if (walkable(x, z)) { player.x = x; player.z = z; side = s; return; }
  }
}
const ASIDE = [0.3, 0.6, 0.9, 1.2]; let side = 1, got = 1; // (which way round you went last; how much of the way you got)

export function poseHero(dt) {
  const sa = player.sitAmt;
  const stride = Math.min(1, player.move / 2.7) * (1 - sa);
  const prevPhase = player.phase;
  player.phase += dt * player.move * STRIDE_RATE;
  // a foot lands each half cycle
  if (stride > 0.3 && Math.floor(player.phase / Math.PI) !== Math.floor(prevPhase / Math.PI)) {
    const foot = Math.floor(player.phase / Math.PI) % 2;
    stepListeners.forEach((fn) => fn(foot, player.x, player.z));
  }
  // how fast you are turning (for leaning into it), and how long you have stood still
  let dr = player.rot - player.lastRot; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
  player.turn = damp(player.turn, dt > 0 ? dr / dt : 0, 8, dt); player.lastRot = player.rot;
  player.idleT = player.move < 0.15 && activity.free ? player.idleT + dt : 0;
  player.t = timeU.value;
  poseKid(hero, player, dt);
  poseMoves(hero, mv, player.t);
  // the face: content by default, beaming while petting
  hero.face.set(player.petAmt > 0.5 ? 'happy' : player.lieAmt > 0.5 ? 'sleepy' : 'calm');
  for (const h of hooks.pose) h(dt);
  hero.root.position.set(player.x + mv.ox, player.y + mv.oy, player.z + mv.oz);
  hero.root.rotation.y = player.rot;
  hero.root.updateMatrixWorld(true);
  hero.face.update(dt, timeU.value);
  hero.sway(dt, timeU.value, Math.min(1.5, windU.value));
}
