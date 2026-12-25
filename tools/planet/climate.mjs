// The climate of a globe, by Earth's own rules, from its land alone (docs/earth-study.md).
// A grid of W x H cells; everything in degrees, so an 80 km planet and Earth work alike. Heights in Earth metres.
export const W = 360, H = 180, TAU = Math.PI * 2, RAD = Math.PI / 180, TILT = 23.4;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const latOf = (j) => 90 - (j + 0.5) * 180 / H, lonOf = (i) => (i + 0.5) * 360 / W - 180;
const E = globalThis.process ? process.env : {}, RETURN = +(E.RETURN || 0.32), WET = +(E.WET || 3400), FLOOR = +(E.FLOOR || 0.006), DRAW = +(E.DRAW || 0.6), LEE = +(E.LEE || 0.7);
const at = (i, j) => clamp(j, 0, H - 1) * W + ((i % W) + W) % W;
function sample(f, x, y) { y = clamp(y, 0, H - 1.001); const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j; return (f[at(i, j)] * (1 - u) + f[at(i + 1, j)] * u) * (1 - v) + (f[at(i, j + 1)] * (1 - u) + f[at(i + 1, j + 1)] * u) * v; }
/** Averages over about r degrees, true distance: wider in longitude toward the poles. */
function blur(f, r) {
  let a = Float32Array.from(f);
  for (let p = 0; p < 2; p++) {
    const b = new Float32Array(W * H), c = new Float32Array(W * H);
    for (let j = 0; j < H; j++) { const n = Math.min(80, Math.round(r / Math.max(0.12, Math.cos(latOf(j) * RAD)))); let s = 0; for (let k = -n; k <= n; k++) s += a[at(k, j)]; for (let i = 0; i < W; i++) { b[at(i, j)] = s / (2 * n + 1); s += a[at(i + n + 1, j)] - a[at(i - n, j)]; } }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (let k = -r; k <= r; k++) s += b[at(i, j + k)]; c[at(i, j)] = s / (2 * r + 1); }
    a = c;
  }
  return a;
}
/** The three belts of wind each side of the equator, moved by the sun: { u east, v north, rise }. */
export function belts(lat, shift) {
  const p = lat - shift * (1 - smooth(20, 80, Math.abs(lat))), a = Math.abs(p) * RAD, s = Math.sign(p) || 1, k = Math.sin(6 * a);
  return { u: -k, v: -0.45 * k * s, rise: Math.cos(6 * a) };
}
/** `land` (1 or 0) and `elev` (m) in, twelve months of temperature, rain and wind out. Month 0 is January. */
export function climate(land, elev) {
  const N = W * H, T = [], P = [], U = [], V = [], inland = blur(land, 7), relief = blur(elev, 1), cont = new Float32Array(N), cur = new Float32Array(N);
  for (let n = 0; n < N; n++) cont[n] = land[n] * smooth(0.3, 0.98, inland[n]);
  // Ocean currents: the great gyres carry warm water poleward along the east coasts and cold water back along the west coasts
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (land[at(i, j)]) continue; let e = 99, w = 99; const q = Math.max(0.2, Math.cos(latOf(j) * RAD));
    for (let k = 1; k * q < 14; k++) { if (e > 90 && land[at(i + k, j)]) e = k * q; if (w > 90 && land[at(i - k, j)]) w = k * q; }
    const a = Math.abs(latOf(j)), warm = smooth(5, 14, a) * (1 - smooth(34, 44, a)), cool = smooth(42, 50, a) * (1 - smooth(66, 74, a));
    const nearE = e < 90 ? 1 - e / 14 : 0, nearW = w < 90 ? 1 - w / 14 : 0;
    cur[at(i, j)] = 7 * (warm * (0.6 * nearW - nearE) + cool * (0.8 * nearE - 0.7 * nearW));
  }
  const curNear = blur(cur, 2);
  for (let m = 0; m < 12; m++) {
    const t = new Float32Array(N), u = new Float32Array(N), v = new Float32Array(N), sun = (lag) => Math.sin((m - 3 + 0.3 - lag) / 12 * TAU), shift = 9 * sun(1);
    for (let j = 0; j < H; j++) { const lat = latOf(j), s = Math.abs(Math.sin(lat * RAD)), mean = 27.5 - 47 * s ** 3, sg = Math.sign(lat);
      for (let i = 0; i < W; i++) { const n = at(i, j), c = cont[n];
        t[n] = mean + sg * s ** 1.15 * ((4 + 3 * land[n]) * (1 - c) * sun(1.8) + 25 * c * sun(0.9)) + curNear[n] * 1.6 + c * 3 * (1 - s) - (land[n] ? 0.0065 * Math.max(0, elev[n]) : 0); } }
    // Monsoon: land warmer than the sea about it draws the air in, colder land sends it out
    const warm = new Float32Array(N); for (let j = 0; j < H; j++) { const lat = latOf(j), k = Math.sign(lat) * Math.abs(Math.sin(lat * RAD)) ** 0.5; for (let i = 0; i < W; i++) { const n = at(i, j); warm[n] = cont[n] * (k * sun(0.9) * 14 + 3); } }
    const low = blur(warm, 5);
    for (let j = 0; j < H; j++) { const b = belts(latOf(j), shift), q = Math.max(0.25, Math.cos(latOf(j) * RAD)); for (let i = 0; i < W; i++) { const n = at(i, j);
      u[n] = b.u + 0.55 * (low[at(i + 2, j)] - low[at(i - 2, j)]) / (4 * q); v[n] = b.v + 0.55 * (low[at(i, j - 2)] - low[at(i, j + 2)]) / 4; } }
    // Water in the air: taken up from warm sea, carried by the wind, dropped where air rises
    const hold = new Float32Array(N), drop = new Float32Array(N), sink = new Float32Array(N);
    for (let j = 0; j < H; j++) { const lat = latOf(j), b = belts(lat, shift), q = Math.max(0.2, Math.cos(lat * RAD)); for (let i = 0; i < W; i++) { const n = at(i, j), s = Math.hypot(u[n], v[n]) + 0.15;
      const sea = land[n] ? t[n] + 0.0065 * Math.max(0, elev[n]) : t[n]; hold[n] = Math.exp(0.062 * (sea - 27)) * Math.exp(-Math.max(0, relief[n]) / 2600);
      const climb = (u[n] * (relief[at(i + 1, j)] - relief[at(i - 1, j)]) / (2 * q) + v[n] * (relief[at(i, j - 1)] - relief[at(i, j + 1)]) / 2) / s;
      const draw = clamp((low[n] - 3) / 9, -0.6, 1) * (Math.abs(lat) < 42 ? 1 : 0.4), front = smooth(33, 46, Math.abs(lat)) * (1 - smooth(68, 85, Math.abs(lat)));
      const r = b.rise + draw * DRAW + curNear[n] * 0.18; // (cold water below keeps the air from rising)
      drop[n] = clamp(FLOOR + 0.10 * smooth(-0.35, 1, r) + 0.055 * front + 0.00016 * Math.max(0, climb) * 1.4, 0.004, 0.4) * (1 - LEE * smooth(-10, -150, climb)); sink[n] = s; } }
    const mix = Array.from({ length: H }, (_, j) => { const a = Math.abs(latOf(j)); return 0.06 + 0.24 * smooth(24, 42, a) * (1 - smooth(72, 85, a)); });
    let w = new Float32Array(N); for (let n = 0; n < N; n++) w[n] = land[n] ? hold[n] * 0.3 : hold[n];
    for (let k = 0; k < 90; k++) { const x = new Float32Array(N); for (let j = 0; j < H; j++) { const q = Math.max(0.2, Math.cos(latOf(j) * RAD)); for (let i = 0; i < W; i++) { const n = at(i, j), s = sink[n];
      const e = mix[j]; /* (passing storms stir the air of the middle lands) */ let a = sample(w, i - u[n] / s / q, j + v[n] / s) * (1 - e) + e * 0.25 * (sample(w, i - 4 / q, j) + sample(w, i + 4 / q, j) + sample(w, i, j - 4) + sample(w, i, j + 4)); a -= a * drop[n] * (land[n] ? RETURN : 1); /* (plants give most of it back to the air) */ if (!land[n]) a += (hold[n] - a) * 0.16; x[n] = Math.min(a, hold[n] * 1.15); } } w = x; }
    const p = new Float32Array(N); for (let n = 0; n < N; n++) p[n] = w[n] * drop[n] * WET;
    T.push(t); P.push(blur(p, 1)); U.push(u); V.push(v);
  }
  return { T, P, U, V, cont };
}
/** Köppen's classes as Peel (2007) gives them, for a cell. */
export function koppen(C, n, lat) {
  const t = C.T.map((a) => a[n]), p = C.P.map((a) => a[n]), hot = Math.max(...t), cold = Math.min(...t), mat = t.reduce((a, b) => a + b) / 12, map = p.reduce((a, b) => a + b);
  if (hot < 10) return hot < 0 ? 'EF' : 'ET';
  const sum = lat > 0 ? [3, 4, 5, 6, 7, 8] : [9, 10, 11, 0, 1, 2], win = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter((m) => !sum.includes(m)), ps = sum.map((m) => p[m]), pw = win.map((m) => p[m]), share = ps.reduce((a, b) => a + b) / map;
  const dry = 10 * (2 * mat + (share > 0.7 ? 28 : share < 0.3 ? 0 : 14)); if (map < dry) return (map < dry / 2 ? 'BW' : 'BS') + (mat >= 18 ? 'h' : 'k');
  const least = Math.min(...p); if (cold >= 18) return least >= 60 ? 'Af' : least >= 100 - map / 25 ? 'Am' : 'Aw';
  const rain = Math.min(...ps) < 40 && Math.min(...ps) < Math.max(...pw) / 3 ? 's' : Math.min(...pw) < Math.max(...ps) / 10 ? 'w' : 'f', m10 = t.filter((x) => x > 10).length;
  return (cold > 0 ? 'C' : 'D') + rain + (hot >= 22 ? 'a' : m10 >= 4 ? 'b' : 'c');
}
