// Lakes from the seed: where they are, their water, the frozen ones, and finding your way back.
import { test, expect } from './harness.js';
import { open, step, noErrors } from './helpers.js';
import { SPOTS } from './spots.js';

/** The nearest lake that is ice all the year: only the far north and the far south have them, so you are taken there (some 12 km). */
const icyLake = (page) => page.evaluate(([x, z]) => { const m = window.__meadow; m.travelTo(x, z); const L = m.lakes(2500).find((q) => q.frozen); return L ? { id: L.id, x: L.x, z: L.z, rmax: L.rmax } : null; }, SPOTS.ice);

test('lakes lie all over the land: each in its own bowl, apart from its neighbours, the same for the same seed', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const look = () => page.evaluate(() => {
    const m = window.__meadow, g = m.geo, lakes = m.lakes(3000);
    let dry = 0, shoreUnder = 0, tooClose = 0;
    for (const L of lakes) {
      if (g.height(L.x, L.z) > -1) dry++;                                   // the middle is under water
      for (let a = 0; a < 6.28; a += 0.4) if (g.height(L.x + Math.cos(a) * L.rmax * 1.7, L.z + Math.sin(a) * L.rmax * 1.7) < 0.2) shoreUnder++; // and well outside the shore is dry land
    }
    for (let i = 0; i < lakes.length; i++) for (let j = i + 1; j < lakes.length; j++) if (Math.hypot(lakes[i].x - lakes[j].x, lakes[i].z - lakes[j].z) < 1.7 * (lakes[i].rmax + lakes[j].rmax)) tooClose++;
    const others = lakes.filter((L) => L.id !== 'home');
    return { long: others.filter((L) => L.long > 0.25).length, round: others.filter((L) => L.long < 0.06).length, small: others.filter((L) => L.r < 16).length, big: others.filter((L) => L.r > 28).length, ringed: others.filter((L) => L.ring).length, bare: others.filter((L) => L.beach < 0.4).length, n: lakes.length, frozen: lakes.filter((L) => L.frozen).length, dry, shoreUnder, tooClose, names: new Set(lakes.map((L) => L.name)).size, key: JSON.stringify(lakes.map((L) => [L.id, L.x, L.z, L.r, L.name])) };
  });
  const a = await look();
  expect(a.n, 'plenty of lakes within three kilometres (part of that is sea)').toBeGreaterThan(25);
  expect(a.frozen, 'none of them ice all the year: home is in mild country').toBe(0);
  expect(a.dry).toBe(0);
  expect(a.shoreUnder).toBe(0);
  expect(a.tooClose, 'no two bowls touch').toBe(0);
  expect(a.names, 'with a spread of names').toBeGreaterThan(20);
  // and no two alike: long ones and round ones, ponds and broad waters, some with no beach; away from home they are wild (no path round them)
  for (const kind of ['long', 'round', 'small', 'big', 'bare']) expect(a[kind], `some lakes are ${kind}`).toBeGreaterThan(2);
  expect(a.ringed, 'only the home lake has a path round it').toBeLessThanOrEqual(1);
  // in the far north some are, the coldest of them
  const cold = await page.evaluate(async ([x, z]) => { const SH = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/core/shape.js'))), L = SH.lakesNear(x, z, 2000), mean = (l) => l.reduce((a, q) => a + SH.lakeChill(q), 0) / l.length || 0; return { n: L.length, frozen: L.filter((q) => q.frozen).length, ice: mean(L.filter((q) => q.frozen)), water: mean(L.filter((q) => !q.frozen)) }; }, SPOTS.ice);
  expect(cold.frozen, 'lakes of the far north that are ice all the year: ' + JSON.stringify(cold)).toBeGreaterThan(1); expect(cold.ice, 'they lie colder than the others').toBeGreaterThan(cold.water);
  await open(page, 'weather=clear&season=summer', '#12');
  expect((await look()).key, 'the same lakes on another visit').toBe(a.key);
  await open(page, 'seed=5&weather=clear&season=summer', '#12');
  expect((await look()).key, 'other lakes in another world').not.toBe(a.key);
  noErrors(errors);
});

test('going to a lake: its water is there, you can fish it, and visiting many leaves nothing behind', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  await page.evaluate(() => { window.__meadow.pack.add('rod'); });
  const lakes = await page.evaluate(() => window.__meadow.lakes(2500).filter((L) => L.id !== 'home'));
  const openLake = lakes[0];
  // an open lake: water is drawn for it, you stand dry on its shore, and a cast is on offer
  const there = await page.evaluate((id) => { const m = window.__meadow, ok = m.visitLake(id); for (let i = 0; i < 20; i++) m.tick(1 / 30); return { ok, water: m.waterLakes(), dry: m.geo.walkable(m.player.x, m.player.z) }; }, openLake.id);
  expect(there.ok).toBe(true);
  expect(there.water).toContain(openLake.id);
  expect(there.water.length).toBeLessThanOrEqual(4);
  expect(there.dry).toBe(true);
  expect(await page.evaluate((L) => window.__meadow.geo.walkable(L.x, L.z), openLake), 'you cannot walk on open water').toBe(false);
  // walk down to the water's edge, facing the lake
  await page.evaluate((L) => { const m = window.__meadow, g = m.geo; for (let k = 0; k < 400; k++) { const d = Math.hypot(L.x - m.player.x, L.z - m.player.z), nx = m.player.x + (L.x - m.player.x) / d * 0.15, nz = m.player.z + (L.z - m.player.z) / d * 0.15; if (!g.walkable(nx, nz) || g.height(nx, nz) < 0.3) break; m.player.x = nx; m.player.z = nz; } m.player.slide = null; m.player.rot = Math.atan2(L.x - m.player.x, L.z - m.player.z); m.camState.yaw = Math.atan2(m.player.x - L.x, m.player.z - L.z); }, openLake);
  await step(page, 0.6);
  expect((await page.evaluate(() => window.__meadow.actions())).map((a) => a.id), 'fishing works at any lake').toContain('fish-cast');
  // visit lake after lake: the sheets of water are lent out, never added to
  const tour = await page.evaluate((ids) => {
    const m = window.__meadow, counts = [];
    // (a first round fills the pools, which build what they lend as it is first needed; then two rounds are counted)
    for (let round = 0; round < 3; round++) { for (const id of ids) { m.visitLake(id); for (let i = 0; i < 200; i++) m.ground.update(m.player.x, m.player.z); for (let i = 0; i < 5; i++) m.tick(1 / 30); } if (round) counts.push(m.counts().objects); }
    return counts;
  }, lakes.slice(0, 6).map((L) => L.id));
  expect(tour[1], 'a second round of the same lakes adds no objects').toBe(tour[0]);
  // a lake of the far north is ice in midsummer: you can walk out onto it
  const frozen = await icyLake(page); expect(frozen, 'a frozen lake').not.toBeNull();
  expect(await page.evaluate((L) => window.__meadow.geo.walkable(L.x, L.z), frozen), 'it bears your weight').toBe(true);
  noErrors(errors);
});

