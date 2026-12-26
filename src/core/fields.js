// The countries' own greens, whole fields of one flower, and stands of turned trees on the hills (docs/beauty-and-discovery.md, "Fill the world", F2 to F4; the owner, 2026-12-12: "wherever you look, you
// find the same green green"). The ground carries both, on every graphics level and as far as you can see (world/terrain.js); near you the grass's blades take the
// same green, and the field flowers stand in the same fields (world/grassfield.js); the trees of a stand are grown by world/wilds.js. Read from the land, so from the seed.
import { TAU, hash, smooth } from './math.js';
import { field, noise1, cellOf, cellCache, angAt, onHomeMoved } from './fold.js';
import { HOME, wakingPlace, WORLD, height, coldBase, coldAt, moistAt, dryOf, lushOf, snowOf, snowCold, biomesAt, groveAt, intoWood, heartAt, siteAt, lakeT, feltHeight, northness, hotLand, tundraOf, TREELINE } from './shape.js';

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

/** And under the trees of a wood (`floor`, 0..1: core/shape.js floorOf) it is a deeper, quieter green. */
export function shadeTint(out, floor) { out[0] *= 1 - 0.32 * floor; out[1] *= 1 - 0.22 * floor; out[2] *= 1 - 0.18 * floor; return out; }

/** From the middle of one field to the next, about (m). */
export const FIELD = 168;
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
const EDGES = field(0.06, 20), LEAVES = field(0.11, 21); // (how the edge of a field wanders, and of a stand of trees)
const cells = cellCache(FIELD, 4000, 1500);
/** The field of a cell (one or none): its middle and what grows in it (-1: nothing but the country's own grass). */
function fieldOf(cx, cz) {
  const known = cells.get(cx, cz); if (known) return known;
  const q = cellOf(cx, cz, FIELD), sd = WORLD.seed | 0, h = (n) => hash(q.a * 17 + sd + n * 101, q.b * 31 + n * 57 + 7);
  const c = Object.assign(q.at(0.5 + (h(1) - 0.5) * 0.8, 0.5 + (h(2) - 0.5) * 0.8), { kind: -1 });
  const y = height(c.x, c.z);
  if (y > 0.8 && y < 75 && Math.hypot(c.x - HOME.x, c.z - HOME.z) > 260) {
    const base = coldBase(c.x, c.z), cold = coldAt(c.x, c.z, y, base), rain = moistAt(c.x, c.z), B = biomesAt(c.x, c.z, y, base, rain), dry = dryOf(rain), lush = lushOf(rain);
    const open = 1 - Math.max(B.desert, B.swamp, B.enchanted, B.volcanic, B.beach, snowOf(snowCold(cold, rain)), tundraOf(cold) * 0.85, groveAt(c.x, c.z));
    // (most of the plains, two in five on the heath, a third of the mild meadow country, a few in lush land)
    if (h(3) < open * (B.plains * 0.8 + (1 - B.plains) * (dry * 0.42 + (1 - dry) * (0.34 - 0.24 * lush)))) c.kind = dry > 0.5 ? (h(4) < 0.68 * (1 - hotLand(c.x, c.z, cold)) ? 6 : 7) : Math.floor(h(4) * 6); // (no heather in a savanna)
  }
  return cells.set(cx, cz, c);
}

/**
 * Stands of turned trees: on a hilltop here and there the leaves are gold, amber or crimson, or the dark red of a copper beech, all year. A wooded skyline was one green line
 * whichever way you looked (from home, all of the west and north). The kind of tree a stand is of, its leaves, and its colour from afar.
 */
