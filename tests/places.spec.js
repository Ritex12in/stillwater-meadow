// Settled lakes and the landmarks that follow you: the jetty with its boat, the fire, the bench.
import { test, expect } from './harness.js';
import { open, holdLevel, step, teleport, press, actions, pickFlowers, noErrors } from './helpers.js';

const settled = (page, r = 3000) => page.evaluate((r) => window.__meadow.settled(r), r);

test('settled lakes lie far apart, each with its own landmarks; the home lake has them all', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer&settlements=1', '#12');
  const a = await settled(page, 5000);
  expect(a.length, 'a fair number within five kilometres, much of which is sea').toBeGreaterThan(8);
  let gap = Infinity;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) gap = Math.min(gap, Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z));
  expect(gap, 'no two within sight of each other').toBeGreaterThan(480);
  const home = a.find((L) => L.id === 'home');
  expect(home.kit).toEqual({ dock: true, fire: true, bench: true });
  expect(a.every((L) => L.kit.dock || L.kit.fire || L.kit.bench), 'every settled lake has something').toBe(true);
  expect(a.filter((L) => L.kit.dock).length, 'several have a jetty').toBeGreaterThan(3);
  expect(a.filter((L) => !L.kit.dock).length, 'several have none').toBeGreaterThan(1);
  expect(a.filter((L) => !L.kit.bench || !L.kit.fire).length, 'and some lack a bench or a fire').toBeGreaterThan(1);
  expect(a.filter((L) => L.frozen && L.kit.dock).length, 'no jetty on a frozen lake').toBe(0);
  expect(new Set(a.map((L) => Math.round(L.turn * 10))).size, 'they face different ways').toBeGreaterThan(4);
  // a jetty stands on dry land at one end and deep water at the other, with the mooring beyond it
  for (const L of a.filter((q) => q.kit.dock).slice(0, 5)) {
    const j = await page.evaluate((id) => { const m = window.__meadow, g = m.geo; m.moveAnchor(id); const root = g.dockAt(-1, 0), end = g.dockAt(8, 0), moor = g.dockAt(9.85, 0); return { root: g.height(root.x, root.z), end: g.height(end.x, end.z), moor: g.height(moor.x, moor.z), deck: g.onDock(end.x, end.z), boat: m.boatShown() }; }, L.id);
    expect(j.root, `${L.name}: the jetty leaves dry land`).toBeGreaterThan(0.2);
    expect(j.end, `${L.name}: and ends over water`).toBeLessThan(-0.3);
    expect(j.moor).toBeLessThan(-0.3);
    expect(j.deck && j.boat).toBe(true);
  }
  await open(page, 'weather=clear&season=summer&settlements=1', '#12');
  expect(await settled(page, 5000), 'the same on another visit').toEqual(a);
  noErrors(errors);
});

test('the landmarks follow you from lake to lake: everything works there, and nothing is left behind', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer&settlements=1', '#12');
  await holdLevel(page, 'low');
  await page.evaluate(() => { window.__meadow.pack.add('rod'); });
  const there = (await settled(page)).find((L) => L.id !== 'home' && L.kit.dock && L.kit.fire && L.kit.bench);
  await page.evaluate((id) => { window.__meadow.visitLake(id); }, there.id);
  await step(page, 0.5);
  expect(await page.evaluate(() => window.__meadow.anchor())).toBe(there.id);
  // the bench: its seat is at the lake's bench spot, and you can sit on it
  const b = await page.evaluate(() => { const g = window.__meadow.geo, s = g.bench(); return { x: s.x, z: s.z, rot: s.rot, off: Math.hypot(s.x - g.BENCH_SPOT.x, s.z - g.BENCH_SPOT.z), dry: g.height(s.x, s.z) }; });
  expect(b.off).toBeLessThan(0.01);
  expect(b.dry).toBeGreaterThan(0.3);
  await teleport(page, b.x + Math.sin(b.rot) * 1.3, b.z + Math.cos(b.rot) * 1.3);
  await step(page, 0.4);
  expect((await actions(page)).map((x) => x.id)).toContain('sit');
  // the fire: light it
  const f = await page.evaluate(() => window.__meadow.geo.FIRE_SPOT);
  let lit = false;
  for (let a = 0; a < 6.2 && !lit; a += 0.8) { await teleport(page, f.x + Math.cos(a) * 1.5, f.z + Math.sin(a) * 1.5); await step(page, 0.4); lit = (await actions(page)).some((x) => x.id === 'campfire'); } // (beside a log E sits you down: between two of them it lights the fire)
  expect(lit, 'the fire can be lit').toBe(true);
  await press(page, 'KeyE', 0.5);
  expect(await page.evaluate(() => window.__meadow.fire.on)).toBe(true);
  // the jetty: you stand on its deck, can cast from it, and can board the boat at its end
  const d = await page.evaluate(() => { const m = window.__meadow, g = m.geo, p = g.dockAt(5, 0), s = { x: g.dockDir.z, z: -g.dockDir.x }; return { p, s, board: m.BOARD_POINT }; });
  await teleport(page, d.p.x, d.p.z, d.s.x, d.s.z);
  await step(page, 0.5);
  expect(await page.evaluate(() => { const m = window.__meadow; return m.geo.onDock(m.player.x, m.player.z) && m.player.y > 0.4; }), 'standing on the deck').toBe(true);
  expect((await actions(page)).map((x) => x.id)).toContain('fish-cast');
  await teleport(page, d.board.x, d.board.z);
  await step(page, 0.5);
  expect((await actions(page)).map((x) => x.id)).toContain('board');
  // there and back, again and again: the same seats, the same obstacles, the same scene
  const round = () => page.evaluate((id) => {
    // (a second of ticks: long enough for clothes to change if it is winter at the far lake)
    const m = window.__meadow, settle = () => { for (let i = 0; i < 200; i++) m.ground.update(m.player.x, m.player.z); for (let i = 0; i < 30; i++) m.tick(1 / 30); };
    m.visitLake(id); settle();
    const away = { anchor: m.anchor(), counts: m.counts() };
    m.visitLake('home'); m.travelTo(m.spawn.x, m.spawn.z); settle();
    return { away, home: { anchor: m.anchor(), counts: m.counts() } };
  }, there.id);
  await round();
  const second = await round(), third = await round();
  expect(second.away.anchor).toBe(there.id);
  expect(second.home.anchor).toBe('home');
  expect(second.home.counts.seats, 'the bench, three chairs, two logs at the lake’s fire, and the log of your own camp').toBe(7);
  expect(third.away.counts, 'nothing piles up at the far lake').toEqual(second.away.counts);
  expect(third.home.counts, 'nor at home').toEqual(second.home.counts);
  noErrors(errors);
});

