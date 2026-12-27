// The map: the land you have explored (kept per world), the places you have found marked on it, and, drawn out far enough, the whole planet as a globe.
import { test, expect } from './harness.js';
import { open, step, press, actions, toastText, noErrors } from './helpers.js';

const BACK = [23, 32, 39]; // (the unexplored dark: ui/map.js BACK)
const state = (page) => page.evaluate(() => { const v = window.__meadow.map; return { open: v.open, cells: v.cells, chosen: v.chosen, marks: v.marks, follow: v.follow }; });

test('the map shows only the land you have explored, fills in as you walk, marks the places you have found, and is kept per world', async ({ page }) => {
  const errors = await open(page, 'weather=clear&freetravel=1');
  await step(page, 1.5);
  const at = await page.evaluate(() => { const m = window.__meadow, p = m.player; return { x: p.x, z: p.z, here: m.map.explored(p.x, p.z), far: m.map.explored(p.x + 600, p.z), cells: m.map.cells, open: m.map.open }; });
  expect(at.open).toBe(false);
  expect(at.here, 'where you stand is explored').toBe(true);
  expect(at.far, 'land you have not been to is not').toBe(false);
  expect(at.cells, 'about 190 m round you').toBeGreaterThan(80);
  expect(at.cells).toBeLessThan(160);

  // M opens it (U is the music now); the land about you is drawn, the land beyond is dark
  await page.keyboard.press('KeyM');
  await step(page, 0.2);
  await expect(page.locator('#mapPanel')).toBeVisible();
  expect(await page.locator('#musicBtn').getAttribute('aria-pressed'), 'M no longer starts the music').toBe('false');
  const seen = await page.evaluate(([x, z]) => { const v = window.__meadow.map, left = v.settle(); return { left, near: [[70, 0], [0, 70], [-70, -40]].map(([dx, dz]) => v.colourAt(x + dx, z + dz)), far: v.colourAt(x + 600, z) }; }, [at.x, at.z]);
  expect(seen.left, 'every cell in view is painted').toBe(0);
  for (const c of seen.near) expect(c, 'explored land is drawn').not.toEqual(BACK);
  expect(seen.far, 'unexplored land is dark').toEqual(BACK);
  expect(await page.locator('#mapSummary').textContent(), 'where you are, and how much you have seen').toMatch(/^\d+\.\d° N, \d+\.\d°( [EW])? · 0\.1 km² explored · \d+ places?/);
  // only places you have found are marked: the home lake is, the other lakes about are not
  const s0 = await state(page), lakes = await page.evaluate(() => window.__meadow.lakes(1500).map((L) => 'lake:' + L.id)), found = await page.evaluate(() => window.__meadow.found().map((f) => f.id));
  expect(s0.marks.map((k) => k.id)).toContain('lake:home');
  expect(s0.marks.filter((k) => !['waystone', 'observatory', 'friend'].includes(k.kind) && !found.includes(k.id)), 'nothing unfound is marked, but the survey stones, the old dome you are told of, and your friend').toEqual([]);
  expect(lakes.filter((id) => !found.includes(id)).length, 'there are lakes about not yet found').toBeGreaterThan(2);

  // walking on fills the map in
  await page.evaluate(([x, z]) => { window.__meadow.travelTo(x + 600, z); }, [at.x, at.z]);
  await step(page, 1);
  const then = await page.evaluate(([x, z]) => { const m = window.__meadow, v = m.map; v.settle(); return { cells: v.cells, far: v.explored(m.player.x, m.player.z), drawn: v.colourAt(m.player.x + 50, m.player.z + 50), back: v.colourAt(x + 70, z), px: m.player.x, pz: m.player.z }; }, [at.x, at.z]);
  expect(then.far).toBe(true);
  expect(then.cells).toBeGreaterThan(at.cells + 60);
  expect(then.drawn).not.toEqual(BACK);
  expect(then.back, 'and what you saw before stays').not.toEqual(BACK);

  // choose the home lake on the map
  const home = (await state(page)).marks.find((k) => k.id === 'lake:home'), box = await page.locator('#mapCanvas').boundingBox();
  expect(home, 'the home lake is in view').toBeTruthy();
  await page.mouse.click(box.x + home.x, box.y + home.y);
  expect((await state(page)).chosen).toBe('lake:home');
  await expect(page.locator('#mapPlace')).toContainText('Stillwater');
  await expect(page.locator('#mapTrack')).toHaveText('Show me the way');
  expect(await page.locator('#mapGo').count(), 'nobody is set down anywhere from the map').toBe(0);
  // another panel takes the map's place: it is closed, not left working unseen
  expect((await state(page)).open).toBe(true);
  await page.keyboard.press('KeyI');
  await step(page, 0.2);
  await expect(page.locator('#mapPanel')).toBeHidden();
  expect((await state(page)).open).toBe(false);
  await page.keyboard.press('Escape');

  // kept with the save: the same after a reload; another world starts blank; this one is there on coming back
  const kept = (await state(page)).cells;
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const after = await page.evaluate(([x, z]) => { const v = window.__meadow.map; return { cells: v.cells, far: v.explored(x + 600, z) }; }, [at.x, at.z]);
  expect(after.cells).toBeGreaterThanOrEqual(kept);
  expect(after.cells).toBeLessThan(kept + 40);
  expect(after.far).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await open(page, 'weather=clear&seed=2');
  await step(page, 1);
  expect((await state(page)).cells, 'another world: only where you stand').toBeLessThan(160);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await open(page, 'weather=clear');
  expect((await state(page)).cells, 'and the first world as you left it').toBeGreaterThanOrEqual(kept);
  noErrors(errors);
});

