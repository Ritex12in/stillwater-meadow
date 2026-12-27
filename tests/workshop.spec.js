// The workshop (src/systems/build.js, src/features/workshop.js, src/ui/workshop.js): a thing is set down for what it costs and
// taken down for the same, work goes on by the game's clock, a chest counts as at hand, and power is what the splitter runs on.
import { test, expect } from './harness.js';
import { open, step, press, actions, noErrors } from './helpers.js';

/** The game with a way to its own modules, `await __mod('systems/clock.js')`, and nobody gets hungry in it. */
async function start(page) {
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(4000);
    window.__mod = (...names) => { const all = performance.getEntriesByType('resource').map((e) => e.name); return Promise.all(names.map((n) => import(all.find((u) => u.includes('/src/' + n)) || '/src/' + n))); };
  });
  const errors = await open(page, 'weather=clear');
  await calm(page);
  return errors;
}
const calm = (page) => page.evaluate(async () => (await window.__mod('systems/needs.js'))[0].setCalm(true));
/** So many hours go by at once, as in a night slept through. */
const hours = async (page, h) => { await page.evaluate(async (n) => { const [C] = await window.__mod('systems/clock.js'); C.setDays(C.daysGone() + n / 24); }, h); await step(page, 0.4); };
const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
const have = (page, id) => page.evaluate((q) => window.__meadow.pack.count('item', q), id);
const give = async (page, goods) => { for (const id in goods) await cmd(page, `item ${id} ${goods[id]}`); };
const standing = (page) => page.evaluate(() => window.__meadow.store.built.map((it) => ({ kind: it.kind, x: +it.x.toFixed(1), z: +it.z.toFixed(1), jobs: (it.jobs || []).map((j) => [j.r, j.n]), out: { ...it.out }, slots: (it.slots || []).filter(Boolean).map((q) => [q.key, q.n]) })));
/** The whole page again, from the save. */
async function again(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload({ timeout: 150000 });
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  await calm(page);
  await step(page, 1);
}
/** With a ghost in your hands: look about, and walk on a little, until it can stand; then E. */
async function setItDown(page) {
  for (let i = 0; i < 60; i++) {
    const set = (await actions(page)).find((a) => a.id === 'build-set');
    expect(set, 'there is a ghost').toBeTruthy();
    if (!set.disabled) { await page.keyboard.press('KeyE'); await step(page, 0.7); return; }
    await page.evaluate((n) => { const m = window.__meadow, P = m.player; m.camState.yaw += 0.7; if (n % 9 === 8) for (let a = 0; a < 6.28; a += 0.5) { const x = P.x + Math.sin(a) * 4, z = P.z + Math.cos(a) * 4; if (m.geo.walkable(x, z) && !m.blockedAt(x, z)) { P.x = x; P.z = z; break; } } }, i);
    await step(page, 0.2);
  }
  throw new Error('found no place for it');
}
/** Stand before the nearest thing of a kind. */
const goTo = async (page, kind) => {
  await page.evaluate((k) => { const m = window.__meadow, P = m.player, it = m.store.built.filter((q) => q.kind === k).pop(), d = k === 'splitter' || k === 'furnace' ? 1.7 : 1.2; P.x = it.x + Math.sin(it.rot) * d; P.z = it.z + Math.cos(it.rot) * d; P.rot = it.rot + Math.PI; }, kind);
  await step(page, 0.5);
};

