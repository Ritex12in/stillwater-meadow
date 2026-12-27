// A world worth discovering (docs/beauty-and-discovery.md): the moods of each country, the middle layer of plants, the
// things along the paths, the camera, life in every country, and the rest of the plan's steps. Written as each step was
// built (2026-12-06) and run together once the plan was finished.
import { test, expect } from './harness.js';
import { open, step } from './helpers.js';
import { SPOTS as ALL } from './spots.js';

// world 1's places (tests/spots.js), and of them one in the middle of each country
const SPOTS = Object.fromEntries(['meadow', 'heath', 'desert', 'snow', 'swamp', 'lush'].map((k) => [k, ALL[k]]));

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

test('the sky over a blossom grove comes on over a walk of some fifty metres, not from one tree to the next', async ({ page }) => {
  const errors = await open(page, 'weather=clear&seed=340', '');
  const r = await page.evaluate(async () => {
    const own = (f) => import(performance.getEntriesByType('resource').map((e) => e.name).find((q) => q.includes('/src/' + f))), S = await own('core/shape.js'), { skyU } = await own('world/sky.js'), m = window.__meadow, P = S.HOME, G = S.groveAt;
    m.command('time 11');
    // the edge of a grove with 120 m of open land before it
    let e = null; for (let r = 60; r < 3000 && !e; r += 20) for (let k = 0; k < 40 && !e; k++) { const a = k / 40 * Math.PI * 2, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (S.seaAt(x, z) > 0.01 || G(x, z) < 0.9) continue; for (let q = 0; q < 16; q++) { const b = q / 16 * Math.PI * 2, out = (d) => G(x + Math.sin(b) * d, z + Math.cos(b) * d); if ([90, 110, 130, 150, 170, 190, 210].every((d) => out(d) < 0.02 && S.height(x + Math.sin(b) * d, z + Math.cos(b) * d) > 0.4)) { e = { x, z, b }; break; } } }
    if (!e) return null;
    const at = (d) => [e.x + Math.sin(e.b) * d, e.z + Math.cos(e.b) * d], rows = []; m.travelTo(...at(200), e.x, e.z); for (let i = 0; i < 200; i++) m.tick(1 / 30);
    for (let k = 0; k <= 1270; k++) { const d = 200 - k * 0.15; [m.player.x, m.player.z] = at(d); m.tick(1 / 30); if (k % 10 === 0) { const c = skyU.topColor.value; rows.push([+d.toFixed(1), c.r, c.g, c.b]); } } // (at 4.5 m a second)
    return rows;
  });
  expect(r, 'a grove with open land before it').toBeTruthy();
  const far = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2], a[3] - b[3]), all = Math.max(...r.map((q) => far(q, r[r.length - 1]))); let most = 0, where = 0; for (let i = 6; i < r.length; i++) { const q = far(r[i], r[i - 6]); if (q > most) { most = q; where = r[i][0]; } }
  // (on the way there the country before it may have a sky that changes too: what counts is how far it ever is from the grove's)
  const say = `whole change ${all.toFixed(3)}, most of it within nine metres ${most.toFixed(3)} at ${where} m`; expect(all, 'the grove has a sky of its own: ' + say).toBeGreaterThan(0.05);
  expect(most / all, say).toBeLessThan(0.42);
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
  expect(grown.desert.heather || 0, 'the desert is not a heath').toBeLessThan(grown.desert.shrub / 4); // (the spot lies near the desert's edge: a sixth of it by one throw of the boulders, more than a fifth by another)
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

test('still pools lie in the ground of the swamp: no edge hangs over the grass, nothing grows in the water that does not belong there; and no stone step stands out of the hillside', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#16'), [x, z] = SPOTS.swamp;
  const r = await page.evaluate(async ([x, z]) => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name), mod = (f) => import(urls.find((u) => new URL(u).pathname.endsWith('/src/' + f)) || '/src/' + f);
    const m = window.__meadow, [{ world }, W, P, G, T, F, H] = await Promise.all(['core/state.js', 'world/wilds.js', 'world/pools.js', 'world/grassfield.js', 'world/trailstones.js', 'core/fold.js', 'core/shape.js'].map(mod)), Q = 57.6, out = { small: 0, inWater: [], grass: [] };
    const got = {}; for (const k of ['setMiddleLayer', 'setWildUndergrowth', 'setWildFlowers', 'setPicks']) { const f = world[k]; world[k] = (l) => { got[k] = Array.isArray(l) ? l : Object.entries(l).filter(([n]) => n !== 'reeds').flatMap(([, v]) => v); return f(l); }; }
    m.travelTo(x, z); for (let i = 0; i < 60; i++) m.tick(1 / 30); await new Promise((f) => setTimeout(f, 1500)); world.refreshSmall(); for (let i = 0; i < 90; i++) m.tick(1 / 30);
    const pools = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) pools.push(...W.growBiome(Math.floor(x / Q) + i, Math.floor(z / Q) + j).pools);
    out.pools = pools.length; out.lies = Math.max(...pools.flatMap((p) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const q = p.at(k * 0.785, p.s * 0.9); return Math.abs(q.y - H.heightAt(q.x, q.z)); })));
    out.apart = Math.min(...pools.flatMap((p, i) => pools.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.z - q.z) - 0.72 * p.s))); for (const p of pools) { const g = G.grassLookAt(p.x, p.z); if (g) out.grass.push(g.grass); }
    for (const list of Object.values(got)) for (const it of list) { out.small++; if (P.inPool(pools, it.x, it.z, -0.05)) out.inWater.push([Math.round(it.x), Math.round(it.z)]); }
    const s = F.spotOf(F.placeAt(12.9, 9.3)); H.height(s.x, s.z); const steps = T.trailStones(s.x, s.z, 500).steps; out.steps = steps.length;
    out.stands = Math.max(...steps.flatMap((q) => [1, -1].map((e) => { const d = 1.15 * q.w * e, ax = Math.cos(q.ry), az = -Math.sin(q.ry); return q.y + 0.135 + Math.tan(q.lean) * d - H.heightAt(q.x + ax * d, q.z + az * d); })));
    // (a blade: the front of a step out of the ground at one end and under it at the other)
    out.blade = Math.max(...steps.map((q) => { const c = [-1, 1].map((f) => [-1, 1].map((e) => { const d = 1.1 * q.w * e, ax = Math.cos(q.ry), az = -Math.sin(q.ry), fx = Math.sin(q.ry) * f * q.d / 2, fz = Math.cos(q.ry) * f * q.d / 2; return q.y + 0.17 + Math.tan(q.lean) * d - H.heightAt(q.x + ax * d + fx, q.z + az * d + fz); })), front = c[0][0] + c[0][1] > c[1][0] + c[1][1] ? c[0] : c[1]; return Math.abs(front[0] - front[1]); }));
    return out;
  }, [x, z]);
  expect(r.pools, 'pools about the spot').toBeGreaterThan(3); expect(r.lies, 'their edges by the ground there (m)').toBeLessThan(0.2); expect(r.apart, 'none in another').toBeGreaterThan(0);
  expect(r.small, 'small plants looked at').toBeGreaterThan(100); expect(r.inWater, 'and none stands in the water').toEqual([]); expect(Math.max(...r.grass), 'and hardly any grass').toBeLessThan(50);
  expect(r.steps, 'steps of a trail along a rock').toBeGreaterThan(8); expect(r.stands, 'none stands out of the slope at its end (m)').toBeLessThan(0.36); expect(r.blade, 'and its front stands out by as much all along: no blade (m)').toBeLessThan(0.45);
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
    const cold = window.__spots.ice, snowy = P.fenceSpots(cold[0], cold[1], 1200).filter((q) => q.snow).length; // (there is no lasting snow by a trail about world 1's home: in the north)
    return { fences: f.length, snowy, lamps: l.length, bad, offTrail, again, first: l[0] };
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
  const low = await page.evaluate(async () => { const m = window.__meadow; for (let i = 0; i < 60; i++) m.tick(1 / 30); const u = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/core/render.js')); const { camera } = await import(u); return camera.position.clone().set(m.player.x, m.player.y + 1.0, m.player.z).project(camera).y; });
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
  const meadow = await at(SPOTS.meadow), desert = await at(SPOTS.desert), snow = await at(SPOTS.snow), lush = await at(ALL.fences); // (a trail with fences, for the perches)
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

test('2. sound for every country: the desert\'s whistling wind, surf on the coast, the heath\'s open wind, the ember country\'s rumble, each faded in by its mood and silent elsewhere; steps sound like the ground', async ({ page }) => {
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
  // (a slow swell once blew the heath's wind all over the world: it was added to the bed's own gain, which nobody could see there. So: what comes out of the mixer on a calm meadow at noon, beside what comes with all beds as they are on the heath)
  const loud = async (secs) => page.evaluate(async (secs) => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), { audio } = await import(u.find((q) => q.includes('/src/systems/audio.js'))), an = audio.ctx.createAnalyser(), d = new Float32Array(2048); an.fftSize = 2048; audio.buses.ambience.connect(an);
    const m = window.__meadow; let sum = 0, n = 0, most = 0; for (let i = 0; i < secs * 20; i++) { m.tick(1 / 60); await new Promise((r) => setTimeout(r, 50)); an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; s /= d.length; sum += s; n++; most = Math.max(most, s); }
    audio.buses.ambience.disconnect(an); return { mean: Math.sqrt(sum / n), most: Math.sqrt(most) };
  }, secs);
  const calm = await loud(8); // (on the meadow, where the last of the levels was taken)
  expect(calm.mean, 'a calm meadow is quiet').toBeLessThan(0.06);
  const under = async ([x, z]) => page.evaluate(async ([x, z]) => { const u = performance.getEntriesByType('resource').map((e) => e.name), F = await import(u.find((q) => q.includes('/src/features/foley.js'))); window.__meadow.travelTo(x, z); return F.underfoot(window.__meadow.player.x, window.__meadow.player.z); }, [x, z]);
  expect(await under(SPOTS.desert), 'a step in the desert').toBe('sand');
  expect(['grass', 'path'], 'a step on the meadow').toContain(await under(SPOTS.meadow));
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

test('C. the Ultra tier: soft shade in the creases from the depth buffer, a gentle glow by day and a second shadow map for the middle distance, on Ultra only; the frame still draws without errors', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const set = async (q) => page.evaluate(async (q) => { const u = performance.getEntriesByType('resource').map((e) => e.name), Q = await import(u.find((x) => x.includes('/src/systems/quality.js'))), P = await import(u.find((x) => x.includes('/src/systems/post.js'))), L = await import(u.find((x) => x.includes('/src/world/lights.js'))); Q.setQuality(q); await new Promise((r) => setTimeout(r, 400)); for (let i = 0; i < 5; i++) window.__meadow.tick(1 / 30); return { ao: P.post.ao, glow: P.post.dayGlow, opt: Q.quality.opts.ao, maps: L.sun.shadow.getViewportCount() }; }, q);
  const ultra = await set('ultra'), high = await set('high'), low = await set('low');
  expect(ultra, 'Ultra: soft shade, day glow, and the far shadow map beside the near one').toEqual({ ao: true, glow: 0.28, opt: true, maps: 2 });
  expect(high.ao, 'not on High').toBe(false);
  expect([high.maps, low.maps], 'one shadow map on High and Low').toEqual([1, 1]);
  expect(low.ao, 'nor on Low').toBe(false);
  await set('ultra');
  await page.waitForTimeout(1500);
  expect(errors.filter((e) => /shader|WebGL|feedback/i.test(e)), 'no shader or feedback-loop errors with the soft shade on').toEqual([]);
  expect(errors).toEqual([]);
});

test('U3. the clouds shade the land: on High and Ultra by day, not on Low, by night or under a closed sky, and they drift with the one wind', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow;
    const Q = await at('/src/systems/quality.js'), C = await at('/src/world/cloudshade.js'), S = await at('/src/world/skyclouds.js'), { WIND_DIR } = await at('/src/core/materials.js'), L = await at('/src/world/lights.js');
    const dark = async (tier, hour, cover) => {
      Q.setQuality(tier); m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = hour;
      for (let i = 0; i < 4; i++) { S.cloudU.cCover.value = cover; m.tick(0.001); }
      await new Promise((res) => setTimeout(res, 300)); S.cloudU.cCover.value = cover; m.tick(0.001);
      const n = L.sun.shadow.mapSize.x, e = L.sun.shadow.getFrameExtents(); // (where the square lies in the shadow picture, in shares of the first map)
      return { dark: C.cloudLook.w, x: C.cloudLook.x / n, fits: C.cloudLook.x + C.SIZE <= n * e.x + 0.5 && C.cloudLook.y + C.SIZE <= n * e.y };
    };
    const out = { ultra: await dark('ultra', 12, 0.25), high: await dark('high', 12, 0.25), closed: await dark('high', 12, 1), night: await dark('high', 0, 0.25), low: await dark('low', 12, 0.25) };
    const from = S.cloudU.cOff.value.clone(); m.tick(0.05); const d = from.sub(S.cloudU.cOff.value); // (the clouds go the other way than what is added to the place looked up)
    return { ...out, along: (d.x * WIND_DIR[0] + d.y * WIND_DIR[1]) / d.length(), gone: d.length() };
  });
  expect(r.ultra.dark, 'on Ultra a cloud takes most of the sun').toBeGreaterThan(0.5);
  expect(r.high.dark, 'and on High').toBeGreaterThan(0.5);
  expect([r.ultra.fits, r.high.fits, r.high.x], 'its square lies beside the maps, inside the picture').toEqual([true, true, 1]);
  expect(r.closed.dark, 'none under a closed sky').toBe(0);
  expect(r.night.dark, 'none by night').toBeLessThan(0.02);
  expect(r.low.dark, 'none on Low').toBe(0);
  expect(r.gone, 'the clouds move').toBeGreaterThan(0);
  expect(r.along, 'and with the wind').toBeGreaterThan(0.99);
  expect(errors).toEqual([]);
});

