// The machines (systems/ride.js, machines/): a sea crossed while you sleep, and their lamps by night.
import { test, expect } from './harness.js';
import { open, activity, actions, toastText, noErrors } from './helpers.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
const hour = (page) => page.evaluate(() => window.__meadow.hour());
/** Let some seconds of play go by, a tenth at a time. */
const step = (page, secs) => page.evaluate((s) => { for (let i = 0; i < Math.round(s * 10); i++) window.__meadow.tick(0.1); }, secs);
const press = async (page, key, settle = 0.2) => { await step(page, 0.3); await page.keyboard.press(key); await step(page, settle); };
/** The clock runs, and it is this hour of the first day. */
const hourOf = (page, h) => page.evaluate((q) => { const m = window.__meadow; m.command('time live'); m.days.set((q - 7.6) / 24); m.command('time live'); }, h);
/** Something out of the game's own modules: `fn([modules], arg)`, run in the page. */
const inside = (page, files, fn, arg) => page.evaluate(async ([files, fn, arg]) => { const all = performance.getEntriesByType('resource').map((e) => e.name), m = []; for (const f of files) m.push(await import(all.find((n) => n.includes('/src/' + f)))); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [files, fn.toString(), arg]);

test('machines: with the sail up the boat goes on while you sleep or only sit, and before a coast it stops', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  await cmd(page, 'ride sailboat'); expect((await page.evaluate(() => window.__meadow.ride)).kind, 'aboard').toBe('sailboat');
  await hourOf(page, 22);
  // two spots out at sea with the wind well across: one with nothing but water for miles before the bow, one off a coast and heading for it, no further than the wind of this night will carry you
  const spots = await inside(page, ['core/shape.js', 'systems/ride.js', 'systems/clock.js', 'core/fold.js'], ([S, R, C, F]) => {
    const p = window.__meadow.player, K = R.kindOf('sailboat'), sea = (x, z) => S.seaAt(x, z) > 0.95, from = C.daysGone() * C.DAY;
    /** Straight on as the boat goes, along the ball: how far there is sea (9999: for 7 km and more), and is the boat at its end in eight hours? */
    const way = (x, z, a) => { for (let d = 0, t = from; d <= 7000; d += 60) { if (!sea(x, z)) return { d, tonight: t < from + 8 * C.DAY / 24 }; t += 60 / Math.max(0.1, K.onBy(x, z, a, t)); const dx = Math.sin(a) * 60, dz = Math.cos(a) * 60; a -= F.drift(x, z, dx, dz); x += dx; z += dz; } return { d: 9999 }; };
    let out = null, coast = null;
    for (let r = 1500; r < 9000 && !(out && coast); r += 500) for (let k = 0; k < 24; k++) {
      const b = k * Math.PI / 12, x = p.x + Math.sin(b) * r, z = p.z + Math.cos(b) * r; if (!sea(x, z)) continue;
      for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; if (K.onBy(x, z, a, from) < 5) continue; const { d, tonight } = way(x, z, a); if (d === 9999 && !out) out = { x, z, a }; else if (d > 1000 && tonight && !coast) coast = { x, z, a, d }; }
    }
    return { out, coast };
  });
  expect(spots.out, 'open sea').toBeTruthy(); expect(spots.coast, 'a coast to sail for').toBeTruthy();
  const put = (q) => inside(page, ['systems/ride.js'], ([R], a) => { R.boatTo(a.x, a.z, a.a); R.ride.up = R.ride.sail = 1; }, q);
  const now = () => inside(page, ['core/shape.js', 'systems/ride.js'], ([S, R]) => { const p = window.__meadow.player, x = p.x, z = p.z; let land = 0; while (land < 3000 && S.seaAt(x + Math.sin(p.rot) * land, z + Math.cos(p.rot) * land) > 0.95) land += 20; return { x, z, rot: p.rot, sea: S.seaAt(x, z), land, v: R.ride.v, up: R.ride.up, on: R.ride.on }; });
  const offer = async () => (await actions(page)).find((q) => q.id === 'sleep-sailing');
  const fit = async (sleep) => { for (const [what, k] of Object.entries({ food: 1, water: 1, warmth: 1, sleep })) await cmd(page, `need ${what} ${k}`); }; // (or thirst wakes you before the coast comes)
  // the night at sea
  await fit(0.3); await put(spots.out); await step(page, 5); const a = await now(); expect(a.v, 'under way').toBeGreaterThan(2);
  expect((await offer()).label).toBe('Sleep till morning, sailing on'); await press(page, 'KeyZ', 25);
  const b = await now(), h = await hour(page), far = Math.hypot(b.x - a.x, b.z - a.z);
  expect(b.on, 'still aboard').toBe(true); expect(h).toBeGreaterThan(7); expect(h).toBeLessThan(8.6); expect((await page.evaluate(() => window.__meadow.needs.needs)).sleep).toBeGreaterThan(0.9);
  expect(far, 'a night\'s way').toBeGreaterThan(1200); expect(far).toBeLessThan(7000); expect(b.sea).toBeGreaterThan(0.95); expect(b.up, 'the sail stands').toBe(1); expect(Math.cos(Math.atan2(b.x - a.x, b.z - a.z) - a.rot), 'straight ahead').toBeGreaterThan(0.95);
  // rested, you can let the hours go by awake as well
  await hourOf(page, 9); await fit(1); await put(spots.out); await step(page, 5); const c = await now(); expect((await offer()).label).toBe('Sail on for six hours'); await press(page, 'KeyZ', 25);
  const d = await now(); expect(Math.hypot(d.x - c.x, d.z - c.z), 'six hours\' way').toBeGreaterThan(700); expect(await hour(page)).toBeGreaterThan(14.4); expect(await activity(page)).toBe('ride');
  // off a coast: the sail is down, the land some hundred metres before the bow; and so near it the boat is not left to itself
  await hourOf(page, 22); await fit(0.3); await put(spots.coast); await step(page, 5); expect(await offer()).toBeTruthy(); await press(page, 'KeyZ', 25);
  const e = await now(); expect(e.up, 'the sail is down').toBe(0); expect(e.v).toBeLessThan(0.6); expect(e.land).toBeGreaterThan(200); expect(e.land).toBeLessThan(900); expect(await toastText(page)).toContain('land ahead');
  await inside(page, ['systems/ride.js'], ([R]) => { R.ride.up = R.ride.sail = 1; R.ride.v = 4; }); await fit(0.3); await step(page, 0.3); expect(await offer(), 'not so near the land').toBeFalsy();
  noErrors(errors);
});

