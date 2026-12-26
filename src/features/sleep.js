// Sleeping and fainting (docs/around-the-world.md, step 4). Z by your tent or by a fire that burns (or E at the tent): you
// sleep till morning, or for six hours by day, and the sky runs over you meanwhile. When something you need has been at
// nothing for a while you faint: the picture closes, six hours are gone, and you wake by a fire: at your camp if it is
// near, else at the nearest shelter or hearth there is, else where somebody has laid you on dry ground close by.
import * as THREE from 'three';
import { smooth, angDiff, turnTo } from '../core/math.js';
import { camera } from '../core/render.js';
import { heightAt, slopeAt, walkable, onIce, onDock, nearReserved, landNear, riverNear, seaAt, tarnDepth } from '../core/shape.js';
import { hooks, obstacles, seasonState } from '../core/state.js';
import { drift, wayFrom, latLon, squareAt } from '../core/fold.js';
import { player, hero, standUp } from '../characters/player.js';
import { resetMoves } from '../characters/moves.js';
import { yawnPose } from '../characters/needpose.js';
import { activity } from '../systems/activity.js';
import { registerAction, moving } from '../systems/actions.js';
import { DAY, dayNow, daysGone } from '../systems/clock.js';
import { comeClose, goBack, inTheWay } from '../systems/closeup.js';
import { camState } from '../systems/input.js';
import { needs, NEEDS, WAKE_AT, COSY, play, busy, advance, here, lookAbout, newWeather, veil, setFaint, faint, fainted, havensNear, setCalm, hurry } from '../systems/needs.js';
import { hoursToSpare } from '../systems/doom.js';
import { boatTo, ride } from '../systems/ride.js';
import { store, saveSoon } from '../systems/save.js';
import { keep } from '../systems/kept.js';
import { timeCtl, wrap24, solar } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { have } from '../systems/items.js';
import { registerCommand } from '../ui/console.js';
import { toast } from '../ui/hud.js';
import { addFire, burns, fireNear, hoursLeft, layOn, setFire } from './campfire.js';
import { tentNear, bedSpot, campSpot, campFire, inTent } from './camp.js';
import { friend, friendNear, saidWith } from './friend.js';
import { leaveFire, byTheFire } from './meals.js';
import { dropJourney } from './journey.js';
import { stopDance } from './icedance.js';
import { markGoal } from './goals.js';
import { leavePhoto } from './photo.js';

