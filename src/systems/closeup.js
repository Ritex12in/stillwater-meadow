// The view comes closer for a while: to the fire while you cook, to the tent as you lie down (features/meals.js,
// features/sleep.js). It only steers the usual view (camState, systems/input.js), so that one goes on keeping clear of hills
// and trees, nothing jumps, and as soon as you move the mouse it is yours again. It can also be told what to look at: that
// is then held a little over the middle of the picture, clear of whatever lies along its foot.
import * as THREE from 'three';
import { camera } from '../core/render.js';
import { hooks, obstacles } from '../core/state.js';
import { angDiff, clamp, damp, lerp, smooth } from '../core/math.js';
import { heightAt } from '../core/shape.js';
import { treeSpots } from '../world/vegetation.js';
import { camState } from './input.js';

let aim = null, was = null, last = null, look = null, up = 0, held = 0; // (look: what it looks at; up: how far over the middle that stands, in shares of the picture's height; held: 0..1, how much of that has come)
const near = (a, b) => Math.abs(a - b) < 1e-4, at = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
/** Go over to a view: `{ yaw, pitch, dist, rate (how fast, 2.2), look(v): sets what to look at, up }`, whichever of them are given (with a `look` alone the camera only turns to it, from where it is). */
export function comeClose(to) { if (!was) was = { pitch: camState.pitch, dist: camState.dist, moved: false }; if (to.pitch !== undefined || to.dist !== undefined) was.moved = true; aim = Object.assign({ rate: 2.2 }, to); last = null; if (to.look) { look = to.look; up = to.up || 0; } }
/** And back to as far and as high as it was before. */
export function goBack(rate = 1.6) { if (!was) return; aim = was.moved ? { pitch: was.pitch, dist: was.dist, rate, back: true } : null; was = null; last = null; }
/** The view that has the camera at a spot, for someone who stands at another: `{ yaw, pitch, dist }`. */
export function viewFrom(x, y, z, you) { const dx = x - you.x, dy = y - (you.y + 1.3), dz = z - you.z, dist = Math.hypot(dx, dy, dz); return { yaw: Math.atan2(dx, dz), pitch: Math.asin(dy / dist), dist }; } // (1.3: what systems/camera.js turns about)
/** How much stands between a spot for the camera and what it is to look at (0: nothing): ground that rises over the line, trees close to it, a tent or a rock right before the camera. */
export function inTheWay(px, py, pz, x, y, z) {
  const dx = x - px, dz = z - pz, LL = dx * dx + dz * dz || 1; let s = 0;
  for (let i = 1; i < 8; i++) if (heightAt(px + dx * (i / 8), pz + dz * (i / 8)) > lerp(py, y, i / 8) - 0.15) s += 1.5;
  for (const t of treeSpots) { const k = clamp(((t.x - px) * dx + (t.z - pz) * dz) / LL, 0, 1), d = Math.hypot(px + dx * k - t.x, pz + dz * k - t.z); if (d < 1.9) s += 1.2 * (1.9 - d); }
  for (const o of obstacles) if (o.r > 0.5) { const d = Math.hypot(o.x - px, o.z - pz) - o.r; if (d < 2.6) s += (2.6 - d) * 0.9; }
  return s;
}
/** For tests: is the view being steered? `mine`: you have turned it yourself since. */
export const closeView = () => ({ steering: !!aim, close: !!was, held, mine: !!was && !(aim && aim.yaw !== undefined) });
// (before all others: some of them ask which way the camera looks)
hooks.frame.unshift((dt) => {
  if (aim) {
    if (last && !(near(camState.yaw, last.yaw) && near(camState.pitch, last.pitch))) { delete aim.yaw; delete aim.pitch; } // (you look where you like: only the distance is still brought back)
    if (last && !near(camState.dist, last.dist)) delete aim.dist;
    const k = 1 - Math.exp(-dt * aim.rate); let left = 0;
    if (aim.yaw !== undefined) { const d = angDiff(camState.yaw, aim.yaw); camState.yaw += d * k; left += Math.abs(d); }
    for (const q of ['pitch', 'dist']) if (aim[q] !== undefined) { const d = aim[q] - camState[q]; camState[q] += d * k; left += Math.abs(d); }
    last = { yaw: camState.yaw, pitch: camState.pitch, dist: camState.dist };
    if (aim.back && left < 0.02) { aim = null; last = null; }
  }
  if (!look) return;
  held = damp(held, was ? 1 : 0, was ? 2.6 : 3.4, dt); if (held < 0.002 && !was) { look = null; held = 0; return; }
  // from where the usual view has put the camera: turned to what is looked at, and tipped down by as much as that is to stand over the middle
  look(at); q0.copy(camera.quaternion); camera.lookAt(at); camera.rotateX(-Math.atan(2 * up * Math.tan((camera.fov * Math.PI) / 360))); q1.copy(camera.quaternion);
  camera.quaternion.copy(q0).slerp(q1, smooth(0, 1, held)); camera.updateMatrixWorld();
});
