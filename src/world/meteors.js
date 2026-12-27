// What falls from the rock as it comes nearer, and what it does to the ground under your feet (docs/around-the-world.md,
// "The 80 days"). Falling stars, by night and by day, that fan out from where it stands; now and then a piece that comes
// down near you, with a flash, a blow and a cloud of dust, and leaves a small crater that smokes for some hours and has a
// lump of iron in it; and quakes: a rumble, the view trembles, small stones hop and roll.
//
// When each of them comes is settled in systems/doom.js. Where a piece falls is settled here, by its lots and by where you
// are: never near you, nor on anything built, a path or water. The craters are kept (`store.doom.craters`), so they lie
// there still when you come back.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { reduceMotion } from '../core/env.js';
import { TAU, clamp, smooth, lerp, rnd, mulberry32 } from '../core/math.js';
import { hooks, obstacles } from '../core/state.js';
import { BEND_GLSL, bendU } from '../core/bend.js';
import { BALL, onCross, onRebase } from '../core/fold.js';
import { std, weatherize, glowTex, windWayU } from '../core/materials.js';
import { rawHeight, heightAt, slopeAt, walkable, onIce, riverNear, tarnDepth, trailDist, siteAt, shrineSiteAt, lakeT } from '../core/shape.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { registerAction, moving } from '../systems/actions.js';
import { camForward } from '../systems/input.js';
import { audio, playing, voice } from '../systems/audio.js';
import { builtAt, dust } from '../systems/build.js';
import { daysGone } from '../systems/clock.js';
import { doom, onDoom, quakeNow, dropOne, shake } from '../systems/doom.js';
import { give, have, room } from '../systems/items.js';
import { keep } from '../systems/kept.js';
import { store, saveSoon } from '../systems/save.js';
import { cur } from '../systems/time.js';
import { onQualityChange } from '../systems/quality.js';
import { wx } from '../systems/weather.js';
import { rockData } from '../opening/rock.js';
import { chips, rises, sound } from '../features/gatherlook.js';
import { registerCommand } from '../ui/console.js';
import { toast } from '../ui/hud.js';
import { NOISE3 } from './globelook.js';
import { sky } from './sky.js';
import { treadGrass } from './grassfield.js';
import { treeSpots } from './vegetation.js';

let low = false, T = 0;
const uT = { value: 0 }, uDay = { value: 1 };