test('U4. light comes through leaves and grass toward the sun, on High and Ultra by how thick a crown is, on Low a little and alike; with the sun behind you the picture hardly changes', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#17.3');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow;
    const Q = await at('/src/systems/quality.js'), P = await at('/src/systems/post.js'), T = await at('/src/systems/time.js'), { leafU } = await at('/src/core/materials.js');
    const small = document.createElement('canvas'); small.width = 160; small.height = 90; const g = small.getContext('2d', { willReadFrequently: true });
    const look = async (tier, turn) => {
      Q.setQuality(tier); m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 17.3; m.tick(0.02);
      const a = Math.atan2(T.sunDir.x, T.sunDir.z) + turn, D = m.spawn; m.travelTo(D.x, D.z, D.x + Math.sin(a) * 50, D.z + Math.cos(a) * 50);
      for (let i = 0; i < 40; i++) m.tick(1 / 60);
      await new Promise((res) => setTimeout(res, 400)); m.tick(0.001);
      const set = leafU.value.clone();
      const strip = (v) => { leafU.value.fromArray(v); P.renderFrame(Q.quality.opts.effects); g.drawImage(m.renderer.domElement, 0, 0, 160, 90); return g.getImageData(0, 10, 160, 20).data; }; // (where the crowns stand)
      const none = strip([0, 0, 0, set.w]).slice(), all = strip(set.toArray()); let glow = 0;
      for (let i = 1; i < all.length; i += 4) if (all[i] > none[i] * 1.15 + 4) glow++;
      return { thick: set.w, glow: glow / (all.length / 4) };
    };
    return { ultra: await look('ultra', 0), behind: await look('ultra', Math.PI), low: await look('low', 0) };
  });
  expect([r.ultra.thick, r.low.thick], 'how thick a crown is, is asked on Ultra, not on Low').toEqual([1, 0]);
  expect(r.ultra.glow, 'toward the low sun the crowns glow, on Ultra').toBeGreaterThan(0.15);
  expect(r.low.glow, 'and on Low').toBeGreaterThan(0.1);
  expect(r.behind.glow, 'with the sun behind you hardly anything changes').toBeLessThan(0.05);
  expect(errors).toEqual([]);
});

test('U5. the woods go on to the horizon: on Ultra to 1200 m, on High to 500, none on Low (there the far ground takes their colour); each card is the tree its square grows, and they stand about you after a journey', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow;
    const Q = await at('/src/systems/quality.js'), F = await at('/src/world/farforest.js'), { groundU } = await at('/src/world/terrain.js'), S = 57.6, out = {};
    const shown = () => F.farForest.filter((g) => g.children && g.children.length).flatMap((g) => g.children).filter((c) => c.visible);
    const grown = (tier) => { Q.setQuality(tier); m.wilds.growBeyond(m.player.x, m.player.z, 20000); return Object.assign(m.wilds.beyond(), { ground: groundU.woods.value.toArray(), shown: shown().length }); };
    out.low = grown('low'); out.high = grown('high'); out.ultra = grown('ultra');
    // one block of cards against the trees of its sixteen squares
    const c = shown().sort((a, b) => b.geometry.instanceCount - a.geometry.instanceCount)[0], g = c.geometry, at0 = g.attributes.aPos.array, bx = Math.floor(g.boundingSphere.center.x / S / 4) * 4, bz = Math.floor(g.boundingSphere.center.z / S / 4) * 4, key = (x, z) => Math.round(x * 50) + ':' + Math.round(z * 50);
    const cards = new Set(); for (let i = 0; i < g.instanceCount; i++) cards.add(key(at0[i * 4], at0[i * 4 + 2]));
    let trees = 0, missing = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (const t of m.wilds.square(bx + i, bz + j)) { trees++; if (!cards.has(key(Math.fround(t.x), Math.fround(t.z)))) missing++; } // (as a card has them, in 32 bits: one tree in a thousand rounded to another fiftieth of a metre)
    out.block = { cards: cards.size, trees, missing };
    // a journey: the old blocks are let go, and the nearest new ones stand at once
    m.travelTo(...window.__spots.far); m.wilds.growBeyond(m.player.x, m.player.z, 0);
    out.after = Object.assign(m.wilds.beyond(), { far: Math.max(...shown().map((s) => Math.hypot(s.geometry.boundingSphere.center.x - m.player.x, s.geometry.boundingSphere.center.z - m.player.z))) });
    out.back = grown('low');
    return out;
  });
  expect([r.ultra.reach, r.high.reach, r.low.reach], 'how far they reach').toEqual([1200, 500, 0]);
  expect([r.ultra.waiting, r.ultra.dropped, r.high.dropped], 'all grown, none left out for want of room').toEqual([0, 0, 0]);
  expect(r.high.trees, 'woods on High').toBeGreaterThan(1500);
  expect(r.ultra.trees, 'and far more on Ultra').toBeGreaterThan(r.high.trees * 2);
  expect([r.low.blocks, r.low.shown, r.back.blocks, r.back.shown], 'none on Low, and none left over when you go down to it').toEqual([0, 0, 0, 0]);
  expect(r.low.ground, 'there the ground takes their colour from where the last trees stand').toEqual([235, 1, 235]);
  expect(r.block.missing, JSON.stringify(r.block)).toBe(0);
  expect(r.block.cards, 'a card for every tree').toBe(r.block.trees);
  expect(r.after.trees, 'woods about you after a journey').toBeGreaterThan(0);
  expect(r.after.far, 'and none where you came from').toBeLessThan(1700);
  expect(errors).toEqual([]);
});

test('the woods from the air: over 55 m up the graphics card sets them out, on High past two kilometres, as thick as the ones you walk in; the ground is told how far, for so far it is their shaded floor; down again it is as before', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const Q = await at('/src/systems/quality.js'), K = await at('/src/world/skywoods.js'), T = await at('/src/world/terrain.js'), { hooks } = await at('/src/core/state.js'), { camera } = await at('/src/core/render.js'), { noSpeed } = await at('/src/world/aloft.js');
    let up = 0; hooks.camera.unshift((dt, target) => { if (!up) return false; const p = m.player, y = Math.max(0, m.geo.height(p.x, p.z)); camera.position.set(p.x, y + up, p.z); target.set(p.x, y, p.z + 200); camera.lookAt(p.x, y, p.z + 200); return true; });
    const look = async (h) => { up = h; noSpeed(9); for (let i = 0; i < 240; i++) { m.tick(1 / 30); if (i % 20 === 0) await new Promise((res) => setTimeout(res, 10)); } return { ...K.skyWoodsView(), ground: T.groundU.woods.value.toArray() }; };
    for (const tier of ['low', 'high']) { Q.setQuality(tier); out[tier] = { foot: await look(0), air: await look(300), down: await look(0) }; }
    return out;
  });
  for (const [tier, far] of [['low', 900], ['high', 2200]]) {
    const q = r[tier], say = tier + ': ' + JSON.stringify(q); expect(q.foot.on, say).toBe(false); expect(q.air.on, say).toBe(true); expect(q.air.ground[2], 'so far trees stand on it, ' + say).toBe(far); expect(q.air.copies, say).toBeGreaterThan(tier === 'low' ? 6000 : 40000);
    expect(q.down.on, say).toBe(false); expect(q.down.ground, 'and down again as before, ' + say).toEqual(q.foot.ground);
  }
  expect(errors).toEqual([]);
});

test('U6. bare rock is a picture made in code, laid larger the further off, on every tier: no gold smear where a dry hill is too steep for grass; far ground goes from one size to the next by degrees, on Low nearly at once', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const Q = await at('/src/systems/quality.js'), P = await at('/src/systems/post.js'), S = await at('/src/core/shape.js'), { camera } = await at('/src/core/render.js'), { groundU } = await at('/src/world/terrain.js');
    // the picture: joins at its edges, grey stone, and its fourth number runs from cleft to ledge
    const N = 512, d = (await at('/src/world/rocktex.js')).rockPixels(), g = (x, y) => d[((y & 511) * N + (x & 511)) * 4 + 1]; let edge = 0, inside = 0, green = 0, low = 255, high = 0;
    for (let k = 0; k < N; k++) { edge += Math.abs(g(511, k) - g(512, k)) + Math.abs(g(k, 511) - g(k, 512)); for (const a of [100, 230, 370]) inside += (Math.abs(g(a, k) - g(a + 1, k)) + Math.abs(g(k, a) - g(k, a + 1))) / 3; }
    for (let i = 0; i < d.length; i += 4) { if (d[i + 1] > Math.max(d[i], d[i + 2]) + 6) green++; low = Math.min(low, d[i + 3]); high = Math.max(high, d[i + 3]); }
    out.picture = { seam: edge / inside, green, low, high };
    // a hill of dry country, from below: how much there is to see on its bare rock
    const ROCK = window.__spots.rock, W = 960, H = 540, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true });
    const look = async (tier) => {
      Q.setQuality(tier); m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 12; m.travelTo(...ROCK); m.camState.dist = 9; m.camState.pitch = 0.1;
      const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000);
      P.renderFrame(Q.quality.opts.effects); ctx.drawImage(m.renderer.domElement, 0, 0, W, H); const px = ctx.getImageData(0, 0, W, H).data, lum = (x, y) => { const k = (y * W + x) * 4; return 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2]; };
      const v = camera.position.clone(), o = camera.position; let seen = 0, detail = 0;
      for (let x = ROCK[2] - 150; x < ROCK[2] + 150; x += 4) for (let z = ROCK[3] - 150; z < ROCK[3] + 150; z += 4) {
        const h = S.height(x, z); if (Math.hypot(S.height(x + 1.5, z) - S.height(x - 1.5, z), S.height(x, z + 1.5) - S.height(x, z - 1.5)) / 3 < 1.3) continue;
        v.set(x, h, z).project(camera); const X = Math.floor((v.x / 2 + 0.5) * W), Y = Math.floor((0.5 - v.y / 2) * H); if (X < 8 || Y < 8 || X > W - 9 || Y > H - 9 || v.z > 1) continue;
        const D = Math.hypot(x - o.x, z - o.z); let clear = true; for (let s = 6; s < D - 8 && clear; s += 4) if (S.height(o.x + (x - o.x) * s / D, o.z + (z - o.z) * s / D) + 1 > o.y + (h - o.y) * s / D) clear = false;
        if (!clear) continue;
        let a = 0, a2 = 0; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const l = lum(X + i, Y + j); a += l; a2 += l * l; }
        a /= 121; seen++; detail += Math.sqrt(Math.max(0, a2 / 121 - a * a)) / a; // (how much light and dark varies over 11 dots, for its brightness)
      }
      return { mix: groundU.mix.value, seen, detail: detail / seen };
    };
    out.ultra = await look('ultra'); out.low = await look('low');
    return out;
  });
  expect(r.picture.seam, 'the picture repeats without a seam').toBeLessThan(1.3);
  expect(r.picture.green, 'no moss in it').toBe(0);
  expect(r.picture.high - r.picture.low, 'ledges and clefts told apart').toBeGreaterThan(120);
  expect([r.ultra.mix, r.low.mix], 'from one size to the next by degrees, on Low nearly at once').toEqual([0.5, 0.12]);
  expect(r.ultra.seen, 'the hill is in view').toBeGreaterThan(50);
  expect(r.ultra.detail, 'crags on it (0.012 before, a gold smear; 0.058 now)').toBeGreaterThan(0.035);
  expect(r.low.detail, 'and on Low').toBeGreaterThan(0.035);
  expect(errors).toEqual([]);
});

