// Dev tool: the evening, hour by hour, from one spot (systems/time.js keyframes, world/sky.js sunset bands):
// the camera held behind you, looking toward the setting sun (west) and away from it (east). Needs `npm run dev`.
//   node tools/evening-view.mjs   -> e:/Games/_assets/previews/evening-<hour>-<west|east>.png
//   HOURS=17.5,18.5 WEATHER=rain X=242 Z=-21.6 TAG=before
import { chromium } from 'playwright';
const E = process.env, hours = (E.HOURS || '17.5,18.4,18.9,19.3,19.8').split(',').map(Number);
const X = +(E.X ?? 242.14), Z = +(E.Z ?? -21.58), weather = E.WEATHER || 'clear';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=${weather}#${hours[0]}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
await p.evaluate(async ([x, z]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((q) => q.includes(n)), imp = (n) => import(url(n));
  const [ST, R, S] = await Promise.all(['/src/core/state.js', '/src/core/render.js', '/src/core/shape.js'].map(imp));
  window.__meadow.travelTo(x, z, x - 10, z);
  const y = S.height(x, z);
  ST.hooks.camera.unshift((dt, camTarget) => { const k = window.__look || 1; R.camera.position.set(x + 7 * k, y + 3, z); R.camera.lookAt(x - 30 * k, y + 2.4, z); camTarget.set(x, y + 1.3, z); return true; });
}, [X, Z]);
for (const h of hours) {
  await p.evaluate((h) => { const m = window.__meadow; m.timeCtl.live = false; m.timeCtl.target = m.timeCtl.hour = h; }, h);
  for (const [side, k] of [['west', 1], ['east', -1]]) {
    await p.evaluate((k) => { window.__look = k; }, k);
    await p.waitForTimeout(side === 'west' ? 5000 : 2500);
    const out = `e:/Games/_assets/previews/evening-${E.TAG ? E.TAG + '-' : ''}${h}-${side}.png`;
    await p.screenshot({ path: out });
    console.log(out);
  }
}
await b.close();
