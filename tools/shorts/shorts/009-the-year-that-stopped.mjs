// Short 009, "The year that stopped" (docs/shorts/briefs/009-the-year-that-stopped.md): the game had a
// turning year; in winter the cherry blossom valley was bare trees in snow (`932d97a`, held at winter);
// the owner said "remove the season concept, season will be fixed for places" (`0d94bdd`). Today: cold
// country always winter, the valley always in blossom, the rest summer.
// Made to docs/shorts/adr/0014: its own hook, and a loop (the take: the valley in blossom, by day).
import { SPOT, look, at, glide } from './helpers.mjs';
const YEAR = '932d97a', NOW = 'main', Q = 'seed=1&weather=clear';
const door = (turn = 0, dist = 6.5, pitch = -0.04) => look(SPOT.heartView, SPOT.heartFall, 3.14, dist, pitch, turn);

export default {
  id: '009', name: 'the-year-that-stopped', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    { text: "This valley is always in blossom, day and night. It didn't use to be.", hi: ['always'],
      shots: [{ commit: NOW, query: Q, hash: '#16', still: 0.5, frame: door(0.2, 8) }] },
    { text: 'In winter, my cherry blossom valley was nothing but bare trees in the snow.', hi: ['winter,', 'bare'],
      shots: [{ commit: YEAR, query: Q + '&season=winter', hash: '#13', still: 0.5, frame: door(0.1) }] },
    { text: 'The game had a whole year. Every two real days, a new season.', hi: ['year.'],
      show: [{ kind: 'value', value: '8 days', label: 'one year in the game', at: 'Every' }],
      shots: [{ commit: YEAR, query: Q + '&season=autumn&glider=1', hash: '#15', still: 0.5, frame: glide(60, 0.3) }] },
    { text: 'Leaves turned, snow came and went, and the lakes froze over. A snowman stood by the home lake, but only in winter.', hi: ['snowman'],
      shots: [{ commit: YEAR, query: Q + '&season=winter&glider=1', hash: '#14', still: 0.5, frame: glide(60, -0.3) }] },
    { text: 'But a blossom valley without blossom has lost its point. So I said it.', hi: ['point.'],
      show: [{ kind: 'chat', text: 'remove the season concept, season will be fixed for places', at: 'said' }],
      shots: [{ commit: YEAR, query: Q + '&season=winter', hash: '#15', still: 0.5, frame: door(-0.25, 9, 0.1) }], pad: 1.1 },
    { text: 'Now cold country is always winter,', hi: ['winter,'],
      shots: [{ commit: NOW, query: Q + '&glider=1', hash: '#14', still: 0.5, frame: glide(60, 0.25, `m.command('goto snow');`) }] },
    { text: 'the valley is always in blossom,', hi: ['blossom,'],
      shots: [{ commit: NOW, query: Q, hash: '#16', still: 0.5, frame: door(0.15) }] },
    { text: 'and everywhere else, the year stopped at midsummer.', hi: ['midsummer.'],
      shots: [{ commit: NOW, query: Q, hash: '#16.5', still: 0.5, frame: `(c, t, u) => { const m = c.m; m.camState.yaw = m.player.rot + 3.14 - 0.5 + 0.4 * u; m.camState.dist = 7; m.camState.pitch = 0.14; }` }], pad: 0.3 },
    { text: 'There is still a command that holds a season, but only for testing. It is never saved.', hi: ['testing.'],
      shots: [{ commit: NOW, query: Q + '&season=winter', hash: '#16', still: 0.5, frame: door(-0.2, 9, 0.06) }], pad: 0.3 },
    { text: 'Where you are decides the season. Not the date.', hi: ['Where'] },
  ],
};
