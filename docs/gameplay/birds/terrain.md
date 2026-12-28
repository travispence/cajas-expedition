# Birdwatching terrain and Guided Watch

A study site is a **simulated habitat choice** for finding a bird with the camera. The [ETAPA inventory](../ETAPA-BIRD-PLAN.csv) gives the guide order and historical evidence. The [game guide](../../../experiments/flight/js/avifauna/guide.js) records the altitude adjustments, sectors and regional associations. The [terrain sources](../../../experiments/flight/DATA-SOURCES.md) describe the landscape.

## Rebuild the watch locations

From the repository root, run the first command after changing terrain or habitat rules. The second performs a fresh survey and checks the saved result without writing it.

```sh
node experiments/flight/tools/birdwatch-sites.mjs
node experiments/flight/tools/birdwatch-sites.mjs --check
```

The [generator](../../../experiments/flight/tools/birdwatch-sites.mjs) reads local game data in a single Node process. Keep the existing [study-sites.js](../../../experiments/flight/js/avifauna/study-sites.js) in place when regenerating because the wildlife module imports it. Each row stores three pairs of 150 m grid indices in preference order. The key is the ETAPA checklist number. The Andean Condor (6) follows thermals. The Andean Guan (17) and Turquoise Jay (104) have their own trail encounters. The other 142 species use this grid.

1. Survey the same 25 seeded points per cell as ambient wildlife. Sample fitted terrain, lakes, rivers, land cover and modeled vegetation with the eastern valley and groves enabled.
2. Require at least one point in the bird's habitat that passes `fitsRange` during an active period. Use the first listed month for seasonal species and December for residents. Check nocturnal birds at dusk.
3. Favor an explicit guide association where `regionAt` identifies Llaviucu, Toreadora or Illincocha. A preference for cells with all eligible points in the region reduces ambiguous boundary cases. The [Illincocha catchment](illincocha-research.md) takes precedence over the broader Toreadora search area. Its field journal also offers precise in-game observation points at the lake.
4. Prefer cells with several usable points, appropriate cover and proximity to a named basin. Penalize the terrain boundary. Vary the ranking by species and cell and reduce the score of cells already chosen for earlier guide entries. Prefer backup cell centers at least 750 m apart, relaxing to 450 m and then 150 m when needed.

The Illincocha survey selected 142 distinct first choices. All 32 grid species with mapped guide associations have a first choice in that region. Only the Black-crowned Night-Heron needed backups closer than 750 m. Its three choices are all along Laguna Llaviucu.

These checks leave the actual perch, water clearance, camera sightline and nearby animals to the live simulation. The [ambient wildlife system](../../../experiments/flight/js/wildlife.js) gives one ordinary flock of the suggested species first use of its habitat in each of the 142 distinct first choices. This uses fewer than 1% of the surveyed cells. It replaces the usual selection for that habitat and still respects range, season, dusk, available cover and local population limits. Other cells keep the usual weighted selection. Opening the atlas has no effect on the population.

## Ambient population audit, 28 December 2026 UTC

Before adding the shortlist, a separate development run surveyed 20,904 cells on the 23,200 × 19,880 m game map. It used the terrain settings above, the regular hardware population limits, and a repeatable random sequence starting at seed 123. It skipped rendered terrain, rock and ridge geometry, plant textures and visible wild flora. Each 150 m cell was populated in isolation, without competing wildlife from adjacent cells. This measured which birds the simulation placed, not how often a walker would see them.

| Test | Species represented out of 142 |
| --- | ---: |
| At least one eligible habitat cell during an active period | 142 |
| Ambient population in December daylight | 131 |
| Combined with September dusk in cells suitable for seasonal or nocturnal birds | 139 |
| Separate direct search from suitable terrain using `wildlife.find` | 142 |

The Speckled Hummingbird (40), Powerful Woodpecker (66) and Smoky Bush-Tyrant (100) never appeared in either sampled population despite 88, 203 and 281 eligible cells respectively. The Black-crowned Night-Heron (5) had just seven eligible cells and the Spotted Sandpiper (19) had eleven. A failed roll in these samples cannot establish absence in other months or at other times.

After the three missing residents gained a home, a first-visit test found only 15 of the 142 terrain birds near their own first suggested areas. Giving every suggested species first use of its habitat brought this to 142 of 142 under the same test. Choosing suitable sites nearer the centre of the square put 142 of the 145 species within drawing distance on arrival, up from 77. The mean local population across the 145 visits went from 11.94 to 12.08 birds. The count excludes dedicated trail and thermal encounters.

In that run, the Black-tailed Trainbearer and the Brown-backed and Chestnut-bellied Chat-Tyrants were 46–65 m from the marker, beyond their initial drawing distance. Search the surrounding plants and perches. A bird within drawing distance can still be behind a branch or outside the camera's view.

An additional walking test applied the map boundary and `dryPoint` from [the player](../../../experiments/flight/js/app.js) to the first suggested positions. The game shifted 16 of the 144 fixed points by 25–150 m to find suitable footing. In both graphics modes, all 144 birds were present within 167 m of their respective walking positions. The farthest was an Andean Coot on open water. This sample excludes the mobile condor.

Repeating the walking test in Canvas with the computer's December date found 138 species across the daylight visits, including the condor. Golden light added the Black-crowned Night-Heron, White-throated Screech-Owl, Páramo Horned Owl, Rufous-banded Owl, Rufous-bellied Nighthawk and Band-winged Nightjar. Baird’s Sandpiper appeared during its simulated September–November window. These counts describe the simulation across separate visits.

Run the [watch validation](../../../experiments/flight/validate-birdwatch.mjs) with `--explore` to check the ordinary population on the Free Explore terrain. Repeat with `--explore --software` for the smaller Canvas budget. Each run starts a fresh population for every bird, at dusk for nocturnal species and in an active month for visitors. It found all 142 terrain birds within 180 m of the indicated centres, both Ruta 7 residents and a condor near a thermal. The same validation exercises all 145 guided studies separately, including woodpeckers during and after rain. The population check measures presence. Distance, vegetation and the player's approach can still affect visibility.

Rebuilding the shortlist repeats the habitat survey only. The original audit figures above describe that earlier run. The separate [camera test](../../../experiments/flight/tests/avifauna.browser.mjs) checks which birds the player can photograph through rendered foliage.