/** What o'clock morning is, how long a rest by day is, how long a faint; and how far off your camp may be for you to be brought to it (m). */
const MORNING = 7.6, REST = 6, FAINT = 6, BROUGHT = 3000;
const night = () => { const h = timeCtl.hour; return h > Math.min(20.5, solar.sunset + 0.4) || h > 21.5 || h < 4.6; };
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
const wayOfSleep = () => { if (tentNear(3.3)) return 'tent'; return bedHere() ? 'bed' : fireNear(player.x, player.z, 4.2) ? 'fire' : null; };
let nap = null; // (while you sleep: { hours, gone, why })
/** What woke you before the morning. */
const WOKE = { cold: 'You wake shivering.', thirst: 'You wake with a dry mouth: you need water.', rock: 'You wake. It is as light as day.', warm: 'You are warm and dry again.' };
/** For tests. */
export const sleepView = () => ({ sleeping: !!nap, gone: nap ? nap.gone : 0, hours: nap ? nap.hours : 0, stray: !!store.needs.stray, shot: !!shot });
const mornings = [];
/** Call `fn(bed)` when you have slept through to the morning. */
export const onMorning = (fn) => { mornings.push(fn); };
/** Lie down and sleep: in the tent, by a fire, or (`where` null) just where you are; `warm`: only till you are warm again. Resolves with the hours slept. */
export async function sleep({ where = wayOfSleep(), warm = where === 'tent' && chilled(), hours = warm ? 5 : howLong() } = {}) {
  if (busy()) return 0; leaveFire(); if (player.seat) standUp();
  const with2 = !!friend && (friendNear(where === 'tent' ? 40 : 22) || friend.st.together);
  const B = where === 'bed' ? bedHere() : null, f = where === 'tent' ? campFire : where === 'fire' ? fireNear(player.x, player.z, 6) : null, bed = where === 'tent' ? bedSpot(0) : B || (f ? bedBy(f, f.r + 1.35, Math.atan2(player.x - f.x, player.z - f.z), with2) : { x: player.x, z: player.z, rot: player.rot });
  const side = { x: Math.cos(bed.rot) * 0.84, z: -Math.sin(bed.rot) * 0.84 }, her = where === 'tent' ? bedSpot(1) : B ? B.her : { x: bed.x + side.x, z: bed.z + side.z, rot: bed.rot }, was = { dawn: night(), x: player.x, z: player.z }, rate = wx.rate;
  // wood for the night, if you have it
  if (f && burns(f)) while (hoursLeft(f) < Math.min(hours, 14) + 0.3 && have('wood') && layOn(f)); else if (f && where === 'tent' && have('wood') && wx.rain < 0.4) { setFire(f, 3); while (hoursLeft(f) < Math.min(hours, 14) + 0.3 && layOn(f)); }
  const secs = 3.4 + Math.min(4.2, hours * 0.36), N = nap = { hours, gone: 0, why: null }; let k0 = 0;
  const wake = () => { N.up = true; hurry(); }, lie = () => { player.x = bed.x; player.z = bed.z; player.rot = bed.rot; player.slide = null; };
  if (with2) friend.say('', 0.01); // (whatever she was saying)
  await play([
    { secs: 0.9, each: (k, dt) => { player.asleep = true; hero.face.flash('sleepy', 0.3); veil.set(smooth(0.35, 1, k), ''); if (where !== 'tent') player.rot += Math.atan2(Math.sin(bed.rot - player.rot), Math.cos(bed.rot - player.rot)) * Math.min(1, dt * 5); },
      done: () => { lie(); player.lieAmt = 1; inTent.on = where === 'tent'; if (B) B.tucked(true, with2); if (with2) { friend.st.nap = her; } shot = Object.assign(B ? { at: new THREE.Vector3(...B.eye), to: new THREE.Vector3(...B.to) } : shotOf(where === 'tent' ? campSpot(0, 1.2).x : bed.x, where === 'tent' ? campSpot(0, 1.2).z : bed.z, where === 'tent' ? bed.rot : f ? Math.atan2(f.x - bed.x, f.z - bed.z) : bed.rot, where === 'tent' ? 6.4 : 5.6), { t: 0 }); } },
    { secs: 0.8, each: (k) => { lie(); veil.set(1 - smooth(0, 1, k), ''); hero.face.flash('sleepy', 0.3); } },
    { secs, each: (k, dt) => {
      lie(); hero.face.flash('sleepy', 0.4); if (N.up) return; const s = smooth(0, 1, k), dh = Math.min((s - k0) * hours, hours - N.gone); k0 = s; wx.rate = 2.5; wx.nextChange = Math.min(wx.nextChange, 0.05);
      if (dh > 0) { advance(dh, { asleep: true, least: 0.04 }); N.gone += dh; }
      const why = rouse(N.gone) || (warm && needs.warmth > 0.98 ? 'warm' : null); if (why) { N.why = why; wake(); }
      if (moving() && k > 0.15) wake();
    } },
    { secs: 0.55, each: (k) => { lie(); hero.face.flash('sleepy', 0.3); veil.set(smooth(0, 1, k), ''); },
      done: () => {
        wx.rate = rate; shot = null; inTent.on = false; if (B) B.tucked(false, false); if (friend) friend.st.nap = null; const out = where === 'tent' ? campSpot(0.95, 2.1) : B ? B.up : bed; player.x = out.x; player.z = out.z; player.rot = where === 'tent' ? campSpot().rot : out.rot; camState.yaw = player.rot + Math.PI - 0.35; camState.pitch = 0.27; if (where === 'tent') player.lieAmt = 0;
        if (with2) { const q = where === 'tent' ? campSpot(-0.95, 2.1) : her; friend.st.x = q.x; friend.st.z = q.z; friend.st.lie = where === 'tent' ? 0 : 1; }
      } },
    { secs: 1.5, each: (k) => { player.asleep = false; veil.set(1 - smooth(0, 0.8, k), ''); hero.face.flash(k < 0.6 ? 'sleepy' : 'happy', 0.4); stretch = k; } },
  ]);
  wx.rate = rate; shot = null; inTent.on = false; if (B) B.tucked(false, false); if (friend) friend.st.nap = null; player.asleep = false; nap = null; stretch = 0; veil.set(0, ''); lookAbout(); saveSoon();
  const h = Math.round(N.gone), rested = needs.sleep > 0.75; if (rested || N.gone > 4) markGoal('sleep');
  toast(N.why === 'cold' && f ? 'You wake shivering: the fire is out, and the cold has crept in.' : WOKE[N.why] ? WOKE[N.why] : was.dawn && N.gone > hours - 0.6 ? (rested ? 'Morning. You slept well.' : 'Morning.') : `You slept for ${h} ${h === 1 ? 'hour' : 'hours'}.`, 4);
  if (!N.why && was.dawn) for (const fn of mornings) fn(bed);
  if (with2 && !N.why && was.dawn) friend.say(seasonState.nameHere === 'Winter' ? 'Good morning! Is there still some fire?' : 'Good morning! I dreamt we were flying.', 4);
  return N.gone;
}
let stretch = 0;
/** What wakes whoever sleeps before their time, `gone` hours in: nobody sleeps on in the cold, or wet through, or parched, nor when the rock comes. */
const rouse = (gone) => (gone > 1 && needs.warmth < 0.14 && here.felt < 8 ? 'cold' : gone > 1 && needs.water < 0.05 ? 'thirst' : hoursToSpare() <= 0 ? 'rock' : null);
/** A night on board, on a boat that lies still or in a closed cabin: the picture closes, and it is morning. Resolves with the hours slept. */
async function sleepAboard(hours = howLong()) {
  if (busy()) return 0; const night2 = night(); let gone = 0, why = null;
  await play([
    { secs: 1.5, each: (k) => { hero.face.flash('sleepy', 0.3); veil.set(smooth(0, 1, k), ''); } },
    { secs: 0, done: () => { while (gone < hours - 1e-6 && !why) { const h = Math.min(0.5, hours - gone); advance(h, { asleep: true, least: 0.04 }); gone += h; why = rouse(gone); } newWeather(); } },
    { secs: 2.8, each: (k) => veil.set(1, k > 0.08 && k < 0.9 ? WOKE[why] || (night2 ? 'Morning.' : `${Math.round(gone)} hours later.`) : '') },
    { secs: 1.2, each: (k) => veil.set(1 - k, ''), done: () => { veil.set(0, ''); lookAbout(); saveSoon(); } },
  ]);
  if (gone > 4) markGoal('sleep'); return gone;
}

