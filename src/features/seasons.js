// The seasons, place by place. The year turns with the days (systems/clock.js yearNow: the 80 days are one year), and
// its time is the same everywhere; what it does depends on where you are (core/year.js): a cold upland is white while the
// valley below is in autumn colour, the south has its winter when the north has its summer, and warm country has a rainy
// season and a dry one instead. This module keeps the year moving, reads how the season is where you stand (for the things that
// are only near you: the colour of the grass, falling leaves, insects, what you wear) and recolours each tree by its own
// place, on a day of its own.
//
// A season can be held for a look or a test (`?season=`, the `season` command, `holdPhase`): a debug tool, not saved. The sun's
// year is held with it, so the days are as long as they are in that season.
import * as THREE from 'three';
import { clamp, damp, smooth, hash, mulberry32 } from '../core/math.js';
import { lot } from '../core/fold.js';
import { query } from '../core/env.js';
import { glowTex, neonU, WIND_DIR } from '../core/materials.js';
import { redOf, bareU } from '../core/bare.js';
import { hooks, seasonState as st, world } from '../core/state.js';
import { rainAt } from '../core/lie.js';
import { coldAt, coldBase, northness, ASPECT, HOME, lakeChill, height, rawHeight, groveAt, biomesAt, yearAt, yearOf, latitudeAt, beltOf, rainNow, seasonName, moistAt, snowCold, snowOf, tundraOf, treeless, hotLand, dryOf, lushOf, cliffsAt, rareAt, seaAt } from '../core/shape.js';
import { seasonPhase, yearOfPhase, seasonValue, isCooling, phaseName, chillNow, snowFrom, iceFrom, flowersOut, leavesAt, seasonMix, SEASON_PHASE, ICE_LAG, seasonU, yearHereU, shadeWayU, seasonHere, phaseHere } from '../core/year.js';
import { shadeWay } from '../core/lie.js';
import { yearNow, daysGone } from '../systems/clock.js';
import { wx } from '../systems/weather.js';
import { cur } from '../systems/time.js';
import { makeFalling } from '../world/particles.js';
import { aloft } from '../world/aloft.js';
import { COVER, updateSnowMap } from '../world/snowmap.js';
import { player } from '../characters/player.js';
import { toast } from '../ui/hud.js';

const ORDER = ['auto', 'spring', 'summer', 'autumn', 'winter'];
// how the grass and the ground are tinted, and how many insects are about, by what the season is doing where you stand
const P = {
  spring: { bugs: 0.6, grass: [0.95, 1.12, 0.9], ground: [1, 1.05, 0.96] },
  summer: { bugs: 1, grass: [1, 1, 1], ground: [1, 1, 1] },
  autumn: { bugs: 0.3, grass: [1.3, 1.05, 0.62], ground: [1.12, 1.0, 0.78] },
  winter: { bugs: 0, grass: [1.16, 0.85, 0.8], ground: [1.1, 0.88, 0.82] }, // (dull and strawy where no snow lies)
};
/** The same where you stand: from one to the next by degrees. */
const here = { bugs: 1, grass: [1, 1, 1], ground: [1, 1, 1] }, mix = { spring: 0, summer: 1, autumn: 0, winter: 0 };
function mixHere() {
  here.bugs = 0; here.grass.fill(0); here.ground.fill(0);
  for (const k in P) { const w = mix[k], p = P[k]; here.bugs += w * p.bugs; for (let i = 0; i < 3; i++) { here.grass[i] += w * p.grass[i]; here.ground[i] += w * p.ground[i]; } }
}

let mode = 'auto', held = null, particleAmt = 0, ready = false, falling = null, fallingKind = '', drought = 0;

