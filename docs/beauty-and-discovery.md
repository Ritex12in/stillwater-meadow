# Plan: a world worth discovering (moods, logic, beauty, discovery)

Planned 2026-12-06; most of it is built since (see "State"), and what is left is on one page: [left-to-do.md](left-to-do.md).
A living plan: new ideas are brainstormed with the owner and added ("keep adding in plan, we will brainstorm new ideas and add in
plan"); ideas not yet placed in the steps are under "Ideas" at the end. From the owner: "every scene, every movement, everywhere seems so beautiful and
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
| 4. Haze that is light | done: the haze already glowed toward the sun (core/atmosphere.js); now haze pools in the low ground too (Quílez's height fog in the fog shader, its base 8 m below where you stand, thickest on the heath, over the swamp and by the sea, in the low sun and in fog), Medium and up; on Low the plain sun-tinted haze. 2026-12-27: the ground had taken none of it since it got a haze of its own, and the trees on it all of it, so from a hilltop the trees of a valley were white cut-outs on green grass; one sum for the land and all that is on it now (`landHaze`), and what pools is a veil of a quarter at most in clear air |
| C. Ultra tier | done: a new option, soft shade and day glow (Ultra only): ambient occlusion from the multisampled target's depth texture alone (post.js; normals from the depth's slopes, 12 samples, fading by 150 m), so grass and leaves placed in their shaders take part; and a gentle bloom by day. Ultra already had the 4096 shadows, full resolution, fine clouds and far view; the denser life comes from the existing top tier (more butterflies, critters, deer) |
| 6 + B + 5's rarity. The land given causes, landmarks along paths (one WORLD_GEN raise) | done (WORLD_GEN 6): the ranges' rain shadow (shape.js rainShadow: the west wind drops its rain on the windward slopes, the lee 0.5 to 1.5 km downwind of a range drier, -0.1 .. +0.05 in rain, nothing changed round home); rivers as wide as the rain of the land they rise in (riverFlow 0.7 to 1.3; simpler than the planned drainage pass per continent, which is left undone); the rare valleys (shape.js rareAt, one square of 1.6 km in six on land, none within 1 km of home: golden, the sun held low in the west by day, time.js; misty, mist in every dip and thick haze at any hour; autumn, the broadleaf trees and the ground turned for good); lookout towers on the overlooks (a new site kind with trails to it, buildings.js lookoutTower: timber legs braced crosswise, railed platform, peaked roof with snow in the cold, a lantern lit at dusk, ladder, flag, bench; Low: one tier of braces, no slats or flag, fewer rungs). Flowers by country were already given by the dry weights and step A's plants |
| 5. Arriving and finding (the rest) | done: features/discovery.js: the name of the country (or the rare valley) shown large as you come into it and have stayed 3 s (not the one you wake in, nor the same one again within 90 s); the rare valleys found as places, each with its own name (shape.js); rarity for every kind of place (common, uncommon, rare: said when found, shown in the journal; how often each is met comes from its square's size and chance, so no new budget was needed); the album, a page for each kind of place with the latest photo of it, the kinds not yet photographed as empty frames (the old postcards folded in); "heard of" in the journal: up to three uncommon or rare places and rare valleys not yet found (a direction and how far, never the name) and two fish not yet caught; small finds (feathers, shells, old coins, crystals, flint, fossils, pine cones, obsidian, by the country) only in hollows and just over crests, picked up by walking over them, kept in the journal; full form the thing and a glint out to 70 m, Low the thing alone to 40 m. The glade round one giant tree was not built |
| 8. Hearts | done (made for each site as the ruins are; rebuilt 2026-12-06 in world/castles.js, docs/castles.md): the desert's, a kasbah over an oasis (site kind palace: battered earthen walls, four tapering towers with stepped merlons, an open arcade, a clear pool ringed with stones and palms, goat-hair tents; Low: lighter; a far form of plain shapes, seen beyond 150 m); the volcanic country's, a stone bridge over a river of fire (a new site kind, lavabridge, in the ember country round a volcano below its cone: a channel of glowing lava between black rocks, an arched bridge with parapets and lanterns, ruined arches, burnt trees with glowing tips, steam; Low: fewer rocks, one arch; no far form: the whole bridge is drawn out to its 900 m reach (one at a time), low in its channel; the bridge is for looking at, the lava not to be crossed); the meadow's, the castle (whole, roofed, stone by stone near) with two stone tower mills turning and a ruined arch on the gentle slopes round it, off the trails (Low: one windmill); the snow's, the ice castle with three snowy cottages with lit windows below it (Low: two). Not built: the frozen fall and the cliffs and falls of the bigger plan (docs/endless-world.md), which need the land shaped for them |
| 9. Upland lakes | done, in a commit of its own so it can be taken back alone: tarns (core/shape.js tarnsNear, world/tarns.js): a hollow in the high ground (above 22 m, 2 m or more below everything 30 m round it, half the 420 m squares looked at) filled to the lowest pass in its rim, its water the ground below that level reached from its floor; where the water up there would cover a trail, a building's ground, a river or home, or would be wider than 140 m, it stands lower, no more than 5 m deep, and has no stream (since 2026-12-26; before, all stood no more than 5 m deep and their streams began on dry ground); each at its own level, drawn apart from the lowland lakes with their own water shader, frozen in snow country; a narrow outlet stream out of the water, over the pass and down the steepest way; trees, rocks and plants keep out of the water (clearingAt), and you walk round it. Full: six out to 500 m with streams; Low: three out to 300 m, no streams. Not done: the outlets joining the river network, fishing and swimming in tarns, tarns among the places to find; the level-0 lakes are as they were |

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
| Footprints in snow | behind you in snow | soft prints of both of you, a stride apart, that falling snow fills | same, fewer | none | winter bridge, lookout |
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
(The longer shadows and denser plants were not built with it: see "Ultra for strong machines", U2 and U8.)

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
| F2. The other lowland countries pulled apart the same way: lush deep emerald, plains pale with wide flower fields, swamp dark and wet, cliffs grey-green with pale rock | done 2026-12-25 on every tier (the owner away: their eye on the pairs still wanted). One rule, core/fields.js `countryTint`, read by the ground and by the blades near you, so both turn together; no triangles. Cost: timed together with M6, F4, F5 and M7, Iris Xe, 1920x1080, two tabs taking turns: Low 13.74 to 13.63 ms among lupins and 16.25 to 16.47 at home, High 29.18 to 29.92 and 30.95 to 31.82, Ultra 45.33 to 46.29 and 47.93 to 46.95. Pairs: previews/ultra/f2-*.png |
| F3. Blocks of colour inside a country: whole fields of one flower, heather in purple drifts, stands of autumn trees, dark pines against pale birch | begun 2026-12-12 (the owner: "more different kind of flower and flower like trees, and flowers need not to interactive and pickable, it should be faked"). **Field flowers:** the three shapes drawn by the graphics card (never pickable) each come in four colours, one to a field of 60 to 100 m: daisies, cosmos, marigolds, cornflowers; buttercups, poppies, anemones, violets; lupins, foxgloves, delphiniums, red-hot pokers. Same shapes and cost; all the field flowers together cost about 1 ms a frame on Low on the owner's machine. They are no longer thinned with the grass, so Low shows them all. **Blossom trees:** three wild stands in five have their own blossom (white, yellow, lilac, red, deep rose), every tree of a stand alike; groves and hearts keep the owner's pinks. world/grassfield.js KINDS `fields`, world/wilds.js standBlossomAt. The flowers to pick are untouched. **2026-12-25, whole fields and turned stands:** a field of one flower 100 to 170 m across, a lane of grass between it and the next (core/fields.js `fieldAt`): poppies, cosmos, buttercups, lupins, daisies and cornflowers in green country, heather and broom on the heath. Near you that flower stands thick in it; from afar its colour lies on the ground, on every tier. Within 1500 m of home 13% of the heath lies in one, 8% of the mild meadow. And on a hilltop here and there a stand of trees is gold, amber, crimson or copper, all year (`turnedAt`), with its leaves falling; petals fall in their own tree's colour. **2026-12-26, seen from farther off and from the air:** the ground is strewn with plants and their blossoms, as thick as they stand near you, where it was painted in blotches (world/terrain.js `gFlowers`); and the drifts of the open meadows go on beyond the plants' own reach, out to a third of a kilometre (core/fields.js `DRIFTING`, `driftedAt`). New flower shapes: M4 below. Pictures: e:/Games/_assets/previews/look/flowers-a1-*.png, trees-a1-*.png |
| F3b. A blossom tree in a bonsai's shape (the owner, 2026-12-12: "bosai algo to generate tree", then "check if using is usefull", then "yes" to a sample) | sample built 2026-12-12, the owner: "sample looks good to me"; **planted the same day**: world/proctrees.js blossomBonsai(n, low). A bonsai generator grows as ours does, so only the shape was taken: an S-bent trunk tapering fast, roots at the foot, four or five limbs to alternate sides, blossom in flat pads in layers. About 1.4k triangles a tree (650 in its Low form, which the world draws as the far form on every tier), 5 to 6 m tall, any blossom colour. Viewer: tools/bonsai-view.mjs; pictures in e:/Games/_assets/previews/bonsai/. In the world: every tree of half the wild blossom stands (world/wilds.js standAt, `bonsai`), in the stand's colour, 4 to 9 m tall (at the cherries' 3 to 18 m the blossom cards showed as sheets); five shapes; far off each is its own Low form (world/kitplants.js). No tree moved: the stands and their trees are where they were. In world 1 that is 78 such trees within 900 m of home, in stands of 2 to 10, the nearest single tree 215 m off, the nearest full stands about 780 m (the home valley keeps its cherries one by one). On the owner's machine, Low, at a stand of nine: no difference in the frame that could be measured (drawn and hidden by turns in one page, six pairs, median within 1 ms, each take wandering by 3). Open: whether there should be more of them (more stands, or stands nearer home), which would add trees and move some |
| F4. Contrast in sight from home: something not green on the skyline in every direction | done 2026-12-25. Counted from the front door in 24 directions: snow peaks stand on the skyline from north-east round to south-west; west to north it was green. Three stands of turned trees are set there, whatever the seed (core/fields.js `homeStands`). No place moved; the stands are new trees. Pair: previews/ultra/f4-home.png |
| F5. More to come upon: small built and natural things every 100 to 150 m, new kinds with their own placement so nothing existing moves | done 2026-12-25: world/curios.js (where), world/curioshapes.js (28 kinds, made in code, each with a plainer shape for Low). The land is cut into cells of 115 m, and three in five near home have one: beehives, a hay cart, stooks, a woodpile, a well and a scarecrow in farming country, a boat on the shore, stepping planks and a heron's post in the swamp, a ring of mushrooms in the woods, a sled and an igloo in the snow, great jars and old ribs in the desert, a stone cat, flags on a hill, a picnic. Each looks toward the path, the water or down the wind, beside a trail where there is one, the grass trodden down about it, and is solid where it should be; mushrooms, lanterns and the camp's embers glow by night. `goto curio` or `goto <kind>` (the / key) takes you to the nearest. Cost: in F2's. Pictures: previews/ultra/f5-*.png |
| F6. Low's thin grass made to cover more ground for the same count (wider, taller tufts) | done 2026-12-25: each tuft on Low a third broader and an eighth taller, on Medium half that (world/grassfield.js NEAR, FAR). Cost: Low on the heath 13.38 to 13.45 ms. It covers more: 48 to 64% of the ground before you on the heath, 34 to 47% in the meadow, 10 to 15% on the path by home. Pairs: previews/ultra/f6-*.png |

## Ultra for strong machines (planned 2026-12-24, building since 2026-12-25)

The owner, 2026-12-24, after trying the game on a strong laptop (240 fps on Low, 106 on Ultra): "That means we can
inhance the graphics at ultra code, see what are the terms of environment designing. Then plan to implement them".
This carries on step C.

### How much room there is

106 fps is 9.4 ms a frame. Holding 60 fps allows 16.7 ms, so **Ultra may cost about 75% more than it does today**;
holding 90 fps allows about 18% more. Not known: that laptop's card and screen size, where in the world the 106 was
read, and whether its card or its processor sets it. The `report` command (press `/`), run there on Ultra, gives the
card and the size. (240 on Low may be that screen's own limit, so only the 106 is used here.)

Where Ultra's frame goes today, as shares (the owner's Iris Xe, 1600x900, 16:00, clear; another card may split it
differently):

| | Home valley | Lush wood |
|---|---|---|
| Grass and field flowers | 28% | 26% |
| Ground | 24% | 15% |
| Shadow map | 11% | 13% |
| Sky and clouds | 8% | 7% |
| Soft shade (step C) | 7% | 8% |
| Tree models | 4% | 20% |
| All the rest | about 18% | about 11% |

### The terms of environment design, and where the game stands

Read off pictures of Ultra at eight spots (world 1, 16:00, clear): e:/Games/_assets/previews/ultra/before-*.png. They
are also the "before" of every pair below.

| Term | What it means | In the game now | Step |
|---|---|---|---|
| Value range (tone mapping) | The eye first reads a scene as masses of dark, middle and light | Done (U1). It broke in the snow: 64% of that picture was at the screen's limit, washed out to a flat white | |
| Palette and colour grading | A few colours to a place, tied together | Done (step 1, High and up); since U1 it works on Ultra before the bright end is rolled off, not after it was lost | |
| Cast shadows (shadow distance) | They ground things and give the middle distance its shape | Done on Ultra (U2): to about 350 m ahead. On High and below they end 60 m from you | |
| Moving light (cloud shadows) | Slow changes of light bring big open land to life | Done on High and Ultra (U3): the shade of the sky's own clouds, and smaller patches between them, drift with the wind | |
| Light through leaves (translucency) | Leaves against the sun glow yellow-green | Done (step U4) on every tier. Before, the undersides of crowns went nearly black | U4 |
| Light shafts (god rays) | Beams through gaps | Done: they show when you look toward the sun (High and up), and stand between the trees of a wood on every level (N2) | |
| Contact shade (ambient occlusion) | Dark where a rock meets the grass | Done (step C, Ultra); the grain it left on the child and on sand is gone (U1) | |
| Depth in layers, air, skyline (foreground, midground, background; atmospheric perspective; silhouette) | Near, middle and far, each paler and bluer; a readable edge against the sky | The haze is done (steps 1, 4). The far layer has its woods since U5: to 1200 m on Ultra, 500 on High, and as colour on the ground beyond them and on Low; and stands of turned trees on its hills (F4) | |
| Surface variety (breaking up texture tiling) | No repeat the eye can catch | Done (step U6) on every tier. Before, grass and rock repeated in rows on far hillsides (previews/ultra/far-hillside.png), and steep land was a green or yellow smear | U6 |
| Water (reflections) | It carries the sky and the shore | Done (step U7): the real sky with its clouds on High and Ultra, clear shallows on Ultra. Before, two flat sky colours. The shore is not mirrored (question 3 below) | |
| Density and rest areas | Thick places set against calm open ones | Done: the middle plants (step A), whole fields of flowers with lanes of grass between (F3), grass across the valley on Ultra (U8), and on the beaches a line of weed and shells with bare sand to either side (S1) | |
| Focal point, landmark | One thing to look at and walk to | Done: towers, ruins, hearts (steps B, 8); snow or a turned stand on the skyline from home, whichever way you look (F4) | |
| Leading lines, framing, scale | Paths draw the eye in, near things frame the view, the child is small in it | Done: trails and fences (B), camera (D) | |
| Shape language and colour by country | Each country known at a glance | Done: the heath (F1), the others, and fields of one flower (F2, F3) | |
| Set dressing, environmental storytelling | Small things that say who was here | Done: fences, lanterns, small finds; 28 kinds of small thing to come upon (F5) | |

Terms from (search summaries, the pages not read in full): Game Developer on
[visual guidance](https://gamedeveloper.com/design/6-elements-of-visual-guidance) and
[design principles in level art](https://www.gamedeveloper.com/art/applying-the-elements-of-design-and-principles-of-design-in-level-art),
[Creative Bloq](https://www.creativebloq.com/professional-development/artistic-tips-techniques/how-to-create-convincing-environment-art),
[Riot](https://riotgames.com/en/artedu/environment-art),
[LibreTexts on atmospheric perspective](https://human.libretexts.org/Courses/Coalinga_College/Drawing_Perspectives/05%3A_Atmospheric_Perspective/5.04%3A_Understanding_Atmospheric_Perspective).

### Steps, the most look for the least cost first

Costs are **estimates** made from the shares above, as a part of today's Ultra frame, until each step is timed; U2's is
the softest. The frame rate Ultra must hold only decides how far down the list we go:
- **At 60 fps** the whole list should fit (150% is about 71 fps) if the 106 was read somewhere as heavy as a wood. If it
  was read in the open, a wood is 20 to 33% heavier (on the Iris Xe), and the whole list would run at about 53 to 65 fps
  there.
- **At 90 fps** there is room for U1, U3 and U4, and for U2 only at the low end of its cost.

| Step | Cost | Running total | State |
|---|---|---|---|
| U1. The bright end kept | +2% | 102% | done 2026-12-25; measured: 8% **less** than before on Ultra, 7% less on High |
| U2. Shadows to the middle distance | +10 to 25% | 112 to 127% | done 2026-12-25; measured: nothing more than before (43.4 ms, 44.0 before), because another way to keep shadow maps saved as much |
| U3. Cloud shadows | +3% | 115 to 130% | done 2026-12-25; measured: Ultra 40.6 ms before and 40.1 after, High 0.2 to 0.6 ms more |
| U4. Light through leaves and grass | +3% | 118 to 133% | done 2026-12-25; measured: about 1% on Ultra, none on High, 2% on Low |
| U5. Woods to the horizon | +10% | 128 to 143% | done 2026-12-25; measured: Ultra 43.0 ms before and 43.2 after at home, 61.5 and 58.3 in a wood; High 27.9 and 29.4, 39.5 and 38.1; Low none |
| U6. Far ground without the repeat | +4% | 132 to 147% | done 2026-12-25; measured: nothing on Ultra, 3% on High, 0 to 0.7 ms on Low |
| U7. Clouds and shallows in the water | +3% | 135 to 150% | done 2026-12-25; measured: Ultra 46.4 ms before and after at a lake, 40.9 and 42.6 at a beach; High 29.6 and 31.0, 24.1 and 24.8; Low none |
| U8. Plants drawn only where you look, then more of them | about 0 | 135 to 150% | first half built 2026-12-25, every tier, with four other savings: docs/endless-world.md, "A lighter frame, the same picture". The second half, grass to 110 m on Ultra, the same day; measured: Ultra on the heath 43.05 to 43.19 ms, at home 46.25 to 47.77 (+3.3%); High on the heath 29.45 to 28.68 |

**U1. The bright end kept (tone mapping; every tier, the full form on Ultra).** *Built 2026-12-25.* core/atmosphere.js
`meadowGrade` went past full brightness, and the screen cut off the rest.
- *Every tier:* what is nearly white is eased in from 0.8 up and reaches white at 1.2 (`meadowEnd`). Keyed halfway between a
  colour's brightness and its weakest part, so on what is white: the desert, whose red alone is over the limit, is the same
  to the digit on Low and High. (Tried first: keyed on the strongest channel the sand went a flat orange; on brightness
  alone its ripples lost a quarter of their contrast.)
- *Snow country:* by day 30% less fill light, bluer, and a little more sun (main.js MOODS, `fill`). The curve alone gave the
  snow its colour back but no form: the fill had lit every side of a drift alike.
- *The sun* blinds when it stands high (its disc was hardly brighter than a cloud, and with the curve would have been a
  yellow dot), and near the horizon is a disc in its own colour (world/sky.js).
- *Ultra:* the scene is drawn once in half floats; soft shade, glow, sunbeams, the country's grade and the bright end come
  together in one last pass (systems/post.js; three's composer is gone, and with it a second target with four samples).
  The day glow is taken only from what is over the bend, and as far as it is: taken whole, snow and sand laid half their
  own brightness over themselves. Lamps, seen by their own colour, are warm where they were cut off to white.
- *The soft shade's grain is gone:* worked out at half size, turned another way in each of sixteen neighbours and averaged
  over those that lie as far off; at random at every pixel before.
- *Cost*, Iris Xe, 1920x1080, at home, two tabs taking turns: Ultra 47.6 to 43.7 ms, High 27.4 to 25.6, Low the same (14.9
  and 15.3, within what a run wanders).
- Pairs: previews/ultra/u1-*.png.
- *Not this:* three's own tone mapping with sRGB output. It would shift every colour tuned so far.

**U2. Shadows to the middle distance (Ultra).** *Built 2026-12-25.* Trees past 60 m stood on the grass like cut-outs; now
each lays its shadow on the ground, and the trees of a wood shade one another.
- *A second map beside the first* (world/lights.js), not a wider square: the near one stays as sharp as it was (2.9 cm a
  texel), the far one takes 240 m to each side of a point 120 m ahead of you, at 23 cm. Both lie in one picture, because
  the ground already reads as many as a graphics card allows. The near map hands over to it between 42 and 60 m.
- *What casts there:* every tree in its far shape or as its card, turned to the sun, and whatever else is wider than 3 m
  (some 80,000 triangles at home). **Not the ground**: a hill in it would lay a whole valley in shade each afternoon. And a
  shadow is no longer than a tree's (at most 140 m), or a wooded hill in front of the sun drew its trees on the valley.
- *The cards* (past 100 m) were lit flat. On Ultra a crown has a light side and a dark side, as if round, its leaf clumps
  breaking the line between them, and stands in its neighbours' shade. (Tried first: a card in the shade of its own twin in
  the map. Each showed a straight fold down its middle.) Since 2026-12-27 every level lights them dot by dot, from pictures
  that say which way each leaf faces (docs/how-it-works.md, section 6).
- *Every tier:* a shadow map now keeps its depths as one float, not packed into the four bytes of a colour (core/render.js
  `floatDepths`). The Iris Xe wipes such a picture ten times as fast, and it is wiped each time it is drawn: on Ultra 0.5 ms
  a frame instead of 6.4 with both maps in it (4.2 with the near one alone). That paid for the far map.
- *Cost*, Iris Xe, 1920x1080, two tabs taking turns: Ultra at home 44.0 before and 43.4 now, in the lush
  wood 62.7 and 59.9, High 27.6 and 27.3: the same. By the card's own timer: the far map 2.1 ms, reading it on the
  ground about 1.
- Pairs: previews/ultra/u2-*.png.
- *Not this:* three's cascades (CSM.js): they replace the shader hook that carries our wind, snow and fades. High and below:
  as before.

**U3. Cloud shadows (Ultra and High; Low and Medium none).** *Built 2026-12-25* (world/cloudshade.js). Soft patches slide
over the land with the wind, gone under a closed sky and at night.
- *From the sky's own clouds*: from each place the way to the sun is followed up through them, so when a cloud goes before
  the sun, your place goes dim. The graphics card works it out into 256 x 256 dots over 4 km of land, kept in a spare corner
  of the shadow picture (the ground has no room for one more texture). Every material asks for it with its shadow.
- *And smaller patches between them*, of 100 to 250 m, made of the same stuff. The real clouds alone lay 1.5 to 2 km apart in
  fair weather, and one covered a whole valley at once: four pictures at home showed no patch at all.
- *A thick cloud takes 80% of the sun.* At 60% the land went a fifth darker, and soft edges drowned in the grass. Close
  about you it takes half of that: at full strength the foreground went dull, most of all in the desert.
- *The clouds went against the wind* the grass follows (`WIND_DIR`); now they go with it, on every tier.
- *Cost*, Iris Xe, 1920x1080, at home: Ultra the same (40.6 ms before, 40.1 after), High 26.5 and 26.9 in two tabs, 26.5 and
  26.7 by the card's own timer.
- Pairs: previews/ultra/u3-*.png.
- *Not this:* the shade on water. A lake shows the sky, and the plan's U7 brings the clouds into it.

**U4. Light through leaves and grass (translucency; every tier, in full on High and Ultra).** *Built 2026-12-25*
(core/materials.js `leafLight`, `bothSides`). Looking toward the sun a crown was a near-black shape; now its leaves
glow yellow-green, the more the straighter you look into the light, and its dark side is lifted. With the sun behind you
the picture is as it was.
- *How thick the crown is* decides how much gets through: read for each leaf from the shadow map, as the metres of leaves
  the light has come through. So a crown glows at its rim and top and stays dark in its middle, and does not glow at all
  in a hill's shade. The flat trees past 100 m go by how round a crown is.
- *Grass, flowers and herbs* the same, by the upper half of a blade. Petals keep their own colour, green leaves turn
  yellower. (Tried first: a stronger yellow; the woods went mustard.)
- *Low and Medium:* every leaf glows a little and alike, nothing is read. It shows most there: Low's crowns were the
  blackest.
- *Cost*, Iris Xe, 1920x1080, looking into the low sun at home, two tabs taking turns: Ultra 51.2 ms before and 51.7 now,
  High 34.7 and 34.2, Low 17.7 and 18.1. All within what a run wanders.
- Pairs: previews/ultra/u4-*.png.

**U5. Woods to the horizon (impostors; Ultra, High to 500 m).** *Built 2026-12-25.*
- *The woods* (world/farwoods.js): past the squares world/wilds.js keeps round you (235 m), the same squares grown further
  out, 16 at a time, and of each tree only its flat card kept: 1200 m on Ultra (some 24,000 trees at home), 500 m on High
  (some 5,600). Every card is a tree that is there when you come to it. From 450 m out fewer and fewer stand, each a
  little larger. Nearest first, 1 to 3 ms a frame; 0.3 s at once at the start and after a journey, more while a screen
  hides it.
- *Growing a square* was the cost, so that came first: the cheap questions before the dear ones (world/wilds.js
  `growSquare`), and the lakes about a square looked up once (core/shape.js `lakeFarOff`: 81 squares were gone through at
  every spot of country without lakes). A square takes a half to a fifth of the time; every tree of 5,651 squares is the
  same.
- *The ground's colour* (world/terrain.js `vWoods`): beyond the last tree drawn, the land takes the colour of crowns in
  clumps, by the rule that grows them (`woodedOf`), blossom pink in a grove. On Medium and Low from 235 m, and that is all
  of it there.
- *Trees in dots* (previews/ultra/tree-dots.png): it was the change of tree shape 45 to 60 m away, as thought: by distance,
  so a tree there stood half in one shape and half in the other for as long as you did. It now goes by time, 0.6 s, once,
  as a tree comes nearer or falls behind (core/materials.js `lodFade`). Fewer trees are drawn twice over, which paid for
  the far woods.
- Pairs: previews/ultra/u5-*.png.

**U6. Far ground without the repeat, and rock that is rock (every tier).** *Built 2026-12-25.*
- *Far grass* (world/terrain.js `laidFar`): from 28 to 70 m out the grass turns into one picture, repeated every 7 m. It
  is now laid larger the further off (7, 14, 28 m and on), each size turned its own way and going over into the next by
  degrees, with broad golden and deep green stretches over it.
- *Rock* wore the picture the small rock models are cut from: moss and stone lying anyhow, laid on from above, so it ran
  down every slope as a green smear. It has a picture of its own now, made in code in 0.1 s (world/rocktex.js: slabs leaning
  out one over another, their tops lit, dark clefts between), laid on from above and from the sides, and larger with
  distance, so a mountain a mile off still shows its crags. Grass and snow give way to it stone by stone.
- *The yellow patch* to the right of home was such rock in dry country, given the gold meant for dry grass. The gold keeps
  off rock, and rock in dry country is sandstone.
- *By country:* lilac with moss in its clefts in a blossom grove (the terrace's cliff too, dark and wet by its falls); black
  crust on a volcano, the lava running in the clefts between its plates.
- *Boulders* no longer hang on faces steeper than 46 degrees.
- *Low* has all of it, laid on from one side nearly everywhere and changing size nearly at once. Without the nature models
  the ground is as it was.
- *Cost*, Iris Xe, 1920x1080, two tabs taking turns, a rock hill filling the view: Ultra 53.4 ms before and 52.6 now, High
  33.6 and 34.5, Low 19.3 and 19.4; at the terrace Low 14.8 and 15.5. At home: Ultra 42.2 and 42.4, High 28.6 and 29.5, Low 16.1 and 15.9.
- Pairs: previews/ultra/u6-*.png.

**U7. Clouds and shallows in the water (the mirror on High and Ultra, the clear shallows on Ultra).** *Built 2026-12-25.*
- *The mirror* (world/water.js `mirrorSky`): lakes, sea, tarns and rivers threw back two flat sky colours. They throw
  back the sky that is there: its colours, a sunset's bands, the glow round the sun, and its clouds (world/skyclouds.js
  `mirrorClouds`, five steps through them, three on High). The clouds are taken from a little higher up the sky than the
  ray would meet: from a shore that ray goes into the far haze, or into hills, which this water does not show.
- *Calm far off:* past some 30 m a small ripple is smaller than a dot of the screen, and drawn all the same it only
  glittered. There the water is as calm as it looks from afar.
- *The sun's path:* at sunset it was one white hole in the lake. Now every ripple that faces the sun flashes, and they
  draw a broken path.
- *Clear shallows* (Ultra): how deep the water is comes from the grass's map of the ground. The bed shows through it,
  its reds lost first, then its greens, with nets of light running over it; the sand just above the water is wet, and
  where the sea shoals, waves break in lines and run up the beach. Murkier in lush country; none through ice.
- Low and Medium: as before. The mirrored shore is a question for the owner, below.
- *Cost*, Iris Xe, 1920x1080, two tabs taking turns, a lake and a beach filling the view: Ultra
  46.4 ms before and after, and 40.9 and 42.6; High 29.6 and 31.0, 24.1 and 24.8; Low 15.7 and 15.4, 11.0 and 10.7
  (nothing). Measured in both orders and the mean taken: whatever it shows, the second tab runs up to 0.7 ms slower, so
  the smaller differences of the steps above are that uncertain.
- *A switch, not a number:* the lines for the bed under clear water, turned off by a number, were still worked out on Low.
  They are left out when the shader is made (world/terrain.js `setGroundClear`).
- Pairs: previews/ultra/u7-*.png.

**U8. Plants drawn only where you look (culling; every tier), then more of them (Ultra).** Grass and field flowers were
worked out all round you, though only about a quarter of the circle is in view, and they were over a quarter of the
frame. *Built 2026-12-25*, by direction instead of in blocks: each field's cells are sorted by the way they lie from you
and only the slice in view is drawn (world/grassfield.js `layOut`). Then Ultra's own grass, *the same day*: a third
field of broader blades from 46 to 110 m, a tuft every 1.25 m, where the others end at 70; the map of the ground that the
blades read is as wide as they go (204 dots of 1.2 m; 144 below Ultra). Cost: Ultra on the heath 43.05 to 43.19 ms, at home 46.25 to 47.77 (+3.3%); High on the heath 29.45 to 28.68. Pair: previews/ultra/u8-far-grass.png.

How each step is judged: pairs at the eight spots, and for the steps on every tier (U1, U6, U8) on Low first; the frame
timed A/B in one page on the Iris Xe; a `report` from the strong laptop after U2, U5 and U8.

### Mended on the way (every tier, unless it says otherwise)

Faults seen in the pictures of the steps above; none was in the plan. *2026-12-25.*

- **M1. Haze on high ground.** Grass and flowers on a hill stood white on green ground. The height haze asked three.js
  for the camera's height, which it tells only to some materials: grass, field flowers, animals and some stones read 0,
  as if you stood down at the sea. It now comes with the haze's own numbers (core/atmosphere.js, `lampInfo.y`). Medium
  and up; Low has no such haze.
- **M2. The snow line.** A step into snow country turned all the ground in sight white, and it stayed so for two minutes
  after you left: the season's snow where you stand was counted as snow fallen from the sky. The two are kept apart now
  (systems/weather.js `wx.fresh`), and each tuft of grass has the snow of its own spot (world/grassfield.js `coldOf`).
- **M3. Patterns that gave the computer away.** Low's straw stood in rows, for the hash that strewed it falls into them
  (`pick` in its place). Lake ice was square tiles: now clear blue plates with white cracks (a picture drawn once in
  code, world/icetex.js), and snow blown over them in streaks. Bright green strips ran down cliffs where the ground's
  grid steps over their edge (world/terrain.js: how sheer a face is counts, not only its corners). The enchanted wood's
  lights by night were lit squares. Crags close by looked like roof shingles: their picture is laid twice as large.
- **M4. Field flowers seen close.** The daisy and buttercup kinds were stars of spikes: they have broad petals, folded
  down the middle, round a raised eye. Lupins and foxgloves were three flat blades: they are spikes of florets
  (world/grassfield.js `flower`, `spike`). Those more than 20 m off (on Low, more than 5) have their petals grown
  together and fewer florets, so that there are as many points as before: 4.7 million against 4.8 on Ultra, 0.48 against
  0.5 on Low.
- **M5. Mountain crests.** Every ridge stood against the sky as a row of teeth, for the ground's points fell now on its
  knife edge, now beside it. A crest is rounded over 4 m to either side, and ground drawn coarser has it as broad as its
  own cells, at the same height (core/shape.js `CREST`). Teeth of 0.35 m near you are 0.14, of 2.8 m far off 1.1. The
  land moved by a few metres along the crests: `WORLD_GEN` is 7.
- **M6. Snow by place.** Trees, stones, roofs, fences and the far woods all wore the snow of the spot where you stood:
  bare green woods on white mountains, and every tree in sight white at once as you crossed the snow line. A small map from
  above, a number every 32 m over 2.5 km, follows you (world/snowmap.js), and each thing reads it at its own place
  (core/materials.js `weatherize`).
- **M7. Running downhill.** At the test speeds of the `speed` command the first strides down a hill were 0.4 m above it, as a
  test of 2026-11-28 had said since before these steps. How far you stand from the ground was asked of the ground you had
  come to, so the slope itself counted as a step; it is asked of the ground you stood on a frame ago
  (characters/player.js). Up and down the same hill: never more than 0.03 m off it.
- **M8. Grass that fits its hill.** The map of the ground that every blade reads moves on every 7 m you walk, and the new
  strip was worked out in one frame: 15 to 33 ms gone each time on High. A little of it is done each frame now; the worst
  frame of a 100 m walk went from 33 to 2 ms. Tufts were lit as if all ground were level, and had more haze than the
  ground under them, so they stood pale on a golden or green hill: they take the slope's own light and the ground's own
  haze. And tufts in a flower field, further off than its flowers are drawn, carry the field's colour; plain green, they
  hid much of what the ground wears there (world/grassfield.js).
- *Cost* of the first five together, Iris Xe, 1920x1080, two tabs taking turns: among the heath's flowers Low 12.7 to 12.9 ms
  (+1.5%), High 27.4 to 28.8 (+5%), Ultra 39.4 to 39.7 (+1%); on a frozen lake Low 11.6 to 11.5, High 26.8 to 26.0
  (-3%), Ultra 41.7 to 40.4 (-3%); by a crag Low 8.9 to 8.7, High 20.7 to 21.1, Ultra 34.1 to 35.7 (+5%).
- Pairs: previews/ultra/m*.png.

### Open, for the owner

1. The frame rate Ultra must hold on the strong laptop. Suggested: 60.
2. U1 changed how the snow looks on every tier (built 2026-12-25 while the owner was away; the desert is as it was). Is it
   wanted so?
3. The shore mirrored in lakes, on Ultra only (a guess: +20%, at lakes). It was built on 2026-11-13 and taken out the
   next day; the commits do not say why.
4. Auto stops at High, so a strong machine left on Auto never shows Ultra. May it climb to Ultra where that holds?

## Ideas (brainstorm, not yet placed in the steps)

Beauty and calm:
- **Cloud shadows**: placed, step U3.
- **Clouds by region**: *built 2026-12-25 (C1), every level.* Each country has seven numbers of its own (main.js `CLOUDS`):
  how much of the sky, how high their bellies and tops, how frayed, how big, how drawn out along the wind, how light
  beneath. Towers over the plains, a low lid with gaps in it over the heath, a heavy ceiling over the swamp, a few high
  streaks over the desert, smooth lenses over the snow, mares' tails over the tundra, dark heaps round the volcano, cotton
  over the enchanted wood. One turns into the next over a minute as you walk; by night the lids open for the stars. Cost:
  Ultra 2.3% more on the heath; round the volcano 10.5% more, after which its clouds were made thinner and not timed again. Pictures: previews/ultra/c1-skies-by-country.png.
- **Light through the trees**: *built 2026-12-25 (N2), every level.* Shafts stand in the woods where the sun finds a way down
  between the crowns, by the shadow map itself, so each stands on its own patch of light (world/sunshafts.js); by night
  the moon does the same. Out to 36 m on High and Ultra, 28 and 20 below. (Tried first: the light added up along each line
  of sight. It showed as haze and washed out the sky.) Cost: in a wood, Ultra 49.1 to 51.2 ms (+4%), High 33.9 to 34.7 (+2%), Low 15.8 to 16.1 (+2%). Pictures: previews/ultra/n2-*.png.
- **Water with the mood**: lakes reflect the region's sky (its clouds: step U7); a glitter path toward the sun; mist rising
  off still water at dawn; water colour by region (clear in the mountains, turquoise under glaciers, green in the swamp).
- **Nights by region**: glowing mushrooms in the enchanted wood, fireflies in the swamp, stars mirrored in still lakes: they
  are there. **Glowing waves** *built 2026-12-25 (N1), every level:* on about a third of the coasts, in stretches of a kilometre
  or two (world/water.js `glowCoast`), the breakers light up blue after dark, with sparks on the ripples. Waves break on
  the shore on every level now, not only on Ultra. Cost: not timed. Pair: previews/ultra/n1-glowing-sea.png.
- **What the sea leaves**: *built 2026-12-25 (S1), every level.* The beaches were bare sand. Along the reach of the last tide
  lies a ragged line of weed and sticks, shells and starfish are strewn over the sand, pebbles lie in patches, and marram
  grass leans with the wind on the dunes (world/shoreline.js, placed by the graphics card; nothing is worked out away from
  a beach). You leave footprints in sand as in snow. For show only, never to pick. Cost: at two beaches, Low 8.68 to 8.92 ms and 10.85 to 11.11 (+3%), High 21.8 to 23.5 and 23.4 to 27.1 (+8 and +16%), Ultra 38.8 to 41.4 and 40.9 to 40.5. Pair: previews/ultra/s1-*.png.
- **Rare weather moments**: a rainbow after rain with the sun behind you (it is there: systems/weather.js), sun pillars over
  snow, heat shimmer in the desert, a sea of cloud below a summit at dawn. (*The last was drafted 2026-12-25 and taken out
  again before anyone had looked at it. The draft: e:/Games/_assets/steps-2026-12-25/drafts/sea-of-cloud.*)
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
- **Rare creatures**: *built 2026-12-25 (W1):* **a whale** off two coasts in five: stay by the sea a while and one comes up a
  hundred metres out, blows, rolls its back through the surface two or three times and lifts its tail as it dives, or
  leaps clear (features/whales.js); **a white stag** in some wooded country, once a dawn, where the trees begin and nothing
  hides it from you, a third larger than any other: it looks at you, and walks off between them if you come near
  (features/whitestag.js). The first of each goes in the journal, and the
  album has a page for either. The `whale` and `stag` commands call one up. Pictures: previews/ultra/w1-*.png. Not yet: a
  great koi in one lake.
- **Things to gather by country**: shells on coasts, feathers from each region's birds, stones and crystals.
- **A sky to learn**: constellations, each first seen from a certain land; a star page in the journal.

Logic (signs of the world's forces):
- Moss and snow on north faces of rocks and trunks; trees leaning with the prevailing wind on coasts and cliffs.
- Old woods with fallen trunks and stumps; driftwood on shores; shingle bars on the inside of river bends.
- Game paths worn toward water; birds flying to water at dusk.
- Woods that step down at their edges: tall trees, then bushes, then grass.
