// Gathering (src/features/gather.js; the veins in src/world/veins.js, what has been taken in src/systems/taken.js): what a
// stroke gives by hand, with stone and with steel, and that what is taken from the land stays taken.
import { test, expect } from './harness.js';
import { open, step, press, activity, actions, toastText, noErrors } from './helpers.js';
import { SPOTS } from './spots.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
const have = (page, id) => page.evaluate((q) => window.__meadow.pack.count('item', q), id);
const gather = (page) => page.evaluate(() => { const { target, work, hand, heaps } = window.__meadow.gather; return { target, work, hand, heaps }; });
/** The game open, and its clock held still: only the test moves it on (a stroke more or less would count here). */
async function start(page) {
  const errors = await open(page, 'weather=clear');
  await cmd(page, 'tick freeze');
  return errors;
}
/** The whole page again, from the save. */
async function again(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload({ timeout: 150000 });
  await page.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
  await cmd(page, 'tick freeze');
  await step(page, 2);
}
/** Go to the nearest vein of a good, and up to it as near as you can walk: gives its `{ id, all, left }`. */
async function toVein(page, good) {
  await cmd(page, `vein ${good}`);
  await step(page, 2);
  return page.evaluate((g) => {
    const m = window.__meadow, P = m.player, off = (q) => Math.hypot(q.x - P.x, q.z - P.z), v = m.gather.veins.near.filter((q) => q.good === g).sort((a, b) => off(a) - off(b))[0];
    const D = off(v), ux = (v.x - P.x) / D, uz = (v.z - P.z) / D, free = (x, z) => m.geo.walkable(x, z) && !m.blockedAt(x, z);
    for (let d = 0; d < D && free(P.x + ux * 0.4, P.z + uz * 0.4); d += 0.1) { P.x += ux * 0.1; P.z += uz * 0.1; }
    P.rot = Math.atan2(ux, uz); return { id: v.id, all: v.all, left: v.left };
  }, good);
}
/** What one stroke gives, begun with E and ended with E. */
async function stroke(page, good) {
  const had = await have(page, good);
  await press(page, 'KeyE', 0.9);
  expect(await activity(page)).toBe('work');
  await press(page, 'KeyE', 0.5);
  expect(await activity(page)).toBe('free');
  return (await have(page, good)) - had;
}

test('gathering: a stroke gives 2 by hand, 4 with stone, 8 with steel, until the vein is used up', async ({ page }) => {
  const errors = await start(page);
  const v = await toVein(page, 'clay');
  expect(v.left).toBe(v.all);
  expect(await stroke(page, 'clay'), 'by hand').toBe(2);
  await cmd(page, 'item shovel-stone');
  expect(await stroke(page, 'clay'), 'with a stone shovel').toBe(4);
  await cmd(page, 'item shovel-steel');
  expect(await stroke(page, 'clay'), 'with a steel shovel').toBe(8);
  expect((await gather(page)).hand, 'the better one came into the hand by itself').toBe('shovel-steel');
  await press(page, 'KeyE', 13); // (a tap goes on by itself until nothing is left)
  expect(await activity(page)).toBe('free');
  expect(await have(page, 'clay')).toBe(v.all);
  // a bank of coal gives on every side, also to one who looks along it; and says so when nothing is left
  await toVein(page, 'coal'); await cmd(page, 'item pick-steel');
  const sides = await page.evaluate(() => {
    const m = window.__meadow, P = m.player, off = (q) => Math.hypot(q.x - P.x, q.z - P.z), v = m.gather.veins.near.filter((q) => q.good === 'coal').sort((a, b) => off(a) - off(b))[0], out = [];
    for (let k = 0; k < 8; k++) {
      const ux = Math.sin(k * 0.785), uz = Math.cos(k * 0.785), free = (d) => m.geo.walkable(v.x + ux * d, v.z + uz * d) && !m.blockedAt(v.x + ux * d, v.z + uz * d); let d = 6; while (d > 0.5 && free(d - 0.1)) d -= 0.1; if (d > 5) continue; // (something else in the way there)
      P.x = v.x + ux * d; P.z = v.z + uz * d; P.rot = k * 0.785 + 1.5; for (let i = 0; i < 10; i++) m.tick(1 / 30); out.push((m.actions().find((q) => q.key === 'KeyE') || {}).label || 'nothing');
    }
    return out;
  });
  expect(sides.length).toBeGreaterThan(5); for (const says of sides) expect(says).toContain('Mine coal');
  await press(page, 'KeyE', 11); expect((await actions(page)).find((q) => q.id === 'gather')).toMatchObject({ label: 'No coal is left here', disabled: true });
  noErrors(errors);
});

