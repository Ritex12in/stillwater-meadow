// Where you came down (systems/flown.js). A planet you flew to begins with the landing: what is left of the rocket comes down under its parachute on level ground
// by the lake, the parachute sinks aside, the hatch opens, and you step out, and whoever came with you; then the view is yours. (Press a key to walk, and all
// that has happened.) From then on it stands there, in the way as other things are, and what of it can still be used may be taken out, once.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { reduceMotion } from '../core/env.js';
import { TAU, clamp, lerp, smooth } from '../core/math.js';
import { hooks, obstacles, world } from '../core/state.js';
import { onCross, onRebase } from '../core/fold.js';
import { HOME, SPAWN, heightAt, groundAt, walkable, onDock, onIce, tarnDepth, riverNear, trailDist, nearReserved, siteAt, shrineSiteAt, lakeT } from '../core/shape.js';
import { hero, player } from '../characters/player.js';
import { animals } from '../characters/animals.js';
import { activity } from '../systems/activity.js';
import { registerAction, moving } from '../systems/actions.js';
import { dust, knocks, placeRule, giveHere, roomHere } from '../systems/build.js';
import { cameraWalls, cutCamera } from '../systems/camera.js';
import { flown } from '../systems/flown.js';
import { camState } from '../systems/input.js';
import { costText } from '../systems/items.js';
import { putIn, roomLeft } from '../systems/pack.js';
import { keep } from '../systems/kept.js';
import { onQualityChange } from '../systems/quality.js';
import { saveSoon } from '../systems/save.js';
import { CAPSULE, CapsuleModel, farCapsule, wideAt } from '../world/capsule.js';
import { noSpeed } from '../world/aloft.js';
import { treadGrass } from '../world/grassfield.js';
import { rocketMat } from '../world/rocketmodel.js';
import { treeSpots } from '../world/vegetation.js';
import { registerCommand } from '../ui/console.js';
import { toast } from '../ui/hud.js';
import { markOnMap } from '../ui/map.js';
import { friend } from './friend.js';
import { clang, hiss } from './rocketsound.js';

/** What of it can still be used: cloth and rope are the parachute's, which is gone from the grass when you have them. */
const USE = { aluminium: 8, wire: 6, glass: 4, circuit: 1, cloth: 6, rope: 2 };
/** The landing, in seconds: on the ground; the hatch; you, your friend and your pets come out; the view goes over to the usual one, and is there. And from how high (m) it is seen to come. */
const DOWN = 5.6, HATCH = 7.0, YOU = 8.1, HER = 9.1, PETS = 9.8, OVER = 8.7, END = 11, HIGH = 74;
/** How it stands at last (a little aslant), how far out of the hatch you walk, how near it is drawn in full (m), and how far off at all. */
const LEAN = [0.028, -0.045], OUT = 5.4, NEAR = 130, FAR = 1100;

const S = { it: null, x: NaN, z: 0, y: 0, rot: 0, g: null, M: null, plain: null, low: false, block: { x: 0, z: 0, r: 2.15 }, soft: [] };
let run = null;

/** From its own frame (y = 0 the ground, the hatch toward +z) to the world. */
const spot = (x, z, s = S) => { const c = Math.cos(s.rot), q = Math.sin(s.rot); return { x: s.x + x * c + z * q, z: s.z - x * q + z * c }; };
/** Its parachute still lies there? */
const cloth = () => { const L = flown(); return !L.left || !!(L.left.cloth || L.left.rope); };
const left = () => { const L = flown(); return Object.fromEntries(Object.entries(L.left || USE).filter(([, n]) => n > 0)); };
/** What you brought and found no room for (features/rocket.js), as the backpack holds it; and is there nothing in it that has room now, in the backpack or in a chest beside you? */
const rest = () => flown().rest || [], full = () => Object.keys(left()).every((id) => !roomHere({ [id]: 1 })) && rest().every(([type, key]) => !roomLeft(type, key));

