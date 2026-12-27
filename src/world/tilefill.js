// A tile of ground worked out from the land's formula (core/shape.js): the arrays that world/terrain.js draws it from, and nothing else. It touches
// neither the screen nor the page, so that a helper can do it (core/beside.worker.js) while the picture goes on: on land that nobody has asked about yet
// one tile can take a second (its trails, rivers and places are found first), and in the air new land comes in sight faster than a frame could spare the time.
// The same tile comes out the same wherever and whenever it is made.
import { Color } from 'three';
import { smooth, clamp } from '../core/math.js';
import { field, noise4 } from '../core/fold.js';
import { biomesAt } from '../core/biome.js';
import { countryTint, shadeTint, fieldAt, FIELDS, driftedAt, turnedAt, TURNED } from '../core/fields.js';
import { kindsAt, deepOf, openOf, rowAt, FAM_KEYS, ALL_KINDS } from './species.js';
import { withoutTrails, peakRiseAt, height, lakeAt, trailAt, riverNear, riverBank, isleQ, coldBase, slopeLook, feltHeight, ASPECT, TREELINE, moistAt, snowCold, coldAt, dryOf, lushOf, snowOf, tundraOf, highGround, yearAt, seaAt, groveAt, heartAt, woodAt, woodedOf, swirlAt, weaveAt, coverOf, thickOf, floorOf, petalsOf, trailDist, aboveTrees, cliffsAt } from '../core/shape.js';

export const TILE_N = 48, CELL = 1.2;                 // 48 cells a side; the finest are 1.2 m
export const V = TILE_N + 1, GRID = V * V, VERTS = GRID + 4 * V, W = TILE_N + 3;
export const KIN_STEP = 4, KIN = TILE_N / KIN_STEP + 1; // (what kind of trees its woods are of is written down at every fourth corner)
export const TURNED_KIN = FAM_KEYS.length; // (the kinds by number: those of FAM_KEYS, and from here on those of TURNED)
export const tileSize = (lv) => TILE_N * CELL * (1 << lv), keyOf = (lv, ix, iz) => lv + ':' + ix + ':' + iz;
export const LEVELS = 5, SPLIT = 1.0;                 // tile sizes 57.6 m, 115.2, 230.4, 460.8 and 921.6 m; one gives way to four finer ones within this many of its own widths
/** The tiles the ground about (x, z) is laid with, the nearest first: as world/terrain.js chooses them for somebody who stands there. */
export function tilesAbout(x, z) {
  const out = [], s = tileSize(LEVELS - 1), go = (lv, ix, iz) => {
    const w = tileSize(lv), away = Math.hypot(Math.max(ix * w - x, 0, x - ix * w - w), Math.max(iz * w - z, 0, z - iz * w - w));
    if (lv && away < SPLIT * w) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) go(lv - 1, ix * 2 + i, iz * 2 + j); else out.push({ key: keyOf(lv, ix, iz), lv, ix, iz, trackless: false, away: away + lv * 0.01 });
  };
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) go(LEVELS - 1, Math.floor(x / s) + i, Math.floor(z / s) + j);
  return out.sort((a, b) => a.away - b.away);
}
export const EDGE_OF = [(k) => k, (k) => TILE_N * V + k, (k) => k * V, (k) => k * V + TILE_N];

const PATCHES = field(0.05, 30), SPOTS = field(0.11, 31); // (where the grass is lighter, and where darker)
const col = (hex) => new Color(hex);
const g1 = col('#5c9040'), g2 = col('#86b44e'), g3 = col('#3d7034'), sand = col('#dcc895'), bed = col('#7a7856');
const dirt = col('#c4ab7c'), moss = col('#5c7444'), rock = col('#8d8b7d'), heath = col('#b9a35c'), snowy = col('#eef2f8');
const grad = [0, 0], green = [1, 1, 1], swirl = [0, 0];
const NONE = { amount: 0, hue: null }, DRIFT = 0.4; // (how thick the meadows' own flowers stand, beside a field of one kind)
const MOSS_TINT = new Color(0.8, 0.85, 0.7), TUNDRA_TINT = new Color(1.02, 0.86, 0.66), c = new Color();
const tundra = col('#8c8458');
const hs = new Float32Array(W * W);                    // scratch: a tile's heights, one cell wider all round

