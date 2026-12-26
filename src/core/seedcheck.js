// Every new world is checked before you get it (docs/around-the-world.md, section 4): is there land enough about home, is it
// mild there, can what the first tools, the bicycle and the first boat are made of be fetched on foot, does each thing the rocket
// needs lie in two places at least, and do desert, ice and rainforest begin well out of sight of home? Where a world picked at random fails, one known to pass is given instead (core/goodseeds.js);
// one that was asked for by its name is given as it is, and what it lacks is said (opening/opening.js).
//
// How far is far, on a ball 80 km round: a degree is 224 m, so the 20 degrees from London to the Sahara are 4.5 km here.
// Of the planets of seeds 1 to 40 only three have any mild place 8 km from desert, ice and rainforest alike.
import { LW, LH, CW, CH, outAt, makePlanet } from './planet.js';
import { rowLat, colLon } from './globe.js';
import { BALL } from './measures.js';
import { GOODS, RICH, cellGoods } from './goods.js';
import { GOOD_SEEDS } from './goodseeds.js';

const RAD = Math.PI / 180, KM = BALL * RAD / 1000; // (km to a degree)
/** How many separate places a thing must have; how far apart they are at least (degrees); how much rich land there is within PATCH degrees of a place's middle (km2). */
export const PLACES = 2, APART = 15, PATCH = 3, GROUND = 0.5;
/** How near home the first of a kind of country may lie (km): what is told by, how it is called, how near. */
export const AWAY = [['sand', 'desert', 2], ['ice', 'polar ice', 2], ['rubber', 'rainforest', 5]];
/** How far from home, by land, the first country rich in a thing may lie that is needed before you have a boat (km). (Stone lies about everywhere.) */
export const FIRST = { wood: 2.5, clay: 2.5, flax: 2.5, grain: 4, iron: 6, coal: 6 };
/** What the workshops, the buggy and the seaplane are built of lies in other lands: three journeys, for two things each (from home to the nearer, on to the other, and home). */
export const JOURNEYS = [['sand', 'copper'], ['rubber', 'sulphur'], ['bauxite', 'crystal']];
/** How fast you really get along on them, by bicycle on land and under sail at sea (m/s; hills, bends and tacking are in it), and what it takes to change from one to the other (s). */
const RIDE = 6.7, SAIL = 4.8, CHANGE = 45;
/**
 * Between which days somebody who finds the game out as they go should have the rocket standing: sooner, and nothing hurries them; later, and too little is left for what goes wrong (the rock strikes on day 80). The day
 * follows from how long the JOURNEYS take together and the way to the first oil (minutes), and how far by land the first iron and coal lie, which are carried home on foot (km). (Fitted to what `SKILL=0.6 node tools/planet/pace.mjs`
 * reckons step by step for 130 worlds, days 47 to 78: off by 2.6 days on the average, twice by 10.)
 */
export const DAYS = [47, 70];
const dayOf = (way, oil, first) => 33.6 + 0.085 * way + 0.11 * oil + 0.42 * Math.min(20, first.iron) + 0.66 * Math.min(20, first.coal);
/** How much land must hang together with home within HOME_ROUND km of it, and how much of that be fit to walk (km2). */
const HOME_ROUND = 2, HOME_LAND = 5, HOME_FLAT = 3;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], km = (a, b) => Math.acos(Math.min(1, dot(a, b))) / RAD * KM;

/**
 * Where each thing lies: `places`, `{ id: [{ lat, lon, out, much }] }`, the middles of its places, no two within APART degrees of each other, those with the most rich land about them (`much`, km2) first; and `found`,
 * every cell of the climate's grid that could be the middle of one.
 */
export function placesOf(P) {
  const ids = Object.keys(GOODS), rich = new Int32Array(CW * CH), places = {}, found = {}, much = new Float32Array(ids.length), rows = Math.ceil(PATCH * CH / 180), least = Math.cos(APART * RAD); for (const id of ids) { places[id] = []; found[id] = []; }
  for (let n = 0; n < CW * CH; n++) { const g = cellGoods(P, n); if (g) ids.forEach((id, k) => { if (g[id] >= RICH) rich[n] |= 1 << k; }); }
  for (let j = 0; j < CH; j++) {
    // (the cells within PATCH degrees of one in this row: row by row, how far they reach to either side, and how large each is)
    const lat = rowLat(j, CH), o = outAt(lat, 0), near = []; for (let y = Math.max(0, j - rows); y <= Math.min(CH - 1, j + rows); y++) { let w = -1; while (w < CW / 2 - 1 && dot(o, outAt(rowLat(y, CH), (w + 1) * 360 / CW)) >= Math.cos(PATCH * RAD)) w++; if (w >= 0) near.push([y * CW, w, (KM * 180 / CH) * (KM * 360 / CW) * Math.cos(rowLat(y, CH) * RAD)]); }
    for (let i = 0; i < CW; i++) {
      const mine = rich[j * CW + i]; if (!mine) continue; much.fill(0);
      for (const [row, w, area] of near) for (let x = i - w; x <= i + w; x++) { const m = mine & rich[row + ((x % CW) + CW) % CW]; for (let b = m; b; b &= b - 1) much[31 - Math.clz32(b & -b)] += area; }
      const lon = colLon(i, CW), out = outAt(lat, lon); ids.forEach((id, k) => { if (much[k] >= GROUND) found[id].push({ lat, lon, out, much: much[k] }); });
    }
  }
  for (const id of ids) for (const c of found[id].sort((p, q) => q.much - p.much)) if (places[id].every((o) => dot(o.out, c.out) < least)) places[id].push(c);
  return { places, found };
}

