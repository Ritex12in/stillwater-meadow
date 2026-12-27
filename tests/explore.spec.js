// Exploring: places found and gone back to, postcards, your own camp and lanterns, skating, the
// the view distance, and the characters.
import { test, expect } from './harness.js';
import { open, step, teleport, press, actions, noErrors } from './helpers.js';
import { SPOTS } from './spots.js';

const nearestSite = (page, kind) => page.evaluate(async (kind) => {
  const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
  const SH = await import(url('/src/core/shape.js')), m = window.__meadow;
  const s = SH.sitesNear(m.home.x, m.home.z, 6000, kind)[0];
  return s ? { x: s.x, z: s.z, y: s.y, id: s.id } : null;
}, kind);

test('places: one that the land hides from you is not found till you see it', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  const r = await page.evaluate(async () => {
    const S = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/core/shape.js'))), m = window.__meadow, P = m.player, ids = () => m.found().map((f) => f.id);
    // a cairn or a circle on a height, and a spot within thirty metres of it from where the ground rises above the eye
    for (let R = 400; R < 9000; R += 400) for (let k = 0; k < 24; k++) for (const s of S.sitesNear(m.spawn.x + Math.sin(k / 24 * 6.2832) * R, m.spawn.z + Math.cos(k / 24 * 6.2832) * R, 250)) {
      if (!/cairn|circle|tower/.test(s.kind)) continue; const top = S.heightAt(s.x, s.z) + 3;
      for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832, x = s.x + Math.sin(a) * 27, z = s.z + Math.cos(a) * 27, y = S.heightAt(x, z) + 1.4; if (!S.walkable(x, z)) continue; let over = 0; for (let q = 1; q < 12; q++) over = Math.max(over, S.heightAt(x + (s.x - x) * q / 12, z + (s.z - z) * q / 12) - (y + (top - y) * q / 12)); if (over < 1.5) continue;
        m.travelTo(x, z); for (let n = 0; n < 40; n++) { m.tick(0.05); P.x = x; P.z = z; } const below = ids().includes('site:' + s.id); m.travelTo(s.x + 5, s.z + 3); for (let n = 0; n < 40; n++) m.tick(0.05); return { kind: s.kind, below, there: ids().includes('site:' + s.id), over }; }
    } return null;
  });
  expect(r, 'a place behind a rise').toBeTruthy(); expect(r.below, 'hidden: ' + JSON.stringify(r)).toBe(false); expect(r.there, 'and before it, found').toBe(true); noErrors(errors);
});

test('places: coming to one finds it, the travel log lists it, and a photo there is a card in the album for its kind', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await step(page, 1.2);
  expect((await page.evaluate(() => window.__meadow.found())).map((f) => f.kind), 'the home lake, found as you start').toContain('lake');
  const c = await nearestSite(page, 'castle');
  expect(c, 'a castle somewhere near').not.toBeNull();
  await page.evaluate((c) => { const m = window.__meadow; m.travelTo(c.x + 30, c.z); for (let i = 0; i < 45; i++) m.tick(1 / 30); }, c);
  const found = await page.evaluate(() => window.__meadow.found());
  expect(found.some((f) => f.kind === 'castle'), 'the castle found').toBe(true);
  expect(await page.evaluate(() => window.__meadow.landmarks().some((l) => l.kind === 'castle')), 'and standing there').toBe(true);
  // at home the travel log has it; and it takes nobody anywhere
  await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x, m.spawn.z); for (let i = 0; i < 5; i++) m.tick(1 / 30); });
  await page.keyboard.press('KeyJ');
  await step(page, 0.2);
  const row = page.locator('#placeList li', { hasText: 'Castle' }).first();
  await expect(row).toBeVisible(); expect(await page.locator('#placeList button').count()).toBe(0);
  await page.keyboard.press('Escape');
  await page.evaluate((c) => { const m = window.__meadow; m.travelTo(c.x + 30, c.z); for (let i = 0; i < 15; i++) m.tick(1 / 30); }, c);
  // a photo here is the castle's card in the album
  await page.keyboard.press('KeyP');
  await step(page, 0.3);
  await page.click('#photoSave');
  await step(page, 0.5);
  await page.click('#photoExit');
  const cards = await page.evaluate(() => Object.keys(window.__meadow.store.album || {})); // (the album: a card for each kind, step 5)
  expect(cards).toContain('castle');
  noErrors(errors);
});

