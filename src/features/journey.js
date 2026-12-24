// Journeys: to a waystone or a harbour (asleep or not), home or your camp, not at once but along the trails, skating at
// speed, the camera filming it (the owner, 2026-12-03: "instead of teleporting player can now go through walkable path
// with cinematic camera movement not by walking but with skate or other mode with good speed. teleport will also be an
// option"; then "also give actions and animations"; then, after trying it, "i wanted for all", "camera movement need
// more rework", "there is no skate and skate pose and animation", "it skipped trails many times"). The owner chose:
// skating on the ground, at a real speed (CRUISE) and skippable; you watch, and any move key stops you where you are;
// the camera smooth, with few cuts.
//
// The way: core/shape.js journeyWay, along the trails, found over a few frames before you set off. If there is none,
// you travel there at once as before (or, to a place you could not travel to, you are told so).
// On the way, skates or a skateboard with a thruster, as the forces have it (the owner, 2026-12-04: "no more walking,
// it will be more on physics when to use skate and when to use board"): on skates you push; where your pushing could not
// hold a fair speed (a steep climb, sand, snow) the board comes, its jet carrying you, hovering over sand and snow; where
// the going lets you skate well again, or runs downhill, back on the skates. The board is not carried: it spins into
// being under you in a hop and goes the same way. Stairs you hop, a step or two or more at a time. On skates a tuck and a
// carve; on the board a carve, a manual across a bridge, off a crest a boost into a big air; jumps, spins, grabs and
// kickflips now and then (Space and R too); a slalom through a wood; a wave to the places you pass, and moments of your
// own (a stop to think, a breather looking out at the view, pointing at a lake, a stretch, a wobble after a hard
// landing); a cheer when you arrive. The camera is a film's, and never cuts: a rig about you that eases from one framing
// to the next, far and wide where the land opens, high over the trees in a wood or by a mountainside, choosing the side
// with the finer view (C asks for the next). T arrives at once; X or a move key stops.
import * as THREE from 'three';
import { reduceMotion } from '../core/env.js';
import { damp, clamp, lerp, turnTo } from '../core/math.js';
import { journeyWay, groundAt, walkable, landNear, riverNear, height, lakesNear, seaAt, groveAt, biomesAt, snowOf, snowCold, coldAt, moistAt, crossingAt } from '../core/shape.js';
import { std } from '../core/materials.js';
import { solar, sunDir } from '../systems/time.js';
import { hooks } from '../core/state.js';
import { camera, scene } from '../core/render.js';
import { player, hero } from '../characters/player.js';
import { gesture, armTo } from '../characters/kidpose.js';
import { KID_DIMS } from '../characters/kid.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { camState } from '../systems/input.js';
import { toast, togglePanel } from '../ui/hud.js';
import { treeSpots } from '../world/vegetation.js';
import { travelToPoint, chime } from './waypoints.js';

/** Cruising speed (m/s), how fast it gathers and sheds speed (m/s²), and how slow the sharpest bend takes it. */
export const CRUISE = 20;
const BRAKE = 9, GRIP = 14, PLAN_MS = 8, END_SHORT = 0.3; // (GRIP: how hard a bend may push you sideways, m/s²)

const J = { plan: null, on: false, to: null, pts: null, cum: null, len: 0, s: 0, v: 0, t: 0, armed: false, heading: 0, base: 0, turn: 0,
  trick: null, nextTrick: 8, waved: new Set(), wave: 0, push: 0, tuck: 0, phase: 0, gear: 'skates', gearT: 0, swap: null, weave: 0, side: 0, lat: 0, rest: 0, land: 0, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, cam: new THREE.Vector3(), look: new THREE.Vector3(), seed: 1 };
let bring = () => {}, lastEnd = null;
const rand = () => { J.seed = (J.seed * 16807) % 2147483647; return J.seed / 2147483647; };

// ── the way ──
/** The point `s` metres along the way. */
function pointAt(s) {
  const c = J.cum, P = J.pts, n = P.length;
  if (s <= 0) return { x: P[0][0], z: P[0][1] };
  if (s >= c[n - 1]) return { x: P[n - 1][0], z: P[n - 1][1] };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const u = (s - c[lo]) / Math.max(1e-6, c[hi] - c[lo]);
  return { x: P[lo][0] + (P[hi][0] - P[lo][0]) * u, z: P[lo][1] + (P[hi][1] - P[lo][1]) * u };
}
/** Which way the way runs at `s` (as player.rot: 0 toward +z), over `ahead` metres. */
function headingAt(s, ahead = 6) {
  const a = pointAt(s - ahead * 0.3), b = pointAt(s + ahead);
  return Math.atan2(b.x - a.x, b.z - a.z);
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ── setting off, and ending ──
/** Set off for a place (`p` from features/waypoints.js travelPoints). False if you cannot now. */
export function startJourney(p) {
  if (!p || J.plan || J.on) return false;
  if (!activity.free || player.mode || player.seat) { toast('Finish what you are doing first.', 2.5); return false; }
  togglePanel('mapPanel', false);
  J.plan = { it: journeyWay(player.x, player.z, p), p, t0: performance.now() };
  toast(`Finding the way to ${p.name}…`, 2);
  return true;
}
function begin(p, w) {
  if (!w || w.pts.length < 2 || !activity.enter('journey')) {
    // (a place you can travel to: at once, as before; one you have not woken or been to: not at all)
    if (p.asleep) toast(`No way along the paths to ${p.name} from here.`, 3.5);
    else { toast(`No way over the land to ${p.name}: you travel there at once.`, 3.5); travelToPoint(p); }
    return;
  }
  const cum = [0];
  for (let i = 1; i < w.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1]));
  Object.assign(J, { on: true, to: p, pts: w.pts, cum, len: Math.max(1, cum[cum.length - 1] - (p.kind === 'waystone' ? END_SHORT : 0)), passes: w.passes || [], s: 0, v: 0, t: 0, armed: false, trick: null, nextTrick: 9, wave: 0, push: 1, tuck: 0, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, quick: false, slow: false, lost: 0, gear: 'skates', gearT: 0, swap: null, weave: 0, side: 0, lat: 0, land: 0, arrive: undefined, restDone: undefined, afterRest: false, moment: null, hop: null, calm: 0, weak: 0, strong: 0, hold: 0, low: undefined, lowAt: 0, lookAt: null, face: undefined, thrust: 0, hover: 0, surface: 'ground', surfT: 0, manual: false, wasManual: false, seed: (Math.round(Math.abs(p.x * 7 + p.z * 13)) % 2147483646) + 1 });
  J.waved = new Set(); J.done = { jump: 0, spin: 0, wave: 0, grab: 0, air360: 0, kickflip: 0, boost360: 0, boostgrab: 0, swap: 0, board: 0, hops: 0, maxHop: 0, manual: 0, think: 0, look: 0, point: 0, stretch: 0, wobble: 0, cheer: 0 }; J.shots = new Set(['behind']);
  baseFov = camera.fov; letterbox(true);
  C0.copy(camera.position); camera.getWorldDirection(L0); L0.multiplyScalar(10).add(C0); J.look.copy(L0); J.ease = 0; J.px = undefined; AN.on = false; // (the camera eases from where it was)
  Object.assign(want, FRAMINGS.behind); Object.assign(rig, FRAMINGS.behind, { yaw: headingAt(0) });
  J.base = J.heading = headingAt(0); player.rot = J.base; J.gy = undefined;
  player.ride = ride; player.slide = null;
  document.body.classList.add('journeying');
  showBoard(true);
  J.surface = surfaceAt(player.x, player.z); J.wheelK = 0; J.boardK = 0;
  J.gear = skateHold(Math.max(gradeAt(0, 8), gradeAt(6, 8)), J.surface) < TO_BOARD ? 'board' : 'skates'; J.swap = { to: J.gear, t: 0 };
  const km = J.len / 1000;
  toast(`Skating to ${p.name}: ${km < 1 ? Math.round(J.len) + ' m' : km.toFixed(1) + ' km'} along the paths. T to arrive now, X or a move key to stop.`, 5);
}
/** End the journey: arrived, stopped where you are, or (`skip`) carried the rest of the way at once. */
function end(how) {
  if (!J.on) return;
  const p = J.to;
  J.on = false; player.ride = null;
  document.body.classList.remove('journeying');
  letterbox(false);
  activity.leave('journey');
  if (!walkable(player.x, player.z)) { const q = landNear(player.x, player.z); player.x = q.x; player.z = q.z; }
  player.y = groundAt(player.x, player.z); player.move = 0; player.vx = player.vz = 0;
  player.rot = wrapA(J.base);
  // the usual camera takes over, from the side the film's camera was on, eased into its place (no cut: the owner, "no more cuts")
  camState.yaw = Math.atan2(camera.position.x - player.x, camera.position.z - player.z);
  if (how === 'skip' || reduceMotion) { camera.fov = baseFov; camera.updateProjectionMatrix(); J.hand = 1; }
  else { J.hand = 0; HC.copy(camera.position); HL.copy(J.look); HF = camera.fov; }
  showBoard(false); skates(0);
  lastEnd = { how, at: Math.round(J.s), of: Math.round(J.len) };
  if (how === 'skip') { travelToPoint(p); return; }
  bring(player.x, player.z);
  if (how === 'arrived') { chime(523); toast(p.kind === 'home' ? `${p.name} · home` : `You have skated to ${p.name}.`, 3.5); }
  else toast('You stop here.', 2);
}

