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
// On the way: inline skates; a skater's crouch, pushing off stroke by stroke and gliding; a tuck downhill, leaning into
// the bends with your arms out, jumps over the rivers, now and then a jump or a spin of your own accord (Space and R do
// them too), and a wave to the places you pass. The camera is a rig about you that eases from one framing to the next
// (C asks for the next). T arrives at once; X or a move key stops where you are.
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
const ACCEL = 5, BRAKE = 9, GRIP = 14, PLAN_MS = 8, END_SHORT = 0.3; // (GRIP: how hard a bend may push you sideways, m/s²)

const J = { plan: null, on: false, to: null, pts: null, cum: null, len: 0, s: 0, v: 0, t: 0, armed: false, heading: 0, base: 0, turn: 0,
  trick: null, nextTrick: 8, waved: new Set(), wave: 0, push: 0, tuck: 0, phase: 0, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, cam: new THREE.Vector3(), look: new THREE.Vector3(), cut: true, seed: 1 };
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
  Object.assign(J, { on: true, to: p, pts: w.pts, cum, len: Math.max(1, cum[cum.length - 1] - (p.kind === 'waystone' ? END_SHORT : 0)), passes: w.passes || [], s: 0, v: 0, t: 0, armed: false, trick: null, nextTrick: 9, wave: 0, push: 1, tuck: 0, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, cut: true, quick: false, lost: 0, seed: (Math.round(Math.abs(p.x * 7 + p.z * 13)) % 2147483646) + 1 });
  J.waved = new Set(); J.done = { jump: 0, spin: 0, wave: 0 }; J.shots = new Set(['behind']);
  Object.assign(want, FRAMINGS.behind); Object.assign(rig, FRAMINGS.behind, { yaw: headingAt(0) });
  J.base = J.heading = headingAt(0); player.rot = J.base; J.gy = undefined;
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
  // (the sharpest bend in the next 24 m, not the turn over all of it: round a place's ring and out again nets to nothing)
  let bend = 0; for (let k = 0; k < 4; k++) bend = Math.max(bend, Math.abs(wrapA(headingAt(J.s + (k + 1) * 6, 3) - headingAt(J.s + k * 6, 3))) / 6);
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
  // (the ground under you eased; a jump's rise on top of that, not eased away: it was, and a jump hardly left the ground)
  J.gy = J.gy === undefined || Math.abs(J.gy - gy - LIFT) > 0.4 ? gy + LIFT : damp(J.gy, gy + LIFT, 30, dt);
  player.y = J.gy + hop;
  if (hero && hero.inline) for (const g of hero.inline) for (const w of g.userData.wheels) w.rotation.x -= J.v * dt / 0.045; // (the wheels turn as you go)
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
// (the owner: "there is no skate and skate pose and animation": a skater's crouch, low and leaning, each stroke a push
// of one leg out to the side and back while the other glides under you, knee bent, the arms swinging across)
function pose() {
  if (!J.on || !hero) return;
  const k = hero, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.kind !== 'wave' ? Math.sin(Math.PI * u) : 0;
  const s = Math.sin(J.phase), push = J.push * (1 - air), tuck = J.tuck * (1 - air);
  const lean = clamp(-J.turn * 0.25, -0.4, 0.4), balance = clamp(Math.abs(J.turn) * 0.9, 0, 1), sway = s * 0.12 * push;
  const B = 0.12 + 0.06 * tuck; // (the hips tip forward a little; the thighs are turned back by as much, so they stay under you)
  k.legs.forEach((leg, i) => {
    const sd = i ? 1 : -1, out = Math.max(0, i ? -s : s) * push;  // (this leg pushing: out to its side and back)
    leg.rotation.set(-0.55 - B + out * 0.95 - 0.3 * tuck - 0.75 * air, 0, sd * out * 0.55);
    k.knees[i].rotation.x = 1.15 - out * 0.9 + 0.35 * tuck + 0.75 * air;
  });
  k.body.position.y += -0.12 - 0.06 * tuck + 0.05 * air;
  k.body.rotation.x = B;
  k.body.rotation.z = lean + sway * 0.5;
  k.body.rotation.y = sway * 0.6;
  k.chest.rotation.x = 0.42 + 0.22 * tuck - 0.3 * air;           // (leaning into the going)
  k.chest.rotation.y = -sway * 1.4;
  // arms: swinging across the body against the stroke; wide for balance in a bend; tucked back running downhill; up in the air
  k.arms.forEach((a, i) => {
    const sd = i ? 1 : -1, sw = (i ? s : -s) * 0.75 * push;
    a.rotation.x = lerp(lerp(-sw, 1.1, tuck), -0.5, air);
    a.rotation.z = sd * lerp(lerp(0.25 + 1.05 * balance + Math.max(0, sw) * 0.25, 0.3, tuck), 1.9, air);
    k.elbows[i].rotation.x = lerp(lerp(-0.55, -0.2, tuck), -0.1, air);
  });
  k.head.rotation.x = -0.28 - 0.12 * tuck + 0.15 * air;           // (looking ahead, not at the ground)
  if (J.wave > 0.01) gesture(k, 'wave', J.wave, player.t || 0);
}

