// Coming down out of the air, marks you fly past, the day's number, the glider, and riding on land (machines/fast.js, systems/ride.js, systems/clock.js, features/waypoints.js, features/glider.js), with the map's trails (ui/maptrails.js).
import { test, expect } from './harness.js';
import { open, press, teleport, actions, noErrors } from './helpers.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
/** Let some seconds of play go by, a thirtieth at a time. */
const step = (page, secs) => page.evaluate((s) => { for (let i = 0; i < Math.round(s * 30); i++) window.__meadow.tick(1 / 30); }, secs);
/** Something out of the game's own modules: `fn([modules], arg)`, run in the page. */
const inside = (page, files, fn, arg) => page.evaluate(async ([files, fn, arg]) => { const all = performance.getEntriesByType('resource').map((e) => e.name), m = []; for (const f of files) m.push(await import(all.find((n) => n.includes('/src/' + f)))); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [files, fn.toString(), arg]);
/** Only the test's own seconds count: the page's frames wait. And no hunger comes in between. */
const quiet = async (page) => { await inside(page, ['core/clock.js'], ([K]) => { K.clock.frozen = true; }); await cmd(page, 'need all 1'); await cmd(page, 'need calm on'); await cmd(page, 'time 13'); };
/** Is it country without a tree for `r` metres round a spot (`open`), or all wood (`wood`), or all sea (`sea`)? The nearest such place to home, some way off. */
const country = (page, kind, r, from = 300) => inside(page, ['core/shape.js', 'systems/ride.js'], ([S, R], [kind, r, from]) => {
  const h = window.__meadow.home, is = { open: (x, z) => S.seaAt(x, z) < 0.02 && S.coverOf(S.intoWood(x, z)) < 0.02 && S.groveAt(x, z) < 0.05 && R.waterAt(x, z) === null, wood: (x, z) => S.seaAt(x, z) < 0.02 && S.coverOf(S.intoWood(x, z)) > 0.9 && R.waterAt(x, z) === null, sea: (x, z) => S.seaAt(x, z) > 0.95 }[kind];
  for (let d = from; d < 12000; d += 90) for (let k = 0; k < 40; k++) { const x = h.x + Math.sin(k * 0.157) * d, z = h.z + Math.cos(k * 0.157) * d; if (!is(x, z)) continue; let ok = true; for (let q = r / 4; q <= r && ok; q += r / 4) for (let i = 0; i < 12 && ok; i++) ok = is(x + Math.sin(i * 0.524) * q, z + Math.cos(i * 0.524) * q); if (ok) return { x, z }; }
  return null;
}, [kind, r, from]);
/** A machine with its tank full, in the air over a spot: so high, so fast, headed so. */
const aloft = (page, kind, q, { up = 60, v = 40, rot = 0 } = {}) => inside(page, ['systems/ride.js', 'systems/input.js'], ([R, I], [kind, q, up, v, rot]) => {
  const m = window.__meadow, P = m.player; I.keys.clear(); if (R.ride.on) { R.ride.v = 0; R.ride.air = false; m.command('ride off'); } m.command(`tp ${q.x} ${q.z}`); for (let i = 0; i < 10; i++) m.tick(1 / 30);
  R.getOn(R.addMachine(kind, P.x, P.z, rot, R.kindOf(kind).tank), true); for (let i = 0; i < 5; i++) m.tick(1 / 30); const s = R.ride; P.x = q.x; P.z = q.z; P.rot = s.head = s.face = rot; Object.assign(s, { air: true, wet: false, off: -9, v, vy: 0, alt: up, rolling: false }); P.y = R.topAt(P.x, P.z) + up; return s.on;
}, [kind, q, up, v, rot]);
/** Hold keys ('b' is S, 'f' W, 'run' Shift) for some seconds, or until `till` is so; how it stands then. */
const fly = (page, keys, secs, till = '') => inside(page, ['systems/ride.js', 'systems/input.js'], ([R, I], [keys, secs, till]) => {
  const m = window.__meadow, s = R.ride, P = m.player, when = till && new Function('s', `return ${till}`), notes = []; let t = 0, high = 0, up = 0, was = s.air; I.keys.clear(); keys.forEach((k) => I.keys.add(k));
  for (; t < secs; t += 1 / 30) { m.tick(1 / 30); if (s.note && notes[notes.length - 1] !== s.note) notes.push(s.note); high = Math.max(high, s.alt); if (s.air && !was) up++; was = s.air; if (when && when(s)) break; }
  I.keys.clear(); return { t, air: s.air, alt: s.alt, v: s.v, high, up, note: s.note, notes, x: P.x, z: P.z, rot: P.rot, on: s.on };
}, [keys, secs, till]);
/** Everything the game says from now on, not only the last of it: `await said()` gives what has come since it was last asked. */
const hears = async (page) => { await page.evaluate(() => { window.__said = []; new MutationObserver((l) => l.forEach((r) => r.addedNodes.forEach((n) => window.__said.push(n.textContent)))).observe(document.getElementById('toast'), { childList: true }); }); return () => page.evaluate(() => window.__said.splice(0)); };
/** Nothing pressed but Space, which slows it. */
const slowly = async (page, secs) => { await page.keyboard.down('Space'); const r = await fly(page, [], secs); await page.keyboard.up('Space'); return r; };

test('flight: what has begun to come down goes on by itself till it stands there, a jet on level ground and a seaplane on the water, unless you pull it up again', async ({ page }) => {
  test.setTimeout?.(300000); const errors = await open(page, 'weather=clear', ''); await quiet(page);
  const land = await country(page, 'open', 400), sea = await country(page, 'sea', 900); expect(land, 'open country').toBeTruthy(); expect(sea, 'open sea').toBeTruthy();
  for (const [kind, q] of [['jet', land], ['supersonic', land], ['seaplane', sea]]) {
    expect(await aloft(page, kind, q, { up: 60, v: 45 })).toBe(true); const a = await fly(page, ['b'], 40, 's.alt < 10'); expect(a.alt, `${kind}: down to ten metres`).toBeLessThan(10); expect(a.air).toBe(true);
    // the key let go
    const b = await fly(page, [], 14, '!s.air && Math.abs(s.v) < 0.1'); expect(b.air, `${kind} stands`).toBe(false); expect(Math.abs(b.v)).toBeLessThan(0.1); expect(b.high, 'and never rose').toBeLessThan(10.5); expect(b.up, 'nor lifted off again').toBe(0); expect(b.t, 'soon').toBeLessThan(10);
    expect(b.notes.join(' '), kind).toContain('It comes down by itself. W takes it up again.');
    if (kind !== 'seaplane') expect(await inside(page, ['core/shape.js', 'core/state.js', 'systems/ride.js'], ([S, C, R], q) => { const own = R.ride.kind.blocks.length; return S.walkable(q.x, q.z) && C.obstacles.filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 2.5).length <= own; }, b), 'clear of all that stands there').toBe(true);
    // and with S held all the way it stands as well, and stays (the seaplane skipped over the water for ever)
    await aloft(page, kind, q, { up: 40, v: 40 }); const c = await fly(page, ['b'], 45, '!s.air && Math.abs(s.v) < 0.1'); expect(c.air, `${kind}, S held`).toBe(false); expect(c.up).toBe(0); expect((await fly(page, ['b'], 3)).air).toBe(false);
    // pulled up at the last moment
    await aloft(page, kind, q, { up: 60, v: 45 }); await fly(page, ['b'], 40, 's.alt < 8'); const d = await fly(page, ['f'], 6); expect(d.air, `${kind} flies on`).toBe(true); expect(d.alt).toBeGreaterThan(20); expect((await fly(page, [], 3)).air).toBe(true);
  }
  noErrors(errors);
});

