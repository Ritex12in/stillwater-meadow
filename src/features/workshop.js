// The workshop (docs/around-the-world.md, "What you make"): the stations you build, the work they do, and the power they need.
//
// A thing is made at once by hand (rope), or as a job at a station: it takes what it needs when you give the job, from your
// backpack and the chests within 30 m, works by the game's clock whether you are there, away or asleep, up to five jobs one
// after another, and keeps what is done until you fetch it with E. What can be made is told in systems/recipes.js; how things
// stand in the world is systems/build.js; how the stations look, world/stations.js; the panels (N, or E at a station),
// ui/workshop.js.
import { clamp, damp } from '../core/math.js';
import { riverNear, riverIce, heightAt } from '../core/shape.js';
import { LOOKS, beginPuffs, endPuffs } from '../world/stations.js';
import { fenceSpots } from '../world/pathside.js';
import { player } from '../characters/player.js';
import { store } from '../systems/save.js';
import { daysGone, DAY, hoursText } from '../systems/clock.js';
import { cur } from '../systems/time.js';
import { windAt } from '../systems/weatherfield.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { burst } from '../systems/audio.js';
import { ITEM, TOOL, amount, costText } from '../systems/items.js';
import { recipeOf, recipes, costOf } from '../systems/recipes.js';
import { HAND, SLOTS, initBuild, roundShow, placeRule, buildKind, builtKind, buildKinds, built, builtOf, builtNear, stationRules, startPlacing, setDown, takeDown, canStand, changed, atHand, shortOf, payHere, giveHere, roomHere, holdsText, knocks } from '../systems/build.js';
import { registerCommand } from '../ui/console.js';
import { toast } from '../ui/hud.js';
import { initWorkshopPanel } from '../ui/workshop.js';
import * as fires from './campfire.js';
import * as goals from './goals.js';
import { wayFrom } from '../core/fold.js';
import { world } from '../core/state.js';
import { markOnMap } from '../ui/map.js';
import { nextMachine } from './ways.js';

