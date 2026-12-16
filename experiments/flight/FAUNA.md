# Wildlife Lab: large animals in Flight World

## Toreadora meadow

[Watch wildlife](./?watch=meadow) opens a close view of the same animals that appear beside the trail. **Next** cycles through the doe, fawn, buck and two rabbits as they load. Open **Controls** for slow motion and actions such as grooming or thumping. Use **Camera** to photograph them. **Esc** leaves the viewer. The hiker stays in place.

The encounter uses the bundled MIT-licensed threejs-procedural-animals rigs. Fixed seeds, age, sex and coat settings distinguish the deer. The rabbit is an illustrative adaptation of the library’s European rabbit with shorter ears, smaller proportions and a darker agouti coat. Its field notebook entry leaves the scientific name blank. The groupings, positions, reactions and timing are game choices. They do not document sightings or establish field identification.

Each group builds one member at a time, sharing its loading job with the journal. WebGL renders the closest animals with layered fur and simplifies distant coats. The software preview omits these mammals.


## Wildlife Lab controls

Launch with `npm start`, open `http://127.0.0.1:8794/experiments/flight/?explore`, choose **Walk**, then **Tools → Lab** (or press <kbd>L</kbd>).

- **Mixed grazing group:** two deer, two horses (one procedural, one glTF) and three llamas about 42 m ahead.
- **Bear and Puya:** opens Follow on a spectacled bear approaching a flowering puya. It rises, grips the stem, snaps it, sits and eats the top in six bites. The stump and fallen scraps remain on the ground. Use the field camera to photograph either subject. The [direct encounter](./?watch=bear-puya) starts at Toreadora and uses WebGL.
- **Two bears, one patch:** two bears competing for the patch.
- **Spawn ahead** adds any species, including the procedural library's other 20 animals (flying ones circle and land; swimmers go to the nearest lake).
- The selected animal's card offers **Change model**, its actions (Find a Puya, Walk, Run, Graze, Sniff, Paw at plant, Alert, Rest, Disturb), **Follow** and **Remove**. Time controls, a population cap, quality and debug markers (labels, targets, mouth/paw/feet, bounds, reservations) are below. **Reset encounter** returns animals to their start and restores eaten Puya.
- The normal scene only gets animals listed in `data/fauna/roster.json` (deer and rabbits near Toreadora, deer and llamas near Luspa, a bear with Puya at Mamamag). Set `enabled` to false to turn them off.

## Files

| File | Role |
| --- | --- |
| `js/fauna/species.js` | Species profiles: identity, diet, speeds, alert and flee distances (enter/exit), spacing, activity timings, bear feeding tuning |
| `js/fauna/brain.js` | State machine (idle, wander, graze, scan, forage, rest, approach, align, investigate, manipulate, feed, alert, flee, fly, manual) and terrain-following movement |
| `js/fauna/visuals.js` | Visual adapters: procedural library, glTF, articulated placeholder |
| `js/fauna/local-model.js` | Single-file glTF and GLB previews, embedded resources and clip matching |
| `js/fauna/food.js` | Edible Puya: id, heart, approach points, food, reservation, visible condition |
| `js/fauna/fauna.js` | Spawning, model swaps, presets, roster, debug markers, follow-camera interface |
| `js/fauna/lab.js` | The Lab panel |
| `data/fauna/models.json` | Model providers per species |
| `validate-fauna.mjs` | Headless checks (`node experiments/flight/validate-fauna.mjs`) |
| `vendor-fauna.mjs` | Re-vendors the library, three.js addons and models |

## Replacing a model

Add a provider under the species in `data/fauna/models.json` and point `default` at it:

```json
"horse": { "default": "mine", "providers": { "mine": {
  "type": "gltf", "label": "My horse", "url": "models/MyHorse.glb",
  "scale": 0.33, "forward": "+z", "groundOffset": 0,
  "clips": { "idle": "Idle", "walk": "Walk", "walkSlow": "WalkSlow", "run": "Gallop", "graze": "Eat" },
  "clipSpeeds": { "Walk": 0.63, "WalkSlow": 0.43, "Gallop": 6 }, "maxTimeScale": 2.6,
  "poses": { "graze": { "Neck": [-1.0, 0, 0], "Head": [-0.4, 0, 0] } },
  "attachments": { "mouth": { "bone": "Head", "offset": [0, 1.86, 0.18] } },
  "missing": { "rest": "No lie-down clip." }
} } }
```