export const TURNED = [
  ['birch', ['#eac645', '#f2d65c', '#e2ac38'], [0.86, 0.68, 0.2]],
  ['maple', ['#e0782c', '#dc8a30', '#e6a63e'], [0.82, 0.48, 0.16]],
  ['maple', ['#c6432b', '#b8362e', '#d85c2e'], [0.7, 0.24, 0.14]],
  ['common', ['#7e3440', '#8c3c48', '#6e2c3a'], [0.42, 0.18, 0.2]],
];
const TURN = 210, stands = cellCache(TURN, 4000, 1500);
const steep = (x, z) => Math.hypot(height(x + 2, z) - height(x - 2, z), height(x, z + 2) - height(x, z - 2)) / 4;
/** Would a wood stand here whose leaves turn: dry land, gentle enough about it, not too near the treeline, in mild country, neither hot nor cold? */
function woody(x, z, y = height(x, z)) {
  if (y < 1 || steep(x, z) > 0.55 || feltHeight(x, z, y, northness(x, z, y)) > TREELINE - 13 || lakeT(x, z) < 1.4) return false;
  const a0 = angAt(x, z);
  let ok = 0; for (let k = 0; k < 6; k++) if (steep(x + Math.cos(a0 + k * 1.047) * 15, z + Math.sin(a0 + k * 1.047) * 15) < 0.6) ok++;
  if (ok < 4) return false;
  const base = coldBase(x, z), rain = moistAt(x, z), B = biomesAt(x, z, y, base, rain);
  return Math.max(B.desert, B.swamp, B.enchanted, B.volcanic, snowOf(snowCold(coldAt(x, z, y, base), rain)), groveAt(x, z)) < 0.2 && hotLand(x, z, coldAt(x, z, y, base)) < 0.5 && !heartAt(x, z, 60) && !siteAt(x, z, 30);
}
/** The stand of a cell of the land (kind -1: none): on the highest of nine spots where a wood would stand, so that it crowns a hill and is seen from the next valley. */
function standOf(cx, cz) {
  const known = stands.get(cx, cz); if (known) return known;
  const q = cellOf(cx, cz, TURN), sd = WORLD.seed | 0, h = (n) => hash(q.a * 23 + sd + n * 71, q.b * 37 - n * 43 + 3);
  const c = { x: 0, z: 0, r: 20 + 20 * h(2), kind: -1, ang: q.ang, w: [h(4) * TAU, h(5) * TAU, h(6) * TAU] };
  if (h(1) < 0.5) {
    const spots = [];
    for (let k = 0; k < 9; k++) { const { x, z } = q.at((k % 3 + 0.5 + (h(10 + k) - 0.5) * 0.7) / 3, (Math.floor(k / 3) + 0.5 + (h(20 + k) - 0.5) * 0.7) / 3); spots.push([x, z, height(x, z)]); }
    const at = spots.sort((a, b) => b[2] - a[2]).slice(0, 5).find((s) => woody(...s));
    if (at && Math.hypot(at[0] - HOME.x, at[1] - HOME.z) > 170) { c.x = at[0]; c.z = at[1]; c.kind = Math.floor(h(3) * TURNED.length); }
  }
  return stands.set(cx, cz, c);
}
let homes = null;
onHomeMoved(() => { homes = null; }); // (looked for again, and found where they were)
/** The home valley's own three (whatever the seed): on its skyline as seen from the front door, where that is a green line, neither snow nor bare rock. */
export function homeStands() {
  if (homes) return homes;
  homes = []; const P = wakingPlace(), y0 = height(P.x, P.z) + 3, seen = [];
  for (let k = 0; k < 24; k++) {
    const dx = Math.sin(k / 24 * TAU + HOME.ang), dz = -Math.cos(k / 24 * TAU + HOME.ang), at = (r) => { const x = P.x + dx * r, z = P.z + dz * r; return [x, z, height(x, z)]; };
    let up = 0.02, far = 0;
    for (let r = 60; r <= 420; r += 6) { const s = (at(r)[2] - y0) / r; if (s > up) { up = s; far = r; } }
    if (!far || far > 330) continue; // (a range further off: another country's)
    const [lx, lz, ly] = at(far); if (snowOf(snowCold(coldAt(lx, lz, ly), moistAt(lx, lz))) > 0.25) continue;
    // (at the skyline or as near below it as a wood would stand)
    for (let r = far; r > Math.max(80, far - 90); r -= 6) { const [x, z, y] = at(r); if (woody(x, z, y)) { seen.push({ x, z, r: 20 + 0.04 * r, up: (y - y0) / r / up, k, ang: HOME.ang, w: [k, k * 2.3, k * 4.1] }); break; } }
  }
  for (const s of seen.sort((a, b) => b.up - a.up)) if (homes.length < 3 && homes.every((q) => { const d = Math.abs(q.k - s.k); return Math.min(d, 24 - d) >= 3; })) { s.kind = [2, 0, 1][homes.length]; homes.push(s); }
  return homes;
}
const turn = { k: 0, kind: 0 };
/**
 * How far inside a stand a spot lies, if further than in the last. It has lobes and bays (`w`: where they are, about its middle), and its edge is a little ragged besides. (Until 2026-12-26 a noise alone
 * drew it, with features of its own size: from the air a stand had square corners.)
 */
function within(c, x, z) {
  if (c.kind < 0) return;
  const d = Math.hypot(x - c.x, z - c.z); if (d > c.r * 1.5) return;
  const a = Math.atan2(z - c.z, x - c.x) - c.ang, k = 1 - smooth(0.72, 1, d / (c.r * (1.02 + 0.2 * Math.sin(2 * a + c.w[0]) + 0.13 * Math.sin(3 * a + c.w[1]) + 0.08 * Math.sin(5 * a + c.w[2]) + 0.16 * (noise1(LEAVES, x, z) - 0.5))));
  if (k > turn.k) { turn.k = k; turn.kind = c.kind; }
}
/** How much a spot lies in a stand of turned trees (`k` 0..1), and which (`kind`, a number in TURNED). (The same object each time.) */
export function turnedAt(x, z) {
  const gx = Math.floor(x / TURN), gz = Math.floor(z / TURN); turn.k = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) within(standOf(gx + i, gz + j), x, z);
  const P = wakingPlace(); if (Math.abs(x - P.x) < 420 && Math.abs(z - P.z) < 420) for (const c of homeStands()) within(c, x, z);
  return turn;
}

