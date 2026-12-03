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
// On the way, three ways of going (the owner: "skates + board + shoes"): skates on the trails; a skateboard with a
// thruster over sand and snow, hovering on its jet; shoes on the stairs. Changing quickly, in a hop: the skates' wheels
// fold into the soles or flick out; the board comes down off the backpack or is stomped up and goes back on it. On
// skates a herringbone up a climb, a plough down one, a tuck, a carve, a grind along the edging stones; on the board a
// carve, a manual across a bridge, off a crest a boost into a big air; jumps, spins, grabs and kickflips now and then
// (Space and R too); a slalom through a wood; a wave to the places you pass and a cheer when you arrive. The camera is a
// film's: a rig about you that eases from one framing to the next, far and wide where the land opens, choosing the side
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
import { gesture } from '../characters/kidpose.js';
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
  trick: null, nextTrick: 8, waved: new Set(), wave: 0, push: 0, tuck: 0, phase: 0, gait: 'skate', gaitT: 0, swap: null, weave: 0, side: 0, lat: 0, rest: 0, land: 0, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, cam: new THREE.Vector3(), look: new THREE.Vector3(), cut: true, seed: 1 };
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
  Object.assign(J, { on: true, to: p, pts: w.pts, cum, len: Math.max(1, cum[cum.length - 1] - (p.kind === 'waystone' ? END_SHORT : 0)), passes: w.passes || [], s: 0, v: 0, t: 0, armed: false, trick: null, nextTrick: 9, wave: 0, push: 1, tuck: 0, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, cut: true, quick: false, slow: false, lost: 0, gait: 'skate', gaitT: 0, swap: null, weave: 0, side: 0, lat: 0, rest: 0, land: 0, arrive: undefined, climbFrom: undefined, restDone: undefined, afterRest: false, grindOk: true, grindTurn: 0, lookAt: null, face: undefined, thrust: 0, hover: 0, surface: 'ground', surfT: 0, manual: false, wasManual: false, seed: (Math.round(Math.abs(p.x * 7 + p.z * 13)) % 2147483646) + 1 });
  J.waved = new Set(); J.done = { jump: 0, spin: 0, wave: 0, grab: 0, air360: 0, kickflip: 0, boost360: 0, boostgrab: 0, off: 0, swap: 0, grind: 0, manual: 0, rest: 0, cheer: 0 }; J.shots = new Set(['behind']);
  baseFov = camera.fov; letterbox(true);
  Object.assign(want, FRAMINGS.behind); Object.assign(rig, FRAMINGS.behind, { yaw: headingAt(0) });
  J.base = J.heading = headingAt(0); player.rot = J.base; J.gy = undefined;
  player.ride = ride; player.slide = null;
  document.body.classList.add('journeying');
  showBoard(true);
  J.surface = surfaceAt(player.x, player.z); J.wheelK = 0; J.boardK = 0; J.softGone = 0;
  J.gait = J.surface === 'ground' ? 'skate' : 'board'; J.swap = { from: 'shoes', to: GEAR[J.gait], t: 0 };
  const km = J.len / 1000;
  toast(`Skating to ${p.name}: ${km < 1 ? Math.round(J.len) + ' m' : km.toFixed(1) + ' km'} along the paths. T to arrive now, X or a move key to stop.`, 5);
}
/** End the journey: arrived, stopped where you are, or (`skip`) carried the rest of the way at once. */
function end(how) {
  if (!J.on) return;
  const p = J.to;
  J.on = false; player.ride = null;
  document.body.classList.remove('journeying');
  letterbox(false); camera.fov = baseFov; camera.updateProjectionMatrix();
  activity.leave('journey');
  if (!walkable(player.x, player.z)) { const q = landNear(player.x, player.z); player.x = q.x; player.z = q.z; }
  player.y = groundAt(player.x, player.z); player.move = 0; player.vx = player.vz = 0;
  player.rot = wrapA(J.base);
  camState.yaw = player.rot + Math.PI; // (the usual camera takes over from behind you)
  showBoard(false); skates(0);
  lastEnd = { how, at: Math.round(J.s), of: Math.round(J.len) };
  if (how === 'skip') { travelToPoint(p); return; }
  bring(player.x, player.z);
  if (how === 'arrived') { chime(523); toast(p.kind === 'home' ? `${p.name} · home` : `You have skated to ${p.name}.`, 3.5); }
  else toast('You stop here.', 2);
}