- `clips` maps semantic actions to the file's clip names. `clipSpeeds` is the travel speed (m/s) each clip is animated for, so playback matches movement without foot sliding.
- `poses` are bone rotations (radians, added on top of the clip) used when there is no clip. Actions with neither are reported as missing, never faked.
- `attachments` place the mouth (and paw) in a bone's local space; check them with the **Mouth, paw, feet** debug markers.
- Procedural providers take `species`, `variant`, `quality` and an `actions` map to the library's action names.
- The animal keeps its identity during a model swap. Changing models during the authored meal stops the feeding pose, releases the reservation and leaves the broken plant in place. A model that fails to load leaves the animal on its current model and shows the error in the panel. **Try a local glTF / GLB** in the panel previews one self-contained file without saving it. Embed buffers and images as base64 in JSON or use a GLB. External assets and separate sibling files are unsupported. Embedded object URLs are released after parsing.

## Sources and changes

- **threejs-procedural-animals** (MIT, Majid Manzarpour), commit c95ae49: deer, horse, bear and the catalog. Bare `'three'` imports rewritten to the local three.js, and shader patches for three.js r180 (the library targets r186): sun-light blocks guarded, `diffuseContribution` → `diffuseColor`, a `specularColorBlended` line removed. See `vendor/procedural-animals/VERSION`.
- **Quaternius, LowPoly Animated Farm Animal Pack** (CC0, 2018), Llama and Horse as converted to glTF in the three.js r180 manual. Unmodified; root translation is locked at load.
- **Spectacled bear and flowering puya** from the supplied `spectacled-bear-puya(1).zip`. The game uses the seed 7 adult male bake, species renderer, 1.35 m flowering GLB and the authored feeding and debris controllers. The Cajas wildlife system handles navigation, disturbance and recording observations.
- **three.js r180** GLTFLoader, BufferGeometryUtils and SkeletonUtils (MIT).
- Bear–Puya behaviour after WCS Ecuador's spectacled bear account and PLOS ONE 0314547 (not rechecked in detail). The flowering interaction uses the supplied *Puya clava-herculis* model and authored timings.

## Temporary artwork and missing actions

- **Spectacled bear:** the default is the supplied adult male with its baked mesh, skeleton, cream face markings and shell fur. The articulated model remains available for comparison.
- **glTF horse and llama:** no eat, run or lie clips. Grazing holds the head as low as the rig allows (muzzle about 0.8 m up), running is the walk sped up to 2.6× (about 1.6 m/s), and resting is standing with the head lowered. They cannot paw at plants.
- **Edible puya:** the Lab and Mamamag use the supplied interactive flowering plant. Remaining food, damage and scraps belong to that plant. Wild scenery uses separate plant instances.

## Browser checks on 16 December 2026

Run `npm test` from the repository root for the animal checks and regression tests. For the interactive checks start the server, open [the WebGL encounter](./?watch=bear-puya), leave Follow with Esc, open the Lab with L and remove existing Lab animals. These checks used a real map and rigs in desktop Chrome.

