// The skates and the thruster board: how they look, how you stand, push, lean, hop and jump on them, and the forces that carry you or hold you back. A journey along the
// trails (features/journey.js) and going where you like (worn.js) are the same rider: `J` says how you go just now.
import * as THREE from 'three';
import { damp, clamp, lerp } from '../core/math.js';
import { groundAt, height, biomesAt, snowOf, snowCold, coldAt, moistAt } from '../core/shape.js';
import { std, glowTex } from '../core/materials.js';
import { scene } from '../core/render.js';
import { player, hero } from '../characters/player.js';
import { gesture, armTo } from '../characters/kidpose.js';
import { KID_DIMS } from '../characters/kid.js';

/** How you go just now. `on`: on a journey (its way: `pts`, `cum`); `free`: going where you like (worn.js), so that "the way" is simply straight ahead of you. `s`: how far along (m), `v`: how fast (m/s), `base`: which way (as player.rot), `turn`: how fast that turns, `gear`: 'skates', 'board' or 'feet'. */
export const J = { plan: null, on: false, free: false, cut: false, to: null, pts: null, cum: null, len: 0, s: 0, v: 0, t: 0, armed: false, heading: 0, base: 0, turn: 0,
  trick: null, nextTrick: 8, waved: new Set(), wave: 0, push: 0, tuck: 0, phase: 0, gear: 'skates', gearT: 0, swap: null, weave: 0, side: 0, lat: 0, rest: 0, land: 0, shot: 'behind', shotT: 0, shotLen: 8, held: 0, fix: null, cam: new THREE.Vector3(), look: new THREE.Vector3(), seed: 1 };
export const rand = () => { J.seed = (J.seed * 16807) % 2147483647; return J.seed / 2147483647; };
// ── the way ──
/** The point `s` metres along the way. */
export function pointAt(s) {
  if (J.free) { const d = s - J.s; return { x: player.x + Math.sin(J.base) * d, z: player.z + Math.cos(J.base) * d }; }
  const c = J.cum, P = J.pts, n = P.length;
  if (s <= 0) return { x: P[0][0], z: P[0][1] };
  if (s >= c[n - 1]) return { x: P[n - 1][0], z: P[n - 1][1] };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  const u = (s - c[lo]) / Math.max(1e-6, c[hi] - c[lo]);
  return { x: P[lo][0] + (P[hi][0] - P[lo][0]) * u, z: P[lo][1] + (P[hi][1] - P[lo][1]) * u };
}
/** Which way the way runs at `s` (as player.rot: 0 toward +z), over `ahead` metres. */
export function headingAt(s, ahead = 6) {
  const a = pointAt(s - ahead * 0.3), b = pointAt(s + ahead);
  return Math.atan2(b.x - a.x, b.z - a.z);
}
export const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));


