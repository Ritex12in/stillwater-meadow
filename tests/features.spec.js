// End-to-end checks of the main features, driven through the real key bindings.
import { test, expect } from './harness.js';
import { open, step, teleport, actions, activity, press, pickFlowers, toastText, noErrors } from './helpers.js';

const side = (page) => page.evaluate(() => { const d = window.__meadow.geo.dockDir; return { x: d.z, z: -d.x }; });

test('fishing: cast, hook a bite, and the catch goes in the journal', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#18');
  await step(page, 0.5);
  await page.evaluate(() => { window.__meadow.pack.add('rod'); });
  const p = await page.evaluate(() => window.__meadow.geo.dockAt(5, 0));
  const s = await side(page);
  await teleport(page, p.x, p.z, s.x, s.z);
  await step(page, 0.4);
  expect((await actions(page)).map((a) => a.id)).toContain('fish-cast');
  // hold R to charge the cast, let go to throw
  await page.keyboard.down('KeyR'); await step(page, 0.7); await page.keyboard.up('KeyR');
  let info = await page.evaluate(() => window.__meadow.fishingInfo());
  for (let i = 0; i < 600 && info.state !== 'bite'; i++) { await step(page, 0.1); info = await page.evaluate(() => window.__meadow.fishingInfo()); }
  expect(info.state).toBe('bite');
  await page.keyboard.press('KeyR'); // strike while the float is under
  await step(page, 0.05);
  // the fight: reel in the rests, ease off when it pulls
  let down = false;
  for (let i = 0; i < 400; i++) {
    info = await page.evaluate(() => window.__meadow.fishingInfo());
    if (info.state !== 'fight') break;
    const want = (!info.pulling && info.tension < 0.75) || info.tension < 0.12;
    if (want && !down) { await page.keyboard.down('KeyR'); down = true; }
    if (!want && down) { await page.keyboard.up('KeyR'); down = false; }
    await step(page, 0.1);
  }
  if (down) await page.keyboard.up('KeyR');
  await step(page, 2);
  const journal = await page.evaluate(() => window.__meadow.store.journal);
  expect(Object.keys(journal).length).toBe(1);
  await expect(page.locator('#toast')).toContainText('You caught');
  expect((await page.evaluate(() => window.__meadow.pack.fish())).length, 'the catch went into the creel').toBe(1);
  noErrors(errors);
});

test('fishing punishes reeling non-stop: the line snaps', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#18');
  await step(page, 0.5);
  await page.evaluate(() => { window.__meadow.pack.add('rod'); });
  const p = await page.evaluate(() => window.__meadow.geo.dockAt(5, 0));
  const s = await side(page);
  await teleport(page, p.x, p.z, s.x, s.z);
  await step(page, 0.4);
  await page.keyboard.down('KeyR'); await step(page, 0.5); await page.keyboard.up('KeyR');
  let info = await page.evaluate(() => window.__meadow.fishingInfo());
  for (let i = 0; i < 600 && info.state !== 'bite'; i++) { await step(page, 0.1); info = await page.evaluate(() => window.__meadow.fishingInfo()); }
  await page.keyboard.press('KeyR');
  await page.keyboard.down('KeyR'); await step(page, 12); await page.keyboard.up('KeyR');
  await expect(page.locator('#toast')).toContainText('Snap');
  expect(await page.evaluate(() => window.__meadow.pack.fish().length)).toBe(0);
  noErrors(errors);
});

test('a fishing rod is made at the workbench, of three logs and a rope; without one nothing is cast', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#11');
  await step(page, 0.5);
  const cmd = (line) => page.evaluate((l) => window.__meadow.command(l), line), have = (id) => page.evaluate((q) => window.__meadow.pack.count('item', q), id);
  const p = await page.evaluate(() => window.__meadow.geo.dockAt(5, 0)), s = await side(page);
  await teleport(page, p.x, p.z, s.x, s.z);
  await step(page, 0.4);
  expect((await actions(page)).map((a) => a.id)).not.toContain('fish-cast');
  await cmd('item wood 5'); await cmd('item rope 2');
  const r = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/systems/recipes.js')), R = await import(url), q = R.recipeOf('rod'); return { at: q.at, cost: q.cost, hidden: !!q.hidden(), made: q.made(), again: !!q.hidden() }; });
  expect(r).toEqual({ at: 'bench', cost: { wood: 3, rope: 1 }, hidden: false, made: true, again: true });
  expect(await page.evaluate(() => window.__meadow.pack.count('rod'))).toBe(1);
  expect(await have('wood'), 'the bench takes the cost, not the rod itself').toBe(5);
  await step(page, 0.4);
  expect((await actions(page)).map((a) => a.id)).toContain('fish-cast');
  noErrors(errors);
});

