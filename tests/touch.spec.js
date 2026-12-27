// By finger, on a telephone: what the right thumb has (ui/hud.js renderPad), and the pages on a small glass, held upright and sideways.
import { test, expect } from './harness.js';
import { open, step, still, teleport, noErrors } from './helpers.js';

const UP = { width: 390, height: 844 }, LIE = { width: 844, height: 390 };
const cmd = (p, line) => p.evaluate((l) => window.__meadow.command(l), line);
/** What is wrong with the buttons that are to be seen in `where`: out of the glass, under something else, or without a word. */
const wrong = (p, where) => p.evaluate((where) => {
  const W = innerWidth, H = innerHeight, bad = [], all = [...document.querySelectorAll(where)].filter((b) => { const r = b.getBoundingClientRect(); return r.width && getComputedStyle(b).visibility !== 'hidden'; });
  for (const b of all) {
    const r = b.getBoundingClientRect(), says = (b.innerText || b.getAttribute('aria-label') || '').trim(), on = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!says) bad.push('a button without a word: ' + b.outerHTML.slice(0, 80)); if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) bad.push(`"${says}" stands out of the glass: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`); else if (!on || !(b.contains(on) || on.contains(b))) bad.push(`"${says}" lies under ${on && (on.id || on.className)}`);
  }
  return all.length ? bad : ['nothing there: ' + where];
}, where);
const shut = (p, id) => p.evaluate((id) => document.getElementById(id).hidden, id);

