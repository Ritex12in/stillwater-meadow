// Sailing (systems/helm.js, systems/course.js), the hours that go by (features/sleep.js), and what stands on the screen while you ride (ui/hud.js, machines/dial.js).
import { test, expect } from './harness.js';
import { open, activity, actions, toastText, noErrors } from './helpers.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
const hour = (page) => page.evaluate(() => window.__meadow.hour());
/** Let some seconds of play go by, a twentieth at a time. */
const step = (page, secs) => page.evaluate((s) => { for (let i = 0; i < Math.round(s * 20); i++) window.__meadow.tick(0.05); }, secs);
const press = async (page, key, settle = 0.2) => { await step(page, 0.3); await page.keyboard.press(key); await step(page, settle); };
const hourOf = (page, h) => page.evaluate((q) => { const m = window.__meadow; m.command('time live'); m.days.set((q - 7.6) / 24); m.command('time live'); }, h);
/** Something out of the game's own modules: `fn([modules], arg)`, run in the page. */
const inside = (page, files, fn, arg) => page.evaluate(async ([files, fn, arg]) => { const all = performance.getEntriesByType('resource').map((e) => e.name), m = []; for (const f of files) m.push(await import(all.find((n) => n.includes('/src/' + f)))); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [files, fn.toString(), arg]);
const fit = async (page, sleep = 1) => { for (const [what, k] of Object.entries({ food: 1, water: 1, warmth: 1, sleep })) await cmd(page, `need ${what} ${k}`); };
const offer = async (page, id) => (await actions(page)).find((q) => q.id === id);
/** Out at sea with room all round, where the wind blows about so hard (m/s) at this hour: `{ x, z, speed, to: where it blows to }`. */
const spotAt = (page, like, room = 700) => inside(page, ['core/shape.js', 'systems/weatherfield.js'], ([S, W], [like, room]) => {
  let best = null; for (let r = 900; r < 12000; r += 300) for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, x = S.HOME.x + Math.sin(a) * r, z = S.HOME.z + Math.cos(a) * r; if (S.seaAt(x, z) < 0.96) continue; const w = W.windAt(x, z), d = Math.abs(w.speed - like) + r / 30000; if (best && d >= best.d) continue;
    let clear = true; for (let q = 0; q < 8 && clear; q++) for (const f of [0.35, 0.7, 1]) clear = clear && S.seaAt(x + Math.sin(q * 0.785) * room * f, z + Math.cos(q * 0.785) * room * f) > 0.95; if (clear) best = { d, x, z, speed: w.speed, to: Math.atan2(w.x, w.z) };
  } return best;
}, [like, room]);
const put = (page, x, z, rot, up = 1) => inside(page, ['systems/ride.js'], ([R], [x, z, rot, up]) => { R.boatTo(x, z, rot); R.ride.up = R.ride.sail = up; R.ride.v = up ? 3 : 0; window.__meadow.camState.yaw = rot + Math.PI; }, [x, z, rot, up]);
const mark = (page, x, z, name) => inside(page, ['features/waypoints.js'], ([W], [x, z, name]) => { W.track(name ? { id: 'spot:test', name, x, z } : null); }, [x, z, name]);
const boat = (page) => inside(page, ['systems/ride.js', 'systems/helm.js', 'core/shape.js'], ([R, H, S]) => { const p = window.__meadow.player; return { x: p.x, z: p.z, rot: p.rot, on: R.ride.on, v: R.ride.v, up: R.ride.up, note: R.ride.note, wind: R.ride.blows ? R.ride.blows.speed : 0, sea: S.seaAt(p.x, p.z), helm: H.helmView() }; });
/** Sail on till the course is let go (or so many seconds have gone by): how long it took, the sides the wind came from, the shallowest water on the way. */
const sail = (page, secs) => inside(page, ['systems/helm.js', 'core/shape.js', 'systems/ride.js'], ([H, S, R], secs) => {
  const m = window.__meadow, sides = new Set(), way = []; let t = 0, least = 1, bumps = 0; for (; t < secs && H.helm.on; t += 0.1) { m.tick(0.1); if (R.ride.bump) bumps++; if (Math.round(t * 10) % 20 === 0) { sides.add(H.helm.side); way.push([m.player.x, m.player.z]); if (!H.helm.near && H.helm.left > 260) least = Math.min(least, S.seaAt(m.player.x, m.player.z)); } } return { t, sides: [...sides].filter(Boolean).length, least, bumps, way };
}, secs);

test('voyage: with a mark up wind R holds the course, on one side of the wind and then the other, till the boat is there; a hand on the tiller ends it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'ride sailboat'); await hourOf(page, 10);
  const q = await spotAt(page, 7, 1500), up = [Math.sin(q.to), Math.cos(q.to)]; await put(page, q.x, q.z, q.to + 1.6); await mark(page, 0, 0, null); await step(page, 1); expect(await offer(page, 'helm'), 'no mark, no course').toBeFalsy();
  const T = [q.x - up[0] * 800, q.z - up[1] * 800]; await mark(page, ...T, 'The Far Rock'); await step(page, 0.3); expect((await offer(page, 'helm')).label).toBe('Hold the course to the Far Rock');
  await press(page, 'KeyR', 3); let b = await boat(page); expect(b.helm.on).toBe(true); expect((await offer(page, 'helm')).label).toBe('Take the tiller'); expect(b.note).toMatch(/^On course to the Far Rock: .*k?m.* It lies up wind, so we tack\.$/);
  const way = await sail(page, 700); b = await boat(page); expect(way.t, 'it is there').toBeLessThan(690); expect(way.sides, 'tacked').toBe(2); expect(Math.hypot(b.x - T[0], b.z - T[1])).toBeLessThan(40); expect(b.up, 'the sail is down').toBe(0);
  // with a hand on the tiller, or the sail let down by hand, it is yours again; looking round and hoisting the sail leave it be
  await mark(page, q.x, q.z, 'The Old Buoy'); await press(page, 'KeyR', 4); expect((await boat(page)).helm.on).toBe(true); await page.keyboard.down('KeyW'); await step(page, 1); await page.keyboard.up('KeyW'); expect((await boat(page)).helm.on, 'the sail is up as it is').toBe(true);
  await page.keyboard.down('KeyD'); await step(page, 0.4); await page.keyboard.up('KeyD'); await step(page, 0.2); expect((await boat(page)).helm.on).toBe(false); expect(await toastText(page)).toContain('You have the tiller'); expect((await offer(page, 'helm')).label).toBe('Hold the course to the Old Buoy');
  noErrors(errors);
});