// ── each frame, carried along (characters/player.js calls this in place of walking) ──
// Skates or the board, as the going has it, by the forces (the owner, 2026-12-04: "no more walking, it will be more on
// physics when to use skate and when to use board ... Player can apply force which may not be enough to get require
// speed then he will switch to board. enough speed or slope, switch to skate"). On skates you push, with a force that
// falls off as you go faster; against you, the slope, the ground's drag (a little on a trail, much in snow, more in sand)
// and the air. Looking ahead, the speed your pushing could hold there is worked out: too slow (a steep climb, sand, snow),
// and out comes the board, its jet carrying you; once the going would let you skate well again (or it runs downhill),
// back on the skates. On stairs, on skates or the board, you hop them, one step or two or more at a time ("while using
// skate or board on stairs, player will jump step by step"). And now and then you stop to think, point at what you see,
// stretch, or wobble after a hard landing ("add more personality to character, i liked when character stopped and think").
const G = 9.8, AIR = 0.0016;
const PUSH = { a: 3.2, v: 26 }, THRUST = { a: 3.8, v: 24 }, CRUISE_PUSH = 21, CRUISE_JET = 17;
const DRAG = { ground: 0.02, snow: 0.22, sand: 0.4 }, HOVER_DRAG = 0.012;
const TO_BOARD = 9, TO_SKATES = 12, STAIRS = 0.2, RISER = 0.3, STAIR_V = 9;
/** The rise of the ground along the way, from `s` over `d` metres (signed: up is +). */
function gradeAt(s, d = 5) {
  const a = pointAt(s), b = pointAt(s + d);
  return (height(b.x, b.z) - height(a.x, a.z)) / d;
}
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** What the ground is: sand (the desert, a beach), snow, or ground. */
function surfaceAt(x, z) {
  const h = height(x, z), B = biomesAt(x, z, h);
  if (Math.max(B.desert * (1 - smoothstep(170, 280, h)), B.beach) > 0.5) return 'sand';
  if (snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))) > 0.5) return 'snow';
  return 'ground';
}
/** The speed pushing on skates could hold on this grade and ground: where the push, falling off with speed, meets what holds you back. */
function skateHold(grade, surface) {
  const f = (v) => PUSH.a * Math.max(0, 1 - v / PUSH.v) - (G * grade + DRAG[surface] * G + AIR * v * v);
  if (f(0) <= 0) return 0;
  let lo = 0, hi = 40;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
  return lo;
}
/** Are there stairs at `s` (world/trailstones.js lays them where a trail is steep, and not on sand or snow)? */
const stairsAt = (s) => Math.abs(gradeAt(s - 1, 4)) > STAIRS && J.surface === 'ground';
function setGear(g) {
  if (g === J.gear) return;
  J.gear = g; J.gearT = 0; J.swap = { to: g, t: 0 }; J.done.swap++;
  if (g === 'board') J.done.board++;
}
function ride(dt, input) {
  if (!J.on) return false;
  if (input.mag < 0.05) J.armed = true; // (keys held as you set off do not stop you: only one pressed after)
  else if (J.armed) { end('stopped'); return false; }
  J.t += dt; J.gearT += dt; J.calm += dt;
  const left = J.len - J.s;
  if (J.arrive !== undefined) { J.arrive += dt; J.v = 0; player.move = 0; gear(dt); if (J.arrive > 1.4) { end('arrived'); return false; } return true; }
  // a moment of your own: stopped (a breather, a think) you stand; pointing or stretching you ride on
  if (J.moment && J.moment.stop) { J.moment.t += dt; J.v = damp(J.v, 0, 5, dt); player.move = 0; gear(dt); if (J.moment.t >= J.moment.dur) { J.restDone = J.s; J.moment = null; } return true; }
  // the ground: what it is, looked at now and then; and the gear the going ahead calls for
  J.surfT = (J.surfT || 0) - dt;
  if (J.surfT <= 0) {
    J.surfT = 0.25;
    J.surface = surfaceAt(player.x, player.z);
    const ahead = Math.max(gradeAt(J.s, 8), gradeAt(J.s + 6, 8)), hold = skateHold(ahead, surfaceAt(pointAt(J.s + 8).x, pointAt(J.s + 8).z));
    J.hold = hold;
    if (J.gear === 'skates' && hold < TO_BOARD && J.v < TO_BOARD + 3) J.weak = (J.weak || 0) + 0.25; else J.weak = 0;
    if (J.gear === 'board' && (hold > TO_SKATES || (ahead < -0.04 && J.surface === 'ground'))) J.strong = (J.strong || 0) + 0.25; else J.strong = 0;
    if (J.weak >= 0.5 && !J.hop) setGear('board');
    if (J.strong >= 1.5 && !J.hop && J.surface === 'ground') setGear('skates');
  }
  if (J.swap) { J.swap.t += dt; if (J.swap.t > 0.55) J.swap = null; }
  const slope = gradeAt(J.s, 6), onBoard = J.gear === 'board', drag = onBoard ? (J.surface === 'ground' ? DRAG.ground : HOVER_DRAG) : DRAG[J.surface];
  // the forces: your push or the jet, against the slope, the ground's drag and the air
  const cruise = onBoard ? CRUISE_JET : CRUISE_PUSH, pushing = J.v < cruise - 0.3;
  const drive = !pushing ? 0 : onBoard ? THRUST.a * Math.max(0, 1 - J.v / THRUST.v) : PUSH.a * Math.max(0, 1 - J.v / PUSH.v);
  let a = drive - G * slope - drag * G - AIR * J.v * J.v;
  // and the limits: no faster round a bend than the grip allows; not too fast down the stairs; slowing to arrive
  let bend = 0; for (let k = 0; k < 4; k++) bend = Math.max(bend, Math.abs(wrapA(headingAt(J.s + (k + 1) * 6, 3) - headingAt(J.s + k * 6, 3))) / 6);
  let cap = Math.min(26, Math.sqrt(GRIP / Math.max(bend, 1e-4)), Math.sqrt(2 * BRAKE * Math.max(0, left)) + 0.3);
  if (J.hop || stairsAt(J.s + 2)) cap = Math.min(cap, STAIR_V);
  J.braking = J.v > cap + 0.5;
  if (J.braking) a = Math.min(a, -BRAKE);
  const least = left < 3 ? 0 : onBoard && !J.swap ? 4 : 2.5; // (never slower than a roll, but to a stop at the end)
  J.v = clamp(J.v + a * dt, Math.min(least, cap), Math.max(cap, least));
  J.push = damp(J.push, !onBoard && pushing && !J.hop ? 1 : 0.15, 3, dt);
  J.tuck = damp(J.tuck, slope < -0.05 && J.v > 18 && !J.hop ? 1 : 0, 3, dt);
  J.phase += dt * (2.2 + J.v * 0.08) * J.push;
  const boost = J.trick && J.trick.boost ? Math.sin(Math.PI * clamp(J.trick.t / J.trick.dur, 0, 1)) : 0;
  J.thrust = damp(J.thrust || 0, onBoard ? Math.max(boost * 1.8, pushing ? 1 : 0.35) : 0, 6, dt);
  J.hover = damp(J.hover || 0, onBoard && J.surface !== 'ground' ? 1 : 0, 3, dt);
  J.s = Math.min(J.len, J.s + J.v * dt);
  // stairs: hops, one, two or more steps at a time by your speed, landing on a step
  if (!J.hop && stairsAt(J.s + 0.5) && !J.trick && !J.swap) {
    const g = gradeAt(J.s, 4), tread = RISER / Math.max(Math.abs(g), 0.05), n = clamp(Math.round(J.v / (g > 0 ? 3 : 2.6)), 1, g > 0 ? 3 : 4);
    const L = Math.min(n * tread, Math.max(1, left - 2)), p0 = pointAt(J.s), p1 = pointAt(J.s + L);
    J.hop = { s0: J.s, L, n, t: 0, dur: clamp(L / Math.max(J.v, 3), 0.3, 0.75), y0: groundAt(p0.x, p0.z), y1: groundAt(p1.x, p1.z), h: 0.22 + 0.09 * n + Math.max(0, groundAt(p1.x, p1.z) - groundAt(p0.x, p0.z)) * 0.35 };
    J.done.hops++; if (n > J.done.maxHop) J.done.maxHop = n;
  }
  if (J.hop) { J.hop.t += dt; J.s = Math.min(J.len, J.hop.s0 + J.hop.L * clamp(J.hop.t / J.hop.dur, 0, 1)); if (J.hop.t >= J.hop.dur) { J.land = 0.22; if (J.hop.n >= 3 && rand() < 0.5) moment('wobble'); J.hop = null; } }
  // a slalom on a straight through a wood: a weave within the trail's width
  const trees = J.v > 12 && bend < 0.02 && !J.hop ? woodsNear() : 0;
  J.weave = damp(J.weave, trees >= 3 ? 1 : 0, 1.5, dt);
  const p = pointAt(J.s), hd = headingAt(J.s, 6), nx = Math.cos(hd), nz = -Math.sin(hd);
  J.side = damp(J.side, J.weave * Math.sin(J.t * 2.1) * 0.75, 5, dt);
  player.x = p.x + nx * J.side; player.z = p.z + nz * J.side;
  // which way: the way's own, eased (and the weave's); on the board across it, front foot forward
  const was = J.base;
  J.base = turnTo(J.base, hd + (J.weave ? Math.cos(J.t * 2.1) * 0.25 * J.weave : 0), dt * 6);
  J.turn = damp(J.turn, dt > 0 ? wrapA(J.base - was) / dt : 0, 6, dt);
  J.lat = J.v * J.v * bend;
  // (the camera's, steadier: the way's broad run, over more of it the farther the camera stands, so a zigzag up a
  // mountainside does not swing a far camera from side to side)
  J.heading = wrapA(J.heading + wrapA(headingAt(J.s, clamp(rig.d * 1.6, 14, 60)) - J.heading) * Math.min(1, dt * 2));
  tricks(dt, slope);
  moments(dt, slope, left);
  const T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, spin = T && T.spin ? u * u * (3 - 2 * u) * Math.PI * 2 * T.spin : 0;
  const stance = onBoard && J.boardK > 0.5 ? -Math.PI / 2 : 0;
  J.face = J.face === undefined ? J.base + stance : J.face + wrapA(J.base + stance - J.face) * Math.min(1, dt * 8);
  player.rot = J.face + spin;
  // how high you stand: on the skates' wheels or the board's deck (higher hovering); in a hop, its arc from step to step
  const here = groundAt(player.x, player.z), hop = T && T.h ? 4 * T.h * u * (1 - u) : 0;
  const swapHop = J.swap ? Math.sin(Math.PI * clamp(J.swap.t / 0.55, 0, 1)) * 0.4 : 0;
  const up = onBoard ? (BOARD_UP * BS + 0.02) * J.boardK + LIFT * (1 - J.boardK) + HOVER * J.hover + Math.sin(J.t * 3.1) * 0.025 * J.hover : LIFT * J.wheelK + (BOARD_UP * BS + 0.02) * J.boardK;
  if (J.hop) {
    const hu = clamp(J.hop.t / J.hop.dur, 0, 1);
    J.gy = J.hop.y0 + (J.hop.y1 - J.hop.y0) * hu + up;
    player.y = J.gy + 4 * J.hop.h * hu * (1 - hu);
  } else {
    J.gy = J.gy === undefined || Math.abs(J.gy - here - up) > 0.4 ? here + up : damp(J.gy, here + up, 30, dt);
    player.y = J.gy + hop + swapHop;
  }
  J.land = Math.max(0, (J.land || 0) - dt);
  player.move = 0; player.vx = player.vz = 0; player.slide = null;
  J.lookAt = lookTarget();
  faces(slope);
  gear(dt);
  if (J.s >= J.len - 0.01 && J.v < 0.8 && !J.hop) { J.arrive = 0; J.done.cheer++; return true; }
  return true;
}
/** A moment of your own (`kind`): think (stopped, a hand to the chin), look (a breather at the top of a climb, a hand to the brow), point (riding on, at a lake or a place), stretch (riding on), wobble (after a hard landing). */
function moment(kind, dir) {
  if (J.moment || J.arrive !== undefined) return;
  const D = { think: 3.4, look: 3.2, point: 2.4, stretch: 2.2, wobble: 0.9 };
  J.moment = { kind, t: 0, dur: D[kind], stop: kind === 'think' || kind === 'look', dir: dir ?? null };
  J.done[kind] = (J.done[kind] || 0) + 1;
  J.calm = 0;
  if (kind === 'look') { J.restView = viewDir(); cameraEvent('rest'); }
  if (kind === 'think') { J.restView = J.base + (rand() < 0.5 ? 0.9 : -0.9); cameraEvent('rest'); }
  if (kind === 'point' || kind === 'stretch') cameraEvent('near', J.moment.dur);
}
function moments(dt, slope, left) {
  if (J.moment) { if (!J.moment.stop) { J.moment.t += dt; if (J.moment.t >= J.moment.dur) J.moment = null; } return; }
  if (J.hop || J.trick || J.swap || left < 80 || J.s < 40) return;
  const quiet = Math.abs(slope) < 0.06 && Math.abs(J.turn) < 0.15;
  // the top of a climb of 18 m or more: a breather, looking out over the view
  const y = height(player.x, player.z);
  J.low = Math.min(J.low ?? y, y); if (J.s - (J.lowAt ?? 0) > 500) { J.low = y; J.lowAt = J.s; }
  if (y - J.low > 18 && Math.max(gradeAt(J.s, 20), gradeAt(J.s + 20, 20)) < 0.05 && J.s - (J.restDone ?? -1e9) > 400) { moment('look'); J.low = y; return; }
  // a lake or a place off to the side, near: point at it, a look of wonder
  if (J.lookAt !== null && J.lookAt !== undefined && J.calm > 12 && rand() < dt * 0.4) { moment('point', J.lookAt); return; }
  // now and then on a quiet stretch: a stop to think (which way? what was that?), or a stretch riding on
  if (quiet && J.calm > 45 && J.s - (J.restDone ?? -1e9) > 300 && rand() < dt * 0.07) { moment(rand() < 0.7 ? 'think' : 'stretch'); }
}
/** The face for the moment (over the calm one characters/player.js sets): grit pushing up a climb, joy at speed and in the air, wonder at a big air or a sight, a think, a wobble's worry. */
const MOMENT_FACE = { think: 'think', look: 'love', point: 'wow', stretch: 'sleepy', wobble: 'worried' };
function faces(slope) {
  if (!hero || !hero.face) return;
  const T = J.trick, f = J.moment ? MOMENT_FACE[J.moment.kind]
    : T ? (T.h > 1.6 ? 'wow' : 'happy')
    : J.hop ? 'grit'
    : J.push > 0.6 && slope > 0.06 ? 'grit'
    : J.v > 17 || J.land > 0 ? 'happy' : null;
  if (f) hero.face.flash(f, 0.25);
}
/** How many trees stand within 9 m of you (for the slalom: a wood to weave through). */
function woodsNear() { let n = 0; for (const t of treeSpots) if (Math.abs(t.x - player.x) < 9 && Math.abs(t.z - player.z) < 9) n++; return n; }
/** A lake or a place off to the side, near enough to turn your head to: its bearing from the way you go, or null. */
function lookTarget() {
  if (J.trick) return null;
  let best = null, bd = 70;
  for (const q of J.passes) { const d = Math.hypot(q.x - player.x, q.z - player.z); if (d < bd && d > 12) { bd = d; best = q; } }
  for (const L of lakesNear(player.x, player.z, 90)) { const d = Math.hypot(L.x - player.x, L.z - player.z) - L.rmax; if (d < bd - 10) { bd = d; best = L; } }
  if (!best) return null;
  const a = wrapA(Math.atan2(best.x - player.x, best.z - player.z) - J.base);
  return Math.abs(a) > 0.5 && Math.abs(a) < 2.2 ? a : null; // (only off to the side: ahead you are looking already)
}
/** Which way the view opens from here: toward the lowest ground about you, 150 m out (for a breather, and the reveal). */
function viewDir() {
  let best = 0, low = Infinity;
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, h = height(player.x + Math.sin(a) * 150, player.z + Math.cos(a) * 150); if (h < low) { low = h; best = a; } }
  return best;
}
/** Stunts: off a crest a big air (on the board a boost on its jet) with a grab or a spin; over a river; on a bridge a manual on the board; of your own accord now and then; and when asked (Space, R). */
function tricks(dt, slope) {
  if (J.trick) { J.trick.t += dt; if (J.trick.t >= J.trick.dur) { if (J.trick.h > 0.6) J.land = 0.3; if (J.trick.h > 1.6 && rand() < 0.5) moment('wobble'); J.trick = null; } }
  J.wave = damp(J.wave, J.trick && J.trick.kind === 'wave' ? 1 : 0, 6, dt);
  J.manual = J.gear === 'board' && J.boardK > 0.95 && !J.trick && !J.hop && crossingAt(player.x, player.z) !== null; // (across a bridge on the back wheels)
  if (J.manual && !J.wasManual) J.done.manual++;
  J.wasManual = J.manual;
  if (J.trick || J.len - J.s < 30 || J.s < 15 || J.swap || J.hop || (J.moment && J.moment.kind !== 'point')) return;
  const onBoard = J.gear === 'board';
  // a crest: the ground rising, then falling away just ahead, and speed enough: off it
  const now = gradeAt(J.s - 2, 4), next = gradeAt(J.s + 4, 5);
  if (J.v > 11 && now > 0.02 && next < -0.08) { trick(onBoard ? (rand() < 0.5 ? 'boost360' : 'boostgrab') : (rand() < 0.45 ? 'air360' : 'grab')); return; }
  // a river just ahead: over it
  const ah = pointAt(J.s + J.v * 0.35), rv = riverNear(ah.x, ah.z);
  if (rv && rv.d < rv.w / 2 + 1 && crossingAt(ah.x, ah.z) === null) { trick(rand() < 0.3 ? 'spin' : 'jump'); return; }
  // a place you pass: a wave
  for (const q of J.passes) {
    const key = q.x + ':' + q.z;
    if (!J.waved.has(key) && Math.hypot(q.x - player.x, q.z - player.z) < 28) { J.waved.add(key); trick('wave'); return; }
  }
  J.nextTrick -= dt;
  if (J.nextTrick <= 0 && Math.abs(J.turn) < 0.25 && Math.abs(slope) < 0.08 && J.v > 12) {
    const r = rand();
    trick(onBoard ? (r < 0.35 ? 'kickflip' : r < 0.55 ? 'spin' : r < 0.8 ? 'grab' : 'jump') : (r < 0.35 ? 'spin' : r < 0.65 ? 'grab' : 'jump'));
    J.nextTrick = 9 + rand() * 10;
  }
}
function trick(kind) {
  if (!J.on || J.trick || J.hop || J.swap || J.arrive !== undefined || (J.moment && J.moment.stop)) return;
  if (J.gear === 'board' && J.boardK < 0.95 && kind !== 'wave') return;
  J.done[kind] = (J.done[kind] || 0) + 1;
  const fast = clamp(J.v / CRUISE, 0.6, 1.3);
  J.trick = kind === 'wave' ? { kind, t: 0, dur: 1.8, h: 0 }
    : kind === 'spin' ? { kind, t: 0, dur: 0.95, h: 1.15, spin: 1 }
    : kind === 'kickflip' ? { kind, t: 0, dur: 0.85, h: 1.0, flip: rand() < 0.5 ? 1 : -1 }
    : kind === 'grab' ? { kind, t: 0, dur: 0.95 * fast, h: 1.35 * fast, grab: 1 }
    : kind === 'air360' ? { kind, t: 0, dur: 1.05 * fast, h: 1.5 * fast, spin: rand() < 0.5 ? 1 : -1 }
    : kind === 'boost360' ? { kind, t: 0, dur: 1.35 * fast, h: 2.4 * fast, spin: rand() < 0.5 ? 1 : -1, boost: 1 }
    : kind === 'boostgrab' ? { kind, t: 0, dur: 1.3 * fast, h: 2.2 * fast, grab: 1, boost: 1 }
    : { kind, t: 0, dur: 0.7, h: 0.85 };
}

