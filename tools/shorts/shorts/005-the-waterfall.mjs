// Short 005, "The waterfall" (docs/shorts/briefs/005-the-waterfall.md): the first falls (`0c6dc4e`, 22
// November), redone because "they literally need a better visual" (`df1e170`), then built to a
// description at a grove's heart (`2b16521`), and glowing at night (today).
// Made to docs/shorts/adr/0014: its own hook, and a loop (the take: today's falls at night).
import { SPOT, look, belowFall } from './helpers.mjs';
// (the redone falls are filmed in `fab26a5`, the last version before the rivers widened: the look of `df1e170`
// unchanged, at a fall that can be found; in `df1e170` itself the tallest fall near home lay against a dark cliff)
const FIRST = '0c6dc4e', REDONE_LOOK = 'fab26a5', HEART = '2b16521', NOW = 'main', Q = 'seed=1&weather=clear', QS = 'seed=1&weather=clear&season=summer';
const heart = (turn = 0, dist = 6.5) => look(SPOT.heartView, SPOT.heartFall, 3.14, dist, -0.08, turn);

export default {
  id: '005', name: 'the-waterfall', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    { text: 'Six days ago, my waterfalls were flat blue ribbons.', hi: ['Six', 'ribbons.'],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.5, frame: heart(-0.15) }] },
    { text: 'Rivers came in on day ten. Springs in the hills, running down to the lakes, stepping down in falls as they went.', hi: ['ten.'],
      shots: [{ commit: FIRST, query: QS, hash: '#15', still: 0.5, frame: belowFall(3.14 + 0.5, 9, 0.3, 0.3) }] },
    { text: 'Each fall was a flat blue ribbon, with white stripes.', hi: ['flat'],
      shots: [{ commit: FIRST, query: QS, hash: '#15', still: 0.5, frame: belowFall(3.14, 6, -0.05) }] },
    { text: 'Five days later, I told the AI.', show: [{ kind: 'chat', text: 'rivers and waterfall literally need better visual', at: 'told', to: 3.6 }],
      shots: [{ commit: FIRST, query: QS, hash: '#15', still: 0.5, frame: belowFall(3.14 + 0.4, 5, 0.0) }], pad: 1.0 },
    { text: 'So: white water in ropes, mist rising from the foot, rocks beside it, and a pool.', hi: ['ropes,', 'mist'],
      shots: [{ commit: REDONE_LOOK, day: 'DAY 15 · 27 NOV', query: QS, hash: '#15', still: 0.5, frame: look(SPOT.wideFallAt, SPOT.wideFallLip, 3.14, 7, -0.08, 0.3) }] },
    { text: 'Then I asked how a waterfall should look, and to build exactly that.', show: [{ kind: 'chat', text: 'i wanted to ask how waterfall should look, then build according to that', at: 'asked' }],
      shots: [{ commit: HEART, query: QS, hash: '#16', still: 0.5, frame: heart(0.2) }] },
    { text: 'Three falls off one cliff, a pool twenty two metres across, and wet rock with moss.', hi: ['Three', 'moss.'],
      show: [{ kind: 'chips', items: ['3 falls', '1 pool, 22 m', 'wet rock, moss'], at: 'Three', gap: 0.8 }],
      shots: [{ commit: HEART, query: QS, hash: '#16', still: 0.5, frame: heart(-0.1, 9) }] },
    { text: 'Two pagodas stand on the cliff above them.', hi: ['pagodas'],
      shots: [{ commit: HEART, query: QS, hash: '#17', still: 0.5, frame: heart(0.3, 11) }] },
    { text: "Then: they never freeze, because a waterfall shouldn't change with the season. And at night, they glow.", hi: ['freeze,', 'glow.'],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.5, frame: heart(0.2, 9) }], pad: 0.3 },
    { text: 'Six days, from a ribbon to this.', hi: ['Six'] },
  ],
};