// ── Streaks: a head of light, a tail behind it, and the smoke it leaves ──────────────
// A ribbon from where it began to where its head is now, always broadside on. `iFrom`, `iTo`: its two ends, and in the fourth when it began and how long it
// flies; `iKind`: how broad, how long its tail (a share of its way), how much smoke, how bright. In the sky they are ways to look, on the dome; near you, places.
// (`slow`: not a thing that falls but one that climbs, half a minute long: faster and faster, straight up first and then leaning over; its thread of smoke
// stands in the air for a while, and its light goes out as a star does behind thin cloud)
function ribbons(n, near, slow = false) {
  const LIFE = slow ? 60 : 9, GROWS = slow ? 0.075 : 0.55, FADES = slow ? 0.042 : 0.34, AFTER = slow ? 50 : 11, N = near ? 40 : slow ? 60 : 18, at = [], ix = [], g = new THREE.InstancedBufferGeometry();
  for (let i = 0; i <= N; i++) { at.push(i / N, -1, 0, i / N, 1, 0); if (i < N) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  if (slow) { const a = at.length / 3; at.push(-1, -1, 1, 1, -1, 1, -1, 1, 1, 1, 1, 1); ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } // (and the glow about its flame)
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
  const A = ['iFrom', 'iTo', 'iKind'].map((k) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b; });
  for (let i = 0; i < n; i++) A[0].setW(i, -1e6);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: Object.assign({ uT, uDay, uWay: windWayU }, bendU), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, defines: near ? { NEAR: 1 } : slow ? { SLOW: 1 } : {},
    vertexShader: `attribute vec4 iFrom, iTo, iKind; uniform float uT; uniform vec3 uWay; varying vec2 vP; varying vec4 vK; varying float vHead, vAge, vGlow; ${BEND_GLSL}
      void main() {
        float t = uT - iFrom.w, k = t / iTo.w, head = clamp(k, 0.0, 1.0); vGlow = position.z;
        #ifdef SLOW
          head = pow(head, 1.55); float s = head * mix(position.x, 1.0, position.z), age = max(t - pow(s, 1.0 / 1.55) * iTo.w, 0.0);
        #else
          float s = head * position.x, age = max(t - s * iTo.w, 0.0); // (age: how long ago the head went by here)
        #endif
        vHead = head; vAge = age; vK = iKind; vP = vec2(s, position.y); vec4 p;
        float wide = iKind.x * (1.0 + iKind.z * min(age, ${LIFE.toFixed(1)}) * ${GROWS});
        #ifdef NEAR
          vec3 a = mix(iFrom.xyz, iTo.xyz, s) + vec3(uWay.x, 0.12, uWay.y) * age * 1.6, to = cameraPosition - a; float far = length(to); vec3 side = normalize(cross(to, iTo.xyz - iFrom.xyz) + 1e-5);
          p = projectionMatrix * bent(viewMatrix * vec4(a + side * position.y * max(wide, far * 0.0016), 1.0));
        #else
          #ifdef SLOW
            vec3 up = vec3(iFrom.x, iTo.y * 0.8, iFrom.z), a = mix(mix(iFrom.xyz, up, s), mix(up, iTo.xyz, s), s), on = mix(up - iFrom.xyz, iTo.xyz - up, s), side = normalize(cross(a, on)); a = normalize(a);
            a += side * iKind.x * 1.6 * sin(s * 31.0 + iFrom.w) * min(age * 0.05, 1.0); // (the winds up there draw it crooked)
            if (position.z > 0.5) { wide = 0.075; a += normalize(on) * position.x * wide; vP = position.xy; }
          #else
            vec3 a = normalize(mix(iFrom.xyz, iTo.xyz, s)), side = normalize(cross(a, iTo.xyz - iFrom.xyz));
          #endif
          p = projectionMatrix * modelViewMatrix * vec4((a + side * position.y * wide) * 640.0, 1.0); p.z = p.w;
        #endif
        gl_Position = t < 0.0 || t > iTo.w + 1.0 + iKind.z * ${AFTER.toFixed(1)} ? vec4(0.0, 0.0, 2.0, 1.0) : p;
      }`,
    fragmentShader: `uniform float uT, uDay; varying vec2 vP; varying vec4 vK; varying float vHead, vAge, vGlow; ${NOISE3}
      void main() {
        if (vGlow > 0.5) { float r = length(vP), g = max(exp(-r * 5.5) - 0.012, 0.0) + 1.6 * exp(-r * r * 420.0), f = (1.0 - smoothstep(0.62, 1.0, vHead)) * (0.90 + 0.10 * sin(uT * 31.0) * sin(uT * 17.0)) * mix(1.0, 0.55, uDay); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.66, 0.34) * g * f * 0.9, 0.0); return; }
        float grown = 1.0 + vK.z * min(vAge, ${LIFE.toFixed(1)}) * ${GROWS}, y = vP.y * grown, d = (vHead - vP.x) / vK.y, out1 = ${slow ? '1.0 - smoothstep(0.62, 1.0, vHead)' : '1.0 - smoothstep(0.0, 0.5, vAge - d * 0.0) * step(1.0, vHead)'};
        float tail = pow(max(1.0 - d, 0.0), 2.4) * exp(-y * y * 4.0), core = exp(-y * y * 9.0) * exp(-d * 7.0);
        vec3 c = (vec3(1.0, 0.52, 0.2) * tail + vec3(1.0, 0.88, 0.7) * tail * tail + vec3(1.0, 0.97, 0.9) * core * 1.8) * vK.w * out1;
        float a = 0.0;
        if (vK.z > 0.0) { float n = fbm3(vec3(vP.x * 46.0, vP.y * grown * 0.8, vAge * ${slow ? 0.06 : 0.25}), 3); a = vK.z * smoothstep(1.0, 0.25, abs(vP.y)) * smoothstep(0.02, 0.35, vAge) * exp(-vAge * ${FADES}) * smoothstep(0.0, 0.12, vP.x) * smoothstep(0.25, 0.7, n + 0.18) * 0.8; }
        vec3 smoke = mix(vec3(0.16, 0.17, 0.24), vec3(0.93, 0.9, 0.86), uDay);${slow ? ' smoke = mix(smoke, mix(vec3(0.55, 0.64, 0.86), vec3(1.0), uDay), smoothstep(0.12, 0.75, vP.x)); // (it climbs into the sun, which has set for you)' : ''}
        if (max(max(c.r, c.b), a) < 0.004) discard;
        gl_FragColor = vec4(c + smoke * a, a);
      }`,
  }));
  m.frustumCulled = false; m.visible = false; let next = 0, until = -1;
  return {
    m, launch(from, to, secs, kind) { const i = next; next = (next + 1) % n; A[0].setXYZW(i, from.x, from.y, from.z, uT.value); A[1].setXYZW(i, to.x, to.y, to.z, secs); A[2].setXYZW(i, ...kind); A.forEach((b) => { b.needsUpdate = true; }); until = Math.max(until, uT.value + secs + 1 + kind[2] * AFTER); m.visible = true; return i; },
    step() { if (m.visible && uT.value > until) m.visible = false; },
  };
}
let inSky = null, climbs = null, nearYou = null, nextIn = 4;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
/** A falling star: it flies away from where the rock stands, the slower and the shorter the nearer to it. One in nine is a great one, that leaves smoke and is heard a while after. `ahead`: where you look. */
function shootingStar(great = rnd() < 0.11, ahead = false) {
  const D = v1.copy(doom.dir); if (D.y < -0.25) D.y = -0.25; D.normalize();
  for (let k = 0; k < 14; k++) {
    v2.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); if (ahead && k < 9) { const f = camForward(); v2.multiplyScalar(0.8).add(v3.set(f.x, 0.55, f.z)); } v2.normalize();
    const from = Math.acos(clamp(v2.dot(D), -1, 1)); if (v2.y < 0.14 || from < 0.16 || from > 1.9) continue;
    const go = v3.copy(v2).addScaledVector(D, -v2.dot(D)).normalize(), way = Math.sin(Math.min(from, 1.57)) * rnd(0.3, 0.62) * (great ? 1.25 : 1), to = v2.clone().multiplyScalar(Math.cos(way)).addScaledVector(go, Math.sin(way)); if (to.y < 0.03) continue;
    const secs = (great ? 1.9 : 0.75) * rnd(0.8, 1.25); inSky.launch(v2, to, secs, [great ? 0.0062 : rnd(0.0016, 0.0028), great ? 0.42 : 0.6, great ? 0.9 : 0, great ? 1.7 : rnd(0.55, 1.1)]);
    if (great) later(secs + rnd(2.5, 5), () => thump(player.x + to.x * 300, player.z + to.z * 300, 0.35, 420));
    return true;
  }
  return false;
}

/** How high the land stands before the sky, looking out at a heading (radians over the level). */
function skyline(yaw) { let m = 0; for (const d of [40, 80, 140, 220, 340, 500, 720, 1000, 1400, 1900, 2600, 3500]) m = Math.max(m, (rawHeight(player.x + Math.sin(yaw) * d, player.z + Math.cos(yaw) * d) - player.y - 1.6) / d - d / (2 * BALL)); return Math.atan(m); }
/** Another ship, seen from the ground (features/others.js): within `about` of a heading, where the land hides least, it climbs from behind the skyline, and arcs over to the side `lean` (radians) says. */
export function shipClimbs(yaw, lean = 0.8, about = 0.6, secs = 40) {
  let best = yaw, low = Infinity; for (let k = -4; k <= 4; k++) { const a = yaw + (k / 4) * about, h = skyline(a) + skyline(a + lean * 0.4) * 0.5 + Math.abs(k) * 0.012; if (h < low) { low = h; best = a; } }
  const from = skyline(best), high = Math.min(0.95, from + 0.44); climbs.launch(v1.set(Math.sin(best), Math.sin(from) - 0.035, Math.cos(best)), v2.set(Math.sin(best + lean) * Math.cos(high), Math.sin(high), Math.cos(best + lean) * Math.cos(high)), secs, [0.0042, 0.075, 0.95, 1.7]); later(8, () => rumble(0.12, 17));
}

