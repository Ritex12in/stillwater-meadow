// The helmsman of the sailing boat. With a place marked on the map, R holds the course to it: straight for it where the wind lets it, else on one side of the wind and then on the
// other, round the land that lies between (systems/course.js knows the way), with the paddle where the wind does little. So it goes on while you look about you or let the hours go by
// (features/sleep.js). It brings the boat to the shore there, and lets go as soon as you take the tiller yourself. And here is what is said beside the dial (machines/dial.js) of the
// wind and the way: what there is to do, not only why it is slow.
import { angDiff, clamp } from '../core/math.js';
import { hooks, obstacles } from '../core/state.js';
import { seaAt } from '../core/shape.js';
import { wayFrom, onRebase } from '../core/fold.js';
import { player } from '../characters/player.js';
import { activity } from './activity.js';
import { registerAction } from './actions.js';
import { DAY, daysGone } from './clock.js';
import { keep, nameIn as nameOf } from './kept.js';
import { busy } from './needs.js';
import { ride, berthFor, shoreNear, waterAt, say } from './ride.js';
import { store } from './save.js';
import { toast } from '../ui/hud.js';
import { chartTo, draw, steerFor, spotIn, wayOver, headFor, voyage, windAbout, offWind, pointOf, farWords, hourWords, DEAD, CALM, HOUR } from './course.js';

/** `on`: the course is held; `mark`: to which place (as it is tracked: features/waypoints.js), by which `chart`; `left`, `foot`: how far it is by sea, and then on foot (m); `hours`: how long it will take, once that is known; `tacks`: it lies up wind just now; `near`: the sail is down, and it is paddled in. */
export const helm = { on: false, mark: null, chart: null, to: null, berth: undefined, side: 0, since: 60, want: 0, tacks: false, near: false, left: 0, foot: 0, hours: null, t: 0, look: 0, deaf: 0, slow: 0, best: Infinity, bestT: 0, tries: 0, there: null };
let guess = null, guessAt = 0;

// ───────────── words ─────────────
export { nameOf };
/** Does a mark lie on land? Then a way by sea ends at its shore, and is shorter than what the compass shows, which runs to the place itself. */
export const onLand = (T) => seaAt(T.x, T.z) < 0.35;
/** The place you have marked, or null. */
export const theMark = () => { const T = store.track; return T && Number.isFinite(T.x) && Number.isFinite(T.z) ? T : null; };

