// The places the tests stand at in world 1 (tests/spots.js): the middle of each country, a beach whose sea glows by night and one
// that stays dark, a frozen lake, the snow line, crests, a hill of bare rock and so on. Found by the land's own rules, so when the
// land changes (WORLD_GEN in src/systems/save.js) this is run again and the tests need no new numbers by hand:
//   node tools/planet/spots.mjs              every place, written to tests/spots.js (some minutes: new ground is dear to work out)
//   node tools/planet/spots.mjs snow ice     only these, printed and written, the others kept
//   SEED=3 node tools/planet/spots.mjs lush  another world: printed only
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const { SEED } = await import('./world.mjs');
const S = await import('../../src/core/shape.js'), { nearestCountries } = await import('../../src/ui/countries.js'), { moodsAtSpot } = await import('../../src/features/seasons.js'), { wayFrom, spotOf } = await import('../../src/core/fold.js');
const { height, rawHeight, lakeT, lakesNear, sitesNear, trailDist, walkable, seaAt, coldAt, moistAt, rainAt, intoWood, snowCold, snowOf, SPAWN: A } = S;

const r1 = (v) => Math.round(v * 10) / 10, steep = (x, z, f = height, d = 3) => Math.hypot(f(x + d, z) - f(x - d, z), f(x, z + d) - f(x, z - d)) / (2 * d);
const snowAt = (x, z) => { const h = height(x, z); return snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))); };
/** Spots outward from (x, z), `gap` metres apart, as far as `reach`. */
const offSquare = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 9700; // (home's square of the plane: beyond its edge the plane is laid anew, and what a spot looks at would lie elsewhere)
function* rings(x, z, gap, reach, from = 0) { if (!from) yield [x, z, 0]; for (let r = from || gap; r <= reach; r += gap) { const n = Math.max(6, Math.round(6.283 * r / gap)); for (let i = 0; i < n; i++) { const a = i / n * 6.283; yield [x + Math.cos(a) * r, z + Math.sin(a) * r, r]; } } }
/** Open, gentle ground to stand on: away from water, from places and from trails. */
const open = (x, z, slope = 0.3) => walkable(x, z) && lakeT(x, z) > 1.8 && steep(x, z) < slope && !sitesNear(x, z, 60).length && trailDist(x, z) > 14;
const facing = (x, z, tx, tz, far = 50) => { const d = Math.hypot(tx - x, tz - z) || 1; return [x, z, x + (tx - x) / d * far, z + (tz - z) / d * far]; };

/** The middle of a good stretch of a country, the nearest there is: where its mood is strongest (at least `most`) on open ground, well inside. (The nearest of all may be a mountain's top; then the next ones, seen from further and further out.) */
function middle(id, mood = id, most = 0.86, more = () => true, sea = 0.02) {
  for (const far of [0, 4000, 8000, 13000]) for (const [ux, uz] of far ? [[0, -1], [1, 0], [-1, 0], [0, 1]] : [[0, 0]]) { const c = nearestCountries(A.x + ux * far, A.z + uz * far, id)[0], got = c.far === null ? null : inside(c, mood, most, more, sea); if (got) return got; }
  return null;
}
function inside(c, mood, most, more, sea) {
  let best = null, tried = 0;
  for (const [x, z, r] of rings(c.x, c.z, 90, 1500)) {
    if (Math.hypot(x - A.x, z - A.z) < 600) continue; // (the home valley has ways of its own)
    if (seaAt(x, z) > sea || rawHeight(x, z) < 0.4) continue;
    const m = moodsAtSpot(x, z)[mood] || 0; if (m < Math.min(0.6, most)) { if (tried++ > 160) break; continue; }
    const v = m - r / 9000; if ((!best || v > best.v) && open(x, z) && more(x, z)) { best = { x, z, v, m }; if (m > Math.max(most, 0.93)) break; }
    if (best && best.m > most && tried++ > 60) break;
  }
  return best && [best.x, best.z];
}

