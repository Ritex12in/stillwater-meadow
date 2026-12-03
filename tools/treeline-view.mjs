// Dev tool: the last trees below the treeline, low and wind-bent (world/wilds.js dressTree): the nearest stand of
// them to home found by growing the squares about, then seen from below at eye height, from the side and from
// downhill. Needs `npm run dev`.
//   SEED=1 node tools/treeline-view.mjs   -> e:/Games/_assets/previews/treeline-<view>.png
import { chromium } from 'playwright';
const E = process.env;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear#' + (E.HOUR || 14));
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
// the bent tree with the most bent trees within 25 m of it, ring by ring of squares out from home
const at = await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const W = await import(url('/src/world/wilds.js')), S = await import(url('/src/core/shape.js')), H = S.HOME, sq = 57.6;
  const cx = Math.floor(H.x / sq), cz = Math.floor(H.z / sq), bent = [];
  for (let r = 0; r <= 60 && bent.length < 400; r++) for (let iz = cz - r; iz <= cz + r; iz++) for (let ix = cx - r; ix <= cx + r; ix++) {
    if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
    for (const t of W.growSquare(ix, iz)) if (t.sy && t.sy < t.s * 0.75 && t.type !== 'blossom') bent.push(t);
  }
  let best = null, bn = -1;
  for (const t of bent) { const n = bent.filter((u) => (u.x - t.x) ** 2 + (u.z - t.z) ** 2 < 625).length; if (n > bn) { bn = n; best = t; } }
  return best && { x: best.x, z: best.z, y: best.y, n: bn, d: Math.round(Math.hypot(best.x - H.x, best.z - H.z)), found: bent.length };
});
console.log(JSON.stringify(at));
if (!at) { await b.close(); process.exit(0); }
await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [ST, R, PL] = await Promise.all(['/src/core/state.js', '/src/core/render.js', '/src/characters/player.js'].map(imp));
  ST.hooks.camera.unshift((dt, camTarget) => { const h = window.__hold; if (!h) return false; R.camera.position.set(...h.pos); R.camera.lookAt(...h.at); camTarget.set(...h.at); if (PL.hero) PL.hero.root.visible = false; return true; });
});
for (const [name, ang] of [['side', 0], ['downhill', null]]) {
  await p.evaluate(async ([t, ang]) => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
    let a = ang;
    if (a === null) { let low = Infinity; for (let k = 0; k < 12; k++) { const q = (k / 12) * Math.PI * 2, h = S.height(t.x + Math.cos(q) * 26, t.z + Math.sin(q) * 26); if (h < low) { low = h; a = q; } } }
    // (the side view looks along x, across the way the trees lean)
    const x = t.x + Math.cos(a) * 16, z = t.z + Math.sin(a) * 16, h = S.height(x, z);
    window.__meadow.travelTo(x, z, t.x, t.z);
    window.__hold = { pos: [x, h + 1.7, z], at: [t.x, t.y + 1.5, t.z] };
  }, [at, ang]);
  await p.waitForTimeout(9000);
  const out = 'e:/Games/_assets/previews/treeline-' + name + '.png';
  await p.screenshot({ path: out });
  console.log(out);
}
await b.close();
