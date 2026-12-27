// The biomes' buildings, set down at their sites (core/shape.js: pagodas in blossom groves, a castle
// on a hilltop, ruins in the plains and the desert, huts on stilts in the swamp, windmills on open
// rises). Each kind is built in a few variants (world/buildings.js), and each variant is copied (its
// geometry shared) as often as sites near you need it, up to a few: nothing is built or thrown away
// as you walk once those are made. Far ones are hidden; a castle shows from further than a hut.
// Each standing building blocks the way with a few circles round its footprint.
import { TAU, clamp, smooth, angDiff } from '../core/math.js';
import { scene } from '../core/render.js';
import { sitesNear, VOLCANO, heartLayout, heartSeat, groundAt, coldAt, snowOf, lakeT, trailDist } from '../core/shape.js';
import { hooks, obstacles, tide } from '../core/state.js';
import { cur } from '../systems/time.js';
import * as THREE from 'three';
import { lookoutTower, lavaBridge, heartPlace, waystone, pagoda, stiltHut, stoneCircle, cairn, hotSpring, crystalGrotto, volcanoTop, buildingMats } from './buildings.js';
import { shipSteps } from './ships.js';
import { waterRim } from '../machines/wake.js';
import { siteBuilding, gridded, FAR_AT } from './ruins.js';
import { castleSteps, millSteps, kasbahSteps, NEAR_AT } from './castles.js';
import { observatorySteps } from './observatory.js';
import { quality, onQualityChange } from '../systems/quality.js';
import { seats } from '../core/state.js';
import { glowTex, WIND_DIR } from '../core/materials.js';
import { softPuffs } from './puffs.js';
import { wx } from '../systems/weather.js';
import { windAt } from '../systems/weatherfield.js';
import { biomesAt } from '../core/biome.js';
import { air } from './aloft.js';
import { onRebase, onRefold } from '../core/fold.js';
import { treadGrass } from './grassfield.js';

/** Per kind: how far off it shows, how many can stand at once, its variants, and its footprint (blockers: [x, z, r] round its middle).
 * `unique(s)`: a model made for each site at once; `steps(s, low)`: one made for each site a little at a time over frames
 * (a generator, as world/ruins.js buildingSteps; it stands once made); `far`: how many times further off than others it keeps its near form. */
