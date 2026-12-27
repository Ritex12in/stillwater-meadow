// Survey stones: whoever set them up knew this land. Walk up to one (core/shape.js SITE_KINDS.waystone, one to about every
// kilometre and a half of country) and read it (E): its signs light, the land it looks out over is drawn on your map, and what
// lies there is marked, on the map and, as long as you are about, on the compass: the ore, the nearest fresh water, and the
// nearest walls to be out of the wind behind. One line says the nearest of it.
//
// To look all that land over is to ask about some sixty squares of it, a millisecond or two each and now and then a river to
// trace: that goes on over a few seconds, a little a frame. Only then does the stone count as read (`store.waypoints`).
// The ore joins what you have found yourself (systems/taken.js), so goals and map know it; the rest is `store.surveyed`.
import { HOME, lakesNear, riversNear, tarnsNear, sitesNear } from '../core/shape.js';
import { folds, wayFrom } from '../core/fold.js';
import { hooks } from '../core/state.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { store, saveSoon } from '../systems/save.js';
import { keep, plain } from '../systems/kept.js';
import { reveal } from '../systems/explored.js';
import { taken, leftOf } from '../systems/taken.js';
import { ITEM } from '../systems/items.js';
import { addShelter } from '../systems/needs.js';
import { dayNow } from '../systems/clock.js';
import { VEIN_CELL, veinOf, doorOf } from '../world/veins.js';
import { aloft, swift } from '../world/aloft.js';
import { placeName, setStonesRead } from '../world/landmarks.js';
import { toast, togglePanel } from '../ui/hud.js';
import { markOnMap } from '../ui/map.js';
import { wayTo } from './discovery.js';
import { freshWater, thirsty, foodNear, hungry } from './meals.js';
import { friendSpot } from './friend.js';
import { isRead, stonesRead, tracked, goOn, chime } from './waypoints.js';

