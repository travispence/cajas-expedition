# Lookouts at the forest edge

A chat-tyrant can sit on a thin limb above the leaves where a photographer can compare its eyebrow, chest and tail. The [shrub models](../../../experiments/flight/js/avifauna/thickets.js) supply that perch where a suitable tree is missing. They use three forms drawn from local plant records.

| Simulated site | Look for | Evidence |
| --- | --- | --- |
| Below 3,400 m | Rañas (*Viburnum triphyllum*) has the tallest crown of the three. Broad leaves grow in whorls with cream flower clusters near branch tips. | A [Universidad del Azuay floristic survey](https://dspace.uazuay.edu.ec/bitstream/datos/106/1/06588.pdf#page=73) lists rañas in the Llaviucu forest. [Herbario Azuay](https://herbario.uazuay.edu.ec/muestras/viburnum-triphyllum-538) describes the leaves and forest-edge habit. [Another specimen](https://herbario.uazuay.edu.ec/muestras/viburnum-triphyllum-24) records the cream flowers. |
| From 3,400 to below 3,650 m, and higher forest outside scrub | *Miconia salicifolia* has a narrow, upright shape. Opposite leaves frame small blue-green and purple fruits. | [ETAPA plant guide, entry 13](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_PLANTAS_2012_FINAL-edited.pdf?ver=2018-11-07-074825-823#page=15) describes the form. [Flora del páramo del Cajas, p. 157](https://www.missouribotanicalgarden.org/Portals/0/staff/PDFs/ulloa/FloraParamoCajas_Libro.pdf#page=157) places it in *Polylepis* woods and *Gynoxys* thickets. |
| Other locations at 3,650 m and above | Casha jalo (*Hesperomeles obtusifolia*) branches near the ground. The smaller leaves alternate along thorn-tipped shoots carrying red or dark fruit. | [ETAPA plant guide, entry 7](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_PLANTAS_2012_FINAL-edited.pdf?ver=2018-11-07-074825-823#page=13) records it around *Polylepis* woods and in tussock grassland. |

The [regional flora, pp. 20–21](https://www.missouribotanicalgarden.org/Portals/0/staff/PDFs/ulloa/FloraParamoCajas_Libro.pdf#page=20) describes the 2,900–3,400 m high Andean forest around Llaviucu and Mazán. The game uses this belt and a second transition at 3,650 m to choose an appearance. Both thresholds simplify overlapping habitats. Exact plant positions, the exposed limb, and bird associations are simulated. They do not establish a host preference or a botanical record. The models enlarge some leaves, fruit and flower clusters for legibility and depict one growth stage. These decorations provide no nectar or food interactions.

## Handling the models

Ground foragers also have a small patch of fallen leaves, bank shingle or short tussocks. The first bird of a flock can place one on gently sloping dry ground clear of trails and plant cuts. It follows the local slope. Each of the three cover types has four shared variants. Moving birds can walk out of their patch.

Each call to `createThicket(seed,{elevation,forest,scrub})` returns a new mesh and a local perch point. Place the mesh at ground level, then call `mesh.localToWorld(perch.clone())` for the position under the bird's feet. The branch crosses the local X axis. Nine geometries and one material are shared. Detach a mesh when its cell unloads and leave shared resources intact.

Run `node --test experiments/flight/tests/avifauna-thickets.test.mjs` to check habitat selection, shared geometry, and contact on a translated, rotated and scaled branch. The tests cast rays down onto both sides of the perch and out in twelve directions at eye level. They cover the shrub itself. Nearby terrain and other plants may still hide a bird.
