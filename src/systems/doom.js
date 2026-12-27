// The rock that is coming (docs/around-the-world.md, "The 80 days"): how long it still takes, how large it looks, where in
// the sky it stands, and what it does to the world as it comes nearer. Falling stars, quakes, high tides and the days that
// turn red all go by the one clock (systems/clock.js) and by where on the ball you are, so nothing of it is saved but what
// it leaves behind (`store.doom`: the craters, and which of its signs you have been told of).
//
// This module holds the numbers and tells whoever has asked (onDoom). What there is to see and hear of them is made in
// world/asteroid.js (the rock in the sky), world/meteors.js (falling stars, craters, quakes) and features/ending.js (the
// last minute, and the page after it).
//
// It stands at one place among the stars, as a thing does that is coming straight at you. So it rises and sets with them,
// eighteen minutes earlier each day (there are 80 days to this year), and the sun goes past it once: an evening star in the
// first two weeks; from then on up by day, a star that outshines the blue, and from the 26th day a small disc in the
// mornings; up all night about the 62nd day, as large as the moon by then; and in the last two weeks it rises in the
// afternoon and stands over every evening. Seen from home it never climbs high, but keeps over the south, where you see it.
import * as THREE from 'three';
import { clamp, smooth, hash } from '../core/math.js';
import { PLANET, wayOut, waysAt } from '../core/fold.js';
import { BALL, YEAR_FROM } from '../core/measures.js';
import { tide } from '../core/state.js';
import { store, saveSoon } from './save.js';
import { DAY, DAYS, MORNING, daysGone, setDays } from './clock.js';
import { NOON, amongStars, timeCtl } from './time.js';

const RAD = Math.PI / 180;
/** When it strikes (in days gone: systems/clock.js): on the evening of the 80th day, at nine by home's clock, while it still stands high over home. (At midnight, as first thought, it was about to set there, and came down a quarter of the ball away.) */
const HOUR = 21;
export const STRIKE = DAYS - 1 + (HOUR - MORNING) / 24;
/** Its place among the stars (systems/time.js amongStars): a quarter of the sky behind the sun on the first evening, and a little south of the sky's equator, so that nearly all the world sees it. */
const ACROSS = (YEAR_FROM - 0.25) * 360 + 96, NORTH = -8;
/** The days on which it becomes another thing to see (and `doom.stage` goes up): a new star, a star by day, a small disc and falling stars, as large as the moon with quakes and high tides, and at last it fills the sky. */
export const STAGES = [1, 11, 26, 46, 66];
/** How long it takes to come down, seen from the ground (seconds of play). */
export const FALL = 48;

/** How wide it looks, from its middle to its rim (radians), so many days before it strikes: a degree after four weeks, as the moon on the 59th day, a quarter of the sky at the end. */
export const sizeAt = (left) => Math.atan(0.92 / (Math.max(0, left) + 1.05));

/**
 * How it stands just now; kept up to date by stepDoom(), once a frame.
 *   on      is there a rock at all (not in the calm mode, nor once you have left the planet)
 *   left    days until it strikes, with their fraction; 0 after it
 *   stage   which of the STAGES (0..4), -1 without a rock
 *   dir     the way to it on the plane, where you are (a unit vector, y up); below the horizon when y is under 0
 *   size    how wide it looks, from its middle to its rim (radians): next to nothing while it is a star
 *   star    how bright it shines as a star (0..1)
 *   glow    how much of its rim glows (0, from the 66th day up to 1, and in its last seconds, in the air, to twice that)
 *   red     how far the days have turned red (0, from the 60th day up to 1)
 *   unrest  how uneasy the animals are (0, from the 55th day up to 1)
 *   shower  how many falling stars there are to be seen in a minute of the night
 *   fall    0; in its last FALL seconds up to 1, as it touches the ground
 *   far     how far you are from where it comes down, over the ball (m)
 */
export const doom = { on: true, left: DAYS, stage: 0, dir: new THREE.Vector3(0, 1, 0), size: 0, star: 1, glow: 0, red: 0, unrest: 0, shower: 0, fall: 0, far: 0 };

/** The calm mode ("No asteroid" in the settings, one switch for all your worlds): no rock, no last day; the days go on. A world that has gone on past its day in that mode is spared for good (`store.doom.spared`), whatever the switch says later on: else it would count as struck the moment the rock is wanted in another. */
export const noRock = () => !!store.settings.noRock || !!(store.doom && store.doom.spared);
export function setNoRock(yes) { store.settings.noRock = !!yes; saveSoon(); tell('calm', { calm: noRock() }); }
let away = false;
/** You have left the planet (features/launch.js): nothing of this reaches you any more. 'going': you are on the way up, and see it as it stood when the ship let go, with its light on the land (the red went out of the sky the moment the engine lit). */
export const leaveDoom = (yes = true) => { away = yes; };
/** Has it struck? (Never in the calm mode, nor when you have left.) */
export const struck = () => !away && !noRock() && daysGone() >= STRIKE;

