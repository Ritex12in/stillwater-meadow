// Your machines on the map (ui/map.js) and on the compass (ui/compass.js): none that you left somewhere is ever lost.
import { world } from '../core/state.js';
import { wayFrom } from '../core/fold.js';
import { machinesView, kindOf } from '../systems/ride.js';
import { markOnMap } from '../ui/map.js';

/** Each kind's picture, in a 16 x 16 box. */
const ICON = {
  bicycle: { d: 'M4 8.200a2.800 2.800 0 1 0 0.010 0zM12 8.200a2.800 2.800 0 1 0 0.010 0zM4 11l2.500-5h4L12 11M6.500 6L8.500 11H4M8.500 11l2-5M10 4h2', line: true },
  sailboat: 'M2 11h12l-2 3.500H4zM7.200 1.500V10H2.500zM8.300 3.500L12.500 10H8.300z',
  balloon: 'M8 1a4.800 4.800 0 0 1 4.800 4.800C12.800 8.400 10.500 10 9.700 11.500H6.300C5.500 10 3.200 8.400 3.200 5.800A4.800 4.800 0 0 1 8 1zM6.200 12.500h3.600v2.500H6.200z',
  buggy: 'M1.500 9.500l2-1 1.500-4h5l2.500 4 2 0.500v2h-1.200a1.900 1.900 0 0 1-3.600 0H6.200a1.900 1.900 0 0 1-3.600 0H1.500zM6 5.700L5.300 8.300h2.500V5.700zM8.800 5.700v2.600h2.200L9.500 5.700z',
  seaplane: 'M1 5.500h14v1.600H9.200l-0.300 2.400h2.600l1.500-2h1.500l-1.200 4.500H4.500L2 9.500h4.800L6.800 7.100H1z',
  jet: 'M8 1l1 4 5.500 5v1.500L9.300 10l-0.200 2.500 1.900 1.500v1H5v-1l1.900-1.500L6.700 10l-5.200 1.500V10L7 5z',
  supersonic: 'M8 0.500l0.900 5.500 4.600 7v1.200H9.200L8.500 15.500h-1L6.800 14.200H2.500V13l4.600-7z',
};
/** What is said of it under the map. */
const tells = (it) => { const K = kindOf(it.kind); return K && K.tank ? (it.fuel <= 0.01 ? `Its tank is empty` : `${Math.round(it.fuel / K.tank * 100)} % of its ${K.burnt || 'fuel'} left`) : 'It waits for you'; };
export function initMachineMarks() {
  markOnMap(() => machinesView().map((it) => ({ id: `machine:${it.id}`, kind: 'machine', name: `Your ${it.name.toLowerCase()}`, x: it.x, z: it.z, icon: ICON[it.kind], what: tells(it), ink: '#ffcf7a', far: true })));
  /** The one nearest to a spot, as a mark for the compass; null within a few steps of it. */
  world.machineLeft = (x, z) => { let best = null, bd = Infinity; for (const it of machinesView()) { const d = wayFrom(x, z, it.x, it.z).far; if (d < bd) { bd = d; best = it; } } return best && bd > 12 ? { key: `machine:${best.id}`, name: `Your ${best.name.toLowerCase()}`, x: best.x, z: best.z, kind: 'home', icon: 'machine' } : null; };
}
