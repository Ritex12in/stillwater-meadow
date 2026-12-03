// Dev tool: how the trails lie on the land, within R metres of a spot (X, Z; home if not given): every trail point where
// the ground is water with no deck or stone to stand on, and where the ground is too steep to walk (over MAX_SLOPE) or
// steeper than a path should be across it (the land not shaped to it), grouped into stretches, worst first; and
// pictures of the worst. Needs `npm run dev`.
//   X=-990 Z=2506 R=3000 SHOTS=4 node tools/trail-survey.mjs   -> e:/Games/_assets/previews/survey-<n>.png
import { chromium } from 'playwright';
const E = process.env;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#13`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const res = await p.evaluate(async ([X, Z, R]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), m = window.__meadow;
  const cx = X === '' ? m.player.x : +X, cz = Z === '' ? m.player.z : +Z, seen = new Set(), runs = [];
  for (let gz = cz - R; gz <= cz + R; gz += 600) for (let gx = cx - R; gx <= cx + R; gx += 600) for (const t of S.trailsNear(gx, gz, 400)) if (!seen.has(t.id)) { seen.add(t.id); runs.push(t); }
  const bad = [];
  let pts = 0, wet = 0, steep = 0, side = 0;
  for (const t of runs) {
    let cur = null;
    for (let i = 1; i < t.px.length - 1; i++) {
      const x = t.px[i], z = t.pz[i];
      if (Math.hypot(x - cx, z - cz) > R) { cur = null; continue; }
      pts++;
      const g = S.groundAt(x, z), h = S.heightAt(x, z), dx = t.px[i + 1] - t.px[i - 1], dz = t.pz[i + 1] - t.pz[i - 1], l = Math.hypot(dx, dz) || 1;
      const along = Math.abs(S.heightAt(x + dx / l * 2, z + dz / l * 2) - S.heightAt(x - dx / l * 2, z - dz / l * 2)) / 4;
      const across = Math.abs(S.heightAt(x - dz / l * 2, z + dx / l * 2) - S.heightAt(x + dz / l * 2, z - dx / l * 2)) / 4;
      let why = null;
      if (h <= 0.22 && g - h < 0.15) { why = 'water'; wet++; }
      else if (along > 0.6) { why = 'steep'; steep++; }
      else if (across > 0.7) { why = 'sideways'; side++; }
      if (!why) { cur = null; continue; }
      if (cur && cur.why === why && cur.t === t.id && cur.i1 === i - 1) { cur.i1 = i; cur.n++; }
      else { cur = { t: t.id, why, i0: i, i1: i, n: 1, x: Math.round(x), z: Math.round(z), y: +h.toFixed(1), along: +along.toFixed(2), across: +across.toFixed(2), inner: !!t.inner, lake: +S.lakeT(x, z).toFixed(2), sea: +S.seaAt(x, z).toFixed(2), river: !!(S.riverNear(x, z) && S.riverNear(x, z).d < S.riverNear(x, z).w) }; bad.push(cur); }
    }
  }
  bad.sort((a, c) => c.n - a.n);
  return { trails: runs.length, fell: runs.filter((t) => t.fell).map((t) => t.id), pts, wet, steep, side, worst: bad.slice(0, 14) };
}, [E.X || '', E.Z || '', +(E.R || 3000)]);
console.log(JSON.stringify({ trails: res.trails, fell: res.fell, points: res.pts, water: res.wet, steep: res.steep, sideways: res.side }));
for (const w of res.worst) console.log(JSON.stringify(w));
await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [ST, R] = await Promise.all(['/src/core/state.js', '/src/core/render.js'].map(imp));
  ST.hooks.camera.unshift((dt, ct) => { const h = window.__hold; if (!h) return false; R.camera.position.set(...h.pos); R.camera.lookAt(...h.at); ct.set(...h.at); return true; });
});
const want = E.WHY ? res.worst.filter((w) => w.why === E.WHY) : res.worst;
for (let i = 0; i < Math.min(+(E.SHOTS || 3), want.length); i++) {
  const w = want[i];
  await p.evaluate(async (w) => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
    const q = S.landNear(w.x + 14, w.z + 14);
    window.__meadow.travelTo(q.x, q.z, w.x, w.z);
    const cx = w.x + 22, cz = w.z + 22, y = Math.max(S.height(w.x, w.z), 0);
    window.__hold = { pos: [cx, Math.max(S.height(cx, cz), y) + 12, cz], at: [w.x, y, w.z] };
  }, w);
  await p.waitForTimeout(7000);
  const out = `e:/Games/_assets/previews/survey-${i}-${w.why}.png`;
  await p.screenshot({ path: out });
  console.log(out);
}
await b.close();
