// What your body needs (systems/needs.js): food, water, warmth, sleep and air; meals at a fire, water at a shore, a night's
// sleep, and what a faint costs you.
import { test, expect } from './harness.js';
import { open, teleport, activity, actions, toastText, noErrors } from './helpers.js';

/** The five, 0 to 1. */
const needs = (page) => page.evaluate(() => window.__meadow.needs.needs);
const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
const hour = (page) => page.evaluate(() => window.__meadow.hour());
const give = (page, key, n) => page.evaluate(([k, m]) => { for (let i = 0; i < m; i++) window.__meadow.pack.add('item', k); }, [key, n]);
/** Let some seconds of play go by, a tenth at a time (nothing here needs finer steps). */
const step = (page, secs) => page.evaluate((s) => { for (let i = 0; i < Math.round(s * 10); i++) window.__meadow.tick(0.1); }, secs);
const press = async (page, key, settle = 0.2) => { await step(page, 0.3); await page.keyboard.press(key); await step(page, settle); };
/** Let some hours of the game's clock go by, awake and lived through (an hour is 50 s of play), a second at a time. */
const live = (page, hours) => page.evaluate((h) => { for (let i = 0; i < h * 50; i++) window.__meadow.tick(1); }, hours);
/** The clock runs, and it is this hour of the first day. */
const hourOf = (page, h) => page.evaluate((q) => { const m = window.__meadow; m.command('time live'); m.days.set((q - 7.6) / 24); m.command('time live'); }, h);
const byFire = async (page) => { const c = await page.evaluate(() => window.__meadow.geo.FIRE_SPOT); await teleport(page, c.x + 0.9, c.z + 0.6, -1, -0.6); };
/** Pitch the tent out of the backpack, on the first level ground a little way from the start: you stand before its fire. */
async function pitch(page) {
  const s = await page.evaluate(() => { const m = window.__meadow, h = m.home, d = 1 / Math.hypot(m.spawn.x - h.x, m.spawn.z - h.z); return { x: m.spawn.x + (m.spawn.x - h.x) * d * 10, z: m.spawn.z + (m.spawn.z - h.z) * d * 10, fx: (m.spawn.x - h.x) * d, fz: (m.spawn.z - h.z) * d }; });
  await teleport(page, s.x, s.z, s.fx, s.fz);
  await page.evaluate((q) => { window.__meadow.player.rot = Math.atan2(q.fx, q.fz); }, s);
  await press(page, 'KeyI');
  await page.locator('#packGrid .slot.full[title="Tent"]').click();
  await page.locator('#packInfo button', { hasText: 'Pitch camp here' }).click();
  await step(page, 1);
}

test('needs: a day of play asks for about two meals, two drinks and a night of sleep, and a calm journey for nothing', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  await cmd(page, 'need all 1');
  await live(page, 12);
  const a = await needs(page), gone = { food: 1 - a.food, water: 1 - a.water, sleep: 1 - a.sleep };
  // half a day awake; the whole of it (sixteen hours awake, eight asleep) is 1.75 times that for food, 1.67 times for water
  expect(gone.food, 'food after twelve hours').toBeGreaterThan(0.33); expect(gone.food).toBeLessThan(0.45);
  expect(gone.water, 'water').toBeGreaterThan(0.5); expect(gone.water).toBeLessThan(0.66);
  expect(gone.sleep, 'sleep').toBeGreaterThan(0.36); expect(gone.sleep).toBeLessThan(0.48);
  expect(a.warmth, 'a day in summer is warm enough').toBeGreaterThan(0.95);
  expect((await page.evaluate(() => window.__meadow.needs.rings)).sort(), 'the low ones show under the clock').toEqual(['sleep', 'water']);
  // two meals of fish make it up, and some
  await give(page, 'cooked', 2);
  await cmd(page, 'need food 0.3');
  await press(page, 'KeyF', 3.6); const one = (await needs(page)).food - 0.3;
  expect(one * 2, 'two meals, against what the day took').toBeGreaterThan(gone.food * 1.4);
  await cmd(page, 'need calm on');
  await live(page, 2);
  const c = await needs(page);
  expect(Math.min(...Object.values(c)), 'a calm journey').toBe(1);
  expect(await page.locator('.need.on').count()).toBe(0);
  noErrors(errors);
});

