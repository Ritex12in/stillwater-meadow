# Ruins: research and a plan for making them by rule

The owner, 2026-12-05: "ruin-site-1.png, floating broken parts, research about ruin, then plan about
procedural generation". Nothing here is built yet; each step waits for the owner's word.

## What went wrong

At ruin-site-1 the left arch's stones hang in the air over a fallen pillar. In `arcade()` the arch's
stones are listed starting at the right-hand pillar, but the code reversed the list when the *left*
pillar was down, so the stones that remained were counted from the broken side. The underlying
fault is bigger than that one line: today's makers place stones by shape alone. Nothing checks that
a stone has something under it, so any rule that removes stones can leave others floating.

## How real ruins look (the research)

- **Walls are two faces and a core.** Old walls have dressed facing stones on both sides and a
  rubble core between. Once the roof goes, rain gets into the core; it washes out and the faces
  bulge and fall. A broken wall top shows ragged core, not neat blocks. At Bury St Edmunds the
  facing was stripped and only "misshapen rubble cores" of the pillars remain.
- **Stone robbing.** Once a building is abandoned, people take its good facing stone to build
  with. Robbing counts as its own kind of damage, separate from decay. Most of it is at heights a
  person can reach, so walls are often bare core low down and still faced higher up.
- **Arches.** Take one stone out of an arch and the whole arch fails. What survives is the lowest
  stones on each side, the springers, held in the wall. At Norton Priory the springers and the
  lower ribs remain though most of the vault is gone. An arch is either whole or reduced to two
  springers; it never stands as a half arch over nothing.
- **Tops and grass.** The tops of ruined walls grow turf, grass and flowers; ruins are capped with
  turf on purpose ("soft capping"), because it keeps frost and water out. A green crest along a
  broken wall top is the look of a long-ruined wall.
- **Collapse and burial.** Fallen stone lies in a heap at the foot of the wall, outside it,
  mostly from the upper floors. Blown or washed soil builds up against walls, so the ground level
  rises and the lowest courses are buried. Old ruins look sunk into the ground; they do not stand
  on it.
- **From general knowledge (not from these sources):**
  - Ivy roots in the ground and climbs; it does not hang down from the top.
  - Stains run down below sills and ledges where water drips.
  - Corners and edges wear round first.
  - Chimney stacks and gable ends often outlast the walls between them.
  - In the desert, sand drifts against walls in place of grass, and wind cuts the stone back just
    above the ground.

Graphics research matches this:
- Whiting, Ochsendorf and Durand (2009) treat masonry as able to carry compression only. They adjust
  a procedural building until every stone is held up.
- Fita, Besuievsky and Patow wreck procedural masonry buildings with simulated earthquakes.
- No published method generates ruins directly. The workable approach is to build the whole
  building and then ruin it, keeping only stones that are still supported.

## The plan

**1. Blueprint: the building as it stood.** A small set of rules writes the whole building. Its
parts are:
- a footprint of rooms, towers and courtyards;
- walls with openings (doors, windows, arches) and floors, columns and gables.

Walls are laid as real masonry: two faces of courses, joints staggered, quoins at corners, dressed
jambs round openings, and a rubble core between the faces. Each stone records the stones it rests
on.

**Building types:**
- Plains:
  - chapel: nave walls, a gable end with a great window, an arcade;
  - tower house;
  - curtain wall with towers;
  - farmhouse: low walls and a chimney stack that stands last;
  - gatehouse;
  - temple of columns on stepped floors;
  - aqueduct arcade.
- Desert (sandstone):
  - temple;
  - gateway;
  - courtyard walls.

Each type has its own ranges: size, number of storeys, openings, round or pointed arches. A site's
number picks the type and every choice after it.