const { growSquare } = await import('../../src/world/wilds.js'), SQ = 57.6;
/** The trees within `r` metres of a spot, as they are grown there. */
function treesBy(x, z, r) { const l = []; for (let i = Math.floor((x - r) / SQ); i <= Math.floor((x + r) / SQ); i++) for (let j = Math.floor((z - r) / SQ); j <= Math.floor((z + r) / SQ); j++) for (const t of growSquare(i, j)) if (Math.hypot(t.x - x, t.z - z) < r) l.push(t); return l; }
const { fieldAt } = await import('../../src/core/fields.js'), { stagCountry } = await import('../../src/features/whitestag.js'), { whaleCoast } = await import('../../src/features/whales.js'), { glowCoast } = await import('../../src/world/water.js'), { fenceSpots } = await import('../../src/world/pathside.js');
/** A flat beach: dry sand to stand on with the open sea before you, on a coast that passes `ok`. Where to stand, and a spot out to sea. */
function beach(ok) {
  const c = nearestCountries(A.x, A.z, 'coast')[0]; if (c.far === null) return null;
  for (const [x, z] of rings(c.x, c.z, 240, 16000)) {
    const s = seaAt(x, z); if (s < 0.05 || s > 0.6 || !ok(x, z)) continue;
    // down the slope to where the water begins, then a few metres back up the sand
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * 6.283, dx = Math.cos(a), dz = Math.sin(a); let w = -1; for (let d = -160; d <= 160; d += 4) if (rawHeight(x + dx * d, z + dz * d) > 0.4 && rawHeight(x + dx * (d + 6), z + dz * (d + 6)) < 0 && rawHeight(x + dx * (d + 70), z + dz * (d + 70)) < -2.5) { w = d; break; }
      if (w === -1) continue; const X = x + dx * (w - 5), Z = z + dz * (w - 5), h = height(X, Z);
      if (h < 0.35 || h > 2.6 || !walkable(X, Z) || steep(X, Z) > 0.22 || height(X + dx * 60, Z + dz * 60) > -1.5 || lakesNear(X, Z, 60).some((L) => L.t(X, Z) < 1.6)) continue;
      if (S.biomesAt(X, Z, h).beach < 0.5 || !ok(X, Z)) continue;
      return facing(X, Z, X + dx, Z + dz, 60);
    }
  }
  return null;
}

