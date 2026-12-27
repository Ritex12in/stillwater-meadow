// The year, and what it does at each place.
//
// The planet goes round its sun once in the 80 days of the game (systems/clock.js yearNow), leaning as Earth does. So
// the sun climbs high in the north for half of the year and in the south for the other half (systems/time.js), and the
// warmth follows it some weeks behind, as it takes time for land and sea to warm and to cool: the longest day comes
// first, the hottest ones after it. `seasonPhase` is that later clock, by which all that lives goes: 0 the depth of
// winter, 0.25 the middle of spring, 0.5 of summer, 0.75 of autumn. A season held for a look holds it at its middle.
//
// Each place has its own "chill" (core/shape.js coldAt: its country's cold, its height, the way its
// slopes face; below 0 in warm country), which is how it is in its warmest month. Through the year the
// chill rises by the season value there times how much the year moves the place, and in its depth it is that of
// the place's coldest month, as the planet's climate has it. Snow, lake ice, leaves, blossom and flowers all
// follow the chill as it is today, so a cold upland is white while the valley below is still in autumn
// colour, and spring reaches the high ground last.
//
// Each place has, with its chill, a "year" (core/shape.js yearAt): `A`, how much the year moves it (next to
// nothing in the tropics, most in the middle of a cold continent: 1 is 22 degrees between its warmest month and
// its coldest), and `m`, which half-year it keeps (0 the north's, 1 the south's, half a year apart).
// The season value there is `s + m * (WINTER_CHILL - 2s)`: the other half-year's is simply the winter's most less this one.
//
// These are pure functions: the ground and grass shaders work the same out from one uniform
// (SEASON_GLSL), so nothing is rebuilt as the days pass.
import { smooth } from './math.js';

/** How far the warmth is behind the sun, in years: about a month of Earth's, near six days here (the painted globe has the same: world/globelook.js). */
export const WARMTH_LAG = 0.07;
/** How much the chill rises from midsummer to midwinter (at a place with a full swing). */
export const WINTER_CHILL = 0.75;
/** How far behind the season (in years) lake ice is: water freezes after weeks of cold, and thaws late. */
export const ICE_LAG = 0.05;
/** The middle of each season, as a phase. */
export const SEASON_PHASE = { winter: 0, spring: 0.25, summer: 0.5, autumn: 0.75 };
const NAMES = ['Winter', 'Spring', 'Summer', 'Autumn'], round = (p) => ((p % 1) + 1) % 1;

/** The phase of the seasons at a time of the year by the sun (0 the shortest day in the north), and the other way round. */
export const seasonPhase = (year) => round(year - WARMTH_LAG), yearOfPhase = (p) => round(p + WARMTH_LAG);
/** How far into the cold half the year is at a phase: 0 midsummer .. WINTER_CHILL midwinter. */
export const seasonValue = (p) => (WINTER_CHILL * (1 + Math.cos(2 * Math.PI * p))) / 2;
/** Is the year cooling (summer to winter) at a phase, or warming? */
export const isCooling = (p) => Math.sin(2 * Math.PI * p) < 0;
/** The name of the season at a phase. */
export const phaseName = (p) => NAMES[Math.floor(round(p + 0.125) * 4) % 4];

/** The year of a place moved in full, in step with the north. (`y` below: a place's year, `{ A, m }`.) */
export const HOME_YEAR = { A: 1, m: 0 };
/** The season value at a place, from the world's `s`. */
export const seasonHere = (s, y = HOME_YEAR) => s + y.m * (WINTER_CHILL - 2 * s);
/** Is the year cooling at a place, given whether it is in the north? (The other half-year runs the other way.) */
export const coolingHere = (cooling, y = HOME_YEAR) => (y.m > 0.5 ? !cooling : cooling);
/** A place's chill today, from its summer chill `c`, the world's season value `s` and its year. */
export const chillNow = (c, s, y = HOME_YEAR) => c + seasonHere(s, y) * y.A;
/** How much snow lies (0..1), from the chill today. */
export const snowFrom = (c, s, y) => smooth(0.47, 0.6, chillNow(c, s, y));
/** How frozen a lake is (0..1), from its chill and the season value ICE_LAG back. */
export const iceFrom = (c, sLag, y) => smooth(0.5, 0.6, chillNow(c, sLag, y));
/** The chill of a place's coldest days. */
const depth = (c, y) => c + WINTER_CHILL * y.A;
/**
 * How many of the flowers are out (0..1): they come late in spring and go early in autumn; where the winter is mild
 * some stay through it, and where there is none, all.
 */
