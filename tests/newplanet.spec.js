// A planet you have flown to (systems/flown.js): the way there in place of the title and the story (opening/opening.js), the landing in place of waking in the
// grass (features/landed.js), a friend who has flown with you, the planets before it in the travel log; and seeds in its ground (features/sowing.js).
import { test, expect } from './harness.js';
import { open as go, step, press, teleport, holdLevel, heard, noErrors } from './helpers.js';

const flight = (world, day, more = {}) => ({ world, day, km: 412, friend: true, pets: ['Pip'], left: 80 - day, hit: false, on: 1, ...more });
/** The save of somebody who has left World 1 (and, with `n` 2 or 3, others after it), as "Fly on to a new planet" leaves it (features/launch.js). */
const come = (n = 1, more = {}) => ({
  version: 3, settings: { quality: 'low' }, seed: 1, seedText: '1', begun: 1, told: true, taught: true, days: 67, lastVisit: 1, flights: [flight('1', 67), flight('5', 71, { friend: true }), flight('9', 80, { hit: true })].slice(0, n),
  brought: [['item', 'grain', 6], ['item', 'bread', 3], ['flower', 1, 2, ['#f3a6c4', '#f3a6c4']], ['flower', 3, 1]], animals: [{ name: 'Pip', tamed: true, trust: 9, bond: 0.6, tamedAt: { day: 5, world: '1' } }], ...more,
});
const put = (page, save) => page.addInitScript((s) => { performance.setResourceTimingBufferSize(3000); if (!localStorage.getItem('stillwater-meadow')) localStorage.setItem('stillwater-meadow', s); window.mod = (file) => import(performance.getEntriesByType('resource').map((e) => e.name).find((u) => new URL(u).pathname.endsWith('/src/' + file)) || '/src/' + file); }, JSON.stringify(save));
/** Straight into the world, past the way there. */
const open = async (page, save, query = 'seed=222&weather=clear') => { await put(page, save); return go(page, query, '#11'); };
const from = (page, file, fn, arg) => page.evaluate(async ([file, fn, arg]) => { const m = await window.mod(file); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [file, fn.toString(), arg]);
const cmd = (page, line) => page.evaluate((l) => String(window.__meadow.command(l)), line);
const beds = (page) => page.evaluate(() => { const b = { ...window.__meadow.beds }; delete b.why; return b; });
const offer = (page, key = 'KeyE') => page.evaluate((k) => (window.__meadow.actions().find((a) => a.key === k) || {}).label || '', key);
const pack = (page, type, key) => page.evaluate(([t, k]) => window.__meadow.pack.count(t, k), [type, key]);
/** What is said (the line at the top, and the cards) in so many seconds. */
const said = (page, secs) => page.evaluate((secs) => { const m = window.__meadow, out = new Set(); for (let i = 0; i < secs * 15; i++) { m.tick(1 / 15); for (const q of ['#toast', '.region-card .rc-name', '.region-card .rc-sub']) { const e = document.querySelector(q); if (e && e.textContent) out.add(e.textContent); } } return [...out].join(' | '); }, secs);
/** Before the hatch, looking at it. */
const atHatch = (page) => page.evaluate(() => { const m = window.__meadow, L = m.landed; Object.assign(m.player, { x: L.hatch.x, z: L.hatch.z, slide: null, rot: Math.atan2(L.x - L.hatch.x, L.z - L.hatch.z) }); for (let i = 0; i < 8; i++) m.tick(1 / 30); });

test('flown to a new planet: out of the black to it, no title and no story, and down to the ground in the top of the rocket', async ({ page }) => {
  const errors = heard(page); await put(page, come());
  await page.addInitScript(() => { const seen = (window.__seen = { lines: [], title: 0 }); setInterval(() => { for (const p of document.querySelectorAll('#openStory p')) if (p.textContent && !seen.lines.includes(p.textContent)) seen.lines.push(p.textContent); const t = document.querySelector('.op-title'); if (t) seen.title = Math.max(seen.title, +getComputedStyle(t).opacity); for (const b of document.querySelectorAll('#startBtn, #openStoryBtn')) if (b.offsetParent) seen.title = Math.max(seen.title, +getComputedStyle(b).opacity * (b.closest('#opening.telling') ? 0 : 1)); }, 40); });
  await page.goto('/?any=1&opening=1&seed=222'); // (as "Fly on" goes there: features/launch.js)
  await page.waitForFunction(() => window.__opening && window.__opening.view.state === 'gone' && window.__meadow && window.__meadow.landed, null, { timeout: 150000 });
  const { lines, title } = await page.evaluate(() => window.__seen), all = lines.join(' | '); expect(title, 'no title, not for a moment').toBeLessThan(0.02);
  expect(all).toContain('It is a long way.'); expect(all).toContain('World 222'); expect(all).toMatch(/continent.* and \d+ islands?/); expect(all).toContain('Nobody down there knows you'); expect(all).not.toMatch(/This is your world|80 days|go round|asteroid|star/i); expect(lines.length).toBeLessThanOrEqual(4);
  // it lands; you come out of it and do not lie in the grass
  const on = await page.evaluate(() => { const m = window.__meadow; m.tick(1 / 30); return { ...m.arrival.view(), at: m.landed.at, does: m.activity.current, hud: document.body.classList.contains('arriving') }; }); expect(on).toMatchObject({ coming: true, asleep: false, does: 'landing', hud: true, day: 1 }); expect(on.at, 'still in the air, or just down').not.toBeNull();
  const heardNow = await said(page, 14); expect(heardNow).toContain('World 222'); expect(heardNow).toContain('80 days left'); expect(heardNow, 'nobody has been here before').not.toContain('Welcome back'); expect(await pack(page, 'item', 'bread'), 'with what the rocket brought').toBe(3);
  const out = await page.evaluate(() => { const m = window.__meadow, L = m.landed; return { ...m.arrival.view(), at: L.at, does: m.activity.current, hint: document.getElementById('hint').textContent, off: Math.hypot(m.player.x - L.out.x, m.player.z - L.out.z), hers: Math.hypot(m.friend().x - m.player.x, m.friend().z - m.player.z), hud: document.body.classList.contains('arriving') }; });
  expect(out).toMatchObject({ coming: false, asleep: false, at: null, does: 'free', step: -1, hud: false }); expect(out.hint, 'nobody teaches you to walk again').not.toContain('to walk'); expect(out.off, 'before the hatch').toBeLessThan(1.5); expect(out.hers, 'and she is with you').toBeLessThan(7);
  noErrors(errors);
});

test('what you came in stands there: in the way, of use once, and kept with the world', async ({ page }) => {
  const errors = await open(page, come()); await step(page, 1); const L = await page.evaluate(() => window.__meadow.landed); expect(L.shown).toBe(true); expect(L.cloth, 'its parachute lies there').toBe(true);
  // level ground near where you wake, and none of its own beside it to be walked through
  expect(await page.evaluate(([x, z]) => Math.hypot(window.__meadow.spawn.x - x, window.__meadow.spawn.z - z), [L.x, L.z])).toBeLessThan(45);
  const ux = (L.out.x - L.x) / 5.4, uz = (L.out.z - L.z) / 5.4; await teleport(page, L.x + ux * 6, L.z + uz * 6, -ux, -uz); await page.keyboard.down('w'); await step(page, 3); await page.keyboard.up('w'); const near = await page.evaluate(([x, z]) => Math.hypot(window.__meadow.player.x - x, window.__meadow.player.z - z), [L.x, L.z]); expect(near, 'you walk up to it, and not through it').toBeGreaterThan(1.9); expect(near).toBeLessThan(3.4);
  await atHatch(page); expect(await offer(page)).toBe('Take out what can still be used'); await press(page, 'KeyE', 1); expect(await pack(page, 'item', 'aluminium')).toBe(8); expect(await pack(page, 'item', 'circuit')).toBe(1); expect(await pack(page, 'item', 'cloth')).toBe(6);
  const after = await page.evaluate(() => window.__meadow.landed); expect(after.left, 'all of it').toEqual({}); expect(after.cloth, 'the parachute is cloth and rope now').toBe(false); expect(await offer(page)).not.toContain('Take out');
  // on the map, and there when you come back
  await press(page, 'KeyM', 0.5); const mark = await from(page, 'ui/map.js', (m) => m.mapView().marks.find((q) => q.name === 'Where you came down') || null); expect(mark, 'marked on the map').toMatchObject({ kind: 'landed' }); await page.keyboard.press('Escape'); await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload(); await page.waitForFunction(() => window.__meadow && window.__meadow.player && window.__meadow.landed, null, { timeout: 150000 }); const again = await page.evaluate(() => window.__meadow.landed); expect(Math.hypot(again.x - L.x, again.z - L.z)).toBeLessThan(0.05); expect(again.left).toEqual({}); expect(await pack(page, 'item', 'aluminium'), 'nothing is brought twice').toBe(8); expect(await pack(page, 'item', 'bread')).toBe(3);
  noErrors(errors);
});

test('on the third planet: her words know it, the travel log has those before it, a pet is with you since a day of World 1', async ({ page }) => {
  const errors = await open(page, come(3)); await step(page, 1); const words = [];
  for (let i = 0; i < 14; i++) { await from(page, 'features/friend.js', (m) => { const p = window.__meadow.player; Object.assign(m.friend.st, { together: true, met: true, x: p.x + 1, z: p.z }); }); await press(page, 'KeyC', 0.3); words.push(await page.evaluate(() => window.__meadow.friend().said)); await step(page, 1.2); }
  const all = [...new Set(words)].join(' | '); expect(words.filter(Boolean).length, all).toBeGreaterThan(6); expect(all, 'she has not lived here').not.toMatch(/last spring|always lived|grew up here/);
  expect(await from(page, 'features/omens.js', (m) => JSON.stringify(Object.values(m).filter((v) => typeof v !== 'function')))).not.toMatch(/last spring/);
  await press(page, 'KeyJ'); await expect(page.locator('#logBefore')).toBeVisible(); const left = await page.locator('#logLeft li').allTextContents(); expect(left.length).toBe(3); expect(left[0]).toContain('World 9'); expect(left[0]).toContain('at the very last'); expect(left[2]).toContain('World 1'); expect(left[2]).toContain('Left on day 67'); expect(left[2]).toContain('412 km'); expect(left[2]).toContain('Pip');
  await expect(page.locator('#logBefore')).toContainText('still there as you left it'); await expect(page.locator('#petList')).toContainText('With you since day 5 of World 1');
  expect(await from(page, 'systems/save.js', (m) => ['World 5', '5', 'World of mine'].map((t) => m.seedOf(t).text)), 'its name, as that page has it, brings you there').toEqual(['5', '5', 'World of mine']);
  noErrors(errors);
});

test('what you bring: your own tent and lanterns and no second ones, and what finds no room waits where you came down', async ({ page }) => {
  const stone = Array.from({ length: 23 }, () => ['item', 'stone', 20]), errors = await open(page, come(1, { brought: [...stone, ['tent', null, 1], ['lantern', null, 5], ['item', 'bread', 3], ['item', 'grain', 6], ['flower', 1, 2, ['#f3a6c4', '#b98ae6']]] })); await step(page, 1);
  expect([await pack(page, 'tent'), await pack(page, 'lantern'), await pack(page, 'item', 'bread')]).toEqual([1, 5, 3]); expect(await pack(page, 'item', 'grain'), 'no room for it').toBe(0); const at = () => page.evaluate(() => window.__meadow.landed); expect((await at()).rest).toEqual([['item', 'grain', 6], ['flower', 1, 2]]);
  /** Drop one of the stacks of stone. */
  const drop = () => page.evaluate(() => { const P = window.__meadow.store.pack; P[P.findIndex((q) => q && q.key === 'stone')] = null; });
  await atHatch(page); expect(await offer(page)).toBe('Backpack is full'); // (a chest some steps off: right beside you E would open it)
  await page.evaluate(() => { const m = window.__meadow, L = m.landed, ux = (L.out.x - L.x) / 5.4, uz = (L.out.z - L.z) / 5.4; Object.assign(m.player, { x: L.x + ux * 7.5 + uz * 3, z: L.z + uz * 7.5 - ux * 3, rot: Math.atan2(ux, uz), slide: null }); m.tick(1 / 30); }); await cmd(page, 'build chest now'); await atHatch(page); expect(await offer(page), 'a chest near by has room').toBe('Take out what can still be used'); await press(page, 'KeyE', 1); expect((await at()).left, 'it is in there').toEqual({}); expect((await at()).rest.length).toBe(2);
  await drop(); await atHatch(page); expect(await offer(page)).toBe('Take out the rest of what you brought'); await press(page, 'KeyE', 1); expect(await pack(page, 'item', 'grain')).toBe(6); expect((await at()).rest).toEqual([['flower', 1, 2]]);
  await drop(); await press(page, 'KeyE', 1); expect(await page.evaluate(() => window.__meadow.store.pack.find((q) => q && q.type === 'flower').list), 'each in its own colour').toEqual(['#f3a6c4', '#b98ae6']); expect((await at()).rest).toEqual([]); expect(await offer(page)).not.toContain('Take out');
  // with seeds in the hand E still does what is there to be done: beside a machine you get in
  await from(page, 'systems/pack.js', (m) => { m.hold(m.packSlots().find((q) => q && q.type === 'flower').uid); }); await cmd(page, 'ride buggy'); await step(page, 1.5); await cmd(page, 'ride off'); await step(page, 1); expect(await offer(page)).toMatch(/buggy/); noErrors(errors);
});

test('where you have always lived nothing of it is there: no capsule, no planets before', async ({ page }) => {
  const errors = await open(page, { version: 3, settings: { quality: 'low' } }, 'seed=222&weather=clear'); await step(page, 0.5); expect(await page.evaluate(() => window.__meadow.landed)).toBeNull(); await press(page, 'KeyJ'); await expect(page.locator('#logBefore')).toBeHidden(); noErrors(errors);
});

test('seeds can be sown: a bed before you, sprouts the next day, in bloom after three, picked for more seeds, and kept', async ({ page }) => {
  const errors = await open(page, come(1), 'seed=222&weather=clear&season=summer'); await step(page, 1);
  /** To open ground with room for `n` beds side by side; you stand before the first. */
  const room = (n) => page.evaluate((n) => { const m = window.__meadow, p = m.player, L = m.landed; for (let k = 0; k < 1200; k++) { const a = k * 2.4, r = 9 + 0.1 * k, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; let ok = true; for (let i = 0; i < n && ok; i++) ok = !m.beds.why(x + i * 2.2, z) && !m.beds.why(x + i * 2.2, z + 0.3); if (!ok) continue; Object.assign(p, { x, z: z - 1.4, rot: 0, slide: null }); for (let i = 0; i < 6; i++) { p.rot = 0; m.tick(1 / 30); } return [p.x, p.z]; } return null; }, n);
  const at = await room(3); expect(at, 'room for three beds').not.toBeNull();
  // the backpack: each kind's picture in its own colour, words that are true here, and a button
  await press(page, 'KeyI'); const slot = (name) => page.locator(`#packGrid .slot.full[title="${name}"]`); const [pink, violet] = await Promise.all(['Pink cosmos seeds', 'Violet iris seeds'].map((n) => slot(n).innerHTML())); expect(pink).toContain('#f3a6c4'); expect(violet).toContain('#b98ae6');
  await slot('Pink cosmos seeds').click(); await expect(page.locator('#packInfo')).toContainText('Sow them on open ground'); await expect(page.locator('#packInfo')).not.toContainText('rocket');
  await page.locator('#packInfo .btn', { hasText: 'Sow a bed here' }).click(); await step(page, 1); expect(await pack(page, 'flower', 1)).toBe(1); await expect(page.locator('#backpack')).toBeHidden(); await expect(page.locator('#toast')).toContainText('bloom in about three days');
  let b = await beds(page); expect(b.beds.length).toBe(1); expect(b).toMatchObject({ near: 1, sprouts: 0, up: 0, young: 0 });
  // the rest is in your hand: E sows on, a step aside
  await teleport(page, at[0] + 2.2, at[1], 0, 1); await page.evaluate(() => { window.__meadow.player.rot = 0; }); await step(page, 0.4); expect(await offer(page)).toBe('Sow pink cosmos seeds'); await press(page, 'KeyE', 1); b = await beds(page); expect(b.beds.length).toBe(2); expect(await pack(page, 'flower', 1)).toBe(0);
  // on the bed itself, on the jetty and in the lake nothing can be sown, and it says why
  const why = await page.evaluate(async () => { const S = await window.mod('core/shape.js'), m = window.__meadow, w = m.beds.why, b = m.beds.beds[0], d = S.lakePoint(S.DOCK_A, 0.86), out = { bed: w(b.x + 0.5, b.z), lake: w(S.HOME.x, S.HOME.z), dock: null, path: null }; for (let r = 0.7; r < 1.05; r += 0.01) { const q = S.lakePoint(S.DOCK_A, r); if (S.onDock(q.x, q.z)) out.dock = w(q.x, q.z); } for (let k = 0; k < 4000 && !out.path; k++) { const x = b.x + Math.cos(k * 2.4) * k * 0.03, z = b.z + Math.sin(k * 2.4) * k * 0.03; if (S.trailDist(x, z) < 0.3) out.path = w(x, z); } return { ...out, d: !!d }; });
  expect(why).toMatchObject({ bed: 'Too near the other bed', lake: 'Not in the water', dock: 'Not on the jetty', path: 'Not on a path' });
  // it grows by the days: sprouts, then flowers, still small, then in bloom
  const day = async (d) => { const s = await from(page, 'systems/clock.js', (m) => m.daysGone()), a = (await beds(page)).beds[0].age; await page.evaluate((v) => window.__meadow.days.set(v), s + d - a); await step(page, 1.2); return beds(page); };
  b = await day(1.2); expect(b.sprouts, 'sprouts').toBeGreaterThan(5); expect(b.up + b.young).toBe(0); b = await day(2.4); expect(b.young, 'small flowers').toBeGreaterThan(3); expect(b.up).toBe(0); b = await day(3.2); expect(b.up, 'in bloom').toBeGreaterThan(6); expect(b.beds.every((q) => q.ripe)).toBe(true);
  const own = await page.evaluate(() => window.__meadow.flowers().filter((f) => f.id.startsWith('bed') && f.shown)); expect(own.length).toBe(b.up); expect(own.every((f) => f.kind === 1)).toBe(true); await teleport(page, own[0].x + 0.4, own[0].z); await press(page, 'KeyG', 1.4); expect(await pack(page, 'flower'), 'its seeds, to sow again').toBeGreaterThan(1);
  // more of them on a good machine, and all of it there on the next visit
  const few = (await beds(page)).up; await holdLevel(page, 'high'); await step(page, 1.2); expect((await beds(page)).up).toBeGreaterThan(few); await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload(); await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 }); await step(page, 1); expect((await beds(page)).beds.map((q) => q.what)).toEqual([1, 1]);
  noErrors(errors);
});

