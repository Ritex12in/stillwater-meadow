// Writes each brief's script from its shot list (docs/shorts/briefs/<id>-<name>.md), so the two cannot
// drift apart: the opening and the ending, every line with what is on screen and the version it is
// filmed from, the words, and where each new claim and on-screen value comes from (SOURCES, below,
// checked by hand on 2026-11-28 for the remake to docs/shorts/adr/0014).
//   node tools/shorts/brief-sync.mjs [id ...]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const DIR = new URL('./shorts/', import.meta.url), BRIEFS = new URL('../../docs/shorts/briefs/', import.meta.url);
const ids = process.argv.slice(2);

/** What each short's new lines and pictures rest on (the rest of its lines are as checked before). */
const SOURCES = {
  '001': ['The boy is code; the AI writes it: [CLAIMS.md](../CLAIMS.md).', 'Day two, sculpted in code: `c9b7c6f`, 14 November.', '"25 tries in one day": the versions of 22 November (as checked before).', '186 commits in 16 days, every one with Claude as co-author: `git rev-list --count main`, `git log` (28 November).', '845 lines: `wc -l src/characters/kid.js`; the boy, the girl and the skipper are in it (`KIDS`).'],
  '002': ['Two tries: the roll came in at `abed753` and through the floor; fixed at `f8d77d0`.', 'Soft under 2.2 m, heavy over, a roll over 6 m: `MOVES.HEAVY`, `MOVES.ROLL` in `src/characters/moves.js`.'],
  '003': ['No line of the code by the owner: [CLAIMS.md](../CLAIMS.md).', '19,838 lines of JavaScript in `src/`, all by the AI: [CLAIMS.md](../CLAIMS.md), counted 28 November.', 'The seeds shown are worlds of the game (any text is a seed).'],
  '004': ['The owner\'s words, as typed: "i want wide rivers and waterfalls" (28 November).', '2.4 to 5.8 m before (`fab26a5`); 2.4 to 20 m over 500 m after (`f508d5a`, `riverWidth`).', 'Steps of 3.2 m, up to about 10 m on a wide river (`FALL_W`).', 'Broad cascades 9 to 13 m across, with more mist: `f508d5a`.', 'Clear of every building: `riverBarred` keeps a river\'s whole breadth off buildings, shrines and home.'],
  '005': ['The owner\'s words: "rivers and waterfall literally need better visual" (27 November); "i wanted to ask how waterfall should look, then build according to that" (28 November).', 'The redone falls are filmed in `fab26a5` and labelled with the day of `df1e170` (27 November), whose look they keep: see the shot list.', 'A pool 22 m across, three falls, two pagodas at the lip: `heartLayout`, `heartRiver` in `src/core/shape.js`.', 'They never freeze: `riverIce` is 0 for a heart\'s river.'],
  '006': ['A third pink, mostly green: the colour count of 28 November (as checked before).', 'One pink, `#ff6ea0`, every tree, the great cherry\'s: `TREE_COLOURS.blossom` (`fab26a5`).'],
  '007': ['Smaller than a pixel far away: the fix of `20bc2b4`.', 'The owner\'s words, as typed (28 November).', 'Painted like the grass: the grass on the ground is a picture laid over it ([CLAIMS.md](../CLAIMS.md)); the petals are a picture made in code (`petalTexture`).'],
  '008': ['The height above the ground is read while filming, from each version\'s own `groundAt`: it reaches 1.64 m under on this hill in `fab26a5`, 9 cm over in `4a5d09c`, and stays within 3 cm in `0e2f0c4` and today.', '27 m/s at the `speed` command\'s 10: the commit `4a5d09c`.', 'The owner\'s words, as typed (28 November).', '73 automated tests, one of them this hill: `tests/bugs.spec.js`.'],
  '009': ['A year of 8 real days: `YEAR_DAYS` in `932d97a`.', 'The snowman by the home lake in winter: `src/features/icedance.js` in that version.', 'The owner\'s words, as typed (28 November).', 'Held at midsummer: `FIXED_PHASE = 0.5`; a held season is a look for testing, never saved (`src/features/seasons.js`).'],
  '010': ['The owner\'s words, as typed (27 November).', 'The landings: `MOVES.HEAVY`, `MOVES.ROLL`.', '329 lines: `wc -l src/characters/moves.js`; no animation files: [CLAIMS.md](../CLAIMS.md).'],
  '011': ['A world is saved by its word and can be shared: the seed is shown and kept (`src/systems/save.js`).', '1,759 lines: `wc -l src/core/shape.js`; the AI wrote it: [CLAIMS.md](../CLAIMS.md).'],
  '012': ['Worn by water, snow on the faces turned from the sun, the treeline: the nature rules in `src/core/shape.js` (docs/endless-world.md, "How nature shapes the land").'],
  '013': ['The report: 28 November, 00:34, winter, low graphics. The icicles: `d313a7d`, 00:42. The glow: `932d97a`, 00:53 (commit times).', 'The owner\'s words, as typed (28 November).'],
};

