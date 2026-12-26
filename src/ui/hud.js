// The on-screen interface: toasts, action prompts, the clock label, panels and menus, and the
// quiet mode that fades the interface away while you just look around.
import { coarsePointer } from '../core/env.js';
import { runAction, moving, isAsked } from '../systems/actions.js';
import { onActivity } from '../systems/input.js';

const $ = (id) => document.getElementById(id);

// ── Toasts ─────────────────────────────────────────────────────
let toastEl = null, toastT = 0;
export function toast(msg, secs = 3.2) {
  toastEl = toastEl || $('toast');
  toastEl.textContent = coarsePointer ? String(msg).replace(/ \([A-Z]\)/g, '') : msg; // ("It is in your journal (J)": there is no J to press)
  toastEl.classList.add('show');
  toastT = secs;
}

// ── Non-fatal problems: report once, keep the world running ──
const reported = new Set();
export function reportProblem(where, err) {
  console.error(`[meadow] ${where}:`, err);
  if (reported.has(where)) return;
  reported.add(where);
  toast(`Part of the world stopped working (${where}). Everything else carries on.`, 6);
}

/** Fatal problems (no WebGL): a dismissible notice. */
export function showFatal(msg) {
  const box = $('error');
  box.querySelector('p').textContent = msg;
  box.hidden = false;
}

