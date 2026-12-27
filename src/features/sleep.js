// Sleeping and fainting (docs/around-the-world.md, step 4). Z by your tent or by a fire that burns (or E at the tent): you
// sleep till morning, or for six hours by day, and the sky runs over you meanwhile. When something you need has been at
// nothing for a while you faint: the picture closes, six hours are gone, and you wake by a fire: at your camp if it is
// near, else at the nearest shelter or hearth there is, else where somebody has laid you on dry ground close by.
import * as THREE from 'three';
import { smooth, angDiff, turnTo } from '../core/math.js';
import { camera } from '../core/render.js';
import { heightAt, slopeAt, walkable, onIce, onDock, nearReserved, landNear, riverNear, seaAt, tarnDepth } from '../core/shape.js';
import { hooks, obstacles } from '../core/state.js';
import { wayFrom, latLon, travel } from '../core/fold.js';
import { player, hero, standUp } from '../characters/player.js';
import { resetMoves } from '../characters/moves.js';
import { yawnPose } from '../characters/needpose.js';
import { activity } from '../systems/activity.js';
import { registerAction, moving } from '../systems/actions.js';
import { DAY, dayNow, daysGone } from '../systems/clock.js';
import { voyage, openFor, eastOf, hourWords, farWords, HOUR, OFF, DEEP } from '../systems/course.js';
import { helm, letGo, chartHeld, goneOn, calm, nameOf, onLand, waits } from '../systems/helm.js';
import { soonAt, soonOver, readyThere } from '../systems/setdown.js';
import { comeClose, goBack, inTheWay } from '../systems/closeup.js';
import { camState } from '../systems/input.js';
import { needs, NEEDS, WAKE_AT, COSY, play, busy, advance, here, lookAbout, newWeather, veil, setFaint, faint, fainted, havensNear, setCalm, hurry, lasts } from '../systems/needs.js';
import { hoursToSpare } from '../systems/doom.js';
import { afloatBy, boatTo, ride, bringAlong } from '../systems/ride.js';
import { store, saveSoon } from '../systems/save.js';
import { keep } from '../systems/kept.js';
import { timeCtl, wrap24, solar, drift } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { have } from '../systems/items.js';
import { has } from '../systems/pack.js';
import { builtNear } from '../systems/build.js';
import { registerCommand } from '../ui/console.js';
import { toast } from '../ui/hud.js';
import { addFire, burns, fireNear, hoursLeft, layOn, setFire } from './campfire.js';
import { tentNear, bedSpot, campSpot, campFire, inTent, pitchCamp, campRoom } from './camp.js';
import { stateOf, stationName } from './workshop.js';
import { friend, friendNear, friendSpot, saidWith, morningWords } from './friend.js';
import { leaveFire, byTheFire } from './meals.js';
import { dropJourney } from './journey.js';
import { markGoal } from './goals.js';
import { leavePhoto } from './photo.js';

/** What o'clock morning is, how long a rest by day is, how long a faint; and how far off your camp may be for you to be brought to it (m). */
const MORNING = 7.6, REST = 6, FAINT = 6, BROUGHT = 3000;
const night = (h = timeCtl.hour) => h > Math.min(20.5, solar.sunset + 0.4) || h > 21.5 || h < 4.6;
/** How long you would sleep now (hours). */
const howLong = () => (night() ? wrap24(MORNING - timeCtl.hour) : REST);
/** Awake enough, but cold, and nothing out here to be warm by: the tent is for that too, by day. */
const chilled = () => needs.warmth < 0.6 && here.felt < COSY && !night() && needs.sleep >= 0.7;
const V = new THREE.Vector3();

// ── The view of the sleeper ────────────────────────────────────
let shot = null; // (where the camera stands meanwhile, and where it looks)
/** A low place some steps before a spot, the sky over it: the free one of a few (no tree close to the line of sight, no hill in it). */
function shotOf(x, z, rot, far = 6.4, look = 2.35) {
  let best = null, bs = -1e9;
  for (const side of [0.5, -0.5, 0.85, -0.85, 0.15, 1.25, -1.25]) {
    const a = rot + side, px = x + Math.sin(a) * far, pz = z + Math.cos(a) * far, g = heightAt(x, z), y = Math.max(heightAt(px, pz), 0.05) + 0.85; const s = -Math.abs(Math.abs(side) - 0.5) - Math.max(0, y - g - 2.4) * 0.6 - Math.max(0, g - y) * 0.3 - inTheWay(px, y, pz, x, g + 1, z);
    if (s > bs) { bs = s; best = { at: new THREE.Vector3(px, y, pz), to: new THREE.Vector3(x, g + look, z) }; }
  }
  return best;
}
hooks.camera.unshift((dt, camTarget) => {
  if (!shot) return false; shot.t += dt; camTarget.set(player.x, player.y + 1.3, player.z);
  camera.position.copy(shot.at); camera.position.y += shot.t * 0.045; camera.lookAt(V.copy(shot.to).setY(shot.to.y + shot.t * 0.06)); return true;
});

// ── Sleeping ───────────────────────────────────────────────────
/**
 * Where you lie down by a fire, `r` metres from its middle, your feet to it: on the side `from` (radians) if there is room for the whole of you there (and for her at your side, `two`), else as near to
 * that as there is. (There was asked for room to stand only: he slept with his head in a chest.)
 */
function bedBy(f, r, from, two) {
  const about = obstacles.filter((o) => o !== f.block && Math.hypot(o.x - f.x, o.z - f.z) < o.r + r + 1.8); let best = null, bs = Infinity;
  for (let i = 0; i < 24; i++) {
    const n = Math.ceil(i / 2), a = from + (i % 2 ? 1 : -1) * n * 0.262, ux = Math.sin(a), uz = Math.cos(a); let s = n * 0.12 + (f.keepOff && f.keepOff(a) ? 6 : 0);
    for (const side of two ? [0, 0.84] : [0]) for (const d of [-0.4, 0.05, 0.5, 0.95]) { // (from the feet to the head)
      const x = f.x + ux * (r + d) - uz * side, z = f.z + uz * (r + d) + ux * side; s += Math.abs(heightAt(x, z) - f.y) * 1.2 + (walkable(x, z) ? 0 : 3) + (about.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.28) ? 4 : 0);
    }
    if (s < bs) { bs = s; best = { x: f.x + ux * r, z: f.z + uz * r, rot: a + Math.PI }; }
  }
  return best;
}
const beds = [];
/** Another place with a bed: `fn(x, z)` gives null, or where you lie `{ x, z, rot, her: { x, z, rot }, up: { x, z, rot }, eye: [x, y, z], to: [x, y, z], tucked(you, her) }` (the round room of world/observatory.js). */
export const addBed = (fn) => { beds.push(fn); };
const bedHere = () => { for (const fn of beds) { const b = fn(player.x, player.z); if (b) return b; } return null; };
/** Where you would lie down from here. Whoever is tired is led to a tent or a fire some steps off: three steps further away the same key lay you down in the grass to look at the stars. (`any`: a fire that is out will do.)
 * By a fire with your tent beside it you sleep in the tent. (They had pitched it, and lay down in the wet grass before it, 2026-12-27.) */
