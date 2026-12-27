// The story of the 80 days: the rock in the sky and what it does (systems/doom.js, world/asteroid.js, world/meteors.js), the
// old observatory (world/observatory.js, ui/telescope.js), what to do now (features/goals.js), and the end (features/ending.js).
import { test, expect } from './harness.js';
import { open as go, step, press, actions, noErrors } from './helpers.js';

/** Into the world, in Low (what is tested here is the same in every quality, and it is there sooner), with a way to the game's own modules in the page: `mod('core/shape.js')`. (By the address each was loaded from: a server that has seen a file change adds a mark to it, and the plain address would be a second copy.) */
const open = async (page, query, hash) => {
  await page.addInitScript(() => { performance.setResourceTimingBufferSize(3000); if (!localStorage.getItem('stillwater-meadow')) localStorage.setItem('stillwater-meadow', JSON.stringify({ version: 3, settings: { quality: 'low' } })); window.mod = (file) => import(performance.getEntriesByType('resource').map((e) => e.name).find((u) => new URL(u).pathname.endsWith('/src/' + file)) || '/src/' + file); });
  return go(page, query, hash);
};

const cmd = (page, line) => page.evaluate((l) => String(window.__meadow.command(l)), line);
/** Something out of a module of the game: `fn(module, arg)`, run in the page. */
const from = (page, file, fn, arg) => page.evaluate(async ([file, fn, arg]) => { const m = await window.mod(file); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [file, fn.toString(), arg]);
const rock = (page) => from(page, 'systems/doom.js', (m) => { const d = m.doom; return { on: d.on, left: d.left, stage: d.stage, deg: d.size * 57.2958, up: d.dir.y, red: d.red, sea: m.seaLift(), struck: m.struck() }; });
const live = (page) => cmd(page, 'time live');

test('the rock: a star at first, a disc after four weeks, a quarter of the sky at the end; and none in the calm mode', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page); await step(page, 0.2);
  const seen = {}; for (const day of [1, 15, 35, 59, 80]) { await cmd(page, `doom ${day} 20.5`); await step(page, 0.3); seen[day] = await rock(page); }
  expect(seen[1].deg, 'only a star').toBeLessThan(0.02); expect(seen[15].stage).toBe(1); expect(seen[35].deg, 'a small disc').toBeGreaterThan(0.4); expect(seen[59].deg, 'as the moon').toBeGreaterThan(seen[35].deg); expect(seen[80].deg).toBeGreaterThan(36);
  expect(seen[80].red).toBeGreaterThan(0.9); expect(seen[1].red).toBe(0); expect(seen[1].sea, 'no high tides yet').toBe(0); expect(seen[80].left).toBeLessThan(0.1);
  // on the far side of the ball it is under your feet when it is over home
  const far = await page.evaluate(() => { const m = window.__meadow; m.command('tp 40S 180E'); m.tick(1 / 30); m.tick(1 / 30); return true; }); expect(far).toBe(true); expect((await rock(page)).up, 'below the horizon there').toBeLessThan(0);
  await cmd(page, 'doom off'); await step(page, 0.2); expect(await rock(page)).toMatchObject({ on: false, struck: false, deg: 0 }); expect(await page.locator('#rockMode').inputValue()).toBe('off');
  await cmd(page, 'doom on'); noErrors(errors);
});

test('its signs come on their days, each once: by day, a disc, the moon, two weeks, the first quake, and the last evening', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page); await step(page, 0.2);
  /** What is said in so many seconds after a line is typed. */
  const said = (line, secs) => page.evaluate(([line, secs]) => { const m = window.__meadow, el = document.getElementById('toast'), out = new Set(); el.textContent = ''; m.command(line); for (let i = 0; i < secs * 12; i++) { m.tick(1 / 12); if (i % 6 === 0 && el.textContent) out.add(el.textContent); } return [...out].join(' | '); }, [line, secs]);
  expect(await said('doom 10 9', 11), 'nothing new yet').not.toMatch(/star can be seen/);
  for (const [day, words] of [[11, 'can be seen by day'], [26, 'a small disc'], [46, 'as large as the moon'], [66, 'Two weeks are left']]) expect(await said(`doom ${day} 9`, 13), 'day ' + day).toContain(words);
  expect(await said('doom 12 9', 1) + (await said('doom 26 9', 12)), 'said once').not.toContain('a small disc');
  expect(await said('quake', 11)).toContain('The ground was shaking');
  expect(await said('doom 80 15.4', 6)).toContain('It will not set again'); expect((await rock(page)).up).toBeGreaterThan(-0.13);
  noErrors(errors);
});