// ── the place ──
/** How well it could stand there: 0 good, more is worse, Infinity not at all. */
function footing(x, z) {
  if (heightAt(x, z) < 0.7 || onDock(x, z) || onIce(x, z) || tarnDepth(x, z) > 0 || lakeT(x, z) < 1.3 || trailDist(x, z) < 4 || nearReserved(x, z, 5) || siteAt(x, z, -1) || shrineSiteAt(x, z, 24)) return Infinity;
  const rv = riverNear(x, z); if (rv && rv.d < rv.w / 2 + 5) return Infinity;
  let top = -1e9, low = 1e9; for (let k = 0; k < 10; k++) { const h = heightAt(x + Math.cos(k * TAU / 10) * 2.6, z + Math.sin(k * TAU / 10) * 2.6); top = Math.max(top, h); low = Math.min(low, h); } if (top - low > 1.1) return Infinity;
  let bad = (top - low) * 2.2; for (const t of treeSpots) { const d = Math.hypot(t.x - x, t.z - z); if (d < 4.2) return Infinity; if (d < 7) bad += 0.8; } for (const o of obstacles) if (Math.hypot(o.x - x, o.z - z) < o.r + 3.4) return Infinity; return bad;
}
/** Level ground near where one wakes otherwise, with the lake in the picture as you come out: the window looks back at you, the hatch opens to the left. `side`, `far`: where the parachute has room to lie. */
function choose() {
  let best = null; const near = treeSpots.filter((t) => Math.hypot(t.x - SPAWN.x, t.z - SPAWN.z) < 80);
  for (let ring = 6; ring <= 40; ring += 2) for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU + ring, x = SPAWN.x + Math.cos(a) * ring, z = SPAWN.z + Math.sin(a) * ring; const bad = footing(x, z) + ring * 0.05; if (bad === Infinity || (best && bad >= best.bad)) continue;
    for (const turn of [0, 0.35, -0.35, 0.7, -0.7]) {
      const to = Math.atan2(HOME.x - x, HOME.z - z) + turn, vx = Math.sin(to), vz = Math.cos(to), rot = Math.atan2(vz, -vx), s = { x, z, rot }, out = spot(0, OUT, s); let b = bad + Math.abs(turn) * 0.8; if (!walkable(out.x, out.z) || !walkable(...Object.values(spot(0, 3, s)))) continue;
      for (const t of near) { const dx = t.x - x, dz = t.z - z, on = dx * vx + dz * vz, off = dx * vz - dz * vx; if (on < -3 && on > -30 && Math.abs(off - 1) < 6) b += 0.7; else if (on > 3 && on < 26 && Math.abs(off - 3) < 6) b += 0.5; if (Math.hypot(t.x - out.x, t.z - out.z) < 2) b += 3; }
      if (best && b >= best.bad) continue; let side = null;
      for (const w of [-2.65, 3.1, -2.15, 2.6, -1.6]) for (const far of [8.6, 7.4]) { const q = spot(Math.sin(w) * far, Math.cos(w) * far, s); let c = far < 8 ? 0.2 : 0; if (heightAt(q.x, q.z) < 0.5 || lakeT(q.x, q.z) < 1.3) c += 6; for (const t of near) if (Math.hypot(t.x - q.x, t.z - q.z) < 4.4) c += 1.5; for (const o of obstacles) if (Math.hypot(o.x - q.x, o.z - q.z) < o.r + 3.5) c += 1.5; if (!side || c < side.c - 0.01) side = { c, w, far }; }
      b += side.c * 0.5; if (!best || b < best.bad) best = { bad: b, x, z, rot, side: side.w, far: side.far };
    }
  }
  return best || { x: SPAWN.x, z: SPAWN.z, rot: 0, side: -2.65, far: 8.6 }; // (no level spot at all: then where you are)
}

