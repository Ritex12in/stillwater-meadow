// Dev tool: pictures of a mood for each region (needs `npm run dev`). Each picture is one view twice: as the world
// looks today, and with that region's proposed mood laid over it in the page: the sky, the haze and the light turned
// toward the mood's colours (at the brightness they already have, so the hour still shows), a colour grade, and motes
// drifting in the air; where a mood has them, mist lying in the hollows and the sun held at its own angle. Each view
// looks at a building of the region where one is found (a ruin on its rise, a windmill), else out over the land.
// Nothing in the game is changed; this only shows what a mood could look like.
// Pictures to e:/Games/_assets/previews/moods/ (mood-<region>.png, side by side, and moods-sheet.png, all of them).
//   node tools/mood-view.mjs                 (SEED=1, HOUR=16, ONLY=meadow,desert to pick some; LOOK=1 to face a building:
//                                             untuned, its views were blocked by trees and cliffs)
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'fs';
const E = process.env, OUT = 'e:/Games/_assets/previews/moods/', HOUR = E.HOUR || '16';

// each mood: sky top and horizon, haze, sun and fill light (hex, how far toward it, 0..1), how near the haze
// closes in, the sun's strength, a colour grade (CSS filter on the picture) and the motes in the air
const MOODS = {
  meadow: { name: 'Clear bright', note: 'clean blue air, far hills sharp, white seeds drifting', k: 0.88,
    top: '#3f84de', horizon: '#c2e0ff', fog: '#bcd8f4', sun: '#fffaf0', hemiSky: '#dcecff', hemiGround: '#6f8a4a', near: 1.4, far: 1.6, sunI: 1.1,
    grade: 'saturate(1.18) contrast(1.08)', motes: { color: '#ffffff', n: 160, size: 0.07, r: 26 } },
  golden: { region: 'meadow', name: 'Golden valley (a rare mood)', note: 'the sun held low here at any hour, long shadows', k: 0.85,
    top: '#7aa2d6', horizon: '#ffcb8e', fog: '#f2bd86', sun: '#ffb36a', hemiSky: '#ffd6a4', hemiGround: '#8a6a40', near: 0.85, far: 0.9, sunI: 1.0,
    sun3: { elev: 7, side: 35 }, grade: 'saturate(1.15) sepia(0.1) contrast(1.1)', motes: { color: '#ffe2a0', n: 380, size: 0.08, r: 26 } },
  heath: { name: 'Moorland mist', note: 'mist lying in the hollows, pale sun, muted gold', k: 0.88, mist: { n: 46, color: '#f4efe8', op: 0.42 },
    top: '#aab8ca', horizon: '#e8ded2', fog: '#dcd4ca', sun: '#fff0dc', hemiSky: '#ebe4dc', hemiGround: '#7e6c5c', near: 0.3, far: 0.5, sunI: 0.8,
    grade: 'saturate(0.85) contrast(0.96) brightness(1.03)', motes: { color: '#ffffff', n: 160, size: 0.07, r: 24 } },
  desert: { name: 'Rose heat', note: 'apricot and rose haze, warm light, dust in the air', k: 0.85,
    top: '#93a8dc', horizon: '#ffbf98', fog: '#f0b08a', sun: '#ffbb80', hemiSky: '#ffd6b6', hemiGround: '#c27a50', near: 0.8, far: 0.75, sunI: 1.12,
    grade: 'saturate(1.2) sepia(0.12) hue-rotate(-8deg) contrast(1.06)', motes: { color: '#ffd2a0', n: 260, size: 0.06, r: 30 } },
  snow: { name: 'Crystal cold', note: 'deep blue sky, clear far views, glitter in the air', k: 0.88,
    top: '#4a82d6', horizon: '#cfe3ff', fog: '#b8d3f4', sun: '#fff3de', hemiSky: '#d6e6ff', hemiGround: '#7f8fb0', near: 1.5, far: 1.6, sunI: 1.05,
    grade: 'saturate(1.1) contrast(1.12) hue-rotate(6deg)', motes: { color: '#ffffff', n: 380, size: 0.05, r: 26 } },
  swamp: { at: { x: -292.6, z: -270.4, fx: -342.6, fz: -270.4 }, // (a river through bamboo, seed 1: the search finds shores and thickets)
    name: 'Green gloom', note: 'low teal mist on the water, dim light, glowing spores', k: 0.9, mist: { n: 50, color: '#bcd8c8', op: 0.45 },
    top: '#7c9a98', horizon: '#a6c2ae', fog: '#8caf9e', sun: '#e6efc6', hemiSky: '#b6cfbf', hemiGround: '#3c503e', near: 0.3, far: 0.5, sunI: 0.65,
    grade: 'saturate(0.9) hue-rotate(12deg) brightness(0.92) contrast(1.05)', motes: { color: '#d6ff86', n: 140, size: 0.16, r: 22 } },
  lush: { name: 'Emerald light', note: 'green-gold air under the trees, sunlit dust', k: 0.85,
    top: '#6fb0dc', horizon: '#dff0b8', fog: '#b8dca0', sun: '#ffe8a0', hemiSky: '#def0c6', hemiGround: '#46682e', near: 0.4, far: 0.55, sunI: 1.1,
    grade: 'saturate(1.28) contrast(1.08)', motes: { color: '#fffbe0', n: 300, size: 0.06, r: 22 } },
};
const pick = E.ONLY ? E.ONLY.split(',') : Object.keys(MOODS), regionOf = (id) => MOODS[id].region || id;

