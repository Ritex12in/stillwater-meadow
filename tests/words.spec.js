// What the game says at the moments when it said nothing: before you faint, where fresh water is, what the rocket still takes of a thing, that one can fly;
// and that the birds are gone when your friend says so.
import { test, expect } from './harness.js';
import { open, actions, noErrors } from './helpers.js';

const cmd = (page, line) => page.evaluate((l) => window.__meadow.command(l), line);
/** Let some seconds of play go by, a tenth at a time. */
const step = (page, secs) => page.evaluate((s) => { for (let i = 0; i < Math.round(s * 10); i++) window.__meadow.tick(0.1); }, secs);
/** Something out of the game's own modules: `fn([modules], arg)`, run in the page. */
const inside = (page, files, fn, arg) => page.evaluate(async ([files, fn, arg]) => { const all = performance.getEntriesByType('resource').map((e) => e.name), m = []; for (const f of files) m.push(await import(all.find((n) => n.includes('/src/' + f)))); return new Function('m', 'a', `return (${fn})(m, a)`)(m, arg); }, [files, fn.toString(), arg]);
/** Every message from now on, each once: `await said()`. */
async function hears(page) {
  await page.evaluate(() => { const t = document.getElementById('toast'), L = window.__said = []; new MutationObserver(() => { const s = t.textContent; if (s && L[L.length - 1] !== s) L.push(s); }).observe(t, { childList: true, characterData: true, subtree: true }); });
  return () => page.evaluate(() => window.__said.slice());
}

test('words: before you faint the game says so, what of yours helps, and else the way to fresh water; and an hour is left for it', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), said = await hears(page); await cmd(page, 'time 12');
  // out in the meadow, 250 m or more from the lake, and nobody beside you
  const spot = await page.evaluate(() => { const m = window.__meadow, h = m.home; for (let r = 260; r < 900; r += 40) for (let a = 0; a < 6.28; a += 0.3) { const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (m.geo.walkable(x, z) && m.geo.heightAt(x, z) > 2) { m.travelTo(x, z); return { x, z, r }; } } return null; }); expect(spot, 'dry land').toBeTruthy();
  await step(page, 1); await cmd(page, 'need all 0.9'); await cmd(page, 'need water 0.2'); await step(page, 2); await page.waitForTimeout(50);
  const first = (await said()).join('\n'); expect(first).toMatch(/You are very thirsty: it makes you slow\. Fresh water: to the [a-z-]+, [\d.]+ k?m\./);
  // it is there: the nearest shore of all the lakes, in that direction
  const q = await inside(page, ['features/meals.js', 'core/shape.js'], ([M, S]) => { const P = window.__meadow.player, w = M.freshBy(), L = S.lakesNear(P.x, P.z, 1700).map((l) => Math.hypot(l.x - P.x, l.z - P.z) * (1 - 1 / Math.max(1, l.t(P.x, P.z)))).sort((a, b) => a - b); return { d: Math.hypot(w.x - P.x, w.z - P.z), least: L[0], near: !!M.waterNear(w.x, w.z) || S.lakesNear(w.x, w.z, 60).some((l) => l.t(w.x, w.z) < 1.1) || !!S.riverNear(w.x, w.z) }; });
  expect(q.d, 'no lake lies nearer').toBeLessThan(q.least + 1); expect(q.near, 'there is water').toBe(true);
  // and in good time, while one can still get there; sooner where it is farther
  const hours = () => inside(page, ['systems/needs.js', 'features/meals.js'], ([N, M]) => [N.faintsIn('water'), M.freshBy().far / 3 / 50]); await cmd(page, 'need water 0.9'); await step(page, 1); let left = 0.4; for (; left > 0.01; left -= 0.02) { await cmd(page, `need water ${left.toFixed(2)}`); const [f, w] = await hours(); if (f < 0.35 + 1.35 * w) break; } await step(page, 12); await page.waitForTimeout(50); expect((await said()).join('\n')).toMatch(/Go and drink now: later you will not get there any more\. Fresh water: to the/); const [f, w] = await hours(); expect(f, 'time enough to walk there').toBeGreaterThan(w);
  // at nothing: what will happen, and what to do
  await cmd(page, 'need water 0'); await step(page, 2); await page.waitForTimeout(50); expect((await said()).join('\n')).toMatch(/Your head is swimming with thirst\. Drink now, or you will faint\. Fresh water: to the/);
  await step(page, 34); expect(await page.evaluate(() => window.__meadow.activity.current), 'three quarters of an hour later you are still on your feet').toBe('free');
  // with a full flask: that
  await cmd(page, 'need all 0.9'); await page.evaluate(() => { const m = window.__meadow; m.pack.add('flask'); m.needs.needs.water = 0.9; m.store.needs.sips = 3; }); await step(page, 1); await cmd(page, 'need water 0'); await step(page, 2); await page.waitForTimeout(50);
  expect((await said()).join('\n')).toMatch(/Your head is swimming with thirst\. F drinks from your flask\./);
  // and hunger, with something to eat
  await cmd(page, 'need all 0.9'); await cmd(page, 'item berries 6'); await step(page, 1); await cmd(page, 'need food 0'); await step(page, 11); await page.waitForTimeout(50); expect((await said()).join('\n')).toMatch(/You are faint with hunger\. F eats what you carry\./);
  noErrors(errors);
});

