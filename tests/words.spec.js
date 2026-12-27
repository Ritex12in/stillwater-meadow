// What the game says at the moments when it said nothing: before you faint, where fresh water is, what the rocket still takes of a thing, that one can fly;
// and that the birds are gone when your friend says so.
import { test, expect } from './harness.js';
import { open, noErrors } from './helpers.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
/** Let some seconds of play go by, a tenth at a time. */
const step = (page, secs) => page.evaluate((s) => { for (let i = 0; i < Math.round(s * 10); i++) window.__meadow.tick(0.1); }, secs);
/** Something out of the game's own modules: `fn([modules], arg)`, run in the page. */
const inside = (page, files, fn, arg) => page.evaluate(async ([files, fn, arg]) => { const all = performance.getEntriesByType('resource').map((e) => e.name), m = []; for (const f of files) m.push(await import(all.find((n) => n.includes('/src/' + f)))); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [files, fn.toString(), arg]);
/** Every message from now on, each once: `await said()`. */
async function hears(page) {
  await page.evaluate(() => { const t = document.getElementById('toast'), L = window.__said = []; new MutationObserver(() => { const s = t.textContent; if (s && L[L.length - 1] !== s) L.push(s); }).observe(t, { childList: true, characterData: true, subtree: true }); });
  return () => page.evaluate(() => window.__said.slice());
}

test('words: before you faint the game says so, what of yours helps, and else the way to fresh water; and an hour is left for it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), said = await hears(page); await cmd(page, 'time 12');
  // out in the meadow, 250 m or more from the lake, and nobody beside you
  const spot = await page.evaluate(() => { const m = window.__meadow, h = m.home; for (let r = 260; r < 900; r += 40) for (let a = 0; a < 6.28; a += 0.3) { const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (m.geo.walkable(x, z) && m.geo.heightAt(x, z) > 2) { m.travelTo(x, z); return { x, z, r }; } } return null; }); expect(spot, 'dry land').toBeTruthy();
  await step(page, 1); await cmd(page, 'need all 0.9'); await cmd(page, 'need water 0.2'); await step(page, 2); await page.waitForTimeout(50);
  const first = (await said()).join('\n'); expect(first).toMatch(/You are very thirsty\. Fresh water: to the [a-z-]+, [\d.]+ k?m\./);
  // it is there: the nearest shore of all the lakes, in that direction
  const q = await inside(page, ['features/meals.js', 'core/shape.js'], ([M, S]) => { const P = window.__meadow.player, w = M.freshBy(), L = S.lakesNear(P.x, P.z, 1700).map((l) => Math.hypot(l.x - P.x, l.z - P.z) * (1 - 1 / Math.max(1, l.t(P.x, P.z)))).sort((a, b) => a - b); return { d: Math.hypot(w.x - P.x, w.z - P.z), least: L[0], near: !!M.waterNear(w.x, w.z) || S.lakesNear(w.x, w.z, 60).some((l) => l.t(w.x, w.z) < 1.1) || !!S.riverNear(w.x, w.z) }; });
  expect(q.d, 'no lake lies nearer').toBeLessThan(q.least + 1); expect(q.near, 'there is water').toBe(true);
  // at nothing: what will happen, and what to do
  await cmd(page, 'need water 0'); await step(page, 2); await page.waitForTimeout(50); expect((await said()).join('\n')).toMatch(/Your head is swimming with thirst\. Drink now, or you will faint\. Fresh water: to the/);
  await step(page, 34); expect(await page.evaluate(() => window.__meadow.activity.current), 'three quarters of an hour later you are still on your feet').toBe('free');
  // with a full flask: that
  await cmd(page, 'need all 0.9'); await page.evaluate(() => { const m = window.__meadow; m.pack.add('flask'); m.needs.needs.water = 0.9; m.store.needs.sips = 3; }); await step(page, 1); await cmd(page, 'need water 0'); await step(page, 2); await page.waitForTimeout(50);
  expect((await said()).join('\n')).toMatch(/Your head is swimming with thirst\. F drinks from your flask\./);
  // and hunger, with something to eat
  await cmd(page, 'need all 0.9'); await cmd(page, 'item berries 6'); await step(page, 1); await cmd(page, 'need food 0'); await step(page, 11); await page.waitForTimeout(50); expect((await said()).join('\n')).toMatch(/You are faint with hunger\. F eats what you carry\./);
  noErrors(errors);
});

