// What your friend says of the journey. (Somebody new talked to her on the beach, the first sea of their lives before them and the boat being
// built at their backs, and heard that the cats run from her too.) Two sorts of lines, each said once:
//  - when you talk to her (C), one about what you are at just now, by the goal at hand (features/goals.js);
//  - by herself, when she is with you: the first time you two are in a country, on a machine, on the equator, at a pole, on the far side of
//    the ball, high on a mountain, and on a few days that count. Never over another voice, and never soon after the last.
// What she has said goes with her (`store.friend.told`), so in the next world she does not begin again from the start.
import { hooks, seasonState } from '../core/state.js';
import { latLon, wayFrom } from '../core/fold.js';
import { HOME, DOCK_A, lakePoint, continentAt, seaAt } from '../core/shape.js';
import { player } from '../characters/player.js';
import { wave } from './greeting.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { dayNow, daysGone } from '../systems/clock.js';
import { noRock } from '../systems/doom.js';
import { ride } from '../systems/ride.js';
import { flown } from '../systems/flown.js';
import { ITEM } from '../systems/items.js';
import { needs, calm, beat, here, warmthAt } from '../systems/needs.js';
import { has } from '../systems/pack.js';
import { store, saveSoon } from '../systems/save.js';
import { cur, solar, timeCtl } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { countryNow } from './discovery.js';
import { friend, friendLines, friendNear, saidWith } from './friend.js';
import { goalNow, wayText } from './goals.js';
import { nextFood, sips } from './meals.js';
import { quiet } from './omens.js';
import { toast } from '../ui/hud.js';

