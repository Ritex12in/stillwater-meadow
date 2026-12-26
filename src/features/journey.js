// Journeys: to a waystone (asleep or not), home or your camp, not at once but along the trails, skating at
// speed, the camera filming it (the owner, 2026-12-03: "instead of teleporting player can now go through walkable path
// with cinematic camera movement not by walking but with skate or other mode with good speed. teleport will also be an
// option"; then "also give actions and animations"; then, after trying it, "i wanted for all", "camera movement need
// more rework", "there is no skate and skate pose and animation", "it skipped trails many times"). The owner chose:
// skating on the ground, at a real speed (CRUISE) and skippable; you watch, and any move key stops you where you are;
// the camera smooth, with few cuts.
//
// The way: core/shape.js journeyWay, along the trails, found over a few frames before you set off. If there is none, you are told so.
// On what you have made yourself (the machines, docs/around-the-world.md): on skates you push, twice as fast as you run; where your pushing cannot
// carry you (a steep climb, sand, snow) they fold away and you go on foot, and on again after it. With the thruster board you hover over all of that, at
// CRUISE. How you stand, push and jump on them is machines/skater.js, where the same rider goes freely too (machines/worn.js). Either comes in a hop,
// spun into being under you, and goes the same way. Stairs you hop, a step or two or more at a time. On skates a tuck and a
// carve; on the board a carve, a manual across a bridge, off a crest a boost into a big air; jumps, spins, grabs and
// kickflips now and then (Space and R too); a slalom through a wood; a wave to the places you pass, and moments of your
// own (a stop to think, a breather looking out at the view, pointing at a lake, a stretch, a wobble after a hard
// landing); a cheer when you arrive. The camera is a film's, and never cuts: a rig about you that eases from one framing
// to the next, far and wide where the land opens, high over the trees in a wood or by a mountainside, choosing the side
// with the finer view (C asks for the next). T passes over the rest of the way: you are there, and the time it takes is gone; X or a move key stops.
import * as THREE from 'three';
import { reduceMotion, freeTravel } from '../core/env.js';
import { damp, clamp, turnTo } from '../core/math.js';
import { journeyWay, groundAt, walkable, landNear, riverNear, height, lakesNear, seaAt, groveAt, crossingAt } from '../core/shape.js';
import { placeOf, spotOf, onRefold } from '../core/fold.js';
import { solar, sunDir } from '../systems/time.js';
import { hooks } from '../core/state.js';
import { camera } from '../core/render.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { camState } from '../systems/input.js';
import { toast, togglePanel } from '../ui/hud.js';
import { treeSpots } from '../world/vegetation.js';
import { travelToPoint, chime } from './waypoints.js';
import { DAY } from '../systems/clock.js';
import { advance, pace } from '../systems/needs.js';
import { owns, ride as riding, getOff, say } from '../systems/ride.js';
import { J, rand, pointAt, headingAt, wrapA, gradeAt, surfaceAt, skateHold, stairsAt, hopStairs, setGear, fresh, clocks, stand, trick, faces, gear, showBoard, putAway, pose, G, AIR, PUSH, THRUST, DRAG, HOVER_DRAG, STAIR_V } from '../machines/skater.js';

/** How fast you go (m/s) with the board; on skates; and, where they cannot go, on foot. */
export const CRUISE = 20, SKATING = 12, RUNNING = 4.8;
const BRAKE = 9, GRIP = 14, PLAN_MS = 8, END_SHORT = 0.3; // (GRIP: how hard a bend may push you sideways, m/s²)
const TO_FEET = 3, TO_SKATES = 6; // (skates you could hold no more than this on: you go on foot; and back on them where you could go this fast)

let bring = () => {}, lastEnd = null;