test('words: what the rocket still takes of a thing counts what you own, wherever it lies and whatever it has become, and not what has gone into something else', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), of = () => inside(page, ['features/goals.js'], ([G]) => { const g = G.goalsView().all.find((q) => q.id === 'land-bauxite'); return { done: g.done, of: g.of }; });
  const [none, all] = (await of()).of; expect(none).toBe(0); expect(all, 'the ore for the hull and the tanks').toBeGreaterThan(150);
  // gathered in all, and used for something else: not brought
  await page.evaluate((n) => { window.__meadow.store.veins.got.bauxite = n; }, all); await step(page, 1.2); expect((await of()).done, 'it is not there any more').toBe(false);
  // half of it as metal in a chest at home, twelve kilometres off; the rest on you
  await cmd(page, 'build chest now'); await step(page, 0.5);
  await page.evaluate(() => { const c = window.__meadow.store.built.find((b) => Array.isArray(b.slots)); c.slots[0] = { type: 'item', key: 'aluminium', n: 40 }; });
  await cmd(page, 'item bauxite 30'); await step(page, 1.2); expect((await of()).of[0], '40 bars are 80 ore').toBe(110);
  // and with a section of the ship standing, that is behind you
  await cmd(page, 'rocket 2'); await step(page, 1.2); const later = await of(); expect(later.of[0], 'the hull stands: its 120 are done').toBeGreaterThanOrEqual(all - 10 > 230 ? 230 : 190);
  noErrors(errors);
});

test('words: once you have held what a seaplane is made of there is a goal to build one, and with one of your own to fly it; it is done in the air', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), fly = () => inside(page, ['features/goals.js'], ([G]) => { const v = G.goalsView(), g = v.all.find((q) => q.id === 'fly'); return g && { says: g.says, done: g.done, skip: g.skip, now: v.now && v.now.id }; });
  await cmd(page, 'goal wheels'); await step(page, 1); expect((await fly()).now, 'not before you have the metal').not.toBe('fly');
  for (const id of ['bauxite', 'copper', 'sand']) await cmd(page, `item ${id} 2`); await page.evaluate(() => { const D = window.__meadow.store.goals.done; for (const id of ['sea', 'boat', 'sail', 'still', 'lab', 'windmill', 'splitter', 'gas']) D[id] = 1; }); await step(page, 1.5);
  let f = await fly(); expect([f.now, f.says, f.done]).toEqual(['fly', 'Build a seaplane, and fly', false]);
  await cmd(page, 'ride seaplane'); await step(page, 1.5); f = await fly(); expect([f.says, f.done]).toEqual(['Learn to fly', false]);
  await page.keyboard.down('KeyW'); await step(page, 22); await page.keyboard.up('KeyW'); expect(await page.evaluate(() => window.__meadow.ride.alt), 'in the air').toBeGreaterThan(12); expect((await fly()).done).toBe(true);
  noErrors(errors);
});

