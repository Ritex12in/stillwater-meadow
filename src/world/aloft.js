// How high over the land the picture is taken from, and how fast it goes. From a mountain's height, or at the speed of an aeroplane, nobody sees a flower:
// what is only good to be seen from the ground is then not made (it could not be made in time either), and the land is asked for further ahead and further
// out, for the horizon draws back as you climb (core/bend.js). world/terrain.js finds it out each frame; whoever makes things on the ground asks:
//   aloft()  high or fast: nothing small. Grass, flowers, lanterns, butterflies.
//   swift()  so fast that what stands on the land (its trees one by one, its bridges) cannot be worked out before it is behind you. The woods are then
//            drawn from how thickly they stand, not tree by tree (world/skywoods.js).
import { damp, smooth } from '../core/math.js';

/** `over`: metres over the land; `high`: how much of it is a view from the air, 0 to 25 m, 1 from 260 m on (not at once: over hills it would come and go); `v`: how fast (m/s), `fx, fz`: which way; `since`: seconds since it last was swift. */
export const air = { over: 0, high: 0, v: 0, vx: 0, vz: 0, fx: 0, fz: 1, since: 1e9 };
let up = false, quick = false, lastX = NaN, lastZ = NaN, lastT = 0, calm = 0, odd = 0;
/**
 * How high the picture is taken from this frame (`y`, and how high the land lies there), and what it looks at (x, z): you, or your machine. By that the speed
 * goes, not by where the camera is: turned round you quickly from twenty metres off, it makes a hundred metres a second, and the grass would go out as if you flew.
 */
export function noteAir(x, y, z, land) {
  const now = performance.now(), dt = Math.min(0.5, (now - lastT) / 1000), d = Math.hypot(x - lastX, z - lastZ); lastT = now;
  // (set down elsewhere all at once, or the picture cut to another place, is no speed: nothing here goes faster than 480 metres a second)
  const real = now > calm && d < 12 + 480 * dt;
  odd = real && d > 4 + (air.v + 60) * dt ? odd + 1 : 0; // (nor is a leap of a frame or two, however short: the picture cut to something near by. It is passed over)
  if (real && dt > 0.001 && (!odd || odd > 2)) { air.vx = damp(air.vx, (x - lastX) / dt, 4, dt); air.vz = damp(air.vz, (z - lastZ) / dt, 4, dt); } else if (!real) air.vx = air.vz = 0;
  lastX = x; lastZ = z; air.v = Math.hypot(air.vx, air.vz); if (air.v > 1) { air.fx = air.vx / air.v; air.fz = air.vz / air.v; }
  air.over = Math.max(0, y - Math.max(0, land)); const high = smooth(25, 260, air.over); air.high = real ? damp(air.high, high, 1.2, dt) : high;
  quick = quick ? air.v > 34 : air.v > 44; air.since = quick ? 0 : air.since + dt;
  up = quick || (up ? air.over > 38 : air.over > 55);
}
/** You have been set down somewhere else at once (main.js travelTo): however far it was, that was no speed. */
export function setDown() { lastX = NaN; air.vx = air.vz = air.v = 0; quick = false; air.since = 1e9; }
/** The picture comes down to you out of the sky (features/arrival.js), and swings about as it does: for so many seconds that is no speed either. */
export const noSpeed = (secs) => { calm = performance.now() + secs * 1000; setDown(); };
/** The picture stands still for something else, or looks from elsewhere: no height, no speed. */
export function noAir() { air.over = air.high = air.v = 0; up = quick = false; }
/** So high, or so fast, that nothing small is to be seen? */
export const aloft = () => up;
/** So fast that no single tree can be grown before you are past it? */
export const swift = () => quick;
