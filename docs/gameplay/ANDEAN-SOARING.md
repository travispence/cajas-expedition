# Andean soaring

[Practise at Luspa](../../experiments/flight/?soar) from **How to play → Flying**. The lesson uses a temporary 24 m/s cruise speed. Your saved speed and last Free Explore position survive the practice flight.

## A first circuit

1. Fly straight for about five seconds. Look for a condor banking into the rising threads. The gold dot moves towards the centre of the dial. The turquoise notch points upwind.
2. Hold **A** or **D** as the air starts lifting you. Release the turn to leave the column. **S** tucks the wings into a dive. **W** spends the extra speed on a climb.
3. In clear air, tap **C**, **Roll** or **D-pad up**. Steer at the start to choose a side. The default follows the current bank, or rolls right with the wings level. Press **G** to change perspective. Chase keeps a level horizon. First person follows the roll unless reduced motion is on.
4. Choose **Lakes**, press **N** or use **D-pad down** away from fishing. Follow the turquoise dot to the next lake or your active field atlas pin. The upward arrow estimates the height needed to clear intervening ridges. **M** shows the gold track and dotted course. Pass near the centre of a named lake to count it. Seven different names in one flight earn a naturalist stamp.
5. Descend within 285 m of the ground and face an open, dry bank or meadow. **T** lands and switches to walking. **2** keeps you perched. Look for the ring on the landing site. **Space** pauses or resumes a flight or approach. Use **T** again during the approach to break off.

## What is simulated

- **Air and wings** use one set of heat sources for the pilot, scouting condors and visible currents. The column bends downwind and changes with height, cloud and ground conditions. Windward slopes lift the bird. The lee can produce sink. A sustained turn near the core gets a small centring assist. Ordinary glides, boosted travel and guided routes stay distinct.
- **Rolls** follow a three-dimensional curve. They trade speed for height around the axis and return to the entry heading. The pilot needs 13 m/s to start, at least 9 m beneath the body and 4 m beneath both extended wingtips throughout. The game checks the whole path before starting a roll and checks it again during flight. Landing waits until recovery. The roll and boost are game manoeuvres.
- **Navigation** reuses the journal's current-flight set. Guided stages and map travel keep their own progress. At most 512 positions spaced about 48 m apart are retained in memory. A tracked mystery lake keeps its name hidden. The climb estimate samples the game's relief and wind and can miss narrow rocks or changes in the weather.
- **Streaming** projects camera travel along a turn, visits crossed grid boundaries in order and prepares the next banks and slopes on the CPU. Only the current 7 × 7 window can replace terrain triangles. Plant pages anticipate the next snapped source location. Tussocks share cached root orientations. Contact shadows can wait a frame when the previous texture still covers the view. The turf carries more of the fine detail through the change in grass geometry.
- **Fallbacks** keep the same flight rules, navigation and landing on Canvas with simpler wisps and no wingtip trails. Reduced motion also suppresses the wingtip trails, first-person spin and extra chase-camera movement.

## Reproduce a flight

Start the local player with `npm start`. With Playwright available to Node, use a fresh output directory for each run. Set `PLAYWRIGHT_MODULE` to an absolute Playwright module path if it is installed elsewhere. `CAJAS_BROWSER_CHANNEL=chrome` selects installed Chrome.

```sh
node tools/replay-soaring.mjs --out /tmp/soar
node tools/replay-soaring.mjs --boost --out /tmp/crest
node tools/replay-soaring.mjs --device touch --reduced-motion --out /tmp/touch
node tools/replay-soaring.mjs --device pad --out /tmp/pad
node tools/replay-soaring.mjs --canvas --reduced-motion --out /tmp/steady
node --test experiments/flight/tests/andean-soaring.test.mjs
```

The replay drives the production game clock, controls and renderer in an isolated profile. It saves screenshots and `flight.json`. The boost route also records each simulation frame. Add `--frames` to either keyboard route for a 30 Hz JPEG sequence. These controlled captures measure behaviour. For frame pacing use the separate benchmark below.

## Flight checks

The 30 Hz WebGL circuit gained 71.7 m over the opening 12 seconds without a flap. The right roll returned to 136.9° with the chase horizon level. A left roll in first person followed the bird. The reduced-motion replay kept that view level. The landing check paused the guided descent from above 250 m of clearance, resumed, and finished on foot within 0.2 m of the marked site. Touch and gamepad checks used browser simulations.

