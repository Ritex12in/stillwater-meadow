// Makes a short from its shot list (tools/shorts/shorts/<id>-<name>.mjs; the pipeline is in docs/shorts):
//   1. the voice: every line spoken by the AI voice, with each word's time (voice.py)
//   2. the timing: a line lasts as long as it takes to say; its shots share that time
//   3. the film: each shot rendered frame by frame from its own version of the game, 1080 x 1920, the
//      interface hidden, on a virtual clock (every frame drawn complete, however long it takes); or a
//      page of the repository on GitHub, panned over
//   4. the layer: everything drawn over the picture, as one transparent picture per frame: the captions
//      (bold, a few words at a time, key words coloured), each shot's day, the "built with AI" line,
//      and the numbers and messages a line shows (docs/shorts/adr/0014)
//   5. the edit: the shots cut together, the layer over them, the voice over the game's own music
//
// A short that loops (`loop: true`) films its first and last lines as one take: the take's start is
// the video's end and the rest its start, so the video runs on into itself without a cut.
//
//   node tools/shorts/make.mjs 001            everything      (-> e:/Games/_assets/shorts/001-the-character/001-the-character.mp4)
//   REUSE=1 node tools/shorts/make.mjs 001    keep the voice and any shot already filmed exactly so (its signature matches)
//   ONLY=3,4 ...                              film only these shots (numbered from 1), then edit
//   STILLS=1 ...                              one still from the middle of each shot, no video (to check framing)
//   LENGTH=1 ...                              the voice and the timing only: how long it will be
//
// A line in a shot list: { text, shots: [...], pad, hi: ['word', ...] (captions coloured), show: [...] (pictures, below) }
// A shot: { commit, query, hash, frame (source of `(c, t, u) => ...`), rate, still, cue, weight, day: 'DAY 9 · 21 NOV' | false,
//   live: 'label' (the frame function sets `c.live` each frame: drawn as "label: value"), web: { url, from, to } (a page, panned from..to of its height) }
// A picture a line shows: { kind, at: 'word' | seconds, to: 'word' | seconds, ...}: kind 'value' { value, label },
//   'count' { start, end, unit, dec, label, over } (counts from start to end over `over` seconds), 'pair' { before, after, label }, 'chips' { items, gap }, 'chat' { who, text }
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readdirSync, rmSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { openVersion } from './version.mjs';

