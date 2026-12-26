// The planet of a seed: its land (core/globe.js), its climate (core/climate.js), and where home lies.
// Worked out once when the page opens, in a worker while the opening plays (core/planet.worker.js), and
// handed to the rest of the game with setPlanet() before the land's own rules (core/shape.js) load.
//
// Two grids, by latitude and longitude: the land in cells of one degree (224 m on an 80 km planet), the
// climate in cells of two. What the game reads is asked by the way out from the planet's middle (a unit
// vector, y the north pole), so nothing here knows how the ball is laid flat (core/fold.js does that).
import { climate, koppen, LAPSE } from './climate.js';
import { globe, lands, rowLat, colLon, outAt } from './globe.js';

export { LAPSE, outAt };
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** The land's grid and the climate's. */
export const LW = 360, LH = 180, CW = 180, CH = 90;
/** Within this many degrees of a corner of the folded sheet it is sea, easing back to the planet's own land by the second (core/fold.js: about 1.6 and 2.4 km). */
export const CORNER_SEA = 7, CORNER_FAR = 11;

/**
 * How wet a place is, 0 parched .. 1 soaked, 0.5 in between: its year's rain against what its warmth
 * would dry up (Köppen's own line between dry and not lies at about 0.35).
 */
export const wetness = (rain, mean) => clamp(0.5 + 0.17 * Math.log2(rain / Math.max(70, 10 * (2 * mean + 16)) / 1.7), 0, 1);

/** How much a place lies under ice that never melts (0..1), from its warmest and its coldest month (degrees C, at the height of the sea) and how high it stands (Earth's metres): where no month is much above freezing, and in the cold lands of the poles also up on the heights. */
export const iceOf = (warm, cold, high) => Math.max(smooth(6, 1, warm), smooth(4, -4, (warm + cold) / 2) * smooth(6, 1, warm - high * LAPSE));

/** Everything about a seed's planet, as plain arrays (it is handed over from the worker). */
export function makePlanet(seed) {
  const G = globe(seed, LW, LH), N = LW * LH, { elev, shore } = G;
  // (home lies in the north: if there is more mild land south of the equator, the planet is turned over)
  { let n = 0, s = 0; for (let j = 38; j < 57; j++) for (let i = 0; i < LW; i++) { if (elev[j * LW + i] > 0) n++; if (elev[(LH - 1 - j) * LW + i] > 0) s++; }
    if (s > n * 1.15) { for (let j = 0; j < LH / 2; j++) for (let i = 0; i < LW; i++) { const a = j * LW + i, b = (LH - 1 - j) * LW + i; for (const f of [elev, shore]) { const t = f[a]; f[a] = f[b]; f[b] = t; } } G.fire = G.fire.map((n2) => (LH - 1 - Math.floor(n2 / LW)) * LW + n2 % LW); } }
  // the climate, from the same land on a grid twice as coarse
  const C = CW * CH, land2 = new Float32Array(C), elev2 = new Float32Array(C);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    let a = 0, b = 0; for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const e = elev[(j * 2 + q) * LW + i * 2 + p]; if (e > 0) { a++; b += e; } }
    land2[j * CW + i] = a / 4; elev2[j * CW + i] = a ? b / 4 : -4000;
  }
  const M = climate(land2, elev2, CW, CH), warm = new Float32Array(C), cold = new Float32Array(C), wet = new Float32Array(C), summerRain = new Float32Array(C);
  for (let n = 0; n < C; n++) {
    let hi = -99, lo = 99, mean = 0, rain = 0, sum = 0; const north = n < C / 2, lat = rowLat(Math.floor(n / CW), CH), more = 1 + 0.35 * Math.exp(-((lat / 12) ** 2)); // (the model is about a quarter too dry at the equator)
    for (let m = 0; m < 12; m++) { const t = M.T[m][n], p = (M.P[m][n] *= more); hi = Math.max(hi, t); lo = Math.min(lo, t); mean += t / 12; rain += p; if ((m >= 3 && m <= 8) === north) sum += p; }
    warm[n] = hi; cold[n] = lo; wet[n] = wetness(rain, mean); summerRain[n] = rain > 0 ? sum / rain : 0.5;
  }
  const P = { seed, plates: G.plates, share: G.share, fire: Int32Array.from(G.fire), ember: null, elev, shore, high: null, land2, elev2, T: M.T, P: M.P, U: M.U, V: M.V, warm, cold, wet, summerRain, home: null, lands: null, landOf: null };
  P.home = chooseHome(P);
  for (let n = 0; n < N; n++) { const j = Math.floor(n / LW), d = cornerAway(P.home, outAt(rowLat(j, LH), colLon(n - j * LW, LW))); if (d >= CORNER_FAR) continue; const k = 1 - smooth(CORNER_SEA, CORNER_FAR, d); elev[n] += (Math.min(elev[n], -1200) - elev[n]) * k; shore[n] += (Math.min(shore[n], -0.2) - shore[n]) * k; }
  P.high = elev.map((e) => Math.max(0, e)); // (the land's height with the sea at 0: a range by the sea is not pulled down by the depth beside it)
  P.ember = embersOf(P);
  const L = lands(elev, LW, LH); P.lands = L.list; P.landOf = L.of;
  return P;
}

