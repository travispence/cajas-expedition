# Wildlife guide

Run `npm start` and open [Wildlife](./?watch=wildlife). In a WebGL outing use **Tools → Wildlife** or **B**. On a phone, the guide and observation controls leave part of the landscape visible. In the Canvas preview use **Tools → Watch teals** for the shore camera.

- **Nearby** shows the nearest member of each species within 500 m, along with its activity and compass bearing. Choose a row to follow. If you return to the guide, that individual represents its species while in range. The meadow and lagoon visits let you follow distant animals without moving your hiker.
- Click or tap an animal in the landscape to follow it while watching or walking with a free pointer. Drag or use the arrow keys to orbit. Pinch, scroll or use **+** and **−** to zoom.
- **Species** looks beyond 500 m, offers placement when a species is absent and links to hummingbird, dragonfly and frog studies. A thumbnail opens the photograph and notes kept in this browser for that species.
- **Next** or **N** moves through the group. Open **Controls** to pick another individual, change the camera, pause or slow playback, or direct an action. Options follow the animal’s current activity and model. A successful action resumes paused wildlife. **Ignore me** suppresses reactions to your approach. It leaves interactions between animals active.
- **Camera** or **P** follows the same individual. The field notebook still requires a recognizable subject in the photograph. Photos distinguish placed animals from field encounters. Close the camera to keep watching. **Esc** closes the topmost tool, then returns you to the outing.
- **Nearby → Teal camera** opens a fixed view of the lagoon. In Free Explore near [Llaviucu](./?watch=llaviucu-lake), the camera uses the local flock off the south bank. Elsewhere it takes you to the bank at Toreadora. During an expedition, only the camera moves and the guided photograph at Unidas stays a separate task.

## Toreadora meadow

[Watch wildlife](./?watch=meadow) opens a close view of the same animals that appear beside the trail. **Next** cycles through the doe, fawn, buck and two rabbits as they load. Open **Controls** for slow motion and actions such as grooming or thumping. Use **Camera** to photograph them. **Esc** leaves the viewer. The hiker stays in place.

The encounter uses the bundled MIT-licensed threejs-procedural-animals rigs. Fixed seeds, age, sex and coat settings distinguish the deer. The rabbit is an illustrative adaptation of the library’s European rabbit with shorter ears, smaller proportions and a darker agouti coat. Its field notebook entry leaves the scientific name blank. The groupings, positions, reactions and timing are game choices. They do not document sightings or establish field identification.

Each group builds one member at a time, sharing its loading job with the journal. WebGL renders the closest animals with layered fur and simplifies distant coats. Through the field camera, the mammal nearest the centre can regain its moving eyes and fur as it fills the frame. Only one distant animal at a time receives these layers. The layer count depends on the graphics setting and mesh size. The software preview omits these mammals.


## Placing animals

Choose **Place** or **L**. Select a species, group size and minimum distance. The preview shows the bearing and distance to the first spot. The search starts ahead of you, widens around you, and checks mapped lagoons for swimmers and shorebirds. It avoids obstacles, unsuitable slopes, dense reeds and crowded patches. **Place and follow** starts an encounter once the whole group fits. A loaded group stays available in **Nearby** until removed or the game reloads.

- **Mixed grazing group** places two deer, two horses and three llamas together. Each species keeps its own herd.
- **[Bear and puya](./?watch=bear-puya)** follows a spectacled bear to a flowering puya. It rises, grips the stem, snaps it, sits and eats the top in six bites. The stump and fallen scraps remain. Use the field camera to photograph either subject.
- **Two bears, one patch** gives each bear a chance to claim a different plant. **Disturb** interrupts feeding and releases the claim.
- **Remove** affects the selected placed animal. **Reset placed** restores starting positions and the placed food supply. **Clear placed** leaves residents and their plants intact. Birds and land animals share a placement limit, initially eight.
- **Appearance** selects a model or coat before placement. **Lab settings** controls the placement limit, coat detail and model overlays. **Controls → Model and diagnostics** changes a live model or previews a self-contained glTF or GLB from this device. Preview files stay local. Imported models cannot earn a species identification.
- Resident land animals are configured in `data/fauna/roster.json`. These include deer and rabbits near Toreadora, deer and llamas near Luspa, and a bear with puyas at Mamamag. Setting `enabled` to false there omits those groups. Birds occupy suitable terrain cells. The lagoon flock uses its own shoreline tracks. Extra species in the model library are previews outside Cajas. The crow and eagle can take flight and land. Fish and sharks can swim, dart and leap. They appear at the surface because the lake model has no underwater view.

