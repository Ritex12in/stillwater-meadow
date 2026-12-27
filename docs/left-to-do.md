# Left to do

Written on the evening of 2026-12-27, when the owner stopped the work. **Nothing new is started until they say so.**

The game is "Around the World in 80 Days" now, and can be played from the first morning to the launch. Everything up to
commit eadd378 is on the branch `around-the-world`: 100 commits ahead of `main`, not pushed, so the live site still
shows the version of 2026-12-12. How it is built is told in [around-the-world.md](around-the-world.md).

Part A is what is left of this game; when the work goes on, A2 comes first, then A3, then the first five points of A4.
Part B was written before it, for the endless world, and is partly overtaken.

Two folders are named below that are only on the owner's computer: `batch2` is `e:/Games/_assets/work/batch2/`, and
`end2` is `e:/Games/_assets/previews/end2/`.

# Part A: Around the World in 80 Days

## A1. For the owner to decide

- **When it goes live.** Pushing `main` publishes it.
- **Their verdict on the whole game.** It has been there to play since 2026-12-26.
- **One play through all 80 days.** Nobody has done that in one go. Each test player had a stretch: days 1 to 6, 14 to
  23, 34 to 39, and several from day 67 on (the first of these lost; the last was stopped before the launch).
- **May the old tree models go?** 42 files, 7.4 MB, in `public/assets/nature` and `public/assets/meadow`. Nothing loads
  them since the trees are grown in code. Their names are in `batch2/later.md`.
- **Four questions** at the end of [around-the-world.md](around-the-world.md): the year, what comes after the asteroid
  has hit, where the rocket goes, the name.

## A2. Finished, but not in the project yet

Two patches, made against eadd378. In the project's folder: `git apply e:/Games/_assets/work/batch2/mends-5.patch`, and
the same with the other. For the first, run its two open tests and the older ones about finds, marks, goals, faints and
beds; for the second, compare pictures from before and after. Then commit.

| Patch | State |
|---|---|
| `mends-5.patch` | 9 of the 11 tests it brings or changes passed. In the other two ("what is written down of a find", "what lies at home is not to be fetched") only the test itself was wrong; they are corrected, and have not run again. None of the older tests it touches has run on it. |
| `far-rivers.patch` | Written, never run, never looked at. Pictures from before: `high-plain-was.jpg`, `high-coast-was.jpg` and `high-low-was.jpg` in `e:/Games/_assets/previews/whole/`; `batch2/high.mjs` takes them. |

What `mends-5.patch` does:

- After a faint you lie down where there is a way out, and your bicycle or buggy is not set down inside the observatory
  or its wall. Far out, where the plane is laid anew while you lie there, you, your bed and your machine still end up
  together.
- The game stood still for seconds when a far find came onto the map or the compass, and after loading. It no longer
  asks the land about such a find.
- The page of goals names what must be fetched even if some of it lies at home, and proposes no machine that cannot get
  there ("about Infinity days").
- After "Show me the way" the map stays open if you go on using it.
- A machine's lamps throw a wide, soft light on snow, where they had burnt a white hole into the picture.
- If two finds wait to be told of, both are.
- Three older tests took a page to stay open that closes since 99825fb.

What `far-rivers.patch` does: from the air, rivers and coasts went in steps as large as the squares of the far ground.
Now each corner of a square says how far off the water's edge is.

## A3. Tests that have not run

There are 276. The whole run on eadd378 was stopped after 144 of them: 142 passed, and two failed that were out of date
(they are among the three mended in A2). The names of the 132 others are in `batch2/not-run.txt`. One of these is the
touch test, left out on purpose: the owner has set the phone aside ("leave the phone for now", 2026-12-27).

With `npm run dev` running, in Git Bash, one at a time by any part of its name:
`MEADOW_RUNNER=1 MEADOW_WORKERS=1 node tests/run.mjs "boots without errors"`.

## A4. What the last test player stumbled over

They played eadd378 from day 67 and were stopped before the launch. The numbers are pictures in `end2`. None of this has
been looked into, except the steps of rivers and coasts (A2). The whole diary, with more small things:
`batch2/diary-end2.md`.

**The game says the wrong thing, or nothing.** The first five cost the player most.

1. While the splitters are at work on all the ice, the big card still sends you to the pole for more (128, 149, 370).
2. "A second splitter halves that" holds only if there is power for two. With one windmill the wait grew from 91 to 120
   hours; what was needed was a second windmill (107 to 118).
