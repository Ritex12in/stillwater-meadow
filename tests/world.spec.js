// The endless land: ground everywhere, the same for the same seed, and no dearer the further you go.
import { test, expect } from './harness.js';
import { open, holdLevel, step, teleport, press, noErrors } from './helpers.js';

test('the land has no edge: you can stand far beyond the old valley, on ground that matches its formula', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  // somewhere dry and not too steep, well past where the valley used to end
  const spot = await page.evaluate(() => {
    const g = window.__meadow.geo, h = window.__meadow.home;
    for (let d = 400; d < 900; d += 7) for (let a = 0; a < 6.28; a += 0.4) { const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d; if (g.walkable(x, z)) return { x, z }; }
    return null;
  });
  expect(spot, 'there is walkable ground 400 m and more from home').not.toBeNull();
  await teleport(page, spot.x, spot.z);
  await step(page, 2);
  const there = await page.evaluate(() => { const m = window.__meadow; return { x: m.player.x, z: m.player.z, y: m.player.y, ground: m.geo.height(m.player.x, m.player.z) }; });
  expect(Math.hypot(there.x - spot.x, there.z - spot.z), 'nothing drags you back toward the valley').toBeLessThan(1);
  expect(Math.abs(there.y - there.ground), 'you stand on the ground').toBeLessThan(0.5);
  // with the tiles round you loaded, the drawn ground agrees with the formula (it is the formula, sampled every 1.2 m)
  const gap = await page.evaluate(() => {
    const m = window.__meadow, g = m.geo;
    m.ground.settle(m.player.x, m.player.z);
    // (the drawn ground is the formula sampled every 1.2 m and joined flat between: at the samples the
    // two are the same; between them they part only where the formula has a sharp crest)
    let worst = 0;
    const off = [];
    for (let i = 0; i < 200; i++) {
      const x = m.player.x + Math.cos(i) * i * 0.4, z = m.player.z + Math.sin(i) * i * 0.4, gx = Math.round(x / 1.2) * 1.2, gz = Math.round(z / 1.2) * 1.2;
      worst = Math.max(worst, Math.abs(g.heightAt(gx, gz) - g.height(gx, gz)));
      off.push(Math.abs(g.heightAt(x, z) - g.height(x, z)));
    }
    off.sort((p, q) => p - q);
    return { worst, usual: off[180], fine: m.ground.stats().fine };
  });
  expect(gap.fine, 'fine tiles are loaded round you').toBeGreaterThan(8);
  expect(gap.worst, 'at its samples the drawn ground is the formula').toBeLessThan(0.02);
  expect(gap.usual, 'and nine times in ten it is within a hand of it between them').toBeLessThan(0.12);
  noErrors(errors);
});

test('round the ball and home again: however home\'s face of the cube lies on the plane, its hills, trees, stones, plants and small things are where they were, and it stands about you as you left it', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const m = window.__meadow, W = m.wilds, SQ = 57.6, u = performance.getEntriesByType('resource').map((e) => e.name), F = await import(u.find((q) => q.includes('/src/core/fold.js'))), H = F.SIDE, base = F.placeOf(m.spawn.x, m.spawn.z), out = [];
    // everything grown in the squares about home, each by its place on the ball
    const list = (kind, o, turn) => { const p = F.placeOf(o.x, o.z), t = o.ry === undefined ? 0 : ((o.ry - turn) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); return [kind, p.face, p.a.toFixed(1), p.b.toFixed(1), (o.y || 0).toFixed(1), (o.s || 0).toFixed(2), Math.cos(t).toFixed(1).replace('-0.0', '0.0')].join(' '); };
    const grown = () => {
      const c = F.spotOf(base), turn = F.cellOf(Math.floor(c.x / SQ), Math.floor(c.z / SQ), SQ).yaw, l = [], hills = [];
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const ix = Math.floor(c.x / SQ) + i, iz = Math.floor(c.z / SQ) + j; // (each square with all it holds; and a hill's height by its middle, the one spot that is the same however the square lies turned)
        for (const t of W.square(ix, iz)) l.push(list('tree ' + t.type, t, turn)); for (const t of W.rocks(ix, iz)) l.push(list('rock', t, turn)); for (const t of W.logs(ix, iz)) l.push(list('log', t, turn)); for (const t of W.picks(ix, iz)) l.push(list('flower ' + t.kind, t, turn));
        for (const set of [W.small(ix, iz), W.middle(ix, iz)]) for (const k in set) for (const t of set[k]) l.push(list(k, t, turn));
        const q = W.curio(ix, iz); if (q) l.push(list(q.kind, q, turn));
        const p = F.placeOf((ix + 0.5) * SQ, (iz + 0.5) * SQ), s = F.spotOf({ face: p.face, a: Math.round(p.a / 10) * 10, b: Math.round(p.b / 10) * 10 }); hills.push([Math.round(p.a / 10) + ',' + Math.round(p.b / 10), m.geo.height(s.x, s.z)]);
      }
      return { l: l.sort(), hills: new Map(hills), at: c, turn };
    };
    const first = grown(); let i = Math.round(m.player.x / H), j = Math.round(m.player.z / H);
    for (let k = 1; k <= 3; k++) {
      // (round one corner of the cube: three squares of the plane, and the face you began on shows again, turned a quarter)
      F.travel(i * H, (j - 1) * H); F.travel((i + 1) * H, (j - 1) * H); F.travel((i + 1) * H, j * H); i++;
      const now = grown(), had = new Map(); for (const q of first.l) had.set(q, (had.get(q) || 0) + 1); let gone = 0; const other = []; for (const q of now.l) { const n = had.get(q) || 0; if (n) had.set(q, n - 1); else other.push(q); } for (const n of had.values()) gone += n;
      m.travelTo(now.at.x, now.at.z); for (let n = 0; n < 20; n++) m.tick(1 / 30); i = Math.round(m.player.x / H); j = Math.round(m.player.z / H); // (far out the plane is laid anew as you arrive, by small numbers again)
      out.push({ turned: Math.round(now.turn * 180 / Math.PI), moved: Math.round(Math.hypot(now.at.x - first.at.x, now.at.z - first.at.z)), things: now.l.length, gone, other: other.length, some: other.slice(0, 3), hills: [...now.hills].filter(([q, h]) => !(Math.abs(first.hills.get(q) - h) < 0.02)).length, home: Math.round(Math.hypot(m.home.x - m.player.x, m.home.z - m.player.z)), objects: m.objects() });
    }
    return { out, n: first.l.length, home: Math.round(Math.hypot(m.home.x - m.player.x, m.home.z - m.player.z)) };
  });
  const say = JSON.stringify(r);
  expect(r.n, 'much grows about home: ' + say).toBeGreaterThan(900);
  for (const o of r.out) {
    expect(o.moved, 'home shows elsewhere on the plane: ' + say).toBeGreaterThan(15000);
    // (one in two hundred may differ by a hair: numbers written to a tenth of a metre fall to either side)
    expect(o.gone + o.other, `turned ${o.turned} degrees, the same things stand in the same places: ` + say).toBeLessThan(r.n * 0.01);
    expect(o.hills, 'on the same hills: ' + say).toBe(0);
    expect(o.home, 'and the home lake lies before you: ' + say).toBe(r.home);
  }
  expect(r.out.map((o) => o.turned).sort((p, q) => p - q), 'turned each way: ' + say).toEqual([90, 180, 270]);
  noErrors(errors);
});

