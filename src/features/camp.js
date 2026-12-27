// Places you make: a camp and lanterns. Your backpack holds a tent and lanterns (given once, with
// the backpack). Pitch the tent anywhere level and dry, from the backpack: the tent, a ring of stones with a fire
// before it and a log to sit on, kept in this world (one camp to a world: pitch it again and it moves). There you cook,
// sleep and are warm (features/campfire.js, meals.js, sleep.js), and there you wake after a faint, if it is near.
// Set lanterns down as you go, to mark a trail: they glow at night; walk up to one to pick it up
// again. The camp is on the compass and in the travel log.
import * as THREE from 'three';
import { scene, camera } from '../core/render.js';
import { walkable, onIce, onDock, heightAt, slopeAt, nearReserved, trailDist } from '../core/shape.js';
import { footing } from '../core/footing.js';
import { hooks, obstacles, world } from '../core/state.js';
import { glowTex, std } from '../core/materials.js';
import { makeTent, TENT, BEDS } from '../world/tent.js';
import { treadGrass } from '../world/grassfield.js';
import { cur } from '../systems/time.js';
import { player } from '../characters/player.js';
import { activity } from '../systems/activity.js';
import { registerAction } from '../systems/actions.js';
import { addShelter, addHaven } from '../systems/needs.js';
import { burst } from '../systems/audio.js';
import { store, saveSoon } from '../systems/save.js';
import { keep } from '../systems/kept.js';
import { onCross, wayFrom } from '../core/fold.js';
import { itemKind, add, take, has, count } from '../systems/pack.js';
import { packActions } from '../ui/backpack.js';
import { toast, togglePanel } from '../ui/hud.js';
import { addFire, lightFire, burns } from './campfire.js';
import { track, tracked } from './waypoints.js';
import { wayTo } from './discovery.js';

const LANTERNS = 24; // the most that can stand in a world at once
const svg = (b) => `<svg viewBox="0 0 24 24" aria-hidden="true">${b}</svg>`;
itemKind('tent', { name: 'Tent', gear: true, icon: () => svg('<path d="M3 20 L12 4 L21 20 Z" fill="#d8a457"/><path d="M12 4 L12 20 M9 20 L12 13 L15 20" stroke="#7a5236" stroke-width="1.2" fill="#6b4a2e"/>'), detail: () => tentSays() });
itemKind('lantern', { name: 'Lantern', max: 24, gear: true, icon: () => svg('<rect x="9" y="7" width="6" height="9" rx="1" fill="#ffd27a" stroke="#4f3726" stroke-width="1.2"/><path d="M8 7 L16 7 L12 4 Z M10 16 L14 16 L14 19 L10 19 Z" fill="#4f3726"/>'), detail: () => 'Set one down wherever you want to find back to: it glows at night, and you can pick it up again.' });

// ── The camp ───────────────────────────────────────────────────
/** What of your wood its fire takes when you pitch it (with none, it burns on twigs), and how far off your camp stands now. */
const itsWood = () => Math.min(2, count('item', 'wood')), campFar = () => { const m = wayFrom(player.x, player.z, store.camp.x, store.camp.z).far; return m < 950 ? `${Math.max(1, Math.round(m / 10)) * 10} m` : `${(m / 1000).toFixed(1)} km`; };
/** What the backpack says of the tent. */
function tentSays() {
  const c = store.camp, n = itsWood(), fire = n ? `Its fire takes ${n} of your wood.` : 'Its fire burns on twigs then, for a few hours.';
  return c ? `Your camp stands ${campFar()} to the ${wayTo(player.x, player.z, c.x, c.z)}. You can pitch it anew where you are. ${fire}` : `Pitch it anywhere level and dry: your own camp in this world. ${fire}`;
}
/** How far before the tent its fire is (m, from the middle of the one to the middle of the other). */
const FIRE_AT = 3.05;
/** A spot of the camp's own ground on the plane: `side` metres to the tent's left, `ahead` metres before its middle; null while there is no camp. */
export function campSpot(side = 0, ahead = 0) { const c = store.camp; if (!c) return null; const s = Math.sin(c.rot), k = Math.cos(c.rot); return { x: c.x + side * k + ahead * s, z: c.z - side * s + ahead * k, rot: c.rot }; }
/** The camp's fire (features/campfire.js), once there is one. */
export let campFire = null;
/** Pitch the tent where you stand, or say why it cannot be (features/sleep.js offers it to whoever is tired). */
export let pitchCamp = () => {};
/** Is there room for the tent where you stand? */
export let campRoom = () => false;
/** Are you lying in the tent (features/sleep.js)? Then it is warm and dry about you, and the canvas glows. */
export const inTent = { on: false };
/** Are you by the tent? */
export const tentNear = (reach = 2.7) => !!store.camp && Math.hypot(store.camp.x - player.x, store.camp.z - player.z) < reach;
/** Where the two of you lie in it. */
export const bedSpot = (i = 0) => campSpot(BEDS[i][0], BEDS[i][1]);
/** A lantern on a short post: its glass glows at night. */
function makeLantern() {
  const g = new THREE.Group(), post = std('#4f3726');
  const glass = new THREE.MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffb45e', emissiveIntensity: 0 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.9, 5).translate(0, 0.45, 0), post));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22).translate(0, 1.02, 0), glass));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 4).rotateY(Math.PI / 4).translate(0, 1.22, 0), post));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffc27a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.y = 1.02; halo.scale.set(1.6, 1.6, 1);
  g.add(halo);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { g, glass, halo };
}