test('the world remembers where you were, and the lake command takes you to a lake', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  // the lakes command names the lakes about you; lake <n> takes you to that one's shore
  const rows = (await page.evaluate(() => window.__meadow.command('lakes'))).split('\n');
  expect(rows.length).toBeGreaterThan(3);
  expect(rows[0]).toContain('Stillwater');
  const second = rows[2];
  await page.evaluate(() => window.__meadow.command('lake 3'));
  await step(page, 0.3);
  const at = await page.evaluate(() => { const m = window.__meadow, L = m.lakes(400)[0]; return { x: m.player.x, z: m.player.z, lake: L.name, far: L.far }; });
  expect(second).toContain(at.lake);
  expect(at.far).toBeLessThan(40);
  // leave and come back: you are where you were
  await page.evaluate(() => window.__meadow.travelTo(window.__meadow.player.x, window.__meadow.player.z));
  await page.reload();
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  const back = await page.evaluate(() => ({ x: window.__meadow.player.x, z: window.__meadow.player.z }));
  expect(Math.hypot(back.x - at.x, back.z - at.z)).toBeLessThan(2);
  // and `?at=` in the address starts you at a spot of your choosing
  const spot = await page.evaluate(() => { const g = window.__meadow.geo; for (let d = 500; d < 900; d += 9) for (let a = 0; a < 6.28; a += 0.5) { const x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d); if (g.walkable(x, z)) return { x, z }; } return null; });
  await open(page, `at=${spot.x},${spot.z}&weather=clear`, '#12');
  const start = await page.evaluate(() => ({ x: window.__meadow.player.x, z: window.__meadow.player.z }));
  expect(Math.hypot(start.x - spot.x, start.z - spot.z)).toBeLessThan(2);
  noErrors(errors);
});

