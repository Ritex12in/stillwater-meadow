// Fires you can light (docs/around-the-world.md, step 4): the ring of stones by the lake, the one before your tent
// (features/camp.js), the one somebody has lit beside you when you wake from a faint (features/sleep.js), and whatever else
// says there is one (addFire). E lights it: twigs from about it burn for a few hours, wood you bring for longer. While it
// burns it keeps you warm (systems/needs.js), E is for cooking at it (features/meals.js), and your friend and your pets come
// and sit round it. Rain puts out a fire of twigs; one of wood burns on in it, but down twice as fast; a storm puts out both.
// It burns down by the game's clock, whether you are there or not.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { TAU, damp, rnd, angDiff, clamp } from '../core/math.js';
import { FIRE_SPOT as C, KIT, LAKE, height, walkable, animalWalkable } from '../core/shape.js';
import { footing } from '../core/footing.js';
import { onRebase, onRefold } from '../core/fold.js';
import { std, weatherize } from '../core/materials.js';
import { hooks, seats, obstacles } from '../core/state.js';
import { makeHearth } from '../world/flames.js';
import { player } from '../characters/player.js';
import { animals } from '../characters/animals.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { audio, voice, noise, playing } from '../systems/audio.js';
import { addWarmth, fireHeat, addHaven } from '../systems/needs.js';
import { have, pay } from '../systems/items.js';
import { onQualityChange } from '../systems/quality.js';
import { daysGone } from '../systems/clock.js';
import { store, saveSoon } from '../systems/save.js';
import { cur } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { toast } from '../ui/hud.js';

/** How long a fire burns (hours of the game): on twigs, on each piece of wood laid on, and at the most. */
export const BURNS = { twigs: 3, wood: 4, most: 16 };
const REACH = 2.2, SEEN = 140, AWAY = 4e5; // (metres: how near you must be to use one; how far off it is still drawn; where what is not there is put)
const fires = [];
/**
 * Say that a fire can burn somewhere:
 *   { id, name ('the campfire'), at() -> { x, z } while there is one, else null,
 *     state() -> the object that keeps `until` (the day, as daysGone() counts, till which it burns) and `wood` (is there wood on it): saved by whoever owns it,
 *     r (metres to its stones), facing() -> which way its open side looks (its logs lie on the other), logs: how many (0..2) }
 * Gives its record: `x, y, z`, `lit` (0..1, as it looks).
 */
