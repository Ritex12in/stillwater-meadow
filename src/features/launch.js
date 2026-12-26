// Leaving (docs/around-the-world.md, "The rocket"): with this the game is won. You climb in, with whoever comes along; a count down from
// ten that can be broken off; the climb, first from the ground, then from the ship's side as the tower's arm swings away and the land
// falls; and out of the cloud this very planet in the round window, and the rock on its way to it (features/launchscene.js). At the end
// a page that says what you did and what you bring, and from there to a new planet, or back to the hour before you left.
//
// Up to the cloud all this happens in the game's own world, one stage after the other, each with its own way of holding the camera;
// after it the world stands still and is not drawn (ui/loading.js covered()). Nothing is lost by it: the world's save knows of the
// launch only once you fly on. features/rocket.js fetches this module when somebody climbs in, not before.
import * as THREE from 'three';
import './launch.css';
import { scene, camera } from '../core/render.js';
import { hooks } from '../core/state.js';
import { TAU, clamp, damp, lerp, smooth } from '../core/math.js';
import { wayOut, waysAt } from '../core/fold.js';
import { heightAt } from '../core/shape.js';
import { reduceMotion, say as word } from '../core/env.js';
import { audio, playing } from '../systems/audio.js';
import { activity } from '../systems/activity.js';
import { hero, player } from '../characters/player.js';
import { store, saveSoon, flush, goToWorld, randomSeed } from '../systems/save.js';
import { daysGone, setDays, dayNow, yearNow } from '../systems/clock.js';
import { sunDir, cur } from '../systems/time.js';
import { restQuality } from '../systems/quality.js';
import { leaveDoom, noRock, sizeAt, strikeWay, STRIKE } from '../systems/doom.js';
import { treeSpots } from '../world/vegetation.js';
import { PLACES } from '../world/rocketmodel.js';
import { RocketFire } from '../world/rocketfire.js';
import { useOpening } from '../ui/loading.js';
import { toast, togglePanel, anyPanelOpen } from '../ui/hud.js';
import { friend } from './friend.js';
import { duckMusic } from './music.js';
import { rocketHere, inWorld, flight, lostDay, seeVapour, landAt, UNTRIED } from './rocket.js';
import { account, petsCome, friendComes, leaveBehind, list, some, cap } from './crew.js';
import { roar, hiss, clang, bell, chord, bang } from './rocketsound.js';
import { roundTold } from './around.js';
import { openFlight, toHome, FLIGHT, STRIKES } from './launchscene.js';

/** How long each part takes (s), and at how many seconds before zero things begin. */
const COUNT = 10, GROUND = 8, FLANK = 8.4, AT = { hoses: 8, arm: 6.2, vapour: 5, fire: 3 };
/** How high the ship is `t` seconds after it lets go (m). */
const climb = (t) => (t > 0 ? 3.7 * t * t * (1 + 0.06 * t) : 0);
const N = (n) => 440 * 2 ** (n / 12); // (steps from the A above middle C)
let run = null;

// ───────────── the page over the picture ─────────────
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function page() {
  const el = document.createElement('section'); el.className = 'launch'; el.id = 'launch'; el.setAttribute('aria-label', 'The launch');
  el.innerHTML = '<canvas class="la-sky" aria-hidden="true"></canvas><div class="la-shade"></div><p class="la-count" aria-live="assertive"></p><div class="la-words" aria-live="polite"></div><div class="la-foot"><button type="button" class="la-more" data-do="on"></button><button type="button" class="la-more" data-do="off"></button></div><div class="la-page" hidden></div>';
  document.body.append(el); const $ = (c) => el.querySelector(c), size = () => el.style.setProperty('--u', `${(window.innerHeight / 2) * Math.min(1, window.innerWidth / window.innerHeight / 1.32)}px`); size();
  return { el, sky: $('.la-sky'), shade: $('.la-shade'), count: $('.la-count'), words: $('.la-words'), foot: $('.la-foot'), on: $('[data-do=on]'), off: $('[data-do=off]'), last: $('.la-page'), size };
}
/** One line of the story at a time, as in the opening. */
function say(R, words) {
  const w = R.page.words; for (const p of [...w.children]) { p.classList.remove('in'); setTimeout(() => p.remove(), 700); } if (!words) return;
  const p = document.createElement('p'); p.textContent = words; w.append(p); void p.offsetWidth; p.classList.add('in');
}
const feet = (R, on, off) => { R.page.on.textContent = on; R.page.off.textContent = off; R.page.foot.hidden = !on && !off; };

