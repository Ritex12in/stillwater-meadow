// Places you have found, and an album of them (docs/beauty-and-discovery.md step 5: one card for each kind of place, the
// latest photo of that kind, in place of the rolling thirty postcards; the kinds not yet found stand as empty frames).
// Each kind has a rarity (common, uncommon, rare), said when it is found and shown in the travel log. The rare valleys
// (shape.js rareAt) are places to find as well. Coming within sight and reach of a named place (a lake, a
// shrine, a building, a stone circle, a cairn, a hot spring, your own camp) finds it: it goes in the
// travel log (per world: it shows the world you are in). A photo taken in photo mode near a place you have found also becomes a postcard of it in
// the album (a small picture, kept with your save, the most recent POSTCARDS of them).
import { HOME, lakesNear, shrineSitesNear, sitesNear, rarePlacesNear, RARE_R, heightAt } from '../core/shape.js';
import { hooks } from '../core/state.js';
import { player } from '../characters/player.js';
import { store, saveSoon } from '../systems/save.js';
import { keep, plain } from '../systems/kept.js';
import { onPhoto } from './photo.js';
import { placeName } from '../world/landmarks.js';
import { toast, toastUp, onPanel } from '../ui/hud.js';
import { phaseName } from '../core/year.js';
import { seasonState } from '../core/state.js';

/** How often each kind of place is met: common within the first hour or so, uncommon by the end of a long walk, rare
 * ones tens of hours apart (by how wide each kind's square is and how often a square holds one: shape.js SITE_KINDS). */
export const RARITY = { lake: 'common', shrine: 'common', ruin: 'common', hut: 'common', beachhut: 'common', windmill: 'common', pagoda: 'common', tower: 'common', observatory: 'rare', camp: 'common', castle: 'uncommon', circle: 'uncommon', cairn: 'uncommon', spring: 'uncommon', ship: 'uncommon', whale: 'rare', whitestag: 'rare', icecastle: 'rare', palace: 'rare', lavabridge: 'rare', grotto: 'rare', heart: 'rare', volcano: 'rare', golden: 'rare', misty: 'rare', autumn: 'rare' };
/** The album's pages: one for each kind of place, in this order. */
const ALBUM = ['lake', 'shrine', 'ruin', 'windmill', 'pagoda', 'tower', 'observatory', 'hut', 'beachhut', 'castle', 'circle', 'cairn', 'spring', 'ship', 'icecastle', 'palace', 'lavabridge', 'grotto', 'heart', 'volcano', 'golden', 'misty', 'autumn', 'whale', 'whitestag'];
export const KIND_LABEL = { observatory: 'Observatory', whale: 'Whale', whitestag: 'White stag', heart: 'Blossom terrace', lake: 'Lake', shrine: 'Shrine', pagoda: 'Pagoda', castle: 'Castle', ruin: 'Ruins', hut: 'Stilt hut', windmill: 'Windmill', circle: 'Stone circle', cairn: 'Summit cairn', tower: 'Lookout', palace: 'Oasis kasbah', lavabridge: 'Ember bridge', golden: 'Golden valley', misty: 'Misty valley', autumn: 'Autumn valley', spring: 'Hot spring', icecastle: 'Ice castle', grotto: 'Crystal grotto', volcano: 'Volcano', beachhut: 'Beach hut', ship: 'Ship', camp: 'Camp' };

/** The places near a spot that can be found: { id, kind, name, x, z, reach }. */
function placesNear(x, z) {
  const out = [];
  for (const L of lakesNear(x, z, 300)) out.push({ id: 'lake:' + L.id, kind: 'lake', name: L.name, x: L.x, z: L.z, reach: L.rmax * 1.6 });
  for (const s of shrineSitesNear(x, z, 120)) out.push({ id: 'shrine:' + s.id, kind: 'shrine', name: s.name, x: s.x, z: s.z, reach: 35 });
  for (const s of sitesNear(x, z, 200)) if (s.kind !== 'waystone') out.push({ id: 'site:' + s.id, kind: s.kind, name: placeName(s), x: s.x, z: s.z, reach: s.kind === 'castle' || s.kind === 'palace' || s.kind === 'lavabridge' ? 60 : 30 }); // (the big hearts found from their edges)
  for (const r of rarePlacesNear(x, z, RARE_R + 200)) out.push({ id: 'rare:' + r.id, kind: r.kind, name: r.name, x: r.x, z: r.z, reach: RARE_R - 120 });
  if (store.camp) out.push({ id: 'camp', kind: 'camp', name: 'Your camp', x: store.camp.x, z: store.camp.z, reach: 25 });
  return out;
}
const found = () => store.found || (store.found = []);
/** A rare creature seen (features/whales.js, features/whitestag.js): the first of its kind in this world goes in the travel log, at the spot you saw it from. */
export function foundCreature(kind, name) {
  if (found().some((f) => f.kind === kind)) return;
  found().push(keep({ id: kind, kind, name, x: player.x, z: player.z, rarity: RARITY[kind] || 'rare', season: seasonState.nameHere || phaseName(seasonState.phaseHere ?? 0.5) }));
  saveSoon(); toast(`A rare sight: ${name.charAt(0).toLowerCase() + name.slice(1)}! It is in your travel log (J).`, 4);
}
/** Does the land between you and what is built there hide it? (A cairn on a summit was found from the bottom of a cleft below it, with nothing to be seen but black rock.) */
function hidden(p, far) {
  if (far < 8 || !/^(site|shrine):/.test(p.id)) return false; const y0 = Math.max(player.y, heightAt(player.x, player.z)) + 1.4, y1 = heightAt(p.x, p.z) + (p.reach > 40 ? 9 : 3);
  for (let k = 1; k < 12; k++) { const t = k / 12; if (heightAt(player.x + (p.x - player.x) * t, player.z + (p.z - player.z) * t) > y0 + (y1 - y0) * t + 0.4) return true; }
  return false;
}
/** For tests: the places found in this world. */
export const foundView = () => found().map(plain);