export function addFire(def) { const f = Object.assign({ name: 'the fire', r: 0.72, logs: 0, facing: () => 0 }, def, { x: AWAY, y: 0, z: AWAY, here: false, lit: 0, was: false, hearth: null, slots: [], seed: fires.length * 5 + 7 }); fires.push(f); furnish(f); return f; }
export const burns = (f) => !!f && f.here && (f.state().until || 0) > daysGone();
/** Hours it will burn yet. */
export const hoursLeft = (f) => (burns(f) ? (f.state().until - daysGone()) * 24 : 0);
/** The nearest fire that burns within `reach` metres of a spot (or, with `any`, that could), or null. */
export function fireNear(x, z, reach = 8, any = false) {
  let best = null, bd = reach; for (const f of fires) { if (!f.here || !(any || burns(f))) continue; const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } } return best;
}
/** All of them that are somewhere now: `[{ id, x, y, z, lit: does it burn }]`. */
export const fireList = () => fires.filter((f) => f.here).map((f) => ({ id: f.id, x: f.x, y: f.y, z: f.z, lit: burns(f) }));
/** Let it burn for so many hours from now (0: out). */
export function setFire(f, hours) { const s = f.state(); s.until = hours > 0 ? daysGone() + Math.min(BURNS.most, hours) / 24 : 0; if (!(hours > 0)) { s.wood = 0; release(f); } saveSoon(); }
/** Light one, with up to two pieces of the wood you carry, or with twigs. Says so, unless `quiet`. */
export function lightFire(f, quiet = false) {
  const n = Math.min(2, have('wood')), wet = wx.rain > 0.5;
  if (wx.storm > 0.5 || (wet && !n)) { if (!quiet) toast(n ? 'No fire will light in this storm.' : 'The twigs are too wet to burn. With some wood it would light.'); return false; }
  if (n) pay({ wood: n }); setFire(f, (wet ? 0 : BURNS.twigs) + n * BURNS.wood); f.state().wood = n ? 1 : 0;
  if (!quiet) toast(n ? (wet ? 'It hisses, and smokes, and then your wood burns in spite of the rain.' : 'You lay on your wood, and the fire crackles to life.') : f.logs ? 'The campfire crackles to life. Pull up a log.' : 'You light it with twigs from about it. Wood would burn longer.');
  return true;
}
/** Lay on one more piece of wood, if you carry one and it wants one. */
export function layOn(f) { if (hoursLeft(f) > BURNS.most - 1.5 || !pay({ wood: 1 })) return false; setFire(f, hoursLeft(f) + BURNS.wood); f.state().wood = 1; return true; }
/** What E does at a fire that burns (features/meals.js: cooking); until that is there, it puts it out. */
export const atFire = { label: () => 'Put out the campfire', run: (f) => { setFire(f, 0); toast('You put out the campfire.'); } };
/** The lake's fire, for those who only ask about that one (systems/anchor.js keeps it with its lake). */
const lakes = () => (store.lakeFire && typeof store.lakeFire === 'object' ? store.lakeFire : (store.lakeFire = { until: 0 }));
let lakeFire = null;
export const fire = {
  get on() { return burns(lakeFire); }, set on(v) { if (v !== this.on) lakes().until = v ? daysGone() + 10 / 24 : 0; },
  get until() { return lakes().until; }, set until(v) { const l = lakes(); l.until = v || 0; l.wood = 0; },
  get wood() { return lakes().wood ? 1 : 0; }, set wood(v) { lakes().wood = v ? 1 : 0; }, // (set after `until`)
  get left() { return hoursLeft(lakeFire); }, set left(h) { if (h > 0) lakes().until = daysGone() + Math.min(24, h) / 24; },
  get lit() { return lakeFire ? lakeFire.lit : 0; }, set lit(v) { if (lakeFire && lakeFire.hearth) lakeFire.hearth.lit = v; },
};
/** A free spot beside a fire, facing it: `{ x, z, rot }`. (`from`: rather on that side, radians.) */
export function besideFire(f, r = 1.75, from = 0) {
  for (let i = 0; i < 20; i++) {
    const a = from + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.32, x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r;
    if (walkable(x, z) && Math.abs(height(x, z) - f.y) < 0.7 && !obstacles.some((o) => o !== f.block && Math.hypot(o.x - x, o.z - z) < o.r + 0.35) && !(f.seats || []).some((l) => Math.hypot(l.seat.x - x, l.seat.z - z) < 1.2)) return { x, z, rot: a + Math.PI }; // (nor right before the end of a log: that looks as if you had missed it)
  }
  return { x: f.x + Math.sin(from) * r, z: f.z + Math.cos(from) * r, rot: from + Math.PI };
}

