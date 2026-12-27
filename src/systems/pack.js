// The backpack's contents: SLOTS slots, each empty or holding one item, and after them the BELT more of
// your belt. What you carry lives here and nowhere else (goods, tools, the rod, fish, seeds),
// kept in the save as `store.pack`, for the world you are in (a new world begins with an empty one).
//
// On the belt hangs gear (kinds marked `gear`: tools, the tent, lanterns, the rod, the flask), as long as
// there is a place on it, and nothing else ever does. (On the second day eight of the 24 places were gear, and the
// backpack was full.) How much room there is, is asked of the SLOTS alone.
//
// An item is `{ uid, type, key, n, list }`: its kind (`type`, from the table of kinds below), what
// sets it apart from others of its kind (`key`: a flower's kind, a fish's species), how many
// (`n`), and, for things that differ one from another, one entry each (`list`: a flower's colour,
// a fish's length). Items of one type and key stack up to that type's `max`.
//
// Items keep their slot; nothing moves on its own. One item may be held in the hand (`store.hand`,
// its uid). Everything that changes the pack calls the listeners, so the grid, the HUD and the
// figure's hand follow.
import { store, saveSoon } from './save.js';

export const SLOTS = 24, BELT = 8;
const kinds = new Map();
/**
 * A kind of thing that can be carried: `{ name, max, holdable, gear, icon }`. `name` and `icon` may be
 * functions of the item (an icon is an SVG string), and so may `holdable`; `gear`: it hangs on the belt. Features add their own kinds.
 */
export function itemKind(type, def) { kinds.set(type, Object.assign({ name: type, max: 1, holdable: false, icon: null }, def)); if (def.gear) hang(type); }
export const kindOf = (type) => kinds.get(type) || { name: type, max: 1, holdable: false, icon: null };

const slots = () => {
  if (!Array.isArray(store.pack) || store.pack.length !== SLOTS + BELT) {
    const old = Array.isArray(store.pack) ? store.pack : [];
    store.pack = Array.from({ length: SLOTS + BELT }, (_, i) => old[i] || null);
  }
  return store.pack;
};
const isGear = (type) => !!kindOf(type).gear;
/** Gear of this kind that lies among the goods goes onto the belt, as far as there are places (as the game begins: a save from before there was a belt). */
function hang(type) { const s = slots(); for (let i = 0; i < SLOTS; i++) { const at = s.indexOf(null, SLOTS); if (at < 0) return; if (s[i] && s[i].type === type) { s[at] = s[i]; s[i] = null; } } }
/** The next empty place for a thing of this kind, or -1: gear on the belt first and then among the goods, all else only among the goods. */
function placeFor(s, type) { const on = isGear(type) ? s.indexOf(null, SLOTS) : -1; if (on >= 0) return on; const at = s.indexOf(null); return at < SLOTS ? at : -1; }
/** How many of the places for goods are empty (the belt's do not count). */
export const freePlaces = () => slots().reduce((n, it, i) => n + (!it && i < SLOTS ? 1 : 0), 0);
const listeners = [];
/** Call `fn` whenever the pack or the hand changes. */
export const onPack = (fn) => listeners.push(fn);
/** What lies in it is another than it was, though nothing came or went (a drink out of the flask). */
export const changed = () => { saveSoon(); for (const fn of listeners) { try { fn(); } catch (e) { console.error('pack', e); } } };
const newUid = () => (store.packUid = (store.packUid || 0) + 1);

/** The slots, as they are (null for an empty one), the belt's after the first SLOTS. Read only: change them through the functions here. */
export const packSlots = () => slots();
/** How many of a type (and key, if given) you have. */
export function count(type, key) {
  let n = 0;
  for (const it of slots()) if (it && it.type === type && (key === undefined || it.key === key)) n += it.n;
  return n;
}
export const has = (type, key) => count(type, key) > 0;
/** Every unit of a type, one entry each (a fish's length, a flower's colour), with its key. */
export function units(type) {
  const out = [];
  for (const it of slots()) if (it && it.type === type) for (let i = 0; i < it.n; i++) out.push({ key: it.key, unit: it.list ? it.list[i] : null });
  return out;
}
/** Would one more of this fit (on a stack of its own kind, or in an empty slot)? */
export function roomFor(type, key) {
  const max = kindOf(type).max, s = slots();
  return placeFor(s, type) >= 0 || (max > 1 && s.some((it) => it && it.type === type && it.key === key && it.n < max));
}
/** Put one in (with its own entry `unit`, if it has one). Returns false, changing nothing, if there is no room. */
export function add(type, key = null, unit = undefined) {
  const max = kindOf(type).max, s = slots();
  let it = max > 1 ? s.find((q) => q && q.type === type && q.key === key && q.n < max) : null;
  if (!it) {
    const at = placeFor(s, type);
    if (at < 0) return false;
    it = s[at] = { uid: newUid(), type, key, n: 0 };
  }
  it.n++;
  if (unit !== undefined) (it.list || (it.list = [])).push(unit);
  changed();
  return true;
}
/** How many more of these there is room for. */
export function roomLeft(type, key = null) {
  const max = kindOf(type).max, on = isGear(type); let n = 0;
  slots().forEach((it, i) => { n += !it ? (on || i < SLOTS ? max : 0) : max > 1 && it.type === type && it.key === key ? Math.max(0, max - it.n) : 0; });
  return n;
}
/** Put in `n` of what has no entry of its own (materials: systems/items.js), on stacks first. Returns how many there was room for. */
export function addMany(type, key = null, n = 1) {
  const max = kindOf(type).max, s = slots(); let left = n;
  if (max > 1) for (const it of s) if (it && left > 0 && it.type === type && it.key === key) { const k = Math.max(0, Math.min(left, max - it.n)); it.n += k; left -= k; }
  for (let at = 0; left > 0 && (at = placeFor(s, type)) >= 0;) { const k = Math.min(left, max); s[at] = { uid: newUid(), type, key, n: k }; left -= k; }
  if (left < n) changed();
  return n - left;
}
/** Put in what a slot held (`[type, key, n, list]`; list: what sets each of them apart). What finds no room comes back, in the same form; null if all of it did. */
export function putIn([type, key, n, list]) { let k = 0; if (list) while (k < n && add(type, key, list[k])) k++; else k = addMany(type, key, n); return k < n ? [type, key, n - k, ...(list ? [list.slice(k)] : [])] : null; }
/** Take `n` of them out, from the last stacks first. Returns how many there were. */
export function takeMany(type, key, n = 1) {
  const s = slots(); let left = n;
  for (let i = s.length - 1; i >= 0 && left > 0; i--) { const it = s[i]; if (!it || it.type !== type || it.key !== key) continue; const k = Math.min(left, it.n); it.n -= k; left -= k; if (it.n <= 0) { s[i] = null; if (store.hand === it.uid) store.hand = null; } }
  if (left < n) changed();
  return n - left;
}
/** Put in a whole item that does not stack (a tool): `{ type, key, list }`. Returns it, or null if there is no room. */
export function addItem(item) {
  const s = slots(), at = placeFor(s, item.type);
  if (at < 0) return null;
  const it = s[at] = Object.assign({ uid: newUid(), key: null, n: 1 }, item);
  changed();
  return it;
}
/**
 * Take one out: of this type, and this key if given (else from the last stack of the type). With
 * `pick(units)` choose which entry of that stack (an index). Returns `{ key, unit }`, or null.
 */
