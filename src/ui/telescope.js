// Looking through the telescope of the old observatory (world/observatory.js). Two pictures, one after the other: the rock
// as it is, large and turning in a round field of stars, with the days that are left; and the planet as the keeper's globe
// has it, with where the things lie that a rocket is made of. The first time, a line or two is told with each. Then the
// story's goals are done: you have been here, and you have seen.
import './telescope.css';
import * as THREE from 'three';
import { TAU, mulberry32, smooth, damp, angDiff, clamp } from '../core/math.js';
import { HOME, continentAt, landName } from '../core/shape.js';
import { say } from '../core/env.js';
import { PLANET, placeOf, latLon, wayFrom } from '../core/fold.js';
import { BALL } from '../core/measures.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { flown } from '../systems/flown.js';
import { store, saveSoon } from '../systems/save.js';
import { daysLeft, yearSeen } from '../systems/clock.js';
import { timeCtl, NOON, TILT } from '../systems/time.js';
import { doom, noRock } from '../systems/doom.js';
import { iconOf, ITEM } from '../systems/items.js';
import { quality } from '../systems/quality.js';
import { drawRock, FILLS } from '../world/asteroid.js';
import { markGoal, goalDone, landOf, landSpot, showLand, wayText, everHad, FAR } from '../features/goals.js';
import { chime } from '../features/waypoints.js';
import { globeChart } from './globemap.js';
import { mapEye, outAt, outTo, between } from './mapsheet.js';
import { toast } from './hud.js';
import { registerCommand } from './console.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
let renderer = null, box = null, on = false, page = 0, t = 0, first = false, told = 0, D = null, stars = null, target = null, bytes = null, glass = null, drawIn = 0;
let chart = null, eye = null, lands = null, aim = 0, aimT = 0, hand = false, lat = 0, lon = 0;
export const setTelescopeRenderer = (r) => { renderer = r; };
export const telescopeOpen = () => on;

// ── What is said ───────────────────────────────────────────────
const count = () => { const n = daysLeft(); return n <= 0 ? 'Today' : n === 1 ? 'One day' : `${n} days`; };
/** What the rock is like by now: one line under the days, later looks. */
const state = () => { const s = doom.stage; return s < 1 ? 'To the bare eye a grain of light. It has not moved among the stars since you last looked.' : s < 2 ? 'You can see that it turns.' : s < 3 ? 'You can count its craters.' : s < 4 ? 'There are cracks in it, and dust comes off it.' : 'It is all there is to see.'; };
const FIRST = [[flown() ? 'There is one here, too.' : 'It was not there last spring.', 0.6, 4.2], ['Every night it is a little larger. It does not move among the stars.', 4.8, 9.6], ['That is how a thing looks that comes straight at you.', 10.2, 1e9]];

// ── The rock ───────────────────────────────────────────────────
function sky() { const r = mulberry32(80); return Array.from({ length: 190 }, () => ({ x: r() * 2.3 - 1.15, y: r() * 2 - 1, s: 0.4 + r() ** 5 * 2.6, a: 0.3 + r() * 0.7, w: r() * TAU, c: r() < 0.18 ? '#ffd9b0' : r() < 0.3 ? '#bcd2ff' : '#ffffff' })); }
const SUN = new THREE.Vector3(-0.74, 0.34, 0.58);
function drawField() {
  const c = D.field, W = c.width, g = D.ctx, half = W / 2, drift = t * 0.0032, sway = [Math.sin(t * 0.9) * 0.0016 + Math.sin(t * 2.3) * 0.0008, Math.cos(t * 0.7) * 0.0016]; // (never quite still: it hangs in an old fork)
  const bg = g.createRadialGradient(half, half, 0, half, half, half); bg.addColorStop(0, '#0b1330'); bg.addColorStop(0.7, '#080d22'); bg.addColorStop(1, '#04060f'); g.fillStyle = bg; g.fillRect(0, 0, W, W);
  stars ||= sky();
  for (const s of stars) { const x = (((s.x + drift + 1.15) % 2.3) + 2.3) % 2.3 - 1.15 + sway[0], y = s.y + sway[1]; g.globalAlpha = s.a * (0.75 + 0.25 * Math.sin(t * 2.2 + s.w)); g.fillStyle = s.c; const r = (s.s * W) / 1100; g.beginPath(); g.arc(half + x * half, half + y * half, r, 0, TAU); g.fill(); if (s.s > 2) { g.globalAlpha *= 0.16; g.beginPath(); g.arc(half + x * half, half + y * half, r * 4, 0, TAU); g.fill(); } }
  g.globalAlpha = 1;
  if (!doom.on) return;
  const grow = 0.46 + 0.16 * (doom.stage / 4), n = target ? target.width : quality.opts.grass < 0.65 ? 384 : 640;
  if (!target) { target = renderer.capabilities.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(n, n) : new THREE.WebGLRenderTarget(n, n); /* (or its rim is all steps) */ bytes = new Uint8Array(n * n * 4); glass = document.createElement('canvas'); glass.width = glass.height = n; }
  if ((drawIn -= 1) <= 0) { // (it turns slowly: every third picture is enough)
    drawIn = 3; drawRock(target, { sun: SUN, glow: doom.glow }); renderer.readRenderTargetPixels(target, 0, 0, n, n, bytes); glass.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bytes.buffer), n, n), 0, 0);
  }
  const w = (grow / FILLS) * W, come = 1 + 0.035 * (1 - Math.exp(-t * 0.5)), q = w * come; // (it swims into place as the glass is set)
  if (doom.glow > 0) { const h = g.createRadialGradient(half, half, q * 0.2, half, half, q * 0.75); h.addColorStop(0, `rgba(255,110,50,${0.55 * doom.glow})`); h.addColorStop(1, 'rgba(255,90,40,0)'); g.fillStyle = h; g.fillRect(0, 0, W, W); }
  g.save(); g.translate(half + sway[0] * half, half + sway[1] * half); g.scale(1, -1); if (t < 1.6) g.filter = `blur(${((1.6 - t) * W) / 130}px)`; g.drawImage(glass, -q / 2, -q / 2, q, q); g.restore();
}

