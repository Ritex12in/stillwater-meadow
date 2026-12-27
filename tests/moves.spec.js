// Off the ground (characters/moves.js): jumping, falling and landing, climbing, sliding, gliding.
import { test, expect } from './harness.js';
import { open, step, press, still, actions, noErrors } from './helpers.js';

const T = (page, n) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__meadow.tick(1 / 60); }, n);
const moves = (page) => page.evaluate(() => { const m = window.__meadow, v = m.moves; return { mode: v.mode, vy: v.vy, speed: v.speed, heavy: v.heavy, rolling: v.rolling, landing: v.landing, act: m.activity.current, y: m.player.y, x: m.player.x, z: m.player.z }; });
/** A steep face near home: a spot at its foot you can stand on, and the way up it. */
const findFace = (page) => page.evaluate(() => {
  const m = window.__meadow, G = m.geo, H = m.home;
  for (let r = 300; r < 4000; r += 40) for (let a = 0; a < 6.28; a += 0.15) {
    const x = H.x + Math.cos(a) * r, z = H.z + Math.sin(a) * r;
    if (!G.walkable(x, z) || G.height(x, z) < 2) continue;
    for (let q = 0; q < 6.28; q += 0.5) { const dx = Math.cos(q), dz = Math.sin(q); let ok = G.height(x + dx * 14, z + dz * 14) > G.height(x, z) + 14; for (let d = 1.5; ok && d < 14; d += 1.5) if (G.walkable(x + dx * d, z + dz * d)) ok = false; if (ok && G.walkable(x - dx * 2, z - dz * 2)) return { x, z, dx, dz }; }
  }
  return null;
});

test('jumping and falling: Space jumps about a metre, a running jump carries you on; a fall lands softly, heavily or in a roll by its height, and nothing else can be begun in the air', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  await still(page);
  await step(page, 1);
  await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x + 14, m.spawn.z + 14); });
  await step(page, 0.5);
  expect((await actions(page)).map((a) => a.id), 'Space is an action (a button on a touch screen)').toContain('jump');
  const y0 = (await moves(page)).y;
  expect(await page.evaluate(() => window.__meadow.jump())).toBe(true);
  expect((await moves(page)).mode, 'a short crouch first').toBeNull();
  await T(page, 8);
  const up = await moves(page);
  expect(up.mode).toBe('air');
  expect(up.act, 'nothing else can be begun').toBe('aloft');
  expect(await page.evaluate(() => window.__meadow.jump()), 'no glider: Space in the air does nothing').toBe(false);
  const top = await page.evaluate(() => { const m = window.__meadow; let t = 0, n = 0; while (m.moves.mode && n++ < 200) { m.tick(1 / 60); t = Math.max(t, m.player.y); } return { t, n }; });
  expect(top.t - y0, 'about a metre').toBeGreaterThan(0.85);
  expect(top.t - y0).toBeLessThan(1.3);
  expect(top.n / 60, 'over in under a second').toBeLessThan(0.9);
  const down = await moves(page);
  expect(down.mode).toBeNull();
  expect(down.act).toBe('free');
  expect(down.landing, 'the knees soak it up').toBe(true);
  expect(Math.abs(down.y - y0)).toBeLessThan(0.3);
  // falls: soft under about 2 m, heavy to 6 m (a moment down), a roll beyond (carried forward)
  await T(page, 40);
  const fall = async (h, speed) => { await page.evaluate(([h, s]) => window.__meadow.dropFrom(h, s), [h, speed]); await page.evaluate(() => { const m = window.__meadow; let n = 0; while (m.moves.mode && n++ < 600) m.tick(1 / 60); }); return moves(page); };
  const soft = await fall(1.5, 0);
  expect([soft.heavy, soft.rolling]).toEqual([false, false]);
  await T(page, 40);
  const heavy = await fall(4, 0);
  expect([heavy.heavy, heavy.rolling]).toEqual([true, false]);
  await T(page, 60);
  const before = await moves(page);
  const roll = await fall(9, 3);
  expect(roll.rolling).toBe(true);
  expect(roll.act, 'until you are up').toBe('aloft');
  await T(page, 70);
  const after = await moves(page);
  expect(after.rolling).toBe(false);
  expect(after.act).toBe('free');
  expect(Math.hypot(after.x - before.x, after.z - before.z), 'the fall and the roll carried you forward').toBeGreaterThan(2);
  // a rail fence: you walk up to it, and hop over it of your own accord
  const there = await page.evaluate(async () => {
    const m = window.__meadow, p = m.player, P = await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/world/pathside.js'))), G = m.geo;
    for (const f of P.fenceSpots(m.home.x, m.home.z, 900)) { const x = f.x + Math.cos(f.ry) * f.len / 2, z = f.z - Math.sin(f.ry) * f.len / 2, nx = Math.sin(f.ry), nz = Math.cos(f.ry); if ([-3, -2, -1, 0, 1, 2, 3].every((k) => G.walkable(x + nx * k, z + nz * k) && !m.blockedAt(x + nx * k, z + nz * k))) { m.travelTo(x - nx * 3, z - nz * 3); p.x = x - nx * 3; p.z = z - nz * 3; m.camState.yaw = Math.atan2(-nx, -nz); return { x, z, nx, nz }; } }
    return null;
  });
  expect(there, 'a fence by a trail').toBeTruthy(); await T(page, 30); await page.keyboard.down('KeyW');
  const over = await page.evaluate((f) => { const m = window.__meadow, p = m.player, out = { up: 0, past: 0 }; for (let i = 0; i < 180 && out.past < 1; i++) { m.tick(1 / 60); const d = (p.x - f.x) * f.nx + (p.z - f.z) * f.nz; if (Math.abs(d) < 0.25) out.up = Math.max(out.up, p.y - m.geo.heightAt(p.x, p.z)); out.past = d; } return out; }, there); await page.keyboard.up('KeyW');
  expect(over.up, 'over the rails, not through them').toBeGreaterThan(0.85); expect(over.past).toBeGreaterThan(0.9);
  noErrors(errors);
});

