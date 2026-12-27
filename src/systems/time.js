// Time of day, by the round planet and the game's own clock (systems/clock.js: a day in 20 minutes), unless it is held at
// an hour.
//
// The sun stands still in space and the planet turns under it, leaning 23.4 degrees as Earth does. So what o'clock it is
// goes by how far east or west you are (an hour to every 15 degrees), and how high the sun climbs by how far north or
// south and by the time of the year: long evenings in summer, short days in winter, near a pole a sun that does not set
// for weeks, or does not rise. The moon and the stars go by the same turning. The colours of the sky are picked by the
// height of the sun, on its way up (the morning's) or down (the evening's).
import * as THREE from 'three';
import { TAU, clamp, lerp, smooth } from '../core/math.js';
import { reduceMotion } from '../core/env.js';
import { seasonState } from '../core/state.js';
import { PLANET, wayOut, waysAt } from '../core/fold.js';
import { clockHour, runClock, yearSeen, moonNow } from './clock.js';

const NIGHT = { top: '#081646', horizon: '#20356e', glow: '#000000', light: '#a9c0ff', lightI: 0.46, hemiSky: '#3a5596', hemiGround: '#1c2c26', hemiI: 0.44, amb: 0.1, deep: '#0b1c3a', shallow: '#1d3a66', cloud: '#34457a', fogNear: 40, fogFar: 210, day: 0, eve: 1, stars: 1 };
// Keyframes on a sun's clock of their own: it comes up at 6, stands highest at 12.5 and goes down at 19 (sunClock()).
const KEYFRAMES = [
  Object.assign({ h: 0 }, NIGHT),
  Object.assign({ h: 4.8 }, NIGHT),
  { h: 5.9, top: '#2e3f73', horizon: '#d98a8a', glow: '#ff9a7a', light: '#ffb08a', lightI: 0.4, hemiSky: '#6a6a9a', hemiGround: '#3a3a38', hemiI: 0.4, amb: 0.1, deep: '#22305a', shallow: '#7a5a78', cloud: '#d99aa0', fogNear: 30, fogFar: 180, day: 0.3, eve: 0.5, stars: 0.35 },
  { h: 7.2, top: '#86b4e2', horizon: '#f2d0b6', glow: '#ffc68c', light: '#ffd49e', lightI: 1.08, hemiSky: '#c9dcf2', hemiGround: '#857a52', hemiI: 0.52, amb: 0.13, deep: '#2e6276', shallow: '#6aa3a6', cloud: '#ffe7d8', fogNear: 45, fogFar: 230, day: 1, eve: 0, stars: 0 },
  { h: 9.3, top: '#6a9fdc', horizon: '#d6e3ec', glow: '#ffe2b0', light: '#ffe8c4', lightI: 1.0, hemiSky: '#cddef1', hemiGround: '#817a4e', hemiI: 0.46, amb: 0.115, deep: '#255f7e', shallow: '#5aa9ae', cloud: '#fffaf2', fogNear: 50, fogFar: 250, day: 1, eve: 0, stars: 0 }, // (by mid-morning the sunrise's peach has left the horizon)
  { h: 12.5, top: '#4a8fd8', horizon: '#d6e6ee', glow: '#ffe4b4', light: '#fff0d4', lightI: 0.9, hemiSky: '#cfe0f0', hemiGround: '#7b7b4a', hemiI: 0.4, amb: 0.1, deep: '#1b6a85', shallow: '#4cb0b7', cloud: '#ffffff', fogNear: 55, fogFar: 270, day: 1, eve: 0, stars: 0 },
  { h: 16.3, top: '#4f8ad6', horizon: '#eed8b0', glow: '#ffc47a', light: '#ffdba2', lightI: 1.02, hemiSky: '#d4e2ee', hemiGround: '#7f7a48', hemiI: 0.48, amb: 0.11, deep: '#1d6480', shallow: '#5aa8ac', cloud: '#fff2dc', fogNear: 55, fogFar: 260, day: 1, eve: 0, stars: 0 },
  // the evening (the owner: "if it's evening it should look mesmerising"): a golden hour, the sun going down
  // orange and red, a pink afterglow, then the blue hour with the first stars, before the night
  { h: 17.6, top: '#4a7cc8', horizon: '#f8cf8a', glow: '#ffb45a', light: '#ffc27a', lightI: 1.1, hemiSky: '#cbc6d6', hemiGround: '#7d6a42', hemiI: 0.48, amb: 0.12, deep: '#235776', shallow: '#7f9f98', cloud: '#ffe0ae', fogNear: 50, fogFar: 240, day: 1, eve: 0.15, stars: 0 },
  { h: 18.5, top: '#36489a', horizon: '#ff8a4a', glow: '#ff7434', light: '#ff8f6a', lightI: 1.02, hemiSky: '#9a78b6', hemiGround: '#5a4232', hemiI: 0.5, amb: 0.14, deep: '#2a2c5e', shallow: '#b65e74', cloud: '#ff9672', fogNear: 40, fogFar: 200, day: 0.3, eve: 0.8, stars: 0 },
  { h: 19.1, top: '#232c6c', horizon: '#e06c88', glow: '#ff5446', light: '#b088b4', lightI: 0.45, hemiSky: '#6c5aa2', hemiGround: '#2e2a34', hemiI: 0.46, amb: 0.11, deep: '#1a1e48', shallow: '#6e4a7a', cloud: '#d8668a', fogNear: 32, fogFar: 180, day: 0.05, eve: 1, stars: 0.12 },
  { h: 19.7, top: '#111d58', horizon: '#46468c', glow: '#a2486a', light: '#8f92d8', lightI: 0.42, hemiSky: '#3e4a8e', hemiGround: '#20242c', hemiI: 0.42, amb: 0.1, deep: '#121a38', shallow: '#2e3460', cloud: '#4a3e6e', fogNear: 30, fogFar: 170, day: 0, eve: 1, stars: 0.6 },
  Object.assign({ h: 20.6 }, NIGHT),
  Object.assign({ h: 24 }, NIGHT),
];
const COLOR_KEYS = ['top', 'horizon', 'glow', 'light', 'hemiSky', 'hemiGround', 'deep', 'shallow', 'cloud'];
const NUM_KEYS = ['lightI', 'hemiI', 'amb', 'fogNear', 'fogFar', 'day', 'eve', 'stars'];
KEYFRAMES.forEach((k) => COLOR_KEYS.forEach((c) => { k[c] = new THREE.Color(k[c]); }));