test('workshop: a bench is set down by its keys for what it costs, and gives all of it back', async ({ page }) => {
  const errors = await start(page);
  await give(page, { wood: 12, stone: 6 });
  await press(page, 'KeyN', 0.5);
  await expect(page.locator('#workPanel')).toBeVisible();
  await expect(page.locator('#workPanel .wk-tile.chosen'), 'it opens on what the goal asks for').toHaveAttribute('data-id', 'axe-stone');
  await expect(page.locator('#workPanel .wk-next'), 'and says why it stands at the top').toContainText('For your goal');
  await press(page, 'KeyN', 0.3); await cmd(page, 'goal scope'); await step(page, 0.7); await press(page, 'KeyN', 0.5); // (all goals before the workbench are done)
  await expect(page.locator('#workPanel .wk-tile.chosen'), 'and then on the next').toHaveAttribute('data-id', 'bench');
  await press(page, 'Enter', 0.4);
  await expect(page.locator('#workPanel'), 'the panel makes way for the ghost').toBeHidden();
  expect(await have(page, 'wood'), 'nothing is paid yet').toBe(12);
  await press(page, 'Escape', 0.3);
  expect((await actions(page)).some((a) => a.id === 'build-set'), 'Esc lets it be').toBe(false);
  await press(page, 'KeyN', 0.4);
  await press(page, 'Enter', 0.4);
  await setItDown(page);
  expect((await standing(page)).map((q) => q.kind)).toEqual(['bench']);
  await press(page, 'KeyM', 0.5); expect(await page.evaluate(() => window.__meadow.map.marks.filter((k) => k.kind === 'yard').map((k) => k.name)), 'it is on the map').toEqual(['Your workbench']); await press(page, 'KeyM', 0.3);
  expect([await have(page, 'wood'), await have(page, 'stone')], 'the cost is taken when it stands').toEqual([2, 0]);
  await goTo(page, 'bench');
  await press(page, 'KeyE', 0.4);
  await expect(page.locator('#workPanel')).toBeVisible();
  await press(page, 'KeyE', 0.3);
  await expect(page.locator('#workPanel'), 'E shuts what E opened').toBeHidden();
  await press(page, 'KeyE', 0.4);
  await page.click('#workPanel [data-do="down"]');
  await step(page, 0.3);
  expect(await standing(page)).toEqual([]);
  expect([await have(page, 'wood'), await have(page, 'stone')]).toEqual([12, 6]);
  noErrors(errors);
});

test('workshop: work goes on by the clock of the game, over a reload too, and waits for you when it is done', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'build furnace');
  await setItDown(page);
  await give(page, { iron: 6, coal: 3 }); await cmd(page, 'goal coal');
  await goTo(page, 'furnace');
  await press(page, 'KeyE', 0.4);
  await page.click('#workPanel .wk-tile[data-id="steel"]');
  const at = await page.locator('#workPanel .wk-tile[data-id="steel"]').boundingBox();
  for (let i = 0; i < 3; i++) await press(page, 'Enter', 0.2);
  expect(await page.locator('#workPanel .wk-tile[data-id="steel"]').boundingBox(), 'what you point at stays where it is').toEqual(at);
  expect((await standing(page))[0].jobs, 'three makings are one job').toEqual([['steel', 3]]);
  expect([await have(page, 'iron'), await have(page, 'coal')], 'paid when it is given').toEqual([0, 0]);
  await press(page, 'Escape', 0.3); await press(page, 'KeyN', 0.4); await expect(page.locator('#workPanel .wk-at.busy small'), 'the furnace is at it, in the strip of stations').toHaveText('3 h'); await expect(page.locator('#workPanel .wk-next'), 'what the goal asks for is under way: it is not said to be missing').not.toContainText('Steel'); await press(page, 'Escape', 0.3);
  await press(page, 'KeyO', 0.7); await expect(page.locator('#goalsPanel .g-now h3'), 'and the next goal has taken its place').not.toHaveText(/steel/); await expect(page.locator('#goalsPanel .g-next')).toContainText('In the making: 3 h to go'); await press(page, 'KeyO', 0.3);
  await page.evaluate(() => { const m = window.__meadow, P = m.player, X = P.x, Z = P.z, ok = (x, z) => { for (let a = 0; a < 6.3; a += 0.5) for (const r of [0, 1.2, 2.4]) if (!m.geo.walkable(x + Math.sin(a) * r, z + Math.cos(a) * r) || m.blockedAt(x + Math.sin(a) * r, z + Math.cos(a) * r)) return false; return true; }; for (let r = 40; r < 200; r += 2) for (let a = 0; a < 6.28; a += 0.2) { const x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r; if (ok(x, z)) { P.slide = null; P.x = x; P.z = z; return; } } }); await step(page, 1.2);
  expect(await page.evaluate(() => window.__meadow.compass().marks.map((k) => k.name)), 'from further off the compass shows where work goes on').toContain('Your furnace');
  await hours(page, 1.5);
  const was = (await standing(page))[0];
  expect([was.jobs, was.out]).toEqual([[['steel', 2]], { steel: 2 }]);
  await again(page);
  expect((await standing(page))[0], 'a new page changes nothing').toEqual(was);
  await hours(page, 2);
  expect((await standing(page))[0].out).toEqual({ steel: 6 });
  await goTo(page, 'furnace');
  await press(page, 'KeyE', 0.4);
  expect(await have(page, 'steel'), 'E takes all of it').toBe(6);
  expect((await standing(page))[0].out).toEqual({});
  noErrors(errors);
});

