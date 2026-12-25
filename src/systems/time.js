// Time of day. Follows the game's own clock (systems/clock.js: a day in 20 minutes) unless it is held at an hour. The
// sky palette is keyed to "solar" hours, so sunrise and sunset move with the season (long summer evenings, short winter
// days), and the moon shows its real phase.
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math.js';
import { reduceMotion } from '../core/env.js';
import { seasonState } from '../core/state.js';
import { moonPhaseOn } from '../world/sky.js';
import { clockHour, runClock } from './clock.js';

const NIGHT = { top: '#081646', horizon: '#20356e', glow: '#000000', light: '#a9c0ff', lightI: 0.46, hemiSky: '#3a5596', hemiGround: '#1c2c26', hemiI: 0.44, amb: 0.1, deep: '#0b1c3a', shallow: '#1d3a66', cloud: '#34457a', fogNear: 40, fogFar: 210, day: 0, eve: 1, stars: 1 };
// Keyframes on the solar clock, where sunrise is 06:00 and sunset 19:00.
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
export const solar = { sunElev: 30, moonPhase: moonPhaseOn(new Date()), moonLight: 1, sunrise: 6, sunset: 19 };

export const wrap24 = (h) => ((h % 24) + 24) % 24;
const circDiff = (a, b) => { let d = (b - a) % 24; if (d > 12) d -= 24; if (d < -12) d += 24; return d; };
export function formatHour(h) {
  const total = Math.floor(wrap24(h) * 60 + 1e-6) % 1440;
  const hh = Math.floor(total / 60), mm = total % 60;
  return (hh % 12 || 12) + ':' + String(mm).padStart(2, '0') + (hh < 12 ? ' am' : ' pm');
}
export function periodName(h) {
  if (h < solar.sunrise - 1.5) return 'Night';
  if (h < solar.sunrise + 0.6) return 'Dawn';
  if (h < 11) return 'Morning';
  if (h < 14) return 'Midday';
  if (h < Math.min(solar.sunset - 1.5, 18)) return 'Afternoon';
  if (h < solar.sunset + 1.3) return 'Evening';
  return 'Night';
}

// #morning, #noon, #evening, #night or an hour like #21.5 starts at a fixed time
const HASH_HOURS = { morning: 7.5, noon: 12.5, evening: 18.3, night: 22.5 };
const hashVal = location.hash.slice(1);
const hashHour = HASH_HOURS[hashVal] !== undefined ? HASH_HOURS[hashVal] : (hashVal !== '' && isFinite(+hashVal) ? wrap24(+hashVal) : null);
export const timeCtl = { live: hashHour === null, hour: hashHour === null ? clockHour() : hashHour, target: 0, fromUrl: hashHour !== null };
timeCtl.target = timeCtl.hour;

const listeners = new Set();
export const onTimeModeChange = (fn) => listeners.add(fn);
export function setManual(h) { timeCtl.live = false; timeCtl.target = wrap24(h); listeners.forEach((fn) => fn()); }
export function goLive() { timeCtl.live = true; timeCtl.target = clockHour(); listeners.forEach((fn) => fn()); }

/** Sunrise and sunset for a day of the year, at a mid-northern latitude. */
function dayLength(doy) {
  const len = 12.4 + 3.4 * Math.sin((2 * Math.PI * (doy - 80)) / 365); // ~9h in winter, ~15.8h in summer
  const noon = 12.9;
  return { sunrise: noon - len / 2, sunset: noon + len / 2, maxElev: 45 + 23 * Math.sin((2 * Math.PI * (doy - 80)) / 365) };
}
/** Map a clock hour to the solar hour the keyframes use (sunrise → 6, sunset → 19). */
function solarHour(h, sr, ss) {
  if (h >= sr && h <= ss) return 6 + ((h - sr) / (ss - sr)) * 13;
  const night = 24 - (ss - sr);
  const since = wrap24(h - ss);
  return wrap24(19 + (since / night) * 11);
}
const EQUINOX = 80;
const dayOfYear = () => { const d = new Date(); return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000); };

function sampleKeyframes(h) {
  let i = 0;
  while (i < KEYFRAMES.length - 2 && h >= KEYFRAMES[i + 1].h) i++;
  const a = KEYFRAMES[i], b = KEYFRAMES[i + 1];
  let t = clamp((h - a.h) / (b.h - a.h), 0, 1);
  t = t * t * (3 - 2 * t);
  COLOR_KEYS.forEach((k) => { cur[k].copy(a[k]).lerp(b[k], t); });
  NUM_KEYS.forEach((k) => { cur[k] = lerp(a[k], b[k], t); });
}
function dirFrom(out, elevDeg, azDeg) {
  const el = THREE.MathUtils.degToRad(elevDeg), az = THREE.MathUtils.degToRad(azDeg);
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

/** Advance the clock and compute the palette, sun and moon. */
let heldLow = 0;
const GOLDEN_SH = 17.9; // (the solar hour the golden valley's sun keeps: about 12 degrees up, in the west)
export function advanceTime(dt) {
  if (timeCtl.live) { if (dt > 0) runClock(dt); timeCtl.target = clockHour(); } // (held at an hour, the days stand still too)
  const k = reduceMotion ? 20 : 2.5;
  if (dt > 0) timeCtl.hour = wrap24(timeCtl.hour + circDiff(timeCtl.hour, timeCtl.target) * (1 - Math.exp(-dt * k)));
  // (the day's length is the equinox's, sunrise near 6:40 and sunset near 7:05, whatever season a place keeps: the
  // places are held at midsummer, whose sunset at 8:50 left 8:30 pm on a winter's evening still light (the owner's
  // report: "night not looking like night"). A season held for a look keeps its own; the sun's height by day is the season's)
  const season = dayLength(seasonState.dayOfYear || dayOfYear()), { maxElev } = season;
  const { sunrise, sunset } = seasonState.fixed === false && seasonState.dayOfYear ? season : dayLength(EQUINOX);
  solar.sunrise = sunrise; solar.sunset = sunset;
  const sh0 = solarHour(timeCtl.hour, sunrise, sunset);
  // the golden valley (docs/beauty-and-discovery.md step 6): by day the sun there stands where it stands at the golden
  // hour (low in the west, the evening's colours), easing in over the last 150 m as you come in and over a few seconds;
  // the night is the night's everywhere (the hold fades out by sunset and in after sunrise)
  heldLow += ((seasonState.goldenHere || 0) - heldLow) * Math.min(1, Math.max(0, dt) * 0.6);
  const hold = heldLow * smooth(6.6, 7.6, sh0) * (1 - smooth(17.6, 18.6, sh0));
  const sh = hold > 0.001 ? lerp(sh0, GOLDEN_SH, hold) : sh0;
  solar.held = hold;
  sampleKeyframes(sh);

  const f = (sh - 6) / 13;
  const sunElev = maxElev * Math.sin(Math.PI * f);
  solar.sunElev = sunElev;
  dirFrom(sunDir, sunElev, 65 + f * 230);
  const m = clamp(wrap24(sh - 18.5) / 12, 0, 1);
  dirFrom(moonDir, 6 + 22 * Math.sin(Math.PI * m), 290 + m * 140);
  lightDir.copy(moonDir).lerp(sunDir, smooth(-4, 4, sunElev));
  if (lightDir.y < 0.06) lightDir.y = 0.06;
  lightDir.normalize();
  // a new moon gives darker nights than a full one
  solar.moonLight = 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(solar.moonPhase * Math.PI * 2));
  const night = 1 - smooth(-6, 2, sunElev);
  cur.lightI *= lerp(1, solar.moonLight, night);
}
