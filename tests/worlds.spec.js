// Worlds: a new player gets a world of their own, kept in the save; each world keeps its own places.
import { test, expect } from './harness.js';
import { open, heard, step, teleport, press, actions, pickFlowers, noErrors } from './helpers.js';

/** Load the game at an address as it is (no world pinned), and wait for it. */
async function visit(page, address) {
  const errors = heard(page); await page.goto(address);
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  return errors;
}
const again = async (page, address) => {
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))); // (the save is written as the page goes)
  await page.goto(address);
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
};
const world = (page) => page.evaluate(() => ({ seed: window.__meadow.seed, shown: document.getElementById('seedNo').textContent, seeds: window.__meadow.pack.count('flower') }));

test('a new player gets a world of their own, kept in the save; any text is a seed; each world keeps its own places, and an old save is world 1', async ({ page }) => {
  const errors = await visit(page, '/?weather=clear&season=summer#11');
  const mine = await world(page);
  expect(mine.seed, 'a world picked at random, not the first one').toBeGreaterThan(1);
  expect(mine.seed).toBeLessThanOrEqual(4294967295);
  expect(mine.shown, 'its number is shown').toBe(String(mine.seed));
  // gather some seeds in this world: the backpack belongs to the world
  await step(page, 1.5);
  await pickFlowers(page, 3);
  // the same world on coming back, with what you gathered in it
  await again(page, '/?weather=clear#11');
  const back = await world(page);
  expect(back.seed).toBe(mine.seed);
  expect(back.seeds).toBe(3);
  // a link to another world takes you there: nothing gathered yet, and it is the world you are in from now on
  await again(page, '/?weather=clear&seed=7#11');
  expect(await world(page)).toEqual({ seed: 7, shown: '7', seeds: 0 });
  await again(page, '/?weather=clear#11');
  expect((await world(page)).seed, 'the last world played').toBe(7);
  // back to your own world by its number: the seeds are still there
  await again(page, `/?weather=clear&seed=${mine.seed}#11`);
  const home = await world(page);
  expect(home.seed).toBe(mine.seed);
  expect(home.seeds).toBe(3);
  // an empty seed is ignored: you stay in the world you were in
  await again(page, '/?weather=clear&seed=%20#11');
  expect((await world(page)).seed).toBe(mine.seed);
  // any text is a seed, as in Minecraft: the same text, the same world; other text, another world
  await again(page, '/?weather=clear&seed=' + encodeURIComponent('Cherry valley') + '#11');
  const text = await world(page);
  expect(text.shown).toBe('Cherry valley');
  const land = () => page.evaluate(() => { const m = window.__meadow; return [m.home.x, m.home.z, m.geo.height(m.home.x + 300, m.home.z - 200)].map((v) => v.toFixed(3)).join(','); });
  const cherry = await land();
  await again(page, '/?weather=clear&seed=' + encodeURIComponent('Cherry valley') + '#11');
  expect((await world(page)).seed).toBe(text.seed);
  expect(await land(), 'the same text, the same land').toBe(cherry);
  await again(page, '/?weather=clear&seed=' + encodeURIComponent('Cherry valley!') + '#11');
  expect((await world(page)).seed).not.toBe(text.seed);
  expect(await land(), 'other text, other land').not.toBe(cherry);
  // a number with leading zeros is that number
  await again(page, '/?weather=clear&seed=007#11');
  expect(await world(page)).toEqual({ seed: 7, shown: '7', seeds: 0 });
  // a save from before worlds had numbers is world 1, with its places
  await page.evaluate(() => {
    localStorage.setItem('stillwater-meadow', JSON.stringify({ version: 2, lastVisit: Date.now() - 1000, settings: {}, journal: {}, creel: [{ id: 'perch', cm: 20 }] }));
    Storage.prototype.setItem = function () {}; // (this page must not write its own save over the old one as it goes)
  });
  await page.goto('/?weather=clear#11');
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const old = await world(page);
  expect(old.seed).toBe(1);
  expect(await page.evaluate(() => window.__meadow.pack.fish().length), 'with what it held').toBe(1);
  noErrors(errors);
});

