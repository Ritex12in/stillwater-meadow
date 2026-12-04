// Dev tool: a picture of the woods from a little above them (how the kinds of tree stand together: world/wilds.js
// speciesAt), DX, DZ metres off home (or off X, Z) looking toward LX, LZ, UP metres up. Needs `npm run dev`.
//   SEED=1 TAG=after node tools/woods-view.mjs   -> e:/Games/_assets/previews/woods-<tag>.png
import { chromium } from 'playwright';
const E = process.env, OUT = 'e:/Games/_assets/previews/woods' + (E.TAG ? '-' + E.TAG : '') + '.png';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear#' + (E.HOUR || 15));
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
await p.evaluate(async ([dx, dz, up, lx, lz, ox, oz]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [S, ST, R, PL] = await Promise.all(['/src/core/shape.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js'].map(imp));
  const H = ox === '' ? S.HOME : { x: +ox, z: +oz }, x = H.x + dx, z = H.z + dz, tx = H.x + lx, tz = H.z + lz, pos = [x, S.height(x, z) + up, z], at = [tx, S.height(tx, tz), tz];
  window.__meadow.travelTo(x, z, tx, tz);
  ST.hooks.camera.unshift((dt, camTarget) => { R.camera.position.set(...pos); R.camera.lookAt(...at); camTarget.set(...at); if (PL.hero) PL.hero.root.visible = false; return true; });
}, [+(E.DX ?? 0), +(E.DZ ?? -40), +(E.UP ?? 40), +(E.LX ?? 0), +(E.LZ ?? 260), E.X ?? '', E.Z ?? '']);
await p.waitForTimeout(10000);
await p.screenshot({ path: OUT });
await b.close();
console.log(OUT);
