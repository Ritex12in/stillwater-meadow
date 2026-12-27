// The weather over the ball: a function of a place and a moment of the game's clock (systems/clock.js), so it is the same for
// everyone in a world at the same moment, and goes on while you are elsewhere.
//
// As on Earth: broad banks of cloud are carried round the axis by the belts of wind (core/climate.js), from the east
// within some thirty degrees of the equator and round the poles, from the west between, and the belts move a little north and
// south after the sun. The banks change their shape as they go. How much of the time it rains at a place is the climate's doing,
// month by month (core/shape.js rainNow): next to never in a desert, a quarter of the hours in mild country, half of them in a rainforest or in the
// rains of the tropics; more where the ground rises before the wind (the air is lifted and wrung out), less behind
// the hill. Warm country has its showers of an afternoon, and the heaviest of them turn to storms. Rain falls as snow
// where it is cold enough there today (core/year.js). Fog gathers of a morning in low ground by water, on some mornings and not
// others, more of them in autumn.
//
// You feel it where you stand: systems/weather.js samples it there now and then and eases toward it, so you can walk out of
// the rain, or watch a storm come in over the hills. What sails or flies goes by `windAt`.
import { smooth, clamp } from '../core/math.js';
import { PLANET, BALL, wayOut, northAt, aimAt, read } from '../core/fold.js';
import { belts } from '../core/climate.js';
import { height, rawHeight, moistAt, coldAt, lakeAt, seaAt, yearAt, rainNow } from '../core/shape.js';
import { aloft } from '../world/aloft.js';
import { chillNow, phaseHere, seasonPhase, seasonValue } from '../core/year.js';
import { daysGone, yearSeen, DAY } from './clock.js';

/** The strength (m/s) of the wind in the middle of its belt; the size of a bank of cloud (m); how long one lasts from its beginning to its fullest (s). */
export const BELT = 8, BANK = 4500, CHANGE = 1000;
const RAD = Math.PI / 180, TAU = Math.PI * 2, SALT = Math.imul(PLANET.seed | 0, 0x9E3779B1) ^ 0x2F6B1D;
/** How far north (degrees) the belts of wind have moved after the sun at a time of the year (as core/climate.js has it, month by month). */
const shiftOf = (year) => 9 * Math.sin(TAU * year - TAU / 3);

// ── Noise in space ─────────────────────────────────────────────
// (cut by the ball, so it has no seam, no pole and no edge anywhere)
const mixed = (h) => { h = Math.imul(h ^ (h >>> 16), 0x45D9F3B); h = Math.imul(h ^ (h >>> 16), 0x45D9F3B); return (h ^ (h >>> 16)) >>> 0; };
const at = (i, j, k, s) => mixed(Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ s) / 4294967296;
const ease = (t) => t * t * (3 - 2 * t);
/** One octave: between the eight corners of the cell. */
function puff(x, y, z, s) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = ease(x - i), b = ease(y - j), c = ease(z - k);
  const p = at(i, j, k, s), q = at(i + 1, j, k, s), r = at(i, j + 1, k, s), t = at(i + 1, j + 1, k, s), P = at(i, j, k + 1, s), Q = at(i + 1, j, k + 1, s), R = at(i, j + 1, k + 1, s), T = at(i + 1, j + 1, k + 1, s);
  const l = p + (q - p) * a, m = r + (t - r) * a, L = P + (Q - P) * a, M = R + (T - R) * a, u = l + (m - l) * b;
  return u + (L + (M - L) * b - u) * c;
}
/** Value noise with features about one unit across: 0..1, by the first `n` of its octaves. */
function puffs(x, y, z, s, n = 4) {
  let v = 0, sum = 0, amp = 1;
  for (let o = 0; o < n; o++) {
    v += amp * puff(x, y, z, s); sum += amp; amp *= 0.65;
    x = x * 2.03 + 19.1; y = y * 2.03 + 7.7; z = z * 2.03 + 31.3; s = (s + 0x27D4EB2F) | 0;
  }
  return v / sum;
}

// ── The banks of cloud ─────────────────────────────────────────
const way = [0, 0, 0], SIGMA = [0, 0, 0.13, 0, 0.102]; // (how far the noise strays from its middle, by the number of its octaves)
/**
 * How thick the cloud over a spot is at a moment (`t` seconds of the game's clock), before the land has its say: about 0, a unit up or down being usual.
 * Two patterns at a time, each carried by the wind from the moment it is at its fullest, and gone before the belts, which run at different speeds, have wound it up.
 */
