# Endless world: plan and progress

Stillwater Meadow is being turned from one hand-built valley into an endless, generated world,
with new characters. This file is the working plan: what was decided, the milestones, the rules
the generator must follow, and what in today's code still assumes a single valley.

Work happens on the `endless-world` branch, one commit per milestone. `main` publishes the live
site (GitHub Pages) and stays untouched until the owner asks for a merge.

## Decisions (made by the owner)

- **World:** fully generated from a seed, endless in every direction, no fixed home. Generated the
  way Minecraft is, but it keeps this game's smooth low-poly look (no blocks).
- **Places:** the things that live at the lake today (jetty, boat and skipper, shrine grove,
  campfire, bench, lamp path) become landmarks scattered through the world. Fishing, ducks and
  winter ice work at any lake. Pets and the girl travel with the player. The player starts beside
  a generated lake that is guaranteed a jetty.
- **Characters:** the code-sculpted children are replaced by imported rigged, animated models
  (free, CC0). The animals (cats, dogs, ducks) and the skipper are redesigned too.
- **Saves:** existing players keep their journal, pets and rod. (Today's save holds no position,
  so nothing is lost there.)
- **Milestone 4 choices (2026-11-21):** all four groups of extra places (glowing and ancient,
  high places, hot springs, places you make) and all four activities (frozen-lake play, fish by
  country, a flower journal, compass and named places). **Each place remembers its own state**:
  not one bench or skipper shared by all. The owner found the first generated lakes too alike, so
  lakes vary in outline (round, long, deeply scalloped), size, beach, path and water colour by
  the country they lie in; reeds, lilies and wildlife per lake come with 4b. Trails, rivers and waterfalls, and islands are wanted
  but not in milestone 4; the owner also asked to plan for an **ocean** and a **backpack**. The
  backpack is planned into 4d (things you place come out of it); the ocean, rivers, islands and
  trails are milestone 8.
- **Seasons, weather and the wild (2026-11-22):** seasons and weather must differ place by place
  and change. The owner chose: a faster game year (8 real days, so each season lasts 2 real days;
  day and night still follow the real clock); regions warmer than home (green in winter); weather
  shared by everyone in the same world at the same moment; and, for now, no manmade things away
  from home ("it's weird to see a lamp post out of nowhere near lakes in a snow desert"): the home
  lake keeps its jetty, boat and skipper, fire, bench, chairs, lamps and path; every other lake is
  wild; the shrines in blossom groves stay. (Amended the same day: buildings that match their
  biome are welcome, see "Plan: a fantasy world of biomes"; out-of-place things stay out.)