/**
 * The country round the volcanoes: 1 within three degrees or so of one (700 m), nothing beyond six. A chain of them keeps a few, ten degrees and more apart, so that ember country stays rare.
 * Where a planet's plates make fewer than two such countries outside the ice of the poles (one world in three), fire comes up through the middle of a plate as well, as it does under Hawaii and the Sahara: in the
 * mountains, far from the others and from home. Without it there would be no sulphur and no black glass, and no rocket (core/seedcheck.js).
 */
function embersOf(P) {
  const { high } = P, out = new Float32Array(LW * LH), kept = [], order = (n) => Math.imul(n, 0x9E3779B1) >>> 0, at = (n) => { const j = Math.floor(n / LW); return outAt(rowLat(j, LH), colLon(n - j * LW, LW)); };
  const icy = (n) => { const c = Math.floor(n / LW / 2) * CW + Math.floor(n % LW / 2); return iceOf(P.warm[c], P.cold[c], high[n]) > 0.3; }, clear = (o, list, deg) => list.every((k) => k.o[0] * o[0] + k.o[1] * o[1] + k.o[2] * o[2] < Math.cos(deg * RAD));
  for (const n of Array.from(P.fire).sort((p, q) => order(p) - order(q))) { const o = at(n); if (kept.length < 16 && clear(o, kept, 10)) kept.push({ n, o }); }
  // (a lone peak in the sea does not count, it has too little ground: half a square kilometre of mountains must lie within three degrees)
  const broad = (n) => { const j = Math.floor(n / LW), i = n - j * LW, q = 1 / Math.cos(rowLat(j, LH) * RAD); let up = 0; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y < 10 && high[clamp(j + y, 0, LH - 1) * LW + ((i + Math.round(x * q)) % LW + LW) % LW] > 1100) up++; return up >= 9; };
  const apart = []; for (const k of kept) if (broad(k.n) && !icy(k.n) && clear(k.o, apart, 15)) apart.push(k);
  if (apart.length < 2) {
    const home = { o: outAt(P.home.lat, P.home.lon) }, peaks = []; for (let n = 2 * LW; n < (LH - 2) * LW; n++) if (high[n] > 1500 && high[n] < 3000 && !icy(n) && broad(n)) peaks.push(n);
    for (const deg of [24, 18, 12]) for (const n of peaks.sort((p, q) => order(p) - order(q))) { if (apart.length >= 3) break; const o = at(n); if (clear(o, [...kept, home], deg)) { const k = { n, o }; kept.push(k); apart.push(k); } }
    P.fire = Int32Array.from([...P.fire, ...kept.map((k) => k.n).filter((n) => !P.fire.includes(n))]);
  }
  for (const { n } of kept) {
    const j = Math.floor(n / LW), i = n - j * LW, a = outAt(rowLat(j, LH), colLon(i, LW));
    for (let y = Math.max(0, j - 6); y <= Math.min(LH - 1, j + 6); y++) {
      const lat = rowLat(y, LH), wide = Math.min(LW / 2, Math.ceil(6 / Math.max(0.04, Math.cos(lat * RAD))));
      for (let x = i - wide; x < i + wide; x++) { const k = y * LW + ((x % LW) + LW) % LW, b = outAt(lat, colLon(((x % LW) + LW) % LW, LW)), far = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / RAD; out[k] = Math.max(out[k], 1 - smooth(3.1, 5.8, far)); }
    }
  }
  return out;
}

/** The axes at a place on the ball: the way out, east and south there. */
export function axesAt(lat, lon) {
  const a = lat * RAD, b = lon * RAD, up = outAt(lat, lon), east = [-Math.sin(b), 0, Math.cos(b)], south = [Math.sin(a) * Math.cos(b), -Math.cos(a), Math.sin(a) * Math.sin(b)];
  return { up, east, south };
}
/** The eight corners of the cube whose first face lies round home. */
function cornersOf(home) {
  const { up, east, south } = axesAt(home.lat, home.lon), out = [], r = 1 / Math.sqrt(3);
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) out.push([0, 1, 2].map((k) => r * (a * up[k] + b * east[k] + c * south[k])));
  return out;
}
/** How far (degrees) a way out is from the nearest of those corners. */
function cornerAway(home, p) {
  let best = -1; for (const c of home.corners || (home.corners = cornersOf(home))) best = Math.max(best, c[0] * p[0] + c[1] * p[1] + c[2] * p[2]);
  return Math.acos(clamp(best, -1, 1)) / RAD;
}

/**
 * Where home lies: mild northern land with a true winter and enough rain, low, all land about it and a
 * coast within a walk; and, of all such places, one that puts the corners of the folded sheet out at
 * sea already, so that as little land as may be is given up for them.
 */