// ── the rider's pose, over the standing pose (characters/player.js poseHero calls hooks.pose after it) ──
// On skates, a skater's crouch: each stroke a push of one leg out and back while the other glides, the arms swinging
// across; a carve leaning deep into a fast bend, a hand trailing by the ground. On the board, across it, front foot
// forward, looking over the front shoulder; a carve, a tuck, a manual; in the air a grab, a kickflip under you, a boost on
// the jet with the front arm thrown forward. On stairs, a hop from step to step, crouched to spring and to land. Between
// skates and board a hop, knees drawn up. And moments of your own: stopped to think, a hand to the chin, looking about;
// a breather, a hand to the brow; pointing at a lake or a place; a stretch; a wobble, arms wheeling, after a hard
// landing. Arriving, a cheer.
function pose() {
  if (!J.on || !hero) return;
  poseBody();
  levelSkates();
  feet();
}
/**
 * The skates flat on the ground, all four wheels down (the owner, 2026-12-04: "why player is on front wheel of skate
 * always"): they were fixed to the shin, and in a skater's crouch the shin leans forward, so the skate tipped onto its
 * front wheel. Each is turned back to lie along the ground under you, whatever the leg does, as a boot holds the foot
 * flat while the shin leans.
 */
const QP = new THREE.Quaternion(), QD = new THREE.Quaternion(), LE = new THREE.Euler(0, 0, 0, 'YXZ'), TOES = [-1, 1].map((sd) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sd * KID_DIMS.toe));
function levelSkates() {
  if (!hero.inline || J.wheelK < 0.02) return;
  hero.root.updateMatrixWorld(true);
  hero.root.getWorldQuaternion(QD);
  const air = J.trick && J.trick.h ? Math.sin(Math.PI * clamp(J.trick.t / J.trick.dur, 0, 1)) : 0;
  LE.set(-Math.atan(gradeAt(J.s - 0.3, 1)) * (1 - air), 0, 0); QP.setFromEuler(LE); QD.multiply(QP); // (along the slope; in the air, level)
  hero.inline.forEach((g, i) => { g.parent.getWorldQuaternion(QP); g.quaternion.copy(QP.invert().multiply(QD)).multiply(TOES[i]); }); // (its toes turned out as the shoe's are)
}
const head = (k, base = 0) => { const look = J.lookAt !== null && J.lookAt !== undefined ? clamp(J.lookAt, -0.9, 0.9) : 0; k.head.rotation.y = lerp(k.head.rotation.y, base + look, 0.5); };
/** How far into a moment (0 to 1 and back to 0 at its ends: eased in and out). */
const momentW = (M, ease = 0.35) => Math.min(1, M.t / ease) * Math.min(1, (M.dur - M.t) / ease);
function poseBody() {
  const k = hero, M = J.moment;
  if (J.arrive !== undefined) { gesture(k, 'cheer', Math.min(1, J.arrive * 3), player.t || 0); return; }
  if (M && M.stop) {
    const w = momentW(M, 0.45);
    if (M.kind === 'look') {
      const a = wrapA(J.restView - player.rot);
      k.head.rotation.y = lerp(k.head.rotation.y, clamp(a, -1.1, 1.1), w);
      k.chest.rotation.y = lerp(k.chest.rotation.y, clamp(a, -1.1, 1.1) * 0.35, w);
      armTo(k, 1, [-1.437, -1.257, 1.282, -0.15], w); k.arms[1].position.y += 0.03 * w; // (a hand up beside the eyes)
      armTo(k, 0, [0.913, -0.647, 0.933, -1.298], w);                                   // (the other on the hip)
    } else {
      // thinking: a hand to the chin, the other arm across under its elbow; the head tipped, looking one way then the other
      const a = wrapA(J.restView - player.rot), glance = M.t < M.dur * 0.5 ? clamp(a, -0.9, 0.9) : -clamp(a, -0.9, 0.9) * 0.6;
      k.head.rotation.y = lerp(k.head.rotation.y, glance, w * Math.min(1, M.t * 1.5));
      k.head.rotation.z = lerp(k.head.rotation.z, 0.18, w);
      k.head.rotation.x = lerp(k.head.rotation.x, -0.12, w);
      armTo(k, 1, [-1.74, -0.357, -0.229, -1.141], w);  // (the hand to the chin)
      armTo(k, 0, [-1.859, -0.791, -1, -0.366], w);     // (the other across, under its elbow)
      k.body.rotation.z = lerp(k.body.rotation.z, Math.sin(M.t * 1.7) * 0.04, w); // (weight from foot to foot)
    }
    if (J.gear === 'board') { k.legs[0].rotation.z = -0.25; k.legs[1].rotation.z = 0.25; } // (stood astride the board)
    return;
  }
  if (J.swap) {
    // the change: a hop, knees up, arms out; the wheels folding or flicking out, the board appearing under you or going
    const w = Math.sin(Math.PI * clamp(J.swap.t / 0.55, 0, 1));
    k.knees.forEach((kn) => { kn.rotation.x = lerp(kn.rotation.x, 1.25, w); }); k.legs.forEach((l) => { l.rotation.x = lerp(l.rotation.x, -0.75, w); });
    k.body.position.y -= 0.05 * w;
    k.arms.forEach((a, i) => { a.rotation.z = lerp(a.rotation.z, (i ? 1 : -1) * 1.0, w); a.rotation.x = lerp(a.rotation.x, -0.3, w); });
    head(k);
    return;
  }
  if (J.gear === 'board') onBoard(); else onSkates();
  if (J.hop) hopPose();
  if (M) momentPose(M);
}
/** A hop up or down the stairs, over the gait's pose: crouched to spring, knees drawn up over the steps, crouched to land. */
function hopPose() {
  const k = hero, u = clamp(J.hop.t / J.hop.dur, 0, 1), up = Math.sin(Math.PI * u), sq = Math.max(0, 1 - u * 6) + Math.max(0, u * 6 - 5); // (a squat at each end)
  k.knees.forEach((kn) => { kn.rotation.x += 0.55 * up + 0.45 * sq; });
  k.legs.forEach((l) => { l.rotation.x -= 0.45 * up + 0.25 * sq; });
  k.body.position.y -= 0.08 * sq;
  k.chest.rotation.x += 0.15 * sq + 0.1 * up;
  k.arms.forEach((a, i) => { a.rotation.z += (i ? 1 : -1) * 0.5 * up; a.rotation.x -= 0.5 * up; });
}
/** A moment riding on: pointing, stretching, a wobble. */
function momentPose(M) {
  const k = hero, w = momentW(M, M.kind === 'wobble' ? 0.15 : 0.3);
  if (M.kind === 'point' && M.dir !== null) {
    // the arm on that side out toward it, the head turned to it
    const i = M.dir > 0 ? 0 : 1, sd = i ? 1 : -1, a = clamp(Math.abs(M.dir), 0.4, 1.6);
    k.arms[i].rotation.x = lerp(k.arms[i].rotation.x, -1.45, w); k.arms[i].rotation.z = lerp(k.arms[i].rotation.z, sd * a * 0.75, w); k.elbows[i].rotation.x = lerp(k.elbows[i].rotation.x, -0.08, w);
    k.head.rotation.y = lerp(k.head.rotation.y, clamp(M.dir, -1.2, 1.2), w);
  } else if (M.kind === 'stretch') {
    // both arms up over the head, a lean back, a yawn of a stretch
    k.arms.forEach((a, i) => { a.rotation.x = lerp(a.rotation.x, -2.85, w); a.rotation.z = lerp(a.rotation.z, (i ? 1 : -1) * 0.5, w); a.position.y += 0.035 * w; k.elbows[i].rotation.x = lerp(k.elbows[i].rotation.x, -0.1, w); });
    k.chest.rotation.x = lerp(k.chest.rotation.x, -0.2, w);
    k.head.rotation.x = lerp(k.head.rotation.x, -0.45, w);
  } else if (M.kind === 'wobble') {
    // after a hard landing: the arms wheeling, the body rocking, then caught
    const r = M.t * 15, fade = 1 - M.t / M.dur;
    k.arms.forEach((a, i) => { a.rotation.x = lerp(a.rotation.x, Math.sin(r + i * Math.PI) * 1.4 - 1.0, w); a.rotation.z = lerp(a.rotation.z, (i ? 1 : -1) * 1.3, w); k.elbows[i].rotation.x = lerp(k.elbows[i].rotation.x, -0.2, w); });
    k.body.rotation.z += Math.sin(M.t * 11) * 0.16 * fade;
    k.chest.rotation.x += Math.sin(M.t * 8) * 0.15 * fade;
  }
}
/** On skates. */
function onSkates() {
  const k = hero, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.h ? Math.sin(Math.PI * u) : 0;
  const s = Math.sin(J.phase), push = J.push * (1 - air), tuck = J.tuck * (1 - air);
  const carve = clamp((J.lat - 6) / 8, 0, 1) * (1 - air), lean = clamp(-J.turn * 0.25, -0.4, 0.4) * (1 + carve * 0.6);
  const balance = clamp(Math.abs(J.turn) * 0.9, 0, 1), sway = s * 0.12 * push, land = clamp(J.land / 0.3, 0, 1);
  const climb = clamp((gradeAt(J.s, 6) - 0.03) / 0.1, 0, 1) * push; // (pushing uphill: lower, more forward, longer strokes)
  const B = 0.12 + 0.06 * tuck + 0.08 * climb; // (the hips tip forward a little; the thighs are turned back by as much, so they stay under you)
  k.legs.forEach((leg, i) => {
    const sd = i ? 1 : -1, out = Math.max(0, i ? -s : s) * push * (1 - carve) * (1 + 0.3 * climb); // (this leg pushing: out to its side and back)
    const grabL = T && T.grab && i === 0 ? air : 0;
    leg.rotation.set(-0.55 - B + out * 0.95 - 0.3 * tuck - 0.75 * air - 0.35 * grabL, 0, sd * out * 0.55);
    k.knees[i].rotation.x = 1.15 - out * 0.9 + 0.35 * tuck + 0.75 * air + 0.4 * carve + 0.6 * land + 0.5 * grabL + 0.2 * climb;
    // (the shin leaning forward no more than about 20° on the ground, so the shoe sits in its skate: the knee bends less)
    const lean = B + leg.rotation.x + k.knees[i].rotation.x - 0.35;
    if (lean > 0) k.knees[i].rotation.x -= lean * (1 - air);
  });
  k.body.position.y += -0.12 - 0.06 * tuck + 0.05 * air - 0.08 * carve - 0.1 * land - 0.04 * climb;
  k.body.rotation.x = B;
  k.body.rotation.z = lean + sway * 0.5;
  k.body.rotation.y = sway * 0.6;
  k.chest.rotation.x = 0.42 + 0.22 * tuck - 0.3 * air + 0.15 * carve + 0.25 * land + 0.15 * climb;
  k.chest.rotation.y = -sway * 1.4;
  const inside = J.turn > 0 ? 0 : 1; // (which hand is on the inside of the bend)
  k.arms.forEach((a, i) => {
    const sd = i ? 1 : -1, sw = (i ? s : -s) * (0.75 + 0.35 * climb) * push;
    a.rotation.x = lerp(lerp(-sw, 1.1, tuck), -0.5, air);
    a.rotation.z = sd * lerp(lerp(0.25 + 1.05 * balance + Math.max(0, sw) * 0.25, 0.3, tuck), 1.9, air);
    k.elbows[i].rotation.x = lerp(lerp(-0.55, -0.2, tuck), -0.1, air);
    if (carve > 0.01) {
      if (i === inside) { a.rotation.x = lerp(a.rotation.x, 0.5, carve); a.rotation.z = lerp(a.rotation.z, sd * 0.15, carve); k.elbows[i].rotation.x = lerp(k.elbows[i].rotation.x, 0, carve); } // (the hand down, trailing by the ground)
      else { a.rotation.x = lerp(a.rotation.x, -1.2, carve); a.rotation.z = lerp(a.rotation.z, sd * 1.3, carve); }                                                                  // (the other up and out)
    }
    if (T && T.grab && i === 0) { a.rotation.x = lerp(a.rotation.x, 0.9, air); a.rotation.z = lerp(a.rotation.z, sd * 0.2, air); k.elbows[i].rotation.x = lerp(k.elbows[i].rotation.x, -0.6, air); } // (a hand reaching down to the skate)
  });
  k.head.rotation.x = -0.28 - 0.12 * tuck + 0.15 * air; // (looking ahead, not at the ground)
  head(k);
  if (J.wave > 0.01) gesture(k, 'wave', J.wave, player.t || 0);
}
/** On the board. */
function onBoard() {
  const k = hero, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.h ? Math.sin(Math.PI * u) : 0;
  const tuck = J.tuck * (1 - air), land = clamp(J.land / 0.3, 0, 1), carve = clamp((J.lat - 6) / 8, 0, 1) * (1 - air);
  const lean = clamp(J.turn * 0.32, -0.45, 0.45) * (1 + carve * 0.5); // (toes or heels into the bend)
  const manual = J.manual ? 1 : 0, boost = T && T.boost ? air : 0, jet = clamp(J.thrust || 0, 0, 1) * (1 - air);
  const crouch = 0.75 + 0.35 * tuck + 0.25 * carve + 0.55 * land + 0.8 * air + 0.15 * jet;
  // legs: apart along the board, the front (left) one forward of you, knees bent
  k.legs[0].rotation.set(-0.35 - 0.3 * tuck - 0.6 * air - (T && T.grab ? 0.3 * air : 0), 0, -0.3 - 0.06 * air);
  k.legs[1].rotation.set(-0.35 - 0.3 * tuck - 0.6 * air - 0.25 * manual, 0, 0.3 + 0.06 * air + (T && T.flip ? 0.25 * air : 0));
  k.knees[0].rotation.x = crouch; k.knees[1].rotation.x = crouch - 0.2 * manual;
  k.body.position.y += -0.1 - 0.06 * tuck - 0.08 * carve - 0.1 * land;
  k.body.rotation.x = lean * 0.6 - 0.15 * manual;
  k.body.rotation.z = Math.sin(J.t * 1.3) * 0.03 * (1 - air);
  k.body.rotation.y = 0;
  // the chest turned toward the way, the head looking along it over the front shoulder; leaning into the jet's push
  k.chest.rotation.x = 0.22 + 0.3 * tuck + lean * 0.4 + 0.15 * carve - 0.1 * manual + 0.2 * land + 0.12 * jet;
  k.chest.rotation.y = 0.45 + 0.2 * tuck;
  k.head.rotation.x = -0.15 - 0.1 * tuck;
  head(k, 1.0);
  // arms: the front one out toward the way, the back one behind
  k.arms[1].rotation.set(-0.35 - 1.2 * boost, 0, 1.0 - 0.5 * tuck);
  k.elbows[1].rotation.x = -0.35 + 0.25 * boost;
  k.arms[0].rotation.set(0.35 + 0.5 * tuck, 0, -0.85);
  k.elbows[0].rotation.x = -0.45;
  if (carve > 0.01) { k.arms[0].rotation.x = lerp(k.arms[0].rotation.x, 1.0, carve); k.arms[0].rotation.z = lerp(k.arms[0].rotation.z, -0.2, carve); k.elbows[0].rotation.x = lerp(k.elbows[0].rotation.x, 0, carve); } // (a hand trailing by the ground)
  if (T && T.grab) { k.arms[0].rotation.x = lerp(k.arms[0].rotation.x, 1.25, air); k.arms[0].rotation.z = lerp(k.arms[0].rotation.z, -0.05, air); k.elbows[0].rotation.x = lerp(k.elbows[0].rotation.x, -0.3, air); } // (a hand down to the board)
  if (J.wave > 0.01) gesture(k, 'wave', J.wave, player.t || 0);
}
/**
 * Your feet where they stand (the owner, 2026-12-04: "foot with skate going down in ground while skating"; "make sure
 * board stays above ground"): with the pose set, on skates the lowest wheel against the ground under it, on the board
 * the lower sole against its deck, and you raised or lowered to stand there (not in the air of a trick or a hop, nor in a change).
 */