test('machines: whoever goes on and comes home from the other side has been once round the world, whoever turns back has not', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  const lat = await inside(page, ['core/fold.js', 'core/shape.js'], ([F, S]) => F.latLon(S.HOME.x, S.HOME.z).lat), round = () => page.evaluate(() => window.__meadow.around);
  /** From place to place in the air, a second at each; a longitude, or [latitude, longitude]. */
  const by = async (places) => { for (const p of places) { const [a, o] = Array.isArray(p) ? p : [lat, p]; await inside(page, ['core/fold.js'], ([F], q) => { const s = F.spotOf(F.placeAt(...q)), P = window.__meadow.player; P.x = s.x; P.z = s.z; }, [a, o]); await step(page, 1.1); } };
  await cmd(page, 'tp home'); await step(page, 1.1); await cmd(page, 'fly 70 300'); expect(await activity(page)).toBe('ride');
  await by([20, 40, 60, 80, 60, 40, 20, 0]); expect((await round()).done, 'there and back is not round').toEqual([]);
  await by([20, 40, 60, 80, 100, 120, 140, 160, 180, -160, -140, -120, -100, -80, -60, -40, -20, 0]); let R = await round(); expect(R.done.map((v) => v.way)).toEqual(['east']); expect(R.told).toBe('Once, eastward, in an hour');
  await step(page, 1); expect((await page.evaluate(() => window.__meadow.discovery.view())).card, 'and it is said').toMatchObject({ name: 'Once round the world', sub: 'Eastward, in an hour' });
  // far out, and all at once at home again, on the other side of the lake: whoever is carried home has not gone round
  await by([20, 40, 60, 80, 100, 120, 140, -1]); expect((await round()).done.length, 'carried home').toBe(1);
  // a night under sail is one long step, and it counts: here beyond the far side, from 160 degrees east to 170 west
  await by([20, 40, 60, 80, 100, 120, 140, 160]); await inside(page, ['core/fold.js', 'systems/ride.js'], ([F, R], q) => { const s = F.spotOf(F.placeAt(...q)); R.boatTo(s.x, s.z, 1.5); }, [lat, -170]); await by([-150, -130, -110, -90, -70, -50, -30, -10, 0]); expect((await round()).done.map((v) => v.way), 'with a night under sail in it').toEqual(['east', 'east']);
  // over the pole, straight on, and home over the other
  await by([60, 80].map((a) => [a, 0]).concat([80, 60, 40, 20, 0, -20, -40, -60, -80].map((a) => [a, 180]), [-80, -60, -40, -20, 0, 20].map((a) => [a, 0]), [0])); R = await round(); expect(R.done.map((v) => v.way)).toEqual(['east', 'east', 'over']); expect(R.done[2]).toMatchObject({ from: 'north', to: 'south' });
  await page.keyboard.press('KeyJ'); await expect(page.locator('#roundList li')).toHaveCount(3); await expect(page.locator('#roundList li').last()).toContainText('Eastward');
  noErrors(errors);
});