test('your own camp and lanterns: pitch the tent, set lanterns down and pick them up; they stay in this world', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await step(page, 0.5);
  expect(await page.evaluate(() => window.__meadow.pack.count('lantern'))).toBe(8);
  // pitch the tent: from the backpack
  const spot = await page.evaluate(() => { const m = window.__meadow, h = m.home, d = 1 / Math.hypot(m.spawn.x - h.x, m.spawn.z - h.z); return { x: m.spawn.x + (m.spawn.x - h.x) * d * 10, z: m.spawn.z + (m.spawn.z - h.z) * d * 10, fx: (m.spawn.x - h.x) * d, fz: (m.spawn.z - h.z) * d }; });
  await teleport(page, spot.x, spot.z, spot.fx, spot.fz);
  await page.evaluate((s) => { window.__meadow.player.rot = Math.atan2(s.fx, s.fz); }, spot);
  await page.keyboard.press('KeyI');
  await step(page, 0.2);
  await page.locator('#packGrid .slot.full', { has: page.locator('svg') }).first().click();
  const tentSlot = page.locator('#packGrid .slot.full[title="Tent"]');
  await tentSlot.click();
  await page.locator('#packInfo button', { hasText: 'Pitch camp here' }).click();
  await step(page, 0.3);
  const camp = await page.evaluate(() => window.__meadow.store.camp);
  expect(camp, 'pitched').toBeTruthy();
  expect(await page.evaluate(() => window.__meadow.compass().marks.some((k) => k.name === 'Your camp')), 'on the compass, from further off').toBe(false);
  // a lantern down, then picked up again
  await page.keyboard.press('KeyI');
  await step(page, 0.2);
  await page.locator('#packGrid .slot.full[title="Lantern"]').click();
  await page.locator('#packInfo button', { hasText: 'Set one down here' }).click();
  await step(page, 0.3);
  expect(await page.evaluate(() => ({ placed: window.__meadow.store.lanterns.length, left: window.__meadow.pack.count('lantern') }))).toEqual({ placed: 1, left: 7 });
  expect((await actions(page)).map((a) => a.id)).toContain('lantern-up');
  await press(page, 'KeyE', 0.3);
  expect(await page.evaluate(() => ({ placed: window.__meadow.store.lanterns.length, left: window.__meadow.pack.count('lantern') }))).toEqual({ placed: 0, left: 8 });
  // moved from further off, it asks once more, and stands where it was until you say yes
  await page.evaluate(() => { const m = window.__meadow, P = m.player, X = P.x, Z = P.z, ok = (x, z) => { for (let a = 0; a < 6.3; a += 0.5) for (const r of [0, 1.2, 2.4]) if (!m.geo.walkable(x + Math.sin(a) * r, z + Math.cos(a) * r) || m.blockedAt(x + Math.sin(a) * r, z + Math.cos(a) * r)) return false; return true; }; for (let r = 40; r < 200; r += 2) for (let a = 0; a < 6.28; a += 0.2) { const x = X + Math.sin(a) * r, z = Z + Math.cos(a) * r; if (ok(x, z)) { P.slide = null; P.x = x; P.z = z; return; } } }); await step(page, 0.5);
  await press(page, 'KeyI', 0.2); await tentSlot.click(); await page.locator('#packInfo button', { hasText: 'Move my camp here' }).click(); await step(page, 0.2);
  const sure = page.locator('#packInfo button', { hasText: 'Yes, move it' }); await expect(sure, 'it asks once more, and says how far').toHaveText(/Yes, move it \d+ m/); expect(await page.evaluate(() => window.__meadow.store.camp)).toEqual(camp);
  await page.waitForTimeout(450); await sure.click(); await step(page, 0.3); const moved = await page.evaluate(() => window.__meadow.store.camp); expect([moved.a, moved.b]).not.toEqual([camp.a, camp.b]);
  // another world has no camp; this one keeps it
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.goto('/?seed=7&weather=clear&season=summer#12');
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  expect(await page.evaluate(() => window.__meadow.store.camp || null)).toBeNull();
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.goto('/?seed=1&weather=clear&season=summer#12');
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  expect(await page.evaluate(() => window.__meadow.store.camp)).toEqual(moved);
  noErrors(errors);
});