const wayOfSleep = (any = false) => { const far = needs.sleep < 0.7 || any, f = fireNear(player.x, player.z, far ? 8 : 4.2, any); if (tentNear(far ? 11 : f ? 12 : 3.3)) return 'tent'; return bedHere() ? 'bed' : f ? 'fire' : null; };
let nap = null; // (while you sleep: { hours, gone, why })
/** What woke you before the morning. */
const WOKE = { cold: 'You wake shivering.', thirst: 'You wake with a dry mouth: you need water.', rock: 'You wake. It is as light as day.', warm: 'You are warm and dry again.' };
/** For tests. */
export const sleepView = () => ({ sleeping: !!nap, gone: nap ? nap.gone : 0, hours: nap ? nap.hours : 0, stray: !!store.needs.stray, shot: !!shot });
const mornings = [];
/** Call `fn(bed)` when you have slept through to the morning. */
export const onMorning = (fn) => { mornings.push(fn); };
/** Lie down and sleep: in the tent, by a fire, or (`where` null) just where you are; `warm`: only till you are warm again; `rest`: awake, for the hours to go by (`till(hours gone)`: a word, once there is a reason to get up). Resolves with the hours slept. */
export async function sleep({ where = wayOfSleep(), warm = where === 'tent' && chilled(), hours = warm ? 5 : howLong(), rest = false, till = null } = {}) {
  if (busy()) return 0; leaveFire(); if (player.seat) standUp();
  const with2 = !!friend && (friendNear(where === 'tent' ? 40 : 22) || friend.st.together);
  const B = where === 'bed' ? bedHere() : null, f = where === 'tent' ? campFire : where === 'fire' ? fireNear(player.x, player.z, 8, rest) : null, bed = where === 'tent' ? bedSpot(0) : B || (f ? bedBy(f, f.r + 1.35, Math.atan2(player.x - f.x, player.z - f.z), with2) : { x: player.x, z: player.z, rot: player.rot });
  const side = { x: Math.cos(bed.rot) * 0.84, z: -Math.sin(bed.rot) * 0.84 }, her = where === 'tent' ? bedSpot(1) : B ? B.her : { x: bed.x + side.x, z: bed.z + side.z, rot: bed.rot }, was = { dawn: !rest && night(), x: player.x, z: player.z }, rate = wx.rate, eyes = (secs) => { if (!rest) hero.face.flash('sleepy', secs); };
  // wood for the night, if you have it
  if (rest); else if (f && burns(f)) while (hoursLeft(f) < Math.min(hours, 14) + 0.3 && have('wood') && layOn(f)); else if (f && where === 'tent' && have('wood') && wx.rain < 0.4) { setFire(f, 3); while (hoursLeft(f) < Math.min(hours, 14) + 0.3 && layOn(f)); }
  const secs = 3.4 + Math.min(4.2, hours * 0.36), N = nap = { hours, gone: 0, why: null }; let k0 = 0;
  const wake = () => { N.up = true; hurry(); }, lie = () => { player.x = bed.x; player.z = bed.z; player.rot = bed.rot; player.slide = null; };
  if (with2) friend.say('', 0.01); // (whatever she was saying)
  await play([
    { secs: 0.9, each: (k, dt) => { player.asleep = true; eyes(0.3); veil.set(smooth(0.35, 1, k), ''); if (where !== 'tent') player.rot += Math.atan2(Math.sin(bed.rot - player.rot), Math.cos(bed.rot - player.rot)) * Math.min(1, dt * 5); },
      done: () => { lie(); player.lieAmt = 1; inTent.on = where === 'tent'; if (B) B.tucked(true, with2); if (with2) { friend.st.nap = her; } shot = Object.assign(B ? { at: new THREE.Vector3(...B.eye), to: new THREE.Vector3(...B.to) } : shotOf(where === 'tent' ? campSpot(0, 1.2).x : bed.x, where === 'tent' ? campSpot(0, 1.2).z : bed.z, where === 'tent' ? bed.rot : f ? Math.atan2(f.x - bed.x, f.z - bed.z) : bed.rot, where === 'tent' ? 6.4 : 5.6), { t: 0 }); } },
    { secs: 0.8, each: (k) => { lie(); veil.set(1 - smooth(0, 1, k), ''); eyes(0.3); } },
    { secs, each: (k) => {
      lie(); eyes(0.4); if (N.up) return; const s = smooth(0, 1, k), dh = Math.min((s - k0) * hours, hours - N.gone); k0 = s; wx.rate = 2.5; wx.nextChange = Math.min(wx.nextChange, 0.05);
      if (dh > 0) { advance(dh, { asleep: !rest, least: 0.04 }); N.gone += dh; }
      const why = rouse(N.gone) || (warm && needs.warmth > 0.98 ? 'warm' : null) || (till && till(N.gone)); if (why) { N.why = why; wake(); }
      if (moving() && k > 0.15) wake();
    } },
    { secs: 0.55, each: (k) => { lie(); eyes(0.3); veil.set(smooth(0, 1, k), ''); },
      done: () => {
        wx.rate = rate; shot = null; inTent.on = false; if (B) B.tucked(false, false); if (friend) friend.st.nap = null; const out = where === 'tent' ? campSpot(0.95, 2.1) : B ? B.up : bed; player.x = out.x; player.z = out.z; player.rot = where === 'tent' ? campSpot().rot : out.rot; camState.yaw = player.rot + Math.PI - 0.35; camState.pitch = 0.27; if (where === 'tent') player.lieAmt = 0;
        if (with2) { const q = where === 'tent' ? campSpot(-0.95, 2.1) : her; friend.st.x = q.x; friend.st.z = q.z; friend.st.lie = where === 'tent' ? 0 : 1; }
      } },
    { secs: 1.5, each: (k) => { player.asleep = false; veil.set(1 - smooth(0, 0.8, k), ''); hero.face.flash(k < 0.6 && !rest ? 'sleepy' : 'happy', 0.4); stretch = k; } },
  ]);
  wx.rate = rate; shot = null; inTent.on = false; if (B) B.tucked(false, false); if (friend) friend.st.nap = null; player.asleep = false; nap = null; stretch = 0; veil.set(0, ''); lookAbout(); saveSoon();
  if (rest) { toast(restedFor(N.gone, N.why), 5); return N.gone; }
  const h = Math.round(N.gone), rested = needs.sleep > 0.75; if (rested || N.gone > 4) markGoal('sleep');
  toast(N.why === 'cold' && f ? 'You wake shivering: the fire is out, and the cold has crept in.' : WOKE[N.why] ? WOKE[N.why] : was.dawn && N.gone > hours - 0.6 ? (rested ? 'Morning. You slept well.' : 'Morning.') : `You slept for ${h} ${h === 1 ? 'hour' : 'hours'}.`, 4);
  if (!N.why && was.dawn) for (const fn of mornings) fn(bed);
  if (with2 && !N.why && was.dawn) friend.say(morningWords(), 4);
  return N.gone;
}
let stretch = 0;
/** What wakes whoever sleeps before their time, `gone` hours in: nobody sleeps on in the cold, or wet through, or parched, nor when the rock comes. */
const rouse = (gone) => (gone > 1 && needs.warmth < 0.14 && here.felt < 8 ? 'cold' : gone > 1 && needs.water < 0.05 ? 'thirst' : hoursToSpare() <= 0 ? 'rock' : null);

