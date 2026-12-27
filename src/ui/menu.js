// The menu: one screen for everything there is to open. The ☰ button opens it, and so does Esc when nothing else is open and the
// pointer is free (the first Esc frees the pointer: that one is the browser's). Settings and "This world" are pages of it, beside
// the list; the rest are screens of their own, and their letter keys open them without it.
//
// While it is open the days stand still (systems/clock.js), and with them what goes by them: hunger, fires, the stations' work.
// The world behind it goes on. On a machine that moves the days go on too: it carries you all the while, and a way that takes no time
// would be a gift. In one that stands they stand, as on foot (`parked`).
// The map, the log, the backpack and the page of the keys are to be read in peace as well: the days stand while one of them is open and
// you stay where you are. What lies beside the view, a station's page or a chest's, is work, and work takes its time.
import './menu.css';
import { activity } from '../systems/activity.js';
import { evaluateActions, moving } from '../systems/actions.js';
import { ride } from '../systems/ride.js';
import { placing } from '../systems/build.js';
import { clockStandsWhile, dayNow, daysLeft, daysGone, DAYS } from '../systems/clock.js';
import { noRock } from '../systems/doom.js';
import { worldSeedText } from '../systems/save.js';
import { goalNow } from '../features/goals.js';
import { togglePanel, onPanel, anyPanelOpen } from './hud.js';
import { telescopeOpen } from './telescope.js';

const $ = (id) => document.getElementById(id);
const PAGES = { settings: 'menuSettings', world: 'menuWorld' };
/** The keys that open or do the same thing everywhere: they go through the open menu. All others are the menu's alone, so that nobody walks or picks flowers behind it. */
const THROUGH = new Set(['Escape', 'Tab', 'KeyO', 'KeyN', 'KeyM', 'KeyI', 'KeyJ', 'KeyP', 'KeyH', 'KeyU']);
/** The screens you read standing (or sitting, or lying) still. */
const READ = ['mapPanel', 'journal', 'backpack', 'controls'], STILL = ['free', 'sit', 'lie', 'pet'];
/** Do you sit in a machine that stands? Not up in the air, nor under sail. */
const parked = () => ride.on && !ride.air && Math.abs(ride.v) < 0.3 && !(ride.kind.onBy && ride.up);
const reading = () => (STILL.includes(activity.current) || (activity.is('ride') && parked())) && !moving() && READ.some((id) => !$(id).hidden);
/** Does the open menu stop the days? */
const pauses = () => menuOpen() && !activity.within('rest') && !activity.within('launch') && (!activity.within('ride') || parked());
let box, page = '', freed = -1e9, may = false;

/** Is it to be seen? (Asked of the page itself: whatever put it away, it is away.) */
export const menuOpen = () => !!box && !box.hidden && !document.body.classList.contains('photo-mode');

/** The planet in the middle of its ring, as in the opening's 80: lit from the upper left. */
const GLOBE = '<defs><radialGradient id="gmSea" cx=".34" cy=".3" r=".78"><stop offset="0" stop-color="#6fb4ee"/><stop offset=".5" stop-color="#2f6db4"/><stop offset="1" stop-color="#0c1c3c"/></radialGradient><radialGradient id="gmShade" cx=".32" cy=".28" r=".8"><stop offset=".45" stop-color="#05060b" stop-opacity="0"/><stop offset="1" stop-color="#05060b" stop-opacity=".82"/></radialGradient><clipPath id="gmDisc"><circle r="56"/></clipPath></defs><circle r="56" fill="url(#gmSea)"/><g clip-path="url(#gmDisc)"><path d="M-52-24C-40-46-14-52 2-44S14-24 4-16-8 2-20 6-30 24-40 14-58-6-52-24z" fill="#7fae5a"/><path d="M10 10C22 0 42 2 48 14S40 44 26 48 8 40 8 28 2 18 10 10z" fill="#c9a860"/><path d="M20-46C32-46 46-36 50-24S38-14 30-20 10-44 20-46z" fill="#6f9c55"/><path d="M-34 50C-20 40 6 44 16 52S-10 64-34 50z" fill="#eef2f4"/></g><circle r="56.5" fill="url(#gmShade)"/>';
/** The 80 days as a ring: those gone are faint, today is long and bright, and at the end of it stands the asteroid. Without one it is the ring of the year. */
function ring(day) {
  const calm = noRock(), at = calm ? (day - 1) % DAYS : day - 1; let s = '';
  for (let k = 0; k < DAYS; k++) s += `<path class="${k < at ? 'gone' : k === at ? 'now' : 'left'}" d="M0 ${k === at ? -99 : -93}V${k === at ? -74 : -82}" transform="rotate(${((k + 0.5) * 360 / DAYS).toFixed(2)})"/>`;
  $('gmRing').innerHTML = `${s}${calm ? '' : '<circle class="rock" cx="0" cy="-92" r="6"/>'}${GLOBE}`;
}
function fill() {
  const day = dayNow(), left = daysLeft(), goal = goalNow(); ring(day);
  $('gmDay').textContent = `Day ${day}`; $('gmLeft').textContent = noRock() ? 'No asteroid: the days go on' : left <= 1 ? 'The last day' : `${left} days left`;
  $('gmWorld').textContent = `World ${worldSeedText}`; $('gmGoal').textContent = goal ? goal.says : '';
}
/** Turn to a page of it ('settings', 'world'), or to the list alone (''). */
function turnTo(p, focus) {
  page = PAGES[p] ? p : ''; for (const k in PAGES) $(PAGES[k]).hidden = k !== page; box.classList.toggle('paged', !!page);
  box.querySelectorAll('.gm-list [data-page]').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.page === page)));
  document.querySelectorAll('[data-menu]').forEach((b) => b.setAttribute('aria-expanded', String(menuOpen() && b.dataset.menu === page)));
  if (page) $(PAGES[page]).scrollTop = 0; if (focus) (page ? $(PAGES[page]).querySelector('button:not([hidden], .gm-back), input') : box.querySelector('.gm-on')).focus({ preventScroll: true });
}
/** Open it, at a page if one is named. */
export function openMenu(p = '') {
  if (document.pointerLockElement) document.exitPointerLock();
  if (box.hidden) togglePanel('menuPanel', true); turnTo(p, true);
}

