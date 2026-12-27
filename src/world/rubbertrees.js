// The rubber trees of the wet hot lands, three to a stand: a find (world/veins.js), with the cuts and cups of whoever taps them (world/veinshapes.js `rubber`), drawn by
// world/veinview.js. The owner, 2026-12-26: "rework on every tree"; these had been left, posts with smooth green stones on top. They are grown and painted as the trees about
// them are (world/proctrees.js): a tall clear trunk of pale smooth bark, its crown high up, dark and shining, the leaves in threes on long stalks round the ends of the twigs.
import * as THREE from 'three';
import { TAU, lerp, clamp, mulberry32 } from '../core/math.js';
import { cutoutDepth } from '../core/materials.js';
import { grow, openCrown, woodOf, leafAtlas, barkTexture, LEAF } from './proctrees.js';
import { crownStd, barkStd } from './kitplants.js';

/** Where the three stand in the find's own frame: [x, z, how tall against the first, how it is turned]. */
export const STAND = [[-1.35, 0.35, 1, 0.4], [1.3, 0.55, 1.07, 2.6], [0.05, -1.35, 1.15, 4.5]];
/** How it grows (m; what each number says: world/proctrees.js `grow`, `openCrown`). On Low with fewer twigs and sprays. */
const HEVEA = {
  seed: 8860, trunk: 4.5, radius: 0.19, flare: 0.36, lean: 0.12, limbs: 5, limbAngle: 0.62, limbLen: 2.5, limbR: 0.5, step: 0.42, taper: 0.3, bow: true, roots: 4, reach: 0.7, rootH: 0.42, round: 12,
  depth: 3, side: [0, 0.78, 0.8], sideFrom: [0.5, 0.34, 0.15], sideAngle: [0.9, 0.85, 0.8], sideLen: [0.5, 0.5, 0.5], shorten: 0.4,
  wiggle: [0.1, 0.3, 0.45, 0.6], rise: [0.02, 0.02, 0.03, 0.04], minRise: 0.2, leafDepth: 1, leafFrom: 0.45,
  open: true, along: 0.55, fan: 4, leaf: 1.02, hang: 0.2, tip: 1.4, clear: 4.2, hue: 0.12,
}, HEVEA_LOW = Object.assign({}, HEVEA, { round: 8, along: 0.3, fan: 3, leaf: 1.24 });

/** The three of them: `{ wood, crown }`, each a list of [shape, x, z] standing on y = 0; and of each trunk where its middle runs and how thick it is there (`at(y)`, `rad(y)`), for what hangs on it. */
export function rubberTrees(low) {
  const P = low ? HEVEA_LOW : HEVEA, turned = new THREE.Matrix4(), wood = [], crown = [], trunks = [];
  STAND.forEach(([x, z, tall, turn], i) => {
    const r = mulberry32(P.seed + i * 977), { branches, sites } = grow(r, P), stem = branches.find((b) => b.depth === 0), c = Math.cos(turn), s = Math.sin(turn);
    turned.makeRotationY(turn).scale(new THREE.Vector3(tall, tall, tall));
    wood.push([woodOf(r, P, branches).applyMatrix4(turned), x, z]); crown.push([openCrown(r, P, sites).applyMatrix4(turned), x, z]);
    const thick = stem.radii.map((v, k) => (k < 3 ? v * (1 + P.flare * Math.exp(-k * 0.75)) : v)); // (as woodOf flares it)
    const on = (y, fn) => { const q = y / tall; let k = 1; while (k < stem.pts.length - 1 && stem.pts[k].y < q) k++; const a = stem.pts[k - 1], b = stem.pts[k]; return fn(k, clamp((q - a.y) / (b.y - a.y), 0, 1)); };
    trunks.push({ x, z, h: P.trunk * tall, at: (y) => on(y, (k, t) => { const X = lerp(stem.pts[k - 1].x, stem.pts[k].x, t) * tall, Z = lerp(stem.pts[k - 1].z, stem.pts[k].z, t) * tall; return [x + X * c + Z * s, y, z + Z * c - X * s]; }), rad: (y) => on(y, (k, t) => lerp(thick[k - 1], thick[k], t) * tall) });
  });
  return { wood, crown, trunks };
}

