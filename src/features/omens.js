// The signs of the rock, put into words (docs/around-the-world.md, "The 80 days"): what your friend says of it, a line on the
// screen when it has become another thing to see, and what the first quake and the first piece that falls near you are. Each
// is said once in a world (`store.doom.told`), and never over another voice. And the old dome on the hill, marked on the map
// and the compass from the first day, so that you know where to ask.
import { camera } from '../core/render.js';
import { hooks, world } from '../core/state.js';
import { domeSite } from '../core/shape.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { dayNow } from '../systems/clock.js';
import { doom, onDoom, noRock } from '../systems/doom.js';
import { store, saveSoon } from '../systems/save.js';
import { cur } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { toast, anyPanelOpen } from '../ui/hud.js';
import { markOnMap } from '../ui/map.js';
import { onFall } from '../world/meteors.js';
import { friend, friendLines, friendNear } from './friend.js';
import { goalDone } from './goals.js';
import { tracked } from './waypoints.js';

const mine = () => { const D = store.doom && typeof store.doom === 'object' ? store.doom : (store.doom = {}); return D.told || (D.told = {}); };
/** Is this the first time in this world? (Then it counts as said.) */
const once = (k) => { const T = mine(); if (T[k]) return false; T[k] = dayNow(); saveSoon(); return true; };

/** What there is to say when it has become another thing to see (systems/doom.js STAGES), from the second on. */
const SIGNS = [null, 'The new star can be seen by day now.', 'The new star has grown into a small disc. Pieces of it begin to fall.', 'It is as large as the moon. The ground will not keep still, and the sea climbs.', 'It fills the evening sky. Two weeks are left.'];
/** What your friend says of it, in the weeks of each stage; the first of them she says by herself when she is beside you. */
const WORDS = [
  ['Look, over there. That star was not there last spring.', 'I counted the stars over the lake again. There is one too many.'],
  ['You can see it by day now. Even the ducks look up.', 'It is brighter every evening. I am not sure I like it.'],
  ['It has an edge now, like a very small moon.', 'There was a bang behind the hills last night. They say there is iron in what falls.'],
  ['Did you feel that in the night? All the cups were dancing.', 'The sea came up as far as the grass today.'],
  ['The evenings are so red. If I did not know why, I would call it beautiful.', 'The birds have gone. I hope they know somewhere better.', 'Whatever happens, I am glad we are here together.'],
];
/** And on the last day. */
const LAST = ['It is today.', 'I have watered the flowers. I did not know what else to do.', 'It is a beautiful evening, all the same.'];
const DOME = ['Somebody used to live in the old dome on the hill. Whoever watches the stars would know what that one is.'];
const KNOWN = ['So it is coming here. Then we must be somewhere else by then.', 'Eighty days are not so few. We only have to begin.'];
/** What she has to say of it just now, or null: each line once. */
function herWords() {
  if (noRock() || doom.stage < 0) return null; const by = (name, list) => { for (let k = 0; k < list.length; k++) if (once(`${name}${k}`)) return list[k]; return null; };
  if (doom.left < 0.62) { const w = by('last', LAST); if (w) return w; }
  return (goalDone('scope') ? by('known', KNOWN) : by('dome', DOME)) || by('words' + doom.stage + ':', WORDS[doom.stage]);
}

// ── One voice at a time ────────────────────────────────────────
const waiting = [];
/** Say it in so many seconds, or as soon after that as nothing else is going on. */
const soon = (secs, fn) => { waiting.push({ in: secs, fn }); };
const quiet = () => doom.fall === 0 && !anyPanelOpen() && !player.asleep && !activity.is('dialog') && !activity.is('rest') && !document.body.classList.contains('arriving');

const dome = { key: 'dome', name: 'The old dome', x: 0, z: 0, kind: 'dome' };
export function initOmens() {
  onDoom((what, more) => {
    if (what === 'stage' && SIGNS[more.stage]) soon(9, () => { if (!noRock() && once('sign' + more.stage)) toast(SIGNS[more.stage], 7); soon(8, () => { if (friendNear(12) && once(`words${more.stage}:0`)) friend.say(WORDS[more.stage][0], 6); }); });
    if (what === 'quake') soon(more.secs * 0.7, () => { if (once('quake')) toast('The ground was shaking. It does you no harm, but it will come again.', 6); });
  });
  onFall((at, far) => { if (far < 320) soon(4, () => { if (once('fall')) toast('A piece of it came down close by. There is iron in such stones.', 7); }); });
  friendLines.push(herWords);
  // the dome on the hill: on the map until you have found it (then it stands there as every place does), on the compass until you have been told what it is for
  markOnMap(() => { const s = domeSite(); return (store.found || []).some((f) => f.id === s.id) ? [] : [{ id: s.id, kind: 'observatory', name: 'The old dome on the hill', x: s.x, z: s.z, what: 'Somebody watched the stars from it', far: true }]; });
  let t = 0;
  hooks.frame.push((dt) => {
    for (let i = waiting.length - 1; i >= 0; i--) if ((waiting[i].in -= dt) <= 0 && quiet()) { waiting.splice(i, 1)[0].fn(); break; }
    if ((t -= dt) > 0) return; t = 1;
    const s = domeSite(), T = tracked(); dome.x = s.x; dome.z = s.z; world.domeMark = goalDone('scope') || (T && T.id === 'goal:dome') ? null : dome;
    // the first clear evening, if she is with you: she shows it to you
    if (cur.stars > 0.4 && doom.on && doom.stage === 0 && doom.dir.y > 0.06 && wx.cloud < 0.55 && friendNear(12) && quiet() && Math.abs(camera.position.y - player.y) < 9 && once('words0:0')) friend.say(WORDS[0][0], 7);
    // the last day: a word from her in the morning, and one line when it stands over the hills (about noon, from home; on the far side of the ball it does set again)
    if (!doom.on || doom.left > 0.56 || doom.left <= 0 || doom.fall > 0 || !quiet()) return;
    if (friendNear(14) && once('last0')) friend.say(LAST[0], 6); else if (Math.asin(doom.dir.y) + doom.size > 0.22 && doom.left < 0.45 && doom.far < 19000 && once('rising')) toast('There it comes. It will not set again.', 7);
  });
}