export function initFoundPlaces() {
  let lookIn = 0, later = null;
  /** (The word on a find waits till the line that stands there has been read, eight seconds at the most: it wiped away the note in a ship's basket.) */
  const tell = (text, secs) => { if (toastUp()) later = { text, secs, t: 8 }; else toast(text, secs); };
  hooks.frame.push((dt) => {
    if (later && ((later.t -= dt) < 0 || !toastUp())) { toast(later.text, later.secs); later = null; }
    lookIn -= dt;
    if (lookIn > 0) return;
    lookIn = 1;
    for (const p of placesNear(player.x, player.z)) {
      const far = Math.hypot(p.x - player.x, p.z - player.z); if (far > p.reach || found().some((f) => f.id === p.id) || hidden(p, far)) continue;
      const rarity = RARITY[p.kind] || 'common';
      found().push(keep({ id: p.id, kind: p.kind, name: p.name, x: p.x, z: p.z, rarity, season: seasonState.nameHere || phaseName(seasonState.phaseHere ?? 0.5) }));
      saveSoon();
      if (p.kind !== 'lake' || p.name !== HOME.name) tell(rarity === 'rare' ? `A rare find: ${p.name}! It is in your travel log (J).` : rarity === 'uncommon' ? `An uncommon find: ${p.name}. It is in your travel log (J).` : `Found: ${p.name}. It is in your travel log (J).`, rarity === 'common' ? 3.5 : 4.5);
    }
  });
  // the album: one card for each kind (the postcards kept before it, folded in: the latest of each kind)
  if (store.postcards && !store.album) { store.album = {}; for (const c of store.postcards) store.album[c.kind] = c; delete store.postcards; saveSoon(); }
  // a photo near a place you have found is its kind's card in the album
  onPhoto((canvas) => {
    let best = null, bd = 150;
    for (const f of found()) { const d = Math.hypot(f.x - player.x, f.z - player.z); if (d < bd) { bd = d; best = f; } }
    if (!best) return;
    const w = 240, h = Math.round(w * canvas.height / canvas.width), c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(canvas, 0, 0, w, h);
    const album = store.album || (store.album = {}), had = !!album[best.kind];
    album[best.kind] = { name: best.name, kind: best.kind, img: c.toDataURL('image/jpeg', 0.72), season: seasonState.nameHere || phaseName(seasonState.phaseHere ?? 0.5), world: store.seedText || String(store.seed || '') };
    saveSoon();
    const its = best.name.replace(/^(An?|The) /, (w) => w.toLowerCase()); toast(had ? `A new card of ${its} for your album's ${KIND_LABEL[best.kind] || best.kind} page.` : `A card of ${its} for your album: a new page (${Object.keys(album).length} of ${ALBUM.length}).`, 3);
  });
  // the travel log's places and postcards
  const placesEl = document.getElementById('placeList'), cardsEl = document.getElementById('postcards');
  if (!placesEl) return;
  onPanel('journal', (open) => {
    if (!open) return;
    const list = found();
    placesEl.replaceChildren(...(list.length ? list.slice().reverse().map((f) => {
      const rarity = f.rarity || RARITY[f.kind] || 'common';
      const li = document.createElement('li'); li.className = 'got ' + rarity;
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = f.name;
      const st = document.createElement('span'); st.className = 'st'; st.textContent = (KIND_LABEL[f.kind] || f.kind) + (rarity === 'common' ? '' : ' · ' + rarity);
      li.append(nm, st);
      return li;
    }) : [Object.assign(document.createElement('li'), { textContent: 'Nothing found yet: lakes, shrines, castles and other places go here as you come to them.' })]));
    const album = store.album || {}, sum = document.getElementById('albumSum');
    if (sum) sum.textContent = `${ALBUM.filter((k) => album[k]).length} of ${ALBUM.length}`;
    cardsEl.replaceChildren(...ALBUM.map((k) => {
      const c = album[k], fig = document.createElement('figure'), cap = document.createElement('figcaption');
      fig.className = (c ? '' : 'empty ') + (RARITY[k] || 'common');
      if (c) { const img = document.createElement('img'); img.src = c.img; img.alt = c.name; fig.append(img); cap.textContent = `${c.name} · ${c.season}`; }
      else { const blank = document.createElement('div'); blank.className = 'blank'; blank.textContent = RARITY[k] === 'rare' ? '★' : '?'; fig.append(blank); cap.textContent = `${KIND_LABEL[k] || k}${RARITY[k] === 'common' ? '' : ' · ' + RARITY[k]}`; }
      fig.append(cap);
      return fig;
    }));
  });
}