So that two buildings of the same type differ before they fall (the owner asked, 2026-12-05,
whether every building starts the same):
- **Assembled from parts.** A type is a main block plus parts chosen and placed by the number:
  - wings;
  - a tower at a corner or mid-wall;
  - a porch;
  - a stair turret;
  - an apse;
  - a yard or garden wall.

  So a chapel may be a plain rectangle, an L with a side chapel, or a T with a tower, and a tower
  house may stand alone or in a walled yard.
- **Building styles, picked apart from the type:**
  - masonry: rough rubble, coursed rubble or cut stone;
  - arches: round or pointed;
  - walls: thick or thin, with or without buttresses;
  - openings: plain slits, or framed windows with mullions and hood moulds;
  - stone: one tone, or a band of a second stone.

**2. Decay: ruin it by rule.** Each ruin gets an age (0 to 1) from its site's number. Age drives:
- **Weather damage:** a noise field that is worse high up, at corners and on wall tops. Stones in
  the damaged parts go. Losing a facing stone exposes the core behind it.
- **Robbing:** facing stones taken between 0.5 and 3 m, the core left bare.
- **Support pass:** from the top down, any stone with less than half its length on stones below
  falls, and so does anything resting on it.
  - An arch stands only if both its springers' supports stand. Otherwise it drops to its springers.
  - A lintel needs both ends held.
  - This pass runs until nothing changes. Nothing can float, by construction.

**3. Where fallen stones go.** Each fallen stone lands outward from the face it fell from, at a
distance that depends on how high it fell from. The fallen stones build a heap at the foot of the
wall. That heap is a low turfed mound with the larger stones poking through, not every stone lying
on top. The ground rises against the walls with age, burying the lowest courses. Everything is laid
on the site's own ground, with foundations reaching down where the ground falls away. This keeps
today's fitting.

**4. Weathering and growth:**
- **Stones:**
  - edges bevelled more with age and height;
  - joints set back;
  - faces painted by exposure: lichen and moss on tops and shaded faces, drip streaks under
    ledges, the base darker.
- **Plants:**
  - turf crests along broken wall tops, with a few flowers;
  - ivy climbing up from the ground on the shaded faces, thickest low down;
  - an elder or ash sapling on an old wall top now and then;
  - grass in the floor's cracks.
- **Desert:**
  - sand drifts banked against the walls;
  - the stone undercut just above the sand;
  - no moss.

**5. Never floating: a check and a test.** `floatingStones(ruin)` checks every stone and every bit of
greenery: each must rest on another stone, sit on or in the ground, or (for an arch) sit within a
standing arch. A test builds 300 ruins on real sites, plain and desert, and expects none floating.
`tools/ruin-view.mjs` gains a picture sheet of 12 ruins, for review.

**6. Cost and graphics tiers.**
- A ruin is built a part per frame as it comes within view, so there is no 60 ms hitch.
- The stones are merged into one mesh plus the greenery.
- Built in full detail for good machines.
- Low drops the bevels and the core detail and uses fewer leaves.
- Far away, beyond about 150 m, a cheaper outline stands in.

**7. Then place them.** Some ruins go on hilltops in view of the meadows, as planned before. The
trail ring stays at 8.5 m, so the paths don't move.

### Order of work (each step shown in pictures before the next)

1. Fix today's arch bug, and add the floating check and test against today's ruins (small, at
   once).
   **Done, 2026-12-05.**
   - The arch: its stones are counted from the right-hand pillar, where the curve starts. A broken
     arch keeps only its springers.
   - Stones that met a window or door are cut to its edge, not dropped. Dropping them had left whole
     courses missing beside windows, with the wall above on air.
   - An opening whose head has fallen is open to the top (a breach).
   - Door and window heads sit on course lines, a lintel filling its course.
   - Floor slabs tipped a little still reach into the ground.
   - A last support pass (`settle()` in `world/ruins.js`) drops any stone nothing holds up, and the
     ivy and grass on nothing.
   - The test "ruins stand on their ground" makes 300 ruins on real sites. It finds none floating,
     and the laying rules leave under 1% of stones unheld. It fails with the support pass off.
     `tools/ruin-view.mjs PAINT=1` shows the unheld parts red.
