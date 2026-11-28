// Short 006, "The cherry blossom valley" (docs/shorts/briefs/006-cherry-blossom-valley.md): from a
// picture the owner showed, a grove built step by step, every step filmed from its own version at the
// same spot (the front door of the grove's heart in seed 1; before the heart was built, the grove there).
// Made to docs/shorts/adr/0014: its own hook, and a loop (the take: the valley glowing at night).
import { SPOT, look } from './helpers.mjs';
const BEFORE = '635977a', COLOUR = '76a554d', LANTERNS = 'ad86a10', HEART = 'd7cd2eb', WAYIN = 'a93329c', NOW = 'main';
const Q = 'seed=1&weather=clear', QS = 'seed=1&weather=clear&season=spring';
const door = (turn = 0, dist = 6.5, pitch = -0.06) => look(SPOT.heartView, SPOT.heartFall, 3.14, dist, pitch, turn);

export default {
  id: '006', name: 'cherry-blossom-valley', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    { text: 'I showed an AI one picture of a cherry blossom valley, and said: build this.', hi: ['one', 'picture'],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.5, frame: door(-0.2) }] },
    { text: 'This was my grove before. Mostly green, with a few pink trees.', shots: [{ commit: BEFORE, query: QS, hash: '#17', still: 0.5, frame: door(0.1) }] },
    { text: 'It counted the colours first. The picture was a third pink, and almost no green. My grove was mostly green.', hi: ['pink,', 'green.'],
      show: [{ kind: 'chips', items: ['the picture: ⅓ pink', 'my grove: mostly green'], at: 'picture', gap: 1.6 }],
      shots: [{ commit: BEFORE, query: QS, hash: '#17', still: 0.5, frame: door(-0.15, 7, 0.08) }] },
      // (from 9 m back and turned 0.3, the camera sat inside a tree for the shot's first three seconds)
    { text: 'So, colour first. Pink blossom, petals lying on the ground, and a pink haze in the air.', hi: ['colour', 'haze'],
      shots: [{ commit: COLOUR, query: QS, hash: '#17', still: 0.5, frame: door(0.2) }] },
    { text: 'Then stone lanterns along the paths, lit at dusk.', hi: ['lanterns'],
      shots: [{ commit: LANTERNS, query: QS, hash: '#19.3', still: 0.5, frame: door(-0.2, 7, 0.05) }] },
    { text: 'Then the heart of it. The land raised into a cliff, a waterfall falling into a pool, and pagodas on top.', hi: ['cliff,', 'pagodas'],
      shots: [{ commit: HEART, query: QS, hash: '#16.5', still: 0.5, frame: door(0.15) }] },
    { text: 'Then a way in, so that walking up, you get the view.', hi: ['view.'],
      shots: [{ commit: WAYIN, query: QS, hash: '#16.5', still: 0.5, frame: door(0, 5.5) }] },
    { text: 'Every blossom tree is one pink, the colour of the great cherry at home. And at night, they glow.', hi: ['one', 'glow.'],
      show: [{ kind: 'value', value: '#ff6ea0', label: 'one pink, every tree', at: 'one' }],
      shots: [{ commit: NOW, query: Q, hash: '#17', still: 0.5, frame: door(0.2, 8) }], pad: 0.3 },
    { text: 'From one picture, to a whole valley.', hi: ['valley.'] },
  ],
};
