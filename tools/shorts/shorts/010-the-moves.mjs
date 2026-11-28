// Short 010, "The moves" (docs/shorts/briefs/010-the-moves.md): the owner, "he can't climb, jump, jump
// from a cliff, glide"; before the moves (`df1e170`), and today: the jump, the landings, the climb, the
// glider found by a cairn.
// Made to docs/shorts/adr/0014: its own hook, and an ending on the public code.
import { SPOT, GH, drop, jump, look, at, run } from './helpers.mjs';
const BEFORE = 'df1e170', NOW = 'main', Q = 'seed=1&weather=clear', QG = Q + '&glider=1';

export default {
  id: '010', name: 'the-moves', voice: 'en-US-AndrewNeural',
  lines: [
    { text: "He couldn't jump, climb or glide. So I asked for all three.", hi: ['jump,', 'climb', 'glide.'],
      shots: [{ commit: NOW, query: QG, hash: '#16', still: 0.5, frame: drop(16, 5, 3.14 - 0.8, 5, true) }] },
    { text: 'These were my words to the AI.',
      show: [{ kind: 'chat', text: "we need more actions for the player; currently he can't climb, jump, jump from a cliff, can't glide; every action needs detailed animation", at: 'words' }],
      shots: [{ commit: BEFORE, query: Q + '&season=summer', hash: '#15', still: 0.5, frame: look(SPOT.face, SPOT.faceTop, 1.57, 10, 0.08, 0.3) }], pad: 1.8 },
    { text: 'So first it planned every move, frame by frame. The crouch, the push, the tuck, the landing.', hi: ['frame'],
      shots: [{ commit: NOW, query: Q, hash: '#15', still: 0.4, rate: 0.4, frame: jump(1.2, 3.4, 0.1) }] },
    { text: 'A short drop, he lands softly. A higher one, heavily. A long one, he rolls out of it.', hi: ['softly.', 'heavily.', 'rolls'],
      show: [{ kind: 'chips', items: ['under 2.2 m: soft', 'over 2.2 m: heavy', 'over 6 m: a roll'], at: 'short', gap: 1.0 }],
      shots: [
        { commit: NOW, query: Q, hash: '#15', still: 0.5, frame: drop(1.8, 2, 1.3, 4.4) },
        { commit: NOW, query: Q, hash: '#15', still: 0.6, frame: drop(14, 3, 1.1, 6), cue: 'long' },
      ] },
    { text: 'Push into a steep face, and he takes hold and climbs, and at the top he heaves himself over.', hi: ['climbs,'],
      shots: [{ commit: NOW, query: Q, hash: '#15', still: 0.7, frame: run(SPOT.face, SPOT.faceTop, 1, 1.57, 7, 0.12, 'KeyA') }] },
    { text: 'And somewhere near home, a glider lies by a cairn. Find it, and you can jump off anything high and fly.', hi: ['glider', 'fly.'],
      shots: [
        { commit: NOW, query: Q, hash: '#15', still: 0.5, frame: at(`m.command('goto glider');`, 3.14 - 0.5, 7, 0.28, 0.4) },
        { commit: NOW, query: QG, hash: '#17', still: 0.5, frame: drop(40, 6, 3.14 - 0.4, 6.5, true), cue: 'Find' },
      ], pad: 0.3 },
    { text: 'Every move is code, in one public file. Not a single animation file.', hi: ['code,', 'public'],
      show: [{ kind: 'value', value: '329 lines', label: 'moves.js: every move', at: 'one' }],
      shots: [GH.code('src/characters/moves.js', 0.0, 0.18)] },
    { text: 'You can read how he learned every one.', hi: ['read'],
      shots: [{ ...GH.code('src/characters/moves.js', 0.18, 0.4), tail: 1.4 }] },
  ],
};
