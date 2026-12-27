// Where the season's snow lies round you: a small map from above, a number every 32 m, 2560 m across. Every tree, stone, roof and fence reads it at its own place
// (core/materials.js weatherize), so each wears the snow of the country it stands in: white woods on the mountains seen from a green valley, green ones below
// seen from the snow. (Until 2026-12-25 they all wore the snow of the spot where you stood, and turned white together as you crossed the snow line.) The ground
// and the grass know theirs spot by spot (world/terrain.js, world/grassfield.js).
import * as THREE from 'three';
import { smooth } from '../core/math.js';
import { snowU } from '../core/materials.js';
import { seasonState as st } from '../core/state.js';
import { height, coldBase, coldAt, northness, ASPECT, moistAt, snowCold, yearAt } from '../core/shape.js';
import { snowFrom } from '../core/year.js';
import { swift } from './aloft.js';

const N = 80, STEP = 32, HALF = N / 2, FIRST = 80; // (FIRST: how many of the nearest numbers are worked out at once in a new place: all within 160 m)
/** How much snow cover (0..1) a full snow gives trees, rocks and things. */
export const COVER = 0.72;
let data = new Uint8Array(N * N), known = new Uint8Array(N * N), next = new Uint8Array(N * N), knownNext = new Uint8Array(N * N), tex = null, mapX = NaN, mapZ = NaN, season = NaN, from = 0;
/** Every number's place in the map, the middle ones first. */
const ORDER = Uint16Array.from({ length: N * N }, (_, k) => k).sort((a, b) => far(a) - far(b));
function far(k) { return ((k % N) - HALF) ** 2 + (Math.floor(k / N) - HALF) ** 2; }

/** The snow on things at a spot, 0..255: as the ground has it there, higher and north-facing land the more. */
function lies(x, z) {
  const h = height(x, z), base = coldBase(x, z);
  return Math.round(255 * smooth(0, 1, COVER * snowFrom(snowCold(coldAt(x, z, h + ASPECT * northness(x, z, h, base), base), moistAt(x, z)), st.season, yearAt(x, z))));
}

/**
 * Keep the map round (x, z): once a frame, for up to `ms` milliseconds. It moves with you a step at a time; what comes into it is worked out from the middle outward and
 * until then has the number of its nearest neighbour (in a new place, or when a season is held for a look, that of the spot where you stand). All at once it took a second or more.
 * As the year moves on every number is worked out again, one after another over the old ones.
 */
export function updateSnowMap(x, z, ms = 1) {
  if (tex && swift()) return; // (the land goes by too fast to ask how high it lies)
  const ix = Math.round(x / STEP) - HALF, iz = Math.round(z / STEP) - HALF;
  if (!tex) { tex = snowU.map.value = new THREE.DataTexture(data, N, N, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.unpackAlignment = 1; }
  const on = Math.abs(st.season - season), all = !(on < 0.05) || !(Math.abs(ix - mapX) < N && Math.abs(iz - mapZ) < N), older = on > 0.003, moved = all || older || ix !== mapX || iz !== mapZ;
  if (!moved && from >= N * N) return;
  if (all) { known.fill(0); data.fill(lies(x, z)); }
  else if (moved) {
    const dx = ix - mapX, dz = iz - mapZ, at = (v) => Math.min(N - 1, Math.max(0, v));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const oi = at(i + dx), oj = at(j + dz), o = oj * N + oi, k = j * N + i; next[k] = data[o]; knownNext[k] = oi === i + dx && oj === j + dz ? known[o] : 0; }
    [data, next] = [next, data]; [known, knownNext] = [knownNext, known];
  }
  if (older) known.fill(0);
  if (all || older) season = st.season;
  if (moved) { mapX = ix; mapZ = iz; from = 0; }
  const until = performance.now() + ms;
  for (let n = 0; from < N * N; from++) {
    const k = ORDER[from]; if (known[k]) continue;
    if (n >= (all ? FIRST : 0) && performance.now() > until) break;
    data[k] = lies((ix + (k % N)) * STEP, (iz + Math.floor(k / N)) * STEP); known[k] = 1; n++;
  }
  tex.image.data = data; tex.needsUpdate = true;
  snowU.at.value.set((ix - 0.5) * STEP, (iz - 0.5) * STEP, 1 / (N * STEP)); // (a number stands in the middle of its texel)
}
/** For tests: how much snow the map gives things at a spot (0..1; NaN: not known yet). */
export const snowMapAt = (x, z) => { const i = Math.round(x / STEP) - mapX, j = Math.round(z / STEP) - mapZ; return i >= 0 && i < N && j >= 0 && j < N && known[j * N + i] ? data[j * N + i] / 255 : NaN; };