// ───────────── one part after the other ─────────────
/** A part of it: `each(t, dt)` as it goes on, for `secs`. In the game's world its time is the game's; over the game's picture it is the page's (`own`). Gives 'on' when it is over or hurried, 'off' when it is broken off. */
const part = (R, secs, each, own = false) => new Promise((done) => { R.now = { t: 0, secs, each, own, done }; });
function step(R, dt, own) {
  const n = R.now; if (!n || n.own !== own) return; n.t = Math.min(n.secs, n.t + dt); try { n.each(n.t, dt); } catch (e) { console.error('launch', e); n.t = n.secs; }
  if (n.t >= n.secs && R.now === n) { R.now = null; n.done('on'); }
}
const hurry = (R, to) => { const n = R.now; if (n) n.t = Math.max(n.t, to === undefined ? n.secs : Math.min(to, n.secs)); }, breakOff = (R) => { const n = R.now; if (n) { R.now = null; n.done('off'); } };
/** The picture closes, or opens. */
const shade = (R, to, secs) => { const s = R.page.shade; s.style.transitionDuration = `${secs}s`; void s.offsetWidth; s.style.opacity = to; return new Promise((r) => setTimeout(r, secs * 1000 + 30)); };

/** A place to look from: about `far` metres off, `up` over the ground there, about `turn` round from the ship's front, where no hill and no tree stands between. `low`: what must be seen of the ship, from the ground up (m). */
function lookout(far, up, turn, wide, low = 3) {
  const S = rocketHere(), p = new THREE.Vector3(), best = new THREE.Vector3(); let least = Infinity, way = turn;
  for (let i = 0; i < 31; i++) for (const m of [1, 0.82, 1.2]) {
    const a = turn + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (wide / 15); inWorld(Math.sin(a) * far * m, 0, Math.cos(a) * far * m, p); const g = heightAt(p.x, p.z); if (g < 0.1) continue; p.y = g + up; let bad = Math.abs(a - turn) * 1.4 + Math.abs(m - 1) * 2 + Math.abs(g - S.y) * 0.12;
    const dx = S.x - p.x, dz = S.z - p.z, L = Math.hypot(dx, dz); for (let k = 1; k < 9; k++) { const u = k / 9; bad += Math.max(0, heightAt(p.x + dx * u, p.z + dz * u) + 0.4 - lerp(p.y, S.y + low, u)) * 4; }
    for (const t of treeSpots) { const ax = t.x - p.x, az = t.z - p.z; if (Math.abs(ax) > far * 1.3 || Math.abs(az) > far * 1.3) continue; const along = (ax * dx + az * dz) / L, off = Math.abs(ax * dz - az * dx) / L; if (along > -4 && along < L - 7 && off < 2.6 + along * 0.05) bad += along < 14 ? 7 : 1.6; }
    if (bad < least) { least = bad; best.copy(p); way = a; }
  }
  return { at: best, turn: way, far: Math.hypot(best.x - S.x, best.z - S.z) };
}

// ───────────── the camera, while it is the game's own world that is seen ─────────────
const V = new THREE.Vector3(), W = new THREE.Vector3(), aim = new THREE.Vector3();
/** Look from one spot at another, the ship `side` of the picture's half height right of the middle (so that words have room), shaken by `jolt`. */
function look(R, from, to, fov, side = 0, jolt = 0) {
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.position.copy(from); const floor = heightAt(from.x, from.z) + 0.5; if (camera.position.y < floor) camera.position.y = floor;
  camera.lookAt(to); if (side) camera.rotateY(Math.atan(side * Math.tan((fov * Math.PI) / 360) * Math.min(1, Math.max(0, camera.aspect - 0.8)))); if (jolt > 0.001 && !reduceMotion) { const k = jolt * 0.006; camera.rotateX((Math.random() - 0.5) * k); camera.rotateY((Math.random() - 0.5) * k); camera.rotateZ((Math.random() - 0.5) * k * 0.7); }
}
hooks.camera.unshift((dt, target) => { if (!run || !run.world) return false; run.stay(target); step(run, dt, false); if (run && run.world && run.eye) run.eye(dt); return true; });

