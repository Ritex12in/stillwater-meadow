// Mist lying in the hollows (docs/beauty-and-discovery.md step 1: "moorland mist" on the heath, "green gloom" over the
// swamp, a little in any low ground at dawn): soft banks of white sprites resting in the low places round you, a few
// metres deep, drifting slowly with the wind. Full form only (High and up); on Low the moods' nearer haze stands in.
// Where they lie comes from the land (the hollows), so the same places are misty every time.
import * as THREE from 'three';
import { WIND_DIR } from '../core/materials.js';
import { scene } from '../core/render.js';
import { TAU, mulberry32, hash } from '../core/math.js';
import { cellOf } from '../core/fold.js';
import { heightAt, lakeT } from '../core/shape.js';
import { swift } from './aloft.js';

const MAX = 36, STEP = 21, REACH = 110, banks = []; // (STEP goes into a face of the ball evenly: core/fold.js cellOf)
let tex = null, on = false, lastX = NaN, lastZ = NaN, shown = 0, amount = 0;

/** A soft flat puff, wider than tall, white with a faint blue underside. */
function mistTexture() {
  const cv = Object.assign(document.createElement('canvas'), { width: 256, height: 96 }), g = cv.getContext('2d'), r = mulberry32(0x3157);
  for (let i = 0; i < 30; i++) {
    const x = 30 + r() * 196, y = 48 + (r() - 0.5) * 22, rad = 16 + r() * 26, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill();
  }
  return new THREE.CanvasTexture(cv);
}
/** Make the pool (once). */
export function buildMist() {
  tex = mistTexture();
  for (let i = 0; i < MAX; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, color: '#f4f6f4' }));
    s.visible = false; s.renderOrder = 2; scene.add(s);
    banks.push({ s, x: 0, y: 0, z: 0, w: 1, ph: 0 });
  }
}
/**
 * The hollows near a spot: on a grid of STEP metres (each cell's point moved by a lot of its own), those lower than the ground
 * round them by a metre or more, and not on water. Each gives a bank, as wide as the hollow is deep.
 */
export function mistSpots(x, z, r = REACH, minDeep = 0.8) {
  const out = [];
  for (let gz = Math.floor((z - r) / STEP); gz <= Math.floor((z + r) / STEP); gz++) for (let gx = Math.floor((x - r) / STEP); gx <= Math.floor((x + r) / STEP); gx++) {
    const c = cellOf(gx, gz, STEP), { x: px, z: pz } = c.at(hash(c.a, c.b * 3 + 1), hash(c.a * 5 - 2, c.b));
    if ((px - x) ** 2 + (pz - z) ** 2 > r * r || lakeT(px, pz) < 1.1) continue;
    const h = heightAt(px, pz);
    let ring = 0; for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + c.ang; ring += heightAt(px + Math.cos(a) * 16, pz + Math.sin(a) * 16); }
    const deep = ring / 6 - h;
    if (deep < minDeep) continue;
    out.push({ x: px, z: pz, y: h + 0.8 + Math.min(1.5, deep * 0.25), w: Math.min(26, 12 + deep * 3), ph: hash(c.a * 7, c.b * 11) * TAU });
  }
  return out.sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2)).slice(0, MAX);
}
/** Full form on or off (High and up). */
export function setMistOn(v) { on = v; if (!on) banks.forEach((b) => { b.s.visible = false; }); }
/**
 * Once a frame: `amount` 0..1 how misty the country and the hour are (main.js: the heath's and the swamp's moods, more
 * at dawn, none at midday in dry country), `tint` the haze colour to take on, `wind` the weather's wind.
 */
let lastDeep = 0.8;
export function updateMist(dt, t, cx, cz, amt, tint, wind = 0.3, misty = 0) {
  const minDeep = misty > 0.5 ? 0.15 : 0.8; // (in the misty valley (step 6) the mist lies in the shallowest dips too)
  amount = amt = Math.min(1, amt);
  if (!on || !banks.length) return;
  if (amt < 0.02 || swift()) { if (shown) banks.forEach((b) => { b.s.visible = false; }); shown = 0; return; }
  if (!(Math.hypot(cx - lastX, cz - lastZ) < 25) || !shown || minDeep !== lastDeep) {
    lastX = cx; lastZ = cz; lastDeep = minDeep;
    const spots = mistSpots(cx, cz, REACH, minDeep);
    shown = spots.length;
    banks.forEach((b, i) => { const p = spots[i]; b.s.visible = !!p; if (p) Object.assign(b, p); });
  }
  for (let i = 0; i < shown; i++) {
    const b = banks[i], drift = Math.sin(t * 0.05 + b.ph) * 2 + ((t * (0.15 + wind * 0.5) + b.ph * 3) % 8) - 4; // (drifting with the one wind, and back: they stay in their hollows)
    b.s.position.set(b.x + WIND_DIR[0] * drift, b.y + Math.sin(t * 0.2 + b.ph) * 0.15, b.z + WIND_DIR[1] * drift);
    b.s.scale.set(b.w, b.w * 0.28, 1);
    const near = Math.hypot(b.x - cx, b.z - cz);
    b.s.material.opacity = amt * 0.55 * Math.min(1, near / 18); // (thinner as you walk into it, so it never walls the view)
    if (tint) b.s.material.color.copy(tint).lerp(WHITE, 0.6);
  }
}
const WHITE = new THREE.Color('#ffffff');
/** For tests: how many banks lie round you, and how misty it is. */
export const mistView = () => ({ on, shown, amount });
