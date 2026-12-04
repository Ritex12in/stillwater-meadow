// Dev tool: where Auto settles (needs `npm run dev`). Opens the meadow shot's spot (seed tqyxwg, 26, -521) on Auto in a
// fresh browser, with the usual camera, and every 5 s for SECS s (default 60) logs Auto's preset, its resolution scale
// and the frame rate, so a change's cost can be told in what Auto gives up for it.
//   node tools/auto-settle.mjs        SECS=90 X=26 Z=-521 node tools/auto-settle.mjs
import { chromium } from 'playwright';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
const X = num('X', 26), Z = num('Z', -521);
await p.evaluate(({ X, Z }) => window.__meadow.travelTo(X, Z, X, Z - 30), { X, Z });
const QM = await p.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')));
const rows = [];
for (let t = 5; t <= num('SECS', 60); t += 5) {
  await p.waitForTimeout(5000);
  const q = await p.evaluate(async (u) => { const { quality } = await import(u); return { level: quality.level, scale: +quality.scale.toFixed(2), fps: quality.fps }; }, QM);
  rows.push(q); console.log(`${t}s`, JSON.stringify(q));
}
const last = rows.slice(-4);
console.log('settled:', JSON.stringify({ level: last[last.length - 1].level, scale: last[last.length - 1].scale, fps: Math.round(last.reduce((a, r) => a + r.fps, 0) / last.length) }));
await b.close();
