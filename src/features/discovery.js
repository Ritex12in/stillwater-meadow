// Arriving and finding (docs/beauty-and-discovery.md step 5):
//  - the name of the country (or the rare valley) you come into, shown large for a few seconds as its air and sound
//    turn (the moods: seasons.js moodsAt; the rare valleys: shape.js rareAt);
//  - "heard of": what the journal has heard tell of and not yet found: the uncommon and rare places and the rare
//    valleys past the next ridge (a direction and how far, never the name: that comes when you arrive), and the
//    fish not yet caught, with where they are said to be;
//  - small finds: feathers, shells, old coins, crystals, flint, fossils, pine cones, obsidian, by the country, lying
//    in hollows and just over the crests, never out in the open; picked up as you walk over them, kept in the journal.
//    Full form: the little thing itself and a glint that catches the eye (High and up, out to 70 m); Low: the thing
//    alone, nearer (40 m).
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { TAU, hash } from '../core/math.js';
import { cellCache, cellOf, wayFrom, bearingOf } from '../core/fold.js';
import { hooks, seasonState } from '../core/state.js';
import { WORLD, heightAt, walkable, lakeT, seaAt, rareAt, rarePlacesNear, sitesNear, tarnDepth, moistAt, dryOf } from '../core/shape.js';
import { glowTex } from '../core/materials.js';
import { store, saveSoon } from '../systems/save.js';
import { onQualityChange } from '../systems/quality.js';
import { player } from '../characters/player.js';
import { toast, onPanel } from '../ui/hud.js';
import { moodsAtSpot } from './seasons.js';
import { SPECIES } from './fishing.js';

// ───────────── the name card ─────────────
export const COUNTRY_NAMES = { meadow: 'Mild meadow', plains: 'Verdant plains', lush: 'Lush woods', heath: 'Golden heath', savanna: 'Acacia savanna', snow: 'Snowy highlands', tundra: 'Aurora tundra', cliffs: 'Windy cliffs', desert: 'Golden desert', swamp: 'Mystic swamp', enchanted: 'Enchanted wood', volcanic: 'Volcanic country', coast: 'Coast and sea', grove: 'Blossom grove' };
const RARE_SUB = { golden: 'A rare place: the sun stays low here', misty: 'A rare place: the mist never lifts here', autumn: 'A rare place: the leaves stay turned here' };
const HOLD = 3, AGAIN = 90; // (seconds in a country before its card shows; seconds before the same card shows again)
const lastShown = {};
let cardEl = null, cardT = 0, here = null, cand = null, candT = 0, shownNow = null, clockS = 0;