/** Is there nothing that Esc is for just now? */
function idle() {
  if (document.pointerLockElement || performance.now() - freed < 350 || anyPanelOpen()) return false; // (the Esc that freed the pointer, or left the full screen, has done its work)
  if (['dialog', 'photo', 'rest', 'launch', 'journey'].some((a) => activity.within(a)) || document.querySelector('.dialog:not([hidden]), #cmd:not([hidden]), #opening:not([hidden]), #rotate:not([hidden])')) return false;
  const c = document.body.classList; if (['arriving', 'journeying', 'ending-now', 'photo-mode'].some((k) => c.contains(k))) return false;
  return !placing() && !evaluateActions().some((a) => a.key === 'Escape'); // (setting something down: Esc lets it be, though on a touch screen it is not offered as a key)
}
/** The arrows go from entry to entry, up and down. */
function step(by) {
  const at = document.activeElement, inPage = page && $(PAGES[page]).contains(at), list = [...(inPage ? $(PAGES[page]) : $('gmList')).querySelectorAll('button, input, select')].filter((b) => !b.disabled && b.offsetParent), k = list.indexOf(at);
  if (list.length) list[k < 0 ? 0 : (k + by + list.length) % list.length].focus();
}

export function initMenu() {
  box = $('menuPanel'); clockStandsWhile(() => pauses() || reading() || telescopeOpen());
  onPanel('menuPanel', (on) => { if (on) fill(); });
  new MutationObserver(() => { if (box.hidden) turnTo(''); }).observe(box, { attributes: true, attributeFilter: ['hidden'] }); // (another screen that takes its place hides it without a word)
  document.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', () => { openMenu(b.dataset.menu); }));
  box.querySelectorAll('[data-page]').forEach((b) => b.addEventListener('click', () => turnTo(b.dataset.page === page ? '' : b.dataset.page, b.classList.contains('gm-back'))));
  box.addEventListener('click', (e) => { if (e.target === box && !page) togglePanel('menuPanel', false); }); // (beside it is out of it)
  for (const ev of ['pointerlockchange', 'fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (!document.pointerLockElement && !document.fullscreenElement) freed = performance.now(); });
  // Whether Esc is free is asked before anybody has answered it, and acted on after all have had their turn.
  window.addEventListener('keydown', (e) => {
    may = e.code === 'Escape' && !e.repeat && idle(); if (!menuOpen()) return;
    const t = e.target, field = t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName); if (field && !box.contains(t)) return;
    if (!field && !e.repeat && THROUGH.has(e.code)) return; if (field && (e.code === 'Escape' || e.code === 'Tab')) return;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.code === 'ArrowDown' || e.code === 'ArrowUp') && !(field && t.tagName === 'SELECT')) { e.preventDefault(); step(e.code === 'ArrowDown' ? 1 : -1); }
    e.stopPropagation();
  }, true);
  window.addEventListener('keydown', (e) => { if (e.code !== 'Escape' || !may) return; may = false; if (!e.defaultPrevented) openMenu(); });
}
/** For tests. */
export const menuView = () => ({ open: menuOpen(), page, stands: pauses() || reading(), days: daysGone() });