const W0 = new THREE.Vector3();
function feet() {
  if (!hero || (J.trick && J.trick.h) || J.swap || J.hop) return;
  hero.root.updateMatrixWorld(true);
  const R = hero.root.position;
  if (J.gear === 'board') {
    if (!board.g || J.boardK < 0.95) return;
    if (!hero.soles) hero.soles = hero.knees.map((kn) => { const o = new THREE.Object3D(); o.position.set(0, -hero.dims.shin, 0.05); kn.add(o); return o; });
    const top = board.g.position.y + (BOARD_UP + 0.012) * BS;
    let low = Infinity;
    for (const o of hero.soles) { o.getWorldPosition(W0); low = Math.min(low, player.y + (W0.y - R.y)); }
    if (low < Infinity) player.y += clamp(top - low, -0.15, 0.3);
    return;
  }
  if (!hero.inline || J.wheelK < 0.95) return;
  let need = -Infinity;
  for (const g of hero.inline) for (const w of g.userData.wheels) {
    w.getWorldPosition(W0);
    // (where it will be with you where you are this frame: the root is still where it was the last, up to a metre back at speed)
    const x = player.x + (W0.x - R.x), z = player.z + (W0.z - R.z), bottom = player.y + (W0.y - R.y) - WHEEL;
    need = Math.max(need, groundAt(x, z) - bottom);
  }
  if (need > -Infinity) player.y += clamp(need, -0.05, 0.3);
}

