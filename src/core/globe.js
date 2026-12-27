// A planet's land from a seed, by plates (docs/earth-study.md): the crust is cut into plates that
// drift. Where two press together they are joined, and mountains rise at the seam (broad highlands where
// both carry land, a narrow range where a sea floor dives under); everywhere else the sea lies between
// them, as the Atlantic does, so each plate has a land of its own. How far the lands have come apart the
// seed says too: one planet has a single great land and a few small ones, another seven, and none of it
// is set. Heights are Earth metres; the sea lies at 0. Knows nothing of the game (it runs in a worker).
const TAU = Math.PI * 2, RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rngOf = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The middle of row `j` (degrees north) and of column `i` (degrees east) of a W x H grid. */
export const rowLat = (j, H) => 90 - (j + 0.5) * 180 / H, colLon = (i, W) => (i + 0.5) * 360 / W - 180;
/** The way out from the planet's middle at a latitude and longitude: y is the north pole. */
export const outAt = (lat, lon) => { const a = lat * RAD, b = lon * RAD, c = Math.cos(a); return [c * Math.cos(b), Math.sin(a), c * Math.sin(b)]; };

/** How high the ground stands by nothing but how far inside the land's edge it is (`c`, as `shore` below: above 0 land, below 0 the sea's floor), before mountains, m: a large land's middle is a broad, low plain. */
export const seat = (c) => (c > 0 ? 120 + 600 * smooth(0, 0.5, c) : -4200 * smooth(0, 0.16, -c) - 40);
/**
 * The sea between two plates: how deep the crust sinks there (in its own measure, in which lands stand 0.1 to 0.5 above the shore), how far to either side of the seam (degrees), and how much wider or narrower
 * than that along it (straits, and now and then a neck of land); how far bays and capes, and smaller coves, reach over the line (degrees). And from which speed on: `apart` is that of two plates that part so fast
 * that there is sea between them on a planet whose lands have only begun to drift, `far` the same where they have long been at it (below 0: also between plates that press together a little), `more` from there to where the sea is whole.
 */
const SEA = { deep: 0.45, wide: 7, vary: 1.6, bays: 14, coves: 8, apart: 0.1, far: -1.3, more: 0.8 };