// ── setting off, and ending ──
// The plane shows the land as it lies about you, and far ahead, across a corner of the sheet, that may be another part of the ball
// once you are nearer (core/fold.js). So a journey knows its goal by its place on the ball, and a way that runs into such a part is found afresh.
const noted = (p) => ({ ...p, on: placeOf(p.x, p.z), by: Number.isFinite(p.ax) ? placeOf(p.ax, p.az) : placeOf(p.x, p.z) }); // (`ax, az`: where you stand when you are there)
const afresh = (p) => { const s = spotOf(p.on), q = spotOf(p.by); return { ...p, ...s, ax: q.x, az: q.z }; };
onRefold((changed) => { if (J.plan) J.plan.cut = true; if (J.on && J.pts.some(([x, z], i) => J.cum[i] > J.s && changed(x, z))) J.cut = true; });
/** Have you what it takes for a journey: skates, or the thruster board (machines/recipes.js)? The map (ui/map.js) asks before it offers one. */
export const journeyReady = () => freeTravel || !!owns('skates') || !!owns('board');
/** Set off for a place (`p` from features/waypoints.js travelPoints). False if you cannot now. */
export function startJourney(p) {
  if (!p || J.plan || J.on) return false;
  if (!journeyReady()) { toast('That is a long way on foot. With skates you could go there along the trails: you make them at a bench.', 4.5); return false; }
  if (riding.on && riding.kind.home === 'worn') getOff(true); // (you have them on already)
  if (!activity.free || player.mode || player.seat) { toast('Finish what you are doing first.', 2.5); return false; }
  togglePanel('mapPanel', false);
  J.plan = { it: journeyWay(player.x, player.z, p), p: noted(p), cut: false };
  toast(`Finding the way to ${p.name}…`, 2);
  return true;
}
function begin(p, w) {
  if (!w || w.pts.length < 2 || !activity.enter('journey')) {
    if (!travelToPoint(p)) toast(`No trail leads to ${p.name} from here.`, 3.5); // (nobody travels at once, but in a test: waypoints.js)
    return;
  }
  const cum = [0];
  for (let i = 1; i < w.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1]));
  Object.assign(J, { on: true, cut: false, to: p, pts: w.pts, cum, len: Math.max(1, cum[cum.length - 1] - (p.kind === 'waystone' ? END_SHORT : 0)), passes: w.passes || [], armed: false, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, quick: false, slow: false, lost: 0, restDone: undefined, afterRest: false, low: undefined, lowAt: 0, jet: !!owns('board') });
  fresh('skates', (Math.round(Math.abs(p.x * 7 + p.z * 13)) % 2147483646) + 1);
  J.waved = new Set(); J.shots = new Set(['behind']);
  baseFov = camera.fov; letterbox(true);
  C0.copy(camera.position); camera.getWorldDirection(L0); L0.multiplyScalar(10).add(C0); J.look.copy(L0); J.ease = 0; J.px = undefined; AN.on = false; // (the camera eases from where it was)
  Object.assign(want, FRAMINGS.behind); Object.assign(rig, FRAMINGS.behind, { yaw: headingAt(0) });
  J.base = J.heading = headingAt(0); player.rot = J.base;
  player.ride = ride; player.slide = null;
  document.body.classList.add('journeying');
  showBoard(true);
  J.surface = surfaceAt(player.x, player.z);
  J.gear = J.jet ? 'board' : holds(0) < TO_FEET ? 'feet' : 'skates'; J.swap = { to: J.gear, t: 0 };
  const km = J.len / 1000;
  toast(`${J.jet ? 'On the board' : 'Skating'} to ${p.name}: ${km < 1 ? Math.round(J.len) + ' m' : km.toFixed(1) + ' km'} along the paths. ${say('T to pass over the rest, X or a move key to stop', 'The stick stops you; a round button passes over the rest')}.`, 5);
}
/** How long the rest of the way takes (hours of the game), at the pace you have kept so far. */
const hoursLeft = () => (J.len - J.s) / (J.t > 15 ? clamp(J.s / J.t, 3, CRUISE) : J.jet ? 16 : 9) * 24 / DAY;
/** The speed skates could hold on what lies just ahead of `s`. */
const holds = (s) => { const q = pointAt(s + 8); return skateHold(Math.max(gradeAt(s, 8), gradeAt(s + 6, 8)), surfaceAt(q.x, q.z)); };
/** End the journey: arrived, stopped where you are, or (`skip`) the rest of the way passed over, its hours gone. */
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
  putAway();
  lastEnd = { how, at: Math.round(J.s), of: Math.round(J.len) };
  if (how === 'skip') { advance(hoursLeft()); travelToPoint({ ...afresh(p), paid: true, how: J.jet ? 'On to' : 'Skating on to' }); return; }
  bring(player.x, player.z);
  if (how === 'arrived') { chime(523); toast(p.kind === 'home' ? `${p.name} · home` : J.jet ? `You have come to ${p.name}.` : `You have skated to ${p.name}.`, 3.5); }
  else if (how !== 'cut') toast('You stop here.', 2);
}

