// The countries' own greens, and whole fields of one flower (docs/beauty-and-discovery.md, "Fill the world", F2; the owner, 2026-12-12: "wherever you look, you
// find the same green green"). The ground carries both, on every graphics level and as far as you can see (world/terrain.js); near you the grass's blades take the
// same green, and the field flowers stand in the same fields (world/grassfield.js). Read from the land, so from the seed.
import { hash, vnoise, smooth } from './math.js';
import { HOME, WORLD, height, coldBase, coldAt, moistAt, dryOf, lushOf, snowOf, snowCold, biomesAt, groveAt, woodAt } from './shape.js';

/** What the grass's green is multiplied by in a country: deep emerald in lush land, pale on the plains, grey-green on the windy cliffs, dark and dull in the swamp. (The mild meadow keeps the painter's green, and the heath its straw.) */
const LUSH = [0.6, 0.88, 0.92], PLAINS = [1.2, 1.12, 1.28], CLIFFS = [0.98, 0.95, 1.4], SWAMP = [0.66, 0.68, 0.62];
/** The tint of a spot into `out` (red, green, blue, each round 1), from how much of each country it is. */
export function countryTint(out, lush, plains, cliffs, swamp) {
  for (let k = 0; k < 3; k++) {
    let v = 1 + (LUSH[k] - 1) * lush;
    v *= 1 + (PLAINS[k] - 1) * plains; v *= 1 + (CLIFFS[k] - 1) * cliffs;
    out[k] = v + (SWAMP[k] - v) * swamp;
  }
  return out;
}

/** From the middle of one field to the next, about (m). */
export const FIELD = 170;
/**
 * What fields there are: a name, the plant that draws it near you and which of its four colours (world/grassfield.js KINDS), its colour from afar, and what grows
 * between: another plant, which of its colours, and how thick (0..1). The last two grow on the dry heath, the others in green country.
 */
export const FIELDS = [
  ['poppies', 'buttercup', 1, [0.86, 0.18, 0.11], ['daisy', 3, 0.14]],
  ['cosmos', 'daisy', 1, [0.93, 0.5, 0.7], ['buttercup', 2, 0.3]],
  ['buttercups', 'buttercup', 0, [0.95, 0.79, 0.16], ['daisy', 0, 0.2]],
  ['lupins', 'spike', 0, [0.55, 0.4, 0.78], ['buttercup', 3, 0.6]], // (violets under them: a spike to every square metre alone was a thin field)
  ['daisies', 'daisy', 0, [0.92, 0.91, 0.86], ['buttercup', 0, 0.18]],
  ['cornflowers', 'daisy', 3, [0.4, 0.48, 0.86], ['buttercup', 1, 0.1]],
  ['heather', 'buttercup', 3, [0.6, 0.36, 0.62], ['spike', 1, 0.12]],
  ['broom', 'daisy', 2, [0.96, 0.66, 0.14], ['spike', 3, 0.14]],
];
const cells = new Map();
/** The field of a square (one or none): its middle and what grows in it (-1: nothing but the country's own grass). */
function fieldOf(cx, cz) {
  const key = (cx + 32768) * 65536 + (cz + 32768); let c = cells.get(key);
  if (c) return c;
  const sd = WORLD.seed | 0, h = (n) => hash(cx * 17 + sd + n * 101, cz * 31 + n * 57 + 7);
  c = { x: (cx + 0.5 + (h(1) - 0.5) * 0.8) * FIELD, z: (cz + 0.5 + (h(2) - 0.5) * 0.8) * FIELD, kind: -1 };
  const y = height(c.x, c.z);
  if (y > 0.8 && y < 75 && Math.hypot(c.x - HOME.x, c.z - HOME.z) > 260) {
    const base = coldBase(c.x, c.z), rain = moistAt(c.x, c.z), B = biomesAt(c.x, c.z, y, base, rain), dry = dryOf(rain), lush = lushOf(rain);
    const open = 1 - Math.max(B.desert, B.swamp, B.enchanted, B.volcanic, B.beach, snowOf(snowCold(coldAt(c.x, c.z, y, base), rain)), groveAt(c.x, c.z));
    // (most of the plains, two in five on the heath, a third of the mild meadow country, a few in lush land)
    if (h(3) < open * (B.plains * 0.8 + (1 - B.plains) * (dry * 0.42 + (1 - dry) * (0.34 - 0.24 * lush)))) c.kind = dry > 0.5 ? (h(4) < 0.68 ? 6 : 7) : Math.floor(h(4) * 6);
  }
  if (cells.size > 4000) cells.clear();
  cells.set(key, c);
  return c;
}
const got = { amount: 0, kind: 0 };
/** How much a spot lies in a field of flowers (`amount` 0..1), and which (`kind`, a number in FIELDS): a wandering edge, a lane of grass to the next, none in the woods. (The same object each time.) */
export function fieldAt(x, z) {
  const gx = Math.floor(x / FIELD), gz = Math.floor(z / FIELD); let own = null, d0 = Infinity;
  got.amount = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = fieldOf(gx + i, gz + j), d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < d0) { d0 = d; own = c; } }
  if (own.kind < 0) return got;
  let edge = Infinity;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = fieldOf(gx + i, gz + j); if (c !== own) edge = Math.min(edge, ((c.x - x) ** 2 + (c.z - z) ** 2 - d0) / (2 * Math.hypot(c.x - own.x, c.z - own.z))); }
  const a = smooth(5, 13, edge + (vnoise(x * 0.06 + 5.3, z * 0.06 - 9.1) - 0.5) * 22);
  if (a > 0) { got.amount = a * (1 - smooth(0.12, 0.45, woodAt(x, z))); got.kind = own.kind; }
  return got;
}