export function flowersOut(c, s, cooling, y = HOME_YEAR) {
  const n = chillNow(c, s, y), most = depth(c, y), late = (v) => 1 - smooth(Math.max(0.2, c + 0.03), Math.max(0.42, c + 0.2), v), left = late(most);
  return (1 - smooth(0.38, 0.5, c)) * (coolingHere(cooling, y) ? late(n) : left + (1 - left) * (1 - smooth(Math.min(0.38, most - 0.1), Math.min(0.5, most), n)));
}
// The chills at which a place's broadleaf trees lose their leaves, have them turned, and (as it warms again) have them full grown. They fall at 4 degrees and turn
// at 12, and sooner where the winter is mild, so that a tree there too has some bare weeks; a spring lasts till the last fifth of the way to the warmest days.
// Where it never gets below 11 degrees, or the year hardly moves the place, they are green all year.
const evergreen = (most, y) => most < 0.24 || y.A < 0.25;
const falls = (most) => Math.min(0.47, most - 0.05), turned = (c, most) => Math.max(c + 0.06, Math.min(0.2, most - 0.17)), grown = (c, most) => Math.max(c + 0.04, Math.min(0.24, c + 0.2 * (most - c)));
/** What a broadleaf tree's leaves are doing: 'spring' (blossom, fresh), 'summer', 'autumn' (turned) or 'winter' (bare). */
export function leavesAt(c, s, cooling, y = HOME_YEAR) {
  const n = chillNow(c, s, y), most = depth(c, y);
  if (evergreen(most, y)) return n > 0.47 ? 'winter' : 'summer';
  if (n > falls(most)) return 'winter';
  if (coolingHere(cooling, y)) return n > turned(c, most) ? 'autumn' : 'summer';
  return n > grown(c, most) ? 'spring' : 'summer';
}
/** The same by degrees, for the colour of the grass and the like, which must not change from one moment to the next: the share of each (they add up to 1), into `out`. */
export function seasonMix(c, s, cooling, y = HOME_YEAR, out = { spring: 0, summer: 0, autumn: 0, winter: 0 }) {
  const n = chillNow(c, s, y), most = depth(c, y), green = evergreen(most, y), f = green ? 0.47 : falls(most), down = coolingHere(cooling, y), w = smooth(f - 0.05, f + 0.04, n), t = turned(c, most), g = grown(c, most);
  out.winter = w; out.autumn = green || !down ? 0 : smooth(t - 0.06, t + 0.06, n) * (1 - w); out.spring = green || down ? 0 : smooth(g - 0.04, g + 0.04, n) * (1 - w);
  out.summer = 1 - out.winter - out.autumn - out.spring;
  return out;
}
/** The phase of the seasons at a place (the other half-year is half a year on). */
export const phaseHere = (p, y = HOME_YEAR) => (y.m > 0.5 ? (p + 0.5) % 1 : p);
/**
 * The same in GLSL, for the ground's shader (`uSeason`: the world's season value, and how much drier it has been of late where
 * you are than there over the year; `y` a spot's year, x how much it moves, y which half-year). The grass keeps its own short form (world/grassfield.js).
 */
export const SEASON_GLSL = 'uniform vec2 uSeason;\nfloat seasonHere(vec2 y) { return uSeason.x + y.y * (0.75 - 2.0 * uSeason.x); }\nfloat chillNow(float c, vec2 y) { return c + seasonHere(y) * y.x; }\n'
  // (warm country's dry season, to add to how parched a spot is: gold then, and green in its rains, whichever half of the year they come in: core/shape.js rainNow)
  + 'float droughtNow(float c, vec2 y) { return (1.0 - smoothstep(-0.4, 0.02, c)) * uSeason.y; }\n';
/** The year where the camera is (`[A, m]`), for the grass: its field is small enough to share one. */
export const yearHereU = { value: [1, 0] };
/** And which way the shade lies there: a step over the ground toward the nearer pole (core/lie.js shadeWay). Snow holds out longest on what leans that way. */
export const shadeWayU = { value: [0, -1] };
/**
 * The noise by which the ground is mottled and its snow lies in drifts and patches, in GLSL: the ground (world/terrain.js) and the grass (world/grassfield.js) both take it from here, so that a tuft
 * has the snow of the ground it stands on. (Each had its own; the ground's was changed, and from then on every second tuft at a snow line was white on green ground or green on white.)
 */
export const NOISE_GLSL = `
      // (wrapped first: far from the middle of the world the numbers get too big to scatter. Not by sin(): in places its numbers fall into rows, and a field of flowers from the air was a weave)
      float gHash(vec2 p) { vec3 a = fract(vec3(mod(p, 1024.0).xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
      float gNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
`;
/** The uniform the ground and grass read: the season value today, and the drought where you are. */
export const seasonU = { value: [0, 0] };
