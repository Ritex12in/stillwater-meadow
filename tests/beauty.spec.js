// A world worth discovering (docs/beauty-and-discovery.md): the moods of each country, the middle layer of plants, the
// things along the paths, the camera, life in every country, and the rest of the plan's steps. Written as each step was
// built (2026-12-06) and run together once the plan was finished.
import { test, expect } from './harness.js';
import { open, step } from './helpers.js';

// seed 1's spots, one in the middle of each country (tools/look-tour.mjs)
const SPOTS = { meadow: [-179, 876], heath: [1147, -88], desert: [2173, 1831], snow: [-1460, 1487], swamp: [-292.6, -270.4], lush: [-979, -810] }; // (meadow and lush moved with the rain shadow, WORLD_GEN 6)

test('every country has its own mood: the moods at a spot sum to one, each country takes its own, and the air turns to it as you arrive', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#16');
  const moods = await page.evaluate((S) => Object.fromEntries(Object.entries(S).map(([id, [x, z]]) => [id, window.__meadow.moods(x, z)])), SPOTS);
  for (const [id, m] of Object.entries(moods)) {
    const sum = Object.values(m).reduce((a, b) => a + b, 0);
    expect(sum, `${id}: the moods there, with the grove's air, come to one at most`).toBeLessThan(1.0001);
    const top = Object.entries(m).sort((a, b) => b[1] - a[1])[0][0];
    expect(top, `${id}: its own mood is the strongest there`).toBe(id);
  }
  // the air turns: arrive in the desert and in the snow, and the haze is warm in one and cool in the other
  const airAt = async (id) => page.evaluate(async ([x, z]) => { const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 600; i++) m.tick(1 / 30); return m.air(); }, SPOTS[id]);
  const desert = await airAt('desert'), snow = await airAt('snow'), meadow = await airAt('meadow');
  const [dr, , db] = desert.rgb, [sr, , sb] = snow.rgb; // (the channels themselves: the haze can be brighter than white in one, which a hex string cannot hold)
  expect(dr - db, 'the desert haze leans warm (red over blue)').toBeGreaterThan(sr - sb);
  expect(desert.weights.desert, 'the desert mood has come in').toBeGreaterThan(0.5);
  expect(snow.far, 'the snow\'s air is clearer than the desert\'s').toBeGreaterThan(desert.far);
  expect(meadow.weights.meadow, 'and the meadow\'s in the meadow').toBeGreaterThan(0.4);
  expect(errors).toEqual([]);
});

test('A. the middle layer: each country grows its own plants (heather on the heath, dry shrubs in the desert, straw and berries in the snow, reeds in the swamp), all drawn, with a cheaper Low form', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#16');
  // what grows in the 5 x 5 squares round each country's spot (from the land alone: the same every time)
  const grown = await page.evaluate((S) => {
    const m = window.__meadow, Q = 57.6, out = {};
    for (const [id, [x, z]] of Object.entries(S)) {
      const tot = {};
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const o = m.wilds.middle(Math.floor(x / Q) + dx, Math.floor(z / Q) + dz); for (const k in o) tot[k] = (tot[k] || 0) + o[k].length; }
      out[id] = tot;
    }
    return out;
  }, SPOTS);
  expect(grown.heath.heather, 'heather on the heath').toBeGreaterThan(200);
  expect(grown.desert.shrub, 'dry shrubs in the desert').toBeGreaterThan(200);
  expect(grown.snow.snowgrass, 'straw standing out of the snow').toBeGreaterThan(100);
  expect(grown.snow.berrySnow, 'white-topped berry bushes in the snow').toBeGreaterThan(20);
  expect(grown.swamp.reeds, 'reeds in the swamp').toBeGreaterThan(100);
  expect(grown.lush.ferns, 'ferns under the trees of lush country').toBeGreaterThan(200);
  expect(grown.desert.heather || 0, 'the desert is not a heath').toBeLessThan(grown.desert.shrub / 5);
  expect(grown.heath.snowgrass || 0, 'and no straw-in-snow on the heath').toBe(0);
  // the same square grows the same plants every time
  const again = await page.evaluate(() => { const a = window.__meadow.wilds.middle(20, -2), b = window.__meadow.wilds.middle(20, -2); return JSON.stringify(a.heather.map((p) => [p.x, p.z])) === JSON.stringify(b.heather.map((p) => [p.x, p.z])); });
  expect(again, 'grown from the land alone').toBe(true);
  // standing on the heath and in the swamp, they are drawn, and none goes without a slot
  for (const [id, kind] of [['heath', 'heather'], ['swamp', 'reeds'], ['desert', 'shrub']]) {
    const v = await page.evaluate(async ([x, z]) => { const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 60; i++) m.tick(1 / 30); await new Promise((r) => setTimeout(r, 1500)); return { view: m.wilds.middleView(), stats: m.wilds.stats() }; }, SPOTS[id]);
    expect(v.view.drawn[kind], `${id}: its ${kind} drawn`).toBeGreaterThan(10);
    expect(v.stats.dropped, `${id}: no plant went without a slot`).toBe(0);
  }
  // every shape has a full form and a cheaper Low one, and Low draws the cheap ones
  const tris = await page.evaluate(() => window.__meadow.wilds.middleView().tris);
  for (const [k, t] of Object.entries(tris)) expect(t.low, `${k}: the Low form is cheaper`).toBeLessThan(t.full);
  const low = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('low'); await new Promise((r) => setTimeout(r, 500)); return window.__meadow.wilds.middleView().low; });
  expect(low, 'Low draws the cheaper shapes').toBe(true);
  expect(errors).toEqual([]);
});

