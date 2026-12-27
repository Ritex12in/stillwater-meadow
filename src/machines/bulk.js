// How much room the machines take as the camera sees them: boxes in a machine's own frame, `[half its width, from where to where along it, from what height to what height]` (m), nearly as the models are. What stands in one is
// hidden, and the camera keeps out of them (systems/camera.js). Thin things (a wheel, a mast, a strut) are left out.
import { bulks } from '../systems/camera.js';
import { inSight, ride } from '../systems/ride.js';

const BOXES = {
  sailboat: [[1.1, -3.1, 3.3, -1, 1.2], [0.45, -2, 2.4, 1.2, 5]],
  buggy: [[1, -1.8, 1.7, -1, 1.5]],
  balloon: [[1.3, -1.3, 1.3, -1, 1.3], [4.2, -4.2, 4.2, 7.5, 14]],
  seaplane: [[1, -5.1, 4.3, -1, 2.3], [6.5, -0.9, 1.7, 2.2, 3.4], [2.6, -5.1, -3.4, 1.4, 3.4]],
  jet: [[1.1, -5.1, 6, -1, 2.5], [4.2, -2.5, 0.6, 1, 1.9], [0.5, -5.1, -2.9, 2.4, 3.6]],
  supersonic: [[1.2, -7.7, 8, -1, 3.4], [6.2, -6.6, -2.6, 1.2, 2.2], [2.9, -7, -1, 1.2, 3.3]],
}, ROOM = 0.25;
bulks.push((x, y, z) => {
  for (const e of inSight()) {
    const L = BOXES[e.K.id]; if (!L || !e.m || (ride.on && e.m === ride.m)) continue; const p = e.m.g.position, dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > 100) continue;
    const q = e.it.rot || 0, c = Math.cos(q), n = Math.sin(q), a = Math.abs(c * dx - n * dz), b = n * dx + c * dz, h = y - p.y;
    for (const [w, from, till, low, high] of L) if (a < w + ROOM && b > from - ROOM && b < till + ROOM && h > low - ROOM && h < high) return p.y + high;
  }
  return null;
});