export function take(type, key, pick) {
  const s = slots();
  let at = -1;
  for (let i = s.length - 1; i >= 0; i--) if (s[i] && s[i].type === type && (key === undefined || key === null || s[i].key === key)) { at = i; break; }
  if (at < 0) return null;
  const it = s[at], k = it.list ? Math.max(0, Math.min(it.n - 1, pick ? pick(it.list) : it.n - 1)) : 0;
  const unit = it.list ? it.list.splice(k, 1)[0] : null;
  it.n--;
  if (it.n <= 0) { s[at] = null; if (store.hand === it.uid) store.hand = null; }
  changed();
  return { key: it.key, unit };
}
/** Take a whole item out by its uid. Returns it, or null. */
export function removeItem(uid) {
  const s = slots(), at = s.findIndex((q) => q && q.uid === uid);
  if (at < 0) return null;
  const it = s[at];
  s[at] = null;
  if (store.hand === uid) store.hand = null;
  changed();
  return it;
}
/** Take every one of a type (and key) out. Returns how many. */
export function takeAll(type, key) {
  const s = slots();
  let n = 0;
  s.forEach((it, i) => { if (it && it.type === type && (key === undefined || it.key === key)) { n += it.n; s[i] = null; if (store.hand === it.uid) store.hand = null; } });
  if (n) changed();
  return n;
}
/** Swap the contents of two slots (the grid lets you rearrange). False, with nothing moved, if what is no gear would come to hang on the belt. */
export function swap(a, b) {
  const s = slots(), may = (it, at) => !it || at < SLOTS || isGear(it.type);
  if (a === b || !(a >= 0 && b >= 0 && a < s.length && b < s.length)) return true;
  if (!may(s[a], b) || !may(s[b], a)) return false;
  [s[a], s[b]] = [s[b], s[a]];
  changed(); return true;
}

/** Tidy the slots: stacks of one kind are filled up, all are put in the order of `by(item)` (a text or a number), the empty slots last; gear goes onto the belt. */
export function tidy(by) {
  const all = slots().filter(Boolean).sort((a, b) => { const p = by(a), q = by(b); return p < q ? -1 : p > q ? 1 : b.n - a.n; }), out = [];
  for (const it of all) {
    const max = kindOf(it.type).max;
    for (const into of max > 1 ? out : []) if (it.n && into.type === it.type && into.key === it.key && into.n < max) { const k = Math.min(it.n, max - into.n); into.n += k; it.n -= k; if (it.list) (into.list || (into.list = [])).push(...it.list.splice(0, k)); if (!it.n && store.hand === it.uid) store.hand = into.uid; }
    if (it.n) out.push(it);
  }
  const belt = out.filter((it) => isGear(it.type)).slice(0, BELT), rest = out.filter((it) => !belt.includes(it));
  store.pack = Array.from({ length: SLOTS + BELT }, (_, i) => (i < SLOTS ? rest[i] : belt[i - SLOTS]) || null);
  changed();
}

/** The item in your hand, or null. */
export function held() {
  if (!store.hand) return null;
  return slots().find((it) => it && it.uid === store.hand) || null;
}
/** Can this item be held in the hand? */
export const canHold = (it) => { const h = kindOf(it.type).holdable; return typeof h === 'function' ? !!h(it) : !!h; };
/** Hold an item (by uid), or nothing (null). Only things that can be held. */
export function hold(uid) {
  const it = uid ? slots().find((q) => q && q.uid === uid) : null;
  store.hand = it && canHold(it) ? it.uid : null;
  changed();
}
/** For tests: the slots as plain data. */
export const packView = () => slots().map((it) => (it ? { slot: slots().indexOf(it), uid: it.uid, type: it.type, key: it.key, n: it.n, list: it.list ? it.list.slice() : undefined, held: store.hand === it.uid } : null));