// ── Prompts ────────────────────────────────────────────────────
let primaryEl, moreEl, extraEl, lastKey = '', moreOpen = false, shown = [];
function chip(a) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'action' + (a.urgent && a.urgent() ? ' urgent' : '');
  b.disabled = !!(a.disabled && a.disabled());
  b.innerHTML = (coarsePointer || b.disabled ? '' : `<kbd>${a.keyLabel}</kbd> `) + escapeHtml(a.label());
  b.addEventListener('click', () => runAction(a));
  return b;
}
// One picture per kind of action, for the touch pad (24 x 24, drawn in the button's colour).
const ICON = {
  sit: '<path d="M7 4v9h9M7 13v7M16 13v7M5 13h13"/>',
  boat: '<path d="M3 15h18l-3 5H6zM12 4v9M12 5l6 6h-6"/>',
  fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3-3z"/>',
  paw: '<circle cx="7" cy="9" r="1.9"/><circle cx="12" cy="7" r="1.9"/><circle cx="17" cy="9" r="1.9"/><path d="M12 12c3 0 5 2.6 5 4.8 0 1.7-1.6 2.4-2.8 2-0.9-0.3-1.4-0.6-2.2-0.6s-1.3 0.3-2.2 0.6c-1.2 0.4-2.8-0.3-2.8-2C7 14.6 9 12 12 12z"/>',
  fish: '<path d="M3 12c3-5 9-6 13-2l5-3v10l-5-3c-4 4-10 3-13-2z"/><circle cx="8" cy="11" r="0.8"/>',
  rod: '<path d="M4 20L18 4M18 4c2 3 2 7 0 10M18 14v3a2 2 0 0 1-4 0"/>',
  bread: '<path d="M4 11a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4c0 1.3-0.8 2-2 2.4V19H6v-5.6C4.800 13 4 12.300 4 11z"/><path d="M9 11v2M12 10v3M15 11v2"/>',
  flower: '<circle cx="12" cy="9" r="2"/><path d="M12 3v4M12 11v10M7.800 6.500l2.700 1.700M16.200 6.500l-2.700 1.700M8 12.500l2.500-2M16 12.500l-2.500-2M12 17c-2-2-4-2-5-1M12 15c2-2 4-2 5-1"/>',
  cone: '<path d="M12 3l5 8H7zM12 9l6 9H6zM12 18v3"/>',
  star: '<path d="M12 3l2.600 5.600 6.100 0.700-4.500 4.200 1.200 6-5.400-3-5.400 3 1.200-6L3.300 9.300l6.100-0.700z"/>',
  stick: '<path d="M4 19L19 5M14 6l4 1M8 12l1 4"/>',
  talk: '<path d="M4 6h16v10H10l-5 4v-4H4z"/><path d="M8 10h8M8 13h5"/>',
  pair: '<circle cx="8" cy="6" r="2.300"/><circle cx="16" cy="6" r="2.300"/><path d="M5 20v-7a3 3 0 0 1 6 0M13 13a3 3 0 0 1 6 0v7M11 14h2"/>',
  smile: '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14c1 1.600 2.200 2.300 3.500 2.300s2.500-0.700 3.500-2.300M9 9.500v0.500M15 9.500v0.500"/>',
  note: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',
  hand: '<path d="M8 12V6a1.500 1.500 0 0 1 3 0v5V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8c0 4-2.500 7-6 7s-5-2-6.500-5L3 13a1.500 1.500 0 0 1 2.600-1.500L8 14"/>',
  jump: '<path d="M5.500 13L12 6.500l6.500 6.500M5.500 19.500L12 13l6.500 6.500"/>',
  wing: '<path d="M2.500 10.500C6 7 9 6 12 6s6 1 9.500 4.500L12 12.500zM12 12.500V19M8.500 19h7"/>',
  drop: '<path d="M12 3.500c3.500 4.500 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.500 5.500-10z"/>',
  meal: '<path d="M4 11.500h16a8 7.500 0 0 1-16 0zM9 20.500h6M9.500 8c0-1.500 1.500-1.700 1.500-3.200M14 8c0-1.500 1.500-1.700 1.500-3.200"/>',
  moon: '<path d="M19.500 14.500A8 8 0 1 1 10 4.500a6.500 6.500 0 0 0 9.500 10z"/>',
  lamp: '<path d="M8.500 9h7l1 9.500h-9zM10 9V7a2 2 0 0 1 4 0v2M12 12.500v3"/>',
  tool: '<path d="M4.500 20l8.500-9.500M10 5.500l8 7 2-2.300-3.200-4.700-4.300-1.300z"/>',
  axe: '<path d="M6 20.500L15.500 6M13 4.500c3-1.500 6.500 0 7 3.500-2.500-0.300-4 0.700-4.700 2.500l-4.300-2.700z"/>',
  pick: '<path d="M6 20.500L14 8M5 7.500c4-3.500 11-2.500 14 3-3-1.800-6-2.300-9-1.500"/>',
  shovel: '<path d="M12 3.500v9M9.500 3.500h5M8.500 12.500h7v3.500c0 2.500-1.700 4-3.500 5-1.800-1-3.500-2.500-3.500-5z"/>',
  sickle: '<path d="M8 20.500l2.500-6.500C6 11.500 7.500 5 14.500 3.500c-3 2.500-3.500 6.500 0 8.500 2 1.200 4.500 0.500 6-1.500-0.500 4-4.500 6.500-8.500 4.800"/>',
  eye: '<path d="M3 12c3-4.500 6-6.500 9-6.500s6 2 9 6.500c-3 4.500-6 6.500-9 6.500S6 16.500 3 12z"/><circle cx="12" cy="12" r="2.600"/>',
  stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="1.500"/>',
  rise: '<path d="M12 15.500V5M7.500 9.500L12 5l4.500 4.500M5 20h14"/>',
};
export const TOOL_ICON = { axe: ICON.axe, pick: ICON.pick, shovel: ICON.shovel, sickle: ICON.sickle };
const iconFor = (id) => ICON[
  /^(stand|emote-up|get-up|campfire-leave)$/.test(id) ? 'rise' : id === 'fetch' ? 'stick' : id === 'friend-talk' ? 'talk' : id === 'friend-walk' ? 'pair' : id === 'emote' ? 'smile' : /^dance/.test(id) ? 'note' : id === 'sit' ? 'sit' : /board|step-off/.test(id) ? 'boat' : /campfire/.test(id) ? 'fire' : /^pet/.test(id) ? 'paw' : /^feed/.test(id) ? 'fish'
    : /^fish/.test(id) ? 'rod' : /bread/.test(id) ? 'bread' : /cone/.test(id) ? 'cone' : /pick|give|bench/.test(id) ? 'flower' : /lie/.test(id) ? 'star'
      : /jump$/.test(id) ? 'jump' : /^drink/.test(id) ? 'drop' : id === 'eat' ? 'meal' : /^sleep/.test(id) ? 'moon' : /^lamp|lantern/.test(id) ? 'lamp' : /^work-/.test(id) ? 'tool' : id === 'gather-stop' ? 'stop' : /telescope|keepers|look-closer|waystone/.test(id) ? 'eye' : 'hand'];
