# 011. One number

- **Status:** review: remade on 2026-11-28 to [ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md) (42.7 s), at the owner's word ("remake all 13 this way"), waiting for the owner. The video: e:/Games/_assets/shorts/011-one-number/011-one-number.mp4. Not posted. (Before: the cut of 40.8 s, made to [ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md), replaced)
- **Idea:** D1 in [IDEAS.md](../IDEAS.md)
- **Length:** 42.7 seconds (set by the voice)
- **Shows only what is live on the site?** yes
- **Approved by the owner on:** 2026-11-28, by asking for it to be made ([ADR 0012](../adr/0012-asking-for-a-short-is-the-yes-to-film-it.md)); the script itself they have not read

## The story

On 21 November the owner asked for a world grown from a seed, with no edge (`1dbed87` on); any text became a seed (`ad37abc`). The same seed always grows the same land; a different word, a different world. The same flight over home is filmed in worlds grown from "1", "dragon", "moon", "pizza" and "stillwater".

## The opening and the ending

**Opens on its hook:** "Type any word, and you get a world nobody has ever seen."

**"Built with AI":** on screen in the first seconds: "Stillwater Meadow · built with AI · 0 lines of code by me".

**Ends:** on the public code, over the repository's pages on GitHub. No end card.

## The script

The shots are in `tools/shorts/shorts/011-one-number.mjs` (each one's version, place, hour and camera); every shot carries its day on screen ([ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md)). Written from the shot list by `tools/shorts/brief-sync.mjs`.

| # | Line (voice and caption) | On screen | Filmed from |
|---|---|---|---|
| 1 | Type any word, and you get a world nobody has ever seen. |  | today |
| 2 | This one is dragon. | dragon (the seed) | today |
| 3 | Every world in my game grows from one number, called a seed. Any word you type becomes that number. |  | today |
| 4 | Your world is saved by its word, so you can share it with a friend. |  | today |
| 5 | The same seed always grows the same land. The same hills, the same rivers, the same coasts. |  | today |
| 6 | A different word, a different world. This one is moon. | moon (the seed) | today |
| 7 | This one is pizza. | pizza (the seed) | today |
| 8 | Every world has its own lakes, rivers, continents and harbours, and its own places to find. |  | today |
| 9 | And no world has an edge. It keeps growing as you walk. |  | today |
| 10 | And the code that grows them is public. I didn't write a line of it. An AI did. | 1,759 lines (shape.js: the land from a seed) | GitHub: /blob/main/src/core/shape.js |

Words: 127.

**What the new lines and pictures rest on** (checked 2026-11-28):

- A world is saved by its word and can be shared: the seed is shown and kept (`src/systems/save.js`).
- 1,759 lines: `wc -l src/core/shape.js`; the AI wrote it: [CLAIMS.md](../CLAIMS.md).

## Claims check (made for the earlier script: its line numbers are those of that script)

| Line | Claim | Allowed? |
|---|---|---|
| 1 | The owner is building a whole game with AI and has written no code. | Yes ([CLAIMS.md](../CLAIMS.md)). Not "AI made everything". |
| 2 | Any word gives a world nobody has seen. | Yes: any text is a seed. "Nobody has ever seen" holds for a new word; loosely said. |
| 3 | One number, called a seed. | Yes. |
| 4 | The same seed, the same land. | Yes: the test "one seed, one world". |
| 7 | Each world has its own lakes, rivers, continents, harbours and places. | Yes: all from the seed. |
| 8 | No edge; it grows as you walk. | Yes. |
| 9 | Your name is a world. | Yes: any text. |

## Sound

The game's day music, low under the voice (the night take for night shots is not separate).

## To post

- **Title:** One number
- **Description:** I'm building a whole game with AI: I describe it, Claude writes the code. On 21 November the owner asked for a world grown from a seed, with no edge (`1dbed87` on); any text became a seed (`ad37abc`). Every old clip is the game as it really was. Made with AI (the voice is AI too). Play free in your browser: link in bio.
- **Tags:** #indiegame #gamedev #devlog #madewithai #cozygames #proceduralgeneration #indiedev
- **Post text to add:** Play it free in your browser, and read the code: link in the comments.

## Needed from the owner

To watch `e:\Games\_assets\shorts\011-one-number\011-one-number.mp4` and say yes, or what to change.

## Notes

- 2026-11-28: written and made in one sitting while the owner slept, at their word. The stills of every shot were looked at before filming (see below).