/**
 * How rocky the ground is (0 grass .. 1 bare rock): slopes too steep to hold soil (from about 35
 * degrees; loose rock rests at 33 to 37), and high ground, from a little above the treeline (an
 * alpine meadow between), by the height it feels (`felt`: core/shape.js feltHeight). Low land as cold as
 * that is no rock but tundra (highGround).
 */
export const rockAmt = (h, slope, felt) => Math.max(smooth(0.7, 1.15, slope), smooth(TREELINE + 6, TREELINE + 34, felt) * highGround(h));

/** The arrays of one tile: what each corner of its grid is like (and the skirt's, hung from its edges); `h` the heights alone, for whoever stands on it; `kin` the kind of trees at every KIN_STEPth corner: a number in FAM_KEYS (world/species.js); `trn` where a stand of turned trees is, which: a number in TURNED (core/fields.js) and one, at every corner, for a stand is no wider than a few of them. */
export const tileArrays = (textured) => ({ pos: new Float32Array(VERTS * 3), nrm: new Float32Array(VERTS * 3), col: new Float32Array(VERTS * 3), spl: textured ? new Float32Array(VERTS * 4) : null, clm: new Float32Array(VERTS * 3), yr: new Float32Array(VERTS * 2), fld: new Uint8Array(VERTS * 4), look: new Float32Array(VERTS * 4), grv: new Float32Array(VERTS * 3), h: new Float32Array(GRID), kin: new Uint8Array(KIN * KIN), trn: new Uint8Array(GRID) });

const ends = new WeakMap();
/** Where a lake's water ends, in its own radii: its bank comes up through the sheet some way inside the lake's outline, further in the wider the lake is. (The middle one of twelve ways out; for world/water.js too.) */
export function waterEnd(L) {
  if (ends.has(L)) return ends.get(L);
  const all = [], over = (a, t) => { const p = L.point(a, t); return height(p.x, p.z) > 0.02; };
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; if (!over(a, 1.1) || over(a, 0.8)) continue; let lo = 0.8, hi = 1.1; for (let n = 0; n < 6; n++) { const m = (lo + hi) / 2; if (over(a, m)) hi = m; else lo = m; } all.push(hi); } // (not where a river runs in)
  all.sort((p, q) => p - q); const e = all.length ? all[all.length >> 1] : 1; ends.set(L, e); return e;
}
const shore = { x: 0, z: 0, wet: false };
/**
 * Where a corner of a coarse tile goes that lies by a lake's shore: onto the shore. With cells of 5 to 20 m the land from the last wet corner to the first dry one ran across the lake's water, and seen from an
 * aeroplane a round pond was a pale splinter with four or five corners. (`edge`: a corner on the tile's rim stays where it is, or the tile beside it would not fit. Both lie a little under the water, which ends by its own line there.)
 * Of a lake no larger than such a cell the corner nearest its middle goes to the middle and is water (`wet`): its paint is all there is of a lake far off, and with every corner on its shore it was gone until you came near.
 */
