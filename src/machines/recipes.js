// What the machines are made from, and where they stand when they are done: beside the station, on level ground; the seaplane at the nearest shore, the sailing boat at the nearest one of the sea. (An id is a machine's kind: ui/workshop.js, features/goals.js.)
import { recipe, recipeOf } from '../systems/recipes.js';
import { builtNear } from '../systems/build.js';
import { player } from '../characters/player.js';
import { addMachine, groundFor, berthFor, seaShore, kindOf, say, farOf, goesOn } from '../systems/ride.js';
import { bearingOf, onCross } from '../core/fold.js';
import { toast } from '../ui/hud.js';
import './slow.js';
import './fast.js';
import './worn.js';

const SHORE = 150, WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const seen = new Map(); // (is there water near a station: looked for once, and kept until a boat lies there, or the plane is laid out anew)
onCross(() => seen.clear());
const shoreBy = (kind, p) => { const k = `${kind}:${Math.round(p.x)}:${Math.round(p.z)}`; if (!seen.has(k)) seen.set(k, berthFor(kind, p.x, p.z, SHORE)); return seen.get(k); };
/** ": the sea is 900 m to the west", from where you are; or ''. */
const theSea = () => { const q = seaShore(player.x, player.z); return q ? `: the sea is ${q.d < 950 ? `${Math.max(1, Math.round(q.d / 50)) * 50} m` : `${(q.d / 1000).toFixed(1)} km`} to the ${WAYS[Math.round(bearingOf(player.x, player.z, q.x - player.x, q.z - player.z) / 45) % 8]}` : ''; };
function put(kind, station) {
  const K = kindOf(kind), from = station || player; if (K.home === 'worn') { addMachine(kind, from.x, from.z); setTimeout(() => toast(K.made || `${K.name}: ${say('E puts them on', 'a tap at the lower right puts them on')}, once you are on your way.`, 6), 1200); return true; }
  const p = K.home === 'water' ? shoreBy(kind, from) : groundFor(kind, from.x, from.z, station ? 2.4 : 1.4, 60); if (!p) return false;
  const first = firstOf(kind); seen.clear(); addMachine(kind, p.x, p.z, p.rot, first); const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz);
  setTimeout(() => toast(`${K.name}: it ${K.home === 'water' ? 'lies at the shore' : 'stands'}, ${d < 12 ? 'here beside you' : `${Math.round(d / 5) * 5} m to the ${WAYS[Math.round(bearingOf(player.x, player.z, dx, dz) / 45) % 8]}`}.${first ? ` There is fuel in it for ${farOf(first * goesOn(K))}.` : K.tank ? ` It burns ${burnsText(K)}: ${say('fill it with F', 'fill it before you set off')}.` : ''}`, 8), 1200); return true;
}
/** What is in its tank when it is done: the fuel in its list. (With nothing in it the first flight was one more errand: a finished seaplane lay at the shore, and its pilot had to go and look for oil.) */
const firstOf = (kind) => { const K = kindOf(kind), r = recipeOf(kind), n = (r && r.cost.fuel) || 0; return K && K.tank ? Math.min(K.tank, n * (K.burns.fuel || 0)) : 0; };
/** What a machine burns, in words: "fuel, from a still", "coal or wood". */
const burnsText = (K) => Object.keys(K.burns).map((q) => (q === 'fuel' ? 'fuel, from a still' : q)).join(' or ');
/** One machine to be made. */
function machine(id, at, cost, hours) {
  const K = kindOf(id); if (!K) return; recipe({ id, name: K.name, says: K.says, one: id === 'supersonic' ? 'a supersonic plane' : undefined, sort: 'machine', at, cost, hours, made: (station) => put(id, station), tank: !K.tank || !K.burns ? '' : cost.fuel ? `The ${cost.fuel} fuel go into its tank, enough for ${farOf(cost.fuel * K.burns.fuel * goesOn(K))}. More of it comes from a still.` : `It comes with an empty tank, and burns ${burnsText(K)}.`, shore: K.home === 'water' ? `within ${SHORE} m of ${K.flies ? 'open water' : 'a flat shore'}` : '',
    blocked: K.home !== 'water' ? () => null : () => { const by = builtNear(player.x, player.z, 40, at)[0]; return !by || shoreBy(id, by) ? null : `${K.flies ? `Its machine shop must stand by open water, within ${SHORE} m` : `Set a workbench within ${SHORE} m of a flat shore`}${theSea()}. Take along all it is made of`; } });
}
// (in the list as soon as this file is loaded, as all recipes are: tools/planet/pace.mjs reckons the whole journey from it. The jet comes to some 90 hours at the stations and the
// one faster than sound to some 120, with all their parts: what you use late must not cost as much as the rocket's own sections. And none is lost: systems/ride.js takeApart, features/rocket.js)
machine('skates', 'bench', { steel: 2, cloth: 1 }, 1);
machine('bicycle', 'bench', { plank: 4, steel: 4, rope: 1 }, 2);
machine('board', 'bench', { engine: 1, aluminium: 4, circuit: 2 }, 3);
machine('sailboat', 'bench', { plank: 24, cloth: 8, rope: 4 }, 5);
machine('balloon', 'bench', { cloth: 20, rope: 6, plank: 2, steel: 4 }, 5);
machine('buggy', 'machineshop', { engine: 1, steel: 12, seal: 4, glass: 2, fuel: 3 }, 6);
machine('seaplane', 'machineshop', { engine: 2, aluminium: 20, glass: 4, cloth: 6, fuel: 5 }, 10);
machine('jet', 'machineshop', { jetengine: 1, aluminium: 12, glass: 4, circuit: 2, fuel: 8 }, 6);
machine('supersonic', 'machineshop', { jetengine: 2, titaniumbar: 4, glass: 4, circuit: 1, fuel: 10 }, 6);
