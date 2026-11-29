// Dev tool: pictures of the harbours' own paths (core/shape.js "Paths", `spurOf`): for each harbour near
// home, from a little way up its path looking back down it to the harbour and the sea, and from above.
// Needs `npm run dev`.   SEED=1 R=4000 node tools/harbour-view.mjs  -> e:/Games/_assets/previews/harbour-<n>-path.png, -above.png
import { chromium } from 'playwright';
const E = process.env, R = +(E.R || 4000);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
for (let n = 0; n < +(E.N || 3); n++) for (const view of ['path', 'above']) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear#' + (E.HOUR || 15.5));
  await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
  await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
  const info = await p.evaluate(async ([R, n, view]) => {
    const url = (q) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(q)), imp = (q) => import(url(q));
    const [S, ST, Rd, PL] = await Promise.all(['/src/core/shape.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js'].map(imp));
    const H = S.HOME, hb = S.harboursNear(H.x, H.z, R), h = hb[n]; if (!h) return null;
    const s = S.trailsNear(h.ax ?? h.x, h.az ?? h.z, 60).find((q) => q.id.startsWith(h.id + '|')); if (!s) return { harbour: h.name, path: false };
    const N = s.px.length, k = Math.min(N - 1, 14), lx = s.px[0], lz = s.pz[0];
    let pos, look;
    if (view === 'path') { pos = [s.px[k], S.height(s.px[k], s.pz[k]) + 2.6, s.pz[k]]; look = [s.px[0], S.height(s.px[0], s.pz[0]) + 0.5, s.pz[0]]; } // (down the path to its landing)
    else { const m = Math.min(N - 1, 30), cx = s.px[m], cz = s.pz[m], // (above the path's first 120 m, from its landing)
       span = Math.min(140, Math.max(60, s.len * 0.25)); pos = [cx - (s.pz[N - 1] - s.pz[0]) * 0.35, S.height(cx, cz) + span, cz + (s.px[N - 1] - s.px[0]) * 0.35]; look = [s.px[m], S.height(s.px[m], s.pz[m]), s.pz[m]]; }
    window.__meadow.travelTo(s.px[k] + 3, s.pz[k] + 3, lx, lz);
    ST.hooks.camera.unshift((dt, camTarget) => { Rd.camera.position.set(...pos); Rd.camera.lookAt(...look); if (Rd.camera.fov !== 60) { Rd.camera.fov = 60; Rd.camera.updateProjectionMatrix(); } camTarget.set(...look); if (PL.hero) PL.hero.root.visible = false; return true; });
    return { harbour: h.name, to: s.b.name || s.b.kind || s.b.id, len: Math.round(s.len) };
  }, [R, n, view]);
  if (!info) { await p.close(); break; }
  await p.waitForTimeout(9000);
  const out = `e:/Games/_assets/previews/harbour-${n}-${view}.png`;
  await p.screenshot({ path: out });
  console.log(out, JSON.stringify(info));
  await p.close();
}
await b.close();