const KINDS = {
  pagoda: { view: 520, pool: 3, make: [0, 1, 2].map((v) => () => pagoda(v)) },
  castle: { view: 1100, pool: 2, steps: (s, low) => castleSteps(s.variant, { ground: siteGround(s), turn: s.turn, low, ice: false, spots: heartSpots(s, false) }) }, // (the meadow's heart: the castle and the windmills and the ruined arch round it, made for its site: step 8)
  ruin: { view: 420, pool: 4, steps: (s, low) => siteBuilding(s, biomesAt(s.x, s.z, s.y).desert > 0.5, siteGround(s), low) }, // (world/ruins.js: a building laid stone by stone and ruined by rule, made for its own site over frames, docs/ruins.md; sandstone in the desert)
  // (the ruins before them, kept a line away, with world/ruins.js ruinFor: ruin: { view: 420, pool: 4, unique: (s) => ruinFor(s.variant, biomesAt(s.x, s.z, s.y).desert > 0.5, { ground: siteGround(s) }) })
  hut: { view: 380, pool: 4, make: [0, 1, 2].map((v) => () => stiltHut(v)) },
  windmill: { view: 700, pool: 2, steps: (s, low) => millSteps(s.variant, { ground: siteGround(s), low, turn: s.turn }) }, // (a stone tower mill made for its site: world/castles.js)
  circle: { view: 600, pool: 2, make: [0, 1, 2].map((v) => () => stoneCircle(v)) },
  cairn: { view: 700, pool: 3, make: [0, 1].map((v) => () => cairn(v)) },
  tower: { view: 900, pool: 2, steps: towerSteps }, // (made for its own site: snow on its roof in the cold; its Low form on Low)
  observatory: { view: 1750, pool: 1, steps: observatorySteps }, // (the story's: seen from home)
  spring: { view: 360, pool: 3, make: [0, 1].map((v) => () => hotSpring(v)) },
  icecastle: { view: 1100, pool: 1, steps: (s, low) => castleSteps(s.variant, { ground: siteGround(s), turn: s.turn, low, ice: true, spots: heartSpots(s, true) }) }, // (the snow's heart: the fortress and the cottages below it)
  palace: { view: 1200, pool: 1, steps: (s, low) => kasbahSteps(s.variant, { ground: siteGround(s), low }) }, // (the desert's heart: a kasbah over its oasis, world/castles.js)
  lavabridge: { view: 900, pool: 1, steps: (s, low) => groundSteps(lavaBridge, s, low) }, // (the volcanic country's heart: the bridge over the river of fire)
  grotto: { view: 500, pool: 2, make: [0, 1].map((v) => () => crystalGrotto(v)) },
  volcano: { view: 2600, pool: 1, make: [() => volcanoTop()] },
  beachhut: { view: 380, pool: 3, make: [0, 1, 2].map((v) => () => stiltHut(v + 3)) },
  ship: { view: 1400, pool: 2, far: 2.2, steps: function* (s, low) { const ship = yield* shipSteps(s.variant, low); ship.rim = waterRim(ship.group, [ship.line], 2); return ship; } }, // (world/ships.js; tall, and nothing before it but water)
  waystone: { view: 520, pool: 2, make: [0, 1, 2].map((v) => () => waystone(v)) },
  heart: { view: 1300, pool: 1, make: [0, 1, 2, 3].map((v) => () => heartPlace(v)) }, // (four kinds: their own pagodas and old cherry)
};
/** A lookout tower, made for its site (one step: it is small), its Low form on Low. */
function* towerSteps(s, low) { yield; return lookoutTower(s.variant % 3, low, snowOf(coldAt(s.x, s.z, s.y)) > 0.4); }
/** The ground's height at a spot in a site's own turned frame, less the site's (for things set round a heart). */
const groundOf = (s) => { const cs = Math.cos(s.turn), sn = Math.sin(s.turn); return (lx, lz) => groundAt(s.x + lx * cs + lz * sn, s.z - lx * sn + lz * cs) - s.y; };
/** A heart that sets its own things on the ground (the palace, the lava bridge), made for its site. */
function* groundSteps(make, s, low) { yield; return make(s.variant % 3, low, groundOf(s)); }
/**
 * The spots round a castle for what stands about it (step 8): on gentle dry ground 40 to 62 m out, not far above or below
 * the castle. A meadow castle: two windmills on spots a quarter turn apart or more, a ruined arch on a third; a snow
 * fortress: three cottages together on one side. Each in the castle's own turned frame, facing it.
 */
