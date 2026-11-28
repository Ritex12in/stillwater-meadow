// Dev tool: how far a picture of the game is from the owner's picture of the cherry blossom valley, as
// one number (docs/endless-world.md, "The difference"). Both are laid on a grid of 32 x 18 squares, each
// square its mean colour; the difference is the mean of |red| + |green| + |blue| apart over the squares,
// as a share of the most it could be (0% the same, 100% black against white). Also the same on a
// coarser grid (8 x 5: the big shapes only) and the hues' shares apart (tools/hue-count.mjs's bins).
//   node tools/picture-diff.mjs <picture> [<picture> ...]      MIRROR=1 flips ours left to right first
//   REF=<picture> to compare against another. GRID=1 also writes <picture>-grid.png: the two grids side by side, and where they differ.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
const REF = process.env.REF || 'e:/Games/_assets/reference/blossom-valley-target.png', data = (f) => 'data:image/png;base64,' + readFileSync(f).toString('base64');
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage();
for (const f of process.argv.slice(2)) {
  const r = await p.evaluate(async ([ref, ours, mirror, grid]) => {
    const load = async (u) => { const im = new Image(); im.src = u; await im.decode(); return im; };
    const A = await load(ref), B = await load(ours);
    const cells = (im, w, h, flip) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (flip) { g.translate(w, 0); g.scale(-1, 1); }
      // (through a middle size first, so each square is a true mean and not a few sampled pixels)
      const m = Object.assign(document.createElement('canvas'), { width: w * 8, height: h * 8 }), mg = m.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(im, 0, 0, w * 8, h * 8); g.drawImage(m, 0, 0, w, h); return { d: g.getImageData(0, 0, w, h).data, c }; };
    const diff = (w, h) => { const a = cells(A, w, h, false).d, o = cells(B, w, h, mirror).d; let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - o[i]) + Math.abs(a[i + 1] - o[i + 1]) + Math.abs(a[i + 2] - o[i + 2]); return s / (w * h * 3 * 255); };
    const hues = (im) => { const d = cells(im, 320, 180, false).d, bins = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < d.length; i += 4) { const R = d[i] / 255, G = d[i + 1] / 255, Bl = d[i + 2] / 255, v = Math.max(R, G, Bl), m = Math.min(R, G, Bl), s = v ? (v - m) / v : 0; let hue = 0; if (v > m) { hue = v === R ? ((G - Bl) / (v - m)) % 6 : v === G ? (Bl - R) / (v - m) + 2 : (R - G) / (v - m) + 4; hue = (hue * 60 + 360) % 360; } bins[s < 0.12 || v < 0.15 ? 6 : hue >= 285 && hue < 350 ? 0 : hue >= 350 || hue < 40 ? 1 : hue < 70 ? 2 : hue < 170 ? 3 : hue < 250 ? 4 : 5]++; } return bins.map((q) => q / (320 * 180)); };
    const ha = hues(A), hb = hues(B); let hd = 0; for (let i = 0; i < 7; i++) hd += Math.abs(ha[i] - hb[i]);
    let png = null;
    if (grid) { const c = Object.assign(document.createElement('canvas'), { width: 1920, height: 360 }), g = c.getContext('2d'); g.imageSmoothingEnabled = false; const ca = cells(A, 32, 18, false), cb = cells(B, 32, 18, mirror); g.drawImage(ca.c, 0, 0, 640, 360); g.drawImage(cb.c, 640, 0, 640, 360);
      // (and a third: where they differ, white the most: a square's difference three times over)
      for (let i = 0; i < 32 * 18; i++) { const e = (Math.abs(ca.d[i * 4] - cb.d[i * 4]) + Math.abs(ca.d[i * 4 + 1] - cb.d[i * 4 + 1]) + Math.abs(ca.d[i * 4 + 2] - cb.d[i * 4 + 2])) / 3; g.fillStyle = `rgb(${Math.min(255, e * 3)},${Math.min(255, e * 3)},${Math.min(255, e * 3)})`; g.fillRect(1280 + (i % 32) * 20, Math.floor(i / 32) * 20, 20, 20); }
      png = c.toDataURL('image/png'); }
    return { fine: diff(32, 18), coarse: diff(8, 5), hue: hd / 2, png };
  }, [data(REF), data(f), !!process.env.MIRROR, !!process.env.GRID]);
  if (r.png) writeFileSync(f.replace(/\.png$/, '-grid.png'), Buffer.from(r.png.split(',')[1], 'base64'));
  console.log(basename(f).padEnd(30), `difference ${(r.fine * 100).toFixed(1)}%  ·  big shapes ${(r.coarse * 100).toFixed(1)}%  ·  hues ${(r.hue * 100).toFixed(1)}%`);
}
await b.close();
