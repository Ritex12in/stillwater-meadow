// What is worked out beside the page (beside.js): the land (world/landahead.js asks for it, and takes in what comes), the figures (characters/figures.js) and the trees (core/assets.js).
//
// The land: this holds a planet and the land's rules of its own, the same as the page's, so whatever it finds is what the page would have found: the ground tile by tile
// (world/tilefill.js), and with each tile all that had to be found out about that land to make it: its places, rivers and trails (core/shape.js landFound). On land nobody has
// asked about yet that is what takes the time, up to some seconds for a stretch of trails, and the picture used to stand still for it. It begins with the ground about the
// place where you begin, from the nearest tile outward, while the page is still about other things; later it makes what the page asks for.
//
// And while the map is open, the trails of a piece of it at a time (world/trailsketch.js), whenever the page wants no ground; and where in a far country a thing of the ground lies (world/veinseek.js), for a mark to lead there.
//
// The figures: built here by the page's own code, for what their sculptures come to (noted.js).
//
// The trees: grown and painted here, all of them (world/alltrees.js), and handed over as they are.
//
// All of it is done by the page's own modules, and when they load they look for a few things a page has. They are put here first; nothing of them is used.
const g = globalThis, none = () => {}, paper = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => paper), set: (o, k, v) => { o[k] = v; return true; } }); // (a sheet whoever likes may draw on)
Object.assign(g, { window: g, innerWidth: 1, innerHeight: 1, matchMedia: () => ({ matches: false, addEventListener: none, addListener: none }) });
g.document = { addEventListener: none, hidden: false, visibilityState: 'visible', getElementById: () => null, createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => paper }) };

let F = null, SH = null, T = null; // (the land's modules, once there is a planet)
// What there is to do. First what the page says about the land, in the order it says it; then the first ground; then the figures.
const land = [], first = [], figures = [], made = new Set(); let textured = true, busy = false, wood = false; // (made: figures the page has built meanwhile)
onmessage = ({ data: m }) => {
  if (m.figures) figures.push(...m.figures);
  else if (m.made) made.add(m.made);
  else if (m.trees) wood = true;
  else if (m.mine) { const i = first.findIndex((q) => q.key === m.mine); if (i >= 0) first.splice(i, 1); }
  else land.push(m);
  if (!busy) go();
};
async function go() {
  busy = true;
  try { while (land.length || first.length || wood || figures.length) { await (land.length ? work(land.shift()) : first.length ? lay(first.shift()) : wood ? grown() : sculpted(figures.shift())); await breath(); } } catch (err) { postMessage({ failed: String((err && err.stack) || err) }); }
  busy = false;
}
/** Hear what has been said meanwhile. */
const bell = new MessageChannel(); let heard = none; bell.port1.onmessage = () => heard();
const breath = () => new Promise((done) => { heard = done; bell.port2.postMessage(0); });
const buffers = (arrays) => Object.values(arrays).filter(Boolean).map((a) => a.buffer), learnt = () => ({ folds: F.folds, found: SH.landFound() });

// ───────────── the land ─────────────
/** `from`: where you last were (null: nowhere yet), if the page is only coming up, and has not gone there itself; `passed`: else the steps it has taken since. */
async function begin({ planet, seed, seedText, gen, from, passed, textured: tx }) {
  const kept = JSON.stringify({ version: 3, seed, seedText, gen });
  g.localStorage = { getItem: (k) => (k === 'stillwater-meadow' ? kept : null), setItem: none, removeItem: none }; // (systems/save.js reads which world this is)
  (await import('./planet.js')).setPlanet(planet);
  const [fold, shape, tile, { beginAt }] = await Promise.all([import('./fold.js'), import('./shape.js'), import('../world/tilefill.js'), import('../world/begin.js')]);
  F = fold; SH = shape; T = tile; SH.landFound(); textured = tx; // (the sheet is folded as the page has it: the same steps in the same order)
  F.onCross(() => { const found = SH.landFound(); if (found.length) postMessage({ look: true, folds: F.folds - 1, found }); }); // (what was found before a step holds for the sheet as it lay then)
  let known = null; if (passed) passed.forEach(step); else { const at = beginAt(from); known = at.known; first.push(...T.tilesAbout(at.x, at.z)); }
  postMessage({ ready: true, known, textured, due: first.map((q) => q.key), ...learnt() });
}
/** One step of the page's on the sheet: into another square, or (null) all of it laid anew about the one it is in. */
const step = (at) => { if (at) F.travel(at[0], at[1]); else { const q = F.standing(); F.rebase(q.x, q.z, 0); } };
function fill(part, { lv, ix, iz, trackless }) { for (const it = T.fillTile(part, lv, ix, iz, trackless); ;) { const q = it.next(); if (q.done) return q.value; } }
/** The trails of a piece of the map, a part at a time: what the page has asked for meanwhile comes first. */
async function trailed(m) {
  const { sketch } = await import('../world/trailsketch.js'); if (!sketch(m.trails)) { land.push(m); return; }
  const { pts } = m.trails; postMessage({ trails: pts, ...learnt() }, [pts.buffer]);
}
/** The finds in a far country, a cell at a time: what the page has asked for meanwhile comes first. */
async function sought(m) {
  const { seekVeins } = await import('../world/veinseek.js'); if (!seekVeins(m.seek)) { land.push(m); return; }
  const { n, list } = m.seek; postMessage({ sought: { of: m.seek.of, tried: n, list }, ...learnt() });
}
function work(m) {
  if (m.begin) return begin(m.begin);
  if (m.trails) return trailed(m);
  if (m.seek) return sought(m);
  if (m.cross !== undefined) step(m.cross);
  else if (m.look) { // (first its rivers, then its trails: what is found is handed over as it comes)
    const [x, z] = m.look; for (const plain of [true, false]) { SH.withoutTrails(plain); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) SH.slopeAt(x + i * 35, z + j * 35); SH.withoutTrails(false); postMessage({ look: true, ...learnt() }); }
  } else if (m.tile) {
    const { n, part } = m.tile, t0 = performance.now(), end = fill(part, m.tile);
    postMessage({ tile: { n, part, ...end, ms: performance.now() - t0 }, ...learnt() }, buffers(part));
  }
  return null;
}
/** One of the tiles the ground is first laid with. */
function lay(q) {
  const t0 = performance.now(), part = T.tileArrays(textured), end = fill(part, q);
  postMessage({ laid: { key: q.key, part, ...end, ms: performance.now() - t0 }, ...learnt() }, buffers(part));
}

// ───────────── the trees ─────────────
async function grown() {
  wood = false; g.document.createElement = () => new OffscreenCanvas(1, 1); // (these are really painted on)
  const { growAll, packed } = await import('../world/alltrees.js'), { sent, goes } = packed(growAll()); postMessage({ trees: sent }, goes);
}

// ───────────── the figures ─────────────
async function sculpted(name) {
  const [{ CAST }, { noted, whose }] = await Promise.all([import('../characters/cast.js'), import('./noted.js')]), is = whose(CAST[name]), { list } = made.has(is) ? { list: [] } : noted(CAST[name]);
  postMessage({ figure: list, name, is }, list.flatMap(([, it]) => (Array.isArray(it) ? it : [it])).map((a) => a.buffer));
}
