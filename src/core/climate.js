// The climate of a globe, by Earth's own rules, from its land alone (docs/earth-study.md): the sun
// warms the equator most, the middle of a continent swings between hot and cold, warm land draws the
// wind in, the winds run in belts, and rain falls where air rises: over warmth, at the storm fronts,
// and on the side of a range the wind comes from.
//
// A grid of W x H cells, everything in degrees, so an 80 km planet and Earth work alike. Heights are
// Earth metres (100 m in the game are 1.5 km on Earth). It knows nothing of the game, so it runs in a
// worker (core/planet.worker.js), in node (tools/planet/map.mjs puts it to the test on Earth itself)
// or on the page.
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** How much of the rain on land goes up again from its plants; rain (mm a month) for each unit dropped; what falls anywhere; how much warm land adds to rising air; how dry the lee of a range is. (Found by trying them on Earth.) */
const RETURN = 0.32, WET = 3400, FLOOR = 0.006, DRAW = 0.6, LEE = 0.7;
/** How fast air cools with height (degrees C for each Earth metre). */
export const LAPSE = 0.0065;

/** The three belts of wind each side of the equator, moved by the sun: { u east, v north, rise }. */
export function belts(lat, shift) {
  const p = lat - shift * (1 - smooth(20, 80, Math.abs(lat))), a = Math.abs(p) * RAD, s = Math.sign(p) || 1, k = Math.sin(6 * a);
  return { u: -k, v: -0.45 * k * s, rise: Math.cos(6 * a) };
}

/**
 * `land` (0..1) and `elev` (m) in, on W x H cells, row 0 at the north pole; out, for each of twelve
 * months (0 is January): `T` the warmth at sea level (degrees C: take LAPSE off for height), `P` rain
 * (mm), `U` and `V` the wind to the east and to the north; and `cont`, how far inland each cell is.
 */
