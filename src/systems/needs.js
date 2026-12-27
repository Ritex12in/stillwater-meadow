// What your body needs (docs/around-the-world.md, step 4): food, water, warmth, sleep and air, each from 0 (nothing left)
// to 1. They fall by the game's clock, as fast as the land asks for: cold takes warmth, heat takes water, a high peak has
// little air. Nothing here ends the game. When one is low you are slower, and when one has been at nothing for a while you
// faint, and hours are gone. Time is the one thing you can run out of.
//
// What warms you or keeps the wind off says so itself (addWarmth, addShelter), and so does a place where you can wake after
// a faint (addHaven). This module holds the numbers and lets hours pass; what you see of it is in ui/needs.js, the meals
// are in features/meals.js, sleeping and fainting in features/sleep.js. Until they have begun (startNeeds), nothing falls.
import { lerp, smooth } from '../core/math.js';
import { hooks, seasonState } from '../core/state.js';
import { coldAt, heightAt, rawHeight, moistAt, yearAt, dryOf, latitudeAt } from '../core/shape.js';
import { aloft } from '../world/aloft.js';
import { chillNow } from '../core/year.js';
import { store, saveSoon } from './save.js';
import { daysGone, setDays } from './clock.js';
import { timeCtl, solar, wrap24 } from './time.js';
import { hoursToSpare } from './doom.js';
import { wx, updateWeather } from './weather.js';
import { activity } from './activity.js';
import { ITEM, pay } from './items.js';

/** Their names, in the order they are shown. */
export const NEEDS = ['food', 'water', 'warmth', 'sleep', 'air'];
/** The five of them as they are now, 0 to 1 (the world's save holds them), how wet you are, and whether you own warm clothes. */
export const needs = store.needs = Object.assign({ food: 0.9, water: 0.85, warmth: 1, sleep: 1, air: 1, wet: 0, clothes: 0 }, store.needs);

/** How long a full one lasts (hours of the game, awake and not running), and how much of it an ordinary day asks for (a night's sleep in it). */
const LASTS = { food: 32, water: 21, sleep: 28.8 }, ASKS = { food: 0.64, water: 0.93 };
/** How warm it must feel for you to keep your warmth, standing still in what you always wear (degrees C); and what else counts, in degrees. */
export const COSY = 12, WORTH = { clothes: 22, walk: 3, run: 7, wind: -7, wet: -6, fire: 36, bed: 8 };
/** From how high the air gets thin, and where there is none to speak of (m; a metre here is fifteen of Earth's). */
const THIN = [180, 480];
/** Hours at nothing before you faint, and what each is left at when you wake. */
const LAST_OUT = 1; export const WAKE_AT = 1 / 3;

/** "Calm journey" in the settings: no hunger, cold or thirst at all. */
export const calm = () => !!store.settings.calm;
export function setCalm(yes) { store.settings.calm = !!yes; if (yes) for (const k of NEEDS) needs[k] = 1; saveSoon(); }

