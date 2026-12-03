// Journeys: to a place you can travel to (a woken waystone, a harbour you have been to, home, your camp), not at once
// but along the paths, skating at speed, the camera filming it (the owner, 2026-12-03: "instead of teleporting player
// can now go through walkable path with cinematic camera movement not by walking but with skate or other mode with good
// speed. teleport will also be an option"; then "also give actions and animations"). The owner chose: skating on the
// ground, at a real speed (CRUISE) and skippable; you watch, and any move key stops you where you are.
//
// The way: core/shape.js journeyWay, found over a few frames before you set off. If there is none over the land (across
// the sea, or off the network), you travel there at once as before.
// On the way: you push off and glide, crouch going downhill, lean into the bends with your arms out, jump the rivers,
// now and then a jump or a spin of your own accord (Space and R do them too), and wave to the places you pass. The
// camera cuts between shots (behind, alongside, ahead looking back, high over the land, low by the wheels, and a fixed
// one you skate past); C changes it. T arrives at once; X or a move key stops where you are.
import * as THREE from 'three';
import { reduceMotion } from '../core/env.js';
import { damp, clamp, lerp, turnTo } from '../core/math.js';
import { journeyWay, groundAt, walkable, landNear, riverNear, height } from '../core/shape.js';
import { hooks } from '../core/state.js';
import { camera } from '../core/render.js';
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
const ACCEL = 5, BRAKE = 9, GRIP = 14, PLAN_MS = 8, END_SHORT = 3; // (GRIP: how hard a bend may push you sideways, m/s²)
const SHOTS = ['chase', 'side', 'front', 'crane', 'low', 'flyby'];

const J = { plan: null, on: false, to: null, pts: null, cum: null, len: 0, s: 0, v: 0, t: 0, armed: false, heading: 0, base: 0, turn: 0,
  trick: null, nextTrick: 8, waved: new Set(), wave: 0, push: 0, tuck: 0, phase: 0, shot: 'chase', shotT: 0, shotLen: 8, held: 0, fix: null, cam: new THREE.Vector3(), look: new THREE.Vector3(), cut: true, seed: 1 };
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
    toast(`No way over the land to ${p.name}: you travel there at once.`, 3.5);
    travelToPoint(p);
    return;
  }
  const cum = [0];
  for (let i = 1; i < w.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1]));
  Object.assign(J, { on: true, to: p, pts: w.pts, cum, len: Math.max(1, cum[cum.length - 1] - (p.kind === 'waystone' ? END_SHORT : 0)), passes: w.passes || [], s: 0, v: 0, t: 0, armed: false, trick: null, nextTrick: 9, wave: 0, push: 1, tuck: 0, shot: 'chase', shotT: 0, shotLen: 7, held: 0, fix: null, cut: true, seed: (Math.round(Math.abs(p.x * 7 + p.z * 13)) % 2147483646) + 1 });
  J.waved = new Set(); J.done = { jump: 0, spin: 0, wave: 0 }; J.shots = new Set(['chase']);
  J.base = J.heading = headingAt(0); player.rot = J.base;
  player.ride = ride; player.slide = null;
  document.body.classList.add('journeying');
  wheels(true);
  const km = J.len / 1000;
  toast(`Skating to ${p.name}: ${km < 1 ? Math.round(J.len) + ' m' : km.toFixed(1) + ' km'} along the paths. T to arrive now, X or a move key to stop.`, 5);
}
/** End the journey: arrived, stopped where you are, or (`skip`) carried the rest of the way at once. */
function end(how) {
  if (!J.on) return;
  const p = J.to;
  J.on = false; player.ride = null;
  document.body.classList.remove('journeying');
  activity.leave('journey');
  if (!walkable(player.x, player.z)) { const q = landNear(player.x, player.z); player.x = q.x; player.z = q.z; }
  player.y = groundAt(player.x, player.z); player.move = 0; player.vx = player.vz = 0;
  player.rot = wrapA(J.base);
  camState.yaw = player.rot + Math.PI; // (the usual camera takes over from behind you)
  setTimeout(() => { if (!J.on) wheels(false); }, 600);
  lastEnd = { how, at: Math.round(J.s), of: Math.round(J.len) };
  if (how === 'skip') { travelToPoint(p); return; }
  bring(player.x, player.z);
  if (how === 'arrived') { chime(523); toast(p.kind === 'home' ? `${p.name} · home` : `You have skated to ${p.name}.`, 3.5); }
  else toast('You stop here.', 2);
}

