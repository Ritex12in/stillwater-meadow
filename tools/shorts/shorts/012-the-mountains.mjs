// Short 012, "The mountains" (docs/shorts/briefs/012-the-mountains.md): a painted ridge round one valley
// (`620f25a`), reworked that evening into peaks still out of reach (`df8bfa5`), real ground once the land
// had no edge (`1dbed87`), and today: worn by water, a treeline, snow on the high faces. The two old
// versions of 13 November and the one of 21 November cannot be driven: they are filmed as they open.
// Made to docs/shorts/adr/0014: its own hook, and a loop (the take: gliding over the snow peaks).
import { at, glide } from './helpers.mjs';
const DAY1 = '620f25a', EVENING = 'df8bfa5', ENDLESS = '1dbed87', NOW = 'main', Q = 'seed=1&weather=clear';

export default {
  id: '012', name: 'the-mountains', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    { text: 'These mountains used to be a painting. Now you can stand on them.', hi: ['painting.', 'stand'],
      shots: [{ commit: NOW, query: Q + '&glider=1', hash: '#15', still: 0.5, frame: glide(80, 0.2, `m.command('goto snow');`) }] },
    { text: 'On day one, they were a ridge drawn round a single valley. You could never walk to them.', hi: ['ridge'],
      shots: [{ commit: DAY1, query: '', hash: '#15' }] },
    { text: 'However far you walked, they stayed exactly where they were, painted on the sky.',
      shots: [{ commit: DAY1, query: '', hash: '#17' }] },
    { text: 'That evening they got pointed peaks, snow, and a forest in front. Still out of reach.', hi: ['peaks,'],
      shots: [{ commit: EVENING, query: '', hash: '#15' }] },
    { text: 'A week later the land lost its edge, and the mountains became real ground you could walk up.', hi: ['real'],
      shots: [{ commit: ENDLESS, query: 'seed=1', hash: '#15' }] },
    { text: 'Then they were worn by water, with snow on the faces turned away from the sun.', hi: ['water,', 'snow'],
      shots: [{ commit: NOW, query: Q + '&glider=1', hash: '#14', still: 0.5, frame: glide(45, -0.4, `m.command('goto snow');`) }] },
    { text: 'Up high, the trees thin out and stop, and only snow and rock are left.', hi: ['snow'],
      shots: [{ commit: NOW, query: Q + '&glider=1', hash: '#15', still: 0.5, frame: glide(60, 0.3, `m.command('goto snow');`) }] },
    { text: 'They grow from the same one number as everything else. Climb all the way up, and glide off the top.', hi: ['glide'],
      shots: [{ commit: NOW, query: Q + '&glider=1', hash: '#15', still: 0.5, frame: glide(50, -0.3, `m.command('goto snow');`) }], pad: 0.3 },
    { text: 'From a painting, to somewhere you can stand.', hi: ['stand.'] },
  ],
};
