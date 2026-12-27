// The page of scene.html: runs the opening's picture (src/opening/scene.js) on the page itself.
import { openScene, SHOTS } from '/src/opening/scene.js'; import { makePlanet } from '/src/core/seedcheck.js'; import { numbersPicture, namesPicture } from '/src/opening/letters.js';
const q = new URLSearchParams(location.search), c = document.getElementById('c'), said = []; window.__said = said; const scene = openScene(c, (m) => said.push(m)); window.__scene = scene; window.__shots = SHOTS;
const size = () => scene.tell({ size: [innerWidth, innerHeight, Math.min(2, devicePixelRatio)] }); addEventListener('resize', size); size();
document.fonts.load('italic 500 47px "Bodoni Moda"').then(() => { const face = '"Bodoni Moda", Georgia, serif'; numbersPicture(face).then((b) => scene.tell({ numbers: b })); namesPicture(face).then((b) => scene.tell({ names: b })); });
scene.tell({ load: 1 }); const t0 = performance.now(), P = makePlanet(+(q.get('seed') || 1)); window.__planetMs = performance.now() - t0; scene.tell({ planet: P }); if (q.get('year')) scene.tell({ year: +q.get('year') }); if (q.get('shot')) scene.tell({ show: q.get('shot') });
addEventListener('keydown', (e) => { const n = Object.keys(SHOTS)[+e.key]; if (n) scene.tell({ show: n }); });
