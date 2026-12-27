// The whole game in one go (docs/around-the-world.md): can it be won? First by the book: all that can be made comes in the end out of
// the land, and no tool and no station is asked for before it can be had. Then by doing it: from bare goods through every station to the
// eight sections, the flight, and the first minute on the next planet, with what was brought along.
import { test, expect } from './harness.js';
import { open, step, noErrors } from './helpers.js';

/** In the page: `await __mod('systems/recipes.js')` gives the game's own copy of a module (not a second one, should the server have stamped its address). */
const modules = (page) => page.addInitScript(() => {
  performance.setResourceTimingBufferSize(4000);
  window.__mod = (...names) => { const all = performance.getEntriesByType('resource').map((e) => e.name); return Promise.all(names.map((n) => import(all.find((u) => u.includes('/src/' + n)) || '/src/' + n))); };
});

test('the whole game, by the book: everything comes out of the land in the end, and nothing asks for what cannot be had before it', async ({ page }) => {
  await modules(page);
  const errors = await open(page, 'weather=clear');
  const r = await page.evaluate(async () => {
    const [R, B, K, I, G, T] = await window.__mod('systems/recipes.js', 'systems/build.js', 'features/rocket.js', 'systems/items.js', 'core/goods.js', 'features/gather.js');
    const known = (id) => !!(I.ITEM[id] || I.TOOL[id] || id === 'fish'), all = R.recipes(), odd = [], land = new Set([...Object.keys(G.GOODS), 'berries']); // (and berries, from the bushes)
    for (const q of all) for (const id in q.cost) { if (!known(id)) odd.push(`${q.id} asks for ${id}`); if (!(q.cost[id] > 0)) odd.push(`${q.id}: ${q.cost[id]} ${id}`); }
    for (const q of all) { const w = R.rawOf(R.costOf(q)); for (const id in w.raw) if (!land.has(id) && id !== 'fish' && !I.TOOL[id]) odd.push(`${q.id} comes to ${id}, which nothing gives`); }
    // by hand you have what gives way to bare hands; then whatever that lets you make, and so on, till nothing new comes
    const hard = new Set(Object.keys(G.GOODS).filter((id) => T.takenWith(id).hard)), got = new Set([...land].filter((id) => !hard.has(id))), at = new Set(['hand', 'fire']), done = new Set(), order = []; got.add('fish');
    for (let more = true; more;) {
      more = false;
      for (const q of all) {
        if (done.has(q.id) || !at.has(q.at) || !Object.keys(R.costOf(q)).every((id) => got.has(id))) continue;
        if (q.id.startsWith('rocket-') && !K.partOf(q.id.slice(7)).after.every((p) => done.has('rocket-' + p))) continue;
        done.add(q.id); order.push(q.id); more = true; if (q.place) at.add(q.place); if (I.TOOL[q.id]) got.add(q.id); for (const id in q.gives || {}) got.add(id);
        if (I.TOOL[q.id] && I.TOOL[q.id].grade === 2) for (const id of hard) if (T.takenWith(id).work === I.TOOL[q.id].work) got.add(id);
      }
    }
    const rocket = Object.fromEntries(K.PARTS.map((p) => [p.id, R.rawOf(p.cost)])), units = Object.values(rocket).reduce((n, w) => n + Object.values(w.raw).reduce((a, b) => a + b, 0), 0);
    return { odd, never: all.map((q) => q.id).filter((id) => !done.has(id)), kinds: B.buildKinds().filter((k) => k !== 'fire' && !done.has(k)), sections: K.PARTS.length, units, hours: Math.round(Object.values(rocket).reduce((n, w) => n + w.hours, 0)), order, hard: [...hard] };
  });
  const say = JSON.stringify(r);
  expect(r.odd, 'every cost is of things there are: ' + say).toEqual([]);
  expect(r.never, 'everything can be made, one thing after the other: ' + say).toEqual([]);
  expect(r.kinds, 'and all that can be built, too').toEqual([]);
  expect(r.sections).toBe(8);
  expect(r.units, 'the rocket is a great deal of work, but not more than the days allow: ' + say).toBeGreaterThan(700); expect(r.units).toBeLessThan(1600);
  noErrors(errors);
});

