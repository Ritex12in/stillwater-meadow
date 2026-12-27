// Where you will be set down in a moment, behind a closed picture or at the end of a film (a night under sail, a boat that drifts ashore): the ground there is made ready meanwhile,
// beside the page and tile by tile, while the picture goes on. All of it was made at once as you arrived (world/terrain.js settleGround): the picture stood still and black for two to eight seconds.
import { hooks } from '../core/state.js';
import { onRebase } from '../core/fold.js';
import { updateGround, groundStats } from '../world/terrain.js';
import { lookAhead, landWorkerReady } from '../world/landahead.js';

let spot = null, frames = 0;
/** You will be at (x, z) before long. */
export function soonAt(x, z) { if (spot && Math.hypot(spot.x - x, spot.z - z) < 1) return; spot = { x, z }; frames = 0; if (landWorkerReady()) lookAhead(x, z); }
/** You are there, or it has come to nothing. */
export function soonOver() { spot = null; }
/** Is all the ground there made (or no helper there to make it)? */
export const readyThere = () => !spot || !landWorkerReady() || (frames > 2 && groundStats().queued === 0);
// (the tiles wanted there are asked for each frame, or they would be let go again; the picture's own are asked for right after, before it is drawn: main.js)
hooks.frame.push(() => { if (!spot || !landWorkerReady()) return; frames++; updateGround(spot.x, spot.z); });
onRebase(() => { spot = null; });