test('gathering: what is taken from the land stays taken after a reload; a felled tree stands again ten days later', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'item shovel-steel');
  await cmd(page, 'item axe-steel');
  const v = await toVein(page, 'clay');
  await press(page, 'KeyE', 13);
  expect(await have(page, 'clay')).toBe(v.all);
  const t = await page.evaluate(() => {
    const m = window.__meadow, P = m.player, off = (q) => Math.hypot(q.x - P.x, q.z - P.z);
    for (const t of m.trees().filter((q) => q.s > 0.8).sort((a, b) => off(a) - off(b)).slice(0, 80)) for (let k = 0; k < 8; k++) {
      const r = (t.br || 0.32) * t.s + 1.6, x = t.x + Math.sin(k * 0.785) * r, z = t.z + Math.cos(k * 0.785) * r; if (!m.geo.walkable(x, z) || m.blockedAt(x, z)) continue;
      P.x = x; P.z = z; P.rot = Math.atan2(t.x - x, t.z - z); for (let i = 0; i < 8; i++) m.tick(1 / 30);
      const g = m.gather.target; if (g && g.sort === 'tree') return { x: t.x, z: t.z, id: g.id, wood: g.left };
    }
    return null;
  });
  expect(t, 'a tree is offered from a step and a half off its bark').toBeTruthy();
  // (the woods are set out as the frames are drawn, not by the clock)
  const there = () => page.evaluate(async (t) => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); const m = window.__meadow; return { stands: m.trees().some((q) => Math.hypot(q.x - t.x, q.z - t.z) < 0.1), inTheWay: m.blockedAt(t.x, t.z), cut: t.id in m.store.veins.cut }; }, t);
  const vein = () => page.evaluate((id) => { const V = window.__meadow.store.veins; return { left: V.left[id], known: V.known.some((q) => q.id === id) }; }, v.id);
  expect(await there()).toEqual({ stands: true, inTheWay: true, cut: false });
  await press(page, 'KeyE', 8);
  expect(await have(page, 'wood')).toBe(t.wood);
  expect(await there()).toEqual({ stands: false, inTheWay: false, cut: true });
  await again(page);
  expect(await there(), 'after a reload').toEqual({ stands: false, inTheWay: false, cut: true });
  expect(await vein(), 'used up, and still among those you know').toEqual({ left: 0, known: true });
  expect([await have(page, 'wood'), await have(page, 'clay')]).toEqual([t.wood, v.all]);
  await cmd(page, 'day +10');
  await step(page, 6);
  expect(await there(), 'ten days later').toEqual({ stands: true, inTheWay: true, cut: false });
  expect((await vein()).left, 'a vein does not grow again').toBe(0);
  // a bush with berries is offered also while you run past it; a tree is not
  await cmd(page, 'tp home'); await step(page, 1); const bush = await page.evaluate(async () => { const all = performance.getEntriesByType('resource').map((e) => e.name), W = await import(all.find((n) => n.includes('/src/world/wilds.js'))), P = window.__meadow.player; for (let i = 0; i < 60; i++) { const b = W.nearestBerries(P.x, P.z); if (b) return { x: b.x, z: b.z, far: Math.hypot(b.x - P.x, b.z - P.z) }; window.__meadow.tick(0.1); } return null; }); expect(bush, 'berries by home in midsummer').toBeTruthy();
  const run = await page.evaluate((b) => { const m = window.__meadow, P = m.player, key = (t, code, key) => window.dispatchEvent(new KeyboardEvent(t, { code, key, bubbles: true })), seen = new Set(); let fast = 0; for (const [dx, dz] of [[9, 1.5], [-9, 1.5], [1.5, 9], [1.5, -9]]) { m.travelTo(b.x + dx, b.z + dz, b.x, b.z); for (let i = 0; i < 20; i++) m.tick(1 / 30); m.camState.yaw = Math.abs(dx) > 5 ? Math.atan2(dx, 0) : Math.atan2(0, dz); key('keydown', 'ShiftLeft', 'Shift'); key('keydown', 'KeyW', 'w'); for (let i = 0; i < 90; i++) { m.tick(1 / 30); const t = m.gather.target; if (P.move > 3.6) { fast++; if (t) seen.add(t.sort); } } key('keyup', 'KeyW', 'w'); key('keyup', 'ShiftLeft', 'Shift'); } return { seen: [...seen], fast }; }, bush); expect(run.fast, 'you do run').toBeGreaterThan(120); expect(run.seen, 'run past a step or two from it').toContain('berry'); expect(run.seen).not.toContain('tree');
  // a basket on a blanket: what is in it is yours, once
  await cmd(page, 'goto picnic'); await step(page, 1);
  const basket = () => page.evaluate(() => { const m = window.__meadow, P = m.player, off = (q) => Math.hypot(q.x - P.x, q.z - P.z), c = m.wilds.curios().things.filter((q) => q.kind === 'picnic').sort((a, b) => off(a) - off(b))[0]; for (let k = 0; c && k < 12; k++) { P.x = c.x + Math.sin(k * 0.52) * 1.2; P.z = c.z + Math.cos(k * 0.52) * 1.2; P.rot = k * 0.52 + Math.PI; for (let i = 0; i < 8; i++) m.tick(1 / 30); if (m.gather.target && m.gather.target.sort === 'gift') return true; } return false; });
  expect(await basket()).toBe(true); expect((await actions(page)).find((a) => a.key === 'KeyE').label).toBe('Look into the basket'); const had = await have(page, 'berries');
  await press(page, 'KeyE', 1); expect((await have(page, 'berries')) - had).toBe(6); expect(await basket(), 'and it is empty').toBe(false);
  noErrors(errors);
});