const describe = (p) => p.kind === 'value' ? `${p.value}${p.label ? ' (' + p.label + ')' : ''}` : p.kind === 'count' ? `counts ${p.start} → ${p.end}${p.unit || ''}${p.label ? ' (' + p.label + ')' : ''}` : p.kind === 'pair' ? `${p.before} → ${p.after}${p.label ? ' (' + p.label + ')' : ''}` : p.kind === 'chips' ? p.items.join(' · ') : p.kind === 'chat' ? `the owner's message: "${p.text}"` : '';
const from = (s) => s.web ? 'GitHub: ' + s.web.url.replace('https://github.com/Ritex12in/stillwater-meadow', '').replace(/^$/, 'the repository') : s.commit === 'main' ? 'today' : '`' + s.commit + '`';

for (const f of readdirSync(DIR).filter((f) => /^\d{3}-.*\.mjs$/.test(f))) {
  const id = f.slice(0, 3); if (ids.length && !ids.includes(id)) continue;
  const spec = (await import(new URL(f, DIR))).default, bf = readdirSync(BRIEFS).find((b) => b.startsWith(id + '-'));
  const take = spec.loop ? spec.lines[0].shots[0] : null;
  const rows = spec.lines.map((l, i) => {
    const shots = l.shots && l.shots.length ? l.shots : spec.loop && i === spec.lines.length - 1 ? [take] : [];
    const on = (l.show || []).map(describe).join('; ') + (shots.some((s) => s.live) ? (l.show && l.show.length ? '; ' : '') + 'his height above the ground, read live' : '');
    return `| ${i + 1} | ${l.text} | ${on} | ${[...new Set(shots.map(from))].join(', ')}${spec.loop && (i === 0 || i === spec.lines.length - 1) ? ' (the loop\'s take)' : ''} |`;
  });
  const words = spec.lines.map((l) => l.text.split(/\s+/).length).reduce((a, b) => a + b, 0);
  const opening = `**Opens on its hook:** "${spec.lines[0].text}"\n\n**"Built with AI":** ${spec.ai === 'say' ? 'said in the hook.' : 'on screen in the first seconds: "Stillwater Meadow · built with AI · 0 lines of code by me".'}\n\n**Ends:** ${spec.loop ? `in a loop: "${spec.lines[spec.lines.length - 1].text}" plays over the start of the opening take, so the video runs on into itself.` : 'on the public code, over the repository\'s pages on GitHub.'} No end card.`;
  const script = `The shots are in \`tools/shorts/shorts/${f}\` (each one's version, place, hour and camera); every shot carries its day on screen ([ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md)). Written from the shot list by \`tools/shorts/brief-sync.mjs\`.\n\n| # | Line (voice and caption) | On screen | Filmed from |\n|---|---|---|---|\n${rows.join('\n')}\n\nWords: ${words}.\n\n**What the new lines and pictures rest on** (checked 2026-11-28):\n\n${(SOURCES[id] || []).map((s) => '- ' + s).join('\n')}`;
  let md = readFileSync(new URL(bf, BRIEFS), 'utf8');
  const section = (name, body) => { const re = new RegExp(`## ${name}\\n[\\s\\S]*?(?=\\n## )`); if (re.test(md)) md = md.replace(re, `## ${name}\n\n${body}\n`); else md = md.replace(/\n## The script\n/, `\n## ${name}\n\n${body}\n\n## The script\n`); };
  md = md.replace(/\n## The opener\n[\s\S]*?(?=\n## )/, '').replace(/\n## The hook\n[\s\S]*?(?=\n## )/, '');
  section('The opening and the ending', opening);
  section('The script', script);
  md = md.replace(/## Claims check\n/, '## Claims check (made for the earlier script: its line numbers are those of that script)\n').replace(/## Claims check \(made for the earlier script: its line numbers are those of that script\) \(made for the earlier script: its line numbers are those of that script\)\n/, '## Claims check (made for the earlier script: its line numbers are those of that script)\n');
  md = md.replace(/- \*\*End card:\*\*.*\n/, '- **Post text to add:** Play it free in your browser, and read the code: link in the comments.\n');
  writeFileSync(new URL(bf, BRIEFS), md);
  console.log(`${bf}: ${spec.lines.length} lines, ${words} words`);
}