test('voyage: at a place of your own the boat lies still, though what a goal leads to had waited for it: that is shown again, and R holds on to it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'goal furnace'); await cmd(page, 'ride sailboat'); await hourOf(page, 10);
  const q = await spotAt(page, 7, 1500), n = [Math.sin(q.to), Math.cos(q.to)], at = (d) => ({ x: q.x + n[0] * d, z: q.z + n[1] * d }), own = at(420); await put(page, q.x, q.z, q.to);
  const tracked = () => inside(page, ['features/waypoints.js'], ([W]) => { const T = W.tracked(); return T && T.id; }); await inside(page, ['features/waypoints.js'], ([W], [far, own]) => { W.track({ id: 'goal:iron', name: 'Iron ore', ...far }); W.track({ id: 'spot:test', name: 'The Old Buoy', ...own }); }, [at(1400), own]);
  await step(page, 0.3); await press(page, 'KeyR', 1); expect((await boat(page)).helm.on).toBe(true); await sail(page, 300); let b = await boat(page); expect(b.helm.on, 'it is there').toBe(false); expect(Math.hypot(b.x - own.x, b.z - own.z)).toBeLessThan(60);
  expect(await toastText(page)).toContain('You have reached the Old Buoy. On to the iron ore, '); expect(await tracked()).toBe('goal:iron'); await step(page, 12); b = await boat(page); expect(b.up, 'the sail is down').toBe(0); expect(Math.hypot(b.x - own.x, b.z - own.z), 'and there it lies').toBeLessThan(90);
  expect((await offer(page, 'helm')).label).toBe('Hold the course to the iron ore'); await press(page, 'KeyR', 3); expect((await boat(page)).helm.on).toBe(true);
  noErrors(errors);
});

test('voyage: to a mark behind the land the course goes round the coast, and ends at the shore nearest to it, where you can step off', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'ride sailboat'); await hourOf(page, 10);
  // a mark on dry land near a coast, and water from which the straight way to it leads over land
  const w = await inside(page, ['core/shape.js', 'systems/course.js', 'core/fold.js'], ([S, C, F]) => {
    let best = null; for (let k = 0; k < 40 && !best; k++) { const a = k * 2.4, r = 1200 + k * 160, x = S.HOME.x + Math.sin(a) * r, z = S.HOME.z + Math.cos(a) * r; if (S.seaAt(x, z) > 0 || F.cornerFar(x, z) < 4000) continue; const A = C.chartTo(x, z); C.draw(A, 1e9);
      for (let i = 0; i < 48 && !best; i++) for (const far of [1500, 2100]) { const b = i * Math.PI / 24, sx = x + Math.sin(b) * far, sz = z + Math.cos(b) * far; if (S.seaAt(sx, sz) < 0.97) continue; const to = C.steerFor(A, sx, sz); if (!to || to.foot > 420 || to.left < 1900 || to.left > 3600) continue; let over = 0; for (let d = 50; d < far - to.foot; d += 50) if (S.seaAt(sx + (x - sx) * d / far, sz + (z - sz) * d / far) < 0.02) over++; if (over > 8) { best = { x, z, sx, sz, left: to.left, foot: to.foot, over: over * 50 }; break; } }
    } return best;
  }); expect(w, 'such a place').toBeTruthy();
  await put(page, w.sx, w.sz, 0); await mark(page, w.x, w.z, 'The Far Bay'); await press(page, 'KeyR', 2); const a = await boat(page); expect(a.helm.on).toBe(true); expect(a.helm.left, 'as far as it is by sea').toBeGreaterThan(w.left * 0.6);
  let note = a.note; for (let i = 0; i < 20 && !/ to its shore/.test(note); i++) { await step(page, 0.5); note = (await boat(page)).note; } expect(note, 'the course ends at the shore, the compass runs to the place').toMatch(/^On course to the Far Bay: [\d.]+ k?m to its shore/);
  const way = await sail(page, 1500), b = await boat(page); expect(way.t, 'it is there').toBeLessThan(1490); expect(way.least, 'never over land').toBeGreaterThan(0.3); expect(way.bumps, 'nor against it').toBe(0);
  await step(page, 1); expect((await offer(page, 'ride-off')).label).toBe('Step ashore'); expect(b.up).toBe(0); expect(Math.hypot(b.x - w.x, b.z - w.z)).toBeLessThan(w.foot + 350); expect(await toastText(page)).toMatch(/Here we are: the Far Bay|as near as the sea comes\. The Far Bay lies/);
  await press(page, 'KeyE', 3); expect(await activity(page)).toBe('free'); await page.keyboard.down('KeyW'); await step(page, 4); await page.keyboard.up('KeyW'); await step(page, 1); const looks = await inside(page, ['core/fold.js', 'core/shape.js'], ([F, S], [x, z]) => { const m = window.__meadow, P = m.player, yaw = m.camState.yaw + Math.PI, w = F.wayFrom(P.x, P.z, x, z), a = Math.atan2(w.x, w.z), dry = [30, 80, 150].every((r) => r > w.far || S.seaAt(P.x + Math.sin(a) * r, P.z + Math.cos(a) * r) < 0.5), off = Math.abs(((yaw - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI); return { off, dry, far: w.far, land: S.seaAt(P.x + Math.sin(yaw) * 25, P.z + Math.cos(yaw) * 25) }; }, [w.x, w.z]);
  if (looks.dry && looks.far > 40) expect(looks.off, 'some steps ashore you look to the way on: ' + JSON.stringify(looks)).toBeLessThan(0.5); else expect(looks.land, 'or inland').toBeLessThan(0.6);
  noErrors(errors);
});

