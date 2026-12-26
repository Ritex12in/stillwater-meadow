// The end of days (docs/around-the-world.md, "The 80 days"): at nine in the evening of the 80th day the rock is there. In its last
// minute the wind rises, your friend comes to your side if she is near, and your eyes go to it. Then light over the whole
// sky; the blow of it, late, as thunder is; wind; silence; and a page, in the look of the opening (opening/opening.css): how
// far you came, and whether to begin this world again or go to another. Quiet: nobody is seen to be hurt, it is a storybook.
//
// On the far side of the ball you do not see it come: the horizon lights up all round, the ground shakes, and the dust comes
// over. Whoever comes back to a world it has struck finds the page at once. Whoever has left in the rocket has another end
// (features/launch.js), and in the calm mode ("No asteroid", in the settings) there is none.
import './ending.css';
import { reduceMotion } from '../core/env.js';
import { TAU, clamp, smooth, angDiff, mulberry32 } from '../core/math.js';
import { hooks } from '../core/state.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { audio, playing } from '../systems/audio.js';
import { DAY, DAYS, daysGone, setDays } from '../systems/clock.js';
import { doom, struck, noRock, setNoRock, setDay, shake, onDoom, STRIKE, FALL } from '../systems/doom.js';
import { camState } from '../systems/input.js';
import { ITEM } from '../systems/items.js';
import { busy } from '../systems/needs.js';
import { builtKind, built } from '../systems/build.js';
import { recipeOf } from '../systems/recipes.js';
import { store, beginAgain, goToWorld, randomSeed } from '../systems/save.js';
import { useOpening } from '../ui/loading.js';
import { registerCommand } from '../ui/console.js';
import { toast, togglePanel } from '../ui/hud.js';
import { closeTelescope, telescopeOpen } from '../ui/telescope.js';
import { rockU } from '../world/sky.js';
import { thump } from '../world/meteors.js';
import { account, some, list, cap } from './crew.js';
import { friend, friendNear } from './friend.js';
import { everHad, FAR } from './goals.js';
import { leaveFire } from './meals.js';
import { duckMusic } from './music.js';
import { leavePhoto } from './photo.js';
import { rocketState, PARTS } from './rocket.js';
import { chord, bell } from './rocketsound.js';
import { roundTold } from './around.js';

const $ = (id) => document.getElementById(id), N = (n) => 440 * 2 ** (n / 12);
/** From this near (over the ball, m) you see it come down; farther off, only what it does to the sky. */
const SEEN = 17500;
/** How it goes once it is down (s): near, and on the far side. `loud`: when you hear it. */
const NEAR = { loud: 2.6, pale: [0.7, 2.1], turn: [4.4, 9.6], hush: 9.4, page: 12.4 }, FARS = { loud: 7.4, pale: null, dust: [8.6, 15.5], turn: [14, 17.6], hush: 16.5, page: 19.6 }, LATE = { loud: 0, pale: null, turn: [0, 1.6], hush: 1.2, page: 3 };

let run = null, page = null;
/** Is it the end just now (from its last seconds to the last page)? */
export const ending = () => !!run;
/** For the tests. */
export const endingView = () => (run ? { at: run.at, t: +run.t.toFixed(2), near: run.near, locked: run.locked, page: !!(page && page.querySelector('.en-page.in')) } : null);

