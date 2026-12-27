# Plan: Around the World in 80 Days

Planned 2026-12-25. How far it is: the table in section 7. It takes the place of the endless world ([endless-world.md](endless-world.md)).
What was left of the earlier work is in [left-to-do.md](left-to-do.md).

**The game in short.** You wake on a small round planet. An asteroid will hit it in 80 days. No one land has everything a
rocket needs, so you go round the world for it, build faster and faster ways to travel, put the rocket together and leave.

## What the owner has decided (2026-12-25)

- The world is round and finite, made from a seed. Go straight on and you come back to where you began.
- The land stays smooth, with today's look. ("Block world" was a slip for "round world".) Machines and the rocket are built from
  parts that snap together.
- A game day lasts 20 minutes, so 80 days are about 27 hours of play, less with nights slept through.
- Starving, freezing or a bad fall costs time, not the game: you faint and wake at your camp hours later.
- One player first, made so that friends can join the same world later.
- The world is 80 km round. The number of continents is not fixed: it comes out of the seed.
- Seasons, weather, temperature, winds and the shape of the land work as on Earth ([earth-study.md](earth-study.md)).
- The old rules for endless land and for seasons no longer hold. The planet has a grid of latitude and longitude, and climate and
  season follow from how far you are from the equator and the poles. Each season has a character of its own, and the rules must be
  easy to explain.

Everything below is our pick, and the owner may overturn any of it.

## 1. The world

### Size: 80 km round (the owner, 2026-12-25)

Running round it takes 4 hours, or 12 game days; at the speed of sound, 4 minutes. A hill 1 km off has sunk 39 m behind the curve and
one 2 km off 157 m, so high mountains still show from there. From a pole to the equator is 20 km.

### The grid

- **Latitude** runs from 0° at the equator to 90° at the poles, north and south. One degree is 222 m.
- **Longitude** runs 180° east and west of home, which lies at 0°. At the equator a degree is 222 m as well; the lines meet at the poles.
- **Latitude tells you the climate, longitude tells you the hour.** Each 15° east is one hour later.
- The compass and the map show it ("34° N, 12° E"), so a place can be written down and found again.

### Land, climate and seasons: as on Earth

How it works and how it was tested is in [earth-study.md](earth-study.md). In short:

1. **Plates make the land.** Where they meet, mountains and volcanoes; in their middles, plains; between two that part, the sea.
   So there are as many continents as come of it: one great one, or nine.
2. **The sun makes the warmth.** Hot at the equator, cold at the poles and on heights; the middle of a continent swings between both.
3. **Warmth makes the wind.** Trade winds, westerlies and polar winds, in belts.
4. **Wind and mountains share out the rain,** and rain and warmth together decide what grows: rainforest, savanna, desert, plains,
   woods, tundra or ice.

**The planet goes round its sun once in the 80 days**, so a game holds one whole year, 20 days a season, opposite in north and south.
It begins in late spring, when the snow is gone and the blossom is out.

| Days | North | South | What it means for you |
|---|---|---|---|
| 1 to 7 | late spring | autumn | you wake in the north, in blossom |
| 8 to 27 | summer | winter | the far north thaws: polar ice within reach by ship |
| 28 to 47 | autumn | spring | harvest in the north; storms at sea |
| 48 to 67 | winter | summer | the north freezes over; deserts are cooler |
| 68 to 80 | spring | autumn | the thaw, while the last parts are made |

- **Each season has its own character:** spring blossom and showers; summer long days, thunder and drought; autumn red woods, mist and
  harvest; winter snow, ice you can walk on, short days and northern lights.
- **Planning is the game.** When to cross a sea, a desert or the ice matters as much as where.
- **Wind** helps sailors and balloons: west on the trade winds, home on the westerlies.

### What is on it

- **Land for a quarter to two fifths of the globe,** in one to nine continents, by the seed (mostly two to five), and many islands. A continent may be 20 km across, or 5.
- **Climates in Earth's proportions,** more or less: about a third dry, a fifth tropical, the rest mild, cold or ice.
- **Every place has its own hour.** The sun lights one side of the ball. Fly west at 67 m/s along the equator and the sun stands
  still; faster, and it goes backwards. The 80 days are counted by one calendar for the whole world.
- **From the rocket's window you see this very planet**, with the lands you walked.

### How it is built from what we have