// ── the gear: the skates' wheels in your soles; the board, there under your feet when the going calls for it ──
// (the owner, 2026-12-04: "no need to show board on back"): it comes in a hop, spun into being under you with a flash
// of its jet, and goes the same way, shrinking to nothing as the wheels flick out.
const LIFT = 0.09, WHEEL = 0.037; // (how much the skates lift you; a wheel's radius: four of them as long as the shoe)
const wheelGeo = new THREE.CylinderGeometry(WHEEL, WHEEL, 0.03, 14).rotateZ(Math.PI / 2), wheelMat = new THREE.MeshStandardMaterial({ color: '#f2c84c', roughness: 0.5 });
const hubGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.034, 8).rotateZ(Math.PI / 2), hubMat = new THREE.MeshStandardMaterial({ color: '#e8eaee', metalness: 0.6, roughness: 0.3 });
const frameGeo = new THREE.BoxGeometry(0.05, 0.035, 0.29), frameMat = new THREE.MeshStandardMaterial({ color: '#3a3f4b', roughness: 0.45, metalness: 0.3 });
const strapGeo = new THREE.TorusGeometry(0.063, 0.014, 6, 16).rotateX(Math.PI / 2), strapMat = new THREE.MeshStandardMaterial({ color: '#e0505f', roughness: 0.5 });
/** The skates, made once for each rig: a frame and four wheels under each sole, a strap round the ankle (the shin's own, so it stays round it as the shin leans over a level skate); they fold away (`k` 0) into the sole. */
function skates(k) {
  if (!hero) return;
  if (!hero.inline) {
    const F = -hero.dims.shin;
    hero.inline = hero.knees.map((kn) => {
      const g = new THREE.Group(), f = new THREE.Mesh(frameGeo, frameMat), st = new THREE.Mesh(strapGeo, strapMat);
      f.position.set(0, -0.02, 0.063); g.add(f);
      st.position.set(0, F + 0.125, -0.008); kn.add(st); g.userData.strap = st;
      for (let i = 0; i < 4; i++) { const z = 0.063 + (i - 1.5) * 0.077, w = new THREE.Mesh(wheelGeo, wheelMat), h = new THREE.Mesh(hubGeo, hubMat); w.position.set(0, WHEEL - LIFT, z); h.position.copy(w.position); g.add(w, h); g.userData.wheels = (g.userData.wheels || []).concat(w); }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); st.castShadow = true;
      g.position.set(0, F, 0); // (the group at the sole: folding it shrinks it up into the shoe)
      kn.add(g);
      return g;
    });
  }
  for (const g of hero.inline) { const st = g.userData.strap; g.visible = st.visible = k > 0.02; g.scale.set(1, Math.max(0.02, k), Math.max(0.3, k)); st.scale.setScalar(Math.max(0.5, k)); }
}
/** Each frame: the skates' wheels out or folded, the board there under your feet or not (coming and going in a spin), the jet, the spray. */
function gear(dt) {
  const swapK = J.swap ? clamp(J.swap.t / 0.4, 0, 1) : 1, skating = J.gear === 'skates' && J.arrive === undefined;
  J.wheelK = damp(J.wheelK ?? 1, skating && swapK > 0.5 ? 1 : 0, 14, dt); // (folding at the top of the hop, out again as you land)
  skates(J.wheelK);
  if (hero && hero.inline) for (const gr of hero.inline) for (const w of gr.userData.wheels) w.rotation.x -= (skating ? J.v : 0) * dt / WHEEL; // (the wheels turn as you go)
  J.boardK = damp(J.boardK ?? 0, J.gear === 'board' && J.arrive === undefined ? 1 : 0, 9, dt);
  placeBoard(dt);
}
/** The board under your feet: pitched to the slope, rolled in a carve, flipped in a kickflip, round in a 360, nose up in a manual. */
const BE = new THREE.Euler(0, 0, 0, 'YXZ'), BW = new THREE.Vector3();
function feetPose(pos, q) {
  const T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0;
  const here = groundAt(player.x, player.z), slope = gradeAt(J.s - 0.5, 1.5);
  let yaw = J.base, pitch = -Math.atan(slope), roll = clamp(J.turn * 0.25, -0.35, 0.35);
  if (T && T.flip) roll += u * Math.PI * 2 * T.flip;
  if (T && T.spin) yaw += u * u * (3 - 2 * u) * Math.PI * 2 * T.spin;
  if (T && T.kind === 'jump') pitch += Math.sin(Math.PI * 2 * u) * 0.35;
  if (J.hop) pitch += Math.sin(Math.PI * 2 * clamp(J.hop.t / J.hop.dur, 0, 1)) * 0.3; // (an ollie: the tail popped, the nose up, then level to land)
  if (J.manual) pitch += 0.28;
  const hop = T && T.h ? 4 * T.h * u * (1 - u) : 0;
  const k = J.boardK, appear = (1 - k) * Math.PI * 2.5; // (coming or going: spinning in under you)
  pos.set(player.x, Math.max(here + HOVER * J.hover, J.gy - BOARD_UP * BS - 0.02) + hop * (T && T.grab ? 0.92 : 1), player.z);
  if (J.hop) pos.y = J.gy - BOARD_UP * BS - 0.02 + (player.y - J.gy) * 0.96;
  BE.set(pitch, yaw + appear, roll); q.setFromEuler(BE);
}
function placeBoard(dt) {
  if (!board.g) return;
  const k = J.boardK;
  board.g.visible = k > 0.02;
  feetPose(board.g.position, board.g.quaternion);
  board.g.scale.setScalar(BS * Math.min(1, k * 1.15));
  if (k > 0.9) {
    // (the board above the ground, always: the owner, "make sure board stays above ground": each wheel's lowest point
    // against the ground under it, over a hump or a hollow or across a slope, and the board raised till none is below)
    board.g.updateMatrixWorld(true);
    let need = 0;
    for (const w of board.wheels) { w.getWorldPosition(BW); need = Math.max(need, groundAt(BW.x, BW.z) + 0.005 - (BW.y - 0.036 * BS)); }
    if (need > 0) { board.g.position.y += need; board.g.updateMatrixWorld(true); }
  }
  // the flame: its length and width by the thrust, flickering, and a burst as it comes; the nozzle's glow
  const burst = J.swap && J.gear === 'board' ? Math.sin(Math.PI * clamp(J.swap.t / 0.55, 0, 1)) * 1.4 : 0;
  const t = Math.max(J.thrust || 0, burst) * (k > 0.3 ? 1 : 0), fl = 0.85 + 0.3 * Math.sin(J.t * 41) * Math.sin(J.t * 23);
  board.flame.scale.set(0.7 + t * 0.7, 0.7 + t * 0.7, Math.max(0.01, t * fl * 1.1)); board.core.scale.set(1, 1, Math.max(0.01, t * fl * 0.6));
  board.flame.visible = board.core.visible = t > 0.05;
  board.nozzle.emissiveIntensity = 0.3 + t * 2.2;
  // the spray: sand or snow behind as you hover
  const bx = board.g.position.x - Math.sin(J.base) * 0.5, bz = board.g.position.z - Math.cos(J.base) * 0.5, by = groundAt(bx, bz) + 0.05;
  if (k > 0.9 && J.hover > 0.5 && J.v > 3) emit(bx, by, bz, J.surface === 'snow' ? 'snow' : 'sand', clamp(J.v / 12, 0.4, 1.4), dt);
  updateSpray(dt);
}

