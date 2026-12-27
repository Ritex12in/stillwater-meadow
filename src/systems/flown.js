// Did you come to this planet in a rocket ("Fly on to a new planet": features/launch.js)? Then the game knows it. It begins with the way
// here in place of the title and the story (opening/opening.js) and with a landing in place of waking in the grass (features/landed.js);
// nobody teaches you to walk again, your friend speaks as somebody who has flown, and what you came in stands where it came down.
//
// `store.landed`, one of a world's own things (systems/save.js):
//   n       which planet by rocket this is: 1 is the first after home
//   from    the name of the planet before it, and `day`: the day there on which you left
//   friend  did your friend come along
//   things  what the rocket brought, as the backpack holds it, for whoever begins this world again
//   at      where the capsule stands (systems/kept.js); left: what of it has not been taken out yet
import { store } from './save.js';

if (!store.landed && !store.begun && Array.isArray(store.brought) && Array.isArray(store.flights) && store.flights.length) {
  const F = store.flights, last = F[F.length - 1]; store.landed = { n: F.length, from: String(last.world || ''), day: last.day || 0, friend: last.friend !== false, things: JSON.parse(JSON.stringify(store.brought)) };
}
/** How you came here, or null: this is where you have always lived. */
export const flown = () => store.landed || null;
/** Is this the first time you are here, so that the landing is still to come? */
export const arriving = () => !!store.landed && !store.begun;