test('skating: on a frozen lake you gather speed and glide on after you let go', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=winter&seed=15', '#12'); // (world 1's lake at home never freezes)
  await step(page, 1);
  const ice = await page.evaluate(() => window.__meadow.geo.lakePoint(1.9, 0.4));
  await teleport(page, ice.x, ice.z, 1, 0);
  await step(page, 0.3);
  await page.keyboard.down('KeyW'); await step(page, 1.2); await page.keyboard.up('KeyW');
  const a = await page.evaluate(() => ({ x: window.__meadow.player.x, z: window.__meadow.player.z, skating: window.__meadow.player.skating }));
  await step(page, 0.6);
  const b = await page.evaluate(() => ({ x: window.__meadow.player.x, z: window.__meadow.player.z }));
  expect(a.skating, 'skating on the ice').toBe(true);
  expect(Math.hypot(b.x - a.x, b.z - a.z), 'still gliding after letting go').toBeGreaterThan(0.4);
  noErrors(errors);
});


test('the view distance setting draws less land when near', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#11');
  await step(page, 1.2);
  const tiles = async (v) => page.evaluate((v) => { const m = window.__meadow; m.quality.opts.view = v; for (let i = 0; i < 5; i++) m.tick(1 / 30); m.ground.settle(m.player.x, m.player.z); return m.ground.stats().shown; }, v);
  const far = await tiles(2), mid = await tiles(1), near = await tiles(0);
  expect(near).toBeLessThan(mid);
  expect(mid).toBeLessThan(far);
  noErrors(errors);
});

test('the characters: you and your friend are the sculpted children; there is no character picker', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await page.waitForFunction(() => window.__meadow.characters().friendShown, null, { timeout: 60000 });
  expect((await page.evaluate(() => window.__meadow.characters())).heroShown).toBe(true);
  await page.locator('[data-menu="settings"]').evaluate((el) => el.click()); // (clicked in the page: the software renderer's frames here take many seconds, and a real click waits on them)
  expect(await page.locator('#charYou').count(), 'no character list in Settings').toBe(0);
  noErrors(errors);
});

test('trails join the places: worn paths with no trees on them', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const SH = await import(url('/src/core/shape.js')), m = window.__meadow, S = 57.6;
    const ends = SH.trailEndsNear(m.home.x, m.home.z, 3000);
    // walk the first trails from their home ends, along each as it runs (round hills and up them: core/shape.js "Paths"): the ground is a trail all the way, and no tree stands on it
    let onTrail = 0, trees = 0, looked = 0;
    const runs = SH.trailsNear(m.home.x, m.home.z, 3000);
    for (const e of ends.slice(0, 6)) {
      const cut = e.id.lastIndexOf(':'), dir = +e.id.slice(cut + 1), s = runs.find((q) => q.id === e.id.slice(0, cut)); if (!s) continue;
      for (let d = 10; d < Math.min(s.len - 10, 400); d += 7) {
        const pt = SH.trailPoint(s, dir > 0 ? d / s.len : 1 - d / s.len), bx = pt.x, bz = pt.z, best = SH.trailAt(bx, bz);
        looked++; if (best > 0.9) onTrail++;
        for (const t of m.wilds.square(Math.floor(bx / S), Math.floor(bz / S))) if (Math.hypot(t.x - bx, t.z - bz) < 1.2) trees++;
      }
    }
    return { ends: ends.length, share: onTrail / looked, trees };
  });
  expect(r.ends, 'trails within 3 km of home').toBeGreaterThan(3);
  expect(r.share, 'the trails run on unbroken (but across lakes)').toBeGreaterThan(0.8);
  expect(r.trees, 'no tree stands on a trail').toBe(0);
  noErrors(errors);
});

