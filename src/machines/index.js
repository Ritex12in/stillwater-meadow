// The machines (docs/around-the-world.md, section 5): every kind there is, what all of them need, and one call that sets them going (main.js).
import './bare.js';
import { friendBeside, matePoseIs } from './worn.js';
import { initRide, rideParts } from '../systems/ride.js';
import { initSkyWoods } from '../world/skywoods.js';
import { poseKid } from '../characters/kidpose.js';
import { hooks } from '../core/state.js';
import { initWake } from './wake.js';
import { initLights } from './lights.js';
import './recipes.js';
import './bulk.js';
import { initMachineMarks } from './marks.js';
import { initHighSky } from './highsky.js';
import { dial } from './dial.js';
import { hum } from './sound.js';

export function initMachines() {
  rideParts({ hum, dial, pose: poseKid }); matePoseIs(poseKid); initSkyWoods(); initWake(); initHighSky(); initRide(); initLights(); initMachineMarks();
  hooks.frame.push((dt) => friendBeside(dt));
}
