// Where things stand on the opening's picture, for the picture (opening/scene.js) and the page's own letters
// (opening/opening.js) alike. Lengths are in half the picture's height, x to the right and y up from its middle.

/** The first screen: the planet's middle and radius. With the ring round it, it is the nought of the title's 80. */
export const TITLE = { x: 0.43, y: 0.03, r: 0.52 };
/** The ring's outermost line, and as far as its numbers reach, in the planet's radius. */
export const RING_OUT = 1.222, NUMBERS_OUT = 1.35;
/** On a picture narrower than it was laid out for, everything is this much smaller. (`A`: its width by its height. The title reaches 1.5 to the right, and 1.13 on one held upright: there "Days" stands under the ring, opening.css.) */
export const fit = (A) => Math.min(1, A / (A < 1 ? 1.22 : 1.55));
/** Come in a rocket (systems/flown.js): the planet far off for as long as it is being made, and how long it takes to come near (seconds, about). */
export const FAR_OFF = { x: 0.34, y: 0.16, r: 0.011 }, NEARER = 4.6;
/** What the marks on the lands say, in the order they lie in the picture of them (core/goods.js), and how large one is drawn: half its width and height. */
export const NAMED = ['iron', 'copper', 'titanium', 'rubber', 'sand', 'crystal', 'oil', 'ice'], NAME_SIZE = [0.176, 0.033];
/** When the days' marks begin to be drawn after their shot begins (seconds), and how many a second: the ticking keeps time with them (opening/sound.js). */
export const COUNT_FROM = 1.3, COUNT_RATE = 34;
