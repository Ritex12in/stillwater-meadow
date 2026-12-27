// Kinds of country: every biome in the world, and where the nearest stretch of each lies from you (the
// goto command, and the tests). The land is searched outward from you in rings, as far as SEARCH_REACH; then the
// whole ball is looked over, nearest first, on a net of points some 400 m apart. The wonders (crystal
// grottos, the volcano) are building sites, found by their own rule.
import { height, rawHeight, walkable, cliffsAt, sitesNear, moistAt, rainAt, coldAt, snowCold, snowOf, tundraOf, treeless, hotLand, dryOf, lushOf, groveAt, VOLCANO } from '../core/shape.js';
import { biomesAt } from '../core/biome.js';
import { PLANET, BALL, SIDE, wayOut, spotOf, placeOfWay, wayFrom } from '../core/fold.js';
import { aim, read, LW, LH } from '../core/planet.js';
import { smooth } from '../core/math.js';

/** How far the fine search reaches (m), and how finely (m between looks). */
export const SEARCH_REACH = 2400;
const STEP = 120, ENOUGH = 0.6;

/** Is there land under a way out from the ball's middle? (by the planet's own grid: core/planet.js) */
const isLand = (p) => { aim(Math.asin(p[1]) * 180 / Math.PI, Math.atan2(p[2], p[0]) * 180 / Math.PI, LW, LH); return read(PLANET.elev) > 0; };

/** The kinds, in the order shown: `is(c)` reads a look at the land; `site` kinds are found as buildings. */
const KINDS = [
  { id: 'meadow', name: 'Mild meadow', is: (c) => c.mild },
  { id: 'plains', name: 'Verdant plains', is: (c) => c.b.plains > ENOUGH },
  { id: 'lush', name: 'Lush woods', is: (c) => c.lush > ENOUGH && c.snow < 0.3 && treeless(c.cold) < 0.2 },
  { id: 'heath', name: 'Golden heath', is: (c) => c.dry * (1 - c.hot) > ENOUGH && c.b.desert < 0.3 && c.snow < 0.3 },
  { id: 'savanna', name: 'Acacia savanna', is: (c) => c.dry * c.hot > ENOUGH && c.b.desert < 0.3 },
  { id: 'grove', name: 'Blossom grove', is: (c) => c.grove > ENOUGH },
  { id: 'snow', name: 'Snowy highlands', is: (c) => c.snow > ENOUGH },
  { id: 'tundra', name: 'Aurora tundra', is: (c) => tundraOf(c.cold, c.snow) > ENOUGH && c.h < 60 }, // (the wide cold lowlands past the last trees, not a mountain's bare shoulder)
  { id: 'cliffs', name: 'Windy cliffs', is: (c) => c.cliffs > ENOUGH },
  { id: 'desert', name: 'Golden desert', is: (c) => c.b.desert * smooth(0.3, 0.1, c.cold) > ENOUGH && c.b.volcanic < 0.3 }, // (a warm one; and at a fire mountain's foot that is what the country is called: features/seasons.js moodsAt)
  { id: 'swamp', name: 'Mystic swamp', is: (c) => c.b.swamp > ENOUGH && c.b.volcanic < 0.3 },
  { id: 'enchanted', name: 'Enchanted wood', is: (c) => c.b.enchanted > ENOUGH && c.b.volcanic < 0.3 && c.grove < 0.3 },
  { id: 'volcanic', name: 'Volcanic country', is: (c) => c.b.volcanic > ENOUGH },
  { id: 'coast', name: 'Coast and sea', is: (c) => c.b.beach > ENOUGH },
  { id: 'grotto', name: 'Crystal grotto', site: 'grotto', off: 16 },
  { id: 'volcano', name: 'The volcano', site: 'volcano', off: VOLCANO.radius + 30 }, // (at the foot of its cone)
];

