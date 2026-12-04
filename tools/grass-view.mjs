// Dev tool: the grass up close (needs `npm run dev`). Stands the camera H m (default 1.3) over the ground at (X, Z) on the
// meadow shot's seed, looking FACE degrees round (0: +z) and DOWN degrees below level, the boy out of the frame; FPS=1 then
// measures the grass's own cost (frames with it shown and hidden, in turn, in the one page).
//   node tools/grass-view.mjs                 -> e:/Games/_assets/previews/grass-<Q>[-TAG].png
//   Q=low TAG=a H=0.6 DOWN=8 FACE=200 X=26 Z=-521 FPS=1 node tools/grass-view.mjs
import { chromium } from 'playwright';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const Q = E.Q || 'ultra', OUT = `e:/Games/_assets/previews/grass-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
// (UNCAP=1: frames not held to the screen's 60 a second, so a cheap setting's cost can be seen)
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', ...(E.UNCAP ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const o = { Q, X: num('X', 26), Z: num('Z', -521), H: num('H', 1.3), FACE: num('FACE', 200) * Math.PI / 180, DOWN: num('DOWN', 10) * Math.PI / 180, SPOT: E.SPOT || '', COLD: E.COLD || '', HOME: !!E.ATHOME, HX: num('HX', 0), HZ: num('HZ', 0) };
const at = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, R, PL, SH] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js'].map(imp));
  QM.setQuality(o.Q);
  if (o.HOME) { const H = window.__meadow.home; o.X = H.x + o.HX; o.Z = H.z + o.HZ; } // (ATHOME=1: HX, HZ m from home; not HOME, the shell's own)
  // SPOT=trail: the nearest trail to (X, Z), standing on it; SPOT=bench or dock: home's bench or the jetty's foot (BOARD_POINT)
  if (o.SPOT === 'trail') { let best = null; for (let r = 0; r < 200 && !best; r += 2) for (let a = 0; a < 6.28 && !best; a += 0.1) { const x = o.X + Math.cos(a) * r, z = o.Z + Math.sin(a) * r; if (SH.trailAt(x, z) > 0.7) best = [x, z]; } if (best) [o.X, o.Z] = best; }
  // SPOT=flat: the nearest gentle, walkable ground to (X, Z) (a country's point can fall on a ridge); COLD=a..b: and with the
  // chill there between a and b (a snow edge: COLD=0.45..0.6), looking toward the colder side
  if (o.SPOT === 'flat') { const [c0, c1] = (o.COLD || '0..9').split('..').map(Number); let best = null;
    for (let r = 0; r < 400 && !best; r += 4) for (let a = 0; a < 6.28 && !best; a += 0.08) { const x = o.X + Math.cos(a) * r, z = o.Z + Math.sin(a) * r, c = SH.coldAt(x, z, SH.heightAt(x, z));
      if (SH.walkable(x, z) && SH.slopeAt(x, z) < 0.12 && c >= c0 && c <= c1) best = [x, z]; }
    if (best) { [o.X, o.Z] = best; if (o.COLD) { let bc = -9; for (let a = 0; a < 6.28; a += 0.3) { const c = SH.coldAt(o.X + Math.sin(a) * 30, o.Z + Math.cos(a) * 30, SH.heightAt(o.X + Math.sin(a) * 30, o.Z + Math.cos(a) * 30)); if (c > bc) { bc = c; o.FACE = a; } } } }
    console.log('spot', JSON.stringify({ x: o.X, z: o.Z, found: !!best })); }
  // SPOT=ducks: 3 m off the first duck on the lake you are at (home's, by default), looking at it (their ripples)
  if (o.SPOT === 'ducks') { const d = window.__meadow.ducks().ducks[0]; if (d) { o.X = d.x - 3; o.Z = d.z - 3; o.FACE = Math.PI / 4; o.WATER = true; } }
  if (o.SPOT === 'bench') { o.X = SH.BENCH_SPOT.x; o.Z = SH.BENCH_SPOT.z; }
  if (o.SPOT === 'dock') { const b = window.__meadow.BOARD_POINT; o.X = b.x; o.Z = b.z; }
  window.__meadow.travelTo(o.X, o.Z, o.X + Math.sin(o.FACE), o.Z + Math.cos(o.FACE));
  await new Promise((res) => setTimeout(res, 3000));
  ST.hooks.camera.unshift(() => {
    if (PL.hero) PL.hero.root.visible = false;
    const y = (o.WATER ? Math.max(SH.groundAt(o.X, o.Z), 0) : SH.groundAt(o.X, o.Z)) + o.H; // (over water, from its surface)
    R.camera.position.set(o.X, y, o.Z);
    R.camera.lookAt(o.X + Math.sin(o.FACE), y - Math.tan(o.DOWN), o.Z + Math.cos(o.FACE));
    return true;
  });
  return { x: +o.X.toFixed(1), z: +o.Z.toFixed(1), face: +(o.FACE * 180 / Math.PI).toFixed(0), cold: +SH.coldAt(o.X, o.Z, SH.heightAt(o.X, o.Z)).toFixed(2) };
}, o);
console.log('at', JSON.stringify(at));
await p.waitForTimeout(num('WAIT', 6000));
await p.screenshot({ path: OUT });
let fps = null;
// (the grass's own cost: frame rate with the grass fields shown and hidden, in turn, 2.5 s each, three times; in one page, as runs drift)
if (E.FPS) fps = await p.evaluate(async () => {
  const R = await import(performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/core/render.js')));
  const grass = []; R.scene.traverse((m) => { if (m.isMesh && m.material && m.material.customProgramCacheKey && String(m.material.customProgramCacheKey()).startsWith('grassfield')) grass.push(m); });
  const count = () => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2500) requestAnimationFrame(f); else res(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(f); });
  const on = [], off = [];
  for (let i = 0; i < 3; i++) { grass.forEach((m) => { m.visible = true; }); on.push(await count()); grass.forEach((m) => { m.visible = false; }); off.push(await count()); }
  grass.forEach((m) => { m.visible = true; });
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, ms = (f) => 1000 / f;
  return `fps with grass ${avg(on).toFixed(1)}, without ${avg(off).toFixed(1)}; the grass costs ${(ms(avg(on)) - ms(avg(off))).toFixed(1)} ms a frame (${grass.length} fields)`;
});
console.log(OUT, fps === null ? '' : fps);
await b.close();
