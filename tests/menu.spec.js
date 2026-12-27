// The menu (src/ui/menu.js) and the travel log (src/ui/travellog.js).
import { test, expect } from './harness.js';
import { open, step, press, noErrors } from './helpers.js';

const menu = (page) => page.evaluate(() => window.__meadow.menu());
const run = (page, secs) => page.evaluate((s) => { for (let i = 0; i < s * 10; i++) window.__meadow.tick(1 / 10); return window.__meadow.menu().days; }, secs);

test('the menu: Esc opens it when nothing else wants the key, and closes it; the days stand still behind it, and hunger with them, and the world goes on; every entry leads where it says', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await step(page, 1);
  // the first Esc frees the pointer, the next one opens the menu (Chrome without a window holds no pointer: the page is told that it does)
  const heard = await page.evaluate(() => {
    let held = true; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => (held ? document.getElementById('world') : null) }); const tell = () => document.dispatchEvent(new Event('pointerlockchange')), out = [];
    const esc = () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true })); out.push(window.__meadow.menu().open); };
    tell(); esc(); held = false; tell(); esc(); delete document.pointerLockElement; return out;
  });
  expect(heard, 'held, and in the breath that lets it go').toEqual([false, false]); await page.waitForTimeout(500);
  await press(page, 'Escape'); expect((await menu(page)).open).toBe(true); await expect(page.locator('#gmDay')).toHaveText('Day 1'); await expect(page.locator('#gmLeft')).toHaveText('80 days left'); await expect(page.locator('#gmWorld')).toHaveText('World 1');
  expect(await page.locator('#gmRing > path').count(), 'a stroke for each day').toBe(80); expect(await page.locator('#gmRing .now').count()).toBe(1);
  // the days stand, the world goes on
  const was = (await menu(page)).days, now = () => page.evaluate(async () => { const { beat } = await import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => /systems\/needs\.js/.test(n))); return { t: beat.t, water: window.__meadow.store.needs.water }; }), a = await now(); expect(await run(page, 20), 'the clock stands').toBe(was); const b = await now();
  expect(b.water, 'nobody goes thirsty over a menu').toBe(a.water); expect(b.t, 'and the world goes on').toBeGreaterThan(a.t + 15);
  // nobody walks off behind it, and the arrows go from entry to entry
  const at = () => page.evaluate(() => { const p = window.__meadow.player; return [p.x, p.z]; }), here = await at(); await page.keyboard.down('KeyW'); await step(page, 1); await page.keyboard.up('KeyW'); expect(await at()).toEqual(here);
  await page.locator('.gm-on').focus(); await page.keyboard.press('ArrowDown'); expect(await page.evaluate(() => document.activeElement.dataset.panel)).toBe('goalsPanel'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter'); expect((await menu(page)).open, 'Continue').toBe(false);
  expect(await run(page, 20), 'and the clock goes on').toBeGreaterThan(was);
  // each entry
  for (const id of ['goalsPanel', 'workPanel', 'mapPanel', 'backpack', 'journal', 'controls']) {
    await press(page, 'Escape'); await page.locator(`#gmList [data-panel="${id}"]`).click(); await step(page, 0.2); await expect(page.locator('#' + id)).toBeVisible(); expect((await menu(page)).open, id).toBe(false);
    // (what is read takes no time, as long as you stay where you are; a station's page is work)
    const d = (await menu(page)).days, reads = !['goalsPanel', 'workPanel'].includes(id); if (reads) expect(await run(page, 5), id + ': the days stand').toBe(d); else expect(await run(page, 5), id + ': the days go on').toBeGreaterThan(d);
    if (reads) { const w = (await menu(page)).days; await page.keyboard.down('KeyW'); expect(await run(page, 1), id + ': on foot they go on').toBeGreaterThan(w); await page.keyboard.up('KeyW'); await step(page, 0.3); }
    await press(page, 'Escape'); await expect(page.locator('#' + id), 'Esc closes a page, and does not open the menu in the same breath').toBeHidden(); expect((await menu(page)).open).toBe(false);
  }
  // the letters open their pages out of it, and U is the music everywhere
  await press(page, 'Escape'); await press(page, 'KeyJ'); await expect(page.locator('#journal')).toBeVisible(); expect((await menu(page)).open).toBe(false); await press(page, 'Escape');
  await press(page, 'Escape'); await press(page, 'KeyP'); expect(await page.evaluate(() => window.__meadow.activity.current)).toBe('photo'); expect(await menu(page)).toMatchObject({ open: false, stands: false });
  await press(page, 'Escape'); expect((await menu(page)).open, 'not over photo mode').toBe(false); await press(page, 'KeyP');
  // not while something is being set down: there Esc is "Not now"
  await page.evaluate(() => { const m = window.__meadow; m.command('item wood 40'); m.command('item stone 40'); m.command('build bench'); }); await step(page, 0.5); await press(page, 'Escape'); expect((await menu(page)).open).toBe(false); await press(page, 'Escape'); expect((await menu(page)).open, 'and then it is free again').toBe(true);
  noErrors(errors);
});

