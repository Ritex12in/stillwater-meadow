// Worked out beforehand. To sculpt a figure takes a second or so, and it is nothing but arithmetic: a helper can do it while the page is about other things
// (characters/figures.js). There the same code builds the same figure, and what each of its sculptures came to is noted down, one after another. The page then builds the
// figure with that list in hand, and its sculptures are taken from it (sculpt.js). Without a list, or if it does not fit, they are worked out on the spot as ever.
const lists = new Map(), here = new Set(); // (which figure → its list, until it is built; and those that were built without one)
let notes = null, hand = null, asking = false, tell = null;

/** Build a figure, and note down what was worked out for it: `{ is, list }`. */
export function noted(build) { const mine = notes = { is: '', list: [] }; try { build(); return mine; } finally { notes = null; } }
/** Which figure this would build. (It is not built for that.) */
export function whose(build) { notes = { is: '', list: [] }; asking = true; try { build(); } catch (e) { /* (there is no figure to go on with) */ } const { is } = notes; notes = null; asking = false; return is; }
/** Lay by what a helper noted, for whoever builds that figure next: unless it was built here in the meantime, without. */
export const keep = (is, list) => { if (!here.has(is)) lists.set(is, list); };
/** `fn(is)`: this figure was built without a list. */
export const onWithout = (fn) => { tell = fn; };
export const kept = () => lists.size;
/** Build a figure (`what` it is, and its measures), with its list in hand if there is one. */
export function given(what, spec, build) {
  const is = what + ' ' + JSON.stringify(spec), list = lists.get(is); if (notes) notes.is = is; else if (!list) { here.add(is); if (tell) tell(is); } if (asking) return null; lists.delete(is);
  hand = list ? list.reverse() : null; try { return build(); } finally { hand = null; }
}
/** What `how` comes to, if the list in hand has it next. (Should something else be next, it and all after it are worked out here.) */
export function known(how) { const n = hand && hand.pop(); if (n && n[0] === how) return n[1]; hand = null; return null; }
/** Note down what something came to. `copy` gives it, a copy: whoever asked for it may change it. */
export function note(how, copy) { if (notes) notes.list.push([how, copy()]); }