// ── Resting ────────────────────────────────────────────────────
// By day, and not tired, there was no way to let the time pass: who had a day to wait for the splitter stood by the fire and watched the clock. Where you could sleep you can rest as well: six hours at the most, till the
// evening, till something you need runs low, or till a station of yours near by has done its work.
const LOW = { food: 'You are getting hungry.', water: 'You are getting thirsty.', warmth: 'You are getting cold.', sleep: 'You are getting tired.', air: 'The air is thin here.' }, SPARE = 0.26, TILL = { food: 'hungry', water: 'thirsty', warmth: 'cold', sleep: 'tired', air: 'dizzy' };
/** Why you cannot sit there any longer. ("Wait for the wind, about 2 hours", and after eighteen minutes: "Not an hour later." Nobody said that it was the cold.) */
const TOO = { food: 'You are too hungry to wait any longer.', water: 'You are too thirsty to wait any longer.', warmth: 'You are too cold to wait any longer.', sleep: 'You are too tired to wait any longer.', air: 'The air is too thin to wait any longer.' };
/** The work of yours near by that is done first: `{ hours, name: 'the splitter' }`, or null. */
function workNear() {
  let best = null; for (const it of builtNear(player.x, player.z, 150, (q) => !!q.jobs && q.jobs.length > 0)) { const s = stateOf(it); if (s.job && s.speed > 0.01 && Number.isFinite(s.hours) && (!best || s.hours < best.hours)) best = { hours: s.hours, name: 'the ' + stationName(it.kind) }; } return best;
}
/** How long you would rest now, and what for: `{ hours, work }`. */
const restNow = () => { const work = workNear(); return work && work.hours < REST ? { hours: Math.max(0.2, work.hours + 0.03), work } : { hours: REST, work: null }; };
const restWords = () => { const { hours, work } = restNow(); const L = work && lasts(hours, SPARE); return L ? tillLow('Rest', L) : work ? `Rest till ${work.name} is done (about ${hourWords(hours)})` : 'Rest for some hours'; };
/** What is promised where one of your needs ends it sooner. */
const tillLow = (what, L) => `${what} for ${hourWords(L.h)} (then you are ${needs[L.k] < 0.45 ? 'very ' : ''}${TILL[L.k]})`;
/** What makes you get up, some hours into it (`from`: the hour it was). Whoever waits for something (`work`, or `on`: for the wind) waits into the evening as well. */
const upFrom = (from, work, hours, on = !!work) => (gone) => { const low = NEEDS.find((n) => needs[n] < SPARE); return low ? LOW[low] : !on && night(wrap24(from + gone)) ? 'It is evening.' : work && gone >= hours - 0.02 ? `${work.name[0].toUpperCase()}${work.name.slice(1)} is done.` : null; };
const span = (h) => (h < 0.92 ? `${Math.max(1, Math.round(h * 12)) * 5} minutes` : h < 1.5 ? 'An hour' : `${Math.round(h)} hours`), goneBy = (h) => `${span(h)} ${span(h) === 'An hour' ? 'has' : 'have'} gone by.`;
const restedFor = (gone, why) => `${WOKE[why] || why || ''}${why ? ' ' : ''}${goneBy(gone)}`;
function rest(where) { const from = timeCtl.hour, { hours, work } = restNow(); return sleep({ where, warm: false, hours, rest: true, till: upFrom(from, work, hours) }); }

/** Some hours on board, on a boat that lies still or in a closed cabin: the picture closes, and it is morning (or, `till`: awake, till there is a reason to get up). Resolves with the hours gone. */
async function sleepAboard(hours = howLong(), till = null) {
  if (busy()) return 0; const night2 = !till && night(); let gone = 0, why = null;
  await play([
    { secs: 1.5, each: (k) => { if (!till) hero.face.flash('sleepy', 0.3); veil.set(smooth(0, 1, k), ''); } },
    { secs: 0, done: () => { while (gone < hours - 1e-6 && !why) { const h = Math.min(0.5, hours - gone); advance(h, { asleep: !till, least: 0.04 }); gone += h; why = rouse(gone) || (till && till(gone)); } newWeather(); } },
    { secs: 2.8, each: (k) => veil.set(1, k > 0.08 && k < 0.9 ? WOKE[why] || (till ? restedFor(gone, why) : night2 ? 'Morning.' : `${Math.round(gone)} hours later.`) : '') },
    { secs: 1.2, each: (k) => veil.set(1 - k, ''), done: () => { veil.set(0, ''); lookAbout(); saveSoon(); } },
  ]);
  if (gone > 4 && !till) markGoal('sleep'); return gone;
}