// ── What is heard ──────────────────────────────────────────────
const waiting = [];
/** Do something so many seconds (of play) from now. */
const later = (secs, fn) => { waiting.push([T + secs, fn]); };
function hiss(v, buf, type, f0, f1, q, len, vol, at = 0, swell = 0.01) {
  const { ctx, out, t } = v, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), a = t + at; s.buffer = buf; s.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, a); f.frequency.exponentialRampToValueAtTime(f1, a + len); g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(vol, a + swell); g.gain.exponentialRampToValueAtTime(0.0001, a + len);
  s.connect(f).connect(g).connect(out); s.start(a, Math.random() * 3); s.stop(a + len + 0.05);
}
/** The blow of something heavy that comes down: a deep thump, the roll of it after, and (near) earth pattering down. */
export function thump(x, z, vol = 1, range = 700, patter = false) {
  const v = voice(x, z, range, vol, 'ambience'); if (!v) return; const { ctx, out, t } = v, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(26, t + 1.1); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3); o.connect(g).connect(out); o.start(t); o.stop(t + 1.4);
  hiss(v, audio.brownBuf, 'lowpass', 900, 60, 0.6, 3.4, 2.4, 0, 0.015); if (patter) for (let i = 0; i < 16; i++) hiss(v, audio.whiteBuf, 'bandpass', rnd(700, 2200), 500, 4, 0.07, rnd(0.15, 0.6), 0.5 + i * 0.09 + rnd(0, 0.08));
}
/** The rumble of a quake, `secs` long. */
export function rumble(strong, secs) {
  if (!playing()) return; const ctx = audio.ctx, t = ctx.currentTime + 0.02, g = ctx.createGain(), f = ctx.createBiquadFilter(), s = ctx.createBufferSource(), w = ctx.createOscillator(), wg = ctx.createGain(), am = ctx.createGain();
  s.buffer = audio.brownBuf; s.loop = true; s.playbackRate.value = 0.6; f.type = 'lowpass'; f.frequency.setValueAtTime(70, t); f.frequency.linearRampToValueAtTime(70 + 130 * strong, t + secs * 0.35); f.frequency.linearRampToValueAtTime(55, t + secs);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.45 + 0.75 * strong, t + 1.6); g.gain.setValueAtTime(0.45 + 0.75 * strong, t + secs * 0.5); g.gain.linearRampToValueAtTime(0.0001, t + secs + 1.2);
  am.gain.value = 0.72; w.frequency.value = 7.3; wg.gain.value = 0.3; w.connect(wg).connect(am.gain); s.connect(f).connect(am).connect(g).connect(audio.buses.ambience); s.start(t, Math.random() * 3); s.stop(t + secs + 1.3); w.start(t); w.stop(t + secs + 1.3);
}