/** Of what you are at, by the goal's name: [what she says, with what face]. */
const AT = {
  eat: ['The bushes where the woods end have berries. I have tried them all, to be safe.', 'happy'],
  axe: ['A stone, a stick, and something to tie them with. That is how everybody began.', 'calm'],
  fire: ['I can hold the wood. I am very good at holding wood.', 'happy'],
  scope: ['Somebody sat here every night, all alone, and knew it before anybody else.', 'sad'],
  bench: ['A rocket, the two of us. Well then. First we need a table.', 'happy'],
  pick: ['Under the grass it is all stone. I never thought about that before.', 'think'],
  furnace: ['Clay is only mud that wants to become something.', 'calm'],
  iron: ['Look for red rock. It rusts before anybody has made anything of it.', 'think'],
  coal: ['Coal was a forest once. All that old sunshine, and it went black.', 'think'],
  steel: ['When it runs out of the furnace it looks like a small sunset.', 'wow'],
  flax: ['Flax is the blue one. Far too pretty for rope.', 'happy'],
  wheels: ['If you build two wheels, I will sit behind you and tell you where to go.', 'happy'],
  sea: ['I have never been to the sea. Is it true that it does not stop?', 'think'],
  boat: ['A boat wants a name. I am thinking of one.', 'think'],
  sail: ['When the land is gone behind us, which way do we look then?', 'worried'],
  'land-copper': ['Green stains on a grey mountain: that is how copper gives itself away.', 'think'],
  'land-rubber': ['A tree that gives us its milk and goes on growing. We should say thank you.', 'calm'],
  'land-sulphur': ['It smells of old eggs there. If you smell it anywhere else, it was not me.', 'happy'],
  'land-sand': ['A desert is mountains that had a great deal of time.', 'think'],
  'land-bauxite': ['Red earth, and out of it comes the lightest metal there is. Who tried that first?', 'think'],
  'land-obsidian': ['Glass that nobody has blown. The mountain made it all by itself.', 'wow'],
  'land-titanium': ['The best things are always at the very top. That is not fair to short people.', 'think'],
  'land-crystal': ['You go into the cave first, and then you call out that it is fine.', 'worried'],
  'land-oil': ['Small creatures of an old sea, and a mountain sat on them. Now they drive an engine.', 'think'],
  'land-ice': ['It has to be clean ice, for the rocket. So nobody licks it.', 'happy'],
  still: ['First it stinks, and then it makes you fly.', 'happy'],
  lab: ['If it turns blue, we run. Yes?', 'worried'],
  windmill: ['All this time the wind has been working for nobody.', 'think'],
  splitter: ['So water is two kinds of air, holding hands.', 'wow'],
  gas: ['Ice from the end of the world, and a windmill, and with that we fly. Nobody will believe us.', 'wow'],
  fast: ['How fast is fast? Faster than a swallow?', 'happy'],
  site: ['Stand here a moment. This is the last place on it where we will have stood.', 'calm'],
  tanks: ['Knock on it. It sounds like something that wants to go.', 'happy'],
  engine: ['All that work, only so that something can burn properly.', 'think'],
  cabin: ['I get the window.', 'happy'],
  guidance: ['And how does it know which way is up?', 'think'],
  shield: ['All that black glass, so that the fire stays outside.', 'calm'],
  fuel: ['It is so cold that it smokes. I shall not touch anything, I promise.', 'worried'],
  test: ['If it goes wrong, we laugh, and do it again. Promise.', 'worried'],
  launch: ['I have packed seeds. One of every flower I could find.', 'calm'],
};
/** The first time you two are in a country (features/discovery.js). */
const IN = {
  coast: ['So that is the sea. It really does not stop.', 'wow'],
  lush: ['Everything drips and squeaks and grows. I think it grew while I was saying this.', 'wow'],
  plains: ['The grass makes waves. Then this is a sea we can walk on.', 'happy'],
  heath: ['All of it gold, and nobody has ever counted it.', 'calm'],
  savanna: ['From here you can see as far as tomorrow.', 'happy'],
  snow: ['Listen. The snow eats every sound. Even this one.', 'wow'],
  tundra: ['Nothing here is taller than I am. I like it.', 'happy'],
  heights: ['Up here the wind has taken away everything that was not a stone.', 'wow'],
  cliffs: ['Hold my hand, please. It is only because of the wind.', 'calm'],
  desert: ['The only shade here is my own shadow, and it keeps walking behind me.', 'think'],
  swamp: ['Something just said plop. It was not me.', 'worried'],
  enchanted: ['If one of these trees says something, be polite.', 'wow'],
  volcanic: ['The ground is warm right through my soles.', 'worried'],
  grove: ['If it ever snowed pink, it would look like this.', 'love'],
};
/** Of these she speaks of the land's own colour and growth: not while snow lies on it. */
const BARE = new Set(['lush', 'plains', 'heath', 'savanna', 'grove']);
/** The first ride on each machine: `[after how many seconds, what, face]`; `over`: only at more than so many metres a second. */
const ON = {
  bicycle: [[7, 'Faster! No, slower! No, faster!', 'happy']],
  sailboat: [[9, 'It leans. Is it supposed to lean?', 'worried'], [55, () => (noRock() ? 'I have a name for our boat: Tomorrow.' : 'I have a name for our boat: Day Eighty-One.'), 'happy']],
  balloon: [[12, 'Do not look down. I am looking down. Oh, it is beautiful.', 'wow']],
  buggy: [[8, 'It sounds like a very big bee.', 'happy']],
  seaplane: [[14, 'It is a boat that has forgotten that it is a boat.', 'happy']],
  jet: [[16, 'All the clouds are below us. I never knew that they had a top.', 'wow']],
  supersonic: [[10, 'I said something just now. I think it is still behind us.', 'think', { over: 332 }]],
};
const deg = () => latLon(player.x, player.z).lat, far = () => wayFrom(player.x, player.z, HOME.x, HOME.z).far;
/** Where you are on the ball, and what day it is: `[name, is it so, what, face]`, the first that holds and has not been said. */
const SO = [
  ['pole-n', () => deg() > 84, 'Every way from here is south. That makes it easy.', 'happy'],
  ['pole-s', () => deg() < -84, 'Every way from here is north. That makes it easy.', 'happy'],
  ['equator', () => Math.abs(deg()) < 1.5 && !ride.air, 'Is this the middle? I thought there would be a line.', 'think'],
  ['south', () => deg() < -24 && cur.day > 0.8 && !ride.air, 'The sun has gone over to the other side. At noon our shadows point south here.', 'think'],
  ['far-side', () => far() > 35000, 'If we dug straight down from here, we would come out at home.', 'think'],
  ['half-way', () => far() > 38600, 'It is as far from home here as it can be. Every way leads back.', 'calm'],
  ['other-land', () => { const c = continentAt(player.x, player.z), h = continentAt(HOME.x, HOME.z); return !!c && !!h && c.id !== h.id && !ride.on && seaAt(player.x, player.z) < 0.5; }, 'Another land. Nobody here knows us yet. Good day, everybody!', 'happy'],
  ['height', () => player.y > 170 && !ride.on, 'Everything we have ever done fits under my thumb from here.', 'wow'],
  ['day10', () => dayNow() >= 10 && dayNow() < 20 && !noRock(), 'Ten days already. I have got used to waking up under the sky.', 'calm'],
  ['day40', () => dayNow() >= 40 && dayNow() < 44 && !noRock(), 'Forty days behind us, forty before us. We are standing right in the middle.', 'think'],
  ['day60', () => dayNow() >= 60 && dayNow() < 66 && !noRock(), 'I count the days in the morning now. In the evening it is always one fewer.', 'sad'],
];
/** On a planet you two flew to (systems/flown.js), each once there: `[name, is it so, what she says on the first, the second and every later one, face]`. */
const capsule = () => { const at = flown().at; return at ? Math.hypot(player.x - at.x, player.z - at.z) : Infinity; }, jetty = () => { const p = lakePoint(DOCK_A, 1.1); return Math.hypot(player.x - p.x, player.z - p.z); };
const HERE = [
  ['down', () => dayNow() === 1 && capsule() < 40, ['We are here. We are really here!', 'Solid ground. And it smells of grass again.', 'I shall never get used to that last bump.'], 'wow'],
  ['lake', () => jetty() < 24 && cur.day > 0.4, ['A jetty, a chair, and lamps. As if somebody had known that we would come.', 'A jetty, a chair, and lamps, the same as last time. Who puts them up?', 'There is our chair. They have kept it for us again.'], 'think'],
  ['small', () => dayNow() > 1 && capsule() < 16, ['It is so small, now that it stands there. And we lived in it.', 'That is the second one of these we have left standing in a meadow.', 'If ever somebody follows us, they need only go from one of these to the next.'], 'think'],
  ['sun', () => cur.stars > 0.6 && wx.cloud < 0.5 && !ride.on, ['One of those is our old sun. I do not know which.', 'Two of those were ours once. I have given up looking for them.', 'So many of those have been ours by now.'], 'calm'],
  ['paths', () => dayNow() > 1 && cur.day > 0.6 && capsule() > 60 && !ride.on, ['I keep looking for our old paths. There are none of ours here yet.'], 'think'],
];
function ofHere(T) {
  const F = flown(); if (!F || !F.friend) return null; for (const [k, is, list, face] of HERE) { const says = list[Math.min(F.n, 3) - 1], name = `flown${F.n}:${k}`; if (says && !T[name] && is()) return [name, says, face]; } return null;
}
for (const list of [AT, IN]) for (const k in list) saidWith(list[k][1], [list[k][0]]);

