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
- The animal keeps its identity during a model swap. Changing models during the authored meal stops the feeding pose, releases the reservation and leaves the broken plant in place. A model that fails to load leaves the animal on its current model and shows the error in the panel. **Try a local glTF / GLB** in the panel previews a file without saving it.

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

## Verified and not verified

- **Headless** (`validate-fauna.mjs`, passing): behaviour loops for all four animals, hiker approach → alert → flee → settle, the full bear sequence with mouth within 0.55 m of the heart and visible damage, interruption releasing the reservation, two bears never sharing a plant, stale reservations, remove and reset, model swaps keeping behaviour, a failed load keeping the model, and missing actions not offered.
- **Browser, real terrain:**
  - Library shaders compile after the patches.
  - The earlier rosette interaction remains available with the articulated test provider.
  - The grazing group spawned with correct providers and states.
  - The glTF horse's graze pose works.
  - One horse swapped glTF → procedural → articulated → glTF, keeping its state.
  - Two bears reserved different plants.
- **Not verified in the browser:** two bears finishing their feeding, a Disturb button press, flying and swimming catalog previews, the local-file preview, and frame-rate cost. The preview pane throttled to about 2 fps late in testing, so these ran only in the headless checks or not at all. On an M1 MacBook Air the cost is still unmeasured; in the pane, 12 animals added about 23 draw calls and about 2.5 ms of animal update per frame.
