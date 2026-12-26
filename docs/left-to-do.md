# Left to do

Written 2026-12-25, when the owner set this work aside for other plans. Everything built up to then is committed on the
branch `next`. It is not pushed and not merged into `main`, so the live site still shows the version of 2026-12-12.

"The plan" below is [beauty-and-discovery.md](beauty-and-discovery.md): how each thing was built and what it costs.
Pictures are in `e:/Games/_assets/previews/`.

## 1. For the owner to decide

- **Her own body shape**, the last of the six character points: keep it or change it? Pictures: `character/her-shape.png`,
  `her-silhouettes.png` and `her-game.png`.
- **The world's new look.** It was built while the owner was away and still needs their eye. Pictures: `ultra/`.
- **Four questions** ("Open, for the owner" in the plan):
  1. What frame rate must Ultra hold? 60 is suggested.
  2. The snow looks different on every level now. Is it wanted so?
  3. Should lakes mirror their shores on Ultra?
  4. May Auto climb to Ultra on a strong machine?
- **When all this goes live.**

## 2. Faults seen, not mended

- Heather looks like purple stones close up. There is a draft (section 3).
- ~~Some far blossom trees are cut off in a straight line; yellow blossom looks like brown sponge.~~ Both mended 2026-12-26, with the trees grown anew.
- Far trees (made anew 2026-12-27): the giants' pictures are coarse, 6 dots to a metre where others have 11 to 14, since a
  giant grows 1.7 times as large as its model. A fir seen from 45 to 60 degrees above wears its picture from 62.
- After you travel, the trees and plants near you vanish and grow back within about a second. This is older than the
  steps of 2026-12-25.
- Where a river meets a small lake, a pale flat sheet shows in the low ground beside it. Noted 2026-11-28; whether it is
  still there has not been checked.

## 3. Drafts, not in the game

They are only on the owner's computer, in `e:/Games/_assets/steps-2026-12-25/drafts/`. Each `e-*.mjs` holds the changes to one
source file; `node apply.mjs plants/e-plants.mjs`, run in that folder, puts them in. All of them fit the code as it is here.

| Draft | What it does | State |
|---|---|---|
| `sea-of-cloud/` | A sea of cloud in the valleys at dawn, seen from above. `cloudsea.js` replaces `src/world/cloudsea.js`, then apply `e-main.mjs`; `tests.txt` holds its test | built, never looked at |
| `plants/e-plants.mjs` | Heather as sprigs, berry bushes in leaf, dry shrubs with shoots | never tried |

## 4. Checks still to make

- **Older tests.** Of the 113 tests, 13 were run on the final state, and all 13 pass. These 15 cover what the last steps
  touched and were not run again, so they come first. With `npm run dev` running, in Git Bash, one at a time by any part of
  its name: `MEADOW_RUNNER=1 MEADOW_WORKERS=1 node tests/run.mjs "seasons by place"`.
  - Seasons and weather: `seasons by place`, `the year does not turn`, `weather moves over the land`, `U3.` (cloud shade)
  - Plants and country: `biomes:`, `nature:`, `the wilds are furnished`, `flowers to pick grow`, `flowers give seeds`,
    `without the nature models`
  - Water, ground and moves: `U7.`, `M3.`, `1. the rest of the moods` (footprints), `climbing`, `at the speed command`
- **Not timed:** the breaking waves and the glowing sea, a frame with a whale up, the clouds round a volcano since they were
  made thinner, and loading.
- **High on a beach** takes 8 to 16% longer a frame since the beaches were dressed (S1). It has not been made lighter.
- **The strong laptop:** a `report` from it on Ultra (press `/`, type `report`) would show how much room is left there.

## 5. Planned, not built

From the plan; the step is in brackets.

- **Woods:** dark pines against pale birch (F3); perhaps more of the bonsai-shaped trees (F3b); a hidden glade round one
  giant tree (5).
- **Woods, next:** each kind its own span of sizes and years (birches short-lived and slim, oaks broad and old: now all kinds share one table, `LAYER` in world/stands.js); fallen trunks and
  ferns that follow the gaps in old wood.
- **Water:** rivers sized by all the land that drains into them (6); the upland lakes' streams joining the rivers, fishing
  and swimming in those lakes, and finding them as places (9).
- **The snow castle's frozen waterfall**, and cliffs with falls elsewhere: the land has to be shaped for them (8).
- **Animals:** deer that drink, graze and sleep by the hour, where they now disappear at night (7); a great koi in one lake.
- **Ideas not begun:** sun pillars over the snow and heat shimmer in the desert; a bench on a crest that names the places in
  view; natural wonders such as rock arches and ruins under a lake; a pagoda's bell heard from afar; constellations to
  learn; game paths, and shingle at river bends. (Woods that step down at their edges are built, 2026-12-26: `world/stands.js`.)

## 6. Older plans, waiting

In [endless-world.md](endless-world.md), under the heading named.

- **The main story:** the premise was chosen on 2026-11-30, nothing is built. "Plan: the main story", with its open questions.
- **Many players:** a paid server is allowed, the motive is a search, and people talk only when close, in a bubble over the
  head. Nothing is built. Same heading.
- **A world with places in it:** how big regions are, whether settlements have people, wide rivers, sailing a boat of your own.
  "Decisions not yet answered by the owner".
- **A real phone** has never been tried. "Milestones", number 7.

The short videos have a plan of their own: [shorts/PLAN.md](shorts/PLAN.md).
