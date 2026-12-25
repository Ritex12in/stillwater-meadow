// The game's own clock (docs/around-the-world.md). A day lasts 20 minutes of play, and there are 80 of them until the
// rock comes. The clock runs while you play and stands still while you are away. You begin in the morning, and each new
// day begins at that same hour, so a night belongs to the day before it.
import { store, onSave } from './save.js';

/** How long a day lasts (seconds of play), how many there are, and the hour at which you begin. */
export const DAY = 1200, DAYS = 80, MORNING = 7.6;
let gone = typeof store.days === 'number' && store.days >= 0 ? store.days : 0;
onSave((s) => { s.days = +gone.toFixed(5); });

/** Days gone since you began in this world, with their fraction. */
export const daysGone = () => gone;
/** Which day it is: 1 to 80. */
export const dayNow = () => Math.min(DAYS, Math.floor(gone) + 1);
/** How many days are left until the rock comes, the one you are in counted. */
export const daysLeft = () => Math.max(0, DAYS - Math.floor(gone));
/** What o'clock it is at home (0 to 24). */
export const clockHour = () => (gone * 24 + MORNING) % 24;
/** Let the clock run on by some seconds of play. */
export const runClock = (dt) => { gone += dt / DAY; };
/** Put the clock to a moment (debug, and a new beginning). */
export const setDays = (d) => { gone = Math.max(0, d); };