// ── What is heard ──────────────────────────────────────────────
let mouth = null;
/** What is loud here comes through this. It bends the tops of the waves over: the blow is as loud as it can be and does not crackle, and a small loudspeaker, which has no tones so low, gives its overtones. */
function loudly() {
  if (mouth) return mouth; const c = audio.ctx, s = c.createWaveShaper(), k = new Float32Array(1025); for (let i = 0; i < 1025; i++) k[i] = Math.tanh((i / 512 - 1) * 2.6) * 0.72;
  mouth = c.createGain(); mouth.gain.value = 0.5; s.curve = k; s.oversample = '2x'; mouth.connect(s).connect(audio.master); return mouth;
}
/** A wind that grows until it is let go: `{ set(0..1), stop(secs) }`. */
function wind() {
  if (!playing()) return { set() {}, stop() {} };
  const c = audio.ctx, g = c.createGain(), low = c.createBiquadFilter(), high = c.createBiquadFilter(), hg = c.createGain(), a = c.createBufferSource(), b = c.createBufferSource(), sway = c.createOscillator(), sg = c.createGain();
  a.buffer = audio.brownBuf; a.loop = true; b.buffer = audio.whiteBuf; b.loop = true; low.type = 'lowpass'; low.frequency.value = 160; high.type = 'bandpass'; high.Q.value = 1.4; high.frequency.value = 340; hg.gain.value = 0; g.gain.value = 0.0001; sway.frequency.value = 0.17; sg.gain.value = 120;
  a.connect(low).connect(g); b.connect(high).connect(hg).connect(g); sway.connect(sg).connect(high.frequency); g.connect(loudly()); a.start(0, 1); b.start(0, 2); sway.start();
  return {
    set(k) { const t = c.currentTime; g.gain.setTargetAtTime(0.0001 + 1.15 * k * k, t, 0.3); hg.gain.setTargetAtTime(0.13 * k, t, 0.3); low.frequency.setTargetAtTime(140 + 420 * k, t, 0.4); high.frequency.setTargetAtTime(300 + 520 * k, t, 0.4); },
    stop(secs) { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, secs / 3.2); for (const s of [a, b, sway]) s.stop(t + secs * 2); },
  };
}
/** The blow itself, heard whatever else is quiet: a deep fall in tone and a long roll after it. */
function blow(vol) {
  if (!playing()) return; const c = audio.ctx, t = c.currentTime + 0.02, g = c.createGain(), o = c.createOscillator(), og = c.createGain(), s = c.createBufferSource(), f = c.createBiquadFilter(), sg = c.createGain(); g.gain.value = vol; g.connect(loudly());
  o.frequency.setValueAtTime(58, t); o.frequency.exponentialRampToValueAtTime(21, t + 3.2); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(1.1, t + 0.05); og.gain.exponentialRampToValueAtTime(0.0001, t + 3.6); o.connect(og).connect(g); o.start(t); o.stop(t + 3.8);
  s.buffer = audio.brownBuf; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(46, t + 7.5); sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(2.6, t + 0.04); sg.gain.exponentialRampToValueAtTime(0.5, t + 2.6); sg.gain.exponentialRampToValueAtTime(0.0001, t + 8.4); s.connect(f).connect(sg).connect(g); s.start(t); s.stop(t + 8.6);
}
/** The world's own voices fade out (true), or come back. */
const hush = (yes, secs = 1.6) => { if (playing()) for (const b of ['ambience', 'animals']) audio.buses[b].gain.setTargetAtTime(yes ? 0 : audio.volumes[b], audio.ctx.currentTime, secs / 3); };

// ── Its last hours ─────────────────────────────────────────────
let hum = null, humAt = 0;
/** From the afternoon of the last day on there is a tone in the ground, so low that it is felt more than heard; it grows, and the animals fall silent, until the end takes over. */
function lastHours(dt) {
  const k = doom.on && !activity.within('launch') && !struck() ? smooth(0.26, 0.01, doom.left) : 0; if (!k && !hum) return; if ((humAt -= dt) > 0) return; humAt = 0.5;
  if (!playing()) return; const c = audio.ctx, t = c.currentTime;
  if (!hum) {
    const g = c.createGain(), f = c.createBiquadFilter(), s = c.createBufferSource(), tones = [[36.7, 0.5, 'sine'], [55, 0.3, 'sine'], [55.4, 0.3, 'sine'], [73.6, 0.12, 'triangle'], [110.3, 0.035, 'triangle']].map(([hz, v, type]) => { const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = hz; og.gain.value = v; o.connect(og).connect(g); o.start(); return o; });
    s.buffer = audio.brownBuf; s.loop = true; s.playbackRate.value = 0.55; f.type = 'lowpass'; f.frequency.value = 95; s.connect(f).connect(g); s.start(0, 2.4); g.gain.value = 0.0001; g.connect(audio.master); hum = { g, all: [s, ...tones] };
  }
  hum.g.gain.setTargetAtTime(Math.max(0.0001, 0.34 * k * k), t, k ? 1.6 : 0.5); if (!run) audio.buses.animals.gain.setTargetAtTime(audio.volumes.animals * (1 - smooth(0.16, 0.03, doom.left) * (k ? 1 : 0)), t, 1.5);
  if (!k) { for (const o of hum.all) o.stop(t + 3); hum = null; }
}