/** The land of a seed on W x H cells: `elev` (m, below 0 the sea's floor), `shore` (how far inside the land's edge a cell is: above 0 land, below 0 sea, changing slowly, so that finer noise can wander the coast), `plates` (how many), `share` (of the globe that is land), `fire` (the cells of its volcanoes), `line` (how far bays and capes reach over a coast there, degrees). */
export function globe(seed, W, H) {
  const R = rngOf(Math.imul(seed, 7919) + 186), /* (any number would do: this one deals world 1, where the tests are, a mild home and a whole journey) */ sd = Math.imul(seed, 97), K = (2147483647 ^ sd) | 0;
  const h3 = (x, y, z) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, K)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const f = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = f(x - i), v = f(y - j), w = f(z - k);
    const a0 = h3(i, j, k), a1 = h3(i, j + 1, k), b0 = h3(i, j, k + 1), b1 = h3(i, j + 1, k + 1);
    const p = a0 + (h3(i + 1, j, k) - a0) * u, q = a1 + (h3(i + 1, j + 1, k) - a1) * u, r = b0 + (h3(i + 1, j, k + 1) - b0) * u, s = b1 + (h3(i + 1, j + 1, k + 1) - b1) * u;
    const c = p + (q - p) * v, d = r + (s - r) * v; return c + (d - c) * w;
  };
  const fbm = (x, y, z, q, o = 5) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { s += a * noise(x * q + 37 * k, y * q - 11 * k, z * q + 5 * k); t += a; a *= 0.5; q *= 2; } return s / t - 0.5; };
  const dir = () => { const z = R() * 2 - 1, a = R() * TAU, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; };
  const plates = Array.from({ length: 7 + Math.floor(R() * 10) }, () => { const ax = dir(), sp = 0.4 + R(); return { p: dir(), w: ax.map((v) => v * sp), crust: R() < 0.55 ? 0.12 + R() * 0.2 : -0.14 }; });
  const from = SEA.apart + (SEA.far - SEA.apart) * rngOf(Math.imul(seed, 104729) + 77)(); // (how far the lands have come apart: a throw of its own)
  const N = W * H, crust = new Float32Array(N), lift = new Float32Array(N), dive = new Float32Array(N), rift = new Float32Array(N), open = new Float32Array(N), line = new Float32Array(N), n0 = plates.length, turn = new Float64Array(n0), order4 = [0, 1, 2, 3], near = new Float64Array(4);
  // how fast plate A and plate B close (above 0) or part, at a place `p` of the ball: dot(p, closing[A][B])
  const closing = plates.map((A) => plates.map((B) => { const e = B.p.map((v, k) => v - A.p[k]), l = Math.hypot(e[0], e[1], e[2]) || 1; return cross(e, A.w.map((v, k) => (v - B.w[k]) / l)); }));
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = j * W + i, p = outAt(rowLat(j, H), colLon(i, W)), [x, y, z] = p;
    const q = [x + 0.5 * fbm(x, y, z, 2.1), y + 0.5 * fbm(y, z, x, 2.1), z + 0.5 * fbm(z, x, y, 2.1)], l = Math.hypot(q[0], q[1], q[2]); q[0] /= l; q[1] /= l; q[2] /= l;
    // how far each plate's middle lies (the way there bent by noise, so their edges wander), and the four nearest
    let least = 999; for (let k = 0; k < n0; k++) { turn[k] = Math.acos(clamp(dot(q, plates[k].p), -1, 1)) / RAD; least = Math.min(least, turn[k]); }
    let has = 0, sum = 0, all = 0; for (let k = 0; k < n0; k++) { const w = Math.exp((least - turn[k]) / 10); sum += w * plates[k].crust; all += w; if (has < 4) { order4[has++] = k; } else { let far = 0; for (let m = 1; m < 4; m++) if (turn[order4[m]] > turn[order4[far]]) far = m; if (turn[k] < turn[order4[far]]) order4[far] = k; } }
    crust[n] = sum / all + fbm(x, y, z, 1.7) * 0.75 + fbm(x, y, z, 6) * 0.22;
    // where two of them meet: how fast they close or part there. Every pair has its share by how near it is, so nothing jumps where three meet
    line[n] = SEA.bays * fbm(y + 3, z - 8, x + 1, 4, 2) + SEA.coves * fbm(z - 3, x + 7, y + 5, 8, 3); const wide = SEA.wide * Math.max(0.15, 1 + SEA.vary * fbm(x + 9, y - 4, z + 2, 2.6, 3));
    let whole = 0; for (let k = 0; k < 4; k++) whole += near[k] = Math.exp((least - turn[order4[k]]) / 2.5);
    for (let u = 0; u < 4; u++) for (let v = u + 1; v < 4; v++) {
      const A = plates[order4[u]], B = plates[order4[v]], share = ((near[u] + near[v]) / whole) ** 2; if (share < 0.02) continue;
      const d = (turn[order4[u]] - turn[order4[v]]) / 2, push = dot(p, closing[order4[u]][order4[v]]); // (above 0: they close)
      const lands = A.crust > 0 && B.crust > 0, up = share * smooth(0.15, 1.1, push) * Math.exp(-((d / (lands ? 6 : 3.5)) ** 2)); // (two lands meeting make broad highlands, a sea's floor diving under a land a narrow range)
      lift[n] += up; if (!lands) dive[n] += up; rift[n] += share * smooth(0.3, 0.9, -push) * Math.exp(-((d / 1.6) ** 2)); open[n] += share * smooth(from, from + SEA.more, -push) * Math.exp(-(((d + line[n]) / wide) ** 2));
    }
  }
  for (let n = 0; n < N; n++) crust[n] -= SEA.deep * Math.min(1, open[n]);
  // the sea fills it to where the seed's share of the globe stays dry
  const share = 0.24 + R() * 0.16, order = Array.from(crust.keys()).sort((a, b) => crust[b] - crust[a]), row = Float64Array.from({ length: H }, (_, j) => Math.cos(rowLat(j, H) * RAD));
  let area = 0, all = 0, sea = 0; for (let j = 0; j < H; j++) all += row[j] * W;
  for (const n of order) { area += row[Math.floor(n / W)]; if (area > share * all) { sea = crust[n]; break; } }
  const elev = new Float32Array(N), shore = new Float32Array(N), fire = [];
  for (let n = 0; n < N; n++) {
    const c = crust[n] - sea, [x, y, z] = outAt(rowLat(Math.floor(n / W), H), colLon(n % W, W)), ridge = 1 - Math.abs(fbm(x, y, z, 9, 3)) * 4, up = Math.min(1.1, lift[n]), ashore = smooth(-0.09, -0.02, c);
    let h = seat(c) + (c > 0 ? 500 * fbm(x, y, z, 5) : 0);
    h += up * (3600 * (0.55 + 0.45 * ridge) * ashore + 4300 * (0.5 + 0.62 * smooth(0.68, 0.82, ridge)) * (1 - ashore)); // (out at sea: a chain of islands)
    if (c > 0) h -= 500 * rift[n];
    if (c > 0 && h < 20) h = 20; elev[n] = h; shore[n] = h > 0 ? clamp(Math.max(c, 0.03 + h / 9000), 0.02, 0.6) : clamp(c, -0.6, -0.02);
    if (h > 0 && dive[n] > 0.33 && R() < 0.05) fire.push(n);
  }
  return { elev, shore, plates: plates.length, share, fire, line };
}