test('along the paths: split-rail fences by stretches of trail in the open countries, snow-capped in the snow, and lantern posts at the footbridges, lit at dusk; none in the desert or a grove, boxes on Low', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#20');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), P = await import(u.find((x) => x.includes('/src/world/pathside.js'))), S = await import(u.find((x) => x.includes('/src/core/shape.js')));
    const f = P.fenceSpots(0, 0, 2000), l = P.lampSpots(0, 0, 2000);
    const bad = f.filter((q) => { const h = S.heightAt(q.x, q.z), B = S.biomesAt(q.x, q.z, h); return B.desert > 0.6 || B.swamp > 0.6 || S.groveAt(q.x, q.z) > 0.6 || !S.walkable(q.x, q.z) || S.lakeT(q.x, q.z) < 1.1; }).length;
    const offTrail = f.filter((q) => { const d = S.trailDist(q.x, q.z); return !(d > 1.2 && d < 5); }).length;
    const again = P.fenceSpots(0, 0, 2000).length;
    return { fences: f.length, snowy: f.filter((q) => q.snow).length, lamps: l.length, bad, offTrail, again, first: l[0] };
  });
  expect(r.fences, 'fence lengths along the trails within 2 km of home').toBeGreaterThan(300);
  expect(r.snowy, 'some of them in the snow, capped').toBeGreaterThan(0);
  expect(r.bad, 'none in the desert, the swamp, a grove, on water or where you cannot walk').toBe(0);
  expect(r.offTrail, 'each beside a trail, a couple of metres off its middle').toBeLessThan(r.fences * 0.05);
  expect(r.again, 'the same every time').toBe(r.fences);
  expect(r.lamps, 'lantern posts at the footbridges and where trails come in to places').toBeGreaterThan(2);
  // go to the first lantern at dusk: it stands, glowing, and the fences near it are drawn
  const v = await page.evaluate(async ([x, z]) => { const m = window.__meadow; m.travelTo(x + 4, z + 4); for (let i = 0; i < 30; i++) m.tick(1 / 30); await new Promise((r) => setTimeout(r, 800)); return m.wilds.pathside(); }, [r.first.x, r.first.z]);
  expect(v.lamps, 'the lantern by the bridge is drawn').toBeGreaterThan(0);
  for (const [k, t] of Object.entries(v.tris)) expect(t.low, `${k}: the Low form costs no more`).toBeLessThanOrEqual(t.full);
  const low = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('low'); await new Promise((r) => setTimeout(r, 500)); return window.__meadow.wilds.pathside().low; });
  expect(low, 'Low draws the boxes').toBe(true);
  expect(errors).toEqual([]);
});

test('D. the camera frames the world: it stands wider and higher, looks over the head, and when you stand still a while it rests, drawing back toward the horizon, until you move', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#16');
  const r = await page.evaluate(() => { const m = window.__meadow; return { dist: m.camState.dist, pitch: m.camState.pitch, max: m.camState.maxDist }; });
  expect(r.dist, 'it stands further off than the 6.2 m it did').toBeGreaterThan(7.5);
  expect(r.max, 'and can be drawn out further').toBeGreaterThanOrEqual(20);
  // the child sits below the middle of the picture
  const low = await page.evaluate(async () => { const m = window.__meadow; for (let i = 0; i < 60; i++) m.tick(1 / 30); const u = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/core/render.js')); const { camera } = await import(u); const T = await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/.vite/deps/three.js'))); const v = new T.Vector3(m.player.x, m.player.y + 1.0, m.player.z).project(camera); return v.y; });
  expect(low, 'the child is low in the frame (below the middle)').toBeLessThan(-0.05);
  // stand still: it comes to rest, further off; move, and it comes back
  const rested = await page.evaluate(() => { const m = window.__meadow; for (let i = 0; i < 30 * 45; i++) m.tick(1 / 30); return m.camView(); });
  expect(rested.rest, 'still for 45 s: at rest').toBeGreaterThan(0.8);
  expect(rested.dist, 'drawn back').toBeGreaterThan(r.dist * 1.2);
  const back = await page.evaluate(() => { const m = window.__meadow; m.camState.dist = m.camState.dist + 0.01; for (let i = 0; i < 30 * 2; i++) m.tick(1 / 30); return m.camView(); });
  expect(back.rest, 'touched: it leaves its rest').toBeLessThan(0.1);
  expect(errors).toEqual([]);
});