/** The current sky palette and light levels. Weather modifies it after sampling. */
export const cur = {};
COLOR_KEYS.forEach((k) => { cur[k] = new THREE.Color(); });

export const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), lightDir = new THREE.Vector3();
export const solar = { sunElev: 30, moonElev: -20, moonPhase: moonNow(), moonLight: 1, disc: 1, sunrise: 6, sunset: 19, held: 0 }; // (disc: how far the light comes from something you can see, the sun or the moon, and not from the whole sky)

export const wrap24 = (h) => ((h % 24) + 24) % 24;
const circDiff = (a, b) => { let d = (b - a) % 24; if (d > 12) d -= 24; if (d < -12) d += 24; return d; };
export function formatHour(h) {
  const total = Math.floor(wrap24(h) * 60 + 1e-6) % 1440;
  const hh = Math.floor(total / 60), mm = total % 60;
  return (hh % 12 || 12) + ':' + String(mm).padStart(2, '0') + (hh < 12 ? ' am' : ' pm');
}
export function periodName(h) {
  if (solar.sunset - solar.sunrise < 0.01) return 'Polar night';
  if (solar.sunset - solar.sunrise > 23.99) return 'Polar day';
  if (h < solar.sunrise - 1.5) return 'Night';
  if (h < solar.sunrise + 0.6) return 'Dawn';
  if (h < 11) return 'Morning';
  if (h < 14) return 'Midday';
  if (h < Math.min(solar.sunset - 1.5, 18)) return 'Afternoon';
  if (h < solar.sunset + 1.3) return 'Evening';
  return 'Night';
}

// #morning, #noon, #evening, #night or an hour like #21.5 starts at a fixed time.
// (`hour` is what o'clock it is where you are, and a held hour is held wherever you go)
const HASH_HOURS = { morning: 7.5, noon: 12.5, evening: 18.3, night: 22.5 };
const hashVal = location.hash.slice(1);
const hashHour = HASH_HOURS[hashVal] !== undefined ? HASH_HOURS[hashVal] : (hashVal !== '' && isFinite(+hashVal) ? wrap24(+hashVal) : null);
export const timeCtl = { live: hashHour === null, hour: hashHour === null ? clockHour() : hashHour, target: 0, fromUrl: hashHour !== null };
timeCtl.target = timeCtl.hour;

const listeners = new Set();
export const onTimeModeChange = (fn) => listeners.add(fn);
export function setManual(h) { timeCtl.live = false; timeCtl.target = wrap24(h); listeners.forEach((fn) => fn()); }
export function goLive() { timeCtl.live = true; timeCtl.target = wrap24(clockHour() + off); listeners.forEach((fn) => fn()); }

