// The map (M). Close to it is the land you have explored, seen from above; drawn out past its widest it curls up, spot by spot, into the
// whole planet: a globe you turn. North is at the top always (the ball is laid flat for the game, core/fold.js, and lies turned
// here and there), it is ruled in degrees of latitude and longitude, the places you have found are marked on it, and you.
//
// It is made of these: where things stand on it, flat or curled (ui/mapsheet.js); the pictures of the land you have been
// in, painted while the map is open (ui/mapland.js; systems/explored.js keeps where you have been, and the rest stays
// dark), with the trails over them (ui/maptrails.js); the picture of the whole planet, on a canvas under this one (ui/globemap.js), where the lands you have not been in are pale but
// their coasts plain, as you saw them from space; the grid (ui/mapgrid.js); and here the marks, the pointer and the panel.
// Closed, it does nothing but mark the land you walk through as explored.
import { clamp, smooth } from '../core/math.js';
import { SIDE, BALL, PLANET, placeOf, spotOf, wayFrom, bearingOf, onRefold } from '../core/fold.js';
import { sitesNear, WAYSTONE_CELL, HOME, seasonName, coldBase, rawHeight, landName } from '../core/shape.js';
import { DEGREES } from '../core/lie.js';
import { likeAt } from '../core/lodes.js';
import { GOODS, RICH, goodsAt, kindOf } from '../core/goods.js';
import { seasonPhase } from '../core/year.js';
import { hooks } from '../core/state.js';
import { freeTravel, reduceMotion } from '../core/env.js';
import { player } from '../characters/player.js';
import { camState } from '../systems/input.js';
import { store } from '../systems/save.js';
import { keep } from '../systems/kept.js';
import { quality, onQualityChange } from '../systems/quality.js';
import { timeCtl, formatHour, wrap24, NOON, TILT } from '../systems/time.js';
import { yearSeen } from '../systems/clock.js';
import { bindKey } from '../systems/actions.js';
import { togglePanel, onPanel } from './hud.js';
import { whereText } from './compass.js';
import { CELL, explored, isExplored, reveal } from '../systems/explored.js';
import { KIND_LABEL } from '../features/places.js';
import { placeName } from '../world/landmarks.js';
import { travelPoints, pointFor, isRead, tracked, track, goOn } from '../features/waypoints.js';
import * as journey from '../features/journey.js';
import { mapEye, outTo, outAt, placeUnder, degreesOf, between, farBetween } from './mapsheet.js';
import { drawLand, paintLand, landLeft, piecesInView, reachOf } from './mapland.js';
import { seekTrails, drawTrailsOnBall, trailsView } from './maptrails.js';
import { globeChart } from './globemap.js';
import { GLYPH } from './glyphs.js';
import { drawGrid } from './mapgrid.js';

const $ = (id) => document.getElementById(id);
const FARTHEST = 9000, MAX_SCALE = 1.4, START_SCALE = 0.55, CURL = 1.35; // how far from its middle the flat map reaches at the most (m), where it is wholly a globe; screen pixels to a metre; how much further in it lies flat
const ROUGH_MS = 6, FINE_MS = 2, KEEP_CHART = 60;                        // spent each frame on painting land not painted yet: roughly at first (soon done), and then finely; how long the globe's picture is kept once the map is closed (s)
const BACK = [23, 32, 39];                                               // the unexplored dark (style.css .map-view)
const FINGERS = matchMedia('(pointer: coarse)').matches;                  // (no wheel to scroll with)
const DAY_MOVES = 0.25;                                                  // how often the globe is drawn again for the sun's sake (s: it goes round in twenty minutes)

// ── The marks ──────────────────────────────────────────────────
const paths = new Map();
/** An icon ready to be drawn: one of the above by its name, or somebody else's own (its path in a 16 x 16 box, or `{ d, line }`). */
const glyph = (icon) => { const G = GLYPH[icon] || (typeof icon === 'string' && /^[Mm]/.test(icon) ? { d: icon } : icon && icon.d ? icon : null); if (!G) return null; let p = paths.get(G.d); if (!p) paths.set(G.d, (p = { path: new Path2D(G.d), line: !!G.line })); return p; };

const lists = [], failed = new Set();
/**
 * More to mark on the map: `fn()` gives a list of `{ id, kind, name, x, z }` (or, for a thing kept: `face`, `a`, `b`), asked each time the map is drawn. Also:
 * `icon` (as above), `what` (what it is, in a word or two, for the line under the map), `ink` (its colour), `far` (whether it is marked on the globe too).
 */
export const markOnMap = (fn) => lists.push(fn);

// ── The view ───────────────────────────────────────────────────
const V = mapEye();
let open = false, follow = true, dirty = true, chosen = null, marks = [], leave = 0; // (leave: "Show me the way" closes the map as it does any page, a moment later, so that you see the way drawn on it; not if you go on looking at it)
let panel = null, box = null, canvas = null, ctx = null, W = 0, H = 0, dpr = 1;
let wide = 0.07, least = 0.02;          // the scale where the map is wholly a globe (closer in it opens out flat), and the least there is
let goal = START_SCALE, hold = null;    // the scale it is going to, and what is kept under the pointer meanwhile
let grab = null, fling = null, glide = null; // what is dragged, how the map goes on when it is let go, and its way to a place it was sent to
let chart = null, chartIn = 0, chartSeen = -1, idle = 0, sunIn = 0;

