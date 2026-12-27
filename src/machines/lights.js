// The machines' lamps, from dusk to dawn. A boat that lies moored keeps the lantern at its stern alight, as boats do, so that you find it again in the dark; what has wheels or wings
// lights the way before it while you are in it, and what flies wears a red light at the end of its left wing and a green one at the end of its right. Under the balloon it is the
// fire that lights the envelope. No light of three's is added for any of it (their number never changes: core/ahead.js): what you see of a lamp is a small picture of its glow, and of
// its beam where the air is thick; and what it throws on the land, the water and on you is one of the twelve lamps that all is lit by (core/atmosphere.js), in the place of the one
// furthest from you.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { hooks } from '../core/state.js';
import { clamp, damp, smooth } from '../core/math.js';
import { player } from '../characters/player.js';
import { cur } from '../systems/time.js';
import { wx } from '../systems/weather.js';
import { quality } from '../systems/quality.js';
import { ride, inSight } from '../systems/ride.js';
import { landUnder } from '../world/terrain.js';

const WARM = '#ffb868', WHITE = '#ffe2b4', FIRE = '#ff9a4a', RED = '#ff4a3c', GREEN = '#46e696';
/**
 * What each shows by night. size: how wide its lamps glow (metres); round: to all sides (a lantern), not ahead; stay: lit while nobody is in it too; by(s): how bright (0..1);
 * ahead: its light lies so many metres before it on the ground, up to `high` metres under it; within: how high in it more of it hangs (the envelope); beam: how far its beam shows.
 */
const SHOWS = {
  bicycle: { size: 0.55, ahead: [3, 8], beam: 7, by: (s) => 0.35 + 0.65 * Math.min(1, Math.abs(s.v) / 4) }, // (its wheel makes the light: the faster, the brighter)
  buggy: { size: 0.8, colour: WHITE, ahead: [5, 12, 19], beam: 15 },
  sailboat: { size: 1.3, round: true, stay: true },
  balloon: { size: 1.8, colour: FIRE, round: true, by: (s) => clamp(s.burn || 0, 0, 1), within: [5.4, 8.8] },
  seaplane: { size: 1, colour: WHITE, ahead: [7, 15], high: 36, beam: 15 },
  jet: { size: 0.9, colour: WHITE, ahead: [8, 16, 24], high: 60, beam: 18 },
  supersonic: { size: 0.9, colour: WHITE, ahead: [9, 17, 26], high: 70, beam: 18 },
};
const V3 = THREE.Vector3, FAR = new V3(0, -1e4, 0);

// ── what you see of a lamp ─────────────────────────────────────
let flare = null, used = 0, shining = 0;
const glows = [], beams = [], look = { transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending };
const show = (o, list) => { o.renderOrder = 4; o.userData.pooledLandmark = true; list.push(o); scene.add(o); return o; }; // (after the water, or it would lie over them)
/** A small hot middle and a wide faint ring of light about it. */
function flareTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [0.05, 1], [0.1, 0.52], [0.2, 0.24], [0.42, 0.08], [0.7, 0.02], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const to = new V3();
/** A glow at a place. From far off it is a point of light, and does not grow too small to be seen. */
function glow(at, size, colour, k) {
  if (k < 0.01) return; if (!flare) flare = flareTex();
  const s = glows[used] || show(new THREE.Sprite(new THREE.SpriteMaterial({ map: flare, ...look })), glows), d = to.copy(camera.position).sub(at).length(), w = size * (1.6 + d / 45); used++;
  s.visible = true; s.position.copy(at).addScaledVector(to, Math.min(0.2, d * 0.1) / Math.max(d, 0.01)); s.scale.set(w, w, 1); // (a little toward you, or the lamp's own ring would cut it)
  s.material.color.set(colour); s.material.opacity = Math.min(1, k * (1 - 0.5 * smooth(150, 450, d)));
}
/** A sheet one metre long: bright along its middle, nothing at its edges and its end. */
function beamShape() {
  const across = [[-1, 0], [-0.5, 0.3], [0, 1], [0.5, 0.3], [1, 0]], along = [[0, 0.7], [0.06, 1], [0.18, 0.62], [0.4, 0.28], [0.7, 0.08], [1, 0]], W = across.length, p = [], c = [], idx = [], g = new THREE.BufferGeometry();
  for (const [z, a] of along) for (const [x, b] of across) { p.push(x * (0.012 + 0.2 * z), 0, z); c.push(a * b, a * b, a * b); }
  for (let i = 0; i < along.length - 1; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g;
}
const up = new V3(), side = new V3(), way = new V3(), basis = new THREE.Matrix4();
/** A beam from a place along `dir`: that sheet, always turned toward you about the way the light goes. */
function beam(at, dir, long, colour, k) {
  if (k < 0.012 || quality.level === 'low') return;
  up.copy(camera.position).sub(at); up.addScaledVector(dir, -up.dot(dir)); if (up.lengthSq() < 1e-4) return; side.crossVectors(up.normalize(), dir);
  const b = beams[shining] || show(new THREE.Mesh(beams.length ? beams[0].geometry : beamShape(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...look })), beams); shining++;
  basis.makeBasis(side.multiplyScalar(long), up, way.copy(dir).multiplyScalar(long)).setPosition(at); b.matrixAutoUpdate = b.frustumCulled = false; b.matrix.copy(basis); b.matrixWorldNeedsUpdate = true;
  b.visible = true; b.material.color.set(colour); b.material.opacity = Math.min(1, k);
}

