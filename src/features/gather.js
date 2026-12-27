// Gathering (docs/around-the-world.md, section 3): what stands and lies in the land becomes what is in your backpack, a stroke at a time. E at a tree, a boulder or a vein
// begins; it goes on by itself until you walk off, press E again, the thing is used up or the backpack is full, or, if you keep E pressed, until you let go. By hand a
// stroke gives 2, with a tool of stone 4, of steel 8; the tool that fits is taken in the hand by itself if you carry it, and Q takes the next one. What it looks and
// sounds like is in features/gatherlook.js, what has been taken in systems/taken.js, where the veins lie in world/veins.js.
import { hooks, world, pushOut } from '../core/state.js';
import { clamp, damp, turnTo, lerp, smooth } from '../core/math.js';
import { walkable, heightAt, slopeAt, groundAt, onDock, crossingAt, riverBank, coldAt, moistAt, snowCold, snowOf } from '../core/shape.js';
import { PLANET, spotOf, placeOfWay, travel, latLon } from '../core/fold.js';
import { goodSpots } from '../core/goods.js';
import { player, hero } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { registerAction, bindKey, moving, isAsked } from '../systems/actions.js';
import { say } from '../core/env.js';
import { store, saveSoon } from '../systems/save.js';
import { keep } from '../systems/kept.js';
import { dayNow } from '../systems/clock.js';
import { pace } from '../systems/needs.js';
import { packSlots, held, hold, onPack, take, addItem, removeItem, kindOf } from '../systems/pack.js';
import { ITEM, TOOL, give, room, nameOf, amount } from '../systems/items.js';
import { recipe } from '../systems/recipes.js';
import { onQualityChange } from '../systems/quality.js';
import { dust, placeRule, standsBy } from '../systems/build.js';
import { taken, leftOf, takeFrom, cut, growBack, woodIn, stoneIn, berriesIn } from '../systems/taken.js';
import { VEINS, VEIN_GOODS, VEIN_CELL, veinOf, veinsNear, nearestVein, doorOf } from '../world/veins.js';
import { updateVeins, setVeinsLow, struck, blocksOf, refreshVeins, veinsView, STAYS } from '../world/veinview.js';
import { takeables } from '../world/wilds.js';
import { curiosNear } from '../world/curios.js';
import { kerbNear } from '../world/trailstones.js';
import { aloft } from '../world/aloft.js';
import { fellFar } from '../world/farwoods.js';
import { toast, onPanel, TOOL_ICON } from '../ui/hud.js';
import { markOnMap } from '../ui/map.js';
import { registerCommand } from '../ui/console.js';
import { packActions, usesOf } from '../ui/backpack.js';
import { countryName } from './flowers.js';
import { chips, fall, handTool, moveLook, poseCarry, poseShow, poseStroke, rises, setBundles, setStumps, shiver, sound } from './gatherlook.js';

/** How many units a stroke gives: by hand, with a tool of stone, of steel. A stroke takes a second (more if you are hungry or tired), and strikes at HIT of it. */
const UNITS = [2, 4, 8], STROKE = 1, HIT = 0.54;
/**
 * How each good is taken. `work`: the tool for it (systems/items.js TOOL); `hard`: only steel does it; `high`: how high up it is struck (0 the ground .. 1 your chest); `chips`: what flies;
 * `sound`: features/gatherlook.js; `does`: what the prompt says.
 */