test('at the edge of the water: walk at it aslant and you go on along the shore; walk straight at it and you stand there, and your legs with you', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await still(page);
  /** A spot on the lake's shore (away from the jetty), the way to the water and the way along. */
  const shore = await page.evaluate(() => { const m = window.__meadow, g = m.geo; for (let a = 0.6; a < 6; a += 0.2) { let last = null; for (let t = 1.3; t > 0.95; t -= 0.004) { const p = g.lakePoint(a, t); if (!g.walkable(p.x, p.z) || g.onDock(p.x, p.z)) break; last = p; } if (!last) continue; const d = Math.hypot(m.home.x - last.x, m.home.z - last.z), ix = (m.home.x - last.x) / d, iz = (m.home.z - last.z) / d, e = g.lakePoint(a + 0.25, 1.03), f = Math.hypot(e.x - last.x, e.z - last.z); const clear = [0.05, 0.1, 0.15, 0.2].every((q) => { const p = g.lakePoint(a + q, 1.08); return g.walkable(p.x, p.z) && !m.blockedAt(p.x, p.z) && !g.onDock(p.x, p.z); }); if (clear) return { x: last.x - ix * 0.4, z: last.z - iz * 0.4, ix, iz, ax: (e.x - last.x) / f, az: (e.z - last.z) / f }; } return null; });
  expect(shore, 'a clear stretch of shore').not.toBe(null);
  const walk = async (fx, fz, secs) => { await page.evaluate(([s, fx, fz]) => { const m = window.__meadow, p = m.player; p.x = s.x; p.z = s.z; p.slide = null; m.camState.yaw = Math.atan2(-fx, -fz); }, [shore, fx, fz]); await T(page, 5); await page.keyboard.down('KeyW'); await T(page, 60); const a = await page.evaluate(() => ({ x: window.__meadow.player.x, z: window.__meadow.player.z })); await T(page, 60 * secs); const b = await page.evaluate(() => { const p = window.__meadow.player; return { x: p.x, z: p.z, move: p.move, dry: window.__meadow.geo.walkable(p.x, p.z) }; }); await page.keyboard.up('KeyW'); await T(page, 20); return { far: Math.hypot(b.x - a.x, b.z - a.z), move: b.move, dry: b.dry }; };
  const aslant = await walk(shore.ix * 0.6 + shore.ax * 0.8, shore.iz * 0.6 + shore.az * 0.8, 2); expect(aslant.far, 'two seconds along the water').toBeGreaterThan(2.5); expect(aslant.dry).toBe(true); expect(aslant.move, 'walking').toBeGreaterThan(1.2);
  const straight = await walk(shore.ix, shore.iz, 2); expect(straight.dry).toBe(true); expect(straight.move, 'the legs go no faster than you do').toBeLessThan(straight.far / 2 + 0.8);
  noErrors(errors);
});