test('workshop: what is wanted first can be put first in a station\'s row, and what was under way goes on after it; and the button that makes a thing keeps its place', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'build furnace now'); await give(page, { iron: 12, coal: 12, bauxite: 8, copper: 8 }); await goTo(page, 'furnace'); await press(page, 'KeyE', 0.4);
  const tiles = await page.locator('#workPanel .wk-tile').evaluateAll((l) => l.map((b) => b.dataset.id)), can = []; for (const id of tiles) { await page.click(`#workPanel .wk-tile[data-id="${id}"]`); await step(page, 0.3); if (await page.locator('#workPanel .wk-do [data-do="make"][data-n="1"]:not([disabled])').count()) can.push(id); } expect(can.length, tiles.join()).toBeGreaterThan(1);
  for (const id of can.slice(0, 2)) { await page.click(`#workPanel .wk-tile[data-id="${id}"]`); await step(page, 0.3); await page.click('#workPanel .wk-do [data-do="make"][data-n="1"]'); await step(page, 0.3); } const jobs = async () => (await standing(page))[0].jobs.map((j) => j[0]); expect(await jobs()).toEqual(can.slice(0, 2)); await press(page, 'Escape', 0.3); await hours(page, 0.5); await goTo(page, 'furnace'); await press(page, 'KeyE', 0.4);
  const left = () => page.evaluate(() => Object.fromEntries(window.__meadow.store.built.find((b) => b.kind === 'furnace').jobs.map((j) => [j.r, j.left]))), was = await left(); await expect(page.locator('#workPanel [data-do="first"]'), 'the first is first already').toHaveCount(1); await page.click('#workPanel [data-do="first"]'); await step(page, 0.2);
  expect(await jobs()).toEqual([can[1], can[0]]); expect((await left())[can[0]], 'half done, and it stays so').toBeCloseTo(was[can[0]], 1); await press(page, 'Escape', 0.3);
  // the button: from a thing of many parts to one of few
  await press(page, 'KeyN', 0.4); await page.click('#workPanel .wk-tabs [data-id="part"]'); await step(page, 0.3); const top = async (id) => { await page.click(`#workPanel .wk-tile[data-id="${id}"]`); await step(page, 0.4); return page.evaluate(() => Math.round(document.querySelector('#workPanel .wk-do').getBoundingClientRect().bottom)); };
  const long = await top('engine'); for (const id of ['plank', 'steel', 'rope']) expect(await top(id), id).toBe(long); noErrors(errors);
});

test('workshop: what lies in a chest is at hand for what is made near it', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'build chest');
  await setItDown(page);
  await give(page, { flax: 6, stone: 4, bread: 1 });
  await goTo(page, 'chest');
  await press(page, 'KeyE', 0.4);
  await expect(page.locator('#chestPanel')).toBeVisible();
  await press(page, 'KeyM', 0.3);
  expect((await standing(page))[0].slots, 'all materials go in').toEqual([['flax', 6], ['stone', 4]]);
  expect([await have(page, 'flax'), await have(page, 'bread')], 'what you eat stays with you').toEqual([0, 1]);
  await press(page, 'Escape', 0.3);
  await press(page, 'KeyN', 0.4);
  await page.click('#workPanel [data-do="tab"][data-id="part"]');
  await page.click('#workPanel .wk-tile[data-id="rope"]');
  await press(page, 'Enter', 0.3);
  expect(await have(page, 'rope')).toBe(1);
  expect((await standing(page))[0].slots, 'the flax came out of the chest').toEqual([['flax', 4], ['stone', 4]]);
  await page.click('#workPanel .wk-tile[data-id="steel"]');
  await expect(page.locator('#workPanel .wk-what'), 'what is missing says where it is made').toContainText('Build one');
  await press(page, 'Escape', 0.3); await page.evaluate(() => { const m = window.__meadow, P = m.player, X = P.x, Z = P.z, ok = (x, z) => { for (let a = 0; a < 6.3; a += 0.5) for (const r of [0, 1.2, 2.4]) if (!m.geo.walkable(x + Math.sin(a) * r, z + Math.cos(a) * r) || m.blockedAt(x + Math.sin(a) * r, z + Math.cos(a) * r)) return false; return true; }; for (let r = 46; r < 220; r += 2) for (let a = 0; a < 6.28; a += 0.2) { const x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r; if (ok(x, z)) { P.slide = null; P.x = x; P.z = z; return; } } }); await step(page, 0.5);
  await press(page, 'KeyN', 0.4); await page.click('#workPanel [data-do="tab"][data-id="part"]'); await page.click('#workPanel .wk-tile[data-id="rope"]'); await expect(page.locator('#workPanel .wk-by'), 'too far off to be at hand: it says what lies there, and the way').toHaveText(/^All it lacks lies in your chest: \d flax\. .*\d+ m\.$/);
  noErrors(errors);
});

