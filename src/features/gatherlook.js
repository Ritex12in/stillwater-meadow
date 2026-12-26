// What gathering looks and sounds like (features/gather.js says what is gathered and when): the tools in the hand and how each is swung, chips that fly off, a tree
// that falls and the stump it leaves, the small count that rises from the thing you took from, and the sound of every stroke. All made here in code.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { bentPoint } from '../core/bend.js';
import { TAU, clamp, hash, lerp, rnd, smooth } from '../core/math.js';
import { heightAt } from '../core/shape.js';
import { lot } from '../core/fold.js';
import { world } from '../core/state.js';
import { std, weatherize } from '../core/materials.js';
import { redOf } from '../core/bare.js';
import { hero } from '../characters/player.js';
import { reach } from '../characters/couple.js';
import { Shape } from '../world/curioshapes.js';
import { voice, noise } from '../systems/audio.js';
import { iconOf } from '../systems/items.js';
import './gather.css';

// ───────────── the tools ─────────────
// Each stands with its grip at the hand and its shaft along +y, its edge toward +z: the way it is struck.
/** A flat piece with the outline `pts` (`[z, y, half its thickness there]`, going round it), thickest at `mid`. */
function plate(pts, mid) {
  const P = []; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; for (const s of [1, -1]) P.push(s * a[2], a[1], a[0], s * b[2], b[1], b[0], s * mid[2], mid[1], mid[0]); P.push(a[2], a[1], a[0], -a[2], a[1], a[0], -b[2], b[1], b[0], a[2], a[1], a[0], -b[2], b[1], b[0], b[2], b[1], b[0]); });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}
