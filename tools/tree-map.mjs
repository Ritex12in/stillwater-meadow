// Dev tool: how the trees are spread, seen from above: every wild tree within R metres of home (world/wilds.js
// growSquare), a dot coloured by its family and sized by its size, over the land (water blue, the rest by
// height). And a number for how much the kinds keep together: the share of trees whose nearest neighbour is
// of the same family (all mixed at random would give about the sum of the squares of each family's share;
// pure stands give near 1). Needs `npm run dev`.
//   SEED=1 R=700 TAG=before node tools/tree-map.mjs   -> e:/Games/_assets/previews/tree-map-<tag>.png
import { chromium } from 'playwright';
import fs from 'node:fs';
const E = process.env, R = +(E.R || 700), PX = 1100;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear#12');
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 240000 });
const out = await p.evaluate(async ([R, PX, CX, CZ]) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n));
  const W = await import(url('/src/world/wilds.js')), S = await import(url('/src/core/shape.js'));
  const H = { x: CX === '' ? S.HOME.x : +CX, z: CZ === '' ? S.HOME.z : +CZ }, sq = 57.6, trees = [];
  for (let iz = Math.floor((H.z - R) / sq); iz <= Math.floor((H.z + R) / sq); iz++) for (let ix = Math.floor((H.x - R) / sq); ix <= Math.floor((H.x + R) / sq); ix++)
    for (const t of W.growSquare(ix, iz)) if (Math.abs(t.x - H.x) < R && Math.abs(t.z - H.z) < R) trees.push(t);
  const COL = { pine: '#1f4d2b', slimpine: '#2f6b3a', common: '#7cc24a', maple: '#e0a030', birch: '#f2f2f2', normal: '#b8e070', blossom: '#ff7fb0', giant: '#4a2f80', willow: '#40c0c0', oak: '#7a4a20', japanesemaple: '#e0201a', cloudpine: '#0f8070', baobab: '#c8a070', acacia: '#c0c040', wisteria: '#9060f0', bamboo: '#50f050', deadtree: '#505050' };
  const cv = document.createElement('canvas'); cv.width = PX + 260; cv.height = PX; const x = cv.getContext('2d'), k = PX / (2 * R);
  // the land: water, and height as grey-green
  const img = x.createImageData(PX, PX);
  for (let j = 0; j < PX; j += 2) for (let i = 0; i < PX; i += 2) {
    const wx = H.x - R + i / k, wz = H.z - R + j / k, h = S.height(wx, wz), water = S.lakeT(wx, wz) < 1 || h < 0.2 || (S.riverNear(wx, wz) && S.riverNear(wx, wz).d < S.riverNear(wx, wz).w / 2);
    const c = water ? [70, 120, 190] : [Math.min(255, 150 + h * 0.6), Math.min(255, 160 + h * 0.5), Math.min(255, 130 + h * 0.6)];
    for (const [a, bb] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const o = ((j + bb) * PX + i + a) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255; }
  }
  x.putImageData(img, 0, 0);
  const count = {}, from = {};
  for (const t of trees) {
    count[t.family] = (count[t.family] || 0) + 1;
    if (t.from) { const k = t.from + ':' + t.family; from[k] = (from[k] || 0) + 1; }
    x.fillStyle = COL[t.family] || '#000'; x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 0.6;
    x.beginPath(); x.arc((t.x - H.x + R) * k, (t.z - H.z + R) * k, Math.max(1.5, 1.6 * t.s * k * 2.2), 0, Math.PI * 2); x.fill(); x.stroke();
  }
  x.fillStyle = '#fff'; x.fillRect(PX, 0, 260, PX); x.font = '15px sans-serif';
  Object.entries(count).sort((a, b) => b[1] - a[1]).forEach(([f, n], i) => { x.fillStyle = COL[f] || '#000'; x.fillRect(PX + 14, 18 + i * 24, 16, 16); x.strokeStyle = '#000'; x.strokeRect(PX + 14, 18 + i * 24, 16, 16); x.fillStyle = '#000'; x.fillText(f + '  ' + n, PX + 38, 31 + i * 24); });
  x.fillStyle = '#000'; x.beginPath(); x.arc(R * k, R * k, 6, 0, Math.PI * 2); x.fill(); // (home)
  // how much the kinds keep together
  const grid = new Map(), G = 20, key = (a, c) => a + ':' + c;
  trees.forEach((t, i) => { const kk = key(Math.floor(t.x / G), Math.floor(t.z / G)); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(i); });
  let same = 0, n = 0;
  trees.forEach((t, i) => {
    let best = -1, bd = Infinity; const gx = Math.floor(t.x / G), gz = Math.floor(t.z / G);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const j of grid.get(key(gx + dx, gz + dz)) || []) { if (j === i) continue; const d = (trees[j].x - t.x) ** 2 + (trees[j].z - t.z) ** 2; if (d < bd) { bd = d; best = j; } }
    if (best >= 0) { n++; if (trees[best].family === t.family) same++; }
  });
  const shares = Object.values(count).map((c) => c / trees.length), random = shares.reduce((a, s) => a + s * s, 0);
  const sizes = trees.map((t) => t.s).sort((a, b) => a - b);
  return { png: cv.toDataURL('image/png'), trees: trees.length, count, from, sameNeighbour: +(same / n).toFixed(3), ifRandom: +random.toFixed(3), sizes: [sizes[Math.floor(sizes.length * 0.1)], sizes[Math.floor(sizes.length * 0.5)], sizes[Math.floor(sizes.length * 0.9)]].map((v) => +v.toFixed(2)) };
}, [R, PX, E.X || '', E.Z || '']);
const file = 'e:/Games/_assets/previews/tree-map' + (E.TAG ? '-' + E.TAG : '') + '.png';
fs.writeFileSync(file, Buffer.from(out.png.split(',')[1], 'base64'));
console.log(file, JSON.stringify({ from: out.from, trees: out.trees, sameNeighbour: out.sameNeighbour, ifRandom: out.ifRandom, sizes10_50_90: out.sizes, count: out.count }));
await b.close();
