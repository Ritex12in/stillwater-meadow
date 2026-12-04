// Fallen logs at the feet of a copse (the owner's repainted meadow: "trees in groups with bushes, rocks and a fallen
// log at their feet"; step 3 of the meadow shot, docs/endless-world.md). Made in code: a tapering trunk, knobbly, a
// broken stub of a branch on one, moss along its top, its cut ends showing their rings; the kit's bark on its sides.
// world/wilds.js decides where they lie (growLogs) and hands the near ones over; they stand in your way as rocks do.
import * as THREE from 'three';
import { mulberry32, TAU } from '../core/math.js';
import { std, weatherize, slotSet } from '../core/materials.js';
import { kit } from '../core/assets.js';

const SLOTS = 120; // (logs of one shape drawn at once: the near squares hold some tens)

/** The rings of a cut end, drawn in code: pale wood, darker rings, a dark heart, cracks out from it, a rim of bark. */
function ringTexture() {
  const n = 128, cv = Object.assign(document.createElement('canvas'), { width: n, height: n }), g = cv.getContext('2d'), r = mulberry32(4471);
  g.fillStyle = '#5a4030'; g.fillRect(0, 0, n, n);
  g.fillStyle = '#c9a77c'; g.beginPath(); g.arc(n / 2, n / 2, n * 0.44, 0, TAU); g.fill();
  for (let k = 1; k < 9; k++) {
    g.strokeStyle = `rgba(120, 84, 52, ${0.25 + r() * 0.3})`; g.lineWidth = 1 + r() * 1.5;
    g.beginPath(); g.ellipse(n / 2 + (r() - 0.5) * 2, n / 2 + (r() - 0.5) * 2, n * 0.05 * k, n * 0.05 * k * (0.94 + r() * 0.08), r() * TAU, 0, TAU); g.stroke();
  }
  g.fillStyle = '#7a5638'; g.beginPath(); g.arc(n / 2, n / 2, n * 0.04, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(70, 48, 32, 0.7)'; g.lineWidth = 1.5;
  for (let k = 0; k < 3; k++) { const a = r() * TAU, l = n * (0.18 + r() * 0.2); g.beginPath(); g.moveTo(n / 2, n / 2); g.lineTo(n / 2 + Math.cos(a) * l, n / 2 + Math.sin(a) * l); g.stroke(); }
  const t = new THREE.CanvasTexture(cv);
  return t;
}

/**
 * One log's shape, 1 m long along x and 1 m in radius at its thick end (each log is scaled to its own length and girth):
 * the trunk, and its two cut ends apart (they have their own picture).
 */
function logShape(seed, stub) {
  const r = mulberry32(seed), side = new THREE.CylinderGeometry(0.82, 1, 1, 12, 6, true);
  const p = side.attributes.position, uv = side.attributes.uv, bumps = [r(), r(), r()].map((v) => v * TAU);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.07 * Math.sin(a * 3 + bumps[0] + y * 4) + 0.05 * Math.sin(a * 5 + bumps[1]) + 0.06 * Math.sin(y * 9 + bumps[2]);
    p.setXYZ(i, x * k, y, z * k);
    uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 3); // (the bark's grain not stretched along a long log)
  }
  side.rotateZ(Math.PI / 2); // (along x: the thick end at +x)
  const parts = [side];
  if (stub) {
    // a broken stub of a branch, out and up from the side
    const b = new THREE.CylinderGeometry(0.16, 0.26, 0.9, 7, 1, false);
    b.translate(0, 0.45, 0); b.rotateZ(-0.3); b.rotateX(-0.5); b.translate(-0.1, 0.55, 0.3);
    parts.push(b);
  }
  // moss along the top, as vertex colour over the bark
  const geo = mergeParts(parts);
  geo.computeVertexNormals();
  const n = geo.attributes.normal, c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const m = Math.max(0, Math.min(1, (n.getY(i) - 0.35) * 2.2));
    c[i * 3] = 1 - m * 0.45; c[i * 3 + 1] = 1 - m * 0.12; c[i * 3 + 2] = 1 - m * 0.6;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const cap = (x, rad, flip) => { const g = new THREE.CircleGeometry(rad * 0.97, 12); g.rotateY(flip ? -Math.PI / 2 : Math.PI / 2); g.translate(x, 0, 0); return g; };
  const ends = mergeParts([cap(-0.5, 0.82, true), cap(0.5, 1, false)]);
  return { side: geo, ends };
}

/** Joins plain geometries (position, normal, uv) into one, without indices. */
function mergeParts(parts) {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = flat.reduce((a, g) => a + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = flat[0].attributes[name].itemSize, arr = new Float32Array(total * size);
    let o = 0;
    for (const g of flat) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

let sides = null, ends = null;
/** Make the logs' shapes and the slots they are drawn from (once, as the wilds are built). */
export function buildLogs() {
  const shapes = [logShape(31, false), logShape(57, true), logShape(83, false)];
  const bark = kit && kit.tex && kit.tex.bark; // (none without the nature models: plain brown)
  const sideMat = weatherize(std(bark ? '#ffffff' : '#6e5440', { map: bark || null, flatShading: false, vertexColors: true }), 'std');
  const endMat = weatherize(std('#ffffff', { map: ringTexture(), flatShading: false }), 'std');
  sides = slotSet(shapes.map((s) => s.side), sideMat, SLOTS, { cast: true, colored: true });
  ends = slotSet(shapes.map((s) => s.ends), endMat, SLOTS, { cast: false });
}

/** The logs near you (world/wilds.js, as its near squares change); returns how many found no slot. */
export function setWildLogs(list) {
  if (!sides) return 0;
  sides.setItems(list, (l) => l.shape);
  ends.setItems(list, (l) => l.shape);
  return sides.dropped;
}