function heartSpots(s, ice) {
  const cs = Math.cos(s.turn), sn = Math.sin(s.turn), out = [];
  for (let i = 0; i < 16; i++) for (const d of [42, 50, 58]) {
    const a = (i / 16) * TAU + (s.variant % 7) * 0.13, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, h = groundAt(x, z);
    if (lakeT(x, z) < 4 || h < 1.5 || Math.abs(h - s.y) > 14 || trailDist(x, z) < 10) continue; // (above the sea, clear of lakes and off the trails)
    const slope = Math.abs(groundAt(x + 3, z) - groundAt(x - 3, z)) + Math.abs(groundAt(x, z + 3) - groundAt(x, z - 3));
    if (slope > 2.2) continue;
    const dx = x - s.x, dz = z - s.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
    out.push({ a, d, slope, x: lx, z: lz, y: h - s.y - slope * 0.25, turn: Math.atan2(-lx, -lz) }); // (sunk a little on a slope, so no edge stands clear)
  }
  out.sort((p, q) => p.slope - q.slope);
  const far = (p, q, k) => Math.abs(Math.atan2(Math.sin(p.a - q.a), Math.cos(p.a - q.a))) > k;
  if (ice) {
    const first = out[0]; if (!first) return [];
    const near = out.filter((p) => p !== first && Math.hypot(p.x - first.x, p.z - first.z) > 8 && Math.hypot(p.x - first.x, p.z - first.z) < 18);
    const second = near[0], third = near.find((p) => p !== second && second && Math.hypot(p.x - second.x, p.z - second.z) > 8);
    return [first, second, third].filter(Boolean);
  }
  const mills = [];
  for (const p of out) if (p.d >= 50 && mills.every((q) => far(p, q, Math.PI / 2))) { mills.push(Object.assign(p, { mill: true })); if (mills.length === 2) break; }
  const arch = out.find((p) => !p.mill && p.d <= 50 && mills.every((q) => far(p, q, 0.6)));
  if (arch) arch.arch = true;
  return [...mills, arch].filter(Boolean);
}
/** The names the places are found by (world/landmarks.js placeName). */
const KIND_NAMES = { observatory: 'Observatory', heart: 'Blossom terrace', beachhut: 'Beach hut', ship: 'Ship', pagoda: 'Pagoda', castle: 'Castle', ruin: 'Ruins', hut: 'Stilt hut', windmill: 'Windmill', circle: 'Stone circle', cairn: 'Summit cairn', tower: 'Lookout', palace: 'Oasis kasbah', lavabridge: 'Ember bridge', spring: 'Hot spring', icecastle: 'Ice castle', grotto: 'Crystal grotto', volcano: 'Volcano', waystone: 'Survey stone' };
const NAME_A = ['Old', 'Grey', 'Silver', 'High', 'Quiet', 'Misty', 'Golden', 'Hollow', 'Wind', 'Star', 'Moss', 'Dawn', 'Ember', 'Frost', 'Willow', 'Raven'];
const WAY_B = ['fell', 'wick', 'holt', 'combe', 'dale', 'stow', 'rise', 'ford', 'haven', 'moor', 'garth', 'mere'];
/** A place's name, by rule from its site: "the Misty Stone circle"; a survey stone has a name of its own ("Ravenmoor survey stone"). */
export const placeName = (s) => s.name ? s.name : s.kind === 'waystone' ? `${NAME_A[s.variant % NAME_A.length]}${WAY_B[Math.floor(s.variant / NAME_A.length) % WAY_B.length]} survey stone` : `${NAME_A[s.variant % NAME_A.length]} ${KIND_NAMES[s.kind] ? KIND_NAMES[s.kind].toLowerCase() : s.kind}`.replace(/^./, (c) => c.toUpperCase());
/** Blockers round a building (local coordinates): a ring at its radius, and its middle. */
function footprint(kind, made) {
  if (made.blocks) return made.blocks; // (a model that says where it stands: the ruins)
  const r = made.radius, out = [[0, 0, Math.min(r * 0.6, 4)]];
  if (kind === 'volcano') return [];
  if (kind === 'castle' || kind === 'icecastle') { const S = r - 3; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; out.push([Math.cos(a) * S, Math.sin(a) * S, 2]); } out.push([0, -2, 6]); return out; }
  if (kind === 'hut') return [[0, 0, 2.5]];
  if (kind === 'waystone') return [[0, 0, 0.85]];
  if (kind === 'heart') return [[0, -11, 5.4], [made.small, 5, 4.4], [0, 0, 1.7], [0, 0, 3.2], [0, 0, 3.4], [0, 0, 3.2], [0, 0, 4.6], [0, 0, 2.9]]; // (its two pagodas, the great cherry's trunk, and the two lesser pagodas)
  const n = kind === 'pagoda' ? 8 : 6;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; out.push([Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.35]); }
  return out;
}

