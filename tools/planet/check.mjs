// Which seeds' planets pass the check of a new world (src/core/seedcheck.js), and what the others lack: node tools/planet/check.mjs from to [step]
// (about a second a seed; for many, a few side by side: 1 40 4, 2 40 4, 3 40 4, 4 40 4)
import { makePlanet } from '../../src/core/planet.js';
import { check } from '../../src/core/seedcheck.js';

const [from = 1, to = from, step = 1] = process.argv.slice(2).map(Number); let all = 0; const good = [];
for (let s = from; s <= to; s += step) {
  const P = makePlanet(s), c = check(P); all++; if (!c.lacks.length) good.push(s);
  console.log(`${String(s).padStart(3)} ${c.lacks.length ? 'fails: ' + c.lacks.join(', ') : 'passes'}  [${Object.entries(c.counts).map(([k, n]) => k + ' ' + n).join(', ')}; from home: desert ${c.away.sand.toFixed(1)}, ice ${c.away.ice.toFixed(1)}, rainforest ${c.away.rubber.toFixed(1)} km; by land: ${Object.entries(c.first).map(([k, d]) => `${k} ${d === Infinity ? '--' : d.toFixed(1)}`).join(', ')}; journeys ${c.way.toFixed(0)} km, a rocket by day ${c.day.toFixed(0)}; land about home ${c.land.all.toFixed(1)} km2]`);
}
console.log(`${good.length} of ${all} pass: ${good.join(' ')}`);