test('walking two kilometres out and back, again and again, stops costing more: tiles are reused', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await holdLevel(page, 'low');
  const trip = () => page.evaluate(() => {
    const g = window.__meadow.ground;
    const settle = (x, z) => { g.settle(x, z); for (let i = 0; i < 200; i++) g.update(x, z); }; // (the updates let unused tiles go back to the pool)
    const h = window.__meadow.home;
    settle(h.x + 2000, h.z + 300);
    settle(h.x, h.z + 50);
    return g.stats();
  });
  const first = await trip(), second = await trip(), third = await trip();
  expect(first.queued).toBe(0);
  expect(first.made, 'the trip really did make new ground').toBeGreaterThan(150);
  expect(third.made).toBeGreaterThan(second.made);
  expect(third.parts, 'no new tile buffers once the pool has filled').toBe(second.parts);
  expect(third.parts).toBeLessThan(400);
  noErrors(errors);
});

test('one seed, one world: the same seed gives the same land and another seed a different one', async ({ page }) => {
  const sample = () => page.evaluate(() => Array.from({ length: 60 }, (_, i) => window.__meadow.geo.height(Math.cos(i * 2.4) * i * 40, Math.sin(i * 2.4) * i * 40)));
  await open(page, 'seed=7');
  const a = await sample();
  await open(page, 'seed=7');
  const b = await sample();
  await open(page, 'seed=8');
  const c = await sample();
  expect(b).toEqual(a);
  expect(c).not.toEqual(a);
});

test('woods beyond the valley: each square grows the same trees every time, and near you they are real trees', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  // a square is always the same, however often it is grown
  const same = await page.evaluate(() => {
    const w = window.__meadow.wilds, list = (ix, iz) => JSON.stringify(w.square(ix, iz).map((t) => [t.x, t.z, t.type, t.s]));
    let trees = 0, best = null;
    for (let iz = -12; iz <= 12; iz++) for (let ix = -12; ix <= 12; ix++) { const n = w.square(ix, iz).length; trees += n; if (!best || n > best.n) best = { ix, iz, n }; }
    return { repeat: list(best.ix, best.iz) === list(best.ix, best.iz), trees, best };
  });
  expect(same.repeat).toBe(true);
  expect(same.trees, 'there are woods out there').toBeGreaterThan(1500);
  expect(same.best.n, 'and thick ones').toBeGreaterThan(15);
  // stand in the thickest square: its trees are drawn as models, block the way, and none is dropped for want of room
  const there = await page.evaluate(({ ix, iz }) => {
    const m = window.__meadow, x = (ix + 0.5) * 57.6, z = (iz + 0.5) * 57.6, before = m.trees().length;
    m.player.x = x; m.player.z = z; m.player.slide = null;
    m.ground.settle(x, z); m.wilds.settle(x, z);
    for (let i = 0; i < 30; i++) m.tick(1 / 30);
    return { before, after: m.trees().length, stats: m.wilds.stats(), wild: m.trees().filter((t) => t.wild).length };
  }, same.best);
  expect(there.wild).toBeGreaterThan(same.best.n - 1);
  expect(there.stats.near).toBe(there.wild);
  expect(there.stats.cards).toBeGreaterThan(there.stats.near);
  expect(there.stats.dropped).toBe(0);
  noErrors(errors);
});

test('travelling far and back, again and again, leaves the scene holding exactly what it held', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await holdLevel(page, 'low');
  const trip = () => page.evaluate(() => {
    const m = window.__meadow;
    const go = (x, z) => { m.player.x = x; m.player.z = z; m.player.slide = null; m.ground.settle(x, z); for (let i = 0; i < 200; i++) m.ground.update(x, z); m.wilds.settle(x, z); for (let i = 0; i < 10; i++) m.tick(1 / 30); };
    go(m.home.x, m.home.z - 2000); // (thick woods; to the west lies the sea)
    const out = m.wilds.stats();
    go(m.spawn.x, m.spawn.z);
    return { out, back: m.wilds.stats(), objects: m.counts().objects, trees: m.trees().length }; // (without the buildings and marks near you: they are set out and put away one after another, as time allows)
  });
  const first = await trip(), second = await trip(), third = await trip();
  expect(first.out.cards, 'trees were met on the way').toBeGreaterThan(200);
  expect(second.out).toEqual(first.out);
  expect(third.back).toEqual(second.back);
  expect(third.objects, 'no meshes are left behind').toBe(second.objects);
  expect(third.trees).toBe(second.trees);
  expect(third.out.dropped + third.back.dropped).toBe(0);
  noErrors(errors);
});