test('walking, the landmarks move only when the old lake is well behind you, and never while you sit', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer&settlements=1', '#12');
  const there = (await settled(page)).find((L) => L.id !== 'home' && L.kit.bench);
  const dry = (x, z) => page.evaluate(([x, z]) => { const g = window.__meadow.geo; for (let r = 0; r < 60; r += 3) for (let a = 0; a < 6.28; a += 0.7) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (g.walkable(px, pz)) return { x: px, z: pz }; } return { x, z }; }, [x, z]);
  // a little way from home: they stay
  const home = await page.evaluate(() => window.__meadow.home);
  const near = await dry(home.x + 120, home.z + 60);
  await teleport(page, near.x, near.z);
  await step(page, 1.2);
  expect(await page.evaluate(() => window.__meadow.anchor())).toBe('home');
  // by the other lake, but sitting down: they stay until you get up
  const by = await dry(there.x + 60, there.z);
  await page.evaluate(([x, z]) => { const m = window.__meadow; m.player.x = x; m.player.z = z; m.player.slide = null; m.player.seat = { name: 'stump', x, z, baseY: m.geo.height(x, z), top: 0.4, rot: 0, standOff: 0.5 }; }, [by.x, by.z]);
  await step(page, 1.2);
  expect(await page.evaluate(() => window.__meadow.anchor()), 'not while you sit').toBe('home');
  await page.evaluate(() => { window.__meadow.player.seat = null; });
  await step(page, 1.2);
  expect(await page.evaluate(() => window.__meadow.anchor()), 'now they come').toBe(there.id);
  // and home again on foot
  await teleport(page, near.x, near.z);
  await step(page, 1.2);
  expect(await page.evaluate(() => window.__meadow.anchor())).toBe('home');
  noErrors(errors);
});

test('each place keeps its own: a bouquet left on one bench is not on another, and waits for you', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer&settlements=1', '#11');
  await step(page, 1.5);
  await pickFlowers(page, 3);
  expect(await page.evaluate(() => window.__meadow.pack.tie()), 'tied into a bouquet in the backpack').toBe(true);
  const b = await page.evaluate(() => window.__meadow.geo.bench());
  await teleport(page, b.x + Math.sin(b.rot) * 1.3, b.z + Math.cos(b.rot) * 1.3);
  await press(page, 'KeyG', 0.3);
  const left = await page.evaluate(() => window.__meadow.store.benchBouquet);
  expect(left.length, 'flowers on the home bench').toBe(3);
  const there = (await settled(page)).find((L) => L.id !== 'home' && L.kit.bench);
  // at another lake the bench is bare
  await page.evaluate((id) => { window.__meadow.visitLake(id); }, there.id);
  await step(page, 0.3);
  const away = await page.evaluate(() => { const s = window.__meadow.store; return { anchor: s.anchor, bench: s.benchBouquet, kept: s.places.home.benchBouquet }; });
  expect(away.anchor).toBe(there.id);
  expect(away.bench).toBeNull();
  expect(away.kept).toEqual(left);
  // leave, close the game, come back: you are still at the other lake, its bench still bare, the home bouquet still kept
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const again = await page.evaluate(() => { const m = window.__meadow, s = m.store; return { anchor: m.anchor(), bench: s.benchBouquet || null, kept: s.places.home.benchBouquet }; });
  expect(again.anchor).toBe(there.id);
  expect(again.bench).toBeNull();
  expect(again.kept).toEqual(left);
  // home: the bouquet is on the bench where you left it
  await page.evaluate(() => { window.__meadow.visitLake('home'); });
  await step(page, 0.3);
  expect(await page.evaluate(() => window.__meadow.store.benchBouquet)).toEqual(left);
  noErrors(errors);
});