function cardDom() {
  if (cardEl) return cardEl;
  cardEl = document.createElement('div'); cardEl.className = 'region-card'; cardEl.setAttribute('aria-live', 'polite');
  cardEl.innerHTML = '<span class="rc-name"></span><span class="rc-sub"></span>';
  document.body.appendChild(cardEl);
  return cardEl;
}
/** The country you are in, once you have been in it for some seconds: a key of COUNTRY_NAMES (or 'rare:…'), or null. */
export const countryNow = () => here;
let heldS = 0;
/** Show no country's name for some seconds (while another card is up: features/arrival.js). */
export const holdCards = (secs) => { heldS = Math.max(heldS, secs); };
/** Show a name card: `name` large, `sub` under it, for about five seconds. */
export function showCard(name, sub = '', rare = false) {
  const el = cardDom();
  el.querySelector('.rc-name').textContent = name;
  el.querySelector('.rc-sub').textContent = sub;
  el.classList.toggle('rare', rare === true); el.classList.toggle('day', rare === 'day'); // (a new day's: features/arrival.js)
  el.classList.add('show');
  cardT = 5; shownNow = { name, sub, rare };
}
/** The country you stand in: the strongest mood when it holds more than half the air (the blossom grove's own air counts). */
function countryHere() {
  const r = rareAt(player.x, player.z);
  if (r.kind && r.k > 0.8) return { id: 'rare:' + r.id, name: r.name, sub: RARE_SUB[r.kind], rare: true };
  if ((seasonState.groveHere || 0) > 0.6) return { id: 'grove', name: COUNTRY_NAMES.grove, sub: seasonState.nameHere || '' };
  const m = seasonState.landHere || {}; // (the land's own, whatever the season)
  let top = null, w = 0.55;
  for (const k in m) if (m[k] > w) { w = m[k]; top = k; }
  if (top === 'plains' && dryOf(moistAt(player.x, player.z)) > 0.5) top = 'savanna'; // (it has the plains' air: features/seasons.js moodsAt)
  return top ? { id: top, name: COUNTRY_NAMES[top] || top, sub: seasonState.nameHere || '' } : null;
}
function updateCard(dt) {
  clockS += dt;
  if (cardT > 0 && (cardT -= dt) <= 0 && cardEl) { cardEl.classList.remove('show'); shownNow = null; }
  if (heldS > 0) { heldS -= dt; return; }
  const c = countryHere();
  if (!c) { cand = null; return; }
  if (here === null) { here = c.id; lastShown[c.id] = clockS; return; } // (the country you wake in: no card)
  if (c.id === here) { cand = null; return; }
  if (!cand || cand.id !== c.id) { cand = c; candT = 0; }
  candT += dt;
  if (candT >= (c.rare ? 0.5 : HOLD)) {
    here = c.id; cand = null;
    if (!(clockS - (lastShown[c.id] ?? -1e9) < AGAIN)) { showCard(c.name, c.sub, !!c.rare); lastShown[c.id] = clockS; }
  }
}

// ───────────── heard of ─────────────
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** "to the north-east" from a spot toward another (as the compass has it: ui/compass.js). */
export const wayTo = (fx, fz, tx, tz) => { const w = wayFrom(fx, fz, tx, tz); return POINTS[Math.round(bearingOf(fx, fz, w.x, w.z) / 45) % 8]; };
const howFar = (d) => (d < 900 ? 'over the next rise' : d < 1800 ? 'past the next ridge' : d < 3000 ? 'a long walk off' : 'far off');
const HEARD_LABEL = { golden: 'a valley where the sun stays low', misty: 'a valley where the mist never lifts', autumn: 'a valley where the leaves stay turned', castle: 'a castle on a hill', circle: 'a ring of standing stones', cairn: 'a cairn on a summit', spring: 'a hot spring in the snow', ship: 'a ship at anchor', icecastle: 'a castle of ice', palace: 'a walled kasbah over an oasis', lavabridge: 'a stone bridge over a river of fire', grotto: 'a grotto of glowing crystals', heart: 'a terrace at the heart of a blossom grove', volcano: 'a fire mountain' };
const HEARD_KINDS = new Set(Object.keys(HEARD_LABEL));
/**
 * What the journal has heard of, from where you stand: up to three places not yet found (the rare valleys within 4 km,
 * the uncommon and rare buildings within 3 km, none so near you would see it), and up to two fish not yet caught.
 */
export function heardOf(x = player.x, z = player.z) {
  const found = new Set((store.found || []).map((f) => f.id)), out = [];
  const places = [];
  for (const r of rarePlacesNear(x, z, 4000)) { const id = 'rare:' + r.id; if (!found.has(id)) places.push({ kind: r.kind, x: r.x, z: r.z }); }
  for (const s of sitesNear(x, z, 3000)) if (HEARD_KINDS.has(s.kind) && !found.has('site:' + s.id)) places.push({ kind: s.kind, x: s.x, z: s.z });
  places.map((p) => Object.assign(p, { d: Math.hypot(p.x - x, p.z - z) })).filter((p) => p.d > 250).sort((a, b) => a.d - b.d).slice(0, 3)
    .forEach((p) => out.push({ what: 'place', kind: p.kind, text: `${HEARD_LABEL[p.kind]}, to the ${wayTo(x, z, p.x, p.z)}, ${howFar(p.d)}` }));
  const caught = store.journal || {}, day = Math.floor(Date.now() / 86400000);
  SPECIES.filter((s) => s.tier >= 2 && !caught[s.id]).sort((a, b) => hash(day, a.id.length * 7 + a.id.charCodeAt(0)) - hash(day, b.id.length * 7 + b.id.charCodeAt(0))).slice(0, 2)
    .forEach((s) => out.push({ what: 'fish', kind: s.id, text: `the ${s.name}: ${s.hint.charAt(0).toLowerCase() + s.hint.slice(1)}` }));
  return out;
}

