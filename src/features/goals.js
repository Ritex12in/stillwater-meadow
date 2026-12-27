// What to do now (docs/around-the-world.md, "The 80 days"): one quiet line at the foot of the screen, and a page of it on
// the O key: what now, what after that, and what you have done.
//
// A goal is done by doing it. Each one looks at the world itself (what you carry, what you have built, how you are), and all
// of them look all the time, so nothing is locked behind them, and whoever is ahead of them finds them done and is shown the
// next. Whoever makes something to do says so here with a goal of its own (addGoal), or marks one as done (markGoal).
//
// There is one voice only. The first keys to press are the first goals and stand large over the prompts, each until you have
// done it (they came one at a time in features/arrival.js before); every goal after them is the quiet line.
import { Vector3 } from 'three';
import './goals.css';
import { coarsePointer, say as byHand } from '../core/env.js';
import { hooks } from '../core/state.js';
import { HOME, continentAt, domeSite, seaAt } from '../core/shape.js';
import { camera } from '../core/render.js';
import { PLANET, spotOf, placeAt, wayFrom, latLon, folds } from '../core/fold.js';
import { BALL } from '../core/measures.js';
import { CW, CH, LAPSE, outAt } from '../core/planet.js';
import { rowLat, colLon } from '../core/globe.js';
import { cellGoods, countryOf, RICH } from '../core/goods.js';
import { player } from '../characters/player.js';
import { bindKey, setAsked } from '../systems/actions.js';
import { camState } from '../systems/input.js';
import { store, saveSoon } from '../systems/save.js';
import { flown } from '../systems/flown.js';
import { keep } from '../systems/kept.js';
import { dayNow, daysLeft, hoursText } from '../systems/clock.js';
import { have, ITEM, iconOf, costText } from '../systems/items.js';
import { recipeOf, recipes, madeBy, rawOf } from '../systems/recipes.js';
import { packView } from '../systems/pack.js';
import { builtOf, builtKind, builtNear, shortOf, owned, laidBy, inHand } from '../systems/build.js';
import { taken, leftOf } from '../systems/taken.js';
import { ride, seaShore, berthFor, waterAt } from '../systems/ride.js';
import { needs, raised, here, calm } from '../systems/needs.js';
import { doom, noRock } from '../systems/doom.js';
import { cur, timeCtl, solar } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { VEINS, VEIN_CELL, veinOf, veinKnown } from '../world/veins.js';
import { nearestBerries } from '../world/wilds.js';
import { aloft, swift } from '../world/aloft.js';
import { registerCommand } from '../ui/console.js';
import { togglePanel, onPanel, anyPanelOpen, toast } from '../ui/hud.js';
import { faceOf, hang } from '../ui/workshop.js';
import { track, tracked, chime } from './waypoints.js';
import { wayTo } from './discovery.js';
import { picture } from './goalpics.js';
import { landId, overSea, wayTells, GO } from './ways.js';
import { kindOf } from '../systems/ride.js';

const $ = (id) => document.getElementById(id);
/** The parts of the page, in their order. */
export const PARTS = { days: 'The first days', dome: 'What is coming', work: 'A workshop', sea: 'Across the sea', lands: 'The far lands', rocket: 'The rocket' };
/** Kept with the world: which goals are done, and on which day; and what you have ever held. */
const mine = () => store.goals || (store.goals = { done: {}, had: {} });
const list = [], NEVER = () => null;
const say = (v, ...a) => { const s = typeof v === 'function' ? v(...a) : v; return coarsePointer && typeof s === 'string' ? s.replace(/ \([A-Z]\)/g, '') : s; }; // (by finger there is no key to name)
/**
 * Add a goal:
 *   id      its name; what is done is kept under it
 *   order   where it stands in the line (100 the first days, 200 what is coming, 300 the workshop, 400 the sea, 500 the far lands, 700 the rocket)
 *   part    one of PARTS
 *   says    what to do, in a few words ('Light a fire'), or a function that gives them
 *   more    one sentence more for the page: how, or where; or a function
 *   done    () => is it done? Asked twice a second; once it has been true it stays done. Without it, whoever knows calls markGoal(id)
 *   of      () => [how many there are, how many are wanted], for the ring beside the line
 *   ready   () => may it be shown yet (it can be done all the same)
 *   waits   () => why there is nothing to do for it just now ('8 h to go'), or null: then the next one takes its place, until it goes on. (What it asks you to make, by `offers`, is looked for among the work of your stations anyway.)
 *   skip    () => leave it out altogether
 *   where   () => { x, z, name } or null: the page offers to show you the way
 *   offers  the offers at the foot of the screen that it asks for, which stand first there while it is the one to do ('drink', or 'gather:tree' for one sort: systems/actions.js)
 *   makes   () => how many makings it wants of the first thing it asks to be made, if more than one
 *   pic     a picture's name (features/goalpics.js), { item: 'rubber' } for an item's, or { make: 'rocket-cabin' } for the thing itself that a recipe makes
 */
export function addGoal(def) {
  const at = list.findIndex((g) => g.id === def.id), g = Object.assign({ part: 'days', order: 999, more: '', ready: () => true, waits: NEVER, skip: () => false, where: () => null, pic: null }, def);
  if (at >= 0) list[at] = g; else list.push(g);
  list.sort((a, b) => a.order - b.order); return g;
}
/** It is done. */
export function markGoal(id) { const S = mine(); if (!S.done[id]) { S.done[id] = dayNow(); saveSoon(); if (now && now.id === id) finish(); } }
export const goalDone = (id) => !!mine().done[id];
/** Have you ever held this item (systems/items.js)? */
export const everHad = (id) => !!mine().had[id] || have(id) > 0;
const open = (g) => !mine().done[g.id] && !g.skip();
/** Is the day over? (Nobody is sent to bed in full sunshine.) */
const evening = () => { const h = timeCtl.hour; return h > Math.min(20.5, solar.sunset) || h < 4.6; };
/** How many makings the goal at hand wants of what it asks to be made. */
export const makings = () => Math.max(1, (now && now.makes && now.makes()) || 1);
/** The one to do now, or null. */
export const goalNow = () => (now ? { id: now.id, says: say(now.says) } : null);
/** For the tests: how the line stands, and every goal with whether it is done. */
export const goalsView = () => ({ now: goalNow(), shown: shown && shown.id, keys: keyStep, all: list.map((g) => ({ id: g.id, order: g.order, part: g.part, says: say(g.says), done: !!mine().done[g.id], skip: g.skip(), of: g.of ? g.of() : null })) });

