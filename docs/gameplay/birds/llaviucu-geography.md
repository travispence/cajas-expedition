# From Laguna Llaviucu to San Antonio

On the south bank, the path passes a group of brick walls. The lake falls out of sight to the east as the river winds across an open floor. Farther west the valley narrows and the forest closes over the trail.

[ETAPA’s bird guide, pp. 44–46][guide] describes a glacial valley with montane forest, páramo, water and pasture. Former grazing areas were already growing back as scrub when the guide was written. It describes the **Uku** circuit, **Zig Zag** lookout and a **2.7 km** walk toward **Bosque de San Antonio**. [Universidad de Cuenca, fig. 4][trail] measures the latter walk from the parking area.

The [Uku circuit](../../../experiments/flight/?watch=llaviucu-valley&site=uku) follows both banks for 2,063 m and pauses at six observation stops. The [San Antonio walk](../../../experiments/flight/?watch=llaviucu-valley&site=san-antonio) pauses at seven stops. They use the same open terrain, movement and collision checks as a person walking unaided.

The simulation uses its existing lakeside paths and Ruta 7. Following the south shore westward from the end of the parking track, 2,700 horizontal metres bring the player to about **(9431, 4553)**. We use the denser woods beyond that narrowing to represent San Antonio. This is an inferred transition, without a surveyed forest gate or a claim that the modern path follows an ancient alignment. These are game coordinates only.

## The old hacienda

[The 2017 SIACOT architectural study, §§4.1–4.3][house] records a cattle estate with stables, drinking troughs and a house on the higher terrace. The name *Antigua Cervecería* on the map captures just one part of its history. Small-scale brewing ceased after difficulties transporting supplies. The authors also document trout stocking in the lake from the 1950s and a sale of 1,300 hectares to ETAPA in 1996.

The survey describes two main blocks with multiple floors. Its field team recorded exposed brick, lime, worked stone, timber and tiles, and ferns and moss on deteriorating balconies. [Rodas Avilés, p. 151][heritage] discusses the mixture of construction techniques. The [mapped remains][block] comprise four separate footprints. Available storey tags describe only two of those pieces. The artwork interprets fragments of the estate. It cannot establish the original volume, the current state of the ruins, or the location of the brewing equipment.

## How the habitat fits the game

- **Lake.** The [east valley data][data] retain IGM 4690, 131,082 m², near 2.84294° S, 79.14625° W. Its fitted water plane is 3,145.5 m. ETAPA describes the valley at 3,160 m. A map pin, a terrain sample and a regional elevation need not coincide. The mapped north pier ends about 22 m short of the game's fitted shoreline. For a walkable landing, the timber deck moves 15.4 m east and 28.6 m south, keeping its mapped length and bearing. The original two endpoints remain in [geography.js][model] for comparison.
- **Survey.** The game grid uses metres east and south. For decimal longitude and latitude, `x = (lon + 79.34) × 111187.1 − 10000` and `z = 9940 − (lat + 2.89) × 110574`. The local OSM archive is the same one used by [build-east-valley.py][builder]. Building and pier positions are rounded to 0.1 m for modelling. This does not imply survey-grade precision.
- **Woodland.** We clipped OSM wood 1122465172 to the study window and generalised its outer ring at 30 m. The source polygon spans both forested slopes and the open valley floor. The two meadow masks interpret openings in the municipal 2010 orthophoto, checked against the existing ESA WorldCover 2021 grid. The masks describe plausible recovery habitat, without assigning grazing histories to specific fields. No new imagery ships. See [imagery credits and terms][sources].
- **Wetland.** The two existing [wetland rings][wet] define a marsh upstream and a broad alluvial flat below. Scrub can return on some of that flat. The simulated river margin stays low, with a separate fringe along the lake. Edge widths and the balance of scrub, woodland and wet meadow are artistic choices. Actual water, tread and rock checks use the player’s terrain.
- **Paths.** The planting mask follows both sides of the loop and the approach to the woods. It is simplified at 0.8 m and rounded to metres. A 50 m distance lookup is enough to place nearby vegetation. Walking still uses the full route. Run `node --test experiments/flight/tests/llaviucu-geography.test.mjs` to check the path fit, study boundary, hacienda and pier.

© [OpenStreetMap contributors][osm], [ODbL 1.0][license]. In addition to the paths in the [east valley builder][builder], the map references [wood 1122465172][wood], wetlands [1122465173][upper] and [1122465174][lower], [pier 296120720][pier] and buildings [617493316][block], [617493317][house2], [617493318][house3] and [617493319][house4].

[guide]: https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23
[trail]: https://dspace-test.ucuenca.edu.ec/bitstream/123456789/45236/1/Trabajo-de-titulaci%C3%B3n.pdf#page=32
[house]: https://revistas.udelar.edu.uy/OJS/index.php/msiacot/es/article/download/1317/1190/3773#page=4
[heritage]: https://rest-dspace.ucuenca.edu.ec/server/api/core/bitstreams/6a3ff275-5dc8-43fc-aa91-b2b7b6dd08d8/content#page=54
[model]: ../../../experiments/flight/js/llaviucu/geography.js
[data]: ../../../experiments/flight/data/east/valley.json
[wet]: ../../../experiments/flight/js/hydrology/wetland-shapes.js
[sources]: ../../../experiments/flight/DATA-SOURCES.md
[builder]: ../../../tools/build-east-valley.py
[osm]: https://www.openstreetmap.org/copyright
[license]: https://opendatacommons.org/licenses/odbl/1-0/
[wood]: https://www.openstreetmap.org/way/1122465172
[upper]: https://www.openstreetmap.org/way/1122465173
[lower]: https://www.openstreetmap.org/way/1122465174
[pier]: https://www.openstreetmap.org/way/296120720
[block]: https://www.openstreetmap.org/way/617493316
[house2]: https://www.openstreetmap.org/way/617493317
[house3]: https://www.openstreetmap.org/way/617493318
[house4]: https://www.openstreetmap.org/way/617493319
