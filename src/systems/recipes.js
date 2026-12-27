// What can be made: one list that everyone adds to (the parts: below; what is built: systems/build.js; food: systems/needs.js; travel
// machines: machines/; the rocket's sections: features/rocket.js) and the workshop's panel shows.
import { ITEM } from './items.js';

const list = new Map();
/**
 * Add something that can be made:
 *   { id, name, says, sort: 'part' | 'tool' | 'food' | 'station' | 'machine' | 'rocket',
 *     at: which station it is made at ('hand' for none; ids as in features/workshop.js: 'fire', 'bench', 'furnace', 'machineshop', 'still', 'lab', 'splitter'),
 *     cost: { item id: how many } (systems/items.js),
 *     burns: how much fire one making takes, where the cost has no coal of its own (a piece of wood gives 1, a piece of coal COAL_HEAT: see costOf),
 *     hours: how long it takes by the game's clock (0: at once),
 *     gives: { item id: how many }, or for what is no item: made(station) — called when it is done (a tool, a meal: when you fetch it; false says there was no room for it),
 *     place: a kind of thing to set down in the world instead (systems/build.js puts these in the list),
 *     hidden: () => true while it is not to be shown yet, blocked: () => why it cannot be made now, or null }
 */
export function recipe(def) { list.set(def.id, Object.assign({ says: '', at: 'hand', hours: 0, hidden: () => false, blocked: () => null }, def)); return def; }
export const recipeOf = (id) => list.get(id) || null;
/** All of them, or those made at a station. */
export const recipes = (at) => [...list.values()].filter((r) => at === undefined || r.at === at);

// ───────────── the parts ─────────────
// One trip brings enough for a whole piece of work, so everything is made by the armful: a making gives one or two, and a
// job is as many makings as you like. The hours are the game's (an hour is 50 seconds of play); a station works on while you
// are away. What needs a hot fire and has no coal in it burns wood or coal besides.
/** How much fire a piece of coal gives; a piece of wood gives 1. */
export const COAL_HEAT = 4;
const part = (id, at, cost, n, hours, says, more) => recipe(Object.assign({ id, name: ITEM[id].name, says, sort: 'part', at, cost, hours, gives: { [id]: n } }, more));
part('plank', 'bench', { wood: 1 }, 2, 0, 'Sawn wood, for all that is built.');
part('rope', 'hand', { flax: 2 }, 1, 0, 'Twisted from flax. Ties a thing together, and holds a sail.');
part('cloth', 'bench', { flax: 3 }, 1, 0.5, 'Woven from flax: for sails, for a balloon, for warm clothes.');
part('gear', 'bench', { steel: 1 }, 2, 0.5, 'Toothed wheels, for whatever turns.');
part('wire', 'bench', { copperbar: 1 }, 4, 0.5, 'Copper drawn thin. It carries the power.');
part('brick', 'furnace', { clay: 2 }, 2, 1, 'Fired clay, for what must stand heat.', { burns: 1 });
part('steel', 'furnace', { iron: 2, coal: 1 }, 2, 1, 'Iron ore and coal, melted together. Every machine begins with it.');
part('copperbar', 'furnace', { copper: 2 }, 1, 1, 'Smelted from the green ore.', { burns: 1 });
part('glass', 'furnace', { sand: 2 }, 2, 1, 'Melted from the white sand of the deserts.', { burns: 1 });
part('aluminium', 'furnace', { bauxite: 2, coal: 1 }, 1, 2, 'Light as wood and as strong as you need: for all that flies.');
part('titaniumbar', 'furnace', { titanium: 2, coal: 2 }, 1, 3, 'Stands the heat of a rocket, and of flying faster than sound.');
part('seal', 'still', { rubber: 2, sulphur: 1 }, 2, 1, 'Rubber cooked with sulphur. Keeps the air in and the water out.');
part('fuel', 'still', { oil: 2 }, 2, 1, 'Boiled out of oil. Engines run on it.');
part('circuit', 'lab', { crystal: 2, wire: 2, glass: 1 }, 1, 2, 'Crystal and wire under glass: a thing that can count.');
part('engine', 'machineshop', { steel: 8, gear: 4, copperbar: 2 }, 1, 6, 'It turns fuel into going.');
part('jetengine', 'machineshop', { titaniumbar: 8, engine: 1, wire: 4 }, 1, 12, 'For the sky. Louder than anything you have made.');
recipe({ id: 'split', name: 'Hydrogen and oxygen', says: 'The two halves of water, taken from clean ice by power. The rocket burns the one in the other.', sort: 'part', at: 'splitter', cost: { ice: 2 }, hours: 2, gives: { hydrogen: 2, oxygen: 1 }, power: true });