// ── What stands about a fire ───────────────────────────────────
let logMat = null, logGeo = null;
/** Its stones are in your way; its logs are seats. */
function furnish(f) {
  f.block = { x: AWAY, z: AWAY, r: f.r + 0.13 }; obstacles.push(f.block); f.seats = [];
  for (let i = 0; i < f.logs; i++) {
    logMat = logMat || weatherize(std('#6b4a2e'), 'std'); logGeo = logGeo || new THREE.CylinderGeometry(0.2, 0.22, 1.5, 8).rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(logGeo, logMat), l = { mesh, seat: { name: 'log', x: AWAY, z: AWAY, baseY: 0, top: 0.36, rot: 0, standOff: 0.9, fire: f }, block: { x: AWAY, z: AWAY, r: 0.45 } };
    mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; scene.add(mesh); seats.push(l.seat); obstacles.push(l.block); f.seats.push(l);
  }
}
/** Set it down where it is now, or put it away. (Whenever its place has changed: the landmarks have moved to another lake, you have moved your camp, or the ball is laid flat another way.) */
function place(f, p) {
  const again = f.again || (f.again = () => { if (f.here) place(f, { x: f.x, z: f.z }); });
  release(f); f.here = !!p; f.x = p ? p.x : AWAY; f.z = p ? p.z : AWAY; f.y = p ? footing(p.x, p.z, undefined, again) : 0; f.block.x = f.x; f.block.z = f.z;
  if (f.hearth) f.hearth.g.position.set(f.x, f.y, f.z);
  const facing = p ? f.facing() : 0, angles = f.seats.map((l, i) => facing + Math.PI + i * 2.1);
  f.seats.forEach((l, i) => {
    const a = angles[i], far = f.r + 1.58, x = f.x + Math.sin(a) * far, z = f.z + Math.cos(a) * far, y = p ? footing(x, z, undefined, again) : 0, rot = Math.atan2(f.x - x, f.z - z);
    l.mesh.visible = !!p; l.mesh.position.set(x, y + 0.18, z); l.mesh.rotation.y = rot;
    Object.assign(l.seat, { x, z, baseY: y, rot }); l.block.x = x; l.block.z = z;
  });
  f.slots = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (!angles.some((q) => Math.abs(angDiff(a, q)) < 0.45) && !(f.keepOff && f.keepOff(a))) f.slots.push(a); }
}
// (the plane laid anew, core/fold.js: each stands where it stood, by the new numbers, before anybody asks which is near)
let by = null; onRebase((x, z) => { by = { x, z }; }); onRefold(() => { if (by) for (const f of fires) if (f.here) place(f, { x: f.x + by.x, z: f.z + by.z }); by = null; });
const release = (f) => animals.forEach((a) => { if (a.goal && a.goal.src === 'fire' && a.goal.fire === f) a.goal = null; });
/** Your pets settle round it. */
function gather(f) {
  const used = new Set(animals.filter((a) => a.goal && a.goal.src === 'fire' && a.goal.fire === f).map((a) => a.goal.slot));
  for (const a of animals) {
    if (a.goal || a.petted || !a.tamed || a.state === 'shelter' || Math.hypot(a.x - f.x, a.z - f.z) > 50) continue;
    const free = f.slots.map((_, i) => i).filter((i) => !used.has(i)); if (!free.length) return;
    let best = free[0], bd = Infinity;
    for (const i of free) { const x = f.x + Math.sin(f.slots[i]) * 2.6, z = f.z + Math.cos(f.slots[i]) * 2.6, d = Math.hypot(x - a.x, z - a.z); if (d < bd && animalWalkable(x, z)) { bd = d; best = i; } }
    used.add(best); const r = a.kind === 'dog' ? 2.8 : 2.5;
    a.goal = { x: f.x + Math.sin(f.slots[best]) * r, z: f.z + Math.cos(f.slots[best]) * r, faceX: f.x, faceZ: f.z, src: 'fire', slot: best, fire: f };
  }
}

// one lamp for all of them, at the nearest that burns (each more would be reckoned for everything that is drawn; and it is there from the first line on: with one light more every shader would have to be built anew)
const lamp = new THREE.PointLight('#ff9a50', 0, 16, 2); scene.add(lamp);
const others = [], held = { id: null, share: 0, k: 0 }; // (held: whose it is now, how far it has come up there, and how bright that fire is)
/** Say that something else burns too, and lights what is about it: `fn()` gives `{ id, x, y, z, k, d }` for the one nearest to the camera (k: how bright, 0..1; d: how far off), or null. */
export const addGlow = (fn) => { others.push(fn); };

