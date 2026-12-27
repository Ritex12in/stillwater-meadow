// Ducks paddling on the lake you are at.
import * as THREE from 'three';
import { scene } from '../core/render.js';
import { TAU, rnd, turnTo } from '../core/math.js';
import { lakeAt, lakeT, lakePoint, heightAt, onDock, lakeIce, HOME } from '../core/shape.js';
import { std, mergeStatic } from '../core/materials.js';
import { hooks, world } from '../core/state.js';
import { player } from '../characters/player.js';
import { farOff } from '../characters/dwell.js';
import { doom } from '../systems/doom.js';
import { spawnRipple } from '../world/effects.js';
import { quack } from './voices.js';

const ducks = [];
const frozen = () => lakeIce(world.lifeLake || HOME) > 0.5; // (the lake the ducks are at)
const duckWater = (x, z) => lakeT(x, z) < 0.97 && heightAt(x, z) < -0.05 && !onDock(x, z);

function makeDuck(male) {
  const g = new THREE.Group();
  const bodyMat = std(male ? '#8b7d68' : '#8a6b4a');
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), bodyMat);
  body.scale.set(0.17, 0.11, 0.27); body.position.y = 0.07;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), bodyMat);
  tail.position.set(0, 0.12, -0.25); tail.rotation.x = -2.1;
  const wingMat = std(male ? '#6f6556' : '#735a3e');
  [-1, 1].forEach((s) => {
    const w = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), wingMat);
    w.scale.set(0.04, 0.07, 0.19); w.position.set(s * 0.14, 0.11, -0.03);
    g.add(w);
  });
  const head = new THREE.Group();
  head.position.set(0, 0.17, 0.2);
  const beak = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.09), std('#e8b23a'));
  beak.position.set(0, -0.015, 0.09);
  head.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 1), std(male ? '#2e6b40' : '#7a5b3c')), beak);
  if (male) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 10), std('#f2efe6'));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.065; head.add(ring);
  }
  [-1, 1].forEach((s) => { const e = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.01), std('#111111')); e.position.set(s * 0.055, 0.02, 0.05); head.add(e); });
  g.add(body, tail, head); mergeStatic(g, { plain: true }); mergeStatic(head, { plain: true }); // (nine pieces drawn as two: what swims, and what dips)
  scene.add(g);
  return { g, head };
}

export function initDucks() {
  for (let i = 0; i < 5; i++) {
    const d = makeDuck(i % 2 === 0);
    const p = lakePoint(rnd() * TAU, rnd(0.25, 0.75));
    Object.assign(d, { x: p.x, z: p.z, heading: rnd() * TAU, target: null, next: 0, dip: 0, dipIn: rnd(5, 15), rip: 0, quackIn: rnd(10, 50), seed: rnd() * 10 });
    ducks.push(d);
  }
  // The ducks are at the lake you are at (not a frozen one, where they would have nowhere to swim):
  // they turn up on its water once you have left the last lake out of sight.
  // (`moved`: that water is home's, which has come to show elsewhere, far from you: its land is not asked for)
  hooks.lake.push((lake, moved) => {
    if (lake.frozen) return;
    for (const d of ducks) {
      let p = null;
      for (let k = 0; k < 14 && !p; k++) { const q = lake.point(rnd() * TAU, rnd(0.2, 0.7)); if ((moved || heightAt(q.x, q.z) < -0.25) && !onDock(q.x, q.z)) p = q; }
      if (!p) p = { x: lake.x, z: lake.z };
      Object.assign(d, { x: p.x, z: p.z, target: null, next: 0 });
    }
  });

  hooks.frame.push((dt, t) => {
    const fz = frozen() || doom.stage >= 4 || farOff(world.lifeLake || HOME); // (gone, as all birds are in the last two weeks: features/omens.js; or so far off that nobody sees them)
    for (const d of ducks) {
      d.g.visible = !fz;
      if (fz) continue;
      const speed = 0.35;
      {
        d.next -= dt;
        if (d.next <= 0 || !d.target) { const lake = lakeAt(d.x, d.z); d.target = lake.point(Math.atan2(d.z - lake.z, d.x - lake.x) + rnd(-0.6, 0.6), rnd(0.2, 0.8)); d.next = rnd(6, 16); } // (somewhere else on the lake it is on)
      }
      const tx = d.target.x - d.x, tz = d.target.z - d.z, td = Math.hypot(tx, tz);
      let moving = false;
      if (td > 0.3) {
        d.heading = turnTo(d.heading, Math.atan2(tx, tz), dt * 2.2);
        const nx = d.x + Math.sin(d.heading) * speed * dt, nz = d.z + Math.cos(d.heading) * speed * dt;
        if (duckWater(nx, nz)) { d.x = nx; d.z = nz; moving = true; } else d.next = 0;
      }
      d.rip -= dt;
      if (moving && d.rip <= 0) { spawnRipple(d.x - Math.sin(d.heading) * 0.25, d.z - Math.cos(d.heading) * 0.25, 0.35); d.rip = 1.3; }
      d.dipIn -= dt;
      if (d.dipIn <= 0) { d.dip = 1.2; d.dipIn = rnd(6, 16); }
      d.dip = Math.max(0, d.dip - dt);
      const dipE = d.dip > 0 ? Math.sin((1 - d.dip / 1.2) * Math.PI) : 0;
      d.g.position.set(d.x, 0.02 + Math.sin(t * 2 + d.seed) * 0.01, d.z);
      d.g.rotation.set(dipE * 0.9, d.heading, Math.sin(t * 1.4 + d.seed) * 0.04);
      d.head.rotation.x = dipE * 0.6;
      d.quackIn -= dt;
      if (d.quackIn <= 0) { if (Math.hypot(d.x - player.x, d.z - player.z) < 35) quack(d.x, d.z, 1 + Math.floor(rnd() * 3)); d.quackIn = rnd(25, 70); }
    }
    if (!fz) { // a little personal space
      for (let i = 0; i < ducks.length; i++) {
        for (let j = i + 1; j < ducks.length; j++) {
          const a = ducks[i], b = ducks[j];
          const dx = b.x - a.x, dz = b.z - a.z, dd = Math.hypot(dx, dz), min = 0.65;
          if (dd >= min) continue;
          const nx = dd > 1e-4 ? dx / dd : 1, nz = dd > 1e-4 ? dz / dd : 0, push = (min - dd) / 2;
          if (duckWater(a.x - nx * push, a.z - nz * push)) { a.x -= nx * push; a.z -= nz * push; }
          if (duckWater(b.x + nx * push, b.z + nz * push)) { b.x += nx * push; b.z += nz * push; }
        }
      }
    }
  });
}

/** For tests. */
export const duckState = () => ({ ducks });
