// A hand to a spot: a small solver for an arm of two bones, so that a hand really lies on what it holds (a tool, a wheel, a cat's back).
import * as THREE from 'three';
import { clamp, lerp } from '../core/math.js';

const GIVE = 0.04, _t = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3(), _z = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _m = new THREE.Matrix4(), _p = new THREE.Vector3();
/**
 * Put arm i of kid k so its hand is at `target` (world space), the elbow pointing toward `pole`
 * (a direction in the chest's frame). `w` blends from the current pose to the solved one. Toward something a little out of
 * reach the shoulder gives, up to GIVE metres.
 */
export function reach(k, i, target, w = 1, pole = null) {
  if (w < 0.001) return;
  const sh = k.arms[i], el = k.elbows[i], L1 = k.dims.arm - (k.dims.handY ? -k.dims.handY : 0), L2 = -k.dims.handY;
  sh.parent.updateMatrixWorld(true);
  _t.copy(target); sh.parent.worldToLocal(_t);                  // the target in the chest's frame
  _s.set((i ? 1 : -1) * k.dims.shoulderX, k.dims.shoulder - k.dims.hip, 0);
  _t.sub(_s);
  const over = clamp(_t.length() - (L1 + L2 - 1e-3), 0, GIVE); sh.position.copy(_s).addScaledVector(_u.copy(_t).normalize(), over * w); _t.addScaledVector(_u, -over);
  const d = clamp(_t.length(), Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
  _t.normalize();
  // angle at the shoulder between the upper arm and the line to the target, and the elbow's bend
  const alpha = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const inner = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
  // the elbow swings out toward the pole: by default down, a little out to the side and back
  _p.copy(pole || _p.set(i ? 0.5 : -0.5, -1, -0.35));
  _b.copy(_p).addScaledVector(_t, -_p.dot(_t)).normalize();
  _u.copy(_t).multiplyScalar(Math.cos(alpha)).addScaledVector(_b, Math.sin(alpha)).normalize(); // the upper arm
  // the shoulder's frame: its -y along the upper arm, +z toward the target (the elbow bends forearm toward +z)
  _y.copy(_u).negate();
  _z.copy(_t).addScaledVector(_u, -_t.dot(_u)).normalize();
  _x.crossVectors(_y, _z).normalize();
  _m.makeBasis(_x, _y, _z);
  const q = new THREE.Quaternion().setFromRotationMatrix(_m);
  sh.quaternion.slerp(q, w);
  el.rotation.set(lerp(el.rotation.x, -(Math.PI - inner), w), 0, lerp(el.rotation.z, 0, w));
}
