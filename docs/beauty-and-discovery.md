# Plan: a world worth discovering (moods, logic, beauty, discovery)

Planned 2026-12-06, nothing built. A living plan: new ideas are brainstormed with the owner and added ("keep adding in
plan, we will brainstorm new ideas and add in plan"); ideas not yet placed in the steps are under "Ideas" at the end. From the owner: "every scene, every movement, everywhere seems so beautiful and
calm ... currently every place looks the same. It should give the vibe of discovering a new place."

Sources:
- The research report: `e:\Games\_assets\research\reports\World logic beauty and discovery.md` (its notes are in
  `e:\Games\_assets\research\research_notes\World logic beauty and discovery\`).
- The mood pictures: `e:\Games\_assets\previews\moods\moods-sheet.png`, made by `tools/mood-view.mjs`. They are a rough
  preview: sky, haze and light colours, a CSS colour filter, motes and mist sprites, laid over the game in the page.
- The owner's generated pictures (2026-12-06, ChatGPT repaints of game screenshots), in the owner's Downloads:
  "Chibi Explorer's Enchanted Valley", "Storybook Meadow Adventure", "Enchanted Crystal Meadow Circle", "Chibi Explorer's
  Winter Bridge Journey", "Snowy Trail to the Mountain Lookout". The look to aim at; see "What the owner's pictures have".

## Why every place looks the same

- **One air everywhere.** Only the blossom groves have their own sky, haze and light (`airOfPlace` in main.js). Every
  other region fades into the same warm beige haze, so far mountains look alike in the meadow, the heath and the snow.
  The pictures show this is the biggest single cause: clearing the meadow's haze to blue made its mountains stand out.
- **Many kinds, each a little different.** 15 kinds of country and about a dozen kinds of building, but castles,
  windmills, cairns and springs have 2 forms each. Good practice: a few big choices per region, picked together.
- **Nothing pulls you forward.** Few things are seen from far off to walk toward; nothing rises into view over a ridge.
- **Arriving is not felt.** The light, the sound and the name do not change as you cross into a new region.
- **The land has no causes underneath.** Rain, lakes, mountains and woods are plain noise: deserts ignore the sea and
  the wind, every lake sits at level 0 with no outlet, a river's width ignores what drains into it, and nothing stands
  in relation to anything else (no castle overlooks a lake).

## Rules for this plan

- Nothing cycles. Each place keeps its season and its mood for good; events are keyed to the clock and the seed.
- Day and night follow the real clock, except in rare places that hold the sun low (owner, 2026-12-06).
- No one is playing yet (owner: "think like no one playing"): changes that move places, rivers or biomes are made
  freely; raise WORLD_GEN (systems/save.js) and do not keep old rules for old saves.
- New visuals are made in code; the downloaded art stays.
- Fences, lanterns, signposts and such may stand along paths and trails in the wild (the owner lifted the 2026-11-22
  rule for them, 2026-12-06: "yes"). Away from paths the wild stays wild.
- Each step has its full form for good machines and a cheaper Low form; anything that touches the GPU is measured on
  the owner's Iris Xe, A/B in one page.
- The game stays playable and the affected tests pass after every step.

## State (kept current in every step's commit)

The owner, 2026-12-06: "time to build, keep building until you finish all, no need to ask me anything, write tests but
don't run, we will run all test once everything is build from plan. Plan all assets, a detailed one and low version
also. Take idea from photos". Built on branch `moods`, in this order (non-generation steps first, then one generation
change, then the hearts, then upland lakes). Tests are written as each step lands and run all together at the end.

| Step | State |
|---|---|
| Preparation (asset plan, moods for every country, short turf, high desert) | done |
| A. Middle layer of plants | done: world/undergrowth.js (heather, berry bush and its snowy form, dry shrub, straw in snow, reeds; full and Low shapes, half as many on Low), wilds.js growMiddle (at the feet of boulders, along trails, by streams and lakes, drifts in the open, ferns under every tree in lush country), moss on boulder tops (none in dry or snowy country), flower heads 1.3 to 1.4 times bigger |
| Along paths: fences, lanterns | done: world/pathside.js (split-rail fences beside stretches of trail in the open countries, a block of 28 m at a time, snow caps where snow lies, only on gentle ground; lantern posts at each footbridge end and where a trail comes in to a place, lit at dusk; boxes on Low; nothing beyond 130 m) |
| D. Camera | done: systems/camera.js (8.4 m at 0.36, was 6.2 m at 0.32; drawn out to 22 m; field of view 58, was 55; looks over the head by 11% of the distance so the child sits low in the frame; at rest after 25 s still and untouched it draws back a third, lowers toward the horizon and drifts round, until you move or touch it) |
| E / 7. Life in every region | done: world/critters.js (rabbits in the open countries, white hares in the snow and the north; songbirds of four colours perching on the fence posts and the ground, flitting off as you come; lizards on the warm ground of the desert and the ember country; how many by the country and the graphics level, full and Low shapes); butterflies of the country (kinds and numbers by the moods; none in the desert, ember country or snow). The deer herd already roams all but the desert, ember country, swamp and snow, left so |
| 1. Moods (rest: mist banks, motes, grade, rare moods) | done: a colour grade by country (post.js, saturation, contrast, lift, gain; High and up), motes by country (seeds, dust, glitter, spores, embers; fewer on Low), mist banks in the hollows of the heath and the swamp, thickest at dawn and dusk (world/mist.js, High and up), footprints in the snow fading over 40 s (world/footprints.js). Snow on the trees was already drawn. The rare moods (the golden valley) moved to the generation block, with the rarity flags |
| 2. Sound | done: systems/audio.js (beds by country: the desert's whistling wind, surf on the coast and the cliffs, insect hum in lush country and the swamp, the ember country's rumble, the heath's open wind, the north's hollow wind; voices by country: frogs in the swamp, crackle in the ember country, chimes in the enchanted wood, frost tinkling in the snow; birdsong by country; all faded in by the moods) |
| 3. One wind | done: one way for the wind (materials.js WIND_DIR, the way the grass already bent and the pollen drifted): the flower field now takes the same rolling gusts as the grass, the blossom petals and the mist drift with it; gusts from Medium up, a plain sway on Low (gustU). The crowns already swayed with the shared wind |
| 4. Haze that is light | done: the haze already glowed toward the sun (core/atmosphere.js); now haze pools in the low ground too (Quílez's height fog in the fog shader, its base 8 m below where you stand, thickest on the heath, over the swamp and by the sea, in the low sun and in fog), Medium and up; on Low the plain sun-tinted haze |
| C. Ultra tier | done: a new option, soft shade and day glow (Ultra only): ambient occlusion from the multisampled target's depth texture alone (post.js; normals from the depth's slopes, 12 samples, fading by 150 m), so grass and leaves placed in their shaders take part; and a gentle bloom by day. Ultra already had the 4096 shadows, full resolution, fine clouds and far view; the denser life comes from the existing top tier (more butterflies, critters, deer) |
| 6 + B + 5's rarity. The land given causes, landmarks along paths (one WORLD_GEN raise) | done (WORLD_GEN 6): the ranges' rain shadow (shape.js rainShadow: the west wind drops its rain on the windward slopes, the lee 0.5 to 1.5 km downwind of a range drier, -0.1 .. +0.05 in rain, nothing changed round home); rivers as wide as the rain of the land they rise in (riverFlow 0.7 to 1.3; simpler than the planned drainage pass per continent, which is left undone); the rare valleys (shape.js rareAt, one square of 1.6 km in six on land, none within 1 km of home: golden, the sun held low in the west by day, time.js; misty, mist in every dip and thick haze at any hour; autumn, the broadleaf trees and the ground turned for good); lookout towers on the overlooks (a new site kind with trails to it, buildings.js lookoutTower: timber legs braced crosswise, railed platform, peaked roof with snow in the cold, a lantern lit at dusk, ladder, flag, bench; Low: one tier of braces, no slats or flag, fewer rungs). Flowers by country were already given by the dry weights and step A's plants |
| 5. Arriving and finding (the rest) | done: features/discovery.js: the name of the country (or the rare valley) shown large as you come into it and have stayed 3 s (not the one you wake in, nor the same one again within 90 s); the rare valleys found as places, each with its own name (shape.js); rarity for every kind of place (common, uncommon, rare: said when found, shown in the journal; how often each is met comes from its square's size and chance, so no new budget was needed); the album, a page for each kind of place with the latest photo of it, the kinds not yet photographed as empty frames (the old postcards folded in); "heard of" in the journal: up to three uncommon or rare places and rare valleys not yet found (a direction and how far, never the name) and two fish not yet caught; small finds (feathers, shells, old coins, crystals, flint, fossils, pine cones, obsidian, by the country) only in hollows and just over crests, picked up by walking over them, kept in the journal; full form the thing and a glint out to 70 m, Low the thing alone to 40 m. The glade round one giant tree was not built |
| 8. Hearts | done (made for each site as the ruins are; rebuilt 2026-12-06 in world/castles.js, docs/castles.md): the desert's, a kasbah over an oasis (site kind palace: battered earthen walls, four tapering towers with stepped merlons, an open arcade, a clear pool ringed with stones and palms, goat-hair tents; Low: lighter; a far form of plain shapes, seen beyond 150 m); the volcanic country's, a stone bridge over a river of fire (a new site kind, lavabridge, in the ember country round a volcano below its cone: a channel of glowing lava between black rocks, an arched bridge with parapets and lanterns, ruined arches, burnt trees with glowing tips, steam; Low: fewer rocks, one arch; no far form: the whole bridge is drawn out to its 900 m reach (one at a time), low in its channel; the bridge is for looking at, the lava not to be crossed); the meadow's, the castle (whole, roofed, stone by stone near) with two stone tower mills turning and a ruined arch on the gentle slopes round it, off the trails (Low: one windmill); the snow's, the ice castle with three snowy cottages with lit windows below it (Low: two). Not built: the frozen fall and the cliffs and falls of the bigger plan (docs/endless-world.md), which need the land shaped for them |
| 9. Upland lakes | done, in a commit of its own so it can be taken back alone: tarns (core/shape.js tarnsNear, world/tarns.js): a hollow in the high ground (above 22 m, 2 m or more below everything 30 m round it, half the 420 m squares looked at) filled to just below the lowest pass in its rim, no more than 5 m deep, its water the ground below that level reached from its floor (a hollow that leaks has none); each at its own level, drawn apart from the lowland lakes with their own water shader, frozen in snow country; a narrow outlet stream from the pass down the steepest way; trees, rocks and plants keep out of the water (clearingAt), and you walk round it. Full: six out to 500 m with streams; Low: three out to 300 m, no streams. Not done: the outlets joining the river network, fishing and swimming in tarns, tarns among the places to find; the level-0 lakes are as they were |

## Assets (each with its full form and its Low form)

All made in code (the downloaded art stays as it is). Triangle counts are per copy, rough. "Far" is what stands beyond
the near reach. The pictures each asset follows are in `e:\Games\_assets\reference\chatgpt-2026-12-06\`.

| Asset | Where | Full | Low | Far | From the pictures |
|---|---|---|---|---|---|
| Round bush, in flower or not (kit leaves, today's) | meadow, plains, lush, wood edges, round rocks, along paths | today's kit bush, more of them, ringing rocks and paths | same model, half as many, nearer | none | every meadow picture: bushes at every edge |
| Fern (kit, today's) | lush woods, shade under any tree, by streams, swamp edges | more, in clumps of 3 to 5 | half, singles | none | storybook meadow, valley |
| Heather clump | heath | low mound of 7 to 9 lobes, purple-pink tips, ~180 tris | 3 lobes, ~50 | none | (heath: the moorland look) |
| Berry bush | cold country, taiga, snow edges; snow on top in winter places | dark rounded shrub, 12 to 20 red berries, ~260 tris | shrub, 6 berries, ~70 | none | winter bridge, snowy lookout: red berries in the snow |
| Dry shrub | desert, tundra, dry heath | twiggy ball of 10 to 14 bent strands, grey-green, ~160 tris | 6 strands, ~60 | none | (desert) |
| Dry grass tuft in snow | snow, tundra | 6 to 9 straw blades standing out of the snow, ~60 tris | 4 blades, ~24 | none | snowy lookout, winter bridge |
| Reed clump | swamp, stream banks | 10 to 14 reeds, 3 with heads, ~150 tris | 6 reeds, ~50 | none | (swamp) |
| Big flower clumps | meadow, plains, lush, grove | today's plant field, heads 1.3 to 1.6 times bigger, thicker drifts | fewer, nearer | ground drift colours (today's) | storybook meadow, valley: big readable heads |
| Mossy boulder top | damp country, every boulder | moss on the upward faces of boulders (colour, no new triangles) | same | same | storybook meadow |
| Rail fence | along stretches of trail in meadow, plains, heath, cold country; by bridges | split posts and 2 rails, bevelled, ~70 tris a 3 m length, snow capped where snow lies | posts and rails as boxes, ~24 | none beyond 120 m | valley, storybook, winter bridge, lookout |
| Lantern post | at footbridges and crossings, forks of trails | wooden post, arm, hanging lantern that glows at dusk, ~150 tris | post and a glowing box, ~40 | glow sprite at night | valley, winter bridge, lookout |
| Footprints in snow | behind you in snow | soft prints that fade after 40 s | same, fewer | none | winter bridge, lookout |
| Snow on the trees | trees in snow country | white on the upward faces of crowns (shader) | same | far forest too | winter bridge, lookout |
| Rabbit | meadow, plains, heath (brown), snow and tundra (white) | sculpted chibi rabbit, hops, sits, flees, ~500 tris | ~150 | none | storybook, crystal circle, lookout |
| Songbird on a perch | fences, rocks, ruins | small round bird, perches and flits, ~120 tris | ~40 | none | crystal circle (a bluebird on a stone) |
| Butterflies by country | everywhere warm | today's, colours by country | fewer | none | every summer picture |
| Birds in the sky | everywhere | today's flock, more often, by country | same | same | valley, winter bridge |
| Deer by country | woods and meadows | today's herd, let into more countries | smaller herd | none | valley |
| Lizard on warm stone | desert | low, ~120 tris, darts | ~40 | none | (desert) |
| Lookout tower | hilltops in cold country and meadow (a landmark kind) | wooden tower, braced legs, platform, roof, ladder, ~900 tris | ~260 | outline boxes | snowy lookout |
| Mist banks | heath, swamp, low ground at dawn | soft sprites lying in hollows | none (closer haze instead) | none | (moods) |
| Motes in the air | every country, its own (pollen, seeds, dust, glitter, spores) | today's pollen system, by country | fewer | none | every picture |
| Hearts (step 8) | one per region kind | as docs/endless-world.md plans them, laid stone by stone as the ruins are | the ruins' Low way | far outline | valley's ruin on a hill |

Signposts are left out: the owner had the trail signposts taken away on 2026-12-05, the day before this plan.

## The steps, in order

### What the owner's pictures have (and the world does not yet)
Compared 2026-12-06, the five pictures against the game's own views of the same places. Not the computer's limit: the
world lacks the layers, and High is tuned to the Iris Xe, not to a strong machine. About 80% can be built; the painted
brushwork and hand-composed pixels cannot.
- A landmark placed in every view (a ruin on a hill, a windmill, a waterfall, a bridge, a lookout tower), with a path
  leading the eye to it and framing at the edges.
- A middle layer of plants: bushes, ferns and shrubs round every rock, path and tree; flowers in thick clumps with big
  readable heads.
- Human touches along the way: fences, lanterns, signposts, barrels, banners.
- Soft light: dark contact shade where a rock meets grass (ambient occlusion), light bouncing, dappled shade, glow.
- Depth in layers: green near, blue-green in the middle, blue far mountains.
- Life in view: deer, rabbits, butterflies, birds.
- Snow scenes: snow lying on branches, footprints, blue shadows on snow.
- A wide, raised camera with the child small in the frame.

The five biggest wins from them, in order: steps A to E below, to be built before or among the numbered steps as the
owner chooses.

### A. The middle layer of plants
Bushes, ferns and shrubs, code-made and instanced: ringing rocks and tree feet, edging paths and woods (tall trees,
then bushes, then grass), in hollows and along streams; by country (ferns in lush woods, heather on the heath, berry
bushes in the cold, reeds in the swamp). Flowers in thicker clumps with bigger heads, as the pictures have them.
Full: dense, out to the grass's reach and beyond. Low: fewer and nearer.

### B. A landmark in view along every path
Trails routed so a landmark stands ahead at their bends and crests; landmarks placed where they are seen (on a rise, over
water, at a bend of the river): a ruin on a hill, a windmill, a waterfall, a bridge, a lookout tower. With the site
scoring of step 6. Far forms as the ruins have.

### C. An Ultra tier for strong machines
Ambient occlusion (dark contact shade under rocks, trees and walls), stronger glow, shadows reaching further, denser
plants, further view. Built for good machines, slow is fine; High and Low keep their cheaper forms.

### D. A camera that frames the world
Wider and higher, the child lower and smaller in the frame, looking over the land rather than at the back of the head;
the resting camera (Ideas) drawing back into a composed view. Same cost in every tier.

### E. Life in every region
Deer, rabbits, foxes, butterflies and birds where the pictures have them, by country (step 7, brought forward).

### Along paths: fences, lanterns, signposts
Rail fences along stretches of trail, signposts at forks, lanterns at bridges and crossings, a bench at a view; banners
and barrels at settled places. Code-made, each with a far and a Low form.

### 0. Measure first (no change to the game)
- A sweep of findable places per km since the continents arrived (the seed tools), to compare with any spacing rule.
- A baseline frame time on the Iris Xe at 1080p, High and Low, in one page.
- Four things the research did not check: whether the 12 km north-south mirror repeats only the climate belts or the
  content too; whether grass, crowns and petals sway with the weather's wind; how trees thin out at range; how much code
  assumes every lake is at level 0.

### 1. A mood for every region (the air)
Each kind of country gets a mood chosen from a short list: sky top and horizon, haze colour and how near it closes in,
sun and fill tint, a colour grade, and the motes in its air. Eased in over about 100 m as you cross into a region,
the way `airOfPlace` eases the groves in today.

| Region | Mood (from the pictures) | What makes it |
|---|---|---|
| Mild meadow | Clear bright | clean blue haze far off, sharp far hills, white seeds |
| Golden heath | Moorland mist | mist lying in the hollows, pale sun, muted gold |
| Golden desert | Rose heat | apricot and rose haze, warm light, dust |
| Snowy highlands | Crystal cold | deep blue sky, clear far views, glitter |
| Mystic swamp | Green gloom | low teal mist on the water, dim light, glowing spores |
| Lush woods | Emerald light | green-gold air, sunlit dust |
| the others | to be drawn | plains, tundra, cliffs, enchanted wood, volcanic country, coast |

- Full: the colours (uniforms), the grade in the shader (`meadowGrade`, not a CSS filter), motes by the pollen system,
  mist banks in low ground.
- Low: the same colours and grade (they cost the same); fewer motes; mist as a closer haze instead of banks.
- Also: the fault the pictures found. A desert above 55 to 110 m is drawn as green grass (sand is drawn only below it,
  world/terrain.js), so a high desert looks like a meadow; it needs its own high-desert ground (stony, dry).

### 2. Sound for every region
A sound bed and an instrument set per kind of country (wind in the desert, frogs and insects in the swamp, crackle in
volcanic country), faded as you cross, as A Short Hike does. No GPU cost; same in both forms.

### 3. One wind
One wind (the weather's west wind) drives grass, crowns, petals, motes and mist, so gusts travel across a field in
waves. Full: travelling gusts. Low: one sine.

### 4. Haze that is light
Haze tinted toward the sun, and height haze that pools in valleys (Quílez's formulas, a patch to the fog shader chunks;
untested in r128). Full: sun tint and height. Low: plain haze with the sun's tint set each frame.

### 5. Arriving and finding
- The region's name shown as you arrive, with its mood and sound already turning.
- Rare moods, about 1 region in 10: a golden valley where the sun is held low at any hour, with long shadows (allowed,
  owner 2026-12-06; in the pictures), a misty lake basin, a glade round one giant tree, autumn held for good.
- Rarity among places, with budgets: common in the first hour, uncommon by flag, a few rare forms that take tens of
  hours to meet.
- An album by kind of place, in place of the rolling 30 postcards.
- "Heard of" entries in the journal (fish, places, lore) that point past the next ridge.
- Small finds placed just past ridges and in hollows, not in the open.
No GPU cost; no Low form needed.

### 6. The land given causes (one generation change, so saved places move once)
- Rain carried by the west wind: wet windward coasts and slopes, dry basins in the lee (deserts where the land says).
- Rivers sized by the water that drains into them, from one coarse pass per continent (continents are the bounded
  regions this needs), in a worker and cached.
- Flowers by country; woods that read the new rain.
- Sites scored by the land: overlook, water, fords, springs; a landmark's top seen over a ridge before its base.
Generation only; no Low form. Places a player has seen may move (owner: no one is playing yet): one WORLD_GEN raise.

### 7. Life for every region
Two or three creatures of each kind of country, code-made, tied to places (birds round a ruin, lizards on warm stone),
choosing a drinking spot, a grazing meadow or a sleeping hollow by the hour instead of vanishing. Counts by tier.

### 8. A heart for every region
The planned hearts (the snow fortress, the meadow castle and windmills, the desert palace over an oasis, the volcanic
bridge) built in code the way the ruins are, each with a far form and a Low form. The biggest visual payoff and the
most work.

### 9. Lakes in the uplands
Lakes from filled hollows at their own levels, each spilling into a river: lake chains and outlets. Last, because the
level-0 assumption runs through code not yet traced (step 0).

## Owner decisions

2026-12-06:
1. **All the moods are kept** ("keep all mood"): the six in the pictures and the golden valley.
2. **A rare place may hold the sun low at any hour** ("yes rare place can hold sun low").
3. **Seen places may move**: "think like no one playing". No rules kept for old saves.
4. The order: not yet said; as above until the owner says otherwise.

## Fill the world (started 2026-12-12)

The owner, 2026-12-12: "the world looks so empty, and wherever you look, you find the same green green", and then
"Let's fill our world to look and feel everywhere."

### What was measured (world 1, noon, clear)

- **From home every direction is green** on Low: grass, trees, hills. Pictures: e:/Games/_assets/previews/look/low-*.png.
- **The countries exist and are near.** By mood, within 1 km of home: meadow 28%, snow 24%, heath 23%, lush 16%,
  volcanic 5%, swamp 3%. But the snow is on the peaks, and the lowland ones (meadow, lush, heath, plains, cliffs,
  swamp) all sat in one band of green.
- **Low flattened the countries.** On High the heath was gold, because dense gold grass hides the ground. On Low
  the grass is thin (35%) and the ground under it was lime green, so the heath read as meadow again. The owner's
  machine runs Low (Auto settles there).
- **It is not short of trees and bushes.** Things standing on a hectare (rough counts, the same on Low and High
  for the tall and middle ones): meadow about 160 tall and 100 middle, lush 180 and 220, heath 27 and 126, snow 2
  and 122, desert 19 and 186. What is missing is anything different: the same kinds everywhere.
- **Built places are rare.** Two within a kilometre of home (a ruin and a pagoda). Each kind stands on a grid of
  700 m to 2.4 km.

### The rule this gives

**The ground carries the country's colour, on every tier.** Grass, flowers and haze add to it; they cannot be what
makes a country look like itself, because Low thins them and distance drops them.

### Steps

| Step | State |
|---|---|
| F1. The heath is gold on its ground: straw turf under the grass, straw blades in dry country (not green blades under a gold tint) | done 2026-12-12 as the sample, on `next`: world/terrain.js, world/grassfield.js. No triangles, no positions moved. Pairs: e:/Games/_assets/previews/look/heath-before-*.png and heath-after3-*.png |
| F2. The other lowland countries pulled apart the same way: lush deep emerald, plains pale with wide flower fields, swamp dark and wet, cliffs grey-green with pale rock | not started; each needs the owner's eye on a pair of pictures |
| F3. Blocks of colour inside a country: whole fields of one flower, heather in purple drifts, stands of autumn trees, dark pines against pale birch | begun 2026-12-12 (the owner: "more different kind of flower and flower like trees, and flowers need not to interactive and pickable, it should be faked"). **Field flowers:** the three shapes drawn by the graphics card (never pickable) each come in four colours, one to a field of 60 to 100 m: daisies, cosmos, marigolds, cornflowers; buttercups, poppies, anemones, violets; lupins, foxgloves, delphiniums, red-hot pokers. Same shapes and cost; all the field flowers together cost about 1 ms a frame on Low on the owner's machine. They are no longer thinned with the grass, so Low shows them all. **Blossom trees:** three wild stands in five have their own blossom (white, yellow, lilac, red, deep rose), every tree of a stand alike; groves and hearts keep the owner's pinks. world/grassfield.js KINDS `fields`, world/wilds.js standBlossomAt. The flowers to pick are untouched. Not yet: new flower shapes, heather drifts, autumn stands, petals in each stand's colour (they fall pink). Pictures: e:/Games/_assets/previews/look/flowers-a1-*.png, trees-a1-*.png |
| F3b. A blossom tree in a bonsai's shape (the owner, 2026-12-12: "bosai algo to generate tree", then "check if using is usefull", then "yes" to a sample) | sample built 2026-12-12, the owner: "sample looks good to me"; **planted the same day**: world/proctrees.js blossomBonsai(n, low). A bonsai generator grows as ours does, so only the shape was taken: an S-bent trunk tapering fast, roots at the foot, four or five limbs to alternate sides, blossom in flat pads in layers. About 1.4k triangles a tree (650 in its Low form, which the world draws as the far form on every tier), 5 to 6 m tall, any blossom colour. Viewer: tools/bonsai-view.mjs; pictures in e:/Games/_assets/previews/bonsai/. In the world: every tree of half the wild blossom stands (world/wilds.js standAt, `bonsai`), in the stand's colour, 4 to 9 m tall (at the cherries' 3 to 18 m the blossom cards showed as sheets); five shapes; far off each is its own Low form (world/kitplants.js). No tree moved: the stands and their trees are where they were. In world 1 that is 78 such trees within 900 m of home, in stands of 2 to 10, the nearest single tree 215 m off, the nearest full stands about 780 m (the home valley keeps its cherries one by one). On the owner's machine, Low, at a stand of nine: no difference in the frame that could be measured (drawn and hidden by turns in one page, six pairs, median within 1 ms, each take wandering by 3). Open: whether there should be more of them (more stands, or stands nearer home), which would add trees and move some |
| F4. Contrast in sight from home: something not green on the skyline in every direction | not started; may move places (a WORLD_GEN raise) |
| F5. More to come upon: small built and natural things every 100 to 150 m, new kinds with their own placement so nothing existing moves | not started |
| F6. Low's thin grass made to cover more ground for the same count (wider, taller tufts) | not started; to be timed on the owner's machine |

## Ideas (brainstorm, not yet placed in the steps)

Beauty and calm:
- **Cloud shadows** drifting across the land on the wind: a big, slow, calm movement. Full: soft shadows scrolled from
  the sky clouds in the ground and tree shaders. Low: none.
- **Clouds by region**: towering white heaps over the meadow, a low flat lid over the heath, a clear sky in the desert,
  lens clouds over snow peaks. Same cost both forms.
- **Light through the trees**: sunbeams in woods when the sun is low behind them. Full: beams. Low: none.
- **Water with the mood**: lakes reflect the region's sky; a glitter path toward the sun; mist rising off still water at
  dawn; water colour by region (clear in the mountains, turquoise under glaciers, green in the swamp).
- **Nights by region**: glowing mushrooms in the enchanted wood, fireflies in the swamp, glowing waves on the coast,
  stars mirrored in still lakes.
- **Rare weather moments**: a rainbow after rain with the sun behind you, sun pillars over snow, heat shimmer in the
  desert, a sea of cloud below a summit at dawn.
- **A resting camera**: sit on a bench or a summit and the camera slowly draws back into a wide, framed view; left
  still for a while, it drifts gently round the scene.

Discovery:
- **Lookouts**: crests where the view opens, kept clear and marked by a bench or cairn; sitting there names the places
  in view on the map.
- **Hidden glades**: rare clearings deep in woods, with one giant tree, a pool, deer.
- **Natural wonders by rule**: rock arches, balanced stones, a lone tree on an island, a tree grown through a ruin,
  ruins drowned in a lake and seen through the water, a waterfall with a pool behind it.
- **Led by sound and light**: a pagoda's bell or wind chimes heard before they are seen; lantern glow far off at night;
  stone circles that glow after dark, seen from a distance.
- **Rare creatures**: a white stag at dawn in one region, a whale off a coast, a great koi in one lake.
- **Things to gather by country**: shells on coasts, feathers from each region's birds, stones and crystals.
- **A sky to learn**: constellations, each first seen from a certain land; a star page in the journal.

Logic (signs of the world's forces):
- Moss and snow on north faces of rocks and trunks; trees leaning with the prevailing wind on coasts and cliffs.
- Old woods with fallen trunks and stumps; driftwood on shores; shingle bars on the inside of river bends.
- Game paths worn toward water; birds flying to water at dusk.
- Woods that step down at their edges: tall trees, then bushes, then grass.