// ── The first keys ─────────────────────────────────────────────
const seen = { walk: 0, look: 0, run: 0, leapt: false, x: 0, z: 0, yaw: 0 };
const KEYS = coarsePointer
  ? [['<b>Drag the left side</b> to walk, all the way out to run', () => seen.walk > 5], ['<b>Drag the right side</b> to look round', () => seen.look > 0.7], ['<b>At the lower right</b> stands what you can do here, and the arrow to jump. <b>☰</b> has everything else', null, 9]]
  : [['<b>W A S D</b> to walk', () => seen.walk > 5], ['<b>Click</b>, then move the mouse to look round', () => seen.look > 0.7], ['<b>Shift</b> to run, <b>Space</b> to jump', () => seen.run > 6 || seen.leapt], ['<b>E</b> to use what is near, <b>O</b> for what to do, <b>H</b> for every key', null, 8]];
let keyStep = -1, keyT = 0, gap = 0;
const teaching = () => document.body.classList.toggle('first-keys', keyStep >= 0); // (the line that says to click for the mouse waits till they are over: style.css)
/** You have arrived in the world (features/arrival.js). `first`: for the first time, so the first keys are shown. */
export function beginGoals({ first = false } = {}) { initGoals(); begun = true; keyStep = first && !store.taught && !flown() ? 0 : -1; teaching(); if (keyStep >= 0) put(null); keyT = 0; gap = 1.2; quietFor = first ? 0 : 5; Object.assign(seen, { walk: 0, look: 0, run: 0, leapt: false, x: player.x, z: player.z, yaw: camState.yaw }); }
function firstKeys(dt) {
  const d = Math.hypot(player.x - seen.x, player.z - seen.z); if (d < 2) { seen.walk += d; if (player.move > 3.6) seen.run += d; } seen.x = player.x; seen.z = player.z;
  seen.look += Math.min(0.3, Math.abs(camState.yaw - seen.yaw)); seen.yaw = camState.yaw; if (player.mode === 'air') seen.leapt = true;
  const box = $('hint'); if (gap > 0) { if ((gap -= dt) <= 0) { box.innerHTML = KEYS[keyStep][0]; box.classList.remove('gone'); keyT = 0; } return; }
  const [, done, secs] = KEYS[keyStep]; keyT += dt;
  if (secs ? keyT > secs : keyT > 1.6 && done()) { box.classList.add('gone'); gap = 0.9; if (++keyStep >= KEYS.length) { keyStep = -1; teaching(); quietFor = 2; store.taught = true; saveSoon(); } }
}

// ── The line ───────────────────────────────────────────────────
let now = null, shown = null, line = null, begun = false, quietFor = 0, pollIn = 0, doneT = 0;
/** What a goal asks you to make, if a station of yours is at it or has it done: `{ at, h (hours to go) }`, or null. (The page went on saying what was missing for it.) */
const made = (g) => { const id = g.waits === NEVER && (g.offers || []).find((q) => q.startsWith('make:')); return id ? inHand(recipeOf(id.slice(5))) : null; };
/** Why there is nothing to do for a goal just now, in words, or null. */
const waitsFor = (g) => { const why = g.waits(); if (why) return why; const m = made(g); return m && m.h > 1.5 ? `In the making: ${hoursText(m.h)} to go` : null; };
const choose = () => { let first = null; for (const g of list) { if (!open(g) || !g.ready()) continue; if (!waitsFor(g)) return g; first = first || g; } return first; };
/** What the page says of the goal at hand. */
const moreOf = (g) => { const m = made(g), at = m && builtKind(m.at.kind).name.toLowerCase(), w = waitsFor(g); return w ? `${w}. It goes on by itself.` : m ? (m.h > 0 ? `In the making at the ${at}: ${hoursText(m.h)} to go.` : `It is done: take it from the ${at}.`) : say(g.more); };
/** The one on the screen is done: its ring closes, and after a moment the next one is there. */
function finish() { if (!line || shown !== now || !shown) return; line.classList.add('done'); doneT = 2.2; chime(523); }
function put(g) {
  shown = g; line.classList.remove('done'); line.classList.toggle('off', !g); if (!g) return;
  line.querySelector('span').textContent = say(g.says); line.classList.remove('new'); void line.offsetWidth; line.classList.add('new');
}
function poll() {
  const S = mine(); let news = false;
  for (const id in ITEM) if (!S.had[id] && have(id) > 0) { S.had[id] = 1; news = true; }
  for (const g of list) if (g.done && open(g)) { let yes = false; try { yes = !!g.done(); } catch (e) { /* (what it asks for is not there yet) */ } if (yes) { S.done[g.id] = dayNow(); news = true; if (g === now) finish(); } }
  if (news) saveSoon();
  now = choose(); follow(); if (begun) { let n = 0; for (const g of list) if (g === now || (open(g) && g.ready() && n++ < 3)) lookAhead(g); }
  if (shown && !doneT && !line.classList.contains('done')) {
    const of = shown.of && shown.of(), text = say(shown.says), at = line.querySelector('span'); line.style.setProperty('--of', of ? Math.min(1, of[0] / of[1]).toFixed(3) : 0); if (at.textContent !== text) at.textContent = text;
  }
  if (panelOpen) drawPage();
}

// ── Where things lie ───────────────────────────────────────────
let lands = null;
/** The places on the planet rich in each good, on the climate's grid: worked out once, the first time somebody asks. `thin`: how much farther off one counts that is only a corner of such a country (m): in the midst of it there are more veins. */
function landsOf(key) {
  if (!lands) {
    lands = {}; const all = Array.from({ length: CW * CH }, (_, n) => cellGoods(PLANET, n));
    all.forEach((g, n) => {
      if (!g) return; const j = Math.floor(n / CW), i = n - j * CW, lat = rowLat(j, CH), lon = colLon(i, CW); let out = null;
      for (const k in g) if (g[k] > RICH) {
        let m = 0; for (let b = Math.max(0, j - 1); b <= Math.min(CH - 1, j + 1); b++) for (let a = -1; a <= 1; a++) { const q = all[b * CW + (i + a + CW) % CW]; if (q) m += q[k] / 9; }
        (lands[k] = lands[k] || []).push({ lat, lon: lon - PLANET.home.lon, out: out || (out = outAt(lat, lon)), land: landId(lat, lon), thin: 3000 * (1 - m) });
      }
    });
  }
  return lands[key] || [];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], EMPTY = Math.cos(1300 / BALL), barren = {}; // (barren: where you have been for a thing, and there was none; as ways out of the ball)
