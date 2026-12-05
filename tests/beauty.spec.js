// A world worth discovering (docs/beauty-and-discovery.md): the moods of each country, the middle layer of plants, the
// things along the paths, the camera, life in every country, and the rest of the plan's steps. Written as each step was
// built (2026-12-06) and run together once the plan was finished.
import { test, expect } from './harness.js';
import { open, step } from './helpers.js';

// seed 1's spots, one in the middle of each country (tools/look-tour.mjs)
const SPOTS = { meadow: [101, 756], heath: [1147, -88], desert: [2173, 1831], snow: [-1460, 1487], swamp: [-292.6, -270.4], lush: [-779, -930] };

test('every country has its own mood: the moods at a spot sum to one, each country takes its own, and the air turns to it as you arrive', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#16');
  const moods = await page.evaluate((S) => Object.fromEntries(Object.entries(S).map(([id, [x, z]]) => [id, window.__meadow.moods(x, z)])), SPOTS);
  for (const [id, m] of Object.entries(moods)) {
    const sum = Object.values(m).reduce((a, b) => a + b, 0);
    expect(sum, `${id}: the moods there, with the grove's air, come to one at most`).toBeLessThan(1.0001);
    const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0][0];
    expect(top, `${id}: its own mood is the strongest there`).toBe(id);
  }
  // the air turns: arrive in the desert and in the snow, and the haze is warm in one and cool in the other
  const airAt = async (id) => page.evaluate(async ([x, z]) => { const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 600; i++) m.tick(1 / 30); return m.air(); }, SPOTS[id]);
  const desert = await airAt('desert'), snow = await airAt('snow'), meadow = await airAt('meadow');
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [dr, , db] = rgb(desert.horizon), [sr, , sb] = rgb(snow.horizon);
  expect(dr - db, 'the desert haze leans warm (red over blue)').toBeGreaterThan(sr - sb);
  expect(desert.weights.desert, 'the desert mood has come in').toBeGreaterThan(0.5);
  expect(snow.far, 'the snow\'s air is clearer than the desert\'s').toBeGreaterThan(desert.far);
  expect(meadow.weights.meadow, 'and the meadow\'s in the meadow').toBeGreaterThan(0.4);
  expect(errors).toEqual([]);
});