test('what to do now: one line at a time, done by doing it, and a page of it on O', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await step(page, 9);
  const line = page.locator('#goalLine span'), before = await line.textContent(); expect(before.length).toBeGreaterThan(5); expect(await page.locator('.goal').count(), 'never more than one').toBe(1);
  const now = await from(page, 'features/goals.js', (m) => m.goalNow().id); await from(page, 'features/goals.js', (m, id) => m.markGoal(id), now); await step(page, 5);
  expect(await line.textContent(), 'on to the next').not.toBe(before); expect(await from(page, 'features/goals.js', (m, id) => m.goalDone(id), now)).toBe(true);
  await press(page, 'KeyO', 0.5); await expect(page.locator('#goalsPanel')).toBeVisible(); await expect(page.locator('#goalsPanel .g-now h3')).toHaveText(await line.textContent()); await press(page, 'KeyO', 0.5); await expect(page.locator('#goalsPanel')).toBeHidden();
  // the night is asked for in the evening, not in the afternoon sun
  await cmd(page, 'need sleep 0.6'); const at = async (hour) => { await cmd(page, 'time ' + hour); await step(page, 5); /* (the clock on the screen goes there, it does not jump) */ return from(page, 'features/goals.js', (m) => m.goalNow().id); }; await cmd(page, 'goal star'); expect(await at(16), 'at four in the afternoon').not.toBe('sleep'); expect(await at(21), 'at nine in the evening').toBe('sleep');
  // where a thing of the land lies: the nearest vein there is, not a country that is rich in it
  const lies = await page.evaluate(async () => { const G = await window.mod('features/goals.js'), V = await window.mod('world/veins.js'), m = window.__meadow, p = m.player, out = {}; for (const key of ['clay', 'iron', 'coal', 'flax']) { let s = null; for (let i = 0; i < 600 && !s; i++) { s = G.landSpot(key); m.tick(1 / 30); } const v = V.nearestVein(p.x, p.z, key, 6); out[key] = [s && s.vein, v && Math.hypot(v.x - p.x, v.z - p.z) < 1050 ? v.id : null]; } return out; });
  for (const [key, [told, is]] of Object.entries(lies)) if (is) expect(told, key).toBe(is); expect(Object.values(lies).some((q) => q[1]), 'and there is one').toBe(true);
  // whoever is ahead finds the goal done
  await page.evaluate(() => window.__meadow.command('item steel 1')); await step(page, 1); expect(await from(page, 'features/goals.js', (m) => m.goalDone('steel'))).toBe(true);
  // the night is ticked off by having slept, not by feeling less tired
  const slept = () => from(page, 'features/goals.js', (m) => m.goalDone('sleep')); for (const v of [0.4, 0.9]) { await page.evaluate((v) => { window.__meadow.store.needs.sleep = v; }, v); await step(page, 0.7); } expect(await slept()).toBe(false);
  await page.evaluate(async () => { const S = await window.mod('features/sleep.js'); let over = false; S.sleep({ where: null, hours: 5 }).then(() => { over = true; }); for (let i = 0; i < 400 && !over; i++) { window.__meadow.tick(1 / 20); if (i % 10 === 0) await new Promise((q) => setTimeout(q, 0)); } }); expect(await slept(), 'after five hours of sleep').toBe(true);
  noErrors(errors);
});

test('something to eat: the first goal leads to a bush full of berries, with a glint over it and no flower in it; picked, its glint is gone and the way leads to the next one', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page); await step(page, 9);
  const bush = () => page.evaluate(async () => { const m = window.__meadow, W = await window.mod('world/wilds.js'), { world } = await window.mod('core/state.js'); let b; for (let i = 0; i < 200 && (b = W.nearestBerries(m.player.x, m.player.z)) === undefined; i++); const p = b && { x: b.x, z: b.z, s: b.s }; return b && { ...p, glint: world.ripeBushes(b.x, b.z).some((q) => q.x === b.x && q.z === b.z), flowers: (world.picks || []).filter((f) => Math.hypot(f.x - b.x, f.z - b.z) < 0.9 * b.s).length }; });
  const first = await bush(); expect(first, 'there are some within a few minutes of the start').toBeTruthy();
  await press(page, 'KeyO', 1); await expect(page.locator('#goalsPanel .g-now')).toContainText('with a glint over them'); await page.locator('#goalsBody .g-way .btn').click(); await step(page, 0.5);
  const mark = await from(page, 'features/waypoints.js', (m) => { const t = m.tracked(); return t && { id: t.id, name: t.name, x: t.x, z: t.z }; }); expect(mark).toMatchObject({ id: 'goal:eat', name: 'Berries' }); expect(Math.hypot(mark.x - first.x, mark.z - first.z)).toBeLessThan(1); await press(page, 'KeyO', 0.5);
  await cmd(page, `tp ${first.x + 1.3} ${first.z}`); await page.evaluate(() => { window.__meadow.player.rot = -Math.PI / 2; }); await step(page, 2); expect(await bush()).toMatchObject({ x: first.x, z: first.z, glint: true, flowers: 0 });
  expect((await actions(page)).map((a) => a.label)).toContain('Pick the berries'); await press(page, 'KeyE', 1.5); expect(await page.evaluate(() => window.__meadow.pack.count('item', 'berries'))).toBeGreaterThan(0);
  const next = await bush(); expect(next && Math.hypot(next.x - first.x, next.z - first.z), 'another one').toBeGreaterThan(1); expect(await from(page, 'core/state.js', (m, b) => m.world.ripeBushes(b.x, b.z).some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 0.1), first), 'nothing glints over a bare bush').toBe(false);
  noErrors(errors);
});

test('a boat is built where it is to float: first the way down to the sea, then a workbench there; and the mark goes with the goal', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page); await cmd(page, 'goal wheels'); await step(page, 0.7);
  const goal = () => from(page, 'features/goals.js', (m) => (m.goalNow() || {}).id), words = () => page.locator('#goalsPanel .g-now p').first().textContent(), way = () => page.evaluate(() => { const t = window.__meadow.store.track, p = window.__meadow.player; return t && { x: t.x, z: t.z, far: Math.hypot(t.x - p.x, t.z - p.z) }; });
  expect(await goal()).toBe('sea'); await press(page, 'KeyO', 0.5); expect(await words(), 'and why').toContain('where it is to float'); await page.locator('#goalsPanel .g-way .btn').click(); const first = await way(); expect(first.far, 'the sea is out of sight of home').toBeGreaterThan(300);
  // (the mark goes by the planet's rough picture while it is far off, and moves to where a boat can lie as you come near)
  for (let k = 0; k < 4 && (await goal()) === 'sea'; k++) { const to = await way(); if (to) await cmd(page, `tp ${to.x} ${to.z}`); await step(page, 2); }
  expect(await goal(), 'you stand by the sea').toBe('boat'); expect(await words()).toContain('must stand by a flat shore, within 150 m of the sea'); await page.locator('#goalsPanel .g-way .btn').click(); const shore = await way(); // (none if you stand on it already)
  if (shore) { expect(shore.far).toBeLessThan(1500); await cmd(page, `tp ${shore.x} ${shore.z}`); await step(page, 1); }
  const can = () => from(page, 'systems/recipes.js', (m) => m.recipeOf('sailboat').blocked()); await cmd(page, 'build bench now'); await step(page, 1.2);
  expect(await words()).toContain('At the workbench by the sea'); expect(await can(), 'a boat can be made there').toBe(null); await cmd(page, 'make sailboat'); await step(page, 1); expect(await goal(), 'and that is done').not.toBe('boat'); expect(await way(), 'its mark is gone').toBeFalsy();
  noErrors(errors);
});

