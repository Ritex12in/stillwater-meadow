// The rocket (features/rocket.js, features/launch.js): its sections and the place it stands on, trying the engine out, and thinking
// better of it in the middle of the count. (The whole way there from bare goods, the flight and the next planet: game.spec.js.)
import { readFileSync } from 'node:fs';
import { test, expect } from './harness.js';
import { open, step, teleport, press, activity, noErrors } from './helpers.js';

/** What the game writes down while it works at the hull (the first test begins with it, and sees at its end that this is what is written). */
const UNDER_WAY = { days: 2.5, built: [{ id: 1, kind: 'pad', face: 0, a: 100, b: 100, turn: 0, jobs: [{ r: 'rocket-hull', n: 1, left: 5, of: 1, c: { aluminium: 60, seal: 12 } }] }], rocket: { done: ['pad'], tries: 0, good: 0, broken: false } };
const GEN = +/WORLD_GEN = (\d+)/.exec(readFileSync(new URL('../src/systems/save.js', import.meta.url), 'utf8'))[1]; // (a save of another make of the land is cleared)
/** The game with a way to its own modules, `await __mod('systems/build.js')`, and nobody gets hungry in it. In Low, which is there in half the time and goes by the same rules; without the picture in the ship's round window (the planet is painted for it, which takes seconds: game.spec.js looks out of it). */
async function start(page, save = {}) {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('stillwater-meadow')) localStorage.setItem('stillwater-meadow', JSON.stringify(s));
    const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (...a) { return this.classList.contains('la-sky') ? null : get.apply(this, a); };
    performance.setResourceTimingBufferSize(4000);
    window.__mod = (...names) => { const all = performance.getEntriesByType('resource').map((e) => e.name); return Promise.all(names.map((n) => import(all.find((u) => u.includes('/src/' + n)) || '/src/' + n))); };
  }, { version: 3, seed: 1, seedText: '1', gen: GEN, settings: { quality: 'low' }, ...save });
  const errors = await open(page, 'weather=clear');
  await page.evaluate(async () => (await window.__mod('systems/needs.js'))[0].setCalm(true));
  return errors;
}
const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
const rocket = (page) => page.evaluate(() => window.__meadow.rocket);
const give = (page, goods) => page.evaluate(async (g) => { const [I] = await window.__mod('systems/items.js'); for (const id in g) if (I.give(id, g[id]) !== g[id]) throw new Error('No room for ' + id); }, goods);
const have = (page, ...ids) => page.evaluate(async (list) => { const [I] = await window.__mod('systems/items.js'); return list.map((id) => I.have(id)); }, ids);
const day = (page) => page.evaluate(async () => (await window.__mod('systems/clock.js'))[0].daysGone());
/** So many hours go by at once, as in a night slept through. */
const hours = async (page, h) => { await page.evaluate(async (n) => { const [C] = await window.__mod('systems/clock.js'); C.setDays(C.daysGone() + n / 24); }, h); await step(page, 0.2); };
/** What features/rocket.js answers: `ask(page, 'heldUp', 'hull')`. */
const ask = (page, what, ...a) => page.evaluate(async ([q, b]) => (await window.__mod('features/rocket.js'))[0][q](...b), [what, a]);
/** How far the launch is, or null. (The game fetches it only when you climb in: before that it is not asked for, or there would be two of it.) */
const launch = (page) => page.evaluate(async () => { if (!performance.getEntriesByType('resource').some((e) => e.name.includes('/src/features/launch.js'))) return null; const v = (await window.__mod('features/launch.js'))[0].launchView(); return v && { at: v.at, part: v.part, ending: v.ending }; });
/** The game goes on till the try is over, and the day too that a burst takes. */
async function tried(page) { for (let i = 0; i < 80 && (await page.evaluate(async () => window.__meadow.rocket.trying || (await window.__mod('systems/needs.js'))[0].busy())); i++) await step(page, 0.5); await step(page, 0.3); }
/** The game goes on till the launch has come so far (or is over: `null`). */
async function till(page, at, secs = 40) {
  for (let i = 0; i < secs * 4; i++) { const v = await launch(page); if (at === null ? !v : v && v.at === at) return v; await step(page, 0.25); await page.waitForTimeout(60); }
  throw new Error(`The launch never came to ${at}: ${JSON.stringify(await launch(page))}`);
}