test('needs: ashore after a cold night on the water you put on your warm clothes if it is cold now, not because it was', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm off'); await cmd(page, 'need clothes 1'); await cmd(page, 'time 13'); const view = () => page.evaluate(async () => { const all = performance.getEntriesByType('resource').map((e) => e.name), C = await import(all.find((n) => n.includes('/src/features/clothes.js'))), N = await import(all.find((n) => n.includes('/src/systems/needs.js'))); return { ...C.clothesView(), dressed: N.here.dressed, felt: N.here.felt }; });
  let v = await view(); for (let i = 0; i < 60 && !v.worn && i < 60; i++) { await step(page, 0.5); v = await view(); } await step(page, 12); v = await view(); expect(v.worn, 'a mild noon: they are off again').toBe(false);
  await cmd(page, 'ride sailboat'); await step(page, 1); await page.evaluate(async () => { const all = performance.getEntriesByType('resource').map((e) => e.name), N = await import(all.find((n) => n.includes('/src/systems/needs.js'))); N.here.dressed = true; }); // (the cold of the night)
  await cmd(page, 'ride off'); let ever = false; for (let i = 0; i < 24; i++) { await step(page, 0.25); ever = ever || (await view()).worn; } v = await view(); expect(v.felt, 'it is mild').toBeGreaterThan(13); expect(ever, 'no coat at noon').toBe(false);
  noErrors(errors);
});

test('needs: your warm clothes go by the air about you: running does not take them off, and standing still does not put them on', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'tick freeze'); await cmd(page, 'need calm off'); await cmd(page, 'need clothes 1');
  const r = await page.evaluate(async () => {
    const all = performance.getEntriesByType('resource').map((e) => e.name), N = await import(all.find((n) => n.includes('/src/systems/needs.js'))), H = N.here, out = { cold: [], mild: [] }, was = H.work, look = (hour, work) => { H.work = work; N.lookAbout(hour); return H.dressed; };
    for (let hour = 0; hour < 24; hour += 0.5) { H.work = 0; N.lookAbout(hour); const still = N.feltIn(H.air, { ...H, work: 0, dressed: false }); if (still < 12.5 && still > 7) out.cold.push([look(hour, 0), look(hour, 2), look(hour, 1), look(hour, 0)]); else if (still > 13.5 && still < 19) { H.dressed = false; out.mild.push([look(hour, 2), look(hour, 0), look(hour, 1)]); } }
    H.work = was; return out;
  });
  expect(r.cold.length + r.mild.length, 'hours of the day to look at').toBeGreaterThan(5); expect(r.cold.flat().every((on) => on), 'on, whatever you do: ' + JSON.stringify(r.cold)).toBe(true); expect(r.mild.flat().some((on) => on), 'off, whatever you do: ' + JSON.stringify(r.mild)).toBe(false); noErrors(errors);
});

test('needs: whoever walks on while eating has done with it: the bite is swallowed, and off you go', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need all 0.9'); await cmd(page, 'need food 0.3'); await cmd(page, 'item berries 1'); await step(page, 0.5);
  await press(page, 'KeyF', 0.2); const at = () => page.evaluate(() => { const m = window.__meadow; return { x: m.player.x, z: m.player.z, busy: m.activity.current, food: m.needs.needs.food }; }), a = await at(); expect(a.busy).toBe('rest');
  await page.keyboard.down('KeyW'); await step(page, 1.2); const b = await at(); expect(b.busy, 'done after a second').toBe('free'); expect(b.food, 'and it is eaten').toBeGreaterThan(a.food + 0.02); await step(page, 1); const c = await at(); await page.keyboard.up('KeyW'); expect(Math.hypot(c.x - a.x, c.z - a.z), 'on your way').toBeGreaterThan(2);
  noErrors(errors);
});

