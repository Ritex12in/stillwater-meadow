// Every new world is checked before you get it (docs/around-the-world.md, section 4): is there land enough about home, is it
// mild there, can what the first tools, the bicycle and the first boat are made of be fetched by land, does some of what the
// rocket takes lie over the sea, does each thing lie in two places at least, and do desert, ice and rainforest begin well out of
// sight of home? Home is looked for by the same rules: of all the mild places of a planet it is the first from which the journey
// can be made (makePlanet). Where a world picked at random fails, one known to pass is given instead (core/goodseeds.js);
// one that was asked for by its name is given as it is, and what it lacks is said (opening/opening.js).
//
// How far is far, on a ball 80 km round: a degree is 224 m, so the 20 degrees from London to the Sahara are 4.5 km here.
import { LW, LH, CW, CH, outAt, planetOf, homesOn, settle } from './planet.js';
import { lands, rowLat, colLon } from './globe.js';
import { BALL } from './measures.js';
import { GOODS, RICH, cellGoods } from './goods.js';
import { GOOD_SEEDS, GENTLE_SEEDS } from './goodseeds.js';

const RAD = Math.PI / 180, KM = BALL * RAD / 1000; // (km to a degree)
/** How many separate places a thing must have; how far apart they are at least (degrees); how much rich land there is within PATCH degrees of a place's middle (km2). */
export const PLACES = 2, APART = 15, PATCH = 3, GROUND = 0.5;
/** How near home the first of a kind of country may lie (km): what is told by, how it is called, how near. */
export const AWAY = [['sand', 'desert', 2], ['ice', 'polar ice', 2], ['rubber', 'rainforest', 5]];
/** What is needed before you have a boat, and how far from home, by land, the first country rich in it may lie (km). (Stone lies about everywhere.) */
export const FIRST = { wood: 2.5, clay: 2.5, flax: 2.5, grain: 4, iron: 6, coal: 6 };
/** What else the rocket takes; and how many of these ten things home's own land must have nowhere, so that you have to cross the sea for them. */
export const FAR = ['sand', 'copper', 'oil', 'rubber', 'bauxite', 'sulphur', 'obsidian', 'titanium', 'crystal', 'ice'], OVERSEA = 3;
/** What the workshops and the seaplane are built of is fetched by bicycle and boat: two journeys, for two things each (from home to the nearer, on to the other, and home). */
export const JOURNEYS = [['sand', 'copper'], ['bauxite', 'crystal']];
/** How fast you really get along then (m/s; hills, bends and tacking are in it): on what you `ride`, under `sail`, and on foot; and what it takes to go aboard or ashore (`change`, s). */
export const PACE = { ride: 6.7, sail: 4.8, walk: 3.5, change: 45 };
/** With the sail up the boat goes on while you sleep, your friend at the tiller: what a sail of `s` seconds saves of the time awake, when it lasts longer than a waking day. (Of a day's twenty minutes some 680 s go into the journey and 400 into sleep: tools/planet/pace.mjs.) */
export const asleep = (s) => { let gain = 0; for (let left = s - 680; left > 0; left -= 1080) gain += Math.min(400, left); return gain; };
/**
 * Between which days somebody who finds the game out as they go should have the rocket standing: sooner, and nothing hurries them; later, and too little is left for what goes wrong (the rock strikes on day 80). The day
 * follows from how long the JOURNEYS take together and the way to the first oil (minutes), and how far by land the first iron and coal lie, which are carried home on foot (km). (Fitted to what `SKILL=0.6 node tools/planet/pace.mjs`
 * reckons step by step for some 60 worlds, days 39 to 88: off by two days on the average, by six at the most.)
 */
export const DAYS = [47, 70];
const dayOf = (way, oil, first) => 33.5 + 0.104 * way + 0.13 * oil + 0.65 * Math.min(20, first.iron) + Math.min(20, first.coal);
/** How much land must hang together with home within HOME_ROUND km of it, and how much of that be fit to walk (km2). */
const HOME_ROUND = 2, HOME_LAND = 5, HOME_FLAT = 3;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], km = (a, b) => Math.acos(Math.min(1, dot(a, b))) / RAD * KM;

