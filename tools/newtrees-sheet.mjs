// Dev tool: pictures of the new kinds of tree grown from code (src/world/newtrees.js, tools/studio/newtrees.html):
// one of each side by side, then five of each kind. Needs `npm run dev`.
//   node tools/newtrees-sheet.mjs            -> e:/Games/_assets/previews/newtrees.png, newtrees-<kind>.png
//   KINDS=Oak,Bamboo node tools/newtrees-sheet.mjs   (only those, and the sheet)
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
const all = ['Oak', 'JapaneseMaple', 'Ginkgo', 'CloudPine', 'Cypress', 'Baobab', 'Acacia', 'Wisteria', 'Bamboo', 'DeadTree'];
const kinds = process.env.KINDS ? process.env.KINDS.split(',') : all;
for (const k of [null, ...kinds]) {
  await p.goto('http://127.0.0.1:8080/tools/studio/newtrees.html' + (k ? '?kind=' + k : ''));
  await p.waitForFunction(() => window.__ready, null, { timeout: 120000 });
  const out = 'e:/Games/_assets/previews/newtrees' + (k ? '-' + k.toLowerCase() : '') + '.png';
  await p.screenshot({ path: out });
  console.log(out, JSON.stringify(await p.evaluate(() => window.__info)));
}
await b.close();
