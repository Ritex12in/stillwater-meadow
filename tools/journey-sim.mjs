// Dev tool: a journey (features/journey.js) ridden by ticks, not in real time, and measured: the gear (skates or board)
// and why (the speed your pushing could hold ahead), the stairs hopped and how many steps at a hop, the moments of your
// own, the tricks, and the camera: the largest jump it makes in a frame beyond your own move (it should never cut).
// Needs `npm run dev`.
//   SEED=1 N=2 [BACK=1] node tools/journey-sim.mjs
import { chromium } from 'playwright';
const E = process.env, N = +(E.N || 2);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#${E.HOUR || 16}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
const r = await p.evaluate(async ([N, BACK, DT]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), R = await import(url('/src/core/render.js')), m = window.__meadow;
  const s = S.sitesNear(m.player.x, m.player.z, 7000, 'waystone').sort((a, c) => Math.hypot(a.x - m.player.x, a.z - m.player.z) - Math.hypot(c.x - m.player.x, c.z - m.player.z))[N];
  let to;
  if (BACK) { m.travelTo(s.x, s.z + 4); to = m.waypoints.points.find((q) => q.kind === 'home'); }
  else to = { id: s.id, kind: 'waystone', name: 'W', x: s.x, z: s.z, ax: s.x, az: s.z + 2.6 };
  m.journey.start(to);
  for (let i = 0; i < 400 && !m.journey.view.on; i++) m.tick(1 / 30);
  const cam = R.camera, dt = 1 / (+DT || 30), log = [], gears = [], moments = {}, hops = [];
  let pyJump = { d: 0 }; const bigBy = {}; let accMax = { a: 0 }, flat = 0, flatN = 0, c1 = null, c2 = null, shake = 0, hopN = 0, big = 0, t = 0, jump = 0, jumpAt = null, pc = null, pp = null, gear = null, gearAt = 0, hop = false, boardT = 0, skateT = 0;
  let after = 0; while ((m.journey.view.on || (after += dt) < 2) && t < 900) {
    m.tick(dt); t += dt;
    const v = Object.assign({}, m.journey.view, m.journey.view.on ? {} : { shot: "handover" }), c = cam.position.clone(), q = { x: m.player.x, y: m.player.y, z: m.player.z };
    if (pc && t > 0.2) { const d = Math.hypot(c.x - pc.x - (q.x - pp.x), c.y - pc.y - (q.y - pp.y), c.z - pc.z - (q.z - pp.z)); if (d > 0.5) { big++; bigBy[v.shot] = (bigBy[v.shot] || 0) + 1; if (big % 100 === 1) log.push({ t: +t.toFixed(1), d: +d.toFixed(2), shot: v.shot, lag: v.lag, az: v.az, rd: v.d, v: v.v, dy: +(c.y - pc.y).toFixed(2), py: +(q.y - pp.y).toFixed(2) }); } if (d > jump) { jump = d; jumpAt = { t: +t.toFixed(1), s: v.s, shot: v.shot, gear: v.gear, moment: v.moment }; } }
    if (c2 !== null && v.on) {
      const ax = c.x - 2 * c1.x + c2.x, ay = c.y - 2 * c1.y + c2.y, az = c.z - 2 * c1.z + c2.z, acc = Math.hypot(ax, ay, az);
      if (acc > accMax.a) accMax = { a: +acc.toFixed(3), t: +t.toFixed(1), s: v.s, shot: v.shot };
      if (v.hop) { shake += Math.abs(ay); hopN++; } else { flat += Math.abs(ay); flatN++; }
    }
    c2 = c1; c1 = c;
    if (pp && t > 0.2 && Math.abs(q.y - pp.y) > pyJump.d) pyJump = { d: +Math.abs(q.y - pp.y).toFixed(2), t: +t.toFixed(1), s: v.s, gear: v.gear, hop: v.hop, trick: v.trick, moment: v.moment, cy: +(c.y - pc.y).toFixed(2) };
    pc = c; pp = q;
    if (v.gear !== gear) { gears.push({ t: +t.toFixed(1), s: v.s, gear: v.gear, v: v.v, hold: v.hold, surface: v.surface }); gear = v.gear; }
    if (v.gear === 'board') boardT += dt; else skateT += dt;
    if (v.moment && !moments[v.moment + ':' + Math.round(t / 4)]) moments[v.moment + ':' + Math.round(t / 4)] = { t: +t.toFixed(1), s: v.s };
    if (v.hop && !hop) hops.push(v.s); hop = v.hop;
  }
  return { t: +t.toFixed(1), len: m.journey.view.len, last: m.journey.view.last, jump: +jump.toFixed(3), jumpAt, pyJump, accMax, stairShake: +(shake / Math.max(1, hopN) * 1000).toFixed(1), otherShake: +(flat / Math.max(1, flatN) * 1000).toFixed(1), big, bigBy, end: { s: m.journey.view.s, v: m.journey.view.v, moment: m.journey.view.moment, hop: m.journey.view.hop }, gears, boardT: +boardT.toFixed(1), skateT: +skateT.toFixed(1), moments: Object.entries(moments).map(([k, o]) => k.split(':')[0] + '@' + o.s), hops: hops.length, tricks: m.journey.view.tricks, shots: m.journey.view.shots };
}, [N, !!E.BACK, E.DT]);
console.log(JSON.stringify(r, null, 1));
await b.close();