test('a lake with no jetty has none: no deck to stand on, no boat to board, and its woods are the same with or without the landmarks', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer&settlements=1', '#12');
  const all = await settled(page), bare = all.find((L) => !L.kit.dock);
  // the woods round it, before the landmarks have ever been there
  const woods = () => page.evaluate((L) => { const w = window.__meadow.wilds, S = 57.6, cx = Math.floor(L.x / S), cz = Math.floor(L.z / S), out = []; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) out.push(w.square(cx + dx, cz + dz).map((t) => [t.x, t.z, t.type]), w.rocks(cx + dx, cz + dz).map((r) => [r.x, r.z])); return JSON.stringify(out); }, bare);
  const before = await woods();
  await page.evaluate((id) => { window.__meadow.visitLake(id); }, bare.id);
  await step(page, 0.5);
  const look = await page.evaluate((L) => {
    const m = window.__meadow, g = m.geo, w = m.wilds, S = 57.6;
    let deck = 0, inClearing = 0;
    for (let x = L.x - 80; x <= L.x + 80; x += 2) for (let z = L.z - 80; z <= L.z + 80; z += 2) if (g.onDock(x, z)) deck++;
    const cx = Math.floor(L.x / S), cz = Math.floor(L.z / S);
    // (a tree is in the way if it stands in the water or on the shore, on the fire, or on the bench)
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) for (const t of w.square(cx + dx, cz + dz)) {
      const by = (p, reach) => Math.abs(p.x) < 1e5 && Math.hypot(t.x - p.x, t.z - p.z) < reach;
      if (g.lakeT(t.x, t.z) < 1.2 || by(g.FIRE_SPOT, 5) || by(g.BENCH_SPOT, 3.5)) inClearing++;
    }
    return { anchor: m.anchor(), kit: m.kit, deck, inClearing, boat: m.boatShown(), acts: m.actions().map((a) => a.id), far: Math.abs(m.BOARD_POINT.x) > 1e5 };
  }, bare);
  expect(look.anchor).toBe(bare.id);
  expect(look.kit.dock).toBe(false);
  expect(look.deck, 'no unseen jetty anywhere about the lake').toBe(0);
  expect(look.boat).toBe(false);
  expect(look.far, 'the boarding point is put away').toBe(true);
  expect(look.acts).not.toContain('board');
  expect(look.inClearing, 'no tree stands where its landmarks go').toBe(0);
  expect(await woods(), 'the woods are the same now the landmarks are here').toBe(before);
  noErrors(errors);
});

