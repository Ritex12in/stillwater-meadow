// Dev tool: a quick look round the world after a change (needs `npm run dev`): seven spots, one picture each at the
// graphics level asked (High by default), 16:00 clear, and every error the page reports (shader compile errors come as
// console errors, so they are listened for too). Pictures to e:/Games/_assets/previews/tour/<TAG>-<spot>.png.
//   TAG=a node tools/look-tour.mjs          (Q=low|medium|high|ultra, ONLY=meadow,snow, HOUR=16, SEED=1, DIST=12, PITCH=0.15)
import { chromium } from 'playwright';
const E = process.env, OUT = 'e:/Games/_assets/previews/tour/', TAG = E.TAG || 'look';
// seed 1's spots (from tools/mood-view.mjs): where to stand and what to face
const SPOTS = {
  meadow: [-179, 876, -229, 876], heath: [1147, -88, 1147, -38], desert: [2173, 1831, 2125, 1818], snow: [-1460, 1487, -1435, 1443],
  swamp: [-292.6, -270.4, -342.6, -270.4], lush: [-979, -810, -1029, -810], hill: [-1868, 4833, -1868, 4883],
};
const pick = E.ONLY ? E.ONLY.split(',') : Object.keys(SPOTS);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
p.on('pageerror', (e) => errors.push('page: ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /shader|THREE/i.test(m.text()))) errors.push(m.type() + ': ' + m.text().slice(0, 400)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#${E.HOUR || 16}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.waitForTimeout(3000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
await p.evaluate(async (q) => { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); (await import(url)).setQuality(q); }, E.Q || 'high');
for (const id of pick) {
  const [x, z, fx, fz] = SPOTS[id];
  await p.evaluate(([x, z, fx, fz, d, pt]) => { const m = window.__meadow; m.travelTo(x, z, fx, fz); m.camState.dist = d; m.camState.pitch = pt; }, [x, z, fx, fz, +(E.DIST || 12), +(E.PITCH || 0.15)]);
  await p.waitForTimeout(+(E.WAIT || 12000));
  await p.screenshot({ path: OUT + TAG + '-' + id + '.png' });
}
const problems = await p.evaluate(() => (window.__meadow.problems ? window.__meadow.problems() : null)).catch(() => null);
console.log(JSON.stringify({ tag: TAG, errors: [...new Set(errors)], problems }, null, 1));
await b.close();
