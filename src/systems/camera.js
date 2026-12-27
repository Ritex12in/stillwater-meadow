// Third-person camera that orbits you and pulls in instead of clipping into hills, walls or the
// boat roof (trees open instead: see inLeaves). Photo mode and stargazing take over through `hooks.camera`.
import * as THREE from 'three';
import { camera, canvas } from '../core/render.js';
import { reduceMotion } from '../core/env.js';
import { damp, smooth, angDiff } from '../core/math.js';
import { heightAt, seaAt } from '../core/shape.js';
import { onRebase } from '../core/fold.js';
import { seaLift } from './doom.js';
import { dipFrom } from '../core/bend.js';
import { openLeaves, openThings } from '../core/materials.js';
import { hooks } from '../core/state.js';
import { camState, joy } from './input.js';
import { treeSpots } from '../world/vegetation.js';
import { landUnder } from '../world/terrain.js';
import { aloft } from '../world/aloft.js';
import { railBy } from '../world/pathside.js';

export const camTarget = new THREE.Vector3();
const want = new THREE.Vector3();
let init = false, dist = camState.dist, fall = null;
const at = new THREE.Vector3(); // (where the camera would stand but for a way down)
const NEAR_LEAVES = 4.2, WAY = 1.9; // (how far before the lens the leaves are open, and how wide the way through them to you: core/materials.js windowed)
/** You have been set down somewhere else at once (main.js travelTo), be it only fifty metres off: the camera is there at once too. (It flew over, and at that speed the woods are drawn as from an aeroplane.) */
export const cutCamera = () => { init = false; };
/** Come down to the usual view from `up` metres above it, in `secs` seconds: quickly at first, then gently (features/arrival.js). */
export const comeDown = (up, secs) => { fall = { t: 0, up, secs }; };
function comingDown(dt, yaw) { if (!fall) return; fall.t += dt / fall.secs; const k = Math.max(0, 1 - fall.t) ** 3; camera.position.x += Math.sin(yaw) * fall.up * 0.42 * k; camera.position.z += Math.cos(yaw) * fall.up * 0.42 * k; camera.position.y += fall.up * k; if (fall.t >= 1) fall = null; }
/**
 * The camera frames the world (docs/beauty-and-discovery.md step D, after the owner's pictures, where the land fills the
 * frame and the child is small in it): it looks over the head rather than at it, so the child sits low in the picture,
 * by AIM_UP of the distance. And when you have stood still a while and left the camera alone, it rests: it draws back,
 * lowers toward the horizon and drifts slowly round, a composed view, until you move or touch it; the other way round again
 * before a machine, a furnace or a wall would come between you.
 */
const AIM_UP = 0.11, REST_AFTER = 25, REST_BACK = 0.35, REST_PITCH = 0.22, REST_TURN = 0.018;
let rest = 0, still = 0, restYaw = 0, restWay = 1, restV = 0, restLook = 0, lastKey = ''; // (restWay: which way it drifts, 1 or -1, or 0: neither is free; restV: as it goes by now; restLook: when it looks ahead next)
const lastFocus = new THREE.Vector3(), aim = new THREE.Vector3();
// (the plane laid anew: the view goes along at once, or what is left of this frame would ask for the land at the old numbers, and seconds would go into working it out)
onRebase((dx, dz) => { for (const p of [at, camTarget, lastFocus, aim, camera.position]) { p.x += dx; p.z += dz; } });
/** For tests: how far the camera has come to rest (0..1), and how far it stands. */
export const camView = () => ({ rest, still, dist, way: restV, thick, tight, spot: spot.slice() });

/** Whoever sets up something solid says here what the camera is to keep out of: `(x, y, z, you) => boolean`, a spot asked every half metre or so on its way back from `you`, the point it looks at (world/observatory.js, systems/build.js, features/rocket.js). */
export const cameraWalls = [];
/**
 * What it does not stop at, but must not stand in, and what hides you where it stands between: a machine, a furnace right beside you. `(x, y, z) => the height of its top, or null` if that spot is not in it (machines/bulk.js, systems/build.js).
 */