// ── How warm it is ─────────────────────────────────────────────
/** The day's swing: -1 a little before sunrise, 1 in the middle of the afternoon. */
const swingOf = (hour) => { const t = wrap24(hour - 5); return t < 10 ? -Math.cos((Math.PI * t) / 10) : Math.cos((Math.PI * (t - 10)) / 14); };
/** How warm the air is at a place (degrees C), now or at another hour of today: the land's own warmth there at this time of the year, the hour's (dry air swings most, cloud holds it), and the rain's. `y`: how high you are, if off the ground. */
export function warmthAt(x, z, hour = timeCtl.hour, y = heightAt(x, z)) {
  const mean = 18 - 30 * chillNow(coldAt(x, z, y), seasonState.season, yearAt(x, z));
  return mean + lerp(4, 9, dryOf(moistAt(x, z))) * (1 - 0.7 * latitudeAt(x, z) ** 2) * (1 - 0.5 * wx.cloud) * swingOf(hour) - 3 * wx.rain - 2 * wx.snow;
}
const warmers = [], shelters = [], havens = [], fainters = [];
/** Something that warms: `fn(x, z)` gives how many degrees it adds there (0 for none). For a fire, `fireHeat(metres to it)`. The warmest counts. */
export const addWarmth = (fn) => { warmers.push(fn); };
export const fireHeat = (d) => WORTH.fire * smooth(9, 2, d);
/** Something to be inside of: `fn(x, z)` gives null, or `{ wind: how much wind and rain it keeps off (0..1), warm: degrees, bed: is there a bed, air: true if its air is its own }`. */
export const addShelter = (fn) => { shelters.push(fn); };
/** A place to wake at after a faint: `fn(x, z)` gives the nearest it has as `{ x, z, rot, name }`, or null. (features/sleep.js picks the nearest within 3 km.) */
export const addHaven = (fn) => { havens.push(fn); };
export const havensNear = (x, z) => havens.map((fn) => fn(x, z)).filter(Boolean);
/** Called after a faint with `{ why, hours, from, to }`. */
export const onFaint = (fn) => { fainters.push(fn); };
export const heatAt = (x, z) => warmers.reduce((m, fn) => Math.max(m, fn(x, z) || 0), 0);
export function shelterAt(x, z) { let best = null; for (const fn of shelters) { const s = fn(x, z); if (s && (!best || (s.warm || 0) + 10 * (s.wind || 0) > (best.warm || 0) + 10 * (best.wind || 0))) best = s; } return best; }

/**
 * How it is where you are: `air` (degrees C), `felt` (what your body makes of it: the wind, the wet, your clothes, a fire,
 * a roof, moving), `fire` (degrees a fire adds), `shelter`, `y` (how high), `work` (0 still, 1 walking, 2 running),
 * `asleep`, `dressed` (in your warm clothes).
 */
