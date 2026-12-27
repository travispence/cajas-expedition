# Vegetation replay

Measure the real game with Chrome and Playwright. A seed, camera rails and a simulation clock replace manual input in an isolated tab. The tool does not change a player's settings, saves, package or server. No test scene is substituted.

Use Node 22+ and the same version of Chrome on both runs. Start the local game with `npm start` from the repository root. Make the Playwright module available to Node or set `PLAYWRIGHT_MODULE` to its absolute path. Set `CAJAS_BROWSER_CHANNEL=chrome` for installed Chrome. Use the same AC power and display settings. Close other game tabs and avoid running two replay jobs at once. Check the GPU in `run.json`. A software WebGL implementation measures a very different workload.

```sh
export CAJAS_BROWSER_CHANNEL=chrome
bench=tools/vegetation/benchmark.mjs
node "$bench" --out run/motion --mode route --frames 180 --warm 60 --repeat 3
node "$bench" --out run/probe --mode probe --frames 180 --warm 45 --repeat 1
node "$bench" --out run/visibility --mode audit
node "$bench" --out run/pairs --mode route --strategy paired --routes grass,grove,storm,flight,rock,shore --repeat 2 --warm 36 --frames 114
node "$bench" --out run/load --mode pressure --frames 90 --warm 26 --repeat 2 --density 1,4,0.5,2,8,1.5,6,3,10 --layers all,meadow,tussock,flower,puya,shrub,cushion,wood,shore,understory,sedge,taller
node "$bench" --out run/count --mode count --frames 90 --warm 26 --repeat 2 --density 1,4,0.5,2,8,1.5,6,3,10 --layers all,meadow,tussock,flower,puya,shrub,cushion,wood,shore,understory,sedge,taller
node tools/vegetation/report.mjs --route run/motion --probe run/probe \
  --audit run/visibility --paired run/pairs --pressure run/load --count run/count --out run/report
```

### Two builds in one command

Start the reference player on a second loopback port, for example with `CAJAS_PORT=8796 node start.mjs` in a separate checkout. The candidate defaults to port 8794. After both servers are ready, run the comparison from the candidate checkout.

```sh
npm run compare:vegetation -- --out run/quick --original http://127.0.0.1:8796/experiments/flight/
```

Open `run/quick/viewer/index.html`. The quick check compares grassland and low flight using two passes in opposite order, paired stills and distance measurements. For both the archived player and the measured redesign, use the local replay kit and the ports in its guide.

| Option | Workload |
| --- | --- |
| `--scope routes` | 17 moving views, the original, original planting on the new renderer and five presets, four repeats, diagnostic passes and shadow controls |
| `--scope full` | Everything above plus distance scans at 30, 45 and 60 steps per second through 450 m/s, 220 timed loads and 220 separate visibility counts on each of the original, base-density and High configurations |
| `--scope extended` | The complete comparison with eight moving repeats and four interleaved trials at every load. Each mixed trial measures 450 frames and each individual layer measures 120. Budget several hours. |
| `--dry-run` | Show every step and parameter without launching a browser |
| `--resume` | Verify the recorded plan and keep completed steps. Use the exact same source trees, output folder and options. |
| `--max-load 8` | Optional on macOS and Linux. Repeat a serial block when the one-minute system load exceeds the chosen ceiling. This covers the moving study and the extended pressure runs. |
| `--referencePolicy high` | Compare the next revision against this renderer on High. The default `stock` also works with the pre-overhaul game. |
| `--machine "model and OS"` | Add a hardware description to the offline report |

Use `--url` to override the candidate address. Supply an absolute path for `PLAYWRIGHT_MODULE` when Playwright is outside the project. These runs create many files. Keep their output in a separate working folder. The full comparison is designed for an unattended session with power connected. Always inspect the order log and check whether other work competed for the CPU or GPU.

### Individual passes

Each folder contains the browser, GL capabilities, settings, errors and timestamps in `run.json`, plus the raw intervals, CPU and available GPU samples or diagnostic passes in each scene file. Use a fresh output folder. `--routes grass,flight` restricts any pass. Keep route order identical for comparisons. For a quick visual check use `--mode pilot`. To record stepped frames for inspection use `--mode capture --repeat 1`. Captures never supply performance data.

### Longer routes and live plant controls

