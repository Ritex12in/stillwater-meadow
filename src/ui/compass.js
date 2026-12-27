// The compass along the top of the screen with where on the ball you are, and the names of places as you come to them.
//
// North is the way to the north pole from where you stand (core/fold.js northAt: at home it is -z, elsewhere the plane
// the ball is laid flat on lies turned). The strip shows the half of the horizon
// you are facing, with the cardinal points and a few named places on it: the home lake, the
// nearest shrine, and the lakes nearest you. Which places it shows is worked out twice
// a second; only their positions follow the camera. Each has the sign the map gives its kind (ui/glyphs.js): they were dots, and
// a thirsty player ran to a blue one that was a survey stone.
import * as THREE from 'three';
import { HOME, lakesNear, shrineSitesNear } from '../core/shape.js';
import { wayFrom, bearingOf, latLon } from '../core/fold.js';
import { hooks, world } from '../core/state.js';
import { player } from '../characters/player.js';
import { climbNow } from '../characters/moves.js';
import { toast } from './hud.js';
import { store } from '../systems/save.js';
import { aloft, swift } from '../world/aloft.js';
import { unreadNear, tracked } from '../features/waypoints.js';
import { surveyMarks } from '../features/survey.js';
import { freshWater, thirsty, foodNear, hungry } from '../features/meals.js';
import { GLYPH } from './glyphs.js';