export const bulks = [];
const topIn = (x, y, z) => { let top = null; for (const b of bulks) { const q = b(x, y, z); if (q !== null && (top === null || q > top)) top = q; } return top; };
/** How much of the line from the camera to you lies in such things (0..1): for the tests. */
export function hiddenShare(you) { if (topIn(camera.position.x, camera.position.y, camera.position.z) !== null) return 1; let n = 0; for (let k = 1; k <= 20; k++) { const u = k / 21; if (topIn(you.x + (camera.position.x - you.x) * u, you.y + 0.9 + (camera.position.y - you.y - 0.9) * u, you.z + (camera.position.z - you.z) * u) !== null) n++; } return n / 20; }
/** Would nothing that has been set up there stand before you, seen from this bearing, `d` metres off? */
function seesYou(yaw, pitch, d) {
  const c = Math.cos(pitch) * d, sn = Math.sin(yaw) * c, cs = Math.cos(yaw) * c, up = Math.sin(pitch) * d + 0.4;
  for (let k = 1; k <= 12; k++) { const u = k / 12, x = camTarget.x + sn * u, y = camTarget.y - 0.4 + up * u, z = camTarget.z + cs * u; if (topIn(x, y, z) !== null || cameraWalls.some((w) => w(x, y, z, camTarget))) return false; }
  return true;
}
/** The top of what lies at a spot: the land, or the water over it (the sea stands higher on the tides of the last weeks). */
const topOf = (x, z) => Math.max(heightAt(x, z), seaLift() > 0 && seaAt(x, z) > 0.3 ? 0.05 + seaLift() : 0.05);
/** What the camera cannot go through: what is built, and the ground. */
function solid(x, y, z) {
  for (const w of cameraWalls) if (w(x, y, z, camTarget)) return true;
  return y < topOf(x, z) + 0.35;
}
/** The crowns of the kinds of tree, at scale 1 (m): how far out four fifths of the leaves lie, and how high they begin. Measured on the models; a bare tree has none. */
const CROWN = { pine: [1.2, 1.1], slimpine: [1, 2.1], common: [1.8, 3], maple: [3.4, 2.9], birch: [1.8, 2.1], blossom: [2.9, 2.2], bonsai: [2.8, 2.3], normal: [2.6, 3.4], giant: [4.2, 3.3], willow: [3.4, 1], oak: [5.1, 3.4], japanesemaple: [2.7, 1.6], cloudpine: [2, 1.5], baobab: [3.3, 5.6], acacia: [4.3, 4.3], wisteria: [4.1, 2.8], bamboo: [2.8, 3], deadtree: [0, 0] };
/** A tree's crown: how far out it goes, and from what height to what height (m). */
export const crownOf = (t) => { const K = CROWN[t.family] || CROWN[t.type] || CROWN.common; return { r: K[0] * t.s, bottom: t.y + K[1] * t.s, top: t.y + (t.top || 5.2 * t.s) }; };
/**
 * Is a spot among a tree's leaves (its crown as an upright barrel)? Trees do not stop the camera: leaves and bark open by themselves between it and you, and right before the lens (core/materials.js
 * windowed). They pushed it in as walls do, and with a trunk at your back the picture was your hair. Only to stand in the midst of a crown is no good: there it looks for a clearer spot.
 * (Under a willow there is a room: its leaves are a curtain round it.)
 */