test('U7. the water mirrors the sky that is there: its clouds on High and Ultra, two plain colours on Low and Medium; on Ultra its shallows are clear, the bed seen near the shore, not out in the middle, and not through ice', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#11');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const Q = await at('/src/systems/quality.js'), P = await at('/src/systems/post.js'), S = await at('/src/core/shape.js'), { camera, scene } = await at('/src/core/render.js'), { cloudU } = await at('/src/world/skyclouds.js');
    const L = S.HOME, SHORE = L.point(S.DOCK_A + 0.25, 1), W = 960, H = 540, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true });
    const frame = () => { P.renderFrame(Q.quality.opts.effects); ctx.drawImage(m.renderer.domElement, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; };
    // from the shore by the dock, looking out over the lake: spots of it whose bed lies between two depths, no further off than `far`
    const spots = (d0, d1, far) => { const v = camera.position.clone(), list = [];
      for (let a = 0; a < 6.283; a += 0.02) for (let t = 0.1; t <= 0.97; t += 0.02) { const q = L.point(a, t), d = -S.height(q.x, q.z); v.set(q.x, 0.02, q.z); if (d < d0 || d > d1 || Math.hypot(v.x - camera.position.x, v.z - camera.position.z) > far) continue; v.project(camera); const x = Math.floor((v.x / 2 + 0.5) * W), y = Math.floor((0.5 - v.y / 2) * H); if (x > 2 && y > 2 && x < W - 3 && y < H - 3 && v.z < 1) list.push((y * W + x) * 4); }
      return list; };
    const each = (list, p, q) => list.map((k) => (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2])) / 3);
    const mean = (...o) => { const a = each(...o); return a.reduce((s, v) => s + v, 0) / a.length; }, median = (...o) => each(...o).sort((p, q) => p - q)[o[0].length >> 1];
    const look = async (tier) => {
      Q.setQuality(tier); m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 11; m.travelTo(SHORE.x, SHORE.z, L.x, L.z); m.camState.dist = 6; m.camState.pitch = 0.2;
      const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000);
      m.camState.pitch = 0.22; for (let k = 0; k < 90; k++) m.tick(1 / 60); P.renderFrame(Q.quality.opts.effects); // (left alone that long, the camera had begun to rest and drift round: back it comes)
      const water = []; scene.traverse((o) => { if (o.visible && o.material && o.material.fragmentShader && o.material.fragmentShader.includes('mirrorSky')) water.push(o); });
      const D = water[0].material.defines, near = spots(0.2, 0.45, 30), deep = spots(2.4, 9, 40), all = spots(0.2, 9, 26), was = cloudU.cCover.value;
      // under a heavy sky and a bare one: does the water tell?
      cloudU.cCover.value = 0; const bare = frame(); cloudU.cCover.value = 0.75; const heavy = frame(); cloudU.cCover.value = was;
      // with the ground taken away from under it: does the water tell?
      const land = []; scene.traverse((o) => { if (o.isMesh && o.visible && o.renderOrder >= 1 && o.renderOrder < 2) land.push(o); });
      const take = () => { const p = frame(); for (const o of land) o.visible = false; const q = frame(); for (const o of land) o.visible = true; return [p, q]; };
      const [p, q] = tier === 'low' ? [bare, bare] : take(), ice = water.map((o) => o.material.uniforms.uIce), had = ice.map((i) => i.value); for (const i of ice) i.value = 1; const [ip, iq] = tier === 'ultra' ? take() : [bare, bare]; ice.forEach((i, k) => { i.value = had[k]; });
      return { look: [D.MIRROR, D.CLOUDS, D.CLEAR], bed: 'CLEAR_BED' in land[0].material.defines ? 1 : 0, land: land.length, spots: [near.length, deep.length, all.length], clouds: mean(all, bare, heavy), near: median(near, p, q), deep: median(deep, p, q), frozen: median(near, ip, iq) };
    };
    for (const tier of ['ultra', 'high', 'low']) out[tier] = await look(tier);
    Q.setQuality('medium'); { let D = null; scene.traverse((o) => { if (o.material && o.material.fragmentShader && o.material.fragmentShader.includes('mirrorSky')) D = o.material.defines; }); out.medium = { look: [D.MIRROR, D.CLOUDS, D.CLEAR] }; }
    return out;
  });
  const say = JSON.stringify(r);
  expect(r.ultra.look, say).toEqual([1, 2, 1]);
  expect(r.high.look, say).toEqual([1, 2, 0]);
  expect([r.medium.look, r.low.look], 'Low and Medium as they were').toEqual([[0, 0, 0], [0, 0, 0]]);
  expect([r.ultra.bed, r.high.bed, r.low.bed], 'the bed is lit and wet only where it is seen').toEqual([1, 0, 0]);
  expect(Math.min(...r.ultra.spots, r.ultra.land), 'enough of the lake in view').toBeGreaterThan(20);
  expect(Math.min(r.ultra.clouds, r.high.clouds), 'clouds in it (measured: 7 and 6): ' + say).toBeGreaterThan(3);
  expect(r.low.clouds, 'none on Low: ' + say).toBeLessThan(1);
  expect(r.ultra.near, 'the bed shows near the shore (measured: 41): ' + say).toBeGreaterThan(15);
  expect(r.ultra.deep, 'and not out in the middle: ' + say).toBeLessThan(4);
  expect(r.ultra.frozen, 'nor through ice: ' + say).toBeLessThan(3);
  expect(r.high.near, 'on High the water is as thick as it was: ' + say).toBeLessThan(2);
  expect(errors).toEqual([]);
});
// Faults seen on the way and mended (docs/beauty-and-discovery.md, "Mended on the way", M1 to M6)
test('M1. haze on high ground: grass and flowers there keep the colour the ground has, for the haze is told how high the camera is, and does not ask three, which tells only some materials', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow;
    const Q = await at('/src/systems/quality.js'), P = await at('/src/systems/post.js'), { camera, scene } = await at('/src/core/render.js');
    Q.setQuality('high'); m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 10; m.travelTo(...window.__spots.high); m.camState.dist = 6; m.camState.pitch = 0.3;
    const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000);
    const W = 960, H = 540, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true });
    const frame = () => { P.renderFrame(Q.quality.opts.effects); ctx.drawImage(m.renderer.domElement, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; };
    // with the grass and without it: how much colour the dots have that it covers
    const grass = []; scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry.attributes.aCell) grass.push(o); });
    const p = frame(); for (const o of grass) o.visible = false; const q = frame(); for (const o of grass) o.visible = true;
    const sat = (a, k) => { const hi = Math.max(a[k], a[k + 1], a[k + 2]); return hi ? 1 - Math.min(a[k], a[k + 1], a[k + 2]) / hi : 0; };
    let n = 0, blades = 0, ground = 0; for (let k = 0; k < p.length; k += 4) if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 36) { n++; blades += sat(p, k); ground += sat(q, k); }
    return { high: camera.position.y, fields: grass.length, n, blades: blades / n, ground: ground / n };
  });
  const say = JSON.stringify(r);
  expect(r.high, 'high ground: ' + say).toBeGreaterThan(25);
  expect(r.n, 'the grass is in view: ' + say).toBeGreaterThan(3000);
  expect(r.blades, 'and as green as its ground (measured: 0.58 of colour in it against 0.74; 0.21 before, white): ' + say).toBeGreaterThan(r.ground * 0.55);
  expect(errors).toEqual([]);
});

test('M2. the snow line: the season\'s snow where you stand comes and goes with the country you stand in; only snow falling from the sky whitens the ground everywhere, and it melts by degrees', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async ([snow, heath]) => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, { wx } = await at('/src/systems/weather.js'), { wxU } = await at('/src/core/materials.js');
    const run = (s) => { for (let i = 0; i < s * 10; i++) m.tick(0.1); return { cover: wx.cover, fresh: wx.fresh, ground: wxU.fresh.value }; }, out = {};
    m.travelTo(...snow); out.there = run(10);
    m.player.x = heath[0]; m.player.z = heath[1]; out.left = run(12); // (walked out of it, not carried: nothing is settled at once)
    m.travelTo(...heath); wx.snow = 1; const t0 = wx.fresh; for (let i = 0; i < 200; i++) { wx.snow = 1; m.tick(0.1); } out.falling = run(0); out.t0 = t0;
    wx.snow = 0; out.after = run(4); out.melted = run(60);
    return out;
  }, [SPOTS.snow, SPOTS.heath]);
  const say = JSON.stringify(r);
  expect(r.there.cover, 'snow lies where you stand: ' + say).toBeGreaterThan(0.5);
  expect(r.there.ground, 'but no snow fell: the ground beyond the snow line stays green (it turned white as far as you could see): ' + say).toBe(0);
  expect(r.left.cover, 'and none in seconds once you are out of it (it took two minutes): ' + say).toBeLessThan(0.05);
  expect(r.falling.ground, 'falling snow lies on the ground: ' + say).toBeGreaterThan(0.05);
  expect(r.falling.cover, 'and where you stand: ' + say).toBeGreaterThan(0.05);
  expect(r.after.fresh, 'it melts by degrees: ' + say).toBeLessThan(r.falling.fresh);
  expect(r.melted.ground, 'and is gone: ' + say).toBe(0);
  expect(errors).toEqual([]);
});

test('M3. nothing that gives the computer away: no sine hash strews the grass, plates of ice in place of tiles, and every shader of it builds on Ultra and on Low', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, gl = m.renderer.getContext();
    const Q = await at('/src/systems/quality.js'), S = await at('/src/core/shape.js'), { waterU } = await at('/src/world/water.js'), out = {};
    for (const tier of ['ultra', 'low']) {
      Q.setQuality(tier); m.travelTo(...window.__spots.ice); m.camState.dist = 7; m.camState.pitch = 0.2; // (a frozen lake with snow round it)
      const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000);
      const src = m.renderer.info.programs.map((p) => [gl.getShaderSource(p.vertexShader), gl.getShaderSource(p.fragmentShader)]);
      const grass = src.filter(([v]) => v.includes('attribute vec2 aCell') || v.includes('in vec2 aCell')), ice = src.filter(([, f]) => f.includes('uIce') && f.includes('texture2D(tIce'));
      out[tier] = { onIce: S.lakeAt(m.player.x, m.player.z).t(m.player.x, m.player.z) < 1, grass: grass.length, strewn: grass.every(([v]) => /h1 = pick\(cell/.test(v) && !/h1 = gh\(cell/.test(v)), ice: ice.length, cracks: waterU.tIce.value ? waterU.tIce.value.image.width : 0, fine: src.some(([v]) => v.includes('aCell') && v.includes('vSnowy')) };
    }
    return out;
  });
  const say = JSON.stringify(r);
  for (const tier of ['ultra', 'low']) {
    expect(r[tier].grass, 'grass and flowers are drawn: ' + say).toBeGreaterThan(1);
    expect(r[tier].strewn, 'strewn by a hash that does not fall into rows: ' + say).toBe(true);
    expect(r[tier].fine, 'and each tuft has the snow of its own spot: ' + say).toBe(true);
    expect(r[tier].ice, 'the ice is drawn: ' + say).toBeGreaterThan(0);
    expect(r[tier].cracks, 'and lies in plates, their cracks a picture drawn once: ' + say).toBeGreaterThan(500);
  }
  expect(errors).toEqual([]);
});