const curlOf = (s) => (s >= wide * CURL ? 0 : s <= wide ? 1 : 1 - smooth(0, 1, Math.log(s / wide) / Math.log(CURL)));
/** How plain the land's own pictures are at a scale, and the picture of the whole planet. */
const landHere = () => smooth(CURL, 2.1, V.scale / wide), chartHere = () => 1 - smooth(1.7, 3.2, V.scale / wide);
function setScale(s) { V.scale = s; V.curl = curlOf(s); if (hold) V.bring(hold.h, hold.x, hold.y); dirty = true; }
function limits() { wide = Math.hypot(W, H) / 2 / FARTHEST; least = chart && chart.failed ? wide * CURL : (0.45 * Math.min(W, H)) / BALL; goal = clamp(goal, least, MAX_SCALE); }
/** Zoom by `k`, about a spot of the picture (from its middle), or about the middle. While the map follows you it stays about you; and going out, the globe shrinks to its middle. */
function zoomBy(k, x = 0, y = 0) {
  leave = 0;
  goal = clamp(goal * k, least, MAX_SCALE); glide = fling = null; const u = !follow && (x || y) && (k > 1 || V.curl < 0.5) ? V.under(x, y) : null; hold = u && { h: u.h, x, y }; dirty = true;
}
/** Go to a place on the shortest way: `then()` when there. */
function glideTo(place, then) { const h = outTo(place); hold = fling = null; if (reduceMotion || farBetween(V.h, h) * V.scale < 2) { V.look(place); then(); dirty = true; return; } follow = false; glide = { from: V.h, to: h, t: 0, then }; }

/** Let the map move on by `dt` seconds: the zoom, the hand that drags it, what it goes on doing when let go. */
function move(dt) {
  if (V.scale !== goal) { if (hold && goal < V.scale && V.curl > 0.5) hold = null; const l = Math.log(goal / V.scale); setScale(reduceMotion || Math.abs(l) < 0.003 ? goal : V.scale * Math.exp(l * (1 - Math.exp(-dt * 11)))); if (V.scale === goal) hold = null; }
  if (grab && grab.on) { // (the globe has some weight: it comes after the hand)
    const k = reduceMotion || dt > 1 ? 1 : 1 - Math.exp(-dt * (V.curl >= 0.5 ? 17 : 40)), dx = (grab.px - grab.x) * k, dy = (grab.py - grab.y) * k;
    if (dx || dy) { grab.x += dx; grab.y += dy; if (grab.h) V.bring(grab.h, grab.x, grab.y); else V.bring(V.h, dx, dy); dirty = true; }
    const m = 1 - Math.exp(-dt * 22); grab.vx += (dx / Math.max(dt, 1e-3) - grab.vx) * m; grab.vy += (dy / Math.max(dt, 1e-3) - grab.vy) * m;
  } else if (fling) { V.bring(V.h, fling.x * dt, fling.y * dt); const k = Math.exp(-dt * (V.curl >= 0.5 ? 2.4 : 6)); fling.x *= k; fling.y *= k; if (Math.hypot(fling.x, fling.y) < 5) fling = null; dirty = true; }
  if (glide) { const G = glide; G.t = Math.min(1, G.t + dt / 0.75); const t = G.t * G.t * (3 - 2 * G.t), a = farBetween(G.from, G.to) / BALL, s = Math.sin(a) || 1, h = a < 1e-6 ? G.to : [0, 1, 2].map((i) => (G.from[i] * Math.sin((1 - t) * a) + G.to[i] * Math.sin(t * a)) / s); V.look(placeUnder(h), h); dirty = true; if (G.t >= 1) { glide = null; G.then(); } }
}

// ── The picture of the whole planet ────────────────────────────
const chartSize = () => (quality.software ? 256 : quality.opts.grass < 0.65 ? 512 : 1024);
function dropChart() { if (chart) chart.end(); chart = null; chartIn = 0; $('mapGlobe').hidden = false; if (W) limits(); }
let still = 0; const wanted = () => Math.min(goal, V.scale) <= wide * 4.5; // (how long the flat map has lain still, all in view of it painted; is the map drawn out so far that the globe comes in?)
/** Make it when it is first wanted, a step a frame, and let it come in; or ahead of that, while the flat map lies still (`busy`: it does not): for its first second the globe was a black ball. */
function tendChart(dt, busy) {
  const far = wanted(); still = busy ? 0 : still + dt; if (!far && still < 0.8) return;
  if (!chart) { chart = globeChart(chartSize()); chart.size = chartSize(); box.insertBefore(chart.canvas, canvas); chartSeen = -1; }
  if (chart.failed) { if (least < wide * CURL) { chart.canvas.remove(); limits(); $('mapGlobe').hidden = true; dirty = true; } return; }
  if (!chart.whole && chart.work() && far) dirty = true; if (!chart.ready || !far) return;
  if (chartIn < 1) { chartIn = Math.min(1, chartIn + dt / 0.35); dirty = true; }
  sunIn -= dt; if (sunIn <= 0) { sunIn = quality.software ? 4 : DAY_MOVES; dirty = true; }
}
/** The way out to where the sun stands overhead. */
const underSun = () => outAt(-TILT * Math.cos(2 * Math.PI * yearSeen()), degreesOf(outTo(placeOf(player.x, player.z))).lon + (NOON - timeCtl.hour) * 15);
function drawChart() {
  if (!chart || !chart.ready) return 0; const a = chartIn * chartHere(); chart.canvas.style.opacity = a.toFixed(3); if (a <= 0) return 0;
  if (chartSeen !== explored.rev) { chartSeen = explored.rev; chart.look(); } chart.draw(V, W, H, quality.opts.grass < 0.65 ? 1 : dpr, underSun(), yearSeen()); return a;
}