// ── A night under sail ─────────────────────────────────────────
// With the sail up you need not lie still for the night. Your friend takes the tiller (alone, you tie it fast), and the boat goes straight on by the wind of each hour, as fast as it would with you at the helm
// (`onBy`, machines/slow.js). Where a coast comes near, the sail goes down and you sleep on: in the morning there is land before the bow. (A wide sea took a third of every day for lying still.) Awake you can let some
// hours go by like that at the helm, till there is land to be seen: as many hours by the clock, and not all of them on yours.
const OFF = 320, HOUR = DAY / 24; // (how far off a coast the sail goes down, m; an hour, in seconds of play)
/** Is it open sea for `far` metres straight on from a spot? */
const openSea = (x, z, rot, far) => { const n = Math.sin(rot), c = Math.cos(rot); for (let d = 40; d <= far; d += 40) if (seaAt(x + n * d, z + c * d) < 0.95) return false; return true; };
/** From `P` ({ x, z, rot, far, land, from: the square of the plane it began in }) go on for `h` hours by the wind there is just then. */
function sailedBy(P, h) {
  for (let left = h; left > 1e-6 && !P.land && !P.halt; left -= 0.1) {
    const d = ride.kind.onBy(P.x, P.z, P.rot, daysGone() * DAY) * Math.min(0.1, left) * HOUR; if (!(d > 0)) continue; if (!openSea(P.x, P.z, P.rot, OFF + d)) { P.land = true; return; }
    const dx = Math.sin(P.rot) * d, dz = Math.cos(P.rot) * d, q = squareAt(P.x + dx, P.z + dz); if (q.i !== P.from.i && q.j !== P.from.j) { P.halt = true; return; } // (round a corner of the ball's six faces the plane tells the way wrong till you are there yourself, core/fold.js: it lies still for the rest of the night. One night in a thousand)
    P.rot -= drift(P.x, P.z, dx, dz); P.x += dx; P.z += dz; P.far += d; // (straight on is a great circle: core/fold.js)
  }
}
let abroad = null; // (the view of the boat meanwhile: { t, side, turn })
hooks.camera.unshift((dt, camTarget) => {
  if (!abroad || !ride.on) return false; const q = abroad, y = ride.level || 0, a = ride.head + q.side * (q.turn + q.t * 0.02); q.t += dt; camTarget.set(player.x, player.y + 1.3, player.z);
  camera.position.set(player.x + Math.sin(a) * 8.8, y + 0.95 + q.t * 0.05, player.z + Math.cos(a) * 8.8); camera.lookAt(V.set(player.x, y + 2.9 + q.t * 0.08, player.z)); return true;
});
const kmText = (m) => (m < 950 ? Math.round(m / 50) * 50 + ' metres' : (m / 1000).toFixed(1) + ' kilometres');
/** What she says in the morning, with her hand on the tiller. */
const WATCH = [['I held it straight all night. The stars went round, and we went on.', 'calm'], ['Good morning! Something breathed beside us in the dark. I breathed back.', 'happy'], ['Water on every side. I counted twice.', 'think']], WATCH_DAY = ['You missed nothing. Water, and then more water.', 'happy'], LAND = ['Land! I took the sail down, and let you sleep.', 'wow'], SIGHTED = ['Land! There, do you see it?', 'wow'];
for (const [says, face] of [...WATCH, WATCH_DAY, LAND, SIGHTED]) saidWith(face, [says]);
const fresh = () => NEEDS.every((n) => needs[n] >= 0.14);
let clear = null; // (is there room ahead for it? asked again when the boat has gone on or turned)
const roomAhead = () => { const { x, z, rot } = player; if (!clear || Math.hypot(clear.x - x, clear.z - z) > 30 || Math.abs(angDiff(clear.rot, rot)) > 0.06) clear = { x, z, rot, ok: openSea(x, z, rot, 2 * OFF) }; return clear.ok; };
/** Hours go by while the boat sails on: you sleep, or (asleep false) you sit at the helm and look, till a coast comes near. Resolves with the hours gone. */
async function sailOn(asleep, hours = asleep ? howLong() : REST) {
  if (busy()) return 0; const dark = asleep && night(), two = ride.friend, rate = wx.rate, P = { x: 0, z: 0, rot: 0, far: 0, land: false, halt: false, from: null }, N = nap = { hours, gone: 0, why: null }; let lon0 = 0;
  const nod = () => { if (asleep) hero.face.flash('sleepy', 0.4); }, wake = (why) => { N.why = why || null; N.up = true; hurry(); }; if (two) friend.say('', 0.01);
  await play([
    { secs: 1.2, each: (k) => { nod(); ride.doze = asleep ? k : 0; veil.set(smooth(0.3, 1, k), ''); }, done: () => { ride.watch = asleep && two; abroad = { t: 0, side: ride.side > 0 ? -1 : 1, turn: Math.min(1.4, Math.max(0.95, ride.boom + 0.55)) }; document.body.classList.add('under-sail'); P.x = player.x; P.z = player.z; P.rot = player.rot; P.from = squareAt(P.x, P.z); lon0 = latLon(P.x, P.z).lon; } }, // (from windward, or the sail would hide you; and not along the sail, or there would be nothing of it)
    { secs: 0.8, each: (k) => { nod(); veil.set(1 - smooth(0, 1, k), ''); } },
    { secs: 4.2 + Math.min(4.2, hours * 0.36), each: (k) => {
      // (morning is where you are by then: 15 degrees to the hour, less for whoever goes east, more for whoever goes west)
      nod(); if (N.up) return; if (dark && P.far > 0) N.hours = Math.max(N.gone, hours - ((latLon(P.x, P.z).lon - lon0 + 540) % 360 - 180) / 15); const dh = smooth(0, 1, k) * N.hours - N.gone; wx.rate = 2.5; wx.nextChange = Math.min(wx.nextChange, 0.05);
      if (dh > 0) { advance(dh, { asleep, least: 0.04 }); N.gone += dh; sailedBy(P, dh); }
      const why = rouse(N.gone); if (why) wake(why); else if ((moving() && k > 0.15) || (!asleep && (P.land || !fresh()))) wake(); // (awake you see the land yourself, and you do not sit there till you drop)
    } },
    { secs: 0.6, each: (k) => { nod(); veil.set(smooth(0, 1, k), ''); }, done: () => {
      wx.rate = rate; abroad = null; document.body.classList.remove('under-sail'); ride.watch = false; if (!ride.on) return; boatTo(P.x, P.z, P.rot); if (P.land && asleep) ride.up = ride.sail = 0; else ride.v = ride.kind.onBy(P.x, P.z, P.rot, daysGone() * DAY);
      camState.yaw = P.rot + Math.PI; camState.pitch = ride.kind.view.pitch || 0.24; newWeather();
    } },
    { secs: 1.6, each: (k) => { if (asleep) { ride.doze = 1 - smooth(0, 0.6, k); hero.face.flash(k < 0.5 ? 'sleepy' : 'happy', 0.4); } veil.set(1 - smooth(0, 0.8, k), ''); } },
  ], { riding: true });
  wx.rate = rate; abroad = null; clear = null; nap = null; document.body.classList.remove('under-sail'); ride.watch = false; ride.doze = 0; veil.set(0, ''); lookAbout(); saveSoon(); if (asleep && N.gone > 4) markGoal('sleep');
  const h = Math.round(N.gone), slept = !asleep ? `${h || 'Not an'} ${h === 1 || !h ? 'hour' : 'hours'} later.` : dark && N.gone > N.hours - 0.6 ? 'Morning.' : `You slept for ${h} ${h === 1 ? 'hour' : 'hours'}.`;
  toast(`${WOKE[N.why] || slept}${P.far >= 40 ? ` ${two || !asleep ? 'The boat has come' : 'With the tiller tied the boat has come'} ${kmText(P.far)}${P.land ? ', and there is land ahead' : ''}.` : P.land ? ' There is land ahead.' : !N.why && N.gone > 1 ? ' There was no wind to sail by.' : ''}`, 6);
  if (two && !N.why && (P.land || (asleep && N.gone > 2))) { const [says, face] = P.land ? (asleep ? LAND : SIGHTED) : dark ? WATCH[Math.floor(dayNow()) % WATCH.length] : WATCH_DAY; friend.say(says, 5, face); }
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
/** How a faint goes (systems/needs.js calls this). */
async function fall(why) {
  const riding = activity.within('ride'); if (riding && !player.putDown) return false; // (it waits till you are down, then)
  leavePhoto(); // (or you wake with the camera elsewhere and nothing to be seen on the screen)
  if (activity.within('journey')) dropJourney(); if (activity.within('dance')) stopDance(); leaveFire(); if (player.seat) standUp(); let from = keep({ x: player.x, z: player.z }), place = null, words = ''; // (kept: it stays that spot on the ball, however far you are carried)
  if (!riding) comeClose({ dist: 3.4, pitch: 0.5, rate: 1.1 }); hero.face.flash('sleepy', 4); const down = onDock(from.x, from.z) ? player.rot : wayDown(from.x, from.z, player.rot);
  // (at the wheel: the eyes close, and it comes to stand by itself meanwhile)
  const wentDown = riding ? { secs: 2.2, each: (k) => { hero.face.flash('sleepy', 0.4); veil.set(smooth(0.1, 0.9, k) - 0.2 * Math.exp(-(((k - 0.55) / 0.08) ** 2)), ''); }, done: () => { player.putDown(); from = keep({ x: player.x, z: player.z }); } } : { secs: 2.7, each: (k, dt) => { player.rot = turnTo(player.rot, down, dt * 4); if (k > 0.22) player.asleep = true; hero.face.flash(k < 0.22 ? 'worried' : 'sleepy', 0.4); veil.set(smooth(0.3, 1, k) - 0.16 * Math.exp(-(((k - 0.62) / 0.07) ** 2)), ''); } }; // (the eyes fall to, open once more, and close)
  const gone = { secs: 0.05, done: () => {
    resetMoves(); place = wakingPlace(from.x, from.z); advance(FAINT, { asleep: true, least: 0 }); for (const k of NEEDS) needs[k] = Math.max(needs[k], WAKE_AT); needs.wet = 0;
    const far = wayFrom(from.x, from.z, place.x, place.z).far; if ((far > 60 || riding) && travelTo) travelTo(place.x, place.z); else { player.x = place.x; player.z = place.z; player.slide = null; }
    newWeather(); goBack(9); player.asleep = true; player.lieAmt = 1; words = `${place.kind === 'stray' ? 'Somebody has laid you by a fire.' : place.kind === 'camp' ? 'You wake by your fire.' : 'You wake by the fire.'} Six hours are gone.`;
  } };
  let set = false;
  const read = { secs: 3.4, each: (k) => {
    // (a moment later the fire there has found its place on the ground)
    if (!set && k > 0.1) { set = true; const f = place.fire; if (f) { setFire(f, 5); const b = bedBy(f, f.r + 1.2, place.kind === 'camp' ? campSpot().rot + 0.9 : Math.atan2(player.x - f.x, player.z - f.z), false); player.x = b.x; player.z = b.z; player.rot = b.rot; camState.yaw = b.rot + 0.8; } else camState.yaw = player.rot + 0.8; camState.pitch = 0.26; if (friend && (friend.st.together || friendNear(30) || place.kind !== 'haven')) { friend.st.x = player.x + Math.cos(player.rot) * 1.3; friend.st.z = player.z - Math.sin(player.rot) * 1.3; } }
    veil.set(1, k > 0.12 && k < 0.94 ? words : ''); hero.face.flash('sleepy', 0.4);
  } };
  const open = { secs: 2.6, each: (k) => { player.asleep = k < 0.55; hero.face.flash(k < 0.55 ? 'sleepy' : 'think', 0.4); veil.set(1 - smooth(0, 0.34, k) + 0.62 * Math.exp(-(((k - 0.45) / 0.08) ** 2)), ''); }, done: () => { player.asleep = false; veil.set(0, ''); } };
  const ok = await play([wentDown, gone, read, wait(0.1), open], { riding }); if (!ok) { goBack(); return false; }
  if (friend && friendNear(9)) friend.say(why === 'food' ? 'You have to eat something! Here, sit by the fire.' : why === 'water' ? 'Drink something first. There is no hurry.' : why === 'warmth' ? 'You were as cold as ice. Stay by the fire a while.' : why === 'sleep' ? 'You fell asleep on your feet!' : why === 'air' ? 'The air is too thin up there. We need our own.' : 'You gave me a fright! Are you all right?', 5.5, 'worried');
  saveSoon(); fainted({ why, hours: FAINT, from, to: { x: player.x, z: player.z } }); return true;
}

/** `go(x, z)` sets you down somewhere far away (main.js travelTo). */
export function initSleep(go) {
  travelTo = go; setFaint(fall);
  if (store.needs.stray) store.needs.stray = keep(store.needs.stray);
  strayFire = addFire({ id: 'stray', name: 'the fire', r: 0.5, logs: 0, at: () => store.needs.stray || null, state: () => store.needs.stray || {} });
  const can = (sitting = false) => (activity.free || (sitting && (byTheFire() || (activity.is('sit') && player.seat && !player.seat.boat)))) && !busy() && !moving() && player.move < 0.4 && !player.mode, wish = () => night() || needs.sleep < 0.7, words = () => (night() ? 'Sleep till morning' : 'Sleep for six hours'), tent = (reach) => tentNear(reach) && chilled();
  registerAction({ id: 'sleep', key: 'KeyZ', keyLabel: 'Z', score: () => 6, available: () => can(true) && (wish() ? !!wayOfSleep() : tent(3.3)), label: () => (wish() ? words() : 'Warm up in the tent'), run: () => { sleep(); } });
  registerAction({ id: 'sleep-tent', key: 'KeyE', keyLabel: 'E', score: () => 3, available: () => can() && (wish() ? tentNear(2.6) : tent(2.6)), label: () => (!wish() ? 'Warm up in the tent' : night() ? 'Sleep in the tent' : 'Rest in the tent for six hours'), run: () => { sleep({ where: 'tent' }); } });
  registerAction({ id: 'sleep-aboard', key: 'KeyZ', keyLabel: 'Z', score: () => 6, available: () => ride.on && activity.is('ride') && !busy() && ride.v < 1 && !ride.air && (ride.kind.home === 'water' || ride.kind.closed) && wish(), label: words, run: () => { sleepAboard(); } });
  registerAction({ id: 'sleep-sailing', key: 'KeyZ', keyLabel: 'Z', score: () => 6, available: () => ride.on && activity.is('ride') && !busy() && !!ride.kind.onBy && ride.up > 0 && ride.v >= 1 && hoursToSpare() > 0 && (wish() || fresh()) && roomAhead(), label: () => (wish() ? `${words()}, sailing on` : 'Sail on for six hours'), run: () => { sailOn(wish()); } });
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