// ───────────── small finds ─────────────
export const FIND_KINDS = {
  feather: { name: 'a heron feather', many: 'feathers', color: '#e9eef2' },
  shell: { name: 'a spiral shell', many: 'shells', color: '#f2c9b4' },
  coin: { name: 'an old coin', many: 'old coins', color: '#d9b24a', metal: 0.8 },
  crystal: { name: 'a frost crystal', many: 'crystals', color: '#bfe6ff', glow: '#4fb8ff' },
  flint: { name: 'a flint arrowhead', many: 'arrowheads', color: '#8a8378' },
  fossil: { name: 'a fossil', many: 'fossils', color: '#c9b48e' },
  cone: { name: 'a pine cone', many: 'pine cones', color: '#7a5233' },
  obsidian: { name: 'a piece of obsidian', many: 'obsidian', color: '#1d1a22', metal: 0.3 },
};
const FIND_CELL = 90, REACH_FULL = 70, REACH_LOW = 40, CAP = 14, PICK = 1.7;
const findCells = cellCache(90, 3000);
/** The kind of find a country gives (`m` its moods, `r` a 0..1 roll). */
function kindFor(m, r) {
  if (r < 0.1) return 'coin';
  const g = (k) => m[k] || 0, w = [['shell', g('coast') * 3], ['fossil', g('desert') * 1.5 + g('cliffs') * 1.5], ['flint', g('desert') + g('heath') * 1.5 + g('plains')], ['cone', g('snow') * 2 + g('tundra') * 2 + g('lush') * 0.6], ['crystal', g('enchanted') * 3 + g('snow') * 0.6], ['obsidian', g('volcanic') * 3], ['feather', g('meadow') * 2 + g('lush') + g('swamp') * 2 + g('heath') * 0.5 + g('plains')]];
  let sum = 0; for (const [, v] of w) sum += v;
  if (sum <= 0) return 'feather';
  let q = ((r - 0.1) / 0.9) * sum;
  for (const [k, v] of w) { q -= v; if (q <= 0) return k; }
  return 'feather';
}
/**
 * The find in a cell of FIND_CELL metres, or null: about one cell in three has one, at the first of its six tries that
 * lies in a hollow (a metre below the ground 10 m round) or just over a crest (the ground 14 m off on one side rises 1.5 m
 * or more above it: out of sight from that side), on dry walkable ground.
 */