test('machines: whoever leaves the game in the air begins again near there, beside the machine, with the fuel that was left; and the way round the world counts as far as that', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  const at = (a) => inside(page, ['core/fold.js', 'core/shape.js'], ([F, S], o) => { const s = F.spotOf(F.placeAt(F.latLon(S.HOME.x, S.HOME.z).lat, o)), P = window.__meadow.player; P.x = s.x; P.z = s.z; }, a);
  const lon = () => inside(page, ['core/fold.js'], ([F]) => F.latLon(window.__meadow.player.x, window.__meadow.player.z).lon), turn = () => page.evaluate(() => window.__meadow.around.turn);
  // a jet that has just left the ground by the lake
  await cmd(page, 'tp home'); await step(page, 1.1); await cmd(page, 'ride jet'); await step(page, 1.2); expect((await page.evaluate(() => window.__meadow.ride)).kind).toBe('jet');
  await inside(page, ['systems/ride.js'], ([R]) => { Object.assign(R.ride, { air: true, off: R.ride.t, alt: 300, v: 200 }); window.__meadow.player.y += 300; });
  for (const a of [20, 40, 60, 80, 100, 120, 140, 160, 180, -160, -140, -120, -100, -80, -60, -45]) { await at(a); await step(page, 1.1); }
  expect((await page.evaluate(() => window.__meadow.ride)).air, 'in the air').toBe(true); expect(await turn(), 'nearly round').toBeGreaterThan(300);
  // the save that is written now and then, in the air: as long as the game goes on it is the place where it last stood
  const kept = (leaving) => inside(page, ['systems/save.js', 'core/fold.js', 'core/shape.js'], ([V, F, S], l) => { const t = performance.now(); V.flush(l); const w = V.store.where; return { far: F.wayFrom(S.HOME.x, S.HOME.z, w.x, w.z).far, down: w.down || '', took: performance.now() - t }; }, leaving);
  expect(await kept(false)).toMatchObject({ down: '' }); expect((await kept(false)).far, 'by the lake').toBeLessThan(400);
  // the page is hidden, and shown again: it flies on
  const hidden = await kept(true); expect(hidden.down).toBe('jet'); expect(hidden.took, 'ms that it takes').toBeLessThan(1500); await step(page, 0.6); expect((await page.evaluate(() => window.__meadow.ride)).air, 'still in the air').toBe(true);
  // and closed
  await inside(page, ['systems/ride.js'], ([R]) => { R.ride.fuel = 33; }); const was = { lon: await lon(), turn: await turn() };
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await page.reload({ timeout: 150000 }); await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 }); await step(page, 2.4);
  const now = await inside(page, ['core/fold.js', 'core/shape.js', 'systems/ride.js', 'systems/save.js'], ([F, S, R]) => { const P = window.__meadow.player, it = R.machines().find((m) => m.kind === 'jet'); return { on: R.ride.on, off: Math.hypot(it.x - P.x, it.z - P.z), fuel: it.fuel, home: F.wayFrom(S.HOME.x, S.HOME.z, P.x, P.z).far, dry: S.walkable(P.x, P.z), y: P.y - S.heightAt(P.x, P.z) }; });
  expect(now, 'on your feet, on dry land').toMatchObject({ on: false, dry: true }); expect(now.off, 'beside it').toBeLessThan(14); expect(now.fuel, 'the fuel that was left').toBeCloseTo(33, 0); expect(now.home, 'far from the lake').toBeGreaterThan(3000);
  const gone = Math.abs((await lon()) - was.lon); expect(gone, 'near where it flew').toBeLessThan(30); expect((await page.evaluate(() => window.__meadow.around)).done, 'not home yet').toEqual([]);
  expect(await turn(), 'the way counts').toBeGreaterThan(was.turn - 31); expect(Math.abs(((await turn()) - was.turn) - ((await lon()) - was.lon)), 'as far as the place where it came down').toBeLessThan(1.5);
  noErrors(errors);
});

