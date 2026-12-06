# Castles, windmills and the palace, laid stone by stone

The owner, 2026-12-06: "existing castle and windmill are also need rework as we did on ruins". The owner had just
been told the oasis palace looks like a mosque and is too plain. This plan reads "also" as yes to rebuilding the palace
the same way.

Today the castle, ice castle, windmill and palace (world/buildings.js) are plain boxes, cylinders and cones in flat
colours. The ruins next to them are laid stone by stone (docs/ruins.md), and the difference shows. This plan builds
the four buildings the way the ruins are built. Each step is shown in pictures and waits for the owner's word, as the
ruins did.

## Defaults (each can be changed by the owner)

- **The castles stand whole.** They are old and weathered: moss and drip stains, lichen, ivy on the shady faces. They
  are not ruined. A ruin's age drives both decay and weathering; for these buildings the two are split, with decay at
  0 and weathering at about 0.2 to 0.5.
- **What the mason cannot make is coded and set on the plan's wall tops:**
  - slate cones on the round towers, or battlements left open, by the castle's number;
  - the keep's roof, a flagpole and pennant;
  - timber gate doors;
  - lit windows at dusk;
  - the windmill's cap and sails.
- **The ice castle** is the same castle in pale stone, with snow on the merlons, ledges and roofs.
- **The windmill** is a stone tower mill. Its round tower narrows as it rises. It has a timber cap, four lattice sails
  that turn, a door and small windows. It is used on windmill sites and round meadow castles.
- **The palace** becomes a desert fortress-palace in sandstone, laid by the desert masonry:
  - walls with an arched arcade along the front;
  - short crenellated corner towers with wind-catchers, not slender domed towers;
  - one low dome;
  - about 1.5 times its current size;
  - the pool, the palms, and tents that have poles and draped cloth.
- **Nothing moves.** The sites, trails and rings stay as they are, so WORLD_GEN is not raised.

## What a castle costs (measured 2026-12-06, before any savings)

A rough castle, as it stands, from `planFor(v, false, 'castle', 20)`:

| | Tower house ruin | Castle, full | Castle, Low |
|---|---|---|---|
| Stones | 1,500–2,000 | 12,000–16,000 | same |
| Triangles | 50–78k | 420–570k | 310–390k |
| Building it | 0.1–0.2 s, over frames | 1.7–2.3 s, over frames | 1.4–2.1 s |
| Meshing, all in one frame | 30–65 ms | 380–670 ms (a hitch) | same |

None of its 12,000–16,000 stones floats or lacks support. It is too heavy as it is, so step 2 is about cost.

## Steps

1. **The castle plan (done, 2026-12-06; in the viewer only).**
   - A `castle` type in world/ruinplan.js:
     - a square of curtain walls with a round tower at each corner;
     - a gate through the south wall between two drum towers;
     - a tall keep inside against the north wall;
     - battlements all round, slits, and keep windows by storey.
   - `planFor` and `buildingSteps` take a `reach`: 7.5 m for ruins (unchanged), 20 m for a castle.
   - `tools/ruin-view.mjs BUILD=1 TYPE=castle REACH=20 AGE=0` shows it.
2. **Cost.** The targets:

   | Form | Triangles | Where it shows |
   |---|---|---|
   | Full | 250k or fewer | within 60 m |
   | Mid | 40k or fewer | 60 to 150 m, and always on Low |
   | Far | 3k or fewer | beyond 150 m |

   - **Full form:**
     - castles use the larger courses only (cut stone or coursed);
     - the inside faces of towers are not drawn where no door looks in;
     - the mesh is built in pieces of at most 60k triangles, a piece a frame, so there is no hitch.
   - **Mid form:** each wall is a slab with the stone texture, its battlements and openings cut, with no single
     stones. This is new; the ruins jump straight from stones to plain boxes.
   - **Far form:** built from the plan first, so something stands while the stones are laid. It has the roofs and the
     keep in their colours.
3. **Weathered but standing.** Decay and weathering are split. Moss, stains and lichen come by aspect. Ivy grows on
   the shady faces. A merlon is missing here and there. There is no turf on whole walls.
4. **The coded parts:** roofs, gate doors, a flag, lit windows, and the full, Low and far form of each.
5. **Castles that differ:**
   - round or square towers;
   - the keep's size and place;
   - a hall with a pitched roof in the yard, or a well;
   - sometimes a barbican before the gate;
   - the ruins' styles of masonry and arches.
6. **The ice castle:** pale stone and snow.
7. **The windmill:** the tower mill, its sails kept turning.
8. **The palace:** the sandstone fortress-palace.
9. **Into the world:**
   - landmarks.js makes them per site, as it does the ruins;
   - the blocks change (the castle's gate becomes a way in);
   - `heartSpots` and the explore test's castle spot are probed again;
   - tests are written.
   - The old `castle()`, `windmill()` and `oasisPalace()` stay in place until this step.