test('words: what the rocket still takes of a thing counts what you own, wherever it lies and whatever it has become, and not what has gone into something else', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), of = () => inside(page, ['features/goals.js'], ([G]) => { const g = G.goalsView().all.find((q) => q.id === 'land-bauxite'); return { done: g.done, of: g.of }; });
  const [none, all] = (await of()).of; expect(none).toBe(0); expect(all, 'the ore for the hull and the tanks').toBeGreaterThan(150);
  // gathered in all, and used for something else: not brought
  await page.evaluate((n) => { window.__meadow.store.veins.got.bauxite = n; }, all); await step(page, 1.2); expect((await of()).done, 'it is not there any more').toBe(false);
  // half of it as metal in a chest at home, twelve kilometres off; the rest on you
  await cmd(page, 'build chest now'); await step(page, 0.5);
  await page.evaluate(() => { const c = window.__meadow.store.built.find((b) => Array.isArray(b.slots)); c.slots[0] = { type: 'item', key: 'aluminium', n: 40 }; });
  await cmd(page, 'item bauxite 30'); await step(page, 1.2); expect((await of()).of[0], '40 bars are 80 ore').toBe(110);
  // and with a section of the ship standing, that is behind you
  await cmd(page, 'rocket 2'); await step(page, 1.2); const later = await of(); expect(later.of[0], 'the hull stands: its 120 are done').toBeGreaterThanOrEqual(all - 10 > 230 ? 230 : 190);
  noErrors(errors);
});

test('words: once you have held what a seaplane is made of there is a goal to build one, and with one of your own to fly it; it is done in the air', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), fly = () => inside(page, ['features/goals.js'], ([G]) => { const v = G.goalsView(), g = v.all.find((q) => q.id === 'fly'); return g && { says: g.says, done: g.done, skip: g.skip, now: v.now && v.now.id }; });
  await cmd(page, 'goal wheels'); await step(page, 1); expect((await fly()).now, 'not before you have the metal').not.toBe('fly');
  for (const id of ['bauxite', 'copper', 'sand']) await cmd(page, `item ${id} 2`); await page.evaluate(() => { const D = window.__meadow.store.goals.done; for (const id of ['sea', 'boat', 'sail', 'still', 'lab', 'windmill', 'splitter', 'gas']) D[id] = 1; }); await step(page, 1.5);
  let f = await fly(); expect([f.now, f.says, f.done]).toEqual(['fly', 'Build a seaplane, and fly', false]);
  await cmd(page, 'ride seaplane'); await step(page, 1.5); f = await fly(); expect([f.says, f.done]).toEqual(['Learn to fly', false]);
  await page.keyboard.down('KeyW'); await step(page, 22); await page.keyboard.up('KeyW'); expect(await page.evaluate(() => window.__meadow.ride.alt), 'in the air').toBeGreaterThan(12); expect((await fly()).done).toBe(true);
  noErrors(errors);
});

test('words: in the last two weeks the birds are gone, as your friend says: no ducks on the lake, no songbirds on the fences', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 10'); await step(page, 3);
  const birds = () => inside(page, ['features/ducks.js', 'world/critters.js'], ([D, C]) => ({ ducks: D.duckState().ducks.filter((d) => d.g.visible).length, small: C.critterView().out.filter((c) => c.kind === 'bird').length }));
  const before = await birds(); expect(before.ducks, 'on the first day there are ducks').toBeGreaterThan(0);
  await cmd(page, 'doom 60 10'); await step(page, 3); expect((await birds()).ducks, 'on day 60 they are still there').toBeGreaterThan(0);
  await cmd(page, 'doom 68 10'); await step(page, 3); const after = await birds(); expect([after.ducks, after.small]).toEqual([0, 0]);
  noErrors(errors);
});