// ── each frame, carried along (characters/player.js calls this in place of walking) ──
// Three ways of going, as the ground has it (the owner, 2026-12-04: "a skateboard which has thruster, walking only on
// stairs, sands and snow need skateboard thrust because can't skate on it"; asked, "skates + board + shoes"):
//   - skates on the trails: pushing off and gliding, a tuck downhill, a carve in a fast bend; up a moderate climb a
//     herringbone, down one a plough; down the stairs, now and then a grind along the edging stones;
//   - the thruster board over sand and snow, where wheels will not run: hovering on its jet, kicking up a spray;
//   - shoes on the stairs (world/trailstones.js lays them where a trail is steep): you jog them.
// Changing is quick (the owner chose "quick and stylish"): the skates' wheels fold up into your soles with a hop, or
// flick out again with a stamp; the board, carried on your backpack, swings down under your feet as you hop, or is
// stomped up by its tail and goes back on the pack. At the top of a long climb, a breather, looking out over the view.
const STAIRS = 0.2, HERRING = 0.12, SPEED = { herring: 5.5, plough: 8, grind: 7.5, walk: 5, hover: 17, down: 26 }, ACCEL = 5;
const GEAR = { skate: 'skates', herring: 'skates', plough: 'skates', grind: 'skates', board: 'board', walk: 'shoes' };
/** The rise of the ground along the way, from `s` over `d` metres (signed: up is +). */
function gradeAt(s, d = 5) {
  const a = pointAt(s), b = pointAt(s + d);
  return (height(b.x, b.z) - height(a.x, a.z)) / d;
}
/** Is there a run of edging stones beside the way at `s` (world/trailstones.js puts them where the ground falls away), and on which side (+1 left, -1 right, 0 none)? */
function edgeSide(s) {
  const p = pointAt(s), h = headingAt(s, 3), nx = Math.cos(h), nz = -Math.sin(h), hp = height(p.x, p.z);
  for (const sd of [1, -1]) if (hp - height(p.x + nx * sd * 3.6, p.z + nz * sd * 3.6) > 0.9) return sd;
  return 0;
}
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** What the ground is under you: sand (the desert, a beach), snow, or ground skates will run on. */
function surfaceAt(x, z) {
  const h = height(x, z), B = biomesAt(x, z, h);
  if (Math.max(B.desert * (1 - smoothstep(55, 110, h)), B.beach) > 0.5) return 'sand'; // (a trail over sand is sand still)
  if (snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))) > 0.5) return 'snow';
  return 'ground';
}
function setGait(g) {
  if (g === J.gait) return;
  const was = J.gait, from = GEAR[was], to = GEAR[g];
  J.gait = g; J.gaitT = 0;
  if (from !== to) { J.swap = { from, to, t: 0 }; J.done.swap++; if (to === 'shoes') J.done.off++; }
  if (g === 'grind') { J.done.grind++; J.grindSide = edgeSide(J.s) || 1; }
  if (g === 'walk' || g === 'herring') J.climbFrom = J.climbFrom ?? height(player.x, player.z);
}
/** The gait the ground ahead calls for. */
function gaitWanted() {
  const g = gradeAt(J.s + 1.5, 5), steepest = (m) => { let x = -1; for (let d = 0; d < m; d += 5) x = Math.max(x, Math.abs(gradeAt(J.s + d, 5))); return x; };
  if (J.surface !== 'ground') return 'board';
  if (J.gait === 'board' && J.softGone < 0.8) return 'board'; // (off the sand or the snow for a moment only: kept on)
  let want = g > STAIRS || g < -STAIRS ? 'walk' : g > HERRING ? 'herring' : g < -HERRING ? 'plough' : 'skate';
  if (want === 'walk' && g < 0 && J.grindOk && J.gait !== 'walk' && GEAR[J.gait] === 'skates' && edgeSide(J.s + 3) && J.v > 6) want = 'grind';
  if (J.gait === 'grind' && (want === 'walk' || want === 'plough') && edgeSide(J.s + 3)) want = 'grind';
  // (once on foot, kept on foot till the stairs are done for 40 m; up a herringbone, till the climb eases for 30)
  if (J.gait === 'walk' && want !== 'walk' && steepest(40) > STAIRS - 0.06) want = 'walk';
  if (J.gait === 'herring' && want === 'skate' && steepest(30) > HERRING - 0.03) want = 'herring';
  return want;
}
function ride(dt, input) {
  if (!J.on) return false;
  if (input.mag < 0.05) J.armed = true; // (keys held as you set off do not stop you: only one pressed after)
  else if (J.armed) { end('stopped'); return false; }
  J.t += dt; J.gaitT += dt;
  const left = J.len - J.s;
  if (J.arrive !== undefined) { J.arrive += dt; J.v = 0; player.move = 0; gear(dt); if (J.arrive > 1.3) { end('arrived'); return false; } return true; }
  if (J.rest > 0) { J.rest -= dt; J.v = damp(J.v, 0, 6, dt); player.move = 0; gear(dt); if (J.rest <= 0) { J.rest = 0; J.restDone = J.s; } return true; }
  // the ground: what it is (looked at now and then); the gait it calls for, held a while once taken
  J.surfT = (J.surfT || 0) - dt;
  if (J.surfT <= 0) { J.surfT = 0.3; J.surface = surfaceAt(player.x, player.z); }
  J.softGone = J.surface === 'ground' ? (J.softGone || 0) + dt : 0;
  const want = gaitWanted();
  if (want !== J.gait && (J.gaitT > (J.gait === 'walk' ? 0.9 : 0.6) || want === 'walk' || want === 'grind' || want === 'board')) setGait(want);
  // the top of a long climb: a breather (not near the end, not twice close together)
  if (J.gait !== 'walk' && J.gait !== 'herring' && J.climbFrom !== undefined && Math.max(gradeAt(J.s, 20), gradeAt(J.s + 20, 20)) < 0.05) {
    const rose = height(player.x, player.z) - J.climbFrom;
    if (rose > 18 && left > 80 && J.s - (J.restDone ?? -1e9) > 400) { J.rest = 2.6; J.done.rest++; J.restView = viewDir(); cameraEvent('rest'); }
    J.climbFrom = undefined;
  }
  // how fast
  let bend = 0; for (let k = 0; k < 4; k++) bend = Math.max(bend, Math.abs(wrapA(headingAt(J.s + (k + 1) * 6, 3) - headingAt(J.s + k * 6, 3))) / 6);
  const slope = gradeAt(J.s, 10), onBoard = J.gait === 'board';
  let target;
  if (J.gait === 'skate') target = slope < -0.03 ? Math.min(SPEED.down, CRUISE * (1 - slope * 3)) : CRUISE * clamp(1 - slope * 3, 0.55, 1);
  else if (onBoard) target = SPEED.hover * clamp(1 - Math.max(0, slope) * 1.5, 0.6, 1);
  else target = SPEED[J.gait];
  if (J.gait === 'skate' || onBoard) target = Math.min(target, Math.sqrt(GRIP / Math.max(bend, 1e-4))); // (round a bend no faster than the grip allows)
  if (J.swap && J.swap.t < 0.5) target = Math.min(target, 4);
  target = Math.min(target, Math.sqrt(2 * BRAKE * Math.max(0, left)) + 0.3);
  const accel = J.gait === 'walk' ? 3 : onBoard ? 7 : ACCEL;
  J.v = J.v < target ? Math.min(target, J.v + accel * dt) : Math.max(target, J.v - BRAKE * dt);
  J.push = damp(J.push, J.gait === 'skate' && (J.v < target - 0.5 || slope > 0.04) ? 1 : 0.15, 3, dt);
  J.tuck = damp(J.tuck, (J.gait === 'skate' || onBoard) && slope < -0.05 && J.v > CRUISE * 0.75 ? 1 : 0, 3, dt);
  J.phase += dt * (J.gait === 'herring' ? 5.2 : (2.2 + J.v * 0.08) * J.push);
  // the jet: hard over sand and snow and in a boost, off unless on the board
  const boost = J.trick && J.trick.boost ? Math.sin(Math.PI * clamp(J.trick.t / J.trick.dur, 0, 1)) : 0;
  J.thrust = damp(J.thrust || 0, onBoard && J.boardK > 0.9 ? Math.max(1, boost * 1.8) : 0, 6, dt);
  J.hover = damp(J.hover || 0, onBoard && J.boardK > 0.9 ? 1 : 0, 3, dt);
  J.s = Math.min(J.len, J.s + J.v * dt);
  if (J.swap) { J.swap.t += dt; if (J.swap.t > 0.6) J.swap = null; }
  // a slalom on a straight through a wood: a weave within the trail's width
  const trees = J.v > 12 && bend < 0.02 && (J.gait === 'skate' || onBoard) ? woodsNear() : 0;
  J.weave = damp(J.weave, trees >= 3 ? 1 : 0, 1.5, dt);
  const p = pointAt(J.s), hd = headingAt(J.s, 6), nx = Math.cos(hd), nz = -Math.sin(hd);
  let side = J.weave * Math.sin(J.t * 2.1) * 0.75;
  if (J.gait === 'grind') side = J.grindSide * 1.95; // (out along the edging stones)
  J.side = damp(J.side, side, 5, dt);
  player.x = p.x + nx * J.side; player.z = p.z + nz * J.side;
  // which way: the way's own, eased (and the weave's); on the board across it, front foot forward; a grind side on
  const was = J.base;
  J.base = turnTo(J.base, hd + (J.weave ? Math.cos(J.t * 2.1) * 0.25 * J.weave : 0), dt * 6);
  J.turn = damp(J.turn, dt > 0 ? wrapA(J.base - was) / dt : 0, 6, dt);
  J.lat = J.v * J.v * bend;
  J.heading = wrapA(J.heading + wrapA(headingAt(J.s, 14) - J.heading) * Math.min(1, dt * 2)); // (the camera's, steadier)
  tricks(dt, slope);
  const T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, spin = T && T.spin ? u * u * (3 - 2 * u) * Math.PI * 2 * T.spin : 0;
  const stance = onBoard ? -Math.PI / 2 : J.gait === 'grind' ? J.grindSide * 1.35 : 0;
  J.face = J.face === undefined ? J.base + stance : J.face + wrapA(J.base + stance - J.face) * Math.min(1, dt * 8);
  player.rot = J.face + spin;
  // how high you stand: on the skates' wheels, on the board's deck (higher still hovering), on your soles
  const here = groundAt(player.x, player.z), hop = T && T.h ? 4 * T.h * u * (1 - u) : 0;
  const swapHop = J.swap ? Math.sin(Math.PI * clamp(J.swap.t / 0.6, 0, 1)) * 0.4 : 0;
  const up = J.gait === 'walk' ? 0 : onBoard ? BOARD_UP * BS + 0.02 + HOVER * J.hover + Math.sin(J.t * 3.1) * 0.025 * J.hover : (J.gait === 'grind' ? 0.3 : 0) + LIFT * J.wheelK;
  J.gy = J.gy === undefined || Math.abs(J.gy - here - up) > 0.4 ? here + up : damp(J.gy, here + up, 30, dt);
  player.y = J.gy + hop + swapHop;
  J.land = Math.max(0, (J.land || 0) - dt);
  player.move = J.gait === 'walk' ? 2.7 + Math.min(1.6, J.v * 0.4) : 0;
  player.vx = player.vz = 0; player.slide = null;
  J.lookAt = lookTarget();
  gear(dt);
  if (J.s >= J.len - 0.01 && J.v < 0.6) { J.arrive = 0; J.done.cheer++; if (GEAR[J.gait] !== 'shoes') J.swap = { from: GEAR[J.gait], to: 'shoes', t: 0 }; J.gait = 'walk'; return true; }
  return true;
}
/** How many trees stand within 9 m of you (for the slalom: a wood to weave through). */
function woodsNear() { let n = 0; for (const t of treeSpots) if (Math.abs(t.x - player.x) < 9 && Math.abs(t.z - player.z) < 9) n++; return n; }
/** A lake or a place off to the side, near enough to turn your head to: its bearing from the way you go, or null. */
function lookTarget() {
  if (J.trick || J.gait === 'grind') return null;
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
  if (J.trick) { J.trick.t += dt; if (J.trick.t >= J.trick.dur) { if (J.trick.h > 0.6) J.land = 0.3; J.trick = null; } }
  J.wave = damp(J.wave, J.trick && J.trick.kind === 'wave' ? 1 : 0, 6, dt);
  J.manual = J.gait === 'board' && !J.trick && crossingAt(player.x, player.z) !== null; // (across a bridge on the back wheels)
  if (J.manual && !J.wasManual) J.done.manual++;
  J.wasManual = J.manual;
  const free = J.gait === 'skate' || (J.gait === 'board' && J.boardK > 0.95);
  if (J.trick || J.len - J.s < 30 || J.s < 15 || !free || J.swap) return;
  const onBoard = J.gait === 'board';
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
  if (J.nextTrick <= 0 && Math.abs(J.turn) < 0.25 && Math.abs(slope) < 0.08 && J.v > (onBoard ? 12 : CRUISE * 0.7)) {
    const r = rand();
    trick(onBoard ? (r < 0.35 ? 'kickflip' : r < 0.55 ? 'spin' : r < 0.8 ? 'grab' : 'jump') : (r < 0.35 ? 'spin' : r < 0.65 ? 'grab' : 'jump'));
    J.nextTrick = 9 + rand() * 10;
  }
}
function trick(kind) {
  const free = J.gait === 'skate' || (J.gait === 'board' && J.boardK > 0.95);
  if (!J.on || J.trick || (!free && kind !== 'wave') || J.rest > 0 || J.arrive !== undefined || J.swap) return;
  if (kind === 'wave' && J.gait === 'walk') return;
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
// across; a carve leaning deep into a fast bend, a hand trailing by the ground; a herringbone up a climb, skates in a V;
// a plough down one, toes in; a grind side on along the edging stones. On the board, across it, front foot forward,
// looking over the front shoulder; a carve, a tuck, a manual; in the air a grab, a kickflip under you, a boost on the
// jet with the front arm thrown forward. On foot, the walk. Between them a hop, knees drawn up, the board coming down
// from the pack (or going back up to it) over your shoulder. Arriving, a cheer; at the top of a climb, a breather.
function pose() {
  if (!J.on || !hero) return;
  poseBody();
  feet();
}
function poseBody() {
  const k = hero, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.h ? Math.sin(Math.PI * u) : 0;
  const head = (base = 0) => { const look = J.lookAt !== null && J.lookAt !== undefined ? clamp(J.lookAt, -0.9, 0.9) : 0; k.head.rotation.y = lerp(k.head.rotation.y, base + look, 0.5); };
  if (J.arrive !== undefined) { gesture(k, 'cheer', Math.min(1, J.arrive * 3), player.t || 0); return; }
  if (J.rest > 0) {
    const w = Math.min(1, (2.6 - J.rest) * 2) * Math.min(1, J.rest * 2), a = wrapA(J.restView - player.rot);
    k.head.rotation.y = lerp(k.head.rotation.y, clamp(a, -1.1, 1.1), w);
    k.chest.rotation.y = lerp(k.chest.rotation.y, clamp(a, -1.1, 1.1) * 0.35, w);
    k.arms[1].rotation.x = lerp(k.arms[1].rotation.x, -2.2, w); k.arms[1].rotation.z = lerp(k.arms[1].rotation.z, 0.35, w); k.elbows[1].rotation.x = lerp(k.elbows[1].rotation.x, -1.9, w); // (a hand to the brow)
    k.arms[0].rotation.z = lerp(k.arms[0].rotation.z, -0.35, w); k.elbows[0].rotation.x = lerp(k.elbows[0].rotation.x, -1.2, w);                                           // (the other on the hip)
    return;
  }
  if (J.swap) {
    // the change: a hop, knees up; stomping the board's tail and reaching back for it, or reaching up to bring it down
    const w = Math.sin(Math.PI * clamp(J.swap.t / 0.6, 0, 1));
    k.knees.forEach((kn) => { kn.rotation.x = lerp(kn.rotation.x, 1.2, w); }); k.legs.forEach((l) => { l.rotation.x = lerp(l.rotation.x, -0.7, w); });
    k.body.position.y -= 0.05 * w;
    if (J.swap.to === 'board' || J.swap.from === 'board') { k.arms[0].rotation.x = lerp(k.arms[0].rotation.x, -2.4, w); k.arms[0].rotation.z = lerp(k.arms[0].rotation.z, -0.5, w); k.elbows[0].rotation.x = lerp(k.elbows[0].rotation.x, -0.6, w); } // (a hand back over the shoulder to the board on the pack)
    else k.arms.forEach((a, i) => { a.rotation.z = lerp(a.rotation.z, (i ? 1 : -1) * 0.9, w); }); // (arms out: the wheels folding or flicking out)
    return;
  }
  if (J.gait === 'walk') {
    // jogging the stairs, leaning into the slope
    k.chest.rotation.x += clamp(gradeAt(J.s, 4) * 0.8, -0.3, 0.35);
    head();
    return;
  }
  if (J.gait === 'board') { onBoard(); return; }
  const s = Math.sin(J.phase), push = J.push * (1 - air), tuck = J.tuck * (1 - air);
  const carve = clamp((J.lat - 6) / 8, 0, 1) * (1 - air), lean = clamp(-J.turn * 0.25, -0.4, 0.4) * (1 + carve * 0.6);
  const balance = clamp(Math.abs(J.turn) * 0.9, 0, 1), sway = s * 0.12 * push, land = clamp(J.land / 0.3, 0, 1);
  const B = 0.12 + 0.06 * tuck; // (the hips tip forward a little; the thighs are turned back by as much, so they stay under you)
  if (J.gait === 'herring') {
    // the herringbone: skates in a V, toes out, short steps up the slope, each foot lifted and set down in turn
    k.legs.forEach((leg, i) => {
      const sd = i ? 1 : -1, step = Math.max(0, i ? -s : s);
      leg.rotation.set(-0.5 - B - step * 0.55, sd * 0.55, sd * 0.28);
      k.knees[i].rotation.x = 0.95 + step * 0.5;
    });
    k.body.position.y += -0.1; k.body.rotation.x = B; k.body.rotation.z = s * 0.1;
    k.chest.rotation.x = 0.5; k.chest.rotation.y = -s * 0.25;
    k.arms.forEach((a, i) => { const sd = i ? 1 : -1; a.rotation.x = (i ? s : -s) * 0.9 - 0.2; a.rotation.z = sd * 0.35; k.elbows[i].rotation.x = -1.1; });
    head();
    return;
  }
  if (J.gait === 'plough') {
    // the plough: feet wide, toes turned in, knees bent, weight back, arms out
    k.legs.forEach((leg, i) => { const sd = i ? 1 : -1; leg.rotation.set(-0.45 - B, -sd * 0.38, sd * 0.32); k.knees[i].rotation.x = 0.85 + 0.08 * Math.sin(J.t * 17 + i); }); // (a judder, the wheels scrubbing)
    k.body.position.y += -0.12; k.body.rotation.x = B; k.chest.rotation.x = 0.12;
    k.arms.forEach((a, i) => { const sd = i ? 1 : -1; a.rotation.x = -0.6; a.rotation.z = sd * 0.95; k.elbows[i].rotation.x = -0.3; });
    head();
    return;
  }
  if (J.gait === 'grind') {
    // the grind: side on along the edging stones, knees bent, arms spread for balance, wobbling
    const wob = Math.sin(J.t * 9) * 0.06;
    k.legs.forEach((leg, i) => { const sd = i ? 1 : -1; leg.rotation.set(-0.35 + sd * 0.35, 0, sd * 0.12); k.knees[i].rotation.x = 0.8; });
    k.body.position.y += -0.1; k.body.rotation.z = wob; k.chest.rotation.x = 0.25; k.chest.rotation.y = -J.grindSide * 0.9;
    k.arms.forEach((a, i) => { const sd = i ? 1 : -1; a.rotation.x = -0.2 + wob; a.rotation.z = sd * 1.45; k.elbows[i].rotation.x = -0.15; });
    k.head.rotation.y = -J.grindSide * 1.0;
    return;
  }
  // skating: the stroke and the glide; a carve leaning deep into a fast bend, the inside hand trailing down by the ground
  k.legs.forEach((leg, i) => {
    const sd = i ? 1 : -1, out = Math.max(0, i ? -s : s) * push * (1 - carve);  // (this leg pushing: out to its side and back)
    const grabL = T && T.grab && i === 0 ? air : 0;
    leg.rotation.set(-0.55 - B + out * 0.95 - 0.3 * tuck - 0.75 * air - 0.35 * grabL, 0, sd * out * 0.55);
    k.knees[i].rotation.x = 1.15 - out * 0.9 + 0.35 * tuck + 0.75 * air + 0.4 * carve + 0.6 * land + 0.5 * grabL;
  });
  k.body.position.y += -0.12 - 0.06 * tuck + 0.05 * air - 0.08 * carve - 0.1 * land;
  k.body.rotation.x = B;
  k.body.rotation.z = lean + sway * 0.5;
  k.body.rotation.y = sway * 0.6;
  k.chest.rotation.x = 0.42 + 0.22 * tuck - 0.3 * air + 0.15 * carve + 0.25 * land;
  k.chest.rotation.y = -sway * 1.4;
  const inside = J.turn > 0 ? 0 : 1; // (which hand is on the inside of the bend)
  k.arms.forEach((a, i) => {
    const sd = i ? 1 : -1, sw = (i ? s : -s) * 0.75 * push;
    a.rotation.x = lerp(lerp(-sw, 1.1, tuck), -0.5, air);
    a.rotation.z = sd * lerp(lerp(0.25 + 1.05 * balance + Math.max(0, sw) * 0.25, 0.3, tuck), 1.9, air);
    k.elbows[i].rotation.x = lerp(lerp(-0.55, -0.2, tuck), -0.1, air);
    if (carve > 0.01) {
      if (i === inside) { a.rotation.x = lerp(a.rotation.x, 0.5, carve); a.rotation.z = lerp(a.rotation.z, sd * 0.15, carve); k.elbows[i].rotation.x = lerp(k.elbows[i].rotation.x, 0, carve); } // (the hand down, trailing by the ground)
      else { a.rotation.x = lerp(a.rotation.x, -1.2, carve); a.rotation.z = lerp(a.rotation.z, sd * 1.3, carve); }                                                                  // (the other up and out)
    }
    if (T && T.grab && i === 0) { a.rotation.x = lerp(a.rotation.x, 0.9, air); a.rotation.z = lerp(a.rotation.z, sd * 0.2, air); k.elbows[i].rotation.x = lerp(k.elbows[i].rotation.x, -0.6, air); } // (a hand reaching down to the skate)
  });
  k.head.rotation.x = -0.28 - 0.12 * tuck + 0.15 * air;           // (looking ahead, not at the ground)
  head();
  if (J.wave > 0.01) gesture(k, 'wave', J.wave, player.t || 0);
}
/** On the board. */
function onBoard() {
  const k = hero, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.h ? Math.sin(Math.PI * u) : 0;
  const head = (base = 0) => { const look = J.lookAt !== null && J.lookAt !== undefined ? clamp(J.lookAt, -0.9, 0.9) : 0; k.head.rotation.y = lerp(k.head.rotation.y, base + look, 0.5); };
  const tuck = J.tuck * (1 - air), land = clamp(J.land / 0.3, 0, 1), carve = clamp((J.lat - 6) / 8, 0, 1) * (1 - air);
  const lean = clamp(J.turn * 0.32, -0.45, 0.45) * (1 + carve * 0.5); // (toes or heels into the bend)
  const slide = 0, grind = 0, manual = J.manual ? 1 : 0, boost = T && T.boost ? air : 0;
  const crouch = 0.75 + 0.35 * tuck + 0.25 * carve + 0.55 * land + 0.8 * air + 0.2 * grind + 0.2 * slide;
  // legs: apart along the board, the front (left) one forward of you, knees bent
  k.legs[0].rotation.set(-0.35 - 0.3 * tuck - 0.6 * air - (T && T.grab ? 0.3 * air : 0), 0, -0.3 - 0.06 * air);
  k.legs[1].rotation.set(-0.35 - 0.3 * tuck - 0.6 * air - 0.25 * manual, 0, 0.3 + 0.06 * air + (T && T.flip ? 0.25 * air : 0));
  k.knees[0].rotation.x = crouch; k.knees[1].rotation.x = crouch - 0.2 * manual;
  k.body.position.y += -0.1 - 0.06 * tuck - 0.08 * carve - 0.1 * land;
  k.body.rotation.x = lean * 0.6 - 0.28 * slide - 0.15 * manual;
  k.body.rotation.z = Math.sin(J.t * 1.3) * 0.03 * (1 - air);
  k.body.rotation.y = 0;
  // the chest turned toward the way, the head looking along it over the front shoulder
  k.chest.rotation.x = 0.22 + 0.3 * tuck + lean * 0.4 + 0.15 * carve - 0.25 * slide - 0.1 * manual + 0.2 * land;
  k.chest.rotation.y = 0.45 + 0.2 * tuck;
  k.head.rotation.x = -0.15 - 0.1 * tuck;
  head(1.0);
  // arms: the front one out toward the way, the back one behind
  k.arms[1].rotation.set(-0.35 - 1.2 * boost, 0, 1.0 - 0.5 * tuck + 0.3 * grind);
  k.elbows[1].rotation.x = -0.35 + 0.25 * boost;
  k.arms[0].rotation.set(0.35 + 0.5 * tuck, 0, -0.85 - 0.3 * grind);
  k.elbows[0].rotation.x = -0.45;
  if (carve > 0.01) { k.arms[0].rotation.x = lerp(k.arms[0].rotation.x, 1.0, carve); k.arms[0].rotation.z = lerp(k.arms[0].rotation.z, -0.2, carve); k.elbows[0].rotation.x = lerp(k.elbows[0].rotation.x, 0, carve); } // (a hand trailing by the ground)
  if (slide) { k.arms[1].rotation.x = -0.9; k.arms[1].rotation.z = 0.6; k.arms[0].rotation.x = -0.6; k.arms[0].rotation.z = -0.6; }
  if (T && T.grab) { k.arms[0].rotation.x = lerp(k.arms[0].rotation.x, 1.25, air); k.arms[0].rotation.z = lerp(k.arms[0].rotation.z, -0.05, air); k.elbows[0].rotation.x = lerp(k.elbows[0].rotation.x, -0.3, air); } // (a hand down to the board)
  if (J.wave > 0.01) gesture(k, 'wave', J.wave, player.t || 0);
}
/**
 * Your feet where they stand (the owner, 2026-12-04: "foot with skate going down in ground while skating"; "make sure
 * board stays above ground"): with the pose set, on skates the lowest wheel against the ground under it, on the board
 * the lower sole against its deck, and you raised or lowered to stand there (not in the air of a trick, nor in a change).
 */
const W0 = new THREE.Vector3();
function feet() {
  if (!hero || (J.trick && J.trick.h) || J.swap || J.gait === 'walk') return;
  hero.root.updateMatrixWorld(true);
  const R = hero.root.position;
  if (J.gait === 'board') {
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
    const x = player.x + (W0.x - R.x), z = player.z + (W0.z - R.z), bottom = player.y + (W0.y - R.y) - 0.045;
    need = Math.max(need, groundAt(x, z) - bottom);
  }
  if (need > -Infinity) player.y += clamp(need, -0.05, 0.3);
}

// ── the gear: the skates' wheels in your soles, the board on your pack or under your feet ──
const LIFT = 0.09; // (how much the skates lift you)
const wheelGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14).rotateZ(Math.PI / 2), wheelMat = new THREE.MeshStandardMaterial({ color: '#f2c84c', roughness: 0.5 });
const hubGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.034, 8).rotateZ(Math.PI / 2), hubMat = new THREE.MeshStandardMaterial({ color: '#e8eaee', metalness: 0.6, roughness: 0.3 });
const frameGeo = new THREE.BoxGeometry(0.05, 0.035, 0.4), frameMat = new THREE.MeshStandardMaterial({ color: '#3a3f4b', roughness: 0.45, metalness: 0.3 });
const strapGeo = new THREE.TorusGeometry(0.075, 0.016, 6, 16).rotateX(Math.PI / 2), strapMat = new THREE.MeshStandardMaterial({ color: '#e0505f', roughness: 0.5 });
/** The skates, made once for each rig: a frame and four wheels under each sole, a strap at the ankle; they fold away (`k` 0) into the sole. */
function skates(k) {
  if (!hero) return;
  if (!hero.inline) {
    const F = -hero.dims.shin;
    hero.inline = hero.knees.map((kn) => {
      const g = new THREE.Group(), f = new THREE.Mesh(frameGeo, frameMat), st = new THREE.Mesh(strapGeo, strapMat);
      f.position.set(0, -0.02, 0.06); g.add(f);
      st.position.set(0, 0.16, 0.0); g.add(st);
      for (let i = 0; i < 4; i++) { const z = -0.08 + i * 0.095, w = new THREE.Mesh(wheelGeo, wheelMat), h = new THREE.Mesh(hubGeo, hubMat); w.position.set(0, -0.05, z); h.position.copy(w.position); g.add(w, h); g.userData.wheels = (g.userData.wheels || []).concat(w); }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      g.position.set(0, F, 0); // (the group at the sole: folding it shrinks it up into the shoe)
      kn.add(g);
      return g;
    });
  }
  for (const g of hero.inline) { g.visible = k > 0.02; g.scale.set(1, Math.max(0.02, k), Math.max(0.3, k)); }
}
/** Each frame: the skates' wheels out or folded, the board on your pack or under your feet (or flying between), the jet, the spray. */
function gear(dt) {
  const G = GEAR[J.gait], swapK = J.swap ? clamp(J.swap.t / 0.45, 0, 1) : 1;
  J.wheelK = damp(J.wheelK ?? 1, G === 'skates' && swapK > 0.5 ? 1 : 0, 14, dt); // (folding at the top of the hop, out again as you land)
  skates(J.arrive !== undefined ? Math.max(0, 1 - J.arrive * 3) * J.wheelK : J.wheelK);
  if (hero && hero.inline) for (const gr of hero.inline) for (const w of gr.userData.wheels) w.rotation.x -= (G === 'skates' ? J.v : 0) * dt / 0.045; // (the wheels turn as you go)
  J.boardK = damp(J.boardK ?? 0, G === 'board' ? 1 : 0, 9, dt);
  placeBoard(dt);
}
/** The board on your back: on the pack, standing up, its deck outward. */
const BE = new THREE.Euler(0, 0, 0, 'YXZ'), BW = new THREE.Vector3(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), PA = new THREE.Vector3(), PB = new THREE.Vector3();
function backPose(pos, q) {
  const r = player.rot;
  pos.set(player.x - Math.sin(r) * 0.2, player.y + 0.88, player.z - Math.cos(r) * 0.2); // (strapped close on the pack)
  BE.set(-Math.PI / 2, r, 0.35); q.setFromEuler(BE);
}
/** The board under your feet: pitched to the slope, rolled in a carve, flipped in a kickflip, round in a 360, nose up in a manual. */
function feetPose(pos, q) {
  const T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0;
  const here = groundAt(player.x, player.z), slope = gradeAt(J.s - 0.5, 1.5);
  let yaw = J.base, pitch = -Math.atan(slope), roll = clamp(J.turn * 0.25, -0.35, 0.35);
  if (T && T.flip) roll += u * Math.PI * 2 * T.flip;
  if (T && T.spin) yaw += u * u * (3 - 2 * u) * Math.PI * 2 * T.spin;
  if (T && T.kind === 'jump') pitch += Math.sin(Math.PI * 2 * u) * 0.35;
  if (J.manual) pitch += 0.28;
  const hop = T && T.h ? 4 * T.h * u * (1 - u) : 0;
  pos.set(player.x, Math.max(here + HOVER * J.hover, J.gy - BOARD_UP * BS - 0.02) + hop * (T && T.grab ? 0.92 : 1), player.z);
  BE.set(pitch, yaw, roll); q.setFromEuler(BE);
}
function placeBoard(dt) {
  if (!board.g) return;
  const k = J.boardK;
  if (k > 0.999) feetPose(board.g.position, board.g.quaternion);
  else if (k < 0.001) backPose(board.g.position, board.g.quaternion);
  else {
    // flying between: from the pack, over your shoulder in an arc and turning over, to under your feet (or back)
    backPose(PA, QA); feetPose(PB, QB);
    board.g.position.lerpVectors(PA, PB, k); board.g.position.y += Math.sin(Math.PI * k) * 0.55;
    board.g.quaternion.slerpQuaternions(QA, QB, k);
  }
  if (k > 0.9) {
    // (the board above the ground, always: the owner, "make sure board stays above ground": each wheel's lowest point
    // against the ground under it, over a hump or a hollow or across a slope, and the board raised till none is below)
    board.g.updateMatrixWorld(true);
    let need = 0;
    for (const w of board.wheels) { w.getWorldPosition(BW); need = Math.max(need, groundAt(BW.x, BW.z) + 0.005 - (BW.y - 0.036 * BS)); }
    if (need > 0) { board.g.position.y += need; board.g.updateMatrixWorld(true); }
  }
  // the flame: its length and width by the thrust, flickering; the nozzle's glow
  const t = J.thrust || 0, fl = 0.85 + 0.3 * Math.sin(J.t * 41) * Math.sin(J.t * 23);
  board.flame.scale.set(0.7 + t * 0.7, 0.7 + t * 0.7, Math.max(0.01, t * fl * 1.1)); board.core.scale.set(1, 1, Math.max(0.01, t * fl * 0.6));
  board.flame.visible = board.core.visible = t > 0.05;
  board.nozzle.emissiveIntensity = 0.3 + t * 2.2;
  // the spray: sand or snow behind as you hover; sparks off the skates' frames on a grind
  const bx = board.g.position.x - Math.sin(J.base) * 0.5, bz = board.g.position.z - Math.cos(J.base) * 0.5, by = groundAt(bx, bz) + 0.05;
  if (J.hover > 0.5 && J.v > 3) emit(bx, by, bz, J.surface === 'snow' ? 'snow' : 'sand', clamp(J.v / 12, 0.4, 1.4), dt);
  if (J.gait === 'grind') emit(player.x, player.y - 0.1, player.z, 'spark', 1, dt);
  updateSpray(dt);
}