// ── The picture ────────────────────────────────────────────────
const mix = (stops, k) => { let i = 0; while (i < stops.length - 2 && k > stops[i + 1][0]) i++; const [a, p] = stops[i], [b, q] = stops[i + 1], u = clamp((k - a) / (b - a), 0, 1); return `rgb(${p.map((v, n) => Math.round(v + (q[n] - v) * u)).join(',')})`; };
/** From the white of it through ember and rust to the dark. */
const COOLS = [[0, reduceMotion ? [226, 208, 178] : [255, 247, 232]], [0.22, [255, 196, 128]], [0.42, [196, 88, 40]], [0.64, [74, 30, 18]], [1, [5, 6, 11]]];
function cover() {
  if (page) return page; page = document.createElement('section'); page.id = 'ending'; page.className = 'ending keep'; page.setAttribute('aria-label', 'The end of days');
  page.innerHTML = '<div class="en-light"></div><canvas class="en-sky" aria-hidden="true"></canvas><div class="en-page" hidden></div>'; document.body.append(page); size(); window.addEventListener('resize', size); return page;
}
const size = () => page && page.style.setProperty('--u', `${(window.innerHeight / 2) * Math.min(1, window.innerWidth / window.innerHeight / 1.32)}px`);

// ── From its last minute to the dark ───────────────────────────
const keys = (e) => { if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return; if (run && run.at === 'page' && (e.key === 'Enter' || e.key === ' ') && page.contains(document.activeElement)) { e.stopPropagation(); return; } if (run && run.at !== 'coming') { e.stopPropagation(); e.preventDefault(); } };
function begin(late) {
  run = { at: 'coming', t: 0, late, near: doom.far < SEEN, plan: late ? LATE : doom.far < SEEN ? NEAR : FARS, wind: wind(), locked: false, blown: false, hushed: false };
  leaveFire(); if (!late) duckMusic(true); // (you get up from the fire you sit at)
}
/** No light of it in the sky, and no dust. */
const dark = () => { rockU.rockFlash.value.set(0, 0, 0, 0); rockU.rockDust.value = 0; };
/** It is called off: the clock was set back, or the calm mode switched on. */
function callOff() {
  run.wind.stop(1.5); if (run.locked) activity.leave('dialog'); window.removeEventListener('keydown', keys, true); dark(); document.body.classList.remove('ending-now'); hush(false); duckMusic(false); if (page) { window.removeEventListener('resize', size); page.remove(); page = null; } useOpening(null); run = null;
}
/** Nobody walks off now, and nothing lies over the picture (nor hides it, as photo mode does). */
function hold() {
  if (run.locked) return; leavePhoto(); leaveFire(); run.locked = activity.enter('dialog'); if (telescopeOpen()) closeTelescope(); for (const p of document.querySelectorAll('.panel:not([hidden]), .popover:not([hidden])')) togglePanel(p.id, false); document.body.classList.add('ending-now'); if (document.pointerLockElement) document.exitPointerLock();
}
function step(dt) {
  const R = run, P = R.plan; if (R.at !== 'coming' && !R.chosen && !struck()) { callOff(); return; }
  if (R.at === 'coming') {
    if (!doom.on || (!struck() && doom.fall === 0)) { callOff(); return; }
    const k = doom.fall; R.wind.set(0.75 * smooth(0, 1, k));
    if (!R.said && k > 0.04) { R.said = true; if (friend && friendNear(34)) { friend.st.together = true; friend.st.met = true; friend.say('Come here. Hold my hand.', 7); } }
    // your eyes go to it: over your shoulder, the horizon low in the picture (never in one go, and you may still look away until the last seconds)
    if (k > 0.5) { const w = (1 - Math.exp(-dt * 2.2 * smooth(0.5, 0.85, k))), D = doom.dir; if (Math.hypot(D.x, D.z) > 0.1 && R.near) camState.yaw += angDiff(camState.yaw, Math.atan2(-D.x, -D.z)) * w; camState.pitch += ((R.near ? -0.06 : 0.02) - camState.pitch) * w; camState.dist += (6.6 - camState.dist) * w * 0.5; }
    if (k > 0.72) hold();
    if (struck()) { R.at = 'down'; R.t = 0; hold(); cover(); window.addEventListener('keydown', keys, true); if (R.near && !R.late) rockU.rockFlash.value.set(doom.dir.x, Math.max(-0.12, doom.dir.y), doom.dir.z, 0).normalize(); else rockU.rockFlash.value.set(0, -1, 0, 0); rockU.rockFlash.value.w = 0; }
    return;
  }
  R.t += dt; const t = R.t, light = page && page.querySelector('.en-light');
  if (R.at === 'down') {
    if (!R.late) rockU.rockFlash.value.w = R.near ? 1.34 * smooth(0, reduceMotion ? 3 : 1.7, t) : 0.84 * smooth(0, reduceMotion ? 4 : 2.2, t) * (1 - 0.6 * smooth(4, 13, t)); // (there the horizon lights up all round, as at sunrise, only in every direction)
    if (P.dust) rockU.rockDust.value = clamp((t - P.dust[0]) / (P.dust[1] - P.dust[0]), 0, 1);
    if (!R.blown && t > P.loud) { R.blown = true; blow(R.near ? 1 : R.late ? 0.35 : 0.6); if (!R.near && !R.late) { shake(0.9, 9); thump(player.x, player.z, 0.4); } } // (near, there is nothing left to be seen shaking)
    R.wind.set(R.blown ? (R.near ? 1 : 0.9) * (1 - 0.5 * smooth(P.turn[0], P.turn[1], t)) : 0.45);
    if (light) {
      const pale = P.pale ? smooth(P.pale[0], P.pale[1], t) : 0, turn = smooth(P.turn[0], P.turn[1], t);
      light.style.opacity = Math.max(pale, P.pale ? 0 : turn).toFixed(3); light.style.backgroundColor = mix(COOLS, P.pale ? turn : 0.6 + 0.4 * turn);
    }
    if (!R.hushed && t > P.hush) { R.hushed = true; hush(true, 2.4); R.wind.stop(2.6); }
    if (t > P.page) lastPage();
  }
}

