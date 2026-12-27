// Once round the world. The planet is a ball: whoever goes on and on comes home from the other side, and the game notices it. You have been round when you come back to the lake where you live
//  - over every meridian, going one way, as the voyages of old were counted (near a pole nothing is counted: there a few steps take you past all of them), or
//  - straight on across the far half of the planet: out on one side of it, home on the other.
// The hour goes by the longitude, so whoever goes round eastward meets the sun once more than those at home, and westward once less: the end of the old novel, and here it is simply so.
//
// Kept with the world (`store.round`): `turn` (degrees gone east since you were last at home, less those gone west), `out` (which way you left the near half of the planet by, a compass bearing at home),
// `over` ([out by, home by], once you have come across the far half), `safe` (those three as they stood where you could last have got off, or where the machine came down when you left the game in the air: there you begin again, systems/ride.js), `left` (when you were last at home, in days) and `done` ([{ way, from, to, days, on }], the voyages).
import { hooks } from '../core/state.js';
import { ROUND, latLon, wayFrom, bearingOf } from '../core/fold.js';
import { HOME } from '../core/shape.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { daysGone, dayAt } from '../systems/clock.js';
import { ride, onSailed, onComeDown } from '../systems/ride.js';
import { store, saveSoon } from '../systems/save.js';
import { onPanel, toast } from '../ui/hud.js';
import { showCard } from './discovery.js';
import { friend, friendNear, saidWith } from './friend.js';
import { soon } from './omens.js';
import { bell } from './rocketsound.js';
import { once } from './waytalk.js';