/** A blade along a bow: `at(k)` its middle line ([z, y]), `wide(k)`, for k from 0 to `n`; its back is `thick`, its edge sharp. */
function bow(n, at, wide, thick) {
  const P = [], line = Array.from({ length: n + 1 }, (_, k) => { const a = at(Math.max(0, k - 1)), b = at(Math.min(n, k + 1)), c = at(k), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nz = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L, w = wide(k) / 2; return [[c[0] + nz * w, c[1] + ny * w], [c[0] - nz * w, c[1] - ny * w]]; });
  for (let k = 0; k < n; k++) { const [a, d] = line[k], [b, c] = line[k + 1]; for (const s of [1, -1]) P.push(s * thick, a[1], a[0], s * thick, b[1], b[0], s * 0.001, c[1], c[0], s * thick, a[1], a[0], s * 0.001, c[1], c[0], s * 0.001, d[1], d[0]); P.push(thick, a[1], a[0], -thick, a[1], a[0], -thick, b[1], b[0], thick, a[1], a[0], -thick, b[1], b[0], thick, b[1], b[0]); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}
const TOOLS = {
  axe(S, steel, M, E) {
    S.stick([0, -0.13, 0.012], [0, 0.2, 0], 0.017, 0.0145, 7, '#a0754a', { foot: false }); S.stick([0, 0.2, 0], [0, 0.5, 0.008], 0.0145, 0.016, 7, '#94693f', { foot: false });
    const head = steel ? [[-0.055, 0.033, 0.025], [0.03, 0.037, 0.027], [0.1, 0.064, 0.013], [0.152, 0.1, 0.002], [0.176, 0.045, 0.0015], [0.18, -0.015, 0.0015], [0.168, -0.075, 0.0015], [0.135, -0.118, 0.002], [0.088, -0.062, 0.013], [0.03, -0.037, 0.027], [-0.055, -0.033, 0.025]]
      : [[-0.062, 0.028, 0.016], [-0.005, 0.047, 0.024], [0.07, 0.058, 0.02], [0.132, 0.078, 0.006], [0.172, 0.036, 0.002], [0.18, -0.014, 0.002], [0.152, -0.066, 0.004], [0.085, -0.072, 0.017], [0.02, -0.05, 0.024], [-0.058, -0.032, 0.016]];
    S.add(plate(head, steel ? [0.045, 0, 0.021] : [0.05, 0.004, 0.036]), (x, y, z) => (z > (steel ? 0.09 : 0.1) ? E : M), [0, 0.43, 0], undefined, 1, { foot: false, jit: steel ? 0.16 : 0.3 });
    if (!steel) for (const y of [0.385, 0.42, 0.455]) S.add(new THREE.TorusGeometry(0.026, 0.008, 4, 7).rotateX(Math.PI / 2), '#d8bd84', [0, y, 0], [0.18, 0, 0.1], 1, { foot: false });
  },
  pick(S, steel, M, E) {
    S.stick([0, -0.14, 0], [0, 0.53, 0], 0.017, 0.0155, 7, '#9a7046', { foot: false });
    const y = 0.47, r = steel ? 0.021 : 0.03; S.stick([0, y, -0.02], [0, y + 0.004, 0.13], r, r * 0.86, 5, M, { foot: false }); S.stick([0, y + 0.004, 0.13], [0, y - 0.045, 0.255], r * 0.86, 0.005, 5, E, { foot: false });
    S.stick([0, y, 0.02], [0, y + 0.004, -0.12], r, r * 0.86, 5, M, { foot: false }); S.stick([0, y + 0.004, -0.12], [0, y - 0.035, -0.225], r * 0.86, steel ? 0.012 : 0.008, 5, E, { foot: false }); S.box(0.05, 0.062, 0.06, M, [0, y, 0], undefined, { foot: false });
    if (!steel) for (const [a, b] of [[0.5, 0.02], [-0.5, -0.02]]) S.add(new THREE.TorusGeometry(0.036, 0.008, 4, 7).rotateX(Math.PI / 2), '#d8bd84', [0, y - 0.005, b], [a, 0, 0.3], 1, { foot: false });
  },
  shovel(S, steel, M, E) {
    S.stick([0, -0.36, 0], [0, 0.32, 0], 0.015, 0.0165, 7, '#a0754a', { foot: false }); S.stick([-0.065, -0.365, 0], [0.065, -0.365, 0], 0.014, 0.014, 6, '#7d5836', { foot: false });
    const g = new THREE.CylinderGeometry(0.1, 0.075, 0.2, 7, 2, false).translate(0, 0.1, 0), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i); q.setZ(i, q.getZ(i) * 0.1 + x * x * 5.0 - 0.012); if (y > 0.18) q.setY(i, y + 0.055 * (1 - Math.abs(x) * 9)); }
    S.add(g, (x, y) => (y > 0.13 ? E : M), [0, 0.31, 0], [0.12, 0, 0], 1, { foot: false, jit: 0.2, sheet: true }); S.post(0.026, 0.021, 0.07, 6, steel ? M : '#d8bd84', [0, 0.265, 0], undefined, { foot: false });
  },
  sickle(S, steel, M, E) {
    S.stick([0, -0.1, 0], [0, 0.075, 0], 0.02, 0.0165, 7, '#8f6640', { foot: false }); S.post(0.021, 0.021, 0.03, 7, steel ? '#6d757d' : '#d8bd84', [0, 0.07, 0], undefined, { foot: false });
    const n = 9, at = (k) => { const a = -0.62 + (k / n) * 3.45; return [0.065 + Math.sin(a) * 0.125, 0.215 - Math.cos(a) * 0.14]; }; // (out of the grip, forward and up, and over to the point)
    S.add(bow(n, at, (k) => (steel ? 0.042 : 0.05) * (1 - 0.85 * (k / n) ** 2.4) * (steel ? 1 : 1 + (k % 2 ? 0.22 : -0.12)), steel ? 0.0055 : 0.01), (x, y, z) => { const r = Math.hypot((z - 0.065) / 0.125, (y - 0.215) / 0.14); return r < 0.99 ? E : M; }, undefined, undefined, 1, { foot: false, jit: steel ? 0.16 : 0.3 });
    if (!steel) for (const y of [0.05, 0.075]) S.add(new THREE.TorusGeometry(0.02, 0.006, 4, 7).rotateX(Math.PI / 2), '#d8bd84', [0, y, 0.004], [0.15, 0, 0.1], 1, { foot: false });
  },
};
const made = new Map(), grip = new THREE.Group(); let toolMat = null, inHand = null;
/** A tool's own shape, as a mesh (one of each, made when it is first held). */
export function toolMesh(id) {
  if (made.has(id)) return made.get(id);
  const [work, of] = id.split('-'), steel = of === 'steel', S = new Shape(false, 11 + id.length); TOOLS[work](S, steel, steel ? '#8f9ba6' : '#8b877d', steel ? '#dde6ec' : '#b4afa2');
  if (!toolMat) toolMat = weatherize(std('#ffffff', { vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), 'std');
  const m = new THREE.Mesh(S.build().still, toolMat); m.castShadow = m.receiveShadow = true; made.set(id, m); return m;
}
/** Put a tool in the figure's hand, or none (null). */
export function handTool(id) {
  if (id && grip.parent !== hero.hands[1]) hero.hands[1].add(grip); // (you may have changed your clothes: another figure, with hands of its own)
  if (id === inHand) return; if (inHand) grip.remove(toolMesh(inHand)); inHand = id; if (id) grip.add(toolMesh(id));
}

// ── how it is swung ──
// A swing is a few moments, each in the figure's own frame (front +z, the tool's side +x, in metres): the hand with the tool, where the shaft points and its edge looks, the
// other hand (a number: so far along the shaft from the first; or a spot of its own), how far the back bows, the chest turns and the knees give. Hands and feet are put where they
// belong (couple.js `reach`, and `stance`), whatever the back does.
const key = (at, hand, shaft, edge, other, bow, twist = 0, drop = 0.015) => ({ at, hand, shaft, edge, other, bow, twist, drop });
const SWINGS = {
  // the axe comes round from the side; the pick from beside the head; the shovel is thrust in and lifted; the sickle sweeps low; bare hands pull
  axe: { feet: [0.13, -0.12], keys: [key(0, [0.1, 0.84, 0.3], [0.3, 0.45, 0.84], [-0.8, 0.5, 0.05], -0.1, 0.1, 0.08), key(0.36, [0.22, 1.0, 0.13], [0.6, 0.52, -0.6], [0.2, 0.62, 0.75], -0.1, -0.02, 0.6), key(0.54, [-0.02, 0.8, 0.35], [-0.24, -0.04, 0.97], [-0.96, -0.16, -0.24], -0.1, 0.24, -0.3, 0.035), key(0.66, [-0.01, 0.81, 0.34], [-0.2, 0.0, 0.98], [-0.97, -0.14, -0.2], -0.1, 0.22, -0.25, 0.03)] },
  pick: { feet: [0.12, -0.11], keys: [key(0, [0.07, 0.82, 0.31], [0.08, 0.35, 0.93], [0, -0.93, 0.35], -0.11, 0.14, 0, 0.02), key(0.37, [0.18, 1.14, 0.23], [0.4, 0.74, -0.54], [0.1, 0.5, 0.85], -0.11, -0.08, 0.32), key(0.54, [0.05, 0.57, 0.3], [0, -0.46, 0.89], [0, -0.89, -0.46], -0.11, 0.6, 0, 0.075), key(0.66, [0.05, 0.6, 0.3], [0, -0.42, 0.91], [0, -0.91, -0.42], -0.11, 0.56, 0, 0.07)] },
  shovel: { feet: [-0.12, 0.13], keys: [key(0, [0.1, 0.62, 0.3], [-0.04, -0.74, 0.67], [0, 0.67, 0.74], -0.33, 0.28, 0.05, 0.03), key(0.28, [0.1, 0.68, 0.24], [-0.04, -0.82, 0.57], [0, 0.57, 0.82], -0.33, 0.12, 0.1, 0.02), key(0.52, [0.1, 0.49, 0.31], [-0.02, -0.84, 0.54], [0, 0.54, 0.84], -0.33, 0.62, 0, 0.1), key(0.78, [0.17, 0.74, 0.33], [0.42, 0.08, 0.9], [0, 1, 0], -0.33, 0.12, 0.42, 0.02)] },
  sickle: { feet: [0.14, -0.1], keys: [key(0, [0.15, 0.5, 0.33], [0.3, -0.12, 0.94], [-0.95, -0.05, 0.3], [-0.12, 0.5, 0.36], 0.56, 0.05, 0.1), key(0.32, [0.36, 0.53, 0.2], [0.9, -0.14, 0.4], [-0.4, -0.1, 0.9], [-0.1, 0.48, 0.38], 0.58, 0.35, 0.1), key(0.56, [-0.02, 0.45, 0.37], [-0.55, -0.14, 0.82], [-0.82, -0.1, -0.55], [-0.2, 0.48, 0.33], 0.68, -0.28, 0.12), key(0.74, [0.05, 0.58, 0.35], [-0.25, 0.1, 0.96], [-0.95, -0.1, -0.25], [-0.14, 0.64, 0.33], 0.42, -0.12, 0.07)] },
  hands: { feet: [0.1, -0.06], keys: [key(0, [0.09, 0.54, 0.34], null, null, [-0.09, 0.54, 0.34], 0.52, 0, 0.07), key(0.34, [0.07, 0.5, 0.38], null, null, [-0.07, 0.5, 0.38], 0.64, 0.05, 0.1), key(0.54, [0.1, 0.74, 0.22], null, null, [-0.1, 0.74, 0.22], 0.02, -0.06, 0.05), key(0.7, [0.1, 0.7, 0.26], null, null, [-0.1, 0.7, 0.26], 0.12, -0.03, 0.03)] },
};
const CARRY = { hand: [0.225, 0.9, 0.18], shaft: [0.06, 0.64, -0.77], edge: [-0.1, 0.77, 0.64] }, DOWN = { shaft: [0.05, 0.2, 0.98], edge: [0, -0.98, 0.2] }; // (over the shoulder; a sickle hangs from the hand)
const Y = new THREE.Vector3(), Z = new THREE.Vector3(), X = new THREE.Vector3(), B = new THREE.Matrix4(), Q = new THREE.Quaternion(), QH = new THREE.Quaternion(), QR = new THREE.Quaternion(), P = new THREE.Vector3();
const shaft = new THREE.Vector3(...CARRY.shaft), edge = new THREE.Vector3(...CARRY.edge), arr = (a, b, t) => a.map((v, i) => lerp(v, b[i], t)), ease = (o, ax, v, w) => { o[ax] = lerp(o[ax], v, w); };
/** Lay the tool along its shaft and edge (in the figure's own frame), whatever the hand does. */
function lay() {
  Y.copy(shaft).normalize(); Z.copy(edge).addScaledVector(Y, -edge.dot(Y)).normalize(); X.crossVectors(Y, Z); Q.setFromRotationMatrix(B.makeBasis(X, Y, Z));
  hero.hands[1].getWorldQuaternion(QH); hero.root.getWorldQuaternion(QR); grip.quaternion.copy(QH.invert()).multiply(QR).multiply(Q);
}
/** Feet at `feet` (how far forward each stands), the hips `drop` lower and a little back as the back bows, the eyes on the work. */
function stance(bow, twist, drop, feet, w) {
  const { body, chest, head, legs, knees, dims: D } = hero, T = D.thigh, S = D.shin, h = D.hip - drop, tip = 0.3 * bow, back = -0.1 * bow; // (a third of the bow in the hips, the rest at the waist)
  ease(body.rotation, 'x', tip, w); ease(body.position, 'y', h - D.hip * Math.cos(tip), w); ease(body.position, 'z', back - D.hip * Math.sin(tip), w);
  ease(chest.rotation, 'x', 0.7 * bow, w); ease(chest.rotation, 'y', twist, w); ease(head.rotation, 'x', 0.12 - 0.42 * bow, w); ease(head.rotation, 'y', -0.8 * twist, w);
  feet.forEach((z, i) => {
    const dz = z - back, L = Math.min(T + S - 0.002, Math.hypot(h, dz)), up = Math.acos(clamp((T * T + L * L - S * S) / (2 * T * L), -1, 1)), bend = Math.PI - Math.acos(clamp((T * T + S * S - L * L) / (2 * T * S), -1, 1));
    ease(legs[i].rotation, 'x', -(Math.atan2(dz, h) + up) - tip, w); ease(legs[i].rotation, 'z', i ? 0.07 : -0.07, w); ease(knees[i].rotation, 'x', bend, w);
  });
}
/** The figure at work: `p` how far a stroke is (0..1, it strikes at 0.54), `w` how much of it shows, `high`: how high the thing it strikes stands (0 on the ground .. 1 at the chest). */
export function poseStroke(how, p, w, high = 0) {
  const { feet, keys: K } = SWINGS[how], n = K.length; let i = 0; while (i < n - 1 && p >= K[i + 1].at) i++;
  const a = K[i], b = K[(i + 1) % n], to = i === n - 1 ? 1 : b.at, raw = clamp((p - a.at) / (to - a.at), 0, 1), t = how !== 'hands' && b.at > 0.5 && b.at < 0.6 ? raw * raw * (2 - raw) : smooth(0, 1, raw); // (it falls faster and faster into the stroke)
  const low = Math.min(1, lerp(a.drop, b.drop, t) * 14), up = high * low, free = 1 - 0.75 * high; // (what stands higher is struck higher, the back straighter)
  stance(lerp(a.bow, b.bow, t) * free, lerp(a.twist, b.twist, t), lerp(a.drop, b.drop, t) * (1 - 0.8 * high), feet, w); hero.root.updateMatrixWorld(true);
  const spot = (q) => { P.set(...q); P.y += up * 0.3; return hero.root.localToWorld(P); };
  reach(hero, 1, spot(arr(a.hand, b.hand, t)), w);
  if (a.shaft) { const k = w > 0.95 ? 1 : 0.35; P.set(...arr(a.shaft, b.shaft, t)); P.y += up * 0.5; shaft.lerp(P, k); edge.lerp(P.set(...arr(a.edge, b.edge, t)), k); lay(); } // (it comes off the shoulder, it does not jump)
  if (typeof a.other !== 'number') { reach(hero, 0, spot(arr(a.other, b.other, t)), w); return; }
  hero.hands[1].getWorldPosition(P); hero.root.getWorldQuaternion(QR); P.addScaledVector(Y.copy(shaft).normalize().applyQuaternion(QR), lerp(a.other, b.other, t)); reach(hero, 0, P, w);
}
/** A tool carried: over the shoulder, or a sickle down in the hand. */
export function poseCarry(w) {
  const k = Math.min(1, w), C = inHand && inHand.startsWith('sickle') ? DOWN : CARRY;
  if (C.hand) { hero.root.updateMatrixWorld(true); P.set(...C.hand); reach(hero, 1, hero.chest.localToWorld(P.setY(P.y - hero.dims.hip)), k); }
  shaft.lerp(P.set(...C.shaft), k); edge.lerp(P.set(...C.edge), k); lay();
}

/** A tool held up at your side, to be looked at: you have just made it. */
export function poseShow(w) {
  hero.root.updateMatrixWorld(true); reach(hero, 1, hero.root.localToWorld(P.set(0.33, 1.02, 0.3)), w);
  shaft.lerp(P.set(0.14, 0.97, 0.12), w); edge.lerp(P.set(-0.5, 0, 0.86), w); lay(); ease(hero.head.rotation, 'y', 0.5, w); ease(hero.head.rotation, 'x', -0.1, w);
}

// ───────────── chips ─────────────
const CHIPS = 90, bits = []; let chipMesh = null, nextBit = 0;
const M = new THREE.Matrix4(), E = new THREE.Euler(), S1 = new THREE.Vector3(), C = new THREE.Color();
function makeChips() {
  const g = new THREE.TetrahedronGeometry(1, 0); chipMesh = new THREE.InstancedMesh(g, std('#ffffff'), CHIPS); chipMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CHIPS * 3).fill(1), 3); chipMesh.frustumCulled = false; chipMesh.visible = false; chipMesh.castShadow = false; chipMesh.receiveShadow = true;
  M.makeScale(0, 0, 0); for (let i = 0; i < CHIPS; i++) { bits.push({ life: 0 }); chipMesh.setMatrixAt(i, M); } scene.add(chipMesh);
}
/** `n` chips fly from a spot, back toward (`tx`, `tz`), of these colours. `o.size` (m), `o.up` and `o.out` how hard, `o.leaf`: they are leaves, and sail down. */
export function chips(x, y, z, tx, tz, colours, n = 8, o = {}) {
  if (!chipMesh) makeChips();
  const a0 = Math.atan2(tx - x, tz - z);
  for (let k = 0; k < n; k++) {
    const i = nextBit; nextBit = (nextBit + 1) % CHIPS; const b = bits[i], a = a0 + rnd(-1.1, 1.1), v = rnd(0.5, 1.5) * (o.out || 1), r = o.spread || 0.08;
    Object.assign(b, { x: x + rnd(-r, r), y: y + rnd(-r, r) * 0.7, z: z + rnd(-r, r), vx: Math.sin(a) * v, vy: rnd(1.0, 2.5) * (o.up || 1), vz: Math.cos(a) * v, rx: rnd(0, 6), ry: rnd(0, 6), wx: rnd(-9, 9), wy: rnd(-9, 9), s: rnd(0.5, 1.2) * (o.size || 0.045), max: o.leaf ? 2.6 : 1.5, life: o.leaf ? 2.6 : 1.5, leaf: !!o.leaf, floor: null });
    chipMesh.setColorAt(i, C.set(colours[Math.floor(rnd(0, colours.length))]).multiplyScalar(rnd(0.85, 1.15)));
  }
  chipMesh.instanceColor.needsUpdate = true; chipMesh.visible = true;
}
function moveChips(dt) {
  if (!chipMesh || !chipMesh.visible) return;
  let any = false;
  bits.forEach((b, i) => {
    if (!(b.life > 0)) return; b.life -= dt; any = true;
    const g = b.leaf ? 1.5 : 8.5; b.vy -= g * dt; if (b.leaf) { b.vy = Math.max(b.vy, -0.9); b.vx += Math.sin(b.life * 5 + b.rx) * dt * 1.6; b.vz += Math.cos(b.life * 4 + b.ry) * dt * 1.6; }
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt;
    if (b.floor === null || (b.y < b.floor + 0.4 && Math.abs(b.vx) + Math.abs(b.vz) > 0.1)) b.floor = heightAt(b.x, b.z) + b.s * 0.4;
    if (b.y < b.floor) { b.y = b.floor; b.vy = b.vy < -1.2 && !b.leaf ? -b.vy * 0.28 : 0; b.vx *= 0.45; b.vz *= 0.45; b.wx *= 0.3; b.wy *= 0.3; }
    const s = b.s * Math.min(1, b.life * 3); M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.rx, b.ry, 0)), S1.set(s, s * (b.leaf ? 0.25 : 0.7), s)); if (b.life <= 0) M.makeScale(0, 0, 0); chipMesh.setMatrixAt(i, M);
  });
  chipMesh.instanceMatrix.needsUpdate = true; if (!any) chipMesh.visible = false;
}