function findOfCell(cx, cz) {
  const known = findCells.get(cx, cz); if (known !== undefined) return known;
  const c = cellOf(cx, cz, FIND_CELL), A = c.a, B = c.b + WORLD.seed % 9973; let f = null;
  if (hash(A * 13 + 5, B * 29 - 3) < 0.34) for (let t = 0; t < 6 && !f; t++) {
    const { x, z } = c.at(0.1 + 0.8 * hash(A * 7 + t * 31, B * 3 - t), 0.1 + 0.8 * hash(A * 5 - t, B * 11 + t * 17));
    if (lakeT(x, z) < 1.3 || seaAt(x, z) > 0.01 || !walkable(x, z) || tarnDepth(x, z) > 0) continue; // (and not under an upland lake)
    const h = heightAt(x, z);
    if (h < 0.6) continue;
    let ring = 0, rise = 0;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + c.ang; ring += heightAt(x + Math.cos(a) * 10, z + Math.sin(a) * 10); rise = Math.max(rise, heightAt(x + Math.cos(a) * 14, z + Math.sin(a) * 14) - h); }
    const hollow = ring / 6 - h > 1.0, crest = rise > 1.5 && rise < 6;
    if (!hollow && !crest) continue;
    f = { id: 'find:' + c.id, kind: kindFor(moodsAtSpot(x, z), hash(A * 17 - 9, B * 23 + 4)), x, z, y: h, turn: hash(A, B * 3 + 2) * TAU + c.yaw, where: hollow ? 'hollow' : 'crest' };
  }
  return findCells.set(cx, cz, f);
}
/** The finds within `r` of a spot (picked up or not), nearest first. */
export function findsNear(x, z, r) {
  const out = [];
  for (let cz = Math.floor((z - r) / FIND_CELL); cz <= Math.floor((z + r) / FIND_CELL); cz++) for (let cx = Math.floor((x - r) / FIND_CELL); cx <= Math.floor((x + r) / FIND_CELL); cx++) {
    const f = findOfCell(cx, cz);
    if (f && (f.x - x) ** 2 + (f.z - z) ** 2 < r * r) out.push(f);
  }
  return out.sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2));
}
const got = () => store.findsGot || (store.findsGot = []);
const tally = () => store.finds || (store.finds = {});

/** Each kind's little model (lying on the ground, about 0.2 to 0.4 m across: drawn twice life size, to be seen over the grass). */
function findGeo(kind) {
  switch (kind) {
    case 'feather': { const s = new THREE.Shape(); s.moveTo(0, -0.2); s.quadraticCurveTo(0.07, 0, 0, 0.22); s.quadraticCurveTo(-0.05, 0, 0, -0.2); return new THREE.ShapeGeometry(s, 4).translate(0, 0.2, 0).rotateX(-0.45).rotateY(0.4); } // (stuck in the ground, leaning: above the grass)
    case 'shell': return new THREE.SphereGeometry(0.11, 9, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.6, 1.25);
    case 'coin': return new THREE.CylinderGeometry(0.065, 0.065, 0.014, 14).translate(0, 0.012, 0).rotateZ(0.12);
    case 'crystal': return new THREE.OctahedronGeometry(0.09, 0).scale(0.7, 1.9, 0.7).rotateZ(0.25).translate(0, 0.12, 0);
    case 'flint': return new THREE.ConeGeometry(0.06, 0.17, 3).scale(1, 1, 0.35).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
    case 'fossil': return new THREE.TorusGeometry(0.075, 0.032, 5, 12, 5.4).rotateX(-Math.PI / 2).translate(0, 0.03, 0);
    case 'cone': return new THREE.DodecahedronGeometry(0.07, 0).scale(1, 1.6, 1).rotateZ(1.3).translate(0, 0.06, 0);
    default: return new THREE.DodecahedronGeometry(0.09, 0).scale(1.2, 0.7, 1).translate(0, 0.05, 0);
  }
}
const glints = [];
let meshes = null, low = false, lastAt = null, shown = [];
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(2, 2, 2), YA = new THREE.Vector3(0, 1, 0);
function buildFinds() {
  meshes = {};
  for (const k in FIND_KINDS) {
    const K = FIND_KINDS[k], mat = new THREE.MeshStandardMaterial({ color: K.color, roughness: K.metal ? 0.35 : 0.7, metalness: K.metal || 0, emissive: K.glow || '#000000', emissiveIntensity: K.glow ? 0.6 : 0, side: k === 'feather' ? THREE.DoubleSide : THREE.FrontSide, flatShading: k !== 'shell' });
    const m = new THREE.InstancedMesh(findGeo(k), mat, CAP);
    m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; scene.add(m);
    meshes[k] = m;
  }
  for (let i = 0; i < CAP; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff6d8', transparent: true, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending }));
    s.visible = false; s.scale.set(1.1, 1.1, 1); scene.add(s); glints.push(s);
  }
}
/** Lay out the finds round you (those not picked up), each kind in its own instanced mesh; glints in the full form. */
function layFinds() {
  const have = new Set(got());
  shown = findsNear(player.x, player.z, low ? REACH_LOW : REACH_FULL).filter((f) => !have.has(f.id)).slice(0, CAP);
  for (const k in meshes) meshes[k].count = 0;
  shown.forEach((f, i) => {
    const m = meshes[f.kind];
    Q.setFromAxisAngle(YA, f.turn); V.set(f.x, f.y, f.z); M4.compose(V, Q, S);
    m.setMatrixAt(m.count++, M4);
    const g = glints[i]; g.visible = !low; g.position.set(f.x, f.y + 0.55, f.z);
  });
  for (let i = shown.length; i < CAP; i++) glints[i].visible = false;
  for (const k in meshes) meshes[k].instanceMatrix.needsUpdate = true;
  lastAt = { x: player.x, z: player.z };
}
function pickUp(f) {
  got().push(f.id);
  const t = tally(); t[f.kind] = (t[f.kind] || 0) + 1;
  saveSoon();
  const K = FIND_KINDS[f.kind];
  toast(`Found ${K.name}${t[f.kind] > 1 ? ` (${t[f.kind]} ${K.many} now)` : ''}. It is in your journal (J).`, 3);
  layFinds();
}
function updateFinds(dt, t) {
  if (!meshes) return;
  if (!lastAt || Math.hypot(player.x - lastAt.x, player.z - lastAt.z) > 12) layFinds();
  for (let i = 0; i < shown.length; i++) {
    const f = shown[i], d = Math.hypot(f.x - player.x, f.z - player.z);
    if (d < PICK) { pickUp(f); return; }
    if (!low) glints[i].material.opacity = (0.45 + 0.45 * Math.max(0, Math.sin(t * 2.2 + f.turn * 3))) * Math.min(1, (d - 1) / 6); // (a slow twinkle, fading as you come up to it)
  }
}

