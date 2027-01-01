# Repeating a field visit

Use the game checkout and a fresh local player. The server reads `files.json` once at startup. Run the commands from the repository root. This harness uses Node, Playwright and the locally installed Chrome browser. Set `PLAYWRIGHT_MODULE` to the installed Playwright module path if the Codex runtime is unavailable. FFmpeg is only needed for video.

```sh
CAJAS_PORT=8953 node start.mjs
```

In a second terminal choose an output directory outside the checkout. The directory receives one small JSON record per site, plus stills at the requested frame numbers. Give different passes different directories.

```sh
out=$(mktemp -d)
node tools/living-paramo/visit.mjs "$out/wind" grass,slope,toreadora-shore 25,49,61,97
LIGHT_MAP=1 STORM=19 node tools/living-paramo/visit.mjs "$out/basin" toreadora-shore 25,72,121
WALK=1 STOP=65 TURN_AT=72 TILT=-.60 AUDIO=1 node tools/living-paramo/visit.mjs "$out/steps" slope 32,61,70,86,112
STORM=17 node tools/living-paramo/visit.mjs "$out/cover" toreadora-shore 33,142,158,175,196,216
STORM=17 OFFER_AT=33 LET_GO_AT=176 CLEAR_AT=267 node tools/living-paramo/visit.mjs "$out/release" toreadora-shore 32,90,162,220,261,328
STORM=35 ZOOM=12 AIM=rainleaf node tools/living-paramo/visit.mjs "$out/leaf" grass 22,39,49,64,82,97,111,124
OFFER_AT=42 LENS_AT=108 SHUTTER=1 SIZE=1260x780 node tools/living-paramo/visit.mjs "$out/visitor" butterfly-bank 30,52,75,90,104,112,122,134,148
ZOOM=6 STORM=5 AIM=3202.594,917.068,-2107.48 SIZE=1152x720 GRASS=1 node tools/living-paramo/visit.mjs "$out/shoot" toreadora-shore 30,44,57,75,97,104,122
ZOOM=12 AIM=perch SHUTTER=1 node tools/living-paramo/visit.mjs "$out/perch" reed-bed 25,42,51,55,60,66,78,90,104,129,148,158,165
ZOOM=24 AIM=2870.690,918.102,-2434.965 SIZE=1440x810 SHUTTER=1 node tools/living-paramo/visit.mjs "$out/whole-wing" reed-bed 23,40,51
SIZE=880x550 node tools/living-paramo/visit.mjs "$out/sun" shade 24,36,48,60,72,84,96,108,120
SIZE=880x550 REDUCED=1 node tools/living-paramo/visit.mjs "$out/shade-rest" shade 24,36,48,60,72,84,96,108,120
SIZE=880x550 STORM=24 LIGHT_MAP=1 node tools/living-paramo/visit.mjs "$out/shade-cloud" shade 24,36,48,60,72,84,96,108,120
node tools/living-paramo/visit.mjs "$out/hunt" reed-bed 25,51,60,74,87,91,95,102,130,146,159
ZOOM=12 APPROACH=7 AIM=mammal node tools/living-paramo/visit.mjs "$out/ears" log 18,23,28,35,39,48,57,81
ZOOM=12 OBSERVE=1 FPS=12 node tools/living-paramo/visit.mjs "$out/muzzle" pasture 18,29,55,113,145,154,163,175,186,210,426,441,454,461,474,489
ZOOM=12 AIM=frog APPROACH=8 SHUTTER=1 node tools/living-paramo/visit.mjs "$out/piper" stream 16,19,22,25,33,40,46,51,58,72,81,112,131,153
HOUR=20 STORM=65 AUDIO=1 node tools/living-paramo/visit.mjs "$out/chorus" stream,shore 32,79,132,196
STORM=35 ZOOM=12 AIM=moss AUDIO=1 MUTE_AT=88 UNMUTE_AT=146 node tools/living-paramo/visit.mjs "$out/fall" epiphyte 37,65,87,112,145,153,185,211
ZOOM=12 PAN=.245 TILT=.161 node tools/living-paramo/visit.mjs "$out/wing" toreadora-shore 34,61,97
STORM=35 ZOOM=12 AIM=milfoil APPROACH=43 node tools/living-paramo/visit.mjs "$out/shower" shallows 31,36,44,53,66,77,89
ZOOM=24 AIM=pintail DABBLE_AT=57 SHUTTER=1 node tools/living-paramo/visit.mjs "$out/pintail" shore 26,53,77,106,142,161,180
ZOOM=24 AIM=milfoil APPROACH=43 SHUTTER=1 node tools/living-paramo/visit.mjs "$out/stems" shallows 29,59,103,148
ZOOM=24 SHUTTER=1 node tools/living-paramo/visit.mjs "$out/weight" fruit 31,48,65,74,82,96,108,129,145
ZOOM=24 SHUTTER=1 FILM=1 SIZE=1440x810 node tools/living-paramo/visit.mjs "$out/ferns" litter 89,118,141,143,147,158,162,167,208
ZOOM=24 SHUTTER=1 TOUCH=1 QUALITY=balanced SIZE=390x844 node tools/living-paramo/visit.mjs "$out/phone" litter 34,118,143,158,162,182
PAN=-.31 TILT=-.42 SIZE=1152x720 node tools/living-paramo/visit.mjs "$out/trail" fruit 37,61,78,107
STORM=35 AIM=moss ZOOM=12 node tools/living-paramo/visit.mjs "$out/moss" epiphyte 30,54,71,86,108,131,155
STORM=35 AIM=hummer ZOOM=12 SHUTTER=1 SIZE=1152x720 node tools/living-paramo/visit.mjs "$out/pair" nectar 32,61,88,128
STORM=35 AIM=hummer ZOOM=24 SHUTTER=1 SIZE=1440x810 node tools/living-paramo/visit.mjs "$out/portrait" nectar 36,55,62,85,114,128
AIM=2157.399229290843,984.5646085408645,-2359.5664627323467 ZOOM=24 SIZE=960x540 node tools/living-paramo/visit.mjs "$out/far-bank" shore 34,68,88,100,111,139
SIZE=390x844 CANVAS=1 REDUCED=1 node tools/living-paramo/visit.mjs "$out/portrait" fruit 26,43,65
```