test('workshop: in a low window nothing lies over its buttons, and there is room for the words of what is chosen', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'build machineshop now'); await cmd(page, 'make buggy'); await step(page, 0.6);
  const size = page.viewportSize(), see = () => page.evaluate(() => {
    const P = document.querySelector('#workPanel'), at = (s) => P.querySelector(s).getBoundingClientRect(), hit = (b) => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === b || b.contains(e)); };
    return { apart: at('.wk-jobs').top - at('.wk-what').bottom, words: Math.round(at('.wk-text').height), all: P.querySelector('.wk-text').scrollHeight - P.querySelector('.wk-text').clientHeight < 3, foot: Math.round(window.innerHeight - P.getBoundingClientRect().bottom), covered: [...P.querySelectorAll('.wk-do button, .wk-tabs button, .wk-at')].filter((b) => !hit(b)).map((b) => b.textContent) };
  });
  await press(page, 'KeyN', 0.5); await page.click('#workPanel .wk-tabs [data-id="machine"]');
  for (const [w, h, words] of [[1280, 720, 170], [1536, 730, 180], [1024, 768, 200], [1366, 640, 300], [1920, 950, 250], [900, 420, 120]]) {
    await page.setViewportSize({ width: w, height: h }); await step(page, 0.3);
    for (const id of ['supersonic', 'bicycle', 'buggy']) { await page.click('#workPanel .wk-tile[data-id="' + id + '"]'); await step(page, 0.3); const s = await see(), name = w + ' x ' + h + ', ' + id; expect(s.apart, name + ': the stations stand below the box').toBeGreaterThanOrEqual(0); expect(s.covered, name + ': covered').toEqual([]); expect(s.foot, name + ': all of it is in the window').toBeGreaterThanOrEqual(0); if (!s.all) expect(s.words, name + ': room for the words').toBeGreaterThan(words); }
  }
  await page.setViewportSize(size); noErrors(errors);
});