function sampleKeyframes(to, h) {
  let i = 0;
  while (i < KEYFRAMES.length - 2 && h >= KEYFRAMES[i + 1].h) i++;
  const a = KEYFRAMES[i], b = KEYFRAMES[i + 1];
  let t = clamp((h - a.h) / (b.h - a.h), 0, 1);
  t = t * t * (3 - 2 * t);
  COLOR_KEYS.forEach((k) => { to[k].copy(a[k]).lerp(b[k], t); });
  NUM_KEYS.forEach((k) => { to[k] = lerp(a[k], b[k], t); });
}
const evening = {};
COLOR_KEYS.forEach((k) => { evening[k] = new THREE.Color(); });

// ── The sky by geometry ────────────────────────────────────────
// All in the planet's own frame first: the way out of its middle, the north pole at y, longitude from x toward z; then laid on the plane.
const RAD = Math.PI / 180;
/** How far the planet leans (degrees), and at what o'clock the sun stands highest (as the game has always had it: a little after noon). */
export const TILT = 23.4, NOON = 12.9;
const up = [0, 0, 0], v = [0, 0, 0], high = new THREE.Vector3(); let wx = up, wz = up;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** The way on the plane, where you are, of a way in the planet's frame. */
const lay = (to, a) => to.set(dot(a, wx), dot(a, up), dot(a, wz)).normalize();
/** The way in the planet's frame toward what stands overhead at a latitude and longitude (radians). */
const over = (lat, lon) => { const c = Math.cos(lat); v[0] = c * Math.cos(lon); v[1] = Math.sin(lat); v[2] = c * Math.sin(lon); return v; };
/** Turn a way toward another by a share of the angle between them. */
function swing(a, b, t) { const g = Math.acos(clamp(a.dot(b), -1, 1)), s = Math.sin(g); if (g > 1e-4 && t > 0) a.multiplyScalar(Math.sin((1 - t) * g) / s).addScaledVector(b, Math.sin(t * g) / s); }
/** What the stars' dome is turned by (world/sky.js): from a way on the plane to the same way among the stars, which turn about the pole once a day and stand over the pole as high as you are north. */
export const skyTurn = new THREE.Matrix3();
/** Which way on the plane the nearer pole lies (a unit vector, x and z): the northern lights hang over there, and the southern ones. */
export const poleWay = new THREE.Vector2(0, -1);
let turned = 0;
/** Where on the plane's sky something stands that is fixed among the stars, now: its place given as on a globe of the stars, in degrees (`across` 0..360 along the sky's equator, 0 where the sun is at the spring equinox; `north` of it). It rises and sets as a star does. */
export const amongStars = (to, across, north) => lay(to, over(north * RAD, across * RAD - turned));

/** The keyframes' hour for a sun `e` degrees up on a day when it gets `most` degrees up: on its way up, or down. Every day goes through all its colours, but a low winter sun is a golden one, and below the horizon it is the same everywhere. */
const sunClock = (e, most) => (13 / Math.PI) * Math.asin(clamp(e < 0 ? e / 45 : e / clamp(most, 25, 60), -1, 1));

