// The glider, and what the moves (characters/moves.js) show in the world: a cloth wing that opens
// over you, dust where you land or slide, a splash.
//
// You make it at a workbench, of cloth, planks and rope, one for each world (`store.glider`, among its WORLD_KEYS); from then on
// it is rolled up on top of your backpack: the backpack's page shows it there (ui/backpack.js), and where the land falls away before
// you Space offers it (characters/moves.js). A long fall without one brings the thought of it. `?glider=1` gives it at once (tests, pictures).
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { query, say } from '../core/env.js';
import { hooks } from '../core/state.js';
import { std, glowTex } from '../core/materials.js';
import { hero } from '../characters/player.js';
import { setMovesWorld, mv } from '../characters/moves.js';
import { recipe } from '../systems/recipes.js';
import { costText } from '../systems/items.js';
import { store, saveSoon } from '../systems/save.js';
import { toast } from '../ui/hud.js';
import { onTop } from '../ui/backpack.js';

const SPAN = 2.9, CHORD = 1.15, NX = 12, NZ = 4;
export const hasGlider = () => !!store.glider || query.has('glider');

// ── the wing: a cloth sail on a wooden frame, two lines down to the hands ──
function makeWing() {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(SPAN, CHORD, NX, NZ).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), cream = new THREE.Color('#f3ead6'), red = new THREE.Color('#c8553a'), teal = new THREE.Color('#3f7f7a'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { // (panels: a red middle, teal tips, cream between)
    const u = Math.abs(pos.getX(i)) / (SPAN / 2);
    c.copy(u < 0.2 ? red : u > 0.78 ? teal : cream);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sail = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, flatShading: true }));
  sail.castShadow = true; sail.frustumCulled = false;
  const wood = std('#6b4a30');
  const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, SPAN, 5).rotateZ(Math.PI / 2).translate(0, 0, CHORD / 2), wood); // (the leading edge)
  const keel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, CHORD * 1.15, 5).rotateX(Math.PI / 2), wood);
  const lines = [0, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4).translate(0, -0.5, 0), wood));
  const bar = [0, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 5).rotateZ(Math.PI / 2), wood)); // (the handles)
  g.add(sail, spar, keel, ...lines, ...bar);
  g.visible = false;
  return { g, sail, base: Float32Array.from(pos.array), lines, bar, spar };
}
/** The wing, rolled up across the top of the backpack. */
function makeRoll() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.42, 7).rotateZ(Math.PI / 2), std('#f3ead6')));
  for (const x of [-0.12, 0.12]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.035, 7).rotateZ(Math.PI / 2).translate(x, 0, 0), std('#c8553a')));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 5).rotateZ(Math.PI / 2), std('#6b4a30')));
  g.position.set(0, 0.465, -0.255);
  return g;
}

// ── dust and spray: a few soft puffs that swell and thin ──
const PUFFS = 14, puffs = [];
function makePuffs() {
  for (let i = 0; i < PUFFS; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#d9cdb4', transparent: true, opacity: 0, depthWrite: false }));
    s.visible = false; s.userData = { t: 1, vx: 0, vy: 0, vz: 0, big: 1 };
    scene.add(s); puffs.push(s);
  }
}
let nextPuff = 0;
function puff(x, y, z, n, color = '#d9cdb4', up = 0.9) {
  for (let i = 0; i < n; i++) {
    const s = puffs[nextPuff++ % PUFFS], a = (i / n) * Math.PI * 2 + nextPuff, r = n > 1 ? 0.25 : 0;
    s.position.set(x + Math.cos(a) * r, y + 0.15, z + Math.sin(a) * r);
    s.userData = { t: 0, vx: Math.cos(a) * (n > 1 ? 1.3 : 0.2), vy: up, vz: Math.sin(a) * (n > 1 ? 1.3 : 0.2), big: 0.5 + n * 0.09 };
    s.material.color.set(color); s.visible = true;
  }
}

const COST = { cloth: 3, plank: 4, rope: 2 };
const HOW = say('Jump off a height, and in the air press Space: it opens. A and D turn, W dives, S slows, and Space folds it again.', 'Jump off a height, and in the air touch the jump button: it opens. Sideways turns, up dives, down slows, and the same button folds it again.');
/** Its picture (24 x 24, as ui/itemicons.js has them): the wing from before, its panels, and the lines down to the bar. */
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.6L10.6 19.4M17.4 10.6L13.4 19.4" fill="none" stroke="#a98a62" stroke-width="1"/><path d="M9.200 19.800h5.600" stroke="#c49a68" stroke-width="1.700" stroke-linecap="round"/><path d="M1.400 13C3.600 6.800 8.200 4.200 12 4.200S20.400 6.800 22.600 13C19.200 10.800 15.600 9.900 12 9.900S4.800 10.800 1.400 13z" fill="#f3ead6"/><path d="M9.500 4.500C10.300 4.300 11.200 4.200 12 4.200S13.700 4.300 14.500 4.500L14 10C13.300 9.900 12.700 9.900 12 9.900S10.700 9.900 10 10z" fill="#d0603f"/><path d="M1.400 13C2.200 10.800 3.300 9 4.600 7.700L6.100 11C4.500 11.500 2.900 12.100 1.400 13zM22.600 13C21.800 10.800 20.700 9 19.400 7.700L17.900 11C19.500 11.500 21.100 12.100 22.600 13z" fill="#4b938d"/><path d="M2.600 10.600C5 6 8.800 4.200 12 4.200S19 6 21.400 10.600" fill="none" stroke="#fffaf0" stroke-width=".7" stroke-linecap="round" opacity=".8"/></svg>';
let wing = null, roll = null, open = false, openT = 1, told = false, teach = 0;
/** For tests: whether you have it, whether the wing is open. */
export const gliderView = () => ({ has: hasGlider(), open });