test('flight: the line beside the dial tells what is true of the land below: where the next level ground is, or the next water, and holding S goes there', async ({ page }) => {
  test.setTimeout?.(300000); const errors = await open(page, 'weather=clear', ''); await quiet(page); const said = await hears(page);
  const wood = await country(page, 'wood', 130); expect(wood, 'thick wood').toBeTruthy();
  await aloft(page, 'jet', wood, { up: 45, v: 22 });
  // over the wood, for some seconds, slowly
  for (let i = 0; i < 6; i++) {
    const a = await slowly(page, 1), told = await inside(page, ['core/shape.js', 'systems/ride.js', 'core/math.js'], ([S, R, M]) => { const s = R.ride, P = window.__meadow.player, p = s.good ? s.spot || s.seen : s.next; return { over: S.coverOf(S.intoWood(P.x, P.z)), good: s.good, p: p && { far: Math.hypot(p.x - P.x, p.z - P.z), off: M.angDiff(P.rot, Math.atan2(p.x - P.x, p.z - P.z)), wood: S.coverOf(S.intoWood(p.x, p.z)), sea: S.seaAt(p.x, p.z) } }; });
    if (told.over > 0.5) expect(a.note, 'not here').not.toMatch(/^Level ground (under you|: hold)/); if (!told.p || !a.note) continue;
    const m = /(\d+(?:\.\d+)?) (m|km) (ahead|to the|behind)/.exec(a.note); expect(m, a.note).toBeTruthy(); const far = +m[1] * (m[2] === 'km' ? 1000 : 1); expect(Math.abs(far - told.p.far), `${a.note} (${JSON.stringify(told.p)})`).toBeLessThan(Math.max(45, told.p.far * 0.2)); expect(told.p.wood, 'and there it is open').toBeLessThan(0.15); expect(told.p.sea).toBeLessThan(0.3);
    const ahead = Math.abs(told.p.off); if (/ ahead/.test(a.note)) expect(ahead).toBeLessThan(1.3); if (/behind/.test(a.note)) expect(ahead).toBeGreaterThan(1.8); if (/left/.test(a.note)) expect(told.p.off).toBeGreaterThan(0); if (/right/.test(a.note)) expect(told.p.off).toBeLessThan(0);
  }
  // S held: it goes to where it said there is a place, and stands there, in the open
  const b = await fly(page, ['b'], 90, '!s.air && Math.abs(s.v) < 0.1'); expect(b.air, 'it has come down: ' + b.notes.join(' / ')).toBe(false); expect(await inside(page, ['core/shape.js'], ([S], q) => S.coverOf(S.intoWood(q.x, q.z)), b), 'in the open').toBeLessThan(0.55);
  // the seaplane over land: to the water, how far and which way
  // (a lake is too small to come down on, and nothing is promised over it: it was past before the plane was down)
  const lake = await inside(page, ['core/shape.js'], ([S]) => { const h = window.__meadow.home, L = S.lakesNear(h.x, h.z, 6000).filter((l) => !l.frozen && S.seaAt(l.x, l.z) < 0.02).sort((a, b) => b.R0 - a.R0)[0]; return { x: L.x - 160, z: L.z }; }); await aloft(page, 'seaplane', lake, { up: 35, v: 34, rot: Math.PI / 2 }); expect((await fly(page, [], 11)).notes.join(' '), 'over the widest lake about').not.toContain('Open water');
  const land = await country(page, 'open', 200); await aloft(page, 'seaplane', land, { up: 60, v: 36 }); const c = await slowly(page, 4); expect(c.note).toMatch(/^No open water here\. The nearest: [\d.]+ k?m .*\. Hold S, and it goes there\.$/);
  const wet = await inside(page, ['systems/ride.js'], ([R]) => { const s = R.ride, P = window.__meadow.player; return { far: Math.hypot(s.next.x - P.x, s.next.z - P.z), water: R.waterAt(s.next.x, s.next.z) !== null }; }); expect(wet.water, 'there is water').toBe(true);
  if (wet.far < 2500) { const d = await fly(page, ['b'], 150, '!s.air && Math.abs(s.v) < 0.1'); expect(d.air, 'and there it comes down: ' + d.notes.join(' / ')).toBe(false); expect(await inside(page, ['systems/ride.js'], ([R], q) => R.waterAt(q.x, q.z) !== null, d)).toBe(true); }
  // in the seat of one that flies, E says how to come down
  await aloft(page, 'jet', land, { up: 60, v: 40 }); await step(page, 1); await page.keyboard.press('KeyE'); expect(await said()).toContain('You are in the air: hold S, and it comes down.');
  noErrors(errors);
});

