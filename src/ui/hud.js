// The on-screen interface: toasts, action prompts, the clock label, panels and menus, and the
// quiet mode that fades the interface away while you just look around.
import { coarsePointer } from '../core/env.js';
import { runAction, moving, isAsked, answerLate, idles } from '../systems/actions.js';
import { onActivity } from '../systems/input.js';

const $ = (id) => document.getElementById(id);

// ── Toasts ─────────────────────────────────────────────────────
let toastEl = null, toastT = 0, toastAge = 0;
/** Is there a message up that is still being read? What can wait, waits for that. */
export const toastUp = () => toastT > 0;
/** That line is no longer so: it goes, if it is the one that stands there. */
export const untoast = (msg) => { if (toastT > 0 && toastEl && toastEl.textContent === msg) toastT = Math.min(toastT, 0.01); };
export function toast(msg, secs = 3.2) {
  toastEl = toastEl || $('toast');
  toastEl.textContent = coarsePointer ? String(msg).replace(/ \([A-Z]\)/g, '') : msg; // ("It is in your travel log (J)": there is no J to press)
  toastEl.classList.add('show');
  toastT = secs; toastAge = 0;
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
  fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1 1 2 2 3-3z"/>',
  paw: '<circle cx="7" cy="9" r="1.9"/><circle cx="12" cy="7" r="1.9"/><circle cx="17" cy="9" r="1.9"/><path d="M12 12c3 0 5 2.6 5 4.8 0 1.7-1.6 2.4-2.8 2-0.9-0.3-1.4-0.6-2.2-0.6s-1.3 0.3-2.2 0.6c-1.2 0.4-2.8-0.3-2.8-2C7 14.6 9 12 12 12z"/>',
  fish: '<path d="M3 12c3-5 9-6 13-2l5-3v10l-5-3c-4 4-10 3-13-2z"/><circle cx="8" cy="11" r="0.8"/>',
  rod: '<path d="M4 20L18 4M18 4c2 3 2 7 0 10M18 14v3a2 2 0 0 1-4 0"/>',
  flower: '<circle cx="12" cy="9" r="2"/><path d="M12 3v4M12 11v10M7.800 6.500l2.700 1.700M16.200 6.500l-2.700 1.700M8 12.500l2.500-2M16 12.500l-2.500-2M12 17c-2-2-4-2-5-1M12 15c2-2 4-2 5-1"/>',
  star: '<path d="M12 3l2.600 5.600 6.100 0.700-4.500 4.200 1.200 6-5.400-3-5.400 3 1.200-6L3.300 9.300l6.100-0.700z"/>',
  stick: '<path d="M4 19L19 5M14 6l4 1M8 12l1 4"/>',
  talk: '<path d="M4 6h16v10H10l-5 4v-4H4z"/><path d="M8 10h8M8 13h5"/>',
  pair: '<circle cx="8" cy="6" r="2.300"/><circle cx="16" cy="6" r="2.300"/><path d="M5 20v-7a3 3 0 0 1 6 0M13 13a3 3 0 0 1 6 0v7M11 14h2"/>',
  hand: '<path d="M8 12V6a1.500 1.500 0 0 1 3 0v5V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8c0 4-2.500 7-6 7s-5-2-6.500-5L3 13a1.500 1.500 0 0 1 2.600-1.500L8 14"/>',
  jump: '<path d="M5.500 13L12 6.500l6.500 6.500M5.500 19.500L12 13l6.500 6.500"/>',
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
  tent: '<path d="M12 4.500L3.500 19.500h17zM12 4.500V11M9 19.500l3-6 3 6"/>',
};
export const TOOL_ICON = { axe: ICON.axe, pick: ICON.pick, shovel: ICON.shovel, sickle: ICON.sickle };
const iconFor = (id) => ICON[
  /^(stand|get-up|campfire-leave)$/.test(id) ? 'rise' : id === 'fetch' ? 'stick' : id === 'friend-talk' ? 'talk' : id === 'friend-walk' ? 'pair' : id === 'sit' ? 'sit' : /campfire/.test(id) ? 'fire' : /^pet/.test(id) ? 'paw' : /^feed/.test(id) ? 'fish'
    : /^fish/.test(id) ? 'rod' : /pick/.test(id) ? 'flower' : /lie/.test(id) ? 'star'
      : /jump$/.test(id) ? 'jump' : /^drink/.test(id) ? 'drop' : id === 'eat' ? 'meal' : /^(sleep|rest)/.test(id) ? 'moon' : id === 'camp-here' ? 'tent' : /^lamp|lantern/.test(id) ? 'lamp' : /^work-/.test(id) ? 'tool' : id === 'gather-stop' ? 'stop' : /telescope|keepers|look-closer|^stone-/.test(id) ? 'eye' : 'hand'];
