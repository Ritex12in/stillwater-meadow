// Dev tool: the grass up close (needs `npm run dev`). Stands the camera H m (default 1.3) over the ground at (X, Z) on the
// meadow shot's seed, looking FACE degrees round (0: +z) and DOWN degrees below level, the boy out of the frame; then
// counts frames for 4 s (FPS=1) so a change's cost can be judged against the picture.
//   node tools/grass-view.mjs                 -> e:/Games/_assets/previews/grass-<Q>[-TAG].png
//   Q=low TAG=a H=0.6 DOWN=8 FACE=200 X=26 Z=-521 FPS=1 node tools/grass-view.mjs
import { chromium } from 'playwright';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const Q = E.Q || 'ultra', OUT = `e:/Games/_assets/previews/grass-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const o = { Q, X: num('X', 26), Z: num('Z', -521), H: num('H', 1.3), FACE: num('FACE', 200) * Math.PI / 180, DOWN: num('DOWN', 10) * Math.PI / 180 };
await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, R, PL, SH] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js'].map(imp));
  QM.setQuality(o.Q);
  window.__meadow.travelTo(o.X, o.Z, o.X + Math.sin(o.FACE), o.Z + Math.cos(o.FACE));
  await new Promise((res) => setTimeout(res, 3000));
  ST.hooks.camera.unshift(() => {
    if (PL.hero) PL.hero.root.visible = false;
    const y = SH.groundAt(o.X, o.Z) + o.H;
    R.camera.position.set(o.X, y, o.Z);
    R.camera.lookAt(o.X + Math.sin(o.FACE), y - Math.tan(o.DOWN), o.Z + Math.cos(o.FACE));
    return true;
  });
}, o);
await p.waitForTimeout(num('WAIT', 6000));
await p.screenshot({ path: OUT });
let fps = null;
if (E.FPS) fps = await p.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); }; requestAnimationFrame(f); }));
console.log(OUT, fps === null ? '' : `fps ${fps}`);
await b.close();