test('the page of goals says how long the way takes with what you have, and which machine would make it shorter; what lies over the sea is called so; and where the winter is mild it is early spring before the calendar says so', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page); await step(page, 0.5);
  const r = await page.evaluate(async () => {
    const W = await window.mod('features/ways.js'), G = await window.mod('features/goals.js'), F = await window.mod('core/fold.js'), m = window.__meadow, own = W.landId(F.PLANET.home.lat, F.PLANET.home.lon), out = { lands: [], by: {} };
    for (const key of Object.keys(G.FAR)) { const L = G.landOf(key, undefined, undefined, 0); if (!L) continue; const s = F.spotOf(F.placeAt(L.lat, L.lon)); out.lands.push([key, L.land !== own, /over the sea, /.test(G.wayText(s))]); if (L.land !== own && L.far > 4000 && !out.far) out.far = { x: s.x, z: s.z, km: L.far / 1000 }; }
    for (const have of [[], ['sailboat'], ['sailboat', 'buggy'], ['sailboat', 'buggy', 'seaplane'], ['jet']]) { m.store.machines = have.map((kind, i) => ({ id: 900 + i, kind, fuel: 99 })); const w = W.theWay(out.far); out.by[have.join('+') || 'none'] = { by: w.by, hours: w.hours, next: w.next, says: W.wayTells(out.far) }; } m.store.machines = []; return out;
  });
  expect(r.lands.length).toBeGreaterThan(7); for (const [key, over, told] of r.lands) expect(told, key).toBe(over); expect(r.lands.some((q) => q[1]) && r.lands.some((q) => !q[1]), 'some here, some over the sea').toBe(true);
  expect(r.by.none.by, 'nobody walks over the sea').toBeNull(); expect(r.by.none.says).toContain('over the sea'); expect(r.by.sailboat.by).toBe('sailboat'); expect(r.by.sailboat.says).toMatch(/^With the sailing boat that is about .+, with a seaplane .+\.$/); expect(r.by['sailboat+buggy'].next, 'a buggy does not help there').toBe('seaplane');
  expect(r.by['sailboat+buggy+seaplane'].hours).toBeLessThan(r.by.sailboat.hours / 3); expect(r.by.jet.hours).toBeLessThan(r.by['sailboat+buggy+seaplane'].hours);
  const season = () => page.evaluate(() => window.__meadow.seasonState.nameHere); await cmd(page, 'season auto'); await cmd(page, 'doom 55 12'); await step(page, 1); expect(await season()).toBe('Winter'); await cmd(page, 'doom 67 12'); await step(page, 1); expect(await season(), 'leaves and flowers are out').toBe('Early spring');
  noErrors(errors);
});

test('the old dome on the hill: a path leads there; through its telescope you see the rock, and where things lie', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#21');
  const s = await page.evaluate(async () => { const S = await window.mod('core/shape.js'), d = S.domeSite(), H = S.HOME; return { far: Math.hypot(d.x - H.x, d.z - H.z), up: d.y - S.heightAt(H.x + H.R0 * 1.3, H.z), path: S.trailDist(d.x + Math.sin(d.turn) * 13, d.z + Math.cos(d.turn) * 13) }; });
  expect(s.far).toBeGreaterThan(280); expect(s.far).toBeLessThan(1560); expect(s.path, 'a path to its yard').toBeLessThan(4);
  await page.evaluate(async () => { const m = window.__meadow, O = await window.mod('world/observatory.js'), q = O.domeSpot(0.3, 2.1); m.player.x = q.x; m.player.z = q.z; for (let i = 0; i < 20; i++) m.tick(1 / 30); });
  const glass = () => from(page, 'ui/telescope.js', (m) => m.telescopeView()), days = page.locator('.tele-page.on .tele-words h2');
  await press(page, 'KeyE', 1); expect((await glass()).on).toBe(true); await expect(page.locator('body')).toHaveClass(/looking/); await expect(days, 'the days left').toHaveText('80 days');
  await page.keyboard.press('Enter'); await step(page, 1); const globe = await glass(); expect(globe.page).toBe(1); expect(globe.lands.length, 'where the things lie that you have not got at home').toBeGreaterThan(4); for (const q of globe.lands) { expect(q.far, q.key).toBeGreaterThan(1500); expect(q.far, q.key).toBeLessThan(40400); } expect(await page.locator('.tele-page.on li').count()).toBe(globe.lands.length); expect(await page.locator('.tele-page.on li', { hasText: ' on ' }).count(), 'what lies over the sea with the name of its land').toBeGreaterThan(2);
  await page.keyboard.press('Escape'); await step(page, 1); await cmd(page, 'doom 60'); await cmd(page, 'scope'); await step(page, 0.5); await expect(days, 'and on a later day').toHaveText('21 days'); await cmd(page, 'scope close'); await step(page, 1);
  expect(await from(page, 'features/goals.js', (m) => ['star', 'dome', 'scope'].map(m.goalDone))).toEqual([true, true, true]); expect(await page.evaluate(() => window.__meadow.activity.current)).toBe('free');
  noErrors(errors);
});

