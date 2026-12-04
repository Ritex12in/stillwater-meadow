// Dev tool: the footbridges nearest home (core/shape.js bridgesOf, world/crossings.js), each seen from the side at the
// height of the bank, and how far each end of its deck is above the ground there (a gap is a floating end, below zero a
// buried one). Needs `npm run dev`.
//   SEED=1 N=4 node tools/bridge-view.mjs   -> e:/Games/_assets/previews/bridge-<n>.png
import { chromium } from 'playwright';
const E = process.env, N = +(E.N || 4);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#14`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const list = await p.evaluate(async (N) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), m = window.__meadow, all = [];
  for (const r of S.riversNear(m.player.x, m.player.z, 5000)) for (const bb of S.bridgesOf(r)) all.push(bb);
  all.sort((a, c) => Math.hypot(a.x - m.player.x, a.z - m.player.z) - Math.hypot(c.x - m.player.x, c.z - m.player.z));
  return all.slice(0, N).map((bb) => {
    const ends = [-1, 1].map((e) => { const x = bb.x + bb.ux * bb.half * e, z = bb.z + bb.uz * bb.half * e; return +(S.deckY(bb, e * bb.half) - S.height(x, z)).toFixed(2); });
    return { x: bb.x, z: bb.z, ux: bb.ux, uz: bb.uz, half: +bb.half.toFixed(1), ends };
  });
}, N);
await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [ST, R] = await Promise.all(['/src/core/state.js', '/src/core/render.js'].map(imp));
  ST.hooks.camera.unshift((dt, ct) => { const h = window.__hold; if (!h) return false; R.camera.position.set(...h.pos); R.camera.lookAt(...h.at); ct.set(...h.at); return true; });
});
for (let i = 0; i < list.length; i++) {
  const bb = list[i];
  await p.evaluate(async (bb) => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
    const sx = -bb.uz, sz = bb.ux, cx = bb.x + sx * (bb.half + 9), cz = bb.z + sz * (bb.half + 9), y = S.height(bb.x, bb.z);
    window.__meadow.travelTo(bb.x + bb.ux * (bb.half + 6), bb.z + bb.uz * (bb.half + 6));
    window.__hold = { pos: [cx, Math.max(S.height(cx, cz), y) + 2.2, cz], at: [bb.x, y + 0.6, bb.z] };
  }, bb);
  await p.waitForTimeout(7000);
  const out = `e:/Games/_assets/previews/bridge-${i}.png`;
  await p.screenshot({ path: out });
  console.log(out, JSON.stringify(bb));
}
await b.close();