const told = () => { const F = store.friend; return F.told && typeof F.told === 'object' ? F.told : (F.told = {}); };
/** Is this the first time she says it? (Then it counts as said.) */
export const once = (k) => { const T = told(); if (T[k]) return false; T[k] = 1; saveSoon(); return true; };
/** One about what you are at, when you talk to her. */
const ofTheWay = () => { const g = goalNow(), l = g && AT[g.id]; return l && once('at:' + g.id) ? l[0] : null; };

/** You have been away from each other for a day and more, and are near again: they wave, and say how glad they are; each time. (Three days at sea, and at home not a word: a player, 2026-12-27.) `store.friend.seen`: when you were last near (days). */
const MANY = ['', 'A whole day', 'Two days', 'Three days', 'Four days', 'Five days', 'Six days', 'Seven days', 'Eight days', 'Nine days', 'Ten days'], BACK = ['There you are! I have looked out for you every evening.', 'You are back! It was very quiet here without you.', 'There you are again! Come, sit down, and tell me everything.'];
let beside = 0;
function reunion() {
  const F = store.friend, now = daysGone(); if (!friend || !F) return; if (!(ride.on && ride.friend) && !friendNear(16)) { beside = 0; return; }
  const gone = now - (F.seen >= 0 ? F.seen : now); if (gone < 0.9 || (!friend.st.nap && ++beside > 60)) { F.seen = now; return; } // (a minute beside each other, and no quiet moment for it: then it is late for a greeting)
  if (friend.st.nap || !quiet() || friend.bubbleText() || !activity.free || player.mode) return;
  F.seen = now; F.back = (F.back || 0) + 1; rest = Math.max(rest, 20); wave(); friend.st.waveT = 1.6; const n = Math.round(gone); friend.say(n > 1 && F.back % 2 === 1 ? `You are back! ${MANY[n] || `${n} days`}: I have counted them.` : BACK[F.back % BACK.length], 6, 'happy'); saveSoon();
}
/** So many seconds she keeps quiet after a line of her own. */
const REST = 45;
let rest = 12, t = 0, aboard = 0, on = null;
/** What she would say by herself just now: `[name, what, face]`, or null. */
function byHerself() {
  const T = told();
  if (ride.on && ride.friend) for (const [k, [secs, says, face, more = {}]] of (ON[ride.kind.id] || []).entries()) if (aboard > secs && ride.v > (more.over || 2) && !T[`on:${ride.kind.id}${k}`]) return [`on:${ride.kind.id}${k}`, typeof says === 'function' ? says() : says, face];
  const new2 = ofHere(T); if (new2) return new2; for (const [k, is, says, face] of SO) if (!T[k] && is()) return [k, says, face];
  const c = countryNow(); if (c && IN[c] && !T['in:' + c] && !(ride.on && ride.air) && !(BARE.has(c) && seasonState.coverFloor > 0.2)) return ['in:' + c, ...IN[c]];
  return null;
}
// ── What you ought to know in time ─────────────────────────────
const busyScreen = () => !quiet() || !!document.querySelector('.toast.show') || !!(friend && friend.bubbleText());
/** The tent you carry: said once, on the first evening or in the first rain. (Somebody slept in the wet grass with it on their back, 2026-12-27.) */
let soaked = 0;
function ofTheTent(dt) {
  if (told().tent || !has('tent')) return; if (store.camp) { once('tent'); return; }
  soaked = wx.rain > 0.35 && !(here.shelter && here.shelter.wind > 0.7) ? soaked + dt : 0; const wet = soaked > 5, eve = timeCtl.hour > solar.sunset - 0.5 && timeCtl.hour < 23.5;
  if (!(wet || eve) || beat.t < 60 || !activity.free || player.mode || busyScreen()) return; once('tent');
  if (friendNear(9)) friend.say(wet ? 'There is a tent in your backpack. Shall we put it up? In it we would be dry.' : 'It gets dark. There is a tent in your backpack: shall we put it up?', 6.5, 'happy');
  else toast(wet ? 'There is a tent in your backpack: in it you would be dry.' : 'It gets dark. There is a tent in your backpack: pitch it where you want to sleep.', 5);
}
const feeds = (q) => !!q && q.type === 'item' && !!ITEM[q.key] && ITEM[q.key].food > 0, list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')}${a.length > 2 ? ',' : ''} and ${a[a.length - 1]}`), cap = (s) => s[0].toUpperCase() + s.slice(1);
/** What you lack for a way over the sea or through the air, as the game says it and as she does: `{ game, hers }`; null if you have all you need. */
export function lackFor() {
  const T = store.track, at = T && Number.isFinite(T.x) && Number.isFinite(T.z) ? T : player, none = [], dry = sips() < 1;
  if (!nextFood() && !((ride.it && ride.it.hold) || []).some(feeds)) none.push('nothing to eat'); if (dry && !has('flask')) none.push('no water');
  if (!needs.clothes && Math.min(warmthAt(player.x, player.z, 5, 0), warmthAt(at.x, at.z, 5, 0)) < 6) none.push('no warm clothes');
  const line = (who) => `${cap([none.length ? `${who} ${list(none)}` : '', dry && has('flask') ? 'the flask is empty' : ''].filter(Boolean).join(', and '))}.`; return none.length || dry ? { game: line('you carry'), hers: `${line('we have')} Is that wise?` } : null;
}
/** Before you cast off, or take off: said once a journey, and no more than said. (A sea four days wide, and nothing to eat: they noticed when no land was to be seen any more.) */
let out = null, spokeAt = -999;
function settingOut(dt) {
  if (!ride.on || calm()) { out = null; return; } const K = ride.kind; if (!out) out = { t: 0, done: !!K.bare || !(K.home === 'water' ? seaAt(player.x, player.z) > 0.15 : K.flies && K.home !== 'worn') };
  if (out.done || (out.t += dt) < 1.4 || (busyScreen() && out.t < 10) || !quiet()) return; out.done = true; if (beat.t - spokeAt < 300) return;
  const l = lackFor(); if (!l) return; spokeAt = beat.t; if (ride.friend) friend.say(l.hers, 7, 'worried'); else toast(l.game, 6);
}

