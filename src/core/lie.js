// The lie of the land: what country a spot is in. Sea or land, how much of a mountain range, how
// cold, how wet, how much the year moves it. It comes from the planet (core/planet.js), whose cells are a couple
// of hundred metres wide, and a little noise that wanders their edges; core/shape.js lays the
// hills, lakes and woods by it, and the globe is painted from the same (world/globepaint.js).
//
// All of it changes slowly, and is asked at every spot of ground, so it is worked out once on a grid
// of STEP metres, in blocks that lie within one square of the folded sheet, and read between. A point
// of the grid is worked out when it is first asked for: who looks for the volcanoes round a place asks
// a few of them in each of a hundred blocks, and all 4096 points of a block take some 40 ms.
import { smooth, clamp } from './math.js';
import { COAST_BY, FOOT_BY, WARM_BY, WET_BY, DEEP, RANGE_FROM, RANGE_FULL } from './measures.js';
import { LW, LH } from './planet.js';
import { PLANET, field, noise4, aimAt, read, squareAt, placeOf, wayOut, cornerFar, cellCache, onRefold } from './fold.js';

/** The noise that wanders the coast, the ranges' feet, and the edges of the climates (warmth, and wetness): how far is in core/measures.js. */
export const COAST = field(0.00083, 11), FOOT = field(0.0014, 12), WARM = field(0.0011, 13), WETTER = field(0.0013, 14);
/** Degrees C to the units of cold the game is written in: 0 at 18 degrees, 1 thirty degrees below that. Snow lies from about 0.5: 3 degrees. */
export const coldOf = (t) => clamp((18 - t) / 30, -0.6, 1.6), DEGREES = 30;

