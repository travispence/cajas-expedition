# Exploring the lake shores

From a condor’s low pass, look for short green strips interrupted by blue water. Over Laguna Unidas, follow the protected bend down to its dry bank. On foot the strips resolve into individual reed clumps. Teal swim along the fringes and out through the clear water. The ordinary expedition and Free Explore use the same field. The player can choose any shore.

## Three places to try

| Lake | From the air | On foot and with the field camera |
| --- | --- | --- |
| Toreadora | Compare the exposed northwest bank (2.777211° S, 79.226111° W) with the reed fringe across the lake (2.781022° S, 79.221299° W). | **Tools → Watch teals** opens the bank camera. Start at 3×. For a crowded flock choose **Settings → Wildlife & sound → Teals per lagoon → 32**. If the flock moves out of frame, widen to 1×, click a swimmer to center it, then use 6×. |
| Unidas | The protected bend is at 2.771529° S, 79.217427° W. Fly about 50 m above the lake to see the gaps, then press **T** toward a dry bank to land and **T** again to walk. | From the Ruta 1 expedition overlook, enter Free Explore and walk about 59 m NNE (29°) to the bird observation bank. Face ENE (67°) and aim slightly down. A separate photograph through the guided **Photograph Unidas** objective advances the expedition. |
| Luspa | On the northwest inlet (2.801639° S, 79.264268° W), the low pass shows three separated clusters. The 130 m view shows a subtle, broken fringe. | In walking mode choose **Places → Luspa**. Walk about 49 m WNW (279°), face west (276°), and aim toward the near water at 6×. |

[Paired views from shore](shore-level.webp) · [Paired views from the air](from-the-air.webp) · [Photographs saved by the field camera](field-photos.webp)

## What stays in place