- Choose **Animals ignore me**, spawn a procedural horse, press **Walk** and pause. Type the start of “Animated” in the selector, wait through several telemetry refreshes, then Tab and Enter. The choice and focus held for 42 frames. Cycling through the Quaternius, articulated, procedural and local versions preserved the same ID, position, manual walk and goal. Arrow keys also moved selection between animals. Empty fields were absent. The panel and model controls fit at 320 and 390 CSS px.
- Package the bundled horse as one GLB or embed its buffer as base64 in JSON. Both loaded. Invalid JSON and a glTF referring to a sibling binary kept the previous visual. Reset retained the local file for this session. The page policy was unchanged.
- Enable **State labels**, **Targets** and **Food reservations**, then choose **Two bears, one patch** and follow the first. Both went through approach, inspection, grasp, bend, break, lift, sit, eat and finish. Each depleted its own puya. Neither occupied the other's plant. After reset, Disturb freed the first plant. The other bear preferred its own and the original claimant took the released plant again. The isolated one-plant test in `tests/wildlife-lab.test.mjs` proves transfer to a different bear.
- The default bear has a recognizable face, textured fur and jointed feeding gestures. The articulated fallback reads as simple hinged shapes. Both glTF grazers lowered their heads without reaching ground level, ran with a faster walk and rested upright. The Lab marks these substitutes.
- A fish placed 106.06 m away read **106 m**. In 187 samples it stayed over water, moved about 14 m from the spawn and reached 1.86 m/s. Before the fix it stayed in place for the full 34-second observation. The terrain has no lake bed below the visible surface. The catalog rig uses a simulated 4 m column inside the existing shoreline. Its visible body and Follow target track the waterline of the opaque shader. This depth is illustrative and the map data is unchanged.
- An eagle reached 10.31 m above terrain and returned to zero clearance. The ordinary roster stayed at 50 birds, with 16–21 visible. The nearby set included feeding, swimming, preening, perching and flight. The catalog examples do not enter the regular roster.

| Rising at the reserved plant | Feeding on the detached flower |
| --- | --- |
| ![Bear reaching at the red target ring](../../docs/gameplay/wildlife-lab/puya-rise.jpg) | ![Bear eating with the target markers visible](../../docs/gameplay/wildlife-lab/puya-feed.jpg) |

### Warmed comparison

Apple M1 MacBook Air on power, 16 GB, Chrome 159 headless, Metal via ANGLE. Walk at Toreadora facing 205°, 1280 × 800 CSS px, fixed 1145 × 715 buffer, daylight, Performance rendering, low Lab quality, normal speed, no panel or markers. Keep the five regular mammals loaded. Set the Lab cap to 12 and add the mixed group twice for four deer, four horses and four llamas. The second group is capped. Keep the same camera and verify the number of animals before and after every interval.

Take 160 warm-up frames followed by 360 consecutive animation-frame intervals per row. Use the difference between successive `requestAnimationFrame` timestamps and read `window.cajasExplorer.getState().drawCalls` in the same callback. Take two consecutive populated samples and remove the Lab animals for the return baseline. The second run switches only the regular bird setting off before measuring, to reduce variation from birds moving in and out of view.

| Birds | Lab animals | Median ms | p95 ms | Worst ms | ≥66 ms | >100 ms | Median draws (range) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| On | 0 before | 33.3 | 50 | 66.8 | 1 | 0 | 648 (647–650) |
| On | 12 first | 33.2 | 33.4 | 50.1 | 0 | 0 | 643 (642–661) |
| On | 12 second | 33.2 | 33.4 | 50 | 0 | 0 | 684 (675–688) |
| On | 0 after | 16.7 | 33.4 | 100.1 | 8 | 1 | 653 (644–662) |
| Off | 0 before | 33.4 | 50 | 66.7 | 3 | 0 | 379 (379–379) |
| Off | 12 first | 33.3 | 33.4 | 50.1 | 0 | 0 | 416 (416–431) |
| Off | 12 second | 33.3 | 33.4 | 66.6 | 1 | 0 | 431 (431–431) |
| Off | 0 after | 33.2 | 33.4 | 66.6 | 1 | 0 | 409 (409–409) |

With ordinary birds off, median triangle counts rose from 4.75–4.76 million to 4.89–4.90 million. The last populated interval ended at 431 draw calls and the return baseline at 409. Both populated medians were 33.3 ms, within the spread of the baselines. With birds on, the rolling bird and vegetation counts varied and the single longest interval occurred after removal. These are descriptive frame intervals on a shared Mac. Scene streaming, browser scheduling and other desktop activity make a precise per-animal timing estimate unreliable.