test('the map: the snow of the season lies on it and goes again, and so does the ice of a lake; the river stays blue', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  // the nearest lake north of home that freezes in winter, in country that is white then and green in summer
  const L = await page.evaluate(async () => {
    const all = performance.getEntriesByType('resource').map((e) => e.name), mod = (f) => import(all.find((n) => n.includes('/src/' + f))), S = await mod('core/shape.js'), Y = await mod('core/year.js');
    const land = (x, z) => { const h = S.heightAt(x, z), b = S.coldBase(x, z), c = S.snowCold(S.coldAt(x, z, h, b), S.moistAt(x, z)), y = { ...S.yearAt(x, z) }; return { h, winter: Y.snowFrom(c, Y.WINTER_CHILL, y), summer: Y.snowFrom(c, 0, y) }; };
    for (let d = 500; d < 9000; d += 400) for (const q of S.lakesNear(S.HOME.x, S.HOME.z - d, 700)) {
      if (q.frozen || Y.iceFrom(S.lakeChill(q), Y.WINTER_CHILL, S.yearOf(q)) < 0.95 || Y.iceFrom(S.lakeChill(q), 0, S.yearOf(q)) > 0.02) continue; const spots = [];
      for (let k = 0; k < 40 && spots.length < 8; k++) { const a = k * 2.4, r = 75 + 2 * k, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, s = land(x, z), v = S.riverNear(x, z); if (s.h > 1.5 && s.winter > 0.95 && s.summer < 0.02 && !(v && v.d < 30) && S.lakeAt(x, z).t(x, z) > 1.3 && S.groveAt(x, z) < 0.1) spots.push([x, z]); }
      if (spots.length >= 6) return { x: q.x, z: q.z, spots };
    } return null;
  });
  expect(L, 'such a lake').not.toBeNull(); await page.evaluate(([x, z]) => window.__meadow.travelTo(x, z, x, z - 40), [L.x, L.z + 60]); await step(page, 1.5); await press(page, 'KeyM', 0.3);
  const look = async (season) => { await page.evaluate((s) => window.__meadow.command('season ' + s), season); await step(page, 0.3); return page.evaluate((L) => { const v = window.__meadow.map; v.settle(); return { lake: v.colourAt(L.x, L.z), land: L.spots.map(([x, z]) => v.colourAt(x, z)).filter(Boolean) }; }, L); };
  const summer = await look('summer'), winter = await look('winter'), again = await look('summer'), pale = (c) => (c[0] + c[1] + c[2]) / 3, blue = (c) => c[2] - c[0]; expect(winter.land.length).toBeGreaterThan(4);
  winter.land.forEach((c, i) => { expect(pale(c), 'white in winter: ' + JSON.stringify([c, summer.land[i]])).toBeGreaterThan(pale(summer.land[i]) + 25); expect(c[1] - c[2], 'no green on it').toBeLessThan(c[1] * 0.12); });
  expect(pale(winter.lake), 'ice').toBeGreaterThan(pale(summer.lake) + 20); expect(blue(summer.lake), 'blue water in summer').toBeGreaterThan(blue(winter.lake) + 25); expect(again, 'and gone again').toEqual(summer); noErrors(errors);
});