/** Water before a shore: headed `a`, the land begins within 150 m, and behind you it is open sea. */
const beforeShore = (page) => inside(page, ['core/shape.js'], ([S]) => {
  const h = window.__meadow.home; for (let r = 500; r < 12000; r += 90) for (let k = 0; k < 40; k++) { const x = h.x + Math.sin(k * 0.157 + r) * r, z = h.z + Math.cos(k * 0.157 + r) * r; if (S.seaAt(x, z) < 0.98) continue; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, at = (d) => S.seaAt(x + Math.sin(a) * d, z + Math.cos(a) * d); if (at(150) < 0.02 && at(260) < 0.02 && at(-250) > 0.95 && at(-500) > 0.95) return { x, z, a }; } }
  return null;
});
test('flight: with the shore before it a seaplane that is to come down turns to open water and lies there, and Space takes it slowly to the beach', async ({ page }) => {
  test.setTimeout?.(240000); const errors = await open(page, 'weather=clear', ''); await quiet(page); const q = await beforeShore(page); expect(q, 'a shore').toBeTruthy(); const said = await hears(page);
  await aloft(page, 'seaplane', q, { up: 25, v: 40, rot: q.a }); const a = await fly(page, ['b'], 45, '!s.air && Math.abs(s.v) < 0.1'); expect(a.air, 'it lies on the water: ' + a.notes.join(' / ')).toBe(false); expect(a.up, 'and has not lifted off again').toBe(0); expect(a.t, 'soon').toBeLessThan(30); expect(a.notes.join(' ')).toContain('It turns to the nearest open water');
  // out there: how to get ashore
  expect((await fly(page, [], 1)).note).toBe('Space: slowly, to the shore.'); await page.keyboard.press('KeyE'); expect(await said()).toContain('No land within reach. Point it at the shore and hold Space.');
  const b = await slowly(page, 6); expect(b.air).toBe(false); expect(b.v, 'as fast as one rows, and faster far out').toBeGreaterThan(4); expect(b.v).toBeLessThan(13.5); expect((await fly(page, [], 0.1)).note, 'and it is not said again').toBe('');
  await inside(page, ['systems/ride.js'], ([R]) => { const P = window.__meadow.player, [x, z] = R.coasts(P.x, P.z).next().value; P.rot = R.ride.head = R.ride.face = Math.atan2(x - P.x, z - P.z); });
  let c = null, off = null; for (let i = 0; i < 40 && !off; i++) { c = await slowly(page, 3); off = (await actions(page)).find((o) => o.id === 'ride-off'); } expect(off, 'the beach is in reach').toBeTruthy(); expect(c.up, 'it never flew').toBe(0); expect(c.v, 'and it comes in at a walk').toBeLessThan(3);
  // (and off it, through the shallows)
  await page.keyboard.press('KeyE'); const ashore = () => inside(page, ['systems/ride.js', 'core/shape.js'], ([R, S]) => { const P = window.__meadow.player; return !R.ride.on && S.walkable(P.x, P.z); }); let dry = false; for (let i = 0; i < 12 && !dry; i++) { await step(page, 1); dry = await ashore(); } expect(dry, 'you stand on the land').toBe(true);
  noErrors(errors);
});

test('flight: an empty tank says whether you have with you what it burns, and where the nearest of it lies, in a hold or a chest of yours; the page of the keys has a line for each machine', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await quiet(page); const said = await hears(page), land = await country(page, 'open', 120); await cmd(page, `tp ${land.x} ${land.z}`); await step(page, 1);
  const says = async () => { await page.waitForTimeout(450); return (await fly(page, [], 0.1)).note; }, NONE = 'The tank is empty, and you have no fuel with you';
  /** So much fuel in the first place of a hold: of the machine you sit in (''), or of one that is set down for it, 6 m off. */
  const lay = (kind, n) => inside(page, ['systems/ride.js'], ([R], [kind, n]) => { const P = window.__meadow.player, it = kind ? [...R.inSight()].map((e) => e.it).find((q) => q.kind === kind) || R.addMachine(kind, P.x + 6, P.z) : R.ride.it; it.hold[0] = n ? { type: 'item', key: 'fuel', n } : null; }, [kind, n]);
  await cmd(page, 'build chest now'); await cmd(page, 'ride buggy'); await step(page, 0.6); await cmd(page, 'fuel empty'); expect(await says()).toBe(`${NONE}, nor in any chest. It waits for you here.`);
  await inside(page, ['systems/save.js'], ([S]) => { S.store.built.find((it) => it.kind === 'chest').slots[0] = { type: 'item', key: 'fuel', n: 40 }; const P = window.__meadow.player; P.x += 60; P.z += 5; }); expect(await says()).toMatch(new RegExp(`^${NONE}\\. 40 lie in your chest, \\d0 m (ahead|to the left|to the right|behind you)[^.]*\\. It waits for you here\\.$`));
  await lay('sailboat', 1); await step(page, 0.5); expect(await says(), 'the nearest').toBe(`${NONE}. 1 lies in the hold of the sailing boat beside you. It waits for you here.`);
  await lay('', 30); expect(await says()).toBe(`${NONE}. 30 lie in its own hold: T opens it. It waits for you here.`);
  await cmd(page, 'item fuel 20'); expect(await says()).toBe('The tank is empty. F fills it.'); await page.keyboard.press('KeyF'); await step(page, 0.3); expect((await said()).join('\n')).toMatch(/^10 fuel put in\. The tank is full, enough for \d+ km\.$/m); expect(await says()).toBe('');
  // the balloon burns something else
  await cmd(page, 'ride off'); await cmd(page, 'ride balloon'); await step(page, 0.6); await cmd(page, 'fuel empty'); const some = await inside(page, ['systems/items.js'], ([I]) => I.have('coal') + I.have('wood')); expect(await says()).toMatch(some ? /^No fuel: F puts in coal or wood\.$/ : /^No fire, and you have no coal or wood with you, nor in any chest\./); await cmd(page, 'ride off');
  await page.keyboard.press('KeyH'); const keys = page.locator('#controls .for-keys'); await expect(keys).toBeVisible(); for (const t of ['In a machine', 'Buggy', 'Sailing boat', 'Aeroplanes', 'it lands by itself', 'goes slowly, to a shore']) await expect(keys).toContainText(t);
  noErrors(errors);
});

test('flight: a mark you set yourself is let go of when you have flown over it and on, or come down by it; one you must stand before stays', async ({ page }) => {
  test.setTimeout?.(240000); const errors = await open(page, 'weather=clear', ''); await quiet(page); const said = await hears(page);
  const land = await country(page, 'open', 400), mark = (id, name, d, side = 0) => inside(page, ['features/waypoints.js'], ([W], [id, name, d, side]) => { const P = window.__meadow.player, n = Math.sin(P.rot), c = Math.cos(P.rot); W.track({ id, name, x: P.x + n * d + c * side, z: P.z + c * d - n * side }); }, [id, name, d, side]), on = () => inside(page, ['features/waypoints.js'], ([W]) => { const T = W.tracked(), P = window.__meadow.player; return T ? { id: T.id, far: Math.hypot(T.x - P.x, T.z - P.z) } : null; });
  await aloft(page, 'jet', land, { up: 200, v: 200 }); await mark('spot:4,1000,1000', '41.0° N, 3.0° E', 900, 120); await fly(page, [], 3); expect((await on()).id, 'still before you').toBe('spot:4,1000,1000');
  await fly(page, [], 4); expect(await on(), 'just passed: you may want to turn back to it').toMatchObject({ id: 'spot:4,1000,1000' }); await fly(page, [], 8); expect(await on(), 'gone').toBeNull(); expect(await said()).toContain('41.0° N, 3.0° E lies behind you: its mark is off the map.');
  // wide of it, it stays
  await aloft(page, 'jet', land, { up: 200, v: 200 }); await mark('spot:4,1000,1001', 'A far spot', 900, 700); await fly(page, [], 16); expect(await on(), 'you never came near it').toBeTruthy();
  // one of the goals' own, and a survey stone you have not read
  for (const id of ['land:iron', 'waystone:nobody-has-read-it']) { await aloft(page, 'jet', land, { up: 200, v: 200 }); await mark(id, 'The thing itself', 900); await fly(page, [], 14); const T = await on(); if (id !== 'land:iron') expect(T, id).toMatchObject({ id }); expect((await said()).join(' ')).not.toMatch(/The thing itself lies behind you/); }
  // come down some way off it
  await aloft(page, 'jet', land, { up: 50, v: 30 }); await mark('spot:4,1000,1002', '41.1° N, 3.1° E', 60, 90); await fly(page, ['b'], 40, '!s.air && Math.abs(s.v) < 0.1'); await step(page, 0.2); expect(await on(), 'you are there: the ore, whose mark waited, is what you go for again').toMatchObject({ id: 'land:iron' });
  // and driving past one
  await inside(page, ['systems/ride.js'], ([R]) => { R.ride.v = 0; }); await cmd(page, 'ride off'); await cmd(page, `tp ${land.x} ${land.z}`); await cmd(page, 'ride buggy'); await step(page, 1); await mark('spot:4,1000,1003', '41.2° N, 3.2° E', 16); await inside(page, ['systems/ride.js'], ([R]) => { R.ride.v = 16; }); await step(page, 0.3); expect(await on()).toMatchObject({ id: 'land:iron' }); expect((await said()).join('\n')).toContain('You have reached 41.2° N, 3.2° E. On to the thing itself, ');
  noErrors(errors);
});