// ── The trees ──────────────────────────────────────────────────
// Every round tree has a crown colour for each state of its leaves (`pal`) and the colour of its state today
// (`shown`). A tree takes its colours from a hash of where it stands, so it is the same colour every time you pass; its
// state from its own place, so the high woods turn first, and a little from itself, so that a wood turns over some days, tree
// by tree. One that turns near you does so by degrees: `worn` is what its model wears meanwhile. In winter it stands bare
// (`bare`, `wornBare`: core/bare.js), its last leaves and its twigs in the winter's colour.
const SPRING = { maple: ['#94cf58', '#a4d962', '#82c250'], birch: ['#a0d868', '#aee276', '#90cc5c'], oak: ['#8cc454', '#9acc5a', '#7eb84e'], other: ['#86c25a', '#96cd62', '#7ab84e', '#8ed060'] };
const AUTUMN = { maple: ['#c4422a', '#d9582b', '#b8352c', '#e0722e'], birch: ['#e8c547', '#f0d35a', '#e3b03b'], other: ['#d9822b', '#e3a33b', '#c4542d', '#e8c547', '#b0452a', '#cf6a2c', '#9aa040'] };
const WINTER = ['#7d7264', '#6f665a', '#857a6a'], EVERGREEN = { bamboo: 1, wisteria: 1 }; // (wisteria grows in mild country only)
const pickWith = (roll) => (arr) => new THREE.Color(arr[Math.floor(roll() * arr.length)]);
// (a blossom tree is in blossom from spring to autumn, in its own colour: world/vegetation.js; the others come out in the fresh green of their kind. Three in ten of them were pale pink or white: leaves of that colour are a dusty brown)
const springOf = (it, roll) => (it.type === 'blossom' ? it.color.clone() : pickWith(roll)(SPRING[it.family] || SPRING.other));
// maples blaze red and orange, birches turn gold, the rest a mix
const autumnOf = (it, roll) => (it.type === 'blossom' ? it.color.clone().multiplyScalar(0.9) : pickWith(roll)(AUTUMN[it.family] || AUTUMN.other));
function palOf(it) {
  if (!it.pal) {
    const roll = mulberry32(Math.floor(lot(it.x, it.z, 9, 5, -3) * 4294967296));
    it.pal = { spring: springOf(it, roll), summer: it.color.clone(), autumn: autumnOf(it, roll), winter: pickWith(roll)(WINTER) };
    if (it.keep) it.pal.spring = it.pal.autumn = it.color.clone(); // (a Japanese maple is red and bamboo green whatever the season: world/wilds.js)
    if (EVERGREEN[it.family]) it.pal.winter = it.color.clone();
  }
  return it.pal;
}
/** A tree's chill (its place's cold in the warmest month, and a degree or so of its own), kept on it. */
const chillOf = (it) => (it.chill !== undefined ? it.chill : (it.chill = coldAt(it.x, it.z, it.y !== undefined ? it.y : height(it.x, it.z)) + (lot(it.x, it.z, 9, 17, 29) - 0.5) * 0.1));
/** What a tree's leaves are doing today. (In a rare autumn valley the broadleaf trees keep their leaves turned.) */
function stateOf(it) {
  const l = leavesAt(chillOf(it), st.season, st.cooling, yearOf(it));
  if (l === 'autumn' || l === 'winter') return l;
  if (it.gold === undefined) { const r = rareAt(it.x, it.z); it.gold = r.kind === 'autumn' && r.k > 0.5; }
  return it.gold ? 'autumn' : l;
}
/** Give a tree the colour its leaves have today: as it comes into view, and for its card far off. Has it turned since it was last asked? */
let turnedAt = -99, now = 0;
function tintTree(it) {
  if (!ready || it.type === 'pine') return false; // (pines, the cloud pine with them, keep their green: the owner's report "why is this white" was a pine in a spring tree's pale blossom)
  const l = stateOf(it);
  if (it.shown && it.leaves === l) return false;
  if (it.shown) { if (!(now - it.wornAt < TURN)) { (it.worn || (it.worn = new THREE.Color())).copy(it.shown); it.wornBare = it.bare || 0; } it.wornAt = turnedAt = now; } else it.shown = new THREE.Color();
  it.leaves = l; it.bare = l === 'winter' && !EVERGREEN[it.family] && world.roundTop && world.roundTop.bares ? 1 : 0;
  it.shown.copy(palOf(it)[l]);
  return true;
}
const roundTrees = () => world.roundItems || [];
const TURN = 25; // (seconds a tree near you takes to turn: half an hour of its day)
const paint = new THREE.Color();
/** Give the tree in slot `i` its colour, and with it how bare it is. */
const wear = (t, i, c, bare) => { paint.copy(c).r = redOf(c.r, bare); t.setColorAt(i, paint); };
/** The trees near you that are turning, a little further. */
function turnTrees(dt) {
  const t = world.roundTop; if (!t) return;
  const k = 1 - Math.exp(-dt * 5 / TURN);
  roundTrees().forEach((it, i) => {
    if (!it.worn) return;
    if (now - it.wornAt < TURN) wear(t, i, it.worn.lerp(it.shown, k), it.wornBare += (it.bare - it.wornBare) * k); else { it.worn = null; wear(t, i, it.shown, it.bare); }
  });
  t.commit();
}
/** All the trees near you in the colours of today, at once (a season held for a look, and at the start). */
function dressTrees() {
  const t = world.roundTop;
  roundTrees().forEach((it, i) => { tintTree(it); it.worn = null; if (t && it.shown) wear(t, i, it.shown, it.bare); });
  if (t) t.commit();
  if (world.refreshFarTrees) world.refreshFarTrees();
}
const buttons = () => Array.from(document.querySelectorAll('#season button'));
function syncUi() {
  const word = phaseName(st.phase).toLowerCase();
  buttons().forEach((b) => {
    const v = b.dataset.season;
    b.setAttribute('aria-pressed', String(v === 'auto' ? mode === 'auto' : mode === v));
    b.classList.toggle('current', mode === 'auto' && v === word);
  });
}