const FRAME = { width: 1080, height: 1920, top: 250, bottom: 450, side: 60 }, FPS = 30, GAP = 0.28, FIRST_DAY = Date.UTC(2026, 10, 13);
const id = process.argv[2];
if (!id) { console.log('node tools/shorts/make.mjs <id>'); process.exit(1); }
const file = readdirSync(new URL('./shorts/', import.meta.url)).find((f) => f.startsWith(id + '-') && f.endsWith('.mjs'));
if (!file) { console.log('no shot list for ' + id); process.exit(1); }
const spec = (await import('./shorts/' + file)).default, NAME = `${spec.id}-${spec.name}`, OUT = `e:/Games/_assets/shorts/${NAME}`;
mkdirSync(OUT, { recursive: true });
const reuse = !!process.env.REUSE, stills = !!process.env.STILLS, only = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
const FF = execFileSync('python', ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']).toString().trim();
const ff = (args) => execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const git = (...a) => execFileSync('git', a).toString().trim();
const pad2 = (n) => String(n).padStart(2, '0');

// ── 1. the voice ──
const said = spec.lines.map((l) => l.text).concat(spec.end && spec.end.say ? [spec.end.say] : []);
if (!(reuse && existsSync(OUT + '/voice/voice.json') && JSON.parse(readFileSync(OUT + '/voice/voice.json')).lines.map((l) => l.text).join('|') === said.join('|'))) {
  writeFileSync(OUT + '/lines.json', JSON.stringify(said));
  execFileSync('python', ['tools/shorts/voice.py', OUT + '/lines.json', OUT + '/voice', spec.voice], { stdio: 'inherit' });
}
const voice = JSON.parse(readFileSync(OUT + '/voice/voice.json')).lines;
if (voice.length !== said.length) throw new Error(`the voice has ${voice.length} lines, the script ${said.length}`);
const spoken = (l) => { const w = l.words[l.words.length - 1]; return w.at + w.dur; };

// ── 2. the timing ──
let t = 0.25;
const lines = spec.lines.map((l, i) => { const v = voice[i], from = t, dur = spoken(v) + GAP + (l.pad || 0); t += dur; return { ...l, v, from, dur }; });
const loop = !!spec.loop, L1 = lines[0], LN = lines[lines.length - 1];
if (loop && (L1.shots.length !== 1 || (LN.shots && LN.shots.length))) throw new Error('a loop: the first line has one shot (the take) and the last line none');
const endSay = !loop && spec.end && spec.end.say ? voice[voice.length - 1] : null;
const lastLineShots = loop ? null : LN.shots, lastShot = lastLineShots && lastLineShots[lastLineShots.length - 1];
const tail = loop ? 0 : Math.max(lastShot.tail || 0, endSay ? spoken(endSay) + 0.9 : 0), endFrom = t + 0.15, total = t + tail;
const shots = [];
let at = 0;
lines.forEach((l, i) => {
  if (loop && i === lines.length - 1) return; // (the last line is the take's start: placed at the end, below)
  // a line's shots share its time by weight; or a shot begins on a word of the line (`cue`: the word as written)
  const sum = l.shots.reduce((a, s) => a + (s.weight || 1), 0), lead = i === 0 ? l.from : 0, start = at, words = l.text.split(/\s+/);
  const begins = l.shots.map((s, k) => {
    if (k === 0) return start;
    if (s.cue) { const w = words.indexOf(s.cue); if (w < 0 || !l.v.words[w]) throw new Error(`line ${i + 1}: no word "${s.cue}" to cut on`); return l.from + l.v.words[w].at - 0.1; }
    return start + (l.dur + lead) * l.shots.slice(0, k).reduce((a, q) => a + (q.weight || 1), 0) / sum;
  });
  l.shots.forEach((s, k) => {
    const end = k < l.shots.length - 1 ? begins[k + 1] : start + l.dur + lead, dur = end - begins[k] + (s === lastShot ? tail : 0);
    shots.push({ ...s, n: shots.length + 1, from: begins[k], dur, frames: Math.round(dur * FPS), line: i + 1 });
  });
  at = start + l.dur + lead + (l.shots.includes(lastShot) ? tail : 0);
});
// the take of a loop: shot 1, filmed for the last line and the first together; `head` frames of it go at the end
let take = null;
if (loop) {
  const s1 = shots[0], head = Math.round((total - at) * FPS);
  take = { head, body: s1.frames };
  s1.frames = head + s1.frames; s1.dur = s1.frames / FPS; s1.take = true;
}
console.log(`${NAME}: ${total.toFixed(1)} s, ${lines.length} lines, ${shots.length} shots${loop ? ' (a loop)' : ''}, voice ${spec.voice}`);
for (const s of shots) console.log(`  shot ${String(s.n).padStart(2)}  ${s.from.toFixed(2).padStart(6)} s  ${s.dur.toFixed(2)} s  ${(s.web ? 'web' : s.commit).padEnd(8)} line ${s.line}${s.take ? ' (the take: ' + take.head + ' frames at the end)' : ''}`);
if (total < 40 || total > 60) console.log(`  ** ${total.toFixed(1)} s: outside 40 to 60 s **`);
if (process.env.LENGTH) process.exit(0);

// ── 3. the film ──
const RUNTIME = async ([src, rate]) => {
  try { const url = performance.getEntriesByType('resource').map((e) => e.name).find((x) => x.includes('/src/systems/quality.js')); if (url) { const Q = await import(url); if (Q.setQuality) Q.setQuality('ultra'); } } catch (e) { /* an old version without it */ }
  const css = document.createElement('style');
  css.textContent = 'body > *:not(canvas):not(#world) { display: none !important; } html, body { background: #000 !important; }';
  document.head.appendChild(css);
  // a virtual clock: time moves only when the film says so, a sixtieth of a second at a time
  let vt = performance.now(), q = [];
  performance.now = () => vt;
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  const fn = src ? (0, eval)('(' + src + ')') : null, c = { m: window.__meadow };
  window.__short = { c, step(t, u) { if (fn) { try { fn(c, t, u); } catch (e) { c.err = String(e); } } for (let k = 0; k < 2; k++) { vt += 1000 / 60 * (rate || 1); const cbs = q; q = []; cbs.forEach((cb) => cb(vt)); } } }; // (`rate` under 1: slow motion)
  return true;
};
const sigOf = (s) => JSON.stringify({ commit: s.commit, query: s.query, hash: s.hash, frame: s.frame, rate: s.rate, web: s.web, frames: s.frames });
const dirOf = (s) => `${OUT}/frames/s${pad2(s.n)}`;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
for (const s of shots) {
  if (only && !only.includes(s.n)) continue;
  const dir = dirOf(s);
  if (!stills && reuse && !only && existsSync(dir + '/sig.json') && readFileSync(dir + '/sig.json', 'utf8') === sigOf(s)) continue;
  const t0 = Date.now();
  if (s.web) { await filmWeb(s, dir); console.log(`  shot ${s.n} (web ${s.web.url}): ${s.frames} frames in ${Math.round((Date.now() - t0) / 1000)} s`); continue; }
  const v = await openVersion(browser, s.commit, { width: FRAME.width, height: FRAME.height, query: s.query || '', hash: s.hash || '#15', wait: 7000 });
  await v.page.evaluate(RUNTIME, [s.frame || null, s.rate || 1]);
  const step = (tt, n = 1) => v.page.evaluate(([tt, dur, n]) => { for (let i = 0; i < n; i++) window.__short.step(tt, Math.min(1, tt / dur)); const c = window.__short.c; return { err: c.err || null, live: c.live === undefined ? null : String(c.live) }; }, [tt, s.dur, n]);
  await step(0, 120); // (settle: the camera comes round, the land and the models arrive)
  await v.page.waitForTimeout(1500);
  await step(0, 60);
  // a shot may play its first moments unfilmed (`/*pre:s*/` before its frame function): a lift into the sky, say
  const pre = +(((s.frame || '').match(/^\/\*pre:([\d.]+)\*\//) || [])[1] || 0);
  for (let f = 0; f < Math.round(pre * FPS); f++) await step(f / FPS * (s.rate || 1));
  if (stills) {
    const mid = Math.round(s.frames * (s.still === undefined ? 0.5 : s.still)); for (let f = 0; f <= mid; f++) await step((pre + f / FPS) * (s.rate || 1)); // (played up to the still, so what moves has moved)
    mkdirSync(OUT + '/stills', { recursive: true });
    await v.page.screenshot({ path: `${OUT}/stills/s${pad2(s.n)}-${v.sha}.jpg`, type: 'jpeg', quality: 85 });
  } else {
    if (existsSync(dir)) rmSync(dir, { recursive: true });
    mkdirSync(dir, { recursive: true });
    let err = null; const live = [];
    for (let f = 0; f < s.frames; f++) { const r = await step((pre + f / FPS) * (s.rate || 1)); err = r.err || err; live.push(r.live); // (a shot's `t` is the game's time: slower than the film's in slow motion)
      await v.page.screenshot({ path: `${dir}/${String(f).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 }); }
    if (s.live) writeFileSync(dir + '/live.json', JSON.stringify(live));
    writeFileSync(dir + '/sig.json', sigOf(s));
    if (err) console.log('   shot ' + s.n + ' frame function failed: ' + err);
  }
  console.log(`  shot ${s.n} (${v.sha}, ${v.date}): ${stills ? 'still' : s.frames + ' frames'} in ${Math.round((Date.now() - t0) / 1000)} s${v.problems.length ? ' · page problems: ' + v.problems[0].slice(0, 90) : ''}`);
  await v.close();
}

/** A page of the web (the repository on GitHub): one full-page picture at the frame's width, panned over from `from` to `to` of its height. */
async function filmWeb(s, dir) {
  mkdirSync(OUT + '/web', { recursive: true });
  const key = s.web.url.replace(/[^a-z0-9]+/gi, '-').slice(-80), png = `${OUT}/web/${key}.png`;
  if (!existsSync(png)) {
    const ctx = await browser.newContext({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, colorScheme: 'light', locale: 'en-US' });
    const p = await ctx.newPage();
    await p.goto(s.web.url, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
    await p.waitForTimeout(2500);
    // (only the top 16,000 px of a long page: shape.js whole came out 91,205 px tall, and the video of it was blank)
    // (and a window as tall as the picture: in a 768 px window GitHub draws only the first 120 lines of a file, the rest came out blank)
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    await p.setViewportSize({ width: 432, height: Math.min(h, 16000) });
    await p.waitForTimeout(2500);
    await p.screenshot({ path: png, fullPage: true, clip: { x: 0, y: 0, width: 432, height: Math.min(h, 16000) } });
    await ctx.close();
  }
  const D = s.dur.toFixed(3), A = s.web.from || 0, B = s.web.to === undefined ? 0.3 : s.web.to, x = `min(t/${D}\\,1)`;
  if (existsSync(dir)) rmSync(dir, { recursive: true });
  mkdirSync(dir, { recursive: true });
  if (stills) { mkdirSync(OUT + '/stills', { recursive: true }); ff(['-i', png, '-vf', `crop=1080:1920:0:(ih-1920)*${(A + B) / 2}`, '-frames:v', '1', `${OUT}/stills/s${pad2(s.n)}-web.jpg`]); return; }
  ff(['-loop', '1', '-framerate', String(FPS), '-i', png, '-vf', `crop=1080:1920:0:'(ih-1920)*(${A}+(${B}-${A})*(3*pow(${x}\\,2)-2*pow(${x}\\,3)))',format=yuvj420p`, '-frames:v', String(s.frames), '-q:v', '2', `${dir}/%05d.jpg`]);
  writeFileSync(dir + '/sig.json', sigOf(s));
}
if (stills) { await browser.close(); console.log('stills in ' + OUT + '/stills'); process.exit(0); }

// ── 4. the layer ──
// the captions: a few words at a time (never one word left alone at a sentence's end)
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
const caps = [];
lines.forEach((l) => {
  let cur = null; const ws = l.text.split(/\s+/), hi = new Set((l.hi || []).map(norm));
  l.v.words.forEach((w, k) => {
    const word = ws[k] || w.text, item = { w: word, hi: hi.has(norm(word)) || /\d/.test(word) };
    if (!cur) { cur = { words: [item], from: l.from + w.at - 0.06 }; caps.push(cur); } else cur.words.push(item);
    cur.to = l.from + w.at + w.dur + 0.12;
    const left = l.v.words.length - 1 - k, ends = /[.!?,:]$/.test(word), nextEnds = left >= 1 && /[.!?,:]$/.test(ws[k + 1] || ''), len = cur.words.map((q) => q.w).join(' ').length;
    if (ends || ((cur.words.length >= 3 || len > 16) && !nextEnds)) cur = null;
  });
});
caps.forEach((c, i) => { const next = caps[i + 1]; if (next && next.from - c.to < 0.5) c.to = next.from; c.to = Math.min(c.to, total); });
// a line's pictures, timed by its words
const timeIn = (l, v, fallback) => {
  if (v === undefined) return fallback;
  if (typeof v === 'number') return l.from + v;
  const ws = l.text.split(/\s+/), k = ws.findIndex((w) => norm(w) === norm(v));
  if (k < 0 || !l.v.words[k]) throw new Error(`"${l.text.slice(0, 30)}...": no word "${v}" for a picture`);
  return l.from + l.v.words[k].at - 0.05;
};
const items = [];
lines.forEach((l) => (l.show || []).forEach((p) => items.push({ ...p, from: timeIn(l, p.at, l.from), to: Math.min(total, timeIn(l, p.to, l.from + l.dur)) })));
// each shot's day, where it sits in the video
const dayOf = (commit) => {
  if (commit === 'main') return 'TODAY';
  const d = git('show', '-s', '--format=%ad', '--date=short', commit), [y, mo, da] = d.split('-').map(Number), n = Math.round((Date.UTC(y, mo - 1, da) - FIRST_DAY) / 864e5) + 1;
  return `DAY ${n} · ${da} ${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][mo - 1]}`;
};
const placed = []; // { s, from, to, f0 (the shot's frame at `from`) }
for (const s of shots) {
  if (s.take) { placed.push({ s, from: 0, to: take.body / FPS, f0: take.head }); placed.push({ s, from: total - take.head / FPS, to: total, f0: 0 }); }
  else placed.push({ s, from: s.from, to: s.from + s.dur, f0: 0 });
}
const tags = placed.filter((p) => p.s.day !== false && !p.s.web).map((p) => ({ text: p.s.day || dayOf(p.s.commit), from: p.from, to: p.to }));
const lives = placed.filter((p) => p.s.live && existsSync(dirOf(p.s) + '/live.json')).map((p) => ({ label: p.s.live, from: p.from, to: p.to, f0: p.f0, vals: JSON.parse(readFileSync(dirOf(p.s) + '/live.json', 'utf8')) }));
const aiLine = spec.ai === 'say' ? null : { from: 0.2, to: Math.min(4.2, total) };
const webs = placed.filter((p) => p.s.web).map((p) => ({ from: p.from, to: p.to }));
const TL = { caps, items, tags, lives, aiLine, webs, total, fps: FPS, end: !loop && spec.end ? { title: spec.end.title, sub: spec.end.sub, from: endFrom } : null };

const lp = await browser.newPage({ viewport: { width: FRAME.width, height: FRAME.height } });
await lp.setContent(`<!doctype html><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@700;800;900&family=Manrope:wght@600;700;800&display=swap">
<style>html,body{margin:0;background:transparent;width:${FRAME.width}px;height:${FRAME.height}px;overflow:hidden;font-family:Montserrat,sans-serif}
.cap{position:absolute;left:${FRAME.side + 20}px;right:${FRAME.side + 20}px;bottom:${FRAME.bottom + 130}px;text-align:center;color:#fff;font:800 80px/1.08 Montserrat,sans-serif;-webkit-text-stroke:10px rgba(0,0,0,.92);paint-order:stroke fill;text-shadow:0 6px 18px rgba(0,0,0,.45)}
.cap .hi{color:#ffd84a}
.tag{position:absolute;left:${FRAME.side + 30}px;top:${FRAME.top + 20}px;padding:9px 18px;border-radius:12px;background:rgba(10,14,20,.55);color:#fff;font:800 30px/1 Manrope,sans-serif;letter-spacing:.14em}
.tag.today{background:rgba(255,216,74,.92);color:#14181e}
.ai{position:absolute;left:0;right:0;top:${FRAME.top + 90}px;text-align:center}
.ai div{display:inline-block;padding:16px 30px;border-radius:22px;background:rgba(10,14,20,.6);color:#fff}
.ai b{display:block;font:900 50px/1.1 Montserrat,sans-serif}.ai span{display:block;margin-top:6px;font:700 30px/1.2 Manrope,sans-serif;color:#ffd84a}
.pic{position:absolute;left:${FRAME.side}px;right:${FRAME.side}px;top:${FRAME.top + 260}px;text-align:center;color:#fff;transform-origin:50% 50%}
.value .v{font:900 170px/1 Montserrat,sans-serif;-webkit-text-stroke:12px rgba(0,0,0,.9);paint-order:stroke fill;text-shadow:0 8px 30px rgba(0,0,0,.4)}
.value .l,.pair .l{margin-top:14px;font:800 44px/1.1 Manrope,sans-serif;-webkit-text-stroke:7px rgba(0,0,0,.9);paint-order:stroke fill}
.pair .row{display:flex;justify-content:center;align-items:center;gap:26px;font:900 116px/1 Montserrat,sans-serif;-webkit-text-stroke:11px rgba(0,0,0,.9);paint-order:stroke fill}
.pair .b{color:#cfd6de}.pair .a{color:#ffd84a}.pair .arrow{font-size:80px}
.chip{position:absolute;white-space:nowrap;padding:18px 32px;border-radius:999px;background:rgba(255,255,255,.93);color:#14181e;font:900 54px/1 Montserrat,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);transform:translateX(-50%)}
.chat{display:inline-block;max-width:860px;text-align:left;padding:26px 32px;border-radius:30px;background:rgba(255,255,255,.96);color:#14181e;box-shadow:0 12px 34px rgba(0,0,0,.35)}
.chat .who{font:800 28px/1 Manrope,sans-serif;color:#6b7684;letter-spacing:.06em;margin-bottom:12px}.chat .who i{display:inline-block;width:14px;height:14px;border-radius:50%;background:#34c759;margin-right:10px}
.chat .tx{font:700 46px/1.2 Manrope,sans-serif}
.live{position:absolute;right:${FRAME.side + 30}px;top:${FRAME.top + 20}px;padding:12px 20px;border-radius:12px;background:rgba(10,14,20,.7);color:#fff;font:800 40px/1 Manrope,sans-serif}
.live b{color:#ffd84a}
.onweb .pic,.onweb .cap{background:rgba(12,16,22,.86);border-radius:34px;padding:26px 10px 30px;box-shadow:0 14px 40px rgba(0,0,0,.35)}
.end{position:absolute;left:0;right:0;top:${Math.round(FRAME.height * 0.4)}px;text-align:center;color:#fff}.end h1{margin:0;font:900 104px/1 Montserrat,sans-serif;-webkit-text-stroke:10px rgba(0,0,0,.9);paint-order:stroke fill}.end p{margin:18px 0 0;font:800 32px Manrope,sans-serif;letter-spacing:.3em;text-transform:uppercase}
</style><div id="root"></div>`);
await lp.evaluate(() => document.fonts.ready);
await lp.waitForTimeout(1200);
await lp.evaluate((TL) => {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const pop = (t, from, d = 0.2) => { const k = Math.min(1, Math.max(0, (t - from) / d)); return k >= 1 ? 1 : +(k < 0.7 ? 0.6 + 0.6 * (k / 0.7) : 1.2 - 0.2 * ((k - 0.7) / 0.3)).toFixed(2); };
  const on = (x, t) => t >= x.from && t < x.to;
  window.draw = (t) => {
    let h = '';
    const tag = TL.tags.find((x) => on(x, t)); if (tag) h += `<div class="tag${tag.text === 'TODAY' ? ' today' : ''}">${esc(tag.text)}</div>`;
    if (TL.aiLine && on(TL.aiLine, t)) h += `<div class="ai" style="transform:scale(${pop(t, TL.aiLine.from, 0.25)})"><div><b>Stillwater Meadow</b><span>built with AI · 0 lines of code by me</span></div></div>`;
    const lv = TL.lives.find((x) => on(x, t)); if (lv) { const v = lv.vals[Math.min(lv.vals.length - 1, lv.f0 + Math.floor((t - lv.from) * TL.fps))]; if (v !== null && v !== undefined) h += `<div class="live">${esc(lv.label)}: <b>${esc(v)}</b></div>`; }
    for (const p of TL.items.filter((x) => on(x, t))) {
      const s = pop(t, p.from);
      // (a long value shrinks to stay on one line: '2.4 – 5.8 m' at full size broke before its unit)
      const fit = (v) => `font-size:${Math.min(170, Math.floor(1400 / Math.max(1, String(v).length)))}px`;
      if (p.kind === 'value') h += `<div class="pic value" style="transform:scale(${s})"><div class="v" style="white-space:nowrap;${fit(p.value)}">${esc(p.value)}</div>${p.label ? `<div class="l">${esc(p.label)}</div>` : ''}</div>`;
      if (p.kind === 'count') { const k = Math.min(1, (t - p.from) / (p.over || 0.9)), e = 1 - (1 - k) ** 3, val = p.start + (p.end - p.start) * e; h += `<div class="pic value" style="transform:scale(${s})"><div class="v">${esc(val.toFixed(p.dec || 0) + (p.unit || ''))}</div>${p.label ? `<div class="l">${esc(p.label)}</div>` : ''}</div>`; }
      if (p.kind === 'pair') { const s2 = pop(t, p.from + 0.45); h += `<div class="pic pair" style="transform:scale(${s})"><div class="row"><span class="b">${esc(p.before)}</span><span class="arrow">→</span><span class="a" style="display:inline-block;transform:scale(${t >= p.from + 0.45 ? s2 : 0})">${esc(p.after)}</span></div>${p.label ? `<div class="l">${esc(p.label)}</div>` : ''}</div>`; }
      // (chips stand in one centred column, each on one line: placed side by side they ran off the frame's edge)
      if (p.kind === 'chips') p.items.forEach((it, k) => { const f = p.from + k * (p.gap || 0.35); if (t < f) return; h += `<div class="chip" style="left:50%;top:${560 + k * 125}px;transform:translateX(-50%) scale(${pop(t, f)})">${esc(it)}</div>`; });
      if (p.kind === 'chat') h += `<div class="pic" style="transform:scale(${s})"><div class="chat"><div class="who"><i></i>${esc(p.who || 'me, to the AI')}</div><div class="tx">${esc(p.text)}</div></div></div>`;
    }
    const cap = TL.caps.find((x) => on(x, t)); if (cap) h += `<div class="cap" style="transform:scale(${pop(t, cap.from, 0.12)})">${cap.words.map((w) => w.hi ? `<span class="hi">${esc(w.w)}</span>` : esc(w.w)).join(' ')}</div>`;
    if (TL.end && t >= TL.end.from) h += `<div class="end" style="opacity:${Math.min(1, (t - TL.end.from) / 0.5).toFixed(2)}"><h1>${esc(TL.end.title)}</h1><p>${esc(TL.end.sub)}</p></div>`;
    // (over a page of text, the numbers and captions sit on a dark panel: stroked white letters alone tangled with the page's)
    if (TL.webs.some((x) => on(x, t))) h = `<div class="onweb">${h}</div>`;
    if (h !== window.__last) { document.getElementById('root').innerHTML = h; window.__last = h; return true; }
    return false;
  };
}, TL);
const LAYER = OUT + '/layer';
if (existsSync(LAYER)) rmSync(LAYER, { recursive: true });
mkdirSync(LAYER, { recursive: true });
const NF = Math.round(total * FPS);
let prev = null;
for (let f = 0; f < NF; f++) {
  const changed = await lp.evaluate((t) => window.draw(t), f / FPS), out = `${LAYER}/${String(f).padStart(5, '0')}.png`;
  if (changed || !prev) await lp.screenshot({ path: out, omitBackground: true }); else copyFileSync(prev, out);
  prev = out;
}
await browser.close();

// ── 5. the edit ──
// the shots, cut one after another (a loop: the take's rest first, its start last)
const vin = [], parts = [];
for (const p of placed.sort((a, b) => a.from - b.from)) {
  const n = Math.round((p.to - p.from) * FPS);
  vin.push('-framerate', String(FPS), '-start_number', String(p.f0), '-i', `${dirOf(p.s)}/%05d.jpg`);
  parts.push(`[${parts.length}:v]trim=end_frame=${n},setpts=PTS-STARTPTS[p${parts.length}]`);
}
ff([...vin, '-filter_complex', parts.join(';') + ';' + parts.map((_, i) => `[p${i}]`).join('') + `concat=n=${parts.length}:v=1:a=0,scale=in_range=full:out_range=limited,format=yuv420p[v]`, '-map', '[v]', '-color_range', 'tv', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-r', String(FPS), `${OUT}/picture.mp4`]);
// the layer over them; the voice over the game's own music
let chain = `[1:v]format=rgba[lay];[0:v][lay]overlay=0:0:shortest=1${loop ? '' : `,fade=t=out:st=${(total - 0.5).toFixed(2)}:d=0.5`},format=yuv420p[v];`;
const a0 = 2, vl = lines.map((l) => ({ file: `${OUT}/voice/${l.v.file}`, at: l.from })).concat(endSay ? [{ file: `${OUT}/voice/${endSay.file}`, at: endFrom + 0.2 }] : []);
vl.forEach((l, i) => { chain += `[${a0 + i}:a]adelay=${Math.round(l.at * 1000)}|${Math.round(l.at * 1000)},volume=1.6[a${i}];`; });
const music = 'e:/Games/_assets/film/audio-day.webm', hasMusic = existsSync(music), mf = loop ? 0.15 : 1.2;
if (hasMusic) chain += `[${a0 + vl.length}:a]atrim=start=3:duration=${total.toFixed(2)},asetpts=PTS-STARTPTS,volume=0.3,afade=t=in:st=0:d=${loop ? 0.15 : 0.6},afade=t=out:st=${(total - mf).toFixed(2)}:d=${mf}[m];`;
chain += vl.map((_, i) => `[a${i}]`).join('') + (hasMusic ? '[m]' : '') + `amix=inputs=${vl.length + (hasMusic ? 1 : 0)}:normalize=0:duration=longest,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[a]`;
const out = `${OUT}/${NAME}.mp4`;
ff(['-i', `${OUT}/picture.mp4`, '-framerate', String(FPS), '-i', `${LAYER}/%05d.png`, ...vl.flatMap((l) => ['-i', l.file]), ...(hasMusic ? ['-i', music] : []),
  '-filter_complex', chain, '-map', '[v]', '-map', '[a]', '-t', total.toFixed(2), '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '10M', '-bufsize', '20M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-r', String(FPS), '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-movflags', '+faststart', out]);
ff(['-ss', '0.8', '-i', out, '-frames:v', '1', '-q:v', '2', `${OUT}/${NAME}-poster.jpg`]);
// a strip of frames, one every two seconds, to look the whole thing over at a glance
ff(['-i', out, '-vf', `fps=1/2,scale=216:384,tile=${Math.ceil(total / 2)}x1`, '-frames:v', '1', '-q:v', '3', `${OUT}/${NAME}-strip.jpg`]);
writeFileSync(`${OUT}/timing.json`, JSON.stringify({ total, loop, shots: placed.map((p) => ({ n: p.s.n, commit: p.s.web ? 'web' : p.s.commit, from: +p.from.toFixed(2), to: +p.to.toFixed(2), f0: p.f0 })), captions: caps.map((c) => ({ text: c.words.map((w) => w.w).join(' '), from: +c.from.toFixed(2), to: +c.to.toFixed(2) })) }, null, 1));
console.log(`${out}: ${total.toFixed(1)} s${hasMusic ? '' : ' (no music found: voice only)'}`);
process.exit(0);