test('the shrine stands at the shrine site nearest you: level ground the land keeps clear, away from every lake, the same sites every time', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer&settlements=1', '#12');
  await step(page, 0.5);
  const survey = () => page.evaluate(() => {
    const m = window.__meadow, g = m.geo, S = 57.6;
    const sites = m.shrines(3500).map((s) => {
      // level across its ring, and nothing growing there: no tree, no flower to pick
      let rough = 0, trees = 0, picks = 0;
      for (let k = 0; k < 80; k++) { const a = k * 0.7, d = (k % 10) * 2.6; rough = Math.max(rough, Math.abs(g.height(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d) - s.y)); }
      for (let iz = Math.floor((s.z - 24) / S); iz <= Math.floor((s.z + 24) / S); iz++) for (let ix = Math.floor((s.x - 24) / S); ix <= Math.floor((s.x + 24) / S); ix++) {
        trees += m.wilds.square(ix, iz).filter((t) => Math.hypot(t.x - s.x, t.z - s.z) < s.r + 7).length;
        picks += m.wilds.picks(ix, iz).filter((f) => Math.hypot(f.x - s.x, f.z - s.z) < s.r + 7).length;
      }
      return { id: s.id, x: s.x, z: s.z, y: s.y, fx: s.fx, fz: s.fz, rough, trees, picks, grove: m.climate(s.x, s.z).grove, from: Math.hypot(s.x - m.player.x, s.z - m.player.z) };
    });
    // the levelled ground never reaches a lake's own: on every lake's bowl, shore and path the land is as the seed gave it
    let lakeGap = 0, looked = 0;
    for (const L of m.lakes(3500)) for (let k = 0; k < 150; k++) {
      const a = k * 0.61, d = L.rmax * 1.9 * ((k % 15) + 1) / 15, x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d;
      if (g.lakeT(x, z) > 1.65 || g.riverNear(x, z)) continue; // (a river cuts its mouth into a lake's shore: that is rivers, not shrines)
      looked++; lakeGap = Math.max(lakeGap, Math.abs(g.height(x, z) - m.rawHeight(x, z)));
    }
    let apart = Infinity;
    for (let i = 0; i < sites.length; i++) for (let j = i + 1; j < sites.length; j++) apart = Math.min(apart, Math.hypot(sites[i].x - sites[j].x, sites[i].z - sites[j].z));
    return { sites, lakeGap, looked, apart, stands: m.shrine.id, at: m.shrineStands, counts: m.counts() };
  });
  const first = await survey();
  expect(first.sites.length, 'there are shrine sites within 3.5 km').toBeGreaterThanOrEqual(3);
  expect(first.sites.some((s) => s.id === 'home'), 'one of them is by the home lake').toBe(true);
  for (const s of first.sites) {
    expect(s.rough, `site ${s.id} is level`).toBeLessThan(0.05);
    expect(s.trees + s.picks, `nothing grows on site ${s.id}`).toBe(0);
    if (s.id !== 'home') expect(s.grove, `site ${s.id} is in a blossom grove`).toBeGreaterThan(0.55);
  }
  expect(first.apart, 'no two sites are close').toBeGreaterThan(315);
  expect(first.looked).toBeGreaterThan(500);
  expect(first.lakeGap, 'no lake shore is changed by a shrine').toBe(0);
  // it stands at the nearest one: by the home lake to begin with
  const nearest = first.sites[0];
  expect(first.stands).toBe(nearest.id);
  expect(Math.hypot(first.at.x - nearest.x, first.at.z - nearest.z)).toBeLessThan(0.01);
  // go to a grove's site: it is there when you arrive, the very same shrine (nothing new is made)
  const grove = first.sites.find((s) => s.id !== nearest.id);
  await page.evaluate((s) => { const m = window.__meadow; m.travelTo(s.x + s.fx * 23, s.z + s.fz * 23, s.x, s.z); for (let i = 0; i < 30; i++) m.tick(1 / 30); m.ground.settle(m.player.x, m.player.z); m.wilds.settle(m.player.x, m.player.z); }, grove);
  const there = await page.evaluate(() => { const m = window.__meadow; return { stands: m.shrine.id, at: m.shrineStands, y: m.player.y, counts: m.counts() }; });
  expect(there.stands).toBe(grove.id);
  expect(Math.hypot(there.at.x - grove.x, there.at.z - grove.z)).toBeLessThan(0.01);
  expect(Math.abs(there.at.y - grove.y)).toBeLessThan(0.01);
  expect(Math.abs(there.y - grove.y), 'you stand on its level ground').toBeLessThan(0.3);
  expect(there.counts.objects, 'nothing was made or thrown away').toBe(first.counts.objects);
  // its hall is in the way there, and no longer where it stood before
  const blocked = await page.evaluate(([g, h]) => { const m = window.__meadow; return [m.blockedAt(g.x, g.z), m.blockedAt(h.x, h.z)]; }, [grove, nearest]);
  expect(blocked).toEqual([true, false]);
  // walking on from it, it stays while it is in sight, and has moved on once another site is nearer and this one far behind
  await page.evaluate((s) => { const m = window.__meadow; m.player.x = s.x + 100; m.player.z = s.z; for (let i = 0; i < 90; i++) m.tick(1 / 30); }, grove);
  expect(await page.evaluate(() => window.__meadow.shrine.id), 'still there from 100 m').toBe(grove.id);
  // the same sites after loading the world again
  const sign = (r) => r.sites.map((s) => [s.id, s.x.toFixed(3), s.z.toFixed(3), s.y.toFixed(3), s.fx.toFixed(4)].join(',')).sort().join(' ');
  await page.evaluate(() => { const m = window.__meadow; m.visitLake('home'); });
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  await step(page, 0.5);
  const again = await survey();
  expect(sign(again), 'the same sites after a reload').toBe(sign(first));
  expect(again.stands, 'and the shrine is at the one nearest where you are').toBe(again.sites[0].id);
  noErrors(errors);
});

