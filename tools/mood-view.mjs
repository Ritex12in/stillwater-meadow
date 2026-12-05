// Dev tool: pictures of a mood for each region (needs `npm run dev`). Each picture is one view twice: as the world
// looks today, and with that region's proposed mood laid over it in the page: the sky, the haze and the light turned
// toward the mood's colours (at the brightness they already have, so the hour still shows), a colour grade, and motes
// drifting in the air. Nothing in the game is changed; this only shows what a mood could look like.
// Pictures to e:/Games/_assets/previews/moods/ (mood-<region>.png, side by side, and moods-sheet.png, all of them).
//   node tools/mood-view.mjs                 (SEED=1, HOUR=16, ONLY=meadow,desert to pick some)
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'fs';
const E = process.env, OUT = 'e:/Games/_assets/previews/moods/', HOUR = E.HOUR || '16';

// each mood: sky top and horizon, haze, sun and fill light (hex, how far toward it, 0..1), how near the haze
// closes in, the sun's strength, a colour grade (CSS filter on the picture) and the motes in the air
const MOODS = {
  meadow: { name: 'Honey afternoon', note: 'warm low light, honey haze, pollen drifting', k: 0.85,
    top: '#8db6e6', horizon: '#ffdca6', fog: '#f1d39f', sun: '#ffd49a', hemiSky: '#ffe6c0', hemiGround: '#b8985a', near: 0.9, far: 0.85, sunI: 1.1,
    grade: 'saturate(1.2) sepia(0.16) contrast(1.06)', motes: { color: '#fff0b0', n: 420, size: 0.09, r: 28 } },
  heath: { name: 'Moorland mist', note: 'soft white mist closing in, pale sun, muted gold', k: 0.88,
    top: '#aab8ca', horizon: '#e8ded2', fog: '#dcd4ca', sun: '#fff0dc', hemiSky: '#ebe4dc', hemiGround: '#7e6c5c', near: 0.12, far: 0.3, sunI: 0.8,
    grade: 'saturate(0.85) contrast(0.96) brightness(1.03)', motes: { color: '#ffffff', n: 160, size: 0.07, r: 24 } },
  desert: { name: 'Rose heat', note: 'apricot and rose haze, long warm light, dust in the air', k: 0.85,
    top: '#93a8dc', horizon: '#ffbf98', fog: '#f0b08a', sun: '#ffbb80', hemiSky: '#ffd6b6', hemiGround: '#c27a50', near: 0.8, far: 0.75, sunI: 1.12,
    grade: 'saturate(1.2) sepia(0.12) hue-rotate(-8deg) contrast(1.06)', motes: { color: '#ffd2a0', n: 260, size: 0.06, r: 30 } },
  snow: { name: 'Crystal cold', note: 'deep blue sky, clear far views, glitter in the air', k: 0.88,
    top: '#4a82d6', horizon: '#cfe3ff', fog: '#b8d3f4', sun: '#fff3de', hemiSky: '#d6e6ff', hemiGround: '#7f8fb0', near: 1.5, far: 1.6, sunI: 1.05,
    grade: 'saturate(1.1) contrast(1.12) hue-rotate(6deg)', motes: { color: '#ffffff', n: 380, size: 0.05, r: 26 } },
  swamp: { at: { x: -292.6, z: -270.4, fx: -342.6, fz: -270.4 }, // (a river through bamboo, seed 1: the search finds shores and thickets)
    name: 'Green gloom', note: 'low teal fog, dim light, glowing spores', k: 0.9,
    top: '#7c9a98', horizon: '#a6c2ae', fog: '#8caf9e', sun: '#e6efc6', hemiSky: '#b6cfbf', hemiGround: '#3c503e', near: 0.2, far: 0.38, sunI: 0.65,
    grade: 'saturate(0.9) hue-rotate(12deg) brightness(0.92) contrast(1.05)', motes: { color: '#d6ff86', n: 140, size: 0.16, r: 22 } },
  lush: { name: 'Emerald light', note: 'green-gold air under the trees, sunlit dust', k: 0.85,
    top: '#6fb0dc', horizon: '#dff0b8', fog: '#b8dca0', sun: '#ffe8a0', hemiSky: '#def0c6', hemiGround: '#46682e', near: 0.4, far: 0.55, sunI: 1.1,
    grade: 'saturate(1.28) contrast(1.08)', motes: { color: '#fffbe0', n: 300, size: 0.06, r: 22 } },
};
const pick = E.ONLY ? E.ONLY.split(',') : Object.keys(MOODS);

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
  const [T, R, ST, SKY, L, W] = await Promise.all(['/.vite/deps/three.js', '/src/core/render.js', '/src/core/state.js', '/src/world/sky.js', '/src/world/lights.js', '/src/world/water.js'].map(imp));
  const lum = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, tmp = new T.Color();
  const toward = (c, hex, k, lift = 1.05) => { tmp.set(hex); c.lerp(tmp.multiplyScalar(Math.min(1.7, (lum(c) + 0.03) / lum(tmp) * lift)), k); };
  // the motes: points about the camera, drifting slowly
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  { const g = dot.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const motes = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: new T.CanvasTexture(dot), transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, fog: false }));
  motes.visible = false; motes.frustumCulled = false; R.scene.add(motes);
  window.__mood = { m: null, set(m) {
    this.m = m; document.getElementById('world').style.filter = m ? m.grade : '';
    let v = document.getElementById('__vig'); if (!v) { v = document.createElement('div'); v.id = '__vig'; v.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;background:radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 55%, rgba(20,14,10,0.38) 100%)'; document.documentElement.appendChild(v); } v.style.display = m ? 'block' : 'none';
    motes.visible = !!m; if (!m) return;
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
  });
});