export function inLeaves(x, y, z, near) {
  for (const t of near) {
    const K = CROWN[t.family] || CROWN[t.type] || CROWN.common, r = K[0] * t.s, d2 = (x - t.x) ** 2 + (z - t.z) ** 2; if (d2 >= r * r) continue;
    const bottom = t.y + K[1] * t.s, top = t.y + (t.top || 5.2 * t.s), up = (2 * y - bottom - top) / (top - bottom);
    if (up > -1 && up < 1 && d2 < r * r * (1 - up ** 4) && !(t.family === 'willow' && up < 0.1 && d2 < r * r * 0.4)) return true;
  }
  return false;
}
/** Where it looks for one: at a share of its distance, and so much lower (rad), for under the leaves of a wood there is room. The first is where you have put it. */
const SPOTS = [[1, 0], [1, 0.1], [0.86, 0], [1, 0.19], [1.14, 0.06], [0.86, 0.14], [0.72, 0], [1.28, 0.1], [0.72, 0.16], [0.86, 0.24], [0.6, 0], [0.6, 0.12], [0.48, 0]];
/** How much less far the leaves are open before the lens when you have it close by you: what you stand beside is to stay whole. */
const lensShare = (d) => Math.min(1, 0.28 + 0.086 * d);
/** Where it looks for leaves before the lens: beside the middle of the picture and over it, as shares of how far off, and how much each counts. (Round you they are open anyway: core/materials.js.) */
const RAYS = [[0, 0.2, 1.2], [-0.32, 0.1, 1], [0.32, 0.1, 1], [-0.17, 0.32, 0.8], [0.17, 0.32, 0.8], [-0.62, 0.04, 0.5], [0.62, 0.04, 0.5]];
/** How much of the picture leaves would take that hang before the lens at a spot on its way back from you (0: none, about 9: nothing else to be seen). */
export function leavesBefore(yaw, p, d, near, you = camTarget) {
  if (!near.length) return 0; const sn = Math.sin(yaw), cs = Math.cos(yaw), cp = Math.cos(p), x = you.x + sn * cp * d, y = you.y + Math.sin(p) * d, z = you.z + cs * cp * d; let n = inLeaves(x, y, z, near) ? 1.6 : 0;
  for (const t of near) { const e = Math.hypot(t.x - x, t.z - z); if (e < 1.7 && y < t.y + (t.top || 5)) n += 1.7 - e; } // (a trunk at the lens)
  for (const [side, up, k] of RAYS) for (const off of [0.4 + NEAR_LEAVES * lensShare(d), 7.2]) if (inLeaves(x + (-sn * cp + cs * side) * off, y + (AIM_UP - Math.sin(p) + up) * off, z + (-cs * cp - sn * side) * off, near)) n += off < 7 ? k : k * 0.45;
  return n;
}
/** How many of nineteen looks along the view's line to you, from this bearing, end in something set up there. (Every half metre: the boom of a boat slipped through between seven looks.) */
function before(you, yaw) { const c = Math.cos(camState.pitch) * camState.dist, up = Math.sin(camState.pitch) * camState.dist + 0.4; let n = 0; for (let i = 2; i <= 20; i++) { const k = i / 20; if (topIn(you.x + Math.sin(yaw) * c * k, you.y + 0.9 + up * k, you.z + Math.cos(yaw) * c * k) !== null) n++; } return n; }
/** Which way round the view from its usual distance is free of leaves and walls, and of what would hide you, the nearest to `from` (how it stands, if nothing is said): for where you are set down (features/arrival.js: it came down into a crown, and the first picture was all leaves) or have got off a machine. */
export function clearYaw(you, from = camState.yaw) {
  const d = camState.dist, c = Math.cos(camState.pitch), up = Math.sin(camState.pitch), near = treeSpots.filter((t) => Math.abs(t.x - you.x) < d + 7 && Math.abs(t.z - you.z) < d + 7); let best = from, least = Infinity;
  for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI]) {
    const yaw = from + turn; let bad = Math.abs(turn) * 0.3 + before(you, yaw);
    for (const k of [0.35, 0.6, 0.8, 1]) { const x = you.x + Math.sin(yaw) * c * d * k, y = you.y + 1.3 + up * d * k, z = you.z + Math.cos(yaw) * c * d * k; if (solid(x, y, z)) bad += 5; else if (inLeaves(x, y, z, near)) bad += k === 1 ? 4 : 1; }
    if (bad < least) { least = bad; best = yaw; }
  }
  return best;
}
/** The leaves right before the lens open as far as this (m); further when it can find no spot without any. */
let opened = NEAR_LEAVES;
let lift = 0, leafy = 0, spot = SPOTS[0], asked = 0, thick = 0, held = 9, pace = 0; // (lift: how much higher it stands for what is behind you; leafy: how long leaves have filled the picture; spot: the one of SPOTS it has found, held: for how long; asked: when it looks again (s); thick: how many leaves there are even from there; pace: how fast you go)
let drawn = 1, dipTo = 0, dip = 0; // (the way to that spot, softly begun and ended: the share of its distance, and how much lower it stands by now)
let tight = 0, shoulder = 0.62; // (0..1: there is no room behind you, and it looks over your shoulder; how far beside you that is (m), to the right, or to the left where there is a wall)