/** How many jobs a station has room for, how many makings go into one, and how far power reaches (m). */
export const JOBS = 5, MOST = 60, POWER_REACH = 60;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Does power reach from one to the other? (Astride a face's edge the two may show far apart on the plane while you are off on another face: then by the ball.) */
const powers = (a, b) => { const d = dist(a, b); return d <= POWER_REACH || (d > 5000 && wayFrom(a.x, a.z, b.x, b.z).far <= POWER_REACH); };

// ───────────── power ─────────────
/** What a windmill gives at a wind of `v` m/s: nothing in a breath, all of it at eight, a little more in a gale. */
const millPower = (v) => clamp((v - 1.5) / 6.5, 0, 1.25);
const gusts = new Map(), then = { x: 0, z: 0, speed: 0 };
/** The wind at a thing that stands (m/s on the plane), looked up again every few seconds. */
function gustAt(it) {
  let g = gusts.get(it.id); const now = daysGone();
  if (!g || Math.abs(now - g.at) > 0.004) { if (!g) gusts.set(it.id, (g = { x: 0, z: 0, speed: 0, at: 0 })); windAt(it.x, it.z, g); g.at = now; }
  return g;
}
/** A river turns a wheel, a broad one better; not under ice. */
function wheelPower(it) { const rv = riverNear(it.x, it.z); return !rv || riverIce(rv.river) > 0.6 ? 0 : clamp(0.45 + (rv.w - 3) / 9, 0.45, 1); }
/** Does its work just now ask for power? */
const wantsPower = (it) => { const r = it.jobs && it.jobs.length ? recipeOf(it.jobs[0].r) : null; return !!r && !!r.power; };
/**
 * The power that reaches a spot, in windmills at full wind: all that is made within 60 m, each source shared among those who work with it.
 * `t`: at another moment (seconds of the game's clock); `me`: who asks, if it has work there already. (A kind that gives power says so itself: `power(it, t)` in its buildKind.)
 */
export function powerAt(x, z, t, me = null) {
  let sum = 0; const p = { x, z };
  for (const it of built()) {
    const K = builtKind(it.kind); if (!K || !K.power || !powers(it, p)) continue;
    sum += K.power(it, t) / (1 + built().filter((q) => q !== me && wantsPower(q) && powers(q, it)).length);
  }
  return sum;
}

// ───────────── jobs ─────────────
// A job: `{ r: the recipe's id, n: makings still to do, left: hours to the end of this one, of, c: what `of` makings were paid with }`.
// What is done waits in `out`: `{ item id: how many }`, and what is no item (a tool, a meal) as '*' and its recipe's id.
const HOLD = '*';
/** How fast a station is at something (1: as its recipe says). */
const speedOf = (it, r, t) => (r.power ? powerAt(it.x, it.z, t, it) : 1);
/** Hours of work a station has yet, at full speed. */
export const hoursOf = (it) => (it.jobs || []).reduce((h, j) => { const r = recipeOf(j.r); return h + (r ? (j.n - 1) * r.hours + j.left : 0); }, 0);
const doneAt = (it) => !!it.out && Object.keys(it.out).length > 0;
/** How many hours ahead the wind is asked for; and what it was found to do for each station: `sum[h]` is the work done by the end of hour h from `at` (in hours at full speed). */
const AHEAD = 120, NEVER = 999, ahead = new Map();
/** The work a station gets done by hour h from when the wind was asked (hours not asked for yet are asked for now). */
function doneBy(a, it, h) {
  const { sum } = a, top = Math.min(AHEAD, Math.ceil(h)), i = Math.min(top, Math.floor(h));
  while (sum.length <= top) { const p = powerAt(it.x, it.z, (a.at + (sum.length - 0.5) / 24) * DAY, it); sum.push(sum[sum.length - 1] + (p < 0.01 ? 0 : p)); }
  return i >= top ? sum[top] : sum[i] + (sum[i + 1] - sum[i]) * (h - i);
}
/**
 * In how many hours a station has `work` hours of its work done: where that takes power, as the wind will blow in that time (gone through by the hour, as the work itself is: tick). By the wind of the
 * moment "24 h" in the morning had become 39 by the next, and nobody could say why. (999: no wind for days.)
 */
function till(it, work) {
  if (!wantsPower(it) || !(work > 0)) return work; const now = daysGone(), n = built().length; let a = ahead.get(it.id); if (!a || a.n !== n || now < a.at || now - a.at > 0.02) ahead.set(it.id, (a = { at: now, n, sum: [0] }));
  const past = (now - a.at) * 24, had = doneBy(a, it, past), want = had + work; let h = Math.floor(past); while (h < AHEAD && doneBy(a, it, h + 1) < want) h++;
  if (h >= AHEAD) { const mean = (doneBy(a, it, AHEAD) - had) / (AHEAD - past); return mean < 0.01 ? NEVER : Math.min(NEVER, work / mean); }
  const from = Math.max(past, h), was = doneBy(a, it, from), gain = doneBy(a, it, h + 1) - was; return Math.max(0, from - past + (gain > 1e-6 ? (want - was) / gain * (h + 1 - from) : 0));
}
/** The same for work that is not ordered yet: in how many hours it would be done there. */
export const wouldTake = (it, work) => { const was = it.jobs, r = recipes(it.kind).find((q) => q.power); if (!r) return work; it.jobs = [{ r: r.id, n: 1, left: 0 }]; const h = till(it, work + (was || []).reduce((s, j) => { const q = recipeOf(j.r); return s + (q ? (j.n - 1) * q.hours + j.left : 0); }, 0)); it.jobs = was; return h; };
/** Let a station work for so many hours; gives what jobs were finished in them. */
function work(it, hours, t) {
  const over = [];
  for (let guard = 0; guard < 999 && it.jobs.length && hours > 1e-7; guard++) {
    const j = it.jobs[0], r = recipeOf(j.r); if (!r) { it.jobs.shift(); continue; } // (what this version of the game does not know any more)
    const speed = speedOf(it, r, t); if (speed < 0.01) break;
    if (j.left / speed > hours) { j.left -= hours * speed; break; }
    hours -= j.left / speed;
    if (r.gives) for (const id in r.gives) it.out[id] = (it.out[id] || 0) + r.gives[id];
    // (a machine or a section of the rocket stands there when it is done; anything else waits till you fetch it)
    else if (!((r.sort === 'machine' || r.sort === 'rocket') && r.made(it) !== false)) it.out[HOLD + r.id] = (it.out[HOLD + r.id] || 0) + 1;
    j.did = (j.did || 0) + 1;
    if (--j.n > 0) j.left = r.hours; else { it.jobs.shift(); over.push({ r, n: j.did }); }
    changed(it);
  }
  return over;
}
function tick(it, hours) {
  if (!it.jobs || !it.jobs.length) return;
  // (the wind changes: a night at once is gone through by the hour)
  const over = [], step = wantsPower(it) ? 1 : hours; for (let h = hours; h > 1e-7; h -= step) over.push(...work(it, Math.min(h, step), hours > 0.5 ? (daysGone() - (h - Math.min(h, step)) / 24) * DAY : undefined));
  if (over.length && dist(it, player) < 120) toast(`Done ${it.bare ? 'on the fire' : `at the ${builtKind(it.kind).name.toLowerCase()}`}: ${over.map(({ r, n }) => madeText(r, n)).join(', ')}.`, 4);
}
/** One of it, as one says it: "a fishing rod", "warm clothes", "the hull". (`one`: where a recipe says so itself.) */
const oneOf = (r) => r.one || (r.sort === 'rocket' ? 'the ' : /s$|snow$/.test(r.name) ? '' : /^[aeiou]/i.test(r.name) ? 'an ' : 'a ') + r.name.toLowerCase();
/** What `n` makings of something give, in words. */
export const madeText = (r, n) => (r.gives ? costText(Object.fromEntries(Object.entries(r.gives).map(([id, k]) => [id, k * n]))) : n > 1 ? `${n} × ${r.name.toLowerCase()}` : oneOf(r));

/** The fires that burn within a few steps of you. */
const fireNear = () => (fires.fireList ? fires.fireList() : []).filter((f) => f.lit && dist(f, player) < 7).sort((a, b) => dist(a, player) - dist(b, player))[0] || null;
/** The stations near you at which something of a kind is made, the one with the least to do first. */
export const stationsFor = (r) => builtNear(player.x, player.z, HAND, (it) => it.kind === r.at && !it.bare && !!it.jobs).sort((a, b) => hoursOf(a) - hoursOf(b));
/** Is there somewhere near you to make it? (By hand: always.) */
export const canAt = (r) => r.at === 'hand' || (r.at === 'fire' ? !!fireNear() : stationsFor(r).length > 0);
/** Round which spot the chests count: where you stand, or for the rocket its pad (its panel counts there too, and you may stand well in front of it). */
const around = (r, at) => (at && r.sort === 'rocket' ? at : player);
/** What `n` makings take from you here: the fire they need is wood as far as you have some, then coal. */
export function costHere(r, n = 1, at = null) { const s = around(r, at), c = costOf(r, n, atHand('wood', s.x, s.z)); return r.burns && shortOf(c, s.x, s.z).coal ? costOf(r, n) : c; }
/** How many makings all that is at hand is enough for. */
export function mostOf(r, cap = MOST) { let n = 0; while (n < cap && !Object.keys(shortOf(costHere(r, n + 1))).length) n++; return n; }
/** How long making what is missing takes at the stations you have, with the words how to have it sooner: "60 h at the splitter; a second one halves that". `q`: one of makersOf's (systems/recipes.js). */
export function longAt(q) {
  if (!q.hours) return q.r.at === 'hand' ? 'by hand' : `at the ${stationName(q.r.at)}`; const n = builtOf(q.r.at).length, where = q.r.at === 'hand' ? 'by hand' : `at the ${stationName(q.r.at)}`;
  return `${hoursText(q.hours)} ${where}${n > 1 ? `, ${hoursText(q.hours / Math.min(n, q.n))} with your ${NUMBER[n] || n}` : q.hours >= 12 && q.r.at !== 'hand' ? ` (${n ? 'a second one halves that' : 'you have none yet'})` : ''}`;
}
const NUMBER = { 2: 'two', 3: 'three', 4: 'four', 5: 'five' };
/** Why something cannot be made here and now, or null. */
export function whyNot(r, n = 1, at = null) {
  const why = r.blocked(); if (why) return why;
  if ((!at || r.at === 'fire') && !canAt(r)) return r.at === 'fire' ? 'You need a fire that burns' : `You need a ${stationName(r.at)} near you`;
  const s = around(r, at), short = shortOf(costHere(r, n, at), s.x, s.z); if (Object.keys(short).length) return `You need ${costText(short)} more`;
  return null;
}
const lies = new Map();
/** Where the land is rich in something it gives, from where you are: "To the south, 6 km", or '' for what lies about anywhere. */
export function whereLies(id) {
  if (!ITEM[id] || ITEM[id].sort !== 'raw' || ['wood', 'stone'].includes(id) || !goals.landSpot || !goals.wayText) return '';
  const was = lies.get(id), now = performance.now(); if (was && now < was.till) return was.text;
  const text = goals.wayText(goals.landSpot(id)); lies.set(id, { text, till: now + (text ? 2000 : 300) }); return text; // (while the land about you is still being looked over there is no answer yet)
}
let quick = { id: null, till: 0 };
/** The machine worth building next: the one that makes the way to where your goal leads much shorter (features/ways.js), or null. */
const quicker = () => { const t = performance.now(); if (t > quick.till) quick = { id: nextMachine(goals.goalSpot ? goals.goalSpot() : null), till: t + 1500 }; return quick.id; };
/** What a station is called. */
export const stationName = (kind) => (kind === 'fire' ? 'fire' : (builtKind(kind) || { name: kind }).name.toLowerCase());
const sum = (a, b) => { for (const id in b) a[id] = (a[id] || 0) + b[id]; return a; };
/** Put a job on a station's list (on the last one, if that is the same work). */
function give(it, r, n, c) {
  const last = it.jobs[it.jobs.length - 1];
  if (last && last.r === r.id) { const k = last.n / last.of; for (const id in last.c) last.c[id] *= k; sum(last.c, c); last.n += n; last.of = last.n; }
  else it.jobs.push({ r: r.id, n, left: r.hours, of: n, c });
  changed(it);
}
const roomAt = (it, r) => it.jobs.length < JOBS || it.jobs[it.jobs.length - 1].r === r.id;
/**
 * Make something: at once if it takes no time, else as a job at `at`, or at the stations near you, shared out among them. What it costs is taken now.
 * Gives null, or why not.
 */
export function order(id, n = 1, at = null) {
  const r = recipeOf(id); if (!r) return 'Nobody knows how to make that';
  const why = whyNot(r, n, at); if (why) return why;
  if (!r.hours) return makeNow(r, n, at);
  if (r.at === 'fire') { const f = fireNear(); at = builtNear(f.x, f.z, 1.2, (it) => it.kind === 'fire' && it.bare)[0] || setDown('fire', f.x, f.z, 0, { bare: true }); }
  const free = (at ? [at] : stationsFor(r)).filter((it) => roomAt(it, r)); if (!free.length) return 'There is enough to do there already';
  const s = around(r, at), paid = costHere(r, n, at), load = free.map((it) => [it, hoursOf(it), 0]); if (!payHere(paid, s.x, s.z)) return 'Something is missing';
  for (let i = 0; i < n; i++) { const q = load.reduce((a, b) => (b[1] < a[1] - 1e-6 ? b : a)); q[1] += r.hours; q[2]++; }
  for (const [it, , k] of load) if (k) give(it, r, k, Object.fromEntries(Object.entries(paid).map(([q, m]) => [q, (m * k) / n])));
  return null;
}
/** What takes no time: into your hands (or, at a station, on its table if you have no room). */
function makeNow(r, n, at) {
  const by = at || (r.at !== 'hand' && r.at !== 'fire' ? stationsFor(r)[0] : null), all = r.gives && Object.fromEntries(Object.entries(r.gives).map(([id, k]) => [id, k * n]));
  if (all && !by && !roomHere(all)) return 'There is no room for it in your backpack';
  if (all) {
    if (!payHere(costHere(r, n))) return 'Something is missing';
    for (const id in all) { const rest = all[id] - giveHere(id, all[id]); if (rest && by) { by.out[id] = (by.out[id] || 0) + rest; changed(by); } }
  } else for (let i = 0; i < n; i++) { const c = costHere(r, 1); if (!payHere(c)) return 'Something is missing'; if (r.made(by) === false) { back(c); return 'There is no room for it'; } }
  knocks(player.x, player.z, 2, r.at === 'hand' ? 700 : 430);
  return null;
}
/** Is it a thing that can be handed over? (A fish that has been paid with is on the fire.) */
const solid = (id) => !!(ITEM[id] || TOOL[id]);
/** Give back what was paid. */
const back = (c) => { for (const id in c) { const n = Math.floor(c[id] + 1e-6); if (n > 0 && solid(id)) giveHere(id, n); } };
/** Put a job at the head of a station's row: it is at work on that from now on, and goes on afterwards with what was under way, from where it was. (Seven hours of aluminium stood before the steel that was wanted: a player took them off the list and ordered them anew behind it.) */
export function jobFirst(it, i) { if (!(i > 0) || !it.jobs[i]) return; it.jobs.unshift(...it.jobs.splice(i, 1)); changed(it); }
/** Take a job off a station's list; what is not used of its cost comes back. */
export function cancelJob(it, i) {
  const j = it.jobs[i]; if (!j) return; if (Object.keys(j.c || {}).some((id) => !solid(id))) { toast('It is on the fire already. Let it cook.'); return; }
  const c = Object.fromEntries(Object.entries(j.c || {}).map(([id, n]) => [id, Math.floor((n * j.n) / j.of + 1e-6)])); if (!roomHere(c)) { toast('There is no room for what it was paid with.'); return; }
  it.jobs.splice(i, 1); back(c); changed(it); tidy(it);
}
/** Fetch what is done at a station. Gives what you took in words ('' for nothing), and says so. */
export function fetchFrom(it) {
  const got = []; let rest = false;
  for (const key of Object.keys(it.out)) {
    const n = it.out[key], r = key[0] === HOLD ? recipeOf(key.slice(1)) : null; let k = 0;
    if (r) while (k < n && r.made(it) !== false) k++; else if (solid(key)) k = giveHere(key, n); else k = n;
    if (k < n) { it.out[key] = n - k; rest = true; } else delete it.out[key];
    if (k) got.push(r ? madeText(r, k) : amount(k, key));
  }
  const text = got.join(', '); changed(it); tidy(it);
  toast(text ? `You take ${text}.${rest ? ' There is no room for the rest.' : ''}` : 'There is no room for it: your backpack is full.');
  if (text) burst(it.x, it.z, { range: 20, vol: 0.18, type: 'bandpass', freq: 900, q: 2, attack: 0.01, release: 0.12 });
  return text;
}
/** The work on a fire that stands there anyway is gone when nothing is on it. */
const tidy = (it) => { if (it.bare && !it.jobs.length && !doneAt(it)) takeDown(it, { force: true, free: true, quiet: true }); };
/** Hours as you would say them: "20 min", "2.5 h", "14 h". */
export { hoursText };
/** How a station stands: `{ job (its recipe), n, k (0..1 of this making), hours (till all its work is done), speed (just now), done }`. */
export function stateOf(it) {
  const j = it.jobs && it.jobs[0], r = j ? recipeOf(j.r) : null, speed = r ? speedOf(it, r) : 0;
  return { job: r, n: j ? j.n : 0, k: r ? 1 - j.left / r.hours : 0, hours: r ? till(it, hoursOf(it)) : 0, speed, done: doneAt(it) };
}

// ───────────── what the stations are, and what is seen and heard of them ─────────────
let panel = { open: () => {}, chest: () => {}, at: () => null };
/** What it is at, and how long that takes; with more on its list, how long all of it does: "warm clothes, 1 h; all of it 2.5 h". (The hours of the whole list stood behind the name of its first job.) */
function works(it, s) {
  const [j] = it.jobs, r = s.job; if (s.hours >= NEVER || (s.speed < 0.01 && r.power)) return `${r.name.toLowerCase()}, waits for power`;
  const own = till(it, (j.n - 1) * r.hours + j.left); return `${r.name.toLowerCase()}, ${hoursText(own)}${it.jobs.length > 1 ? `; all of it ${hoursText(s.hours)}` : ''}`;
}
const label = (it) => {
  const name = builtKind(it.kind).name; if (doneAt(it)) { const [k, ...more] = Object.keys(it.out), r = k[0] === HOLD && recipeOf(k.slice(1)); return `Take ${r ? madeText(r, it.out[k]) : amount(it.out[k], k)}${more.length ? ' and more' : ''}`; }
  const s = stateOf(it); return !s.job ? name : `${name}: ${works(it, s)}`;
};
Object.assign(stationRules, {
  fresh: () => ({ jobs: [], out: {} }), tick, label, till, can: () => true,
  use: (it) => { if (doneAt(it)) fetchFrom(it); else panel.open(it); },
  keeps: (it) => (it.jobs && it.jobs.length ? 'It is at work: let it finish, or take the work off it' : doneAt(it) ? 'Something lies there still: take it first' : null),
});
const tintOf = (id) => (ITEM[id] || { tint: '#d8c49a' }).tint;
const hit = (it, freq, vol, q = 7, release = 0.07, type = 'bandpass', attack = 0.002) => burst(it.x, it.z, { range: 24, vol, type, freq, q, attack, release });
/** What you hear of one at work: every so many seconds, the `n`th time. */
const HEARD = {
  bench: [0.42, (it, n) => (n % 9 < 6 ? hit(it, n % 2 ? 1700 : 1250, 0.075, 1.4, 0.16, 'bandpass', 0.08) : hit(it, 520, 0.3))], // (sawn, and knocked together)
  furnace: [0.55, (it, n) => (n % 4 ? hit(it, 1400 + (n * 397) % 1900, 0.1, 2, 0.05) : hit(it, 230, 0.16, 0.7, 0.75, 'lowpass', 0.35))], // (it crackles, and the bellows breathe)
  machineshop: [0.36, (it, n) => (n % 4 === 3 ? hit(it, 2300, 0.13, 14, 0.22) : hit(it, n % 2 ? 340 : 270, 0.17, 4, 0.08))],
  still: [0.27, (it, n) => hit(it, 420 + (n * 173) % 380, 0.075, 9, 0.07)], // (it bubbles)
  lab: [0.8, (it, n) => (n % 3 ? hit(it, 2600 + (n * 211) % 900, 0.035, 12, 0.3) : hit(it, 3800, 0.05, 3, 0.05, 'highpass'))],
  splitter: [0.2, (it, n) => hit(it, 700 + (n * 97) % 700, 0.045, 8, 0.06)],
  windmill: [1.9, (it, n) => hit(it, n % 2 ? 190 : 235, 0.13, 6, 0.5, 'bandpass', 0.16)], // (the wood of its shaft)
  waterwheel: [0.7, (it, n) => hit(it, 600 + (n * 131) % 300, 0.12, 0.8, 0.45, 'bandpass', 0.1)],
};
const givesPower = (id) => id === 'windmill' || id === 'waterwheel'; // (at work by itself)
let eye = null, mouth = null, glowing = null; // (where the camera is; the furnace at work nearest to it, of those shown so far in this frame, and of the last frame)
/** A station's looks go by how it stands: looked at twice a second, eased between. */
function showing(id) {
  const L = LOOKS[id];
  return (it, v, dt, t) => {
    const s = v.s || (v.s = { work: 0, busy: 0, power: 0, out: {}, night: 0, day: 1, wind: { v: 0, x: 0, z: 1 }, into: 0, rot: 0, open: false, tintOf, wait: 0, hear: 0, n: 0 });
    if ((s.wait -= dt) <= 0) {
      s.wait = 0.5; const K = v.K, w = gustAt(it), q = it.jobs ? stateOf(it) : null, source = K.power ? Math.min(1, K.power(it)) : 0;
      s.wind.v = w.speed; s.wind.x = w.x / (w.speed || 1); s.wind.z = w.z / (w.speed || 1); s.into = Math.atan2(-w.x, -w.z);
      s.busy = q && q.job && q.speed > 0.01 ? clamp(0.4 + 0.6 * q.speed, 0, 1) : 0; s.now = K.power ? source : id === 'splitter' ? Math.min(1, powerAt(it.x, it.z, undefined, it)) : 0;
    }
    s.work = damp(s.work, s.busy, 2.2, dt); if (s.work < 0.004) s.work = 0; s.power = damp(s.power, s.now, 1.5, dt); s.out = it.out || s.out; s.rot = it.rot || 0; s.night = cur.eve; s.day = cur.day; s.open = panel.at() === it;
    if (v.level === 2) L.show(v, dt, t, s); else L.afar(v, dt, t, s);
    if (id === 'furnace' && s.work > 0.02) { const d = Math.hypot(it.x - eye.x, it.z - eye.z); if (!mouth || d < mouth.d) mouth = { id: it.id, d, x: it.x + Math.sin(s.rot) * 1.2, y: v.g.position.y + 0.65, z: it.z + Math.cos(s.rot) * 1.2, k: s.work * (0.7 + 0.06 * Math.sin(t * 9) + 0.04 * Math.sin(t * 13.7)) }; } // (its fire lights the ground before it)
    const H = HEARD[id]; if (H && (givesPower(id) ? s.power > 0.05 : s.work > 0.3) && (s.hear -= dt) <= 0) { s.hear = H[0]; if (dist(it, player) < 24) H[1](it, s.n++); }
  };
}
const station = (id, def) => buildKind(id, Object.assign({ station: true, make: (low) => LOOKS[id].make(low), show: showing(id), afar: !!LOOKS[id].afar }, def));

station('bench', { name: 'Workbench', says: 'Planks, cloth, gears and wire are made at it, and your first machines.', cost: { wood: 10, stone: 6 }, r: 0.95, tall: 1.4, lean: 0.5, slope: 0.4, blocks: [[-0.5, 0, 0.42], [0.5, 0, 0.42]] });
station('furnace', { name: 'Furnace', says: 'Melts ore, fires clay, makes glass. Burns wood or coal.', cost: { stone: 20, clay: 10 }, r: 1.05, tall: 2.3, tone: 900, blocks: [[0, 0, 0.95], [1.0, 0.4, 0.35]], grass: [[0, 0.2, 1.35]] });
buildKind('chest', {
  name: 'Chest', says: 'Holds 24 slots. What is in it counts as at hand within 30 m.', cost: { plank: 8 }, r: 0.55, tall: 0.75, lean: 1, slope: 0.5, blocks: [[-0.2, 0, 0.33], [0.2, 0, 0.33]], near: 45, hide: 90,
  fresh: () => ({ slots: Array.from({ length: SLOTS }, () => null) }), make: (low) => LOOKS.chest.make(low), show: showing('chest'), label: (it) => { const what = holdsText(it.slots); return what ? `Open the chest: ${what}` : 'Open the empty chest'; }, use: (it) => panel.chest(it),
  keeps: (it) => (it.slots.some(Boolean) ? 'There is something in it: take it out first' : null),
});
station('machineshop', { name: 'Machine shop', says: 'Engines are built at it, and all machines that have one.', cost: { steel: 12, gear: 4, brick: 20 }, r: 2.1, tall: 2.9, slope: 0.22, tone: 1300, blocks: [[-1.6, -0.95, 0.55], [-0.95, -0.72, 0.5], [0, -1.1, 0.35], [1.12, -0.8, 0.5], [1.6, 0.1, 0.4], [-0.72, 0.74, 0.42], [0.72, 0.72, 0.3], [-1.6, 1.2, 0.14], [1.6, 1.2, 0.14]], grass: [[0, 0, 2.15]], reach: 1.0 });
station('still', { name: 'Still', says: 'Boils fuel out of oil, and cooks rubber.', cost: { steel: 6, copperbar: 4 }, r: 1.05, tall: 1.8, tone: 1500, blocks: [[-0.34, 0, 0.6], [0.7, 0.05, 0.42], [-1.05, 0.36, 0.25]] });
station('lab', { name: 'Laboratory', says: 'Crystal and wire become things that can count.', cost: { plank: 8, wire: 6, glass: 4 }, r: 1.1, tall: 2.1, slope: 0.3, blocks: [[-0.55, 0, 0.45], [0, 0, 0.42], [0.55, 0, 0.45]] });
station('splitter', { name: 'Splitter', says: 'Splits ice into hydrogen and oxygen, as fast as there is power within 60 m.', cost: { copperbar: 8, glass: 4, circuit: 2 }, r: 1.1, tall: 1.6, tone: 1500, slope: 0.3, blocks: [[-0.62, 0, 0.42], [0, 0.1, 0.42], [0.65, 0, 0.42]] });
const source = (id, def) => buildKind(id, Object.assign({ make: (low) => LOOKS[id].make(low), show: showing(id), use: (it) => panel.open(it), label: (it) => { const p = builtKind(id).power(it); return `${builtKind(id).name}: ${p < 0.01 ? (id === 'windmill' ? 'no wind' : 'the river is frozen') : Math.round(Math.min(1, p) * 100) + '% power'}`; } }, def));
source('windmill', { name: 'Windmill', says: 'Makes power out of the wind, for what works within 60 m. Set it where it blows.', cost: { plank: 16, cloth: 6, gear: 4, wire: 4 }, r: 1.6, tall: 7.4, slope: 0.3, blocks: [[0, 0, 1.3], [1.42, 0.75, 0.15]], power: (it, t) => millPower(t === undefined ? gustAt(it).speed : windAt(it.x, it.z, then, t).speed) });
// (its middle stands a metre out in the water, the box with its wheels on the bank)
source('waterwheel', {
  name: 'Water wheel', says: 'Makes power out of a river, wind or no wind. Not under ice.', cost: { plank: 12, steel: 2, gear: 4, wire: 4 }, r: 1.25, tall: 2.3, water: true, reach: 2, blocks: [[0, 0, 0.95], [0, 1.32, 0.45]], grass: [[0, 1.3, 0.7]], dist: 3, power: wheelPower,
  snap: (x, z) => { const rv = riverNear(x, z); if (!rv || Math.abs(rv.d - rv.w / 2) > 4 || rv.d < 0.05) return null; const r = rv.river, i = rv.i, px = r.x[i] + (r.x[i + 1] - r.x[i]) * rv.t, pz = r.z[i] + (r.z[i + 1] - r.z[i]) * rv.t, nx = (x - px) / rv.d, nz = (z - pz) / rv.d, d = Math.max(0.2, rv.w / 2 - 1); return { x: px + nx * d, z: pz + nz * d, rot: Math.atan2(nx, nz) }; },
  ok: (x, z, rot) => { const rv = riverNear(x, z); if (!rv || Math.abs(rv.d - rv.w / 2) > 1.6) return 'It wants a river to turn it'; if (rv.w < 2.6) return 'The river is too small here'; if (rv.river.fall[rv.i]) return 'The river falls here: set it above or below the fall'; const h = heightAt(x + Math.sin(rot) * 1.35, z + Math.cos(rot) * 1.35) - rv.lv; return h > 0.95 ? 'The bank is too high here' : h < -0.25 ? 'The bank is under water here' : null; },
  settle: (g, x, z, rot) => { const rv = riverNear(x, z); if (!rv) return; const r = rv.river, i = rv.i; g.position.y = rv.lv; g.userData.flow = (r.x[i + 1] - r.x[i]) * Math.cos(rot) - (r.z[i + 1] - r.z[i]) * Math.sin(rot) < 0 ? -1 : 1; }, // (flow: which way the water goes under it, so that it turns with the river)
});
buildKind('fire', { name: 'Fire', station: true, r: 0.7, make: () => LOOKS.chest.make(true), hidden: () => true }); // (what is made on a fire that stands there anyway: never drawn, never built)

// A fence beside a trail does not stop your feet, but nothing is built through one (looked up anew every few metres).
let rails = { x: NaN, z: NaN, list: [] };
placeRule((x, z, r) => {
  if (!(Math.hypot(rails.x - x, rails.z - z) < 4)) rails = { x, z, list: fenceSpots(x, z, 20) };
  for (const f of rails.list) { const ux = Math.cos(f.ry), uz = -Math.sin(f.ry), t = clamp((x - f.x) * ux + (z - f.z) * uz, 0, f.len); if (Math.hypot(f.x + ux * t - x, f.z + uz * t - z) < r + 0.3) return 'A fence is in the way'; }
  return null;
});

// ───────────── on the map and the compass ─────────────
const YARD = 45, BENCH = 'M1.500 7.200h13v2H1.500zM3 9.200h1.900v4.600H3zM11.100 9.200H13v4.600h-1.900zM8.600 1.800h5v2.400h-1.500v3h-2v-3H8.600z', CHEST = 'M2 7.600V6.800a3.200 3.200 0 0 1 3.200-3.200h5.600A3.200 3.200 0 0 1 14 6.800v0.800zM2 8.800h4.800v1.800h2.400V8.800H14V13H2z';
/** What you built, by yards: all that stands within 45 m of the first of it goes by one mark. (The launch site has its own: features/rocket.js.) */
function yards() { const out = []; for (const it of built()) { if (it.bare || it.kind === 'pad') continue; const y = out.find((q) => dist(q[0], it) < YARD); if (y) y.push(it); else out.push([it]); } return out; }
const busy = (it) => !!it.jobs && it.jobs.length > 0, yardName = (list) => (list.length > 1 ? 'Your workshop' : `Your ${builtKind(list[0].kind).name.toLowerCase()}`);
/** What is said of a yard under the map: what stands there, and whether it works or something lies ready. */
function yardTells(list) {
  const n = new Map(), said = [], [it] = list, K = builtKind(it.kind), at = list.find(busy), s = at && stateOf(at); for (const q of list) { const k = builtKind(q.kind).name.toLowerCase(); n.set(k, (n.get(k) || 0) + 1); }
  if (list.length > 1) said.push([...n].map(([k, m]) => (m > 1 ? `${m} ${k.replace(/y$/, 'ie')}s` : k)).join(', '));
  if (list.some(doneAt)) said.push('something lies ready there'); else if (s) said.push(s.hours >= NEVER || (s.speed < 0.01 && s.job.power) ? 'it waits for power' : `at work: ${works(at, s)}`);
  if (!said.length) said.push(it.slots ? `${it.slots.filter(Boolean).length} of ${SLOTS} places are full` : K.power ? 'it makes power' : 'nothing to do yet');
  const t = said.join(' · '); return t[0].toUpperCase() + t.slice(1);
}
function initMarks() {
  markOnMap(() => yards().map((list) => ({ id: `yard:${list[0].id}`, kind: 'yard', name: yardName(list), x: list[0].x, z: list[0].z, icon: list.every((it) => it.kind === 'chest') ? CHEST : BENCH, what: yardTells(list), ink: '#ffcf7a', far: true })));
  /** The nearest yard with something at work or ready, as a mark for the compass; null within a few steps of it, or if your camp or the launch site, which are marked anyway, stand beside it. */
  world.yardLeft = (x, z) => {
    let best = null, bd = Infinity; for (const list of yards()) { if (!list.some((it) => busy(it) || doneAt(it))) continue; const d = wayFrom(x, z, list[0].x, list[0].z).far; if (d < bd) { bd = d; best = list; } }
    if (!best || bd < 25) return null; const [it] = best; for (const by of [store.camp, world.rocketPad]) if (by && dist(by, it) < YARD) return null;
    return { key: `yard:${it.id}`, name: yardName(best), x: it.x, z: it.z, kind: 'home', icon: 'yard' };
  };
}

// ───────────── the beginning ─────────────
let begun = false;
export function initWorkshop() {
  if (begun) return; begun = true;
  roundShow((camera) => { beginPuffs(camera); eye = camera.position; mouth = null; }, () => { endPuffs(); glowing = mouth; }); fires.addGlow(() => glowing); initBuild(); // (the smoke and the sparks of all stations are laid anew each frame, round their showing)
  panel = initWorkshopPanel({ quicker, showSea: () => !!goals.showSea && goals.showSea(), showLand: (id) => !!goals.showLand && goals.showLand(id), makings: () => (goals.makings ? goals.makings() : 1), JOBS, MOST, order, cancelJob, jobFirst, fetchFrom, stateOf, hoursOf, wouldTake, hoursText, madeText, costHere, mostOf, whyNot, canAt, stationsFor, stationName, powerAt, gustAt, whereLies, wayTo: (p) => (goals.wayText ? goals.wayText(p) : '') });
  initMarks();
  // what is done on a fire is fetched there
  const readyHere = () => builtNear(player.x, player.z, 2.6, (it) => it.bare && doneAt(it))[0] || null;
  registerAction({ id: 'work-fetch', key: 'KeyE', keyLabel: 'E', score: () => 45, available: () => activity.free && !!readyHere(), label: () => label(readyHere()), run: () => { const it = readyHere(); if (it) fetchFrom(it); } });
  // debug tools
  const ahead = (K) => ({ x: player.x + Math.sin(player.rot) * K.dist, z: player.z + Math.cos(player.rot) * K.dist });
  registerCommand('build', `build <kind> [now]: ${buildKinds().filter((k) => k !== 'fire').join(' | ')} (without cost; now: at once, before you)`, (a) => {
    const id = (a[0] || '').toLowerCase(), K = builtKind(id); if (!K || id === 'fire') return `What? ${buildKinds().filter((k) => k !== 'fire').join(', ')}`;
    if (a[1] !== 'now') { startPlacing(id, { free: true }); return `${K.name}: E sets it down, R turns it, Esc lets it be.`; }
    let { x, z } = ahead(K), rot = player.rot + Math.PI; const s = K.snap && K.snap(x, z, rot); if (s) ({ x, z, rot } = s);
    const c = canStand(id, x, z, rot); setDown(id, x, z, rot); return `${K.name} stands there.${c.ok ? '' : ' (It could not be set there in play: ' + c.why + '.)'}`;
  });
  registerCommand('unbuild', 'unbuild | unbuild all: take down the nearest thing you built, or all of them', (a) => {
    const list = a[0] === 'all' ? built().slice() : builtNear(player.x, player.z, 60, (it) => !it.bare).slice(0, 1); if (!list.length) return 'Nothing stands near you.';
    for (const it of list) takeDown(it, { force: true, free: true }); return `${list.length} taken down.`;
  });
  registerCommand('make', 'make <recipe> [n]: at once, for nothing', (a) => {
    const r = recipeOf(a[0] || ''), n = clamp(parseInt(a[1], 10) || 1, 1, 999); if (!r) return `What? ${recipes().map((q) => q.id).join(', ')}`;
    if (r.place) { startPlacing(r.place, { free: true }); return `${r.name}: E sets it down.`; }
    if (!r.gives) { const by = stationsFor(r)[0] || null; for (let i = 0; i < n; i++) if (r.made(by) === false) return 'There is no room for it.'; return `${madeText(r, n)}.`; }
    return Object.entries(r.gives).map(([id, k]) => amount(giveHere(id, k * n), id)).join(', ') + '.';
  });
  registerCommand('finish', 'finish: all jobs at all stations are done', () => {
    let n = 0; for (const it of built().slice()) if (it.jobs && it.jobs.length) { n += it.jobs.length; for (const j of it.jobs) { const r = recipeOf(j.r); if (!r) continue; for (let i = 0; i < j.n; i++) { if (r.gives) sum(it.out, r.gives); else if (!((r.sort === 'machine' || r.sort === 'rocket') && r.made(it) !== false)) it.out[HOLD + r.id] = (it.out[HOLD + r.id] || 0) + 1; } } it.jobs = []; changed(it); }
    return n ? `${n} jobs done.` : 'There are no jobs.';
  });
}
/** For tests: the stations as plain data. */
export const workshopView = () => store.built.map((it) => ({ id: it.id, kind: it.kind, x: +it.x.toFixed(2), z: +it.z.toFixed(2), rot: +(it.rot || 0).toFixed(3), jobs: it.jobs && it.jobs.map((j) => ({ r: j.r, n: j.n, left: +j.left.toFixed(4) })), out: it.out && { ...it.out }, slots: it.slots && it.slots.filter(Boolean).map((q) => ({ key: q.key, n: q.n })) }));
