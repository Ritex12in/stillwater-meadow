// Gathering (src/features/gather.js; the veins in src/world/veins.js, what has been taken in src/systems/taken.js): what a
// stroke gives by hand, with stone and with steel, and that what is taken from the land stays taken.
import { test, expect } from './harness.js';
import { open, step, press, activity, actions, toastText, noErrors } from './helpers.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
const have = (page, id) => page.evaluate((q) => window.__meadow.pack.count('item', q), id);
const gather = (page) => page.evaluate(() => { const { target, work, hand, heaps } = window.__meadow.gather; return { target, work, hand, heaps }; });
/** The game open, and its clock held still: only the test moves it on (a stroke more or less would count here). */
async function start(page) {
  const errors = await open(page, 'weather=clear');
  await cmd(page, 'tick freeze');
  return errors;
}
/** The whole page again, from the save. */
async function again(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload({ timeout: 150000 });
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  await cmd(page, 'tick freeze');
  await step(page, 2);
}
/** Go to the nearest vein of a good, and up to it as near as you can walk: gives its `{ id, all, left }`. */
async function toVein(page, good) {
  await cmd(page, `vein ${good}`);
  await step(page, 2);
  return page.evaluate((g) => {
    const m = window.__meadow, P = m.player, off = (q) => Math.hypot(q.x - P.x, q.z - P.z), v = m.gather.veins.near.filter((q) => q.good === g).sort((a, b) => off(a) - off(b))[0];
    const D = off(v), ux = (v.x - P.x) / D, uz = (v.z - P.z) / D, free = (x, z) => m.geo.walkable(x, z) && !m.blockedAt(x, z);
    for (let d = 0; d < D && free(P.x + ux * 0.4, P.z + uz * 0.4); d += 0.1) { P.x += ux * 0.1; P.z += uz * 0.1; }
    P.rot = Math.atan2(ux, uz); return { id: v.id, all: v.all, left: v.left };
  }, good);
}
/** What one stroke gives, begun with E and ended with E. */
async function stroke(page, good) {
  const had = await have(page, good);
  await press(page, 'KeyE', 0.9);
  expect(await activity(page)).toBe('work');
  await press(page, 'KeyE', 0.5);
  expect(await activity(page)).toBe('free');
  return (await have(page, good)) - had;
}

test('gathering: a stroke gives 2 by hand, 4 with stone, 8 with steel, until the vein is used up', async ({ page }) => {
  const errors = await start(page);
  const v = await toVein(page, 'clay');
  expect(v.left).toBe(v.all);
  expect(await stroke(page, 'clay'), 'by hand').toBe(2);
  await cmd(page, 'item shovel-stone');
  expect(await stroke(page, 'clay'), 'with a stone shovel').toBe(4);
  await cmd(page, 'item shovel-steel');
  expect(await stroke(page, 'clay'), 'with a steel shovel').toBe(8);
  expect((await gather(page)).hand, 'the better one came into the hand by itself').toBe('shovel-steel');
  await press(page, 'KeyE', 13); // (a tap goes on by itself until nothing is left)
  expect(await activity(page)).toBe('free');
  expect(await have(page, 'clay')).toBe(v.all);
  noErrors(errors);
});

