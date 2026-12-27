# How Earth makes its climates, and how our planet copies it

Studied 2026-12-25 for [around-the-world.md](around-the-world.md) (the owner: "simulate the season and weather system just like Earth").
The rules below are the game's own model: `src/core/globe.js` makes a globe's land, `src/core/climate.js` gives it temperature, wind
and rain for each month, and `src/core/planet.js` puts both together for a seed.

## Is it right? Tried on Earth itself

Given Earth's true coastlines and its great mountain ranges, and nothing about its climate, the model was asked what 30 known places are
like. **24 of 30 came out as they are**: the Sahara, Gobi, Namib, Kalahari and Australian deserts, the Amazon, Congo and Borneo
rainforests, Siberia's cold woods, Tibet and Antarctica among them.

| Climate, share of land | Model | Earth (from memory, not looked up) |
|---|---|---|
| Tropical | 20% | 19% |
| Dry | 32% | 30% |
| Mild | 8% | 13% |
| Cold | 18% | 25% |
| Polar | 22% | 13% |

- **Wrong:** Arabia (dry grassland, not desert), the Atacama and Nevada (not dry enough), middle India (too dry), Paris (a little too
  cold), Buenos Aires (too dry). The polar lands come out too large.
- The model's strengths of rain, rain shadow and return of water by plants were set on this same test, so 24 of 30 is a good fit, not proof.
- Pictures: `e:/Games/_assets/previews/planet/earth-test.png`, `four-planets.png`. Remake them with
  `node tools/planet/map.mjs out.png 1 2 3 4`, or `earth <land.geojson>` for the test on Earth.

## The rules

### 1. Land: plates

| On Earth | On our planet |
|---|---|
| The crust is cut into plates that drift. Some carry land, some only sea floor. | 7 to 16 plates by seed, each with its own drift. **How many continents come of it is not set** (next line). |
| Where plates part, a sea opens between the lands they carry (the Atlantic); where they press together, the lands are joined (India and Asia). | The same: between two plates that do not press together lies the sea, two to five kilometres wide, a strait of one or two where they come closest, with bays and now and then a neck of land. How far the lands have drifted apart the seed says as well. Of the first 480 seeds 15 have one large land, 78 have two, 118 three, 121 four, 83 five and 65 six to nine; with each come ten to seventy islands. |
| Where two plates close, mountains rise. Two lands meeting make broad highlands (Himalaya); sea floor diving under land makes a long narrow range by the coast (Andes). | The same, by how fast the two plates close. |
| Volcanoes stand mostly where sea floor dives under, and over a few hot spots. | Volcanoes along those coasts, and island chains in the sea. Hot spots: still to add. |
| Where a land begins to part, it sinks in a rift. | The same. |
| Far from the edges the land is old, worn and flat, and holds iron. | **Plains** lie in the middle of plates, and each land has iron in the old middle of its own. |

### 2. Warmth

| On Earth | On our planet |
|---|---|
| The sun stands high at the equator and low at the poles. | Yearly mean 27 °C at the equator, falling to about -20 °C at the poles. |
| It gets about 6.5 °C colder with each km of height. | The same, with our mountains counted 15 times as high: 100 m here is 1.5 km there. |
| Land heats and cools fast, the sea slowly. | The middle of a large continent has hot summers and hard winters; coasts are mild. |

### 3. Seasons

The axis leans 23.4°. The half that leans toward the sun has summer, the other winter. So:
- north and south always have opposite seasons;
- the equator has hardly any, but a wet and a dry time where the rain belt comes and goes;
- the further from the equator, the more the length of the day changes; by the poles the sun does not set in summer or rise in winter;
- the sea lags behind the land by about a month.

### 4. Wind

Air rises where it is warmest, sinks near 30°, rises again near 60° and sinks at the poles. The planet's turning bends it sideways.

| Latitude | Wind | Weather |
|---|---|---|
| 0° | calm | air rises: rain nearly every day |
| 0 to 30° | trade winds, toward the west | drier the further out |
| 30° | calm | air sinks: clear and dry |
| 30 to 60° | westerlies, toward the east | storms pass one after another |
| 60 to 90° | polar winds, toward the west | cold, little snow |

The whole pattern moves north and south after the sun. **Monsoon:** in summer a hot land draws wet air in from the sea; in winter it
sends dry air out.

### 5. Sea currents

Great rings of water carry warmth away from the equator along the east coasts of continents, and cold back along the west coasts. So near the
tropics east coasts are warm and wet, west coasts cool and dry. Toward the poles the warm water crosses over and keeps west coasts mild.

### 6. Rain

Air takes water up from warm sea, the wind carries it, and it falls where the air rises: at the rain belt, in passing storms, over hot
land, and on the windward side of mountains. Woods give much of it back to the air, so rain can reach far inland.

### 7. What makes each country

| Country | What makes it |
|---|---|
| **Desert** | one or more of four: sinking air near 30°; the dry side of mountains; a cold sea off the coast; too far from any sea |
| **Grassland, plains** | flat land with too much rain for desert and too little for woods, about 250 to 500 mm a year; fire and grazing keep trees down |
| **Savanna** | warm, with a wet and a dry season: grass with scattered trees |
| **Rainforest** | hot, and wet in every month |
| **Mild woods** | mild winters, rain all year |
| **Dry-summer coast** | west coasts at 30 to 45°: wet winters, dry summers |
| **Cold woods** | hard winters, a summer above 10 °C |
| **Tundra** | no month above 10 °C: too cold for trees |
| **Ice** | no month above 0 °C |
| **Swamp** | flat, low and wet, where rivers slow down |

The limits are Köppen's, as Peel and others (2007) give them.

### 8. Weather from day to day

- **Middle lands:** storms drift east, one every few days. Warm air, a front with rain, then clear and colder.
- **Rain belt:** hot mornings, thunder in the afternoon. **Monsoon coasts:** weeks of rain, then none.
- **Desert:** clear, burning days, cold nights, now and then a sandstorm. **Poles:** blizzards.
- **Hurricanes:** late summer, over warm sea a little way from the equator.

These come from general knowledge and were not looked up. The game's drifting cloud banks (`systems/weatherfield.js`) do much of it already;
they need to follow the wind belts and take their wetness from the month's rain.

## Sources

Read as search summaries, not in full: Penn State on [climate zones](https://courses.ems.psu.edu/meteo7/node/1994),
[the rising branch](https://courses.ems.psu.edu/meteo3/node/2047), [currents](https://courses.ems.psu.edu/meteo7/node/1995) and
[monsoons](https://courses.ems.psu.edu/meteo3/node/2271); [USGS on deserts](https://pubs.usgs.gov/gip/deserts/types) and
[on plates](https://pubs.usgs.gov/gip/dynamic/understanding.html); [Peel and others 2007](https://hess.copernicus.org/preprints/4/439/2007/hessd-4-439-2007.pdf);
[UC Berkeley on grasslands](https://ucmp.berkeley.edu/exhibits/biomes/grasslands.php); [lapse rate](https://en.wikipedia.org/wiki/Lapse_rate);
[land and sea warmth](https://people.ohio.edu/dyer/TPE/tpe_3e/temperature/global_patterns.html). Coastlines for the test: Natural Earth (public domain).