// ── The last page ──────────────────────────────────────────────
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const round = (km) => { const n = km / 80; return n < 0.4 ? '' : n < 0.62 ? ', as far as half way round the world' : n < 1.2 ? ', as far as once round the world' : `, as far as ${Math.round(n)} times round the world`; };
/** What has been made and stands somewhere, each kind once, in the order it was made. */
function made() {
  const out = [], put = (name) => { if (name && !out.includes(name)) out.push(name); };
  for (const it of built()) { const K = builtKind(it.kind); if (it.kind !== 'pad') put((K && K.name) || ''); } for (const m of store.machines || []) { const r = recipeOf(m.kind); put(r && r.name); }
  return out.map((n) => n.toLowerCase());
}
const few = (names, n) => (names.length > n ? `${names.slice(0, n).join(', ')} and ${some(names.length - n, 'more', 'more')}` : list(names));
function tale() {
  const A = account(), r = rocketState(), rows = [], things = made(), short = Object.keys(FAR).filter((id) => ITEM[id] && !everHad(id)).map((id) => ITEM[id].name.toLowerCase());
  const head = r.ready ? 'The rocket stood ready, and you stayed.' : r.done.length > 4 ? 'So near. A few days more, and you would have flown.' : r.done.length ? 'You had begun. It was not enough, this time.' : 'Eighty days are soon gone.';
  rows.push(['How far you went', `${A.km < 10 ? A.km.toFixed(1) : Math.round(A.km).toLocaleString('en')} km${round(A.km)}`]);
  if (roundTold()) rows.push(['Round the world', roundTold()]);
  if (A.places) rows.push(['Places you found', String(A.places)]);
  rows.push(['What you made', things.length ? cap(few(things, 5)) : 'A fire, now and then']);
  rows.push(['Of the rocket', r.done.length ? `${r.done.length} of its ${PARTS.length} parts: ${few(PARTS.filter((p) => r.done.includes(p.id)).map((p) => p.name.toLowerCase()), 4)}` : 'Not a part of it stood yet']);
  if (short.length && !r.ready) rows.push(['Never found', cap(few(short, 5))]);
  const books = [...(A.fish ? [some(A.fish, 'kind of fish', 'kinds of fish')] : []), ...(A.flowers ? [some(A.flowers, 'flower')] : []), ...(A.finds ? [some(A.finds, 'small find')] : [])]; if (books.length) rows.push(['In your journal', cap(list(books))]);
  return `<h2>${esc(head)}</h2><dl>${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl><div class="en-do"><button type="button" class="en-go" data-do="again">Begin this world again</button><button type="button" class="en-more" data-do="other">Another world</button></div><p class="en-small">Again: the same land, on its first morning. You keep your journal, and what you know.</p>`;
}
function lastPage() {
  const R = run; R.at = 'page'; cover().classList.add('told'); page.querySelector('.en-light').style.cssText = 'opacity:1;background-color:#05060b'; useOpening({ covering: true, step() {}, ready() {} }); dark(); hush(true, 0.5);
  const el = page.querySelector('.en-page'); el.innerHTML = tale(); el.hidden = false; void el.offsetWidth; embers(page.querySelector('.en-sky')); page.querySelector('.en-sky').classList.add('in');
  setTimeout(() => { el.classList.add('in'); chord([N(-29), N(-17), N(-14), N(-10), N(-5)], 0.035, 5, 40, 12); bell([N(-5), N(2), N(5)], 0.035, 0.7, 4.5, 'music'); }, 900); setTimeout(() => el.querySelector('[data-do=again]').focus({ preventScroll: true }), 2300);
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (!b || R.chosen) return; R.chosen = true; page.classList.add('going'); setTimeout(() => { if (b.dataset.do === 'again') beginAgain(); else goToWorld(String(randomSeed()), true); }, 900); });
}
/** Beside the page: the planet's dark edge, a glow where it came down, and embers going up from it and out. Drawn 30 times a second, no more. */
function embers(canvas) {
  const g = canvas.getContext('2d'), r = mulberry32(80), stars = Array.from({ length: 170 }, () => [r(), r(), 0.4 + r() * 1.1, 0.12 + r() * 0.5]), E = Array.from({ length: 70 }, () => ({ t: r(), v: 0.045 + r() * 0.06, a: (r() - 0.5) * 0.7, s: r(), w: r() * TAU })); let last = 0;
  const draw = (now) => {
    if (!page) return; requestAnimationFrame(draw); if (now - last < 32) return; const dt = Math.min(0.1, (now - last) / 1000), T = now / 1000; last = now;
    const k = Math.min(window.devicePixelRatio || 1, 1.5), w = Math.round(canvas.clientWidth * k), h = Math.round(canvas.clientHeight * k); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); const wide = w > h * 1.2, cx = wide ? w * 0.86 : w * 0.7, cy = wide ? h * 1.36 : h * 0.02 - h * 0.6, rad = wide ? h * 0.98 : h * 0.75, hit = wide ? -TAU / 4 - 0.34 : TAU / 4 + 0.3, hx = cx + Math.cos(hit) * rad, hy = cy + Math.sin(hit) * rad;
    for (const [x, y, s, a] of stars) { const px = x * w, py = y * h; if (Math.hypot(px - cx, py - cy) < rad + 2) continue; g.fillStyle = `rgba(214,222,240,${a})`; g.beginPath(); g.arc(px, py, s * k * 0.7, 0, TAU); g.fill(); }
    // the air over its edge, thin and brown now; the dark of it; the light along the edge, strongest where it is hit
    let q = g.createRadialGradient(cx, cy, rad * 0.985, cx, cy, rad * 1.16); q.addColorStop(0, 'rgba(196,104,58,0.34)'); q.addColorStop(0.25, 'rgba(120,58,40,0.13)'); q.addColorStop(1, 'rgba(40,22,30,0)'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, rad * 1.16, 0, TAU); g.fill();
    q = g.createRadialGradient(cx, cy, rad * 0.5, cx, cy, rad); q.addColorStop(0, '#07070c'); q.addColorStop(0.9, '#0d0b11'); q.addColorStop(1, '#1d1214'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.fill();
    const beat = 0.86 + 0.14 * Math.sin(T * 0.9); g.save(); g.globalCompositeOperation = 'lighter'; q = g.createRadialGradient(hx, hy, 0, hx, hy, h * 0.42); q.addColorStop(0, `rgba(255,150,84,${0.62 * beat})`); q.addColorStop(0.14, `rgba(255,96,44,${0.3 * beat})`); q.addColorStop(0.5, 'rgba(150,44,24,0.09)'); q.addColorStop(1, 'rgba(60,16,12,0)'); g.fillStyle = q; g.fillRect(hx - h * 0.42, hy - h * 0.42, h * 0.84, h * 0.84);
    for (const e of E) {
      e.t += dt * e.v; if (e.t > 1) { e.t = 0; e.a = (Math.random() - 0.5) * 0.7; } const d = e.t * h * (0.5 + 0.35 * e.s), a = hit + e.a, x = hx + Math.cos(a) * d + Math.sin(T * 0.6 + e.w) * 9 * k * e.t - d * 0.16, y = hy + Math.sin(a) * d + Math.cos(T * 0.5 + e.w) * 5 * k * e.t, f = smooth(0, 0.08, e.t) * (1 - e.t) ** 1.5, s = (0.8 + 1.5 * e.s) * k;
      g.fillStyle = `rgba(255,${Math.round(150 - 70 * e.t)},${Math.round(80 - 50 * e.t)},${(0.85 * f).toFixed(3)})`; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
    }
    g.restore();
  };
  requestAnimationFrame(draw);
}

