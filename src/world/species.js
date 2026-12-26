// What kind of tree stands where (where the woods are, core/shape.js weaveAt says). By these rules the trees near you are grown one by one (world/stands.js, world/wilds.js), and by them the land's workers write
// into each tile how thickly it is wooded and what its woods are made of (world/tilefill.js), so that whoever draws the woods from the air (world/skywoods.js) sets firs where firs stand,
// and a wood seen from an aeroplane is the wood you land in. It touches neither the page nor the screen.
import { smooth } from '../core/math.js';
import { field, noise1, noise4 } from '../core/fold.js';
import { HOME, heartAt, shrineSiteAt, hotLand, frostless } from '../core/shape.js';

/** The light in the woods of a place: how deep they are (`deep`, for the kinds that bear shade) and how open (for those that want light), by the land's great woods (core/shape.js woodAt). */
export const deepOf = (wood) => 0.4 + 0.6 * smooth(0.35, 0.85, wood), openOf = (wood) => 0.45 * (1 - smooth(0.15, 0.45, wood));

const ROWS = field(0.02, 143);
/**
 * How much a spot lies in a row of trees by the water (0..1): 3 to 11 m from a river's bank (`rv`: core/shape.js riverNear) or beyond a lake's sand (`lake`, and `lt`, how many of its radii out), in
 * runs of some fifty metres with breaks between them. None in the home valley: its lake is set as it is.
 */
export function rowAt(x, z, rv, lake, lt) {
  let row = 0;
  if (rv) { const d = rv.d - rv.w / 2; row = smooth(2.4, 3.6, d) * smooth(13, 8.5, d); }
  if (lake && lt > 1.2) { const d = Math.hypot(x - lake.x, z - lake.z) * (1 - 1.22 / lt); row = Math.max(row, smooth(-0.2, 0.8, d) * smooth(10, 6.5, d)); }
  return row < 0.01 ? 0 : row * smooth(0.42, 0.55, noise1(ROWS, x, z)) * smooth(180, 260, Math.hypot(x - HOME.x, z - HOME.z));
}

/**
 * What a wild tree is, by its place, not by chance (the owner, 2026-12-03: "currently there is no good logic about
 * distribution of tree, most of the time i feel like they are just randomly distributed"). Each kind has a fit to
 * what is about it, things you can see as you walk:
 *   - water near: willows and maples, birches; no pines;
 *   - a ridge or a hollow (the ground against the ground 30 m about): pines on the ridges, maples in the hollows;
 *   - the face: pines on the north faces, oaks on the south;
 *   - the wood's edge or its depth: birches and the light "normal" trees at the edges and in the open,
 *     the common trees and maples inside, an oak standing alone in the open;
 *   - the height and the cold (pines, and the slim pines higher), the heath's dry (birches, light trees), the lush;
 *   - the biome at the tree: willows in the swamp, giants deep in the enchanted wood and wisteria at its edges,
 *     acacias and baobabs in the desert (not in one with a hard winter), dead trees in the volcanic country; bamboo in lush country;
 *   - in hot country (core/shape.js hotLand) no pines, birches or maples; and where that is dry, in the savanna,
 *     flat-crowned acacias, with a baobab now and then, mostly one that stands alone;
 *   - about a heart or a shrine, Japanese maples (low and by water) and cloud pines (on the rises).
 * And each kind its own broad patches (STANDS, some 150 m across): where two kinds fit alike, the patches say
 * which, so a wood is in stands of one kind. The best fit times its patch wins.
 */
const STANDS = Array.from({ length: 17 }, (_, k) => field(0.0065, 100 + k)), BAMBOO = field(0.0065, 99);
/** The kinds, by number: a tile holds the number (world/tilefill.js). */
export const FAM_KEYS = ['pine', 'slimpine', 'common', 'maple', 'birch', 'normal', 'oak', 'willow', 'giant', 'wisteria', 'bamboo', 'acacia', 'baobab', 'deadtree', 'japanesemaple', 'cloudpine'];
/** Every kind there is: for where nobody can look which models are there (the land's worker). */
export const ALL_KINDS = { Oak_1: 1, PineTree_1: 1, MapleTree_1: 1, BirchTree_1: 1, NormalTree_1: 1, GiantTree_1: 1 };
export const PINE_KINDS = new Set(['pine', 'slimpine', 'cloudpine']);
/** A kind's patches: only the two coarsest layers of its noise count here (150 and 75 m), so that a stand is a stand, not a stand with crumbs; the finest makes its border crooked (world/stands.js kindBy). */
const patchOf = (k, x, z) => 0.15 + 1.7 * (0.667 * noise1(STANDS[k + 1], x, z, 0) + 0.333 * noise1(STANDS[k + 1], x, z, 1));
export const crooked = (k, x, z) => noise1(STANDS[k + 1], x, z, 3) - 0.5;