/** How near you must be to read one (m), how far about it the land is told of, and how far off its marks stay on the compass. */
const REACH = 4.5, SEEN = 900, ABOUT = 1200, FRAME_MS = 3;
/** Buildings with walls enough to be out of the wind behind. */
const WALLS = new Set(['hut', 'beachhut', 'ruin', 'windmill', 'pagoda', 'tower', 'castle', 'palace']);
const DROP = 'M8 2c3 4 4.500 6 4.500 8a4.500 4.500 0 0 1-9 0c0-2 1.500-4 4.500-8z', HUT = 'M2 8l6-5 6 5h-2v6H4V8z';
const sound = (it) => it && Number.isFinite(it.a) && Number.isFinite(it.b) && it.face >= 0 && it.face < 6;
const others = () => store.surveyed || (store.surveyed = []);
const far = (m) => (m < 1000 ? `${Math.max(1, Math.round(m / 10)) * 10} m` : `${(m / 1000).toFixed(1)} km`);
const farTo = (p) => wayFrom(player.x, player.z, p.x, p.z).far, low = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** The nearest fresh water to a spot, at its shore, within SEEN: `{ id, kind, name, x, z }`, or null. (All the rivers there have been traced before.) */
function waterBy(x, z) {
  let best = null, bd = SEEN; const look = (id, name, px, pz) => { const d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { id: 'water:' + id, kind: 'water', name, x: px, z: pz }; } };
  for (const L of lakesNear(x, z, SEEN)) for (let k = 0; k < 24; k++) { const p = L.point((k / 24) * Math.PI * 2, 1.03); look(L.id, L === HOME ? L.name : L.name || 'Lake', p.x, p.z); }
  for (const t of tarnsNear(x, z, SEEN)) look('tarn', 'Upland lake', t.x, t.z);
  for (const r of riversNear(x, z, SEEN)) for (let i = 0; i < r.n; i += 3) look(r.id, 'River', r.x[i], r.z[i]);
  return best;
}
/** The land about a stone looked over, a step at a time; at the end, what was found. */
function* survey(s) {
  const steps = Math.ceil(SEEN / 200); for (let j = -steps; j <= steps; j++) for (let i = -steps; i <= steps; i++) if (Math.hypot(i, j) <= steps + 0.5) { riversNear(s.x + i * 200, s.z + j * 200, 1); yield; }
  const veins = [], c0 = Math.floor((s.x - SEEN) / VEIN_CELL), c1 = Math.floor((s.x + SEEN) / VEIN_CELL), d0 = Math.floor((s.z - SEEN) / VEIN_CELL), d1 = Math.floor((s.z + SEEN) / VEIN_CELL);
  for (let cz = d0; cz <= d1; cz++) for (let cx = c0; cx <= c1; cx++) { const v = veinOf(cx, cz); if (v && Math.hypot(v.x - s.x, v.z - s.z) < SEEN && leftOf(v.id, v.all) > 0) veins.push(v); yield; }
  const water = waterBy(s.x, s.z); yield;
  let w = null, wd = SEEN; for (const kind of [...WALLS, 'observatory']) { for (const q of sitesNear(s.x, s.z, SEEN, kind)) { const d = Math.hypot(q.x - s.x, q.z - s.z); if (d < wd) { wd = d; w = q; } } yield; }
  return { veins, water, walls: w ? { id: 'site:' + w.id, kind: 'shelter', name: placeName(w), x: w.x, z: w.z } : null };
}
/** What a stone shows, in one line: the nearest of each ore, up to three, then water and walls. */
function tells({ veins, water, walls }) {
  const by = new Map(); for (const v of veins) { const d = farTo(v); if (!by.has(v.good) || d < by.get(v.good).d) by.set(v.good, { d, name: low(ITEM[v.good].name), x: v.x, z: v.z }); }
  const ore = [...by.values()].sort((a, b) => a.d - b.d), all = ore.slice(0, 3); if (water) all.push({ ...water, d: farTo(water), name: 'fresh water' }); if (walls) all.push({ ...walls, d: farTo(walls), name: 'shelter' });
  const said = all.map((q) => `${q.name} ${far(q.d)} to the ${wayTo(player.x, player.z, q.x, q.z)}`); if (!said.length) return 'nothing to dig, and no water';
  return said.join(', ') + (ore.length > 3 ? `; also ${ore.slice(3).map((q) => q.name).join(', ')}` : '');
}

let job = null; // { stone (kept), id, name, folds, steps }
const begin = (s) => { job = { stone: keep({ x: s.x, z: s.z }), id: s.id, name: placeName(s), folds, steps: survey({ x: s.x, z: s.z }) }; };
function finish(found) {
  const { id, name, stone } = job, { x, z } = stone; job = null;
  stonesRead().push(keep({ id, name, x, z }));
  for (const v of found.veins) if (!taken.known.some((k) => k.id === v.id)) taken.known.push(keep({ id: v.id, good: v.good, x: v.x, z: v.z, all: v.all, day: dayNow() }));
  for (const q of [found.water, found.walls]) if (q && !others().some((o) => o.id === q.id && wayFrom(o.x, o.z, q.x, q.z).far < 150)) others().push(keep(q));
  if (tracked() && tracked().id === id) goOn(); // (you have come to what you were tracking)
  reveal(x, z, SEEN); saveSoon(); setStonesRead(isRead); chime();
  toast(`${name}: ${tells(found)}. It is all on your map (M).`, 9);
}

/** Of what the stones have shown, what the compass points to from a spot, as long as you are about one you have read: two kinds of ore, water, and walls. */
export function surveyMarks(x, z) {
  if (!stonesRead().some((s) => Math.hypot(s.x - x, s.z - z) < ABOUT)) return [];
  const near = (list) => list.map((q) => [Math.hypot(q.x - x, q.z - z), q]).filter(([d]) => d > 25 && d < ABOUT).sort((a, b) => a[0] - b[0]).map(([, q]) => q), out = [], had = new Set();
  for (const v of near(taken.known)) if (had.size < 2 && !had.has(v.good) && leftOf(v.id, v.all) > 0) { had.add(v.good); out.push({ key: 'vein:' + v.id, name: ITEM[v.good].name, ...doorOf(v), kind: 'vein' }); }
  for (const kind of ['water', 'shelter']) { const q = near(others().filter((o) => o.kind === kind))[0]; if (q) out.push({ key: q.id, name: kind === 'water' ? 'Water' : q.name, x: q.x, z: q.z, kind: kind === 'water' ? 'lake' : kind }); }
  return out;
}
/** For tests: is a stone being read, and what they have shown besides ore. */
export const surveyView = () => ({ reading: job && job.id, marked: others().map(plain) });

