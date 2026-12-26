// The whole journey on paper: by which day does a player finish the rocket? Everything built is reckoned in what the land gives (src/systems/recipes.js rawOf,
// so the game's own recipes), fetched from where it lies (src/core/seedcheck.js placesOf) by the best machine there is by then, over land and sea as the planet has them.
//   node tools/planet/pace.mjs              world 1        SEED=7 node tools/planet/pace.mjs   another
//   SKILL=0.6 …   how well somebody plays: 1 knows the game, 0.6 finds it out (goes slower, looks longer, waits longer)
//   PLAN=sea|jet|sound …   how far up the ladder of machines: to the seaplane (default), the jet, the plane faster than sound
import { PLANET as P, SEED } from './world.mjs';
const { LW, LH } = await import('../../src/core/planet.js'), { rowLat, colLon, outAt } = await import('../../src/core/globe.js'), { BALL } = await import('../../src/core/measures.js'), { placesOf } = await import('../../src/core/seedcheck.js');
const R = await import('../../src/systems/recipes.js'); for (const f of ['features/gather.js', 'features/meals.js', 'features/clothes.js', 'features/workshop.js', 'machines/recipes.js', 'features/rocket.js']) await import('../../src/' + f);

const SKILL = +(process.env.SKILL || 1), PLAN = process.env.PLAN || 'sea', DAY = 1200, UP = 16 / 24 /* of a day you are awake */, BUSY = 0.85 /* of that goes into the journey: the rest is meals, water, looking about */;
/** How fast each really gets you along (m/s, hills and bends in it), what it goes over, its hold (slots), and what each stop costs besides (s: landing, mooring, walking the last of it). */
const GO = {
  foot: { land: 4.2, hold: 0, stop: 0 }, bicycle: { land: 8, hold: 0, stop: 5 }, sailboat: { sea: 6.5, hold: 24, stop: 40 }, buggy: { land: 16, hold: 36, stop: 10 },
  seaplane: { air: 52, hold: 24, stop: 150 }, jet: { air: 170, hold: 24, stop: 200 }, supersonic: { air: 300, hold: 24, stop: 220 },
};
const SLOTS = 14 /* of the backpack's 24 are free for goods */, STACK = 20, VEIN = 60, LOOK = 70 /* s from one vein to the next, finding it */, STROKES = [0, 4, 8] /* units a second with stone, with steel */, FURNACES = 3;

// ── The planet as a net of cells, one degree each: how long from one to all others ──
const N = LW * LH, out = new Array(N), wide = new Float32Array(LH); for (let j = 0; j < LH; j++) { wide[j] = Math.max(0.02, Math.cos(rowLat(j, LH) * Math.PI / 180)); for (let i = 0; i < LW; i++) out[j * LW + i] = outAt(rowLat(j, LH), colLon(i, LW)); }
const DEG = BALL * Math.PI / 180, cellAt = (lat, lon) => Math.min(LH - 1, Math.floor((90 - lat) / 180 * LH)) * LW + (Math.floor((lon + 180) / 360 * LW) + LW) % LW, sea = (n) => P.elev[n] <= 0;
const far = (a, b) => BALL * Math.acos(Math.min(1, out[a][0] * out[b][0] + out[a][1] * out[b][1] + out[a][2] * out[b][2]));
function times(from, have) {
  const land = Math.max(...have.map((k) => GO[k].land || 0)) * SKILL ** 0.3, boat = Math.max(...have.map((k) => GO[k].sea || 0)) * SKILL ** 0.3, wing = have.filter((k) => GO[k].air).sort((a, b) => GO[b].air - GO[a].air)[0], T = new Float64Array(N).fill(Infinity), heap = [[0, from]]; T[from] = 0;
  const push = (v) => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; let i = 0; while (true) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [t, n] = pop(); if (t > T[n]) continue; const j = Math.floor(n / LW), i = n - j * LW;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const y = j + b; if (y < 0 || y >= LH) continue; const m = y * LW + (i + a + LW) % LW, v = sea(m) ? boat : land * (P.high[m] > 2200 ? 0.5 : P.high[m] > 1100 ? 0.75 : 1); if (!v) continue;
      const d = DEG * Math.hypot(a * (wide[j] + wide[y]) / 2, b), at = t + d * (sea(m) ? 1.35 /* tacking */ : 1.2) / v + (sea(m) !== sea(n) ? 45 : 0); if (at < T[m]) { T[m] = at; push([at, m]); }
    }
  }
  if (wing) for (let n = 0; n < N; n++) T[n] = Math.min(T[n], far(from, n) / (GO[wing].air * SKILL ** 0.3) + GO[wing].stop / SKILL);
  return T;
}
const { found } = placesOf(P), HOME = cellAt(P.home.lat, P.home.lon), near = new Set(['wood', 'stone', 'clay', 'berries', 'grain', 'fish']) /* had anywhere about home */;