test('the sea: never near home, not to be walked on, sand and palms by it, ships at anchor; travelling to a ship lands you on the shore', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const SH = await import(url('/src/core/shape.js')), m = window.__meadow, H = m.home;
    let nearHome = 0;
    for (let d = 0; d < 600; d += 50) for (let a = 0; a < 6.28; a += 0.1) if (SH.seaAt(H.x + Math.cos(a) * d, H.z + Math.sin(a) * d) > 0) nearHome++;
    let open = null;
    for (let d = 600; d < 8000 && !open; d += 50) for (let a = 0; a < 6.28; a += 0.05) { const x = H.x + Math.cos(a) * d, z = H.z + Math.sin(a) * d; if (SH.seaAt(x, z) > 0.6 && SH.height(x, z) < -4) { open = { x, z }; break; } }
    const sites = SH.sitesNear(H.x, H.z, 8000), ships = sites.filter((s) => s.kind === 'ship');
    const drowned = sites.filter((s) => s.kind !== 'ship' && SH.height(s.x, s.z) < 0.5).map((s) => s.id);
    const homeLake = m.seaDrawnAt(H.x, H.z); // (the sheet, if near, is cut away over the land)
    const ship = ships[0];
    m.travelTo(ship.x, ship.z);
    for (let i = 0; i < 30; i++) m.tick(1 / 30);
    let palms = 0; const S = 57.6;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) palms += m.wilds.biome(Math.floor(m.player.x / S) + i, Math.floor(m.player.z / S) + j).palms.length;
    return { nearHome, open, walkOpen: open && SH.walkable(open.x, open.z), ships: ships.length, shipY: ships.map((s) => s.y), shipDeep: ships.every((s) => SH.height(s.x, s.z) < -5), drowned, homeLake,
      shore: SH.walkable(m.player.x, m.player.z), far: Math.hypot(m.player.x - ship.x, m.player.z - ship.z), sea: m.seaShown(), palms, lost: m.wilds.stats().dropped };
  });
  expect(r.nearHome, 'no sea within 600 m of home').toBe(0);
  expect(r.open, 'open sea within 8 km').not.toBeNull();
  expect(r.walkOpen, 'the sea is not to be walked on').toBe(false);
  expect(r.drowned, 'no building under the sea but the ships').toEqual([]);
  expect(r.ships, 'ships at anchor within 8 km').toBeGreaterThan(0);
  expect(r.shipDeep, 'ships ride in deep water').toBe(true);
  for (const y of r.shipY) expect(y).toBe(0);
  expect(r.homeLake, 'no sea drawn over the home lake').toBe(0);
  expect(r.shore, 'travelling to a ship lands you on dry ground').toBe(true);
  expect(r.far, 'on the shore nearest it').toBeLessThan(1200);
  expect(r.sea, 'the sea is shown by the coast').toBe(true);
  expect(r.palms, 'palms grow on the beaches about').toBeGreaterThan(0);
  expect(r.lost, 'nothing is dropped for want of a slot').toBe(0);
  noErrors(errors);
});

test('a fox by country at the lake you are at (red, white in the snow), slipping away when you come close; the deer come too', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(([x, z]) => {
    const m = window.__meadow, out = {};
    for (let i = 0; i < 5; i++) m.tick(1 / 30);
    out.home = m.wild();
    m.travelTo(x, z); const frozen = m.lakes(2500).find((L) => L.frozen); // (ice all the year: in the far north)
    m.visitLake(frozen.id); for (let i = 0; i < 10; i++) m.tick(1 / 30);
    out.snow = m.wild();
    // walk up to it: it runs
    const f = out.snow.fox; m.player.x = f.x + 5; m.player.z = f.z; m.player.slide = null;
    for (let i = 0; i < 6; i++) m.tick(1 / 30);
    out.near = m.wild();
    for (let i = 0; i < 150; i++) m.tick(1 / 30);
    out.after = m.wild();
    out.moved = Math.hypot(out.after.fox.x - f.x, out.after.fox.z - f.z);
    return out;
  }, SPOTS.ice);
  expect(r.home.fox.shown, 'a fox by the home lake').toBe(true);
  expect(r.home.fox.kind).toBe('red');
  expect(r.home.deer.spots, 'deer by the home lake').toBeGreaterThan(0);
  expect(r.snow.fox.kind, 'white in the snow country').toBe('snow');
  expect(r.snow.deer.spots, 'the deer come to the lake you are at').toBeGreaterThan(0);
  expect(r.near.fox.state).toBe('flee');
  expect(r.after.fox.shown, 'and is gone a while').toBe(false);
  noErrors(errors);
});

