// Makes the planet of a seed (core/planet.js) and looks it over (core/seedcheck.js) while the page gets on with other things: told { seed },
// it answers { planet }, and gives a copy to whoever else holds the other end of `port` (the opening's picture). With `open` the seed was
// only picked by chance: where its planet lacks something, the planet that comes is another's (`planet.seed` says whose).
import { planetFor } from './seedcheck.js';

onmessage = (e) => {
  try { const planet = planetFor(e.data.seed, e.data.open, e.data.known); if (e.data.port) e.data.port.postMessage({ planet }); postMessage({ planet }); } catch (err) { postMessage({ failed: String((err && err.stack) || err) }); }
};
