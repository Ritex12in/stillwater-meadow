// Short 013, "Grey falls at night" (docs/shorts/briefs/013-grey-falls-at-night.md): the owner played in
// winter after midnight on low graphics and sent a report: the falls were flat grey slabs (`75b5b3b`).
// Icicles first (`d313a7d`); then the owner: "it looks weird and static; a waterfall should not change
// with the season; make it glow at night" (`932d97a`).
// Made to docs/shorts/adr/0014: its own hook, and a loop (the take: today's falls glowing at night).
import { SPOT, look } from './helpers.mjs';
const GREY = '75b5b3b', ICE = 'd313a7d', GLOW = '932d97a', NOW = 'main', QW = 'seed=1&weather=clear&season=winter', Q = 'seed=1&weather=clear';
const door = (turn = 0, dist = 6.5, pitch = -0.06) => look(SPOT.heartView, SPOT.heartFall, 3.14, dist, pitch, turn);
const close = (turn = 0) => look([SPOT.heartFall[0] + (SPOT.heartView[0] - SPOT.heartFall[0]) * 0.45, SPOT.heartFall[1] + (SPOT.heartView[1] - SPOT.heartFall[1]) * 0.45], SPOT.heartFall, 3.14, 6, -0.12, turn);

export default {
  id: '013', name: 'grey-falls-at-night', voice: 'en-US-AndrewNeural', loop: true,
  lines: [
    { text: 'I found this bug by playing my own game, after midnight.', hi: ['midnight.'],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.5, frame: close(0.25) }] },
    { text: 'Winter, low graphics, the middle of the night. The waterfall had frozen into flat grey slabs.', hi: ['grey'],
      shots: [{ commit: GREY, query: QW, hash: '#0.5', still: 0.5, frame: door(0.1) }] },
    { text: 'The game has a report command. It saves a screenshot, with the seed, the place and the time.', hi: ['report'],
      show: [{ kind: 'value', value: '/report', label: 'a command in the game', at: 'report' }],
      shots: [{ commit: GREY, query: QW, hash: '#0.5', still: 0.5, frame: door(-0.3, 9, 0.08) }] },
    { text: 'Mine was taken at twelve thirty four in the morning.', hi: ['twelve', 'thirty', 'four'],
      show: [{ kind: 'value', value: '00:34', label: 'the report', at: 'twelve' }],
      shots: [{ commit: GREY, query: QW, hash: '#0.5', still: 0.5, frame: door(0.25, 7, -0.02) }] },
    { text: 'So I sent the AI the report, and one line.',
      show: [{ kind: 'chat', text: 'waterfall not looking good in low graphics at night', at: 'sent' }],
      shots: [{ commit: GREY, query: QW, hash: '#0.5', still: 0.5, frame: close(0.15) }], pad: 1.0 },
    { text: 'Its fix, eight minutes later: icicles, pale in the moonlight.', hi: ['icicles,'],
      shots: [{ commit: ICE, query: QW, hash: '#0.5', still: 0.5, frame: close(-0.1) }] },
    { text: 'I told it what I thought of that.',
      show: [{ kind: 'chat', text: 'honestly it looks weired and static, it shows movement while walking, waterfall should not change with season, make it glow at night', at: 'told' }],
      shots: [{ commit: ICE, query: QW, hash: '#0.5', still: 0.5, frame: door(0.2, 8, 0.02) }], pad: 2.0 },
    { text: 'So now these falls never freeze, and after dark they glow.', hi: ['glow.'],
      shots: [{ commit: GLOW, query: QW, hash: '#0.5', still: 0.5, frame: door(-0.15) }] },
    { text: 'From the report to the glow took under twenty minutes, all before one in the morning.', hi: ['twenty'],
      show: [{ kind: 'pair', before: '00:34', after: '00:53', label: 'the report, then the glow', at: 'took' }],
      shots: [{ commit: NOW, query: Q, hash: '#22.5', still: 0.5, frame: door(0.15, 8) }], pad: 0.3 },
    { text: 'I play. I report. It fixes.', hi: ['play.', 'report.', 'fixes.'] },
  ],
};
