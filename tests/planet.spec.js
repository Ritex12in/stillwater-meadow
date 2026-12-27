// The planet of a seed and the way its ball is laid flat (core/planet.js, core/globe.js, core/seedcheck.js, core/fold.js,
// core/lie.js, core/goods.js). These need no page: the rules are plain sums, run here as they are.
import { test, expect } from './harness.js';

const load = async (seed) => {
  const planet = await import('../src/core/planet.js'), { makePlanet } = await import('../src/core/seedcheck.js'), P = makePlanet(seed); planet.setPlanet(P);
  return { P, planet, fold: await import('../src/core/fold.js'), lie: await import('../src/core/lie.js') };
};

test('the planet of a seed: the same every time, land and sea, home in mild country, no wall in its mountains', async () => {
  const { LW, LH } = await import('../src/core/planet.js'), { makePlanet } = await import('../src/core/seedcheck.js'), a = makePlanet(3), b = makePlanet(3), c = makePlanet(4);
  expect(Array.from(a.elev.filter((_, k) => k % 97 === 0)), 'a seed gives one land').toEqual(Array.from(b.elev.filter((_, k) => k % 97 === 0)));
  expect(a.home, 'and one home').toEqual(b.home);
  expect(a.elev[20000], 'another seed another').not.toBe(c.elev[20000]);
  for (const P of [a, c, makePlanet(12)]) {
    expect(P.share, 'a quarter to two fifths of it is land').toBeGreaterThan(0.23); expect(P.share).toBeLessThan(0.41);
    expect(P.home.lat, 'home lies in the north, neither hot nor polar').toBeGreaterThan(30); expect(P.home.lat).toBeLessThan(62);
    expect(P.home.warm).toBeGreaterThan(13); expect(P.home.cold).toBeGreaterThan(-20);
    // (where three plates met a range used to stop short, 3,000 m on one side of a straight line and 400 on the other: inland one step in 1,000 was above 2,400 m)
    const at = (i, j) => P.elev[j * LW + (i + LW) % LW], inland = (i, j) => { for (let q = 0; q < 9; q++) if (!(at(i + q % 3 - 1, j + Math.floor(q / 3) - 1) > 0)) return false; return true; }, steps = [];
    for (let j = 14; j < LH - 14; j++) for (let i = 0; i < LW; i++) if (inland(i, j)) { if (inland(i + 1, j)) steps.push(Math.abs(at(i, j) - at(i + 1, j))); if (inland(i, j + 1)) steps.push(Math.abs(at(i, j) - at(i, j + 1))); }
    steps.sort((x, y) => y - x); expect(steps[Math.floor(steps.length * 0.001)], `inland, 999 steps of 1,000 to the next cell are below 1,700 m (world ${P.seed})`).toBeLessThan(1700);
  }
});

test('the lands of a planet: as many as come of its seed, sea between them, each of the larger ones with iron in its own old middle, and its name in the midst of it', async () => {
  const { planetOf, LW, LH, CW, CH } = await import('../src/core/planet.js'), { rowLat, colLon } = await import('../src/core/globe.js'), { cellGoods, RICH } = await import('../src/core/goods.js'), many = [];
  const cell = (lat, lon) => Math.min(LH - 1, Math.floor((90 - lat) / 180 * LH)) * LW + (Math.floor((lon + 180) / 360 * LW) + LW) % LW;
  for (const seed of [1, 2, 5, 8]) {
    const P = planetOf(seed), large = P.lands.filter((L) => L.area > 0.01), iron = large.map(() => 0); many.push(large.length);
    expect(Math.abs(P.lands.reduce((a, L) => a + L.area, 0) - P.share), `as much land as the seed asks for (world ${seed})`).toBeLessThan(0.04); expect(P.lands.length - large.length, 'and islands').toBeGreaterThan(10);
    for (let n = 0; n < CW * CH; n++) { const g = cellGoods(P, n), j = Math.floor(n / CW), k = P.landOf[cell(rowLat(j, CH), colLon(n - j * CW, CW))]; if (g && g.iron >= RICH && k < large.length) iron[k]++; }
    large.forEach((L, k) => { const at = cell(L.lat, L.lon); expect(P.landOf[at], 'its middle lies on it').toBe(k); expect(P.elev[at]).toBeGreaterThan(0); if (Math.abs(L.lat) < 50) expect(iron[k], `iron on a land of ${(L.area * 100).toFixed(1)} % of the globe (world ${seed})`).toBeGreaterThan(0); });
  }
  expect(new Set(many).size, `no set number of continents: ${many}`).toBeGreaterThan(2);
});