/** Is it told in words on a touch screen? What is of use here; not what only passes the time, nor what does not go, nor what is better not touched by mistake just now (`small`: to get off while it goes). */
const told = (a) => isAsked(a.id, a.sort && a.sort()) || !(a.idle || (typeof a.light === 'function' ? a.light() : a.light) || (a.disabled && a.disabled()) || (a.small && a.small()));
let touchAt = -1e9;
/**
 * Touch screens: what can be done here, at the right thumb. In the corner, always in the same place, the jump, and beside it small round ones for what passes the
 * time; over it what is of use, each with its words, the best lowest and largest. (They were pictures alone, most of them the same hand.)
 */
function renderPad(list) {
  const pad = $('pad'), most = window.innerHeight < 480 ? 3 : 5, foot = document.createElement('div'), rows = []; foot.className = 'pad-foot';
  list = list.filter((a) => a.id === 'jump' || (!(a.quiet && a.quiet()) && a.label()));
  const button = (a, cls, words) => {
    const b = document.createElement('button'), off = !!(a.disabled && a.disabled()), word = String(a.label()).replace(/ \([A-Z]\)/g, '');
    b.type = 'button'; b.className = `pad-btn glass${cls}${words ? ' says' : ''}${a.urgent && a.urgent() ? ' urgent' : ''}${off ? ' off' : ''}`;
    if (off) b.setAttribute('aria-disabled', 'true');
    b.setAttribute('aria-label', word);
    b.innerHTML = `${words ? `<span>${escapeHtml(word)}</span>` : ''}<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${(a.icon && a.icon()) || iconFor(a.id)}</svg>`;
    // an icon alone can't say why something isn't possible yet: tapping a greyed one tells you
    const act = () => { if (off) toast(word, 3); else runAction(a); b.blur(); };
    b.addEventListener('touchstart', (e) => { touchAt = e.timeStamp; if (e.cancelable) e.preventDefault(); act(); }, { passive: false }); // (at the touch itself: a click is made only of a lone finger, and the other one may be on the stick)
    b.addEventListener('click', (e) => { if (e.timeStamp - touchAt > 1500) act(); }); // (a page that is slow to answer the touch gets the click as well, and that falls on whatever button lies there by then: one tap put the torch out again, or let go of the friend's hand)
    return b;
  };
  const jump = list.find((a) => /jump$/.test(a.id)); if (jump) foot.append(button(jump, ' jump', jump.id === 'jump' && !jump.quiet()));
  for (const a of list) if (a !== jump) { if (rows.length < most && told(a)) rows.push(button(a, rows.length ? '' : ' first', true)); else foot.append(button(a, '', false)); }
  if (foot.children.length) rows.unshift(foot);
  pad.hidden = !rows.length; pad.replaceChildren(...rows);
}
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Show the best action prominently, and beside it, smaller, a second one that is of use too; the rest sit behind a "more" chip. (What only passes the time was shown, and "Drink" hidden behind it.) */
export function renderPrompts(list) {
  const learns = document.body.classList.contains('first-keys'), key = list.map((a) => a.id + '|' + a.label() + '|' + (a.urgent && a.urgent() ? 1 : 0) + '|' + (a.disabled && a.disabled() ? 1 : 0) + (a.small && a.small() ? 's' : '')).join('§') + '|' + moreOpen + (going > 1.8) + learns;
  if (key === lastKey) return;
  lastKey = key;
  shown = list;
  if (coarsePointer) { renderPad(list); return; }
  list = list.filter((x) => !(x.quiet && x.quiet()) && !(x.idle && (going > 1.8 || learns)) && !(learns && x.disabled && x.disabled())); // (while the first keys are shown, only what is of use. A key everyone knows, Space to jump, is not prompted for; on a touch screen it is a button. A pastime is for whoever stands still: "Lie down and watch the stars" stood there all through a night's run)
  primaryEl = primaryEl || $('promptPrimary');
  moreEl = moreEl || $('promptMore');
  extraEl = extraEl || $('promptExtra');
  const second = list[1], front = second && !second.idle && !(second.disabled && second.disabled()) && window.innerWidth > 1000 ? 2 : 1;
  primaryEl.replaceChildren(...list.slice(0, front).map(chip));
  const rest = list.slice(front);
  moreEl.hidden = rest.length === 0;
  moreEl.textContent = moreOpen ? 'Less' : `+${rest.length} more`;
  moreEl.setAttribute('aria-expanded', String(moreOpen));
  extraEl.replaceChildren(...(moreOpen ? rest.map(chip) : []));
  if (!rest.length && moreOpen) moreOpen = false;
}