test('what comes after leads to its place too; and when all else waits or is done, once round the world', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'goal furnace'); await step(page, 5); const goal = () => page.evaluate(() => window.__meadow.goals.now), track = () => from(page, 'features/waypoints.js', (m) => m.tracked() && m.tracked().id);
  await press(page, 'KeyO', 1.5); const coal = page.locator('.g-next li').filter({ hasText: 'Find coal' }).locator('button'); await expect(coal).toContainText('Show me the way'); await expect(coal).toContainText(/To the .*, \d/); await coal.click(); await expect(page.locator('#goalsPanel'), 'the page goes: what it shows is out there').toBeHidden(); await press(page, 'KeyO', 1); await expect(page.locator('.g-now h3'), 'it goes up: that is what you are at').toHaveText('Find coal'); await expect(page.locator('#goalsBody .g-way .btn')).toHaveText('Shown on the compass'); await expect(coal).toHaveCount(0);
  expect(await track()).toBe('goal:coal'); await expect(page.locator('.g-next li').filter({ hasText: 'Show me the way' }).first(), 'the one before can be had back').toBeVisible(); await press(page, 'KeyO', 0.5); await step(page, 2); expect(await track(), 'and it stays').toBe('goal:coal');
  // the last thing of all: the voyage the book is named after
  await cmd(page, 'goal launch'); await step(page, 1); expect(((await goal()) || {}).id, 'nothing to fly with yet').not.toBe('round'); await cmd(page, 'ride jet'); await step(page, 1); await cmd(page, 'ride off'); await step(page, 1);
  await press(page, 'KeyO', 1); await expect(page.locator('#goalsPanel .g-now')).toContainText('Go once round the world'); await expect(page.locator('#goalsPanel .g-now')).toContainText('with the jet it takes less than one'); await press(page, 'KeyO', 0.5);
  await page.evaluate(() => { window.__meadow.store.round.done.push({ way: 'east', from: '', to: '', days: 0.2, on: 1 }); }); await step(page, 1.5); expect(await page.evaluate(() => window.__meadow.goals.all.find((g) => g.id === 'round').done)).toBe(true); noErrors(errors);
});

test('where a find lies: one place on every page while a mark leads there; the travel log and the keeper\'s globe put it on the compass', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'goal furnace'); await step(page, 5);
  const marked = () => from(page, 'features/waypoints.js', (m) => m.tracked() && { id: m.tracked().id, x: Math.round(m.tracked().x), z: Math.round(m.tracked().z) }), spot = () => from(page, 'features/goals.js', (m) => { const s = m.landSpot('iron'); return { x: Math.round(s.x), z: Math.round(s.z), way: m.wayText(s) }; });
  await press(page, 'KeyO', 1); await expect(page.locator('#goalsPanel .g-now')).toContainText('A star of light hangs over every find'); await page.locator('#goalsBody .g-way .btn').click(); await expect(page.locator('#goalsPanel')).toBeHidden(); await press(page, 'KeyO', 1); await expect(page.locator('#goalsBody .g-way .btn')).toHaveText('Shown on the compass'); await press(page, 'KeyO', 0.5);
  const at = await marked(); expect(at.id).toBe('goal:iron');
  // from somewhere else another vein may be nearer: the place stays the one you are being led to, on the page of goals, in the log and in the workshop
  await page.evaluate(() => { const m = window.__meadow, p = m.player; m.command(`tp ${Math.round(p.x - 240)} ${Math.round(p.z + 200)}`); }); await step(page, 6); const now = await spot(), on = await marked(); expect(now).toMatchObject({ x: on.x, z: on.z });
  await press(page, 'KeyJ', 2.5); const rows = page.locator('#heardList li'); await expect(rows.first()).toContainText('Iron ore'); await expect(rows.first()).toContainText(now.way); await expect(rows.first()).toContainText('Shown on the compass'); await expect(rows.first().locator('button')).toBeDisabled();
  const gone = () => from(page, 'systems/clock.js', (m) => m.daysGone()), second = rows.nth(1).locator('button'), name = await second.locator('.nm').evaluate((e) => e.firstChild.textContent); await second.click(); await step(page, 1); await expect(page.locator('#journal'), 'the log goes').toBeHidden(); expect((await marked()).id, name).toMatch(/^land:/); await press(page, 'KeyJ', 1.5); await expect(rows.filter({ hasText: name })).toContainText('Shown on the compass'); await press(page, 'KeyJ', 0.5);
  // through the telescope: choose a thing, and the one button shows the way; the days stand still meanwhile
  await cmd(page, 'scope'); await step(page, 0.5); const was = await gone(); await page.keyboard.press('Enter'); await step(page, 2); expect(await gone(), 'the days stand still').toBe(was); const go = page.locator('.tele-foot .op-go'); await expect(go).not.toHaveText('Show me the way');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await expect(go).toHaveText('Show me the way'); const chosen = await from(page, 'ui/telescope.js', (m) => { const v = m.telescopeView(); return v.lands[v.aim].key; }); await expect(page.locator('.tele-page.on li.on')).toHaveCount(1); await page.keyboard.press('Enter'); await step(page, 1);
  expect(await from(page, 'ui/telescope.js', (m) => m.telescopeOpen())).toBe(false); expect((await marked()).id).toBe('land:' + chosen); noErrors(errors);
});