// ── What is marked ─────────────────────────────────────────────
// The survey stones are marked whether or not their land is explored (they are what you set out for). Each has a square of
// WAYSTONE_CELL metres of its face to itself; those in view are looked up one at a time, a few milliseconds a frame, nearest the
// middle first (a first look at far country may have rivers to trace), and kept.
const ROW = SIDE / WAYSTONE_CELL, stones = new Map(); // face * ROW * ROW + row * ROW + column -> { id, kind, name, face, a, b } or null
onRefold(() => { for (const k of stones.keys()) { const c = k % ROW, l = Math.floor(k / ROW) % ROW; if (!c || !l || c === ROW - 1 || l === ROW - 1) stones.delete(k); } dirty = true; }); // (a river may come from over an edge, where other land may have lain)
function stonesInView(each) {
  if (V.curl >= 1) return; for (const S of V.squares()) {
    const at = reachOf(S, W, H, 40), [c0, c1, l0, l1] = at.map((v) => Math.floor((v + SIDE / 2) / WAYSTONE_CELL)); if (at[0] > at[1] || at[2] > at[3]) continue;
    for (let l = l0; l <= l1; l++) for (let c = c0; c <= c1; c++) each((S.face * ROW + l) * ROW + c, S, (c + 0.5) * WAYSTONE_CELL - SIDE / 2, (l + 0.5) * WAYSTONE_CELL - SIDE / 2);
  }
}
/** Look for those in view not looked for yet, for `ms` milliseconds. Says whether any were. */
function findStones(ms) {
  if (!W || V.curl >= 0.5) return false; const todo = [], t0 = performance.now();
  stonesInView((k, { m }, a, b) => { if (!stones.has(k)) todo.push([Math.hypot(m[0] * a + m[2] * b + m[4], m[1] * a + m[3] * b + m[5]), k, a, b]); }); if (!todo.length) return false; todo.sort((p, q) => p[0] - q[0]);
  for (const [, k, a, b] of todo) {
    if (stones.has(k)) continue; const p = spotOf({ face: Math.floor(k / ROW / ROW), a, b }), st = sitesNear(p.x, p.z, WAYSTONE_CELL * 0.36, 'waystone')[0]; // (a stone stands in the middle half of its square: this reach takes in that square's and no other's)
    stones.set(k, st ? Object.assign({ id: st.id, kind: 'waystone', name: placeName(st) }, placeOf(st.x, st.z)) : null); if (performance.now() - t0 > ms) break;
  }
  return true;
}
const at = (m) => (m.face !== undefined ? m : Object.assign({}, m, placeOf(m.x, m.z)));
let landsNamed = null;
/** The names of the lands, each in the midst of its own (the islands go without): on the globe only. */
const landNames = () => (landsNamed ||= PLANET.lands.filter((L) => L.area > 0.01).map((L) => ({ id: 'land:' + L.id, kind: 'land', name: landName(L), size: Math.round(15 + 14 * Math.sqrt(L.area)), far: true, ...placeUnder(outAt(L.lat, L.lon - PLANET.home.lon)) })));
/** Everything to be marked, each with its place on the ball: the places you have found (your camp where it stands now), the survey stones, read or in view, whatever others mark (markOnMap), and what you track, whatever it is. */
function places() {
  const out = [], byId = new Set(), put = (m) => { if (!byId.has(m.id)) { byId.add(m.id); out.push(m); } }, T = tracked();
  if (V.scale < wide * 2.6) put(at({ id: 'home', kind: 'home', name: HOME.name, x: HOME.x, z: HOME.z, far: true })); // (closer in, the lake itself has its name on it)
  for (const p of travelPoints()) if (p.kind === 'waystone') put(at({ id: p.id, kind: p.kind, name: p.name, x: p.x, z: p.z, read: true }));
  if (V.curl < 1) stonesInView((k) => { const s = stones.get(k); if (s && !isRead(s.id)) put(Object.assign({ read: false }, s)); });
  for (const f of store.found || []) {
    if (f.id === 'camp') { if (store.camp) put(at({ id: 'camp', kind: 'camp', name: f.name, x: store.camp.x, z: store.camp.z, far: true })); } else if (f.id !== 'lake:home' || !byId.has('home')) put(at(f));
  }
  if (store.camp) put(at({ id: 'camp', kind: 'camp', name: 'Your camp', x: store.camp.x, z: store.camp.z, far: true }));
  for (const list of lists) try { for (const m of list() || []) put(at(m)); } catch (e) { if (!failed.has(list)) { failed.add(list); console.warn('A list of marks for the map:', e); } } // (one that fails does not take the map with it)
  for (const m of [chosen, T]) if (m) put(at(Object.assign({ kind: 'spot' }, m)));
  if (V.curl > 0.5) landNames().forEach(put);
  // (a find that is marked for another reason as well, because your rocket needs it or because you are on your way to it, has one mark and one name)
  const said = out.filter((m) => m.kind === 'want' || (T && m.id === T.id)).map((m) => [m, outTo(m)]); return said.length ? out.filter((m) => m.kind !== 'vein' || !said.some(([q, a]) => q !== m && ((b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)(outTo(m)) < (25 / BALL) ** 2)) : out;
}
const farText = (m) => (m < 60 ? 'here' : m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km');
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const wayTo = (way) => WAYS[Math.round(bearingOf(player.x, player.z, way.x, way.z) / 45) % 8];

/** What the map tells of a place: what kind of country it is, where it lies, what o'clock and what season it is there now, and what the land is rich in. */
function tellOf(place) {
  const s = spotOf(place), like = likeAt(s.x, s.z, rawHeight(s.x, s.z) > 0), lon = degreesOf(outTo(place)).lon - degreesOf(outTo(placeOf(player.x, player.z))).lon, year = yearSeen();
  const goods = like ? goodsAt(like) : {}, rich = Object.keys(GOODS).filter((k) => goods[k] >= RICH && k !== 'stone' && k !== 'wood').sort((p, q) => goods[q] - goods[p]).slice(0, 4).map((k) => GOODS[k].toLowerCase());
  return { kind: like ? kindOf(like) : 18 - DEGREES * coldBase(s.x, s.z) < -2 ? 'Frozen sea' : 'Sea', where: whereText(s.x, s.z), hour: formatHour(wrap24(timeCtl.hour + lon / 15)), season: seasonName(s.x, s.z, seasonPhase(year), year), rich };
}

// ── Drawing ────────────────────────────────────────────────────
let wayRoom = null; // (where on the sheet its length is written: names keep off it)
/** The shortest way over the ball from you to what you track, and how long it is. */
function drawWay(T, me) {
  const to = placeOf(T.x, T.z), a = outTo(me), b = outTo(to), far = farBetween(a, b); if (far < 40) return; const n = clamp(Math.ceil(far / 260), 2, 160), way = between(a, b, n), globe = V.curl >= 1, step = Math.max(40, (far / n) * V.scale * 4);
  for (const back of globe ? [true, false] : [false]) { // (on the globe what lies round the back shows through, faintly)
    ctx.beginPath(); let last = null, run = 0; const seen = [];
    for (const h of way) { const p = globe ? V.ball(h) : V.at(placeUnder(h), h, last || undefined), on = p && (globe ? p.z < 0 === back : true); if (on && last && Math.hypot(p.x - last.x, p.y - last.y) < step) { ctx.lineTo(p.x, p.y); run++; } else if (on) ctx.moveTo(p.x, p.y); if (on && Math.abs(p.x) < W / 2 - 40 && Math.abs(p.y) < H / 2 - 24) seen.push(p); last = on ? p : null; }
    if (!run) continue; ctx.setLineDash([7, 6]); ctx.lineCap = 'butt'; ctx.globalAlpha = back ? 0.25 : 1; if (!back) { ctx.strokeStyle = 'rgba(12, 18, 22, 0.55)'; ctx.lineWidth = 4; ctx.setLineDash([]); ctx.stroke(); ctx.setLineDash([7, 6]); } ctx.strokeStyle = 'rgba(255, 210, 122, 0.95)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    if (back || seen.length < 3) continue; const p = seen[seen.length >> 1], q = seen[(seen.length >> 1) - 1], l = Math.hypot(p.x - q.x, p.y - q.y) || 1, up = p.x < q.x ? -1 : 1;
    if (Math.hypot(seen[0].x - seen[seen.length - 1].x, seen[0].y - seen[seen.length - 1].y) > 70) { const x = p.x + ((p.y - q.y) / l) * 13 * up, y = p.y - ((p.x - q.x) / l) * 13 * up + 4; say2(farText(far), x, y, '#ffd27a'); wayRoom = { x0: x - 25, x1: x + 25, y0: y - 12, y1: y + 5 }; }
  }
}
function say2(text, x, y, ink, font = '700 11px Manrope, system-ui, sans-serif', side = 'center') { ctx.font = font; ctx.textAlign = side; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(12, 18, 22, 0.85)'; ctx.lineWidth = 3.5; ctx.strokeText(text, x, y); ctx.fillStyle = ink; ctx.fillText(text, x, y); }

const inks = {};
/** A sign's own colour, light enough for letters over the land ("A clay bank" stood there in brown on green). */
const plainInk = (ink) => inks[ink] || (inks[ink] = !/^#[0-9a-f]{6}$/i.test(ink) ? ink : (() => { const c = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16)), l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], k = l < 190 ? (190 - l) / (255 - l) : 0; return `rgb(${c.map((v) => Math.round(v + (255 - v) * k)).join(', ')})`; })());
function drawMarks() {
  const T = tracked(), globe = V.curl > 0.5, named = wayRoom ? [wayRoom] : [], picked = (f) => !!chosen && f.id === chosen.id, on = (f) => picked(f) || (!!T && T.id === f.id);
  const list = []; for (const f of places()) { const p = V.at(f, outTo(f)); if (p && Math.abs(p.x) < W / 2 + 40 && Math.abs(p.y) < H / 2 + 40) list.push({ f, x: p.x, y: p.y, near: clamp(p.z / 0.22, 0, 1) }); }
  // (the chosen place first, then those nearest the middle: where names would run together, the later ones go without; the lands last: their names step aside)
  list.sort((p, q) => (p.f.kind === 'land') - (q.f.kind === 'land') || picked(q.f) - picked(p.f) || on(q.f) - on(p.f) || Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y));
  marks = [];
  for (let k = list.length - 1; k >= 0; k--) list[k].big = !globe || on(list[k].f) || !!list[k].f.far; // (on the globe the many are dots)
  for (const m of [...list].sort((p, q) => p.big - q.big)) {
    const { f, x, y } = m, lake = f.kind === 'lake' || f.kind === 'land', G = glyph(f.icon || f.kind), stone = f.kind === 'waystone', sleeps = stone && !f.read, lit = on(f), ink = f.ink || (stone ? (sleeps ? 'rgba(247, 244, 236, 0.5)' : '#9fe9ff') : '#f7f4ec'); m.ink = lit ? '#ffd27a' : ink;
    ctx.globalAlpha = sleeps ? m.near * (1 - V.curl) : m.near;
    if (!m.big) { ctx.beginPath(); ctx.arc(x, y, lake ? 2.2 : 3, 0, 7); ctx.fillStyle = lake ? '#a9d6ff' : ink; ctx.strokeStyle = 'rgba(12, 18, 22, 0.85)'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.fill(); continue; }
    if (lake) continue;
    if (stone && f.read) { const halo = ctx.createRadialGradient(x, y, 4, x, y, 22); halo.addColorStop(0, 'rgba(127, 227, 255, 0.55)'); halo.addColorStop(1, 'rgba(127, 227, 255, 0)'); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 22, 0, 7); ctx.fill(); }
    ctx.beginPath(); ctx.arc(x, y, picked(f) ? 11 : 9.5, 0, 7); ctx.fillStyle = 'rgba(14, 20, 24, 0.86)'; ctx.fill();
    ctx.strokeStyle = lit ? '#ffd27a' : stone ? (sleeps ? 'rgba(255, 255, 255, 0.35)' : '#7fe3ff') : 'rgba(255, 255, 255, 0.75)'; ctx.lineWidth = picked(f) ? 2 : 1.2; ctx.stroke();
    if (G) {
      ctx.save(); ctx.translate(x - 6, y - 6.2); ctx.scale(0.75, 0.75);
      if (G.line) { ctx.strokeStyle = ink; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(G.path); } else { ctx.fillStyle = ink; ctx.fill(G.path); }
      ctx.restore();
    } else { ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fillStyle = ink; ctx.fill(); }
    if (T && T.id === f.id) { ctx.strokeStyle = 'rgba(255, 210, 122, 0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.stroke(); }
  }
  // the names: under the lake's water, or under the place's mark (an unread stone's shows only when you choose it)
  for (const m of list) {
    const { f, x, y, big, near, ink } = m;
    const lake = f.kind === 'lake', land = f.kind === 'land', unread = f.kind === 'waystone' && !f.read; let label = false;
    if ((big && V.scale >= wide * 1.4 && !unread) || (big && globe && near > 0.4) || on(f)) {
      ctx.globalAlpha = near; ctx.font = land ? `italic 500 ${f.size}px "Bodoni Moda", Georgia, serif` : lake && big && !globe ? 'italic 500 15px "Bodoni Moda", Georgia, serif' : '600 11px Manrope, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      const tw = ctx.measureText(f.name).width / 2 + 5, tx = Math.abs(x) < W / 2 - 4 ? clamp(x, tw - W / 2, W / 2 - tw) : x /* (whole, by the map's edge as well) */, b = { x0: tx - tw, x1: tx + tw, y1: land ? y + 10 : (lake ? y + Math.max(16, 46 * V.scale + 14) : y + 23) + 5 }; b.y0 = b.y1 - 19;
      const free = () => !named.some((q) => b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0) && !(land && list.some((q) => q.big && q.f.kind !== 'land' && q.x > b.x0 - 12 && q.x < b.x1 + 12 && q.y > b.y0 - 12 && q.y < b.y1 + 12));
      if (land) for (const d of [-22, 44, -66, 88]) if (!free()) { b.y0 += d; b.y1 += d; } // (a land has room beside: a line up, down, two up, two down)
      const signs = () => list.some((q) => q !== m && q.big && q.f.kind !== 'lake' && q.f.kind !== 'land' && q.x > b.x0 - 8 && q.x < b.x1 + 8 && q.y > b.y0 - 8 && q.y < b.y1 + 8);
      if (!land && !lake && (!free() || signs())) { b.y0 -= 41; b.y1 -= 41; if (!free() || signs()) { b.y0 += 41; b.y1 += 41; } } // (under its sign, or over it, if something else is there)
      if (picked(f) || free()) { const ty = b.y1 - 5; named.push(b); label = true; ctx.strokeStyle = 'rgba(12, 18, 22, 0.85)'; ctx.lineWidth = 3.5; ctx.strokeText(f.name, tx, ty); ctx.fillStyle = land ? '#fff1d0' : plainInk(ink); ctx.fillText(f.name, tx, ty); }
    }
    marks.push({ tracked: !!T && T.id === f.id, id: f.id, name: f.name, kind: f.kind, x: Math.round(x + W / 2), y: Math.round(y + H / 2), label, read: f.kind === 'waystone' ? !!f.read : undefined, f });
  }
  ctx.globalAlpha = 1;
}
/** You: an arrow pointing the way you look. */
function drawYou(me) {
  const p = V.at(me, outTo(me)); if (!p) return; const q = placeOf(player.x - Math.sin(camState.yaw) * 40, player.z - Math.cos(camState.yaw) * 40), to = V.at(q, outTo(q), p); if (!to) return;
  ctx.save(); ctx.globalAlpha = clamp(p.z / 0.12, 0.3, 1); ctx.translate(p.x, p.y);
  if (V.curl > 0) { ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fillStyle = `rgba(255, 255, 255, ${0.2 * V.curl})`; ctx.fill(); }
  ctx.rotate(Math.atan2(to.y - p.y, to.x - p.x)); ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, 7); ctx.lineTo(-3.5, 0); ctx.lineTo(-7, -7); ctx.closePath();
  ctx.lineJoin = 'round'; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(12, 18, 22, 0.9)'; ctx.lineWidth = 2.6; ctx.stroke(); ctx.fill(); ctx.restore();
}
/** North, and a scale: on the globe neither is wanted. */
function drawScale() {
  const a = 1 - smooth(0, 0.5, V.curl), x = W / 2 - 26, y = -H / 2, l = 16 - W / 2, b = H / 2; if (a <= 0) return;
  const ink = 'rgba(247, 244, 236, 0.92)', line = () => { for (const [c, w] of [['rgba(12, 18, 22, 0.6)', 4.2], [ink, 1.6]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); } }; ctx.globalAlpha = a; ctx.lineCap = ctx.lineJoin = 'round';
  say2('N', x, y + 50, ink, '700 12px Manrope, system-ui, sans-serif'); ctx.beginPath(); ctx.moveTo(x, y + 34); ctx.lineTo(x, y + 14); ctx.moveTo(x - 5, y + 20); ctx.lineTo(x, y + 14); ctx.lineTo(x + 5, y + 20); line();
  const len = [20, 50, 100, 250, 500, 1000, 2000, 5000, 10000].find((v) => v * V.scale >= 70) || 20000, bar = len * V.scale;
  ctx.beginPath(); ctx.moveTo(l, b - 22); ctx.lineTo(l, b - 16); ctx.lineTo(l + bar, b - 16); ctx.lineTo(l + bar, b - 22); line();
  say2(len < 1000 ? len + ' m' : len / 1000 + ' km', l, b - 28, ink, '600 11px Manrope, system-ui, sans-serif', 'left'); ctx.globalAlpha = 1;
}
/** (Where a line of the grid may have its number: not under the arrow, the scale or the buttons.) */
const clear = (x, y) => y > 24 - H / 2 ? (x < 60 - W / 2 ? y < H / 2 - 56 : x < W / 2 - 60 || y < H / 2 - 180) && (y > 44 - H / 2 || x < W / 2 - 60) : x > 60 - W / 2 && x < W / 2 - 50;

function draw(bare = false) {
  dirty = false; if (!ctx || !W) return 0; const w = canvas.width, h = canvas.height, shown = drawChart(); box.classList.toggle('whole', V.curl > 0.6);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h);
  drawLand(ctx, V, W, H, dpr, landHere()); if (bare) return shown;
  ctx.setTransform(dpr, 0, 0, dpr, w / 2, h / 2);
  drawTrailsOnBall(ctx, V, W, H, 1 - landHere()); drawGrid(ctx, V, W, H, clear);
  const me = placeOf(player.x, player.z), T = tracked(); wayRoom = null; if (T) drawWay(T, me);
  drawMarks(); drawYou(me); drawScale(); return shown;
}

