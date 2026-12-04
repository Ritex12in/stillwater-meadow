// Dev tool: the new kinds of tree (world/newtrees.js) in the game itself, in its own light: the `trees`
// command sets them in a ring round the boy; pictures from above the ring and from the boy's height
// looking out at each in turn. Needs `npm run dev`.
//   SEED=1 HOUR=15 node tools/newtrees-ingame.mjs   -> e:/Games/_assets/previews/newtrees-ingame-ring.png, -<kind>.png
//   ONLY=ring | ONLY=Oak,Bamboo
import { chromium } from 'playwright';
const E = process.env, only = E.ONLY ? E.ONLY.split(',') : null;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear#' + (E.HOUR || 15));
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.waitForTimeout(3000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
await p.evaluate(() => window.__meadow.command('trees'));
await p.waitForTimeout(4000);
const kinds = await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const R = await import(url('/src/core/render.js')), out = [];
  R.scene.traverse((o) => { if (o.userData.newTree && !out.includes(o.userData.newTree)) out.push(o.userData.newTree); });
  return out;
});
// (the camera held where it is put, the boy out of sight)
const look = (pos, at) => p.evaluate(async ([pos, at]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [ST, R, PL] = await Promise.all(['/src/core/state.js', '/src/core/render.js', '/src/characters/player.js'].map(imp));
  window.__hold = { pos, at };
  if (!window.__held) { window.__held = true; ST.hooks.camera.unshift((dt, camTarget) => { const h = window.__hold; R.camera.position.set(...h.pos); R.camera.lookAt(...h.at); camTarget.set(...h.at); if (PL.hero) PL.hero.root.visible = false; return true; }); }
}, [pos, at]);
const where = await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const S = await import(url('/src/core/shape.js')), m = window.__meadow;
  return { x: m.player.x, z: m.player.z, y: S.height(m.player.x, m.player.z), h: (x, z) => 0 };
});
const ground = (x, z) => p.evaluate(async ([x, z]) => { const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((q) => q.includes(n)); const S = await import(url('/src/core/shape.js')); return S.height(x, z); }, [x, z]);
if (!only || only.includes('ring')) {
  await look([where.x, where.y + 46, where.z + 52], [where.x, where.y + 3, where.z]);
  await p.waitForTimeout(3500);
  await p.screenshot({ path: 'e:/Games/_assets/previews/newtrees-ingame-ring.png' });
  console.log('e:/Games/_assets/previews/newtrees-ingame-ring.png');
}
for (const [i, k] of kinds.entries()) {
  if (only && !only.includes(k)) continue;
  const [tx, tz] = await p.evaluate((k) => window.__newTrees[k], k), dx = tx - where.x, dz = tz - where.z, dl = Math.hypot(dx, dz);
  const cx = tx - (dx / dl) * 18, cz = tz - (dz / dl) * 18, ty = await ground(tx, tz), cy = await ground(cx, cz); // (18 m short of it, toward the boy)
  await look([cx, cy + 1.7, cz], [tx, ty + 4, tz]);
  await p.waitForTimeout(2500);
  const out = 'e:/Games/_assets/previews/newtrees-ingame-' + k.toLowerCase() + '.png';
  await p.screenshot({ path: out });
  console.log(out);
}
await b.close();