// ── what stands there ──
function lay() { // where it shows on the plane now
  const it = S.it; if (S.x === it.x && S.z === it.z) return; S.x = it.x; S.z = it.z; S.rot = it.rot || 0; S.y = heightAt(S.x, S.z); S.g.position.set(S.x, S.y, S.z); S.g.rotation.y = S.rot; S.block.x = S.x; S.block.z = S.z; soften();
}
/** No grass under it, on the scorched ground about it, before its hatch, or under the cloth; and nothing else grows there. */
function soften() {
  const c = Math.sin(S.it.side) * S.it.far, d = Math.cos(S.it.side) * S.it.far, L = [[0, 0, 4.9], [0, 4.4, 1.6]]; if (cloth()) for (const [u, v, r] of [[0, 0, 3.8], [3, 0, 2.4], [-2.6, 0, 2.6]]) L.push([c + Math.sin(S.it.side) * u + v, d + Math.cos(S.it.side) * u, r]);
  S.soft = L.map(([x, z, r]) => ({ ...spot(x, z), r })); treadGrass(S.soft, 'landed'); if (world.refreshSmall) world.refreshSmall();
}
function model() {
  if (S.M) { S.g.remove(S.M.g); S.M.dispose(); } const lie = (x, z) => { const p = spot(x, z); return heightAt(p.x, p.z) - S.y; };
  S.M = new CapsuleModel(S.low, lie, S.it.side, S.it.far); S.M.chute.lay(1); S.M.chute.mesh.visible = cloth(); S.M.ship.rotation.set(LEAN[0], 0, LEAN[1]); S.g.add(S.M.g);
}
/** Whoever came with you. */
const pets = () => animals.filter((a) => a.tamed), came = () => !!friend && flown().friend, figures = () => [hero && hero.root, came() && friend.k.root, ...pets().map((a) => a.root)].filter(Boolean);
/** You stand before the hatch and look over the land, your friend and your pets about you. (`who`: only these) */
function setOut(who = ['you', 'her', 'pets']) {
  const out = spot(0, OUT), ahead = S.rot - Math.PI / 2; // (the hatch opens to the left of where you will look)
  if (who.includes('you')) { Object.assign(player, { x: out.x, z: out.z, y: groundAt(out.x, out.z), rot: ahead, slide: null, asleep: false, lieAmt: 0, move: 0 }); if (hero) hero.root.position.set(out.x, player.y, out.z); camState.yaw = ahead + Math.PI; }
  if (who.includes('her') && came()) { const p = spot(-0.7, OUT + 1.6), st = friend.st; Object.assign(st, { x: p.x, z: p.z, y: groundAt(p.x, p.z), rot: ahead + 0.3, move: 0, state: 'idle', mode: 'alone', timer: 5, target: null, rescue: null, together: true, met: true, greeted: 1 }); friend.k.root.position.set(p.x, st.y, p.z); }
  if (who.includes('pets')) pets().forEach((a, i) => { const p = spot(-1.6 - (i % 2) * 0.9, OUT - 0.6 + i * 0.8), by = { x: p.x, z: p.z }; if (!walkable(p.x, p.z)) return; Object.assign(a, by, { home: by, state: a.kind === 'dog' ? 'follow' : 'idle', timer: 45, hasTarget: false }); a.root.position.set(p.x, groundAt(p.x, p.z), p.z); });
}