const FIND = {
  meadow: () => middle('meadow'), plains: () => middle('plains'), heath: () => middle('heath'), desert: () => middle('desert'), snow: () => middle('snow', 'snow', 0.86, (x, z) => snowAt(x, z) > 0.8), swamp: () => middle('swamp'), lush: () => middle('lush'),
  coast: () => middle('coast', 'coast', 0.5, () => true, 0.5),
  // before the edge of a wood in the white stag's country, on open ground with no field of tall flowers in the way: where to stand, and which way to look (the edge some forty metres off)
  stag: () => { for (const [x, z] of rings(A.x, A.z, 150, 6000, 450)) { if (seaAt(x, z) > 0.01 || stagCountry(x, z) < 0.9 || intoWood(x, z) > -0.05 || !open(x, z, 0.2) || snowAt(x, z) > 0.1 || treesBy(x, z, 30).length > 2) continue; for (let k = 0; k < 8; k++) { const a = k * 0.7854, X = x + Math.cos(a) * 50, Z = z + Math.sin(a) * 50, w = intoWood(x + Math.cos(a) * 42, z + Math.sin(a) * 42); if (w > 0 && w < 0.12 && open(X, Z, 0.3) && treesBy(X, Z, 20).length > 3 && ![0, 0.4, 0.8].some((f) => fieldAt(x + (X - x) * f, z + (Z - z) * f).amount > 0)) return [x, z, X, Z]; } } return null; },
  // four places deep under pines on gentle ground (the trees themselves are counted: intoWood() knows the woods by the rain alone, and part of them would lie above the treeline, where nothing stands)
  pines: () => { const got = []; for (const [x, z] of rings(A.x, A.z, 110, 6000, 220)) { if (seaAt(x, z) > 0.01 || intoWood(x, z) < 0.12 || !open(x, z, 0.25) || got.some((p) => Math.hypot(p[0] - x, p[1] - z) < 300)) continue; const l = treesBy(x, z, 34); if (l.length < 30 || l.filter((t) => t.type === 'pine').length < l.length * 0.85) continue; got.push([x, z]); if (got.length === 4) break; } return got.length ? got : null; },
  // a trail in lush or mild country with fences on it
  fences: () => { const c = nearestCountries(A.x, A.z, 'lush')[0]; for (const [x, z] of rings(c.x, c.z, 160, 3200)) { if (seaAt(x, z) > 0.01 || rawHeight(x, z) < 1 || trailDist(x, z) > 60 || S.lushOf(rainAt(x, z)) < 0.5) continue; const f = fenceSpots(x, z, 60); if (f.length < 9) continue; const p = f[f.length >> 1]; if (walkable(p.x + 4, p.z + 4)) return [p.x + 4, p.z + 4]; } return null; },
  // woods a good way from home (for what is left behind on a journey)
  far: () => { for (const [x, z] of rings(A.x, A.z, 200, 6000, 1900)) { if (seaAt(x, z) > 0.01 || intoWood(x, z) < 0.12 || !open(x, z) || treesBy(x, z, 34).length < 20) continue; return [x, z]; } return null; },
  // high, green, open ground looking out over lower land
  high: () => { for (const [x, z] of rings(A.x, A.z, 130, 14000, 300)) { if (offSquare(x, z) || seaAt(x, z) > 0.01) continue; const h = rawHeight(x, z); if (h < 30 || h > 62 || !open(x, z, 0.28) || snowAt(x, z) > 0.02 || intoWood(x, z) > -0.1 || moodsAtSpot(x, z).meadow + moodsAtSpot(x, z).plains < 0.7) continue; for (let k = 0; k < 8; k++) { const a = k * 0.7854, X = x + Math.cos(a) * 70, Z = z + Math.sin(a) * 70; if (h - rawHeight(X, Z) > 7 && h - rawHeight(X, Z) < 22) return [x, z, X, Z]; } } return null; },
  // out on the ice of a frozen lake, with snow round it
  ice: () => {
    const all = []; for (let f = 0; f < 6; f++) { const m = spotOf({ face: f, a: 0, b: 0 }); for (const L of lakesNear(m.x, m.z, 14200)) if (L.frozen && !L.isle && L.R0 > 14) all.push([wayFrom(A.x, A.z, L.x, L.z).far, L]); }
    const got = all.sort((p, q) => p[0] - q[0]).find(([, q]) => [0, 1.57, 3.14, 4.71].every((a) => { const p = q.point(a, 1.35); return snowAt(p.x, p.z) > 0.6; })); if (!got) return null;
    const L = got[1]; return [L.x, L.z, L.x - 20, L.z];
  },
  // on a green slope at the snow line: white land and green land both in sight
  snowline: () => { const [cx, cz] = FIND.ice(); for (const [x, z] of rings(cx, cz, 240, 9000)) { if (seaAt(x, z) > 0.01 || snowAt(x, z) > 0.02 || !walkable(x, z) || steep(x, z) > 0.7) continue; let white = 0, bare = 0, sea = 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const X = x + i * 240, Z = z + j * 240; if (seaAt(X, Z) > 0.05) { sea++; continue; } const s = snowOf(snowCold(coldAt(X, Z, rawHeight(X, Z)), rainAt(X, Z))); if (s > 0.6) white++; else if (s < 0.01) bare++; } if (white > 16 && bare > 16 && sea < 12) { const g = [height(x + 4, z) - height(x - 4, z), height(x, z + 4) - height(x, z - 4)]; return facing(x, z, x + g[0], z + g[1], 30); } } return null; },
  // below a hill of bare rock in dry country, looking up at it, with a good deal of the rock in sight (as the test sees it, from behind your shoulder)
  rock: () => {
    const crag = (x, z) => steep(x, z, height, 1.5) > 1.3, inSight = (x, z, X, Z) => {
      const far = Math.hypot(X - x, Z - z), ux = (X - x) / far, uz = (Z - z) / far, ox = x - ux * 9, oz = z - uz * 9, oy = height(x, z) + 2.6; let n = 0;
      for (let a = X - 150; a < X + 150; a += 6) for (let b = Z - 150; b < Z + 150; b += 6) {
        const D = Math.hypot(a - ox, b - oz); if (((a - ox) * ux + (b - oz) * uz) / D < 0.8 || !crag(a, b)) continue; const h = height(a, b); let clear = true;
        for (let s = 6; s < D - 8 && clear; s += 4) if (height(ox + (a - ox) * s / D, oz + (b - oz) * s / D) + 1 > oy + (h - oy) * s / D) clear = false; if (clear) n++;
      }
      return n;
    };
    for (const [x, z] of rings(A.x, A.z, 170, 14000, 500)) {
      if (offSquare(x, z) || seaAt(x, z) > 0.01 || S.dryOf(rainAt(x, z)) < 0.35 || coldAt(x, z, rawHeight(x, z)) > 0.4) continue; const h = rawHeight(x, z); let top = null;
      for (let k = 0; k < 16; k++) { const a = k * 0.3927; for (const d of [50, 75, 100]) { const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, H = rawHeight(X, Z); if (H - h > 26 && H - h < 90 && steep(X, Z, rawHeight, 1.5) > 1.3 && (!top || H > top[2])) top = [X, Z, H]; } }
      if (top && walkable(x, z) && steep(x, z) < 0.35 && lakeT(x, z) > 1.3 && inSight(x, z, top[0], top[1]) > 60) return [x, z, top[0], top[1]];
    }
    return null;
  },
  // beaches: one on a coast that glows by night and has whales, one on a coast that stays dark
  beach: () => beach((x, z) => glowCoast(x, z) > 0.95 && whaleCoast(x, z) > 0.9), darkBeach: () => beach((x, z) => glowCoast(x, z) < 0.01),
  // ten crests that run more or less north, each followed 60 m from where it begins (the tests take what is long and sharp enough)
  crests: () => {
    const out = [], top = (X, Z, r, step) => { let best = -Infinity, bx = X; for (let q = X - r; q <= X + r; q += step) { const h = height(q, Z); if (h > best) { best = h; bx = q; } } return [bx, best]; };
    for (const [x, z] of rings(A.x, A.z, 110, 9000, 400)) {
      if (rawHeight(x, z) < 45 || out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 170)) continue;
      let c = null, up = -Infinity; for (let q = x - 60; q <= x + 60; q += 4) { const h = rawHeight(q, z); if (h > up) { up = h; c = q; } }
      if (c === null || up - rawHeight(c - 14, z) < 10 || up - rawHeight(c + 14, z) < 10) continue;
      const [c0, h] = top(c, z, 6, 0.5); if (Math.min(h - height(c0 - 14, z), h - height(c0 + 14, z)) < 9) continue;
      let cx = c0, n = 0; for (let j = 0; j < 60; j++) { const [bx] = top(cx, z + j, 4, 0.1); if (j && Math.abs(bx - cx) > 3.9) break; cx = bx; n++; }
      if (n === 60) { out.push([c0, z]); if (out.length === 10) break; }
    }
    return out.length ? out : null;
  },
};

