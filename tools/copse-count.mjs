// Dev tool: how the trees of open country stand (outside the woods, the groves and the home valley): how many, how far
// each is from its nearest, how many stand with three others within 10 m; all trees in the block too, and the slots'
// dropped count. Needs `npm run dev`.   SEED=tqyxwg X=26 Z=-521 N=8 node tools/copse-count.mjs
import { chromium } from 'playwright';
const E = process.env;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 450 } });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#10`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
console.log(JSON.stringify(await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), W = await import(url('/src/world/wilds.js')), SH = await import(url('/src/core/shape.js'));
  const S = 57.6, all = [], open = [], t0 = performance.now();
  for (let i = -o.N; i < o.N; i++) for (let j = -o.N; j < o.N; j++) for (const t of W.growSquare(Math.floor(o.X / S) + i, Math.floor(o.Z / S) + j)) {
    all.push(t);
    const isOpen = SH.woodAt(t.x, t.z) < 0.5 && SH.groveAt(t.x, t.z) < 0.05 && Math.hypot(t.x - SH.HOME.x, t.z - SH.HOME.z) > 260; if (isOpen) open.push(t);
  }
  const ms = performance.now() - t0, near = (a, r) => open.filter((c) => c !== a && Math.hypot(a.x - c.x, a.z - c.z) < r).length;
  const nn = open.map((a) => Math.min(...open.filter((c) => c !== a).map((c) => Math.hypot(a.x - c.x, a.z - c.z)))).sort((a, b) => a - b);
  return { trees: all.length, open: open.length, nearestMedian: +(nn[nn.length >> 1] || 0).toFixed(1), withThree: +(open.filter((a) => near(a, 10) >= 3).length / Math.max(1, open.length) * 100).toFixed(1), growMs: Math.round(ms), stats: window.__meadow.wildStats ? window.__meadow.wildStats() : null };
}, { X: +(E.X || 26), Z: +(E.Z || -521), N: +(E.N || 8) })));
await b.close();