test('workshop: a machine of yours is taken apart where it was made, also while you sit in it: all it was built of is yours again, and the fuel in it; and what it takes for that is said from the start', async ({ page }) => {
  const errors = await start(page), said = () => page.locator('#toast').innerText(), mine = () => page.evaluate(() => window.__meadow.store.machines.map((q) => q.kind));
  const first = (fn, arg) => page.evaluate(([f, a]) => new Function('it', 'a', `return (${f})(it, a)`)(window.__meadow.store.machines[0], a), [fn.toString(), arg]), apart = '#workPanel [data-do="apart"]', needs = async (what, line) => { await step(page, 1.2); await expect(page.locator(apart), 'it cannot be pressed').toBeDisabled(); await expect(page.locator('#workPanel .wk-do'), what).toContainText(line); };
  await cmd(page, 'build machineshop now'); await cmd(page, 'make buggy'); await step(page, 0.6); expect(await mine()).toEqual(['buggy']); expect(await page.evaluate(() => window.__meadow.store.machines[0].fuel), 'the first fuel, of its own list').toBe(3);
  // what else has an engine in it says that there is one to be had
  await press(page, 'KeyN', 0.5); await page.click('#workPanel .wk-tabs [data-id="machine"]'); await page.click('#workPanel .wk-tile[data-id="seaplane"]'); await step(page, 0.3); await expect(page.locator('#workPanel .wk-what')).toContainText('take the buggy apart');
  await page.click('#workPanel .wk-what [data-do="go"][data-id="buggy"]'); await step(page, 0.3); await expect(page.locator('#workPanel .wk-tile.chosen')).toHaveAttribute('data-id', 'buggy');
  await first((it) => { it.hold[0] = { type: 'item', key: 'stone', n: 2 }; }); await needs('its hold is full', 'empty its hold first'); await first((it) => { it.hold[0] = null; });
  /** (A kept thing has its place on the ball: to move it is to keep another.) */
  const move = (dx) => page.evaluate(async (dx) => { const [K] = await window.__mod('systems/kept.js'), L = window.__meadow.store.machines, { face, a, b, turn, ...rest } = L[0]; void [face, a, b, turn]; L[0] = K.keep(Object.assign(rest, { x: L[0].x + dx, z: L[0].z, rot: L[0].rot })); }, dx);
  await move(260); await needs('it is far off', /bring it here first: it stands \d+ m away/); await move(-260); await first((it) => { it.fuel = 2; });
  // two places left in the backpack: each of its parts has room, and all of them have not, for its own hold is no room for it
  const fill = (n) => page.evaluate((n) => { const P = window.__meadow.store.pack; for (let i = 0; i < 24; i++) if (!P[i] || P[i].uid >= 9000) P[i] = i < n ? { uid: 9000 + i, type: 'item', key: 'stone', n: 20 } : null; }, n);
  await fill(22); await needs('no room', 'make room for what it is made of: 1 engine, 12 steel'); expect(await mine(), 'nothing has happened to it').toEqual(['buggy']); await fill(0);
  // far from the shop: that is what it takes, in one line
  const home = await page.evaluate(() => { const P = window.__meadow.player, was = [P.x, P.z]; P.x += 60; return was; }); await needs('no shop near', 'both want a machine shop near you'); await page.evaluate(([x, z]) => { const P = window.__meadow.player; P.x = x; P.z = z; }, home);
  // you sit in it: that is no hindrance
  await page.evaluate(async () => { const [R] = await window.__mod('systems/ride.js'); R.getOn(R.machines()[0]); }); await step(page, 1.5); expect(await page.evaluate(() => window.__meadow.activity.current)).toBe('ride');
  await expect(page.locator(apart)).toBeEnabled(); await page.click(apart); await step(page, 0.6); expect(await mine(), 'it is gone').toEqual([]); expect(await said()).toContain('taken apart'); expect(await page.evaluate(() => window.__meadow.activity.current), 'and you stand beside where it was').toBe('free');
  const cost = await page.evaluate(async () => { const [R] = await window.__mod('systems/recipes.js'); return R.recipeOf('buggy').cost; }); expect(cost.fuel).toBe(3); for (const id in cost) if (id !== 'fuel') expect(await have(page, id), id).toBe(cost[id]); const left = await have(page, 'fuel'); expect(left, 'and what was left of the fuel').toBeGreaterThan(0); expect(left, 'its first fuel is burnt, and does not come back').toBeLessThanOrEqual(2);
  await expect(page.locator(apart), 'there is no other').toHaveCount(0); expect(await page.evaluate(() => window.__meadow.store.aim || null), 'and it is not what you want next').toBe(null); noErrors(errors);
});