// ── A piece that comes down near you ───────────────────────────
/** A spot for it, 60 to 260 m from you and mostly before you: open ground, with nothing on it that is built, no path, no water and no tree. */
function spotFor(lot, reach = 1) {
  const f = camForward(), yaw = Math.atan2(f.x, f.z);
  for (let k = 0; k < 40; k++) {
    const a = yaw + (lot(k * 2) - 0.5) * (k < 24 ? 2.0 : TAU), d = (62 + 170 * lot(k * 2 + 1) ** 1.3) * reach, x = player.x + Math.sin(a) * d, z = player.z + Math.cos(a) * d, h = heightAt(x, z);
    if (h < 0.9 || !walkable(x, z) || onIce(x, z) || slopeAt(x, z) > 0.42 || lakeT(x, z) < 1.25 || trailDist(x, z) < 7 || tarnDepth(x, z) > 0) continue;
    const r = riverNear(x, z); if (r && r.d < r.w / 2 + 6) continue;
    if (siteAt(x, z, 12) || shrineSiteAt(x, z, 34) || builtAt(x, z, 12) || (store.camp && Math.hypot(store.camp.x - x, store.camp.z - z) < 26) || (Array.isArray(store.machines) && store.machines.some((m) => Math.hypot(m.x - x, m.z - z) < 16))) continue;
    if (obstacles.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 30) || treeSpots.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 22) || craters().some((c) => Math.hypot(c.x - x, c.z - z) < 14)) continue;
    return { x, z, y: h };
  }
  return null;
}
const falls = []; let halo = null, flashS = null, flash = 0, jolt = 0;
/** How brightly a piece that has just come down lights the land (0..1): world/asteroid.js adds it to the light. */
export const flashNow = () => flash;
function sprite(colour, additive) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: colour, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending })); s.visible = false; s.userData.pooledLandmark = true; scene.add(s); return s; }
/** Let a piece fall near you, by the lots of its hour; false if there is no place for it (then it comes down beyond the hills, and only its light and its thunder reach you). */
export function letFall(lot) {
  const at = spotFor(lot); if (!nearYou) { nearYou = ribbons(3, true); nearYou.m.renderOrder = 4; scene.add(nearYou.m); }
  if (!at) { shootingStar(true, true); return false; }
  // it comes from where the rock stands, but never so low that a hill would stop it, nor so steep that you would not see it come
  const a = Math.atan2(doom.dir.x, doom.dir.z) + (lot(90) - 0.5) * 0.7, el = clamp(Math.asin(clamp(doom.dir.y, -1, 1)), 0.55, 1.0), from = v1.set(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)).multiplyScalar(1500).add(v2.set(at.x, at.y, at.z)).clone(), secs = 3.4;
  nearYou.launch(from, v2, secs, [1.7, 0.3, 1, 1.5]); falls.push({ from, to: v2.clone(), t0: T, secs, at, lot });
  { const v = voice(at.x, at.z, 620, 0.9, 'ambience'); if (v) { hiss(v, audio.whiteBuf, 'bandpass', 420, 2100, 0.7, secs + 0.35, 0.75, 0, secs); hiss(v, audio.brownBuf, 'lowpass', 160, 900, 0.7, secs + 0.35, 1.3, 0, secs); } }
  return true;
}
const clods = { mesh: null, list: [] }, column = [];
function thrown(x, y, z) {
  if (!clods.mesh) { clods.mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), std('#4a392c'), 26); clods.mesh.frustumCulled = false; clods.mesh.castShadow = true; clods.mesh.userData.pooledLandmark = true; scene.add(clods.mesh); }
  clods.list = Array.from({ length: 26 }, () => { const a = rnd(0, TAU), v = rnd(4, 13); return { x, y: y + 0.3, z, vx: Math.cos(a) * v, vy: rnd(7, 17), vz: Math.sin(a) * v, s: rnd(0.09, 0.32), r: rnd(0, 6), w: rnd(-8, 8), life: rnd(3, 5) }; }); clods.mesh.visible = true;
  for (let i = 0; i < (low ? 9 : 18); i++) { let p = column[i]; if (!p) column.push(p = { s: sprite('#8a7763', false) }); const a = rnd(0, TAU), o = rnd(0, 1); Object.assign(p, { x: x + Math.cos(a) * o * 2, y: y + 0.6, z: z + Math.sin(a) * o * 2, vx: Math.cos(a) * (1 + 3.4 * o), vz: Math.sin(a) * (1 + 3.4 * o), vy: rnd(2.2, 7.5) * (1.15 - o * 0.7), size: rnd(3, 6.5), t: -rnd(0, 0.25), max: rnd(4, 7) }); p.s.visible = true; }
}
const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), M = new THREE.Matrix4(), E = new THREE.Euler(), C = new THREE.Color();
function moveFalls(dt) {
  if (nearYou) nearYou.step(); if (inSky) { inSky.step(); climbs.step(); }
  let lit = 0;
  for (let i = falls.length - 1; i >= 0; i--) {
    const f = falls[i], k = (T - f.t0) / f.secs; if (!halo) { halo = sprite('#ffb878', true); flashS = sprite('#ffe2bd', true); }
    if (k < 1) { P.lerpVectors(f.from, f.to, k); const d = P.distanceTo(camera.position); halo.visible = true; halo.position.copy(P); halo.scale.setScalar(Math.max(13, d * 0.055) * rnd(0.93, 1.07)); halo.material.opacity = 0.9 * smooth(0, 0.12, k); lit = Math.max(lit, 0.32 * k * k); continue; }
    if (!f.hit) {
      f.hit = true; halo.visible = false; flashS.visible = true; flashS.position.copy(f.to); flashS.position.y += 3; f.dark = 1; const d = Math.hypot(f.at.x - player.x, f.at.z - player.z);
      thrown(f.at.x, f.at.y, f.at.z); dust(f.at.x, f.at.z, 3.4, 16, '#8f7d68'); later(d / 340, () => thump(f.at.x, f.at.z, 1, 760, true)); later(d / 900, () => { jolt = Math.max(jolt, 0.9 * (1 - smooth(40, 300, d)) + 0.12); });
      dig(f.at, f.lot); for (const fn of heard) fn(f.at, d);
    }
    f.dark -= dt / 0.7; const on = Math.max(0, f.dark); flashS.material.opacity = on * on; flashS.scale.setScalar(16 + 60 * (1 - on * on * on)); lit = Math.max(lit, on * on); if (on <= 0) { flashS.visible = false; falls.splice(i, 1); }
  }
  flash = lit; jolt = Math.max(0, jolt - dt / 1.5);
  if (clods.mesh && clods.mesh.visible) {
    let any = false; clods.list.forEach((c, i) => { c.life -= dt; if (c.life > 0) { any = true; c.vy -= 15 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.r += c.w * dt; const g = heightAt(c.x, c.z) + c.s * 0.35; if (c.y < g) { c.y = g; c.vy *= -0.25; c.vx *= 0.35; c.vz *= 0.35; c.w *= 0.2; } } M.compose(P.set(c.x, c.y, c.z), Q.setFromEuler(E.set(c.r, c.r * 0.7, 0)), S.setScalar(c.life > 0 ? c.s * Math.min(1, c.life * 1.6) : 0)); clods.mesh.setMatrixAt(i, M); });
    clods.mesh.instanceMatrix.needsUpdate = true; clods.mesh.visible = any;
  }
  for (const p of column) {
    if (!p.s.visible) continue; p.t += dt; if (p.t < 0) { p.s.material.opacity = 0; continue; } const k = p.t / p.max; if (k >= 1) { p.s.visible = false; continue; }
    const drag = 1 - Math.min(1, dt * 0.9); p.vx *= drag; p.vz *= drag; p.vy *= drag; p.x += (p.vx + windWayU.value.x * 0.8) * dt; p.z += (p.vz + windWayU.value.y * 0.8) * dt; p.y += p.vy * dt;
    p.s.position.set(p.x, p.y, p.z); p.s.scale.setScalar(p.size * (0.55 + 1.7 * Math.sqrt(k))); p.s.material.color.set('#8a7763').multiplyScalar(0.2 + 0.8 * cur.day + 1.4 * flash); p.s.material.opacity = 0.5 * smooth(0, 0.05, k) * (1 - k) ** 1.4;
  }
}