test('kinds of country: the goto command lists every biome with the nearest one, and takes you there', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const cmd = (c) => page.evaluate((c) => window.__meadow.command(c), c);
  const list = (await cmd('goto')).split('\n');
  expect(list.length, 'every kind is listed, and two lines of the other things to go to').toBe(18);
  expect(list.find((l) => l.startsWith('desert'))).toMatch(/Golden desert · [\d.]+ (m|km)/);
  expect(list.find((l) => l.startsWith('savanna')), 'the hot dry grassland is no heath').toMatch(/Acacia savanna · [\d.]+ k?m/);
  expect(list.find((l) => l.startsWith('meadow'))).toContain('here');
  expect(await cmd('goto desert')).toBe('Golden desert.');
  const at = await page.evaluate(() => { const m = window.__meadow; return { desert: m.biomes(m.player.x, m.player.z).desert, dry: m.geo.walkable(m.player.x, m.player.z) }; });
  expect(at.desert, 'standing in the desert').toBeGreaterThan(0.5);
  expect(at.dry).toBe(true);
  expect((await cmd('goto')).split('\n').find((l) => l.startsWith('desert'))).toContain('here');
  // the wonders too: to the foot of the volcano, on ground you can stand on
  expect(await cmd('goto volcano')).toBe('The volcano.');
  expect((await cmd('goto')).split('\n').find((l) => l.startsWith('volcano'))).toMatch(/The volcano · [\d.]+ m/);
  expect(await page.evaluate(() => { const m = window.__meadow; return m.geo.walkable(m.player.x, m.player.z); })).toBe(true);
  expect(await cmd('goto nowhere')).toContain('Nothing of that kind');
  // the same world, the same answers
  const again = await page.evaluate(() => { const m = window.__meadow, h = m.home; return JSON.stringify(m.countries(h.x, h.z)) === JSON.stringify(m.countries(h.x, h.z)); });
  expect(again).toBe(true);
  noErrors(errors);
});

test('rivers: none comes back beside itself, and none turns more sharply than about twenty degrees from one six metres to the next', async ({ page }) => {
  const errors = await open(page);
  const r = await page.evaluate(async () => {
    const mod = (f) => import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f))), S = await mod('core/shape.js'), F = await mod('core/fold.js'), all = new Set(), back = []; let most = 0, len = 0;
    for (const [lat, lon] of [[48, 0], [35, -10], [10, 10]]) { const p = F.spotOf(F.placeAt(lat, lon)); for (const q of S.riversNear(p.x, p.z, 2600)) if (!q.heart) all.add(q); }
    for (const q of all) {
      len += q.len; for (let i = 1; i + 1 < q.n; i++) { const a = Math.atan2(q.x[i] - q.x[i - 1], q.z[i] - q.z[i - 1]), b = Math.atan2(q.x[i + 1] - q.x[i], q.z[i + 1] - q.z[i]); most = Math.max(most, Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 57.3); }
      for (let i = 0; i < q.n; i += 2) for (let j = i + 4; j < q.n; j += 2) { const d = Math.hypot(q.x[j] - q.x[i], q.z[j] - q.z[i]); if (d < (q.w[i] + q.w[j]) / 2 + 6 && q.s[j] - q.s[i] > 2.5 * d + 12) { back.push([q.key, Math.round(q.x[i]), Math.round(q.z[i])]); i = q.n; break; } }
    }
    return { rivers: all.size, km: len / 1000, most, back };
  });
  expect(r.rivers, 'rivers looked at').toBeGreaterThan(5); expect(r.back, 'two arms side by side').toEqual([]); expect(r.most).toBeLessThan(20);
  noErrors(errors);
});