test('words: what lies at home is not to be fetched from far lands: the ore in your chest counts, and what the furnace is at', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'goal wheels'); await cmd(page, 'build furnace now'); await cmd(page, 'build machineshop now'); await cmd(page, 'build chest now'); await step(page, 0.5);
  for (const id of ['bauxite', 'copper', 'sand']) await cmd(page, `item ${id} 1`); await page.evaluate(() => { const D = window.__meadow.store.goals.done; for (const id of ['sea', 'boat', 'sail', 'still', 'lab', 'windmill', 'splitter', 'gas']) D[id] = 1; });
  // a mile from home, with nothing in your bag
  const says = async () => { await page.evaluate(() => { const h = window.__meadow.home; window.__meadow.travelTo(h.x + 1300, h.z + 500); }); await step(page, 3); await page.keyboard.press('KeyO'); await step(page, 0.8); const t = await page.locator('.g-now').textContent(); await page.keyboard.press('KeyO'); await step(page, 0.4); return t; };
  let t = await says(); expect(t).toContain('Build a seaplane'); expect(t, 'nothing at home: it is to be fetched').toMatch(/Show me the way/);
  await page.evaluate(() => { const c = window.__meadow.store.built.find((b) => Array.isArray(b.slots)); ['bauxite:60', 'bauxite:60', 'iron:60', 'coal:60', 'copper:40', 'sand:40', 'flax:40', 'wood:60', 'cloth:4'].forEach((q, i) => { const [key, n] = q.split(':'); c.slots[i] = { type: 'item', key, n: +n }; }); });
  t = await says(); expect(t, 'all it is made of lies at home').toContain('is made of you have.'); expect(t).toContain('In your chest'); expect(t, 'and none is fetched from far').not.toMatch(/over the sea|Red earth/);
  expect(await inside(page, ['features/goals.js', 'features/waypoints.js'], ([G, W]) => { G.showGoal('fly'); return W.tracked() && W.tracked().name; }), 'the way home').toBe('Your chest');
  await page.evaluate(() => { const f = window.__meadow.store.built.find((b) => b.kind === 'furnace'); f.jobs = [{ r: 'aluminium', n: 4, left: 1 }]; }); t = await says(); expect(t, 'what the furnace is at').toMatch(/In the making: \d+ aluminium, [\d.]+ (h|min) to go\./);
  noErrors(errors);
});

test('words: a seaplane with an empty tank: the page says what fuel is made of and leads to it; hours are not reckoned with a machine that stands where you are going', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'need calm on'); await cmd(page, 'goal wheels'); await cmd(page, 'build machineshop now'); for (const id of ['bauxite', 'copper', 'sand']) await cmd(page, `item ${id} 1`); await page.evaluate(() => { const D = window.__meadow.store.goals.done; for (const id of ['sea', 'boat', 'sail', 'still', 'lab', 'windmill', 'splitter', 'gas']) D[id] = 1; });
  await cmd(page, 'ride seaplane'); await cmd(page, 'ride off'); await page.evaluate(() => { const m = window.__meadow.store.machines.find((q) => q.kind === 'seaplane'); m.fuel = 0; }); await step(page, 2);
  const says = async () => { await page.keyboard.press('KeyO'); await step(page, 0.8); const t = await page.locator('.g-now').textContent(); await page.keyboard.press('KeyO'); await step(page, 0.4); return t; }, asks = () => inside(page, ['systems/actions.js'], ([A]) => ['seaplane', 'still', 'fuel'].filter((id) => A.isAsked('make', id)));
  let t = await says(); expect(t).toContain('Learn to fly'); expect(t).toContain('Its tank is empty. Fuel is boiled out of oil in a still, and you have none yet.'); expect(await asks()).toEqual(['still']);
  await cmd(page, 'build still now'); await step(page, 1); t = await says(); expect(t).toMatch(/Its tank is empty\. Fuel: made at the still, of \d+ oil\. Oil: /); expect(await asks()).toEqual(['fuel']);
  await cmd(page, 'item fuel 6'); await step(page, 1); t = await says(); expect(t).toContain('Fill it up before you go.'); expect(await asks()).toEqual([]);
  // from another land the way home to it is not reckoned with itself
  const by = await inside(page, ['features/ways.js', 'core/fold.js'], ([W, F]) => { const m = window.__meadow, s = m.store.machines.find((q) => q.kind === 'seaplane'), at = { x: s.x, z: s.z }, h = W.theWay({ x: at.x + 9000, z: at.z }).by, p = F.spotOf(F.placeAt(17.4, 10.7)); m.travelTo(p.x, p.z); return [h, W.theWay(m.store.machines.find((q) => q.kind === 'seaplane')).by]; });
  expect(by[0], 'beside it, it is what takes you there').toBe('seaplane'); expect(by[1]).not.toBe('seaplane'); noErrors(errors);
});