test('voyage: the hours that go by hold the course too: a night and six hours by day bring you nearer to the mark, and off its shore the boat stops', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'ride sailboat'); await hourOf(page, 22); await fit(page, 0.3);
  const q = await spotAt(page, 7.5, 1500); await put(page, q.x, q.z, q.to + 1.2); const T = [q.x - Math.sin(q.to + 0.4) * 7000, q.z - Math.cos(q.to + 0.4) * 7000]; await mark(page, ...T, 'Your camp'); await press(page, 'KeyR', 3); const far = () => inside(page, ['core/fold.js'], ([F], T) => F.wayFrom(window.__meadow.player.x, window.__meadow.player.z, ...T).far, T);
  expect((await offer(page, 'sleep-sailing')).label).toBe('Sleep till morning, sailing on to your camp'); const f0 = await far(); await press(page, 'KeyZ', 25); const h = await hour(page); expect(h).toBeGreaterThan(7); expect(h).toBeLessThan(8.6);
  const f1 = await far(); expect(f0 - f1, 'nearer by the morning, though it lies up wind').toBeGreaterThan(900); expect(await toastText(page)).toMatch(/Morning\. .*kilometres: .* (is|are) left to (the shore by )?your camp\.|we are close to your camp/); expect((await boat(page)).helm.on, 'and goes on').toBe(true);
  if (/ left to /.test(await toastText(page))) { const text = await toastText(page), words = await inside(page, ['systems/course.js', 'systems/helm.js'], ([C, H]) => { const out = []; for (let d = -80; d <= 200; d += 10) out.push(C.farWords(H.helm.left + d)); return out; }); expect(words.some((w) => text.includes(': ' + w + ' ')), 'as far as the helm says: ' + text + ' / ' + words[8]).toBe(true); }
  // awake, the same by day; off the shore there the sail comes down
  await hourOf(page, 9); await fit(page); const near = await inside(page, ['systems/course.js', 'core/shape.js'], ([C, S]) => { for (let k = 0; k < 60; k++) { const a = k * 2.4, r = 900 + k * 90, x = S.HOME.x + Math.sin(a) * r, z = S.HOME.z + Math.cos(a) * r; if (S.seaAt(x, z) > 0) continue; for (let i = 0; i < 24; i++) { const b = i * Math.PI / 12, sx = x + Math.sin(b) * 1300, sz = z + Math.cos(b) * 1300; let wet = true; for (let d = 0; d < 700 && wet; d += 60) wet = S.seaAt(sx - Math.sin(b) * d, sz - Math.cos(b) * d) > 0.95; if (wet) return { x, z, sx, sz, b }; } } return null; }); expect(near).toBeTruthy();
  await put(page, near.sx, near.sz, near.b + Math.PI); await mark(page, near.x, near.z, 'The Red Bay'); await step(page, 3); expect((await boat(page)).helm.on, 'another mark: another course, without a word').toBe(true); expect((await offer(page, 'sleep-sailing')).label).toMatch(/^Sail on (to the Red Bay \(about (half an hour|an hour|\d hours)\)|for six hours, to the Red Bay)$/); const said = []; for (let n = 0; n < 4 && (await boat(page)).up; n++) { await fit(page); await press(page, 'KeyZ', 25); said.push(await toastText(page)); } // (up wind in a light air it may take more than six hours)
  const b = await boat(page), land = await inside(page, ['core/shape.js'], ([S], T) => { const p = window.__meadow.player, l = Math.hypot(T[0] - p.x, T[1] - p.z); let d = 0; while (d < l && S.seaAt(p.x + (T[0] - p.x) * d / l, p.z + (T[1] - p.z) * d / l) > 0.02) d += 10; return d; }, [near.x, near.z]);
  expect(b.up, 'the sail is down: ' + said.join(' / ')).toBe(0); expect(b.sea).toBeGreaterThan(0.3); expect(land, 'short of the shore').toBeGreaterThan(20); expect(land, 'but close to it').toBeLessThan(480); expect(said.join(' / '), 'and says so').toMatch(/we are close to the Red Bay/i);
  noErrors(errors);
});