test('rivers: springs in the hills run down to a lake or the sea, never near home; water is drawn on them, falls step down, and you can wade across', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const SH = await import(url('/src/core/shape.js')), m = window.__meadow, H = m.home;
    const list = SH.riversNear(H.x, H.z, 2500);
    let rising = 0, nearHome = 1e9, falls = 0; const ends = new Set();
    for (const v of list) {
      ends.add(v.end.split(':')[0]);
      for (let i = 0; i < v.n; i++) { if (i && v.lv[i] > v.lv[i - 1] + 1e-4) rising++; nearHome = Math.min(nearHome, Math.hypot(v.x[i] - H.x, v.z[i] - H.z)); }
    }
    for (const v of SH.riversNear(H.x, H.z, 4000)) for (const f of v.fall) falls += f; // (home lies low: the nearest falls are three kilometres off)
    // a calm river near home, for wading: across it, from bank to bank, every step can be stood on, and its bed is under the water
    const calm = list.filter((v) => !v.fall.some((f) => f)).sort((a, b) => Math.hypot(a.x[0] - H.x, a.z[0] - H.z) - Math.hypot(b.x[0] - H.x, b.z[0] - H.z))[0];
    const i = Math.floor(calm.n / 2), tx = calm.x[i + 1] - calm.x[i], tz = calm.z[i + 1] - calm.z[i], tl = Math.hypot(tx, tz), nx = -tz / tl, nz = tx / tl;
    let stand = 0, tries = 0;
    for (let d = -calm.w[i] / 2 - 2; d <= calm.w[i] / 2 + 2; d += 0.5) { tries++; if (SH.walkable(calm.x[i] + nx * d, calm.z[i] + nz * d)) stand++; }
    return { count: list.length, ends: [...ends], rising, nearHome, falls, stand, tries, bed: SH.height(calm.x[i], calm.z[i]) - calm.lv[i], spot: { x: calm.x[i] + nx * 6, z: calm.z[i] + nz * 6, fx: calm.x[i], fz: calm.z[i] }, id: calm.id };
  });
  expect(r.count, 'rivers within 2.5 km of home').toBeGreaterThanOrEqual(3);
  expect(r.ends.every((e) => e === 'lake' || e === 'sea' || e === 'pool'), 'each ends in a lake or the sea (or, the fall of a grove\'s heart, in its pool)').toBe(true);
  expect(r.rising, 'the water never runs uphill').toBe(0);
  expect(r.nearHome, 'none near home').toBeGreaterThan(440);
  expect(r.falls, 'some fall in steps').toBeGreaterThan(0);
  expect(r.stand, 'wadeable from bank to bank').toBe(r.tries);
  expect(r.bed, 'its bed is under the water').toBeLessThan(-0.2);
  // standing by it, its water is drawn
  await page.evaluate(({ x, z, fx, fz }) => window.__meadow.travelTo(x, z, fx, fz), r.spot);
  await step(page, 0.5);
  expect(await page.evaluate(() => window.__meadow.riversShown())).toContain(r.id);
  noErrors(errors);
});

test('ways across water: a footbridge where a trail crosses a river, and stepping stones out to each island; you walk on both', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const SH = await import(url('/src/core/shape.js')), m = window.__meadow, H = m.home;
    const bridges = [];
    for (const v of SH.riversNear(H.x, H.z, 6000)) for (const b of SH.bridgesOf(v)) bridges.push(b);
    let lowDeck = 0, cantWalk = 0, offTrail = 0;
    for (const b of bridges) {
      if (SH.trailAt(b.x - b.ux * (b.half + 4), b.z - b.uz * (b.half + 4)) < 0.2 && SH.trailAt(b.x + b.ux * (b.half + 4), b.z + b.uz * (b.half + 4)) < 0.2) offTrail++;
      for (let a = -b.half; a <= b.half; a += 0.5) {
        const x = b.x + b.ux * a, z = b.z + b.uz * a;
        if (Math.abs(a) < b.half - 1.8 && SH.groundAt(x, z) < b.lv + 0.3) lowDeck++; // above the water (its ends rest on the banks)
        if (!SH.walkable(x, z)) cantWalk++;
      }
    }
    const isles = SH.lakesNear(H.x, H.z, 3000).filter((L) => L.isle);
    let noStones = 0, gaps = 0, wrongEnds = 0, wet = 0;
    for (const L of isles) {
      const S = SH.stonesOf(L);
      if (!S) { noStones++; continue; }
      for (let t = 0; t <= 1; t += 0.05) { const x = S.ax + (S.bx - S.ax) * t, z = S.az + (S.bz - S.az) * t; if (!SH.walkable(x, z)) gaps++; if (SH.groundAt(x, z) < 0.15) wet++; }
      if (L.t(S.ax - (S.bx - S.ax) * 0.15, S.az - (S.bz - S.az) * 0.15) < 1 || !SH.onIsland(S.bx, S.bz)) wrongEnds++; // from the shore to the island
    }
    return { bridges: bridges.length, lowDeck, cantWalk, offTrail, isles: isles.length, noStones, gaps, wrongEnds, wet };
  });
  expect(r.bridges, 'bridges within 6 km').toBeGreaterThanOrEqual(3);
  expect(r.offTrail, 'each on a trail').toBe(0);
  expect(r.lowDeck, 'decks above the water').toBe(0);
  expect(r.cantWalk, 'walkable end to end').toBe(0);
  expect(r.noStones, 'stones to every island').toBe(0);
  expect(r.gaps, 'no gap to fall in').toBe(0);
  expect(r.wet, 'stones stand out of the water').toBe(0);
  expect(r.wrongEnds, 'from the shore to the island').toBe(0);
  noErrors(errors);
});
