// Dev tool: the meadow's life up close (needs `npm run dev`). WHAT=herd puts the herd of deer near the meadow shot's
// spot (seed tqyxwg, 26, -521) and looks at it from D m (default 11) at a deer's height; WHAT=fly looks at the nearest
// butterfly from 0.9 m; WHAT=lake looks at the lake's own deer. The boy out of the frame.
//   WHAT=herd node tools/life-view.mjs     -> e:/Games/_assets/previews/life-<WHAT>-<Q>[-TAG].png
//   WHAT=fly Q=low TAG=a HOUR=10.1 node tools/life-view.mjs
import { chromium } from 'playwright';
const E = process.env, Q = E.Q || 'ultra', WHAT = E.WHAT || 'herd', OUT = `e:/Games/_assets/previews/life-${WHAT}-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const r = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, R, PL, SH] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js'].map(imp));
  QM.setQuality(o.Q);
  const m = window.__meadow;
  m.travelTo(o.X, o.Z, o.X, o.Z - 30);
  await new Promise((res) => setTimeout(res, 3000));
  const hide = () => { if (PL.hero) PL.hero.root.visible = false; };
  if (o.WHAT === 'herd') {
    m.herd.at(o.X, o.Z - 40);
    const v = m.herd.view();
    // stand off D m from the herd, out of their fright, and look at it
    const ax = v.x + o.D * Math.cos(o.A), az = v.z + o.D * Math.sin(o.A);
    PL.player.x = ax + Math.cos(o.A) * 30; PL.player.z = az + Math.sin(o.A) * 30; // (you, well back: they keep grazing)
    ST.hooks.camera.unshift(() => { hide(); R.camera.position.set(ax, SH.groundAt(ax, az) + 1.3, az); R.camera.lookAt(v.x, SH.groundAt(v.x, v.z) + 0.8, v.z); return true; });
    return v;
  }
  if (o.WHAT === 'fly') {
    ST.hooks.camera.unshift(() => {
      hide();
      const W = url('/src/world/butterflies.js'); void W;
      const fs = (window.__flutters || []).filter((b) => b.g.visible), f = fs.find((b) => b.state === 'land') || fs[0];
      if (!f) return false;
      // (TOP=1: straight down on one settled in the grass, its wings opening; else from the side and above)
      if (o.TOP) R.camera.position.set(f.g.position.x, f.g.position.y + 0.45, f.g.position.z + 0.01); else R.camera.position.set(f.g.position.x + 0.7, f.g.position.y + 0.35, f.g.position.z + 0.5);
      R.camera.lookAt(f.g.position); return true;
    });
    window.__flutters = (await imp('/src/world/butterflies.js')).flutters;
    return m.butterflies();
  }
  if (o.WHAT === 'lake') {
    const v = m.wildView ? m.wildView() : null;
    return v;
  }
  return null;
}, { Q, WHAT, D: +(E.D || 11), TOP: !!E.TOP, A: (+(E.A ?? 20)) * Math.PI / 180, X: +(E.X ?? 26), Z: +(E.Z ?? -521) });
await p.waitForTimeout(+(E.WAIT || 6000));
await p.screenshot({ path: OUT });
console.log(OUT, JSON.stringify(r));
await b.close();