test('by finger: what can be done stands in words at the right thumb, one tap does one thing, and every page fits the glass of a telephone and can be closed', async ({ page }) => {
  const ctx = await page.context().browser().newContext({ baseURL: process.env.MEADOW_URL || 'http://127.0.0.1:8080', viewport: UP, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await ctx.newPage(); p.setDefaultTimeout(30000);
  try {
    const errors = await open(p, 'weather=clear', '');
    // "Turn your phone sideways" is asked as the page opens; turned back later, in the middle of a walk, it does not come again
    const card = p.locator('#rotate'); await expect(card).toBeVisible(); await p.setViewportSize(LIE); await expect(card).toBeHidden(); await p.setViewportSize(UP); await step(p, 0.3); await expect(card).toBeHidden();
    // the pad: words on what is of use, no two buttons alike
    await cmd(p, 'time 22.5'); await cmd(p, 'item wood 40'); await cmd(p, 'item stone 40'); await step(p, 2);
    expect(await wrong(p, '.pad-btn')).toEqual([]); const words = await p.locator('.pad-btn').evaluateAll((L) => L.map((b) => b.getAttribute('aria-label'))); expect(new Set(words).size, words.join(', ')).toBe(words.length);
    expect(await p.locator('.pad-btn.says').evaluateAll((L) => L.filter((b) => b.innerText.trim() !== b.getAttribute('aria-label')).length), 'the words are to be seen').toBe(0); expect(words.some((w) => w.startsWith('Light a torch'))).toBe(true);
    // one tap, one thing done
    await p.tap('.pad-btn[aria-label^="Light a torch"]'); await step(p, 1); expect((await p.evaluate(() => window.__meadow.lamp())).on, 'the torch burns').toBe(true); await p.waitForTimeout(600); await step(p, 0.5); expect((await p.evaluate(() => window.__meadow.lamp())).on, 'and goes on burning').toBe(true);
    await still(p); await p.tap('.pad-btn.jump'); await step(p, 0.2); expect(await p.evaluate(() => window.__meadow.player.mode), 'a leap').toBe('air'); await step(p, 2); expect(await p.evaluate(() => window.__meadow.player.mode), 'one').not.toBe('air'); await still(p, false);
    // two fingers that come down together in the middle of the picture come closer, though one of them lands where the stick begins; two thumbs walk and look; and the zoom answers while a thumb is on the stick
    const cdp = await ctx.newCDPSession(p), eye = () => p.evaluate(async () => { const u = performance.getEntriesByType('resource').map((r) => r.name).find((n) => /systems\/input\.js/.test(n)), { camState } = await import(u), P = window.__meadow.player; return { dist: camState.dist, yaw: camState.yaw, x: P.x, z: P.z, stick: !document.getElementById('joy').hidden }; });
    let clock = Date.now() / 1000; const send = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.flatMap((q, id) => (q ? [{ x: q[0], y: q[1], id }] : [])), timestamp: clock += 0.04 }); // (a touchEnd lifts the fingers it names, and all of them if it names none)
    const two = async (a, b, da, db) => { await send('touchStart', [a]); await send('touchStart', [a, b]); for (let i = 1; i <= 8; i++) await send('touchMove', [[a[0] + da[0] * i / 8, a[1] + da[1] * i / 8], [b[0] + db[0] * i / 8, b[1] + db[1] * i / 8]]); };
    const was = await eye(); await two([130, 380], [240, 380], [-60, 0], [60, 0]); const near = await eye(); await send('touchEnd', []); await step(p, 0.3); const then = await eye();
    expect(near.stick, 'no stick under a pinch').toBe(false); expect(near.dist, 'closer').toBeLessThan(was.dist * 0.6); expect(Math.abs(near.yaw - was.yaw), 'the view does not turn').toBeLessThan(0.01); expect(Math.hypot(then.x - was.x, then.z - was.z), 'nor does he walk').toBeLessThan(0.3);
    clock += 2; await two([80, 640], [320, 640], [8, -44], [-50, 0]); const go = await eye(); await step(p, 1); const gone = await eye(); expect(go.stick, 'the stick is up').toBe(true); expect(go.dist, 'as far as before').toBeCloseTo(then.dist, 5); expect(Math.abs(go.yaw - near.yaw), 'the view turns').toBeGreaterThan(0.1); expect(Math.hypot(gone.x - go.x, gone.z - go.z), 'and he walks').toBeGreaterThan(0.5);
    await send('touchEnd', [null, [270, 640]]); const minus = await p.locator('#zoomOut').evaluate((b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await send('touchStart', [[88, 596], minus]); expect((await eye()).dist, 'one touch, one step back').toBeCloseTo(then.dist * 1.25, 4); await send('touchEnd', []); await step(p, 0.3); expect((await eye()).dist).toBeCloseTo(then.dist * 1.25, 4);
    // the menu says what it opens, and fills the glass; every page of it has its way back, and × and Continue are out of it
    await p.tap('.toolbar [data-menu=""]'); expect(await wrong(p, '#menuPanel button')).toEqual([]); expect(await p.locator('#gmList button').evaluateAll((L) => L.filter((b) => b.getBoundingClientRect().height < 44).length), 'high enough for a finger').toBe(0);
    await p.setViewportSize(LIE); await step(p, 0.2); expect(await wrong(p, '#menuPanel button'), 'sideways').toEqual([]); await p.setViewportSize(UP); await step(p, 0.2);
    await p.tap('#gmList .gm-on'); expect(await shut(p, 'menuPanel')).toBe(true);
    await p.tap('.toolbar [data-menu=settings]'); expect(await shut(p, 'menuSettings')).toBe(false); await p.tap('#menuPanel .gm-close'); expect(await shut(p, 'menuPanel')).toBe(true);
    // a slip on "New world" is not the end of this one
    await p.tap('.toolbar [data-menu=""]'); await p.tap('#gmList [data-page=world]'); await p.tap('#seedNew'); await expect(p.locator('#seedNew')).toHaveText('Leave this one?'); await p.tap('#menuWorld .gm-back'); expect(await shut(p, 'menuWorld')).toBe(true); await p.tap('#menuPanel .gm-close'); expect(await shut(p, 'menuPanel')).toBe(true);
    // setting something down
    await cmd(p, 'build bench'); await step(p, 0.5); expect(await wrong(p, '.wk-place .btn')).toEqual([]);
    await p.setViewportSize(LIE); await step(p, 0.3); expect(await wrong(p, '.wk-place .btn'), 'sideways').toEqual([]); await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }))); await step(p, 0.3);
    // sideways: the backpack has its words beside the things
    await p.tap('.toolbar [data-menu=""]'); await p.tap('#menuPanel [data-panel=backpack]'); await p.tap('#packGrid .slot.full'); expect(await wrong(p, '#packInfo .btn')).toEqual([]); await p.tap('#backpack .close'); expect(await shut(p, 'backpack')).toBe(true);
    // the rocket's sections are touched by their names, and what is to be pressed is in view, both ways
    await cmd(p, 'time 11'); await cmd(p, 'rocket 3');
    await p.evaluate(() => { const P = window.__meadow.player, q = window.__meadow.built().find((k) => k.kind === 'pad'); window.__meadow.travelTo(q.x + Math.sin(q.rot || 0) * 9, q.z + Math.cos(q.rot || 0) * 9); P.rot = Math.atan2(q.x - P.x, q.z - P.z); }); await step(p, 1);
    await p.tap('.pad-btn[aria-label^="The rocket"]'); await step(p, 0.2); expect(await wrong(p, '.rk-chip')).toEqual([]); expect(await p.locator('.rk-chip').count()).toBe(8); await p.tap('.rk-chip[data-id=engine]'); await expect(p.locator('.rk-what h3')).toHaveText('Engine'); expect(await wrong(p, '.rk-what [data-do=begin]'), 'sideways').toEqual([]);
    await p.setViewportSize(UP); await step(p, 1); expect(await wrong(p, '.rk-chip, .rk-what [data-do=begin]'), 'upright').toEqual([]); expect(await p.locator('.rk-chip').evaluateAll((L) => Math.min(...L.map((b) => b.getBoundingClientRect().height))), 'high enough for a finger').toBeGreaterThan(30);
    await p.tap('#rocket .close');
    // a chest: every place wide enough for a thumb; the keeper's page through the telescope: whole, or to be moved, both ways, its buttons on the glass
    await cmd(p, 'tp home'); await cmd(p, 'build chest now'); await step(p, 1); await p.tap('.pad-btn[aria-label="Open the empty chest"]'); expect(await p.locator('#chestPanel .slot:not([hidden])').evaluateAll((L) => Math.min(...L.map((b) => b.getBoundingClientRect().width))), 'a place in the chest').toBeGreaterThan(44); await p.tap('#chestPanel .close');
    await cmd(p, 'scope'); await step(p, 1); expect(await wrong(p, '.tele-foot .op-go')).toEqual([]); await p.tap('.tele-foot .op-go'); await step(p, 1);
    for (const size of [UP, LIE]) {
      await p.setViewportSize(size); await step(p, 0.3); expect(await wrong(p, '.tele-foot button:not([hidden])')).toEqual([]);
      expect(await p.evaluate(() => { const w = document.querySelector('.globe .tele-words'), foot = document.querySelector('.tele-foot').getBoundingClientRect(); w.scrollTop = 1e4; const last = [...w.querySelectorAll('ul button')].pop().getBoundingClientRect(); return last.bottom <= foot.top + 1 && last.right <= innerWidth; }), 'the last of the list is to be seen over the buttons').toBe(true);
    }
    await p.tap('.tele-foot .op-go'); await p.setViewportSize(UP); await step(p, 1);
    // fishing: two taps cast; and the reel comes up under the thumb that struck
    const q = await p.evaluate(() => { const g = window.__meadow.geo, a = g.dockAt(0, 0), b = g.dockAt(6.4, 0); window.__meadow.pack.add('rod'); return [b.x, b.z, b.x - a.x, b.z - a.z]; }); await teleport(p, ...q); await step(p, 1);
    const fish = () => p.evaluate(() => window.__meadow.fishingInfo().state);
    await p.tap('.pad-btn[aria-label="Cast a line"]'); await step(p, 0.7); await p.tap('.pad-btn[aria-label="Cast!"]'); await step(p, 1.5); expect(await fish()).toBe('wait'); for (let i = 0; i < 600 && await fish() !== 'bite'; i++) await step(p, 0.1);
    const at = await p.locator('.pad-btn[aria-label="Strike!"]').evaluate((b) => { const r = b.getBoundingClientRect(); return [r.right - 40, r.top + r.height / 2]; }); await p.touchscreen.tap(...at); await step(p, 0.1); expect(await fish()).toBe('fight');
    expect(await p.evaluate((q) => document.elementFromPoint(...q).className, at), 'the reel, where the thumb is').toBe('g-reel'); expect(await wrong(p, '.g-reel')).toEqual([]);
    noErrors(errors);
  } finally { await ctx.close(); }
});