2. Blueprint and masonry: two-faced walls with a core, quoins, jambs. Two types, tower house and
   chapel, each assembled from parts and in the styles above.
   **Done, 2026-12-05** (the buildings whole; not in the world yet).
   - `world/ruinplan.js` writes the plan: walls as runs, straight or round, on one course height,
     with their openings, gables, parapets and buttresses.
     - Tower house: 3 to 4 storeys, a door, slits low down, windows above (the hall's larger), a
       crenellated parapet. Maybe a round stair turret at a corner, a lower gabled wing, or a walled
       yard with a gate.
     - Chapel: a nave with gable ends and bays of windows. Maybe a chancel or an apse beyond an
       arch, a porch, a bell gable, buttresses.
     - Styles: rubble, coursed or cut stone; round or pointed arches; thick or thin walls; plain or
       framed windows (hood moulds, mullions); a string course of a second stone.
     - Made smaller until it fits within 7.5 m of the middle.
   - `world/masonry.js` lays the stones:
     - two faces and a core;
     - corners bonded, the walls taking turns course by course, with quoins;
     - jambs long and short, sills, lintels;
     - arches of wedge stones;
     - through-stones at the top;
     - merlons;
     - gables stepped under sloping coping;
     - buttresses set back as they rise.
     `supportOf` says exactly what holds each stone. These files are plain data, so they run
     without the game.
   - `buildingFor` in `world/ruins.js` draws the stones as boxes. The core is not drawn. Rubble sits
     short and uneven, with mortar behind it.
   - The test "buildings as they stood" lays 100 of each type and finds every stone held. All stay
     inside 7.5 m, and over 70 of each 100 look different. Of 400 numbers, 274 tower houses and 337
     chapels differ in parts or style.
     It also draws 24 on real ruin sites, turned and on their slopes, and finds no stone on air
     (the drawn check, `floatingParts`, compares boxes round each stone, so it is lenient).
   - What `supportOf` counts as holding, which step 3 will use to decide what falls:
     - a stone over an arch rests on the arch's back through the rubble spandrel, up to a course
       and a bit above it;
     - a stone cut round the arch's back rests on it.
   - Owed before they go in the world:
     - 4 quoins in 100 tower houses and 38 in 100 chapels rest on less than half their foot.
       (Fixed in step 3.)
     - No footprint for the player to bump into yet. (Done in step 3.)
   - `tools/ruin-view.mjs BUILD=1 TYPE=towerhouse|chapel` shows them; `TURN=deg` turns them.
   - Heavy for now: 11k to 36k triangles and 30 to 150 ms each. Step 6 builds them in parts over
     frames and gives Low a cheaper form.
3. Decay, the support pass, fallen stones, burial.
   **Done, 2026-12-05** (still not in the world).
   - `world/decay.js` ruins a building's stones at an age. `ageOf(plan)` gives each site 0.3 to 1.
     - **Weather:** each wall has a broken top line, lower and more ragged with age, with breaches
       cut into it. Stones above it go, and some near it. Half the gable ends and turrets stand
       taller than the walls between. Here and there a face stone drops out.
     - **Robbing:** facing taken 0.4 to 3 m up, in patches, dressed stone most. The core stays.
     - **Support pass:** `supportOf(plan, stones, { keep, half: true })`.
       - A stone needs any two of its three foot points (two ends, middle) on something; a lintel
         or sill needs both ends. So narrow stacks can stand: of 100 ruins of each type, the tallest
         piece under 0.8 m wide (away from corners) is about 2.5 m in the median ruin and up to
         6.3 m. Capped at 3 m since (see "After going live").
       - A stone may rest on an arch stone up to a course and 0.16 m below it (the spandrel).
       - A face stone also stands where the wall's core under it stands, so facing stays over a
         robbed hole.
       - An arch stands only whole (every wedge stone, both jambs). Otherwise only the springers
         stay, on a side whose jamb holds. A hood mould goes with its arch.
       - Gable coping stands as a chain up from the eaves, on steps under both ends and the middle.
   - `buildingFor` draws what is left:
     - The core shows where its face, the course over it or its neighbour is gone: a mortar
       block with a rough stone in it.
     - Fallen stone (up to 240 drawn) is thrown out from its face, farther the higher it fell,
       heaped where much landed. It never lands in a wall and stays inside the ring.
     - The ground has risen 0.05 to 0.6 m against the walls. Stones wholly under it are not drawn.
     - `blocks`: circles (radius at least 0.35 m) along the spans of wall whose low courses still
       stand. Door thresholds are cut out, so doors and breaches are ways through.
   - Laying fixes found on the way:
     - Gable corners above the eaves: the gable has the corner to itself, and no quoin there.
       (Those quoins were the "weak" stones step 2 owed.)
     - A pointed arch's keystone stands upright.
     - At least 7 stones to an arch (5 made near-square wedges, one drawn tipped 45 degrees).
     - Behind each arch stone an upright mortar block, set back, fills the spandrel up to the
       course above.
     - A tower house's turret goes on a corner away from its wing, yard and door (it had blocked
       a door to 0.47 m).
   - The test "buildings and their ruins" (replaces "buildings as they stood"):
     - 100 of each type: nothing unheld as built, by either rule, or as fallen at its own age.
     - Some arches standing at middle age, but not all.
     - 24 drawn on real sites, as built and fallen: nothing on air, checked against the true
       ground (not the 0.5 m grid stones are placed on). The drawn check is a looser box test,
       allowing a gap of 0.12 m, up to about 0.29 m in rough rubble; the exact rule above is the
       one that counts.
     - Every stone, standing or fallen, and every block inside 8.5 m.
     - Every door has at least 0.75 m clear between blocks (the player is 0.6 m wide).
     - Proved to catch: lifting the fallen stone 0.4 m makes it fail.
   - Numbers (60 of each type):
     | | age 0.3 | 0.5 | 0.7 | 0.9 |
     |---|---|---|---|---|
     | tower house stones left | 73% | 55% | 38% | 24% |
     | chapel stones left | 69% | 53% | 41% | 29% |
     | stones robbed (both) | 2 to 4% | 3 to 5% | 4 to 6% | 3 to 5% |
   - Cost (in the browser, checks off): a big rubble tower house takes about 200 ms intact and 100
     to 230 ms ruined, mostly making the stone boxes (about 35 µs each). Step 6 spreads this over
     frames.
   - Not done here: turf, plants, streaks (step 4). Robbing is light (2 to 6% of stones) and
     shows mostly as bare core low down.
