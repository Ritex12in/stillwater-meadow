// Eating, drinking and cooking (docs/around-the-world.md, step 4). At a fire that burns, E: you sit down by it, and what can
// be made there of what you carry is laid out in a row; choose a dish (1 to 6, or a click) and it is held over the flames
// while the clock runs on. F eats when you are hungry, E at any lake, river or tarn drinks out of your hands. What a meal is
// worth is written in systems/items.js, what it does to you in systems/needs.js; the dishes themselves are in world/dishes.js.
import './meals.css';
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { TAU, damp, lerp, smooth, turnTo, rnd, angDiff } from '../core/math.js';
import { heightAt, walkable, lakeAt, lakeIce, riverNear, riverIce, tarnDepth, tarnsNear, onDock, lakesNear, riversNear, rivers, seaAt } from '../core/shape.js';
import { folds } from '../core/fold.js';
import { hooks } from '../core/state.js';
import { player, hero, sitDown, standUp } from '../characters/player.js';
import { poseExtras } from '../characters/kidpose.js';
import { eatPose, drinkPose, flaskPose, stickPose } from '../characters/needpose.js';
import { activity } from '../systems/activity.js';
import { registerAction, moving, isAsked, holdsUp } from '../systems/actions.js';
import { say } from '../core/env.js';
import { burst } from '../systems/audio.js';
import { needs, wants, eat, drink, play, busy, advance, beat, calm, here, veil, hurry } from '../systems/needs.js';
import { daysGone } from '../systems/clock.js';
import { ride } from '../systems/ride.js';
import { ITEM, have, give, room, pay, canPay, amount, iconOf, countsAs } from '../systems/items.js';
import { wx } from '../systems/weather.js';
import { recipe, recipes, recipeOf } from '../systems/recipes.js';
import { itemKind, count, has, add, take, roomFor, changed } from '../systems/pack.js';
import { comeClose, goBack, viewFrom, inTheWay, closeView } from '../systems/closeup.js';
import { camState, moveInput } from '../systems/input.js';
import { store, saveSoon } from '../systems/save.js';
import { makeBite, makeCooking } from '../world/dishes.js';
import { spawnRipple } from '../world/effects.js';
import { curiosNear } from '../world/curios.js';
import { poolAt, nearestBerries } from '../world/wilds.js';
import { inPool } from '../world/pools.js';
import { packActions } from '../ui/backpack.js';
import { ICONS } from '../ui/icons.js';
import { toast, togglePanel, onPanel } from '../ui/hud.js';
import { atFire, besideFire, burns, hoursLeft, setFire, layOn, fireNear } from './campfire.js';
import { campSpot } from './camp.js';
import { creel, fishValue } from './fishing.js';
import { friend, friendNear, friendPose } from './friend.js';

const svg = (b) => `<svg viewBox="0 0 24 24" aria-hidden="true">${b}</svg>`;
// ── What there is ──────────────────────────────────────────────
/** Drinks a flask holds. */
const SIPS = 3;
/** Drinks that are left in it. */
export const sips = () => (has('flask') ? needs.sips || 0 : 0);
const pour = (n) => { needs.sips = n; changed(); }; // (the bag shows how full it is: it still showed two drinks when one was left)
const FLASK = svg('<path d="M10 3h4v3.2c3 1 5 3.700 5 7.300 0 4.500-3 7.500-7 7.500s-7-3-7-7.500c0-3.600 2-6.300 5-7.300z" fill="#b8704a" stroke="#6e3f28" stroke-width="1.100"/><path d="M5.200 12.500h13.600" stroke="#e6d6b4" stroke-width="1.500"/><rect x="10" y="1.600" width="4" height="2.600" rx="0.800" fill="#8a6a42"/>'), FILLED = [0, 1, 2, 3].map((n) => FLASK.replace('</svg>', `${[8.4, 12, 15.6].map((x, i) => `<circle cx="${x}" cy="16.200" r="1.450" fill="${i < n ? '#a5e2fb' : '#5d3322'}"/>`).join('')}</svg>`));
const SNOW = svg('<path d="M4 10h16l-1.600 8.500a3 3 0 0 1-3 2.500H8.600a3 3 0 0 1-3-2.500z" fill="#4a4a52"/><ellipse cx="12" cy="10" rx="8" ry="2.600" fill="#dff1fa"/><path d="M8 5.500l1.500-2M12 5l0-3M16 5.500l-1.500-2" stroke="#cfe6f2" stroke-width="1.400" stroke-linecap="round"/>');
itemKind('flask', { name: 'Flask', gear: true, icon: () => FILLED[sips()], detail: () => (sips() ? `${sips()} of ${SIPS} drinks in it.` : 'Empty. It fills by itself wherever you drink, and in the rain.') });
countsAs('flask', { name: 'Flask', icon: () => FLASK, have: () => count('flask'), take: () => 0 });
countsAs('snow', { name: 'Melted snow', icon: () => SNOW, have: () => 0, take: () => 0 });
// (a fish of any kind stands in for "1 fish" in what a dish costs: the least of them first, so the big ones are kept)
countsAs('fish', {
  name: 'Fish', icon: () => ICONS.fish('#7d9a8a'), have: () => count('fish'),
  take: (n) => { let got = 0; for (; got < n; got++) { const c = creel(); if (!c.length) break; const f = c.reduce((a, b) => (fishValue(b) < fishValue(a) || (fishValue(b) === fishValue(a) && b.cm < a.cm) ? b : a)); take('fish', f.id, (cms) => cms.indexOf(f.cm)); } return got; },
});
/** Is there snow about you? */
const snowy = () => wx.cover > 0.5;
/** Is there water to cook with: a shore within a short walk, snow about you, or some in your flask? */
const waterToCook = () => snowy() || sips() > 0 || lakesNear(player.x, player.z, 400).some((L) => L.t(player.x, player.z) * L.R0 - L.R0 < 60) || riversNear(player.x, player.z, 60).length > 0;
recipe({ id: 'cooked', name: 'Cooked fish', says: 'Held over the flames on a stick. One fish makes two meals.', sort: 'food', at: 'fire', cost: { fish: 1 }, hours: 0.25, gives: { cooked: 2 } });
recipe({ id: 'bread', name: 'Bread', says: 'Dough wound round a stick, brown on every side.', sort: 'food', at: 'fire', cost: { grain: 1 }, hours: 0.5, gives: { bread: 1 } });
recipe({ id: 'soup', name: 'Soup', says: 'Fish and grain in the pot. It fills you, and warms you through.', sort: 'food', at: 'fire', cost: { fish: 1, grain: 1 }, hours: 0.5, gives: { soup: 2 }, blocked: () => (waterToCook() ? null : 'Soup needs water: cook it near a shore, or bring a full flask') });
recipe({ id: 'ration', name: 'Travel food', says: 'Cakes of grain and berries. They keep for ever: for long ways, and for the rocket.', sort: 'food', at: 'fire', cost: { grain: 1, berries: 4 }, hours: 0.5, gives: { ration: 2 } });
recipe({ id: 'flask', name: 'Flask', says: 'Fired clay with a cork. It holds three drinks, for dry country, and fills by itself wherever you drink.', sort: 'tool', at: 'fire', cost: { clay: 2 }, hours: 1, made: () => add('flask'), hidden: () => has('flask') });
recipe({ id: 'snow', name: 'Melted snow', says: 'A pot of clean snow over the fire: a long drink, and the flask filled.', sort: 'food', at: 'fire', cost: {}, hours: 0.25, made: () => { drinkUp(); return true; }, hidden: () => !snowy() });