// ── each frame, carried along (characters/player.js calls this in place of walking) ──
function ride(dt, input) {
  if (!J.on) return false;
  if (input.mag < 0.05) J.armed = true; // (keys held as you set off do not stop you: only one pressed after)
  else if (J.armed) { end('stopped'); return false; }
  J.t += dt;
  const left = J.len - J.s;
  // how fast: slower into a bend and up a slope, faster down one, braking to arrive
  const bend = Math.abs(wrapA(headingAt(J.s + 22, 6) - headingAt(J.s, 6))) / 22;
  const here = groundAt(player.x, player.z), ah = pointAt(J.s + 10), slope = (groundAt(ah.x, ah.z) - here) / 10;
  let want = Math.min(CRUISE * clamp(1 - slope * 1.5, 0.7, 1.25), Math.sqrt(GRIP / Math.max(bend, 1e-4))); // (round a bend no faster than the grip allows: v² = grip × radius)
  want = Math.min(want, Math.sqrt(2 * BRAKE * Math.max(0, left)) + 0.3);
  J.v = J.v < want ? Math.min(want, J.v + ACCEL * dt) : Math.max(want, J.v - BRAKE * dt);
  J.push = damp(J.push, J.v < want - 0.5 || slope > 0.05 ? 1 : 0.15, 3, dt); // (pushing off when gathering speed or climbing; else gliding)
  J.tuck = damp(J.tuck, slope < -0.05 && J.v > CRUISE * 0.8 ? 1 : 0, 3, dt);  // (a crouch, arms back, running downhill)
  J.phase += dt * (2.2 + J.v * 0.08) * J.push;
  J.s = Math.min(J.len, J.s + J.v * dt);
  const p = pointAt(J.s);
  player.x = p.x; player.z = p.z;
  // which way you face: the way's own, eased; a spin turns you round on top of it
  const hd = headingAt(J.s, 6), was = J.base;
  J.base = turnTo(J.base, hd, dt * 6);
  J.turn = damp(J.turn, dt > 0 ? wrapA(J.base - was) / dt : 0, 6, dt);
  J.heading = wrapA(J.heading + wrapA(headingAt(J.s, 14) - J.heading) * Math.min(1, dt * 2)); // (the camera's, steadier)
  tricks(dt, slope);
  const T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0;
  player.rot = J.base + (T && T.kind === 'spin' ? u * u * (3 - 2 * u) * Math.PI * 2 : 0);
  const gy = Math.max(groundAt(player.x, player.z), here - 0.5), hop = T && T.kind !== 'wave' ? 4 * T.h * u * (1 - u) : 0;
  player.y = damp(player.y, gy, 30, dt) + (hop - (J.hop || 0)); J.hop = hop;
  if (Math.abs(player.y - gy - hop) > 0.4) player.y = gy + hop;
  player.move = 0; player.vx = player.vz = 0; player.slide = null;
  if (J.s >= J.len - 0.01 && J.v < 0.6) { end('arrived'); return false; }
  return true;
}
/** Jumps, spins and waves: of your own accord now and then, over a river, and when asked (Space, R). */
function tricks(dt, slope) {
  if (J.trick) { J.trick.t += dt; if (J.trick.t >= J.trick.dur) J.trick = null; }
  J.wave = damp(J.wave, J.trick && J.trick.kind === 'wave' ? 1 : 0, 6, dt);
  if (J.trick || J.len - J.s < 30 || J.s < 15) return;
  // a river just ahead: over it
  const ah = pointAt(J.s + J.v * 0.35), rv = riverNear(ah.x, ah.z);
  if (rv && rv.d < rv.w / 2 + 1) { trick(rand() < 0.3 ? 'spin' : 'jump'); return; }
  // a place you pass: a wave
  for (const q of J.passes) {
    const key = q.x + ':' + q.z;
    if (!J.waved.has(key) && Math.hypot(q.x - player.x, q.z - player.z) < 28) { J.waved.add(key); trick('wave'); return; }
  }
  J.nextTrick -= dt;
  const bend = Math.abs(J.turn);
  if (J.nextTrick <= 0 && bend < 0.25 && Math.abs(slope) < 0.08 && J.v > CRUISE * 0.7) { trick(rand() < 0.4 ? 'spin' : 'jump'); J.nextTrick = 12 + rand() * 14; }
}
function trick(kind) {
  if (!J.on || J.trick) return;
  J.done[kind]++;
  J.trick = kind === 'wave' ? { kind, t: 0, dur: 1.8, h: 0 } : kind === 'spin' ? { kind, t: 0, dur: 0.95, h: 1.15 } : { kind, t: 0, dur: 0.7, h: 0.85 };
}

