// One place for everything you can do with a key or a tap.
//
// Contextual actions (sit, pet, fish…) register here with a key, a label and an `available()`
// test. Each frame the best available action per key is chosen by `score()`, those choices become
// the on-screen prompts, and pressing the key runs the chosen one. Hotkeys that always do the
// same thing (H, J, P…) register with `bindKey`.
import { keys } from './input.js';

const actions = [];
const hotkeys = new Map();
let blocked = () => false;     // set by modal UI (dialogs, photo mode)
/** Does a panel lie over the world? Then the prompts are put away (style.css), and the keys they stand for wait: nothing is to happen unseen behind it. */
const covered = () => !!document.querySelector('.panel:not([hidden])');

/**
 * @param {{ id: string, key: string, keyLabel: string, label: () => string, available: () => any,
 *           score?: () => number, run: () => void, urgent?: () => boolean, disabled?: () => boolean,
 *           modal?: boolean, quiet?: () => boolean, idle?: boolean|(() => boolean), light?: boolean|(() => boolean), sort?: () => string }} a
 * `quiet`: the key does it, but nothing on the screen says so (Space to jump; a word on why something does not go).
 * `light`: of use, but it stands after whatever else is (a flower beside the tree you walked up to; a word with your friend, who is at your hand all day). `idle`: it only passes the time (bread for the ducks), and stands after both. `sort`: which of several things it offers just now, so that a goal can ask for that one.
 */
export function registerAction(a) { actions.push(Object.assign({ score: () => 0 }, a)); }

/** Fixed hotkey. `opts.modal` lets it work while a modal (photo mode) is open. */
export function bindKey(code, fn, opts = {}) { hotkeys.set(code, { fn, modal: !!opts.modal }); }

export function setActionBlocker(fn) { blocked = fn; }

/** What the goal at hand asks for: `fn()` gives the names of such offers ('drink', or 'gather:tree' for one sort of them), or nothing (features/goals.js). */
let asked = () => null; export const setAsked = (fn) => { asked = fn; };
/** Does the goal at hand ask for this offer? */
export const isAsked = (id, sort = '') => { const l = asked(); return !!l && (l.includes(id) || (!!sort && l.includes(id + ':' + sort))); };
/** Does it only pass the time just now? */
export const idles = (a) => (typeof a.idle === 'function' ? a.idle() : !!a.idle);
/**
 * Where an offer stands on the screen; `score` only says who gets a key that two of them want, and the order within a rank. First what cannot wait, then what
 * belongs to what you are in the middle of (seated, building: scores of 900 and more), what the goal at hand asks for, what is of use, what passes the time, and
 * last what nobody needs to be told of, and what cannot be done here.
 */
const rank = (a, s) => (a.urgent && a.urgent() ? 5 : s >= 900 ? 4 : a.disabled && a.disabled() ? 0 : a.quiet && a.quiet() ? 0.5 : isAsked(a.id, a.sort && a.sort()) ? 3 : idles(a) ? 1 : (typeof a.light === 'function' ? a.light() : a.light) ? 1.5 : 2);

let chosen = [];
/** Recompute the best action per key. Returns them ordered for display (most relevant first). */
export function evaluateActions() {
  const best = new Map();
  for (const a of actions) {
    if (blocked() && !a.modal) continue;
    let ok;
    try { ok = a.available(); } catch (e) { ok = false; }
    if (!ok) continue;
    const s = a.score();
    const cur = best.get(a.key);
    if (!cur || s > cur.s) best.set(a.key, { a, s });
  }
  for (const x of best.values()) x.r = rank(x.a, x.s);
  chosen = [...best.values()].sort((p, q) => q.r - p.r || q.s - p.s).map((x) => x.a);
  return chosen;
}

export function runAction(a) {
  if (!a || (a.disabled && a.disabled())) return;
  a.run();
}

/**
 * A press that came a moment too early, a step before the boat or the tent was in reach, or while you were still coming to a stand: it is answered if the offer comes within half a second. (The first Z or E did
 * nothing, and the second one something else.) Not the second of two quick presses on one key: that one was meant for what the first has just done. ui/hud.js asks for it, as it shows what can be done.
 * While something short has you by itself, a bite or a drink (`holdsUp.by`: features/meals.js), it waits till that is over.
 */
export const holdsUp = { by: () => false };
const LATE = 500; let early = null, ran = null;
export function answerLate(list) {
  if (!early) return; if (holdsUp.by()) early.until = Math.min(early.since + 8000, performance.now() + LATE); if (performance.now() > early.until || blocked() || covered()) { early = null; return; }
  const a = list.find((x) => x.key === early.key); if (a && !(a.quiet && a.quiet()) && !(a.disabled && a.disabled())) { ran = { key: early.key, at: performance.now() }; early = null; runAction(a); }
}

const typing = (e) => e.target && ((e.target.tagName === 'INPUT' && e.target.type !== 'range') || e.target.tagName === 'TEXTAREA');
window.addEventListener('keydown', (e) => {
  if (e.repeat || typing(e)) return;
  // Enter and Space on a focused button already click it; don't run a second action as well.
  if ((e.code === 'Enter' || e.code === 'Space') && document.activeElement && document.activeElement.tagName === 'BUTTON') return;
  const hk = hotkeys.get(e.code);
  // a hotkey can return false to let the key fall through to contextual actions
  if (hk && (!blocked() || hk.modal) && hk.fn(e) !== false) { e.preventDefault(); return; }
  if (blocked() || covered()) return;
  const a = evaluateActions().find((x) => x.key === e.code), now = performance.now(); // fresh, so a quick press never acts on a stale list
  if (a) { e.preventDefault(); early = null; ran = { key: e.code, at: now }; runAction(a); } else early = actions.some((x) => x.key === e.code) && !(ran && ran.key === e.code && now - ran.at < 1500) ? { key: e.code, since: now, until: now + LATE } : null;
});

/** True while the player is pressing movement keys or the joystick. */
export const moving = () => keys.has('f') || keys.has('b') || keys.has('l') || keys.has('r') || keys.joyMag() > 0.2;