test('workshop: its list lies still, whatever is chosen or begun; it advises what makes the way shorter, keeps what you chose, and shows the way to the shore and to the ore', async ({ page }) => {
  const errors = await start(page); for (const k of ['bench', 'machineshop', 'furnace', 'chest', 'still', 'lab', 'windmill', 'splitter']) { await page.evaluate(() => { window.__meadow.player.rot += 0.8; }); await cmd(page, `build ${k} now`); }
  await cmd(page, 'goal fast'); await cmd(page, 'make buggy'); await step(page, 0.7); await page.evaluate(() => { const D = window.__meadow.store.goals.done; for (const g of window.__meadow.goals.all) if (g.id !== 'land-crystal') D[g.id] = 1; }); await step(page, 0.7); // (day 34 of a journey: a full yard, a buggy, and the crystal far off)
  const tops = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#workPanel .wk-tile')].map((b) => [b.dataset.id, Math.round(b.getBoundingClientRect().top)]))), next = async () => (await page.locator('#workPanel .wk-next .nm').innerText()).replace(/\s+/g, ' '), mark = () => page.evaluate(() => (window.__meadow.store.track || {}).id);
  await press(page, 'KeyN', 0.6); expect((await next()).toLowerCase(), 'not the lightest there is: it was skates').toBe('a faster way seaplane');
  await page.click('#workPanel .wk-tabs [data-id="machine"]'); await step(page, 0.4); const was = await tops(), ids = Object.keys(was); expect(ids).toContain('supersonic');
  for (const id of ids) { await page.click(`#workPanel .wk-tile[data-id="${id}"]`); await step(page, 0.15); expect(await tops(), 'after a click on ' + id).toEqual(was); }
  // the seaplane: what is in its way is the place, and that can be shown
  await page.click('#workPanel .wk-tile[data-id="seaplane"]'); await step(page, 0.3); await expect(page.locator('#workPanel .how'), 'the place is part of how it is made').toContainText('At the machine shop, within 150 m of open water'); expect((await next()).toLowerCase()).toBe('you chose seaplane'); expect(await page.locator('#workPanel .wk-do .why').innerText()).toMatch(/must stand by open water, within 150 m: the sea is [\d.]+ k?m to the (north|south|east|west)/);
  await page.click('#workPanel [data-do="shore"]'); await step(page, 0.3); await expect(page.locator('#workPanel')).toBeHidden(); expect(await mark()).toBe('sea');
  // the ore: where it lies is there to be clicked
  await press(page, 'KeyN', 0.5); expect((await next()).toLowerCase(), 'it is kept').toBe('you chose seaplane'); await page.click('#workPanel .wk-tabs [data-id="part"]'); await step(page, 0.3); const parts = await tops(), cells = () => page.locator('#workPanel .wk-at').count(), all = await cells(); expect(all, 'every station has its place in the strip').toBe(6);
  await page.click('#workPanel .wk-tile[data-id="brick"]'); await give(page, { clay: 8, wood: 8 }); await step(page, 0.4); await page.click('#workPanel [data-do="make"][data-n="1"]'); await step(page, 0.4); expect(await page.locator('#workPanel .wk-at.busy').count(), 'one is at work').toBe(1); expect(await cells()).toBe(all); expect((await tops()).plank, 'and nothing has moved').toBe(parts.plank);
  await page.click('#workPanel .wk-tile[data-id="steel"]'); for (let i = 0; i < 20 && !(await page.locator('#workPanel .wk-from [data-do="way"]').count()); i++) await step(page, 1); await page.click('#workPanel .wk-from [data-do="way"]'); await step(page, 0.3); expect(await mark()).toMatch(/^land:(iron|coal)$/);
  noErrors(errors);
});

test('workshop: the splitter stands still without power, and works with a windmill near', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'build splitter');
  await setItDown(page);
  await give(page, { ice: 2 });
  await goTo(page, 'splitter');
  await press(page, 'KeyE', 0.4);
  await press(page, 'Enter', 0.3);
  await press(page, 'Escape', 0.3);
  await hours(page, 12);
  const still = (await standing(page))[0];
  expect([still.jobs, still.out], 'half a day, and nothing is done').toEqual([[['split', 1]], {}]);
  await cmd(page, 'build windmill');
  await setItDown(page);
  for (let i = 0; i < 10 && (await standing(page))[0].jobs.length; i++) await hours(page, 12); // (the wind is as it is: it takes the time it takes)
  expect((await standing(page))[0].out).toEqual({ hydrogen: 2, oxygen: 1 });
  // what it says of the hours to come is what it takes, whatever the wind does in them (the wind of the moment was taken for all of them)
  await give(page, { ice: 60 }); await goTo(page, 'splitter'); await press(page, 'KeyE', 0.4); if (await page.evaluate(() => Object.keys(window.__meadow.store.built[0].out).length)) await press(page, 'KeyE', 0.4);
  await page.evaluate(async () => { const [W, R] = await window.__mod('features/workshop.js', 'systems/recipes.js'), it = window.__meadow.store.built[0]; const no = W.order('split', 20, it); if (no) throw new Error(no); return R.recipeOf('split').id; });
  const state = () => page.evaluate(async () => { const [W, B] = await window.__mod('features/workshop.js', 'systems/build.js'), it = window.__meadow.store.built[0], s = W.stateOf(it); return { hours: s.hours, now: W.hoursOf(it) / Math.max(1e-9, s.speed), n: s.n, coming: B.coming('hydrogen').h }; });
  const said = await state(); let took = 0; expect(said.coming, 'and the page of the goals says the same').toBeCloseTo(said.hours, 1);
  while (took < 200 && (await state()).n) { await hours(page, 1); took++; }
  expect(Math.abs(took - said.hours), `it said ${said.hours.toFixed(1)} h (by the wind of that moment it would have been ${said.now.toFixed(1)}) and took ${took}`).toBeLessThan(Math.max(1.6, said.hours * 0.08));
  noErrors(errors);
});