const STEAM = 14;
const made = {}; // kind -> variant -> { proto, copies: [{ group, site, blocks }] }
function copyFor(kind, v) {
  const K = KINDS[kind], byV = made[kind] || (made[kind] = []);
  const slot = byV[v] || (byV[v] = { proto: K.make[v](), copies: [] });
  let c = slot.copies.find((q) => !q.site);
  if (!c && slot.copies.length < K.pool) {
    const group = slot.copies.length ? slot.proto.group.clone() : slot.proto.group;
    for (const q of [...group.children]) if (slot.copies.length && q.userData.mine) group.remove(q); // (the first one's own steam and light)
    const sails = slot.proto.sails ? (slot.copies.length ? group.children[group.children.length - 1] : slot.proto.sails) : null;
    c = { group, sails, site: null, blocks: footprint(kind, slot.proto).map(([x, z, r]) => ({ lx: x, lz: z, r0: r, o: { x: 4e5, z: 4e5, r } })),
     
      seats: (slot.proto.seats || []).map((q) => ({ q, o: { name: kind === 'spring' ? 'spring' : 'bench', x: 4e5, z: 4e5, baseY: 0, top: q.top, rot: 0, standOff: 1.1, warm: !!q.warm } })), steam: null };
    if (slot.proto.steam) {
      // steam rising from the water, smoke from a crater: soft puffs that climb, spread, lean with the wind and fade
      const smoke = slot.proto.steam.r > 20;
      c.steam = softPuffs(STEAM, { color: smoke ? '#5d5753' : '#f4f7fa', opacity: smoke ? 0.62 : 0.44 }); group.add(c.steam.mesh); c.steamR = slot.proto.steam.r; c.steamAt = 0;
    }
    group.visible = false;
    group.userData.pooledLandmark = true;
    scene.add(group);
    slot.copies.push(c);
  }
  return c;
}
function place(c, s, kind) {
  if (kind === 'ship') s = Object.assign({}, s, { turn: headUp(s) }); c.site = s;
  c.group.position.set(s.x, s.y - 0.05 + (kind === 'volcano' ? VOLCANO.height - VOLCANO.deep : 0), s.z);
  c.group.rotation.y = s.turn;
  c.group.visible = true;
  const cs = Math.cos(s.turn), sn = Math.sin(s.turn);
  if (kind === 'heart') { // (its pagodas at the lip of this heart, either side of its fall)
    const L = heartLayout(s);
    [L.big, L.small, ...L.more].forEach((p, i) => { const dx = p.x - s.x, dz = p.z - s.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, ch = c.group.children[i < 2 ? i : i < 4 ? i + 3 : i + 4], b = c.blocks[i < 2 ? i : i + 1]; ch.position.x = lx; ch.position.z = lz; b.lx = lx; b.lz = lz; ch.visible = L.show[i]; b.o.r = L.show[i] ? b.r0 : 0; ch.position.y = i === 3 ? groundAt(p.x, p.z) - s.y : 0; }); // (a heart has its own number of pagodas: those it has not stand hidden and block nothing) // (the last stands on the crag, down on the shelf)
    // (and its great cherry at the seat of the view, down on the shelf by the stream's end)
    const q = heartSeat(s).cherry, dx = q.x - s.x, dz = q.z - s.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, tree = c.group.children[3];
    const V0 = heartSeat(s), ddx = -0.9 * s.side * V0.uz - 0.45 * V0.ux, ddz = 0.9 * s.side * V0.ux - 0.45 * V0.uz; // (its two long boughs, the tree's own -x, reach over the stream and a little toward the cliff)
    tree.position.set(lx, groundAt(q.x, q.z) - s.y, lz); tree.rotation.y = Math.atan2(ddz, -ddx) - s.turn; c.blocks[2].lx = lx; c.blocks[2].lz = lz;
    const Q = heartSeat(s), px = s.side * Q.uz, pz = -s.side * Q.ux; // (its bushes: before the seat and to the path's side of it, [metres toward the cliff, metres across])
    { const wx = Q.end.x - Q.ux * 15 - px * 8.5, wz = Q.end.z - Q.uz * 15 - pz * 8.5, ex = wx - s.x, ez = wz - s.z; c.group.children[7].position.set(ex * cs - ez * sn, groundAt(wx, wz) - s.y - 0.05, ex * sn + ez * cs); } // (the great lantern, on the far bank)
    [[3.6, 5.2], [7, 7.6], [11, 3.4], [2.4, 7.6], [15, 7.2]].forEach(([a, b], i) => { const wx = Q.seat.x - Q.ux * a + px * b, wz = Q.seat.z - Q.uz * a + pz * b, ex = wx - s.x, ez = wz - s.z; c.group.children[4].children[i].position.set(ex * cs - ez * sn, groundAt(wx, wz) - s.y - 0.05, ex * sn + ez * cs); });
  }
  setAbout(c);
  if (kind === 'waystone') lightStone(c); else if (kind === 'spring') clearPools();
}
/** The ship at anchor whose basket (world/ships.js) hangs within `r` metres of a spot, on the side toward it: `{ id, x, z (of the basket), d }`, or null. */
export function shipBy(x, z, r) {
  let best = null; for (const vs of made.ship || []) if (vs && vs.proto.basket) for (const c of vs.copies) if (c.site) {
    const s = c.site, dx = x - s.x, dz = z - s.z; if (Math.hypot(dx, dz) > r + 20) continue;
    const cs = Math.cos(s.turn), sn = Math.sin(s.turn), [out, bz] = vs.proto.basket, bx = dx * cs - dz * sn < 0 ? -out : out, wx = s.x + bx * cs + bz * sn, wz = s.z - bx * sn + bz * cs, d = Math.hypot(wx - x, wz - z);
    if (d < r && (!best || d < best.d)) best = { id: s.id, x: wx, z: wz, d };
  } return best;
}
/** A ship at anchor lies with her bow to the wind: so from afar she shows where it blows from. */
const headUp = (s) => { const W = windAt(s.x, s.z); return Math.atan2(-W.x, -W.z); };
/** No grass in the hot springs' water: a tuft of dry grass stood in the middle of each. */
function clearPools() {
  const list = []; for (const vs of made.spring || []) if (vs) for (const c of vs.copies) if (c.site) { if (!c.bare || c.bare.x !== c.site.x || c.bare.z !== c.site.z) c.bare = { x: c.site.x, z: c.site.z, r: c.steamR + 1.1 }; list.push(c.bare); }
  treadGrass(list, 'springs');
}
/** What of a standing building is in your way, and its seats: where it stands. */
function setAbout(c) {
  const s = c.site, cs = Math.cos(s.turn), sn = Math.sin(s.turn);
  for (const b of c.blocks) { b.o.x = s.x + b.lx * cs + b.lz * sn; b.o.z = s.z - b.lx * sn + b.lz * cs; if (!obstacles.includes(b.o)) obstacles.push(b.o); }
  for (const st of c.seats) { st.o.x = s.x + st.q.x * cs + st.q.z * sn; st.o.z = s.z - st.q.x * sn + st.q.z * cs; st.o.baseY = s.y; st.o.rot = s.turn + st.q.rot; if (!seats.includes(st.o)) seats.push(st.o); }
}
/** Has the survey stone at a site been read? (features/survey.js says.) */
let stoneRead = () => false;
export const setStonesRead = (fn) => { stoneRead = fn; for (const vs of made.waystone || []) if (vs) for (const c of vs.copies) if (c.site) lightStone(c); };
function lightStone(c) {
  const on = c.group.getObjectByName('wayOn'), lit = stoneRead(c.site.id);
  if (on) on.visible = lit;
  if (!c.glow) c.glow = c.group.getObjectByName('wayGlow');
  if (!c.glow) { c.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#8fe6ff', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); c.glow.name = 'wayGlow'; c.glow.userData.mine = true; c.glow.position.y = 2.2; c.glow.scale.setScalar(5); c.group.add(c.glow); }
  c.glow.visible = lit;
}
function release(c) {
  c.site = null;
  c.group.visible = false;
  for (const b of c.blocks) { const i = obstacles.indexOf(b.o); if (i >= 0) obstacles.splice(i, 1); }
  for (const st of c.seats) { const i = seats.indexOf(st.o); if (i >= 0) seats.splice(i, 1); }
}
/** For tests: how many blockers and seats the standing buildings have put down. */
export const landmarkBlocks = () => Object.values(made).flat().filter(Boolean).flatMap((v) => v.copies).filter((c) => c.site).reduce((a, c) => a + c.blocks.length, 0);
export const landmarkSeats = () => Object.values(made).flat().filter(Boolean).flatMap((v) => v.copies).filter((c) => c.site).reduce((a, c) => a + c.seats.length, 0);
/** For tests: each building made over frames that stands, and which of its forms shows (never both, nor neither). */
export const landmarkForms = () => Object.entries(made).filter(([kind]) => KINDS[kind].steps).flatMap(([kind, vs]) => vs.filter(Boolean).flatMap((v) => v.copies.filter((c) => c.site).map((c) => {
  const L = c.group.userData.lods;
  if (L) { const f = L.filter((e) => e.form === 'far'), n = L.filter((e) => e.form !== 'far'), fv = f.some((e) => e.obj.visible), nv = n.some((e) => e.obj.visible); return { kind, id: c.site.id, far: fv, near: nv, mixed: fv === nv, stones: L.some((e) => e.form === 'near' && e.obj.visible), type: v.proto.plan && v.proto.plan.type, low: !!v.proto.low, blocks: c.blocks.length, x: c.site.x, z: c.site.z }; }
  const far = c.group.userData.far, near = c.group.children.filter((ch) => ch !== far);
  return { kind, id: c.site.id, far: !!far && far.visible, near: near.some((ch) => ch.visible), mixed: near.some((ch) => ch.visible) !== near.every((ch) => ch.visible), type: v.proto.plan && v.proto.plan.type, low: !!v.proto.low, blocks: c.blocks.length, x: c.site.x, z: c.site.z };
})));
/** For tests: the buildings standing just now. */
export const landmarksView = () => Object.entries(made).flatMap(([kind, vs]) => vs.filter(Boolean).flatMap((v) => v.copies.filter((c) => c.site).map((c) => ({ kind, id: c.site.id, name: placeName(c.site), x: c.site.x, z: c.site.z }))));

/** The ground under a point of a site's model (its own coordinates, as place() turns it), from the model's foot: worked out at every metre once (it is
 * drawn from points 1.2 metres apart) and read between. A castle asks for it under every corner of every stone: up to a seventh of a second in one step. */
const siteGround = (s) => { const cs = Math.cos(s.turn), sn = Math.sin(s.turn), y0 = s.y - 0.05; return gridded((lx, lz) => groundAt(s.x + lx * cs + lz * sn, s.z - lx * sn + lz * cs) - y0, 1); };
/**
 * Models made over frames (docs/ruins.md step 6): each a generator that stops after each small piece of the work. Every
 * frame runs them for up to BUDGET ms, the first in the queue first; a slice is never cut short, so the longest slice is
 * what a frame can lose. A job whose site is left behind before it is done is dropped.
 */
const jobs = [], BUDGET = 4;
/** For tests and tools: how the slices went (the longest one, in ms, and how many). */
export const buildStats = { longest: 0, slices: 0, ms: 0, made: 0 };
/** Queue a job: `it` a generator, `done(result)` called with what it returns; `key` names it (to drop it). */
export function buildInFrames(it, done, key = null) { jobs.push({ it, done, key }); }
function runJobs(budget) {
  const end = performance.now() + budget;
  while (jobs.length) {
    const j = jobs[0], t0 = performance.now(), r = j.it.next(), dt = performance.now() - t0;
    buildStats.slices++; buildStats.ms += dt; if (dt > buildStats.longest) buildStats.longest = dt;
    if (r.done) { jobs.shift(); buildStats.made++; j.done(r.value); }
    if (performance.now() >= end) break;
  }
}
/** Run one job to its end now (and hand over what it made). */
function finishJob(j) {
  const i = jobs.indexOf(j); if (i < 0) return;
  let r; while (!(r = j.it.next()).done);
  jobs.splice(jobs.indexOf(j), 1); buildStats.made++; j.done(r.value);
}
/** How near (m) a building being made over frames must be to be made at once instead. */
const NEAR_NOW = 80;
function dropJobs(keep) { for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].key && !keep(jobs[i].key)) { jobs[i].it.return(); jobs.splice(i, 1); } }
/** For tests: how many models are still being made (or how many of one site, by its id); and make them all now. */
export const landmarksPending = (id) => (id === undefined ? jobs.length : jobs.filter((j) => j.key && String(j.key.id).startsWith(id + '@')).length);
export function finishLandmarks() { while (jobs.length) runJobs(1e9); }
/** A model made over frames is done: it stands at its site (in the first free slot), its far form beside it, hidden. */
function madeFor(kind, s, model) {
  const byV = made[kind] || (made[kind] = []); let v = 0; while (byV[v]) v++;
  if (model.outline) { model.outline.visible = false; model.group.add(model.outline); model.group.userData.far = model.outline; }
  byV[v] = { proto: model, copies: [] };
  const c = copyFor(kind, v);
  if (c) place(c, s, kind);
}
/** Near, a building made over frames shows itself; from FAR_AT its far form instead, never both. */
function nearOrFar(camera) {
  const at = quality.level === 'low' ? FAR_AT.low : FAR_AT.full, nearAt = quality.level === 'ultra' ? NEAR_AT.ultra : NEAR_AT.high;
  for (const kind in KINDS) if (KINDS[kind].steps) for (const vs of made[kind] || []) if (vs) for (const c of vs.copies) {
    const L = c.group.userData.lods;
    if (c.site && L) { // (world/castles.js: near stone by stone, mid as slabs, far plain; each part measured from where it stands)
      const cs = Math.cos(c.site.turn), sn = Math.sin(c.site.turn);
      for (const e of L) {
        const wx = c.site.x + e.x * cs + e.z * sn, wz = c.site.z - e.x * sn + e.z * cs, d = Math.hypot(camera.position.x - wx, camera.position.z - wz), isFar = d > at, isNear = !isFar && !!e.hasNear && d < nearAt;
        const vis = e.form === 'far' ? isFar : e.form === 'notfar' ? !isFar : e.form === 'near' ? isNear : !isFar && !isNear;
        if (e.obj.visible !== vis) e.obj.visible = vis;
      }
      continue;
    }
    const far = c.group.userData.far; if (!c.site || !far) continue;
    const isFar = Math.hypot(camera.position.x - c.site.x, camera.position.z - c.site.z) > at * (KINDS[kind].far || 1);
    if (far.visible !== isFar) for (const ch of c.group.children) ch.visible = ch === far ? isFar : !isFar;
  }
}
/** Lets go the models of a kind made one per site whose sites are all left behind (their geometry; the materials are shared). */
function forgetUnused(kind) {
  const byV = made[kind] || [];
  byV.forEach((slot, v) => {
    if (!slot || slot.copies.some((c) => c.site)) return;
    for (const c of slot.copies) scene.remove(c.group);
    slot.proto.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    delete byV[v];
  });
}
/** A site as it lies on the plane now: the same place gone round the ball to is another, and one the land worked out afresh is the same (core/fold.js). */
const tag = (s) => s.id + '@' + Math.round(s.x) + ':' + Math.round(s.z);
// The plane laid anew (core/fold.js): what stands goes along with its land, the same models. (Taken down and made again they cost seconds of work.) One still being
// made asks the land by the old numbers: it is dropped, to be asked for again; and one that was to replace a standing one (initLandmarks) is begun afresh.
let again = null;
const standing = () => Object.entries(made).flatMap(([kind, vs]) => vs.filter(Boolean).flatMap((v) => v.copies.filter((c) => c.site).map((c) => ({ kind, c }))));
onRebase((dx, dz) => {
  again = jobs.filter((j) => j.key && j.key.c).map((j) => j.key); dropJobs(() => false);
  for (const { c } of standing()) { c.site = Object.assign({}, c.site, { x: c.site.x + dx, z: c.site.z + dz }); c.group.position.x += dx; c.group.position.z += dz; }
});
onRefold(() => { if (!again) return; for (const { c } of standing()) setAbout(c); clearPools(); for (const { kind, c } of again) if (c.site) remake(kind, c); again = null; }); // (its seats only now: the one you sit on has been moved by whoever keeps you, characters/player.js)
/** Now and then: the buildings near (x, z) stand at their sites; those left behind are put away. */
export function updateLandmarks(x, z) {
  for (const kind in KINDS) {
    const K = KINDS[kind], want = sitesNear(x, z, K.view, kind).slice(0, K.pool);
    const ids = new Set(want.map(tag));
    for (const vs of made[kind] || []) if (vs) for (const c of vs.copies) if (c.site && !ids.has(tag(c.site))) release(c);
    if (K.unique || K.steps) forgetUnused(kind); // (one made for a single site is let go when that site is left behind)
    if (K.steps) dropJobs((key) => key.kind !== kind || ids.has(key.id)); // (and one still being made, dropped)
    for (const s of want) {
      const mine = tag(s), standing = (made[kind] || []).some((vs) => vs && vs.copies.some((c) => c.site && tag(c.site) === mine));
      if (standing) continue;
      if (K.steps) { // (made over the next frames; it stands when done)
        let j = jobs.find((q) => q.key && q.key.kind === kind && q.key.id === mine);
        if (!j) { buildInFrames(K.steps(s, quality.level === 'low'), (m) => madeFor(kind, s, m), { kind, id: mine }); j = jobs[jobs.length - 1]; }
        if (Math.hypot(s.x - x, s.z - z) < NEAR_NOW) finishJob(j); // (arriving beside one, as travelling to a place does: made at once, so it is there and blocks the way)
        continue;
      }
      // (a kind made one for each site, as the ruins are, has its model made here, in the first free slot)
      let v = s.variant % (K.make ? K.make.length : 1);
      if (K.unique) { const byV = made[kind] || (made[kind] = []); v = 0; while (byV[v]) v++; byV[v] = { proto: K.unique(s), copies: [] }; }
      const c = copyFor(kind, v);
      if (c) place(c, s, kind);
    }
  }
}