test('machines: by night their lamps are lit: a moored boat keeps its lantern, a buggy lights the way before it, and no light is added to the scene', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  const lights = () => page.evaluate(() => { const m = window.__meadow, p = m.player, L = m.lights(); return { glows: L.glows, beams: L.beams, throws: L.throws.map((q) => ({ lamp: q.lamp, ahead: (q.x - p.x) * Math.sin(p.rot) + (q.z - p.z) * Math.cos(p.rot), far: Math.hypot(q.x - p.x, q.z - p.z) })) }; });
  const real = () => inside(page, ['core/render.js'], ([R]) => { let n = 0; R.scene.traverse((o) => { if (o.isLight) n++; }); return n; }), count = await real();
  await cmd(page, 'time 13'); await cmd(page, 'ride buggy'); await step(page, 1); expect(await lights(), 'none by day').toMatchObject({ glows: 0, beams: 0, throws: [] });
  await cmd(page, 'time 22'); await step(page, 2); const on = await lights();
  expect(on.glows, 'four lamps').toBe(4); expect(on.throws.filter((q) => q.lamp).length).toBe(1); expect(on.throws.some((q) => !q.lamp && q.ahead > 4), 'light on the ground before it').toBe(true); expect(on.throws.every((q) => q.ahead > 0)).toBe(true);
  await press(page, 'KeyE', 3); expect((await lights()).glows, 'out when nobody is in it').toBe(0);
  // the boat: lit under way, and lit still when you have left it at the shore
  await cmd(page, 'ride sailboat'); await step(page, 2); expect((await lights()).glows, 'under way').toBe(1);
  await press(page, 'KeyE', 3); expect(await activity(page)).toBe('free'); const moored = await lights(); expect(moored.glows, 'and moored').toBe(1); expect(moored.throws.length).toBe(1); expect(moored.throws[0].far).toBeLessThan(30);
  await cmd(page, 'time 13'); await step(page, 1); expect((await lights()).glows).toBe(0);
  expect(await real(), 'as many lights in the scene as before').toBe(count);
  noErrors(errors);
});

test('machines: skates are offered at a stand wherever they go, on the path by the lake as on a trail, and not in the grass', async ({ page }) => {
  const errors = await open(page, 'weather=clear'); await cmd(page, 'need calm on'); await cmd(page, 'make skates'); await step(page, 2);
  const put = async () => (await actions(page)).filter((a) => a.id === 'ride-worn').map((a) => a.label), to = (at) => page.evaluate(([x, z]) => { const P = window.__meadow.player; P.x = x; P.z = z; }, at);
  const spots = await inside(page, ['core/shape.js'], ([S]) => {
    const m = window.__meadow, P = m.player, out = { path: null, trail: null, grass: null };
    for (let r = 2; r < 400; r += 3) for (let k = 0; k < 24; k++) { const x = P.x + Math.sin(k * 0.262) * r, z = P.z + Math.cos(k * 0.262) * r; if (!S.walkable(x, z) || m.blockedAt(x, z)) continue; const t = S.trailAt(x, z), p = S.pathAmt(x, z); if (!out.path && p > 0.95 && t < 0.05) out.path = [x, z]; if (!out.trail && t > 0.95 && p < 0.05) out.trail = [x, z]; if (!out.grass && t < 0.01 && p < 0.01 && r > 20) out.grass = [x, z]; }
    return out;
  });
  for (const k of ['path', 'trail']) { expect(spots[k], k).toBeTruthy(); await to(spots[k]); await step(page, 1); expect(await put(), `on the ${k}`).toEqual(['Put on the skates']); }
  await to(spots.grass); await step(page, 1); expect(await put(), 'in the grass').toEqual([]);
  noErrors(errors);
});