/** The order in which food is offered when you are hungry: what keeps longest last. And how many of one are a meal (at most). */
const FIRST = ['soup', 'cooked', 'bread', 'berries', 'ration'], MEAL = { berries: 6 };
/** What F would eat of what you carry; null: nothing. */
export const nextFood = () => FIRST.find((id) => have(id) > 0) || null;
let fresh0 = null; // (what has been looked over: from where, how far out, and what was found; `old`: what was found before, till then)
/** Does the way there lead over the sea? */
const seaBetween = (x, z, q) => { const n = Math.ceil(Math.hypot(q.x - x, q.z - z) / 40); for (let i = 1; i < n; i++) if (seaAt(x + ((q.x - x) * i) / n, z + ((q.z - z) * i) / n) > 0.6) return true; return false; };
/**
 * The nearest fresh water: `{ x, z (on its shore), name, kind: 'lake' | 'river' | 'tarn', far }`; null: none within 1.7 km, or only beyond the sea while you are on foot; undefined: still being looked for, a ring
 * further out each time somebody asks. What was found is kept until you have gone some way: it may be asked as often as one likes.
 */
export function freshWater(x = player.x, z = player.z) {
  const was = fresh0; if (!was || was.folds !== folds || Math.hypot(was.x - x, was.z - z) > (was.q ? Math.max(30, 0.25 * was.far) : 90)) fresh0 = { x, z, folds, r: 0, q: undefined, far: 0, old: was && was.folds === folds ? (was.q === undefined ? was.old : was.q) : null };
  const F = fresh0, give = (q) => q && { ...q, far: Math.hypot(q.x - x, q.z - z) }; if (F.q !== undefined) return give(F.q);
  F.r = F.r ? F.r * 2 : 212.5; const all = [], put = (kind, px, pz) => { const d = Math.hypot(px - F.x, pz - F.z); if (d < F.r) all.push({ x: px, z: pz, name: 'Fresh water', kind, d }); };
  for (const L of lakesNear(F.x, F.z, F.r)) { const D = Math.hypot(L.x - F.x, L.z - F.z) || 1, d = D * (1 - 1 / Math.max(1, L.t(F.x, F.z))); put('lake', F.x + ((L.x - F.x) / D) * d, F.z + ((L.z - F.z) / D) * d); }
  if (F.r < 220) riversNear(F.x, F.z, 120); // (those close by are worked out if they were not yet; of the others only those that are known count)
  for (const v of rivers) { let n = -1, near = F.r; for (let i = 0; i < v.n; i += 3) { const d = Math.hypot(v.x[i] - F.x, v.z[i] - F.z); if (d < near) { near = d; n = i; } } if (n >= 0) put('river', v.x[n], v.z[n]); }
  if (F.r < 430) for (const t of tarnsNear(F.x, F.z, F.r)) put('tarn', t.mid.x, t.mid.z);
  const best = all.sort((a, b) => a.d - b.d).find((q) => (ride.on && ride.wet) || !seaBetween(F.x, F.z, q)); if ((best && best.d < F.r - 40) || F.r >= 1700) { F.q = best || null; F.far = best ? best.d : 0; }
  return F.q === undefined ? give(F.old) || undefined : give(F.q);
}
export const freshBy = () => freshWater();
/** Is it time to show where there is fresh water (the compass, the map)? */
export const thirsty = () => !calm() && needs.water < 0.45;
/** And is it time to show where there is something to eat: hungry, with nothing upon you that can be eaten as it is? */
export const hungry = () => !calm() && needs.food < 0.45 && !nextFood();
/** The nearest ripe berries, `{ name, x, z, far }`; nothing if there are none near, or while they are still being looked for. ("To the south-east, 40 m" was all there was to go by, at night, among dark bushes: 2026-12-27.) */
export const foodNear = (x = player.x, z = player.z) => { const b = nearestBerries(x, z); return b ? { name: 'Berries', x: b.x, z: b.z, far: Math.hypot(b.x - x, b.z - z) } : null; };
/** Does rain come down on you that can be drunk: rain and no snow, above freezing, and no roof over you? */
export const rainOn = () => wx.rain > 0.25 && wx.snow < 0.2 && here.air > 0.5 && !(here.shelter && here.shelter.wind > 0.7) && !(ride.on && (ride.kind.closed || ride.alt > 60));
/** What of yours helps at once against hunger or thirst, in words; or ''. */
export const ownHelp = (k) => (k === 'food' && nextFood() ? say('F eats what you carry.', 'Eat of what you carry.') : k === 'water' && rainOn() ? say('F drinks the rain.', 'Drink the rain.') : k === 'water' && sips() > 0 ? say('F drinks from your flask.', 'Drink from your flask.') : '');
/** F with nothing to eat or drink by it: why, and what would help. */
function nothingBy() {
  const thirsty = needs.water < 0.6, hungry = needs.food < 0.6;
  if (thirsty && (needs.water <= needs.food || !hungry)) return water && water.kind !== 'sea' ? say('There is water before you: E drinks.', 'There is water before you: drink.') : sips() ? 'You are not very thirsty yet: the flask keeps.' : has('flask') ? 'Your flask is empty. It fills by itself wherever you drink.' : 'You are thirsty, and carry nothing to drink. Rivers, lakes and wells are fresh; the sea is salt.';
  if (hungry) return have('fish') > 0 ? 'A raw fish is no meal: cook it at a fire.' : have('grain') ? 'Grain is no meal yet: at a fire you make bread of it.' : 'You are hungry, and carry nothing to eat. Berries grow where the woods end, and there are fish in the water.';
  return needs.warmth < 0.45 ? 'You are cold, not hungry: a fire or your tent will warm you.' : needs.sleep < 0.35 ? 'You are tired, not hungry: sleep will help.' : 'You are neither hungry nor thirsty.';
}
/** Drink as much as you can hold, and fill the flask. */
function drinkUp() { drink(1); if (has('flask')) { if (sips() < SIPS) toast('Your flask is full: three drinks.', 2.8); pour(SIPS); } saveSoon(); }

