# Hummingbirds of Cajas

The [model profiles](../../../experiments/flight/js/avifauna/hummingbirds.js) add 23 species to the [original Violet-throated Metaltail](../../../experiments/flight/js/birds.js). Together they cover the 24 hummingbirds in the [ETAPA inventory](../ETAPA-BIRD-PLAN.csv). The original bird keeps its saved identity and calls. It shares the revised wing, eye and feather treatment.

## Looking for them

**Llaviucu.** The [valley account, pp. 44–45](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23) names the Rainbow Starfrontlet, Shining Sunbeam and Sword-billed Hummingbird among twelve hummingbird species recorded there. Look for a multicoloured crown over rusty flanks, a cinnamon bird with a bright patch low on the back, or an exceptionally long bill. The guide gives different upper limits for the Sword-billed Hummingbird in the species account (3,300 m) and checklist (3,500 m). The lower limit of those two ceilings is the cautious choice for placement.

**Toreadora and Illincocha.** The [Toreadora account, pp. 46–47](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=24) places the Violet-throated Metaltail near Polylepis. The [Illincocha account, pp. 48–49](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=25) also names the Ecuadorian Hillstar and Blue-mantled Thornbill. The male hillstar has the violet hood of the local *jamesonii* form, based on [INABIO’s description of the two forms](https://inabio.biodiversidad.gob.ec/2024/08/13/se-confirma-la-existencia-de-al-menos-una-localidad-de-contacto-entre-las-dos-subespecies-del-colibri-oreotrochilus-chimborazo/).

**East and west.** The guide records the Lesser Violetear, Speckled Hummingbird, Collared Inca and Chestnut-breasted Coronet in western forests, and the Rainbow-bearded Thornbill at Migüir. It places both pufflegs and the Viridian Metaltail on the eastern side. The profiles carry these broad preferences. A report from one side alone cannot establish absence from the other.

Trees, flowers, feeding times and exact positions are simulated. A modeled shrub can stand in for a different nectar plant. A visit in the simulation provides no evidence that the real bird pollinates that plant. Some elevations in the 2012 guide may lie outside available terrain. The checklist records park and surrounding-area species.

## Reading the names

The 2012 checklist entries map to the [Cajas National Park checklist in Avibase](https://avibase.bsc-eoc.org/checklist.jsp?region=ECaz01). Preserve the source names in the historical inventory. These rows need particular care when searching for recordings.

| Inventory row | ETAPA 2012 | Current profile | Reason |
| --- | --- | --- | --- |
| 38 | *Colibri thalassinus* | *Colibri cyanotus* | Lesser Violetear, the southern part of the former Green Violetear group |
| 42 | *Patagona gigas* | *Patagona peruviana* | Northern Giant-Hummingbird, following the [October 2026 Clements update](https://www.birds.cornell.edu/clementschecklist/updates-and-corrections-october-2026/) |
| 51 | *Eriocnemis vestitus* | *Eriocnemis vestita* | Glowing Puffleg, revised ending |
| 55 | *Rhamphomicron microrhynchum* | *Ramphomicron microrhynchum* | Purple-backed Thornbill, corrected genus spelling |

## Scale and movement

The models use ETAPA’s [pp. 20–21](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=11), [pp. 22–23](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=12) and [pp. 24–25](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=13) for size ranges, appearance and natural history. The profile geometry, colours and animations are original interpretations. Relative wing speeds, bill curves, feather lengths and flight paths are approximations. The feather shader varies the sheen of the upperparts with the view and light direction. It does not model measured spectra.

- A neutral model’s stated length is the axial distance from the bill tip to the end of its longest tail feather. The Sword-billed Hummingbird uses the guide's 13.5 cm as head, body and tail plus a 10 cm bill, consistent with [Cornell Bird Academy](https://academy.allaboutbirds.org/meet-the-sword-billed-hummingbird/). Its raised bill and the Mountain Velvetbreast’s downcurved bill use different centre lines.
- Both trainbearers have separate curved outer feathers with space between them. The Black-tailed Trainbearer measures 24 cm or 13 cm depending on plumage, the Green-tailed Trainbearer 16 cm or 11 cm. They keep the same body and feeding reach across variants.
- Compare the [Glowing Puffleg](https://www.peruaves.org/trochilidae/glowing-puffleg-eriocnemis-vestita/) and [Sapphire-vented Puffleg](https://birdscolombia.com/2020/09/06/calzoncitos-colilargo-sapphire-vented-puffleg-eriocnemis-luciani/). Each leg carries a moving white tuft. The larger bird has a bluer forehead and a longer tail. Compare the [Rainbow-bearded Thornbill](https://www.peruaves.org/trochilidae/rainbow-bearded-thornbill-chalcostigma-herrani/) and [Blue-mantled Thornbill](https://www.peruaves.org/trochilidae/blue-mantled-thornbill-chalcostigma-stanleyi/) by crown and tail.
- Each hovering bird aims from a distance calculated from its bill, head, breast and feeding angle. All use the existing flight, perch, insect pursuit and nectar routines. The reference text includes clinging, territorial behaviour and leaf feeding, which do not all have dedicated animations.

## Following a visit

Try [Fuchsia](../../../experiments/flight/?notebook=plant:fuchsia-vulcanica) for the sword-bill and [Ribes](../../../experiments/flight/?notebook=plant:ribes-lehmannii) for a long train. Leave some room under the flower. In a guided watch, the first visit favours a visible blossom on that shrub. The time spent in flight and the positions of plants and birds are simulated. A shorter bill can leave the bird's face outside the petals while its tongue reaches towards the entrance. The probe and flight paths use [the plant's local axis](../../../experiments/flight/js/avifauna/corolla.js). The bird backs clear before flying across the crown. On a perch, the upper eyelid sometimes closes during a glance. Reduced motion keeps the eye open.

With the sibling Taller del Páramo workshop running, see [two continuous visits](http://127.0.0.1:8796/lab/naturalist/?page=history&family=motion) and the [illustrated study](http://127.0.0.1:8796/lab/naturalist/thickets/README.md). The clips use the guided game's slowed clock.

Run `node --test experiments/flight/tests/{avifauna-hummingbirds,naturalist-hummingbird,naturalist-probe}.test.mjs` to check identities, shape, scale, moving ornaments and bill-tip alignment. In a side view, check the short-billed thornbill and long-billed sword-bill on the same flowering shrub. Turn around the two trainbearers to see the space between the outer feathers.
