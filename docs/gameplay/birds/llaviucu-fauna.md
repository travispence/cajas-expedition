# Watching Llaviucu’s smaller residents

Four places change with the hour. In Free Explore, wait at the same spot or use the weather controls to change the time. Field walks set the suggested clock and starting position. Each photograph uses the actual animal mesh, including its movement and any intervening leaves.

| Where to look | First watch | Return visit |
| --- | --- | --- |
| Open ground beside the fallen trunk in San Antonio | [06:30 · Yamala](../../../experiments/flight/?watch=llaviucu-valley&site=log) browsing low shoots | [After dark · Guanta andina](../../../experiments/flight/?watch=llaviucu-valley&site=paca) feeding on windfalls |
| Where scrub meets old pasture | [11:00 · Coatí andino](../../../experiments/flight/?watch=llaviucu-valley&site=coati) probing the litter | [17:24 · Lobo de páramo](../../../experiments/flight/?watch=llaviucu-valley&site=pasture) testing a scent |
| The cream flower heads of a Baccharis shrub | [10:18 · Abejorro rojizo](../../../experiments/flight/?watch=llaviucu-valley&site=meadow) among the florets | [18:18 · Murciélago longirostro](../../../experiments/flight/?watch=llaviucu-valley&site=bat) hovering above the shrub |
| Shelter at the wet bank | [11:00 · Araña patona](../../../experiments/flight/?watch=llaviucu-valley&site=web) in a split in the wood | [17:42 · Sapito rayado](../../../experiments/flight/?watch=llaviucu-valley&site=stream) on a Piper leaf |

Try 6× for the mammals and 12× for the spider, frog and bee. A close approach sends the ground mammals back to cover. Step away and wait before trying again. The frog rests its toes on a particular leaf. The bee lifts off and turns within the same spray of florets. The bat can leave the frame and circle back.

## What the sources establish

**Llaviucu woodland.** [ETAPA’s mammal guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_MAMIFEROS_2012_FINAL-edited.pdf?ver=2018-11-07-074817-740) places the dwarf red brocket and Geoffroy’s tailless bat in Llaviucu. It describes a solitary browser in dense cover, the bat’s small nose leaf and dark wing membranes, and insects supplementing its diet at flowers. Its accounts of the other mammals informed the fox’s grey saddle and rusty cheeks, the coati’s dark face and ringed tail, and the paca’s four rows of pale spots and evening feeding.

[Idrovo Cáceres’s Llaviucu study, p. 16 of the PDF](https://dspace.utpl.edu.ec/bitstream/20.500.11962/21847/1/Idrovo_Caceres_Carlos_Ivan.pdf#page=16) lists the culpeo, mountain coati, mountain paca and brocket as mammals in the area. This is a secondary list in a beetle study. It does not measure mammal abundance. The journal follows the Mammal Diversity Database for the [brocket](https://www.mammaldiversity.org/taxon/1006298/), [coati](https://www.mammaldiversity.org/taxon/1005889/) and [culpeo](https://www.mammaldiversity.org/taxon/1005954/). The field notes preserve the names used in older sources.

**Bank.** The [park amphibian guide, pp. 90–91 and specimen list](https://www.amarufundacion.com/publicaciones/Guia-de-Anfibios-Reptiles-Peces-del-Parque-Nacional-Cajas.pdf#page=90) places *Pristimantis w-nigrum* at Llaviucu, cites a record from Zurucucho in 1892 and describes its leaf cover, toe pads, dark bars and pale flanks. The selected leaf and active hours are inferred. The field photograph does not associate this animal with one of the background frog recordings.

[Huber et al. 2023, pp. 19–23](https://doi.org/10.5852/ejt.2023.909.2351) named *Priscula llaviucu* after the type locality. They found the spiders deep in sheltered places at ground level in 2021. The type male measured 5.8 mm in body length with a first leg of 27.9 mm. The model gives it a high, spotted abdomen, dark rings on the long ochre legs and paired shorter mouthparts. The hollow in the game illustrates that shelter. The original collecting locality is on the eastern side of the lake, away from this simulated stream stop.

**Regional evidence.** [Padrón et al. 2025, pp. 22–23](https://pure.au.dk/ws/files/445624810/Padr_n2025_16487_Bombus.pdf#page=23) report *Bombus rubicundus* in forest at 3,160 m in Cajas. They do not name this valley. The model represents the red and black worker form with dark wings. The meadow visit is an inference. Neither the bee nor the bat has a verified association here with this individual shrub.

## Simulation and limits

These animals are original articulated models. No new photos, field audio or recordings were imported. The [journal entries](../../../experiments/flight/js/llaviucu/fauna-list.js) retain local or regional evidence links. Exact locations, proximity responses, feeding sites, poses, dimensions and clock windows serve observation in the game. Local here means reported from the wider Llaviucu area, including historical records. The encounters do not estimate the probability of a real sighting, current population, or use of any exact point.

The simulated time split is 06:00 and 18:00 at the log and meadow, 08:00 and 17:00 at the bank and pasture. The program trades short bouts of motion for longer opportunities to use the lens. For visibility in the lower-resolution renderer the bee is shown at 1.18× its sculpted length and the spider at 1.64× with thickened legs. The camera records the same models that appear in free movement. A disabled vegetation layer also removes the animal depending on its leaf or flower.

Run `node --test experiments/flight/tests/llaviucu-fauna.test.mjs` for timing, framing, rig budgets, physical host attachment and retreat checks.