// ── The panel ──────────────────────────────────────────────────
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1); W = box.clientWidth; H = box.clientHeight; if (!W || !H) return;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); limits(); hold = null; setScale(clamp(V.scale, least, MAX_SCALE));
}
/** Where skating takes you for a place chosen on the map: home, your camp, or any survey stone, read or not. */
function skateTo(c) {
  if (!c) return null; const p = pointFor(c.id); if (p) return p;
  return c.kind === 'waystone' ? { id: c.id, kind: 'waystone', name: c.name, x: c.x, z: c.z, ax: c.x, az: c.z + 2.6 } : null;
}
/** Whether you can skate there now (features/journey.js: whoever has skates can). */
const canSkate = () => (journey.journeyReady ? journey.journeyReady() : freeTravel);
function say() {
  const km2 = (explored.cells * CELL * CELL) / 1e6, n = (store.found || []).length, up = travelPoints().filter((p) => p.kind === 'waystone').length, globe = goal < wide * CURL, T = tracked(), line = $('mapPlace');
  $('mapSummary').textContent = `${whereText(player.x, player.z)} · ${km2 < 10 ? km2.toFixed(1) : Math.round(km2)} km² explored · ${n} ${n === 1 ? 'place' : 'places'} · ${up} survey ${up === 1 ? 'stone' : 'stones'} read`;
  if (chosen) {
    const way = wayFrom(player.x, player.z, chosen.x, chosen.z), b = document.createElement('b'), stone = chosen.kind === 'waystone', unread = stone && !isRead(chosen.id), said = [];
    b.textContent = chosen.name;
    if (chosen.kind === 'spot') { const t = tellOf(chosen); said.push(t.kind, `${t.hour} there, ${t.season.toLowerCase()}`); if (t.rich.length) said.push(`rich in ${t.rich.join(', ')}`); } else said.push(chosen.what || (stone ? (unread ? 'Survey stone, not read yet' : 'Survey stone') : chosen.kind === 'home' ? 'Home' : KIND_LABEL[chosen.kind] || chosen.kind));
    said.push(way.far < 60 ? 'you are here' : `${farText(way.far)} to the ${wayTo(way)}`); if (unread) said.push('walk up to it and read it: it tells what lies in the land about it');
    line.replaceChildren(b, ' · ' + said.join(' · '));
  } else line.textContent = T ? `Showing you the way to ${T.name}. Choose another place to be shown the way there instead.` : globe ? `Drag to turn the globe, ${FINGERS ? 'spread two fingers' : 'scroll'} to come down to the land. Choose any spot to be shown the way there.` : `Drag to move the map, ${FINGERS ? 'two fingers' : 'scroll'} to zoom: far enough out it is the whole globe. Choose a place to be shown the way to it.`;
  const tr = $('mapTrack'), sk = $('mapSkate'), gl = $('mapGlobe'); tr.hidden = !chosen; tr.textContent = chosen && T && T.id === chosen.id ? 'Stop showing the way' : 'Show me the way';
  if (sk) sk.hidden = !skateTo(chosen) || !canSkate() || wayFrom(player.x, player.z, chosen.x, chosen.z).far < 60; // (or skate there, along the paths: features/journey.js)
  gl.setAttribute('aria-pressed', String(globe)); gl.title = globe ? 'Down to the land' : 'The whole globe';
}
/** What was clicked: the mark nearest, if one is close, or the bare spot; what was chosen already is let go of. */
function choose(x, y) {
  let best = null, bd = V.curl > 0.5 ? 15 : 24; for (const m of marks) { const d = Math.hypot(m.x - W / 2 - x, m.y - H / 2 - y); if (d < bd && m.kind !== 'land') { bd = d; best = m.f; } }
  if (best && chosen && best.id === chosen.id) chosen = null; else if (best) { const { id, kind, name, face, a, b, what } = best; chosen = keep({ id, kind, name, what, face, a, b }); } else { const u = V.under(x, y); if (u) { const s = spotOf(u); chosen = keep({ id: 'spot:' + [u.face, Math.round(u.a), Math.round(u.b)].join(','), kind: 'spot', name: whereText(s.x, s.z), face: u.face, a: u.a, b: u.b }); } else chosen = null; }
  say(); dirty = true;
}