test('ruins stand on their ground: no stone, tuft or leaf of 300 ruins hangs in the air', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const [SH, RU] = await Promise.all([import(url('/src/core/shape.js')), import(url('/src/world/ruins.js'))]);
    // the ruin sites near home, each ruin made on one of them (turned as world/landmarks.js turns it), plain and sandstone
    const sites = SH.sitesNear(window.__meadow.home.x, window.__meadow.home.z, 8000, 'ruin');
    const bad = [], kinds = {};
    let unheld = 0, stones = 0; // (what the laying rules themselves left with nothing under it: the last pass takes it away)
    for (let v = 0; v < 300; v++) {
      const s = sites[v % sites.length], cs = Math.cos(s.turn), sn = Math.sin(s.turn), y0 = s.y - 0.05;
      const m = RU.ruinFor(v, v % 3 === 2, { check: true, ground: (lx, lz) => SH.groundAt(s.x + lx * cs + lz * sn, s.z - lx * sn + lz * cs) - y0 });
      kinds[m.kind] = (kinds[m.kind] || 0) + 1;
      const f = m.floating;
      if (f.stones || f.tufts || f.leaves) bad.push({ v, kind: m.kind, ...f });
      unheld += m.unheld.stones; stones += m.dropped.of;
      m.group.traverse((o) => o.geometry && o.geometry.dispose());
    }
    return { sites: sites.length, kinds, bad: bad.slice(0, 8), nBad: bad.length, unheldShare: unheld / stones };
  });
  expect(r.sites, 'ruin sites near home').toBeGreaterThan(2);
  expect(Object.keys(r.kinds).length, 'every kind of ruin made').toBe(5);
  expect(r.bad, `${r.nBad} ruins with parts in the air`).toEqual([]);
  expect(r.unheldShare, 'the rules that lay the stones leave almost none on air').toBeLessThan(0.01);
  noErrors(errors);
});

