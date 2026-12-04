// Dev tool: the fallen log nearest a spot (default the meadow shot's: seed tqyxwg, 26, -521), with the copse it lies by,
// its bushes and stones, seen from D m (default 10) at mid-morning, the boy out of the frame. Needs `npm run dev`.
//   node tools/copse-view.mjs        -> e:/Games/_assets/previews/copse-<Q>[-TAG].png
//   Q=low TAG=a D=10 A=30 SEED=1 X=900 Z=700 node tools/copse-view.mjs     (A: the side seen from, degrees; SIDE=1 or -1: square to the log, one side or the other)
import { chromium } from 'playwright';
const E = process.env, Q = E.Q || 'ultra', OUT = `e:/Games/_assets/previews/copse-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const r = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, R, PL, SH] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js'].map(imp));
  QM.setQuality(o.Q);
  const m = window.__meadow, S = 57.6; let best = null;
  for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) for (const l of m.wilds.logs(Math.floor(o.X / S) + i, Math.floor(o.Z / S) + j)) { const d = Math.hypot(l.x - o.X, l.z - o.Z); if (!best || d < best.d) best = { x: l.x, z: l.z, d, len: l.len, ry: l.ry }; }
  if (!best) return null;
  const A = o.side ? Math.atan2(Math.cos(best.ry), Math.sin(best.ry)) + (o.side < 0 ? Math.PI : 0) : o.A, ax = best.x + o.D * Math.cos(A), az = best.z + o.D * Math.sin(A), y0 = SH.groundAt(best.x, best.z);
  m.travelTo(ax, az, best.x, best.z);
  ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; R.camera.position.set(ax, SH.groundAt(ax, az) + o.up, az); R.camera.lookAt(best.x, y0 + 0.8, best.z); return true; });
  return best;
}, { Q, D: +(E.D || 10), A: (+(E.A ?? 30)) * Math.PI / 180, X: +(E.X ?? 26), Z: +(E.Z ?? -521), side: +(E.SIDE || 0), up: +(E.UP || 1.7) });
await p.waitForTimeout(9000);
await p.screenshot({ path: OUT });
console.log(OUT, JSON.stringify(r), JSON.stringify(await p.evaluate(() => window.__meadow.wilds.stats())));
await b.close();
