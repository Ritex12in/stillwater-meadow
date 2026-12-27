// Very high up the air is thin: overhead the sky deepens from blue toward the dark of space, and by day the first stars stand in it. World/sky.js draws it; here it is only told
// how high you are. It begins where the jet flies, and is at its deepest where the one that is faster than sound does.
import { Color } from 'three';
import { smooth, damp } from '../core/math.js';
import { hooks } from '../core/state.js';
import { skyU } from '../world/sky.js';
import { air } from '../world/aloft.js';

const DEEP = new Color('#0b2560'), c = new Color(); let k = 0, begun = false;
/** Once a frame, after main.js has given the sky the colours of the hour. */
function deepen(dt) {
  k = damp(k, smooth(650, 2500, air.over), 1.2, dt); if (k < 0.01) return;
  const top = skyU.topColor.value, light = Math.min(1, (top.r * 0.3 + top.g * 0.59 + top.b * 0.11) * 3.2); // (by night it is dark enough)
  top.lerp(c.copy(DEEP).multiplyScalar(light), 0.88 * k); skyU.stars.value = Math.max(skyU.stars.value, 0.26 * smooth(0.45, 1, k));
}
export function initHighSky() { if (!begun) { begun = true; hooks.frame.push(deepen); } }
