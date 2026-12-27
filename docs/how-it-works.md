# How "Around the World in 80 Days" is put together

For whoever works on the code. The plan and the reasons are in [around-the-world.md](around-the-world.md); how the climate is made,
in [earth-study.md](earth-study.md). Here is what you must know before you add something, and where it goes. Each file says more at its head.

## 1. The ball and the flat plane

The planet is a ball 80,640 m round, and the game works on a flat plane: x to the east of home, z to the south. The ball is a cube puffed up; its six
faces are squares of 20,160 m, and the plane is an endless board of such squares, each showing one face (`core/fold.js`).

- **Never keep a spot on the plane.** The same place on the ball has another x and z when you come to it the other way round. What is saved, and what stands
  somewhere for good, goes through `keep({ x, z, rot, … })` (`systems/kept.js`): its x, z and rot follow the ball by themselves.
- **Ask by the place on the ball, never by x and z.** Noise: `field(k, salt)` and `noise4`. Things in the squares of a grid: `cellOf`, whose cell size must go
  into 20,160 an even number of times. Chance for a single spot: `lot(x, z, …)`. A row of chances for a cell: `streamOf(cellOf(…), salt)`. So everybody finds the same thing, whichever way they came.
- **Angles** drawn by chance in a cell are the cell's own: add `c.ang` (or `c.yaw` for a turn about the upright).
- **Home moves.** `HOME` (`core/shape.js`) is in the square nearest to you that shows home's face.
- **What you remember of the land** goes in `cellCache` or `boxCache`, which forget what no longer holds. If you keep spots of your own, listen: `onHomeMoved`, then `onRefold(changed)`,
  then `onCross`, in that order. `onRebase(dx, dz)` comes first of all, when the whole plane is moved back to its middle after a long way round.
- **Do not ask `height()` of far-off land on the page's own thread.** Rivers and lakes are found first, about 25 ms for a spot where nobody has been. Ask what is drawn (the
  tiles), or let the land's worker do it (`world/landahead.js`, `core/beside.worker.js`).

- **The planet decides first** what each spot is: `core/globe.js` (plates), `core/climate.js` (sun, winds, rain), `core/planet.js`. Then `core/lie.js` and `core/shape.js` say how high the land lies there and what country it is.
  Between the windy cliffs the valley floors lie 1 to 4 m over the sea (`terrace` in `core/shape.js`): at 0.00 m, as they had been, land is sea to whoever walks (you can stand from 0.22 m up).
  Each land has a name (`landName` in `core/shape.js`), told only where a player asks for it: on the map's globe, and with the far goods on the keeper's list.

## 2. Time

Everything runs by the game's clock, never by the computer's (`systems/clock.js`). A day is 1,200 s of play and an hour 50 s; `daysGone()` counts from the first morning, `clockHour()` is the hour at
home, and every place has its own (15° east is an hour later). The 80 days are one year of the planet (`core/year.js`). When hours go by at once, by sleeping or fainting, the clock leaps: what goes by `daysGone()` has caught up by itself, so do not count seconds of your own.

## 3. Things, and making them