/** A look at the land at a spot: what the kinds are told of it. `quick`: without its rivers and trails, whose working out takes a while on ground nobody has been near. */
function look(x, z, quick) {
  const h = quick ? rawHeight(x, z) : height(x, z), wet = quick ? rainAt(x, z) : moistAt(x, z), cold = coldAt(x, z, h), b = biomesAt(x, z, h);
  const c = { b, h, cold, snow: snowOf(snowCold(cold, wet)), dry: dryOf(wet), lush: lushOf(wet), grove: groveAt(x, z), cliffs: cliffsAt(x, z), hot: hotLand(x, z, cold) };
  c.mild = c.snow + c.dry + c.lush < 0.1 && c.grove < 0.3 && c.cliffs < 0.2 && Math.max(b.desert, b.swamp, b.enchanted, b.volcanic, b.plains, b.beach) < 0.2;
  return c;
}

/** The net of points over the whole ball, as ways out from its middle, each some 400 m from the next. */
let net = null;
const theNet = () => net || (net = Array.from({ length: 13000 }, (_, i) => { const y = 1 - (2 * i + 1) / 13000, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653; return [r * Math.cos(a), y, r * Math.sin(a)]; }));

/**
 * The nearest stretch of every kind of country from (x, z), anywhere on the ball: [{ id, name, far,
 * x, z, faceX, faceZ }] in KINDS order, `far` null where there is none. Pure in the seed and the spot. (`only`: look for this one kind, and no others.)
 */
export function nearestCountries(x, z, only = null, reach = SEARCH_REACH) {
  const kinds = only ? KINDS.filter((k) => k.id === only) : KINDS, found = new Map(), land = kinds.filter((k) => k.is);
  const take = (k, px, pz, far, fx = px, fz = pz) => found.set(k.id, { x: px, z: pz, far: Math.round(far), faceX: fx, faceZ: fz });
  // the land, ring by ring outward (only walkable spots: somewhere to stand)
  const check = (px, pz, far) => {
    if (!walkable(px, pz)) return;
    const c = look(px, pz);
    for (const k of land) if (!found.has(k.id) && k.is(c)) take(k, px, pz, far);
  };
  check(x, z, 0);
  for (let r = STEP / 2; r <= reach && found.size < land.length; r += STEP) {
    const n = Math.max(8, Math.ceil((2 * Math.PI * r) / STEP));
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; check(x + Math.cos(a) * r, z + Math.sin(a) * r, r); }
  }
  // beyond, over the whole ball
  if (found.size < land.length) {
    const me = wayOut(x, z, []), far = theNet().map((p) => [p[0] * me[0] + p[1] * me[1] + p[2] * me[2], p]).filter((q) => q[0] < Math.cos(reach / BALL)).sort((p, q) => q[0] - p[0]);
    for (const [d, p] of far) { if (found.size >= land.length) break; if (!isLand(p)) continue; const s = spotOf(placeOfWay(p)), c = look(s.x, s.z, true); if (land.some((k) => !found.has(k.id) && k.is(c))) check(s.x, s.z, BALL * Math.acos(Math.max(-1, d))); }
  }
  // the wonders: the nearest site of each, and a spot just off it (facing it) to arrive at
  for (const k of kinds) {
    if (!k.site) continue;
    let s = sitesNear(x, z, 8000, k.site)[0];
    if (!s) for (let f = 0, least = Infinity; f < 6; f++) { const m = spotOf({ face: f, a: 0, b: 0 }); for (const q of sitesNear(m.x, m.z, SIDE * 0.71, k.site)) { const d = wayFrom(x, z, q.x, q.z).far; if (d < least) { least = d; s = q; } } }
    if (!s) continue;
    const d = Math.hypot(s.x - x, s.z - z) || 1, ux = (x - s.x) / d, uz = (z - s.z) / d;
    take(k, s.x + ux * k.off, s.z + uz * k.off, wayFrom(x, z, s.x, s.z).far, s.x, s.z);
  }
  return kinds.map((k) => Object.assign({ id: k.id, name: k.name }, found.get(k.id) || { far: null }));
}