export function initCampfire() {
  lakeFire = addFire({ id: 'lake', name: 'the campfire', logs: 2, at: () => (KIT.fire === false ? null : C), state: lakes, facing: () => Math.atan2(LAKE.x - C.x, LAKE.z - C.z) });
  addWarmth((x, z) => { const f = fireNear(x, z, 9); return f ? fireHeat(Math.hypot(f.x - x, f.z - z)) : 0; });
  addHaven((x, z) => (lakeFire.here ? { x: lakeFire.x, z: lakeFire.z, fire: lakeFire, name: 'the campfire' } : null));
  let low = false; onQualityChange((o) => { low = o.grass < 0.65; });

  let near = null, d = 0; // (the one within reach: a lit one before one that is not)
  const look = () => { near = fireNear(player.x, player.z, REACH) || fireNear(player.x, player.z, REACH, true); d = near ? Math.hypot(near.x - player.x, near.z - player.z) : 0; return near; };
  registerAction({
    id: 'campfire', key: 'KeyE', keyLabel: 'E',
    available: () => activity.free && look(),
    label: () => (burns(near) ? atFire.label(near) : `Light ${near.name}`),
    // right at the stone ring the fire wins over the nearby log seats (what has been made there and waits to be taken comes first: features/workshop.js, 45)
    // (and one that is out does so from anywhere about it, when it is dark or there is snow: you have come to light it)
    score: () => (d < near.r + 0.53 ? 38 : !burns(near) && (cur.day < 0.6 || wx.cover > 0.2) ? 20 : -d),
    run: () => { if (!look()) return; if (burns(near)) atFire.run(near); else lightFire(near); },
  });

  let crackleIn = 0, roar = null, gatherIn = 0, day = daysGone();
  hooks.frame.push((dt, t) => {
    let best = null, bd = Infinity; const now = daysGone(), gone = Math.max(0, now - day); day = now;
    for (const f of fires) {
      const p = f.at();
      if (!p ? f.here : !f.here || Math.abs(p.x - f.x) + Math.abs(p.z - f.z) > 0.01) place(f, p);
      let on = burns(f); const c = f.here ? Math.hypot(camera.position.x - f.x, camera.position.z - f.z) : Infinity, by = Math.hypot(player.x - f.x, player.z - f.z) < 40;
      if (on && wx.rain > 0.55 && f.state().wood && wx.storm < 0.6) { f.state().until -= gone; on = burns(f); } // (as much again as has gone by anyway)
      if (on && wx.rain > 0.55 && !(f.state().wood && wx.storm < 0.6)) { on = false; setFire(f, 0); if (by) toast(wx.storm < 0.6 ? 'The rain puts the fire out.' : 'The storm puts the fire out.'); } else if (f.was && !on && f.here && f.state().until) { release(f); if (by) toast('The fire burns down to embers.'); f.state().until = 0; }
      f.was = on;
      if (c < SEEN) {
        if (!f.hearth) { f.hearth = makeHearth({ r: f.r, seed: f.seed }); f.hearth.g.position.set(f.x, f.y, f.z); f.hearth.lit = on ? 1 : 0; scene.add(f.hearth.g); }
        f.hearth.g.visible = true; f.hearth.update(dt, t, on, { night: 1 - cur.day, wind: wx.wind, low, near: c < 70 }); f.lit = f.hearth.lit;
      } else { if (f.hearth) { f.hearth.g.visible = false; f.hearth.lit = on ? 1 : 0; } f.lit = on ? 1 : 0; }
      if (f.lit > 0.01 && c < bd) { bd = c; best = f; }
    }
    let to = best && best.hearth ? { id: best, x: best.x, y: best.y + 0.9, z: best.z, k: best.lit * best.hearth.flick, d: bd } : null; for (const fn of others) { const q = fn(); if (q && (!to || q.d < to.d)) to = q; }
    // (from one fire to another it goes by way of the dark: it goes down where it is, and comes up there)
    if (to && to.id === held.id) { held.share = Math.min(1, held.share + dt * 3); held.k = to.k * clamp((SEEN - to.d) / 30, 0, 1); lamp.position.set(to.x, to.y, to.z); } else if ((held.share = Math.max(0, held.share - dt * 4)) <= 0) held.id = to ? to.id : null;
    lamp.intensity = held.k * held.share * (2.3 - 1.5 * cur.day); // (in full daylight a fire lights little: the grass about it was the green of a lime)
    gatherIn -= dt; if (gatherIn <= 0) { gatherIn = 3; for (const f of fires) if (burns(f)) gather(f); }

    if (!playing()) return;
    if (!roar) {
      const src = audio.ctx.createBufferSource(); src.buffer = audio.brownBuf; src.loop = true;
      const lp = audio.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
      roar = audio.ctx.createGain(); roar.gain.value = 0;
      src.connect(lp).connect(roar).connect(audio.buses.ambience);
      src.start();
    }
    const close = best ? clamp(1 - bd / 30, 0, 1) : 0, L = best ? best.lit : 0;
    roar.gain.value = damp(roar.gain.value, L * close * close * 0.12, 3, dt);
    crackleIn -= dt;
    if (L > 0.3 && crackleIn <= 0) {
      crackleIn = rnd(0.04, 0.3);
      const v = voice(best.x, best.z, 30, rnd(0.3, 1) * L, 'ambience');
      if (v) {
        const n = noise(v.ctx), hp = v.ctx.createBiquadFilter(), g = v.ctx.createGain();
        hp.type = 'highpass'; hp.frequency.value = rnd(1800, 4000);
        const len = rnd(0.015, 0.05);
        g.gain.setValueAtTime(0.0001, v.t); g.gain.linearRampToValueAtTime(0.5, v.t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, v.t + len);
        n.connect(hp).connect(g).connect(v.out);
        n.start(v.t, rnd(0, 3)); n.stop(v.t + len + 0.02);
      }
    }
  });
}