test('rocket: sections go up in their order, the launch site can be moved till the hull is begun, and work goes on over a reload', async ({ page }) => {
  const errors = await start(page, UNDER_WAY);
  // the page was loaded in the middle of the work on the hull: it goes on from where it was, wherever you are, and is done when its hours are over
  const then = await rocket(page); expect(then).toMatchObject({ site: true, done: ['pad'], job: 'hull' }); expect(then.left).toBeGreaterThan(3.5); expect(then.left).toBeLessThanOrEqual(5);
  await hours(page, 5.1); expect(await rocket(page)).toMatchObject({ site: true, done: ['pad', 'hull'], job: null }); expect(await ask(page, 'canMove'), 'the ship stands on it').toBe(false);
  // and now from the beginning
  await cmd(page, 'rocket 0'); expect(await rocket(page), 'the stakes and the rope, and nothing on them').toMatchObject({ done: [], job: null }); await give(page, { aluminium: 60, seal: 12 });
  // nothing before the pad, whatever you have with you
  const order = (id) => page.evaluate(async (q) => (await window.__mod('features/workshop.js'))[0].order('rocket-' + q, 1), id);
  expect(await order('hull'), 'the hull before there is a pad').toContain('First: pad and tower');
  expect(await ask(page, 'heldUp', 'pad')).toBeNull(); expect(await have(page, 'aluminium', 'seal'), 'nothing is taken for it').toEqual([60, 12]);
  // the site is taken up; let be, it stands where it stood
  await cmd(page, 'rocket 1'); const was = await rocket(page); expect(was).toMatchObject({ site: true, done: ['pad'] });
  expect(await ask(page, 'canMove')).toBe(true); expect(await ask(page, 'movePad')).toBe(true); expect((await rocket(page)).site, 'in your hands').toBe(false);
  await press(page, 'Escape'); expect(await rocket(page)).toMatchObject({ site: true, x: was.x, z: was.z, done: ['pad'] });
  // taken up again, and set down on other level ground
  const spot = await page.evaluate(async ([x0, z0]) => {
    const [B] = await window.__mod('systems/build.js'), m = window.__meadow; let trips = 0;
    for (let r = 27; r < 700; r += r < 90 ? 3 : 15) for (let i = 0; i < 36; i++) {
      const x = x0 + Math.cos(i * 0.1745) * r, z = z0 + Math.sin(i * 0.1745) * r; if (!B.canStand('pad', x, z).ok) continue;
      if (r > 60) { if (++trips > 20) return null; m.travelTo(x, z); m.tick(1 / 30); if (!B.canStand('pad', x, z).ok) continue; } // (the trees farther off are known only when you are there)
      return { x, z, r, trips, dist: B.builtKind('pad').dist };
    } return null;
  }, [was.x, was.z]);
  expect(spot, 'other level ground').not.toBeNull(); await teleport(page, spot.x, spot.z + spot.dist, 0, -1); await step(page, 0.5); expect(await ask(page, 'movePad'), 'taken up from afar').toBe(true); await step(page, 0.3);
  expect(await page.evaluate(async () => (await window.__mod('systems/build.js'))[0].placing())).toMatchObject({ kind: 'pad', ok: true }); await press(page, 'KeyE', 0.5);
  const now = await rocket(page); expect(now, 'the pad came along').toMatchObject({ site: true, done: ['pad'] }); expect(Math.hypot(now.x - spot.x, now.z - spot.z)).toBeLessThan(1.5); expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeGreaterThan(25);
  // the hull is begun: from now on it stays
  expect(await order('hull')).toBeNull(); expect(await have(page, 'aluminium', 'seal'), 'paid').toEqual([0, 0]);
  expect(await ask(page, 'canMove')).toBe(false); expect(await ask(page, 'movePad')).toBe(false); expect(await rocket(page)).toMatchObject({ site: true, job: 'hull' });
  expect(await ask(page, 'heldUp', 'tanks'), 'the tanks may follow it').toBeNull(); expect(await ask(page, 'heldUp', 'fuel'), 'the fuel goes in last').toBe('First: tanks, engine, heat shield, guidance, cabin and suits');
  await hours(page, 7); expect((await rocket(page)).left).toBeGreaterThan(4.6); expect((await rocket(page)).left).toBeLessThan(5.1);
  // what the game writes down of it is what this test began with
  const saved = await page.evaluate(async () => { (await window.__mod('systems/save.js'))[0].flush(); return JSON.parse(localStorage.getItem('stillwater-meadow')); }), pad = saved.built.find((b) => b.kind === 'pad'), [as] = UNDER_WAY.built;
  expect(saved.rocket).toMatchObject(UNDER_WAY.rocket); for (const k in as) expect(typeof pad[k], k).toBe(typeof as[k]); expect(pad.jobs).toMatchObject([{ ...as.jobs[0], left: expect.any(Number) }]); expect(typeof saved.days).toBe('number');
  noErrors(errors);
});