/** How much land hangs together with home, close about it (km2): `{ all, flat }`. */
function homeLand(P) {
  const h = outAt(P.home.lat, P.home.lon), first = Math.floor((90 - P.home.lat) / 180 * LH) * LW + Math.floor((P.home.lon + 180) / 360 * LW), seen = new Set([first]), next = [first], reach = Math.cos(HOME_ROUND / KM * RAD); let all = 0, flat = 0;
  while (next.length) {
    const n = next.pop(), j = Math.floor(n / LW), i = n - j * LW, a = (KM * 180 / LH) * (KM * 360 / LW) * Math.cos(rowLat(j, LH) * RAD); all += a; if (P.high[n] < 1000) flat += a;
    for (const [d, e] of [[1, 0], [LW - 1, 0], [0, 1], [0, -1]]) { const x = (i + d) % LW, y = j + e, m = y * LW + x; if (y < 0 || y >= LH || seen.has(m) || P.elev[m] <= 0 || dot(outAt(rowLat(y, LH), colLon(x, LW)), h) < reach) continue; seen.add(m); next.push(m); }
  }
  return { all, flat };
}

const gridCell = (o) => Math.min(LH - 1, Math.floor((90 - o.lat) / 180 * LH)) * LW + (Math.floor((o.lon + 180) / 360 * LW) + LW) % LW;
/**
 * Out from a cell of the grid of the planet's shape to all the others, the nearest first: `step(n, m, d)` says what it costs to go from one to the next beside it, `d` kilometres off (Infinity: there is no way). `reached(n)` is told of each in turn, and
 * ends it by giving true. What each costs, all in all.
 */
function spread(from, step, reached) {
  const D = new Float64Array(LW * LH).fill(Infinity), heap = [], M = KM * 180 / LH, across = Float32Array.from({ length: LH }, (_, j) => Math.cos(rowLat(j, LH) * RAD));
  const push = (d, n) => { let i = heap.length; heap.push(null); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= d) break; heap[i] = heap[p]; i = p; } heap[i] = [d, n]; D[n] = d; };
  const pop = () => { const top = heap[0], end = heap.pop(), l = heap.length; if (l) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= l) break; if (c + 1 < l && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= end[0]) break; heap[i] = heap[c]; i = c; } heap[i] = end; } return top; };
  push(0, from);
  while (heap.length) {
    const [d, n] = pop(); if (d > D[n]) continue; if (reached && reached(n, d)) break; const j = Math.floor(n / LW), i = n - j * LW;
    for (let y = Math.max(0, j - 1); y <= Math.min(LH - 1, j + 1); y++) for (let a = -1; a <= 1; a++) { const m = y * LW + (i + a + LW) % LW, to = d + (m === n ? Infinity : step(n, m, M * Math.hypot(a * (across[j] + across[y]) / 2, y - j))); if (to < D[m]) push(to, m); }
  }
  return D;
}
/** How far it is by land from home to the first country rich in each of the FIRST things (km; Infinity: there is none on home's own land): of the cells of `found` the first that a walk spreading out from home comes to. */
function byLand(P, found) {
  const ids = Object.keys(FIRST), here = new Uint8Array(CW * CH), out = Object.fromEntries(ids.map((id) => [id, Infinity])); let left = (1 << ids.length) - 1;
  ids.forEach((id, k) => { for (const c of found[id]) here[Math.floor((90 - c.lat) / 180 * CH) * CW + Math.floor((c.lon + 180) / 360 * CW)] |= 1 << k; });
  spread(gridCell(P.home), (n, m, d) => (P.elev[m] <= 0 ? Infinity : d), (n, d) => {
    const j = Math.floor(n / LW), i = n - j * LW, is = here[Math.floor(j * CH / LH) * CW + Math.floor(i * CW / LW)] & left; if (is) { ids.forEach((id, k) => { if (is >> k & 1) out[id] = d; }); left &= ~is; } return !left;
  });
  return out;
}