test('M5. a mountain\'s crest is a line, not a row of teeth: rounded over a few metres where you walk, and as broad as the ground\'s own cells further off, at the same height', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async () => {
    const S = await import(performance.getEntriesByType('resource').map((e) => e.name).find((q) => q.includes('/src/core/shape.js'))), lines = [], out = {};
    // crests that run more or less north, followed a metre at a time from where they begin
    const top = (X, Z, r, step) => { let best = -Infinity, bx = X; for (let q = X - r; q <= X + r; q += step) { const h = S.height(q, Z); if (h > best) { best = h; bx = q; } } return [bx, best]; };
    for (const [x, z] of window.__spots.crests) {
      const [c0, h] = top(x, z, 6, 0.5); let cx = c0; if (Math.min(h - S.height(cx - 14, z), h - S.height(cx + 14, z)) < 9) continue;
      const l = []; for (let j = 0; j < 60; j++) { const [bx, b] = top(cx, z + j, 4, 0.1); if (j && Math.abs(bx - cx) > 3.9) break; cx = bx; l.push([bx, z + j, b]); }
      if (l.length === 60) lines.push(l);
    }
    // how far the ground drawn there stands up and down along them (the crest's own ups and downs taken off), for each size of the ground's cells
    for (const cs of [1.2, 4.8, 9.6]) {
      let s = 0, n = 0, over = 0; for (const l of lines) {
        const rows = []; for (const [x, z, h] of l) { if (Math.abs(z / cs - Math.round(z / cs)) > 0.5 / cs) continue; let g = -Infinity; for (let i = Math.floor(x / cs) - 1; i <= Math.floor(x / cs) + 2; i++) g = Math.max(g, S.height(i * cs, Math.round(z / cs) * cs, cs > 1.2 ? cs : 0)); rows.push(g - h); }
        for (let i = 1; i < rows.length - 1; i++) { s += Math.abs(rows[i] - (rows[i - 1] + rows[i + 1]) / 2); over += rows[i]; n++; }
      }
      out[cs] = { teeth: s / n, over: over / n };
    }
    return { lines: lines.length, ...out };
  });
  const say = JSON.stringify(r);
  expect(r.lines, say).toBeGreaterThan(5);
  expect(r['1.2'].teeth, 'where you walk (0.35 m before): ' + say).toBeLessThan(0.24);
  expect(r['4.8'].teeth, 'a few hundred metres off (1.3 before): ' + say).toBeLessThan(0.8);
  expect(r['9.6'].teeth, 'and beyond (3.2 before): ' + say).toBeLessThan(1.8);
  expect(Math.abs(r['9.6'].over), 'as high from afar as from near: ' + say).toBeLessThan(5);
  expect(errors).toEqual([]);
});

test('the ground of a wall is rock from its foot to its rim, however coarse it is drawn: no green teeth', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  const r = await page.evaluate(async () => {
    const own = (f) => import(performance.getEntriesByType('resource').map((e) => e.name).find((q) => q.includes('/src/' + f))), T = await own('world/tilefill.js'), S = await own('core/shape.js');
    const part = T.tileArrays(true), walls = [], out = {}, N = 48, V = N + 1;
    for (let x = -3000; x < 3000; x += 60) for (let z = -3000; z < 3000; z += 60) { const h = S.height(x, z); if (h > 3 && Math.abs(S.height(x + 5, z) - h) + Math.abs(S.height(x, z + 5) - h) > 9) walls.push([x, z]); }
    for (const lv of [0, 2, 3, 4]) {
      const s = T.tileSize(lv), seen = new Map(); for (const [x, z] of walls) { const k = Math.floor(x / s) + ':' + Math.floor(z / s); seen.set(k, (seen.get(k) || 0) + 1); }
      let steep = 0, green = 0;
      for (const [k] of [...seen].sort((a, b) => b[1] - a[1]).slice(0, 5)) {
        const it = T.fillTile(part, lv, ...k.split(':').map(Number)); while (!it.next().done);
        const p = part.pos, tri = (a, b, c) => { // (a triangle as it is drawn: how steep, and how much rock its poorest corner has)
          if (Math.min(p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1]) < 1) return;
          const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
          if (Math.hypot(uy * vz - uz * vy, ux * vy - uy * vx) / Math.max(1e-6, Math.abs(uz * vx - ux * vz)) < 1.4) return;
          steep++; if (Math.min(part.spl[a * 4 + 3], part.spl[b * 4 + 3], part.spl[c * 4 + 3]) < 0.3) green++;
        };
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * V + i; tri(o, o + 1, o + V); tri(o + 1, o + V + 1, o + V); }
      }
      out[(s / N).toFixed(1)] = { steep, green: green / steep };
    }
    return { walls: walls.length, ...out };
  });
  const say = JSON.stringify(r); expect(r.walls, say).toBeGreaterThan(10);
  for (const cs of ['1.2', '4.8', '9.6', '19.2']) { expect(r[cs].steep, say).toBeGreaterThan(100); expect(r[cs].green, `cells of ${cs} m (3.6 % at 4.8 before, 18 % at 9.6): ` + say).toBeLessThan(0.01); }
  expect(errors).toEqual([]);
});

test('a thaw: snow draws back into patches with an edge, not to a veil over the grass; it lies longest in the hollows, and a tuft has the snow of the ground it stands on', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=winter', '#11');
  const r = await page.evaluate(async () => {
    const url = (re) => performance.getEntriesByType('resource').map((e) => e.name).filter((x) => re.test(x)).pop(), own = (f) => import(url(new RegExp('/src/' + f + '\\.js'))), T0 = await import(url(/\/three(\.module)?\.js/)), THREE = T0.default && T0.default.Scene ? T0.default : T0;
    const { scene } = await own('core/render'), S = await own('core/shape'), Y = await own('core/year'), T = await own('world/tilefill'), m = window.__meadow, gl = m.renderer, N = 256, W = 60, out = {};
    // a spot in world 1's winter where half of the snow has gone, on open ground
    const cold = (x, z) => S.snowCold(S.coldAt(x, z, S.height(x, z) + S.ASPECT * S.northness(x, z, S.height(x, z))), S.moistAt(x, z)), chill = (x, z) => Y.chillNow(cold(x, z), Y.seasonU.value[0], S.yearAt(x, z)); let at = null;
    for (let d = 500; d < 2500 && !at; d += 30) for (let k = 0; k < 24 && !at; k++) { const x = m.player.x + Math.sin(k * 0.2618) * d, z = m.player.z + Math.cos(k * 0.2618) * d; if (S.height(x, z) > 3 && Math.abs(chill(x, z) - 0.53) < 0.01 && [[25, 0], [-25, 0], [0, 25], [0, -25]].every(([a, b]) => S.height(x + a, z + b) > 2 && Math.abs(chill(x + a, z + b) - 0.53) < 0.03)) at = [x, z]; }
    out.at = at.map(Math.round); m.travelTo(...at); const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((q) => setTimeout(q, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 30000);
    // the ground's own shader asked for its snow in place of its colour, from straight above: how much of the land is green, how much white, and how much neither
    const tiles = [], hid = []; scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible) (o.geometry && o.geometry.attributes.clime ? tiles : hid).push(o); });
    const mat = tiles[0].material, M = mat.clone(), sky = scene.background, was = gl.getRenderTarget(), to = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), y = S.height(...at), cam = new THREE.OrthographicCamera(-W / 2, W / 2, W / 2, -W / 2, 1, 400);
    M.onBeforeCompile = (sh, g) => { mat.onBeforeCompile.call(M, sh, g); const f = sh.fragmentShader, i = f.lastIndexOf('}'); sh.fragmentShader = f.slice(0, i) + ' gl_FragColor = vec4(gSnowAmt, gSnowAmt, gSnowAmt, 1.0); }'; }; M.customProgramCacheKey = () => 'amount-' + mat.customProgramCacheKey();
    cam.position.set(at[0], y + 150, at[1]); cam.up.set(0, 0, -1); cam.lookAt(at[0], y, at[1]); cam.updateMatrixWorld();
    const seen = () => { for (const o of hid) o.visible = false; for (const t of tiles) t.material = M; scene.background = null; gl.setRenderTarget(to); gl.setClearColor(0xff0000, 1); gl.clear(); gl.render(scene, cam); gl.readRenderTargetPixels(to, 0, 0, N, N, px); gl.setRenderTarget(was); for (const o of hid) o.visible = true; for (const t of tiles) t.material = mat; scene.background = sky; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] - px[i + 1] < 60) n++; return n / N / N; };
    for (let k = 0; k < 400 && seen() < 0.9; k++) await new Promise((q) => setTimeout(q, 50)); // (what is new to the game is left out of the picture until its shader is ready: core/ahead.js)
    let green = 0, white = 0; for (let i = 0; i < px.length; i += 4) { if (px[i + 1] < 20) green++; else if (px[i + 1] > 150) white++; } out.green = green / N / N; out.white = white / N / N; out.veil = 1 - out.green - out.white; to.dispose(); M.dispose();
    // the cold laid on the ground's corners: in the hollows against on the swells
    const part = T.tileArrays(true), lv = 1, s = T.tileSize(lv), V = Math.round(Math.sqrt(part.h.length)), cs = s / (V - 1), sum = [0, 0], n = [0, 0], ix = Math.floor(at[0] / s), iz = Math.floor(at[1] / s); { const it = T.fillTile(part, lv, ix, iz); while (!it.next().done); }
    for (let j = 1; j < V - 1; j++) for (let i = 1; i < V - 1; i++) { const k = j * V + i, h = part.h, bend = ((h[k - 1] + h[k + 1] + h[k - V] + h[k + V]) / 4 - h[k]) * 4 / (cs * cs); if (Math.abs(bend) < 0.015 || h[k] < 1) continue; const q = bend > 0 ? 0 : 1; sum[q] += part.clm[k * 3] - cold((ix + i / (V - 1)) * s, (iz + j / (V - 1)) * s); n[q]++; }
    out.hollows = n[0]; out.swells = n[1]; out.colder = sum[0] / n[0] - sum[1] / n[1];
    // and one noise for both: a tuft stands in the same drift as its ground
    const g = gl.getContext(), src = gl.info.programs.map((p) => [g.getShaderSource(p.vertexShader), g.getShaderSource(p.fragmentShader)]), has = (t) => !!Y.NOISE_GLSL && t.replace(/\s+/g, ' ').includes(Y.NOISE_GLSL.trim().replace(/\s+/g, ' ')); out.ground = src.filter(([, f]) => f.includes('gSnowAmt')).every(([, f]) => has(f)); out.tufts = src.filter(([v]) => v.includes('vSnowy')).every(([v]) => has(v)); return out;
  }), say = JSON.stringify(r);
  expect(r.white, 'there is snow: ' + say).toBeGreaterThan(0.12); expect(r.green, 'and bare grass: ' + say).toBeGreaterThan(0.12); expect(r.veil, 'and little that is neither (four tenths of it was): ' + say).toBeLessThan(0.2);
  expect(Math.min(r.hollows, r.swells), 'hollows and swells to compare: ' + say).toBeGreaterThan(50); expect(r.colder, 'the hollows hold their snow longer: ' + say).toBeGreaterThan(0.02);
  expect(r.ground && r.tufts, 'ground and grass reckon by one noise: ' + say).toBe(true); expect(errors).toEqual([]);
});

