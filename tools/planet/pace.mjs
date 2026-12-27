// The whole journey on paper: by which day does a player finish the rocket? Everything built is reckoned in what the land gives (src/systems/recipes.js rawOf,
// so the game's own recipes), fetched from where it lies (src/core/seedcheck.js placesOf) by the best machine there is by then, and as the game has it: what you ride stays
// on home's own land, the boat waits where you stepped ashore, and there you are on foot (seedcheck.js voyages); on a sail of more than a day the boat goes on while you sleep
// (asleep); from the seaplane on the whole planet is open.
//   node tools/planet/pace.mjs              world 1        SEED=7 node tools/planet/pace.mjs   another        node tools/planet/pace.mjs 1 40 4   worlds 1, 5, 9 .. 37, a line each
//   SKILL=0.6 …   how well somebody plays: 1 knows the game, 0.6 finds it out (goes slower, looks longer, waits longer)
//   PLAN=sea|jet|sound …   how far up the ladder of machines: to the seaplane (default), the jet, the plane faster than sound
import { PLANET, SEED } from './world.mjs';
const { LW, LH } = await import('../../src/core/planet.js'), { rowLat, colLon, outAt } = await import('../../src/core/globe.js'), { BALL } = await import('../../src/core/measures.js'), { placesOf, voyages, asleep, makePlanet, check } = await import('../../src/core/seedcheck.js');
const R = await import('../../src/systems/recipes.js'); for (const f of ['features/gather.js', 'features/meals.js', 'features/clothes.js', 'features/workshop.js', 'machines/recipes.js', 'features/rocket.js']) await import('../../src/' + f);

const SKILL = +(process.env.SKILL || 1), PLAN = process.env.PLAN || 'sea', DAY = 1200, UP = 16 / 24 /* of a day you are awake */, BUSY = 0.85 /* of that goes into the journey: the rest is meals, water, looking about */;
/** How fast each really gets you along (m/s, hills and bends in it), what it goes over, its hold (slots), and what each stop costs besides (s: landing, mooring, walking the last of it). */
const HOLD = { sailboat: 24, buggy: 36, seaplane: 24, jet: 24, supersonic: 24 }, { GO: WAYS } = await import('../../src/features/ways.js'), GO = Object.fromEntries(Object.entries(WAYS).map(([id, g]) => [id, { hold: HOLD[id] || 0, ...g }])); // (the game itself tells you how long a way takes by the same)
const SLOTS = 22 /* of the backpack's 24 are free for goods: gear hangs on the belt */, STACK = 20, VEIN = 60, LOOK = 70 /* s from one vein to the next, finding it */, STROKES = [0, 4, 8] /* units a second with stone, with steel */, FURNACES = 3;

const N = LW * LH, out = Array.from({ length: N }, (_, n) => outAt(rowLat(Math.floor(n / LW), LH), colLon(n % LW, LW))), QUICK = SKILL ** 0.3;
const cellAt = ({ lat, lon }) => Math.min(LH - 1, Math.floor((90 - lat) / 180 * LH)) * LW + (Math.floor((lon + 180) / 360 * LW) + LW) % LW, far = (a, b) => BALL * Math.acos(Math.min(1, out[a][0] * out[b][0] + out[a][1] * out[b][1] + out[a][2] * out[b][2]));
const near = new Set(['wood', 'stone', 'clay', 'berries', 'grain', 'fish']) /* had anywhere about home */;
/** The ways about a planet: `ways(from, have, before, to)` with what you have (GO), from a cell, come to on the way `before`: `time(cell)`, how long it takes to another (s; bends and tacking make it longer than it looks), right for the nearest of the cells `to`, and from home for all. */
function waysOf(P, HOME) {
  const nets = {}, best = (have, k) => Math.max(...have.map((m) => GO[m][k] || 0)) * QUICK;
  return (from, have, before, to) => {
    const ride = best(have, 'land') / 1.2, sail = best(have, 'sea') / 1.35, net = nets[ride + ' ' + sail] || (nets[ride + ' ' + sail] = { go: voyages(P, { ride, sail, walk: GO.foot.land * QUICK / 1.2, change: 45 }) }), wing = have.filter((k) => GO[k].air).sort((a, b) => GO[b].air - GO[a].air)[0];
    const by = from === HOME ? net.home || (net.home = net.go(HOME)) : wing ? null : net.go(from, before, (n) => to.has(n)); // (with wings, only home has anything about it that is sooner had on the ground)
    const fly = (n) => (wing ? far(from, n) / (GO[wing].air * QUICK) + GO[wing].stop / SKILL : Infinity); return { by, time: (n) => Math.min(by ? by.time[n] : Infinity, fly(n)), night: (n) => (by && by.time[n] <= fly(n) ? asleep(by.sailed(n)) : 0) }; // (night: how much of that you sleep through under sail)
  };
}

