# Castles, windmills and the kasbah

The owner, 2026-12-06: "existing castle and windmill are also need rework as we did on ruins". The owner had just
been told the oasis palace looks like a mosque and is too plain, so "also" was read as yes to rebuilding the palace.
To "castle like ruin?" the owner answered: "why castle like ruin, look picture on internet". The castles stand whole
and lived in. For the tower tops the owner said "research", and the research decided them (below).

The old castle, ice castle, windmill and palace were plain boxes, cylinders and cones in flat colours. They are now
built in world/castles.js. The castle and mill walls are laid stone by stone by the ruins' mason (world/ruins.js).
The old `castle()`, `windmill()`, `oasisPalace()` and `castleHeart()` in world/buildings.js were removed on 2026-12-12.

## What the research found

The research was four web searches on 2026-12-06: conical roofs, harling, tower mills, and desert fortresses. The
sources named below appeared in those search results. The pages were not read in full.

- **Castles that are still lived in are roofed.**
  - Round towers carry cones: slate, or red tile in the south. Each cone overhangs its tower a little.
  - The keep has a hipped roof, or a flat roof behind battlements.
  - The hall in the yard has a pitched roof with a chimney.
  - Castles left open to the sky are ruins. (Wikipedia: Conical roof, Keep, Castle, Welsh castles.)
- **Many castles are rendered.**
  - Lime harling covers the rubble walls, in white, cream, ochre or pink.
  - Only the cut stone shows through: corners, door and window surrounds, and bands.
  - This is common in Scotland, France and Spain. (Building Conservation: lime harling; Wikipedia: Harl.)
- **The tower mill.**
  - A round stone tower narrowing as it rises, sometimes limewashed white.
  - A wooden cap that turns into the wind.
  - A tail pole down to the ground behind.
  - Four sails of a lattice frame with cloth on it.
  - (Wikipedia: Tower mill, Windmill; Britannica: windmill.)
- **The desert's fortress is a kasbah, not a domed palace.**
  - Battered earthen walls, thicker at the foot.
  - Tall tapering corner towers with stepped merlons and relief patterns near the top.
  - Small windows with grilles, and beam ends in the wall.
  - An arcade along the front, set by palms, a pool and black goat-hair tents.
  - A dome reads as a mosque, so there is none. (Wikipedia: Desert castle; Aramco World: fortified Oman; Archnet.)

## What was built

- **The castle** (`castleSteps`).
  - The plan is the `castle` type in world/ruinplan.js:
    - curtain walls with a tower at each corner;
    - a gate between two drum towers in the south wall;
    - a keep against the north wall;
    - by its number, a hall with gables and a chimney.
  - Each castle differs, by its number:
    - round towers (70%) or square;
    - coned towers (65%) or battlements;
    - a hall (60%) or none;
    - the keep hipped (70%) or flat;
    - the masonry cut stone or coursed.
  - The gate faces the site's front, where the way comes in. The plan has its gate on its -z wall, so `castleSteps`
    turns the body half round in the site.
  - Half the castles are rendered (30% of ice castles). A rendered castle lays only its dressed stones and bands, with
    the render as inset slabs over the rest.
  - It stands whole: decay is 0, and weathering is 0.2 to 0.5 (moss, stains, lichen, ivy).
  - The coded parts:
    - roofs, in slate, red tile or grey, with stepped rows;
    - a flag on the keep;
    - open timber gate leaves;
    - glass in the windows, and doors;
    - plugs in the slits.