// ── The plan: what is made, in which order, with what ──
const steps = [
  ['First tools, bench, furnace', ['foot'], { 'axe-stone': 1, 'pick-stone': 1, 'shovel-stone': 1, 'sickle-stone': 1 }, ['bench', 'furnace', 'chest'], 1],
  ['Steel, a bicycle, warm clothes', ['foot'], { 'axe-steel': 1, 'pick-steel': 1, 'shovel-steel': 1, 'sickle-steel': 1, cloth: 6 }, ['bicycle', 'furnace', 'furnace'], 1],
  ['A sailing boat', ['bicycle'], {}, ['sailboat', 'chest'], 2],
  ['Machine shop, still, laboratory, windmills', ['bicycle', 'sailboat'], {}, ['machineshop', 'still', 'lab', 'windmill', 'windmill'], 2],
  ['A buggy, and fuel for it', ['bicycle', 'sailboat'], { fuel: 20 }, ['buggy'], 2],
  ['A seaplane', ['buggy', 'sailboat'], { fuel: 40 }, ['seaplane', 'splitter'], 2],
];
const AIR = ['buggy', 'sailboat', 'seaplane'];
if (PLAN !== 'sea') { steps.push(['A jet', AIR, { fuel: 60 }, ['jet'], 2]); AIR.push('jet'); } if (PLAN === 'sound') { steps.push(['The plane faster than sound', AIR.slice(), { fuel: 60 }, ['supersonic'], 2]); AIR.push('supersonic'); }
for (const r of R.recipes().filter((q) => q.sort === 'rocket')) steps.push(['The rocket: ' + r.name.toLowerCase(), AIR, r.cost, [], 2, r.hours]);

/** What a list of things comes to in raw goods: a tool counts for what it is made of. */
const rawAll = (cost, wood) => { const flat = {}; for (const [id, n] of Object.entries(cost)) { const r = R.madeBy(id) ? null : R.recipeOf(id); if (r) for (const [q, k] of Object.entries(r.cost)) flat[q] = (flat[q] || 0) + k * n; else flat[id] = (flat[id] || 0) + n; } return R.rawOf(flat, wood); };
const COST = (id) => { const r = R.recipeOf(id); if (!r) { console.log(`(no recipe called ${id} yet: left out)`); return {}; } return r.cost; };
let day = 0, stock = {}; const show = (s) => (s / DAY / UP / BUSY), lines = [], total = { way: 0, dig: 0, wait: 0, units: 0 };
const plan = steps.map(([name, have, wants, built, grade, more = 0]) => {
  const cost = Object.assign({}, wants); let own = 0; for (const b of built) { for (const [id, n] of Object.entries(COST(b))) cost[id] = (cost[id] || 0) + n; own += (R.recipeOf(b) || {}).hours || 0; }
  return { name, have, grade, more, own, ...rawAll(cost) };
});
for (const [k, { name, have, grade, more, own, raw, hours }] of plan.entries()) {
  const later = {}; for (const q of plan.slice(k + 1)) for (const [id, n] of Object.entries(q.raw)) later[id] = (later[id] || 0) + n;
  const need = Object.entries(raw).map(([id, n]) => [id, Math.max(0, Math.ceil(n - (stock[id] || 0)))]).filter(([, n]) => n > 0); for (const [id, n] of Object.entries(raw)) stock[id] = Math.max(0, (stock[id] || 0) - n);
  const room = (SLOTS + Math.max(...have.map((k) => GO[k].hold))) * STACK, todo = new Map(need); let way = 0, dig = 0, at = HOME, T = times(HOME, have), laden = 0; const went = [];
  for (const [id, n] of need) if (near.has(id)) { dig += (id === 'wood' ? n / 12 * 14 : id === 'stone' ? n / 14 * 14 : Math.ceil(n / VEIN) * LOOK + n / STROKES[grade]) / SKILL; todo.delete(id); total.units += n; }
  while (todo.size) {
    let best = null; for (const id of todo.keys()) for (const c of found[id] || []) { const n = cellAt(c.lat, c.lon), t = T[n]; if (!best || t < best.t) best = { t, n, id, lat: c.lat }; } if (!best || best.t === Infinity) { went.push('CANNOT REACH ' + [...todo.keys()].join(', ')); break; }
    // (what lies far off is taken for all that is still to come, as far as the hold has room beside the rest; steel first where only steel will do)
    const must = todo.get(best.id), spare = far(HOME, best.n) > 2500 ? Math.max(0, Math.min((later[best.id] || 0) - (stock[best.id] || 0), room - laden - [...todo.values()].reduce((a, b) => a + b, 0))) : 0, n = must + spare; stock[best.id] = (stock[best.id] || 0) + spare; laden += n; const loads = Math.ceil(must / room); way += best.t * (2 * loads - 1); dig += (90 + Math.ceil(n / VEIN) * LOOK + n / STROKES[grade]) / SKILL; went.push(`${best.id} ${n} (${(far(at, best.n) / 1000).toFixed(1)} km${loads > 1 ? ', ' + loads + ' loads' : ''})`); total.units += n; todo.delete(best.id); at = best.n; if (todo.size || at !== HOME) T = times(at, have);
  }
  way += at === HOME ? 0 : T[HOME]; const work = way + dig, wait = Math.max(0, ((hours / FURNACES + own) * 50 + more * 50) * (SKILL < 1 ? 1.3 : 1) - work * 0.5); // (the stations work on while you are away: half of it is done when you are back)
  const d = show(work) + wait / DAY; day += d; total.way += way; total.dig += dig; total.wait += wait;
  lines.push(`day ${day.toFixed(1).padStart(5)}  ${name.padEnd(44)} ${d.toFixed(1).padStart(4)} d: on the way ${(way / 60).toFixed(0)} min, gathering ${(dig / 60).toFixed(0)}, waiting ${(wait / 60).toFixed(0)}  ${went.join(', ')}`);
}
console.log(`World ${SEED}, ${PLAN === 'sea' ? 'by seaplane' : PLAN === 'jet' ? 'with a jet' : 'with the plane faster than sound'}, skill ${SKILL}: the rocket stands on day ${day.toFixed(0)} (${total.units} units; ${(total.way / 3600).toFixed(1)} h on the way, ${(total.dig / 3600).toFixed(1)} h gathering, ${(total.wait / 3600).toFixed(1)} h waiting)`);
if (!process.env.SHORT) console.log(lines.join('\n'));
process.exit();