// ── Eating ─────────────────────────────────────────────────────
const P = { kind: null, amt: 0, up: 0, her: 0, two: false, at: { ahead: 0, down: 0 }, bite: null, hers: null, t: 0 }; // (what your arms are at; two: she drinks with you; at: where, see brink)
const bites = new Map(), handA = new THREE.Vector3(), handB = new THREE.Vector3();
const biteOf = (id, who = '') => { const k = id + who; if (!bites.has(k)) { const g = makeBite(id); g.visible = false; scene.add(g); bites.set(k, g); } return bites.get(k); };
const sound = (o) => burst(player.x, player.z, Object.assign({ range: 14, vol: 0.12 }, o));
const crunch = () => { for (let i = 0; i < 3; i++) setTimeout(() => sound({ type: 'bandpass', freq: 1500 + rnd() * 900, q: 1.4, attack: 0.002, release: 0.045, vol: 0.1 }), i * 95); };
const gulp = () => sound({ type: 'bandpass', freq: 330 + rnd() * 80, q: 7, attack: 0.012, release: 0.11, vol: 0.3 });
/** One after another the food goes up to the mouth and down again: how near it is, for a time of the whole (0..1) and so many bites. */
const chew = (k, n) => { const q = k * n; return smooth(0.15, 0.5, q % 1) * (1 - smooth(0.66, 0.95, q % 1)); };
/** What she says of each food, the first time. */
const LIKES = { soup: 'That goes down to my toes. So warm.', cooked: 'Crisp outside and soft inside. You are getting good at this.', bread: 'Who needs butter?', berries: 'My fingers are all red.', ration: 'It keeps for ever, and tastes of it. Thank you.' };
/** Whoever is on their way takes a bite and goes on: the last of it is swallowed as soon as a step is asked for. (W was held for three seconds, and nothing moved.) */
const onYourWay = (k) => { if (k > 0.25 && !player.riding && moveInput().mag > 0.2) hurry(); };
const said = {};
/** A word from her on such a thing: each line once before any comes again, and none within four minutes of the last. */
function remark(on, lines) {
  const S = said[on] || (said[on] = { at: -999, had: [] }); if (beat.t - S.at < 240) return; let left = lines.filter((l) => l && !S.had.includes(l)); if (!left.length) { S.had = []; left = lines.filter(Boolean); }
  S.at = beat.t; S.had.push(left[0]); friend.say(left[0], 3.4);
}
/** Eat of something you carry: a meal, with your friend if she is by you. Resolves true when it is eaten. */
export async function eatNow(id = nextFood()) {
  if (!id || !have(id)) { toast('You have nothing to eat. Fish, berries and wild grain are out there.'); return false; }
  if (!wants(id)) { toast('You are not hungry.'); return false; }
  const n = id === 'soup' ? 4 : 3, mine = biteOf(id), share = friendNear(7) && !friend.st.dancing && friend.st.sitAmt + friend.st.ground + (friend.st.move < 0.3 ? 1 : 0) > 0.5, hers = share ? biteOf(id, '-hers') : null; let last = -1;
  const done = await play([{
    secs: 0.9 * n + 0.3,
    each: (k, dt) => {
      onYourWay(k); const q = Math.min(n - 1, Math.floor(k * n)); P.kind = 'eat'; P.amt = damp(P.amt, 1, 10, dt); P.up = chew(k, n); P.her = hers ? chew(Math.max(0, k - 0.07), n) : 0; P.bite = mine; P.hers = hers;
      if (P.up > 0.9 && q !== last) { last = q; if (id === 'soup') gulp(); else crunch(); hero.face.flash('happy', 0.5); }
      const left = id === 'soup' || id === 'flask' ? 1 : 1 - 0.24 * Math.max(0, last + (P.up > 0.9 ? 0 : 0.5)); mine.scale.setScalar(left); if (hers) hers.scale.setScalar(left);
    },
    done: () => { for (let i = 0, most = MEAL[id] || 1; i < most && eat(id); i++); P.kind = null; hero.face.flash('happy', 1.6); },
  }], { riding: true });
  if (done && share) { friend.k.face.flash('happy', 2); remark('meal', [LIKES[id], 'Mm! That was good.', 'Thank you. I was getting hungry too.', 'I could walk round the whole planet now.']); }
  return done;
}

