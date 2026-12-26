// The opening (src/opening, src/boot.js): the first screen, the story before the first day, and the way down into the
// world (features/arrival.js). A test's browser goes straight in, unless the address says `opening`.
import { readFileSync } from 'node:fs';
import { test, expect } from './harness.js';
import { step, noErrors } from './helpers.js';

const heard = (page) => { const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) errors.push(m.text()); }); return errors; };
/** To the first screen of a world, with a save of ours in the browser (or none), once the world behind it is ready. */
const come = async (page, seed, save) => {
  const errors = heard(page);
  if (save) await page.addInitScript((s) => { if (!localStorage.getItem('stillwater-meadow')) localStorage.setItem('stillwater-meadow', s); }, JSON.stringify(save));
  await page.goto('/?opening=1&seed=' + seed);
  await page.waitForFunction(() => window.__opening && window.__opening.view.ready && window.__meadow, null, { timeout: 150000 });
  return errors;
};
const gone = (page) => page.waitForFunction(() => window.__opening.view.state === 'gone' && !document.getElementById('opening'), null, { timeout: 60000 });

test('the opening: a first screen, a story to hear or skip, then you wake on the first morning', async ({ page }) => {
  const errors = await come(page, 3);
  await expect(page.locator('#startBtn')).toHaveText('Begin');
  await expect(page.locator('#openAgain'), 'no story to hear again yet').toBeHidden();
  await expect(page.locator('#openWorld')).toContainText('World 3'); await expect(page.locator('#openWorld')).toContainText(/\d+ continents?, \d+ islands?/);
  expect(await page.evaluate(() => ({ day: window.__meadow.days.now, begun: window.__meadow.store.begun })), 'the clock waits').toEqual({ day: 1 });
  // the story: a line at a time; Enter goes on to the next, Esc past it all
  await page.locator('#startBtn').click();
  await expect(page.locator('#openStory p').first()).toHaveText('This is your world.');
  await page.keyboard.press('Enter'); const on = await page.evaluate(() => window.__opening.view); expect(on.state).toBe('telling'); expect(on.at, 'on to the second line').toBeGreaterThanOrEqual(3.2);
  await page.keyboard.press('Escape'); await gone(page);
  // you lie in the grass; you get up as the view comes down, and are told the day and the first key
  const first = await page.evaluate(() => { const m = window.__meadow; m.tick(1 / 30); return { ...m.arrival.view(), begun: !!m.store.begun }; });
  expect(first.begun).toBe(true); expect(first.day).toBe(1);
  await step(page, 7); await expect(page.locator('.region-card .rc-name')).toHaveText('Day 1'); await expect(page.locator('.region-card .rc-sub')).toHaveText('80 days left');
  await step(page, 1.5); const up = await page.evaluate(() => window.__meadow.arrival.view()); expect(up).toMatchObject({ coming: false, asleep: false, step: 0 });
  await expect(page.locator('#hint')).toContainText('to walk'); await expect(page.locator('#clock')).toContainText('Day 1');
  await page.keyboard.down('w'); await step(page, 3.2); await page.keyboard.up('w'); await step(page, 1.2);
  await expect(page.locator('#hint'), 'having walked, on to the next key').toContainText('look round');
  noErrors(errors);
});

test('the opening on a later visit: Continue, no story, the same day and place', async ({ page }) => {
  const gen = +readFileSync(new URL('../src/systems/save.js', import.meta.url), 'utf8').match(/WORLD_GEN = (\d+)/)[1];
  const errors = await come(page, 3, { version: 3, seed: 3, seedText: '3', gen, begun: 1, told: true, days: 4.5, lastVisit: Date.now() - 6e5, where: { seed: 3, face: 0, a: 270, b: 305 } }); // (a place is kept by its face of the ball and how far it lies from that face's middle: systems/kept.js; about home that is x and z)
  expect(await page.evaluate(() => window.__meadow.geo.walkable(270, 305)), 'the spot in this save can be stood on (choose another if the land has changed)').toBe(true);
  await expect(page.locator('#startBtn')).toHaveText('Continue'); await page.locator('#startBtn').click(); await gone(page);
  await step(page, 3.6); const back = await page.evaluate(() => { const m = window.__meadow; return { ...m.arrival.view(), x: m.player.x, z: m.player.z, left: m.days.left, card: document.querySelector('.region-card .rc-name').textContent, hint: document.getElementById('hint').classList.contains('gone') }; });
  expect(back).toMatchObject({ coming: false, asleep: false, day: 5, left: 76, card: 'Day 5', hint: true }); expect(Math.hypot(back.x - 270, back.z - 305), 'where you stood').toBeLessThan(1.5);
  noErrors(errors);
});

test('the opening in another world: the story is known, and can be asked for', async ({ page }) => {
  const errors = heard(page); await page.addInitScript(() => localStorage.setItem('stillwater-meadow', JSON.stringify({ version: 3, seed: 3, seedText: '3', begun: 1, told: true, days: 2, lastVisit: Date.now() })));
  await page.goto('/?opening=1&seed=4'); await page.waitForFunction(() => window.__opening, null, { timeout: 60000 });
  await expect(page.locator('#startBtn')).toHaveText('Begin'); await expect(page.locator('#openAgain')).toBeVisible();
  noErrors(errors);
});

test('the clock: a day in twenty minutes of play, a card for each new one, and it can be held or set', async ({ page }) => {
  await page.goto('/?seed=1&weather=clear'); await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const r = await page.evaluate(() => {
    const m = window.__meadow, run = (s) => { for (let i = 0; i < s * 4; i++) m.tick(1 / 4); }, h0 = m.hour(); run(50); const h1 = m.hour(), out = { hour: h1 - h0, day: m.days.now, left: m.days.left };
    m.days.set(0.999); run(4); out.next = m.days.now; out.card = (document.querySelector('.region-card') || {}).textContent; out.said = m.command('day'); m.command('time 21'); run(20); out.held = m.hour(); out.still = m.days.now; out.set = m.command('day 80'); return out;
  });
  expect(r.hour, 'an hour in 50 seconds').toBeGreaterThan(0.97); expect(r.hour).toBeLessThan(1.03);
  expect(r).toMatchObject({ day: 1, left: 80, next: 2, card: 'Day 279 days left', said: 'Day 2, 79 left.', still: 2, set: 'Day 80, 1 left.' }); expect(Math.abs(r.held - 21)).toBeLessThan(0.05);
});