* For a continuous 30-second traversal at 60 simulated steps per second use `--mode route --routes grass,grove,glide --frames 1800 --legs 10 --warm 60 --repeat 2`. Each leg takes 180 steps. The camera travels backwards on alternate legs, without another scene setup. Set `--frames 1200 --legs 10 --routes boost` to cover the 900 m ridge in two simulated seconds per crossing. The timed rate comes from actual browser intervals. Returning over a patch can reuse cached sites.
* Use `--plantScale 1.5` on the new renderer to move the five expandable in-game density sliders together. These are fine grass, tussocks, flowers, wet margins and understory. Choose 0.05 to 2 in 0.05 increments. The remaining layers stay at their preset values. Use the same scale for the moving and audit runs. The untouched player has no equivalent setting. The multiplier on a pressure pass applies to a different workload.
* For example, a four-pass fixed-view test with `serial.mjs` can use `--mode pressure --routes grass --layers all --density 1,4,0.5,2,8,1.5,6,3,10 --passes 4 --repeat 1 --mirror-loads --frames 450 --warm 60`. The first two passes reverse build order. The next pair also reverses load order. A multiple of four passes completes each cycle.

### Repeating the comparison

The scene tier (`--quality`) and plant policy are separate. `high` is the default scene. `medium` starts from the standard Auto preferences, fixes the scene at its middle tier before measurement and disables adaptation. Use `--policy balanced` to test the usual desktop opening on that tier. For a smaller desktop workload try `--quality low --policy low --width 960 --height 540`. Low and medium respect the game's buffer limits. Verify `device.resolution` before comparing runs. Smaller desktop buffers cannot predict phone performance.

Pick a rendering policy with `--policy`. The default is `high`. Use the same policy on every pass that feeds a single report.

| Policy | What it tests |
| --- | --- |
| `stock` | Original seed density on the new renderer, including its new LOD and culling. Also use this option on the archived original build, which has no density switch. |
| `low`, `balanced`, `high`, `ultra`, `photo` | The five plant presets, independent of the fixed graphics setting. `ultra` is labelled Cinematic in the player. |

The default set includes 13 representative views. Include the speed and bank checks with the route list below. The two pressure passes take the same route, layer and density arguments. A single combined load applies to grass, grove, shore, flight, storm and rock. Each isolated load runs at a pose where the category is present.

```sh
routes=grass,macro,grove,shore,flight,vista,storm,browse,taller,mire,rock,slope,glade,sprint,glide,boost,stream
layers=all,meadow,tussock,tuft,flower,puya,shrub,cushion,wood,shore,understory,sedge,rush,taller
for mode in pressure count
do
  node "$bench" --mode "$mode" --policy high --out "run/expanded-$mode" \
    --routes "$routes" --layers "$layers" --density 1,4,0.5,2,8,1.5,6,3,10 --repeat 2 --warm 26 --frames 90
done
node "$bench" --mode transition --routes sprint,glide,boost --out run/distance --policy high --frames 180 --repeat 1 --warm 32
node "$bench" --mode transition --routes boost --out run/fast --policy high --hz 30 --frames 60 --repeat 1 --warm 16
```

* `tussock` measures the whole mixed ground batch, including the five types in its atlas. `tuft` isolates straw and green plants plus dedicated tussock geometry. `puya` includes the near rosettes. `shore` measures shoreline and aquatic batches. `sedge` and `rush` isolate bank sedges at the rocky shore and stream. Static meshes stay at their actual cost. The category trials overlap and cannot be added.
* The three speed routes cover 148.5, 360 and 900 metres. At 180 frames they simulate 49.5, 120 and 300 m/s. These are nominal speeds over the full sequence duration, including the first frame at the starting point. `transition` accepts `--hz` at 30, 45 or 60 (default). This sets the simulation clock on an untimed readback pass. Use 90, 135 or 180 frames respectively for the three-second crossing, with 16, 24 or 32 warm-up steps. To cover 900 m in two seconds (450 m/s), set the frame count to twice the clock rate. Compare only matched rates and lengths.
* `transition` tracks world samples projected through the actual camera in 5 m distance bins. It records mean luma, local contrast (standard deviation in a 5 × 5 window), changes between adjacent frames and the fraction of jumps above 12 luma levels. These indicate texture falloff and temporal changes. Occlusion and parallax still count. Readback adds overhead, so keep these passes separate from timing. The comparison writes `distance.csv` with the steepest falloff between adjacent 15 m bands across 60–450 m. Both bands require all three 5 m bins and at least 200 projected samples each. Read the curve as well as this peak. Changes in habitat and slope affect the result.
* Use `--resume` on an interrupted pressure or count pass with the same options, server and source. The runner checks the browser, device and configuration. It cannot verify the source on disk. `report.mjs` rejects incomplete files and mismatched count passes.
* `--reference http://127.0.0.1:8796/experiments/flight/ --referencePolicy stock` alternates two local builds within a timing run. Use an even `--repeat` of at least two. This holds **two** renderers in memory. Check swap and thermal conditions. On constrained devices run one build at a time, in both orders, and repeat a control. Retain each run separately.
* To reproduce the capture, use `--mode capture --frames 132 --repeat 1 --warm 48 --width 1600 --height 900` for the ground views. Use 180 frames at 1280 × 720 for the three speed routes. The files represent fixed steps, independent of interactive FPS.

