// Dev tool: the blossom trees in a bonsai's shape (world/blossomtrees.js blossomBonsai), four in a row in four blossom
// colours on the meadow north of home, seen from the side, to judge their shape. Needs `npm run dev`.
//   node tools/bonsai-view.mjs                -> e:/Games/_assets/previews/bonsai/bonsai-<Q>.png
//   Q=low TAG=r1 NS=0,1,2,3 D=24 HOUR=11 node tools/bonsai-view.mjs       (NS: which trees; D: how far the camera stands)
import { chromium } from 'playwright';
const E = process.env, Q = E.Q || 'high', OUT = `e:/Games/_assets/previews/bonsai/bonsai-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=1&weather=clear&season=summer#${E.HOUR || 11}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const r = await p.evaluate(async (o) => {
  const names = performance.getEntriesByType('resource').map((e) => e.name), url = (n) => names.find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [PT, MA, QM, ST, R, PL, SH] = await Promise.all(['/src/world/blossomtrees.js', '/src/core/materials.js', '/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js'].map(imp));
  const THREE = await import(names.find((x) => /deps\/three\.js/.test(x)));
  QM.setQuality(o.Q);
  const low = o.Q === 'low', cx = o.X, cz = o.Z, COLOURS = [['#ff8db4', 1.36], ['#fff4f0', 1.38], ['#b98cf0', 1.42], ['#f0503c', 1.28], ['#ffd23c', 1.3], ['#ff5fa8', 1.3]];
  const out = [];
  o.NS.forEach((n, k) => {
    const t = PT.blossomBonsai(n, low), x = cx + (k - (o.NS.length - 1) / 2) * 8.5, z = cz + (k % 2 ? 1.5 : -1.5), g = new THREE.Group();
    const blossom = MA.blossomGlow(MA.weatherize(MA.addWind(MA.std('#ffffff', { map: t.blossomTex, alphaTest: 0.5, side: THREE.DoubleSide, flatShading: false, vertexColors: true, emissive: '#ffffff', emissiveIntensity: 0.14 }), 0.0007, null, null, 0.12), 'std'));
    const [hex, lift] = COLOURS[k % COLOURS.length]; blossom.color.set(hex).multiplyScalar(lift); blossom.emissive.set(blossom.color).multiplyScalar(0.6);
    const bark = MA.weatherize(MA.std('#ffffff', { map: t.barkTex, flatShading: false, vertexColors: true }), 'std');
    [[t.blossom, blossom], [t.bark, bark]].forEach(([geo, mat]) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; if (mat === blossom) m.customDepthMaterial = MA.cutoutDepth(t.blossomTex); g.add(m); });
    g.position.set(x, SH.groundAt(x, z), z); g.rotation.y = k * 1.3; R.scene.add(g);
    out.push({ n, height: +t.height.toFixed(1), blossomTris: t.blossom.index.count / 3, barkTris: t.bark.index.count / 3 });
  });
  const m = window.__meadow; m.travelTo(cx, cz + o.D, cx, cz);
  ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; R.camera.position.set(cx + o.SX, SH.groundAt(cx, cz + o.D) + o.UP, cz + o.D); R.camera.lookAt(cx, SH.groundAt(cx, cz) + 3, cz); return true; });
  return out;
}, { Q, NS: (E.NS || '0,1,2,3').split(',').map(Number), D: +(E.D || 24), X: +(E.X || 318), Z: +(E.Z || 150), UP: +(E.UP || 3), SX: +(E.SX || 0) });
await p.waitForTimeout(9000);
await p.screenshot({ path: OUT });
console.log(OUT, JSON.stringify(r));
await b.close();