// ── The year ───────────────────────────────────────────────────
const STEPS = 1920; // (it moves on by the hour of the game, 50 seconds: what has to be worked out anew for it then has time to be)
/** Move the year on (or hold it at the picked season), and write it where everything reads it. */
function turnYear() {
  const look = held !== null ? held : mode === 'auto' ? null : SEASON_PHASE[mode], p = look !== null ? look : seasonPhase(Math.floor(yearNow() * STEPS) / STEPS);
  st.yearHeld = look === null ? null : yearOfPhase(p);
  if (p === st.phase && st.lagged !== undefined && ready) return;
  st.phase = p;
  st.season = seasonValue(p);
  st.lagged = seasonValue(p - ICE_LAG);
  st.cooling = isCooling(p);
  seasonU.value[0] = st.season;
}

/** How the season is where you stand: snow, flowers, the state of the leaves, winter or not. */
let winterHere = false;
const hereYear = { A: 1, m: 0 };
function readHere(x, z) {
  const up = aloft(), h = (up ? rawHeight : height)(x, z), base = coldBase(x, z), c = coldAt(x, z, up ? h : h + ASPECT * northness(x, z, h, base), base), y = Object.assign(hereYear, yearAt(x, z)), chill = chillNow(c, st.season, y), L = latitudeAt(x, z), year = yearOfPhase(st.phase);
  // the year here: for the grass, and the season's name where you stand (the tropics have a wet and a dry season)
  yearHereU.value[0] = y.A; yearHereU.value[1] = y.m; shadeWay(x, z, shadeWayU.value);
  st.seasonHere = seasonHere(st.season, y);
  st.phaseHere = phaseHere(st.phase, y);
  st.beltHere = beltOf(L);
  st.nameHere = seasonName(x, z, st.phase, year, st.nameHere);
  st.name = phaseName(st.phaseHere);
  // hot country has a wet and a dry season: its grass goes gold some weeks after the rains have stopped, and green some time after they come, in a savanna too
  const lack = rainAt(x, z) - rainNow(x, z, year - 0.04); drought = lack > 0 ? Math.min(0.65, lack * 2) : Math.max(-0.85, lack * 4);
  // (in and out at different chills, so clothes and music do not flicker along a snow line)
  winterHere = winterHere ? chill > 0.42 : chill > 0.5;
  st.winterHere = winterHere;
  st.coverFloor = COVER * snowFrom(snowCold(c, moistAt(x, z)), st.season, y); // (as the ground has it: cold country too dry for snow has none on its trees and stones either)
  st.flowerFrac = flowersOut(c, st.season, st.cooling, y) * (1 - Math.max(0, drought) * 0.97 * (1 - smooth(-0.4, 0.02, c))); // (and its flowers come with the rains: in the depth of the dry season a third are left)
  st.leavesHere = leavesAt(c, st.season, st.cooling, y); if (st.nameHere === 'Winter' && st.leavesHere === 'spring' && st.flowerFrac > 0.3) st.nameHere = 'Early spring'; // (where the winter is mild, it is over before the calendar says so)
  seasonMix(c, st.season, st.cooling, y, mix);
  // a rare place here (step 6): the golden valley holds the sun low (time.js), the misty one its mist (main.js), the autumn one its leaves turned
  const rare = rareAt(x, z);
  st.rareHere = rare.kind; st.rareK = rare.k;
  st.goldenHere = rare.kind === 'golden' ? rare.k : 0; st.mistyHere = rare.kind === 'misty' ? rare.k : 0;
  if (rare.kind === 'autumn') { const k = smooth(0.2, 0.8, rare.k); mix.autumn += (mix.spring + mix.summer) * k; mix.spring *= 1 - k; mix.summer *= 1 - k; if (rare.k > 0.5 && st.leavesHere !== 'winter') st.leavesHere = 'autumn'; }
  mixHere();
  st.autumnHere = mix.autumn;
  const sea = atSea(x, z); here.bugs *= 1 - sea; // (no fireflies and no crickets out there)
  st.groveHere = groveAt(x, z) * (1 - sea);
  st.enchantedHere = biomesAt(x, z, h, base).enchanted * (1 - sea);
  // the moods of the country here (each 0..1, summing to 1 with the grove's own air): main.js airOfPlace. Under the snow of its winter any country has the snow's air: its light, its hush, its white hares
  const land = st.landHere = moodsAt(x, z, h, base, c), white = 0.85 * st.coverFloor / COVER, air = {};
  for (const k in land) air[k] = land[k] * (1 - white); air.snow += white * (1 - st.groveHere); st.moodHere = air;
  // the northern lights, and the southern: a ring round each pole, some nights faint and some strong; on a few nights of the year it comes far down toward the middle of the globe
  // (from one night's strength to the next by degrees, the day through: it is always night somewhere)
  const night = daysGone() + 0.8, n = Math.floor(night), strong = hash(n, 77) + (hash(n + 1, 77) - hash(n, 77)) * smooth(0, 1, night - n), edge = 68 - 16 * strong * strong * strong;
  st.auroraHere = smooth(edge - 9, edge, L * 90) * (1 - smooth(80, 87, L * 90)) * (0.35 + 0.65 * strong);
  // (at the home lake)
  st.homeWinter = chillNow(lakeChill(HOME), st.season, yearOf(HOME)) > 0.47;
}

