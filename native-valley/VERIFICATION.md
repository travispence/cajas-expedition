# Llaviucu and Mamamag · Mac test notes

[Play the prototype](dist/Llaviucu.app) · [Compare the seven views](dist/Comparison/index.html) · [Controls and build instructions](README.md)

**The strongest case for the prototype is the continuous valley.** Flying east from Mamamag now carries the camera past the main game's eastern boundary into the lower forest and lake. The Rust renderer also took less GPU time in 19 of the 20 paired upper-valley comparisons. The web field walk won all five forest comparisons. I would keep the web game and use this prototype to test changes to forest rendering before considering a larger port.

## What was compared

The two web scenes and the Rust player use a shared snapshot of the local checkout taken on December 27, 2026 around 04:55 UTC. Its identifier starts with `e86f9e743771`. Other work on foliage and the game continued after the capture. The figures apply to this snapshot. The web player ran locally in a temporary Chrome profile.

The first four web views use Expedition on High in daylight, with aerial ground and vegetation active. The last three use its separate Llaviucu field walk. The replay sets the camera and removes scripted focus blur in the field walk. The upper player runs its usual updates with wildlife, encounters and audio off. In Rust both grids stay in one scene. The same coordinates represent the same viewpoints after converting the field walk's origin, scale and height datum.

The shared inputs include 20,716 permanent tree positions, 55,266 woodland infill sites, 199 reed sites and 9,034 field walk locations. The latter comprise 8,170 tree sites, 799 scrub sites, 30 ferns, 21 Salvia, 11 Vallea and 3 Barnadesia. Visibility, levels of detail and added cover vary between renderers. The importer prepared 40 meshes, including simplified versions of the original rocks.

## Measurements

Both players rendered on the same Apple M1 at 1120 × 720 with 4× multisampling. Each station includes a warmup, a still image at the center and a timed pan through about 26°. The order of the two players alternates between trials. The table gives milliseconds per frame, with lower values indicating less time. Each column uses the median across runs of the named per-run statistic.

Five trials × seven views × 90 frames × two players gave **6,300 timed frames**. The brackets give the full range of trial medians. The rightmost column counts paired trials with lower Rust GPU time. Chrome 159.0.8154.113 used ANGLE on the M1. Rust used wgpu on Metal.

| View | Rust GPU ms [range] | Web GPU ms [range] | Rust p90 | Web p90 | Rust led |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 · Mamamag | 3.76 [2.47–10.54] | 8.88 [8.69–10.23] | 8.16 | 10.59 | 4/5 |
| 2 · Reed beds | 3.64 [3.04–10.21] | 8.47 [7.98–14.64] | 7.05 | 10.67 | 5/5 |
| 3 · Río Llaviucu | 4.92 [3.71–11.94] | 10.19 [9.49–17.61] | 8.45 | 13.26 | 5/5 |
| 4 · Descent | 4.91 [3.36–9.63] | 7.62 [7.01–10.35] | 8.16 | 9.63 | 5/5 |
| 5 · Forest | 9.14 [7.51–25.03] | 6.24 [5.85–6.65] | 12.99 | 8.28 | 0/5 |
| 6 · Gravel bend | 5.13 [4.12–9.90] | 5.79 [4.26–6.17] | 9.22 | 8.30 | 3/5 |
| 7 · Llaviucu | 5.70 [4.67–13.67] | 6.26 [5.59–6.95] | 10.92 | 8.40 | 3/5 |

Giving each view equal weight, the mean of the four upper-view GPU medians fell from 8.79 ms to 4.31 ms in Rust, a 51% reduction. CPU submission went from 5.30 ms to 2.40 ms. For the three lower views, Rust averaged 6.66 ms GPU and 3.15 ms CPU submission, versus 6.10 ms and 1.13 ms for the field walk. The small median advantages at the bend and lower lake reversed in two trials each. The web walk also delivered better 90th-percentile GPU times at both places.

The GPU timer covers the Metal render passes or the WebGL draw. CPU submission spans scene updates and draw submission, which differ in scope. Completion includes a Metal queue wait or a WebGL single-pixel readback. These intervals overlap. No timing includes loading, the final display refresh or input latency. Some unrelated workloads were active on the Mac. Small differences and individual slow frames should be treated with caution.

[All timed frames](dist/Comparison/data/frames.csv) · [Per-view statistics](dist/Comparison/data/summary.json) · [Camera poses](dist/Comparison/data/poses.json) · [Input hashes](dist/Comparison/data/sources.json) · [Build hashes](dist/Comparison/data/build.json)

## How much did the vegetation cost?

Three additional pairs in Rust compared the same 90-frame sweeps with plants enabled and disabled, for another 1,620 measured frames. The V switch also disables nearby foliage shadows and plant contact shading. The terrain, water and rocks remain. The two time columns are medians across trials. The percentage is the median of the three paired reductions. These runs happened separately from the web comparison.