/** The switch in the settings: whether there is a rock at all. */
function rockSwitch() {
  const at = $('fishingMode'); if (!at || $('rockMode')) return; const row = document.createElement('label'), sel = document.createElement('select'); sel.id = 'rockMode'; sel.innerHTML = `<option value="on">Strikes on day ${DAYS}</option><option value="off">No asteroid</option>`; row.append('The rock ', sel); at.closest('label').after(row);
  // (a world that has gone on past its day in the calm mode cannot have it back)
  const sync = () => { sel.value = noRock() ? 'off' : 'on'; sel.options[0].disabled = noRock() && daysGone() >= STRIKE; }; sync(); sel.addEventListener('focus', sync); onDoom((what) => { if (what === 'calm') sync(); });
  sel.addEventListener('change', () => { setNoRock(sel.value === 'off'); toast(noRock() ? 'No asteroid: the days go on without an end.' : `The rock is there again. It strikes on day ${DAYS}.`, 5); });
}

export function initEnding() {
  rockSwitch();
  registerCommand('doom', 'doom <day> [hour]: put the calendar to a day (1 to 80, the rock comes at nine in the evening of the 80th) | doom off | doom on', (a) => {
    if (a[0] === 'off' || a[0] === 'on') { setNoRock(a[0] === 'off'); return a[0] === 'off' ? 'No asteroid.' : noRock() ? 'This world has outlived its day: there is none here any more (doom 5 brings it back).' : 'There it is again.'; }
    const d = parseFloat(a[0]); if (!(d > 0)) return `Day ${Math.floor(daysGone()) + 1}. ${doom.on ? `${doom.left.toFixed(1)} days left; it looks ${(doom.size * 114.6).toFixed(1)} degrees wide.` : 'There is no asteroid.'}`;
    setDay(d, a[1] === undefined ? undefined : +a[1]); return `Day ${Math.floor(d)}.`;
  });
  registerCommand('endnow', 'endnow [seconds]: the last seconds before the rock comes down', (a) => { if (noRock()) return 'There is no asteroid (doom on).'; setDays(STRIKE - (parseFloat(a[0]) || FALL + 1) / DAY); return 'It is coming.'; });
  hooks.frame.push((dt) => {
    lastHours(dt); if (run) { step(dt); return; }
    if (!doom.on || activity.within('launch') || busy() || document.body.classList.contains('arriving')) return; // (asleep, or while hours go by, you wake first)
    if (struck()) begin(true); else if (doom.fall > 0) begin(false);
  });
}