// ── the board: a skateboard with a thruster (the owner, 2026-12-04: "how about a skateboard which has thruster, walking
// only on stairs, sands and snow need skateboard thrust because can't skate on it"; "we can have cool pose and animation
// and stunt with skate board"). Drawn in code: a deck with both tails turned up, grip on top, a stripe; two trucks and
// four wheels; at the tail a jet pod whose nozzle glows and whose flame (two cones, blue and a white core) grows with the
// thrust and flickers. Over sand and snow it hovers on its jet and kicks up a spray. ──
const BOARD_UP = 0.12;          // (the deck's top above the ground, on its wheels)
const HOVER = 0.24;             // (and how much higher it rides on its jet over sand and snow)
const BS = 1.3;                 // (the board drawn a third larger than a real one: beside a child of these proportions a real one was lost)
const board = { g: null, deck: null, wheels: [], flame: null, core: null, nozzle: null, spray: null };
function buildBoard() {
  const g = new THREE.Group(), deckMat = std('#ef6d3a', { flatShading: false }), grip = std('#2a2e36'), metal = std('#c9ccd2', { metalness: 0.6, roughness: 0.35 }), wheelMat = std('#7fe3cf'), pod = std('#59606c', { metalness: 0.5, roughness: 0.4 });
  const deck = new THREE.Group();
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.022, 0.62), deckMat); deck.add(mid);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.006, 0.6), grip); top.position.y = 0.014; deck.add(top);
  for (const e of [1, -1]) {
    const tail = new THREE.Group(); tail.position.z = e * 0.31; tail.rotation.x = -e * 0.38;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.022, 0.16), deckMat); t.position.z = e * 0.075; tail.add(t);
    const tg = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.006, 0.15), grip); tg.position.set(0, 0.014, e * 0.075); tail.add(tg);
    deck.add(tail);
  }
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.024, 0.62), std('#ffd25a')); deck.add(stripe);
  deck.position.y = BOARD_UP - 0.014; g.add(deck);
  for (const e of [1, -1]) {
    const truck = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.05), metal); truck.position.set(0, BOARD_UP - 0.05, e * 0.24); g.add(truck);
    for (const sd of [1, -1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.034, 12).rotateZ(Math.PI / 2), wheelMat); w.position.set(sd * 0.115, 0.036, e * 0.24); g.add(w); board.wheels.push(w); }
  }
  // the jet: a pod under the tail, its nozzle glowing, a flame out behind
  const jet = new THREE.Group(); jet.position.set(0, BOARD_UP - 0.06, -0.36);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.2, 12).rotateX(Math.PI / 2), pod); jet.add(body);
  const nozzleMat = new THREE.MeshStandardMaterial({ color: '#1c2a33', emissive: '#5fd8ff', emissiveIntensity: 0.4 });
  const nozzle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), nozzleMat); nozzle.position.z = -0.1; jet.add(nozzle);
  const fMat = new THREE.MeshBasicMaterial({ color: '#69dcff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const cMat = new THREE.MeshBasicMaterial({ color: '#fff4c8', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.5, 12, 1, true).translate(0, 0.25, 0).rotateX(-Math.PI / 2), fMat); flame.position.z = -0.1;
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.28, 10, 1, true).translate(0, 0.14, 0).rotateX(-Math.PI / 2), cMat); core.position.z = -0.1;
  jet.add(flame, core); g.add(jet);
  g.traverse((o) => { if (o.isMesh && o.material !== fMat && o.material !== cMat) { o.castShadow = true; o.receiveShadow = true; } });
  g.scale.setScalar(BS);
  scene.add(g);
  Object.assign(board, { g, deck, flame, core, nozzle: nozzleMat });
  // a spray of sand or snow kicked up behind: one pool of points
  const N = 90, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
  pts.frustumCulled = false; scene.add(pts);
  board.spray = { pts, pos, col, vel: new Float32Array(N * 3), life: new Float32Array(N), n: N, next: 0, acc: 0 };
}
function showBoard(on) { if (!board.g && on) buildBoard(); if (board.g) { board.g.visible = on; board.spray.pts.visible = on; } }
/** Throw a few bits from a spot: sand, snow or sparks. */
function emit(x, y, z, kind, k, dt) {
  const S = board.spray; S.acc += k * dt * (kind === 'spark' ? 90 : 60);
  const c = kind === 'snow' ? [0.95, 0.97, 1] : kind === 'sand' ? [0.86, 0.72, 0.5] : [1, 0.75, 0.3];
  while (S.acc >= 1) {
    S.acc -= 1;
    const i = S.next; S.next = (S.next + 1) % S.n;
    S.pos.set([x + (rand() - 0.5) * 0.3, y, z + (rand() - 0.5) * 0.3], i * 3);
    S.vel.set([(rand() - 0.5) * 2.2, 0.8 + rand() * (kind === 'spark' ? 2.5 : 1.8), (rand() - 0.5) * 2.2], i * 3);
    S.col.set(c, i * 3); S.life[i] = kind === 'spark' ? 0.35 : 0.8;
  }
}
function updateSpray(dt) {
  const S = board.spray; if (!S) return;
  for (let i = 0; i < S.n; i++) {
    if (S.life[i] <= 0) { S.pos[i * 3 + 1] = -9999; continue; }
    S.life[i] -= dt; S.vel[i * 3 + 1] -= 6 * dt;
    for (let a = 0; a < 3; a++) S.pos[i * 3 + a] += S.vel[i * 3 + a] * dt;
  }
  S.pts.geometry.attributes.position.needsUpdate = true; S.pts.geometry.attributes.color.needsUpdate = true;
}