- **Calls made overnight 2026-11-22 (ours, the owner asked us to decide, as other games do):**
  - Settled lakes are switched off rather than deleted (`?settlements=1` keeps their tests).
  - The home lake still freezes in midwinter (about 4 in 10 of the year), so the skipper's pine
    cones and the skating dance still come; the skipper asks for cones whenever fewer than about a
    third of the flowers are out where you are.
  - Weather spells: banks 6 km across, wind 3 m/s, so rain comes in spells of minutes to an hour or
    two (like the gentle weather cycles of cosy games), not days. Fog goes by the time of day where
    you play (your clock), since day and night do.
  - Tests are held at summer unless they ask for a season (the year turns every 8 days).
  - Biomes and buildings: buildings are rare enough to be finds (one castle in about 7 km2); the
    start (450 m round home) is always ordinary country; the floating islands and grottos sit in
    the enchanted wonder pockets, the volcano in the other kind.
  - Characters: the CC0 KayKit Adventurers pack was tried overnight behind `?hero=kaykit`; the owner
    turned it down the next morning; the VRoid characters replaced it, and were later removed too (see "Characters" below).
  - The backpack starts with a tent and 8 lanterns (places you make need them).
  - The sea: never within 2 km of home, so every start is inland by a lake; about 5% of world 1
    within 6 km is sea, the nearest coast some 2 km from home. You cannot wade or swim (the shore
    stops you, as at the lakes); no fishing at sea yet.
  - Rivers and waterfalls were left out that night (they came later, at the owner's asking: see
    "Rivers and waterfalls" below). Islands in lakes were left out too (they came later: see "Islands") (the lakes are small, and the boat only tours the home lake).
  - Animals: no CC0 rigged deer or fox could be fetched without a browser, so, as told ("whatever is
    best available"), the fox is made in code like the deer and owl; rigged ones can replace them later.
- **Worlds and carrying (2026-11-22):** seeds as in Minecraft: any text is a seed, the same text
  the same world, a new player gets a random one. The backpack is a real inventory of slots
  (flowers, later tools and other things); bouquets are tied from flowers in it.
- **No winter clothes (2026-11-22):** the owner had the winter costumes removed: the children wear
  their usual clothes all year. (The skating dance now asks for cold country, not winter clothes.)
- **Testing:** run only new or affected tests after a change; full runs when asked, at 4c, and
  before merging to `main`.
  Last full run: 2026-11-22, after the sculpted children were redrawn and VRoid removed: 60 passed, 0 failed.
  Full run 2026-11-23, after rivers, islands, bridges, stones, the new pets and skipper, the sheet extras and the
  performance work: 61 passed, 3 failed, all three since fixed and passing by name: the shrine test assumed no lake
  shore differs from the raw land (rivers now cut their mouths into shores: it skips river mouths); the rod-for-a-
  bouquet test assumed every one of its twelve flower picks took (now it checks each and tries the next flower; it
  had failed about one run in five, the skipper rightly refusing a bouquet short of twelve stems); the seasons test
  timed out once clicking the World button (passed on its own).
- **Planning round (2026-11-21, second):**
  - **Goals:** journals to complete (fish, flowers and places, a page per kind of country) and
    postcards (an album filled by finding kinds of place, taken with photo mode).
  - **Main story:** the owner wants one main story, and a long one (a dozen chapters or more,
    reaching far into the world). Its premise and how it is told are to be decided later; three
    directions were offered (relighting dark lanterns from lake to lake; the girl's postcards
    home; waking a shrine grove in each kind of country) and none chosen. Whatever it is, its
    places must be found by rule from the seed, since every player's world differs.
  - **Seed:** a new player gets a random world, saved with their game; the seed is shown and can
    be shared or entered. (Today the seed comes only from `?seed=` in the address, default 1.)
  - **Release:** the endless world replaces the old valley on the live site only after the new
    characters are in (milestone 6). Until then `main` stays as it is.

## Milestones

Each one leaves the game playable and tested.

| # | Milestone | Done when | State |
|---|---|---|---|
| 1 | **Prepare the code.** Lakes and the places beside them become data that code asks for by position, instead of constants. | The world is bit-for-bit the same (`tools/fingerprint.mjs`) and every test passes. | done |
| 2a | **Endless ground.** Land from a world seed (`?seed=`), drawn in tiles round the camera at five sizes; the painted mountain ring replaced by real far terrain; grass, clouds and birds follow the player; the walk limit removed (steep slopes block instead). The valley's own trees and flowers still stand where they did. | Tile buffers stop growing over repeated 2 km trips (`tests/world.spec.js`); same seed, same land. Smoothness still needs a look on a real GPU. | done |
| 2b | **Trees everywhere.** Each 57.6 m square beyond the valley grows its own trees from the seed; real models near the player, cards further off; the camera, walkers, animals and seasons treat them like the valley's. | A square regrows identically; no tree is dropped for want of a slot; repeated 2 km trips leave the scene's object count unchanged (`tests/world.spec.js`). | done |
| 2c | **Small plants and rocks beyond the valley.** Boulders (with the tree models), and in the squares closest to the player bushes, ferns, mushrooms and drifts of daisies, lupins and tulips. The valley's own build-once plants stay until milestone 4 retires the valley. Picking flowers out there waits for milestone 4 too. | A square regrows identically; nothing dropped (`tests/world.spec.js`). | done |
| 3 | **Kinds of country.** A climate (cold, rain) read from the seed: snowfields and pines in the cold, golden heath with a few birches where it is dry, thick dark-green woods where it is wet, mild meadow between, and rare blossom groves. The ground, grass, trees, boulders and flowers all follow it, and far tiles show it from a distance. | Each kind exists within 2.6 km and grows its own trees; the valley stays mild (`tests/world.spec.js`). | done |
| 4a | **Places from the seed, lakes first.** A grid of places, each chosen from the land and climate round it. Lakes of varied size and shape, each in its own valley: water, reeds, lilies, ducks, jumping fish, fishing; frozen all year in snow country; seen from afar. The save holds seed and position; a list to jump to places. The home valley still stands. | Height is continuous between neighbouring lakes; a lake is the same every visit; water is drawn from a fixed pool (`tests/lakes.spec.js`). | done |
| 4b-1 | **Landmarks that follow you.** Settled lakes (each outranking its eight neighbours, so at least half a kilometre apart) have a kit worked out from the seed and checked against the land: a jetty with the boat and skipper where the shore allows, a campfire with logs, a bench with lawn chairs and path lamps; each turned its own way. One of each object, moved to the nearest settled lake when the old one is well behind. Each place keeps its own state (bench bouquet, boat bouquet, fire). | Home is bit-for-bit unchanged; there and back leaves seats, obstacles and scene objects as they were; a bouquet stays at its own bench across a reload (`tests/places.spec.js`). | done |
| 4b-2 | **Lake life at every lake.** Reeds and lily pads per lake, worked out from the lake and its country and drawn from fixed slots for the three nearest; the ducks, the heron, the frogs and the mist are at the lake you are at (not ducks on ice). | Each lake's are the same every visit; none undrawn; a tour of lakes leaves the scene as it was (`tests/lakes.spec.js`). | done |
| 4c | **The valley goes.** Start beside a lake generated from the seed, with the full set of landmarks. The hand-placed valley, its plants, fences and pebbles are removed. Flowers to pick grow everywhere. Shrine sites are fixed by the seed (one back from the home lake, others in blossom groves); the ground under each is levelled, and the one shrine stands at the site nearest you. Tests go by places found by query. | One full run of the suite. | done (full run 2026-11-22: 42 of 43 passed; the one failure, the untamed cat, was the test assuming the old valley's shore, fixed) |
| 4d | **More to discover, and a backpack.** Build order: (1) backpack, compass and named places, and the random saved seed (done); (2) flowers picked anywhere with a flower journal, fish by country; (3) skating and ice fishing; (4) places to find; (5) places you make; then the places journal and the postcard album. Glowing stone circles on hilltops; a giant old tree ringed with glowing mushrooms; summit cairns with a bench and a view; hot springs in snow country to sit in; pitching your own camp; lanterns lit as trail markers; skating and ice fishing on frozen lakes; fish and rare flowers by kind of country, with a flower journal; a compass and named places. A backpack holds what you carry (rod, creel, flowers, cones, lanterns, tent). | Each place is pure in seed and position and drawn from fixed slots. | done overnight 2026-11-22 (see "How the biomes, buildings and places work"): flower journal, fish by country, skating, places found with a journal and postcards, camp and lanterns; the giant old tree is the enchanted wood's giants ringed with glowing mushrooms |
| N | **Seasons and weather by place** (2026-11-22; see "Plan: seasons and weather by place"). (1) Away from home, lakes are wild. (2) A game year of 8 real days, and each place's temperature through it; warmer regions. (3) Snow, ice, leaves, blossom and flowers from that local temperature. (4) Weather as a pattern moving across the land with the wind, the same for everyone in a world. (5) The World panel says what it is like where you stand; distant storms later. | Pure in seed, position and time; nothing rebuilt as the days pass. | done (see "How seasons and weather work") |
| 5 | **Travelling.** Companions keep up over long distances; finding places again (builds on the compass). | | done: companions come with you when you travel; the journal's places found have a Go button |
| 6 | **New characters and animals.** Starts with one imported model walking, shown to the owner before any action is rewired. New animals by kind of country (deer, foxes, owls) wait for this. | | started: the characters are the sculpted children, redrawn after the owner's character sheets (KayKit and then the VRoid characters were tried and removed by the owner).  Animals: a fox by country added and the deer travel with you, made in code (no CC0 rigged deer or fox could be fetched without a browser) |
| 7 | **Performance on real devices.** A view-distance setting; tuning on a real GPU and a phone. | | view distance setting done; tuned on the owner's own computer, 2026-11-23 (see "Performance"); a real phone not tried |
| 8 | **Water and ways** (planned, not started; each needs new terrain work), cheapest first: an **ocean** (the land formula gains a continent shape; land below the one water level becomes sea, with beaches); **trails** between neighbouring settled lakes, flattened into the ground, with signposts; **islands** in big lakes (needs the boat to steer or to have a second stop); **rivers and waterfalls** (hardest: a river is carved along a route from lake to lake or sea, and the carving must agree across tiles). | | ocean done (coast, islands, beaches, palms, beach huts, ships); trails with signposts done; rivers and waterfalls done (see "Rivers and waterfalls"); islands in lakes done (see "Islands") |
| M | **A map** (asked for by the owner, 2026-11-26): a screen opened with M showing the land you have explored, filling in as you walk, with the places you have found marked. | Explored land is kept per world; nothing unfound is marked (`tests/map.spec.js`). | done (see "How the map works"); its look is for the owner to judge |
| T | **Teleport points** (asked for by the owner, 2026-11-27; the owner took our picks): waystones, standing stones you wake and then travel to from the map; the lists that took you anywhere at once are gone from play. | Stones are fixed by the seed and change nothing of the land; a woken stone stays woken per world (`tests/map.spec.js`). | done (see "How travelling works"); the stone's look is for the owner to judge |
| L | **Seasons by latitude** (planned 2026-11-27, not started; see "Plan: seasons by latitude"). The endless world in lands 12 km north to south, each pole, equator, pole; the kind of year a place has follows its latitude, and the two halves of a land are half a year apart. | Pictures agreed by the owner before the build; every kind of country still findable; one full run of the suite; speed checked on the owner's computer. | built 2026-11-28 (see "How seasons by latitude work"); speed on the owner's computer not yet checked |
| W | **A world worth looking at** (planned 2026-11-28; see "Plan: a world with places in it"). Oceans, continents and islands; regions each with a heart, a composed place like Stillwater Meadow; each biome's own look after the owner's six pictures; rivers that grow and real waterfalls. | Pictures agreed by the owner before each change to the land; all the changes to the land shipped as one. | begun: the waterfall's look; continents and islands; harbours and passages |
| 9 | **The main story** (premise chosen 2026-11-30, see "Plan: the main story"; how it is told still to be decided with the owner). Long: a dozen chapters or more. Its places are found by rule from the seed. | |

## Rules for milestone 4

- **A site grid, not just lakes.** One pure query (`sitesNear`, `nearestSite(kind)`) over a
  jittered grid; a site's kind is chosen from the terrain and climate at its spot. New kinds of
  place are then data, not new machinery.
- **Height stays continuous.** "Nearest lake" switches abruptly and a lake's basin reaches 7.5
  radii: space lakes so the switch falls outside both basins, or blend the basins of all nearby
  lakes. Check by sampling height along lines between neighbouring lakes.
- **`lakeAt` stays cheap.** It runs for every tile vertex and tree candidate: cache lakes per
  grid cell and exit early.
- **Plants keep off sites.** `growSquare` and `growSmall` ask for nearby sites, so nothing grows
  through a jetty or a fire.
- **Anchors move only when safe**: out of sight, nothing in progress. After a move, rebuild what
  caches positions (the grass map knows where the jetty and bench are; obstacles; shadows).
- **Water from a small fixed pool** of meshes, one material each with shared uniform objects.
  Ground below the water line is tinted on far tiles so distant lakes are not brown holes.
- **Per-place state** lives in the save under the place's id (grid cell and kind); the single
  bench, fire, boat and skipper load the state of the place they are standing at.
- **One water level** (0) everywhere, so an ocean (milestone 8) can share it.

## Rules for the generator

- **Pure functions.** Ground height, biome and where lakes and landmarks are must depend only on
  (seed, position): never on the order things were built in, and never on where the player has
  been. The shared layout random stream (`rng`/`rand` in `core/math.js`) cannot be used for
  anything placed per tile; each tile gets its own seeded stream.
- **Sites on a jittered grid.** Lakes sit one per coarse grid cell (or none), found by looking at
  the neighbouring cells of a position. `lakeAt(x, z)` in `core/shape.js` is the one place that
  changes.
- **Landmarks are singletons that move.** There stays one jetty, one boat, one shrine and one
  campfire object; each belongs to the nearest site of its kind and is moved when the player
  comes within reach of another. Sites of one kind are spaced wider than the view distance.
  `landmarksOf(lake)` already works these places out for any lake.
- **Water per lake.** One water mesh per nearby lake, its outline passed as uniforms
  (`lakeShape`, `lakePhase` in `world/water.js`).
- **Walking by slope.** `walkable` caps height at 18 m and distance at `WORLD_LIMIT`; both go.
- **No hitches.** Tiles are generated inside a per-frame time budget (or in a worker), or the
  Auto quality setting will mistake them for a slow device.
- **Far from the origin.** Teleport 20 km out and look for jitter in the grass and water before
  deciding whether the world must be re-centred on the player.

## What still assumes one valley

Found while preparing milestone 1; each line is work for the milestone named.

(All of the list below up to "Far from the origin" was dealt with by the end of milestone 4c;
it is kept as a record of what the change touched.)

**Centred on the origin (milestones 2c and 4)**
- `world/vegetation.js`: the valley's trees (within 155 m of the origin, denser further out), its
  rocks and its flower drifts.
- `world/kitplants.js`, `world/wildflowers.js`, `world/shrine.js`: placement loops bounded by
  distance from the origin.
- `world/wilds.js` leaves a hole of 155 m round the origin for the valley's own trees
  (`WILD.valley`); milestone 4 closes it.

**Built once (milestones 2c and 4)**
- Everything planted in `main.js` "Build the world" except the trees runs once, in an order that
  fixes every position, from the shared layout stream.
- `instancedChunks`/`instancedVariants` in `core/materials.js` add meshes that are never removed.
  Streamed things must use fixed slots that are refilled, as `lodSet` (with `capacity`) and the
  tree cards now do: nothing is allocated or disposed while you walk.

**Far from the origin (milestone 5)**
- Shader hashes are wrapped (`mod`) in the ground and grass so they stay random far out; the wind
  hash in `addWind` (`core/materials.js`) is not yet.
- Ground textures are sampled by world position: about 20 km out their coordinates lose precision.
  If that shows, re-centre the world on the player.

**One lake (milestone 4)**
- `world/water.js`: one disc of radius 48 at the home lake.
- Built round the home lake: the path, lamps and fences (`world/props.js`, `world/kitprops.js`),
  reeds and lily pads, mist sprites (`systems/weather.js`), the heron's spots
  (`features/wildlife.js`), the animals' homes (`characters/animals.js`), the boat's circuit
  (`characters/boat.js`), the girl's home (`features/friend.js`), the skating spots
  (`features/icedance.js`).
- The single-lake names in `core/shape.js` (`LAKE`, `lakeR`, `lakePoint`, `SPAWN`, `dockStart`,
  `dockDir`, `DOCK_Y`, `FIRE_SPOT`, `BENCH_SPOT`, `chairSpots`, `onDock`, `nearReserved`).

**Tests (milestones 2 to 4)**
- The specs teleport to valley spots through `window.__meadow.geo`. They need a fixed `?seed=`
  and spots found by query ("the nearest jetty").

## Character and animal models (checked 2026-11-21, for milestone 6)

- Quaternius (the author of the nature models, all CC0) publishes the **Universal Animation
  Library**: animations on one shared humanoid rig, in glTF among other formats. Library 1 has
  120+ (walking in eight directions, jog, sprint, crawl, swim, sitting). Library 2 (January 2026)
  has 130+ more, including fishing and farming; its free "standard" version is about 70% of the
  set, and whether fishing is in the free part was not confirmed. Character bodies come from his
  separate CC0 character packs on that rig.
  https://quaternius.com/packs/universalanimationlibrary.html ,
  https://quaternius.com/packs/universalanimationlibrary2.html
- KayKit's Adventurers characters (CC0, glTF, 75 animations) are an alternative; no sit or
  fishing animation was confirmed in them. https://kaylousberg.itch.io/kaykit-adventurers
- No pack found covers the waltz, the skating dance, holding hands or petting: those are rebuilt
  by blending pack animations with hand adjustments, or simplified.
- Animals: a CC0 Quaternius set has an animated wolf, dog, cat and eagle
  (https://opengameart.org/content/animated-animales-low-poly). No CC0 deer or fox was confirmed
  (the ones found are paid).
- The owner will probably have to download the packs (itch.io or quaternius.com). First step is
  unchanged: one imported character walking in the world, shown before anything is rewired.

## What the children do today (the list a new model must cover, milestone 6)

Walk, run, idle, sit (bench, chairs, logs, boat), lie down to stargaze, fish (charge, cast, reel,
strike), pet an animal, throw bread and fish, carry a bouquet, hold hands and walk together, a
16-bar waltz with joined hands, a skating dance on ice, four emotes (wave, cheer, sit, dance),
changing facial expressions, winter clothes, hair and a backpack that lag behind the body.
An imported model only has the animations its pack ships, so some of these will be simplified
or dropped once a pack is chosen.

## How the ground works (milestone 2a)

- `core/shape.js` `height(x, z)` is the land: meadow, rolling hills and mountain ranges from noise
  shifted by the seed, held back in a basin round each lake, with the lake's bowl and path cut in.
  `heightAt` reads the drawn tiles where they are loaded and falls back to the formula, so game
  logic is right whether or not that ground is on screen (the tests tick without drawing frames).
- `world/terrain.js` keeps a quadtree of tiles round the camera: 48 x 48 cells each, 57.6 m wide
  at the finest (1.2 m cells) and doubling four times to 921.6 m. `updateGround` picks what shows;
  `pumpGround(ms)` makes queued tiles nearest first within a time budget; `settleGround` makes
  everything now (at load). Buffers are pooled. `window.__meadow.ground` exposes these to tests.
- The ground has its own haze (`groundU.haze`): it never fades out completely, so far mountains
  show as pale shapes; fog, rain and snow push it back to full.
- `world/grassfield.js` keeps a 144 x 144 map of height and "grass grows here" round the camera
  and shifts it as the camera moves.

## How the landmarks work (milestone 4b-1)

- **Made once, then placed.** `world/props.js` (jetty, bench, chairs, lamps), `features/campfire.js`,
  `characters/boat.js` and the bench bouquet in `features/flowers.js` build their objects once and
  put them where the landmark spots are; each registers a function in `hooks.anchor`
  (`core/state.js`) to place them again. Seats and obstacles are objects kept by their owner and
  updated in place, never re-pushed.
- **The spots move.** `anchorTo(lake)` in `core/shape.js` re-points the single-lake names (`LAKE`,
  `lakeR`, `lakePoint`, `DOCK_A`, `DOCK_Y` are `export let`) and writes new numbers into the same
  `{x, z}` objects (`SPAWN`, `dockStart`, `dockDir`, `FIRE_SPOT`, `BENCH_SPOT`, `chairSpots`).
  `landmarksOf(lake)` works them out, turned by the lake's `turn`.
- **Settled lakes.** `settledCell`: a lake is settled if its rank (a hash) beats every lake in the
  eight squares round it; the home lake outranks all. `kitOf(lake)` (lazy, kept on the lake)
  decides `{ dock, fire, bench }` and tries ten turns for one where `jettyFits`: root on dry land,
  deck over water, the boat's whole tour afloat. No jetty on frozen lakes.
- **What a lake lacks is parked.** Its spots are put at `PARK` (400 km off), so `onDock`, seats,
  obstacles, actions and lamp light all answer "not here" with no special cases. `KIT` says what
  the anchor lake has; the boat is hidden and circles its parked mooring.
- **Plants keep clear by a pure rule.** `clearingAt`: no wild tree or boulder within 1.95 radii of
  a settled lake, whether or not the landmarks are there, so a square always regrows the same.
- **The chooser** (`systems/anchor.js`, called from `tick`): moves the landmarks when you are
  idle, the old lake is 280 m behind and another settled lake is 60 m nearer; at once on arriving
  by the Places list and at load. It swaps per-place state: `store.places[id]` holds a place's
  bouquets and fire while the landmarks are elsewhere; `store.benchBouquet`/`boatBouquet` are
  always the current place's, named by `store.anchor` (so old saves and features work unchanged).
- A lake's bowl is wider, in radii, for small lakes (`lake.bowl`), or they lie in a pit.
- Still at the home lake only: the pine cones and the deer. The animals' homes, the girl's and
  the snowman's spot are given from the jetty, so they turn with the lake's arrangement.

## How worlds, the backpack and the compass work (milestone 4d, step 1)

- **Which world.** `systems/save.js` picks the seed as the save loads: the address's `?seed=`,
  else the world last played (`store.seed`), else world 1 for a save from before worlds had
  numbers, else (someone new) one at random from 2 to 4294967295. As in Minecraft a seed can be any text
  (up to 64 characters): a whole number is that seed, other text is turned into one (FNV-1a), the
  same text always the same world; the text is what is shown and shared (`store.seedText`), the
  number is what the land is made from (`store.seed`, the key of `store.worlds`). The land is made
  with 32-bit arithmetic, so every seed up to 4294967295 is a world of its own. `core/shape.js`
  reads it from there.
  A shared link switches your world: nothing is lost, because what belongs to a place is kept per
  world: `where`, `places`, `anchor`, `benchBouquet` and `boatBouquet` are put away in
  `store.worlds[seed]` when you leave a world and brought out when you come back. What you carry,
  your pets, bonds and journal go with you. "Start over" forgets everything and begins in a new
  world. The World panel shows the world's seed, copies a link to it, goes to a world by any seed
  typed in, or to a new one at random.
- **Tests and tools** play world 1 unless they ask for another (`tests/helpers.js` adds `seed=1`;
  `tools/fingerprint.mjs` too). `tools/seeds.mjs random 30` checks thirty worlds a new player
  could get; 42 worlds so far (1 to 12 and 30 at random) all start well. If none of the home
  lake's sixteen ways fits a jetty, `kitOf` tries 64 ways between them (never needed so far).
- **Backpack** is an inventory (`systems/pack.js`, owner's decision 2026-11-22): 24 slots, the
  one record of what you carry (`store.pack`, goes with you from world to world). An item is
  `{ uid, type, key, n, list }`; things of one type and key stack (flowers by kind up to 32, each
  keeping its colour; fish by species, each keeping its length, still 8 fish at most; pine cones
  up to 16); the rod and bouquets take a slot each. Features add their kinds with `itemKind()`
  (name, stack size, picture from `ui/icons.js`, whether it can be held). The grid (`ui/backpack.js`,
  I or the menu) shows each slot; choosing one says what it is and offers what can be done with it
  (`packActions`); slots can be dragged to swap. Save version 3 moved the rod, the creel's fish and
  the cones in; a bouquet held in the hand in an older save becomes a held bouquet.
- **Flowers and bouquets** (owner's decision): picked flowers go into the backpack. A bouquet is
  tied there: put flowers aside one at a time, or "Tie a mixed bouquet" (up to 12, one of each kind
  in turn); the new bouquet is held, and drawn in the figure's hand. G by the skipper, your friend
  or the bench gives the held bouquet (or the first one in the backpack). With flowers but no
  bouquet there, a prompt says to tie one first. A full backpack shows "Backpack is full" and
  picks nothing.
- **Compass** (`ui/compass.js`): north is -z, as the sky has it (the sun rises at azimuth 65°,
  +x a little toward -z, and is due south, +z, at noon). The strip shows the half of the horizon
  you face, from the camera. Up to four named places are marked, chosen twice a second: the home
  lake, the nearest shrine, the nearest settled lakes; where two lie the same way the farther
  shows only its dot. Shrine sites have names by rule from where they are (the home one is named
  after the home lake). Coming to a lake, or within 40 m of a shrine, shows its name.

## Plan: seasons and weather by place (decided 2026-11-22, built the same night)

> **Overturned 2026-11-28.** The owner: "remove the season concept, season will be fixed for places". The year no longer turns: see "The year does not turn" below. What follows is kept as the record of how it was and of the engine, which is still in the code and can be held at a season for a look.

**What is wrong today.** One season for the whole world, from the calendar or picked: in winter every
lake freezes, snow covers everything and flowers go everywhere; walking never changes the season.
One weather state follows you everywhere, changing on a timer by a table of what follows what, the
same on the heath as in lush woods; it snows only because the season says winter.

**1. Wild lakes away from home.** Only the home lake is settled: its jetty, boat and skipper, fire,
bench, chairs, lamps and worn path stay (the rod trade, the boat tour and the campfire need them).
Every other lake has no path, clearing or landmarks. The code that moves the landmarks from lake to
lake and keeps each place's own things is switched off, not deleted (settlements may come back
with a story). The Places list and the compass still name lakes. Tests about landmarks at other
lakes are retired or rewritten.

**2. The year and local temperature.** The time of year is a smooth phase, the same for every player
at the same real moment: the real time (UTC) divided by 8 days. Picking a season in the World
panel sets the phase (for photos and tests). Each place has a yearly mean temperature (from its
climate and height: the felt height already in use) and a seasonal swing (larger inland and in
cold country, smaller near water). Its temperature on a day is the mean plus the swing times a
yearly curve. **Warmer regions**: the climate's cold field gains a warm side, far from home: warm
and wet is evergreen lush country, green all year; warm and dry is Mediterranean, golden in
summer drought and green in winter rain (the opposite of the cold country's rhythm).

**3. Season effects from local temperature.** Snow cover where it is below freezing and moist; lake
ice only after some weeks of cold (the temperature a while back), so ice lags the first frost and
lingers into spring, each lake its own; leaves turn as it falls through about 10 degrees and drop
below about 3, earlier up high and in the cold; blossom as spring warms through about 8 degrees,
later up high (about 4 days per 100 ft is the rule of thumb); flowers where it is warm enough and
not in summer drought; grass browns in the cold and golds in drought. The ground and grass carry
each spot's mean and swing, and the shader works out the day's look from a phase uniform, so
nothing is rebuilt as the days pass; trees are recoloured now and then from their own local
phase; each nearby lake's water sheet gets its own ice. Skating, ice fishing and the ice dance go
by the lake's own ice. The home lake must still freeze in midwinter (the skipper's pine cones,
the skating dance).

**4. Weather moving over the land.** A field, a function of position and real time (UTC) and the
seed, so all players in a world share it: broad cloud noise drifting with a prevailing wind from
the west and slowly changing as it goes; rain where it is cloudy enough, more readily in wet
country and on slopes facing the wind (less in their rain shadow); snow instead of rain where the
local temperature is near freezing (so summer peaks get snow showers); storms mostly on warm wet
afternoons; fog of a morning in low ground and over lakes, where cold air pools. You feel the field
where you stand, blended as you move: you can walk out of the rain, or watch a storm come in.
Picking weather in the World panel overrides it where you stand; Auto is the land's own.

**5. Then.** The World panel says what it is like where you stand ("Here: early spring, light
rain"); dark skies and rain curtains in the direction of a far storm come after.

## Plan: a fantasy world of biomes (decided 2026-11-22; most built overnight, see the next section)

The owner shared a mood board of twelve biomes, saved as
[reference/biomes-moodboard.png](reference/biomes-moodboard.png) (a guide to the look and variety,
not art to copy): Verdant Plains, Enchanted Forest, Cherry Blossom Valley, Snowy Highlands,
Crystal Caverns, Golden Desert, Volcanic Wasteland, Floating Islands, Coastal Isles, Mystic Swamp,
Windy Cliffs, Aurora Tundra. Owner's decisions:
- **A fantasy world.** All twelve come in, fantasy ones included. Natural laws still shape the
  ordinary land (climate, treeline, snow, erosion); the fantasy is layered on top, by rule.
- **Buildings that match their place are welcome:** a castle on a highland crag, ruined arches on
  the plains and in the desert, pagodas in the blossom valley, huts on stilts in the swamp, a
  windmill on the windy cliffs, beach huts and ships on the coast, a sky city on floating islands.
  What stays out is the out-of-place: lamps, benches and jetties at wild lakes (decided earlier).
- **Made in code, not downloaded:** models are built in three.js from code, as the shrine, the
  great cherry (world/blossomtrees.js), the flowers (world/detail.js) and the children already are,
  using the techniques studied in Lumen Isles (the webgl2-world-kit skill: cut-out leaves in the
  shader, glow, waterfalls, a cloud sea, particles, bloom), adapted to three.js r128.
- **Order:** ours to choose (below).

**How biomes are chosen (as Minecraft does).** A few broad fields of (seed, x, z) that also shape the
land, so landform and biome always agree: temperature (with the warm side from the seasons plan),
moisture, continentalness (sea, coast, inland; with the ocean), ruggedness (plains, hills, cliffs,
mountains), and a rare "wonder" field for the fantasy places. A table of biomes, each a region of
those fields, blended at the edges. Each biome is one entry in a registry: its ground colours and
textures, its plants (kinds, density, spacing), its rocks, its small things, its structures (by
site), its ambience (particles, fog, sky tint, glow at night, sounds) and its weather leanings.
Existing country (meadow, heath, lush woods, groves, snow, taiga, tundra) becomes entries in it.

**How things are made.** A kit of generators, each seeded so every copy differs a little: trees by
kind (giant old trees, willows, palms, wind-bent pines), cacti, crystals, glowing mushrooms and
lotus, rocks, arches and mesas; and building parts (walls, towers, roofs of several styles,
arches, stairs, stilts, sails, windmill sails) assembled into structures. Built once per variant,
merged, drawn from fixed slots like the plants (or set down whole like the shrine); far ones as
cards or simplified shapes. Glow uses the existing night-glow and bloom. Structures stand at sites
fixed by the seed, on ground levelled for them (the shrine's method), kept clear of plants.

**Order** (foundations first, then quick wins, then new kinds of land, the hardest last):
1. **Foundations:** the biome fields and registry (existing country moved into it), the warm side
   of temperature, and the generator kit with its first pieces.
2. **Seasons and weather by place** (planned above), now reading the biome fields.
3. **Glow and sky:** Aurora Tundra (northern lights over cold country, ice shards on frozen lakes),
   Enchanted Forest (rare old-growth: giant trees, hanging moss, glowing mushrooms and small
   crystals, fireflies), Cherry Blossom Valley (petals drifting across the valley, pagodas).
4. **New climates:** Golden Desert (wind-shaped dunes, cacti, sandstone mesas and arches, ruins,
   heat shimmer), Mystic Swamp (shallow pools, willows, mist, glowing lotus, huts on stilts),
   Verdant Plains (open grassland, lone trees, a castle on a hill, ruined arches).
5. **New land shapes:** rivers and waterfalls; Windy Cliffs (stepped plateaus and sheer drops, a sea
   of cloud below as in Lumen Isles, wind-bent trees, a windmill); Snowy Highlands (cliffs, frozen
   waterfalls, an ice castle).
6. **The sea:** Coastal Isles (ocean, beaches, clear shallows, palms, sea arches, beach huts, ships).
7. **Fire:** Volcanic Wasteland (a volcano cone with a crater, dark basalt, glowing lava channels
   you cannot walk into, ash and smoke, a ruined aqueduct).
8. **Wonders:** Floating Islands (rock islands with waterfalls pouring off, a sky city; a way up to
   be designed: wind currents, a glider, or stepping stones) and Crystal Caverns (the ground is a
   height map, so no real caves: open crystal grottos, and cave mouths leading into a separate
   interior).

**Risks.** Code-made buildings must reach the mood board's charm in the game's low-poly style: show
the owner each new kind of piece early. Draw cost: biome edges, glow and far structures need
budgets checked on the owner's machine. The scope is many milestones; each lands playable.

## How the biomes, buildings and places work (built 2026-11-22, overnight)

- **Biomes** (`core/biome.js`, functions in `core/shape.js`): `biomesAt(x, z, h)` gives desert,
  swamp, enchanted and volcanic weights from the broad fields (temperature with its warm side,
  moisture, ruggedness `rangeAt`, the rare `wonderAt` field: two kinds of pocket, a and b), none
  within about 450 m of home. The ground carries them in a `look` vertex attribute and shows rippled
  sand, dark peat, blue-green moss with glowing specks at night, black rock with lava cracks (no
  snow lies on it). The grass keeps off sand and thins in the swamp. The wilds: no woods in the
  desert, giants (a new family grown in code, 1.7 times the size) in the enchanted wood, willows (also
  new) in the swamp; `growBiome` per near square gives cacti, crystals, glowing mushrooms, still
  pools and lotus (`world/biomethings.js`, made in `world/makers.js`). Fish by country
  (`features/fishing.js countryOf`): the old fish lean to their country, and five new ones live only
  in theirs (Arctic char, desert pupfish, bowfin, moonlit glowfin, ember carp). In world 1 within 6 km:
  desert about 6% of the land, swamp 3%, volcanic 2%, enchanted 1%.
- **Sky**: the northern lights over cold country on clear nights (`world/sky.js auroraSky`);
  petals drift in blossom groves; fireflies in the enchanted wood in any season.
- **Building sites** (`SITE_KINDS` in `core/shape.js`): one or none to a square of each kind's
  size, each kind by its own rule, on ground levelled for it (`height()`), clear of lakes, shrines
  and the start, and kept clear of plants (`clearingAt`): pagodas (blossom groves), castles (mild
  hilltops), ruins (plains; sandstone in the desert: `world/ruins.js`, each made for its own site
  from its number, stone by stone, and fitted to its ground: an arcade of one to three arches,
  round or pointed; a colonnade in one row or two; a broken wall with windows, a door, a gable or
  a corner of its room; a round or square tower fallen on one side; a keep, a wall with a tower at
  one end or both. Each stone its own shade, out of true, a painted face with relief (pits, cracks,
  lichen), moss on its top; ivy down the walls, grass at their feet, fallen stones in the grass.
  The stones laid on the ground reach down into it where it falls away, the rubble and grass lie
  on the slope; walls and columns stay within 7.5 m of the middle, inside the trails' ring at
  8.5 m. Made as a ruin comes within 420 m, 3 to 60 ms and 1.3k to 5.6k triangles, and let go
  when it is left behind; `tools/ruin-view.mjs` shows them, 2026-12-05), stilt huts (swamp), windmills (open rises),
  stone circles (hilltops, runes glow at night), summit cairns (with a bench), hot springs (snow
  country, steaming, to sit in), ice castles (snowy heights), crystal grottos (a basin sunk 6 m, in a
  wonder), floating islands (a wonder in the hills: an updraft lifts you onto the main island, its
  edge stops you, glide back down from its middle), and the volcano (a 160 m cone with a crater and
  a lava lake, raised in a volcanic wonder, smoking). World 1 within 5 km: 17 ruins, 14 springs, 12
  cairns, 10 windmills, 9 castles, 9 pagodas, 8 ice castles, 4 grottos, 3 stilt huts, 3 floating
  islands, 2 stone circles, 2 volcanoes. Buildings are made in code (`world/buildings.js`), a few
  variants each, copies sharing their geometry, set down at the nearest sites (`world/landmarks.js`),
  with blockers round their footprints and seats where there are seats.
- **Places found** (`features/places.js`): coming within reach of a lake, a shrine, a building or
  your camp finds it (per world, `store.found`); the journal lists them with a Go button (that is how
  you find places again: milestone 5); a photo near one also makes a postcard for the album (the last
  30, in the journal). When you travel, your friend (walking with you) and following dogs come too.
- **Places you make** (`features/camp.js`): the backpack starts with a tent and 8 lanterns. Pitch the
  tent from the backpack (one camp a world, on the compass and in the journal); set lanterns down to
  mark a trail (they glow at night) and pick them up again (E).
- **Skating**: on ice you gather speed and glide on (`characters/player.js`). Ice fishing was there.
- **Trails** (`trailAt`, `trailEndsNear` in `core/shape.js`; milestone 8): each place (the home lake,
  the shrines, the buildings) is joined to its nearest neighbour within 1.4 km by a worn path that
  wanders a little and keeps off lakes; bare earth on the ground, no trees or grass on it. (The
  signposts that stood where a trail leaves a place, `world/signposts.js`, were taken away at the
  owner's word, 2026-12-05.) Islands in big lakes were left out (the boat only tours the home lake).
- **Verdant plains** (`plainsAt`): broad, mild country, neither wet nor dry, out of the hills; the
  land there lies flatter and the woods thin to lone trees. About 7% of world 1's land.
- **Windy cliffs** (`cliffsAt`): in mild foothills the hills rise higher and step into plateaus about
  16 m apart with steep risers (`terrace` in `land()`), kept below the snow; standing high in that
  country you see a sea of cloud drifting in the valleys below (`world/cloudsea.js`, one soft
  layer at 26 m following the camera). Windmills take to the cliffs. About 4% of world 1's land.
- **Flower journal**: each kind picked, how many, and the country where first found.
- **View distance** (Settings): near (about 0.7 km of land), medium (1.4 km), far (2.3 km).
- **Characters** (decided 2026-11-22): the owner turned KayKit down, then had VRoid's seven sample
  avatars tried, and finally removed them ("Remove Vroid"). You and your friend are the sculpted
  children (`characters/kid.js`), reshaped after two character sheets the owner supplied: an oval head
  on a neck, big eyes with a two-tone iris and lids, a face that stretches when smiling, tapered brows;
  baggy trousers with rolled cuffs, chunky sneakers, a hood, a backpack. Hair is a few big, separate
  flame-shaped pieces with dark edges (a width t^a (1-t)^b with a belly, its width shifted to one side
  of a spine that curves once, tightening to the tip), turning one way round a whorl on the crown;
  every loose piece is a weight on its own spring, lagging, hanging, and kept out of the head, the
  shoulders and the hood. Cloth, hair strands and the iris have detail drawn by the shader and faded
  by its size on screen (an idea from the film crimson-loong; its code was not used). No settings
  choice of character.
- **From the character sheets, the rest** (2026-11-23): standing still a while, the children put their
  hands in their pockets as the sheets draw them: the boy's sink into his trouser pockets at his hips,
  the girl's into her hoodie's front pouch (its depth made to take them; her arm angles were solved for
  her hands to land inside it). And little marks pop up beside the head with each expression, as the
  sheets draw them (`characters/marks.js`): yellow dashes for joy, hearts for love, sparkles for
  wonder, "?" when thinking, red strokes when worried, a dark scrawl when cross, a tear-drop when sad,
  "z"s when sleepy; each bobs and fades in about 2.4 s, not again within 1.2 s, two made up front per
  head so the scene holds the same whatever faces are pulled.
- **The children's faults, and the backs of their heads** (2026-12-24, the owner: "start with the faults and
  back of the head"): you see your own child mostly from behind, and from there his hair stopped high on the
  skull and left a bare round head on its neck. The hairline (`hairline` in `characters/kid.js`: one line, shared
  by the cap and the locks) now drops behind the ears to the nape. His hair comes down to the collar in eight
  flames; hers is swept up from there to the bun, each tress going the shortest way over the head, with four short
  wisps hanging below. The ears still show from behind and the neck from the front. The faults:
  - standing still, her arms went through her body on their way to the pouch, so she had none. They now turn at the
    shoulder and lie beside her, the hands going in at the pouch's two ends (every other pose takes the turn out);
  - the trousers came out through the hem of his jacket, her hoodie and the skipper's coat: now narrow at the hip
    and baggy from there down;
  - her hair ended in square cuts, which stuck out over her face when she ran: the ends are round and start inside
    the scalp, and the bun's coils sink into the knot. The loose strands on her crown and bun, which showed as stubs,
    are gone. Her tresses are made of their tops alone, cut twice as fine for the same count, and where the inside
    of one shows past its edge the shader draws it in shade;
  - his front tuft stood straight up with its dark underside showing, like a horn: now three pairs of cowlicks, a
    long and a short one each, that bend over and come to a point, as light underneath as on top;
  - the backpack's straps, whose cut ends then showed at the hem, go round under the arms to the pack.
  About as many triangles as before (138,000 for him, 147,000 for her).
- **The children's outline** (2026-12-24, the owner: "start with the body outline"): square shoulders, pipe-like arms
  and legs that touched made one block, as wide at the shoulders as at the shins. The outline was measured off the
  owner's sheets, height by height, and both children built to it: shoulders sloping from under the hood, sleeves narrow
  at the top and full over the cuff, the jacket and the hoodie fullest just above the hem, trousers lying loose on a
  turned-up cuff with the sock showing, low sneakers, the feet a hand's breadth apart with the toes turned out. A few
  big folds, each put in its place (dents over a cuff or a hem, creases at the elbow and the knee); drawn as waves they
  came out as rings.
  - `core/sculpt.js` gained `tube` (one skin of cloth through rings), `ribbon` (a strap or a lace laid on a surface; as
    a layer of the sculpture it is thinner than the cells, and torn), `join` and `flipped` (one arm and one leg are made,
    the others are their mirror images), and clean corners where three colours meet;
  - the seat of the trousers turns with each thigh by degrees, in the shader (`hipped` in `characters/kid.js`): rigid, it
    stood out behind a leg that swung forward, like shorts;
  - the arms are 36 cm from shoulder to hand, as drawn, not 49, so every pose that touches something was fitted again:
    his hands go into his jacket's pockets (not his trousers'), hands lie on the thighs when they sit and on the tummy
    when you watch the stars; climbing, gliding (the wing higher, clear of the hair), waving, cheering, and the
    journey's look-out, thinking and stretch. The bouquet is in the hand, in front of the chest. Petting puts the hand
    on the animal's own head (`reach` in `characters/couple.js`, whose shoulder now gives up to 4 cm);
  - in both dances the pair stand 5 to 9 cm nearer so their hands meet; their hair stays 3 cm clear or more;
  - the skipper is made of the same parts, and now has both hands on his pole; the inline skates fit the smaller shoe,
    their straps round the ankles.
  Triangles: 156,000 for him, 155,000 for her, 56,000 for the skipper. The pair cost the graphics chip about 0.1 ms a
  frame more (5.4 and 5.5 ms at 1080p on the owner's computer), and are built a little sooner.
- **The children's colour in shade** (2026-12-24, the owner: "start with the colour in shade"): turned from the sun, their
  skin went olive and their hair near black, beside a copper streak wherever the sun touched it. In shade only the sky and
  the grass lit them, at about a third of the sun's strength and tinted green. The owner's sheets paint shade as a deeper,
  warmer tone of the same colour, nearly as bright. So in shade (`soft` in `characters/kid.js`):
  - a surface deepens toward its own colour, and gets a share of the sun's light back, as if off the ground about it: less
    on the side turned away, so the face stays round; less from a weak sun, so night keeps its dark. That light is half
    bleached: the desert's sun turned their faces orange;
  - skin, hair and cloth each have their own amounts (`SHADE`; a sculpture tells them apart by the vertex's kind);
  - hair takes no shadows, so under a tree it had stayed sunlit over a shaded face. It now asks whether the sun is hidden
    by anything more than 1.2 m off, and darkens with the rest of the child.
  The forehead, as hue and brightness out of 100, before and now: against the sun 39, 49 and 26, 82 (in the sun 33, 100);
  under a tree the same 39, 49 and 26, 78; in snow country 274 (violet), 47 and 4, 75; at dusk 31, 39 and 22, 53; at night,
  against the moon, 36, 29 and 28, 34. Hair from behind, in shade: brightness 14 and 28. In the swamp they stay greenish:
  that is the swamp's own colouring, over everything. The skipper has the same shade.
  It costs about half a millisecond a frame on the owner's computer (the pair from where you play, at 1080p: 5.2 ms before,
  5.6 to 5.8 now). A second whole shadow lookup had cost 1.4: the far shadow is read at 4 points, not three's 16 (`FAR`),
  and three's own is left out on the side turned from the sun, where no sunlight falls (`LIGHTS`). To time two versions of a
  shader in one page, give each its own `customProgramCacheKey`: named alike, one renderer draws both with the first's.
- **The children's faces from the side** (2026-12-25, the owner: "start with the face from the side"): from the side the face
  was one smooth curve from brow to chin, with no nose, and the eyes, brows and mouth were thin pieces hanging in the air
  before it. The line of the face was measured off the owner's sheets, height by height, and both heads built to it
  (`headField` in `characters/kid.js`): a straight forehead, a dip between the eyes, a small round nose turned up a little,
  the lips under it, a chin nearly under the brow and a flat jaw. It had been up to 3 cm off that line; now it is within 5 mm.
  - the face is drawn on the head's own skin, in its shader (`FACE`), straight from the front, each shape from the distance
    to its edge: so nothing can stand off the face, its edges are clean at any distance, every expression stays, and a child
    takes 29 fewer draws (15 for him, 18 for her);
  - the eyes lie in shallow sockets, 2 cm at the deepest, beside the nose, and so stand behind the line of the face;
  - the front, which the owner had accepted, is the same but for a soft nose. Lit by the full relief it got a ridge between
    the brows and a hard nose, so the light sees less than half of it (`shade` in `sculpt`);
  - the nose alone was a beak: the lips had to come forward with it;
  - the ears' hollows are carved (they were loose pieces too), and her two long locks lie closer to the head: in the same
    place from the front, clear of the eye from the side, as in her sheet;
  - `core/sculpt.js` gained `size` (short edges on a small feature, long ones elsewhere), `hide` (no triangles under the
    hair) and `shade`;
  - the skipper has the same head, so his round nose is now part of it (`nose` is its size) and his moustache bends back
    round the lip.
  Triangles: 149,000 for him, 146,000 for her, 52,000 for the skipper. From where you play it costs the graphics chip
  nothing that can be measured (the pair 5.8 ms a frame at 1080p on the owner's computer, before and now), close up 0.2 ms;
  a child takes as long to build as before, within 50 ms (just under a second).
- **Her own shape** (2026-12-25, the owner: "start with her own body shape"): she had his body in other clothes, and as black
  shapes the two differed by only 3% of their area below the neck. On the owner's sheets it is 10 to 13%. Now it is 9% from
  the front and the back, 14% from the side, 11% half turned. One skeleton as before, so every pose and dance fits both; the
  clothes round it are cut twice (`TOPS` and `LEGS` in `characters/kid.js`), and a child's spec names its cut (`build`):
  - he is broad at the shoulder and the chest, as he was;
  - she is a bell: narrow, sloping shoulders, and a hoodie and sleeves that widen all the way down, the sleeves fullest where
    they hang over the cuff; jeans that fall straight and wide into a deep turn-up over the shoe (they had been drawn in above
    it, like his); smaller shoes;
  - her pack is her own (`schoolBag`): a small domed school bag lying close to her back, with a piped edge, a pocket with two
    zip pulls and her cat, where she had his satchel in pink. His is unchanged.
  Triangles and draws as before (146,000 and 17). A child in a winter coat no longer builds the pack it hides (two draws
  fewer for the skipper and for the two in their skating clothes).
- **Two forms of every sculpted figure** (2026-12-25, by the owner's rule that good machines get the full look and weak ones a
  cheaper one). A child is 146,000 triangles, drawn twice, into the picture and into the shadow. Now:
  - points are shared. Where a sculpture is cut at its colour borders every triangle had points of its own (278,000 a child);
    now a point is made once for each colour that meets there (85,000). The same picture, and a child is made in 0.6 s, not 0.85.
  - each has a lighter form over the same points (`lighter` and `twoForms`, `core/sculpt.js`): cells of two edge lengths, colour
    borders and small pieces kept, about a quarter of the triangles; a lock of hair gives its own (every second row). The shadow
    always takes it. The picture takes the full form when a metre of the figure covers more than `forms.full` pixels, set by
    level in `main.js`: at play distance on Ultra, nearer than that on High and Medium, only close up on Low.
  Cost of a child, picture and shadow together: 296,000 triangles before, 183,000 near you, 72,000 in the lighter form; a dog
  34,700 and 14,400. The pair at play distance on the owner's graphics chip: 4.3 ms before, 1.3 in the lighter form.
- **A lighter frame, the same picture** (2026-12-25; the first half of step U8 in docs/beauty-and-discovery.md, taken wider).
  Nothing was removed that shows: only work whose result was hidden, off the screen or known beforehand. The graphics
  chip's time for a frame, Iris Xe, 1920x1080, each against the game without it, taking turns in one page:

  | | Low, home | High, lush wood |
  |---|---|---|
  | The ground drawn after what stands on it, nearest tile first; then the water, then the sky (`updateGround`, `world/terrain.js`). three drew in the order the shaders were made: the ground first, and most of it was covered again | 29.0 to 25.9 ms | 72.1 to 59.3 |
  | Each layer of the ground worked out only where it has weight (`groundDetail`). A picture looked up in such a branch must be told its slope on the screen (`LAID`, textureGrad), or the graphics card looks it up everywhere | 28.3 to 23.7 | |
  | Grass and field flowers only in the slice of the circle you look at (`layOut`, `world/grassfield.js`): cells sorted by direction and listed twice, so any slice is one run and one draw | 17.9 to 14.8 | 70.0 to 57.0 |
  | Leaves lay down their depth first, then only the nearest is lit (`depthFirst`, `core/materials.js`); trees out of view go into the shadow map only; the shadow read at four points, not sixteen, on leaves and blades | 13.7 to 11.2 | 51.2 to 40.9 |
  | Lamps that are out, and the shadow map beyond its square, are not worked out (`spare`, `world/lights.js`) | 19.0 to 18.7 | |

  (The rows were timed as they were made, each with the ones above it already in: compare within a row.)
  All together with the lighter figures above, the last commit against this, two tabs taking turns: Low at home 31.8 ms to
  14.7, in the lush wood 37.7 to 21.5; High at home 69.5 to 30.1, in the wood about 77 to 41 (few frames were timed there).
  The picture against the last commit's, at eight spots and a campfire by night: the same to the eye. Measured: the ground
  differs by 1 to 4 of 255, but for single pixels along tile edges; 0.1 to 0.2% of the pixels where two blades tie in
  depth; slightly crisper shadow edges on leaves. The field flowers stand up to half a cell (about 25 cm) from where
  they stood, on every level alike: the old grid moved by half a cell with its size.
- **Performance** (2026-11-23, milestone 7, on the owner's own computer: Intel Iris Xe integrated graphics,
  a 1080p screen; `tools/bench.mjs` measures fps, slow frames and draw calls per place and preset, uncapped,
  with a CPU profile (PROFILE=1) or as a slow phone (PHONE=1)). Found, by A/B in one page:
  - the frame is bound by the graphics chip: an empty scene is fast, a quarter of the pixels gives about
    a third more fps, and every draw call costs a fixed amount however small. Auto (which lowers the
    render resolution when frames are slow) holds about 47 fps at home at 1080p.
  - the presets' resolution was only a cap on device pixels per CSS pixel, so on an ordinary screen (one
    per one) Low drew every pixel High did and ran slower than Auto. Now Low draws 65% of the screen's
    pixels and Medium 85% (and their caps stay): Low at home 31 -> 43 fps, in the woods 35 -> 48.
  - fewer draw calls: the jetty, bench, lawn chairs and the boat's frame merged by material (a jetty of 27
    planks and posts is 4 draws, a chair of 17 pieces 1), the path lamps two instanced meshes, a pet's eye
    one mesh: about 720 draws a frame at home on High down to about 560. That alone did not move the
    frame rate measurably on this computer; it lightens the load elsewhere.
  - tried and taken out: a patch to three.js r128's instanced-mesh setup (it re-specifies every vertex
    attribute of every instanced draw, about 1,500 calls a frame here): the calls went, the frame rate
    did not change in an A/B, so it was not worth patching a library for.
  - as a slow phone (390x844 at 3x, CPU slowed 4x, but this computer's graphics): Low 40-47 fps, Medium
    34-40; running across new ground has hitches of about 110 ms. A real phone's graphics are untried.
  Left: the plants and trees are some 150 instanced draws of 2-10 copies each (a kit of many models),
  the largest share of the draws; fewer, bigger batches would need the vegetation reworked.
- **Pets** (2026-11-22, the owner: "redesign pets after the sheets"): the dogs and cats are sculpted as
  the children are, in their chibi style (`makeDog` and `makeCat` in `characters/rigs.js`): a big round
  head, a small plump body, short legs with white paws. The first dog is the sheet's puppy (cream with
  ginger ears and a patch over one eye, tongue out, a red bandana with a white paw print), the first cat
  the sheet's calico (white with orange patches, pink inside its ears, a dark collar with a gold bell);
  the others are the same shapes in other coats. Same rigs (head, four legs, tail, eyes), so all their
  behaviour is unchanged. `tools/studio/pets.html` shows them beside the boy.
- **Rivers and waterfalls** (2026-11-22, the owner: "add rivers and waterfalls"; `core/shape.js`
  "Rivers", `world/rivers.js`). The land is ruled into 800 m squares; about 85% hold a spring, on the
  highest of a few spots in the square that is at least 10 m up. From it the water is traced down the
  land's slope in 6 m steps, carrying on a little the way it was going; caught in a hollow, it is
  routed out over the hollow's lowest rim, as water would fill it and spill (a flood outward over
  10 m squares, within 300 m). A river is kept only if it reaches a lake or the sea within 2 km, and
  only if it keeps clear of the home neighbourhood (450 m), the shrines' and buildings' ground, the
  volcano and the settled lakes. Its water level never rises, stays 0.15 m below the land along its
  middle and below both banks, and may cut through rises of up to 9 m. Where it runs steeply it goes
  down in steps: a lip, a fall of up to 3.2 m, a pool cut into the slope below. Each river comes from
  its own square alone, so it is the same whichever way you come (the world's fingerprint near home
  is unchanged); the rivers that could reach a spot are worked out the first time the ground there is
  asked for (about 50 ms for a new 800 m region, 1 ms for a neighbouring one) and kept.
  The ground: the land is cut down to the river's bed (0.35 m under the water in its middle) with
  banks rising gently from the water's edge (steeper by the falls), pebbly sand on the banks, no
  trees, grass or flowers in the water or on the bank. You and the animals can wade across (it comes
  to the boy's knees); falls are too steep to climb, as cliffs are.
  The water: a ribbon along each river within 1 km, on its water level, drifting downstream, taking
  the sky as the lakes do, with lace along the banks; on a fall, white streaks pouring down over the
  darker water, its edges thinning to spray, foam in the pool below and soft clouds of mist at its
  foot (one draw per river; lit as the foam is, so grey at night). From the 4.8 m ground squares out
  the ground is too coarse to hold the cut bed, so it lies just under the river's water there (and
  beyond 1 km, where no water is drawn, shows it as water). A river freezes in winter when its
  middle's place would freeze a lake (our call: frozen, not gone), and then you walk on its ice. A
  spring on a brink does not pour off it into the air: a river begins below a drop taller than 6 m.
  Checked: seeds 1, 7 and the text seed "meadow" give 72, 41 and 68 rivers within 6 km of home (30, 6
  and 12 with falls; worked out in about 0.3 s each), none crossing a building's or shrine's ground;
  by day, at night and in winter; beside a cascade the frame rate is the same with the rivers shown
  or hidden. On seed 1 the nearest river is about 480 m from home, a mountain stream stepping down
  into a lake. Rivers meet in 3 places within 6 km of home; at one their levels differ by 1.6 m,
  leaving a small step. Not done: rivers between lakes (every lake lies at the same level, so water
  cannot run from one to another). (Bridges came later: see "Ways across water".)
  Fishing in rivers (2026-11-23, the owner chose it next): from a river's bank you cast a shorter line
  across it (up to 5 m), the float riding the river's own water, onto a calm stretch well inside its
  banks, not a fall and not frozen (by a frozen lake you may still fish a river that runs). A river is
  never deep, so the biggest, deep-water fish are not in it; trout and minnows love running water and
  the big still-water fish (carp, catfish, pike, koi) keep mostly to the lakes, and what is in it still
  follows its country, as at the lakes. The catch says "in the river".
- **Islands** (2026-11-22, the owner: "add islands in lakes"; `core/shape.js` "Islands"). About 70% of
  the wild lakes 20 m or more across have one (never home nor a settled lake, which the boat tours): a
  low mound 1.4 to 3.6 m high and a fifth to a third of the lake's radius across, its shore wobbling,
  set off the lake's middle (which stays a metre deep or more), with open water all round it (looked
  at all the way round; moved in toward the middle, or left out, if it would come near the shore). Sand round its edge and grass on top; one to three trees on it
  (pines in the cold); a few beds of reeds round it; foam where the water laps it. Ducks, lily pads and
  a cast line keep off it. You reach one only over the ice when its lake freezes (no swimming, and the
  boat tours only the home lake). Fixed by the seed from the lake's own square, from its own draws, so
  the lake itself, its other reeds and its lilies are as they were. Seed 1 has 9 within 3 km of home
  (of 61 lakes). Stepping stones lead out to each (see "Ways across water").
- **Ways across water** (2026-11-22, the owner: "add bridges and stepping stones"; `core/shape.js`
  "Ways across water", `world/crossings.js`). A wooden footbridge wherever a trail crosses a river (not
  over a fall): planks across, beams under them, posts and a rail each side, its ends resting on the
  banks and arching over the water. A line of flat stones from the shore nearest each island out to it,
  just above the water, close enough to walk without a gap. You walk on both as on the jetty (on a
  frozen lake the stones stand above the ice). Worked out from the river, the trails and the island
  alone, the same whichever way you come; drawn within 700 m. Seed 1 has 7 bridges within 6 km of home
  (spans of 6 to 10 m; most about a metre over the water, one 5 m up over a deep cut) and stones to
  all 9 islands within 3 km (5 to 19 m long).
- **The skipper** (2026-11-22, the owner: "redesign the skipper"): drawn as the children are
  (`KIDS.skipper` in `characters/kid.js`, a little taller): an old boatman in a green knitted coat, a
  mustard scarf, dark trousers and boots, short grey hair under his straw hat, a white moustache and
  chin beard, smaller eyes and a round nose. Sculpted at 60% of the children's detail (he is mostly seen
  far off on the boat): about 53,000 triangles. `tools/studio/kid.html?view=skipper` shows him.
- **The sea** (`seaAt`, `SEA_DEPTH` in `core/shape.js`): a continent field, broad as the climate's,
  sinks the land under one sea at the lakes' level (0); lowland goes under first and hills stand out
  as islands and headlands. Sand where land meets sea (`beachAt`, shown through the desert's look),
  palms on it (`world/makers.js palm`), nothing else growing there; huts on stilts on mild beaches
  and ships at anchor offshore (`SITE_KINDS` beachhut and ship, `world/buildings.js ship`). The
  water is the lakes' shader on one wide sheet that follows you when the sea is near (`world/water.js`),
  drawn only where a mask of the sea field says there is sea, so lake bowls keep their own water.
  Travelling to a spot at sea (a ship found) lands you on the nearest shore, facing it.
- **Kinds of country** (`ui/countries.js`, the World popover): every biome (16 kinds: the mood
  board's twelve and the ordinary country) with the distance to the nearest stretch of it, searched
  outward from you to 6 km (about 30 ms), and a Go button that takes you there (the wonders: to just
  off the site, the volcano to the foot of its cone).
- **Wind-bent trees**: on the windy cliffs the trees lean, all one way, more where it is windier.
- **A fox by country** (`features/wildlife.js`): red in mild country, white in the snow, a big-eared
  fennec in the desert, none in the volcanic country; at the lake you are at, trotting, sitting,
  slipping away when you come close. The deer now come to the lake you are at too (none in the
  desert). Both made in code, like the owl and heron.
- **Left for later** from the mood board: rivers and waterfalls (frozen ones too), hanging moss, dunes, mesas and
  sea arches, a sky city on the floating islands, cave interiors. See the milestone table.

## How seasons and weather work (built 2026-11-22)

> **Overturned 2026-11-28.** The owner: "remove the season concept, season will be fixed for places". The year no longer turns: see "The year does not turn" below. What follows is kept as the record of how it was and of the engine, which is still in the code and can be held at a season for a look.

- **The year** (`core/year.js`): a phase, 0 midwinter, 0.5 midsummer, the same for every player at
  the same real moment (UTC), one year every 8 real days. A picked season holds the phase at its
  middle (`?season=` too; tests are held at summer unless they ask, `tests/helpers.js`).
- **Chill** (`coldAt`): each place's cold in summer, from its country (`coldBase`, now with a warm
  side to -`WARMTH`), its height and the way it faces. Today's chill is
  `chillNow(c, s) = c + s * swing(c)`, `s` the season value (0 midsummer to `WINTER_CHILL` 0.75
  midwinter), `swing` smaller in warm country. Snow (`snowFrom`), lake ice (`iceFrom`, from the
  season `ICE_LAG` back), flowers (`flowersOut`: late in spring, early in autumn) and leaves
  (`leavesAt`) all follow it. The same formula is in GLSL (`SEASON_GLSL`, uniform `seasonU`) for
  the ground and grass, so nothing is rebuilt as the days pass.
- **Who reads what:** the ground and grass, spot by spot (the ground's seasonal snow is its drifted
  snow, through `SNOW_AMOUNT`; its permanent snowfields are as before; far lakes painted in the
  ground freeze too; warm country golds in its summer drought); trees each by their own `chill`
  (recoloured when their state changes, checked every 5 s); flowers to pick each by their square's
  chill; lily pads per lake; each lake's water sheet `lakeIce(lake)`; the home lake's ice waits for
  the boat (`seasonState.ice`). Where you stand (`features/seasons.js readHere`, twice a second):
  `winterHere` (with separate in and out chills), the snow on trees, rocks and things
  (`coverFloor`), the share of flowers out (`flowerFrac`), the leaves, insects, falling leaves or
  petals, the grass tint, clothes, music; the snowman by the home lake's own winter.
- **Two kinds of snow, kept apart** (2026-12-25): the season's, which lies where the chill of a spot says so, and snow fallen
  from the sky (`wx.fresh`), which lies on all ground alike and melts by degrees. The first was counted as the second, so a
  step into snow country whitened all the land in sight. `wx.cover` is what lies where you stand (footprints, steps).
- **Weather** (`systems/weatherfield.js`): `weatherAt(x, z, ms, hour)`, pure. Banks of cloud 6 km
  across drift on a 3 m/s wind from the west (turned by the seed), reshaping over 90 minutes; rain
  where thick, more in wet country (`moistAt`) and on windward slopes; snow where today's chill is
  high; storms in warm air of an afternoon; fog of a morning in low ground by water, on some days.
  At home in summer: rain about a tenth of the time, in spells of about 10 minutes (up to 1.5
  hours), clear spells of about 1.5 hours, fog on about one morning in three. Auto weather samples
  it where you stand once a second and eases toward it; a picked weather overrides it.
- **The World panel** says how it is where you stand ("Here: mid autumn · rain · snow lies here").
- **Wild lakes:** `SETTLEMENTS` (`?settlements=1`) turns the settled lakes back on; off in the game.

## How nature shapes the land (after milestone 4d, step 1)

The owner asked for terrain, climate and plants that follow natural laws, and left the choice of
rules to us ("pick whatever is good for our world"). Four, each a pure rule of (seed, x, z), from
research into how it is done (a report on the methods was written for the owner; the chosen ideas
were the cheapest with the most to show, plus Minecraft-style biomes the owner asked for):

- **Worn mountains** (`land()` in core/shape.js, `EROSION`): the mountains' fine relief shrinks by
  1 / (1 + EROSION * slope^2), the slope being that of the broad mountain shape beneath it (from
  `fbmD`, noise with its slope, which gives the very same values as `fbm`). Steep flanks come out
  smooth, ridges and flats keep their detail. Only the mountains change.
- **Rounded crests** (2026-12-25, `CREST` in core/shape.js, `WORLD_GEN` 7): the ridges are folds in the noise, sharp as
  knives. The ground's points fell now on the edge, now beside it, and every ridge stood against the sky as a row of teeth.
  The fold is rounded over 4 m to either side, and `height(x, z, cell)` can be told how far apart the points of the ground
  drawn are: coarse ground has the crest as broad as its own cells, at the same height. Whatever stands or walks on the
  land asks without `cell`.
- **One temperature: treeline, alpine meadow, rock, snow.** `feltHeight` is the height a spot feels:
  its height, + `TREE_COLD` m times the country's cold (`coldBase`), + `ASPECT` m per unit of
  north-facing rise (north is -z). Trees thin, shrink and turn to pines over the 16 m below
  `TREELINE` (64 m felt) and stop there; grass runs on; bare rock from 6 to 34 m above it; snow by
  `coldAt(x, z, h + ASPECT * north)`, so north faces hold snow far longer than south faces.
- **Country from temperature and moisture** (as Minecraft and the Whittaker biome chart do):
  `moistAt` is the rain, raised near a lake in dry country (never past middling); `snowCold`
  lowers snow where it is dry, for snow needs moisture: cold and dry is tundra (tawny ground and
  sparse grass, open pine woodland), cold and wet keeps deep snow and thick pines. Lakes still
  freeze by temperature alone. Blossom groves keep to mild country by temperature.
- **Scree**: `slopeLook` gives `scree` where a slope of about 22 to 40 degrees has a cliff 9 to
  15 m above it; the ground there is grey gravel, grass is thin, and up to 40 small stones a
  square (too small to block) are added after the boulders from the same stream.
- **Same at every scale:** aspect and scree are measured over fixed distances (8 m; coarse tiles
  reuse their own neighbours, about as far apart), so snow and scree do not jump as tiles refine.
- **Cost:** building a mountain ground tile takes about 1.9 times what it did (about 5.5 ms against
  3); tiles are built a little each frame, so this slows streaming in the mountains, not frames.
- A test (`nature: trees give out...`) checks the treeline, north faces, tundra and water.

## How the shrine works (milestone 4c)

- **Sites** come from the land (`core/shape.js`, "Shrines"). `homeShrineSite()` is the most
  level place back from the home lake, facing the water: about 100 m from the lake's middle in
  gentle country, and as far as it takes where the home lake lies among steep hills (seeds 3 and
  7: 485 m and 328 m). The rest of the land is ruled into 640 m squares; a square has a site if
  one of 14 tries in its middle half is a blossom grove (`groveAt` at least 0.6) on low, snowless
  ground that rises or falls less than 5 m round it, clear of every lake. About one square in
  ten: over seeds 1 to 12, three to twelve sites within 3 km of home (usually six to eight), the
  nearest grove site about a kilometre or two away. No two sites are nearer than 320 m. A grove site faces the lowest ground about, so its path climbs to it.
- **Level ground.** `height()` is `rawHeight()` (the land as the seed gives it) with the ground
  under each site made flat for 25 m and eased back into the land by 46 m. Sites are chosen from
  `rawHeight` only, and never where the levelled ground would touch a lake's own (its bowl, shore
  and path): there `height` and `rawHeight` are the same, which a test checks.
- **Clear ground.** `clearingAt` keeps trees, boulders, small plants and flowers off every site
  (24 m); `onShrineGround` keeps grass off the hall and the stone path of every site. Both go by
  the land's sites, not by where the shrine stands.
- **One shrine** (`world/shrine.js`): built once on flat ground at the origin, then set down
  whole (`setDown`): the group's place and facing, its blockers (the same objects, moved), its
  lantern light, its falling petals. `shrineNear(x, z)` puts it at the nearest site within 900 m:
  at once at load and on arriving by the Places list; while walking, only when the place it
  stands is more than 145 m away (it is not drawn beyond 115 m, so it is never seen to move).
- The shrine keeps no state of its own. Naming shrine places and listing them comes with the
  places journal (4d).

## How the flowers you pick work (milestone 4c)

- `growPicks(ix, iz)` in `world/wilds.js` gives the flowers of one 57.6 m square, from the seed
  and the square's place alone (its own random stream, so nothing else moves). Three sorts: a few
  in patches in any open country (70 tries a square; fewer in woods and on the heath); a meadow
  of them within 2.4 radii of a lake (1100 tries for a square that reaches one; a wild lake's
  meadow is thinner than a settled one's); and **drifts** of one kind beside a lake's path and on
  its bank (`driftsOf(lake)`, about 40 for a lake the size of home, kept on the lake). None under
  snow, on sand, on a path or in a clearing.
- Every flower has a name it keeps: `ix:iz:try` for the scattered ones, `lake:dN:m` for a drift's.
  A rejected try still takes its draws, so names never shift.
- Only the squares closest to you (the same tier as bushes and ferns) hold their flowers.
  `features/flowers.js` keeps that list, leaves out the ones the season has taken (`keep` against
  the season's share) and the picked ones, and hands the rest to `world.drawPicks`, which fills
  fixed slots (`buildFlowers` in `world/vegetation.js`; 1000 of a kind, the worst measured is
  about 700 round the biggest lakes).
- A picked flower is remembered by name with the time it was picked, until it has grown back
  (four minutes), so it stays picked while you are away. This is not saved across a reload.
- `picksNear(x, z, r)` (on the test handle as `wilds.picksNear`) answers by rule, whether or not
  the squares are loaded; `tools/seeds.mjs` uses it to check each world starts with flowers.
- Kinds are still the same seven everywhere; kinds by country come with the flower journal (4d).

## How lake life works (milestone 4b-2)

- `world/lakelife.js`: `lifeOf(lake)` gives a lake's reeds, reed heads, lily pads and lilies from
  its own seed, its size and its `clime` (thick beds and many lilies in lush country, few reeds on
  the heath, straw-coloured stalks and no lilies round a frozen lake), keeping reeds off the jetty
  if it has one. Kept on the lake (`lake.life`). The home lake's are the ones
  `buildReedsAndPads` has always laid out from the layout stream (it still takes the same draws).
- They are drawn by four `slotSet`s made in `world/vegetation.js`; `updateLakeLife` refills them
  for the three lakes nearest the camera when that set changes. `world.padMesh`/`bloomMesh` are
  two of those sets, so the seasons and the evening glow reach every lake's lilies.
- "The lake you are at" (`lifeLake`): changes when you are within 150 m of another lake and the
  old one is 240 m behind (or at once on arriving by the Places list and at load). `hooks.lake`
  then tells the ducks (`features/ducks.js`: put on that lake's water, unless it is frozen), the
  heron and the frogs (`features/wildlife.js`) and the mist (`systems/weather.js`).

## How the lakes work (milestone 4a)

- `core/shape.js`, "Lakes from the seed": the land is ruled into `LAKE_CELL` (420 m) squares;
  `lakeOfCell` gives each one lake or none from the seed, kept to the middle 60% of its square and
  scaled so its shore never reaches further than 47 m (`rmax`). That guarantees two things the
  rest relies on: bowls (out to 1.7 x the shore) never overlap, and a lake's influence
  (`reach2`, 7.5 x `rmax`) never passes the next square, so the eight squares round a spot are
  all that need looking at (`lakesAround`, cached per square).
- `height` multiplies every nearby lake's valley factor into the land and cuts only the nearest
  bowl, so there is no seam where "the nearest lake" changes (checked at 506 such points).
- A lake's character comes from the climate at its spot: `beach` (breadth of sand; the ground and
  the grass map read it), `ring` (a path round it or not), `tint` (cast of the water), `frozen`
  (snow country: ice all year; `onIce` honours it). `E`/`TH` stretch the outline.
- `world/water.js` lends four sheets of water to the nearest lakes (`updateWater`); each sheet has
  its own outline, tint and ice uniforms and shares the rest. Lakes further off are painted as
  water on the coarse ground tiles (third component of the tiles' `clime` attribute).
- What a setting asks of the water (`setWaterLook`: the sky mirrored in it, its clouds, clear shallows) is one set
  of defines shared by the lakes, the sea, the tarns and the rivers (`asWater`). The depth of clear water is read
  from the grass's map of the ground (`tGround`, 86 m round the camera): past it the water is as thick as before.
- The save holds `where` (seed, x, z); `?at=x,z` starts anywhere. The World popover lists the
  lakes about (`initPlaces`), and `window.__meadow` has `lakes()`, `visitLake(id)`, `travelTo`.
- HOME is the lake of the square the valley stands in, and the single-lake names still mean it.

## How the climate works (milestone 3)

- `core/shape.js`: `coldAt(x, z, h)` (a broad noise field, plus altitude) and `rainAt(x, z)`
  (another), with `snowOf`, `dryOf`, `lushOf` turning them into 0..1 amounts, and `groveAt` for
  blossom groves. `mild()` keeps the valley round the origin neutral; it goes with the valley in
  milestone 4.
- Ground: each tile vertex carries `clime` (cold, dry). The ground shader tints dry ground gold
  and lays snow where cold passes a threshold, with a ragged edge from its own noise. Lush country
  darkens the vertex tint. Snow on the peaks is the same mechanism (cold rises with height).
- Grass: the camera-centred map's two spare channels hold cold and dry; tufts vanish under snow
  and grow taller and golden on the heath.
- Trees, boulders, small plants (`world/wilds.js`): density from woods-noise scaled by climate;
  pines by cold; birches and open-crowned trees on the heath; blossom trees and tulip carpets in
  groves; no small plants or flowers under snow.
- `window.__meadow.climate(x, z)` returns `{ snow, dry, lush, grove }` for tests.
- Not done: weather per region (snowfall in the cold), snow on tree crowns in snowfields, and
  climate-specific sounds.

## How the trees work (milestone 2b)

- `world/wilds.js` cuts the land into the ground's 57.6 m squares. `growSquare(ix, iz)` is pure:
  the square's seed gives candidate spots, kept where there is a wood (broad noise patches), not
  on rock or cliffs (`rockAmt`, the same test the grass and ground texture use), with more pines
  higher up. Squares within `WILD.load` of the camera are kept, two new ones a frame.
- Past the kept squares, on High and Ultra (2026-12-25): `world/farwoods.js` grows the same squares out to 500 and 1200 m,
  sixteen at a time, and keeps only the cards of their trees (docs/beauty-and-discovery.md, U5).
- Every tree in a kept square has a card (`world/farforest.js`: one mesh of 6,000 slots, refilled).
  Cards come in with distance in the vertex shader (`cardIn`), so nothing pops. Since 2026-12-27 each is lit dot by dot,
  as the tree it stands for (docs/how-it-works.md, section 6).
- Squares near the camera also hand their trees to the real tree sets: `setWildTrees` in
  `world/vegetation.js` appends them to `treeSpots` (after the valley's, which stay first) and
  refills the `lodSet`s through `world.roundTop.setItems`. Models stop where `cardsFrom`
  (`world/farforest.js`) says, at `MODEL_FAR` at the latest.
- Seasons: each round tree carries its own palette (`pal`) and current colour (`shown`). The
  valley's are drawn from the runtime stream as before; wild trees hash their position.
- Boulders and small plants (milestone 2c) are drawn by `slotSet`s (`core/materials.js`): one
  InstancedMesh per shape with a fixed number of slots, sharing the valley's geometry and
  materials. Each builder hands the wilds a refill function (`world.setWildRocks`,
  `world.setWildUndergrowth`, `world.setWildFlowers`). Boulders come with the "near" squares;
  small plants only with the "close" ones (`WILD.closeIn`), grown lazily by `growSmall`.
- `window.__meadow.wilds` (`stats`, `settle`, `square`, `rocks`, `small`) and `objects()` are there for tests.

## How the map works (2026-11-26)

The owner asked for a map and chose: a map screen you open (not a corner minimap), showing only
where you have been. Calls that are ours (the owner may overturn them): **M** opens it, as in most
games, so the music moved to **U**; land within 190 m of you counts as explored; the map's colours
are the country's in summer whatever the season; rivers are drawn, trails and bridges are not
(yet). (Travel from the map goes by waystones since 2026-11-27: see "How travelling works".)

- `systems/explored.js` keeps where you have been: the world in cells of 32 m, one bit a cell,
  gathered into regions of 32 x 32 cells (1,024 m square). `reveal(x, z)` marks the cells within
  190 m; the map's frame hook calls it when you have moved 16 m. The save holds it per world
  (`store.explored`, one of `WORLD_KEYS`): one short string a region (172 characters), so about
  200 characters per square kilometre walked.
- `ui/map.js` draws it. The picture is never saved: it is worked out from the seed like the land.
  Each region has a 256 x 256 picture (4 m a pixel) painted one cell at a time, only for explored
  cells and the cells within two of them, 6 ms a frame while the map is open, nearest the middle
  of the view first (about 0.2 ms a cell; 190 m round you is about 110 cells). A painted cell is
  never painted again.
- What hides unexplored land is a mask, laid over the pictures each time the map is drawn: a
  34 x 34 image per region (a dot a cell, plus a ring of the neighbours' cells), a cell showing in
  full when six or more of the nine cells about it are explored; the browser's smoothing as it is
  scaled up gives the soft, rounded edge. So walking on only adds cells and rebuilds small masks.
- A pixel's colour (`colour()`): water where the land (`rawHeight`) is below 0 (a lake by `lakeAt`,
  ice in frozen country; otherwise the sea, darker with depth); else the country's colour from the
  same fields the ground uses (`rainAt`, `coldBase`/`coldAt`, `snowOf`, `groveAt`, `biomesAt`), rock
  above the treeline and on steep slopes, sand by lakes and the sea, a river within a few metres
  (`riverNear`). Lit from the north-west by the slope, paler with height, and darkened a little
  where a 20 m contour crosses. `rawHeight` is used, not `height`, so buildings' levelled ground
  and the volcano's cone do not show in the relief.
- Over it: the places in `store.found` (a lake's name under its water; a mark and a name for the
  rest; your camp where it stands now), you as an arrow pointing the way the camera looks, north
  (up: north is -z) and a scale. Names that would overlap are left out, nearest the middle first.
- Drag to move, wheel or two fingers or the + and - buttons to zoom (0.03 to 1.4 screen pixels a
  metre), the target button to centre on you again (the map follows you until you drag it). A click
  on a place chooses it; "Go there" shows for home, your camp and woken waystones.
- `window.__meadow.map`: `open`, `cells`, `pending`, `marks`, `chosen`, `settle()` (paint all that
  is in view now), `colourAt(x, z)` (the colour drawn at a spot), `explored(x, z)`.

## The cherry blossom valley: the owner's picture, analysed (2026-11-28; steps 1 to 4 built)

The owner: "time to work on the biome examples I gave; pick one and start analysing". Picked: "Enchanted
Cherry Blossom Valley" (in the owner's Downloads), the plan's first biome, since the game already has
blossom trees, pagodas, a shrine with stone lanterns, and deer. Measured from the picture itself (its
colours counted by hue, 320 pixels wide) and set against the game's blossom grove as it is today
(`e:/Games/_assets/previews/grove-now.png`, `grove-pagoda-now.png`: seed 1, spring, 6.12 pm).

### The colours, counted

| | The picture | The game's grove today |
|---|---|---|
| Pink and magenta | 34% | 2 to 6% |
| Red, orange, warm brown | 29% | 24 to 42% (sunset sky and bark) |
| Violet | 12% | 2 to 3% |
| Blue | 12% | 0% |
| Gold | 7% | 3 to 10% |
| Green | **1%** | **34 to 65%** |
| Bright pixels (over 80% bright) | 34% | 3 to 7% |
| Brightness, mean | 0.62 | 0.36 to 0.42 |
| Saturation, mean | 0.38 | 0.41 to 0.47 |

The picture is not more saturated than the game: it is far lighter, and its hues are different ones.
Almost nothing in it is green. Its grass reads as moss in shadow (`#473a3d`) under a carpet of petals.

Colours picked from it: blossom in light `#dc93aa`, in the distance `#c594b0`, in shadow `#773749`;
sky `#f1b5d8` to `#fbcad0` by the sun; snow on the peak `#ccb0d4` (lilac, not white); far mountains
`#8780b8`; cliff rock `#6b655b`; falling water `#7a8bb3` (blue-violet, not white); mist `#ac9cb3`;
path `#c59a65`; near rock `#9e7585` (pink light on grey); stream `#646474`; trunk `#603b3d`; moss on
the trunk `#735914`; lantern glow `#b6763d`; deer `#9d5a3b`; bridge `#a2837d`.

### How it is put together

- **Three depths.** Near: one huge old cherry as a frame (its trunk fills the left sixth, its boughs
  the whole top third), blossoms and a mossy boulder at the bottom edge. Middle: a stream with low
  falls, an arched bridge, a deer, a stone path, lanterns. Far: cliffs with tall waterfalls, pagodas
  on top of them, one snow peak, the sun low behind it.
- **The eye's way in:** the path from the bottom left corner and the stream from the bottom right
  both lead to the bridge, a third of the way up; above it the falls; above them the pagodas.
- **Height in steps:** stream, then meadow, then a cliff of perhaps 25 to 40 m with the falls, then a
  plateau with the buildings, then the peak. Every step has blossom trees on it.
- **Light:** a low sun behind the scene, so things are rimmed with pink and their near sides are in
  soft shadow; warm points of light (windows, lanterns) against the cool violet distance.
- **Air:** mist at the foot of every fall and between the depths, taking the far things toward
  lilac; petals in the air and lying on everything (path, rocks, water).

### What is in it

| Thing | In the picture | In the game today |
|---|---|---|
| Blossom trees | Many sizes: one giant, mid trees with broad flat crowns on dark twisting trunks, small far ones; all pink | Blossom trees exist; today they read pale lilac-grey, not pink, and are all of a size |
| Petals | In the air, and lying thick on path, rocks, grass and water | Falling petals at the home shrine's cherry only; none lie on the ground |
| Ground | Moss and short grass, nearly hidden; a worn stone path; mossy boulders | Plain green grass (65% of the picture is green) |
| Water | A stream with low stepped falls and rocks in it; tall cliff falls, several side by side | Rivers and falls exist (redrawn 2026-11-28) but are ramps, not cliffs; none placed in the groves |
| Cliffs and a plateau | The heart of it | None in the groves: they lie on ordinary rolling ground |
| Pagodas | Several, on the cliff tops, windows lit | One to a grove at most, on level ground, windows lit at dusk |
| Bridge | Arched, wooden, railed, over the stream | Footbridges exist where trails cross rivers (flat) |
| Stone lanterns | Along the path and by the water, lit | At the shrine only |
| Deer | Spotted, grazing by the path | Deer exist (by country), not spotted |
| A snow peak | One cone on the horizon, lilac | Mountains exist; none placed for a view |
| Sky | Pink to lavender, soft clouds, a low sun | The sky's own sunset colours (orange); nothing by biome |

### What stands between the game and the picture, largest first

1. **The hues.** The grove's blossom is the wrong colour and its ground is green. Pink blossom,
   petal-covered ground and a sky, fog and light tinted for the place where you stand would move the
   picture's numbers most, and none of it moves the land.
2. **The lightness.** Mist, a pale sky and a bright ground: the game's scene is half as bright.
3. **The land's shape.** Cliffs, a plateau, falls dropping off it, a stream below: this needs the
   land changed (the plan's "hearts"), and the cliffs the waterfalls were waiting for.
4. **The things:** a giant cherry, stepped stream falls, an arched bridge, lanterns along a path,
   several pagodas on the heights, spotted deer.
5. **The composition** is a painter's; in a game the player's eye is wherever they stand. What can be
   done is to lay the heart out so that the way in (the trail) gives that view: path and stream
   converging on the bridge, the falls and pagodas above it, the peak behind.

### Step 1 built: the grove's colour and light (2026-11-28, on "yes, go with your picks")

No land is moved and nothing is saved differently.

- **Blossom trees are pink** (`world/vegetation.js` `TREE_COLOURS.blossom`, lifted past white: the
  leaf picture is grey, and the pale pinks it had read as lilac-grey under it), in blossom from
  spring to autumn (`features/seasons.js`), bare in winter; and **of many sizes**, saplings to great
  old ones (0.7 to 1.85 times, `world/wilds.js`).
- **The ground of a grove** (`world/terrain.js`: a new `grove` value at every point of the ground):
  greyed and darkened toward moss, with petals lying on it, each drawn in its own small square of
  ground at its own spot and angle, in two sizes of square so they do not sit in rows, thick where
  they have drifted; beyond about 50 m, where they would be too small to draw, a pink cast instead.
- **The air of the place** (`main.js` `airOfPlace`): as you walk into a grove the sky, the horizon,
  the haze, the light and the clouds ease toward pink and lavender at the brightness they already
  have (so night stays night), the fill light rises by a fifth, and the mist comes a third nearer.
  Less under snow.

The same two views, counted again (`grove-after-dusk.png`, `grove-after-day.png` against
`grove-now.png`; the picture's own numbers alongside):

| | The picture | The grove before | The grove now, dusk | now, by day |
|---|---|---|---|---|
| Pink and magenta | 34% | 6% | 44% | 35% |
| Green | 1% | 34% | 5% | 15% |
| Blue and violet | 24% | 3% | 0% | 7% |
| Gold | 7% | 10% | 30% | 24% |
| Bright pixels | 34% | 3% | 10% | 22% |
| Brightness, mean | 0.62 | 0.42 | 0.49 | 0.61 |

Pink and green are where the picture has them. **Still off:** there is no blue or violet (the
picture's comes from water, mist and far mountains, which the grove does not have yet); too much gold
(the bare hillside behind, and the moss reading olive); and at dusk it is still darker than the
picture, which is lit as bright as our noon. **Not done in this step:** the grass blades themselves
are still green (they stand over the petals); the distant tree cards were not looked at; the pagoda
stands at a grove's edge, where little of this shows. Speed on the owner's laptop was not measured
(the ground shader does more in a grove: two small loops a pixel).

### Step 2 built: the things that need no cliff (2026-11-28, on "finish the coded ones now")

The owner asked for better assets to be looked for on the internet first; several packs were found
but none with a licence that could be checked from here, and nothing could be downloaded, so the
coded ones were finished. They can be swapped for downloaded models later. No land is moved.

- **Stone lanterns along the trails** (`world/trailside.js`, new): where a trail runs through a
  grove, a lantern every sixteen metres, one each side by turns, lit at dusk. In seed 1, five to
  twelve stand within 300 m of most pagodas; the grove goes on for 30 to 150 m along a pagoda's
  trail. Two instanced meshes, up to 96 lanterns. You can walk through them (they block nothing).
  Pictures: `grove2-lanterns-day.png`, `-dusk.png` (`tools/grove-view.mjs`).
- **Great old cherries** (`world/wilds.js`): deep in a grove, about one blossom tree in ten is two
  and a half to three times the size of the rest (17 to 20 m). It is the same tree model enlarged,
  not the gnarled, mossy giant of the picture.
- **A garden bridge** (`core/shape.js` bridgesOf, `world/crossings.js`): where a trail crosses a
  river in a grove the footbridge arches two and a half times as high and is lacquered vermilion,
  with a second rail and dark caps on its posts. **Not seen:** no such crossing lies within 5 km of
  home in seed 1, so there is no picture of one.
- **A spotted deer** (`features/wildlife.js`): the deer at a lake that lies in a grove has pale
  flecks along its back and flanks. **Not seen** in a picture either.

### Step 3 built: the heart of a grove (2026-11-27, on "go with step 3, your picks")

**This one moves land**, so `WORLD_GEN` is 4: a world made before it has its map, places, waystones,
harbours, tracking, camp and lanterns cleared once more (the second clearing after the continents).
It is on `endless-world` only; it does not go to `main` until the owner says so.

- **The heart** (`core/shape.js`: a new kind of site, `heart`, laid out as the volcano is). Deep in a
  grove (0.7 or more), on ground 4 to 70 m up, with no sea, snow or lake near and fairly even country
  round it, the land is raised into a **terrace** 90 to 115 m across and about 24 m above what lies in
  front of it. The front is a **cliff** (7 to 8 m of rise per metre); round the back it comes down as a
  slope you walk up (0.3 to 0.56). One to a square of 1100 m, in four squares of five where the land
  fits. Other places, waystones, shrines and rivers keep off it.
- **The fall** (`heartRiver`): a stream laid by hand, not by the river-maker: it rises on the terrace,
  runs to the lip, drops the whole cliff in one fall (20 to 26 m) into a pool at the foot, and runs a
  few metres on. Rocks at the lip and round the pool; none hung on the face
  (`world/rivers.js stonesFor`).
- **The pagodas** (`world/buildings.js heartPlace`, `world/landmarks.js`): a large one and a smaller
  one beside it on the terrace, with four stone lanterns. Named "Blossom terrace"; on the map with a
  pagoda mark; a trail leads to it; `goto heart` in the command line takes you to the nearest.
- **Sheer faces are bare stone** (`world/terrain.js`): the ground's rock picture is a mossy green and
  is laid flat, so on a cliff it drew as a green smear. A face steeper than about 1.4 m per metre is
  now drawn in the ground shader as stone in level beds, each its own shade, with dark seams and
  upright cracks, and carries no moss or petals. **This applies everywhere** but on desert sand and a
  volcano's black rock, so the steepest mountain faces change too (no clear picture of one was got).
  (Since 2026-12-25 all bare rock, these faces too, wears a picture of crags made in code, laid on from the sides as
  well: `world/rocktex.js`, docs/beauty-and-discovery.md U6. The beds drawn here are left only for a world without the
  nature models.)
  No boulder is set on such a face (`world/wilds.js`). Far off, where the ground is drawn too coarse
  to measure a 3 m wide cliff as steep, a heart's cliff is told by the drop from one point to the
  next: counted, with the ground in 4.8 m squares (500 m off), 24 of the 35 points along the rim
  are stone. At 900 m no ground of this kind was found drawn there, so that distance is unchecked.

Counted with `tools/hearts.mjs` in seeds 1, 7 and 42: one or two hearts within 6 km of home (the
nearest 1096 m, 3890 m and 870 m off); every top walkable; nothing else standing on any of them.
Pictures (`tools/heart-view.mjs`, seed 1): `heart-below.png`, `heart-fall.png`, `heart-top.png`,
`heart-pagodas.png`. The tool's shots from 150, 400 and 900 m and from above show nothing of it
(trees, the player's head): there is no picture of the whole heart from a distance.

**Against the owner's picture, still off:** the terrace is a round drum, not a broken, stepped
crag with trees on its ledges; there is one fall, not several; the pool is small and there is no
lake or mist at its foot; no far mountains behind; the fall's water steps sideways half way down,
where its two lengths meet; the pagodas stand back from the lip and do not show from below. The view
from 300 m off is shut in by trees (`heart-far.png` shows none of it). **Measured:** the land's
height costs the same on a heart as off it (1.1 to 2.1 against 1.2 to 2.4 millionths of a second a
point, five runs each in one page). **Not measured:** speed on the owner's laptop.

Tests, by name: boot, places, trails, rivers, ways across water, the map, waystones, harbours, the
shrine, one seed one world, travelling far and back, a world from before the land changed, settled
lakes, fishing in a river: all pass. The rivers test was **changed**: a river may now end in a lake,
the sea, or a heart's pool. Fishing in a river failed once (page errors) and passed twice after.

### Step 4 built: the way in (2026-11-27, on "go with step 4, your picks")

The plan below stops at (c); **step 4 is our own definition**, added to it as (d): lay the heart out so
that walking in gives the picture's view (gap 5 above, the composition). It **moves land again**, still
under `WORLD_GEN` 4, which has not gone to `main`: so it costs players nothing more than step 3 did.
Nothing here is on `main`.

- **A shelf before the cliff** (`core/shape.js heartRise`): in front, toward the stream's side, the
  land is eased to one level out to about 60 m from the rim (fading by 92 m), whatever was there: the
  pool, the stream and the way in lie on a meadow. (In seed 42 a 10 m gully ran across the front.)
  The cliff stands 24 m over the shelf.
- **Two doors and a path** (`heartLayout`, `doorOf`, `trailsOfCell`): a trail from another place no
  longer runs to the middle of the terrace (from in front that painted it up the cliff). It ends at
  the **front door**, 52 m before the cliff, looking up at the fall, or at the **back door** at the
  foot of the slope behind, whichever side it comes from. From the front door the heart's own path
  crosses the stream, goes round the side clear of the terrace's flank, up the slope behind and in to
  a court in the middle of the top (about 400 m); the back door has a short way up to the same. The
  path is made of ordinary trail lengths (`inner`: no signposts), so trees keep off it and the
  grove's lanterns line it.
- **The stream goes on** (`heartRiver`): the cliff's face is one length, so the water falls in one
  sheet (it stepped sideways twice before); the pool is broader (11 m); below it the stream runs on
  down the shelf past the way in, 64 to 103 m beyond the rim, with a low step where the ground
  drops, never uphill, to a small pool of its own. No step is put where the path crosses, and it
  always runs at least that far, so there is always a bridge: the **garden bridge** of step 2
  (always the garden kind on a heart's stream), now seen in a picture.
- **The pagodas at the lip** (`heartLayout`, `world/landmarks.js place`): the large one 10 m back
  from the rim just to one side of the fall, the small one on the other side, each set for its own
  heart (the rim differs). Both show from below. Trees keep off their ground. The lanterns stand in
  the court.
- **A lane kept open** (`gladeAt`, `world/wilds.js`): no tree within 15 m of the line from the front
  door to the fall; the trees to its sides frame the view.
- **The grove spreads round its heart** (`groveAt`, over `groveRaw`): within about 120 m of a heart
  it is all grove (blossom trees, the mossy ground, the pink air), fading by 150 m. Places are still
  chosen by the grove as the noise has it (`groveRaw`).
- **In any grove** (not only at a heart): the grass is thinned by 70% so the moss and petals show
  (`world/grassfield.js`), and the ground is a little greyer.

Counted (`tools/hearts.mjs`, seeds 1, 7, 42; four hearts): the path 397 to 442 m, every metre
walkable, its steepest metre 0.34 to 0.66; trails from outside end at a door in every case; one
garden bridge on each; the stream never uphill. One outside trail in seed 42 crosses a steep bank
120 m beyond the heart (the land as it was; not ours).

Pictures (`tools/heart-view.mjs`, seed 1, 4.30 pm): `heart-way-in.png` (from the front door),
`heart-way-in-wide.png`, `heart-bridge.png`, `heart-bridge-fall.png`, `heart-fall.png`,
`heart-top.png`, `heart-lip.png`. Colours by hue (`tools/hue-count.mjs`, new: the same rule for all):

| | The picture | Grove before step 1 | From the front door | By the bridge |
|---|---|---|---|---|
| Pink and magenta | 37% | 6% | 19% | 21% |
| Red, orange, warm brown | 25% | 41% | 23% | 37% |
| Gold | 10% | 11% | 33% | 21% |
| Green | 1% | 34% | 3% | 7% |
| Blue | 12% | 0% | 0% | 0% |
| Violet | 9% | 2% | 12% | 8% |
| Bright | 34% | 3% | 30% | 22% |
| Brightness, mean | 0.62 | 0.42 | 0.67 | 0.60 |

**Still off:** half the picture's pink (the cliff and ground fill the frame where the picture has
blossom); too much gold (the ground still reads olive; pushed fully to mauve it looked dead, so it
is half way); no blue at all (the water is pale, there is no mist to speak of at the fall's foot,
no far blue mountains); the terrace is still a round drum with one fall; no deer was seen.
**Not seen in a picture:** the back door and the way up; the stream's lower steps and its end; a
heart in another seed; night. **Not measured:** speed on the owner's laptop.

### The falls of a heart, to a description (2026-11-27)

The owner: "I wanted to ask how the waterfall should look, then build according to that." The
description we wrote and built to (ours, from the picture):

> A group of falls: one broad main fall with a thinner one each side, a few metres apart, landing in
> one pool. The water blue-violet in its body with white ropes running down it, narrow at the lip
> and widening into a veil, breaking into spray at the foot. A soft lilac mist at the foot. A broad
> pool, about 20 m across, churned white where the water lands, ringed with boulders. The rock dark
> and wet beside the water, with streaks of green moss down the face; the rest of the cliff dry grey
> stone. Blossom trees and the pagodas at the rim above; the stream leaving under the red bridge.

Left out on purpose: a cliff broken into ledges with the water in two leaps, and a lake at the foot
(both reshape the land much more). Dropped: trees leaning over the falls (the game has no way to
lean a tree).

What was built, still under `WORLD_GEN` 4 and not on `main`:

- **Three falls** (`core/shape.js heartLayout`, `heartRiver`; `world/rivers.js ribbon`): the main
  fall as before, and a thinner one 7.5 m along the rim to each side. The side falls are not rivers
  (the land answers for the one nearest river only, so three would cut ridges between their beds):
  they are drawn with the main stream's water, each a rill lying on the top from the stream to the
  lip and a veil down the face as the rock stands, widening to twice its width, with mist at its foot.
- **A pool 22 m across** reaching the cliff's foot under all three, with thirteen boulders by the
  falls' feet. The main fall is 3.4 m at the lip and 7 m at the foot.
- **The water's colour**: at a heart, blue-violet (`#7a8bbd`, after the picture's `#7a8bb3`) in the
  falls' veins, the pool and the stream, at the brightness it had; more of it shows between the white
  ropes. Every other river is as it was (each river's own `uHeart`, nought elsewhere).
- **Mist**: lilac at a heart and half as thick again. No more puffs than a tall fall had (9, and 3 at
  each side fall), for the laptop's sake.
- **Wet rock and moss** (`world/terrain.js`): where the nearest heart's three falls leave the lip is
  given to the ground's shader, which darkens the stone within about 9 m of each and runs streaks of
  moss down it. By the pixel, so it is the same at any distance.
- **The ground's `grove` number is now two**: the grove, and how sheer the ground is (it was one
  number, sheer below nought, and the ground between a stone point and a grove point passed through
  plain grass: the green wedges along the cliff's foot). The stone is drawn over the grove's ground.

Pictures (seed 1): `heart-bridge-fall.png`, `heart-fall.png`, `heart-pool.png`, `heart-way-in.png`.
Blue, which was 0% in every view against the picture's 12%: 1 to 2% from the path, 6% close to the
falls, 27% standing at the pool.

**Still off:** from the path the falls are a small part of the view, so blue stays low there; the
mist is faint (it does not blur the base of the rock as the description asks); the boulders sit in a
row at the falls' feet, not round the pool; the pool's outline is angular; the side veils kink
outward at the bottom; a rill lies on the grass with no bed of its own. **Not seen:** the rills on
top; the falls frozen in winter; night. **Speed:** frames at the pool and at the front door came at
either 60 or 30 a second in turn, 60 away from the heart (the measure only reads those two steps, so
it does not say how close to the line it is).

### The target shot, and the seat of the view (2026-11-28, on "keep changing until you get this picture from game")

The owner gave the picture again and asked for the game to be changed until a picture taken in it is
that one. A painting cannot be matched to the pixel, so the work is judged by **one shot**, taken the
same way every round, and stops at a line set before it began.

- **The shot** (`tools/target-view.mjs`): seed 1, the heart nearest home, 5.30 pm, clear, from the
  **seat of the view** (below), 1.4 m up, looking at the foot of the falls, the boy out of the frame,
  16:9. Saved beside the owner's picture (`e:/Games/_assets/reference/blossom-valley-target.png`) as
  `e:/Games/_assets/previews/target-<tag>-pair.png`. Later hours were tried (7 pm to 8.06 pm): the
  air only grows hazier and the water bluer, so the hour stays.
- **The line:** of the sixteen things in the picture (listed below), fourteen show in the shot; pink,
  green, and blue with violet are each within ten points of the picture's (`tools/hue-count.mjs`); and
  a second seed's heart shows the same things. Our line, not the owner's.
- **The picture is mirrored** in seed 1: its old cherry and path are on the left, ours on the right
  (a heart's front door is on one side of its stream or the other, by its `side`).

The sixteen things: 1 an old cherry framing the view; 2 blossom trees, all pink; 3 a stream with low
falls and rocks; 4 an arched bridge; 5 a path to it; 6 lanterns, lit; 7 a spotted deer; 8 cliffs with
tall falls; 9 pagodas on the cliffs, windows lit; 10 a snow peak behind; 11 a low sun by it; 12 mist at
the falls' feet; 13 petals on the ground and in the air; 14 mossy boulders; 15 flowers in the near
corner; 16 a pink and lavender sky with soft clouds.

**Built, rounds 1 and 2.** Round 2 moves land, so `WORLD_GEN` is 5 (on `next` only: a world last
visited before it has its map and places cleared once more when this reaches `main`).

- **The seat of the view** (`core/shape.js heartSeat`): just past the end of the heart's stream, on
  the front door's side. A lane is kept clear of trees from the falls down the stream to it
  (`gladeAt`), and a path runs from it up the bank to join the way in by the bridge (`heartSeat().way`,
  a trail like the heart's others, so the grove's lanterns line it).
- **An old cherry** stands by the seat (`world/blossomtrees.js cherryOld`, `world/buildings.js`
  `greatCherry`, set down by `world/landmarks.js`): grown from code, a thick, leaning, mossy trunk
  forking at 5.6 m into five boughs 11 to 15 m long, about 26 m across. You stand under it; its trunk
  is solid. The home shrine's cherry is as it was.
- **The stream** (`heartRiver`): below the bridge it broadens from 3.6 to 7 m, winds 4.5 m either side
  of its line, comes down two steps of 0.45 m, and ends in a pond 14 m across by the seat. It always
  runs at least 28 m past the bridge. Mossy boulders line both banks and stones stand in the water
  (`world/rivers.js stonesFor`; a heart's stones are darker and have moss on their backs).
- **The grove reaches the seat** (`groveAt`): all grove to 140 m beyond the terrace's edge (it was
  70), fading by 240 m from the middle. **In the depth of any grove every tree is in blossom**
  (`world/wilds.js`): one tree in six there was a green one.
- **The cliff's rock** in a grove is darker and warmer, with moss in patches (`world/terrain.js`),
  and the grove's mist is not so near (`main.js airOfPlace`: the cliff was a pale ghost from the seat).
- **Lanterns** on a heart's own paths stand every 10 m and a quarter bigger; by a stream they keep
  1.5 m from the water (they were kept off the whole bank); all trail lanterns glow a little by day.
- **The deer** at a heart grazes in the glade by the path (`features/wildlife.js`), spotted.

**Built, round 3** (land again, under the same `WORLD_GEN` 5):

- **A snow peak behind the heart** (`core/shape.js peakOf`, `peakRise`): a cone 420 m high and 520 m
  in radius raised on the land 620 m behind the falls as the seat sees them (or, where a lake's own
  ground lies within 75 m of that spot, a little to one side or 150 m farther). It is real ground: it
  can be climbed, and is high enough to turn to rock and snow by the land's own rules. A lake on its
  flank keeps its ground, in a hollow. Not raised over sea, a shrine, another heart, or within 1 km
  of home. Other places keep off it (a summit's cairn may stand on it). At 240 m high it did not show
  over the cliff from the seat. Hearts with a peak: all four within 8 km of home in seed 1, the one
  in seed 7, the one in seed 42.
- **The shelf reaches the seat** (`heartRise`): the level meadow before the cliff is carried out to
  132 m from the rim (it stopped at 58 m; in seed 42 the stream ran off it down a hillside in one
  chute). `HEART.reach` is 235 (it was 150), so rivers and other places keep that much farther off.
- **The lane is a funnel** (`gladeAt`): 10 m either side at the seat, 27 m before the cliff, so the
  whole face, both pagodas and the peak show.
- **The distance is violet** in a grove (`main.js`: the fog's colour, not the sky's), **moss in the
  light** lies in patches on a grove's ground (`world/terrain.js`), a **bank of mist** lies along the
  great fall's foot (eight broad puffs, `world/rivers.js`), and **great boulders** ring the pond.

**The count** (`tools/hue-count.mjs`; `target-t0.png` is the first shot, from before any change):

| | The picture | Before | Seed 1 now | Seed 42 now (before the shelf) |
|---|---|---|---|---|
| Pink and magenta | 37% | 29% | 32% | 32% |
| Red, orange, warm brown | 25% | 14% | 27% | 18% |
| Gold | 10% | 8% | 13% | 22% |
| Green | 1% | 2% | 0% | 0% |
| Blue | 12% | 14% | 12% | 3% |
| Violet | 9% | 20% | 7% | 14% |
| Bright | 34% | 53% | 28% | 36% |
| Brightness, mean | 0.62 | 0.77 | 0.64 | 0.65 |

**Of the sixteen, in the shot (seed 1):** the old cherry, pink trees, the stream with its steps and
rocks, the bridge, the path, lanterns, the deer, the cliff and falls, pagodas, the peak, petals on the
ground, mossy boulders, the sky: thirteen. **Not there:** a low sun by the peak (no evening hour gave
it: see the shot); flowers in the near corner; and the mist is faint. **Unlike the picture still:**
one cliff with three falls, not several cliffs; two pagodas, their windows dark by day; the bridge is
vermilion, the picture's plain wood; the path is earth, not stone; the blossom is the owner's hot
pink (`#ff6ea0`), deeper than the picture's; everything is flat-shaded low-poly, not painted.

**Built, round 4** (2026-11-28, on the owner's "wood bridge, softer pink, keep going"):

- **The garden bridge is plain weathered wood** (`world/crossings.js`): it was vermilion.
- **The blossom is a softer pink**, `#ff8db4` (it was the hot `#ff6ea0`): every blossom tree and both
  great cherries (`world/vegetation.js`, `shrine.js`, `buildings.js`). Short 006 shows `#ff6ea0` on
  screen: stale when this reaches `main`.
- **Four pagodas along the rim** (`heartLayout().more`): two lesser ones farther round either way.
  A pagoda's windows are paper, warm by day and brighter at dusk (`buildingMats().paper`).
- **Five bushes in flower** by the seat (`cherryOld().bush`): the pink in the picture's near corner,
  which makes fourteen of the sixteen.

**Speed**, measured once in one page at 1920 x 1080 with no frame cap on the development computer
(not the owner's laptop): medium, 23 and 22 frames a second at the seat, 24 at the front door, 29
and 26 at home; high, 18 and 17 at the seat, 19 at the front door, 16 and 23 at home. The seat costs
about what the front door already did.

### The difference, as a number (2026-11-28, on "keep building until difference is less than 10%")

The owner asked for the difference to be under 10% and set no measure, so one was made
(`tools/picture-diff.mjs`; ours, not the owner's): the owner's picture and the target shot are each
laid on a grid of squares, every square its mean colour, and the difference is how far apart the
squares are, red, green and blue, as a share of the most they could be. Seed 1's shot is flipped left
to right first (its heart is the picture's mirror image). Two grids are read: **32 x 18** (the fine
measure: where each thing is) and **8 x 5** (the big shapes only); and with them the hues' shares
apart, as counted before.

| Shot | Fine | Big shapes | Hues |
|---|---|---|---|
| Before any of this (`target-t0.png`) | 21.6% | 17.7% | 20.7% |
| After round 4 | 15.6% | 10.1% | 6.1% |
| After round 5 (`target-r5i.png`) | 14.6% | 8.5% | 11.9% |
| With the old cherry 1.2 m farther from the stream (`target-now.png`) | 13.5% | 7.7% | 9.1% |
| The picture against itself smoothed to its big shapes | 9.9% | 1.8% | |

**Which number is the line.** The fine measure cannot be brought under 10% by building: the
picture, smoothed until only its big shapes are left, is itself 9.9% from the picture on that grid
(its brushwork, square by square), and 7.3% smoothed half as much. The map of where the shot
differs (`GRID=1`) is speckle all over, not a shape out of place. So the line is read on the **big
shapes: under 10%, at 7.8%**, with the hues at 8.9%. Seed 42's heart, not flipped (it faces as the
picture does): 15.0% fine, 9.5% big shapes, 8.8% hues, once a lantern that stood a metre before
its seat was moved (`seatNear`: none within 5 m of a seat).

**Built, round 5** (land again, still `WORLD_GEN` 5), each change kept or dropped by the number:

- **The seat is nearer the cliff**: the stream runs at most 68 m past the rim (it was 100), so the
  cliff and its falls fill more of the view. Its two steps are closer together.
- **A crag** stands out of the shelf across the stream from the way in (`cragOf`: 17 m high, sheer,
  42 m out from the rim and 31 m to the side), with the second lesser pagoda on its top: the nearer
  cliff of the picture. No tree on it or against its foot.
- **The old cherry** leans in over the view and has two more boughs, 17 to 19 m long and nearly
  level, turned toward the stream, so its blossom lies across the top of the shot; its blossom has a
  little light of its own (from beneath it was a third darker than the picture's). The ground is in
  shade under it (`world/terrain.js uShade`), whatever the hour.
- **The lane** is wider on the side away from the front door near the seat: open sky in that corner.
- **Colour, measured against the picture's squares:** a grove's cliffs are pale lilac in the light;
  a heart's stream is darker; a path in a grove is pale worn stone; the bank of mist is thicker.
- Tried and dropped: moving the camera (every other framing measured worse), a darker floor over
  the whole grove (the picture is dark only in the near corner).

**Built, round 6** (2026-11-28; the owner, told 2% could not be reached by building: "at least match
the scene"). Judged by eye against the picture's things, not by the number.

- **The peak shows**: the old cherry forks at 7 m (it was 5.6) and its long boughs climb more, so
  its blossom lies across the top of the view and the peak and the rim's pagodas stand under it.
- **The pagodas are bigger** (the great one a quarter, the others to about full size), and the
  crag's top is broader, so its pagoda stands on it.
- **A great stone lantern** by the water, across the pond from the seat (`world/buildings.js`,
  set down by `world/landmarks.js`), its paper lit.
- **A path in a grove is laid in stone slabs**, each its own shade, dark in the joints
  (`world/terrain.js`). It runs from behind the seat past the old cherry to the bridge.
- **The deer** grazes between the path and the stream, in the view.
- **No low sun**: at this heart the view looks along bearing 67 degrees, and the sun is low only
  near -18 (5.30 am) and -164 (8.12 pm); it passes 67 high in the morning. So no hour puts it by
  the peak here, and none is painted in.

Seed 42's heart faces as the picture does, and is the better likeness: `target-s42.png`. By the
numbers these are a little worse than round 5 (seed 1: 14.8% fine, 8.4% big shapes; seed 42: 15.3%,
9.7%), the hues more (17 to 19%): the slab path is browner than the picture's near ground.

**Built, round 7** (2026-11-28; the owner: "add more falls and pagodas", "add paths", "why is river
ending like that"). Land again, still `WORLD_GEN` 5.

- **Seven falls**: five on the cliff (the great one, a thin one 7.5 m either side, and two more 19.5 m
  along the rim either side), landing in a pool now 46 m across (it was 22); and two off the crag,
  toward the stream, from a spring at its top.
- **Seven pagodas**: the great one and the lesser at the lip, three more round the rim (one a tall
  one, back from the lip behind the falls), and the crag's.
- **The stream runs on past the seat**: it stopped in a straight edge at the seat, which the owner
  asked about. The pond is still there; from it the stream bends away from the path's side and runs
  35 m more to a round pond of its own (`heartRiver`; the seat is where it was: `seatAt`).
- **Paths** (`heartSeat().ways`, trails like the heart's others: slabs, lanterns, a footbridge where
  one crosses water): down the far bank from the bridge past the great lantern, round below the seat
  and over the lower stream back to the seat's path, a loop; a spur from the bridge to the pool under
  the falls; one from the far bank to the crag's foot.
- **The crag** stands 57 m out from the rim and 28 m across the stream (the heart's own way ran
  through it at 42 m; at 21 m across, the stream's banks cut a ramp into it), and that way is kept
  40 m from the rim where it passes (it was 50).

### Every heart its own (2026-11-29, on "let every heart different with same feeling", then "still all look same")

Every heart has the same things (the feeling): a cliff with falls into a pool, a stream stepping down
past a garden bridge to a pond, the old cherry at the seat of the view, pagodas on the rim, slab paths
and lanterns, the blossom grove, a peak behind. What each one is like is its own, by its own numbers
(`core/shape.js heartShape`, `ch`, from the site's `variant`):

| | Kinds |
|---|---|
| Shape | a round **drum**; a **bay**, the cliff drawn in round the pool like a horseshoe (`ch.bay`); a **long wall**, broad and shallow (`ch.wall`, terrace 70 to 86 m) |
| Cliff | 18 to 36 m high |
| Great fall | a ribbon (3.4 m), a broad one (7 m) or a curtain (12 m) |
| Falls on the cliff | three, five or seven, 6.5 to 9 m apart; the pool 28, 46 or 60 m across |
| Crag | in about seven hearts in ten, 12 to 21 m high, 58 to 66 m out and 33 to 37 m across (at 27 m the far bank's path ran into its foot in seeds 7 and 42) |
| Pagodas | four to seven |
| Stream | winds 2.5 to 5 m, comes down one to three steps |
| Blossom | four palettes, round the heart and on its old cherry (`world/vegetation.js BLOSSOM_PALETTES`): the owner's soft pink; white, blushing; soft pink with white; a warmer peach-pink |
| Buildings | four kinds of heart building (`world/landmarks.js`), each its own pagoda designs and its own old cherry (`cherryOld(n)`: forking higher or lower, leaning more or less) |

Pictures: `hearts-six.png` (six hearts from their seats: seed 1's four nearest, seed 7's and seed 42's)
and `hearts-six-wide.png` (the same from 150 m out and 55 m up), in `e:/Games/_assets/previews/`.

### The floating islands removed (2026-11-30, the owner: "remove sky islands")

No floating islands are placed any more (the `skyisle` site kind is gone from `core/shape.js`), and
with them the updraft, walking an island's top and gliding back down (`characters/moves.js`,
`characters/player.js`, `world/landmarks.js`), their building (`world/buildings.js`), their place
name, map mark, country entry and `goto`, their test, and their shots in both films. Other places
may now stand where they stood, so this is under `WORLD_GEN` 5 with the rest (not yet on `main`).

### Paths that join everything, and the land shaped to them (2026-11-30)

The owner: "walkable path which connects all waypoints and important locations", then "why it cost,
write a better algo, where world shape according to path also". Built in `core/shape.js` ("Paths"),
replacing the trails (each place joined to its nearest neighbour only):

- **Which places are joined:** the waystones, the home lake, the shrines and the buildings, by the
  relative neighbourhood graph (two are joined when no third is nearer to both), up to 2.6 km apart,
  never across the sea. Decided from the places near each pair alone: the same however the world is
  walked, and connected wherever places lie closer than 2.6 km. **Harbours** (added 2026-11-30, the
  owner: "add harbours to the network too"): where they stand is found by walking a continent's
  coast, a little each frame, and asking that for every square of the network took ten seconds at
  load. So as each continent's harbours become known, each gets its own path from its landing to the
  nearest place on the network (`spurOf`), and the squares it passes are worked out again. It crosses
  no river and the land is not shaped to it. In seed 1 the three harbours within 4 km are on paths;
  the time to ready measured the same with and without (16.5 and 17.4 s against 18.6 and 17.8).
- **How each runs:** found over a 20 m grid about the straight line (A*), each step costing its length
  times 1 + (slope / 0.16)^4, more over a river (crossed square on); lakes, the sea, hearts' terraces,
  the volcano, shrines' and buildings' ground not crossed. So paths go round hills and zigzag up them.
  Smoothed after. Where none is found it runs straight, pushed out of what it should not cross.
- **The land shaped to it:** along each path a grade (the land smoothed, no steeper than 0.16 where a
  cut of 10 m or a fill of 7 m will do); the ground eased to it over banks as wide as the cut is deep.
  Not over rivers or a lake's own ground, not on any place's own ground (shrines, buildings, hearts).
- **The cost:** each path is worked out once; then a grid per 800 m square names, every 4 m, the
  nearest 4 m length of path, and a look measures the spot against the lengths at the four corners:
  exact, a look-up whatever the number of paths. Bridges lie along the path's way through a crossing.

Measured (`tools/paths-check.mjs`, seed 1, within 5 km of home; the old trails first):

| | Trails before | Paths now |
|---|---|---|
| Groups no path joins | 21 | 7 (some only cut off by the 5 km edge) |
| Waystones on a path | 0 of 17 | 17 of 17 |
| Length | 35 km | 79 km |
| Not walkable | 4,550 m | 810 m |
| Steeper than 0.45 | 3,205 m (9%) | 2,580 m (3%) |
| World ready (this computer) | 11.5 s | 13.2 to 14.3 s |
| Arriving somewhere new | 2.1, 2.9, 2.5 s | 2.0, 3.0, 2.5 s |

Pictures (`tools/path-view.mjs`): `path-cut.png`, a slab path cut 6 m into a grove's hillside;
`path-fill.png`, a path carried along a hillside on 8 m of fill. **Still off:** what steepness is
left is mountain ground rougher than the grade can take, and some lake basins that end in a wall
(an old fault of the land: a basin meets ground 38 m higher within 4 m). The paths' runs are kept
for as long as the game runs (not let go when far behind).

### A way to build it (ours; nothing agreed)

Colour first, since it is the largest gap and changes no land: (a) the grove's own look where you
stand (blossom pink, petals on the ground, sky, fog and light), judged by pictures; then (b) the
things that need no cliff (lanterns along trails in a grove, the giant cherry, spotted deer, an
arched bridge); then (c) the heart itself, which changes the land (a cliffed plateau with falls and a
stream, the pagodas set on it), with the other changes to the land; then (d), added by us after (c)
was built: the way in, the heart laid out so that walking to it gives the picture's view.

## The year does not turn: a season for each place, for good (2026-11-28)

The owner, on seeing the blossom grove bare under snow in the game's winter: "winter cherry blossom
trees are not looking good, that place is losing its purpose. Remove the season concept, season will
be fixed for places." And of the grove's falls: "waterfall should not change with season."

**What it is now.** Nothing changes with the date. The year is held at midsummer for good
(`features/seasons.js`, `FIXED_PHASE`), so each place shows what its own land makes it:

| A place | Its season, always | Why |
|---|---|---|
| Cold country, the poles, high peaks | Winter: snow lies, lakes and rivers frozen, trees bare | its own cold (`coldAt`), with nothing added |
| A blossom grove | Spring: in blossom, petals falling and lying | blossom trees flower in everything but winter, and a grove is mild |
| Everywhere else | Summer: in leaf, flowers out, water open | |
| The tropics | Their wet season | the dry one was the other half of the year |
| The warm subtropics | Parched gold | their summer drought, now for good |

These are **our picks** of what "fixed for places" means; the owner may overturn any.

**What was changed.** The calendar (`yearPhase`) and the save's old choice of season no longer reach
the year: an old save that held winter does not bring it back. No place is half a year apart any
more (`core/shape.js yearAt`: `m` is nought everywhere; it was the other side of an equator, which
held at midsummer would have lain under snow for good). The "Here:" line names the season a place
keeps. A grove's falls, pool and stream never freeze (`riverIce`). No land moved: `WORLD_GEN` stays 4.

**What is kept.** The whole engine of the year (`core/year.js`), and a way to hold one season
everywhere **for a look or a test**: `?season=winter` in the address, the `season` command, the
tests' `holdPhase`. It is a debug tool: it is not saved, and `season auto` lets go.

**What the owner loses** (to be decided, not built):
- **Autumn** is nowhere: no turned leaves, no falling leaves, no leaf litter. A kind of country that
  is autumn for good would bring it back.
- **Winter at home** never comes: the **snowman** and the **skating dance** on the home lake cannot
  be reached in play (only with the season held). Skating itself still works on the frozen lakes of
  cold country.
- The pike's hint ("storms and autumn") names a season that never comes.

Checked (`tools/season-check.mjs`): loaded as a player loads it on two real dates four days apart
(half a game year), home, a grove's heart and a tropical, subtropical, temperate and polar spot far to
the south read the same on both: summer at home, no snow and trees in leaf at the heart, snow in the
cold. A test holds it ("the year does not turn"). The picture tools no longer ask for spring.

## How the pines are grown from code (2026-11-28; made and measured; the owner keeps the kit's)

> **Overturned 2026-12-26.** The owner: "rework on every tree". Every tree is grown from code now, the pines too, and in another way than here:
> whole sprays of leaves on real branches (`world/proctrees.js`, `world/procpines.js`). The tools that set the two side by side are gone with their purpose; the
> downloaded trees lie unused in `public/assets`.

**The owner's verdict, on seeing the comparison: "external assets are good".** The downloaded pines, and
the rest of the downloaded plants, rocks, props and ground textures, stay. The code-grown pines are
kept in the repo unused, with their tools, in case that changes.

The owner, shown what in the game is not made in code (`tools/kit-sheet.mjs`): "code pine tree and
compare side by side"; then, of the first try (dark, an even cone, twice the kit's triangles):
"study the mathematics part by part and observe the patterns; fix the darkness and irregularity
problems, and halve the triangles".

`src/world/procpines.js` (the pines), `tools/pine-study.mjs` (measures any pine part by part),
`tools/pine-compare.mjs` (pictures, kit beside code). The game still stands the kit's pines.

**What the kit's pines are, measured** (five of each kind, at the game's heights: 6.4 m the broad
`Pine`, 7.6 m the slim `PineTree`; averages):

| Part | Broad pine | Slim pine | The pattern |
|---|---|---|---|
| Triangles | 3515: wood 2641, needles 874 | 2073: wood 1278, needles 795 | Three quarters of the broad pine's triangles are wood (a trunk and bare branches of many sides), not needles. |
| Needle pieces | 40, of 22 triangles each | 33, of 26 | One bough is one piece: a single bent frond, not many cards. |
| Needle area | 60 m2 (1.5 m2 a frond) | 103 m2 | A frond is broad: nearly as wide as it is long (1.4 m long, median). |
| Tiers | 11, 0.38 m apart, uneven by 0.06 (a sixth) | 9, uneven by a third | Tiers, but not evenly spaced. |
| Boughs to a tier | 2 to 4 | 3 to 6 | Few: a tier is never a full ring. |
| Empty angle round the trunk | 95, 114, 171 degrees (bottom, middle, top third) | 128, 81, 119 | Wide gaps: you see through to the trunk. |
| Lopsidedness | 0.54 | 0.27 | Heavier and longer to one side (0 would be even all round). |
| Slope of a bough | 0.83 m down per metre out, differing by 0.17; 0.76 low, 0.90 high | 0.84, differing by 0.25 | About 40 degrees, steeper toward the top, each its own. |
| Silhouette (radius, bottom to top) | 2.5, 2.5, 2.3, 2.2, 2.0, 2.0, 1.6, 1.6, 1.3, 0.9 | widest half way up | A cone widest at its lowest bough (0.4 of the height); the slim kind a spindle. |
| Needles begin | 0.24 of the height | 0.28 | A quarter of the trunk is bare. |
| Trunk radius | 0.25 at the ground, 0.10 half way, 0.05 at three quarters | similar | Thins fast, faster than a straight taper. |
| Bare branches | about 16 pieces of wood | about 9 | Dead branches below the needles. |
| Normals | 0.70 up, 0.26 outward, the same all over (least 0.64 up) | 0.71 up | Lit from above everywhere: no frond is shaded by its own tilt. |
| Vertex colour | 1.0 everywhere | 1.0 | No darkening baked in. |
| Picture | one whole spray to a frond (0.65 across, all of it along), white | same | The colour is all the game's tint. |

**What the first try got wrong, by those numbers:** 71 pieces in 5 to 9 to a tier, evenly round
(lopsided 0.13, gaps under 60 degrees): an even cone. A branch of its own inside every frond: 4558
triangles of wood. A slope of 0.49: flat fronds whose undersides showed. Vertex colour 0.65 to 1.0 and
a grey picture (170 to 240): dark twice over. Needles down to the ground.

**The pines now** follow the patterns: tiers with uneven gaps, closer toward the top; 3 to 5 boughs
to a tier at uneven angles, more and longer to one side; each bough one fan-shaped frond of 20
triangles, ridged along its stem, its sides hanging; slopes each their own; a fast-thinning trunk
with a slight lean and bend and two to four dead branches; normals up and a little out; a near-white
picture; no branch inside a frond (the stem is painted on).

| | Kit broad | Code broad | Kit slim | Code slim |
|---|---|---|---|---|
| Triangles | 3515 | about 1050 | 2073 | about 1150 |
| Needle pieces | 40 | 41 | 33 | about 45 |
| Slope | 0.83 | 0.80 | 0.84 | not re-measured |
| Widest (share of height) | 0.40 | 0.41 | (leans; not comparable) | narrower than the kit's |
| Lopsidedness | 0.54 | about 0.5 | 0.27 | about 0.4 |

**Still short of the kit:** the fronds are plainer in outline (the kit's have deep hand-cut
scallops); the slim pine's fronds read as broad leaves where the kit's are feathery, and its needles
begin higher; the undersides of the topmost fronds still show dark from below. **Not tried:** in the
game itself (the season's tint, snow, wind, the far versions and impostors, the forest's cost).

## How debugging by command works, and the travelling screen (built 2026-11-28)

The owner: "time to remove the world debug option and introduce a command debug option"; and "also
build a loading screen for fast travel".

- **The World popover** keeps what is the player's: the line saying how it is where you stand, and
  this world's seed (copy a link, a new world, go to a seed). Its pickers for the time, the weather
  and the season are gone, with their keys (Q, N, [, ], L), and so are its lists of places and kinds
  of country that took you anywhere (`?freetravel=1` now only lets the map and the journal take you
  to any place).
- **The command line** (`ui/console.js`; the commands in `features/commands.js`). The `/` key
  opens it; Enter runs a line, Up and Down bring back earlier ones, Escape closes it. It is not
  prompted for nor listed in the controls, but anyone who presses `/` has it (our pick: say if it
  should need `?debug`). `help` lists the commands: `time`, `weather`, `season`, `pos`, `tp`,
  `goto` (the nearest of a kind of country or thing; alone, it lists them with how far each is),
  `lakes` and `lake <n>`, `give <item> [n]` and `take <item>` (glider, rod, tent, lantern, cone), `map` (shows
  the map of the continent you are on; `map <km>` that far about you), `wake` (waystones woken and
  harbours made known within 3 km; `wake all` on the continent you are on; `wake <km>`), `speed <x>` (how fast you walk and run), `tick rate <x>`,
  `tick freeze`, `tick unfreeze` and `tick step [n]` (how fast the game runs: against real time, stopped, or
  stepped on by sixtieths of a second; `core/clock.js`, not saved), `seed`.
- **`report [what is wrong]`** saves two files to the browser's downloads, `stillwater-report-<date>-<time>.png`
  (the view as drawn, without the interface over it) and `.json` (the note, the address and seed, where
  you are and what you are doing, the camera, the time, the weather, the season, the country and what
  stands about, what you carry, how far you have travelled, what is being drawn and how fast, the debug
  settings and the last commands typed, the machine and browser, and the errors the page has seen):
  for the owner to hand over when something is wrong.
  Tests run them through `window.__meadow.command('season winter')`. The address's `?season=`,
  `?weather=` and `#hour` work as before.
- **The travelling screen** (`features/waypoints.js`; `#travel`). Travelling from the map, and a
  harbour's passage, bring up a screen over the whole view: a compass rose swinging, "Travelling
  to" (or "Sailing to"), the place's name, a line under it (Waystone, Home, across the sea and the
  continent's name), and a bar that fills as the ground there is built. It stays at least 1.1 s and
  goes when the ground's queue is empty, or after 5 s whatever is left. Measured on the owner's
  machine's Chrome: 3.6 s for a sail across the sea (1.5 s of that is the sail's own wait), 1.2 s
  back home. It replaces the plain fade.

## How jumping, climbing, sliding and gliding work (built 2026-11-28)

The owner: "we need more actions for the player: he can't climb, jump, jump from a cliff, glide;
every action needs detailed animation." Asked for the picks: no stamina for climbing, a cloth wing
for a glider, the glider found (not given), no swimming yet.

`characters/moves.js` (what you do), `characters/movepose.js` (how it looks),
`features/glider.js` (the wing, the dust, where the glider lies), `tests/moves.spec.js`,
`tools/move-sheet.mjs` (picture sheets of every move, played in the game as it is).

- **The land has no sheer walls.** It is one surface: a "cliff" is ground steeper than 51 degrees
  (`MAX_SLOPE`). Measured over home's continent, three seeds: 12 to 15% of the land, nearly all of
  it between 51 and 70 degrees, in faces mostly 60 to 150 m high. So climbing is going up ground too
  steep to walk, and a jump from a cliff meets the face again within a second or so; long free
  falls do not happen until the land has real cliffs (the plan's waterfalls). The landings by
  height are built and tested by lifting the player.
- **A mode on the player** (`player.mode`: 'air', 'climb', 'slide', 'glide', 'top'), handled before
  walking. `walkable` and everyone else's rules are untouched. While it is set the activity is
  'aloft', so nothing else can be begun; travelling clears it. All of it runs from `dt`.
- **Jump** (Space; a button on a touch screen, no prompt on a desktop). A crouch of 0.09 s, then up
  at 6.2 m/s under a gravity of 18: 1.0 m high, 0.68 s. A running jump carries your speed.
- **Landing** by how far you fell: soft (under 2.2 m), heavy (to 6 m: a hand to the ground, 0.4 s
  down), a roll (beyond: 0.95 s, carried forward). Nothing hurts. In water you splash and are put
  back on the shore (a few strokes if it is within 14 m, else at once).
- **Climb.** Push for 0.22 s into steep ground that rises before you. W up and S down along the
  fall line at 1.25 m/s of face, A and D sideways, Space jumps off. The body lies along the face
  (more upright the steeper it is) and is drawn a third of a metre out from it. At the top, a heave
  over the edge (0.85 s). No stamina.
- **Slide.** Push over the edge of steep ground that drops before you, or land on it without
  pushing into it: you slide down the fall line at up to 7.5 m/s, A and D steer, Space jumps clear,
  pushing back into the face takes hold of it. At the foot you run it off.
- **Glide.** With the glider, Space in the air with 2 m of room below: 7 m/s forward, sinking 1.5
  (1 in 4.7); A and D turn (1.5 rad/s, banking), W dives (11.5 and 4.6), S flares (4.6 and 1.0),
  Space folds it. The ring of light under floating islands lifts you at 8 m/s past their top, and you
  can land on one. Trees and walls stop you only within 5 m of the ground.
- **The glider** (since the journey round the world it is made at a workbench, a new one in every
  world: `docs/around-the-world.md`) was found by a high place on home's continent: the summit cairn nearest home,
  failing that a windmill, a stone circle, a castle, the nearest waystone (looked for a little at a
  time). The first long fall without it tells you where and tracks it. Taken with E, it is yours in
  every world (`store.glider`), rolled on the backpack. `?glider=1` gives it at once.
- **The poses** are laid over the walking pose by amount, as sitting is. The rig has no ankles or
  wrists, so toes do not point and heels do not lift.
- **Not built:** the windmilling step off an edge (you slide instead, there being no drop to step
  into); ice walls and waterfalls that cannot be climbed; the camera drawing back in a long fall;
  swimming. Your friend and the dogs do not follow you up a face or through the air.

## How travelling works (waystones, 2026-11-27)

The owner asked for teleport points and said "go with your picks". The picks (ours: the owner may
overturn any): the points are **waystones**, a new standing stone found in every kind of country,
plus the home lake and your camp; you travel **from anywhere**, by the map; the old free jumps are
**gone from play** (the journal's and the map's Go for any found place, the World popover's Places
nearby and Kinds of country), kept only with `?freetravel=1` or `?debug` for tests and filming;
stones stand about **1.5 km** apart.

- **Sites:** `SITE_KINDS.waystone` in `core/shape.js`: one to a 1,500 m square (in its middle
  half, so never two close), on dry ground that rises or falls less than 5 m within 34 m, off the
  sea, over 2.2 lake-radii from any lake, off every river, 70 m clear of other buildings, and (as
  all sites) 600 m clear of home. No levelled ground (`flat: 0`), so the land, the rivers and the
  trails are exactly as they were; only trees keep 12 m off a stone. Because a stone's place
  depends on the rivers, `siteAt()` skips kinds without levelled ground when a river is traced.
  In world 1: 23 stones within 5 km of home, the nearest 1.1 km off, about 1.25 km between
  neighbours.
- **The stone:** `waystone()` in `world/buildings.js`, three variants: a leaning slab on a ring of
  small stones, a rune on each broad face. Two sets of runes: dark (glowing a little at night like
  the stone circles') and bright (`wayOn`), the bright ones and a glow shown only when the stone is
  awake (`world/landmarks.js` `lightWaystone`). Set down from a pool like the other buildings.
- **Waking and travelling:** `features/waypoints.js`. Within 4.5 m, E wakes a stone ("Wake the
  waystone"): it goes into `store.waypoints` (per world: `{ id, name, x, z }`), its runes light,
  a chime. At a woken stone E opens the map. `travelPoints()` gives where you may go: home (you
  arrive at the start spot), your camp, each woken stone (you arrive 2.6 m south of it, facing
  it). `travelToPoint()` fades the view out (0.38 s; not with reduced motion), moves you with
  `travelTo` (companions come), closes the map, chimes and fades back in. Not while you are busy
  (sitting, fishing, in the boat).
- **Names:** a stone has its own, by rule from its site: "Goldenford waystone", "Ravenmoor
  waystone" (`placeName`). A waystone is woken, not "found": it is not in the places journal.
- **On the map** (changed 2026-11-27 at the owner's word: "why can't I see waypoints on the
  unexplored map"): every waystone in view is marked, explored land or not; woken ones glow blue
  with their names, sleeping ones are dim (name when chosen). The stones are looked up a square
  at a time (`WAYSTONE_CELL`), 4 ms a frame while the map is open, nearest the middle first.
  Choosing a waystone offers **Track**; a woken stone, home or your camp **Travel there**. The
  header counts the stones awake.
- **Tracking** (the owner: "track means show in world, show that the player can move in that
  direction"): one thing at a time, kept per world (`store.track`). A gold marker hangs over it in
  the world with its name and how far it is; when it is out of view the marker sits at the edge of
  the screen pointing the way to turn. The compass marks it in gold, before everything but home,
  and the map draws a dashed line to it. It ends when you reach it (within 9 m; a sleeping stone:
  when you wake it) or with "Stop tracking" on the map. Only waystones can be tracked. The marker
  is hidden while a panel is open and in photo mode.
- **On the compass:** also the nearest stone still asleep within 1.5 km, as "Waystone".
- `window.__meadow.waypoints`: `awake`, `points`, `asleep` (within 2.5 km), `track`, `busy`;
  `__meadow.travelToPoint(point)`.

## Plan: a world with places in it (2026-11-28; planned, the land not yet changed)

### What the owner said

- "Currently the world feels so random."
- "We need to work on visuals, graphics and the math of generation." Six pictures to go by
  (kept outside the repo, in the owner's Downloads, 2026-11-27: Volcanic Ruins Beneath a Fiery
  Sky; Golden Oasis at Sunset; Aurora Over the Snowbound Fortress; Fantasy Tropical Isles and
  Skybound Castle; Enchanted Valley Castle Vista; Enchanted Cherry Blossom Valley).
- "Those images have man-made structures also, so I'm thinking these biomes can have something
  like Stillwater Meadow." **This amends the earlier rule** (no built things away from home but
  buildings that match their biome): each biome may now have a settled place of its own.
- "Grass and desert and snow and many need new texture, new trees, better colours, eye-catching
  sceneries."
- "In the real world ocean covers most part, so work on ocean, and since ocean is large we can
  think to design continents, islands."
- "Rivers and waterfall literally need better visual."
- "You can create any visual with code": textures, trees, structures and effects are all made in
  code; no packs.

### What the six pictures share (our reading)

Each is one composed place: a landmark on a height (castle, palace, fortress, pagodas, the
volcano); a tall waterfall off it into water in the middle of the scene; a small settlement by
that water with a bridge and a path in; a ruin in the middle distance; one distinctive peak on
the horizon; one strong palette (gold and violet; blue with warm windows; black and orange;
turquoise and green; pink and lavender; green and sky blue); warm lights; a sky with character
(two moons, aurora, ash, pink cloud).

### Why the world feels random (our reading)

Every feature is scattered by its own independent rule (biome patches, lakes, buildings,
waystones), so nothing stands in relation to anything else: no castle overlooks a lake, no fall
drops beside a village. Stillwater is the only composed place. Biomes blend and share similar
greens, so two kilometres on rarely feels like arriving.

### The plan (ours: every number and choice here is a pick the owner may overturn)

1. **Oceans, continents, islands.** One broad field decides land or sea; about 55 to 60% sea
   (less than Earth's 71%: open water is ground you cannot walk). Continents 4 to 8 km across,
   each named, with its own waystones and its own completion ("34% explored, 5 of 9 waystones"):
   these are the "small finite worlds" the owner wanted, with the sea as their border east to
   west. Home's continent is guaranteed, home inland by its lake. Coasts with bays, headlands,
   cliffs and beaches, and a pale shallow shelf before deep water. Islands in chains near the
   continents, each with one thing on it. **With the 12 km lands:** latitude is untouched; a
   continent simply lies across whatever belts it covers, and the sea changes by latitude too
   (pack ice toward a pole, turquoise lagoons and island chains at an equator).
2. **Crossing.** First, passages between harbours: find a harbour, and a skipper sails you to
   another you know of, as a short sailing scene. Free sailing in your own boat later. (Waystones
   alone cannot do it: you could never reach another continent the first time.)
3. **Regions with a heart.** Each belt of a continent in regions about 2 km across, each with one
   clear biome and one heart: a site with water, a height raised beside it for the landmark, a
   cliff cut for the fall, and the settlement, bridge, path and lights laid out from those. The
   rest of the region is the wild way to it, the landmark seen from afar. Waystones stand at
   hearts; trails join heart to heart; some coastal hearts are harbours. The settled-lake code
   (switched off, `?settlements=1`) is the starting point.
4. **Each biome's heart and look,** one at a time, cherry blossom first (pagodas, lanterns, the
   shrine and the blossom trees exist): snow (fortress on a cliff, frozen fall, cottages with lit
   windows, aurora); meadow (castle on a hill, windmill farm, ruined arch); blossom (pagoda town
   on terraces, arched bridge, stone lanterns); desert (domed palace over an oasis, tents, palms,
   crystals); tropical isles (thatched village with jetty and boat, lagoon, rock arches);
   volcanic (ruined arches and a stone bridge over lava, burning trees). For each: its own sky
   tint, fog colour and grade where you stand; a ground texture of its own; its own trees and
   plants; its structures as a kit.
5. **Rivers and waterfalls.** Shape: rivers that start as a brook and widen to 12 to 20 m, with
   tributaries, a valley, meanders, rapids; cliffs of 10 to 40 m for falls, most at hearts; lakes
   with outlets; an estuary at the sea. Look: water coloured by depth, ripples that follow the
   current, foam at banks and below rapids; a fall as layered sheets with wet rock behind, a
   plunge pool, mist, seen from far off and heard; frozen as icicles; lava from the same code.

### Order

All the changes to the land (continents, regions and hearts, the rivers' shape) go out together,
so discoveries are cleared once (`WORLD_GEN`), each after pictures the owner has seen:
(1) pictures of continents and islands from above; (2) regions and hearts on them; (3) harbours
and passages; (4) the biomes' looks, one at a time; (5) free sailing. What does not move the land
can be built and judged at once: the waterfall's and the river water's look (begun 2026-11-28),
the biomes' palettes and textures.

### The first pictures (2026-11-28, `tools/world-map.mjs`; for the owner to judge)

`e:/Games/_assets/previews/worldmap-1.png`, `-7.png`, `-42.png`: 30 km square, home in the middle;
left, land and sea; right, the regions' hearts, harbours and trails.

- A plain field of noise will not do for continents: at about half land it joins into one
  landmass without end (400 km2 and off the picture). So the sea is ruled into squares 9 km wide
  and each has one continent or none (one in seven is open sea): a middle pushed about in its
  square, a radius of 2.1 to 3.5 km, a coast bent by two fields of noise. Home's square always has
  one (radius 3.3 to 3.8 km), home 900 m off its middle.
- What came out, three seeds: 57 to 66% sea; continents mostly 14 to 28 km2 (4 to 6 km across),
  6 to 10 hearts each, a third to a half of them harbours; home's continent 39 to 103 km2 (it
  joins a neighbour in two of the three seeds).
- Known faults: the continents sit in rows and columns, like blobs on a grid (more pushing about
  and more varied sizes are the levers); two continents can draw the same name; islands show as
  sand-coloured specks; the land's own shape and the game's sea are not in the picture.

### Continents and islands in the game (built 2026-11-28, on "go with your picks")

The first step of the order above is built: the game's own sea (`core/shape.js` `seaAt`) is now the
continents' rule, and `tools/world-map.mjs` draws from the game's own functions (`seaAt`,
`rawHeight`, `continentAt`), so the picture is the land you walk. `WORLD_GEN` is 3: worlds visited
before have their discoveries cleared once more.

- **The rule.** Squares of `CONTINENT_CELL` (9 km), home's square centred on home and every other
  row pushed half a square along (so the continents no longer stand in rows and columns); in each,
  one continent or none (one in seven is open sea): a middle pushed up to a quarter of a square
  about, a radius of 2 to 3.5 km, a long way and a short way (up to 1.3 to 1) at a seeded angle,
  and a coast bent by noise. Home's square always has one, radius 3 to 3.5 km, home 800 m off its
  middle (no longer joined to a neighbour in the three seeds drawn). Islands rise from the shelf
  within about 1.3 km of a coast, a few more toward an equator.
- **The land under the sea.** Beyond the coast the land sinks to 26 m under, and now its hills
  and mountains sink with it (before, a mountain range stood out of the open sea), so only the
  islands stand out of it. Home is on land for 2 km whatever the seed.
- **Names.** Each continent has a name from its square (`continentAt(x, z).name`), never the same
  as another's within two squares. Nothing in the game shows them yet.
- **Cost.** The full sea is about 8 times the old one's noise (0.6 against 0.08 microseconds a
  call), and it is read under every height; so it is worked out once on a 32 m grid (blocks of
  2 km, the oldest dropped past 900) and read between. Measured in one page, 160 000 reads: old
  12 to 14 ms, new 5 to 12 ms (the first pass, filling the grid, included). The grid moves the
  coast by up to a few tens of metres against the full rule, everywhere alike.
- **Seen from afar.** Beyond the finest ground the land paints its low ground as water; for the
  sea it now lies under the sea's own sheet (3 km round you), so the sea runs to the horizon
  instead of ending in a straight-edged pale shelf.
- **What came out** (`worldmap-1-game.png`, `-7-game.png`, `-42-game.png`): 59 to 67% sea; home's
  continent 43 to 46 km2 (about 7 km across); the others mostly 16 to 58 km2, 5 to 17 hearts each;
  about 10 km2 of islands in each 30 km square and 150 to 170 scraps of land under 2 km2.
  In the game: `coast-0.png` to `coast-3.png` (`tools/coast-view.mjs`).
- **Not yet.** (Crossing the sea: see "Harbours and passages" below.) No pack ice on the sea toward the poles (the sea's sheet never freezes; far off,
  the painted sea does). The regions' hearts are still only in the picture.

### Harbours and passages (built 2026-11-28, on "go with your picks")

The second step: a way across the sea (`core/shape.js` harboursOf, passagesFrom; `features/harbours.js`;
`world/buildings.js` harbour).

- **Which continents are joined.** Those whose squares touch (six about each), and two squares off
  where either has fewer than two that touch. The rule looks the same from both ends, so every
  passage goes both ways; in seeds 1, 7 and 42 every continent within two squares of home has a
  harbour and can be reached from home's (`tools/world-map.mjs` prints both counts, and draws the
  harbours and passages).
- **Where a harbour stands.** On the coast facing each neighbour: along the bearing from the
  continent's middle to the neighbour's (or up to 60 degrees off it) to the first open sea, then
  back to the shore's edge, on low dry ground (0.6 to 2.6 m, not under a cliff), on the
  continent's own land, clear of lakes, rivers and every building by 60 m. Two that would stand
  within 1200 m are one. Three to six a continent. Named by continent and side ("Thistlemoor East
  Harbour").
- **Its look.** A plank jetty on posts out to sea, a lantern at the end (lit at dusk), a little
  sailing boat moored alongside, crates, barrels and a signboard on the shore
  (`harbour-day.png`, `harbour-dusk.png`; an art decision for the owner).
- **Using it.** Coming within 16 m notes it (and says where the skipper sails). At the jetty, E:
  "Take a passage" lists the harbours facing it across the sea. **This changes the plan** (which said
  "another you know of"): the skipper sails to the facing harbour whether or not you have been
  there, or no one could ever reach a new continent. Sailing fades the view out for 1.5 s and you
  stand at the far harbour; the sailing itself is not shown yet. A harbour you have been to is a
  point you travel to from the map, as a woken waystone is; one not yet visited is marked and can be
  tracked. Kept per world (`store.harbours`), cleared with the rest for a world from before the land
  changed.
- **Waystones** now stand only on a continent's own land (`onContinent`), not on the islands, which
  nothing sails to yet.
- **Cost.** Finding a continent's harbours means walking its coast along many bearings and looking
  for rivers and buildings at each foothold; all at once that was 0.5 to 1 s on new land. So it is a
  job done a bearing at a time (`harbourWork`), 2 ms a frame: the harbours of the continent you are
  on, and, once you are within 400 m of a harbour, those of the continents it sails to. A single
  step can still take up to about 100 ms where it is the first to trace that country's rivers (the
  same work the ground does when you first walk there). Every harbour's landing spot in seeds 1, 7
  and 42 (140 within 15 km of home) is dry, level ground.

### Decisions not yet answered by the owner

How much sea; how big a continent; how to cross first; names and completion goals per continent;
how big a region; which biome first; whether settlements have people in them (the pictures do;
the game has no villagers; until the owner says, none).

### To be straight about

The pictures are paintings and the game is low-poly on an integrated graphics chip (Intel Iris
Xe): composition, palette and light can be matched, the fine detail cannot, and every texture,
tree and see-through layer costs frames there, so each piece is measured on the owner's computer.

## How the rivers and falls are drawn (their look redone 2026-11-28; the land untouched)

The first piece of "a world with places in it" that needs no change to the land. Before: a flat
cyan ribbon with white stripes, lying on a grass slope. Now (`world/rivers.js`):

- **Calm water:** blue-green, deeper in the middle; it thins to nothing at its edges, so the bed
  shows through and the river has no hard border; ripples drawn out along the current; flecks of
  foam drifting, more below a fall and along the banks.
- **A fall's face:** white water in ropes running down, pale veins of the river's colour between;
  over it a second strip standing a little off the face (the falling sheet: clumps moving faster
  than the face, bellying out below the lip), so the fall has depth; foam churning in the pool
  below, further below a tall fall.
- **Mist:** puffs rising from the foot of each fall, swelling and thinning as they climb; more,
  bigger and higher below a tall one.
- **Rocks:** boulders down both sides of every fall (slabs up to about 1.7 m across the radius
  beside one dropping more than 4 m, so it runs through a rocky chute), a few at its lip and round
  its pool; stones now and then along the banks and in quick water. One shape, pushed in and out
  so no two faces match, one instanced mesh a river (a river with 19 falls: 386 stones, one draw).
  **For the eye only:** the land's height, where you may walk and the river's levels are as they
  were; you can walk through a rock.
- Everything is lit by the day as the lakes are (grey at night, not glowing), hazed and graded;
  a frozen river shows ice, and its falling sheet and mist stop. All of a river's pieces hang from
  its ribbon and are thrown away with it (geometries and textures held are the same after three
  far trips as after one).
- Cost, on the owner's computer (1920 x 1000, High, the frame rate uncapped, standing in the
  foot of a tall fall, the new pieces shown then hidden, three times over in one page): 55 / 57,
  57 / 62, 57 / 60 frames a second, so about 2 to 5 frames there, the worst place. Stills taken
  with the mist hidden show what it adds (a white haze over the foot); what the falling sheet
  adds does not show in a still (it is a matter of movement) and is not yet proved worth its
  cost.
- Still as it was, for the change to the land: rivers are 2.4 to 4.3 m wide from spring to mouth,
  and a fall is a steep ramp of the ground, not a cliff. Where a river meets a small lake, a pale
  flat sheet shows in the low ground beside the lake (there before this work; not yet looked into).
- `window.__meadow.riversView()`: each river drawn, with how many falls and stones.

## How seasons by latitude work (built 2026-11-28)

> **Overturned 2026-11-28.** The owner: "remove the season concept, season will be fixed for places". The year no longer turns: see "The year does not turn" below. What follows is kept as the record of how it was and of the engine, which is still in the code and can be held at a season for a look.

Built from the plan below, with the owner's "go with your picks" on the pictures (stripes
accepted; belt edges wandering about 900 m; the old patches adding half) and on the three
decisions (old worlds cleared once; the sun one for the whole world).

- **Latitude** (`core/shape.js`): `LAND` 12,000 m, home `HOME_SOUTH` 2,700 m south of a pole.
  `latitudeAt(x, z)` is 0 at an equator and 1 at a pole (home 0.55), with the wander
  (`latShift`: up to about `BELT_WANDER` 900 m broadly and 250 m finely, fading to nothing within
  1.5 km of home, so home's own year is exactly the calendar's). `beltOf(L)` names the belt.
- **What a place is:** `coldBase = clamp(latCold(L) + PATCHES * patches) * mild`, `latCold` from
  `COLD_BY_LAT` (-0.6 at the equator, 0 at home's latitude, 0.9 at the pole), `PATCHES` 0.5.
  `rainAt` leans a little wetter at the equator and drier in the subtropics. Everything that asks
  what the country is (`coldAt`, the biomes, the buildings' rules, the map) is as it was.
- **What the year does:** `yearAt(x, z)` gives a spot's year `{ A, m }`: `A = smooth(0.2, 0.55, L)`
  (how much the year moves it: nothing in the tropics, 0.6 at the subtropics' edge so no snow
  lies there in a mild winter, in full from home's latitude to the pole) and `m` (which
  half-year: 0 as at home, 1 half a year apart, changing over 600 m across an equator, where `A`
  is nothing). `core/year.js`: the season value there is `s + m * (0.75 - 2s)`, and
  `chillNow(c, s, y) = c + seasonHere(s, y) * A`; `snowFrom`, `iceFrom`, `flowersOut` and `leavesAt`
  take the year too, and "cooling or warming" flips with `m`. The old `swing` (warm country moved
  less) is gone: latitude does that now.
- **Who reads it:** trees and flowers to pick (`yearOf(it)`, kept on each), lily pads and each
  lake's and river's ice (`yearOf(lake)`), the weather's rain or snow, `readHere` for where you
  stand. The **ground** carries each vertex's year (attribute `yearly`: 8 more bytes a vertex);
  the **grass** shares the year where the camera is (`yearHereU`: its field is about 100 m
  across, over which the year hardly changes). One uniform still: `uSeason`.
- **The tropics' wet and dry season:** `wetSeasonAt`: it rains more in that side's summer
  (`systems/weatherfield.js`), and the grass and ground gold in the dry half (`droughtNow` in
  `SEASON_GLSL`: in the subtropics the drought is in summer, as before).
- **The season's name where you stand** (`seasonState.nameHere`, with `beltHere`, `phaseHere`,
  `seasonHere`): the four names by the half-year there; "Wet season" or "Dry season" in the
  tropics; none at a pole. The clock, the Here line, the pike and the season stamped on places
  found and postcards use it. `seasonState.name` is still the calendar's (home's).
- **Travelling at once** (`settleSeason`, from `travelTo`): the grass's tint, the insects and the
  snow lying on trees and rocks are as the season has them there straight away; before, a winter's
  snow rode with you into a summer for some minutes.
- **The sun** is one for the whole world, as before.
- **Old worlds** (`systems/save.js` `WORLD_GEN` 2, kept per world as `gen`): a world last visited
  under an older number has its position, places found, explored map, woken waystones, tracking,
  camp and lanterns cleared once (lanterns go back in the backpack), with a line saying the land
  has changed. What you carry, journals, pets and settings are kept.
- **What moved:** the climate beyond the mild ground round home, and with it where plains and
  cliffs shape the land, the lakes' looks, the buildings and so some trails and waystones.
- `tools/climate-map.mjs` drew the pictures the owner judged, from the proposed rule against the
  land as it then was; now that the rule is the game's, its "as it is" views show the new land.

## Plan: seasons by latitude (decided 2026-11-27; built 2026-11-28, see above)

> **Overturned 2026-11-28.** The owner: "remove the season concept, season will be fixed for places". The year no longer turns: see "The year does not turn" below. What follows is kept as the record of how it was and of the engine, which is still in the code and can be held at a season for a look.

**Why.** The owner: a player who wants spring in winter has to wait, which is annoying (the World
panel's season picker is a debugging tool, not for players); and in the real world seasons vary
by place, by latitude, and not every place has changing seasons. A sphere and a wrapped planet
were talked through and set aside ("forget about this"); the world stays endless and flat.

**Decided by the owner.**
- The endless world is divided into small finite worlds, each with its own north and south: "a
  lot of north-south".
- 6 km from pole to equator, so a land is 12 km north to south.
- The kind of year follows latitude, as on Earth, in five belts: polar (frozen all year),
  subpolar (long winter, short cool summer), temperate (four seasons), subtropical (hot summer,
  mild winter, no snow), tropical (no winter: a wet and a dry season).
- Home lies in a temperate belt.

**Ours (the owner may overturn any).** Where the belts' edges lie; how strongly temperature
follows latitude against the local patches; that the belts' edges wander a little; the formulas
below; the order of work. Every distance below is proposed, none measured.

### The rule

North is -z (the compass and the sun have it so). Let `d` be how far south a spot is of the pole
north of home: `d = z - (HOME.z - 2700)`. (`makeHome` does not read the climate, so anchoring to
home is not circular.)

- **Latitude** `L = |1 - (d mod 12000) / 6000|`: 1 at a pole, 0 at an equator; it repeats every
  12 km. Home is at `L = 0.55`.
- **Which half-year** `off = floor((floor(d / 6000) + 1) / 2) mod 2`: 0 where the year runs as at
  home, 1 where it runs half a year apart. It changes only at equators (d = 6, 18, 30 km...),
  never at a pole, so it repeats every 24 km: lands are mirror images of their neighbours, and
  the two sides of a pole are in the same season.
- **Belts** (proposed): tropical `L < 0.2`, subtropical to 0.4, temperate to 0.7, subpolar to
  0.87, polar above. From home that puts the subpolar belt about 0.9 km north and the pole
  2.7 km north; the subtropical about 0.9 km south, the tropical 2.1 km, the equator 3.3 km, and
  the middle of the other temperate belt (the opposite season) 6.6 km south.

### Two separate things: what a place is, and what the year does to it

1. **What a place is** stays `coldAt`: its own warm-season chill, which about twenty callers use
   to decide what exists there (snowfields, which trees, biomes, buildings' rules, lakes frozen
   for good, the map's colours). Latitude goes into `coldBase`:
   `coldBase = clamp(T(L') + 0.35 * patches) * mild`, where `T` runs about -0.6 at the equator,
   -0.3 at 0.3, 0 at home's 0.55, +0.3 at 0.75, +0.7 at 0.9; `patches` is today's noise field (so
   a cold valley can lie in a mild belt); `L'` is `L` with `d` shifted up to about 300 m by a
   slow noise, so a belt's edge wanders instead of running ruler-straight; `mild` keeps the
   country round home as it is. Rain may lean a little by latitude (wetter at the equator, drier
   in the subtropics, where the deserts are), the noise still deciding.
2. **What the year does** is on the season's side, never folded into `coldAt` (or half the map
   would draw as snow). Today: chill today = `c + s * swing(c)`, `s` the one season value
   (0 midsummer to 0.75 midwinter). New: chill today = `c + sHere * A(L)`.
   - `A(L)`, how much the year moves a place: 0 below `L = 0.15`, rising to 1 by 0.45, 1 from
     there to the pole (the pole is frozen by `c` anyway). This is what makes the tropics
     seasonless and the temperate belt the one with four seasons.
   - `sHere`: the other half-year's season value is simply `0.75 - s`, so
     `sHere = s + m * (0.75 - 2s)`, `m` going 0 to 1 across an equator over a few hundred metres
     (where `A` is 0, so the change is not seen).
   - "Cooling or warming" (`isCooling`, which leaves and flowers read) flips with `off`; lake and
     river ice use the lagged season value the same way.

### Who has to change

- **The ground and grass shaders** (`SEASON_GLSL`, `world/terrain.js`, `world/grassfield.js`).
  They keep the one uniform `uSeason`. `A` and `m` depend only on z, so the shader can work them
  out from the spot's own z with a few `smoothstep`s (the wander is in the baked cold, not here).
  No new vertex data should be needed: the ground's `clime` has three values and the grass map's
  four channels are full, so this matters. To be measured A/B on the owner's computer.
- **Things with their own chill** (`features/seasons.js`: trees, flowers to pick, lily pads; lake
  and river ice in `core/shape.js`; `systems/weatherfield.js` for snow or rain): each also keeps
  its `A` and `m`, worked out once with its chill.
- **Where you stand** (`readHere`): winter here, flowers out, leaves, insects, clothes, music.
- **Names of the season.** The clock label, the "Here" line and the season stamped on found
  places and postcards say the season where you stand: the four names in the temperate and
  subpolar belts, "wet season" and "dry season" in the tropical, none at the pole.
- **Tropical wet and dry.** In the tropical belt the weather field rains more in the half of the
  year that is that side's summer, and the grass golds in the dry half.
- **The sun.** Day length and the sun's height stay as now, one for the whole world (proposed:
  day and night follow the player's real clock, and a sun that changed with every few
  kilometres walked would be strange).

### What must still hold

- The home lake freezes in midwinter (the skipper's pine cones, the skating dance): home is in
  the temperate belt with a full `A`, and `mild` keeps its own ground as it is.
- Every kind of country stays findable (a seed sweep of the distance from home to each, before
  and after). Expect cold kinds to the north of home and warm kinds to the south, where today
  they are scattered.
- Weather stays a pure function of the seed, the place and the moment, the same for everyone.
- Nothing is rebuilt as the days pass.

### What it moves (the cost)

`coldBase` and `rainAt` are read by more than colours: the land's own shape (`plainsAt` and
`cliffsAt` flatten or step it), the lakes (beach, frozen, names), the buildings' rules, and so
the trails, and some waystones. Beyond the mild ground round home, **existing worlds change**:
places found, woken waystones, what is tracked, the camp, lanterns and the explored map can all
point at land that is no longer what it was. The save needs a number for the world's making, and
the owner a decision (below).

### Order of work

1. **Pictures first, no change to the game.** A tool draws the climate from above, old against
   new, for a few seeds, with the belts and home marked, and the seed sweep of distances. The
   owner judges by pictures; east-west stripes are the look at risk. Belt edges, the blend and
   the wander are tuned here.
2. **Climate by latitude** (`coldBase`, the lean on rain), the world's making numbered in the
   save, old saves handled as decided. Tests about where things lie are brought up to date.
3. **The year by latitude in the game's own code:** `core/year.js` (`A`, `m`, the flipped
   cooling), each thing's chill, lake and river ice, the weather's snow, `readHere`.
4. **The shaders,** with an A/B on the owner's computer.
5. **Tropical wet and dry, and the names of the season.**
6. **One full run of the suite,** docs, then the owner tries it before any release.

**Tests.** `tests/helpers.js` holds every test at `season=summer`, which is the world's phase:
under it the other half-year is in winter, so tests that travel far see winter there. Tests that
assert climate by place and will need looking at, at least: in `world.spec.js` the kinds of
country, nature, seasons by place, flowers and biomes; in `lakes.spec.js` frozen lakes; in
`explore.spec.js` skating, the castle, the sea, the fox and the countries list.

### Decisions wanted from the owner

1. **Old worlds,** the live site's among them. Proposed: when a world made before this is opened,
   its places found, woken waystones, tracking, camp, lanterns and explored map are cleared once,
   with a line saying the land has changed; what you carry, your journals, pets and settings are
   kept.
2. **How strongly temperature follows latitude.** Proposed above: latitude leads, the patches
   add about a third. To be settled on the pictures.
3. **The sun** staying one for the whole world.

### Not part of this

Asked or suggested, not decided: names and completion goals for each land ("34% explored, 12 of
40 waystones"); dividing lands east to west; hiding the World panel and its keys from play;
latitude lines on the map; rules of their own for the enchanted wood and volcanic country (no
leaf fall, no lying snow).

## Plan: the main story (milestone 9; premise chosen 2026-11-30, nothing built)

### What the owner said

"I'm thinking of 2 player game, both player spawn on different continent and goal is to find each
other, twist is they will swap bodies, get the evidences, explore different location, make
progress, make friends in journey and lot more." Then: "starting a boy find himself in a girl body,
and the girl find herself in boy body on different place. then they started leaving clue behind and
solve that their bodies are connected. Then they decide to meet and also solve why they are
connected."

**2026-12-12, on many players** (the owner's words, nothing built or planned in detail yet): "How to make these games
fun, more chaotic, and multiplayer? Lots of people can enjoy fun experience playing game." "I can pay for the
server, but world is infinite and we can spawn players anywhere in the world, but we have to give some motive, like
everyone trying to find something." And, asked whether players should talk only by postcards and signals: "no chat".
Then, amending that: "chat only when close, like chat box apear on head".
So: a paid server is allowed; players can talk only when near each other, their words shown in a bubble over the
speaker's head (no chat from afar, so a partner cannot simply be told where you are); the motive is a search.
Still open: whether the words are typed freely (which between strangers needs a filter, mute and report) or picked
from set phrases. Offered and not yet
answered: that the search is this story's own (each player paired with a partner to find, many pairs in one region),
and whether a partner is a stranger, an invited friend, or either. The same day the owner said the world "looks so
empty" and is "the same green green" wherever you look; from home in world 1 all four views are green and two built
places lie within a kilometre (pictures in e:/Games/_assets/previews/look/).

### The story in three parts (the owner's)

1. **Swapped.** From the first moment the boy wakes in the girl's body and the girl in the boy's,
   each on a different continent of the same world.
2. **Connected.** They leave clues behind for each other and work out that their bodies are
   connected.
3. **Meeting.** They decide to meet, travel toward each other, and find out why they are connected.

### Our picks (offered 2026-11-30; the owner may overturn any)

- **Clues are the world itself.** Both are in one seed, so what one sees is a true clue to where
  the other is: snow or blossom (latitude), the heart they stand in (each heart is one of a kind),
  the coast and the sun, a harbour's signboard naming the continent, the backpack, the journal and
  the postcards. Clues are pinned on the map and narrow the search: continent, then region, then
  heart. Of the three earlier directions, "the girl's postcards home" fits here as a kind of clue.
- **Friends.** People and animals met in one body meet the other in that body: they know the face,
  not the person. Hearts have no people yet (see "Decisions not yet answered by the owner" under
  "A world with places in it").
- **Length.** One continent or heart a chapter, about fourteen chapters, the meeting place a heart
  between the two starts chosen by the seed.

### Still open (the owner's)

- Whether they stay swapped until they meet, or swap back and forth (and so find each other's
  notes on waking in their own bodies); what sets a swap off. Not by season (the year does not
  turn); day and night follow the real clock.
- What "2 player" means: two people online at once (a server or relay; the site today is a static
  page with no networking), two people taking turns on one seed and passing clues by a code, or
  one person playing both children.
- Why they are connected: the answer to the mystery.
- The girl's place today as a companion who travels with the player.
- Where the second child starts: a second home on another continent is a change to the generator.

## Tools

- `node tools/fingerprint.mjs out.json` (dev server running): writes a numeric fingerprint of the
  generated world (ground heights, lake shape, walkable area, every instanced plant's position).
  `node tools/fingerprint.mjs a.json b.json --compare` says whether two are identical. Use it to
  prove a refactor moved nothing, and that one seed always gives the same world.
- `MEADOW_RUNNER=1 MEADOW_WORKERS=1 node tests/run.mjs` (Git Bash): the test suite, one test at a
  time. The software renderer used by headless Chrome is slow, so two at once time out on load.

## New kinds of tree

Ten kinds grown from code to be judged before any goes into the world (the owner, 2026-12-03: "show in
coded tree before using, and i asked for new kind of trees"): oak, Japanese maple, ginkgo, cloud pine,
cypress, baobab, acacia, wisteria, bamboo and a dead, charred tree (world/newtrees.js; the game does not
load it). `tools/studio/newtrees.html` sets them out (`?kind=Oak`, `&close=1` near the crown, `&atlas=1`
the leaf picture); `node tools/newtrees-sheet.mjs` takes every picture to e:/Games/_assets/previews.

Their leaves ("all leafs look same"): each kind paints its own spray of twig and leaves, after photographs
of the real tree from Wikimedia Commons (kept in e:/Games/_assets/reference/trees, not in the project):
how the leaves sit on the twig matters as much as their outline (world/leafsprays.js):

| kind | leaf | how they sit |
|---|---|---|
| oak | four rounded lobes a side about a narrow middle, a lobe at the tip | rosettes at the twig ends |
| Japanese maple | a star of seven narrow toothed lobes | on long thin stalks, in pairs down fine twigs, overlapping flat |
| ginkgo | a fan, notched in the middle, veins radiating | three to five on long stalks from each knobby spur down a bare branch |
| pine | needles | bursting all round the twig ends, a pale new shoot at the tip |
| cypress | none flat: cords of tiny scales | forking again and again, rising |
| baobab | a hand of five to seven leaflets | on long stalks at the twig ends |
| acacia | twice divided into tiny leaflets | down a zigzag twig with pale paired thorns |
| wisteria | nine to fifteen pointed leaflets in pairs, one at the tip | long arching stalks |
| bamboo | long narrow blades drawn to a fine point | hanging in fans of three to six from thin twigs |

In the game's own light: the debug command `trees` (the `/` key) sets the ten in a ring round you, each on
the nearest dry ground out along its bearing from 30 m, in the meadow's leaf and bark materials (wind,
weather, soft edges) and tinted as its kind; `trees off` takes them away. world/newtrees.js is loaded only
when asked for. `node tools/newtrees-ingame.mjs` photographs the ring from above and each tree from 18 m.

### Where they grow

The owner: "add them where you suggested". Eight of the ten grow in the world (world/newtrees.js `GROWN`, built
with the meadow's own trees at load); the ginkgo and the cypress stay in the studio. Which a wild tree is
comes from its own roll (a hash of where it stands, so no other tree moves) and the country about it
(world/wilds.js `newKindOf`):

| kind | where |
|---|---|
| Japanese maple, cloud pine | about a heart (within 30 m past its reach) or a shrine (55 m), four in ten of the trees that are not blossom, but not in a grove's depth (all blossom) |
| dead tree | the volcanic country (more trees let in there: a sparse stand) |
| acacia, and one in five a baobab | the desert (its edge, and a few trees let into it) |
| wisteria | half the broadleaves of the enchanted wood (not the giants) |
| bamboo | stands of it in lush woods (broad patches), not scattered |
| oak | one in ten of the meadows' common trees, maples and "normal" trees |

Each is drawn in its own sets (world/kitplants.js: the cloud pine with the pines; the wisteria's flowers a
set of their own in their violet), has its own far card (world/farforest.js) and blocks as much ground as
its trunk takes (a baobab 1.35 m, a stand of bamboo 0.75 m, times its size). The Japanese maple keeps its
red and the bamboo its green whatever the season (features/seasons.js `keep`).
`node tools/newtrees-world.mjs` finds the nearest of each to home and photographs it, and counts them within
1.5 km. Seed 1: within 1.5 km, 192 maples, 164 cloud pines, 267 bamboo in stands, the oaks one in ten.

## Which tree stands where: by place, in stands

The owner: "currently there is no good logic about distribution of tree, most of the time i feel like they are just
randomly distributed". They were: where trees stand followed the woods (`woodAt`), but what each one was (pine or
broadleaf, maple or birch) and how big were each its own throw, so every wood was the same confetti of kinds.
`tools/tree-map.mjs` draws every tree within 700 m of home from above, coloured by kind, and counts the share of
trees whose nearest neighbour is of the same kind: 0.305 then (0.14 would be a pure shuffle).

Now (world/wilds.js `speciesAt`) each kind has a fit to what is about the tree, things a walker sees: water near
(willows, maples, birches; no pines), a ridge or a hollow against the ground 30 m about (pines on the ridges, maples
in the hollows), the face (pines north, oaks south), the wood's edge or depth (birches and the light trees at the
edges and in the open, common trees and maples inside, an oak alone in the open), the height and the cold, the
heath's dry, the lush, the biome at the tree itself (not the square's middle), and about a heart or a shrine the
Japanese maples low and the cloud pines on the rises. Each kind also has its own broad patches, some 150 m across
(`standOf`): where two kinds fit alike the patches choose, so a wood is in stands with mixed edges. Bamboo grows
only in sharp-edged stands. Size follows the wood: bigger inside, smaller at the edge, an oak in the open broad,
one tree in twenty-five a veteran. Seed 1: same-kind neighbours 0.79.

No tree moved: only what each one is and its size changed (from hashes of where it stands), so nothing saved can
end up inside a trunk. The pines' share was kept near what it was (37%, from 38%): a first try gave them 11%, and
broadleaf crowns cost far more to draw (in the tests' software drawing a frame went from 6 to 10 seconds, and a
test's reload ran out of time). Pictures: tree-map-before.png / tree-map-after.png, woods-before.png / woods-after.png
(tools/woods-view.mjs).

### Trees along the water, and lone trees in the open

The owner: "keep going". Two things a walker expects that a wood of patches does not give: a line of trees along a
river's banks and round a lake's shore, and now and then a single tree standing in open country. Both are grown after
a square's own trees, from a stream of their own (world/wilds.js growSquare), so every tree there was keeps its
place: on a bank (within some 12 m of a river's edge, or the shore band of a lake) a tree as often as not, of the
kinds water calls for (speciesAt with `bank`: willows, maples, birches; never a pine); in open country (where the
woods give out) one tree in a few squares, broad and old, an oak mostly. None in the home valley (within 220 m of
home: its lake is set as it is) and none within 4 m of a camp or a lantern you have set down. The cheap tests go
first (most tries are far from water, or in a wood). Seed 1, within 1.5 km of home: about 300 trees on banks and 60
lone trees; growing a square no dearer (1.5 ms). Pictures: newtrees-world-lone-oak.png, newtrees-world-bank-willow.png
(tools/newtrees-world.mjs FROM=lone|bank).

The test "the year does not turn" reloaded the page twice with the default 30 s allowance; in the tests' software
drawing a reload builds the world again in 25 to 35 s, on the last commit as on this one, so it failed or passed by
chance. Its reloads now have the 150 s that opening the page has.

### The treeline: low, wind-bent trees

The owner: "keep going". The last trees below the treeline (the felt height from 22 m to 4 m short of it) grow low
and broad, as trees do where the wind and the cold keep them down: at the line itself near half as tall as a tree
of their size and a quarter wider, and leaning the one way the wind takes them, as the trees on the windy cliffs do (`rx`, which turns in
the world's frame, so the lean is the same for every tree). Only their shape changes (world/wilds.js dressTree,
`sx`/`sy`/`sz`): no tree moves, and the far cards take the same squat shape (world/farforest.js cardOf), so nothing
jumps when a card gives way to the tree. Not the blossom trees (a grove keeps its own shapes) and not in the
enchanted wood. The hills about home reach it too (seed 1: 26 such trees within 260 m of home). Pictures: treeline-side.png, treeline-downhill.png (tools/treeline-view.mjs).

### Gaps and thickets inside a wood

The owner: "keep going". A wood was the same density all through, with only a soft clumping. Now, deep in a wood,
that clumping (the same noise, some 33 m to a swing) is made sharper: where it is low a gap, open ground 20 to 40 m
across with the wood standing round it; where it is high a thicket, a little thicker, of younger, smaller trees
standing closer. And a tree keeps its neighbours off by its size (roomOf, from the size dressTree will give it): a big
old tree stands apart, young ones closer; two middling trees keep the 3.3 m they always did. No new draws from a
square's stream, so most trees keep their place; those in a gap are gone. Not in the blossom groves, nor in the home
valley (fading in from 160 m to 260 m off home): within 160 m of home every tree is where it was, to the millimetre.
A thicket's tree, one that would not have stood there before, does not stand on a camp or a lantern you have set
down; a tree that always stood there stays.
Seed 1: within 700 m of home 9056 trees against 9556; in a wood well away from home (500 m about 1400, 700) 3379
against 3812, 11% fewer to draw; the middle size a little smaller (1.15 against 1.27: where two would crowd, the
later and bigger is the one left out); the pines' share 36% against 37%; the kinds as much in stands as before
(same-kind nearest neighbour 0.79); growing a square no dearer (1.13 ms). Pictures: tree-map-gaps-zoom-before.png /
-after.png (tools/tree-map.mjs R=100 X=1764 Z=336), woods-gap-above.png, woods-gap-ground.png (tools/woods-view.mjs,
which now takes X and Z to look from somewhere other than home).

### Woods that have grown (2026-12-26, WORLD_GEN 10)

The owner: "rework on tree distribution and clustering". Until now a square threw 96 trees at itself and kept those that found
room. From above that was dots of one size, evenly apart, with bright grass between them (crowns covered a quarter of the ground
deep in a wood) and no edge to any wood.

- **Where a wood is** (core/shape.js). `woodedOf` is now read as the share of the ground that is wood, and a weave of noise
  (`weaveAt`, its waves bent by `swirlAt`) says which part of it: `intoWood(x, z)` is above 0 inside a wood and below it outside. So woods
  have crooked edges, meadows are open, and dry or cold country has small copses instead of thin woods. Everything that asks for a
  wood goes by it: the trees, the ground's colour and the far woods (tilefill.js), grass and flowers, the deer, the white stag, what you come upon.
- **How they stand** (world/stands.js). Four layers on a grid of 14.4 m: old trees, full-grown, half-grown, young. A seed comes up by the
  chance its place gives it, none stays under a greater tree, and of two alike the more vigorous stays. It needs only the seeds round about, never
  the order they are asked in: no seams between squares or faces of the ball. Old wood is high and open, young wood low and close, by a
  slow noise; where an old tree fell there is a gap with young ones round it; a wood's edge has low trees before the full height.
- **Which kind** (world/species.js `kindsAt`). A wood has one leading kind and a companion in clumps; the young are of their
  parent's kind; kinds that want light stand at the edge, in gaps and in the open. Willows and birches line brooks and shores. In open
  country an old oak stands alone or with two to seven of its young to one side.
- **Wild cherries** stand at the sunny edges and round the clearings of leafy woods in mild country, one edge tree in twelve to
  fifteen, hardly any deep inside. They are the woods' only blossom since the ordinary trees no longer flower. On the dry heath only their own stands grow.
- **The floor of a wood** is a deeper green with lower grass and fewer flowers (`floorOf`; `shadeTint` in core/fields.js); a trail through it
  lies in the light. Past the reach of the trees' own shadows world/terrain.js darkens it. The meadows' drifts of flowers thin out under trees,
  and a grove's moss and petals lie under its own trees and some ten metres about them (`petalsOf`): its glades are grass.
- **The same woods after a visit.** What stands in the land asks for home's own waking place (`wakingPlace`), never for `SPAWN`: that goes with the
  jetty and the fire to whatever settled lake you are at, so home's coloured stands moved and a visited lake's woods changed. Now none does (14 of 14 lakes before).

Seeds 1, 3, 7: 58, 35 and 70 trees to the hectare (61, 33, 62 before); crowns cover 51 to 56% of the ground deep in a wood (20 to 28%); the
middle tree is 9 m high (7.6), one in ten over 13 m (10). Growing a square: 0.82 ms in the mean (0.89). A picture at 1080p, on the
card, five spots about home: High 30.0 ms (30.0), Low 12.1 (12.4); in each one's thickest wood High 27.6 (31.7), Low 12.2 (13.6), with 613 trees in nine squares (483). For that a tree well inside a
wood (`amid`) goes over to its cheaper shape at 40 m, others at 55 (core/materials.js `lodSet`; not on Ultra, where its shadow would be missed).
`node tools/tree-map.mjs` (SEED, AT=x,z, R, PX, OUT) draws the woods from above, as an aeroplane has them and by kind. It needs no browser.

## The owner's reports of 2026-12-03, and the evening

Three reports (the `report` command), at 8:36 to 8:40 pm in rain near Birchtarn:
- "why is this white": a pine pale lilac, near white. Every tree near you was given a leafy tree's season colour as it
  came near, pines with them, and where the leaves are at spring three in ten take a pale blossom (pink or white). (Not since 2026-12-26: on leaves it is a dusty brown. Each kind has its own fresh green, and the blossom is the cherries'.)
  Pines (the cloud pine with them) now keep their green (features/seasons.js tintTree). An old fault; the trees'
  kinds by place put more pines where it showed.
- "night not looking like night": the day's length came from the season, and the places are held at midsummer, whose
  sun set at 8:50. The day is now the equinox's length, sunrise near 6:40 and sunset near 7:05, the same all year (a
  season held for a look keeps its own); the midday sun is as high as before (systems/time.js). Under rain clouds no
  stars, no moon and no sun's disc.
- "if it's evening it should look mesmerising": the evening, made over (the owner: "yes, make the evening
  mesmerising"):
  - a golden hour (5:40 pm), the sun going down orange and red (6:30), a pink afterglow (7:05), then the blue hour
    with the first stars (7:30), before the night (8:45): new keyframes in systems/time.js;
  - the sky in a sunset's bands (world/sky.js `dusk`): toward the sun a red-orange line on the horizon under gold, then
    pink; across the sky from it the earth's blue-grey shadow with the pink belt of Venus above it. Not under rain
    clouds, less in fog;
  - the clouds take the sunset's pink and gold;
  - the haze cool, lavender and blue, on the side away from the sun (core/atmosphere.js meadowHazeCool, on the
    ground too: world/terrain.js), so far hills do not go beige or flat pink;
  - the moon kept off the setting sun's disc (its path begins where the sun sets), and its dark side only dims the
    sky behind it.
  Pictures: evening-after-<hour>-west.png / -east.png against evening-before-...; evening-rain-18.9-west.png
  (tools/evening-view.mjs, HOURS, WEATHER, X and Z).

## Journeys: skating along the paths

The owner, 2026-12-03: "travel from one waypoint to another or harbour, wherever he can teleport ... instead of
teleporting player can now go through walkable path with cinematic camera movement not by walking but with skate or
other mode with good speed. teleport will also be an option"; then "also give actions and animations". The owner chose:
skating on the ground; a real speed (about 20 m/s), skippable; you watch, and any move key stops you where you are; the
sea, left as it is for now (see below).

- **Choosing it**: on the map, a place you can travel to (a woken waystone, a harbour you have been to, home, your
  camp) has "Skate there" beside "Travel there" (not when you are already there).
- **The way** (core/shape.js journeyWay): the paths' own network (it joins every waystone, the home lake, the shrines
  and the buildings, and each harbour has a path of its own to it). The places on the way are found over the network
  by their straight distances, so a path's run is worked out only for those taken; getting onto the network costs four
  times going along it, so you take the nearest path rather than a way of your own across the land. A short way of its
  own takes you from where you stand onto the network, and from it to a camp or a harbour's landing. It is found a few
  milliseconds a frame before you set off (17 to 80 ms in all for 2 to 5 km, seed 1). Where there is no way over the
  land (across the sea, or off the network) you travel there at once, as before.
- **The ride** (features/journey.js; characters/player.js hands it the frame, activity `journey`): cruising at 20 m/s,
  rounding a bend no faster than a grip of 14 m/s² allows (v² = grip × radius), slower climbing and faster running
  downhill, braking to arrive. 1.8 km took about 95 s; the land kept up (34 to 60 frames a second on the owner's kind of
  graphics card, no tree without a slot but for a moment).
- **Animations**: inline skates (a red frame, three wheels) under the boots; pushing off stroke by stroke when
  gathering speed or climbing, then gliding; a crouch with the arms back running downhill; leaning into bends with the
  arms out; a jump over every river, and now and then a jump or a spin of your own accord; a wave to each place passed.
- **Actions**: Space jump, R spin, C another view, T arrive now (the rest of the way at once), X or any move key stop
  here (keys already held as you set off do not count).
- **The camera** cuts between shots: behind you; alongside; ahead, looking back as you come on; high over the land;
  low by the wheels; and a fixed one beside the way that you skate past. A shot that would sit in a tree, or lose sight
  of you behind a trunk, a crown or a rise, gives way to another. With reduced motion, only the steady one behind. The
  screen's furniture fades while you skate (only the prompts stay).
- **The sea**: sailing is not shown yet (the view fades out while the skipper sails you over), so a journey to a
  harbour across the sea goes at once. The owner, asked whether to film the crossing (at a real speed, or shortened to
  some 30 s): "3", leave the sea as it is for now.

Tools: tools/journey-route.mjs (ways from home to the waystones about it: their length, how long they took, how much is
not walkable), tools/journey-view.mjs (a journey ridden for real, with pictures, the shot, the trick, the frame rate).

### Journeys, a second pass (the owner's findings)

The owner, after the first: "option to skate is only available for unlocked waypoint, i wanted for all. Camera movement
need more rework. trails are not visible every, specially in snow, there is no skate and skate pose and animation. When
i started journey it skipped trails many times, routes are already defined, also every waypoint is connected through
trails". Asked how the camera should feel: "smooth, few cuts".

- **To any waystone or harbour**: "Skate there" is on the map for every waystone and harbour, asleep or not (ui/map.js
  skateTo). Arrive now (T) is only for a place you could travel to at once anyway; to one asleep, you skate the whole way
  (and wake it when you get there). With no way along the trails to it, you are told so and stay.
- **On the trails, all of it** (core/shape.js journeyWay): you set off along the trail you are on, or the nearest one,
  to the place at one end of it or the other (never a way of its own across the land to a place); where one trail ends
  at a heart's door and the next leaves by its other door, you go through by the heart's own paths (innerWay), not over
  its terraces; and the way is smoothed only a little, so it keeps to the trail through every bend (it was smoothed over
  some 30 m, and cut the corners off the zigzags). Seed 1, home to the eight nearest waystones: no point of any way off
  the trails (tools/journey-route.mjs counts them).
- **Trails in the snow** (world/terrain.js): a trail is trodden, so the snow on it is thin and its earth shows, both the
  season's snow and the snowfields that lie all year in cold country (that second layer, painted last, had covered every
  trail in the cold). Picture: journey-snow-trail.png.
- **Skates you can see**: a dark frame, four yellow wheels that turn as you go, a red strap at the ankle; they lift you
  9 cm.
- **A skater's pose**: low and leaning, the hips tipped and the chest well forward, head up; each stroke a push of one
  leg out to the side and back while the other glides under you, knee bent; the body turning with the stroke and the arms
  swinging across it; wide arms in a bend, a tuck running downhill, legs drawn up in a jump.
- **The camera, smooth**: a rig about you (which side, how far, how high) that turns with the way's heading, eased so a
  bend is a slow swing, and eases from one framing to the next over several seconds (behind, a three-quarter view,
  alongside, high, low by the wheels, wide over a view opening below, from ahead looking back on a straight), drifting a
  little all the while. The one cut left is a fly-by now and then on a long straight. Losing sight of you behind a tree
  or a rise, it swings round behind and up, quickly; only if you stay hidden is it a cut. C eases to the next framing.

## The owner's findings of 2026-12-04

"structures are in between trail, i dont know if we fix structure position or trail, check bridges also they are
floating in air or not connected to ground, when skating character crossed the mountain without path from heart then
find a path, i told you every path should be connected, also when character swing or jump while skating it get opacity
or visibility low. Also low poly assets are old, i found old glowing cherryblossom tree while in distant and it changes
to low glowing, may be same for other trees. Also why is there cherry blossom in desert, sand need a real texture,
trails texture should vary place to place"; then "reduce the trees near trail".

- **The trails, not the places, were moved** (core/shape.js ringOf, doorOf, ringRun): every trail ran to the middle of
  the place it joins, so every waystone, hut, ruin, pagoda, spring and windmill stood in the path (all of them within 3
  km of home, tools/trail-clash.mjs). Now a trail ends at the edge of the place, on the side it comes from, and a path
  runs round the place to join them (a waystone in a small round clearing; a building, a spring, a grotto's ring of
  crystals with a path round outside). A journey goes round that ring, the shorter way, to the trail it leaves by. A
  swamp hut on its stilts is kept off as levelled places are.
- **Bridges** (core/shape.js bridgesOf): each end rests on the ground as it is there (they were set on the ground before
  the rivers and paths shaped it, and stood up to 3 m in the air); where two rivers run in one channel, one bridge, the
  first-numbered river's, whichever is asked first, and you stand on it from either river.
- **From a heart**: a journey sets off by the heart's own paths (onto the nearest of them, at any point of it) to the
  door its way leaves by; from anywhere else off a trail, by a way found over the land, not a straight line.
- **Jumps** now leave the ground (the ground's easing had pulled each jump back down). The fading while jumping or
  spinning was not found: the kid's materials are all opaque, and nothing fades it; at the owner's settings (quality
  low) frames through a jump and a spin show it whole. A `report` when it happens again would show it.
- **Far blossom trees** glow at night as the trees do (world/farforest.js: the cards kept the old, strong glow, so a far
  tree glowed bright and dimmed as it came near). Checked at night for the blossom; the other trees' cards have no glow.
- **No blossom in the desert**: no blossom grove (nor a shrine, which stands in one) in the desert (groveRaw, as
  biomesAt has the desert); and the odd blossom tree of the country not in the desert, the volcanic country, the swamp
  or the snow. Seed 1, within 6 km: no shrine and no blossom tree where the desert is over half.
- **Sand drawn in code** (world/sandtex.js): fine grains of many shades, wind ripples that wander, darker in their
  troughs and bright on their crests, a scatter of pebbles and bits of shell; at two scales and angles so it does not
  repeat. On the beaches, the lake shores and the desert.
- **A trail's ground is the country's** (world/terrain.js): earth in the meadows, pale and dusty on the heath, dark and
  damp in the cold, gravel among the rocks, packed sand (darker, in its ripples) in the desert, mud in the swamp, mossy
  in the enchanted wood; worn paler down its middle, with small stones.
- **Fewer trees by the trails** (world/wilds.js offTrail): none within 4.5 m of a trail's middle, so no crown hangs over
  it, and fewer out to 11 m, so a trail through a wood runs in a lane of its own. By a hash of the spot, so no other tree
  moves.
- Old worlds are not cleared for this: the places, waystones and harbours are where they were; only the trails' ends
  near the places and the groves of the desert have changed.

Tools: tools/trail-clash.mjs (places a trail runs across: KINDS for some kinds), tools/bridge-view.mjs (the bridges
nearest home), tools/ground-view.mjs (the ground of each kind of country along a trail), tools/journey-route.mjs FROM=heart.

### Mountain trails, water, the snow's own trail, and no green on a trail

The owner, after a journey from Greycombe waystone to Greywick: "there was no clear trail on mountains, it just skate on
vertical rocks, there was waterbody between trail. When creating trail i asked to shape the environment also not only
trail according environment, make it like real, find how paths look on mountains. Also trail in snow region needs it's
own texture"; asked about green trails, "green on parts of trails, fix all".

- **Why it ran over rock**: a swamp hut placed before a volcano rose stood stranded on the cone's flank (never drawn); the
  ways to it could not enter the volcano, none was found, and its three paths ran straight over the mountain. Nothing is
  placed on a volcano's cone now (volcanoNear). And the way between two places is found in sixteen directions, not eight
  (the knight's moves), so it climbs a slope across it at a gentle grade, as a mountain path does; it keeps off a lake's
  water and only touches its shore at a cost. A path is cut up to 16 m into a slope and built up 10 m (it was 10 and 7),
  a shelf in the mountain's side. Within 3 km of the owner's journey, trail points steeper than 0.6 along fell from 246 to
  about 110 (tools/trail-survey.mjs; places under 40 m apart are still joined straight).
- **The journey's way keeps low**: a summit's cairn stands between no two places (the way between them goes round), and
  every metre a journey climbs costs as much as 12 along, on the way and on the trail you set off on. Greycombe to Greywick
  went over a cairn 217 m up; it now runs low (highest 39 m, nothing steep, no water).
- **Built like a mountain path** (world/trailstones.js): where a trail climbs steeply, stone steps across it at each rise
  of 30 cm; where the ground falls away beside it, a line of low edging stones on that side. Snow lies on them.
- **The snow's own trail** (world/terrain.js trodSnow): trodden snow, packed grey-white and a little blue in its dips,
  with footprints pressed in and the earth showing through as slush here and there; both under the season's snow and on
  the snowfields that lie all year.
- **No green on a trail**: no grass on it (a sixth of the tufts grew there); the grove's moss, the swamp's peat and the
  enchanted wood's tint are laid beside it, not on it (the enchanted wood's trail is dark loam); rock and a cliff's stone
  are drawn under a trail, not over it; and far off, where the ground is drawn coarser than a trail is wide, each point
  looks for a trail about it, so a far trail stays a line and is not lost to the grass.

### Journeys: skates, a thruster board and shoes; a film's camera

The owner: "how can you skate up on stone step or high slope"; then "go with your pick, build it, let's do few more,
more camera work, distant view, more focus on showing beautiful environment while travelling like movies, more
animation and stunt on curves, slope and environment"; "foot with skate going down in ground while skating"; "how about a
skateboard which has thruster, walking only on stairs, sands and snow need skateboard thrust because can't skate on
it"; "we can have cool pose and animation and stunt with skate board"; "make sure board stays above ground"; "what about
transition between shoe, skate and board". Asked: skates + board + shoes; the changes quick and stylish.

- **Three ways of going** (features/journey.js): skates on the trails; a skateboard with a thruster over sand and snow
  (the desert, a beach, snow), hovering 24 cm up on its jet at 17 m/s and kicking up a spray; shoes on the stairs (a
  jog, 5 m/s). On skates, a herringbone up a moderate climb (5.5 m/s), a plough down one (8), a tuck and up to 26 m/s
  down a gentle one; down the stairs now and then a grind along the edging stones, with sparks. Once on foot, kept on
  foot till the stairs are done for 40 m; up a herringbone, till the climb eases for 30 (a broken climb had the skates
  off and on sixteen times). No stairs are laid on sand or snow (world/trailstones.js): there the board carries you.
- **The changes**, in a hop: the skates' wheels fold up into the soles, or flick out with a stamp; the board, carried
  on the backpack the whole way, swings down over your shoulder under your feet, or is stomped up by its tail and goes
  back on the pack. At the start the wheels flick out (or the board comes down, on sand or snow); arriving, they fold,
  the board goes back on the pack, and a cheer.
- **The board**, drawn in code: a deck with both tails turned up, grip, a stripe; trucks, four wheels; a jet pod under
  the tail, its nozzle glowing, its flame (blue, a white core) growing with the thrust and flickering. A third larger than
  a real one, beside a child of these proportions. On it you stand across it, front foot forward, looking over the front
  shoulder.
- **Stunts**: a carve leaning deep into a fast bend, the inside hand trailing by the ground; off a crest a big air with a
  grab or a 360 (on the board a boost on the jet, the front arm thrown forward); an ollie, a kickflip, a 360, a grab now
  and then (Space, R); a manual across a bridge on the board; a slalom weave on a straight through a wood; the head
  turning to a lake or a place passed; a wave; a cheer on arriving. At the top of a climb of 18 m or more, a breather: you
  stop, a hand to the brow, looking out over the view.
- **On the ground, always**: with the pose set, on skates the lowest wheel is found against the ground under it, on the
  board the lower sole against the deck, and you are raised or lowered to stand there; the board's wheels likewise
  against the ground under each (over a hump, a hollow, across a slope). Measured on a ride: no wheel below the ground.
- **The camera, a film's**: black bars top and bottom; the lens a little wider at speed and longer for a far shot; far
  shots where the land opens (a drone's, 34 m out and 17 up; a vista, 58 m out and 21 up, you small in the land); the
  side each is taken from the one with the finer view behind you (water, mountains, a blossom grove, the low sun at the
  golden hour); low and close on a climb; at a breather, close on you, then a slow crane up and back over the view.

Tools: tools/journey-view.mjs (BACK=1 rides from a waystone home; it logs the gear, the shot, the tricks).

### Journeys: the forces choose skates or the board; stairs hopped; no cuts; moments of your own

The owner, 2026-12-04: "no need to show board on back, no more walking, it will be more on physics when to use skate and
when to use board, while using skate or board on stairs, player will jump step by step, may one or two or more steps.
Player can apply force which may not be enough get require speed then he will switch to board. enough speed or slope,
switch to skate. There are sudden camera cuts, no more cuts, all smooth movement. Add more personality to character, i
liked when character stopped and think, it's better to have camera on distant if there are trees or mountain because
they are blocking views sometime. And why are there so much trees so close to trail."

- **Skates or the board, by the forces** (features/journey.js): on skates you push, 3.2 m/s² falling off to nothing at
  26 m/s (on the flat you settle near 19.5 m/s); against you the slope (g × grade), the ground's drag (0.02 g on a
  trail, 0.22 g in snow, 0.4 g in sand) and the air. Looking 8 to 14 m ahead, the speed your pushing could hold there is
  worked out (`skateHold`): under 9 m/s for half a second (a climb steeper than about 1 in 5.5, any sand, nearly any
  snow) and the board comes, its jet 3.8 m/s² falling off at 24; over 12 m/s (a climb under about 1 in 7.5) for a second
  and a half on firm ground, or running downhill, back on the skates. On a ride from home to the third waystone: skates
  152 s, the board 6 s, four changes, each up a steep climb; on the mountain way to the nearest, more (five by 640 m).
- **No walking, no board on your back**: the shoes and the backpack's board are gone. The board spins into being under
  you in the hop of a change, with a burst of its jet, and spins away the same way as the skates' wheels flick out.
- **Stairs hopped**: where world/trailstones.js lays steps, you hop them on skates or the board (an ollie, the nose up),
  one step at a time when slow and two to four when faster (down more than up), crouching to spring and to land, the
  arc from one step's height to the next. No faster than 9 m/s on stairs. A big hop (three steps or more) is sometimes
  followed by a wobble, arms wheeling.
- **Moments of your own**: a stop to think (a hand to the chin, the other arm across, glancing one way then the other;
  about once on a quiet stretch after 45 s of riding); a breather at the top of a climb of 18 m (a hand to the brow,
  looking out over the view); pointing at a lake or a place off to the side as you ride; a stretch riding on, both arms
  up; a wobble after a hard landing. Faces with them (characters/kid.js): a think; love at the view; wonder
  pointing and in a big air; joy at speed, in a trick and landing; grit pushing up a climb and on the stairs; worry in a
  wobble; sleepy in a stretch.
- **No cuts at all**: the fly-by and the cut when the kid was lost are gone. Every framing is eased, and no faster than
  45° a second round you (70° to catch a moment), 7 m a second in and out, 5 up and down. The camera rides along with
  you exactly and glides to where its framing would put it no faster than 12 m/s across and 15 up (10 down): where that
  place leaps (lifted over a ridge or a cliff's edge: on the mountain way it had jumped 32 m in a frame) it is a glide.
  It keeps above the ground there and up to 1.6 s ahead of where it is going. It turns with the way's broad run, over
  up to 60 m of it the farther it stands, so a zigzag up a mountainside does not swing a far camera from side to side.
  Setting off, it eases from where the camera was; arriving or stopping, it eases over 1.5 s to where the usual camera
  would be, from the side it was on (it had jumped back behind you). Measured by tools/journey-sim.mjs at 20 frames a
  second on the mountain way (2.5 km): never more than 1.2 m in a frame beyond the kid's own move; the journeys test
  holds it under 1.5.
- **Far and high by trees and mountains**: in a wood, or with ground 8 m above you within 30 m, the framings are high and
  far (a new one over the trees, 16 m back and 14 up; the drone; the vista). Losing sight of you, the camera rises and
  draws back, more the longer it is lost, smoothly, holding that a few seconds longer but not for ever.
- **Fewer trees by a trail** (world/wilds.js `offTrail`): none within 7 m of a trail's middle (it was 4.5), and thinned
  out to 18 m (it was 11).

Tools: tools/journey-sim.mjs (a journey ridden by ticks: the gear changes and why, the hops, the moments, the tricks, the
camera's largest jump in a frame), tools/journey-moments.mjs (a picture of each kind of moment as it comes:
jm-<kind>-<n>.png).

### Journeys: the camera follows the way, not the kid; skates flat

The owner, 2026-12-04: "why is camera shaking while player is on stairs"; "also why player is on front wheel of skate
always"; "while in cinematic mode camera should not be affected by player state, it should only follow".

- **The camera follows an anchor** (features/journey.js `anchor`): a point gliding along the way where you are, at your
  speed eased (so the spurts and pauses of hopping stairs are a steady climb), at the height of the ground along the way
  averaged over 12 m and eased. Your hops, jumps and tricks, a slalom's weave, the board's or the skates' height, a dip
  in the ground: none of it moves the camera. (It had ridden along with you exactly, so every hop up the stairs bounced
  it.) Its climb over the ground ahead no longer switches rate. Measured by tools/journey-sim.mjs on the mountain way at
  30 frames a second, the camera's mean vertical jolt while hopping stairs: 74 mm/frame² at first, 6.7 now (4.8
  elsewhere). The journeys test now holds the camera's change of motion in a tick under 2.5 m (a cut, or a jolt
  following the kid's drop, would be more).
- **Skates flat on the ground**: the skates were fixed to the shin, and in the crouch the shin leans forward, so they
  tipped onto the front wheel. Each is now turned to lie along the ground under you (level in the air), and in the
  crouch the shin leans no more than about 20° (the knee bends less), so the shoe sits in its skate.
- **The pit, fixed** (the owner: "yes fix the pit"; core/shape.js gridOf, pathGridAt): on the mountain way from home to
  the nearest waystone (seed 1), 1363 m along, the ground on the trail dropped 5.5 m into a pit 2.5 m wide; elsewhere on
  that way it stepped 4, 2.3, 6.9 and 7.7 m. Two causes. The trail grid kept, at each point (every 4 m), only the nearest
  length of trail, so where two stretches of the way pass close the other could be missing, and the land beside it was
  shaped to the wrong one; each point now also keeps the nearest of any other stretch (another trail, or the same one
  30 m and more along it). And where two trails share a corridor, each graded its own way, the land took whichever was a
  hair nearer and stepped between their heights; it now blends the heights of all within 4 m as near (looking at the
  grid points about too, where there are such, so none drops out of the blend from one spot to the next). On that way
  the worst step in half a metre is now 1.7 m (it was 7.7), on a ridge the trail climbs straight over (19 m up and 32 m
  down in 28 m: that was there before, a trail too steep); on three other ways from home, under 0.3 m. Load time
  unchanged.

### Trails over sharp ridges; switchbacks up steep walls

The owner, 2026-12-04, of a trail that climbed straight over a sharp ridge (19 m up and 32 m down in 28 m): "ok fix".

- **Ridges no longer slip between the route's points** (core/shape.js routeFind): the way is found over points 20 m
  apart, and a ridge narrower than that, its crest between two of them, was crossed as if flat; the land under that
  trail rose 40 m in 25 m (cut 16 m, the most a path may, it still climbed at 1.4). Every step is now looked along at its
  half points too (kept once found).
- **Switchbacks** (core/shape.js `switchbacks`): where a way climbs steeper than 0.4 over 12 m, that stretch is found
  again on a grid of 5 m, free to wind across the wall as a mountain path does, and taken where its steepest comes out
  at three quarters of the straight climb's or less. Where a band of cliff runs right across there is no gentler way, and
  the stairs stay. On the mountain way from home to the nearest waystone (seed 1), 2.5 km became 2.8 km, the metres
  steeper than 0.6 fell from 153 to 109, the steepest metre from 2.9 m to 1.7 m. Load time unchanged (14 s); the other
  ways from home unchanged.

## The meadow shot: a better world, step by step

The owner, 2026-12-04: "go to random seed, random place, take pic, regenerate it with better world, then find difference
then propose how to achieve that in game". A spot at random (seed `tqyxwg`, 26, -521: 835 m from home, a meadow among
pines, a few cherry trees, at 10 am) was pictured, and the owner had it repainted as a richer version of the same place
(e:/Games/_assets/reference/meadow-target.png, "Wholesome Meadow Adventure"). `tools/meadow-view.mjs` takes the same
picture (Q=low … ultra; UP=18 looks up into the sky) beside it. The differences, and the plan, in order:

1. **Sky and light**: theirs a blue sky with big white clouds; ours a pale band of beige over the horizon, no clouds in view.
2. **Ground cover**: theirs grass of mixed heights and greens, broad-leaved weeds, flowers everywhere; ours even tufts
   in rows, one height, one lime green, flowers only round the places you walk and sit.
3. **Trees in groups** with bushes, rocks and a fallen log at their feet; ours lone trees on bare lawn.
4. **Something to look at**: a stream with a little fall, a ruin on a hill; ours nothing.
5. **A worn footpath** leading the eye; ours none.
6. **Life**: a deer, butterflies, birds; ours none in view.

The owner, on how far to go: "we can render high graphic on low gpu and no gpu, it is only speed which matter ... it can
be enjoyed by a person with good setup, and for person like me, make low graphics also". So each new look is built at
its best for good cards, with a cheaper form (or none) in the Low settings.

### 1. Clouds in the sky; the blue comes down the sky

- **Clouds drawn in the sky dome** (world/skyclouds.js, world/sky.js): fair-weather cumulus that close into an overcast
  as the weather turns (rain, a storm), fixed over the land (they wrap round as you travel) and drifting on the wind,
  melting into the haze toward the horizon, taking the sky's light (pink and gold at sunset, dark blue at night, where
  they hide the stars and the moon). A new graphics option, Clouds: *Painted* (Low, Medium: one layer a kilometre and a
  half up, shaded by how much cloud lies toward the sun; a few texture reads a pixel) or *Volumetric* (High: a slab of air
  from 1.1 to 2.4 km up marched through in 24 steps, each step's light found by a short march toward the sun, so the
  clouds have lit tops, grey bellies and a glowing rim by a low sun; Ultra: 40 steps, four toward the sun). *Simple* keeps
  the old painted puffs, which also stay where the card has no WebGL 2. One 64³ noise texture, tiling, baked when clouds
  are first asked for. (In a loop, texture reads must give their level: with implicit derivatives they read nothing there.)
- **The blue comes down the sky**: the sky turned from the horizon's colour to the blue overhead slowly, so the strip of
  sky the usual camera sees was all horizon; it now turns quickly, pale only in a band over the horizon. And the sunrise's
  peach lingered on the horizon till noon (the palette went from 7:12 straight to 12:30); by 9:18 it is now a pale blue,
  so the distant hills fade to blue in the morning too.
- Tried and left: a stronger sun against less light from the sky, for more light and shade; it hardly changed the
  meadow, whose flatness is the ground's own (step 2).

### 2. The meadow: flowers and herbs everywhere the grass grows; grass in patches, gold and green

- **The meadow's plants** (world/grassfield.js `setMeadowReach`, KINDS): daisies, buttercups, spikes of lupin purple and
  pink, broad-leaved weeds lying low, and long grass gone to seed, made in code and placed on the GPU as the grass is:
  each kind a field of copies on a grid round you, kept in that kind's drifts (a smooth noise of its own, and a few
  strays), and where the country suits it (buttercups and seed heads more on the dry heath, spikes fewer), none where it
  is cold enough for snow, and of the flowers only as many as are out where you are (the bloom of the place: the year does
  not turn, a place keeps its season). They reach 16 m on Low, 26 m on Medium, 40 m on High and 52 m on Ultra (with the far
  view); the Wildflowers setting hides the flowers among them (and Low now has it on).
- **Grass in patches that flow into each other** (world/grassfield.js): it was varied by squares of a hash (7 m and 3 m),
  which showed as rows; now by smooth noise, deep green and taller where it is lush, warm yellow-green and shorter where
  it is sunlit, and here and there a stand of long grass (where the seed heads grow).
- **Golden stretches and deep green ones** (world/terrain.js `meadowWarm`, and the grass's tufts over it, by the same noise):
  broad patches some 50 m across, and the painted greens a little softer. Counted by hue, the picture had 3% gold (the
  owner's repainting 33%); now about 11%: the meadow's own colour is kept, warmed.

### The wild cherries: blossom made in code, light and shade, broader, petals falling

(the owner: "Cherry blossom looks better in AI generated image. What are we missing in our cherry blossom code?", then
"go with recommended": items 1, 2, 3 and 5; item 4, cherries standing in groups, waits, as it moves trees.)

- **Their crowns are blossom, not pink leaves** (world/kitplants.js; the models are the kit's twisted trees, as before):
  the kit's bush leaves, tinted pink, read as pink leaves near and a pink speckle far; the crowns now carry the great
  cherries' own code-made blossom (world/proctrees.js `blossomSpray`), the far cards too (world/farforest.js).
- **Light and shade across the crown** (`crownShade`): each crown is lit as one rounded mass, not card by card (which
  jumped from crimson to white), deeper and rosier underneath, paler toward the top. The pink is a little softer, and
  the sunlit side is held below white in its own hue (the lifted pink's red passed 1 in the sun and the rest followed:
  the lit half of the crown went white). Sampled beside the owner's picture: lit (235, 154, 174) to its (228, 160, 165),
  in shade (192, 112, 134) to its (196, 130, 155); they were a hot (229, 103, 147) in shade and white in the sun.
  The side away from the sun, on the sky's light alone, went a muddy (158, 108, 112): a little light of the blossom's own
  and a floor of rose under it bring it to (185, 128, 145). By day only: at night the glow (blossomGlow, raised to 1.35
  for the softer colour) shows the owner's pink and the petals' light and dark, as tuned on 2026-12-03. In the grove
  (seed 1, by the lanterns) the pink by hue is 33% of the picture, 29% before, 37% in the valley's picture; the trees
  there are paler and flatter than before.
- **Broader and lower** (`CHERRY`: 1.32 wide, 0.86 tall), near and far alike; still taller than wide, and lumpy at the
  edge (the kit models' clumps): not yet the picture's round domes.
- **Petals falling from them** (world/cherrypetals.js): each of the twelve nearest cherries (within 55 m) sheds petals
  that leave the crown, tumble down drifting on the wind, and start again elsewhere in it; on the GPU, only the trees'
  places passed in a frame. 10 a tree at once on Low, 18 on Medium, 28 on High, 40 on Ultra; fewer in the rain, none
  from a cherry whose blossom is gone. The petals round you in a grove (features/seasons.js) are as they were.
- Tool: cherry-view (the cherry nearest the meadow shot's spot, seed tqyxwg, from 14 m; `D` for nearer or farther).
- **Cherries in stands** (world/wilds.js `cherryStandAt`; the owner: "go", to item 4): a wild cherry stood alone,
  one tree in forty anywhere mild; now about one 72 m cell in seven has a stand of cherries 9 to 16 m across, where most
  trees are cherries and trees grow even in open country, and only now and then is one alone. Outside the groves the
  nearest cherry to a cherry is now 6 to 7 m off (it was 26 to 33 m); about as many in all (1.9% and 1.2% of the wild
  trees on seed tqyxwg and seed 1, 1.7% and 1.9% before). Away from the stands the trees stand where they stood, most
  of the lone cherries now another kind. Tool: cherry-count.

### 3. Trees in groups, with bushes, rocks and a fallen log at their feet

(the owner: "go")

- **Copses with open meadow between** (world/wilds.js `growSquare`): outside the deep woods the trees spread evenly
  over the meadow; they now gather where a broad noise (some 60 m) says, as many in all, open grass between. Not in the
  home valley, a grove or the enchanted wood. Trees that stand with three others within 10 m, in country outside the
  woods: 45% to 57% (seed tqyxwg, the meadow shot), 16% to 34% and 45% to 52% (seed 1); trees in all 4745 to 4795,
  1391 to 1468, 7180 to 7264. A cherry stand counts as a copse (else the stands, outside a copse, thinned out: on seed 1
  a cherry's nearest cherry went back to 32 m); with it the stands are as they were, 6.4 and 11.6 m, a few more
  cherries (2.1% and 1.2% of the wild trees). The home valley's edge, 160 to 260 m out, blends in: 1067 trees there
  for 1072. Each tree keeps how open its place is and how deep in a copse (`open`, `copse`) for what grows at its feet.
  In the meadow shot the change is modest: the pines to the right gather, the middle opens. Tool: copse-count.
- **At their feet** (world/wilds.js `growSmall`, `growRocks`, `growLogs`; world/logs.js): bushes come to a copse's
  trees three or four times as often (by the same draw, so nothing else moves); a mossy stone or two lie among them,
  most too small to be in your way; and now and then a fallen log, 2.4 to 4.4 m long, made in code (a tapering,
  knobbly trunk, moss along its top, one with a broken stub of a branch, its cut ends showing their rings, the kit's
  bark on its sides), lying along the ground between the trees. Not across a trail (7 m clear), nor on water, a
  clearing, a camp or a lantern, nor through a trunk. Logs are drawn with the boulders (out to the tree models' reach)
  and stand in your way along their length, the same on every setting; on the meadow shot's spot 17 near you, on seed 1
  two in a wood and 12 in open country, no slot short anywhere looked at. Tool: copse-view.
- **No graphics card** (main.js `SOFTWARE`): drawn by the processor (as the tests are), a frame took 6 to 16 s once the
  meadow's flowers came (4 to 11 s before; the camp-and-lanterns test could no longer press the backpack). On Auto they
  are left out there; chosen by hand, they are drawn. So the tests, on Auto, no longer draw the meadow's plants: a fault
  in their shader would not show in them. (The camp test broke at ea92689 unseen, as tests were run by name: a full run
  is due before the next merge.)

### 6. Life: a herd of deer, butterflies, a better deer at the lake

(the owner: "life, but existing one are not detailed": the old deer was boxes, the old butterflies two flat squares)

- **A deer made in code** (characters/deer.js `makeDeer`, `poseDeer`): a stag, a doe or a fawn. A body deep at the
  chest, tucked at the belly, round at the haunch, the coat painted in code (darker along the back, cream beneath, a white
  rump; dappled for a fawn, or a doe in a grove); a neck that is cream at the throat; a head that narrows to a
  dark nose, with big dark eyes, a pale eye ring and great cupped ears; a stag's antlers with tines; jointed legs (the
  hind leg's hock bends back) on dark hooves. Poses: grazing (the neck steeply down, the muzzle in the grass, now and
  then an ear flicks or the tail), alert (head up and level, ears forward, turned to you), a four-beat walk, and the
  bound (all four together, the white tail up). The lake's own deer (features/wildlife.js) is now this doe.
- **A herd in the meadows** (features/herd.js): a stag, two does and a fawn by its mother, 50 to 95 m off, ahead of you
  or to the side, where the meadow meets the trees (not near home, on a trail, water, a grove, the desert, volcanic
  country, a swamp or snow). They graze and step on to fresh grass, keeping together; the stag looks up most. Within
  34 m they stand and watch you; within 17 m (28 m if you run or skate) they all bound away, a snort, and are found
  again somewhere else a minute later. Hidden at night. 2 on Low, 3 on Medium, 4 above.
- **Butterflies made in code** (world/butterflies.js): seven kinds, each wing painted in code (a monarch's orange with
  black veins and white-dotted edges, a cabbage white, a common blue, a brimstone, a peacock's eyes, a small
  tortoiseshell, an orange tip), fore and hind wings shaped, a body with a furred thorax and clubbed antennae; a little
  light of their own, so a tilted white stays white. They flutter in fits, glide now and then, wander, and settle on the
  grass a while opening and closing their wings. Out by day in fair weather, as before. 8 on Low, 14 on Medium, 20 on
  High, 24 on Ultra, round you as you go.
- Birds: the flock overhead stays as it was, for now.
- Tool: life-view (WHAT=herd, fly with TOP=1 from above, lake).

### The grass reworked: thin blades, a full carpet, slim seed heads, dark roots and sunlit tips

(the owner, 2026-12-04: "grasses need rework"; asked what, they picked all four: blades too broad, bare gaps between the
tufts, the cream seed spikes, colour and light)

- **Thin blades, made in code** (world/grassfield.js `tuftGeo`): each tuft is now many thin blades rising from a small
  clump, each its own height, lean, curve and twist, the tallest in the middle; spread over its cell and into its
  neighbours', so the tufts run together. 20 blades to a tuft on Ultra, 16 on High, 12 on Medium, 8 on Low (fewer bends
  in a blade lower down); the further field 10, 8, 6, 5, broader bladed. On Low the blades are twice as broad, as it draws
  at a lower resolution and thin ones were lost between the pixels; and Low keeps 60% of the tufts (the sparse setting
  kept 35%), Medium 80%. Drawn by the processor on Auto, Low's. The kit's grass clump (broad textured blades) is no
  longer drawn near you.
- **No bare gaps** (world/terrain.js): under the blades, out to their reach, the ground is the deep grass's floor:
  darker, greener and less mottled, fading back to the painted turf from 18 m to 75 m, so what shows between the blades
  reads as grass in its own shade. The near field reaches 17 m (it was 26 m), the further one takes over from 12 m.
- **Seed heads**: the long grass's broad cream plumes are now hair-thin stalks with slender heads of small green-gold
  spikelets, nodding over.
- **Colour and light**: a blade is dark at its root (darker still where the grass is deep), a fresh green up its length
  and sunlit at the tip; each blade a little warmer or cooler than the next, and here and there a dry one. The meadow's
  patches, the heath's gold and the season's tint go over it as before. Counted by hue (tools/hue-count.mjs, the meadow shot on
  Ultra): gold 12% and mean brightness 0.61 (14% and 0.67 before; the owner's repainting 33% and 0.65); a first try, with
  greener tips and a darker floor, fell to 5% and 0.58 and was warmed. Low: 11% and 0.60.
- **Cost** (the grass shown against hidden, in one page, tools/grass-view.mjs FPS=1, the meadow shot's spot): Ultra
  12.7 ms a frame (5.1 before; 17.7 fps with it, 22.8 without). Low, with frames not held to 60 (UNCAP=1): 3.6 ms (3.3
  before). Auto, on the owner's machine (tools/auto-settle.mjs), settles at Low with the resolution at 0.55, 52 fps, as it
  did before (53 fps): the rework costs Auto nothing it can see, and the owner sees Low's grass. So Low keeps its cost.
- **Second pass** (shot over the heath, a grove from its hill, a trail, the jetty and the bench; the tundra's and a snow
  edge's points fell on bare ridges, so the new grass there is not yet seen): on the heath the warm tip,
  the meadow's warmth and the heath's gold multiplied into lemon yellow; a blade's colour is now held to a ripe straw's
  saturation, and no brighter than white. The dark floor under the grass is left off where the grass is thin by design (a
  grove's moss, the tundra, the desert, the swamp). Looked down on from 8 m, no dark ring follows you. A few blades lean
  over a trail's edge; none stand on it.
- **Found on the way**: since a93329c the grass map's cold and dry had not been written (a comment had swallowed the
  line), so the grass did not thin toward snow nor turn gold and tall on the heath, and the meadow's flowers did not keep
  to their country. Fixed first, on its own (82d0b84). Two more lines swallowed the same way (a21e73e): the ground's
  swamp, enchanted-wood and volcanic looks (since e3a9dbb) and the ripples (since f960691: none showed). All three are
  on main too.
- Tools: grass-view (the grass up close; FPS=1 its cost, UNCAP=1 unheld; ATHOME=1 with HX, HZ from home; SPOT=trail,
  dock or bench), auto-settle (where Auto settles, and at what frame rate).
