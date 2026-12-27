# Llaviucu wildlife modeling plan

**Next build** · Give the Turquoise Jay a second usable branch and a short, believable hop between them. Then use the same branch system for a much heavier bird, the Andean Guan. The first ground-level encounter should be a small mouse emerging from cover beneath a fern.

[See the perched jay](../../experiments/flight/llaviucu/index.html?stop=jay) · [Walk Ruta 7](../../experiments/flight/?watch=montane) · [Inspect the current wildlife controls](../../experiments/flight/FAUNA.md)

## Where the animals belong

The main player now connects the [páramo and evergreen forest](../../experiments/flight/?watch=llaviucu-descent) to the [wet meadow and open water](../../experiments/flight/?watch=llaviucu-lake). Ruta 7 ends before the lake, where mapped paths continue around the banks. Use the [glide from Mamamag](../../experiments/flight/?watch=llaviucu-flight) to judge how animals read at a distance. Keep the upstream Mamamag outlet, the lake and the separate G12 moraine study distinct in captions, spawn rules and photo records. The staged jay remains in the G12 study.

The [ETAPA bird guide, Llaviucu section](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23) distinguishes forest birds from birds of Laguna Llaviucu. The guide supports the locality. Each perch, group size and animation proposed below is an artistic choice. Do not treat any of these encounters as a field sighting.