test('the day: its number changes at five in the morning, by home\'s clock, so that no day has two mornings; a night\'s sleep shows the new one when you wake; the rock still falls on the evening of day 80', async ({ page }) => {
  const errors = await open(page, 'weather=clear', '');
  const at = (day, hour) => inside(page, ['systems/clock.js'], ([C], [day, hour]) => { C.setDays(C.momentOf(day, hour)); return [C.dayNow(), C.daysLeft(), +C.clockHour().toFixed(2)]; }, [day, hour]), to = (gone) => inside(page, ['systems/clock.js'], ([C], g) => { C.setDays(g); return [C.dayNow(), C.daysLeft(), +C.clockHour().toFixed(2)]; }, gone);
  expect(await to(0), 'you wake on the first').toEqual([1, 80, 7.6]); const h = (n, hour) => n + (hour - 7.6) / 24; // (n: how many nights ago that was)
  expect(await to(h(1, 0.5)), 'midnight is past: still the first').toEqual([1, 80, 0.5]); expect(await to(h(1, 4.95))).toEqual([1, 80, 4.95]); expect(await to(h(1, 5.05)), 'five o\'clock').toEqual([2, 79, 5.05]); expect(await to(h(1, 7.5))).toEqual([2, 79, 7.5]); expect(await to(h(1, 7.7)), 'one morning').toEqual([2, 79, 7.7]);
  for (const [d, o] of [[1, 9], [35, 5], [35, 7.5], [35, 23], [35, 4.9], [80, 20.9]]) expect(await at(d, o), `day ${d}, ${o}`).toEqual([d, 81 - d, o]);
  // the strike: where it was, a night and a morning from now
  const S = await inside(page, ['systems/doom.js', 'systems/clock.js'], ([D, C]) => { C.setDays(D.STRIKE - 1e-4); return { at: D.STRIKE, day: C.dayNow(), left: C.daysLeft(), hour: +C.clockHour().toFixed(1) }; }); expect(S).toEqual({ at: 79 + (21 - 7.6) / 24, day: 80, left: 1, hour: 21 });
  expect(await cmd(page, 'day 12')).toBe('Day 12, 69 left.'); expect(await cmd(page, 'day +1')).toBe('Day 13, 68 left.');
  // a night: to bed on the third, up on the fourth, and its card then
  await at(3, 22); await step(page, 1); await cmd(page, 'time live'); await cmd(page, 'need all 1'); await cmd(page, 'need sleep 0.3'); const fire = await page.evaluate(() => window.__meadow.geo.FIRE_SPOT); await teleport(page, fire.x + 0.9, fire.z + 0.6, -1, -0.6); await press(page, 'KeyE', 0.5);
  const cards = await page.evaluate(() => { window.__cards = []; new MutationObserver(() => { const c = document.querySelector('.region-card .rc-name'); if (c && c.textContent !== window.__cards.at(-1)?.name) window.__cards.push({ name: c.textContent, busy: window.__meadow.activity.current }); }).observe(document.body, { subtree: true, childList: true, characterData: true }); return 1; }); expect(cards).toBe(1);
  await press(page, 'KeyZ', 14); await step(page, 3); expect((await at0(page))[0]).toBe(4); const seen = await page.evaluate(() => window.__cards); expect(seen.map((c) => c.name)).toContain('Day 4'); expect(seen.find((c) => c.name === 'Day 4').busy, 'not over the night').not.toBe('rest');
  noErrors(errors);
});
const at0 = (page) => inside(page, ['systems/clock.js'], ([C]) => [C.dayNow(), C.daysLeft(), C.clockHour()]);

test('the glider: it is told where it is and how it opens, the backpack shows it, and where the land falls away before you Space leaps off and opens it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await quiet(page);
  // a rim: level where you stand, and the land well down before you
  const rim = await inside(page, ['core/shape.js'], ([S]) => { const h = window.__meadow.home; for (let r = 200; r < 9000; r += 45) for (let k = 0; k < 60; k++) { const x = h.x + Math.sin(k * 0.1047) * r, z = h.z + Math.cos(k * 0.1047) * r, y = S.heightAt(x, z); if (y < 12 || !S.walkable(x, z)) continue; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, low = (d) => y - S.heightAt(x + Math.sin(a) * d, z + Math.cos(a) * d); if (low(5) > 3.2 && low(9) > 6 && low(15) > 10 && low(26) > 14 && low(-6) < 1.5 && S.walkable(x - Math.sin(a) * 3, z - Math.cos(a) * 3)) return { x, z, a }; } } return null; }); expect(rim, 'a rim').toBeTruthy();
  const stand = async (a) => { await page.evaluate(([x, z, a]) => { const m = window.__meadow, P = m.player; P.x = x; P.z = z; P.slide = null; P.rot = a; m.camState.yaw = a + Math.PI; }, [rim.x, rim.z, a]); await step(page, 0.4); return (await actions(page)).find((q) => q.id === 'jump'); };
  expect((await stand(rim.a)).label, 'without one Space is only the jump').toBe('Jump');
  const said = await hears(page); await cmd(page, 'make glider'); await step(page, 3.2); expect((await said()).join('\n')).toMatch(/^The glider is yours, rolled up on top of your backpack\. Jump off a height, and in the air press Space: it opens\./m);
  // in the backpack
  await page.keyboard.press('KeyI'); await step(page, 0.3); const chip = page.locator('#packGrid .on-top'); await expect(chip).toHaveText('Glider, on top'); await chip.click(); await expect(page.locator('#packInfo')).toContainText('takes no place'); await expect(page.locator('#packInfo')).toContainText('press Space: it opens'); await page.locator('#packGrid .slot').first().click(); await expect(page.locator('#packInfo')).not.toContainText('takes no place'); await page.keyboard.press('Escape'); await step(page, 0.3);
  // offered at the rim, on the screen too, and not with your back to it
  expect((await stand(rim.a)).label).toBe('Leap off: Space again opens the glider'); await expect(page.locator('#promptPrimary, #promptExtra').filter({ hasText: 'opens the glider' }).first()).toBeAttached(); expect((await stand(rim.a + Math.PI)).label).toBe('Jump'); await stand(rim.a);
  // and so it goes: Space, and Space again, even a moment too soon, with the rim still close under you: it opens as soon as there is room
  const now = () => page.evaluate(() => [window.__meadow.moves.mode, window.__meadow.glider.open]);
  await page.keyboard.press('Space'); await step(page, 0.3); expect(await now()).toEqual(['air', false]); await page.keyboard.press('Space'); await step(page, 1.3); expect(await now()).toEqual(['glide', true]); expect((await actions(page)).find((q) => q.id === 'jump').label).toBe('Fold the glider'); const from = await page.evaluate(() => window.__meadow.player.y); await step(page, 3); expect(await now(), 'and it carries you').toEqual(['glide', true]); expect(from - await page.evaluate(() => window.__meadow.player.y)).toBeGreaterThan(2);
  noErrors(errors);
});

