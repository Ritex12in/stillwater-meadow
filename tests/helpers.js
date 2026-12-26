// Test helpers: the game exposes window.__meadow, and tests advance its clock directly with
// tick() so they don't depend on how often a headless browser draws frames.
import { expect } from './harness.js';
import { SPOTS } from './spots.js';

/** The list of what goes wrong on a page from now on. */
export function heard(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) errors.push(m.text()); });
  return errors;
}

export async function open(page, query = '', hash = '#14') {
  const errors = heard(page);
  // (a new player gets a world at random: tests play world 1 unless they ask for another)
  if (!/(^|&)seed=/.test(query)) query = query ? query + '&seed=1' : 'seed=1';
  // (the year turns with the days of the game: tests play in midsummer unless they ask for another season, or for `season=auto`)
  if (!/(^|&)season=/.test(query)) query += '&season=summer';
  await page.addInitScript((S) => {
    window.__spots = S; // (world 1's places, for what is worked out in the page: tests/spots.js)
    performance.setResourceTimingBufferSize(4000); // (a test asks here for the game's own copy of a module; of its own accord the browser keeps 250 names, and the game has more modules than that: one not found is loaded a second time, with no planet in it)
  }, SPOTS);
  await page.goto('/' + (query ? '?' + query : '') + hash);
  // (a long allowance: headless Chrome draws in software, and a busy machine can take a minute to build the world)
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  // (and drawn in software the first frames after that take 10 to 30 s each, while shaders compile and the world fills in:
  // a click waits for its button to hold still over two frames, and timed out at 30 s. Wait, up to 2 minutes, until two
  // frames come within 6 s; on a graphics card at once)
  await page.evaluate(async () => {
    const two = () => new Promise((res) => { const t0 = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t0))); });
    const t0 = performance.now();
    while (performance.now() - t0 < 120000 && (await two()) > 6000);
  });
  return errors;
}

/** Advance game time by `secs` in 1/30 s steps. */
export const step = (page, secs) => page.evaluate((s) => { const n = Math.round(s * 30); for (let i = 0; i < n; i++) window.__meadow.tick(1 / 30); }, secs);

/** Hold the graphics level: left to itself (Auto) it steps down on a slow machine, some time during a test, and what is counted in the scene is another number after it. */
export const holdLevel = (page, level) => page.evaluate(async (level) => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality(level); }, level);

/** Hold the game's own clock, so that only `tick` and `step` move it on: a test that counts frames, or reads a height between two orders, must not have the page's own frames run in between (on a busy machine there is time for several). */
export const still = (page, on = true) => page.evaluate(async (on) => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/core/clock.js')); (await import(url)).clock.frozen = on; }, on);

/** Put the player somewhere, facing a direction (camera looks the same way). */
export const teleport = (page, x, z, fx = 0, fz = -1) => page.evaluate(([x, z, fx, fz]) => {
  const m = window.__meadow;
  m.player.x = x; m.player.z = z; m.player.slide = null;
  m.camState.yaw = Math.atan2(-fx, -fz);
}, [x, z, fx, fz]);

export const actions = (page) => page.evaluate(() => window.__meadow.actions());
export const activity = (page) => page.evaluate(() => window.__meadow.activity.current);
export const toastText = (page) => page.locator('#toast').textContent();

export async function press(page, key, settle = 0.2) {
  await step(page, 0.3); // let the prompts refresh
  await page.keyboard.press(key);
  await step(page, settle);
}

/** Pick `n` flowers, the nearest first. (A pick may not take: a dog that stands by nudges you aside. Then the next one.) */
export async function pickFlowers(page, n) {
  const count = () => page.evaluate(() => window.__meadow.pack.count('flower')), tried = [], want = (await count()) + n;
  while ((await count()) < want && tried.length < n * 3 + 4) {
    const f = await page.evaluate((tried) => { const m = window.__meadow, far = (it) => Math.hypot(it.x - m.player.x, it.z - m.player.z); return m.flowers().filter((it) => it.shown && !tried.includes(it.id)).sort((a, b) => far(a) - far(b))[0]; }, tried);
    if (!f) break;
    tried.push(f.id); await teleport(page, f.x + 0.4, f.z);
    await step(page, 0.4); // (what is near you is looked for a few times a second)
    await press(page, 'KeyG', 0.8);
  }
  expect(await count(), 'flowers in the backpack').toBe(want);
}
export function noErrors(errors) { expect(errors, errors.join('\n')).toEqual([]); }