### Counterbalancing with one browser

For a loaded or memory-constrained machine, use smaller blocks and reverse the order on a second pass. Every block starts a fresh isolated browser and closes it before starting the next one. Keep both servers running with the same data.

```sh
node tools/vegetation/serial.mjs --out run/matched \
  --original http://127.0.0.1:8796/experiments/flight/ \
  --url http://127.0.0.1:8794/experiments/flight/ \
  --builds original,high,stock,photo --block 4 --passes 2 --repeat 2 \
  --routes grass,macro,grove,shore,flight,vista,storm,browse,taller,mire,rock,slope,glade,sprint,glide,boost,stream
```

Only `original` uses the first server. `stock` selects the original seed density on the new renderer. Use any combination of two or more policies. Each route receives `passes × repeat` measured repetitions with a fresh warm-up before each. The first policy rotates with each block. Every second pass mirrors the order within each block. The last block may be shorter. The combined `original/`, `high/` and other policy folders are direct inputs to `report.mjs --route`. Apply the same order to `--mode pressure` with the chosen layers and loads. Depth and overdraw passes still run separately.

`order.json` records the chronology, times and operating system load averages. `parts/` keeps uncombined results. Inspect these to identify periods of contention. A load average alone does not measure GPU contention, temperature or throttling. The tool rejects incomplete sets, changed viewpoints, mismatched hardware within a series and inconsistent pressure workload counts. It pools individual intervals across passes.

If a serial run stops, repeat the same command with `--resume`. The runner verifies `request.json` and the finished blocks, then restarts an incomplete block in a new folder. A completed comparison can be rebuilt from those blocks without launching Chrome. Keep both source trees unchanged. The runner checks server addresses and measurement settings but cannot verify the contents behind a URL.

For a shared computer, decide on a ceiling **before** measuring. Add `--max-load N` to `serial.mjs` or `study.mjs`. The number is the host's one-minute load average, which includes the browser itself. Use the normal load during a trial and the number of logical CPU cores as guides. The value 8 is an example. There is no ceiling by default.

The runner waits in 10-second steps before starting a block if the load is too high. It samples the load every five seconds and at the end. A block that crosses the ceiling is preserved under `parts/` with its samples in `order.json` under `rejected`. Its replacement uses the same browser settings, camera, warm-up, density order and build order. The choice uses only host load, independent of the measured frame times. If the ceiling is too low, stop with Ctrl+C and use a new output directory for a different ceiling. Averages can miss brief interruptions and cannot distinguish browser work from other activity.

### Moving results

The camera travels a measured distance over a set number of steps in `routes.mjs`. It crosses the same ground at different refresh rates. Each timed step advances the game clock by 1/60 s. The separate distance readback can use a different simulation rate. Normal rendering, terrain, water, plant interactions, material loads, animation and culling still run. Adaptive quality is disabled. Use the fixed default 1280 × 720, device pixel ratio 1, seed 2611, high graphics, 28 km view and 2 km forest for comparisons. Larger resolutions require separate results. A midway PNG and camera transform accompany each route.