test('voyage: a boat that has come to lie on the sand is pushed off and floats, with water before it, and nobody steps out into the middle of its hull', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'ride sailboat'); await hourOf(page, 10);
  const dry = await inside(page, ['core/shape.js', 'systems/ride.js'], ([S, R]) => { // a beach: low ground some metres up from water that carries a boat
    for (let k = 450; k < 4000; k++) { const a = k * 2.4, r = 300 + k * 1.5, x = S.HOME.x + Math.sin(a) * r, z = S.HOME.z + Math.cos(a) * r, h = S.height(x, z); if (h < 0.3 || h > 1.6 || S.seaAt(x, z) > 0.4) continue; for (let i = 0; i < 16; i++) { const b = i * Math.PI / 8; if (S.seaAt(x + Math.sin(b) * 90, z + Math.cos(b) * 90) > 0.6 && R.waterAt(x, z, 5) === null) return { x, z, b }; } } return null; }); expect(dry, 'a beach').toBeTruthy();
  await put(page, dry.x, dry.z, dry.b + Math.PI, 0); await step(page, 4); const b = await boat(page); expect(b.on).toBe(true); expect(await toastText(page)).toContain('You push it off the sand, and it floats.'); expect(Math.hypot(b.x - dry.x, b.z - dry.z)).toBeLessThan(245);
  const lies = await inside(page, ['systems/ride.js'], ([R]) => { const p = window.__meadow.player, q = R.afloatBy(p.x, p.z), n = Math.sin(p.rot), c = Math.cos(p.rot); return { far: q && Math.hypot(q.x - p.x, q.z - p.z), room: [0, 9, 18].map((d) => R.waterAt(p.x + n * d, p.z + c * d, 5) !== null) }; }); expect(lies).toEqual({ far: 0, room: [true, true, true] });
  // it can sail, and where you step out of it you stand beside it
  await inside(page, ['systems/ride.js'], ([R]) => { R.ride.up = R.ride.sail = 1; }); await step(page, 12); const on = await boat(page); expect(Math.hypot(on.x - b.x, on.z - b.z), 'under way').toBeGreaterThan(5);
  const out = await inside(page, ['systems/ride.js', 'core/shape.js'], ([R, S], d) => { let least = Infinity, n = 0; for (let i = 0; i < 40; i++) { const a = d.b + (i % 5 - 2) * 0.5, f = 4 + i, x = d.x + Math.sin(a) * f, z = d.z + Math.cos(a) * f; if (R.waterAt(x, z, 5) === null) continue; const q = R.ashore(R.ride.kind, x, z, i * 0.7); if (!q) continue; n++; least = Math.min(least, ...R.ride.kind.blocks.map(([bx, bz, r]) => { const s = Math.sin(i * 0.7), c = Math.cos(i * 0.7); return Math.hypot(x + c * bx + s * bz - q.x, z - s * bx + c * bz - q.z) - r; })); } return { n, least }; }, dry);
  if (out.n) expect(out.least, out.n + ' ways ashore').toBeGreaterThan(0.2);
  noErrors(errors);
});

test('voyage: with the wind in your face, or none at all, the line beside the dial says what to do, and what it says is true', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'ride sailboat'); await hourOf(page, 10);
  const q = await spotAt(page, 8, 900); await mark(page, 0, 0, null); await put(page, q.x, q.z, q.to + Math.PI + 0.1); await step(page, 9); let b = await boat(page); const m = /^You point into the wind\. Turn (left|right) by about (\d+)°/.exec(b.note); expect(m, b.note).toBeTruthy(); expect(b.v).toBeLessThan(1);
  const turn = (m[1] === 'right' ? -1 : 1) * m[2] * Math.PI / 180; await inside(page, ['systems/ride.js'], (_, a) => { window.__meadow.player.rot += a; }, turn); await step(page, 9); b = await boat(page); expect(b.v, 'turned as told, it goes').toBeGreaterThan(3); expect(b.note).toBe('');
  // a calm: it says when there will be wind, or where there is; and so there is
  const c = await spotAt(page, 1.5, 700); expect(c.speed, 'a calm somewhere').toBeLessThan(2.7); await put(page, c.x, c.z, c.to + 1.6); await step(page, 8); b = await boat(page); expect(b.note).toMatch(/^(Hardly any wind\. It freshens in about .+: let them go by|Hardly any wind here\. It blows .+ to the .+: go there with sail and paddle|A wide calm, for many hours\. Paddle)/);
  const k = b.helm.calm; expect(k.known).toBe(true); const blows = await inside(page, ['systems/weatherfield.js', 'systems/clock.js', 'systems/course.js'], ([W, C, K], k) => { const p = window.__meadow.player, t = C.daysGone() * C.DAY; return { there: k.way ? W.windAt(k.way.x, k.way.z, undefined, t + k.way.far / 2.6).speed : null, then: k.hours === null ? null : W.windAt(p.x, p.z, undefined, t + (k.hours + 0.3) * K.HOUR).speed, now: W.windAt(p.x, p.z).speed }; }, k);
  expect(blows.now).toBeLessThan(3); if (blows.there !== null) expect(blows.there, 'where it said').toBeGreaterThan(4); if (blows.then !== null) expect(blows.then, 'when it said').toBeGreaterThan(3.8); expect(blows.there !== null || blows.then !== null || /Paddle/.test(b.note)).toBe(true);
  expect((await offer(page, 'ride-drift')).label).toMatch(/^Let it drift ashore \((about .*hour.*, .* to the .*|hours go by)\)$/);
  // where it comes within some hours, those can go by
  const s = await inside(page, ['core/shape.js', 'systems/weatherfield.js', 'systems/clock.js', 'systems/course.js'], ([S, W, C, K]) => { const t = C.daysGone() * C.DAY; for (let r = 900; r < 14000; r += 300) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, x = S.HOME.x + Math.sin(a) * r, z = S.HOME.z + Math.cos(a) * r; if (S.seaAt(x, z) < 0.96 || W.windAt(x, z, undefined, t).speed > 2.6) continue; const g = K.windAbout(x, z, t); let v; do v = g.next(); while (!v.done); if (v.value.hours && v.value.hours > 0.9 && v.value.hours <= 8) return { x, z, hours: v.value.hours }; } return null; });
  if (s) { await fit(page); await put(page, s.x, s.z, 0); await step(page, 5); const o = await offer(page, 'sleep-sailing') || await offer(page, 'rest-aboard'); expect(o.label).toMatch(/^Wait for the wind \(about /); await press(page, 'KeyZ', 25); expect(await inside(page, ['systems/weatherfield.js'], ([W]) => W.windAt(window.__meadow.player.x, window.__meadow.player.z).speed), 'and there it is').toBeGreaterThan(3.5); }
  noErrors(errors);
});