// ── inline skates on the boots while you skate (made once for each rig) ──
const LIFT = 0.09; // (how much the skates lift you)
const wheelGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14).rotateZ(Math.PI / 2), wheelMat = new THREE.MeshStandardMaterial({ color: '#f2c84c', roughness: 0.5 });
const hubGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.034, 8).rotateZ(Math.PI / 2), hubMat = new THREE.MeshStandardMaterial({ color: '#e8eaee', metalness: 0.6, roughness: 0.3 });
const frameGeo = new THREE.BoxGeometry(0.05, 0.035, 0.4), frameMat = new THREE.MeshStandardMaterial({ color: '#3a3f4b', roughness: 0.45, metalness: 0.3 });
const strapGeo = new THREE.TorusGeometry(0.075, 0.016, 6, 16).rotateX(Math.PI / 2), strapMat = new THREE.MeshStandardMaterial({ color: '#e0505f', roughness: 0.5 });
function wheels(on) {
  if (!hero) return;
  if (!hero.inline && on) {
    const F = -hero.dims.shin;
    hero.inline = hero.knees.map((kn) => {
      const g = new THREE.Group(), f = new THREE.Mesh(frameGeo, frameMat), st = new THREE.Mesh(strapGeo, strapMat);
      f.position.set(0, F - 0.02, 0.06); g.add(f);
      st.position.set(0, F + 0.16, 0.0); g.add(st);
      for (let i = 0; i < 4; i++) { const z = -0.08 + i * 0.095, w = new THREE.Mesh(wheelGeo, wheelMat), h = new THREE.Mesh(hubGeo, hubMat); w.position.set(0, F - 0.05, z); h.position.copy(w.position); g.add(w, h); g.userData.wheels = (g.userData.wheels || []).concat(w); }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      kn.add(g);
      return g;
    });
  }
  if (hero.inline) hero.inline.forEach((g) => { g.visible = on; });
}

