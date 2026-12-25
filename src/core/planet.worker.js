// Makes the planet of a seed (core/planet.js) while the page gets on with other things: told { seed }, it
// answers { planet }, and gives a copy to whoever else holds the other end of `port` (the opening's picture).
import { makePlanet } from './planet.js';

onmessage = (e) => {
  try { const planet = makePlanet(e.data.seed); if (e.data.port) e.data.port.postMessage({ planet }); postMessage({ planet }); } catch (err) { postMessage({ failed: String(err && err.stack || err) }); }
};