// ── the landing ──
const small = (o, yes) => { if (yes) { if (o.userData.wasScale === undefined) { o.userData.wasScale = o.scale.x; o.scale.setScalar(0.0001); } } else if (o.userData.wasScale !== undefined) { o.scale.setScalar(o.userData.wasScale); delete o.userData.wasScale; } }; // (hidden by size: `visible` is set by their own steps each frame)
/** It comes down. Gives how long that takes, in seconds: nothing, for whoever wants less movement. */
export function land() {
  if (!S.it || reduceMotion) return 0.6; const M = S.M; activity.enter('landing'); setOut(); run = { t: 0, down: false, opened: 0, out: 0 }; figures().forEach((o) => small(o, true)); M.chute.mesh.visible = true; M.chute.lay(0); M.chute.mesh.frustumCulled = false; M.open(0); M.earth.visible = M.burnt.visible = false; fall(HIGH, 0); noSpeed(END + 1); return END;
}
/** So high it hangs under its parachute, swinging a little about it. */
function fall(high, t) {
  const M = S.M, k = smooth(0, 14, high), a = Math.sin(t * 1.35 + 0.6) * 0.06 * k, b = Math.cos(t * 1.05) * 0.045 * k, P = 17; for (const o of [M.ship, M.chute.mesh]) { o.rotation.set(b, 0, a); o.position.set(P * Math.sin(a), high + P * (2 - Math.cos(a) - Math.cos(b)), -P * Math.sin(b)); } const s = 1 + 0.02 * Math.sin(t * 5) * k; M.chute.mesh.scale.set(s, 1, s);
}
/** Out of the hatch, one after another: this one stands in the doorway now. */
function appear(who) {
  const p = spot(0, 1.5), y = groundAt(p.x, p.z);
  if (who === 'you') { Object.assign(player, { x: p.x, z: p.z, y, rot: S.rot, slide: { ...spot(0, OUT), minY: -99, walk: true } }); small(hero.root, false); }
  if (who === 'her' && came()) { Object.assign(friend.st, { x: p.x, z: p.z, y, rot: S.rot, state: 'idle', mode: 'alone', timer: 0.4, together: true }); friend.k.root.position.set(p.x, y, p.z); small(friend.k.root, false); }
  if (who === 'pets') pets().forEach((a, i) => { const q = spot(0, 1.7 - i * 0.35), to = spot(-1.4 - i * 0.8, OUT + 0.6 - i * 0.5); Object.assign(a, { x: q.x, z: q.z, home: to, state: a.kind === 'dog' ? 'follow' : 'idle', timer: 45, hasTarget: false }); a.root.position.set(q.x, y, q.z); small(a.root, false); });
}
function step(dt) {
  const R = run, M = S.M, was = R.t, t = (R.t += dt), now = (at) => was < at && t >= at;
  if (t < DOWN) fall(HIGH * (1 - t / DOWN) ** 1.35, t);
  else {
    const q = t - DOWN, rock = Math.exp(-q * 3.1) * Math.cos(q * 11), set = smooth(0, 0.35, q);
    if (!R.down) { R.down = true; M.earth.visible = M.burnt.visible = true; dust(S.x, S.z, 3.2, 14, '#8d7658'); dust(S.x, S.z, 1.6, 8, '#6f5a42'); knocks(S.x, S.z, 0); clang(S.x, S.z, 210, 0.5, 0.9); }
    M.ship.position.set(0, -0.14 * Math.exp(-q * 5) * Math.sin(q * 16), 0); M.ship.rotation.set(LEAN[0] * set + 0.03 * rock * set, 0, LEAN[1] * set + 0.05 * rock * set); M.chute.mesh.position.set(0, 0, 0); M.chute.mesh.rotation.set(0, 0, 0); M.chute.mesh.scale.set(1, 1, 1); M.chute.lay(clamp((q - 0.1) / 2.7, 0, 1));
  }
  if (now(HATCH - 0.35)) hiss(S.x, S.z, 1.1, 0.3); if (now(HATCH)) clang(S.x, S.z, 1150, 0.16, 0.3); if (now(HATCH + 0.95)) clang(S.x, S.z, 640, 0.13, 0.25); if (t > HATCH && R.opened < 1) M.open(R.opened = smooth(HATCH, HATCH + 1.05, t));
  if (now(YOU)) appear('you'); if (now(HER)) appear('her'); if (now(PETS)) appear('pets'); if (t > YOU + 1.4 && !player.slide) { const to = S.rot - Math.PI / 2, d = Math.atan2(Math.sin(to - player.rot), Math.cos(to - player.rot)); player.rot += d * Math.min(1, dt * 5); }
  if (t > END) finish(); else if (t > 0.7 && moving()) finish(true);
}
/** It is over, or cut short: all is as it will be. */
function finish(cut = false) {
  const R = run, M = S.M; if (!R) return; run = null; activity.leave('landing'); figures().forEach((o) => small(o, false)); M.ship.position.set(0, 0, 0); M.ship.rotation.set(LEAN[0], 0, LEAN[1]); M.chute.mesh.position.set(0, 0, 0); M.chute.mesh.rotation.set(0, 0, 0); M.chute.mesh.scale.set(1, 1, 1); M.chute.lay(1); M.chute.mesh.frustumCulled = true; M.earth.visible = M.burnt.visible = true; M.open(1);
  if (cut) setOut(['you', 'her', 'pets'].filter((_, i) => R.t < [YOU + 1.5, HER + 1.2, PETS + 1][i])); camState.yaw = S.rot + Math.PI / 2; cutCamera(); saveSoon();
  if (friend && !came() && !friend.st.met) friend.st.called = 45; // (whoever lives here has seen it come down, and comes to look)
}
/** Is it still coming down, or are you still on your way out of it? */
export const landing = () => !!run;
const E = new THREE.Vector3(), L = new THREE.Vector3(), U = new THREE.Vector3(), A = new THREE.Vector3();
/** From beside it on its way down, over the land with the lake ahead; and then over your shoulder. */
hooks.camera.unshift((dt, target) => {
  if (!run) return false; const t = run.t, q = clamp(t / DOWN, 0, 1), high = t < DOWN ? HIGH * (1 - q) ** 1.35 : 0, back = S.rot + Math.PI / 2, a = back + lerp(0.9, 0.12, smooth(0, 1, q)), far = lerp(37, 23, smooth(0.1, 1, q)) - 9 * smooth(DOWN + 0.5, OVER, t);
  E.set(S.x + Math.sin(a) * far, S.y + high + lerp(15, 4.2, smooth(0.05, 1, q)) - 0.9 * smooth(DOWN + 0.5, OVER, t), S.z + Math.cos(a) * far); L.set(S.x, S.y + high + lerp(9, 7.4, smooth(0.45, 1, q)) - 4.2 * smooth(DOWN + 0.5, OVER, t), S.z); const side = 1.3 * smooth(DOWN - 1, OVER, t), h = spot(0, side); L.x = h.x; L.z = h.z;
  const o = spot(0, OUT), d = camState.dist, c = Math.cos(camState.pitch), k = smooth(OVER, END - 0.1, t), y = lerp(groundAt(o.x, o.z), player.y, smooth(YOU + 0.8, YOU + 1.6, t)) + 1.3; target.set(o.x, y, o.z);
  if (k > 0) { U.set(o.x + Math.sin(back) * c * d, y + Math.sin(camState.pitch) * d, o.z + Math.cos(back) * c * d); A.set(o.x, y + 0.11 * d, o.z); E.lerp(U, k); L.lerp(A, k); }
  const floor = heightAt(E.x, E.z) + lerp(1.8, 0.6, k); if (E.y < floor) E.y = floor; const jolt = t > DOWN ? 0.16 * Math.exp(-(t - DOWN) * 4) : 0; E.y += jolt * Math.sin(t * 61); E.x += jolt * 0.5 * Math.sin(t * 47);
  camera.position.copy(E); camera.lookAt(L); return true;
});