// ───────────── the parts in the world ─────────────
const DOWN = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
/** What burns and smokes this frame (called by features/rocket.js, in between its own fire's beginning and end). */
function burn(dt, t) {
  const R = run, S = rocketHere(), F = S.fire; if (!R || !F || !R.world) return; if (R.vapour) seeVapour(t); S.heat = Math.max(S.heat, R.power);
  inWorld(0, PLACES.bell + flight.up, 0, from); const h = flight.up, near = h < 15; F.burn(dt, t, from, DOWN, R.power, { long: 11, strike: near ? 1.5 + h : null, floor: S.y + 0.2, ring: 4.4 + h * 0.12, smoke: near }); if (!R.bad) F.lift(dt, S.x, S.y, S.z, h, R.power);
  if (R.puff > 0) { R.puff -= dt; for (const side of [-1, 1]) { const a = side * (1.1 + Math.random() * 0.3), p = inWorld(Math.sin(a) * 2.2, 11.4, Math.cos(a) * 2.2, V), q = inWorld(Math.sin(a) * 3.2, 11.4, Math.cos(a) * 3.2, W); if (Math.random() < dt * 26) F.cloud(p.x, p.y, p.z, (q.x - p.x) * 7, 0.4 - Math.random(), (q.z - p.z) * 7, 1.6 + Math.random(), 0.25, 1.1 + Math.random() * 0.6, 0, 1, -0.5); } }
}
hooks.rocketFire = burn;
/** The smoke as it lies `t` seconds after the ship let go: laid anew, all of it at once (the picture went back to an earlier moment). */
function smokeAt(t) {
  const S = rocketHere(), F = S.fire, dt = 1 / 30; if (!F) return; F.clear();
  for (let s = -AT.fire; s < t; s += dt) { const h = climb(s), near = h < 15; F.burn(dt, s + 9, inWorld(0, PLACES.bell + h, 0, from), DOWN, smooth(-AT.fire + 0.35, -0.8, s), { long: 11, strike: near ? 1.5 + h : null, floor: S.y + 0.2, ring: 4.4 + h * 0.12, smoke: near }); F.lift(dt, S.x, S.y, S.z, h, smooth(-AT.fire + 0.35, -0.8, s)); F.end(dt, s + 9); }
}