const FILE = new URL('../../tests/spots.js', import.meta.url), names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FIND), had = SEED === 1 && existsSync(FILE) ? (await import(FILE.href)).SPOTS : {}, got = {};
const round = (v) => (Array.isArray(v) ? v.map(round) : r1(v));
for (const n of names) {
  const t = performance.now(), v = FIND[n](); if (v) got[n] = round(v);
  const p = v && (Array.isArray(v[0]) ? v[0] : v), w = p && wayFrom(A.x, A.z, p[0], p[1]);
  console.log(n.padEnd(10), v ? JSON.stringify(round(v)) + `  ${(w.far / 1000).toFixed(1)} km from home, ${r1(height(p[0], p[1]))} m up` : 'NONE FOUND', ` (${((performance.now() - t) / 1000).toFixed(0)} s)`);
}
if (SEED === 1 && !process.env.DRY) {
  const now = existsSync(FILE) ? (await import(FILE.href + '?' + Date.now())).SPOTS : had, all = { ...now, ...got }, gen = (readFileSync(new URL('../../src/systems/save.js', import.meta.url), 'utf8').match(/WORLD_GEN = (\d+)/) || [])[1];
  writeFileSync(FILE, `// Places in world 1 for the tests to stand at, [x, z] or [x, z, look x, look z]. Made by tools/planet/spots.mjs from the land's own rules
// (WORLD_GEN ${gen}): when the land changes, run it again.
export const SPOTS = {
${Object.keys(FIND).filter((k) => all[k]).map((k) => `  ${k}: ${JSON.stringify(all[k]).replace(/,/g, ', ')},`).join('\n')}
};
`);
}
process.exit();