/** Nearer a pole than this latitude nothing is counted; how far off the near half of the planet ends (m); and what is home (m). */
const CAP = 66, HALF = ROUND / 4, NEAR = 900;
const mine = () => { const R = store.round && typeof store.round === 'object' ? store.round : (store.round = {}); if (!Array.isArray(R.done)) R.done = []; return R; };
const turned = (a) => a - 360 * Math.round(a / 360), WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], word = (a) => WAYS[Math.round(a / 45) % 8];
const TIMES = ['', 'Once', 'Twice', 'Three times', 'Four times', 'Five times'], times = (n) => TIMES[n] || `${n} times`;
const some = (n, what) => (n === 1 ? `${what === 'hour' ? 'an' : 'a'} ${what}` : `${n} ${what}s`), took = (d) => (d < 1 ? some(Math.max(1, Math.round(d * 24)), 'hour') : some(Math.round(d), 'day'));
const course = (v) => (v.way === 'over' ? `out to the ${v.from}, home from the ${v.to}` : `${v.way}ward`), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const LAKE = 'That is our lake! We left it behind us, and now it lies before us.', STRAIGHT = 'We only ever went straight on. So it really is round.';
const FASTER = 'We were faster than the sun. I saw it go backwards!', AGAIN = 'We had evening, and night, and morning. And here it is still the same day.';
saidWith('wow', [LAKE, STRAIGHT, FASTER]); saidWith('think', AGAIN);
/** What there is to say of the sun: `n` mornings have come at home meanwhile. Eastward you had one more, westward one less. */
function ofTheSun(way, n) {
  if (way === 'over') return [STRAIGHT, 'wow', '']; const east = way === 'east';
  if (n < (east ? 1 : 2)) return east ? [AGAIN, 'think', ''] : [FASTER, 'wow', ''];
  const mornings = (k) => (k === 1 ? 'one morning' : `${k} mornings`), you = n + (east ? 1 : -1);
  return [`I counted ${mornings(you)} on the way, and here they had ${n}. ${east ? 'We met the sun once more than the lake did.' : 'We ran before the sun, and it caught us once less.'}`, 'think', `You had ${mornings(you)} on the way, and here there were ${n}: ${east ? 'going east you meet the sun once more' : 'going west you run before the sun'}.`];
}
/** You are home again, from the other side. */
function home(R, way) {
  const now = daysGone(), v = { way, from: R.over ? word(R.over[0]) : '', to: R.over ? word(R.over[1]) : '', days: +Math.max(0, now - R.left).toFixed(3), on: dayAt(now) }, n = dayAt(now) - dayAt(R.left);
  R.done.push(v); saveSoon();
  soon(0.4, () => { showCard(`${times(R.done.length)} round the world`, `${cap(course(v))}, in ${took(v.days)}`, true); bell([523.25, 659.25, 783.99, 1046.5], 0.13); });
  const [says, face, plain] = ofTheSun(way, n), withYou = () => !!friend && (ride.on ? ride.friend : friendNear(12)), told = way === 'over' ? 'round:over' : `round:${way}${n < (way === 'east' ? 1 : 2) ? ':fast' : ''}`;
  soon(6, () => { if (withYou()) { if (once('round')) friend.say(LAKE, 6, 'wow'); } else if (plain) toast(plain, 7); });
  soon(13, () => { if (withYou() && once(told)) friend.say(says, 8, face); });
}
let last = null, t = 0;
/** How far apart two places are, in degrees of the way round. */
const apart = (a, b) => { const r = Math.PI / 180; return Math.acos(Math.max(-1, Math.min(1, Math.sin(a.lat * r) * Math.sin(b.lat * r) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.cos((a.lon - b.lon) * r)))) / r; };
/** `byShip`: a long way on the water in one step, a night under sail. */
function look(byShip = false) {
  const { lat, lon } = latLon(player.x, player.z), w = wayFrom(HOME.x, HOME.z, player.x, player.z), R = mine(), was = last; last = { lat, lon };
  if (!Number.isFinite(R.turn) || !Number.isFinite(R.left)) Object.assign(R, { turn: lon, out: null, over: null, left: daysGone() });
  else if (was && !byShip && apart(was, last) > 25) Object.assign(R, { turn: lon, out: null, over: null }); // (so far in a second is no journey: you fainted on the far side and woke at home, or were set down. From there it is counted as if you had come straight from the lake)
  else if (was && Math.abs(lat) < CAP && Math.abs(was.lat) < CAP) R.turn += turned(lon - was.lon);
  const at = Math.round(bearingOf(HOME.x, HOME.z, w.x, w.z));
  if (!Number.isFinite(R.out)) { if (w.far > HALF + 400) { R.out = at; R.over = null; saveSoon(); } } else if (w.far < HALF - 400) { R.over = Math.abs(turned(at - R.out)) > 120 ? [R.out, at] : null; R.out = null; saveSoon(); }
  if (w.far > NEAR) { if (!ride.on || !ride.air) R.safe = { turn: R.turn, out: R.out, over: R.over, lat, lon }; return; }
  if (Math.abs(R.turn) > 300) { R.over = null; home(R, R.turn > 0 ? 'east' : 'west'); } else if (R.over) home(R, 'over');
  R.turn = lon; R.out = R.over = R.safe = null; R.left = daysGone();
}
/** For the last page (features/crew.js): the voyages round the world, in a few words; '' if there was none. */
export function roundTold() {
  const D = mine().done; if (!D.length) return ''; const best = D.reduce((a, b) => (b.days < a.days ? b : a));
  return D.length === 1 ? `Once, ${course(best)}, in ${took(best.days)}` : `${times(D.length)}, at best in ${took(best.days)}`;
}
let part = null;
/** The journal's page of them, before the places you have found. */
function page() {
  const D = mine().done, list = document.getElementById('placeList'); if (!list || (!D.length && !part)) return;
  if (!part) { part = { h: Object.assign(document.createElement('h3'), { className: 'sub', textContent: 'Round the world' }), ul: Object.assign(document.createElement('ul'), { className: 'catches', id: 'roundList' }) }; const before = list.previousElementSibling || list; before.before(part.h, part.ul); }
  part.h.hidden = part.ul.hidden = !D.length;
  part.ul.replaceChildren(...D.slice().reverse().map((v) => { const li = document.createElement('li'); li.className = 'got'; for (const [cls, text] of [['nm', cap(course(v))], ['st', `in ${took(v.days)} · home on day ${v.on}`]]) li.append(Object.assign(document.createElement('span'), { className: cls, textContent: text })); return li; }));
}
export function initAround() {
  // (the way as far as the last place where you stood or lay, which is where you are now; none is kept if that was at home)
  { const R = mine(), q = R.safe; Object.assign(R, q ? { turn: q.turn, out: q.out, over: q.over } : { turn: 0, out: null, over: null }); last = q ? { lat: q.lat, lon: q.lon } : null; }
  onSailed(() => look(true));
  onComeDown((q) => { look(); const R = mine(), a = latLon(player.x, player.z), b = latLon(q.x, q.z), flat = Math.abs(a.lat) < CAP && Math.abs(b.lat) < CAP; R.safe = { turn: R.turn + (flat ? turned(b.lon - a.lon) : 0), out: R.out, over: R.over, lat: b.lat, lon: b.lon }; });
  hooks.frame.push((dt) => { if ((t -= dt) > 0) return; t = 1; if (!activity.is('launch')) look(); });
  onPanel('journal', (open) => { if (open) page(); });
}
/** For tests. */
export const aroundView = () => { const R = mine(); return { turn: R.turn, out: R.out, over: R.over, left: R.left, done: R.done.map((v) => ({ ...v })), told: roundTold() }; };