// ── The plan: what is made, in which order, with what ──
const steps = [
  ['First tools, bench, furnace', ['foot'], { 'axe-stone': 1, 'pick-stone': 1, 'shovel-stone': 1, 'sickle-stone': 1 }, ['bench', 'furnace', 'chest'], 1],
  ['Steel, a bicycle, warm clothes', ['foot'], { 'axe-steel': 1, 'pick-steel': 1, 'shovel-steel': 1, 'sickle-steel': 1, cloth: 6 }, ['bicycle', 'furnace', 'furnace'], 1],
  ['A sailing boat', ['bicycle'], {}, ['sailboat', 'chest'], 2],
  ['Machine shop, still, laboratory, windmills', ['bicycle', 'sailboat'], {}, ['machineshop', 'still', 'lab', 'windmill', 'windmill'], 2],
  ['A buggy, and fuel for it', ['bicycle', 'sailboat'], { fuel: 17 }, ['buggy'], 2], // (the first fuel is in a machine's own list. Rubber and sulphur may lie so far over the sea that it is better left out: both ways are tried)
  ['A seaplane', ['buggy', 'sailboat'], { fuel: 35 }, ['seaplane', 'splitter'], 2],
];
const AIR = ['buggy', 'sailboat', 'seaplane'];
if (PLAN !== 'sea') { steps.push(['A jet', AIR, { fuel: 52 }, ['jet'], 2]); AIR.push('jet'); } if (PLAN === 'sound') { steps.push(['The plane faster than sound', AIR.slice(), { fuel: 50 }, ['supersonic'], 2]); AIR.push('supersonic'); }
const take = (cost, back) => { const c = Object.assign({}, cost); for (const id in c) { const n = Math.min(c[id], back[id] || 0); if (n) back[id] -= n; c[id] -= n; if (!c[id]) delete c[id]; } return c; };
{ // (whoever has a jet flies it as long as anything lies far off, then takes it apart: its engine is the rocket's pump. The plane faster than sound is built out of the jet, and ends the same way)
  const last = PLAN === 'sea' ? null : AIR[AIR.length - 1], back = last ? Object.assign({}, R.recipeOf(last).cost, { fuel: 0 }) : {}; if (PLAN === 'sound') { const s = steps[steps.length - 1], j = Object.assign({}, R.recipeOf('jet').cost, { fuel: 0 }); s[5] = 0; s[6] = j; }
  const order = last ? ['pad', 'hull', 'tanks', 'shield', 'guidance', 'cabin', 'engine', 'fuel'] : null, secs = R.recipes().filter((q) => q.sort === 'rocket'); if (order) secs.sort((a, b) => order.indexOf(a.id.slice(7)) - order.indexOf(b.id.slice(7)));
  const cost = {}; for (const r of secs) cost[r.id] = r.id === 'rocket-engine' || r.id === 'rocket-fuel' ? take(r.cost, back) : r.cost; // (the rest of it comes back too late to be of use)
  for (const r of secs) steps.push(['The rocket: ' + r.name.toLowerCase(), r.id === 'rocket-fuel' && last ? AIR.filter((m) => m !== last) : AIR, cost[r.id], [], 2, r.hours]);
}

