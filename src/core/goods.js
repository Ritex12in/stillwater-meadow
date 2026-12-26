// What lies where (docs/around-the-world.md, section 4): the one place that says so. The kind of a land decides what
// it holds, as on Earth: iron in the old, flat middles of the continents, copper and titanium where mountains are young, glass
// sand in deserts, rubber where it is hot and rains all year, clean ice at the poles. So the map tells you where to look, and
// no one land has it all.
//
// goodsAt() is a plain rule: told what a place is like, it says how rich it is in each thing. The planet's coarse grids
// tell it (countryOf: for the globe, the opening, and the check of a new world, core/seedcheck.js), or the game's own land at
// a spot (core/lodes.js: for whoever puts something in the ground). Both are the same country, so both agree.
import { LW, LH, CW, CH, LAPSE, outAt, aim, read, iceOf } from './planet.js';
import { rowLat, colLon } from './globe.js';
import { BALL, RANGE_FROM } from './measures.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** What lies in the land, and what each is called. */
export const GOODS = {
  wood: 'Wood', stone: 'Stone', clay: 'Clay', iron: 'Iron', coal: 'Coal', oil: 'Oil', copper: 'Copper', titanium: 'Titanium', sulphur: 'Sulphur', obsidian: 'Black glass',
  sand: 'Glass sand', rubber: 'Rubber', bauxite: 'Aluminium ore', grain: 'Grain', flax: 'Flax', ice: 'Clean ice', crystal: 'Crystals',
};
/** From here on a place is rich in a thing: the country it is at home in. */
export const RICH = 0.5;

/** How far inland the inmost tenth of a planet's flat land lies (in the units of its `shore`): a world of islands has its iron too. */
const heart = new WeakMap();
export function heartOf(P) {
  if (!heart.has(P)) { const all = []; for (let n = 0; n < LW * LH; n += 3) if (P.high[n] > 0 && P.high[n] < 1000) all.push(P.shore[n]); all.sort((a, b) => a - b); heart.set(P, all[Math.floor(all.length * 0.9)] || 0.2); }
  return heart.get(P);
}
/** How far a place lies from the middle of home's own land (m: core/lie.js homeFar, near enough; right only near home). */
const fromHome = ({ lat, lon }, la, lo) => { const m = BALL * Math.PI / 180; return Math.hypot((((lo - lon) % 360 + 540) % 360 - 180) * Math.cos(la * Math.PI / 180) * m - 210, (lat - la) * m - 210); };
/**
 * What the planet's grids say of a place (`lat` degrees north, `lon` degrees east of the planet's own first meridian), or null at sea:
 * `high` how high the country stands (Earth's metres, as the planet has them), `inland` 0 at the coast .. 1 as far from the sea as the
 * planet's flat land lies, `warm` and `cold` its warmest and its coldest month (degrees C, at the height of the sea),
 * `wet` 0 parched .. 1 soaked, `fire` 0..1 how much it is a volcano's country. (Close about home there are no mountains, whatever the grid says: core/lie.js.)
 */
export function countryOf(P, lat, lon) {
  aim(lat, lon, LW, LH); const inland = read(P.shore) / heartOf(P); if (inland <= 0) return null;
  let high = read(P.high); const fire = read(P.ember); if (high > RANGE_FROM) high = RANGE_FROM + (high - RANGE_FROM) * smooth(300, 1000, fromHome(P.home, lat, lon));
  aim(lat, lon, CW, CH); return { high, inland, warm: read(P.warm), cold: read(P.cold), wet: read(P.wet), fire };
}

