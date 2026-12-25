// What lies where (docs/around-the-world.md, section 4). The kind of a land decides what it holds, as on Earth: iron in the
// old, flat middles of the continents, copper and titanium where mountains are young, glass sand in deserts, rubber where it
// is hot and rains all year, clean ice at the poles. So the map tells you where to look, and no one land has it all.
//
// Asked of the planet's coarse grids (core/planet.js), without knowing how the ball is laid flat.
import { LW, LH, CW, CH, outAt } from './planet.js';
import { rowLat, colLon } from './globe.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The things a rocket is made of that lie in some lands only: what each is called. */
export const GOODS = { iron: 'Iron', copper: 'Copper', titanium: 'Titanium', aluminium: 'Aluminium', rubber: 'Rubber', glass: 'Glass sand', crystals: 'Crystals', oil: 'Oil', coal: 'Coal', ice: 'Clean ice', grain: 'Grain' };

/** How far inland the inmost tenth of a planet's flat land lies: a world of islands has its iron too. */
const heart = new WeakMap();
function heartOf(P) {
  if (!heart.has(P)) { const all = []; for (let n = 0; n < LW * LH; n += 3) if (P.high[n] > 0 && P.high[n] < 1000) all.push(P.shore[n]); all.sort((a, b) => a - b); heart.set(P, all[Math.floor(all.length * 0.9)] || 0.2); }
  return heart.get(P);
}
/** How much of each thing (0..1) a cell of the climate grid has. */
export function goodsOf(P, n) {
  const j = Math.floor(n / CW), i = n - j * CW, m = j * 2 * LW + i * 2, four = [m, m + 1, m + LW, m + LW + 1]; if (P.land2[n] < 0.5) return null;
  const mean = (f) => (f[four[0]] + f[four[1]] + f[four[2]] + f[four[3]]) / 4, high = mean(P.high), inland = mean(P.shore), peak = Math.max(...four.map((k) => P.high[k])), warm = P.warm[n] - high * 0.0065, cold = P.cold[n] - high * 0.0065, wet = P.wet[n], year = (warm + cold) / 2;
  const flat = 1 - smooth(500, 1100, high), low = 1 - smooth(200, 480, high), thawed = smooth(1, 6, warm);
  return {
    iron: smooth(0.62, 1.05, inland / heartOf(P)) * flat * thawed,
    copper: smooth(900, 1700, peak) * thawed,
    titanium: smooth(1900, 3000, peak),
    aluminium: smooth(0.46, 0.6, wet) * smooth(13, 19, cold) * flat,
    rubber: smooth(0.53, 0.66, wet) * smooth(15, 20, cold),
    glass: smooth(0.32, 0.2, wet) * smooth(4, 12, year),
    crystals: smooth(1300, 2300, peak) * smooth(0.06, 0.16, inland),
    oil: low * smooth(0.16, 0.07, inland) * smooth(6, 14, year) * smooth(0.3, 0.42, wet),
    coal: low * smooth(0.5, 0.62, wet) * smooth(-2, 4, year) * smooth(20, 14, year),
    ice: smooth(7, 1, warm),
    grain: smooth(0.34, 0.42, wet) * smooth(0.6, 0.52, wet) * smooth(12, 17, warm) * flat,
  };
}

/**
 * One good spot for each of the things named (`keys`), no two within `apart` degrees of each other: `[{ key, lat, lon, out }]`.
 * The rarest choose first. A thing the planet has nowhere is left out.
 */
export function goodSpots(P, keys, apart = 22) {
  const best = keys.map((key) => ({ key, cells: [] }));
  for (let n = 0; n < CW * CH; n++) { const g = goodsOf(P, n); if (!g) continue; const lat = rowLat(Math.floor(n / CW), CH), seen = 1 - 0.5 * smooth(50, 74, Math.abs(lat)); best.forEach((b) => { if (g[b.key] > 0.35) b.cells.push([g[b.key] * seen, n]); }); }
  const out = [], near = Math.cos(apart * Math.PI / 180);
  for (const b of best.sort((p, q) => p.cells.length - q.cells.length)) {
    for (const [, n] of b.cells.sort((p, q) => q[0] - p[0] || p[1] - q[1])) { const j = Math.floor(n / CW), lat = rowLat(j, CH), lon = colLon(n - j * CW, CW), o = outAt(lat, lon); if (out.every((s) => s.out[0] * o[0] + s.out[1] * o[1] + s.out[2] * o[2] < near)) { out.push({ key: b.key, lat, lon, out: o }); break; } }
  }
  return out;
}
