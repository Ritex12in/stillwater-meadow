// A herd of deer in the meadows (the owner's repainted meadow has a deer at the edge of the trees; "life, but existing
// one are not detailed": step 6 of the meadow shot, docs/endless-world.md). A stag, does and a fawn (characters/deer.js),
// out where the meadow meets the trees, some way off: they graze, step on a little, lift their heads; the stag looks up
// most. Come near and they stand and watch you; nearer, or running, and they bound away, white tails up, and are found
// again later somewhere else. Not in the desert, the volcanic country, the swamp, the snow or a blossom grove (whose own
// deer, features/wildlife.js, is there), and they lie hidden at night. Fewer on the lower settings.
import { scene } from '../core/render.js';
import { TAU, mulberry32 } from '../core/math.js';
import { heightAt, walkable, lakeT, trailDist, groveAt, coldAt, snowOf, intoWood, HOME } from '../core/shape.js';
import { biomesAt } from '../core/biome.js';
import { onRebase } from '../core/fold.js';
import { hooks } from '../core/state.js';
import { player } from '../characters/player.js';
import { makeDeer, poseDeer } from '../characters/deer.js';
import { cur } from '../systems/time.js';
import { shy } from '../systems/doom.js';
import { snort } from './voices.js';

const KINDS = ['stag', 'doe', 'fawn', 'doe'];
const deer = [];
const herd = { x: 0, z: 0, shown: false, gone: 0, size: 4, tries: 0, placed: 0 };
const own = mulberry32(0xDEE5), rnd = (a = 0, b = 1) => a + (b - a) * own();

/** Somewhere a herd might graze: open meadow near the trees, mild, dry, off the trails, out of sight of home's lake. */
function goodSpot(x, z) {
  if (!walkable(x, z) || lakeT(x, z) < 1.5 || trailDist(x, z) < 8 || groveAt(x, z) > 0.2) return false;
  const h = heightAt(x, z);
  if (h < 0.5) return false;
  const b = biomesAt(x, z, h);
  if (b.desert > 0.3 || b.volcanic > 0.3 || b.swamp > 0.4 || snowOf(coldAt(x, z, h)) > 0.3) return false;
  const w = intoWood(x, z);
  return w > -0.3 && w < -0.03; // (where the meadow meets the trees: open ground before a wood's edge)
}

function place() {
  herd.shown = false;
  deer.forEach((d) => { d.g.visible = false; });
  // ahead of you or off to the side, 50 to 95 m away, so they are come upon, not met
  const ahead = player.rot || 0;
  for (let i = 0; i < 30; i++) {
    const a = ahead + rnd(-1.4, 1.4), r = rnd(50, 95), x = player.x + Math.sin(a) * r, z = player.z + Math.cos(a) * r;
    if (Math.hypot(x - HOME.x, z - HOME.z) < 90 || !goodSpot(x, z)) continue;
    herd.x = x; herd.z = z; herd.shown = true; herd.placed++;
    const facing = rnd(0, TAU);
    deer.forEach((d, k) => {
      if (k >= herd.size) return;
      const a2 = rnd(0, TAU), r2 = k === 2 ? 2.5 : rnd(2, 7);
      d.x = x + Math.cos(a2) * r2; d.z = z + Math.sin(a2) * r2;
      if (k === 2) { const m = deer[1]; d.x = m.x + 1.6; d.z = m.z + 0.8; } // (the fawn by its mother)
      d.heading = facing + rnd(-0.8, 0.8); d.state = 'graze'; d.t = rnd(0, 6); d.phase = rnd(0, TAU); d.look = 0; d.walkT = rnd(2, 9);
      d.g.visible = true;
    });
    return;
  }
  herd.tries++;
}

/** Make the herd (once), with how many of them the settings allow (2 on Low, 3 on Medium, 4 above). */
export function buildHerd() {
  KINDS.forEach((kind) => {
    const d = makeDeer({ kind });
    d.g.visible = false;
    scene.add(d.g);
    deer.push(Object.assign(d, { x: 0, z: 0, heading: 0, state: 'graze', t: 0, phase: 0, look: 0, walkT: 3 }));
  });
  hooks.frame.push(updateHerd);
}
export function setHerdSize(n) { herd.size = Math.max(0, Math.min(KINDS.length, n)); if (herd.shown) deer.forEach((d, k) => { d.g.visible = k < herd.size; }); }

onRebase((dx, dz) => { for (const o of [herd, ...deer]) { o.x += dx; o.z += dz; } }); // (the plane laid anew: they stay where they are)