/** The count: round the ship and slowly nearer, the tower letting go of it. */
async function count(R) {
  const S = rocketHere(), v = lookout(38, 3.2, 0.62, 1.9, 1.2), turn = reduceMotion ? 0 : 0.36, eye = new THREE.Vector3(), done = {}; let was = 11;
  R.eye = () => { const t = R.now ? R.now.t : COUNT, k = t / COUNT, a = v.turn - turn * 0.5 + turn * k, far = lerp(v.far, v.far * 0.84, smooth(0, 1, k)); inWorld(Math.sin(a) * far, 0, Math.cos(a) * far, eye); eye.y = lerp(v.at.y, Math.max(v.at.y, heightAt(eye.x, eye.z) + 3) + 3.5, k); aim.set(S.x, S.y + 13, S.z); look(R, eye, aim, 48, 0.62, R.power * 0.6); };
  feet(R, word('Click, or press Space, to go now', 'Tap to go now'), word('Not yet (Esc)', 'Not yet')); R.skip = () => hurry(R, COUNT - AT.fire); R.quit = () => breakOff(R); R.vapour = true;
  R.at = 'count'; const how = await part(R, COUNT, (t, dt) => {
    const left = COUNT - t, n = Math.max(1, Math.ceil(left - 1e-6)); if (n !== was) { was = n; R.page.count.textContent = n; R.page.count.classList.remove('tick'); void R.page.count.offsetWidth; R.page.count.classList.add('tick'); bell([n > 3 ? 523.25 : 659.25], 0.1, 0, 1.2); }
    if (left < AT.hoses && !done.hoses) { done.hoses = true; hiss(S.x, S.z, 1.6, 0.5); clang(S.x, S.z, 420, 0.3, 0.4, 160); }
    if (left < AT.arm && !done.arm) { done.arm = true; clang(S.x, S.z, 210, 0.45, 0.9, 200); } flight.arm = smooth(AT.hoses, AT.arm - 2.4, left);
    if (left < AT.vapour && !done.vapour) { done.vapour = true; R.puff = 2.4; hiss(S.x, S.z, 2.4, 0.6, 2400); }
    if (left < AT.fire && !done.fire) { done.fire = true; R.roar = roar(S.x, S.z, AT.fire + (R.bad ? 1.4 : GROUND + 1), 1); feet(R, '', word('Not yet (Esc)', 'Not yet')); R.skip = null; }
    R.power = damp(R.power, left < AT.fire - 0.35 ? 0.35 + 0.65 * smooth(AT.fire - 0.35, 0.6, left) : 0, 6, dt); S.shaking = 0;
  });
  R.page.count.textContent = ''; return how;
}
/** The engine that nobody tried out goes out again, with much smoke. The ship stands where it stood. */
async function goesOut(R) {
  const S = rocketHere(); feet(R, '', ''); R.quit = R.skip = null; if (R.roar) R.roar.stop(0.5); bang(S.x, S.z, 0.7); let puffs = 0;
  R.at = 'out'; await part(R, 4.2, (t, dt) => { R.power = damp(R.power, t < 1.1 ? 0.25 + 0.55 * Math.random() : 0, 9, dt); const F = S.fire; if (F && (puffs += dt * (t < 2 ? 26 : 6)) >= 1) while (puffs >= 1) { puffs--; const a = Math.random() * TAU, v = 1.5 + Math.random() * 6; F.cloud(S.x + Math.cos(a) * 2, S.y + 1.6 + Math.random() * 1.6, S.z + Math.sin(a) * 2, Math.cos(a) * v, 1 + Math.random() * 3.4, Math.sin(a) * v, 4 + Math.random() * 5, 0.7, 1.8 + Math.random() * 2.6, 0.1, 0.17 + Math.random() * 0.2, 1.1); } if (t > 0.9 && !R.told) { R.told = true; say(R, 'It coughs, and goes out.'); } });
}
/** Off the ground, seen from the grass; then from the ship's own side, back to the moment the tower lets it go. */
async function rise(R) {
  const S = rocketHere(), v = lookout(78, 1.7, 0.75, 2.6, 6), to = new THREE.Vector3(S.x, S.y + 12, S.z); feet(R, word('Click, or press Space, to go on', 'Tap to go on'), 'Skip'); R.skip = () => hurry(R); R.quit = () => { R.jump = true; hurry(R); }; R.vapour = false; let fov = 44;
  R.eye = (dt) => { const h = flight.up; W.set(S.x, S.y + 12 + h * 0.985, S.z); if (reduceMotion) to.copy(W); else to.lerp(W, 1 - Math.exp(-dt * 5)); fov = lerp(44, 27, smooth(20, 260, h)); look(R, v.at, to, fov, 0.42 * (1 - smooth(40, 200, h)), 1.5 * (1 - smooth(10, 230, h)) + 0.15); };
  R.at = 'ground'; await part(R, GROUND, (t) => { flight.up = climb(t); flight.turn = 0.05 * t * smooth(2, 6, t); R.power = 1; });
  if (R.jump) return;
  // at its side, looking down past the fins: first the arm and the tower go by, then the land grows small
  const eye = new THREE.Vector3(), down = new THREE.Vector3(), t0 = 1.25; if (R.roar) R.roar.stop(0.5); R.roar = roar(0, 0, FLANK + 7.2, 0.85, true); const paint = R.sky && R.sky.ready; let faded = false;
  R.eye = () => { const h = flight.up, k = smooth(30, 420, h); inWorld(lerp(3.5, 3.9, k), 21.2 + h, lerp(4.6, 3.3, k), eye); inWorld(lerp(-1.4, 0.7, k), lerp(9, 2, k) + h, lerp(-1.6, 0.4, k), down); look(R, eye, down, 64, 0.1, 0.9 - 0.4 * k); };
  smokeAt(t0); R.at = 'flank'; await part(R, FLANK, (t) => { flight.up = climb(t + t0); flight.turn = 0; R.power = 1; if (paint && !faded && t > FLANK - 1.3) { faded = true; R.sky.draw(0); R.page.sky.style.transitionDuration = '1.2s'; R.page.sky.classList.add('in'); } });
}

