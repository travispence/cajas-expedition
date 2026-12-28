# Stream boulders

Look just above the water for a White-capped Dipper. Along the lower streams, a Black Phoebe may also use a low bank perch. [The guide notes](water.md) describe their ranges and field marks. These individual rocks and their moss and lichen are simulated scenery.

When a natural perch is unavailable, [createStreamRock](../../../experiments/flight/js/avifauna/stream-rock.js) supplies a small version of the [Taller moraine boulder](../../../experiments/flight/js/taller-boulders/rock.js). A darker splash zone faces the stream and the flatter, drier crown sits 31–45 cm above the bank. Moss grows in olive cushions on the shoulders. The paler, thinner patches represent lichen. The crown has a clear landing area for both feet.

## Placement

Use a stable integer seed. Set the root on dry ground, with local −Z pointing towards the stream. Reserve 60 cm around the centre. The skirt extends about 15 cm below the root to meet uneven ground. Keep the crown level and avoid abrupt drop-offs. Turn the mesh about Y, then use `mesh.localToWorld(perch)` to set the bird's position. The returned local perch vector is unique to this placement.

The mesh is a single draw with 1,090 triangles, vertex colours and no textures. The eight shapes share one material. Remove the mesh with its site and call `disposeStreamRockAssets()` only at wildlife teardown. The asset supplies a foot position for birds and adds no player collision geometry.

Run `node --test experiments/flight/tests/avifauna-stream-rock.test.mjs` to check the footprint, contact across the crown, both bird models' feet under rotation and translation, shared buffers and cleanup.
