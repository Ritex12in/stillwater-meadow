# Around the World in 80 Days

You wake by a lake on a small round planet. In 80 days an asteroid will hit it. No one land has everything a rocket needs, so you
go round the world for it, build faster and faster ways to travel, put the rocket together and leave.

It runs in the browser: three.js, no engine, no server. Every planet grows from a seed: its continents, its climate, its rivers,
woods and castles. Straight on for 80 km and you are back where you began.

The plan, and how far it is: [docs/around-the-world.md](docs/around-the-world.md). How the climate works: [docs/earth-study.md](docs/earth-study.md).
The game grew out of a calm lakeside world, Stillwater Meadow; its cats, dogs, ducks, fishing, friend and photo mode are all still here.

## Run it

```sh
npm install
npm run dev        # http://127.0.0.1:8080
```

| Command | What it does |
|---|---|
| `npm run build` | Builds the game into `dist/` |
| `npm run preview` | Serves that build on port 8080 |
| `npm run lint` | ESLint over `src/` and `tests/` |
| `npm run test:quick -- "part of a name"` | The tests whose names hold these words; `"one \| another"` for several, nothing for all |

The tests use the Chrome that is installed and the server on port 8080. `MEADOW_WORKERS=1` runs one at a time, `MEADOW_GPU=1` draws on the
graphics card, `MEADOW_URL` names another server. All of them together take long: run the ones your change touches.

## The game in short

- **A day lasts 20 minutes, and there are 80.** The planet goes round its sun once in that time, so a game holds one whole year.
- **You need** food, water, warmth and sleep, and air on high peaks. Going without costs time, never the game: you faint and wake six hours later.
- **What lies where follows from the land,** as on Earth: iron in the old middle of every continent, copper and titanium in young mountains, glass
  sand in deserts, rubber in the rainforest, clean ice at the poles. The globe on the map (M) and the observatory near home show the way.
- **Gather, build, make** (E, N): stone tools first, then a workbench, a furnace, a machine shop, a laboratory, windmills.
- **Travel** by skates, bicycle, sailing boat, balloon, buggy, seaplane, jet, and at last faster than sound.
- **The rocket** has eight sections and stands where you put its pad. Launch early if you are ready. If day 80 comes first, you watch it fall.

`O` shows what to do now, `H` every key. On a telephone or a tablet it is played by finger, held either way.

## In the address

| Option | What it does |
|---|---|
| `?seed=word` | That world: any word, phrase or number. Without it you get a new one, which has been looked over first |
| `#morning` `#noon` `#evening` `#night` `#21.5` | Holds the hour |
| `?season=spring\|summer\|autumn\|winter`, `?weather=rain\|storm\|fog\|snow` | Holds the season or the weather |
| `?at=x,z` | Where you begin |
| `?debug` | A graph of the frame times and a panel to tune things |
| `?assets=0` | Plain shapes made in code in place of the nature models (also what you get if those fail to load) |

`/` opens a command line for testing: `help` lists what there is (`goto castle`, `item wood 40`, `ride seaplane`, `doom 72`, `rocket 8`).

## How the code is organised

```
index.html           the first screen, the panels, the prompts
src/
  boot.js            the page begins here: the opening first, then main.js
  main.js            builds the world in a fixed order and runs the frame loop
  opening/           the first screen and the story: your planet turning, drawn by a worker
  core/              the planet and its land: plates, climate, the ball laid flat, heights, rivers, lakes, trails; materials, shared state
  world/             what is drawn: ground, water, sky, woods, grass, buildings, veins, the asteroid, the rocket
  characters/        you, your friend, cats, dogs, deer: bodies, poses, moves
  systems/           the clock, needs, items and recipes, building, riding, the asteroid's numbers, weather, camera, sound, saving, graphics levels
  machines/          every way to travel: how it moves, looks and sounds
  features/          what you can do: gather, make, cook, sleep, fish, tame, glide, take photos, launch
  ui/                map and globe, workshop, backpack, compass, settings, command line
tests/               end-to-end tests (Playwright); planet.spec.js needs no browser
tools/               checks and pictures for whoever works on the game; tools/planet looks at whole worlds
public/assets/       nature models and textures
docs/                the plan and the studies behind it
```

Each module says at its top what it is for. What to know before you add something, and what to use for what: [docs/how-it-works.md](docs/how-it-works.md).

three.js is pinned to r128, for which the colours and the light were tuned.

## Credits

Most of what you see is made in code. The rest is free to use (CC0), with its licences beside it in `public/assets/`:

- Rocks, bushes, ferns, grass and flower clumps, the bench, fences and vines (every tree is grown from code): [Quaternius](https://quaternius.com)
  ([Stylized Nature](https://quaternius.com/packs/stylizednaturemegakit.html), [Ultimate Stylized Nature](https://quaternius.com/packs/ultimatestylizednature.html),
  [Fantasy Props](https://quaternius.com/packs/fantasypropsmegakit.html), [Medieval Village](https://quaternius.com/packs/medievalvillagemegakit.html)).
- Ground textures: [Cethiel](https://opengameart.org/users/cethiel).
- The letters: Bodoni Moda and Manrope (these under the SIL Open Font License, not CC0).

`tools/prepare_*.py` and `tools/obj_to_gltf.mjs` made the files in `public/assets/` from the downloaded packs.
