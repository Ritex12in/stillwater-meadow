// Regression tests for the bugs found in the code review.
import { test, expect } from './harness.js';
import { open, step, still, teleport, actions, activity, press, pickFlowers, noErrors } from './helpers.js';

test('boots without errors and shows the interface', async ({ page }) => {
  const errors = await open(page);
  await step(page, 1);
  await expect(page.locator('#clock')).toContainText(/am|pm/);
  await expect(page.locator('.toolbar')).toBeVisible();
  noErrors(errors);
});

test('thawing ice carries you back to the shore instead of trapping you', async ({ page }) => {
  const errors = await open(page, 'season=winter&weather=clear&seed=15'); // (world 1's home lies further south: its lake never freezes)
  await step(page, 1);
  const p = await page.evaluate(() => window.__meadow.geo.lakePoint(Math.PI / 2, 0.6));
  await teleport(page, p.x, p.z);
  await step(page, 0.5);
  expect(await page.evaluate(() => window.__meadow.geo.walkable(window.__meadow.player.x, window.__meadow.player.z))).toBe(true);
  // the season turns: ice melts under the player
  await page.evaluate(() => { window.__meadow.seasonState.ice = 0.5; });
  await step(page, 0.2);
  await page.evaluate(() => { window.__meadow.seasonState.ice = 0.5; });
  await step(page, 6);
  const end = await page.evaluate(() => { const m = window.__meadow; return { ok: m.geo.walkable(m.player.x, m.player.z), y: m.player.y }; });
  expect(end.ok).toBe(true);
  expect(end.y).toBeGreaterThan(0);
  await expect(page.locator('#toast')).toContainText('thawing');
  noErrors(errors);
});

test('frozen lakes: the ice of a small one lets you off again on every side, and a buggy left on the ice stands on the shore when it has thawed', async ({ page }) => {
  const errors = await open(page, 'weather=clear&seed=15&season=winter', '#12');
  await still(page);
  await step(page, 1);
  const lake = await page.evaluate(async () => {
    const url = (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f)), S = window.__S = await import(url('core/shape.js')); window.__R = await import(url('systems/ride.js')); window.__in = await import(url('systems/input.js'));
    const all = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) for (const L of S.lakesNear(S.HOME.x + i * 1500, S.HOME.z + j * 1500, 1100)) if (!all.includes(L) && 2 * L.R0 < 35 && S.lakeIce(L) > 0.85) all.push(L);
    const L = window.__lake = all.sort((a, b) => a.R0 - b.R0)[0]; if (!L) return null;
    window.__meadow.travelTo(L.point(0, 1.5).x, L.point(0, 1.5).z); return { small: all.length, wide: 2 * L.R0 };
  });
  expect(lake, 'a small frozen lake about home').toBeTruthy();
  await step(page, 1);
  let off = 0;
  for (let k = 0; k < 8; k++) {
    await page.evaluate((a) => { const m = window.__meadow, L = window.__lake, p = L.point(a, 0.55), q = L.point(a, 1.5); m.player.x = p.x; m.player.z = p.z; m.player.slide = null; window.__in.camState.yaw = Math.atan2(p.x - q.x, p.z - q.z); }, k * 0.785);
    await step(page, 0.3);
    await page.keyboard.down('KeyW'); await step(page, 5); await page.keyboard.up('KeyW');
    if (await page.evaluate(() => { const p = window.__meadow.player; return window.__S.walkable(p.x, p.z) && !window.__S.onIce(p.x, p.z); })) off++;
  }
  expect(off, 'eight ways off the ice (a tree may stand in one or two)').toBeGreaterThan(5);

  // the buggy: on the home lake's ice, and then the ice goes
  const stands = () => page.evaluate(() => { const S = window.__S, b = window.__R.machines()[0]; return { ice: S.onIce(b.x, b.z), dry: S.walkable(b.x, b.z) && !S.onIce(b.x, b.z), hold: b.hold[0], fuel: b.fuel }; });
  await page.evaluate(() => { const m = window.__meadow, S = window.__S, p = S.HOME.point(0.5, 0.5); m.travelTo(m.spawn.x, m.spawn.z); const it = window.__R.addMachine('buggy', p.x, p.z, 0.4, 5); it.hold[0] = { type: 'iron', key: null, n: 7 }; });
  await step(page, 2);
  expect(await stands()).toMatchObject({ ice: true, dry: false });
  await page.evaluate(() => { window.__meadow.command('season summer'); });
  await step(page, 6);
  expect(await stands(), 'with all it held').toMatchObject({ ice: false, dry: true, hold: { type: 'iron', n: 7 }, fuel: 5 });
  noErrors(errors);
});