/** Is it told in words on a touch screen? What is of use here; not what only passes the time, nor what does not go, nor what is better not touched by mistake just now (`small`: to get off while it goes). */
const told = (a) => isAsked(a.id, a.sort && a.sort()) || !(idles(a) || (typeof a.light === 'function' ? a.light() : a.light) || (a.disabled && a.disabled()) || (a.small && a.small()));
/** What a place is there for: the water, a bed or the tent, a hold, a tank, a station, a machine. Such an offer is always to be seen, however many others there are. ("Fill the flask" at the lake, "Sleep till morning" at the tent and "Open its hold" at the boat stood behind "+1 more".) */
const OF_PLACE = new Set(['drink', 'sleep', 'sleep-tent', 'camp-here', 'ride-on', 'ride-hold', 'ride-fill', 'work-use', 'work-fetch', 'campfire-cook']);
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

/** Show the best action prominently, and beside it, smaller, up to two more that are of use too; the rest sit behind a "more" chip: but never a single one, which takes no more room than the words "+1 more" (they hid "Fill the flask", and "Pitch camp"). */
export function renderPrompts(list) {
  answerLate(list);
  const learns = document.body.classList.contains('first-keys'), key = list.map((a) => a.id + '|' + a.label() + '|' + (a.urgent && a.urgent() ? 1 : 0) + '|' + (a.disabled && a.disabled() ? 1 : 0) + (a.small && a.small() ? 's' : '')).join('§') + '|' + moreOpen + (going > 1.8) + learns;
  if (key === lastKey) return;
  lastKey = key;
  shown = list;
  if (coarsePointer) { renderPad(list); return; }
  list = list.filter((x) => !(x.quiet && x.quiet()) && !(idles(x) && (going > 1.8 || learns)) && !(learns && x.disabled && x.disabled())); // (while the first keys are shown, only what is of use. A key everyone knows, Space to jump, is not prompted for; on a touch screen it is a button. A pastime is for whoever stands still: "Lie down and watch the stars" stood there all through a night's run)
  primaryEl = primaryEl || $('promptPrimary');
  moreEl = moreEl || $('promptMore');
  extraEl = extraEl || $('promptExtra');
  const off = (x) => !!(x.disabled && x.disabled()), wide = window.innerWidth > 1000, [, second, third] = list; let front = 1; if (wide && second && !idles(second) && !off(second)) front = third && !idles(third) && !off(third) && !(typeof third.light === 'function' ? third.light() : third.light) ? 3 : 2;
  const here = list.slice(front).filter((x) => OF_PLACE.has(x.id) && !off(x)); if (here.length) { list = [...list.slice(0, front), ...here, ...list.slice(front).filter((x) => !here.includes(x))]; front += here.length; }
  if (list.length === front + 1) front++;
  primaryEl.replaceChildren(...list.slice(0, front).map(chip));
  const rest = list.slice(front);
  moreEl.hidden = rest.length === 0;
  moreEl.textContent = moreOpen ? 'Less' : `+${rest.length} more`;
  moreEl.setAttribute('aria-expanded', String(moreOpen));
  extraEl.replaceChildren(...(moreOpen ? rest.map(chip) : []));
  if (!rest.length && moreOpen) moreOpen = false;
  document.body.style.setProperty('--prompts', list.length ? primaryEl.closest('.prompts').offsetHeight + 'px' : '0px'); // (what stands over them goes higher when they take two lines)
}