/** What a list of things comes to in raw goods: a tool counts for what it is made of. */
const rawAll = (cost, wood) => { const flat = {}; for (const [id, n] of Object.entries(cost)) { const r = R.madeBy(id) ? null : R.recipeOf(id); if (r) for (const [q, k] of Object.entries(r.cost)) flat[q] = (flat[q] || 0) + k * n; else flat[id] = (flat[id] || 0) + n; } return R.rawOf(flat, wood); };
const COST = (id) => { const r = R.recipeOf(id); if (!r) { console.log(`(no recipe called ${id} yet: left out)`); return {}; } return r.cost; };
const show = (s) => s / DAY / UP / BUSY, planOf = (list) => list.map(([name, have, wants, built, grade, more = 0, spare = null]) => {
  const cost = Object.assign({}, wants); let own = 0; for (const b of built) { for (const [id, n] of Object.entries(COST(b))) cost[id] = (cost[id] || 0) + n; own += (R.recipeOf(b) || {}).hours || 0; }
  return { name, have, grade, more, own, ...rawAll(spare ? take(cost, Object.assign({}, spare)) : cost) };
});
const PLANS = [planOf(steps), planOf(steps.filter((s) => s[3][0] !== 'buggy').map(([name, have, ...rest]) => [name, have.map((k) => (k === 'buggy' ? 'bicycle' : k)), ...rest]))];
/** One plan on one planet (`cells`: where each thing lies): `day`, on which the rocket stands (`moored`: if the boat lay still by night), and what was done when (`lines`, `total`). */
function journey(plan, cells, HOME, ways) {
  let day = 0, moored = 0; const stock = {}, lines = [], total = { way: 0, dig: 0, wait: 0, units: 0, night: 0 };
  for (const [k, { name, have, grade, more, own, raw, hours }] of plan.entries()) {
    const later = {}; for (const q of plan.slice(k + 1)) for (const [id, n] of Object.entries(q.raw)) later[id] = (later[id] || 0) + n;
    const need = Object.entries(raw).map(([id, n]) => [id, Math.max(0, Math.ceil(n - (stock[id] || 0)))]).filter(([, n]) => n > 0); for (const [id, n] of Object.entries(raw)) stock[id] = Math.max(0, (stock[id] || 0) - n);
    const room = (SLOTS + Math.max(...have.map((m) => GO[m].hold))) * STACK, todo = new Map(need); const home = ways(HOME, have), went = []; let way = 0, dig = 0, night = 0, at = HOME, T = home, laden = 0;
    for (const [id, n] of need) if (near.has(id)) { dig += (id === 'wood' ? n / 12 * 14 : id === 'stone' ? n / 14 * 14 : Math.ceil(n / VEIN) * LOOK + n / STROKES[grade]) / SKILL; todo.delete(id); total.units += n; }
    while (todo.size) {
      let best = null; for (const id of todo.keys()) for (const n of cells[id] || []) { const t = T.time(n); if (!best || t < best.t) best = { t, n, id }; } if (!best || best.t === Infinity) { went.push('CANNOT REACH ' + [...todo.keys()].join(', ')); day = Infinity; break; }
      // (what lies far off is taken for all that is still to come, as far as the hold has room beside the rest; steel first where only steel will do)
      const must = todo.get(best.id), spare = far(HOME, best.n) > 2500 ? Math.max(0, Math.min((later[best.id] || 0) - (stock[best.id] || 0), room - laden - [...todo.values()].reduce((a, b) => a + b, 0))) : 0, n = must + spare; stock[best.id] = (stock[best.id] || 0) + spare; laden += n; const loads = Math.ceil(must / room); way += best.t * (2 * loads - 1); night += T.night(best.n) * (2 * loads - 1); dig += (90 + Math.ceil(n / VEIN) * LOOK + n / STROKES[grade]) / SKILL; went.push(`${best.id} ${n} (${(far(at, best.n) / 1000).toFixed(1)} km${loads > 1 ? ', ' + loads + ' loads' : ''})`); total.units += n; todo.delete(best.id); at = best.n; if (todo.size) T = ways(at, have, T.by, new Set([...todo.keys()].flatMap((id) => cells[id] || [])));
    }
    if (at !== HOME) { way += home.time(at); night += home.night(at); }
    const waits = (work) => Math.max(0, ((hours / FURNACES + own) * 50 + more * 50) * (SKILL < 1 ? 1.3 : 1) - work * 0.5), work = way - night + dig, wait = waits(work), d = show(work) + wait / DAY; // (the stations work on while you are away: half of it is done when you are back)
    day += d; moored += show(way + dig) + waits(way + dig) / DAY; total.way += way; total.dig += dig; total.wait += wait; total.night += night;
    lines.push(`day ${day.toFixed(1).padStart(5)}  ${name.padEnd(44)} ${d.toFixed(1).padStart(4)} d: on the way ${(way / 60).toFixed(0)} min${night ? ' (' + (night / 60).toFixed(0) + ' of them asleep)' : ''}, gathering ${(dig / 60).toFixed(0)}, waiting ${(wait / 60).toFixed(0)}  ${went.join(', ')}`);
  }
  return { day, moored, lines, total };
}
/** The sooner of the two plans on a planet. */
const pace = (P) => { const { found } = placesOf(P), cells = Object.fromEntries(Object.entries(found).map(([id, l]) => [id, l.map(cellAt)])), H = cellAt(P.home), W = waysOf(P, H), [a, b] = PLANS.map((p) => journey(p, cells, H, W)); return a.day <= b.day ? a : b; };

const [from, to = from, step = 1] = process.argv.slice(2).map(Number);
if (from) for (let s = from; s <= to; s += step) { const P = makePlanet(s), c = check(P), { day, moored } = pace(P); console.log(`World ${s}: a rocket by day ${day.toFixed(1)} (day ${moored.toFixed(1)}, if the boat lay still by night); journeys ${c.way.toFixed(0)} min, oil ${c.oil.toFixed(0)} min, iron ${c.first.iron.toFixed(1)} km, coal ${c.first.coal.toFixed(1)} km: the check says day ${c.day.toFixed(1)}${P.lacks.length ? '; it lacks: ' + P.lacks.join(', ') : ''}`); }
else {
  const { day, lines, total } = pace(PLANET);
  console.log(`World ${SEED}, ${PLAN === 'sea' ? 'by seaplane' : PLAN === 'jet' ? 'with a jet' : 'with the plane faster than sound'}, skill ${SKILL}: the rocket stands on day ${day.toFixed(0)} (${total.units} units; ${(total.way / 3600).toFixed(1)} h on the way, ${(total.night / 3600).toFixed(1)} of them asleep, ${(total.dig / 3600).toFixed(1)} h gathering, ${(total.wait / 3600).toFixed(1)} h waiting)`);
  if (!process.env.SHORT) console.log(lines.join('\n'));
}
process.exit();