test('M6. snow by place: every tree, stone and roof wears the snow of the country it stands in, not of the spot where you stand, and a map that follows you says so, the same whichever way you came', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async ([snow, heath]) => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, gl = m.renderer.getContext();
    const M = await at('/src/world/snowmap.js'), { wx } = await at('/src/systems/weather.js'), S = await at('/src/core/shape.js'), out = {};
    const grid = (x, z) => { const l = []; for (let j = -36; j <= 36; j += 3) for (let i = -36; i <= 36; i += 3) l.push(M.snowMapAt(x + i * 32, z + j * 32)); return l; };
    // on the snow line, a green slope: snow on one side of you, none on the other, at one and the same time
    const [X, Z] = window.__spots.snowline; m.travelTo(...window.__spots.snowline); out.known = grid(X, Z).filter((v) => !Number.isNaN(v)).length; M.updateSnowMap(X, Z, 1e6); const l = grid(X, Z); out.white = l.filter((v) => v > 0.5).length; out.bare = l.filter((v) => v === 0).length;
    // walked there and come back, a strip at a time: the same map as one made whole
    for (const [dx, dz] of [[70, 0], [70, 70], [200, -40], [90, -300], [-40, -20], [0, 0]]) M.updateSnowMap(X + dx, Z + dz, 1e6);
    out.same = grid(X, Z).every((v, i) => v === l[i]);
    m.travelTo(...snow); for (let i = 0; i < 5; i++) m.tick(1 / 60); out.there = M.snowMapAt(m.player.x, m.player.z);
    m.travelTo(...heath); out.heath = M.snowMapAt(m.player.x, m.player.z);
    // every material the weather touches has the snow of its place, or its own way of knowing it (the ground, the grass)
    const src = m.renderer.info.programs.map((p) => [gl.getShaderSource(p.vertexShader), gl.getShaderSource(p.fragmentShader)]).filter(([, f]) => f.includes('uWet'));
    out.weathered = src.length; out.know = src.filter(([v, f]) => /#define SNOW_AMOUNT/.test(f) && (f.includes('#define SNOW_AMOUNT vSnowOn') ? v.includes('vSnowOn = max(uSnowFell') : true)).length; out.byPlace = src.filter(([, f]) => f.includes('#define SNOW_AMOUNT vSnowOn')).length;
    out.cover = wx.cover; out.high = S.height(m.player.x, m.player.z);
    return out;
  }, [SPOTS.snow, SPOTS.heath]);
  const say = JSON.stringify(r);
  expect(r.white, 'on the snow line there is snow in sight: ' + say).toBeGreaterThan(20);
  expect(r.bare, 'and land without any: ' + say).toBeGreaterThan(20);
  expect(r.same, 'the map does not depend on the way you came: ' + say).toBe(true);
  expect(r.there, 'white in the snow country: ' + say).toBeGreaterThan(0.5);
  expect(r.heath, 'none on the heath: ' + say).toBe(0);
  expect(r.weathered, say).toBeGreaterThan(5);
  expect(r.know, 'no material is left with the snow of where you stand: ' + say).toBe(r.weathered);
  expect(r.byPlace, 'and most read the map: ' + say).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

// Fill the world (docs/beauty-and-discovery.md, F2 to F4)
test('F2. each country its own green, and whole fields of one flower: deep in lush land, pale on the plains, dull in the swamp; the fields the same for the same seed, none by the front door, in colour on the ground as far as you see and flower by flower near you, on Low too', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const F = await at('/src/core/fields.js'), S = await at('/src/core/shape.js'), G = await at('/src/world/grassfield.js'), Q = await at('/src/systems/quality.js'), { groundU } = await at('/src/world/terrain.js'), { scene, camera } = await at('/src/core/render.js'), H = S.HOME;
    // the greens, for a spot wholly of one country
    const light = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], of = (...k) => F.countryTint([1, 1, 1], ...k);
    out.green = { none: of(0, 0, 0, 0), lush: light(of(1, 0, 0, 0)), plains: light(of(0, 1, 0, 0)), swamp: light(of(0, 0, 0, 1)) };
    // the fields round home: how much of the land, how many kinds, and that they lie where they should
    let n = 0, inField = 0, near = 0, wet = 0, best = null; const kinds = new Set(), seen = [];
    for (let x = H.x - 1200; x <= H.x + 1200; x += 60) for (let z = H.z - 1200; z <= H.z + 1200; z += 60) {
      const h = S.height(x, z); if (h < 0.6) continue; n++;
      const f = F.fieldAt(x, z), a = f.amount, k = f.kind; seen.push([x, z, a, a > 0 ? k : 0]); if (a < 0.5) continue;
      inField++; kinds.add(k); const d = Math.hypot(x - H.x, z - H.z); if (d < 150) near++; if (S.lakeT(x, z) < 1) wet++;
      if (a > 0.99 && F.FIELDS[k][0] === 'poppies' && (!best || d < best[3])) best = [x, z, h, d];
    }
    Object.assign(out, { n, share: inField / n, kinds: kinds.size, near, wet, best, same: seen.every(([x, z, a, k]) => { const f = F.fieldAt(x, z); return f.amount === a && (a === 0 || f.kind === k); }) });
    const W = 240, c = document.createElement('canvas'); c.width = c.height = W; const ctx = c.getContext('2d', { willReadFrequently: true }), cam = camera.clone(); cam.aspect = 1; cam.fov = 14; cam.near = 1; cam.far = 400; cam.updateProjectionMatrix();
    const shot = (up, fov = 14) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(best[0], best[2] + up, best[1] + up * 0.3); cam.lookAt(best[0], best[2], best[1]); cam.updateMatrixWorld(); m.renderer.setRenderTarget(null); m.renderer.render(scene, cam); ctx.drawImage(m.renderer.domElement, 0, 0, W, W); return ctx.getImageData(0, 0, W, W).data; };
    const mean = (p, q) => { let n = 0, r = 0, g = 0; for (let k = 0; k < p.length; k += 4) if (!q || Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 60) { n++; r += p[k]; g += p[k + 1]; } return { share: n / (W * W), red: n ? (r - g) / n : 0 }; };
    const reds = (p) => { let n = 0; for (let k = 0; k < p.length; k += 4) if (p[k] - p[k + 1] > 20) n++; return n / (W * W); };
    for (const tier of ['low', 'high']) {
      const o = out[tier] = {}, go = async (dx) => { m.travelTo(best[0] + dx, best[1], best[0], best[1]); m.camState.dist = 6; m.camState.pitch = 0.5; const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000); };
      Q.setQuality(tier); m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 10;
      // from 110 m off and 140 m up: the ground alone shows it, in swathes some 20 m wide (the share of it more red than green; and without the flowers' bloom, as the grass has it)
      await go(110); o.far = reds(shot(140, 40)); const was = groundU.bloom.value; groundU.bloom.value = 0; o.bare = reds(shot(140, 40)); groundU.bloom.value = was;
      // standing in it: the grass knows the field, and its flowers stand in it one by one, all of one colour
      await go(0); o.look = G.grassLookAt(best[0], best[1]);
      const full = shot(16), plants = []; scene.traverse((q) => { if (q.isMesh && q.visible && q.geometry.attributes.aCell && q.material.customProgramCacheKey().startsWith('meadowplant-')) plants.push(q); });
      for (const q of plants) q.visible = false; const none = shot(16); for (const q of plants) q.visible = true; o.flowers = mean(full, none);
    }
    return out;
  });
  const say = JSON.stringify(r);
  expect(r.green.none, 'the mild meadow keeps its green: ' + say).toEqual([1, 1, 1]);
  expect(r.green.lush, 'lush land is deeper: ' + say).toBeLessThan(0.9);
  expect(r.green.swamp, 'the swamp dull: ' + say).toBeLessThan(0.75);
  expect(r.green.plains, 'the plains pale: ' + say).toBeGreaterThan(1.05);
  expect(r.share, 'fields lie about the land, and leave most of it grass: ' + say).toBeGreaterThan(0.03);
  expect(r.share, say).toBeLessThan(0.3);
  expect(r.kinds, 'of many kinds: ' + say).toBeGreaterThan(4);
  expect([r.near, r.wet, r.same], 'none by the front door, none in a lake, and the same however often you ask: ' + say).toEqual([0, 0, true]);
  for (const tier of ['low', 'high']) {
    const o = r[tier];
    expect(o.far - o.bare, `${tier}: a field of poppies is red from afar, in swathes: ` + say).toBeGreaterThan(0.03);
    expect([o.look.amount, o.look.kind], `${tier}: the grass knows what stands in it: ` + say).toEqual([1, 0]);
    expect(o.flowers.share, `${tier}: flowers stand in it one by one: ` + say).toBeGreaterThan(0.01);
    expect(o.flowers.red, `${tier}: all red: ` + say).toBeGreaterThan(20);
  }
  expect(errors).toEqual([]);
});

test('F4. stands of turned trees: gold, amber, crimson or copper all year, on hilltops where a wood can stand; three of them on the skyline from the front door where it would be green; the ground takes their colour from afar, and their leaves fall', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, W = m.wilds, SQ = 57.6, out = {};
    const S = await at('/src/core/shape.js'), F = await at('/src/core/fields.js'), P = await at('/src/world/cherrypetals.js'), X = S.SPAWN.x, Z = S.SPAWN.z, eye = S.height(X, Z) + 3.2;
    const treesIn = (c) => { const l = []; for (let i = Math.floor((c.x - c.r * 1.4) / SQ); i * SQ < c.x + c.r * 1.4; i++) for (let j = Math.floor((c.z - c.r * 1.4) / SQ); j * SQ < c.z + c.r * 1.4; j++) for (const t of W.square(i, j)) { const q = F.turnedAt(t.x, t.z); if (q.k > 0.8) l.push(t); } return l; };
    // the three of home: apart from each other, each with trees enough, and one tree in three or more seen from the door over the land between
    out.home = F.homeStands().map((c) => {
      const l = treesIn(c), seen = l.filter((t) => { const d = Math.hypot(t.x - X, t.z - Z), up = (t.y + t.top * 0.8 - eye) / d; for (let r = 20; r < d - 6; r += 6) if ((S.height(X + (t.x - X) * r / d, Z + (t.z - Z) * r / d) - eye) / r > up) return false; return true; });
      return { deg: Math.round(c.k * 15), far: Math.round(Math.hypot(c.x - X, c.z - Z)), trees: l.length, seen: seen.length, turned: l.filter((t) => t.sheds && t.keep).length, pines: l.filter((t) => t.type === 'pine').length };
    });
    // and the land over: how much of it lies in one, all where a wood can stand
    let n = 0, k = 0; const kinds = new Set();
    for (let x = X - 1500; x < X + 1500; x += 25) for (let z = Z - 1500; z < Z + 1500; z += 25) { n++; const q = F.turnedAt(x, z); if (q.k < 0.5) continue; k++; kinds.add(q.kind); }
    Object.assign(out, { share: k / n, kinds: kinds.size });
    // go to one: its trees are drawn in their own colours, and shed their leaves
    const c = F.homeStands()[0]; m.travelTo(c.x, c.z); for (let i = 0; i < 30; i++) m.tick(1 / 60);
    const near = m.trees().filter((t) => t.sheds); out.shown = near.length; out.colours = new Set(near.map((t) => t.shown.getHexString())).size; out.same = near.every((t) => t.shown.equals(t.color)); out.shed = P.cherryPetalStats();
    return out;
  });
  const say = JSON.stringify(r);
  expect(r.home.length, 'home has its stands: ' + say).toBeGreaterThan(1);
  for (const h of r.home) { expect(h.trees, 'trees enough in each: ' + say).toBeGreaterThan(9); expect(h.seen, 'to be seen from the front door: ' + say).toBeGreaterThan(h.trees / 3); expect([h.turned, h.pines], 'all of the stand\'s own kind: ' + say).toEqual([h.trees, 0]); }
  expect(r.share, 'an accent, not a season: ' + say).toBeGreaterThan(0.008); expect(r.share, say).toBeLessThan(0.08);
  expect(r.kinds, say).toBeGreaterThan(2);
  expect([r.shown > 5, r.colours > 1, r.same, r.shed.shedding > 0], 'drawn in their own colours, shedding: ' + say).toEqual([true, true, true, true]);
  expect(errors).toEqual([]);
});