test('without the nature models the land and its woods still work (hand-built trees)', async ({ page }) => {
  const errors = await open(page, 'assets=0&weather=clear&season=summer', '#12');
  const out = await page.evaluate(() => {
    const m = window.__meadow, w = m.wilds;
    let best = null;
    for (let iz = -10; iz <= 10; iz++) for (let ix = -10; ix <= 10; ix++) { const n = w.square(ix, iz).length; if (!best || n > best.n) best = { ix, iz, n }; }
    const x = (best.ix + 0.5) * 57.6, z = (best.iz + 0.5) * 57.6;
    m.player.x = x; m.player.z = z; m.player.slide = null;
    m.ground.settle(x, z); w.settle(x, z);
    for (let i = 0; i < 30; i++) m.tick(1 / 30);
    return { stats: w.stats(), wild: m.trees().filter((t) => t.wild).length };
  });
  expect(out.wild).toBeGreaterThan(10);
  expect(out.stats.dropped).toBe(0);
  await step(page, 1);
  noErrors(errors);
});

test('the wilds are furnished: each square has its own boulders, bushes and flower drifts, the same every time', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const grown = await page.evaluate(() => {
    const w = window.__meadow.wilds, flat = (list) => JSON.stringify(list.map((t) => [t.x, t.z, t.y, t.s, t.kind]));
    const small = (ix, iz) => { const s = w.small(ix, iz); return flat(s.bushes) + flat(s.ferns) + flat(s.shrooms) + flat(s.flowers); };
    let rocks = 0, plants = 0, best = null;
    for (let iz = -9; iz <= 9; iz++) for (let ix = -9; ix <= 9; ix++) {
      if (Math.hypot(ix, iz) < 3.5) continue;
      const s = w.small(ix, iz), n = s.bushes.length + s.ferns.length + s.shrooms.length + s.flowers.length;
      rocks += w.rocks(ix, iz).length; plants += n;
      if (!best || n > best.n) best = { ix, iz, n };
    }
    return { rocks, plants, best, sameRocks: flat(w.rocks(7, -5)) === flat(w.rocks(7, -5)), sameSmall: small(best.ix, best.iz) === small(best.ix, best.iz) };
  });
  expect(grown.sameRocks).toBe(true);
  expect(grown.sameSmall).toBe(true);
  expect(grown.rocks, 'boulders lie about').toBeGreaterThan(200);
  expect(grown.plants, 'and small plants grow').toBeGreaterThan(800);
  // stand in the lushest square: its plants and the boulders round it are set out, and none goes undrawn
  const there = await page.evaluate(({ ix, iz }) => {
    const m = window.__meadow, x = (ix + 0.5) * 57.6, z = (iz + 0.5) * 57.6;
    m.player.x = x; m.player.z = z; m.player.slide = null;
    m.ground.settle(x, z); m.wilds.settle(x, z);
    for (let i = 0; i < 30; i++) m.tick(1 / 30);
    return m.wilds.stats();
  }, grown.best);
  expect(there.small).toBeGreaterThan(grown.best.n - 1);
  expect(there.rocks).toBeGreaterThan(0);
  expect(there.dropped).toBe(0);
  noErrors(errors);
});

test('kinds of country: heath, lush woods and blossom groves about home, cold woods, tundra and lasting snow toward the pole, and each grows its own trees', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const land = await page.evaluate(() => {
    const m = window.__meadow, w = m.wilds, S = 57.6, kinds = {}, [ex, ez] = window.__spots.ice;
    const add = (k, trees) => { const o = kinds[k] || (kinds[k] = { squares: 0, trees: 0, pines: 0, blossom: 0 }); o.squares++; o.trees += trees.length; o.pines += trees.filter((t) => t.type === 'pine').length; o.blossom += trees.filter((t) => t.type === 'blossom').length; };
    for (let iz = -45; iz <= 45; iz += 2) for (let ix = -45; ix <= 45; ix += 2) {
      const x = (ix + 0.5) * S, z = (iz + 0.5) * S;
      if (m.geo.height(x, z) > 60) continue; // (lowland only: mountains are rock and snow whatever the climate)
      const c = m.climate(x, z);
      add(c.grove > 0.8 ? 'grove' : c.dry > 0.8 ? 'heath' : c.lush > 0.8 ? 'lush' : c.snow + c.dry + c.lush + c.grove < 0.1 ? 'meadow' : 'between', w.square(ix, iz));
    }
    // north of home: woods as far as their summer is warm enough for trees, then the tundra; and round the ice, land that is white all year
    const low = (ix, iz) => { const x = (ix + 0.5) * S, z = (iz + 0.5) * S, h = m.geo.height(x, z); return h > 1 && h < 60 ? m.climate(x, z) : null; };
    for (let iz = -130; iz <= -45; iz += 3) for (let ix = -42; ix <= 42; ix += 6) { const c = low(ix, iz); if (c && c.snow < 0.1 && c.cold > 0.22) add(c.cold < 0.26 ? 'cold' : c.cold > 0.3 ? 'tundra' : 'between', w.square(ix, iz)); }
    for (let iz = Math.floor(ez / S) - 20; iz * S < ez + 1150; iz += 2) for (let ix = Math.floor(ex / S) - 20; ix * S < ex + 1150; ix += 2) { const c = low(ix, iz); if (c && c.snow > 0.8) add('snow', w.square(ix, iz)); }
    return { kinds, home: m.climate(m.spawn.x, m.spawn.z) };
  });
  const k = land.kinds;
  for (const name of ['heath', 'lush', 'grove', 'meadow', 'cold', 'tundra', 'snow']) expect(k[name] && k[name].squares, `there is ${name} country`).toBeGreaterThan(8);
  expect(k.cold.pines / k.cold.trees, 'the cold grows pines').toBeGreaterThan(0.85);
  expect(k.tundra.trees / k.tundra.squares, 'no woods in the tundra').toBeLessThan(0.2);
  expect(k.snow.trees, 'and none where the snow never goes').toBe(0);
  expect(k.lush.trees / k.lush.squares, 'lush country is thickly wooded').toBeGreaterThan(2.5 * k.heath.trees / k.heath.squares);
  expect(k.grove.blossom / k.grove.trees, 'groves are blossom trees').toBeGreaterThan(0.4);
  expect(k.meadow.blossom / k.meadow.trees, 'and on the meadows a wild cherry here and there, at the woods\' edges').toBeLessThan(0.12);
  expect(land.home.snow + land.home.dry + land.home.lush + land.home.grove, 'the valley keeps its mild weather').toBeLessThan(0.01);
  noErrors(errors);
});