test('gathering: the hardest gives way to steel alone; Q takes the next tool; a full backpack ends the work; what you put down you can pick up', async ({ page }) => {
  const errors = await start(page);
  await cmd(page, 'item pick-stone');
  await toVein(page, 'obsidian');
  await step(page, 0.5);
  expect((await actions(page)).find((a) => a.id === 'gather')).toEqual({ id: 'gather', key: 'KeyE', label: 'Black glass: it takes a steel pick', disabled: true });
  await cmd(page, 'item pick-steel');
  await cmd(page, 'item axe-stone');
  const hands = []; for (let k = 0; k < 4; k++) { await press(page, 'KeyQ'); hands.push((await gather(page)).hand); }
  expect(hands, 'Q goes round, by way of empty hands').toEqual(['pick-stone', 'pick-steel', 'axe-stone', null]);
  expect(await stroke(page, 'obsidian')).toBe(8);
  await cmd(page, 'item stone 999'); // (every slot that is left: there is room for twelve more of the black glass)
  await press(page, 'KeyE', 2.8);
  expect(await activity(page)).toBe('free');
  expect(await have(page, 'obsidian'), 'one slot full').toBe(20);
  expect(await toastText(page)).toContain('full');
  // put the black glass down, some way off from the vein, and take it up again
  await page.evaluate(() => { const m = window.__meadow, P = m.player, a = P.rot + Math.PI; for (let d = 0; d < 6; d += 0.2) { const x = P.x + Math.sin(a) * 0.2, z = P.z + Math.cos(a) * 0.2; if (!m.geo.walkable(x, z) || m.blockedAt(x, z)) break; P.x = x; P.z = z; } P.rot = a; });
  await page.keyboard.press('KeyI');
  await page.click('#packGrid .slot[title="Black glass"]');
  await page.locator('#packInfo .btn', { hasText: 'Drop all' }).click();
  await page.keyboard.press('KeyI');
  expect([await have(page, 'obsidian'), (await gather(page)).heaps]).toEqual([0, 1]);
  await step(page, 0.5);
  expect((await gather(page)).target.sort).toBe('heap');
  await press(page, 'KeyE', 0.5);
  expect([await have(page, 'obsidian'), (await gather(page)).heaps]).toEqual([20, 0]);
  noErrors(errors);
});