export const here = { air: 15, felt: 15, fire: 0, shelter: null, y: 0, work: 0, asleep: false, dressed: false };
/** What a body makes of the air `t`: see `here`. */
export function feltIn(t, { fire = 0, shelter = null, wind = wx.wind, wet = 0, work = 0, asleep = false, dressed = false }) {
  const s = shelter || { wind: 0, warm: 0 }, open = 1 - (s.wind || 0);
  const bare = t + (s.warm || 0) + WORTH.wind * wind * open + WORTH.wet * wet + (dressed ? WORTH.clothes : 0) + (asleep ? (s.bed ? WORTH.bed : 0) : work > 1 ? WORTH.run : WORTH.walk * work);
  return bare + Math.max(0, Math.min(fire, 25 - bare)); // (nobody sits closer to a fire than is pleasant)
}
/** What `h` hours do to a body `n` (the five needs) where it is as `e` says (see `here`). The whole rule is in here, so it can be tried in node. */
export function live(n, h, e) {
  const b = e.felt - COSY, s = e.shelter || {}, hot = smooth(24, 36, e.air) + smooth(36, 48, e.air), work = e.work > 1 ? 1.3 : 1;
  n.food = Math.max(0, n.food - (h / LASTS.food) * (e.asleep ? 0.6 : work) * (b < -5 ? 1.25 : 1));
  n.water = Math.max(0, n.water - (h / LASTS.water) * (e.asleep ? 0.5 : work) * (1 + hot * (s.wind > 0.5 || e.asleep ? 0.5 : 1)));
  // (shivering in the open is poor sleep)
  n.sleep = e.asleep ? Math.min(1, n.sleep + (h / 8) * (s.bed ? 1 : 0.85) * (b < -8 ? 0.6 : 1)) : Math.max(0, n.sleep - h / LASTS.sleep);
  n.warmth = b >= 0 ? Math.min(1, n.warmth + h * Math.min(0.8, 0.1 + b * 0.05)) : Math.max(0, n.warmth + (h * b) / 80);
  n.air += ((s.air ? 1 : 1 - smooth(THIN[0], THIN[1], e.y)) - n.air) * (1 - Math.exp(-h / 0.3)); if (n.air < 0.004) n.air = 0;
  n.wet = Math.min(1, Math.max(0, (n.wet || 0) + h * ((wx.rain + wx.snow * 0.2) * 1.3 * (1 - (s.wind || 0)) - (e.fire > 8 ? 2 : 0.3 + smooth(10, 30, e.air) * 0.7) * (wx.rain > 0.2 && !(s.wind > 0.5) ? 0 : 1))));
  return n;
}
/** How long you last where you are now, sitting still: `{ h, k }`, after how many hours (at most `h`) which of your needs is the first below `least`; null if none is by then. */
export function lasts(h, least) {
  if (calm() || !body) return null; const at = (t) => warmthAt(x, z, wrap24(hour + t), y), { x, z } = body, y = here.y, hour = timeCtl.hour, key = [h.toFixed(2), least, hour.toFixed(1), here.felt.toFixed(0), ...NEEDS.map((q) => needs[q].toFixed(2))].join(); if (ahead.key === key) return ahead.is;
  const n = Object.assign({}, needs), now = at(0); ahead = { key, is: null };
  for (let t = 0, e; t < h && !ahead.is; t += 0.25) {
    if (!(t % 1)) { const air = here.air + at(t) - now, bare = feltIn(air, { ...here, work: 0, dressed: false }), dressed = !!needs.clothes && bare < 13; e = { ...here, work: 0, asleep: false, air, felt: dressed ? feltIn(air, { ...here, work: 0, dressed }) : bare }; }
    live(n, 0.25, e); const k = NEEDS.find((q) => n[q] < least); if (k) ahead.is = { h: t + 0.125, k };
  } return ahead.is;
}
let ahead = { key: '', is: null };
/** In how many hours you faint for want of this, going on as you do now, with the hour one lasts at nothing (at most `most`). */
export function faintsIn(k, most = 14) { const n = Object.assign({}, needs), e = { ...here, asleep: false, work: Math.max(1, here.work) }; for (let t = 0; t < most; t += 0.25) { live(n, 0.25, e); if (n[k] <= 0) return t + 0.25 + LAST_OUT; } return most; }
/** What each need is at for how fast you go, and the least of them. */
export const lowest = () => { let k = NEEDS[0]; for (const q of NEEDS) if (needs[q] < needs[k]) k = q; return k; };
/** How fast you go for all that: 1, down to 0.6, by the one you have least of. */
export function pace() { if (!on || calm()) return 1; let m = 1; for (const k of NEEDS) if (needs[k] < m) m = needs[k]; return 0.6 + 0.4 * Math.min(1, m / 0.35); }

// ── Eating and drinking ────────────────────────────────────────
/** When each was last raised by something you did (seconds of play: `beat`), so its ring can be seen filling. */
export const raised = {}; export const beat = { t: 0 };
/** Food and water taken in, in days' worth (1 is what a day asks for), and warmth (0..1) from a hot meal. */
export function feed(food = 0, water = 0, warmth = 0) {
  if (food) { needs.food = Math.min(1, needs.food + food * ASKS.food); raised.food = beat.t; }
  if (water) { needs.water = Math.min(1, needs.water + water * ASKS.water); raised.water = beat.t; }
  if (warmth) { if (needs.warmth < 0.95) raised.warmth = beat.t; needs.warmth = Math.min(1, needs.warmth + warmth); } // (whoever is warm needs no ring for it)
  saveSoon();
}
/** Would it do you any good now? */
export const wants = (id) => { const it = ITEM[id]; return !!it && ((it.food > 0 && needs.food < 0.96) || (it.water > 0 && needs.water < 0.9)); };
/** Eat one of an item you carry (systems/items.js); false if you have none, or are full. */
export function eat(id) { if (!wants(id) || !pay({ [id]: 1 })) return false; const it = ITEM[id]; feed(it.food, it.water, it.warm); return true; }
/** Drink: 1 is a day's worth, and as much as you can hold. */
export const drink = (days = 1) => feed(0, days);

