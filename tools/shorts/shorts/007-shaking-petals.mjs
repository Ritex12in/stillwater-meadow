// Short 007, "The shaking petals" (docs/shorts/briefs/007-shaking-petals.md): after the blossom was made
// to glow at night (`aa550e9`) the petals on the ground flickered as the camera moved; the first fix
// (`20bc2b4`) drew them only near the camera; the owner said "why not paint them on the ground, like the
// grass", and that fixed it (`fab26a5`). Filmed at night at the grove's front door, the camera swinging.
// Made to docs/shorts/adr/0014: its own hook, and a loop (the take: today's petals, the camera swinging).
import { SPOT } from './helpers.mjs';
const SHAKE = 'aa550e9', NEAR = '20bc2b4', PAINTED = 'fab26a5', NOW = 'main', Q = 'seed=1&weather=clear';
/** At the front door at night, the camera swinging round him low over the petals: what makes them flicker. */
const swing = (from, by, dist, pitch) => `(c, t, u) => { const m = c.m; if (!c.set) { c.set = 1; m.travelTo(${SPOT.heartView[0]}, ${SPOT.heartView[1]}, ${SPOT.heartFall[0]}, ${SPOT.heartFall[1]}); } m.camState.yaw = m.player.rot + ${from} + ${by} * u; m.camState.dist = ${dist}; m.camState.pitch = ${pitch}; }`;

export default {
  id: '007', name: 'shaking-petals', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    { text: 'Watch the petals on the ground as the camera moves.', hi: ['petals'],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14, 0.9, 7, 0.12) }] },
    { text: 'After I asked for the cherry trees to glow at night, the petals on the ground started to shake, whenever the camera moved.', hi: ['shake,'],
      shots: [{ commit: SHAKE, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14 - 0.6, 1.2, 6, 0.18) }] },
    { text: 'Each petal was drawn on its own. Far away, smaller than a pixel, so they flickered.', hi: ['pixel,', 'flickered.'],
      show: [{ kind: 'value', value: '< 1 pixel', label: 'one far petal', at: 'smaller' }],
      shots: [{ commit: SHAKE, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14 + 0.5, -1.0, 5, 0.25) }] },
    { text: 'The first fix hid the far ones. I told it what that looked like.',
      show: [{ kind: 'chat', text: 'petals are no longer spread on ground as before, and only renders by measering center as camera position', at: 'told' }],
      shots: [{ commit: NEAR, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14 - 0.4, 0.8, 9, 0.45) }], pad: 1.3 },
    { text: 'And then I asked a simple question.',
      show: [{ kind: 'chat', text: 'why can we just use petal as fake painted on ground like grass', at: 'asked' }],
      shots: [{ commit: NEAR, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14 + 0.3, -0.6, 8, 0.1) }], pad: 1.4 },
    { text: 'So it did exactly that. One picture of scattered petals, made in code, painted over the ground.', hi: ['painted'],
      shots: [{ commit: PAINTED, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14 - 0.6, 1.2, 6, 0.18) }] },
    { text: 'No flicker now, not even up close, and they reach as far as you can see.', hi: ['flicker'],
      shots: [{ commit: PAINTED, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14 + 0.5, -1.0, 12, 0.35) }] },
    { text: 'It is the same trick the game uses for its grass.', hi: ['grass.'],
      shots: [{ commit: PAINTED, query: Q, hash: '#22.5', still: 0.5, frame: swing(3.14 - 0.3, 0.7, 7, 0.3) }] },
    { text: 'My idea. The AI wrote the code.', hi: ['idea.', 'code.'],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.4, frame: swing(3.14, 0.3, 10, 0.05) }], pad: 0.3 },
    { text: 'Now, watch them again.', hi: ['again.'] },
  ],
};