test('words: in the last two weeks the birds are gone, as your friend says: no ducks on the lake, no songbirds on the fences', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await cmd(page, 'time 10'); await step(page, 3);
  const birds = () => inside(page, ['features/ducks.js', 'world/critters.js'], ([D, C]) => ({ ducks: D.duckState().ducks.filter((d) => d.g.visible).length, small: C.critterView().out.filter((c) => c.kind === 'bird').length }));
  const before = await birds(); expect(before.ducks, 'on the first day there are ducks').toBeGreaterThan(0);
  await cmd(page, 'doom 60 10'); await step(page, 3); expect((await birds()).ducks, 'on day 60 they are still there').toBeGreaterThan(0);
  await cmd(page, 'doom 68 10'); await step(page, 3); const after = await birds(); expect([after.ducks, after.small]).toEqual([0, 0]);
  noErrors(errors);
});

// ── What keeps you alive, and what is said of it ───────────────
/** Dry level ground out in the meadow, 250 m or more from the lake. */
const inland = (page) => page.evaluate(() => { const m = window.__meadow, h = m.home; for (let r = 260; r < 900; r += 40) for (let a = 0; a < 6.28; a += 0.3) { const x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (m.geo.walkable(x, z) && m.geo.heightAt(x, z) > 2) { m.travelTo(x, z); return true; } } return false; });
/** On the shore of the sea, looking out over it. */
const seaside = (page) => inside(page, ['core/shape.js'], ([S]) => {
  const m = window.__meadow, [cx, cz] = window.__spots.coast; for (let r = 0; r < 400; r += 6) for (let a = 0; a < 6.28; a += 0.25) {
    const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r; if (!(S.seaAt(x, z) > 0.4 && S.heightAt(x, z) < -0.5)) continue;
    for (let b = 0; b < 6.28; b += 0.3) for (let d = 2; d < 9; d += 0.5) { const px = x - Math.sin(b) * d, pz = z - Math.cos(b) * d; if (S.walkable(px, pz)) { m.travelTo(px, pz, x, z); m.camState.yaw = b + Math.PI; return true; } }
  } return false;
});
/** The clock goes on from this hour (`time 12` would hold it there). */
const liveAt = (page, h) => page.evaluate((h) => { const m = window.__meadow; m.command('time live'); m.days.set((h - 7.6) / 24); m.command('time live'); }, h);
const offered = async (page, id) => (await actions(page)).find((q) => q.id === id);
const need = (page, k) => page.evaluate((k) => window.__meadow.needs.needs[k], k);
const friendIs = (page) => inside(page, ['features/friend.js'], ([F]) => { const v = F.friendView(), p = window.__meadow.player; return { ...v, far: Math.hypot(v.x - p.x, v.z - p.z), up: p.y - F.friend.st.y }; });