// ── The hours ──────────────────────────────────────────────────
let on = false, body = null, last = daysGone(), lookIn = 0, empty = 0, was = null;
/** Look about you again: the air, the fire, the roof (twice a second, and as hours fly by). */
export function lookAbout(hour = timeCtl.hour) {
  if (!body) return here;
  const { x, z } = body, g = (aloft() ? rawHeight : heightAt)(x, z); // (from the air the bare land will do: its trails would have to be found first)
  here.y = body.y === undefined ? g : body.y; here.air = warmthAt(x, z, hour, here.y > g + 3 ? here.y : g);
  here.fire = heatAt(x, z); here.shelter = shelterAt(x, z); here.wet = needs.wet;
  const bare = feltIn(here.air, { ...here, dressed: false }), still = feltIn(here.air, { ...here, work: 0, dressed: false });
  here.dressed = !!needs.clothes && still < (here.dressed ? 20 : 13); // (by the air about you, not by how you move: on a mild and windy shore the coat came off at every run, and went on again at every stop)
  here.felt = here.dressed ? feltIn(here.air, here) : bare;
  return here;
}
/** Let `h` hours go by at once: the clock, and your body in them. None of your needs falls below `least` by it. */
export function advance(h, { asleep = false, least = 0 } = {}) {
  h = Math.min(h, hoursToSpare()); const before = Object.assign({}, needs), hour = timeCtl.live ? timeCtl.target : timeCtl.hour;
  setDays(daysGone() + h / 24); last = daysGone();
  if (timeCtl.live && h > 0.5) timeCtl.hour = wrap24(hour + h); // (at once: it is eased toward otherwise)
  if (!calm()) {
    here.asleep = asleep; const work = here.work; here.work = 0;
    for (let t = 0; t < h - 1e-9; t += 0.25) { lookAbout(wrap24(hour + t)); live(needs, Math.min(0.25, h - t), here); }
    here.asleep = false; here.work = work;
    for (const k of NEEDS) needs[k] = Math.max(needs[k], Math.min(least, before[k]));
  }
}
/** The weather is another by now: taken at once, not eased toward. */
export function newWeather() {
  if (!wx.auto || !body) return;
  wx.nextChange = 0; updateWeather(0, { hour: timeCtl.hour, sunElev: solar.sunElev, center: body });
  if (wx.field) for (const k of ['cloud', 'rain', 'storm', 'fog', 'snow', 'wind']) if (typeof wx.field[k] === 'number') wx[k] = wx.field[k];
}