For a take with motion, use `FILM=1 SIZE=1440x810`. The encoder receives every frame from the first listed through the last, including both ends. It writes a silent H.264 file and keeps JPEGs only for the listed checkpoints. The default is 24 simulated frames per second. A long render can take several minutes. The step times in the records include simulation and browser work and cannot establish live frame rate on a player's device.

For the antpitta, compare the two feet at departure and landing. The first hop should carry the bird to one particular loose leaf at both sizes. In the close view, `birds[].tap` contains the leaf’s horizontal coordinates, the pressure of the bill and the recoil of the tip. Look at the saved frames on either side of the peak. The bill lifts before the loose end does. The ground at Berry branches shows how the same layer thins towards the centre of a trail.

## Two minutes with the controls untouched

Start each visit in its own clean context. The three links open [Butterfly bank](../../experiments/flight/?watch=butterfly-bank), [Lagoon edge](../../experiments/flight/?watch=illincocha&site=shore) and [Berry branches](../../experiments/flight/?watch=llaviucu-valley&site=fruit) without repositioning the camera. The survey accepts named routes with a `walk` position in [routes.mjs](../vegetation/routes.mjs). The separate `toreadora-shore` survey route uses the same coordinates and permits controlled weather comparisons with earlier versions. For this check the camera stays at walking height with normal optics. Each interval runs 60 game frames at a step of 1/12 second. A take runs from frame 24 through frame 1464, a difference of 120 simulated seconds. Check the first and last `elapsed`, the position and the direction. Compare the photographs separately at their full resolution.