// ── Craters ────────────────────────────────────────────────────
// `{ x, z, r, day (when it fell), iron, crystal, seed }`: what is still to be had from the lump in it. The oldest go when there are too many.
const MOST = 40, SMOKES = 0.3, craters = () => (store.doom && store.doom.craters) || [];
store.doom = store.doom && typeof store.doom === 'object' ? store.doom : {};
store.doom.craters = (Array.isArray(store.doom.craters) ? store.doom.craters : []).filter((c) => c && Number.isFinite(c.a) && c.face >= 0).map(keep);
const heard = [];
/** Be told when a piece has come down near you: `fn({ x, z, y }, how far from you)`. */
export const onFall = (fn) => { heard.push(fn); };
/** The craters there are, those that still smoke first: `{ x, z, r, iron, crystal, smoking }`. */
export const cratersNear = (x, z, r) => craters().map((c) => ({ x: c.x, z: c.z, r: c.r, iron: c.iron, crystal: c.crystal, smoking: smokeOf(c) > 0.02, far: Math.hypot(c.x - x, c.z - z), it: c })).filter((c) => c.far < r).sort((a, b) => b.smoking - a.smoking || a.far - b.far);
const smokeOf = (c) => 1 - smooth(0.04, SMOKES, Math.max(0, daysGone() - c.day)), heatOf = (c) => 1 - smooth(0, 0.16, Math.max(0, daysGone() - c.day));
function dig(at, lot) {
  const L = store.doom.craters; L.push(keep({ x: at.x, z: at.z, r: +(1.9 + 0.9 * lot(91)).toFixed(2), day: +daysGone().toFixed(4), iron: 6 + 2 * Math.floor(4 * lot(92) * 0.999), crystal: lot(93) < 0.36 ? 1 + Math.floor(3 * lot(94) * 0.999) : 0, seed: 1 + Math.floor(lot(95) * 1e6) }));
  while (L.length > MOST) L.splice(0, 1); saveSoon(); lookAt = 0;
}
const seen = new Map(); let lookAt = 0, stoneGeo = null, heatGeo = null, lumpMat = null, earthMat = null, scorchMat = null, crystalMat = null, heatMat = null;
/** The lump itself: the rock in the sky, small. */
function stuff() {
  if (stoneGeo) return;
  const { data, index } = rockData(5, 11), n = data.length / 7, at = new Float32Array(n * 3), c = new Float32Array(n * 3), hot = new Float32Array(n * 3), deep = new THREE.Color('#1c1715'), top = new THREE.Color('#5f5047'), rust = new THREE.Color('#9a5230');
  for (let i = 0; i < n; i++) { const o = i * 7, open = data[o + 6]; for (let k = 0; k < 3; k++) at[i * 3 + k] = data[o + k]; const f = Math.sin(data[o] * 5.1 + 1) * Math.sin(data[o + 1] * 6.3) * Math.sin(data[o + 2] * 4.7 + 2); C.copy(deep).lerp(top, smooth(0.35, 0.95, open)).lerp(rust, 0.75 * smooth(0.12, 0.5, f)).toArray(c, i * 3); const h = smooth(0.86, 0.5, open); hot[i * 3] = h * 1.2; hot[i * 3 + 1] = h * h * 0.52; hot[i * 3 + 2] = h ** 4 * 0.2; }
  stoneGeo = new THREE.BufferGeometry(); stoneGeo.setAttribute('position', new THREE.BufferAttribute(at, 3)); stoneGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); stoneGeo.setIndex(new THREE.BufferAttribute(index, 1)); stoneGeo.computeVertexNormals();
  heatGeo = new THREE.BufferGeometry(); heatGeo.setAttribute('position', stoneGeo.attributes.position); heatGeo.setAttribute('color', new THREE.BufferAttribute(hot, 3)); heatGeo.setIndex(stoneGeo.index);
  lumpMat = weatherize(std('#ffffff', { vertexColors: true, roughness: 0.75, metalness: 0.15 }), 'std'); earthMat = weatherize(std('#ffffff', { vertexColors: true }), 'std'); crystalMat = std('#cbb8ff', { emissive: '#6a48ff', emissiveIntensity: 0.4, roughness: 0.3 });
  heatMat = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // the ground about it, blackened in rays
  const k = document.createElement('canvas'); k.width = k.height = 256; const g = k.getContext('2d'), R = mulberry32(77); g.translate(128, 128);
  const soot = g.createRadialGradient(0, 0, 20, 0, 0, 92); soot.addColorStop(0, 'rgba(22,17,14,0.92)'); soot.addColorStop(0.45, 'rgba(28,21,17,0.72)'); soot.addColorStop(1, 'rgba(36,28,22,0)'); g.fillStyle = soot; g.fillRect(-128, -128, 256, 256);
  for (let i = 0; i < 46; i++) { const a = (i + R() * 0.8) / 46 * TAU, l = 62 + R() ** 1.6 * 64, w = 2 + R() * 6, q = g.createLinearGradient(0, 0, l, 0); q.addColorStop(0.2, `rgba(30,22,17,${0.5 + R() * 0.3})`); q.addColorStop(1, 'rgba(40,30,24,0)'); g.save(); g.rotate(a); g.fillStyle = q; g.beginPath(); g.moveTo(24, -w); g.lineTo(l, -w * 0.25); g.lineTo(l, w * 0.25); g.lineTo(24, w); g.fill(); g.restore(); }
  scorchMat = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(k), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
}
/** The thrown-up ring of earth, laid to the ground it lies on, with its clods; and the scorched ground about it. (The land's own shape is left as it is: the ring is what makes a bowl of it.) */
function earthOf(c) {
  const R = mulberry32(c.seed), base = heightAt(c.x, c.z), W = 40, rings = [0.02, 0.3, 0.52, 0.68, 0.8, 0.9, 0.99, 1.08, 1.2, 1.36, 1.55, 1.76], at = [], colr = [], ix = [], bump = Array.from({ length: W }, () => R()), hue = ['#17110f', '#1a1411', '#231a15', '#33261e', '#4a382b', '#6d5642', '#7a624b', '#6b5440', '#5b4735', '#4f3f30', '#483a2d', '#43372b'];
  const wob = (i) => (bump[i % W] + bump[(i + 1) % W] * 0.7 + bump[(i + W - 1) % W] * 0.7) / 2.4 - 0.5, tall = 0.23 * c.r;
  rings.forEach((q, j) => {
    for (let i = 0; i < W; i++) {
      const a = (i / W) * TAU, n = wob(i), d = c.r * q * (1 + n * 0.22 * smooth(0.5, 1, q)), x = Math.cos(a) * d, z = Math.sin(a) * d, rim = tall * (0.8 + n * 1.1) * (q < 1 ? smooth(0.5, 1, q) : 1 - smooth(1, 1.72, q)) + (R() - 0.5) * 0.1 * smooth(0.6, 1, q) * (q < 1.6 ? 1 : 0);
      at.push(x, heightAt(c.x + x, c.z + z) - base + 0.035 + rim - 0.16 * smooth(1.55, 1.76, q), z); C.set(hue[j]).multiplyScalar(0.86 + R() * 0.28).toArray(colr, colr.length);
      if (j) { const a0 = (j - 1) * W + i, a1 = (j - 1) * W + ((i + 1) % W), b0 = j * W + i, b1 = j * W + ((i + 1) % W); ix.push(a0, a1, b0, a1, b1, b0); }
    }
  });
  for (let k = 0; k < 26; k++) { // (clods)
    const a = R() * TAU, d = c.r * (1.0 + R() ** 1.6 * 1.5), s = 0.07 + R() ** 2 * 0.24, x = Math.cos(a) * d, z = Math.sin(a) * d, y = heightAt(c.x + x, c.z + z) - base + s * 0.25 + tall * 0.6 * (1 - smooth(1, 1.5, d / c.r)), o = at.length / 3, g = new THREE.DodecahedronGeometry(s, 0).rotateX(R() * 3).rotateY(R() * 3), p = g.attributes.position; C.set(['#3a2c23', '#4c3a2c', '#5e4a38', '#2a211c'][k & 3]);
    for (let i = 0; i < p.count; i++) { at.push(x + p.getX(i), y + p.getY(i) * 0.8, z + p.getZ(i)); C.toArray(colr, colr.length); ix.push(o + i); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(ix); g.computeVertexNormals();
  const N = 12, w = c.r * 3.3, sa = [], uv = [], si = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i / N - 0.5) * 2 * w, z = (j / N - 0.5) * 2 * w; sa.push(x, heightAt(c.x + x, c.z + z) - base + 0.05, z); uv.push(i / N, j / N); if (i < N && j < N) { const a = j * (N + 1) + i; si.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(sa, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); s.setIndex(si); s.computeVertexNormals();
  return { earth: g, scorch: s, base };
}
// the smoke that stands over it: a tall thin plume, bent by the wind, that you find it by
const SMOKE = { uTime: uT, uDay, uWay: windWayU };
const plumeGeo = new THREE.PlaneGeometry(1, 1, 1, 10).translate(0, 0.5, 0);
const plumeMat = () => new THREE.ShaderMaterial({
  uniforms: Object.assign({ uLit: { value: 1 }, uSeed: { value: 0 } }, SMOKE, bendU), transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `uniform vec3 uWay; varying vec2 vP; ${BEND_GLSL}
    void main() { vP = vec2(position.x * 2.0, position.y); vec4 at = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 to = cameraPosition - at.xyz, ahead = normalize(vec3(to.x, 0.0, to.z)), side = vec3(ahead.z, 0.0, -ahead.x);
      at.xyz += side * position.x * 7.0 + vec3(uWay.x, 0.0, uWay.y) * position.y * position.y * 7.0; at.y += position.y * 21.0; gl_Position = projectionMatrix * bent(viewMatrix * at); }`,
  fragmentShader: `uniform float uTime, uLit, uDay, uSeed; varying vec2 vP; ${NOISE3}
    void main() { float y = vP.y, x = vP.x + (fbm3(vec3(y * 3.2 - uTime * 0.16, uSeed, uTime * 0.05), 3) - 0.5) * 1.5 * sqrt(y); float w = 0.1 + 0.62 * y, n = fbm3(vec3(x * 2.2, y * 5.0 - uTime * 0.34, uSeed + uTime * 0.04), 4);
      float a = smoothstep(1.0, 0.0, abs(x) / w) * smoothstep(0.0, 0.05, y) * pow(1.0 - y, 1.3) * smoothstep(0.3, 0.66, n) * uLit; if (a < 0.004) discard;
      vec3 c = mix(vec3(0.055, 0.058, 0.08), vec3(0.42, 0.39, 0.37), uDay) + vec3(1.0, 0.34, 0.08) * uLit * exp(-y * 22.0) * 0.5; gl_FragColor = vec4(c, a * 0.62); }`,
});
function show(c) {
  stuff(); const g = new THREE.Group(), { earth, scorch, base } = earthOf(c), R = mulberry32(c.seed ^ 91), v = { c, g, earth, scorch, block: { x: c.x, z: c.z, r: 0.75 }, x: c.x, z: c.z };
  const e = new THREE.Mesh(earth, earthMat), s = new THREE.Mesh(scorch, scorchMat); e.castShadow = e.receiveShadow = true; s.receiveShadow = true; s.renderOrder = 1; g.add(s, e);
  v.lump = new THREE.Group(); const m = new THREE.Mesh(stoneGeo, lumpMat); m.castShadow = m.receiveShadow = true; v.hot = new THREE.Mesh(heatGeo, heatMat()); v.lump.add(m, v.hot); v.lump.rotation.set(R() * 6, R() * 6, R() * 6); g.add(v.lump);
  v.shards = new THREE.Group(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R(), l = 0.3 + R() * 0.35, q = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0).scale(0.075, l, 0.075), crystalMat); q.position.set(Math.cos(a) * 0.5, 0.42 + R() * 0.15, Math.sin(a) * 0.5); q.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); q.castShadow = true; v.shards.add(q); } g.add(v.shards);
  v.smoke = new THREE.Mesh(plumeGeo, plumeMat()); v.smoke.frustumCulled = false; v.smoke.renderOrder = 3; v.smoke.material.uniforms.uSeed.value = R() * 40; g.add(v.smoke);
  v.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff6a2a', transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); v.glow.position.y = 0.7; v.glow.scale.setScalar(4.4); g.add(v.glow);
  g.position.set(c.x, base, c.z); g.traverse((o) => { o.userData.pooledLandmark = true; }); scene.add(g); if (c.iron + c.crystal > 0) obstacles.push(v.block); seen.set(c, v); state(v); return v;
}
/** How much of the lump is still there, how hot it is, how much it smokes. */
function state(v) {
  const c = v.c, left = clamp((c.iron + c.crystal * 2) / 14, 0, 1), heat = heatOf(c), k = c.iron + c.crystal > 0 ? 0.34 + 0.42 * Math.cbrt(left) : 0; v.lump.visible = k > 0; v.lump.scale.setScalar(Math.max(0.01, k)); v.lump.position.y = 0.16 + k * 0.42; v.hot.visible = heat > 0.02; v.hot.material.opacity = heat;
  v.shards.visible = c.crystal > 0; v.shards.children.forEach((q, i) => { q.visible = i < c.crystal * 2 - 1; }); v.glow.material.opacity = heat * (0.12 + 0.5 * (1 - cur.day)); v.glow.visible = heat > 0.02; const s = smokeOf(c); v.smoke.visible = s > 0.02 && c.iron + c.crystal > 0; v.smoke.material.uniforms.uLit.value = s;
  if (!(c.iron + c.crystal > 0)) { const i = obstacles.indexOf(v.block); if (i >= 0) obstacles.splice(i, 1); }
}
function hide(v) { scene.remove(v.g); v.earth.dispose(); v.scorch.dispose(); v.hot.material.dispose(); v.smoke.material.dispose(); v.glow.material.dispose(); const i = obstacles.indexOf(v.block); if (i >= 0) obstacles.splice(i, 1); seen.delete(v.c); }
let trodKey = '';
function lookAbout() {
  for (const v of [...seen.values()]) if (!craters().includes(v.c) || v.x !== v.c.x || v.z !== v.c.z || Math.hypot(v.x - player.x, v.z - player.z) > 330) hide(v);
  for (const c of craters()) if (!seen.has(c) && Math.hypot(c.x - player.x, c.z - player.z) < 300) show(c);
  for (const v of seen.values()) state(v);
  const key = [...seen.keys()].map((c) => c.seed).join(); if (key !== trodKey) { trodKey = key; treadGrass([...seen.values()].map((v) => ({ x: v.x, z: v.z, r: v.c.r * 1.5 })), 'craters'); }
}
onCross(() => { lookAt = 0; trodKey = null; });
onRebase((dx, dz) => { for (const f of falls) for (const p of [f.from, f.to, f.at]) { p.x += dx; p.z += dz; } }); // (one on its way down as the plane is laid anew comes down where it was to)