// ── the forces, and what is under you ──
export const G = 9.8, AIR = 0.0016;
export const PUSH = { a: 3.2, v: 26 }, THRUST = { a: 4.6, v: 32 };
export const DRAG = { ground: 0.02, snow: 0.22, sand: 0.4 }, HOVER_DRAG = 0.012;
export const STAIRS = 0.2, RISER = 0.3, STAIR_V = 9;
/** The rise of the ground along the way, from `s` over `d` metres (signed: up is +). */
export function gradeAt(s, d = 5) {
  const a = pointAt(s), b = pointAt(s + d), top = J.free ? groundAt : height;
  return (top(b.x, b.z) - top(a.x, a.z)) / d;
}
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** What the ground is: sand (the desert, a beach), snow, or ground. */
export function surfaceAt(x, z) {
  const h = height(x, z), B = biomesAt(x, z, h);
  if (Math.max(B.desert * (1 - smoothstep(170, 280, h)), B.beach) > 0.5) return 'sand';
  if (snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))) > 0.5) return 'snow';
  return 'ground';
}
/** The speed pushing on skates could hold on this grade and ground: where the push, falling off with speed, meets what holds you back. */
export function skateHold(grade, surface) {
  const f = (v) => PUSH.a * Math.max(0, 1 - v / PUSH.v) - (G * grade + DRAG[surface] * G + AIR * v * v);
  if (f(0) <= 0) return 0;
  let lo = 0, hi = 40;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
  return lo;
}
/** Are there stairs at `s` (world/trailstones.js lays them where a trail is steep, and not on sand or snow)? */
export const stairsAt = (s) => Math.abs(gradeAt(s - 1, 4)) > STAIRS && J.surface === 'ground';
export function setGear(g) {
  if (g === J.gear) return;
  J.gear = g; J.gearT = 0; J.swap = { to: g, t: 0 }; J.done.swap++;
  if (g === 'board') J.done.board++;
}
/** You are set off afresh: standing, on `gear`, nothing under way. */
export function fresh(gear, seed = 1) {
  Object.assign(J, { s: 0, v: 0, t: 0, trick: null, nextTrick: 9, wave: 0, push: 1, tuck: 0, gear, gearT: 0, swap: { to: gear, t: 0 }, weave: 0, side: 0, lat: 0, turn: 0, land: 0, arrive: undefined, moment: null, hop: null, calm: 0, weak: 0, strong: 0, hold: 0, lookAt: null, face: undefined, gy: undefined, thrust: 0, hover: 0, surface: 'ground', surfT: 0, manual: false, wasManual: false, wheelK: 0, boardK: 0, seed });
  J.done = { jump: 0, spin: 0, wave: 0, grab: 0, air360: 0, kickflip: 0, boost360: 0, boostgrab: 0, swap: 0, board: 0, hops: 0, maxHop: 0, manual: 0, think: 0, look: 0, point: 0, stretch: 0, wobble: 0, cheer: 0 };
}
/** The time that a change of gear, a stunt, a landing take. */
export function clocks(dt) {
  J.t += dt; J.gearT += dt; J.calm += dt; J.land = Math.max(0, (J.land || 0) - dt);
  if (J.swap) { J.swap.t += dt; if (J.swap.t > 0.55) J.swap = null; }
}
/** Stairs just ahead: a hop, one, two or more steps at a time by your speed, landing on a step (`left`: how far the way still goes). */
export function hopStairs(left = 99) {
  const g = gradeAt(J.s, 4), tread = RISER / Math.max(Math.abs(g), 0.05), n = clamp(Math.round(J.v / (g > 0 ? 3 : 2.6)), 1, g > 0 ? 3 : 4);
  const L = Math.min(n * tread, Math.max(1, left - 2)), p0 = pointAt(J.s), p1 = pointAt(J.s + L);
  J.hop = { s0: J.s, L, n, t: 0, dur: clamp(L / Math.max(J.v, 3), 0.3, 0.75), y0: groundAt(p0.x, p0.z), y1: groundAt(p1.x, p1.z), h: 0.22 + 0.09 * n + Math.max(0, groundAt(p1.x, p1.z) - groundAt(p0.x, p0.z)) * 0.35 };
  J.done.hops++; if (n > J.done.maxHop) J.done.maxHop = n;
}
/** Which way you face (on the board across it, front foot forward; round in a spin), and how high you stand: on the wheels or the deck (higher hovering), in the arc of a stunt or from step to step. */
export function stand(dt) {
  const onBoard = J.gear === 'board', T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, turn = T && T.spin ? u * u * (3 - 2 * u) * Math.PI * 2 * T.spin : 0;
  const stance = onBoard && J.boardK > 0.5 ? -Math.PI / 2 : 0;
  J.face = J.face === undefined ? J.base + stance : J.face + wrapA(J.base + stance - J.face) * Math.min(1, dt * 8);
  player.rot = J.face + turn;
  const here = groundAt(player.x, player.z), hop = T && T.h ? 4 * T.h * u * (1 - u) : 0;
  const swapHop = J.swap ? Math.sin(Math.PI * clamp(J.swap.t / 0.55, 0, 1)) * 0.4 : 0;
  const up = onBoard ? (BOARD_UP * BS + 0.02) * J.boardK + LIFT * (1 - J.boardK) * J.wheelK + HOVER * J.hover + Math.sin(J.t * 3.1) * 0.025 * J.hover : LIFT * J.wheelK + (BOARD_UP * BS + 0.02) * J.boardK;
  if (J.hop) {
    const hu = clamp(J.hop.t / J.hop.dur, 0, 1);
    J.gy = J.hop.y0 + (J.hop.y1 - J.hop.y0) * hu + up;
    player.y = Math.max(here + up * 0.6, J.gy + 4 * J.hop.h * hu * (1 - hu));
  } else {
    J.gy = J.gy === undefined || Math.abs(J.gy - here - up) > 0.4 ? here + up : damp(J.gy, here + up, 30, dt);
    player.y = J.gy + hop + swapHop;
  }
}
/** The face for the moment (over the calm one characters/player.js sets): grit pushing up a climb, joy at speed and in the air, wonder at a big air or a sight, a think, a wobble's worry. */
const MOMENT_FACE = { think: 'think', look: 'love', point: 'wow', stretch: 'sleepy', wobble: 'worried' };
export function faces(slope) {
  if (!hero || !hero.face) return;
  const T = J.trick, f = J.moment ? MOMENT_FACE[J.moment.kind]
    : T ? (T.h > 1.6 ? 'wow' : 'happy')
    : J.hop ? 'grit'
    : J.push > 0.6 && slope > 0.06 ? 'grit'
    : J.v > 17 || J.land > 0 ? 'happy' : null;
  if (f) hero.face.flash(f, 0.25);
}
/** A stunt, if you can now: jump, spin, grab, kickflip, air360, boost360, boostgrab, wave. */
export function trick(kind) {
  if (!(J.on || J.free) || J.trick || J.hop || J.swap || J.arrive !== undefined || (J.moment && J.moment.stop)) return;
  if (J.gear === 'board' && J.boardK < 0.95 && kind !== 'wave') return;
  J.done[kind] = (J.done[kind] || 0) + 1;
  const fast = clamp(J.v / 20, 0.6, 1.3);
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
export function pose() {
  if (!(J.on || J.free) || !hero) return;
  who = hero; poseBody(); levelSkates(); feet();
}
let who = null; // (whose limbs: yours, or your friend's beside you)
/** Your friend skating beside you: the same strokes, half a stride later, on wheels of her own (worn.js). */
export function poseBeside(kid) { who = kid; const was = J.phase; J.phase += 2.2; poseBody(); levelSkates(); J.phase = was; who = hero; }
/**
 * The skates flat on the ground, all four wheels down (the owner, 2026-12-04: "why player is on front wheel of skate
 * always"): they were fixed to the shin, and in a skater's crouch the shin leans forward, so the skate tipped onto its
 * front wheel. Each is turned back to lie along the ground under you, whatever the leg does, as a boot holds the foot
 * flat while the shin leans.
 */
const QP = new THREE.Quaternion(), QD = new THREE.Quaternion(), LE = new THREE.Euler(0, 0, 0, 'YXZ'), TOES = [-1, 1].map((sd) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sd * KID_DIMS.toe));
function levelSkates() {
  if (!who.inline || J.wheelK < 0.02) return;
  who.root.updateMatrixWorld(true);
  who.root.getWorldQuaternion(QD);
  const air = J.trick && J.trick.h ? Math.sin(Math.PI * clamp(J.trick.t / J.trick.dur, 0, 1)) : 0;
  LE.set(-Math.atan(gradeAt(J.s - 0.3, 1)) * (1 - air), 0, 0); QP.setFromEuler(LE); QD.multiply(QP); // (along the slope; in the air, level)
  who.inline.forEach((g, i) => { g.parent.getWorldQuaternion(QP); g.quaternion.copy(QP.invert().multiply(QD)).multiply(TOES[i]); }); // (its toes turned out as the shoe's are)
}
const head = (k, base = 0) => { const look = J.lookAt !== null && J.lookAt !== undefined ? clamp(J.lookAt, -0.9, 0.9) : 0; k.head.rotation.y = lerp(k.head.rotation.y, base + look, 0.5); };
/** How far into a moment (0 to 1 and back to 0 at its ends: eased in and out). */
const momentW = (M, ease = 0.35) => Math.min(1, M.t / ease) * Math.min(1, (M.dur - M.t) / ease);
function poseBody() {
  const k = who, M = J.moment;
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
  if (J.gear === 'feet') { if (M) momentPose(M); return; } // (on foot you walk and run as ever)
  if (J.gear === 'board') onBoard(); else onSkates();
  if (J.hop) hopPose();
  if (M) momentPose(M);
}
/** A hop up or down the stairs, over the gait's pose: crouched to spring, knees drawn up over the steps, crouched to land. */
function hopPose() {
  const k = who, u = clamp(J.hop.t / J.hop.dur, 0, 1), up = Math.sin(Math.PI * u), sq = Math.max(0, 1 - u * 6) + Math.max(0, u * 6 - 5); // (a squat at each end)
  k.knees.forEach((kn) => { kn.rotation.x += 0.55 * up + 0.45 * sq; });
  k.legs.forEach((l) => { l.rotation.x -= 0.45 * up + 0.25 * sq; });
  k.body.position.y -= 0.08 * sq;
  k.chest.rotation.x += 0.15 * sq + 0.1 * up;
  k.arms.forEach((a, i) => { a.rotation.z += (i ? 1 : -1) * 0.5 * up; a.rotation.x -= 0.5 * up; });
}
/** A moment riding on: pointing, stretching, a wobble. */
function momentPose(M) {
  const k = who, w = momentW(M, M.kind === 'wobble' ? 0.15 : 0.3);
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
  const k = who, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.h ? Math.sin(Math.PI * u) : 0;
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
  const k = who, T = J.trick, u = T ? clamp(T.t / T.dur, 0, 1) : 0, air = T && T.h ? Math.sin(Math.PI * u) : 0;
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
  if (J.gear === 'feet' || (J.trick && J.trick.h) || J.swap || J.hop) return;
  hero.root.updateMatrixWorld(true);
  const R = hero.root.position;
  if (J.gear === 'board') {
    if (!boards[0] || J.boardK < 0.95) return;
    if (!hero.soles) hero.soles = hero.knees.map((kn) => { const o = new THREE.Object3D(); o.position.set(0, -hero.dims.shin, 0.05); kn.add(o); return o; });
    const top = boards[0].g.position.y + (BOARD_UP + 0.012) * BS;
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
export const LIFT = 0.09; const WHEEL = 0.037; // (how much the skates lift you; a wheel's radius: four of them as long as the shoe)
const wheelGeo = new THREE.CylinderGeometry(WHEEL, WHEEL, 0.03, 14).rotateZ(Math.PI / 2), wheelMat = new THREE.MeshStandardMaterial({ color: '#f2c84c', roughness: 0.5 });
const hubGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.034, 8).rotateZ(Math.PI / 2), hubMat = new THREE.MeshStandardMaterial({ color: '#e8eaee', metalness: 0.6, roughness: 0.3 });
const frameGeo = new THREE.BoxGeometry(0.05, 0.035, 0.29), frameMat = new THREE.MeshStandardMaterial({ color: '#3a3f4b', roughness: 0.45, metalness: 0.3 });
const strapGeo = new THREE.TorusGeometry(0.063, 0.014, 6, 16).rotateX(Math.PI / 2), strapMat = new THREE.MeshStandardMaterial({ color: '#e0505f', roughness: 0.5 });
/** The skates, made once for each rig: a frame and four wheels under each sole, a strap round the ankle (the shin's own, so it stays round it as the shin leans over a level skate); they fold away (`k` 0) into the sole. */
export function skates(k, kid = hero) {
  if (!kid || (!kid.inline && k < 0.02)) return;
  if (!kid.inline) {
    const F = -kid.dims.shin;
    kid.inline = kid.knees.map((kn) => {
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
  for (const g of kid.inline) { const st = g.userData.strap; g.visible = st.visible = k > 0.02; g.scale.set(1, Math.max(0.02, k), Math.max(0.3, k)); st.scale.setScalar(Math.max(0.5, k)); }
}
/** Each frame: the skates' wheels out or folded, the board there under your feet or not (coming and going in a spin), the jet, the spray. */
export function gear(dt) {
  const swapK = J.swap ? clamp(J.swap.t / 0.4, 0, 1) : 1, skating = J.gear === 'skates' && J.arrive === undefined;
  J.wheelK = damp(J.wheelK ?? 1, skating && swapK > 0.5 ? 1 : 0, 14, dt); // (folding at the top of the hop, out again as you land)
  skates(J.wheelK);
  spin(hero, skating ? dt : 0);
  J.boardK = damp(J.boardK ?? 0, J.gear === 'board' && J.arrive === undefined ? 1 : 0, 9, dt);
  placeBoard(dt);
}
const spin = (kid, dt) => { if (kid && kid.inline) for (const g of kid.inline) for (const w of g.userData.wheels) w.rotation.x -= J.v * dt / WHEEL; }; // (the wheels turn as you go)
/** Your friend's own: her wheels, or a board under her feet, where she is (`p`: x, z, and y, the ground there). */
export function gearBeside(kid, p, dt) {
  skates(J.wheelK, kid); spin(kid, J.gear === 'skates' ? dt : 0); if (J.gear !== 'board' && !boards[1]) return;
  const B = boards[1] || (boards[1] = buildBoard()), k = J.boardK; B.g.visible = k > 0.02; if (!B.g.visible) return;
  feetPose(B.g.position, B.g.quaternion); B.g.position.x += p.x - player.x; B.g.position.z += p.z - player.z; B.g.position.y += p.y - groundAt(player.x, player.z); B.g.scale.setScalar(BS * Math.min(1, k * 1.15)); clear(B); flame(B, 0.9);
}
/** The gear put away, yours or your friend's (`kid`). */
export function putAway(kid = null) { if (kid) { skates(0, kid); if (boards[1]) boards[1].g.visible = false; } else { showBoard(false); skates(0); } }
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
  const board = boards[0]; if (!board) return;
  const k = J.boardK;
  board.g.visible = k > 0.02;
  feetPose(board.g.position, board.g.quaternion);
  board.g.scale.setScalar(BS * Math.min(1, k * 1.15));
  if (k > 0.9) clear(board);
  flame(board, 1);
  // the spray: sand or snow behind as you hover
  const bx = board.g.position.x - Math.sin(J.base) * 0.5, bz = board.g.position.z - Math.cos(J.base) * 0.5, by = groundAt(bx, bz) + 0.05;
  if (k > 0.9 && J.hover > 0.5 && J.v > 3 && J.surface !== 'ground') emit(bx, by, bz, J.surface === 'snow' ? 'snow' : 'sand', clamp(J.v / 12, 0.4, 1.4), dt);
  updateSpray(dt);
}
/** A board kept above the ground, always. */
function clear(board) {
    // (the board above the ground, always: the owner, "make sure board stays above ground": each wheel's lowest point
    // against the ground under it, over a hump or a hollow or across a slope, and the board raised till none is below)
    board.g.updateMatrixWorld(true);
    let need = 0;
    for (const w of board.wheels) { w.getWorldPosition(BW); need = Math.max(need, groundAt(BW.x, BW.z) + 0.005 - (BW.y - 0.036 * BS)); }
    if (need > 0) { board.g.position.y += need; board.g.updateMatrixWorld(true); }
}
/** Its jet's flame, as hard as it pushes. */
function flame(board, share) {
  const k = J.boardK;
  // the flame: its length and width by the thrust, flickering, and a burst as it comes; the nozzle's glow
  const burst = J.swap && J.gear === 'board' ? Math.sin(Math.PI * clamp(J.swap.t / 0.55, 0, 1)) * 1.4 : 0;
  const t = Math.max(J.thrust || 0, burst) * (k > 0.3 ? share : 0), fl = 0.85 + 0.3 * Math.sin(J.t * 41) * Math.sin(J.t * 23);
  board.flame.scale.set(0.7 + t * 0.7, 0.7 + t * 0.7, Math.max(0.01, t * fl * 1.1)); board.core.scale.set(1, 1, Math.max(0.01, t * fl * 0.6));
  board.flame.visible = board.core.visible = t > 0.05;
  board.nozzle.emissiveIntensity = 0.3 + t * 2.2;
}

// ── the board: a skateboard with a thruster (the owner, 2026-12-04: "how about a skateboard which has thruster, walking
// only on stairs, sands and snow need skateboard thrust because can't skate on it"; "we can have cool pose and animation
// and stunt with skate board"). Drawn in code: a deck with both tails turned up, grip on top, a stripe; two trucks and
// four wheels; at the tail a jet pod whose nozzle glows and whose flame (two cones, blue and a white core) grows with the
// thrust and flickers. Over sand and snow it hovers on its jet and kicks up a spray. ──
export const BOARD_UP = 0.12;          // (the deck's top above the ground, on its wheels)
export const HOVER = 0.24;             // (and how much higher it rides on its jet over sand and snow)
export const BS = 1.3;                 // (the board drawn a third larger than a real one: beside a child of these proportions a real one was lost)
const boards = []; // (yours, and your friend's)
let spray = null;
function buildBoard() {
  const board = { wheels: [] }, g = new THREE.Group(), deckMat = std('#ef6d3a', { flatShading: false }), grip = std('#2a2e36'), metal = std('#c9ccd2', { metalness: 0.6, roughness: 0.35 }), wheelMat = std('#7fe3cf'), pod = std('#59606c', { metalness: 0.5, roughness: 0.4 });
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
  return Object.assign(board, { g, flame, core, nozzle: nozzleMat });
}
function buildSpray() {
  // a spray of sand or snow kicked up behind: one pool of points
  const N = 90, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, size: 0.32, vertexColors: true, transparent: true, depthWrite: false }));
  pts.frustumCulled = false; scene.add(pts);
  spray = { pts, pos, col, vel: new Float32Array(N * 3), life: new Float32Array(N), n: N, next: 0, acc: 0 };
}
export function showBoard(on) { if (!boards[0] && on) { boards[0] = buildBoard(); buildSpray(); } if (boards[0]) { boards[0].g.visible = on; spray.pts.visible = on; } }
/** Throw a few bits from a spot: sand, snow or sparks. */
function emit(x, y, z, kind, k, dt) {
  const S = spray; S.acc += k * dt * (kind === 'spark' ? 90 : 60);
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
  const S = spray; if (!S) return;
  for (let i = 0; i < S.n; i++) {
    if (S.life[i] <= 0) { S.pos[i * 3 + 1] = -9999; continue; }
    S.life[i] -= dt; S.vel[i * 3 + 1] -= 6 * dt;
    for (let a = 0; a < 3; a++) S.pos[i * 3 + a] += S.vel[i * 3 + a] * dt;
  }
  S.pts.geometry.attributes.position.needsUpdate = true; S.pts.geometry.attributes.color.needsUpdate = true;
}