// Things that take some seconds, one after another, by the frames of play (so they go on in a test, and stand still with the game).
let run = null;
/** Is something under way that takes you over (hours passing, a faint, the night)? */
export const busy = () => !!run;
// (sitting by a fire you are resting already, and go on doing so afterwards: features/meals.js)
const hold = (r) => (r.riding && activity.is('ride') ? false : activity.is('rest') ? 'before' : activity.enter('rest'));
/** Do some things one after another: `[{ secs, each(k: 0..1, dt), done() }, …]`. Resolves true at the end; false at once if something is under way already. You cannot walk or do anything else meanwhile (`riding`: on a machine you go on steering it). */
export function play(steps, { riding = false } = {}) {
  if (run) return Promise.resolve(false);
  return new Promise((resolve) => { run = { steps, i: 0, t: 0, resolve, riding, held: false }; run.held = hold(run); });
}
/** Break off the step under way and go on with the next. */
export const hurry = () => { if (run) run.t = Infinity; };
function goOn(dt) {
  if (!run.held || !activity.within('rest')) run.held = hold(run); // (you were in something that could not be left at once, or that has ended meanwhile)
  if (run.shut) { run.shut = false; for (const fn of unseen) { try { fn(); } catch (e) { console.error('needs', e); } } dt = 0; } // (closed altogether, and the next step opens it)
  const s = run.steps[run.i]; run.t += dt; const k = s.secs > 0 ? Math.min(1, run.t / s.secs) : 1;
  try { if (s.each) s.each(k, dt); if (k < 1 || !run) return; if (s.done) s.done(); } catch (e) { console.error('needs', e); run.i = run.steps.length; veil.set(0, ''); } // (a step that fails lets go of you)
  run.i++; run.t = 0; if (run.i < run.steps.length) { if (run.i === run.steps.length - 1) run.shut = veil.at > 0.999; return; }
  const r = run; run = null; if (r.held === true) activity.leave('rest'); r.resolve(true);
}
/** The closing and opening of the picture: `veil.set(how far closed: 0..1, words)` (how it looks is set by ui/needs.js), and `veil.at`, how far closed it is. */
let lids = () => {}; const close = (k, text) => { veil.at = k; lids(k, text); };
export const veil = { at: 0, get set() { return close; }, set set(fn) { lids = fn; } };
const unseen = [];
/** Call `fn()` each time the picture is closed altogether, just before it opens again: for what must not be seen and takes a while (main.js: the plane laid anew). */
export const onClosed = (fn) => { unseen.push(fn); };
/**
 * Let some hours pass with the picture closed, and some words on it: a day lost over a failed test, a long repair.
 * Your needs go on meanwhile, but never to less than a third (you ate and slept as well as you could). Resolves when the picture is open again.
 */
export function passHours(hours, { text = '', least = WAKE_AT, riding = false } = {}) {
  return play([
    { secs: 1.1, each: (k) => veil.set(k, '') },
    { secs: 0, done: () => { const night = hours >= 6 ? hours / 3 : 0; advance(hours - night, { least }); if (night) advance(night, { asleep: true, least }); newWeather(); } },
    { secs: 1.2 + Math.min(2.4, text.length * 0.045), each: () => veil.set(1, text) },
    { secs: 1.3, each: (k) => veil.set(1 - k, text), done: () => { veil.set(0, ''); saveSoon(); } },
  ], { riding });
}

// ── Fainting ───────────────────────────────────────────────────
let fall = null;
/** features/sleep.js sets how it goes. */
export const setFaint = (fn) => { fall = fn; };
/** Faint: hours are gone, and you wake by a fire. `why`: the need that was at nothing, or 'fall'. Resolves when you are up again (false: not now). */
export function faint(why = lowest()) { if (!on || calm() || run || !fall || activity.within('launch')) return Promise.resolve(false); empty = 0; return fall(why); }
/** For features/sleep.js: tell those who asked (onFaint). */
export const fainted = (what) => fainters.forEach((fn) => fn(what));

/** Begin: `you` is the player ({ x, z, y }). */
export function startNeeds(you) { body = you; on = true; last = daysGone(); lookAbout(); }
hooks.frame.push((dt) => {
  if (!on) return;
  beat.t += dt; const now = daysGone(), h = (now - last) * 24; last = now;
  if (was && dt > 0) { const v = Math.hypot(body.x - was.x, body.z - was.z) / dt; here.work += ((body.seat || body.carried /* an engine or a sail does the work: ride.js */ || v > 30 ? 0 : v < 0.4 ? 0 : v < 3.9 ? 1 : 2) - here.work) * Math.min(1, dt * 2); }
  was = { x: body.x, z: body.z };
  lookIn -= dt; if (lookIn <= 0) { lookIn = 0.5; lookAbout(); }
  if (run) { goOn(dt); return; }
  if (calm() || !(h > 0) || h > 0.5) return; // (a jump: the clock was put on by a command, and not lived through)
  live(needs, h, here);
  const k = lowest(); empty = needs[k] <= 0 ? empty + h : 0;
  if (empty > LAST_OUT) faint(k);
});