// ── Iron from the sky: hold E ──────────────────────────────────
let work = null, held = false;
window.addEventListener('keydown', (e) => { if (e.code === 'KeyE') held = true; }); window.addEventListener('keyup', (e) => { if (e.code === 'KeyE') held = false; }); window.addEventListener('blur', () => { held = false; });
const atLump = () => { let best = null, d = Infinity; for (const v of seen.values()) { const q = Math.hypot(v.x - player.x, v.z - player.z); if (q < v.c.r + 0.9 && q < d && v.c.iron + v.c.crystal > 0) { best = v; d = q; } } return best; };
function stroke() {
  const v = work.v, c = v.c, n = have('pick-steel') ? 8 : have('pick-stone') ? 4 : 2, what = c.iron > 0 ? 'iron' : 'crystal', got = give(what, Math.min(n, c[what])); if (!got) { work = null; toast('Your backpack is full.'); return; }
  c[what] -= got; saveSoon(); sound(what === 'iron' ? 'ore' : 'glass', v.x, v.z); chips(v.x, v.g.position.y + 0.6, v.z, player.x, player.z, what === 'iron' ? ['#5f5047', '#9a5230', '#2a221f'] : ['#cbb8ff', '#efe8ff'], 9); rises(v.x, v.g.position.y + 1.1, v.z, what, `+${got}`);
  if (c.iron + c.crystal <= 0) { sound('crumble', v.x, v.z); dust(v.x, v.z, 0.8, 7, '#7d6b58'); work = null; } state(v);
}