test('the backpack holds what you carry in slots, and the compass points true: north as the sky has it, home and the shrine marked', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await step(page, 0.5);
  // nothing carried yet
  // (the backpack starts with a tent and lanterns: features/camp.js)
  expect((await page.evaluate(() => window.__meadow.backpack())).filter(Boolean).map((t) => t.type)).toEqual(['tent', 'lantern']);
  await press(page, 'KeyI', 0.2);
  expect(await page.locator('#backpack').isVisible()).toBe(true);
  await expect(page.locator('#packGrid .slot'), 'its 24 places, and the 8 of the belt').toHaveCount(32);
  await expect(page.locator('#packInfo')).toContainText('Nothing in it yet');
  await press(page, 'KeyI', 0.2);
  // a rod and two fish of one kind: the fish stacked in the first place, the rod on the belt with the rest of your gear
  await page.evaluate(() => { const p = window.__meadow.pack; p.add('rod'); p.add('fish', 'perch', 20); p.add('fish', 'perch', 24); p.add('tool', 'axe-stone'); });
  const held = (await page.evaluate(() => window.__meadow.backpack())).filter(Boolean);
  expect(held.map((t) => `${t.type} ${t.name} ${t.n}`)).toEqual(['fish Yellow Perch 2', 'tent Tent 1', 'lantern Lantern 8', 'rod Fishing rod 1', 'tool Stone axe 1']);
  expect(await page.evaluate(() => window.__meadow.pack.view().map((it, i) => (it ? i : -1)).filter((i) => i >= 0)), 'gear takes none of the 24').toEqual([0, 24, 25, 26, 27]);
  await press(page, 'KeyI', 0.2);
  await expect(page.locator('#packGrid .slot.full')).toHaveCount(5);
  await page.locator('#packGrid .slot.full').nth(0).click();
  await expect(page.locator('#packInfo')).toContainText('20 cm, 24 cm');
  // the arrow keys go on from there down to the belt, and Enter takes what is chosen in hand
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown']) await press(page, key, 0.1);
  await expect(page.locator('#packInfo b')).toHaveText('Tent');
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter']) await press(page, key, 0.1);
  expect(await page.evaluate(() => (window.__meadow.pack.held() || {}).type)).toBe('tool');
  await press(page, 'Enter', 0.1);
  expect(await page.evaluate(() => window.__meadow.pack.held() || null), 'and puts it away').toBeNull();
  await press(page, 'KeyI', 0.2);

  // the compass: facing north (-z) reads 0, facing east (+x) reads 90 (the sun rises in the east: +x)
  const heading = async (fx, fz) => {
    const p = await page.evaluate(() => ({ x: window.__meadow.player.x, z: window.__meadow.player.z }));
    await teleport(page, p.x, p.z, fx, fz);
    await step(page, 1.2); // (the camera eases round)
    return page.evaluate(() => window.__meadow.compass().heading);
  };
  const north = await heading(0, -1), east = await heading(1, 0);
  expect(Math.min(north, 360 - north)).toBeLessThan(3);
  expect(Math.abs(east - 90)).toBeLessThan(3);
  const sunrise = await page.evaluate(() => { const m = window.__meadow; m.timeCtl.live = false; m.timeCtl.target = m.timeCtl.hour = 6.5; m.tick(0.01); return { x: m.sunDir.x, z: m.sunDir.z }; });
  expect(sunrise.x, 'the sun comes up in the east').toBeGreaterThan(0.5);

  // far from home: the home lake is marked, the way it lies, and the nearest shrine is marked too
  const far = await page.evaluate(() => { const m = window.__meadow, L = m.lakes(3000).filter((q) => q.id !== 'home').pop(); m.visitLake(L.id); for (let i = 0; i < 20; i++) m.tick(1 / 30); return { name: L.name }; });
  await expect(page.locator('#toast')).toContainText(far.name);
  const marks = await page.evaluate(() => { const m = window.__meadow; for (let i = 0; i < 20; i++) m.tick(1 / 30); return { view: m.compass(), p: { x: m.player.x, z: m.player.z }, home: m.home, shrine: m.shrines(2500)[0] }; });
  const home = marks.view.marks.find((k) => k.kind === 'home');
  expect(home, 'home is on the compass').toBeTruthy();
  const want = ((Math.atan2(marks.home.x - marks.p.x, -(marks.home.z - marks.p.z)) * 180) / Math.PI + 360) % 360;
  expect(Math.abs(((home.bearing - want + 540) % 360) - 180)).toBeLessThan(1);
  expect(marks.view.marks.some((k) => k.kind === 'shrine' && k.name === marks.shrine.name)).toBe(true);
  expect(marks.view.marks.length).toBeLessThanOrEqual(4);
  noErrors(errors);
});