// ── the camera: one smooth move to the next (the owner chose "smooth, few cuts") ──
// A rig about you: which side (az: 0 behind, ±90° alongside, 150° ahead looking back), how far, how high. It turns with
// the way's own heading (eased, so a bend is a slow swing), and eases from one framing to the next over some seconds,
// drifting a little all the while. Only a fly-by is a cut: a camera planted beside the way ahead, that you skate past.
const FRAMINGS = {
  behind: { az: 0, d: 7, h: 2.4, ahead: 6 },
  quarter: { az: 35, d: 7.5, h: 2.2, ahead: 5 },
  side: { az: 82, d: 6.5, h: 1.5, ahead: 2 },
  high: { az: 18, d: 13, h: 8, ahead: 14 },
  low: { az: 14, d: 4.2, h: 0.75, ahead: 9 },
  wide: { az: 55, d: 17, h: 5.5, ahead: 10 },
  front: { az: 150, d: 8.5, h: 1.9, ahead: 0 },
};
const ORDER = ['behind', 'quarter', 'side', 'high', 'low', 'wide', 'front'];
const rig = { az: 0, d: 7, h: 2.4, ahead: 6, yaw: 0, y: 0 }, want = Object.assign({}, FRAMINGS.behind);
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
/** Where the rig puts the camera now, and what it looks at. */
function place(out, look) {
  const a = rig.yaw + Math.PI + (rig.az * Math.PI) / 180, px = player.x, pz = player.z, py = player.y;
  out.set(px + Math.sin(a) * rig.d, 0, pz + Math.cos(a) * rig.d);
  out.y = Math.max(py + rig.h, Math.max(height(out.x, out.z), 0) + 0.6);
  const fx = Math.sin(rig.yaw), fz = Math.cos(rig.yaw);
  look.set(px + fx * rig.ahead, py + 1.0 + Math.max(0, rig.h - 3) * 0.1, pz + fz * rig.ahead);
}
/** Ease toward another framing (`name`, or one chosen for the moment: a view opening below, a straight). */
function nextShot(name) {
  if (reduceMotion) name = 'behind';
  if (!name) {
    const ah = pointAt(J.s + 60), open = height(player.x, player.z) - height(ah.x, ah.z) > 12, straight = Math.abs(J.turn) < 0.08;
    const pool = ['behind', 'quarter', 'quarter', 'side', 'low', 'high'];
    if (open) pool.push('wide', 'wide', 'high');
    if (straight && J.len - J.s > 200) pool.push('front');
    do name = pool[Math.floor(rand() * pool.length)]; while (name === J.shot && pool.length > 1);
    // now and then the one cut: a camera planted beside the way ahead, on a long straight
    if (straight && J.len - J.s > 150 && rand() < 0.18) name = 'flyby';
  }
  if (name === 'flyby') {
    const ahead = J.s + Math.max(30, J.v * 3), q = pointAt(ahead), h = headingAt(ahead, 6), sd = rand() < 0.5 ? 1 : -1;
    J.fix = new THREE.Vector3(q.x + Math.cos(h) * 6 * sd, 0, q.z - Math.sin(h) * 6 * sd); J.fix.y = Math.max(height(J.fix.x, J.fix.z), 0) + 1.5;
    J.cut = true;
  } else {
    const F = FRAMINGS[name], sd = name === 'front' || name === 'behind' ? 1 : rand() < 0.5 ? 1 : -1;
    Object.assign(want, F, { az: F.az * sd });
  }
  J.shot = name; J.shots.add(name); J.shotT = 0; J.shotLen = name === 'flyby' ? 5 : 9 + rand() * 7;
}
function cameraHook(dt, camTarget) {
  if (!J.on) return false;
  J.shotT += dt; J.held = Math.max(0, J.held - dt);
  if (!J.held && J.shotT > J.shotLen) nextShot();
  // the rig turns with the way, slowly; its framing eases to the one wanted, and drifts a little
  rig.yaw += wrapA(J.heading - rig.yaw) * Math.min(1, dt * 1.3);
  const k = Math.min(1, dt * (J.quick ? 1.6 : 0.45)), drift = reduceMotion ? 0 : Math.sin(J.t * 0.11) * 9 + Math.sin(J.t * 0.047 + 1) * 6;
  rig.az += (want.az + drift - rig.az) * k; rig.d += (want.d - rig.d) * k; rig.h += (want.h - rig.h) * k; rig.ahead += (want.ahead - rig.ahead) * k;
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
    if (lost && J.shot !== 'behind') { if (J.shot === 'flyby') J.cut = true; J.shot = 'behind'; Object.assign(want, FRAMINGS.behind, { h: 3.2 }); J.shotT = 0; J.shotLen = 6; }
    J.quick = lost || (J.quick && J.shotT < 1.5);
    if (J.lost > 1.2) { Object.assign(rig, FRAMINGS.behind, { h: 3.4 }); rig.yaw = J.heading; place(V1, V2); J.cut = true; J.lost = 0; }
  }
  if (J.cut) { J.cam.copy(V1); J.look.copy(V2); J.cut = false; rig.y = V1.y; }
  else { J.cam.x = V1.x; J.cam.z = V1.z; rig.y = damp(rig.y, V1.y, 6, dt); J.cam.y = Math.max(rig.y, V1.y - 0.5); J.look.x = damp(J.look.x, V2.x, 10, dt); J.look.y = damp(J.look.y, V2.y, 6, dt); J.look.z = damp(J.look.z, V2.z, 10, dt); }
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
  registerAction({ id: 'journey-view', key: 'KeyC', keyLabel: 'C', score: () => 50, available: () => on() && !reduceMotion, label: () => 'Change view', run: () => { const i = ORDER.indexOf(J.shot); nextShot(ORDER[(i + 1) % ORDER.length]); J.quick = true; J.held = 14; } });
  registerAction({ id: 'journey-skip', key: 'KeyT', keyLabel: 'T', score: () => 50, available: () => on() && !J.to.asleep, label: () => 'Arrive now', run: () => end('skip') });
  registerAction({ id: 'journey-stop', key: 'KeyX', keyLabel: 'X', score: () => 50, available: on, label: () => 'Stop here', run: () => end('stopped') });
}