const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:8080/?seed=${E.SEED || 1}&weather=clear#${HOUR}`);
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
await p.waitForTimeout(3000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });

// the modules, and the mood laid over the frame (after the sky is set, before it is drawn)
await p.evaluate(async () => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [T, R, ST, SKY, L, W, TM, P, S] = await Promise.all(['/.vite/deps/three.js', '/src/core/render.js', '/src/core/state.js', '/src/world/sky.js', '/src/world/lights.js', '/src/world/water.js', '/src/systems/time.js', '/src/systems/post.js', '/src/core/shape.js'].map(imp));
  const lum = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, tmp = new T.Color();
  const toward = (c, hex, k, lift = 1.05) => { tmp.set(hex); c.lerp(tmp.multiplyScalar(Math.min(1.7, (lum(c) + 0.03) / lum(tmp) * lift)), k); };
  // the motes: points about the camera, drifting slowly
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  { const g = dot.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const motes = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: new T.CanvasTexture(dot), transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, fog: false }));
  motes.visible = false; motes.frustumCulled = false; R.scene.add(motes);
  // the mist: soft sprites lying low in the hollows in front of you
  const soft = document.createElement('canvas'); soft.width = soft.height = 64;
  { const g = soft.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const mistTex = new T.CanvasTexture(soft), mist = new T.Group(); R.scene.add(mist);
  const rays = new T.Vector3();
  window.__mood = { m: null, set(m) {
    this.m = m; document.getElementById('world').style.filter = m ? m.grade : '';
    let v = document.getElementById('__vig'); if (!v) { v = document.createElement('div'); v.id = '__vig'; v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;background:radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(20,14,10,0.38) 100%)'; document.documentElement.appendChild(v); } v.style.display = m ? 'block' : 'none';
    motes.visible = !!m; mist.clear(); if (!m) return;
    if (m.mist) { const cs = window.__meadow.camState, fx = -Math.sin(cs.yaw), fz = -Math.cos(cs.yaw), cam = R.camera.position, g0 = S.groundAt(cam.x, cam.z);
      for (let i = 0, tries = 0; i < m.mist.n && tries < 600; tries++) { const a = (Math.random() - 0.5) * 1.6, d = 25 + Math.random() * 260, rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a), x = cam.x + rx * d, z = cam.z + rz * d, g = S.groundAt(x, z);
        if (g > g0 + 4 + d * 0.02) continue; // (low ground: the mist lies in the hollows)
        const sp = new T.Sprite(new T.SpriteMaterial({ map: mistTex, color: m.mist.color, transparent: true, opacity: m.mist.op * (0.6 + 0.4 * Math.random()), depthWrite: false, fog: true }));
        const w = 30 + d * 0.25 + Math.random() * 30; sp.scale.set(w, w * 0.22, 1); sp.position.set(x, g + 1.5 + Math.random() * 2.5, z); mist.add(sp); i++; } }
    const n = m.motes.n, pos = new Float32Array(n * 3), cam = R.camera.position;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, d = 2 + Math.pow(Math.random(), 0.7) * m.motes.r; pos[i * 3] = cam.x + Math.cos(a) * d; pos[i * 3 + 1] = cam.y - 2.5 + Math.random() * 6; pos[i * 3 + 2] = cam.z + Math.sin(a) * d; }
    motes.geometry.setAttribute('position', new T.BufferAttribute(pos, 3));
    motes.material.color.set(m.motes.color); motes.material.size = m.motes.size * 1.7;
  } };
  ST.hooks.frame.push(() => {
    const m = window.__mood.m; if (!m) return;
    const k = m.k, U = SKY.skyU;
    toward(U.topColor.value, m.top, k); toward(U.horizonColor.value, m.horizon, k, 1.08); toward(U.sunColor.value, m.sun, k * 0.7);
    toward(R.scene.fog.color, m.fog, k, 1.05); R.scene.fog.near *= m.near; R.scene.fog.far *= m.far;
    if (W) { W.waterU.fogColor.value.copy(R.scene.fog.color); W.waterU.fogNear.value = R.scene.fog.near; W.waterU.fogFar.value = R.scene.fog.far; }
    toward(L.sun.color, m.sun, k); L.sun.intensity *= m.sunI;
    toward(L.hemi.color, m.hemiSky, k); toward(L.hemi.groundColor, m.hemiGround, k);
    if (m.sun3) { // the sun at the mood's own angle: side degrees off the way you look, elev above the horizon
      const cs = window.__meadow.camState, fx = -Math.sin(cs.yaw), fz = -Math.cos(cs.yaw), a = m.sun3.side * Math.PI / 180, e = m.sun3.elev * Math.PI / 180;
      const rx = fx * Math.cos(a) - fz * Math.sin(a), rz = fx * Math.sin(a) + fz * Math.cos(a);
      TM.sunDir.set(rx * Math.cos(e), Math.sin(e), rz * Math.cos(e)); TM.lightDir.copy(TM.sunDir);
      U.sunDir.value.copy(TM.sunDir); W.waterU.sunDir.value.copy(TM.sunDir); W.waterU.fogSun.value.copy(TM.sunDir);
      U.dusk.value = Math.max(U.dusk.value, 0.55); U.sunDisc.value = 1;
      rays.copy(TM.sunDir).multiplyScalar(500).add(R.camera.position).project(R.camera);
      if (rays.z < 1 && Math.abs(rays.x) < 1.3 && Math.abs(rays.y) < 1.3) { P.post.rays = 0.85; P.post.sunPos.set(rays.x * 0.5 + 0.5, rays.y * 0.5 + 0.5); P.post.raysTint.set('#ffc890'); }
    }
  });
});

