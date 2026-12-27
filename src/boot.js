// Where the page begins. The opening goes on at once (opening/opening.js); a worker makes the planet of this
// world's seed (core/planet.worker.js); then the game itself is loaded, which needs the planet from its first line on
// (core/fold.js). The game tells how far it is through ui/loading.js.
//
// What can be done beside the page is begun here, too (core/beside.js): the figures and the trees at once, the ground where you begin as soon as there is
// a planet. And the models, which need no planet, are fetched while it is made (core/assets.js).
import './style.css'; // (here, before all else, or in a built game it comes after the panels' own style sheets and undoes what they say)
import { worldSeed, worldSeedText, WORLD_GEN, seedOpen, settleSeed, played, lastSpot, store } from './systems/save.js';
import { query } from './core/env.js';
import { setPlanet } from './core/planet.js';
import { planetFor } from './core/seedcheck.js';
import { useOpening } from './ui/loading.js';
import { HANDS, early, helper } from './core/beside.js';
import { askFigures } from './characters/figures.js';

/** The planet of a seed: made in a worker, or here if there can be none. `port`: who else is to be told; `open`: the next seed's will do if this one's lacks something. */
const planetOf = (seed, port, open) => new Promise((done) => {
  const known = played(), here = () => { const planet = planetFor(seed, open, known); if (port) port.postMessage({ planet }); done(planet); };
  try {
    const w = new Worker(new URL('./core/planet.worker.js', import.meta.url), { type: 'module' }); let answered = false;
    w.onmessage = (e) => { answered = true; w.terminate(); if (e.data.planet) done(e.data.planet); else { console.warn('The planet, in its worker:', e.data.failed); done(planetFor(seed, open, known)); } };
    w.onerror = () => { if (!answered) { answered = true; w.terminate(); here(); } };
    w.postMessage({ seed, port, open, known }, port ? [port] : []);
  } catch (e) { here(); }
});

let opening = null;
if (navigator.webdriver && !query.has('opening')) document.getElementById('opening').remove(); // (a test's browser goes straight in)
else { opening = (await import('./opening/opening.js')).startOpening(); useOpening(opening); window.__opening = opening; }
const alone = query.has('landhere') || query.has('settlements'), figures = ['boy', 'puppy', 'piebald', 'golden', 'calico', 'grey', 'black', 'ginger', 'girl']; // (in the order the page builds them: main.js)
if (store.needs && store.needs.clothes) figures.push('boyWinter', 'girlWinter');
let land = null; if (HANDS > 1 && !alone) { askFigures(figures); land = helper(); if (query.get('assets') !== '0' && (early.trees = helper())) early.trees.say({ trees: true }); }
const models = import('./core/assets.js').then((m) => m.loadKit()); models.catch(() => {}); // (main.js waits for them, and sees what went wrong)
const planet = setPlanet(await planetOf(worldSeed, opening ? opening.port : null, seedOpen)); settleSeed(planet.seed);
if (!alone && (land ||= helper())) {
  land.say({ begin: { planet, seed: planet.seed, seedText: worldSeedText, gen: WORLD_GEN, from: lastSpot(), textured: query.get('assets') !== '0' } }); early.land = land;
  if (HANDS < 2) askFigures(figures.reverse()); // (one helper for both: it takes the figures from the other end, and the page those it has not come to)
}
if (opening) opening.planet(planet);
try { await import('./main.js'); } catch (e) { if (opening) opening.failed('This world could not be started: ' + e.message); throw e; }