/** How rich such a place is in each of the GOODS, 0 (none) .. 1, into `out`. */
export function goodsAt({ high, inland, warm, cold, wet, fire }, out = {}) {
  const up = high * LAPSE, summer = warm - up, year = (warm + cold) / 2 - up; // (it is colder the higher you stand)
  const flat = 1 - smooth(500, 1100, high), low = 1 - smooth(260, 540, high), thawed = smooth(1, 6, summer), hot = smooth(13, 19, cold);
  const ice = iceOf(warm, cold, high), bare = 1 - ice, embers = fire * smooth(900, 1250, high) * bare; // (under the ice of the poles there is nothing to be had but the ice; embers: where the game has its black country, core/shape.js biomesAt)
  // anywhere with woods or rock
  out.wood = smooth(0.35, 0.46, wet) * smooth(7, 12, summer) * (1 - smooth(1300, 2000, high));
  out.stone = (0.35 + 0.65 * smooth(200, 900, high)) * (0.2 + 0.8 * thawed);
  out.clay = flat * smooth(0.36, 0.47, wet) * thawed;
  // the old, flat middles of the continents
  out.iron = smooth(0.62, 1.05, inland) * flat * thawed;
  // lowlands that were once swamp: coal where it is cool and wet, oil along the warm coasts
  out.coal = low * smooth(0.48, 0.58, wet) * smooth(-3, 3, year) * smooth(20, 15, year);
  out.oil = low * smooth(0.85, 0.45, inland) * smooth(7, 14, year) * smooth(0.28, 0.4, wet);
  // young mountains and volcanoes
  out.copper = Math.max(smooth(850, 1500, high), embers * 0.9) * thawed;
  out.titanium = smooth(1600, 2500, high) * bare;
  out.sulphur = smooth(0.2, 0.6, embers);
  out.obsidian = smooth(0.45, 0.85, embers);
  // the desert, as the game has it: less than half the rain that would keep grass, and no ice
  out.sand = smooth(0.31, 0.21, wet) * smooth(10, 16, summer) * flat;
  // the rainforest, and the red earth of all the wet hot lands
  out.rubber = smooth(0.52, 0.62, wet) * smooth(15, 20, cold) * flat;
  out.bauxite = smooth(0.44, 0.56, wet) * hot * flat;
  // grassland and mild lands (both of them wherever a home may be: the first rope, the first cloth and the first bread come from them, core/seedcheck.js)
  out.grain = smooth(0.33, 0.41, wet) * smooth(0.62, 0.54, wet) * smooth(8, 13, summer) * flat;
  out.flax = smooth(0.34, 0.42, wet) * smooth(0.74, 0.66, wet) * smooth(7, 11, summer) * smooth(30, 26, warm) * smooth(-25, -18, cold) * smooth(15, 10, cold) * flat;
  // the ice of the poles
  out.ice = ice;
  // deep caves in the mountains, away from the fire
  out.crystal = smooth(1200, 2000, high) * (1 - smooth(0.1, 0.5, fire)) * bare;
  return out;
}
/** What kind of country such a place is, in a word or two: for whoever asks the map. */
export function kindOf({ high, warm, cold, wet, fire }) {
  const summer = warm - high * LAPSE;
  if (iceOf(warm, cold, high) > 0.5) return 'Polar ice';
  if (fire * smooth(900, 1250, high) > 0.5) return 'Volcanic country';
  if (high > 1500 || summer < 2) return summer < 3 ? 'Snowy mountains' : 'Mountains';
  if (summer < 10) return 'Tundra';
  if (wet < 0.26) return 'Desert';
  if (wet < 0.42) return cold > 12 ? 'Savanna' : 'Dry grassland';
  if (cold > 17.5 && wet > 0.57) return 'Rainforest';
  if (cold > 13) return 'Warm woods';
  if (cold < -6 && summer < 19) return 'Northern woods';
  return wet > 0.58 ? 'Lush woods' : 'Mild meadows';
}
/** How rich a cell of the climate's grid is in each thing, or null where it is sea. */
export function cellGoods(P, n) { const j = Math.floor(n / CW), c = P.land2[n] < 0.5 ? null : countryOf(P, rowLat(j, CH), colLon(n - j * CW, CW)); return c && goodsAt(c); }

/**
 * One good spot for each of the things named (`keys`), no two within `apart` degrees of each other: `[{ key, lat, lon, out }]`.
 * The rarest choose first. A thing the planet has nowhere is left out.
 */
export function goodSpots(P, keys, apart = 22) {
  const best = keys.map((key) => ({ key, cells: [] }));
  for (let n = 0; n < CW * CH; n++) { const g = cellGoods(P, n); if (!g) continue; const lat = rowLat(Math.floor(n / CW), CH), seen = 1 - 0.5 * smooth(50, 74, Math.abs(lat)); best.forEach((b) => { if (g[b.key] > 0.35) b.cells.push([g[b.key] * seen, n]); }); }
  const out = [], near = Math.cos(apart * Math.PI / 180);
  for (const b of best.sort((p, q) => p.cells.length - q.cells.length)) {
    for (const [, n] of b.cells.sort((p, q) => q[0] - p[0] || p[1] - q[1])) { const j = Math.floor(n / CW), lat = rowLat(j, CH), lon = colLon(n - j * CW, CW), o = outAt(lat, lon); if (out.every((s) => s.out[0] * o[0] + s.out[1] * o[1] + s.out[2] * o[2] < near)) { out.push({ key: b.key, lat, lon, out: o }); break; } }
  }
  return out;
}
