// How a map's picture shows the ball: which spot of the picture a place on the ball has, and what place lies under a spot. In two
// ways. Flat, as the game has the land: each face of the ball a square, all angles true (core/fold.js), and laid out about the map's
// own middle, wherever on the ball that is, whatever the plane you walk on shows there just now. And as a globe, seen from
// far off. Between them the one curls up into the other, spot by spot (`curl`), so going out from the land to the whole ball
// nothing jumps.
//
// A place is `{ face, a, b }` as core/fold.js has it, or the way out to it from the ball's middle, `h`, a unit vector in
// home's own axes (x east at home, y south, z out of the ground there), which is also how the painted globe has it
// (world/globepaint.js). A spot of the picture is in pixels from its middle, x to the right and y down. North is up in both.
import { SIDE, BALL, HOME_AXES, PLANET, faceSquares, squareBeside, placedIn, placeIn, placeOfWay, outIn } from '../core/fold.js';

const HALF = SIDE / 2, RAD = Math.PI / 180, FACE = faceSquares(), E = 2e-4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// (the way to the north pole, and to where the equator crosses home's meridian; the way to 90 degrees east of that is x)
const POLE = HOME_AXES.map((A) => A[1]), HOME_LAT = PLANET.home.lat * RAD, EQUATOR = [0, Math.sin(HOME_LAT), Math.cos(HOME_LAT)];
export { POLE };

/** The way out to a place on the ball. */
export const outTo = (p, out) => outIn(FACE[p.face], p.a / HALF, p.b / HALF, out);
/** The place under a way out. */
export const placeUnder = (h) => placeOfWay([0, 1, 2].map((i) => h[0] * HOME_AXES[0][i] + h[1] * HOME_AXES[1][i] + h[2] * HOME_AXES[2][i]));
/** Latitude and longitude (degrees, east of home) of a way out, and the way out to them. */
export const degreesOf = (h) => ({ lat: Math.asin(clamp(dot(h, POLE), -1, 1)) / RAD, lon: Math.atan2(h[0], dot(h, EQUATOR)) / RAD });
export function outAt(lat, lon) { const s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), e = Math.sin(lon * RAD) * c, o = Math.cos(lon * RAD) * c; return [e + POLE[0] * s, EQUATOR[1] * o + POLE[1] * s, EQUATOR[2] * o + POLE[2] * s]; }
/** How far it is from one to another over the ball (m), and the ways along the shortest line between them, `n` steps of it. */
export const farBetween = (p, q) => BALL * Math.acos(clamp(dot(p, q), -1, 1));
export function between(p, q, n) {
  const g = Math.acos(clamp(dot(p, q), -1, 1)), s = Math.sin(g) || 1, out = [];
  for (let k = 0; k <= n; k++) { const t = k / n, u = g < 1e-6 ? 1 - t : Math.sin((1 - t) * g) / s, v = g < 1e-6 ? t : Math.sin(t * g) / s; out.push([0, 1, 2].map((i) => p[i] * u + q[i] * v)); }
  return out;
}

/**
 * What lies round a face, as a flat map with its middle there shows it: the face itself, the four beside it, and across
 * each corner, where three faces meet on the ball and the plane has room for four, one half of the square from the one side
 * and one from the other (`cut`: the line between them, [x, z, more], above 0 on its own side). There is sea round every corner, so nothing much is lost.
 */
const sheets = [];
function sheetOf(face) {
  if (sheets[face]) return sheets[face];
  const q = FACE[face], list = [{ q, cut: null }]; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) list.push({ q: squareBeside(q, i, j), cut: null });
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const down of [false, true]) { const m = down ? -1 : 1; list.push({ q: squareBeside(q, i, j, down), cut: [i * m, -j * m, (j * q.z - i * q.x) * m] }); }
  return (sheets[face] = list);
}
const own = (L, x, z) => !L.cut || L.cut[0] * x + L.cut[1] * z + L.cut[2] >= 0;

/**
 * Where a map looks: its middle (`place`, `h`, `lat`, `lon`), how large it shows the land there (`scale`: pixels to a metre on
 * the ball), and how far it has curled up into a globe (`curl`: 0 flat .. 1).
 */