test('campfire: light it and the animals gather round; logs can be sat on', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#21');
  await step(page, 0.5);
  await page.evaluate(() => window.__meadow.animals.forEach((a) => { a.tamed = true; })); // only your pets come to the fire
  const c = await page.evaluate(() => window.__meadow.geo.FIRE_SPOT);
  await teleport(page, c.x + 1.0, c.z + 0.6, -1, -0.6);
  await press(page, 'KeyE', 0.3);
  expect(await page.evaluate(() => window.__meadow.fire.on)).toBe(true);
  await step(page, 40);
  const gathered = await page.evaluate(() => { const c = window.__meadow.geo.FIRE_SPOT; return window.__meadow.animals.filter((a) => a.goal && a.goal.src === 'fire' && Math.hypot(a.x - c.x, a.z - c.z) < 3.5).length; });
  expect(gathered).toBeGreaterThanOrEqual(4);
  noErrors(errors);
});

test('flowers give seeds for the new land: they count among what the rocket brings', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#11');
  await step(page, 1.5);
  await pickFlowers(page, 3);
  expect(await page.evaluate(() => window.__meadow.pack.view().filter((it) => it && it.type === 'flower').length), 'they lie in the backpack').toBeGreaterThan(0);
  await page.keyboard.press('KeyI'); await step(page, 0.2);
  await expect(page.locator('#packGrid .slot.full[title*="seeds"]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  // with none in reach G says which have seeds, and where
  await page.evaluate(() => { const m = window.__meadow, p = m.player, near = () => m.flowers().some((f) => f.shown && Math.hypot(f.x - p.x, f.z - p.z) < 3); p.x = m.spawn.x; p.z = m.spawn.z; for (let n = 0; n < 80 && (n < 1 || near()); n++) { p.x += 1.2; for (let i = 0; i < 6; i++) m.tick(1 / 30); } });
  await press(page, 'KeyG', 0.3); expect(await toastText(page)).toContain('Only the tall flowers have seeds');
  noErrors(errors);
});

test('a tamed dog smells ore and marks it on the map, gets on a machine with you and off again; beside it the night is warmer', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await step(page, 0.5);
  const found = await page.evaluate(async () => {
    const all = performance.getEntriesByType('resource').map((e) => e.name), mod = (n) => import(all.find((u) => u.includes('/src/' + n)));
    const [V, T, N] = await Promise.all(['world/veins.js', 'systems/taken.js', 'systems/needs.js'].map(mod)), m = window.__meadow, P = m.player, dog = m.animals[0];
    const near = (r) => V.veinsNear(P.x, P.z, r), v = near(2500).find((q) => { for (let a = 0; a < 6.28; a += 0.4) { const x = q.x + Math.cos(a) * 70, z = q.z + Math.sin(a) * 70; if ([0, 4, 8].every((d) => m.geo.walkable(x + d, z))) { q.by = { x, z }; return true; } } return false; });
    if (!v) return null;
    const { by } = v; m.travelTo(by.x, by.z); for (let i = 0; i < 10; i++) m.tick(1 / 30);
    const before = T.taken.known.length, cold = N.heatAt(P.x, P.z);
    m.animals.forEach((a) => { a.x = P.x + 60; a.z = P.z + 60; }); Object.assign(dog, { tamed: true, name: 'Biscuit', state: 'follow', timer: 60, x: P.x + 1.5, z: P.z, goal: null });
    const warm = N.heatAt(P.x, P.z);
    for (let i = 0; i < 1000 && T.taken.known.length === before; i++) { m.tick(1 / 30); // (it takes its time: nothing in the first 20 s)
      dog.state = 'follow'; dog.timer = 60; }
    return { before, now: T.taken.known.length, said: document.getElementById('toast').textContent, cold, warm };
  });
  expect(found, 'a vein somewhere about').not.toBeNull();
  expect(found.now, 'one find').toBe(found.before + 1); expect(found.said).toContain('Biscuit has a scent');
  expect(found.warm - found.cold, 'warmer beside it').toBeGreaterThanOrEqual(7);
  const ride = (line) => page.evaluate((l) => window.__meadow.command(l), line), dog = () => page.evaluate(() => { const m = window.__meadow, a = m.animals[0]; return { aboard: !!a.aboard, seen: a.root.visible, far: Math.hypot(a.x - m.player.x, a.z - m.player.z) }; });
  await page.evaluate(() => { const m = window.__meadow, a = m.animals[0]; a.x = m.player.x + 1.5; a.z = m.player.z; a.state = 'follow'; a.timer = 60; });
  await ride('ride buggy'); await step(page, 0.5);
  expect(await dog(), 'on the machine with you').toMatchObject({ aboard: true, seen: false });
  await press(page, 'KeyE', 2);
  const off = await dog(); expect(off).toMatchObject({ aboard: false, seen: true }); expect(off.far, 'and down beside you').toBeLessThan(6);
  noErrors(errors);
});

