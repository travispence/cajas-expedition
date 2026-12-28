# Perches at the crown edge

At camera magnification, a flat canopy card can pass through a bird standing on a sampled treetop. The [bough](../../../experiments/flight/js/avifauna/bough.js) carries its feet out and up from the tree's existing tip. It leaves an open space above the limb for the tail, body and bill. The [wildlife system](../../../experiments/flight/js/wildlife.js) chooses the tree and reserves the perch.

The montane form has larger leaves and hanging fruit. The smaller Polylepis form has russet bark, short leaf sprays and no berries. The two silhouettes follow the game's woodland categories. The branch, fruit and position are simulated details and imply no particular host plant, feeding event or field sighting.

## Placing a bird

- Place the mesh origin at the existing crown tip. Point local −Z outward from the trunk by setting the Y rotation to the negative of the outward heading.
- Transform the returned local perch into world coordinates. It lies on the upper facet of a level section running along −Z. Turn the bird a quarter turn either way so both feet rest on the wood.
- Look inward from beyond the crown. A small offset from a perfect side view separates the legs in the frame. Neighboring crowns and the angle of the camera still affect visibility.
- The branch is a visual prop without hiking collision. Remove the instance when its encounter ends. Dispose of cached assets only when shutting down wildlife.

Each instance is one indexed mesh with vertex colors and a shared material. With detailed trees enabled, the woody surfaces sample the existing Taller bark and moss maps. The leaves, fruit and exposed scars keep their own colors. Other settings retain the vertex pigments alone. Two woodland forms, three branch thicknesses and four seeded variants bound the ordinary bough cache at 24 geometries. Montane boughs use 1,244 triangles and high woodland boughs use 992.

The three woodpeckers use a separate broken snag. The bird profile supplies `barkReach` so the feet and tail brace against the near face and the bill reaches it during a probing stroke. Each woodland form shares a snag per body size and reach. Rain pauses probing and leaves the bird upright on the bark. The habitat validation checks shelter and recovery. Removing the tree releases its reserved tip when the bird takes off.

Run `node --test experiments/flight/tests/avifauna-bough.test.mjs` from the repository root. Tests check overhead clearance, both foot positions after rotation, cache behavior and geometry limits. These tests isolate the bough from other tree models. Check a full Guided Watch view when changing canopy cards or camera placement.