// what the map tells of the spot under the mouse
let tip = null, tipAt = null, tipIn = 0;
function showTip() {
  const u = tipAt && !grab ? V.under(tipAt.x, tipAt.y) : null; if (!u) { tip.classList.remove('on'); return; }
  const m = marks.find((q) => q.kind !== 'land' && Math.hypot(q.x - W / 2 - tipAt.x, q.y - H / 2 - tipAt.y) < 11), t = tellOf(u), b = document.createElement('b'), rich = document.createElement('i'), lines = [b, `${t.where}`, document.createElement('br'), `${t.hour} · ${t.season}`]; b.textContent = m ? m.name : t.kind;
  if (t.rich.length) { rich.textContent = t.rich.join(', '); lines.push(rich); } tip.replaceChildren(...lines);
  const w = tip.offsetWidth, h = tip.offsetHeight, x = tipAt.x + W / 2, y = tipAt.y + H / 2; tip.style.transform = `translate(${Math.round(x + 18 + w > W - 6 ? x - 14 - w : x + 18)}px, ${Math.round(clamp(y + 14, 6, H - h - 6))}px)`; tip.classList.add('on');
}

/** For tests: how the map stands, a way to finish moving and painting it, and the colour drawn at a spot. */
export const mapView = () => {
  const s = spotOf(V.place);
  return {
    open: open && !!panel && !panel.hidden, cells: explored.cells, pending: open && W && landHere() > 0 ? landLeft(V, W, H) : 0, follow, x: s.x, z: s.z, lat: V.lat, lon: V.lon, scale: V.scale, curl: V.curl, chosen: chosen && chosen.id, marks: marks.map(({ f, ...m }) => m), chart: chart && { ready: chart.ready, failed: chart.failed, size: chart.size }, trails: open && W ? trailsView(landHere() > 0 ? piecesInView(V, W, H) : []) : null,
    settle: () => { if (!W) return 0; for (let n = 0; n < 9 && (V.scale !== goal || glide || fling || grab); n++) move(10); if (landHere() > 0) while (paintLand(V, W, H, 1e9)); while (findStones(1e9)); draw(); return landHere() > 0 ? landLeft(V, W, H) : 0; },
    /** The colour of the land drawn at a spot in the world ([r, g, b]: without the grid and the marks), or null off the map's edge. */
    colourAt: (x, z) => {
      const p = V.at(placeOf(x, z)); if (!ctx || !p || Math.abs(p.x) >= W / 2 || Math.abs(p.y) >= H / 2) return null; const shown = draw(true), sx = Math.floor((p.x + W / 2) * dpr), sy = Math.floor((p.y + H / 2) * dpr), top = ctx.getImageData(sx, sy, 1, 1).data, c = BACK.slice();
      if (shown > 0) { const one = document.createElement('canvas'); one.width = one.height = 1; const o = one.getContext('2d'); o.drawImage(chart.canvas, (sx / canvas.width) * chart.canvas.width, (sy / canvas.height) * chart.canvas.height, 1, 1, 0, 0, 1, 1); const u = o.getImageData(0, 0, 1, 1).data, k = (u[3] / 255) * shown; for (let i = 0; i < 3; i++) c[i] += (u[i] - c[i]) * k; }
      for (let i = 0; i < 3; i++) c[i] = Math.round(c[i] + (top[i] - c[i]) * (top[3] / 255)); dirty = true; return c;
    },
    /** Where a spot in the world is on the canvas (CSS pixels), or null. */
    spotAt: (x, z) => { const p = V.at(placeOf(x, z)); return p && { x: p.x + W / 2, y: p.y + H / 2 }; },
    tell: (x, z) => tellOf(placeOf(x, z)),
    explored: (x, z) => isExplored(Math.floor(x / CELL), Math.floor(z / CELL)),
  };
};