test('F5. small things to come upon: in most cells of the country one thing that suits it, the same for the same seed, beside a trail where there is one, clear of the water, the paths, the trees and the boulders; the grass trodden down round it, and a simpler shape on Low', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async (SPOTS) => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const S = await at('/src/core/shape.js'), C = await at('/src/world/curios.js'), G = await at('/src/world/grassfield.js'), Q = await at('/src/systems/quality.js'), W = m.wilds, SQ = 57.6, H = S.HOME, things = [], bad = [];
    let cells = 0, byTrail = 0;
    for (let ix = Math.floor((H.x - 460) / SQ); ix * SQ < H.x + 460; ix++) for (let iz = Math.floor((H.z - 460) / SQ); iz * SQ < H.z + 460; iz++) {
      if (!C.curioSquare(ix, iz)) { if (W.curio(ix, iz)) bad.push('two in a cell'); continue; }
      cells++; const c = W.curio(ix, iz); if (!c) continue;
      things.push(c); if (S.trailDist(c.x, c.z) < 24) byTrail++;
      const trees = W.square(ix, iz), rocks = W.rocks(ix, iz);
      const why = S.lakeT(c.x, c.z) < 1.04 ? 'in a lake' : S.trailDist(c.x, c.z) < 3.4 + C.CURIOS[c.kind].r ? 'on a path' : trees.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < c.r) ? 'in a tree' : rocks.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < C.CURIOS[c.kind].r) ? 'on a boulder' : S.siteAt(c.x, c.z, -1) ? 'in a building' : Math.hypot(c.x - S.SPAWN.x, c.z - S.SPAWN.z) < 45 ? 'at the front door' : '';
      if (why) bad.push(c.kind + ' ' + why);
    }
    Object.assign(out, { cells, share: things.length / cells, kinds: new Set(things.map((c) => c.kind)).size, bad, byTrail });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b); out.same = things.slice(0, 6).every((c) => same(c, W.curio(Math.floor(c.x / SQ), Math.floor(c.z / SQ))));
    // what other countries have suits them: what stands on ground that is all desert, and on the swamp's (the one nearest home is a small one)
    out.far = { desert: [], swamp: [] };
    for (const id in out.far) { const [px, pz] = SPOTS[id]; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const q = W.curio(Math.floor(px / SQ) + i, Math.floor(pz / SQ) + j); if (q && m.biomes(q.x, q.z)[id] > (id === 'desert' ? 0.9 : 0.3)) out.far[id].push(q.kind); } }
    out.athome = things.filter((c) => c.kind === 'jars' || c.kind === 'ribs' || c.kind === 'planks').length;
    // go to one: it stands there, in your way, on grass trodden down about it
    const q = things.filter((c) => c.blocks.length && c.r < 2.5 && S.snowOf(S.coldAt(c.x, c.z, S.height(c.x, c.z))) < 0.1 && Math.hypot(c.x - H.x, c.z - H.z) > 80).sort((a, b) => Math.hypot(a.x - H.x, a.z - H.z) - Math.hypot(b.x - H.x, b.z - H.z))[0];
    const go = async (x, z) => { m.travelTo(x, z); const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000); for (let i = 0; i < 90; i++) m.tick(1 / 60); }; // (until the camera has come after you as well)
    await go(q.x + q.r + 5, q.z);
    const v = W.curios(), ring = Array.from({ length: 12 }, (_, k) => G.grassLookAt(q.x + Math.cos(k * 0.5236) * (q.r + 5), q.z + Math.sin(k * 0.5236) * (q.r + 5))).filter(Boolean).map((g) => g.grass);
    out.here = { kind: q.kind, there: v.things.some((t) => t.x === q.x && t.z === q.z), drawn: v.drawn.includes(q.kind), solid: m.blockedAt(q.blocks[0].x, q.blocks[0].z), trodden: G.grassLookAt(q.x, q.z).grass, about: Math.max(...ring), dropped: W.stats().dropped };
    // and away: nothing of it is left in the way; and back: just the same stands about it, nothing twice and nothing missing
    const { obstacles } = await at('/src/core/state.js'), { camera } = await at('/src/core/render.js'); // (the wilds grow round the camera, two squares a drawn frame, and here few are drawn: let them finish)
    const about = () => (W.settle(camera.position.x, camera.position.z), obstacles).filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < 60).map((o) => o.x.toFixed(2) + ',' + o.z.toFixed(2)).sort(), was = about();
    await go(q.x + 700, q.z); out.gone = !m.blockedAt(q.blocks[0].x, q.blocks[0].z); await go(q.x + q.r + 5, q.z); const now = about(); out.back = { was: was.length, now: now.length, same: was.join(' ') === now.join(' ') };
    out.tris = C.CURIO_KINDS.map((k) => [k, C.curioTris(k, false), C.curioTris(k, true)]);
    Q.setQuality('low'); m.tick(1 / 60); out.low = W.curios().low;
    return out;
  }, SPOTS);
  const say = JSON.stringify(r);
  expect(r.share, 'most cells of the country have one, and not every one: ' + say).toBeGreaterThan(0.35);
  expect(r.share, say).toBeLessThan(1); // (nearly every one in the gentle valley where world 1 begins; on its heath four in ten)
  expect(r.kinds, 'of many kinds: ' + say).toBeGreaterThan(8);
  expect(r.byTrail, 'some of them beside a trail: ' + say).toBeGreaterThan(3);
  expect([r.bad, r.same], 'each on ground of its own, and the same however often you ask: ' + say).toEqual([[], true]);
  expect(r.far.desert.length, 'the desert has its things: ' + say).toBeGreaterThan(8);
  expect(r.far.desert.filter((k) => !['jars', 'ribs', 'camp', 'well', 'stack', 'flags', 'basalt'].includes(k)), 'and none that belong elsewhere: ' + say).toEqual([]); // (basalt: this one runs up a volcano's side)
  expect(r.far.swamp, 'a plank walk through the swamp: ' + say).toContain('planks');
  expect(r.athome, 'neither jars and bones nor plank walks about home: ' + say).toBe(0);
  expect([r.here.there, r.here.drawn, r.here.solid, r.here.dropped, r.gone], 'it stands there, is drawn and solid, and is gone when you are: ' + say).toEqual([true, true, true, 0, true]);
  expect(r.here.trodden, 'the grass is trodden down where it stands: ' + say).toBeLessThan(0.12);
  expect(r.here.about, 'and grows beside it: ' + say).toBeGreaterThan(0.5);
  expect([r.back.was > 5, r.back.same], 'the way is as it was when you come back: ' + say).toEqual([true, true]);
  for (const [k, full, low] of r.tris) { expect(full, `${k}: ${full} triangles`).toBeLessThan(2400); expect(low, `${k} on Low: ${low} of ${full}`).toBeLessThan(Math.min(660, full * 0.7)); }
  expect(r.low, 'Low draws the simpler shapes: ' + say).toBe(true);
  expect(errors).toEqual([]);
});

