# Birds in the tussocks, scrub and forest understory

The [46 profiles](../../../experiments/flight/js/avifauna/paramo.js) correspond to rows 68–91, 93–103, 110–113, 136–138 and 140–143 of the [ETAPA inventory](../ETAPA-BIRD-PLAN.csv). The three seedeaters each have two plumages, giving 49 appearances. The original Chestnut-winged Cinclodes and Plumbeous Sierra Finch retain their notebook identities.

## Ways to find them

| Where to look | Field marks to compare |
| --- | --- |
| Open tussocks above Toreadora | Look low for the long legs and almost absent tail of a Tawny Antpitta. The Stout-billed Cinclodes walks with a flatter back, a thick curved bill and a long pale eyebrow. |
| Shrubs near Toreadora | The Many-striped Canastero has a streaked underside and pointed tail. The Brown-backed Chat-Tyrant holds itself more upright on an exposed branch and shows a pale line over the eye. |
| Quinua woods | Try to distinguish a tiny White-throated Tyrannulet from a Red-rumped Bush-Tyrant nearly twice its length. The latter has gray upperparts, a pale wing patch and a flash of rust near the tail. ETAPA associates both with Toreadora. |
| Low cover at Illincocha | The Mouse-colored Thistletail's narrow tail and gray underside help separate it from the streaked Andean Tit-Spinetail. ETAPA specifically mentions the thistletail here. |
| Llaviucu forest edge | Watch low for the rusty crown and pointed tail of Azara’s Spinetail. On the Rufous-breasted Chat-Tyrant the color is concentrated on the chest. A yellow breast and chestnut cap identify the brushfinch ETAPA calls Rufous-naped. |
| Running water in lower forest | A Chestnut-bellied Chat-Tyrant shows dark slaty upperparts and a rusty underside. This is a habitat association. ETAPA gives no specific stream here. |

These are clues for observation. The simulation chooses positions and times. Some lower or western habitats may have little or no coverage in the playable terrain. A profile in the model library alone does not predict a field encounter.

## Evidence and name changes

[Tinoco and Astudillo, ETAPA EP, 2012](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=14) provide the species descriptions and illustrated references on printed pages 26–37 and 40–43. The three locality accounts are on [pages 44–49](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23). The lengths, names and habitat selections draw on these accounts. The modeled shapes and colors are original interpretations. The plate illustrations are not game assets.

The [CERO Ecuador checklist for 2026](https://ceroecuador.wordpress.com/wp-content/uploads/2026/11/ecuador_lista-simple-final_2026_v1.xlsx.pdf) and the [Avibase Cajas checklist](https://avibase.bsc-eoc.org/checklist.jsp?region=ECaz01) provide checks on scientific names. For historical entries covering multiple modern species, the model represents the indicated local candidate. It cannot establish which bird an author saw.

| Row | ETAPA name | Simulation |
| --- | --- | --- |
| 73 | Schizoeaca griseomurina | Asthenes griseomurina |
| 80 | Grallaria rufula | Grallaria saturata, Equatorial Antpitta |
| 82 | Scytalopus unicolor | Scytalopus latrans, Blackish Tapaculo, a tentative match to the historical entry |
| 83–84 | Phyllomyias nigrocapillus and P. uropygialis | Tyranniscus nigrocapillus and T. uropygialis |
| 91 | Pyrrhomyias cinnamomea | Pyrrhomyias cinnamomeus |
| 95 | Ochthoeca cinnamomeiventris | Same scientific name. Avibase calls it Chestnut-bellied Chat-Tyrant, ETAPA and CERO call it Slaty-backed. |
| 96–97 | Ochthoeca frontalis and O. diadema | Silvicultrix frontalis and S. diadema |
| 101 | Agriornis montana | Agriornis montanus |
| 102 | Muscisaxicola alpina | Muscisaxicola alpinus |
| 103 | Ampelion rubocristatus in the checklist | Ampelion rubrocristatus in the account and current lists |
| 140 | Atlapetes latinuchus | Same scientific name, now Yellow-breasted Brushfinch |
| 142 | Buarremon torquatus | Arremon assimilis, Gray-browed Brushfinch |

The [regional Cajas and Mazán inventory, Cotinga 37](https://neotropicalbirdingandconservation.org/wp-content/uploads/2025/07/37-cotinga-online-01-the-avifauna-of-cajas-national-park-and-mazan-reserve-southern-ecuador-with-notes-on-new-records.pdf#page=5) records Blackish Tapaculo locally. A call identified only under the older broad name still needs independent checking. [Peru Aves on the northern Many-striped Canastero](https://www.peruaves.org/furnariidae/many-striped-canastero-asthenes-flammulata/) informs the warmer chin, and its accounts of the [Plain-colored](https://www.peruaves.org/thraupidae/plain-colored-seedeater-catamenia-inornata/), [Páramo](https://www.peruaves.org/thraupidae/paramo-seedeater-catamenia-homochroa/) and [Band-tailed](https://www.peruaves.org/thraupidae/band-tailed-seedeater-catamenia-analis/) seedeaters inform sex differences in the plumage.

Two printed elevation ranges warrant particular care. For the Black-billed Shrike-Tyrant, ETAPA's 3,000–4,000 m species account fits both the Toreadora description and [CERO entry 1066](https://ceroecuador.wordpress.com/wp-content/uploads/2026/11/ecuador_lista-simple-final_2026_v1.xlsx.pdf#page=14), unlike the 2,000–3,200 m checklist row. For the Red-crested Cotinga, ETAPA repeats the ground-tyrant's 3,800–4,600 m range. [CERO entry 815](https://ceroecuador.wordpress.com/wp-content/uploads/2026/11/ecuador_lista-simple-final_2026_v1.xlsx.pdf#page=11) instead gives 2,500–3,500 m with some local exceptions. It is a treetop bird. The original numbers remain in the source inventory.

## Rig and checks

Seven body plans share the Expedition rig. Body shape, bill curvature, stance, ankle angle, tail length, crests and eyebrow arcs provide cues beyond color. Folded wings have their own coverts and overlapping feather tips. Feather movement, exact leg proportions, group sizes and response distances are simulation choices. The notebook describes the animals' natural history. The common movement controllers approximate only part of it, including simple hops and short flights in place of specialist climbing.

Run `node --test experiments/flight/tests/avifauna-paramo.test.mjs` for inventory coverage, standing foot contact, folded and extended wings, extended tip-to-tail length and separate seedeater plumages.