All 307 mapped lakes and their 11 island rings use the same placement rules. Lake outlines, water levels, fitted wet triangles and the terrain-derived dry-bank grade are geographic inputs. Three rays measure the extent of open water in front of the bank. Shorter fetch and a gentler grade favor reeds. The resulting shelter score is an estimate. Reed occupancy, height, clump shapes, foraging tracks and social spacing are artistic choices. The game has no surveyed reed boundaries, local wind exposure or bathymetry. [Geographic and artwork sources](../../../experiments/flight/DATA-SOURCES.md#shoreline-reeds)

Taller’s Taitachugo transect classified 12 of 17 image bins clearly. The fitted image agreed on 11 of those 12 but combined two reed runs and made the longest clear gap 144 pixels versus 72 in the photograph. This informed the spacing and silhouette review. The photo pixels have no reliable conversion into game metres. The new patch and stem geometry is procedural. The existing game imagery and Taller teal assets retain their original credits. [Taller inlet study at cb1dbf7](https://github.com/travispence/taller-del-paramo/blob/cb1dbf7824e3795fcb4abb2429297b1b2511e938/lab/inlet/transect-study.md) · [Taller teal group study](https://github.com/travispence/taller-del-paramo/blob/cb1dbf7824e3795fcb4abb2429297b1b2511e938/examples/wildlife/andean-teal/group-motion.mjs)

| Shore | Reed patches | Occupied shore length | Median clear run |
| --- | ---: | ---: | ---: |
| All mapped shores | 1,308 on 277 lakes | 5.01% of 245.78 km | 60.0 m |
| Toreadora | 25 | 8.43% | 53.7 m |
| Unidas | 5 | 3.99% | 153.8 m |
| Luspa | 17 | 2.59% | 147.7 m |

Coverage uses roughly 2 m samples along each closed ring and a minimum density of 0.12 within 3 m of its edge. Median clear runs apply to rings with vegetation. Wholly bare rings add 13.78 km. Sheltered pairs can be much closer. The measured Toreadora flock used a 13.25 m opening. On Unidas the tested birds used the clear ends of one local stand.

The first comparison showed conspicuous fans at walking height and isolated dots at 130 m. The final geometry uses finer upright stems, occasional warm seed heads and wider shore-aligned distant silhouettes. The exposed Toreadora control stays clear. The two detail levels and Canvas sample the same wet roots. At Unidas a real flight, perch, dismount, walk and saved return all recovered the same 23 clump positions. The condor perched 4.00 m from the stand.

## Flock replay

Six assigned lakes retain their teal populations. Some swimmers keep their open-water patrols. Others follow paths fitted to passable reed margins, briefly forage, and steer back out into open water. The game checks both neighbors and habitat at 60 Hz and uses the existing takeoff, flight and landing clips, call and field camera.

The default Toreadora pair (birds 3 and 4, zero-based IDs 2 and 3) was **7.903 mm apart at 30.000 s**, with headings 176.3° apart. At that same instant the same two birds were **4.618 m apart**. Both comparisons use a dry observer, the eight-bird setting and the same seed. [Recorded paths and reed opening](teal-tracks.png)

| Lake | Flock | Before, minimum pair | After, minimum pair | After, minimum among swimmers | Reed fringe → open water, before → after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Toreadora | 8 | 0.00790 m | 0.889 m | 0.889 m | 10 → 18 |
| Toreadora | 32 | 0.00416 m | 0.830 m | 0.830 m | 23 → 44 |
| Unidas | 8 | 0.00790 m | 1.300 m | 1.300 m | 0 → 19 |
| Unidas | 32 | 0.00416 m | 0.863 m | 0.871 m | 0 → 48 |
| Luspa | 8 | 0.00790 m | 0.817 m | 0.817 m | 0 → 26 |
| Luspa | 32 | 0.00416 m | 0.749 m | 0.749 m | 0 → 46 |

Each run lasted 180 simulated seconds. Distances are three-dimensional center-to-center distances between animation roots. All six finished with their full flock swimming. Across 1,246,703 wet swimming samples there were zero dry swimming samples, dense-reed entries or below-terrain samples. Birds in flight sometimes crossed above land. The pre-existing takeoff clip still has a roughly 0.69 m root-position change at the transition to flight in the crowded Unidas trace.

The before trajectories were also scored against the new reed field. With eight birds, median distance from a swimmer to the reed fringe fell from 7.54 to 3.22 m at Toreadora, 23.00 to 2.78 m at Unidas and 14.97 to 2.71 m at Luspa. All three sites produced recognized Andean teal photographs through the real shutter and gallery. The ordinary teal shot left the guided lake objective available.

## Rendering cost

| Device and view | Median frame interval, before → after | Other measurements |
| --- | --- | --- |
| Apple M1 Metal, desktop WebGL, 1120 × 720, Unidas at 50 m | 16.7 → 16.7 ms | 227 → 318 draws, 2,815,396 → 2,907,152 triangles, 1.2 → 1.9 ms median CPU submission. Zero teal drawn before, five after. |
| Apple M1, phone-sized Canvas, Luspa shore / low pass | About 16.6 ms on both builds | The extra raster work was 176 / 250 triangles. CPU render time rose by 1.3 / 0.7 ms. |
| Physical Pixel 7, Mali-G710, medium WebGL, Unidas on foot | 11.1 → 11.0 ms | 127 → 147 draws. Median CPU submission rose from 2.9 to 3.8 ms. |
| Same Pixel, Toreadora bank, 8 configured | 11.4 → 12.7 ms | P95 14.7 → 15.9 ms. Four birds drawn before, five after. |
| Same Pixel, Toreadora bank, 32 configured | 13.2 → 13.4 ms | P95 16.6 → 21.2 ms. Eighteen birds drawn before, fourteen after. |

Desktop held poses exclude skipped renders and include refresh pacing. The Pixel used a private hardware-accelerated Android WebView, 390 × 600 CSS pixels and a 487 × 750 drawing buffer, 25 warm-up renders and 100 timed renders per view. These are short whole-player measurements. Flock position and culling affect the number of birds drawn. The larger crowded-flock tail is visible on the phone. [Per-site poses, hardware, frame timings, counters and flock measurements](measurements.json)

## Exact replay

Use Node 22 or later. From the feature or merged checkout, create a separate baseline directory and a fresh evidence destination. The historical before-build is the parent of the shoreline work.

```sh
shore_run=$(mktemp -d)
mkdir "$shore_run/before"
git archive b5b24988760c2830372cd7e1cfea6d14ed4873fc | tar -x -C "$shore_run/before"

node tools/replay-shore-flock.mjs --root "$shore_run/before" --out "$shore_run/before-tracks"
node tools/replay-shore-flock.mjs --root . --out "$shore_run/after-tracks"
node tools/replay-shore-flock.mjs --root . --score "$shore_run/before-tracks/frames.ndjson.gz" --out "$shore_run/rescored"
node tools/replay-shore-flock.mjs --survey --out "$shore_run/shore-survey"
```

The flock runner writes the exact 30 s witness in `summary.json`, short paths around the crossing and reed openings in `xy.json`, and all frames in `frames.ndjson.gz`. Add `--case Toreadora:8` to replay just the reported pair. The survey writes all 307 lakes and ring-level gap totals to its summary.

Start both previews in the same shell. The commands below use a separate Playwright installation and a system Chrome. Remove the browser channel setting to use a Playwright-managed Chromium.

```sh
CAJAS_PORT=8941 node "$shore_run/before/start.mjs" &
before_preview=$!
CAJAS_PORT=8942 node start.mjs &
after_preview=$!
npm install --prefix "$shore_run/browser" playwright
export PLAYWRIGHT_MODULE="$shore_run/browser/node_modules/playwright"
export CAJAS_BROWSER_CHANNEL=chrome
before_url=http://127.0.0.1:8941/experiments/flight/
after_url=http://127.0.0.1:8942/experiments/flight/
views=luspa-inlet-shore,luspa-inlet-air,luspa-inlet-low,toreadora-shore,toreadora-air,toreadora-fringe-shore,unidas-inlet-shore,unidas-inlet-air,unidas-inlet-low

node tools/replay-shore-views.mjs --url "$before_url" --views "$views" --frames 36 --out "$shore_run/before-views"
node tools/replay-shore-views.mjs --url "$after_url" --views "$views" --frames 36 --out "$shore_run/after-views" --baseline "$shore_run/before-views/report.json"
for profile in phone canvas
do
  node tools/replay-shore-views.mjs --url "$before_url" --profile "$profile" --out "$shore_run/before-$profile"
  node tools/replay-shore-views.mjs --url "$after_url" --profile "$profile" --out "$shore_run/after-$profile" --baseline "$shore_run/before-$profile/report.json"
done
node tools/replay-shore-views.mjs --url "$before_url" --views unidas-inlet-low --frames 60 --out "$shore_run/unidas-before"
node tools/replay-shore-views.mjs --url "$after_url" --views unidas-inlet-low --frames 60 --min-teals 1 --baseline "$shore_run/unidas-before/report.json" --out "$shore_run/unidas-after"
node tools/replay-shore-photos.cjs --url "$before_url" --out "$shore_run/before-photos"
node tools/replay-shore-photos.cjs --url "$after_url" --out "$shore_run/after-photos"
node tools/replay-shore-return.mjs --url "$after_url" --out "$shore_run/unidas-return"
kill "$before_preview" "$after_preview"
```

The browser replays set legal starting poses in isolated sessions. The game supplies terrain, birds, camera, shutter, gallery, landing and saved return. The numerical flock replay advances the production simulation on the fitted world with rendering and audio disabled, so the same instant can be compared precisely.