// ── Panels ────────────────────────────────────────
const panels = new Map();
export function togglePanel(id, force) {
  const el = $(id);
  const open = typeof force === 'boolean' ? force : el.hidden;
  if (open) panels.forEach((_, other) => { if (other !== id && $(other).dataset.exclusive) $(other).hidden = true; });
  const was = el.hidden; el.hidden = !open; if (open && was && toastAge > 0.8) toastT = Math.min(toastT, 0.01); // (a line that was being said belongs to the world behind the page: it lay across the title)
  panels.get(id)?.(open); if (open && was) el.scrollTop = 0; // (from its top: it opened where it had been read to)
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
let idle = 0, going = 0, underWayShown = false; // (going: while you are on your way, and a moment longer, the compass and the goal stay: the keys that are held down say nothing after the first moment)
const wake = () => { idle = 0; document.body.classList.remove('quiet'); };
let riding = 0;
/** You are carried along, by a machine or the wind (machines/dial.js says so each frame): then you are on your way, though you hold no key, and the compass stays. */
export const underWay = () => { riding = 0.6; };

// ── Kept apart ─────────────────────────────────────────────────
// The marker over the place you are going to (features/waypoints.js) goes where that place is in the picture: over the hint, the dial, the messages. It steps aside for whatever is to be read there, and back again.
const TO_READ = '.dial, .dial-note, .hint:not(.gone), #promptPrimary > *, #promptExtra > *, .more, .lock-tip, .goal, #clock, .needs.any, .compass, .toolbar, .zoom, .pad-btn, .toast.show, .bubble', APART = 8;
const aside = { x: 0, y: 0, t: 0, w: 0, h: 0, boxes: [] };
function keepApart(dt) {
  const el = $('trackMark'); if (!el || el.hidden) { aside.t = 0; return; } const at = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform); if (!at) return;
  if ((aside.t -= dt) <= 0) {
    aside.t = 0.2; aside.w = el.offsetWidth / 2 + 10 + APART; aside.h = el.offsetHeight / 2 + 4 + APART; // (the dark ground of the name is wider than the name: style.css)
    aside.boxes = [...document.querySelectorAll(TO_READ)].map((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e.closest('.auto-hide') || e).opacity > 0.1 ? r : null; }).filter(Boolean);
  }
  const { w, h, boxes } = aside, W = window.innerWidth, H = window.innerHeight, x0 = +at[1], y0 = +at[2]; let x = Math.max(Math.min(x0, W - w), w), y = y0; // (nor half off the glass of a telephone)
  for (let n = 0; n < 6; n++) {
    const b = boxes.find((r) => r.left < x + w && r.right > x - w && r.top < y + h && r.bottom > y - h); if (!b) break;
    const ways = [[x, b.top - h - 0.5], [x, b.bottom + h + 0.5], [b.left - w - 0.5, y], [b.right + w + 0.5, y]].map(([p, q]) => ({ p, q, far: Math.abs(p - x0) + Math.abs(q - y0) + (p < w || p > W - w || q < h || q > H - h ? 1e4 : 0) + (boxes.some((r) => r !== b && r.left < p + w && r.right > p - w && r.top < q + h && r.bottom > q - h) ? 300 : 0) })).sort((p, q) => p.far - q.far); x = ways[0].p; y = ways[0].q;
  }
  const k = 1 - Math.exp(-dt * 12); aside.x += (x - x0 - aside.x) * k; aside.y += (y - y0 - aside.y) * k; const put = Math.abs(aside.x) + Math.abs(aside.y) < 0.5 ? '' : `calc(-50% + ${aside.x.toFixed(1)}px) calc(-50% + ${aside.y.toFixed(1)}px)`; if (el.style.translate !== put) el.style.translate = put;
}

export function initHud() {
  $('promptMore').addEventListener('click', () => { moreOpen = !moreOpen; lastKey = ''; renderPrompts(shown); });
  document.querySelectorAll('[data-panel]').forEach((b) => b.addEventListener('click', (e) => { togglePanel(b.dataset.panel); if (e.detail > 0) b.blur(); })); // (clicked with the mouse, it lets go of the keyboard: Space is to jump, not to press it again)
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => togglePanel(b.dataset.close, false)));
  $('errorClose').addEventListener('click', () => { $('error').hidden = true; });
  // (a message that lies in the way goes at a touch)
  $('toast').addEventListener('pointerdown', () => { toastT = Math.min(toastT, 0.01); });
  ['controls', 'journal', 'menuPanel'].forEach((id) => { if (!panels.has(id)) panels.set(id, () => {}); });
  onActivity(wake);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') panels.forEach((_, id) => { if (!$(id).hidden && id !== 'nameDialog') togglePanel(id, false); });
  });
}

export function updateHud(dt) {
  if (toastT > 0) { toastAge += dt; toastT -= dt; if (toastT <= 0) toastEl.classList.remove('show'); }
  idle += dt;
  if (idle > 7 && !anyPanelOpen()) document.body.classList.add('quiet');
  const was = going > 0 || riding > 0; riding = Math.max(0, riding - dt); going = moving() ? 3 : Math.max(0, going - dt); const is = going > 0 || riding > 0; if (was !== is || is !== underWayShown) document.body.classList.toggle('under-way', underWayShown = is);
  keepApart(dt);
}

let clockEl = null, lastClock = '';
export function setClockLabel(text) {
  if (text === lastClock) return;
  lastClock = text;
  clockEl = clockEl || $('clock'); const at = text.indexOf(' · '), day = document.createElement('b'), dot = document.createElement('i'), rest = document.createElement('span'); // (the day large, and under it what is left of the line)
  day.textContent = at < 0 ? text : text.slice(0, at); dot.textContent = at < 0 ? '' : ' · '; rest.textContent = at < 0 ? '' : text.slice(at + 3); clockEl.replaceChildren(day, dot, rest);
}
