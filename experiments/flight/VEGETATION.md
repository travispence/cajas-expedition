# Plant survey

Open [Plant survey](./?watch=vegetation) from **Tools**, press **Shift + V** during an outing, or go to **Settings → Graphics → Scenery detail**. The outing pauses while you inspect the landscape. Press **Esc** or close the survey to continue from your previous camera.

## Three ways to use it

**Find a flower.** Choose **Grassland** and open **Inspect**. Tap a plant in the uncovered part of the landscape, or choose a species and use the arrows to step through nearby roots. Drag the landscape to turn. With keyboard focus on the view, use the arrow keys. The circled point marks the selected root. A species entry can include a field mark from the notebook. A rendering batch groups the parts drawn together by the engine.

**Check the distance ahead.** Choose **Fast run** or **Low flight**. For the same ridge crossing in three seconds or two, choose **Boost flight** (300 m/s) or **Top speed** (450 m/s). Keep **Sky held** for the same sunlight and wind. Press **Play** to travel the route, pause on a bank or scrub to a particular point. Minimize the survey for a clear view. Dragging away from a route turns the camera at that position. Choose the route again to get back on it.

**Try another planting.** Open **Layers**. Change **Detail**, adjust **Grass reach** or **Detail range**, or uncheck a layer to hide it. The percentage is relative to the selected preset. Some plants have a fixed set of roots and can only be thinned. Extra seeds fill suitable sites in the grass, flowers, understory and wet margins. Doubling a slider does not guarantee twice as many visible plants. Habitat, overlap and distance still matter.

A preview lasts until the survey closes. **Use this session** keeps the preview for this visit. To keep a detail preset across reloads, use **Settings → Graphics → Scenery detail → Plant detail**. Saved survey views are separate from outing progress.

| Plant detail | Where to start |
| --- | --- |
| Match quality | Let the game manage graphics. With both settings on Auto the outer grass range eases in and out while the nearby planting stays steady. |
| Low power | Start here with a tight graphics budget. Fewer blades and a shorter reach reduce the cost of looking across grass. |
| Balanced | Walk and fly with a mix of near blades, flower colonies and distant cover. |
| High | Check nearby grass, seed heads, reeds and ground beneath woodland. |
| Cinematic | Give larger stands and fine growth more space, particularly in low flight. |
| Photography | Inspect a patch up close or capture a frame. Watch the frame time when moving. |

## Reading the landscape

The habitat, slope, exposure and site moisture are terrain estimates. A dry slope can have wet leaves during a shower. **Rain wetness** shows the current weather effect when the living sky is active. **Wind shelter** estimates how much the local woodland reduces sway. The survey and Canvas sample the nearest terrain cell while WebGL interpolates across adjacent cells. A species name describes the model or notebook entry. Exact placements and growth are simulated. The [data sources](DATA-SOURCES.md) and the [Taller del Páramo credits](../../README.md) describe the artwork and landscape inputs.

**Inspect** chooses a projected root in the open part of the view. Leaves can overlap, so cycle the selection or use a filter to reach a plant behind another. The triangle counts describe submitted geometry, including parts hidden by other surfaces. A trunk and its canopy can come from different batches with the same root. The ground plan below the reading has five views.

| Ground plan | What to look for |
| --- | --- |
| Cached cells | Choose a layer. Compare the cells the camera can see with nearby cells already available for the next turn. |
| Detail levels | Find where detailed geometry gives way to simpler leaves and silhouettes. |
| Density | Check how many entries share a patch. Multiple parts can belong to one plant. |
| Triangle cost | Locate geometry concentrations. Texture cutouts and shadows also take time. |
| Wind & contact | Look for sheltered areas and recent pressure from feet and animals. Resume the sky to watch the wind. |

Choose **Triangle cost** or **Density** and tap a square on the plan. The list beneath it ranks 5 m squares, busiest first. The reading names the largest contributing batch. Choose **Locate** to filter the inspector and mark one of its roots in that square. If all those roots lie outside the open part of the screen, turn the camera or choose a different square. The plan includes submitted plant instances in the displayed area. Static meshes still count in the total for the scene.

