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
import { busy } from '../systems/needs.js';
import { flown } from '../systems/flown.js';
import { store, saveSoon } from '../systems/save.js';
import { cur } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { toast, anyPanelOpen } from '../ui/hud.js';
import { markOnMap } from '../ui/map.js';
import { onFall } from '../world/meteors.js';
import { friend, friendLines, friendNear, saidWith } from './friend.js';
import { goalDone } from './goals.js';
import { tracked } from './waypoints.js';

/** You two flew here: she has seen such a star before (1: this is the first planet after home; 0: she has always lived on this one). */
const N = flown() && flown().friend ? Math.min(2, flown().n) : 0;
const mine = () => { const D = store.doom && typeof store.doom === 'object' ? store.doom : (store.doom = {}); return D.told || (D.told = {}); };
/** Is this the first time in this world? (Then it counts as said.) */
const once = (k) => { const T = mine(); if (T[k]) return false; T[k] = dayNow(); saveSoon(); return true; };

/** What there is to say when it has become another thing to see (systems/doom.js STAGES), from the second on. */
const STAR = flown() ? 'The orange star' : 'The new star';
const SIGNS = [null, `${STAR} can be seen by day now.`, `${STAR} has grown into a small disc. Pieces of it begin to fall.`, 'It is as large as the moon. The ground will not keep still, and the sea climbs.', 'It fills the evening sky. Two weeks are left.'];
/** What your friend says of it, in the weeks of each stage; the first of them she says by herself when she is beside you. */
const WORDS = [
  [['Look, over there. That star was not there last spring.', 'I counted the stars over the lake again. There is one too many.'],
    ['Look, over there. A small orange star. Here, too.', 'I know that colour. I would know it anywhere.'],
    ['There. Small and orange. I knew it.', 'Perhaps every planet has one. That would explain why nobody is ever at home.']][N],
  ['You can see it by day now. Even the ducks look up.', 'It is brighter every evening. I am not sure I like it.'],
  ['It has an edge now, like a very small moon.', 'There was a bang behind the hills last night. They say there is iron in what falls.'],
  ['Did you feel that in the night? All the cups were dancing.', 'The sea came up as far as the grass today.'],
  ['The evenings are so red. If I did not know why, I would call it beautiful.', 'The birds have gone. I hope they know somewhere better.', 'Whatever happens, I am glad we are here together.'],
];
/** And on the last day. */
const LAST = ['It is today.', 'I have watered the flowers. I did not know what else to do.', 'It is a beautiful evening, all the same.'];
/** By day, or behind clouds, she cannot show it to you: she tells you of it; and then who would know what it is. */
const HEARD = ['There is a new star in the evenings, a little orange. It was not there last spring.', 'I hope there is no small orange star over this one.', 'I have not seen a small orange star yet. Let us not talk about it.'][N];
const DOME = [['Somebody used to live in the old dome on the hill. Whoever watched the stars from there would know what that new one is.'], ['There is an old dome on the hill here, too. From there we can see whether one is coming this way.'], ['An old dome on a hill, as always. Shall we go up and ask it?']][N];
const KNOWN = [['So it is coming here. Then we must be somewhere else by then.', 'Eighty days are not so few. We only have to begin.'], ['So one is coming here as well. Well, we know what to do.', 'Eighty days again. We only have to begin.'], ['One is coming here as well. We have become quite good at this.', 'Eighty days again. We only have to begin.']][N];
saidWith('think', [WORDS[0][0], WORDS[0][1], WORDS[1][0], WORDS[2][0], HEARD, DOME[0], 'Look, over there: that is the one I meant.']); saidWith('worried', [WORDS[1][1], WORDS[2][1], ...WORDS[3], KNOWN[0]]); saidWith('sad', [WORDS[4][0], WORDS[4][1], LAST[0], LAST[1]]); saidWith('calm', [WORDS[4][2], LAST[2], KNOWN[1]]);
/** What she has to say of it just now, or null: each line once. */
function herWords() {
  if (noRock() || doom.stage < 0) return null; const by = (name, list) => { for (let k = 0; k < list.length; k++) if (once(`${name}${k}`)) return list[k]; return null; };
  if (doom.stage === 0 && !goalDone('scope') && !mine()['words0:0']) { if (starUp()) { once('words0:0'); return showsIt(); } if (once('heard')) return HEARD; }
  if (doom.left < 0.62) { const w = by('last', LAST); if (w) return w; }
  return (!goalDone('scope') ? by('dome', DOME) : doom.left > 55 ? by('known', KNOWN) : null) || by('words' + doom.stage + ':', doom.stage === 0 && !starUp() ? [] : WORDS[doom.stage]);
}

/** Is it to be seen just now, as the star it is in the first weeks? */
const starUp = () => cur.stars > 0.4 && doom.on && doom.dir.y > 0.06 && wx.cloud < 0.55;
const showsIt = () => (mine().heard && !N ? 'Look, over there: that is the one I meant.' : WORDS[0][0]);

// ── One voice at a time ────────────────────────────────────────
const waiting = []; let still = 0;
/** Say it in so many seconds, or as soon after that as nothing else is going on and the last has been heard. */
export const soon = (secs, fn) => { waiting.push({ in: secs, fn }); };
/** Is nothing else going on: no window, no sleep, no falling rock? */
export const quiet = () => doom.fall === 0 && !anyPanelOpen() && !busy() && !player.asleep && !activity.is('dialog') && !activity.is('rest') && !document.body.classList.contains('arriving');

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
    still -= dt; let next = null; for (const w of waiting) if ((w.in -= dt) <= 0 && (!next || w.in < next.in)) next = w;
    if (next && still <= 0 && quiet()) { waiting.splice(waiting.indexOf(next), 1); still = 4; next.fn(); }
    if ((t -= dt) > 0) return; t = 1;
    const s = domeSite(), T = tracked(); dome.x = s.x; dome.z = s.z; world.domeMark = goalDone('scope') || (T && T.id === 'goal:dome') ? null : dome;
    // the first clear evening, if she is with you: she shows it to you
    if (doom.stage === 0 && starUp() && friendNear(12) && quiet() && Math.abs(camera.position.y - player.y) < 9 && once('words0:0')) friend.say(showsIt(), 7);
    // the last day: a word from her in the morning, and one line when it stands over the hills (about noon, from home; on the far side of the ball it does set again)
    if (!doom.on || doom.left > 0.56 || doom.left <= 0 || doom.fall > 0 || !quiet()) return;
    if (friendNear(14) && once('last0')) friend.say(LAST[0], 6); else if (Math.asin(doom.dir.y) + doom.size > 0.22 && doom.left < 0.45 && doom.far < 19000 && once('rising')) toast('There it comes. It will not set again.', 7);
  });
}