test('climbing: where a face stops you and you push along it, neither up nor down, you take hold of it all the same', async ({ page }) => {
  const errors = await open(page, 'weather=clear'); await still(page); await step(page, 1); const f = await findFace(page); expect(f, 'a steep face within 4 km of home').toBeTruthy();
  // nooks by it: standing there, no step gets you on, and the way you push lies along the face
  const nooks = await page.evaluate((f) => {
    const m = window.__meadow, G = m.geo, out = []; m.travelTo(f.x, f.z, f.x + f.dx * 5, f.z + f.dz * 5);
    for (let i = 0; i < 90000 && out.length < 6; i++) {
      const r = 0.25 * Math.sqrt(i), a = i * 2.39996, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r; if (!G.walkable(x, z) || m.blockedAt(x, z)) continue;
      for (let k = 0; k < 16; k++) {
        const dx = Math.sin(k * 0.3927), dz = Math.cos(k * 0.3927), nx = x + dx * 0.45, nz = z + dz * 0.45, no = (d) => !G.walkable(x + dx * d, z) && !G.walkable(x, z + dz * d); if (G.walkable(nx, nz) || !no(0.03) || !no(0.1) || !no(0.2)) continue;
        const e = 0.6, gx = G.height(nx + e, nz) - G.height(nx - e, nz), gz = G.height(nx, nz + e) - G.height(nx, nz - e), rising = (gx * dx + gz * dz) / (Math.hypot(gx, gz) || 1); if (Math.abs(rising) > 0.2 || G.height(x + dx * 1.5, z + dz * 1.5) < 0.5 || out.some((q) => Math.hypot(q.x - x, q.z - z) < 1)) continue;
        out.push({ x, z, dx, dz, rising }); break;
      }
    }
    return out;
  }, f);
  expect(nooks.length, 'such nooks about it').toBeGreaterThan(1); await page.keyboard.down('KeyW'); const does = [];
  for (const q of nooks) does.push(await page.evaluate((q) => {
    const m = window.__meadow, p = m.player, rot = Math.atan2(q.dx, q.dz); if (p.mode) m.jump(); for (let i = 0; i < 400 && p.mode; i++) m.tick(1 / 60); Object.assign(p, { x: q.x, z: q.z, y: m.geo.height(q.x, q.z), rot, slide: null });
    for (let i = 0; i < 90 && !p.mode; i++) { m.camState.yaw = rot + Math.PI; m.tick(1 / 60); } return { mode: p.mode || null, far: Math.hypot(p.x - q.x, p.z - q.z) };
  }, q));
  await page.keyboard.up('KeyW'); expect(does.filter((d) => !d.mode && d.far < 0.3), JSON.stringify([nooks, does])).toEqual([]); noErrors(errors);
});