test('E. life in every country: rabbits in the open (white in the snow), songbirds on the fence posts, lizards in the desert, butterflies of the country; each with a cheaper Low shape', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#11');
  const at = async ([x, z]) => page.evaluate(([x, z]) => {
    const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 30 * 40; i++) m.tick(1 / 30);
    const c = m.critters(), by = {};
    for (const o of c.out) { const k = o.kind + (o.kind === 'rabbit' && o.v ? ':white' : ''); by[k] = (by[k] || 0) + 1; }
    return { by, perched: c.out.filter((o) => o.perched).length, bf: m.butterflies(), tris: c.tris };
  }, [x, z]);
  const meadow = await at(SPOTS.meadow), desert = await at(SPOTS.desert), snow = await at(SPOTS.snow), lush = await at([-786, -908]); // (a trail with fences, for the perches)
  expect(meadow.by.rabbit || 0, 'brown rabbits in the meadow').toBeGreaterThan(0);
  expect(meadow.by.lizard || 0, 'no lizards in the meadow').toBe(0);
  expect(desert.by.lizard || 0, 'lizards in the desert').toBeGreaterThan(0);
  expect((desert.by.rabbit || 0) + (desert.by['rabbit:white'] || 0), 'no rabbits in the desert').toBe(0);
  expect(snow.by['rabbit:white'] || 0, 'white hares in the snow').toBeGreaterThan(0);
  expect(snow.by.rabbit || 0, 'and no brown ones there').toBe(0);
  expect(lush.perched, 'songbirds perched on the fence posts by the trail').toBeGreaterThan(0);
  expect(snow.bf.out, 'no butterflies in the snow').toBe(0);
  expect(lush.bf.kinds.some((k) => ['peacock', 'brimstone', 'orange tip'].includes(k)), 'lush country\'s own butterflies').toBe(true);
  for (const [k, t] of Object.entries(meadow.tris)) expect(t.low, `${k}: the Low shape is cheaper`).toBeLessThan(t.full);
  // a rabbit bolts when you come near
  const fled = await page.evaluate(() => { const m = window.__meadow, r = m.critters().out.find((o) => o.kind === 'rabbit'); if (!r) return null; m.travelTo(r.x + 3, r.z + 3); for (let i = 0; i < 10; i++) m.tick(1 / 30); const after = m.critters().out.find((o) => o.kind === 'rabbit' && Math.hypot(o.x - r.x, o.z - r.z) < 3); return after ? after.state : 'gone'; });
  expect(['flee', 'gone'], 'a rabbit bolts as you come up to it').toContain(fled);
  expect(errors).toEqual([]);
});

test('1. the rest of the moods: a colour grade and motes of each country, mist lying in the hollows of the heath and the swamp at dawn, footprints left in the snow', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#7');
  await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('high'); });
  const go = async ([x, z]) => page.evaluate(([x, z]) => { const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 30 * 25; i++) m.tick(1 / 30); return { grade: m.grade(), mist: m.mist() }; }, [x, z]);
  const heath = await go(SPOTS.heath), swamp = await go(SPOTS.swamp), snow = await go(SPOTS.snow), desert = await go(SPOTS.desert), lush = await go(SPOTS.lush);
  expect(heath.grade.on, 'the grade is on at High').toBe(true);
  expect(heath.grade.sat, 'the heath muted').toBeLessThan(1);
  expect(lush.grade.sat, 'lush country rich').toBeGreaterThan(1.05);
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [sr, , sb] = rgb(snow.grade.lift), [dr, , db] = rgb(desert.grade.lift);
  expect(sb, 'the snow\'s shadows lean blue').toBeGreaterThan(sr);
  expect(dr, 'the desert\'s lean rose').toBeGreaterThan(db);
  expect(swamp.grade.mote, 'the swamp\'s motes are its green spores').not.toBe(desert.grade.mote);
  expect(heath.mist.amount, 'mist on the heath at dawn').toBeGreaterThan(0.3);
  expect(swamp.mist.shown, 'banks lying in the swamp\'s hollows').toBeGreaterThan(0);
  expect(desert.mist.amount, 'none in the desert').toBeLessThan(0.1);
  // walk a way in the snow: prints behind you
  const prints = await page.evaluate(([x, z]) => { const m = window.__meadow, p = m.player; m.travelTo(x, z); for (let i = 0; i < 60; i++) m.tick(1 / 30); const before = m.footprints().made; for (let i = 0; i < 90; i++) { p.x += 0.06; p.z += 0.02; p.move = 1; m.tick(1 / 30); } return { made: m.footprints().made - before, shown: m.footprints().shown }; }, SPOTS.snow);
  expect(prints.made, 'footprints left as you walk in the snow').toBeGreaterThan(3);
  // and none on the meadow
  const grass = await page.evaluate(([x, z]) => { const m = window.__meadow, p = m.player; m.travelTo(x, z); for (let i = 0; i < 60; i++) m.tick(1 / 30); const before = m.footprints().made; for (let i = 0; i < 90; i++) { p.x += 0.06; p.move = 1; m.tick(1 / 30); } return m.footprints().made - before; }, SPOTS.meadow);
  expect(grass, 'none on the grass').toBe(0);
  // on Low: no grade pass and no banks (the moods' colours and nearer haze stand in)
  const low = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('low'); await new Promise((r) => setTimeout(r, 300)); const m = window.__meadow; return { grade: m.grade().on, mist: m.mist().on }; });
  expect(low, 'Low: the cheaper form').toEqual({ grade: false, mist: false });
  expect(errors).toEqual([]);
});

