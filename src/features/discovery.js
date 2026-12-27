// Arriving and finding (docs/beauty-and-discovery.md step 5):
//  - the name of the country (or the rare valley) you come into, shown large for a few seconds as its air and sound
//    turn (the moods: seasons.js moodsAt; the rare valleys: shape.js rareAt);
//  - which countries and which lands of this world you have seen, for the travel log (ui/travellog.js);
//  - "heard of": where the nearest country lies that is rich in what the journey still wants (features/goals.js).
import { wayFrom, bearingOf, spotOf, placeAt } from '../core/fold.js';
import { hooks, seasonState } from '../core/state.js';
import { kindOf } from '../core/goods.js';
import { likeAt } from '../core/lodes.js';
import { rareAt, moistAt, dryOf, seaAt, continentAt, domeSite, highGround, heightAt } from '../core/shape.js';
import { store, saveSoon } from '../systems/save.js';
import { ITEM } from '../systems/items.js';
import { taken } from '../systems/taken.js';
import { player } from '../characters/player.js';
import { onPanel, togglePanel } from '../ui/hud.js';
import { FAR, landOf, landSpot, ledTo, showLand, showGoal, everHad, goalDone, goalNow, wayText } from './goals.js';

// ───────────── the name card ─────────────
export const COUNTRY_NAMES = { meadow: 'Mild meadow', plains: 'Verdant plains', lush: 'Lush woods', heath: 'Golden heath', savanna: 'Acacia savanna', snow: 'Snowy highlands', tundra: 'Aurora tundra', heights: 'Bare heights', cliffs: 'Windy cliffs', desert: 'Golden desert', swamp: 'Mystic swamp', enchanted: 'Enchanted wood', volcanic: 'Volcanic country', coast: 'Coast and sea', grove: 'Blossom grove' };
const RARE_SUB = { golden: 'A rare place: the sun stays low here', misty: 'A rare place: the mist never lifts here', autumn: 'A rare place: the leaves stay turned here' };
const HOLD = 5, AGAIN = 90, QUIET = 40; // (seconds in a country before its card shows; seconds before the same card shows again; and before any other does: on foot along an edge three names came up within four hundred metres)
const lastShown = {};
let cardEl = null, cardT = 0, lastCard = -1e9, here = null, cand = null, candT = 0, shownNow = null, clockS = 0;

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
/** Is this the ice of a pole, as the map has it? (The card said "Snowy highlands" where the map had sent you to "Polar ice".) */
const polarIce = () => { const c = likeAt(player.x, player.z, true); return !!c && kindOf(c) === 'Polar ice'; };
/** How steep the land about a spot is on the whole. */
const steepAbout = (x, z) => Math.hypot(heightAt(x + 10, z) - heightAt(x - 10, z), heightAt(x, z + 10) - heightAt(x, z - 10)) / 20;
/** The country you stand in: the strongest mood when it holds more than half the air (the blossom grove's own air counts). */
function countryHere() {
  const r = rareAt(player.x, player.z);
  if (r.kind && r.k > 0.8) return { id: 'rare:' + r.id, name: r.name, sub: RARE_SUB[r.kind], rare: true };
  if ((seasonState.groveHere || 0) > 0.6 && seaAt(player.x, player.z) < 0.2) return { id: 'grove', name: COUNTRY_NAMES.grove, sub: seasonState.nameHere || '' };
  const m = seasonState.landHere || {}; // (the land's own, whatever the season)
  const wet = seaAt(player.x, player.z) > 0.02; let top = null, w = 0.55;
  for (const k in m) if (m[k] > w) { w = m[k]; top = k; }
  if (wet && top !== 'coast') return null; // (in a seaplane by the shore, with nothing but the sea before one, it was "Mystic swamp")
  if (top === 'swamp' && steepAbout(player.x, player.z) > 0.2) return null; // (a swamp lies flat: on a dry slope over the sea nobody believed it)
  if (top === 'plains' && dryOf(moistAt(player.x, player.z)) > 0.5) top = 'savanna'; // (it has the plains' air: features/seasons.js moodsAt)
  if (top === 'tundra' && highGround(heightAt(player.x, player.z)) > 0.3) top = 'heights'; // (cold because it is high, at any latitude: a mountain's bare shoulder at 21 N was "Aurora tundra")
  if ((top === 'snow' || top === 'tundra') && polarIce()) return { id: top, name: 'Polar ice', sub: seasonState.nameHere || '' };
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
  if (candT >= (c.rare ? 0.5 : HOLD) && (c.rare || clockS - lastCard > QUIET)) {
    here = c.id; cand = null;
    if (!(clockS - (lastShown[c.id] ?? -1e9) < AGAIN)) { showCard(c.name, c.sub, !!c.rare); lastShown[c.id] = lastCard = clockS; }
  }
}

