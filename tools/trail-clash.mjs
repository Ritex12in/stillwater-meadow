// Dev tool: places whose own ground a trail runs across (core/shape.js trailAt), for every kind of site within R metres
// of home: the share of a ring round each (at 0.5 and 1 times its own radius) that is trail, and pictures of the worst.
// Needs `npm run dev`.   SEED=1 R=3000 SHOTS=4 [KINDS=ruin,pagoda] node tools/trail-clash.mjs
import { chromium } from 'playwright';
const E = process.env;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#14`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const res = await p.evaluate(async ([R, KINDS]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), m = window.__meadow, rows = [];
  for (const s of S.sitesNear(m.player.x, m.player.z, R)) {
    const r = s.kind === 'waystone' ? 1.2 : s.kind === 'heart' ? 0 : Math.max(2, (s.out || 8) * 0.6);
    if (!r) continue;
    let on = 0, n = 0;
    for (const k of [0.5, 1]) for (let a = 0; a < 6.28; a += 0.35) { n++; if (S.trailAt(s.x + Math.cos(a) * r * k, s.z + Math.sin(a) * r * k) > 0.35) on++; }
    const mid = S.trailAt(s.x, s.z);
    rows.push({ id: s.id, kind: s.kind, x: s.x, z: s.z, r: +r.toFixed(1), share: +(on / n).toFixed(2), mid: +mid.toFixed(2) });
  }
  rows.sort((a, c) => c.share + c.mid - a.share - a.mid);
  const byKind = {};
  for (const q of rows) { const k = byKind[q.kind] || (byKind[q.kind] = { n: 0, onTrail: 0 }); k.n++; if (q.mid > 0.35 || q.share > 0.2) k.onTrail++; }
  const kinds = (KINDS || '').split(',').filter(Boolean);
  return { byKind, worst: (kinds.length ? rows.filter((q) => kinds.includes(q.kind)) : rows).slice(0, 10) };
}, [+(E.R || 3000), E.KINDS || '']);
console.log(JSON.stringify(res.byKind));
for (const q of res.worst) console.log(JSON.stringify(q));
await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [ST, R] = await Promise.all(['/src/core/state.js', '/src/core/render.js'].map(imp));
  ST.hooks.camera.unshift((dt, ct) => { const h = window.__hold; if (!h) return false; R.camera.position.set(...h.pos); R.camera.lookAt(...h.at); ct.set(...h.at); return true; });
});
for (let i = 0; i < Math.min(+(E.SHOTS || 4), res.worst.length); i++) {
  const q = res.worst[i];
  await p.evaluate(async (q) => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
    const d = q.r * 2 + 10, cx = q.x + d * 0.7, cz = q.z + d * 0.7, y = S.height(q.x, q.z);
    window.__meadow.travelTo(q.x + q.r + 4, q.z);
    window.__hold = { pos: [cx, Math.max(S.height(cx, cz), y) + d * 0.5, cz], at: [q.x, y, q.z] };
  }, q);
  await p.waitForTimeout(7000);
  const out = `e:/Games/_assets/previews/clash-${i}-${q.kind}.png`;
  await p.screenshot({ path: out });
  console.log(out);
}
await b.close();
