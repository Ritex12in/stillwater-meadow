// Shared, dependency-free containers. Modules fill these in during boot; nothing here
// imports other game code, so any module can depend on it without creating cycles.

/** Handles to bulk world objects that later systems recolour or edit (trees, grass, flowers…). */
export const world = {};

/** Circular blockers the player and animals are pushed out of: { x, z, r }; `low`: a fallen log, which whoever hops over it is not held by. */
export const obstacles = [];

/** Places to sit: { name, x, z, baseY, top, rot, standOff, standTo? }. */
export const seats = [];

/** Season state written by the seasons feature, read by weather, water and creatures. */
export const seasonState = {
  name: '', ice: 0, coverFloor: 0, bugs: 1, flowerFrac: 1,
  // the year (core/year.js): its phase, the season value today and ICE_LAG back, whether it is cooling, and the time of the year by the sun if a season is held for a look;
  // and how it is where you stand (features/seasons.js)
  phase: 0.5, season: 0, lagged: 0, cooling: false, yearHeld: null, winterHere: false, landHere: null, moodHere: null, homeWinter: false, leavesHere: 'summer', rareHere: null, rareK: 0, goldenHere: 0, mistyHere: 0,
  // by latitude, where you stand: the season value and phase there, the belt, and the season's name ('Wet season' or 'Dry season' in the tropics)
  seasonHere: 0, phaseHere: 0.5, beltHere: 'temperate', nameHere: 'Summer',
};

/** How far the sea stands above its level just now (m): 0 till the last weeks, then up to 1.5 and back twice a day (systems/doom.js). */
export const tide = { up: 0 };

/** Per-frame callbacks registered by systems and features. */
export const hooks = { frame: [], pose: [], camera: [], anchor: [], lake: [], landed: [] }; // (landed: call each with (x, z) when you have been set down somewhere far off while the picture was closed, and all about that spot is to be made ready: main.js; anchor: called after the lake's landmarks have moved to another lake, to put what stands on them there too; lake: called with the lake you have come to, to bring its creatures there)

export function pushOut(p, r, over = false) {
  for (const o of obstacles) {
    if (over && o.low) continue;
    const dx = p.x - o.x, dz = p.z - o.z;
    const min = o.r + r;
    const d2 = dx * dx + dz * dz;
    if (d2 < min * min && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      p.x = o.x + (dx / d) * min;
      p.z = o.z + (dz / d) * min;
    }
  }
}
