// Arriving in the world, as the opening's picture goes (docs/around-the-world.md). The view comes down out of the cloud
// to where you are. The first time, you lie asleep in the grass on the first morning; you get up as it reaches you, and
// a card says which day it is and how many are left. Then the first things to press, and what to do (features/goals.js).
// Later you stand where you left off, and the way down is short. Each new day has its card too, at five in the morning, or when
// you wake.
import { reduceMotion } from '../core/env.js';
import { hooks, seasonState } from '../core/state.js';
import { player } from '../characters/player.js';
import { comeDown, clearYaw, rideCam } from '../systems/camera.js';
import { camState } from '../systems/input.js';
import { moving } from '../systems/actions.js';
import { dayNow, daysLeft } from '../systems/clock.js';
import { noRock } from '../systems/doom.js';
import { saveSoon, worldSeedText } from '../systems/save.js';
import { flown } from '../systems/flown.js';
import { busy } from '../systems/needs.js';
import { fairFor } from '../systems/weather.js';
import { quality, restQuality } from '../systems/quality.js';
import { HOME } from '../core/shape.js';
import { noSpeed } from '../world/aloft.js';
import { showCard, holdCards } from './discovery.js';
import { land, landing } from './landed.js';
import { beginGoals, goalsView } from './goals.js';

/** The way down: from how high (m) and how long (s), the first time and later; and when you get up. */
const FIRST = { up: 170, secs: 6.5, rise: 4.6 }, AGAIN = { up: 46, secs: 3.4, rise: 0 };
let way = null, t = 0, day = dayNow(), carded = true;

const dayCard = (land = false) => { const now = `Day ${dayNow()}`, rest = noRock() ? seasonState.nameHere || '' : daysLeft() === 1 ? 'The last day' : `${daysLeft()} days left`; showCard(land ? `World ${worldSeedText}` : now, land ? [now, rest].filter(Boolean).join(', ') : rest, 'day'); }; // (`land`: you have just come down on it)
/** For the tests: is the way down still going, which first key is being shown. */
export const arrivalView = () => ({ coming: !!way, asleep: !!player.asleep, step: goalsView().keys, day });

/** Come down into the world. `first`: for the first time in this world. */
export function arrive({ first = false } = {}) {
  const down = first && !!flown(); way = down ? { up: 0, secs: land(), rise: 0, down } : first ? FIRST : AGAIN; t = 0; carded = false; day = dayNow(); // (come in a rocket: it lands, features/landed.js)
  if (down) fairFor(0.3); else if (first) { player.asleep = true; player.lieAmt = 1; fairFor(0.3); const yaw = Math.atan2(player.x - HOME.x, player.z - HOME.z); if (Math.hypot(player.x - HOME.x, player.z - HOME.z) < 150) { camState.yaw = yaw + 0.3; player.rot = yaw + Math.PI; } } else if (!rideCam.on) camState.yaw = clearYaw(player); // (over your shoulder, the lake before you; later from wherever no tree is in the way)
  restQuality(2.5); quality.fast = true; if (!reduceMotion) { comeDown(way.up, way.secs); noSpeed(way.secs + 1); }
  document.body.classList.add('arriving'); holdCards(way.secs + 7); beginGoals({ first });
}

export function initArrival() {
  hooks.frame.push((dt) => {
    if (way) {
      t += dt; if (way.down && t < way.secs && !landing()) t = way.secs; const go = moving(); // (cut short)
      if (player.asleep && (t > way.rise || go)) player.asleep = false;
      if (!carded && t > way.secs - 1.2) { carded = true; dayCard(way.down); }
      if (t > way.secs) { way = null; quality.fast = false; document.body.classList.remove('arriving'); }
      return;
    }
    if (dayNow() !== day && !busy()) { day = dayNow(); dayCard(); holdCards(7); saveSoon(); } // (not over the pictures of a night: the first thing you see of the morning)
  });
}
