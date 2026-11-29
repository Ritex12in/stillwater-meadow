// Dev tool: the one picture the cherry blossom valley is judged by (docs/endless-world.md, "The target
// shot"): the grove's heart nearest home, from low on the stream's bank below the garden bridge,
// looking up the stream at the bridge, the falls and the pagodas, the boy out of the frame, as the
// owner's picture is taken (e:/Games/_assets/reference/blossom-valley-target.png). Needs `npm run dev`.
//   node tools/target-view.mjs                 -> e:/Games/_assets/previews/target.png (and target-pair.png, beside the owner's picture)
//   TAG=r1 HOUR=17.5 D=2 SIDE=-1 EYE=1.6 UP=9 FOV=55 SEED=1 node tools/target-view.mjs
//   HEART=2: the third heart from home instead of the nearest (each heart is its own: core/shape.js heartShape `ch`)
// D: metres back from the seat of the view along the stream; SIDE: metres across it; EYE: the camera's
// height over the ground; UP: how far above the fall's foot it looks; AT: metres out from the fall it looks at.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
const E = process.env, num = (k, d) => (E[k] === undefined ? d : +E[k]);
const tag = E.TAG ? '-' + E.TAG : '', OUT = 'e:/Games/_assets/previews/target' + tag + '.png';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => console.log('ERR', e.message));
p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 300)); });
await p.goto('http://127.0.0.1:8080/?seed=' + (E.SEED || 1) + '&weather=clear' + (E.Q ? '&' + E.Q : '') + '#' + (E.HOUR || 17.5));
await p.waitForFunction(() => window.__meadow && window.__meadow.player, null, { timeout: 150000 });
await p.waitForTimeout(3000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#world) { display: none !important; }' });
const info = await p.evaluate(async (o) => {
  const url = (n) => performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes(n)), imp = (n) => import(url(n));
  const [S, ST, R, PL, Q] = await Promise.all(['/src/core/shape.js', '/src/core/state.js', '/src/core/render.js', '/src/characters/player.js', '/src/systems/quality.js'].map(imp));
  const H = S.HOME, s = S.sitesNear(H.x, H.z, 12000, 'heart')[o.HEART]; if (!s) return null;
  const r = S.riversNear(s.x, s.z, 200).find((q) => q.heart), lipI = Array.from(r.fall).indexOf(1);
  const fx = Math.cos(s.th), fz = Math.sin(s.th), fall = [r.x[lipI], r.z[lipI]];
  // (the seat of the heart's view, core/shape.js heartSeat: by the great cherry past the stream's end; D and SIDE move it, along the stream and across)
  const V = S.heartSeat(s), at = [V.seat.x + V.ux * o.D + V.uz * o.SIDE, V.seat.z + V.uz * o.D - V.ux * o.SIDE], to = [fall[0] + V.ux * o.AT, fall[1] + V.uz * o.AT];
  if (o.ULTRA) Q.setQuality('ultra');
  const m = window.__meadow;
  // the boy stands by the camera (the land, the trees and the animals are drawn round him), out of the frame
  let px = at[0] + fx * 4, pz = at[1] + fz * 4; for (let k = 0; k < 30 && !S.walkable(px, pz); k++) { px += fx * 2; pz += fz * 2; }
  m.travelTo(px, pz, to[0], to[1]);
  const pos = [at[0], S.groundAt(at[0], at[1]) + o.EYE, at[1]], look = [to[0], S.groundAt(to[0], to[1]) + o.UP, to[1]];
  ST.hooks.camera.unshift((dt, camTarget) => {
    R.camera.position.set(pos[0], pos[1], pos[2]); R.camera.lookAt(look[0], look[1], look[2]);
    if (R.camera.fov !== o.FOV) { R.camera.fov = o.FOV; R.camera.updateProjectionMatrix(); }
    camTarget.set(look[0], look[1], look[2]);
    if (PL.hero) PL.hero.root.visible = false;
    return true;
  });
  return { heart: [Math.round(s.x), Math.round(s.z)], ch: s.ch && { kind: s.ch.kind, palette: s.ch.palette, fallW: s.ch.fallW, falls: s.ch.falls, rise: Math.round(s.ch.rise), crag: s.ch.crag, pagodas: S.heartLayout(s).show.filter(Boolean).length, steps: s.ch.steps, peak: !!S.peakOf(s) }, pos: pos.map((v) => +v.toFixed(1)), look: look.map((v) => +v.toFixed(1)) };
}, { HEART: num('HEART', 0), D: num('D', 0), SIDE: num('SIDE', 0), EYE: num('EYE', 1.4), UP: num('UP', 9), AT: num('AT', 6), FOV: num('FOV', 55), ULTRA: E.ULTRA !== '0' });
if (!info) { console.log('no heart near home'); await b.close(); process.exit(0); }
await p.waitForTimeout(num('WAIT', 9000));
await p.screenshot({ path: OUT });
await b.close();
console.log(OUT, JSON.stringify(info));
// beside the owner's picture, and both counted by hue
try {
  const FF = execFileSync('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();
  execFileSync(FF, ['-v', 'error', '-y', '-i', 'e:/Games/_assets/reference/blossom-valley-target.png', '-i', OUT, '-filter_complex', '[0]scale=1280:720[a];[a][1]vstack', OUT.replace('.png', '-pair.png')]);
} catch (e) { console.log('no pair:', e.message.slice(0, 120)); }
