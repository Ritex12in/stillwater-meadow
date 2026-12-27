// You wave to your friend as you say hello.
import { damp } from '../core/math.js';
import { hooks } from '../core/state.js';
import { timeU } from '../core/materials.js';
import { player, hero } from '../characters/player.js';
import { gesture } from '../characters/kidpose.js';
import { activity } from '../systems/activity.js';

let left = 0, amt = 0;
export function wave() { if (activity.free && player.petAmt < 0.1) left = 2.4; }
export function initGreeting() {
  hooks.pose.push((dt) => {
    left = activity.free ? Math.max(0, left - dt) : 0; amt = damp(amt, left > 0 ? 1 : 0, left > 0 ? 9 : 6, dt);
    if (left <= 0 && amt < 0.002) amt = 0;
    gesture(hero, 'wave', amt, timeU.value); if (amt > 0.5) hero.face.flash('happy', 0.3);
  });
}