// ── each frame, carried along (characters/player.js calls this in place of walking) ──
// By the forces (the owner, 2026-12-04: "it will be more on physics when to use skate and when to use board"). On skates you push, with a force that
// falls off as you go faster; against you, the slope, the ground's drag (a little on a trail, much in snow, more in sand) and the air. Looking ahead, the
// speed your pushing could hold there is worked out: too slow, and the skates fold away and you go on foot; back on them once the going lets you skate well
// again. The board, once you have built one, has a jet to carry it over all of that. On stairs, on skates or the board, you hop them, one step or two or more at
// a time ("while using skate or board on stairs, player will jump step by step"). And now and then you stop to think, point at what you see,
// stretch, or wobble after a hard landing ("add more personality to character, i liked when character stopped and think").
function ride(dt, input) {
  if (!J.on) return false;
  if (J.cut) { const p = afresh(J.to); end('cut'); startJourney(p); return false; }
  if (input.mag < 0.05) J.armed = true; // (keys held as you set off do not stop you: only one pressed after)
  else if (J.armed) { end('stopped'); return false; }
  clocks(dt);
  const left = J.len - J.s;
  if (J.arrive !== undefined) { J.arrive += dt; J.v = 0; player.move = 0; gear(dt); if (J.arrive > 1.4) { end('arrived'); return false; } return true; }
  // a moment of your own: stopped (a breather, a think) you stand; pointing or stretching you ride on
  if (J.moment && J.moment.stop) { J.moment.t += dt; J.v = damp(J.v, 0, 5, dt); player.move = 0; gear(dt); if (J.moment.t >= J.moment.dur) { J.restDone = J.s; J.moment = null; } return true; }
  // the ground: what it is, looked at now and then; and the gear the going ahead calls for
  J.surfT = (J.surfT || 0) - dt;
  if (J.surfT <= 0) {
    J.surfT = 0.25;
    J.surface = surfaceAt(player.x, player.z);
    const hold = J.hold = holds(J.s);
    J.weak = J.gear === 'skates' && !stairsAt(J.s + 2) && hold < TO_FEET ? (J.weak || 0) + 0.25 : 0;
    J.strong = J.gear === 'feet' && hold > TO_SKATES && J.surface === 'ground' ? (J.strong || 0) + 0.25 : 0;
    if (J.weak >= 0.5 && !J.hop) setGear('feet');
    if (J.strong >= 1 && !J.hop && holds(J.s + 10) > TO_FEET && holds(J.s + 24) > TO_FEET) setGear('skates'); // (not for a few steps of good ground)
  }
  const slope = gradeAt(J.s, 6), onBoard = J.gear === 'board', afoot = J.gear === 'feet', drag = onBoard ? (J.surface === 'ground' ? DRAG.ground : HOVER_DRAG) : DRAG[J.surface];
  // the forces: your push or the jet, against the slope, the ground's drag and the air
  const cruise = onBoard ? CRUISE : afoot ? RUNNING * pace() * clamp(1 - slope * 0.9, 0.45, 1) : SKATING * pace(), pushing = J.v < cruise;
  const drive = !pushing ? 0 : onBoard ? THRUST.a * Math.max(0, 1 - J.v / THRUST.v) : PUSH.a * Math.max(0, 1 - J.v / PUSH.v);
  let a = afoot ? clamp((cruise - J.v) * 3, -6, 4) : drive - G * slope - drag * G - AIR * J.v * J.v;
  // and the limits: no faster round a bend than the grip allows; not too fast down the stairs; slowing to arrive
  let bend = 0; for (let k = 0; k < 4; k++) bend = Math.max(bend, Math.abs(wrapA(headingAt(J.s + (k + 1) * 6, 3) - headingAt(J.s + k * 6, 3))) / 6);
  let cap = Math.min(26, Math.sqrt(GRIP / Math.max(bend, 1e-4)), Math.sqrt(2 * BRAKE * Math.max(0, left)) + 0.3);
  if (!afoot && (J.hop || stairsAt(J.s + 2))) cap = Math.min(cap, STAIR_V);
  J.braking = J.v > cap + 0.5;
  if (J.braking) a = Math.min(a, -BRAKE);
  const least = left < 3 || afoot ? 0 : onBoard && !J.swap ? 4 : 2.5; // (never slower than a roll, but to a stop at the end)
  J.v = clamp(J.v + a * dt, Math.min(least, cap), Math.max(cap, least));
  J.push = damp(J.push, !onBoard && pushing && !J.hop ? 1 : 0.35, 3, dt);
  J.tuck = damp(J.tuck, slope < -0.05 && J.v > (onBoard ? 18 : 13) && !J.hop ? 1 : 0, 3, dt);
  J.phase += dt * (2.2 + J.v * 0.08) * J.push;
  const boost = J.trick && J.trick.boost ? Math.sin(Math.PI * clamp(J.trick.t / J.trick.dur, 0, 1)) : 0;
  J.thrust = damp(J.thrust || 0, onBoard ? Math.max(boost * 1.8, pushing ? 1 : 0.35) : 0, 6, dt);
  J.hover = damp(J.hover || 0, onBoard && J.surface !== 'ground' ? 1 : 0, 3, dt);
  J.s = Math.min(J.len, J.s + J.v * dt);
  // stairs: hops, one, two or more steps at a time by your speed, landing on a step
  if (!afoot && !J.hop && stairsAt(J.s + 0.5) && !J.trick && !J.swap) hopStairs(left);
  if (J.hop) { J.hop.t += dt; J.s = Math.min(J.len, J.hop.s0 + J.hop.L * clamp(J.hop.t / J.hop.dur, 0, 1)); if (J.hop.t >= J.hop.dur) { J.land = 0.22; if (J.hop.n >= 3 && rand() < 0.5) moment('wobble'); J.hop = null; } }
  // a slalom on a straight through a wood: a weave within the trail's width
  const trees = J.v > 9 && bend < 0.02 && !J.hop ? woodsNear() : 0;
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
  stand(dt);
  player.move = afoot ? J.v : 0; player.vx = player.vz = 0; player.slide = null;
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
  if (J.trick || J.gear === 'feet' || J.len - J.s < 30 || J.s < 15 || J.swap || J.hop || (J.moment && J.moment.kind !== 'point')) return;
  const onBoard = J.gear === 'board';
  // a crest: the ground rising, then falling away just ahead, and speed enough: off it
  const now = gradeAt(J.s - 2, 4), next = gradeAt(J.s + 4, 5);
  if (J.v > 9.5 && now > 0.02 && next < -0.08) { trick(onBoard ? (rand() < 0.5 ? 'boost360' : 'boostgrab') : (rand() < 0.45 ? 'air360' : 'grab')); return; }
  // a river just ahead: over it
  const ah = pointAt(J.s + J.v * 0.35), rv = riverNear(ah.x, ah.z);
  if (rv && rv.d < rv.w / 2 + 1 && crossingAt(ah.x, ah.z) === null) { trick(rand() < 0.3 ? 'spin' : 'jump'); return; }
  // a place you pass: a wave
  for (const q of J.passes) {
    const key = q.x + ':' + q.z;
    if (!J.waved.has(key) && Math.hypot(q.x - player.x, q.z - player.z) < 28) { J.waved.add(key); trick('wave'); return; }
  }
  J.nextTrick -= dt;
  if (J.nextTrick <= 0 && Math.abs(J.turn) < 0.25 && Math.abs(slope) < 0.08 && J.v > 9.5) {
    const r = rand();
    trick(onBoard ? (r < 0.35 ? 'kickflip' : r < 0.55 ? 'spin' : r < 0.8 ? 'grab' : 'jump') : (r < 0.35 ? 'spin' : r < 0.65 ? 'grab' : 'jump'));
    J.nextTrick = 9 + rand() * 10;
  }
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
  if (P.cut) { P.p = afresh(P.p); P.it = journeyWay(player.x, player.z, P.p); P.cut = false; }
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
/** It breaks off without a word (you faint: features/sleep.js). */
export const dropJourney = () => end('cut');
export const skipJourney = () => end('skip');
export const journeyMoment = (kind) => moment(kind); // (for tools: a moment of your own, now)

/** `bringCompanions(x, z)`: your friend and the dogs that follow you come to where you have got to. */
export function initJourney(bringCompanions) {
  if (bringCompanions) bring = bringCompanions;
  hooks.frame.push(planning);
  hooks.pose.push(pose);
  hooks.camera.unshift(cameraHook);
  const on = () => J.on, either = () => J.on || J.free, first = (v) => () => say(50, v); // (on a touch screen these are round buttons, and one that you tap again and again keeps its place: the lowest)
  const ICON = { jump: '<path d="M12 16V4M7.500 8.500L12 4l4.500 4.500M5 20h14"/>', spin: '<path d="M18.900 13.500a7 7 0 1 1-1.900-6.300M18.500 3.500v4.500H14"/>', view: '<path d="M4 8h11v9H4zM15 11.500l5-3v8l-5-3"/>', skip: '<path d="M5 6l7 6-7 6zM13 6l7 6-7 6z"/>', stop: '<path d="M7 7h10v10H7z"/>' };
  registerAction({ id: 'journey-jump', icon: () => ICON.jump, key: 'Space', keyLabel: 'Space', score: first(2000), available: either, label: () => 'Jump', run: () => trick('jump') });
  registerAction({ id: 'journey-spin', icon: () => ICON.spin, key: 'KeyR', keyLabel: 'R', score: first(1999), available: either, label: () => 'Spin', run: () => trick(J.gear === 'board' && rand() < 0.5 ? 'kickflip' : 'spin') });
  registerAction({ id: 'journey-view', icon: () => ICON.view, key: 'KeyC', keyLabel: 'C', score: () => 50, available: () => on() && !reduceMotion, label: () => 'Change view', run: () => { const i = ORDER.indexOf(J.shot); nextShot(ORDER[(i + 1) % ORDER.length]); J.quick = true; J.held = 14; } });
  registerAction({ id: 'journey-skip', icon: () => ICON.skip, key: 'KeyT', keyLabel: 'T', score: () => 50, available: on, label: () => { const h = hoursLeft(); return `Pass over the rest (${h < 1 ? Math.max(5, Math.round(h * 12) * 5) + ' min' : h.toFixed(1) + ' h'})`; }, run: () => end('skip') });
  registerAction({ id: 'journey-stop', icon: () => ICON.stop, key: 'KeyX', keyLabel: 'X', score: () => 50, available: on, label: () => 'Stop here', run: () => end('stopped') });
}