/** How far out on the open sea a spot is (0..1): there it is the sea's air, not that of the swamp, the desert or the blossom grove that land would have there. */
const atSea = (x, z) => smooth(0.15, 0.6, seaAt(x, z));
/**
 * The moods of the country at a spot (docs/beauty-and-discovery.md step 1), each 0..1: the share of each country's air
 * there, summing with the blossom grove's own air (main.js airOfPlace) to 1. The biomes first (they lie over the climate),
 * then the climate's countries (tundra from the treeline on, dry or not), then the mild meadow takes what is left. `c` is the spot's cold in its warmest month.
 */
export function moodsAt(x, z, h, base, c) {
  const wet = moistAt(x, z), dry = dryOf(wet), hot = hotLand(x, z, c), b = biomesAt(x, z, h, base, wet), sn = snowOf(snowCold(c, wet)), sea = atSea(x, z), g = groveAt(x, z) * (1 - sea), m = {};
  let left = 1 - g;
  const take = (id, v) => { const k = Math.max(0, Math.min(left, v * left)); m[id] = (m[id] || 0) + k; left -= k; };
  take('coast', sea);
  take('volcanic', b.volcanic); take('desert', b.desert * smooth(0.3, 0.1, c)); /* (its rose heat is not the air of a cold one) */ take('swamp', b.swamp); take('enchanted', b.enchanted); take('coast', b.beach);
  take('snow', sn); take('tundra', Math.max(tundraOf(c, sn), 0.7 * treeless(c) * (1 - sn))); /* (so wet land without a tree is not "Lush woods") */ take('cliffs', cliffsAt(x, z));
  take('heath', dry * (1 - hot)); take('lush', lushOf(wet)); take('plains', Math.max(b.plains, dry * hot)); // (a savanna has the wide summer air of the plains, not the moor's mist and low grey lid)
  m.meadow = Math.max(0, left);
  return m;
}

