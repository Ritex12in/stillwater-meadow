// Dev tool: the ground's own pictures where they show (world/terrain.js; world/sandtex.js): for each kind of country,
// the trail point nearest home in it, seen from a few metres behind and above, looking along the trail. Needs `npm run dev`.
//   SEED=1 KINDS=desert,swamp,rocky,heath,cold,enchanted,beach node tools/ground-view.mjs   -> e:/Games/_assets/previews/ground-<kind>.png
import { chromium } from 'playwright';
const E = process.env, kinds = (E.KINDS || 'desert,swamp,rocky,heath,beach').split(',');
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 640 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#${E.HOUR || 13}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [ST, R] = await Promise.all(['/src/core/state.js', '/src/core/render.js'].map(imp));
  ST.hooks.camera.unshift((dt, ct) => { const h = window.__hold; if (!h) return false; R.camera.position.set(...h.pos); R.camera.lookAt(...h.at); ct.set(...h.at); return true; });
});
for (const kind of kinds) {
  const at = await p.evaluate(async (kind) => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
    const S = await import(url('/src/core/shape.js')), m = window.__meadow;
    const test = (x, z) => {
      const h = S.height(x, z), B = m.biomes(x, z), dry = S.dryOf(S.moistAt(x, z)), cold = S.coldAt(x, z, h);
      if (kind === 'desert') return B.desert > 0.7 && h < 40;
      if (kind === 'swamp') return B.swamp > 0.8;
      if (kind === 'enchanted') return B.enchanted > 0.6;
      if (kind === 'heath') return dry > 0.7 && B.desert < 0.1;
      if (kind === 'cold') return cold > 0.45 && cold < 0.6;
      if (kind === 'rocky') return S.slopeAt(x, z) > 0.45 && h > 40;
      if (kind === 'beach') return S.seaAt(x, z) > 0 && h > 0.5 && h < 3 && cold < 0.25;
      return false;
    };
    if (kind === 'beach') {
      for (let r = 200; r < 9000; r += 200) for (let a = 0; a < 6.28; a += 0.2) { const x = m.player.x + Math.cos(a) * r, z = m.player.z + Math.sin(a) * r; if (test(x, z) && S.walkable(x, z)) return { x, z, nx: x + 10, nz: z }; }
      return null;
    }
    for (let r = 300; r < 9000; r += 250) for (let a = 0; a < 6.28; a += 0.25) {
      const x = m.player.x + Math.cos(a) * r, z = m.player.z + Math.sin(a) * r;
      if (!test(x, z)) continue;
      for (const t of S.trailsNear(x, z, 150)) { if (t.inner) continue; for (let i = 6; i < t.px.length - 6; i += 3) if (test(t.px[i], t.pz[i]) && S.walkable(t.px[i], t.pz[i])) return { x: t.px[i], z: t.pz[i], nx: t.px[i + 5], nz: t.pz[i + 5] }; }
    }
    return null;
  }, kind);
  if (!at) { console.log(kind, 'none found'); continue; }
  await p.evaluate(async (at) => {
    const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
    window.__meadow.travelTo(at.x, at.z, at.nx, at.nz);
    const dx = at.nx - at.x, dz = at.nz - at.z, l = Math.hypot(dx, dz) || 1, cx = at.x - dx / l * 6, cz = at.z - dz / l * 6, tx = at.x + dx / l * 14, tz = at.z + dz / l * 14;
    window.__hold = { pos: [cx, S.height(cx, cz) + 3.2, cz], at: [tx, S.height(tx, tz), tz] };
  }, at);
  await p.waitForTimeout(8000);
  const out = `e:/Games/_assets/previews/ground-${kind}.png`;
  await p.screenshot({ path: out });
  console.log(out, Math.round(at.x), Math.round(at.z));
}
await b.close();