3. The same wait is 13 hours on one page, 2.5 on another and about 3 on a third (364, 366, 370).
4. The page of goals does not name the cabin, which could be begun at once. While it is being built the engine cannot be
   tried, and nothing says so beforehand (007, 015 to 020).
5. The dog: its mark stays over the empty spot where it was, up to "You have reached the white-and-ginger dog" (161 to
   171, 249). It takes only raw fish, and with cooked fish T does nothing and says nothing (167 to 171, 247). It ran on
   the spot between two furnaces for hours (265 to 275, 384).
6. "Z Pitch your camp here" laid them down to look at the stars; the same words a moment later pitched the tent (251 to
   258).
7. Eight steps from the tent: "Move your camp here (it stands 50 m away)", and 30 m on the compass (485 to 492).
8. Before you fly off for ice nothing says that your backpack is full (035); that the flask is empty is said after the
   take-off (045).
9. "You need a fire that burns", eight steps from a burning camp fire (361). It ought to say: go nearer.
10. "Gather seeds for the new land" does not say how many are enough (152, 370, 448).
11. "(1/8)" beside "New species!" counts fish, and is read as species (280, 299, 348).
12. "Another light climbs into the sky" came before the line about the first one (009, 013).
13. "You are not very thirsty yet" stands over the offer "F Drink from the flask" (447).
14. In the jet, Shift seems to burn far more fuel for 100 km/h more (423), and nothing tells when to begin to sink
    (457).
15. No message when the rocket is ready, only the line of the goal (433). No great moment for having gone round the
    world (474), and nowhere how far round you are (429, 438).
16. On the launch site's page "Take it down" stands beside the closing cross and does not say what (386, 391). N goes
    back a page there and does not close (392).
17. Nothing shows how well it blows where you are about to set a windmill (114).
18. The loaves that "lie beside you" are in the backpack (280, 361). How much iron a fallen stone gave is not said
    (098).
19. "Stand back", but nothing happens to whoever stands three metres from the burning engine (140 to 148).
20. Drinking is offered only at the very edge of the water (120, 278, 324), picking flowers only within a step (377).

**It looks broken.**

- The brown heads of reeds hang in the air without a stalk (218, 219, 228, 229, 482).
- Two straight brown strips on a snow mountain, like planks pasted on (050, 051).
- Leaf-shaped shadows on the snow with no plant over them (060 to 062).
- What is left of old snow has a hard, pixelled edge, like a grey puddle (239 to 241, 280).
- What stands between you and the camera falls apart into dots: trunks, a lamp post, a roof, a sail (140, 154, 409, 483,
  492).
- Your friend walks through trunks and the workbench, and beside the jet you both stood in one spot (095, 473, 494).
- The tent's log sticks through the workbench (258, 495), a chest in its corner (041); berry bushes grow through the jet
  (082).
- White writing on white: the compass, titles and numbers over snow, cloud, the rocket and the rock (137, 233, 419,
  442). The name of a mark covers letters of the compass (423, 442).
- A windmill may stand beside the launch pad: its sail sweeps past the rocket (137), and through the view from the jet
  (044).
- Small pale blue dots in the sky, somewhere else in every picture (010, 011, 029); two dark spots on the jet's back
  that come and go (426, 429); grey flat shapes between the trees from 420 m up (463).
- "The mist never lifts here", of two places without any mist from the air, one of them in a red desert (050, 436).
- "WINTER" stays on the screen over green land (087); an isle is announced when it lies behind you (451).
- The jetty holds you at its side over dry sand too (231). Between the machines of your own yard you get stuck (489 to
  492).
- The map draws coasts as stairs (079).

**Moments without a word.** Nobody says anything when the rock comes up over the lake (209, 222 to 229), when a white
streak crosses the whole sky (270 to 273), or on the way round the world until home comes in sight (426 to 446).

**What they loved, so that it stays:** the rock behind the trees over the lake (209), the first trial of the engine (140
to 148), the round of the world and "here it is still the same day" (469), the tent under the lit rocket (495).

## A5. Small faults known for longer

- **Trails:** in high mountains some stretches are steeper than you can walk (world 2: 2.8 of 69 km), and some run over
  ground as low as the sea, which counts as wet (worlds 4, 10, 15, 20 and 47: 34 to 155 m).
- **On the way:** bumping into a birch says nothing; a mark can lead up a rock wall; the last 900 m of a sail with an
  empty stomach have nothing to do; the way is told in eight directions only; the white stag finds fewer places on
  worlds 1 and 3.