// `home`: what o'clock it is at home, eased toward the clock's; `off`: how many hours the sun is ahead of that where you are; `shown`: the hour last shown
// (home's hour is the one that is eased: near a pole a few steps take you through all the hours, and the sun must not swing about)
let home = clockHour(), off = 0, shown = null, heldLow = 0;
/** How far east of where you stand the hour is taken from (degrees): while hours go by under sail you see the boat where it was, and it goes on meanwhile (features/sleep.js). (Without this the clock went back, from one to a quarter to, when it had gone west.) */
export const drift = { lon: 0 };
const GOLDEN = 12; // (how high the golden valley's sun is held, in the evening: degrees)
/** Advance the clock and compute the palette, the sun and the moon as they are at a spot. */
export function advanceTime(dt, x = 0, z = 0) {
  wayOut(x, z, up); const W = waysAt(x, z); wx = unit(W.x); wz = unit(W.z);
  const lat = Math.asin(clamp(up[1], -1, 1)), lon = Math.atan2(up[2], up[0]), ease = dt > 0 ? 1 - Math.exp(-dt * (reduceMotion ? 20 : 2.5)) : 0;
  off = (lon / RAD + drift.lon - PLANET.home.lon) / 15; if (off > 12) off -= 24; else if (off < -12) off += 24;
  if (timeCtl.live) {
    if (dt > 0) runClock(dt); // (held at an hour, the days stand still too)
    if (shown !== null && timeCtl.hour !== shown) home = wrap24(timeCtl.hour - off); // (the hour was set from outside)
    home = wrap24(home + circDiff(home, clockHour()) * ease); timeCtl.target = wrap24(clockHour() + off);
  } else home = wrap24(timeCtl.hour + circDiff(timeCtl.hour, timeCtl.target) * ease - off);
  shown = timeCtl.hour = wrap24(home + off);

  const year = yearSeen(), dec = -TILT * RAD * Math.cos(TAU * year), sl = Math.sin(lat), cl = Math.cos(lat), sd = Math.sin(dec), cd = Math.cos(dec), most = 90 - Math.abs(lat - dec) / RAD;
  /** How far from its highest place (degrees, 0..180) the sun is when it is `e` degrees up: 0 if it never gets there, 180 if it never sinks so low. */
  const angleAt = (e) => Math.acos(clamp((Math.sin(e * RAD) - sl * sd) / Math.max(1e-6, cl * cd), -1, 1)) / RAD, elev = (h) => Math.asin(clamp(sl * sd + cl * cd * Math.cos(h * RAD), -1, 1)) / RAD;
  const half = angleAt(-0.83) / 15; solar.sunrise = NOON - half; solar.sunset = NOON + half; // (a pole's winter day has none, its summer day all 24)
  let turn = (wrap24(timeCtl.hour - NOON + 12) - 12) * 15; // (how far the planet has turned since the sun stood highest: below 0 in the morning)
  // the golden valley (docs/beauty-and-discovery.md step 6): by day the sun there stands where it stands at the golden
  // hour (low in the west, the evening's colours), easing in over the last 150 m as you come in and over a few seconds;
  // the night is the night's everywhere (the hold fades out by sunset and in after sunrise)
  heldLow += ((seasonState.goldenHere || 0) - heldLow) * Math.min(1, Math.max(0, dt) * 0.6);
  const hold = heldLow > 0.001 ? heldLow * smooth(0.5, 1.5, sunClock(elev(turn), most)) : 0;
  if (hold > 0.001) turn += (angleAt(GOLDEN) - turn) * hold;
  solar.held = hold;

  const e = elev(turn), s = sunClock(e, most), eve = smooth(-0.27, 0.27, cl * Math.sin(turn * RAD)); // (evening is when it goes down; at a pole it does neither, and the two are mixed)
  solar.sunElev = e;
  sampleKeyframes(cur, eve > 0.999 ? 19 - s : 6 + s);
  if (eve > 0.001 && eve < 0.999) { sampleKeyframes(evening, 19 - s); COLOR_KEYS.forEach((k) => { cur[k].lerp(evening[k], eve); }); NUM_KEYS.forEach((k) => { cur[k] = lerp(cur[k], evening[k], eve); }); }

  // the sun, the moon and the stars. The moon goes the sun's way among the stars, once round it in a month: a new moon stands by the sun, a full one across from it, high in winter and low in summer
  const under = lon - turn * RAD, way = TAU * (year - 0.25), phase = moonNow(), full = 0.5 - 0.5 * Math.cos(TAU * phase); // (under: the longitude the sun stands over)
  lay(sunDir, over(dec, under));
  lay(moonDir, over(Math.asin(Math.sin(TILT * RAD) * Math.sin(way + TAU * phase)), under + TAU * phase));
  turned = way - under; const c = Math.cos(turned), n = Math.sin(turned);
  poleWay.set(wx[1], wz[1]).multiplyScalar(lat < 0 ? -1 : 1).normalize();
  skyTurn.set(c * wx[0] - n * wx[2], c * up[0] - n * up[2], c * wz[0] - n * wz[2], wx[1], up[1], wz[1], n * wx[0] + c * wx[2], n * up[0] + c * up[2], n * wz[0] + c * wz[2]);

  // The night's light comes from the moon while it is up; without it, from the stars, all of them together: from high up, on the side of the equator, softer.
  // In the dusk it comes from the bright side of the sky and climbs: the sun and the moon may stand across from each other, and the shadows must not sweep about
  solar.moonPhase = phase; solar.moonElev = Math.asin(clamp(moonDir.y, -1, 1)) / RAD;
  const risen = smooth(-1, 11, solar.moonElev), byMoon = risen * smooth(0.03, 0.3, full) * (1 - smooth(-12, -5, e));
  lay(high, [up[0] * (1 + 1.2 * up[1] * up[1]), up[1] * (1 + 1.2 * up[1] * up[1]) - 1.2 * up[1], up[2] * (1 + 1.2 * up[1] * up[1])]);
  lightDir.copy(high); swing(lightDir, moonDir, byMoon); swing(lightDir, sunDir, smooth(-9, 2, e));
  if (lightDir.y < 0.06) lightDir.y = 0.06;
  lightDir.normalize(); solar.disc = 1 - (1 - byMoon) * (1 - smooth(-12, -5, e));
  // a new moon gives darker nights than a full one, but more stars
  solar.moonLight = 0.4 + 0.6 * risen * full;
  cur.lightI *= lerp(1, solar.moonLight, 1 - smooth(-6, 2, e));
  cur.stars *= (1.2 - 0.35 * risen * full) * (1 - smooth(-9, -1, e)); // (and none once the sun comes up: over a sunrise they still stood in the bright sky)
}
