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
    await cmd(page, 'ride ' + kind); await step(page, 2); await page.keyboard.press('KeyE'); let at = await yaw(), way = 0; for (let i = 0; i < 14; i++) { await step(page, 0.5); const y = await yaw(); way += Math.abs(y - at); at = y; }
    expect(await activity(page), kind).toBe('free'); seen[kind] = await hidden(); expect(way, 'it turns once, by the shorter way: ' + kind).toBeLessThan(3.4);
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

test('the view: riding close by a wall you see yourself through it, and what you ride stays whole; from a boat nothing is left out', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'ride bicycle'); await step(page, 2);
  const view = () => inside(page, ['core/materials.js', 'systems/camera.js', 'systems/ride.js'], ([M, C, R]) => { const o = M.openView(), K = R.ride.kind; return { things: o.things, lens: o.thingsLens, back: C.rideCam.back, reach: Math.max(0, ...K.blocks.map(([, z, r]) => Math.abs(z) + r)), far: C.camView().dist }; });
  const on = await view(); expect(on.things, 'a window as wide as you').toBeGreaterThan(0.8); expect(on.back, 'beyond its hind wheel').toBeGreaterThan(on.reach); expect(on.lens, 'and not up to it').toBeLessThan(on.far - on.back - 0.7);
  await cmd(page, 'ride off'); await cmd(page, 'ride sailboat'); await step(page, 2); expect((await view()).things, 'its sail is no wall').toBe(0); noErrors(errors);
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

test('the view: in the thick of a wood the leaves before the lens open and it takes the clearer spot; for a photo nothing is left out', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 11');
  const r = await inside(page, ['systems/camera.js', 'systems/input.js', 'core/materials.js', 'world/vegetation.js', 'core/shape.js', 'core/render.js'], ([C, I, M, V, S, R]) => {
    const m = window.__meadow, P = m.player, spots = [], by = (x, z) => V.treeSpots.filter((t) => Math.abs(t.x - x) < 15 && Math.abs(t.z - z) < 15);
    // up to eight spots where a crown hangs before the lens as it stands of itself
    for (const t of V.treeSpots) { if (spots.length >= 8) break; if (Math.hypot(t.x - P.x, t.z - P.z) > 90 || spots.some((q) => Math.hypot(q.x - t.x, q.z - t.z) < 14)) continue; for (let k = 0; k < 6; k++) { const yaw = k * 1.05, x = t.x - Math.sin(yaw) * 5, z = t.z - Math.cos(yaw) * 5, y = S.heightAt(x, z), n = y > 0.3 ? C.leavesBefore(yaw, 0.3, 8.4, by(x, z), { x, y: y + 1.3, z }) : 0; if (n > 3.5) { spots.push({ x, z, yaw, n }); break; } } }
    let was = 0, is = 0, worse = 0; for (const q of spots) {
      P.slide = null; P.x = q.x; P.z = q.z; P.y = S.heightAt(q.x, q.z); Object.assign(I.camState, { yaw: q.yaw, pitch: 0.3, dist: 8.4 }); for (let i = 0; i < 45; i++) m.tick(0.1);
      const c = R.camera.position, d = Math.hypot(c.x - P.x, c.y - P.y - 1.3, c.z - P.z), n = C.leavesBefore(q.yaw, Math.asin((c.y - P.y - 1.3) / d), d, by(P.x, P.z), { x: P.x, y: P.y + 1.3, z: P.z }); was += q.n; is += n; if (n > q.n + 0.8) worse++;
    }
    // and on your way through a wood it does not go to and fro: ten seconds at a run
    const q = spots[0] || { x: P.x, z: P.z, yaw: 0 }; let turns = 0, at = ''; I.camState.yaw = q.yaw + Math.PI; for (let i = 0; i < 100; i++) { P.slide = null; P.x = q.x + Math.sin(q.yaw) * (0.4 * i - 20); P.z = q.z + Math.cos(q.yaw) * (0.4 * i - 20); P.y = S.heightAt(P.x, P.z); m.tick(0.1); const s = String(C.camView().spot); if (s !== at) { turns++; at = s; } }
    return { spots: spots.length, was, is, worse, turns, open: M.openView() };
  });
  expect(r.spots, 'woods to try it in').toBeGreaterThan(3); expect(r.is, 'fewer leaves before the lens than where it stood of itself: ' + JSON.stringify(r)).toBeLessThan(r.was * 0.62); expect(r.worse).toBe(0); expect(r.turns, 'how often it goes to another spot in ten seconds of running').toBeLessThan(5);
  expect(r.open.leaves, 'a way through the leaves to you').toBeGreaterThan(1.5); expect(r.open.lens, 'and none for metres before the lens').toBeGreaterThan(2.2); expect(r.open.things, 'what is built opens where it covers you').toBeGreaterThan(0.5); expect(r.open.figure).toBeGreaterThan(0.5);
  await page.keyboard.press('KeyP'); await step(page, 0.5); expect(await page.evaluate(() => document.body.classList.contains('photo-mode'))).toBe(true);
  const photo = await inside(page, ['core/materials.js'], ([M]) => M.openView()); expect([photo.leaves, photo.things, photo.figure], 'a photo shows all there is').toEqual([0, 0, 0]); noErrors(errors);
});