// The buildings (world/ruinplan.js, masonry.js, decay.js, ruins.js), one type group at a time (each group's 100 numbers a
// type take most of a test's time): every stone held up as built and as fallen, inside the trails' ring, and they differ;
// then 24 drawn on real ruin sites, turned and on their slopes as world/landmarks.js puts them. Each type in its own
// biome's stone: the plains' types plain (the first two also sandstone, as they always were tested), the desert's sandy,
// the temple both.
const SANDY = { towerhouse: 'third', chapel: 'third', temple: 'half', gateway: 'all', courtyard: 'all' };
async function buildingsCheck(page, types) {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async ({ types, SANDY }) => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const [PL, MA, DE, SH, RU] = await Promise.all(['/src/world/ruinplan.js', '/src/world/masonry.js', '/src/world/decay.js', '/src/core/shape.js', '/src/world/ruins.js'].map((n) => import(url(n))));
    const sandyOf = (type, v) => ({ third: v % 3 === 2, half: v % 2 === 1, all: true })[SANDY[type]] || false;
    const out = { types: {} };
    for (const type of types) {
      const bad = [], looks = new Set(), parts = new Set(), ages = [], kept = [];
      let reach = 0, archesWhole = 0, archesMid = 0;
      for (let v = 0; v < 100; v++) {
        const plan = PL.planFor(v, sandyOf(type, v), type), st = MA.layMasonry(plan), S = plan.style;
        // as built, by the rule it was laid by and by the ruin's stricter one: nothing falls
        const built = MA.supportOf(plan, st).unheld, strict = MA.supportOf(plan, st, { keep: st.map(() => true), half: true }).unheld;
        // as fallen, at its own age: what is left all held
        const age = DE.ageOf(plan), ruin = DE.decay(plan, st, age), left = MA.supportOf(plan, st, { keep: ruin.keep, half: true }).unheld;
        if (built || strict || left) bad.push({ v, built, strict, left });
        ages.push(age); kept.push(ruin.keep.filter(Boolean).length / st.length);
        if (age > 0.4 && age < 0.7) { const a = {}; st.forEach((s, i) => { if (s.kind === 'voussoir') (a[s.arch] ||= []).push(ruin.keep[i]); }); for (const k of Object.values(a)) { archesMid++; if (k.every(Boolean)) archesWhole++; } }
        reach = Math.max(reach, plan.reach);
        plan.parts.forEach((p) => parts.add(p));
        looks.add([plan.parts.join('+'), S.masonry, S.arch, S.heavy, S.framed, S.band >= 0, S.buttress].join('|'));
      }
      out.types[type] = { bad, reach, looks: looks.size, parts: [...parts].sort(), age: [Math.min(...ages), Math.max(...ages)], kept: [Math.min(...kept), Math.max(...kept)], archesWhole, archesMid };
    }
    // drawn on real ruin sites, turned as world/landmarks.js turns them, on their slopes, as built and as fallen
    const sites = SH.sitesNear(window.__meadow.home.x, window.__meadow.home.z, 8000, 'ruin'), floating = [], shut = [], wrongGreen = [], low = [];
    let far = 0, blocksFar = 0, heaped = 0, drifts = 0, agedSandy = 0; const outline = { tris: 0, far: 0, low: -Infinity, short: [] }; const grown = { sods: 0, leaves: 0, tufts: 0, sapling: 0, stained: 0, lichen: 0 };
    const tris = (m) => { let n = 0; m.group.traverse((o) => { if (o.geometry) n += o.geometry.attributes.position.count / 3; }); return n; };
    for (let v = 0; v < 24; v++) {
      const s = sites[v % sites.length], cs = Math.cos(s.turn), sn = Math.sin(s.turn), y0 = s.y - 0.05, type = types[v % types.length], sandy = sandyOf(type, v);
      const opts = { type, check: 'list', age: v < 4 ? 0 : null, turn: s.turn, ground: (lx, lz) => SH.groundAt(s.x + lx * cs + lz * sn, s.z - lx * sn + lz * cs) - y0 };
      const m = RU.buildingFor(v, sandy, opts);
      if (m.floating.stones || m.floating.tufts || m.floating.leaves) floating.push({ v, type: m.kind, age: m.age, ...m.floating });
      // the weathering (step 4): nothing green on a building as it stood, nor in the desert; and the Low form the same ruin
      const gr = m.green; if ((v < 4 || sandy) && (gr.sods || gr.leaves || gr.sapling)) wrongGreen.push({ v, age: m.age, sandy, ...gr });
      if (v >= 4) for (const k of Object.keys(grown)) grown[k] += gr[k];
      // (step 5) sand blown against the desert's walls
      if (v >= 4 && sandy) { agedSandy++; drifts += gr.drifts; }
      if (v === 4 || v === 7) {
        const L = RU.buildingFor(v, sandy, { ...opts, low: true, check: false }), full = tris(m), lt = tris(L);
        low.push({ v, same: JSON.stringify([L.ruin, L.blocks]) === JSON.stringify([m.ruin, m.blocks]), share: +(lt / full).toFixed(2) });
        L.group.traverse((o) => o.geometry && o.geometry.dispose());
      }
      // (step 6) the far form: a few hundred triangles, inside the ring, its foot in the ground, as tall as what stands
      { const p = m.outline.geometry.attributes.position; let lo = Infinity, hi = -Infinity; outline.tris = Math.max(outline.tris, p.count / 3);
        for (let k = 0; k < p.count; k++) { outline.far = Math.max(outline.far, Math.hypot(p.getX(k), p.getZ(k))); lo = Math.min(lo, p.getY(k) - opts.ground(p.getX(k), p.getZ(k))); hi = Math.max(hi, p.getY(k)); }
        outline.low = Math.max(outline.low, lo); if (Math.abs(hi - m.height) > 0.8) outline.short.push({ v, type: m.kind, far: +hi.toFixed(2), height: +m.height.toFixed(2) });
        m.outline.geometry.dispose(); }
      m.group.traverse((o) => { if (!o.geometry) return; const p = o.geometry.attributes.position; for (let k = 0; k < p.count; k++) far = Math.max(far, Math.hypot(p.getX(k), p.getZ(k))); o.geometry.dispose(); });
      blocksFar = Math.max(blocksFar, ...m.blocks.map(([x, z, br]) => Math.hypot(x, z) + br));
      // each way in at the ground (doors, and arches that start at the foot of the wall) a way through for one 0.3 m
      // round (and some room): what the circles leave of it
      for (const run of m.plan.runs) for (const o of run.openings.filter((q) => (q.kind === 'door' || q.kind === 'arch') && (q.c0 || 0) <= 1)) {
        const g = MA.geometry(run);
        let free = [[o.u0, o.u1]];
        for (const [x, z, br] of m.blocks) { const [u, n] = g.un(x, z); if (Math.abs(n) >= br) continue; const h = Math.sqrt(br * br - n * n); free = free.flatMap(([a, b]) => (u + h <= a || u - h >= b ? [[a, b]] : [[a, Math.min(b, u - h)], [Math.max(a, u + h), b]].filter(([p, q]) => q > p))); }
        const width = Math.max(0, ...free.map(([a, b]) => b - a));
        if (width < 0.75) shut.push({ v, type: m.kind, age: +m.age.toFixed(2), run: run.id, kind: o.kind, wide: +(o.u1 - o.u0).toFixed(2), width: +width.toFixed(2) });
      }
      heaped += m.ruin.heaped;
    }
    Object.assign(out, { floating, far, blocksFar, heaped, shut, wrongGreen, grown, low, drifts, agedSandy, outline });
    return out;
  }, { types, SANDY });
  expect(Object.keys(r.types).sort(), 'the building types').toEqual([...types].sort());
  for (const [type, t] of Object.entries(r.types)) {
    expect(t.bad, `${type}s with stones on air`).toEqual([]);
    expect(t.reach, `${type}s stay inside the trails' ring`).toBeLessThanOrEqual(7.5);
    expect(t.looks, `${type}s of 100 numbers that look alike`).toBeGreaterThan(type === 'temple' || type === 'gateway' ? 55 : 70); // (the temple and gateway have fewer parts to vary)
    expect(t.age[0], `${type}s: none still whole`).toBeGreaterThan(0.25);
    expect(t.kept[1] - t.kept[0], `${type}s: some fairly whole, some nearly gone`).toBeGreaterThan(0.4);
    if (t.archesMid) {
      expect(t.archesWhole, `${type}s of middle age with an arch still standing`).toBeGreaterThan(0);
      expect(t.archesWhole, `${type}s of middle age: not every arch standing`).toBeLessThan(t.archesMid);
    }
    expect(t.parts, `${type} parts`).toEqual(BUILDING_PARTS[type]);
  }
  expect(r.floating, 'drawn on their sites, stones, grass or leaves on air').toEqual([]);
  expect(r.wrongGreen, 'turf, ivy or a sapling on a building as it stood or in the desert').toEqual([]);
  for (const l of r.low) { expect(l.same, `building ${l.v}: Low the same ruin (what stands, fell, blocks)`).toBe(true); expect(l.share, `building ${l.v}: Low's share of the triangles`).toBeLessThan(0.6); }
  expect(r.shut, 'ways in at the ground the circles that block the way leave too narrow').toEqual([]);
  expect(r.far, 'every stone, standing or fallen, inside the trails\' ring').toBeLessThan(8.5);
  expect(r.blocksFar, 'what blocks the way inside the ring').toBeLessThan(8.5);
  expect(r.outline.tris, 'the far form: a few hundred triangles').toBeLessThan(3000);
  expect(r.outline.far, 'the far form inside the ring').toBeLessThan(8.5);
  expect(r.outline.low, 'the far form reaches into the ground').toBeLessThan(-0.1);
  expect(r.outline.short, 'the far form as tall as what stands').toEqual([]);
  noErrors(errors);
  return r;
}
const BUILDING_PARTS = {
  towerhouse: ['turret', 'wing', 'yard'], chapel: ['apse', 'bell gable', 'buttresses', 'chancel', 'porch'],
  farmhouse: ['byre', 'loft', 'outshut', 'two stacks'], curtain: ['corner', 'gate', 'round towers'], gatehouse: ['curtain stubs', 'drum towers', 'guard rooms'], aqueduct: ['cutwaters', 'parapet', 'two tiers'],
  temple: ['cella', 'pediments'], gateway: ['flanking walls', 'passage rooms'], courtyard: ['portico', 'rooms', 'well'],
};