test('the ball laid flat: no step where its faces meet, the same land once round, and straight on comes back to the start', async () => {
  const { fold, lie } = await load(3), { SIDE, ROUND, BALL, field, noise4, wayOut, drift, travel, placeOf, spotOf, cellOf, northAt } = fold, H = SIDE / 2, f = field(0.0055, 2);
  let step = 0, sea = 0, off = 0; const o = 0.01;
  for (let t = -H + 3000; t < H - 3000; t += 211) for (const [a, b, c, d] of [[H - o, t, H + o, t], [-H - o, t, -H + o, t], [t, H - o, t, H + o], [t, -H - o, t, -H + o]]) {
    step = Math.max(step, Math.abs(noise4(f, a, b) - noise4(f, c, d))); sea = Math.max(sea, Math.abs(lie.shoreAt(a, b) - lie.shoreAt(c, d)));
    const p = wayOut(a, b, []), q = wayOut(c, d, []); off = Math.max(off, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * BALL);
  }
  expect(step, 'the noise of the land').toBeLessThan(0.002); expect(sea, 'the coast').toBeLessThan(0.002); expect(off, 'the place on the ball (m)').toBeLessThan(0.05);
  let round = 0; for (let k = 0; k < 200; k++) { const x = Math.sin(k * 7.1) * H * 0.9, z = Math.cos(k * 3.3) * H * 0.9; round = Math.max(round, Math.abs(noise4(f, x, z) - noise4(f, x + ROUND, z)), Math.abs(noise4(f, x, z) - noise4(f, x, z - ROUND))); }
  expect(round, 'the same land 80,640 m on').toBeLessThan(1e-9);
  // a place written down and found again, and a cell's own place met another way round
  const p = placeOf(12345, -2345), s = spotOf(p), again = placeOf(s.x, s.z); expect(Math.hypot(again.a - p.a, again.b - p.b)).toBeLessThan(1e-6);
  const c0 = cellOf(3, 2, 840), c1 = cellOf(3 + ROUND / 840, 2, 840); expect(c1.id).toBe(c0.id);
  // a walk straight on, by the turn that keeps a heading true: once round the ball, back where it began
  let x = 120, z = -340, a = 0.9, gone = 0; const from = wayOut(x, z, []), once = 2 * Math.PI * BALL;
  while (gone < once - 12) { const u = wayOut(x, z, []), dx = Math.cos(a) * 12, dz = Math.sin(a) * 12, r = drift(x, z, dx, dz); x += dx; z += dz; a += r; travel(x, z); const v = wayOut(x, z, []); gone += BALL * Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); }
  const to = wayOut(x, z, []), miss = BALL * Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) - (once - gone);
  expect(Math.abs(miss), 'metres from the start').toBeLessThan(12); travel(0, 0);
  const n = northAt(0, 0); expect(n.z, 'north is up at home').toBeLessThan(-0.99);
});