/**
 * Where each thing lies: `places`, `{ id: [{ lat, lon, out, much }] }`, the middles of its places, no two within APART degrees of each other, those with the most rich land about them (`much`, km2) first; `found`,
 * every cell of the climate's grid that could be the middle of one; and `on`: is there any of a thing on one of the planet's lands (`on(id, which of P.lands)`)?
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
  const has = new Int32Array(P.lands.length); for (let n = 0; n < CW * CH; n++) if (rich[n]) { const j = Math.floor(n / CW); has[P.landOf[gridCell({ lat: rowLat(j, CH), lon: colLon(n - j * CW, CW) })]] |= rich[n]; }
  return { places, found, on: (id, land) => (has[land] >> ids.indexOf(id) & 1) === 1 };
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
/** The grid of the planet's shape as a net: from a cell of each row to the eight about it (and to itself), how far it is (km). */
const NET = Float64Array.from({ length: LH * 9 }, (_, k) => { const j = Math.floor(k / 9), y = j + Math.floor(k % 9 / 3) - 1, wide = (r) => Math.cos(rowLat(Math.min(LH - 1, Math.max(0, r)), LH) * RAD); return KM * 180 / LH * Math.hypot((k % 3 - 1) * (wide(j) + wide(y)) / 2, y - j); });
/**
 * Out from a cell of that net to all the others, the nearest first; what each costs, all in all (from `start` on, which has cost `d0` already). The net may have several `floors`, one over the other, LW * LH cells each: `to(f, n, m)` says to which you
 * come when you go on floor `f` from cell `n` to the next, `m` (-1: there is no way), `cost(g, m, km, f)` what that costs. `came(g, m, f, n, last)` is told of every better way that is found, and what its last step costs, `reached(s, d)` of each cell in turn (`s`: floor * LW * LH + cell; it
 * ends it all by giving true).
 */