test('climbing, sliding and gliding: push into a steep face to take hold and climb it; Space jumps off; you slide down a face you land on; the glider opens in the air, sinks slowly, turns and folds', async ({ page }) => {
  const errors = await open(page, 'weather=clear&glider=1');
  await still(page);
  await step(page, 1);
  const f = await findFace(page);
  expect(f, 'a steep face within 4 km of home').toBeTruthy();
  // at its foot, the camera looking up it: W pushes into it, and after a moment you take hold
  await page.evaluate((f) => { const m = window.__meadow; m.travelTo(f.x, f.z, f.x + f.dx * 5, f.z + f.dz * 5); }, f);
  await step(page, 0.5);
  const y0 = (await moves(page)).y;
  await page.keyboard.down('KeyW');
  await T(page, 60);
  let v = await moves(page);
  expect(v.mode, 'took hold').toBe('climb');
  expect(v.act).toBe('aloft');
  await T(page, 360); // (six seconds up it)
  v = await moves(page);
  expect(v.mode).toBe('climb');
  expect(v.y - y0, 'about a metre a second up a steep face').toBeGreaterThan(3.5);
  expect(v.y - y0).toBeLessThan(9);
  await page.keyboard.up('KeyW');
  const held = v.y;
  await T(page, 60);
  expect(Math.abs((await moves(page)).y - held), 'you hang where you are').toBeLessThan(0.01);
  // climb on, well up the face
  await page.keyboard.down('KeyW'); await T(page, 900); await page.keyboard.up('KeyW');
  const high = await moves(page);
  // Space: off the face, into the air; no key held, so you land on the face and slide down it, to its foot
  expect(await page.evaluate(() => window.__meadow.jump())).toBe(true);
  expect((await moves(page)).mode).toBe('air');
  const slid = await page.evaluate(() => { const m = window.__meadow; let n = 0, slide = 0, top = 0; while (n++ < 3000) { m.tick(1 / 60); if (m.moves.mode === 'slide') { slide++; top = Math.max(top, m.moves.speed); } if (!m.moves.mode && !m.moves.landing) break; } return { slide, top, mode: m.moves.mode, ok: m.geo.walkable(m.player.x, m.player.z), y: m.player.y, act: m.activity.current }; });
  expect(slid.slide, 'slid for a while').toBeGreaterThan(20);
  expect(slid.top, 'at a fair speed, no faster than the rule').toBeGreaterThan(3);
  expect(slid.top).toBeLessThanOrEqual(7.6);
  expect(slid.mode).toBeNull();
  expect(slid.ok, 'on ground you can stand on').toBe(true);
  expect(slid.y).toBeLessThan(high.y - 3);
  expect(slid.act).toBe('free');

  // the glider: back up the face, off it, and open the wing
  await page.evaluate((f) => { const m = window.__meadow; m.travelTo(f.x, f.z, f.x + f.dx * 5, f.z + f.dz * 5); }, f);
  await step(page, 0.3);
  await page.keyboard.down('KeyW'); await T(page, 1200); await page.keyboard.up('KeyW');
  expect((await moves(page)).mode).toBe('climb');
  await page.evaluate(() => window.__meadow.jump());
  await T(page, 24);
  expect(await page.evaluate(() => window.__meadow.jump()), 'Space in the air opens it').toBe(true);
  expect((await moves(page)).mode).toBe('glide');
  expect(await page.evaluate(() => window.__meadow.glider.open)).toBe(true);
  await T(page, 150);
  const g0 = await moves(page);
  await T(page, 60);
  const g1 = await moves(page);
  expect(g1.mode).toBe('glide');
  expect(g0.y - g1.y, 'sinking about 1.5 m a second').toBeGreaterThan(1.1);
  expect(g0.y - g1.y).toBeLessThan(1.9);
  expect(Math.hypot(g1.x - g0.x, g1.z - g0.z), 'at about 7 m/s').toBeGreaterThan(6);
  expect(Math.hypot(g1.x - g0.x, g1.z - g0.z)).toBeLessThan(8);
  // D turns you; Space folds the wing and you fall again; Space opens it again
  const r0 = await page.evaluate(() => window.__meadow.player.rot);
  await page.keyboard.down('KeyD'); await T(page, 60); await page.keyboard.up('KeyD');
  expect(Math.abs(await page.evaluate(() => window.__meadow.player.rot) - r0), 'turned').toBeGreaterThan(0.5);
  expect(await page.evaluate(() => window.__meadow.jump())).toBe(true);
  expect((await moves(page)).mode).toBe('air');
  expect(await page.evaluate(() => window.__meadow.glider.open)).toBe(false);
  await T(page, 10);
  await page.evaluate(() => window.__meadow.jump());
  expect((await moves(page)).mode).toBe('glide');
  // down to the ground, wherever that is: you end standing, or sliding to where you can
  const end = await page.evaluate(() => { const m = window.__meadow; let n = 0; while (n++ < 12000) { m.tick(1 / 60); if (!m.moves.mode && !m.moves.landing && !m.player.slide) break; } return { mode: m.moves.mode, ok: m.geo.walkable(m.player.x, m.player.z), act: m.activity.current, open: m.glider.open }; });
  expect(end.mode).toBeNull();
  expect(end.ok).toBe(true);
  expect(end.act).toBe('free');
  expect(end.open).toBe(false);
  noErrors(errors);
});