/** How much higher the eye must stand for no rail of a fence to lie across the picture: the next two metres before it are asked. (To look up at the sky it stands low, and behind a fence there was a beam across the whole of it.) */
function overRails(p, sn, cs) {
  let up = 0; for (let d = 0.1; d < 2.3; d += 0.7) { const top = railBy(p.x - sn * d, p.z - cs * d, 0.7); if (top !== null) up = Math.max(up, top + 0.15 + 0.3 * d - p.y); }
  return Math.min(1.7, up);
}
let rail = 0; // (by how much it does)
let stood = 0; // (and by how much for what it would stand in: a workshop's roof, a wing. A flat red or teal patch filled the lower half of the picture)
let turning = null; // (you have got off a machine: the view goes round it, if it would hide you. { wait: till you stand beside it (s), to: the bearing, t, was: where the view stood in the last frame, from: the way you are to look, if that is not as it stands: `lookTo`; at: where you will stand, while you are still on your way there })
/** You have just got off: the view goes over to this bearing (or to the nearest from which nothing hides you), till you turn it yourself. */
export const lookTo = (yaw, at) => { if (turning) { turning.from = yaw; turning.at = at && { x: at.x, y: topOf(at.x, at.z), z: at.z }; } };
function goRound(dt, focus) {
  const T = turning; if ((T.wait -= dt) > 0) { T.was = camState.yaw; return; }
  if (T.at) { const d = Math.hypot(T.at.x - focus.x, T.at.z - focus.z); T.far = Math.min(T.far === undefined ? d : T.far, d); if (d < 0.7 || d > T.far + 1) T.at = null; } // (you stand there, or go somewhere else)
  const led = T.from !== undefined, off = (yaw) => Math.abs(angDiff(yaw, T.from));
  if (T.to === null) { const you = T.at || focus; T.to = clearYaw(you, T.from); T.by = { x: you.x, z: you.z }; T.was = camState.yaw; if (!led && Math.abs(angDiff(camState.yaw, T.to)) < 0.1) { turning = null; return; } }
  else if (led && !T.at && (T.ask = (T.ask || 0) - dt) <= 0) {
    T.ask = 0.3; const on = T.on, stands = on && Math.hypot(on.x - focus.x, on.z - focus.z) < 0.1; T.on = { x: focus.x, z: focus.z };
    if (Math.hypot(focus.x - T.by.x, focus.z - T.by.z) < 2) { if (stands && before(focus, T.to)) T.to = clearYaw(focus, T.to); } // (what you left has pushed you a step aside: the nearest bearing that is clear from there)
    else { const to = clearYaw(focus, T.from); T.n = T.next !== undefined && Math.abs(angDiff(to, T.next)) < 0.05 ? T.n + 1 : 0; T.next = to; if (T.n > 1 && (off(to) < off(T.to) - 0.2 || !seesYou(T.to, camState.pitch, camState.dist))) { T.to = to; T.by = T.on; } }
  } // (the boat you came in stands right behind you, and the view beside it: some steps on nothing hides you any more, and it comes round. It is chosen for where you will stand, and anew only when you have walked on two metres, not for each spot on the way: wading past a seaplane's wing it went to and fro, and all the way round)
  if (Math.abs(camState.yaw - T.was) > 1e-4 || (T.t += dt) > (led ? 12 : 1.8) || (led && off(camState.yaw) < 0.05)) { turning = null; return; } // (you turn it yourself: then it is yours)
  camState.yaw += angDiff(camState.yaw, T.to) * (1 - Math.exp(-dt * (led ? 1.9 : 3.4))); T.was = camState.yaw;
}

// ── Riding (systems/ride.js) ───────────────────────────────────
/**
 * The view goes with the machine. It holds its place to it exactly (at 340 m/s a camera that trailed by a tenth of a second would be 34 m behind) and only
 * its bearing, its distance and its tilt come late: it swings round after a turn, so that the turn is seen, comes back behind the machine when you have left
 * the mouse alone, and stands further back, wider and calmer, the faster you go. Set by systems/ride.js:
 * dist, up (how far over the machine it looks), pitch (where it likes to stand), lead (how far ahead it looks at full speed), top (the machine's best speed),
 * rot, v, vy (how the machine goes), turned (how far it turned since the last frame), ox, oy, oz (you are still on your way into its seat: the view goes with you), jolt (0..1: it is shaken, and settles).
 */