test('survey stones: one to a stretch of country, on the map from the start; track one to be shown the way; read it, and the ore, water and shelter about it are on the map and the compass, and stay; nobody is carried there', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  await step(page, 1);
  // where they stand: by the seed, spread out, on dry ground clear of home
  const land = await page.evaluate(async () => {
    const m = window.__meadow, H = m.home, S = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/core/shape.js')));
    const all = S.sitesNear(H.x, H.z, 4000, 'waystone');
    let gap = Infinity;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) gap = Math.min(gap, Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z));
    return { n: all.length, key: JSON.stringify(all.map((s) => [s.id, s.x, s.z])), gap, home: Math.hypot(all[0].x - H.x, all[0].z - H.z),
      dry: all.every((s) => m.geo.height(s.x, s.z) > 1 && m.geo.lakeT(s.x, s.z) > 2 && !m.geo.riverNear(s.x, s.z)), first: { id: all[0].id, x: all[0].x, z: all[0].z } };
  });
  expect(land.n, 'a fair number within four kilometres').toBeGreaterThan(10);
  expect(land.gap, 'well apart').toBeGreaterThan(600);
  expect(land.home, 'none by the home lake').toBeGreaterThan(600);
  expect(land.dry, 'each on dry ground, clear of lakes and rivers').toBe(true);
  // the lists that take you anywhere are gone; to begin with home is the only point there is
  await page.keyboard.press('Escape'); await step(page, 0.1);
  await page.locator('#gmList [data-page="world"]').evaluate((el) => el.click()); // (clicked in the page: the software renderer's frames can take many seconds, and a real click waits on them)
  await expect(page.locator('#hereNow')).toBeVisible();
  expect(await page.locator('#places, #countries, #timeSlider, #weather, #season').count(), 'no lists that take you anywhere, no pickers: those are commands').toBe(0);
  await page.keyboard.press('Escape');
  const w0 = await page.evaluate(() => window.__meadow.waypoints);
  expect(w0.read).toEqual([]);
  expect(w0.points.map((p) => p.kind)).toEqual(['home']);
  expect(w0.unread.map((s) => s.id)).toContain(land.first.id);

  // the map marks survey stones in land you have not explored; one not read can be tracked
  const s = land.first;
  await page.keyboard.press('KeyM');
  await step(page, 0.2);
  await page.locator('#mapOut').click();
  await page.locator('#mapOut').click();
  await step(page, 0.2);
  await page.evaluate(() => { window.__meadow.map.settle(); });
  const far = (await state(page)).marks.find((k) => k.id === s.id);
  expect(far && far.read, 'marked though its land is unexplored').toBe(false);
  expect(await page.evaluate(([x, z]) => window.__meadow.map.explored(x, z), [s.x, s.z])).toBe(false);
  const box0 = await page.locator('#mapCanvas').boundingBox();
  await page.mouse.click(box0.x + far.x, box0.y + far.y);
  expect((await state(page)).chosen).toBe(s.id);
  await expect(page.locator('#mapPlace')).toContainText('not read yet');
  await expect(page.locator('#mapTrack')).toHaveText('Show me the way');
  await page.locator('#mapTrack').click();
  await expect(page.locator('#mapTrack')).toHaveText('Stop showing the way');
  expect((await page.evaluate(() => window.__meadow.waypoints.track)).id).toBe(s.id);
  await step(page, 0.1);
  expect((await state(page)).marks.find((k) => k.id === s.id).tracked).toBe(true);
  await step(page, 1.5); await expect(page.locator('#mapPanel'), 'you have seen the way drawn on it: the map goes by itself').toBeHidden();
  // tracking shows the way in the world: a marker with its name and how far, and a mark on the compass
  await step(page, 1);
  await expect(page.locator('#trackMark')).toBeVisible();
  await expect(page.locator('#trackMark')).toContainText(/survey stone\s*\d+(\.\d)? k?m/);
  const cm = await page.evaluate(() => window.__meadow.compass().marks.find((k) => k.kind === 'track'));
  expect(cm, 'on the compass').toBeTruthy();
  const want = await page.evaluate(([x, z]) => { const p = window.__meadow.player; return (Math.atan2(x - p.x, -(z - p.z)) * 180 / Math.PI + 360) % 360; }, [s.x, s.z]);
  expect(Math.abs(((cm.bearing - want + 540) % 360) - 180), 'pointing at the stone').toBeLessThan(1);

  // walk up to it: it stands there unread, shown dimly on the map
  await page.evaluate((s) => { window.__meadow.travelTo(s.x - 1.5, s.z + 3, s.x, s.z); }, s);
  await step(page, 1.5);
  expect(await page.evaluate(() => window.__meadow.landmarks().some((l) => l.kind === 'waystone')), 'the stone stands there').toBe(true);
  expect((await actions(page)).map((a) => a.id)).toContain('stone-read');
  expect(await page.evaluate(() => window.__meadow.found().some((f) => f.kind === 'waystone')), 'a survey stone is read, not found').toBe(false);
  await page.keyboard.press('KeyM');
  await step(page, 0.2);
  let mark = (await state(page)).marks.find((k) => k.id === s.id);
  expect(mark && mark.read, 'marked on the map, not read').toBe(false);
  await page.keyboard.press('Escape');
  // read it: the land is looked over a little at a time, and then all of it is told at once
  await step(page, 0.3);
  const doing = await page.evaluate(() => { for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE', key: 'e', bubbles: true })); return window.__meadow.actions().find((a) => a.id === 'stone-read'); }); // (asked in the same breath: a quick machine has it read a few frames later)
  expect(doing, 'it takes a moment').toMatchObject({ disabled: true });
  await page.waitForFunction(() => { for (let i = 0; i < 20; i++) window.__meadow.tick(1 / 60); return window.__meadow.waypoints.read.length; }, null, { timeout: 60000, polling: 50 });
  const told = await page.evaluate(async (s) => {
    const m = window.__meadow, of = (f) => import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f))), V = await of('world/veins.js'), T = await of('systems/taken.js'), U = await of('features/survey.js');
    const near = V.veinsNear(s.x, s.z, 900), known = new Set(T.taken.known.map((k) => k.id)), v = U.surveyView(), S = await of('core/shape.js'); m.map.settle();
    return { ore: near.length, missing: near.filter((q) => !known.has(q.id)).length, marked: v.marked.map((q) => ({ id: q.id, kind: q.kind, far: Math.hypot(q.x - s.x, q.z - s.z) })), water: S.lakesNear(s.x, s.z, 800).length + S.riversNear(s.x, s.z, 800).length, comp: U.surveyMarks(m.player.x, m.player.z).map((q) => q.kind), seen: m.map.explored(s.x + 600, s.z) };
  }, s);
  expect(told.ore, 'there is ore about it').toBeGreaterThan(0);
  expect(told.missing, 'every vein within 900 m is known').toBe(0);
  expect(told.seen, 'and the land is drawn').toBe(true);
  if (told.water) expect(told.marked.some((q) => q.kind === 'water' && q.far < 900), 'fresh water is marked').toBe(true);
  expect(told.comp, 'the compass points to ore').toContain('vein');
  const w1 = await page.evaluate(() => window.__meadow.waypoints);
  expect(w1.read.map((w) => w.id)).toEqual([s.id]);
  expect(w1.read[0].name).toMatch(/ survey stone$/);
  expect(w1.unread.map((q) => q.id)).not.toContain(s.id);
  expect(await toastText(page), 'one line of what lies about it').toMatch(/survey stone: .+ \d+ m to the (north|south|east|west).* map/);
  expect((await actions(page)).map((a) => a.id)).toContain('stone-map');
  expect(await page.evaluate(() => window.__meadow.waypoints.track), 'read: the tracking is done').toBeNull();
  await step(page, 0.2);
  await expect(page.locator('#trackMark')).toBeHidden();

  // from home, choose it on the map: read it can be shown the way to as well, and there is still no travelling there
  await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x, m.spawn.z); });
  await step(page, 1);
  await page.keyboard.press('KeyM');
  await step(page, 0.2);
  await page.locator('#mapOut').click();
  await page.locator('#mapOut').click();
  await step(page, 0.2);
  await page.evaluate(() => { window.__meadow.map.settle(); });
  mark = (await state(page)).marks.find((k) => k.id === s.id);
  expect(mark && mark.read, 'marked on the map, read').toBe(true);
  expect((await state(page)).marks.some((k) => k.kind === 'vein'), 'and the ore about it').toBe(true);
  const box = await page.locator('#mapCanvas').boundingBox();
  await page.mouse.click(box.x + mark.x, box.y + mark.y);
  expect((await state(page)).chosen).toBe(s.id);
  await expect(page.locator('#mapTrack')).toHaveText('Show me the way');
  await page.keyboard.press('Escape');
  await page.evaluate((s) => { window.__meadow.travelTo(s.x - 1.5, s.z + 3, s.x, s.z); }, s);
  await step(page, 0.5);

  // a stone far beyond the end of the view: its marker still lies the way the stone does
  const farOff = await page.evaluate(async () => {
    const m = window.__meadow, pl = m.player, S = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/core/shape.js')));
    const st = S.sitesNear(pl.x, pl.z, 9000, 'waystone').find((q) => Math.hypot(q.x - pl.x, q.z - pl.z) > 5000);
    m.track({ id: st.id, name: 'Far stone', x: st.x, z: st.z });
    m.camState.yaw = Math.atan2(pl.x - st.x, pl.z - st.z); m.camState.pitch = 0.2; // (facing it)
    return { st: { x: st.x, z: st.z }, far: Math.hypot(st.x - pl.x, st.z - pl.z) };
  });
  expect(farOff.far).toBeGreaterThan(5000);
  const markAt = async (turn) => {
    await page.evaluate(([x, z, turn]) => { const m = window.__meadow, pl = m.player; m.camState.yaw = Math.atan2(pl.x - x, pl.z - z) + turn; }, [farOff.st.x, farOff.st.z, turn]);
    await step(page, 0.3);
    return page.evaluate(() => { const t = /translate\(([-\d.]+)px/.exec(document.getElementById('trackMark').style.transform); return +t[1] / window.innerWidth; });
  };
  const ahead = await markAt(0);
  expect(ahead, 'facing it: the marker is in the middle of the view').toBeGreaterThan(0.4);
  expect(ahead).toBeLessThan(0.6);
  // (the camera's yaw grows turning left: with it at your right shoulder the marker is at the right edge)
  expect(await markAt(1.4), 'turned left of it: the marker is at the right edge').toBeGreaterThan(0.9);
  expect(await markAt(-1.4), 'turned right of it: at the left edge').toBeLessThan(0.1);
  await page.evaluate(() => window.__meadow.track(null));

  // it stays read, and so does what it told
  const kept = await page.evaluate(() => window.__meadow.store.surveyed.map((q) => q.id));
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  expect((await page.evaluate(() => window.__meadow.waypoints.read)).map((w) => w.id)).toEqual([s.id]);
  expect(await page.evaluate(() => window.__meadow.store.surveyed.map((q) => q.id))).toEqual(kept);
  // and the stones stand where they did, though this visit began out by the stone and came on the land another way
  const again = await page.evaluate(async () => {
    const m = window.__meadow, H = m.home, S = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/core/shape.js')));
    return { key: JSON.stringify(S.sitesNear(H.x, H.z, 4000, 'waystone').map((q) => [q.id, q.x, q.z])), far: Math.hypot(m.player.x - H.x, m.player.z - H.z) };
  });
  expect(again.far, 'begun away from home').toBeGreaterThan(600);
  expect(again.key).toBe(land.key);
  noErrors(errors);
});