test('2. sound for every country: the desert\'s whistling wind, surf on the coast, the heath\'s open wind, the ember country\'s rumble, each faded in by its mood', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  await page.mouse.click(400, 300); // (sound needs a gesture to start)
  const levels = async ([x, z]) => page.evaluate(async ([x, z]) => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), A = await import(u.find((q) => q.includes('/src/systems/audio.js')));
    A.setSoundEnabled(true);
    const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 30 * 30; i++) m.tick(1 / 30);
    return A.bedView();
  }, [x, z]);
  const desert = await levels(SPOTS.desert), heath = await levels(SPOTS.heath), meadow = await levels(SPOTS.meadow);
  if (!Object.keys(desert).length) test.skip(true, 'no sound in this browser');
  expect(desert.whistle, 'the desert whistles').toBeGreaterThan(0.02);
  expect(meadow.whistle, 'the meadow does not').toBeLessThan(0.01);
  expect(heath.moor, 'the heath\'s open wind').toBeGreaterThan(0.08);
  expect(desert.moor, 'not in the desert').toBeLessThan(0.03);
  expect(errors).toEqual([]);
});

test('3. one wind: grass, flowers, petals, pollen and mist go one way, the gusts roll across them all from Medium up, and on Low every plant only sways', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), Mt = await import(u.find((q) => q.includes('/src/core/materials.js'))), Q = await import(u.find((q) => q.includes('/src/systems/quality.js')));
    Q.setQuality('high'); await new Promise((res) => setTimeout(res, 300)); const high = Mt.gustU.value;
    Q.setQuality('low'); await new Promise((res) => setTimeout(res, 300)); const low = Mt.gustU.value;
    return { high, low, dir: Mt.WIND_DIR };
  });
  expect(r.high, 'gusts roll on High').toBe(1);
  expect(r.low, 'and not on Low').toBe(0);
  expect(Math.hypot(r.dir[0], r.dir[1]), 'the wind\'s way is a unit direction').toBeCloseTo(1, 2);
  expect(errors).toEqual([]);
});

test('4. haze that is light: haze pooling in the low ground, thickest on the heath and over the swamp and in the low sun, set from Medium up, off on Low; the fog shader still patched', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#7');
  await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('high'); });
  const at = async ([x, z], hour) => page.evaluate(([x, z]) => { const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 30 * 25; i++) m.tick(1 / 30); const h = m.heightHaze(); return { x: h.x, y: h.y, z: h.z, w: h.w, ground: m.geo.heightAt(m.player.x, m.player.z) }; }, [x, z]);
  const swamp = await at(SPOTS.swamp), snow = await at(SPOTS.snow);
  expect(swamp.w, 'on at High').toBe(1);
  expect(swamp.x, 'thick over the swamp').toBeGreaterThan(snow.x * 2);
  expect(Math.abs(swamp.z - swamp.ground + 8), 'its base below where you stand').toBeLessThan(1.5); // (the ground there, read while standing there)
  expect(Math.abs(snow.z - snow.ground + 8), 'and in the snow country too').toBeLessThan(1.5);
  const low = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('low'); await new Promise((r) => setTimeout(r, 300)); for (let i = 0; i < 3; i++) window.__meadow.tick(1 / 30); return window.__meadow.heightHaze().w; });
  expect(low, 'off on Low').toBe(0);
  expect(errors.filter((e) => /Sun haze|shader/i.test(e)), 'the fog shader patched cleanly').toEqual([]);
  expect(errors).toEqual([]);
});

