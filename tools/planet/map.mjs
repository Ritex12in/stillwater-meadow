// Maps of planets and their climates, by the game's own model (src/core/planet.js): node tools/planet/map.mjs <out.png> seed [seed ...]
// or, the rules put to the test on Earth itself: node tools/planet/map.mjs <out.png> earth <land.geojson> (coastlines: Natural Earth's ne_110m_land)
import { writeFileSync, readFileSync } from 'node:fs'; import { deflateSync, crc32 } from 'node:zlib';
import { climate, koppen, LAPSE } from '../../src/core/climate.js'; import { LW, LH, CW, CH } from '../../src/core/planet.js'; import { makePlanet } from '../../src/core/seedcheck.js'; import { rowLat, colLon } from '../../src/core/globe.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), RAD = Math.PI / 180;
export const COLOR = { Af: [18, 92, 46], Am: [30, 116, 58], Aw: [160, 176, 72], BWh: [232, 190, 112], BWk: [214, 190, 148], BSh: [212, 178, 84], BSk: [196, 186, 110], Cs: [142, 160, 66], Cw: [104, 160, 70], Cf: [84, 156, 72], Da: [92, 140, 80], Dc: [52, 104, 84], ET: [168, 172, 156], EF: [244, 248, 252] };
export const group = (k) => (k[0] === 'C' ? k.slice(0, 2) : k[0] === 'D' ? (k[2] === 'c' ? 'Dc' : 'Da') : k);
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; };
export function png(file, w, h, px) { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); const hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2; writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])); }
/** Earth's land and its great ranges, on the planet's own grids. */
function earth(file) {
  const g = JSON.parse(readFileSync(file)), elev = new Float32Array(LW * LH).fill(-4000), rings = g.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
  // [lon, lat, lon, lat, half width in degrees, metres], by hand
  const R = [[-125, 58, -108, 38, 5, 2000], [-108, 38, -100, 19, 4, 1900], [-78, 5, -78, -8, 2.5, 3000], [-76, -10, -67, -18, 3.5, 3800], [-68, -20, -71, -45, 2.2, 3300], [72, 36, 98, 29, 5, 4600], [80, 40, 100, 38, 4, 2600], [45, 37, 60, 32, 4, 1500], [37, 13, 38, 6, 3, 2100], [30, 0, 36, -12, 3, 1300], [24, -30, 29, -27, 3, 1400], [6, 46, 14, 47, 1.5, 1900], [-5, 32, 3, 35, 2, 1400], [147, -37, 151, -28, 1.5, 800], [90, 50, 110, 55, 5, 1300], [130, 62, 150, 65, 5, 1000], [138, -4, 146, -7, 1.5, 2300], [77, 9, 74, 20, 1.2, 1000], [100, 27, 106, 25, 3, 1900], [170, -44, 172, -42, 1.2, 1500]];
  for (let j = 0; j < LH; j++) {
    const y = rowLat(j, LH), xs = []; for (const poly of rings) for (const r of poly) for (let k = 0; k < r.length - 1; k++) { const [x1, y1] = r[k], [x2, y2] = r[k + 1]; if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1)); }
    xs.sort((a, b) => a - b); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = 0; i < LW; i++) {
      const x = colLon(i, LW); if (x <= xs[q] || x >= xs[q + 1]) continue; let h = y < -66 || (x > -52 && x < -28 && y > 62 && y < 81) ? 2300 : 250; // (the two ice sheets)
      for (const [a, b, c, d, w, m] of R) { const t = clamp(((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1), e = Math.hypot(x - a - t * (c - a), y - b - t * (d - b)) / w; h = Math.max(h, m * Math.exp(-e * e)); } elev[j * LW + i] = h;
    }
  }
  const land2 = new Float32Array(CW * CH), elev2 = new Float32Array(CW * CH);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { let a = 0, b = 0; for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const e = elev[(j * 2 + q) * LW + i * 2 + p]; if (e > 0) { a++; b += e; } } land2[j * CW + i] = a / 4; elev2[j * CW + i] = a ? b / 4 : -4000; }
  const M = climate(land2, elev2, CW, CH); return { elev, land2, elev2, T: M.T, P: M.P, fire: [], plates: '-', share: 0.29, lands: [] };
}
/** The class of a cell of the land's grid, at its own height. */
const classAt = (G, i, j) => { const n = Math.floor(j / 2) * CW + Math.floor(i / 2), h = Math.max(0, G.elev2[n]) * LAPSE; return koppen(G.T.map((t) => t[n] - h), G.P.map((p) => p[n]), j < LH / 2); };
export function draw(px, SW, ox, oy, G, z) {
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= LW * z || y >= LH * z) return; const o = ((oy + y) * SW + ox + x) * 3; for (let k = 0; k < 3; k++) px[o + k] = clamp(c[k], 0, 255); };
  for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) {
    const n = j * LW + i, e = G.elev[n], c2 = Math.floor(j / 2) * CW + Math.floor(i / 2); let c;
    if (e > 0) { const l = clamp(1 + (e - G.elev[j * LW + (i + 1) % LW]) / 1800, 0.65, 1.3); c = COLOR[group(classAt(G, i, j))].map((v) => v * l); }
    else { const t = G.T.reduce((s, a) => s + a[c2], 0) / 12, d = clamp(-e / 3000, 0, 1); c = t < -5 ? [214, 230, 242] : [96 - 66 * d, 158 - 82 * d, 190 - 64 * d]; }
    for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) put(i * z + x, j * z + y, j % 30 === 0 && y === 0 && (i * z + x) % 6 < 2 ? c.map((v) => v * 0.6) : c);
  }
  for (const n of G.fire) for (let a = -2; a <= 2; a++) for (let b = Math.abs(a) - 2; b <= 2 - Math.abs(a); b++) put((n % LW) * z + b, Math.floor(n / LW) * z + a, [220, 40, 20]);
  if (G.home) { const x = Math.floor((G.home.lon + 180) * z), y = Math.floor((90 - G.home.lat) * z); for (let k = -5; k <= 5; k++) { put(x + k, y, [255, 0, 200]); put(x, y + k, [255, 0, 200]); } }
}
const PLACES = [['Sahara', 10, 23, 'BW'], ['Arabia', 47, 22, 'BW'], ['Gobi', 105, 42, 'B'], ['Australia, middle', 130, -25, 'B'], ['Atacama', -70, -23, 'BW'], ['Namib', 15, -23, 'B'], ['Kalahari', 22, -24, 'B'], ['Nevada', -116, 39, 'B'], ['Patagonia', -68, -45, 'B'], ['Amazon', -62, -4, 'A'], ['Congo', 22, 0, 'A'], ['Borneo', 114, 1, 'A'], ['India, middle', 79, 21, 'A|C'], ['Sahel', 5, 12, 'BS|A'], ['Rome', 12.5, 42.5, 'C'], ['Paris', 2.5, 48.5, 'C'], ['Moscow', 37, 55, 'D'], ['Siberia', 110, 62, 'D'], ['Great Plains', -101, 44, 'B|D'], ['New York', -75, 41.5, 'C|D'], ['Shanghai', 119, 31, 'C'], ['Tibet', 88, 33, 'E'], ['Greenland', -40, 72, 'E'], ['Antarctica', 60, -80, 'E'], ['Quebec', -72, 50, 'D'], ['Buenos Aires', -60, -35, 'C'], ['Kazakhstan', 67, 47, 'B|D'], ['Serengeti', 34, -4, 'A|B|C'], ['Florida', -81.5, 28, 'C|A'], ['Alaska', -152, 65, 'D|E']];
if (process.argv[1].endsWith('map.mjs')) {
  const [out, ...a] = process.argv.slice(2), real = a[0] === 'earth', t0 = Date.now(), list = real ? [earth(a[1])] : a.map((s) => makePlanet(+s)), ms = Math.round((Date.now() - t0) / list.length);
  const z = list.length > 1 ? 2 : 4, cols = list.length > 1 ? 2 : 1, rows = Math.ceil(list.length / cols), SW = cols * (LW * z + 6), SH = rows * (LH * z + 6), px = Buffer.alloc(SW * SH * 3, 20);
  list.forEach((G, k) => {
    draw(px, SW, (k % cols) * (LW * z + 6) + 3, Math.floor(k / cols) * (LH * z + 6) + 3, G, z);
    const n = {}; let all = 0; for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) if (G.elev[j * LW + i] > 0) { const w = Math.cos(rowLat(j, LH) * RAD), g = classAt(G, i, j)[0]; n[g] = (n[g] || 0) + w; all += w; }
    console.log(`${real ? 'Earth' : 'seed ' + a[k]}: ${G.plates} plates, ${(G.share * 100).toFixed(0)}% land, ${G.lands.filter((x) => x.area > 0.01).length} continents, ${G.lands.filter((x) => x.area <= 0.01).length} islands, ${G.fire.length} volcanoes; climates ${'ABCDE'.split('').map((g) => g + ' ' + Math.round(100 * (n[g] || 0) / all) + '%').join(', ')}; ${ms} ms${G.home ? `; home ${G.home.lat}, ${G.home.lon}` : ''}`);
    if (real) { let ok = 0; for (const [nm, lo, la, want] of PLACES) { const i = Math.floor(lo + 180), j = Math.floor(90 - la), q = Math.floor(j / 2) * CW + Math.floor(i / 2), g = G.elev[j * LW + i] > 0 ? classAt(G, i, j) : 'sea', hit = want.split('|').some((w) => g.startsWith(w)); ok += hit; const T = G.T.map((x) => x[q]); console.log(`${hit ? ' ' : 'X'} ${nm.padEnd(18)} ${g.padEnd(4)} (Earth ${want})  ${Math.min(...T).toFixed(0)} to ${Math.max(...T).toFixed(0)} °C, ${Math.round(G.P.reduce((s, x) => s + x[q], 0))} mm`); } console.log(`${ok} of ${PLACES.length} places right`); }
  });
  png(out, SW, SH, px);
}