const HOW = {
  wood: { work: 'axe', high: 0, y: 0.85, sound: 'wood', chips: ['#e6c28c', '#cfa269', '#8f6640'], does: 'Fell the tree' },
  stone: { work: 'pick', high: 0.1, sound: 'stone', chips: ['#a5a199', '#8a867e', '#c3bfb6'], does: 'Break the boulder' },
  iron: { work: 'pick', high: 0.35, sound: 'ore', chips: ['#a4553a', '#7c4030', '#c98a5a', '#8a857f'], does: 'Mine iron ore' },
  coal: { work: 'pick', high: 0.45, sound: 'stone', chips: ['#2c2a2e', '#45434a', '#1d1c20'], does: 'Mine coal' },
  copper: { work: 'pick', high: 0.4, sound: 'ore', chips: ['#3f9a7a', '#7cc7a4', '#8a7a68'], does: 'Mine copper ore' },
  titanium: { work: 'pick', hard: true, high: 0.6, sound: 'metal', chips: ['#6b7686', '#a9b4c4', '#e8eaee'], does: 'Mine titanium ore' },
  sulphur: { work: 'pick', high: 0.15, sound: 'stone', chips: ['#e3cf3c', '#f4e88a', '#c9b12a'], does: 'Break off sulphur' },
  obsidian: { work: 'pick', hard: true, high: 0.35, sound: 'glass', chips: ['#1f1a26', '#4a3f66', '#8f7cc0'], does: 'Break off black glass' },
  ice: { work: 'pick', high: 0.45, sound: 'ice', chips: ['#cfeefc', '#ffffff', '#9fd4ee'], does: 'Cut clean ice' },
  crystal: { work: 'pick', hard: true, high: 0.25, sound: 'chime', chips: ['#b9a2f2', '#e0d4ff', '#8f72d8'], does: 'Break off crystal' },
  clay: { work: 'shovel', high: 0.1, sound: 'dig', chips: ['#b8704a', '#94563a', '#d08a62'], does: 'Dig clay' },
  sand: { work: 'shovel', high: 0.1, sound: 'sand', chips: ['#e8cf9a', '#f3e2ba', '#d9b676'], does: 'Dig glass sand', fine: true },
  bauxite: { work: 'shovel', high: 0.1, sound: 'dig', chips: ['#c06a3a', '#a4482a', '#f0d6b4'], does: 'Dig aluminium ore' },
  oil: { work: 'shovel', high: 0, sound: 'oil', chips: ['#2a2118', '#453a5a', '#1a1614'], does: 'Scoop up oil' },
  rubber: { work: 'sickle', high: 0.75, sound: 'tap', chips: ['#efe9dc', '#ffffff', '#c9b9a0'], does: 'Tap the rubber trees' },
  grain: { work: 'sickle', high: 0.1, sound: 'mow', chips: ['#e0b84e', '#f3d98a', '#c79a3a'], does: 'Cut grain', light: true },
  flax: { work: 'sickle', high: 0.1, sound: 'mow', chips: ['#8fae6a', '#7f9fe0', '#a9c07f'], does: 'Pull flax', light: true },
};
/** What a good is taken with: `{ work: which tool, hard: only one of steel does it }`; null for what is no good of the land. */
export const takenWith = (id) => (HOW[id] ? { work: HOW[id].work, hard: !!HOW[id].hard } : null);
/** How far you stand from the edge of what you strike (m), by the work. */
const AWAY = { axe: 0.64, pick: 0.5, shovel: 0.55, sickle: 0.48, hands: 0.34 };
/** How far a boulder reaches from its middle (its shape's own breadth: world/kitplants.js). */
const wideOf = (r) => r.s * (r.wide || 0.95);
/** How far off a tree or a stone is offered (m, from its bark or its side): you walk up to it by yourself. And how much a stone of a path's edge gives: pieces off it, for it goes on holding up the path. */
const REACH = 2.5, KERB = 4;
/** And a find in the ground (m, from the nearest part of it, whichever way you look): it is broad, and one stands anywhere about it. */
const FIND = 3.6;
/** What somebody left lying in the wild (world/curios.js), and what you may take of it, once: `at`, where in it that lies (its own x and z). */
const GIFTS = {
  picnic: { at: [-0.62, -0.35], gives: { bread: 2, berries: 6 }, does: 'Look into the basket', says: 'Bread and berries. Whoever spread this blanket will not come back for them.' },
  woodpile: { at: [0, -0.35], gives: { wood: 8 }, does: 'Take an armful of wood', says: 'An armful of dry wood. The rest is somebody\'s winter.' },
  driftwood: { at: [-0.3, 0], gives: { wood: 6 }, does: 'Gather driftwood' },
  stooks: { at: [0.85, -1.2], gives: { grain: 4 }, does: 'Take a sheaf of grain', says: 'One sheaf. The field will not miss it.' },
};
/** What of the pack can be put down, as a bundle (what is one of a kind stays with you). */
const LEAVE = new Set(['item', 'tool', 'fish', 'flower']), HEAPS = 24;

const low = (s) => s.charAt(0).toLowerCase() + s.slice(1), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const best = (work) => packSlots().filter((it) => it && it.type === 'tool' && TOOL[it.key] && TOOL[it.key].work === work).sort((a, b) => TOOL[b.key].grade - TOOL[a.key].grade)[0] || null;
const toolInHand = () => { const h = held(); return h && h.type === 'tool' && TOOL[h.key] ? h : null; };
const onFoot = () => !player.mode && !player.seat && !player.slide && player.sitAmt < 0.3;
const kerbId = (q) => { const p = latLon(q.x, q.z); return `e${p.lat.toFixed(3)}_${p.lon.toFixed(3)}`; };

