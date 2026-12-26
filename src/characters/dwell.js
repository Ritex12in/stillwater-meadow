// Those who live at home: the animals and your friend. Go far enough round the ball (core/fold.js) and home comes to
// show in another square of the plane, some 20 km from where it was: whoever is at home goes along, each on the same spot of the ball,
// and whoever is with you stays with you. And one you have left behind, far from home and from you, finds the way back by itself
// after a while (not to a spot you could see it appear at); at your camp it waits for you.
import { onHomeMoved, onRefold, onRebase, carried, folds, SIDE } from '../core/fold.js';
import { hooks } from '../core/state.js';
import { store } from '../systems/save.js';
import { player } from './player.js';

const WITH_YOU = 3000, LOST = 400, STRAYED = 150, CAMP = 60, SEEN = 70, WAY_HOME = 240; // (metres; WAY_HOME: seconds)
const all = [], between = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
/**
 * Is something (`{ x, z }`) so far from you that nobody sees what it does? Whatever lives rests then: it costs nothing, and above all it asks
 * nothing of the land there, which would have to be worked out anew (seconds) once home has come to show elsewhere.
 */
export const farOff = (p) => between(p, player) > 600;
/**
 * `it` lives here (`it.x` and `it.z`: where it is, now and later). `put(to)` sets it down elsewhere, in the middle of whatever it is doing:
 * `to(x, z)` says where a spot has gone and how much a turn about the upright grows with it (`{ x, z, yaw }`).
 */
export function dwell(it, put) { all.push({ it, put, den: { x: it.x, z: it.z }, away: 0, fold: 0 }); }
/** It lives at (x, z) from now on, and is there (`it`: as given to dwell). */
export function settle(it, x, z) { const d = all.find((q) => q.it === it); d.den = { x, z }; goHome(d); }
const goHome = (d) => { d.away = 0; d.put(() => ({ x: d.den.x, z: d.den.z, yaw: 0 })); };

// (the plane laid anew: everybody stays where they are, whether at home or with you; only the numbers change)
onRebase((dx, dz) => { const to = (x, z) => ({ x: x + dx, z: z + dz, yaw: 0 }); for (const d of all) { d.put(to); d.den = to(d.den.x, d.den.z); d.fold = folds; } });
onHomeMoved((now, was) => {
  const to = (x, z) => carried(was, now, x, z);
  for (const d of all) {
    if (d.fold === folds) continue;
    const there = Math.abs(d.it.x - was.x) <= SIDE / 2 && Math.abs(d.it.z - was.z) <= SIDE / 2; d.den = to(d.den.x, d.den.z);
    if (there) d.put(to); else if (between(d.it, player) > WITH_YOU) goHome(d); else continue;
    d.fold = folds;
  }
});
// (left on land across a corner of the sheet, where another face shows now)
onRefold((changed) => { for (const d of all) if (d.fold !== folds && changed(d.it.x, d.it.z)) goHome(d); });

let since = 0;
hooks.frame.push((dt) => {
  if ((since += dt) < 1) return;
  for (const d of all) {
    const lost = between(d.it, player) > LOST && between(d.it, d.den) > STRAYED && !(store.camp && between(d.it, store.camp) < CAMP);
    d.away = lost ? d.away + since : 0;
    if (d.away > WAY_HOME && between(d.den, player) > SEEN) goHome(d);
  }
  since = 0;
});