* **Interval** measures the difference between consecutive requestAnimationFrame timestamps. FPS is 1000 divided by their mean in milliseconds. The 1% low inverts the mean of the slowest 1%, rounded up to a full frame. Percentiles use nearest ranks. Frame times include browser pacing. A 60 Hz ceiling can hide real differences in draw cost.
* **CPU** measures elapsed main-thread time inside the game's animation function including WebGL submission and potential stalls. **GPU** uses asynchronous EXT_disjoint_timer_query_webgl2 around the same work where available. Disjoint or missing samples are omitted. Blank GPU values mean unavailable. CPU and GPU overlap.
* **Probe** repeats the path with JS and GL counters enabled. It reports buffer updates, transfers by plant type, individual streaming calls, shader links, API waits and allocations. Function timings are inclusive so nested calls must not be summed. Loaded geometry and instance bytes refer to unique backing buffers for the source and display meshes. GPU storage estimates use observed allocation sizes, mip levels and formats. They omit driver overhead, private copies, renderbuffers and browser caches. The material texture inventory estimates RGBA8 storage and excludes maps supplied only through uniforms.
* **Shaders** distinguish linked programs in the renderer from programs actually used for vegetation on the main camera and material changes across the render passes. Program counts depend on the path taken before reaching a view. The first five frame peak includes travel to that view, terrain, allocations and compilation. Asynchronous driver compilation cannot be attributed to an individual JavaScript call.
* **Controls** alternate full rendering, tree shadows disabled and the game's vegetation switch disabled, then run the conditions in reverse on the same browser context. Some terrain-bound wetland geometry remains when the switch is off. Compare counters and costs directly. GPU clocks and browser scheduling can vary even between adjacent runs.

Each report contains additional tables when its source pass is available.

| Table | How to read it |
| --- | --- |
| `draws.csv` | Main camera submission order, material and program identities, alpha tests, triangles and entries. Program numbers identify observed WebGL objects within this run. Compare how many unique programs are used and which batches share one. Numbers in other runs can refer to different shaders. |
| `programs.csv` | One row per active plant program per view. The two SHA-256 fields identify the exact submitted vertex and fragment sources, including Three.js defines. Two WebGL objects may have the same sources. Blank fields mean source identification was unavailable. No driver binary is inspected. |
| `links.csv` | Counts and peak CPU times inside WebGL shader-related calls during arrival and movement. Blank or zero activity does not imply zero asynchronous driver work. |
| `transfers.csv` | Instance updates grouped by rendering category in bytes. A missing group issued no tagged updates in that window. |
| `streaming.csv` | Number, average and peak of instrumented calls. Nested calls overlap. Test the actual moving result separately. |
| `batches.csv`, `classes.csv` | Rendering families and unique plant coordinates by type. A Puya rosette and its atlas card can share one root. Use the class table to compare plants across representation changes. |
| `memory.csv`, `textures.csv` | Per-view buffer storage and texture inventory. Never add up resident storage across cameras. |

### Visible detail and load

The separate audit shader keeps the original displacement, clipping, dither, atlas and alpha cutouts. After a non-vegetation depth pass, each submitted plant triangle writes a unique integer at the full viewport resolution. Single-sample depth winners measure visible triangles, projected coverage and visible roots. This pass precedes optical blur, fog compositing and the UI. It does not model antialiasing, perceptual salience or a botanist's count of specimens.