/** Is this a fit spot to pitch a tent or set a lantern? */
const fit = (x, z) => walkable(x, z) && !onIce(x, z) && !onDock(x, z) && heightAt(x, z) > 0.4 && slopeAt(x, z) < 0.35;

export function initCamp() {
  // the tent and lanterns come with the backpack (once)
  // (flown here with them in the backpack, you have them: no second tent, and no eight lanterns more)
  if (!store.campKit) { const mine = (t) => has(t) || (!store.begun && (store.brought || []).some((q) => q[0] === t)); if (!mine('tent')) add('tent'); if (!mine('lantern')) for (let i = 0; i < 8; i++) add('lantern'); store.campKit = true; saveSoon(); }
  // (lanterns that stood in a world whose land has since changed come back to the backpack: systems/save.js)
  if (store.lanternsBack > 0) { for (let i = 0; i < store.lanternsBack; i++) add('lantern'); delete store.lanternsBack; saveSoon(); }
  const tent = makeTent(), blocks = [{ x: 4e5, z: 4e5, r: 1.05 }, { x: 4e5, z: 4e5, r: 1.05 }];
  tent.g.visible = false; tent.g.rotation.order = 'YXZ'; scene.add(tent.g); obstacles.push(...blocks);
  campFire = addFire({ id: 'camp', name: 'your campfire', r: 0.55, logs: 1, at: () => campSpot(0, FIRE_AT), state: () => store.camp || {}, facing: () => store.camp.rot - Math.PI / 2, keepOff: (a) => Math.cos(a - store.camp.rot) < -0.5 }); // (the log on one side of it, no animals toward the tent)
  addShelter((x, z) => { if (!store.camp) return null; const d = Math.hypot(store.camp.x - x, store.camp.z - z); return d > 3 ? null : inTent.on ? { wind: 1, warm: 8, bed: true } : d < 2.4 ? { wind: 0.6, warm: 2 } : null; }); // (beside it you stand in its lee)
  addHaven(() => { const c = store.camp; return c ? { x: c.x, z: c.z, fire: campFire, name: 'your camp', camp: true } : null; });
  const showCamp = () => {
    const c = store.camp; tent.g.visible = !!c; blocks.forEach((b, i) => { const p = campSpot(0, i ? 0.55 : -0.55); b.x = p ? p.x : 4e5; b.z = p ? p.z : 4e5; });
    treadGrass(c ? [{ x: c.x, z: c.z, r: 1.75 }, { ...campSpot(0, FIRE_AT), r: 1.15 }] : [], 'camp'); if (world.refreshSmall) world.refreshSmall();
    if (!c) return;
    // (it stands with the ground: laid to its slope, along and across)
    const at = (s, a) => { const p = campSpot(s, a); return footing(p.x, p.z, heightAt, showCamp); }, L = TENT.long, W = TENT.half;
    tent.g.position.set(c.x, (at(0, L) + at(0, -L) + at(W, 0) + at(-W, 0)) / 4 - 0.02, c.z);
    tent.g.rotation.set(-Math.atan((at(0, L) - at(0, -L)) / (2 * L)), c.rot, Math.atan((at(W, 0) - at(-W, 0)) / (2 * W)));
  };
  showCamp();
  /** Room for a camp before you: straight ahead if it can be, else a little to one side. Its front toward you, its fire between. */
  const findSpot = () => {
    const free = (x, z, r) => fit(x, z) && !nearReserved(x, z, r) && !(world.taken && world.taken(x, z, r)) && trailDist(x, z) > r && !obstacles.some((o) => !blocks.includes(o) && o !== campFire.block && Math.hypot(o.x - x, o.z - z) < o.r + r);
    for (let i = 0; i < 15; i++) {
      const rot = player.rot + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.42, s = Math.sin(rot), k = Math.cos(rot), x = player.x + s * (FIRE_AT + 1.6), z = player.z + k * (FIRE_AT + 1.6);
      if (free(x, z, 1.35) && free(player.x + s * 1.6, player.z + k * 1.6, 0.6) && Math.abs(heightAt(x + s * 1.3, z + k * 1.3) - heightAt(x - s * 1.3, z - k * 1.3)) < 0.8) return { x, z, rot: rot + Math.PI };
    }
    return null;
  };
  const pitch = () => {
    const s = findSpot(); if (!s) { toast('Find level, dry ground to pitch the tent, with some room about it.'); return; }
    const n = itsWood(); store.camp = keep(s); saveSoon(); showCamp(); lightFire(campFire, true);
    if (tracked()?.id === 'camp') track({ ...tracked(), x: s.x, z: s.z }); // (what leads you to your camp leads to the new one)
    for (let i = 0; i < 4; i++) setTimeout(() => burst(s.x, s.z, i ? { range: 40, vol: 0.4, type: 'bandpass', freq: 700 + i * 90, q: 5, attack: 0.002, release: 0.07 } : { range: 40, vol: 0.3, type: 'lowpass', freq: 900, attack: 0.05, release: 0.35 }), i * 190); // (the canvas thrown over, the pegs knocked in)
    toast(`You pitch your tent${n ? `, and its fire burns on ${n} of your wood` : ''}. Your camp is on the compass and in your travel log. You need not take it down: pitch it anew wherever you are.`, 6);
  };
  pitchCamp = pitch; campRoom = () => !!findSpot();
  // lanterns
  const pool = [];
  const lanterns = () => store.lanterns || (store.lanterns = []);
  const showLanterns = () => {
    const list = lanterns();
    while (pool.length < list.length) { const l = makeLantern(); scene.add(l.g); pool.push(l); }
    pool.forEach((l, i) => { const p = list[i]; l.g.visible = !!p; if (p) l.g.position.set(p.x, footing(p.x, p.z, heightAt, showLanterns) - 0.02, p.z); });
  };
  showLanterns();
  onCross(() => { showCamp(); showLanterns(); }); // (they stand where they stood on the ball, which may show elsewhere on the plane now)
  const setLantern = () => {
    if (lanterns().length >= LANTERNS) { toast(`${LANTERNS} lanterns stand already: pick one up first.`); return; }
    const x = player.x + Math.sin(player.rot) * 0.9, z = player.z + Math.cos(player.rot) * 0.9;
    if (!fit(x, z)) { toast('Not here: set it on dry ground.'); return; }
    if (!take('lantern')) return;
    lanterns().push(keep({ x, z }));
    saveSoon(); showLanterns();
  };
  const nearLantern = () => { let best = -1, bd = 1.4; lanterns().forEach((p, i) => { const d = Math.hypot(p.x - player.x, p.z - player.z); if (d < bd) { bd = d; best = i; } }); return best; };
  registerAction({
    id: 'lantern-up', key: 'KeyE', keyLabel: 'E', score: () => 6,
    available: () => activity.free && nearLantern() >= 0,
    label: () => 'Pick up the lantern',
    run: () => { const i = nearLantern(); if (i < 0) return; if (!add('lantern')) { toast('Your backpack is full.'); return; } lanterns().splice(i, 1); saveSoon(); showLanterns(); },
  });
  packActions((it) => {
    if (it.type === 'tent') return [{ label: store.camp ? 'Move my camp here' : 'Pitch camp here', primary: !store.camp, sure: store.camp ? `Yes, move it ${campFar()}` : '', run: () => { togglePanel('backpack', false); pitch(); } }];
    if (it.type === 'lantern') return [{ label: 'Set one down here', primary: true, run: () => { togglePanel('backpack', false); setLantern(); } }];
    return [];
  });
  hooks.frame.push((dt) => {
    const night = cur.eve;
    for (const l of pool) if (l.g.visible) { l.glass.emissiveIntensity = night * 2.2; l.halo.material.opacity = night * 0.85; }
    if (store.camp && Math.hypot(camera.position.x - store.camp.x, camera.position.z - store.camp.z) < 160) tent.update(dt, { night, lit: inTent.on || burns(campFire), slept: inTent.on });
  });
  return { has: () => has('tent'), lanterns: () => count('lantern') };
}
