// How a child eats, drinks, holds a stick over a fire, shivers and yawns: poses laid over the usual one (kidpose.js), each
// eased in by its amount (0..1). Used for you and for your friend (features/meals.js, ui/needs.js).
import { lerp } from '../core/math.js';
import { armTo } from './kidpose.js';

// (angles worked out so that the hand comes to a spot of the chest's own frame: to the mouth, out over the fire, down to the water)
const HOLD = [-0.94, -0.64, 0.017, -0.902], MOUTH = [-1.47, -0.65, 0.049, -1.229], STICK = [-0.892, -0.688, 0.094, -0.756], SCOOP = [-1.581, -0.042, -0.304, -0.033], SIP = [-1.606, -0.918, 0.165, -1.159], HUG = [-1.079, -1.055, -0.487, -1.129], YAWN = [-1.874, -1.07, 0.098, -1.009];
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/** Eating out of both hands: `up` (0..1) how near the mouth it is held. The head comes to meet it. */
export function eatPose(k, w, up) {
  if (w < 0.001) return; const p = mix(HOLD, MOUTH, up); armTo(k, 0, p, w); armTo(k, 1, p, w);
  k.head.rotation.x = lerp(k.head.rotation.x, 0.1 + up * 0.2, w); k.head.rotation.y *= 1 - w; k.head.rotation.z *= 1 - w * 0.7;
}
/** Kneeling low at the water: how high the hips are and how far before you, and each leg (thigh, knee, outward): on one knee, the other up beside the chest. */
const KNEEL = { hip: 0.23, ahead: 0.1, legs: [[-0.98, 2.5, -0.12], [-1.75, 1.75, 0.45]] };
/** Drinking out of your hands: `sip` 0 bent down with both of them in the water, half a metre before you and a hand's breadth under your feet, 1 up at the mouth. The legs stay as they are. `ahead`, `down`: how much further off and lower the water is than that (m). */
export function drinkPose(k, w, sip, ahead = 0, down = 0) {
  if (w < 0.001) return; const p = mix(SCOOP, SIP, sip), hip = k.dims.hip, bow = lerp(0.65, 0.1, sip), to = (o, q, v) => { o[q] = lerp(o[q], v, w); };
  to(k.body.rotation, 'x', bow); to(k.body.position, 'y', KNEEL.hip - down - hip * Math.cos(bow)); k.body.position.z = (KNEEL.ahead + ahead - hip * Math.sin(bow)) * w; // (the body turns about the feet: this keeps the hips where they are)
  KNEEL.legs.forEach(([thigh, knee, out], i) => { to(k.legs[i].rotation, 'x', thigh - bow); to(k.legs[i].rotation, 'z', out); to(k.knees[i].rotation, 'x', knee); });
  to(k.chest.rotation, 'x', lerp(0.85, 0.12, sip)); to(k.head.rotation, 'x', lerp(-0.6, -0.2, sip)); to(k.head.rotation, 'y', 0); to(k.head.rotation, 'z', 0); armTo(k, 0, p, w); armTo(k, 1, p, w);
}
/** Drinking out of a flask, one hand to the mouth, the head back. */
export function flaskPose(k, w, up) {
  if (w < 0.001) return; armTo(k, 1, mix(HOLD, SIP, up), w); k.head.rotation.x = lerp(k.head.rotation.x, -0.34 * up, w); k.head.rotation.y *= 1 - w;
}
/** Holding a stick over the fire with one hand, the other on the lap. */
export function stickPose(k, w, t) {
  if (w < 0.001) return; const s = Math.sin(t * 0.9) * 0.04; armTo(k, 1, [STICK[0] + s, STICK[1], STICK[2], STICK[3] - s], w);
  k.head.rotation.x = lerp(k.head.rotation.x, 0.14, w); k.head.rotation.y *= 1 - w * 0.8;
}
/** Cold: the arms about you, the shoulders up, a trembling. */
export function shiverPose(k, w, t) {
  if (w < 0.001) return; const q = Math.sin(t * 47) * 0.012 * w; armTo(k, 0, HUG, w); armTo(k, 1, [HUG[0] - 0.1, HUG[1], HUG[2], HUG[3]], w);
  k.chest.rotation.z += q; k.chest.rotation.x = lerp(k.chest.rotation.x, 0.12, w); k.head.rotation.z -= q * 1.4; k.head.rotation.x = lerp(k.head.rotation.x, 0.12, w); k.arms.forEach((a) => { a.position.y += 0.014 * w; });
}
/** A yawn: a hand to the mouth, the head back a little. */
export function yawnPose(k, w) { if (w < 0.001) return; armTo(k, 0, YAWN, w); k.head.rotation.x = lerp(k.head.rotation.x, -0.2, w); k.head.rotation.y *= 1 - w; }
