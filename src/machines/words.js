// What the line beside the dial says in more than one machine: how far off something is and which way, as you see it from your seat; and what there is to do about an empty tank.
import { angDiff } from '../core/math.js';
import { wayFrom } from '../core/fold.js';
import { player } from '../characters/player.js';
import { have, nameOf, costText } from '../systems/items.js';
import { chestsNear, builtKind } from '../systems/build.js';
import { kindOf, say } from '../systems/ride.js';

/** How far a spot is and which way, as you see it from your seat: "300 m ahead, on the left". */
export function whither(p) {
  const w = wayFrom(player.x, player.z, p.x, p.z), d = w.far, a = angDiff(player.rot, Math.atan2(w.x, w.z)), b = Math.abs(a), side = a > 0 ? 'left' : 'right';
  return `${d < 950 ? `${d < 100 ? Math.max(10, Math.round(d / 10) * 10) : Math.round(d / 50) * 50} m` : `${(d / 1000).toFixed(1)} km`} ${b < 0.35 ? 'ahead' : b < 1.05 ? `ahead, on the ${side}` : b < 2.1 ? `to the ${side}` : b < 2.8 ? `behind you, on the ${side}` : 'behind you'}`;
}

let none = '', asked = -1e9;
/**
 * Nothing in your backpack that this machine burns: "you have no fuel with you", and where the nearest of it lies, in its own hold, in another machine's, or in a chest of yours. '' if you have some. (The line said "F fills it, if you have
 * fuel", and F gave you a drink out of your flask: the fuel lay in the hold of the boat beside you.)
 */
export function noneWith(s) {
  const now = performance.now(); if (now - asked < 400) return none; asked = now; const ids = Object.keys(s.kind.burns); if (ids.some((id) => have(id) > 0)) return none = '';
  const inIt = (c) => ids.map((id) => [id, c.slots.reduce((n, q) => n + (q && q.key === id ? q.n : 0), 0)]).filter(([, n]) => n > 0);
  let best = null, far = Infinity; for (const c of chestsNear(player.x, player.z, 1e6)) { const d = wayFrom(player.x, player.z, c.x, c.z).far; if (d < far && inIt(c).length) { best = c; far = d; } }
  none = `you have no ${ids.map((id) => nameOf(id).toLowerCase()).join(' or ')} with you`; if (!best) return none += ', nor in any chest.';
  const lot = inIt(best), K = kindOf(best.kind), B = builtKind(best.kind), lies = `. ${ids.length > 1 ? costText(Object.fromEntries(lot)) : lot[0][1]} ${lot.length < 2 && lot[0][1] < 2 ? 'lies' : 'lie'} in`;
  return none += s.it && best.id === 'machine-' + s.it.id ? `${lies} its own hold: ${say('T opens it', 'open it')}.` : `${lies} ${K ? `the hold of ${K.the}` : `your ${(B ? B.name : 'chest').toLowerCase()}`}${far < 12 ? ' beside you' : `, ${whither(best)}`}.`;
}
/** What there is to do about an empty tank. `more`: what else, if you have nothing to fill it with. */
export function dryTank(s, more = '') { const no = noneWith(s); return no ? `The tank is empty, and ${no}${more}` : `The tank is empty. ${say('F fills it', 'Fill it up')}.`; }