// ── Quakes ─────────────────────────────────────────────────────
const pebbles = { mesh: null, list: [], live: 0 };
function rollStones(dt, q) {
  if (!pebbles.mesh) { if (q < 0.12) return; pebbles.mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), weatherize(std('#6d6255'), 'std'), 30); pebbles.mesh.frustumCulled = false; pebbles.mesh.castShadow = true; pebbles.mesh.userData.pooledLandmark = true; scene.add(pebbles.mesh); pebbles.list = Array.from({ length: 30 }, () => ({ k: 0, life: 0 })); }
  if (q <= 0.12 && !pebbles.mesh.visible) return; // (nothing rolls: nothing to work out)
  if (q > 0.12) for (const p of pebbles.list) if (p.life <= 0 && rnd() < dt * 2.2) { const a = rnd(0, TAU), d = rnd(2.4, 13); Object.assign(p, { x: player.x + Math.cos(a) * d, z: player.z + Math.sin(a) * d, vx: 0, vz: 0, vy: 0, up: 0, s: rnd(0.02, 0.075), r: rnd(0, 6), w: 0, life: rnd(4, 9), k: 0 }); if (heightAt(p.x, p.z) < 0.4 || lakeT(p.x, p.z) < 1.02 || !(trailDist(p.x, p.z) < 1.5 || slopeAt(p.x, p.z) > 0.7)) p.life = 0; } // (in the grass, pale and as large as a fist, they hung in the air: "I do not know what they are", 2026-12-27)
  let live = 0;
  pebbles.list.forEach((p, i) => {
    if (p.life > 0) {
      p.life -= dt; live++; p.k = Math.min(1, p.k + dt * 3); const e = 0.4, gx = (heightAt(p.x + e, p.z) - heightAt(p.x - e, p.z)) / (2 * e), gz = (heightAt(p.x, p.z + e) - heightAt(p.x, p.z - e)) / (2 * e);
      if (p.up <= 0) { p.vx += (-gx * 7 - p.vx * 1.6) * dt; p.vz += (-gz * 7 - p.vz * 1.6) * dt; if (q > 0.1 && rnd() < dt * 7) { p.vy = rnd(0.5, 1.7) * (0.4 + q); p.vx += rnd(-0.8, 0.8) * q; p.vz += rnd(-0.8, 0.8) * q; } }
      p.vy -= 9.8 * dt; p.up = Math.max(0, p.up + p.vy * dt); if (p.up <= 0 && p.vy < 0) p.vy = 0; p.x += p.vx * dt; p.z += p.vz * dt; p.r += Math.hypot(p.vx, p.vz) / p.s * dt * 0.7;
      M.compose(P.set(p.x, heightAt(p.x, p.z) + p.up + p.s * 0.45, p.z), Q.setFromEuler(E.set(p.r, i, p.r * 0.6)), S.setScalar(p.s * p.k * Math.min(1, p.life * 1.5)));
    } else M.makeScale(0, 0, 0);
    pebbles.mesh.setMatrixAt(i, M);
  });
  pebbles.mesh.visible = live > 0; pebbles.mesh.instanceMatrix.needsUpdate = true;
}
let puffIn = 0;
/** The view trembles: a quick shiver with a slower sway in it. */
function tremble(q) {
  if (q <= 0.004) return; const k = q * (reduceMotion ? 0.2 : 1), a = T * 31, n = (s) => Math.sin(a + s) * 0.6 + Math.sin(a * 1.73 + s * 2.1) * 0.4;
  camera.rotateX(n(0) * 0.0085 * k); camera.rotateZ(n(4) * 0.011 * k + Math.sin(T * 5.2) * 0.006 * k); camera.position.y += n(2) * 0.045 * k; camera.updateMatrixWorld();
}