export function climate(land, elev, W, H) {
  const N = W * H, D = 360 / W; // (D: degrees to a cell)
  const lat = Float64Array.from({ length: H }, (_, j) => 90 - (j + 0.5) * 180 / H), cosLat = lat.map((a) => Math.cos(a * RAD));
  const at = (i, j) => (j < 0 ? 0 : j >= H ? H - 1 : j) * W + ((i % W) + W) % W;
  /** Averages over about `r` degrees, true distance: wider in longitude toward the poles. */
  const blur = (f, r) => {
    let a = Float32Array.from(f); const rj = Math.round(r / D); if (!rj) return a;
    for (let pass = 0; pass < 2; pass++) {
      const b = new Float32Array(N), c = new Float32Array(N);
      for (let j = 0; j < H; j++) {
        const n = Math.min(Math.floor(W * 0.22), Math.round(r / D / Math.max(0.12, cosLat[j]))), o = j * W; let s = 0;
        for (let k = -n; k <= n; k++) s += a[o + ((k % W) + W) % W];
        for (let i = 0; i < W; i++) { b[o + i] = s / (2 * n + 1); s += a[o + (i + n + 1) % W] - a[o + (i - n + W) % W]; }
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (let k = -rj; k <= rj; k++) s += b[at(i, j + k)]; c[j * W + i] = s / (2 * rj + 1); }
      a = c;
    }
    return a;
  };
  const T = [], P = [], U = [], V = [], inland = blur(land, 7), relief = blur(elev, 1), cont = new Float32Array(N), cur = new Float32Array(N);
  for (let n = 0; n < N; n++) cont[n] = land[n] * smooth(0.3, 0.98, inland[n]);
  // Ocean currents: the great gyres carry warm water poleward along the east coasts and cold water back along the west coasts
  for (let j = 0; j < H; j++) {
    const q = Math.max(0.2, cosLat[j]) * D, a = Math.abs(lat[j]), warm = smooth(5, 14, a) * (1 - smooth(34, 44, a)), cool = smooth(42, 50, a) * (1 - smooth(66, 74, a));
    for (let i = 0; i < W; i++) {
      if (land[j * W + i] > 0.5) continue; let e = 99, w = 99;
      for (let k = 1; k * q < 14; k++) { if (e > 90 && land[at(i + k, j)] > 0.5) e = k * q; if (w > 90 && land[at(i - k, j)] > 0.5) w = k * q; }
      const nearE = e < 90 ? 1 - e / 14 : 0, nearW = w < 90 ? 1 - w / 14 : 0;
      cur[j * W + i] = 7 * (warm * (0.6 * nearW - nearE) + cool * (0.8 * nearE - 0.7 * nearW));
    }
  }
  const curNear = blur(cur, 2);
  // (what one step of the wind does: a step is a cell, so on a coarser grid it does as much as several on a fine one)
  const steps = Math.round(90 / D), take = 1 - (1 - 0.16) ** D, two = Math.max(1, Math.round(2 / D)), four = 4 / D;
  const mix = Float64Array.from(lat, (l) => 1 - (1 - (0.06 + 0.24 * smooth(24, 42, Math.abs(l)) * (1 - smooth(72, 85, Math.abs(l))))) ** D);
  for (let m = 0; m < 12; m++) {
    const t = new Float32Array(N), u = new Float32Array(N), v = new Float32Array(N), sun = (lag) => Math.sin((m - 3 + 0.3 - lag) / 12 * TAU), shift = 9 * sun(1);
    for (let j = 0; j < H; j++) {
      const s = Math.abs(Math.sin(lat[j] * RAD)), mean = 27.5 - 47 * s ** 3, swing = Math.sign(lat[j]) * s ** 1.15, sea = sun(1.8), ground = sun(0.9);
      for (let i = 0; i < W; i++) { const n = j * W + i, c = cont[n]; t[n] = mean + swing * ((4 + 3 * land[n]) * (1 - c) * sea + 25 * c * ground) + curNear[n] * 1.6 + c * 3 * (1 - s); }
    }
    // Monsoon: land warmer than the sea about it draws the air in, colder land sends it out
    const warm = new Float32Array(N);
    for (let j = 0; j < H; j++) { const k = (Math.sign(lat[j]) * Math.abs(Math.sin(lat[j] * RAD)) ** 0.5) * sun(0.9) * 14 + 3; for (let i = 0; i < W; i++) warm[j * W + i] = cont[j * W + i] * k; }
    const low = blur(warm, 5);
    // Water in the air: taken up from warm sea, carried by the wind, dropped where air rises
    const hold = new Float32Array(N), drop = new Float32Array(N), keep = new Float32Array(N), fromX = new Float32Array(N), fromY = new Float32Array(N);
    for (let j = 0; j < H; j++) {
      const b = belts(lat[j], shift), q = Math.max(0.2, cosLat[j]), q2 = Math.max(0.25, cosLat[j]), al = Math.abs(lat[j]), front = smooth(33, 46, al) * (1 - smooth(68, 85, al)), pull = al < 42 ? 1 : 0.4;
      for (let i = 0; i < W; i++) {
        const n = j * W + i;
        u[n] = b.u + 0.55 * (low[at(i + two, j)] - low[at(i - two, j)]) / (2 * two * D * q2); v[n] = b.v + 0.55 * (low[at(i, j - two)] - low[at(i, j + two)]) / (2 * two * D);
        const s = Math.hypot(u[n], v[n]) + 0.15;
        hold[n] = Math.exp(0.062 * (t[n] - 27)) * Math.exp(-Math.max(0, relief[n]) / 2600);
        const climb = (u[n] * (relief[at(i + 1, j)] - relief[at(i - 1, j)]) / (2 * D * q) + v[n] * (relief[at(i, j - 1)] - relief[at(i, j + 1)]) / (2 * D)) / s;
        const r = b.rise + clamp((low[n] - 3) / 9, -0.6, 1) * pull * DRAW + curNear[n] * 0.18; // (cold water below keeps the air from rising)
        drop[n] = clamp(FLOOR + 0.10 * smooth(-0.35, 1, r) + 0.055 * front + 0.00016 * Math.max(0, climb) * 1.4, 0.004, 0.4) * (1 - LEE * smooth(-10, -150, climb));
        keep[n] = (1 - drop[n] * (1 - (1 - RETURN) * land[n])) ** D; // (plants give most of it back to the air)
        fromX[n] = i - u[n] / s / q; fromY[n] = clamp(j + v[n] / s, 0, H - 1.001);
      }
    }
    let w = new Float32Array(N), x = new Float32Array(N);
    for (let n = 0; n < N; n++) w[n] = hold[n] * (1 - 0.7 * land[n]);
    for (let k = 0; k < steps; k++) {
      for (let j = 0; j < H; j++) {
        const o = j * W, e = mix[j], out = four / Math.max(0.2, cosLat[j]), oi = Math.floor(out), of = out - oi, up = at(0, j - Math.round(four)), dn = at(0, j + Math.round(four));
        for (let i = 0; i < W; i++) {
          const n = o + i, fx = fromX[n], fy = fromY[n], i0 = Math.floor(fx), j0 = Math.floor(fy), a = fx - i0, b = fy - j0, ia = ((i0 % W) + W) % W, ib = ia + 1 === W ? 0 : ia + 1, r0 = j0 * W, r1 = r0 + W;
          let g = (w[r0 + ia] * (1 - a) + w[r0 + ib] * a) * (1 - b) + (w[r1 + ia] * (1 - a) + w[r1 + ib] * a) * b;
          // (passing storms stir the air of the middle lands)
          const l0 = (i - oi + 4 * W) % W, l1 = (l0 - 1 + W) % W, h0 = (i + oi) % W, h1 = (h0 + 1) % W;
          g = g * (1 - e) + e * 0.25 * (w[o + l0] * (1 - of) + w[o + l1] * of + w[o + h0] * (1 - of) + w[o + h1] * of + w[up + i] + w[dn + i]);
          g *= keep[n]; if (land[n] < 1) g += (hold[n] - g) * take * (1 - land[n]);
          x[n] = Math.min(g, hold[n] * 1.15);
        }
      }
      const y = w; w = x; x = y;
    }
    const p = new Float32Array(N); for (let n = 0; n < N; n++) p[n] = w[n] * drop[n] * WET;
    T.push(t); P.push(blur(p, 1)); U.push(u); V.push(v);
  }
  return { T, P, U, V, cont };
}