// ── A night under sail ─────────────────────────────────────────
// With the sail up you need not lie still for the night. Your friend takes the tiller (alone, you tie it fast), and the boat goes on by the wind of each hour, as fast as it would with you at the helm: if a course is
// held (systems/helm.js), to the mark, on one side of the wind and then the other where it lies up wind, round the land between, and it stops short of the shore there; else straight on, and where a coast comes near the
// sail goes down and you sleep on: in the morning there is land before the bow. (A wide sea took a third of every day for lying still.) Awake you can let some hours go by like that at the helm, till there is land to be
// seen: as many hours by the clock, and not all of them on yours.
/** Where the boat will be, a tenth of an hour after another, if it goes on by itself for so many hours. Known as the picture closes: so the land where you will be can be made ready in time (systems/setdown.js). */
function tripFrom({ x, z, rot, side = 0 }, hours, at, chart) { const out = []; for (const q of voyage({ x, z, rot, at, chart, side })) { out.push(q); if (q.end || q.h >= hours) break; } return out; }
/** Where it is on that way after `h` hours. */
function along(T, h) { const last = T[T.length - 1], i = Math.floor(h * 10 + 1e-6); if (i >= T.length - 1) return last; const a = T[i], b = T[i + 1], k = h * 10 - i; return { ...b, x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, rot: a.h ? a.rot : b.rot, gone: (a.gone || 0) + ((b.gone || 0) - (a.gone || 0)) * k, end: null }; }
/** After how many hours it is morning where the boat is by then: fifteen degrees to the hour, so sooner for whoever goes east, and later for whoever goes west. */
function tillMorning(T, hours, lon) { let h = Math.max(0, hours - 3); while (h < hours + 3) { const q = along(T, h); if (h + eastOf(q.x, q.z, lon) / 15 >= hours) break; h += 0.1; } return h; }
let abroad = null; // (the view of the boat meanwhile: { t, side, turn })
hooks.camera.unshift((dt, camTarget) => {
  if (!abroad || !ride.on) return false; const q = abroad, y = ride.level || 0, a = ride.head + q.side * (q.turn + q.t * 0.02); q.t += dt; camTarget.set(player.x, player.y + 1.3, player.z);
  camera.position.set(player.x + Math.sin(a) * 8.8, y + 0.95 + q.t * 0.05, player.z + Math.cos(a) * 8.8); camera.lookAt(V.set(player.x, y + 2.9 + q.t * 0.08, player.z)); return true;
});
/** From where you look at the boat meanwhile, `{ t, side, turn }`: with the open sea behind it, as far as there is any; best from windward, or the sail would hide you, and not along the sail, or there would be nothing of it. (For six hours the coast of home stood behind it, and it seemed not to have moved.) */
function seaward() {
  const wind = ride.side > 0 ? -1 : 1, first = Math.min(1.4, Math.max(0.95, ride.boom + 0.55)); let best = null, least = Infinity;
  for (const side of [wind, -wind]) for (const turn of [first, first + 0.45, 2.3, 2.7]) {
    let land = (side === wind ? 0 : 0.8) + 0.12 * (turn - first); // (how much land there is to be seen behind it, the nearer the more; and what is not so good about the place)
    for (let k = -2; k <= 2; k++) { const a = ride.head + side * turn + Math.PI + k * 0.26; for (const r of [120, 260, 450, 700, 1100, 1700]) if (seaAt(player.x + Math.sin(a) * r, player.z + Math.cos(a) * r) < 0.6) { land += 260 / (260 + r); break; } }
    if (land < least) { least = land; best = { t: 0, side, turn }; }
  }
  return best;
}
const kmText = (m) => (m < 950 ? Math.round(m / 50) * 50 + ' metres' : (m / 1000).toFixed(1) + ' kilometres');
/** What she says in the morning, with her hand on the tiller. */
const WATCH = [['I held it straight all night. The stars went round, and we went on.', 'calm'], ['Good morning! Something breathed beside us in the dark. I breathed back.', 'happy'], ['Water on every side. I counted twice.', 'think']], WATCH_DAY = ['You missed nothing. Water, and then more water.', 'happy'], LAND = ['Land! I took the sail down, and let you sleep.', 'wow'], SIGHTED = ['Land! There, do you see it?', 'wow'];
for (const [says, face] of [...WATCH, WATCH_DAY, LAND, SIGHTED]) saidWith(face, [says]);
const fresh = (least = 0.14) => NEEDS.every((n) => needs[n] >= least);
let clear = null; // (is there room ahead for it? asked again when the boat has gone on or turned)
const roomAhead = () => { const { x, z, rot } = player; if (!clear || Math.hypot(clear.x - x, clear.z - z) > 30 || Math.abs(angDiff(clear.rot, rot)) > 0.06) clear = { x, z, rot, ok: seaAt(x, z) > 0.9 && openFor(x, z, rot, 2 * OFF, DEEP) >= 2 * OFF - 40 }; return clear.ok; };
/** Hours go by while the boat sails on: you sleep, or (asleep false) you sit at the helm and look, till a coast comes near. Resolves with the hours gone. */
async function sailOn(asleep, hours = asleep ? howLong() : REST) {
  if (busy()) return 0; const dark = asleep && night(), two = ride.friend, rate = wx.rate, N = nap = { hours, gone: 0, why: null }; let T = null, P = null, chart = null, bound = null, from = 0, lon = 0; clear = null;
  const nod = () => { if (asleep) hero.face.flash('sleepy', 0.4); }, wake = (why) => { N.why = why || null; N.up = true; hurry(); }, far = () => (P && P.gone) || 0; if (two) friend.say('', 0.01);
  const said = () => { const h = Math.round(N.gone); return (!asleep && TOO[N.why] ? `${TOO[N.why]} ${goneBy(N.gone)}` : '') || WOKE[N.why] || (!asleep ? `${span(N.gone)} later.` : dark && N.gone > N.hours - 0.6 ? 'Morning.' : `You slept for ${h} ${h === 1 ? 'hour' : 'hours'}.`); };
  await play([
    { secs: 1.2, each: (k) => { nod(); ride.doze = asleep ? k : 0; veil.set(smooth(0.3, 1, k), ''); }, done: () => {
      ride.watch = asleep && two; abroad = seaward(); lon = latLon(player.x, player.z).lon; document.body.classList.add('under-sail');
      from = daysGone() * DAY; chart = chartHeld(); bound = chart && helm.mark; T = tripFrom({ x: player.x, z: player.z, rot: player.rot, side: helm.side }, hours + (dark ? 3 : 0), from, chart); const last = T[T.length - 1];
      if (dark) N.hours = tillMorning(T, hours, latLon(player.x, player.z).lon); else if (!asleep && last.end && last.h < hours) N.hours = Math.max(0.1, last.h); P = along(T, N.hours); soonAt(P.x, P.z);
    } },
    { secs: 0.8, each: (k) => { nod(); veil.set(1 - smooth(0, 1, k), ''); } },
    { secs: 4.2 + Math.min(4.2, hours * 0.36), each: (k) => {
      nod(); if (N.up) return; const dh = smooth(0, 1, k) * N.hours - N.gone; wx.rate = 2.5; wx.nextChange = Math.min(wx.nextChange, 0.05);
      if (dh > 0) { advance(dh, { asleep, least: 0.04 }); N.gone += dh; const q = along(T, N.gone); drift.lon = eastOf(q.x, q.z, lon); }
      const why = (!asleep && NEEDS.find((n) => needs[n] < 0.14)) || rouse(N.gone); if (why) wake(why); else if (moving() && k > 0.15) wake(); // (awake you do not sit there till you drop)
    } },
    { secs: 0.6, each: (k) => { nod(); veil.set(smooth(0, 1, k), ''); }, done: () => {
      P = along(T, N.gone); let at = N.gone; // (round a corner of the ball's six faces the plane shows the way on only from there, core/fold.js: once in a hundred nights it goes on from the corner)
      for (let n = 0; n < 4 && P.end === 'stop' && at - P.h > 0.2; n++) { travel(P.x, P.z); const left = at - P.h, more = tripFrom(P, left, from + (N.gone - left) * HOUR, chart), q = more[more.length - 1]; if (!(q.gone > 1)) break; P = { ...along(more, left), gone: P.gone + q.gone }; at = left; }
      soonAt(P.x, P.z);
    } },
    { secs: 9, each: (k) => { nod(); veil.set(1, said()); if (k > 0.012 && readyThere()) hurry(); }, done: () => { // (all the ground there was made as you arrived, five seconds and more behind a black picture: now it is there, or some words are)
      soonOver(); wx.rate = rate; abroad = null; drift.lon = 0; document.body.classList.remove('under-sail'); ride.watch = false; if (!ride.on) return; { const lies = afloatBy(P.x, P.z, P.rot) || P; boatTo(lies.x, lies.z, lies.rot); } if (P.end && (asleep || P.end !== 'land')) ride.up = ride.sail = ride.v = 0; else ride.v = ride.kind.onBy(P.x, P.z, P.rot, daysGone() * DAY);
      camState.yaw = P.rot + Math.PI; camState.pitch = ride.kind.view.pitch || 0.24; newWeather(); goneOn(P.side);
    } },
    { secs: 1.6, each: (k) => { if (asleep) { ride.doze = 1 - smooth(0, 0.6, k); hero.face.flash(k < 0.5 ? 'sleepy' : 'happy', 0.4); } veil.set(1 - smooth(0, 0.8, k), ''); } },
  ], { riding: true });
  soonOver(); wx.rate = rate; abroad = null; drift.lon = 0; nap = null; document.body.classList.remove('under-sail'); ride.watch = false; ride.doze = 0; veil.set(0, ''); lookAbout(); saveSoon(); if (asleep && N.gone > 4) markGoal('sleep');
  const end = P && P.end, left = P && (helm.on && helm.left > 0 ? helm.left : P.left), to = bound ? nameOf(bound) : '', came = `${two || !asleep ? 'The boat has come' : 'With the tiller tied the boat has come'} ${kmText(far())}`;
  toast(`${said()}${far() >= 40 ? ` ${came}${end === 'there' && to ? `, and we are close to ${to}` : to && left > 100 ? `: ${farWords(left)} are left to ${onLand(bound) ? 'the shore by ' : ''}${to}` : end === 'land' ? ', and there is land ahead' : ''}.` : end === 'land' ? ' There is land ahead.' : end === 'there' && to ? ` We are close to ${to}.` : ''}`, 6);
  if (two && !N.why && (end === 'land' || end === 'there' || (asleep && N.gone > 2))) { const [says, face] = end === 'land' || end === 'there' ? (asleep ? LAND : SIGHTED) : dark ? WATCH[Math.floor(dayNow()) % WATCH.length] : WATCH_DAY; friend.say(says, 5, face); }
  return N.gone;
}