// ── The keeper's globe ─────────────────────────────────────────
/** What a rocket is made of that is not found at home, the nearest first, and where: on what other land, by its name. */
function wanted() { const own = continentAt(HOME.x, HOME.z); return Object.keys(FAR).map((key) => ({ key, L: landOf(key, HOME.x, HOME.z) })).filter((q) => q.L && q.L.far > 1500).sort((a, b) => a.L.far - b.L.far).map(({ key, L }) => ({ key, name: ITEM[key].name, from: FAR[key] + (own && L.land === own.id ? '' : ' on ' + landName(PLANET.lands[L.land])), far: L.far, lat: L.lat, lon: L.lon, h: outAt(L.lat, L.lon) })); }
const underSun = () => outAt(-TILT * Math.cos(TAU * yearSeen()), latLon(player.x, player.z).lon + (NOON - timeCtl.hour) * 15);
const newChart = () => globeChart(quality.opts.grass < 0.65 ? 512 : 1024);
let ahead = null, beat = false;
/** The globe's picture is begun as you come up to the telescope, or later to the desk (`near`: how far off the middle of the room you are, m), and kept till you go: it takes the graphics card some seconds, and whoever turned the page before that saw a black field with a ring turning in it. */
function begin(near) {
  if (!ahead && near < (goalDone('scope') ? 5 : 14)) ahead = newChart(); if (!ahead) return;
  if (near > 40) { ahead.end(); ahead = null; } else if (!ahead.whole && !ahead.failed && (!ahead.ready || (beat = !beat))) ahead.work(); // (coarse first, and then, half as fast, as sharp as it gets: its coasts were steps)
}
function makeGlobe() {
  chart = ahead && !ahead.failed ? ahead : newChart(); ahead = null; if (chart.ready) chart.look(); eye = mapEye(); lands = wanted(); D.globe.prepend(chart.canvas); aim = -1; aimT = 0; hand = false; const p = latLon(HOME.x, HOME.z); lat = p.lat; lon = p.lon;
  D.list.replaceChildren(...lands.map((q, i) => { const li = el('li'), b = el('button'); b.type = 'button'; b.innerHTML = iconOf(q.key); const text = el('span'); text.append(el('b', '', q.name), el('i', '', `${q.from}, ${(q.far / 1000).toFixed(q.far < 9500 ? 1 : 0)}\u00a0km`)); b.append(text); b.classList.toggle('got', everHad(q.key)); b.addEventListener('click', () => { aim = i; aimT = 0; hand = true; go(); }); li.append(b); return li; }));
  D.pins.replaceChildren(...lands.map((q) => { const e = el('div', 'tele-pin'); e.innerHTML = iconOf(q.key); return e; }), el('div', 'tele-pin home'));
}
function drawGlobe(dt) {
  const w = D.globe.clientWidth, h = D.globe.clientHeight; if (!chart.whole) chart.work(); if (!chart.ready) { D.globe.classList.toggle('waiting', !chart.failed); if (!chart.failed) return; } D.globe.classList.remove('waiting');
  // from one to the next, unless you have chosen; a moment at home before each
  aimT += dt; if (!hand && aimT > (aim < 0 ? 1.6 : 3)) { aimT = 0; aim = (aim + 1) % Math.max(1, lands.length); }
  const home = latLon(HOME.x, HOME.z), q = lands[aim], to = q ? { lat: q.lat * 0.72 + home.lat * 0.28, lon: home.lon + ((((q.lon - home.lon + 540) % 360) + 360) % 360 - 180) * 0.72 } : home; // (between home and the place, so that both are to be seen)
  lat = damp(lat, clamp(to.lat, -70, 70), 1.7, dt); lon += (angDiff((lon * TAU) / 360, (to.lon * TAU) / 360) * 360) / TAU * (1 - Math.exp(-1.7 * dt));
  const R = Math.min(w, h) * 0.45; eye.lookAt(lat, lon); eye.curl = 1; eye.scale = R / BALL; if (chart.ready) chart.draw(eye, w, h, Math.min(2, window.devicePixelRatio || 1), underSun(), yearSeen());
  const homeOut = outTo(placeOf(HOME.x, HOME.z)), pins = D.pins.children, set = (e, v, big) => { const p = eye.ball(v), up = p.z > 0.02; e.style.opacity = up ? (big ? 1 : 0.8 * smooth(0.02, 0.3, p.z)) : 0; e.style.transform = `translate(${(w / 2 + p.x).toFixed(1)}px, ${(h / 2 + p.y).toFixed(1)}px) translate(-50%, -100%) scale(${big ? 1.25 : 0.8})`; e.style.zIndex = big ? 3 : 1; };
  lands.forEach((l, i) => set(pins[i], l.h, i === aim)); set(pins[lands.length], homeOut, true);
  D.list.childNodes.forEach((li, i) => li.classList.toggle('on', i === aim));
  let path = ''; if (q) { const k = clamp(aimT / 1.3, 0, 1), n = 40, line = between(homeOut, q.h, n); for (let i = 0, pen = false; i <= n * k; i++) { const p = eye.ball(line[i]); if (p.z < 0) { pen = false; continue; } path += `${pen ? 'L' : 'M'}${(w / 2 + p.x).toFixed(1)} ${(h / 2 + p.y).toFixed(1)}`; pen = true; } } D.way.setAttribute('d', path);
}