test('needs: a key pressed while you still eat is answered when you have done', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await hourOf(page, 22); await cmd(page, 'need sleep 0.3'); await cmd(page, 'need food 0.4'); await cmd(page, 'item berries 1'); await step(page, 0.2); const day = await page.evaluate(() => window.__meadow.days.now);
  await pitch(page); await press(page, 'KeyF', 0.4); expect(await activity(page), 'you are eating').toBe('rest'); await page.keyboard.press('KeyZ'); await step(page, 18);
  expect(await activity(page)).toBe('free'); expect(await page.evaluate(() => window.__meadow.days.now), 'and then you slept').toBe(day + 1); noErrors(errors);
});

test('needs: warmth falls in the cold, and rises by a fire, in the tent and in warm clothes', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=winter', '');
  await page.evaluate(() => window.__meadow.command('need all 0.6'));
  await live(page, 1.5);
  const cold = await needs(page);
  expect(cold.warmth, 'out in the snow').toBeLessThan(0.5);
  await pitch(page); // (its fire is lit as you pitch it, and you stand before that)
  await live(page, 1);
  const fire = await needs(page);
  expect(fire.warmth, 'by the fire').toBeGreaterThan(cold.warmth + 0.1);
  await press(page, 'KeyE', 1); await press(page, 'KeyX', 0.5); // (put it out)
  await cmd(page, 'need sleep 1'); await cmd(page, 'need warmth 0.3'); // (wide awake, and cold)
  await page.evaluate(() => { const m = window.__meadow, r = m.player.rot; m.player.x += Math.sin(r) * 3.2 + Math.cos(r) * 1.9; m.player.z += Math.cos(r) * 3.2 - Math.sin(r) * 1.9; });
  await step(page, 0.6);
  expect((await actions(page)).map((x) => x.id), 'the tent takes you in').toContain('sleep-tent');
  await press(page, 'KeyE', 11);
  expect((await needs(page)).warmth, 'in the tent').toBeGreaterThan(0.9);
  expect(await activity(page)).toBe('free');
  await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x, m.spawn.z); m.command('need clothes 1'); });
  await step(page, 5); // (the first time you both try them on, behind closed eyes)
  await cmd(page, 'need warmth 0.5');
  await live(page, 1.5);
  expect((await needs(page)).warmth, 'in warm clothes, in the same cold').toBeGreaterThan(0.6);
  noErrors(errors);
});

test('needs: a meal at the fire, and a drink out of your hands at the shore', async ({ page }) => {
  const errors = await open(page, 'weather=clear');
  // F with nothing to eat or drink by you says so
  await cmd(page, 'need food 0.4'); await press(page, 'KeyF'); expect(await toastText(page)).toContain('You are hungry, and carry nothing to eat');
  await page.evaluate(() => { const m = window.__meadow; m.pack.add('fish', 'perch', 24); m.command('need water 0.4'); });
  await byFire(page);
  await press(page, 'KeyE', 0.5); // (light it)
  await press(page, 'KeyE', 1.5); // (sit down by it)
  expect(await activity(page)).toBe('rest');
  expect(await page.locator('.fireside').isVisible()).toBe(true);
  await press(page, 'Digit1', 5);
  expect(await page.evaluate(() => [window.__meadow.pack.count('item', 'cooked'), window.__meadow.pack.count('fish')])).toEqual([2, 0]);
  await press(page, 'KeyF', 4);
  expect((await needs(page)).food).toBeGreaterThan(0.6);
  await press(page, 'KeyE', 0.8);
  expect(await activity(page)).toBe('free');
  const s = await page.evaluate(() => { const m = window.__meadow, g = m.geo; for (let a = 1; a < 7.3; a += 0.1) for (let t = 1; t < 1.3; t += 0.01) { const p = g.lakePoint(a, t); if (g.walkable(p.x, p.z)) { if (!g.onDock(p.x, p.z) && t < 1.12) return { x: p.x, z: p.z, fx: m.home.x - p.x, fz: m.home.z - p.z }; break; } } return null; });
  // (a few steps off already, and before what only passes the time: it is what the goal asks for)
  await cmd(page, 'goal eat'); const d = Math.hypot(s.fx, s.fz);
  await teleport(page, s.x - (s.fx / d) * 2, s.z - (s.fz / d) * 2, s.fx, s.fz); await page.evaluate((q) => { window.__meadow.player.rot = Math.atan2(q.fx, q.fz); }, s); await step(page, 1);
  expect((await actions(page))[0].id).toBe('drink');
  await teleport(page, s.x, s.z, s.fx, s.fz);
  await step(page, 0.6);
  expect((await actions(page)).map((x) => x.id)).toContain('drink');
  await press(page, 'KeyE', 4);
  expect((await needs(page)).water).toBeGreaterThan(0.95);
  // at a well the flask is filled, thirsty or not
  await page.evaluate(() => window.__meadow.pack.add('flask')); await cmd(page, 'goto well'); await step(page, 1);
  await page.evaluate(() => { const m = window.__meadow, p = m.player, off = (q) => Math.hypot(q.x - p.x, q.z - p.z), c = m.wilds.curios().things.filter((q) => q.kind === 'well').sort((a, b) => off(a) - off(b))[0], k = (c.r + 0.5) / off(c); p.slide = null; p.x = c.x + (p.x - c.x) * k; p.z = c.z + (p.z - c.z) * k; p.rot = Math.atan2(c.x - p.x, c.z - p.z); });
  await step(page, 0.6); const atWell = async () => (await actions(page)).find((a) => a.key === 'KeyE').label;
  expect(await atWell()).toBe('Fill the flask'); await press(page, 'KeyE', 4.5); expect(await atWell(), 'it is full').toBe('Drink from the well');
  noErrors(errors);
});