// ───────────── what is before you ─────────────
let target = null, W = null, lookIn = 0, spent = null; // (spent: the bank or the cave you stand at, with nothing left in it)
/** What of a vein is nearest you: the middle and the breadth of that part of it, and how far off its edge is. */
function nearPart(v) {
  const blocks = v.blocks || (v.blocks = blocksOf(v)); let part = null;
  for (const b of blocks) { const d = Math.hypot(b.x - player.x, b.z - player.z) - b.r; if (!part || d < part.d) part = { x: b.x, z: b.z, r: b.r, d }; }
  if (part) return part;
  const d = Math.hypot(v.x - player.x, v.z - player.z) - v.r * 0.85; return { x: v.x, z: v.z, r: v.r * 0.85, d: Math.max(0, d), open: true }; // (a stand of grain: you walk in among it)
}
/** All that can be taken within reach: `{ sort, id, good, all, left, x, z, r, d (to its edge), of (the vein, tree, boulder, bush or bundle) }`. */
function inReach() {
  const out = [], put = (o) => { if (o.left > 0) out.push(o); }; spent = null;
  for (const v of veinsNear(player.x, player.z, 9)) { const left = leftOf(v.id, v.all), q = left > 0 || STAYS.has(v.good) ? nearPart(v) : null; if (!q || q.d >= FIND) continue; Object.assign(q, { sort: 'vein', id: v.id, good: v.good, all: v.all, left, of: v }); if (left > 0) out.push(q); else if (q.d < 0.9) spent = q; }
  for (const q of curiosNear(player.x, player.z, 2)) {
    const G = GIFTS[q.kind]; if (!G) continue; const c = Math.cos(q.ry), n = Math.sin(q.ry), x = q.x + (G.at[0] * c + G.at[1] * n) * q.s, z = q.z + (G.at[1] * c - G.at[0] * n) * q.s;
    put({ sort: 'gift', id: 'g' + q.id, good: Object.keys(G.gives)[0], all: 1, left: leftOf('g' + q.id, 1), x, z, r: 0.25, d: Math.hypot(x - player.x, z - player.z) - 0.25, of: q });
  }
  if (player.move < 3.4) for (const q of kerbNear(player.x, player.z, REACH + 0.4)) { const id = q.id || (q.id = kerbId(q)), r = 0.36 * q.s; put({ sort: 'kerb', id, good: 'stone', all: KERB, left: leftOf(id, KERB), x: q.x, z: q.z, r, d: Math.hypot(q.x - player.x, q.z - player.z) - r, of: q }); }
  const quick = player.move >= 3.4; for (const t of takeables(player.x, player.z, REACH)) { // (while you run through a wood, only a bush with berries on it)
    if (quick && t.sort !== 'berry') continue; if (t.sort === 'berry') { const n = berriesIn(t.it); put({ sort: 'berry', id: t.id, good: 'berries', all: n, left: n, x: t.x, z: t.z, r: 0.6 * t.it.s, d: t.d - 0.6 * t.it.s, of: t.it }); continue; }
    if (t.sort === 'glow') { if (!(store.goals && store.goals.had && store.goals.had.crystal)) put({ sort: 'glow', id: t.id, good: 'glow', all: 1, left: 1, x: t.x, z: t.z, r: 0.34 * t.it.s, d: t.d - 0.34 * t.it.s, of: t.it }); continue; } // (it says what it is, till you have had a true one in your hand)
    const tree = t.sort === 'tree', whole = t.it.of || t.it, all = tree ? woodIn(t.it) : stoneIn(whole), r = tree ? (t.it.br || 0.32) * t.it.s : wideOf(t.it);
    put({ sort: t.sort, id: t.id, good: tree ? 'wood' : 'stone', all, left: leftOf(t.id, all), x: t.x, z: t.z, r, d: t.d - r, of: t.it });
  }
  const face = faceAhead(); if (face) out.push(face);
  for (const h of taken.heaps) { const d = Math.hypot(h.x - player.x, h.z - player.z); if (d < 1.7) put({ sort: 'heap', id: 'heap', good: h.type + ':' + h.key, all: h.n, left: h.n, x: h.x, z: h.z, r: 0.2, d: d - 0.2, of: h }); }
  return out;
}
const FIRST = { vein: 1.2, heap: 1.0, gift: 0.8, berry: 0.6, rock: 0, tree: 0, kerb: -0.4, face: -0.8, glow: -1.4 }, STRICT = { tree: 1, rock: 1, kerb: 1, face: 1, glow: 1 }; // (a vein before the boulder beside it; strict: you must look at it)
/** What you took last, and how long ago (s): of a boulder and a tree side by side, the one you are at just now. */
let lately = '', since = 99;
/** Bare rock, no grass on it nor snow nor sand: as the land is drawn (world/tilefill.js), steep enough that nothing grows there. */
function bareRock(x, z) {
  const s = slopeAt(x, z); if (s < 1.02 || onDock(x, z) || crossingAt(x, z) !== null || riverBank(x, z) > 0.3) return false; const h = heightAt(x, z);
  return h > 0.6 && snowOf(snowCold(coldAt(x, z, h), moistAt(x, z)) * (1 - smooth(0.9, 1.5, s) * 0.55)) < 0.45;
}
/** The face of rock you stand before and look at, if you have a pick to break pieces off it: where it is as high as your chest. There is no end to it. */
function faceAhead() {
  if (player.move > 3.4 || !best('pick')) return null; const fx = Math.sin(player.rot), fz = Math.cos(player.rot), y = groundAt(player.x, player.z);
  for (let d = 0.5; d < 2.3; d += 0.2) {
    const x = player.x + fx * d, z = player.z + fz * d, up = heightAt(x, z) - y; if (up < 0.8) continue;
    return bareRock(x, z) && bareRock(x - fx * 0.3, z - fz * 0.3) ? { sort: 'face', id: 'face', good: 'stone', all: Infinity, left: Infinity, x, z, r: 0.1, d: d - 0.1, of: { s: 1 } } : null;
  }
  return null;
}
/** What you mean by standing where you stand and looking where you look. */
function choose(only) {
  const fx = Math.sin(player.rot), fz = Math.cos(player.rot); let pick = null, worst = Infinity;
  for (const t of inReach()) {
    if (only && !only(t)) continue;
    const dx = t.x - player.x, dz = t.z - player.z, D = Math.hypot(dx, dz) || 1, strict = STRICT[t.sort], c = (t.open && D < t.r) || (strict && t.d < 0.45) ? 1 : (dx * fx + dz * fz) / D; // (right at it, it is what you mean, whichever way you look)
    if (c < (strict ? 0.3 : t.sort === 'vein' ? -2 : -0.2) || t.d > (strict ? REACH : t.sort === 'vein' ? FIND : 1.5)) continue; // (a bank is broad: beside it, looking along it, you mean it too)
    // (what you look at, any part of it, comes before what stands beside your line of sight, though that be nearer: a boulder before you, not the tree at your shoulder. And what the goal asks for, or what you were at a moment ago, is likelier meant)
    const aside = strict ? Math.max(0, Math.acos(clamp((dx * fx + dz * fz) / D, -1, 1)) - Math.asin(Math.min(1, t.r / D))) : 0, s = t.d + (1 - c) * (strict ? 1.2 : 0.9) + (aside > 0.2 ? 1.6 : 0) - FIRST[t.sort] - (target && target.id === t.id ? 0.35 : 0) - (isAsked('gather', t.sort) ? 0.9 : 0) - (strict && since < 60 && t.good === lately ? 0.5 : 0); if (s < worst) { worst = s; pick = t; }
  }
  return pick || (only ? null : spent);
}
/** Why it cannot be taken just now, or null: it wants steel, or there is no room. */
function whyNot(t) {
  if (t.sort === 'heap') return null; if (t.sort === 'glow') return 'Soft as sugar, and only pretty: crystal comes out of caves'; if (t.left <= 0) return `No ${low(nameOf(t.good))} is left here`; const H = HOW[t.good];
  if (H && H.hard) { const it = best(H.work); if (!it || TOOL[it.key].grade < 2) return `${nameOf(t.good)}: it takes a steel ${H.work}`; }
  return room(t.good) > 0 ? null : 'Your backpack is full';
}
function label(t) {
  const why = whyNot(t); if (why) return why;
  if (t.sort === 'heap') return `Pick up the ${low(heapName(t.of))}`; if (t.sort === 'berry') return 'Pick the berries'; if (t.sort === 'gift') return GIFTS[t.of.kind].does;
  if (t.sort === 'face') return 'Break stone off the rock';
  const H = HOW[t.good], it = best(H.work); return `${it ? (t.sort === 'kerb' ? 'Break the trail stone' : H.does) : `Gather ${low(nameOf(t.good))} by hand`} (${t.left})`;
}
/** You look at it, and it is nearer to you than the bench, the chest or whatever else E would be for here. */
function beforeBench(t) { const by = standsBy(); if (by === Infinity || whyNot(t)) return false; const dx = t.x - player.x, dz = t.z - player.z, c = (dx * Math.sin(player.rot) + dz * Math.cos(player.rot)) / (Math.hypot(dx, dz) || 1); return c > 0.5 && t.d + 0.6 * (1 - c) < by - 0.2; }
const heapName = (h) => { const k = kindOf(h.type), n = typeof k.name === 'function' ? k.name({ type: h.type, key: h.key, n: h.n, list: h.list }) : k.name; return h.n > 1 ? `${n}, ${h.n}` : n; };