```sh
samples=24,84,144,204,264,324,384,444,504,564,624,684,744,804,864,924,984,1044,1104,1164,1224,1284,1344,1404,1464
OBSERVE=1 FPS=12 SIZE=960x540 node tools/living-paramo/visit.mjs "$out/watch" butterfly-bank "$samples"
OBSERVE=1 FPS=12 SIZE=960x540 node tools/living-paramo/visit.mjs "$out/watch" shore,fruit "$samples"
```

For continuous takes, keep every frame at 24 fps. These are separate visits. Leave the walking view alone at Toreadora and set the field lens once at the other two sites. At Illincocha leave room for both ends of the crossing. At Llaviucu include the three perches. At 960 pixels wide or smaller, long observation films use a two-second keyframe interval and a video rate limit of 3.6 Mb/s.

```sh
take=48,168,288,408,528,648,768,888,1008,1128,1248,1368,1488,1608,1728,1848,1968,2088,2208,2328,2448,2568,2688,2808,2927
OBSERVE=1 FILM=1 SIZE=960x540 node tools/living-paramo/visit.mjs "$out/movies" butterfly-bank "$take"
OBSERVE=1 FILM=1 SIZE=960x540 ZOOM=3 AIM=2127.3,983.45,-2306 node tools/living-paramo/visit.mjs "$out/movies" shore "$take"
OBSERVE=1 FILM=1 SIZE=960x540 ZOOM=3 AIM=10069.866,188.786,4642.446 node tools/living-paramo/visit.mjs "$out/movies" fruit "$take"
```

In each observation, `viewDelta` measures the largest change in position, rotation and projection through every simulation step from the first recorded frame. For the movies, check all 2,880 steps. The record includes changes in the number of butterfly centres in the frame and the activities of site birds, sampled four times per simulated second. A branch can obscure an animal. Check the actual pictures before treating a projected point as a sighting.

### Listening from the trail

The normal sound setting starts playback on a gesture. For a repeatable check, keep the hiker still on the slope, turn through 180° at frame 120, switch sound off at 248 and restore it at 285. In the forest, listen for drops from the moss in a shower and as it passes.

```sh
AUDIO=1 LEVELS=1 SIZE=960x540 TILT=-.6 TURN_AT=120 MUTE_AT=248 UNMUTE_AT=285 node tools/living-paramo/visit.mjs "$out/turn" slope 42,73,92,110,150,170,189,210,230,250,270,310,337
AUDIO=1 LEVELS=1 SIZE=960x540 ZOOM=12 AIM=moss STORM=35 CLEAR_AT=302 node tools/living-paramo/visit.mjs "$out/drip" epiphyte 31,61,70,83,154,210,247,300,338,377,416,490
```

`LEVELS=1` samples the left and right output of the mix and each ambient layer in the test browser. The values in `sound.rms` are root mean square amplitudes over the most recent 8,192 audio samples. `bead` first appears after a drop lands nearby. The lake should move from louder on the left to louder on the right after the turn. Compare several frames on either side since the field recordings are stereo. On mute, expect `sound.state` to read `suspended` and the audio clock to stop. The analyser retains its last buffer. The capture keeps the numbers only.

### A second visit from the same spot

Use the same `samples` list to see what the player can do from that spot. These are independent visits. During the first, offer the hiker’s hand before the rain and release the visitor as it clears. For the bird observations, open the field camera. `SCAN` turns the normal 24× lens to follow a single individual. It uses the bird’s last two positions to anticipate where to aim on the next frame. The animal chooses its own route. On each visit, record the actions and their times separately. Even from the same starting point they may vary.

```sh
FPS=12 SIZE=960x540 OFFER_AT=132 LET_GO_AT=737 node tools/living-paramo/visit.mjs "$out/look" butterfly-bank "$samples"
FPS=12 SIZE=960x540 ZOOM=24 SCAN=pintail node tools/living-paramo/visit.mjs "$out/look" shore "$samples"
FPS=12 SIZE=960x540 ZOOM=24 SCAN=fruit node tools/living-paramo/visit.mjs "$out/look" fruit "$samples"
```

