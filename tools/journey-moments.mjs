// Dev tool: a journey (features/journey.js) ridden in real time on the graphics card, and a picture taken as each kind of
// moment comes: a hop up or down the stairs, the board coming or going, a moment of your own (a think is asked for at
// the start, and the others as they come), a trick. Needs `npm run dev`.
//   SEED=1 N=2 [BACK=1] [MAX=40] node tools/journey-moments.mjs   -> e:/Games/_assets/previews/jm-<kind>-<n>.png
import { chromium } from 'playwright';
const E = process.env, N = +(E.N || 2), MAX = +(E.MAX || 40), DIR = 'e:/Games/_assets/previews/';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#${E.HOUR || 16}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: '#travel, .panel, #toast { display: none !important; }' });
await p.evaluate(async ([N, BACK]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), m = window.__meadow;
  const s = S.sitesNear(m.player.x, m.player.z, 7000, 'waystone').sort((a, c) => Math.hypot(a.x - m.player.x, a.z - m.player.z) - Math.hypot(c.x - m.player.x, c.z - m.player.z))[N];
  if (BACK) { m.travelTo(s.x, s.z + 4); m.journey.start(m.waypoints.points.find((q) => q.kind === 'home')); }
  else m.journey.start({ id: s.id, kind: 'waystone', name: 'W', x: s.x, z: s.z, ax: s.x, az: s.z + 2.6 });
}, [N, !!E.BACK]);
await p.waitForFunction(() => window.__meadow.journey.view.on, null, { timeout: 30000 });
await p.waitForTimeout(3000);
await p.evaluate(() => window.__meadow.journey.moment('think'));
const seen = {}, shots = [];
let was = {};
for (let i = 0; i < 4000 && shots.length < MAX; i++) {
  const v = await p.evaluate(() => window.__meadow.journey.view);
  if (!v.on) break;
  const ev = [];
  if (v.hop && !was.hop) ev.push(['hop', 250]);
  if (was.gear && v.gear !== was.gear) ev.push(['to-' + v.gear, 230]);
  if (v.moment && v.moment !== was.moment) ev.push([v.moment, v.moment === 'wobble' ? 300 : 1900]);
  if (v.trick && v.trick !== was.trick && v.trick !== 'wave') ev.push([v.trick, 380]);
  for (const [kind, wait] of ev) {
    seen[kind] = (seen[kind] || 0) + 1;
    if (seen[kind] > 3) continue;
    await p.waitForTimeout(wait);
    const out = `${DIR}jm-${kind}-${seen[kind]}.png`;
    await p.screenshot({ path: out });
    const w = await p.evaluate(() => window.__meadow.journey.view);
    shots.push(out); console.log(kind, JSON.stringify({ s: w.s, v: w.v, gear: w.gear, shot: w.shot, hop: w.hop, moment: w.moment }), out);
  }
  was = v;
  await p.waitForTimeout(60);
}
console.log('seen', JSON.stringify(seen));
await b.close();