test('C. the Ultra tier: soft shade in the creases from the depth buffer and a gentle glow by day, on Ultra only; the frame still draws without errors', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const set = async (q) => page.evaluate(async (q) => { const u = performance.getEntriesByType('resource').map((e) => e.name), Q = await import(u.find((x) => x.includes('/src/systems/quality.js'))), P = await import(u.find((x) => x.includes('/src/systems/post.js'))); Q.setQuality(q); await new Promise((r) => setTimeout(r, 400)); for (let i = 0; i < 5; i++) window.__meadow.tick(1 / 30); return { ao: P.post.ao, glow: P.post.dayGlow, opt: Q.quality.opts.ao }; }, q);
  const ultra = await set('ultra'), high = await set('high'), low = await set('low');
  expect(ultra, 'Ultra: soft shade and day glow').toEqual({ ao: true, glow: 0.28, opt: true });
  expect(high.ao, 'not on High').toBe(false);
  expect(low.ao, 'nor on Low').toBe(false);
  await set('ultra');
  await page.waitForTimeout(1500);
  expect(errors.filter((e) => /shader|WebGL|feedback/i.test(e)), 'no shader or feedback-loop errors with the soft shade on').toEqual([]);
  expect(errors).toEqual([]);
});

test('6. generation: the ranges cast a rain shadow, rivers run as wide as their rain, rare valleys (golden, misty, autumn) away from home, lookout towers on the overlooks with a Low form; WORLD_GEN 6', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('high'); });
  const r = await page.evaluate(async () => {
    const m = window.__meadow, u = performance.getEntriesByType('resource').map((e) => e.name), imp = (p) => import(u.find((q) => q.includes(p)));
    const Sh = await imp('/src/core/shape.js'), Sv = await imp('/src/systems/save.js'), B = await imp('/src/world/buildings.js');
    let lo = 0, hi = 0;
    for (let x = -6000; x <= 6000; x += 150) for (let z = -6000; z <= 6000; z += 150) { const s = Sh.rainShadow(x, z); lo = Math.min(lo, s); hi = Math.max(hi, s); }
    const rare = m.rareNear(0, 0, 14000), kinds = [...new Set(rare.map((q) => q.kind))].sort();
    const nearHome = rare.filter((q) => Math.hypot(q.x - Sh.HOME.x, q.z - Sh.HOME.z) < Sh.RARE_HOME).length;
    const towers = Sh.sitesNear(0, 0, 3000, 'tower');
    const tris = (o) => { let n = 0; o.traverse((c) => { if (c.geometry) n += c.geometry.attributes.position.count; }); return n; };
    const full = B.lookoutTower(0, false, true), low = B.lookoutTower(0, true, true);
    const flowWet = Sh.riverFlow(0, 0) <= 1.3 && Sh.riverFlow(0, 0) >= 0.7;
    return { lo, hi, kinds, nearHome, towers: towers.length, full: tris(full.group), low: tris(low.group), gen: Sv.WORLD_GEN, flowWet, golden: rare.find((q) => q.kind === 'golden'), misty: rare.find((q) => q.kind === 'misty'), autumn: rare.find((q) => q.kind === 'autumn') };
  });
  expect(r.gen, 'the land changed: WORLD_GEN raised once').toBe(6);
  expect(r.lo, 'a lee somewhere, drier').toBeLessThan(-0.03);
  expect(r.lo, 'the shadow stays gentle').toBeGreaterThanOrEqual(-0.1001);
  expect(r.hi, 'and windward slopes a little wetter').toBeLessThanOrEqual(0.0501);
  expect(r.flowWet, 'a river\'s width by its rain, 0.7 to 1.3').toBe(true);
  expect(r.kinds, 'all three rare kinds within 14 km').toEqual(['autumn', 'golden', 'misty']);
  expect(r.nearHome, 'none round home').toBe(0);
  expect(r.towers, 'lookout towers on the overlooks near home').toBeGreaterThan(0);
  expect(r.low, 'the tower\'s Low form is lighter').toBeLessThan(r.full * 0.8);
  // in the golden valley the sun stands low at noon; in the autumn valley the leaves are turned; in the misty one the mist lies
  const visit = async (p) => page.evaluate(async ([x, z]) => {
    const m = window.__meadow, u = performance.getEntriesByType('resource').map((e) => e.name), T = await import(u.find((q) => q.includes('/src/systems/time.js'))), St = await import(u.find((q) => q.includes('/src/core/state.js')));
    m.travelTo(x, z); for (let i = 0; i < 30 * 20; i++) m.tick(1 / 30);
    return { held: m.held(), sun: T.solar.sunElev, leaves: St.seasonState.leavesHere, mist: m.mist().amount };
  }, [p.x, p.z]);
  const g = await visit(r.golden), a = await visit(r.autumn), mi = await visit(r.misty);
  expect(g.held, 'the golden valley holds the sun').toBeGreaterThan(0.9);
  expect(g.sun, 'low, at noon').toBeLessThan(20);
  expect(a.leaves, 'the autumn valley keeps its leaves turned').toBe('autumn');
  expect(mi.mist, 'the misty valley\'s mist lies at noon').toBeGreaterThan(0.5);
  expect(a.held, 'and the sun is the day\'s elsewhere').toBeLessThan(0.05);
  expect(errors).toEqual([]);
});