// ───────────── a tree falls ─────────────
const falling = [], T0 = new THREE.Matrix4(), AX = new THREE.Vector3();
/** The tree tips over, away from (`fx`, `fz`), lies for a moment and is gone. `down(x, z)`: called when its crown strikes the ground there. */
export function fall(t, fx, fz, down) {
  const forms = world.roundTop && world.roundTop.formsOf ? world.roundTop.formsOf(t) : []; if (!forms.length || !t.m16) { down(t.x, t.z); return; }
  const parts = forms.map((f) => {
    const g = new THREE.BufferGeometry(); g.index = f.geo.index; for (const k in f.geo.attributes) if (k !== 'lodSwap') g.setAttribute(k, f.geo.attributes[k]);
    g.setAttribute('lodSwap', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    const m = new THREE.InstancedMesh(g, f.mat, 1); m.customDepthMaterial = f.depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.pooledLandmark = true;
    const c = t.shown || t.color; if (f.colored && c) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); c.toArray(m.instanceColor.array, 0); m.instanceColor.array[0] = redOf(c.r, t.bare); }
    scene.add(m); return m;
  });
  const way = Math.atan2(t.x - fx, t.z - fz), tall = t.top || 6 * t.s, ex = t.x + Math.sin(way) * tall * 0.8, ez = t.z + Math.cos(way) * tall * 0.8, rise = Math.atan2(heightAt(ex, ez) - heightAt(t.x, t.z), tall * 0.8);
  falling.push({ t, parts, m0: new THREE.Matrix4().fromArray(t.m16), way, tall, a: 0.015, v: 0.05, end: Math.PI / 2 - rise - 0.07, still: 0, down, ex, ez }); moveFalling(0);
}
function moveFalling(dt) {
  for (let i = falling.length - 1; i >= 0; i--) {
    const f = falling[i];
    if (!f.still) { f.v += (Math.sin(f.a) * 8.8 / Math.max(3, f.tall) + 0.05) * dt * 1.5; f.a += f.v * dt; if (f.a >= f.end) { f.a = f.end; if (f.v > 0.55) { f.v *= -0.16; f.hit = true; } else f.still = 0.001; if (!f.told) { f.told = true; f.down(f.ex, f.ez); } } } else f.still += dt;
    const gone = smooth(1.1, 1.9, f.still); if (gone >= 1) { for (const m of f.parts) { scene.remove(m); m.geometry.dispose(); m.dispose(); } falling.splice(i, 1); continue; }
    AX.set(Math.cos(f.way), 0, -Math.sin(f.way)); const { x, y, z } = f.t;
    T0.makeRotationAxis(AX, f.a); M.makeTranslation(x, y + 0.18 - gone * 0.9 * (0.4 + f.t.s * 0.5), z).multiply(T0).multiply(B.makeScale(1, 1 - gone * 0.25, 1)).multiply(T0.makeTranslation(-x, -y, -z)).multiply(f.m0);
    for (const m of f.parts) { m.setMatrixAt(0, M); m.instanceMatrix.needsUpdate = true; }
  }
}
export const treesFalling = () => falling.length;
// ── a stroke shakes it ──
const shaking = new Map(), buf = new Float32Array(16);
/** The tree shivers from a stroke that came from (`fx`, `fz`): it leans to and fro about its foot for a moment, the bigger the less. */
export function shiver(t, fx, fz) { if (t.m16 && world.roundTop && world.roundTop.lean) shaking.set(t, { way: Math.atan2(t.x - fx, t.z - fz), life: 0.42 }); }
function moveShaking(dt) {
  for (const [t, s] of shaking) {
    s.life -= dt; if (s.life <= 0) { shaking.delete(t); world.roundTop.lean(t, null); continue; }
    const a = 0.017 * clamp(1.5 - t.s * 0.45, 0.35, 1.2) * (s.life / 0.42) ** 1.6 * Math.sin((0.42 - s.life) * 46);
    AX.set(Math.cos(s.way), 0, -Math.sin(s.way)); M.makeTranslation(t.x, t.y, t.z).multiply(T0.makeRotationAxis(AX, a)).multiply(T0.makeTranslation(-t.x, -t.y, -t.z)).multiply(T0.fromArray(t.m16)); world.roundTop.lean(t, M.toArray(buf));
  }
}

