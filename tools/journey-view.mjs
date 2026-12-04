// Dev tool: a journey (features/journey.js) ridden for real on the graphics card: from home to the Nth waystone about
// it, a picture every EVERY seconds, and as it goes how far, how fast, which shot, which trick, the frame rate, and
// whether the land kept up (ground tiles still to build, trees with no slot). Needs `npm run dev`.
//   SEED=1 N=2 EVERY=4 HOUR=17.8 [BACK=1] node tools/journey-view.mjs   -> e:/Games/_assets/previews/journey-<n>.png   (BACK: from that waystone home)
import { chromium } from 'playwright';
const E = process.env, EVERY = +(E.EVERY || 4), N = +(E.N || 2), SHOTS = +(E.SHOTS || 12);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 200)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#${E.HOUR || 16}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: '#travel, .panel { display: none !important; }' });
const to = await p.evaluate(async ([N, BACK]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), m = window.__meadow;
  const s = S.sitesNear(m.player.x, m.player.z, 7000, 'waystone').sort((a, c) => Math.hypot(a.x - m.player.x, a.z - m.player.z) - Math.hypot(c.x - m.player.x, c.z - m.player.z))[N];
  if (BACK) { m.travelTo(s.x, s.z + 4); const home = m.waypoints.points.find((q) => q.kind === 'home'); m.journey.start(home); return home; } // (BACK=1: from that waystone home)
  const pt = { id: s.id, kind: 'waystone', name: 'Waystone ' + s.id, x: s.x, z: s.z, ax: s.x, az: s.z + 2.6 };
  m.journey.start(pt);
  return pt;
}, [N, !!E.BACK]);
console.log('to', to.id);
await p.waitForFunction(() => window.__meadow.journey.view.on || window.__meadow.journey.view.last, null, { timeout: 30000 });
let frames = 0;
await p.evaluate(() => { window.__fr = 0; const f = () => { window.__fr++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
for (let k = 0; k < SHOTS; k++) {
  const f0 = await p.evaluate(() => window.__fr), t0 = Date.now();
  await p.waitForTimeout(EVERY * 1000);
  const r = await p.evaluate(() => { const m = window.__meadow, d = m.report ? null : null; return { v: m.journey.view, fr: window.__fr, st: m.wilds.stats(), g: m.ground ? m.ground.stats && m.ground.stats() : null }; });
  const fps = ((r.fr - f0) / ((Date.now() - t0) / 1000)).toFixed(0);
  const out = `e:/Games/_assets/previews/journey-${k}.png`;
  await p.screenshot({ path: out });
  console.log(k, JSON.stringify({ s: r.v.s, len: r.v.len, v: r.v.v, gear: r.v.gear, moment: r.v.moment, hop: r.v.hop, shot: r.v.shot, trick: r.v.trick, tricks: r.v.tricks, waved: r.v.waved, fps, dropped: r.st.dropped, ground: r.g }), out);
  if (!r.v.on) { console.log('ended', JSON.stringify(r.v.last)); break; }
}
await b.close();
