// The way of a boat over the sea: round the land to a mark, heading by heading as the wind allows, how far that takes it in so many hours, and where and when there is more wind to
// sail by. Nothing is steered here: the helmsman does that (systems/helm.js), and a night goes by with it (features/sleep.js).
import { TAU, clamp, smooth, lerp, angDiff } from '../core/math.js';
import { PLANET, BALL, ROUND, wayOut, waysAt, placeOfWay, spotOf, drift, squareAt, latLon, bearingOf } from '../core/fold.js';
import { LW, LH, outAt } from '../core/planet.js';
import { rowLat, colLon } from '../core/globe.js';
import { countryAt, seaAt } from '../core/lie.js';
import { DAY } from './clock.js';
import { windAt } from './weatherfield.js';

/** An hour, in seconds of play; so far off a coast a boat stops that nobody steers in by hand (m), and so far where the hours only fly by. */
export const HOUR = DAY / 24, OFF = 320, SHORT = 130;

// ── In words ───────────────────────────────────────────────────
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Where a way from a spot points (a unit vector on the plane), as the compass has it: "north-east". */
export const pointOf = (x, z, w) => POINTS[Math.round(bearingOf(x, z, w.x, w.z) / 45) % 8];
export const farWords = (m) => (m < 950 ? `${Math.max(1, Math.round(m / 50)) * 50} m` : `${(m / 1000).toFixed(1)} km`);
export const hourWords = (h) => (h < 0.75 ? 'half an hour' : h < 1.5 ? 'an hour' : `${Math.round(h)} hours`);

// ── What the boat does in a wind ───────────────────────────────
// Not into it: closer than half a right angle it comes to a stand. Well across it, and a little less before it. (It lay so badly on the wind that a mark up wind cost three times the way;
// twice is what a boat like this needs.) Where the wind does little, the paddle does the rest.
const BEST = 10, DEAD = 0.55; export { DEAD };
export const PADDLE = 2.2;
/** How well it goes at an angle off the wind (0: straight into it, π: straight before it). */
export const sailing = (off) => (off < DEAD ? 0 : off < 1.65 ? smooth(DEAD - 0.12, 1.25, off) ** 0.6 : lerp(1, 0.68, smooth(1.9, Math.PI, off)));
/** How far off the wind a heading is (0..π). */
export const offWind = (W, a) => Math.PI - Math.abs(angDiff(a, Math.atan2(W.x, W.z)));
/** What the paddle adds to so much way by the sail (m/s). */
export const paddled = (go) => PADDLE * Math.max(0, 1 - go / 3.4);
/** How fast it goes on a heading in a wind (m/s); `row`: with the paddle too. */
export const paceBy = (W, a, row = false) => { const go = BEST * Math.min(1.3, W.speed / 7) * sailing(offWind(W, a)); return row ? go + paddled(go) : go; };