// ── the skater's pose, over the standing pose (characters/player.js poseHero calls hooks.pose after it) ──
function pose() {
  if (!J.on || !hero) return;
  const k = hero, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.kind !== 'wave' ? Math.sin(Math.PI * u) : 0;
  const s = Math.sin(J.phase), p0 = Math.max(0, s) * J.push, p1 = Math.max(0, -s) * J.push, tuck = J.tuck * (1 - air);
  const lean = clamp(-J.turn * 0.22, -0.35, 0.35), balance = clamp(Math.abs(J.turn) * 0.8, 0, 1);
  // legs: knees soft, the pushing leg out to the side; deeper in a tuck; drawn up in the air
  k.legs[0].rotation.set(0.25 * p0 - 0.35 * tuck - 0.7 * air, 0, -0.38 * p0);
  k.legs[1].rotation.set(0.25 * p1 - 0.35 * tuck - 0.7 * air, 0, 0.38 * p1);
  k.knees.forEach((kn, i) => { kn.rotation.x = 0.42 - 0.3 * (i ? p1 : p0) + 0.55 * tuck + 0.9 * air; });
  k.body.position.y += -0.05 - 0.07 * tuck;
  k.body.rotation.x = 0.18 + 0.28 * tuck - 0.1 * air;
  k.body.rotation.z = s * 0.06 * J.push + lean;
  // arms: swinging with the stroke; out for balance in a bend; back in a tuck; up in a jump
  k.arms.forEach((a, i) => {
    const sd = i ? 1 : -1, sw = (i ? -s : s) * 0.5 * J.push;
    a.rotation.x = lerp(lerp(sw, 0.9, tuck), -0.4, air);
    a.rotation.z = sd * lerp(lerp(0.15 + 1.0 * balance, 0.25, tuck), 1.9, air);
    k.elbows[i].rotation.x = lerp(-0.35, -0.1, air);
  });
  k.head.rotation.x = -0.12 - 0.1 * tuck;
  if (J.wave > 0.01) gesture(k, 'wave', J.wave, player.t || 0);
}

// ── wheels under the boots while you skate (made once for each rig) ──
const wheelGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.018, 12).rotateZ(Math.PI / 2), wheelMat = new THREE.MeshStandardMaterial({ color: '#2b2f38', roughness: 0.6 });
const frameGeo = new THREE.BoxGeometry(0.02, 0.022, 0.24), frameMat = new THREE.MeshStandardMaterial({ color: '#d84a5a', roughness: 0.45, metalness: 0.2 });
function wheels(on) {
  if (!hero) return;
  if (!hero.inline && on) {
    hero.inline = hero.knees.map((kn) => {
      const g = new THREE.Group(), f = new THREE.Mesh(frameGeo, frameMat);
      f.position.set(0, 0.01, 0); g.add(f);
      for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(wheelGeo, wheelMat); w.position.set(0, -0.022, -0.08 + i * 0.08); g.add(w); }
      g.position.set(0, -hero.dims.shin - 0.02, 0.05);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      kn.add(g);
      return g;
    });
  }
  if (hero.inline) hero.inline.forEach((g) => { g.visible = on; });
}

