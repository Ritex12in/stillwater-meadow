// Dev tool: two views of one spot (needs `npm run dev`), for setting the world's look before and after a change:
// facing up the slope and facing down it, at High, 16:00, clear. Pictures to e:/Games/_assets/previews/wow/<TAG>-up.png
// and -down.png.   TAG=before node tools/wow-view.mjs     (X, Z: the spot, default the random hillside -1868, 4833)
import { chromium } from 'playwright';
const E = process.env, X = +(E.X ?? -1868), Z = +(E.Z ?? 4833), TAG = E.TAG || 'shot', OUT = 'e:/Games/_assets/previews/wow/';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#${E.HOUR || 16}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.waitForTimeout(3000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
await p.evaluate(async () => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality(window.__WOWQ || 'high'); });
const up = await p.evaluate(async ([x, z]) => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/src/core/shape.js')), S = await import(url); return Math.atan2(S.height(x, z + 8) - S.height(x, z - 8), S.height(x + 8, z) - S.height(x - 8, z)); }, [X, Z]);
for (const [name, a, pitch] of [['up', up, 0.14], ['down', up + Math.PI, 0.13]]) {
  await p.evaluate(([x, z, a, pitch]) => { const m = window.__meadow; m.travelTo(x, z, x + Math.cos(a) * 50, z + Math.sin(a) * 50); m.camState.dist = 11; m.camState.pitch = pitch; }, [X, Z, a, pitch]);
  await p.waitForTimeout(15000);
  await p.screenshot({ path: OUT + TAG + '-' + name + '.png' });
  console.log('made', TAG + '-' + name);
}
await b.close();