/** Make a standing building's model again, for the graphics level there is now. It stands as it was until the new one is made. */
function remake(kind, c) {
  const s = c.site;
  buildInFrames(KINDS[kind].steps(s, quality.level === 'low'), (m) => {
    if (c.site !== s) { m.group.traverse((o) => o.geometry && o.geometry.dispose()); if (m.outline) m.outline.geometry.dispose(); return; }
    release(c); forgetUnused(kind); madeFor(kind, s, m);
  }, { kind, id: tag(s), c });
}
export function initLandmarks() {
  let lookIn = 0, lowNow = null;
  const mats = buildingMats();
  // (a building made over frames is made for the graphics level: going to or from Low, those standing are made again,
  // each standing as it was until its new one is made, so none goes missing; Auto may step there by itself)
  onQualityChange(() => {
    const low = quality.level === 'low';
    if (lowNow !== null && low !== lowNow) for (const kind in KINDS) if (KINDS[kind].steps) {
      dropJobs((key) => key.kind !== kind);
      for (const vs of made[kind] || []) if (vs) for (const c of vs.copies) if (c.site) remake(kind, c);
    }
    lowNow = low;
  });
  hooks.frame.push((dt, t, camera) => {
    lookIn -= dt;
    if (lookIn <= 0) { lookIn = 1; if (air.v < 110) updateLandmarks(camera.position.x, camera.position.z); else dropJobs(() => false); } // (at a jet's speed one is behind you before it is built)
    if (jobs.length) runJobs(BUDGET);
    nearOrFar(camera);
    mats.glass.emissiveIntensity = cur.eve * 1.6; // (windows lit at dusk)
    mats.paper.emissiveIntensity = Math.max(0.9, cur.eve * 1.6);
    if (mats.rune) mats.rune.emissiveIntensity = cur.eve * 2.4; // (the stones' runes glow at night)
    for (const vs of made.windmill || []) if (vs) for (const c of vs.copies) if (c.site && c.sails) c.sails.rotation.z += dt * 0.5;
    for (const k of ['castle']) for (const vs of made[k] || []) if (vs && vs.proto.spin) for (const c of vs.copies) if (c.site) for (const sl of vs.proto.spin) sl.rotation.z += dt * 0.5; // (the windmills round a meadow castle)
    for (const vs of made.ship || []) if (vs) for (const c of vs.copies) if (c.site) { // (riding the swell, and swinging round her anchor as the wind turns)
      const g = c.group; g.rotation.order = 'YXZ'; g.rotation.z = Math.sin(t * 0.6 + c.site.x) * 0.026; g.rotation.x = Math.sin(t * 0.47 + c.site.z) * 0.011; g.position.y = tide.up - 0.05 + Math.sin(t * 0.8 + c.site.z) * 0.08;
      if ((c.look = (c.look || 0) - dt) <= 0) { c.look = 1; const by = clamp(angDiff(c.site.turn, headUp(c.site)), -0.03, 0.03); c.swings = Math.abs(by) > 0.004 ? by : 0; if (c.swings) setAbout(c); }
      if (c.swings) g.rotation.y = c.site.turn += c.swings * dt; if (vs.proto.rim) vs.proto.rim(g.userData.far.visible ? null : tide.up);
    }
    for (const k of ['spring', 'volcano', 'lavabridge']) for (const vs of made[k] || []) if (vs) for (const c of vs.copies) if (c.site && c.steam) {
      const big = c.steamR > 20 ? 1 : 0, rise = 3.5 + big * 120, cs = Math.cos(c.site.turn), sn = Math.sin(c.site.turn), blow = rise * (0.12 + wx.wind * 0.75), wx0 = (WIND_DIR[0] * cs - WIND_DIR[1] * sn) * blow, wz0 = (WIND_DIR[0] * sn + WIND_DIR[1] * cs) * blow;
      c.steamAt = (c.steamAt + dt * 0.12) % 1;
      for (let i = 0; i < STEAM; i++) {
        const t = (c.steamAt + i / STEAM) % 1, r = c.steamR * 0.6 * Math.sqrt(t), a = i * 2.39, lean = t ** 1.6;
        c.steam.put(i, Math.cos(a) * r + wx0 * lean, 0.3 + t * rise, Math.sin(a) * r + wz0 * lean, 1.2 + t * (3.5 + big * 60), smooth(0, 0.06, t) * (1 - smooth(0.6, 1, t)));
      }
      c.steam.done();
    }
  });
}
