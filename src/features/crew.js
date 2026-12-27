// Who and what leaves with you in the rocket, and what there is to tell at the end (ui/rocketpanel.js says it at the pad beforehand,
// features/launch.js on the last page): your friend if they walk with you or wait by the pad, the pets that follow you or are about,
// and what you carry. What stays behind is said as well, while there is still time to fetch it.
import { player } from '../characters/player.js';
import { animals } from '../characters/animals.js';
import { store } from '../systems/save.js';
import { packSlots, count } from '../systems/pack.js';
import { ITEM, have } from '../systems/items.js';
import { dayNow, clockHour } from '../systems/clock.js';
import { builtOf } from '../systems/build.js';
import { flowerKinds, flowerColour } from '../world/vegetation.js';
import { friendView } from './friend.js';

/** How near the pad someone has to be to come along (m), if they do not walk with you. */
const NEAR = 60;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`), some = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const pad = () => builtOf('pad')[0] || player, by = (p) => Math.hypot(p.x - pad().x, p.z - pad().z) < NEAR;
/** Does your friend come? */
export const friendComes = () => { const f = friendView(); return !!f && (f.together || by(f)); };
const tame = () => animals.filter((a) => a.tamed);
/** The pets that come, as they are in characters/animals.js. */
export const petsCome = () => tame().filter((a) => a.state === 'follow' || by(a));
const called = (a) => a.name || `the ${a.kind}`, staying = () => { const f = friendView(), come = petsCome(); return [...(f && !friendComes() ? ['your friend'] : []), ...tame().filter((a) => !come.includes(a)).map(called)]; };
const SEEDS = ['grain', 'flax'];
/** The seeds your friend has packed, one of every flower, as she says by the finished ship (features/waytalk.js): they come if she does. */
const theirs = () => (friendComes() ? Array.from({ length: flowerKinds() }, (_, k) => ['flower', k, 1, ['#' + flowerColour(k).getHexString()]]) : []);
/** How many seeds you carry yourself: of flowers, grain and flax. */
export const seedsHere = () => count('flower') + SEEDS.reduce((n, id) => n + have(id), 0);
/** What you carry that will grow, how many days it feeds you, what else there is, and what your books hold. */
function carried() {
  let food = 0, other = 0; for (const q of packSlots()) if (q && q.type === 'item' && ITEM[q.key] && ITEM[q.key].sort === 'food') food += (ITEM[q.key].food || 0) * q.n; else if (q && q.type !== 'flower' && !(q.type === 'item' && SEEDS.includes(q.key))) other++;
  const seen = (o) => Object.keys(o || {}).length;
  return { seeds: seedsHere(), theirs: theirs().length, food, more: other, fish: seen(store.journal), photos: seen(store.album), places: (store.found || []).length };
}
/** One line each for whoever and whatever comes, and for who stays: `[{ comes, says }]`. */
export function whoComes() {
  const L = [], f = friendView(), pets = petsCome(), stay = tame().filter((a) => !pets.includes(a)), c = carried();
  if (f) L.push(friendComes() ? { comes: true, says: 'Your friend comes with you' } : { comes: false, says: 'Your friend is far off: they would stay here' });
  if (pets.length) L.push({ comes: true, says: `${cap(list(pets.map(called)))} ${pets.length > 1 ? 'come' : 'comes'} too` }); if (stay.length) L.push({ comes: false, says: `${cap(list(stay.map(called)))} ${stay.length > 1 ? 'are' : 'is'} far off, and would stay` });
  L.push({ comes: true, says: 'All that is in your backpack comes along. Machines and chests stay' });
  L.push(c.seeds ? { comes: true, says: `${some(c.seeds, 'seed')} for the new land${c.theirs ? `, and ${c.theirs} your friend has packed` : ''}` } : c.theirs ? { comes: true, says: `${c.theirs} seeds your friend has packed, one of every flower` } : { comes: false, says: 'You carry no seeds: of flowers, grain or flax' });
  L.push(c.food >= 1 ? { comes: true, says: `Food for ${some(Math.floor(c.food), 'day')}` } : { comes: false, says: 'You carry hardly any food' });
  return L;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** What comes to the new land: all your backpack holds, and your friend's seeds. As the backpack holds it: `[[type, key, n, list]]` (list: what sets each of them apart, a flower's colour, a tool's wear). */
const along = () => [...packSlots().filter(Boolean).map((q) => (q.list ? [q.type, q.key, q.n, q.list.slice()] : [q.type, q.key, q.n])), ...theirs()];
/** All there is to tell on the last page; taken at the moment you leave. */
export function account() {
  const c = carried(), pets = petsCome(), h = clockHour(), hour = ((Math.floor(h) % 24) + 24) % 24;
  return {
    day: dayNow(), at: `${hour}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`, km: ((store.rocket || {}).way || 0) / 1000, friend: friendComes(), pets: pets.map((a) => ({ kind: a.kind, name: a.name || '' })),
    seeds: c.seeds + c.theirs, food: Math.floor(c.food), more: c.more, fish: c.fish, photos: c.photos, places: c.places,
    along: along(), stay: staying(),
  };
}
/** You fly on to another planet: whoever is not among those who came along stays in this one, and is no longer yours. (It was said at the pad, and on the last page, from where you can still turn back.) */
export function leaveBehind(pets, friendToo) {
  for (const a of tame()) if (!pets.includes(a)) Object.assign(a, { tamed: false, trust: 0, bond: 0, name: '', tamedAt: '', favKnown: false });
  if (!friendToo) store.friend = {};
}
export { some, list, cap };
