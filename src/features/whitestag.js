// The white stag (docs/beauty-and-discovery.md, "Rare creatures: a white stag at dawn"): in some wooded country, between first light and an hour or so after sunrise, it
// stands where the trees begin and looks at you. Keep still and it stays; come near and it turns and walks away between the trees, and is gone. Once a dawn.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { TAU, clamp, smooth, mulberry32 } from '../core/math.js';
import { field, noise4 } from '../core/fold.js';
import { heightAt, walkable, slopeAt, lakeT, riverBank, tarnDepth, trailDist, coldAt, snowOf, intoWood } from '../core/shape.js';
import { biomesAt } from '../core/biome.js';
import { fieldAt } from '../core/fields.js';
import { hooks } from '../core/state.js';
import { glowTex } from '../core/materials.js';
import { player } from '../characters/player.js';
import { makeDeer, poseDeer } from '../characters/deer.js';
import { solar, timeCtl } from '../systems/time.js';
import { treeSpots } from '../world/vegetation.js';
import { foundCreature } from './places.js';

/** Does it live in this country (0..1)? */
const COUNTRY = field(0.0005, 52);
export const stagCountry = (x, z) => smooth(0.5, 0.56, noise4(COUNTRY, x, z));
const own = mulberry32(0x57A6), rnd = (a, b) => a + (b - a) * own();
let deer = null, glow = null, wait = 4, came = false; // (came: this dawn)
const hereU = { value: 1 };
/** It comes and goes as the mist does: grain by grain, so that one never sees through its body. */
function dissolve(mat) {
  const prev = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); sh.uniforms.uHere = hereU; sh.fragmentShader = 'uniform float uHere;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uHere) discard;'); };
  mat.customProgramCacheKey = () => baseKey + '|here';
}
const it = { shown: false, x: 0, z: 0, heading: 0, state: 'stand', t: 0, phase: 0, fade: 0, seen: 0, count: 0 };
function make() {
  deer = makeDeer({ kind: 'stag', tone: 'white', pieces: true }); deer.g.scale.multiplyScalar(1.3); // (larger than any other: you see it among the trees)
  deer.g.visible = false; scene.add(deer.g); const mats = new Set();
  deer.g.traverse((o) => { if (o.isMesh) { mats.add(o.material); if (o.material.emissive && !o.material.color.equals(new THREE.Color('#120c08')) && !o.material.color.equals(new THREE.Color('#24180f'))) { o.material.emissive.set('#c9d8ff'); o.material.emissiveIntensity = 0.16; } } }); mats.forEach(dissolve);
  glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#dfe8ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(5, 4, 1); glow.position.y = 1.1; deer.g.add(glow);
}
const dry = (x, z) => walkable(x, z) && lakeT(x, z) > 1.2 && riverBank(x, z, 2) === 0 && tarnDepth(x, z) === 0;
/** Is this spot clear of the trees' crowns, and nothing of a tree in the way between you and it? */
function open(x, z) {
  const dx = x - player.x, dz = z - player.z, l = Math.hypot(dx, dz);
  for (const t of treeSpots) {
    const s = Math.min(1.2, t.s || 1); if ((t.x - x) ** 2 + (t.z - z) ** 2 < (2.7 * s + 1) ** 2) return false;
    const along = ((t.x - player.x) * dx + (t.z - player.z) * dz) / l; if (along > 2 && along < l && Math.abs((t.x - player.x) * dz - (t.z - player.z) * dx) / l < Math.max(2, 1.6 * (t.br || 0)) * s) return false; // (`br`: a clump of bamboo or a baobab is broad. A great tree has its crown overhead: it takes no more room down here than one of middling size)
  }
  return true;
}
/** Where the trees begin, ahead of you, 30 to 56 m off. */
function place(tries = 24, near = false) {
  const look = Math.atan2(-camera.matrixWorld.elements[8], -camera.matrixWorld.elements[10]);
  for (let i = 0; i < tries; i++) {
    const a = look + rnd(-0.9, 0.9) * (i < tries / 2 ? 0.6 : 2.2), r = rnd(near ? 19 : 30, near ? 27 : 56), x = player.x + Math.sin(a) * r, z = player.z + Math.cos(a) * r, h = heightAt(x, z);
    if (h < 0.5 || !dry(x, z) || slopeAt(x, z) > 0.4 || trailDist(x, z) < 5) continue; // (on dry, gentle ground)
    const w = intoWood(x, z), b = biomesAt(x, z, h); if (!near && (w < -0.1 || w > 0.15 || Math.max(b.desert, b.volcanic, b.beach) > 0.3 || snowOf(coldAt(x, z, h)) > 0.6)) continue;
    let clear = open(x, z); const eye = heightAt(player.x, player.z) + 1.5; for (let f = 0.12; clear && f < 0.97; f += 0.07) { const ax = player.x + (x - player.x) * f, az = player.z + (z - player.z) * f; clear = heightAt(ax, az) + (f < 0.5 ? 1 : 0.5) + 0.8 * fieldAt(ax, az).amount < eye + (h + 1.1 - eye) * f; } if (!clear) continue; // (in sight down to its chest, over the grass and the flowers: not behind a rise, nor in the leaves)
    if (!deer) make();
    Object.assign(it, { shown: true, x, z, heading: Math.atan2(player.x - x, player.z - z) + rnd(-1.1, 1.1), state: 'stand', t: 0, fade: 0, seen: 0 }); it.count++; deer.g.visible = true; return true;
  }
  return false;
}
const early = () => { const h = timeCtl.hour; return h > 3 && h < 11 && solar.sunElev > -5 && solar.sunElev < 14; };
const turnTo = (a, b, k) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + clamp(d, -k, k); };
function updateStag(dt) {
  if (!it.shown) {
    if ((wait -= dt) > 0) return; wait = 4;
    if (!early()) { came = false; return; } if (came || stagCountry(player.x, player.z) < 0.5) return;
    came = place(); return;
  }
  it.t += dt; const dp = Math.hypot(player.x - it.x, player.z - it.z), to = Math.atan2(player.x - it.x, player.z - it.z);
  if (it.state === 'stand') {
    if (it.t > 2.5) it.heading = turnTo(it.heading, to, dt * 0.5);
    if (dp < 17 || (dp < 30 && (player.move || 0) > 3.4) || it.t > 75 || dp > 130) { it.state = 'leave'; it.t = 0; it.away = to + Math.PI + rnd(-0.5, 0.5); }
  } else {
    it.heading = turnTo(it.heading, it.away, dt * 1.3); const v = 1.25, nx = it.x + Math.sin(it.heading) * v * dt, nz = it.z + Math.cos(it.heading) * v * dt; if (dry(nx, nz)) { it.x = nx; it.z = nz; } else it.away += 0.4;
    it.phase += dt * 4; if (it.t > 9) { /* (never seen: it may come again this dawn) */ it.shown = false; deer.g.visible = false; wait = 6; if (it.seen < 1.5) came = false; return; }
  }
  poseDeer(deer, it.state === 'stand' ? 'graze' : 'walk', it.phase, dt, 1);
  hereU.value = it.fade = Math.min(1, it.fade + dt / 2.5, it.state === 'stand' ? 1 : smooth(9, 5.5, it.t));
  glow.material.opacity = 0.13 * it.fade * smooth(14, 2, solar.sunElev);
  deer.g.position.set(it.x, heightAt(it.x, it.z), it.z); deer.g.rotation.y = it.heading;
  V.copy(deer.g.position); V.y += 1.2; V.project(camera); if (V.z < 1 && Math.abs(V.x) < 0.95 && Math.abs(V.y) < 0.95 && it.fade > 0.6 && (it.seen += dt) > 1.5 && it.seen - dt <= 1.5) foundCreature('whitestag', 'The white stag');
}
const V = new THREE.Vector3();
export function initWhiteStag() { hooks.frame.push(updateStag); }
/** It stands before you now (`near`: 19 to 27 m off, wherever you are). For the `stag` command and tests. */
export function callStag(near = false) { return place(200, near) || place(200, true); }
/** For tests: whether it is there, where, what it does, and how many times it has come. */
export const stagView = () => ({ ...it });
