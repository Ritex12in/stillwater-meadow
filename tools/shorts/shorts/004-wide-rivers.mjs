// Short 004, "Wide rivers" (docs/shorts/briefs/004-wide-rivers.md): the owner typed "I want wide rivers
// and waterfalls", and the rivers widened. The same river and the same fall filmed in the version
// before (`fab26a5`: 2.4 to 5.8 m wide, falls of 3.2 m) and the one that widened them (`f508d5a`).
// Made to docs/shorts/adr/0014: its own hook, and a loop (the take: today's broadest fall near home).
import { SPOT, look } from './helpers.mjs';
const NARROW = 'fab26a5', WIDE = 'f508d5a', NOW = 'main', Q = 'seed=1&weather=clear';
const fallView = (turn = 0.2, dist = 7) => look(SPOT.wideFallAt, SPOT.wideFallLip, 3.14, dist, -0.08, turn);
// (from the lip itself the camera sat inside the fall's mist: the stills were white)
const below = (turn = 0.4) => look(SPOT.wideFallAt, SPOT.wideFallLip, 3.14 + 0.9, 12, 0.3, turn);
// the widest calm stretch near home (river 1:-3, 20 m), from its bank, across and along
const across = (turn = 0.3) => look(SPOT.calmBank, SPOT.calmMid, 3.14, 8, 0.14, turn);
const along = (turn = -0.3) => look(SPOT.calmBank, SPOT.calmAlong, 3.14, 9, 0.12, turn);

export default {
  id: '004', name: 'wide-rivers', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    { text: 'One sentence turned every stream in my game into a river, twenty metres wide.', hi: ['sentence', 'twenty'],
      shots: [{ commit: NOW, query: Q, hash: '#15.5', still: 0.5, frame: fallView(0.3, 8) }] },
    { text: 'One night, I typed it.', show: [{ kind: 'chat', text: 'i want wide rivers and waterfalls', at: 'typed', to: 0.9 + 2.4 }],
      shots: [{ commit: NARROW, query: Q, hash: '#15.5', still: 0.5, frame: fallView(0.1) }], pad: 1.2 },
    { text: 'Until then, every river was a stream. Two and a half metres at its spring, and never wider than six.', hi: ['stream.'],
      show: [{ kind: 'value', value: '2.4 – 5.8 m', label: 'every river, before', at: 'Two' }],
      shots: [{ commit: NARROW, query: Q, hash: '#15.5', still: 0.5, frame: below() }] },
    { text: 'Now a river starts as a rill, and widens as it runs, to twenty metres in half a kilometre.', hi: ['widens'],
      show: [{ kind: 'count', start: 2.4, end: 20, dec: 1, unit: ' m', label: 'wide, over 500 m', at: 'widens', over: 2.2 }],
      shots: [{ commit: WIDE, query: Q, hash: '#15.5', still: 0.5, frame: along() }] },
    { text: 'And the falls grow with it. A stream drops three metres at a time. A wide river, up to ten.', hi: ['ten.'],
      show: [{ kind: 'pair', before: '3.2 m', after: '10 m', label: 'each step of a fall', at: 'stream' }],
      shots: [
        { commit: NARROW, query: Q, hash: '#15.5', still: 0.5, frame: fallView(-0.1) },
        { commit: WIDE, query: Q, hash: '#15.5', still: 0.5, frame: fallView(-0.1), cue: 'wide' },
      ] },
    { text: 'Same river, same spot. Before. And after.', hi: ['Before.', 'after.'], shots: [
      { commit: NARROW, query: Q, hash: '#16.5', still: 0.5, frame: fallView(0, 6) },
      { commit: WIDE, query: Q, hash: '#16.5', still: 0.5, frame: fallView(0, 6), cue: 'after.' },
    ], pad: 0.3 },
    { text: 'The water is deeper where it is wide, but you can still wade across. And it keeps its whole breadth clear of every building.', hi: ['wade'],
      shots: [{ commit: NOW, query: Q, hash: '#17.5', still: 0.5, frame: across() }] },
    { text: 'Its falls in the lower reaches are broad cascades, nine to thirteen metres across, with mist rising off them.', hi: ['cascades,'],
      show: [{ kind: 'value', value: '9 – 13 m', label: 'across a wide fall', at: 'nine' }],
      shots: [{ commit: NOW, query: Q, hash: '#16', still: 0.5, frame: fallView(0.5, 11) }], pad: 0.3 },
    { text: 'All of that, from one sentence.', hi: ['sentence.'] },
  ],
};