// The air and the sky (docs/beauty-and-discovery.md, ideas: "Light through the trees", "Clouds by region")
test('N2. light falls through the woods in shafts: under the pines by day and by moonlight, further on High than on Low; none on the open heath, none under a closed sky or in the rain', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#10');
  const r = await page.evaluate(async (SPOTS) => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const Q = await at('/src/systems/quality.js'), { scene, camera } = await at('/src/core/render.js'), T = await at('/src/systems/time.js'), { wx } = await at('/src/systems/weather.js');
    const W = 320, H = 180, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true });
    const shot = (k) => { m.sunShafts(k); m.tick(0); m.renderer.shadowMap.needsUpdate = true; m.renderer.setRenderTarget(null); m.renderer.render(scene, camera); ctx.drawImage(m.renderer.domElement, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; };
    // the same picture with them and without: how much of it is brighter for them, how much darker
    const added = () => { shot(1); const a = shot(1), view = m.sunShafts(), b = shot(0); let up = 0, down = 0; for (let k = 0; k < a.length; k += 4) { const d = a[k] + a[k + 1] + a[k + 2] - b[k] - b[k + 1] - b[k + 2]; if (d > 15) up++; else if (d < -15) down++; } shot(1); return { up: up / (W * H), down: down / (W * H), shown: view.shown, places: view.places }; };
    const go = async ([x, z], hour) => {
      m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = hour; m.travelTo(x, z, x, z - 5); for (let i = 0; i < 20; i++) m.tick(1 / 60);
      const a = Math.atan2(T.lightDir.x, T.lightDir.z) + 1.3; m.travelTo(x, z, x + Math.sin(a) * 9, z + Math.cos(a) * 9); m.camState.dist = 6; m.camState.pitch = 0.1;
      const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000);
      m.wilds.growBeyond(x, z, 4000); for (let i = 0; i < 150; i++) m.tick(1 / 60);
    };
    // (how much light comes down hangs on how the trees stand just there, ten times as much in one wood as in the next: by day four woods together, then on in the one with the most of it)
    let PINES = null, most = -1; const day = []; Q.setQuality('high');
    for (const w of window.__spots.pines) { await go(w, 10); const a = added(); day.push(a); if (a.up > most) { most = a.up; PINES = w; } }
    out.high = { ...day[0], up: day.reduce((s, a) => s + a.up, 0) / day.length, down: Math.max(...day.map((a) => a.down)), each: day.map((a) => a.up) };
    await go(PINES, 10); wx.cloud = 1; wx.rain = 1; out.rain = added(); wx.cloud = wx.rain = 0;
    Q.setQuality('low'); for (let i = 0; i < 10; i++) m.tick(1 / 60); out.low = added();
    for (const w of window.__spots.pines) { await go(w, 22.5); out.moon = added(); if (out.moon.up > 0.01) break; } // (by the moon, the first where it does)
    await go(SPOTS.heath, 10); out.open = added();
    return out;
  }, SPOTS);
  const say = JSON.stringify(r);
  expect(r.high.up, 'on High the air is lit in many places: ' + say).toBeGreaterThan(0.02);
  expect(r.low.up, 'on Low too: ' + say).toBeGreaterThan(0.01);
  expect(r.moon.up, 'and by moonlight: ' + say).toBeGreaterThan(0.005);
  for (const k of ['high', 'low', 'moon']) expect(r[k].down, `${k}: they only ever add light: ` + say).toBeLessThan(0.002);
  expect(r.low.places, 'fewer places are tried on Low: ' + say).toBeLessThan(r.high.places / 2);
  expect(r.open.up, 'the open heath has none: ' + say).toBeLessThan(0.002);
  expect([r.rain.shown, r.rain.up], 'nor has the wood in the rain: ' + say).toEqual([false, 0]);
  expect(errors).toEqual([]);
});
test('C1. each country has its own clouds: a low lid over the heath, a few high streaks over the desert, towers over the plains, lenses over the snow, small ones off the coast; they do not jump at a border, a storm makes them alike, and by night the lids open', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async (SPOTS) => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const K = await at('/src/world/skyclouds.js'), Q = await at('/src/systems/quality.js'), { scene, camera } = await at('/src/core/render.js'), T = await at('/src/systems/time.js'), U = K.cloudU, M = U.cMap.value, WHERE = { ...SPOTS, plains: window.__spots.plains, coast: window.__spots.coast };
    const now = () => ({ cover: U.cCover.value, low: U.cKind.value.x, high: U.cKind.value.y, fray: U.cKind.value.z, size: 1 / Math.sqrt(M.x * M.w - M.y * M.z), belly: U.cShade.value.r / Math.max(U.cShade.value.b, 0.01) });
    m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 12;
    for (const id in WHERE) { m.travelTo(...WHERE[id]); for (let i = 0; i < 90; i++) m.tick(1 / 30); out[id] = now(); }
    m.travelTo(...WHERE.heath); m.timeCtl.hour = m.timeCtl.target = 0; for (let i = 0; i < 1500; i++) m.tick(1 / 20); out.night = now();
    // from one kind to another, in still air: the piece of the pattern overhead stays overhead
    const cam = { x: 2500, y: 20, z: -1800 }, over = () => [M.x * cam.x + M.y * cam.z + U.cOff.value.x, M.z * cam.x + M.w * cam.z + U.cOff.value.y], go = (dt, kind, jump) => K.updateSkyClouds(dt, cam, -4 / 14, 0.18, T.cur.cloud, T.cur.top, T.cur.horizon, kind, jump);
    go(0.1, [0, 1100, 2400, 0.4, 1, 1, 1], true); const from = over(); for (let i = 0; i < 40; i++) go(1, [0.5, 800, 1450, 0.5, 0.6, 1.5, 0.7]); const to = over();
    out.border = { moved: Math.hypot(to[0] - from[0], to[1] - from[1]), size: now().size };
    // both ways of drawing them build, in the sky, in the lakes and in the shade on the land
    for (const tier of ['low', 'high']) { Q.setQuality(tier); m.travelTo(m.spawn.x, m.spawn.z, m.home.x, m.home.z); for (let i = 0; i < 5; i++) m.tick(1 / 60); m.renderer.shadowMap.needsUpdate = true; m.renderer.render(scene, camera); }
    return out;
  }, SPOTS);
  const say = JSON.stringify(r);
  expect(r.heath.low, 'low over the heath: ' + say).toBeLessThan(950);
  expect(r.heath.cover, 'and most of the sky: ' + say).toBeGreaterThan(r.meadow.cover + 0.25);
  expect(r.night.cover, 'but open by night: ' + say).toBeLessThan(r.heath.cover - 0.2);
  expect(r.desert.low, 'high over the desert: ' + say).toBeGreaterThan(1500);
  expect(r.desert.cover, 'and few: ' + say).toBeLessThan(r.meadow.cover - 0.05);
  expect(r.plains.high, 'they tower over the plains: ' + say).toBeGreaterThan(2400);
  expect(r.snow.fray, 'smooth over the snow: ' + say).toBeLessThan(0.15);
  expect(r.coast.size, 'small off the coast: ' + say).toBeLessThan(0.75);
  expect(r.border.size, 'at a border they do change: ' + say).toBeLessThan(0.85);
  expect(r.border.moved, 'but those overhead stay there: ' + say).toBeLessThan(5);
  expect(errors).toEqual([]);
});
test('N1. the sea: waves break along its shore on every level, and by night they glow blue on some coasts, the same ones each time; not by day, not on the other coasts, not in a lake', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const A = await at('/src/world/water.js'), Q = await at('/src/systems/quality.js'), S = await at('/src/core/shape.js'), { scene, camera } = await at('/src/core/render.js');
    // how much of the land's shores, 10 km about home
    let shore = 0, lit = 0; const twice = []; for (let x = -10000; x <= 10000; x += 200) for (let z = -10000; z <= 10000; z += 200) { const s = S.seaAt(x, z); if (s < 0.05 || s > 0.6) continue; shore++; const g = A.glowCoast(x, z); if (g > 0.5) lit++; if (shore % 50 === 0) twice.push(g === A.glowCoast(x, z)); }
    out.shore = shore; out.share = lit / shore; out.same = twice.every(Boolean);
    const W = 480, H = 270, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true });
    const shot = () => { m.renderer.setRenderTarget(null); m.renderer.render(scene, camera); ctx.drawImage(m.renderer.domElement, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; };
    // how much of the picture is brighter in `a` than in `b` by more than a little, and whether that light is blue
    const more = (a, b) => { let n = 0, red = 0, blue = 0; for (let k = 0; k < a.length; k += 4) { const d = [a[k] - b[k], a[k + 1] - b[k + 1], a[k + 2] - b[k + 2]]; if (d[0] + d[1] + d[2] > 36) { n++; red += d[0]; blue += d[2]; } } return { n: n / (W * H), red: n ? red / n : 0, blue: n ? blue / n : 0 }; };
    const go = async ([x, z, fx, fz], hour) => {
      m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = hour; m.travelTo(x, z, fx, fz); m.camState.dist = 7; m.camState.pitch = 0.2;
      const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1500) && performance.now() - t0 < 20000);
      for (let i = 0; i < 90; i++) m.tick(1 / 60);
      return A.waterU.uGlow.value;
    };
    const BEACH = window.__spots.beach, OTHER = window.__spots.darkBeach;
    const look = () => { const g = A.waterU.uGlow.value; shot(); const a = shot(); A.waterU.uGlow.value = 0; const b = shot(); A.waterU.uGlow.value = g; return more(a, b); };
    // (the breakers: the same picture with them and without)
    // (a shader that changes is built beside the page, and the water wears the old one until it is there: core/ahead.js)
    const worn = async () => { const t0 = performance.now(); do { shot(); await new Promise((res) => setTimeout(res, 40)); } while (m.shaders().building && performance.now() - t0 < 20000); };
    const surf = async (tier) => { const full = tier !== 'low'; A.setWaterLook(full ? 2 : 0, 3, false, true); await worn(); const a = shot(); A.setWaterLook(full ? 2 : 0, 3, false, false); await worn(); const b = shot(); A.setWaterLook(full ? 2 : 0, 3, false, true); await worn(); return more(a, b); };
    for (const tier of ['low', 'high']) { Q.setQuality(tier); const o = out[tier] = {}; o.noon = await go(BEACH, 12); o.surf = await surf(tier); o.night = await go(BEACH, 23); o.glow = look(); }
    out.other = await go(OTHER, 23); out.otherSea = A.seaShown();
    await go([m.spawn.x, m.spawn.z, m.home.x, m.home.z], 23); A.waterU.uGlow.value = 1; out.lake = look();
    return out;
  });
  const say = JSON.stringify(r);
  expect(r.shore, 'shores enough to count: ' + say).toBeGreaterThan(300);
  expect(r.share, 'some coasts glow: ' + say).toBeGreaterThan(0.12);
  expect(r.share, 'most do not: ' + say).toBeLessThan(0.5);
  expect(r.same, 'the same ones each time').toBe(true);
  for (const k of ['low', 'high']) {
    expect(r[k].surf.n, `${k}: waves break on the shore: ` + say).toBeGreaterThan(0.004);
    expect(r[k].noon, `${k}: no glow by day: ` + say).toBe(0);
    expect(r[k].night, `${k}: it glows by night: ` + say).toBeGreaterThan(0.8);
    expect(r[k].glow.n, `${k}: and that is to be seen: ` + say).toBeGreaterThan(0.004);
    expect(r[k].glow.blue, `${k}: a blue light: ` + say).toBeGreaterThan(r[k].glow.red * 2);
  }
  expect([r.otherSea, r.other], 'another coast stays dark: ' + say).toEqual([true, 0]);
  expect(r.lake.n, 'and so does a lake, even on such a coast: ' + say).toBe(0);
  expect(errors).toEqual([]);
});