test('a piece of it falls: near you but not on you, and leaves iron', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page); await cmd(page, 'doom 40 12'); await step(page, 0.3); await cmd(page, 'meteor'); await step(page, 9);
  const c = await page.evaluate(async () => { const m = window.__meadow, M = await window.mod('world/meteors.js'), c = M.cratersNear(m.player.x, m.player.z, 400)[0]; return c && { far: c.far, iron: c.iron, smoking: c.smoking }; });
  expect(c, 'a crater').toBeTruthy(); expect(c.far).toBeGreaterThan(45); expect(c.iron).toBeGreaterThanOrEqual(6); expect(c.iron).toBeLessThanOrEqual(12); expect(c.smoking).toBe(true);
  noErrors(errors);
});

test('the end of days: light, silence, a last page; and beginning again is day 1 with your journal', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page);
  await page.evaluate(() => { const m = window.__meadow; m.store.journal.perch = m.store.journal.perch || { n: 3, best: 31 }; m.command('endnow 3'); }); await step(page, 5);
  expect(await from(page, 'features/ending.js', (m) => m.endingView())).toMatchObject({ at: 'down', near: true, locked: true });
  await step(page, 12); await expect(page.locator('#ending .en-page h2')).toBeVisible(); await expect(page.locator('#ending [data-do=other]')).toBeVisible();
  expect(await page.locator('#ending .en-page dt').allTextContents()).toEqual(expect.arrayContaining(['How far you went', 'Of the rocket'])); await page.waitForTimeout(1200); await Promise.all([page.waitForNavigation({ timeout: 60000, waitUntil: 'commit' }), page.locator('#ending [data-do=again]').click()]);
  // (what it begins with stands in the browser's store before anything of the world is loaded again)
  let save = null; for (let i = 0; i < 30 && !save; i++) save = await page.evaluate(() => JSON.parse(localStorage.getItem('stillwater-meadow'))).catch(() => page.waitForTimeout(300)); // (asked in the very moment of the change of pages, the old one may still answer, and is gone)
  expect(new URL(page.url()).searchParams.get('seed'), 'the same land').toBe('1'); expect(save.days || 0, 'its first morning').toBe(0); expect(Object.keys((save.goals || { done: {} }).done || {})).toEqual([]); expect(save.journal.perch, 'your journal').toBeTruthy();
  noErrors(errors);
});

test('the end comes to you at a fire and in photo mode too; and a world that has outlived its day without the rock is spared for good', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page); const view = () => from(page, 'features/ending.js', (m) => m.endingView()), doing = () => page.evaluate(() => window.__meadow.activity.current), off = async () => { await cmd(page, 'doom 5 12'); await step(page, 0.5); expect(await view()).toBe(null); expect(await doing()).toBe('free'); };
  // at the lake's fire, with its dishes on the screen
  await page.evaluate(async () => { const C = await window.mod('features/campfire.js'), M = await window.mod('features/meals.js'), m = window.__meadow, c = m.geo.FIRE_SPOT; m.command(`tp ${c.x + 2} ${c.z}`); for (let i = 0; i < 20; i++) m.tick(1 / 20); m.command('endnow 60'); m.tick(1 / 20); const f = C.fireNear(m.player.x, m.player.z, 8, true); C.setFire(f, 10); M.sitByFire(f); m.tick(1 / 20); });
  expect(await doing(), 'sitting at it').toBe('rest'); await expect(page.locator('.fireside')).toBeVisible(); expect(await view()).toBe(null);
  await step(page, 14); expect(await view(), 'its last minute has begun').toMatchObject({ at: 'coming' }); expect(await doing(), 'and you have got up').toBe('free'); await expect(page.locator('.fireside')).toBeHidden(); await off();
  // looking through the camera
  await press(page, 'KeyP', 0.3); expect(await doing()).toBe('photo'); await cmd(page, 'endnow 3'); await step(page, 5); expect(await view()).toMatchObject({ at: 'down', near: true, locked: true }); await expect(page.locator('body')).not.toHaveClass(/photo-mode/); await expect(page.locator('#ending')).toBeVisible(); await expect(page.locator('#photoBar')).toBeHidden(); await off();
  // past its day in the calm mode, and then the rock is wanted again (in another world: the switch is one for all of them)
  await cmd(page, 'doom off'); await from(page, 'systems/clock.js', (m) => m.setDays(80.4)); await step(page, 0.5); await cmd(page, 'doom on'); await step(page, 1); expect(await view(), 'no end').toBe(null); expect(await rock(page)).toMatchObject({ on: false, struck: false });
  expect(await from(page, 'systems/clock.js', (m) => m.dayNow()), 'its days go on').toBe(81); expect(await page.evaluate(() => window.__meadow.store.settings.noRock)).toBe(false); expect(await page.locator('#rockMode').inputValue()).toBe('off'); expect(await page.locator('#rockMode option').first().evaluate((o) => o.disabled), 'and it cannot be switched on here').toBe(true); await expect(page.locator('#ending')).toHaveCount(0);
  noErrors(errors);
});

test('from the last page on, and to another world: a new planet, on its first day; and the end is called off if the clock is set back', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await live(page);
  await cmd(page, 'endnow 3'); await step(page, 5); expect((await from(page, 'features/ending.js', (m) => m.endingView())).at).toBe('down');
  await cmd(page, 'doom 5 12'); await step(page, 0.5); expect(await from(page, 'features/ending.js', (m) => m.endingView()), 'called off').toBe(null); await expect(page.locator('#ending')).toHaveCount(0); expect(await page.evaluate(() => window.__meadow.activity.current)).toBe('free');
  await cmd(page, 'endnow 2'); await step(page, 16); await expect(page.locator('#ending .en-page h2')).toBeVisible(); await page.waitForTimeout(1200);
  await page.locator('#ending [data-do=other]').click(); await page.waitForURL((u) => new URL(u).searchParams.get('seed') !== '1' && !new URL(u).searchParams.has('any'), { timeout: 60000, waitUntil: 'commit' }); // (which planet it is, is settled before anything of it is loaded)
  await page.waitForFunction(() => localStorage.getItem('stillwater-meadow')); noErrors(errors);
});