export const rideCam = { on: false, back: 0, dist: 9, up: 1.4, pitch: 0.3, lead: 0, top: 10, rot: 0, v: 0, vy: 0, air: false, turned: 0, ox: 0, oy: 0, oz: 0, jolt: 0 };
const FOV = camera.fov, NEAR = camera.near, from = new THREE.Vector3(), foot = new THREE.Vector3();
let riding = false, rT = 0, rDist = 9, rLag = 0, rTilt = 0, rY = 0, rFov = 0, rDip = 0, rWall = 1, clockR = 0, touched = -9; // (rWall: the share of its distance that is free)
const touch = (e) => { if (rideCam.on && (document.pointerLockElement === canvas || (e.buttons && e.pointerId !== joy.id))) touched = clockR; }; // (a finger on the stick steers: it does not turn the view)
window.addEventListener('pointermove', touch, { passive: true }); document.addEventListener('mousemove', touch, { passive: true });
/** The ride is over: back to the view on foot, from where the camera is. */
export function endRideView() { rideCam.on = false; riding = false; turning = { wait: 0.4, to: null, t: 0, was: camState.yaw }; if (rFov || camera.near !== NEAR) { rFov = 0; camera.fov = FOV; camera.near = NEAR; camera.updateProjectionMatrix(); } }
function rideView(dt, you) {
  const R = rideCam, fast = Math.min(1, Math.abs(R.v) / Math.max(1, R.top)), focus = foot.set(you.x + R.ox, you.y + R.oy, you.z + R.oz);
  if (!riding) { riding = true; rT = 0; from.copy(camera.position); from.x -= focus.x; from.y -= focus.y; from.z -= focus.z; if (from.lengthSq() > 6400) rT = 1; /* (from somewhere else altogether it is there at once) */ rDist = R.dist; rLag = 0; rTilt = 0; rY = 0; rDip = 0; rWall = 1; R.lastY = focus.y; touched = -9; clockR = 0; }
  clockR += dt; rT = Math.min(1, rT + dt / 1.1);
  // left alone, it comes back behind the machine
  const alone = clockR - touched;
  if (alone > 1.5 && R.v > 1.5) { const k = 1 - Math.exp(-dt * smooth(1.5, 4, alone) * (0.5 + fast)); camState.yaw += angDiff(camState.yaw, R.rot + Math.PI) * k; camState.pitch += (R.pitch - camState.pitch) * k * 0.6; }
  rLag = damp(Math.max(-0.7, Math.min(0.7, rLag - R.turned * 0.75)), 0, 2.4, dt); R.turned = 0;
  rTilt = damp(rTilt, R.air && R.v > 5 ? -0.55 * Math.atan2(R.vy, R.v) : 0, 1.6, dt);
  // on the ground the small bumps are left out of it; in the air it goes exactly with the machine
  const dy = focus.y - R.lastY; R.lastY = focus.y; rY = R.air || Math.abs(dy) > 2 ? damp(rY, 0, 6, dt) : damp(rY - dy, 0, 7, dt);
  rDist = damp(rDist, R.dist * (camState.dist / 8.4) * (1 + 0.4 * fast), 1.8, dt);
  // the higher you are the lower the horizon lies, on a ball as small as this one: 10 degrees under your eyes from 200 m up, 34 from where the fastest one flies. The whole view is tipped down by that,
  // or there would be nothing but sky in it
  rDip = damp(rDip, R.air ? 0.9 * Math.max(0, Math.asin(dipFrom(camera.position.y)) - 0.03) : 0, 1.5, dt);
  const yaw = camState.yaw + rLag, pitch = Math.max(-0.3, Math.min(1.45, camState.pitch + rTilt + rDip)), cp = Math.cos(pitch), y0 = focus.y + rY + R.up, sx = Math.sin(yaw) * cp, sy = Math.sin(pitch), sz = Math.cos(yaw) * cp;
  // slowly on the ground it keeps out of what stands there, as on foot: it comes up nearer, but not to the back of your head: a wall as close as that is open (throughWalls). In steps no wider than a wall is thick:
  // from the far side of the old dome's one saw nothing but the dome
  let room = 1; const n = Math.ceil(rDist / 0.3); if (!R.air && R.v < 14) for (let i = Math.ceil(n * 0.3); i <= n && room === 1; i++) { const d = rDist * i / n; if (cameraWalls.some((w) => w(focus.x + sx * d, y0 + sy * d, focus.z + sz * d, camTarget))) room = Math.max(R.back ? 0.55 : 0.24, (i - 1) / n); }
  rWall = damp(rWall, room, room < rWall ? 9 : 1.2, dt); const D = rDist * rWall; want.set(sx * D, y0 - focus.y + sy * D, sz * D);
  if (rT < 1) { const e = 1 - (1 - rT) ** 3; want.lerpVectors(from, want, e); }
  camera.position.set(focus.x + want.x, focus.y + want.y, focus.z + want.z);
  // (from the air by the tiles that are made: to ask the land itself, with its rivers and trails, takes a tenth of a second and more where nobody has been)
  const floor = (aloft() ? Math.max(0.05 + seaLift(), landUnder(camera.position.x, camera.position.z)) : topOf(camera.position.x, camera.position.z)) + 0.7, over = camera.position.y - floor; if (over < 0) camera.position.y = floor;
  const lead = R.lead * fast * Math.max(0, -Math.cos(angDiff(yaw, R.rot))); // (looking past it, the way it goes; not when you look back)
  camTarget.set(focus.x, focus.y + 1.3, focus.z);
  const cd = Math.cos(rDip), sd = Math.sin(rDip), ahead = lead * cd + rDist * AIM_UP * sd * Math.max(0, -Math.cos(angDiff(yaw, R.rot)));
  camera.lookAt(aim.set(focus.x + Math.sin(R.rot) * ahead, y0 + rDist * AIM_UP * cd - lead * sd, focus.z + Math.cos(R.rot) * ahead));
  R.jolt = Math.max(0, R.jolt - dt * 1.9); if (R.jolt > 0.01 && !reduceMotion) { const j = R.jolt * R.jolt * 0.022; camera.rotateX(Math.sin(clockR * 61) * j); camera.rotateZ(Math.sin(clockR * 47 + 1) * j * 0.8); }
  // (and nothing is near you up there: the further off the picture begins, the finer it tells what lies before what far out. From 2600 m the sea's bed came through the sea in dark strokes)
  const wide = 9 * smooth(25, 340, R.v), near = NEAR + (R.air ? Math.min(3, rDist * 0.2) * smooth(20, 90, over) : 0);
  if (Math.abs(wide - rFov) > 0.02 || Math.abs(near - camera.near) > 0.05 * camera.near) { rFov = damp(rFov, wide, 1.5, dt); camera.fov = FOV + rFov; camera.near = near; camera.updateProjectionMatrix(); }
  // (so that the view on foot goes on from here)
  at.copy(camera.position); dist = rDist; still = 0; rest = 0;
}