/** The moods at a spot, from the land alone (for tests and tools). */
export function moodsAtSpot(x, z) { const h = height(x, z), base = coldBase(x, z); return moodsAt(x, z, h, base, coldAt(x, z, h + ASPECT * northness(x, z, h, base), base)); }

/** The ways the year can be held: 'auto' (it turns on its own) or a season. */
export const SEASON_MODES = ORDER;
export const seasonMode = () => mode;
/** Hold the year at a season, or let it turn ('auto'): the `season` command (features/commands.js). */
export const setSeasonMode = (m) => { if (ORDER.includes(m)) setMode(m); };
/** Another season straight away: how it is here, and the trees. */
function atOnce(x, z) { turnYear(); readHere(x, z); dressTrees(); hereIn = 0.5; recolourIn = 5; }
function setMode(m) {
  mode = m;
  held = null;
  atOnce(player.x, player.z); // (not kept in the save: a held season is for a look)
  toast(m === 'auto' ? 'The year turns on by itself.' : `${phaseName(st.phase)} is held, for a look${st.phaseHere !== st.phase ? ` (in the north: here it is ${phaseName(st.phaseHere).toLowerCase()})` : ''}.`);
  syncUi();
}

let recolourIn = 0, hereIn = 0, lookIn = 0, cardsOf = NaN;
/** What eases as you walk, at once: the tint of the grass and the ground, the insects, how parched it is. */
function settle() {
  st.bugs = here.bugs;
  world.grassMat.color.setRGB(...here.grass);
  if (world.grassKitMat) world.grassKitMat.color.setRGB(...here.grass);
  world.terrain.material.color.setRGB(...here.ground);
  seasonU.value[1] = drought;
}
export function initSeasons() {
  const q = query.get('season');
  mode = ORDER.includes(q) ? q : 'auto'; // (the save's old choice of season is not read: an old save that held winter does not bring it back)
  turnYear();
  ready = true;
  world.tintTree = tintTree;
  falling = makeFalling({ count: 500, box: [48, 14, 48], speed: [0.5, 1.0], size: 0.16, map: glowTex, sway: 0.8, colors: ['#ffffff'] });

  buttons().forEach((b) => b.addEventListener('click', () => setMode(b.dataset.season)));
  syncUi();

  // as the meadow opens: everything as the season has it here, at once
  readHere(player.x, player.z); updateSnowMap(player.x, player.z);
  st.ice = iceFrom(lakeChill(HOME), st.lagged, yearOf(HOME));
  settle(); dressTrees();

  hooks.frame.push((dt, t, camera) => {
    now = t; const was = st.season; turnYear(); if (Math.abs(st.season - was) > 0.05) atOnce(player.x, player.z); // (days have gone by at a stroke)
    updateSnowMap(player.x, player.z); // (round you, not the camera: after a journey it is still on its way for a second)
    hereIn -= dt;
    if (hereIn <= 0) { hereIn = 0.5; readHere(camera.position.x, camera.position.z); }
    // now and then: has any tree near you turned? (its card is written anew by the hour, with all the others)
    recolourIn -= dt;
    if (recolourIn <= 0) { recolourIn = 5; for (const it of roundTrees()) tintTree(it); }
    if (cardsOf !== st.season) { cardsOf = st.season; if (world.refreshFarTrees) world.refreshFarTrees(); }
    lookIn += dt;
    if (lookIn > 0.25) { if (now - turnedAt < TURN + 1) turnTrees(lookIn); lookIn = 0; bareU.value = roundTrees().some((it) => it.bare || it.worn) ? 1 : 0; } // (four times a second will do for so slow a change: each writes all the colours to the graphics card)
    // the home lake freezes and thaws slowly
    const iceTarget = iceFrom(lakeChill(HOME), st.lagged, yearOf(HOME));
    st.ice = clamp(st.ice + Math.sign(iceTarget - st.ice) * (dt / 25), Math.min(st.ice, iceTarget), Math.max(st.ice, iceTarget));
    st.bugs = damp(st.bugs, here.bugs, 0.5, dt); seasonU.value[1] = damp(seasonU.value[1], drought, 0.5, dt);
    const g = world.grassMat.color, gr = world.terrain.material.color, G = here.grass, E = here.ground;
    g.setRGB(damp(g.r, G[0], 1, dt), damp(g.g, G[1], 1, dt), damp(g.b, G[2], 1, dt));
    if (world.grassKitMat) world.grassKitMat.color.copy(g);
    gr.setRGB(damp(gr.r, E[0], 1, dt), damp(gr.g, E[1], 1, dt), damp(gr.b, E[2], 1, dt));

    // falling leaves where the trees have turned, petals where it is spring
    const kind = mix.autumn > 0.3 ? 'autumn' : mix.spring > 0.3 || (st.groveHere > 0.5 && mix.winter < 0.5) ? 'spring' : '';
    if (kind && kind !== fallingKind && particleAmt < 0.05) {
      fallingKind = kind;
      const pal = kind === 'autumn' ? ['#d9822b', '#e3a33b', '#c4542d', '#e8c547', '#b0452a'] : ['#f7c6d6', '#ffffff', '#f3a8c3', '#fde3ea'];
      const colors = falling.obj.geometry.attributes.color, c = new THREE.Color();
      for (let i = 0; i < colors.count; i++) { c.set(pal[i % pal.length]); colors.setXYZ(i, c.r, c.g, c.b); }
      colors.needsUpdate = true;
    }
    const want = !kind || kind !== fallingKind ? 0 : kind === 'autumn' ? mix.autumn : 0.6 * Math.max(mix.spring, st.groveHere > 0.5 ? 1 : 0);
    particleAmt = damp(particleAmt, want * (1 - wx.rain * 0.7), 0.6, dt);
    const drift = 0.4 + wx.wind * 2;
    falling.update(dt, t, camera.position, particleAmt, 0.75, drift * WIND_DIR[0], drift * WIND_DIR[1]);
    if (falling.obj.visible) falling.u.uOpacity.value = Math.min(1, particleAmt * 1.3) * Math.max(0.35 + 0.65 * Math.max(cur.day, 0.2), fallingKind === 'spring' ? 0.4 + 0.6 * neonU.value : 0); // (petals in the air glow by night with the trees)
  });
  return { resize: (h) => falling.resize(h) };
}

/**
 * You have travelled at once to another place (main.js travelTo): the season is as it is there
 * straight away. What eases as you walk (the grass's tint, the insects) and the snow carried on
 * the trees and rocks would otherwise come with you from a winter into a summer for some minutes.
 */
export function settleSeason(x, z) {
  if (!ready) return;
  readHere(x, z); updateSnowMap(x, z);
  settle();
  wx.cover = st.coverFloor; wx.fresh = 0; // (the snow lying on things: what the season gives here, no more)
  recolourIn = 0; hereIn = 0.5;
}
/** The season by the calendar of the game year, as the north has it ('winter', 'spring', 'summer' or 'autumn'). */
export const seasonNow = () => phaseName(typeof st.phase === 'number' ? st.phase : 0.5).toLowerCase();
/** For tests: hold the year at a phase (0 midwinter .. 0.5 midsummer), or let it run again (null). */
export function holdPhase(p) {
  held = p;
  atOnce(player.x, player.z);
}
