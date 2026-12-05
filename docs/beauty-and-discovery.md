# Plan: a world worth discovering (moods, logic, beauty, discovery)

Planned 2026-12-06, nothing built. From the owner: "every scene, every movement, everywhere seems so beautiful and
calm ... currently every place looks the same. It should give the vibe of discovering a new place."

Sources:
- The research report: `e:\Games\_assets\research\reports\World logic beauty and discovery.md` (its notes are in
  `e:\Games\_assets\research\research_notes\World logic beauty and discovery\`).
- The mood pictures: `e:\Games\_assets\previews\moods\moods-sheet.png`, made by `tools/mood-view.mjs`. They are a rough
  preview: sky, haze and light colours, a CSS colour filter, motes and mist sprites, laid over the game in the page.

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
- Day and night follow the real clock (unless the owner rules otherwise for rare moods, decision 2).
- New visuals are made in code; the downloaded art stays.
- Each step has its full form for good machines and a cheaper Low form; anything that touches the GPU is measured on
  the owner's Iris Xe, A/B in one page.
- The game stays playable and the affected tests pass after every step.

## The steps, in order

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
- Rare moods, about 1 region in 10: for example a misty lake basin, a glade round one giant tree, a golden valley
  (decision 2), autumn held for good.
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
Generation only; no Low form. Needs decision 3 first.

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

## Decisions for the owner

1. **Which moods to keep or change** (the pictures).
2. **May a rare place hold the sun low at any hour** (the golden valley)? It bends the real clock in that place.
   Without it, golden hour stays the shared evening everywhere.
3. **May places a player has seen move** when step 6 lands? Or the new rules only on continents not yet visited (the
   report's suggestion, untested)?
4. The order: as above (cheap and visible first), or another.
