// Short 008, "Into the hill" (docs/shorts/briefs/008-into-the-hill.md), made to ADR 0014: its own hook,
// a loop, the numbers on screen. At the `speed` command's 10 the boy sank into a slope climbing it
// (`fab26a5`); the first fix (`4a5d09c`) left him floating going down; the second (`0e2f0c4`) keeps him
// within 3 cm of any slope. Every running shot shows, in the corner, his height above the ground, read
// from that version's own land while filming: the bug as a number (on the filmed hill the float is
// small, up to 9 cm in the filmed take; the sinking reaches 1.64 m: the lines say what the reading shows).
import { SPOT, run } from './helpers.mjs';
const SINKS = 'fab26a5', FLOATS = '4a5d09c', FIXED = '0e2f0c4', NOW = 'main', Q = 'seed=1&weather=clear', H = 'above the ground';
// (with the camera at his side, rot - 1.57, `KeyD` runs him the way he faced, and the camera keeps its distance on the valley side:
// checked in the game on 2026-11-28; on the other side the slope pulled the camera in to 3 m)
const up = (speed, stop = 1, dist = 9, pitch = 0.05) => run(SPOT.hill, SPOT.hillTop, speed, -1.57, dist, pitch, 'KeyD', stop, true);
// (down the hill, a camera at his side came out far above him: this one follows a little behind him)
const down = (speed, stop = 1, dist = 7, pitch = 0.1) => run(SPOT.hillTop, SPOT.hill, speed, 3.14 - 0.6, dist, pitch, 'KeyW', stop, true);

export default {
  id: '008', name: 'into-the-hill', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    // the hook, and the take of the loop: today's version, running up the hill and stopping; the number stays at zero
    { text: 'This number is how far he is above the ground. It should stay close to zero.', hi: ['zero.'],
      shots: [{ commit: NOW, query: Q, hash: '#16', still: 0.5, live: H, frame: up(2, 0.55, 8, 0.1) }] },
    { text: 'I typed a test command, speed ten, and ran him up a hill.', hi: ['speed', 'ten,'],
      show: [{ kind: 'value', value: '27 m/s', label: 'speed 10', at: 'speed' }],
      shots: [{ commit: SINKS, query: Q, hash: '#16', still: 0.5, live: H, frame: up(10, 1, 10) }] },
    { text: 'He sank into the slope, more than a metre and a half deep, and only came up when he stopped.', hi: ['sank', 'metre'],
      show: [{ kind: 'value', value: '−1.64 m', label: 'under the grass, at the deepest', at: 'more' }],
      shots: [{ commit: SINKS, query: Q, hash: '#16', still: 0.75, rate: 0.5, live: H, frame: up(10, 0.6, 10) }] },
    { text: 'His height chased the ground at a fixed rate. At twenty seven metres a second, it fell behind.', hi: ['fixed', 'behind.'],
      shots: [{ commit: SINKS, query: Q, hash: '#16', still: 0.5, rate: 0.35, live: H, frame: up(10, 1, 6, 0.0) }] },
    { text: 'So I told the AI exactly what I saw, in my own words.', pad: 0.6,
      show: [{ kind: 'chat', text: 'There is a bug, while moving with speed of 10, player merge in ground and comes up when stoped', at: 'told' }],
      shots: [{ commit: SINKS, query: Q, hash: '#16', still: 0.5, rate: 0.5, frame: up(10, 1, 12, 0.15) }] },
    { text: 'Its first fix kept him up on the way up. I asked it to check downhill too. There, he floated, just a little.', hi: ['downhill', 'floated,'],
      shots: [
        { commit: FLOATS, query: Q, hash: '#16', still: 0.5, rate: 0.5, live: H, frame: up(10, 1, 10) },
        { commit: FLOATS, query: Q, hash: '#16', still: 0.5, rate: 0.5, live: H, frame: down(10), cue: 'downhill' },
      ] },
    { text: 'The second fix holds him within three centimetres of any slope, up or down.', hi: ['three', 'centimetres'],
      show: [{ kind: 'pair', before: '1.64 m', after: '3 cm', label: 'off the ground, at most', at: 'within' }],
      shots: [
        { commit: FIXED, query: Q, hash: '#16', still: 0.5, rate: 0.5, live: H, frame: up(10, 1, 10) },
        { commit: FIXED, query: Q, hash: '#16', still: 0.5, rate: 0.5, live: H, frame: down(10), cue: 'any' },
      ], pad: 0.2 },
    { text: 'And now a test runs up and down that hill at speed ten, so it cannot come back unseen.', hi: ['test'],
      show: [{ kind: 'value', value: '1 of 73', label: 'automated tests', at: 'test' }],
      shots: [{ commit: NOW, query: Q, hash: '#17.5', still: 0.5, live: H, frame: up(10, 0.5, 9, 0.12) }] },
    // the end runs on into the start: over the take's beginning
    { text: 'So the number stays close to zero.', hi: ['zero.'] },
  ],
};
