# 012. The mountains

- **Status:** review: remade on 2026-11-28 to [ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md) (40.9 s), at the owner's word ("remake all 13 this way"), waiting for the owner. The video: e:/Games/_assets/shorts/012-the-mountains/012-the-mountains.mp4. Not posted. (Before: the cut of 41.3 s, made to [ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md), replaced)
- **Idea:** A4 in [IDEAS.md](../IDEAS.md)
- **Length:** 40.9 seconds (set by the voice)
- **Shows only what is live on the site?** yes
- **Approved by the owner on:** 2026-11-28, by asking for it to be made ([ADR 0012](../adr/0012-asking-for-a-short-is-the-yes-to-film-it.md)); the script itself they have not read

## The story

On day one the mountains were a ridge painted round the one valley (`620f25a`). That evening they were reworked: pointed peaks, snow, a forest in front, still scenery (`df8bfa5`). On 21 November the land lost its edge and the mountains became real ground (`1dbed87`); then they were worn as by water, given a treeline and snow on the faces turned from the sun (`492e523` to `d32cc93`). Now you can climb them and glide off.

## The opening and the ending

**Opens on its hook:** "These mountains used to be a painting. Now you can stand on them."

**"Built with AI":** on screen in the first seconds: "Stillwater Meadow · built with AI · 0 lines of code by me".

**Ends:** in a loop: "From a painting, to somewhere you can stand." plays over the start of the opening take, so the video runs on into itself. No end card.

## The script

The shots are in `tools/shorts/shorts/012-the-mountains.mjs` (each one's version, place, hour and camera); every shot carries its day on screen ([ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md)). Written from the shot list by `tools/shorts/brief-sync.mjs`.

| # | Line (voice and caption) | On screen | Filmed from |
|---|---|---|---|
| 1 | These mountains used to be a painting. Now you can stand on them. |  | today (the loop's take) |
| 2 | On day one, they were a ridge drawn round a single valley. You could never walk to them. |  | `620f25a` |
| 3 | However far you walked, they stayed exactly where they were, painted on the sky. |  | `620f25a` |
| 4 | That evening they got pointed peaks, snow, and a forest in front. Still out of reach. |  | `df8bfa5` |
| 5 | A week later the land lost its edge, and the mountains became real ground you could walk up. |  | `1dbed87` |
| 6 | Then they were worn by water, with snow on the faces turned away from the sun. |  | today |
| 7 | Up high, the trees thin out and stop, and only snow and rock are left. |  | today |
| 8 | They grow from the same one number as everything else. Climb all the way up, and glide off the top. |  | today |
| 9 | From a painting, to somewhere you can stand. |  | today (the loop's take) |

Words: 138.

**What the new lines and pictures rest on** (checked 2026-11-28):

- Worn by water, snow on the faces turned from the sun, the treeline: the nature rules in `src/core/shape.js` (docs/endless-world.md, "How nature shapes the land").

## Claims check (made for the earlier script: its line numbers are those of that script)

| Line | Claim | Allowed? |
|---|---|---|
| 1 | The owner is building a whole game with AI and has written no code. | Yes ([CLAIMS.md](../CLAIMS.md)). Not "AI made everything". |
| 3 | A ridge drawn round one valley. | Yes: `620f25a`. |
| 4 | That evening: peaks, snow, a forest; still out of reach. | Yes: `df8bfa5`, 13 November. |
| 5 | A week later, real ground. | Yes: `1dbed87`, 21 November (eight days). |
| 6 | Worn by water, a treeline, snow on the faces turned from the sun. | Yes: `492e523` to `d32cc93`. |
| 7 | You can climb them and glide off. | Yes, where the face is steep and walkable; the glider once found. |

## Sound

The game's day music, low under the voice (the night take for night shots is not separate).

## To post

- **Title:** The mountains
- **Description:** I'm building a whole game with AI: I describe it, Claude writes the code. On day one the mountains were a ridge painted round the one valley (`620f25a`). Every old clip is the game as it really was. Made with AI (the voice is AI too). Play free in your browser: link in bio.
- **Tags:** #indiegame #gamedev #devlog #madewithai #cozygames #proceduralgeneration #indiedev
- **Post text to add:** Play it free in your browser, and read the code: link in the comments.

## Needed from the owner

To watch `e:\Games\_assets\shorts\012-the-mountains\012-the-mountains.mp4` and say yes, or what to change.

## Notes

- 2026-11-28: written and made in one sitting while the owner slept, at their word. The stills of every shot were looked at before filming (see below).