test('the globe: drawn out past its widest the map curls up into the whole planet, turned by the hand with north up; land you have seen in its colours, the rest pale; it tells of any spot and shows the way there, and comes down to the land wherever you turned it', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  await step(page, 1);
  const view = () => page.evaluate(() => { const v = window.__meadow.map; return { curl: v.curl, lat: v.lat, lon: v.lon, scale: v.scale, follow: v.follow, chart: v.chart, chosen: v.chosen, marks: v.marks }; });
  const settle = () => page.evaluate(() => { window.__meadow.map.settle(); });
  await page.keyboard.press('KeyM');
  await step(page, 0.2);
  const near = await view();
  expect(near.curl, 'it opens flat, on the land about you').toBe(0);
  expect(near.chart, 'and makes no picture of the planet before it is wanted').toBeNull();
  await expect(page.locator('#mapSummary'), 'where you are').toContainText(/^\d+\.\d° N, /);

  // out to the whole planet: about you still, home marked on it, you see its lands
  await page.locator('#mapGlobe').click();
  await page.waitForFunction(() => { const m = window.__meadow; m.tick(1 / 30); return m.map.chart && m.map.chart.ready; }, null, { timeout: 120000 });
  await step(page, 0.5); await settle();
  const out = await view(), box = await page.locator('#mapCanvas').boundingBox(), cx = box.width / 2, cy = box.height / 2;
  expect(out.curl).toBe(1);
  expect(Math.hypot(out.lat - near.lat, out.lon - near.lon), 'about you still').toBeLessThan(0.2);
  const home = out.marks.find((k) => k.id === 'home');
  expect(home && home.label, 'home is on it by its name').toBe(true);
  expect(out.marks.filter((k) => k.kind === 'land' && k.label).length, 'and the lands are, by theirs').toBeGreaterThan(0); expect(near.marks.some((k) => k.kind === 'land'), 'which close to the land they are not').toBe(false);
  expect(Math.hypot(home.x - cx, home.y - cy), 'by the middle').toBeLessThan(12);
  await expect(page.locator('#mapGlobe')).toHaveAttribute('aria-pressed', 'true');

  // what you have not been to is pale, its coasts plain; what you have seen is in full colour
  const colours = await page.evaluate(async () => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js')), X = await import(url('/src/systems/explored.js')), m = window.__meadow, p = m.player, land = [], sea = [];
    for (let r = 1500; r < 6000; r += 300) for (let a = 0; a < 6.28; a += 0.3) { const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, spots = [[0, 0], [300, 0], [-300, 0], [0, 300], [0, -300]].map(([i, j]) => S.seaAt(x + i, z + j)); if (spots.every((v) => v === 0)) land.push([x, z]); else if (spots.every((v) => v > 0.9)) sea.push([x, z]); }
    const all = (list) => list.map(([x, z]) => m.map.colourAt(x, z)).filter(Boolean), mean = (list, f) => list.reduce((s, c) => s + f(c), 0) / list.length, rich = (c) => Math.max(...c) - Math.min(...c), light = (c) => (c[0] + c[1] + c[2]) / 3;
    const some = (list) => list.filter((q, i) => i % Math.ceil(list.length / 40) === 0), L = some(land), W = some(sea), before = { land: all(L), sea: all(W) }; X.reveal(p.x, p.z, 6500); const after = { land: all(L), sea: all(W) };
    return { land: L.length, sea: W.length, pale: mean(before.land, rich), full: mean(after.land, rich), landLight: mean(before.land, light), seaLight: mean(before.sea, light), blue: mean(after.sea, (c) => c[2] - c[0]) };
  });
  expect(colours.land, 'there is land about to look at').toBeGreaterThan(8);
  expect(colours.sea, 'and sea').toBeGreaterThan(3);
  expect(colours.full, 'land you have seen is in its colours').toBeGreaterThan(colours.pale + 25);
  expect(colours.landLight, 'unexplored land stands out from the unexplored sea').toBeGreaterThan(colours.seaLight + 20);
  expect(colours.blue, 'and the sea you have seen is blue').toBeGreaterThan(50);

  // it is turned by dragging: the spot you took hold of comes along, and north stays up
  const held = await page.evaluate(() => { const v = window.__meadow.map; return { x: v.x, z: v.z }; });
  await page.mouse.move(box.x + cx, box.y + cy); await page.mouse.down(); await page.mouse.move(box.x + cx - 60, box.y + cy + 10, { steps: 4 }); await page.mouse.move(box.x + cx - 120, box.y + cy + 20, { steps: 4 });
  await step(page, 2);
  const turned = await page.evaluate(([x, z]) => window.__meadow.map.spotAt(x, z), [held.x, held.z]), now = await view();
  expect(Math.hypot(turned.x - cx + 120, turned.y - cy - 20), 'under the pointer').toBeLessThan(3);
  expect(now.follow, 'it no longer keeps to you').toBe(false);
  expect(now.lon, 'dragged to the left, the lands to the east come into view').toBeGreaterThan(out.lon + 15);
  await page.mouse.up();
  await settle();

  // any spot tells what it is, where, and what o'clock it is there; and can be shown the way to
  const east = await page.evaluate(async () => { const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), F = await import(url('/src/core/fold.js')), v = window.__meadow.map, p = window.__meadow.player, here = F.latLon(p.x, p.z), at = F.spotOf(F.placeAt(10, here.lon + 90)); return { here: v.tell(p.x, p.z), there: v.tell(at.x, at.z) }; });
  const hour = (t) => { const [, h, m, half] = /(\d+):(\d+) (am|pm)/.exec(t); return (+h % 12) + (half === 'pm' ? 12 : 0) + m / 60; };
  expect(east.there.where).toMatch(/^10\.0° N, 9\d\.\d° E$/);
  expect((hour(east.there.hour) - hour(east.here.hour) + 24) % 24, 'a quarter of the way round to the east it is six hours later').toBeCloseTo(6, 1);
  expect(east.here.kind.length, 'what kind of country').toBeGreaterThan(3);
  expect(['Sea', 'Frozen sea'].includes(east.here.kind), 'you stand on land').toBe(false);
  await page.mouse.click(box.x + cx + 90, box.y + cy - 60);
  expect((await view()).chosen).toMatch(/^(spot:|site:|home|lake:)/);
  await expect(page.locator('#mapPlace')).toContainText(/km to the (north|east|south|west)/);
  await page.locator('#mapTrack').click(); await page.locator('#mapCanvas').dispatchEvent('wheel', { deltaY: 0 }); // (it goes by itself a moment later: not if you go on looking at it)
  const way = await page.evaluate(() => { const m = window.__meadow, t = m.waypoints.track; m.map.settle(); return { id: t.id, on: m.map.marks.find((k) => k.tracked), at: m.map.spotAt(t.x, t.z) }; });
  expect(way.on, 'it is marked, and the way there').toBeTruthy();
  expect(Math.hypot(way.at.x - cx - 90, way.at.y - cy + 60), 'where you clicked').toBeLessThan(16);
  await page.locator('#mapTrack').click();

  // scrolling in comes down there, flat again, with what is under the pointer staying under it
  const under = await view(); await page.mouse.move(box.x + cx, box.y + cy);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -200);
  await step(page, 1.5); await settle();
  const down = await view();
  expect(down.curl).toBe(0);
  expect(Math.hypot(down.lat - under.lat, down.lon - under.lon), 'where the globe was turned to').toBeLessThan(1);
  // closed, it costs nothing, and after a while the planet's picture is given back
  await page.keyboard.press('Escape');
  await step(page, 1);
  expect((await view()).chart, 'kept for a while').not.toBeNull();
  await page.evaluate(() => { for (let i = 0; i < 140; i++) window.__meadow.tick(0.5); });
  expect((await view()).chart, 'and then given back').toBeNull();
  noErrors(errors);
});