const $ = (id) => document.getElementById(id), SVG = 'http://www.w3.org/2000/svg';
const SPAN = 180;  // degrees of horizon across the strip
const MARKS = 4;   // named places shown at most
const POINTS = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
/** Compass bearing (degrees, 0 north, 90 east) from one spot toward another, by the shortest way over the ball. */
export const bearing = (fx, fz, tx, tz) => { const w = wayFrom(fx, fz, tx, tz); return bearingOf(fx, fz, w.x, w.z); };
/** Where a spot is on the ball, as it is written down: "41.2° N, 3.5° E" (degrees east of home). */
export function whereText(x, z) { const p = latLon(x, z), t = (v, a, b) => `${Math.abs(v).toFixed(1)}°${v > 0.05 ? ' ' + a : v < -0.05 ? ' ' + b : ''}`; return `${t(p.lat, 'N', 'S')}, ${t(p.lon, 'E', 'W')}`; }
/** On a wall of rock, where you are is how high: how far up, and how far still. */
function climbText() { const c = climbNow(); return c && (c.left === null ? `${Math.round(c.up)} m up` : `${Math.round(c.up)} m up, ${Math.max(1, Math.round(c.left))} m to the top`); }
const far = (m) => (m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km');

/** The named places worth a mark from here: `{ key, name, x, z, kind }`, nearest first after home. */
export function marksFrom(x, z) {
  const out = [];
  const home = Math.hypot(HOME.x - x, HOME.z - z);
  if (home > 60) out.push({ key: 'lake:home', name: HOME.name, x: HOME.x, z: HOME.z, kind: 'home' });
  if (store.camp && Math.hypot(store.camp.x - x, store.camp.z - z) > 25) out.push({ key: 'camp', name: 'Your camp', x: store.camp.x, z: store.camp.z, kind: 'home', icon: 'camp' });
  const pad = world.rocketPad; if (pad && Math.hypot(pad.x - x, pad.z - z) > 25) out.push(pad); // (your rocket: features/rocket.js)
  const left = world.machineLeft && world.machineLeft(x, z); if (left) out.push(left); // (the machine you left nearest: machines/marks.js)
  const yard = world.yardLeft && world.yardLeft(x, z); if (yard) out.push(yard); // (a workshop at work, or with something ready: features/workshop.js)
  const dome = world.domeMark; if (dome && Math.hypot(dome.x - x, dome.z - z) > 30) out.push(dome); // (the old dome on the hill, until you have been in it: features/omens.js)
  const T = tracked(); // (what you are tracking comes before everything but home)
  if (T && Math.hypot(T.x - x, T.z - z) > 12) out.push({ key: 'track', name: T.name, x: T.x, z: T.z, kind: 'track' });
  if (thirsty()) { const w = freshWater(x, z); if (w && w.far > 12) out.push({ key: 'drink', name: w.name, x: w.x, z: w.z, kind: 'drink' }); } // (whoever is thirsty is shown where there is something to drink)
  if (hungry()) { const b = foodNear(x, z); if (b && b.far > 4) out.push({ key: 'eat', name: b.name, x: b.x, z: b.z, kind: 'food' }); } // (and whoever is hungry, with nothing to eat, the nearest berries)
  const shrine = shrineSitesNear(x, z, 2500)[0];
  if (shrine && Math.hypot(shrine.x - x, shrine.z - z) > 30) out.push({ key: 'shrine:' + shrine.id, name: shrine.name, x: shrine.x, z: shrine.z, kind: 'shrine' });
  for (const m of surveyMarks(x, z)) if (!(T && wayFrom(T.x, T.z, m.x, m.z).far < 15)) out.push(m); // (what a stone you have read tells of the land about you)
  const stone = unreadNear(x, z, 1500)[0]; // (a survey stone still to read)
  if (stone && !(T && T.id === stone.id) && Math.hypot(stone.x - x, stone.z - z) > 12) out.push({ key: 'way:' + stone.id, name: 'Survey stone', x: stone.x, z: stone.z, kind: 'waystone' });
  for (const L of lakesNear(x, z, 1500)) {
    if (out.length >= MARKS) break;
    if (L === HOME || Math.hypot(L.x - x, L.z - z) < L.R0 * 2) continue;
    out.push({ key: 'lake:' + L.id, name: L.name, x: L.x, z: L.z, kind: 'lake' });
  }
  return out;
}

let view = { heading: 0, marks: [] };
/** For tests: which way you face, and the places on the compass with their bearings and distances. */
export const compassView = () => view;

export function initCompass() {
  const box = $('compass'), track = $('compassTrack');
  if (!box) return;
  const width = () => box.clientWidth || 360, where = document.createElement('div');
  where.className = 'where'; box.appendChild(where);
  const points = POINTS.map(([label, at]) => {
    const el = document.createElement('span');
    el.className = 'pt' + (label.length === 1 ? ' main' : '');
    el.textContent = label;
    track.appendChild(el);
    return { el, at };
  });
  const pins = []; // (made once, reused: one per mark shown)
  const pin = (i) => {
    if (pins[i]) return pins[i];
    const el = document.createElement('span'), sign = document.createElementNS(SVG, 'svg'), line = document.createElementNS(SVG, 'path'), name = document.createElement('b'), dist = document.createElement('i');
    sign.setAttribute('viewBox', '0 0 16 16'); sign.setAttribute('aria-hidden', 'true'); sign.append(line);
    el.className = 'mark'; el.append(sign, name, dist);
    track.appendChild(el);
    return (pins[i] = { el, sign, line, name, dist, icon: '', half: 0 });
  };
  const place = (el, at, heading, w) => {
    const d = ((at - heading + 540) % 360) - 180, px = (d / SPAN) * w;
    const show = Math.abs(d) < SPAN / 2;
    el.hidden = !show;
    if (show) el.style.transform = `translateX(${px.toFixed(1)}px)`;
    return show ? px : null;
  };
  let marks = [], lookIn = 0, last = NaN;
  const dir = new THREE.Vector3();
  hooks.frame.push((dt, t, camera) => {
    lookIn -= dt;
    if (lookIn <= 0) {
      lookIn = 0.5;
      marks = marksFrom(player.x, player.z); where.textContent = climbText() || whereText(player.x, player.z);
      marks.forEach((m, i) => {
        const p = pin(i);
        p.el.className = 'mark ' + m.kind;
        const icon = m.icon || (GLYPH[m.kind] ? m.kind : 'spot'), G = GLYPH[icon]; if (p.icon !== icon) { p.icon = icon; p.line.setAttribute('d', G.d); p.sign.classList.toggle('line', !!G.line); }
        if (p.name.textContent !== m.name) { p.name.textContent = m.name; p.half = 0; }
      });
      for (let i = marks.length; i < pins.length; i++) pins[i].el.hidden = true;
      last = NaN; // (the distances and places may have changed: redraw)
    }
    camera.getWorldDirection(dir);
    const heading = bearingOf(player.x, player.z, dir.x, dir.z);
    if (Math.abs(heading - last) < 0.05) return;
    last = heading;
    const w = width();
    for (const p of points) p.px = place(p.el, p.at, heading, w);
    view = { heading, marks: marks.map((m) => { const w = wayFrom(player.x, player.z, m.x, m.z); return { name: m.name, kind: m.kind, bearing: bearingOf(player.x, player.z, w.x, w.z), far: w.far }; }) };
    // (where names would run together the later one goes without, and shows only its sign: first where you have said you want to go, then water for the thirsty, then what is nearer)
    const named = [], signs = [], first = (m) => (m.kind === 'track' ? 0 : m.kind === 'drink' || m.kind === 'food' ? 1 : 2);
    view.marks.map((m, i) => [m, i]).sort((a, b) => first(a[0]) - first(b[0]) || a[0].far - b[0].far).forEach(([m, i]) => {
      const p = pins[i], px = place(p.el, m.bearing, heading, w), d = far(m.far);
      if (p.dist.textContent !== d) p.dist.textContent = d;
      if (px !== null && !p.half) p.half = p.name.offsetWidth / 2; if (px !== null) signs.push(px); const half = Math.max(p.half, 22) + 5, crowded = px !== null && named.some(([a, b]) => px - half < b && px + half > a);
      p.el.classList.toggle('dot', crowded);
      if (px !== null && !crowded) named.push([px - half, px + half]);
    });
    for (const p of points) p.el.classList.toggle('under', p.px !== null && signs.some((q) => Math.abs(q - p.px) < 14)); // (a letter steps back behind a sign)
  });

  // Coming to a place: its name. (The lake you are at changes only once you have left the last one behind.)
  // (and it is named when you stand by it: the nearest lake is another long before it is seen, and "Larkmere · lake" was said in the midst of a wood, with none in sight)
  let toName = null; hooks.lake.push((L, moved) => { if (!moved) toName = L; });
  const nameLake = () => { const L = toName; if (!L || L.t(player.x, player.z) > 1 + 24 / L.R0 || aloft() || swift()) return; toName = null; toast(L === HOME ? `${L.name} · home` : `${L.name} · ${L.frozen ? 'frozen lake' : 'lake'}`, 3.5); };
  let atShrine = null;
  setInterval(() => {
    nameLake(); const s = shrineSitesNear(player.x, player.z, 40)[0] || null;
    if (s && !(atShrine && atShrine.id === s.id)) toast(s.name, 3.5); // (by its name on the ball: the land gives it afresh when the plane is laid anew)
    atShrine = s;
  }, 1000);
}
