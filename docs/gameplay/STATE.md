# Gameplay director handoff

GitHub Pages published the Polylepis camera at `939f0f5` and direct follow-camera practice links at `a6b5e13`. On the public grove replay, branches covered 0%, 1.6% and 0% of the hiker at the three Ruta 1 turns. The continuing integration branch is `codex/gameplay-expedition`. The original gameplay baseline was `45fde6b`.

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
- Start the flat Ruta 1 launch, take flight and request a landing after flying northeast for several seconds. A small turn toward a clear bank can be part of the assisted approach. Pause with Space, then resume, inspect from the perch, walk away, and relaunch. The portable browser replay is `node tools/replay-handoff.mjs --trail-return`.
- Start at the eastern lookout to compare the simpler forward approach. Use the same script without the trail flag, or add `--canvas --reduced-motion` to compare the fallback. Both browser tools accept `--url` and `--out`. Optional `--trace-only` skips screenshots when measuring motion or sharing a busy graphics device.
- Run `node tools/replay-expedition.cjs` against a running player for a fresh guided trip. Optional named fixtures can begin farther along the route. The trace identifies when a fixture was used. Install Playwright separately or supply `PLAYWRIGHT_MODULE`. Use `CAJAS_BROWSER_CHANNEL=chrome` to select an installed Chrome.
- The field-gesture and Watch changes passed all 121 tests plus the sky and itinerary validations. The wildlife, sound and fauna checks also passed on the field-gesture checkpoint.

## Next development wave

1. Compare the revised landing search with the recorded Pixel 7 baseline at the same five poses when the device is available. The desktop comparison and the Ruta 1 round trip passed. A physical post-change timing and Land tap are still open.
2. Try a second ordinary-pace field outing, using visible or audible wildlife cues to choose where to stop. The first 717 m walk found one natural caracara and a woodland photograph. Habitat and viewing direction affect both.
3. Extend the physical controller playtest to deliberate stick and button input and a cable reconnect when available. The existing capture covers neutral USB reports and the input adapter’s recovery after a gap.

The practice sliders expose pace, flight speed and follow distance. Water and elevation are illustrative at local scales, and the wind is an approximation.