For a closer look at the crossing, keep the camera fixed while the birds decide when to go.

```sh
CROSSING=launch ZOOM=6 AIM=2122,984,-2308 node tools/living-paramo/visit.mjs "$out/lift" shore 16,33,47,61,76,85,99
CROSSING=landing ZOOM=24 AIM=2141.5,983.23,-2305 node tools/living-paramo/visit.mjs "$out/feet" shore 16,27,31,39,48,59,76
CROSSING=second ZOOM=12 AIM=2139.1,983.35,-2305.6 node tools/living-paramo/visit.mjs "$out/pair" shore 16,30,40,56,72
FLUSH_AT=65 OBSERVE=1 node tools/living-paramo/visit.mjs "$out/depart" shore 37,64,66,90,114,172,240,310
```

`launch` waits for the leader to turn. `landing` and `second` wait for the leader or its companion to reach 68% of its arc. The camera stays put and the game runs every frame. A crossing can be delayed by feeding, weather or a blocked approach. The check fails after 95 simulated seconds. With this option the first eligible frame, 16, is the first frame after the event. Filenames count from there. The JSON keeps the actual event frame in `origin` and the actual simulation frame and time with each picture. Avoid combining it with walking or timed key presses. For the separate **Take flight** command use `FLUSH_AT` and compare the two arrivals.

To check the entire push, flight and skid **in a single visit**, use the panning study below. It opens the field camera and turns the lens to lead the bill during the crossing. At the end it holds on the landing lane. This is a camera movement in the review tool. The player controls the view in the game. Camera and zoom choices can affect when birds begin a run in different visits.

```sh
CROSSING=follow ZOOM=12 FILM=1 SIZE=1440x810 node tools/living-paramo/visit.mjs "$out/flight" shore 16,41,52,60,70,84,96,104,111,126,142,176
```

In `frames[].birds`, look at `crossing`, `lane` and `landing` for the feet and water. In Llaviucu, `fruit.crown` follows a branch and `fruit.picked` counts the fruit the toucan has taken from each tree. Look for the change at bill closure, then for the berry between the mandibles. The trees do not refill while the visitor watches.

## Phone and return to trail

With Playwright on Node’s module search path and the server still running, run the following from the game directory.

```sh
cd experiments/flight
CAJAS_PORT=8953 node --test --test-concurrency=1 tests/living-paramo.browser.mjs tests/explore-visits.browser.mjs
CAJAS_PORT=8953 CAJAS_CANVAS=1 node --test tests/living-paramo.browser.mjs
```

For a repeatable visit to the compact WebGL terrain use `TOUCH=1 SIZE=390x844 LIGHT_MAP=1` with `visit.mjs`. A portrait viewport on its own keeps a mouse pointer and the full terrain atlas.

These checks cover emulated touch in Chrome. Offer a hand, rotate the phone and take a photograph. The automatic framing follows the orientation until the player chooses a zoom. Then it holds that zoom. Check that releasing the butterfly and returning from the visit restores the original trail position.

## The live reed camera

Open the [reed bed](../../experiments/flight/?watch=reed-bed) in a fresh browser context at normal speed with graphics set to Auto. At 1280 × 800, leave the hunt in the frame for at least 20 seconds, then press Space. Check the red dragonfly in the saved image and look for fine wing veins against the softer water. On a narrow phone the zoom presets give way to the vertical slider. Its top is 36×.

For timing, record browser animation intervals and `cajasExplorer.getState().renderSettings.quality` together. Compare the longest interval during preparation with the longest at the switch to high detail. On a sustained fast run Auto can step up after 12 seconds. The [lens](../../experiments/flight/js/habitat-optics.js) starts compiling the visible materials in three batches while there is still headroom. A capped display can stay on medium throughout. The fixed animation clock in the film tool is for comparing poses and cannot measure this delay.

## What happens in a visit