test('gathering: what is taken from the land stays taken after a reload; a felled tree stands again ten days later', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'item shovel-steel');
  await cmd(page, 'item axe-steel');
  const v = await toVein(page, 'clay');
  await press(page, 'KeyE', 13);
  expect(await have(page, 'clay')).toBe(v.all);
  const t = await page.evaluate(() => {
    const m = window.__meadow, P = m.player, off = (q) => Math.hypot(q.x - P.x, q.z - P.z);
    for (const t of m.trees().filter((q) => q.s > 0.8).sort((a, b) => off(a) - off(b)).slice(0, 80)) for (let k = 0; k < 8; k++) {
      const r = (t.br || 0.32) * t.s + 0.7, x = t.x + Math.sin(k * 0.785) * r, z = t.z + Math.cos(k * 0.785) * r; if (!m.geo.walkable(x, z) || m.blockedAt(x, z)) continue;
      P.x = x; P.z = z; P.rot = Math.atan2(t.x - x, t.z - z); for (let i = 0; i < 8; i++) m.tick(1 / 30);
      const g = m.gather.target; if (g && g.sort === 'tree') return { x: t.x, z: t.z, id: g.id, wood: g.left };
    }
    return null;
  });
  // (the woods are set out as the frames are drawn, not by the clock)
  const there = () => page.evaluate(async (t) => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); const m = window.__meadow; return { stands: m.trees().some((q) => Math.hypot(q.x - t.x, q.z - t.z) < 0.1), inTheWay: m.blockedAt(t.x, t.z), cut: t.id in m.store.veins.cut }; }, t);
  const vein = () => page.evaluate((id) => { const V = window.__meadow.store.veins; return { left: V.left[id], known: V.known.some((q) => q.id === id) }; }, v.id);
  expect(await there()).toEqual({ stands: true, inTheWay: true, cut: false });
  await press(page, 'KeyE', 8);
  expect(await have(page, 'wood')).toBe(t.wood);
  expect(await there()).toEqual({ stands: false, inTheWay: false, cut: true });
  await again(page);
  expect(await there(), 'after a reload').toEqual({ stands: false, inTheWay: false, cut: true });
  expect(await vein(), 'used up, and still among those you know').toEqual({ left: 0, known: true });
  expect([await have(page, 'wood'), await have(page, 'clay')]).toEqual([t.wood, v.all]);
  await cmd(page, 'day +10');
  await step(page, 6);
  expect(await there(), 'ten days later').toEqual({ stands: true, inTheWay: true, cut: false });
  expect((await vein()).left, 'a vein does not grow again').toBe(0);
  noErrors(errors);
});

test('gathering: the hardest gives way to steel alone; Q takes the next tool; a full backpack ends the work; what you put down you can pick up', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'item pick-stone');
  await toVein(page, 'obsidian');
  await step(page, 0.5);
  expect((await actions(page)).find((a) => a.id === 'gather')).toEqual({ id: 'gather', key: 'KeyE', label: 'Black glass: it takes a steel pick', disabled: true });
  await cmd(page, 'item pick-steel');
  await cmd(page, 'item axe-stone');
  const hands = []; for (let k = 0; k < 4; k++) { await press(page, 'KeyQ'); hands.push((await gather(page)).hand); }
  expect(hands, 'Q goes round, by way of empty hands').toEqual(['pick-stone', 'pick-steel', 'axe-stone', null]);
  expect(await stroke(page, 'obsidian')).toBe(8);
  await cmd(page, 'item stone 999'); // (every slot that is left: there is room for twelve more of the black glass)
  await press(page, 'KeyE', 2.8);
  expect(await activity(page)).toBe('free');
  expect(await have(page, 'obsidian'), 'one slot full').toBe(20);
  expect(await toastText(page)).toContain('full');
  // put the black glass down, some way off from the vein, and take it up again
  await page.evaluate(() => { const m = window.__meadow, P = m.player, a = P.rot + Math.PI; for (let d = 0; d < 6; d += 0.2) { const x = P.x + Math.sin(a) * 0.2, z = P.z + Math.cos(a) * 0.2; if (!m.geo.walkable(x, z) || m.blockedAt(x, z)) break; P.x = x; P.z = z; } P.rot = a; });
  await page.keyboard.press('KeyI');
  await page.click('#packGrid .slot[title="Black glass"]');
  await page.locator('#packInfo .btn', { hasText: 'Drop all' }).click();
  await page.keyboard.press('KeyI');
  expect([await have(page, 'obsidian'), (await gather(page)).heaps]).toEqual([0, 1]);
  await step(page, 0.5);
  expect((await gather(page)).target.sort).toBe('heap');
  await press(page, 'KeyE', 0.5);
  expect([await have(page, 'obsidian'), (await gather(page)).heaps]).toEqual([20, 0]);
  noErrors(errors);
});
