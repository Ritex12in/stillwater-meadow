// Third-person camera that orbits you and pulls in instead of clipping into hills, tree
// canopies or the boat roof. Photo mode and stargazing take over through `hooks.camera`.
import * as THREE from 'three';
import { camera } from '../core/render.js';
import { damp } from '../core/math.js';
import { heightAt } from '../core/shape.js';
import { hooks } from '../core/state.js';
import { camState } from './input.js';
import { treeSpots } from '../world/vegetation.js';
import { boat } from '../characters/boat.js';

export const camTarget = new THREE.Vector3();
const want = new THREE.Vector3();
let init = false, dist = camState.dist, fall = null;
const at = new THREE.Vector3(); // (where the camera would stand but for a way down)
/** Come down to the usual view from `up` metres above it, in `secs` seconds: quickly at first, then gently (features/arrival.js). */
export const comeDown = (up, secs) => { fall = { t: 0, up, secs }; };
/**
 * The camera frames the world (docs/beauty-and-discovery.md step D, after the owner's pictures, where the land fills the
 * frame and the child is small in it): it looks over the head rather than at it, so the child sits low in the picture,
 * by AIM_UP of the distance. And when you have stood still a while and left the camera alone, it rests: it draws back,
 * lowers toward the horizon and drifts slowly round, a composed view, until you move or touch it.
 */
const AIM_UP = 0.11, REST_AFTER = 25, REST_BACK = 0.35, REST_PITCH = 0.22, REST_TURN = 0.018;
let rest = 0, still = 0, restYaw = 0, lastKey = '';
const lastFocus = new THREE.Vector3(), aim = new THREE.Vector3();
/** For tests: how far the camera has come to rest (0..1), and how far it stands. */
export const camView = () => ({ rest, still, dist });

// Rough solid shapes the camera should stay out of: tree crowns as vertical capsules.
function blocked(x, y, z, near) {
  if (y < Math.max(heightAt(x, z), 0.05) + 0.35) return true;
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

export function updateCamera(dt, focus) {
  let handled = false;
  for (const h of hooks.camera) if (h(dt, camTarget)) { handled = true; break; }
  if (handled) return;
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
  const floor = Math.max(heightAt(want.x, want.z), 0.05) + 0.4;
  if (want.y < floor) want.y = floor;
  if (!init) { at.copy(want); init = true; dist = free; }
  else at.lerp(want, 1 - Math.exp(-dt * 9));
  camera.position.copy(at);
  if (fall) { fall.t += dt / fall.secs; const k = Math.max(0, 1 - fall.t) ** 3; camera.position.x += Math.sin(yaw) * fall.up * 0.42 * k; camera.position.z += Math.cos(yaw) * fall.up * 0.42 * k; camera.position.y += fall.up * k; if (fall.t >= 1) fall = null; }
  // (looking over the head, by a share of the distance: the child low in the frame, the land above it)
  camera.lookAt(aim.set(camTarget.x, camTarget.y + dist * AIM_UP, camTarget.z));
}