test('workshop: a machine says what it burns, and whether there is something in its tank when it is done; and the one you chose stays chosen while you look at the stations it takes', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'build bench now'); await step(page, 0.5); await press(page, 'KeyN', 0.4); const tab = (name) => page.locator('#workPanel [data-do="tab"]').filter({ hasText: name }).first().click(), tile = (id) => page.locator(`#workPanel .wk-tile[data-id="${id}"]`).click(), what = page.locator('#workPanel .wk-what');
  await tab('Machines'); await tile('balloon'); await expect(what).toContainText('It comes with an empty tank, and burns coal or wood.'); await tile('bicycle'); await expect(what).not.toContainText('empty tank'); await tile('seaplane'); await expect(what).toContainText('The 5 fuel go into its tank, enough for 27 km. More of it comes from a still.');
  await tab('Build'); await tile('still'); expect(await page.evaluate(() => window.__meadow.store.aim), 'the seaplane is what you want').toBe('seaplane'); await tab('Machines'); await tile('sailboat'); expect(await page.evaluate(() => window.__meadow.store.aim)).toBe('sailboat');
  await press(page, 'Escape', 0.3); noErrors(errors);
});

test('workshop: where a thing cannot stand, the ghost slips to the nearest place that will do, or says which way it lies and is set down there; it is not gone after a few steps; and what stands at your shoulder has its key', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'tick freeze');
  const r = await page.evaluate(async () => {
    const [B, I] = await window.__mod('systems/build.js', 'systems/input.js'), m = window.__meadow, P = m.player, at = { x: P.x, z: P.z }, out = {}, run = (n) => { for (let i = 0; i < n; i++) m.tick(1 / 30); }, D = B.builtKind('chest').dist;
    // ground too steep for it that is walked on, with good ground close by, and with none within some metres
    const good = (x, z) => B.canStand('chest', x, z, 0).ok, about = (x, z, r) => { for (let k = 0; k < 16; k++) if (good(x + Math.sin(k * 0.3927) * r, z + Math.cos(k * 0.3927) * r)) return true; return false; };
    for (let q = 8; q < 420 && !(out.near && out.far); q += 3) for (let k = 0; k < 40 && !(out.near && out.far); k++) {
      const x = at.x + Math.sin(k * 0.157) * q, z = at.z + Math.cos(k * 0.157) * q; if (!m.geo.walkable(x, z) || !m.geo.walkable(x, z + D) || m.blockedAt(x, z + D)) continue; const s = B.canStand('chest', x, z, 0); if (s.ok || !/steep|rough|tree|path/.test(s.why)) continue;
      const close = [1, 2, 2.6].some((r) => about(x, z, r)); if (close && !out.near) out.near = { x, z, why: s.why }; else if (!close && !about(x, z, 3.6) && !about(x, z, 4.4) && [8, 11, 14, 18].some((r) => about(x, z, r)) && !out.far) out.far = { x, z, why: s.why };
    }
    for (const k of ['near', 'far']) {
      const q = out[k]; if (!q) continue; P.x = q.x; P.z = q.z + D; m.camState.yaw = 0; run(40); P.x = q.x; P.z = q.z + D; m.camState.yaw = 0; m.tick(1 / 30); const f = I.camForward(); B.startPlacing('chest', { free: true });
      for (let i = 0; i < 200 && !(k === 'near' ? B.placing().ok : /It can stand/.test(B.placing().why)); i++) { P.x = q.x - f.x * D; P.z = q.z - f.z * D; m.tick(1 / 30); }
      const s = B.placing(); q.ok = s.ok; q.says = s.why; q.off = Math.hypot(s.x - q.x, s.z - q.z); if (k === 'far') { q.bar = document.querySelector('.wk-place').textContent; const n = m.store.built.length; B.putHere(); const it = m.store.built[n]; q.put = it && s.there ? Math.hypot(it.x - s.there.x, it.z - s.there.z) : null; m.tick(1 / 30); q.told = document.querySelector('#toast').textContent; if (it) B.takeDown(it, { force: true, free: true, quiet: true }); } B.stopPlacing(); m.tick(1 / 30);
    }
    // sixty metres on it is still in your hands, also after a leap over a log; a good way off it is put away, and that is said
    P.x = at.x; P.z = at.z; m.tick(1 / 30); B.startPlacing('chest', { free: true }); P.x += 60; m.tick(1 / 30); const A = (await window.__mod('systems/activity.js'))[0].activity; A.enter('aloft'); m.tick(1 / 30); A.leave('aloft'); m.tick(1 / 30); out.sixty = !!B.placing(); P.x += 110; m.tick(1 / 30); out.gone = [B.placing(), document.querySelector('#toast').textContent];
    // a chest at your shoulder, a step and a half off
    P.x = at.x; P.z = at.z; run(3); const K = B.builtKind('chest'), it = B.setDown('chest', at.x + K.r + K.reach + 0.5, at.z, 0, { quiet: true, free: true }); P.rot = 0; run(12); P.x = at.x; P.z = at.z; P.rot = 0; m.tick(1 / 30); out.shoulder = m.actions(); B.takeDown(it, { force: true, free: true, quiet: true });
    return out;
  });
  expect(r.near, 'a spot that will not do, with good ground beside it').toBeTruthy(); expect(r.near.ok, JSON.stringify(r.near)).toBe(true); expect(r.near.off).toBeGreaterThan(0.5); expect(r.near.off).toBeLessThan(3.3);
  if (r.far) { expect(r.far.ok).toBe(false); expect(r.far.says).toMatch(/\. It can stand \d+ m (ahead|behind you|to your left|to your right)$/); expect(r.far.bar).toMatch(/E set it down there/); expect(r.far.put, 'E sets it down there').toBeLessThan(0.1); expect(r.far.told).toMatch(/^Chest set down, \d+ m /); }
  expect(r.sixty, 'sixty metres on').toBe(true); expect(r.gone[0]).toBe(null); expect(r.gone[1]).toContain('Chest put away again'); expect(JSON.stringify(r.shoulder)).toMatch(/chest/i);
  noErrors(errors);
});

