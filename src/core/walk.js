// Where everything is, for each picture.
//
// Before each picture three goes through all there is in the scene and reckons anew where each thing stands: also what is hidden, and what has not moved
// since it was built. That is some two thousand things, of which a few hundred are shown and a few dozen move; it took a seventh of all the work that the
// page does for a picture. Here what is hidden is passed over until it is shown again, and what stands where it stood is left as it is.
//
// A thing remembers with what place, turn and size its matrix was made, whoever had it made. It is reckoned anew when one of them has changed, when what
// it hangs on has moved, and when it has been hung on something else.
import * as THREE from 'three';
import { scene } from './render.js';

const O = THREE.Object3D.prototype, plain = O.updateMatrixWorld, compose = O.updateMatrix, hang = O.add;

O.updateMatrix = function () {
  const p = this.position, q = this.quaternion, s = this.scale, w = this.stood || (this.stood = new Float64Array(10));
  w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = q._x; w[4] = q._y; w[5] = q._z; w[6] = q._w; w[7] = s.x; w[8] = s.y; w[9] = s.z;
  compose.call(this);
};
O.add = function (...them) { for (const o of them) if (o) o.matrixWorldNeedsUpdate = true; return hang.apply(this, them); };

/** Does it stand as it stood when its matrix was made? */
function still(o) {
  const w = o.stood; if (w === undefined) return false; const p = o.position, q = o.quaternion, s = o.scale;
  return p.x === w[0] && p.y === w[1] && p.z === w[2] && q._x === w[3] && q._y === w[4] && q._z === w[5] && q._w === w[6] && s.x === w[7] && s.y === w[8] && s.z === w[9];
}
function place(o, moved) {
  if (o.visible === false) { if (moved) o.matrixWorldNeedsUpdate = true; return; } // (nobody sees it: when it is shown again, it and all that hangs on it is reckoned then)
  if (o.updateMatrixWorld !== plain) { o.updateMatrixWorld(moved); return; } // (one with a way of its own)
  if (o.matrixAutoUpdate && !still(o)) o.updateMatrix();
  if (moved || o.matrixWorldNeedsUpdate) { if (o.parent === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); o.matrixWorldNeedsUpdate = false; moved = true; }
  const on = o.children; for (let i = 0, n = on.length; i < n; i++) place(on[i], moved);
}
/** (three asks this of the scene before it draws it; asked of anything else, its own way stays.) */
scene.updateMatrixWorld = function (moved) {
  if (this.matrixAutoUpdate && !still(this)) this.updateMatrix();
  if (moved || this.matrixWorldNeedsUpdate) { this.matrixWorld.copy(this.matrix); this.matrixWorldNeedsUpdate = false; moved = true; }
  const on = this.children; for (let i = 0, n = on.length; i < n; i++) place(on[i], moved === true);
};
