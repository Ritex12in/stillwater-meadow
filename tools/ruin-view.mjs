// Dev tool: the ruins' models side by side (needs `npm run dev`): the plains' two arches and two colonnades and the
// desert's sandstone arch and colonnade (world/buildings.js, as world/landmarks.js makes them), stood in a row on the
// meadow shot's spot (seed tqyxwg, 26, -521) and seen from D m (default 34), the boy out of the frame. ONE=k: that one
// alone, from D m (default 13).
//   node tools/ruin-view.mjs                -> e:/Games/_assets/previews/ruins-<Q>[-TAG].png
//   ONE=0 D=12 TAG=arch node tools/ruin-view.mjs
import { chromium } from 'playwright';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const Q = E.Q || 'ultra', OUT = `e:/Games/_assets/previews/ruins-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const r = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, R, PL, SH, B] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js', '/src/world/buildings.js'].map(imp));
  QM.setQuality(o.Q);
  window.__meadow.travelTo(o.X, o.Z, o.X, o.Z - 30);
  await new Promise((res) => setTimeout(res, 3000));
  const makes = [() => B.ruinArch(0), () => B.ruinArch(1), () => B.colonnade(0), () => B.colonnade(1), () => B.ruinArch(2, true), () => B.colonnade(2, true)];
  const names = ['arch 1', 'arch 2', 'colonnade 1', 'colonnade 2', 'sandstone arch', 'sandstone colonnade'];
  const pick = o.ONE >= 0 ? [o.ONE] : makes.map((_, i) => i);
  const cx = o.X, cz = o.Z - 40, out = [];
  pick.forEach((i, j) => {
    const m = makes[i](), x = cx + (j - (pick.length - 1) / 2) * 22;
    m.group.position.set(x, SH.groundAt(x, cz), cz); R.scene.add(m.group); out.push({ name: names[i], radius: +m.radius.toFixed(1), height: +m.height.toFixed(1) });
  });
  const D = o.D || (pick.length > 1 ? 70 : 13);
  ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; const ex = cx + D * 0.25, ez = cz + D; R.camera.position.set(ex, SH.groundAt(ex, ez) + 3 + D * 0.08, ez); R.camera.lookAt(cx, SH.groundAt(cx, cz) + 3, cz); return true; });
  return out;
}, { Q, X: num('X', 26), Z: num('Z', -521), D: num('D', 0), ONE: num('ONE', -1) });
await p.waitForTimeout(5000);
await p.screenshot({ path: OUT });
console.log(OUT, JSON.stringify(r));
await b.close();