test('an older save moves what you carried into the backpack: the rod and the fish from the creel', async ({ page }) => {
  const errors = await visit(page, '/?seed=1&weather=clear#12');
  await page.evaluate(() => {
    localStorage.setItem('stillwater-meadow', JSON.stringify({ version: 2, seed: 1, lastVisit: Date.now() - 1000, settings: {}, journal: { perch: { n: 2, best: 24 } }, creel: [{ id: 'perch', cm: 20 }, { id: 'carp', cm: 41 }, { id: 'perch', cm: 24 }] }));
    Storage.prototype.setItem = function () {}; // (this page must not write its own save over the old one as it goes)
  });
  await page.reload({ timeout: 150000 }); // (as long as open() allows: in software drawing a reload builds the world again in 25 to 35 s)
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const got = await page.evaluate(() => window.__meadow.pack.view().filter(Boolean).map((it) => `${it.type}:${it.key || ''}:${it.n}:${(it.list || []).join('/')}`));
  expect(got.slice(0, 2)).toEqual(['fish:perch:2:20/24', 'fish:carp:1:41']); expect(got.slice(2).sort(), 'and on the belt the rod and the camp kit everyone is given').toEqual(['lantern::8:', 'rod::1:', 'tent::1:']);
  noErrors(errors);
});

test('a world from before the land changed: its map, places, waystones, tracking, camp and lanterns are cleared once, the lanterns back in the backpack; what you carry and your journal are kept', async ({ page }) => {
  const errors = await visit(page, '/?seed=1&weather=clear#12');
  await page.evaluate(() => {
    const full = btoa(String.fromCharCode.apply(null, new Uint8Array(128).fill(255)));
    // (a save as it was before the climate went by latitude: no number for the land's making)
    localStorage.setItem('stillwater-meadow', JSON.stringify({ version: 3, seed: 1, seedText: '1', lastVisit: Date.now() - 1000, settings: {}, journal: { perch: { n: 2, best: 24 } }, campKit: true, packUid: 3,
      pack: [{ uid: 1, type: 'rod', key: null, n: 1 }, { uid: 2, type: 'tent', key: null, n: 1 }, { uid: 3, type: 'lantern', key: null, n: 5 }].concat(Array.from({ length: 21 }, () => null)),
      where: { seed: 1, x: 1400, z: 900 }, found: [{ id: 'lake:home', kind: 'lake', name: 'Stillwater', x: 0, z: 0 }, { id: 'site:castle:0:0', kind: 'castle', name: 'Old castle', x: 900, z: 900 }],
      waypoints: [{ id: 'waystone:9:9', name: 'Gone waystone', x: 5000, z: 5000 }], track: { id: 'waystone:9:9', name: 'Gone waystone', x: 5000, z: 5000 }, camp: { x: 800, z: 800 }, lanterns: [{ x: 1, z: 1 }, { x: 2, z: 2 }, { x: 3, z: 3 }], explored: { '0,0': full, '1,0': full } }));
    Storage.prototype.setItem = function () {}; // (this page must not write its own save over the old one as it goes)
  });
  await page.reload({ timeout: 150000 });
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const got = await page.evaluate(() => { const m = window.__meadow, s = m.store; for (let i = 0; i < 45; i++) m.tick(1 / 30); return { gen: s.gen, found: m.found().map((f) => f.id), read: m.waypoints.read.length, track: m.waypoints.track, camp: s.camp || null, lanterns: (s.lanterns || []).length, cells: m.map.cells, pack: m.pack.view().filter(Boolean).map((it) => `${it.type}:${it.n}`), free: m.pack.view().slice(0, 24).filter((it) => !it).length, journal: s.journal, far: Math.hypot(m.player.x - m.spawn.x, m.player.z - m.spawn.z) }; });
  expect(got.gen, 'the number of the land is kept from now on').toBeGreaterThanOrEqual(2);
  expect(got.found, 'only what you find afresh (the home lake, where you now stand)').toEqual(['lake:home']);
  expect(got.read).toBe(0);
  expect(got.track).toBeNull();
  expect(got.camp).toBeNull();
  expect(got.lanterns).toBe(0);
  expect(got.cells, 'the map begins again where you stand').toBeLessThan(160);
  expect(got.far, 'you begin by the home lake again').toBeLessThan(5);
  expect([...got.pack].sort(), 'the three lanterns that stood are back in the backpack').toEqual(['lantern:8', 'rod:1', 'tent:1']); expect(got.free, 'and all of it has gone over to the belt').toBe(24);
  expect(got.journal).toEqual({ perch: { n: 2, best: 24 } });
  // the start screen gives way to a line saying so
  await page.evaluate(() => { const b = document.getElementById('startBtn'); if (b && !b.hidden) b.click(); });
  await expect(page.locator('#toast')).toContainText('The world has changed since you were last here', { timeout: 15000 });
  noErrors(errors);
});

