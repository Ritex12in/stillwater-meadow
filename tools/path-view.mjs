// Dev tool: a picture of the land shaped to a path (core/shape.js "Paths"): near home, in meadow country,
// the path point where the grade cuts (or fills) the most, 2.5 to 8 m, seen from a little behind it along the path, the boy out of the
// frame. Needs `npm run dev`.   SEED=1 R=3000 FILL=0 TAG=x node tools/path-view.mjs  -> e:/Games/_assets/previews/path<-tag>.png
// FILL=1: where it fills (a causeway) rather than cuts (a cutting).
import { chromium } from 'playwright';
const E = process.env, OUT = 'e:/Games/_assets/previews/path' + (E.TAG ? '-' + E.TAG : '') + '.png';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear#' + (E.HOUR || 15));
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.waitForTimeout(2000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const info = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [S, ST, R, PL] = await Promise.all(['/src/core/shape.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js'].map(imp));
  const H = S.HOME; let best = null;
  for (const s of S.trailsNear(H.x, H.z, o.R)) if (!s.inner) for (let i = 8; i < s.px.length - 8; i++) {
    if (s.gk[i] < 0.99) continue;
    // (how far the path's ground is from the land as the seed gave it: in meadow country, not the snow, 2.5 to 8 m)
    const x = s.px[i], z = s.pz[i], g = S.height(x, z), raw = window.__meadow.rawHeight(x, z), cut = o.FILL ? g - raw : raw - g;
    if (g > 60 || S.riverNear(x, z) || cut < 2.5 || cut > 8 || S.snowOf(S.coldAt(x, z, g)) > 0.1) continue;
    if (!best || cut > best.cut) best = { s, i, cut };
  }
  if (!best) return null;
  const { s, i } = best, j = Math.max(0, i - 7), x = s.px[j], z = s.pz[j], lx = s.px[Math.min(s.px.length - 1, i + 6)], lz = s.pz[Math.min(s.px.length - 1, i + 6)];
  window.__meadow.travelTo(x - (lx - x) * 0.6, z - (lz - z) * 0.6, lx, lz);
  const pos = [x, S.height(x, z) + 2.4, z], look = [lx, S.height(lx, lz) + 1.0, lz];
  ST.hooks.camera.unshift((dt, camTarget) => { R.camera.position.set(...pos); R.camera.lookAt(...look); if (R.camera.fov !== 60) { R.camera.fov = 60; R.camera.updateProjectionMatrix(); } camTarget.set(...look); if (PL.hero) PL.hero.root.visible = false; return true; });
  return { path: s.id, at: [Math.round(s.px[i]), Math.round(s.pz[i])], cut: +best.cut.toFixed(1) };
}, { R: +(E.R || 3000), FILL: E.FILL === '1' });
if (!info) { console.log('no path near home'); await b.close(); process.exit(0); }
await p.waitForTimeout(8000);
await p.screenshot({ path: OUT });
await b.close();
console.log(OUT, JSON.stringify(info));