test('buildings and their ruins, the tower house and chapel: every stone held up, as built and as fallen, nothing on air on real sites, and they differ', async ({ page }) => {
  const r = await buildingsCheck(page, ['towerhouse', 'chapel']);
  expect(r.grown.sods, 'turf on the broken tops').toBeGreaterThan(300);
  expect(r.grown.leaves, 'ivy on the walls').toBeGreaterThan(2000);
  expect(r.grown.stained, 'stones stained under ledges and broken tops').toBeGreaterThan(200);
  expect(r.heaped, 'fallen stone lies about them').toBeGreaterThan(1000);
});

test('buildings and their ruins, the farmhouse, curtain wall, gatehouse and aqueduct: every stone held up, nothing on air, and they differ', async ({ page }) => {
  const r = await buildingsCheck(page, ['farmhouse', 'curtain', 'gatehouse', 'aqueduct']);
  expect(r.grown.sods, 'turf on the broken tops').toBeGreaterThan(300);
  expect(r.grown.leaves, 'ivy on the walls').toBeGreaterThan(2000);
  expect(r.heaped, 'fallen stone lies about them').toBeGreaterThan(1000);
});

test('buildings and their ruins, the temple, gateway and courtyard (the desert\'s): every stone held up, sand against the walls, nothing green in it', async ({ page }) => {
  const r = await buildingsCheck(page, ['temple', 'gateway', 'courtyard']);
  expect(r.agedSandy, 'aged desert buildings drawn').toBeGreaterThan(10);
  expect(r.drifts / r.agedSandy, 'sand drifted against the walls, on the average desert ruin').toBeGreaterThan(2);
  expect(r.heaped, 'fallen stone lies about them').toBeGreaterThan(600);
});

