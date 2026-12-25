// Where the page begins. The opening goes on at once (opening/opening.js); a worker makes the planet of this
// world's seed (core/planet.worker.js); then the game itself is loaded, which needs the planet from its first line on
// (core/fold.js). The game tells how far it is through ui/loading.js.
import { worldSeed } from './systems/save.js';
import { query } from './core/env.js';
import { setPlanet, makePlanet } from './core/planet.js';
import { useOpening } from './ui/loading.js';

/** The planet of a seed: made in a worker, or here if there can be none. `port`: who else is to be told. */
const planetOf = (seed, port) => new Promise((done) => {
  const here = () => { const planet = makePlanet(seed); if (port) port.postMessage({ planet }); done(planet); };
  try {
    const w = new Worker(new URL('./core/planet.worker.js', import.meta.url), { type: 'module' }); let answered = false;
    w.onmessage = (e) => { answered = true; w.terminate(); if (e.data.planet) done(e.data.planet); else { console.warn('The planet, in its worker:', e.data.failed); done(makePlanet(seed)); } };
    w.onerror = () => { if (!answered) { answered = true; w.terminate(); here(); } };
    w.postMessage({ seed, port }, port ? [port] : []);
  } catch (e) { here(); }
});

let opening = null;
if (navigator.webdriver && !query.has('opening')) document.getElementById('opening').remove(); // (a test's browser goes straight in)
else { opening = (await import('./opening/opening.js')).startOpening(); useOpening(opening); window.__opening = opening; }
const planet = setPlanet(await planetOf(worldSeed, opening ? opening.port : null));
if (opening) opening.planet(planet);
try { await import('./main.js'); } catch (e) { if (opening) opening.failed('This world could not be started: ' + e.message); throw e; }