test('the whole game, played: bare goods, every station, eight sections, an engine that fails once, the flight, and a new planet with what you brought', async ({ page }) => {
  await modules(page);
  const errors = await open(page, 'weather=clear');
  // ── a place for it, and the stations about it, each paid for and set where it may stand ──
  const site = await page.evaluate(async () => {
    const [B, N] = await window.__mod('systems/build.js', 'systems/needs.js'), m = window.__meadow; N.setCalm(true); // (weeks go by in a second here: nobody eats)
    const rings = function* (x, z, from, to, gap) { for (let r = from; r <= to; r += gap) for (let i = 0, n = Math.max(8, Math.round(6.283 * r / gap)); i < n; i++) yield [x + Math.cos(i / n * 6.283) * r, z + Math.sin(i / n * 6.283) * r, r]; };
    let pad = null, tried = 0;
    for (const [x, z, r] of rings(m.home.x, m.home.z, 40, 900, 12)) {
      if (!B.canStand('pad', x, z).ok) continue; m.travelTo(x, z); m.tick(1 / 30); if (++tried > 25) break; // (its trees are known only when you are there)
      if (B.canStand('pad', x, z).ok) { pad = { x, z, r }; break; }
    }
    if (!pad) return { pad, tried };
    const you = { x: pad.x + 13, z: pad.z }; m.travelTo(you.x, you.z); for (let i = 0; i < 20; i++) m.tick(1 / 30);
    const G = (window.__game = { land: {}, hours: 0, you });
    /** So much of a thing, from the land. */
    G.fromLand = (id, n) => { G.land[id] = (G.land[id] || 0) + n; for (let left = n; left > 0;) { const k = B.giveHere(id, left); if (!k) throw new Error('No room left for ' + id); left -= k; } };
    /** Set something down near you, where it may stand; what it costs is paid. */
    G.put = (kind) => {
      const K = B.builtKind(kind), why = {}; if (K.cost && !B.payHere(K.cost)) throw new Error('Not paid: ' + kind);
      for (const [x, z] of kind === 'pad' ? [[pad.x, pad.z]] : rings(you.x, you.z, 3, 27, 1.5)) {
        const s = kind !== 'pad' && Math.hypot(x - pad.x, z - pad.z) < 8 + K.r ? { why: 'kept for the launch site' } : B.canStand(kind, x, z); if (s.ok) return B.setDown(kind, x, z, 0); why[s.why] = (why[s.why] || 0) + 1;
      }
      throw new Error('Nowhere to put the ' + kind + ': ' + JSON.stringify(why));
    };
    return { pad, tried };
  });
  expect(site.pad, 'level ground for the launch site within a kilometre of home: ' + JSON.stringify(site)).not.toBeNull();
  const built = await page.evaluate(async () => {
    const [R, W, B, K, C] = await window.__mod('systems/recipes.js', 'features/workshop.js', 'systems/build.js', 'features/rocket.js', 'systems/clock.js'), m = window.__meadow, G = window.__game;
    /** The stations work till all is done, and you take it. */
    G.work = () => {
      for (let i = 0; B.built().some((it) => it.jobs && it.jobs.length); i++) { if (i > 400) throw new Error('Never done: ' + JSON.stringify(W.workshopView().filter((s) => s.jobs && s.jobs.length))); C.setDays(C.daysGone() + 0.125); G.hours += 3; m.tick(1 / 30); }
      for (const it of B.built()) if (it.out && Object.keys(it.out).length) W.fetchFrom(it);
    };
    G.need = (cost) => { for (let i = 0; i < 12; i++) { const short = B.shortOf(cost), ids = Object.keys(short); if (!ids.length) return; for (const id of ids) G.make(id, short[id]); } throw new Error('Never enough: ' + JSON.stringify(B.shortOf(cost))); };
    /** So much of a thing: out of the land, or made from what it is made of. */
    G.make = (id, n) => {
      const r = R.madeBy(id); if (!r) { G.fromLand(id, n); return; }
      for (let left = Math.ceil(n / r.gives[id]); left > 0;) {
        const k = Math.min(left, 20); G.need(W.costHere(r, k)); if (r.at === 'fire') { B.payHere(W.costHere(r, k)); B.giveHere(id, k * r.gives[id]); left -= k; continue; } // (cooking has a test of its own: tests/needs.spec.js)
        const why = W.order(r.id, k); if (why) throw new Error(`${r.name}: ${why}`); G.work(); left -= k;
      }
    };
    G.station = (kind) => { G.need(B.builtKind(kind).cost); return G.put(kind); };
    for (const k of ['bench', 'chest', 'chest', 'chest', 'furnace', 'machineshop', 'still', 'lab', 'windmill', 'windmill', 'splitter', 'pad']) G.station(k);
    // the sections in their order, up to the engine
    const day0 = C.daysGone(), sect = (id) => { const p = K.partOf(id); G.need(p.cost); const why = W.order('rocket-' + id, 1); if (why) throw new Error(`${p.name}: ${why}`); G.work(); };
    G.sect = sect; for (const id of ['pad', 'hull', 'tanks', 'engine']) sect(id);
    G.need(Object.assign({}, K.MEND, { fuel: K.TRY.fuel })); return { state: K.rocketState(), day: +(C.daysGone() - day0).toFixed(1), stands: B.built().length, land: G.land };
  });
  expect(built.state.done, JSON.stringify(built)).toEqual(['pad', 'hull', 'tanks', 'engine']); expect(built.stands).toBe(12);
  // ── the first try of the engine fails, and costs a day and what mending takes; the second is good ──
  const days = () => page.evaluate(async () => (await window.__mod('systems/clock.js'))[0].daysGone()), tries = () => page.evaluate(() => { const r = window.__meadow.rocket; return { tries: r.tries, good: r.good, broken: r.broken, trying: r.trying }; });
  const before = await days(); expect(await page.evaluate(async () => (await window.__mod('features/rocket.js'))[0].tryEngine({ bad: true }))).toBeNull();
  await step(page, 20); expect(await tries()).toMatchObject({ tries: 1, good: 0, broken: false, trying: false }); expect(await days(), 'a day is gone').toBeGreaterThan(before + 0.99);
  await page.evaluate(async () => { const [K] = await window.__mod('features/rocket.js'); window.__game.need(K.TRY); return K.tryEngine({ bad: false }); }); await step(page, 15); expect(await tries()).toMatchObject({ tries: 2, good: 1, trying: false });
  // ── the rest, and what you want to take along ──
  const ready = await page.evaluate(async () => {
    const [K, P] = await window.__mod('features/rocket.js', 'systems/pack.js'), G = window.__game; for (const id of ['shield', 'guidance', 'cabin', 'fuel']) G.sect(id);
    for (const q of P.packSlots().slice()) if (q && q.type === 'item') P.takeMany('item', q.key, q.n); G.fromLand('grain', 12); G.fromLand('flax', 5); P.addMany('item', 'bread', 3);
    return { state: K.rocketState(), land: G.land, hours: G.hours };
  });
  expect(ready.state, 'the ship stands').toMatchObject({ ready: true, broken: false, good: 1 }); expect(ready.state.done.length).toBe(8);
  // ── away: each part hurried as a player may, to the last page; and on to another planet ──
  const world = await page.evaluate(() => window.__meadow.seed), day = await days(); expect(day, 'long before the rock').toBeLessThan(75);
  await page.evaluate(() => { window.__mod('features/rocket.js').then(([K]) => K.startLaunch()); });
  // (the game fetches the launch only when you climb in: before that it is not asked for, or there would be two of it)
  const view = () => page.evaluate(async () => { if (!performance.getEntriesByType('resource').some((e) => e.name.includes('/src/features/launch.js'))) return null; const [L] = await window.__mod('features/launch.js'), v = L.launchView(); if (v && !v.ending) v.skip(); return v && { at: v.at, ending: v.ending }; });
  const seen = new Set(); let v = null; for (let i = 0; i < 240; i++) { v = await view(); if (v) seen.add(v.at); if (v && v.ending) break; await step(page, 0.4); await page.waitForTimeout(250); }
  expect(v && v.ending, 'the last page: ' + [...seen].join(' ')).toBe(true); await expect(page.locator('.la-page h2')).toContainText('You left on day');
  await page.evaluate(() => { window.__old = true; }); await page.locator('.la-page [data-do=fly]').click();
  await page.waitForFunction(() => !window.__old && window.__meadow && window.__meadow.player, null, { timeout: 150000 }); await step(page, 1);
  const there = await page.evaluate(async () => { const m = window.__meadow, [C] = await window.__mod('systems/clock.js'); return { seed: m.seed, day: C.dayNow(), pack: m.pack.view().filter(Boolean).map((q) => [q.key, q.n]), rocket: m.rocket.done.length, built: m.built().length }; });
  const say = JSON.stringify(there); expect(there.seed, 'another world: ' + say).not.toBe(world); expect(there.day, 'its first day').toBe(1); expect(there.rocket + there.built, 'with nothing built on it yet').toBe(0);
  for (const [key, n] of [['grain', 12], ['flax', 5], ['bread', 3]]) expect(there.pack.find((q) => q[0] === key), `${n} ${key} came along: ` + say).toEqual([key, n]);
  noErrors(errors);
});