4. Weathering and growth: turf crests, climbing ivy, streaks, bevels.
   **Done, 2026-12-05** (still not in the world).
   - `buildingFor` takes `turn` (how it will stand, so it knows north: -z in the world) and `low`.
   - **Stones**, painted by where each face looks (`tintW` in `world/ruins.js`):
     - darker low down, more with age (splash and damp), and mossy there;
     - moss on tops and, patchily, on faces turned north;
     - stained below sills, string courses and broken tops, fading downward, longer with age. Vertex
       colour gives a broad smear down the stones under the ledge, not thin streaks;
     - lichen (yellow-green, grey-white, a little orange) on some stones, mostly on tops and sunny
       faces.
   - **Edges worn**: face and dressed stones are drawn with bevelled edges, more with age and height;
     fallen stones most. The six faces stay where they were, so support is judged as before. A
     tilted fallen stone is judged by the box it was cut from and set deeper by its bevel.
   - **Turf** grows only where a top is open to the sky right through the wall and stone was laid on
     it once: not on a robbed hole in a face, not on a whole wall's coping, never at age 0. Grass and
     a few flowers grow on it.
   - **Ivy** roots at a wall's foot (not in a doorway), more often on the faces turned north. It
     climbs only while there is stone on that face, stepping round a gap once. It is thickest low down.
   - **A sapling** (elder or ash) grows now and then, only on the top of a wide old wall, with whole
     wall a metre each way under it. That is 3 in 120 buildings, and small (1 to 2 m).
   - **Grass** grows inside the walls and among the fallen stone.
   - **None of this in the desert yet:** sand drifts and the undercut go with step 5's desert
     versions.
   - The growth uses its own random numbers after everything else, so the ruin is the same as in
     step 3: what stands, what fell, where it lies and what blocks the way.
   - The test "buildings and their ruins" now also checks:
     - no tuft, sod or leaf on air (leaves within 0.2 m of a standing stone, grass on the true ground);
     - nothing green on a building as it stood or in the desert;
     - turf, ivy and stains present in the aged ones;
     - Low builds the same ruin with under 0.6 of the triangles.
     - Proved to catch: letting ivy climb where there is no wall fails it (242 leaves on air).
   - Cost (same buildings, age 0.6, checks off). Build times are full and Low timed in one page,
     alternating, median of five:

     | | step 3 | full | Low |
     |---|---|---|---|
     | big rubble tower house | 35k tris | 85k tris, 146 ms | 46k tris, 66 ms |
     | chapel | 19k tris | 53k tris, 55 ms | 26k tris, 27 ms |

     Most of the added triangles are the worn edges (44 triangles a stone in place of 12). They show
     only up close (a few metres); at 15 m full and Low look alike.
   - Checked: tower house 46 at age 0.45 is the same ruin as in step 3 (kept 1189, fell 662, robbed
     52, heaped 181, drawn 1039, blocks 61).
   - Not done here:
     - The stains are faint in full sun.
     - Up close, turf is a flat-topped sod with grass on it.
     - Ivy leaves are simple diamonds.