test('a bicycle that does not go on says why, and can be turned where it stands', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  await page.evaluate(() => window.__meadow.command('ride bicycle')); await step(page, 1.5); expect(await activity(page)).toBe('ride');
  // at the edge of the lake, the water before you
  const to = await page.evaluate(() => { const m = window.__meadow, g = m.geo, P = m.player; for (let a = 1; a < 7.3; a += 0.1) for (let t = 1; t < 1.2; t += 0.01) { const p = g.lakePoint(a, t); if (!g.walkable(p.x, p.z) || g.onDock(p.x, p.z) || m.blockedAt(p.x, p.z)) continue; P.x = p.x; P.z = p.z; P.rot = Math.atan2(m.home.x - p.x, m.home.z - p.z); return P.rot; } return null; });
  expect(to).not.toBeNull(); const at = () => page.evaluate(() => { const P = window.__meadow.player; return { x: P.x, z: P.z, rot: P.rot }; }), note = page.locator('.dial-note');
  await page.keyboard.down('w'); await step(page, 3.5); await expect(note).toContainText('The water begins here'); const held = await at();
  await page.keyboard.down('a'); await step(page, 5); await page.keyboard.up('a'); await step(page, 2.5); await page.keyboard.up('w');
  const now = await at(); expect(Math.abs(now.rot - held.rot), 'A turns it away').toBeGreaterThan(1); expect(Math.hypot(now.x - held.x, now.z - held.z), 'and it goes on').toBeGreaterThan(2); await expect(note).toBeHidden();
  // got off, with your friend at your hand: the bicycle stands first in the line, a word with her after it
  await press(page, 'KeyE', 1.5); expect(await activity(page)).toBe('free');
  await page.evaluate(() => { const m = window.__meadow, P = m.player; Object.assign(m.friendSt, { together: true, met: true, x: P.x + 0.9, z: P.z }); }); await step(page, 0.1);
  const ids = (await actions(page)).map((a) => a.id); expect(ids[0], ids.join(' ')).toBe('ride-on'); expect(ids).toContain('friend-talk');
  noErrors(errors);
});

test('lying down blocks petting and sitting until you get up', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#23');
  await step(page, 1);
  const cat = await page.evaluate(() => { const a = window.__meadow.animals.find((x) => x.kind === 'cat'); return { x: a.x, z: a.z }; });
  await teleport(page, cat.x + 1.4, cat.z);
  await press(page, 'KeyZ', 1.5);
  expect(await activity(page)).toBe('lie');
  const ids = (await actions(page)).map((a) => a.id);
  expect(ids).not.toContain('pet');
  expect(ids).not.toContain('sit');
  await press(page, 'KeyF', 0.5);
  expect(await activity(page)).toBe('lie');
  await press(page, 'KeyZ', 0.5);
  expect(await activity(page)).toBe('free');
  noErrors(errors);
});

test('photo mode and stargazing no longer fight over movement', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#23');
  await step(page, 1);
  await press(page, 'KeyZ', 1);
  expect(await activity(page)).toBe('lie');
  await page.keyboard.press('KeyP');
  await step(page, 0.8); // the old code unfroze movement 0.5 s after getting up, even inside photo mode
  expect(await activity(page)).toBe('photo');
  expect(await page.evaluate(() => window.__meadow.activity.locksMovement())).toBe(true);
  await page.keyboard.press('KeyP');
  await step(page, 0.2);
  expect(await activity(page)).toBe('lie');
  noErrors(errors);
});

test('photo mode looks from where you are, however far from home, and lets you go about 140 m from there', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  const away = () => page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).filter((x) => x.includes('/src/core/render.js')).pop(), { camera } = await import(url), p = window.__meadow.player; return Math.hypot(camera.position.x - p.x, camera.position.z - p.z); });
  await page.evaluate(() => { const [x, z] = window.__spots.lush; window.__meadow.travelTo(x, z, x - 50, z); });
  await step(page, 0.5);
  await page.keyboard.press('KeyP');
  await step(page, 0.5);
  expect(await away()).toBeLessThan(45); // (it was held within 140 m of the old valley's middle: here it looked from over a kilometre away)
  await page.keyboard.down('KeyW');
  await step(page, 40);
  await page.keyboard.up('KeyW');
  const far = await away();
  expect(far).toBeGreaterThan(95);
  expect(far).toBeLessThan(185);
  noErrors(errors);
});