/** The nearest of some places to a spot (the way out to it), or null if there are none. */
const nearest = (list, from) => { let best = null, m = -2; for (const c of list) { const d = dot(c.out, from); if (d > m) { m = d; best = c.out; } } return best; };
/** How long the JOURNEYS take together (way) and how long it is to the nearest oil, in minutes, by bicycle and under sail, or Infinity where there is no such thing. (By the way there is: round the land that lies between, slowly over mountains.) */
function rounds(P, found) {
  const step = (n, m, d) => { const wet = P.elev[m] <= 0; return d * 1000 / (wet ? SAIL : RIDE * (P.high[m] > 2200 ? 0.5 : P.high[m] > 1100 ? 0.75 : 1)) + (wet === (P.elev[n] <= 0) ? 0 : CHANGE); };
  const soonest = (id, T) => { let best = null, t = Infinity; for (const c of found[id]) { const n = gridCell(c); if (T[n] < t) { t = T[n]; best = n; } } return [best, t]; }, home = spread(gridCell(P.home), step); let sum = 0;
  for (const two of JOURNEYS) {
    const [a, b] = two.map((id) => soonest(id, home)), near = a[1] <= b[1], first = near ? a : b; if (a[0] === null || b[0] === null) return { way: Infinity, oil: 0 };
    const then = soonest(two[near ? 1 : 0], spread(first[0], step)); sum += first[1] + then[1] + home[then[0]];
  }
  return { way: sum / 60, oil: soonest('oil', home)[1] / 60 };
}

/** Look a planet over: `lacks`, what it fails in, a few words each (empty: a good world); `counts`, how many places each thing has; `away`, how far from home (km) desert, polar ice and rainforest begin; `first`, how far by land what you need first; `way`, how long the journeys for the seaplane take (minutes); `day`, on which the rocket should stand; `land` about home. */
export function check(P) {
  const { places, found } = placesOf(P), H = P.home, home = outAt(H.lat, H.lon), land = homeLand(P), lacks = [], counts = {}, away = {};
  if (land.all < HOME_LAND || land.flat < HOME_FLAT) lacks.push(land.all < HOME_LAND ? 'too little land at home' : 'too little flat land at home');
  if (!(H.lat > 30 && H.lat < 62 && H.warm > 13 && H.warm < 28 && H.cold > -20 && H.cold < 12 && H.wet > 0.4)) lacks.push('no mild land for a home');
  for (const id in GOODS) { counts[id] = places[id].length; if (counts[id] < PLACES) lacks.push(`${counts[id] ? 'only one place with' : 'no'} ${GOODS[id].toLowerCase()}`); }
  for (const [id, name, least] of AWAY) { const o = nearest(found[id], home); away[id] = o ? km(o, home) : Infinity; if (away[id] < least) lacks.push(`${name} ${away[id].toFixed(1)} km from home`); }
  const first = byLand(P, found); for (const id in FIRST) if (first[id] > FIRST[id]) lacks.push(first[id] === Infinity ? `no ${GOODS[id].toLowerCase()} on home's own land` : `${GOODS[id].toLowerCase()} ${first[id].toFixed(1)} km from home, by land`);
  const { way, oil } = rounds(P, found), day = dayOf(way, oil, first); if (day < DAYS[0]) lacks.push(`everything lies close by (a rocket by day ${day.toFixed(0)})`); else if (day > DAYS[1] && day < Infinity) lacks.push(`much of it lies far off (hardly a rocket before day ${day.toFixed(0)})`);
  return { lacks, counts, away, first, way, day, land };
}

/**
 * The planet of a seed, with what it lacks for the journey (`lacks`). `open`: the seed was only picked by chance. About half of all seeds pass; where this one does not, it picks one of those
 * known to pass, always the same one (`planet.seed` says which), so that somebody new waits for one planet too many at the most. That one is checked as well, as the rules may have changed since.
 * `known`: seeds of worlds you have been in, which are no new ones.
 */
export function planetFor(seed, open = false, known = []) {
  let best = null, at = 0; const another = () => { for (let k = 0; k < GOOD_SEEDS.length; k++) { const s = GOOD_SEEDS[(seed + ++at) % GOOD_SEEDS.length]; if (!known.includes(s)) return s; } return GOOD_SEEDS[(seed + at) % GOOD_SEEDS.length]; };
  for (let n = 0; n < (open ? 4 : 1); n++) {
    const P = makePlanet(n ? another() : seed); P.lacks = check(P).lacks; if (!best || P.lacks.length < best.lacks.length) best = P; if (!P.lacks.length) break;
  }
  return best;
}