test('ruins in the world: each ruin site has its building, of its biome\'s types, made over frames; near, the building, far off its far form, never both', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const [SH, RU, PL, L, BI, QM] = await Promise.all(['/src/core/shape.js', '/src/world/ruins.js', '/src/world/ruinplan.js', '/src/world/landmarks.js', '/src/core/biome.js', '/src/systems/quality.js'].map((n) => import(url(n))));
    const m = window.__meadow, H = m.home, out = {};
    const sites = SH.sitesNear(H.x, H.z, 8000, 'ruin').sort((a, b) => Math.hypot(a.x - H.x, a.z - H.z) - Math.hypot(b.x - H.x, b.z - H.z));
    const groundOf = (s) => { const cs = Math.cos(s.turn), sn = Math.sin(s.turn), y0 = s.y - 0.05; return (lx, lz) => SH.groundAt(s.x + lx * cs + lz * sn, s.z - lx * sn + lz * cs) - y0; };
    // 1. as the world makes them (world/ruins.js siteBuilding, the call world/landmarks.js makes): of the biome's types, nothing on air
    const bad = [], types = {}, wrongType = [], blocks = {};
    for (const s of sites.slice(0, 40)) {
      const sandy = BI.biomesAt(s.x, s.z, s.y).desert > 0.5, it = RU.siteBuilding(s, sandy, groundOf(s), false, 'list'); let q; while (!(q = it.next()).done);
      const b = q.value, t = b.plan.type; types[t] = (types[t] || 0) + 1; blocks[s.id] = b.blocks.length;
      if (!(sandy ? PL.DESERT_TYPES : PL.PLAINS_TYPES).includes(t)) wrongType.push({ id: s.id, t, sandy });
      if (b.floating.stones || b.floating.tufts || b.floating.leaves) bad.push({ id: s.id, t, ...b.floating, list: undefined, tuftList: undefined });
      b.group.traverse((o) => o.geometry && o.geometry.dispose()); b.outline.geometry.dispose();
    }
    Object.assign(out, { sites: sites.length, types, wrongType, bad });
    // 2. in the world: the nearest ruin site with a good deal still standing, seen from 200 m: made over frames; then from 40 m, standing, blocking the way
    QM.setQuality('high');
    const s = sites.find((q) => blocks[q.id] > 5), form = () => L.landmarkForms().find((f) => f.id === s.id), go = (x, z) => { m.travelTo(x, z); m.tick(1); };
    go(s.x + 200, s.z);
    let ticks = 0; while (!form() && ticks < 900) { m.tick(1 / 30); ticks++; }
    go(s.x + 40, s.z); for (let i = 0; i < 3; i++) m.tick(1 / 30);
    out.made = { ticks, ...form() };
    // 3. 250 m off: its far form, not the building
    go(s.x + 250, s.z); for (let i = 0; i < 3; i++) m.tick(1 / 30); out.far = form();
    // 4. Low: made again, Low (from 100 m its far form)
    QM.setQuality('low'); m.tick(1 / 30); out.lowMeanwhile = !!form(); m.tick(1); ticks = 0; while ((!form() || !form().low) && ticks < 900) { m.tick(1 / 30); ticks++; }
    go(s.x + 40, s.z); for (let i = 0; i < 3; i++) m.tick(1 / 30); out.low = { ticks, ...form() };
    go(s.x + 120, s.z); for (let i = 0; i < 3; i++) m.tick(1 / 30); out.lowFar = form();
    QM.setQuality('high'); m.tick(1);
    // 5. a ruin still being made when you go away: dropped, nothing left standing or queued
    const s2 = sites.find((q) => Math.hypot(q.x - s.x, q.z - s.z) > 2000), f2 = () => L.landmarkForms().find((f) => f.id === s2.id);
    go(s2.x + 200, s2.z); out.queued = L.landmarksPending(s2.id);
    go(H.x, H.z); for (let i = 0; i < 3; i++) m.tick(1 / 30);
    out.left = { pending: L.landmarksPending(s2.id), standing: !!f2(), first: !!form() }; // (home's own dome and mill are being made again just then)
    // 6. arriving beside one (travelling to a place): there at once, blocking the way
    const s3 = sites.find((q) => blocks[q.id] > 5 && Math.hypot(q.x - s.x, q.z - s.z) > 2000 && Math.hypot(q.x - s2.x, q.z - s2.z) > 2000) || s2, f3 = () => L.landmarkForms().find((f) => f.id === s3.id);
    go(s3.x + 30, s3.z); out.arrived = f3() ? { near: f3().near, blocks: f3().blocks } : null;
    return out;
  });
  expect(r.sites, 'ruin sites within 8 km of home').toBeGreaterThan(5);
  expect(r.wrongType, 'each of its biome\'s types').toEqual([]);
  expect(Object.keys(r.types).length, 'several types among them').toBeGreaterThan(2);
  expect(r.bad, 'as the world makes them, nothing on air').toEqual([]);
  expect(r.made.ticks, 'made over several frames').toBeGreaterThan(3);
  expect(r.made, 'near: the building shows, all of it, not its far form, and it blocks the way').toMatchObject({ near: true, far: false, mixed: false, low: false });
  expect(r.made.blocks, 'it blocks the way').toBeGreaterThan(5);
  expect(r.far, '250 m off: its far form, not the building').toMatchObject({ near: false, far: true });
  expect(r.low, 'on Low it is made again, Low, and shows near').toMatchObject({ low: true, near: true, far: false });
  expect(r.lowFar, 'on Low its far form from 100 m').toMatchObject({ near: false, far: true });
  expect(r.queued, 'one being made').toBeGreaterThan(0);
  expect(r.left, 'gone away: dropped, nothing standing or queued').toEqual({ pending: 0, standing: false, first: false });
  expect(r.lowMeanwhile, 'going to Low, the old one stands until the new one is made').toBe(true);
  expect(r.arrived, 'arriving 30 m from one: there at once').toMatchObject({ near: true });
  expect(r.arrived.blocks, 'and blocking the way').toBeGreaterThan(5);
  noErrors(errors);
});