// ── stumps ──
const STUMPS = 90; let stumps = null;
function makeStumps() {
  const S = new Shape(false, 21), BARK = '#7d5d42';
  S.post(1.32, 1.0, 0.3, 9, BARK, [0, 0, 0]); S.turned([[1.0, 0.3], [0.98, 0.36], [0.62, 0.4], [0, 0.385]], 9, (x, y) => (y > 0.37 ? '#e3bd86' : '#cfa269'), undefined, undefined, 1, { foot: false, jit: 0.16 });
  for (const [a, w] of [[0.4, 1], [1.9, 0.8], [3.3, 1.1], [4.9, 0.9]]) S.stick([Math.cos(a) * 0.8, 0.16, Math.sin(a) * 0.8], [Math.cos(a) * (1.9 + w * 0.3), -0.12, Math.sin(a) * (1.9 + w * 0.3)], 0.34 * w, 0.1, 5, BARK);
  stumps = new THREE.InstancedMesh(S.build().still, weatherize(std('#ffffff', { vertexColors: true }), 'std'), STUMPS); stumps.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(STUMPS * 3).fill(1), 3);
  stumps.count = 0; stumps.visible = false; stumps.frustumCulled = false; stumps.castShadow = stumps.receiveShadow = true; scene.add(stumps);
}
/** Where the felled trees near you stood (world/wilds.js tells, as it sets out those that stand). */
export function setStumps(list) {
  if (!list.length && !stumps) return; if (!stumps) makeStumps();
  const n = Math.min(STUMPS, list.length);
  for (let i = 0; i < n; i++) { const t = list[i], r = clamp((t.br || 0.32) * t.s * 0.62, 0.12, 1.4), k = 0.75 + 0.3 * hash(Math.round(t.ry * 1e4), 3), pale = t.family === 'birch' ? 1.9 : 1; M.compose(P.set(t.x, t.y + 0.1, t.z), Q.setFromEuler(E.set(0, t.ry, 0)), S1.set(r, clamp(r * 3.4, 0.9, 2.1), r)); stumps.setMatrixAt(i, M); stumps.setColorAt(i, C.setScalar(k * pale)); }
  stumps.count = n; stumps.visible = n > 0; stumps.instanceMatrix.needsUpdate = true; stumps.instanceColor.needsUpdate = true;
}