test('in the last three weeks others leave: a ship climbs over the horizon, one every two or three days, and none where there is no rock', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), gone = () => page.evaluate(() => window.__meadow.others.gone), toast = () => page.locator('#toast').textContent();
  const go = async (day, secs) => { await cmd(page, 'day ' + day); await cmd(page, 'time 23'); await step(page, secs); };
  await go(58, 60); expect(await gone(), 'none on day 58').toBe(0);
  await go(61, 4); expect(await gone()).toBe(1); await step(page, 9); expect(await toast()).toContain('it goes on climbing');
  await step(page, 60); expect(await gone(), 'and no other on the same evening').toBe(1);
  await go(64, 4); expect(await gone()).toBe(2);
  await cmd(page, 'doom off'); await go(70, 60); expect(await gone(), 'nobody has to go').toBe(2); await cmd(page, 'doom on');
  noErrors(errors);
});

test('your friend speaks of what you are at, each line once; and by herself of what is new to you both', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 11'); await cmd(page, 'goal wheels'); await step(page, 1); // (those up to the wheels are done: now for the sea)
  expect(await from(page, 'features/goals.js', (m) => m.goalNow().id)).toBe('sea');
  const beside = () => from(page, 'features/friend.js', (m) => { const p = window.__meadow.player; Object.assign(m.friend.st, { together: true, met: true, x: p.x + 1, z: p.z }); });
  const said = []; for (let i = 0; i < 6; i++) { await beside(); await press(page, 'KeyC', 0.3); said.push(await from(page, 'features/friend.js', (m) => m.friendView().said)); await step(page, 1); }
  expect(said.filter((s) => s.includes('Is it true that it does not stop')).length, said.join(' | ')).toBe(1);
  const told = () => page.evaluate(() => window.__meadow.wayTalk.told); await cmd(page, 'goto desert'); await step(page, 1); await beside();
  for (let i = 0; i < 24 && !(await told()).includes('in:desert'); i++) { await beside(); await step(page, 9); }
  expect(await told(), 'the first time in a desert').toContain('in:desert');
  noErrors(errors);
});

test('your friend is glad when you come home after days away, each time once; and says nothing of it after an hour', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'time 11'); await step(page, 1);
  const said = () => from(page, 'features/friend.js', (m) => m.friendView().said), go = (days) => page.evaluate(async (d) => { const C = await window.mod('systems/clock.js'), p = window.__meadow.player, h = { x: p.x, z: p.z }; window.__meadow.travelTo(h.x + 2600, h.z); for (let i = 0; i < 60; i++) window.__meadow.tick(1 / 30); C.setDays(C.daysGone() + d); window.back = h; }, days);
  const home = async () => { await page.evaluate(async () => { const { friend } = await window.mod('features/friend.js'), h = window.back; window.__meadow.travelTo(h.x, h.z); Object.assign(friend.st, { x: h.x + 5, z: h.z, together: false }); }); const heard = []; for (let i = 0; i < 24; i++) { await step(page, 0.5); const s = await said(); if (s && !heard.includes(s)) heard.push(s); } return heard.join(' | '); };
  await page.evaluate(async () => { const { friend } = await window.mod('features/friend.js'), p = window.__meadow.player; Object.assign(friend.st, { x: p.x + 5, z: p.z, met: true }); }); await step(page, 2);
  await go(0.05); expect(await home(), 'an hour is nothing').not.toMatch(/back!|There you are/);
  await go(3); expect(await home()).toContain('You are back! Three days: I have counted them.');
  await go(1); const again = await home(); expect(again, 'and the next time in other words').toMatch(/There you are|You are back/); expect(again).not.toContain('counted');
  noErrors(errors);
});

test('a mark leads to a find that is there, and stays on it; it waits while you go to a place of your own choice, and is back when you get there', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'goal furnace'); await step(page, 5); await press(page, 'KeyO', 1); await page.locator('#goalsBody .g-way .btn').click(); await press(page, 'KeyO', 0.5);
  /** The mark, and how far from it the nearest iron lies that there is. */
  const seen = () => page.evaluate(async () => { const W = await window.mod('features/waypoints.js'), V = await window.mod('world/veins.js'), T = W.tracked(), v = T && V.nearestVein(T.x, T.z, null, 1); return T && { id: T.id, name: T.name, x: T.x, z: T.z, off: v && v.good === 'iron' ? Math.hypot(v.x - T.x, v.z - T.z) : 999 }; });
  await expect.poll(async () => { await step(page, 0.5); return (await seen()).off; }, { timeout: 40000, message: 'on a find, not in the midst of a wide country' }).toBeLessThan(1); const first = await seen(); expect(first.id).toBe('goal:iron');
  // half the way there it is still the same one
  await page.evaluate(([x, z]) => { const p = window.__meadow.player; window.__meadow.command(`tp ${Math.round((p.x + x) / 2)} ${Math.round((p.z + z) / 2)}`); }, [first.x, first.z]); await step(page, 6); expect(Math.hypot((await seen()).x - first.x, (await seen()).z - first.z), 'it stays').toBeLessThan(1);
  // a place of your own, two hundred metres off
  const own = await page.evaluate(async () => { const W = await window.mod('features/waypoints.js'), p = window.__meadow.player, S = await window.mod('core/shape.js'), l = S.landNear(p.x + 160, p.z + 120), q = { x: l.x, z: l.z }; W.track({ id: 'spot:mine', name: 'Your old camp', ...q }); return q; }); await step(page, 1); expect((await seen()).id).toBe('spot:mine');
  await cmd(page, `tp ${own.x} ${own.z}`); await step(page, 1.5); await expect(page.locator('#toast')).toContainText('You have reached your old camp. On to the iron ore, '); const back = await seen(); expect(back.id).toBe('goal:iron'); expect(Math.hypot(back.x - first.x, back.z - first.z), 'and to the same find').toBeLessThan(1);
  // and when you come back the next day it is where it was, not in the midst of the country
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await page.reload({ timeout: 150000 }); await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 }); await step(page, 0.5); let far = 0; for (let i = 0; i < 12; i++) { const s = await seen(); expect(s.id).toBe('goal:iron'); far = Math.max(far, Math.hypot(s.x - first.x, s.z - first.z)); await step(page, 1); } expect(far, 'it has not moved').toBeLessThan(2);
  noErrors(errors);
});