test('what lies where: every world has each thing the rocket needs, each in a country of its own, and the land under your feet holds what the globe says', async () => {
  const { P, planet, fold } = await load(3), { cellGoods, goodsAt, countryOf, goodSpots, GOODS, RICH } = await import('../src/core/goods.js'), { goodsOf } = await import('../src/core/lodes.js'), keys = Object.keys(GOODS), { CW, CH } = planet, { makePlanet } = await import('../src/core/seedcheck.js');
  expect(keys.length).toBe(17);
  for (const Q of [P, makePlanet(2)]) {
    const sum = {}; let land = 0;
    for (let n = 0; n < CW * CH; n++) { const g = cellGoods(Q, n); if (!g) continue; land++; for (const k of keys) { if (g[k] >= RICH) sum[k] = (sum[k] || 0) + 1; if (!(g[k] >= 0 && g[k] <= 1)) throw new Error(`${k} is ${g[k]}`); } }
    for (const k of keys) { expect(sum[k] || 0, `${k} in world ${Q.seed}`).toBeGreaterThan(0); if (!['wood', 'stone', 'clay', 'ice'].includes(k)) expect(sum[k] / land, `${k} is not everywhere in world ${Q.seed}`).toBeLessThan(0.4); }
    expect(goodSpots(Q, keys, 12).length).toBeGreaterThan(12);
  }
  // each in the country the plan gives it (docs/around-the-world.md, section 4)
  const place = (o) => goodsAt({ high: 200, inland: 0.5, warm: 20, cold: 2, wet: 0.5, fire: 0, ...o }), rich = (o) => { const g = place(o); return keys.filter((k) => g[k] >= RICH); };
  expect(rich({}), 'mild lowland').toEqual(expect.arrayContaining(['wood', 'clay', 'grain', 'flax']));
  for (const warm of [15, 20, 25]) for (const cold of [-14, -4, 8]) for (const wet of [0.42, 0.5, 0.57]) expect(rich({ warm, cold, wet, high: 300 }), `wherever a home may be (${warm}, ${cold}, ${wet})`).toEqual(expect.arrayContaining(['wood', 'clay', 'grain', 'flax']));
  expect(rich({ inland: 1.2 }), 'the old middle of a continent').toContain('iron'); expect(rich({})).not.toContain('iron');
  expect(rich({ warm: 33, cold: 16, wet: 0.15 }), 'desert').toContain('sand'); expect(rich({ warm: 33, cold: 16, wet: 0.15 })).not.toContain('wood');
  expect(rich({ warm: 28, cold: 25, wet: 0.7 }), 'rainforest').toEqual(expect.arrayContaining(['rubber', 'bauxite', 'wood']));
  expect(rich({ high: 1700 }), 'young mountains').toEqual(expect.arrayContaining(['copper', 'crystal'])); expect(rich({ high: 2600 }), 'and the highest').toContain('titanium');
  expect(rich({ high: 1500, fire: 1 }), 'a volcano\'s country').toEqual(expect.arrayContaining(['sulphur', 'obsidian', 'copper']));
  expect(rich({ warm: -8, cold: -35 }), 'the ice of a pole holds nothing but ice').toEqual(['ice']);
  // the game's own land at a spot, and the globe's coarse grid there, tell the same (but at the edges between two countries)
  let spots = 0, same = 0, seaToo = 0, sea = 0;
  for (const q of fold.faceSquares()) for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) {
    const x = q.x + i * 1050 + 90, z = q.z + j * 1050 - 70, g = goodsOf(x, z), o = fold.wayOut(x, z, []), c = countryOf(P, Math.asin(o[1]) * 180 / Math.PI, Math.atan2(o[2], o[0]) * 180 / Math.PI);
    if (!g) { sea++; if (!c || c.inland < 0.15) seaToo++; continue; } if (!c) continue; const e = goodsAt(c); for (const k of keys) { spots++; if ((g[k] >= RICH) === (e[k] >= RICH)) same++; }
  }
  expect(sea, 'nothing lies in the sea').toBeGreaterThan(500); expect(seaToo / sea).toBeGreaterThan(0.98);
  expect(same / spots, 'the ground and the globe agree').toBeGreaterThan(0.92);
});

test('the check of a new world: one picked by chance has all that the journey takes, and is always the same one; one asked for by its name is kept, and what it lacks is said', async () => {
  const { check, gentle, planetFor, PLACES, FIRST, FAR, OVERSEA, DAYS } = await import('../src/core/seedcheck.js'), { GOODS } = await import('../src/core/goods.js'), { GOOD_SEEDS, GENTLE_SEEDS } = await import('../src/core/goodseeds.js');
  const kept = planetFor(3); expect(kept.seed).toBe(3); expect(kept.lacks.join('; '), 'world 3: all that the rocket takes lies on the land you wake in').toMatch(/^nothing to cross the sea for$/);
  expect(GOOD_SEEDS.length, 'there are many to pick from').toBeGreaterThan(150); expect(GOOD_SEEDS.includes(3), 'world 3 is none of them').toBe(false);
  const picked = planetFor(3, true, [1]), good = check(picked); expect(picked.seed, 'picked by chance, world 3 is passed over for one known to pass, by its seed').toBe(GOOD_SEEDS[(3 + 1) % GOOD_SEEDS.length]); expect(picked.lacks, 'it has all').toEqual([]); expect(good.lacks).toEqual([]);
  expect(planetFor(6, true, [1]).seed, 'one that passes is kept').toBe(6);
  const newcomer = planetFor(3, true); expect(newcomer.seed, 'whoever has been in no world yet begins in a gentle one').toBe(GENTLE_SEEDS[(3 + 1) % GENTLE_SEEDS.length]); expect(gentle(check(newcomer))).toBe(true); expect(GENTLE_SEEDS.length).toBeGreaterThan(40); expect(GENTLE_SEEDS.every((s) => GOOD_SEEDS.includes(s))).toBe(true);
  expect(good.day, 'there is time for the rocket, and none to waste').toBeGreaterThanOrEqual(DAYS[0]); expect(good.day).toBeLessThanOrEqual(DAYS[1]);
  for (const k in FIRST) expect(good.first[k], `${k}, before you have a boat`).toBeLessThanOrEqual(FIRST[k]);
  for (const k in GOODS) expect(good.counts[k], `places with ${k}`).toBeGreaterThanOrEqual(PLACES);
  expect(good.away.sand, 'desert is a journey away').toBeGreaterThan(2); expect(good.away.rubber).toBeGreaterThan(5);
  expect(good.over.length, 'some of what the rocket takes lies only over the sea').toBeGreaterThanOrEqual(OVERSEA); for (const k of good.over) expect(FAR).toContain(k); expect(good.way, 'and the workshops\' part of it can be fetched by boat').toBeLessThan(500);
});