function shoreBy(x, z, cs, h, edge) {
  const L = lakeAt(x, z), d = Math.hypot(x - L.x, z - L.z); if (d < 2 || d > L.rmax * 1.12 + cs) return null;
  if (L.rmax < 1.45 * cs && Math.abs(x - L.x) <= cs / 2 && Math.abs(z - L.z) <= cs / 2) { if (edge) return null; shore.x = L.x; shore.z = L.z; shore.wet = true; return shore; }
  const r = d / L.t(x, z), to = waterEnd(L) * r + Math.min(r * (1 - Math.sqrt(1 - Math.min(1, 0.65 * cs / r) ** 2)), 0.35 * cs), off = d - to; // (a straight cell's side cuts a round shore: so much further out)
  if (Math.abs(off) > 0.72 * cs || (edge && h < 0.02) || seaAt(x, z) > 0.01) return null;
  shore.x = edge ? x : L.x + (x - L.x) * to / d; shore.z = edge ? z : L.z + (z - L.z) * to / d; shore.wet = false; return shore;
}
/** Fill a tile's arrays (`lv` its level, `ix` and `iz` which one). A generator: it yields every few rows so the work can be spread over frames; at the end it gives { lo, hi, drop } (its lowest and highest ground, and how far its skirt hangs). `trackless`: without the trails, for one many kilometres off. */
export function* fillTile(part, lv, ix, iz, trackless = false) {
  if (trackless) withoutTrails(true);
  const s = tileSize(lv), cs = s / TILE_N, x0 = ix * s, z0 = iz * s;
  const { pos, nrm, col: cols, spl, clm, yr, fld, look, grv, h: hOut, kin, trn } = part, textured = !!spl;
  const by = Math.max(1, Math.min(25, Math.round(30 / cs))), hAt = (i, j) => hs[Math.min(W - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))]; // (some 30 m to each side: is this a ridge, or a hollow?)
  // heights, one cell beyond the tile on every side: normals then come from the land itself, not
  // from this tile's triangles, so light runs unbroken across the joins
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) hs[j * W + i] = height(x0 + (i - 1) * cs, z0 + (j - 1) * cs, lv ? cs : 0);
    if (j % 5 === 4) { if (trackless) withoutTrails(false); yield; if (trackless) withoutTrails(true); }
  }
  let lo = Infinity, hi = -Infinity;
  // (the meadows' own flowers, looked up at every second corner where the corners stand close: a drift is ten metres wide and more)
  const each = cs < 3 ? 2 : 1, above = new Array(V); let left = null;
  const strewn = (i, j, x, z, dry) => { if (j % each) return above[i - i % each] || NONE; if (i % each) return left || NONE; const w = driftedAt(x, z, dry); return (above[i] = left = { amount: w.amount, hue: w.hue }); };
  for (let j = 0; j < V; j++) {
    left = null; if (j % each === 0) above.fill(null);
    for (let i = 0; i < V; i++) {
      const k = j * V + i, o = (j + 1) * W + i + 1, h0 = hs[o], x1 = x0 + i * cs, z1 = z0 + j * cs;
      const sh = lv && h0 < 6 ? shoreBy(x1, z1, cs, h0, i === 0 || j === 0 || i === TILE_N || j === TILE_N) : null, h = sh ? (sh.wet ? -1 : 0.1) : h0, x = sh ? sh.x : x1, z = sh ? sh.z : z1;
      const dx = hs[o + 1] - hs[o - 1], dz = hs[o + W] - hs[o - W], slope = Math.hypot(dx, dz) / (2 * cs);
      // (and the steepest of the six triangles that meet here. Measured from neighbour to neighbour, a corner at the foot of a wall saw half of it, and none where the wall runs slantwise: the
      // grass went from there up the wall's own triangles, a row of green teeth along the foot of every cliff and along its rim)
      const e1 = hs[o + 1], w1 = hs[o - 1], s1 = hs[o + W], n1 = hs[o - W], ne = hs[o - W + 1], sw = hs[o + W - 1];
      const steep = sh ? 0 : Math.max(Math.hypot(e1 - h, s1 - h), Math.hypot(h - w1, h - n1), Math.hypot(ne - n1, h - n1), Math.hypot(e1 - h, e1 - ne), Math.hypot(h - w1, sw - w1), Math.hypot(s1 - sw, s1 - h)) / cs;
      const nl = 1 / Math.hypot(dx, 2 * cs, dz);
      pos[k * 3] = sh ? x - x0 : i * cs; pos[k * 3 + 1] = sh ? -0.15 : h; pos[k * 3 + 2] = sh ? z - z0 : j * cs;
      nrm[k * 3] = -dx * nl; nrm[k * 3 + 1] = 2 * cs * nl; nrm[k * 3 + 2] = -dz * nl;
      hOut[k] = h0;
      if (h < lo) lo = h;
      if (h > hi) hi = h;
      c.copy(g1).lerp(g2, smooth(0.35, 0.7, noise4(PATCHES, x, z)));
      c.lerp(g3, smooth(0.5, 0.75, noise4(SPOTS, x, z)) * 0.6);
      // sand round the nearest lake, as broad as that lake's beach; soil on its path, if it has one
      const lake = lakeAt(x, z), lt = lake.t(x, z);
      const rb = riverBank(x, z); // (a river's bed and its pebbly banks)
      const iq = lake.isle && lt < 1 ? isleQ(lake.isle, x, z) / lake.isle.shore : 9; // (on an island: sand round its edge, grass on top)
      const wSand = Math.max(iq < 1.3 ? smooth(0.72, 0.9, iq) : (1 - smooth(1.02, 1.02 + 0.14 * lake.beach, lt)) * Math.min(1, lake.beach * 2), rb * 0.8), wBed = Math.max(smooth(0.05, -0.8, h), rb >= 0.999 ? 0.6 : 0), wDirt = Math.max(lt < 2.2 ? lake.path(x, z) * 0.9 : 0, (cs > 2.5 ? Math.max(trailAt(x, z), trailAt(x + cs * 0.45, z), trailAt(x - cs * 0.45, z), trailAt(x, z + cs * 0.45), trailAt(x, z - cs * 0.45)) : trailAt(x, z)) * 0.85); // (far off, where the ground is drawn coarser than a trail is wide, a trail is looked for about each point, so it stays a line and is not lost to the grass: the owner saw trails go green)
      // (a tile drawn coarse enough already has the slope over about 8 m: its neighbours)
      if (cs >= 3.6) { grad[0] = dx / (2 * cs); grad[1] = dz / (2 * cs); }
      const base = coldBase(x, z), lie = slopeLook(x, z, h, base, cs >= 3.6 ? grad : null), north = lie.north, scree = lie.scree, felt = feltHeight(x, z, h, north, base);
      // (bare rock on cliffs and high ground; grey scree at the foot of a cliff)
      // (and a face too steep for anything to grow on, as the cliff of a grove's heart is: bare rock)
      // (seen from far off the ground is drawn too coarse to measure a 3 m wide cliff as steep: there, by a heart, it is the drop to the next point that tells)
      const ht = cs >= 2.4 ? heartAt(x, z, cs * 2) : null, sheer = Math.max(smooth(1.4, 2.4, slope), ht && Math.hypot(x - ht.x, z - ht.z) < ht.R * 1.3 + cs * 2 ? smooth(7, 14, Math.max(Math.abs(dx), Math.abs(dz))) : 0), // (only by the heart's own cliff: its reach grew to take in the peak behind it, and the peak's faces were drawn as cliff in blocks the size of the ground's squares)
        wRock = Math.max(rockAmt(h, slope, felt) * 0.85, scree * 0.8, sheer * 0.95, 0.8 * smooth(0.8, 1.4, steep)), wMoss = Math.max(smooth(0.35, 0.8, slope), smooth(14, 40, h)) * 0.6 * (1 - sheer * 0.7);
      // the climate here: snow lies longer on slopes facing north, and not on cliffs; lush country is a deeper green
      const rain = moistAt(x, z), dry = dryOf(rain), chill = coldAt(x, z, h + ASPECT * north, base), cold = snowCold(chill, rain) * (1 - smooth(0.9, 1.5, slope) * 0.55);
      // cold country where little snow lies (it is too dry) is tundra: low olive-brown moss and sedge
      const wTundra = tundraOf(chill, snowOf(cold));
      // (clime: cold, dry, and whether this is a lake seen from too far off to have its own sheet of water)
      // (further off the ground is too coarse to hold a river's cut bed, so it shows the river as water, just under the river's own: as wide as one square at least, so it is not lost between squares)
      const rv = lv >= 2 ? riverNear(x, z) : null, rpond = rv && rv.d < Math.max(rv.w / 2, cs * 0.6); // (from the 4.8 m squares out: finer ones show the cut bed)
      const pond = (lv > 0 && h < 0.02) || rpond ? 1 : 0;
      // (a river's just under its own water, which is drawn over it where near enough)
      if (pond) { pos[k * 3 + 1] = rpond ? Math.max(rv.lv - 0.1, Math.min(h, 0.02)) : Math.min(-0.3, Math.max(h, -5)); // (the sea's painted bed, and a lake's, lies under its own sheet of water, which is drawn over it as far as it reaches: and well under it, for from high up, a kilometre and more off, a picture's depths are no finer than a metre or two, and a bed a hand's breadth down came through in dark patches. The lakes' lay level with their water until 2026-12-26: from an aeroplane they were streaked, with a stepped edge)
        nrm[k * 3] = 0; nrm[k * 3 + 1] = 1; nrm[k * 3 + 2] = 0; }
      // (the paint of the water is laid from corner to corner: a corner of the sea with dry land beside it has none, or the blue ran up the beach in wedges, over the sea's own sheet; but far off, where a shoal may show through that sheet, it is better blue)
      const lap = pond && !rpond && lv < 4 && Math.max(hs[o - 1], hs[o + 1], hs[o - W], hs[o + W], hs[o - W + 1], hs[o + W - 1]) > 0.02 && (lv < 3 || seaAt(x, z) > 0); // (a lake is small: beyond where it has its sheet it would shrink by a square all round)
      // (and snow drifts into the hollows and lies longest there: by how the ground bends here, up to a twentieth of a metre in each, which its neighbours on the grid tell whatever its size)
      clm[k * 3] = cold + (pond ? 0 : 1.2 * clamp(((hs[o - 1] + hs[o + 1] + hs[o - W] + hs[o + W]) / 4 - h) * 4 / (cs * cs), -0.05, 0.05)); clm[k * 3 + 1] = dry; clm[k * 3 + 2] = lap ? 0 : sh && !pond ? 0.3 : pond; // (0.3: at a lake's shore the paint has just ended)
      { const y = yearAt(x, z); yr[k * 2] = y.A; yr[k * 2 + 1] = y.m; }
      const bw = biomesAt(x, z, h, base, rain);
      // (and with it, how sheer the ground is: bare stone there, drawn over whatever the ground is)
      const grove = groveAt(x, z);
      grv[k * 3 + 1] = sheer;
      // (how thickly trees stand here, for the land a long way off: by the rule that grows them, world/stands.js: woods with an edge, a little blurred where the ground is drawn too coarse for one; a tree here and there in the open; rows by the
      // water; none on rock, in water or on a path)
      const lies = snowOf(cold), tn = turnedAt(x, z), turned = tn.k * (1 - lies) * (1 - aboveTrees(felt)); trn[k] = tn.k > 0.3 ? tn.kind + 1 : 0;
      const near = rv || riverNear(x, z), line = aboveTrees(felt), wood = woodAt(x, z, swirlAt(x, z, swirl)), share = woodedOf(wood, dry, lushOf(rain), lies, grove * (1 - lies), line, bw), inside = share - weaveAt(x, z, swirl), ride = inside > -0.02 && cs < 3 ? smooth(3, 9, trailDist(x, z)) : 1, cover = thickOf(inside, share, Math.min(0.16, cs * 0.008)) * ride; // (and light along a trail through a wood: no tree stands near one)
      const petals = petalsOf(x, z, grove, inside); grv[k * 3] = petals * (1 - Math.max(bw.desert, bw.beach, bw.swamp, bw.volcanic));
      grv[k * 3 + 2] = pond || h < 0.3 ? 0 : Math.max(turned > 0 ? coverOf((turned - 0.3) * 0.45, Math.min(0.1, cs * 0.008)) : 0, cover, cs < 6 ? 0.8 * rowAt(x, z, near, lake, lt) * (1 - lies) * (1 - line) : 0, 0.045 * (1 - lies) * (1 - line) * (1 - bw.desert) * (1 - bw.beach)) * (1 - smooth(0.12, 0.35, wRock)) * (1 - Math.max(wDirt, wSand));
      if (i % KIN_STEP === 0 && j % KIN_STEP === 0) { // (what the woods here are of: by the rule that the trees themselves go by)
        const was = coldAt(x, z, h, base), snow = snowOf(snowCold(was, rain));
        kin[(j / KIN_STEP) * KIN + i / KIN_STEP] = h < 0.3 ? 2 : kindsAt(x, z, { h, cold: was, dry, lush: lushOf(rain), snow, grove: grove * (1 - snowOf(was)), nearLine: smooth(TREELINE - 34, TREELINE - 8, felt), B: bw, deep: deepOf(wood), open: openOf(wood), north, water: Math.max(smooth(1.9, 1.3, lt), near ? smooth(near.w / 2 + 30, near.w / 2 + 4, near.d) : 0),
          ridge: clamp((h - (hAt(i + 1 + by, j + 1) + hAt(i + 1 - by, j + 1) + hAt(i + 1, j + 1 + by) + hAt(i + 1, j + 1 - by)) / 4) / 8 * Math.min(1, 30 / (by * cs)), -1, 1) }, ALL_KINDS)[share > 0.12 ? 'main' : 'lone']; // (in open country what stands there stands by itself)
      }
      look[k * 4] = Math.max(bw.desert * (1 - smooth(170, 280, h)) /* (it stopped at 55 to 110 m: a desert higher up was drawn as a green meadow, 2026-12-06) */ * (1 - smooth(4, 25, peakRiseAt(x, z))), bw.beach) * (1 - wDirt); // (a path shows through the sand: the harbours' paths cross the beach, and the sand was laid over them) // (and none on a heart's peak: a pocket of desert lay at the foot of seed 7's) // (sand lies in the low country, not up a mountain's faces: in seed 7 a heart's peak stood at a desert's edge and its sand was drawn 200 m up the peak, under the snow)
      look[k * 4 + 1] = bw.swamp; look[k * 4 + 2] = bw.enchanted; look[k * 4 + 3] = bw.volcanic; // (hidden behind the comments above from e3a9dbb to 2026-12-04: the swamp's peat, the enchanted wood's loam and the volcano's black rock were not drawn on the ground)
      countryTint(green, lushOf(rain) * (1 - bw.enchanted), bw.plains, cliffsAt(x, z), bw.swamp); const floor = floorOf(inside, share, Math.min(0.1, cs * 0.006)) * ride; shadeTint(green, floor); // (each country its own green, and deeper under trees)
      { const f = fieldAt(x, z), fallen = turned * 0.8 > f.amount; let much = pond ? 0 : fallen ? turned * 0.8 : f.amount, own = null; // (or the fallen leaves of a stand of turned trees, whose crowns' colour this is too, from afar)
        if (cs < 6 && !pond && much < 0.3) { const w = strewn(i, j, x, z, dry), thick = w.amount * DRIFT * (1 - 0.85 * floor) * (1 - Math.max(bw.desert, bw.beach, bw.swamp, bw.volcanic)); if (thick > much) { much = thick; own = w.hue; } } // (the meadows' own flowers, in drifts, few of them under trees: farther off they are not seen)
        const a = much <= 0 ? 0 : 255 * much * (1 - smooth(0.1, 0.4, wRock)) * (1 - Math.max(wDirt, wSand, wBed)) * (1 - lies) * (1 - petals), hue = own || (fallen ? TURNED[tn.kind][2] : FIELDS[f.kind][3]);
        fld[k * 4] = a * hue[0]; fld[k * 4 + 1] = a * hue[1]; fld[k * 4 + 2] = a * hue[2]; fld[k * 4 + 3] = a; }
      if (textured) {
        // the grass patches become a tint around 1 (the texture brings the colour); weights go apart
        // keep only a little of the patch hue, and its brightness relative to the average green
        const L = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
        c.setRGB(1 + (c.r / L - 1) * 0.25, 1 + (c.g / L - 1) * 0.25, 1 + (c.b / L - 1) * 0.25).multiplyScalar(L / 0.32 * 0.88).lerp(MOSS_TINT, wMoss).lerp(TUNDRA_TINT, wTundra * 0.7);
        c.r *= green[0]; c.g *= green[1]; c.b *= green[2];
        spl[k * 4] = wSand; spl[k * 4 + 1] = wBed; spl[k * 4 + 2] = wDirt; spl[k * 4 + 3] = wRock;
      } else {
        c.r *= green[0]; c.g *= green[1]; c.b *= green[2];
        c.lerp(heath, dry * 0.75).lerp(tundra, wTundra * 0.6).lerp(sand, wSand).lerp(bed, wBed).lerp(dirt, wDirt).lerp(moss, wMoss).lerp(rock, wRock).lerp(snowy, snowOf(cold) * 0.9);
      }
      cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b;
    }
    if (j % 4 === 3) { if (trackless) withoutTrails(false); yield; if (trackless) withoutTrails(true); }
  }
  if (trackless) withoutTrails(false);
  // the skirt: each edge vertex again, lower down
  const drop = cs * 2.5;
  for (let e = 0; e < 4; e++) {
    for (let k = 0; k < V; k++) {
      const from = EDGE_OF[e](k), to = GRID + e * V + k;
      for (let q = 0; q < 3; q++) { pos[to * 3 + q] = pos[from * 3 + q]; nrm[to * 3 + q] = nrm[from * 3 + q]; cols[to * 3 + q] = cols[from * 3 + q]; }
      pos[to * 3 + 1] -= drop;
      if (spl) for (let q = 0; q < 4; q++) spl[to * 4 + q] = spl[from * 4 + q];
      for (let q = 0; q < 3; q++) clm[to * 3 + q] = clm[from * 3 + q];
      yr[to * 2] = yr[from * 2]; yr[to * 2 + 1] = yr[from * 2 + 1];
      for (let i = 0; i < 4; i++) fld[to * 4 + i] = fld[from * 4 + i];
      for (let q = 0; q < 4; q++) look[to * 4 + q] = look[from * 4 + q];
      for (let q = 0; q < 3; q++) grv[to * 3 + q] = grv[from * 3 + q];
      grv[to * 3 + 1] = -1000 - drop; // (the ground's shader knows the skirt by this, and does not take it for a cliff; and how far it hangs)
    }
  }
  return { lo, hi, drop };
}