test('the menu\'s pages: settings from the top bar, this world with its name and the ways out of it; beginning again asks first, and keeps what is yours', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await step(page, 1);
  expect(await page.locator('.toolbar button').count(), 'the bar: Settings and the menu').toBe(2); await page.locator('.toolbar [data-menu="settings"]').click(); expect((await menu(page)).page).toBe('settings');
  await expect(page.locator('#sound')).toBeVisible(); await expect(page.locator('#musicBtn')).toBeVisible(); await expect(page.locator('#rockMode')).toBeVisible(); await expect(page.locator('#calmMode')).toBeVisible(); expect(await page.locator('#fishingMode').count()).toBe(0);
  await page.locator('#rockMode').selectOption('off'); await press(page, 'Escape'); await press(page, 'Escape'); await expect(page.locator('#gmLeft')).toContainText('No asteroid'); expect(await page.locator('#gmRing .rock').count()).toBe(0);
  await page.locator('#gmList [data-page="world"]').click(); await expect(page.locator('#seedNo')).toHaveText('1'); await expect(page.locator('#hereNow')).toContainText('Here:');
  await page.locator('#seedNew').click(); await expect(page.locator('#seedNew')).toHaveText('Leave this one?');
  await expect(page.locator('#againYes')).toBeHidden(); await page.locator('#resetBtn').click(); await expect(page.locator('#againYes')).toBeVisible(); await page.locator('#resetNo').click(); await expect(page.locator('#againYes')).toBeHidden();
  await page.evaluate(() => { const m = window.__meadow; m.store.journal.perch = { n: 2, best: 30 }; m.store.machines = []; m.store.found.push({ id: 'x', kind: 'lake', name: 'X' }); }); await page.locator('#resetBtn').click();
  noErrors(errors);
  await Promise.all([page.waitForNavigation({ timeout: 60000, waitUntil: 'commit' }), page.locator('#againYes').click()]);
  let save = null; for (let i = 0; i < 30 && !save; i++) save = await page.evaluate(() => JSON.parse(localStorage.getItem('stillwater-meadow'))).catch(() => page.waitForTimeout(300));
  expect(new URL(page.url()).searchParams.get('seed'), 'the same land').toBe('1'); expect(save.journal.perch).toBeTruthy(); expect(save.settings.noRock).toBe(true);
});

test('the travel log: the journey first, then what was seen, heard of, made and found; no list of flowers or small finds; the fish last', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await step(page, 5);
  await page.evaluate(() => { const m = window.__meadow, s = m.store; s.rocket = Object.assign(s.rocket || {}, { way: 14300 }); s.journal.perch = { n: 2, best: 30 }; }); await press(page, 'KeyJ');
  await expect(page.locator('#journal h2')).toHaveText('Travel log'); await expect(page.locator('#journalSummary')).toHaveText('Day 1'); expect(await page.locator('#logWay dd').allTextContents()).toEqual(['14 km', '80 days', 'Not yet']);
  expect(await page.locator('#logSeen dd').first().textContent(), 'the land you woke in').not.toBe('None yet');
  const heard = await page.locator('#heardList li').allTextContents(); expect(heard.length).toBeGreaterThan(2); expect(heard.length).toBeLessThan(6); for (const h of heard) expect(h).toMatch(/To the |Here/);
  expect(await page.locator('#flowerList, #findList').count()).toBe(0); await expect(page.locator('#fishSum')).toHaveText(/^1 of \d+$/); expect(await page.locator('#journalList li').count(), 'only what you caught').toBe(1); expect(await page.evaluate(() => document.getElementById('journal').lastElementChild.id)).toBe('journalList');
  noErrors(errors);
});