test('grain you brought makes a bed too: ripe after three days, cut once, four for one; and a bed keeps its ground', async ({ page }) => {
  const errors = await open(page, come(1), 'seed=222&weather=clear&season=summer'); await step(page, 1);
  await page.evaluate(() => { const m = window.__meadow, p = m.player, L = m.landed; for (let k = 0; k < 900; k++) { const a = k * 2.4, r = 9 + 0.1 * k, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; if (m.beds.why(x, z) || m.beds.why(x + 0.3, z)) continue; Object.assign(p, { x, z: z - 1.4, rot: 0, slide: null }); break; } p.rot = 0; m.tick(1 / 30); });
  await press(page, 'KeyI'); await page.locator('#packGrid .slot.full[title="Grain"]').click(); await expect(page.locator('#packInfo')).toContainText('to sow'); await page.locator('#packInfo .btn', { hasText: 'Sow a bed here' }).click(); await step(page, 1); expect(await pack(page, 'item', 'grain')).toBe(5); const [b] = (await beds(page)).beds; expect(b.what).toBe('grain');
  await cmd(page, 'give wood 20'); const no = await from(page, 'systems/build.js', (m, [x, z]) => m.canStand(m.buildKinds().includes('chest') ? 'chest' : m.buildKinds()[0], x, z), [b.x, b.z]); expect(no.ok).toBe(false); expect(no.why).toBe('What you sowed grows here');
  const s = await from(page, 'systems/clock.js', (m) => m.daysGone()); await page.evaluate((v) => window.__meadow.days.set(v), s + 3.1); await teleport(page, b.x, b.z - 1.2, 0, 1); await step(page, 1.2); expect((await beds(page)).crops).toBeGreaterThan(5); expect(await offer(page)).toBe('Cut the grain');
  // room for two of the four it gives: it is not cut, or the other two would be lost
  const was = await page.evaluate(() => { const P = window.__meadow.store.pack, was = JSON.stringify(P); for (let i = 0; i < 24; i++) if (!P[i]) P[i] = { uid: 9000 + i, type: 'item', key: 'stone', n: 20 }; else if (P[i].key === 'grain') P[i].n = 18; return was; });
  expect(await offer(page)).toBe('Backpack is full'); await press(page, 'KeyE', 1); expect((await beds(page)).crops, 'it stands').toBeGreaterThan(5); await page.evaluate((was) => { const P = window.__meadow.store.pack; JSON.parse(was).forEach((q, i) => { P[i] = q; }); }, was); expect(await offer(page)).toBe('Cut the grain'); await press(page, 'KeyE', 1); expect(await pack(page, 'item', 'grain')).toBe(9);
  const cut = await beds(page); expect(cut.crops, 'bare earth').toBe(0); expect(cut.beds.map((q) => q.what)).toEqual([null]); expect(await offer(page)).not.toBe('Cut the grain');
  noErrors(errors);
});

test('beginning a planet again that you flew to: you land once more, with what the rocket brought', async ({ page }) => {
  const errors = await open(page, come()); await step(page, 1); await page.evaluate(() => { const m = window.__meadow; m.store.begun = 1; m.pack.view(); }); await atHatch(page); await press(page, 'KeyE', 0.6); expect(await pack(page, 'item', 'aluminium')).toBe(8);
  await page.evaluate(() => { window.__old = true; }); await Promise.all([page.waitForFunction(() => !window.__old && window.__meadow && window.__meadow.landed, null, { timeout: 150000 }), from(page, 'systems/save.js', (m) => { setTimeout(() => m.beginAgain(), 50); return true; })]); await step(page, 1);
  expect(await pack(page, 'item', 'aluminium')).toBe(0); expect(await pack(page, 'item', 'grain')).toBe(6); expect(await pack(page, 'item', 'bread')).toBe(3); const L = await page.evaluate(() => window.__meadow.landed); expect(L.left).toMatchObject({ aluminium: 8, circuit: 1 }); expect(L.cloth).toBe(true); noErrors(errors);
});