test('voyage: by day, and not tired, you can rest by a fire or in the tent: hours go by, till a station near by has done its work; and where nothing of the kind is possible Z says why', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await hourOf(page, 9); await fit(page); await cmd(page, 'tp home'); await step(page, 1);
  // out in the grass: a line that says why
  await inside(page, ['core/shape.js'], ([S]) => { const m = window.__meadow, H = S.HOME; for (let r = 60; r < 400; r += 20) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = H.x + Math.sin(a) * r, z = H.z + Math.cos(a) * r; if (S.walkable(x, z) && S.slopeAt(x, z) < 0.2 && S.heightAt(x, z) > 1) { m.player.x = x; m.player.z = z; return; } } });
  await step(page, 0.5); const free = await actions(page); expect(free.filter((q) => ['sleep', 'rest', 'camp-here'].includes(q.id))).toEqual([]); if (!free.some((q) => q.key === 'KeyZ' && q.id !== 'rest-why')) { await press(page, 'KeyZ', 0.3); expect(await toastText(page)).toMatch(/^There is nothing to rest by here: go to a fire, a tent or a bed/); }
  // a camp of your own, its fire out
  await inside(page, ['features/camp.js'], ([C]) => C.pitchCamp()); await step(page, 1); expect(await page.evaluate(() => !!window.__meadow.store.camp), 'a camp').toBe(true); await inside(page, ['features/camp.js'], ([C]) => { const p = C.campSpot(0.4, 3.2); window.__meadow.player.x = p.x; window.__meadow.player.z = p.z; }); await step(page, 0.6);
  await fit(page); expect((await offer(page, 'rest')).label).toBe('Rest for some hours'); expect(await offer(page, 'sleep')).toBeFalsy(); expect(await inside(page, ['systems/actions.js'], ([A]) => { const all = A.evaluateActions(); return all.slice(all.findIndex((q) => q.id === 'rest') + 1).filter((q) => !A.idles(q) && !(q.quiet && q.quiet()) && !(q.disabled && q.disabled())).map((q) => q.id); }), 'after all that is of use').toEqual([]);
  const h0 = await hour(page); await press(page, 'KeyZ', 16); const h1 = await hour(page); expect(h1 - h0, 'six hours').toBeGreaterThan(5.6); expect(h1 - h0).toBeLessThan(6.7); expect(await activity(page)).toBe('free'); expect(await toastText(page)).toBe('6 hours have gone by.');
  // hungry you get up sooner, and it says so; and at the evening
  await hourOf(page, 9); await fit(page); await cmd(page, 'need food 0.36'); await press(page, 'KeyZ', 16); expect(await toastText(page)).toMatch(/^You are getting hungry\. /); expect((await hour(page)) - 9).toBeLessThan(5); await press(page, 'KeyZ', 0.3); expect(await toastText(page)).toBe('You are too hungry to rest: eat something first.');
  await hourOf(page, 17.5); await fit(page); await press(page, 'KeyZ', 16); expect(await toastText(page)).toMatch(/^It is evening\. /); expect((await offer(page, 'sleep')).label, 'and now it is time to sleep').toBe('Sleep till morning');
  noErrors(errors);
});

test('voyage: with work going on at a station near by you rest till it is done, and it is', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await hourOf(page, 9); await fit(page); await cmd(page, 'tp home'); await step(page, 1); await cmd(page, 'build bench now'); await step(page, 0.5); await inside(page, ['features/camp.js'], ([C]) => C.pitchCamp()); await step(page, 1);
  await inside(page, ['features/camp.js'], ([C]) => { const p = C.campSpot(0.4, 3.2); window.__meadow.player.x = p.x; window.__meadow.player.z = p.z; const it = window.__meadow.store.built.find((q) => q.kind === 'bench'); it.jobs.push({ r: 'lantern', n: 1, left: 2, of: 1, c: {} }); }); await step(page, 0.5);
  expect((await offer(page, 'rest')).label).toBe('Rest till the workbench is done (about 2 hours)'); const h0 = await hour(page); await press(page, 'KeyZ', 14); const h = (await hour(page)) - h0; expect(h).toBeGreaterThan(1.8); expect(h).toBeLessThan(2.7);
  const it = await page.evaluate(() => { const q = window.__meadow.store.built.find((b) => b.kind === 'bench'); return { jobs: q.jobs.length, out: Object.keys(q.out) }; }); expect(it).toEqual({ jobs: 0, out: ['*lantern'] }); expect(await toastText(page)).toBe('The workbench is done. 2 hours have gone by.');
  noErrors(errors);
});

test('voyage: tired, with nothing to lie down by, Z pitches the tent you carry; and some steps from it Z is for sleeping, not for the stars', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await hourOf(page, 23); await fit(page, 0.3); await cmd(page, 'tp home'); await step(page, 1);
  await inside(page, ['core/shape.js', 'features/campfire.js', 'features/camp.js'], ([S, F, C]) => { const m = window.__meadow, H = S.HOME; for (let r = 60; r < 500; r += 20) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = H.x + Math.sin(a) * r, z = H.z + Math.cos(a) * r; if (S.walkable(x, z) && S.slopeAt(x, z) < 0.15 && S.heightAt(x, z) > 1 && !S.nearReserved(x, z, 4) && !F.fireNear(x, z, 14, true)) { const r = S.riverNear(x, z); if (r && r.d < r.w / 2 + 12) continue; m.player.x = x; m.player.z = z; return; } } void C; }); await step(page, 0.8);
  expect((await offer(page, 'camp-here')).label).toBe('Pitch your camp here'); expect((await actions(page)).slice(0, 3).map((q) => q.id), 'and it is to be seen').toContain('camp-here'); await press(page, 'KeyZ', 1.5); expect(await page.evaluate(() => !!window.__meadow.store.camp)).toBe(true);
  await inside(page, ['features/camp.js'], ([C]) => { const p = C.campSpot(0.5, 9.4); window.__meadow.player.x = p.x; window.__meadow.player.z = p.z; }); await step(page, 0.8); expect((await actions(page)).find((q) => q.key === 'KeyZ'), 'nine metres off').toMatchObject({ id: 'sleep', label: 'Sleep till morning' });
  noErrors(errors);
});

