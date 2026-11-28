# 006. The cherry blossom valley

- **Status:** review: remade on 2026-11-28 to [ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md) (43.4 s), at the owner's word ("remake all 13 this way"), waiting for the owner. The video: e:/Games/_assets/shorts/006-cherry-blossom-valley/006-cherry-blossom-valley.mp4. Not posted. (Before: the cut of 43 s, made to [ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md), replaced))
- **Idea:** A8 (new) in [IDEAS.md](../IDEAS.md)
- **Length:** 43.4 seconds (set by the voice)
- **Shows only what is live on the site?** yes, from the publish of 2026-11-28
- **Approved by the owner on:** 2026-11-28, by asking for it to be made ([ADR 0012](../adr/0012-asking-for-a-short-is-the-yes-to-film-it.md)); the script itself they have not read

## The story

The owner showed a picture of a cherry blossom valley and asked for it to be built (27 November). Its colours were counted against the grove in the game: the picture a third pink and almost no green; the grove two to six per cent pink and a third to two thirds green (docs/endless-world.md). Then step by step: the colour (`76a554d`), stone lanterns on the trails (`ad86a10`), the heart of the grove, a cliff with a fall and pagodas (`65c0529`, `d7cd2eb`), a way in that gives the view (`a93329c`), and the glow at night (`aa550e9`). Every step is filmed from its own version at the same spot. The owner's picture itself is not shown.

## The opener

"I'm building a whole game with AI. I haven't written a single line of code." ([ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md))

## The hook

The grove before any of it. "I showed the AI a picture of a cherry blossom valley, and said: build this."

## The script

The shots are in `tools/shorts/shorts/006-cherry-blossom-valley.mjs` (each one's version, place, hour and camera).

| # | Line (voice and caption) | Note | Filmed from |
|---|---|---|---|
| 1 | I'm building a whole game with AI. I haven't written a single line of code. | the opener | today |
| 2 | I showed the AI a picture of a cherry blossom valley, and said: build this. |  | `635977a` |
| 3 | It counted the colours first. The picture was a third pink, and almost no green. My grove was mostly green. |  | `635977a` |
| 4 | So, colour first. Pink blossom, petals lying on the ground, and a pink haze in the air. |  | `76a554d` |
| 5 | Then stone lanterns along the paths, lit at dusk. |  | `ad86a10` |
| 6 | Then the heart of it. The land raised into a cliff, a waterfall, and pagodas on top. |  | `d7cd2eb` |
| 7 | Then a way in, so that walking up, you get the view. |  | `a93329c` |
| 8 | And at night, the whole valley glows. |  | today |
| 9 | Every step is the game as it really was. |  | today |

Words: 127, with the end card.

## Claims check

| Line | Claim | Allowed? |
|---|---|---|
| 1 | The owner is building a whole game with AI and has written no code. | Yes ([CLAIMS.md](../CLAIMS.md)). Not "AI made everything". |
| 3 | The picture a third pink, almost no green; the grove mostly green. | Yes: 34% pink, 1% green; the grove 34 to 65% green (docs/endless-world.md). |
| 4 to 7 | The steps. | Yes: the commits named, as filmed. |
| 8 | The valley glows at night. | Yes from the publish of 28 November. |
| 9 | Every step is the game as it was. | Yes: each shot from its own commit. |

## Sound

The game's day music, low under the voice (the night take for night shots is not separate).

## To post

- **Title:** The cherry blossom valley
- **Description:** I'm building a whole game with AI: I describe it, Claude writes the code. The owner showed a picture of a cherry blossom valley and asked for it to be built (27 November). Every old clip is the game as it really was. Made with AI (the voice is AI too). Play free in your browser: link in bio.
- **Tags:** #indiegame #gamedev #devlog #madewithai #cozygames #proceduralgeneration #indiedev
- **End card:** Stillwater Meadow · free in your browser

## Needed from the owner

To watch `e:\Games\_assets\shorts\006-cherry-blossom-valley\006-cherry-blossom-valley.mp4` and say yes, or what to change.

## Notes

- 2026-11-28: written and made in one sitting while the owner slept, at their word. The stills of every shot were looked at before filming (see below).
