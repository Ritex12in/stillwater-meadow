// The opening's picture in a worker, so that it goes on turning while the page is busy (opening/scene.js).
import { openScene } from './scene.js';

let scene = null; const early = [];
onmessage = (e) => {
  const m = e.data;
  if (m.canvas) { try { scene = openScene(m.canvas, (said) => postMessage(said)); early.splice(0).forEach((q) => scene.tell(q)); postMessage({ drawing: true }); } catch (err) { postMessage({ failed: String(err && err.message || err) }); } return; }
  if (m.port) { m.port.onmessage = (q) => { const say = { planet: q.data.planet }; if (scene) scene.tell(say); else early.push(say); }; return; } // (the planet comes straight from the worker that makes it: core/planet.worker.js)
  if (scene) scene.tell(m); else early.push(m);
};