test('voyage: the hold is offered where it opens; you do not step off again as you board; and a press a moment too early is answered', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'ride sailboat'); await step(page, 2); await cmd(page, 'ride off'); await step(page, 1.5);
  const spots = await inside(page, ['systems/ride.js', 'core/shape.js'], ([R, S]) => { const m = window.__meadow, it = m.store.machines.find((q) => q.kind === 'sailboat'); if (!it) return null; const out = { it: { x: it.x, z: it.z } }; for (let r = 1; r < 30; r += 0.5) for (let k = 0; k < 36; k++) { const a = k * Math.PI / 18, x = it.x + Math.sin(a) * r, z = it.z + Math.cos(a) * r; if (!S.walkable(x, z) || S.heightAt(x, z) < 0.15 || m.blockedAt(x, z)) continue; if (!out.near) out.near = [x, z, r]; if (r > 11.2 && r < 12.8 && !out.mid) out.mid = [x, z, r]; if (r > 23 && !out.far) out.far = [x, z, r]; /* (18 m off its side it can still be boarded) */ } void R; return out; });
  expect(spots, 'a boat at the shore').toBeTruthy(); const stand = async ([x, z], away = 0) => { await page.evaluate(([x, z, b, away]) => { const p = window.__meadow.player; p.x = x; p.z = z; p.slide = null; p.rot = Math.atan2(b.x - x, b.z - z) + away; }, [x, z, spots.it, away]); await step(page, 0.5); };
  // (you can wade out to it from further off than you can reach into its hold)
  if (spots.mid) { await stand(spots.mid); expect(await offer(page, 'ride-on'), 'to be boarded').toBeTruthy(); expect(await offer(page, 'ride-hold'), 'but its hold is out of reach').toBeFalsy(); await stand(spots.mid, Math.PI); expect(await offer(page, 'ride-on'), 'not with your back to it: E is for what is before you').toBeFalsy(); } await stand(spots.near); expect(spots.near[2]).toBeLessThan(11); expect(await offer(page, 'ride-hold')).toBeTruthy(); { await press(page, 'KeyT', 0.6); await expect(page.locator('.panel:not([hidden])').first(), 'where it is offered it opens').toBeVisible(); await press(page, 'Escape', 0.4); await expect(page.locator('.panel:not([hidden])')).toHaveCount(0); }
  // E a moment before the boat is in reach
  await stand(spots.far); expect(await offer(page, 'ride-on')).toBeFalsy(); await page.evaluate(([x, z]) => { for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE', key: 'e', bubbles: true, cancelable: true })); const m = window.__meadow; m.player.x = x; m.player.z = z; for (let i = 0; i < 6; i++) m.tick(0.05); }, spots.near); await expect.poll(() => activity(page), { timeout: 4000 }).toBe('ride');
  // and a second E at once does not put you ashore again
  await page.keyboard.press('KeyE'); await step(page, 0.4); expect(await activity(page)).toBe('ride'); await step(page, 2); expect(await offer(page, 'ride-off')).toBeTruthy(); await press(page, 'KeyE', 1.5); expect(await activity(page)).toBe('free');
  noErrors(errors);
});

test('voyage: while you sail with no key held the compass stays and the hour is to be read; the marker steps aside for what is to be read; and nothing hides behind a single "more"', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await page.setViewportSize({ width: 1280, height: 720 }); await cmd(page, 'need calm on'); await cmd(page, 'ride sailboat'); await hourOf(page, 10); const q = await spotAt(page, 7, 1500); await put(page, q.x, q.z, q.to + 1.6); await mark(page, q.x + 3000, q.z, 'Willowreach Isle');
  await step(page, 14); expect(await page.evaluate(() => document.body.className)).toContain('quiet'); await expect(page.locator('#compass')).toHaveCSS('opacity', '1'); await expect.poll(async () => +(await page.locator('.brand').evaluate((e) => getComputedStyle(e).opacity)), { timeout: 5000 }).toBeGreaterThan(0.85);
  // the marker where the dial is, over the prompts, under the compass, by the clock: never over any of them
  const over = await page.evaluate(async () => {
    const m = window.__meadow, el = document.getElementById('trackMark'), out = []; const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/core/clock.js')); (await import(url)).clock.frozen = true; const boxes = () => [...document.querySelectorAll('.dial, .dial-note, #promptPrimary > *, .goal, #clock, .compass, .toolbar')].filter((e) => !e.hidden && e.getBoundingClientRect().width > 2);
    for (const [yaw, pitch] of [[0, 0.24], [2.6, 0.24], [3.1, 0.24], [3.6, 0.24], [2.8, 0.9], [3.3, 0.9], [0.4, 0.9], [0.1, -0.2]]) { const to = Math.atan2(3000, 0); m.camState.yaw = to + Math.PI + yaw; m.camState.pitch = pitch; for (let i = 0; i < 50; i++) { m.tick(0.05); if (i % 10 === 9) await new Promise((r) => setTimeout(r, 0)); } if (el.hidden) continue; const a = el.getBoundingClientRect(); for (const e of boxes()) { const b = e.getBoundingClientRect(); if (a.left - 10 < b.right && a.right + 10 > b.left && a.top < b.bottom && a.bottom + 4 > b.top) out.push([yaw, pitch, e.className || e.id, Math.round(a.left), Math.round(a.top), Math.round(b.left), Math.round(b.top)].join(' ')); } }
    return out;
  }); expect(over, over.join('\n')).toEqual([]);
  await page.setViewportSize({ width: 1600, height: 900 }); await step(page, 1); const said = await page.evaluate(() => ({ list: window.__meadow.actions().length, more: document.getElementById('promptMore').hidden ? '' : document.getElementById('promptMore').textContent, chips: document.querySelectorAll('#promptPrimary .action').length })); expect(said.more).not.toBe('+1 more'); expect(said.chips).toBeGreaterThanOrEqual(Math.min(2, said.list));
  // and what a place is there for never waits behind it, however much else there is
  const line = await inside(page, ['ui/hud.js'], ([H]) => { const a = (id, words, more = {}) => ({ id, key: 'Key' + id, keyLabel: 'X', label: () => words, run() {}, ...more }); H.renderPrompts([a('one', 'One'), a('two', 'Two'), a('three', 'Three'), a('seeds', 'Take seeds', { light: true }), a('ducks', 'Feed the ducks', { idle: true }), a('drink', 'Fill the flask')]); return { chips: [...document.querySelectorAll('#promptPrimary .action')].map((e) => e.textContent).join(' '), more: document.getElementById('promptMore').textContent }; });
  expect(line.chips).toContain('Fill the flask'); expect(line.chips).not.toContain('Take seeds'); expect(line.more).toBe('+2 more');
  noErrors(errors);
});