test('Enter on the focused Save button saves one photo, not two', async ({ page }) => {
  const errors = await open(page);
  await step(page, 0.5);
  await page.keyboard.press('KeyP');
  await page.locator('#photoSave').focus();
  await page.keyboard.press('Enter');
  await step(page, 0.3);
  expect(await page.evaluate(() => window.__meadow.photoSaves())).toBe(1);
  noErrors(errors);
});

test('with sound saved as on, the first click on Sound turns it on (not on-then-off)', async ({ page }) => {
  await open(page);
  await page.evaluate(() => localStorage.setItem('stillwater-meadow', JSON.stringify({ version: 2, sound: true, settings: {}, journal: {} })));
  const errors = await open(page);
  await page.locator('[data-menu="settings"]').evaluate((b) => b.click()); // (clicked in the page: a real click on it would be the gesture that turns the sound on)
  await page.locator('#sound').click();
  await step(page, 0.2);
  expect(await page.evaluate(() => window.__meadow.audio.enabled)).toBe(true);
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true');
  noErrors(errors);
});

test('audio pauses while the tab is hidden', async ({ page }) => {
  const errors = await open(page);
  await page.locator('[data-menu="settings"]').click(); await page.locator('#sound').click();
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForFunction(() => window.__meadow.audio.ctx.state === 'suspended');
  noErrors(errors);
});

test('name tags are drawn in the scene, so things in front can hide them', async ({ page }) => {
  const errors = await open(page);
  await step(page, 0.5);
  const tagged = await page.evaluate(() => {
    const a = window.__meadow.animals[0];
    a.name = 'Biscuit';
    window.__meadow.tick(1 / 30);
    const sprite = a.head.children.find((c) => c.isSprite);
    return sprite ? sprite.material.depthTest : null;
  });
  expect(tagged).toBe(true);
  noErrors(errors);
});

test('the save keeps time, weather, the way you look and the flowers you picked across a reload', async ({ page }) => {
  const errors = await open(page, '', '');
  await step(page, 0.5);
  await pickFlowers(page, 2);
  await page.evaluate(() => { const m = window.__meadow; m.timeCtl.live = false; m.timeCtl.target = 21; m.wx.auto = false; m.wx.type = 'fog'; m.player.rot = 2.2; });
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const s = await page.evaluate(() => ({ live: window.__meadow.timeCtl.live, target: window.__meadow.timeCtl.target, wx: window.__meadow.wx.type, auto: window.__meadow.wx.auto, seeds: window.__meadow.pack.count('flower'), rot: window.__meadow.player.rot }));
  expect(s.live).toBe(false);
  expect(Math.cos(s.rot - 2.2), 'you look the way you looked').toBeGreaterThan(0.99);
  expect(Math.round(s.target)).toBe(21);
  expect(s.wx).toBe('fog');
  expect(s.auto).toBe(false);
  expect(s.seeds, 'the picked flowers are still in the backpack').toBe(2);
  noErrors(errors);
});