function bank(x, z, t, shift, n = 4) {
  const p = wayOut(x, z, way), lat = Math.asin(clamp(p[1], -1, 1)) / RAD, turn = BELT * belts(lat, shift).u / (BALL * Math.max(0.25, Math.sqrt(1 - p[1] * p[1]))), k = BALL / BANK, f = Math.floor(t / CHANGE), e = ease(t / CHANGE - f);
  let v = 0;
  for (let q = 0; q < 2; q++) {
    const a = turn * (t - (f + q) * CHANGE), c = Math.cos(a), s = Math.sin(a), salt = mixed(SALT + Math.imul(f + q, 0x9E3779B1));
    // (each pattern has a cut through the noise of its own, so that no latitude lies along its lattice for good)
    v += (q ? e : 1 - e) * (puffs((p[0] * c + p[2] * s) * k + (salt & 255) / 256, p[1] * k + ((salt >>> 8) & 255) / 256, (p[2] * c - p[0] * s) * k + ((salt >>> 16) & 255) / 256, salt | 0, n) - 0.5);
  }
  return v / Math.sqrt((1 - e) * (1 - e) + e * e) / SIGMA[n]; // (as strong half way between two patterns as in the middle of one)
}
/** The same as its rank among all moments: 0 the clearest sky there ever is .. 1 the thickest cloud. So where it is over 0.75 it rains a quarter of the time. */
const rank = (v) => 1 / (1 + Math.exp(-1.7 * v));
export const cloudAt = (x, z, t = daysGone() * DAY, year = yearSeen()) => rank(bank(x, z, t, shiftOf(year)));

// ── The wind ───────────────────────────────────────────────────
const main = { x: 0, z: 0, lat: 0 };
/** The wind of the climate over a spot (m/s on the plane): the belts, and what the warm and the cold land draw in and send out, from one month to the next. */
function steady(x, z, year) {
  const m = (year * 12 + 11.7) % 12, i = Math.floor(m), f = m - i, j = (i + 1) % 12, lat = aimAt(x, z, false), { U, V } = PLANET;
  const land = 0.75 + 0.25 * smooth(0.02, 0.2, seaAt(x, z)), k = BELT * land * Math.min(1, (90 - Math.abs(lat)) / 4); // (the ground holds it back; over the pole itself there is no way for it to blow)
  const east = k * (read(U[i]) * (1 - f) + read(U[j]) * f), north = k * (read(V[i]) * (1 - f) + read(V[j]) * f), N = northAt(x, z);
  main.x = N.x * north - N.z * east; main.z = N.z * north + N.x * east; main.lat = lat;
  return main;
}
/**
 * The wind at a spot, in metres a second on the plane: `{ x, z, speed }`, about 2 to 12. It blows from the east within thirty degrees of the equator, from
 * the west beyond, and from the east again round the poles; between the belts it is weak. The passing weather turns it a little: north of the
 * equator it goes round the rain with the rain at its left hand, south of it at its right.
 */
export function windAt(x, z, out = { x: 0, z: 0, speed: 0 }, t = daysGone() * DAY, year = yearSeen()) {
  const w = steady(x, z, year), d = 500, shift = shiftOf(year), v = bank(x, z, t, shift, 2), gx = (bank(x + d, z, t, shift, 2) - v) / d, gz = (bank(x, z + d, t, shift, 2) - v) / d;
  const g = Math.hypot(gx, gz) || 1, eddy = 3.2 * Math.min(1, g * 4000) / g, side = clamp(w.lat / 15, -1, 1);
  const wx = w.x + eddy * (-gz * side + 0.3 * gx), wz = w.z + eddy * (gx * side + 0.3 * gz), s = Math.hypot(wx, wz) || 1, speed = clamp(s, 2, 12);
  out.x = wx / s * speed; out.z = wz / s * speed; out.speed = speed;
  return out;
}