test('needs: water offers itself to whoever has never drunk, thirsty or not; on the jetty you stay on its planks and drink out of a pail', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need all 1');
  const far = await page.evaluate(() => { const m = window.__meadow, g = m.geo; let best = null; for (let s = 0.4; s < 0.98; s += 0.02) for (const w of [-0.9, 0, 0.9]) { const p = g.dockAt(s, w); if (g.onDock(p.x, p.z) && g.walkable(p.x, p.z)) best = p; } const o = g.dockAt(0, 0); return best && { x: best.x, z: best.z, fx: best.x - o.x, fz: best.z - o.z }; });
  await teleport(page, far.x, far.z, far.fx, far.fz); await page.evaluate((q) => { window.__meadow.player.rot = Math.atan2(q.fx, q.fz); }, far); await step(page, 1);
  expect((await actions(page)).map((a) => a.id), 'nobody has to be thirsty first').toContain('drink'); await press(page, 'KeyE', 1.2);
  const on = await page.evaluate(() => { const m = window.__meadow, p = m.player; return { dock: m.geo.onDock(p.x, p.z), y: p.y, planks: m.geo.height(p.x, p.z) }; }); expect(on.dock, 'they stand on the planks').toBe(true); expect(on.y).toBeGreaterThan(0.3);
  await step(page, 5); expect(await activity(page)).toBe('free'); await cmd(page, 'need all 1'); await step(page, 1); expect((await actions(page)).map((a) => a.id), 'who has drunk is asked again only when thirsty').not.toContain('drink');
  noErrors(errors);
});

test('needs: sleep passes the night in a few seconds, and the rock comes on meanwhile', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  await hourOf(page, 22);
  await cmd(page, 'need sleep 0.3');
  await step(page, 0.2);
  const before = await page.evaluate(() => [window.__meadow.days.now, window.__meadow.days.left, window.__meadow.doom.left]);
  await byFire(page);
  await press(page, 'KeyE', 0.5);
  await press(page, 'KeyZ', 14);
  expect(await activity(page)).toBe('free');
  const h = await hour(page), after = await page.evaluate(() => [window.__meadow.days.now, window.__meadow.days.left, window.__meadow.doom.left]);
  expect(h).toBeGreaterThan(7); expect(h).toBeLessThan(8.5);
  expect((await needs(page)).sleep).toBeGreaterThan(0.9);
  expect(after.slice(0, 2), 'another day, and one less left').toEqual([before[0] + 1, before[1] - 1]);
  expect((before[2] - after[2]) * 24, 'the hours the rock has come nearer by').toBeGreaterThan(9);
  noErrors(errors);
});