- **Looks:** a far tree's picture is softer than the tree; a faint woven pattern in thin clouds from 900 m up; willows
  are dense; the furled sail and the fishing rod overlap a little; one dark spray hangs alone beside a Japanese maple;
  from 300 m a blossom grove's pink floor shows past its trees; where leaves and roofs open before the camera, the
  seaplane's tail tips and the rim of the furnace's chimney can hang alone.
- **Pages:** the page of keys has to be scrolled in a window 900 px high.

## A6. Never looked at, never timed

- **By eye or ear:** the rocket's roar since it was last changed; a kasbah in snow; flowers in other seasons and on
  other planets; snow on Medium and Ultra; the marks on the page of other worlds; the workbench with the rod; a dog on a
  scent.
- **By the clock, on Low:** the machines; pools, banks, reeds, crops, rubber trees, the capsule, beds, and the berry
  bushes of the tundra. On High a buggy ran at 19 pictures a second and a bicycle at 30 on the owner's computer (26
  December).
- **On paper** a slow player with a jet gets away in nine of ten worlds; in world 2 they come five days too late.

# Part B: from before 2026-12-25

Written on 2026-12-25, when the endless world was set aside for the new game. What had been built up to then is in the
branch `around-the-world` too. What is known to be overtaken is taken out or marked; the rest has not been gone through.

"The plan" below is [beauty-and-discovery.md](beauty-and-discovery.md): how each thing was built and what it costs.
Pictures are in `e:/Games/_assets/previews/`.

## B1. For the owner to decide

- **Her own body shape**, the last of the six character points: keep it or change it? Pictures: `character/her-shape.png`,
  `her-silhouettes.png` and `her-game.png`.
- **The world's new look.** It was built while the owner was away and still needs their eye. Pictures: `ultra/`.
- **Four questions** ("Open, for the owner" in the plan):
  1. What frame rate must Ultra hold? 60 is suggested.
  2. The snow looks different on every level now. Is it wanted so?
  3. Should lakes mirror their shores on Ultra?
  4. May Auto climb to Ultra on a strong machine?

## B2. Faults seen, not mended

- ~~Heather looks like purple stones close up.~~ Mended 2026-12-27: sprays of it painted in code (`world/heathsprays.js`), and the dry shrub likewise.
- ~~Some far blossom trees are cut off in a straight line; yellow blossom looks like brown sponge.~~ Both mended 2026-12-26, with the trees grown anew.
- Far trees (made anew 2026-12-27): the giants' pictures are coarse, 6 dots to a metre where others have 11 to 14, since a
  giant grows 1.7 times as large as its model. A fir seen from 45 to 60 degrees above wears its picture from 62.
- After you travel, the trees and plants near you vanish and grow back within about a second. This is older than the
  steps of 2026-12-25.
- Where a river meets a small lake, a pale flat sheet shows in the low ground beside it. Noted 2026-11-28; whether it is
  still there has not been checked.

## B3. Drafts, not in the game

They are only on the owner's computer, in `e:/Games/_assets/steps-2026-12-25/drafts/`. Each `e-*.mjs` holds the changes to one
source file; `node apply.mjs sea-of-cloud/e-main.mjs`, run in that folder, puts them in. All of them fitted the code of 2026-12-25.

| Draft | What it does | State |
|---|---|---|
| `sea-of-cloud/` | A sea of cloud in the valleys at dawn, seen from above. `cloudsea.js` replaces `src/world/cloudsea.js`, then apply `e-main.mjs`; `tests.txt` holds its test | built, never looked at |

## B4. Checks still to make

- **Not timed:** the breaking waves and the glowing sea, a frame with a whale up, the clouds round a volcano since they were
  made thinner, and loading.
- **High on a beach** takes 8 to 16% longer a frame since the beaches were dressed (S1). It has not been made lighter.
- **The strong laptop:** a `report` from it on Ultra (press `/`, type `report`) would show how much room is left there.

## B5. Planned, not built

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

## B6. Older plans, waiting

In [endless-world.md](endless-world.md), under the heading named.

- **The main story** of the endless world: the premise was chosen on 2026-11-30, nothing is built. The game tells of the
  asteroid now. "Plan: the main story", with its open questions.
- **Many players:** a paid server is allowed, the motive is a search, and people talk only when close, in a bubble over the
  head. Nothing is built. Same heading. (The owner, 2026-12-25: alone first, friends later.)
- **A world with places in it:** how big regions are, whether settlements have people, wide rivers, sailing a boat of your own (built since).
  "Decisions not yet answered by the owner".
- **A real phone** has never been tried. "Milestones", number 7. (Set aside by the owner on 2026-12-27: "leave the phone
  for now".)

The short videos have a plan of their own: [shorts/PLAN.md](shorts/PLAN.md).