test('at the speed command of 10, running up a hill and down it you stay on the ground, neither sunk into it nor floating over it', async ({ page }) => {
  // (the owner, 2026-11-28: "while moving with speed of 10, player merge in ground and comes up when stopped")
  const errors = await open(page, 'weather=clear');
  await step(page, 1);
  const hill = await page.evaluate(() => {
    const m = window.__meadow, G = m.geo, H = m.home;
    for (let r = 200; r < 2500; r += 30) for (let a = 0; a < 6.28; a += 0.2) {
      const x = H.x + Math.cos(a) * r, z = H.z + Math.sin(a) * r;
      if (!G.walkable(x, z)) continue;
      for (let q = 0; q < 6.28; q += 0.4) { const dx = Math.cos(q), dz = Math.sin(q); let ok = G.height(x + dx * 60, z + dz * 60) > G.height(x, z) + 9; for (let d = 2; ok && d <= 60; d += 2) ok = G.walkable(x + dx * d, z + dz * d) && G.height(x + dx * d, z + dz * d) >= G.height(x + dx * (d - 2), z + dz * (d - 2)) - 0.05; if (ok) return { x, z, tx: x + dx * 60, tz: z + dz * 60 }; }
    }
    return null;
  });
  expect(hill, 'a long walkable slope near home').not.toBeNull();
  await page.evaluate((h) => { const m = window.__meadow; m.travelTo(h.x, h.z, h.tx, h.tz); m.command('speed 10'); }, hill);
  await step(page, 0.5);
  await page.keyboard.down('KeyW');
  const deep = await page.evaluate(() => { const m = window.__meadow; let d = 0; for (let i = 0; i < 90; i++) { m.tick(1 / 60); d = Math.max(d, m.geo.heightAt(m.player.x, m.player.z) - m.player.y); } return d; }); // (heightAt: the ground as it is drawn, which you stand on. The formula's height differs from it by a hand's width at a kink, and at this speed the run goes on past the 60 m surveyed, further the slower the frames come: measured against the formula this failed once in a full run, 0.39 m)
  await page.keyboard.up('KeyW');
  // and down it again: not floating above the slope (and so not over it, as if walking on air)
  await page.evaluate((h) => window.__meadow.travelTo(h.tx, h.tz, h.x, h.z), hill);
  await step(page, 0.5);
  await page.keyboard.down('KeyW');
  const high = await page.evaluate(() => { const m = window.__meadow; let d = 0; for (let i = 0; i < 90; i++) { m.tick(1 / 60); if (!m.moves.mode) d = Math.max(d, m.player.y - m.geo.heightAt(m.player.x, m.player.z)); } return d; });
  await page.keyboard.up('KeyW');
  await page.evaluate(() => window.__meadow.command('speed 1'));
  expect(deep, 'never more than a few centimetres below the ground').toBeLessThan(0.1);
  expect(high, 'running down it, never floating above the ground').toBeLessThan(0.1);
  noErrors(errors);
});

test('while a panel lies over the world its keys wait, and what they would do is not shown', async ({ page }) => {
  // (E, F and G went on working behind the backpack: you sat down on a bench you could not see)
  const errors = await open(page, 'weather=clear');
  const b = await page.evaluate(() => window.__meadow.geo.bench());
  await teleport(page, b.x + Math.sin(b.rot) * 1.3, b.z + Math.cos(b.rot) * 1.3, -Math.sin(b.rot), -Math.cos(b.rot));
  await step(page, 0.6);
  expect((await actions(page)).map((x) => x.id)).toContain('sit');
  await page.evaluate(() => window.__meadow.toast('Something said out there.', 9)); await step(page, 1); await expect(page.locator('#toast')).toHaveClass(/show/);
  await press(page, 'KeyI', 0.4);
  await expect(page.locator('#backpack')).toBeVisible(); await expect(page.locator('#toast'), 'what was being said does not lie over the page').not.toHaveClass(/show/);
  await page.evaluate(() => window.__meadow.toast('An answer to the page.', 1)); await step(page, 0.2); await expect(page.locator('#toast')).toHaveClass(/show/);
  await expect(page.locator('.prompts')).toHaveCSS('opacity', '0');
  await press(page, 'KeyE', 0.4);
  expect(await activity(page), 'nothing happens behind the panel').toBe('free');
  // (nor by the mouse: an offer that nobody saw lay over the backpack's "Eat", and took its click)
  await page.evaluate(() => { for (let i = 0; i < 6; i++) window.__meadow.pack.add('item', 'berries'); }); await step(page, 0.3); await page.locator('#packGrid .slot.full').first().click(); await page.waitForTimeout(400);
  const taken = await page.evaluate(() => { const out = []; for (const b of document.querySelectorAll('.prompts *, .goal, .compass, .dial')) { const r = b.getBoundingClientRect(); if (r.width < 2) continue; const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (e && (e === b || b.contains(e)) && !e.closest('.panel')) out.push(b.className); } return { out, eat: [...document.querySelectorAll('#packInfo button')].map((b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b === e || b.contains(e); }) }; });
  expect(taken.out, 'nothing behind the page takes a click').toEqual([]); expect(taken.eat.length).toBeGreaterThan(0); expect(taken.eat.every(Boolean), 'every button of the backpack takes its own').toBe(true);
  await press(page, 'KeyI', 0.4);
  await expect(page.locator('#backpack')).toBeHidden();
  await press(page, 'KeyE', 0.4);
  expect(await activity(page), 'and with the panel shut it does again').toBe('sit');
  noErrors(errors);
});
