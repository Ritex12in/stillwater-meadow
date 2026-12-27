// Where you have been. Each of the ball's six faces (core/fold.js) is ruled into cells of CELL metres; walking about
// marks the cells within REVEAL metres of you as explored, for good, by their own numbers on their face: so a place you
// have seen is known however you come back to it. Kept per world with your save, one bit a cell: the cells are gathered
// into pieces of SPAN x SPAN (about a kilometre square), each saved as its own short string, so the save grows by a
// couple of hundred characters per square kilometre walked. The map draws only what is marked here (ui/mapland.js close
// to, ui/globemap.js on the globe), going by the pieces and their faces.
import { store, onSave } from './save.js';
import { SIDE, squareAt } from '../core/fold.js';

/** A cell's side (m); cells along a piece's side; how far about you the land is revealed (m). */
export const CELL = 32, SPAN = 32, REVEAL = 190;
/** Cells along a face, and pieces along it (the last of a row and of a column are not full ones). */
export const CELLS = SIDE / CELL, ROW = Math.ceil(CELLS / SPAN);
const BYTES = (SPAN * SPAN) >> 3, N = CELLS, HALF = N / 2;

const pieces = []; // [face * ROW * ROW + piece row * ROW + piece column] -> { face, row, col, bits, unsaved, rev }
const makePiece = (k, bits = new Uint8Array(BYTES)) => (pieces[k] = { face: Math.floor(k / ROW / ROW), row: Math.floor(k / ROW) % ROW, col: k % ROW, bits, unsaved: false, rev: 1 });
/** Each piece you have been in, for whoever draws them: its `face`, its `row` and `col` there, its cells (`bits`), and what `explored.rev` was when one was last marked (`rev`). */
export const eachPiece = (fn) => pieces.forEach(fn);
/** The piece at a row and a column of a face, or undefined where you have not been. */
export const pieceAt = (face, row, col) => pieces[(face * ROW + row) * ROW + col];
/** `rev` goes up whenever a new cell is marked; `cells` is how many are. */
export const explored = { rev: 0, cells: 0 };
let piece = 0, bit = 0;
/** Which piece, and which bit of it, a cell of the plane is (counted in cells from the plane's middle). */
function aim(gx, gz) {
  const q = squareAt((gx + 0.5) * CELL, (gz + 0.5) * CELL), p = gx - q.i * N + HALF, r = gz - q.j * N + HALF, s = q.spin;
  const a = s === 0 ? p : s === 1 ? N - 1 - r : s === 2 ? N - 1 - p : r, b = s === 0 ? r : s === 1 ? p : s === 2 ? N - 1 - r : N - 1 - p;
  piece = (q.face * ROW + ((b / SPAN) | 0)) * ROW + ((a / SPAN) | 0); bit = (b % SPAN) * SPAN + (a % SPAN);
}
/** Is a cell of the plane explored? */
export function isExplored(gx, gz) { aim(gx, gz); const P = pieces[piece]; return P !== undefined && ((P.bits[bit >> 3] >> (bit & 7)) & 1) === 1; }
/** Is the spot (m) in explored land? */
export const exploredAt = (x, z) => isExplored(Math.floor(x / CELL), Math.floor(z / CELL));

/** Mark the land within `r` metres of a spot as explored. Returns how many cells were new. */
export function reveal(x, z, r = REVEAL) {
  let n = 0; const rev = explored.rev + 1;
  for (let gz = Math.floor((z - r) / CELL); gz <= Math.floor((z + r) / CELL); gz++) for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++) {
    const dx = (gx + 0.5) * CELL - x, dz = (gz + 0.5) * CELL - z; if (dx * dx + dz * dz > r * r) continue;
    aim(gx, gz); const P = pieces[piece] || makePiece(piece), b = 1 << (bit & 7);
    if (P.bits[bit >> 3] & b) continue;
    P.bits[bit >> 3] |= b; P.unsaved = true; P.rev = rev; n++;
  }
  if (n) { explored.rev = rev; explored.cells += n; } // (saved with the next regular save, and on leaving: not worth a save of its own every few steps)
  return n;
}

// what the save holds of this world: "face:column,row" of each piece (read defensively: anything odd is left out)
{
  const saved = store.explored && typeof store.explored === 'object' ? store.explored : {};
  for (const k in saved) {
    const m = /^([0-5]):(\d+),(\d+)$/.exec(k);
    if (!m || +m[2] >= ROW || +m[3] >= ROW || typeof saved[k] !== 'string') continue;
    let bin;
    try { bin = atob(saved[k]); } catch (e) { continue; }
    if (bin.length !== BYTES) continue;
    const bits = new Uint8Array(BYTES);
    for (let i = 0; i < BYTES; i++) { bits[i] = bin.charCodeAt(i); for (let v = bits[i]; v; v &= v - 1) explored.cells++; }
    makePiece((+m[1] * ROW + +m[3]) * ROW + +m[2], bits);
  }
}
onSave((s) => {
  if (!s.explored || typeof s.explored !== 'object') s.explored = {};
  pieces.forEach((P, k) => { if (P.unsaved) { s.explored[`${Math.floor(k / ROW / ROW)}:${k % ROW},${Math.floor(k / ROW) % ROW}`] = btoa(String.fromCharCode.apply(null, P.bits)); P.unsaved = false; } });
});