test('needs: a bicycle left on a steep slope rolls down to where it can stand; and when you faint, what you rode comes home with you, and she says so', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  await page.evaluate(() => { const h = window.__meadow.geo.heightAt; window.steep = (x, z) => Math.hypot(h(x + 0.8, z) - h(x - 0.8, z), h(x, z + 0.8) - h(x, z - 0.8)) / 1.6; });
  const spot = await page.evaluate(() => { const { geo, spawn: s } = window.__meadow; for (let r = 30; r < 1200; r += 10) for (let k = 0; k < 36; k++) { const x = s.x + Math.sin(k / 36 * 6.2832) * r, z = s.z + Math.cos(k / 36 * 6.2832) * r, q = window.steep(x, z); if (q > 0.62 && q < 0.95 && geo.walkable(x, z) && geo.heightAt(x, z) > 3) return { x, z, q }; } return null; }); expect(spot, 'a steep slope to stand on').toBeTruthy();
  const bike = () => page.evaluate(() => { const m = window.__meadow, b = m.store.machines.filter((q) => q.kind === 'bicycle').pop(); return { x: b.x, z: b.z, slope: window.steep(b.x, b.z), off: Math.hypot(b.x - m.player.x, b.z - m.player.z) }; });
  await teleport(page, spot.x, spot.z); await step(page, 0.5); await cmd(page, 'ride bicycle'); await step(page, 1.5); await press(page, 'KeyE', 0.4); const said = await toastText(page); await step(page, 12); const b = await bike();
  expect(b.slope, 'where it has rolled to').toBeLessThan(0.36); expect(b.off, 'and that is not far').toBeLessThan(45); if (b.off > 4) expect(said).toContain('rolls down to where it can stand');
  // a faint three hundred metres from home, beside it
  const from = await page.evaluate(() => { const m = window.__meadow, s = m.spawn; for (let r = 300; r < 700; r += 20) for (let k = 0; k < 24; k++) { const x = s.x + Math.sin(k / 24 * 6.2832) * r, z = s.z + Math.cos(k / 24 * 6.2832) * r; if (m.geo.walkable(x, z) && window.steep(x, z) < 0.2 && m.geo.heightAt(x, z) > 2) return [x, z]; } return null; });
  await page.evaluate(([x, z]) => window.__meadow.travelTo(x, z), from); await step(page, 1); await cmd(page, 'ride bicycle'); await step(page, 1); await cmd(page, 'ride off'); await step(page, 1); expect((await bike()).off).toBeLessThan(4);
  await cmd(page, 'need all 0.8'); await cmd(page, 'need food 0'); await live(page, 1.15); expect(await activity(page)).toBe('rest'); await step(page, 13); expect(await activity(page)).toBe('free');
  const at = await page.evaluate((f) => Math.hypot(window.__meadow.player.x - f[0], window.__meadow.player.z - f[1]), from); expect(at, 'carried home').toBeGreaterThan(60); expect((await bike()).off, 'and the bicycle stands there').toBeLessThan(40);
  noErrors(errors);
});

