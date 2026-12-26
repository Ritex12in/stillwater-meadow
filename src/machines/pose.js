// How you sit in a machine: hands on what they hold, feet on what they stand on. (Laid over characters/kidpose.js, as every pose is.)
import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';
import { reach } from '../characters/couple.js';

const T = new THREE.Vector3(), H = new THREE.Vector3();
/** Put foot `i` of figure `k` where `target` (an Object3D, or a place in the world) is: the hip and the knee bend for it. */
export function legTo(k, i, target, w = 1) {
  const leg = k.legs[i], L1 = k.dims.thigh, L2 = k.dims.shin; leg.parent.updateMatrixWorld(true);
  if (target.isObject3D) target.getWorldPosition(T); else T.copy(target);
  leg.parent.worldToLocal(T); T.sub(H.copy(leg.position));
  const d = clamp(T.length(), Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.002), side = Math.asin(clamp(T.x / d, -0.8, 0.8)), fwd = Math.atan2(T.z, -T.y);
  const hip = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), knee = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  leg.rotation.x = lerp(leg.rotation.x, -(fwd + hip), w); leg.rotation.z = lerp(leg.rotation.z, side, w); k.knees[i].rotation.x = lerp(k.knees[i].rotation.x, knee, w);
}
/** Put hand `i` where `target` is. */
export function handTo(k, i, target, w = 1, pole = null) { if (target.isObject3D) target.getWorldPosition(H); else H.copy(target); reach(k, i, H, w, pole); }
/** The upper body: leaning ahead, turned, and the head held level again, looking `look` to the side. */
export function trunk(k, { lean = 0, chest = 0, turn = 0, side = 0, look = 0, nod = 0 } = {}, w = 1) {
  k.body.rotation.x = lerp(k.body.rotation.x, lean, w); k.body.rotation.z = lerp(k.body.rotation.z, side, w); k.chest.rotation.x = lerp(k.chest.rotation.x, chest, w); k.chest.rotation.y = lerp(k.chest.rotation.y, turn, w);
  k.head.rotation.x = lerp(k.head.rotation.x, -(lean + chest) * 0.8 + nod, w); k.head.rotation.y = lerp(k.head.rotation.y, look - turn * 0.6, w); k.head.rotation.z = lerp(k.head.rotation.z, -side * 0.7, w);
}