test('the buggy: you can get in from a step or two off all round it; it says how far its fuel takes you; and the days stand while you read the map in it, till it rolls', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await quiet(page);
  const land = await country(page, 'open', 60); await cmd(page, `tp ${land.x} ${land.z}`); await step(page, 1); await cmd(page, 'ride buggy'); await step(page, 1.5);
  const fuel = () => page.evaluate(() => document.querySelector('.dial .tank small').textContent), full = await fuel(); expect(full).toMatch(/^fuel \d+ km$/); expect(+full.match(/\d+/)[0], 'about thirty kilometres').toBeGreaterThan(24); expect(+full.match(/\d+/)[0]).toBeLessThan(42);
  // the clock: it stands while the map is open and the buggy stands; it runs once it rolls
  await cmd(page, 'time live'); await inside(page, ['core/clock.js'], ([K]) => { K.clock.frozen = true; }); const days = () => inside(page, ['systems/clock.js'], ([C]) => C.daysGone()), over = async (secs) => { const a = await days(); await step(page, secs); return (await days()) - a; };
  expect(await over(3), 'it runs').toBeGreaterThan(0); await page.keyboard.press('KeyM'); await step(page, 0.2); await expect(page.locator('#mapPanel')).toBeVisible(); expect(await over(4), 'the map open, the buggy at rest').toBe(0);
  await inside(page, ['systems/ride.js'], ([R]) => { R.ride.v = 6; }); expect(await over(0.5), 'it rolls').toBeGreaterThan(0); await inside(page, ['systems/ride.js'], ([R]) => { R.ride.v = 0; }); await page.keyboard.press('KeyM'); await step(page, 0.4);
  await page.keyboard.press('Escape'); await step(page, 0.2); if (await page.evaluate(() => window.__meadow.menu().open)) { expect(await over(3), 'and the menu').toBe(0); await page.keyboard.press('Escape'); await step(page, 0.4); }
  // out of it, and round it: sixteen ways, a step and two steps off, and not from farther
  const it = await inside(page, ['systems/ride.js'], ([R]) => { const s = R.ride; window.__it = s.it; return true; }); expect(it).toBe(true); await page.keyboard.press('KeyE'); await step(page, 0.8);
  const ring = await page.evaluate(() => { const m = window.__meadow, it = window.__it, P = m.player, out = {}; for (const off of [0.8, 1.9, 3.2]) { let row = ''; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, n = Math.sin(a), c = Math.cos(a), q = it.rot || 0; let t = 0; while (Math.hypot(Math.max(0, Math.abs(n) * t - 1), Math.max(0, Math.abs(c) * t - 2.05)) < off) t += 0.02; const x = n * t, z = c * t; P.x = it.x + Math.cos(q) * x + Math.sin(q) * z; P.z = it.z - Math.sin(q) * x + Math.cos(q) * z; P.slide = null; P.move = 0; m.tick(1 / 60); row += m.actions().some((o) => o.id === 'ride-on') ? 'x' : '.'; } out[off] = row; } return out; });
  expect(ring).toEqual({ 0.8: 'x'.repeat(16), 1.9: 'x'.repeat(16), 3.2: '.'.repeat(16) });
  // filled up, it says for how far that is
  const said = await hears(page); await cmd(page, 'item fuel 5'); await page.evaluate(() => { const m = window.__meadow, it = window.__it, P = m.player; P.x = it.x + 2; P.z = it.z; m.command('fuel empty'); }); await step(page, 0.4); await page.keyboard.press('KeyF'); await step(page, 0.3); expect((await said()).join('\n')).toMatch(/^5 fuel put in\. The tank is half full, enough for [\d.]+ k?m\.$/m);
  noErrors(errors);
});

test('the buggy: it glances off a trunk that it does not hit square, stops at one that it does and works its way round it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await quiet(page);
  const land = await country(page, 'open', 80); await cmd(page, `tp ${land.x} ${land.z}`); await step(page, 1); await cmd(page, 'ride buggy'); await step(page, 1);
  /** At a trunk (0.4 m thick, set up for this) 14 m ahead, `off` metres to the side of its middle, at 14 m/s: how it goes on, W held. */
  const drive = (off, secs) => inside(page, ['systems/ride.js', 'systems/input.js', 'core/state.js'], ([R, I, C], [land, off, secs]) => {
    const m = window.__meadow, s = R.ride, P = m.player, o = { x: land.x + off, z: land.z + 14, r: 0.4 }; C.obstacles.push(o); I.keys.clear(); P.x = land.x; P.z = land.z; P.rot = s.head = s.face = 0; s.v = 14; s.turn = s.steer = 0; I.keys.add('f'); let least = 99, near = 99, passed = 0, t = 0;
    for (; t < secs; t += 1 / 30) { m.tick(1 / 30); near = Math.min(near, Math.hypot(P.x - o.x, P.z - o.z)); if (P.z > land.z + 11) least = Math.min(least, s.v); if (!passed && P.z > o.z + 2) passed = t; if (passed && t > passed + 0.3) break; }
    I.keys.clear(); C.obstacles.splice(C.obstacles.indexOf(o), 1); s.v = 0; return { least, near, passed, rot: P.rot, v: s.v };
  }, [land, off, secs]);
  const wide = await drive(2.5, 4); expect(wide.passed, 'clear of it').toBeGreaterThan(0); expect(wide.least).toBeGreaterThan(13);
  const graze = await drive(1.1, 4); expect(graze.near, 'it touches').toBeLessThan(1.45); expect(graze.passed, 'and goes on by').toBeGreaterThan(0); expect(graze.passed).toBeLessThan(2.5); expect(graze.least, 'with most of its speed').toBeGreaterThan(7);
  const half = await drive(-0.8, 5); expect(half.passed, 'on the other side as well').toBeGreaterThan(0); expect(half.least).toBeGreaterThan(3);
  const square = await drive(0.05, 12); expect(square.least, 'square on: it stops').toBeLessThan(2.5); expect(square.passed, 'and with W held it gets round').toBeGreaterThan(0);
  noErrors(errors);
});