// ── Fainting ───────────────────────────────────────────────────
let travelTo = null, strayFire = null;
/** Which way to face as you sink down on your back (the head comes to lie behind you): as you stand, or else round to where the ground is dry and level under all of you. */
function wayDown(x, z, rot) {
  const y = heightAt(x, z), wet = (px, pz) => { const r = riverNear(px, pz); return heightAt(px, pz) < 0.05 || tarnDepth(px, pz) > 0.02 || (r && r.d < r.w / 2); }; let best = rot, bs = Infinity;
  for (let i = 0; i < 16; i++) {
    const a = rot + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.393; let s = Math.abs(angDiff(rot, a)) * 0.12;
    for (const d of [0.45, 0.85, -0.45]) { const px = x - Math.sin(a) * d, pz = z - Math.cos(a) * d; s += Math.abs(heightAt(px, pz) - y) * 2 + (wet(px, pz) ? 3 : 0) + (obstacles.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r) ? 2 : 0); }
    if (s < bs) { bs = s; best = a; }
  }
  return best;
}
/** Level dry ground close to a spot, for one who has fallen: away from the water, the trails' middle and all that is built. */
function dryGround(x, z) {
  const fit = (px, pz) => walkable(px, pz) && !onIce(px, pz) && !onDock(px, pz) && heightAt(px, pz) > 0.6 && slopeAt(px, pz) < 0.3 && !nearReserved(px, pz, 2) && !obstacles.some((o) => Math.hypot(o.x - px, o.z - pz) < o.r + 1.4);
  for (let r = 5; r < 140; r *= 1.22) for (let i = 0; i < 12; i++) { const a = i * 2.399 + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (fit(px, pz)) return { x: px, z: pz }; }
  return landNear(x, z);
}
/** Where you wake after fainting here: `{ x, z, rot, fire, kind: 'camp' | 'haven' | 'stray', name }`. */
function wakingPlace(x, z) {
  const all = havensNear(x, z).map((h) => Object.assign({}, h, { far: wayFrom(x, z, h.x, h.z).far })).filter((h) => h.far < BROUGHT).sort((a, b) => (b.camp ? 1 : 0) - (a.camp ? 1 : 0) || a.far - b.far), h = all[0];
  if (h) return Object.assign(h, { kind: h.camp ? 'camp' : 'haven' });
  const p = dryGround(x, z), rot = Math.random() * Math.PI * 2; store.needs.stray = keep({ x: p.x + Math.sin(rot) * 1.9, z: p.z + Math.cos(rot) * 1.9, rot, until: 0 }); // (the fire somebody lit there)
  return { x: p.x, z: p.z, rot, fire: strayFire, kind: 'stray' };
}
const wait = (secs) => ({ secs, each: () => {} });
/** How your friend comes to be there when you wake, and what is to be done now: one line. (A picture without a fire said that you lay by one, and she asked for a stream.) */
const FOUND = { helm: 'You let go of the tiller, so I took it.', stick: 'You let go of the stick, so I took it.', hand: 'You fell over beside me.', near: 'I saw you fall, and ran.', land: 'I went to look for you, and found you lying there.', sea: 'I came after you in a small boat.' };
const NOW = { food: 'I gave you half of my bread. Find something to eat soon!', water: 'I gave you what was left in my bottle. Drink something soon!', warmth: 'You were as cold as ice. Stay by the fire a while!', cold: 'You were as cold as ice. We must get warm!', sleep: 'You were asleep before you touched the ground.', air: 'The air is too thin up there. We need our own.', fall: 'Does it still hurt? Mind the edge next time!' };
/** A spot right beside where you lie, on which somebody can stand; `not`: where nobody should (you will get up there). (In the round room of the observatory she was set down in the wall, and ran off to the nearest shore.) */
const besideYou = (not = null) => { for (const r of [1.3, 1.05, 1.7, 2.2]) for (const a of [1.57, -1.57, 2.1, -2.1, 1, -1, 2.9]) { const x = player.x + Math.sin(player.rot + a) * r, z = player.z + Math.cos(player.rot + a) * r; if (walkable(x, z) && !obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.25) && !(not && Math.hypot(not.x - x, not.z - z) < 0.9)) return { x, z }; } return { x: player.x + Math.cos(player.rot) * 0.9, z: player.z - Math.sin(player.rot) * 0.9 }; };
/** Does the way from here to there lead over the sea? */
const overSea = (a, b) => { for (let i = 1; i < 24; i++) if (seaAt(a.x + ((b.x - a.x) * i) / 24, a.z + ((b.z - a.z) * i) / 24) > 0.6) return true; return false; };
/** How a faint goes (systems/needs.js calls this). */
async function fall(why) {
  const riding = activity.within('ride'); if (riding && !player.putDown) return false; // (it waits till you are down, then)
  leavePhoto(); // (or you wake with the camera elsewhere and nothing to be seen on the screen)
  if (activity.within('journey')) dropJourney(); leaveFire(); if (player.seat) standUp(); let from = keep({ x: player.x, z: player.z }), place = null, words = '', lit = false, brought = ''; const her = friendSpot() && friend.st, how = !her ? '' : riding && ride.friend ? (ride.kind.helm ? 'helm' : ride.kind.flies ? 'stick' : 'hand') : her.together ? 'hand' : friendNear(30) ? 'near' : overSea(her, player) ? 'sea' : 'land'; // (kept: it stays that spot on the ball, however far you are carried)
  if (!riding) comeClose({ dist: 3.4, pitch: 0.5, rate: 1.1 }); hero.face.flash('sleepy', 4); const down = onDock(from.x, from.z) ? player.rot : wayDown(from.x, from.z, player.rot);
  // (at the wheel: the eyes close, and it comes to stand by itself meanwhile)
  const wentDown = riding ? { secs: 2.2, each: (k) => { hero.face.flash('sleepy', 0.4); veil.set(smooth(0.1, 0.9, k) - 0.2 * Math.exp(-(((k - 0.55) / 0.08) ** 2)), ''); }, done: () => { player.putDown(); from = keep({ x: player.x, z: player.z }); } } : { secs: 2.7, each: (k, dt) => { player.rot = turnTo(player.rot, down, dt * 4); if (k > 0.22) player.asleep = true; hero.face.flash(k < 0.22 ? 'worried' : 'sleepy', 0.4); veil.set(smooth(0.3, 1, k) - 0.16 * Math.exp(-(((k - 0.62) / 0.07) ** 2)), ''); } }; // (the eyes fall to, open once more, and close)
  const gone = { secs: 0.05, done: () => {
    resetMoves(); place = wakingPlace(from.x, from.z); advance(FAINT, { asleep: true, least: 0 }); for (const k of NEEDS) needs[k] = Math.max(needs[k], k === why ? 0.5 : WAKE_AT); needs.wet = 0; // (what you fell for has been seen to: somebody gave you to drink)
    const far = wayFrom(from.x, from.z, place.x, place.z).far; if ((far > 60 || riding) && travelTo) travelTo(place.x, place.z); else { player.x = place.x; player.z = place.z; player.slide = null; }
    if (her && place.kind !== 'stray' && far > 40) brought = bringAlong(from, place);
    newWeather(); goBack(9); player.asleep = true; player.lieAmt = 1; lit = !!place.fire && wx.storm < 0.55; words = `${!lit ? (place.kind === 'camp' ? 'You wake in your camp.' : place.kind === 'stray' ? 'Somebody has carried you to dry ground.' : place.fire ? 'You wake at home.' : 'You wake at ' + place.name + '.') : place.kind === 'stray' ? 'Somebody has laid you by a fire.' : place.kind === 'camp' ? 'You wake by your fire.' : 'You wake by the fire.'} Six hours are gone.`;
  } };
  // (a bed there, and no fire: in it you lie, seen as on any night in it, and get up beside it. `UP`: when, in seconds after the eyes open)
  let set = false, B = null, up = false; const UP = 3.9, rise = () => { up = true; shot = null; B.tucked(false, false); player.x = B.up.x; player.z = B.up.z; player.rot = B.up.rot; player.asleep = false; camState.yaw = player.rot + Math.PI - 0.35; camState.pitch = 0.27; };
  const read = { secs: 3.4, each: (k) => {
    // (a moment later the fire there has found its place on the ground)
    if (!set && k > 0.1) { set = true; const f = place.fire; if (f) { if (lit) { setFire(f, 5); f.state().wood = 1; } const b = bedBy(f, f.r + 1.2, place.kind === 'camp' ? campSpot().rot + 0.9 : Math.atan2(player.x - f.x, player.z - f.z), !!her); player.x = b.x; player.z = b.z; player.rot = b.rot; } camState.pitch = 0.26; B = f ? null : bedHere(); if (B) { player.x = B.x; player.z = B.z; player.rot = B.rot; B.tucked(true, false); shot = { at: new THREE.Vector3(...B.eye), to: new THREE.Vector3(...B.to), t: 0 }; words = `Somebody has put you to bed in ${place.name}. Six hours are gone.`; }
      { const off = (a) => { const px = player.x + Math.sin(a) * 5, pz = player.z + Math.cos(a) * 5; return inTheWay(px, Math.max(heightAt(px, pz), player.y) + 1.6, pz, player.x, player.y + 0.8, player.z); }, side = [-1.95, 1.95, -2.5, 2.5, 2.9].map((d, i) => [d, off(player.rot + d) + i * 0.02]).sort((a, b) => a[1] - b[1])[0][0]; camState.yaw = player.rot + side; } // (from the side: you, the fire at your feet, and her beside you)
      if (her) { const q = besideYou(B && B.up); her.x = q.x; her.z = q.z; her.rescue = null; her.met = true; } }
    veil.set(1, k > 0.12 && k < 0.94 ? words : ''); hero.face.flash('sleepy', 0.4);
  } };
  const open = { get secs() { return B ? UP + 1.4 : 2.6; }, each: (k) => {
    if (B) { const s = k * (UP + 1.4), e = s / 2.6; if (s >= UP && !up) rise(); player.asleep = !up; hero.face.flash(e < 0.55 ? 'sleepy' : 'think', 0.4); veil.set(s < UP - 0.5 ? 1 - smooth(0, 0.34, e) + 0.62 * Math.exp(-(((e - 0.45) / 0.08) ** 2)) : s < UP ? smooth(UP - 0.45, UP - 0.05, s) : 1 - smooth(UP + 0.05, UP + 1, s), ''); return; }
    player.asleep = k < 0.55; hero.face.flash(k < 0.55 ? 'sleepy' : 'think', 0.4); veil.set(1 - smooth(0, 0.34, k) + 0.62 * Math.exp(-(((k - 0.45) / 0.08) ** 2)), ''); }, done: () => { player.asleep = false; veil.set(0, ''); } };
  const ok = await play([wentDown, gone, read, wait(0.1), open], { riding }); if (!ok) { goBack(); return false; } if (B && !up) rise();
  if (her && friendNear(9)) friend.say(`${FOUND[how]} ${NOW[why === 'warmth' && !lit ? 'cold' : why] || NOW.fall}${brought ? ` Your ${brought} is here too.` : ''}`, 7.5, 'worried');
  saveSoon(); fainted({ why, hours: FAINT, from, to: { x: player.x, z: player.z } }); return true;
}