// ── Drinking ───────────────────────────────────────────────────
const AROUND = [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2, 3.1];
/** The water you could reach down to from a spot, or with a few steps toward it: `{ x, z, y, kind: 'lake' | 'river' | 'tarn' | 'pool' | 'ice' | 'sea' }`, or null. Fresh water before salt, what is before you before what is behind. */
export function waterNear(x, z, rot = player.rot) {
  let salt = null;
  for (const d of [0.8, 1.4, 2.1, 2.9, 3.6, 4.4]) for (const a of d < 3 ? AROUND : AROUND.slice(0, 5)) { // (further off only what is before you)
    const px = x + Math.sin(rot + a) * d, pz = z + Math.cos(rot + a) * d; if (onDock(px, pz)) continue;
    const r = riverNear(px, pz); if (r && r.d < r.w / 2 - 0.1) return { x: px, z: pz, y: r.lv, kind: riverIce(r.river) > 0.5 ? 'ice' : 'river' };
    const g = heightAt(px, pz); if (tarnDepth(px, pz) > 0.04) return { x: px, z: pz, y: g + tarnDepth(px, pz), kind: 'tarn' }; const pool = poolAt(px, pz); if (pool) return { x: px, z: pz, y: pool.lv, kind: 'pool', pool }; // (dark with peat, and good to drink)
    if (g > -0.02) continue; const L = lakeAt(px, pz);
    if (L.t(px, pz) < 1.02) return { x: px, z: pz, y: 0.05, kind: lakeIce(L) > 0.5 ? 'ice' : 'lake' };
    salt = salt || { x: px, z: pz, y: 0.02, kind: 'sea' };
  }
  return salt;
}
/** A well whose rim you stand at. */
const wellBy = () => { const c = curiosNear(player.x, player.z, 1.1).find((q) => q.kind === 'well'); return c ? { x: c.x, z: c.z, kind: 'well' } : null; };
let water = null, lookIn = 0;
/** Have you never drunk yet? Then every water offers itself, thirsty or not (somebody new stood at the lake with "Drink from the lake" on their list, and nothing said how). */
const newToIt = () => !calm() && !(store.goals && store.goals.done && store.goals.done.drink);
/** Where to kneel for it: just so far from the water's edge that the hands come into it (closer where the bank is steep), on ground that can be stood on. */
function brink(w) {
  const x = player.x, z = player.z, to = Math.atan2(w.x - x, w.z - z), on = (d) => [x + Math.sin(to) * d, z + Math.cos(to) * d], wet = w.pool ? (d) => inPool([w.pool], ...on(d)) : (d) => heightAt(...on(d)) < w.y;
  let a = wet(0) ? -1 : 0, b = Math.hypot(w.x - x, w.z - z); for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (wet(m)) b = m; else a = m; } // (the edge, by halving between a dry spot and the wet one)
  let d = b - lerp(0.42, 0.18, smooth(0.2, 0.8, (heightAt(...on(b - 0.5)) - w.y) / 0.5)); for (let i = 0; i < 6 && !walkable(...on(d)); i++) d -= 0.08;
  const [px, pz] = on(d), some = (v, a, c) => Math.min(c, Math.max(a, v)); return { x: px, z: pz, to, ahead: some(b - d - 0.42, 0, 0.22), down: some(heightAt(px, pz) - w.y - 0.1, -0.06, 0.14) }; // (the last hand's breadth is left to the back and the arms)
}
/** Down on your knees at the water, and drink out of your hands; your friend with you, if she is at your side. */
export async function drinkHere(w = waterNear(player.x, player.z)) {
  if (!w || w.kind === 'sea' || busy()) return false; if (w.kind === 'well' || onDock(player.x, player.z)) return drinkFromPail(w);
  const at = brink(w), to = at.to, N = 2, off = Math.hypot(at.x - player.x, at.z - player.z), two = friend && friend.st.together && friendNear(1.4) && !friend.st.dancing; let was = 0;
  if (two) friend.say('', 0.01); // (whatever she was saying)
  comeClose({ rate: 2, look: (v) => { const h = two ? 0.4 : 0; v.set(player.x + Math.sin(to) * 0.25, player.y + 0.5, player.z + Math.cos(to) * 0.25); if (h) { v.x += (friend.st.x - player.x) * h; v.z += (friend.st.z - player.z) * h; } } }); // (you are low down there: the view follows)
  const steps = off > 0.5 ? [{ secs: off / 3.2 + 0.12, each: (k, dt) => { player.rot = turnTo(player.rot, to, dt * 9); player.slide = { x: at.x, z: at.z, minY: w.y - 0.12, walk: true }; } }] : []; // (down to the edge on your feet)
  return play([...steps, {
    secs: 3.5,
    each: (k, dt) => {
      const down = smooth(0, 0.16, k) * (1 - smooth(0.86, 1, k)), q = Math.min(0.999, Math.max(0, (k - 0.16) / 0.68)) * N, up = smooth(0.35, 0.62, q % 1) * (1 - smooth(0.88, 1, q % 1));
      player.rot = turnTo(player.rot, to, dt * 7); if (k < 0.9) player.slide = { x: at.x, z: at.z, minY: w.y - 0.12 }; if (k > 0.8) goBack();
      P.kind = 'drink'; P.amt = down; P.up = up; P.two = two; P.at = at; P.her = two ? smooth(0.42, 0.68, q % 1) * (1 - smooth(0.92, 1, q % 1)) : 0;
      if (up > 0.02 && was <= 0.02) { spawnRipple(at.x + Math.sin(to) * 0.5, at.z + Math.cos(to) * 0.5, 0.7, w.y + 0.01); sound({ type: 'bandpass', freq: 900, q: 1.2, attack: 0.01, release: 0.18, vol: 0.12 }); }
      if (up > 0.95 && was <= 0.95) gulp();
      was = up;
    },
    done: () => { P.kind = null; const cold = w.kind === 'ice'; drinkUp(); if (cold) needs.warmth = Math.max(0, needs.warmth - 0.04); hero.face.flash('happy', 1.4); },
  }]);
}
/** Out of a pail: you step up to the rim of a well, or to the edge of the jetty (its planks lie too high over the water for your hands). */
function drinkFromPail(w) {
  const to = Math.atan2(w.x - player.x, w.z - player.z), s = Math.sin(to), c = Math.cos(to), b = biteOf('pail'), N = 2; let was = 0, drawn = false, off = Math.hypot(w.x - player.x, w.z - player.z) - 1.26;
  if (w.kind !== 'well') { const last = off + 1.26; off = 0; while (off < last && onDock(player.x + s * (off + 0.28), player.z + c * (off + 0.28))) off += 0.04; }
  const at = { x: player.x + s * off, z: player.z + c * off, minY: -99, walk: true };
  return play([{
    secs: 3.6,
    each: (k, dt) => {
      const q = Math.min(0.999, Math.max(0, (k - 0.2) / 0.7)) * N, up = smooth(0.3, 0.58, q % 1) * (1 - smooth(0.84, 1, q % 1)); player.rot = turnTo(player.rot, to, dt * 7); if (k < 0.16) player.slide = at;
      if (!drawn && k > 0.08) { drawn = true; sound({ type: 'bandpass', freq: 700, q: 1.1, attack: 0.02, release: 0.3, vol: 0.14 }); }
      P.kind = 'eat'; P.hers = null; P.bite = b; P.amt = damp(P.amt, k < 0.1 || k > 0.93 ? 0 : 1, 9, dt); P.up = up; if (up > 0.95 && was <= 0.95) { gulp(); setTimeout(gulp, 340); } was = up;
    },
    done: () => { P.kind = null; drinkUp(); if (w.kind === 'ice') needs.warmth = Math.max(0, needs.warmth - 0.04); hero.face.flash('happy', 1.4); },
  }]);
}
/** Rain, out of your hollowed hands, on your feet or at the helm: half a day's worth, and a drink more in the flask. (On an island without a stream there was nothing to drink in the pouring rain, 2026-12-27.) */
export async function drinkRain() {
  if (busy() || !rainOn()) return false; let was = 0;
  return play([{ secs: 3.2, each: (k, dt) => { onYourWay(k); const up = chew(k, 2); P.kind = 'eat'; P.bite = P.hers = null; P.amt = damp(P.amt, k > 0.93 ? 0 : 1, 9, dt); P.up = up; if (up > 0.95 && was <= 0.95) gulp(); was = up; },
    done: () => { P.kind = null; drink(0.5); if (has('flask') && sips() < SIPS) pour(sips() + 1); saveSoon(); hero.face.flash('happy', 1.4); } }], { riding: true });
}
/** A drink out of the flask. */
export async function drinkFlask() {
  if (!sips() || needs.water > 0.9) return false; const b = biteOf('flask'); let told = false;
  return play([{ secs: 1.9, each: (k, dt) => { onYourWay(k); P.kind = 'flask'; P.amt = damp(P.amt, 1, 9, dt); P.up = smooth(0.12, 0.35, k) * (1 - smooth(0.75, 0.95, k)); P.bite = b; b.scale.setScalar(0.8); if (P.up > 0.95 && !told) { told = true; gulp(); setTimeout(gulp, 330); } }, done: () => { P.kind = null; pour(sips() - 1); drink(0.5); } }], { riding: true });
}