// ── The chart ──────────────────────────────────────────────────
// The planet's own cells (core/planet.js: one degree, some 220 m) as sea and land, and from a mark outward the shortest way to it from every cell of the sea: first on foot from the mark to a coast, which
// counts for more than twice the way, then by water. From wherever the boat is it then only follows the arrows.
const CELL = ROUND / LW, N = LW * LH, RAD = Math.PI / 180, ON_FOOT = 2.2, BAND = 40, NEAR = 0.35;
/** Open sea, no shallows (of `seaAt`): for whoever goes straight on by night, with nobody to look out. */
export const DEEP = 0.95;
const asked = new Uint8Array(N), here = new Float64Array(10), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const outOf = (n) => outAt(rowLat(Math.floor(n / LW), LH), colLon(n % LW, LW));
const cellAt = (p) => clamp(Math.floor((90 - Math.asin(clamp(p[1], -1, 1)) / RAD) / 180 * LH), 0, LH - 1) * LW + Math.floor((Math.atan2(p[2], p[0]) / RAD + 180) / 360 * LW) % LW;
/** Is it open water in the middle of a cell? (Near a coast the noise that wanders it has its say, core/lie.js: a tenth of the shore's measure up or down. seaAt itself would keep a block of numbers for each region that is only looked over.) */
function wet(n) {
  if (!asked[n]) { const s = PLANET.shore[n]; if (s > 0.06) asked[n] = 2; else if (s < -0.14) asked[n] = 1; else { const p = spotOf(placeOfWay(outOf(n))); countryAt(p.x, p.z, here); asked[n] = here[0] > 0.6 ? 1 : 2; } }
  return asked[n] === 1;
}
/** The cells round one: `fn(cell, how far)`. */
function round(n, fn) {
  const j = Math.floor(n / LW), i = n - j * LW, w = CELL * Math.cos(rowLat(j, LH) * RAD);
  for (let q = -1; q <= 1; q++) if (j + q >= 0 && j + q < LH) for (let p = -1; p <= 1; p++) if (p || q) fn((j + q) * LW + (i + p + LW) % LW, Math.hypot(p * w, q * CELL));
  if (!j || j === LH - 1) fn(j * LW + (i + LW / 2) % LW, CELL); // (over the pole)
}
/** Begin the chart for a mark. It is drawn by and by (`draw`). `shut`: cells where a boat found no way, though the chart said there was one. */
export function chartTo(x, z, shut = new Set()) {
  const C = { goal: cellAt(wayOut(x, z)), left: new Float32Array(N).fill(Infinity), next: new Int32Array(N).fill(-1), shut, sure: 0, done: false }; C.work = spread(C); return C;
}
const open = (C, n) => wet(n) && !C.shut.has(n);
function* spread(C) {
  const { left, next } = C, bands = [[C.goal]], had = new Uint8Array(N); left[C.goal] = 0;
  for (let b = 0; b < bands.length; b++) {
    for (const n of bands[b] || []) {
      if (had[n]) continue; had[n] = 1; const sea = open(C, n), d = left[n]; let coast = false; round(n, (m) => { if (!wet(m)) coast = true; });
      round(n, (m, far) => {
        if (had[m]) return; const to = open(C, m); if (sea && !to) return; // (once at sea it stays at sea)
        const e = d + far * (to ? (coast ? 1.25 : 1) : ON_FOOT); if (e < left[m]) { left[m] = e; next[m] = n; const k = Math.floor(e / BAND); (bands[k] || (bands[k] = [])).push(m); }
      });
    }
    bands[b] = null; C.sure = b * BAND; yield;
  }
}
/** Draw on at a chart for so many milliseconds. True once it is done. */
export function draw(C, ms) { const until = performance.now() + ms; while (!C.done && performance.now() < until) if (C.work.next().done) C.done = true; return C.done; }
/** The cell of the sea a boat at a way out is in, or beside (by the shore the middle of its cell may lie on land); -1: none that the chart has a way from. */
function afloat(C, p) {
  const n = cellAt(p); if (open(C, n) && C.left[n] < Infinity) return n; let best = -1, least = Infinity, ring = [n]; const seen = new Set(ring);
  for (let k = 0; k < 3 && best < 0; k++) { const more = []; for (const a of ring) round(a, (m) => { if (seen.has(m)) return; seen.add(m); more.push(m); if (!open(C, m) || C.left[m] === Infinity) return; const d = C.left[m] + BALL * Math.acos(clamp(dot(p, outOf(m)), -1, 1)) * 1.5; if (d < least) { least = d; best = m; } }); ring = more; }
  return best;
}
/** Can one cell be seen from another place over open water? */
function sight(C, p, q) {
  const n = Math.ceil(BALL * Math.acos(clamp(dot(p, q), -1, 1)) / (CELL / 2));
  for (let i = open(C, cellAt(p)) ? 1 : 2; i < n; i++) { const k = i / n, v = [0, 1, 2].map((a) => p[a] + (q[a] - p[a]) * k), l = Math.hypot(...v); if (!open(C, cellAt(v.map((a) => a / l)))) return false; } return true;
}
/**
 * What to steer for from a spot: the farthest cell of the way that is in sight over open water: `{ q: its way out from the planet's middle, end: is that where the way by sea ends, cell, last: the cell where it ends, left: what is left by sea (m), foot: and then on foot,
 * rest: what is left of the way from that cell on (m), sure: the chart is drawn so far that no shorter way can turn up }`, or null where it knows none.
 */
export function steerFor(C, x, z) {
  const p = wayOut(x, z, []), from = afloat(C, p); if (from < 0) return null; const way = [from];
  while (way.length < 90) { const m = C.next[way[way.length - 1]]; if (m < 0 || !open(C, m)) break; way.push(m); }
  const last = way.length - 1; let end = way[last]; for (;;) { const m = C.next[end]; if (m < 0 || !open(C, m)) break; end = m; }
  let k = last; while (k > 0 && !sight(C, p, outOf(way[k]))) k = Math.floor(k * 0.75); if (!k && last) k = 1;
  return { q: outOf(way[k]), end: way[k] === end, cell: way[k], last: end, left: C.left[from] - C.left[end], rest: C.left[way[k]] - C.left[end], foot: C.left[end] / ON_FOOT, sure: C.done || C.left[from] < C.sure };
}
/** Where the way by sea ends, as a spot on the plane. */
export const spotIn = (cell) => spotOf(placeOfWay(outOf(cell)));
/** The way from a spot to a way out from the planet's middle: `{ far, x, z }`, a unit vector on the plane (as core/fold.js wayFrom has it for two spots). */
export function wayOver(x, z, q) {
  const p = wayOut(x, z, []), m = dot(p, q), W = waysAt(x, z), t = q.map((v, k) => v - p[k] * m), a = dot(W.x, t) / dot(W.x, W.x), b = dot(W.z, t) / dot(W.z, W.z), l = Math.hypot(a, b) || 1;
  return { far: BALL * Math.acos(clamp(m, -1, 1)), x: a / l, z: b / l };
}

