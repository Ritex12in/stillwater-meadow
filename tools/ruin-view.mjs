// Dev tool: the ruins' models side by side (needs `npm run dev`): the plains' arches, colonnade, wall, tower and keep and
// the desert's sandstone ones (world/ruins.js ruinFor, as world/landmarks.js makes them for site numbers), stood in a
// row on clear ground near the meadow shot's spot (seed tqyxwg, 26, -521) and seen from D m, the boy out of the frame.
// NORTH=1: seen from the north (their shady side; the sun is to the south). LOW=1: a building's Low form (no worn edges, fewer leaves). FAR=1: its far form (plain boxes, shown from far off). FIRST=n COUNT=k: the ruins of site numbers n..n+k-1 (default 0, 5); SANDY=1 sandstone; KIND=arcade|colonnade|wall|
// tower|keep; ONE=n: that one alone. BUILD=1: the buildings (world/ruinplan.js; TYPE=towerhouse|chapel), ruined
// (world/decay.js) at their own age, or AGE=0..1 (0 as built); AGES=0,0.4,0.8 with ONE=n: that one at each age in a row.
// TURN=deg turns each one (to see its other sides); PAINT=1 shows red what would fall (unheld); LIST=1 lists what would
// float, with what is round it; FAST=1 skips the checks (to time the making). CLEAR=0 leaves the trees and boulders
// standing (hidden by default). Prints each one's kind, size, triangles and the ms it took to make.
//   node tools/ruin-view.mjs                -> e:/Games/_assets/previews/ruins-<Q>[-TAG].png
//   ONE=7 TAG=seven node tools/ruin-view.mjs
//   FIRST=20 COUNT=4 KIND=tower SANDY=1 node tools/ruin-view.mjs
import { chromium } from 'playwright';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const Q = E.Q || 'ultra', OUT = `e:/Games/_assets/previews/ruins-${Q}${E.TAG ? '-' + E.TAG : ''}.png`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 'tqyxwg'}&weather=clear#${E.HOUR || 10.1}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const r = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [QM, ST, R, PL, SH, B] = await Promise.all(['/src/systems/quality.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/core/shape.js', '/src/world/ruins.js'].map(imp));
  QM.setQuality(o.Q);
  window.__meadow.travelTo(o.X, o.Z, o.X, o.Z - 30);
  await new Promise((res) => setTimeout(res, 9000)); // (time for the trees near it to be handed over, so the clear ground is found)
  // the ruins of site numbers FIRST.. (COUNT of them; SANDY=1 in sandstone, KIND= one kind only), in a row on the
  // nearest gentle, dry ground with no trees in the way (looked for within 160 m)
  const N = o.AGES ? o.AGES.length : o.ONE >= 0 ? 1 : o.COUNT, W = N * 26, D = o.D || (N > 1 ? 18 + N * 9 : 16), trees = window.__meadow.trees();
  let cx = o.X, cz = o.Z - 40, best = Infinity;
  for (let i = -8; i <= 8; i++) for (let k = -8; k <= 8; k++) {
    const x = o.X + i * 20, z = o.Z - 40 + k * 20, d = Math.hypot(i, k);
    if (d >= best) continue;
    const g = [-W / 2, 0, W / 2].map((dx) => SH.groundAt(x + dx, z)).concat([SH.groundAt(x, z + (o.NORTH ? -D : D))]);
    if (Math.min(...g) < 1 || Math.max(...g) - Math.min(...g) > 4) continue;
    if (trees.some((t) => t.x > x - W / 2 - 10 && t.x < x + W / 2 + 10 && (o.NORTH ? t.z > z - D - 6 && t.z < z + 14 : t.z > z - 14 && t.z < z + D + 6))) continue;
    best = d; cx = x; cz = z;
  }
  const out = [];
  for (let j = 0; j < N; j++) {
    const v = o.ONE >= 0 ? o.ONE : o.FIRST + j, t0 = performance.now(), x = cx + (j - (N - 1) / 2) * 26, y0 = SH.groundAt(x, cz) - 0.05, cs = Math.cos(o.TURN * Math.PI / 180), sn = Math.sin(o.TURN * Math.PI / 180), gr = (lx, lz) => SH.groundAt(x + lx * cs + lz * sn, cz - lx * sn + lz * cs) - y0, m = o.BUILD ? B.buildingFor(v, o.SANDY, { type: o.TYPE || null, check: o.PAINT ? 'paint' : o.LIST ? 'list' : !o.FAST, ground: gr, age: o.AGES ? o.AGES[j] : o.AGE, turn: o.TURN * Math.PI / 180, low: o.LOW, reach: o.REACH }) : B.ruinFor(v, o.SANDY, { kind: o.KIND || null, check: o.PAINT ? 'paint' : true, ground: gr }), ms = performance.now() - t0;
    const shown = o.FAR && m.outline ? m.outline : m.group; // (FAR=1: a building's far form in its place)
    shown.position.set(x, y0, cz); shown.rotation.y = o.TURN * Math.PI / 180; R.scene.add(shown);
    let tris = 0; shown.traverse((q) => { if (q.geometry) tris += q.geometry.attributes.position.count / 3; });
    out.push({ v, kind: m.kind, style: m.plan && m.plan.style.masonry + ' ' + m.plan.style.arch, stones: m.stones, drawn: m.drawn, support: m.support, parts: m.ms, blockList: o.LIST ? m.blocks : undefined, age: m.age && +m.age.toFixed(2), ruin: m.ruin, green: m.green, unheld: m.unheld, dropped: m.dropped, floating: m.floating, radius: +m.radius.toFixed(1), height: +m.height.toFixed(1), blocks: m.blocks.length, reach: m.blocks.length ? +Math.max(...m.blocks.map(([bx, bz, br]) => Math.hypot(bx, bz) + br)).toFixed(1) : 0, tris, ms: Math.round(ms) });
  }
  out.push({ spot: [cx, cz], clear: best < Infinity });
  ST.hooks.camera.unshift(() => { if (PL.hero) PL.hero.root.visible = false; if (o.CLEAR) R.scene.traverse((q) => { if (q.isInstancedMesh && q.castShadow) q.visible = false; }); // (CLEAR: the trees and boulders hidden, so the ruins are seen)
    const ex = cx + D * 0.25, ez = cz + (o.NORTH ? -D : D); R.camera.position.set(ex, SH.groundAt(ex, ez) + 3 + D * 0.08, ez); R.camera.lookAt(cx, SH.groundAt(cx, cz) + 3.5, cz); return true; });
  return out;
}, { Q, X: num('X', 26), Z: num('Z', -521), D: num('D', 0), ONE: num('ONE', -1), FIRST: num('FIRST', 0), COUNT: num('COUNT', 5), SANDY: E.SANDY === '1', KIND: E.KIND || '', CLEAR: E.CLEAR !== '0', PAINT: E.PAINT === '1', BUILD: E.BUILD === '1', TYPE: E.TYPE || '', TURN: num('TURN', 0), AGE: E.AGE !== undefined ? Number(E.AGE) : null, LIST: E.LIST === '1', AGES: E.AGES ? E.AGES.split(',').map(Number) : null, FAST: E.FAST === '1', LOW: E.LOW === '1', NORTH: E.NORTH === '1', FAR: E.FAR === '1', REACH: num('REACH', 7.5) });
await p.waitForTimeout(5000);
await p.screenshot({ path: OUT });
console.log(OUT, JSON.stringify(r));
await b.close();
