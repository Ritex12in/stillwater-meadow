// The travel log (J): the journey first. The way you have come, which lands and countries you have seen, and the machines you
// have made are written here; the rest of its page is filled in by whoever knows of it: what you have heard of
// (features/discovery.js), voyages round the world (around.js), places and the album (places.js), what the land gives
// (gather.js), pets (pets.js), and last the fish you caught (fishing.js, which has the key).
import { dayNow, daysLeft } from '../systems/clock.js';
import { noRock } from '../systems/doom.js';
import { recipeOf } from '../systems/recipes.js';
import { store } from '../systems/save.js';
import { roundTold } from '../features/around.js';
import { COUNTRY_NAMES, seenHere } from '../features/discovery.js';
import { onPanel } from './hud.js';

const $ = (id) => document.getElementById(id), el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const row = ([is, what]) => { const d = document.createElement('div'); d.append(el('dt', '', what), el('dd', '', is)); return d; };

function fill() {
  const km = ((store.rocket || {}).way || 0) / 1000, S = seenHere(), left = daysLeft(), round = roundTold();
  $('journalSummary').textContent = `Day ${dayNow()}`;
  $('logWay').replaceChildren(...[
    [`${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en')} km`, 'gone so far'],
    noRock() ? [`${dayNow() - 1}`, 'days gone'] : left <= 1 ? ['The last', 'day before the asteroid'] : [`${left} days`, 'left before the asteroid'],
    [round || 'Not yet', 'round the world'],
  ].map(row));
  $('logSeen').replaceChildren(...[['Lands', S.lands], ['Countries', S.countries.map((k) => COUNTRY_NAMES[k])]].flatMap(([k, list]) => [el('dt', '', k), el('dd', '', list.join(', ') || 'None yet')]));
  const made = [...new Set((store.machines || []).map((m) => (recipeOf(m.kind) || {}).name).filter(Boolean))];
  $('logMade').replaceChildren(...(made.length ? made.map((n) => el('li', '', n)) : [el('li', 'none', 'None yet. The first is a bicycle, made at a workbench.')]));
}
export function initTravelLog() { onPanel('journal', (open) => { if (open) fill(); }); }