test('words: rain can be drunk, on land and in a boat, and it fills an open flask, which is said once; snow cannot', async ({ page }) => {
  const errors = await open(page, 'weather=rain', ''), said = await hears(page); await liveAt(page, 12); expect(await inland(page)).toBe(true); await cmd(page, 'need all 0.9'); await step(page, 2);
  expect(await offered(page, 'drink-rain'), 'not thirsty').toBeFalsy(); await cmd(page, 'need water 0.3'); await step(page, 1); const o = await offered(page, 'drink-rain'); expect(o && [o.key, o.label]).toEqual(['KeyF', 'Drink the rain']);
  const w0 = await need(page, 'water'); await page.keyboard.press('KeyF'); await step(page, 4.5); expect((await need(page, 'water')) - w0, 'a good part of a day').toBeGreaterThan(0.15);
  await page.evaluate(() => { const m = window.__meadow; m.pack.add('flask'); m.store.needs.sips = 0; }); for (let i = 0; i < 30; i++) await step(page, 2); // (in small pieces: what is said and said over within one of them is not heard)
  expect(await page.evaluate(() => window.__meadow.store.needs.sips), 'an hour and more in the rain').toBeGreaterThanOrEqual(2);
  await page.evaluate(() => { window.__meadow.store.needs.sips = 0; }); for (let i = 0; i < 20; i++) await step(page, 2); expect(await page.evaluate(() => window.__meadow.store.needs.sips)).toBeGreaterThanOrEqual(1); expect((await said()).filter((s) => /flask stands open in the rain/.test(s)).length, 'once').toBe(1);
  // in a boat
  await cmd(page, 'ride sailboat'); await cmd(page, 'need all 0.9'); await cmd(page, 'need water 0.3'); await step(page, 3); expect((await offered(page, 'drink-rain'))?.label).toBe('Drink the rain'); const w1 = await need(page, 'water'); await page.keyboard.press('KeyF'); await step(page, 4.5); expect((await need(page, 'water')) - w1).toBeGreaterThan(0.15);
  await cmd(page, 'weather snow'); await cmd(page, 'need water 0.3'); await step(page, 14); expect(await offered(page, 'drink-rain'), 'of snow').toBeFalsy();
  noErrors(errors);
});

test('words: where the nearest fresh water is can be asked at any time, and it is there; on foot none is named that lies beyond the sea', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await inland(page); await step(page, 1);
  const ask = () => inside(page, ['features/meals.js', 'core/shape.js'], ([M, S]) => { const P = window.__meadow.player; let q, n = 0; while ((q = M.freshWater()) === undefined && n < 8) n++; if (!q) return { q, n }; let sea = 0; for (let i = 1; i < 40; i++) sea = Math.max(sea, S.seaAt(P.x + (q.x - P.x) * i / 40, P.z + (q.z - P.z) * i / 40)); const t0 = performance.now(); for (let i = 0; i < 200; i++) M.freshWater(); return { q, n, sea, ms: (performance.now() - t0) / 200, wet: !!M.waterNear(q.x, q.z) || S.lakesNear(q.x, q.z, 60).some((l) => l.t(q.x, q.z) < 1.1) || !!S.riverNear(q.x, q.z) || S.tarnsNear(q.x, q.z, 60).length > 0, far: Math.hypot(q.x - P.x, q.z - P.z) }; });
  let a = await ask(); expect(a.q, 'some water').toBeTruthy(); expect(a.wet).toBe(true); expect(a.q.far).toBeCloseTo(a.far, 0); expect(a.q.name).toBe('Fresh water'); expect(a.ms, 'cheap to ask').toBeLessThan(0.5);
  await seaside(page); await step(page, 1); a = await ask(); if (a.q) { expect(a.sea, 'not across the sea').toBeLessThan(0.7); expect(a.wet).toBe(true); }
  // where it is known that there is none about, the last one you were at is not named again two hundred metres on (out at sea, asked as if you stood there)
  expect(await inside(page, ['features/meals.js', 'core/shape.js'], ([M, S]) => {
    const h = S.HOME; let p = null; for (let r = 1500; r < 12000 && !p; r += 300) for (let k = 0; k < 16 && !p; k++) { const x = h.x + Math.sin(k * 0.393) * r, z = h.z + Math.cos(k * 0.393) * r; let out = true; for (let i = 0; i < 12 && out; i++) for (const d of [0, 900, 1900]) out = out && S.seaAt(x + Math.sin(i * 0.524) * d, z + Math.cos(i * 0.524) * d) > 0.9; if (out) p = { x, z }; }
    const at = (x, z) => { let q; for (let n = 0; n < 8; n++) q = M.freshWater(x, z); return q; }, first = !!at(h.x, h.z), none = at(p.x, p.z); return { first, none, again: M.freshWater(p.x + 200, p.z) === undefined };
  })).toEqual({ first: true, none: null, again: true });
  noErrors(errors);
});