The land's rules (hills, rivers, trails, lakes, castles; 2,700 lines in `core/shape.js`) work on a flat map, and 33 files work with
the player's flat position. They still do. The ball is laid flat once and for all, and nothing is ever moved under your feet:

- **The planet decides first** what each spot is: height, warmth, rain, wind, volcanoes, from the model on a coarse grid
  (`core/planet.js`; about 4 seconds, in a worker, while the opening plays).
- **A folded sheet** (`core/fold.js`). A ball puffed up from a cube has six faces, each 20,160 m square. The flat map is an endless
  board of such squares, and each shows one face: walk over an edge and the next square shows the face that lies there on the ball.
  After four squares straight on you are at the first face again, 80,640 m further on the board and home on the ball.
- **Angles are true everywhere** (a conformal map, Rancic, Purser and Mesinger 1996), so a round lake is round. Your heading is turned
  by up to 0.002° a metre, so that straight on is straight on the ball.
- **Where three faces meet**, at the eight corners of the cube, no flat map can be true. There it is always sea, 1.6 km about.
- **Squares behind a corner change what they show as you travel**, never one you can see.
- **The land's fine detail is asked by the place on the ball**, so it has no edge and no seam.
- **What is drawn sinks with distance**, as a ball does, so hulls vanish before masts.
- **Far lands and the view from above** are drawn as a true globe, by the same rules (`world/globepaint.js`; the opening shows it).

## 2. The 80 days

| Days | What drives you | You travel by | The sky |
|---|---|---|---|
| 1 to 10 | Food, warmth, a camp, first tools; find the old observatory that shows what is coming | foot, skates, glider | a new star |
| 11 to 25 | Iron and coal; a workshop; the first crossing | bicycle, sailing boat | a star by day |
| 26 to 45 | The far lands: rubber, aluminium, titanium, crystals | balloon, buggy, seaplane | a small disc; meteor showers |
| 46 to 65 | Heavy loads and fuel; the first rocket sections stand | jet | as big as the moon; quakes, high tides |
| 66 to 80 | The last parts, a test firing, the launch | supersonic plane | it fills the sky; days turn red |

- **Launch early if you are ready.** What you bring (animals, seeds, friends) is counted at the end.
- **If day 80 comes first**, you watch it fall. You may then try the same world again or take a new one.
- **A calm mode without the asteroid**, for those who only want to wander.

## 3. Survival

One rule: **everything costs time**, and time is the only thing you can run out of.

| Need | When it is low | How you meet it |
|---|---|---|
| Food | you run slower, then faint | fish, berries, fields, cooked meals |
| Water | the same, sooner in heat | lakes, rivers, a flask; melted snow |
| Warmth | cold lands, storms and nights slow you, then you faint | fire, clothes, shelter; shade in the desert |
| Sleep | work and travel go slower | your tent, or beside a fire; the night passes at once |
| Air | high peaks and high flight | go down again; later a closed cabin |

Fainting costs 6 hours. What you carried stays with you.

## 4. Resources and the rocket

Each land's kind decides what lies in it, so the map tells you where to look. Veins and trees are gathered with tools and marked
on the map once found.

| Where, as on Earth | What it gives |
|---|---|
| Anywhere with woods or rock | wood, stone, clay |
| The old, flat middle of every continent | iron |
| Lowlands that were once swamp | coal, oil |
| Young mountains and volcanoes | copper, titanium, sulphur, black glass |
| Desert | glass sand |
| Rainforest | rubber, aluminium ore |
| Grassland and mild lands | grain, flax |
| Polar ice | clean ice, split into hydrogen and oxygen |
| High in the mountains | crystals for electronics |

| Rocket section | Made mostly of | What it takes besides |
|---|---|---|
| 1. Launch pad and tower | stone, iron | flat ground of your choice |
| 2. Hull | aluminium, rubber seals | a smelter |
| 3. Tanks | aluminium, copper | a welding bench |
| 4. Engine | titanium, copper, a jet engine for its pump | a test stand; a failed test costs a day |
| 5. Heat shield | clay, black glass | a kiln |
| 6. Guidance | crystals, copper, glass | an electronics bench |
| 7. Cabin and suits | glass, flax, rubber | food and water for the journey |
| 8. Fuel | ice, oil, much electricity | windmills or water wheels, and days of running |