test('flowers to pick grow wherever the land allows: far from home too, each remembered while you are away, none under snow', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await step(page, 0.5);
  const sign = () => page.evaluate(() => { const m = window.__meadow; return m.wilds.picksNear(m.home.x, m.home.z, 90).map((f) => f.id + '@' + f.x.toFixed(3) + ',' + f.z.toFixed(3) + ':' + f.kind).join(' '); });
  // by the home lake: three kinds are a short walk away
  const home = await page.evaluate(() => {
    const m = window.__meadow, by = {};
    for (const f of m.wilds.picksNear(m.spawn.x, m.spawn.z, 60)) by[f.kind] = (by[f.kind] || 0) + 1;
    return { kinds: Object.values(by).filter((n) => n >= 4).length, shown: m.flowers().filter((f) => f.shown).length, dropped: m.wilds.stats().dropped };
  });
  expect(home.kinds, 'kinds with four or more flowers within 60 m of where you start').toBeGreaterThanOrEqual(3);
  expect(home.shown).toBeGreaterThan(200);
  expect(home.dropped).toBe(0);
  const before = await sign();
  // far out in open country (no lake's meadow): find a few, by the land's rule alone
  const spot = await page.evaluate(() => {
    const m = window.__meadow, h = m.home;
    for (let d = 1500; d < 2600; d += 60) for (let a = 0; a < 6.28; a += 0.5) {
      const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
      if (!m.geo.walkable(x, z) || m.lakes(200).some((L) => Math.hypot(L.x - x, L.z - z) < 300)) continue;
      if (m.climate(x, z).cold > 0.25) continue; // (not toward the pole, where the cold keeps them in even in summer)
      const f = m.wilds.picksNear(x, z, 30);
      if (f.length >= 3 && m.geo.walkable(f[0].x + 0.4, f[0].z)) return { x: f[0].x + 0.4, z: f[0].z, id: f[0].id };
    }
    return null;
  });
  expect(spot, 'flowers grow 1.5 km and more from home').not.toBeNull();
  // (arrive, let the camera catch up, and have everything round you grown at once rather than a little each frame)
  const go = (x, z) => page.evaluate(([x, z]) => { const m = window.__meadow; m.travelTo(x, z); for (let i = 0; i < 30; i++) m.tick(1 / 30); m.ground.settle(x, z); m.wilds.settle(x, z); }, [x, z]);
  await go(spot.x, spot.z);
  const seen = (id) => page.evaluate((id) => { const f = window.__meadow.flowers().find((q) => q.id === id); return f ? f.shown : null; }, id);
  expect(await seen(spot.id), 'it stands there').toBe(true);
  await press(page, 'KeyG', 0.8);
  const got = await page.evaluate(() => { const m = window.__meadow, mine = m.flowers().filter((f) => !f.shown); return { seeds: m.pack.count('flower'), gone: mine.map((f) => f.id), dropped: m.wilds.stats().dropped }; });
  expect(got.seeds, 'picked').toBe(1);
  expect(got.gone.length).toBe(1);
  expect(got.dropped).toBe(0);
  const picked = got.gone[0];
  // go a long way off (its square is forgotten) and come back: it is still picked
  await go(spot.x + 700, spot.z);
  expect(await seen(picked), 'out of reach, it is not kept at all').toBeNull();
  await go(spot.x, spot.z);
  expect(await seen(picked), 'still picked on coming back').toBe(false);
  // and after a few minutes it has grown again
  await page.evaluate(() => { const m = window.__meadow; for (let i = 0; i < 2460; i++) m.tick(0.1); });
  expect(await seen(picked), 'grown back').toBe(true);
  // none under snow
  const snow = await page.evaluate(() => {
    const m = window.__meadow, S = 57.6, [ex, ez] = window.__spots.ice;
    for (let iz = Math.floor(ez / S) - 20; iz * S < ez + 1150; iz += 2) for (let ix = Math.floor(ex / S) - 20; ix * S < ex + 1150; ix += 2) {
      const x = (ix + 0.5) * S, z = (iz + 0.5) * S, h = m.geo.height(x, z);
      if (h > 1 && h < 60 && m.climate(x, z).snow > 0.8) return { n: m.wilds.picks(ix, iz).length };
    }
    return null;
  });
  expect(snow, 'there is snow country to look in').not.toBeNull();
  expect(snow.n).toBe(0);
  // the same flowers, with the same names, after loading the world again
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  expect(await sign(), 'the same flowers after a reload').toBe(before);
  noErrors(errors);
});

test('where no tree can grow, however wet, the land is not called a wood: tundra from the treeline on, in its air, on its card and in the log', async ({ page }) => {
  const errors = await open(page);
  const r = await page.evaluate(async () => {
    const mod = (f) => import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f))), S = await mod('core/shape.js'), F = await mod('core/fold.js'), { countryName } = await mod('features/flowers.js'), { moodsAtSpot } = await mod('features/seasons.js'), bare = [], wood = [];
    for (let k = 0; k < 12000 && (bare.length < 9 || wood.length < 9); k++) { if (k % 2 ? wood.length > 8 : bare.length > 8) continue;
      const s = F.spotOf(F.placeAt((k % 4 < 2 ? 1 : -1) * ((k % 2 ? 38 : 49) + (k * 0.618034 % 1) * 8), (k * 0.754878 % 1) * 360 - 180)), x = s.x, z = s.z, h = S.rawHeight(x, z); if (h < 6 || S.lushOf(S.rainAt(x, z)) < 0.9) continue;
      const base = S.coldBase(x, z), c = S.coldAt(x, z, S.height(x, z) + S.ASPECT * S.northness(x, z, S.height(x, z), base), base), m = moodsAtSpot(x, z); if ((m.snow || 0) + (m.enchanted || 0) + (m.swamp || 0) + (m.cliffs || 0) + (m.coast || 0) + (m.volcanic || 0) > 0.05 || S.groveAt(x, z) > 0.05) continue;
      if (c > 0.275 && c < 0.42 && bare.length < 9) bare.push({ lush: m.lush, tundra: m.tundra, log: countryName(x, z) }); else if (c > -0.2 && c < 0.2 && wood.length < 9) wood.push({ lush: m.lush, tundra: m.tundra, log: countryName(x, z) });
    }
    return { bare, wood };
  });
  expect(r.bare.length, 'wet land beyond the trees').toBeGreaterThan(5); expect(r.wood.length, 'and short of them').toBeGreaterThan(5);
  for (const m of r.bare) { expect(m.tundra, JSON.stringify(m)).toBeGreaterThan(0.55); expect(m.lush).toBeLessThan(0.45); expect(m.log).toMatch(/^the (tundra|bare heights|snowfields)$/); }
  for (const m of r.wood) { expect(m.lush, JSON.stringify(m)).toBeGreaterThan(0.55); expect(m.log).toBe('the lush woods'); }
  noErrors(errors);
});

