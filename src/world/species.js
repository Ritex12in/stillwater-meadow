// What kind of tree stands where. By this rule the trees near you are grown one by one (world/wilds.js), and by it the land's workers write into each tile what its woods are made of
// (world/tilefill.js), so that whoever draws the woods from the air (world/skywoods.js) sets firs where firs stand. It touches neither the page nor the screen.
import { smooth, clamp } from '../core/math.js';
import { field, noise4, lot } from '../core/fold.js';
import { height, woodAt, riverNear, lakeT, heartAt, shrineSiteAt, hotLand, frostless } from '../core/shape.js';
import { biomesAt } from '../core/biome.js';

/**
 * What a wild tree is, by its place, not by chance (the owner, 2026-12-03: "currently there is no good logic about
 * distribution of tree, most of the time i feel like they are just randomly distributed"). Each kind has a fit to
 * what is about it, things you can see as you walk:
 *   - water near: willows and maples, birches; no pines;
 *   - a ridge or a hollow (the ground against the ground 30 m about): pines on the ridges, maples in the hollows;
 *   - the face: pines on the north faces, oaks on the south;
 *   - the wood's edge or its depth (woodAt): birches and the light "normal" trees at the edges and in the open,
 *     the common trees and maples inside, an oak standing alone in the open;
 *   - the height and the cold (pines, and the slim pines higher), the heath's dry (birches, light trees), the lush;
 *   - the biome at the tree: willows in the swamp, giants deep in the enchanted wood and wisteria at its edges,
 *     acacias and baobabs in the desert (not in one with a hard winter), dead trees in the volcanic country; bamboo in lush country;
 *   - in hot country (core/shape.js hotLand) no pines, birches or maples; and where that is dry, in the savanna,
 *     flat-crowned acacias, with a baobab now and then, mostly one that stands alone;
 *   - about a heart or a shrine, Japanese maples (low and by water) and cloud pines (on the rises).
 * And each kind its own broad patches (`standOf`, some 150 m across): where two kinds fit alike, the patches say
 * which, so a wood is in stands of one kind with mixed edges, not a scatter. The best fit times its patch wins
 * (a little jitter, so the edges between stands mingle).
 */
const STANDS = Array.from({ length: 17 }, (_, k) => field(0.0065, 100 + k)), BAMBOO = field(0.0065, 99);
const standOf = (k, x, z) => noise4(STANDS[k], x, z);
/** What is about a spot, for the rule; `base` holds what is known of it already. */
export function envAt(x, z, h, cold, north, base) {
  const wood = woodAt(x, z), deep = smooth(0.35, 0.85, wood), open = 1 - smooth(0.15, 0.45, wood);
  const around = (height(x + 30, z) + height(x - 30, z) + height(x, z + 30) + height(x, z - 30)) / 4, ridge = clamp((h - around) / 8, -1, 1);
  const rv = riverNear(x, z), river = rv ? smooth(rv.w / 2 + 30, rv.w / 2 + 4, rv.d) : 0, water = Math.max(smooth(1.9, 1.3, lakeT(x, z)), river);
  return Object.assign(base, { deep, open, ridge, north, water, B: biomesAt(x, z, h, cold) });
}
/** The kinds, by number: a tile holds the number (world/tilefill.js). */
export const FAM_KEYS = ['pine', 'slimpine', 'common', 'maple', 'birch', 'normal', 'oak', 'willow', 'giant', 'wisteria', 'bamboo', 'acacia', 'baobab', 'deadtree', 'japanesemaple', 'cloudpine'];
/** Every kind there is: for where nobody can look which models are there (the land's worker). */
export const ALL_KINDS = { Oak_1: 1, PineTree_1: 1, MapleTree_1: 1, BirchTree_1: 1, NormalTree_1: 1, GiantTree_1: 1 };
/** The kind of a tree at a spot: a number in FAM_KEYS. `m`: the models there are. */
export function speciesAt(x, z, e, m) {
  const { h, cold, dry, lush, snow, grove, nearLine, B, deep, open, ridge, north, water } = e;
  const mild = (1 - cold * 0.9) * (1 - snow), up = Math.max(0, ridge), down = Math.max(0, -ridge), N = Math.max(0, north), S = Math.max(0, -north);
  const hot = hotLand(x, z, cold), frost = 1 - hot, savanna = hot * dry, thorn = B.desert > 0 ? B.desert * frostless(x, z, cold) : 0;
  const sacred = grove < 0.7 && m.Oak_1 && (heartAt(x, z, 30) || shrineSiteAt(x, z, 55)) ? 1 : 0;
  const fit = {
    pine: (0.62 + cold * 1.2 + up * 0.6 + N * 0.35 + smooth(25, 70, h) * 0.5 + nearLine * 2 + dry * 0.25 - water * 0.5 - lush * 0.15 - (e.bank ? 1.5 : 0)) * frost,
    slimpine: m.PineTree_1 ? (0.48 + cold * 1.0 + smooth(40, 100, h) * 0.7 + nearLine * 1.5 + N * 0.3 + deep * 0.2 - (e.bank ? 1.5 : 0)) * frost : 0, // (a tree added on a bank is no pine: growSquare)
    common: (0.5 + lush * 0.25 + deep * 0.2) * mild,
    maple: m.MapleTree_1 ? (0.35 + down * 0.7 + water * 0.35 + deep * 0.2 - dry * 0.4) * mild * frost : 0,
    birch: m.BirchTree_1 ? (0.1 + (1 - deep) * 0.5 + open * 0.3 + dry * 0.6 + water * 0.25 + cold * 0.3) * (1 - snow * 0.85) * frost : 0,
    normal: m.NormalTree_1 ? (0.25 + dry * 0.55 + open * 0.2) * mild * (1 - savanna * 0.7) : 0,
    oak: m.Oak_1 ? (0.05 + open * 0.95 + S * 0.35 + up * 0.15 - water * 0.3 - dry * 0.3 + (e.lone ? 2.5 : 0)) * mild * (1 - lush * 0.3) * (1 - savanna) : 0, // (a lone tree in the open is an oak, mostly)
    willow: m.GiantTree_1 ? (water * 1.5 + B.swamp * 1.4) * mild : 0,
    giant: m.GiantTree_1 ? B.enchanted * 1.5 * (0.3 + deep) : 0,
    wisteria: m.Oak_1 ? B.enchanted * (0.7 + (1 - deep) * 0.6) : 0,
    bamboo: m.Oak_1 && lush > 0.6 && noise4(BAMBOO, x, z) > 0.63 ? 2.5 * mild : 0, // (stands of it, sharp-edged, here and there in lush country)
    acacia: m.Oak_1 ? Math.max(thorn * 2.2, savanna * (1.5 + open * 0.5)) : 0,
    baobab: m.Oak_1 ? Math.max(thorn * 1.3, savanna * (1.15 + open * 0.3 + (e.lone ? 2 : 0))) : 0,
    deadtree: m.Oak_1 ? B.volcanic * 3 : 0,
    japanesemaple: sacred * (1.1 + water * 0.5 + down * 0.4),
    cloudpine: sacred * (0.9 + up * 0.8 + N * 0.2),
  };
  let best = 2, bs = -1; // (common)
  FAM_KEYS.forEach((f, k) => {
    const v = fit[f]; if (!(v > 0)) return;
    const sc = v * (0.15 + 1.7 * standOf(k + 1, x, z)) + lot(x, z, 3, k * 7, -k * 5) * 0.12;
    if (sc > bs) { bs = sc; best = k; }
  });
  return best;
}
export const PINE_KINDS = new Set(['pine', 'slimpine', 'cloudpine']);
