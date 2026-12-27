// The sprays the heather and the dry shrub are made of (world/undergrowth.js), painted on a canvas: four to the picture, each growing up its quarter of it from the middle of the lower edge.
//   heather      thin stems close together, fine green needles on them below, above that small bells all round, paler toward the tip; one of its two sprays has stems still in green among them
//   dry shrub    grey twigs that fork and fork again, small silver-green leaves toward their ends (sagebrush; the dwarf willow of the tundra looks much the same); the other spray is all but bare
// They are painted with the trees' leaves, beside the page (world/alltrees.js).
import { mulberry32 } from '../core/math.js';
import { pixels } from './proctrees.js';

/** How large the picture is, across and down. */
const SIZE = 512;
const BELLS = [[184, 98, 164], [203, 128, 187], [162, 82, 146], [221, 158, 207], [196, 112, 176]], NEEDLE = [[62, 84, 40], [116, 138, 66]];
const SILVER = [[150, 165, 118], [178, 190, 146], [128, 146, 98], [198, 204, 166]], STRAW = [[180, 164, 116], [164, 150, 104], [203, 188, 140]];
const css = (c, k = 1) => `rgb(${c.map((q) => Math.max(0, Math.min(255, Math.round(q * k)))).join(',')})`, mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);

/** One drop: a bell, a needle or a small leaf, `long` and `wide`, its foot at (px, py), pointing along `a` (0 is up the picture). */
function drop(x, px, py, a, long, wide, c) {
  const dx = Math.sin(a), dy = -Math.cos(a); x.fillStyle = c; x.beginPath(); x.moveTo(px, py);
  x.quadraticCurveTo(px + dx * long * 0.45 - dy * wide, py + dy * long * 0.45 + dx * wide, px + dx * long, py + dy * long);
  x.quadraticCurveTo(px + dx * long * 0.45 + dy * wide, py + dy * long * 0.45 - dx * wide, px, py); x.fill();
}
/** A spray of heather in a square `C` wide; `green` (0..1): how many of its stems are not in bloom. */
function heather(x, C, r, green) {
  const n = 19, stems = Array.from({ length: n }, (_, i) => { const o = (i + 0.5) / n * 2 - 1 + (r() - 0.5) * 0.1; return { o, len: C * (0.95 - 0.26 * o * o) * (0.7 + 0.3 * r()), front: r(), from: 0.26 + 0.2 * r(), plain: r() < green }; }).sort((a, b) => a.front - b.front);
  for (const s of stems) {
    const k = 0.7 + 0.34 * s.front, N = Math.round(s.len / (C * 0.023)), at = []; let px = C / 2 + s.o * C * 0.15, py = C - 1, a = s.o * 0.3;
    for (let i = 0; i <= N; i++) { at.push([px, py, a]); a += (s.o * 0.62 - a) * 0.05 + (r() - 0.5) * 0.05; px += Math.sin(a) * s.len / N; py -= Math.cos(a) * s.len / N; }
    x.strokeStyle = css([104, 84, 58], k); x.lineWidth = C * 0.009; x.beginPath(); at.forEach(([u, v], i) => (i ? x.lineTo(u, v) : x.moveTo(u, v))); x.stroke();
    at.forEach(([u, v, d], i) => {
      const t = i / N, side = i % 2 ? 1 : -1;
      if (s.plain || t < s.from + 0.06) for (const q of [side, -side]) drop(x, u, v, d + q * (0.75 - 0.3 * t), C * (0.05 - 0.018 * t) * (0.8 + 0.4 * r()), C * 0.011, css(mix(...NEEDLE, Math.min(1, t * 1.5 + 0.25 * r())), k));
      if (!s.plain && t > s.from) for (const q of [side, -side, 0]) {
        const small = t > 0.86 ? 0.55 + (1 - t) * 3 : 1, c = mix(BELLS[Math.floor(r() * 5)], [236, 200, 224], Math.max(0, t - 0.7) * 1.4), w = d + q * (1.5 + 0.5 * r()) + (q ? 0 : (r() - 0.5) * 0.8), long = C * 0.036 * small * (0.8 + 0.4 * r());
        drop(x, u, v, w, long, C * 0.02 * small, css(c, k * (0.84 + 0.1 * r()))); drop(x, u + Math.sin(w) * long * 0.3, v - Math.cos(w) * long * 0.3 - C * 0.002, w, long * 0.6, C * 0.009 * small, css(mix(c, [255, 236, 248], 0.4), k));
      }
    });
  }
}
/** A spray of a dry shrub; `leafy` (0..1): how many of its places for a leaf carry one. */
function shrub(x, C, r, leafy, leaves) {
  const late = [];
  const shoot = (px, py, a, len, w, more) => {
    const n = Math.max(3, Math.round(len / (C * 0.062))); let side = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const t = i / n; a += (r() - 0.5) * 0.34 - a * 0.07; const qx = px + Math.sin(a) * len / n, qy = py - Math.cos(a) * len / n;
      x.strokeStyle = css(mix([104, 88, 66], [160, 146, 118], Math.min(1, t * 0.5 + (2 - more) * 0.35))); x.lineWidth = Math.max(C * 0.006, w * (1 - 0.65 * t)); x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy;
      if (more < 2 || t > 0.45) for (const q of [side, -side]) if (r() < leafy) late.push([px, py, a + q * (0.5 + 0.5 * r()), C * (0.05 + 0.026 * r()), C * 0.016, css(leaves[Math.floor(r() * leaves.length)], 0.76 + 0.34 * r())]);
      if (more && i && r() < 0.8) { shoot(px, py, a + side * (0.4 + 0.45 * r()), len * (1 - 0.6 * t) * (0.34 + 0.22 * r()), w * 0.6 * (1 - 0.4 * t), more - 1); side = -side; }
    }
    if (leafy > 0.3) late.push([px, py, a, C * 0.062, C * 0.016, css(leaves[0], 1.08)]);
  };
  for (const o of [-0.66, -0.22, 0.2, 0.64]) shoot(C / 2 + o * C * 0.05, C - 1, o, C * (0.8 - 0.2 * Math.abs(o)) * (0.9 + 0.1 * r()), C * 0.018, 2);
  for (const q of late) drop(x, ...q);
}
/** All four: heather in bloom, heather with some green, the dry shrub in leaf, the dry shrub all but bare. */
function paint(x) {
  const C = SIZE / 2, r = mulberry32(0x4EA7);
  [(q) => heather(q, C, r, 0.06), (q) => heather(q, C, r, 0.4), (q) => shrub(q, C, r, 0.85, SILVER), (q) => shrub(q, C, r, 0.22, STRAW)].forEach((draw, i) => {
    x.save(); x.translate((i % 2) * C, (i >> 1) * C); x.beginPath(); x.rect(2, 2, C - 4, C - 3); x.clip(); x.lineCap = 'round'; x.lineJoin = 'round'; draw(x); x.restore();
  });
}
/** The picture of them, ready for use. (What is not painted has the mean colour of its quarter: never seen, but the small copies of the picture mix it in, and went dark about every leaf.) */
export function heathSprays() {
  const S = SIZE, C = S / 2, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d', { willReadFrequently: true }); paint(x);
  const d = x.getImageData(0, 0, S, S).data;
  for (let q = 0; q < 4; q++) {
    const each = (fn) => { for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) fn(((j + (q >> 1) * C) * S + i + (q % 2) * C) * 4); }, sum = [0, 0, 0, 0];
    each((o) => { if (d[o + 3] > 200) { for (let e = 0; e < 3; e++) sum[e] += d[o + e]; sum[3]++; } });
    each((o) => { if (d[o + 3] < 10) { for (let e = 0; e < 3; e++) d[o + e] = sum[e] / sum[3]; d[o + 3] = 0; } });
  }
  return pixels(new Uint8Array(d.buffer), S, S);
}
