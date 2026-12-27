// Footsteps that sound like what you're walking on (grass, a trodden path, sand, rock, cinders, mud, wood, snow, ice). The prints they leave: world/footprints.js.
import { rnd } from '../core/math.js';
import { onDock, onIce, onBridge, crossingAt, heightAt, trailAt, slopeAt, screeAt, northness, feltHeight, aboveTrees, highGround, biomesAt, lakeAt } from '../core/shape.js';
import { player, onStep } from '../characters/player.js';
import { burst } from '../systems/audio.js';
import { wx } from '../systems/weather.js';
import { footing } from '../machines/footing.js';

// (one or two short bursts of noise each: how it gives, and how it grates)
const SURFACE = {
  grass: [{ type: 'bandpass', freq: 2200, q: 0.7, vol: 0.05, release: 0.09 }],
  path: [{ type: 'lowpass', freq: 300, q: 0.8, vol: 0.16, release: 0.07 }, { type: 'bandpass', freq: 3400, q: 1.4, vol: 0.03, release: 0.06 }],
  sand: [{ type: 'bandpass', freq: 900, q: 0.5, vol: 0.08, attack: 0.03, release: 0.16 }],
  rock: [{ type: 'bandpass', freq: 1500, q: 2.2, vol: 0.1, attack: 0.002, release: 0.045 }, { type: 'lowpass', freq: 230, q: 0.8, vol: 0.12, release: 0.05 }],
  cinder: [{ type: 'bandpass', freq: 2700, q: 0.9, vol: 0.07, attack: 0.004, release: 0.1 }, { type: 'lowpass', freq: 420, q: 0.8, vol: 0.08, release: 0.07 }],
  mud: [{ type: 'lowpass', freq: 640, q: 6, vol: 0.09, attack: 0.03, release: 0.13 }],
  wood: [{ type: 'lowpass', freq: 520, q: 1.2, vol: 0.16, release: 0.12 }],
  snow: [{ type: 'bandpass', freq: 1500, q: 0.5, vol: 0.12, attack: 0.04, release: 0.18 }],
  ice: [{ type: 'highpass', freq: 3800, q: 0.7, vol: 0.06, release: 0.05 }],
};
/** What a foot has under it at a spot: one of the above. */
export function underfoot(x, z) {
  if (onDock(x, z) || onBridge(x, z)) return 'wood'; if (onIce(x, z)) return 'ice';
  if (crossingAt(x, z) !== null) return lakeAt(x, z).isle ? 'rock' : 'ice'; // (a stepping stone, or a frozen river)
  const f = footing(x, z); if (wx.cover > 0.35 || f === 'snow') return 'snow'; if (trailAt(x, z) > 0.5) return 'path'; if (f === 'sand') return 'sand';
  const h = heightAt(x, z), B = biomesAt(x, z, h); if (B.volcanic > 0.5) return 'cinder';
  if (slopeAt(x, z) > 0.85 || screeAt(x, z, h) > 0.4 || (h > 24 && highGround(h) * aboveTrees(feltHeight(x, z, h, northness(x, z, h))) > 0.5)) return 'rock';
  return B.swamp > 0.5 ? 'mud' : 'grass';
}

export function initFoley() {
  onStep((foot, x, z) => {
    const surface = underfoot(x, z), run = player.move > 3.4 ? 1.35 : 1;
    for (const s of SURFACE[surface]) burst(x, z, Object.assign({ range: 18, attack: 0.008 }, s, { freq: s.freq * rnd(0.85, 1.15), vol: s.vol * run * rnd(0.85, 1.1) }));
  });
}