// ───────────── and out of it ─────────────
/** The other ships that go up while you look (features/launchscene.js), and how many that is in words. */
const others = (R) => (R.sky ? R.sky.others : []), COUNT_OF = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** What is said on the way, and when. */
function lines(R) {
  const L = R.left, night = R.sun[0] * R.up[0] + R.sun[1] * R.up[1] + R.sun[2] * R.up[2] < -0.05, f = R.friend, n = others(R).length, count = `${f ? 'Your friend counts' : 'You count'} ${COUNT_OF[n] || n}.`;
  return [
    [2.2, 7.4, night ? 'Down there it is still night.' : 'There is the land you walked.'],
    [8.6, 14.2, f ? 'Your friend looks for the lake, and finds it.' : 'From here you can see all of it at once.'],
    L === Infinity ? [15.4, 21.4, 'It is very quiet. Somewhere out there is another one.'] : [15.4, n && !R.hit ? 18.2 : 20.2, 'It is very quiet.'],
    ...(n && !R.hit ? [[18.4, 22, n === 1 ? 'And from another shore another small light goes up.' : 'From other shores, too, small lights go up. ' + count]] : []), // (whoever left the ashes warm, and the bread, and the word on the flag)
    ...(R.hit ? [[21.6, 25.8, 'Then the rock goes by.'], [STRIKES + 1.6, STRIKES + (n ? 5.2 : 6.2), 'It makes no sound out here.'], ...(n ? [[STRIKES + 5.8, STRIKES + 10.4, n === 1 ? 'And there, gone up from another shore, is another small light.' : 'And all around it are small lights, gone up from other shores. ' + count]] : [])] : L === Infinity ? [] : [[FLIGHT - 4.8, FLIGHT, L > 50 ? 'The rock is only a small light yet.' : L > 12 ? 'And there is the rock, on its way.' : 'The rock goes by, as big as a mountain, and turns.']]), // (as the window opens out it comes into sight)
  ];
}
async function way(R) {
  R.at = 'way'; R.world = false; R.eye = null; R.power = 0; useOpening({ covering: true, step() {}, ready() {} }); R.page.sky.style.transitionDuration = R.jump ? '0.6s' : '1.2s'; R.page.sky.classList.add('in'); hush(true); if (!R.sky) shade(R, 1, 0.8);
  const L = lines(R), end = R.hit ? STRIKES + (others(R).length ? 10.8 : 6.6) : FLIGHT + 0.4, marks = [...L.map((l) => l[0] - 0.2), end], S = R.sky; let said = -1, cut = false, bells = 0, up = 0; const go = others(R); R.quit = () => { R.jump = true; hurry(R); }; R.skip = () => { const t = R.now ? R.now.t : 0, m = marks.find((q) => q > t + 0.5); hurry(R, m); }; feet(R, word('Click, or press Space, to go on', 'Tap to go on'), 'Skip');
  const quiet = R.jump ? null : chord([N(-24), N(-17), N(-8), N(-5)], 0.035, 5, FLIGHT - 6, 7); R.hum = quiet; if (R.jump) { say(R, ''); R.t = end; R.draw(0); return; }
  await part(R, end, (t, dt) => {
    R.t = t; if (R.jump) { R.t = end; return; } const k = L.findIndex((l) => t >= l[0] && t < l[1]); if (k !== said) { said = k; say(R, k < 0 ? '' : L[k][2]); }
    if (!cut && t > 7.2) { cut = true; if (R.roar) R.roar.stop(0.9); R.roar = null; } if (R.hit && t > STRIKES && !bells) { bells = 1; bell([N(-24)], 0.12, 0, 5, 'music'); }
    if (up < go.length && t > go[up] + 0.4) { bell([N([12, 15, 19, 17, 22, 24, 27, 31][up % 8])], 0.016, 0, 3.4, 'music'); up++; }
    if (S) R.draw(dt);
  }, true);
  say(R, '');
}
const hush = (yes) => { if (!playing()) return; for (const b of ['ambience', 'animals']) audio.buses[b].gain.setTargetAtTime(yes ? 0 : audio.volumes[b], audio.ctx.currentTime, 0.35); };