test('nature: trees give out at a treeline, north faces hold more snow, cold dry country is snowless tundra, and water greens dry country', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const SH = await import(url('/src/core/shape.js')), m = window.__meadow, P = window.__spots;
    // the highest tree by how high its spot feels (the warmer the country, the higher the trees climb: core/shape.js feltHeight) stands near the treeline, and none far above it
    let top = 0;
    for (let iz = -40; iz <= 40; iz++) for (let ix = -40; ix <= 40; ix++) for (const t of m.wilds.square(ix, iz)) if (SH.feltHeight(t.x, t.z, t.y, 1.2) > top) top = Math.max(top, SH.feltHeight(t.x, t.z, t.y, SH.northness(t.x, t.z, t.y))); // (1.2: as if it lay wholly in the shade)
    // in cold country, where level ground is half white: the snow on slopes in the shade and on slopes in the sun
    const sn = [[0, 0], [0, 0]];
    const tundra = [0, 0], taiga = [0, 0]; let oasis = null;
    for (const [cx, cz] of [P.snow, P.snowline, P.ice]) for (let z = cz - 1400; z < cz + 1400; z += 29) for (let x = cx - 1400; x < cx + 1400; x += 29) {
      const y = SH.height(x, z), level = SH.snowOf(SH.coldAt(x, z, y)); if (y < 1) continue;
      if (level > 0.15 && level < 0.85) { const n = SH.northness(x, z, y), s = SH.snowOf(SH.coldAt(x, z, y + SH.ASPECT * n)); if (n > 0.4) { sn[0][0] += s; sn[0][1]++; } else if (n < -0.4) { sn[1][0] += s; sn[1][1]++; } }
      // (tundra and taiga are compared in cold country short of the pole itself, where even dry ground lies under ice)
      if (y < 40 && SH.coldBase(x, z) > 0.55 && SH.coldBase(x, z) < 0.85) { const w = SH.moistAt(x, z), s = SH.snowOf(SH.snowCold(SH.coldAt(x, z, y), w)); if (w < 0.33) { tundra[0] += s; tundra[1]++; } else if (w > 0.5) { taiga[0] += s; taiga[1]++; } }
    }
    // by a lake in dry country, the ground is wetter than the rain alone
    for (const L of SH.lakesNear(P.desert[0], P.desert[1], 4000)) { const x = L.x + L.rmax * 1.4, z = L.z; if (SH.rainAt(x, z) < 0.42) { oasis = { rain: SH.rainAt(x, z), moist: SH.moistAt(x, z) }; break; } }
    return { top, north: sn[0][0] / sn[0][1], south: sn[1][0] / sn[1][1], counts: [sn[0][1], sn[1][1], tundra[1], taiga[1]], tundra: tundra[0] / tundra[1], taiga: taiga[0] / taiga[1], oasis, line: SH.TREELINE };
  });
  expect(r.top, 'no tree far above the treeline').toBeLessThan(r.line + 8);
  expect(r.top, 'woods reach up toward it').toBeGreaterThan(r.line - 20);
  expect(r.counts.every((n) => n > 20), 'enough of each kind of ground to compare: ' + r.counts).toBe(true);
  expect(r.north - r.south, 'slopes in the shade are snowier').toBeGreaterThan(0.2);
  expect(r.taiga - r.tundra, 'cold and wet is snowier than cold and dry').toBeGreaterThan(0.3);
  expect(r.oasis, 'a lake in dry country').not.toBeNull();
  expect(r.oasis.moist).toBeGreaterThan(r.oasis.rain);
  noErrors(errors);
});