/** How many hours may still be let go by at once (asleep, in a faint, a day of mending): nobody sleeps through its last minute (systems/needs.js advance). */
export const hoursToSpare = () => (noRock() || away || daysGone() >= STRIKE ? Infinity : Math.max(0, (STRIKE - daysGone()) * 24 - 1.15));

const heard = [];
/**
 * Be told: `fn(what, more)`.
 *   'stage'  { stage, day }   it has become another thing to see (STAGES)
 *   'quake'  { strong, secs } the ground begins to shake (0..1)
 *   'fall'   { lot }          a piece of it falls near you (`lot(k)`: numbers 0..1 of its own)
 *   'last'   {}               its last minute has begun
 *   'strike' {}               it is there
 *   'calm'   { calm }         the calm mode was switched on or off
 */
export const onDoom = (fn) => { heard.push(fn); };
function tell(what, more = {}) { for (const fn of heard) try { fn(what, more); } catch (e) { console.error('[meadow] the rock:', e); } }

// ── What the clock has in store ────────────────────────────────
// When something falls or shakes is settled by the world's seed and the clock, so it is the same for everyone in it, and a
// night slept through is not made up for in the morning. A day is cut into slots, each with its own lots.
const SLOTS = 96, SALT = PLANET.seed % 1000003;
function between(from, to, salt, rate) {
  for (let s = Math.floor(from * SLOTS); s <= Math.floor(to * SLOTS); s++) {
    if (hash(s * 7 + salt, SALT) >= rate(s / SLOTS) / SLOTS) continue;
    const at = (s + hash(s * 7 + salt + 1, SALT)) / SLOTS; if (at > from && at <= to) return { at, lot: (k) => hash(s * 7 + salt + 2, SALT + 1 + k) };
  }
  return null;
}
/** How many a day: quakes from the 46th day, one a day at first and four at the end; pieces that fall near you from the 26th, more each week. */
const quakes = (d) => (d < 45 ? 0 : 1 + 3 * smooth(45, 79, d)), falls = (d) => (d < 25 ? 0 : 1.6 + 6.4 * smooth(25, 78, d) ** 1.5);

// ── Quakes ─────────────────────────────────────────────────────
let quake = null;
/** Let the ground shake: how hard (0..1), for how long (s). */
export function shake(strong = 0.6, secs = 8) { quake = { t: 0, strong: clamp(strong, 0, 1), secs }; tell('quake', { strong: quake.strong, secs }); }
/** How hard the ground shakes at this moment (0..1). */
export const quakeNow = () => {
  const last = doom.fall > 0 ? 0.35 * smooth(0, 0.9, doom.fall) : doom.on && doom.left < 0.25 ? 0.1 * smooth(0.25, 0.05, doom.left) : 0; // (in the last hours it never quite stops)
  return Math.max(last, quake ? quake.strong * smooth(0, 1.2, quake.t) * (1 - smooth(quake.secs * 0.45, quake.secs, quake.t)) : 0);
};

/** How much farther off than usual shy animals bolt: more as they grow uneasy in the last weeks, and wherever they are while the ground shakes. */
export const shy = () => 1 + 1.4 * doom.unrest + (quake && quakeNow() > 0.25 ? 12 : 0);

// ── Tides ──────────────────────────────────────────────────────
let lift = 0;
/** How far the sea stands above its usual level where you are (m): 0 before the 46th day, later up to 1.5 and back twice a day. It is high when the rock is at its highest, and again when it is under your feet. */
export const seaLift = () => lift;
/** The highest it gets on a day. */
export const tideOn = (gone) => (noRock() ? 0 : 1.5 * smooth(43.5, 72, gone));

