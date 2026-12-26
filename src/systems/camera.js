// Third-person camera that orbits you and pulls in instead of clipping into hills, tree
// canopies or the boat roof. Photo mode and stargazing take over through `hooks.camera`.
import * as THREE from 'three';
import { camera, canvas } from '../core/render.js';
import { reduceMotion } from '../core/env.js';
import { damp, smooth, angDiff } from '../core/math.js';
import { heightAt, seaAt } from '../core/shape.js';
import { onRebase } from '../core/fold.js';
import { seaLift } from './doom.js';
import { dipFrom } from '../core/bend.js';
import { openLeaves } from '../core/materials.js';
import { hooks } from '../core/state.js';
import { camState, joy } from './input.js';
import { treeSpots } from '../world/vegetation.js';
import { landUnder } from '../world/terrain.js';
import { aloft } from '../world/aloft.js';
import { boat } from '../characters/boat.js';

export const camTarget = new THREE.Vector3();
const want = new THREE.Vector3();
let init = false, dist = camState.dist, fall = null;
const at = new THREE.Vector3(); // (where the camera would stand but for a way down)
/** You have been set down somewhere else at once (main.js travelTo), be it only fifty metres off: the camera is there at once too. (It flew over, and at that speed the woods are drawn as from an aeroplane.) */
export const cutCamera = () => { init = false; };
/** Come down to the usual view from `up` metres above it, in `secs` seconds: quickly at first, then gently (features/arrival.js). */
export const comeDown = (up, secs) => { fall = { t: 0, up, secs }; };
function comingDown(dt, yaw) { if (!fall) return; fall.t += dt / fall.secs; const k = Math.max(0, 1 - fall.t) ** 3; camera.position.x += Math.sin(yaw) * fall.up * 0.42 * k; camera.position.z += Math.cos(yaw) * fall.up * 0.42 * k; camera.position.y += fall.up * k; if (fall.t >= 1) fall = null; }
/**
 * The camera frames the world (docs/beauty-and-discovery.md step D, after the owner's pictures, where the land fills the
 * frame and the child is small in it): it looks over the head rather than at it, so the child sits low in the picture,
 * by AIM_UP of the distance. And when you have stood still a while and left the camera alone, it rests: it draws back,
 * lowers toward the horizon and drifts slowly round, a composed view, until you move or touch it.
 */
const AIM_UP = 0.11, REST_AFTER = 25, REST_BACK = 0.35, REST_PITCH = 0.22, REST_TURN = 0.018;
let rest = 0, still = 0, restYaw = 0, lastKey = '';
const lastFocus = new THREE.Vector3(), aim = new THREE.Vector3();
// (the plane laid anew: the view goes along at once, or what is left of this frame would ask for the land at the old numbers, and seconds would go into working it out)
onRebase((dx, dz) => { for (const p of [at, camTarget, lastFocus, aim, camera.position]) { p.x += dx; p.z += dz; } });
/** For tests: how far the camera has come to rest (0..1), and how far it stands. */
export const camView = () => ({ rest, still, dist });

/** Whoever builds something to walk about in says here what the camera is to keep out of: `(x, y, z) => boolean`, a spot asked every half metre or so (world/observatory.js). */
export const cameraWalls = [];
/** The top of what lies at a spot: the land, or the water over it (the sea stands higher on the tides of the last weeks). */
const topOf = (x, z) => Math.max(heightAt(x, z), seaLift() > 0 && seaAt(x, z) > 0.3 ? 0.05 + seaLift() : 0.05);
// Rough solid shapes the camera should stay out of: tree crowns as vertical capsules.
function blocked(x, y, z, near) {
  for (const w of cameraWalls) if (w(x, y, z)) return true;
  if (y < topOf(x, z) + 0.35) return true;
  for (const t of near) {
    const r = t.type === 'pine' ? 1.3 * t.s : 1.5 * t.s;
    const bottom = t.y + (t.type === 'pine' ? 1.2 : 1.8) * t.s, top = t.y + (t.top || 5.2 * t.s);
    if (y > bottom && y < top && (x - t.x) ** 2 + (z - t.z) ** 2 < r * r) return true;
  }
  // the boat canopy (a box around the roof)
  const bx = x - boat.position.x, bz = z - boat.position.z;
  if (Math.abs(y - (boat.position.y + 1.6)) < 0.45 && bx * bx + bz * bz < 1.6 * 1.6) return true;
  return false;
}

// ── Riding (systems/ride.js) ───────────────────────────────────
/**
 * The view goes with the machine. It holds its place to it exactly (at 340 m/s a camera that trailed by a tenth of a second would be 34 m behind) and only
 * its bearing, its distance and its tilt come late: it swings round after a turn, so that the turn is seen, comes back behind the machine when you have left
 * the mouse alone, and stands further back, wider and calmer, the faster you go. Set by systems/ride.js:
 * dist, up (how far over the machine it looks), pitch (where it likes to stand), lead (how far ahead it looks at full speed), top (the machine's best speed),
 * rot, v, vy (how the machine goes), turned (how far it turned since the last frame), ox, oy, oz (you are still on your way into its seat: the view goes with you), jolt (0..1: it is shaken, and settles).
 */