test('words: before you cast off you are told what you lack for the way, once a journey, and nothing if you lack nothing', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), said = await hears(page), lack = () => inside(page, ['features/waytalk.js'], ([T]) => T.lackFor()); await cmd(page, 'time 12'); await seaside(page); await cmd(page, 'need all 0.9'); await cmd(page, 'need clothes 1');
  expect((await lack()).game).toBe('You carry nothing to eat and no water.'); await cmd(page, 'ride sailboat'); await step(page, 13); await page.waitForTimeout(50);
  const told = async () => [...(await said()), (await friendIs(page)).said].filter((s) => /nothing to eat/.test(s || '')).length; expect(await told(), 'said').toBe(1);
  await page.keyboard.press('KeyE'); await step(page, 3); await page.evaluate(() => { window.__said.length = 0; }); await cmd(page, 'ride sailboat'); await step(page, 13); await page.waitForTimeout(50); expect((await said()).filter((s) => /nothing to eat/.test(s)).length, 'and not again').toBe(0);
  await cmd(page, 'item cooked 2'); await page.evaluate(() => { window.__meadow.pack.add('flask'); window.__meadow.store.needs.sips = 0; }); expect((await lack()).game).toBe('The flask is empty.'); await page.evaluate(() => { window.__meadow.store.needs.sips = 2; }); expect(await lack()).toBe(null);
  noErrors(errors);
});

test('words: whoever faints of thirst far from home, in the rain, wakes by a fire that burns, has drunk, and hears from your friend how it went', async ({ page }) => {
  const errors = await open(page, 'weather=rain', ''), said = await hears(page); await cmd(page, 'time 11'); await page.evaluate(() => { const m = window.__meadow, q = window.__spots.beach; m.travelTo(q[0], q[1], q[2], q[3]); }); await step(page, 2); await cmd(page, 'need all 0.8'); await cmd(page, 'need water 0'); await cmd(page, 'faint water');
  await step(page, 11.5); expect(await page.evaluate(() => window.__meadow.activity.current)).toBe('free'); expect(await need(page, 'water'), 'somebody gave you to drink').toBeGreaterThan(0.47); expect(await page.evaluate(() => window.__meadow.needs.here.fire), 'a fire burns').toBeGreaterThan(8);
  const f = await friendIs(page); expect(f.far, 'and there they are').toBeLessThan(4); expect(f.said).toMatch(/^I (came after you in a small boat|went to look for you, and found you lying there)\. I gave you what was left in my bottle\. Drink something soon!$/);
  await step(page, 25); await page.waitForTimeout(50); expect(await page.evaluate(() => window.__meadow.needs.here.fire), 'the rain does not put it out').toBeGreaterThan(8); expect((await said()).filter((s) => /thirst/.test(s))).toEqual([]);
  noErrors(errors);
});

