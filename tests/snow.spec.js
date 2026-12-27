// Snow country: the light on the snow, what lies under it (core/materials.js snowLit, underSnow), the footprints of both of you (world/footprints.js), and calling your friend (features/waytalk.js).
import { test, expect } from './harness.js';
import { open as go, step, press, noErrors } from './helpers.js';

const open = async (page, query, hash) => {
  await page.addInitScript(() => { performance.setResourceTimingBufferSize(3000); if (!localStorage.getItem('stillwater-meadow')) localStorage.setItem('stillwater-meadow', JSON.stringify({ version: 3, taught: true, settings: { quality: 'low' } })); window.mod = (file) => import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + file))); });
  return go(page, query, hash);
};
const cmd = (page, line) => page.evaluate((l) => String(window.__meadow.command(l)), line);
/** Walk so many metres to the east, at a stroll, your friend beside you if they walk with you. */
const walk = (page, far) => page.evaluate((far) => { const m = window.__meadow, p = m.player, was = m.footprints().made; for (let i = 0; i < far / 0.055; i++) { p.x += 0.055; p.move = 1; m.tick(1 / 30); } return m.footprints().made - was; }, far);

test('a polar winter: light on the snow by day and none by night, low plants under it, footprints of both of you, and falling snow fills them', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=auto', ''); await cmd(page, 'doom off'); await cmd(page, 'day 67'); await cmd(page, 'tp 67.4N 1.2E'); await cmd(page, 'time 12.5'); await step(page, 6);
  const lit = () => page.evaluate(async () => (await window.mod('core/materials.js')).snowLitU.value);
  const lies = await page.evaluate(async () => { const M = await window.mod('world/snowmap.js'), p = window.__meadow.player; return M.snowMapAt(p.x, p.z); });
  expect(lies, 'so much snow lies there that low plants are under it').toBeGreaterThan(0.5); expect(await lit(), 'the sun on it').toBeGreaterThan(0.4);
  // what is low has a shader that knows of the snow: heather and reeds, ferns, clover, petals, mushrooms
  const under = await page.evaluate(async () => { const has = new Set(), { scene } = await window.mod('core/render.js'); scene.traverse((o) => { for (const m of o.isMesh ? [].concat(o.material) : []) if (m.customProgramCacheKey && /under/.test(m.customProgramCacheKey())) has.add(m.uuid); }); return has.size; });
  expect(under, 'kinds of low plants that lie under it').toBeGreaterThan(3);
  // the two of you, each with a row of their own
  await page.evaluate(async () => { const { friend } = await window.mod('features/friend.js'), p = window.__meadow.player; Object.assign(friend.st, { x: p.x - 1, z: p.z + 1, together: true, met: true }); }); await step(page, 1);
  const both = await walk(page, 14), alone = await page.evaluate(async () => { (await window.mod('features/friend.js')).friend.st.together = false; }).then(() => page.evaluate(async () => { const { friend } = await window.mod('features/friend.js'), p = window.__meadow.player; Object.assign(friend.st, { x: p.x + 300, z: p.z + 300 }); window.__meadow.tick(1 / 30); })).then(() => walk(page, 14));
  expect(alone, 'yours, a stride apart').toBeGreaterThan(14); expect(alone).toBeLessThan(36); expect(both, 'and theirs beside them').toBeGreaterThan(alone * 1.6);
  const shown = () => page.evaluate(() => window.__meadow.footprints().shown), lying = await shown(); await step(page, 8); expect(await shown(), 'they stay a while').toBeGreaterThan(lying * 0.6);
  await cmd(page, 'weather snow'); await step(page, 34); expect(await shown(), 'falling snow has filled them').toBeLessThan(lying * 0.2);
  await cmd(page, 'weather clear'); await cmd(page, 'time 23'); await step(page, 8); expect(await lit(), 'none by night').toBeLessThan(0.05);
  noErrors(errors);
});

test('C calls your friend: who hears you comes, and from farther off you are told where they are', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 11'); await step(page, 3);
  const put = (dx, dz) => page.evaluate(async ([dx, dz]) => { const { friend } = await window.mod('features/friend.js'), p = window.__meadow.player; Object.assign(friend.st, { x: p.x + dx, z: p.z + dz, state: 'idle', timer: 30, together: false, met: true, called: 0 }); friend.say('', 0.01); }, [dx, dz]);
  const far = () => page.evaluate(async () => { const { friend } = await window.mod('features/friend.js'), p = window.__meadow.player; return Math.hypot(friend.st.x - p.x, friend.st.z - p.z); });
  await put(9, 6); await press(page, 'KeyC', 0.4); expect(await page.locator('#bubble').textContent()).toContain('Coming!'); await step(page, 9); expect(await far(), 'and there they are').toBeLessThan(3.6);
  await put(150, 90); await press(page, 'KeyC', 0.4); expect(await page.locator('#toast').textContent()).toMatch(/too far off to hear you: to the .*\d+ m/);
  noErrors(errors);
});