// ── Which way to head just now ─────────────────────────────────
const WAYS = 48, TURN = TAU / WAYS, SEES = 420;
/** How far there is open water from a spot on a heading (m), as far as SEES; by the shore, as far as it grows no shallower than where it is (or was: `deep`, the deepest it has come through. By the spot alone it may grow a little shallower with every step, and so it crept up a beach). */
export function openFor(x, z, a, most = SEES, near = NEAR, deep = 0) {
  const n = Math.sin(a), c = Math.cos(a), least = Math.min(near, Math.max(deep, seaAt(x, z)) - 0.02); for (let d = 30; d <= most; d += 30) if (seaAt(x + n * d, z + c * d) < least) return d - 30; return most;
}
/**
 * The heading that brings a boat on the most toward a way (a unit vector) in a wind, with open water before it: `{ a, v: how fast, side: which side the wind comes from (1 or -1), ahead: the open water }`, or null if it is shut in.
 * Straight for it, if the wind lets it; else as near as pays, on one side of the wind and then on the other. It stays on the side it is on (`was`: `{ side, since: seconds }`) until the other is better by some way: going about costs time.
 * `far`: how far off the end of the way is, if that is a shore. `bars(a)`: is something in the way on that heading?
 */
export function headFor(x, z, W, way, { was = null, row = true, far = Infinity, bars = null, sees = SEES, deep = 0 } = {}) {
  const base = Math.atan2(way.x, way.z), blows = Math.atan2(W.x, W.z), most = Math.max(1, paceBy(W, blows + Math.PI / 2, row)), stay = was && was.side ? most * (0.16 + 0.5 * Math.exp(-was.since / 18)) : 0, out = [];
  for (let k = 0; k < WAYS; k++) {
    const a = base + (k & 1 ? 1 : -1) * ((k + 1) >> 1) * TURN, v = paceBy(W, a, row), side = Math.sin(blows - a) < 0 ? -1 : 1, on = v * Math.cos(a - base); out.push({ a, v, side, worth: on * (k ? 1 : 1.04) + (was && was.side === side ? stay : 0), ahead: 0 });
  }
  out.sort((p, q) => q.worth - p.worth); let best = null, top = -Infinity; const by = seaAt(x, z);
  for (const o of out) {
    if (o.worth <= top) break; if (bars && bars(o.a)) continue; o.ahead = openFor(x, z, o.a, sees, NEAR, deep); if (far < sees && Math.abs(angDiff(o.a, base)) < 0.2 && o.ahead > far - 110) o.ahead = sees; if (o.ahead < 60) continue;
    let s = o.worth - most * 0.8 * (1 - smooth(60, Math.min(300, sees), o.ahead)); if (by < NEAR && far > 250) s += most * (seaAt(x + Math.sin(o.a) * 90, z + Math.cos(o.a) * 90) - by); // (close under the land, first out from it)
    if (s > top) { top = s; best = o; }
  }
  return best;
}

// ── How far it comes ───────────────────────────────────────────
const STEP = 0.1, gust = { x: 0, z: 0, speed: 0 };
/**
 * A boat sails on by itself from a spot at a moment (`at`, seconds of the game's clock), a tenth of an hour at a time: each spot it comes to is given, `{ h, x, z, rot, v, side, end }`, the first at once. `chart`: to the mark it was made for, and it
 * stops short of the shore there (`end: 'there'`); else straight on by `rot` (tacking along it where that lies into the wind), until land is before it (`end: 'land'`).
 * (`end: 'stop'`: it is shut in, or round a corner of the ball's six faces, where the plane tells the way wrong till you are there yourself: core/fold.js. There it lies still.)
 */