export function initSurvey() {
  store.surveyed = others().filter(sound).map(keep); setStonesRead(isRead);
  let here = null, hx = NaN, hz = NaN; // (looked for again only once you have moved a little)
  const stone = () => { if (!(Math.hypot(player.x - hx, player.z - hz) < 0.3)) { hx = player.x; hz = player.z; here = sitesNear(hx, hz, 40, 'waystone').find((s) => Math.hypot(s.x - hx, s.z - hz) < REACH) || null; } return here; };
  registerAction({
    id: 'stone-read', key: 'KeyE', keyLabel: 'E', score: () => 25,
    available: () => activity.free && !!stone() && !isRead(stone().id), disabled: () => !!job,
    label: () => (job ? 'Reading…' : 'Read the survey stone'), run: () => { const s = stone(); if (s && !isRead(s.id) && !job) begin(s); },
  });
  registerAction({
    id: 'stone-map', key: 'KeyE', keyLabel: 'E', score: () => 4,
    available: () => activity.free && !!stone() && isRead(stone().id), label: () => 'Look at the map', run: () => togglePanel('mapPanel', true),
  });
  hooks.frame.push(() => {
    if (!job || aloft() || swift()) return;
    if (job.folds !== folds) Object.assign(job, { folds, steps: survey({ x: job.stone.x, z: job.stone.z }) }); // (the plane shows the land elsewhere now: from the beginning)
    const t0 = performance.now(); do { const n = job.steps.next(); if (n.done) { finish(n.value); return; } } while (performance.now() - t0 < FRAME_MS);
  });
  markOnMap(() => others().map((q) => ({ id: q.id, kind: q.kind, name: q.kind === 'water' ? 'Fresh water' : q.name, face: q.face, a: q.a, b: q.b, icon: q.kind === 'water' ? DROP : HUT, ink: q.kind === 'water' ? '#9fd8ff' : '#e9dcc0', what: q.kind === 'water' ? (q.name === 'River' || q.name === 'Upland lake' ? q.name : `The shore of ${q.name}`) : 'Shelter from the wind' })));
  // (and as long as you are thirsty, the nearest water; hungry with nothing to eat, the nearest berries; and your friend, when they are not beside you)
  markOnMap(() => {
    const out = [], w = thirsty() && freshWater(player.x, player.z), b = hungry() && foodNear(), f = friendSpot();
    if (b) out.push({ id: 'food', kind: 'food', name: b.name, x: b.x, z: b.z, icon: 'food', ink: '#ffb0ba', what: 'The nearest ripe berries' });
    if (w) out.push({ id: 'drink', kind: 'water', name: w.name, x: w.x, z: w.z, icon: 'drink', ink: '#9fd8ff', what: 'The nearest water you can drink' }); if (f && !f.near) out.push({ id: 'friend', kind: 'friend', name: f.name, x: f.x, z: f.z, icon: 'friend', ink: '#ffcfdc', what: 'They are here just now', far: true });
    return out;
  });
  // (what the stones call shelter is one: close by its walls the wind and the rain get at you less)
  addShelter((x, z) => { if (aloft() || swift()) return null; const s = sitesNear(x, z, 40).find((q) => WALLS.has(q.kind) && Math.hypot(q.x - x, q.z - z) < (q.flat || 4) + 2); return s ? { wind: 0.5, warm: 2 } : null; });
}
