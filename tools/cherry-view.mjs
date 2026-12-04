// Dev tool: the wild cherry nearest the meadow shot's spot (tools/meadow-view.mjs: seed tqyxwg, 26, -521), seen from 14 m
// at mid-morning, the boy out of the frame, to judge the cherries against the owner's repainted meadow. Needs `npm run dev`.
//   node tools/cherry-view.mjs                       -> e:/Games/_assets/previews/cherry-<Q>.png
//   Q=low TAG=r1 HOUR=10.1 D=14 A=25 node tools/cherry-view.mjs     (A: the side seen from, degrees round the tree)
import { chromium } from 'playwright';
const E = process.env, Q = E.Q || 'ultra', OUT = `e:/Games/_assets/previews/cherry-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const r = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [W, QM, ST, R, PL, SH] = await Promise.all(['/src/world/wilds.js', '/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js'].map(imp));
  QM.setQuality(o.Q);
  const S = 57.6, cx = 26, cz = -521; let best = null;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) for (const t of W.growSquare(Math.floor(cx / S) + i, Math.floor(cz / S) + j)) if (t.type === 'blossom') { const d = Math.hypot(t.x - cx, t.z - cz); if (!best || d < best.d) best = { x: t.x, z: t.z, d, s: t.s }; }
  if (!best) return null;
  const m = window.__meadow, ax = best.x + o.D * Math.cos(o.A), az = best.z + o.D * Math.sin(o.A), y0 = SH.groundAt(best.x, best.z);
  m.travelTo(ax, az, best.x, best.z);
  ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; R.camera.position.set(ax, SH.groundAt(ax, az) + 2.2, az); R.camera.lookAt(best.x, y0 + 3.2, best.z); return true; });
  return best;
}, { Q, D: +(E.D || 14), A: (+(E.A ?? 25)) * Math.PI / 180 });
await p.waitForTimeout(9000);
await p.screenshot({ path: OUT });
if (E.STATS) console.log(await p.evaluate(async () => (await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/world/cherrypetals.js')))).cherryPetalStats()));
console.log(OUT, JSON.stringify(r));
await b.close();