/** On wheels, or on foot with skates: a wall between you and the lens is open where you are behind it. It is opened toward a spot as far before you as what you ride reaches back (`rideCam.back`, 0: not at all), so that this stays whole. */
function throughWalls(you) {
  const b = rideCam.back; if (!b) return; const p = camera.position, dx = p.x - you.x, dy = p.y - you.y - 1.15, dz = p.z - you.z, d = Math.hypot(dx, dy, dz), k = Math.min(0.5, b / Math.max(d, 0.1));
  openThings(you.x + dx * k, you.y + 1.15 + dy * k, you.z + dz * k, 1.1, Math.max(0, Math.min(2.4, d - b - 0.8)), 0.8);
}
export function updateCamera(dt, focus) {
  let handled = false;
  for (const h of hooks.camera) if ((handled = h(dt, camTarget))) break;
  if (handled) { if (handled !== 'leaves') openLeaves(0, 0, 0, 0); return; } // (a picture of something else: no window in the leaves toward you. 'leaves': whoever holds the camera has opened them toward what it shows)
  if (rideCam.on) { rideView(dt, focus); comingDown(dt, camState.yaw); openLeaves(focus.x, focus.y + 1, focus.z, Math.max(2, rideCam.dist * 0.24), NEAR_LEAVES); throughWalls(focus); return; }
  if (turning) goRound(dt, focus);
  camTarget.set(focus.x, focus.y + 1.3, focus.z);
  // resting: still, and the camera left alone, for a while
  const key = camState.yaw.toFixed(4) + ',' + camState.pitch.toFixed(4) + ',' + camState.dist.toFixed(3);
  if (lastFocus.distanceToSquared(focus) > 0.0004 || key !== lastKey) { still = 0; restWay = 1; restV = 0; if (restYaw) { camState.yaw += restYaw; restYaw = 0; } } else still += dt;
  if (dt > 0) pace = damp(pace, Math.min(20, lastFocus.distanceTo(focus) / dt), 4, dt); lastFocus.copy(focus);
  rest = damp(rest, still > REST_AFTER ? 1 : 0, still > REST_AFTER ? 0.35 : 6, dt);
  const pitch = camState.pitch + (REST_PITCH - camState.pitch) * 0.6 * rest, wantDist = camState.dist * (1 + REST_BACK * rest);
  if (rest > 0.001) {
    if ((restLook -= dt) <= 0) { restLook = 0.4; const free = (w) => [0.12, 0.27].every((a) => seesYou(camState.yaw + restYaw + w * a, pitch, wantDist)); if (!free(restWay)) restWay = free(-restWay) ? -restWay : 0; }
    restV = damp(restV, restWay, 1.2, dt); restYaw += REST_TURN * rest * restV * dt;
  }
  const yaw = camState.yaw + restYaw;
  lastKey = camState.yaw.toFixed(4) + ',' + camState.pitch.toFixed(4) + ',' + camState.dist.toFixed(3);
  const near = treeSpots.filter((t) => Math.abs(t.x - focus.x) < wantDist * 1.3 + 4 && Math.abs(t.z - focus.z) < wantDist * 1.3 + 4);
  // how far one can draw back at a tilt before something solid comes
  const sn = Math.sin(yaw), cs = Math.cos(yaw), hits = (test, p, d) => { const c = Math.cos(p) * d; return test(camTarget.x + sn * c, camTarget.y + Math.sin(p) * d, camTarget.z + cs * c, near); };
  const room = (p) => { for (let i = 1; i <= 14; i++) { const d = (wantDist * i) / 14; if (hits(solid, p, d)) return Math.max(1.2, d - 0.5); } return wantDist; };
  // (a bank or a wall close behind you: it rises over it rather than come up to your neck, if there is more room above)
  // (but not to look down on two heads from two metres above them, which was all one saw in a doorway: there it comes over the shoulder)
  let up = 0; const least = Math.min(3.4, wantDist * 0.7); let most = room(pitch); if (most < least) for (const u of [0.3, 0.6, 0.9]) { const p = Math.min(1.35, pitch + u), r = room(p); if (r > most + 0.5 && r >= Math.min(least, 2.9)) { most = r; up = p - pitch; if (r >= least) break; } }
  const cutTo = !init; lift = cutTo ? up : damp(lift, up, up > lift ? 5 : 1.6, dt);
  // (leaves before the lens for longer than it takes to run by: a little lower, nearer or further off, where there are fewest; and it stays there until another is a good deal clearer)
  if ((asked -= dt) <= 0 || cutTo) {
    const step = 0.2 + Math.max(0, -asked), slow = pace < 1.5, full = ([k, low]) => leavesBefore(yaw, pitch + lift - low, wantDist * k, near), costs = (s) => (s !== SPOTS[0] && (wantDist * s[0] < 2.6 || hits(solid, pitch + lift - s[1], wantDist * s[0])) ? 99 : full(s) + 2.4 * Math.abs(1 - s[0]) + 5 * s[1]); asked = 0.2;
    thick = near.length ? full(SPOTS[0]) : 0; leafy = cutTo ? (thick > 1.5 ? 1 : 0) : thick > 1.5 ? Math.min(1, leafy + step * (slow ? 1 : 0.3)) : Math.max(0, leafy - 0.4 * step); held += step;
    // (on your way through a wood something is always before the lens, and it fades: it does not go to and fro for that)
    let to = spot; if (leafy < 0.2) to = SPOTS[0]; else if (leafy > 0.45 || cutTo) { let least = costs(spot) - (slow ? 0.8 : 3); for (const s of SPOTS) { const c = costs(s); if (c < least) { least = c; to = s; } } }
    if (to !== spot && (cutTo || held > (slow ? 1 : 4))) { spot = to; held = 0; } if (spot !== SPOTS[0]) thick = full(spot);
  }
  opened = damp(opened, leafy > 0.35 && thick > 2.5 ? 5.4 : NEAR_LEAVES, 2.4, dt); openLeaves(focus.x, focus.y + 0.75, focus.z, WAY, opened * lensShare(dist)); openThings(focus.x, focus.y + 1.15, focus.z, 0.85, Math.min(2.4, dist * 0.28), 0.8);
  if (cutTo) { drawn = spot[0]; dipTo = dip = spot[1]; } drawn = damp(drawn, spot[0], 1.4, dt); dipTo = damp(dipTo, spot[1], 1.4, dt); dip = damp(dip, dipTo, 1.4, dt); const share = drawn, tilt = pitch + lift - dip, wall = room(tilt);
  const free = wall < wantDist ? Math.min(wall, wantDist * share) : wantDist * share;
  // snap in quickly when something solid is in the way, else go gently, and ease back out slowly
  dist = free < dist ? damp(dist, free, wall < dist && wall < wantDist ? 18 : 3.5, dt) : damp(dist, free, 2.5, dt);
  const cp = Math.cos(tilt), sx = sn * cp, sy = Math.sin(tilt), sz = cs * cp;
  // (no room behind you: over the shoulder, beside your head and a little above it, and the picture is what lies before you)
  { const t = smooth(3.1, 2.1, wall), free2 = (w) => !solid(camTarget.x + sx * dist + cs * w, camTarget.y + sy * dist + 0.5, camTarget.z + sz * dist - sn * w); if (t > 0 && !free2(shoulder)) shoulder = free2(-shoulder) ? -shoulder : shoulder; tight = cutTo ? t : damp(tight, t, 3.5, dt); }
  const beside = shoulder * tight * (tight > 0.02 && solid(camTarget.x + sx * dist + cs * shoulder * tight, camTarget.y + sy * dist + 0.5 * tight, camTarget.z + sz * dist - sn * shoulder * tight) ? 0.3 : 1), above = 0.5 * tight;
  want.set(camTarget.x + sx * dist + cs * beside, camTarget.y + sy * dist + above, camTarget.z + sz * dist - sn * beside);
  const floor = topOf(want.x, want.z) + (pitch > 0.25 ? 1 : pitch > 0.1 ? 0.4 + (pitch - 0.1) * 4 : 0.4); // (over the grass of a slope behind you; near the ground only when you look up)
  if (want.y < floor) want.y = floor;
  const beam = want.y < floor + 1.6 ? overRails(want, sn, cs) : 0; rail = cutTo ? beam : damp(rail, beam, beam > rail ? 4 : 1.2, dt); want.y += rail; // (and it looks the same way as before)
  let clear2 = want.y; for (let i = 0; i < 3; i++) { const top = topIn(want.x, clear2, want.z); if (top === null) break; clear2 = top + 0.4; } const need = clear2 - want.y; stood = cutTo ? need : damp(stood, need, need > stood ? 11 : 1.6, dt); want.y += stood;
  if (!init || at.distanceToSquared(want) > 6400) { at.copy(want); init = true; dist = free; } // (set down somewhere else altogether: the camera is there at once. It used to fly over, and land was made ready all along its way)
  else at.lerp(want, 1 - Math.exp(-dt * 9));
  camera.position.copy(at);
  comingDown(dt, yaw);
  // (looking over the head, by a share of the distance: the child low in the frame, the land above it)
  camera.lookAt(aim.set(camTarget.x + cs * beside, camTarget.y + above + dist * AIM_UP + rail * 0.8, camTarget.z - sn * beside));
}
