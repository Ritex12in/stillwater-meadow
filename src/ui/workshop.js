// The workshop's panels. N: what can be made, by hand and at the stations near you, sort by sort; E at a station: what is made
// there. Each thing with its picture, what it takes, where what is missing comes from, and under it the work under way.
// Always in view: what the thing needs that the goal at hand asks for. Then a chest, side by side with your backpack, and a small bar while you
// look for a place to set something down.
//
// Nothing stands still while they are open: they lie beside the view, you can walk on, and walking off closes what belongs to
// a place. All of it goes by keys alone as well: the arrows choose, Enter makes.
import * as THREE from 'three';
import './workshop.css';
import { hooks } from '../core/state.js';
import { coarsePointer } from '../core/env.js';
import { clamp } from '../core/math.js';
import { player } from '../characters/player.js';
import { bindKey, isAsked } from '../systems/actions.js';
import { store, saveSoon } from '../systems/save.js';
import { onPack, packSlots, kindOf, removeItem, add, addItem, addMany, count, SLOTS, BELT } from '../systems/pack.js';
import { ITEM, iconOf, nameOf, amount, wordFor, costText } from '../systems/items.js';
import { recipes, recipeOf, madeBy, costOf, rawOf } from '../systems/recipes.js';
import { HAND, builtNear, builtOf, builtKind, builtById, onBuilt, onPlacing, atHand, shortOf, laidBy, inHand, tillDone, takeDown, startPlacing, stopPlacing, putHere, turnIt, intoSlots, changed, modelOf } from '../systems/build.js';
import { kindOf as machineOf, ride, getOff, takeApart } from '../systems/ride.js';
import { togglePanel, onPanel, toast } from './hud.js';
import { ARROWS, beside, typing } from './cells.js';

let W = null; // (what features/workshop.js can do: orders, jobs, power)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const far = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
/** New text only where there is any: what you point at is not taken away under the mouse. */
const set = (el, html) => { if (el.was !== html) { el.was = html; el.innerHTML = html; hang(el); return true; } return false; };
const el = (tag, cls, html = '') => { const q = document.createElement(tag); q.className = cls; q.innerHTML = html; return q; };