test('needs: whoever faints near the old observatory wakes in its cot, seen from within the round room, and then stands beside it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'goto observatory'); await step(page, 1); await cmd(page, 'tick freeze'); // (by the clock of the ticks alone)
  const at = () => page.evaluate(async () => { const all = performance.getEntriesByType('resource').map((e) => e.name), from = (f) => import(all.find((n) => n.includes('/src/' + f))), [O, R, S] = [await from('world/observatory.js'), await from('core/render.js'), await from('features/sleep.js')], p = window.__meadow.player, c = R.camera.position; return { you: O.inDome(p.x, p.z), eye: O.inDome(c.x, c.z), lie: p.lieAmt, asleep: !!p.asleep, shot: S.sleepView().shot, dark: +document.querySelector('#veil, .veil, #lids')?.style.opacity || 0 }; });
  await page.evaluate(() => { const m = window.__meadow, p = m.player; for (let k = 0; k < 16; k++) { const x = p.x + Math.sin(k * 0.3927) * 45, z = p.z + Math.cos(k * 0.3927) * 45; if (m.geo.walkable(x, z)) { p.x = x; p.z = z; break; } } }); await step(page, 0.5); expect((await at()).you, 'outside').toBe(false);
  await cmd(page, 'need all 0.8'); await cmd(page, 'need food 0'); await live(page, 1.03); expect(await activity(page)).toBe('rest'); let seen = null; for (let i = 0; i < 60 && !seen; i++) { await step(page, 0.2); const q = await at(); if (q.shot && q.lie > 0.9) seen = q; }
  expect(seen, 'you lie in the cot').toBeTruthy(); await step(page, 5); expect(await at(), 'in the room, and so is the eye').toMatchObject({ you: true, eye: true, asleep: true });
  await step(page, 6); expect(await activity(page)).toBe('free'); expect(await at(), 'and up again').toMatchObject({ you: true, asleep: false, shot: false }); noErrors(errors);
});

test('needs: starved, frozen or fallen from very high you faint; six hours are gone, you wake by a fire at your camp or at home, and all you carried is still there', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=winter', '');
  await give(page, 'wood', 5); await give(page, 'grain', 3);
  await page.evaluate(() => { const m = window.__meadow; m.pack.add('fish', 'perch', 31); m.command('need clothes 1'); });
  await step(page, 5); // (they are tried on)
  const pack = () => page.evaluate(() => window.__meadow.pack.view().filter(Boolean).map((i) => `${i.type} ${i.key} ${i.n}`).sort()), from = await pack();
  const fainted = async (why) => {
    await cmd(page, 'need all 0.8'); if (why !== 'fall') await cmd(page, `need ${why} 0`);
    const h = await hour(page), day = await page.evaluate(() => window.__meadow.days.now);
    if (why === 'fall') { await page.evaluate(() => window.__meadow.dropFrom(24)); await step(page, 4); } // (a roll takes the shock of 18 m, no more; and a tenth at a time you fall at half the pace: characters/moves.js takes no longer steps)
    else await live(page, 1.15); // (an hour at nothing, and down you go)
    expect(await activity(page), `down, for want of ${why}`).toBe('rest');
    await step(page, 13);
    expect(await activity(page)).toBe('free');
    const n = await needs(page), gone = ((await hour(page)) - h + 24) % 24;
    expect(Math.min(...Object.values(n)), 'a third of everything, at least').toBeGreaterThan(0.32);
    expect(gone, 'the hours a faint costs').toBeGreaterThan(6); expect(gone).toBeLessThan(7.5);
    expect((await page.evaluate(() => window.__meadow.days.now)) - day).toBeLessThan(2);
    expect(await page.evaluate(() => window.__meadow.needs.here.fire), 'a fire burns beside you, and warms you').toBeGreaterThan(20);
    expect(await pack(), 'nothing is lost').toEqual(from);
  };
  await fainted('food'); // (no camp yet: by the lake's fire)
  expect(await page.evaluate(() => { const m = window.__meadow, f = m.geo.FIRE_SPOT; return Math.hypot(m.player.x - f.x, m.player.z - f.z); }), 'at home').toBeLessThan(4);
  await pitch(page); const camp = await page.evaluate(() => [window.__meadow.player.x, window.__meadow.player.z]); from.splice(0, from.length, ...(await pack()));
  await page.evaluate(() => { const m = window.__meadow; m.command('need clothes 0'); m.travelTo(m.spawn.x, m.spawn.z); });
  await fainted('warmth');
  const atCamp = () => page.evaluate((c) => Math.hypot(window.__meadow.player.x - c[0], window.__meadow.player.z - c[1]), camp);
  expect(await atCamp(), 'at your camp').toBeLessThan(6);
  await page.evaluate(() => { const m = window.__meadow; m.travelTo(m.spawn.x + 14, m.spawn.z + 14); });
  await step(page, 0.5);
  await fainted('fall');
  expect(await atCamp(), 'at your camp again').toBeLessThan(6);
  noErrors(errors);
});
