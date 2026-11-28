# 008. Into the hill

- **Status:** review: remade on 2026-11-28 to [ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md) (43.4 s), at the owner's word ("remake all 13 this way"), waiting for the owner. The video: e:/Games/_assets/shorts/008-into-the-hill/008-into-the-hill.mp4. Not posted. (Before: the cut of 42 s, made to [ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md), replaced)
- **Idea:** B6 (new) in [IDEAS.md](../IDEAS.md)
- **Length:** 43.4 seconds (set by the voice)
- **Shows only what is live on the site?** yes, from the publish of 2026-11-28
- **Approved by the owner on:** 2026-11-28, by asking for it to be made ([ADR 0012](../adr/0012-asking-for-a-short-is-the-yes-to-film-it.md)); the script itself they have not read

## The story

The owner: "while moving with speed of 10, player merge in ground and comes up when stopped" (28 November). The player's height followed the ground at a fixed rate and fell 0.8 m behind on a slope at that speed (`fab26a5`). The first fix made it follow as fast as he moved, and uphill was right (`4a5d09c`); downhill he floated 0.5 m above the slope. The second keeps him within 3 cm of any slope either way, easing only over a real step (`0e2f0c4`). A test now runs up and down the hill at speed 10.

## The opening and the ending

**Opens on its hook:** "This number is how far he is above the ground. It should stay close to zero."

**"Built with AI":** on screen in the first seconds: "Stillwater Meadow · built with AI · 0 lines of code by me".

**Ends:** in a loop: "So the number stays close to zero." plays over the start of the opening take, so the video runs on into itself. No end card.

## The script

The shots are in `tools/shorts/shorts/008-into-the-hill.mjs` (each one's version, place, hour and camera); every shot carries its day on screen ([ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md)). Written from the shot list by `tools/shorts/brief-sync.mjs`.

| # | Line (voice and caption) | On screen | Filmed from |
|---|---|---|---|
| 1 | This number is how far he is above the ground. It should stay close to zero. | his height above the ground, read live | today (the loop's take) |
| 2 | I typed a test command, speed ten, and ran him up a hill. | 27 m/s (speed 10); his height above the ground, read live | `fab26a5` |
| 3 | He sank into the slope, more than a metre and a half deep, and only came up when he stopped. | −1.64 m (under the grass, at the deepest); his height above the ground, read live | `fab26a5` |
| 4 | His height chased the ground at a fixed rate. At twenty seven metres a second, it fell behind. | his height above the ground, read live | `fab26a5` |
| 5 | So I told the AI exactly what I saw, in my own words. | the owner's message: "There is a bug, while moving with speed of 10, player merge in ground and comes up when stoped" | `fab26a5` |
| 6 | Its first fix kept him up on the way up. I asked it to check downhill too. There, he floated, just a little. | his height above the ground, read live | `4a5d09c` |
| 7 | The second fix holds him within three centimetres of any slope, up or down. | 1.64 m → 3 cm (off the ground, at most); his height above the ground, read live | `0e2f0c4` |
| 8 | And now a test runs up and down that hill at speed ten, so it cannot come back unseen. | 1 of 73 (automated tests); his height above the ground, read live | today |
| 9 | So the number stays close to zero. | his height above the ground, read live | today (the loop's take) |

Words: 143.

**What the new lines and pictures rest on** (checked 2026-11-28):

- The height above the ground is read while filming, from each version's own `groundAt`: it reaches 1.64 m under on this hill in `fab26a5`, 9 cm over in `4a5d09c`, and stays within 3 cm in `0e2f0c4` and today.
- 27 m/s at the `speed` command's 10: the commit `4a5d09c`.
- The owner's words, as typed (28 November).
- 73 automated tests, one of them this hill: `tests/bugs.spec.js`.

## Claims check (made for the earlier script: its line numbers are those of that script)

| Line | Claim | Allowed? |
|---|---|---|
| 1 | The owner is building a whole game with AI and has written no code. | Yes ([CLAIMS.md](../CLAIMS.md)). Not "AI made everything". |
| 3 | There are commands for testing; speed 10. | Yes: the `speed` command. |
| 4 | He sank as he climbed and came up when he stopped. | Yes: `fab26a5`, 0.8 m. |
| 5 | His height chased the ground at a fixed rate. | Yes: `damp(..., 14, dt)` in `fab26a5`. |
| 6 | The owner asked for a check downhill; there he floated. | Yes: the owner, "check downhill too" (28 November); `4a5d09c` floated up to 0.5 m (the test), about 8 cm on the filmed hill, too little to see: the line says how it was found, not that it shows. |
| 7 | Within 3 cm of any slope. | Yes: `0e2f0c4`. |
| 8 | A test runs that hill every time. | Yes: the speed test in `tests/bugs.spec.js` (it runs when the tests are run, not on every play). |

## Sound

The game's day music, low under the voice (the night take for night shots is not separate).

## To post

- **Title:** Into the hill
- **Description:** I'm building a whole game with AI: I describe it, Claude writes the code. The owner: "while moving with speed of 10, player merge in ground and comes up when stopped" (28 November). Every old clip is the game as it really was. Made with AI (the voice is AI too). Play free in your browser: link in bio.
- **Tags:** #indiegame #gamedev #devlog #madewithai #cozygames #proceduralgeneration #indiedev
- **Post text to add:** Play it free in your browser, and read the code: link in the comments.

## Needed from the owner

To watch `e:\Games\_assets\shorts\008-into-the-hill\008-into-the-hill.mp4` and say yes, or what to change.

## Notes

- 2026-11-28: written and made in one sitting while the owner slept, at their word. The stills of every shot were looked at before filming (see below).