test('seasons by place: the 80 days are one year; cold country whitens while home is in autumn, the south has its winter in the north\'s summer, the tropics stay green and have their rains', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const [SH, Y, C, F, L] = await Promise.all(['core/shape', 'core/year', 'systems/clock', 'core/fold', 'core/lie'].map((f) => import(url(`/src/${f}.js`)))), m = window.__meadow, out = {}, days = C.daysGone();
    m.days.set(0); const from = C.yearNow(); m.days.set(20); out.quarter = (C.yearNow() - from + 1) % 1; m.days.set(days);
    // land round a circle of latitude (as it would be ten metres above the sea: the ground's own height takes a tenth of a second to work out in a new place), and what it is like there at a phase of the year
    const round = (lat) => { const a = []; for (let lon = -180; lon < 180; lon += 4) { const p = F.spotOf(F.placeAt(lat, lon)); if (L.shoreAt(p.x, p.z) > 0.05) a.push({ c: SH.coldAt(p.x, p.z, 10), y: Object.assign({}, SH.yearAt(p.x, p.z)), x: p.x, z: p.z }); } return a; };
    const like = (q, phase) => { const s = Y.seasonValue(phase), cool = Y.isCooling(phase); return { chill: Y.chillNow(q.c, s, q.y), snow: Y.snowFrom(q.c, s, q.y), leaves: Y.leavesAt(q.c, s, cool, q.y), ice: Y.iceFrom(q.c, Y.seasonValue(phase - Y.ICE_LAG), q.y) }; };
    const all = (list, phase, test) => list.length > 0 && list.every((q) => test(like(q, phase)));
    const north = round(66), south = [...round(-40), ...round(-55)], warm = round(4), rains = round(13);
    out.found = [north.length, south.length, warm.length, rains.length];
    out.northLate = all(north, 0.9, (q) => q.snow > 0.9 && q.ice > 0.8 && q.leaves === 'winter'); out.southCold = south.every((q) => like(q, 0.5).chill >= like(q, 0).chill); out.warmGreen = [0, 0.25, 0.5, 0.75].every((p) => all(warm, p, (q) => q.snow === 0 && q.leaves === 'summer'));
    out.rains = rains.reduce((a, q) => a + SH.rainNow(q.x, q.z, 0.62) - SH.rainNow(q.x, q.z, 0.12), 0) / rains.length; // (north of the equator the rains come with the summer's sun)
    const home = { c: SH.lakeChill(SH.HOME), y: SH.yearOf(SH.HOME) }; out.home = like(home, 0.78);
    m.year.hold(null);
    return out;
  });
  expect(r.quarter, 'a quarter of the year every 20 days of the game').toBeCloseTo(0.25, 5);
  expect(r.found.every((n) => n > 2), 'land to look at on each circle: ' + r.found).toBe(true);
  expect(r.northLate, 'early winter in the far north: snow, ice, bare trees').toBe(true);
  expect(r.home.snow, 'and in autumn none of it at home').toBeLessThan(0.1);
  expect(r.home.leaves).toBe('autumn');
  expect(r.southCold, 'the south is colder in the north\'s summer than in its winter').toBe(true);
  expect(r.warmGreen, 'by the equator: green all year').toBe(true);
  expect(r.rains, 'and further north there the rains come in summer').toBeGreaterThan(0.1);
  // the menu's page of this world says how it is where you stand
  await page.evaluate(() => window.__meadow.year.hold(0.78));
  await page.keyboard.press('Escape'); await step(page, 0.1);
  await page.locator('#gmList [data-page="world"]').evaluate((el) => el.click()); // (clicked in the page: the software renderer's frames can take many seconds, and a real click waits on them)
  await expect(page.locator('#hereNow')).toContainText('Here: Mid autumn');
  noErrors(errors);
});

test('the year turns with the days you play, whatever the date, and the sun with it: long days in summer, a sun at midnight by the pole; a held season is only for a look', async ({ page }) => {
  await page.addInitScript(() => { const now = Date.now.bind(Date); Date.now = () => now() + 40 * 86400000; });
  const errors = await open(page, 'weather=clear&season=auto', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const [T, F] = await Promise.all(['systems/time', 'core/fold'].map((f) => import(url(`/src/${f}.js`)))), m = window.__meadow, out = { days: [], heights: [] };
    for (const d of [0, 17, 37, 57]) { m.days.set(d); m.tick(1 / 30); m.tick(1 / 30); const st = m.year.state; out.days.push(st.nameHere); T.advanceTime(0, m.player.x, m.player.z); out.heights.push(T.solar.sunset - T.solar.sunrise); }
    // the day 60 degrees further north, at midsummer: the sun does not set; and in midwinter it does not rise
    const top = (d, hour) => { m.days.set(d); m.tick(1 / 30); const p = F.spotOf(F.placeAt(82, 0)); T.timeCtl.hour = hour; T.advanceTime(0, p.x, p.z); return T.solar.sunElev; };
    const L = m.year.state; out.midnight = top(11.2, 0.9); out.noon = top(51.2, 12.9); out.lag = L.phase;
    // on foot past the pole, the clock running (an hour held for a look is held wherever you are, and there the sun must leap): the sun does not leap, though the hour there does
    T.timeCtl.live = true; let leap = 0, last = null; const pole = F.spotOf(F.placeAt(90, 0)); for (let k = -60; k <= 60; k++) { T.advanceTime(0, pole.x + k * 5, pole.z + 3); const s = T.sunDir.clone(); if (last) leap = Math.max(leap, s.angleTo(last)); last = s; } out.leap = leap * 180 / Math.PI; T.timeCtl.live = false;
    m.days.set(0); m.tick(1 / 30); out.from = m.year.state.phase; m.command('season winter'); out.held = m.year.state.phase; out.heldName = m.year.state.nameHere; m.command('season auto'); out.after = m.year.state.phase;
    return out;
  });
  expect(r.days, 'the seasons at home').toEqual(['Spring', 'Summer', 'Autumn', 'Winter']);
  expect(r.heights[1], 'a summer\'s day is long').toBeGreaterThan(13.5); expect(r.heights[3], 'a winter\'s is short').toBeLessThan(10.5);
  expect(r.midnight, 'the sun at midnight').toBeGreaterThan(5); expect(r.noon, 'and none at noon').toBeLessThan(-5);
  expect(r.leap, 'five metres on by the pole, and the sun moves (degrees)').toBeLessThan(0.1);
  expect(r.held, 'a season can be held for a look').toBe(0); expect(r.heldName).toBe('Winter');
  expect(r.after, 'and let go').toBeCloseTo(r.from, 2);
  await page.evaluate(() => { window.__meadow.command('season winter'); });
  await page.reload({ timeout: 150000 }); // (as long as open() allows: a reload builds the world again, and in the tests' software drawing that takes 25 to 35 s)
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  expect(await page.evaluate(() => window.__meadow.year.state.phase), 'a held season is not kept in the save').toBeCloseTo(r.from, 1);
  noErrors(errors);
});