test('every lake has its own reeds and lilies, and the ducks and the heron are at the lake you are at', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const survey = () => page.evaluate(() => {
    const m = window.__meadow, lakes = m.lakes(2500).filter((L) => L.id !== 'home');
    return lakes.map((L) => Object.assign({ id: L.id, frozen: L.frozen, beach: L.beach }, m.lakeLife(L.id)));
  });
  const a = await survey();
  expect(a.filter((L) => L.reeds > 0).length, 'nearly every lake has reeds').toBeGreaterThan(a.length * 0.8);
  expect(a.filter((L) => L.pads > 0).length, 'many have lilies').toBeGreaterThan(a.length * 0.3);
  const lush = a.filter((L) => L.beach < 0.5), mean = (list, k) => list.reduce((s, L) => s + L[k], 0) / list.length;
  expect(lush.length).toBeGreaterThan(2);
  // the home lake has its own like any other, drawn with the rest
  const home = await page.evaluate(() => { const m = window.__meadow; return { own: m.lakeLife('home'), drawn: m.life() }; });
  expect(home.own.reeds).toBeGreaterThan(120);
  expect(home.own.pads).toBeGreaterThan(10);
  expect(home.drawn.lake).toBe('home');
  expect(home.drawn.reeds).toBeGreaterThanOrEqual(home.own.reeds);
  expect(home.drawn.dropped).toBe(0);
  // go to a pond with lilies: the ducks are on its water
  const pond = a.filter((L) => L.pads > 5)[0];
  const there = await page.evaluate((id) => {
    const m = window.__meadow, g = m.geo; m.visitLake(id);
    for (let i = 0; i < 30; i++) m.tick(1 / 30);
    const L = m.lakes(300).find((q) => q.id === id), ducks = m.ducks().ducks;
    return { life: m.life(), afloat: ducks.filter((d) => Math.hypot(d.x - L.x, d.z - L.z) < L.rmax && g.height(d.x, d.z) < 0).length, of: ducks.length };
  }, pond.id);
  expect(there.life.lake).toBe(pond.id);
  expect(there.afloat, 'all the ducks are afloat on this lake').toBe(there.of);
  expect(there.life.reeds).toBeGreaterThan(0);
  expect(there.life.dropped).toBe(0);
  // lake after lake, twice round: nothing piles up, nothing goes undrawn
  const tour = await page.evaluate((ids) => {
    const m = window.__meadow, counts = [];
    let dropped = 0;
    for (let round = 0; round < 3; round++) { for (const id of ids) { m.visitLake(id); for (let i = 0; i < 200; i++) m.ground.update(m.player.x, m.player.z); for (let i = 0; i < 5; i++) m.tick(1 / 30); dropped += m.life().dropped; } counts.push(m.counts()); }
    return { counts, dropped };
  }, a.slice(0, 6).map((L) => L.id));
  expect(tour.dropped).toBe(0);
  expect(tour.counts[2]).toEqual(tour.counts[1]);
  // in dry country the lakes lie in sand, with thin reeds
  await page.evaluate(([x, z]) => window.__meadow.travelTo(x, z), SPOTS.desert); const dry = (await survey()).filter((L) => L.beach > 1.2);
  expect(dry.length, 'lakes with a wide beach in the desert').toBeGreaterThan(2);
  expect(mean(lush, 'reeds'), 'reed beds are thick in lush country, thin by the desert').toBeGreaterThan(mean(dry, 'reeds') * 1.5);
  // a lake that is ice all the year has no lilies, and the ducks do not follow you there
  const ice = await icyLake(page); expect(ice, 'a frozen lake').not.toBeNull();
  const cold = await page.evaluate((id) => { const m = window.__meadow; m.visitLake(id); for (let i = 0; i < 30; i++) m.tick(1 / 30); const L = m.lakes(300).find((q) => q.id === id); return { life: m.life(), own: m.lakeLife(id), onIce: m.ducks().ducks.filter((d) => Math.hypot(d.x - L.x, d.z - L.z) < L.rmax).length }; }, ice.id);
  expect(cold.life.lake).toBe(ice.id);
  expect(cold.own.pads, 'no lilies on ice').toBe(0);
  expect(cold.onIce).toBe(0);
  // and each lake's are the same on another visit
  // (the game reopens where you last stood: go home first; and compare the lakes seen both times)
  await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x, m.spawn.z); });
  await open(page, 'weather=clear&season=summer', '#12');
  const again = new Map((await survey()).map((L) => [L.id, L.key])), both = a.filter((L) => again.has(L.id));
  expect(both.length).toBeGreaterThan(10);
  expect(both.every((L) => again.get(L.id) === L.key), 'the same reeds and lilies every time').toBe(true);
  noErrors(errors);
});