## Files

| File | Role |
| --- | --- |
| `js/fauna/species.js` | Species profiles: identity, diet, speeds, alert and flee distances (enter/exit), spacing, activity timings, bear feeding tuning |
| `js/fauna/brain.js` | State machine (idle, wander, graze, scan, forage, rest, approach, align, investigate, manipulate, feed, alert, flee, fly, manual) and terrain-following movement |
| `js/fauna/visuals.js` | Visual adapters: procedural library, glTF, articulated placeholder |
| `js/fauna/food.js` | Edible Puya: id, heart, approach points, food, reservation, visible condition |
| `js/habitat-cycle.js`, `js/plant-cuts.js` | Shared nectar, pollen, forage, midges, food and local moisture, plus cut roots and their recovery |
| `js/close-up/visits.js`, `js/flower-visitors.js` | Flower visits and reed patrols in the walking landscape |
| `js/habitat-lens.js`, `js/habitat-optics.js` | Camera framing, temporary showers, field readings and the last changed patch |
| `js/fauna/fauna.js` | Spawning, model swaps, presets, roster, debug markers, follow-camera interface |
| `js/fauna/placement.js` | Habitat, terrain, distance and spacing checks |
| `js/fauna/encounters.js` | Selection, group membership, playback and placement across animals |
| `js/wildlife.js`, `js/lagoon-wildlife.js` | Resident birds, staged flocks, lagoon tracks and individual reactions |
| `js/fauna/lab.js`, `wildlife.css` | Field guide, observation controls and model inspector |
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
- **Quaternius llama** uses the original CC0 glTF skeleton and clips under a generated fleece. The face, eye sockets and curved ears follow the same head and mouth anchors used by the camera. A shoulder, neck and head pose lowers the muzzle to grass height on level ground. It can miss short grass on uneven terrain.
- **glTF horse and llama** have no dedicated eating, running or lying clips. Grazing overlays a pose on the idle clip. Running speeds the walk up to 2.6× (about 1.6 m/s). Resting keeps the animal standing with the head lowered. They cannot paw at plants.
- **Edible puya:** the bear encounters and Mamamag use the supplied interactive flowering plant. Remaining food, damage and scraps belong to that plant. Wild scenery uses separate plant instances.

## Checking the guide

- Run `node --test experiments/flight/tests/wildlife-guide.test.mjs experiments/flight/tests/lagoon-wildlife.test.mjs` for group placement, spacing, interrupted loads, bird and herd reactions, individual selection, playback and shoreline encounters. Run `npm run test:wildlife` for the longer behaviour loops, feeding and reservation checks, model swaps, bird calls and frog chorus.
- The Wildlife cases in `tests/controls.browser.mjs` exercise a guided outing on a touch viewport, the camera and notebook, model changes, placement cleanup and the Canvas shore camera.
- In Chrome on the game terrain, two bears claimed separate puyas, finished eating and released them. Disturb also released an active claim. Other checks covered mixed grazing, sampling a local GLB, rejecting an external glTF dependency without replacing the animal, and the flight and surface previews. Long actions were checked by advancing the simulation clock.
- Touch testing used emulated viewports. Physical phones, hardware controllers and sustained frame rates on target devices remain unverified.