/** A short steep face near home: a spot at its foot, the way up it, and level ground at its top (3 to 9 m of face). */
const findStep = (page) => page.evaluate(() => {
  const m = window.__meadow, G = m.geo, H = m.home;
  for (let r = 250; r < 3200; r += 30) for (let a = 0; a < 6.28; a += 0.1) {
    const x = H.x + Math.cos(a) * r, z = H.z + Math.sin(a) * r;
    if (!G.walkable(x, z) || G.height(x, z) < 2) continue;
    for (let q = 0; q < 6.28; q += 0.4) {
      const dx = Math.cos(q), dz = Math.sin(q);
      if (G.walkable(x + dx * 1, z + dz * 1) || !G.walkable(x - dx * 1.5, z - dz * 1.5)) continue;
      let d = 1; while (d < 9 && !G.walkable(x + dx * d, z + dz * d) && G.height(x + dx * d, z + dz * d) > 0.5) d += 0.5;
      if (d < 3 || d >= 9) continue;
      const rise = G.height(x + dx * d, z + dz * d) - G.height(x, z);
      if (rise > 3 && G.walkable(x + dx * (d + 1), z + dz * (d + 1)) && G.walkable(x + dx * (d + 2), z + dz * (d + 2))) return { x, z, dx, dz, d, rise };
    }
  }
  return null;
});

test('over the top, and making the glider: a climb ends in a heave onto the level above; without the glider a long fall tells you what one is made of; you make it at a workbench, and then it opens', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  await still(page);
  await step(page, 1);
  const f = await findStep(page);
  expect(f, 'a short steep face within 3 km of home').toBeTruthy();
  await page.evaluate((f) => { const m = window.__meadow; m.travelTo(f.x, f.z, f.x + f.dx * 5, f.z + f.dz * 5); }, f);
  await step(page, 0.5);
  const y0 = (await moves(page)).y;
  await page.keyboard.down('KeyW');
  const up = await page.evaluate(() => { const m = window.__meadow, seen = new Set(); let n = 0; while (n++ < 3000) { m.tick(1 / 60); seen.add(String(m.moves.mode)); if (seen.has('top') && !m.moves.mode) break; } return { seen: [...seen], n, pose: m.moves.pose.top }; });
  await page.keyboard.up('KeyW');
  expect(up.seen, 'took hold, climbed, heaved over the top').toEqual(expect.arrayContaining(['climb', 'top']));
  const at = await moves(page);
  expect(at.mode).toBeNull();
  expect(at.act).toBe('free');
  expect(at.y - y0, 'up on the level above').toBeGreaterThan(2);
  expect(await page.evaluate(() => { const m = window.__meadow; return m.geo.walkable(m.player.x, m.player.z); })).toBe(true);
  expect(up.pose, 'the pose is over').toBe(-1);

  // no glider yet: Space in the air does nothing; a long fall says what one takes
  expect(await page.evaluate(() => window.__meadow.glider.has)).toBe(false);
  await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x + 14, m.spawn.z + 14); });
  await step(page, 0.3);
  await page.evaluate(() => window.__meadow.dropFrom(16)); // (from more than 18 m you faint: tests/needs.spec.js)
  await T(page, 30);
  expect(await page.evaluate(() => window.__meadow.jump()), 'nothing to open').toBe(false);
  await page.evaluate(() => { const m = window.__meadow; let n = 0; while ((m.moves.mode || m.moves.rolling) && n++ < 900) m.tick(1 / 60); });
  expect(await page.evaluate(() => window.__meadow.waypoints.track), 'nothing to be found, so nothing tracked').toBeNull();
  expect(await page.locator('#toast').textContent()).toMatch(/make a glider, at a workbench/);
  // make one at a workbench: it takes an hour there, you take it from the bench, and are told how it flies
  await page.evaluate(() => { const m = window.__meadow; for (const c of ['item cloth 3', 'item plank 4', 'item rope 2', 'build bench now']) m.command(c); const P = m.player, it = m.store.built.filter((q) => q.kind === 'bench').pop(); P.x = it.x + Math.sin(it.rot) * 1.2; P.z = it.z + Math.cos(it.rot) * 1.2; P.rot = it.rot + Math.PI; });
  await step(page, 0.5);
  await press(page, 'KeyE', 0.4);
  await page.click('#workPanel .wk-tile[data-id="glider"]');
  await page.click('#workPanel [data-do="make"]');
  await step(page, 0.3);
  const bench = () => page.evaluate(() => { const m = window.__meadow, it = m.store.built.filter((q) => q.kind === 'bench').pop(); return { left: ['cloth', 'plank', 'rope'].map((id) => m.pack.count('item', id)), jobs: it.jobs.map((j) => j.r), has: m.glider.has }; });
  expect(await bench(), 'paid for, and in the making').toEqual({ left: [0, 0, 0], jobs: ['glider'], has: false });
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__meadow.command('finish'));
  await step(page, 0.4);
  expect(await bench(), 'done, and waiting on the bench').toEqual({ left: [0, 0, 0], jobs: [], has: false });
  await press(page, 'KeyE', 0.2);
  expect(await page.evaluate(() => ({ has: window.__meadow.glider.has, kept: !!window.__meadow.store.glider })), 'taken').toEqual({ has: true, kept: true });
  await step(page, 3);
  expect(await page.locator('#toast').textContent(), 'and how it flies').toMatch(/^The glider is yours, rolled up on top of your backpack\. Jump off a height, and in the air press Space: it opens\./);
  await press(page, 'KeyE', 0.4);
  await expect(page.locator('#workPanel'), 'back at the bench').toBeVisible();
  await expect(page.locator('#workPanel .wk-tile[data-id="glider"]'), 'you have one: it is not offered again').toHaveCount(0);
  await page.keyboard.press('Escape');
  await step(page, 0.3);
  // and now it opens
  await page.evaluate(() => window.__meadow.dropFrom(15));
  await T(page, 12);
  expect(await page.evaluate(() => window.__meadow.jump())).toBe(true);
  expect((await moves(page)).mode).toBe('glide');
  noErrors(errors);
});