// ── Once a frame ───────────────────────────────────────────────
const up = [0, 0, 0], v = [0, 0, 0], fallWay = new THREE.Vector3(); let last = null, tideIn = 0, told = -2;
/** Where on the ball it comes down: the way there from the planet's middle. It stands straight over it at that moment. */
const SPOT = (() => {
  const way = ((YEAR_FROM + STRIKE / DAYS) % 1 - 0.25) * 360, lon = (ACROSS - way + PLANET.home.lon - (HOUR - NOON) * 15) * RAD, c = Math.cos(NORTH * RAD);
  return [c * Math.cos(lon), Math.sin(NORTH * RAD), c * Math.sin(lon)];
})();
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return a.map((q) => q / l); };
/** The way out from the planet's middle to where it comes down. */
export const strikeWay = () => SPOT.slice();
/** Where you are, and the frame's length in seconds of play. */
export function stepDoom(dt, x, z) {
  if (away === 'going') { last = daysGone(); return; }
  const gone = daysGone(), d = Math.floor(gone) + 1; doom.on = !noRock() && !away;
  if (quake && (quake.t += dt) > quake.secs) quake = null;
  if (gone >= STRIKE && !away && store.settings.noRock && store.doom && !store.doom.spared) { store.doom.spared = true; saveSoon(); }
  if (!doom.on) { doom.stage = told = -1; doom.left = DAYS; doom.size = doom.star = doom.glow = doom.red = doom.unrest = doom.shower = doom.fall = 0; doom.dir.set(0, -1, 0); lift = tide.up = 0; last = gone; return; }
  const left = (doom.left = Math.max(0, STRIKE - gone)); let stage = 0; while (stage < 4 && d >= STAGES[stage + 1]) stage++;
  doom.stage = stage; if (told === -2 || stage < told) told = stage; else if (stage > told) { told = stage; tell('stage', { stage, day: d }); }
  const disc = smooth(20.5, 26.5, gone); doom.size = sizeAt(left) * disc * disc; doom.star = (0.62 + 0.38 * smooth(0, 14, gone)) * (1 - smooth(24, 31, gone));
  doom.glow = smooth(64, 79, gone); doom.red = smooth(58.5, 79.3, gone); doom.unrest = smooth(54, 77, gone); doom.shower = gone < 25 ? 0 : 1.2 + 7 * smooth(25, 74, gone) ** 1.4;

  wayOut(x, z, up); doom.far = BALL * Math.acos(clamp(dot(up, SPOT), -1, 1)); amongStars(doom.dir, ACROSS, NORTH);
  // the last minute: it is near enough now that it stands over its own place and not over yours, and goes down there
  const secs = left * DAY; doom.fall = timeCtl.live ? clamp(1 - secs / FALL, 0, 1) : 0;
  if (doom.fall > 0) {
    const W = waysAt(x, z), wx = unit(W.x), wz = unit(W.z), h = 1 + 7 * (1 - doom.fall) ** 1.6; for (let k = 0; k < 3; k++) v[k] = SPOT[k] * h - up[k];
    if (doom.far > 60) fallWay.set(dot(v, wx), dot(v, up), dot(v, wz)).normalize(); else fallWay.set(0, 1, 0);
    doom.dir.lerp(fallWay, smooth(0, 0.35, doom.fall)).normalize(); doom.size *= 1 + 0.12 * doom.fall; doom.glow += 1.1 * smooth(0.25, 1, doom.fall); // (it is in the air now, and burns)
  }

  if ((tideIn -= dt) <= 0) {
    tideIn = 1; const W = waysAt(x, z), wx = unit(W.x), wz = unit(W.z), D = doom.dir, rx = wx[0] * D.x + up[0] * D.y + wz[0] * D.z, rz = wx[2] * D.x + up[2] * D.y + wz[2] * D.z;
    lift = tide.up = tideOn(gone) * (0.5 + 0.5 * smooth(0, 0.1, 1 - up[1] * up[1]) * Math.cos(2 * (Math.atan2(up[2], up[0]) - Math.atan2(rz, rx)))); // (and none at a pole, where a few steps take you round the world: the sea there stands half way)
  }
  // what lies between the last frame and this one (nothing, if the clock was set or hours have passed at once)
  if (last !== null && gone > last && gone - last < 0.01) {
    const q = between(last, gone, 1, quakes); if (q && !quake) shake((0.3 + 0.5 * smooth(45, 79, gone)) * (0.7 + 0.5 * q.lot(0)), 6 + 7 * q.lot(1));
    const f = between(last, gone, 5, falls); if (f && doom.fall === 0) tell('fall', { lot: f.lot });
    if (last < STRIKE - FALL / DAY && gone >= STRIKE - FALL / DAY) tell('last');
    if (last < STRIKE && gone >= STRIKE) tell('strike');
  }
  last = gone;
}
/** Tell them that a piece falls near you (the `meteor` command). */
export const dropOne = () => { const s = Math.floor(daysGone() * 1e5); tell('fall', { lot: (k) => hash(s + k, SALT) }); };
/** Put the clock to a day (1 to 80, and on), at an hour of home's clock if one is given, else at the hour it is. */
export function setDay(day, hour) { setDays(Math.max(0, day - 1 + (hour === undefined ? daysGone() % 1 : ((hour - MORNING + 24) % 24) / 24))); last = null; if (store.doom && daysGone() < STRIKE) delete store.doom.spared; }
