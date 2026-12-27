// The fishing rod: made at the workbench, and yours for as long as this world lasts. With it come fish, and what is cooked of them (features/meals.js).
import { itemKind, has, add } from '../systems/pack.js';
import { recipe } from '../systems/recipes.js';
import { countsAs } from '../systems/items.js';
import { say } from '../core/env.js';
import { ICONS } from '../ui/icons.js';

/** Do you own a rod? */
export const hasRod = () => has('rod');
itemKind('rod', { name: 'Fishing rod', gear: true, icon: ICONS.rod, detail: () => say('Press R by the water to cast.', 'By the water you can cast it.') });
countsAs('rod', { name: 'Fishing rod', icon: () => ICONS.rod(), have: () => (hasRod() ? 1 : 0), take: () => 0 });
recipe({ id: 'rod', name: 'Fishing rod', says: `For fish out of lakes, rivers and the sea.${say(' R by the water casts it.', '')}`, sort: 'tool', at: 'bench', cost: { wood: 3, rope: 1 }, hours: 0.25, hidden: hasRod, made: () => !!add('rod') });