Each section stands on the pad as you finish it, so the rocket is seen growing. Home lies in a mild northern land, a long way from rainforest, desert and ice,
and **every new world is checked before you get it**: each resource must lie in at least two places that can be reached; what the first tools, the bicycle and
the first boat take must lie on home's own land; and at least three of the ten things that only the rocket and its workshops take must lie nowhere on it, so that you
have to cross the sea. A seed that fails is passed over.

## 5. Getting faster

| Way to travel | Speed | Once round the world | Opens |
|---|---|---|---|
| Running | 5.4 m/s | 12 game days | your own land |
| Skates, bicycle, thruster board | 12 to 26 m/s | 3 to 6 days | trails; with the board, any land |
| Sailing boat | 8 to 13 m/s, by the wind | 7 days | the next continents |
| Hot-air balloon | 12 m/s and more, by the wind | 5 days | mountains, first look from above |
| Buggy | 25 to 32 m/s | 3 days, on land only | heavy loads |
| Seaplane | 70 m/s | 1 day | any coast; keeps up with the sun |
| Jet | 200 m/s | 7 minutes | any flat ground |
| Supersonic plane | 340 m/s and more | under 4 minutes | the whole world in one afternoon |

Fast travel is high travel: from the air no grass or bushes need drawing, which is what makes the speed of sound possible. On the
owner's computer, at High, the land is ready ahead of you at 340 m/s, at 40 to 52 pictures a second. Travelling at once by waystone goes,
because it would make all of this pointless. The stones stay as marks on the map.

## 6. What stays and what changes

| Stays | Changes | Goes or waits |
|---|---|---|
| The look, trees, grass, water, weather, animals, castles, trails | Map: a globe you turn, with its grid | Endless land |
| The children, the friend who travels with you, pets | Clock: 20-minute days, not the real time | Travelling at once, by waystone or by the map |
| Backpack, compass, camp, fishing, saves by seed | Backpack: materials, a belt for your gear, storage chests; the journal: a travel log | The story of the swapped bodies (waits) |
| Graphics levels from Low to Ultra | Harbours: you sail yourself; seasons and weather: as on Earth | Seasons fixed by place |
| Stargazing, photo mode, rare animals, skating along trails | Rod and glider: made at the workbench, in every world. Waystones: survey stones, which show ore, water and shelter about them. Flowers: seeds for the new land. Pets: tamed with a fish or two; they come along, keep you warm at night, and a dog smells ore | Boat rides with the skipper, the snowman and the dance on the ice, bread for the ducks, waving by number keys, bouquets, pine cones (26 December 2026) |

The live site keeps showing Stillwater Meadow until the owner says otherwise. The new game grows on a branch of its own,
`around-the-world`, made from `next`.

For friends later: a world is its seed plus a list of what players changed. Keeping it so from the first day is all that is needed now.

## 7. The order of work

The riskiest things come first. Each step ends with something to play or look at.

| Step | What | Done when |
|---|---|---|
| The opening (**done**) | A first screen with this world's planet, the story, the way down to the first morning; a clock of 20-minute days | you press Begin and wake on day 1 |
| 1. The ball (**done**) | One seed's planet with today's grass and trees on it, plain; latitude and longitude shown | you go straight on, over land and sea, come back to the same spot, and see no seam or jump |
| 2. The speed (**done**) | A bare test plane at 70, 200 and 340 m/s | the land is ready before you reach it on the owner's computer; if not, we know the top speed |
| 3. The whole world (**done**) | Rivers, lakes, every climate dressed with its plants, seasons, winds and weather, local hours, globe map, seed check | ten seeds pass the check |
| 4. The clock and the needs (**done**) | 20-minute days, asteroid in the sky, food, water, warmth, sleep, fainting | a first ten days can be played |
| 5. Gather and make (**done**) | Tools, veins, workshop, storage; iron from rock to part | rocket section 1 stands |
| 6. Across the sea (**done**) | Sailing boat, balloon | a second continent's resource comes home |
| 7. The rocket (**done**) | All eight sections, plain at first; launch and ending | **the game can be won from start to end** |
| 8. The fast machines (**done**) | Buggy, seaplane, jet, supersonic plane | round the world in under 4 minutes |
| 9. The end of days (**done**) | Meteors, quakes, tides, red sky, the impact | the last ten days feel like the last |
| 10. Balance and beauty (**in work**) | Whole games played through; every machine and part finished in detail | a first-time player can win, and can lose |

