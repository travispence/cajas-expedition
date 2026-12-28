# Cajas silhouettes · raptors, owls and insect hunters

[Seventeen models](../../../experiments/flight/js/avifauna/raptors.js) cover rows 7–12, 14–16, 31–37 and 109 of the [ETAPA inventory](../ETAPA-BIRD-PLAN.csv). The condor and caracara already have their own encounters. Two plumages each for the Variable Hawk and American Kestrel bring this set to 19 appearances. Each pair shares one field identity.

## What to look for

| Situation | Subjects and visible differences |
| --- | --- |
| Over lower slopes | Black Vulture has short, fanned tail feathers and light wingtips. Turkey Vulture has a red head and broad silver trailing panels on longer wings. The Swallow-tailed Kite has a white body and deeply forked black tail. |
| Exposed crags and open ground | Black-chested Buzzard-Eagle has a wide dark bib and pale belly. Variable Hawk has a white tail crossed by a black band. The two hawk models show dark and pale adult plumage. |
| Forest edge or lower clearings | The Andean form of the Sharp-shinned Hawk has round wings, a long barred tail and reddish thighs. The smaller American Kestrel shows two facial stripes. Compare the blue-grey and barred brown wings of the two kestrel plumages. |
| Open slopes | Aplomado Falcon has an orange belly, pale eyebrow and long dark tail with thin light bars. Peregrine Falcon shows a dark hood, heavy cheek stripes and broader wing bases. |
| Forest and Polylepis | The large Páramo Horned Owl has tall ear tufts. The tiny Andean Pygmy-Owl has two false eyes on its nape. White-throated Screech-Owl has a pale bib. Rufous-banded Owl has a rounded head and cinnamon bars across the breast. |
| Dusk | Rufous-bellied Nighthawk carries a rusty belly and short tail. The modeled male Band-winged Nightjar has white wing bands and pale outer tail corners. |
| Insect flights | White-collared Swift has a white neck band and sickle-shaped wings. Brown-bellied Swallow is smaller, dark blue above and warm brown below. |

The body lengths and field marks follow Tinoco and Astudillo’s 2012 ETAPA guide, [vultures](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=6), [hawks and falcons](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=7), [owls, nightjars and swift](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=10) and [swallow](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=18). Wing spans, flight speeds, spacing and clearance are design estimates. The procedural shapes, plumage patterns and colors were made for this simulation. Open wings share one two-sided surface with emphasis on identification from below. The notebook describes natural behavior, including hunting and scavenging that the models do not enact.

## Places and timing

The [Toreadora account](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=24) mentions Variable Hawks around crags. Check the [adult tail band](https://biologia.uazuay.edu.ec/sites/biologia.uazuay.edu.ec/files/public/GUIA%20PRE%20IMPRENTA%20COMPLETA.pdf#page=39) when a bird turns. The exact rock, flight path and frequency are simulated. ETAPA gives limited seasonal evidence for Peregrines inside the park.

Use elevation as well as terrain. Black Vulture reaches 3,000 m in the checklist. The Rufous-bellied Nighthawk account concerns lower western forest near Chaucha up to 2,500 m. White-throated Screech-Owl is also associated with the west. A model can be studied even where the relevant habitat lies beyond the simulated area. The profiles flag the nighthawk, nightjar and three owls for dim light. The [Andean Pygmy-Owl](https://www.vorstman.com/vogelgids_andw/en/species/andean-pygmy-owl.html) also hunts by day.

## Name changes

The original names remain attached to [ETAPA rows](../../../experiments/flight/js/avifauna/ranges.js). The displayed names use the [Cajas checklist in Avibase, Clements 2026](https://avibase.bsc-eoc.org/checklist.jsp?region=ECaz01).

| Row | ETAPA 2012 | Field identity |
| --- | --- | --- |
| 10 | *Accipiter ventralis* | *Accipiter striatus*, [Andean form ventralis](https://www.peruaves.org/accipitridae/sharp-shinned-hawk-accipiter-striatus/) |
| 12 | *Buteo polyosoma* | *Geranoaetus polyosoma* |
| 31 | *Otus albogularis* | [*Megascops albogularis*](https://www.oiseaux-birds.com/card-white-throated-screech-owl.html) |
| 32 | *Bubo virginianus* | [*Bubo nigrescens*, Cuscungo coronado](https://avibase.bsc-eoc.org/species.jsp?avibaseid=B2F5D6C7) |
| 36 | *Caprimulgus longirostris* | *Systellura longirostris* |
| 109 | *Notiochelidon murina* | *Orochelidon murina* |

Run `node --test experiments/flight/tests/avifauna-raptors.test.mjs` to check identities, geometry scale, tucked wings, foot contact, the kite’s tail fork and the hawk’s dark tail band. For a visual comparison, change from a frontal view of the owls to their profiles, then compare the spread wings of both vultures and the swift.