// a spot for each region: the nearest stretch of it (outward from home) that is well inside the region all about,
// on gentle ground, looking the way that shows most of the region with the ground falling away (a view with distance)
const spots = await p.evaluate(async ([pick, regions, LOOK]) => {
  const m = window.__meadow, url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
  const look = (x, z) => { const h = S.height(x, z), wet = S.moistAt(x, z), cold = S.coldAt(x, z, h), b = S.biomesAt(x, z, h), snow = S.snowOf(S.snowCold(cold, wet)), dry = S.dryOf(wet), lush = S.lushOf(wet), grove = S.groveAt(x, z), cliffs = S.cliffsAt(x, z);
    const other = Math.max(b.desert, b.swamp, b.enchanted, b.volcanic, b.plains, b.beach);
    return { meadow: snow + dry + lush < 0.1 && grove < 0.3 && cliffs < 0.2 && other < 0.2 ? 1 : 0, heath: dry * (b.desert < 0.2 && snow < 0.1 && cliffs < 0.2 && grove < 0.1 && other < 0.2 ? 1 : 0), desert: b.desert * dry * (grove < 0.1 && h < 50 ? 1 : 0), // (sand is drawn only below 55 to 110 m: world/terrain.js; higher, a desert looks like a meadow)
 snow: (S.snowCold(cold, wet) > 0.72 ? 1 : 0) * (cliffs < 0.2 ? 1 : 0), swamp: b.swamp, // (snow that lies all year, not only in winter)
 lush: lush * (snow < 0.1 && grove < 0.3 && other < 0.3 ? 1 : 0) }; };
  const H = m.home, out = {};
  const seen = {};
  for (const mid of pick) {
    const id = regions[mid]; if (seen[id]) { out[mid] = seen[id]; continue; }
    const inside = (x, z, k = 0.85) => look(x, z)[id] > k;
    const treesNear = (x, z, r) => { const t = [], i0 = Math.floor(x / 57.6), j0 = Math.floor(z / 57.6), n = Math.ceil(r / 57.6); for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) for (const q of m.wilds.square(i, j)) if (Math.hypot(q.x - x, q.z - z) < r) t.push(q); return t; };
    // a building of the region to look at: stand 75 to 135 m off it, in the region, with no trees or hill between
    let sight = null;
    const sites = !LOOK ? [] : ['ruin', 'castle', 'windmill', 'circle', 'cairn', 'hut', 'pagoda', 'icecastle', 'spring'].flatMap((k) => S.sitesNear(H.x, H.z, 5000, k).map((q) => Object.assign({ kind: k }, q)))
      .filter((q) => look(q.x, q.z)[id] > 0.5).sort((p, q) => Math.hypot(p.x - H.x, p.z - H.z) - Math.hypot(q.x - H.x, q.z - H.z)).slice(0, 12);
    for (const q of sites) { const gy = S.groundAt(q.x, q.z), tr = treesNear(q.x, q.z, 150);
      for (const d of [75, 105, 135]) for (let k = 0; k < 16; k++) { const t = (k / 16) * 6.283, x = q.x + Math.cos(t) * d, z = q.z + Math.sin(t) * d;
        if (!inside(x, z, 0.5) || !m.geo.walkable(x, z)) continue;
        const h = S.groundAt(x, z); if (Math.abs(S.groundAt(x + 6, z) - h) > 2.5 || Math.abs(S.groundAt(x, z + 6) - h) > 2.5) continue;
        let block = 0; for (const w of tr) { const ux = (q.x - x) / d, uz = (q.z - z) / d, along = (w.x - x) * ux + (w.z - z) * uz; if (along < 4 || along > d - 12) continue; if (Math.abs((w.x - x) * uz - (w.z - z) * ux) < 5) block++; }
        let hill = 0; for (const fr of [0.3, 0.5, 0.7]) { const gx = x + (q.x - x) * fr, gz = z + (q.z - z) * fr, line = h + 1.6 + (gy + 4 - h - 1.6) * fr; if (S.groundAt(gx, gz) > line) hill++; }
        const sc = -block * 2 - hill * 3 + Math.max(-1, Math.min(1.5, (gy - h) / 15)) - Math.abs(d - 105) / 60;
        if (!sight || sc > sight.sc) sight = { x, z, fx: q.x, fz: q.z, sc: +sc.toFixed(1), kind: q.kind, d, far: Math.round(Math.hypot(x - H.x, z - H.z)), look: true };
      } }
    if (sight && sight.sc > -2) { out[mid] = seen[id] = sight; continue; }
    const cands = [];
    for (let r = 0; r <= 4500 && cands.length < 25; r += 90) { const n = Math.max(6, Math.ceil(6.283 * r / 90)); for (let i = 0; i < n && cands.length < 25; i++) { const t = (i / n) * 6.283, x = H.x + Math.cos(t) * r, z = H.z + Math.sin(t) * r;
      if (!inside(x, z) || !m.geo.walkable(x, z)) continue;
      const h = S.groundAt(x, z); if (Math.abs(S.groundAt(x + 6, z) - h) > 2 || Math.abs(S.groundAt(x, z + 6) - h) > 2) continue; // (gentle ground)
      if ([0, 1.57, 3.14, 4.71].every((u) => inside(x + Math.cos(u) * 70, z + Math.sin(u) * 70, 0.6))) cands.push({ x, z, h });
    } }
    let best = null;
    for (const at of cands) {
    const trees = []; { const i0 = Math.floor(at.x / 57.6), j0 = Math.floor(at.z / 57.6); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const q of m.wilds.square(i, j)) if (Math.hypot(q.x - at.x, q.z - at.z) < 40) trees.push(q); }
    for (let k = 0; k < 24; k++) { const t = (k / 24) * 6.283; let sc = 0;
      for (const q of trees) { const dx = q.x - at.x, dz = q.z - at.z, d = Math.hypot(dx, dz), c = (dx * Math.cos(t) + dz * Math.sin(t)) / (d || 1); if (c > 0.8) sc -= 1.5; else if (d < 14) sc -= 0.4; }
      for (const d of [50, 100, 170, 260, 380]) { const x = at.x + Math.cos(t) * d, z = at.z + Math.sin(t) * d, g = S.groundAt(x, z); sc += (look(x, z)[id] > 0.5 ? 1 : 0) + Math.max(-2, Math.min(1, (at.h - g) / d * 8)); }
      if (!best || sc > best.sc) best = { x: at.x, z: at.z, fx: at.x + Math.cos(t) * 50, fz: at.z + Math.sin(t) * 50, sc: +sc.toFixed(1), far: Math.round(Math.hypot(at.x - H.x, at.z - H.z)) }; }
    }
    if (best) out[mid] = seen[id] = best;
  }
  return out;
}, [pick, Object.fromEntries(pick.map((id) => [id, regionOf(id)])), E.LOOK === '1']);
console.log(JSON.stringify(spots));