export const rideCam = { on: false, dist: 9, up: 1.4, pitch: 0.3, lead: 0, top: 10, rot: 0, v: 0, vy: 0, air: false, turned: 0, ox: 0, oy: 0, oz: 0, jolt: 0 };
const FOV = camera.fov, NEAR = camera.near, from = new THREE.Vector3(), foot = new THREE.Vector3();
let riding = false, rT = 0, rDist = 9, rLag = 0, rTilt = 0, rY = 0, rFov = 0, rDip = 0, clockR = 0, touched = -9;
const touch = (e) => { if (rideCam.on && (document.pointerLockElement === canvas || (e.buttons && e.pointerId !== joy.id))) touched = clockR; }; // (a finger on the stick steers: it does not turn the view)
window.addEventListener('pointermove', touch, { passive: true }); document.addEventListener('mousemove', touch, { passive: true });
/** The ride is over: back to the view on foot, from where the camera is. */
export function endRideView() { rideCam.on = false; riding = false; if (rFov || camera.near !== NEAR) { rFov = 0; camera.fov = FOV; camera.near = NEAR; camera.updateProjectionMatrix(); } }
function rideView(dt, you) {
  const R = rideCam, fast = Math.min(1, Math.abs(R.v) / Math.max(1, R.top)), focus = foot.set(you.x + R.ox, you.y + R.oy, you.z + R.oz);
  if (!riding) { riding = true; rT = 0; from.copy(camera.position); from.x -= focus.x; from.y -= focus.y; from.z -= focus.z; if (from.lengthSq() > 6400) rT = 1; /* (from somewhere else altogether it is there at once) */ rDist = R.dist; rLag = 0; rTilt = 0; rY = 0; rDip = 0; R.lastY = focus.y; touched = -9; clockR = 0; }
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
  const yaw = camState.yaw + rLag, pitch = Math.max(-0.3, Math.min(1.45, camState.pitch + rTilt + rDip)), cp = Math.cos(pitch), y0 = focus.y + rY + R.up;
  want.set(Math.sin(yaw) * cp * rDist, y0 - focus.y + Math.sin(pitch) * rDist, Math.cos(yaw) * cp * rDist);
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

export function updateCamera(dt, focus) {
  let handled = false;
  for (const h of hooks.camera) if (h(dt, camTarget)) { handled = true; break; }
  if (handled) { openLeaves(0, 0, 0, 0); return; } // (a picture of something else: no window in the leaves toward you)
  if (rideCam.on) { rideView(dt, focus); comingDown(dt, camState.yaw); openLeaves(focus.x, focus.y + 1, focus.z, Math.max(2, rideCam.dist * 0.24)); return; }
  openLeaves(focus.x, focus.y + 0.75, focus.z, 1.9);
  camTarget.set(focus.x, focus.y + 1.3, focus.z);
  // resting: still, and the camera left alone, for a while
  const key = camState.yaw.toFixed(4) + ',' + camState.pitch.toFixed(4) + ',' + camState.dist.toFixed(3);
  if (lastFocus.distanceToSquared(focus) > 0.0004 || key !== lastKey) { still = 0; if (restYaw) { camState.yaw += restYaw; restYaw = 0; } } else still += dt;
  lastFocus.copy(focus);
  rest = damp(rest, still > REST_AFTER ? 1 : 0, still > REST_AFTER ? 0.35 : 6, dt);
  if (rest > 0.001) restYaw += REST_TURN * rest * dt;
  const yaw = camState.yaw + restYaw, pitch = camState.pitch + (REST_PITCH - camState.pitch) * 0.6 * rest, wantDist = camState.dist * (1 + REST_BACK * rest);
  lastKey = camState.yaw.toFixed(4) + ',' + camState.pitch.toFixed(4) + ',' + camState.dist.toFixed(3);
  const cp = Math.cos(pitch), sx = Math.sin(yaw) * cp, sy = Math.sin(pitch), sz = Math.cos(yaw) * cp;
  // walk out from the target toward the wanted distance and stop just before anything solid
  const near = treeSpots.filter((t) => Math.abs(t.x - focus.x) < wantDist + 3 && Math.abs(t.z - focus.z) < wantDist + 3);
  let free = wantDist;
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const d = (wantDist * i) / steps;
    if (blocked(camTarget.x + sx * d, camTarget.y + sy * d, camTarget.z + sz * d, near)) { free = Math.max(1.2, d - 0.5); break; }
  }
  // snap in quickly when something is in the way, ease back out slowly
  dist = free < dist ? damp(dist, free, 18, dt) : damp(dist, free, 2.5, dt);
  want.set(camTarget.x + sx * dist, camTarget.y + sy * dist, camTarget.z + sz * dist);
  const floor = topOf(want.x, want.z) + 0.4;
  if (want.y < floor) want.y = floor;
  if (!init || at.distanceToSquared(want) > 6400) { at.copy(want); init = true; dist = free; } // (set down somewhere else altogether: the camera is there at once. It used to fly over, and land was made ready all along its way)
  else at.lerp(want, 1 - Math.exp(-dt * 9));
  camera.position.copy(at);
  comingDown(dt, yaw);
  // (looking over the head, by a share of the distance: the child low in the frame, the land above it)
  camera.lookAt(aim.set(camTarget.x, camTarget.y + dist * AIM_UP, camTarget.z));
}
