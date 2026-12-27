// Everything that is gathered or made (docs/around-the-world.md, sections 3 to 5): what lies in the land, the parts made
// from it, and food. One table, so that whatever costs something (a tool, a machine, a section of the rocket) can say so
// with ids alone: `{ plank: 4, rope: 1 }`. In the backpack all of these are of the type 'item', twenty to a slot, their
// id as the key (systems/pack.js). Tools are of the type 'tool', one to a slot, and can be held.
import { itemKind, count, addMany, takeMany, roomLeft } from './pack.js';

/** How many go in one slot. */
export const STACK = 20;
/** id -> { name, sort ('raw' from the land, 'made', 'food'), says (a line about it), tint (its colour), food / water (how much of a day's need one meets: systems/needs.js), one / many (what one of it, or several, is called where that is not its name) } */
export const ITEM = {
  // from the land (core/goods.js says where each lies)
  wood: { name: 'Wood', sort: 'raw', tint: '#a9743f', says: 'From trees. Burns well, and makes planks.' },
  stone: { name: 'Stone', sort: 'raw', tint: '#8f8c84', says: 'From boulders anywhere; and with a pick from any bare, steep rock, as much as you like.' },
  clay: { name: 'Clay', sort: 'raw', tint: '#b8704a', says: 'From the banks of lakes and rivers. Fired, it makes bricks.' },
  iron: { name: 'Iron ore', sort: 'raw', tint: '#a4553a', says: 'From the old, flat middles of continents.' },
  coal: { name: 'Coal', sort: 'raw', tint: '#2c2a2e', says: 'From lowlands that were once swamp. The hottest fire there is.' },
  oil: { name: 'Oil', sort: 'raw', tint: '#2a2118', says: 'Seeps up in lowlands that were once swamp.' },
  copper: { name: 'Copper ore', sort: 'raw', tint: '#3f9a7a', says: 'From young mountains and volcanoes.' },
  titanium: { name: 'Titanium ore', sort: 'raw', tint: '#5d6470', says: 'From young mountains and volcanoes, high up.' },
  sulphur: { name: 'Sulphur', sort: 'raw', tint: '#e3cf3c', says: 'From volcanoes.' },
  obsidian: { name: 'Black glass', sort: 'raw', tint: '#1f1a26', says: 'Obsidian, from volcanoes. No fire can hurt it.' },
  sand: { name: 'Glass sand', sort: 'raw', tint: '#e8cf9a', says: 'From the deserts. Melted, it makes glass.' },
  rubber: { name: 'Rubber', sort: 'raw', tint: '#efe9dc', says: 'The sap of trees of the rainforest.' },
  bauxite: { name: 'Aluminium ore', sort: 'raw', tint: '#c06a3a', says: 'Red earth of the rainforest. Aluminium is made from it.' },
  grain: { name: 'Grain', sort: 'raw', tint: '#e0b84e', says: 'From grassland and mild lands. For bread, or to sow.' },
  flax: { name: 'Flax', sort: 'raw', tint: '#8fae6a', says: 'From grassland and mild lands. For rope and cloth, or to sow.' },
  ice: { name: 'Clean ice', sort: 'raw', tint: '#cfeefc', says: 'From the ice of the poles. Split, it makes hydrogen and oxygen.' },
  crystal: { name: 'Crystal', many: 'crystals', sort: 'raw', tint: '#b9a2f2', says: 'From deep caves in the mountains.' },
  // made
  plank: { name: 'Planks', one: 'plank', sort: 'made', tint: '#c8955a' },
  brick: { name: 'Bricks', one: 'brick', sort: 'made', tint: '#b45a3c' },
  rope: { name: 'Rope', many: 'ropes', sort: 'made', tint: '#d6c08a' },
  cloth: { name: 'Cloth', sort: 'made', tint: '#efe6d2' },
  steel: { name: 'Steel', sort: 'made', tint: '#9aa4ae' },
  copperbar: { name: 'Copper', sort: 'made', tint: '#d07a45' },
  titaniumbar: { name: 'Titanium', sort: 'made', tint: '#c3c9d2' },
  aluminium: { name: 'Aluminium', sort: 'made', tint: '#dfe4e8' },
  glass: { name: 'Glass', sort: 'made', tint: '#c4ecec' },
  seal: { name: 'Rubber seals', one: 'rubber seal', sort: 'made', tint: '#3a3a3e' },
  gear: { name: 'Gears', one: 'gear', sort: 'made', tint: '#7d858c' },
  wire: { name: 'Wire', sort: 'made', tint: '#e08a4a' },
  circuit: { name: 'Circuits', one: 'circuit', sort: 'made', tint: '#3f9f6a' },
  engine: { name: 'Engine', many: 'engines', sort: 'made', tint: '#59616a' },
  jetengine: { name: 'Jet engine', many: 'jet engines', sort: 'made', tint: '#aab4c0' },
  fuel: { name: 'Fuel', sort: 'made', tint: '#d9662b', says: 'For engines.' },
  hydrogen: { name: 'Hydrogen', sort: 'made', tint: '#8fd0ff', says: 'For the rocket.' },
  oxygen: { name: 'Oxygen', sort: 'made', tint: '#ffb3a0', says: 'For the rocket, and to breathe on the way.' },
  // food (1 is what a day asks for)
  berries: { name: 'Berries', one: 'berry', sort: 'food', tint: '#8a3f7c', food: 0.08, water: 0.04 },
  bread: { name: 'Bread', one: 'loaf of bread', many: 'loaves of bread', sort: 'food', tint: '#c98a45', food: 0.4 },
  cooked: { name: 'Cooked fish', sort: 'food', tint: '#c8743c', food: 0.45, warm: 0.08 },
  soup: { name: 'Soup', one: 'bowl of soup', many: 'bowls of soup', sort: 'food', tint: '#d99a3e', food: 0.6, water: 0.3, warm: 0.2 },
  ration: { name: 'Travel food', one: 'pack of travel food', many: 'packs of travel food', sort: 'food', tint: '#9a7a4a', food: 0.5, says: 'Keeps for ever: for long ways, and for the rocket.' },
};
/**
 * Tools: one to a slot, and you hold one in your hand. They stand in costs and are given like any item, by their ids. `work`: what they are for (features/gather.js says what
 * each good wants), `grade`: 1 of stone, 2 of steel, twice as fast; what is hardest gives way to steel alone. Their recipes: features/gather.js.
 */