To follow a live animal or watch vegetation recover, close the survey and press **O** for the [Field lens](EXPEDITION.md#living-habitats).

## Comparing costs

1. Frame a patch or choose a route. Open **Compare**. Give the view a name and press **Save** to keep the camera, sky, route position and layer settings locally. **Restore** returns to that setup. Up to 12 views fit on this device.
2. Choose **Layered habitats**, **Fewer blades** or **Base density**. The last option runs the current renderer with the original planting density. Check **Compare with base density** for a paired replay.
3. Press **Measure full pass** to replay a route from the beginning, or **Measure this view** to stay put. Each pass warms up for 42 frames and measures 180 more (120 at top speed). Keep the tab visible and the viewport the same size. Resizing cancels a pass and a partial comparison is discarded.
4. Read the recorded passes and use **Export measurements** for a local JSON file. The export retains up to 24 passes. The display rate can cap FPS even as rendering cost changes. Check CPU and GPU time as well. CPU time includes submitting drawing commands. GPU readings require browser support and can arrive late. Missing readings stay blank.

Canvas keeps a smaller set of nearby plant stamps, inspection, layer controls and CPU measurements. The cell plots, detailed models, rendering comparisons and GPU timers need WebGL. Reduced motion removes camera bob and selection animation. A route only moves when started.

For the original renderer, controlled repeats, depth-tested triangle counts, visible roots and density limits, see the [command-line benchmark](../../tools/vegetation/README.md). Keep the local measurements outside the served game.

## How the renderer keeps a plant in place

### From habitat to visible root

1. [The world](js/world.js) supplies elevation, slope, moisture, tree cover, bank and trail masks. [Habitat cells](js/vegetation/cells.js) cache eligible sites in bounded grids. A site's coordinates and variation come from its seed. A cell can be evicted and rebuilt without storing an object in a save file.
2. Existing blades, flowers, shrubs, trees and Taller models keep their locations. [Close growth](js/vegetation/ground.js) fills gaps in suitable patches. [Wildflower colonies](js/wild-flora.js) take their form from nearby plants, test the ground again and leave smaller openings in the grass. The observed flower remains registered with the field camera.
3. [The view batches](js/landscape-visibility.js) reject groups of nearby slots before testing individual roots. The simulation retains the original slots for cutting and recovery. Only changed ranges of the compact visible buffers are uploaded. Upright plants need six floats for position, height and the horizontal axes. Trees and tilted artwork retain the complete transform.
4. [Detail settings](js/vegetation/quality.js) select a stable fraction of each layer. The same rank follows a tree across trunk, crown and silhouette. Distance fades vary by root and change the width or coverage of a plant, never its height. Zoom keeps nearby shapes longer. [Rock plants](js/llaviucu-boulders.js) also use projected size to choose how much geometry the camera can resolve.

### What happens ahead of the camera

A smoothed horizontal velocity places the **preload** region up to 0.24 seconds ahead, including sideways movement in a crosswind. The visible region stays around the actual camera. A jump to another location clears the prediction. Each layer budgets a few new cells at a time. A missing cell in view is filled immediately.

At height the camera can skip the close meadow when the ground is outside its lower plane. The test samples terrain inside the short range and allows for tips and relief. A visible bank, a turn toward the slope or a downward view can bring it back.

At longer range, overlapping tufts and the ground atlas give way to [two scales of grass texture](js/vegetation/hillside.js) in the turf map's alpha channel. Slope and habitat control the mix. This distant texture contributes no root or instance counts. A scene can look fuller even when fewer individual blades are drawn.

### Walking up to a plant

A plant keeps its height from the far slope to the hiker's boots. Three rules hold that steady:

* **Blades** narrow toward their own centre line. Each vertex stores its offset from the middle of its blade, so the shader can thin a leaf without lowering its tip. Only the part within 0.8 m of the lens thins out of view.
* **Cards** stay at full size until the modelled plant behind them is complete, and then dissolve by coverage. Anything drawn as a card needs a model to take over. The hillside clumps share the close tussocks for this reason.
* **Forest models** overlap. In [the valley forest](js/llaviucu/forest.js) `detailBands` gives each level a range that crosses the next one, and both draw during the change. A model that loads late grows in from its own distance. `standDetail` keeps a dense stand within its triangle budget by moving every change a little nearer by the same share. That share drifts with the distance walked and ignores a turn of the head.

### Materials and movement

* [Grass geometry](js/vegetation/blades.js) varies the blades, heads, tufts, fronds and rushes in the mesh. Compatible meshes share a program. The broad meadow, fine shoots and seed heads have different ranges. A filtered four-sample shadow lookup keeps thin leaves inexpensive.
* [Painted plants](js/plant-art.js) use the existing atlas. Cropping the cards and the UVs together removes transparent margins while preserving the painted shape. Puya models hand off to the same rooted atlas entry. [Woodland](js/polylepis.js) adds forks and leaves in display geometry, leaving the original perches and Taller files alone.
* [Wind](js/landscape-weather.js) samples the same gusts and shelter across materials. [Contact](js/brush-contact.js) provides the body, three footfalls, up to four animals and their fading wakes to the vertex shaders. The roots stay put. Canvas estimates compression on nearby stamps.
* [Cut and grazing state](js/plant-cuts.js) and the [habitat simulation](js/habitat-cycle.js) own disturbance, pollination and recovery. Cached terrain contains no permanent cut or visit state. [Root shade](js/vegetation/root-shade.js) gives overlapping vegetation a shared footprint. [Reed beds](js/shore-reeds.js) keep distinct geometry at water level.

Keep the rendering and simulation checks separate. A draw entry can be a branch, a leaf cluster, an atlas shape or a whole plant. The survey reports entries and triangles. Only the offline depth pass measures how many distinct roots actually win pixels.