test('journeys: skate along the trails to any survey stone, read or not, instead of going at once, with tricks, waves and the camera\'s shots on the way; a move key stops you where you are, T arrives at once', async ({ page }) => {
  const errors = await open(page, 'weather=clear&freetravel=1'); // (with skates on: in the game they have to be made)
  // the nearest survey stone, not read (the owner: "option to skate is only available for unlocked waypoint, i wanted for all")
  const to = await page.evaluate(async () => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
    const S = await import(url('/src/core/shape.js')), m = window.__meadow;
    const s = S.sitesNear(m.player.x, m.player.z, 4000, 'waystone').sort((a, c) => Math.hypot(a.x - m.player.x, a.z - m.player.z) - Math.hypot(c.x - m.player.x, c.z - m.player.z))[0];
    return { id: s.id, x: s.x, z: s.z, far: Math.hypot(s.x - m.player.x, s.z - m.player.z) };
  });
  const point = async () => ({ id: to.id, kind: 'waystone', name: 'Test stone', x: to.x, z: to.z, ax: to.x, az: to.z + 2.6 });
  const startTo = async (p) => { await page.evaluate((p) => window.__meadow.journey.start(p), p); for (let i = 0; i < 60 && !(await page.evaluate(() => window.__meadow.journey.view.on)); i++) await step(page, 0.1); };
  // the way: along the trails (the owner: "routes are already defined, also every waypoint is connected through trails"), walkable all along
  await startTo(await point());
  const way = await page.evaluate(async () => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
    const S = await import(url('/src/core/shape.js')), m = window.__meadow, pts = m.journey.points();
    return { view: m.journey.view, n: pts.length, bad: pts.filter(([x, z]) => !S.walkable(x, z) && S.trailAt(x, z) < 0.5).length, off: pts.slice(3).filter(([x, z]) => S.trailAt(x, z) < 0.15 && S.pathAmt(x, z) < 0.15).length, activity: m.activity.current };
  });
  expect(way.view.on, 'it sets off').toBe(true);
  expect(way.activity).toBe('journey');
  expect(way.view.len, 'along the paths, not the straight line').toBeGreaterThan(to.far * 0.9);
  expect(way.bad, 'walkable all along, where it is not on a trail (a trail may climb a steep pitch)').toBeLessThan(way.n * 0.01);
  expect(way.off, 'on the trails all the way').toBeLessThan(way.n * 0.01);
  // skated to the end, at speed, with tricks, a wave to a place passed, and more than one shot
  const ride = await page.evaluate(async () => {
    const m = window.__meadow, url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
    const R = await import(url('/src/core/render.js')), cam = R.camera;
    let t = 0, off = 0, top = 0, skating = 0, skated = 0, gears = new Set(), jump = 0, c1 = null, c2 = null;
    while (m.journey.view.on && t < 600) {
      const s0 = m.journey.view.s; m.tick(1 / 20); t += 1 / 20; const v = m.journey.view; top = Math.max(top, v.v); gears.add(v.gear);
      if (v.gear === 'skates' && !v.moment) { skating += 1 / 20; skated += v.s - s0; } // (riding: not stopped for a moment of your own)
      if (!S.walkable(m.player.x, m.player.z)) off++;
      // (the camera's change of motion from one tick to the next: a cut, or a jolt as the kid hops or drops, would be metres;
      // it follows the way, not the kid's hops and tricks: the owner, "camera should not be affected by player state, it should only follow")
      const c = cam.position.clone();
      if (c2 && t > 0.5) jump = Math.max(jump, Math.hypot(c.x - 2 * c1.x + c2.x, c.y - 2 * c1.y + c2.y, c.z - 2 * c1.z + c2.z));
      c2 = c1; c1 = c;
    }
    return { t, off, top, jump, speed: skated / Math.max(skating, 1e-3), gears: [...gears], view: m.journey.view, at: { x: m.player.x, z: m.player.z }, activity: m.activity.current, ride: !!m.player.ride };
  });
  expect(ride.view.last.how, 'it arrives').toBe('arrived');
  expect(Math.hypot(ride.at.x - to.x, ride.at.z - to.z), 'at the stone').toBeLessThan(8);
  expect(ride.speed, 'at a good speed on the skates (twice a jog, at least)').toBeGreaterThan(10);
  expect(ride.gears, 'on skates').toContain('skates');
  expect(ride.gears.filter((g) => g !== 'skates' && g !== 'board'), 'skates or the board, never on foot (the owner: "no more walking")').toEqual([]);
  expect(ride.jump, 'the camera never cuts (the owner: "no more cuts, all smooth movement")').toBeLessThan(2.5);
  expect(ride.top).toBeLessThan(27);
  const t = ride.view.tricks;
  expect(t.jump + t.spin + t.kickflip + t.grab + t.boost360 + t.boostgrab, 'a trick in the air on the way: an ollie, a kickflip, a 360, a grab or a boost').toBeGreaterThan(0);
  expect(ride.view.tricks.wave, 'a wave to a place passed').toBeGreaterThan(0);
  expect(ride.view.shots.length, 'the camera moves between framings').toBeGreaterThan(2);
  expect(ride.activity).toBe('free');
  expect(ride.ride).toBe(false);
  // home again, stopped part way by a move key: where you are, on walkable ground
  const home = await page.evaluate(() => window.__meadow.waypoints.points.find((p) => p.kind === 'home'));
  await startTo(home);
  await step(page, 3);
  await page.keyboard.down('w'); await step(page, 0.3); await page.keyboard.up('w'); await step(page, 0.2);
  const stopped = await page.evaluate(async () => { const m = window.__meadow, url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js')); return { last: m.journey.view.last, on: m.journey.view.on, walkable: S.walkable(m.player.x, m.player.z), activity: m.activity.current }; });
  expect(stopped.on).toBe(false);
  expect(stopped.last.how, 'a move key stops it').toBe('stopped');
  expect(stopped.last.at).toBeGreaterThan(10);
  expect(stopped.walkable).toBe(true);
  expect(stopped.activity).toBe('free');
  // and again, T: the rest of the way at once
  await startTo(home);
  await step(page, 1);
  await press(page, 't', 0.6);
  await page.waitForTimeout(1200); await step(page, 0.5);
  const skipped = await page.evaluate((h) => ({ last: window.__meadow.journey.view.last, far: Math.hypot(window.__meadow.player.x - h.ax, window.__meadow.player.z - h.az) }), home);
  expect(skipped.last.how).toBe('skip');
  expect(skipped.far, 'home at once').toBeLessThan(8);
  noErrors(errors);
});
