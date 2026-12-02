# Gameplay director handoff

GitHub Pages published the camera-lowering gesture, the caracara Watch framing and the revised landing search from `main` at `1872db8`. In the [live Polylepis grove](https://travispence.github.io/cajas-expedition/experiments/flight/?practice=polylepis&walkView=follow&walkPace=2&walkDistance=7), a WebGL playtest saved a photo, returned to the hiker at the same position and opened Watch on a caracara. The continuing integration branch is `codex/gameplay-expedition`. The original gameplay baseline was `45fde6b`.

## Current build

Start the branch with Node 22 or later and `npm start`. The player opens at `http://127.0.0.1:8794/experiments/flight/`. Set `CAJAS_PORT` to use a different local port. The [gameplay lab](../../experiments/flight/gameplay-lab/index.html) offers twelve travel starts and two field observation starts. These use the same player, terrain and movement as the main game.

| Workstream | Accepted result |
| --- | --- |
| Hiking and practice sites | Analog acceleration, slope response, guarded shores and drops, preserved mapped trail following, repeatable terrain and transition starts. |
| Character animation | Distance-driven hiker footfalls, grounded turns and glances, an interruptible camera-lowering gesture, and condor launch, flare, fold and perch. |
| Flight | Conserved speed through dives and glides, powered strokes, windward lift and lee sink, terrain clearance assistance, unobtrusive lift/height readout. |
| Cameras and transitions | Terrain-aware shoulder/chase framing, foreground branches fading around the hiker, free look, 440 ms perspective change, safe launch and descent, exact return from Orbit, dry perch and dismount. |
| Exploration and input | Contextual field prints, quiet bird watching, standard pad menus and perspective controls, guided and independent Free Explore save paths. |
| Integration and field review | Two fresh guided runs through all six entries. Retested the original failed free landing, corrected the planner, and replayed photography, walking and relaunch in the normal player. |

The [capability matrix](./CAPABILITIES.md) covers maturity and input support. The [review history](./REVIEW.md) records the measurements and playtests for each wave. The [design reference](./DIRECTION.md) covers movement, input, camera and source conventions.

## Reproduce the critical paths

- Start the [Polylepis grove](../../experiments/flight/index.html?practice=polylepis&walkView=follow&walkPace=2&walkDistance=7) directly in the follow view. Walk Ruta 1 from 600 m to 652 m. Look right at 612 m and 632 m, then left at 648 m. Against the standalone server, `node tools/replay-grove.mjs` repeats the same inputs and records how much of the hiker each turn hides. Use `--distance 3.5` for the shorter follow camera or `--url` for another server.
- Stop in third person, press P, aim and take a photo with C. Escape returns to the hiker lowering the camera. Press W or reopen P during the gesture to interrupt it.
- For a resident bird within 40 m, stop with it in view for about 2.4 seconds. If the brief Watch offer passes, look away and back, or leave the encounter and return. A new pause can offer the same bird again. Press N or tap the offer to watch from your current footing.
- Start the flat Ruta 1 launch, take flight and request a landing after flying northeast for several seconds. A small turn toward a clear bank can be part of the assisted approach. Pause with Space, then resume, inspect from the perch, walk away, and relaunch. The portable browser replay is `node tools/replay-handoff.mjs --trail-return`.
- Run `node experiments/flight/bench-landing.mjs` from a Git checkout to compare the two planners on the five recorded flight poses. It checks the decisions and touchdowns against bundled terrain and reports timings for the local Node process.
- Start at the eastern lookout to compare the simpler forward approach. Use the same script without the trail flag, or add `--canvas --reduced-motion` to compare the fallback. Both browser tools accept `--url` and `--out`. Optional `--trace-only` skips screenshots when measuring motion or sharing a busy graphics device.
- Run `node tools/replay-expedition.cjs` against a running player for a fresh guided trip. Optional named fixtures can begin farther along the route. The trace identifies when a fixture was used. Install Playwright separately or supply `PLAYWRIGHT_MODULE`. Use `CAJAS_BROWSER_CHANNEL=chrome` to select an installed Chrome.
- The field-gesture and Watch changes passed all 121 tests plus the sky and itinerary validations. The wildlife, sound and fauna checks also passed on the field-gesture checkpoint.

## Next development wave

1. Measure the five landing requests in Firefox on the Pixel 7 and try the Land button by touch when a dedicated game session is available. Paired runs with the real terrain on desktop and captured terrain lookups in QuickJS on the Pixel reproduced four perches and the dense-grove refusal. The phone’s Firefox timing is still from the earlier planner.
2. Try turning toward a call using the stereo mix on a field outing. The two visual walks found a woodland caracara and a foraging cinclodes. A separate 1× walk used a classifier on the game's audio to choose a stop 36.8 m from the trailhead. Holding the original heading there yielded no Watch offer. Whether a listener can use the call to locate the bird is still open.
3. Extend the physical controller playtest to deliberate stick and button input and a cable reconnect when available. The existing capture covers neutral USB reports and the input adapter’s recovery after a gap.

The practice sliders expose pace, flight speed and follow distance. Water and elevation are illustrative at local scales, and the wind is an approximation.