test('dogs following you fan out instead of overlapping', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  await step(page, 0.5);
  const min = await page.evaluate(() => {
    const m = window.__meadow;
    const dogs = m.animals.filter((a) => a.kind === 'dog');
    dogs.forEach((a) => { a.tamed = true; a.sit = 0; a.sitting = false; a.state = 'follow'; a.timer = 999; a.side = 0.3; a.x = m.player.x + 1; a.z = m.player.z + 1; });
    let best = 99;
    for (let i = 0; i < 30 * 40; i++) {
      m.tick(1 / 30);
      if (i > 30 * 15) for (let x = 0; x < dogs.length; x++) for (let y = x + 1; y < dogs.length; y++) best = Math.min(best, Math.hypot(dogs[x].x - dogs[y].x, dogs[x].z - dogs[y].z));
    }
    return best;
  });
  expect(min).toBeGreaterThan(1.5);
  noErrors(errors);
});

test('feeding a dog fish tames it: then you name it, pet it, and it greets you after a reload', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  await step(page, 0.5);
  await page.evaluate(() => { window.__meadow.pack.add('item', 'bread'); });
  // the others stay at home, out of the way, so T always means this dog
  const dog = await page.evaluate(() => {
    const [a, ...rest] = window.__meadow.animals;
    rest.forEach((o, i) => { o.x = a.x + 30 + i * 3; o.z = a.z; o.home = { x: o.x, z: o.z }; o.hasTarget = false; });
    return { x: a.x, z: a.z };
  });
  await teleport(page, dog.x + 1.2, dog.z);
  await step(page, 0.2);
  expect((await actions(page)).find((a) => a.id === 'pet-untamed'), 'not yours yet, so no petting').toBeTruthy();
  // a loaf of bread is worth 1; now you know it loves perch
  await press(page, 'KeyT', 0.3);
  let pet = (await page.evaluate(() => window.__meadow.pets()))[0];
  expect(pet.trust).toBe(1); expect(await page.evaluate(() => window.__meadow.pack.count('item', 'bread')), 'the loaf is eaten').toBe(0);
  expect(pet.favKnown, 'favourite revealed').toBe(true);
  expect(pet.tamed, 'not yet tamed').toBe(false);
  // it's chewing for some seconds; after that, its favourite (perch, worth 2 x 2) wins it over
  await step(page, 13); await page.evaluate(() => { window.__meadow.pack.add('fish', 'perch', 20); });
  const d = await page.evaluate(() => { const a = window.__meadow.animals[0]; return { x: a.x, z: a.z }; });
  await teleport(page, d.x + 1.2, d.z);
  await step(page, 0.2);
  await press(page, 'KeyT', 1.5);
  pet = (await page.evaluate(() => window.__meadow.pets()))[0];
  expect(pet.tamed).toBe(true);
  expect(await page.evaluate(() => window.__meadow.pack.fish().length)).toBe(0);
  await expect(page.locator('#nameDialog')).toBeVisible();
  await page.locator('#nameInput').fill('Biscuit');
  await page.locator('#nameInput').press('Enter');
  await step(page, 0.3);
  expect(await page.evaluate(() => window.__meadow.animals[0].name)).toBe('Biscuit');
  const d2 = await page.evaluate(() => { const a = window.__meadow.animals[0]; return { x: a.x, z: a.z }; });
  await teleport(page, d2.x + 1.2, d2.z);
  await step(page, 0.2);
  expect((await actions(page)).map((a) => a.id)).toContain('pet');
  await page.evaluate(() => { window.__meadow.animals[0].bond = 0.8; window.dispatchEvent(new Event('pagehide')); });
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  await page.waitForTimeout(1500);
  await expect(page.locator('#toast')).toContainText('Biscuit runs over to greet you');
  expect(await page.evaluate(() => window.__meadow.animals[0].state)).toBe('follow');
  expect((await page.evaluate(() => window.__meadow.pets()))[0].tamed).toBe(true);
  noErrors(errors);
});