/** How far off you are heard (m). */
const HEARD = 60;
/** You call: whoever hears it waves, answers and comes; from farther off you are told where they are. (C did nothing out of reach, and said nothing: a player lost their friend in the snow, 2026-12-27.) */
function call() {
  const st = friend.st; if (friendNear(HEARD)) { wave(); st.waveT = 1.6; st.called = 20; friend.say('Coming!', 3, 'happy'); return; }
  toast(`Your friend is too far off to hear you: ${wayText({ x: st.x, z: st.z }).replace(/^T/, 't')}.`);
}
export function initWayTalk() {
  friendLines.push(ofTheWay);
  registerAction({ id: 'friend-call', key: 'KeyC', keyLabel: 'C', score: () => 1, quiet: () => true, available: () => !!friend && !friend.st.together && (activity.free || activity.is('sit')) && !friendNear(3.4), label: () => 'Call your friend', run: call });
  hooks.frame.push((dt) => {
    if (ride.on && ride.friend) { if (on !== ride.kind.id) { on = ride.kind.id; aboard = 0; } if (ride.v > 2) aboard += dt; } else on = null;
    if (rest > 0) rest -= dt; if ((t -= dt) > 0) return; t = 1; reunion(); ofTheTent(1); settingOut(1);
    if (rest > 0 || !friend || !quiet() || friend.bubbleText() || !(ride.on ? ride.friend : friend.st.together && friendNear(7)) || player.sitAmt > 0.5) return;
    const l = byHerself(); if (l && once(l[0])) { friend.say(l[1], 6, l[2]); rest = REST; }
  });
}
/** For tests: what she has said, and what she would say now. */
export const wayTalkView = () => ({ told: Object.keys(told()), next: friend ? byHerself() : null, at: goalNow() && !!AT[goalNow().id], lines: { at: Object.keys(AT), in: Object.keys(IN), on: Object.keys(ON) } });
