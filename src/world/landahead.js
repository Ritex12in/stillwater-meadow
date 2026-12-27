// The land ahead of you, got ready by a helper beside the page (core/beside.worker.js) while the picture goes on. As the world comes up it finds out where you begin and
// makes the ground about there. Later the page hands it one or two tiles of ground at a time, the ones wanted most (world/terrain.js). With each it gives back all that was
// found out about that land, so that nothing the page asks about it later (where a trail runs, whether a river is near) has to be found again. Where there can be no helper,
// or it fails, the page does it all itself as it always did.
import { PLANET, onCross, onRebase, standing, folds } from '../core/fold.js';
import { WORLD, SETTLEMENTS, adoptLand } from '../core/shape.js';
import { early, helper } from '../core/beside.js';
import { worldSeedText, WORLD_GEN, lastSpot } from '../systems/save.js';
import { query } from '../core/env.js';
import { beginAt } from './begin.js';

let h = null, ready = false, failed = false, n = 0, spent = 0, done = 0, worst = 0, taken = 0, quiet = false, begun = false, begin = null, over = false;
const passed = [], asked = new Map(), found = [], first = new Map(), waiting = []; let due = new Set(); // (begin: where the helper began; first: the tiles of the first ground it has made, due: those still to come, over: no more of them are wanted)
// (it must fold its sheet as the page does: every crossing is passed on, in order. core/fold.js. If the page goes anywhere before it has asked where you begin, another is taken on later)
const tell = (at) => { if (quiet) return; if (h && !begun) { astray(); failed = false; } passed.push(at); if (h) h.say({ cross: at }); };
onCross(() => { const q = standing(); tell([q.x, q.z]); if (!begun) learn(); });
onRebase(() => tell(null)); // (laid anew)

/** What was found out about the land is taken in: unless you have passed into another square of the sheet since, for it may lie elsewhere now. (As the world comes up the helper is there before the page: then it waits until the page has come as far.) */
function learn(m) { if (m) found.push(m); for (const q of found.splice(0)) if (q.folds === folds) { taken += q.found.length; adoptLand(q.found); } else if (!begun) found.push(q); }
let trailsTo = null, findsTo = null; // (who waits for the trails of a piece of the map; and for the finds of a far country)
const news = () => waiting.splice(0).forEach((fn) => fn()), count = (ms) => { done++; spent += ms; worst = Math.max(worst, ms); };
function lose() { h = null; failed = true; ready = false; due.clear(); const left = [...asked.values()]; asked.clear(); left.forEach((fn) => fn(null)); if (trailsTo) { const fn = trailsTo; trailsTo = null; fn(null); } if (findsTo) { const fn = findsTo; findsTo = null; fn(null); } news(); }
/** It has folded its sheet another way than the page: nothing it made will fit. */
function astray() { h.end(); first.clear(); found.length = 0; }
function listen(to) {
  h = early.land = to; to.whenGone(lose);
  to.hear('ready', (m) => { ready = true; due = new Set(m.due); begin = m; learn(m); if (over) dropFirst(); news(); });
  to.hear('look', learn);
  to.hear('laid', (m) => { const q = m.laid; learn(m); due.delete(q.key); if (!over) first.set(q.key, q); q.folds = m.folds; count(q.ms); news(); });
  to.hear('trails', (m) => { learn(m); const fn = trailsTo; trailsTo = null; if (fn) fn(m.trails); });
  to.hear('sought', (m) => { learn(m); const fn = findsTo; findsTo = null; if (fn) fn(m.sought.list); });
  to.hear('tile', (m) => { const q = m.tile, fn = asked.get(q.n); learn(m); asked.delete(q.n); count(q.ms); if (fn) fn(q); news(); });
}
if (early.land) listen(early.land); // (it is at work already: boot.js)
/** Set a helper going, if there is none yet. It takes a second or two till it is of use. (`?landhere`: none, for comparing.) */
export function startLandWorker() {
  begun = true; if (h || failed || SETTLEMENTS || query.has('landhere')) return;
  const to = helper(); if (!to) { failed = true; return; } listen(to);
  to.say({ begin: { planet: PLANET, seed: WORLD.seed, seedText: worldSeedText, gen: WORLD_GEN, passed: passed.slice() } });
}
export const landWorkerReady = () => ready;

// ───────────── as the world comes up ─────────────
/** Where you begin (world/begin.js). If a helper is at it, it is heard first, and the plane is folded here as it did. */
export async function beginHere() {
  while (h && !ready) await landNews();
  learn(); quiet = !!h; const at = beginAt(lastSpot(), begin && begin.known); quiet = false; begun = true;
  if (h && begin.folds !== folds) astray();
  learn(); return { x: at.x, z: at.z };
}
/** One of the first tiles, if the helper has made it (by its name: world/tilefill.js keyOf): `{ part, lo, hi, drop }`. It is the caller's from then on. */
export function takeFirst(key) { const q = first.get(key); first.delete(key); return q && q.folds === folds ? q : null; }
export const hasFirst = (key) => first.has(key);
/** Is it still to come? */
export const firstDue = (key) => begun && due.has(key);
/** The page makes this one itself, or it is not wanted any more. */
export function mine(key) { if (due.delete(key) && h) h.say({ mine: key }); }
export function dropFirst() { over = true; first.clear(); [...due].forEach(mine); }
/** They are of use only if they were made for the same ground: with its pictures or without (core/assets.js). */
export function fitFirst(textured) { if (begin && begin.textured !== textured) dropFirst(); }
/** Has the page been told what the land there is like? (The helper finds that out with its first tile. Until then the page would have to find it out as well.) */
export const landLearnt = () => done > 0;
/** Wait until something more has come from the helper. */
export const landNews = () => new Promise((fn) => { if (h) waiting.push(fn); else fn(); });

// ───────────── later ─────────────
/** How many tiles it has in hand. */
export const inHand = () => asked.size;
/** Have a tile made (`trackless`: world/tilefill.js): its arrays go to the helper and come back filled, `fn({ part, lo, hi, drop })`; `fn(null)` if it failed. */
export function askTile(lv, ix, iz, part, trackless, fn) { const k = ++n; asked.set(k, fn); h.say({ tile: { n: k, lv, ix, iz, part, trackless } }, Object.values(part).filter(Boolean).map((a) => a.buffer)); }
/** Have the land about a spot found out: you will be there in a moment (set down by a machine: systems/ride.js), and what the page asks there then is known. */
export function lookAhead(x, z) { if (ready) h.say({ look: [x, z] }); }
/** Have the trails of a piece of the map found (`q`: world/trailsketch.js): `fn(pts)`, or `fn(null)` if it failed. One piece at a time, and none while the ground about you is still being made: false if it cannot be asked now. */
export function askTrails(q, fn) { if (!ready || trailsTo || asked.size) return false; trailsTo = fn; h.say({ trails: q }); return true; }
/** Have the veins of a good about a place on the ball looked for (world/veinseek.js): `fn(list)`, or `fn(null)` if it failed. One such question at a time, and none while the ground about you is still being made: false if it cannot be asked now. */
export function askFinds(key, { face, a, b }, fn) { if (!ready || findsTo || asked.size) return false; findsTo = fn; h.say({ seek: { of: key, key, face, a, b } }); return true; }
/** For tests: how it does. */
export const landWorkerView = () => ({ ready, failed, inHand: asked.size, tiles: done, msEach: done ? +(spent / done).toFixed(1) : 0, worst: +worst.toFixed(0), adopted: taken, first: first.size, due: due.size });
