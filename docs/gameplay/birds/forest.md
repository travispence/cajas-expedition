# Forest birds of Cajas

The [39 forest and edge profiles](../../../experiments/flight/js/avifauna/forest.js) cover ETAPA planning rows 24–30, 62–66, 105–107, 114–135 and 144–145. The [inventory](../ETAPA-BIRD-PLAN.csv) retains the original scientific names. One bird keeps one notebook identity across plumages.

## What to look for

| Habitat | Identification exercise |
| --- | --- |
| Llaviucu canopy | Look above the undergrowth for a large multicolored bill against a blue-gray breast. The Gray-breasted Mountain-Toucan has a substantially longer bill than any of the parrots. Compare the long tail of a Golden-plumed Parakeet with the compact Red-faced Parrot. Both parrots are occasional visitors in ETAPA’s valley account. |
| Llaviucu scrub | Check the tip of the Black Flowerpiercer’s bill for the hook. The Warbling Masked Flowerpiercer has a red eye surrounded by a dark mask on a mostly blue face. |
| High quinua woodland | The Giant Conebill probes loose bark with a straight bill. The Streaked Dacnis has a much shorter bill and searches foliage. Around Illincocha, ETAPA mentions both species. The modeled groves are habitat approximations. |
| Edge of forest and pasture | Distinguish the larger, sooty Great Thrush from the glossy blue-black male Glossy-black Thrush. Their bright bills and legs alone are poor clues. |
| Western montane forest | The Powerful Woodpecker has a pointed crest and white stripes down the sides of its neck. The smaller Bar-bellied Woodpecker has a barred underside and can also use Polylepis. |

The [ETAPA guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173) provides the species accounts, local names, lengths, illustrated field marks and broad habitats on printed pages 16–17, 24–25 and 34–43. Pages 44–49 give the site associations. These are records for an area. The simulation chooses the perch and timing. A modeled species can have no matching patch within the playable terrain.

The [Universidad del Azuay research on Xenodacnis and Gynoxys](https://publicaciones.uazuay.edu.ec/flip/books/libro/uazuay-libro-329.pdf#page=59) describes the attraction of leaf nectar and arthropods to the birds. The game uses high woodland as a proxy. The presence of a simulated bird does not establish a particular host plant.

## Names and altitude

The [CERO 2026 Ecuador checklist](https://ceroecuador.wordpress.com/wp-content/uploads/2026/11/ecuador_lista-simple-final_2026_v1.xlsx.pdf) supplies current scientific names and a separate check on national altitude ranges. For example, ETAPA’s Llaviucu account includes the Masked Trogon and Red-faced Parrot even though the checklist maxima are 3,000 and 3,100 m. CERO entries 607 and 751 give upper limits of 3,400 and 3,500 m respectively. ETAPA’s own Red-faced Parrot account on printed page 16 also reaches 3,500 m. The Llaviucu valley is plausible for both. CERO entry 1605 puts the Giant Conebill in Ecuador at 3,500–4,200 m, narrower than the general range printed in ETAPA.

| Planning row | ETAPA 2012 | Scientific name in this simulation |
| --- | --- | --- |
| 24 | Columba fasciata | Patagioenas fasciata |
| 29 | Pionus seniloides | Pionus tumultuosus, local form seniloides |
| 30 | Amazona mercenaria | Amazona mercenarius |
| 64 | Piculus rivolii | Colaptes rivolii |
| 116 | Basileuterus nigrocristatus | Myiothlypis nigrocristata |
| 117 | Basileuterus coronatus | Myiothlypis coronata |
| 120 | Oreomanes fraseri | Conirostrum binghami |
| 121 | Xenodacnis parina | Xenodacnis petersi for the Ecuadorian population |
| 122 | Diglossopis cyanea | Diglossa cyanea |
| 130 | Buthraupis eximia | Cnemathraupis eximia |
| 132 | Hemispingus superciliaris | Thlypopsis superciliaris |
| 133 | Hemispingus verticalis | Pseudospingus verticalis |
| 145 | Carduelis magellanica | Spinus magellanicus |

## Model checks

Eleven sets of body proportions feed the shared rig. Nine species have a second plumage, giving 48 appearances. The beak sections for the mountain toucan, parrots and flowerpiercers follow their own profiles. Wing markings follow the moving wing. The species notes describe natural history, while the shared perching and ground movements are simplified. The birds do not yet perform specialized trunk climbing, fruit picking or flower piercing.

Run `node --test experiments/flight/tests/avifauna-forest.test.mjs` to check identity, neutral length, foot contact, plumage differences and bill geometry. Check the distinctive marks at both walking distance and camera magnification when changing the shared rig.
