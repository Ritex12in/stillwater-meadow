# 0014. Each short its own hook and ending, a loop, and the numbers on screen

- **Status:** accepted
- **Date:** 2026-11-28
- **Who decided:** The owner's words, 2026-11-28 ("why is start and ending same in all shorts ...
  check these samples to learn"; then "remake all 13 this way"). The details are Claude's, from two
  sample reels the owner supplied (in `e:/Games/_assets/reel-sample/`); the owner may overturn them.
  Supersedes the order on screen in [0013](0013-ai-said-first-then-hook-then-story-40-to-60-seconds.md)
  (its length, 40 to 60 seconds, stands) and the caption style in
  [0004](0004-voice-and-captions-both.md).

## Context

All thirteen shorts made on 2026-11-28 opened on the same spoken line and closed on the same card.
The owner asked why, and suggested sometimes talking about the code being public on GitHub, showing
its numbers and its pages. The two samples the owner pointed to:

- open on a hook in the first two seconds: a question with guesses on screen ("2 GB? 20 GB?
  200 GB?") or a bold claim ("this pixel art game is 3D. Actually 3D.");
- put the numbers on screen as pictures: a value with its unit, a counter falling to zero, a graph,
  a zoomed inset, a grid;
- end by **looping**: the last line ("it was 3D?") plays over the opening picture, so the video runs
  on into itself; no logo card;
- caption in bold sans-serif, one to three words at a time, the key word coloured;
- change something on screen every second or two, even when the shot holds;
- put the call to action ("comment for the link") in the post's text, not the voice.

## Decision

1. **Each short opens on its own hook**: a question or a bold claim, in its first two seconds, over
   its strongest picture. There is no fixed opener.
2. **"Built with AI" is still in every short**, in one of two ways: said, where it is part of that
   story; or, where it is not, as a line on screen during the first seconds: "Stillwater Meadow ·
   built with AI · 0 lines of code by me". That line is also where the game's name appears, now that
   the end card is gone.
3. **Each short ends its own way**, and most **loop**: the last line leads back into the first, over
   one continuous take whose end is placed at the start of the video and the rest at the end, so the
   cut back to the start is seamless. No end card, no fade to black. Some end on the code instead:
   "it is all public on GitHub", over the repository's own pages.
4. **The numbers are on screen**, as pictures drawn over the game: values with their units, counters,
   before-and-after pairs, the owner's own words as a message to the AI. Only **measured values** and
   the **owner's real words**: no made-up viewers' comments, no invented counters. A value read live
   from the game (a height above the ground, say) is drawn from the game itself while filming.
5. **Every shot carries its day**: a small label, "DAY 1 · 13 NOV" for a past version, "TODAY" for
   the current one, from the date of the version filmed, or set in the shot list where a shot is
   filmed in a stand-in version.
6. **Captions** are bold sans-serif, one to three words, the key words coloured (named in the shot
   list: a number is spoken in words, and its digits go into an on-screen picture).
7. **The call to action** ("play it free, the code is public: link in the comments") goes in the
   brief's suggested post text, never the voice. Nothing is posted ([0012](0012-asking-for-a-short-is-the-yes-to-film-it.md)).

## How it is made

The captions, labels and pictures are drawn as one transparent layer over the finished picture
(tools/shorts/make.mjs), so restyling them never means filming again. The GitHub pages are taken as
full-page pictures and panned over in the edit; each is looked at before use (the commit list of
about 22 November names imported character packs, which [0011](0011-only-the-games-own-characters-are-in-the-story.md)
keeps out of the story). The numbers said or shown about the repository are counted on `main` on the
day and written in [CLAIMS.md](../CLAIMS.md) with that date.

## What follows

- All thirteen shorts are rewritten and made again to this.
- A fourteenth, about the repository itself, may follow as an extra.
