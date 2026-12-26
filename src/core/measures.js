// The planet's measures: how large it is, and how its coarse grid is turned into country (core/lie.js). Numbers only,
// so that whatever must be ready before a planet has been made (the shader that paints it: world/globepaint.js) can have them.

/** The side of one of the six faces the ball is laid flat in, once round it, and its radius (m): core/fold.js. */
export const SIDE = 20160, ROUND = 4 * SIDE, BALL = ROUND / (Math.PI * 2);
/** How far noise wanders the coast (in the units of the planet's `shore`), the feet of the ranges (in Earth's metres), and the edges of the climates (in degrees C, and in wetness). */
export const COAST_BY = 0.3, FOOT_BY = 2600, WARM_BY = 5, WET_BY = 0.16;
/** Where the trees end and the tundra begins, in the game's units of cold (core/shape.js: a warmest month of 10 degrees C, as on Earth), and where nothing but tundra is left (one of 4.5). */
export const TREES_END = 0.267, ALL_TUNDRA = 0.45;
/** Where in `shore` the sea is fully deep (it begins at 0); from what height (Earth's metres) the land is mountains, and where they are at their highest. */
export const DEEP = -0.075, RANGE_FROM = 650, RANGE_FULL = 2500;
/** The time of the year when a game begins, by the sun (0 the shortest day in the north, 0.25 day and night alike): early May there. The warmth is some weeks behind the sun (core/year.js): snow has gone from home, blossom is out. */
export const YEAR_FROM = 0.36;