test('workshop: E is for what you stand nearest to, a bicycle beside the bench; a chest says what is in it; and no words lie under the button', async ({ page }) => {
  const errors = await start(page), e = async () => ((await actions(page)).find((a) => a.key === 'KeyE') || {}).label;
  await cmd(page, 'build bench now'); await cmd(page, 'make bicycle'); await step(page, 1); await goTo(page, 'bench'); expect(await e(), 'before the bench').toMatch(/^Workbench/);
  // the bicycle is moved to the bench's side, and you stand between them, looking at it
  await page.evaluate(async () => { const [K] = await window.__mod('systems/kept.js'), m = window.__meadow, b = m.store.built.find((q) => q.kind === 'bench'), L = m.store.machines, { face, a, b: bb, turn, ...rest } = L[0], ux = Math.cos(b.rot), uz = -Math.sin(b.rot); void [face, a, bb, turn]; L[0] = K.keep(Object.assign(rest, { x: b.x + ux * 3.3 + Math.sin(b.rot) * 1.2, z: b.z + uz * 3.3 + Math.cos(b.rot) * 1.2, rot: b.rot })); m.player.x = b.x + ux * 2.5 + Math.sin(b.rot) * 1.2; m.player.z = b.z + uz * 2.5 + Math.cos(b.rot) * 1.2; m.player.rot = Math.atan2(ux, uz); });
  await step(page, 1.2); expect(await e(), 'beside the bicycle').toMatch(/bicycle/);
  await cmd(page, 'tp home'); for (let i = 0; i < 3 && !(await page.evaluate(() => window.__meadow.store.built.some((q) => q.kind === 'chest'))); i++) { await page.evaluate((r) => { window.__meadow.player.rot += r; }, i ? 1 : 2); await cmd(page, 'build chest now'); } /* (not beside the bench, and where there is room) */ await goTo(page, 'chest'); expect(await e()).toBe('Open the empty chest');
  await page.evaluate(() => { const it = window.__meadow.store.built.find((q) => q.kind === 'chest'); ['coal', 'iron', 'iron'].forEach((key, i) => { it.slots[i] = { type: 'item', key, n: 9 }; }); }); await step(page, 0.3); expect(await e()).toBe('Open the chest: iron ore, coal');
  await press(page, 'KeyN', 0.5); await page.click('#workPanel .wk-tabs [data-id="machine"]'); for (const id of ['jet', 'supersonic', 'seaplane']) { await page.click(`#workPanel .wk-tile[data-id="${id}"]`); await step(page, 0.2); expect(await page.evaluate(() => { const a = document.querySelector('#workPanel .wk-text').getBoundingClientRect(), b = document.querySelector('#workPanel .wk-do').getBoundingClientRect(); return b.top - a.bottom; }), id).toBeGreaterThanOrEqual(0); }
  expect(await page.locator('#workPanel .wk-costs').innerText(), 'two of them are engines').toMatch(/engines/); noErrors(errors);
});
