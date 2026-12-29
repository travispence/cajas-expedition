# Natural Andean light

The aim is a continuous view from the trail to the opposite rim of the valley. The useful checks are a low, straight pass over grass, a walk out of tree shade, a turn towards the light after rain and a long view across several ridges.

## What the renderer uses

- **Relief.** Eight directions on the 40 m elevation grid estimate sky visibility and distinguish hollows from exposed shoulders. The renderer combines those estimates with the footprints of rock shelves and woodland. It projects the rise of the game’s summit meshes onto the lighting and reflection height map, so a crag can block light without changing the surveyed heights.
- **Stone and soil.** The ground, exposed ledges and large cliffs share a direction for mineral seams. Fine grain falls away as it gets smaller than a pixel. Damp ground absorbs light. Smooth wet faces catch a narrow highlight while moss keeps a diffuse finish. The fitted trail uses the direction of the same sun for its gravel.
- **Canopy.** One local 384 × 384 map holds contact beneath roots, fine grass, crowns and boulders. Projecting the crown and rock channels towards the sun carries soft shade onto the terrain, trail and low plants. A close shadow map resolves branches, as described under **Tree shade**. Cuts, regrowth and broken boulders refresh the local map. The far woodland colour is a static estimate of the stand.
- **Tree shade.** [Tree shadows](../../experiments/flight/js/tree-shadows.js) come from one [window](../../experiments/flight/js/shadow-window.js) that leads the camera, reaching 32 m each way on a 2048 px map (18 m on 1024 px for compact devices). Every tree in it casts at full size, including the trees of the Llaviucu valley. The rim fades into the painted shade, so a shadow is settled long before the hiker reaches it. In first person the map is redrawn every second frame. The ground reads the map's depth buffer with five lookups that the GPU compares and blends in hardware. They match the softness of the seventeen single lookups that every other material still uses.
- **Order.** Plants and rocks draw before the ground, and the sky comes last. Each plant batch starts with its nearest groups. The ground has the most expensive shader, and it is skipped wherever a leaf already covers it.
- **Scale.** The mipmaps of the existing turf texture carry overlapping grass fans. Large clumps and ground colour follow the same shelter map. Each fan's seeded height variation and the camera projection control how quickly fine straw blends into the field. Zooming in restores the fine pattern. Each distant crown keeps its artwork when the camera turns. The lens, logical viewport height and user’s forest range control the transition to stand colour. A full-resolution offscreen target can ask for more detail. Adaptive buffer resizing alone cannot move that threshold.
- **Motion.** The camera’s horizontal travel guides the next plant pages and up to two cells of fitted terrain. Only the current 7 × 7 terrain window replaces source triangles. A fast descent can build the intermediate tufts in stages above 32 m. A close approach, a stationary view or a long lens requests the complete disk. The underlying continuous turf stays present.
- **Occlusion.** Static ledges share 128 m patches across rock shapes. Each bound includes every transformed vertex, the taper endpoint and travel before a visibility refresh. A patch can be rejected only behind an unbroken strip of intervening terrain. The original triangles remain available for movement and contact.
- **Ridges.** The detailed mesh moves surplus rows onto retained rows from 1,360 to 2,075 m. At the 2,100 m switch both draw ranges describe the same non-degenerate triangles, vertex normals and weathering. The detailed contact mesh remains fixed.

Habitat, water levels, elevation samples, plant seeds and save formats are independent of these estimates. Shadows, wetness, exposed strata and slope colour are visual interpretations. They are unsuitable for inferring real trail conditions.

## Cost and fallbacks

The 581 × 498 eastern-valley grid packs habitat and lighting into one RGBA8 terrain sampler. Its desktop layout is 1,162 × 1,494 (6.62 MiB). The compact layout is 581 × 996 (2.21 MiB). These are pixel payloads for one copy, excluding driver storage, temporary arrays and the original habitat texture used by water. The local RGBA8 contact map is 576 KiB. The extra crest and shelter calculations run during world setup. The new lighting needs no additional scene pass.

The ground shader is large enough that code which never runs can still slow it down. On an M1, the loops for water rings and boot prints cost about a sixth of a bare-ground frame with no ring or print on screen, because they used `break` and `continue`. Keep loops in this shader bounded by their live count, with a plain `if` inside. Time any addition with the plants hidden, and time it both present and removed.

Coarse-pointer devices use the compact map. Low quality skips the displaced near canopy and fine strand shadow. Canvas shades terrain vertices, samples a small repeating grass field and caches nearby live tree cover at the trail mask. Camera travel, lens choice and plant state still come from the game.

## Measured comparison

Two local copies held unrelated work constant. The baseline was the game at the start of the overhaul. Each version used Chrome 159, WebGL 2 with ANGLE Metal on a 16 GB M1 MacBook Air, High quality and a fixed 1280 × 720 drawing buffer. Each row covers two passes per version, each with 36 warm-up frames followed by 120 measured frames.

