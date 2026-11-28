// Short 003, "One valley" (docs/shorts/briefs/003-one-valley.md): how the world grew, from one
// hand-placed valley to land without an edge, then oceans, continents and harbours, rivers and
// waterfalls, and a cherry blossom valley. (How a shot list is written: 001-the-character.mjs.)
// Made to docs/shorts/adr/0014: its own hook (the AI said in it), and an ending on the public code. The rivers and the valley are live only
// from the publish of 2026-11-28 (world version 4): `main` must hold them when this is filmed.
import { GH } from './helpers.mjs';
const NOW = 'main';
const Q = 'seed=1&weather=clear';
/** Go somewhere once (a debug command of the game's, or a spot), then hold the camera at `yaw` from his face, turning by `turn` over the shot. */
const at = (go, yaw, dist, pitch, turn = 0) => `(c, t, u) => { const m = c.m; if (!c.set) { c.set = 1; ${go} } m.camState.yaw = m.player.rot + ${yaw} + ${turn} * u; m.camState.dist = ${dist}; m.camState.pitch = ${pitch}; }`;
/** Gliding high over home: lifted `h` metres and the glider opened; the camera behind, turning by `turn` over the shot. */
const glide = (h, turn, go = '') => `/*pre:0.7*/ (c, t, u) => {   // (pre: see helpers.mjs)
 const m = c.m; if (!c.set) { c.set = 1; ${go} } m.camState.yaw = m.player.rot + 3.14 + 0.25 - ${turn} * u; m.camState.dist = 7.5; m.camState.pitch = 0.2; if (!c.go && t > 0.02) { c.go = 1; m.dropFrom(${h}, 7); } if (c.go === 1 && t > 0.2) { c.go = 2; m.jump(); } }`;

export default {
  id: '003', name: 'one-valley', voice: 'en-US-AndrewNeural', ai: 'say',
  lines: [
    { text: "This world has no edge. And I haven't written a single line of its code.", hi: ['edge.', 'single'],
      shots: [{ commit: NOW, query: Q + '&glider=1', hash: '#16', still: 0.5, frame: glide(70, 0.2) }] },
    { text: 'Two weeks ago, it was one small valley.', hi: ['one'],
      shots: [{ commit: NOW, query: Q + '&glider=1', hash: '#16', still: 0.5, frame: glide(70, 0.35, `m.command('goto coast');`) }] },
    { text: 'Day one. A meadow, a lake, and mountains painted round it, that you could never reach.', hi: ['painted'],
      shots: [{ commit: '620f25a', query: '', hash: '#15' }] },
    { text: 'Then the land was grown from one number. Type any word, and you get a different world.', hi: ['number.', 'word,'],
      show: [{ kind: 'chips', items: ['seed: 1', 'seed: dragon', 'seed: pizza'], at: 'Type', gap: 0.4 }],
      shots: [{ commit: NOW, query: Q, hash: '#10', still: 0.5, frame: at(`m.travelTo(m.home.x + 2100, m.home.z + 700);`, 3.14 - 0.4, 15, 0.34, 0.9) }] },
    { text: 'But endless felt random. So it got oceans, continents and islands.', hi: ['random.', 'oceans,'],
      shots: [{ commit: NOW, query: Q, hash: '#14', still: 0.5, frame: at(`m.command('goto coast');`, 3.14 + 0.5, 11, 0.24, -0.9) }] },
    { text: 'And harbours, where a skipper sails you to the next continent.', hi: ['harbours,'],
      shots: [{ commit: NOW, query: Q, hash: '#18.7', still: 0.4, frame: at(`m.command('goto harbour');`, 3.14 - 0.6, 8.5, 0.24, 0.5) }] },
    { text: 'Rivers run from the hills to the sea, up to twenty metres wide, falling in broad waterfalls.', hi: ['twenty', 'metres'],
      show: [{ kind: 'value', value: '20 m', label: 'the widest rivers', at: 'twenty' }],
      shots: [{ commit: NOW, query: Q, hash: '#15', still: 0.5, frame: at(`m.travelTo(1335.2, -825.5, 1348.3, -800.3);`, 3.14, 7, -0.1, 0.25) }] },
    { text: 'And deep in a cherry blossom valley, a cliff with three waterfalls that glow at night.', hi: ['glow'],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.5, frame: at(`m.command('goto heart');`, 3.14, 6.5, -0.08, -0.2) }] },
    { text: 'All of it is public, on GitHub. Nearly twenty thousand lines, and an AI wrote every one.', hi: ['public,', 'AI'],
      show: [{ kind: 'count', start: 0, end: 19838, label: 'lines of JavaScript', at: 'Nearly', over: 1.3 }],
      shots: [GH.home()] },
    { text: 'Read it, or just go for a walk in it.', hi: ['walk'],
      shots: [{ ...GH.commits(0.02, 0.22), tail: 1.4 }] },
  ],
};
