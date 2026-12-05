// Dev tool: what the buildings (world/ruins.js buildingSteps) cost while you play (needs `npm run dev`), all in one page
// (runs drift, so each thing is set against the others in the same page, in turns):
//  1. made over frames as world/landmarks.js makes them (buildInFrames, 4 ms a frame): the longest slice, the first
//     made (cold) and the later ones (warm), and the frames while they were made against frames with nothing to make;
//  2. drawing one standing in view, 20 m off: the mean frame time with the full form, the Low form, the far form and none,
//     in turns, median of each.
// Prints the graphics card's name first (the owner's is an Intel Iris Xe, 1920 x 1080).
//   node tools/ruin-cost.mjs                 (Q=ultra|high|medium|low, the graphics level; ROUNDS=n turns, default 4;
//                                             UNCAPPED=1 frames not held to the screen's rate, for the drawing costs)
import { chromium } from 'playwright';
const E = process.env;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', ...(E.UNCAPPED === '1' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
// (UNCAPPED=1: frames not held to the screen's rate, so a frame takes what it costs; but then they come in uneven
// pairs, 94 ms and 10 ms, so only the mean frame time means anything, and the worst frames do not)
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#10.1`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
const r = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, R, SH, B, L, ST, PL] = await Promise.all(['/src/systems/quality.js', '/src/core/render.js', '/src/core/shape.js', '/src/world/ruins.js', '/src/world/landmarks.js', '/src/core/state.js', '/src/characters/player.js'].map(imp));
  const gl = document.getElementById('world').getContext('webgl2') || document.getElementById('world').getContext('webgl'), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  QM.setQuality(o.Q);
  const X = 26, Z = -561, wait = (ms) => new Promise((res) => setTimeout(res, ms));
  window.__meadow.travelTo(X, Z + 40, X, Z);
  await wait(8000);
  // frame times: rAF to rAF over `ms`
  const frames = (ms) => new Promise((res) => { const out = []; let last = performance.now(); const t0 = last; const f = (t) => { out.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); });
  const med = (a) => { const s = [...a].sort((p, q) => p - q); return +s[Math.floor(s.length / 2)].toFixed(2); }, mean = (a) => +(a.reduce((m, v) => m + v, 0) / a.length).toFixed(2), max = (a) => +Math.max(...a).toFixed(1), p95 = (a) => { const s = [...a].sort((p, q) => p - q); return +s[Math.floor(s.length * 0.95)].toFixed(1); };
  const y0 = SH.groundAt(X, Z) - 0.05, ground = (lx, lz) => SH.groundAt(X + lx, Z + lz) - y0;
  // 1. made over frames
  const idle = await frames(6000), made = [], spikes = (a) => a.filter((v) => v > 90).length; // (frames over 90 ms)
  const list = [['towerhouse', 5], ['gatehouse', 3], ['chapel', 3], ['curtain', 2], ['towerhouse', 11], ['temple', 4]];
  for (const [type, v] of list) {
    L.buildStats.longest = 0; L.buildStats.slices = 0; L.buildStats.ms = 0;
    let model = null; const t0 = performance.now(), during = [];
    L.buildInFrames(B.buildingSteps(v, false, { type, ground, age: 0.6, low: o.Q === 'low' }), (m) => { model = m; });
    let last = performance.now();
    await new Promise((res) => { const f = (t) => { during.push(t - last); last = t; if (model) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    let tris = 0; model.group.traverse((q) => { if (q.geometry) tris += q.geometry.attributes.position.count / 3; });
    made.push({ type, v, tris, frames: during.length, wall: Math.round(performance.now() - t0), work: Math.round(L.buildStats.ms), slices: L.buildStats.slices, longest: +L.buildStats.longest.toFixed(1), worstFrame: max(during), medianFrame: med(during), spikes: spikes(during) });
    model.group.traverse((q) => q.geometry && q.geometry.dispose()); model.outline.geometry.dispose();
  }
  // 2. drawing one standing in view, in turns
  const forms = {}, mk = (low) => B.buildingFor(5, false, { type: 'towerhouse', ground, age: 0.6, low });
  const full = mk(false), low = mk(true);
  const show = { full: full.group, low: low.group, far: full.outline, none: null };
  for (const g of [full.group, low.group, full.outline]) { g.position.set(X, y0, Z); g.visible = false; R.scene.add(g); }
  ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; R.camera.position.set(X + 6, SH.groundAt(X + 6, Z + 19) + 3, Z + 19); R.camera.lookAt(X, y0 + 4, Z); return true; });
  await wait(1500);
  for (let k = 0; k < o.ROUNDS; k++) for (const name of k % 2 ? ['none', 'far', 'low', 'full'] : ['full', 'low', 'far', 'none']) {
    for (const [n, g] of Object.entries(show)) if (g) g.visible = n === name;
    await frames(400); const f = await frames(2500); (forms[name] ||= []).push(mean(f));
  }
  const draw = Object.fromEntries(Object.entries(forms).map(([n, a]) => [n, { median: med(a), rounds: a }]));
  let tris = {}; for (const [n, g] of Object.entries(show)) if (g) { let t = 0; g.traverse((q) => { if (q.geometry) t += q.geometry.attributes.position.count / 3; }); tris[n] = t; }
  return { gpu, quality: QM.quality.level, dpr: QM.quality.dpr, idle: { median: med(idle), p95: p95(idle), worst: max(idle), frames: idle.length, spikes: spikes(idle) }, made, draw, tris };
}, { Q: E.Q || 'high', ROUNDS: +(E.ROUNDS || 4) });
console.log(JSON.stringify(r, null, 1));
await b.close();
