// The game's own clock (docs/around-the-world.md). A day lasts 20 minutes of play, and there are 80 of them until the
// rock comes. The clock runs while you play and stands still while you are away. You begin in the morning (MORNING); a new
// day begins with the first light, at five (DAWN), so a night belongs to the day before it and no day has two mornings.
//
// Everything in the sky and the air goes by this one number: the hour, the time of the year (the 80 days are one year, so
// you see every season once) and the moon.
import { store, onSave } from './save.js';
import { seasonState } from '../core/state.js';
import { YEAR_FROM } from '../core/measures.js';

/** How long a day lasts (seconds of play), how many there are, and the hour at which you begin. */
export const DAY = 1200, DAYS = 80, MORNING = 7.6;
/** The hour, by home's clock, at which the next day begins. (The first is shorter by what had gone of it when you woke.) */
export const DAWN = 5;
const SLEPT = (MORNING - DAWN) / 24;
/** Which day it is at a moment (as daysGone() counts): 1, 2, 3 and on. */
export const dayAt = (d) => Math.floor(d + SLEPT + 1e-7) + 1;
/** How long the moon takes from full to full (days), and where it is when you begin: waxing, and full on the fourth night. */
export const MONTH = 16, MOON_FROM = 0.28;
let gone = typeof store.days === 'number' && store.days >= 0 ? store.days : 0;
onSave((s) => { s.days = +gone.toFixed(5); });

/** Days gone since you began in this world, with their fraction. */
export const daysGone = () => gone;
/** Which day it is: 1 to 80 (and on, in the calm mode without the rock: systems/doom.js). */
export const dayNow = () => Math.min((store.settings && store.settings.noRock) || (store.doom && store.doom.spared) ? Infinity : DAYS, dayAt(gone));
/** How many days are left until the rock comes, the one you are in counted. */
export const daysLeft = () => Math.max(0, DAYS + 1 - dayAt(gone));
/** What o'clock it is at home (0 to 24). */
export const clockHour = () => (gone * 24 + MORNING) % 24;
/** The moment (as daysGone() counts) at which it is an hour of home's clock on a day; without an hour, the one it is now. */
export const momentOf = (day, hour = clockHour()) => Math.max(0, day - 1 - SLEPT + ((hour - DAWN + 48) % 24) / 24);
/** The time of the year by the sun, one for the whole world (0 to 1): 0 is the shortest day in the north and the longest in the south, 0.5 the other way round, and between them day and night are alike. */
export const yearNow = () => (YEAR_FROM + gone / DAYS) % 1;
/** The same as the sky and the air show it: that of a season held for a look, if one is (features/seasons.js). */
export const yearSeen = () => (typeof seasonState.yearHeld === 'number' ? seasonState.yearHeld : yearNow());
/** The moon's phase (0 to 1): 0 new, 0.5 full. */
export const moonNow = () => (MOON_FROM + gone / MONTH) % 1;
/** Who may let the clock stand (the menu: ui/menu.js): `fn()` is asked at every step, so it cannot stay stopped by mistake. */
let stands = () => false; export const clockStandsWhile = (fn) => { stands = fn; };
/** Let the clock run on by some seconds of play. */
export const runClock = (dt) => { if (!stands()) gone += dt / DAY; };
/** So many hours of the clock, in words: "35 min", "4.5 h", "12 h". */
export const hoursText = (h) => (h < 0.95 ? `${Math.max(5, Math.round(h * 12) * 5)} min` : `${h < 9.75 ? Math.round(h * 2) / 2 : Math.round(h)} h`);
/** Put the clock to a moment (debug, and a new beginning). */
export const setDays = (d) => { gone = Math.max(0, d); };