| Rust view | Plants on | Plants off | GPU time saved [range] |
| --- | ---: | ---: | ---: |
| Reed beds | 5.83 ms | 3.89 ms | 22% [9–33%] |
| Forest | 7.09 ms | 3.47 ms | 51% [32–52%] |
| Gravel bend | 5.87 ms | 3.19 ms | 46% [45–47%] |

[Forest on](dist/Comparison/data/forest-on.png) · [Forest off](dist/Comparison/data/forest-off.png) · [All plant test frames](dist/Comparison/data/plant-cost.json)

The lower walk [reuses its shadow map](cache/source/experiments/flight/llaviucu/scene.js) while the Rust [nearby shadow pass](src/graphics.rs) runs each frame. I would time that pass separately, then compare a cached shadow map with the current moving shadows. The vegetation test measures several things together and cannot assign the difference to shadows alone.

## What to look for

- **1–3** · Check the Mamamag skyline, reed patches and outlet against the upper game. The ground and mapped water come from the same inputs. Rust has its own surface shading, sky, reflections, grass and distance thresholds.
- **4** · Look downriver. The main web terrain ends partway down this view. Rust continues into the second terrain grid. The two renderers have different amounts of scenery to draw.
- **5–6** · The forest trail and gravel bend are useful checks on close geometry, plant placement, bark, ground cover and shadows. View 5 includes the original field plant positions with different lighting. The web field walk has a perched bird. The prototype omits wildlife.
- **7** · Rust adds lake water and a reflection over the field walk's aerial texture. The lake height and extra woodland on slopes outside the sampled stand are modeled. None of these views establish real trail access.

## Checks on the player

- Rust 1.101.0. Formatting, Clippy with warnings denied, seven release tests, the locked release build and the JavaScript and shell syntax checks passed. Cargo reports a future-compatibility warning in the transitive dependency `block 0.1.6`. The current build works.
- All 17 runtime inputs and the frozen source hashes were checked. The app includes the player, shaders, preprocessed inputs and scenery credits. It ran from outside the checkout and its local code signature verified before and after the run.
- The water test sampled the 4,882 m modeled centerline at intervals of at most one meter, checking both lake connections, a submerged bed and downstream elevations. The largest downward step was 0.652 m. A separate test checks the field grid at its northern and southern edges.
- The automated window check exercised map clicks, changing stations, camera movement, walking and flying, the tour, help, the HUD, vegetation, wind and resizing. The [complete route trace](runs/bundle-tour/trace.json) visited all seven stops over 108.2 simulated seconds in 1,083 rendered steps. The minimum sampled clearance from the terrain triangles was 1.27 m. This is a regression check, independent of the timing runs.
- I inspected the [opening](runs/bundle-smoke/frame-0.png), [forest](runs/bundle-smoke/frame-2.png), [map](runs/bundle-smoke/frame-1.png) and [guide](runs/bundle-smoke/frame-3.png) at 1120 × 720 and the [small map](runs/bundle-smoke/frame-21.png) at 760 × 510. The map now hides the underlying labels and uses the lower terrain to its northern boundary. The hatched area is intentionally outside both sources. The flight scenes retain some visible changes in detail with distance.
- The window check deliberately waits to read back and encode PNGs while jumping and resizing. Its on-screen frame counter includes that work. The benchmark captures the stills outside the timed sweeps.

## Comparison viewer checks

The divider, Home, End and arrow keys, previous and next controls, all seven choices, table navigation, expanded data links and offline image loading passed in local Chrome. The comparison has one header, no toolbar above the image and one station-control row next to or below the image. No horizontal overflow, clipped comparison columns, missing local links, network requests or console errors appeared at the checked sizes. The compact layouts keep the additional metrics in the selected view.

| Chrome viewport | Before adjustment | Finished view | Image share of the initial viewport |
| --- | --- | --- | ---: |
| 1440 × 900 | [First layout](runs/draft-qa/1440-initial.png) | [Mamamag](runs/report-qa/1440-initial.png) · [Measurements](runs/report-qa/1440-method.png) | 60% |
| 1024 × 768 | [First layout](runs/draft-qa/1024-initial.png) | [Forest](runs/report-qa/1024-forest.png) | 80% |
| 390 × 844 | [First layout](runs/draft-qa/390-forest.png) | [Forest](runs/report-qa/390-forest.png) · [Measurements](runs/report-qa/390-method.png) | 30% |
| 320 × 640 | [First layout](runs/draft-qa/320-initial.png) | [Mamamag](runs/report-qa/320-initial.png) | 32% |

The earlier layout screenshots used a short development run. Its numbers are excluded from the final measurements. The laptop view now puts the controls below the full-width image. The narrow views keep the two images at their original aspect ratio, so the full scene remains visible when the divider moves. These are browser viewport tests. Physical touch devices, other browsers and other GPUs remain untested.

## Scope

This is a local Apple Silicon build for testing. It has no missions, audio, saving, controller support or collisions with individual plants and rocks. The itinerary is a camera tour. The tests do not certify an entire game port, behavior on another device, or real-world geography. No publication, site change or global Rust installation was made.
