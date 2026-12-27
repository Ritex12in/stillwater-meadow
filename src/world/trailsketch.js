// The trails of a piece of the map (ui/maptrails.js draws them), as lines on its face of the ball. The helper beside the page finds them (core/beside.worker.js, asked by world/landahead.js): on land nobody has asked
// about yet finding a trail takes from some milliseconds to some seconds, and then it is known.
import { spotOf, squareAt, placeIn } from '../core/fold.js';
import { trailsNear } from '../core/shape.js';

/** How far a line may lie from the trail itself (m): a map wants no more, and it is drawn all the quicker. */
const OFF = 1.6, PARTS = 9;
/**
 * Look for them, one part of nine at a time, so that whoever asks can do something else between: true when all have been found, and then `q.pts` holds them: a, b, a, b … (m from the face's middle), each line ended by two NaN.
 * `q`: { f, a, b, w, h }, the face, the piece's corner on it and how far it reaches (m). What it has got so far it keeps in `q` itself, by places on the ball: the plane may be laid anew between two parts.
 */
export function sketch(q) {
  const k = q.part | 0, got = q.got || (q.got = new Map()), u = (k % 3) / 2, v = ((k / 3) | 0) / 2, s = spotOf({ face: q.f, a: q.a + 1 + u * (q.w - 2), b: q.b + 1 + v * (q.h - 2) }), sq = squareAt(s.x, s.z);
  for (const T of trailsNear(s.x, s.z, 0)) if (!got.has(T.key)) got.set(T.key, inPiece(T, sq, q)); // (all that pass through the cell of the land's that a spot lies in: nine spots meet every cell the piece has a part of)
  q.part = k + 1; if (q.part < PARTS) return false;
  const lines = [...got.values()], pts = new Float32Array(lines.reduce((n, l) => n + l.length, 0)); let n = 0; for (const l of lines) { pts.set(l, n); n += l.length; } q.pts = pts; q.got = null; return true;
}
/** What of a trail lies in the piece. */
function inPiece(T, sq, { a, b, w, h }) {
  const way = plainer(Array.from(T.px, (x, i) => { const p = placeIn(sq, x, T.pz[i]); return [p.a, p.b]; })), out = []; let open = false;
  for (let i = 1; i < way.length; i++) {
    const [x0, y0] = way[i - 1], dx = way[i][0] - x0, dy = way[i][1] - y0, t = part(x0 - a, dx, w), r = part(y0 - b, dy, h), from = Math.max(0, t[0], r[0]), to = Math.min(1, t[1], r[1]);
    if (from >= to) { if (open) { out.push(NaN, NaN); open = false; } continue; }
    if (!open) out.push(x0 + dx * from, y0 + dy * from); out.push(x0 + dx * to, y0 + dy * to); open = to === 1; if (!open) out.push(NaN, NaN);
  }
  if (open) out.push(NaN, NaN); return out;
}
/** From where to where (0..1 of it) a stretch that begins at `x` and goes `d` lies between 0 and `w`. */
const part = (x, d, w) => (Math.abs(d) < 1e-9 ? (x >= 0 && x <= w ? [0, 1] : [1, 0]) : d > 0 ? [-x / d, (w - x) / d] : [(w - x) / d, -x / d]);
/** A line with as few points as keep it within `off` metres of what it was. */
export function plainer(way, off = OFF) {
  const keep = new Uint8Array(way.length), todo = [[0, way.length - 1]]; keep[0] = keep[way.length - 1] = 1;
  while (todo.length) {
    const [i, j] = todo.pop(), [ax, ay] = way[i], dx = way[j][0] - ax, dy = way[j][1] - ay, l = dx * dx + dy * dy || 1e-9; let far = off * off, at = 0;
    for (let k = i + 1; k < j; k++) { const px = way[k][0] - ax, py = way[k][1] - ay, t = Math.min(1, Math.max(0, (px * dx + py * dy) / l)), d = (px - dx * t) ** 2 + (py - dy * t) ** 2; if (d > far) { far = d; at = k; } }
    if (at) { keep[at] = 1; todo.push([i, at], [at, j]); }
  }
  return way.filter((_, i) => keep[i]);
}