// ───────────── at work ─────────────
let eDown = false, wWork = 0, wCarry = 0, lastHow = 'hands', lastHigh = 0, lastP = 0;
function begin(t) {
  if (whyNot(t)) { sound('full', player.x, player.z); return; }
  if (t.sort === 'berry') { pickBerries(t); return; } if (t.sort === 'gift') { takeGift(t); return; } if (t.sort === 'heap') { pickUp(t.of); return; }
  if (!activity.enter('work')) return;
  const h = held(); W = { t, p: 0, time: 0, byKey: eDown, last: false, got: 0, before: h && h.type !== 'tool' ? h.uid : null }; faceTo(t);
}
/** Turn to a thing: take the tool that fits, and see where to stand. */
function faceTo(t) {
  const H = HOW[t.good], it = best(H.work); W.t = t; W.H = H; W.tool = it ? it.key : null; W.how = it ? H.work : 'hands'; if ((held() || {}).uid !== (it ? it.uid : undefined)) hold(it ? it.uid : null);
  const dx = player.x - t.x, dz = player.z - t.z, D = Math.hypot(dx, dz) || 1, ux = dx / D, uz = dz / D;
  if ((t.open && D < t.r + 0.4) || (t.sort === 'face' && D < 1.05)) { W.rot = player.rot; W.stand = null; } // (in among the grain, what is before you)
  else { const far = t.sort === 'face' ? 1 : t.r + AWAY[W.how], x = t.x + ux * far, z = t.z + uz * far; W.rot = Math.atan2(-ux, -uz); W.stand = Math.hypot(x - player.x, z - player.z) < (t.sort === 'vein' ? FIND + 1 : REACH + 0.6) && walkable(x, z) ? { x, z } : null; } W.there = false; W.since = W.time;
  const s = t.sort === 'kerb' ? 0 : t.sort === 'face' ? 0.55 : t.sort === 'rock' ? clamp(t.of.s * 0.62 - 0.3, 0, 0.75) : t.sort === 'vein' ? H.high * t.of.s : it ? H.high : 0.85; W.high = s; // (without an axe you break off its branches)
}
/** Where the stroke lands. */
function where() {
  const t = W.t, far = t.open ? 0.75 : Math.max(0.35, Math.hypot(t.x - player.x, t.z - player.z) - t.r * 0.96), x = player.x + Math.sin(W.rot) * far, z = player.z + Math.cos(W.rot) * far;
  if (t.sort === 'face') return { x, z, y: heightAt(x, z) + 0.12 };
  return { x, z, y: Math.max(heightAt(x, z), Math.min(player.y, t.of.y === undefined ? player.y : t.of.y + 0.3)) + (W.H.y || 0.14 + W.high * 0.85) };
}
function strike() {
  const { t, H } = W, at = where(), grade = W.tool ? TOOL[W.tool].grade : 0, endless = t.sort === 'face', got = endless ? Math.min(UNITS[grade] / 2, room(t.good)) : takeFrom(t.id, t.all, Math.min(UNITS[grade], room(t.good))); // (a rock face has no end, and gives half of what a boulder does)
  if (!got) { if (endless || leftOf(t.id, t.all) > 0) full(); W.last = true; return; }
  give(t.good, got); gained(t.good, got); W.got += got; lately = t.good; since = 0;
  const left = endless ? Infinity : leftOf(t.id, t.all); t.left = left;
  chips(at.x, at.y, at.z, player.x, player.z, H.chips, (W.tool ? 9 : 5) + grade * 2, { size: H.fine ? 0.026 : H.light ? 0.04 : 0.05, leaf: H.light, up: H.light ? 0.6 : 1 });
  sound(W.tool || !['wood', 'mow'].includes(H.sound) ? H.sound : 'pull', at.x, at.z, W.tool ? 1 : 0.55); if (!W.tool) sound('pull', at.x, at.z, 0.6);
  rises(at.x, at.y + 0.42, at.z, t.good, `+${got}`);
  if (t.sort === 'vein') { struck(t.of); if (H.work !== 'sickle' && t.good !== 'oil') dust(at.x, at.z, 0.35, 3, H.chips[1]); known(t.of, true); if (!left) { sound('crumble', at.x, at.z, 0.7); done(); } }
  else if (endless) dust(at.x, at.z, 0.3, 3, '#b8b2a6');
  else if (t.sort === 'kerb') { dust(at.x, at.z, 0.3, 3, '#b8b2a6'); if (!left) done(); }
  else if (t.sort === 'rock') { dust(at.x, at.z, 0.4, 3, '#b8b2a6'); if (!left) { dust(t.x, t.z, t.of.s, 7, '#b8b2a6'); sound('crumble', at.x, at.z); chips(t.x, at.y, t.z, player.x, player.z, H.chips, 14, { size: 0.08, spread: 0.3 }); done(); } }
  else { leaves(t.of, 3 + grade); if (left) shiver(t.of, player.x, player.z); else { fell(t.of, t.id); done(); } }
  if (t.sort === 'rock' && left) { const now = takeables(t.x, t.z, 0.5).find((q) => q.id === t.id); if (now) { t.of = now.it; t.r = wideOf(now.it); faceTo(t); } } // (it is smaller now: a step nearer)
  if (!W.tool) hint(H); saveSoon();
  if (left && room(t.good) <= 0) { full(); W.last = true; }
}
const done = () => { W.done = true; if (W.got > 6) sound('done', player.x, player.z, 0.6); };
const full = () => { sound('full', player.x, player.z); toast('Your backpack is full.', 2.6); };
/** The first time something is taken by hand that a tool would take twice as fast. */
function hint(H) { if (taken.hinted) return; taken.hinted = 1; toast(`By hand it goes slowly. With ${/^[aeiou]/.test(H.work) ? 'an' : 'a'} ${H.work} it goes twice as fast: ${say('N shows', 'the workshop (☰) shows')} what you can make.`, 6); }