- **Player.** A new isolated browser context uses a fixed seed, graphics preference and animation clock. The harness exposes a camera and diagnostics only in the copy of the player served to that context. It uses the game's own rendering, navigation, plant generation and field journal. An optional `SNAPSHOT` points to another complete copy of the player's `js` directory for a comparison on the same assets.
- **Place.** Toreadora uses the walking coordinates in [the vegetation study](../vegetation/routes.mjs). The other visits use [Illincocha](../../experiments/flight/js/illincocha/site.js) and [Llaviucu](../../experiments/flight/js/llaviucu/site.js) field stops. The shallows route leaves the underwater illustration before walking. The approach runs for the selected number of frames before the take, followed by eight frames to stop. Add both counts to a still’s number to locate its `frame` in the record. `PAN` and `TILT` are in radians. The first adds to the initial heading, the second sets the pitch.
- **Conditions.** `STORM` selects seconds in the game front at a sun hour of 10 by default. Set `HOUR` to change it. With `AUDIO=1`, inspect the per-species counts and decoded calls in `sound.frogs`. The field camera can hold the weather as the visitor and nearby leaves continue moving. `CLEAR_AT` deliberately seeks to the clearing for a controlled wet-to-dry check. `PULSE_AT` injects a single test disturbance beside the specimen. Both are off by default. `OFFER_AT` and `LET_GO_AT` press the butterfly key. Check the saved phase, cue and visitor positions through a shower. Use `LENS_AT` to raise the field camera after landing. Without `AIM` or `ZOOM` the game frames the visitor itself. The first-person view opens at 3× on a wide screen and gives the wings more room in portrait. `AIM=visitor` needs the butterfly resting on the glove at that frame. This photograph can be saved without a species tag because the colours belong to a separate collection. `DABBLE_AT` requests the pintail's existing Upend action. The actual animal initiates the disturbance.
- **Canopy gaps.** At the shade stop compare the lit and sheltered faces of the trunk on the right. A matching patch should cross the low grass behind the fern. Repeat with reduced motion and look for a steady upper silhouette. An animal can still move through this view. In WebGL, `grove` lists the live shadow matrix, the weight of the nearby canopy and the sun strength seen by each compiled plant program. Programs that have yet to draw can retain zeroes. The list counts textures across both shader stages. When the crown map is inactive the nearby plants keep their broad shade.
- **Checks.** `SHUTTER=1` takes a field photo and reads the PNG, zoom and subject list back from the isolated gallery. The saved print is separate from the WebP checkpoints. `LIGHT_MAP=1` compares a row of WebGL wetness samples with the local simulation across the whole massif. It then reads the active terrain atlas through the game’s shader functions at known world positions. Habitat, hillside light and the nearest ledges should agree with the CPU data to within one byte per channel. `INSPECT=1` records subject distances and selected sightlines. `AUDIO=1` runs the player's sound graph with Chrome output muted. Use `MUTE_AT` and `UNMUTE_AT` to operate the game’s sound toggle in that visit. The moss release and landing counts should continue as the audible drop count holds still. The reed-bed camera opens with the stalk on the left and the full pursuit in view. `AIM=perch` centres the chosen tip for a close-up. The `skimmer` record locates its moving tip, the head turn and the point of interception. At the stream compare `hikers` with `frog.pose.still` and `frog.pose.look` as the walker stops. The `mammals` array records the local ear and wind cues, the posed nose and its projection in the camera. The record includes the active lake samplers and bird contact attributes when those shaders were drawn. Check the device limits in `lake` and `contact` on a phone visit. A lake program that was off camera may retain its last visible time. `GRASS=1` lists the last frame’s grass and shoreline batches, their vertex and instance counts, triangle budgets and the nearest projected reeds. Console and shader errors fail a visit.
- **Comparisons.** Check the eye, orientation, field of view, seed, weather, quality and frame. Canvas uses adaptive drawing buffers inside the same CSS viewport, so compare view angles and task alignment independently of pixel count.

See the [field notes](../../docs/gameplay/living-paramo/README.md) for the observations and sources behind the motion.