// ── The fireside: what can be cooked ───────────────────────────
const F = { open: false, fire: null, amt: 0, spot: null, now: null, key: '', her: null, lookIn: 0 }; // (now: what is on the fire: { r, n, step, things }; her: which side of it your friend sat on when the view was chosen)
/** Do you sit at a fire, with nothing on it just now? */
export const byTheFire = () => F.open && !F.now;
/** For tests: is the row of dishes open, and what is on the fire. */
export const firesideView = () => ({ open: F.open, dishes: F.open ? menu().map((r) => r.id) : [], cooking: F.now && { id: F.now.r.id, n: F.now.n } });
const el = document.createElement('div'); el.className = 'fireside glass'; el.hidden = true; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'At the fire');
const menu = () => recipes('fire').filter((r) => !r.hidden());
/** Why a dish cannot be cooked now, or null. (There must be room for all that is on the fire already, and for one more of it.) */
function whyNot(r) {
  if (!canPay(r.cost)) return 'You have not got all that takes'; const w = r.blocked(), n = F.now && F.now.r === r ? F.now.n + 1 : 1; if (w) return w;
  for (const id in r.gives || {}) if (room(id) < r.gives[id] * n) return 'Your backpack is full'; return r.id === 'flask' && !roomFor('flask') ? 'Your backpack is full' : null;
}
const hoursText = (h) => (h < 0.75 ? 'less than an hour' : `${Math.round(h)} ${Math.round(h) === 1 ? 'hour' : 'hours'}`);
function render() {
  const f = F.fire, list = menu(), wood = have('wood'), key = JSON.stringify([list.map((r) => [r.id, whyNot(r), Object.keys(r.cost).map(have)]), Math.round(hoursLeft(f)), wood, F.now && [F.now.r.id, F.now.n]]); if (key === F.key) return; F.key = key;
  el.innerHTML = `<p class="f-head"><b>At the fire</b><span>burns ${hoursText(hoursLeft(f))} more</span></p><div class="f-row">${list.map((r, i) => {
    const why = whyNot(r), on = F.now && F.now.r === r, cost = Object.entries(r.cost).map(([id, n]) => `<span class="${have(id) >= n || on ? '' : 'lacks'}">${amount(n, id)}</span>`).join(', ') || 'the snow about you', out = r.gives ? Object.values(r.gives)[0] : 1;
    return `<button type="button" class="f-dish${why && !on ? ' off' : ''}${on ? ' on' : ''}" data-id="${r.id}" title="${r.says}">${i < 6 ? `<kbd>${i + 1}</kbd>` : ''}<i>${iconOf(r.gives ? Object.keys(r.gives)[0] : r.id)}</i><b>${r.name}</b><small>${cost}</small>${on ? `<em>${F.now.n * out}</em>` : out > 1 ? `<em class="out">${out}</em>` : ''}</button>`;
  }).join('')}</div><p class="f-foot"><button type="button" class="btn" data-do="wood"${wood && hoursLeft(f) < 14.5 ? '' : ' disabled'}><kbd>R</kbd> Lay on wood${wood ? ` (${wood})` : ''}</button><button type="button" class="btn" data-do="out"><kbd>X</kbd> Put it out</button></p>`;
}
el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !F.open) return; if (b.dataset.id) cook(recipeOf(b.dataset.id)); else DO[b.dataset.do](); b.blur(); });
const DO = {
  wood: () => { if (layOn(F.fire)) { burst(F.fire.x, F.fire.z, { range: 25, vol: 0.25, type: 'lowpass', freq: 700, attack: 0.004, release: 0.16 }); render(); } },
  out: () => { const f = F.fire; leaveFire(); setFire(f, 0); toast(f.logs === 2 ? 'You put out the campfire.' : 'You put out the fire.'); },
};
/** Which side of a fire your friend sits on, or will as soon as you do (radians from it), or null. */
function herSide(f) {
  const s = friend && friend.st; if (!s || Math.hypot(s.x - f.x, s.z - f.z) > 30) return null; const log = s.seat && Math.hypot(s.seat.x - f.x, s.seat.z - f.z) < 4 ? s.seat : (f.seats.find((l) => l.seat !== player.seat) || {}).seat;
  return log ? Math.atan2(log.x - f.x, log.z - f.z) : s.fireA !== null ? s.fireA : null;
}
/** Go and look on from across the fire: into both your faces if that can be, not over her shoulder, not from inside the tent or behind a tree, and no further round than it must be. What is looked at stands clear of the row of dishes. */
function lookOn() {
  const f = F.fire, me = F.spot || player.seat || player, mine = Math.atan2(me.x - f.x, me.z - f.z), hers = F.her = herSide(f), you = { x: me.x, y: f.y, z: me.z }, far = 4 * Math.min(2, Math.max(1, (1.25 * window.innerHeight) / window.innerWidth)), tent = campSpot(); let best = null, bs = -1e9; // (further off where the picture is narrow)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU, x = f.x + Math.sin(a) * far, z = f.z + Math.cos(a) * far, ground = Math.max(heightAt(x, z), 0.05), y = Math.max(f.y + 1.45, ground + 0.8), off = Math.abs(angDiff(mine, a)), view = viewFrom(x, y, z, you);
    let s = -Math.abs(off - 2.15) - (off < 1.1 ? 3 : 0) - (f.keepOff && f.keepOff(a) ? 4 : 0) - Math.max(0, y - f.y - 1.9) - inTheWay(x, y, z, f.x, f.y + 0.6, f.z) - Math.abs(angDiff(camState.yaw, view.yaw)) * 0.22 - (tent ? 3 * smooth(4.4, 2.8, Math.hypot(x - tent.x, z - tent.z)) : 0);
    if (hers !== null) { const h = Math.abs(angDiff(hers, a)); s -= h < 1.15 ? (1.15 - h) * 4 : Math.abs(h - 2.15) * 0.5; }
    if (s > bs) { bs = s; best = view; }
  }
  const top = el.getBoundingClientRect().top || window.innerHeight * 0.63, up = 0.5 - (96 + top) / 2 / window.innerHeight; // (between the compass and the row)
  document.body.style.setProperty('--fireside', `${Math.round(window.innerHeight - top + 10)}px`);
  comeClose({ ...best, up, look: (v) => { const u = F.fire, h = friend && Math.hypot(friend.st.x - u.x, friend.st.z - u.z) < 3 ? 0.2 : 0; v.set(u.x + (player.x - u.x) * 0.36, u.y + 0.68, u.z + (player.z - u.z) * 0.36); if (h) { v.x += (friend.st.x - u.x) * h; v.z += (friend.st.z - u.z) * h; } } });
}
/** Sit down by a fire, and see what can be cooked. */
export function sitByFire(f) {
  if (F.open || !burns(f)) return false;
  const log = player.seat || !f.seats ? null : f.seats.map((l) => l.seat).filter((s) => !(friend && friend.st.seat === s && friendNear(6))).sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0]; F.sat = !!log && Math.hypot(log.x - player.x, log.z - player.z) < 4.5 && sitDown(log);
  if (!activity.enter('rest')) { if (F.sat) standUp(); return false; }
  F.open = true; F.fire = f; F.key = ''; F.spot = player.seat ? null : besideFire(f, f.r + 0.98, Math.atan2(player.x - f.x, player.z - f.z));
  if (document.pointerLockElement) document.exitPointerLock(); // (the pointer is free to choose with)
  render(); el.hidden = false; lookOn(); return true;
}
/** Get up from it. */
export function leaveFire() { if (!F.open) return; F.open = false; el.hidden = true; if (F.spot) { F.spot = null; player.slide = null; } if (F.now) drop(); activity.leave('rest'); if (F.sat) { F.sat = false; standUp(); } goBack(); }
const drop = () => { if (F.now && F.now.things) { scene.remove(F.now.things.g); F.now.things.dispose(); } F.now = null; };
/** Put a dish on the fire (again while it is on: another one with it, up to four). */
export async function cook(r) {
  const f = F.fire; if (!F.open || !r) return false;
  if (F.now) {
    if (F.now.r !== r || F.now.n > 3 || r.made || F.now.k > 0.85) return false; const why = whyNot(r); if (why) { toast(why + '.'); return false; }
    pay(r.cost); F.now.n++; F.now.step.secs += 0.6; put(F.now); render(); return true;
  }
  if (busy()) return false; const why = whyNot(r); if (why) { toast(why + '.'); return false; }
  pay(r.cost);
  const now = F.now = { r, n: 1, k: 0, things: null, step: null }; let was = 0, hissIn = 0; put(now); render();
  now.step = {
    secs: 3.8,
    each: (k, dt) => {
      if (k > was) { advance(r.hours * (k - was)); was = k; } now.k = k;
      if (now.things.stick) { P.kind = 'stick'; P.amt = damp(P.amt, 1, 6, dt); }
      if ((hissIn -= dt) < 0) { hissIn = rnd(0.07, 0.22); burst(f.x, f.z, { range: 22, vol: rnd(0.02, 0.07) * (0.4 + k), type: 'highpass', freq: rnd(3200, 6500), q: 0.6, attack: 0.008, release: rnd(0.05, 0.16) }); }
    },
    done: () => {
      const n = now.n; P.kind = null; drop(); if (r.made) r.made(null); else for (const id in r.gives) give(id, r.gives[id] * n);
      fresh = r.gives ? { id: Object.keys(r.gives)[0], till: beat.t + 40 } : null; F.key = ''; if (F.open) render();
      toast(r.id === 'snow' ? 'The snow is water now, and you drink it warm.' : r.id === 'flask' ? 'A flask: it fills wherever you drink.' : `${amount(r.gives[fresh.id] * n, fresh.id)}, in your backpack.`); hero.face.flash('happy', 1.4);
      if (friendNear(6) && ITEM[(fresh || {}).id]) remark('cook', ['That smells wonderful.', 'Is some of that for me?', 'You could do that every evening.']);
    },
  };
  return play([now.step]);
}
let fresh = null; // (what has just come off the fire)
function put(now) { if (now.things) { scene.remove(now.things.g); now.things.dispose(); } const f = F.fire, a = Math.atan2(player.x - f.x, player.z - f.z); now.things = makeCooking(now.r.id === 'ration' ? 'ration' : now.r.id, { n: now.n, toward: a, r: f.r }); now.things.g.position.set(f.x, f.y, f.z); scene.add(now.things.g); }