test('islands: some of the bigger wild lakes have one, dry land off the deep middle with grass and a tree on it, the same for the same seed', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#12');
  const r = await page.evaluate(async () => {
    const url = (name) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(name));
    const SH = await import(url('/src/core/shape.js')), m = window.__meadow, H = m.home;
    const lakes = SH.lakesNear(H.x, H.z, 3000), isles = lakes.filter((L) => L.isle);
    let badMiddle = 0, notDry = 0, inShore = 0, onSettled = 0;
    for (const L of isles) {
      const I = L.isle;
      if (SH.height(L.x, L.z) > -1) badMiddle++;                         // the lake's middle stays deep
      if (SH.height(I.x, I.z) < 1 || !SH.onIsland(I.x, I.z)) notDry++;  // the island's middle is dry land
      for (let a = 0; a < 6.28; a += 0.3) { const p = SH.islePoint(I, a, I.shore * 1.3); if (L.t(p.x, p.z) > 0.95) inShore++; } // water all round it
      if (L.settled || L === SH.HOME) onSettled++;
    }
    // a tree on each (the woods of the square its middle is in)
    const W = await import(url('/src/world/wilds.js')), S = 57.6;
    let bare = 0;
    for (const L of isles) if (!W.growSquare(Math.floor(L.isle.x / S), Math.floor(L.isle.z / S)).some((t) => Math.hypot(t.x - L.isle.x, t.z - L.isle.z) < L.isle.r)) bare++;
    return { n: isles.length, of: lakes.length, badMiddle, notDry, inShore, onSettled, bare };
  });
  expect(r.n, 'islands within three kilometres').toBeGreaterThanOrEqual(4);
  expect(r.n).toBeLessThan(r.of / 2);
  expect(r.badMiddle).toBe(0);
  expect(r.notDry).toBe(0);
  expect(r.inShore, 'water all round each').toBe(0);
  expect(r.onSettled, 'none at home or a settled lake').toBe(0);
  expect(r.bare, 'a tree on each').toBe(0);
  noErrors(errors);
});

