# A walk from the lake to San Antonio

From the [north shore](../../../experiments/flight/?watch=llaviucu-valley&site=flock), watch the lower branches. The mixed flock can move sideways between four different tree crowns. At the [passion vine](../../../experiments/flight/?watch=llaviucu-valley&site=nectar), look **below** the long pink tubes. On a sunny visit to the [recovering pasture](../../../experiments/flight/?watch=llaviucu-valley&site=meadow), the small cream flowers have a different visitor.

Travel west along Ruta 7. At the [arrayán](../../../experiments/flight/?watch=llaviucu-valley&site=epiphyte), bring the spotted orchid into focus, then pull back to trace the branch to its host. Check the next fork for a bromeliad. In [San Antonio](../../../experiments/flight/?watch=llaviucu-valley&site=shade), the dark canopy is much higher than the feeding branches. Look for a long tail below the leaves. At the [fallen trunk](../../../experiments/flight/?watch=llaviucu-valley&site=log), compare the low ferns and the tree fern behind the clearing. Return after sunset.

## What is mapped

The [geography notes](llaviucu-geography.md) distinguish the surveyed lake and trail data from the inferred habitat margins. The [plant records](../../../experiments/flight/js/llaviucu/flora-list.js) give separate sources and evidence for each of 30 study subjects. Some are recognizable groups such as mosses. A model of a fallen bole also provides cover. Its presence is simulated and it has no separate species record.

The encounters occupy one continuous landscape. All individual roots, flower positions, associations on a particular tree and animal perches are simulated. They do not mark real plants or animal locations. On the valley floor, the wet meadow favors sedge colonies and the recovering pasture has islands of scrub. Tall trees recur inside the forest and more sparsely along its margins. The simulator skips open water, stream channels, trail treads, large rocks and steep slopes. The small gaps in the existing woodland at five bird watches are fixed so turning the camera does not change the path.

## How rendering and photography work

- [The planting plan](../../../experiments/flight/js/llaviucu/forest-plan.js) seeds 24 m squares separately for canopy, shrubs and forest floor. The actual terrain under each root sets its height. Fallen wood checks the ground at both ends. The orchid, moss, lichen and bromeliad grow at the forks of their hosts, using the very same transforms as the birds.
- [The forest renderer](../../../experiments/flight/js/llaviucu/forest.js) loads nearby squares and drops them on departure. The park's original landscape still supplies distant tree cover. The detailed plants at observation sites take priority, then nearby silhouettes gain detail over successive frames. The upper canopy above 4 m uses the existing wind controls. Dropping the woodland slider to zero also hides the hanging plants and their canopy shade.
- The lens compares the exposed scene with one stem hidden, even when several share a WebGL draw. It considers up to six centered botanical subjects at once. Move the lens over another plant to test its own silhouette. Software rendering uses a smaller pool of individual meshes, keeping the same contact points.

## Checks and limits

Run `node --test experiments/flight/tests/llaviucu-forest.test.mjs`. A repeatable camera walk across 70 m of sloping test ground checks the loading and mesh pools. With Balanced settings its separate peaks were 59 active tiles, 212 plant instances, 63 draws and 76,000 triangles. The test also checks that moving away and back recreates the same vegetation, that the original Ruta 7 watches retain their sightlines and that hiding one flower leaves its neighbor drawn.

A separate terrain survey used the park height and trail data at the first 14 viewpoints, a 68° camera at 16:9 and Balanced quality. All study plants had ground or branch contacts. After detail settled, the largest contributions of this layer were about 81,000 triangles and 56 draw batches in the instanced path, and about 5,200 triangles in software. These are component counts, not full-game frame rates. Weather, other organisms and neighboring foliage can still obscure a subject.

### Full landscape

Local Chrome with WebGL on this Mac, 1,280 × 800 window and 819 × 512 landscape buffer. The player entered each location from Free Explore in order and sampled its live counters after about eight seconds. These figures include terrain, animals, water and existing vegetation. A bird taking flight, adaptive detail, moving clouds and other work on the machine can change them.

| Same starting view | Triangles before → after | Draw calls before → after |
| --- | ---: | ---: |
| Llaviucu south bank | 610,668 → 627,520 | 146 → 233 |
| Ruta 7 guan | 2,001,928 → 2,042,638 | 212 → 303 |
| Ruta 7 jays | 2,161,310 → 2,153,510 | 290 → 189 |

Including the hacienda, fruiting tree, shaded canopy, hanging flowers, reeds and fallen trunk, all nine final samples were between 57 and 60 fps. The heaviest new stand in these samples was at the passionflowers, with 231 plants and 78,210 triangles. The first three observations show why triangles alone can miss a cost. The south bank and guan views both gained draw calls. This was a spot check of settled views. It cannot establish a speedup, streaming latency or frame rates on another device.