// ── Panels and popovers ────────────────────────────────────────
const panels = new Map();
export function togglePanel(id, force) {
  const el = $(id);
  const open = typeof force === 'boolean' ? force : el.hidden;
  if (open) panels.forEach((_, other) => { if (other !== id && $(other).dataset.exclusive) $(other).hidden = true; });
  el.hidden = !open;
  panels.get(id)?.(open);
  syncMenuButtons();
  wake();
  return open;
}
export const onPanel = (id, fn) => { const prev = panels.get(id); panels.set(id, prev ? (open) => { prev(open); fn(open); } : fn); };
function syncMenuButtons() {
  document.querySelectorAll('[data-panel]').forEach((b) => b.setAttribute('aria-expanded', String(!($(b.dataset.panel) || { hidden: true }).hidden)));
}
export const anyPanelOpen = () => [...panels.keys()].some((id) => !$(id).hidden);

// ── Quiet mode: fade the interface after a few idle seconds ────
let idle = 0, going = 0; // (going: while you are on your way, and a moment longer, the compass and the goal stay: the keys that are held down say nothing after the first moment)
const wake = () => { idle = 0; document.body.classList.remove('quiet'); };

export function initHud() {
  $('promptMore').addEventListener('click', () => { moreOpen = !moreOpen; lastKey = ''; renderPrompts(shown); });
  document.querySelectorAll('[data-panel]').forEach((b) => b.addEventListener('click', (e) => { togglePanel(b.dataset.panel); if (e.detail > 0) b.blur(); })); // (clicked with the mouse, it lets go of the keyboard: Space is to jump, not to press it again)
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => togglePanel(b.dataset.close, false)));
  $('errorClose').addEventListener('click', () => { $('error').hidden = true; });
  // (beside it is out of it; and a message that lies in the way goes at a touch)
  $('world').addEventListener('pointerdown', () => ['worldPanel', 'settingsPanel', 'menuPanel'].forEach((id) => { if (!$(id).hidden) togglePanel(id, false); }));
  $('toast').addEventListener('pointerdown', () => { toastT = Math.min(toastT, 0.01); });
  ['controls', 'journal', 'worldPanel', 'settingsPanel', 'menuPanel'].forEach((id) => { if (!panels.has(id)) panels.set(id, () => {}); });
  onActivity(wake);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') panels.forEach((_, id) => { if (!$(id).hidden && id !== 'nameDialog') togglePanel(id, false); });
  });
}

export function updateHud(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.classList.remove('show'); }
  idle += dt;
  if (idle > 7 && !anyPanelOpen()) document.body.classList.add('quiet');
  const was = going > 0; going = moving() ? 3 : Math.max(0, going - dt); if (was !== going > 0) document.body.classList.toggle('under-way', going > 0);
}

let clockEl = null, lastClock = '';
export function setClockLabel(text) {
  if (text === lastClock) return;
  lastClock = text;
  clockEl = clockEl || $('clock');
  clockEl.textContent = text;
}