| Route | Submitted triangles per frame, original → revised | Change | 95th percentile frame interval, ms |
| --- | ---: | ---: | ---: |
| Sprint | 1,854,907 → 1,674,156 | −9.7% | 83.3 → 50.0 |
| Low glide | 1,518,251 → 1,341,911 | −11.6% | 116.7 → 116.7 |
| Boost | 1,908,076 → 1,490,591 | −21.9% | 150.0 → 166.6 |
| Woodland | 2,260,422 → 2,039,909 | −9.8% | 66.6 → 66.7 |
| All 960 frames per version | 1,885,414 → 1,636,642 | −13.2% | 116.7 → 100.0 |

The paired replay stopped after four complete routes because of high system load and memory pressure. Mean FPS went from 21.9 to 22.4. The median frame interval stayed near 33 ms, the 99th percentile went from 200 to 233 ms and the 1% low fell from 3.5 to 3.2 FPS. The geometry reduction was consistent. These timings precede the last change to grass colour and edge filtering. They cannot establish a sustained speedup. Boost flight can still hitch.

Separate image checks used 30 desktop views, eight Low portrait views with touch and reduced motion emulated on the Mac, and eight Canvas views. Physical phone performance remains unmeasured.

The final three-route film was recorded at 180 frames per route. The revised game submitted 1,504,333 triangles per frame, down 14.8% from 1,764,825. Frame by frame, the last grass filter adjustment left draw calls and triangle counts unchanged in all 540 frames. These routes omit the woodland walk. The film uses a fixed path and includes capture overhead, so its playback rate cannot measure gameplay speed.

### The moving edge

The image test follows a two-metre grid of ground points across 120 frames per route after 24 warm-up frames. It compares 5 × 5 pixel patches from the same points on successive frames. The projection, seed, weather and sample counts matched for each version. The frame clock is fixed at 60 Hz for this check.

| Route | Largest contrast drop, original → revised | Mean brightness change | Changes over 12 brightness units |
| --- | ---: | ---: | ---: |
| Ground pass | 0.59 → 0.43 | 2.47 → 2.26 | 2.34% → 2.26% |
| Low glide | 0.82 → 0.69 | 1.89 → 1.63 | 0.36% → 0.22% |
| Boost | 1.87 → 1.12 | 1.99 → 1.80 | 1.38% → 1.86% |

The existing `strongestDrop` test scans for a loss of contrast between adjacent 15 m strips at boundaries from 75 to 435 m ahead. Contrast is the standard deviation of brightness within a patch on a 0–255 scale. Comparing the largest loss along the entire route catches an edge that simply moved farther away. The last column counts large changes at individual points. It rose on boost despite the smoother average. Lighting, occlusion and parallax all affect this test.

## Reproduce the comparison

Run `npm start` in one terminal. The following commands use the local player and Playwright with an installed Chrome browser. Set `PLAYWRIGHT_MODULE` to the local Playwright package path if the project cannot resolve it. Use fresh output directories for each run.

```sh
export CAJAS_BROWSER_CHANNEL=chrome
desktop=grove,puddles,rain,night,shore,low-pass,forest-pass,high-pass,bank-run,plateau,luspa,ridge-togllacocha,ridge-west,ridge-north,ridge-diablo
portable=plateau,low-pass,grove,forest-pass,rocks,rain,shore,golden
node tools/replay-landscape.mjs --out /tmp/cajas-views --frames 0 --views "$desktop"
node tools/replay-landscape.mjs --out /tmp/cajas-portrait --frames 0 --phone --quality low --reduced --views "$portable"
node tools/replay-landscape.mjs --out /tmp/cajas-canvas --frames 0 --canvas --views "$portable"
node tools/vegetation/benchmark.mjs --out /tmp/cajas-crossings --mode transition --quality high --policy high --routes sprint,glide,boost --frames 120 --warm 24 --hz 60 --repeat 1 --width 1280 --height 720
```

For a paired timing run, serve a second copy containing the baseline with `CAJAS_PORT=8795 node start.mjs`. Keep the planting policy identical. The first copy uses the default port 8794. To measure a single checkout, omit both reference options.

```sh
node tools/vegetation/benchmark.mjs --out /tmp/cajas-light-timing --mode route \
  --quality high --policy high --routes sprint,glide,boost,grove,storm,vista,shore \
  --frames 120 --warm 36 --repeat 2 --width 1280 --height 720 \
  --reference http://127.0.0.1:8795/experiments/flight/ --referencePolicy high
node --test experiments/flight/tests/world-continuity.test.mjs
```

Check the pose, projection, actual buffer, quality, seed and weather before comparing images. The timing harness alternates renderers within each route. Pool the frame intervals before computing rates or quantiles. Triangle counts include submitted geometry that may be hidden. The transition pass reads back small patches around fixed points on the terrain. It includes parallax, weather and occlusion, so use it alongside the matched images and motion replay.