/** The pieces of land that hang together, largest first: `{ id, area (share of the globe), lat, lon (its middle), cells }`; and `of`, for every cell, the piece it is on or lies nearest to (its place in the list). */
export function lands(elev, W, H) {
  const N = W * H, mark = new Int16Array(N).fill(-1), list = [], around = (n) => { const j = Math.floor(n / W), i = n - j * W, o = [j * W + (i + 1) % W, j * W + (i - 1 + W) % W]; if (j > 0) o.push(n - W); if (j < H - 1) o.push(n + W); return o; };
  for (let s = 0; s < N; s++) {
    if (elev[s] <= 0 || mark[s] >= 0) continue;
    const id = list.length, stack = [s], c = [0, 0, 0]; let a = 0, cells = 0; mark[s] = id;
    while (stack.length) { const n = stack.pop(), j = Math.floor(n / W), lat = rowLat(j, H), w = Math.cos(lat * RAD), p = outAt(lat, colLon(n - j * W, W)); a += w; cells++; for (let k = 0; k < 3; k++) c[k] += p[k] * w; for (const m of around(n)) if (elev[m] > 0 && mark[m] < 0) { mark[m] = id; stack.push(m); } }
    const l = Math.hypot(c[0], c[1], c[2]) || 1; list.push({ id, area: a / (N * 2 / Math.PI), cells, lat: Math.asin(c[1] / l) / RAD, lon: Math.atan2(c[2], c[0]) / RAD });
  }
  const order = list.slice().sort((a, b) => b.area - a.area), place = new Int16Array(list.length); order.forEach((L, k) => { place[L.id] = k; });
  const of = new Int16Array(N); let edge = []; for (let n = 0; n < N; n++) { of[n] = mark[n] >= 0 ? place[mark[n]] : -1; if (mark[n] >= 0) edge.push(n); }
  while (edge.length) { const next = []; for (const n of edge) for (const m of around(n)) if (of[m] < 0) { of[m] = of[n]; next.push(m); } edge = next; }
  order.forEach((L, k) => { L.id = k; });
  return { list: order, of };
}
