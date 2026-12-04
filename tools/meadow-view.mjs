// Dev tool: the meadow picture the open land is judged by (docs/endless-world.md, "The meadow shot"): a
// spot picked at random (seed tqyxwg, 835 m from home) seen from the usual camera behind the boy, at
// mid-morning, beside the picture it was repainted into (e:/Games/_assets/reference/meadow-target.png).
// Needs `npm run dev`.
//   node tools/meadow-view.mjs                       -> e:/Games/_assets/previews/meadow-ultra.png (and -pair.png)
//   Q=low TAG=r1 HOUR=10.1 SEED=tqyxwg X=26 Z=-521 FACE=3.72 node tools/meadow-view.mjs
// Q: the graphics preset (low, medium, high, ultra). UP=20: the camera looks up that many degrees (to judge the sky). Also logs the air there: the grove's pull, the sky's colours, the weather.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const Q = E.Q || 'ultra', OUT = `e:/Games/_assets/previews/meadow-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=${E.WX || 'clear'}${E.URLQ ? '&' + E.URLQ : ''}#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.waitForTimeout(2000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const info = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, T] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/systems/time.js'].map(imp));
  QM.setQuality(o.Q);
  const m = window.__meadow;
  m.travelTo(o.X, o.Z, o.X + Math.cos(o.FACE) * 50, o.Z + Math.sin(o.FACE) * 50);
  if (o.UP) { // (look up into the sky, to judge the clouds: UP degrees above level)
    const R = await imp('/src/core/render.js'), PL = await imp('/src/characters/player.js');
    ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; const c = R.camera, a = o.UP * Math.PI / 180; c.position.set(m.player.x, m.player.y + 1.6, m.player.z); c.lookAt(m.player.x + Math.cos(o.FACE) * Math.cos(a) * 10, m.player.y + 1.6 + Math.sin(a) * 10, m.player.z + Math.sin(o.FACE) * Math.cos(a) * 10); return true; });
  }
  const hex = (c) => '#' + c.getHexString();
  return { level: QM.quality.level, grove: +(ST.seasonState.groveHere || 0).toFixed(2), top: hex(T.cur.top), horizon: hex(T.cur.horizon), sunElev: +T.solar.sunElev.toFixed(1) };
}, { Q, X: num('X', 26), Z: num('Z', -521), FACE: num('FACE', 3.72), UP: num('UP', 0) });
await p.waitForTimeout(num('WAIT', 9000));
await p.screenshot({ path: OUT });
await b.close();
console.log(OUT, JSON.stringify(info));
try {
  const FF = execFileSync('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();
  execFileSync(FF, ['-v', 'error', '-y', '-i', 'e:/Games/_assets/reference/meadow-target.png', '-i', OUT, '-filter_complex', '[0]scale=1600:900[a];[a][1]hstack', OUT.replace('.png', '-pair.png')]);
} catch (e) { console.log('no pair:', e.message.slice(0, 120)); }
