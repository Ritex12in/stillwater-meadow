// Dev tool: journeys' ways (core/shape.js journeyWay) from home to the waystones about it: how long each is against the
// straight line, how long it took to find, how much of it is not walkable, and how much is off the trails (a lake's path counts as one). Needs `npm run dev`.
//   SEED=1 N=8 [FROM=heart] node tools/journey-route.mjs   (FROM=heart: from the nearest heart's view instead of home)
import { chromium } from 'playwright';
const E = process.env;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#12`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
console.log(await p.evaluate(async ([N, FROM]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), m = window.__meadow, rows = [];
  if (FROM === 'heart') { const h = S.sitesNear(m.player.x, m.player.z, 6000, 'heart')[0]; if (h) { const L = S.heartLayout(h); m.player.x = L.view.x; m.player.z = L.view.z; rows.push('from the heart ' + h.id + ' at its view'); } }
  const stones = S.sitesNear(m.player.x, m.player.z, 7000, 'waystone').sort((a, c) => Math.hypot(a.x - m.player.x, a.z - m.player.z) - Math.hypot(c.x - m.player.x, c.z - m.player.z)).slice(0, N);
  for (const s of stones) {
    const t0 = performance.now(), it = S.journeyWay(m.player.x, m.player.z, { id: s.id, kind: 'waystone', x: s.x, z: s.z, ax: s.x, az: s.z + 2.6 });
    let r, steps = 0, worst = 0;
    for (;;) { const a = performance.now(); r = it.next(); worst = Math.max(worst, performance.now() - a); steps++; if (r.done) break; }
    const w = r.value;
    if (!w) { rows.push(`${s.id} straight ${Math.round(Math.hypot(s.x - m.player.x, s.z - m.player.z))} m: no way`); continue; }
    const bad = w.pts.filter(([x, z]) => !S.walkable(x, z)).length, off = w.pts.filter(([x, z]) => S.trailAt(x, z) < 0.15 && S.pathAmt(x, z) < 0.15).length;
    rows.push(`${s.id} straight ${Math.round(Math.hypot(s.x - m.player.x, s.z - m.player.z))} m, way ${Math.round(w.len)} m, ${w.passes.length} places, not walkable ${bad}/${w.pts.length}, off the trails ${off}, ${Math.round(performance.now() - t0)} ms in ${steps} steps (longest ${Math.round(worst)} ms)`);
  }
  return rows.join('\n');
}, [+(E.N || 8), E.FROM || '']));
await b.close();
