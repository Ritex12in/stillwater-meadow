// The planet of a seed and the way its ball is laid flat (core/planet.js, core/globe.js, core/fold.js, core/lie.js,
// core/goods.js). These need no page: the rules are plain sums, run here as they are.
import { test, expect } from './harness.js';

const load = async (seed) => {
  const planet = await import('../src/core/planet.js'), P = planet.makePlanet(seed); planet.setPlanet(P);
  return { P, planet, fold: await import('../src/core/fold.js'), lie: await import('../src/core/lie.js') };
};

test('the planet of a seed: the same every time, land and sea, home in mild country, no wall in its mountains', async () => {
  const { makePlanet, LW, LH } = await import('../src/core/planet.js'), a = makePlanet(3), b = makePlanet(3), c = makePlanet(4);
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

test('what lies where: every seed has each thing the rocket needs, none of it everywhere', async () => {
  const { makePlanet, CW, CH } = await import('../src/core/planet.js'), { goodsOf, goodSpots, GOODS } = await import('../src/core/goods.js'), keys = Object.keys(GOODS);
  for (const seed of [2, 5, 9]) {
    const P = makePlanet(seed), sum = {}; let land = 0;
    for (let n = 0; n < CW * CH; n++) { const g = goodsOf(P, n); if (!g) continue; land++; for (const k of keys) if (g[k] > 0.5) sum[k] = (sum[k] || 0) + 1; }
    for (const k of keys) { expect(sum[k] || 0, `${k} in world ${seed}`).toBeGreaterThan(0); expect(sum[k] / land, `${k} in world ${seed}`).toBeLessThan(0.5); }
    expect(goodSpots(P, keys, 12).length).toBeGreaterThan(8);
  }
});