test('rocket: its page tells how long all of it still takes, above all the gas for the tanks; and while the pad or a station is at work the next goal takes its place', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'build windmill now'); await page.evaluate(() => { window.__meadow.player.rot += 1.6; }); await cmd(page, 'build splitter now'); await cmd(page, 'rocket 6'); await give(page, { glass: 12, cloth: 16, seal: 8, ration: 10, fuel: 40 }); await step(page, 0.5);
  const now = () => page.evaluate(() => (window.__meadow.goals.now || {}).id), foot = () => page.locator('#goalsPanel .g-next li').allInnerTexts(), said = (q) => page.locator(q).innerText();
  // the engine's try waits while the pad is at work, and the next thing to do steps forward
  await cmd(page, 'goal engine'); await step(page, 0.7); expect(await now()).toBe('test');
  await page.evaluate(async () => (await window.__mod('ui/rocketpanel.js'))[0].openRocketPanel()); await step(page, 0.3); expect(await said('#rocket .togo'), 'sixty hours of splitting, and the filling').toMatch(/2\.7 days of work left at least/i);
  await page.click('#rocket .tag[data-id="fuel"]'); await expect(page.locator('#rocket .rk-what h3'), 'its name can be clicked').toHaveText('Cold fuel');
  expect(await said('#rocket .rk-from')).toMatch(/60 hydrogen and 30 oxygen missing: 60 clean ice, and 60 h at the splitter \(a second one halves that\)/); expect(await said('#rocket .rk-costs'), 'and how much there is, not only that it is enough').toMatch(/40 \/ 20/);
  await page.click('#rocket .rk-way'); await step(page, 0.3); await expect(page.locator('#rocket')).toBeHidden(); expect(await page.evaluate(() => window.__meadow.store.track.id), 'the way to the ice').toBe('land:ice');
  await page.evaluate(() => { window.__meadow.player.rot += 1.6; }); await cmd(page, 'build splitter now'); await page.evaluate(async () => (await window.__mod('ui/rocketpanel.js'))[0].openRocketPanel()); await step(page, 0.3); expect(await said('#rocket .togo'), 'with two of them').toMatch(/1\.4 days/i); await page.click('#rocket .tag[data-id="fuel"]'); expect(await said('#rocket .rk-from')).toContain('30 h with your two');
  await page.click('#rocket .tag[data-id="cabin"]'); await press(page, 'Enter', 0.7); expect((await rocket(page)).job).toBe('cabin'); await press(page, 'Escape', 0.4);
  expect(await now(), 'the engine cannot be tried now').toBe('fuel'); await press(page, 'KeyO', 0.5); expect((await foot()).join(' | ')).toMatch(/Try out the engine\s+There is work on the pad: 8 h to go/); await press(page, 'KeyO', 0.3);
  // the gas is a goal of its own, as soon as there is a splitter; once all of it is in the making it lets the others by
  await cmd(page, 'goal none'); await cmd(page, 'goal splitter'); await step(page, 0.7); expect(await now()).toBe('gas'); await press(page, 'KeyN', 0.6); expect(await said('#workPanel .wk-next'), 'all the ice it wants').toMatch(/0\/60/); await press(page, 'KeyN', 0.3);
  await give(page, { ice: 60 }); expect(await page.evaluate(async () => (await window.__mod('features/workshop.js'))[0].order('split', 30))).toBeNull(); await step(page, 0.7); expect(await now(), 'it goes on by itself').not.toBe('gas');
  noErrors(errors);
});