test('weather moves over the land: the same for everyone at a moment of the game, carried by the wind, rain here and sun there, dry in the desert, and Auto is the weather where you stand', async ({ page }) => {
  const errors = await open(page, 'season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const [W, C, F, SH, K, L] = await Promise.all(['systems/weatherfield', 'systems/clock', 'core/fold', 'core/shape', 'core/climate', 'core/lie'].map((f) => import(url(`/src/${f}.js`)))), m = window.__meadow, h = m.home, year = 0.4, t0 = 5000;
    const a = W.weatherAt(h.x + 300, h.z, t0, 12, year), b = W.weatherAt(h.x + 300, h.z, t0, 12, year);
    // carried by the belts of wind: a minute later, the cloud that was here is a minute's way further along its circle of latitude
    const ll = F.latLon(h.x, h.z), shift = 9 * Math.sin(2 * Math.PI * (year - 1 / 3)); let drift = 0, still = 0;
    for (let i = 0; i < 40; i++) {
      const lat = ll.lat + (i % 7) - 3, lon = ll.lon + i * 1.3, t = t0 + i * 977, p = F.spotOf(F.placeAt(lat, lon)), u = W.BELT * K.belts(lat, shift).u, q = F.spotOf(F.placeAt(lat, lon + u * 60 / (F.BALL * Math.cos(lat * Math.PI / 180)) * 180 / Math.PI));
      const now = W.cloudAt(p.x, p.z, t, year);
      drift += Math.abs(W.cloudAt(q.x, q.z, t + 60, year) - now) / 40; still += Math.abs(W.cloudAt(p.x, p.z, t + 300, year) - now) / 40;
    }
    // somewhere in the next days there is a moment with rain in one place and sun in another
    let mixed = null;
    for (let k = 0; k < 60 && !mixed; k++) {
      const kinds = new Set(); for (let z = -3000; z <= 3000; z += 2000) for (let x = -3000; x <= 3000; x += 2000) kinds.add(W.weatherAt(h.x + x, h.z + z, k * 300, 12, year).type);
      if (kinds.has('clear') && (kinds.has('rain') || kinds.has('snow') || kinds.has('storm'))) mixed = [...kinds];
    }
    // the winds: from the east in the trades, from the west where home is, never still and never more than a sailor can bear
    const wind = (lat) => { let east = 0, lo = 99, hi = 0; for (let lon = -180; lon < 180; lon += 15) { const p = F.spotOf(F.placeAt(lat, lon)), w = W.windAt(p.x, p.z, undefined, 7000, year), N = F.northAt(p.x, p.z); east += (w.z * N.x - w.x * N.z) / 24; lo = Math.min(lo, w.speed); hi = Math.max(hi, w.speed); } return { east, lo, hi }; };
    const out = { trade: wind(15), west: wind(47), south: wind(-15) };
    // how much it rains in the driest and in the wettest place of the globe
    let dry = null, wet = null; for (let lat = -40; lat <= 40; lat += 8) for (let lon = -180; lon < 180; lon += 12) { const p = F.spotOf(F.placeAt(lat, lon)); if (L.shoreAt(p.x, p.z) < 0.05) continue; const v = SH.rainAt(p.x, p.z); if (!dry || v < dry.v) dry = { ...p, v }; if (!wet || v > wet.v) wet = { ...p, v }; }
    const rainy = (p) => { let n = 0; for (let k = 0; k < 160; k++) if (['rain', 'storm', 'snow'].includes(W.weatherAt(p.x, p.z, k * 600, 12, k / 160).type)) n++; return n / 160; };
    out.dry = rainy(dry); out.wet = rainy(wet);
    // Auto: the game feels the field where you stand
    m.wx.auto = true; m.wx.nextChange = 0;
    m.tick(1 / 30);
    const here = W.weatherAt(m.player.x, m.player.z, C.daysGone() * C.DAY, m.timeCtl.hour);
    return Object.assign(out, { same: JSON.stringify(a) === JSON.stringify(b), drift, still, mixed, auto: m.wx.type, here: here.type });
  });
  expect(r.same, 'one place, one moment, one weather').toBe(true);
  expect(r.drift, 'the cloud moves with the wind').toBeLessThan(0.08);
  expect(r.still, 'and some minutes later, where you stand, it has moved on').toBeGreaterThan(0.08);
  expect(r.mixed, 'rain in one place while the sun shines in another').not.toBeNull();
  expect(r.trade.east, 'the trade winds blow from the east').toBeLessThan(-2); expect(r.south.east).toBeLessThan(-2); expect(r.west.east, 'the west winds from the west').toBeGreaterThan(2);
  for (const w of [r.trade, r.west, r.south]) { expect(w.lo).toBeGreaterThanOrEqual(2); expect(w.hi).toBeLessThanOrEqual(12); }
  expect(r.dry, 'the driest place').toBeLessThan(0.05); expect(r.wet, 'the wettest').toBeGreaterThan(0.35);
  expect(r.auto).toBe(r.here);
  noErrors(errors);
});

test('biomes: desert, swamp, enchanted wood and volcanic rock lie beyond home, each grows its own things, and none crowds its slots', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer&seed=3', '#12'); // (a world with all four near its home)
  const r = await page.evaluate(() => {
    const m = window.__meadow, h = m.home, near = {}, heart = {};
    for (let z = -4000; z <= 4000; z += 150) for (let x = -4000; x <= 4000; x += 150) { const w = m.biomes(h.x + x, h.z + z); for (const k in w) { if (w[k] > 0.6 && (!near[k] || Math.hypot(x, z) < near[k].d)) near[k] = { d: Math.hypot(x, z), x: h.x + x, z: h.z + z }; if (w[k] > 0.6 && (k !== 'desert' || z > 0) && (!heart[k] || w[k] > heart[k].w) && m.geo.height(h.x + x, h.z + z) > 2 && m.geo.height(h.x + x, h.z + z) < 60) heart[k] = { w: w[k], x: h.x + x, z: h.z + z }; } }
    // (the desert south of home: the ones to the north have a hard winter, and no cacti)
    // (what grows is looked for where each is strongest, on dry low ground: the nearest spot is its thin edge, and may be a peak or the sea's bed)
    const S = 57.6, at = (k) => { const s = heart[k]; return s ? m.wilds.biome(Math.floor(s.x / S), Math.floor(s.z / S)) : null; };
    const homeW = m.biomes(h.x, h.z);
    const out = { near: Object.fromEntries(Object.entries(near).map(([k, v]) => [k, Math.round(v.d)])), home: Math.max(...Object.values(homeW)), desert: at('desert'), enchanted: at('enchanted'), swamp: at('swamp') };
    // stand in each: nothing drops for want of a slot
    const dropped = {};
    for (const k of ['desert', 'enchanted', 'swamp']) { const s = heart[k]; if (!s) continue; m.travelTo(s.x, s.z); for (let i = 0; i < 10; i++) m.tick(1 / 30); dropped[k] = m.wilds.stats().dropped; }
    out.dropped = dropped;
    return out;
  });
  for (const k of ['desert', 'swamp', 'enchanted', 'volcanic']) expect(r.near[k], `there is ${k} within 4 km`).toBeGreaterThan(0);
  expect(r.home, 'home is ordinary country').toBeLessThan(0.05);
  expect(r.desert.cacti.length + r.desert.crystals.length, 'cacti in the desert').toBeGreaterThan(0);
  expect(r.desert.cacti.length).toBeGreaterThan(0);
  expect(r.enchanted.mushrooms.length + r.enchanted.crystals.length, 'glowing things in the enchanted wood').toBeGreaterThan(0);
  expect(r.dropped).toEqual({ desert: 0, enchanted: 0, swamp: 0 });
  noErrors(errors);
});