test('U8b, F6. grass across the valley: on Ultra tufts stand out to 110 m, below that to 70, on a map of the ground as wide as they go; on Low the same few tufts are broader and cover more of the ground', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#11');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const Q = await at('/src/systems/quality.js'), G = await at('/src/world/grassfield.js'), { scene, camera } = await at('/src/core/render.js');
    const W = 480, H = 270, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true });
    const shot = () => { m.renderer.setRenderTarget(null); m.renderer.render(scene, camera); ctx.drawImage(m.renderer.domElement, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; };
    const share = (list, from) => { for (const o of list) o.visible = true; const a = shot(); for (const o of list) o.visible = false; const b = shot(); for (const o of list) o.visible = true; let n = 0, all = 0; for (let k = from * W * 4; k < a.length; k += 4) { all++; if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 18) n++; } return n / all; };
    for (const tier of ['low', 'high', 'ultra']) {
      Q.setQuality(tier); m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 11; m.travelTo(m.spawn.x, m.spawn.z, m.spawn.x * 5 - m.home.x * 4, m.spawn.z * 5 - m.home.z * 4); m.camState.dist = 9; m.camState.pitch = 0.12; // (from the front door, away from the lake)
      const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1200) && performance.now() - t0 < 20000);
      for (let i = 0; i < 60; i++) m.tick(1 / 60);
      const v = G.grassView(), blades = []; scene.traverse((o) => { if (o.isMesh && o.material && o.material.userData && o.material.userData.spacing && o.visible) blades.push(o); });
      const known = (d) => [0, 1, 2, 3].every((k) => G.grassLookAt(camera.position.x + Math.cos(k * 1.571) * d, camera.position.z + Math.sin(k * 1.571) * d) !== null);
      out[tier] = { map: v.map, fields: v.fields.length, points: v.fields[0].points, wide: v.fields[0].wide, known: [84, 112].map(known), far: share(blades.filter((o) => o.material.userData.spacing > 1.2), 0), cover: share(blades, Math.floor(H * 0.62)) };
    }
    return out;
  });
  const say = JSON.stringify(r);
  expect([r.low.fields, r.high.fields, r.ultra.fields], 'a third field on Ultra: ' + say).toEqual([2, 2, 3]);
  expect(r.ultra.known, 'its map reaches as far as it does').toEqual([true, true]);
  expect(r.high.known, 'the others need no more than they had').toEqual([true, false]);
  expect(r.ultra.far, 'it shows on the far slopes: ' + say).toBeGreaterThan(0.01);
  expect(r.low.wide, 'broader tufts on Low: ' + say).toBeGreaterThan(r.high.wide * 1.25);
  expect(r.low.points, 'of fewer blades: ' + say).toBeLessThan(r.high.points / 2);
  expect(r.low.cover / r.high.cover, 'and they cover the ground before you nearly as well as High does (0.57 as much before they were broader): ' + say).toBeGreaterThan(0.7);
  expect(errors).toEqual([]);
});
test('S1. the shore: weed, sticks and shells along the reach of the tide, marram on the dunes, on every level, nothing of it worked out away from the sea; footprints in the sand as in the snow', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const Q = await at('/src/systems/quality.js'), S = await at('/src/world/shoreline.js'), { scene, camera } = await at('/src/core/render.js');
    const W = 480, H = 270, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { willReadFrequently: true });
    const shot = () => { m.renderer.setRenderTarget(null); m.renderer.render(scene, camera); ctx.drawImage(m.renderer.domElement, 0, 0, W, H); return ctx.getImageData(0, 0, W, H).data; };
    const go = async (x, z, fx, fz) => {
      m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = 12; m.travelTo(x, z, fx, fz); m.camState.dist = 7; m.camState.pitch = 0.3;
      const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1200) && performance.now() - t0 < 20000);
      for (let i = 0; i < 60; i++) m.tick(1 / 60);
    };
    const mine = () => { const list = []; scene.traverse((o) => { if (o.isMesh && o.material && o.material.customProgramCacheKey && o.material.customProgramCacheKey().startsWith('shore-')) list.push(o); }); return list; };
    const shows = () => { const list = mine(), a = shot(); for (const o of list) o.visible = false; const b = shot(); for (const o of list) o.visible = true; let n = 0; for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 18) n++; return n / (W * H); };
    const walk = (n) => { const p = m.player, was = m.footprints().made; for (let i = 0; i < n; i++) { p.x += 0.055; p.z -= 0.02; p.move = 1; m.tick(1 / 30); } return m.footprints().made - was; };
    for (const tier of ['low', 'high']) {
      Q.setQuality(tier); await go(m.spawn.x, m.spawn.z, m.home.x, m.home.z); const away = S.shoreView().shown, grass = tier === 'high' ? walk(60) : 0;
      await go(...window.__spots.beach); const v = S.shoreView(); out[tier] = { away, grass, here: v.shown, kinds: Object.keys(v.kinds), corners: Object.values(v.kinds).reduce((n, k) => n + k.corners, 0), shows: shows(), sand: tier === 'high' ? walk(60) : 0 };
    }
    return out;
  });
  const say = JSON.stringify(r);
  for (const k of ['low', 'high']) {
    expect([r[k].away, r[k].here], `${k}: only where there is a beach: ` + say).toEqual([false, true]);
    expect(r[k].shows, `${k}: and it is to be seen there: ` + say).toBeGreaterThan(0.003);
  }
  expect(r.high.kinds, 'what lies there').toEqual(['weed', 'stick', 'fan', 'whelk', 'star', 'pebble', 'marram']);
  expect(r.low.corners, 'plainer on Low: ' + say).toBeLessThan(r.high.corners * 0.6);
  expect([r.high.sand > 4, r.high.grass], 'footprints in the sand, none in the grass: ' + say).toEqual([true, 0]);
  expect(errors).toEqual([]);
});
test('W1. rare creatures: off some coasts a whale comes up, blows, rolls and dives, or leaps; at dawn in some woods a white stag stands looking at you, and walks off if you come near; the first of each goes in the journal', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#9');
  const r = await page.evaluate(async () => {
    const u = performance.getEntriesByType('resource').map((e) => e.name), at = (n) => import(u.find((q) => q.includes(n))), m = window.__meadow, out = {};
    const S = await at('/src/core/shape.js'), P = await at('/src/features/places.js');
    let shore = 0, coast = 0, land = 0, wood = 0; for (let x = -9000; x <= 9000; x += 300) for (let z = -9000; z <= 9000; z += 300) { const s = S.seaAt(x, z); if (s > 0.05 && s < 0.6) { shore++; if (m.whales.coast(x, z) > 0.5) coast++; } else if (s === 0) { land++; if (m.stag.country(x, z) > 0.5) wood++; } }
    out.coasts = coast / shore; out.woods = wood / land;
    const go = async (x, z, fx, fz, hour) => { m.timeCtl.live = false; m.timeCtl.hour = m.timeCtl.target = hour; m.travelTo(x, z, fx, fz); m.camState.dist = 7; m.camState.pitch = 0.1; const t0 = performance.now(); do { m.tick(1 / 60); await new Promise((res) => setTimeout(res, 5)); } while ((m.ground.stats().queued || performance.now() - t0 < 1200) && performance.now() - t0 < 20000); for (let i = 0; i < 90; i++) m.tick(1 / 60); };
    const journal = (k) => P.foundView().filter((f) => f.kind === k).length;
    await go(...window.__spots.beach, 9);
    for (const kind of ['roll', 'leap']) { m.whales.call(kind); const o = out[kind] = { came: m.whales.view().on, top: -99, dots: 0, seconds: 0 }; while (m.whales.view().on && o.seconds < 90) { m.tick(1 / 30); o.seconds += 1 / 30; const v = m.whales.view(); if (v.on) o.top = Math.max(o.top, v.top); o.dots = Math.max(o.dots, v.dots); } o.gone = !m.whales.view().on; }
    out.whaleInJournal = journal('whale');
    await go(...window.__spots.stag, 6.6); out.stag = { came: m.stag.call(), state: m.stag.view().state }; for (let i = 0; i < 150; i++) m.tick(1 / 30); out.stag.stays = m.stag.view().state;
    { const s = m.stag.view(); m.player.x = s.x + 8; m.player.z = s.z + 8; for (let i = 0; i < 30; i++) m.tick(1 / 30); out.stag.near = m.stag.view().state; for (let i = 0; i < 330; i++) m.tick(1 / 30); out.stag.gone = !m.stag.view().shown; }
    out.stagInJournal = journal('whitestag');
    return out;
  });
  const say = JSON.stringify(r);
  for (const [k, v] of [['coasts', r.coasts], ['woods', r.woods]]) { expect(v, `some ${k}: ` + say).toBeGreaterThan(0.12); expect(v, `not all ${k}: ` + say).toBeLessThan(0.65); }
  for (const k of ['roll', 'leap']) { expect([r[k].came, r[k].gone], `${k}: it comes and goes: ` + say).toEqual([true, true]); expect(r[k].dots, `${k}: spray and foam: ` + say).toBeGreaterThan(20); }
  expect(r.roll.top, 'its back stands out of the water: ' + say).toBeGreaterThan(0.5);
  expect(r.leap.top, 'and a leap takes it high above it: ' + say).toBeGreaterThan(4);
  expect([r.stag.came, r.stag.stays, r.stag.near, r.stag.gone], 'the stag stands, and goes when you come near: ' + say).toEqual([true, 'stand', 'leave', true]);
  expect([r.whaleInJournal, r.stagInJournal], 'each once in the journal: ' + say).toEqual([1, 1]);
  expect(errors).toEqual([]);
});
test('6. generation: rivers run as wide as their rain, rare valleys (golden, misty, autumn) away from home, lookout towers on the overlooks with a Low form; WORLD_GEN 12', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('high'); });
  const r = await page.evaluate(async () => {
    const m = window.__meadow, u = performance.getEntriesByType('resource').map((e) => e.name), imp = (p) => import(u.find((q) => q.includes(p)));
    const Sh = await imp('/src/core/shape.js'), Sv = await imp('/src/systems/save.js'), B = await imp('/src/world/buildings.js');
    const rare = m.rareNear(0, 0, 14000), kinds = [...new Set(rare.map((q) => q.kind))].sort();
    const nearHome = rare.filter((q) => Math.hypot(q.x - Sh.HOME.x, q.z - Sh.HOME.z) < Sh.RARE_HOME).length;
    const towers = Sh.sitesNear(0, 0, 3000, 'tower');
    const tris = (o) => { let n = 0; o.traverse((c) => { if (c.geometry) n += c.geometry.attributes.position.count; }); return n; };
    const full = B.lookoutTower(0, false, true), low = B.lookoutTower(0, true, true);
    const flowWet = Sh.riverFlow(0, 0) <= 1.3 && Sh.riverFlow(0, 0) >= 0.7;
    return { kinds, nearHome, towers: towers.length, full: tris(full.group), low: tris(low.group), gen: Sv.WORLD_GEN, flowWet, golden: rare.find((q) => q.kind === 'golden'), misty: rare.find((q) => q.kind === 'misty'), autumn: rare.find((q) => q.kind === 'autumn') };
  });
  expect(r.gen, 'the land changed: WORLD_GEN raised for the rivers, which no longer come back beside themselves (core/shape.js straighten)').toBe(12);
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

test('5. arriving and finding: the country\'s name as you come into it, the rare valleys found as rare, what the travel log has heard of, and the album by kind', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(() => {
    const m = window.__meadow, D = m.discovery;
    const heard = D.heard();
    m.travelTo(...window.__spots.meadow); for (let i = 0; i < 200; i++) m.tick(1 / 30);
    m.travelTo(...window.__spots.heath); for (let i = 0; i < 200; i++) m.tick(1 / 30);
    const card = D.view().card;
    const rare = m.rareNear(0, 0, 8000)[0];
    m.travelTo(rare.x, rare.z); for (let i = 0; i < 90; i++) m.tick(1 / 30);
    const rareCard = D.view().card, foundRare = m.store.found.find((q) => q.kind === rare.kind);
    return { heard, seen: D.view().seen, card, rareCard, rare: { kind: rare.kind, name: rare.name }, foundRare };
  });
  expect(r.heard.map((h) => h.kind), 'the old dome, and what the journey wants').toContain('dome'); expect(r.heard.filter((h) => h.what === 'land').length).toBeGreaterThan(2); expect(r.heard.some((h) => h.what === 'fish')).toBe(false);
  for (const h of r.heard) expect(h.text, 'with a way to go').toMatch(/(To the (north|south|east|west)|Here)/);
  expect(r.seen.countries, 'the countries you came through').toContain('heath'); expect(r.seen.lands.length).toBeGreaterThan(0);
  expect(r.card && r.card.name, 'the heath\'s name as you arrive').toBe('Golden heath');
  expect(r.rareCard && r.rareCard.rare, 'a rare valley\'s own card').toBe(true);
  expect(r.rareCard.name).toBe(r.rare.name);
  expect(r.foundRare && r.foundRare.rarity, 'found, and rare').toBe('rare');
  // the album: a page for each kind, the empty ones standing as frames
  await page.keyboard.press('KeyJ');
  await step(page, 0.3);
  const pages = await page.evaluate(() => ({ all: document.querySelectorAll('#postcards figure').length, empty: document.querySelectorAll('#postcards figure.empty').length, heard: document.querySelectorAll('#heardList li').length }));
  expect(pages.all, 'a page for each kind of place').toBeGreaterThan(15);
  expect(pages.empty, 'none photographed yet').toBe(pages.all);
  expect(pages.heard).toBeGreaterThan(0);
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
    const fire = window.__meadow.countries(0, 0).find((c) => c.id === 'volcano');
    return {
      palace: Sh.sitesNear(0, 0, 9000, 'palace').length, lava: Sh.sitesNear(fire.x, fire.z, 4000, 'lavabridge').length,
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

test('9. lakes in the uplands: hollows in the high ground with water up to the lowest pass in their rim, each at its own level, trees and rocks kept out of it, a stream out of the water over the pass (not on Low) and none where it stands below its pass, frozen in snow country', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('high'); });
  const r = await page.evaluate(async () => {
    const m = window.__meadow, u = performance.getEntriesByType('resource').map((e) => e.name), Sh = await import(u.find((q) => q.includes('/src/core/shape.js')));
    const all = m.tarns.near(0, 0, 8000), levels = [...new Set(all.map((t) => Math.round(t.level)))];
    const cold = (q) => Sh.snowOf(Sh.coldAt(q.x, q.z, q.level)), t = all.filter((q) => q.full).sort((p, q) => cold(p) - cold(q))[0]; // (the warmest of those that stand at their pass)
    m.travelTo(t.x + 45, t.z + 45); for (let i = 0; i < 60; i++) m.tick(1 / 30);
    const shown = m.tarns.view().find((q) => q.id === t.id);
    let inWater = 0; const S = 57.6;
    for (let ix = Math.floor((t.x - 80) / S); ix <= Math.floor((t.x + 80) / S); ix++) for (let iz = Math.floor((t.z - 80) / S); iz <= Math.floor((t.z + 80) / S); iz++) { for (const q of m.wilds.square(ix, iz)) if (m.tarns.depth(q.x, q.z) > 0) inWater++; for (const q of m.wilds.rocks(ix, iz)) if (m.tarns.depth(q.x, q.z) > 0) inWater++; }
    const depth = m.tarns.depth(t.x, t.z), lowland = Sh.lakeT(t.x, t.z);
    // each that stands at its pass spills over it: its stream begins in its own water, and beyond the pass the ground goes down. Each that stands lower keeps its water
    const wrong = all.filter((q) => { const p = Sh.heightAt(q.pass.x, q.pass.z) - q.level; return q.full ? Math.abs(p) > 0.15 || !q.wet[Math.floor((q.way[1] - q.z0) / Sh.TARN_GRID) * Sh.TARN_N + Math.floor((q.way[0] - q.x0) / Sh.TARN_GRID)] || Sh.heightAt(q.way.at(-2), q.way.at(-1)) > q.level - 0.3 : p < 0.05 || q.way.length > 0; }).map((q) => q.id);
    return { n: all.length, levels: levels.length, high: all.every((q) => q.floor > 20), shown, inWater, depth, wrong, full: all.filter((q) => q.full).length, none: m.tarns.view().every((q) => q.full || !q.outlet), lowland };
  });
  expect(r.n, 'tarns in the uplands within 8 km').toBeGreaterThan(2);
  expect(r.levels, 'each at its own level, not level 0').toBeGreaterThan(1);
  expect(r.high, 'all in the high ground').toBe(true);
  expect(r.shown, 'drawn as you come near').toBeTruthy();
  expect(r.depth, 'water over its floor').toBeGreaterThan(0.5);
  expect(r.wrong, 'those that stand at their pass spill over it, out of their own water; the others keep theirs').toEqual([]);
  expect(r.full, 'most of them stand at their pass').toBeGreaterThan(r.n / 2);
  expect(r.none, 'no stream out of a lake that stands below its pass').toBe(true);
  expect(r.inWater, 'no tree or rock stands in the water').toBe(0);
  expect(r.lowland, 'apart from the lowland lakes').toBeGreaterThan(3);
  if (!r.shown.frozen) expect(r.shown.outlet, 'spilling in a stream over the pass').toBe(true);
  const low = await page.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality('low'); await new Promise((res) => setTimeout(res, 300)); return window.__meadow.tarns.view(); });
  expect(low.every((q) => !q.outlet), 'no outlet streams on Low').toBe(true);
  expect(low.length, 'fewer on Low').toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});
