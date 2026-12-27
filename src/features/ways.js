// How long the way to a place takes you, with the quickest of what you have; and which machine would make it much shorter.
//
// Planning is the game (docs/around-the-world.md): twelve kilometres are four days on foot, a good day by buggy and eight hours
// in a seaplane. The page of goals says so under the way (features/goals.js), and the machine that comes out of it stands at the
// top of the workshop (ui/workshop.js, nextUp). Until 2026-12-27 that was simply the lightest machine you had not built: on day 34,
// with a buggy in the yard, it was roller skates.
import { PLANET, latLon, wayFrom } from '../core/fold.js';
import { LW, LH } from '../core/planet.js';
import { player } from '../characters/player.js';
import { store } from '../systems/save.js';
import { recipeOf, rawOf } from '../systems/recipes.js';
import { kindOf, ride } from '../systems/ride.js';
import { owned } from '../systems/build.js';

/** How fast each really gets you along (m/s, with hills and all), over what, and what a way with it costs besides (s: getting there and on, taking off, landing, mooring). tools/planet/pace.mjs reckons the whole journey by it. */
export const GO = {
  foot: { land: 4.2, stop: 0 }, skates: { land: 5.6, stop: 5 }, bicycle: { land: 8, stop: 5 }, board: { land: 12, stop: 5 }, buggy: { land: 16, stop: 10 }, sailboat: { sea: 6.5, stop: 40 },
  balloon: { air: 8, stop: 200, drifts: true }, seaplane: { air: 52, stop: 150 }, jet: { air: 170, stop: 200 }, supersonic: { air: 300, stop: 220 },
};
/** How much longer the way is than it looks: round hills and lakes, and against the wind. */
export const BENDS = { land: 1.2, sea: 1.35 };
const HOUR = 50 /* s: one of the game's */, AWAKE = 16 /* of them you are on your feet in a day; a boat sails on while you sleep */;

/** Which land a place is on, or lies nearest to (one of PLANET.lands). */
export const landId = (lat, lon) => PLANET.landOf[Math.min(LH - 1, Math.floor((90 - lat) / 180 * LH)) * LW + (Math.floor((lon + 180) / 360 * LW) % LW + LW) % LW];
const landHere = (x, z) => { const p = latLon(x, z); return landId(p.lat, p.lon + PLANET.home.lon); };
/** Does a place lie on another land than you do? (Ore "to the south, 5.3 km" sent whoever had a buggy to a beach.) */
export const overSea = (t) => landHere(player.x, player.z) !== landHere(t.x, t.z);

/** How many hours of the game's clock a way of `far` metres takes with a machine ('foot': with none); Infinity where it cannot take you. `over`: the place lies on another land. */
export function hoursBy(id, far, over) {
  const G = GO[id]; if (!G) return Infinity; const v = G.air || (over ? G.sea / BENDS.sea : G.land / BENDS.land); return v > 0 ? (far / v + G.stop) / HOUR : Infinity;
}
/** How dear a machine is to you now: what the land must give for it, the hours at the stations, and above all what you have never held yet, which has to be found first. */
function dear(id) { const r = recipeOf(id), q = rawOf(r.cost), had = (store.goals && store.goals.had) || {}; let sum = q.hours + r.hours; for (const k in q.raw) sum += q.raw[k] + (had[k] ? 0 : 120); return sum; }
/** The machine worth building for a way that takes you `hours` now: the least dear of those you have not got that takes at most six tenths of it, or null. (Not the balloon: it goes where the wind goes.) */
function quicker(hours, far, over, have) {
  let best = null, least = Infinity; for (const id in GO) { if (GO[id].drifts || have.includes(id) || !recipeOf(id) || !(hoursBy(id, far, over) <= hours * 0.6)) continue; const d = dear(id); if (d < least) { least = d; best = id; } } return best;
}
const mine = () => ['foot', ...new Set((store.machines || []).map((m) => m.kind))];
/** Which of them you could take now: not what stands over the sea or at the very place you are bound for, nor what has nothing to burn. ("Your seaplane, over the sea: with the seaplane that is about 6 hours.") */
function ready(t) {
  const all = store.machines || [], own = owned(), ok = (m) => { const K = kindOf(m.kind); if (!K) return false; if (ride.on && ride.it && ride.it.id === m.id) return true; if (K.home === 'worn') return true; if (wayFrom(player.x, player.z, m.x, m.z).far < 60) return burns(K, m, own); return !(wayFrom(t.x, t.z, m.x, m.z).far < 60) && !overSea(m) && burns(K, m, own); };
  return ['foot', ...new Set(all.filter(ok).map((m) => m.kind))];
}
const burns = (K, m, own) => !K.tank || !K.burns || (m.fuel || 0) > 0.5 || Object.keys(K.burns).some((id) => own[id] > 0);
/** The way to a spot from where you are: `{ far (m), over (does it lie on another land?), by (what of yours takes you there soonest: a machine, 'foot', or null if nothing does), hours, next (the machine worth building for it, or null) }`. */
export function theWay(t) {
  const far = wayFrom(player.x, player.z, t.x, t.z).far, over = overSea(t), have = mine(); let by = null, hours = Infinity;
  for (const id of ready(t)) { const h = hoursBy(id, far, over); if (h < hours) { hours = h; by = id; } } return { far, over, by, hours, next: hours > 5 ? quicker(hours, far, over, have) : null };
}
/** The machine worth building next: for the way to `t`, if that is a long one; else for the long ways there are in this world, over land and over the sea. Null if you have all that helps. */
export function nextMachine(t) {
  const w = t && theWay(t); if (w && w.next) return w.next; const have = mine(), by = (over) => { const h = Math.min(...have.map((id) => hoursBy(id, 12000, over))); return quicker(h, 12000, over, have); }; return by(false) || by(true);
}
/** So many hours of the clock, as you would say them: "5 hours", "a day", "2.5 days" (a day has the hours you are awake, or all of them under sail). */
export function spanText(h, id) {
  const day = GO[id] && GO[id].sea ? 24 : AWAKE; if (h < day * 0.8) { const n = Math.round(h); return n < 1 ? 'less than an hour' : n === 1 ? 'an hour' : `${n} hours`; } const d = Math.round(h / day * 2) / 2; return d <= 1 ? 'a day' : `${d} days`;
}
/** The way in words: "With the buggy that is about 1.5 days, with a seaplane 8 hours."; '' for a short one. */
export function wayTells(t) {
  if (!t) return ''; const w = theWay(t), a = w.next && `a ${kindOf(w.next).name.toLowerCase()}`; if (!w.by) return a ? `It lies over the sea: with ${a} that is about ${spanText(hoursBy(w.next, w.far, true), w.next)}.` : ''; if (w.hours < 3) return '';
  return `${w.by === 'foot' ? 'On foot' : `With ${kindOf(w.by).the}`} that is about ${spanText(w.hours, w.by)}${a ? `, with ${a} ${spanText(hoursBy(w.next, w.far, w.over), w.next)}` : ''}.`;
}
