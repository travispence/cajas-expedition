# Flowers on the hummingbird route

A long red tube in woodland and a pair of tiny violet bells in the high páramo offer different views of a feeding bird. Look along the flower from the side, then watch the bill move forward and back. The uppermost bare twig gives a clear view of the same bird at rest.

## Botanical references

The [plant models](../../../experiments/flight/js/avifauna/nectar.js) take their silhouettes and colours from four regional plants. The guide establishes the broad setting. Every individual shrub, perch and feeding visit is simulated.

| Field cue | Botanical reference | Features retained |
| --- | --- | --- |
| Pena pena | [*Fuchsia vulcanica*, ETAPA, entry 65](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_PLANTAS_2012_FINAL-edited.pdf?ver=2018-11-07-074825-823#page=29) | Lower páramo woodland remnants, reddish stems, broad paired leaves and hanging pink-red flowers. Four triangular sepals spread around four inner petals. |
| Cucharillo or gañal | [*Oreocallis grandiflora* in Mazán and Llaviucu, Universidad de Cuenca](https://rest-dspace.ucuenca.edu.ec/server/api/core/bitstreams/192fd73b-f7fe-48af-abc2-1a61aedbd945/content#page=3) and [INAIGEM botanical description](https://repositorio.inaigem.gob.pe/server/api/core/bitstreams/55635845-c4f6-4096-91bb-308c47ff7f6b/content#page=8) | A woody shrub with broad alternate leaves. The ends of its branches carry upright sprays of narrow cream and pink flowers with protruding styles. |
| Zarcillo sacha | [*Brachyotum jamesonii*, ETAPA, entry 77](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_PLANTAS_2012_FINAL-edited.pdf?ver=2018-11-07-074825-823#page=32) | Grass páramo and Polylepis woodland. Opposite pointed leaves, paired dark-purple tubes and contrasting pink-red sepals. |
| Ribes | [*Ribes lehmannii*, ETAPA, entry 63](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_PLANTAS_2012_FINAL-edited.pdf?ver=2018-11-07-074825-823#page=28) | Grass páramo and Polylepis woodland. Lobed leaf margins and trailing clusters of short salmon-pink flowers with yellow interiors. |

## Interpretation and limits

- A modeled forest belt and elevation guide the choice of shrub. Lower terrain up to 3,400 m favours the woodland forms. Forest and scrub extend the transition slightly higher. Above 3,660 m only the two highland forms are selected. These thresholds tune the simulation. They are not botanical range limits.
- Long bills favour longer woodland tubes. That choice improves visibility of the feeding motion. It does not establish a species-specific pollination relationship, a plant observation, or which plants feed a particular wild bird. The [regional nectar study](https://onlinelibrary.wiley.com/doi/10.1002/ece3.72200) gives context for interactions across several plant groups in southern Ecuador.
- [Wildlife](../../../experiments/flight/js/wildlife.js) retains the existing chuquiraga-like shrub for the Violet-throated Metaltail and at the first shrub of a new Ecuadorian Hillstar territory. The [ETAPA bird guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=11) specifically discusses hillstars at chuquiraga.
- Each model has two cached branch layouts. Plants vary in rotation and scale. Smaller leaves are slightly enlarged, some flowers angle farther outward, and inner foliage and flower counts are simplified to keep the models legible. Flowering time, plant population density, leaf hairs and fine floral anatomy are outside this study.
- Each plant uses a single mesh of 3,208–4,290 triangles, with five to eighteen accessible flower centres in its own coordinate system. A bird stands on the upper surface of a horizontal branch. The target follows the centre of the petal entrance when the plant is transformed into the landscape.

Run `node --test experiments/flight/tests/avifauna-nectar.test.mjs` to check habitat selection, shared assets, twig support, flower openings and the hummingbird's flight from perch to flower. The checks cast rays at three approach angles for every feeding point. They do not establish collision clearance for every wing stroke or nearby piece of terrain.
