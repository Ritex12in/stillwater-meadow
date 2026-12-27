// The small signs for the kinds of places: the same on the map (ui/map.js) and on the compass (ui/compass.js).
// (each drawn in a 16 x 16 box; `line` ones are drawn as strokes)
export const GLYPH = {
  dome: { d: 'M2.500 14V9.600h11V14zM3 8.600a5 5 0 0 1 4-4.900V8.600zM9 3.700a5 5 0 0 1 4 4.900H9z' },
  home: { d: 'M2 8l6-5.500 6 5.500v6H9.600v-4H6.400v4H2z' },
  shrine: { d: 'M2.500 5h11M4 7.500h8M5 5v9M11 5v9', line: true },
  castle: { d: 'M3 14V5h2v2h2V5h2v2h2V5h2v9z' }, icecastle: { d: 'M3 14V5h2v2h2V5h2v2h2V5h2v9z' },
  pagoda: { d: 'M8 2l5 4H3zM8 6l6 4H2zM5 10h6v4H5z' },
  heart: { d: 'M8 2l5 4H3zM8 6l6 4H2zM5 10h6v4H5z' }, // (the heart of a blossom grove: its pagodas)
  ruin: { d: 'M3 14V8a5 5 0 0 1 10 0v6h-2.500V8a2.500 2.500 0 0 0-5 0v6z' },
  hut: { d: 'M2 8l6-5 6 5h-2v6H4V8z' }, beachhut: { d: 'M2 8l6-5 6 5h-2v6H4V8z' },
  windmill: { d: 'M8 8L3 3M8 8l5-5M8 8l-5 5M8 8l5 5', line: true },
  circle: { d: 'M8 3a5 5 0 1 0 0.010 0z', line: true }, observatory: { d: 'M2.500 14V9.600h11V14zM3 8.600a5 5 0 0 1 4-4.900V8.600zM9 3.700a5 5 0 0 1 4 4.900H9z' },
  palace: { d: 'M3 14V9h10v5zM5 9a3 3 0 0 1 6 0M8 3v3', line: true }, lavabridge: { d: 'M2 12q6-7 12 0M2 12h12', line: true },
  cairn: { d: 'M8 3l5 11H3z' }, tower: { d: 'M4 6l4-4 4 4M5 6v3h6V6M6 9l-1 5M10 9l1 5', line: true }, volcano: { d: 'M2 14l4-9h4l4 9z' },
  spring: { d: 'M8 2c3 4 4.500 6 4.500 8a4.500 4.500 0 0 1-9 0c0-2 1.500-4 4.500-8z' },
  grotto: { d: 'M8 2l5 6-5 6-5-6z' },
  ship: { d: 'M2 10h12l-2 4H4zM7.500 2v7h1V4l3.500 5H8.500' },
  camp: { d: 'M8 3l6 11H9l-1-4-1 4H2z' },
  waystone: { d: 'M5.500 14l1-11.500h3l1 11.500z' },
  drink: { d: 'M8 2c3 4 4.500 6 4.500 8a4.500 4.500 0 0 1-9 0c0-2 1.500-4 4.500-8z' }, lake: { d: 'M2 7q1.500-2 3 0t3 0 3 0 3 0M2 11q1.500-2 3 0t3 0 3 0 3 0', line: true },
  food: { d: 'M4.800 7.600a2.600 2.600 0 1 0 0.010 0zM11.200 7.600a2.600 2.600 0 1 0 0.010 0zM8 9.600a2.600 2.600 0 1 0 0.010 0zM7.700 7.200c-0.400-3 1.200-5 4.600-5.400 0 3-1.500 5-4.600 5.400z' }, // (berries, with a leaf)
  friend: { d: 'M8 2.500a2.500 2.500 0 1 0 0.010 0zM3.500 14c0-4 2-6 4.500-6s4.500 2 4.500 6z' }, machine: { d: 'M8 2.500a5.500 5.500 0 1 0 0.010 0zM8 6.200a1.800 1.800 0 1 0 0.010 0zM8 2.500v3.700M3.300 10.800l3.200-1.900M12.700 10.800l-3.200-1.900', line: true },
  yard: { d: 'M2.500 14l6-6M6.500 4.500l5 5 2-2-3.500-4.500-3-0.500z' }, rocket: { d: 'M8 1c2 2 3 4.500 3 7l1.500 3v2.500L10 12H6l-2.500 1.500V11L5 8c0-2.500 1-5 3-7z' },
  vein: { d: 'M4 6l2-3h4l2 3-4 7.500zM4 6h8' }, shelter: { d: 'M2 8l6-5 6 5h-2v6H4V8z' },
  spot: { d: 'M4.500 14V2.500M4.500 3h8l-2.200 2.800L12.500 8.600h-8', line: true },
};