test('T1. every tree is grown from code: five of each kind, leaves on all but the dead one, none too heavy, none of the downloaded trees is fetched, and in spring each kind has its own green', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=spring', '#12');
  const { seen, fetched, spring } = await page.evaluate(async () => {
    const names = performance.getEntriesByType('resource').map((e) => e.name), mod = (file) => import(names.find((n) => n.includes('/src/' + file)));
    const { kit } = await mod('core/assets.js'), out = {};
    for (const [name, parts] of Object.entries(kit.models)) {
      const m = name.match(/^(\w+)_([1-5])$/); if (!m || !Object.keys(parts).some((k) => /Bark/.test(k))) continue;
      const K = out[m[1]] || (out[m[1]] = { n: 0, most: 0, leaves: true, wild: 0 }); K.n++; let tris = 0;
      for (const g of Object.values(parts)) {
        tris += g.index.count / 3; const nr = g.attributes.normal;
        for (let i = 0; i < nr.count; i++) if (!(Math.abs(Math.hypot(nr.getX(i), nr.getY(i), nr.getZ(i)) - 1) < 0.02)) K.wild++;
      }
      K.leaves = K.leaves && Object.keys(parts).some((k) => /Leaves/.test(k)); K.most = Math.max(K.most, tris);
    }
    const { world } = await mod('core/state.js'), spring = (world.roundItems || []).filter((t) => t.shown && t.leaves === 'spring' && t.type === 'round' && !t.keep).map((t) => [t.family, t.shown.r, t.shown.g, t.shown.b]);
    return { seen: out, fetched: names.filter((n) => /(Pine|PineTree|CommonTree|TwistedTree)_\d/.test(n)), spring };
  });
  expect(fetched, 'none of the downloaded trees is fetched').toEqual([]);
  const kinds = Object.keys(seen);
  for (const k of ['CommonTree', 'MapleTree', 'BirchTree', 'NormalTree', 'GiantTree', 'WillowTree', 'Oak', 'JapaneseMaple', 'CloudPine', 'Baobab', 'Acacia', 'Wisteria', 'Bamboo', 'DeadTree', 'Pine', 'PineTree', 'CherryTree', 'CherryFar']) expect(kinds, k).toContain(k);
  for (const [k, q] of Object.entries(seen)) {
    expect(q.n, `${k}: five of them`).toBe(5);
    expect(q.leaves, `${k}: with leaves, all but the dead tree`).toBe(k !== 'DeadTree');
    expect(q.most, `${k}: none too heavy (triangles)`).toBeLessThan(5400);
    expect(q.wild, `${k}: every corner knows which way it faces`).toBe(0);
  }
  expect(spring.length, 'broadleaf trees near you in their spring leaves').toBeGreaterThan(5);
  for (const [fam, r, g, b] of spring) expect(g > r && g > b, `a ${fam} is green in spring, not pink or white (${[r, g, b].map((v) => v.toFixed(2))})`).toBe(true);
  noErrors(errors);
});

test('T2. the trees are grown beside the page while the opening plays, and are the very trees the page would have grown', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '#12');
  const r = await page.evaluate(async () => {
    const names = performance.getEntriesByType('resource').map((e) => e.name), mod = (file) => import(names.find((n) => n.includes('/src/' + file)));
    const { kit, treesBeside } = await mod('core/assets.js'), { HANDS } = await mod('core/beside.js'), { growAll } = await mod('world/alltrees.js'), { blossomSpray } = await mod('world/blossomtrees.js'), here = growAll(), bad = []; let shapes = 0, pictures = 0;
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    for (const [tree, parts] of Object.entries(here.models)) for (const [part, g] of Object.entries(parts)) {
      const k = kit.models[tree] && kit.models[tree][part]; shapes++; if (!k) { bad.push(tree + ' ' + part + ' is not there'); continue; }
      // (the page sets some of them on their feet anew: world/kitplants.js fit; so what must be alike is what that leaves alone)
      if (!same([...g.index.array], [...k.index.array])) bad.push(tree + ' ' + part + ': other triangles'); for (const a of ['uv', 'color']) if (!same([...g.attributes[a].array], [...k.attributes[a].array])) bad.push(tree + ' ' + part + ': other ' + a);
    }
    for (const [name, t] of Object.entries(here.tex)) {
      const k = kit.tex[name]; pictures++; if (!k || k.image.width !== t.image.width || k.image.height !== t.image.height || k.wrapS !== t.wrapS || k.minFilter !== t.minFilter) { bad.push(name + ': another picture'); continue; }
      let d = 0; for (let i = 0; i < t.image.data.length; i += 41) d += Math.abs(t.image.data[i] - k.image.data[i]); if (d / (t.image.data.length / 41) > 1.5) bad.push(name + ': painted differently'); }
    return { beside: treesBeside(), hands: HANDS, shapes, pictures, bad, once: blossomSpray() === kit.tex.cherry_leaves };
  });
  expect(r.beside, 'beside the page, where there are cores enough').toBe(r.hands > 1);
  expect(r.bad.slice(0, 6), 'the same shapes and pictures').toEqual([]);
  expect([r.shapes > 170, r.pictures > 30, r.once], `all of them (${r.shapes} shapes, ${r.pictures} pictures), and the blossom is painted once`).toEqual([true, true, true]);
  noErrors(errors);
});