**How to read the counts** · GeoData Workbench’s `data/sources/nature/inaturalist-cajas.json` indexes the [Cajas park checklist](https://www.inaturalist.org/places/cajas-national-park-ec) as of 20 October 2026. Its license-filtered sample includes 287 species and 988 species-rank records. Counts below are records in that park-wide sample. The index carries no coordinates and cannot establish local abundance, seasonality, or an animal’s current location. Do not convert counts into spawn rates.

### Comparing models along the descent

Open [the hiker view](../../experiments/flight/?watch=llaviucu-descent&walkView=follow), choose **Follow trail** and pause near the distances below. The guide shows distance **remaining**. Press **G** for eye level and **P** for the field camera. The elevations are rounded samples of the game path. These are places to test a model, with no claim of a real animal at a particular spot.

| Distance left | Modeled elevation | What to check |
| ---: | ---: | --- |
| 4.83 km | 3,681 m | Check the open skyline and the hiker’s scale against tall tussocks. A dense band of canopy birds here would hide the change in habitat. |
| 4.05 km | 3,435 m | Compare a small hummingbird against flowering shrubs, grasses and open sky. Recheck its silhouette from the path as the background changes. |
| 3.74 km | 3,370 m | Try the jay on a side branch above the understory. Look for convincing foot contact and a clear view of the tail between branches. |
| 2.98 km | 3,269 m | Compare the guan on a stronger limb with the mouse under ferns. Walk into shade and back out to check how cover hides both animals. |
| 1.90 km | 3,189 m | At the river bend, check that low-flying birds clear the sedges. Keep open water distinct from the adjoining wet grass. |
| 0.30 km | 3,156 m | Watch how a future coot emerging from the fringe would read against reed shadows and reflections. |
| South bank | 3,146 m | Use the existing teal to check swimming, landing, occlusion, camera zoom and notebook entries. Fly back up the valley to check the transition to distant models. |

## First three encounters

### 1 · Turquoise Jay · *Cyanolyca turcosa*

**Built** · One staged, silent bird on the Llaviucu walk. The [jay models](../../experiments/flight/js/montane/jay.js) use the existing bird rig. A flexible neck keeps the mask and collar joined when the bird turns its head. The folded feathers follow the flanks, the tail adjusts and the toes stay on the branch. Its low perch gives the viewer a clear look. It is outside the free-roaming species list. Two park records.

The walk chooses the model from the projected length of a 32 cm bird. This accounts for the lens as well as the distance. All three versions use the same perch, time and head pivot.

| Projected length | Visible triangles | Detail |
| --- | ---: | --- |
| Under 56 px | 1,468 | Dark eye mask, pale crown, closed wing and tail outline |
| 56 to under 180 px | 4,268 | Three rows of folded feathers, eye highlights and bent toes |
| 180 px and above | 35,776 | Fine collar margin, pupils, individual vanes and curled toes |

**Next** · Keep the profile readable under backlighting. Animate a weight shift, two-foot push, short arc and tail correction on landing. Add an open-wing pose before introducing longer flights. Use a pair in the middle canopy with staggered movements. The second bird should sometimes remain hidden. Start with a scripted observation, then test less predictable encounters.

**Ready when** · The head can turn without separating the collar, the toes land on wood from both camera angles and a cut tree releases both reservations. Retain the pale crown and dark mask at a distance. Compare the [Sibundoy field guide, Corvidae](https://www.birds.cornell.edu/latam/wp-content/uploads/2023/09/Aves-de-sibundoy-2014-1.pdf#page=280) and [Peru Aves](https://www.peruaves.org/corvidae/turquoise-jay-cyanolyca-turcosa/) for appearance and canopy use.

### 2 · Andean Guan · *Penelope montagnii*

**Why here** · ETAPA describes a large forest bird that visitors often hear before they see it. Three park records. The [guide’s guan account](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=8) gives a length of 53–59 cm. Start with a 56 cm study.

**Build** · Broad torso, long tail, articulated neck and sturdy feet on a thick fork. Start partly obscured in mature woodland. Have the guan take two deliberate steps, reach for a fruit, pause, then glide into cover when approached. Let branch motion give away its position. Reserve a perch with room for the whole tail and both wingtips.

**Ready when** · A player on the trail can distinguish the bird’s outline through crown gaps, a zoomed camera sees the bill meet the fruit, and an escape clears the next trunk. Keep the fruit interaction idle until a visible food source is available.

### 3 · Forest-floor mouse · *Akodon mollis* as reported in the survey

**Why here** · [Nivelo Villavicencio and Rivera Merchán, table 1](https://dspace.uazuay.edu.ec/bitstream/datos/3260/1/10034.pdf#page=25) record this mouse in both Llaviucu and Mazán in 2012. It is absent from the filtered Workbench index. Verify the current taxonomic treatment and proportions against a specimen account before applying a species label in the game.

**Build** · Model a small continuous body with flexible spine, rounded ears, whiskers, separately posed paws and a segmented tail. Use a near-ground study camera. Place two shelter points under roots, with an exposed strip of leaf litter between them. Animate a nose twitch, a brief crossing and a retreat at the hiker’s approach.

**Ready when** · The mouse remains true to scale, all four paws meet sloping terrain, its tail clears sticks, and a fern can conceal it. Suppress the encounter if the destination loses its cover. Fade fine whiskers before simplifying the body.

## Next subjects by habitat

| Habitat and candidate | Park records | First modeling task and release constraint |
| --- | ---: | --- |
| Mature canopy · Gray-breasted Mountain-Toucan (*Andigena hypoglauca*) | 1 | Use a 45 cm silhouette, large hinged bill and counterbalancing tail. Stage a fruit pick and short glide on the upper branches. Test bill clearance through foliage. |
| Still perch · Masked Trogon (*Trogon personatus*) | 1 | Start at 25 cm with an upright torso and long hanging tail. Hold still, make a short feeding flight and return. ETAPA names Llaviucu but lists an upper elevation below the G12 walk. Verify the local elevation before placing residents. |
| Scrub edge · Rainbow Starfrontlet (*Coeligena iris*) | 1 | Make a new bill, crown and plumage profile. Reuse the hovering controls and test the bill against a real corolla. Verify the flower association before enabling pollen transfer. |
| Scrub edge · Tyrian Metaltail (*Metallura tyrianthina*) and Sapphire-vented Puffleg (*Eriocnemis luciani*) | 2 each | Build separate tail and leg silhouettes. Keep the existing Violet-throated Metaltail (*M. baroni*) identity and journal photos intact. Check species and habitat against the survey before assigning sites. |
| Lake fringe · Andean Coot (*Fulica ardesiaca*) | 3 | Start with a 41 cm dark, rounded body, frontal shield and lobed toes. Paddle out from the reeds, forage and turn back. Verify the foot cycle and the visible waterline against the fitted water surface. |
| Open lake · Andean Duck (*Oxyura ferruginea*) | 4 | Build a low profile and stiff raised tail. Animate a dive, underwater turn and resurfacing ripple. Check the whole dive corridor for depth, shore and reed collisions. |
| Open lake · Andean Teal (*Anas andium*) | 17 | In the main game, the [south shore](../../experiments/flight/?watch=llaviucu-lake) now uses the three existing teal model tiers, swimming, landings and wakes. The flock follows the player’s density setting. Its patrol location is illustrative. |

The [ETAPA species accounts](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=13) provide the canopy bird lengths and feeding behavior. [Universidad del Azuay, Universidad Verdad 63](https://www.uazuay.edu.ec/sites/default/files/public/publicaciones/UV-63.pdf#page=54) gives the hummingbird study context across forests. The proposed foraging actions and exact plants still need pairing checks.

**Park-wide research queue** · The Workbench also lists culpeo (*Lycalopex culpaeus*, 1), long-tailed weasel (*Neogale frenata*, 1) and *Pristimantis philipi* (4). Candidate studies are a fox crossing a gap, a weasel threading through roots and a rainfrog settling on a leaf. Confirm habitat, locality, proportions and any call identification before assigning them to a valley. Never use a genus-level recording as species evidence.

## Production and review

1. **Shape and scale.** Keep metres and Y-up, with the pose origin at the foot contact or waterline. Capture front, side and three-quarter views beside the hiker or a known plant. Check a neutral pose, a movement and a hidden subject. The [main player](../../experiments/flight/?watch=montane&walkView=follow) is the visual reference.
2. **Detail.** Start with the close study for a single subject. For birds, aim for fewer than 5,000 triangles in the moving group and 1,600 in software views, then profile on the target device. These are working targets inspired by the teal tiers. Share anatomy, markings and contact points. Preserve a recognizable silhouette when feathers or whiskers disappear. Use projected size so binoculars can restore detail.
3. **Placement.** Extend `world.perchesNear` and `js/wildlife.js` with branch thickness and clearance, reserving a real branch point. Use tree cover, ecosystem and elevation together. Exclude felled trees, paths and water from ground shelter. Keep the field walk deterministic. Test water birds with existing lake navigation before authoring any new lake.
4. **Integration.** Keep profiles and animation in `js/birds.js` separate from resident behavior. For mammals, follow the [fauna guide](../../experiments/flight/FAUNA.md) for visual providers, habitat placement and the roster. Promote a species only after journal identity, occlusion, observation, release and species-specific licensed audio have been checked. Preserve the distinction between a staged study and a free encounter.
5. **Verification.** Run `node --test experiments/flight/tests/montane.test.mjs` and `npm run test:wildlife`. Check the player under fog and direct sun, at walking distance and through the field camera. Check a reduced-motion profile and a narrow screen. Revisit the same seed after changing quality and cutting the supporting branch. Record missing references and credits before shipping a new model.