// ───────────── riding, landing and the water's edge (sky2, 2026-12-27) ─────────────
/** A trunk 10 m ahead of what you ride, `off` metres to the side of its middle, W held: the most it was turned (degrees), the least speed, whether it came past. */
const graze = (page, land, kind, off, v, secs) => inside(page, ['systems/ride.js', 'systems/input.js', 'core/state.js'], ([R, I, C], [land, kind, off, v, secs]) => {
  const m = window.__meadow, s = R.ride, P = m.player; I.keys.clear(); if (s.on && s.kind.id !== kind) { s.v = 0; R.getOff(true); P.slide = null; } if (!s.on) { m.command(`tp ${land.x} ${land.z}`); m.tick(1 / 30); m.command('ride ' + kind); for (let i = 0; i < 20; i++) m.tick(1 / 30); }
  const o = { x: land.x + off, z: land.z + 10, r: 0.4 }; C.obstacles.push(o); P.x = land.x; P.z = land.z; P.rot = s.head = s.face = 0; s.v = v; s.turn = s.steer = 0; s.hit = -9; I.keys.add('f'); let turned = 0, least = 99, past = 0;
  for (let t = 0; t < secs; t += 1 / 30) { m.tick(1 / 30); const h = s.kind.own ? s.head : P.rot, a = Math.atan2(Math.sin(h), Math.cos(h)) * 180 / Math.PI; if (Math.abs(a) > Math.abs(turned)) turned = a; if (t > 0.2) least = Math.min(least, s.v); if (!past && P.z > o.z + 1.5) past = t; if (past && t > past + 0.2) break; }
  I.keys.clear(); C.obstacles.splice(C.obstacles.indexOf(o), 1); s.v = 0; return { turned: Math.abs(turned), least, past };
}, [land, kind, off, v, secs]);

test('riding: a trunk that wheels or a board graze costs some way, and turns them by no more than fifteen degrees; square on it stops them', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await quiet(page); const land = await country(page, 'open', 60);
  for (const [kind, v, offs, square] of [['bicycle', 8, [0.35, 0.5, 0.65], 0.02], ['buggy', 14, [0.6, 0.8, 1.1], 0.05], ['board', 14, [0.3, 0.45], 0.02]]) {
    for (const off of offs) { const a = await graze(page, land, kind, off, v, 4), at = `${kind}, ${off} m to the side: ${JSON.stringify(a)}`; expect(a.past, at).toBeGreaterThan(0); expect(a.turned, at).toBeLessThan(15.5); expect(a.least, at).toBeGreaterThan(v * 0.2); expect(a.least, at).toBeLessThan(v); }
    const b = await graze(page, land, kind, square, v, 9); expect(b.least, `${kind}, square on`).toBeLessThan(2.2); expect(b.past, 'and with W held it gets round it').toBeGreaterThan(0);
  }
  noErrors(errors);
});

test('riding: a buggy that meets a parked machine squarely stops there, and is not turned round; and a jet let go of at fourteen metres stands a few seconds later', async ({ page }) => {
  test.setTimeout?.(240000); const errors = await open(page, 'weather=clear', ''); await quiet(page); const land = await country(page, 'open', 60);
  await cmd(page, `tp ${land.x} ${land.z}`); await step(page, 0.5); const a = await inside(page, ['systems/ride.js', 'systems/input.js'], ([R, I], land) => {
    const m = window.__meadow, s = R.ride, P = m.player; m.command('ride buggy'); for (let i = 0; i < 20; i++) m.tick(1 / 30); R.addMachine('jet', land.x, land.z + 14, Math.PI / 2, 10); for (let i = 0; i < 10; i++) m.tick(1 / 30);
    P.x = land.x; P.z = land.z; P.rot = s.head = s.face = 0; s.v = 12; s.turn = s.steer = 0; s.hit = -9; I.keys.clear(); I.keys.add('f'); let turned = 0, least = 99; for (let t = 0; t < 3; t += 1 / 30) { m.tick(1 / 30); turned = Math.max(turned, Math.abs(Math.atan2(Math.sin(P.rot), Math.cos(P.rot))) * 180 / Math.PI); if (t > 0.3) least = Math.min(least, s.v); } I.keys.clear(); s.v = 0; m.command('ride off'); return { turned, least, z: P.z - land.z };
  }, land); expect(a.least, JSON.stringify(a)).toBeLessThan(2.5); expect(a.turned, JSON.stringify(a)).toBeLessThan(15.5);
  for (const kind of ['supersonic', 'jet']) { await aloft(page, kind, land, { up: 60, v: 45 }); const b = await fly(page, ['b'], 40, 's.alt < 14'); expect(b.alt, kind).toBeLessThan(14); const c = await fly(page, [], 14, '!s.air && Math.abs(s.v) < 0.1'); expect(c.air).toBe(false); expect(c.t, `${kind}: ${c.notes.join(' / ')}`).toBeLessThan(6.5); }
  noErrors(errors);
});

/** A stretch of fence near home with a length of it on either side: `{ x, z: its middle, ux, uz: along it }`. */
const fence = (page) => inside(page, ['world/pathside.js'], ([W]) => {
  const h = window.__meadow.home, runsOn = (a, b) => Math.hypot(a.x + Math.cos(a.ry) * a.len - b.x, a.z - Math.sin(a.ry) * a.len - b.z) < 0.1;
  for (let d = 0; d < 6000; d += 100) for (let k = 0; k < 24; k++) { const F = W.fenceSpots(h.x + Math.sin(k * 0.262) * d, h.z + Math.cos(k * 0.262) * d, 100); for (let i = 1; i + 1 < F.length; i++) if (runsOn(F[i], F[i + 1]) && runsOn(F[i - 1], F[i])) { const f = F[i]; return { x: f.x + Math.cos(f.ry) * f.len / 2, z: f.z - Math.sin(f.ry) * f.len / 2, ux: Math.cos(f.ry), uz: -Math.sin(f.ry) }; } }
  return null;
});