test('5. arriving and finding: the country\'s name as you come into it, the rare valleys found as rare, heard-of entries, small finds in the hollows and over the crests, and the album by kind', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(() => {
    const m = window.__meadow, D = m.discovery;
    const near = D.findsNear(m.player.x, m.player.z, 500), wheres = [...new Set(near.map((f) => f.where))].sort();
    const heard = D.heard();
    const f = near.find((q) => Math.hypot(q.x - m.player.x, q.z - m.player.z) > 40);
    m.travelTo(f.x + 4, f.z); for (let i = 0; i < 60; i++) m.tick(1 / 30);
    const laidThere = D.view().laid.some((q) => q.id === f.id);
    m.travelTo(f.x, f.z); for (let i = 0; i < 30; i++) m.tick(1 / 30);
    const after = D.view(), stillLaid = after.laid.some((q) => q.id === f.id);
    m.travelTo(-179, 876); for (let i = 0; i < 200; i++) m.tick(1 / 30);
    m.travelTo(1147, -88); for (let i = 0; i < 200; i++) m.tick(1 / 30);
    const card = D.view().card;
    const rare = m.rareNear(0, 0, 8000)[0];
    m.travelTo(rare.x, rare.z); for (let i = 0; i < 90; i++) m.tick(1 / 30);
    const rareCard = D.view().card, foundRare = m.store.found.find((q) => q.kind === rare.kind);
    return { n: near.length, wheres, heard, laidThere, got: after.got, stillLaid, finds: after.finds, card, rareCard, rare: { kind: rare.kind, name: rare.name }, foundRare };
  });
  expect(r.n, 'small finds lie round home').toBeGreaterThan(3);
  for (const w of r.wheres) expect(['crest', 'hollow'], 'only in hollows and over crests, never in the open').toContain(w);
  expect(r.laidThere, 'a find is drawn as you come near').toBe(true);
  expect(r.got, 'and picked up as you walk over it').toBe(1);
  expect(r.stillLaid, 'then gone from the ground').toBe(false);
  expect(Object.values(r.finds).reduce((a, b) => a + b, 0), 'kept in the journal\'s tally').toBe(1);
  expect(r.heard.some((h) => h.what === 'place'), 'heard of a place past the ridge').toBe(true);
  for (const h of r.heard.filter((q) => q.what === 'place')) expect(h.text, 'with a way to go').toMatch(/to the (north|south|east|west)/);
  expect(r.card && r.card.name, 'the heath\'s name as you arrive').toBe('Golden heath');
  expect(r.rareCard && r.rareCard.rare, 'a rare valley\'s own card').toBe(true);
  expect(r.rareCard.name).toBe(r.rare.name);
  expect(r.foundRare && r.foundRare.rarity, 'found, and rare').toBe('rare');
  // the album: a page for each kind, the empty ones standing as frames
  await page.keyboard.press('KeyJ');
  await step(page, 0.3);
  const pages = await page.evaluate(() => ({ all: document.querySelectorAll('#postcards figure').length, empty: document.querySelectorAll('#postcards figure.empty').length, heard: document.querySelectorAll('#heardList li').length, finds: document.querySelectorAll('#findList li.got').length }));
  expect(pages.all, 'a page for each kind of place').toBeGreaterThan(15);
  expect(pages.empty, 'none photographed yet').toBe(pages.all);
  expect(pages.heard).toBeGreaterThan(0);
  expect(pages.finds, 'the find listed').toBe(1);
  expect(errors).toEqual([]);
});