test('over the sea the way begins at your boat: there the mark leads first, and to the land beyond once you are aboard', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await step(page, 1);
  const seen = () => page.evaluate(async () => { const W = await window.mod('features/waypoints.js'), T = W.tracked(), p = window.__meadow.player, b = (window.__meadow.store.machines || [])[0]; return T && { id: T.id, name: T.name, far: Math.hypot(T.x - p.x, T.z - p.z), boat: b ? Math.hypot(T.x - b.x, T.z - b.z) : null }; });
  const key = await page.evaluate(async () => { const G = await window.mod('features/goals.js'), W = await window.mod('features/ways.js'), F = await window.mod('core/fold.js'); return Object.keys(G.FAR).find((k) => { const L = G.landOf(k), s = L && F.spotOf(F.placeAt(L.lat, L.lon)); return s && W.overSea(s) && G.showLand(k); }); }); expect(key, 'something lies over the sea').toBeTruthy();
  await step(page, 2); const none = await seen(); expect(none.id).toBe('land:' + key); expect(none.boat, 'no boat yet: it stands on the land itself').toBeNull(); expect(none.far).toBeGreaterThan(1500);
  await cmd(page, 'ride sailboat'); await step(page, 2); const aboard = await seen(); expect(aboard.id).toBe('land:' + key); expect(aboard.name, 'aboard it leads to the land').not.toBe('Your sailing boat'); expect(aboard.far).toBeGreaterThan(1500);
  await cmd(page, 'ride off'); await step(page, 3); expect(await seen(), 'you stand beside it: there is no way to show').toBeNull();
  await page.evaluate(() => { const h = window.__meadow.home; window.__meadow.travelTo(h.x + 60, h.z + 60); }); let home = null; for (let i = 0; i < 40 && !home; i++) { await step(page, 0.5); home = await seen(); } expect(home, 'away from it again').toMatchObject({ id: 'land:' + key, name: 'Your sailing boat' }); expect(home.boat).toBeLessThan(2); expect(home.far).toBeGreaterThan(60);
  await cmd(page, 'ride sailboat'); await step(page, 2); const again = await seen(); expect(again && again.id).toBe('land:' + key); expect(again.name, 'and aboard it goes on').not.toBe('Your sailing boat');
  noErrors(errors);
});

test('what you have asked the way to is what you are at, and the line says so; and so does what you gather; let go of, the first in the line is back', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'goal boat'); await cmd(page, 'ride sailboat'); await cmd(page, 'ride off'); await step(page, 1.5);
  const at = () => page.evaluate(async () => { const G = await window.mod('features/goals.js'); return G.goalNow().id; }), line = () => page.locator('#goalLine span').textContent(), first = await at(); expect(first).not.toBe('land-rubber');
  expect(await page.evaluate(async () => (await window.mod('features/goals.js')).showLand('rubber'))).toBe(true); await step(page, 1.2); expect(await at()).toBe('land-rubber'); expect(await line()).toBe('Bring back rubber'); await press(page, 'KeyO', 0.6); await expect(page.locator('.g-now h3')).toHaveText('Bring back rubber'); await press(page, 'KeyO', 0.5);
  // (beside the boat the mark waits till you are in it; from farther off it stands on the boat, and there it is let go of)
  expect(await page.evaluate(async () => { const W = await window.mod('features/waypoints.js'), m = window.__meadow; for (let i = 0; i < 4000 && W.tracked(); i++) { m.tick(1 / 60); if (i % 10 === 9) await new Promise((r) => setTimeout(r, 5)); } const h = m.home; m.travelTo(h.x + 60, h.z + 60); return W.tracked(); }), 'beside you it is reached').toBe(null); const led = () => page.evaluate(async () => (((await window.mod('features/waypoints.js')).tracked()) || {}).id); for (let i = 0; i < 40 && !(await led()); i++) await step(page, 0.5); expect(await led()).toBe('land:rubber');
  await page.evaluate(async () => { (await window.mod('features/waypoints.js')).track(null); }); await step(page, 1.2); expect(await at(), 'you did not want it any more').toBe(first);
  await page.evaluate(async () => { const { taken } = await window.mod('systems/taken.js'); taken.got.copper = (taken.got.copper || 0) + 8; }); await step(page, 1.2); expect(await at(), 'you are at it').toBe('land-copper');
  await page.evaluate(async () => { (await window.mod('features/goals.js')).showGoal('sail'); }); await step(page, 1.2); expect(await at()).toBe('sail'); const then = await page.evaluate(() => { window.__meadow.store.goals.done['land-copper'] = 1; const F = window.__meadow; return F.store.goals.at; }); expect(then).toBe('sail');
  noErrors(errors);
});