function chooseHome(P) {
  const { elev } = P, isLand = (i, j) => elev[clamp(j, 0, LH - 1) * LW + ((i % LW) + LW) % LW] > 0;
  // how far each cell of land is from the sea, in degrees
  const far = new Float32Array(LW * LH).fill(99);
  for (let j = 1; j < LH - 1; j++) for (let i = 0; i < LW; i++) if (!isLand(i, j)) far[j * LW + i] = 0;
  for (let ring = 1; ring < 16; ring++) for (let j = 1; j < LH - 1; j++) { const q = 1 / Math.max(0.3, Math.cos(rowLat(j, LH) * RAD)); for (let i = 0; i < LW; i++) { const n = j * LW + i; if (far[n] === 0) continue; far[n] = Math.min(far[n], far[n - LW] + 1, far[n + LW] + 1, far[j * LW + (i + 1) % LW] + 1 / q, far[j * LW + (i - 1 + LW) % LW] + 1 / q); } }
  let best = null;
  for (let ease = 0; ease < 4 && !best; ease++) for (let j = 34 - ease * 6; j < 58 + ease * 8; j++) for (let i = 0; i < LW; i++) {
    const n = j * LW + i, e = elev[n], away = far[n]; if (e <= 0 || e > 800 + ease * 600 || away < 3 || away > 14 + ease * 10) continue;
    const c = Math.floor(j / 2) * CW + Math.floor(i / 2), w = P.warm[c], k = P.cold[c], wet = P.wet[c]; if (w < 15 - ease * 2 || w > 25 + ease * 2 || k > 8 + ease * 4 || k < -14 - ease * 4 || wet < 0.42 - ease * 0.05) continue;
    const lat = rowLat(j, LH), lon = colLon(i, LW), here = { lat, lon };
    let lost = 0; for (const p of cornersOf(here)) { const la = Math.asin(p[1]) / RAD, lo = Math.atan2(p[2], p[0]) / RAD, cj = Math.floor(90 - la), ci = Math.floor(lo + 180), q = 1 / Math.max(0.3, Math.cos(la * RAD)); for (let b = -8; b <= 8; b += 4) for (let a = -8; a <= 8; a += 4) if (a * a + b * b <= 70 && isLand(ci + Math.round(a * q), cj + b)) lost++; }
    const score = lost * 0.12 + Math.abs(w - 20) * 0.12 + Math.abs(k + 2) * 0.05 + Math.abs(wet - 0.53) * 7 + Math.abs(away - 5.5) * 0.12 + e / 1500;
    if (!best || score < best.score) best = { lat, lon, score, lost, warm: w, cold: k, wet, coast: away };
  }
  return best || { lat: 45.5, lon: 0.5, score: 99, lost: 0, warm: 18, cold: 0, wet: 0.5, coast: 0 };
}

// ── The planet of this visit ───────────────────────────────────
let here = null;
/** Set the planet of this visit (src/boot.js, with the one the worker made; before anything that reads it loads). */
export function setPlanet(p) { here = p; return p; }
export function thePlanet() { if (!here) throw new Error('No planet yet: setPlanet() comes first (src/boot.js)'); return here; }

// ── Reading it ─────────────────────────────────────────────────
const wx = [0, 0, 0], wy = [0, 0, 0];
/** A smooth reading (quadratic, no creases at the cells' edges) of a W x H grid at a latitude and longitude. Set `grid` first with aim(). */
let g0 = 0, g1 = 0, g2 = 0, h0 = 0, h1 = 0, h2 = 0;
export function aim(lat, lon, W, H) {
  const x = (lon + 180) / 360 * W, y = clamp((90 - lat) / 180 * H, 0.5, H - 0.5), i = Math.floor(x), j = Math.min(H - 1, Math.floor(y)), a = x - i, b = y - j;
  wx[0] = 0.5 * (1 - a) * (1 - a); wx[2] = 0.5 * a * a; wx[1] = 1 - wx[0] - wx[2]; wy[0] = 0.5 * (1 - b) * (1 - b); wy[2] = 0.5 * b * b; wy[1] = 1 - wy[0] - wy[2];
  g1 = ((i % W) + W) % W; g0 = g1 ? g1 - 1 : W - 1; g2 = g1 === W - 1 ? 0 : g1 + 1; h1 = j * W; h0 = j ? h1 - W : h1; h2 = j < H - 1 ? h1 + W : h1;
}
export const read = (f) => wy[0] * (wx[0] * f[h0 + g0] + wx[1] * f[h0 + g1] + wx[2] * f[h0 + g2]) + wy[1] * (wx[0] * f[h1 + g0] + wx[1] * f[h1 + g1] + wx[2] * f[h1 + g2]) + wy[2] * (wx[0] * f[h2 + g0] + wx[1] * f[h2 + g1] + wx[2] * f[h2 + g2]);

/** Köppen's class of a cell of the climate's grid. */
export function classOf(P, n) { const h = Math.max(0, P.elev2[n]) * LAPSE; return koppen(P.T.map((t) => t[n] - h), P.P.map((p) => p[n]), n < CW * CH / 2); }
export { TAU };