test('riding: a fence turns wheels aside or stops them, and says so; on skates and on the board you hop over it by yourself', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await quiet(page); const rail = await fence(page); expect(rail, 'a fence').toBeTruthy(); await cmd(page, `tp ${rail.x} ${rail.z}`); await step(page, 1);
  /** At the fence at an angle to it, from one side of it: whether you came across, how high over the ground you were then, how far you went. */
  const at = (kind, deg, v, secs) => inside(page, ['systems/ride.js', 'systems/input.js', 'core/shape.js', 'core/state.js'], ([R, I, S, C], [rail, kind, deg, v, secs]) => {
    for (let i = C.obstacles.length; i--;) if (Math.hypot(C.obstacles[i].x - rail.x, C.obstacles[i].z - rail.z) < 60) C.obstacles.splice(i, 1); // (nothing but the fence stands there)
    const m = window.__meadow, s = R.ride, P = m.player, q = deg * Math.PI / 180, n = [rail.uz, -rail.ux], rot = Math.atan2(rail.ux * Math.cos(q) - n[0] * Math.sin(q), rail.uz * Math.cos(q) - n[1] * Math.sin(q)), side = () => (P.x - rail.x) * rail.uz - (P.z - rail.z) * rail.ux; I.keys.clear();
    if (s.on && s.kind.id !== kind) { s.v = 0; R.getOff(true); P.slide = null; } if (!s.on) { P.x = rail.x + n[0] * 1.6; P.z = rail.z + n[1] * 1.6; m.command('ride ' + kind); for (let i = 0; i < 20; i++) m.tick(1 / 30); }
    P.x = rail.x - Math.sin(rot) * 5; P.z = rail.z - Math.cos(rot) * 5; P.rot = s.head = s.face = rot; s.v = v; s.turn = s.steer = 0; s.hit = -9; const x0 = P.x, z0 = P.z, was = side(); I.keys.add('f'); let up = null, note = ''; for (let t = 0; t < secs; t += 1 / 30) { m.tick(1 / 30); if (up === null && side() * was < 0) up = P.y - S.groundAt(P.x, P.z); if (s.note) note = s.note; }
    I.keys.clear(); const v1 = s.v; s.v = 0; return { up, note, v: v1, far: Math.hypot(P.x - x0, P.z - z0) };
  }, [rail, kind, deg, v, secs]);
  for (const kind of ['bicycle', 'buggy']) {
    for (const deg of [20, 40]) { const a = await at(kind, deg, kind === 'buggy' ? 12 : 8, 0.9); expect(a.up, `${kind} at ${deg} degrees: ${JSON.stringify(a)}`).toBe(null); expect(a.v, 'and it goes on along it').toBeGreaterThan(2); }
    const b = await at(kind, 90, kind === 'buggy' ? 12 : 8, 3); expect(b.up, `${kind}, square: ${JSON.stringify(b)}`).toBe(null); expect(b.far).toBeLessThan(6.5); expect(b.note).toMatch(/^A fence is in the way: go round its end\./);
  }
  for (const kind of ['skates', 'board']) for (const [deg, v] of [[90, 8], [45, 8], [90, 2]]) { const a = await at(kind, deg, v, 3.5); expect(a.up, `${kind} at ${deg} degrees and ${v} m/s: ${JSON.stringify(a)}`).toBeGreaterThan(0.85); expect(a.far).toBeGreaterThan(8); }
  noErrors(errors);
});

test('riding: where the sand ends, there the water is that you see, and nothing between them holds you', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await quiet(page); await cmd(page, 'time 9');
  const r = await inside(page, ['core/shape.js', 'core/fold.js', 'core/state.js'], ([S, F, L]) => {
    const m = window.__meadow; let q = F.spotOf(F.placeAt(18.15, 6.65)); m.command(`tp ${q.x} ${q.z}`); q = { x: m.player.x, z: m.player.z }; const sea = L.tide.up - 0.04; let dry = 0, held = 0, deep = 0;
    for (let i = -80; i <= 80; i += 2) for (let j = -80; j <= 80; j += 2) { const x = q.x + i, z = q.z + j, h = S.heightAt(x, z); if (S.tooSteep(x, z)) continue; if (h > sea + 0.01) { dry++; if (!S.walkable(x, z)) held++; } else if (h < sea - 0.35 && S.walkable(x, z)) deep++; }
    return { dry, held, deep };
  }); expect(r.dry, 'a beach').toBeGreaterThan(200); expect(r.held, `of ${r.dry} dry spots`).toBeLessThan(r.dry * 0.01); expect(r.deep, 'nor does one walk into the water').toBe(0);
  noErrors(errors);
});

test('riding: over a lake that is too small to come down on it says so, and where there is water enough; and as long as S is held it never falls silent', async ({ page }) => {
  test.setTimeout?.(240000); const errors = await open(page, 'weather=clear', ''); await quiet(page);
  const lake = await inside(page, ['core/shape.js', 'core/fold.js'], ([S, F]) => { const h = window.__meadow.home; for (let d = 0; d < 7000; d += 200) for (let k = 0; k < 16; k++) { const x = h.x + Math.sin(k * 0.393) * d, z = h.z + Math.cos(k * 0.393) * d; for (const L of S.lakesNear(x, z, 200)) if (S.seaAt(L.x, L.z) < 0.02 && S.lakeIce(L) < 0.5 && L.R0 > 16) return { x: L.x, z: L.z, r: L.R0 }; } return null; }); expect(lake, 'a lake').toBeTruthy();
  await aloft(page, 'seaplane', { x: lake.x, z: lake.z - lake.r - 60 }, { up: 45, v: 22 }); const a = await slowly(page, 1.5); expect(a.note).toMatch(/^This lake is too small to come down on\. The nearest open water: [\d.]+ k?m .+\. Hold S, and it goes there\.$/);
  await aloft(page, 'seaplane', { x: lake.x, z: lake.z - lake.r - 60 }, { up: 45, v: 38 }); const b = await fly(page, ['b'], 5); expect(b.notes.join(' / ')).toMatch(/This lake is too small to come down on: it turns to open water, /);
  // from high up, and all the way down, there is a line at every moment
  await aloft(page, 'seaplane', { x: lake.x, z: lake.z }, { up: 260, v: 50 }); let silent = 0, last = ''; for (let i = 0; i < 24; i++) { const q = await fly(page, ['b'], 1); if (!q.air) break; if (!q.note && i) silent++; last = q.note || last; } expect(silent, 'last: ' + last).toBe(0);
  const c = await fly(page, ['b'], 200, '!s.air'); expect(c.air, `it comes down: ${c.notes.slice(-4).join(' / ')}`).toBe(false);
  noErrors(errors);
});

