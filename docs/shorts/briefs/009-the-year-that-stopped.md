# 009. The year that stopped

- **Status:** review: remade on 2026-11-28 to [ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md) (41.5 s), at the owner's word ("remake all 13 this way"), waiting for the owner. The video: e:/Games/_assets/shorts/009-the-year-that-stopped/009-the-year-that-stopped.mp4. Not posted. (Before: the cut of 41.4 s, made to [ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md), replaced))
- **Idea:** C9 (new) in [IDEAS.md](../IDEAS.md)
- **Length:** 41.5 seconds (set by the voice)
- **Shows only what is live on the site?** yes, from the publish of 2026-11-28
- **Approved by the owner on:** 2026-11-28, by asking for it to be made ([ADR 0012](../adr/0012-asking-for-a-short-is-the-yes-to-film-it.md)); the script itself they have not read

## The story

The game had a turning year: every two real days a new season; leaves turned, snow came and went, lakes froze. In winter the cherry blossom valley was bare trees in snow (`932d97a`, held at winter). The owner: "winter cherry blossom trees are not looking good, that place is losing its purpose. Remove the season concept, season will be fixed for places" (`0d94bdd`). Now cold country is always winter, a blossom valley always in blossom, everywhere else summer.

## The opener

"I'm building a whole game with AI. I haven't written a single line of code." ([ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md))

## The hook

The valley bare under snow. "In winter, my cherry blossom valley was nothing but bare trees in the snow."

## The script

The shots are in `tools/shorts/shorts/009-the-year-that-stopped.mjs` (each one's version, place, hour and camera).

| # | Line (voice and caption) | Note | Filmed from |
|---|---|---|---|
| 1 | I'm building a whole game with AI. I haven't written a single line of code. | the opener | today |
| 2 | In winter, my cherry blossom valley was nothing but bare trees in the snow. |  | `932d97a` |
| 3 | The game had a whole year. Every two real days, a new season. |  | `932d97a` |
| 4 | Leaves turned, snow came and went, and the lakes froze over. A snowman stood by the home lake, but only in winter. |  | `932d97a` |
| 5 | But a blossom valley without blossom has lost its point. So I said: remove the seasons. Each place keeps its own. |  | `932d97a` |
| 6 | Now cold country is always winter, |  | today |
| 7 | the valley is always in blossom, |  | today |
| 8 | and everywhere else, it is summer. |  | today |
| 9 | Where you are decides the season. Not the date. |  | today |

Words: 118, with the end card.

## Claims check

| Line | Claim | Allowed? |
|---|---|---|
| 1 | The owner is building a whole game with AI and has written no code. | Yes ([CLAIMS.md](../CLAIMS.md)). Not "AI made everything". |
| 3 | Every two real days a new season. | Yes: `YEAR_DAYS` 8 in that version. |
| 4 | Leaves turned, snow, lakes froze. | Yes: in that version. |
| 5 | The owner said remove the seasons; each place keeps its own. | Yes: the owner's words. |
| 6 to 8 | Cold country always winter, the valley always in blossom, elsewhere summer. | Yes from the publish of 28 November (`0d94bdd`). |

## Sound

The game's day music, low under the voice (the night take for night shots is not separate).

## To post

- **Title:** The year that stopped
- **Description:** I'm building a whole game with AI: I describe it, Claude writes the code. The game had a turning year: every two real days a new season; leaves turned, snow came and went, lakes froze. Every old clip is the game as it really was. Made with AI (the voice is AI too). Play free in your browser: link in bio.
- **Tags:** #indiegame #gamedev #devlog #madewithai #cozygames #proceduralgeneration #indiedev
- **End card:** Stillwater Meadow · free in your browser

## Needed from the owner

To watch `e:\Games\_assets\shorts\009-the-year-that-stopped\009-the-year-that-stopped.mp4` and say yes, or what to change.

## Notes

- 2026-11-28: written and made in one sitting while the owner slept, at their word. The stills of every shot were looked at before filming (see below).