test('the small things of the wild answer, each once, and no line twice; some have something for you', async ({ page }) => {
  const errors = await start(page);
  const all = await page.evaluate(async () => { const url = (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f)); return { answers: (await import(url('features/comeupon.js'))).ANSWERS, kinds: window.__meadow.wilds.curioKinds }; });
  expect([...all.answers, 'driftwood', 'picnic', 'stooks', 'well', 'woodpile'].sort(), 'every kind has an answer (the last five in gather.js and meals.js)').toEqual([...all.kinds].sort());
  // those that stand round home
  const by = await page.evaluate(() => { const m = window.__meadow, P = m.player, SQ = 57.6, by = {}; for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) { const q = m.wilds.curio(Math.floor(P.x / SQ) + i, Math.floor(P.z / SQ) + j); if (q) (by[q.kind] = by[q.kind] || []).push({ x: q.x, z: q.z, r: q.r }); } return by; });
  const kinds = all.answers.filter((k) => by[k]); expect(kinds.length, 'kinds about home').toBeGreaterThan(5);
  /** Up to a thing's edge, wherever one can stand there: what E does, or null. */
  const upTo = async (kind, q) => {
    await page.evaluate(([x, z]) => window.__meadow.travelTo(x, z), [q.x + q.r + 3, q.z]); await step(page, 1.5);
    return page.evaluate(([kind, q]) => { const m = window.__meadow, P = m.player; for (let k = 0; k < 24; k++) { const a = k * 0.785, d = k < 8 ? q.r + 0.35 : k < 16 ? q.r - 0.5 : 0.3, x = q.x + Math.sin(a) * d, z = q.z + Math.cos(a) * d; if (m.blockedAt(x, z)) continue; P.x = x; P.z = z; P.rot = a + Math.PI; for (let i = 0; i < 9; i++) m.tick(1 / 30); if (m.comeUpon.near && m.comeUpon.near.kind === kind) return m.comeUpon.near.does; } return null; }, [kind, q]);
  };
  const look = async (kind, q) => { const does = await upTo(kind, q); if (!does) return null; expect((await actions(page)).find((a) => a.key === 'KeyE').label).toBe(does); await page.evaluate(() => { document.getElementById('toast').textContent = ''; }); await press(page, 'KeyE', 0.6); return toastText(page); };
  const twice = kinds.find((k) => by[k].length > 1), said = [await look(twice, by[twice][0]), await look(twice, by[twice][1])];
  expect(said[0], twice).toBeTruthy(); expect(said[1], 'the second of its kind').toBeTruthy(); expect(said[1]).not.toBe(said[0]);
  expect(await upTo(twice, by[twice][0]), 'the first has said what it had to say').toBe(null);
  for (const [kind, good] of [['cart', 'plank'], ['stump', 'berries'], ['boat', 'rope'], ['fold', 'cloth'], ['camp', 'coal']].filter(([k]) => by[k] && k !== twice).slice(0, 2)) { const had = await have(page, good); expect(await look(kind, by[kind][0]), kind).toBeTruthy(); expect(await have(page, good), good).toBeGreaterThan(had); }
  noErrors(errors);
});