// ───────────── holding the course ─────────────
export function hold() {
  const T = theMark(); if (!T || !ride.on) return false;
  Object.assign(helm, { on: true, mark: T, chart: chartTo(T.x, T.z), to: null, berth: undefined, side: 0, since: 60, want: player.rot, tacks: false, near: false, left: 0, foot: 0, hours: null, t: 0, look: 0, slow: 0, best: Infinity, bestT: 0, tries: 0, there: null });
  guess = null; guessAt = 0; draw(helm.chart, 4); return true;
}
/** Let go of the tiller, with a word on why. */
export function letGo(words = '', secs = 4) { if (!helm.on) return; helm.on = helm.near = false; helm.chart = null; guess = null; if (words) toast(words, secs); }
/** The boat is as near the mark as the sea comes. */
export function arrived(s, words = true) {
  const T = helm.mark, { x, z } = player, w = wayFrom(x, z, T.x, T.z); s.up = 0; helm.there = { mark: T, at: keep({ x, z }) };
  letGo(words ? (w.far < 90 ? `Here we are: ${nameOf(T)}.` : `This is as near as the sea comes. ${T.name} lies ${farWords(w.far)} to the ${pointOf(x, z, w)}.`) : '', 6);
}
/** Where the boat is to lie in the end: at the shore nearest the mark, where one can step off. (Looked for once it is close by, when the land there is known; the mark may lie in the sea itself, and then it is there.) */
function berthAt(to, T) {
  const E = spotIn(to.last), m = wayFrom(E.x, E.z, T.x, T.z), n = helm.chart.next[to.last], A = m.far < 420 || n < 0 ? T : spotIn(n), w = wayFrom(E.x, E.z, A.x, A.z); if (n < 0 && seaAt(T.x, T.z) > 0.6) return keep({ x: T.x, z: T.z });
  for (let d = 0; d < w.far + 300; d += 10) { const x = E.x + w.x * d, z = E.z + w.z * d; if (seaAt(x, z) > 0.02 || waterAt(x, z) !== null) continue; const b = berthFor('sailboat', x, z, 160) || berthFor('sailboat', x, z, 420); return b ? keep({ x: b.x, z: b.z, rot: b.rot }) : null; }
  return null;
}
/** Is a ship, a rock or a shoal in the way on a heading, within the next boat's lengths? */
const bars = (a) => {
  const { x, z } = player, n = Math.sin(a), c = Math.cos(a); if (obstacles.some((o) => { const dx = o.x - x, dz = o.z - z, on = dx * n + dz * c; return on > 0 && on < 90 + o.r && Math.abs(dx * c - dz * n) < o.r + 3; })) return true;
  return [9, 20, 34].some((d) => waterAt(x + n * d, z + c * d, 4) === null);
};
function decide(s) {
  const { x, z } = player, C = helm.chart, T = helm.mark; let to = steerFor(C, x, z), far = Infinity, way = null;
  if (!to && C.done) { letGo(`No way by sea leads to ${nameOf(T)} from here.`, 6); return; } if (to && !to.sure) to = null; helm.to = to;
  if (to) { helm.foot = to.foot; way = wayOver(x, z, to.q); helm.left = way.far + to.rest; if (to.end && way.far < 340 && helm.berth === undefined) helm.berth = berthAt(to, T); if (to.end) far = way.far; } else { way = wayFrom(x, z, T.x, T.z); helm.left = way.far; } // (till the chart is drawn as far as here, straight for it)
  if (helm.berth) { way = wayFrom(x, z, helm.berth.x, helm.berth.z); far = way.far; helm.left = far; } else if (helm.berth === null && far < 70) { arrived(s); return; } // (nowhere to land close by: it lies off the shore)
  helm.near = far < 55; if (helm.near) {
    s.up = 0; if (far > 3) helm.want = Math.atan2(way.x, way.z); helm.slow = Math.abs(s.v) < 0.35 && helm.since > 4 ? helm.slow + 0.5 : 0; if ((far < 14 && shoreNear(s)) || (helm.slow > 1.4 && shoreNear(s)) || helm.slow > 7 || (far < 5 && seaAt(x, z) > 0.6)) arrived(s); return;
  }
  const o = headFor(x, z, s.blows, way, { was: { side: helm.side, since: helm.since }, far: far < 420 ? far : Infinity, bars });
  if (!o) { helm.slow += 0.5; if (helm.slow > 6) letGo('There is land on every side: steer it out by hand.', 5); return; } helm.slow = 0;
  if (o.side !== helm.side) { if (helm.side) helm.since = 0; helm.side = o.side; } helm.want = o.a; helm.tacks = Math.abs(angDiff(Math.atan2(way.x, way.z), o.a)) > 0.45;
  // (it does not come on, for some time and with wind enough: there is no way where the chart had one, and it is drawn anew without that)
  if (helm.left < helm.best - 60) { helm.best = helm.left; helm.bestT = helm.t; } else if (to && helm.t - helm.bestT > 160 && s.blows.speed > 3.5) { if (++helm.tries > 3) { letGo('We do not get on here: steer it by hand for a while.', 5); return; } const shut = new Set(C.shut).add(to.cell); helm.chart = chartTo(T.x, T.z, shut); helm.best = Infinity; helm.bestT = helm.t; }
}
const hands = { x: 0, z: 1, fast: false, slow: false, row: false };
/** What is done with sail and tiller this frame (machines/slow.js asks): what you press, `c`, or what the helmsman does. */
export function steer(s, c, dt) {
  if (!helm.on) return c; helm.t += dt; helm.since += dt; helm.deaf = Math.max(0, helm.deaf - dt);
  if (!busy() && !helm.deaf && (Math.abs(c.x) > 0.15 || c.z < -0.1)) { letGo(say('You have the tiller. R gives it back.', 'You have the tiller.'), 2.6); return c; }
  const T = theMark(), M = helm.mark, led = (q) => /^(goal|land):/.test(q.id); if (T !== M) { // (reached, and so taken off the map, or in its place what a goal leads to, which had waited for it: features/waypoints.js says it, and the boat lies still. It had sailed on to that)
    if ((!T || (led(T) && !led(M))) && wayFrom(player.x, player.z, M.x, M.z).far < 60) { arrived(s, false); return c; } if (!T) { letGo('No mark to steer for any more: you have the tiller.'); return c; } hold(); // (another mark, and so another course)
  }
  if (!helm.chart.done) draw(helm.chart, 3); helm.look -= dt; if (helm.look <= 0) { helm.look = 0.5; decide(s); if (!helm.on) return c; }
  hands.x = clamp(-angDiff(player.rot, helm.want) * 2.2, -1, 1); hands.row = helm.near; return hands;
}
/** For the hours that go by at once (features/sleep.js): the chart of the course that is held, drawn to its end; or null. */
export function chartHeld() { if (!helm.on || !helm.chart) return null; draw(helm.chart, 1e9); return helm.chart; }
/** Some hours have gone by, and the boat is elsewhere. */
export function goneOn(side = 0) { helm.look = helm.left = 0; helm.deaf = 1.5; helm.side = side; helm.since = 60; helm.best = Infinity; helm.bestT = helm.t; guess = null; guessAt = 0; seen = seeing = null; }

