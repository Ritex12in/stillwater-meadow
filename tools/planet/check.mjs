// Which seeds' planets pass the check of a new world (src/core/seedcheck.js), and what the others lack: node tools/planet/check.mjs from to [step]
// (two seconds a seed or so; for many, a few side by side: 1 40 4, 2 40 4, 3 40 4, 4 40 4)
import { makePlanet, check, gentle } from '../../src/core/seedcheck.js';

const [from = 1, to = from, step = 1] = process.argv.slice(2).map(Number); let all = 0; const good = [], easy = [];
for (let s = from; s <= to; s += step) {
  const P = makePlanet(s), c = check(P); all++; if (!c.lacks.length) good.push(s); if (gentle(c)) easy.push(s);
  console.log(`${String(s).padStart(3)} ${c.lacks.length ? 'fails: ' + c.lacks.join(', ') : 'passes'}  [${Object.entries(c.counts).map(([k, n]) => k + ' ' + n).join(', ')}; from home: desert ${c.away.sand.toFixed(1)}, ice ${c.away.ice.toFixed(1)}, rainforest ${c.away.rubber.toFixed(1)} km; by land: ${Object.entries(c.first).map(([k, d]) => `${k} ${d === Infinity ? '--' : d.toFixed(1)}`).join(', ')}; over the sea: ${c.over.join(', ') || 'nothing'}; journeys ${c.way.toFixed(0)} min, a rocket by day ${c.day.toFixed(0)}; ${P.lands.filter((l) => l.area > 0.01).length} lands, home on ${(P.lands[P.landOf[Math.floor(90 - P.home.lat) * 360 + Math.floor(P.home.lon + 180)]].area * 100).toFixed(1)} % of the globe; land about home ${c.land.all.toFixed(1)} km2]`);
}
console.log(`${good.length} of ${all} pass: ${good.join(' ')}`);
console.log(`${easy.length} of them are gentle: ${easy.join(' ')}`);
