// Dev tool: how many of the wild trees are cherries, and how near each cherry's nearest cherry is (alone or in a stand),
// outside the groves, over a block of squares round a spot. Needs `npm run dev`.   SEED=tqyxwg X=26 Z=-521 N=8 node tools/cherry-count.mjs   (NEARHOME=1: within 260 m of home)
import { chromium } from 'playwright';
const E = process.env;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 450 } });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#10`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
console.log(JSON.stringify(await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), W = await import(url('/src/world/wilds.js')), SH = await import(url('/src/core/shape.js'));
  const S = 57.6, all = [], ch = [];
  const X = o.home ? SH.HOME.x : o.X, Z = o.home ? SH.HOME.z : o.Z, inside = (t) => !o.home || Math.hypot(t.x - X, t.z - Z) < 260;
  for (let i = -o.N; i < o.N; i++) for (let j = -o.N; j < o.N; j++) for (const t of W.growSquare(Math.floor(X / S) + i, Math.floor(Z / S) + j)) { if (!inside(t)) continue; all.push(t); if (t.type === 'blossom' && SH.groveAt(t.x, t.z) < 0.05) ch.push(t); }
  const nn = ch.map((a) => Math.min(...ch.filter((c) => c !== a).map((c) => Math.hypot(a.x - c.x, a.z - c.z))));
  nn.sort((a, b) => a - b);
  return { trees: all.length, cherries: ch.length, share: +(ch.length / all.length * 100).toFixed(2), nearestMedian: +(nn[nn.length >> 1] || 0).toFixed(1), within12: nn.filter((d) => d < 12).length };
}, { X: +(E.X || 26), Z: +(E.Z || -521), N: +(E.N || 8), home: !!E.NEARHOME })));
await b.close();