const leafOf = (t) => { const c = t.shown || t.color; return c ? ['#' + c.getHexString(), '#' + c.clone().multiplyScalar(1.25).getHexString(), '#' + c.clone().multiplyScalar(0.75).getHexString()] : ['#5f8f45', '#7fae5a', '#476f36']; };
/** Leaves shaken out of a crown. */
function leaves(t, n) { const top = (t.top || 5 * t.s), a = Math.random() * 6.28, r = 0.35 * t.s + 0.3; chips(t.x + Math.cos(a) * r, t.y + top * 0.62, t.z + Math.sin(a) * r, t.x + Math.cos(a) * 3, t.z + Math.sin(a) * 3, leafOf(t), n, { leaf: true, size: 0.075, spread: 0.9, up: 0.2, out: 0.7 }); }
/** A tree falls, away from you, and is gone for ten days (systems/taken.js). */
function fell(t, id) {
  const fx = player.x, fz = player.z; sound('creak', t.x, t.z, 1, 60);
  fall(t, fx, fz, (x, z) => {
    sound('crash', x, z, 1, 90); const n = 5; for (let i = 1; i <= n; i++) dust(lerp(t.x, x, i / n), lerp(t.z, z, i / n), 0.7, 3, '#bfae90');
    for (let i = 0; i < 3; i++) chips(lerp(t.x, x, 0.5 + i * 0.22), heightAt(x, z) + 0.7, lerp(t.z, z, 0.5 + i * 0.22), x + (i - 1) * 3, z + 2, leafOf(t), 8, { leaf: true, size: 0.09, spread: 0.8, up: 0.8 });
  });
  cut(id); fellFar(t);
}
function pickBerries(t) {
  const n = Math.min(room('berries'), t.left); if (n <= 0) { full(); return; }
  give('berries', n); gained('berries', n); cut(t.id); player.pickT = 0.6; sound('pick', t.x, t.z); rises(t.x, heightAt(t.x, t.z) + 1.2, t.z, 'berries', `+${n}`); saveSoon(); target = null; lookIn = 0.3;
}

/** What lay there for whoever comes by. */
/** Goods found at a spot, into your backpack: each is seen to rise from there. How many kinds found room (for none: that is said). */
export function takeGoods(gives, x, z) {
  let n = 0; for (const id in gives) { const k = give(id, gives[id]); if (!k) continue; if (id !== 'bread') gained(id, k); rises(x, Math.max(0.2, heightAt(x, z)) + 0.6 + n * 0.3, z, id, `+${k}`); n++; } // (out at sea the ground lies far below)
  if (!n) full(); return n;
}
function takeGift(t) {
  const G = GIFTS[t.of.kind]; if (!takeGoods(G.gives, t.x, t.z)) return; takeFrom(t.id, 1, 1); player.pickT = 0.6; sound('pick', t.x, t.z); if (G.says) toast(G.says, 5); saveSoon(); target = null; lookIn = 0.3;
}

/** End it: the hands are free, and take up again what they held before. */
function stop() {
  const w = W; W = null; lookIn = 0; if (activity.within('work')) activity.leave('work');
  if (w && w.before && packSlots().some((it) => it && it.uid === w.before)) hold(w.before);
}
function work(dt) {
  if (!activity.within('work')) { stop(); return; }
  if (!activity.is('work')) { W.over = true; return; } // (you fell asleep over it, or worse: it is over when you are up again)
  if (W.over || moving() || !onFoot()) { stop(); return; }
  if (W.byKey && !eDown) { W.byKey = false; if (W.time > 0.4) W.last = true; } // (a tap goes on by itself; a key kept pressed goes on for as long)
  W.time += dt; player.rot = turnTo(player.rot, W.rot, dt * 9);
  if (W.stand) {
    const dx = W.stand.x - player.x, dz = W.stand.z - player.z, off = Math.hypot(dx, dz);
    if (off > 0.3 && !W.there && W.time - W.since < 1.6) { const go = Math.min(1, (3.2 * dt) / off), p = { x: player.x + dx * go, z: player.z + dz * go }; pushOut(p, 0.28); if (walkable(p.x, p.z)) { player.x = p.x; player.z = p.z; } player.move = 2.6; return; } // (the last steps up to it, on your feet)
    W.there = true; player.x = damp(player.x, W.stand.x, 9, dt); player.z = damp(player.z, W.stand.z, 9, dt);
  }
  const was = W.p; W.p += (dt * pace()) / STROKE;
  if (was < 0.38 && W.p >= 0.38 && W.tool) sound('swing', player.x, player.z);
  if (was < HIT && W.p >= HIT) strike();
  if (W.p < 0.94) return;
  if (W.done && !W.last) { const { t } = W, next = W.byKey || t.sort === 'rock' || t.sort === 'kerb' ? choose((q) => q.good === t.good && q.sort === t.sort && q.id !== t.id && !whyNot(q)) : null; if (next) { W.done = false; W.p = 0; faceTo(next); return; } }
  if (W.last || W.done) stop(); else if (W.p >= 1) W.p -= 1;
}