let wait = 2;
function updateHerd(dt) {
  if (!deer.length) return;
  const night = (cur.day ?? 1) < 0.15;
  if (!herd.shown || night) {
    if (night) { deer.forEach((d) => { d.g.visible = false; }); herd.shown = false; return; }
    wait -= dt;
    if (wait <= 0) { wait = 6; place(); }
    return;
  }
  // left far behind: find them again somewhere ahead
  if (Math.hypot(player.x - herd.x, player.z - herd.z) > 170) { herd.shown = false; wait = 20; return; }
  const running = (player.move || 0) > 3.4 || !!player.skating; // (running, or on skates)
  let fled = true;
  deer.forEach((d, k) => {
    if (k >= herd.size || !d.g.visible) return;
    fled = fled && d.state === 'bound' && d.t <= 0;
    const dp = Math.hypot(player.x - d.x, player.z - d.z);
    if (d.state !== 'bound') {
      if (dp < (running ? 28 : 17) * shy()) {
        // away: all of them, from you, in bounds
        deer.forEach((o) => { if (o.state !== 'bound') { o.state = 'bound'; o.t = 4.5; o.heading = Math.atan2(o.x - player.x, o.z - player.z) + rnd(-0.3, 0.3); } });
        snort(d.x, d.z);
        return;
      }
      const alert = dp < 34 || (k === 0 && Math.sin(d.t * 0.4) > 0.55) || (k !== 0 && Math.sin(d.t * 0.27 + k) > 0.8);
      d.t += dt;
      if (alert && dp < 34) d.heading = turnTo(d.heading, Math.atan2(player.x - d.x, player.z - d.z), dt * 1.5);
      d.walkT -= dt;
      if (!alert && d.walkT < 0) {
        // a few slow steps to fresh grass, keeping near the others
        d.state = 'walk';
        const back = Math.hypot(d.x - herd.x, d.z - herd.z) > 9 ? Math.atan2(herd.x - d.x, herd.z - d.z) : d.heading + rnd(-0.6, 0.6);
        d.heading = turnTo(d.heading, back, dt * 1.2);
        const nx = d.x + Math.sin(d.heading) * 0.55 * dt, nz = d.z + Math.cos(d.heading) * 0.55 * dt;
        if (walkable(nx, nz)) { d.x = nx; d.z = nz; }
        d.phase += dt * 4.2;
        if (d.walkT < -rnd(1.5, 3)) { d.state = 'graze'; d.walkT = rnd(4, 12); }
      } else d.state = 'graze';
      poseDeer(d, d.state, d.phase, dt, alert ? 1 : 0);
    } else {
      d.t -= dt;
      if (d.t > 0) {
        let nx = d.x + Math.sin(d.heading) * 7.5 * dt, nz = d.z + Math.cos(d.heading) * 7.5 * dt;
        if (!walkable(nx, nz)) { d.heading += 0.7; nx = d.x; nz = d.z; }
        d.x = nx; d.z = nz; d.phase += dt * 10;
      } else d.g.visible = false;
      poseDeer(d, 'bound', d.phase, dt, 1);
    }
    d.g.position.set(d.x, heightAt(d.x, d.z), d.z);
    d.g.rotation.y = d.heading;
  });
  if (fled) { herd.shown = false; herd.gone++; wait = 60; }
}
const turnTo = (a, b, k) => { const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + Math.max(-k, Math.min(k, d)); };

/** For tests: where the herd is, how many are out, what each is doing. */
export const herdView = () => ({ shown: herd.shown, x: herd.x, z: herd.z, size: herd.size, placed: herd.placed, fled: herd.gone, deer: deer.filter((d) => d.g.visible).map((d) => ({ kind: d.kind, state: d.state, x: +d.x.toFixed(1), z: +d.z.toFixed(1) })) });
/** For tools and tests: put the herd near (x, z) now. */
export function herdAt(x, z) {
  for (let i = 0; i < 40; i++) {
    const a = rnd(0, TAU), r = rnd(0, 25), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    if (!goodSpot(px, pz) && i < 39) continue;
    herd.x = px; herd.z = pz; herd.shown = true; herd.placed++;
    deer.forEach((d, k) => {
      const a2 = rnd(0, TAU), r2 = rnd(2, 7);
      d.x = px + Math.cos(a2) * r2; d.z = pz + Math.sin(a2) * r2;
      d.heading = rnd(0, TAU); d.state = 'graze'; d.t = rnd(0, 6); d.walkT = rnd(2, 9); d.g.visible = k < herd.size;
    });
    return true;
  }
  return false;
}