// ── what you put down: a bundle ──
const BUNDLES = 24; let bundles = null;
export function setBundles(list) {
  if (!list.length && !bundles) return;
  if (!bundles) {
    const S = new Shape(false, 31); S.turned([[0.05, 0], [0.2, 0.03], [0.245, 0.13], [0.19, 0.25], [0.07, 0.31], [0.1, 0.37], [0.02, 0.36]], 9, (x, y) => (y > 0.29 ? '#e3c795' : '#cfa974'), undefined, undefined, 1, { jit: 0.2 }); S.add(new THREE.TorusGeometry(0.075, 0.016, 4, 9).rotateX(Math.PI / 2), '#a5482f', [0, 0.31, 0], undefined, 1, { foot: false }); S.ball(0.1, 0, '#c39a66', [0.13, 0.06, 0.1], [1, 0.6, 1]);
    bundles = new THREE.InstancedMesh(S.build().still, weatherize(std('#ffffff', { vertexColors: true }), 'std'), BUNDLES); bundles.count = 0; bundles.frustumCulled = false; bundles.castShadow = bundles.receiveShadow = true; scene.add(bundles);
  }
  const n = Math.min(BUNDLES, list.length); for (let i = 0; i < n; i++) { const h = list[i]; M.compose(P.set(h.x, heightAt(h.x, h.z) - 0.01, h.z), Q.setFromEuler(E.set(0, lot(h.x, h.z, 7) * TAU, 0)), S1.setScalar(1)); bundles.setMatrixAt(i, M); }
  bundles.count = n; bundles.visible = n > 0; bundles.instanceMatrix.needsUpdate = true;
}