// ───────────── what you know ─────────────
/** `by(good)`: does your rocket still need some of it? (features/goals.js, once you know what a rocket is made of.) */
export const rocketWants = { by: () => false };
const THE = /^(station|machine|rocket)$/;
/** What a good is for, in a few words: your rocket first, if it needs it, then what is made of it, or of the metal in it ("For your rocket, wire and circuits."); if nothing is yet, what the backpack says of it last ("No fire can hurt it."). */
function madeOf(good) {
  const plain = nameOf(good).replace(/ ore$/, ''), all = usesOf(good), metal = all.find((q) => q.gives && q.name === plain), of = metal ? [...all.filter((q) => q !== metal), ...usesOf(metal.gives)] : all, u = [...new Set([...(rocketWants.by(good) ? ['your rocket'] : []), ...of.filter((q) => !(q.sort === 'rocket' && rocketWants.by(good))).map((q) => (THE.test(q.sort) ? 'the ' : '') + (q.gives && ITEM[q.gives] ? amount(2, q.gives).replace(/^2 /, '') : low(q.name)))])];
  if (u.length) return `For ${u.length > 3 ? `${u.slice(0, 3).join(', ')} and more` : u.length > 1 ? `${u.slice(0, -1).join(', ')} and ${u[u.length - 1]}` : u[0]}.`;
  const says = ((ITEM[good] || {}).says || '').split(/(?<=\.) /); return metal ? `Melted, it makes ${plain.toLowerCase()}.` : says.length > 1 ? says[says.length - 1] : '';
}
/** A vein is found: it goes on your map, and the first of its good in the journal. */
function known(v, quiet) {
  if (taken.known.some((k) => k.id === v.id)) return;
  taken.known.push(keep({ id: v.id, good: v.good, x: v.x, z: v.z, all: v.all, day: dayNow() })); saveSoon();
  const all = !Object.keys(taken.found || {}).length; if (first(v.good, v.x, v.z) && !quiet) toast(`${VEINS[v.good].name}${VEINS[v.good].name.toLowerCase().includes(low(nameOf(v.good)).split(' ')[0]) ? '' : `: ${low(nameOf(v.good))}`}. ${madeOf(v.good)}${all ? ' Whatever glints like this in the land, near or far, is there to be gathered.' : ''}`, all ? 8 : 4.5);
}
/** The first time you come upon a good: where, and on what day. */
function first(good, x, z) { const f = taken.found || (taken.found = {}); if (f[good]) return false; f[good] = { where: countryName(x, z), day: dayNow() }; return true; }
function gained(good, n) { if (first(good, player.x, player.z)) toast(`${nameOf(good)}. ${good === 'berries' ? 'Good to eat.' : madeOf(good)}`, 4); taken.got[good] = (taken.got[good] || 0) + n; }
/** The veins you have found, for the map: `[{ id, good, x, z, left }]` (`left` 0: used up). */
export const knownVeins = () => taken.known.map((k) => ({ id: k.id, good: k.good, x: k.x, z: k.z, left: leftOf(k.id, k.all) }));

function journal() {
  const list = document.getElementById('goodsList'); if (!list) return;
  const F = taken.found || {}, ids = Object.keys(ITEM).filter((id) => F[id]), li = (cls, ...parts) => { const e = document.createElement('li'); e.className = cls; e.append(...parts); return e; }, span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  list.replaceChildren(...(ids.length ? ids.map((id) => { const sw = span('pic', ''), nm = span('nm', nameOf(id)); sw.innerHTML = kindOf('item').icon({ key: id }); nm.append(span('for', `${madeOf(id) || (ITEM[id].food ? 'To eat.' : '')} First found on day ${F[id].day}, in ${F[id].where}.`)); return li('got', sw, nm, span('st', taken.got[id] ? `${taken.got[id]} gathered` : 'found')); }) : [li('', 'Nothing yet. A glint, a colour or a plume far off is worth the walk.')]));
}

// ───────────── what you put down ─────────────
/** Put down one or all of a slot: it lies as a bundle at your feet until you pick it up. */
export function putDown(uid, all) {
  const it = packSlots().find((q) => q && q.uid === uid); if (!it || !LEAVE.has(it.type)) return;
  const n = all ? it.n : 1; let x = player.x + Math.sin(player.rot) * 0.75, z = player.z + Math.cos(player.rot) * 0.75, list = null; if (!walkable(x, z)) { x = player.x; z = player.z; }
  if (player.riding || player.mode || !walkable(x, z)) { toast('Here it would be lost: put it down on dry land.', 3); return; } // (it sank to the bed of the sea, out of a boat or the air)
  const by = taken.heaps.find((h) => h.type === it.type && h.key === it.key && Math.hypot(h.x - x, h.z - z) < 1.6);
  if (!by && taken.heaps.length >= HEAPS) { toast(`${HEAPS} bundles lie about already: pick one up first, or keep it in a chest.`, 4); return; }
  if (all || it.n === 1) { removeItem(uid); list = it.list ? it.list.slice() : null; } else { const one = take(it.type, it.key); if (it.list && one) list = [one.unit]; }
  if (by) { by.n += n; if (list) by.list = (by.list || []).concat(list); } else { taken.heaps.push(keep(Object.assign({ type: it.type, key: it.key, n, x, z }, list ? { list } : {}))); }
  sound('sand', x, z, 0.5); showHeaps(); saveSoon();
}
function pickUp(h) {
  let n = 0;
  if (h.list) { const max = kindOf(h.type).max; while (h.list.length) { const part = h.list.slice(0, max), it = addItem({ type: h.type, key: h.key, n: part.length, list: part }); if (!it) break; h.list.splice(0, part.length); n += part.length; } h.n = h.list.length; }
  else { n = give(h.key, h.n); h.n -= n; }
  if (!n) { full(); return; }
  if (h.n <= 0) taken.heaps.splice(taken.heaps.indexOf(h), 1);
  player.pickT = 0.6; sound('pull', h.x, h.z, 0.7); if (h.type === 'item' || h.type === 'tool') rises(h.x, heightAt(h.x, h.z) + 0.6, h.z, h.key, `+${n}`); showHeaps(); saveSoon(); target = null; lookIn = 0.3;
}
let heapsAt = null;
/** The bundles near you are drawn (they are few, and small: not seen from afar). */
function showHeaps() { heapsAt = { x: player.x, z: player.z }; setBundles(taken.heaps.filter((h) => Math.hypot(h.x - player.x, h.z - player.z) < 90)); }

