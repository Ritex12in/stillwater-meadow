// Warm clothes (docs/around-the-world.md, step 4): sewn from cloth at the workbench, for you and for your friend. Nobody has
// to think of them after that: you both put them on when it is cold and take them off when it is not (systems/needs.js,
// `here.dressed`), and with them on the cold lands and their winters are open to you.
import { hooks } from '../core/state.js';
import { player, hero, setHeroRig } from '../characters/player.js';
import { makeKid, KIDS } from '../characters/kid.js';
import { askFigures, figuresHere } from '../characters/figures.js';
import { built } from '../systems/build.js';
import { activity } from '../systems/activity.js';
import { needs, here, busy, lookAbout, play, veil } from '../systems/needs.js';
import { countsAs } from '../systems/items.js';
import { recipe } from '../systems/recipes.js';
import { saveSoon } from '../systems/save.js';
import { toast } from '../ui/hud.js';
import { friend, friendNear, setFriendRig } from './friend.js';

const COAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 3.500L4 6.500 2.500 13l3.200 0.800L6 21h12l0.300-7.200 3.200-0.800L20 6.500l-4.500-3c-0.700 1.600-2 2.400-3.500 2.400s-2.800-0.800-3.500-2.400z" fill="#c4323a" stroke="#7d1f26" stroke-width="1.100" stroke-linejoin="round"/><path d="M12 6v15" stroke="#fbf0e4" stroke-width="1.500"/><path d="M8.500 3.500c0.700 1.600 2 2.400 3.500 2.400s2.800-0.800 3.500-2.400" stroke="#fbf0e4" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="14" cy="10.500" r="0.800" fill="#fbf0e4"/><circle cx="14" cy="14" r="0.800" fill="#fbf0e4"/></svg>';
let warm = null, light = null, worn = false, begun = false, show = 0, cut = null; // (warm: the two figures in them; show: for how long yet they are kept on to be seen; cut: they are being sculpted, and then, whether it is done)
/** For tests: are the warm clothes on? */
export const clothesView = () => ({ owned: !!needs.clothes, worn });

function change(on) {
  worn = on;
  if (on) { light = { me: hero, her: friend && friend.k }; setHeroRig(warm.me); if (friend) setFriendRig(warm.her); } else if (light) { setHeroRig(light.me); if (friend && light.her) setFriendRig(light.her); }
}
/** To sculpt the two figures takes seconds: a helper does it, from the moment the clothes are in the making (characters/figures.js). */
function cutOut() { if (cut) return; const it = cut = { done: false }, both = ['boyWinter', 'girlWinter']; askFigures(both); return figuresHere(both).then(() => { it.done = true; }); }
const sewing = () => built().some((it) => it.jobs && it.jobs.some((j) => j.r === 'clothes'));
/** The first time: the picture closes for a moment, as if you turned away to dress, and opens on both of you in your coats. (To put the figures together halts the game for a blink; if no helper could make them, for some seconds.) */
function tryOn() {
  const say = 'You both try them on.', set = {}; begun = true;
  play([
    { secs: 0.8, each: (k) => veil.set(k, '') },
    { secs: 0.6, each: () => veil.set(1, say) },
    { secs: 0, done: () => { set.me = makeKid(KIDS.boyWinter); } },
    { secs: 0.1, each: () => veil.set(1, say) },
    { secs: 0, done: () => { set.her = makeKid(KIDS.girlWinter); warm = set; change(true); show = 7; } },
    { secs: 0.9, each: () => veil.set(1, say) },
    { secs: 1.1, each: (k) => veil.set(1 - k, ''), done: () => { veil.set(0, ''); toast('Warm clothes for both of you. You put them on when it is cold.', 5); if (friend && friendNear(9)) friend.say('Look at us. Two bears!', 3.6); } },
  ]);
}
export function initClothes() {
  countsAs('clothes', { name: 'Warm clothes', icon: () => COAT, have: () => (needs.clothes ? 1 : 0), take: () => 0 });
  recipe({ id: 'clothes', name: 'Warm clothes', says: 'Warm coats and boots for the two of you. You put them on when it is cold, and the lands of snow are open to you.', sort: 'tool', at: 'bench', cost: { cloth: 6 }, hours: 1, hidden: () => !!needs.clothes,
    made: () => { needs.clothes = 1; lookAbout(); saveSoon(); return true; } });
  let wait = 0.5, since = 0, held = false; if (needs.clothes) cutOut().then(() => { warm = { me: makeKid(KIDS.boyWinter), her: makeKid(KIDS.girlWinter) }; }); // (a world gone on with: they are made while it loads)
  hooks.frame.push((dt) => {
    show = Math.max(0, show - dt); if ((wait -= dt) > 0) return; wait = 0.25;
    const free = !busy() && (activity.free || activity.is('sit')) && !player.ride && !(friend && friend.st.dancing);
    if (!free) held = true; else if (held) { held = false; if (here.dressed && !worn) { here.dressed = false; lookAbout(); } } // (as cold as it is now, not as it was at night on the water)
    const on = !!needs.clothes && (here.dressed || show > 0);
    if (!cut && (needs.clothes || sewing())) cutOut();
    if (!warm) { if (needs.clothes && cut.done && free && !begun) tryOn(); return; }
    if (on === worn) { since = 0; return; } if ((since += 0.25) < 0.75 || !free) return;
    change(on); since = 0;
  });
}