// ── the camera: shots cut one to the next ──
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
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
  const tx = player.x, ty = player.y + 0.9, tz = player.z;
  for (let k = 1; k < 7; k++) {
    const u = k / 7, x = c.x + (tx - c.x) * u, y = c.y + (ty - c.y) * u, z = c.z + (tz - c.z) * u;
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
/** Where the camera is and what it looks at, for a shot at this moment (`fix`: the planted spot of a fly-by). */
function frame(shot, out, look) {
  const h = J.heading, fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h), px = player.x, pz = player.z, py = player.y;
  const at = (dx, up, dz) => out.set(px + dx, py + up, pz + dz);
  if (shot === 'chase') { at(-fx * 7, 2.6, -fz * 7); look.set(px + fx * 6, py + 1.2, pz + fz * 6); }
  else if (shot === 'side') { const sd = J.seed % 2 ? 1 : -1; at(rx * 6 * sd + fx, 1.3, rz * 6 * sd + fz); look.set(px + fx * 1.5, py + 0.9, pz + fz * 1.5); }
  else if (shot === 'front') { at(fx * 9, 1.6, fz * 9); look.set(px, py + 1.0, pz); }
  else if (shot === 'crane') { at(-fx * 14 + rx * 4, 12, -fz * 14 + rz * 4); look.set(px + fx * 30, py + 2, pz + fz * 30); }
  else if (shot === 'low') { at(-fx * 2.6 + rx * 1.1, 0.45, -fz * 2.6 + rz * 1.1); look.set(px + fx * 8, py + 0.7, pz + fz * 8); }
  else if (shot === 'flyby') { out.copy(J.fix); look.set(px, py + 1.0, pz); }
  out.y = Math.max(out.y, height(out.x, out.z) + 0.5);
}
function nextShot(pick) {
  const all = reduceMotion ? ['chase'] : SHOTS;
  let s = pick;
  if (!s) { do s = all[Math.floor(rand() * all.length)]; while (all.length > 1 && s === J.shot); }
  if (s === 'flyby') {
    // planted beside the way a little ahead, at eye height: you skate past it
    const ahead = J.s + Math.max(30, J.v * 3), q = pointAt(ahead), h = headingAt(ahead, 6), sd = rand() < 0.5 ? 1 : -1;
    J.fix = new THREE.Vector3(q.x + Math.cos(h) * 6 * sd, 0, q.z - Math.sin(h) * 6 * sd); J.fix.y = height(J.fix.x, J.fix.z) + 1.5;
    if (J.len - J.s < 60) s = 'chase';
  }
  J.shot = s; J.shots.add(s); J.shotT = 0; J.shotLen = s === 'flyby' ? 5.5 : s === 'crane' ? 9 : 6 + rand() * 4; J.cut = true;
}
function cameraHook(dt, camTarget) {
  if (!J.on) return false;
  J.shotT += dt; J.held = Math.max(0, J.held - dt);
  if (!J.held && J.shotT > J.shotLen && !reduceMotion) nextShot();
  frame(J.shot, V1, V2);
  // (a shot that would sit in a tree, or lose sight of you behind one or behind the land, gives way to another; looked at
  // four times a second)
  J.sight = (J.sight || 0) - dt;
  if (J.shot !== 'chase' && (blocked(V1.x, V1.y, V1.z) || (J.sight <= 0 && hidden(V1)))) { nextShot(J.shotT < 0.3 ? 'chase' : undefined); frame(J.shot, V1, V2); if (J.shot !== 'chase' && (blocked(V1.x, V1.y, V1.z) || hidden(V1))) { nextShot('chase'); frame(J.shot, V1, V2); } }
  if (J.sight <= 0) J.sight = 0.25;
  if (J.cut) { J.cam.copy(V1); J.look.copy(V2); J.cut = false; }
  else { const k = J.shot === 'flyby' ? 30 : 5; J.cam.x = damp(J.cam.x, V1.x, k, dt); J.cam.y = damp(J.cam.y, V1.y, k, dt); J.cam.z = damp(J.cam.z, V1.z, k, dt); J.look.x = damp(J.look.x, V2.x, 8, dt); J.look.y = damp(J.look.y, V2.y, 8, dt); J.look.z = damp(J.look.z, V2.z, 8, dt); }
  camera.position.copy(J.cam);
  camera.lookAt(J.look);
  camTarget.set(player.x, player.y + 1.3, player.z);
  return true;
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
export const journeyView = () => ({ planning: !!J.plan, on: J.on, to: J.to && J.to.id, s: Math.round(J.s), len: Math.round(J.len), v: +J.v.toFixed(2), shot: J.shot, trick: J.trick && J.trick.kind, waved: J.waved.size, tricks: J.done ? Object.assign({}, J.done) : null, shots: J.shots ? [...J.shots] : [], last: lastEnd, pts: J.pts && J.on ? J.pts.length : 0 });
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
  registerAction({ id: 'journey-view', key: 'KeyC', keyLabel: 'C', score: () => 50, available: () => on() && !reduceMotion, label: () => 'Change view', run: () => { const i = SHOTS.indexOf(J.shot); nextShot(SHOTS[(i + 1) % SHOTS.length]); J.held = 12; } });
  registerAction({ id: 'journey-skip', key: 'KeyT', keyLabel: 'T', score: () => 50, available: on, label: () => 'Arrive now', run: () => end('skip') });
  registerAction({ id: 'journey-stop', key: 'KeyX', keyLabel: 'X', score: () => 50, available: on, label: () => 'Stop here', run: () => end('stopped') });
}