The 14.4-second maximum-boost crossing uses the game's fast travel speeds. At 30 Hz it reached 397.2 m/s and kept 5.88 m or more above the ground. It used 859 predicted terrain cells and checked 10 on demand after the initial view. Those counts include empty cells. In a separate 25 Hz tuning pass, visiting grid boundaries in order and using time to the crest reduced on-demand checks from 122 to 6 and raised clearance over the first crest from 3.57 to 7.92 m. This compares two iterations of the same flight work. The assisted trajectories differed slightly.

## Rendering comparison

The reference is `1978a4e`. Both builds used the same valley data. The two fixed paths cross 360 m of ground starting 19 m up, and 900 m starting 71 m up. The camera follows a recorded path independent of the flight physics. The timing and image checks were separate.

On a 16 GB M1 MacBook Air, Chrome 159.0.8154.113 used WebGL 2 through ANGLE Metal, 1280 × 720 at device ratio 1 and four samples. Settings were High, aerial terrain, daylight, 28 km view and 2 km forest, seed 2611. Adaptive quality, sound, wildlife, labels and Taller artwork were off. Four alternating runs per build and path each warmed 36 frames and measured 120. Each table row covers 480 frames, including 480 GPU timer samples. CPU and GPU times overlap.

| Route | Build | Mean FPS | 1% low | p95 / p99 ms | Frames over 33.5 ms | CPU mean ms | GPU mean ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | Reference | 56.47 | 27.23 | 33.3 / 33.4 | 1 | 9.92 | 14.80 |
| Low | Soaring | 55.92 | 24.98 | 33.3 / 33.4 | 2 | 10.00 | 15.46 |
| Boost | Reference | 52.27 | 21.41 | 33.4 / 33.4 | 4 | 13.30 | 15.79 |
| Boost | Soaring | 54.65 | 27.23 | 33.3 / 33.4 | 1 | 10.71 | 15.65 |

The biggest timing change was lower CPU time at boost. Low flight lost about 1% in mean FPS. Both versions submitted the same mean geometry and draw counts on each path, about 1.34 million triangles in 233 calls on low flight and 1.49 million in 323 calls on boost. Background activity varied. An earlier, more heavily loaded comparison before the final crest and cell-order changes averaged 34.78 → 36.83 FPS low and 40.39 → 40.91 FPS boosted. Short runs, display pacing and concurrent work limit conclusions about small differences. Sustained 60 FPS and performance on physical mobile devices remain unverified.

### The visible edge

The image check projected a two-metre ground grid into successive frames. It measured brightness contrast in 5 × 5 pixel patches, then compared neighbouring 15 m distance bands between 75 and 435 m. The strongest drop fell from 0.695 to 0.476 at 75 m in low flight and from 1.121 to 0.770 at 95 m at boost. Both drops shrank by about **31%**. This measures the change in ground texture across the transition. It does not measure frame rate or guarantee invisible transitions everywhere. Average frame-to-frame patch brightness change rose from 1.59 to 1.62 and 1.80 to 1.88 respectively. More ground detail remains visible in motion.

### Run the same comparison

Serve the reference checkout on port 9171 and the candidate on 9173 using `CAJAS_PORT` with `npm start`. The game also loads `studio` and `examples` from each checkout. Run the commands below from the candidate checkout. Use `aggregate` and `strongestDrop` from [the benchmark statistics module](../../tools/vegetation/numbers.mjs) on the route JSON and the transition bins respectively.

```sh
base=http://127.0.0.1:9171/experiments/flight/
current=http://127.0.0.1:9173/experiments/flight/
node tools/vegetation/benchmark.mjs --mode route --routes glide,boost --url "$current" \
  --reference "$base" --referencePolicy high --policy high --quality high \
  --width 1280 --height 720 --frames 120 --warm 36 --repeat 4 --out /tmp/soaring-timing
for port in 9171 9173
do
  node tools/vegetation/benchmark.mjs --mode transition --routes glide,boost \
    --url "http://127.0.0.1:$port/experiments/flight/" --policy high --quality high \
    --width 1280 --height 720 --frames 120 --warm 24 --repeat 1 --hz 60 --out "/tmp/soaring-view-$port"
done
```