| You want to add | Do it with |
|---|---|
| a material, part, food or tool | the list `ITEM` or `TOOL` in `systems/items.js`; its icon in `ui/itemicons.js` |
| something that is made | `recipe({ id, name, says, sort, at, cost, hours, gives })` in `systems/recipes.js`; the list on the N key shows it |
| something that is built and stands | `buildKind(id, { name, cost, r, make, use, … })` in `systems/build.js`: placing, saving, taking down and what is in your way come with it |
| a station things are made at | the same, with `station: true`; recipes name it in `at` |
| something found in the land | what each country has: `core/goods.js`; where it lies: `world/veins.js`; that it is used up: `systems/taken.js` |
| a machine | `machineKind({ … })` in `systems/ride.js`, its look in `machines/looks/`, its recipe in `machines/recipes.js` |
| how a machine is put together | the parts in `machines/parts.js`. Tubes, rings and turned shapes are lit round, boxes and plates flat; a skin over ribs is round where its fields meet at under 41 degrees and shows an edge where they do not. Cloth the sun shines through is of the kind `sail`; fire out of an engine or a burner is `fire()` in `machines/flame.js` |
| a kind of tree | its wood and leaves: `KINDS` in `world/newtrees.js`, `FAMILIES` in `world/proctrees.js`; conifers `world/procpines.js`, blossom trees `world/blossomtrees.js`, palms `world/palms.js`. Limbs, twigs on them, and on each twig a few whole sprays, painted in `world/leafsprays.js`: each a piece of its own with its foot at the lower edge of its picture, for so the winter (`core/bare.js`) and the wind find it. How it is drawn near and far: `world/kitplants.js`; as a flat card: `world/farforest.js`; where it grows: `world/species.js` |
| where trees stand, how thick, how old, which kind | how much of a country is wood: `woodedOf` in `core/shape.js`; layers, sizes, gaps, edges, families, rows by the water: the tables at the top of `world/stands.js`; which kind suits a place: `world/species.js`. Then raise `WORLD_GEN` (`systems/save.js`) and look at it from above: `node tools/tree-map.mjs` |
| a goal | `addGoal({ … })` in `features/goals.js`. `ready` says when it can be taken up, `makes` what it wants made, `waits` why there is nothing to do for it just now (work on the pad, gas in the making): then the next goal takes its place |
| how long a way or a piece of work takes | `features/ways.js` (`theWay`, `wayTells`): with the quickest of what you have, and which machine would make it much shorter; `tools/planet/pace.mjs` reckons by the same speeds. `makersOf` and `rawOf` in `systems/recipes.js`: every hour at every station down to the ore. `hoursText` in `systems/clock.js` says hours in words. What takes days is told before it is begun (the gas for the tanks: 60 hours at the splitter, and a second one halves that) |
| a sign on the compass and the map | its lines in `ui/glyphs.js`; the compass takes `{ key, name, x, z, kind, icon }` from `marksFrom` in `ui/compass.js`, the map whatever `markOnMap(() => [ … ])` gives it (`ui/map.js`; `far: true`: on the globe too) |
| a sort of fish | `SPECIES` in `features/fishing.js`: `w` says how likely it is where and when; `sea: true`: only there |
| something your friend says of the journey | a line in one of the tables of `features/waytalk.js`: by the goal at hand, by country, by machine, by where you are on the ball. Each is said once |
| what counts as a voyage round the world | `features/around.js`: home again over every meridian, or straight across the far half. It tells of it, and keeps it in `store.round` for the travel log and the last page |
| an answer of one of the small things of the wild | `LOOK` in `features/comeupon.js`: what E is for there, two lines, and what goes with them |
| something a survey stone shows | `survey` in `features/survey.js`: a step at a time, for the land is asked about as you wait; ore goes to `taken.known`, all else to `store.surveyed` |
| what a tamed pet does for you | `features/pets.js`: `aboard` (it comes on a machine), the nose of a dog (`veinOf`, one square at a time), `addWarmth` beside it |
| something that warms or shelters | `addWarmth`, `addShelter`, `addHaven` in `systems/needs.js` |
| a bed that stands somewhere | `addBed` in `features/sleep.js` (the keeper's in the old dome is one) |
| a machine that goes on while you sleep | `onBy(x, z, rot, t)` in its definition: how fast it goes by itself there and then (the sailing boat) |
| a page of the menu | `ui/menu.js`: a line in `PAGES` and its box in index.html. While the menu is open the days stand still, but not on a machine; so they do over the map, the log, the backpack and the keys (`READ` in `ui/menu.js`), as long as you stay where you are. What has a screen of its own stays a screen: the menu only opens it |
| a chapter of the travel log (J) | `ui/travellog.js` writes the journey; each other chapter is filled in by the file that knows of it (`features/discovery.js`, `places.js`, `gather.js`, `pets.js`, `fishing.js`) |
| a typed command | `registerCommand(name, help, fn)`; every kind of thing has one, so that it can be had at once for a test |

`pay`, `have` and `missing` look in the backpack; `payHere`, `atHand` and `shortOf` (`systems/build.js`) also in the chests within 30 m.

The backpack (`systems/pack.js`) has 32 places: 24 for goods, and 8 on your belt for gear. A kind registered with `gear: true` (tools, the tent, lanterns, the rod, the flask) hangs on the belt by itself and goes among the goods only when the belt is full; goods never go onto the belt. "Full" and `freePlaces()` speak of the 24.

## 4. Needs, the rock and the rocket

- **Needs** (`systems/needs.js`): food, water, warmth, sleep and air, each from 0 to 1. `pace()` slows you down to 0.6. At nothing for some time you faint: six hours pass and you wake at the nearest `addHaven`.
- **The rock** (`systems/doom.js`): `doom.left` days until it strikes, `doom.stage` 0 to 4, `onDoom` for what happens. Its look is `world/asteroid.js`. The tide of the last weeks is `tide.up` in `core/state.js`:
  whoever draws or stands on the sea adds it.
- **The rocket** (`features/rocket.js`): the pad is something you build, the sections are recipes made at it. What stands is the world's (`store.rocket.done`), not the pad's. The launch is `features/launch.js`, fetched only when somebody climbs in.
- **What belongs to one world** in the save is listed in `WORLD_KEYS` (`systems/save.js`): a new world begins without it, and `beginAgain()` clears it.
- When the rules of the land change, so that old places no longer fit, `WORLD_GEN` in `systems/save.js` goes up by one.

## 5. How the parts hang together

- **main.js** builds the world in a fixed order and runs the frame. Features stand alone: each is started by itself, and one that fails is reported and left out while the rest go on.
- **What a key does** is told to one registry (`systems/actions.js`): a label, a test and a score. The score says which of two gets a key. On the screen what the goal at hand asks for comes first (a goal names it in `offers`), then what is of use, then what could be taken besides (`light`: a flower beside the tree you walked up to, a word with your friend while she is at your hand), then what only passes the time (`idle: true`), and last what cannot be done here. One that is `quiet` is not shown at all: its key gives an answer where silence would be a riddle (F with nothing to eat). `systems/activity.js` says what you are doing, and what may begin on top of it.
- **One voice at a time.** A line that comes by itself waits for its moment: `soon(secs, fn)` and `quiet()` in `features/omens.js`. When you talk to your friend, `friendLines` (`features/friend.js`) are asked in turn: her needs, the rock, the journey, small talk. `saidWith(face, lines)` gives a line its face.
- **Setting something down** (`systems/build.js`): where it cannot stand the ghost slips to the nearest spot within three metres that will do; if there is none a paler one stands on the nearest farther off, and the words say which way and how far. A kind with its own rule (`water`, `snap`) stays where you point. What stands is on the map, all within 45 m under one mark, and the compass points to the nearest that has something at work or ready (`yards` in `features/workshop.js`).
- **What does not go says why.** An offer that cannot be done now stands there greyed with the reason for its label (`disabled`), a recipe has `blocked()`, and a machine has one line beside its dial (`s.note` in its `step`): water ahead, too steep, no fuel, no wind.
- **You are not alone on the planet, but you meet nobody.** People have left warm ashes, bread, a word on a flag; in the last three weeks their ships go up over the horizon (`features/others.js`), and the last of them you see from the rocket's window (`features/launchscene.js`).
- **Each frame**: `hooks.frame` in `core/state.js`. main.js runs that list from the last one given to the first; `hooks.pose` runs in the order given. A camera of your own: `hooks.camera.unshift((dt, target) => true)`.

## 6. Drawing it far and fast

- **The picture is bent, the plane is not** (`core/bend.js`). Every shader sinks what it draws by its distance. A material of your own must do so too: `BEND_GLSL`. The haze is one sum for the land and all that is on it, `landHaze` in `core/atmosphere.js`; three's own materials have it by themselves, a shader of your own prepends `LAND_HAZE_GLSL`.
- **Shaders are built beside the page** (`core/ahead.js`). A thing whose shader is not ready is left out of the picture for a few frames; one that only changes its shader wears the old one until then. So a material may be made whenever it is needed, and nothing has to be warmed up. At the start the shaders of all that stands in the scene are asked for (`askAll`: in `buildGround`, the ground's own first, and once more in `main.js`), only as many at a time as the computer has threads, and are built while the rest of the world is made: the browser draws the page's letters with shaders too, and while one of those waited behind a hundred of ours, everything stood still. On a first visit each shader is written down for the next one (`remember` in `core/gl2.js`), one at a time while the opening covers everything or nothing stirs; on later visits they are all there at once. What draws a scene of its own (the workshop's pictures, the trees' far pictures, the passes after the scene) still waits for its shaders. `__meadow.shaders()` tells how many were built; `?noahead` turns it off, to compare.
- **The number of lights never changes.** three builds a lit material for a certain number of them: one light more, or one hidden, and every shader in the game is built again, a pause of many seconds. The fires' lamp stands in the scene from the start and is put out by its brightness. All other light by night comes from twelve lamps that every lit material knows (`updateAtmosphere`): the path's at home, and in the place of those furthest from you your own light (`withLamp`) and the machines' (`withLights`, `machines/lights.js`: what each machine shows by night is one line there).
- **Every draw costs the page, every change of material more.** By the lake a picture took 437 draws with 241 changes, and on a weak machine that, not the graphics card, set the pace. So: one material for all pieces that differ only in colour, roughness or metalness (`mergeStatic(group, { plain: true })` and `mergeLimbs` in `core/materials.js` put that into the corners of the shape and join what does not move by itself); one material for all the clothes and all the fur; many small things of one sort as one `InstancedMesh` (butterflies, `world/puffs.js`). A material that is changed later on must stay a thing's own: mark it `userData.own`.
- **What the graphics card knows already it is not told again** (`core/sparing.js`): two in five of three's calls said what was so anyway.
- **What stands still is not reckoned anew** (`core/walk.js`): before each picture only what has moved, or hangs on something that has, gets a new place, and what is hidden is passed over until it is shown. Code that asks for the `matrixWorld` of something hidden calls `updateWorldMatrix(true, false)` first.
- **From high up, or fast** (`world/aloft.js`: `aloft()`, `swift()`) small things are not grown at all, and the woods are set out by the graphics card (`world/skywoods.js`) from a small picture of the land about you: how high, how wooded, and with which kind of tree (`world/species.js`). As far as trees are drawn, the ground between them is their floor, in the shade; past the last of them it wears the colour of their crowns itself (`uWoods` in `world/terrain.js`: its third number says how far they are drawn). It reads that picture, a few rows a frame, while you still sit on the ground in what will take you up. How fast you go is measured by what the view looks at, never by the camera, which makes a hundred metres a second when you swing it round you.
- **A tree far off is a card** (`world/farforest.js`): a flat picture of that very tree, turned to you. The pictures are taken at the start, of the trees as `formsOf` in `world/kitplants.js` draws them, each shape from several ways round and from four heights, so a new kind of tree has them by itself. They hold no light, only what the light needs: wood, leaf or flower and how bright, which way it faces, how much of the dot it covers. The card's shader lights that with the game's own sun, sky and haze. So **whoever changes how a tree near you is lit changes it there too**, or a line shows where the cards begin: `crownShade` (`world/kitplants.js`), `treeWarp` and `leafLight` (`core/materials.js`: what its 1.9 m of leaves let through is the cards' 0.32). The haze is the same sum for both (`landHaze`). The same pictures serve the woods out to the horizon (`world/farwoods.js`), the woods from the air (`world/skywoods.js`) and, on High, the trees' shade on the ground past the sun's own shadow map (`world/treeshade.js`). A card stands for its tree from where a metre of tree comes to ten dots of the screen (`cardsFrom`: 97 m on High at 1080p, 72 m on Low), at `MODEL_FAR` at the latest: it comes in spray by spray over the last twenty metres, and once it is all there the tree itself goes, in 0.6 s.
- **The clouds of High and Ultra** (`world/skyclouds.js`, `world/sky.js`) are worked out before each frame in a picture of their own, half as wide and half as high, which is then laid over the blue of the dome. Behind leaves and ground nothing is worked out: the picture of the last frame tells where the sky was seen, for the dome leaves an alpha of no more than a half there (`lastPicture` in `systems/post.js`). What draws where the sky is must leave a whole one.
- **The haze lies low**: `clearAir` thins it as you climb.
- **Between the camera and you** leaves and trunks open: `windowed(material)` in `core/materials.js`. What is built opens where it covers you and right before the lens (`opensThings` there: every material that has been through `weatherize` does), and a figure all but in the lens is let go of (`core/lens.js`). On wheels a wall opens in the same way, and what you ride stays whole (`throughWalls` in `systems/camera.js`). So trees never push the camera in: of thirteen spots near the one you chose it takes the one with the fewest leaves before it (`leavesBefore` in `systems/camera.js`). The ground does push it, and so does what is solid: stations four metres and more behind you, the rocket, the observatory's walls (`cameraWalls` in `systems/camera.js`: whoever sets up something that hides the view says there where it stands). Low down, as when you look up at the sky, it rises over a fence's rail.
- **Graphics levels**: build the full look, then a cheaper form for Low (`onQualityChange`).

## 7. The opening and the seed

Nothing is fetched from another host: the letters of the interface are kept with the game too (`src/letters.css`, `public/assets/letters`).

`src/boot.js` comes first, and `style.css` before all else in it: the pages' own sheets change what it says, and in the built game they came before it, so that the backpack had other columns than on the server one builds with. The opening's picture is drawn in a worker of its own while another works out the planet (about 4 s); only then the game itself is loaded. The planet comes first (`planetOf` in `core/planet.js`), and of its mild northern places home is the first from which the journey can be made (`makePlanet` in
`core/seedcheck.js`: what you need first by land, some of the rest over the sea). A seed that lacks something, or whose shortest game is too long, is passed over for the next; `core/goodseeds.js` holds some that are known to be good. `SEED=7 node tools/planet/pace.mjs` (from Git Bash) plays a whole game by numbers: when each machine and the rocket can stand.

**Beside the page** (`core/beside.js`, `core/beside.worker.js`): while the opening plays, helpers work on the other cores. `boot.js` starts one for the figures at once (`characters/figures.js`, `cast.js`: it builds each by the page's own code and sends what its sculptures came to, `core/noted.js`) one grows and paints all the trees (`world/alltrees.js`; the page takes them in with the models, `core/assets.js`), and one is for the land, which begins as soon as there is a planet: it finds where you begin by the same steps as the page (`world/begin.js`) and makes the first ground from the nearest tile outward. The page waits only for the finest tiles, since what stands on the ground reads its height off them, and takes the rest at the end (`buildGround`, `groundComes` in `world/terrain.js`). Later the land's helper makes the tiles ahead of you (`world/landahead.js`) and looks for the finds of a far country, for a mark to lead to one (`world/veinseek.js`), and another sculpts your warm clothes once they are ordered (`features/clothes.js`). All of it is what the page would have made, bit for bit; with four threads or fewer one helper does the figures and the land, and the page grows the trees; without any (`?landhere`), or if one fails, the page does it all itself.

## 8. By finger, on a telephone

- **The same offers as by key, laid out for the right thumb** (`renderPad` in `ui/hud.js`): in the corner, always in the same place, the jump; beside it small round ones for what only passes the time; above, in words, what is of use, the best one white. What nobody should press by mistake just now (to get off while it goes) is `small`. They answer at the touch and not at the click: the browser makes a click only of a lone finger, and the other one may be on the stick.
- **The left side walks, the right side looks** (`systems/input.js`). Two fingers that come down together are a pinch wherever they land. That is told by how they move: against each other, along the line between them.
- **Words for both**: `say('F eats it', 'you can eat it')` in `core/env.js`. A key in brackets, " (T)", falls away by itself.
- **A page fills the glass**, no wider than `--wide` and no higher than `--high` (`style.css`): so it keeps clear of a notch. What is to be pressed stays at its foot while the rest moves under it, and held sideways the words stand beside the things.
- **To try it**: the browser's own telephone view, 390 x 844 and 844 x 390. `tests/touch.spec.js` goes through it with one finger and two, and fails at a button that has no word, stands out of the glass or lies under something.

## 9. Tests

`node tests/run.mjs "part of a name"` runs single tests against a running `npm run dev` (several: `"one | another"`), `npm run test:quick` all of them, three at a time. They are played in a real browser with the game's own clock stepped by hand. `tests/game.spec.js` plays a whole game, from the first berries to the launch.
