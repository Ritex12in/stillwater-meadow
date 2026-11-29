// Dev tool: the path network near home (core/shape.js "Paths"): how many paths and places, in how many
// groups no path joins, the waystones on it, how much of it cannot be walked or is steep, and how long
// the world took to be ready. Needs `npm run dev`.   SEED=1 R=5000 node tools/paths-check.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome' }); const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
const t0 = Date.now();
await p.goto('http://127.0.0.1:8080/?seed=' + (process.env.SEED || 1) + '&weather=clear#12');
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
const ready = (Date.now() - t0) / 1000;
console.log(await p.evaluate(async (R) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)); const S = await import(url('/src/core/shape.js'));
  const H = S.HOME, segs = new Map(), hb = S.harboursNear(H.x, H.z, R * 0.8), T = performance.now(); // (the harbours worked out first, as the game does a little each frame: their paths join)
  for (let x = H.x - R; x <= H.x + R; x += 400) for (let z = H.z - R; z <= H.z + R; z += 400) for (const s of S.trailsNear(x, z, 300)) if (!s.inner) segs.set(s.id, s);
  const built = ((performance.now() - T) / 1000).toFixed(1);
  const ws = S.sitesNear(H.x, H.z, R * 0.8, 'waystone'), ids = new Set(); for (const s of segs.values()) { ids.add(s.a.id); ids.add(s.b.id); }
  const par = {}, f = (a) => (par[a] === undefined ? (par[a] = a) : par[a] === a ? a : (par[a] = f(par[a]))); for (const s of segs.values()) par[f(s.a.id)] = f(s.b.id);
  const groups = new Set([...ids].map(f));
  let len = 0, wet = 0, steep = 0, worst = 0; const T2 = performance.now();
  for (const s of segs.values()) for (let d = 0; d + 5 <= s.len; d += 5) { const q = S.trailPoint(s, d / s.len), q2 = S.trailPoint(s, (d + 5) / s.len); len += 5; if (!S.walkable(q.x, q.z)) { wet++; continue; } const g = Math.abs(S.height(q2.x, q2.z) - S.height(q.x, q.z)) / 5; if (!S.riverNear(q.x, q.z)) { worst = Math.max(worst, g); if (g > 0.45) steep++; } }
  let look = performance.now(), n = 0; for (let i = 0; i < 200000; i++) { n += S.trailAt(H.x + (i % 500) * 3, H.z + Math.floor(i / 500) * 3); } look = ((performance.now() - look) / 200).toFixed(2);
  const hbOn = hb.filter((h) => ids.has(h.id)).length;
  return `harbours within ${R * 0.8 / 1000} km: ${hb.length}, on paths: ${hbOn}; within ${R / 1000} km of home: ${segs.size} paths, ${ids.size} places on them, in ${groups.size} group(s); ${(len / 1000).toFixed(1)} km of path, ${wet * 5} m not walkable, ${steep * 5} m steeper than 0.45 (steepest ${worst.toFixed(2)}); waystones within ${R * 0.8 / 1000} km: ${ws.length}, on paths: ${ws.filter((w) => ids.has(w.id)).length}; worked out in ${built} s; trailAt ${look} µs a look`;
}, +(process.env.R || 5000)), `· ready in ${ready.toFixed(1)} s`);
await b.close();