const STEP = 32, CELLS = 63, BLOCK = STEP * CELLS, W = CELLS + 1, N = 10;
const blocks = cellCache(BLOCK, 260);
/** Metres from the middle of the square home lies in (far off on every face but home's). */
export function homeFar(x, z) { if (squareAt(x, z).face) return 1e5; const p = placeOf(x, z); return Math.hypot(p.a - 210, p.b - 210); }
/** Work a spot out in full, into `a` from place `k`: sea, range, cold, rain, swing, shore, latitude (as the functions below give them), and at `k + 9` the embers. */
export function countryAt(x, z, a, k = 0) {
  const { shore, high, ember, warm, cold, wet } = PLANET, d = homeFar(x, z);
  const lat = aimAt(x, z, true), rag = (noise4(COAST, x, z) - 0.5) * COAST_BY; let s = read(shore) + rag;
  const e = read(high), corner = cornerFar(x, z); a[k + 9] = read(ember) * smooth(600, 1100, d);
  if (d < 1200) s += 0.2 * (1 - smooth(500, 1200, d)); // (dry land round home, whatever the noise does)
  if (corner < 4200) s = Math.min(s, DEEP * 1.5 + 0.4 * smooth(1700, 3000, corner + (noise4(FOOT, x, z) - 0.5) * 2400) + rag * smooth(1200, 2600, corner)); // (and open sea at the sheet's corners, its shore wandering)
  a[k] = smooth(0, DEEP, s); a[k + 5] = s; a[k + 6] = lat;
  a[k + 1] = smooth(RANGE_FROM, RANGE_FULL, e + (noise4(FOOT, x, z) - 0.5) * FOOT_BY) * smooth(300, 1000, d) * smooth(-0.02, 0.06, s);
  aimAt(x, z, false); const t = read(warm) + (noise4(WARM, x, z) - 0.5) * WARM_BY, w = read(wet) + (noise4(WETTER, x, z) - 0.5) * WET_BY, mild = smooth(140, 500, d);
  a[k + 2] = coldOf(t) * (0.3 + 0.7 * mild); a[k + 3] = 0.52 + (w - 0.52) * mild; const swing = (read(warm) - read(cold)) / DEGREES;
  a[k + 4] = swing - Math.max(0, swing - 0.72) * (1 - mild); // (the home valley's winters are not the hardest: at most 22 degrees below its summer)
}
/** Could there be sea at a spot? By the planet's own cells, which takes no time: where this says no, there is none. */
export const maySea = (x, z) => { if (cornerFar(x, z) < 4200) return true; aimAt(x, z, true); return read(PLANET.shore) < COAST_BY / 2; };
let lx = NaN, lz = NaN, lb = null, lbx = NaN, lbz = NaN, li = 0, lj = 0, lk = 0, u = 0, v = 0;
onRefold(() => { lx = NaN; lbx = NaN; }); // (the sheet was refolded: the last look is forgotten)
/** Have a point of the block at hand worked out (NaN: not yet). */
const point = (i, j) => { const k = (j * W + i) * N; if (lb[k] !== lb[k]) countryAt((lbx * CELLS + i) * STEP, (lbz * CELLS + j) * STEP, lb, k); return k; };
/** And the way to the nearer pole there, from how the latitude lies about it. */
function poleward(i, j) {
  const k = point(i, j); if (lb[k + 7] === lb[k + 7]) return; const l = lb[k + 6], i0 = Math.max(0, i - 1), i1 = Math.min(CELLS, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(CELLS, j + 1);
  const gx = (lb[point(i1, j) + 6] - lb[point(i0, j) + 6]) / (i1 - i0), gz = (lb[point(i, j1) + 6] - lb[point(i, j0) + 6]) / (j1 - j0), g = Math.hypot(gx, gz) || 1, s = Math.sign(l) * smooth(3, 15, Math.abs(l)) / g;
  lb[k + 7] = gx * s; lb[k + 8] = gz * s;
}
/** Look at a spot: then one() reads any of its numbers. */
function look(x, z) {
  lx = x; lz = z; const gx = x / STEP, gz = z / STEP, ix = Math.floor(gx), iz = Math.floor(gz), bx = Math.floor(ix / CELLS), bz = Math.floor(iz / CELLS);
  if (bx !== lbx || bz !== lbz) { lb = blocks.get(bx, bz) || blocks.set(bx, bz, new Float32Array(W * W * N).fill(NaN)); lbx = bx; lbz = bz; }
  li = ix - bx * CELLS; lj = iz - bz * CELLS; lk = point(li, lj); point(li + 1, lj); point(li, lj + 1); point(li + 1, lj + 1); u = gx - ix; v = gz - iz;
}
const one = (f) => { const k = lk + f, p = lb[k] + (lb[k + N] - lb[k]) * u, q = lb[k + W * N] + (lb[k + W * N + N] - lb[k + W * N]) * u; return p + (q - p) * v; };
/** How much a spot is out at sea (0 land .. 1 deep sea): how far the land there is sunk. */
export function seaAt(x, z) { if (x !== lx || z !== lz) look(x, z); return one(0); }
/** How far inside the land's edge a spot is: above 0 land, below 0 sea. */
export function shoreAt(x, z) { if (x !== lx || z !== lz) look(x, z); return one(5); }
/** How much a spot is in the mountains (0 none .. 1 the heart of a range). */
export function rangeAt(x, z) { if (x !== lx || z !== lz) look(x, z); return one(1); }
/** How cold the country is in its warmest month, at the height of the sea: 0 mild, 1 frozen, below 0 warm (see coldOf). */
export function coldBase(x, z) { if (x !== lx || z !== lz) look(x, z); return one(2); }
/** How wet the country is over the year: 0 parched .. 1 soaked, 0.5 in between. */
export function rainAt(x, z) { if (x !== lx || z !== lz) look(x, z); return one(3); }
/** How much colder its coldest month is than its warmest, in the units of the cold. */
export function swingAt(x, z) { if (x !== lx || z !== lz) look(x, z); return one(4); }
/** A spot's latitude in degrees, north above 0. */
export function latAt(x, z) { if (x !== lx || z !== lz) look(x, z); return one(6); }
/** The way to the nearer pole at a spot, which is the way a cold slope faces, on the plane: `out` gets [toward +x, toward +z], one long, and nothing near the equator, where the sun stands overhead. */
export function shadeWay(x, z, out) { if (x !== lx || z !== lz) look(x, z); poleward(li, lj); poleward(li + 1, lj); poleward(li, lj + 1); poleward(li + 1, lj + 1); out[0] = one(7); out[1] = one(8); return out; }
/** The land a spot is on, or lies nearest to: one of PLANET.lands. */
export function landAt(x, z) {
  const p = wayOut(x, z), lat = Math.asin(clamp(p[1], -1, 1)) * 180 / Math.PI, lon = Math.atan2(p[2], p[0]) * 180 / Math.PI, j = Math.min(LH - 1, Math.floor((90 - lat) / 180 * LH)), i = Math.floor((lon + 180) / 360 * LW) % LW;
  return PLANET.lands[PLANET.landOf[j * LW + i]] || null;
}
/** How much a spot is in the country round a volcano (0..1). */
export function emberAt(x, z) { if (x !== lx || z !== lz) look(x, z); return one(9); }