/** For the tests: what falls, lies and rolls just now. */
export const meteorView = () => ({ falling: falls.length, craters: craters().map((c) => ({ x: c.x, z: c.z, r: c.r, iron: c.iron, crystal: c.crystal })), shown: seen.size, stones: pebbles.list.filter((p) => p.life > 0).length, flash });

export function initMeteors() {
  inSky = ribbons(12, false); climbs = ribbons(3, false, true); for (const r of [inSky, climbs]) { r.m.renderOrder = 4; sky.add(r.m); }
  onQualityChange((o) => { low = o.grass < 0.65; });
  onDoom((what, more) => {
    if (what === 'fall') letFall(more.lot);
    if (what === 'quake') { rumble(more.strong, more.secs); puffIn = 1; }
  });
  registerAction({
    id: 'fallen-iron', key: 'KeyE', keyLabel: 'E', score: () => 6, available: () => activity.free && !player.mode && !player.ride && !!atLump(), label: () => { const v = atLump(); return v && v.c.iron > 0 ? 'Break iron from the fallen stone' : 'Break out the crystal'; },
    disabled: () => { const v = atLump(); return !!v && !room(v.c.iron > 0 ? 'iron' : 'crystal'); }, run: () => { const v = atLump(); if (v && !work) work = { v, t: 0.12, n: 0 }; },
  });
  registerCommand('meteor', 'meteor [n]: a piece of the rock falls near you | meteor star: a falling star', (a) => { if (a[0] === 'star') { for (let i = 0; i < 5; i++) later(i * 0.5, () => shootingStar(i === 0, true)); return 'Look up.'; } const n = clamp(parseInt(a[0], 10) || 1, 1, 6); for (let i = 0; i < n; i++) later(i * 1.6, () => dropOne()); return 'Look up.'; });
  registerCommand('quake', 'quake [how hard, 0 to 1] [how long, s]', (a) => { shake(a[0] === undefined ? 0.7 : +a[0] || 0.7, +a[1] || 9); return 'The ground shakes.'; });
  hooks.frame.push((dt) => {
    T += dt; uT.value = T; uDay.value = clamp(cur.day, 0, 1);
    for (let i = waiting.length - 1; i >= 0; i--) if (T >= waiting[i][0]) { const [, fn] = waiting.splice(i, 1)[0]; fn(); }
    // falling stars: as many in a minute as doom.js says by night, a third of them by day, and none behind closed cloud
    if (doom.shower > 0 && (nextIn -= dt) <= 0) { const n = doom.shower * lerp(1, 0.33, cur.day) * (1 - smooth(0.45, 0.85, wx.cloud)) * smooth(-0.6, 0.1, doom.dir.y); nextIn = n > 0.05 ? (60 / n) * rnd(0.35, 1.65) : 6; if (n > 0.05) shootingStar(cur.day > 0.5 ? rnd() < 0.4 : undefined, rnd() < 0.55); }
    moveFalls(dt);
    if ((lookAt -= dt) <= 0) { lookAt = 0.7; lookAbout(); }
    if (work) { const v = work.v; if (!seen.has(v.c) || Math.hypot(v.x - player.x, v.z - player.z) > v.c.r + 1.2 || moving() || !activity.free) work = null; else if ((work.t -= dt) <= 0) { if (work.n && !held) work = null; else { work.n++; work.t = 0.85; stroke(); } } }
    const q = Math.max(quakeNow(), jolt); rollStones(dt, quakeNow()); if (quakeNow() > 0.25 && (puffIn -= dt) <= 0) { puffIn = rnd(0.35, 0.9); const a = rnd(0, TAU), d = rnd(5, 16); dust(player.x + Math.cos(a) * d, player.z + Math.sin(a) * d, 0.7, 4); }
    tremble(q);
  });
}
