# Llaviucu wildlife modeling plan

**On the trail** · [Watch the Turquoise Jays](../../experiments/flight/?watch=turquoise-jay), then follow the descent about 760 m to the [Andean Guan](../../experiments/flight/?watch=andean-guan). Both encounters use the same main game terrain. The first planned forest-floor encounter is a mouse beneath a fern.

[Compare the original jay study](../../experiments/flight/llaviucu/index.html?stop=jay) · [Walk the full descent](../../experiments/flight/?watch=llaviucu-descent) · [Inspect the wildlife controls](../../experiments/flight/FAUNA.md)

## Where the animals belong

The main player now connects the [páramo and evergreen forest](../../experiments/flight/?watch=llaviucu-descent) to the [wet meadow and open water](../../experiments/flight/?watch=llaviucu-lake). Ruta 7 ends before the lake, where mapped paths continue around the banks. Use the [glide from Mamamag](../../experiments/flight/?watch=llaviucu-flight) to judge how animals read at a distance. Keep the upstream Mamamag outlet, the lake and the separate G12 moraine study distinct in captions, spawn rules and photo records. The single perched jay in G12 shares its model with the pair on Ruta 7.

The [ETAPA bird guide, Llaviucu section](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23) distinguishes forest birds from birds of Laguna Llaviucu. The guide supports the locality. Each perch, group size and animation proposed below is an artistic choice. Do not treat any of these encounters as a field sighting.