const KINDS = FAM_KEYS.length, fit = new Float64Array(KINDS), patch = new Float64Array(KINDS), lie = {};
/** What a place is like for trees, whichever of its trees is asked about: `e` = { h, cold, dry, lush, snow, grove, nearLine, B, ridge, north }. */
function layOf(x, z, e, m) {
  const { cold, dry, snow, grove, ridge, north, B } = e, q = lie;
  q.mild = (1 - cold * 0.9) * (1 - snow); q.up = Math.max(0, ridge); q.down = Math.max(0, -ridge); q.N = Math.max(0, north); q.S = Math.max(0, -north);
  const hot = hotLand(x, z, cold); q.frost = 1 - hot; q.savanna = hot * dry; q.thorn = B.desert > 0 ? B.desert * frostless(x, z, cold) : 0;
  q.sacred = grove < 0.7 && m.Oak_1 && (heartAt(x, z, 30) || shrineSiteAt(x, z, 55)) ? 1 : 0;
  q.cane = m.Oak_1 && e.lush > 0.6 && noise4(BAMBOO, x, z) > 0.63 ? 2.5 * q.mild : 0; // (stands of it, sharp-edged, here and there in lush country)
  patch.fill(-1);
}
/** How well each kind would do there: deep in a wood or in the light, by the water, alone in the open, on a bank (no pine there). Into `fit`. */
function fitsOf(e, m, deep, open, water, lone, bank) {
  const { h, cold, dry, lush, snow, nearLine, B } = e, { mild, up, down, N, S, frost, savanna, thorn, sacred, cane } = lie;
  fit[0] = (0.62 + cold * 1.2 + up * 0.6 + N * 0.35 + smooth(25, 70, h) * 0.5 + nearLine * 2 + dry * 0.25 - water * 0.5 - lush * 0.15 - (bank ? 1.5 : 0)) * frost; // pine
  fit[1] = m.PineTree_1 ? (0.48 + cold * 1.0 + smooth(40, 100, h) * 0.7 + nearLine * 1.5 + N * 0.3 + deep * 0.2 - (bank ? 1.5 : 0)) * frost : 0; // slim pine
  fit[2] = (0.5 + lush * 0.25 + deep * 0.2) * mild; // common
  fit[3] = m.MapleTree_1 ? (0.35 + down * 0.7 + water * 0.35 + deep * 0.2 - dry * 0.4) * mild * frost : 0; // maple
  fit[4] = m.BirchTree_1 ? (0.1 + (1 - deep) * 0.5 + open * 0.3 + dry * 0.6 + water * 0.25 + cold * 0.3) * (1 - snow * 0.85) * frost : 0; // birch
  fit[5] = m.NormalTree_1 ? (0.25 + dry * 0.55 + open * 0.2) * mild * (1 - savanna * 0.7) : 0; // normal
  fit[6] = m.Oak_1 ? (0.05 + open * 0.95 + S * 0.35 + up * 0.15 - water * 0.3 - dry * 0.3 + (lone ? 2.5 : 0)) * mild * (1 - lush * 0.3) * (1 - savanna) : 0; // oak (a lone tree in the open is one, mostly)
  fit[7] = m.GiantTree_1 ? (water * 1.5 + B.swamp * 1.4) * mild : 0; // willow
  fit[8] = m.GiantTree_1 ? B.enchanted * 1.5 * (0.3 + deep) : 0; // giant
  fit[9] = m.Oak_1 ? B.enchanted * (0.7 + (1 - deep) * 0.6) : 0; // wisteria
  fit[10] = cane; // bamboo
  fit[11] = m.Oak_1 ? Math.max(thorn * 2.2, savanna * (1.5 + open * 0.5)) : 0; // acacia
  fit[12] = m.Oak_1 ? Math.max(thorn * 1.3, savanna * (1.15 + open * 0.3 + (lone ? 2 : 0))) : 0; // baobab
  fit[13] = m.Oak_1 ? B.volcanic * 3 : 0; // dead tree
  fit[14] = sacred * (1.1 + water * 0.5 + down * 0.4); // japanese maple
  fit[15] = sacred * (0.9 + up * 0.8 + N * 0.2); // cloud pine
}
const top = { best: 2, score: -1, second: -1, next: -1 };
/** The kind that does best, and the second best. */
function ranked(x, z) {
  top.best = 2; top.score = -1; top.second = -1; top.next = -1;
  for (let k = 0; k < KINDS; k++) {
    if (!(fit[k] > 0)) continue;
    if (patch[k] < 0) patch[k] = patchOf(k, x, z);
    const v = fit[k] * patch[k];
    if (v > top.score) { top.second = top.best; top.next = top.score; top.best = k; top.score = v; } else if (v > top.next) { top.second = k; top.next = v; }
  }
  return top;
}
/**
 * The kinds of the trees about a spot, as numbers in FAM_KEYS (`e`: { h, cold, dry, lush, snow, grove, nearLine, B, deep, open, ridge, north, water }; `m`: the models there are): `main` leads in the woods there; `mate` is its companion, in clumps among it (the same as `main` where nothing else does
 * nearly as well); `edge` grows where the light comes in, at a wood's edge and in its gaps; `lone` stands by itself in the open; `bank` by running water and on a shore.
 */
export function kindsAt(x, z, e, m) {
  layOf(x, z, e, m);
  fitsOf(e, m, e.deep, e.open, e.water, false, false); const r = ranked(x, z), main = r.best, mate = r.next > 0.55 * r.score ? r.second : main;
  fitsOf(e, m, 0.1, 0.6, e.water, false, false); const edge = ranked(x, z).best;
  fitsOf(e, m, 0, 1, e.water, true, false); const lone = ranked(x, z).best;
  fitsOf(e, m, 0.2, 0.3, 1, false, true); const bank = ranked(x, z).best;
  return { main, mate, edge, lone, bank };
}