Step 10 so far (26 December 2026): somebody who had never seen the game played its first four days and kept a diary; what they stumbled over is mended. They had a sailing boat
on day 4, where the reckoning on paper (`tools/planet/pace.mjs`, for somebody who finds the game out) allows until day 8. Since then each world has as many continents as its seed gives, with
some of what the rocket takes only over the sea, and the game has been gone through by finger in the browser's telephone view, upright and sideways (not yet on a telephone). Then the old game was gone through: what had no part in the journey went out or was given one (section 6), and there is a game menu. Every tree was grown anew in code; the trees stand in woods with an edge, old and young together, with open country between them; and a tree far off is a picture of that very tree, lit by the same sun, in the same haze as the land it stands on. The machines were gone over: what is round on them is lit round, the engines have a real flame, and the balloon has a sewn envelope that glows when its fire burns at night. From the air the woods stand as thick as the ones you walk in, on a floor in their own shade. The days stand still while you read the map, the log, the backpack or the keys.

Then somebody came in on day 67, with six of the eight sections standing, and lost: they tried the engine out first and looked at the tanks on day 76, and splitting the ice for them takes sixty hours at
one splitter. Nothing in the game had said so. Now the rocket's page tells how many days of work are left at the least, there is a goal for the gas as soon as a splitter stands, every page tells how
long a thing takes to make and how long the way to it is with the machines you have (`features/ways.js`), and what is in the making already is no longer asked for. What the workshop says to build next is
the machine that makes the way to your goal much shorter.