const shots = [];
for (const id of pick) {
  const M = MOODS[id], s = spots[id] && spots[id].look ? spots[id] : (E.SEED || '1') === '1' && M.at || spots[id]; if (!s) { console.log('no spot for', id); continue; }
  await p.evaluate((s) => { const m = window.__meadow; window.__mood.set(null); m.travelTo(s.x, s.z, s.fx, s.fz); m.camState.dist = s.look ? 10 : 12; m.camState.pitch = s.look ? 0.07 : 0.17; }, s);
  await p.waitForTimeout(14000);
  const today = await p.screenshot();
  await p.evaluate((M) => window.__mood.set(M), M);
  await p.waitForTimeout(2500);
  const mood = await p.screenshot();
  shots.push({ id, M, today: today.toString('base64'), mood: mood.toString('base64') });
  // side by side
  const q = await b.newPage({ viewport: { width: 1600, height: 500 } });
  await q.setContent(pair(shots.at(-1)));
  await q.screenshot({ path: OUT + 'mood-' + id + '.png', fullPage: true });
  await q.close();
  console.log('made', id);
}
// all of them on one sheet
const q = await b.newPage({ viewport: { width: 1600, height: 500 } });
await q.setContent('<body style="margin:0;background:#1d1d22">' + Object.keys(MOODS).filter((id) => existsSync(OUT + 'mood-' + id + '.png')).map((id) => `<img style="display:block" width="1600" src="data:image/png;base64,${readFileSync(OUT + 'mood-' + id + '.png').toString('base64')}">`).join('') + '</body>');
await q.screenshot({ path: OUT + 'moods-sheet.png', fullPage: true });
await b.close();

function pair(s, inner) {
  const cap = (t) => `<div style="font:600 18px system-ui;color:#eee;padding:8px 4px 6px">${t}</div>`;
  const html = `<div style="display:flex;gap:12px;padding:12px;background:#1d1d22;font-family:system-ui">
    <div>${cap(`${s.id}: today`)}<img width="780" src="data:image/png;base64,${s.today}"></div>
    <div>${cap(`${s.id}: ${s.M.name} <span style="font-weight:400;color:#aaa">(${s.M.note})</span>`)}<img width="780" src="data:image/png;base64,${s.mood}"></div></div>`;
  return inner ? html : `<body style="margin:0">${html}</body>`;
}