// ── the camera: one smooth move to the next, and never a cut (the owner: "smooth, few cuts"; then "more camera work,
// distant view, more focus on showing beautiful environment while travelling like movies"; then, 2026-12-04, "no more
// cuts, all smooth movement"; "better to have camera on distant if there are trees or mountain because they are
// blocking views sometime") ──
// A rig about you: which side (az: 0 behind, ±90° alongside, 150° ahead looking back), how far, how high. It turns with
// the way's own heading (eased, so a bend is a slow swing), and eases from one framing to the next over some seconds,
// drifting a little all the while. Framings for the moment: low and close on a climb, so the effort shows; far and high
// where the land opens, a drone's or a long lens's view with you small in it; in a wood, or with a mountainside close by,
// high and far, over the trees and clear of the slope; and the side it is taken from is the one with the finest thing
// behind you (a lake, the sea, mountains, a blossom grove, the low sun at the golden hour). Losing sight of you behind a
// tree or a rise, it rises and draws back, quickly but smoothly, till it sees you. Stopped for a moment of your own, close
// on you, then a slow crane up and back over the view. Setting off, it eases from where the camera was. The film's bars,
// top and bottom, and the lens a little wider at speed.
const FRAMINGS = {
  behind: { az: 0, d: 7, h: 2.4, ahead: 6 },
  quarter: { az: 35, d: 7.5, h: 2.2, ahead: 5 },
  side: { az: 82, d: 6.5, h: 1.5, ahead: 2 },
  high: { az: 18, d: 14, h: 10, ahead: 14 },
  low: { az: 14, d: 4.2, h: 0.75, ahead: 9 },
  wide: { az: 55, d: 17, h: 5.5, ahead: 10 },
  front: { az: 150, d: 8.5, h: 1.9, ahead: 0 },
  drone: { az: 28, d: 34, h: 17, ahead: 28 },
  vista: { az: 78, d: 58, h: 21, ahead: 24 },
  close: { az: 160, d: 4.2, h: 1.6, ahead: 0 },
  canopy: { az: 10, d: 16, h: 14, ahead: 12 },
};
const ORDER = ['behind', 'quarter', 'side', 'high', 'low', 'wide', 'front', 'drone', 'vista'];
const SIDED = new Set(['quarter', 'side', 'high', 'low', 'wide', 'drone', 'vista', 'canopy']);
const rig = { az: 0, d: 7, h: 2.4, ahead: 6, yaw: 0, y: 0 }, want = Object.assign({}, FRAMINGS.behind);
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), C0 = new THREE.Vector3(), L0 = new THREE.Vector3();
let baseFov = 55, bars = null;
const resting = () => !!(J.moment && J.moment.stop);
const HC = new THREE.Vector3(), HL = new THREE.Vector3(); let HF = 55;
function blocked(x, y, z) {
  if (y < height(x, z) + 0.35) return true;
  for (const t of treeSpots) {
    if (Math.abs(t.x - x) > 6 || Math.abs(t.z - z) > 6) continue;
    const r = (t.type === 'pine' ? 1.4 : 1.7) * t.s;
    if (y > t.y + 0.5 && y < t.y + (t.top || 5.2 * t.s) && (x - t.x) ** 2 + (z - t.z) ** 2 < r * r) return true;
  }
  return false;
}
/** Is the kid hidden from the camera at `c` by a tree (its trunk or its crown) or a rise of the land? */
function hidden(c) {
  const tx = player.x, ty = player.y + 0.9, tz = player.z, far = Math.hypot(c.x - tx, c.z - tz), n = far > 20 ? 14 : 7;
  for (let k = 1; k < n; k++) {
    const u = k / n, x = c.x + (tx - c.x) * u, y = c.y + (ty - c.y) * u, z = c.z + (tz - c.z) * u;
    if (y < height(x, z) + 0.1) return true;
    for (const t of treeSpots) {
      if (Math.abs(t.x - x) > 5 || Math.abs(t.z - z) > 5) continue;
      const d2 = (x - t.x) ** 2 + (z - t.z) ** 2, top = t.y + (t.top || 5.2 * t.s);
      if (y < top && d2 < (0.5 * t.s) ** 2) return true;                                                                 // (the trunk)
      if (y > t.y + 1.6 * t.s && y < top && d2 < ((t.type === 'pine' ? 1.1 : 1.5) * t.s) ** 2) return true;               // (the crown)
    }
  }
  return false;
}
/** How fine the view is past you, looking along a bearing: water, mountains, a grove, the low sun behind it all. */
function sceneryToward(a) {
  const dx = Math.sin(a), dz = Math.cos(a), y0 = height(player.x, player.z);
  let score = 0;
  for (const r of [120, 260, 480, 800]) {
    const x = player.x + dx * r, z = player.z + dz * r, h = height(x, z);
    if (h < 0.2) score += seaAt(x, z) > 0 ? 1.2 : 1.6;           // (a lake or the sea)
    score += clamp((h - y0) / 90, 0, 1.2);                         // (mountains standing up)
    if (groveAt(x, z) > 0.5) score += 0.8;                         // (a blossom grove)
  }
  if (solar.sunElev > -3 && solar.sunElev < 18) { const s = Math.hypot(sunDir.x, sunDir.z) || 1; score += 2.2 * Math.max(0, (dx * sunDir.x + dz * sunDir.z) / s); } // (into the low sun: the golden hour)
  return score;
}
/** Is the land open about you: does it fall away (so a far view shows it)? */
function openView() {
  const y0 = height(player.x, player.z);
  let low = 0; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; low = Math.max(low, y0 - height(player.x + Math.sin(a) * 160, player.z + Math.cos(a) * 160)); }
  return low > 18;
}
/** Does a slope stand up close beside you (a mountainside, a cutting): ground 8 m and more above you within 30 m? */
function walled() {
  const y0 = height(player.x, player.z);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (height(player.x + Math.sin(a) * 30, player.z + Math.cos(a) * 30) - y0 > 8) return true; }
  return false;
}
/** Where the rig puts the camera now, and what it looks at. */
function place(out, look) {
  const a = rig.yaw + Math.PI + (rig.az * Math.PI) / 180, px = AN.x, pz = AN.z, py = AN.y; // (the anchor: following you, not your hops)
  out.set(px + Math.sin(a) * rig.d, 0, pz + Math.cos(a) * rig.d);
  out.y = Math.max(py + rig.h, Math.max(height(out.x, out.z), 0) + 0.6);
  const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw);
  look.set(px + fx * rig.ahead, py + 1.0 + Math.max(0, rig.h - 3) * 0.08, pz + fz * rig.ahead);
}
/** Ease toward another framing (`name`, or one chosen for the moment). */
function nextShot(name) {
  if (reduceMotion) name = 'behind';
  if (!name) {
    const climbing = J.v < 9 && gradeAt(J.s, 10) > 0.08, open = openView(), straight = Math.abs(J.turn) < 0.08;
    const wooded = woodsNear() >= 3, wall = walled();
    let pool;
    if (wooded || wall) pool = ['canopy', 'canopy', 'high', 'drone', 'drone', 'vista']; // (over the trees, clear of the slope)
    else if (climbing) pool = ['low', 'front', 'side', 'quarter', 'high'];
    else {
      pool = ['behind', 'quarter', 'quarter', 'side', 'low', 'high', 'drone'];
      if (open) pool.push('vista', 'vista', 'drone', 'wide', 'wide');
      if (J.tuck > 0.5) pool.push('low', 'low', 'drone');
      if (straight && J.len - J.s > 200) pool.push('front');
    }
    do name = pool[Math.floor(rand() * pool.length)]; while (name === J.shot && pool.length > 1);
  }
  if (name === 'reveal') {
    // after a breather: back and up over the view, the way it opens
    const az = (wrapA(J.restView - rig.yaw) * 180) / Math.PI;
    Object.assign(want, { az, d: 30, h: 16, ahead: 26 });
    J.slow = true;
  } else {
    const F = FRAMINGS[name];
    let sd = 1;
    if (SIDED.has(name)) {
      // the side with the finer view past you
      const look = (s) => sceneryToward(rig.yaw + (F.az * s * Math.PI) / 180); // (the camera on one side looks across you to the other)
      sd = look(1) >= look(-1) ? 1 : -1;
      if (Math.abs(look(1) - look(-1)) < 0.3) sd = rand() < 0.5 ? 1 : -1;
    }
    Object.assign(want, F, { az: F.az * sd });
    J.slow = name === 'vista' || name === 'drone';
  }
  J.shot = name; J.shots.add(name); J.shotT = 0; J.shotLen = name === 'reveal' ? 9 : name === 'vista' ? 8 : 9 + rand() * 6;
}
/** Something happened that the camera answers: a stop for a moment of your own (close on you as you stop). */
function cameraEvent(kind, arg) {
  if (reduceMotion) return;
  const sd = rig.az >= 0 ? 1 : -1; // (round the near way)
  if (kind === 'rest') { Object.assign(want, FRAMINGS.close, { az: 125 * sd }); J.shot = 'close'; J.shots.add('close'); J.shotT = 0; J.shotLen = 99; J.quick = true; J.afterRest = true; }
  // (a moment riding on, pointing or stretching: in close, from a front quarter, so it is seen)
  if (kind === 'near' && !J.held) { Object.assign(want, { az: 120 * sd, d: 6, h: 1.9, ahead: 1 }); J.shot = 'close'; J.shots.add('close'); J.shotT = 0; J.shotLen = arg + 2.5; J.quick = true; J.slow = false; }
}
/**
 * What the camera follows (the owner, 2026-12-04: "why is camera shaking while player is on stairs"; "while in cinematic
 * mode camera should not be affected by player state, it should only follow"): not you but a point gliding along the
 * way where you are, at the height of the ground along it averaged over 12 m and eased. Your hops up the stairs, your
 * jumps and tricks, the weave of a slalom, the height of the board or the skates, a dip in the ground: none of it moves
 * the camera. Only your going along the way does.
 */