function spread(start, to, cost, { floors = 1, reached = null, came = null, d0 = 0 } = {}) {
  const N = LW * LH, D = new Float64Array(N * floors).fill(Infinity); let K = new Float64Array(1 << 14), V = new Int32Array(1 << 14), size = 0;
  const push = (d, s) => { if (size === K.length) { const k = new Float64Array(size * 2), v = new Int32Array(size * 2); k.set(K); v.set(V); K = k; V = v; } let i = size++; while (i) { const p = (i - 1) >> 1; if (K[p] <= d) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = d; V[i] = s; D[s] = d; };
  push(d0, start);
  while (size) {
    const d = K[0], s = V[0], e = K[--size], v = V[size]; for (let i = 0; ;) { let c = 2 * i + 1; if (c + 1 < size && K[c + 1] < K[c]) c++; if (c >= size || K[c] >= e) { K[i] = e; V[i] = v; break; } K[i] = K[c]; V[i] = V[c]; i = c; }
    if (d > D[s]) continue; if (reached && reached(s, d)) break; const f = Math.floor(s / N), n = s - f * N, j = Math.floor(n / LW), i = n - j * LW;
    for (let k = 0; k < 9; k++) {
      const y = j + Math.floor(k / 3) - 1; if (k === 4 || y < 0 || y >= LH) continue; const m = y * LW + (i + k % 3 - 1 + LW) % LW, g = to(f, n, m); if (g < 0) continue;
      const last = cost(g, m, NET[j * 9 + k], f); if (d + last < D[g * N + m]) { push(d + last, g * N + m); if (came) came(g, m, f, n, last); }
    }
  }
  return D;
}
/** How far it is by land from home (or from a place that could be) to the first country rich in each of the FIRST things (km; Infinity: there is none on that land, or none within `reach`): of the cells of `found` the first that a walk spreading out from there comes to. */
function byLand(P, found, home = P.home, reach = Infinity) {
  const ids = Object.keys(FIRST), here = new Uint8Array(CW * CH), out = Object.fromEntries(ids.map((id) => [id, Infinity])); let left = (1 << ids.length) - 1;
  ids.forEach((id, k) => { for (const c of found[id]) here[Math.floor((90 - c.lat) / 180 * CH) * CW + Math.floor((c.lon + 180) / 360 * CW)] |= 1 << k; });
  spread(gridCell(home), (f, n, m) => (P.elev[m] > 0 ? 0 : -1), (g, m, d) => d, { reached: (n, d) => {
    if (d > reach) return true; const j = Math.floor(n / LW), i = n - j * LW, is = here[Math.floor(j * CH / LH) * CW + Math.floor(i * CW / LW)] & left; if (is) { ids.forEach((id, k) => { if (is >> k & 1) out[id] = d; }); left &= ~is; } return !left;
  } });
  return out;
}
/**
 * How you get about before you can fly: on home's own land by what you `ride`, as far as to your boat, which lies at the nearest shore of the open sea; under `sail` from there; and on foot (`walk`) where you step ashore anywhere else, for what you ride
 * stays behind, and back to the boat again. Slowly over mountains. (All in m/s, and `change` seconds to go aboard or ashore; without `sail`: only on home's own land.) It gives a function `go(from, before, until)`: `time`, how long it takes from a cell of the
 * planet's shape to all the others (s; `sailed(cell)`: so much of that under sail), setting out from home, or from a place come to on the voyage `before`. (`until(cell)`: it need look no further than to the first cell of which this is true.)
 */
export function voyages(P, { ride, sail, walk, change }) {
  const N = LW * LH, water = lands(P.elev.map((e) => (e > 0 ? -1 : 1)), LW, LH), slow = (m) => (P.high[m] > 2200 ? 0.5 : P.high[m] > 1100 ? 0.75 : 1); let moor = -1;
  return (from, before = null, until = null) => {
    const boat = new Int32Array(N).fill(-1), sea = new Float64Array(3 * N), at = !before || before.D[from] === before.time[from] ? -1 : P.elev[from] > 0 ? before.boat[from] : from; // (where the boat waits while you are ashore; if you came by it, back to it you go first)
    const D = spread(at < 0 ? from : N + at, (f, n, m) => { // (three floors: 0 riding, 1 at sea, 2 on foot)
      if (P.elev[m] > 0) return f === 1 && m !== moor ? 2 : f === 1 ? 0 : f; if (f === 1) return 1; if (f === 2 || !sail) return -1;
      if (moor < 0 && water.list[water.of[m]].area > 0.02) moor = n; return n === moor ? 1 : -1;
    }, (g, m, d, f) => d * 1000 / (g === 1 ? sail : (g ? walk : ride) * slow(m)) + (f === g ? 0 : change), { floors: 3, reached: until && ((s) => until(s % N)), came: (g, m, f, n, last) => { sea[g * N + m] = sea[f * N + n] + (g === 1 ? last : 0); if (g === 2) boat[m] = f === 1 ? n : boat[n]; }, d0: at < 0 ? 0 : before.time[from] - before.D[N + at] });
    const best = (n) => (D[n] <= D[N + n] && D[n] <= D[2 * N + n] ? n : D[N + n] <= D[2 * N + n] ? N + n : 2 * N + n); return { D, boat, time: Float64Array.from({ length: N }, (_, n) => D[best(n)]), sailed: (n) => sea[best(n)] };
  };
}

/** The nearest of some places to a spot (the way out to it), or null if there are none. */
const nearest = (list, from) => { let best = null, m = -2; for (const c of list) { const d = dot(c.out, from); if (d > m) { m = d; best = c.out; } } return best; };
/** How long the JOURNEYS take together (`way`) and how long it is to the nearest oil, in minutes awake, or Infinity where there is no such thing, or no way to it by boat. */
function rounds(P, found) {
  const go = voyages(P, PACE), home = go(gridCell(P.home)), awake = (net, n) => net.time[n] - asleep(net.sailed(n)), soonest = (id, { time }) => { let best = null, t = Infinity; for (const c of found[id]) { const n = gridCell(c); if (time[n] < t) { t = time[n]; best = n; } } return [best, t]; }; let sum = 0;
  for (const two of JOURNEYS) {
    const [a, b] = two.map((id) => soonest(id, home)), near = a[1] <= b[1], first = near ? a : b; if (a[0] === null || b[0] === null) return { way: Infinity, oil: Infinity };
    const other = two[near ? 1 : 0], there = new Set(found[other].map(gridCell)), on = go(first[0], home, (n) => there.has(n)), [last] = soonest(other, on); sum += awake(home, first[0]) + awake(on, last) + awake(home, last);
  }
  const [oil] = soonest('oil', home); return { way: sum / 60, oil: oil === null ? Infinity : awake(home, oil) / 60 };
}

/**
 * Look a planet over: `lacks`, what it fails in, a few words each (empty: a good world); `counts`, how many places each thing has; `over`, which of the FAR things home's own land has nowhere; `away`, how far from home (km) desert, polar ice and
 * rainforest begin; `first`, how far by land what you need first; `way`, how long the journeys for the seaplane take you awake, and `oil`, how long it is to the first of it (minutes); `day`, on which the rocket should stand; `land` about home.
 * (`quick`: once something lacks, the journeys are not reckoned any more, which take the longest.)
 */
export function check(P, quick = false) {
  const { places, found, on } = placesOf(P), H = P.home, home = outAt(H.lat, H.lon), own = P.landOf[gridCell(H)], land = homeLand(P), lacks = [], counts = {}, away = {}, over = FAR.filter((id) => !on(id, own));
  if (land.all < HOME_LAND || land.flat < HOME_FLAT) lacks.push(land.all < HOME_LAND ? 'too little land at home' : 'too little flat land at home');
  if (!(H.lat > 30 && H.lat < 62 && H.warm > 13 && H.warm < 28 && H.cold > -20 && H.cold < 12 && H.wet > 0.4)) lacks.push('no mild land for a home');
  for (const id in GOODS) { counts[id] = places[id].length; if (counts[id] < PLACES) lacks.push(`${counts[id] ? 'only one place with' : 'no'} ${GOODS[id].toLowerCase()}`); }
  for (const [id, name, least] of AWAY) { const o = nearest(found[id], home); away[id] = o ? km(o, home) : Infinity; if (away[id] < least) lacks.push(`${name} ${away[id].toFixed(1)} km from home`); }
  const first = byLand(P, found); for (const id in FIRST) if (first[id] > FIRST[id]) lacks.push(first[id] === Infinity ? `no ${GOODS[id].toLowerCase()} on home's own land` : `${GOODS[id].toLowerCase()} ${first[id].toFixed(1)} km from home, by land`);
  if (over.length < OVERSEA) lacks.push(over.length ? `only ${over.map((id) => GOODS[id].toLowerCase()).join(' and ')} to cross the sea for` : 'nothing to cross the sea for');
  const { way, oil } = quick && lacks.length ? { way: NaN, oil: NaN } : rounds(P, found), day = dayOf(way, oil, first);
  if (day < DAYS[0]) lacks.push(`everything lies close by (a rocket by day ${day.toFixed(0)})`); else if (day === Infinity) lacks.push('no way by boat to all that a seaplane takes'); else if (day > DAYS[1]) lacks.push(`much of it lies far off (hardly a rocket before day ${day.toFixed(0)})`);
  return { lacks, counts, over, away, first, way, oil, day, land };
}

/** Is a world a gentle one, by what check() found: for somebody's first journey. */
export const gentle = (c) => !c.lacks.length && c.day <= 57 && c.first.iron <= 1.5 && c.first.coal <= 2.5;

/** What speaks against a home at a place, beyond what homesOn() has against it: the first things too far off or missing, country that should be far off and is not, and too little to cross the sea for. */
function against(P, { found, on }, h) {
  const o = outAt(h.lat, h.lon), own = P.landOf[gridCell(h)], first = byLand(P, found, h, 7); let sum = 1.5 * Math.max(0, OVERSEA - FAR.filter((id) => !on(id, own)).length);
  for (const id in FIRST) if (first[id] > FIRST[id]) sum += first[id] === Infinity ? 3 : 0.5 + first[id] - FIRST[id];
  for (const [id, , least] of AWAY) { const q = nearest(found[id], o); if (q && km(q, o) < least) sum += 1 + least - km(q, o); }
  return sum;
}
/**
 * The planet of a seed. Home is where the journey can be made from: of the mild places of its north, the best first, the one that passes the check (six are tried at the most), or else the one that lacks least; `lacks` says what.
 */
export function makePlanet(seed) {
  const W = planetOf(seed), F = placesOf(W), homes = homesOn(W).map((h) => ({ ...h, score: h.score + against(W, F, h) })).sort((a, b) => a.score - b.score); let best = null;
  for (const home of homes.slice(0, 6)) { const P = settle(W, home); P.lacks = check(P, true).lacks; if (!best || P.lacks.length < best.lacks.length) best = P; if (!P.lacks.length) return P; }
  best.lacks = check(best).lacks; return best;
}
/**
 * The planet of a seed, with what it lacks for the journey (`lacks`). `open`: the seed was only picked by chance. Where this one does not pass, it picks one of those
 * known to pass, always the same one (`planet.seed` says which), so that somebody new waits for one planet too many at the most. That one is checked as well, as the rules may have changed since.
 * `known`: seeds of worlds you have been in, which are no new ones. Who has been in none yet begins in a gentle one.
 */
export function planetFor(seed, open = false, known = []) {
  const first = open && !known.length, list = first ? GENTLE_SEEDS : GOOD_SEEDS; let best = null, at = 0;
  const another = () => { for (let k = 0; k < list.length; k++) { const s = list[(seed + ++at) % list.length]; if (!known.includes(s)) return s; } return list[(seed + at) % list.length]; };
  for (let n = 0; n < (open ? 4 : 1); n++) {
    const P = makePlanet(n || first ? another() : seed); if (!best || P.lacks.length < best.lacks.length) best = P; if (!P.lacks.length) break;
  }
  return best;
}