export const TOOL = {
  'axe-stone': { name: 'Stone axe', work: 'axe', grade: 1, says: 'Fells trees.' },
  'axe-steel': { name: 'Steel axe', work: 'axe', grade: 2, says: 'Fells trees, twice as fast as stone.' },
  'pick-stone': { name: 'Stone pick', work: 'pick', grade: 1, says: 'Breaks boulders, ore, coal, sulphur and ice, and stone off any bare, steep rock.' },
  'pick-steel': { name: 'Steel pick', work: 'pick', grade: 2, says: 'Breaks all a stone pick does, twice as fast, and titanium ore, black glass and crystal besides.' },
  'shovel-stone': { name: 'Stone shovel', work: 'shovel', grade: 1, says: 'Digs clay, sand and red earth, and scoops up oil.' },
  'shovel-steel': { name: 'Steel shovel', work: 'shovel', grade: 2, says: 'Digs clay, sand and red earth, and scoops up oil, twice as fast.' },
  'sickle-stone': { name: 'Stone sickle', work: 'sickle', grade: 1, says: 'Cuts grain and flax, and taps rubber trees.' },
  'sickle-steel': { name: 'Steel sickle', work: 'sickle', grade: 2, says: 'Cuts grain and flax, and taps rubber trees, twice as fast.' },
};
const typeOf = (id) => (TOOL[id] ? 'tool' : 'item');
let drawIcon = (id) => { const c = (ITEM[id] || {}).tint || '#999'; return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="${c}" stroke="rgba(0,0,0,0.35)"/></svg>`; };
/** The picture of an item or a tool (SVG text), and a way to give them better ones (ui/itemicons.js). */
export const iconOf = (id) => { const o = others.get(id); return o && o.icon ? o.icon() : drawIcon(id); };
export const setIcons = (fn) => { const plain = drawIcon; drawIcon = (id) => fn(id) || plain(id); };
itemKind('item', { max: STACK, holdable: (it) => it.key === 'grain' || it.key === 'flax', name: (it) => (ITEM[it.key] || { name: it.key }).name, icon: (it) => iconOf(it.key), detail: (it) => (ITEM[it.key] || {}).says || '' });
itemKind('tool', { max: 1, holdable: true, gear: true, name: (it) => (TOOL[it.key] || { name: it.key }).name, icon: (it) => iconOf(it.key), detail: (it) => (TOOL[it.key] || {}).says || '' });

const others = new Map();
/** What is no 'item' of the backpack can stand in a cost all the same (a fish, of whatever kind: features/meals.js): `{ name, icon(), have(), take(n): how many it took }`. */
export const countsAs = (id, def) => { others.set(id, def); };
/** How many you carry. */
export const have = (id) => (others.has(id) ? others.get(id).have() : count(typeOf(id), id));
/** Take up to `n` out of the backpack; gives how many there were. */
export const takeOf = (id, n = 1) => (others.has(id) ? others.get(id).take(n) : takeMany(typeOf(id), id, n));
/** What it is called. */
export const nameOf = (id) => (ITEM[id] || TOOL[id] || others.get(id) || { name: id }).name;
/** Put `n` in the backpack; gives how many there was room for. */
export const give = (id, n = 1) => addMany(typeOf(id), id, n);
/** How many more there is room for. */
export const room = (id) => roomLeft(typeOf(id), id);
/** Do you carry all that a cost asks for (`{ id: how many }`)? And what is still missing of it. */
export const canPay = (cost) => Object.entries(cost).every(([id, n]) => have(id) >= n);
export const missing = (cost) => Object.fromEntries(Object.entries(cost).map(([id, n]) => [id, n - have(id)]).filter(([, n]) => n > 0));
/** Take a cost out of the backpack: all of it, or nothing (false). */
export function pay(cost) { if (!canPay(cost)) return false; for (const id in cost) takeOf(id, cost[id]); return true; }
/** What several of it are called, or one: "engines", "plank"; and with the number: "2 engines", "1 plank", "3 loaves of bread". ("2 engine" and "1 planks" stood all over the workshop.) */
export const wordFor = (n, id) => { const it = ITEM[id] || {}; return (n === 1 ? it.one : it.many) || nameOf(id).toLowerCase(); };
export const amount = (n, id) => `${n} ${wordFor(n, id)}`;
/** A cost in words: "4 planks, 1 rope". */
export const costText = (cost) => Object.entries(cost).map(([id, n]) => amount(n, id)).join(', ');