test('rocket: an engine that fails costs a day and what mends it, and once it has burned well the launch is safe', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'rocket 4'); expect(await ask(page, 'tryEngine'), 'not without fuel').toContain('You need'); await give(page, { fuel: 12, copperbar: 2, titaniumbar: 1 });
  // the first try bursts a pipe: a day goes by, and what mending takes. Nothing of the ship is lost
  let from = await day(page); expect(await ask(page, 'tryEngine', { bad: true })).toBeNull(); expect(await have(page, 'fuel'), 'a try burns fuel').toEqual([8]);
  await tried(page); expect(await rocket(page)).toMatchObject({ tries: 1, good: 0, broken: false, trying: false, done: ['pad', 'hull', 'tanks', 'engine'] });
  expect(await day(page), 'a day').toBeGreaterThan(from + 0.99); expect(await day(page)).toBeLessThan(from + 1.1); expect(await have(page, 'copperbar', 'titaniumbar')).toEqual([0, 0]);
  // the second as well, and nothing at hand to mend it with: it waits for that
  await ask(page, 'tryEngine', { bad: true }); await tried(page); expect(await rocket(page)).toMatchObject({ tries: 2, broken: true }); expect(await ask(page, 'tryEngine')).toBe('The engine has to be mended first');
  await give(page, { copperbar: 2, titaniumbar: 1 }); expect(await ask(page, 'mendEngine')).toBeNull(); expect(await have(page, 'copperbar', 'titaniumbar')).toEqual([0, 0]);
  // the third is good, and costs nothing but its fuel
  await page.evaluate(async () => { const [F] = await window.__mod('features/friend.js'), p = window.__meadow.player; Object.assign(F.friend.st, { x: p.x + 1.5, z: p.z + 1.5, together: true, met: true }); });
  from = await day(page); expect(await ask(page, 'tryEngine', { bad: false })).toBeNull(); await tried(page); expect(await rocket(page)).toMatchObject({ tries: 3, good: 1, broken: false, trying: false }); expect(await day(page)).toBeLessThan(from + 0.05); await step(page, 3.5); expect(await page.locator('#bubble').textContent(), 'your friend beside you has heard it').toContain('It works!');
  // away, and luck is as bad as it can be: this engine burns all the same
  await cmd(page, 'rocket 8'); const unlucky = () => page.evaluate(async () => { const [L] = await window.__mod('features/launch.js'), was = Math.random; Math.random = () => 0; try { L.launch(); } finally { Math.random = was; } });
  const hurry = () => page.evaluate(async () => (await window.__mod('features/launch.js'))[0].launchView().skip());
  await unlucky(); await till(page, 'count'); await hurry(); await till(page, 'ground'); await page.keyboard.press('Escape'); await till(page, 'page'); await page.locator('.la-page [data-do=stay]').click(); await till(page, null);
  // had it never burned well, it would go out at zero: a day more, and the ship stands
  await page.evaluate(async () => { (await window.__mod('systems/save.js'))[0].store.rocket.good = 0; }); await give(page, { copperbar: 2, titaniumbar: 1 }); from = await day(page);
  await unlucky(); await till(page, 'count'); await hurry(); await till(page, 'out'); await till(page, null); await step(page, 0.3); await tried(page);
  expect(await rocket(page)).toMatchObject({ ready: true, broken: false, shows: true }); expect((await rocket(page)).done.length).toBe(8); expect(await day(page), 'the day it cost').toBeGreaterThan(from + 0.99); expect(await activity(page)).toBe('free');
  noErrors(errors);
});

test('leaving from the middle of a wood: the camera finds a place and a way without leaves; the rock and its light stay till the ship is in the cloud; and all you carry comes along', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'doom 70 20'); await give(page, { grain: 3, axe: 1 });
  const wood = await page.evaluate(async () => {
    const [B, V, P, K, A] = await window.__mod('systems/build.js', 'world/vegetation.js', 'systems/pack.js', 'features/rocket.js', 'characters/animals.js'), m = window.__meadow, p = m.player, near = (x, z) => V.treeSpots.filter((t) => Math.hypot(t.x - x, t.z - z) < 45).length; let best = null;
    for (let x = -110; x <= 110; x += 6) for (let z = -110; z <= 110; z += 6) { const n = near(p.x + x, p.z + z); if ((!best || n > best.n) && B.canStand('pad', p.x + x, p.z + z, 0).ok) best = { x: p.x + x, z: p.z + z, n }; }
    B.setDown('pad', best.x, best.z, 0.4, { quiet: true }); P.add('flower', 1, '#f19cb7'); K.rocketHere(); Object.assign(A.animals.find((a) => a.kind === 'dog'), { tamed: true, name: 'Pepper', state: 'follow' }); m.travelTo(best.x + 10, best.z + 8); return best;
  });
  expect(wood.n, 'trees about the pad').toBeGreaterThan(12); await cmd(page, 'rocket 8'); await step(page, 1.5);
  const rock = () => page.evaluate(async () => { const [D] = await window.__mod('systems/doom.js'); return { on: D.doom.on, red: +D.doom.red.toFixed(3), left: +D.doom.left.toFixed(2), struck: D.struck() }; }), was = await rock(); expect(was.on).toBe(true); expect(was.red).toBeGreaterThan(0.1);
  await cmd(page, 'rocket launch good'); await expect(page.locator('.la-words')).toContainText('Pepper first'); await till(page, 'count');
  const [spots, crew, sum] = await page.evaluate(async () => { const [Q, K, C] = await window.__mod('features/launch.js', 'features/rocket.js', 'features/crew.js'); return [Q.launchSpots(), { n: K.flight.crew, pet: K.flight.pet }, C.account()]; });
  expect(spots.map((s) => s.leafy), `not among leaves, all the way: ${JSON.stringify(spots)}`).toEqual([0, 0]); expect(crew.pet, 'the dog looks out as well').toBeTruthy();
  expect(sum.along).toContainEqual(['flower', 1, 1, ['#f19cb7']]); expect(sum.along.some((q) => q[0] === 'item' && q[1] === 'grain' && q[2] === 3), 'the grain').toBe(true); expect(sum.along.some((q) => q[1] === 'axe'), 'the axe: ' + JSON.stringify(sum.along)).toBe(true);
  await page.evaluate(async () => (await window.__mod('features/launch.js'))[0].launchView().skip()); await till(page, 'ground'); await step(page, 1); expect(await rock(), 'it stands in the sky as it stood').toMatchObject({ on: true, red: was.red, struck: false });
  await page.keyboard.press('Escape'); await till(page, 'page'); await step(page, 0.3); expect((await rock()).on, 'and then it is behind you').toBe(false);
  const name = await page.evaluate(async () => (await window.__mod('systems/save.js'))[0].worldSeedText); await expect(page.locator('.la-small')).toContainText('its name, ' + name); await expect(page.locator('.la-page dl')).toContainText('all else you carry');
  await page.locator('.la-page [data-do=stay]').click(); await till(page, null); await expect(page.locator('#toast')).toContainText('You stayed'); await step(page, 0.3); expect((await rock()).on, 'and there it is again').toBe(true);
  noErrors(errors);
});