export function initGlider() {
  wing = makeWing(); roll = makeRoll(); makePuffs();
  setMovesWorld({
    hasGlider,
    fx: { puff, wing: (on) => { if (on && !open) openT = 0; open = on; }, splash: (x, z) => puff(x, 0.05, z, 8, '#eef6fb', 2.4) },
    // a long fall without it: that there is such a thing (once a visit)
    onFall: () => { if (hasGlider() || told) return; told = true; toast(`A long way down! Of ${costText(COST)} you could make a glider, at a workbench.`, 6); },
  });
  onTop({ id: 'glider', name: 'Glider', icon: ICON, has: hasGlider, says: `Rolled up on top of your backpack: it is always with you and takes no place. ${HOW}` });
  recipe({ id: 'glider', name: 'Glider', says: `A wing of cloth to come down on from any height. It rides rolled up on top of your backpack and takes no place in it. ${HOW}`, sort: 'tool', at: 'bench', cost: COST, hours: 1, hidden: hasGlider,
    picture: () => { const g = new THREE.Group(), w = makeWing(), p = w.sail.geometry.attributes.position; w.g.visible = true; w.lines.concat(w.bar).forEach((m) => w.g.remove(m)); for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (SPAN / 2); p.setY(i, -0.2 * u * u); } w.sail.geometry.computeVertexNormals(); w.g.position.y = 2; w.g.rotation.set(0.7, -0.35, 0); g.add(w.g); return g; }, // (well above the ground, where the picture ends, and turned to be seen from above)
    made: () => { store.glider = true; teach = 2.6; saveSoon(); return true; } }); // (how it flies is told a moment later: "You take glider" comes at once, and would write over it)
  hooks.frame.push((dt, t) => {
    if (teach > 0 && (teach -= dt) <= 0) toast(`The glider is yours, rolled up on top of your backpack. ${HOW}`, 10);
    // the wing: over your hands while it is open (it snaps open with an overshoot, and ripples)
    if (open) {
      if (wing.g.parent !== hero.root) hero.root.add(wing.g);
      openT = Math.min(1, openT + dt / 0.28);
      const e = openT < 1 ? 1 + 0.18 * Math.sin(openT * Math.PI) * (1 - openT) - (1 - openT) ** 2 : 1, h = [0, 1].map((i) => hero.root.worldToLocal(hero.hands[i].getWorldPosition(new THREE.Vector3())));
      const mid = h[0].clone().add(h[1]).multiplyScalar(0.5);
      wing.g.visible = true;
      wing.g.position.set(0, mid.y + 0.76, mid.z + 0.14); // (well clear of your hair)
      wing.g.rotation.set(-0.14 - mv.pitch * 0.2, 0, mv.bank * 0.42);
      wing.sail.scale.x = wing.spar.scale.x = Math.max(0.05, e);
      const p = wing.sail.geometry.attributes.position, b = wing.base;
      for (let i = 0; i < p.count; i++) { const x = b[i * 3], z = b[i * 3 + 2], back = 0.5 - z / CHORD, u = x / (SPAN / 2); p.setY(i, -0.2 * u * u + 0.1 * back * (1 - u * u) + Math.sin(t * 10 + x * 2.6 + z * 5) * 0.035 * back); } // (arched, bellied by the air, rippling toward its trailing edge)
      p.needsUpdate = true; wing.sail.geometry.computeVertexNormals();
      wing.g.updateMatrixWorld(true);
      for (const i of [0, 1]) { // a line from each handle up to the frame
        const from = wing.g.worldToLocal(hero.hands[i].getWorldPosition(new THREE.Vector3())), topX = (i ? 1 : -1) * 0.5;
        wing.bar[i].position.copy(from);
        const L = wing.lines[i], d = new THREE.Vector3(from.x - topX, from.y, from.z - CHORD * 0.25);
        L.position.set(topX, 0, CHORD * 0.25); L.scale.y = d.length(); L.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize());
      }
    } else if (wing.g.visible) wing.g.visible = false;
    // rolled on the backpack while you have it and it is folded
    const has = hasGlider();
    if (has && roll.parent !== hero.chest) hero.chest.add(roll);
    roll.visible = has && !open;
    for (const s of puffs) if (s.visible) { const u = s.userData; u.t += dt / 0.8; if (u.t >= 1) { s.visible = false; continue; } s.position.x += u.vx * dt; s.position.y += u.vy * dt * (1 - u.t); s.position.z += u.vz * dt; u.vx *= 1 - 3 * dt; u.vz *= 1 - 3 * dt; s.scale.setScalar(u.big * (0.5 + u.t * 1.6)); s.material.opacity = 0.5 * (1 - u.t) ** 1.5; }
  });
}