test('a fallen log at knee height is hopped over as you come to it, from both sides, and does not hold you up', async ({ page }) => {
  const errors = await open(page, 'weather=clear'); await still(page); await step(page, 1);
  // a log with room on both sides of it, somewhere about
  const log = await page.evaluate(async () => {
    const url = (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f)), { obstacles } = await import(url('core/state.js')), m = window.__meadow, H = m.home, free = (x, z) => m.geo.walkable(x, z) && !m.blockedAt(x, z);
    for (let r = 60; r < 900; r += 70) for (let k = 0; k < 8; k++) {
      const X = H.x + Math.sin(k * 0.785) * r, Z = H.z + Math.cos(k * 0.785) * r; if (!m.geo.walkable(X, Z)) continue; m.travelTo(X, Z); for (let i = 0; i < 20; i++) m.tick(1 / 30);
      const low = obstacles.filter((o) => o.low);
      for (let i = 1; i < low.length - 1; i++) { const a = low[i - 1], o = low[i], b = low[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L > 2 || Math.hypot(o.x - (a.x + b.x) / 2, o.z - (a.z + b.z) / 2) > 0.05) continue; const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; if ([1.2, 1.7, 2.2, 2.7, 3.2, -1.2, -1.7, -2.2, -2.7, -3.2].every((d) => free(o.x + nx * d, o.z + nz * d))) return { x: o.x, z: o.z, nx, nz, r: o.r }; }
    }
    return null;
  });
  expect(log, 'a fallen log').toBeTruthy();
  for (const side of [1, -1]) {
    await page.evaluate(([q, s]) => { const m = window.__meadow, P = m.player; m.travelTo(q.x + q.nx * 2.6 * s, q.z + q.nz * 2.6 * s, q.x, q.z); P.rot = Math.atan2(-q.nx * s, -q.nz * s); }, [log, side]); await step(page, 0.5);
    await page.keyboard.down('KeyW'); let up = false; for (let i = 0; i < 24; i++) { await T(page, 5); up = up || (await moves(page)).mode === 'air'; } await page.keyboard.up('KeyW'); await step(page, 0.5);
    const gone = await page.evaluate(([q, s]) => { const P = window.__meadow.player; return -((P.x - q.x) * q.nx + (P.z - q.z) * q.nz) * s; }, [log, side]);
    expect(up, 'in a hop').toBe(true); expect(gone, 'on the other side of it').toBeGreaterThan(0.6);
  }
  noErrors(errors);
});
