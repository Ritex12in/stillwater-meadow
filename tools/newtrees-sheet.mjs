// Dev tool: pictures of the new kinds of tree grown from code (src/world/newtrees.js, tools/studio/newtrees.html):
// one of each side by side, then for each kind five in a row, one near its crown, and its leaf picture. Needs `npm run dev`.
//   VIEWS=close,atlas SHEET=0 KINDS=Oak node tools/newtrees-sheet.mjs   (only those views, no overview)
//   node tools/newtrees-sheet.mjs            -> e:/Games/_assets/previews/newtrees.png, newtrees-<kind>.png
//   KINDS=Oak,Bamboo node tools/newtrees-sheet.mjs   (only those, and the sheet)
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => { if (!/atlas only/.test(e.message)) console.log('ERR', e.message); });
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
const all = ['Oak', 'JapaneseMaple', 'Ginkgo', 'CloudPine', 'Cypress', 'Baobab', 'Acacia', 'Wisteria', 'Bamboo', 'DeadTree'];
const kinds = process.env.KINDS ? process.env.KINDS.split(',') : all;
// VIEWS: row (five of a kind), close (near one crown), atlas (its leaf picture)
const views = (process.env.VIEWS || 'row,close,atlas').split(',');
const jobs = [[null, 'row'], ...kinds.flatMap((k) => views.map((v) => [k, v]))].filter(([k, v]) => (k || process.env.SHEET !== '0') && !(k === 'DeadTree' && v === 'atlas'));
for (const [k, v] of jobs) {
  await p.goto('http://127.0.0.1:8080/tools/studio/newtrees.html' + (k ? '?kind=' + k + (v === 'row' ? '' : '&' + v + '=1') : ''));
  await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  const out = 'e:/Games/_assets/previews/newtrees' + (k ? '-' + k.toLowerCase() + (v === 'row' ? '' : '-' + v) : '') + '.png';
  await p.screenshot({ path: out });
  console.log(out, JSON.stringify(await p.evaluate(() => window.__info)));
}
await b.close();