export function* voyage({ x, z, rot, at, chart = null, side = 0, short = SHORT, row = !!chart }) {
  const from = squareAt(x, z); let P = { h: 0, x, z, rot, v: 0, side, end: null }, base = rot, since = 60, to = null, look = 0, gone = 0, deep = 0; yield P;
  for (let n = 1; ; n++) { deep = Math.max(deep, seaAt(P.x, P.z));
    const W = windAt(P.x, P.z, gust, at + P.h * HOUR); let way = null, far = Infinity, o = null, end = null;
    if (chart) {
      if (!to || look-- <= 0) { to = steerFor(chart, P.x, P.z); look = 5; } if (!to) end = 'stop'; else {
        way = wayOver(P.x, P.z, to.q); if (way.far < 260 && !to.end) { to = steerFor(chart, P.x, P.z) || to; look = 5; way = wayOver(P.x, P.z, to.q); } if (to.end) far = way.far;
      }
    } else way = { x: Math.sin(base), z: Math.cos(base) };
    if (!end) {
      const straight = !chart && paceBy(W, base, row) > 0.7 * paceBy(W, base + Math.PI / 2, row) ? { a: base, v: paceBy(W, base, row), side: 0 } : null;
      o = straight || headFor(P.x, P.z, W, way, { was: { side: P.side, since }, row, far, deep }); if (!o) end = 'stop'; else if (!chart && openFor(P.x, P.z, o.a, OFF + 60, DEEP) < OFF && openFor(P.x, P.z, base, OFF + 60, DEEP) < OFF) end = 'land';
    }
    if (!end) {
      const about = P.side && o.side && o.side !== P.side; since = about ? 0 : since + STEP * HOUR; let d = o.v * STEP * HOUR * (about ? 0.5 : 1); // (going about costs it some of its way)
      if (far < Infinity) { const room = far - Math.max(0, short - 100); if (d >= room || openFor(P.x, P.z, Math.atan2(way.x, way.z), short + 30) < short) { d = clamp(room, 0, d); end = 'there'; if (openFor(P.x, P.z, Math.atan2(way.x, way.z), short + 30) < short) d = 0; } }
      const dx = Math.sin(o.a) * d, dz = Math.cos(o.a) * d, q = squareAt(P.x + dx, P.z + dz); if (q.i !== from.i && q.j !== from.j) end = 'stop'; else {
        const by = drift(P.x, P.z, dx, dz), left = to ? Math.max(0, way.far - d * Math.cos(angDiff(o.a, Math.atan2(way.x, way.z)))) + to.rest : 0; base -= by; gone += d; P = { h: n * STEP, x: P.x + dx, z: P.z + dz, rot: o.a - by, v: o.v, side: o.side || P.side, end, gone, left, foot: to ? to.foot : 0 }; yield P; if (end) return; continue;
      }
    }
    yield { ...P, h: n * STEP, v: 0, end }; return;
  }
}

// ── Where and when there is more wind ──────────────────────────
/** Under this there is hardly any wind to sail by, and from this on there is (m/s). */
export const CALM = 2.9, WIND = 4.5;
const DIRS = 16, FARS = [700, 1400, 2500, 4000, 6000, 8500];
/**
 * Look about for wind from a spot at a moment, a few places at a time (a generator; its value at the end): `{ now, hours: in how many hours it blows here (null: not within `most`), way: { x, z, far, speed }: the nearest open water where it blows by the time you would be there, or null }`.
 * `to`: the way you mean to go (a unit vector): wind that lies back the other way counts for as good as twice as far. (Bound for the south, somebody was told of wind in the north.)
 */
export function* windAbout(x, z, at, most = 14, to = null) {
  const now = windAt(x, z, { x: 0, z: 0, speed: 0 }, at).speed; let hours = null, way = null;
  for (let h = 0.5, run = 0; h <= most; h += 0.5) { run = windAt(x, z, gust, at + h * HOUR).speed >= WIND ? run + 1 : 0; if (run === 2) { hours = h - 0.5; break; } if (h % 2 === 0) yield null; } // (for two looks, one after the other: not a gust)
  let least = Infinity; for (const far of FARS) {
    if (far * (to ? 0.6 : 1) > least) break; // (nearer than that there is none left to find)
    for (let k = 0; k < DIRS; k++) { const a = k * TAU / DIRS, n = Math.sin(a), c = Math.cos(a), cost = far * (to ? 1.2 - 0.6 * (n * to.x + c * to.z) : 1), px = x + n * far, pz = z + c * far, W = windAt(px, pz, gust, at + far / 2.6); if (W.speed > WIND && cost - W.speed < least && wet(cellAt(wayOut(px, pz)))) { least = cost - W.speed; way = { x: px, z: pz, far, speed: W.speed }; } }
    yield null;
  }
  return { now, hours, way };
}
/** How many degrees of longitude lie between two spots, eastward above 0: the hour of the day goes by them. */
export const eastOf = (x, z, lon) => (latLon(x, z).lon - lon + 540) % 360 - 180;