/** `go(x, z)` sets you down somewhere far away (main.js travelTo). */
export function initSleep(go) {
  travelTo = go; setFaint(fall);
  if (store.needs.stray) store.needs.stray = keep(store.needs.stray);
  strayFire = addFire({ id: 'stray', name: 'the fire', r: 0.5, logs: 0, at: () => store.needs.stray || null, state: () => store.needs.stray || {} });
  const can = (sitting = false) => (activity.free || (sitting && (byTheFire() || (activity.is('sit') && player.seat)))) && !busy() && !moving() && player.move < 0.4 && !player.mode, wish = () => night() || needs.sleep < 0.7, words = () => (night() ? 'Sleep till morning' : 'Sleep for six hours'), tent = (reach) => tentNear(reach) && chilled();
  registerAction({ id: 'sleep', key: 'KeyZ', keyLabel: 'Z', score: () => 6, available: () => can(true) && (wish() ? !!wayOfSleep() : tent(3.3)), label: () => (wish() ? words() : 'Warm up in the tent'), run: () => { sleep(); } });
  registerAction({ id: 'sleep-tent', key: 'KeyE', keyLabel: 'E', score: () => 3, available: () => can() && (wish() ? tentNear(2.6) : tent(2.6)), label: () => (!wish() ? 'Warm up in the tent' : night() ? 'Sleep in the tent' : 'Rest in the tent for six hours'), run: () => { sleep({ where: 'tent' }); } });
  // On a boat: with the sail up it goes on meanwhile, on its course or straight ahead (not with land before the bow, unless a course is held); else it lies still, and a sail that stands is taken down first.
  // (For all that a boat had to have way on it. After a night at sea the sail is down, or land is ahead: Z did nothing then, and said nothing.)
  const aboard = () => ride.on && activity.is('ride') && !busy(), sails = () => aboard() && !!ride.kind.onBy && ride.up > 0 && hoursToSpare() > 0 && (wish() || (fresh() && !lasts(breeze() ? breeze() + 0.2 : 1, 0.14))) && (helm.on ? wish() || breeze() || !(helm.berth && helm.left < 520) : roomAhead()); // (nor awake, when it only has to come in to the shore: Z took six hours for the last hundred metres)
  const still = () => aboard() && !ride.air && (ride.kind.home === 'water' || ride.kind.closed) && (ride.v < 1 || !!ride.kind.helm) && !sails(), lower = () => { if (ride.kind.helm) { letGo(); ride.up = 0; } };
  const tillClose = () => (helm.hours && helm.left > 0 ? helm.hours * Math.max(0.05, 1 - 220 / helm.left) : helm.hours); // (it stops short of the shore: the hours till then)
  const breeze = () => { const c = calm(); return c && c.known && c.hours !== null && c.hours <= 10 ? c.hours : 0; }, sixOn = () => { const to = helm.on ? nameOf(helm.mark) : '', h = helm.on && tillClose(), L = lasts(h && h < REST ? h : REST, 0.14); return L ? tillLow('Sail on', L) : to ? (h && h < REST ? `Sail on to ${to} (about ${hourWords(h)})` : `Sail on for six hours, to ${to}`) : 'Sail on for six hours'; };
  registerAction({ id: 'sleep-aboard', key: 'KeyZ', keyLabel: 'Z', score: () => 6, available: () => still() && wish(), label: () => (ride.kind.helm && ride.up ? `Lower the sail, and s${words().slice(1)}` : words()), run: () => { lower(); sleepAboard(); } });
  registerAction({ id: 'sleep-sailing', key: 'KeyZ', keyLabel: 'Z', score: () => (!wish() && breeze() ? 60 : 6), available: sails, label: () => (wish() ? `${words()}, sailing on${helm.on ? ` to ${nameOf(helm.mark)}` : ''}` : breeze() ? `Wait for the wind (about ${hourWords(breeze())})` : sixOn()), run: () => { const b = !wish() && breeze(), L = !wish() && !b && lasts(REST, 0.14); sailOn(wish(), b ? b + 0.2 : L ? L.h : undefined); } });
  waits.can = () => { const o = sails() || (spare() && still()); return o; };
  // Awake and with time to spare: it only passes the time, and stands after all that is of use.
  const spare = () => !wish() && fresh(SPARE + 0.04) && hoursToSpare() > 1;
  registerAction({ id: 'rest', key: 'KeyZ', keyLabel: 'Z', idle: true, score: () => 1, available: () => spare() && can(true) && !!wayOfSleep(true), label: restWords, run: () => { rest(wayOfSleep(true)); } });
  registerAction({ id: 'rest-aboard', key: 'KeyZ', keyLabel: 'Z', idle: () => !breeze(), score: () => (breeze() ? 60 : 1), available: () => spare() && still(), label: () => { const b = breeze(), L = b && lasts(b, SPARE); return L ? tillLow('Wait', L) : b ? `Wait for the wind (about ${hourWords(b)})` : 'Rest for some hours'; }, run: () => { lower(); const h = breeze() || REST; sleepAboard(h, upFrom(timeCtl.hour, null, h, !!breeze())); } });
  // Tired, and nothing to lie down by: the tent you carry. (It could be pitched out of the backpack only, and who was tired looked for it there last.)
  // (In the rain also beside a fire: there it is dry, and the fire is not enough.)
  let sure = 0, room = null; const roomHere = () => { const { x, z, rot } = player, now = performance.now(); if (!room || now > room.till || Math.hypot(room.x - x, room.z - z) > 0.8 || Math.abs(angDiff(room.rot, rot)) > 0.3) room = { x, z, rot, till: now + 3000, ok: campRoom() }; return room.ok; };
  const soaked = () => wx.rain > 0.3 && !(here.shelter && here.shelter.wind > 0.7), camping = () => needs.sleep < (night() ? (soaked() ? 0.95 : 0.7) : 0.5) && activity.free && can() && has('tent') && !aboard() && (!wayOfSleep() || (!store.camp && soaked() && wayOfSleep() === 'fire' && roomHere())), standsOff = () => (store.camp ? wayFrom(player.x, player.z, store.camp.x, store.camp.z).far : 0);
  registerAction({ id: 'camp-here', key: 'KeyZ', keyLabel: 'Z', score: () => (wayOfSleep() ? 7 : 5), available: camping, label: () => (!store.camp ? 'Pitch your camp here' : performance.now() < sure ? 'Yes, move my camp here' : `Move your camp here (it stands ${farWords(standsOff())} away)`), run: () => { if (store.camp && performance.now() >= sure) { sure = performance.now() + 6000; return; } sure = 0; pitchCamp(); } });
  // And where nothing of all that can be, the key says why.
  const lacks = () => NEEDS.find((n) => needs[n] < SPARE + 0.04 && n !== 'sleep'), whyNot = () => { const n = lacks(), first = { food: 'You are too hungry to rest: eat something first.', water: 'You are too thirsty to rest: drink something first.', warmth: 'You are too cold to rest: get warm first.', air: 'The air is too thin to rest here.' }[n]; if (hoursToSpare() <= 1) return 'There is no time left to rest.'; if (first && !wish()) return first; return aboard() ? (ride.kind.home === 'water' ? 'Come to a stand first: then you can rest.' : 'Get off first: you can rest by a fire, a tent or a bed.') : `There is nothing to rest by here: go to a fire, a tent or a bed${has('tent') ? ', or pitch your own tent' : ''}.`; };
  registerAction({ id: 'rest-why', key: 'KeyZ', keyLabel: 'Z', quiet: () => true, score: () => -60, available: () => (activity.free ? (!moving() && player.move < 0.4) || !wayOfSleep(true) : aboard()) && !busy() && !player.mode, label: () => 'Rest', run: () => toast(whyNot(), 3.4) }); // (beside a bed, but still walking: the press waits till you stand, systems/actions.js)
  hooks.pose.push(() => { if (stretch > 0) yawnPose(hero, Math.sin(Math.PI * Math.min(1, stretch * 1.15)) * 0.9); });
  // a stray fire that has long gone out is cleared away once you are far from it
  let tidy = 5; hooks.frame.push((dt) => { if ((tidy -= dt) > 0) return; tidy = 5; const s = store.needs.stray; if (s && !busy() && !burns(strayFire) && Math.hypot(s.x - player.x, s.z - player.z) > 200) { store.needs.stray = null; saveSoon(); } });

  registerCommand('need', 'need <food | water | warmth | sleep | air | all> <0 to 1> | need clothes 0|1 | need calm on|off', (a) => {
    const k = (a[0] || '').toLowerCase(), v = +a[1];
    if (k === 'calm') { setCalm(a[1] !== 'off'); return a[1] !== 'off' ? 'No hunger, cold or thirst.' : 'You need food, water, warmth, sleep and air.'; }
    if (k && Number.isFinite(v) && a[1] !== undefined) { if (k === 'clothes') needs.clothes = v ? 1 : 0; else for (const q of k === 'all' ? NEEDS : NEEDS.filter((n) => n === k)) needs[q] = Math.min(1, Math.max(0, v)); lookAbout(); saveSoon(); }
    return `${NEEDS.map((q) => `${q} ${needs[q].toFixed(2)}`).join('  ')}  ·  the air ${here.air.toFixed(0)} °C, it feels like ${here.felt.toFixed(0)}${here.fire > 1 ? ' by the fire' : ''}${here.dressed ? ', warmly dressed' : ''}`;
  });
  registerCommand('sleep', 'sleep [hours]: where you are, or in the tent or by the fire if one is near', (a) => { sleep(+a[0] > 0 ? { hours: Math.min(24, +a[0]) } : {}); return 'Good night.'; });
  registerCommand('faint', 'faint [food | water | warmth | sleep | air | fall]', (a) => { faint((a[0] || 'food').toLowerCase()); return 'Everything goes dark.'; });
}