const AN = { x: 0, y: 0, z: 0, s: 0, v: 0, on: false };
function anchor(dt) {
  // (how far along: at your speed, eased, so the spurts and pauses of hopping up the stairs are a steady climb; drawn
  // back toward you gently, never far behind or ahead)
  if (!AN.on) { AN.s = J.s; AN.v = J.v; }
  else {
    AN.v = damp(AN.v, J.v, 1.5, dt);
    AN.s += AN.v * dt + (J.s - AN.s) * Math.min(1, dt * 0.8);
    AN.s = clamp(AN.s, J.s - 6, J.s + 3);
  }
  const p = pointAt(AN.s);
  let y = 0; for (const d of [-6, -3, 0, 3, 6]) { const q = pointAt(AN.s + d); y += height(q.x, q.z); }
  y = Math.max(y / 5, 0) + 0.15;
  if (!AN.on) { AN.x = p.x; AN.z = p.z; AN.y = y; AN.on = true; return; }
  AN.x = p.x; AN.z = p.z; AN.y = damp(AN.y, y, 2.5, dt);
}
function cameraHook(dt, camTarget) {
  if (!J.on) return J.hand !== undefined && J.hand < 1 ? handover(dt, camTarget) : false;
  J.shotT += dt; J.held = Math.max(0, J.held - dt);
  if (J.afterRest && !resting()) { J.afterRest = false; nextShot('reveal'); }
  else if (!J.held && J.shotT > J.shotLen && !resting()) nextShot();
  // the rig turns with the way, slowly; its framing eases to the one wanted, and drifts a little
  rig.yaw += wrapA(J.heading - rig.yaw) * Math.min(1, dt * (resting() ? 0.2 : 1.3 * clamp(9 / rig.d, 0.22, 1))); // (a far camera swings round slowly: a long lens's pan)
  const k = Math.min(1, dt * (J.lost > 0 ? 1.2 : J.quick ? 0.9 : J.slow ? 0.25 : 0.45)), drift = reduceMotion ? 0 : Math.sin(J.t * 0.11) * 9 + Math.sin(J.t * 0.047 + 1) * 6;
  const orbit = resting() ? J.moment.t * 14 : 0; // (in a moment's stop, a slow arc round you)
  // (each eased, and no faster than a camera operator would swing or crane: never a whip)
  const ease = (a, b, max) => a + clamp((b - a) * k, -max * dt, max * dt), fast = J.lost > 0 ? 1.7 : J.quick ? 1.6 : 1;
  rig.az = ease(rig.az, want.az + drift + orbit, 45 * fast); rig.d = ease(rig.d, want.d, 7 * fast); rig.h = ease(rig.h, want.h, 5 * fast); rig.ahead = ease(rig.ahead, want.ahead, 8);
  anchor(dt);
  place(V1, V2);
  // (losing sight of you behind a tree or a rise: the rig rises and draws back, the longer the more, till it sees you)
  J.sight = (J.sight || 0) - dt;
  if (J.sight <= 0) {
    J.sight = 0.25;
    const lost = blocked(V1.x, V1.y, V1.z) || hidden(V1);
    J.lost = lost ? (J.lost || 0) + 0.25 : 0;
    if (lost) {
      const more = Math.min(1, J.lost / 2);
      J.slow = false; J.shotLen = Math.max(J.shotLen, J.shotT + 3); // (held a little longer, not for ever: the timer is not restarted)
      Object.assign(want, { az: clamp(want.az, -30, 30), d: Math.max(want.d, 12 + 14 * more), h: Math.max(want.h, 9 + 9 * more), ahead: Math.max(want.ahead, 10) });
      if (J.shot !== 'canopy') { J.shot = 'canopy'; J.shots.add('canopy'); }
    }
    J.quick = lost || (J.quick && J.shotT < 1.5);
  }
  // setting off: from where the camera was to the rig, eased over a second and a half
  J.ease = Math.min(1, (J.ease ?? 1) + dt / 1.5);
  // the camera rides along with you exactly, and glides to the rig's place no faster than a camera could fly: where the
  // rig's place leaps (lifted over a ridge or a cliff's edge, or the framing changed), a glide, never a jump
  const mx = AN.x - (J.px ?? AN.x), my = AN.y - (J.py ?? AN.y), mz = AN.z - (J.pz ?? AN.z);
  J.px = AN.x; J.py = AN.y; J.pz = AN.z;
  if (J.ease < 1) { const e = J.ease * J.ease * (3 - 2 * J.ease); V1.lerpVectors(C0, V1, e); V2.lerpVectors(L0, V2, e); J.cam.copy(V1); J.look.copy(V2); }
  else {
    J.cam.x += mx; J.cam.y += my; J.cam.z += mz;
    const ex = V1.x - J.cam.x, ez = V1.z - J.cam.z, eh = Math.hypot(ex, ez), f = Math.min(1, dt * 5);
    J.lag = Math.hypot(eh, V1.y - J.cam.y);
    const sh = Math.min(eh * f, 12 * dt) / (eh || 1); J.cam.x += ex * sh; J.cam.z += ez * sh;
    // (and above the ground, here and a little ahead of where it is going: rising to it in good time, not at once)
    const vx = dt > 0 ? mx / dt : 0, vz = dt > 0 ? mz / dt : 0;
    const floor = Math.max(height(J.cam.x, J.cam.z), height(J.cam.x + vx * 0.8 + ex * 0.5, J.cam.z + vz * 0.8 + ez * 0.5), height(J.cam.x + vx * 1.6, J.cam.z + vz * 1.6), 0) + 0.6;
    const ty = Math.max(V1.y, floor) - J.cam.y;
    J.cam.y += clamp(ty * f, -10 * dt, 15 * dt);
  }
  J.look.x = damp(J.look.x, V2.x, 10, dt); J.look.y = damp(J.look.y, V2.y, 6, dt); J.look.z = damp(J.look.z, V2.z, 10, dt);
  camera.position.copy(J.cam);
  camera.lookAt(J.look);
  // the lens a little wider at speed, and narrower (a long lens) for a far shot
  const fov = baseFov + (reduceMotion ? 0 : clamp((J.v - 12) / 14, 0, 1) * 7) - (rig.d > 30 ? 10 : rig.d > 15 ? 4 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 2, dt); camera.updateProjectionMatrix(); }
  camTarget.set(AN.x, AN.y + 1.3, AN.z);
  return true;
}
/** The journey over: from the film's camera to where the usual one would be (systems/camera.js), eased over a second and a half. */
function handover(dt, camTarget) {
  J.hand = Math.min(1, J.hand + dt / 1.5);
  const e = J.hand * J.hand * (3 - 2 * J.hand), cp = Math.cos(camState.pitch), d = camState.dist;
  camTarget.set(player.x, player.y + 1.3, player.z);
  V1.set(camTarget.x + Math.sin(camState.yaw) * cp * d, camTarget.y + Math.sin(camState.pitch) * d, camTarget.z + Math.cos(camState.yaw) * cp * d);
  V1.y = Math.max(V1.y, Math.max(height(V1.x, V1.z), 0.05) + 0.4);
  camera.position.lerpVectors(HC, V1, e);
  V2.lerpVectors(HL, camTarget, e); camera.lookAt(V2);
  camera.fov = HF + (baseFov - HF) * e; camera.updateProjectionMatrix();
  return true;
}
/** The film's bars, top and bottom, while you journey. */
function letterbox(on) {
  if (!bars) {
    bars = ['top', 'bottom'].map((side) => { const d = document.createElement('div'); d.className = 'filmbar ' + side; d.setAttribute('aria-hidden', 'true'); document.body.appendChild(d); return d; });
  }
  bars.forEach((d) => d.classList.toggle('on', on && !reduceMotion));
}

/** While planning: the way worked out a few milliseconds a frame. */
function planning() {
  const P = J.plan;
  if (!P) return;
  const t0 = performance.now();
  try {
    for (;;) {
      const r = P.it.next();
      if (r.done) { J.plan = null; begin(P.p, r.value); return; }
      if (performance.now() - t0 > PLAN_MS) return;
    }
  } catch (e) { J.plan = null; console.warn('journey: no way found', e); begin(P.p, null); }
}

/** For tests: how the journey stands. */
export const journeyView = () => ({ planning: !!J.plan, on: J.on, to: J.to && J.to.id, s: Math.round(J.s), len: Math.round(J.len), v: +J.v.toFixed(2), shot: J.shot, gear: J.gear, moment: J.moment && J.moment.kind, hop: !!J.hop, hold: +(J.hold || 0).toFixed(1), lag: +(J.lag || 0).toFixed(1), az: Math.round(rig.az), d: Math.round(rig.d), surface: J.surface, hover: +(J.hover || 0).toFixed(2), thrust: +(J.thrust || 0).toFixed(2), trick: J.trick && J.trick.kind, waved: J.waved.size, tricks: J.done ? Object.assign({}, J.done) : null, shots: J.shots ? [...J.shots] : [], last: lastEnd, pts: J.pts && J.on ? J.pts.length : 0 });
export const journeyPoints = () => (J.pts ? J.pts.map((p) => p.slice()) : []);
export const stopJourney = () => end('stopped');
export const skipJourney = () => end('skip');
export const journeyMoment = (kind) => moment(kind); // (for tools: a moment of your own, now)

/** `bringCompanions(x, z)`: your friend and the dogs that follow you come to where you have got to. */
export function initJourney(bringCompanions) {
  if (bringCompanions) bring = bringCompanions;
  hooks.frame.push(planning);
  hooks.pose.push(pose);
  hooks.camera.unshift(cameraHook);
  const on = () => J.on;
  registerAction({ id: 'journey-jump', key: 'Space', keyLabel: 'Space', score: () => 50, available: on, label: () => 'Jump', run: () => trick('jump') });
  registerAction({ id: 'journey-spin', key: 'KeyR', keyLabel: 'R', score: () => 50, available: on, label: () => 'Spin', run: () => trick('spin') });
  registerAction({ id: 'journey-view', key: 'KeyC', keyLabel: 'C', score: () => 50, available: () => on() && !reduceMotion, label: () => 'Change view', run: () => { const i = ORDER.indexOf(J.shot); nextShot(ORDER[(i + 1) % ORDER.length]); J.quick = true; J.held = 14; } });
  registerAction({ id: 'journey-skip', key: 'KeyT', keyLabel: 'T', score: () => 50, available: () => on() && !J.to.asleep, label: () => 'Arrive now', run: () => end('skip') });
  registerAction({ id: 'journey-stop', key: 'KeyX', keyLabel: 'X', score: () => 50, available: on, label: () => 'Stop here', run: () => end('stopped') });
}