test('voyage: the ships at anchor are ships, a plainer one on Low; they lie with the bow to the wind, and your boat does not sail through them', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on');
  const forms = await inside(page, ['world/ships.js'], ([M]) => [0, 1, 2].map((v) => { const make = (low) => { const it = M.shipSteps(v, low); let r; do r = it.next(); while (!r.done); return r.value; }, tris = (o) => { let n = 0; o.traverse((q) => { if (q.isMesh) n += q.geometry.attributes.position.count / 3; }); return n; }, a = make(false), b = make(true); return { full: tris(a.group), low: tris(b.group), far: tris(a.outline), calls: a.group.children.length, blocks: a.blocks.length, long: a.radius * 2 }; }));
  for (const f of forms) { expect(f.full).toBeGreaterThan(6000); expect(f.low, 'much less on Low').toBeLessThan(f.full / 3); expect(f.far).toBeLessThan(500); expect(f.calls).toBeLessThan(7); expect(f.blocks).toBeGreaterThan(5); } expect(forms[2].long).toBeGreaterThan(forms[0].long + 6);
  const site = await inside(page, ['core/shape.js'], ([S]) => { const s = S.sitesNear(S.HOME.x, S.HOME.z, 9000, 'ship')[0]; return s && { x: s.x, z: s.z, id: s.id }; }); expect(site).toBeTruthy(); await cmd(page, 'ride sailboat'); await put(page, site.x + 60, site.z, -Math.PI / 2, 0); await step(page, 2); await inside(page, ['world/landmarks.js'], ([L]) => { L.updateLandmarks(window.__meadow.player.x, window.__meadow.player.z); L.finishLandmarks(); }); await step(page, 1);
  const s = await inside(page, ['world/landmarks.js', 'systems/weatherfield.js', 'core/state.js', 'core/render.js'], ([L, W, T, R], q) => { const g = R.scene.children.find((o) => o.userData.pooledLandmark && o.visible && Math.hypot(o.position.x - q.x, o.position.z - q.z) < 1), w = W.windAt(q.x, q.z), bow = g && [Math.sin(g.rotation.y), Math.cos(g.rotation.y)]; return { form: L.landmarkForms().find((f) => f.kind === 'ship'), into: g ? -(bow[0] * w.x + bow[1] * w.z) / w.speed : null, blocks: T.obstacles.filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < 16).length }; }, site);
  expect(s.form.mixed).toBe(false); expect(s.into, 'bow to the wind').toBeGreaterThan(0.97); expect(s.blocks).toBeGreaterThan(5);
  await inside(page, ['systems/ride.js'], ([R], q) => { const p = window.__meadow.player; p.rot = Math.atan2(q.x - p.x, q.z - p.z); R.ride.v = 6; for (let i = 0; i < 600; i++) { p.rot = Math.atan2(q.x - p.x, q.z - p.z); R.ride.v = Math.max(R.ride.v, 3); window.__meadow.tick(0.05); } }, site); const b = await boat(page); expect(Math.hypot(b.x - site.x, b.z - site.z), 'it stops at her side').toBeGreaterThan(2.5);
  noErrors(errors);
});