test('words: a climb parts you from your friend: they call that they will find another way, and are at your hand again once you stand above', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''); await step(page, 1);
  const f = await page.evaluate(() => {
    const m = window.__meadow, G = m.geo, H = m.home; for (let r = 250; r < 3200; r += 30) for (let a = 0; a < 6.28; a += 0.1) { const x = H.x + Math.cos(a) * r, z = H.z + Math.sin(a) * r; if (!G.walkable(x, z) || G.height(x, z) < 2) continue; for (let q = 0; q < 6.28; q += 0.4) { const dx = Math.cos(q), dz = Math.sin(q); if (G.walkable(x + dx, z + dz) || !G.walkable(x - dx * 1.5, z - dz * 1.5)) continue; let d = 1; while (d < 9 && !G.walkable(x + dx * d, z + dz * d) && G.height(x + dx * d, z + dz * d) > 0.5) d += 0.5; if (d < 3 || d >= 9) continue; const rise = G.height(x + dx * d, z + dz * d) - G.height(x, z); if (rise > 3 && G.walkable(x + dx * (d + 1), z + dz * (d + 1)) && G.walkable(x + dx * (d + 2), z + dz * (d + 2))) return { x, z, dx, dz }; } } return null;
  }); expect(f, 'a short steep face').toBeTruthy(); await page.evaluate((f) => { const m = window.__meadow; m.travelTo(f.x, f.z, f.x + f.dx * 5, f.z + f.dz * 5); }, f); await step(page, 0.5);
  await inside(page, ['features/friend.js'], ([F]) => { const p = window.__meadow.player, s = F.friend.st; s.x = p.x + Math.cos(p.rot) * 0.6; s.z = p.z - Math.sin(p.rot) * 0.6; s.met = s.together = true; }); await step(page, 1);
  await page.keyboard.down('KeyW'); const calls = await inside(page, ['features/friend.js'], ([F]) => { const m = window.__meadow, L = new Set(); let top = false; for (let n = 0; n < 3000; n++) { m.tick(1 / 60); L.add(F.friend.bubbleText()); if (m.moves.mode === 'top') top = true; if (top && !m.moves.mode) break; } return [...L]; }); await page.keyboard.up('KeyW');
  expect(calls).toContain('I will find another way up!'); await step(page, 9); const v = await friendIs(page); expect(v.together, 'not lost').toBe(true); expect(v.far).toBeLessThan(1.6); expect(Math.abs(v.up), 'up here').toBeLessThan(1);
  expect(await inside(page, ['features/friend.js'], ([F]) => F.friendSpot().near)).toBe(true);
  // a page opened and shut: the hand stays in yours
  await step(page, 1); expect((await friendIs(page)).hold).toBeGreaterThan(0.6); await page.keyboard.press('KeyI'); await step(page, 2); await page.keyboard.press('Escape'); await step(page, 1); const w = await friendIs(page); expect(w.together).toBe(true); expect(w.hold).toBeGreaterThan(0.6);
  noErrors(errors);
});

test('words: with your tent beside the fire you sleep in the tent; one that is still in the backpack is spoken of once, on the first evening', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), said = await hears(page); await inland(page); await cmd(page, 'time 20.6'); await cmd(page, 'need all 0.9'); await inside(page, ['systems/needs.js'], ([N]) => { N.beat.t = 100; }); await step(page, 9); await page.waitForTimeout(50);
  const heard = async () => (await said()).filter((s) => /tent in your backpack/.test(s)).length; expect(await heard()).toBe(1); await cmd(page, 'time 22'); await step(page, 8); await page.waitForTimeout(50); expect(await heard(), 'once').toBe(1);
  await inside(page, ['features/camp.js'], ([C]) => C.pitchCamp()); await step(page, 1); expect(await page.evaluate(() => !!window.__meadow.store.camp)).toBe(true); await cmd(page, 'need sleep 0.88'); await step(page, 0.4); expect((await offered(page, 'sleep')).label).toBe('Sleep till morning');
  await page.keyboard.press('KeyZ'); await step(page, 3); expect(await inside(page, ['features/camp.js'], ([C]) => C.inTent.on), 'under the canvas').toBe(true); await step(page, 12); expect(await page.evaluate(() => window.__meadow.activity.current)).toBe('free');
  noErrors(errors);
});

