# Restore Mamamag playtest and source review

16 December 2026 · [Expedition issue 1](https://github.com/travispence/cajas-expedition/issues/1)

**Keep the valley standalone for now.** A small planting crew removes repeated input when the nursery has stock. It does little for a player who plants every cutting as it arrives. The existing drag gesture already covers fast continuous planting. Before integrating, watch a player choose a place, predict its cost and decide when a patch is worth waiting for. A 3D handoff can wait until players want to revisit particular trees.

## What changed in the standalone trial

After 120 monthly ticks, **Plant 2 × 2** previews an area extending right and down from a selected cell. The outline, cell count and total energy show what will fit. A click or Enter plants only the outlined cells. Dragging stays with the original single-cell tool. The upper left must be plantable. A patch cannot wrap across an edge or spend cuttings or energy the player does not have.

The crew uses each cell's ordinary planting and travel costs. It does not pick the most sheltered site. The player's choice of terrain still matters. The journal distinguishes model rules from linked field observations and marks archive objects as fictional. The test branch does not change seasonality or add a Flight World import.

## How much input it saves

The original 40-year run used seed 7 and the land-cover file. At ten years it had 101 plantings, 146 forest cells, 18 energy and one cutting. At forty years it had 411 plantings, 530 forest cells, 375 mature cells, 54 recorded deaths, 14 fires, one cutting, 28 of 30 journal entries and 21 of 23 connections. The fire and boulder entries and the refugia and fire–Polylepis links remained undiscovered.

After four more months without intervention, the ten-year save held four cuttings and 58 energy. One 2 × 2 patch cost 16 energy. The crew and four single placements yielded byte-identical saves. Reloading this same checkpoint between trials, I tested all six orders of the three input methods on the same four cells in Chrome.

| Input after tool and anchor selection | Median elapsed | Range | Result |
| --- | ---: | ---: | --- |
| Four separate clicks | 84 ms | 67–117 ms | Four cells |
| One continuous drag through all cells | 133 ms | 83–133 ms | Four cells |
| One crew click | 33 ms | 33–33 ms | Four cells |

These are automated browser input and redraw timings. Each timer starts with the pointer over the first cell and ends after the second animation frame following the last input. They exclude tool selection, planning and waiting for cuttings. Pointer automation can spend a frame on each drag waypoint. Human speed, enjoyment and discoverability remain open. Keyboard arrows and Enter spent the same four cuttings and 16 energy. The crew tool stayed hidden in a fresh game. I also inspected the 390 px layout.

## Does shelter still matter?

There were 5,051 possible full patches at month 124. The largest equal-cost group contained 2,060 patches costing 16 energy. I ranked these by mean shelter and tested eight non-overlapping patches at each end, reloading the same checkpoint for each. Each plot ran for 24 months without further intervention.

| Sites | Mean shelter | Model estimate at planting | Planted cells still forested at two years |
| --- | ---: | ---: | ---: |
| Most sheltered | 100% | 95.7% | 32 / 32 |
| Most exposed | 0% | 39.5% | 9 / 32 |

This is one seed and an intentionally extreme comparison. Slope, soil, vegetation and disturbances may also differ. The modeled outcomes cannot predict survival in the park.

## Journal evidence

| Entry | Wording supported by the evidence | What remains a game choice |
| --- | --- | --- |
| Dacnis | [Universidad del Azuay's Cajas field account](https://publicaciones.uazuay.edu.ec/index.php/ceuazuay/catalog/download/329/712/1349?inline=1#page=59) describes birds using extrafloral nectar on the undersides of Gynoxys leaves. Drop the attribution to insect secretions. Use the genus Xenodacnis because the [local nesting paper](https://ornneo.ornitologianeotropical.org/index.php/ornneo/article/download/394/ON%2030%20%282019%29%2079-83.pdf/2973#page=1) and the park guide use different taxonomic treatments. | The number of shrubs that triggers an arrival. |
| Ecuadorian Hillstar | The [park bird guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173) records *Oreotrochilus chimborazo* feeding at Chuquiraga. A [high-Andean torpor study](https://pmc.ncbi.nlm.nih.gov/articles/PMC7532710/) was conducted in Peru. Omit the claim about this bird's nights in Cajas without a more direct source. | The flowering threshold and arrival month. |
| Stubfoot toad | The [park amphibian guide](https://www.amarufundacion.com/publicaciones/Guia-de-Anfibios-Reptiles-Peces-del-Parque-Nacional-Cajas.pdf#page=39) describes historical *Atelopus nanay* habitat near streams, rivers and lakes. Keep a generic toad in the story. | The trout and stream-edge rules. Avoid claiming a current population, a precise larval requirement or a guaranteed recovery. |
| Tinamou | [Astudillo and coauthors](https://neotropicalbirdclub.org/articles/37/Astudillo%20et%20al.pdf) report *Nothoprocta curvirostris* at Llaviucu in 2006. | The no-cattle condition and the sky story are separate from that sighting. |
| Inka road | A [route study](https://revistas.uazuay.edu.ec/index.php/coloquio/es/article/view/329) covers Llaviuco and Mamamag. | Location and reuse of the fictional track and paving. |
| Pine catchments | [Buytaert and coauthors](https://doi.org/10.1016/j.foreco.2007.06.035) compared four Paute microcatchments. The pine catchment yielded less water than grassland. | Magnitude of change after felling, recovery time and the water score. |
| Trout | The [park plan](https://www.ambiente.gob.ec/wp-content/uploads/downloads/2018/03/ACUERDO-001-ANEXO-PAQUE-NACIONAL-CAJAS.pdf) and [regional fish guide](https://www.amarufundacion.com/publicaciones/Guia-de-Anfibios-Reptiles-Peces-del-Parque-Nacional-Cajas.pdf) identify introduced trout in the park. | The stocking slip, specific purpose, timing, fictional lake and two-year removal cycle. |
| Polylepis | [Kew](https://powo.science.kew.org/taxon/206516-2) lists Ecuador as the native range of *P. reticulata*. In the [Azuay experiment](https://biologia.uazuay.edu.ec/sites/biologia.uazuay.edu.ec/files/public/07629.pdf#page=24), germination varied from 4.5% to 46% by treatment. Germination and seed viability are different measurements. | The empty-seed notebook, cutting-only nursery, donor age and growth rates. |
| Cuenca's water | The [park management plan](https://www.ambiente.gob.ec/wp-content/uploads/downloads/2018/03/ACUERDO-001-ANEXO-PAQUE-NACIONAL-CAJAS.pdf#page=72) names the Tomebamba and Yanuncay among Cuenca's supply rivers. | The outlet marker and water index do not measure a supply share, potability or treatment performance. |

## Seasons and future integration

The simulation uses a single annual cosine with a dry peak around August–September and an annual rain multiplier. It links a random Pleiades cue to that multiplier. [Work in the Cajas massif](https://dspace.ups.edu.ec/bitstream/123456789/26679/1/UPS-CT011077.pdf#page=24) describes two rainy periods and a drier midyear interval. Keep the current season indicator explicitly illustrative. A useful next test would compare the current calendar with a two-peak scenario on the same starting save, then ask whether the player changes when they plant or prepare for fire. A calibrated model would require location, station period, missing-data handling and a distinct model version.

Keep the sky interpretation separate from local weather evidence. If a walkable valley becomes a priority, start with a read-only snapshot of one valley, including source versions, grid, seed, elapsed months and fictional status. Avoid writing simulation outputs back to the source map.

## Reproduction

The playable trial belongs to the separate SVG Builder repository. Its baseline is `experiment/cajas-scenes-baseline` at `870d2f9`. The restoration sources match `0cacd57`. The optional land-cover input used here has SHA-256 `f18c48520792b1448a748d0e5a241bc9a0a9c31e88dd2d8bf3c991c3cf9e2fcf`. The server maps the browser's data path to that same file. A run without it uses a different fallback valley.

From the standalone trial branch, choose fresh checkpoint filenames and run the following commands. The study checks pre-unlock behavior, edge and water exclusions, resource limits and identical state after manual and crew placement.

```sh
node experiments/restore/sim-check.mjs 40 7
node experiments/restore/sim-check.mjs 10 7 --save ten.json
node experiments/restore/planting-study.mjs ten.json stocked.json
```