// ── the board: a skateboard with a thruster (the owner, 2026-12-04: "how about a skateboard which has thruster, walking
// only on stairs, sands and snow need skateboard thrust because can't skate on it"; "we can have cool pose and animation
// and stunt with skate board"). Drawn in code: a deck with both tails turned up, grip on top, a stripe; two trucks and
// four wheels; at the tail a jet pod whose nozzle glows and whose flame (two cones, blue and a white core) grows with the
// thrust and flickers. Over sand and snow it hovers on its jet and kicks up a spray; on a grind, sparks. ──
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
  // a spray of sand or snow kicked up behind, and sparks on a grind: one pool of points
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

// ── the camera: one smooth move to the next (the owner chose "smooth, few cuts"; then "more camera work, distant view,
// more focus on showing beautiful environment while travelling like movies") ──
// A rig about you: which side (az: 0 behind, ±90° alongside, 150° ahead looking back), how far, how high. It turns with
// the way's own heading (eased, so a bend is a slow swing), and eases from one framing to the next over some seconds,
// drifting a little all the while. Framings for the moment: low and close on a climb, so the effort shows; far and high
// where the land opens, a drone's or a long lens's view with you small in it; and the side it is taken from is the one
// with the finest thing behind you (a lake, the sea, mountains, a blossom grove, the low sun at the golden hour). At the
// top of a long climb, close on you as you stop, then a slow crane up and back over the view. The film's bars, top and
// bottom, and the lens a little wider at speed. Only a fly-by is a cut.
const FRAMINGS = {
  behind: { az: 0, d: 7, h: 2.4, ahead: 6 },
  quarter: { az: 35, d: 7.5, h: 2.2, ahead: 5 },
  side: { az: 82, d: 6.5, h: 1.5, ahead: 2 },
  high: { az: 18, d: 13, h: 8, ahead: 14 },
  low: { az: 14, d: 4.2, h: 0.75, ahead: 9 },
  wide: { az: 55, d: 17, h: 5.5, ahead: 10 },
  front: { az: 150, d: 8.5, h: 1.9, ahead: 0 },
  drone: { az: 28, d: 34, h: 17, ahead: 28 },
  vista: { az: 78, d: 58, h: 21, ahead: 24 },
  close: { az: 160, d: 4.2, h: 1.6, ahead: 0 },
};
const ORDER = ['behind', 'quarter', 'side', 'high', 'low', 'wide', 'front', 'drone', 'vista'];
const SIDED = new Set(['quarter', 'side', 'high', 'low', 'wide', 'drone', 'vista']);
const rig = { az: 0, d: 7, h: 2.4, ahead: 6, yaw: 0, y: 0 }, want = Object.assign({}, FRAMINGS.behind);
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
let baseFov = 55, bars = null;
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
/** Where the rig puts the camera now, and what it looks at. */
function place(out, look) {
  const a = rig.yaw + Math.PI + (rig.az * Math.PI) / 180, px = player.x, pz = player.z, py = player.y;
  out.set(px + Math.sin(a) * rig.d, 0, pz + Math.cos(a) * rig.d);
  out.y = Math.max(py + rig.h, Math.max(height(out.x, out.z), 0) + 0.6);
  const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw);
  look.set(px + fx * rig.ahead, py + 1.0 + Math.max(0, rig.h - 3) * 0.08, pz + fz * rig.ahead);
}
/** Ease toward another framing (`name`, or one chosen for the moment). */
function nextShot(name) {
  if (reduceMotion) name = 'behind';
  if (!name) {
    const climbing = J.gait === 'walk' || J.gait === 'herring', open = openView(), straight = Math.abs(J.turn) < 0.08, wooded = woodsNear() >= 3;
    let pool;
    if (climbing) pool = ['low', 'front', 'side', 'quarter', 'close'];
    else {
      pool = ['behind', 'quarter', 'quarter', 'side', 'low', 'high', 'drone'];
      if (open) pool.push('vista', 'vista', 'drone', 'wide', 'wide');
      if (J.tuck > 0.5) pool.push('low', 'low', 'drone');
      if (wooded) pool.push('side', 'quarter', 'low');
      if (straight && J.len - J.s > 200) pool.push('front');
    }
    do name = pool[Math.floor(rand() * pool.length)]; while (name === J.shot && pool.length > 1);
    // now and then the one cut: a camera planted beside the way ahead, on a long straight
    if (!climbing && straight && J.len - J.s > 150 && rand() < 0.15) name = 'flyby';
  }
  if (name === 'flyby') {
    const ahead = J.s + Math.max(30, J.v * 3), q = pointAt(ahead), h = headingAt(ahead, 6), sd = rand() < 0.5 ? 1 : -1;
    J.fix = new THREE.Vector3(q.x + Math.cos(h) * 6 * sd, 0, q.z - Math.sin(h) * 6 * sd); J.fix.y = Math.max(height(J.fix.x, J.fix.z), 0) + 1.5;
    J.cut = true;
  } else if (name === 'reveal') {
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
  J.shot = name; J.shots.add(name); J.shotT = 0; J.shotLen = name === 'flyby' ? 5 : name === 'reveal' ? 9 : name === 'vista' ? 8 : 9 + rand() * 6;
}
/** Something happened that the camera answers: a breather (close on you as you stop). */
function cameraEvent(kind) {
  if (reduceMotion) return;
  if (kind === 'rest') { Object.assign(want, FRAMINGS.close); J.shot = 'close'; J.shots.add('close'); J.shotT = 0; J.shotLen = 99; J.quick = true; J.afterRest = true; }
}
function cameraHook(dt, camTarget) {
  if (!J.on) return false;
  J.shotT += dt; J.held = Math.max(0, J.held - dt);
  if (J.afterRest && !(J.rest > 0)) { J.afterRest = false; nextShot('reveal'); }
  else if (!J.held && J.shotT > J.shotLen && !(J.rest > 0)) nextShot();
  // the rig turns with the way, slowly; its framing eases to the one wanted, and drifts a little
  rig.yaw += wrapA(J.heading - rig.yaw) * Math.min(1, dt * (J.rest > 0 ? 0.2 : 1.3));
  const k = Math.min(1, dt * (J.quick ? 1.6 : J.slow ? 0.25 : 0.45)), drift = reduceMotion ? 0 : Math.sin(J.t * 0.11) * 9 + Math.sin(J.t * 0.047 + 1) * 6;
  const orbit = J.rest > 0 ? (2.6 - J.rest) * 14 : 0; // (in a breather, a slow arc round you)
  rig.az += (want.az + drift + orbit - rig.az) * k; rig.d += (want.d - rig.d) * k; rig.h += (want.h - rig.h) * k; rig.ahead += (want.ahead - rig.ahead) * k;
  if (J.shot === 'flyby') {
    if (J.shotT > J.shotLen || (Math.hypot(J.fix.x - player.x, J.fix.z - player.z) > 40 && J.shotT > 2)) { J.shot = 'behind'; Object.assign(want, FRAMINGS.behind); J.cut = true; place(V1, V2); }
    else { V1.copy(J.fix); V2.set(player.x, player.y + 1.0, player.z); }
  } else place(V1, V2);
  // (losing sight of you behind a tree or a rise: the rig swings round behind and up, quickly; still hidden a while, a cut)
  J.sight = (J.sight || 0) - dt;
  if (J.sight <= 0) {
    J.sight = 0.25;
    const lost = blocked(V1.x, V1.y, V1.z) || hidden(V1);
    J.lost = lost ? (J.lost || 0) + 0.25 : 0;
    if (lost && J.shot !== 'behind' && J.shot !== 'close') { if (J.shot === 'flyby') J.cut = true; J.shot = 'behind'; J.slow = false; Object.assign(want, FRAMINGS.behind, { h: 3.2 }); J.shotT = 0; J.shotLen = 6; }
    J.quick = lost || (J.quick && J.shotT < 1.5);
    if (J.lost > 1.2) { Object.assign(rig, FRAMINGS.behind, { h: 3.4 }); rig.yaw = J.heading; place(V1, V2); J.cut = true; J.lost = 0; }
  }
  if (J.cut) { J.cam.copy(V1); J.look.copy(V2); J.cut = false; rig.y = V1.y; }
  else { J.cam.x = V1.x; J.cam.z = V1.z; rig.y = damp(rig.y, V1.y, 6, dt); J.cam.y = Math.max(rig.y, V1.y - 0.5); J.look.x = damp(J.look.x, V2.x, 10, dt); J.look.y = damp(J.look.y, V2.y, 6, dt); J.look.z = damp(J.look.z, V2.z, 10, dt); }
  camera.position.copy(J.cam);
  camera.lookAt(J.look);
  // the lens a little wider at speed, and narrower (a long lens) for a far shot
  const fov = baseFov + (reduceMotion ? 0 : clamp((J.v - 12) / 14, 0, 1) * 7) - (rig.d > 30 ? 10 : rig.d > 15 ? 4 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 2, dt); camera.updateProjectionMatrix(); }
  camTarget.set(player.x, player.y + 1.3, player.z);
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
export const journeyView = () => ({ planning: !!J.plan, on: J.on, to: J.to && J.to.id, s: Math.round(J.s), len: Math.round(J.len), v: +J.v.toFixed(2), shot: J.shot, gait: J.gait, gear: GEAR[J.gait], resting: J.rest > 0, surface: J.surface, hover: +(J.hover || 0).toFixed(2), thrust: +(J.thrust || 0).toFixed(2), trick: J.trick && J.trick.kind, waved: J.waved.size, tricks: J.done ? Object.assign({}, J.done) : null, shots: J.shots ? [...J.shots] : [], last: lastEnd, pts: J.pts && J.on ? J.pts.length : 0 });
export const journeyPoints = () => (J.pts ? J.pts.map((p) => p.slice()) : []);
export const stopJourney = () => end('stopped');
export const skipJourney = () => end('skip');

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