/** What `n` makings cost, the fire they need with it: wood as far as `wood` pieces are to be had, coal for the rest. */
export function costOf(r, n = 1, wood = Infinity) {
  const c = Object.fromEntries(Object.entries(r.cost).map(([id, k]) => [id, k * n])); if (!r.burns) return c;
  const heat = r.burns * n, w = Math.min(heat, Math.max(0, wood - (c.wood || 0))), coal = Math.ceil((heat - w) / COAL_HEAT);
  if (w) c.wood = (c.wood || 0) + w; if (coal) c.coal = (c.coal || 0) + coal;
  return c;
}
/** The recipe an item comes from, or null for what the land gives. */
export const madeBy = (id) => [...list.values()].find((r) => r.gives && r.gives[id]) || null;
/** What is missing, maker by maker: `{ by: [{ r (the recipe), ids (what of it), n (how many makings), cost, hours (at one station) }], raw: [ids the land gives] }`. */
export function makersOf(short) {
  const by = new Map(), raw = [];
  for (const id in short) { const r = madeBy(id); if (!r) { raw.push(id); continue; } const q = by.get(r) || { r, ids: [], n: 0 }; q.ids.push(id); q.n = Math.max(q.n, Math.ceil(short[id] / r.gives[id])); by.set(r, q); }
  return { by: [...by.values()].map((q) => ({ ...q, cost: costOf(q.r, q.n), hours: q.n * q.r.hours })), raw };
}
/** What a cost comes to in goods from the land alone: `{ raw: { id: how many }, hours, at: { station: its share of the hours } }` (whole makings only, as they are made; the hours if one station of each kind did it all, one thing after another). `own`: what there is already, in whatever form: that is taken first. */
export function rawOf(cost, own = {}) {
  const need = Object.assign({}, cost), raw = {}, spare = Object.assign({}, own), at = {}; let hours = 0;
  for (let guard = 0; guard < 500; guard++) {
    // (what other things still wanted are made from is reckoned last, so that its makings are counted together)
    const ids = Object.keys(need).filter((id) => need[id] > 0); if (!ids.length) break;
    const uses = (a, b, deep = 0) => { const r = madeBy(a); return !!r && deep < 9 && Object.keys(costOf(r)).some((q) => q === b || uses(q, b, deep + 1)); };
    const id = ids.find((q) => !ids.some((o) => o !== q && uses(o, q))) || ids[0], r = madeBy(id), n = need[id]; delete need[id];
    const from = Math.min(n, spare[id] || 0); spare[id] = (spare[id] || 0) - from; if (n === from) continue;
    if (!r) { raw[id] = (raw[id] || 0) + n - from; continue; }
    const times = Math.ceil((n - from) / r.gives[id]); hours += times * r.hours; at[r.at] = (at[r.at] || 0) + times * r.hours;
    for (const q in r.gives) spare[q] = (spare[q] || 0) + r.gives[q] * times - (q === id ? n - from : 0);
    const c = costOf(r, times); for (const q in c) { const take = Math.min(c[q], spare[q] || 0); if (take) spare[q] -= take; if (c[q] > take) need[q] = (need[q] || 0) + c[q] - take; }
  }
  return { raw, hours, at };
}