// ───────────── looking ahead ─────────────
let seen = null, seeing = null; // (what is known of the wind about: { x, z, at, hours, way })
onRebase(() => { guess = null; seen = seeing = null; });
const now = () => daysGone() * DAY;
/** How long the way will take, a little of it worked out each frame. */
function guessOn() {
  if (!helm.on || !helm.chart || !helm.to) return; if (!guess) { if (helm.t < guessAt) return; guess = voyage({ x: player.x, z: player.z, rot: player.rot, at: now(), chart: helm.chart, side: helm.side }); }
  for (const until = performance.now() + 1.2; performance.now() < until;) { const q = guess.next(); if (q.done || q.value.end || q.value.h > 90) { helm.hours = q.done || q.value.end !== 'there' ? null : q.value.h; guess = null; guessAt = helm.t + 40; return; } }
}
/** In a calm: is there wind about, or soon? */
function lookForWind(s) {
  if (s.blows.speed > CALM + (seen ? 0.7 : 0)) { seen = seeing = null; return; }
  if (seeing) { const q = seeing.next(); if (q.done) { seen = { ...q.value, x: player.x, z: player.z, at: now() }; seeing = null; } return; }
  if (!seen || Math.hypot(seen.x - player.x, seen.z - player.z) > 300 || Math.abs(now() - seen.at) > HOUR) { const T = theMark(); seeing = windAbout(player.x, player.z, now(), 14, T && wayFrom(player.x, player.z, T.x, T.z)); }
}
hooks.frame.push(() => { if (!ride.on || !ride.kind.helm || !ride.blows) { seen = seeing = null; return; } guessOn(); lookForWind(ride); });
/** Hardly any wind: `{ hours: till it blows here (null: not for a long while), way: the nearest water where it does, or null }`; null where there is wind to sail by. `known` false: not looked about yet. */
export const calm = () => (!ride.on || !ride.kind.helm || !ride.blows || ride.blows.speed > CALM + (seen ? 0.7 : 0) ? null : !seen ? { known: false, hours: null, way: null } : { known: true, hours: seen.hours === null ? null : Math.max(0.5, seen.hours - (now() - seen.at) / HOUR), way: seen.way });