test('a lake from the air: the ground drawn coarse does not lie across its water, no blue is painted beyond its shore, and it is there from far off', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  const r = await page.evaluate(async () => {
    const own = (f) => import(performance.getEntriesByType('resource').map((e) => e.name).find((q) => q.includes('/src/' + f))), T = await own('world/tilefill.js'), S = await own('core/shape.js');
    const part = T.tileArrays(true), lakes = [S.HOME, ...S.lakesNear(160, 1200, 1500).slice(0, 5)], out = { ends: lakes.map((L) => +T.waterEnd(L).toFixed(3)) }, N = 48, V = N + 1;
    const inside = (x, z, a, b, c) => { const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-7) return null; const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (z - a[1])) / d, v = ((b[0] - a[0]) * (z - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 ? [1 - u - v, u, v] : null; };
    for (const lv of [2, 3, 4]) {
      const s = T.tileSize(lv), cs = s / N; let wet = 0, hidden = 0, dry = 0, blue = 0, holes = 0;
      for (const L of lakes) {
        const by = new Map(); // (spots over the lake and round it, by the tile they lie on)
        for (let a = 0; a < 60; a++) for (let q = 1; q <= 24; q++) { const t = q / 16, p = L.point(a / 60 * Math.PI * 2, t); if ((t > 0.93 && t < 1) || (L.isle && t < 0.93)) continue; const k = Math.floor(p.x / s) + ':' + Math.floor(p.z / s); (by.get(k) || by.set(k, []).get(k)).push([p.x, p.z, t]); }
        for (const [k, spots] of by) {
          const [ix, iz] = k.split(':').map(Number), it = T.fillTile(part, lv, ix, iz); while (!it.next().done);
          const at = (i, j) => { const o = (j * V + i) * 3; return [part.pos[o], part.pos[o + 2], part.pos[o + 1], part.clm[o + 2]]; };
          for (const [x, z, t] of spots) {
            const X = x - ix * s, Z = z - iz * s, ci = Math.floor(X / cs), cj = Math.floor(Z / cs); let w = null, tri = null;
            for (let g = 0; g <= 2 && !w; g++) for (let j = Math.max(0, cj - g); j <= Math.min(N - 1, cj + g) && !w; j++) for (let i = Math.max(0, ci - g); i <= Math.min(N - 1, ci + g) && !w; i++) for (const T3 of [[at(i, j), at(i + 1, j), at(i, j + 1)], [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]]) if ((w = inside(X, Z, ...T3))) { tri = T3; break; }
            if (!w) { holes++; continue; }
            const mix = (n) => w[0] * tri[0][n] + w[1] * tri[1][n] + w[2] * tri[2][n];
            if (t < 0.96) { wet += t; if (mix(2) > 0.02) hidden += t; } else { dry += t; if (mix(3) > 0.5) blue += t; }
          }
        }
      }
      out[cs.toFixed(1)] = { hidden: +(hidden / wet).toFixed(4), blue: +(blue / dry).toFixed(4), holes };
    }
    // and from a kilometre and more, where its paint on the ground is all there is of it: is there any in its middle?
    const many = S.lakesNear(160, 1200, 3600).filter((L) => S.seaAt(L.x, L.z) < 0.01).slice(0, 40); out.many = many.length; out.small = many.filter((L) => L.rmax < 28).length;
    for (const lv of [4, 5, 6]) {
      const s = T.tileSize(lv), cs = s / N, by = new Map(); let seen = 0, lost = 0; for (const L of many) { const k = Math.floor(L.x / s) + ':' + Math.floor(L.z / s); (by.get(k) || by.set(k, []).get(k)).push(L); }
      for (const [k, list] of by) {
        const [ix, iz] = k.split(':').map(Number), it = T.fillTile(part, lv, ix, iz); while (!it.next().done);
        const at = (i, j) => { const o = (j * V + i) * 3; return [part.pos[o], part.pos[o + 2], part.pos[o + 1], part.clm[o + 2]]; };
        for (const L of list) {
          const X = L.x + 0.3 - ix * s, Z = L.z + 0.2 - iz * s, ci = Math.floor(X / cs), cj = Math.floor(Z / cs); let w = null, tri = null;
          for (let g = 0; g <= 2 && !w; g++) for (let j = Math.max(0, cj - g); j <= Math.min(N - 1, cj + g) && !w; j++) for (let i = Math.max(0, ci - g); i <= Math.min(N - 1, ci + g) && !w; i++) for (const T3 of [[at(i, j), at(i + 1, j), at(i, j + 1)], [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]]) if ((w = inside(X, Z, ...T3))) { tri = T3; break; }
          if (!w) lost++; else if (w[0] * tri[0][3] + w[1] * tri[1][3] + w[2] * tri[2][3] > 0.5) seen++;
        }
      }
      out['far' + cs.toFixed(0)] = { seen: +(seen / many.length).toFixed(3), lost };
    }
    return out;
  });
  const say = JSON.stringify(r); for (const e of r.ends) { expect(e, say).toBeGreaterThan(0.9); expect(e, say).toBeLessThan(1.05); }
  for (const cs of ['4.8', '9.6', '19.2']) { expect(r[cs].holes, 'every spot has ground under it: ' + say).toBe(0); expect(r[cs].hidden, 'water under the ground (18 % at 19.2 m before): ' + say).toBeLessThan(0.02); expect(r[cs].blue, 'land painted as water (11 % before): ' + say).toBeLessThan(0.045); }
  expect(r.small, 'small ones among them: ' + say).toBeGreaterThan(8); for (const cs of ['far19', 'far38', 'far77']) { expect(r[cs].lost, 'ground under each: ' + say).toBe(0); expect(r[cs].seen, 'blue in its middle (of small ones a twentieth, before the corner nearest it went there): ' + say).toBeGreaterThan(0.85); }
  expect(errors).toEqual([]);
});