// ── The weather at a place ─────────────────────────────────────
/** How much of the sky is covered, by the cloud's rank among all moments and the share of the hours it rains: it clouds over before the rain comes, and more often than it rains. */
const covered = (u, r) => smooth(1 - 1.2 * (1 - (1 - r) ** 2.6), 1 - r, u);
/** What share of the hours it rains where it is so wet (core/shape.js rainNow). */
const share = (wet) => 0.68 / (1 + Math.exp((0.6 - wet) / 0.11)) + 0.03 * smooth(0.08, 0.3, wet);
/**
 * The weather at a place: `{ cloud, rain, storm, fog, snow, wind, type, share }` (0..1 each; `type` the one word for it: clear, rain, storm, fog or snow; `share`: how much of the time it rains there at this time of the year).
 * `t` is the moment by the game's clock (seconds), `hour` the time of day there, `year` the time of the year.
 */
export function weatherAt(x, z, t, hour, year = yearSeen()) {
  const land = aloft() ? rawHeight : height; // (from the air its paths and rivers do not matter, and may not be worked out yet: the picture would wait for them)
  const h = land(x, z), y = yearAt(x, z), p = seasonPhase(year), chill = chillNow(coldAt(x, z, h), seasonValue(p), y), autumn = Math.max(0, -Math.sin(TAU * phaseHere(p, y)));
  const wind = windAt(x, z, undefined, t, year), a = wind.x / wind.speed * 300, b = wind.z / wind.speed * 300;
  const climb = (Math.max(0, land(x + a, z + b)) - Math.max(0, land(x - a, z - b))) / 600; // (the ground rising the way the wind blows: we are on the side of the hill that faces it)
  const warm = 1 - smooth(-0.15, 0.3, chill), afternoon = smooth(11.5, 14, hour) * (1 - smooth(19, 21.5, hour));
  const wet = rainNow(x, z, year) + 0.12 * clamp(climb * 3, -1, 1) + 0.12 * (1 - smooth(-0.35, 0, chill)) * (afternoon - 0.35), r = share(wet) * (1 - 0.4 * smooth(0.45, 0.95, chill)), u = cloudAt(x, z, t, year); // (very cold air holds little to snow)
  const cloud = covered(u, r), falls = smooth(1 - 1.15 * r, 1 - 0.7 * r, u);
  const s = 0.5 * r * warm * (0.35 + 0.65 * afternoon), storm = smooth(1 - 1.3 * s, 1 - 0.6 * s, u);
  // rain or snow, by how cold it is there today
  const asSnow = smooth(0.4, 0.5, chill), snow = falls * asSnow, rain = falls * (1 - asSnow);
  // morning fog in low ground by water, on some mornings here and on others there (the lot runs on with time: drawn anew for each day it needed a line where the date changes, and there the fog stood like a wall)
  const morning = smooth(4.2, 5.8, hour) * (1 - smooth(8.5, 10.5, hour)); let fog = rain * 0.15;
  if (morning > 0) {
    const q = wayOut(x, z, way), on = t / DAY * 1.3, some = rank((puffs(q[0] * 3 + 0.4 + on * 0.8, q[1] * 3 + 0.7 + on * 0.36, q[2] * 3 + 0.2 - on * 0.48, mixed(SALT + 0x3C6EF372) | 0) - 0.5) / SIGMA[4]);
    const L = lakeAt(x, z), low = Math.max(1 - smooth(2, 5, L.t(x, z)), smooth(0.5, 0.65, moistAt(x, z))) * (1 - smooth(8, 35, h));
    fog = Math.max(fog, morning * low * smooth(0.8 - 0.3 * autumn, 0.95 - 0.3 * autumn, some) * (1 - cloud * 0.3));
  }
  const type = storm > 0.5 ? 'storm' : snow > 0.3 ? 'snow' : rain > 0.3 ? 'rain' : fog > 0.5 ? 'fog' : 'clear';
  return { share: r, cloud: Math.max(cloud, snow * 0.34), rain: rain * 0.6 + storm * 0.4, storm, fog, snow, wind: clamp(0.05 + wind.speed * 0.055 + storm * 0.4, 0.1, 1), type };
}
/** How much more of the sky is covered for each metre toward +x and toward +z of a spot, seen as far as one sees clouds: the way a bank lies. (`r`: the share of the hours it rains there.) */
export function leanAt(x, z, r, out, t = daysGone() * DAY, year = yearSeen()) {
  const d = 3000, c = (a, b) => covered(cloudAt(x + a, z + b, t, year), r);
  out.x = (c(d, 0) - c(-d, 0)) / (2 * d); out.z = (c(0, d) - c(0, -d)) / (2 * d); return out;
}