// ───────────── the last page ─────────────
const round = (km) => { const n = km / 80; return n < 0.4 ? '' : n < 0.62 ? ', as far as half way round the world' : n < 1.2 ? ', as far as once round the world' : `, as far as ${n < 9.5 ? String(Math.round(n * 2) / 2).replace('.5', '½').replace(/^0½/, '½') : Math.round(n)} times round the world`; };
function tale(R) {
  const A = R.tale, left = R.left, days = Math.floor(left), head = left === Infinity ? `You left on day ${A.day}.` : R.hit ? 'You left at the very last.' : `You left on day ${A.day}, with ${some(days, 'day')} to spare.`, rows = [];
  rows.push(['How far you went', `${A.km < 10 ? A.km.toFixed(1) : Math.round(A.km).toLocaleString('en')} km${round(A.km)}`]);
  if (roundTold()) rows.push(['Round the world', roundTold()]);
  const them = [...(A.friend ? ['your friend'] : []), ...A.pets.map((p) => p.name || `the ${p.kind}`)]; rows.push(['With you', them.length ? cap(list(them)) : 'Nobody. It is a quiet ship']); if (A.stay.length) rows.push(['Stayed behind', cap(list(A.stay))]); const n = others(R).length; if (n) rows.push(['From other shores', `${cap(COUNT_OF[n] || String(n))} more ${n > 1 ? 'ships' : 'ship'} went up that day`]);
  const seeds = [...(A.seeds ? [some(A.seeds, 'seed')] : []), ...(A.food >= 1 ? [`food for ${some(A.food, 'day')}`] : [])]; rows.push(['For the new land', seeds.length ? cap(list(seeds)) : 'Only what you wear']);
  const books = [...(A.fish ? [some(A.fish, 'kind of fish', 'kinds of fish')] : []), ...(A.flowers ? [some(A.flowers, 'flower')] : []), ...(A.finds ? [some(A.finds, 'small find')] : [])]; rows.push(['In your journal', books.length ? cap(list(books)) : 'Many empty pages']);
  if (A.places) rows.push(['Places you found', String(A.places)]); const old = (store.flights || []).length; if (old) rows.push(['Planets before this one', String(old)]);
  const cards = Object.values(store.album || {}).filter((c) => c && c.img && c.world === (store.seedText || String(store.seed || ''))).slice(-4);
  return `<h2>${esc(head)}</h2><dl>${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}${cards.length ? `<div><dt>In your album</dt><dd class="la-cards">${cards.map((c) => `<img src="${esc(c.img)}" alt="${esc(c.name || '')}">`).join('')}</dd></div>` : ''}</dl><div class="la-do"><button type="button" class="la-go" data-do="fly">Fly on to a new planet</button><button type="button" class="la-more" data-do="stay">Stay in this world</button></div><p class="la-small">${cards.length || A.photos ? 'Your journal and your album go with you' : 'Your journal goes with you'}${A.friend ? ', and so does your friend' : ''}. There the days begin again at one.</p>`;
}
function ending(R) {
  const el = R.page.last; R.at = 'page'; feet(R, '', ''); R.skip = R.quit = null; el.innerHTML = tale(R); el.hidden = false; void el.offsetWidth; el.classList.add('in'); R.page.el.classList.add('told');
  if (R.hum) R.hum(3); R.hum = chord([N(-24), N(-17), N(-12), N(-8), N(-5), N(0)], 0.04, 3, 600, 4); bell([N(3), N(7), N(10), N(15)], 0.05, 0.34, 3.4, 'music');
  const go = el.querySelector('[data-do=fly]'); setTimeout(() => go.focus({ preventScroll: true }), 700);
  return new Promise((done) => { el.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) done(b.dataset.do); }); R.choose = done; });
}
/** What you carry for the new land goes into the backpack there (features/rocket.js unpacks it). */
function takeAlong(R) {
  const A = R.tale, was = store.flights || (store.flights = []); was.push({ world: store.seedText || String(store.seed || ''), day: A.day, km: Math.round(A.km), friend: A.friend, pets: A.pets.map((p) => p.name || p.kind), left: R.left === Infinity ? null : +R.left.toFixed(2), hit: !!R.hit, on: Date.now() }); if (was.length > 24) was.shift();
  store.brought = A.along; if (store.rocket) store.rocket.left = true; leaveBehind(R.pets, R.friend);
}