export function initMeals() {
  holdsUp.by = () => busy() && !F.open && veil.at < 0.01; // (a key pressed with your mouth full is answered when it is empty; not one pressed as you fall asleep)
  document.body.appendChild(el);
  atFire.label = () => 'Cook at the fire'; atFire.run = sitByFire;
  // the numbers choose while the row is open (they are waves and cheers otherwise), so they are caught before anyone else has them
  window.addEventListener('keydown', (e) => {
    if (!F.open || e.repeat || (e.target && e.target.tagName === 'INPUT')) return; const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
    if (n) { const r = menu()[+n[1] - 1]; if (r) cook(r); } else if (e.code === 'KeyR') DO.wood(); else if (e.code === 'KeyX') { if (!F.now) DO.out(); } else if (e.code === 'Escape') { if (!F.now) leaveFire(); } else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  for (const id of ['backpack', 'mapPanel', 'menuPanel', 'journal', 'controls']) onPanel(id, (open) => { if (open) leaveFire(); });
  window.addEventListener('resize', () => { if (F.open) { F.key = ''; render(); lookOn(); } }); // (a telephone that is turned: you were not in the picture then)

  registerAction({ id: 'campfire-leave', key: 'KeyE', keyLabel: 'E', score: () => 2000, available: () => F.open && !F.now, label: () => (player.seat && !F.sat ? 'Done' : 'Get up'), run: leaveFire });
  registerAction({ id: 'campfire-cook', key: 'KeyF', keyLabel: 'F', score: () => 20, available: () => activity.is('sit') && player.seat && player.seat.fire && burns(player.seat.fire), label: () => 'Cook at the fire', run: () => sitByFire(player.seat.fire) });
  const still = () => activity.free || activity.is('sit') || activity.is('ride') || F.open, isFresh = () => !!fresh && fresh.till > beat.t && have(fresh.id) > 0 && wants(fresh.id) && !!fireNear(player.x, player.z, 6);
  registerAction({
    id: 'eat', key: 'KeyF', keyLabel: 'F', score: () => (isFresh() ? 40 : needs.food < 0.3 ? 30 : -60),
    available: () => still() && !busy() && !F.now && (isFresh() || (needs.food < 0.6 && nextFood() && wants(nextFood()))),
    label: () => { const id = isFresh() ? fresh.id : nextFood(); return id === 'soup' ? 'Eat a bowl of soup' : id === 'berries' ? 'Eat some berries' : id === 'cooked' ? 'Eat the cooked fish' : id === 'bread' ? 'Eat some bread' : 'Eat some travel food'; },
    run: () => eatNow(isFresh() ? fresh.id : nextFood()),
  });
  registerAction({ id: 'drink-flask', key: 'KeyF', keyLabel: 'F', score: () => (needs.water < needs.food ? 31 : -61), available: () => still() && !busy() && !F.now && needs.water < 0.5 && sips() > 0 && !(water && water.kind !== 'sea') && !rainOn(), label: () => `Drink from the flask (${sips()})`, run: drinkFlask });
  registerAction({ id: 'drink-rain', key: 'KeyF', keyLabel: 'F', score: () => (needs.water < needs.food ? 32 : -60), available: () => still() && !busy() && !F.open && needs.water < 0.6 && rainOn() && !(water && water.kind !== 'sea'), label: () => 'Drink the rain', run: drinkRain });
  registerAction({ id: 'sated', key: 'KeyF', keyLabel: 'F', score: () => -99, quiet: () => true, available: () => still() && !busy() && !F.open, label: () => '', run: () => toast(nothingBy(), 4) });
  registerAction({ id: 'drink', key: 'KeyE', keyLabel: 'E', score: () => (needs.water < 0.45 || isAsked('drink') ? 5 : water.kind === 'well' ? 0 : -4), available: () => activity.free && !busy() && !!water && water.kind !== 'sea', label: () => (needs.water > 0.9 && has('flask') && sips() < SIPS ? 'Fill the flask' : water.kind === 'well' ? 'Drink from the well' : water.kind === 'ice' ? 'Break the ice and drink' : 'Drink'), run: () => drinkHere(water) });
  registerAction({ id: 'drink-salt', key: 'KeyE', keyLabel: 'E', score: () => -90, disabled: () => true, available: () => activity.free && needs.water < 0.4 && !!water && water.kind === 'sea', label: () => 'The sea is salt: look for a river or a lake', run: () => {} });
  packActions((it) => {
    if (it.type === 'item' && ITEM[it.key] && ITEM[it.key].food) return [{ label: it.key === 'berries' ? 'Eat some' : 'Eat', primary: true, disabled: !wants(it.key), run: () => { togglePanel('backpack', false); eatNow(it.key); } }];
    if (it.type === 'flask') return [{ label: 'Drink', primary: true, disabled: !sips() || needs.water > 0.9, run: () => { togglePanel('backpack', false); drinkFlask(); } }];
    if (it.type === 'fish') return [{ label: 'Cook it at a fire', disabled: true, run: () => {} }];
    return [];
  });

  /** A bite, between two hands. */
  const inHands = (k, bite, one) => { k.hands[0].getWorldPosition(handA); k.hands[1].getWorldPosition(handB); if (one) handA.copy(handB); bite.position.addVectors(handA, handB).multiplyScalar(0.5); bite.position.y += 0.035; bite.rotation.y = k.root.rotation.y; };
  hooks.pose.push((dt) => {
    const want = F.open && !player.seat ? 1 : 0; F.amt = damp(F.amt, want, 5, dt); player.downAmt = F.amt; if (F.amt > 0.001) poseExtras(hero, { ground: F.amt });
    if (!P.kind) P.amt = damp(P.amt, 0, 8, dt); if (P.amt < 0.002) return;
    const kind = P.kind || P.was; P.was = kind; P.t += dt;
    if (kind === 'eat') eatPose(hero, P.amt, P.up); else if (kind === 'drink') drinkPose(hero, P.amt, P.up, P.at.ahead, P.at.down); else if (kind === 'flask') flaskPose(hero, P.amt, P.up); else if (kind === 'stick') stickPose(hero, P.amt, P.t);
  });
  friendPose.push((k) => { if (P.kind === 'eat' && P.hers) eatPose(k, P.amt, P.her); else if (P.two && P.was === 'drink') drinkPose(k, P.amt, P.her, P.at.ahead, P.at.down); });
  const over = new THREE.Vector3(), hand = new THREE.Vector3(); let day = null, drops = 0, told = false; // (the flask in the rain: what day it was a moment ago, how much of the next drink is in it, and has it been said)
  hooks.frame.push((dt) => {
    // the bites follow the hands
    for (const g of bites.values()) g.visible = false;
    if (P.kind === 'eat' || P.kind === 'flask') { if (P.bite) { P.bite.visible = true; inHands(hero, P.bite, P.kind === 'flask'); } if (P.kind === 'eat' && P.hers) { P.hers.visible = true; inHands(friend.k, P.hers); } }
    if ((lookIn -= dt) <= 0) {
      lookIn = 0.25; const now = daysGone(), h = day === null ? 0 : Math.min(0.5, Math.max(0, (now - day) * 24)); day = now; if (wx.rain < 0.1) told = false;
      if (h > 0 && has('flask') && sips() < SIPS && rainOn() && (drops += h * 4 * wx.rain) >= 1) { drops = 0; pour(sips() + 1); if (!told) { told = true; toast('Your flask stands open in the rain: it fills by itself.', 4); } }
      water = activity.free && player.move < 0.5 && (needs.water < 0.75 || isAsked('drink') || newToIt() || (has('flask') && sips() < SIPS)) ? wellBy() || waterNear(player.x, player.z) : activity.free && player.move < 0.5 ? wellBy() : null; }
    if (!F.open) return;
    const f = F.fire; if (!burns(f) || !activity.within('rest') || (moving() && !F.now) || Math.hypot(player.x - f.x, player.z - f.z) > 8) { leaveFire(); return; } // (or something has carried you off)
    if ((F.lookIn -= dt) <= 0) { F.lookIn = 1; const h = herSide(f); if (h !== null && (F.her === null || Math.abs(angDiff(h, F.her)) > 0.4) && !closeView().mine) lookOn(); } // (she has sat down somewhere else than it seemed)
    if (F.spot) { player.slide = { x: F.spot.x, z: F.spot.z, minY: -99 }; player.rot = turnTo(player.rot, Math.atan2(f.x - player.x, f.z - player.z), dt * 5); }
    if (F.now) { const a = Math.atan2(player.x - f.x, player.z - f.z); hero.hands[1].getWorldPosition(hand); over.set(f.x + Math.sin(a) * 0.1, f.y + 0.62 * (f.r / 0.72) ** 0.5, f.z + Math.cos(a) * 0.1); F.now.things.update(dt, F.now.k, hand, over); }
    render();
  });
}