// ───────────── the tool in the hand ─────────────
const HIDES = new Set(['fish', 'lie', 'ride', 'rest', 'pet', 'journey']);
const toolShows = () => !!toolInHand() && onFoot() && !HIDES.has(activity.current) && !(activity.is('photo') && activity.stack.some((a) => HIDES.has(a)));
/** Q: the next tool you carry, and after the last one empty hands. */
function nextTool() {
  if (!activity.free && !activity.is('work')) return false; if (W) stop();
  const list = packSlots().filter((it) => it && it.type === 'tool'); if (!list.length) return false;
  const h = held(), i = h ? list.findIndex((it) => it.uid === h.uid) : -1, next = list[i + 1] || null; hold(next ? next.uid : null); toast(next ? TOOL[next.key].name : 'Empty hands', 1.2); return true;
}
/** The first tool you get: how it is used. */
function toldOfTools() { if (taken.told || !packSlots().some((it) => it && it.type === 'tool')) return; taken.told = 1; saveSoon(); setTimeout(() => toast(`Your first tool. It comes into your hand by itself when it fits what you do${say('; Q takes the next one', '')}.`, 6), 900); }

// ── their recipes ──
const stoneCost = { axe: { wood: 2, stone: 2 }, pick: { wood: 2, stone: 2 }, shovel: { wood: 2, stone: 1 }, sickle: { wood: 1, stone: 2 } };
for (const id in TOOL) { const T = TOOL[id], steel = T.grade === 2; recipe({ id, name: T.name, says: T.says, sort: 'tool', at: steel ? 'bench' : 'hand', cost: steel ? { steel: 2, plank: 1 } : stoneCost[T.work], hours: 0, made: () => justMade(id) }); }
let proud = 0, wShow = 0;
/** A tool is made: it is in your hand at once, and you hold it up to look at it. */
function justMade(id) {
  if (!(give(id, 1) > 0)) return false; const it = packSlots().find((q) => q && q.type === 'tool' && q.key === id); if (!it || W || !onFoot() || HIDES.has(activity.current)) return true;
  hold(it.uid); proud = 2.2; hero.face.flash('happy', 2.4); const x = player.x + Math.sin(player.rot) * 0.3, z = player.z + Math.cos(player.rot) * 0.3, steel = TOOL[id].grade === 2;
  sound('done', x, z); chips(x, player.y + 0.95, z, player.x, player.z, steel ? ['#ffd27a', '#fff2c4', '#c9d3dc'] : ['#e6c28c', '#cfa269', '#a5a199'], 9, { size: 0.03, up: 0.9 }); rises(x, player.y + 1.25, z, id, '+1'); return true;
}