test('rocket: "Not yet" in the middle of the count, and everything stands as it did', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'rocket 8'); await give(page, { grain: 3 });
  await page.evaluate(async () => { const [K] = await window.__mod('features/rocket.js'), p = K.inWorld(5.5, 0, 7.6), o = K.inWorld(0, 0, 0), m = window.__meadow; m.travelTo(p.x, p.z, o.x, o.z); }); await step(page, 1);
  const all = () => page.evaluate(async () => {
    const [K, C, R, P, H] = await window.__mod('features/rocket.js', 'systems/clock.js', 'core/render.js', 'systems/pack.js', 'characters/player.js'), m = window.__meadow, v = m.rocket, S = K.rocketHere(), F = S.fire;
    return { done: v.done.length, ready: v.ready, tries: v.tries, broken: v.broken, shows: v.shows, balloon: v.balloon, day: +C.daysGone().toFixed(2), at: [m.player.x.toFixed(1), m.player.z.toFixed(1)], fov: R.camera.fov, you: !!H.hero.root.parent, seen: m.characters(), does: m.activity.current,
      pack: P.packSlots().filter(Boolean).map((q) => [q.type, q.key, q.n]), risen: K.flight.up, aboard: K.flight.crew, burns: !!F && F.flame.visible, smoke: F ? F.smoke.alive : 0, shakes: S.shaking > 0.01, page: !!document.getElementById('launch'), body: document.body.classList.contains('launching') };
  });
  const seen = () => page.evaluate(() => getComputedStyle(document.getElementById('compass')).opacity), clear = await seen(), was = await all(); expect(was).toMatchObject({ ready: true, you: true, balloon: true, burns: false, smoke: 0, page: false });
  // in through the plan at the pad, as you would
  await press(page, 'KeyE', 0.4); await expect(page.locator('#rocket')).toBeVisible(); await page.locator('#rocket [data-do=go]').click(); await till(page, 'count');
  expect(await all(), 'you are in it').toMatchObject({ you: false, does: 'launch', page: true, body: true, balloon: false });
  await expect.poll(seen, { message: 'and nothing else shows' }).toBe('0');
  // the engine burns already as you call it off
  await page.evaluate(async () => (await window.__mod('features/launch.js'))[0].launchView().skip()); for (let i = 0; i < 40 && !(await all()).burns; i++) await step(page, 0.1); await step(page, 0.5); expect((await all()).burns, 'it burns').toBe(true); expect((await all()).smoke, 'and smokes').toBeGreaterThan(5);
  await page.keyboard.press('Escape'); await till(page, null); await expect(page.locator('#launch')).toHaveCount(0); await step(page, 0.3);
  expect(await all()).toEqual(was); await page.mouse.move(500, 400); await page.mouse.move(520, 410); expect(clear).not.toBe('0'); await expect.poll(seen, { message: 'what shows on the screen is back' }).toBe(clear); // (it fades while you do nothing: ui/hud.js)
  noErrors(errors);
});