export function mapEye() {
  const V = { place: { face: 0, a: 0, b: 0 }, h: [0, 0, 1], lat: 0, lon: 0, scale: 1, curl: 0, right: [1, 0, 0], up: [0, -1, 0], x: 0, z: 0, k: 1, c: 1, s: 0, list: sheetOf(0) };
  /** Look at a place (or, `h` given, at a way out). */
  V.look = (p, h = outTo(p)) => {
    const lat = Math.asin(clamp(dot(h, POLE), -1, 1)), lon = Math.atan2(h[0], dot(h, EQUATOR)), q = FACE[p.face], u = p.a / HALF, v = p.b / HALF, cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
    V.place = p; V.h = h; V.lat = lat / RAD; V.lon = lon / RAD; V.list = sheetOf(p.face); V.x = q.x + p.a; V.z = q.z + p.b;
    V.right = [co, -so * EQUATOR[1], -so * EQUATOR[2]]; V.up = POLE.map((n, i) => n * cl - sl * ((i ? 0 : so) + co * EQUATOR[i]));
    // (how the plane runs there: how many metres on the ball one of its metres is, and which way on it is north)
    const run = (du, dv) => { const m = outIn(q, clamp(u + du, -1, 1), clamp(v + dv, -1, 1)), w = outIn(q, clamp(u - du, -1, 1), clamp(v - dv, -1, 1)), d = (clamp(u + du, -1, 1) - clamp(u - du, -1, 1) + clamp(v + dv, -1, 1) - clamp(v - dv, -1, 1)) * HALF / BALL; return m.map((n, i) => (n - w[i]) / d); };
    const ax = run(E, 0), az = run(0, E), nx = dot(V.up, ax), nz = dot(V.up, az), l = Math.hypot(nx, nz) || 1; V.k = Math.hypot(...ax); V.c = -nz / l; V.s = -nx / l;
    return V;
  };
  V.lookAt = (lat, lon) => { const h = outAt(clamp(lat, -89, 89), lon); return V.look(placeUnder(h), h); };
  /** A spot of the flat map's own plane on the picture. */
  V.flat = (x, z) => { const m = V.scale * V.k, dx = (x - V.x) * m, dz = (z - V.z) * m; return { x: V.c * dx - V.s * dz, y: V.s * dx + V.c * dz }; };
  /** Where a place shows on the flat map: beyond a corner it may show in two squares, and the spot nearest the middle is meant (or nearest `to`); null if in none. */
  const flatOf = (p, to) => { let best = null, least = Infinity; for (const L of V.list) if (L.q.face === p.face) { const s = placedIn(L.q, p.a, p.b); if (!own(L, s.x, s.z)) continue; const f = V.flat(s.x, s.z), d = to ? Math.hypot(f.x - to.x, f.y - to.y) : Math.hypot(f.x, f.y); if (d < least) { least = d; best = f; } } return best; };
  /** Where a way out shows on the globe; `z` is how far it is turned toward you (below 0: on the far side). */
  V.ball = (h) => { const R = BALL * V.scale; return { x: dot(h, V.right) * R, y: -dot(h, V.up) * R, z: dot(h, V.h) }; };
  /** Where a place shows on the picture, or null where it does not. */
  V.at = (p, h, to) => {
    if (V.curl >= 1) { const b = V.ball(h || outTo(p)); return b.z > 0 ? b : null; }
    const f = flatOf(p, to); if (!f || V.curl <= 0) { if (f) f.z = 1; return f; }
    const b = V.ball(h || outTo(p)); return b.z > 0 ? { x: f.x + (b.x - f.x) * V.curl, y: f.y + (b.y - f.y) * V.curl, z: b.z } : null;
  };
  /** The place under a spot of the flat map, or null off its squares. */
  const underFlat = (x, y) => {
    const m = V.scale * V.k, px = V.x + (V.c * x + V.s * y) / m, pz = V.z + (V.c * y - V.s * x) / m;
    for (const L of V.list) { const { q } = L; if (Math.abs(px - q.x) <= HALF && Math.abs(pz - q.z) <= HALF && own(L, px, pz)) return placeIn(q, px, pz); }
    return null;
  };
  /** The place under a spot of the picture, with the way out to it (`h`); null beside the globe. */
  V.under = (x, y) => {
    if (V.curl >= 1) { const R = BALL * V.scale, u = x / R, v = -y / R, w = 1 - u * u - v * v; if (w <= 0) return null; const t = Math.sqrt(w), h = [0, 1, 2].map((i) => V.right[i] * u + V.up[i] * v + V.h[i] * t); return Object.assign(placeUnder(h), { h }); }
    let fx = x, fy = y, p = underFlat(x, y); if (!p) return null; let h = outTo(p);
    if (V.curl > 0) for (let n = 0; n < 12; n++) { const b = V.ball(h), ex = x - (fx + (b.x - fx) * V.curl), ey = y - (fy + (b.y - fy) * V.curl); if (Math.abs(ex) + Math.abs(ey) < 0.05) break; fx += ex; fy += ey; p = underFlat(fx, fy); if (!p) return null; h = outTo(p); }
    return Object.assign(p, { h });
  };
  /** The spots of the picture's own grid while it is not wholly a globe: where a spot `x`, `y` of the flat map has curled to, and the way out there. */
  V.curled = (x, y) => { const p = underFlat(x, y); if (!p) return null; const h = outTo(p); if (V.curl <= 0) return { x, y, h }; const b = V.ball(h); return { x: x + (b.x - x) * V.curl, y: y + (b.y - y) * V.curl, h }; };
  /** Move the map (or turn the globe) so that a way out comes to lie under a spot of the picture. */
  V.bring = (h, x, y) => {
    if (V.curl >= 0.5) { // (which way to hold the globe: first the latitude, from how high the spot stands on it, then the longitude)
      const R = BALL * V.scale; let u = x / R, v = -y / R; const r = Math.hypot(u, v); if (r > 0.985) { u *= 0.985 / r; v *= 0.985 / r; } const w = Math.sqrt(1 - u * u - v * v), g = degreesOf(h), m = Math.hypot(v, w), n = Math.sin(g.lat * RAD) / m;
      const lat = clamp((Math.asin(clamp(n, -1, 1)) - Math.atan2(v, w)) / RAD, -88, 88); V.lookAt(lat, g.lon - Math.atan2(u, w * Math.cos(lat * RAD) - v * Math.sin(lat * RAD)) / RAD); if (V.curl >= 1) return;
    }
    // (flat, or curling: go by as much as it is off. Near a pole the map turns as it goes, north being up, so a step that makes it worse is taken back and a smaller one tried)
    const place = placeUnder(h), off = () => { const p = V.at(place, h, { x, y }); return p ? [p.x - x, p.y - y, Math.abs(p.x - x) + Math.abs(p.y - y)] : [0, 0, Infinity]; }; let e = off(), s = 1;
    for (let n = 0; n < 12 && e[2] > 0.1 && s > 0.02; n++) { const at = V.place, was = V.h, to = underFlat(e[0] * s, e[1] * s); if (!to) return; V.look(to); const now = off(); if (now[2] < e[2]) { e = now; s = Math.min(1, s * 2); } else { V.look(at, was); s *= 0.4; } }
  };
  /** The squares the flat map shows, each with the way its own metres (`a`, `b` from the face's middle) lie on the picture: `{ face, cut, m: [xx, yx, xy, yy, x, y] }` (as a canvas's setTransform has it). */
  V.squares = () => V.list.map(({ q, cut }) => { const o = placedIn(q, 0, 0), i = placedIn(q, 1, 0), j = placedIn(q, 0, 1), p = V.flat(o.x, o.z), u = V.flat(i.x, i.z), v = V.flat(j.x, j.z); return { face: q.face, q, cut, m: [u.x - p.x, u.y - p.y, v.x - p.x, v.y - p.y, p.x, p.y] }; });
  return V.look(V.place);
}
