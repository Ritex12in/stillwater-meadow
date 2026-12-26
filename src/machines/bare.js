// The bare test plane: nothing but speed (typed: `fly 200 600`). It flies straight on at one speed and holds one height over the
// highest land just ahead, so that how fast the ground, the woods and the water are made ready can be measured and looked at.
import * as THREE from 'three';
import { std } from '../core/materials.js';
import { clamp, damp } from '../core/math.js';
import { player } from '../characters/player.js';
import { machineKind, landAhead, topAt, goOn } from '../systems/ride.js';

machineKind({
  id: 'bare', name: 'Test plane', the: 'the test plane', bare: true, flies: true, top: 340, cruise: 200, seats: [], view: { dist: 15, up: 1.2, pitch: 0.2, lead: 12 },
  make() {
    const g = new THREE.Group(), add = (geo, c) => { const m = new THREE.Mesh(geo, std(c)); m.castShadow = true; g.add(m); };
    add(new THREE.ConeGeometry(0.8, 9, 6).rotateX(Math.PI / 2), '#e8ddc4');
    const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 2.4, 4.4, 0, -3.4, 0, 0.12, -3.4, 0, 0, 2.4, 0, 0.12, -3.4, -4.4, 0, -3.4, 0, 0, 2.4, 0, -0.12, -3.4, 4.4, 0, -3.4, 0, 0, 2.4, -4.4, 0, -3.4, 0, -0.12, -3.4], 3)); wing.computeVertexNormals(); add(wing, '#c8553d');
    const fin = new THREE.BoxGeometry(0.12, 1.7, 1.6); fin.translate(0, 0.9, -3.6); add(fin, '#c8553d');
    return { g };
  },
  start(s) { s.air = true; s.want = 200; },
  step(s, c, dt) {
    s.steer = damp(s.steer, c.x, 2.5, dt); player.rot -= s.steer * 0.45 * dt; s.roll = s.steer * 0.7;
    s.want = clamp(s.want + c.z * dt * Math.max(20, s.want * 0.6), 8, 4000);
    goOn(s.v * dt);
    const to = landAhead(s) + s.want, vy = clamp((to - player.y) * 0.7, -s.v * 0.3 - 10, s.v * 0.45 + 10);
    s.vy = damp(s.vy, vy, 2.5, dt); player.y = Math.max(player.y + s.vy * dt, topAt(player.x, player.z) + 4); s.alt = player.y - topAt(player.x, player.z);
    s.pitch = -Math.atan2(s.vy, Math.max(20, s.v)) * 0.8; s.power = 1;
  },
});
