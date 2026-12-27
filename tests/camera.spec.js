// The view on foot (systems/camera.js): what hides you, and what the camera must not stand in.
import { test, expect } from './harness.js';
import { open, activity, noErrors } from './helpers.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
/** Let some seconds of play go by, a tenth at a time. */
const step = (page, secs) => page.evaluate((s) => { for (let i = 0; i < Math.round(s * 10); i++) window.__meadow.tick(0.1); }, secs);
/** Something out of the game's own modules: `fn([modules], arg)`, run in the page. */
const inside = (page, files, fn, arg) => page.evaluate(async ([files, fn, arg]) => { const all = performance.getEntriesByType('resource').map((e) => e.name), m = []; for (const f of files) m.push(await import(all.find((n) => n.includes('/src/' + f)))); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [files, fn.toString(), arg]);

test('the view: when you have got off a machine it does not stand between you and the camera, unless you turn the view yourself', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), hidden = () => inside(page, ['systems/camera.js'], ([C]) => C.hiddenShare(window.__meadow.player)), seen = {}; await cmd(page, 'time 13');
  const yaw = () => inside(page, ['systems/input.js'], ([I]) => I.camState.yaw), turn = (by) => inside(page, ['systems/input.js'], ([I], by) => { I.camState.yaw += by; }, by);
  for (const kind of ['buggy', 'jet', 'supersonic', 'sailboat', 'seaplane']) {
    await cmd(page, 'ride ' + kind); await step(page, 2); await page.keyboard.press('KeyE'); await step(page, 5); expect(await activity(page), kind).toBe('free'); seen[kind] = await hidden();
  }
  for (const kind in seen) expect(seen[kind], 'behind the ' + kind + ': ' + JSON.stringify(seen)).toBeLessThan(0.06);
  // a hand on the mouse, and it is yours
  await cmd(page, 'ride jet'); await step(page, 2); await page.keyboard.press('KeyE'); await step(page, 0.6); await turn(0.5); const was = await yaw(); await step(page, 3); expect(await yaw(), 'it goes nowhere by itself then').toBeCloseTo(was, 4);
  noErrors(errors);
});

test('the view: at rest it drifts to and fro, and nothing you have built comes between you and it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 13'); await cmd(page, 'build furnace now'); await step(page, 1);
  const r = await inside(page, ['systems/camera.js', 'systems/input.js'], ([C, I]) => {
    // the furnace 50 seconds of drifting away from where the view stands
    const m = window.__meadow, P = m.player, it = m.store.built[m.store.built.length - 1]; P.slide = null; P.x = it.x + 2.6; P.z = it.z; Object.assign(I.camState, { yaw: -Math.PI / 2 - 0.9, dist: 8, pitch: 0.2 }); const from = I.camState.yaw; let hidden = 0, on = 0, back = 0;
    for (let s = 0; s < 130; s++) { for (let i = 0; i < 10; i++) m.tick(0.1); hidden = Math.max(hidden, C.hiddenShare(P)); const w = C.camView().way; if (w > 0.8) on++; if (w < -0.8) back++; }
    return { hidden, on, back, rest: C.camView().rest, from };
  });
  expect(r.rest, 'at rest').toBeGreaterThan(0.9); expect(r.hidden, 'nothing before you, all the while: ' + JSON.stringify(r)).toBe(0); expect(r.on, 's it went the one way').toBeGreaterThan(10); expect(r.back, 's and the other').toBeGreaterThan(20); noErrors(errors);
});

test('the view: close by a furnace, zoomed in, the camera stands over it and not in it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 13'); await cmd(page, 'build furnace now'); await step(page, 1);
  const r = await inside(page, ['systems/camera.js', 'systems/input.js', 'core/render.js'], ([C, I, R]) => {
    const m = window.__meadow, P = m.player, it = m.store.built[m.store.built.length - 1]; let inIt = 0, over = 0;
    for (let k = 0; k < 8; k++) { const a = k * 0.785; P.slide = null; P.x = it.x + Math.sin(a) * 1.9; P.z = it.z + Math.cos(a) * 1.9; Object.assign(I.camState, { yaw: a + Math.PI, dist: 2.9, pitch: 0.2 }); for (let i = 0; i < 25; i++) m.tick(0.1); const c = R.camera.position; if (C.bulks.some((b) => b(c.x, c.y, c.z) !== null)) inIt++; over = Math.max(over, c.y - P.y); }
    return { inIt, over };
  });
  expect(r.inIt, 'in the furnace').toBe(0); expect(r.over, 'it did rise over it').toBeGreaterThan(2.2); noErrors(errors);
});