const got = { amount: 0, kind: 0 };
/**
 * And what stands in drifts over the open meadows, field or no field: the plant, how wide its drifts are (m), the noise's cut (how much of the land they take), its strays beyond them, how it takes to dry
 * country, and its four colours from afar. Near you the very same drifts are drawn plant by plant (world/grassfield.js); farther off the ground carries them.
 */
export const DRIFTING = {
  daisy: { patch: 15, cut: 0.45, stray: 0.06, dry: -0.1, hues: [[0.93, 0.92, 0.87], [0.95, 0.55, 0.75], [0.98, 0.66, 0.18], [0.45, 0.53, 0.93]] },
  buttercup: { patch: 11, cut: 0.49, stray: 0.04, dry: 0.15, hues: [[0.97, 0.81, 0.18], [0.9, 0.26, 0.17], [0.97, 0.85, 0.9], [0.62, 0.45, 0.86]] },
  spike: { patch: 24, cut: 0.6, stray: 0.006, dry: -0.2, hues: [[0.68, 0.44, 0.78], [0.97, 0.72, 0.83], [0.4, 0.52, 0.9], [0.98, 0.62, 0.2]] },
};
/** The two layers of noise a drift is made of, and those of its colours, with the share of the first (each number in `salt` its own noise: world/grassfield.js reads the same). */
export const driftNoise = (patch, salt) => [field(1 / patch, salt), field(1 / (patch * 0.37), salt + 1), 0.75], hueNoise = (salt) => [field(1 / 74, salt), field(1 / 31, salt + 1), 0.7];
const drifting = Object.values(DRIFTING).map((D, k) => ({ ...D, noise: driftNoise(D.patch, 128 + k * 2), hue: hueNoise(136 + k * 2) }));
const laid = ([a, b, w], x, z) => noise1(a, x, z) * w + noise1(b, x, z) * (1 - w), most = { amount: 0, hue: null };
/**
 * Where to look a drift or a field up: some metres aside of the spot, the way two slow waves say (into `to`: x, z). A noise lies in squares and the fields in straight-edged cells, and from the air a meadow of
 * daisies ended in a line straight as a hedge. Both who draw the flowers ask here: near you world/grassfield.js, farther off the ground (world/tilefill.js).
 */
const BENDS = [field(0.043, 153), field(0.043, 154)], bent = [0, 0];
export function bentAt(x, z, to) { to[0] = x + (noise1(BENDS[0], x, z) - 0.5) * 13; to[1] = z + (noise1(BENDS[1], x, z) - 0.5) * 13; return to; }
/** The drift that stands thickest at a spot: how thick (`amount` 0..1) and its colour from afar. (The same object each time.) */
export function driftedAt(x, z, dry) {
  let own = null; most.amount = 0; bentAt(x, z, bent); x = bent[0]; z = bent[1];
  for (const D of drifting) { const a = smooth(D.cut - 0.02, D.cut + 0.1, laid(D.noise, x, z) + (dry - 0.35) * D.dry); if (a > most.amount) { most.amount = a; own = D; } }
  if (own) most.hue = own.hues[Math.min(7, Math.max(0, Math.floor((laid(own.hue, x, z) - 0.26) / 0.48 * 4))) & 3];
  return most;
}

/** How much a spot lies in a field of flowers (`amount` 0..1), and which (`kind`, a number in FIELDS): a wandering edge, a lane of grass to the next, none in the woods nor under their eaves. (The same object each time.) */
export function fieldAt(x, z) {
  bentAt(x, z, bent); const u = bent[0], v = bent[1], gx = Math.floor(u / FIELD), gz = Math.floor(v / FIELD); let own = null, d0 = Infinity;
  got.amount = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = fieldOf(gx + i, gz + j), d = (c.x - u) ** 2 + (c.z - v) ** 2; if (d < d0) { d0 = d; own = c; } }
  if (own.kind < 0) return got;
  let edge = Infinity;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = fieldOf(gx + i, gz + j); if (c !== own) edge = Math.min(edge, ((c.x - u) ** 2 + (c.z - v) ** 2 - d0) / (2 * Math.hypot(c.x - own.x, c.z - own.z))); }
  const a = smooth(0, 8, edge - noise1(EDGES, u, v) * 13); // (here broader, there narrower, but never as far as the line halfway to the next one: where the noise had carried it that far it was cut off there)
  if (a > 0) { got.amount = a * smooth(-0.02, -0.09, intoWood(x, z)) * smooth(0.34, 0.2, turnedAt(x, z).k); got.kind = own.kind; } // (none under trees: neither a wood's nor a stand's of turned ones. A stand in a field had its flowers' white or violet for the colour of its crowns, from the air)
  return got;
}
