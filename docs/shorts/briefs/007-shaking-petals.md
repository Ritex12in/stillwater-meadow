# 007. The shaking petals

- **Status:** review: remade on 2026-11-28 to [ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md) (41.3 s), at the owner's word ("remake all 13 this way"), waiting for the owner. The video: e:/Games/_assets/shorts/007-shaking-petals/007-shaking-petals.mp4. Not posted. (Before: the cut of 42 s, made to [ADR 0013](../adr/0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md), replaced)
- **Idea:** C8 (new) in [IDEAS.md](../IDEAS.md)
- **Length:** 41.3 seconds (set by the voice)
- **Shows only what is live on the site?** yes, from the publish of 2026-11-28
- **Approved by the owner on:** 2026-11-28, by asking for it to be made ([ADR 0012](../adr/0012-asking-for-a-short-is-the-yes-to-film-it.md)); the script itself they have not read

## The story

When the blossom was made to glow at night (`aa550e9`), the owner: "petals on ground started shaking while moving camera". Each petal was worked out point by point and was smaller than a pixel a few metres off, so it flickered as the camera moved. The first fix softened them by the size of a pixel and gave way to an even pink further off (`20bc2b4`); the owner: they "only render by measuring centre as camera position. Why can't we just use petals as fake painted on ground like grass?" That was done (`fab26a5`): a picture of scattered petals, made in code, laid over the ground.

## The opening and the ending

**Opens on its hook:** "Watch the petals on the ground as the camera moves."

**"Built with AI":** on screen in the first seconds: "Stillwater Meadow · built with AI · 0 lines of code by me".

**Ends:** in a loop: "Now, watch them again." plays over the start of the opening take, so the video runs on into itself. No end card.

## The script

The shots are in `tools/shorts/shorts/007-shaking-petals.mjs` (each one's version, place, hour and camera); every shot carries its day on screen ([ADR 0014](../adr/0014-each-short-its-own-hook-a-loop-and-the-numbers-on-screen.md)). Written from the shot list by `tools/shorts/brief-sync.mjs`.

| # | Line (voice and caption) | On screen | Filmed from |
|---|---|---|---|
| 1 | Watch the petals on the ground as the camera moves. |  | today (the loop's take) |
| 2 | After I asked for the cherry trees to glow at night, the petals on the ground started to shake, whenever the camera moved. |  | `aa550e9` |
| 3 | Each petal was drawn on its own. Far away, smaller than a pixel, so they flickered. | < 1 pixel (one far petal) | `aa550e9` |
| 4 | The first fix hid the far ones. I told it what that looked like. | the owner's message: "petals are no longer spread on ground as before, and only renders by measering center as camera position" | `20bc2b4` |
| 5 | And then I asked a simple question. | the owner's message: "why can we just use petal as fake painted on ground like grass" | `20bc2b4` |
| 6 | So it did exactly that. One picture of scattered petals, made in code, painted over the ground. |  | `fab26a5` |
| 7 | No flicker now, not even up close, and they reach as far as you can see. |  | `fab26a5` |
| 8 | It is the same trick the game uses for its grass. |  | `fab26a5` |
| 9 | My idea. The AI wrote the code. |  | today |
| 10 | Now, watch them again. |  | today (the loop's take) |

Words: 125.

**What the new lines and pictures rest on** (checked 2026-11-28):

- Smaller than a pixel far away: the fix of `20bc2b4`.
- The owner's words, as typed (28 November).
- Painted like the grass: the grass on the ground is a picture laid over it ([CLAIMS.md](../CLAIMS.md)); the petals are a picture made in code (`petalTexture`).

## Claims check (made for the earlier script: its line numbers are those of that script)

| Line | Claim | Allowed? |
|---|---|---|
| 1 | The owner is building a whole game with AI and has written no code. | Yes ([CLAIMS.md](../CLAIMS.md)). Not "AI made everything". |
| 3 | Each petal smaller than a pixel flickered as the camera moved. | Yes: the account in `20bc2b4`. |
| 4 | The first fix hid the far ones; they showed only round the camera. | Yes: `20bc2b4`, the owner's words. |
| 5 | The owner asked to paint them like the grass. | Yes: the owner's words. |
| 6, 7 | A picture of petals made in code; no flicker; as far as you can see. | Yes: `fab26a5`. "No flicker" is from the code; the owner has not confirmed it in play. |
| 8 | The owner's idea, the AI's code. | Yes. |

## Sound

The game's day music, low under the voice (the night take for night shots is not separate).

## To post

- **Title:** The shaking petals
- **Description:** I'm building a whole game with AI: I describe it, Claude writes the code. When the blossom was made to glow at night (`aa550e9`), the owner: "petals on ground started shaking while moving camera". Every old clip is the game as it really was. Made with AI (the voice is AI too). Play free in your browser: link in bio.
- **Tags:** #indiegame #gamedev #devlog #madewithai #cozygames #proceduralgeneration #indiedev
- **Post text to add:** Play it free in your browser, and read the code: link in the comments.

## Needed from the owner

To watch `e:\Games\_assets\shorts\007-shaking-petals\007-shaking-petals.mp4` and say yes, or what to change.

## Notes

- 2026-11-28: written and made in one sitting while the owner slept, at their word. The stills of every shot were looked at before filming (see below).