export function initLanded() {
  const L = flown(); if (!L) return; const fresh = !L.at; if (fresh) { const { x, z, rot, side, far } = choose(); L.at = keep({ x, z, rot, side, far }); saveSoon(); } S.it = L.at;
  S.g = new THREE.Group(); S.g.userData.pooledLandmark = true; S.g.name = 'landed'; scene.add(S.g); lay(); onQualityChange((o) => { const low = (o.grass || 0) < 0.65; if (S.M && low === S.low) return; if (run) finish(true); S.low = low; model(); });
  if (!S.M) model(); S.plain = new THREE.Mesh(farCapsule(), rocketMat()); S.plain.rotation.set(LEAN[0], 0, LEAN[1]); S.plain.visible = false; S.g.add(S.plain); obstacles.push(S.block); onRebase((dx, dz) => { S.x += dx; S.z += dz; for (const s of S.soft) { s.x += dx; s.z += dz; } S.block.x += dx; S.block.z += dz; S.g.position.x += dx; S.g.position.z += dz; }); onCross(() => { S.x = NaN; });
  cameraWalls.push((x, y, z) => { const h = y - S.y; return h > -1 && h < CAPSULE.nose && Math.hypot(x - S.x, z - S.z) < wideAt(h) + 0.2; });
  { const was = world.taken || (() => false); world.taken = (x, z, more = 0) => was(x, z, more) || S.soft.some((s) => (s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + more) ** 2); } // (no flower on the scorched ground, or through the cloth)
  placeRule((x, z, r) => { if (!cloth()) return null; const p = spot(Math.sin(S.it.side) * S.it.far, Math.cos(S.it.side) * S.it.far); return Math.hypot(x - p.x, z - p.z) < r + 4 ? 'The parachute lies here' : null; });
  if (fresh) { setOut(); dust(S.x, S.z, 3, 24, '#8d7658'); } // (and what flies up as it touches the ground is ready before it does)
  registerAction({
    id: 'landed', key: 'KeyE', keyLabel: 'E', icon: () => '<path d="M12 3c3 2.700 4.600 6.400 4.600 10.500L17.200 20H6.800l.6-6.500C7.400 9.400 9 5.700 12 3z"/><circle cx="12" cy="11.500" r="2.100"/>', score: () => 4, label: () => (full() ? 'Backpack is full' : Object.keys(left()).length ? 'Take out what can still be used' : 'Take out the rest of what you brought'),
    available: () => { if (run || !activity.free || player.mode || player.ride || !(Object.keys(left()).length || rest().length)) return false; const p = spot(0, 2.8); return Math.hypot(player.x - p.x, player.z - p.z) < 2.3; },
    disabled: full,
    run: () => {
      const mine = rest().length, more = rest().map(putIn).filter(Boolean); if (more.length) flown().rest = more; else delete flown().rest; // (your own things first)
      const all = left(), got = {}, still = {}; for (const id in all) { const n = giveHere(id, all[id]); if (n) got[id] = n; if (all[id] > n) still[id] = all[id] - n; } flown().left = still; player.pickT = 0.6; knocks(S.x, S.z, 2, 620); if (!cloth() && S.M.chute.mesh.visible) { S.M.chute.mesh.visible = false; soften(); }
      const text = [costText(got), mine > more.length ? 'what you had brought' : ''].filter(Boolean).join(', and '); toast(`${text.charAt(0).toUpperCase()}${text.slice(1)}.${Object.keys(still).length || more.length ? ' There is no room for the rest.' : ''}`, 6); saveSoon();
    },
  });
  markOnMap(() => [{ id: 'landed', kind: 'landed', name: 'Where you came down', x: S.it.x, z: S.it.z, what: L.from ? `From World ${L.from}, by rocket` : 'By rocket', far: true, ink: '#ffd9a0', icon: 'M8 1.200c2.100 1.900 3.200 4.500 3.200 7.300l.4 4H4.400l.4-4c0-2.800 1.100-5.400 3.200-7.300zM3 13.600h10v1.200H3z' }]);
  registerCommand('landing', 'landing: see yourself come down here once more (on a planet you flew to)', () => { if (run) return 'It is coming down.'; if (reduceMotion) return 'Not with less movement asked for.'; const x = player.x, z = player.z; if (Math.hypot(x - S.x, z - S.z) > 60) return 'Go to where you came down first.'; land(); return 'It comes down.'; });
  hooks.frame.push((dt) => {
    lay(); if (run) step(dt); const d = Math.hypot(camera.position.x - S.x, camera.position.z - S.z), near = run || d < NEAR; S.g.visible = d < FAR; S.M.g.visible = near; S.plain.visible = !near;
  });
  // (up and down its step on their feet: after all others have set where they stand)
  hooks.frame.unshift(() => {
    if (Math.hypot(player.x - S.x, player.z - S.z) > 40) return; const c = Math.cos(S.rot), q = Math.sin(S.rot);
    for (const o of figures()) { const dx = o.position.x - S.x, dz = o.position.z - S.z, x = dx * c - dz * q, z = dx * q + dz * c; if (z < 0 || z > CAPSULE.foot || Math.abs(x) > 0.7) continue; const y = S.y + CAPSULE.floor * smooth(CAPSULE.foot, CAPSULE.sill, z); if (o.position.y < y) o.position.y = y; }
  });
}
/** For the tests: where it stands, what is left in it, and how far the landing is. */
export const landedView = () => (S.it ? { x: S.x, z: S.z, y: S.y, rot: S.rot, r: S.block.r, left: left(), rest: rest().map((q) => q.slice(0, 3)), cloth: S.M.chute.mesh.visible, at: run ? run.t : null, hatch: spot(0, 2.8), out: spot(0, OUT), low: S.low, tris: S.M.tris, shown: S.g.visible && S.M.g.visible } : null);
