# Gameplay director handoff

The playable integration branch is `codex/gameplay-expedition`. The Polylepis follow-camera change at `8a977e1` was playtested against `ca75b3f` on the same section of Ruta 1. The original gameplay baseline was `45fde6b`. GitHub Pages publishes from `main`.

## Current build

Start the branch with Node 22 or later and `npm start`. The player opens at `http://127.0.0.1:8794/experiments/flight/`. Set `CAJAS_PORT` to use a different local port. The [gameplay lab](../../experiments/flight/gameplay-lab/index.html) offers twelve travel starts and two field observation starts. These use the same player, terrain and movement as the main game.

| Workstream | Accepted result |
| --- | --- |
| Hiking and practice sites | Analog acceleration, slope response, guarded shores and drops, preserved mapped trail following, repeatable terrain and transition starts. |
| Character animation | Distance-driven hiker footfalls and grade, supported step-turn and glance, condor launch, flare, fold, perch and recovery. |
| Flight | Conserved speed through dives and glides, powered strokes, windward lift and lee sink, terrain clearance assistance, unobtrusive lift/height readout. |
| Cameras and transitions | Terrain-aware shoulder/chase framing, foreground branches fading around the hiker, free look, 440 ms perspective change, safe launch and descent, exact return from Orbit, dry perch and dismount. |
| Exploration and input | Contextual field prints, quiet bird watching, standard pad menus and perspective controls, guided and independent Free Explore save paths. |
| Integration and field review | Two fresh guided runs through all six entries. Retested the original failed free landing, corrected the planner, and replayed photography, walking and relaunch in the normal player. |

The [capability matrix](./CAPABILITIES.md) records maturity and coverage. The [review history](./REVIEW.md) includes the nineteen development and review waves. The [design reference](./DIRECTION.md) covers movement, input, camera and source conventions.

## Reproduce the critical paths

- Start the [Polylepis grove](../../experiments/flight/index.html?practice=polylepis) and press G if the hike opens in first person. Walk Ruta 1 from 600 m to 652 m. Look right at 612 m and 632 m, then left at 648 m. Against the standalone server, `node tools/replay-grove.mjs` repeats the same inputs and records how much of the hiker each turn hides. Use `--distance 3.5` for the shorter follow camera or `--url` for another server.
- Start the flat Ruta 1 launch, take flight and request a landing after flying northeast for several seconds. A small turn toward a clear bank can be part of the assisted approach. Pause with Space, then resume, inspect from the perch, walk away, and relaunch. The portable browser replay is `node tools/replay-handoff.mjs --trail-return`.
- Start at the eastern lookout to compare the simpler forward approach. Use the same script without the trail flag, or add `--canvas --reduced-motion` to compare the fallback. Both browser tools accept `--url` and `--out`. Optional `--trace-only` skips screenshots when measuring motion or sharing a busy graphics device.
- Run `node tools/replay-expedition.cjs` against a running player for a fresh guided trip. Optional named fixtures can begin farther along the route. The trace identifies when a fixture was used. Install Playwright separately or supply `PLAYWRIGHT_MODULE`. Use `CAJAS_BROWSER_CHANNEL=chrome` to select an installed Chrome.
- `npm test` passed 119 tests and the sky and route validations for the grove wave. The preceding release also passed the wildlife, sound and fauna validations and loaded all 290 JavaScript modules in the standalone player and lab.

## Next development wave

1. Measure the time to request a free landing on a modest physical device in open ground, on a cliff and beside dense vegetation. Preserve the free return from Ruta 1 and the independently verified guided terrace. Avoid increasing the search bounds until the frame costs are understood.
2. Walk an unassisted shore-to-grove outing at ordinary pace. Measure how long it takes to encounter a settled bird or find a field print, then assess cue frequency. The staged bear and teal bank provide comparison cases. Test a physical Switch Pro controller, real touch hardware and reconnect behavior when available.
3. Try one stationary field-camera or notebook gesture. Compare it from the hiker follow view and leave manual aiming responsive. Thermal models, sitting and broader ground interactions remain design candidates.

The current practice sliders expose pace, flight speed and walk follow distance. Water and elevation are illustrative at local scales, and the wind is an approximation. Physical controller feel, long wildlife encounter rates and performance on modest hardware remain open for direct evaluation.