**How to read the counts** · GeoData Workbench’s `data/sources/nature/inaturalist-cajas.json` indexes the [Cajas park checklist](https://www.inaturalist.org/places/cajas-national-park-ec) as of 20 October 2026. Its license-filtered sample includes 287 species and 988 species-rank records. Counts below are records in that park-wide sample. The index carries no coordinates and cannot establish local abundance, seasonality, or an animal’s current location. Do not convert counts into spawn rates.

### Comparing models along the descent

Open [the hiker view](../../experiments/flight/?watch=llaviucu-descent&walkView=follow), choose **Follow trail** and pause near the distances below. The guide shows distance **remaining**. Press **G** for eye level and **P** for the field camera. The elevations are rounded samples of the game path. These are places to test a model, with no claim of a real animal at a particular spot.

| Distance left | Modeled elevation | What to check |
| ---: | ---: | --- |
| 4.83 km | 3,681 m | Check the open skyline and the hiker’s scale against tall tussocks. A dense band of canopy birds here would hide the change in habitat. |
| 4.05 km | 3,435 m | Compare a small hummingbird against flowering shrubs, grasses and open sky. Recheck its silhouette from the path as the background changes. |
| 3.75 km | 3,371 m | Watch the lower jay on the right, then choose **Next** for the bird higher in the same tree. Compare both landings and check the tail against the canopy. |
| 2.98 km | 3,269 m | Look for the guan feeding on the left. Watch it glide to the tree on the right or pause to photograph it. |
| 1.90 km | 3,189 m | At the river bend, check that low-flying birds clear the sedges. Keep open water distinct from the adjoining wet grass. |
| 0.30 km | 3,156 m | Watch how a future coot emerging from the fringe would read against reed shadows and reflections. |
| South bank | 3,146 m | Use the existing teal to check swimming, landing, occlusion, camera zoom and notebook entries. Fly back up the valley to check the transition to distant models. |

## First three encounters

**Trail audio** · Click or tap in the game to start audio. Use the full soundscape under **Settings → Sound**. In WebGL, press **N** to watch an animal. In Canvas, listen from the trail. [Recording credits and edits](../../experiments/flight/DATA-SOURCES.md#llaviucu-bird-calls) cover both species.

### 1 · Turquoise Jay · *Cyanolyca turcosa*

**Built** · A pair on an Arrayán about 1.09 km into the main descent, plus the original single bird in the separate Llaviucu field walk. The [shared model](../../experiments/flight/js/montane/jay.js) uses the Expedition bird rig. A flexible neck keeps the mask and collar joined through head turns. Each bird in the [trail encounter](../../experiments/flight/js/montane/jay-encounter.js) holds its own limb with two footholds. They take turns crouching, pushing off, tucking their feet and correcting the tail as they land. The upper bird is partly concealed from the trail. Two park records.

**Approach** · The upper jay can notice a walker first. The lower bird glances toward the path a few metres later if it has finished hopping. Each holds the bearing briefly, then resumes scanning the canopy. **Ignore me** and reduced motion suppress the response. The game uses the walker’s position, so swinging the camera around a bird leaves it undisturbed.

**Try it** · Choose **Field walks → Woods & rocks → Down to Llaviucu → Turquoise Jays** or walk downhill until the guide reads 3.7 km remaining. Press **N** or choose **Watch Turquoise Jay** to pause the walk. **Next** switches birds. Under **Controls**, choose **Hop along branch** or press **1**. With reduced motion the birds wait for that command. **P** opens the camera and **C** takes a photograph. To spot the bird directly from the starting point, try **6×** without Watch. Return to the trail and choose **Follow trail** to continue.

WebGL chooses detail by the projected length of a 32 cm bird, so zooming brings back fine feathers. All three versions use the same perch, clock and head pivot. The Canvas preview uses the lightest mesh with a painted mask and supports photography from the trail. The Watch controls use WebGL.

| Projected length | Visible triangles | Detail |
| --- | ---: | --- |
| Under 56 px | 1,484 | Dark eye mask, pale crown, closed wing and tail outline |
| 56 to under 180 px | 4,296 | Three rows of folded feathers, eye highlights and bent toes |
| 180 px and above | 35,840 | Fine collar margin, pupils, individual vanes and curled toes |

**Next** · Add an open-wing pose and check the landing path before testing longer flights. Keep the pair local to the trail while testing other clear branches. The encounter stays outside the general spawning and placement lists.

**Listen** · The lower jay whistles and the upper bird answers from its own branch. In Watch, choose **Controls → Call** on either perched bird to start an exchange. Watch for the beak opening on each note. A walker who catches their attention can trigger a brief alarm. The game uses ten clips from four Azuay recordings by Niels Krabbe under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Listen to the [Río Paute whistles](https://xeno-canto.org/242483), [Cerro Quillotuñi replies](https://xeno-canto.org/242485), [Sural rasp](https://xeno-canto.org/242487) and [Sural alarm](https://xeno-canto.org/242488). The exchange between these two birds is staged.

**Checks** · Compare both grips in daylight, mist and low sun. Confirm that the toes meet wood and the black collar follows the head. Check the lower branch at every woodland quality. Removing the tree must clear both birds even during a hop. See the [Sibundoy field guide, Corvidae](https://www.birds.cornell.edu/latam/wp-content/uploads/2023/09/Aves-de-sibundoy-2014-1.pdf#page=280) and [Peru Aves](https://www.peruaves.org/corvidae/turquoise-jay-cyanolyca-turcosa/) for appearance and canopy use.

### 2 · Andean Guan · *Penelope montagnii*

**Built** · One [Andean Guan](../../experiments/flight/?watch=andean-guan) on a thick Arrayán fork at about 1.85 km along the main descent. Look left just before the path turns. The second tree stands across the path on the right, roughly 9 m from the feeding perch. The bird stays local to these trees. Removing either support clears the encounter until the wood returns.

**Field reference** · [ETAPA’s Cajas bird guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=8) describes a 53–59 cm forest bird that eats fruit and tender leaves. [Peru Aves](https://www.peruaves.org/cracidae/andean-guan-penelope-montagnii/) shows the dark plumage, fine pale streaks, red eye and hanging throat skin. The park sample has three records. The [56 cm model](../../experiments/flight/js/montane/guan.js) and its [two living perches](../../experiments/flight/js/montane/guan-perch.js) are original game geometry. The tree choice, berries, route across the trail and response distances are staged.

**Listen** · The guan calls between feeding visits. Choose **Controls → Call** while it rests to hear another of four phrases recorded by Gabriel Leite at Lago Llaviucu on 9 November 2024 ([XC949140](https://xeno-canto.org/949140), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)). The outbound flight has two soft wingbeats and a landing sound. Select **Golden hour**, then **Return to fruit** to hear the display wing rattle recorded in Tungurahua by Niels Krabbe ([XC238789](https://xeno-canto.org/238789), [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)). [Birds of Bolivia](https://birdsofbolivia.org/species-fact-sheets-2/guans-and-chachalacas-pavas-y-afines/penelope-montagnii/) describes the display. Its timing and flight path here are game choices.

**Watch it** · Choose **Field walks → Woods & rocks → Down to Llaviucu → Andean Guan**. To approach on foot, continue about 760 m downhill from the jay start. Look for the low branch at **3.0 km to Llaviucu**. With ordinary motion enabled, a walker can see the guan take two steps to a berry, swallow and launch toward the other side. Faster approaches can interrupt foraging. **Ignore me** prevents the approach response. Reduced motion leaves feeding and flight to the player.

**Try it** · Press **N** or choose **Watch Andean Guan**, then **Controls**. **Pick a berry** uses one of three reachable fruits. **Glide to cover** sends the guan to the other tree. You can queue the glide during feeding. **Return to fruit** brings the same bird back. Leave the grove and revisit to reset the fruit. **P** opens the camera and **C** saves a photograph. Close Watch and choose **Follow trail** to continue. In the Canvas preview, use the camera at **6×** directly from the trail.

**Detail** · WebGL selects a mesh by projected body length. The distant bird and Canvas use 1,548 triangles, the middle view uses 4,804 and the close view uses 41,160, measured at rest. The feet, bill, neck and wing movements use the same [encounter clock](../../experiments/flight/js/montane/guan-encounter.js). The berry comes off its stem when the bill reaches it. The tail spreads to brake and the supporting branch flexes on landing.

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