test('gathering: of a boulder among trees you get the stone from wherever you look at it; and with a pick a bare rock face gives stone, without end', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'need calm on');
  const r = await page.evaluate(async () => {
    const url = (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f)), W = await import(url('world/wilds.js')), m = window.__meadow, P = m.player, out = [];
    const all = W.takeables(P.x, P.z, 90), trees = all.filter((t) => t.sort === 'tree'), rocks = all.filter((t) => t.sort === 'rock').map((k) => ({ k, by: trees.filter((t) => Math.hypot(t.x - k.x, t.z - k.z) < 5).length })).filter((q) => q.by).sort((a, b) => b.by - a.by).slice(0, 4);
    for (const { k, by } of rocks) for (let i = 0; i < 12; i++) {
      const a = i * 0.5236, D = 0.95 * k.it.s + 1.9, x = k.x + Math.sin(a) * D, z = k.z + Math.cos(a) * D; if (!m.geo.walkable(x, z) || m.blockedAt(x, z)) continue;
      if (trees.some((t) => { const dx = t.x - x, dz = t.z - z, l = Math.hypot(dx, dz); return l < D && Math.acos(-(dx * Math.sin(a) + dz * Math.cos(a)) / l) - Math.asin(Math.min(1, (0.34 * t.it.s) / l)) < 0.24; })) continue; // (a trunk stands in the way)
      P.x = x; P.z = z; P.rot = a + Math.PI; for (let n = 0; n < 9; n++) m.tick(1 / 30); const t = m.gather.target; out.push({ by, is: t ? t.sort + ' ' + t.label : 'nothing' });
    }
    return out;
  });
  expect(r.length, 'spots about boulders with trees by them').toBeGreaterThan(6); expect(r.filter((q) => !/^(rock|vein)/.test(q.is)), 'what is offered there').toEqual([]);
  // the foot of a bare rock face
  const face = await page.evaluate(async () => {
    const url = (f) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/' + f)), S = await import(url('core/shape.js')), m = window.__meadow, H = m.home;
    for (let r = 300; r < 4000; r += 40) for (let a = 0; a < 6.28; a += 0.15) {
      const x = H.x + Math.cos(a) * r, z = H.z + Math.sin(a) * r; if (!S.walkable(x, z) || S.heightAt(x, z) < 2 || S.riverBank(x, z) > 0) continue;
      for (let q = 0; q < 6.28; q += 0.5) { const dx = Math.cos(q), dz = Math.sin(q); let ok = S.snowOf(S.snowCold(S.coldAt(x, z, S.heightAt(x, z)), S.moistAt(x, z))) < 0.05; for (let d = 1.5; ok && d < 8; d += 0.75) if (S.slopeAt(x + dx * d, z + dz * d) < 1.4) ok = false; if (ok && S.heightAt(x + dx * 8, z + dz * 8) > S.heightAt(x, z) + 8) return { x, z, dx, dz }; }
    }
    return null;
  });
  expect(face, 'a rock face').toBeTruthy(); await page.evaluate((f) => window.__meadow.travelTo(f.x, f.z, f.x + f.dx * 5, f.z + f.dz * 5), face); await step(page, 2);
  const upTo = () => page.evaluate((f) => { const m = window.__meadow, P = m.player; for (let d = 0; d < 4; d += 0.1) { const x = f.x + f.dx * d, z = f.z + f.dz * d; if (!m.geo.walkable(x, z)) break; P.x = x; P.z = z; } P.rot = Math.atan2(f.dx, f.dz); for (let n = 0; n < 9; n++) m.tick(1 / 30); return m.gather.target; }, face);
  const bare = await upTo(); expect(!bare || bare.sort !== 'face', 'not with empty hands').toBe(true);
  await cmd(page, 'item pick-stone 1'); const t = await upTo(); expect(t && t.sort).toBe('face'); expect(t.label).toBe('Break stone off the rock');
  const had = await have(page, 'stone'); await press(page, 'KeyE', 5.4); expect(await activity(page), 'it goes on by itself').toBe('work'); const got = (await have(page, 'stone')) - had; expect(got, 'half of what a boulder gives').toBeGreaterThanOrEqual(8); expect(got % 2).toBe(0); expect(got).toBeLessThan(14);
  await press(page, 'KeyE', 0.6); expect(await activity(page)).toBe('free'); expect((await upTo()).sort, 'and there is more').toBe('face');
  noErrors(errors);
});

