# 005. The waterfall

- **Status:** review: remade on 2026-11-28 to [ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md) (42.2 s), at the owner's word ("remake all 13 this way"), waiting for the owner. The video: e:/Games/_assets/shorts/005-the-waterfall/005-the-waterfall.mp4. Not posted. (Before: the cut of 41.2 s, made to [ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md), replaced)
- **Idea:** A3 in [IDEAS.md](../IDEAS.md)
- **Length:** 42.2 seconds (set by the voice)
- **Shows only what is live on the site?** yes, from the publish of 2026-11-28
- **Approved by the owner on:** 2026-11-28, by asking for it to be made ([ADR 0012](../adr/0012-asking-for-a-short-is-the-yes-to-film-it.md)); the script itself they have not read

## The story

Rivers and waterfalls came in on 22 November (`0c6dc4e`, day ten): springs in the hills running down to the lakes, stepping down in falls drawn as a flat ribbon. On 27 November the owner: "rivers and waterfall literally need better visual"; redone with white water in ropes, mist, rocks and a pool (`df1e170`). The same evening the owner asked how a waterfall should look and for it to be built to that description: three falls into one pool, wet rock with moss (`2b16521`); and then for them to glow at night (`932d97a`).

## The opening and the ending

**Opens on its hook:** "Six days ago, my waterfalls were flat blue ribbons."

**"Built with AI":** on screen in the first seconds: "Stillwater Meadow · built with AI · 0 lines of code by me".

**Ends:** in a loop: "Six days, from a ribbon to this." plays over the start of the opening take, so the video runs on into itself. No end card.

## The script

The shots are in `tools/shorts/shorts/005-the-waterfall.mjs` (each one's version, place, hour and camera); every shot carries its day on screen ([ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md)). Written from the shot list by `tools/shorts/brief-sync.mjs`.

| # | Line (voice and caption) | On screen | Filmed from |
|---|---|---|---|
| 1 | Six days ago, my waterfalls were flat blue ribbons. |  | today (the loop's take) |
| 2 | Rivers came in on day ten. Springs in the hills, running down to the lakes, stepping down in falls as they went. |  | `0c6dc4e` |
| 3 | Each fall was a flat blue ribbon, with white stripes. |  | `0c6dc4e` |
| 4 | Five days later, I told the AI. | the owner's message: "rivers and waterfall literally need better visual" | `0c6dc4e` |
| 5 | So: white water in ropes, mist rising from the foot, rocks beside it, and a pool. |  | `fab26a5` |
| 6 | Then I asked how a waterfall should look, and to build exactly that. | the owner's message: "i wanted to ask how waterfall should look, then build according to that" | `2b16521` |
| 7 | Three falls off one cliff, a pool twenty two metres across, and wet rock with moss. | 3 falls · 1 pool, 22 m · wet rock, moss | `2b16521` |
| 8 | Two pagodas stand on the cliff above them. |  | `2b16521` |
| 9 | Then: they never freeze, because a waterfall shouldn't change with the season. And at night, they glow. |  | today |
| 10 | Six days, from a ribbon to this. |  | today (the loop's take) |

Words: 125.

**What the new lines and pictures rest on** (checked 2026-11-28):

- The owner's words: "rivers and waterfall literally need better visual" (27 November); "i wanted to ask how waterfall should look, then build according to that" (28 November).
- The redone falls are filmed in `fab26a5` and labelled with the day of `df1e170` (27 November), whose look they keep: see the shot list.
- A pool 22 m across, three falls, two pagodas at the lip: `heartLayout`, `heartRiver` in `src/core/shape.js`.
- They never freeze: `riverIce` is 0 for a heart's river.

## Claims check (made for the earlier script: its line numbers are those of that script)

| Line | Claim | Allowed? |
|---|---|---|
| 1 | The owner is building a whole game with AI and has written no code. | Yes ([CLAIMS.md](../CLAIMS.md)). Not "AI made everything". |
| 3 | Rivers came in on day ten. | Yes: 22 November, day ten counting 13 November as day one. |
| 4 | The owner said they literally needed a better look, five days later. | Yes: 27 November, the owner's words. |
| 5 | White water, mist, rocks and a pool. | Yes: `df1e170`. |
| 6 | Built to a description: three falls, one pool, wet mossy rock. | Yes: `2b16521`. |
| 7 | They glow at night. | Yes from the publish of 28 November. |
| 8 | Six days from a ribbon to this. | Yes: 22 to 28 November. |

## Sound

The game's day music, low under the voice (the night take for night shots is not separate).

## To post

- **Title:** The waterfall
- **Description:** I'm building a whole game with AI: I describe it, Claude writes the code. Rivers and waterfalls came in on 22 November (`0c6dc4e`, day ten): springs in the hills running down to the lakes, stepping down in falls drawn as a flat ribbon. Every old clip is the game as it really was. Made with AI (the voice is AI too). Play free in your browser: link in bio.
- **Tags:** #indiegame #gamedev #devlog #madewithai #cozygames #proceduralgeneration #indiedev
- **Post text to add:** Play it free in your browser, and read the code: link in the comments.

## Needed from the owner

To watch `e:\Games\_assets\shorts\005-the-waterfall\005-the-waterfall.mp4` and say yes, or what to change.

## Notes

- 2026-11-28: written and made in one sitting while the owner slept, at their word. The stills of every shot were looked at before filming (see below).