test('a find is chosen by the way there and home again: what the page told you of beside your workshop it still knows on an island', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'build bench now'); await step(page, 1);
  const spot = () => page.evaluate(async () => { const G = await window.mod('features/goals.js'), F = await window.mod('core/fold.js'), p = window.__meadow.player, w = G.landSpot('sand'); return w && { vein: w.vein || null, far: F.wayFrom(p.x, p.z, w.x, w.z).far }; }), told = async () => { let w = null; for (let i = 0; i < 40 && !(w && w.vein); i++) { await step(page, 0.5); w = await spot(); } return w; };
  const near = await told(); expect(near && near.vein, 'sand by the workshop').toBeTruthy(); expect(near.far).toBeLessThan(3000); await cmd(page, 'ride sailboat'); await cmd(page, 'ride off'); await step(page, 1); // (you have a boat: the sea is no wall any more)
  await page.evaluate(async () => { const F = await window.mod('core/fold.js'), s = F.spotOf(F.placeAt(17.4, 10.7)); window.__meadow.travelTo(s.x, s.z); }); await step(page, 1); const land = await page.evaluate(async () => { const p = window.__meadow.player; return (await window.mod('core/shape.js')).continentAt(p.x, p.z).name; }), card = () => page.evaluate(() => (document.querySelector('.region-card .rc-name') || {}).textContent); for (let i = 0; i < 30 && (await card()) !== land; i++) await step(page, 0.5); expect(await card(), 'an isle says its name too').toBe(land); const away = await told(); expect(away.vein, 'the same one').toBe(near.vein); expect(away.far).toBeGreaterThan(3000);
  // and it is known after a reload
  expect(await page.evaluate(() => { const h = window.__meadow.store.veins.heard.sand; return h && [h.id, h.face >= 0]; })).toEqual([near.vein, true]);
  noErrors(errors);
});

test('a find that is marked for two reasons has one mark and one name, that of what it gives; and the first time, what it is good for is said, your rocket first', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'goal scope'); await step(page, 0.5); expect(await cmd(page, 'vein bauxite')).toContain('ed earth'); const said = []; for (let i = 0; i < 12; i++) { await step(page, 0.25); said.push(await page.locator('#toast').textContent()); }
  expect(said.join(' | ')).toMatch(/Red earth: aluminium ore\. For your rocket, .* and more\./);
  const marks = () => page.evaluate(() => { const c = document.getElementById('mapCanvas'), M = window.__meadow.map, near = 40 * M.scale + 12; return M.marks.filter((m) => (m.kind === 'vein' || m.kind === 'want') && Math.hypot(m.x - c.clientWidth / 2, m.y - c.clientHeight / 2) < near).map((m) => m.name); });
  await press(page, 'KeyM', 1.2); expect(await marks(), 'one name').toEqual(['Aluminium ore']); await press(page, 'KeyM', 0.5);
  await page.evaluate(async () => { const G = await window.mod('features/gather.js'), W = await window.mod('features/waypoints.js'), v = G.knownVeins()[0]; W.track({ id: 'land:bauxite', name: 'Aluminium ore', x: v.x + 9, z: v.z }); }); await press(page, 'KeyM', 1.2); expect(await marks(), 'the mark you follow stands for it').toEqual([]); await press(page, 'KeyM', 0.5);
  noErrors(errors);
});

test('the page of goals: each card that follows tells more, what you could build with what you carry is said; and the rocket\'s lands are on the globe once you have looked through the telescope', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await step(page, 1); await press(page, 'KeyO', 1); const more = page.locator('.g-next li').filter({ hasText: 'Tell me more' }).locator('button').first(), name = await more.locator('span').first().textContent();
  await more.click(); const open_ = page.locator('.g-next li button[aria-expanded="true"]'); await expect(open_).toContainText(name); await expect(open_).toContainText('Fold away'); await expect(page.locator('.g-more b')).toHaveText(name); expect((await page.locator('.g-more').textContent()).length, 'why, and how').toBeGreaterThan(name.length + 30); await open_.click(); await expect(page.locator('.g-more')).toHaveCount(0); await expect(page.locator('.g-could'), 'nothing to build with yet').toHaveCount(0); await press(page, 'KeyO', 0.5);
  const wanted = () => page.evaluate(() => window.__meadow.map.marks.filter((k) => k.kind === 'want').map((k) => k.name)); const globe = async () => { await press(page, 'KeyM', 0.6); if (await page.evaluate(() => window.__meadow.map.curl) < 1) { await page.click('#mapGlobe'); await expect.poll(async () => { await step(page, 0.3); return page.evaluate(() => window.__meadow.map.curl); }, { timeout: 20000 }).toBe(1); } }; await globe(); expect(await wanted(), 'nobody has told you yet').toEqual([]); await press(page, 'KeyM', 0.5);
  await cmd(page, 'goal scope'); await cmd(page, 'build bench now'); for (const [id, n] of Object.entries(await from(page, 'systems/recipes.js', (m) => m.recipeOf('skates').cost))) await cmd(page, `item ${id} ${n}`); await step(page, 1.5); await press(page, 'KeyO', 1); await expect(page.locator('.g-could')).toContainText('You have what it takes to build the skates'); await press(page, 'KeyO', 0.5);
  await globe(); await expect.poll(async () => { await step(page, 1); return (await wanted()).length; }, { timeout: 40000 }).toBeGreaterThan(3); expect(await wanted()).toContain('Clean ice');
  noErrors(errors);
});