// ───────────── pictures of what is built ─────────────
// An item has its drawn icon (systems/items.js). What stands in the world has its own model, and its picture is taken of that, once,
// in a small room of its own beside the game's (another canvas: nothing of the game's own drawing is touched).
// They are taken when the panel first asks for them, those in view first and from the top down, as many in a frame as there is time
// for; the panel keeps their places, and each is hung there when it is ready.
const PX = 184, shots = new Map(), asked = [];
let booth = null, rest = 0, ahead = 0, idle = 0;
/** Hang what is ready: `root` is any part of the page. What has no picture after all gets its plain icon. */
export function hang(root) { for (const q of root.querySelectorAll('img[data-face]')) { const s = shots.get(q.dataset.face); if (s === null) q.outerHTML = iconOf(q.dataset.face); else if (s && q.getAttribute('src') !== s) q.src = s; } }
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`, fig = (d, c, more = '') => `<path d="${d}" fill="${c}"${more}/>`, disc = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
/** Drawn by hand: what you wear has no model that stands by itself, and the launch site is too wide and thin for a picture. */
const DRAWN = {
  skates: svg(fig('M5.4 2.6 L12.6 2.6 L13 8.6 C14 11 19.6 11 21 13.6 L21.3 15.6 L5 15.600 Z', '#c0483a') + fig('M5.4 2.6 L8.4 2.6 L8 15.6 L5 15.6 Z', '#e06a52') + fig('M5.2 2.6 L12.8 2.6 L12.9 4.4 L5.200 4.400 Z', '#f3e8d2') + fig('M9.4 6.2 L13 5.7 M9.4 8.3 L13.200 7.800 M9.600 10.400 L14.400 9.900', 'none', ' stroke="#f3e8d2" stroke-width="0.9" stroke-linecap="round"') + fig('M4.6 15.6 L21.6 15.6 L20.9 17.6 L5.3 17.6 Z', '#aab4c0') + [6.4, 10.7, 15, 19.3].map((x) => disc(x, 19.4, 2, '#30343b') + disc(x, 19.4, 0.8, '#c3ccd4')).join('')),
  board: svg(fig('M9 13.4 L10.4 20.6 L11.8 13.4 Z M12.6 13.4 L14 20.6 L15.4 13.4 Z', '#7fe0ff') + fig('M9.7 13.4 L10.4 17.4 L11.1 13.4 Z M13.300 13.400 L14 17.400 L14.700 13.400 Z', '#f2fdff') + fig('M7.4 10.6 L16.6 10.6 L15.8 14.2 L8.2 14.2 Z', '#565a62') + fig('M7.4 10.6 L16.6 10.6 L16.4 11.700 L7.600 11.700 Z', '#8a929c') + fig('M1.400 5.600 C3 8.200 4.600 8.600 6.600 8.600 L17.400 8.600 C19.400 8.600 21 8.200 22.600 5.600 L23 7 C21.600 10.200 19.800 11 17.600 11 L6.400 11 C4.200 11 2.400 10.200 1 7 Z', '#c0483a') + fig('M1.400 5.600 C3 8.200 4.600 8.600 6.600 8.600 L17.400 8.600 C19.400 8.600 21 8.200 22.600 5.600 L22.700 6.100 C21.200 8.900 19.500 9.500 17.500 9.500 L6.500 9.500 C4.500 9.500 2.800 8.900 1.300 6.100 Z', '#ef8d78')),
  pad: svg('<ellipse cx="12" cy="18" rx="10.6" ry="4.4" fill="#6f9a4c"/><ellipse cx="12" cy="17.400" rx="9.200" ry="3.500" fill="#83ad58"/>' + fig('M12 1.600 C14.600 4 15.200 7 15.200 9.600 L15.200 14 L17 17 L7 17 L8.800 14 L8.800 9.600 C8.800 7 9.400 4 12 1.600 Z', 'rgba(255,255,255,0.14)', ' stroke="#f3e8d2" stroke-width="0.9" stroke-dasharray="1.700 1.300" stroke-linejoin="round"') + fig('M3 15.400 C6 17.400 9 18 12 18.200 C15 18 18 17.400 21 15.400', 'none', ' stroke="#e6cf98" stroke-width="0.9"') + [[3, 15.4], [12, 18.2], [21, 15.4]].map(([x, y]) => fig(`M${x - 0.7} ${y - 2.6} L${x + 0.7} ${y - 2.6} L${x + 0.5} ${y + 2} L${x - 0.5} ${y + 2} Z`, '#a8774a')).join('')),
};
function openBooth() {
  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true }), room = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200), paper = document.createElement('canvas'), sun = new THREE.DirectionalLight('#fff3dc', 0.72);
  gl.setSize(PX, PX, false); gl.setClearColor(0, 0); gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.012)]; // (what reaches into the ground is not seen)
  paper.width = paper.height = PX; sun.position.set(-3, 5, 4); room.add(sun, new THREE.HemisphereLight('#ffffff', '#9a8a78', 0.62));
  return { gl, room, cam, paper, stuffs: new Map() };
}
const WHITE = new THREE.Color(1, 1, 1), BLACK = new THREE.Color(0, 0, 0);
/** Its materials put plainly, for a picture without weather. What looks alike shares one, and all of them stay as long as the room stands: with the last material of a kind its program goes too, and every picture would compile its own again. */
function plainly(m, own) {
  const c = m.color || WHITE, e = own && m.emissive ? m.emissive.clone().multiplyScalar(0.75) : BLACK, o = { vertexColors: !!m.vertexColors, map: m.map || null, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest || 0, flatShading: !!m.flatShading };
  const key = [c.r, c.g, c.b, e.r, e.g, e.b, ...Object.values(o).map((q) => (q && q.uuid) || q)].join(), all = booth.stuffs;
  if (!all.has(key)) all.set(key, new THREE.MeshPhongMaterial({ ...o, color: c, emissive: e, specular: '#000000', shininess: 1 })); return all.get(key);
}
function shoot(r) {
  const K = r.sort === 'machine' && machineOf(r.id), model = r.picture ? r.picture() : K ? K.make().g : modelOf(r.place); if (!model) return null;
  booth = booth || openBooth(); const { gl, room, cam, paper } = booth, v = new THREE.Vector3();
  const not = []; model.traverse((o) => { if (o.isSprite || o.isPoints || o.isLine || o.isLight || !o.visible) { not.push(o); return; } if (!o.isMesh) return; const one = (m) => plainly(m, o.userData.own); o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material); });
  for (const o of not) if (o.parent) o.parent.remove(o); // (what is not seen takes no room: a lantern was a speck in the middle of its glow)
  room.add(model); model.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(model); b.min.y = Math.max(0, b.min.y); const mid = b.getCenter(new THREE.Vector3());
  cam.position.copy(mid).add(v.set(0.6, 0.46, 1).normalize().multiplyScalar(60)); cam.lookAt(mid); cam.updateMatrixWorld(true);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
  const s = Math.max(x1 - x0, y1 - y0) * 0.5, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; cam.left = cx - s; cam.right = cx + s; cam.top = cy + s; cam.bottom = cy - s; cam.updateProjectionMatrix();
  gl.render(room, cam); room.remove(model);
  const g = paper.getContext('2d'), wide = (x1 - x0) / s / 2; g.clearRect(0, 0, PX, PX);
  g.save(); g.translate(PX / 2, PX * (0.5 + (y1 - y0) / s / 4 - 0.1)); g.scale(wide, 0.3); const soft = g.createRadialGradient(0, 0, 4, 0, 0, PX * 0.5); soft.addColorStop(0, 'rgba(0,0,0,0.42)'); soft.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = soft; g.fillRect(-PX, -PX, 2 * PX, 2 * PX); g.restore();
  g.drawImage(gl.domElement, 0, 0); return paper;
}
/** Those in view first, then, one by one while the panel is open, those of the other tabs, so that they are there when you turn to them; the room is closed when all are taken and the panel is shut. */
function takeShots(dt) {
  if (!asked.length && open() && (idle += dt) > 0.15) { idle = 0; const all = recipes(); while (ahead < all.length && !asked.length) faceOf(all[ahead++]); }
  if (!asked.length) { if (booth && !open() && (rest += dt) > 4) { booth.gl.dispose(); booth.gl.forceContextLoss(); booth = null; } return; }
  rest = 0; const t0 = performance.now(), room = open() ? 90 : 14; // (behind the open panel the world may halt for a moment: with one picture to each of the game's frames a tab took three times as long to fill)
  do {
    const seen = asked.findIndex((q) => document.querySelector(`img[data-face="${q.id}"]`)), r = asked.splice(Math.max(0, seen), 1)[0], done = (s) => { shots.set(r.id, s); hang(document); };
    try { const p = shoot(r); if (p) p.toBlob((b) => done(b ? URL.createObjectURL(b) : null)); else done(null); } catch (e) { done(null); console.warn('No picture of', r.id, e); }
  } while (asked.length && performance.now() - t0 < room);
}
/** The picture of what a recipe makes (HTML). A recipe can bring its own: `icon` (SVG text), or `picture()`, a model to take one of. */
export function faceOf(r) {
  if (!r) return '';
  if (r.icon) return typeof r.icon === 'function' ? r.icon() : r.icon;
  if (r.gives) return iconOf(Object.keys(r.gives)[0]);
  if (!r.picture && DRAWN[r.id]) return DRAWN[r.id];
  if (!r.picture && !r.place && !(r.sort === 'machine' && (machineOf(r.id) || {}).make)) return iconOf(r.id);
  if (!shots.has(r.id)) { shots.set(r.id, ''); asked.push(r); }
  return shots.get(r.id) === null ? iconOf(r.id) : `<img alt="" decoding="sync" data-face="${r.id}">`;
}

// ───────────── what can be made ─────────────
const SORTS = [['station', 'Build'], ['part', 'Parts'], ['tool', 'Tools'], ['food', 'Food'], ['machine', 'Machines'], ['rocket', 'Rocket']], BIG = new Set(['station', 'machine', 'rocket']);
/** The order in which a yard is best built up, for "next". */
const FIRST = ['bench', 'furnace', 'chest', 'machineshop', 'still', 'lab', 'windmill', 'splitter'];
let box = null, at = null, coming = null, loose = false, tab = 'station', chosen = null, inTabs = false, late = 0, led = null; // (led: the goal's thing at which the panel has opened by itself; loose: the station's list was opened from the big panel, not beside it)
const open = () => !!box && !box.hidden;
const part = (cls) => box.querySelector('.' + cls);
const raws = new Map();
/** What a thing comes to in goods from the land. */
const rawly = (r) => { let q = raws.get(r.id); if (!q) raws.set(r.id, (q = rawOf(costOf(r)))); return q; };
const owned = (r) => (r.place ? builtOf(r.place).length : r.sort === 'machine' ? (store.machines || []).filter((m) => m.kind === r.id).length : r.stands ? +r.stands() : r.gives ? atHand(Object.keys(r.gives)[0]) : r.sort === 'tool' ? count('tool', r.id) : 0);
const listOf = (sort) => recipes().filter((r) => r.sort === sort && !r.hidden());
const shown = () => (at ? recipes(at.kind).filter((r) => !r.hidden()) : listOf(tab));
/** What the goal at hand asks you to make (features/goals.js `offers`), if there is such a thing. */
const goals = () => recipes().find((r) => isAsked('make', r.id) && !r.hidden() && !r.blocked()) || null;
/**
 * What stands in the strip at the top, and why, in a word: what the goal at hand asks for; if it asks for nothing that is made, the bigger thing you looked at last and have not
 * built yet; else the first of the yard you have not built yet, the machine that makes your ways much shorter, the rocket. (It was the thing clicked last before all, and said NEXT: that was taken for advice, and went with each click.)
 * A machine you chose stays there also where it cannot be built just here: a seaplane wants the sea.
 */
function nextUp() {
  const g = goals(); if (g) return [g, GOAL];
  const a = store.aim && recipeOf(store.aim); if (a && !a.hidden() && !owned(a) && (a.sort === 'machine' || !a.blocked())) return [a, 'You chose'];
  const yard = FIRST.map(recipeOf).find((r) => r && !r.hidden() && !owned(r)), quick = !yard && recipeOf(W.quicker()); if (quick) return [quick, 'A faster way'];
  return [yard || listOf('rocket').find((r) => !r.blocked()) || null, 'Next'];
}
const nextBig = () => nextUp()[0], GOAL = 'For your goal';
const goesOn = (q) => (q.h ? `${q.h >= 999 ? 'It waits for power' : `${W.hoursText(q.h)} to go`}` : `Ready: take it from the ${W.stationName(q.at.kind)}`);
const pic = (html) => `<span class="pic">${html}</span>`;
const kbd = (k) => (coarsePointer ? '' : `<kbd>${k}</kbd>`);

function drawNext() {
  const [r, why] = at ? [null, ''] : nextUp(), q = part('wk-next'), on = inHand(r); q.hidden = !r; if (!r) return; q.dataset.do = 'go'; q.dataset.id = r.id; // (a click anywhere on it, not on the name alone)
  const c = costOf(r, why === GOAL ? W.makings() : 1), all = !on && Object.keys(shortOf(c)).length === 0; q.classList.toggle('all', all || !!on); q.title = all ? 'All it takes is at hand' : '';
  set(q, `<button type="button" class="wk-plain" data-do="go" data-id="${r.id}" title="${esc(r.says)}">${pic(faceOf(r))}<span class="nm"><small>${on ? 'In the making' : why}</small>${esc(r.name)}</span></button><span class="wk-needs">${on ? `<em>${esc(goesOn(on))}</em>` : Object.entries(c).map(([id, n]) => {
    const h = atHand(id); return `<button type="button" class="wk-ring${h >= n ? ' full' : ''}" style="--k:${Math.round(clamp(h / n, 0, 1) * 100)}%" data-do="ask" data-id="${id}" title="${esc(nameOf(id))}: ${Math.min(h, n)} of ${n}">${iconOf(id)}<b>${h >= n ? n : h + '/' + n}</b></button>`;
  }).join('')}</span>`);
}
function drawTabs() {
  const q = part('wk-tabs'); q.hidden = !!at; if (at) return;
  const some = SORTS.filter(([s]) => listOf(s).length); if (!some.some(([s]) => s === tab)) tab = (some[0] || ['station'])[0];
  set(q, some.map(([s, name]) => `<button type="button" role="tab" tabindex="-1" data-do="tab" data-id="${s}" aria-selected="${s === tab}">${name}${s !== tab && s !== 'station' && listOf(s).some((r) => !W.whyNot(r)) ? '<i title="Something here can be made now"></i>' : ''}</button>`).join('')); q.classList.toggle('keys-here', inTabs);
}
function drawList() {
  const list = shown(), q = part('wk-list'), big = !at && BIG.has(tab); q.hidden = !!at && !list.length;
  if (list.length && !list.some((r) => r.id === chosen)) { const next = big && nextBig(); chosen = (next && list.includes(next) ? next : list.find((r) => !W.whyNot(r, 1, at)) || list.find((r) => r.stands && !r.stands()) || list[0]).id; }
  return set(q, list.map((r) => {
    const why = W.whyNot(r, 1, at), n = owned(r);
    return `<button type="button" role="option" tabindex="-1" class="wk-tile${big ? ' big' : ''}${why ? '' : ' ok'}${r.stands && n ? ' has' : ''}${r.id === chosen ? ' chosen' : ''}" aria-selected="${r.id === chosen}" data-do="pick" data-id="${r.id}" title="${esc(why || r.says)}">${pic(faceOf(r))}${esc(r.name)}${n ? `<span class="n">${r.stands ? '✓' : n}</span>` : ''}</button>`;
  }).join('') || '<p class="wk-empty">Nothing yet.</p>');
}
/** What is no item of the list, and where it comes from. */
const ELSE = { fish: 'From lakes and rivers: cast your line.' };
/** A machine of yours that has a costly part in it (an engine): " or take the buggy apart", to click; or ''. */
function orOutOf(id) {
  const r = madeBy(id); if (!r || r.hours < 6) return ''; const m = (store.machines || []).find((q) => q.kind !== chosen && ((recipeOf(q.kind) || {}).cost || {})[id]); if (!m) return '';
  return `, or <button type="button" data-do="go" data-id="${m.kind}">take ${esc((machineOf(m.kind) || {}).the || 'a machine')} apart</button>`;
}
/** Where something comes from, in a line. */
function fromWhere(id) {
  const r = madeBy(id); if (!r) { const way = W.whereLies(id); return esc((ITEM[id] || {}).says || ELSE[id] || '') + (way ? ` <button type="button" data-do="way" data-id="${id}" title="Show me the way">${esc(way)}</button>.` : ''); }
  return `<button type="button" data-do="go" data-id="${r.id}">${r.at === 'hand' ? 'Made by hand' : `Made at the ${esc(W.stationName(r.at))}`}</button>${orOutOf(id)}`;
}
/** Why a machine of yours cannot be taken apart here, all of it in one line; or null. */
function whyNotApart(r) { const why = at || W.canAt(r) ? takeApart(r.id, true) : `have it beside a ${W.stationName(r.at)}`; return why ? `to take ${machineOf(r.id).the} apart, ${why}` : null; }
let tallOf = '', tall = 0;
/** The box of what is chosen grows for a long text, and does not shrink again as long as you are on that page: its buttons stand at its foot, and the second click on one is to meet it. (Its words are given the room that is missing, and give it back where the window has none: held by its own height the box lay over the stations below, and its button under them.) */
function holdTall(q) { const of = `${at ? at.id : tab}|${window.innerWidth}|${window.innerHeight}`; if (of !== tallOf) { tallOf = of; tall = 0; } q.style.removeProperty('--tall'); const text = q.querySelector('.wk-text'); if (!text) return; tall = Math.max(tall, q.offsetHeight); q.style.setProperty('--tall', `${text.offsetHeight + tall - q.offsetHeight}px`); }
function drawWhat() {
  const q = part('wk-what'), r = recipeOf(chosen); if (at && builtKind(at.kind).power) { drawSource(q); return; }
  if (!r || !shown().includes(r)) { set(q, ''); return; }
  if (r.stands && r.stands()) { set(q, `<div class="wk-text">${pic(faceOf(r))}<div><h3>${esc(r.name)}</h3><p>${esc(r.says)}</p><p class="wk-on">It stands.</p></div></div>`); q.classList.remove('small'); return; }
  const c = W.costHere(r, 1), short = shortOf(c), lacks = Object.keys(short), why = W.whyNot(r, 1, at), away = !at && !W.canAt(r), big = BIG.has(r.sort), one = big || r.sort === 'tool' || !r.gives;
  const per = r.gives ? Object.values(r.gives) : [1], most = one ? 0 : W.mostOf(r), said = (n) => per.map((k) => k * n).join(' + ');
  const how = [`${r.at === 'hand' ? 'By hand' : r.at === 'fire' ? 'At a fire' : `At the ${W.stationName(r.at)}`}${r.shore ? `, ${r.shore}` : ''}`, r.hours ? `${W.hoursText(r.hours)}${per[0] > 1 && !one ? ` for ${said(1)}` : ''}` : '', r.power ? 'at full power' : ''].filter(Boolean).join(' · ');
  const maker = r.power && (at || W.stationsFor(r)[0]), load = (most * r.hours) / Math.max(1, at ? 1 : W.stationsFor(r).length), long = maker ? W.wouldTake(maker, load) : load; // (as the wind will blow; while it does not at all, as if it did)
  const all = most > 1 ? ` · ${said(most)}${r.hours ? ` in ${W.hoursText(long < 999 ? long : load)}` : ''}` : ''; // (how long it takes is known before the click)
  const other = away && r.at !== 'fire' ? builtOf(r.at).map((it) => Math.hypot(it.x - player.x, it.z - player.z)).sort((a, b) => a - b)[0] : 0;
  const raw = Object.keys(r.cost).some((id) => madeBy(id)) ? rawly(r) : null, on = one ? inHand(r) : null, afloat = !!r.shore && !!r.blocked(), by = lacks.length && !on ? laidBy(short) : null, nowhere = by ? lacks.filter((id) => !(by.has[id] >= short[id])) : lacks, inIt = by && (by.it.near ? `the hold of your ${by.it.name.toLowerCase()}` : `your chest${by.n > 1 ? 's' : ''}`); // (nowhere: what lies in no chest of yours either)
  const yours = r.sort === 'machine' && owned(r) > 0, apart = yours ? whyNotApart(r) : null, mine = yours ? `<button type="button" class="btn" data-do="apart" title="All it was built of is yours again"${apart ? ' disabled' : ''}>Take yours apart</button>` : ''; // (one of these is yours: the button says from the start what it needs. It came and went, and said one thing here and the next one there)
  set(q, `<div class="wk-text">${pic(faceOf(r))}<div><h3>${esc(r.name)}</h3><p>${esc(r.says)}${r.tank ? ` ${esc(r.tank)}` : ''}</p>${r.place ? '' : `<p class="how">${esc(how)}</p>`}</div>
    <div class="wide"><div class="wk-costs">${Object.entries(c).map(([id, n]) => { const h = atHand(id); return `<button type="button" class="wk-cost${h < n && !on ? ' lacks' : ''}" data-do="ask" data-id="${id}" title="${esc(nameOf(id))}">${pic(iconOf(id))}${h < n && !on ? `${h} / ${n}` : n}<small>${esc(wordFor(n, id))}</small></button>`; }).join('')}</div>
    ${on ? `<p class="wk-on">One is in the making. ${esc(goesOn(on))}.</p>` : nowhere.length ? `<ul class="wk-from">${nowhere.slice(0, 4).map((id) => `<li><b>${esc(amount(short[id], id))}</b> &nbsp;${fromWhere(id)}</li>`).join('')}</ul>` : ''}
    ${by ? `<p class="wk-by">${nowhere.length ? `In ${esc(inIt)}` : `All it lacks lies in ${esc(inIt)}`}: ${esc(costText(by.has))}. ${esc(W.wayTo(by.it))}.</p>` : ''}
    ${raw ? `<div class="wk-raw">From the land ${Object.entries(raw.raw).map(([id, n]) => `<span title="${esc(nameOf(id))}. ${esc((ITEM[id] || {}).says || '')}">${pic(iconOf(id))}${n}</span>`).join('')}${raw.hours ? `<em>${W.hoursText(raw.hours + (r.hours || 0))} of work in all</em>` : ''}</div>` : ''}</div></div>
    <div class="wk-do">${afloat ? '<button type="button" class="btn primary" data-do="shore">Show me the way</button>' + mine : r.place ? `<button type="button" class="btn primary" data-do="make" data-n="1"${why ? ' disabled' : ''}>Set it down${kbd('Enter')}</button>`
    : one ? `<button type="button" class="btn primary" data-do="make" data-n="1"${why ? ' disabled' : ''}>Make it${kbd('Enter')}</button>${mine}`
      : `<button type="button" class="btn primary" data-do="make" data-n="1"${why ? ' disabled' : ''}>Make ${said(1)}${kbd('Enter')}</button><button type="button" class="btn" data-do="make" data-n="5"${why || most < 5 ? ' disabled' : ''}>${said(5)}</button><button type="button" class="btn" data-do="make" data-n="${most}"${why || most < 2 ? ' disabled' : ''}>All${all}</button>`}
    ${why && (away || r.blocked()) ? `<span class="why">${esc(yours && away && !r.blocked() ? `Building one and taking yours apart both want a ${W.stationName(r.at)} near you` : why)}.</span>${!afloat && away && r.at !== 'fire' ? (other ? `<span>Yours is ${far(other)} away.</span>` : `<button type="button" class="btn quiet" data-do="go" data-id="${r.at}">Build one</button>`) : ''}` : ''}${apart && !(away && !afloat) ? `<span class="wk-apart">${esc(cap(apart))}.</span>` : ''}</div>`);
  q.classList.toggle('small', !big);
}
/** A windmill or a wheel: what it gives, and to whom. */
function drawSource(q) {
  const K = builtKind(at.kind), p = Math.min(1, K.power(at)), users = builtNear(at.x, at.z, 60, (it) => it.kind === 'splitter').length;
  set(q, `<div class="wk-text">${pic(faceOf(recipeOf(at.kind)))}<div><h3>${Math.round(p * 100)}% power</h3><p>${at.kind === 'windmill' ? `The wind blows at ${W.gustAt(at).speed.toFixed(0)} metres a second. At eight it gives all it can.` : 'The river turns it, by day and by night.'}</p><p>${users ? 'A splitter works by it.' : 'A splitter within 60 m would work by it.'}</p></div></div>`); q.classList.remove('small');
}
const small = (what, it, i, sign, title) => `<button type="button" class="x" data-do="${what}" data-it="${it.id}" data-i="${i}" title="${title}" aria-label="${title}">${sign}</button>`;
function jobRow(it, j, i) {
  const r = recipeOf(j.r); return r ? `<div class="wk-job" data-it="${it.id}" data-i="${i}">${pic(faceOf(r))}<span>${esc(cap(W.madeText(r, j.n)))}</span><span class="bar"><i></i></span><span class="tm"></span><span class="ways">${i ? small('first', it, i, '↑', 'Do this first') : ''}${small('cancel', it, i, '×', 'Take this off its list')}</span></div>` : '';
}
/** What lies done at a station: in words, and the picture of the first of it; or null. */
function doneAt(it) {
  const ids = Object.keys(it.out); if (!ids.length) return null; const one = ids[0][0] === '*' && recipeOf(ids[0].slice(1));
  return { text: cap(ids.map((k) => (k[0] === '*' ? W.madeText(recipeOf(k.slice(1)) || { name: '?' }, it.out[k]) : amount(it.out[k], k))).join(', ')), face: one ? faceOf(one) : iconOf(ids[0]) };
}
const SHORT = { bench: 'Bench', machineshop: 'Shop', lab: 'Lab', fire: 'Fire' };
/**
 * A station near you, in the strip at the foot of the big panel: a picture of it, or of what it makes, round that how far it is, and under it its name, or how long it still goes on.
 * It has its place there whether it is at work or not, and takes no more room at work: when a line came up with the first job, all above it moved, and the next click missed. (Until 2026-12-27 each had half a line of the panel, to say "Nothing to do", and what a seaplane is made of had no room.)
 */
function stationCell(it) {
  const j = it.jobs[0], r = j && recipeOf(j.r), out = doneAt(it), more = it.jobs.length - 1, name = it.kind === 'fire' ? 'On the fire' : builtKind(it.kind).name;
  const says = out ? `${out.text} ready: take it` : r ? `${W.madeText(r, j.n)}${more > 0 ? `, and ${more} more` : ''}` : 'nothing to do', does = out ? `data-do="fetch" data-it="${it.id}"` : it.id === undefined ? 'data-do="tab" data-id="food"' : `data-do="see" data-it="${it.id}"`;
  return `<div class="wk-at${out ? ' done' : r ? ' busy' : ''}" role="button" ${does}${r && !out ? ' data-i="0"' : ''} title="${esc(name)}: ${esc(says)}"><span class="wk-dial">${out ? out.face : r ? faceOf(r) : it.kind === 'fire' ? iconOf('cooked') : faceOf(recipeOf(it.kind))}</span><small class="tm">${out ? 'Take' : r ? '' : esc(SHORT[it.kind] || name)}</small>${it.bare && r && !out ? small('cancel', it, 0, '×', 'Take this off its list') : ''}</div>`;
}
/** What is under way: the stations near you, or a station's whole list. */
function drawJobs() {
  const q = part('wk-jobs'), by = at ? [] : builtNear(player.x, player.z, HAND, (it) => !!it.jobs); if (!at && W.canAt({ at: 'fire' }) && !by.some((it) => it.bare)) by.push({ kind: 'fire', jobs: [], out: {} }); // (a fire that burns by you, with nothing on it)
  const out = at && at.jobs && doneAt(at); q.classList.toggle('by', !at);
  set(q, !at ? by.sort((a, b) => (a.bare ? 1 : 0) - (b.bare ? 1 : 0) || (a.id || 1e9) - (b.id || 1e9)).map(stationCell).join('') : !at.jobs ? '' : `${out ? `<div class="wk-job done" data-do="fetch" data-it="${at.id}">${pic(out.face)}<span>${esc(out.text)}</span><button type="button" class="btn primary" data-do="fetch" data-it="${at.id}">Take</button></div>` : ''}${at.jobs.map((j, i) => jobRow(at, j, i)).join('')}` || '<p class="wk-none">Nothing to do yet.</p>');
  for (const row of q.querySelectorAll('[data-i]:not(button)')) { // (how far each is: not part of the text above, so that its buttons stay)
    const it = builtById(+row.dataset.it), i = +row.dataset.i, j = it && it.jobs[i], r = j && recipeOf(j.r); if (!r) continue;
    const s = W.stateOf(it), k = i ? 0 : ((j.did || 0) + s.k) / ((j.did || 0) + j.n), h = (j.n - 1) * r.hours + j.left, before = it.jobs.slice(0, i).reduce((a, b) => { const q = recipeOf(b.r); return a + (q ? (b.n - 1) * q.hours + b.left : 0); }, 0), long = tillDone(it, before + h) - (before ? tillDone(it, before) : 0);
    const bar = row.querySelector('i'); if (bar) bar.style.width = `${(k * 100).toFixed(1)}%`; else row.style.setProperty('--k', `${(k * 100).toFixed(1)}%`);
    row.querySelector('.tm').textContent = !i && s.hours >= 999 ? 'no power' : W.hoursText(long);
  }
}
function draw() {
  if (!open()) return;
  const near = at ? [] : builtNear(player.x, player.z, HAND, (it) => !it.bare && !!it.jobs);
  part('title').textContent = at ? builtKind(at.kind).name : 'Workshop';
  part('sum').textContent = at ? (at.kind === 'splitter' ? `Power ${Math.round(W.powerAt(at.x, at.z, undefined, at) * 100)}%` : '') : near.length ? '' : 'By hand'; // (what stands by you has its own lines below)
  part('down').hidden = !at || !!at.bare; part('back').hidden = !at || !loose; box.classList.toggle('one', !!at);
  drawNext(); drawTabs(); const anew = drawList(); drawWhat(); drawJobs(); { const q = part('wk-what'), key = `${chosen}|${q.was ? q.was.length : 0}|${tab}|${at ? at.id : ''}|${window.innerHeight}`; if (q.held !== key) { q.held = key; holdTall(q); } }
  if (anew) { const c = part('wk-list').querySelector('.chosen'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' }); } // (last of all: the more there is to say of it, the less room the list has)
}
/** The bigger thing you want: it goes into the save. */
function aimAt(id) { if ((store.aim || null) === id) return; store.aim = id; saveSoon(); }
const pick = (id) => {
  chosen = id; inTabs = false; const r = recipeOf(id), was = store.aim && recipeOf(store.aim); // (a machine you chose and have not got yet stays what you chose, also while you look at the stations it takes)
  if (r && !at && BIG.has(r.sort) && !(r.sort === 'station' && was && was.sort === 'machine' && !owned(was))) aimAt(id);
};
function make(n) {
  const r = recipeOf(chosen); if (!r) return; const why = W.whyNot(r, n, at); if (why) { toast(`${why}.`); return; }
  if (r.place) { togglePanel('workPanel', false); if (ride.on && getOff() !== true) return; startPlacing(r.place); return; } // (from a bicycle you get off for it)
  const no = W.order(r.id, n, at); if (no) toast(`${no}.`); else if (!r.hours) toast(`${cap(W.madeText(r, n))}.`, 1.8);
  draw();
}
const DO = {
  close: () => togglePanel('workPanel', false),
  tab: (d) => { tab = d.id; chosen = null; },
  pick: (d) => pick(d.id),
  go: (d) => { const r = recipeOf(d.id); if (!r || r.hidden()) return; if (at && r.at !== at.kind) { at = null; loose = false; } tab = r.sort; pick(r.id); }, // (to the recipe of something it needs)
  ask: (d) => { const r = madeBy(d.id); if (r && r.id !== chosen) DO.go({ id: r.id }); else if (ITEM[d.id]) toast(`${nameOf(d.id)}. ${ITEM[d.id].says || ''}`, 4); },
  make: (d) => make(+d.n),
  apart: () => { const why = takeApart(chosen); if (why) toast(`To take it apart, ${why}.`); else if (store.aim === chosen) aimAt(null); }, // (what you have just taken apart is not what you want next)
  shore: () => { if (W.showSea()) togglePanel('workPanel', false); },
  way: (d) => { if (W.showLand(d.id)) togglePanel('workPanel', false); },
  fetch: (d) => { const it = builtById(+d.it); if (it) W.fetchFrom(it); },
  see: (d) => { const it = builtById(+d.it); if (it && !it.bare) { at = it; loose = true; chosen = null; } else if (it) DO.tab({ id: 'food' }); },
  back: () => { at = null; loose = false; chosen = null; },
  first: (d) => { const it = builtById(+d.it); if (it) W.jobFirst(it, +d.i); },
  cancel: (d) => { const it = builtById(+d.it); if (it) W.cancelJob(it, +d.i); },
  down: () => { const it = at, why = it && takeDown(it); if (why) toast(`${why}.`); else togglePanel('workPanel', false); },
};
function openAt(it) {
  if (it && open() && at === it) { togglePanel('workPanel', false); return; }
  coming = it; if (it) { const j = it.jobs && it.jobs[it.jobs.length - 1]; chosen = j ? j.r : null; }
  togglePanel('workPanel', true);
}
/** The arrows and Enter, while the panel is open: ahead of walking and of what else hears them. */
function keysHere(e) {
  if (typing(e) || e.ctrlKey || e.altKey || e.metaKey) return false; const a = ARROWS[e.code];
  if (a) {
    const cells = [...part('wk-list').querySelectorAll('.wk-tile')], i = cells.findIndex((c) => c.dataset.id === chosen), tabs = [...part('wk-tabs').querySelectorAll('button')].map((b) => b.dataset.id);
    if (inTabs && !at) { if (a[1] > 0) inTabs = false; else if (a[0]) DO.tab({ id: tabs[clamp(tabs.indexOf(tab) + a[0], 0, tabs.length - 1)] }); } else if (cells.length) { const k = i < 0 ? 0 : beside(cells, i, a[0], a[1]); if (k >= 0) pick(cells[k].dataset.id); else if (a[1] < 0 && !at) inTabs = true; }
    draw(); return true;
  }
  if (e.code === 'PageDown' || e.code === 'PageUp') { if (at) return false; const tabs = [...part('wk-tabs').querySelectorAll('button')].map((b) => b.dataset.id); DO.tab({ id: tabs[(tabs.indexOf(tab) + (e.code === 'PageDown' ? 1 : tabs.length - 1)) % tabs.length] }); draw(); return true; }
  if (e.code === 'KeyE' && at) { if (!e.repeat) { if (W.stateOf(at).done) { W.fetchFrom(at); draw(); } else DO.close(); } return true; } // (what E does before a station: it takes what is done, or shuts what it opened; the world's own keys wait behind a panel)
  if (e.code === 'Delete' && at && at.jobs && at.jobs.length) { if (!e.repeat) W.cancelJob(at, at.jobs.length - 1); return true; }
  if (e.code === 'Enter') { const f = document.activeElement; if (f && f.tagName === 'BUTTON' && box.contains(f) && !f.closest('.wk-list, .wk-tabs')) return false; if (!e.repeat) { const r = recipeOf(chosen); make(e.shiftKey && r && r.gives ? Math.max(1, W.mostOf(r)) : 1); } return true; }
  return false;
}
/** It opens at what the goal asks for: the first time, and whenever that can be made now; else where you left it. (It opened at the tab used last, the rocket's, while the goal was an axe of stone.) */
function toGoal() { const r = goals(); if (!r || (r.id === led && W.whyNot(r))) return; led = r.id; tab = r.sort; chosen = r.id; aimAt(BIG.has(r.sort) ? r.id : null); }
/** The mouse is let go when a panel opens, and Tab begins in it. */
function hold(q, open) { if (open) { if (document.pointerLockElement) document.exitPointerLock(); q.focus({ preventScroll: true }); } else if (q.contains(document.activeElement)) document.activeElement.blur(); }
function buildPanel() {
  box = el('section', 'panel work', '<header><button type="button" class="wk-plain back" data-do="back" aria-label="Back to the workshop" hidden>‹</button><h2 class="title">Workshop</h2><span class="sum"></span><button type="button" class="btn quiet down" data-do="down" hidden>Take it down</button><button type="button" class="close" data-do="close" aria-label="Close">×</button></header><div class="wk-next"></div><div class="wk-tabs" role="tablist"></div><div class="wk-list" role="listbox" aria-label="What can be made"></div><div class="wk-what"></div><div class="wk-jobs"></div>');
  box.id = 'workPanel'; box.dataset.exclusive = '1'; box.hidden = true; box.tabIndex = -1; box.setAttribute('aria-label', 'Workshop'); document.body.appendChild(box);
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; DO[b.dataset.do](b.dataset); if (e.detail > 0) b.blur(); draw(); });
  onPanel('workPanel', (o) => { at = o ? coming : null; coming = null; loose = false; inTabs = false; hold(box, o); if (o) { stopPlacing(); if (!at) toGoal(); draw(); } });
  bindKey('KeyN', () => { if (open() && at) { DO.back(); draw(); } else togglePanel('workPanel'); });
}

// ───────────── a chest ─────────────
// (A machine's hold is shown as a chest is: systems/ride.js gives it with a `name`, its own number of slots, and `near()`, whether you are still by it.)
let crate = null, chest = null, point = -1; const cells = [], OWN = 36; // (OWN: how many cells there are on the chest's side; a chest shows 24 of them)
const chestOpen = () => !!crate && !crate.hidden && !!chest;
const nameIt = (it) => { const k = kindOf(it.type); return typeof k.name === 'function' ? k.name(it) : k.name; };
const drawIt = (it) => { const k = kindOf(it.type); return typeof k.icon === 'function' ? k.icon(it) : k.icon || ''; };
/** What lies in the `i`th cell: the chest's slots first, then the backpack's, then your belt's. */
const inCell = (i) => (i < OWN ? chest.slots[i] : packSlots()[i - OWN]) || null;
/** Put something into the backpack; gives how many found room. */
function toPack(q) {
  if (kindOf(q.type).max === 1) return addItem(Object.assign({}, q)) ? q.n : 0;
  if (!q.list) return addMany(q.type, q.key, q.n);
  let k = 0; while (k < q.n && add(q.type, q.key, q.list[k])) k++; return k;
}
/** Move a whole stack to the other side, as far as there is room. False if there was none. */
function move(i) {
  const it = inCell(i); if (!it) return true;
  if (i < OWN) { const k = toPack(it); if (k >= it.n) chest.slots[i] = null; else if (k) { it.n -= k; if (it.list) it.list.splice(0, k); } if (k) changed(chest); return k > 0; }
  const { uid, ...rest } = it; if (rest.list) rest.list = rest.list.slice(); const k = intoSlots(chest.slots, rest, kindOf(it.type).max); if (!k) return false;
  removeItem(uid); if (k < it.n) toPack(Object.assign({}, it, { n: it.n - k, list: rest.list })); changed(chest); return true;
}
function drawChest() {
  if (!chestOpen()) return; let used = 0, mine = 0, on = 0;
  cells.forEach((b, i) => {
    const it = inCell(i); b.hidden = i < OWN && i >= chest.slots.length; if (it) { if (i < OWN) used++; else if (i < OWN + SLOTS) mine++; else on++; }
    set(b, it ? drawIt(it) + (it.n > 1 ? `<span class="n">${it.n}</span>` : '') : ''); b.classList.toggle('full', !!it); b.classList.toggle('at', i === point); const name = it ? nameIt(it) : ''; if (b.title !== name) { b.title = name; b.setAttribute('aria-label', it ? `${name}${it.n > 1 ? ', ' + it.n : ''}` : 'Empty slot'); }
  });
  const [a, b, c] = crate.querySelectorAll('h3.sub span'); a.textContent = `${used} of ${chest.slots.length}`; b.textContent = `${mine} of ${SLOTS}`; c.textContent = `${on} of ${BELT}`;
  crate.querySelector('h2').textContent = chest.name || 'Chest'; a.previousSibling.data = chest.name ? 'In its hold ' : 'In the chest '; crate.querySelector('[data-do="down"]').hidden = !!chest.name;
  const p = point >= 0 && inCell(point); set(crate.querySelector('.said'), p ? `<b>${esc(nameIt(p))}${p.n > 1 ? ' × ' + p.n : ''}</b> ${esc(kindOf(p.type).detail ? kindOf(p.type).detail(p) : '')}` : `What is in ${chest.name ? 'its hold' : 'a chest'} counts as at hand within 30 m of it.`);
}
function moveAll(from, fits) { let full = false; for (let i = from; i < from + (from ? SLOTS : OWN); i++) { const it = inCell(i); if (it && fits(it) && !move(i)) full = true; } if (full) toast(!from ? 'Your backpack is full.' : chest.name ? 'Its hold is full.' : 'The chest is full.'); drawChest(); }
function buildChest() {
  const grid = (name) => `<div><h3 class="sub">${name} <span></span></h3><div class="pack-grid" role="group" aria-label="${name}"></div></div>`;
  crate = el('section', 'panel chest', `<header><h2>Chest</h2><button type="button" class="close" data-do="close" aria-label="Close">×</button></header><div class="sides">${grid('In the chest')}${grid('In your backpack')}</div><div class="foot"><p class="said"></p><button type="button" class="btn quiet" data-do="down">Take it down</button><button type="button" class="btn" data-do="take">Take all</button><button type="button" class="btn primary" data-do="put">Put all materials in${kbd('M')}</button></div>`);
  crate.id = 'chestPanel'; crate.dataset.exclusive = '1'; crate.hidden = true; crate.tabIndex = -1; crate.setAttribute('aria-label', 'Chest'); document.body.appendChild(crate);
  crate.querySelectorAll('.pack-grid').forEach((g, side) => { for (let i = 0; i < (side ? SLOTS + BELT : OWN); i++) { const b = el('button', 'slot'), n = side * OWN + i; if (side && i === SLOTS) g.appendChild(el('h3', 'sub belt', 'On your belt <span></span>')); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', (e) => { if (!move(n)) toast(!side ? 'Your backpack is full.' : chest.name ? 'Its hold is full.' : 'The chest is full.'); if (e.detail > 0) b.blur(); drawChest(); }); b.addEventListener('pointerenter', () => { point = n; drawChest(); }); g.appendChild(b); cells.push(b); } });
  const act = { close: () => togglePanel('chestPanel', false), take: () => moveAll(0, () => true), put: () => moveAll(OWN, (it) => it.type === 'item' && (ITEM[it.key] || {}).sort !== 'food'), down: () => { const why = takeDown(chest); if (why) toast(`${why}.`); else togglePanel('chestPanel', false); } };
  crate.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) { act[b.dataset.do](); if (e.detail > 0) b.blur(); } });
  onPanel('chestPanel', (o) => { hold(crate, o); if (o) { point = -1; drawChest(); } else chest = null; });
  return act;
}
export function openChest(it) { if (chestOpen() && chest === it) { togglePanel('chestPanel', false); return; } chest = it; togglePanel('chestPanel', true); }
function chestKeys(e, act) {
  if (typing(e) || e.ctrlKey || e.altKey || e.metaKey) return false; const a = ARROWS[e.code];
  if (a) { const k = point < 0 ? OWN : beside(cells, point, a[0], a[1]); if (k >= 0) point = k; drawChest(); return true; }
  if (e.code === 'Enter' && point >= 0) { const f = document.activeElement; if (f && f.tagName === 'BUTTON' && f.closest('.foot')) return false; if (!e.repeat && !move(point)) toast('There is no room for it.'); drawChest(); return true; }
  if (e.code === 'KeyM') { act.put(); return true; }
  if (e.code === 'KeyE') { if (!e.repeat) act.close(); return true; }
  return false;
}

// ───────────── the bar while you look for a place ─────────────
function buildBar() {
  const bar = el('div', `wk-place glass${coarsePointer ? ' touch' : ''}`); bar.hidden = true; document.body.appendChild(bar);
  const act = { set: putHere, turn: () => turnIt(), stop: stopPlacing }; bar.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) act[b.dataset.do](); });
  const show = (s) => {
    bar.hidden = !s; if (!s) return; const r = recipeOf(s.kind);
    set(bar, `${r ? pic(faceOf(r)) : ''}<div><b>${esc(s.name)}</b><span class="${s.ok ? '' : 'why'}">${esc(s.ok ? (s.cost ? `Here it can stand. It takes ${costText(s.cost)}` : 'Here it can stand') : s.why.includes('It can stand') ? s.why : `${s.why}: look where it is to stand`)}</span></div>${coarsePointer ? `<button type="button" class="btn" data-do="stop">Not now</button><button type="button" class="btn" data-do="turn">Turn</button><button type="button" class="btn primary" data-do="set"${s.ok || s.there ? '' : ' disabled'}>Set it down${s.there ? ' there' : ''}</button>` : `<div class="keys-row"><span><kbd>E</kbd> set it down${s.there ? ' there' : ''}</span><span><kbd>R</kbd> turn</span><span><kbd>Esc</kbd> not now</span></div>`}`);
  };
  onPlacing(show); return show;
}

/** Once, by features/workshop.js, with what it can do. Gives `{ open(station or null), chest(it), at(): the station or chest whose panel is open }`. */
export function initWorkshopPanel(logic) {
  W = logic; buildPanel(); const act = buildChest(); buildBar();
  for (const r of recipes()) if (r.place) faceOf(r); // (what can be built is pictured in the first frames of the game, when nothing moves yet: the first N then opens without a halt)
  window.addEventListener('keydown', (e) => { if (open() ? keysHere(e) : chestOpen() ? chestKeys(e, act) : false) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  onPack(() => { late = Math.min(late, 0.03); }); onBuilt(() => { late = Math.min(late, 0.03); });
  hooks.frame.push((dt) => {
    takeShots(dt);
    const it = open() ? at : chestOpen() ? chest : null; // (you have walked off, or it is gone)
    if (it && (it.near ? !it.near() : !builtById(it.id) || Math.hypot(it.x - player.x, it.z - player.z) > (loose ? HAND : builtKind(it.kind).r + 4))) togglePanel(open() ? 'workPanel' : 'chestPanel', false);
    if ((late -= dt) <= 0) { late = 0.25; draw(); drawChest(); }
  });
  return { open: openAt, chest: openChest, at: () => (open() ? at : chestOpen() ? chest : null) };
}
/** For tests: what the panel shows. */
export const panelView = () => ({ open: open(), at: at && at.kind, tab, chosen, aim: store.aim || null, next: open() && !at && nextBig() ? nextBig().id : null, why: open() && !at ? nextUp()[1] : '', tiles: open() ? [...part('wk-list').querySelectorAll('.wk-tile')].map((b) => ({ id: b.dataset.id, ok: b.classList.contains('ok') })) : [], jobs: open() ? part('wk-jobs').textContent : '', shots: [...shots].map(([id, s]) => [id, !!s]) });