test('an untamed cat runs from you, but eats a thrown fish if you keep still at a distance', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer');
  await step(page, 0.5);
  await page.evaluate(() => { window.__meadow.pack.add('fish', 'minnow', 8); });
  // (a spot 5 m from the cat on the land side, away from the lake, and the way from there to the cat)
  const landward = () => page.evaluate(() => {
    const m = window.__meadow, a = m.animals[3], h = m.home, d = Math.hypot(a.x - h.x, a.z - h.z), ux = (a.x - h.x) / d, uz = (a.z - h.z) / d;
    return { x: a.x + ux * 5, z: a.z + uz * 5, fx: -ux, fz: -uz };
  });
  const cat = await landward();
  // walk straight at it: it bolts
  await teleport(page, cat.x, cat.z, cat.fx, cat.fz);
  await page.keyboard.down('KeyW'); await step(page, 0.8); await page.keyboard.up('KeyW');
  await step(page, 0.4);
  const fled = await page.evaluate(() => window.__meadow.pets()[3]);
  expect(['flee', 'wary', 'cornered']).toContain(fled.state);
  // from a few metres off, throw it the fish, then keep still
  await step(page, 4);
  const c2 = await landward();
  await teleport(page, c2.x, c2.z, c2.fx, c2.fz);
  await step(page, 0.2);
  const throwIt = (await actions(page)).find((a) => a.id === 'feed');
  expect(throwIt && throwIt.label).toContain('Throw');
  await press(page, 'KeyT', 0.2);
  // (it may come your way on its walk, take fright and run a few metres before it dares: a minute at the most)
  let fed = await page.evaluate(() => window.__meadow.pets()[3]);
  for (let i = 0; i < 60 && !fed.trust; i++) { await step(page, 1); fed = await page.evaluate(() => window.__meadow.pets()[3]); }
  expect(fed.trust, 'its favourite minnow: 1 x 2').toBe(2);
  expect(fed.favKnown).toBe(true);
  expect(fed.tamed).toBe(false);
  noErrors(errors);
});

test('stargazing: lie down at night and see a shooting star', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#23');
  await step(page, 1);
  await press(page, 'KeyZ', 15);
  expect(await activity(page)).toBe('lie');
  expect(await toastText(page)).toContain('shooting star');
  noErrors(errors);
});

test('frame cost stays small', async ({ page }) => {
  const errors = await open(page, 'weather=storm', '#20');
  await step(page, 1);
  const ms = await page.evaluate(() => { const t0 = performance.now(); for (let i = 0; i < 300; i++) window.__meadow.tick(1 / 60); return (performance.now() - t0) / 300; });
  console.log(`simulation: ${ms.toFixed(2)} ms per frame (excluding rendering)`);
  expect(ms).toBeLessThan(6);
  noErrors(errors);
});

test('fishing in a river: cast from the bank, the float rides the river, a river fish bites', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#8');
  await step(page, 0.5);
  await page.evaluate(() => { window.__meadow.pack.add('rod'); });
  // on the bank of a calm river near home, facing across it
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const SH = await import(url('/src/core/shape.js')), m = window.__meadow, H = m.home;
    const v = SH.riversNear(H.x, H.z, 5000).filter((q) => !q.fall.some((f) => f) && q.w[q.n >> 1] > 3 && SH.riverIce(q) < 0.1) // (one that runs: toward the pole they are frozen the year round)
     .sort((a, b) => Math.hypot(a.x[0] - H.x, a.z[0] - H.z) - Math.hypot(b.x[0] - H.x, b.z[0] - H.z))[0];
    const i = v.n >> 1, tx = v.x[i + 1] - v.x[i], tz = v.z[i + 1] - v.z[i], tl = Math.hypot(tx, tz), nx = -tz / tl, nz = tx / tl, off = v.w[i] / 2 + 1.2;
    return { x: v.x[i] + nx * off, z: v.z[i] + nz * off, fx: -nx, fz: -nz, lv: v.lv[i] };
  });
  await page.evaluate(({ x, z, fx, fz }) => window.__meadow.travelTo(x, z, x + fx, z + fz), r);
  await step(page, 0.6);
  expect((await actions(page)).map((a) => a.id)).toContain('fish-cast');
  await page.keyboard.down('KeyR'); await step(page, 0.3); await page.keyboard.up('KeyR');
  let info = await page.evaluate(() => window.__meadow.fishingInfo());
  for (let i = 0; i < 600 && info.state !== 'bite'; i++) { await step(page, 0.1); info = await page.evaluate(() => window.__meadow.fishingInfo()); }
  expect(info.state).toBe('bite');
  expect(info.river, 'the float is in the river').toBe(true);
  expect(Math.abs(info.floatY - r.lv), 'it rides the river, not the lakes\' level').toBeLessThan(0.2);
  expect(['trout', 'minnow', 'char', 'perch', 'bluegill', 'pike', 'catfish', 'carp', 'koi', 'pupfish', 'bowfin', 'glowfin', 'ember']).toContain(info.species);
  noErrors(errors);
});