Two more came in, on day 34 at sea and on day 67 in the snow. The one in the snow took it for bare rock: level snow under a low sun was reckoned as any other ground is, and came out grey, with green ferns
standing in it. Now it lies whole where the winter is deep, in drifts and ridges cut by the wind which the sun picks out (`world/terrain.js` `snowLean`; the drifts' height lies in the fourth channel of the
sand's picture, `world/sandtex.js`), with a little more light where there is much of it (`core/materials.js` `snowLit`: by day only, on the ground, on what it lies on, and on the far trees alike). What is low
lies under it, and reeds stand out of it dry (`underSnow`, by the snow map of the place where the plant stands). Both of you leave one row of footprints each, a stride apart, longer when you run, and falling
snow fills them (`world/footprints.js`). The ice of a lake and of the river that runs into it is one sheet: cracked plates, the snow blown over them in tongues along the wind (`iceSnow` in `world/water.js`; the
player had taken blue ice with blocky white patches for open water with floes). A trail through the snow is a pale line from afar, no dark crack, and stones under snow are grey. C calls your friend: who hears
you comes, and from farther off you are told where they are.

What the one at sea lacked was the way: three pages gave three places for the same ore, and what was over the sea was called "to the south". Now a find has one place on every page as long as a mark leads there
(`landSpot` in `features/goals.js`), and the goals' page, the cards of what comes after, the travel log and the keeper's globe put it on the compass with one button; a star of light hangs over every find, and the
game says so. The workshop reckons the hours of what works by the wind by the wind of the hours to come (`till` in `features/workshop.js`; the splitter's "24 h" had become 39), adds up what lies in all the chests
within 45 m, and keeps the machine you chose over a reload. E digs from two steps off. Beside a fire that is out you are offered the fire before the log, in the dark and in snow. For the hours in which the rocket's parts
are in the making and nothing needs you there is a last goal: once round the world. The swamp's pools lie in the ground, with a rim of mud and duckweed (`world/pools.js`; they had been stiff blue discs that hung up to
0.8 m over the grass), and the stone steps of a trail lie
along the hillside, whichever way the trail crosses it (`world/trailstones.js`; they stood out of steep slopes like blades). On the way down to the world after "Continue" the cloud comes towards you and goes by; it
was one flat white, for as long as a busy computer took.

The launch was built for a pad in the open. In the middle of a wood its camera stood among leaves; now it looks for places from which no tree stands before the ship (`lookout` in `features/launch.js`), and the leaves
round the ship open. The rock and its red light stay till the ship is in the cloud. Everything in your backpack comes along, and the rocket's page says who comes, what comes and what stays if you left now; two goals ask for
seeds and company while there is time (`features/crew.js`).

The camera knows how much room a machine takes (`machines/bulk.js`). When you get off, the view goes round until nothing hides you, unless you turn it yourself: after a jet's landing you had stood behind its wing. It does
not stand in a furnace or a workshop's roof any more but over it, and in a wood with no free spot the leaves open further before the lens (`systems/camera.js`).

The one at sea was never told that one can fly, and fainted of thirst with a single word on the screen. Now there is a goal to build a seaplane once its metal has been in your hands, and to fly it; when a need is very
low, and again at nothing, a sentence says what is the matter and what helps, or the way to the nearest fresh water, and an hour is left for it (`ui/needs.js`, `freshBy` in `features/meals.js`). What the rocket still takes of
an ore counts all you own, in whatever form and wherever it lies (`owned` in `systems/build.js`): ore that had gone into a seaplane was ticked off. In the last two weeks the birds are gone, as your friend has always said.

Sailing was half a trade: with the wind in your face, or none at all, the boat stood and nothing said what to do, and a night at sea ended wherever the bow had pointed. Now R holds the course to the place you have marked,
on one side of the wind and then on the other, round the land between (`systems/course.js` finds the way, `systems/helm.js` steers), and the nights and hours that go by keep to it (`features/sleep.js`). A line beside the dial
says what there is to do: where the wind blows, how far to turn, how long the drift ashore takes. By day, and not tired, Z rests by a fire or in the tent until the work near by is done, pitches the tent you carry, or says why
it cannot. The land where a night ends is made before the picture opens (`systems/setdown.js`). The ships at anchor are ships now (`world/ships.js`), three kinds with their rigging, lit by night: they had been boxes with a
board for a sail, and boats went through them.

The finds were grey blocks set down in a meadow. Now each is of the land it lies in: the pictures the ground wears are on its stones (`world/veinshapes.js` says what each piece is of, `world/veinview.js` draws it) in the ground's
own colour of country and season, and the grass ends where bare rock or earth begins. Clay and coal lie in a bank worn open, with turf over it; red earth is a hummock with gullies; loose boulders and the stones of a river take the
land's colour too. The rubber trees are grown in code like all others (`world/rubbertrees.js`), and so are the plants of the water's edge (`world/reeds.js`): bowing blades, bulrushes and lily pads, with a cheaper form on Low and at
lakes further off. The misty valley is misty on every level; flying over a country, its light comes slowly; a castle far off has its battlements, lit windows and snow on its roofs, and in the snow its walls are cold white, no longer sand. Grain has nodding ears, flax its blue flowers and bolls.

Whoever has been in no world yet is given a gentle one: iron within 1.5 km of the first camp and coal within 2.5, and by the reckoning the rocket can stand by day 57 (`GENTLE_SEEDS` in `core/goodseeds.js`, by the rule `gentle` in
`core/seedcheck.js`; 63 of the 171 worlds that pass). A world asked for by its number is given as it is. A goal that sends you for something says what it looks like from afar ("Look for beds of rusty red stone.", `looks` in `world/veins.js`). The map's globe is
there at once, coarse, and sharp a moment later; it had been a net of wires for five seconds.

Flying ended badly: the seaplane touched down, lifted off again and never stayed down, and a jet could come to stand in a wood. Once it is low a landing now goes on by itself till the machine stands, unless you pull it up: a jet on
level ground clear of trees, a seaplane on open water, and before a shore it turns to where there is room (`machines/fast.js`). The line beside the dial tells how far the next place to land is and which way, the dial how far the fuel
takes you, and an empty tank where the nearest of it lies (`machines/words.js`). Buggy and bicycle glance off a trunk they do not hit square. The map draws the trails (`ui/maptrails.js`), and the season's snow lies on it, with ice on the lakes that freeze (`ui/mapland.js`). A day begins at five in the morning by home's
clock, so that no night has two numbers (`systems/clock.js`), and the days stand while you read a page in a machine that stands still. Whoever closes the game in the air comes down near there, with the fuel that was left
(`setDownFar` in `systems/ride.js`); a flight half round the world had been lost. Where a rock face stops you and you push along it, you take hold of it as well (`characters/moves.js`): people had stood there for half a
minute with W held, neither walking nor climbing.

To fly on led to the title page and into a world that took you for somebody who had always lived there. Now it is an arrival: a few lines in the dark, the new planet coming nearer with its name and its lands, and down under a parachute
in the top of the rocket (`opening/`, `features/landed.js`). It stays where it came down and gives once what can be got out of it (`world/capsule.js`), and what you brought and have no room for waits in it; if your friend stayed behind,
whoever lives there comes running. The seeds you picked or brought along can be sown: a bed before you, sprouts the next day, ripe after three, flowers, grain and flax (`features/sowing.js`). The travel log has the planets you left
(`systems/flown.js`).

The first thing the game asks for could not be found. A first-time player went up to four green shrubs, and gave up: a berry bush was a dark clump as high as your ankle, lost among the daisies. Now it is breast high, with red clusters that
one makes out from across a meadow, in the snow too (`world/berrybush.js`); a glint hangs over each that is ripe, no flower stands in it, and the first goal shows the way there. Water offers itself to whoever has never drunk. On the jetty you
drink out of a pail and stay on its planks. Along the edge of water you go on when you walk at it aslant, and your legs stand still when you do. Your friend comes when you ask her from up to 16 m. Behind an open page lay the offers of the world,
unseen, and one took the click meant for "Eat". The clouds of High are the same in shape, without the dots they were strewn with.

Three more diaries (27 December), one of the first six days, one of days 34 to 39 in the air and one of eighteen days with a sailing boat, and what came of them:

- **The mark stands on a find.** A flyer followed the mark of the ice by night, and four times it ran away from them: it led to the middle of an icy country, and jumped to whatever lay nearest as they came. Now the finds of a far country are looked
  for as soon as you ask the way (`world/veinseek.js`, by the helper beside the page); the mark stands on one within some seconds and stays there. A place of your own on the map no longer costs you the way to the ore: that mark waits and comes back
  (`goOn` in `features/waypoints.js`). The compass shows the map's signs in place of dots (`ui/glyphs.js`) and the nearest fresh water when you are thirsty. Every card on the page of goals tells more, and the page says what you could build with what
  you have. Once you have looked through the telescope, the map's globe shows where the rocket's things lie.
- **You are told in time.** Rain can be drunk, and there are fish in the sea. Before you cast off you hear what you lack for the way (`features/waytalk.js`). A rest keeps its word, and a faint tells the truth. A climb no longer parts you from your friend.
- **What you look at is what you get.** The boulder before you, not the tree at your shoulder; the bicycle beside the bench. A bare rock face gives stone without end to whoever has a pick. A chest says what is in it. The shrine's steps are walked up, its box takes a
  berry and its bell rings. A fallen log is hopped over.
- **On wheels and in the air.** Wheels slide past a trunk they graze, and the rails of a fence hold them. By the sea you walk down to where the sea is drawn. A seaplane says what it is doing for as long as S is held, does not take off toward a shore that is
  too near, and turns to the shore by itself.
- **Nothing between the camera and you.** Leaves, roofs, wings and the friend's head open; the camera takes the clearest spot near the one you chose, and looks over your shoulder where a wall leaves it no room.
- **Looks.** Rock goes down to the grass, without green teeth. A lake keeps its shore from the air. The round shrub has leaves. Thawing snow
  draws back into patches with an edge, last out of the hollows and off the shaded slopes. By night a glowing flower near by has its veins and folds, and petals in the air are as light as the evening sky behind them.
- **By sea, and home again.** A boat that has come to lie on the sand is pushed off and floats (`pushedOff` in `systems/ride.js`); somebody's had stood in a beach under full sail. Over the sea the way begins at your boat. A find is chosen by the
  way there and home again (`fetching` in `features/goals.js`): four pages had given four distances to the same sand, one of them over the sea, and it lay a mile from the workshop. What you have asked the way to, or are gathering, is what you
  are at, and the line says so (`store.goals.at`). Your friend is glad when you come home after a day and more (`reunion` in `features/waytalk.js`).
- **At work.** Just off the bicycle at an ore, E is for the ore. A key pressed with your mouth full is answered when it is empty (`holdsUp` in `systems/actions.js`). A job can be put first in a station's row, the button that makes a thing
  keeps its place, and before a rock you are told that it can be climbed on foot. What a seaplane or a boat needs of the place is said on the workshop's page before you walk there.
- **Rivers.** Seen from above, eight of 51 had a hairpin in them: two arms a few metres apart, with a cracked wall between. A course that comes back beside itself is cut short, and no river turns by more than 19 degrees from one six metres
  to the next (`straighten` and `easeBends` in `core/shape.js`; `WORLD_GEN` 12).
- **What you own counts, wherever it lies.** Somebody with 160 aluminium ore in the chest and twelve bars in the furnace was sent a day over the sea for red earth. What a goal asks for is reckoned with all you own, in whatever form, and with
  what is in the making (`toFetch` in `features/goals.js`). Of a vein that is used up you hear how much is still wanted, and nothing if that was all. A seaplane says that its tank is empty and leads to where fuel comes from.
- **Before it is too late.** The game says "drink now" while there is still time to walk to the water (`faintsIn` in `systems/needs.js`). What you rode when you fainted comes home with you, and a bicycle left on a steep slope rolls down to where
  it can stand (`bringAlong`, `rollsTo` in `systems/ride.js`).
- **Setting things down.** Where a thing cannot stand, its pale ghost shows the nearest place where it can, and E sets it down there. It is put away only when you have gone a long way off, and that is said.
- **Crystal.** A crystal cave was a mossy boulder with a slit. It is an arch of rock you can step into, with crystals out of its rock on every side, and the mark stands before its mouth (`doorOf` in `world/veins.js`). The glowing crystals of the
  enchanted wood say that they are only pretty; the big ones stand in your way, and no tree has its roots on a vein.
- **Under sail.** While hours go by the clock runs on with the boat's own longitude (`drift` in `systems/time.js`): it had gone back by a quarter of an hour at the end. Behind the boat lies the open sea. Ashore the view turns to the way on.
- **What holds you up.** Whoever runs at deep water hears after a moment that it is too deep to wade, and by which side of the lake it is shorter to where the mark is (`features/wayround.js`). "Show me the way" closes the page it stands on, for what it
  shows is out there; the map goes a second later, so that you see the way drawn on it. The hungry who carry nothing to eat see the nearest ripe berries on the compass and on the map, as the thirsty see water.
- **Rock and water.** A river begins in a round spring instead of a straight edge. Where two walls meet the rock is no longer drawn out into stripes. A place is found when it can be seen, not through a hill.
- **The first flight.** A machine with an engine has its first fuel in its own list, and in its tank when it is done: 3 for the buggy, 5 for the seaplane, 8 for the jet, 10 for the plane faster than sound (`src/machines/recipes.js`). A finished
  seaplane had lain at the shore with an empty tank, and its pilot had to go and look for oil. Taken apart, a machine gives back what is left in its tank, not its first fuel.
- **Ships at anchor.** Their crews have gone to build a ship that needs no water. At the side of each hangs a basket with a note, and something in it, once from every ship: travel food, lamp oil that burns in engines too, rope and sailcloth
  (`basket` in `world/ships.js`, `alongside` in `features/comeupon.js`).
- **Hunger is told in time**, as thirst is, while you can still walk to the berries; and that a raw fish can be cooked. E is for what is before you: a machine farther off than a few steps is offered only if you look at it. Whoever is carried to the old
  observatory after a faint wakes in its cot.

## 8. What could go wrong

- **A seam where two faces meet, or a jump when a square changes.** Step 1 exists to find out. For the ground's height and climate there
  is none (`tests/planet.spec.js`).
- **Today's trails, rivers and castles** were made for a flat plane; putting them on the ball is the largest piece of work in step 1.
- **The land cannot keep up at 340 m/s** on a weak computer. Then such flight goes higher, or the top speed is lower on Low.
- **Too much to gather.** A chore is not an adventure: one trip should bring enough for a whole section.
- **27 hours is long for one run that can be lost.** The calm mode, saving at any time, and a retry on the same world soften it.
- **The name is taken by others.** At least two games on Steam already have it, and "80 Days" (inkle, 2014) is well known. The novel's title
  may be free to use, but the game would be hard to find by it. Not legal advice, and not checked further.

Games with a like idea: Subnautica (a rocket built section by section to leave the planet) and Eco (a meteor falls after 30 days).

## Open, for the owner

1. **The year:** the planet's year is 80 days, so all four seasons pass in one game, from late spring to the next spring. Our pick.
2. **After the asteroid hits:** may you try the same world again, or always a new one? Our pick: either.
3. **Where the rocket goes:** a new planet with a new seed, so the game goes on? Our pick: yes.
4. **The name:** keep it in spite of the other games?