export function initGather(travelTo) {
  world.setStumps = setStumps; if (world.refreshFarTrees) world.refreshFarTrees();
  onQualityChange((q) => setVeinsLow(q.grass < 0.65));
  placeRule((x, z, r) => { const v = veinOf(Math.floor(x / VEIN_CELL), Math.floor(z / VEIN_CELL)); return v && leftOf(v.id, v.all) > 0 && Math.hypot(v.x - x, v.z - z) < v.r + r ? `${VEINS[v.good].name} lies here` : null; });

  const typing = (e) => e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '');
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !typing(e)) eDown = true; }, true); window.addEventListener('keyup', (e) => { if (e.code === 'KeyE') eDown = false; }, true); window.addEventListener('blur', () => { eDown = false; });
  registerAction({
    id: 'gather', key: 'KeyE', keyLabel: 'E', sort: () => (target ? target.sort : ''), icon: () => (target && HOW[target.good] ? TOOL_ICON[HOW[target.good].work] : null), available: () => !!target && activity.free && onFoot(), label: () => label(target), disabled: () => !!whyNot(target),
    score: () => (target.left <= 0 ? -50 : beforeBench(target) ? 41 : { vein: 3, heap: 2.5, gift: 2, berry: 1, rock: -2, tree: -2, kerb: -2.4, face: -4, glow: -6 }[target.sort] - target.d + (isAsked('gather', target.sort) ? 1.5 : 0)), run: () => begin(target),
  });
  registerAction({ id: 'gather-stop', key: 'KeyE', keyLabel: 'E', available: () => !!W && activity.is('work'), label: () => (W.t.sort === 'face' ? 'Stop' : `Stop (${W.t.left} left)`), score: () => 50, run: () => { if (!W || (!W.got && W.time < 1.2)) return; /* (pressed twice at the start, as if each press were one stroke) */ if (W.p > HIT) W.last = true; else stop(); } });
  bindKey('KeyQ', nextTool);
  packActions((it) => (LEAVE.has(it.type) ? [...(it.n > 1 ? [{ label: 'Drop one', run: () => putDown(it.uid, false) }] : []), { label: it.n > 1 ? 'Drop all' : 'Drop', run: () => putDown(it.uid, true) }] : []));
  onPack(toldOfTools);
  onPanel('journal', (open) => { if (open) journal(); });

  let slow = 0;
  hooks.frame.push((dt) => {
    updateVeins(player.x, player.z, dt); moveLook(dt); since += dt;
    if (W) work(dt); else if ((lookIn -= dt) <= 0) { lookIn = 0.14; target = activity.free && onFoot() ? choose() : null; }
    if ((slow -= dt) <= 0) { slow = 1.5; growBack(); if (!aloft()) for (const v of veinsNear(player.x, player.z, 15)) if (leftOf(v.id, v.all) > 0) known(v); if (taken.heaps.length && (!heapsAt || Math.hypot(heapsAt.x - player.x, heapsAt.z - player.z) > 25)) showHeaps(); }
  });
  hooks.pose.push((dt) => {
    if (W) { lastHow = W.how; lastHigh = W.high; lastP = W.p; }
    const shows = toolShows(), it = shows ? toolInHand() : null; handTool(it ? it.key : null);
    wWork = damp(wWork, W && (W.there || !W.stand) ? 1 : 0, W ? 16 : 11, dt); wCarry = damp(wCarry, it && !W ? 1 : 0, 9, dt);
    if (wWork > 0.01 && onFoot()) poseStroke(it || lastHow === 'hands' ? lastHow : 'hands', lastP, wWork, lastHigh);
    if (it && wCarry * (1 - wWork) > 0.01) poseCarry(wCarry * (1 - wWork));
    proud = moving() ? 0 : Math.max(0, proud - dt); wShow = damp(wShow, it && proud > 0 && !W ? 1 : 0, 8, dt); if (it && wShow > 0.01) poseShow(wShow);
  });

  // the veins you have found, on the map until they are used up: a stone in the good's own colour, a leaf for what grows
  const GROWS = 'M8 14.500V9C4.500 8.700 3 6.200 3 2.500c3 0.200 5 1.800 5 4.200 0-2.400 2-4 5-4.200 0 3.700-1.500 6.200-5 6.500', STONE = 'M5 2.500h6l3 4.500-6 7-6-7z';
  const INK = { iron: '#e58a5c', coal: '#aab2bd', oil: '#a5a8e0', copper: '#63d0b0', titanium: '#d5e4f4', sulphur: '#f4e04e', obsidian: '#ab97da', sand: '#f0d9a0', clay: '#d99a6c', bauxite: '#ee6f55', rubber: '#8fd06a', grain: '#f2c14e', flax: '#8fb2ff', ice: '#a8ecff', crystal: '#e29bff' };
  markOnMap(() => knownVeins().filter((v) => v.left > 0).map((v) => ({ id: `vein:${v.id}`, kind: 'vein', name: nameOf(v.good), ...doorOf(v), icon: /rubber|grain|flax/.test(v.good) ? GROWS : STONE, ink: INK[v.good], what: `${v.left} ${low(nameOf(v.good))} left in it` })));

  registerCommand('item', 'item <id> [how many]: anything gathered or made, or a tool (without an id: their names)', (a) => {
    const id = a[0] || ''; if (!ITEM[id] && !TOOL[id]) return [`Items: ${Object.keys(ITEM).join(', ')}`, `Tools: ${Object.keys(TOOL).join(', ')}`];
    const n = Math.max(1, Math.min(999, Math.floor(+a[1]) || 1)), got = give(id, n); return got < n ? `Only ${got} of ${n}: the backpack is full.` : `${amount(n, id)}.`;
  });
  registerCommand('vein', `vein <good>: go to the nearest one (${VEIN_GOODS.join(', ')})`, (a) => {
    const good = a[0]; if (!VEINS[good]) return `vein <good>: ${VEIN_GOODS.join(', ')}`;
    const some = (v) => leftOf(v.id, v.all) > 0; let v = nearestVein(player.x, player.z, good, 7, some);
    if (!v) for (const s of goodSpots(PLANET, [good], 0)) { const p = spotOf(placeOfWay(s.out)); travel(p.x, p.z); v = nearestVein(p.x, p.z, good, 9, some); if (v) break; } // (none about here: the country it is at home in is laid out, and looked over from here; you go there once, to the vein itself)
    if (!v) { travel(player.x, player.z); return `No ${low(nameOf(good))} found.`; }
    const far = v.r + 2.6; let to = null; for (let k = 0; k < 12 && !to; k++) { const q = v.ry + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.5, x = v.x + Math.sin(q) * far, z = v.z + Math.cos(q) * far; if (walkable(x, z)) to = { x, z }; }
    to = to || { x: v.x, z: v.z }; travelTo(to.x, to.z, v.x, v.z); return `${cap(low(VEINS[good].name))}, ${leftOf(v.id, v.all)} left in it.`;
  });
  registerCommand('regrow', 'regrow: all you have taken from the land is there again', () => { for (const k in taken.left) delete taken.left[k]; const cuts = Object.keys(taken.cut); for (const id of cuts) taken.cut[id] = -99; growBack(); if (world.refreshSmall) world.refreshSmall(); if (world.refreshFarTrees) world.refreshFarTrees(); refreshVeins(); saveSoon(); return `${cuts.length} trees and bushes, and every vein and boulder.`; });
}
/** For tests: what is before you, what you are at, and what is known. */
export const gatherView = () => ({ target: target && { sort: target.sort, id: target.id, good: target.good, left: target.left, d: target.d, label: label(target), why: whyNot(target) }, work: W && { good: W.t.good, id: W.t.id, left: W.t.left, p: W.p, tool: W.tool, how: W.how, got: W.got }, hand: (toolInHand() || {}).key || null, known: taken.known.length, got: Object.assign({}, taken.got), heaps: taken.heaps.length, veins: veinsView(), calls: { begin: () => target && begin(target), stop: () => W && stop(), choose, inReach }, saved: !!store.veins });