// ───────────── the journal's sections ─────────────
function fillJournal() {
  const heard = document.getElementById('heardList'), finds = document.getElementById('findList');
  if (heard) {
    const list = heardOf();
    heard.replaceChildren(...(list.length ? list.map((h) => { const li = document.createElement('li'); li.className = 'heard ' + h.what; li.textContent = `Heard of ${h.text}.`; return li; }) : [Object.assign(document.createElement('li'), { textContent: 'Nothing heard of nearby.' })]));
  }
  if (finds) {
    const t = tally(), kinds = Object.keys(FIND_KINDS).filter((k) => t[k]);
    finds.replaceChildren(...(kinds.length ? kinds.map((k) => { const li = document.createElement('li'); li.className = 'got'; const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = FIND_KINDS[k].many.charAt(0).toUpperCase() + FIND_KINDS[k].many.slice(1); const st = document.createElement('span'); st.className = 'st'; st.textContent = String(t[k]); li.append(nm, st); return li; }) : [Object.assign(document.createElement('li'), { textContent: 'Nothing yet: look in the hollows and just over the crests.' })]));
  }
}

export function initDiscovery() {
  buildFinds();
  onQualityChange((o) => { const was = low; low = o.grass < 0.65; if (was !== low) lastAt = null; if (low) glints.forEach((g) => { g.visible = false; }); });
  hooks.frame.push((dt, t) => { updateCard(dt); updateFinds(dt, t); });
  onPanel('journal', (open) => { if (open) fillJournal(); });
}
/** For tests: the card showing (or null), the finds laid round you, what you have found, and the heard-of list. */
export const discoveryView = () => ({ card: shownNow && Object.assign({}, shownNow), here, laid: shown.map((f) => ({ id: f.id, kind: f.kind, x: f.x, z: f.z, where: f.where })), got: got().length, finds: Object.assign({}, tally()), glints: glints.filter((g) => g.visible).length, low });