// ───────────── from the first step to the last ─────────────
/** Who climbs in is not to be seen on the ground any more: their figures are taken out of the picture, and put back after. */
function climbIn(R) {
  const S = rocketHere(), take = (o) => { if (o && o.parent) { R.gone.push([o, o.parent]); o.parent.remove(o); } }; take(hero && hero.root); if (R.friend && friend) take(friend.k.root); R.pets.forEach((a) => take(a.root));
  if (S.fire) S.fire.dispose(); S.fire = new RocketFire(scene, S.low, landAt, S.low ? 280 : 760); flight.low = S.low; flight.crew = R.friend ? 2 : 1; flight.up = flight.arm = flight.turn = 0;
}
function back(R) {
  const S = rocketHere(); R.world = false; useOpening(null); restQuality(3); for (const [o, p] of R.gone) p.add(o); R.gone = []; Object.assign(flight, { up: 0, arm: 0, turn: 0, crew: 0 }); if (S.fire) { S.fire.dispose(); S.fire = null; } S.heat = S.shaking = 0; S.key = '';
  camera.fov = R.fov; camera.updateProjectionMatrix(); leaveDoom(false); if (R.roar) R.roar.stop(0.4); if (R.hum) R.hum(1); hush(false); duckMusic(false); document.body.classList.remove('launching'); setDays(R.days);
}
/** Everything of the window that can be got ready before: the shaders, and this planet painted. While the picture is closed. */
async function ready(R) {
  const p = [0, 0, 0], X = waysAt(player.x, player.z), u = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, x = u(X.x), z = u(X.z), S = rocketHere(); wayOut(player.x, player.z, p); R.up = toHome(wayOut(S.x, S.z, [])); R.sun = toHome([0, 1, 2].map((k) => x[k] * sunDir.x + p[k] * sunDir.y + z[k] * sunDir.z));
  R.left = noRock() ? Infinity : Math.max(0, STRIKE - daysGone()); R.hit = !noRock() && dayNow() >= 79 && R.left > 0 ? toHome(strikeWay()) : null; const fog = scene.fog.color, day = clamp(cur.day, 0, 1), pale = [fog.r, fog.g, fog.b].map((v) => lerp(v, 1, 0.35 * day));
  try {
    const pets = R.pets; R.sky = openFlight(R.page.sky, { low: S.low }); const size = () => { R.page.size(); R.sky.size(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1); }; size(); window.addEventListener('resize', size); R.unsize = () => window.removeEventListener('resize', size);
    await R.sky.paint(S.x, S.z, { year: yearNow(), hush: () => new Promise((r) => setTimeout(r, 24)) });
    R.sky.course({ at: { x: S.x, z: S.z }, sun: R.sun, hit: R.hit, left: R.left, size: R.left === Infinity ? 0 : sizeAt(R.left), year: yearNow(), pale, who: [0, R.friend ? 1 : -1, !pets.length ? 0 : pets[0].kind === 'dog' ? 3 : 1], still: reduceMotion });
  } catch (e) { console.warn('The rocket\'s window:', e.message); if (R.sky) R.sky.stop(); R.sky = null; } // (no second picture to be had: it goes on without, over the black)
}
/** Leave. `now`: without asking whether everything stands (the typed command); `fail`: how the engine does (else by chance, if it was never tried out well). Comes back when you are back in the world, or never, if you fly on. */
export async function launch({ fail } = {}) {
  if (run) return; const S = rocketHere(), r = store.rocket; if (anyPanelOpen()) for (const p of document.querySelectorAll('.panel:not([hidden])')) togglePanel(p.id, false);
  if (!activity.enter('launch')) { toast('Not just now: finish what you are doing first.'); return; } if (document.pointerLockElement) document.exitPointerLock();
  const R = (run = { page: page(), now: null, world: false, eye: null, power: 0, puff: 0, gone: [], friend: friendComes(), pets: petsCome(), fov: camera.fov, days: daysGone(), tale: account(), t: 0, bad: fail === undefined ? !r.good && Math.random() < UNTRIED / 2 ** (r.halts || 0) : fail, stay: (target) => target.set(S.x, S.y + 1.3, S.z) }), P = R.page; let lost = false;
  R.draw = (dt) => { if (R.sky) R.sky.draw(R.t, { dt }); };
  const keys = (e) => { if (e.key === 'Tab' || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key)) return; e.stopPropagation(); if (e.repeat) return; if (e.key === 'Escape') { e.preventDefault(); if (R.quit) R.quit(); } else if ((e.key === ' ' || e.key === 'Enter') && R.skip) { e.preventDefault(); R.skip(); } };
  window.addEventListener('keydown', keys, true); P.off.addEventListener('click', (e) => { e.stopPropagation(); if (R.quit) R.quit(); }); P.el.addEventListener('click', (e) => { if (!e.target.closest('.la-page') && R.skip) R.skip(); });
  let last = performance.now(), alive = true; const loop = (now) => { if (!alive) return; const dt = clamp((now - last) / 1000, 0, 0.05); last = now; step(R, dt, true); if (R.told2) { R.t += dt; R.draw(dt); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  try {
    // in: the picture closes, and while it is closed this planet is painted
    document.body.classList.add('launching'); duckMusic(true); feet(R, '', ''); await shade(R, 1, 0.8); say(R, R.friend ? 'You climb in, both of you, and pull the hatch shut.' : 'You climb in, and pull the hatch shut.'); useOpening({ covering: true, step() {}, ready() {} });
    await Promise.all([ready(R), new Promise((done) => setTimeout(done, 2600))]); climbIn(R); say(R, ''); R.world = true; useOpening(null); restQuality(3); await new Promise((done) => setTimeout(done, 350)); shade(R, 0, 0.9);
    if ((await count(R)) === 'off') { if (R.roar) R.roar.stop(0.5); await shade(R, 1, 0.5); return; }
    if (R.bad) { await goesOut(R); await shade(R, 1, 0.7); lost = true; return; }
    leaveDoom(true); await rise(R); await way(R); R.t = Math.max(R.t, R.hit ? STRIKES + 6.6 : FLIGHT + 0.4); R.told2 = true;
    const how = await ending(R); P.last.classList.remove('in'); if (how === 'fly') { takeAlong(R); if (R.hum) R.hum(1.4); await shade(R, 1, 1.1); back(R); setDays(R.days); flush(); alive = false; goToWorld(String(randomSeed()), true); await new Promise(() => {}); }
    await shade(R, 1, 0.8);
  } finally {
    alive = false; back(R); window.removeEventListener('keydown', keys, true); if (R.unsize) R.unsize(); activity.leave('launch'); run = null; saveSoon();
    if (R.sky) R.sky.stop(); P.el.classList.add('over'); setTimeout(() => P.el.remove(), 900);
    if (lost) { r.halts = (r.halts || 0) + 1; r.tries++; lostDay('The engine went out at zero.'); }
  }
}
/** For the tests and for pictures. */
export const launchView = () => (run ? { at: run.at || 'in', part: run.now ? +run.now.t.toFixed(2) : null, t: +run.t.toFixed(2), up: Math.round(flight.up), world: run.world, ending: !run.page.last.hidden, hit: !!run.hit, left: run.left, sky: run.sky ? run.sky.view : null, choose: (what) => run.choose && run.choose(what), skip: () => run.skip && run.skip(), quit: () => run.quit && run.quit() } : null);