test('8. a heart for every region: a kasbah over an oasis in the desert, a bridge over lava by a volcano, stone windmills round a meadow castle, cottages below a snow fortress; each with a Low form and a far form', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), imp = (p) => import(u.find((q) => q.includes(p)));
    const Sh = await imp('/src/core/shape.js'), B = await imp('/src/world/buildings.js'), CA = await import(u.find((q) => q.includes('/src/world/landmarks.js')).replace('landmarks.js', 'castles.js'));
    const run = (it) => { let q; while (!(q = it.next()).done); return q.value; };
    const verts = (o) => { let n = 0; o.traverse((c) => { if (c.geometry) n += c.geometry.attributes.position.count; }); return n; };
    const notFar = (m) => m.lods.filter((e) => e.form !== 'far').reduce((n, e) => n + verts(e.obj), 0);
    const kf = run(CA.kasbahSteps(0, {})), kl = run(CA.kasbahSteps(0, { low: true })), lf = B.lavaBridge(0, false), ll = B.lavaBridge(0, true);
    const spots = [{ x: 50, z: 0, y: 0, turn: 0, mill: true }, { x: -50, z: 10, y: 0, turn: 1, mill: true }, { x: 0, z: 44, y: 0, turn: 2, arch: true }];
    const ground = () => 0, cl = run(CA.castleSteps(0, { ground, low: true, spots }));
    const ice = run(CA.castleSteps(0, { ground, ice: true, low: true, spots })), bare = run(CA.castleSteps(0, { ground, ice: true, low: true, spots: [] }));
    const full = run(CA.castleSteps(2, { ground, spots }));
    return {
      palace: Sh.sitesNear(0, 0, 9000, 'palace').length, lava: Sh.sitesNear(0, 0, 9000, 'lavabridge').length,
      kf: notFar(kf), kl: notFar(kl), lf: verts(lf.group), ll: verts(ll.group), kFar: kf.lods.some((e) => e.form === 'far'),
      millsFull: full.spin.length, millsLow: cl.spin.length, iceBlocks: ice.blocks.length - bare.blocks.length, kBlocks: kf.blocks.length,
    };
  });
  expect(r.palace, 'kasbahs over oases in the desert within 9 km').toBeGreaterThan(0);
  expect(r.lava, 'and a bridge over lava by a volcano').toBeGreaterThan(0);
  expect(r.kl, 'the kasbah\'s Low form is lighter').toBeLessThan(r.kf * 0.85);
  expect(r.ll, 'the bridge\'s too').toBeLessThan(r.lf * 0.85);
  expect(r.kFar, 'the kasbah with a far form').toBe(true);
  expect(r.millsFull, 'two windmills round a meadow castle').toBe(2);
  expect(r.millsLow, 'one on Low').toBe(1);
  expect(r.iceBlocks, 'two cottages below a snow fortress on Low, each standing in the way').toBe(2);
  expect(r.kBlocks, 'the kasbah, its towers, its pool and its tents stand in the way').toBeGreaterThan(6);
  // travelling to a kasbah: it is made, and found as rare
  const site = await page.evaluate(async () => { const u = performance.getEntriesByType('resource').map((e) => e.name), Sh = await import(u.find((q) => q.includes('/src/core/shape.js'))); const s = Sh.sitesNear(0, 0, 9000, 'palace')[0]; return { x: s.x, z: s.z }; });
  const got = await page.evaluate(([x, z]) => { const m = window.__meadow; m.travelTo(x + 30, z + 30); for (let i = 0; i < 90; i++) m.tick(1 / 30); return (m.store.found || []).find((f) => f.kind === 'palace'); }, [site.x, site.z]);
  expect(got && got.rarity, 'found, and rare').toBe('rare');
  expect(errors).toEqual([]);
});

test('castles (docs/castles.md): whole and lived in, not ruined; within their reach, no stone in the air; not all alike; three forms by distance, Low without the stones; tower mills of stone or whitewashed', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), base = u.find((q) => q.includes('/src/world/landmarks.js')), imp = (n) => import(base.replace('landmarks.js', n));
    const [CA, PL, RU] = await Promise.all([imp('castles.js'), imp('ruinplan.js'), imp('ruins.js')]);
    const run = (it) => { let q; while (!(q = it.next()).done); return q.value; };
    const verts = (o) => { let n = 0; o.traverse((c) => { if (c.geometry) n += c.geometry.attributes.position.count; }); return n; };
    const plans = [0, 1, 2, 3, 4, 5].map((v) => PL.planFor(v, false, 'castle', 20));
    const looks = new Set(plans.map((p) => [p.castle.round, p.castle.coned, !!p.castle.hall, p.castle.keep.roof].join()));
    const near = run(RU.buildingSteps(0, false, { type: 'castle', reach: 20, age: 0, whole: true, check: true, far: false })), bare = run(CA.castleSteps(1, { ground: () => 0, ice: true, spots: [] }));
    const c = [0, 1].map((v) => run(CA.castleSteps(v, { ground: () => 0, spots: [] }))), lo = [0, 1].map((v) => run(CA.castleSteps(v, { ground: () => 0, low: true, spots: [] })));
    const form = (m, f) => m.lods.filter((e) => e.form === f).reduce((n, e) => n + verts(e.obj), 0);
    const mills = [0, 1, 2, 3, 4, 5, 6, 7].map((v) => run(CA.millSteps(v, {}))), ml = run(CA.millSteps(0, { low: true }));
    return {
      reach: plans.map((p) => p.reach), looks: looks.size, gate: plans.every((p) => p.castle.gate && p.castle.towers.length >= 4), age: near.age, floating: near.floating,
      forms: c.map((m) => ['near', 'mid', 'notfar', 'far'].map((f) => form(m, f))), lowNear: lo.map((m) => form(m, 'near')), lowMid: lo.map((m) => form(m, 'mid')),
      bare: { render: bare.render, tris: bare.lods.filter((e) => e.form === 'near').reduce((n, e) => n + verts(e.obj), 0) / 3 },
      tall: c.map((m) => m.height), farHidden: c.every((m) => m.lods.filter((e) => e.form === 'far').every((e) => !e.obj.visible)),
      sails: mills.every((m) => m.sails && m.sails.children.length > 0), white: mills.filter((m) => m.white).length, millNear: verts(mills.find((m) => !m.white).group), millLow: verts(ml.group),
    };
  });
  for (const d of r.reach) expect(d, 'a castle laid within its reach').toBeLessThanOrEqual(20);
  expect(r.looks, 'castles not all alike: round or square towers, coned or battlemented, a hall or none, the keep roofed or flat').toBeGreaterThan(2);
  expect(r.gate, 'each with a gate and four towers').toBe(true);
  expect(r.age, 'not a ruin: nothing decayed').toBe(0);
  expect(r.floating.stones, 'no stone left in the air').toBe(0);
  for (const [n, mid, parts, far] of r.forms) {
    expect(n, 'near: stone by stone').toBeGreaterThan(mid * 2);
    expect(mid, 'mid: slabs').toBeGreaterThan(far);
    expect(parts, 'its roofs, doors, glass and flag').toBeGreaterThan(0);
    expect(far, 'far: plain').toBeGreaterThan(0);
  }
  expect(r.bare.render, 'the second snow castle is of bare stone').toBe(false);
  expect(r.bare.tris, 'a bare-stone castle near: what no one can see is not drawn').toBeLessThan(250000);
  expect(r.lowNear, 'Low: no stones').toEqual([0, 0]);
  for (const v of r.lowMid) expect(v, 'Low: the slabs').toBeGreaterThan(0);
  for (const h of r.tall) expect(h, 'castles stand tall').toBeGreaterThan(15);
  expect(r.farHidden, 'the far form hidden until far').toBe(true);
  expect(r.sails, 'every mill with its sails').toBe(true);
  expect(r.white, 'some mills whitewashed').toBeGreaterThan(0);
  expect(r.white, 'most bare stone').toBeLessThan(6);
  expect(r.millLow, 'the mill\'s Low form lighter').toBeLessThan(r.millNear * 0.5);
  expect(errors).toEqual([]);
});