- **The ice castle.** The same castle in pale stone. Snow lies on what faces the sky (`snow` in the mason's tint),
  the roofs are capped in snow, and cottages stand below it.
- **The windmill** (`millSteps`).
  - A tapering tower laid stone by stone, or limewashed (35%) with only its dressed door and window stones showing.
  - A cap, a tail pole with a wheel, and lattice sails with cloth that turn.
  - It is used on windmill sites, and two stand round each meadow castle (one on Low).
- **The kasbah** (`kasbahSteps`). It is the desert's heart and is called "Oasis kasbah" in the journal.
  - A battered earthen body and four tapering towers.
  - Stepped merlons, relief bands and lozenges.
  - Windows with grilles, beam ends, a gate with a timber door, and an open arcade along the front.
  - A terrace, the oasis pool, palms, and goat-hair tents. Each tent has a sagging roof on poles, with its back and
    ends closed and its front open on poles.

## Forms by distance

Each building lists its parts in `group.userData.lods`, as `{obj, form, x, z, hasNear}`. landmarks.js `nearOrFar`
measures each part from where it stands:

| Form | What | Where it shows |
|---|---|---|
| near | stone by stone (High and Ultra) | within 60 m (90 m on Ultra) |
| mid | slabs with the ashlar or render texture, battlements cut | 60 m to the far distance; always on Low |
| notfar | the roofs, doors, glass, flag, tents, mills' sails | near and mid |
| far | plain coloured shapes, lit by the same material as the near walls | beyond 150 m (100 m on Low) |

Measured in the viewer (2026-12-06; the bare-stone castle again on 2026-12-12):

| Building | Near | Mid | Parts | Far |
|---|---|---|---|---|
| Castle, rendered | 33–48k triangles | 5–9k | 1–5k | 0.7–1.5k |
| Castle, bare stone | 120–185k (was 270–400k) | 6–7k | 5k | 0.9–1.1k |
| Tower mill | 15–17k (white: 3k) | ~300 | ~1.4k | 80 |
| Kasbah (no near form) | — | 10.5–10.9k all told | | 82 |

- Building runs over frames. After warm-up, each step of a rendered castle, a mill or the kasbah takes under 10 ms,
  and so does each step on Low.
- **A bare-stone castle draws only what can be seen** (`whole: true` to the mason, which only the castles pass; the
  ruins are drawn as before). A face stone leaves out its back, and any end, top or bottom that a neighbour covers;
  a mortar bed leaves out its underside and back. About half the meadow castles and 70% of the ice castles are bare
  stone. This took the near form from 270–400k triangles to 120–185k, inside the plan's 250k. Its slowest build
  steps went from 15–35 ms to 11 ms at most.

### Timed on the owner's machine

Measured 2026-12-12 on the Intel Iris Xe at 1920×1080, in the automated Chrome with the frame rate uncapped: one
bare-stone castle (variant 4), its forms switched in turn inside one page, four rounds of 3 s each. Each figure is
the median of the four rounds; the time in brackets is the castle's cost over the same view without it. Rounds
differ by about 1 fps on High, so a difference under about 3 ms there is not a finding.

| Setting, distance | No castle | Stones, as now | Stones, before | Slabs (mid form) |
|---|---|---|---|---|
| High, 26 m | 19.5 fps | 17.2 fps (+6.9 ms) | 17.0 fps (+7.7 ms) | 18.7 fps (+2.3 ms) |
| High, 12 m | 20.2 fps | 18.7 fps (+4.0 ms) | 18.5 fps (+4.7 ms) | 19.5 fps (+1.8 ms) |
| Low, 26 m | 37.9 fps | 33.3 fps (+3.7 ms), forced | 31.1 fps (+5.8 ms), forced | 38.4 fps (no cost measured) |
| Low, 12 m | 49.7 fps | 40.6 fps (+4.5 ms), forced | 37.4 fps (+6.6 ms), forced | 45.0 fps (+2.1 ms) |

- **High with no castle in view ran at about 20 fps here** (a frame of about 50 ms), in the automated browser, not
  with the owner playing.
- On High the stones cost about 4 to 7 ms a frame over no castle. Leaving out the unseen faces made no difference
  that can be measured on High (under 1 ms, inside the spread between rounds): the frame there is held up by
  other things than the castle's triangles.
- Where the frame is lighter (the Low settings with the stones forced on, which the game never does), leaving out
  the unseen faces saves about 2 ms a frame. What it surely bought is the triangle count and the build steps above.
- Low never shows the stones, so a castle there costs about 2 ms at most.

## Tools and tests

- `tools/castle-view.mjs`: `KIND=castle|ice|mill|kasbah VS=0,1,2 [LOW=1] [FORM=near|mid|far]`. It writes pictures
  to e:/Games/_assets/previews/castles/.
- tests/beauty.spec.js:
  - test 8: the kasbah, mills round a castle, and cottages below the ice castle.
  - "castles (docs/castles.md)":
    - within reach, with no stone in the air;
    - not ruined, and not all alike;
    - the three forms, with Low having no stones;
    - mills with sails, some whitewashed.
- Nothing moved in the world (sites, trails and rings as they were), so WORLD_GEN is not raised.