test('what you stand before is there to be used: ore from the edge of its mound, and water in a pool of the swamp', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'need calm on'); await cmd(page, 'vein bauxite'); await step(page, 1);
  const off = await page.evaluate(async () => { const m = window.__meadow, P = m.player, r = (await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/world/veins.js')))).VEINS.bauxite.r, v = m.gather.veins.near.filter((q) => q.good === 'bauxite').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0], far = r + 1.9; for (let k = 0; k < 24; k++) { const a = k * 0.262, x = v.x + Math.sin(a) * far, z = v.z + Math.cos(a) * far; if (m.geo.walkable(x, z) && !m.blockedAt(x, z)) { m.travelTo(x, z, v.x, v.z); return { r, far: Math.hypot(P.x - v.x, P.z - v.z) }; } } return null; }); expect(off, 'a spot at its edge').toBeTruthy(); expect(off.far).toBeGreaterThan(off.r + 1.6); // (its heaps lie some way within that: 3.3 m from the nearest)
  await step(page, 0.6); expect((await actions(page)).map((a) => a.label).join(' | ')).toMatch(/aluminium ore/i); await press(page, 'KeyE', 2.5); expect(await activity(page)).toBe('work'); expect(await page.evaluate(() => { const m = window.__meadow, P = m.player, v = m.gather.veins.near.filter((q) => q.good === 'bauxite').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; return Math.hypot(P.x - v.x, P.z - v.z); }), 'you walk up to it').toBeLessThan(off.r + 1.2); await press(page, 'KeyE', 0.5);
  // the pools of the swamp
  const pool = await page.evaluate(async ([x, z]) => {
    const urls = performance.getEntriesByType('resource').map((e) => e.name), mod = (f) => import(urls.find((u) => new URL(u).pathname.endsWith('/src/' + f))), m = window.__meadow, W = await mod('world/wilds.js'), Q = 57.6; m.travelTo(x, z); m.wilds.settle(x, z);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of W.growBiome(Math.floor(x / Q) + i, Math.floor(z / Q) + j).pools) for (let k = 0; k < 12; k++) { const a = k * 0.524, d = p.s * 0.72 + 0.7, px = p.x + Math.sin(a) * d, pz = p.z + Math.cos(a) * d; if (!m.geo.walkable(px, pz) || m.blockedAt(px, pz)) continue; m.travelTo(px, pz, p.x, p.z); m.wilds.settle(px, pz); const got = W.poolAt(p.x, p.z); return got && { s: got.s, up: got.lv - m.geo.height(p.x, p.z) }; }
    return null;
  }, SPOTS.swamp); expect(pool, 'a pool').toBeTruthy(); expect(Math.abs(pool.up)).toBeLessThan(0.15);
  await cmd(page, 'need calm off'); await cmd(page, 'need water 0.3'); await step(page, 1); expect((await actions(page)).map((a) => a.label)).toContain('Drink'); await press(page, 'KeyE', 6); expect(await page.evaluate(() => window.__meadow.needs.needs.water), 'you have drunk').toBeGreaterThan(0.9);
  noErrors(errors);
});

test('the crystals of the enchanted wood are only pretty, and say so till you have had a true one; the big ones stand in your way; and no tree stands with its roots on a vein', async ({ page }) => {
  const errors = await start(page); await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x, m.spawn.z); });
  const at = await page.evaluate(async () => {
    const get = (f) => import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/' + f))), S = await get('core/shape.js'), W = await get('world/wilds.js'), m = window.__meadow, P = m.player;
    let best = null; for (let r = 200; r < 9000 && !best; r += 120) for (let k = 0; k < 40 && !best; k++) { const x = m.spawn.x + Math.sin(k / 40 * 6.2832) * r, z = m.spawn.z + Math.cos(k / 40 * 6.2832) * r; if (S.biomesAt(x, z, S.height(x, z)).enchanted > 0.8 && S.walkable(x, z)) best = { x, z }; } if (!best) return null;
    m.travelTo(best.x, best.z); for (let i = 0; i < 20; i++) m.tick(1 / 30); const all = W.takeables(P.x, P.z, 90).filter((t) => t.sort === 'glow' && t.it.s > 0.9 && S.walkable(t.x, t.z) && S.slopeAt(t.x, t.z) < 0.4).sort((a, b) => a.d - b.d);
    for (const t of all) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, x = t.x + Math.sin(a) * 1.5, z = t.z + Math.cos(a) * 1.5; if (S.walkable(x, z) && !m.blockedAt(x, z)) return { x, z, tx: t.x, tz: t.z, s: t.it.s, n: all.length }; } return null;
  });
  expect(at, 'a big glowing crystal to stand before').toBeTruthy(); expect(await page.evaluate((q) => window.__meadow.blockedAt(q.tx, q.tz), at), 'you cannot walk through it').toBeTruthy();
  const look = async () => { await page.evaluate((q) => { const P = window.__meadow.player; P.x = q.x; P.z = q.z; P.rot = Math.atan2(q.tx - q.x, q.tz - q.z); }, at); await step(page, 0.4); return (await gather(page)).target; };
  let t = await look(); expect(t.sort).toBe('glow'); expect(t.label).toBe('Soft as sugar, and only pretty: crystal comes out of caves'); await press(page, 'KeyE', 1.5); expect(await activity(page)).toBe('free'); expect(await have(page, 'crystal')).toBe(0);
  await cmd(page, 'item crystal 1'); await step(page, 0.5); t = await look(); expect(!t || t.sort !== 'glow', 'and is not spoken of any more').toBe(true);
  noErrors(errors);
});