// ───────────── the count that rises: a picture and "+4" ─────────────
const tags = []; let shelf = null;
export function rises(x, y, z, id, text) {
  if (!shelf) { shelf = document.createElement('div'); shelf.id = 'gains'; shelf.setAttribute('aria-hidden', 'true'); document.body.appendChild(shelf); }
  let g = tags.find((q) => q.t >= 1); if (!g) { if (tags.length > 6) g = tags.sort((a, b) => b.t - a.t)[0]; else { const el = document.createElement('div'); el.className = 'gain'; shelf.appendChild(el); g = { el, t: 1 }; tags.push(g); } }
  Object.assign(g, { x, y, z, t: 0, side: rnd(-0.16, 0.16) }); g.el.innerHTML = `${iconOf(id)}<b>${text}</b>`; g.el.hidden = false;
}
function moveTags(dt) {
  for (const g of tags) {
    if (g.t >= 1) continue; g.t += dt / 1.35; if (g.t >= 1) { g.el.hidden = true; continue; }
    P.set(g.x + g.side, g.y + 0.15 + 0.75 * (1 - (1 - g.t) ** 2), g.z); bentPoint(P, camera).project(camera);
    const off = P.z > 1 || Math.abs(P.x) > 1.1 || Math.abs(P.y) > 1.1; g.el.style.opacity = off ? 0 : String(smooth(0, 0.12, g.t) * (1 - smooth(0.62, 1, g.t)));
    g.el.style.transform = `translate(${((P.x * 0.5 + 0.5) * window.innerWidth).toFixed(1)}px, ${((0.5 - P.y * 0.5) * window.innerHeight).toFixed(1)}px) translate(-50%, -50%) scale(${(0.72 + 0.34 * smooth(0, 0.16, g.t) - 0.06 * smooth(0.16, 0.3, g.t)).toFixed(3)})`;
  }
}