const grey = (v) => { const k = clamp(Math.round(v), 0, 255); return `rgb(${k},${k},${k})`; };
/** The end of a twig in one of the four cells of the picture, its foot at the cell's lower edge: leaves in threes, each three on a long stalk, the oldest lowest and hanging most. */
function paintShoot(x, ox, oy, S, r) {
  const bow = (r() - 0.5) * 0.24, at = (t) => [ox + S * (0.5 + bow * t * t), oy + S * (0.985 - 0.6 * t)], hands = [], n = 15;
  const line = (a, b, c, w, v) => { x.strokeStyle = grey(v); x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo(c[0], c[1], b[0], b[1]); x.stroke(); };
  for (let i = 0; i < 12; i++) line(at(i / 12), at((i + 1) / 12), at((i + 0.5) / 12), S * lerp(0.016, 0.008, i / 12), 104);
  for (let i = 0; i < n; i++) {
    const t = 0.2 + 0.8 * Math.sqrt(i / (n - 1)), p = at(t), s = i % 2 ? 1 : -1, a = i === n - 1 ? bow : s * (1.75 - 1.35 * t + 0.5 * (r() - 0.5)) + bow * t, l = S * (0.2 + 0.07 * r()) * (1.12 - 0.42 * t), hub = [p[0] + Math.sin(a) * l, p[1] - Math.cos(a) * l * 0.9];
    line(p, hub, [p[0] + Math.sin(a * 0.7) * l * 0.6, p[1] - Math.cos(a * 0.7) * l * 0.6], S * 0.005, 150); hands.push([hub, a + s * 0.25 * r(), S * (0.165 + 0.035 * r()) * (1.1 - 0.24 * t), 168 + 52 * r()]);
  }
  for (let i = hands.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)), t = hands[i]; hands[i] = hands[j]; hands[j] = t; }
  for (const [hub, a, L, v] of hands) for (const [turn, k] of [[-0.86, 0.92], [0.86, 0.92], [0, 1.05]]) {
    const len = L * k * (0.92 + 0.16 * r()), w = 0.31, q = v * (turn ? 0.94 : 1.03);
    x.save(); x.translate(clamp(hub[0], ox + 4, ox + S - 4), clamp(hub[1], oy + 4, oy + S - 2)); x.rotate(a + turn + 0.16 * (r() - 0.5)); x.scale(0.72 + 0.28 * r(), 1);
    // (its two halves lie to the light in two ways, and a shine runs along the lit one: they are leaves like leather)
    x.save(); x.beginPath(); x.rect(-len, -len * 1.1, len, len * 1.2); x.clip(); x.fillStyle = grey(q * 0.82); LEAF.oval(x, len, w); x.restore();
    x.save(); x.beginPath(); x.rect(0, -len * 1.1, len, len * 1.2); x.clip(); const g = x.createLinearGradient(0, 0, 0, -len); g.addColorStop(0, grey(q * 0.86)); g.addColorStop(0.5, grey(q * 1.16)); g.addColorStop(1, grey(q * 0.98)); x.fillStyle = g; LEAF.oval(x, len, w); x.restore();
    x.strokeStyle = grey(q * 0.58); x.lineWidth = Math.max(0.8, S * 0.0028); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(len * w, -len * 0.2, len * w * 0.8, -len * 0.75, 0, -len); x.bezierCurveTo(-len * w * 0.8, -len * 0.75, -len * w, -len * 0.2, 0, 0); x.stroke();
    x.strokeStyle = grey(Math.min(250, q * 1.24)); x.lineWidth = Math.max(1, len * 0.035); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * 0.9); x.stroke(); x.restore();
  }
}
/** The bark: pale grey, smooth, with lighter and greener blotches of what grows on it, fine rings round it, and small dark scars. */
function paintBark(x, w, h) {
  const r = mulberry32(8861); x.fillStyle = '#a39a89'; x.fillRect(0, 0, w, h);
  const blot = (cx, cy, a, b, c, k) => { x.globalAlpha = k; x.fillStyle = c; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { if (cx + ox + a < 0 || cx + ox - a > w || cy + oy + b < 0 || cy + oy - b > h) continue; x.beginPath(); for (let i = 0; i <= 14; i++) { const t = i / 14 * TAU, q = 0.78 + 0.22 * Math.sin(t * 3 + cx) + 0.14 * Math.sin(t * 5 + cy); x.lineTo(cx + ox + Math.cos(t) * a * q, cy + oy + Math.sin(t) * b * q); } x.fill(); } };
  for (let i = 0; i < 46; i++) blot(r() * w, r() * h, 10 + 34 * r(), 8 + 26 * r(), ['#c6bfae', '#b4ab99', '#8f8b74', '#93a083', '#cfc9ba'][Math.floor(r() * 5)], 0.16 + 0.24 * r());
  for (let i = 0; i < 150; i++) { const y = r() * h, cx = r() * w, l = 14 + 60 * r(); x.globalAlpha = 0.1 + 0.18 * r(); x.fillStyle = r() < 0.6 ? '#5f5646' : '#ddd6c6'; for (const o of [0, -w]) x.fillRect(cx + o, y, l, 1 + r() * 1.6); }
  for (let i = 0; i < 260; i++) { x.globalAlpha = 0.14 + 0.2 * r(); x.fillStyle = r() < 0.7 ? '#625847' : '#d8d1c1'; x.fillRect(r() * w, r() * h, 1 + r(), 3 + 9 * r()); }
  for (let i = 0; i < 9; i++) blot(r() * w, r() * h, 3 + 5 * r(), 2 + 2.5 * r(), '#4c4437', 0.5);
  x.globalAlpha = 1;
}
let pics = null;
/** What they wear, made once: { leaves, bark }. */
export function rubberPictures() {
  if (!pics) { const r = mulberry32(8862); pics = { leaves: leafAtlas(1024, (x, S) => { for (let c = 0; c < 4; c++) paintShoot(x, (c % 2) * S / 2, Math.floor(c / 2) * S / 2, S / 2, r); }), bark: barkTexture(256, 512, paintBark) }; }
  return pics;
}
/** Their materials: bark and leaves like any other tree's (world/kitplants.js), and what the leaves' shadow is cut by. */
export function rubberMats() {
  const { leaves, bark } = rubberPictures(), crown = crownStd(leaves, true); crown.color.set('#4f8a44'); crown.roughness = 0.62;
  return { wood: barkStd(bark), crown, depth: cutoutDepth(leaves) };
}
