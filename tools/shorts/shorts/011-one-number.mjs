// Short 011, "One number" (docs/shorts/briefs/011-one-number.md): every world grows from a seed; any
// word is a seed. The same flight over home in worlds grown from different words.
// Made to docs/shorts/adr/0014: its own hook, and an ending on the public code.
import { GH, glide, at } from './helpers.mjs';
const NOW = 'main', W = (seed) => `seed=${seed}&weather=clear&glider=1`;

export default {
  id: '011', name: 'one-number', voice: 'en-US-AndrewNeural',
  lines: [
    { text: 'Type any word, and you get a world nobody has ever seen.', hi: ['any', 'word,'],
      shots: [{ commit: NOW, query: W('1'), hash: '#15', still: 0.5, frame: glide(70, 0.2) }] },
    { text: 'This one is dragon.', hi: ['dragon.'], show: [{ kind: 'value', value: 'dragon', label: 'the seed' }],
      shots: [{ commit: NOW, query: W('dragon'), hash: '#15', still: 0.5, frame: glide(70, 0.3) }], pad: 0.5 },
    { text: 'Every world in my game grows from one number, called a seed. Any word you type becomes that number.', hi: ['seed.'],
      shots: [{ commit: NOW, query: W('1'), hash: '#15', still: 0.5, frame: glide(70, -0.2) }] },
    { text: 'Your world is saved by its word, so you can share it with a friend.', hi: ['share'],
      shots: [{ commit: NOW, query: W('1'), hash: '#15', still: 0.5, frame: glide(70, 0.35) }] },
    { text: 'The same seed always grows the same land. The same hills, the same rivers, the same coasts.', hi: ['same'],
      shots: [{ commit: NOW, query: 'seed=1&weather=clear', hash: '#14', still: 0.5, frame: at(`m.command('goto coast');`, 3.14 + 0.5, 11, 0.24, -0.6) }] },
    { text: 'A different word, a different world. This one is moon.', hi: ['moon.'], show: [{ kind: 'value', value: 'moon', label: 'the seed', at: 'This' }],
      shots: [{ commit: NOW, query: W('moon'), hash: '#16', still: 0.5, frame: glide(70, 0.3) }] },
    { text: 'This one is pizza.', hi: ['pizza.'], show: [{ kind: 'value', value: 'pizza', label: 'the seed' }],
      shots: [{ commit: NOW, query: W('pizza'), hash: '#16', still: 0.5, frame: glide(70, -0.3) }], pad: 0.4 },
    { text: 'Every world has its own lakes, rivers, continents and harbours, and its own places to find.', hi: ['harbours,'],
      shots: [{ commit: NOW, query: 'seed=pizza&weather=clear', hash: '#18.6', still: 0.4, frame: at(`m.command('goto harbour');`, 3.14 - 0.6, 8.5, 0.2, 0.5) }] },
    { text: 'And no world has an edge. It keeps growing as you walk.', hi: ['edge.'],
      shots: [{ commit: NOW, query: 'seed=1&weather=clear', hash: '#10', still: 0.5, frame: at(`m.travelTo(m.home.x + 2100, m.home.z + 700);`, 3.14 - 0.4, 15, 0.34, 0.9) }] },
    { text: "And the code that grows them is public. I didn't write a line of it. An AI did.", hi: ['public.', 'AI'],
      show: [{ kind: 'value', value: '1,759 lines', label: 'shape.js: the land from a seed', at: 'public.' }],
      shots: [{ ...GH.code('src/core/shape.js', 0.0, 0.08), tail: 1.4 }] },
  ],
};
