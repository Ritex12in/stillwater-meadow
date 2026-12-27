// What a wheel, a skate or a boot has under it: ground, sand (the desert, a beach), snow, or ice.
import { height, biomesAt, snowOf, snowCold, coldAt, moistAt, onIce, crossingAt } from '../core/shape.js';
import { smooth } from '../core/math.js';
import { snowMapAt } from '../world/snowmap.js';

export function footing(x, z) {
  if (crossingAt(x, z) !== null) return 'ground'; if (onIce(x, z)) return 'ice';
  const h = height(x, z), B = biomesAt(x, z, h); if (Math.max(B.desert * (1 - smooth(170, 280, h)), B.beach) > 0.5) return 'sand';
  const now = snowMapAt(x, z); if (now === now) return now > 0.5 ? 'snow' : 'ground'; // (what lies there today, where it is known)
  return snowOf(snowCold(coldAt(x, z, h), moistAt(x, z))) > 0.5 ? 'snow' : 'ground';
}