/** How much farther off a country counts that lies over the sea, as long as you have nothing to cross it with (m): what a boat costs you, in days, takes you about as far by land. */
const OVER = 10000, crosses = () => machine('sailboat', 'balloon', 'seaplane', 'jet', 'supersonic');
/** The nearest country rich in a good (core/goods.js GOODS), seen from a spot: `{ lat, lon (east of home), land (which of PLANET.lands), far (m) }`, or null if there is none. */
export function landOf(key, x = player.x, z = player.z, sea = crosses() ? 0 : OVER) {
  const p = latLon(x, z), o = outAt(p.lat, p.lon + PLANET.home.lon), own = landId(p.lat, p.lon + PLANET.home.lon), not = barren[key] || []; let best = null, least = Infinity, far = 0;
  for (const c of landsOf(key)) { const d = BALL * Math.acos(Math.min(1, dot(c.out, o))), s = d + c.thin + (c.land === own ? 0 : sea) + (not.some((q) => dot(q, c.out) > EMPTY) ? 9000 : 0); if (s < least) { least = s; best = c; far = d; } }
  return best && { lat: best.lat, lon: best.lon, land: best.land, far };
}
// A country rich in a thing is only a guess, a vein is a fact. So the land about you is looked over first, whatever the countries say: for the nearest vein with something left in it, a square a frame (one asked for the
// first time takes a millisecond or two). Until 2026-12-26 that was done only within 1600 m of such a country, and whoever lived by a seam of coal was sent 2.4 km off for it.
const hunts = {}, ROUND = []; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) ROUND.push([i, j, Math.hypot(i, j)]); ROUND.sort((a, b) => a[2] - b[2]);
const outHere = () => { const p = latLon(player.x, player.z); return outAt(p.lat, p.lon + PLANET.home.lon); }, FRESH = Math.cos(900 / BALL);
/** The nearest vein of a thing within some 1200 m of you; null: there is none; undefined: the land about you has not been looked over for it yet (that takes a second or three). Looked for as long as somebody asks. */
function veinBy(key) {
  const H = hunts[key] || (hunts[key] = { over: false, n: 0, v: null, out: null }); H.asked = 3;
  if (!H.out || dot(H.out, outHere()) < FRESH) return aloft() || swift() ? null : undefined; // (so high or so fast nobody looks: then the country has to do)
  return H.v && leftOf(H.v.id, H.v.all) > 0 ? H.v : null;
}
function hunt(dt) {
  if (aloft() || swift()) return;
  for (const key in hunts) {
    const H = hunts[key]; if (!(H.asked > 0)) continue; H.asked -= dt;
    if (H.folds !== folds || !(Math.hypot(H.x - player.x, H.z - player.z) < 300) || (H.over && H.v && leftOf(H.v.id, H.v.all) <= 0)) Object.assign(H, { x: player.x, z: player.z, folds, n: 0, best: null, d: Infinity, over: false });
    for (let k = 0; k < 9 && !H.over; k++) {
      const q = ROUND[H.n++]; if (!q || (q[2] - 1.5) * VEIN_CELL > H.d) { H.over = true; H.out = outHere(); H.v = H.best && keep({ id: H.best.id, all: H.best.all, x: H.best.x, z: H.best.z }); break; }
      const cx = Math.floor(H.x / VEIN_CELL) + q[0], cz = Math.floor(H.z / VEIN_CELL) + q[1], had = veinKnown(cx, cz), v = veinOf(cx, cz), d = v && v.good === key && leftOf(v.id, v.all) > 0 ? Math.hypot(v.x - H.x, v.z - H.z) : Infinity;
      if (d < H.d) { H.d = d; H.best = v; } if (!had) return; // (one a frame that has to be worked out)
    }
  }
}
/** What a goal will ask of the land is looked for ahead of it, so that it is known when you ask. */
function lookAhead(g) { const id = g && g.pic && g.pic.item; if (VEINS[id]) veinBy(id); else if (g && g.id === 'eat') nearestBerries(player.x, player.z); else if (g && g.offers && g.offers[0].startsWith('make:')) forIt(g.offers[0].slice(5)); }
const km = (m) => (m < 95 ? `${Math.max(1, Math.round(m / 10)) * 10} m` : m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} km`);
/** "To the south-east, 14 km" from where you are, or ''. */
export function wayText(t) { if (!t) return ''; const f = wayFrom(player.x, player.z, t.x, t.z).far; return f < 14 ? 'Here' : `To the ${wayTo(player.x, player.z, t.x, t.z)}${overSea(t) ? ' over the sea' : ''}, ${km(f)}`; }
let afresh = false; // (while the mark itself is looked after: `follow`)
/** The place of a thing of the land that a mark is leading you to, as long as something is left there; or null. */
const marked = (key) => { const T = tracked(), w = T && told && told.id === T.id && told.w; return w && w.key === key && !(w.vein && leftOf(w.vein, w.all) <= 0) ? { ...w, x: T.x, z: T.z } : null; };
/**
 * Where to go for a thing of the land: to the nearest vein of it, about you or among those you have come upon; else to the nearest country rich in it. `{ x, z, name, key, vein (its id) or land (the country, as a way out of the ball) }`;
 * null if there is none, or as long as the land about you is still being looked over: better nothing for a second or two than something that is not so.
 * While a mark leads you to one, that is the place, whoever asks. (Every page said what was nearest at the moment, and the compass went on to where it had been: a player had three places for the same ore, 2026-12-27.)
 */
export const landSpot = (key) => (!afresh && marked(key)) || seek(key);
/** The nearest country rich in a thing, as a place to go to; or null. */
const country = (key) => { const L = landOf(key), s = L && spotOf(placeAt(L.lat, L.lon)); return s && { x: s.x, z: s.z, name: ITEM[key].name, key, land: outAt(L.lat, L.lon + PLANET.home.lon) }; };
function seek(key) {
  const by = veinBy(key); if (by === undefined) return null; const L = landOf(key); let best = null, near = Infinity;
  for (const v of [by, ...taken.known.filter((q) => q.good === key && leftOf(q.id, q.all) > 0)]) { const f = v ? wayFrom(player.x, player.z, v.x, v.z).far : Infinity; if (f < near) { near = f; best = v; } }
  if (best && (!L || near < L.far + 1500)) return { x: best.x, z: best.z, name: VEINS[key].name, key, vein: best.id, all: best.all }; if (!L) return null;
  const land = outAt(L.lat, L.lon + PLANET.home.lon);
  if (L.far < 400 && !by && hunts[key].over) { const B = barren[key] || (barren[key] = []); if (!B.some((q) => dot(q, land) > EMPTY)) B.push(land); } // (you have come, and there is none: on to the next country)
  return country(key);
}
let led = null, after = 0, told = null; // (the goal's mark as it was last; how many looks more it is followed when you have come to it, which ends a mark: features/waypoints.js; and what it stands on: { id, w (as `where` gave it), far (how far that was) })
const farTo = (p) => wayFrom(player.x, player.z, p.x, p.z).far;
/** Mark the nearest shore of the sea where a boat can lie. False if there is none. */
export function showSea() { const q = seaShore(player.x, player.z); if (q) track({ id: 'sea', name: 'The sea', x: q.x, z: q.z }); return !!q; }
/** Mark where a thing of the land is to be had, as the page of goals does it. False if there is none. */
export function showLand(key) { if (marked(key)) return true; const w = landSpot(key) || country(key); if (w) { mark(forLand(key), w); led = tracked(); after = 30; } return !!w; } // (while the land about you is still being looked over: to the country, and on from there: follow)
/** Mark where a goal leads. False if that is nowhere just now. */
export function showGoal(id) { const g = list.find((q) => q.id === id), w = g && placeFor(g); if (w) { mark(g, w); led = tracked(); after = 30; } return !!w; }
/** Does the compass lead to this thing of the land, or to this goal? */
export const ledTo = (what) => { const T = tracked(); return !!marked(what) || (!!T && T.id === 'goal:' + what); };
/** The mark of a thing of the land that no goal has asked for: it goes on from the country to the vein, and ends there. */
const forLand = (key) => ({ mark: 'land:' + key, says: ITEM[key].name, where: () => landSpot(key) }), markOf = (g) => g.mark || 'goal:' + g.id;
/** Set a goal's mark. */
function mark(g, w) { const id = markOf(g); track({ id, name: w.name || say(g.says), x: w.x, z: w.z }); told = { id, w, far: farTo(w) }; }
/** Does the mark go from where it stands to another place? On to the next thing, or where a vein is used up or a country barren: yes. Else only to what is nearer to you, and never back to what lies behind you when you have walked a good way toward it. */
function moves(w) {
  const was = told && told.id === led.id && told.w; if (!was || !was.key || was.key !== w.key) return true;
  if (was.vein ? leftOf(was.vein, was.all) <= 0 : (barren[was.key] || []).some((q) => dot(q, was.land) > EMPTY)) return true;
  const a = wayFrom(player.x, player.z, led.x, led.z), b = wayFrom(player.x, player.z, w.x, w.z); if (told.far - a.far > 250 && a.x * b.x + a.z * b.z < 0) return false;
  return b.far < a.far - 10 || (!!was.land && a.far < 300);
}
/** The mark you follow goes with its goal: from the country to the vein, from the shore to the bench, also when you have come to it and the goal is not done yet; and it is gone when the goal is done. */
function follow() {
  const T = tracked(); if (T) { led = T; after = 30; if (told && told.id === T.id && told.w.vein && !mine().star && farTo(T) < 260 && !anyPanelOpen()) { mine().star = 1; saveSoon(); toast('A star of light hangs over every find. Walk to this one.', 6); } } else if (!led || !after-- || (after === 29 && farTo(led) > 14)) { led = null; return; } // (let go of far from it: you did not want it any more)
  const g = led.id.startsWith('land:') ? T && forLand(led.id.slice(5)) : led.id.startsWith('goal:') && list.find((q) => 'goal:' + q.id === led.id); if (!g || (!g.mark && !open(g))) { if (g && T) track(null); led = null; return; }
  let w; afresh = true; try { w = g.where(); } finally { afresh = false; } if (w && wayFrom(led.x, led.z, w.x, w.z).far > 15 && moves(w)) { const was = told && told.w; mark(g, w); if (was && was.land && w.vein && !anyPanelOpen()) toast(`${w.name}, seen from here: ${wayText(w).replace(/^T/, 't')}. The mark leads there now.`, 6); }
}
/** Where a goal leads just now: where its mark stands, if you follow it. */
const placeFor = (g) => { const T = tracked(); if (T && told && T.id === 'goal:' + g.id && told.id === T.id) return { ...told.w, x: T.x, z: T.z }; const m = made(g); return m && m.h < 1.5 ? at(m.at, `Your ${builtKind(m.at.kind).name.toLowerCase()}`) : g.where(); };

/** The place the goal at hand leads to, or null (what the workshop advises to build goes by the way there: features/ways.js). */
export const goalSpot = () => (now ? placeFor(now) : null);

// ── The goals themselves ───────────────────────────────────────
const tool = (name) => packView().some((it) => it && it.type === 'tool' && String(it.key).includes(name)), low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const stands = (kind) => builtOf(kind).length > 0, machine = (...kinds) => (store.machines || []).some((m) => kinds.includes(m.kind));
const AIRCRAFT = ['supersonic', 'jet', 'seaplane'];
/** An aeroplane of yours, or undefined. */
const wings = () => (store.machines || []).find((m) => AIRCRAFT.includes(m.kind));
/** The fastest thing you have that flies, or undefined. */
const fleet = () => ['supersonic', 'jet', 'seaplane', 'balloon'].find((k) => machine(k));
/** How to come by the first thing that is still missing of a cost: "Cloth: made at the workbench, of 3 flax. Flax: from grassland and mild lands, to the south, 250 m." */
export function comeBy(short, deep = 0) {
  const id = Object.keys(short)[0], it = id && ITEM[id]; if (!it) return ''; const r = madeBy(id);
  if (!r) { const way = VEINS[id] ? wayText(landSpot(id)) : ''; return `${it.name}: ${low((it.says || '').split('.')[0])}${way ? `, ${low(way)}` : ''}.`; }
  const at = r.at === 'hand' ? 'by hand' : r.at === 'fire' ? 'over a fire' : `at the ${builtKind(r.at).name.toLowerCase()}${stands(r.at) ? '' : ' (you have none yet)'}`, next = deep ? '' : comeBy(shortOf(r.cost), 1);
  return `${it.name}: made ${at}, of ${costText(r.cost)}.${r.power ? ' That takes power.' : ''}${next ? ' ' + next : ''}`;
}
/** What a recipe still wants from you, in words; what of it lies in a chest of yours further off; and how to come by the first of the rest. */
const lacks = (id) => {
  const r = recipeOf(id); if (!r || !r.cost) return ''; const m = shortOf(r.cost); if (!Object.keys(m).length) return `It takes ${costText(r.cost)}, and you have it all.`;
  const by = laidBy(m), rest = by ? Object.fromEntries(Object.entries(m).map(([k, n]) => [k, n - (by.has[k] || 0)]).filter(([, n]) => n > 0)) : m;
  return `Still missing: ${costText(m)}.${by ? ` In ${by.it.near ? `the hold of your ${by.it.name.toLowerCase()}` : 'your chest'}, ${km(by.far)} to the ${wayTo(player.x, player.z, by.it.x, by.it.z)}, ${Object.keys(rest).length ? `you have ${costText(by.has)} of it` : 'you have all of it'}.` : ''} ${comeBy(rest)}`;
};
/** A long way on foot: what one does before it. */
const longWalk = (w) => (w && !calm() && !(store.machines || []).length && wayFrom(player.x, player.z, w.x, w.z).far > 1200 ? ' It is a long walk: drink before you go, and take something to eat along.' : '');
/** Where a goal further on will take you, if it is a thing of the land: you may pass it now, or build where it lies. */
const lies = (g) => (g.pic && VEINS[g.pic.item] && g.ready() ? wayText(g.where()) : '');
/** Where the first thing of the land lies that a recipe still wants, as a mark; or null. */
const forIt = (id) => { const r = recipeOf(id), raw = r ? rawOf(shortOf(r.cost)).raw : {}, key = Object.keys(raw).find((k) => VEINS[k] && have(k) < raw[k]); return key ? landSpot(key) : null; };
const at = (it, name) => (it ? { x: it.x, z: it.z, name } : null), theStation = (kind) => { const it = builtOf(kind).sort((a, b) => wayFrom(player.x, player.z, a.x, a.z).far - wayFrom(player.x, player.z, b.x, b.z).far)[0]; return at(it, it && `Your ${builtKind(kind).name.toLowerCase()}`); };

/** What the rocket is made of that no mild northern land has, and where it comes from. */
export const FAR = { sand: 'from the desert', copper: 'from young mountains', rubber: 'from the rainforest', bauxite: 'from the rainforest', sulphur: 'from a volcano', obsidian: 'from a volcano', titanium: 'from the high mountains', crystal: 'from the caves of the mountains', oil: 'from a warm coast', ice: 'from the poles' };
/** What only a tool of steel gets out (features/gather.js HOW, `hard`). */
const STEEL = new Set(['titanium', 'obsidian', 'crystal']);
let takes = null;
/** How much of a thing the rocket takes, with the stations and the power without which it cannot be built; and how much you have gathered in all (or have at hand). */
const costs = (list) => { const sum = {}; for (const r of list) for (const id in r ? r.cost : {}) sum[id] = (sum[id] || 0) + r.cost[id]; return sum; }, BUILDS = ['still', 'lab', 'splitter', 'windmill'];
const wanted = (key) => { if (!takes) takes = rawOf(costs([...recipes('pad'), ...BUILDS.map(recipeOf)])).raw; return Math.max(4, Math.ceil(takes[key] || 0)); };
/** How much of a thing is still to be brought: for what of the rocket and of those stations does not stand yet, less all you own, in whatever form and wherever it lies. (What had gone into a seaplane counted as brought, and the ore for the tanks was ticked off.) */
let ask = null, askAt = -9;
const still = (key) => { if (!ask || Math.abs(clock - askAt) > 0.4) { askAt = clock; const up = (store.rocket && store.rocket.done) || []; ask = rawOf(costs([...recipes('pad').filter((r) => !up.includes(r.id.replace('rocket-', ''))), ...BUILDS.filter((id) => !(stands(id) || (id === 'windmill' && stands('waterwheel')))).map(recipeOf)]), owned()).raw; } return takes && takes[key] ? Math.ceil(ask[key] || 0) : Math.max(0, wanted(key) - (taken.got[key] || 0)); };
const got = (key) => Math.max(0, wanted(key) - still(key)), enough = (key) => wanted(key) > 0 && still(key) <= 0;
/** " Look for beds of rusty red stone.", or ''. */
const lookFor = (key) => (VEINS[key] && !everHad(key) ? ` Look for ${VEINS[key].looks}.` : '');
/** What there is to say of a far land's good. */
function ofLand(key) {
  const L = landOf(key), c = L && countryOf(PLANET, L.lat, L.lon + PLANET.home.lon), cold = c && (c.warm + c.cold) / 2 - c.high * LAPSE < 2;
  return `${ITEM[key].says}${lookFor(key)} ${STEEL.has(key) && !have('pick-steel') ? 'Only a steel pick gets it out: make one at the workbench. ' : ''}${cold && !needs.clothes ? 'It is cold there: make warm clothes first, at the workbench. ' : ''}The rocket, and what builds it, take ${wanted(key)} of it${got(key) ? `: ${still(key)} still to bring` : ''}.`;
}

/** Is there sea within some 60 m of you? */
function bySea() { for (const r of [15, 30, 45, 60]) for (let k = 0; k < 12; k++) { const x = player.x + Math.sin(k * Math.PI / 6) * r, z = player.z + Math.cos(k * Math.PI / 6) * r; if (seaAt(x, z) > 0.02 && waterAt(x, z) !== null) return true; } return false; }
const berths = new Map(); // (can a boat lie by a workbench? By its id, looked for once)
/** The workbench at which a boat can be built (machines/recipes.js: with the open sea within 150 m of it), or null. */
const benchBySea = () => builtOf('bench').find((b) => { if (!berths.has(b.id)) { if (wayFrom(player.x, player.z, b.x, b.z).far > 400) return false; berths.set(b.id, !!berthFor('sailboat', b.x, b.z, 150, true)); } return berths.get(b.id); }) || null;

const eye = new Vector3();
/** Is the rock in your view just now (as a star, a disc or more)? */
const inView = () => doom.on && doom.dir.y > 0.02 && (cur.stars > 0.25 || doom.size > 0.008) && wx.cloud < 0.75 && camera.getWorldDirection(eye).dot(doom.dir) > Math.cos(0.19 + doom.size);
/** Where it stands: "in the south-west". */
const itsWay = () => wayTo(player.x, player.z, player.x + doom.dir.x * 60, player.z + doom.dir.z * 60);
const names = (keys) => { const n = keys.map((k) => ITEM[k].name.toLowerCase()); return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0]; }, cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function theGoals() {
  addGoal({ id: 'eat', order: 110, says: 'Find something to eat', more: `Berries grow where the woods end, on the bushes with a glint over them. Once you are hungry, ${byHand('F eats what you carry', 'you can eat what you carry')}.`, pic: 'berries', skip: calm, offers: ['eat', 'gather:berry', 'gather:gift', 'fish-cast'], done: () => raised.food !== undefined || ['berries', 'fish', 'cooked', 'bread', 'soup', 'ration'].some((id) => have(id) > 0), where: () => { const b = nearestBerries(player.x, player.z); return b ? { x: b.x, z: b.z, name: 'Berries', key: 'berries' } : null; } });
  addGoal({ id: 'drink', order: 120, says: 'Drink from the lake', more: 'Any lake or river will do. Stand at the edge of it.', pic: 'water', skip: calm, offers: ['drink', 'drink-flask'], done: () => raised.water !== undefined });
  addGoal({ id: 'axe', order: 130, says: 'Make a stone axe', more: () => `Break branches off a tree and pieces off a boulder${byHand(': E, close by them. Then N shows', ', close by them. Then the workshop, under ☰, shows')} what you can make. ${lacks('axe-stone')}`, pic: 'axe', offers: ['gather:tree', 'gather:rock', 'gather:kerb', 'make:axe-stone'], done: () => tool('axe') });
  addGoal({ id: 'fire', order: 140, says: 'Light a fire', more: 'There is a ring of stones for it by the lake. A fire keeps the cold off, and cooks what you catch.', pic: 'fire', offers: ['campfire'], done: () => here.fire > 14 });
  addGoal({ id: 'sleep', order: 160, says: 'Sleep until the morning', more: 'In your tent, or beside a fire. The night is gone at once.', pic: 'night', skip: calm, offers: ['sleep', 'sleep-tent', 'sleep-aboard', 'sleep-sailing'], ready: () => needs.sleep < 0.4 || (needs.sleep < 0.72 && evening()) }); // (features/sleep.js marks it)

  addGoal({ id: 'star', order: 150, part: 'dome', says: 'Find the star that was not there before', more: () => (doom.dir.y > 0.02 && cur.stars > 0.25 ? `It is a little orange, and stands in the ${itsWay()} now. Look up at it.` : 'It is a little orange, and is up on clear evenings.'), pic: 'star', skip: noRock, offers: ['lie'], ready: () => doom.dir.y > 0.05 && cur.stars > 0.3 && wx.cloud < 0.6, done: inView });
  addGoal({ id: 'dome', order: 210, part: 'dome', says: 'Go up to the old dome on the hill', more: 'Somebody watched the stars from there. A path leads up to the door.', pic: 'dome', done: () => { const s = domeSite(); return Math.hypot(player.x - s.x, player.z - s.z) < 13; }, where: () => at(domeSite(), 'The old dome on the hill') });
  addGoal({ id: 'scope', order: 220, part: 'dome', says: 'Look through the telescope', more: 'It still turns after something in the sky.', pic: 'scope', offers: ['telescope'], where: () => at(domeSite(), 'The old dome on the hill') });

  addGoal({ id: 'bench', order: 310, part: 'work', says: 'Build a workbench', more: () => `${byHand('N, then Build', 'The workshop, under ☰, then Build')}. ${lacks('bench')}`, pic: 'bench', offers: ['make:bench'], done: () => stands('bench') });
  addGoal({ id: 'pick', order: 320, part: 'work', says: 'Make a pick', more: () => `With a pick you get at what lies in the rock. A shovel for clay and a sickle for flax are made the same way. ${lacks('pick-stone')}`, pic: 'pick', offers: ['make:pick-stone'], done: () => tool('pick') });
  addGoal({ id: 'furnace', order: 330, part: 'work', says: 'Build a furnace', more: () => `It melts ore. ${tool('shovel') ? '' : 'Clay can be dug by hand, with a shovel twice as fast. '}${lacks('furnace')}`, pic: 'furnace', offers: ['make:furnace'], done: () => stands('furnace'), where: () => forIt('furnace') });
  addGoal({ id: 'iron', order: 340, part: 'work', says: 'Find iron ore', more: () => `${ITEM.iron.says}${lookFor('iron')} The old survey stones tell what lies in the land about them.`, pic: { item: 'iron' }, done: () => everHad('iron'), where: () => landSpot('iron') });
  addGoal({ id: 'coal', order: 350, part: 'work', says: 'Find coal', more: () => `${ITEM.coal.says}${lookFor('coal')}${stands('furnace') ? ' Your furnace can come along: take it down, and you have all of it back.' : ''}`, pic: { item: 'coal' }, done: () => everHad('coal'), where: () => landSpot('coal') });
  addGoal({ id: 'steel', order: 360, part: 'work', says: 'Melt iron and coal into steel', more: () => `At the furnace. Every machine begins with it. ${lacks('steel')}`, pic: { item: 'steel' }, offers: ['make:steel'], done: () => everHad('steel'), where: () => theStation('furnace') });
  addGoal({ id: 'flax', order: 370, part: 'work', says: 'Gather flax', more: () => `${ITEM.flax.says}${lookFor('flax')} A bicycle wants rope, a boat a sail, and you warm clothes.`, pic: { item: 'flax' }, done: () => everHad('flax'), where: () => landSpot('flax') });
  addGoal({ id: 'wheels', order: 380, part: 'work', says: 'Build a bicycle', more: () => `On a trail it is more than twice as fast as you can run. ${lacks('bicycle')}`, pic: 'wheels', offers: ['make:bicycle'], done: () => (store.machines || []).length > 0, where: () => forIt('bicycle') || theStation('bench') });

  // What the rocket wants from far lands, the nearest first as seen from home; and what of it lies over the sea. At least three of them lie nowhere on the land you wake in (core/seedcheck.js); only a world asked for by its name may have it all there: then nothing sends you over the sea, and a boat is just the quicker way.
  const far = Object.keys(FAR).map((key) => [key, landOf(key, HOME.x, HOME.z, OVER)]).filter(([, L]) => L).sort((a, b) => a[1].far - b[1].far), land = landId(PLANET.home.lat, PLANET.home.lon);
  const over = far.filter(([, L]) => L.land !== land).map(([key]) => key), place = (key) => 510 + far.findIndex(([k]) => k === key), fly = far.find(([, L]) => L.far > 8000), noBoat = () => !over.length && far.filter(([key]) => enough(key)).length > far.length / 2;
  addGoal({ id: 'sea', order: 400, part: 'sea', says: 'Go down to the sea', more: () => `${over.length ? `There is ${names(over)} on other shores.` : 'A boat is fast, and carries as much again as you do.'} It is built where it is to float, at a workbench by the sea: take along what it is made of. ${lacks('sailboat')}`, pic: 'shore', offers: ['make:sailboat'], skip: noBoat, done: () => bySea() || (now && now.id === 'sea' && (seaShore(player.x, player.z) || { d: 1e9 }).d < 60) || crosses(), where: () => at(seaShore(player.x, player.z), 'The sea') });
  addGoal({ id: 'boat', order: 410, part: 'sea', says: 'Build a sailing boat', more: () => `${benchBySea() ? 'At the workbench by the sea.' : `The workbench must stand by a flat shore, within 150 m of the sea: set up another one down there (${costText(recipeOf('bench').cost)}).`} ${lacks('sailboat')}`, pic: 'boat', offers: ['make:sailboat'], skip: noBoat, done: crosses, where: () => { const b = benchBySea(); return b ? at(b, 'Your workbench by the sea') : at(seaShore(player.x, player.z), 'The sea'); } });
  addGoal({ id: 'sail', order: over.length ? place(over[0]) - 0.2 : 420, part: 'sea', says: 'Cross the sea to another land', more: () => `${cap(names(over))}: the nearest is there. The trade winds blow west near the equator, and the westerlies bring you home.`, pic: 'globe', skip: () => !over.length, done: () => { const c = continentAt(player.x, player.z); return !!c && c.id !== land && seaAt(player.x, player.z) < 0.05 && (c.continent || far.some(([, L]) => L.land === c.id)); }, where: () => landSpot(over[0]) }); // (on its shore; and a bare islet is no land)
  addGoal({ id: 'fast', order: fly ? place(fly[0]) - 0.4 : 590, part: 'lands', says: 'Build something faster', more: () => `A balloon is made at the workbench, and goes with the wind. A buggy, a seaplane and a jet have engines: those are built in a machine shop${stands('machineshop') ? '' : ` (${costText(recipeOf('machineshop').cost)})`}. The faster you are, the more of the days are left; and what you have built you can take apart again where it was made, down to the last bolt.`, pic: 'plane', skip: () => far.every(([key]) => enough(key)), done: () => machine('buggy', 'balloon', 'seaplane', 'jet', 'supersonic') });
  // (nothing said that one can fly, nor what for: a player with a boat and a buggy was sent twenty kilometres over the sea, and told to build skates, 2026-12-27)
  addGoal({ id: 'fly', order: 505.5, part: 'lands', says: () => (wings() ? 'Learn to fly' : 'Build a seaplane, and fly'), more: () => (wings() ? `Get into your ${kindOf(wings().kind).name.toLowerCase()} and go flat out: it lifts off by itself when it is fast enough. Fill it up before you go.` : `It is over hills and sea in hours where a boat takes days, and comes down on any open water. It is built in a machine shop within 150 m of such water${stands('machineshop') ? '' : ` (${costText(recipeOf('machineshop').cost)})`}. ${lacks('seaplane')}`), pic: 'plane', offers: ['make:seaplane'], skip: () => !fly || far.every(([key]) => enough(key)), ready: () => !!wings() || ['bauxite', 'copper', 'sand'].every(everHad), done: () => ride.on && ride.air && AIRCRAFT.includes(ride.kind.id) && ride.alt > 12, where: () => { const w = wings(); return w ? at(w, `Your ${kindOf(w.kind).name.toLowerCase()}`) : forIt('seaplane') || theStation('machineshop'); } });
  far.forEach(([key]) => addGoal({ id: 'land-' + key, order: place(key), part: 'lands', says: `Bring back ${ITEM[key].name.toLowerCase()}`, more: () => ofLand(key), pic: { item: key }, of: () => [got(key), wanted(key)], done: () => enough(key), where: () => landSpot(key) }));
  // last of all, so that it is the one to do when all the others wait: hours in which the rocket's parts are in the making and nothing needs you. (Nothing here sent anybody round the world, which the game is named after; a player who
  // went of their own accord called it the best of all, 2026-12-27)
  addGoal({ id: 'round', order: 790, part: 'lands', says: 'Go once round the world', more: () => { const id = fleet(), G = GO[id]; return `Straight on to the east or the west, on and on, until your own lake lies before you again. In the old novel it took eighty days${!G ? '' : G.drifts ? '; with the balloon it takes as long as the wind likes' : `; with ${kindOf(id).the} it takes ${G.air > 100 ? 'less than one' : 'about two'}`}.`; }, pic: 'globe', ready: () => !!fleet(), done: () => !!(store.round && store.round.done && store.round.done.length) });
  // as soon as you have brought what they are made of: the stations without which the rocket's parts cannot be made
  const station = (id, order, says, more, pic, after, rest) => addGoal(Object.assign({ id, order, part: 'work', says, more: () => `${more} ${lacks(id)}`, pic, offers: [`make:${id}`], ready: () => after.every((k) => !far.some(([q]) => q === k) || enough(k)), done: () => stands(id), where: () => forIt(id) }, rest));
  station('still', 501, 'Build a still', 'It cooks rubber with sulphur, for all that must be tight, and boils fuel out of oil.', { item: 'seal' }, ['copper']);
  station('lab', 502, 'Build a laboratory', 'Crystal and wire become things there that can count.', { item: 'circuit' }, ['copper', 'sand']);
  station('windmill', 503, 'Set up a windmill', 'To split ice takes power. Set it where the wind blows; or set a water wheel into a river.', 'mill', ['copper', 'sand', 'crystal'], { done: () => stands('windmill') || stands('waterwheel') });
  station('splitter', 504, 'Build a splitter', 'It makes hydrogen and oxygen out of clean ice, and must stand within 60 m of the windmill. To fill the tanks of the rocket it works 60 hours; two of them, 30.', { item: 'hydrogen' }, ['copper', 'sand', 'crystal'], { done: () => builtOf('splitter').some((s) => builtNear(s.x, s.z, 60, (q) => q.kind === 'windmill' || q.kind === 'waterwheel').length > 0), where: () => forIt('splitter') || theStation('windmill') || theStation('waterwheel') });
}

// ── The page ───────────────────────────────────────────────────
let panelOpen = false, drawn = '';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const picOf = (g) => { const box = el('div', 'g-pic'); box.innerHTML = g.pic && g.pic.item ? `<div class="g-item">${iconOf(g.pic.item)}</div>` : g.pic && g.pic.make ? `<div class="g-item">${faceOf(recipeOf(g.pic.make))}</div>` : picture(g.pic); hang(box); return box; };
function drawPage() {
  const S = mine(), body = $('goalsBody'), left = list.filter((g) => g !== now && open(g)), next = [...left.filter((g) => g.ready()), ...left.filter((g) => !g.ready())], W = now && placeFor(now), way = wayText(W), long = way && wayTells(W), more = now && moreOf(now), foot = (g) => waitsFor(g) || lies(g), to = (g) => (g.ready() && !waitsFor(g) ? placeFor(g) : null), key = [now && now.id, more, way, long, W && W.key, Object.keys(S.done).length, next.slice(0, 3).map((g) => g.id + (foot(g) || wayText(to(g)))), dayNow(), tracked() && tracked().id].join('|');
  $('goalsSum').textContent = noRock() ? `Day ${dayNow()}` : `Day ${dayNow()} · ${daysLeft() === 1 ? 'the last' : daysLeft() + ' left'}`;
  if (key === drawn) return; drawn = key;
  const parts = [];
  if (now) {
    const card = el('div', 'g-now'), t = el('div'), h = el('h3', '', say(now.says)); t.append(h, el('p', '', more + longWalk(W)));
    if (W && way) { const row = el('p', 'g-way'), on = ledTo(now.id) || (W.key && ledTo(W.key)), b = el('button', 'btn', on ? 'Shown on the compass' : 'Show me the way'); b.type = 'button'; b.disabled = !!on; b.addEventListener('click', () => { mark(now, W); follow(); drawn = ''; drawPage(); }); row.append(el('span', '', `${W.name ? `${cap(W.name)}: ${low(way)}` : way}.`), b); t.append(row); if (long) t.append(el('p', 'g-long', long)); if (W.key) t.append(el('p', 'g-long', W.land ? 'That is a land rich in it. When you come near, the mark goes on to a find, and a star of light hangs over that.' : 'A star of light hangs over every find, and is seen from 300 m.')); }
    card.append(picOf(now), t); parts.push(card);
  } else parts.push(el('p', 'g-none', 'Nothing presses. Go and look round.'));
  const soon = next.slice(0, 3); if (soon.length) { const ul = el('ul', 'g-next'); soon.forEach((g) => {
    const li = el('li'), W2 = to(g), what = foot(g) || (W2 && `${W2.name ? `${cap(W2.name)}: ${low(wayText(W2))}` : wayText(W2)}`), all = [picOf(g), el('span', '', say(g.says))]; if (what) all.push(el('small', '', what));
    if (W2 && wayText(W2) !== 'Here') { const on = ledTo(g.id) || (W2.key && ledTo(W2.key)), b = el('button'); b.type = 'button'; b.disabled = !!on; b.append(...all, el('small', 'way', on ? 'Shown on the compass' : 'Show me the way')); b.addEventListener('click', () => { mark(g, W2); follow(); drawn = ''; drawPage(); }); li.append(b); } else li.append(...all);
    ul.append(li);
  }); parts.push(el('h4', '', 'After that'), ul); }
  const done = list.filter((g) => S.done[g.id]); if (done.length) { const box = el('div', 'g-done'); for (const p in PARTS) { const of = done.filter((g) => g.part === p); if (!of.length) continue; const all = list.filter((g) => g.part === p && (S.done[g.id] || !g.skip())).length, row = el('p'); row.append(el('b', '', PARTS[p]), document.createTextNode(` ${of.map((g) => say(g.says)).join(' · ')}`)); row.title = `${of.length} of ${all}`; box.append(row); } parts.push(el('h4', '', 'Done'), box); }
  body.replaceChildren(...parts);
}
function build() {
  const p = el('section', 'panel goals'); p.id = 'goalsPanel'; p.dataset.exclusive = '1'; p.hidden = true; p.setAttribute('aria-label', 'What to do now');
  p.innerHTML = '<header><h2>What to do now</h2><span class="sum" id="goalsSum"></span><button type="button" class="close" aria-label="Close">×</button></header><div id="goalsBody"></div>';
  document.body.insertBefore(p, $('mapPanel')); p.querySelector('.close').addEventListener('click', () => togglePanel('goalsPanel', false));
  line = el('button', 'goal auto-hide off'); line.id = 'goalLine'; line.type = 'button'; line.title = 'What to do now (O)'; line.innerHTML = '<i aria-hidden="true"></i><span></span><kbd>O</kbd>'; line.addEventListener('click', (e) => { togglePanel('goalsPanel'); if (e.detail > 0) line.blur(); }); document.body.insertBefore(line, $('hint'));
  onPanel('goalsPanel', (on) => { panelOpen = on; drawn = ''; if (on) { now = choose(); drawPage(); p.scrollTop = 0; } }); // (from its top: it opened where it had been read to)
  bindKey('KeyO', () => togglePanel('goalsPanel')); // (it is in the menu as well: index.html)
}

let clock = 0; // (seconds of play, for what is reckoned anew only now and then)
export function initGoals() {
  if (line) return; build(); theGoals(); setAsked(() => now && now.offers);
  hooks.frame.push((dt) => {
    if (doneT > 0 && (doneT -= dt) <= 0) { doneT = 0; now = choose(); put(null); quietFor = Math.max(quietFor, 0.7); }
    clock += dt; if ((pollIn -= dt) <= 0) { pollIn = 0.5; poll(); } hunt(dt);
    if (keyStep >= 0) { firstKeys(dt); return; }
    if (!begun) begun = true; // (a visit that did not come by the opening)
    if (quietFor > 0) { quietFor -= dt; return; }
    if (!doneT && shown !== now) put(now);
  });
  registerCommand('goal', 'goal | goal <name or number>: done, and all before it | goal none: all undone', (a) => {
    const S = mine(), t = (a[0] || '').toLowerCase(); if (!t) return list.map((g, i) => `${String(i + 1).padStart(2)} ${S.done[g.id] ? '*' : ' '} ${g.id.padEnd(14)} ${say(g.says)}`);
    if (t === 'none') { store.goals = { done: {}, had: {} }; now = choose(); return 'None of them is done.'; }
    const at = /^\d+$/.test(t) ? +t - 1 : list.findIndex((g) => g.id === t); if (!list[at]) return 'No such goal.'; list.slice(0, at + 1).forEach((g) => { S.done[g.id] = S.done[g.id] || dayNow(); }); now = choose(); saveSoon(); return now ? `Now: ${say(now.says)}` : 'All done.';
  });
}