const GLOBE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="8.500"/><ellipse cx="12" cy="12" rx="3.700" ry="8.500"/><path d="M3.500 12h17M5 7.500h14M5 16.500h14"/></g></svg>';
export function initMap() {
  canvas = $('mapCanvas');
  if (!canvas) return;
  panel = $('mapPanel'); box = $('mapView'); ctx = canvas.getContext('2d');
  tip = document.createElement('div'); tip.className = 'map-tip'; tip.setAttribute('aria-hidden', 'true'); box.append(tip);
  const whole = document.createElement('button'); whole.type = 'button'; whole.className = 'glass'; whole.id = 'mapGlobe'; whole.setAttribute('aria-label', 'The whole globe'); whole.innerHTML = GLOBE_ICON; $('mapMe').before(whole);
  onPanel('mapPanel', (o) => {
    open = o; leave = 0; grab = fling = glide = hold = null; tipAt = null; tip.classList.remove('on'); ptrs.clear(); canvas.classList.remove('dragging'); if (!o) { idle = 0; return; }
    if (document.pointerLockElement) document.exitPointerLock(); // (the cursor is freed to use the map)
    follow = true; chosen = null; reveal(player.x, player.z); W = box.clientWidth; H = box.clientHeight; limits(); if (goal < wide * 1.6) goal = START_SCALE; V.scale = goal; // (it opens on the land about you, not on the globe)
    resize(); V.look(placeOf(player.x, player.z)); say(); dirty = true;
  });
  bindKey('KeyM', () => togglePanel('mapPanel'));
  window.addEventListener('resize', () => { if (open) resize(); });
  onQualityChange(() => { if (chart && chart.size !== chartSize()) dropChart(); dirty = true; });

  // drag to move or turn it, two fingers or the wheel to zoom, a click or tap to choose a place
  const ptrs = new Map(), still = (e) => (e.pointerType === 'touch' ? 14 : 4); let moved = 0, pinch = null; // (how far it may wander and is still a tap: a finger rolls, a mouse does not)
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left - W / 2, y: e.clientY - r.top - H / 2 }; };
  const take = (p, on) => { leave = 0; const u = V.under(p.x, p.y); goal = V.scale; hold = fling = glide = null; grab = { h: u && u.h, x: p.x, y: p.y, px: p.x, py: p.y, vx: 0, vy: 0, on }; };
  const two = () => { const [p, q] = [...ptrs.values()]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, span: Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)) }; };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); const p = spot(e); ptrs.set(e.pointerId, p); tipAt = null; tip.classList.remove('on');
    if (ptrs.size === 1) { moved = 0; take(p, false); } else if (ptrs.size === 2) { const m = two(), u = V.under(m.x, m.y); pinch = { span: m.span, scale: V.scale, h: u && u.h }; grab = null; moved = 99; }
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    const now = spot(e), p = ptrs.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { tipAt = now; tipIn = Math.max(tipIn, 0.05); } return; }
    moved += Math.abs(now.x - p.x) + Math.abs(now.y - p.y); p.x = now.x; p.y = now.y;
    if (pinch && ptrs.size === 2) { const m = two(); follow = false; hold = null; goal = clamp((pinch.scale * m.span) / pinch.span, least, MAX_SCALE); setScale(goal); if (pinch.h) V.bring(pinch.h, m.x, m.y); } else if (grab && moved > still(e)) { grab.on = true; follow = false; grab.px = p.x; grab.py = p.y; }
  });
  const end = (e) => {
    if (!ptrs.delete(e.pointerId)) return; pinch = null;
    if (ptrs.size) { take([...ptrs.values()][0], true); return; }
    canvas.classList.remove('dragging'); const g = grab; grab = null; if (g && g.on && !reduceMotion && Math.hypot(g.vx, g.vy) > 30) fling = { x: g.vx, y: g.vy };
    if (e.type === 'pointerup' && moved <= still(e)) { const p = spot(e); choose(p.x, p.y); }
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', () => { tipAt = null; tip.classList.remove('on'); });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); const p = spot(e); zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode === 1 ? 33 : 1), -400, 400) * 0.0015), p.x, p.y); }, { passive: false });
  $('mapIn').addEventListener('click', () => { zoomBy(1.5); say(); });
  $('mapOut').addEventListener('click', () => { zoomBy(1 / 1.5); say(); });
  $('mapMe').addEventListener('click', () => glideTo(placeOf(player.x, player.z), () => { follow = true; }));
  whole.addEventListener('click', () => { const out = goal >= wide * CURL; hold = fling = null; goal = out ? least * 1.04 : START_SCALE * 0.6; say(); dirty = true; });
  $('mapTrack').addEventListener('click', () => { if (!chosen) return; const T = tracked(); const on = T && T.id === chosen.id; if (on) goOn(); else track(chosen); leave = on ? 0 : 1.2; say(); dirty = true; });
  const sk = $('mapSkate'); if (sk) sk.addEventListener('click', () => { const p = skateTo(chosen); if (p) journey.startJourney(p); });

  // walking reveals the land; while the map is open it is kept up to date
  let lookIn = 0, lastX = NaN, lastZ = NaN, seenRev = -1, shownIn = 0, painting = false, drawnX = NaN, drawnZ = NaN, drawnYaw = NaN, sayIn = 0, seekIn = 0;
  hooks.frame.push((dt) => {
    lookIn -= dt;
    if (lookIn <= 0) { lookIn = 0.4; if (!(Math.hypot(player.x - lastX, player.z - lastZ) < CELL / 2)) { lastX = player.x; lastZ = player.z; reveal(player.x, player.z); } }
    if (open && panel.hidden) { open = false; idle = 0; } // (another panel took its place: that hides it without a word)
    if (!open) { if (chart && (idle += dt) > KEEP_CHART) dropChart(); return; }
    if (leave > 0 && (leave -= dt) <= 0) { togglePanel('mapPanel', false); return; }
    move(dt); if (follow) { const p = V.place; V.look(placeOf(player.x, player.z)); if (p.face !== V.place.face || Math.hypot(p.a - V.place.a, p.b - V.place.b) * V.scale > 0.5) dirty = true; }
    if (seenRev !== explored.rev) { seenRev = explored.rev; dirty = true; }
    if (Math.hypot(player.x - drawnX, player.z - drawnZ) * V.scale > 0.5 || Math.abs(camState.yaw - drawnYaw) > 0.02) dirty = true;
    const busy = chart && !chart.ready && !chart.failed && wanted(); tendChart(dt, painting || !!grab); // (one heavy thing a frame)
    if (landHere() > 0 && (seekIn -= dt) <= 0) { seekIn = 0.15; seekTrails(piecesInView(V, W, H), () => { dirty = true; }); }
    if (!busy) { const land = landHere() > 0 && paintLand(V, W, H, ROUGH_MS, FINE_MS), more = findStones(2) || land; shownIn -= dt; if (more ? shownIn <= 0 : painting) { shownIn = 0.1; dirty = true; } painting = more; } // (what is newly painted is shown ten times a second, and at the end)
    sayIn -= dt; if (sayIn <= 0) { sayIn = 1; say(); }
    if (dirty) { drawnX = player.x; drawnZ = player.z; drawnYaw = camState.yaw; draw(); }
    if (tipAt && !grab && (tipIn -= dt) <= 0) { tipIn = 0.3; showTip(); }
  });
}
