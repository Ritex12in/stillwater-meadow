// Dev tool: the kinds of tree grown from code since (world/newtrees.js GROWN) where they grow in the world
// (world/wilds.js newKindOf): for each, the nearest one to home found by growing the squares about
// (wilds.js growSquare), then gone to and seen from 18 m at eye height. Also how long the world took to be
// ready, and how many of each stand within 1.5 km of home. Needs `npm run dev`.
//   SEED=1 node tools/newtrees-world.mjs   -> e:/Games/_assets/previews/newtrees-world-<family>.png
//   FAMS=acacia,deadtree R=6000
//   FROM=lone FAMS=oak | FROM=bank FAMS=willow   (only trees added where the land calls for them: world/wilds.js)
import { chromium } from 'playwright';
const E = process.env, fams = (E.FAMS || 'oak,japanesemaple,cloudpine,baobab,acacia,wisteria,bamboo,deadtree').split(',');
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
const t0 = Date.now();
await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear#' + (E.HOUR || 14));
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's');
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
// the nearest of each family, ring by ring of squares out from home
const found = await p.evaluate(async ([fams, R, from]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const W = await import(url('/src/world/wilds.js')), S = await import(url('/src/core/shape.js')), H = S.HOME, sq = 57.6;
  const best = {}, near = {}, cx = Math.floor(H.x / sq), cz = Math.floor(H.z / sq), N = Math.ceil(R / sq);
  for (let r = 0; r <= N && (Object.keys(best).length < fams.length || r * sq < 1500); r++) for (let iz = cz - r; iz <= cz + r; iz++) for (let ix = cx - r; ix <= cx + r; ix++) {
    if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
    for (const t of W.growSquare(ix, iz)) {
      if (!fams.includes(t.family) || (from && t.from !== from)) continue;
      const d = Math.hypot(t.x - H.x, t.z - H.z);
      if (d < 1500) near[t.family] = (near[t.family] || 0) + 1;
      if (!best[t.family]) best[t.family] = { x: t.x, z: t.z, d: Math.round(d) };
    }
  }
  return { best, near };
}, [fams, +(E.R || 8000), E.FROM || '']);
console.log('within 1.5 km of home:', JSON.stringify(found.near));
const hold = (pos, at) => p.evaluate(async ([pos, at]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [ST, R, PL] = await Promise.all(['/src/core/state.js', '/src/core/render.js', '/src/characters/player.js'].map(imp));
  window.__hold = { pos, at };
  if (!window.__held) { window.__held = true; ST.hooks.camera.unshift((dt, camTarget) => { const h = window.__hold; R.camera.position.set(...h.pos); R.camera.lookAt(...h.at); camTarget.set(...h.at); if (PL.hero) PL.hero.root.visible = false; return true; }); }
}, [pos, at]);
for (const f of fams) {
  const t = found.best[f]; if (!t) { console.log(f, 'none within', E.R || 8000, 'm'); continue; }
  const v = await p.evaluate(async (t) => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
    // (from 18 m off, on the side the ground is lowest toward, so the tree stands against the sky)
    let bx = 0, bz = 0, low = Infinity;
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, x = t.x + Math.cos(a) * 18, z = t.z + Math.sin(a) * 18, h = S.height(x, z); if (S.walkable(x, z) && h < low) { low = h; bx = x; bz = z; } }
    if (low === Infinity) { bx = t.x + 18; bz = t.z; low = S.height(bx, bz); }
    window.__meadow.travelTo(bx + (bx - t.x) * 0.3, bz + (bz - t.z) * 0.3, t.x, t.z);
    return { pos: [bx, low + 1.7, bz], at: [t.x, S.height(t.x, t.z) + 3.5, t.z] };
  }, t);
  await hold(v.pos, v.at);
  await p.waitForTimeout(9000);
  const out = 'e:/Games/_assets/previews/newtrees-world-' + (E.FROM ? E.FROM + '-' : '') + f + '.png';
  await p.screenshot({ path: out });
  console.log(f, t.d + ' m from home', out);
}
await b.close();