// a spot for each region: the nearest stretch of it (outward from home) that is well inside the region all about,
// on gentle ground, looking the way that shows most of the region with the ground falling away (a view with distance)
const spots = await p.evaluate(async (pick) => {
  const m = window.__meadow, url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), S = await import(url('/src/core/shape.js'));
  const look = (x, z) => { const h = S.height(x, z), wet = S.moistAt(x, z), cold = S.coldAt(x, z, h), b = S.biomesAt(x, z, h), snow = S.snowOf(S.snowCold(cold, wet)), dry = S.dryOf(wet), lush = S.lushOf(wet), grove = S.groveAt(x, z), cliffs = S.cliffsAt(x, z);
    const other = Math.max(b.desert, b.swamp, b.enchanted, b.volcanic, b.plains, b.beach);
    return { meadow: snow + dry + lush < 0.1 && grove < 0.3 && cliffs < 0.2 && other < 0.2 ? 1 : 0, heath: dry * (b.desert < 0.2 && snow < 0.1 && cliffs < 0.2 && grove < 0.1 && other < 0.2 ? 1 : 0), desert: b.desert * dry * (grove < 0.1 && h < 50 ? 1 : 0), // (sand is drawn only below 55 to 110 m: world/terrain.js; higher, a desert looks like a meadow)
 snow: (S.snowCold(cold, wet) > 0.72 ? 1 : 0) * (cliffs < 0.2 ? 1 : 0), swamp: b.swamp, // (snow that lies all year, not only in winter)
 lush: lush * (snow < 0.1 && grove < 0.3 && other < 0.3 ? 1 : 0) }; };
  const H = m.home, out = {};
  for (const id of pick) {
    const inside = (x, z, k = 0.85) => look(x, z)[id] > k;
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
    if (best) out[id] = best;
  }
  return out;
}, pick);
console.log(JSON.stringify(spots));

const shots = [];
for (const id of pick) {
  const M = MOODS[id], s = (E.SEED || '1') === '1' && M.at || spots[id]; if (!s) { console.log('no spot for', id); continue; }
  await p.evaluate((s) => { const m = window.__meadow; window.__mood.set(null); m.travelTo(s.x, s.z, s.fx, s.fz); m.camState.dist = 12; m.camState.pitch = 0.17; }, s);
  await p.waitForTimeout(14000);
  const today = await p.screenshot();
  await p.evaluate((M) => window.__mood.set(M), M);
  await p.waitForTimeout(1500);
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