// ───────────── heard of ─────────────
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** "to the north-east" from a spot toward another (as the compass has it: ui/compass.js). */
export const wayTo = (fx, fz, tx, tz) => { const w = wayFrom(fx, fz, tx, tz); return POINTS[Math.round(bearingOf(fx, fz, w.x, w.z) / 45) % 8]; };
/** What has been seen of this world: `lands`, the names of its lands; `countries`, keys of COUNTRY_NAMES; in the order you came to them. */
export const seenHere = () => store.seen || (store.seen = { lands: [], countries: [] });
let lookIn = 0;
function noteSeen(dt) {
  if ((lookIn -= dt) > 0) return; lookIn = 1; const S = seenHere(), put = (list, v) => { if (v && !list.includes(v)) { list.push(v); saveSoon(); } };
  if (here && COUNTRY_NAMES[here]) put(S.countries, here);
  // (on dry ground you are on a land, also on an isle, where the sea is never far)
  if (seaAt(player.x, player.z) < 0.05 || (!player.riding && player.mode !== 'glide' && heightAt(player.x, player.z) > 0.25)) { const c = continentAt(player.x, player.z), n = c && c.name, first = n && S.lands.length > 0 && !S.lands.includes(n); if (first && heldS > 0) return; put(S.lands, n); if (first) { showCard(n, 'A land you have not been in', true); lastCard = clockS; } }
}
/** What the land gives that the first days ask for, and where it is from; what the rocket wants is in goals.js (FAR). */
const NEAR = { iron: 'from old rock', coal: 'from the lowlands', flax: 'from grassland' };
/**
 * What the travel log has heard of, from where you stand: the old dome, as long as nobody has looked through its telescope; and for each thing the journey wants
 * and you have never held, where to go for it: the same place the goals and the compass have (goals.js landSpot), and as long as the land about you is being looked over, or from another spot than
 * yours, the nearest country rich in it. What the goal at hand asks for first, then the nearest; five at most.
 */
export function heardOf(x = player.x, z = player.z) {
  const out = [], now = (goalNow() || {}).id || '', dome = domeSite();
  if (dome && !goalDone('scope')) out.push({ what: 'place', kind: 'dome', first: /^(dome|scope)$/.test(now), far: wayFrom(x, z, dome.x, dome.z).far, name: 'An old dome on a hill', from: 'somebody watched the stars there', x: dome.x, z: dome.z });
  for (const [key, from] of [...Object.entries(NEAR), ...Object.entries(FAR)]) {
    if (!ITEM[key] || everHad(key)) continue; let at = x === player.x && z === player.z ? landSpot(key) : null;
    if (!at) { const L = landOf(key, x, z); if (!L) continue; at = spotOf(placeAt(L.lat, L.lon)); }
    out.push({ what: 'land', kind: key, first: now === key || now === 'land-' + key, far: wayFrom(x, z, at.x, at.z).far, name: ITEM[key].name, from: at.vein && taken.known.some((k) => k.id === at.vein) ? 'you have seen where it lies' : from, x: at.x, z: at.z });
  }
  return out.sort((a, b) => b.first - a.first || a.far - b.far).slice(0, 5).map((h) => ({ what: h.what, kind: h.kind, name: h.name, from: h.from, way: wayText(h), led: ledTo(h.what === 'land' ? h.kind : 'dome') || (h.what === 'place' && ledTo('scope')), text: `${h.name}, ${h.from}. ${wayText(h)}` }));
}
let told = '', fillIn = 0;
/** The rows of the log. Each is a button that puts its place on the compass, and the log goes; looked over again while the log lies open (the land about you is still being looked through when you open it). */
function fillLog(open) {
  const box = document.getElementById('heardList'); if (!box) return; const list = heardOf(), key = JSON.stringify(list); if (!open && key === told) return; told = key; const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  box.replaceChildren(...(list.length ? list.map((h) => {
    const li = el('li', `got ${h.what}`, ''), b = el('button', '', ''), nm = el('span', 'nm', h.name), st = el('span', 'st', h.way); b.type = 'button'; nm.append(el('span', 'for', h.from)); st.append(el('span', 'way', h.led ? 'Shown on the compass' : 'Show me the way')); b.append(nm, st); b.disabled = h.led;
    b.addEventListener('click', () => { if (h.what === 'land' ? showLand(h.kind) : showGoal(goalDone('dome') ? 'scope' : 'dome')) togglePanel('journal', false); else fillLog(); }); li.append(b); return li;
  }) : [el('li', '', 'You have held all that the journey asks for.')]));
}

export function initDiscovery() {
  const log = document.getElementById('journal');
  hooks.frame.push((dt) => { updateCard(dt); noteSeen(dt); if (log && !log.hidden && (fillIn -= dt) <= 0) { fillIn = 0.7; fillLog(); } });
  onPanel('journal', (open) => { if (open) fillLog(true); });
}
/** For tests: the card showing (or null), and what has been seen of this world. */
export const discoveryView = () => ({ card: shownNow && Object.assign({}, shownNow), here, seen: JSON.parse(JSON.stringify(seenHere())) });