* **Resident** counts distinct world-space root coordinates rounded to the millimetre across loaded sources. This can include dormant tiles and disabled artwork. **Submitted** counts all instanced mesh entries for the main view, including separate crown, trunk and detail passes. **Visible** merges roots at the same coordinates and counts at least one surviving pixel. The 4-, 16-, 64-, 256- and 1,024-pixel thresholds, nearby roots and occupied area help identify subpixel inflation. In `distances.csv`, each row covers one interval ending at the specified camera distance in metres. Bins end at 2, 5, 12, 30, 100 and 1,000 m, with a final open interval. Missing bins have no measured roots. The 12 m and 30 m columns in `routes.csv` are cumulative four-pixel counts. Static, non-instanced wetland and contact meshes contribute triangles and pixels, with no invented plant count.
* **Overdraw** sums fragments surviving cutouts with depth disabled. The ratio uses pixels with any surviving fragment. It includes surfaces normally hidden by terrain. The second overlap estimate divides by actual depth-winning pixel area. Samples saturate at 255 layers per pixel. Neither is a GPU time.
* **Pressure** holds the camera and normal culling result at the path midpoint. The original renderer has no category multipliers. This test uses its own submitted roots and adds seeded neighbours on fitted terrain or selects a stable fraction. It keeps the actual geometry, cutouts, wind, lighting and shadow rules and excludes extra trail and water sites for land plants. It measures rendering headroom at a pose. The separate count pass measures the same workload without readbacks in timing samples. Absolute counts and visible coverage matter more than the nominal multiplier. These neighbours are temporary draw loads, with no new saved plants. The moving path measures streaming and gameplay.
* **Sedge control** checks two views. At the boulder bank (`sedge`) the plants are behind the camera. A renderer that rejects the entire batch records zero submissions and no density capacity for it. The stream view (`rush`) must still draw the bank, or the runner fails. The count pass keeps lit entries for those specific sedge batches, separate from the whole shoreline layer.
* **Capacity** is the highest contiguous tested multiplier where every repeat reaches the target (59 FPS for a 60 Hz display, 45 or 30 otherwise) and the 90th percentile CPU and available GPU samples each fit within one target interval. If the highest test passes, report a lower bound. A blank means the series did not clear the first step. Individual points can vary near a boundary. Inspect `sweep.csv` for each decision. To extend the series use another output folder for each new set of densities and pass comma-separated directories to `--pressure` and `--count`.

For each branch use a separate local port with `--url http://127.0.0.1:8794/experiments/flight/`. Check matching camera positions, weather and settings in the JSON files and inspect screenshots before drawing conclusions. The injected hooks assert the game entry points they use. If the app loop changes, update the replay with it.

### Side-by-side viewer

Add `--transition run/distance` to `report.mjs` for the distance graph. Supply several directories, separated by commas, to compare rates and speeds on the same hillside. Keep the order and camera plans identical for both players. For example, use `--transition run/distance,run/fast` with the two readback passes above. For a viewer, keep the matching JSON and audit PNGs together. With `--metrics-only`, timing steps skip duplicate image files. The same flag on a supplementary audit keeps all visibility data but discards both PNGs and marks the result as numeric only. Capture always needs its recorded frames.

To check whether the view at the midpoint represents the whole route, repeat `--mode audit --metrics-only` with `--shot 0`, `--shot 0.125` and the other eighths through `--shot 1` in separate output folders. Use identical camera fractions on each player. Keep the original midpoint PNGs for the viewer. These are settled views, separate from moving frame-time measurements.

Run `report.mjs` separately on each version, giving each a separate output directory. The viewer needs at least two reports with the same route identifiers in the same order, the same timings and matched audit frames. Supply optional `--base` and `--max` directories to include the density control and capture preset. The motion panel uses the before and after builds.

```sh
node tools/vegetation/compare.mjs --before original/report --after high/report \
  --base stock/report --max photo/report --out comparison \
  --machine "Mac model, processor, memory and OS"
```

Open `comparison/index.html` in a browser. The builder checks the camera, lens, time, weather, device and graphics settings. It copies the matched PNGs and tables to `views/`. When all the audit masks are present, **Show plant cover** switches the comparison to a color map of the nearest surface by rendering layer. It includes one-pixel fragments. The adjacent percentages use the whole frame as the denominator. The root totals use stricter pixel thresholds.

With combined loads from all six fixed cameras, the viewer also writes a printable `Capacity.svg`. Its panels share both axes, so the cost of doubling the load can be compared across habitats. The interactive chart uses a linear frame-time axis and lets you change the horizontal axis to actual counts.

The viewer can link to a local comparison MP4, PDF field report, Markdown notes, measurements ZIP and replay kit ZIP supplied as `--video`, `--report`, `--notes`, `--archive` and `--kit`. Keep these assets beside the HTML if moving the report. Use a dedicated review directory outside the served game. No upload or network connection is required.

To include every preset, pass `--low`, `--balanced` and `--ultra` reports alongside the four main builds. The moving-camera table links each target to the highest tested preset that passed **every** repetition of that path. It omits the original and base-density controls. `targets.csv` records those choices. `views/<build>/repeats.csv` gives the timings and source block for each repetition. These are short-route checks on the recorded device. Fixed-camera multipliers are reported separately.