// ── Opening, turning the page, closing ─────────────────────────
function build() {
  box = el('div', 'tele keep'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Through the telescope');
  box.innerHTML = `<div class="tele-page"><div class="tele-ring"><canvas></canvas><svg viewBox="-100 -100 200 200" aria-hidden="true"><path d="M-99 0H-64M64 0H99M0-99V-64M0 64V99"/>${Array.from({ length: 24 }, (_, k) => `<path d="M0-99V${k % 6 ? -95 : -91}" transform="rotate(${k * 15})"/>`).join('')}</svg></div><div class="tele-words"><h2></h2><p></p></div></div>
    <div class="tele-page globe"><div class="tele-globe"><svg aria-hidden="true"><path/></svg><div class="tele-pins"></div></div><div class="tele-words"><h2>What a rocket is made of</h2><p></p><ul></ul></div></div>
    <div class="tele-foot"><button type="button" class="op-go"></button><button type="button" class="op-more">Step back</button></div>`;
  document.body.append(box); const pages = box.querySelectorAll('.tele-page'), field = pages[0].querySelector('canvas');
  D = { pages, field, ctx: field.getContext('2d'), days: pages[0].querySelector('h2'), line: pages[0].querySelector('p'), globe: box.querySelector('.tele-globe'), pins: box.querySelector('.tele-pins'), way: box.querySelector('.tele-globe path'), said: pages[1].querySelector('p'), list: pages[1].querySelector('ul'), go: box.querySelector('.op-go'), back: box.querySelector('.op-more') };
  D.go.addEventListener('click', next); D.back.addEventListener('click', close);
  window.addEventListener('keydown', (e) => {
    if (!on) return; e.stopImmediatePropagation(); if (e.repeat) return; const k = e.code;
    if (k === 'Escape' || k === 'KeyQ') { e.preventDefault(); close(); } else if (k === 'KeyE' || k === 'Enter' || k === 'Space') { e.preventDefault(); next(); } else if (page === 1 && lands && (k === 'ArrowDown' || k === 'ArrowRight' || k === 'KeyS' || k === 'KeyD')) { hand = true; aimT = 0; aim = (aim + 1) % lands.length; go(); } else if (page === 1 && lands && (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'KeyW' || k === 'KeyA')) { hand = true; aimT = 0; aim = (aim - 1 + lands.length) % lands.length; go(); }
  }, true);
}
/** The thing on the keeper's list that you have chosen yourself, or null. */
const picked = () => (page === 1 && hand && lands && lands[aim]) || null;
/** What the one button does: on to the globe; there it puts what you have chosen on the compass, or lets you go. */
function go() { D.go.textContent = page === 0 ? 'Where to begin' : picked() ? 'Show me the way' : first ? 'Then I had better begin' : 'Done'; const q = picked(); if (q) landSpot(q.key); /* (the land about you is looked over for it) */ D.list.childNodes.forEach((li, i) => li.classList.toggle('on', i === aim)); }
function show(n) {
  page = n; t = 0; told = -1; D.pages.forEach((p, i) => p.classList.toggle('on', i === n)); go(); D.back.hidden = first && !n;
  if (!n) { D.days.textContent = count(); D.line.textContent = first ? '' : state(); D.pages[0].classList.toggle('first', first); }
  else D.said.textContent = noRock() ? 'The keeper marked on this globe where everything is found.' : first ? 'The keeper had begun a list. It is all here, on this planet, but it lies far apart, and what you have at home will not do.' : 'The keeper\'s globe. What you have held is ticked.';
}
/** Look through it (E at the telescope, and the typed command `scope`). `list`: at the keeper's globe and list, which lie open on the desk. */
export function lookThrough(list = false) {
  if (on || !renderer || !activity.enter('dialog')) return false; if (!box) build(); if (document.pointerLockElement) document.exitPointerLock();
  on = true; first = !goalDone('scope') && !noRock(); document.body.classList.add('looking'); box.hidden = false; void box.offsetWidth; box.classList.add('open');
  const px = Math.round(Math.min(900, D.field.clientWidth * Math.min(2, window.devicePixelRatio || 1)) || 700); D.field.width = D.field.height = px; drawIn = 0; makeGlobe(); show(noRock() || list ? 1 : 0); chime(294); return true;
}
function next() {
  if (page === 0) { show(1); return; } const q = picked(), was = goalDone('scope'); close(); if (!q || !showLand(q.key)) return;
  const w = landSpot(q.key), near = w && w.vein && wayFrom(player.x, player.z, w.x, w.z).far < q.far - 700; if (was && w) toast(`${q.name}: ${near ? 'there is some nearer than the keeper knew, ' : ''}${wayText(w).replace(/^T/, 't')}. It is on your compass.`, 6);
}
function close() {
  if (!on) return; on = false; box.classList.remove('open'); document.body.classList.remove('looking'); activity.leave('dialog'); ahead = chart; chart = null; setTimeout(() => { box.hidden = !on; }, 500);
  if (target) { target.dispose(); target = null; }
  const was = goalDone('scope'); markGoal('dome'); markGoal('scope'); markGoal('star'); if (!was) { store.seenRock = 1; saveSoon(); if (!noRock()) toast(say('O shows what to do now, and what comes after.', 'The line at the top left says what to do now: touch it for what comes after.'), 6); }
}
export const closeTelescope = () => close();
registerCommand('scope', 'scope: look through the telescope, wherever you are | scope close', (a) => { if (a[0] === 'close') { close(); return 'Closed.'; } return lookThrough() ? 'The round field of view.' : 'Not just now.'; });
export function tendTelescope(dt, near = 99) {
  if (!on) { begin(near); return; } t += dt;
  if (page === 0) { drawField(); if (first) { let k = 0; while (k + 1 < FIRST.length && t > FIRST[k + 1][1]) k++; if (k !== told && t > FIRST[0][1]) { told = k; D.line.textContent = FIRST[k][0]; D.line.classList.remove('new'); void D.line.offsetWidth; D.line.classList.add('new'); D.pages[0].classList.toggle('end', k === FIRST.length - 1); } if (t > 14) D.pages[0].classList.add('counted'); } if (!chart.ready && !chart.failed) chart.work(); } else drawGlobe(dt);
}
/** For the tests. */
export const telescopeView = () => ({ on, page, first, ready: !!(chart && chart.ready), lands: lands ? lands.map((q) => ({ key: q.key, far: Math.round(q.far), lat: +q.lat.toFixed(1), lon: +q.lon.toFixed(1) })) : [], aim, line: D && D.line.textContent, eye: eye && { lat: +lat.toFixed(1), lon: +lon.toFixed(1) } });
