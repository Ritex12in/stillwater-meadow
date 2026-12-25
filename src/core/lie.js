// The lie of the land: what country a spot is in. Sea or land, how much of a mountain range, how
// cold, how wet, how much the year moves it. It comes from the planet (core/planet.js), whose cells are a couple
// of hundred metres wide, and a little noise that wanders their edges; core/shape.js lays the
// hills, lakes and woods by it, and the globe is painted from the same (world/globepaint.js).
//
// All of it changes slowly, and is asked at every spot of ground, so it is worked out once on a grid
// of STEP metres, in blocks that lie within one square of the folded sheet, and read between.
import { smooth, clamp } from './math.js';
import { COAST_BY, FOOT_BY, WARM_BY, WET_BY, DEEP, RANGE_FROM, RANGE_FULL } from './measures.js';
import { PLANET, field, noise4, aimAt, read, squareAt, placeOf, cornerFar, cellCache, onRefold } from './fold.js';

/** The noise that wanders the coast, the ranges' feet, and the edges of the climates (warmth, and wetness): how far is in core/measures.js. */
export const COAST = field(0.00083, 11), FOOT = field(0.0014, 12), WARM = field(0.0011, 13), WETTER = field(0.0013, 14);
/** Degrees C to the units of cold the game is written in: 0 at 18 degrees, 1 thirty degrees below that. Snow lies from about 0.5: 3 degrees. */
export const coldOf = (t) => clamp((18 - t) / 30, -0.6, 1.6), DEGREES = 30;

const STEP = 32, CELLS = 63, BLOCK = STEP * CELLS, W = CELLS + 1, N = 7;
const blocks = cellCache(BLOCK, 260);
/** Metres from the middle of the square home lies in (far off on every face but home's). */
export function homeFar(x, z) { if (squareAt(x, z).face) return 1e5; const p = placeOf(x, z); return Math.hypot(p.a - 210, p.b - 210); }
/** Work a spot out in full, into `a` from place `k`: sea, range, cold, rain, swing, shore, latitude (as the functions below give them). */
export function countryAt(x, z, a, k = 0) {
  const { shore, high, warm, cold, wet } = PLANET, d = homeFar(x, z);
  const lat = aimAt(x, z, true), rag = (noise4(COAST, x, z) - 0.5) * COAST_BY; let s = read(shore) + rag;
  const e = read(high), corner = cornerFar(x, z);
  if (d < 1200) s += 0.2 * (1 - smooth(500, 1200, d)); // (dry land round home, whatever the noise does)
  if (corner < 4200) s = Math.min(s, DEEP * 1.5 + 0.4 * smooth(1700, 3000, corner + (noise4(FOOT, x, z) - 0.5) * 2400) + rag * smooth(1200, 2600, corner)); // (and open sea at the sheet's corners, its shore wandering)
  a[k] = smooth(0, DEEP, s); a[k + 5] = s; a[k + 6] = lat;
  a[k + 1] = smooth(RANGE_FROM, RANGE_FULL, e + (noise4(FOOT, x, z) - 0.5) * FOOT_BY) * smooth(300, 1000, d) * smooth(-0.02, 0.06, s);
  aimAt(x, z, false); const t = read(warm) + (noise4(WARM, x, z) - 0.5) * WARM_BY, w = read(wet) + (noise4(WETTER, x, z) - 0.5) * WET_BY, mild = smooth(140, 500, d);
  a[k + 2] = coldOf(t) * (0.3 + 0.7 * mild); a[k + 3] = 0.52 + (w - 0.52) * mild; a[k + 4] = (read(warm) - read(cold)) / DEGREES;
}
function make(bx, bz) {
  const a = new Float32Array(W * W * N);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) countryAt(bx * BLOCK + i * STEP, bz * BLOCK + j * STEP, a, (j * W + i) * N);
  return blocks.set(bx, bz, a);
}
let lx = NaN, lz = NaN, lb = null, lbx = NaN, lbz = NaN, lk = 0, u = 0, v = 0;
onRefold(() => { lx = NaN; lbx = NaN; }); // (the sheet was refolded: the last look is forgotten)
/** Look at a spot: then one() reads any of its numbers. */
function look(x, z) {
  lx = x; lz = z; const gx = x / STEP, gz = z / STEP, ix = Math.floor(gx), iz = Math.floor(gz), bx = Math.floor(ix / CELLS), bz = Math.floor(iz / CELLS);
  if (bx !== lbx || bz !== lbz) { lb = blocks.get(bx, bz) || make(bx, bz); lbx = bx; lbz = bz; }
  lk = ((iz - bz * CELLS) * W + (ix - bx * CELLS)) * N; u = gx - ix; v = gz - iz;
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