5. The other types, and the desert versions.
   **Done, 2026-12-05** (still not in the world).
   - Seven more types in `world/ruinplan.js`, nine in all. `planFor(variant, sandy)` with no type
     picks from the biome's list: plains `PLAINS_TYPES` (tower house, chapel, farmhouse, curtain
     wall, gatehouse, aqueduct, temple), desert `DESERT_TYPES` (temple, gateway, courtyard).
     - **Farmhouse:** a long low house with gable chimney stacks. Maybe a byre at one end, an
       outshut behind, a loft door, a second stack.
     - **Curtain wall:** a stretch of wall with a wall walk and parapet. Maybe round towers at its
       ends, a square corner tower, a gate.
     - **Gatehouse:** an arched passage through a block. Maybe drum towers either side, guard rooms,
       stubs of curtain wall.
     - **Aqueduct:** a row of piers and arches, a channel on top. Maybe a second tier, cutwaters, a
       parapet.
     - **Temple:** a stepped base with a ring of square piers under a lintel band. Maybe a walled
       cella inside, pediments at the ends.
     - **Gateway (desert):** two tall tapered pylons either side of a lower portal. Maybe rooms in
       the passage, flanking walls.
     - **Courtyard house (desert):** rooms round a yard. Maybe a portico of piers, a well.
   - New laying rules, all opt-in so the first two types are unchanged:
     - a chimney stack stands on a gable (`stack` on a run); decay keeps it taller than the wall;
     - a round tower closes on itself (`end: 'wrap'`); no opening may straddle the closing joint, so
       the joint sits where a wall meets the tower;
     - a run can lay its quoins after its openings (`quoinsLast`), so a temple's lintels are not cut
       short by its corner stones.
   - **Desert:** sandstone, no turf, moss or ivy.
     - Sand drifts against the walls, deepest on the side the wind comes from (west), only where
       there is wall, tapering where the wall ends or has a way through. They stay inside the ring
       and are checked for air like the grass. No grass grows in the desert.
     - The lowest courses are undercut (scoured back 0.03 to 0.1 m, more with age).
   - The test "buildings and their ruins" is now three tests, one per group of types (each well
     inside the 90 s limit: about 61, 63 and 47 s): tower house and chapel; farmhouse, curtain wall,
     gatehouse and aqueduct; temple, gateway and courtyard.
     - Each type in its own stone: the desert's sandy, the temple both.
     - 100 of each type: nothing unheld as built (either rule) or as fallen; inside 7.5 m; every
       expected part made; over 70 of 100 look different (over 55 for the temple and gateway, which
       have fewer parts to vary). Arch checks for the types that have arches.
     - 24 drawn on real sites per group: nothing on air, nothing green as built or in the desert.
     - Every way in at the ground, doors and arches alike, has 0.75 m clear between blocks.
     - The desert group has sand drifts on its aged ruins.
   - Numbers (100 of each type):

     | | looks | most stones left | fewest |
     |---|---|---|---|
     | tower house | 83 | 79% | 14% |
     | chapel | 93 | 74% | 16% |
     | farmhouse | 83 | 84% | 17% |
     | curtain wall | 76 | 90% | 9% |
     | gatehouse | 85 | 79% | 14% |
     | aqueduct | 85 | 78% | 9% |
     | temple | 63 | 64% | 14% |
     | gateway | 64 | 72% | 7% |
     | courtyard | 82 | 76% | 11% |

   - Cost, one of each, checks on: 20k to 69k triangles. A big gatehouse took about 400 ms and a
     curtain wall about 210 ms; the rest under 130 ms. Step 6 spreads it over frames.
   - Checked: tower house 46 at age 0.45 is the same ruin as before (kept 1189, fell 662, robbed 52,
     heaped 181, drawn 1039, blocks 61).
   - Not done here: narrow stacks are still uncapped (a gateway's pylon corner can stand alone).
6. Built a part per frame, the Low tier and the far outline; measured on the owner's machine.
   **Done, 2026-12-05** (the machinery; the buildings go into the world in step 7).
   - `buildingSteps` in `world/ruins.js` makes a building a little at a time: a generator that stops after each small
     piece of the work. Decay (`decaySteps`), the support pass (`supportSteps`, a course at a time) and the weathering
     are generators too. `buildingFor` (and `decay`, `supportOf`) run them to the end, so what is made is the same
     (tower house 46 checked again).
   - `world/landmarks.js` runs such jobs from its frame hook, up to 4 ms a frame, first come first served
     (`buildInFrames`). A kind with `steps(site, low)` in place of `unique(site)` is made this way: it stands when done.
     A job whose site is left behind is dropped. Tests can wait with `landmarksPending()` or finish them at once
     with `finishLandmarks()`.
   - **Far form:** each building also makes `outline`, what still stands as plain boxes 0.75 m along each wall in bands
     0.5 m high, so high windows and fallen middles still show. The lowest boxes reach 0.3 m into the ground. About
     300 to 750 triangles, with no stone texture. From 150 m (100 m on Low) the landmarks show it instead of the
     building, never both together. At 160 m the two look alike (the far form a little flatter in colour).
   - **Low:** a building is made Low (no worn edges, half the leaves and grass) when the graphics level is Low. Going
     to or from Low (Auto can step there by itself), those standing are made again, each standing as it was until
     its new one is ready (step 7).
   - Measured on the owner's machine (Intel Iris Xe, read from the graphics driver; 1920 x 1080), with
     `tools/ruin-cost.mjs`, everything in one page:
     - The game itself runs at 50 to 67 ms a frame on High and 33 ms on Low there.
     - **Slices:** warm, the longest is 4 to 8.5 ms (most often the stone mesh handed to three.js). The first building
       of a session (cold) has one slice of 20 to 27 ms. A big tower house takes 150 to 330 ms of work over 30 to 60
       frames (2 to 4 s), a temple 60 ms over 11 frames.
     - **Frames while building** (screen-rate frames): no worse than with nothing to build in 5 of 6 builds. One frame
       of 200 ms was seen once, during a curtain wall; I don't know its cause.
     - **Drawing one building 20 m off, filling much of the view** (mean frame time, 6 turns each):

       | graphics level | none | far form | Low form | full form |
       |---|---|---|---|---|
       | High | 43.9 ms | 44.0 ms | 45.3 ms | 45.6 ms |
       | Low | 21.1 ms | 20.7 ms | 21.8 ms | 24.7 ms |

       So a building costs about 1.5 ms on High, and the far form nothing that shows. On Low, the Low form saves about
       3 ms against the full one. The runs drift by a few ms, so these are rough. An earlier run with the frame rate
       uncapped showed the full form at about 9 ms. Uncapped frames come in uneven pairs (94 ms and 10 ms), so only
       their means can be used.
   - The tests check each drawn building's far form: under 3000 triangles, inside the ring, reaching into the ground,
     and as tall as what stands within 0.8 m. That check caught piers of narrow stones being left out; a band is now
     filled where its stones together cover half of it. The tower house and chapel test now takes about 69 s of its
     90 (the generators are a little slower than plain loops).
   - The blocks come only with the finished model, so for the 2 to 4 s a building is being made it does not block
     the way. Walking, it is done long before you reach it (it is begun 420 m off). Arriving within 80 m of one
     (travelling to a place), it is made at once instead (step 7).
7. Hilltop placement.
   **Done, 2026-12-05.** The buildings are in the world.
   - `KINDS.ruin` in `world/landmarks.js` now makes each site's building over frames: `siteBuilding` in
     `world/ruins.js`, its type from the biome's list by the site's number, turned as the site is, fitted to its ground,
     Low when the graphics are. The tests make them with the same call. The ruins before them (`ruinFor`) are kept
     on the next line, so going back is one line.
   - **On a rise:** of a ruin square's tries that pass its rule, the plains take the one with the least relief, less
     0.6 for each metre it stands above the ground 70 m about it (plus 0.6 for each metre below), up to 8 either way.
     The random tries are the same; only which one wins changes. The relief limit (6 m) still holds, so every site is
     still buildable. A weight of 1.0 gave the same sites near home: what limits it is which tries pass, not the weight.
   - Sites within 8 km of home, before and after: 143 and 143, none lost or added, nothing but ruins moved. Two ruins
     moved:
     - one from a hollow (2.9 m below the ground about it) to a rise 2.2 m up, 106 m away. That rise is just over the
       desert's edge, so it is now a sandstone building;
     - one from level ground to a rise 2.7 m up, 262 m away.
     Plains ruins on a rise of over 1 m: 2 of 8 before, 3 of 7 after. Two are still in hollows (0.9 and 4.3 m down):
     none of their tries was higher.
   - The test "ruins in the world":
     - the ruin sites near home made with `siteBuilding`: each of its biome's types, nothing on air;
     - in the game, the nearest made over several frames, then standing and blocking the way;
     - near it the building, all of it; 250 m off the far form; never both;
     - on Low made again, Low, its far form from 100 m;
     - one still being made is dropped when you go away, nothing left standing or queued;
     - going to Low, the old one stands until the new one is made;
     - arriving 30 m from one, it is there at once and blocks the way.
   - Fixed on the way: arriving beside a ruin found empty ground for 2 to 4 s, so within 80 m one is now made at once
     (a single hitch of 150 to 330 ms, at a moment of travel). Going to or from Low had made every standing ruin
     vanish until rebuilt; now each stays until its new one is ready.
   - Saved places keep where a place was, so a saved place at one of the two moved ruins now points 106 m or 262 m
     from it (the ruin is in view from there). Raising `WORLD_GEN` in `systems/save.js` would clear every player's
     places, map and waystones for this, so I left it.

### After going live (2026-12-06, the owner: "do it")

- **Narrow stacks capped at 3 m** (`capStacks` in `world/decay.js`, after the support pass). A stone above 3 m is
  taken when all of the following hold:
  - what is left of its wall at that course is under 0.75 m wide, where the wall was laid 1.5 m or wider;
  - it stays that narrow for 1.5 m or more down (a column, not a single stone left on a ragged top);
  - nothing wider stands on it (so not a pier still carrying wall);
  - it is not at a wall's end (corners are bonded) nor in a chimney stack.

  What it held falls with it (the support pass again). Gable peaks and merlons, laid narrow, are never taken. It uses
  no random numbers, so the rest of the ruin is the same; only the fallen stone drawn about it changes.
  - Of 900 (100 of each type), 56 changed, losing up to 14 stones each. Free narrow columns over 3 m: before, up to
    13.2 m (tower house), 7.8 (chapel), 7.4 (gateway); after, none over 3 m.
  - Tower house 46 is unchanged.
- **Hilltops, more spots:** a plains ruin whose first 10 tries found it a site looks at 10 more (`more` on the
  ruin kind in `core/shape.js`). The first 10 are the same, so nothing is added or lost, and the desert is untouched.
  (Plain `tries: 20` had also made 6 new ruin sites from squares where 10 tries found none, and moved a desert ruin
  493 m, so it was not used.)
  - Within 8 km of home: 143 sites before and after, none lost or added. Four plains ruins moved: from 4.3 m below
    the ground about them to 1.1 m above (113 m away), from 2.7 to 9.3 m above (201 m), from 0.8 to 2.1 m above
    (152 m), and from -0.9 to -0.8 m (53 m, flatter ground).
  - Plains ruins on a rise of over 1 m: 5 of 7 (3 of 7 before).
  - Saved places at those four now point 53 to 201 m from them.
- **Worn edges kept** in the full look (about 1.5 ms a frame on High; Low has none).

## Sources

- [Whiting, Ochsendorf, Durand 2009, Procedural modeling of structurally-sound masonry buildings](https://people.csail.mit.edu/ewhiting/resources/pubs/WhitingOchsendorfDurand-09.pdf)
- [Fita, Besuievsky, Patow, Tools for structural analysis and optimization of procedural masonry buildings (CEIG 2016)](https://diglib.eg.org/handle/10.2312/ceig20161322)
- [Fita et al., earthquake simulation for destroying ancient buildings (GCH 2018)](https://diglib.eg.org/bitstream/handle/10.2312/gch20181351/141-145.pdf)
- [Restoration challenges of ruined stone castles (roof loss, rubble core)](https://historyrise.com/article/restoration-challenges-of-ruined-stone-castles/)
- [University of York thesis on ruin damage (secondary damage: salvage of facing stone)](https://etheses.whiterose.ac.uk/11092/1/502972.pdf)
- [Ruins: the conservation and repair of masonry ruins (Ireland, 2010)](https://www.buildingsofireland.ie/app/uploads/2019/10/Ruins-The-Conservation-and-Repair-of-Masonary-Ruins-2010.pdf)
- [Historic England: soft capping](https://historicengland.org.uk/advice/technical-advice/monuments-and-sites/soft-capping)
- [Soft capping and ivy on ruined heritage (REF case study)](https://impact.ref.ac.uk/casestudies/CaseStudy.aspx?Id=3688)
- [Turf cappings at Reading Abbey](https://www.readingmuseum.org.uk/node/3986)
- [Norton Priory vault construction (surviving springers)](https://www.tracingthepast.org.uk/?p=2054)
- [Keynsham Abbey (stone robbing)](https://sanhs.org/keynshamabbey)
- [Bury St Edmunds, the stripped cores (Flickr photo)](https://flic.kr/photos/amthomson/46659565595)
- [Excavation records: wall collapse on the slope outside a wall (UCSD Library)](https://library.ucsd.edu/dc/object/bb6213143w)