// ───────────── what is said beside the dial ─────────────
/** You point into the wind: which way to turn, and by how much; to the side of the mark, if there is one. */
function turnAway(s) {
  const eye = Math.atan2(-s.blows.x, -s.blows.z), T = theMark(), w = T && wayFrom(player.x, player.z, T.x, T.z); let best = null;
  for (const q of [1, -1]) { const a = eye + q * 0.95, d = angDiff(player.rot, a), k = Math.abs(d) + (w ? 0.6 * Math.abs(angDiff(a, Math.atan2(w.x, w.z))) : 0); if (!best || k < best.k) best = { k, d }; }
  const right = best.d < 0; return `You point into the wind. Turn ${right ? 'right' : 'left'} by about ${Math.max(1, Math.round(Math.abs(best.d) * 5.73)) * 10}°${say(right ? ' (D)' : ' (A)', '')}${w && w.far > 60 ? say(', or hold the course (R)', '') : ''}.`;
}
/** Can you let some hours go by at the helm just now? (features/sleep.js says so: the note named Z, and Z did nothing, for somebody was too cold.) */
export const waits = { can: () => true };
function calmWords() {
  const c = calm(); if (!c || !c.known) return 'Hardly any wind here.'; const w = c.way && wayFrom(player.x, player.z, c.way.x, c.way.z), row = w ? w.far / 2.6 / HOUR : Infinity;
  if (c.hours !== null && c.hours <= Math.max(row, 2)) return `Hardly any wind. It freshens in about ${hourWords(c.hours)}${waits.can() ? `: let them go by${say(' (Z)', '')}` : ''}.`;
  if (w) return `Hardly any wind here. It blows ${farWords(w.far)} to the ${pointOf(player.x, player.z, w)}: go there with sail and paddle${say(' (W)', '')}.`;
  return `A wide calm, for many hours. Paddle${say(' (W)', '')}, or let it drift ashore${say(' (G)', '')}.`;
}
/** The line beside the dial for the boat as it stands (`s`: systems/ride.js `ride`). */
export function sayOf(s) {
  const W = s.blows; if (helm.on) {
    const to = `On course to ${nameOf(helm.mark)}`; if (helm.near) return 'Coming in to the shore.'; const c = calm(), dist = helm.left > 60 ? `: ${farWords(helm.left)}${helm.to && onLand(helm.mark) ? ' to its shore' : ''}${helm.hours > 0.4 ? `, about ${hourWords(helm.hours)}` : ''}` : '';
    return `${to}${dist}.${c && c.known ? (c.hours !== null && c.hours <= 6 ? ` Hardly any wind; it freshens in about ${hourWords(c.hours)}.` : ' Hardly any wind.') : helm.tacks ? ' It lies up wind, so we tack.' : s.sail > 0.9 && offWind(W, player.rot) < 0.85 ? ' The wind is nearly against us.' : ''}`;
  }
  if (s.sail > 0.9 && offWind(W, player.rot) < DEAD && s.v < 2.5) return turnAway(s);
  if (s.t > 3 && W.speed < CALM && (s.up || !shoreNear(s))) return calmWords();
  if (s.t > 5 && !s.up && s.v < 0.8 && !shoreNear(s)) { const T = theMark(); return say(`The sail is down: W hoists it${T ? `, R holds the course to ${nameOf(T)}` : ''}.`, 'The sail is down: stick up hoists it.'); }
  return '';
}

// (a wheel, for the round button of a touch screen: 24 x 24, drawn in the button's colour)
const WHEEL = '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.600"/><path d="M12 2.500v7.900M12 13.600v7.900M2.500 12h7.900M13.600 12h7.900M5.300 5.300l5.600 5.600M13.100 13.100l5.600 5.600M18.700 5.300l-5.600 5.600M10.900 13.100l-5.600 5.600"/>';
/** Is there a mark to hold a course to, and is the boat not there yet? */
const worthIt = () => { const T = theMark(); if (!T || wayFrom(player.x, player.z, T.x, T.z).far < 45) return false; const q = helm.there; return !(q && q.mark === T && Math.hypot(q.at.x - player.x, q.at.z - player.z) < 150); };
registerAction({ id: 'helm', icon: () => WHEEL, key: 'KeyR', keyLabel: 'R', light: () => helm.on, score: () => 56, available: () => ride.on && activity.is('ride') && !!ride.kind.helm && !busy() && !ride.doze && (helm.on || worthIt()), label: () => (helm.on ? 'Take the tiller' : `Hold the course to ${nameOf(theMark())}`), run: () => { if (helm.on) letGo('You have the tiller.', 2.6); else if (hold()) toast(`We hold the course to ${nameOf(helm.mark)}.`, 2.6); } });
/** For tests. */
export const helmView = () => ({ on: helm.on, near: helm.near, left: helm.left, foot: helm.foot, hours: helm.hours, tacks: helm.tacks, side: helm.side, want: helm.want, charted: !!helm.chart && helm.chart.done, berth: helm.berth ? { x: helm.berth.x, z: helm.berth.z } : helm.berth, calm: calm() });