test('9. lakes in the uplands: hollows in the high ground filled to the lowest pass in their rim, each at its own level, trees and rocks kept out of the water, an outlet stream (not on Low), frozen in snow country', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('high'); });
  const r = await page.evaluate(async () => {
    const m = window.__meadow, u = performance.getEntriesByType('resource').map((e) => e.name), Sh = await import(u.find((q) => q.includes('/src/core/shape.js')));
    const all = m.tarns.near(0, 0, 4000), levels = [...new Set(all.map((t) => Math.round(t.level)))];
    const t = all.find((q) => !Sh.snowOf(Sh.coldAt(q.x, q.z, q.level)) || Sh.snowOf(Sh.coldAt(q.x, q.z, q.level)) < 0.5) || all[0];
    m.travelTo(t.x + 45, t.z + 45); for (let i = 0; i < 60; i++) m.tick(1 / 30);
    const shown = m.tarns.view().find((q) => q.id === t.id);
    let inWater = 0; const S = 57.6;
    for (let ix = Math.floor((t.x - 80) / S); ix <= Math.floor((t.x + 80) / S); ix++) for (let iz = Math.floor((t.z - 80) / S); iz <= Math.floor((t.z + 80) / S); iz++) { for (const q of m.wilds.square(ix, iz)) if (m.tarns.depth(q.x, q.z) > 0) inWater++; for (const q of m.wilds.rocks(ix, iz)) if (m.tarns.depth(q.x, q.z) > 0) inWater++; }
    const depth = m.tarns.depth(t.x, t.z), lowland = Sh.lakeT(t.x, t.z);
    // the pass: the ground there is at or above the water's level
    const passH = Sh.heightAt(t.pass.x, t.pass.z);
    return { n: all.length, levels: levels.length, high: all.every((q) => q.floor > 20), shown, inWater, depth, rise: t.level - t.floor, passOver: passH - t.level, lowland };
  });
  expect(r.n, 'tarns in the uplands within 4 km').toBeGreaterThan(2);
  expect(r.levels, 'each at its own level, not level 0').toBeGreaterThan(1);
  expect(r.high, 'all in the high ground').toBe(true);
  expect(r.shown, 'drawn as you come near').toBeTruthy();
  expect(r.depth, 'water over its floor').toBeGreaterThan(0.5);
  expect(r.rise, 'no deeper than 5 m').toBeLessThanOrEqual(5.001);
  expect(r.passOver, 'filled to just below its lowest pass').toBeGreaterThan(-0.5);
  expect(r.inWater, 'no tree or rock stands in the water').toBe(0);
  expect(r.lowland, 'apart from the lowland lakes').toBeGreaterThan(3);
  if (!r.shown.frozen) expect(r.shown.outlet, 'spilling in a stream over the pass').toBe(true);
  const low = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('low'); await new Promise((res) => setTimeout(res, 300)); return window.__meadow.tarns.view(); });
  expect(low.every((q) => !q.outlet), 'no outlet streams on Low').toBe(true);
  expect(low.length, 'fewer on Low').toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});