/** Köppen's classes as Peel (2007) gives them, from twelve months of warmth `t` (at the place's own height) and rain `p`, north or south of the equator. */
export function koppen(t, p, north) {
  const hot = Math.max(...t), cold = Math.min(...t), mat = t.reduce((a, b) => a + b) / 12, map = p.reduce((a, b) => a + b);
  if (hot < 10) return hot < 0 ? 'EF' : 'ET';
  const sum = north ? [3, 4, 5, 6, 7, 8] : [9, 10, 11, 0, 1, 2], win = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter((m) => !sum.includes(m)), ps = sum.map((m) => p[m]), pw = win.map((m) => p[m]), share = ps.reduce((a, b) => a + b) / map;
  const dry = 10 * (2 * mat + (share > 0.7 ? 28 : share < 0.3 ? 0 : 14)); if (map < dry) return (map < dry / 2 ? 'BW' : 'BS') + (mat >= 18 ? 'h' : 'k');
  const least = Math.min(...p); if (cold >= 18) return least >= 60 ? 'Af' : least >= 100 - map / 25 ? 'Am' : 'Aw';
  const rain = Math.min(...ps) < 40 && Math.min(...ps) < Math.max(...pw) / 3 ? 's' : Math.min(...pw) < Math.max(...ps) / 10 ? 'w' : 'f', m10 = t.filter((x) => x > 10).length;
  return (cold > 0 ? 'C' : 'D') + rain + (hot >= 22 ? 'a' : m10 >= 4 ? 'b' : 'c');
}
