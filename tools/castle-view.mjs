// Dev tool: the castles, the tower mills and the kasbah of world/castles.js (docs/castles.md), made on the nearest clear
// gentle ground near (X, Z) and seen from D m (needs `npm run dev`). KIND=castle|ice|mill|kasbah, V=n its number (or
// VS=0,1,2 several in a row), FORM=near|mid|far: that form only (by default each part as the distance gives it),
// LOW=1 the Low form, TURN=deg turns it, YAW=deg the camera round it, UP=m the camera's height, HOUR the time of day.
// Prints each one's triangles by form and the ms it took.
//   KIND=castle V=3 node tools/castle-view.mjs   -> e:/Games/_assets/previews/castles/<KIND>-<V>[-TAG].png
import { chromium } from 'playwright';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const KIND = E.KIND || 'castle', VS = (E.VS || E.V || '0').split(',').map(Number), Q = E.Q || 'high';
const OUT = `e:/Games/_assets/previews/castles/${KIND}-${VS.join('_')}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message, e.stack && e.stack.split('\n').slice(0, 3).join(' | ')));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.5}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const r = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, R, PL, SH] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js'].map(imp));
  const CA = await import(url('/src/world/landmarks.js').replace('landmarks.js', 'castles.js'));
  QM.setQuality(o.Q);
  window.__meadow.travelTo(o.X, o.Z, o.X, o.Z - 30);
  await new Promise((res) => setTimeout(res, 9000));
  const N = o.VS.length, SP = o.KIND === 'mill' ? 22 : 64, W = N * SP, trees = window.__meadow.trees(), D = o.D || (o.KIND === 'mill' ? 26 : 70);
  let cx = o.X, cz = o.Z - 40, best = Infinity;
  for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) {
    const x = o.X + i * 20, z = o.Z - 40 + k * 20, d = Math.hypot(i, k); if (d >= best) continue;
    const g = [-W / 2, 0, W / 2].map((dx) => SH.groundAt(x + dx, z)).concat([SH.groundAt(x, z + D), SH.groundAt(x, z - 20), SH.groundAt(x, z + 20)]);
    if (Math.min(...g) < 1 || Math.max(...g) - Math.min(...g) > 5) continue;
    best = d; cx = x; cz = z;
  }
  const out = [];
  for (let j = 0; j < N; j++) {
    const v = o.VS[j], x = cx + (j - (N - 1) / 2) * SP, y0 = SH.groundAt(x, cz) - 0.05, tr = (o.TURN * Math.PI) / 180, cs = Math.cos(tr), sn = Math.sin(tr);
    const ground = (lx, lz) => SH.groundAt(x + lx * cs + lz * sn, cz - lx * sn + lz * cs) - y0, t0 = performance.now();
    const it = o.KIND === 'mill' ? CA.millSteps(v, { ground, low: o.LOW, turn: tr }) : o.KIND === 'kasbah' ? CA.kasbahSteps(v, { ground, low: o.LOW }) : CA.castleSteps(v, { ground, turn: tr, low: o.LOW, ice: o.KIND === 'ice', spots: [] });
    let q, steps = 0, longest = 0; for (;;) { const a = performance.now(); q = it.next(); longest = Math.max(longest, performance.now() - a); steps++; if (q.done) break; }
    const m = q.value, tris = {};
    for (const e of m.lods) { let t = 0; e.obj.traverse((ob) => { if (ob.geometry) t += ob.geometry.attributes.position.count / 3; }); tris[e.form] = (tris[e.form] || 0) + Math.round(t); e.obj.visible = o.FORM ? e.form === o.FORM || (e.form === 'notfar' && o.FORM !== 'far') : e.form !== 'far' && !(e.form === 'mid' && e.hasNear); }
    m.group.position.set(x, y0, cz); m.group.rotation.y = tr; R.scene.add(m.group);
    out.push({ v, tris, ms: Math.round(performance.now() - t0), steps, longest: +longest.toFixed(1), blocks: m.blocks.length, parts: m.plan && m.plan.parts, style: m.plan && m.plan.style.masonry, render: m.render, white: m.white, h: +m.height.toFixed(1) });
  }
  out.push({ spot: [cx, cz], clear: best < Infinity });
  ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; R.scene.traverse((q) => { if (q.isInstancedMesh && q.castShadow) q.visible = false; });
    const ya = (o.YAW * Math.PI) / 180, ex = cx + Math.sin(ya) * D, ez = cz + Math.cos(ya) * D; R.camera.position.set(ex, SH.groundAt(ex, ez) + (o.UP || 3 + D * 0.12), ez); R.camera.lookAt(cx, SH.groundAt(cx, cz) + (o.KIND === 'mill' ? 5 : 7), cz); return true; });
  return out;
}, { Q, X: num('X', 26), Z: num('Z', -521), D: num('D', 0), VS, KIND, LOW: E.LOW === '1', TURN: num('TURN', 0), YAW: num('YAW', 15), UP: num('UP', 0), FORM: E.FORM || '' });
await p.waitForTimeout(5000);
await p.screenshot({ path: OUT });
console.log(OUT, JSON.stringify(r));
await b.close();