test('voyage: at the side of a ship at anchor there is a basket with something in it, once from each ship; from farther off you are told of it, and E says nothing of land', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); const site = await inside(page, ['core/shape.js'], ([S]) => { const s = S.sitesNear(S.HOME.x, S.HOME.z, 9000, 'ship')[0]; return s && { x: s.x, z: s.z, id: s.id }; }); expect(site).toBeTruthy();
  await cmd(page, 'ride sailboat'); await put(page, site.x + 60, site.z, 0, 0); await step(page, 2); await inside(page, ['world/landmarks.js'], ([L]) => { L.updateLandmarks(window.__meadow.player.x, window.__meadow.player.z); L.finishLandmarks(); }); await step(page, 1);
  const at = await inside(page, ['world/landmarks.js'], ([L], q) => { const s = L.shipBy(q.x + 8, q.z, 30); return s && { x: s.x, z: s.z, id: s.id, out: Math.hypot(s.x - q.x, s.z - q.z) }; }, site); expect(at.id).toBe(site.id); expect(at.out, 'it hangs at her side').toBeGreaterThan(2); expect(at.out).toBeLessThan(7);
  const beside = (d) => put(page, at.x + (at.x - site.x) / at.out * d, at.z + (at.z - site.z) / at.out * d, 0, 0), offers = () => page.evaluate(() => window.__meadow.actions().filter((a) => a.key === 'KeyE').map((a) => a.id)), said = () => page.locator('#toast').innerText();
  await beside(30); await step(page, 1); expect(await said()).toContain('A basket hangs at her side'); expect(await offers()).toEqual([]); await page.keyboard.press('KeyE'); await step(page, 0.3); expect(await said(), 'far from every shore').toContain('No land within reach'); await page.waitForTimeout(700); // (a press that found nothing is answered for half a second yet)
  await beside(3); await step(page, 0.6); expect(await offers()).toEqual(['look-closer']); const had = await page.evaluate(() => window.__meadow.pack.count('item', 'ration')); await page.keyboard.press('KeyE'); await step(page, 0.4); expect(await said()).toContain('there is a note in the basket'); expect(await said(), 'and what you have').toContain('You take 2 packs of travel food.'); await step(page, 3); // (they come over the water to you)
  expect(await page.evaluate(() => window.__meadow.pack.count('item', 'ration'))).toBe(had + 2); expect(await page.evaluate(() => window.__meadow.ride.on), 'you still sit in your boat').toBe(true); await step(page, 1); expect(await offers(), 'once').toEqual([]); await step(page, 6); await page.keyboard.press('KeyE'); await step(page, 0.3); expect(await said()).toContain('No land within reach');
  noErrors(errors);
});

test('voyage: while hours go by under sail the clock never goes back, though the boat goes west; and behind it you see the open sea', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'ride sailboat'); await hourOf(page, 9); await fit(page);
  // a shore on one side, the open sea on the other, and a course to the west
  const q = await inside(page, ['core/shape.js'], ([S]) => { for (let r = 600; r < 9000; r += 150) for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24, x = S.HOME.x + Math.sin(a) * r, z = S.HOME.z + Math.cos(a) * r; if (S.seaAt(x, z) < 0.96) continue; let land = 0, wet = true; for (let i = 0; i < 24; i++) { const b = i * Math.PI / 12; if (S.seaAt(x + Math.sin(b) * 500, z + Math.cos(b) * 500) < 0.5) land++; } for (let d = 0; d < 6000 && wet; d += 200) wet = S.seaAt(x - d, z) > 0.95; if (wet && land > 4 && land < 12) return { x, z }; } return null; }); expect(q, 'a place off a coast with the sea open to the west').toBeTruthy();
  await put(page, q.x, q.z, -Math.PI / 2); await mark(page, q.x - 9000, q.z, 'The far west'); await step(page, 3);
  const seen = await inside(page, ['systems/needs.js', 'core/render.js', 'core/shape.js', 'features/sleep.js'], async ([N, R, S]) => {
    const m = window.__meadow, x = m.player.x, z = m.player.z, act = m.actions().find((a) => a.id === 'sleep-sailing'); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ', key: 'z', bubbles: true }));
    let was = m.hour(), back = 0, on = 0, land = null; for (let i = 0; i < 900 && (N.busy() || i < 10); i++) { m.tick(0.04); const h = m.hour(), d = ((h - was + 36) % 24) - 12; back = Math.min(back, d); on += d; was = h; if (document.body.classList.contains('under-sail') && land === null && N.veil.at < 0.2) { const c = R.camera.position, p = m.player, a = Math.atan2(p.x - c.x, p.z - c.z); land = 0; for (const k of [-0.3, 0, 0.3]) for (const r of [150, 300, 500, 800]) if (S.seaAt(p.x + Math.sin(a + k) * r, p.z + Math.cos(a + k) * r) < 0.5) { land++; break; } } if (i % 8 === 0) await new Promise((r) => setTimeout(r)); }
    return { label: act && act.label, back, on, land, far: Math.hypot(m.player.x - x, m.player.z - z) };
  });
  expect(seen.far, 'it has gone a good way: ' + JSON.stringify(seen)).toBeGreaterThan(800); expect(seen.back, 'never back by more than a breath').toBeGreaterThan(-0.04); expect(seen.on, 'and on by hours').toBeGreaterThan(1); expect(seen.land, 'no coast behind the boat').toBe(0); noErrors(errors);
});

test('voyage: at the end of a night under sail the picture is not long black: there are words on it, and the land there is made before you see it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'ride sailboat'); await hourOf(page, 22); await fit(page, 0.3); const q = await spotAt(page, 7.5, 2500); await put(page, q.x, q.z, q.to + 1.4); await step(page, 3); await page.keyboard.press('KeyZ');
  // (a frame drawn for each fiftieth of a second: no faster than it is played, for the ground is made beside the page, in its own time)
  const seen = await inside(page, ['systems/needs.js', 'world/terrain.js', 'systems/ride.js'], async ([N, G]) => { const m = window.__meadow, x = m.player.x, z = m.player.z, words = new Set(); let shut = 0, blank = 0, left = null; for (let i = 0; i < 1400 && (N.busy() || i < 10); i++) { m.tick(0.02); const jumped = Math.hypot(m.player.x - x, m.player.z - z) > 300; if (N.veil.at > 0.97) { shut += 0.02; const t = (document.querySelector('.lids') || {}).innerText || ''; if (t.trim()) words.add(t.trim()); else blank += 0.02; } if (jumped && left === null) left = G.groundStats().queued; await new Promise((r) => requestAnimationFrame(r)); } return { shut, blank, words: [...words], left }; });
  expect(seen.words.join(' ')).toMatch(/Morning|You slept|You wake/); expect(seen.blank, 'black without a word').toBeLessThan(0.6); expect(seen.left, 'the ground there was made already').toBe(0); noErrors(errors);
});
