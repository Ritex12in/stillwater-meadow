// Arriving in the world, as the opening's picture goes (docs/around-the-world.md). The view comes down out of the cloud
// to where you are. The first time, you lie asleep in the grass on the first morning; you get up as it reaches you, and
// a card says which day it is and how many are left. Then the first things to press, one at a time, each until you have
// done it. Later you stand where you left off, and the way down is short. Each new day has its card too.
import { reduceMotion, coarsePointer } from '../core/env.js';
import { hooks } from '../core/state.js';
import { player } from '../characters/player.js';
import { comeDown } from '../systems/camera.js';
import { camState } from '../systems/input.js';
import { moving } from '../systems/actions.js';
import { dayNow, daysLeft } from '../systems/clock.js';
import { store, saveSoon } from '../systems/save.js';
import { fairFor } from '../systems/weather.js';
import { quality, restQuality } from '../systems/quality.js';
import { HOME } from '../core/shape.js';
import { showCard, holdCards } from './discovery.js';

const $ = (id) => document.getElementById(id);
/** The way down: from how high (m) and how long (s), the first time and later; and when you get up. */
const FIRST = { up: 170, secs: 6.5, rise: 4.6 }, AGAIN = { up: 46, secs: 3.4, rise: 0 };
const FIRST_KEYS = coarsePointer
  ? [['<b>Drag the left side</b> to walk', () => walked > 5], ['<b>Drag the right side</b> to look round', () => looked > 0.7], ['The round buttons are what you can do here. <b>☰</b> has everything else', null, 9]]
  : [['<b>W A S D</b> to walk', () => walked > 5], ['<b>Click</b>, then move the mouse to look round', () => looked > 0.7], ['<b>Shift</b> to run, <b>Space</b> to jump', () => ran > 6 || leapt], ['<b>E</b> to use what is near, <b>M</b> for the map, <b>H</b> for every key', null, 9]];
let way = null, t = 0, day = dayNow(), carded = true, step = -1, stepT = 0, gap = 0, walked = 0, looked = 0, ran = 0, leapt = false, lastX = 0, lastZ = 0, lastYaw = 0;

const dayCard = () => showCard(`Day ${dayNow()}`, daysLeft() === 1 ? 'The last day' : `${daysLeft()} days left`, 'day');
/** For the tests: is the way down still going, which first key is being shown. */
export const arrivalView = () => ({ coming: !!way, asleep: !!player.asleep, step, day });

/** Come down into the world. `first`: for the first time in this world. */
export function arrive({ first = false } = {}) {
  way = first ? FIRST : AGAIN; t = 0; carded = false; day = dayNow(); step = first ? 0 : -1; gap = 1.2; walked = looked = ran = 0; lastX = player.x; lastZ = player.z; lastYaw = camState.yaw;
  if (first) { player.asleep = true; player.lieAmt = 1; fairFor(0.3); const yaw = Math.atan2(player.x - HOME.x, player.z - HOME.z); if (Math.hypot(player.x - HOME.x, player.z - HOME.z) < 150) { camState.yaw = lastYaw = yaw + 0.3; player.rot = yaw + Math.PI; } } // (over your shoulder, the lake before you)
  restQuality(2.5); quality.fast = true; if (!reduceMotion) comeDown(way.up, way.secs);
  document.body.classList.add('arriving'); holdCards(way.secs + 7);
}

export function initArrival() {
  hooks.frame.push((dt) => {
    if (way) {
      t += dt; const go = moving(); if (player.asleep && (t > way.rise || go)) player.asleep = false;
      if (!carded && t > way.secs - 1.2) { carded = true; dayCard(); }
      if (t > way.secs) { way = null; quality.fast = false; document.body.classList.remove('arriving'); }
      return;
    }
    if (dayNow() !== day) { day = dayNow(); dayCard(); holdCards(7); saveSoon(); }
    if (step < 0) return;
    // the first keys, one after another
    const d = Math.hypot(player.x - lastX, player.z - lastZ); if (d < 2) { walked += d; if (player.move > 3.6) ran += d; } lastX = player.x; lastZ = player.z; looked += Math.min(0.3, Math.abs(camState.yaw - lastYaw)); lastYaw = camState.yaw; if (player.mode === 'air') leapt = true;
    const box = $('hint'); if (gap > 0) { if ((gap -= dt) <= 0 && FIRST_KEYS[step]) { box.innerHTML = FIRST_KEYS[step][0]; box.classList.remove('gone'); stepT = 0; } return; }
    const [, done, secs] = FIRST_KEYS[step]; stepT += dt;
    if (secs ? stepT > secs : stepT > 1.6 && done()) { box.classList.add('gone'); gap = 0.9; step++; if (step >= FIRST_KEYS.length) { step = -1; store.taught = true; saveSoon(); } }
  });
}