test('the view: with a wall close behind you it looks over your shoulder and not at the back of your head; the launch tower does not push it there', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 11');
  // in the old dome, your back to its shelves
  const at = (r) => inside(page, ['systems/camera.js', 'systems/input.js', 'core/render.js', 'world/observatory.js', 'core/shape.js'], ([C, I, R, O, S], r) => {
    const m = window.__meadow, P = m.player, p = O.domeSpot(r, 0), s = S.domeSite(); P.slide = null; m.travelTo(p.x, p.z, s.x, s.z); const yaw = Math.atan2(p.x - s.x, p.z - s.z); Object.assign(I.camState, { yaw, pitch: 0.3, dist: 8.4 }); for (let i = 0; i < 40; i++) m.tick(0.1);
    const c = R.camera, f = { x: 0, y: 0, z: 0 }, e = c.matrixWorld.elements; f.x = -e[8]; f.y = -e[9]; f.z = -e[10]; const h = { x: P.x - c.position.x, y: P.y + 0.95 - c.position.y, z: P.z - c.position.z }, d = Math.hypot(h.x, h.y, h.z), off = Math.acos((h.x * f.x + h.y * f.y + h.z * f.z) / d) * 180 / Math.PI; return { ...C.camView(), off, d, down: Math.asin(-f.y) * 180 / Math.PI };
  }, r);
  const wall = await at(3.6); expect(wall.tight, JSON.stringify(wall)).toBeGreaterThan(0.9); expect(wall.off, 'your head is not in the middle of it').toBeGreaterThan(16); expect(wall.down, 'nor does it look down on it').toBeLessThan(32);
  // the tower of the launch site between the lens and you
  await cmd(page, 'tp 83 748.7'); await step(page, 1); await cmd(page, 'build pad now'); await cmd(page, 'rocket 4'); await step(page, 1);
  const tower = await inside(page, ['systems/camera.js', 'systems/input.js', 'systems/build.js', 'world/rocketmodel.js', 'core/shape.js'], ([C, I, B, K, S]) => {
    const m = window.__meadow, P = m.player, s = B.builtOf('pad')[0], t = B.spotOn(s, ...K.PLACES.tower), a = Math.atan2(t.x - s.x, t.z - s.z); P.slide = null; P.x = t.x + Math.sin(a + 1.5) * 1.8; P.z = t.z + Math.cos(a + 1.5) * 1.8; P.y = S.heightAt(P.x, P.z); Object.assign(I.camState, { yaw: a + 1.5 + Math.PI, pitch: 0.3, dist: 6 }); for (let i = 0; i < 40; i++) m.tick(0.1); return C.camView();
  });
  expect(tower.tight, 'behind the tower: ' + JSON.stringify(tower)).toBeLessThan(0.1); expect(tower.dist).toBeGreaterThan(2.4); noErrors(errors);
});