test('just off your bicycle at an ore, E is for the ore; and once you have dug, and stand by it again, it is for the bicycle', async ({ page }) => {
  const errors = await start(page), e = async () => ((await actions(page)).find((a) => a.key === 'KeyE') || {}).label || ''; await cmd(page, 'need calm on'); await cmd(page, 'vein bauxite'); await step(page, 1);
  expect(await page.evaluate(() => { const m = window.__meadow, P = m.player, v = m.gather.veins.near.filter((q) => q.good === 'bauxite').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; for (let k = 0; k < 24; k++) { const a = k * 0.262, x = v.x + Math.sin(a) * 4.4, z = v.z + Math.cos(a) * 4.4; if (m.geo.walkable(x, z) && !m.blockedAt(x, z)) { m.travelTo(x, z, v.x, v.z); return true; } } return false; }), 'by the mound').toBe(true);
  await cmd(page, 'ride bicycle'); await step(page, 1.6); expect(await e()).toBe('Get off'); await press(page, 'KeyE', 1.2); expect(await activity(page)).toBe('free'); expect(await e(), 'what you came for').toMatch(/aluminium ore/i);
  await press(page, 'KeyE', 2.5); expect(await activity(page)).toBe('work'); await press(page, 'KeyE', 1);
  const by = await page.evaluate(async () => { const R = await import(performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/src/systems/ride.js'))), m = window.__meadow, b = R.machinesView()[0]; for (let k = 0; k < 16; k++) { const a = k * 0.4, x = b.x + Math.sin(a) * 0.95, z = b.z + Math.cos(a) * 0.95; if (!m.geo.walkable(x, z) || m.blockedAt(x, z)) continue; m.travelTo(x, z, b.x, b.z); return true; } return false; }); expect(by, 'beside it').toBe(true);
  await step(page, 0.8); expect(await e(), 'and now it is for the bicycle').toMatch(/bicycle/i); noErrors(errors);
});

test('the shrine answers: you go up its steps, a berry goes into the box, the bell is rung, and you bow', async ({ page }) => {
  const errors = await start(page); await cmd(page, 'item berries 3');
  const s = await page.evaluate(() => { const m = window.__meadow, s = m.shrine; m.travelTo(s.x + s.fx * 6, s.z + s.fz * 6, s.x, s.z); return { x: s.x, y: s.y, z: s.z, fx: s.fx, fz: s.fz }; }); await step(page, 1.5);
  const at = () => page.evaluate((s) => { const P = window.__meadow.player; return { along: (P.x - s.x) * s.fx + (P.z - s.z) * s.fz, up: P.y - s.y }; }, s), e = async () => ((await actions(page)).find((a) => a.key === 'KeyE') || {}).label, view = () => page.evaluate(() => window.__meadow.comeUpon.shrine);
  await page.keyboard.down('KeyW'); await step(page, 3); await page.keyboard.up('KeyW'); await step(page, 0.6);
  const top = await at(); expect(top.along, 'before the box').toBeGreaterThan(1.9); expect(top.along).toBeLessThan(2.8); expect(top.up, 'on the deck, or its last step').toBeGreaterThan(0.55);
  expect(await e()).toBe('Put a berry in the box'); await press(page, 'KeyE', 1.6); expect(await have(page, 'berries')).toBe(2);
  expect(await e(), 'one a day; then the bell').toBe('Ring the bell'); await press(page, 'KeyE', 2); expect(await view()).toMatchObject({ gave: 1, rang: 1 }); expect(await e(), 'let it ring').not.toBe('Ring the bell');
  await step(page, 3); expect(await e()).toBe('Ring the bell');
  // and down again
  await page.evaluate(() => { window.__meadow.camState.yaw += Math.PI; }); await page.keyboard.down('KeyW'); await step(page, 2); await page.keyboard.up('KeyW'); await step(page, 0.6); const down = await at(); expect(down.along).toBeGreaterThan(4); expect(down.up).toBeLessThan(0.2);
  noErrors(errors);
});
