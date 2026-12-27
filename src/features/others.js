// The others. All over the planet lie the traces of people whom you never meet: warm ashes, a note in a pail, a word on a flag
// (features/comeupon.js). In the last three weeks they begin to leave. Now and then, far off, a light climbs over the horizon, and it is no
// piece of the rock, for it goes up. The last of them you see from the window of your own rocket (features/launchscene.js). Where there is no
// rock nobody has to go. `store.others`: how many have gone up.
import { hooks } from '../core/state.js';
import { northAt } from '../core/fold.js';
import { player, hero } from '../characters/player.js';
import { daysGone } from '../systems/clock.js';
import { doom, noRock, onDoom } from '../systems/doom.js';
import { camForward } from '../systems/input.js';
import { store, saveSoon } from '../systems/save.js';
import { cur } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { registerCommand } from '../ui/console.js';
import { toast } from '../ui/hud.js';
import { shipClimbs } from '../world/meteors.js';
import { wayTo } from './discovery.js';
import { friend, friendNear, saidWith } from './friend.js';
import { quiet, soon } from './omens.js';

/** The first of them goes on the evening of day 60, then one every two and a half days or so, till there have been eight. */
const FROM = 59.4, EACH = 2.45, MOST = 8;
/** What your friend says to each of them: [what, with what face]. */
const SAYS = [
  ['That one is going up! Somebody has done it. Somebody has really done it!', 'wow'], ['There, another one. A good journey, whoever you are!', 'happy'],
  ['How many of us are there? I always thought it was only you and me.', 'think'], ['I hope they have packed seeds, too.', 'calm'], ['It is quieter every time one of them has gone.', 'sad'],
  ['Soon that is us. It is, is it not?', 'worried'],
];
for (const [line, mood] of SAYS) saidWith(mood, [line]);

const gone = () => Math.max(0, Math.floor(+store.others || 0)), due = () => FROM + gone() * EACH;
/** One goes up, somewhere before you, and leans over to the side the ball turns to: east. */
function goUp() {
  const f = camForward(), yaw = Math.atan2(f.x, f.z), N = northAt(player.x, player.z), east = Math.cos(yaw) * -N.z - Math.sin(yaw) * N.x, n = gone(), at = daysGone(), seen = () => daysGone() - at < 0.08; // (what is said of it comes while its smoke is in the sky, or not at all)
  const to = yaw - 0.25 * Math.sign(east), way = wayTo(player.x, player.z, player.x + Math.sin(to) * 90, player.z + Math.cos(to) * 90);
  shipClimbs(to, (0.35 + 0.6 * Math.abs(east)) * (Math.sign(east) || 1), 0.45); store.others = n + 1; saveSoon();
  if (n === 0) soon(9, () => { if (!seen()) return; toast(`Far off in the ${way} a light climbs into the sky, and it goes on climbing. That is no piece of the rock.`, 7); hero.face.flash('wow', 4); });
  else soon(1, () => { if (seen()) toast(`Another light climbs into the sky, far off in the ${way}.`, 5); });
  if (SAYS[n]) soon(n === 0 ? 17 : 11, () => { if (seen() && friendNear(12)) friend.say(SAYS[n][0], 6, SAYS[n][1]); });
}

export function initOthers() {
  registerCommand('ship', 'ship: far off, another ship goes up', () => { goUp(); return 'Look to the horizon.'; });
  let t = 2; onDoom((what) => { if (what === 'stage' || what === 'quake' || what === 'fall') t = 50; }); // (not into the middle of something else)
  hooks.frame.push((dt) => {
    if ((t -= dt) > 0) return; t = 1.5; const late = daysGone() - due(); if (late < 0 || noRock() || !doom.on || doom.fall > 0 || gone() >= MOST || (store.rocket && store.rocket.left)) return;
    // (in the dark, if there is one within half a day; and when there is a sky to see it in)
    if (wx.cloud > 0.55 || (cur.day > 0.45 && late < 0.5) || !quiet() || document.body.classList.contains('launching')) return;
    goUp();
  });
}
/** For tests: how many have gone up, and on what day the next one does. */
export const othersView = () => ({ gone: gone(), next: due() + 1 });