test('flower seeds go into the backpack, 32 of a kind to a stack; a full backpack takes no more', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#11');
  await step(page, 1.5);
  const nearest = (skip = []) => page.evaluate((skip) => { const m = window.__meadow; return m.flowers().filter((it) => it.shown && !skip.includes(it.id)).sort((a, b) => Math.hypot(a.x - m.player.x, a.z - m.player.z) - Math.hypot(b.x - m.player.x, b.z - m.player.z))[0]; }, skip);
  // a stack holds 32 flowers of a kind; a full backpack takes no more, and says so
  const full = await page.evaluate(() => {
    const p = window.__meadow.pack;
    for (let i = 0; i < 40; i++) p.add('flower', 0, '#ffffff');
    const stacks = p.view().filter((it) => it && it.type === 'flower' && it.key === 0).map((it) => it.n);
    for (let k = 0; k < 30; k++) p.addItem({ type: 'fish', key: 'k' + k, n: 1, list: [20] });
    while (p.add('rod'));
    while (p.add('flower', 0, '#ffffff')); // (and the last stack of flowers)
    return { stacks, filled: p.view().every(Boolean), flowers: p.count('flower') };
  });
  expect(full.stacks).toEqual([32, 8]);
  expect(full.filled).toBe(true);
  const f = await nearest();
  await teleport(page, f.x + 0.4, f.z);
  await step(page, 0.4);
  const pick = (await actions(page)).find((a) => a.id === 'pick');
  expect(pick && pick.label).toBe('Backpack is full');
  await press(page, 'KeyG', 0.5);
  expect(await page.evaluate(() => window.__meadow.pack.count('flower')), 'nothing picked').toBe(full.flowers);
  noErrors(errors);
});

test('what stands along the top: a sign for each kind of place; something to drink for whoever is thirsty; a lake named when you stand by it; the night by its name, and the hour at home when it is another', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', ''); const cmd = (line) => page.evaluate((l) => String(window.__meadow.command(l)), line), marks = () => page.evaluate(() => window.__meadow.compass().marks.map((k) => k.kind)); await cmd('time 12'); await step(page, 1);
  await expect(page.locator('#clock')).toContainText('Day 1'); await cmd('time 2'); await step(page, 1); await expect(page.locator('#clock'), 'before five in the morning it is still the night of the day before').toContainText('Night 1'); await cmd('time 12'); await step(page, 1);
  const signs = await page.evaluate(() => [...document.querySelectorAll('#compass .mark')].filter((m) => !m.hidden).map((m) => ({ name: m.querySelector('b').textContent, sign: (m.querySelector('path').getAttribute('d') || '').length, big: m.querySelector('svg').getBoundingClientRect().width }))); expect(signs.length).toBeGreaterThan(0); for (const s of signs) { expect(s.sign, s.name).toBeGreaterThan(10); expect(s.big, s.name).toBeGreaterThan(8); }
  // away from home's lake, so that the water is somewhere else than underfoot
  const away = await page.evaluate(() => { const m = window.__meadow, h = m.home; for (let r = 260; r < 900; r += 40) for (let a = 0; a < 6.28; a += 0.4) { const x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r, L = m.lakes(3000).map((q) => Math.hypot(q.x - x, q.z - z) - q.r); if (Math.min(...L) > 45 && m.geo.walkable(x, z)) return { x, z }; } return null; }); expect(away).toBeTruthy(); await cmd(`tp ${away.x} ${away.z}`); await step(page, 1.5); expect(await marks()).not.toContain('drink');
  await cmd('need water 0.2'); await expect.poll(async () => { await step(page, 0.6); return (await marks()).includes('drink'); }, { timeout: 20000, message: 'the way to the water' }).toBe(true); await cmd('need all 1'); await step(page, 1.2); expect(await marks(), 'and gone once you have drunk').not.toContain('drink');
  // a lake: not named from afar, though it is the nearest; named at its shore
  const lake = await page.evaluate(() => { const m = window.__meadow, p = m.player, L = m.lakes(6000).filter((q) => q.id !== 'home').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; return { name: L.name, x: L.x, z: L.z, r: L.r }; }), said = () => page.evaluate(() => window.__said.join(' | '));
  await page.evaluate(() => { window.__said = []; new MutationObserver(() => window.__said.push(document.getElementById('toast').textContent)).observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true }); }); await cmd(`tp ${lake.x + lake.r + 130} ${lake.z}`); await step(page, 2); await page.waitForTimeout(2300); expect(await said()).not.toContain(lake.name + ' · ');
  await cmd(`tp ${lake.x + lake.r + 8} ${lake.z}`); await step(page, 2); await expect.poll(said, { timeout: 8000 }).toContain(lake.name + ' · ');
  // two hours to the east
  await cmd('tp 40N 40E'); await step(page, 2); await expect(page.locator('#toast')).toContainText('to the east the sun rises earlier');
  noErrors(errors);
});