// ── what it throws ─────────────────────────────────────────────
const mine = Array.from({ length: 9 }, () => Object.assign(new V3(), { lamp: null, seen: new V3() })), rows = [], off = (q) => (q.x - player.x) ** 2 + (q.z - player.z) ** 2; let n = 0;
/** One of the twelve, `k` bright (0..1; dimmer is higher up, for a lamp's light goes by how near it is). `lamp`: there is a lamp to be seen at that place, so the water mirrors it. */
function throwAt(at, k, lamp) { if (n >= mine.length || k < 0.03) return; const q = mine[n++]; q.copy(at); q.y += (1 - Math.min(1, k)) * 7.5; q.lamp = lamp ? q.seen.copy(at) : FAR; }
/** The lamps the land is lit by, with the machines' among them in the place of those furthest from you; `mirrored` is given what the water shows of them. */
export function withLights(spots, mirrored) {
  let all = spots;
  if (n) {
    all = rows; rows.length = 0; for (let i = 0; i < Math.min(12, spots.length); i++) rows.push(spots[i]);
    for (let i = 0; i < n; i++) { let at = rows.length, far = off(mine[i]); if (at > 11) { at = -1; rows.forEach((q, j) => { const d = q.seen ? -1 : off(q); if (d > far) { far = d; at = j; } }); } if (at >= 0) rows[at] = mine[i]; }
  }
  for (let i = 0; i < 12; i++) mirrored[i] = (all[i] && all[i].lamp) || all[i] || FAR; return all;
}

const P = new V3(), F = new V3(), Q = new V3();
/** One machine's lamps for this frame. `s`: how it goes, if you are on it; `near`: it lights what is about it too. */
function light(e, L, s, near, dt, t, thick) {
  const m = e.m, on = s || L.stay ? 1 : 0; m.lit = damp(m.lit || 0, on, on ? 4 : 6, dt); if (m.lit < 0.02 || !m.lamps) return;
  const flick = L.round ? 1 + Math.sin(t * 7.3 + e.it.id) * 0.04 + Math.sin(t * 12.7) * 0.03 : 1, k = m.lit * (s && L.by ? L.by(s) : 1) * flick, colour = L.colour || WARM;
  m.lamps.forEach((o, i) => {
    o.updateWorldMatrix(true, false); P.setFromMatrixPosition(o.matrixWorld); F.setFromMatrixColumn(o.matrixWorld, 2).normalize();
    glow(P, L.size, colour, cur.eve * k * (L.round ? 0.9 : 0.3 + 0.7 * smooth(-0.3, 0.6, Q.copy(camera.position).sub(P).normalize().dot(F)))); // (a lamp that shines ahead is dull from behind)
    if (L.beam && i < 2) beam(P, F, L.beam, colour, cur.eve * k * thick);
    if (i || !near) return; throwAt(P, L.round ? k : k * 0.7, true);
    if (L.within) for (const h of L.within) throwAt(Q.set(0, h, 0).applyMatrix4(m.g.matrixWorld), k);
    if (!L.ahead) return; F.y = 0; F.normalize(); const high = L.high || 14; // (on the ground before it, as long as that is near under it. Over water nothing: it gives no light back)
    for (const d of L.ahead) { const x = P.x + F.x * d, z = P.z + F.z * d, g = landUnder(x, z); if (g > 0.02) throwAt(Q.set(x, g + 1.2, z), k * (1 - d / 75) * (1 - smooth(0.35 * high, high, P.y - g))); }
  });
  if (!s) return;
  if (m.tips) m.tips.forEach((o, i) => { o.updateWorldMatrix(true, false); glow(P.setFromMatrixPosition(o.matrixWorld), 0.5, i ? GREEN : RED, cur.eve * m.lit * 0.9); });
  const fire = m.tail && (m.fires ? m.fires[0] : m.fire), hot = fire && fire.visible ? clamp(fire.scale.z, 0, 1) : 0; // (a jet's fire: how long it is just now)
  if (hot > 0.05) { m.tail.updateWorldMatrix(true, false); P.setFromMatrixPosition(m.tail.matrixWorld); glow(P, 2 + hot, FIRE, cur.eve * hot * 0.5); throwAt(P, hot, true); }
}

export function initLights() {
  hooks.frame.push((dt, t) => {
    used = shining = n = 0; for (const e of inSight()) if (e.m.glow) e.m.glow.value = (e.m.heat || 0) * (0.08 + 0.4 * cur.eve); // (the balloon's cloth, lit up from within)
    if (cur.eve > 0.02) {
      const thick = 0.07 + 0.4 * clamp(wx.fog + 0.35 * wx.rain + 0.5 * wx.snow, 0, 1), on = ride.on ? ride.m : null;
      for (const e of inSight()) { const L = SHOWS[e.it.kind], s = e.m === on ? ride : null; if (L) light(e, L, s, s || off(e.it) < 3600, dt, t, thick); }
    }
    for (let i = used; i < glows.length; i++) glows[i].visible = false;
    for (let i = shining; i < beams.length; i++) beams[i].visible = false;
  });
}
/** For tests: how many glows and beams are drawn, and where light is thrown. */
export const lightsView = () => ({ glows: used, beams: shining, throws: mine.slice(0, n).map((q) => ({ x: q.x, y: q.y, z: q.z, lamp: q.lamp !== FAR })) });