test('words: how long you last sitting still is known beforehand, and so it goes; what ends a rest is said, in minutes too', async ({ page }) => {
  const errors = await open(page, 'weather=clear', ''), hour = () => page.evaluate(() => window.__meadow.hour()); await inland(page); await liveAt(page, 9); await inside(page, ['features/camp.js'], ([C]) => C.pitchCamp()); await step(page, 1);
  const last = () => inside(page, ['systems/needs.js'], ([N]) => N.lasts(6, 0.26)); await cmd(page, 'need all 1'); expect(await last(), 'six hours, and nothing is low').toBe(null);
  for (const food of [0.36, 0.31]) { // (below 0.3 no rest is offered)
    await cmd(page, 'need all 1'); await cmd(page, `need food ${food}`); await step(page, 0.3); const l = await last(); expect(l && l.k).toBe('food'); const h0 = await hour(); await page.keyboard.press('KeyZ'); await step(page, 14); const h = (await hour()) - h0; expect(Math.abs(h - l.h), `${l.h} hours were promised, ${h} went by`).toBeLessThan(0.7); expect(h, 'you did rest').toBeGreaterThan(0.2);
    expect(await page.locator('#toast').textContent()).toMatch(/^You are getting hungry\. (\d+ minutes have|An hour has|\d hours have) gone by\.$/);
  }
  noErrors(errors);
});

test('fishing in the sea: from its shore and from a boat that lies still, for fish that live nowhere else; the count of them is seen only while you fish; and away from all water R says why', async ({ page }) => {
  const errors = await open(page, 'weather=clear&season=summer', '#18'), info = () => page.evaluate(() => window.__meadow.fishingInfo()), count = () => page.locator('.creel').isVisible(); await cmd(page, 'time 11'); await cmd(page, 'need all 0.9');
  await page.evaluate(() => window.__meadow.pack.add('rod')); await inland(page); await step(page, 1); expect(await count(), 'not fishing').toBe(false); await page.keyboard.press('KeyR'); await step(page, 0.2); expect(await page.locator('#toast').textContent()).toBe('There is no water here to fish in. Fish bite in lakes, in rivers and in the sea.');
  expect(await seaside(page)).toBe(true); await step(page, 1); expect((await offered(page, 'fish-cast'))?.key).toBe('KeyR');
  await page.keyboard.down('KeyR'); await step(page, 0.7); await page.keyboard.up('KeyR'); await step(page, 1.5); let q = await info(); expect(q.state).toBe('wait'); expect(q.sea).toBe(true); expect(await count()).toBe(true);
  for (let i = 0; i < 400 && q.state !== 'bite'; i++) { await step(page, 0.1); q = await info(); } expect(['mackerel', 'bream', 'cod']).toContain(q.species); await page.keyboard.down('KeyS'); await step(page, 0.3); await page.keyboard.up('KeyS'); await step(page, 0.6); expect((await info()).state).toBe('idle'); expect(await count(), 'put away').toBe(false);
  // from a boat
  await cmd(page, 'ride sailboat'); await step(page, 3); expect((await offered(page, 'fish-boat'))?.label).toBe('Fish from the boat'); const at = () => page.evaluate(() => { const p = window.__meadow.player; return [p.x, p.z, p.rot]; }), a = await at(); await page.keyboard.press('KeyX'); await step(page, 0.6); expect((await info()).state).toBe('charge');
  await page.keyboard.press('KeyR'); await step(page, 1.6); q = await info(); expect(q.state).toBe('wait'); expect(q.afloat).toBe(true); expect(Math.hypot(q.float.x - a[0], q.float.z - a[1]), 'not into the boat').toBeGreaterThan(1.8); const b = await at(); expect(Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.abs(b[2] - a[2]), 'the boat lies still').toBeLessThan(0.05);
  await page.keyboard.press('KeyR'); await step(page, 0.5); expect(await page.evaluate(() => window.__meadow.activity.current), 'at the tiller again').toBe('ride');
  await page.keyboard.down('KeyW'); await step(page, 5); await page.keyboard.up('KeyW'); if (!(await offered(page, 'fish-boat'))) { await page.keyboard.press('KeyX'); await step(page, 0.2); expect(await page.locator('#toast').textContent()).toMatch(/^Let the boat lie still first/); }
  noErrors(errors);
});