/** Each frame. */
export function moveLook(dt) { moveChips(dt); if (shaking.size) moveShaking(dt); if (falling.length) moveFalling(dt); if (tags.length) moveTags(dt); }

// ───────────── sound ─────────────
/** A tone that dies away: `from` to `to` Hz over `len` seconds. */
function tone(v, type, from, to, len, vol, at = 0) { const { ctx, out, t } = v, o = ctx.createOscillator(), g = ctx.createGain(), s = t + at; o.type = type; o.frequency.setValueAtTime(from, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + len); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(vol, s + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, s + len); o.connect(g).connect(out); o.start(s); o.stop(s + len + 0.03); }
/** A breath of noise through a filter, `f0` to `f1` Hz. */
function hiss(v, type, f0, f1, q, len, vol, at = 0, swell = 0.004) { const { ctx, out, t } = v, n = noise(ctx), f = ctx.createBiquadFilter(), g = ctx.createGain(), s = t + at; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, s); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), s + len); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(vol, s + swell); g.gain.exponentialRampToValueAtTime(0.0001, s + Math.max(len, swell + 0.02)); n.connect(f).connect(g).connect(out); n.start(s, rnd(0, 3)); n.stop(s + len + 0.05); }
const k = () => rnd(0.92, 1.08);
const SOUNDS = {
  wood: (v) => { hiss(v, 'bandpass', 760 * k(), 420, 2.2, 0.1, 1.5); tone(v, 'sine', 190 * k(), 95, 0.12, 0.55); hiss(v, 'highpass', 2600, 3000, 0.7, 0.03, 0.35); },
  stone: (v) => { hiss(v, 'bandpass', 2300 * k(), 1500, 3, 0.07, 1.4); tone(v, 'triangle', 1050 * k(), 700, 0.06, 0.3); tone(v, 'sine', 150, 80, 0.1, 0.5); for (let i = 0; i < 3; i++) hiss(v, 'bandpass', 1500 * k(), 900, 4, 0.05, 0.3, 0.08 + i * 0.055); },
  ore: (v) => { tone(v, 'triangle', 1980 * k(), 1900, 0.2, 0.26); tone(v, 'sine', 3110 * k(), 3080, 0.28, 0.13); hiss(v, 'bandpass', 2600, 1700, 2.5, 0.06, 1.2); tone(v, 'sine', 150, 80, 0.1, 0.45); },
  metal: (v) => { tone(v, 'triangle', 1480 * k(), 1450, 0.42, 0.25); tone(v, 'sine', 2790 * k(), 2770, 0.5, 0.15); tone(v, 'sine', 4350, 4320, 0.3, 0.06); hiss(v, 'highpass', 3000, 2500, 1, 0.04, 0.9); },
  glass: (v) => { for (const [f, d, a] of [[2650, 0.24, 0], [3720, 0.3, 0.02], [5100, 0.22, 0.05], [4260, 0.26, 0.1]]) tone(v, 'sine', f * k(), f, d, 0.14, a); hiss(v, 'highpass', 4200, 5200, 0.8, 0.12, 0.7); },
  chime: (v) => { const f = [784, 880, 988, 1175, 1319][Math.floor(rnd(0, 5))]; tone(v, 'sine', f, f, 1.5, 0.22); tone(v, 'sine', f * 2.01, f * 2, 1.0, 0.1, 0.01); tone(v, 'sine', f * 3.02, f * 3, 0.6, 0.05, 0.02); hiss(v, 'highpass', 4000, 5000, 1, 0.03, 0.5); },
  ice: (v) => { tone(v, 'sine', 2350 * k(), 2200, 0.13, 0.22); tone(v, 'triangle', 1250 * k(), 900, 0.08, 0.3); hiss(v, 'bandpass', 3800, 2400, 1.4, 0.12, 0.9); hiss(v, 'highpass', 5200, 4000, 1, 0.09, 0.4, 0.1); },
  dig: (v) => { hiss(v, 'lowpass', 900 * k(), 320, 0.8, 0.2, 1.6, 0, 0.03); tone(v, 'sine', 120, 62, 0.13, 0.6); hiss(v, 'bandpass', 1500, 700, 0.8, 0.16, 0.4, 0.22, 0.05); },
  sand: (v) => { hiss(v, 'bandpass', 2100 * k(), 1200, 0.7, 0.26, 0.8, 0, 0.06); hiss(v, 'highpass', 3000, 2300, 0.5, 0.34, 0.24, 0.2, 0.1); },
  oil: (v) => { tone(v, 'sine', 95, 230 * k(), 0.17, 0.75); tone(v, 'sine', 130, 330 * k(), 0.11, 0.4, 0.13); hiss(v, 'lowpass', 520, 260, 1, 0.24, 0.6, 0, 0.05); },
  mow: (v) => { hiss(v, 'bandpass', 2600, 5600 * k(), 1.1, 0.2, 0.9, 0, 0.08); hiss(v, 'bandpass', 1300, 900, 0.8, 0.22, 0.28, 0.13, 0.05); },
  tap: (v) => { hiss(v, 'bandpass', 1500 * k(), 900, 3, 0.11, 0.7, 0, 0.03); for (let i = 0; i < 2; i++) tone(v, 'sine', 900 * k(), 1500, 0.045, 0.3, 0.24 + i * 0.13); },
  pull: (v) => { hiss(v, 'bandpass', 1100 * k(), 1900, 1, 0.14, 0.55, 0, 0.05); },
  pick: (v) => { for (let i = 0; i < 3; i++) hiss(v, 'bandpass', 1900 * k(), 1200, 3, 0.04, 0.5, i * 0.09); },
  swing: (v) => { hiss(v, 'bandpass', 500, 1100, 1.4, 0.16, 0.22, 0, 0.09); },
  creak: (v) => { const { ctx, out, t } = v, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(74, t); for (let i = 1; i < 9; i++) o.frequency.linearRampToValueAtTime(74 - i * 3 + rnd(-9, 9), t + i * 0.13); f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = 3; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.7, t + 0.2); g.gain.linearRampToValueAtTime(0.35, t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.25); hiss(v, 'bandpass', 900, 2600, 0.7, 1.5, 0.35, 0.2, 1.1); },
  crash: (v) => { tone(v, 'sine', 88, 34, 0.5, 1.4); hiss(v, 'lowpass', 700, 130, 0.7, 0.55, 1.9); hiss(v, 'bandpass', 2600, 1300, 0.6, 1.1, 0.7, 0.02, 0.05); for (let i = 0; i < 5; i++) hiss(v, 'bandpass', 900 * k(), 500, 5, 0.05, 0.7, 0.05 + i * 0.09); },
  crumble: (v) => { for (let i = 0; i < 7; i++) hiss(v, 'bandpass', 900 * rnd(0.6, 1.6), 500, 3, 0.09, 0.8 - i * 0.08, i * 0.06); tone(v, 'sine', 110, 50, 0.3, 0.7); },
  full: (v) => { tone(v, 'triangle', 320, 240, 0.16, 0.3); tone(v, 'triangle', 240, 180, 0.2, 0.25, 0.13); },
  done: (v) => { tone(v, 'sine', 523, 523, 0.3, 0.16); tone(v, 'sine', 784, 784, 0.45, 0.14, 0.11); },
};
/** One of the sounds, from a spot. */
export function sound(name, x, z, vol = 1, range = 42) { const v = voice(x, z, range, 0.55 * vol, 'ambience'); if (v && SOUNDS[name]) SOUNDS[name](v); }