/** A spot on the sea some way before a shore, and which way the shore lies: open water behind it. */
const offShore = (page, far) => inside(page, ['core/shape.js', 'systems/ride.js'], ([S, R], far) => {
  const h = window.__meadow.home; for (let d = 500; d < 12000; d += 120) for (let k = 0; k < 40; k++) { const a = k * 0.157, x = h.x + Math.sin(a) * d, z = h.z + Math.cos(a) * d; if (S.seaAt(x, z) < 0.95) continue; for (let i = 0; i < 12; i++) { const b = i * 0.524, n = Math.sin(b), c = Math.cos(b); let land = 0; for (let q = 10; q <= 700 && !land; q += 10) if (R.waterAt(x + n * q, z + c * q) === null) land = q; if (!land || land < 250) continue; let ok = true; for (let q = far; q <= 700 && ok; q += 30) for (const e of [-60, 0, 60]) { const px = x + n * (land - q) + c * e, pz = z + c * (land - q) - n * e; ok = R.waterAt(px, pz) !== null && S.seaAt(px, pz) > (q > far + 120 ? 0.6 : 0); } if (ok) return { x: x + n * (land - far), z: z + c * (land - far), rot: b }; } }
  return null;
}, far);

test('riding: a seaplane does not take off toward a shore that is too near, says why and where there is room, and lifts off that way', async ({ page }) => {
  test.setTimeout?.(240000); const errors = await open(page, 'weather=clear', ''); await quiet(page); const q = await offShore(page, 90); expect(q, 'a shore').toBeTruthy();
  await cmd(page, `tp ${q.x} ${q.z}`); await step(page, 0.5); const lie = (rot) => inside(page, ['systems/ride.js'], ([R], [q, rot]) => { const m = window.__meadow, s = R.ride, P = m.player; if (!s.on) { R.getOn(R.addMachine('seaplane', q.x, q.z, rot, 10), true); for (let i = 0; i < 5; i++) m.tick(1 / 30); } P.x = q.x; P.z = q.z; P.rot = s.head = s.face = rot; Object.assign(s, { v: 0, air: false, rolling: false, off: -9 }); return s.on; }, [q, rot]);
  await lie(q.rot); const a = await fly(page, ['f'], 9); expect(a.air, a.notes.join(' / ')).toBe(false); expect(a.v, 'it only taxis').toBeLessThan(9); expect(a.notes.join(' / ')).toMatch(/too near to lift off this way\. Turn to the open water: it lies (a little to|ahead, on|behind you|to the)[^.]*\./);
  await lie(q.rot + Math.PI); const b = await fly(page, ['f'], 25, 's.air && s.alt > 6'); expect(b.air, b.notes.join(' / ')).toBe(true);
  noErrors(errors);
});

test('riding: come down with your back to a shore, you hold Space and it turns there by itself, the faster the farther off it is', async ({ page }) => {
  test.setTimeout?.(240000); const errors = await open(page, 'weather=clear', ''); await quiet(page); const q = await offShore(page, 180); expect(q, 'a shore').toBeTruthy(); await cmd(page, `tp ${q.x} ${q.z}`); await step(page, 0.5);
  await inside(page, ['systems/ride.js'], ([R], q) => { const m = window.__meadow, s = R.ride, P = m.player; R.getOn(R.addMachine('seaplane', q.x, q.z, q.rot + Math.PI, 10), true); for (let i = 0; i < 5; i++) m.tick(1 / 30); P.x = q.x; P.z = q.z; P.rot = s.head = s.face = q.rot + Math.PI; Object.assign(s, { v: 0, air: false, rolling: false, off: -9, came: s.t }); }, q);
  const notes = []; let secs = 0, near = false; await page.keyboard.down('Space'); for (; secs < 60 && !near; secs++) { notes.push(...(await fly(page, [], 1)).notes); near = await inside(page, ['systems/ride.js'], ([R]) => !!R.shoreNear(R.ride)); } await page.keyboard.up('Space');
  expect(notes.join(' / ')).toMatch(/It turns to the nearest shore, /); expect(near, `there after ${secs} s: ${notes.slice(-3).join(' / ')}`).toBe(true); expect(secs, 'and soon').toBeLessThan(45);
  noErrors(errors);
});

test('the map: trails are drawn on it, thin, over the land you have explored and nowhere else, and on the globe close to', async ({ page }) => {
  test.setTimeout?.(240000); const errors = await open(page, 'weather=clear', ''); await cmd(page, 'map 1'); await page.keyboard.press('KeyM'); await expect(page.locator('#mapPanel')).toBeVisible();
  await page.waitForFunction(() => { const t = window.__meadow.map.trails; return t && t.done > 0 && t.left === 0; }, null, { timeout: 120000, polling: 500 });
  const seen = await inside(page, ['core/shape.js'], ([S]) => {
    const m = window.__meadow, v = m.map, P = m.player, out = { long: v.trails.long, on: 0, of: 0, dark: 0, far: 0 }, light = (x, z) => { const c = v.colourAt(x, z); return c ? c[0] + c[1] + c[2] : 0; }; v.settle();
    for (const T of S.trailsNear(P.x, P.z, 500)) for (let k = 20; k < T.px.length - 20; k += 25) {
      const x = T.px[k], z = T.pz[k], d = Math.hypot(x - P.x, z - P.z), l = Math.hypot(T.px[k + 1] - T.px[k - 1], T.pz[k + 1] - T.pz[k - 1]) || 1, n = [(T.pz[k + 1] - T.pz[k - 1]) / l, -(T.px[k + 1] - T.px[k - 1]) / l]; if (d > 500 || S.heightAt(x, z) < 0.5) continue; out.of++;
      const at = Math.max(...[-1.8, -0.9, 0, 0.9, 1.8].map((q) => light(x + n[0] * q, z + n[1] * q))), by = (light(x + n[0] * 16, z + n[1] * 16) + light(x - n[0] * 16, z - n[1] * 16)) / 2; if (at > by + 60) out.on++;
    }
    for (const T of S.trailsNear(P.x + 1500, P.z, 200)) for (let k = 0; k < T.px.length; k += 30) if (!v.explored(T.px[k], T.pz[k]) && !v.explored(T.px[k] + 70, T.pz[k]) && !v.explored(T.px[k] - 70, T.pz[k]) && !v.explored(T.px[k], T.pz[k] + 70) && !v.explored(T.px[k], T.pz[k] - 70)) { const c = v.colourAt(T.px[k], T.pz[k]); if (!c) continue; out.far++; if (c.join() === '23,32,39') out.dark++; }
    return out;
  });
  expect(seen.long, 'metres of trail found').toBeGreaterThan(1000); expect(seen.of).toBeGreaterThan(8); expect(seen.on / seen.of, JSON.stringify(seen)).toBeGreaterThan(0.8); expect(seen.dark, 'none where you have not been').toBe(seen.far);
  await page.locator('#mapGlobe').click(); await expect.poll(() => page.evaluate(() => window.__meadow.map.curl), { timeout: 60000 }).toBe(1);
  noErrors(errors);
});
