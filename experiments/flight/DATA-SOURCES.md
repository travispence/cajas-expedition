# Scenery, data and artwork

This noncommercial expedition covers 23.2 × 19.88 km of the Cajas massif in Ecuador. The main player uses a 581 × 498 grid at 40 m spacing and 325 mapped lake outlines. The original 501 × 498 grid, its 307 lakes and the one-kilometre guided hike remain the base for the player and the smaller studies. The terrain covers part of Cajas National Park.

## Loading screen

The map fills from the same terrain and lake files as the game. Its contours are 25 m apart and heavier every 100 m. The gold line follows loading progress by climbing from the lowest valley to the summits. During long steps it moves on an estimate and waits short of the next one until that step finishes. The bracket beside the altitude scale marks the bird guide's elevation range for the bird on screen.

The twelve animals are cut from the journal's AI-generated watercolors, described under [Birds](#birds), by [build-loading-art.py](../../tools/build-loading-art.py).

[Texturina](https://github.com/google/fonts/tree/main/ofl/texturina) by Guillermo Torres and Omnibus-Type sets the title and tips. It is stored locally under the [SIL Open Font License](fonts/OFL.txt).

## Terrain

The elevation comes from Copernicus GLO-30 via OpenTopography, retrieved January 3, 2026. The Cuenca preparation clips the surface model, smooths it with a 3 × 3 mean and reprojects it to roughly 31 m Terrain-RGB. The expedition samples the resulting tiles on its own grid. Its source archive matches the published Cuenca terrain archive at SHA-256 `c5b29b84dfd5d78ef1a9e049aa43e5730a26d40c0398ede3f87bbf81b60745a8`. [OpenTopography dataset](https://doi.org/10.5069/G9028PQB) · [Copernicus GLO-30 licence](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf)

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

Seeded folds add relief to open slopes. Generated crags, fractured boulders and plant models give the ridges and shores detail at walking distance. The player, its field camera and both renderers use the same modeled ground.

## Water and trails

- Lake outlines follow IGM *Lagos y Lagunas* via the ETAPA public map, captured August 23, 2026. The source rings are stored in `terrain.json` and `east/valley.json` under `data/`. The game fits land and water to the modeled exteriors and 11 mapped island rings. The map keeps the fitted inventory rings. In the player, seeded bends break up long exterior banks into coves and points. The two sides of each altered bank share the same vertices in the walking surface, the water mask, WebGL and Canvas. Island rings, narrow divides and stream contacts are protected. The second pass can change the fitted plan area of any lake by at most 1%. [Bank geometry](js/hydrology/banks.js) Lake levels and names also draw on the 2017 Cajas lake inventory by Mosquera and colleagues. Where a surveyed level was unavailable, the elevation model supplies an estimate. Spellings draw on P. S. Chalco García’s *Diccionario ilustrado sobre las Toponimias del Parque Nacional Cajas* (2015). [Cajas Massif lakes inventory and morphometry, CC0](https://doi.org/10.5061/dryad.sn058)
- The water changes colour with horizontal distance to the nearest fitted bank, including islands. The baked field has 5 m spacing. WebGL refines the shallow shelves using the player's bank atlas. The shallow edge shows more of the illustrated bed colour, and WebGL also reflects an approximate skyline sampled from the elevation model in 128 directions per lake. The shallows and the low relief on islands are artistic estimates. [Lake data builder](../../tools/build-lake-shores.py)
- At walking distance, WebGL samples a 144 m square around the camera at 37.5 cm spacing. The fitted lake and island rings and the waterline of Togllacocha’s cushion mats supply the edges. Both sides of the waterline share the same wet sediment texture. The small stones in the shallows are decorative. The sampling interval describes a rendering effect and adds no survey precision.
- The game fits the ground around all 325 lakes. Dry slopes ease into each bank and the full terrain uses 5 m triangles to shape narrow divides and preserve drainage. **Charco 1 anexo Ingacocha 1** (source ID 2844) sits at 4,016 m in the game, 30 m below its mapped 4,046 m. This visual adjustment reduces the raised rim around the lake. It leaves the source files, the plan outline and the other lake levels intact. [Basin fitting](js/terrain/ground.js) · [Original bank grade builder](../../tools/build-shore-bank-grades.mjs) · [Shoreline findings](../../docs/gameplay/shore-habitat/README.md#bank-grading-and-corner-rounding)
- Trail alignments use © OpenStreetMap contributors, ODbL 1.0. The downloadable route data contain clipped OSM ways and hiking relations. The nine numbered routes use ETAPA route names and matching OSM alignments. The darker trail treads and colored guides follow the same geometry. [Prepared route data](data/routes.json) · [OpenStreetMap copyright](https://www.openstreetmap.org/copyright) · [ETAPA route catalogue](https://www.etapa.net.ec/gestion-ambiental/parque-nacional-cajas/visitar-el-pnc/rutas/)

The full WebGL player cuts a narrow walking surface into steep trails. A fitted stream bed runs from shallow gravel at the waterline to deeper pools on broad bends and below falls. The camera and nearby vegetation follow the same fitted ground. From the air the renderer blends back into the larger terrain cells. Canvas and TV preview use the lake corrections with a lighter surface. Terrain Studio in Taller del Páramo uses the same [ground fitting](js/terrain/contact.js) and [walking detail](js/terrain/detail.js). Its sliders and saved presets remain local to the studio.

## Ground imagery and plants

- The 2010 orthophotography is sourced from the Portal de Datos Abiertos del Gobierno Autónomo Descentralizado Municipal del cantón Cuenca. Both ground textures use the municipal imagery and the Sentinel composite to fill gaps. They are cropped, reprojected, resampled and faded around shorelines. The municipality publishes the imagery under CC BY-NC 2.0. El Gobierno Autónomo Descentralizado Municipal del cantón Cuenca no es responsable por la interpretación y aplicación de la información. [Municipal catalogue](https://cuencaendatos.cuenca.gob.ec/dataset/geoportal-catastro1) · [CC BY-NC 2.0](https://creativecommons.org/licenses/by-nc/2.0/)
- The composite contains modified Copernicus Sentinel data 2025–2026. It combines Sentinel-2 observations from January 2025 through June 2026. [Copernicus terms](https://dataspace.copernicus.eu/terms-and-conditions)
- © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. The public player uses the 2021 v200 land-cover map by Zanaga et al. under CC BY 4.0. For each terrain cell, the build samples a 4 × 4 grid from tile `S03W081` and records its dominant class and the fraction classified as tree cover. These values guide the distribution of illustrated vegetation. [WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Grid builder](../../tools/build-land-cover.py)

The meshes, textures and plant illustrations draw on highland field photographs and on the branching and rosette models in Prusinkiewicz and Lindenmayer’s *The Algorithmic Beauty of Plants*. The placement of individual plants and stones is artistic.

The ordinary expedition scatters the botanical walk’s 18 plants in seeded patches across open páramo, meadow, wet ground, scrub and woodland. Each has two growth forms from the Taller del Páramo L-system. The [lower forest](#upper-montane-forest) adds eight local meshes and the [high wetlands](#high-wetland-comparison) add four. All 48 forms share one atlas for distant views. Terrain determines where patches can grow. The species associations and individual placements are illustrative. The botanical walk keeps its 18 curated specimens.

Run `npm run build:studio-assets` from the game checkout to regenerate the studio artwork. Each alternate plant and its distant silhouette are baked after checking the source generator against the approved botanical walk model. [Build instructions](../../README.md#rebuild-the-studio-artwork) · [Taller del Páramo](https://github.com/travispence/taller-del-paramo)

The ground fit uses the lower rim of each generated block and the clipped foot of each studio rock. If the required burial would put the crown below the placement anchor, the scatter omits that rock. The same resulting transform drives visibility and footing. Steep banks use the local triangle slope to bring out fractured stone where the broader terrain grid still suggests grass.

Across the playable terrain, Taller’s five rock families mix with the existing slabs, split blocks and erratics. The geology input is the IIGE `ENT_GEOL` unit sampled in `field/zones.bin`. The material groups follow the `LIT` and `LITOLOGIA` descriptions in the source extract. Landform and habitat rules are scenery estimates at the scale of the 40 m DEM. Individual outcrops, gravel bars and fungal colonies are illustrative. The Cajas geosite inventory describes the regional glacial setting. [Cajas National Park geosite assessment](https://www.mdpi.com/2071-1050/14/5/3120)

| Setting | Placement rule |
| --- | --- |
| Glacial deposits | On slopes under 29°, favour blunt moraine boulders among the original forms. |
| Exposed bedrock | On steep slopes or convex shoulders, favour ledges in Soldados, Tomebamba, Plancharumi, Chulo and Filo Cajas, and crags in the volcanic units. Diorite and granodiorite favour jointed split blocks. Shoulder height is measured against four DEM samples 480 m away. |
| Talus | Mix angular scree into the generated downslope debris fans beneath rock faces. |
| Lake and stream margins | Gentle lake banks can carry cobbles. On low-gradient stream bends, gravel follows the inside of the bend. The model darkens the waterward cobbles and increases burial toward the grassy margin. |
| Fungal hosts | Woodland cover, bank moisture and lower exposure favour colonies. Three floor forms attach to substantial rock faces in these settings. Four shelf and cup forms attach to nearby WebGL Polylepis trunks. The host triangle determines each body's contact and orientation. |

The same position produces the same mix on return visits. Full-detail stone meshes supply collision at every viewing distance. Distant visuals use a coarser bake of the same recipe. Rebuild the models from the pinned Taller checkout with `node tools/build-field-props.mjs ../taller-del-paramo`. The Llaviucu and Togllacocha generator snapshots below use the same Taller revision. [Taller source at eb8e3f0](https://github.com/travispence/taller-del-paramo/tree/eb8e3f0b902d90c231f47138e4602520242a5c7a)

Nearby Polylepis woodland uses three normalized, instanced growth forms baked from [Taller del Páramo at c677214](https://github.com/travispence/taller-del-paramo/commit/c677214). The stage 34 reduced-detail meshes use seed 124296 for the zigzag tree and 405879763 for the leaning and reclining trees. The bark texture comes from Travis Pence’s field photograph. Moss keeps its position on each limb. The crowns share the workshop’s procedural shoot atlas. The game places these illustrative trees using its existing terrain and habitat rules. The [woodland walk](./?watch=woodland) starts 600 m along the Toreadora–Unidas hike.

The Geo Workbench photographs *White-streaked rocks at Laguna Toreadora* and *Rocky path under a red-barked woodland arch* informed the pale seams, exposed slabs and sheltered woodland along the hike. *Blue waters of Lagunas Unidas below the trail* and *Lagunas Unidas from a grassy shore* guided the open tussock slopes, bronze-tipped rosettes and the view across the water. The game draws these features procedurally.

## Shoreline reeds

The emergent vegetation field follows the game's fitted IGM/ETAPA lake and island boundaries and lake levels. It samples the dry bank at 3, 8 and 15 m to estimate grade. Three rays into the fitted water, straight ahead and about 32° on either side, estimate shelter from the distance to the opposite bank or an island, capped at 245 m. This geometric estimate has no local wind or underwater depth measurements. Gentle enclosed banks can grow separate pockets, while long fetch and steep slopes leave more open water. Patch extents, stem shapes, occupancy and individual birds are procedural illustrations. The same spatial field supplies both renderers and swimming teal.

Travis Pence’s Taitachugo inlet photograph and its projected Taller reconstruction guided the relative amount of open water, upright stems and warm tips. The fitted study’s longest clear gap was 144 pixels beside 72 pixels in the photograph. Those pixels calibrate the visual rhythm only. The game generates the shoreline illustrations in code and uses its already bundled terrain imagery and teal models. [Pinned Taller transect](https://github.com/travispence/taller-del-paramo/blob/cb1dbf7824e3795fcb4abb2429297b1b2511e938/lab/inlet/transect-study.md) · [Game measurements and replay](../../docs/gameplay/shore-habitat/README.md)

## Lagoon wildlife

Andean teal (*Anas andium*) swim on seven assigned lakes in the main player. [ETAPA’s Llaviucu account](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23) identifies this species at the lake. Its south-bank patrol and flock size are modeled. Some swim through open-water patrols, while others follow passable corridors around the edges of the same reed patches visible to the player. The steering predicts neighbor encounters and checks the fitted water and vegetation along the path. The route choices, spacing and modeled foraging behavior are artistic approximations informed by the studio’s group-motion study. [Pinned Taller group-motion study](https://github.com/travispence/taller-del-paramo/blob/cb1dbf7824e3795fcb4abb2429297b1b2511e938/examples/wildlife/andean-teal/group-motion.mjs)

The swim loops and landing approaches are checked against the fitted water polygons and terrain. The water-landing animation is an artistic approximation informed by mallard braking and touchdown observations. [Whitehead and Socha](https://pubmed.ncbi.nlm.nih.gov/36807532/) Taller del Páramo’s teal generator builds the close, flock and Canvas models from the same mesh and animation source. [Teal model notes](https://github.com/travispence/taller-del-paramo/blob/48d1203547de6a6bff50ae16e4fa2548635089a0/examples/wildlife/andean-teal/README.md) The recorded call is XC76269 by Ian Davies, recorded at Cajas National Park, Azuay, on December 30, 2010. The original recording is included unchanged under CC BY-NC-ND 2.5. [Recording](https://xeno-canto.org/76269) · [Audio license](https://creativecommons.org/licenses/by-nc-nd/2.5/)

## Free Explore encounters

The butterfly patterns, fork-tailed birds and trail glove are original procedural artwork. Colours mark gameplay habitats selected from the fitted water and terrain, stream footprints and modelled boulder banks. Flocks cross a projected glide path and respond to the player. These are fictional encounters. Photos can go in the gallery without adding the illustrated visitors to the species list.

Skipping stones use the fitted lake level, shoreline, islands and rock surfaces. The bounce model, ripple effects, synthesised water drops and suggested starting spot are for play. They make no claim about conditions or permitted activities at a real shore.

### Catch and release

The [Amaru and ETAPA guide to amphibians, reptiles and fish of Parque Nacional Cajas](https://www.amarufundacion.com/publicaciones/Guia-de-Anfibios-Reptiles-Peces-del-Parque-Nacional-Cajas.pdf#page=123) describes introduced rainbow trout (*Oncorhynchus mykiss*) and brown trout (*Salmo trutta*), as well as the native preñadilla (*Astroblepus* sp.). The game gives the catfish a photography encounter among the rocks.

In **Five casts**, shore access and the two casting targets use the Explorer’s fitted terrain and water levels. Fish placement, lengths, behaviour, timing and scores are fictional. They provide no evidence of a species at a particular lake or of permission to fish there. The fish, rod, float and ripples are original procedural illustrations. The underwater backdrop in `js/fishing/inlet.webp` is AI-generated scenery. Pictures saved from this view are labelled “Fishing illustration” in the field notebook.

Condor fishing is a fantasy game. Its two flight paths follow open water on the fitted surfaces of Toreadora and Luspa. The swoops, catches and releases are invented for play. The game keeps these scores separate from field observations.

### Trout rises

The cruising rainbow and brown trout, their surface rises and their responses to movement are simulated. A sighting in Free Explore is a gameplay cue. The lake surveys describe basin shape and provide no evidence of trout at a particular lake or location.

Free Explore fishing, including the Wilderness rod and kayak, uses one school per visit on the existing lake. The fish simulation, habitat queries, line constraints, launch and drag equations, rod articulation and swim deformation adapt MIT-licensed code by Prasenjit from [River Morning at revision 916a3e7](https://github.com/StarKnightt/river-morning/tree/916a3e7562ec350352f5736330538be9c5c95235/src). The [license and copyright notice](vendor/river-morning/LICENSE.txt) accompany the code. The trout use Cajas field guide illustrations on procedural meshes. The gloves, reeds, water layers and sound cues are drawn or synthesized in Cajas. No River Morning model, texture, recording or music file is included.

The [Mosquera et al. (2017) Cajas massif lake inventory](https://doi.org/10.5061/dryad.sn058) is available under CC0. Its morphometry sheet supplies lake area, volume and maximum depth for 202 surveys. [The importer](../../tools/build-fishing-depths.py) matches 112 surveys to game lakes by point containment, with islands excluded. It requires a single match in each direction, elevation within 8 m and a survey-to-map area ratio between 0.55 and 1.85. It skips the invalid longitude at CJ-089. Only [the derived summaries](js/lake-survey.js) ship in the player. To rebuild them, pass the original workbook path to `python3 tools/build-fishing-depths.py`. The importer verifies the file checksum.

The displayed local depths are **estimates**. Each lake uses distance to its nearest mapped shore, including islands. The importer samples the lake on a 64-cell-wide grid along its longer axis. It takes the largest sampled distance as R and fits the exponent k in `depth = maximum × (1 − (1 − distance / R)^k)` so the grid mean agrees with survey volume divided by survey area. The result saturates at the measured maximum. This construction cannot locate submerged channels, shelves or soundings.

The local grid uses 20 cm spacing for gameplay. Depth affects the trout's feeding spots, swimming levels, refuge, runs, lure clearance and the apparent lake floor. The simulation uses the upper 2 m with a minimum swimming corridor of 38 cm. The displayed estimate uses the full model before those limits. Unmatched lakes use a simulated shelf that slopes down 1 m for every 5 m from the bank, up to 4 m. The game omits the survey label and numerical readout there. Fish, weeds and small bed details are invented. These estimates are unsuitable for navigation.

[The lake bed](js/lake-bed.js) supplies the same depth model to all 325 mapped lake surfaces while exploring. For rendering, the second channel of the existing horizon texture stores a depth curve from the bank to 30 m offshore for each lake, capped at 4 m. This lets the near view resolve submerged stones and refracted ripples without adding separate meshes for each lake. The distant view keeps the terrain and sky reflections. The Performance setting uses a simpler gravel pattern. Canvas uses a smaller tiled approximation. The display limits do not cap the estimate shown to the angler.

## Field atlas in Free Explore

The relief, stream lines and lake silhouettes reuse the terrain and water sources above. Five outlines have centres beyond the edge of the playable area. A shoreline point inside the crop lets the player chart each of them. The discovery radii, nine wind roses and all the block prints are original illustrations for the game. The sites represent broad landscape stories. They do not locate archaeological remains, sensitive species or real visitor facilities.

The gold lines use the modern OpenStreetMap alignments for Rutas 7 and 9 inside the game boundary. The [ETAPA archaeological overview](https://www.etapa.net.ec/gestion-ambiental/parque-nacional-cajas/biofisico-cultural/arqueologia-y-vestigios-culturales/) describes the older highland crossing through Luspa, Burines, Mamamag and Llaviucu. No historic alignment was reconstructed. The other accounts of travel and trade draw on [ETAPA’s route guide, p. 27](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/rutas_editado.pdf?ver=2018-11-07-074845-667#page=27) and the [Ministry of Tourism’s account of the Mamamag route](https://historicomintur.produccion.gob.ec/recorra-en-ecuador-108-km-de-la-ruta-arqueologica-del-qhapaq-nan/).

The other stops draw on the [Pallcacocha sediment study](https://doi.org/10.1016/j.quascirev.2021.106900), [ETAPA bird guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=12), [ETAPA limnology overview](https://www.etapa.net.ec/gestion-ambiental/parque-nacional-cajas/biofisico-cultural/limnologia/), [Ramsar site 1203](https://rsis.ramsar.org/sites/default/files/rsiswp_search/exports/Ramsar-Sites-annotated-summary-Ecuador.pdf#page=8) and [park management plan, figure 7](https://www.ambiente.gob.ec/wp-content/uploads/downloads/2018/03/ACUERDO-001-ANEXO-PAQUE-NACIONAL-CAJAS.pdf#page=29). Each print links to its source. Personal nicknames stay in the local game save and leave the inventory unchanged.

## Satellite skies

[Open the replay](./?watch=atmosphere). The five files in `data/atmosphere/` contain regional extracts of NOAA GOES-19 Advanced Baseline Imager (ABI) Level 2 full-disk products from the [public NOAA archive](https://noaa-goes19.s3.amazonaws.com/). See [NOAA’s GOES-R product guide](https://www.nesdis.noaa.gov/our-satellites/currently-flying/goes-east-west/goes-r-series-data-products). Each file preserves the NOAA object keys, scan start and end times, midpoints, valid fractions and two estimated pattern displacements. No remote requests are needed during play.

| Study | 2025 date | Scan midpoints in mainland Ecuador (UTC−5) | Cloudy area at middle scan | Median cloud top |
| --- | --- | --- | ---: | ---: |
| [Clear morning](./?watch=atmosphere&scene=morning) | 31 Aug | 09:55 · 10:05 · 10:15 | 12% | 3.9 km |
| [Valley inversion](./?watch=atmosphere&scene=inversion&view=clouds) | 9 Aug | 08:25 · 08:35 · 08:45 | 34% | 4.1 km |
| [Western ridges](./?watch=atmosphere&scene=ridge&view=ridge) | 1 Sep | 08:25 · 08:35 · 08:45 | 99% | 5.0 km |
| [Afternoon storm](./?watch=atmosphere&scene=storm) | 2 Oct | 15:25 · 15:35 · 15:45 | 100% | 11.5 km |
| [Broken sunset](./?watch=atmosphere&scene=sunset) | 9 Aug | 17:45 · 17:55 · 18:05 | 88% | 10.0 km |

The import centres a north-up 100 × 100 km square near Toreadora (2.77967° S, 79.22416° W). The NetCDF geostationary projection maps each 500 m game-grid sample to its nearest source pixel. The statistics use the inner 20 × 20 km. Cloudy area counts cloudy and probably cloudy classifications among valid mask samples. Height is the median of valid top retrievals on cloudy samples above sea level. Midpoints describe full-disk scans. Individual pixels were sensed at different times during each scan.

| NOAA field | Nominal resolution at nadir | Use |
| --- | ---: | --- |
| ACMF · ACM | 2 km | Four-category cloud mask |
| ACHA2KMF · HT | 2 km | Retrieved cloud-top altitude |
| CMIPF · C02 | 0.5 km | Visible red reflectance factor |
| CMIPF · C13 | 2 km | Infrared brightness temperature |
| CODF · COD | 4 km | Retrieved cloud optical depth where available |

The importer rejects fill values, out-of-range samples and quality flags other than good. COD uses its own good-quality bit test. Sampling on a common grid retains the coarser products’ native limitations. The renderer smooths the fields separately and estimates opacity from visible or thermal contrast when optical depth is missing. It estimates bulk pattern displacement by matching features between scans and interpolates between them. This does not measure near-surface wind.

The sky is a visual interpretation of those measurements. Overlapping cloud layers, viewing parallax, steep terrain and poor illumination limit local accuracy. There is no independent cloud-base or surface station measurement. The 3D cloud interiors, fog in valleys, shower, fine motion, scattering, shadows and water reflections are modeled. The scene names do not confirm a local inversion or thunderstorm. Do not use these examples to assess present weather or trail conditions.

In [Free Explore](./?explore&scene=sunset), **Weather → Satellite map** shows the nearest of the three unfiltered, resampled scans. Moving the replay between scans interpolates the sky while the map stays on a single observation. The location marker represents the player on the resampled grid. Regional figures describe the central 20 × 20 km. The source checkout includes `tools/atmosphere/` for reproduction and local scan generation. The Cajas Atmospheric Observatory in Taller del Páramo remains available for side-by-side study.

## Night sky and Andean traditions

The star panorama places 7,008 entries through visual magnitude 6.3 from Hoffleit and Warren’s *Bright Star Catalogue*, fifth revised edition. The observer’s coordinates and mainland Ecuador time determine the sky orientation. [Yale Bright Star Catalogue](https://vizier.cfa.harvard.edu/ftp/cats/V/50/ReadMe) · [USNO sidereal time](https://aa.usno.navy.mil/faq/GAST)

Mayu, Yacana and Yutu draw on Inka and Quechua accounts from Peru. The Pleiades entry draws on observations from Peru and Bolivia. The Southern Cross entry draws on Claudia Cartuche Flores’s work on floral offerings in Saraguro, Ecuador. Each in-game figure names its regional source. The stellar mist and cultural outlines are illustrations. [Smithsonian](https://americanindian.si.edu/inkaroad/ancestors/creationstories/milky-way.html) · [Gullberg and colleagues](https://adsabs.harvard.edu/pdf/2020JAHH...23..390G) · [Orlove, Chiang and Cane](https://ocp.ldeo.columbia.edu/res/div/ocp/pub/cane/OrloveEtAl2000.pdf) · [Cartuche Flores](https://ojs.ehu.eus/index.php/ausart/article/download/11997/11694)

The **Sky guide** opens with the Andes and also offers a selection of other public accounts. Each entry links to the corresponding source, including the [Polynesian Voyaging Society](https://archive.hokulea.com/ike/hookele/hawaiian_star_lines.html), [Te Ara](https://teara.govt.nz/en/diagram/5159/matariki-in-the-night-sky), [Astronomical Society of Southern Africa](https://assa.saao.ac.za/astronomy-in-south-africa/ethnoastronomy/), [India Meteorological Department](https://packolkata.imd.gov.in/panchang/en/nakshatra_division) and [Hong Kong Space Museum](https://hk.space.museum/en/web/spm/resources/teachers-corner/constellations-and-myths/chinese-starlore.html). Traditions vary within communities. Seasonal references describe the places in the accounts. The observer stays in Ecuador.

**Compare stories** groups entries by a common point in the sky. For example, [Guyra nhandu](https://biblioteca.funai.gov.br/media/pdf/LIVROS/MFN-46896.pdf#page=181) and [Gawarrgay](https://pursuit.unimelb.edu.au/articles/coins-and-constellations) both use the Coalsack to locate the head of a much larger figure. Circles mark landmarks. The connecting lines are original visual aids projected from approximate J2000 star positions. The [IAU](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx) defines constellation boundaries separately from these familiar line patterns.

### Planets and meteor showers

The night viewer loads [Astronomy Engine 2.1.19](https://www.npmjs.com/package/astronomy-engine/v/2.1.19) locally. Don Cross’s MIT licence is included in [the module](vendor/astronomy.js). The camera’s latitude and longitude and a representative 4,000 m elevation set the observer. The seven planets use apparent topocentric J2000 directions and modelled visual magnitudes. The viewer updates orbital positions each minute and rotates the sky with the Cajas clock. Planet colours, halos and detectability in twilight are illustrative. Uranus and Neptune are brightened for play. Viewing suggestions assume a clear horizon. The rendered landscape can still hide low objects.

[Sky tests](tests/sky-events.test.mjs) compare all seven directions with [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) airless observer tables for 16 January 2026 at 02:00 UTC, or 21:00 the preceding evening in Cajas. The game makes no astronomy service calls.

The [International Meteor Organization’s 2026 calendar](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=25), tables 5 and 6, supplies nominal peak solar longitudes, activity windows, radiant positions, rates and speeds for 15 annual showers. The viewer estimates the return each year from solar longitude, approximates radiant drift and looks for a dark local window near the peak. Moonlight and radiant altitude affect activity. The dates are estimates for typical returns, and outbursts can differ. Streaks are simulated in real seconds even on a held date. Watching a shower compresses the gaps. Reduced motion leaves the radiant labelled and suppresses streaks.

The vendored Three.js runtime is distributed under its [MIT licence](vendor/THREE-LICENSE.txt). The data and artwork retain their respective terms.

## Field photographs, streams and mapped zones

The field photographs are © Travis Pence, all rights reserved. The player bundles 58 metadata-stripped Senderos previews of lakes, woodland, trails and waterfalls with camera GPS inside the terrain. The gold glint marks the catalogued camera position. GPS uncertainty, shoreline fitting and the 40 m terrain can displace the apparent shore. Photographs open on foot within 35 m. Nearby photographs share a viewer.

ETAPA/IGM river centrelines (August 2026 capture) and the 2012 Cuenca stream network supply the watercourses. For municipal reaches intersecting a bundled trail, the player retains the full reach inside the terrain crop, omitting overlaps within 6 m of the primary IGM line. Minor streams have a finer stroke on the overview map. The higher endpoint of each source reach sets its initial flow direction. The prepared drainage network below supplies the displayed paths, trail crossings and outlet positions. Local downslope sections can carry short rock steps, whitewater and boulders. The wet channel and a narrow margin exclude plant roots. Width, depth shading, cascades, rock placement and synthesized crossing sounds are illustrative. The data establish mapped intersections, without confirming a ford, bridge or current flow.

The [Toreadora staircase](./?watch=toreadora-staircase&walkView=first) and [Taitachugo meadow](./?watch=taitachugo-meadow&walkView=first) use the same local generator adapted from Taller del Páramo’s `lab/stream-reaches` study. Each follows 32 m of the prepared map course. The game samples the existing elevation at both ends. The four Toreadora ledges, their rocks, and the gravel shelf at Taitachugo are illustrative field-photo interpretations. Their individual heights and positions have no field survey.

The Quebrada Osohuaycu confluence uses portions of OSM ways 390489753 and 1174868858 from the December 3, 2026 project snapshot. The western and northern tributaries share their mapped junction. The playable height fit uses the archived 5 m contour samples and ties into the fitted drainage at its outer ends. Free Explore loads this reconstruction with the detailed WebGL terrain. The [original bed](./?watch=osohuaycu&bed=original) remains available for comparison. Toreadora west uses the existing government-derived course and illustrative water and rock treatments. [OSM attribution and ODbL](https://www.openstreetmap.org/copyright) · [Waterway analysis and pilot measurements](../../docs/waterways/README.md)


### Wet meadows and peat pools

[Water and wetlands](./?watch=water) links six views of the simulated storm. Three sources guide the location of soft ground.

- The [local wetland layer](js/hydrology/wetland-shapes.js) contains 32 closed ways tagged `natural=wetland` in the project's archived Cajas OpenStreetMap extract, including [way 1122465174 in the Llaviucu valley](https://www.openstreetmap.org/way/1122465174). The [extractor](../../tools/build-wetlands.mjs) retains way IDs and available wetland subtypes and rounds positions to the nearest metre in the game grid. © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright).
- ESA WorldCover 2021 v200 class 90 identifies herbaceous wetland in the project's 40 m dominant-cover grid. The existing asset uses the internal name `COVER.pasture` for this class. The field readout checks the original polygon or grid cell, independently of any blending at its edges.
- Eleven prepared channel records end at six distinct wetland locations. The simulated ground also collects water along gentle lake shelves, stream valleys and hollows. Each dry cell contributes to its steepest lower neighbour until the path reaches standing water, a sink or a boundary. Steep slopes, cliffs, bare ground and built land constrain the result. [Wetland model](js/hydrology/wetlands.js)

To verify the layer locally, install `osmium` and run `node tools/build-wetlands.mjs /path/to/cajas-context.osm.pbf --check` from the repository root. The input is the October 23, 2026 Cajas photo context extract (SHA-256 `f75603ef582b057e732035bd343bc98231772fc483e8d8f08d23ecce5d2a7f00`). Four ways specify wet meadow, one specifies swamp and 27 give no subtype. The game uses these boundaries as evidence of wet ground. It does not classify all 32 as peat bogs.

The field walk identifies the source at its sample point. Beyond the mapped cells and outlines it reports a terrain estimate. Small pools, moss cushions, plant density and soil wetness are illustrative. Hummocks keep the same roots as the storm advances. The slow wetland response holds water into the clearing. This model cannot establish peat depth, wetland limits for conservation work, or safe places to walk.

For a repeatable visual check, run the local player and use the [landscape replay](../../tools/replay-landscape.mjs) with `--views water-falls,water-mouth,water-luspa,water-bog,water-outlet,water-llaviucu`. Add `--canvas` for software graphics. The [browser walk](tests/water.browser.mjs) checks the storm, readings and field camera together.

### Lake inlets and outlets

The player checks each change between dry and wet stream stations against the fitted lake triangles. It inserts a station along the same segment when needed, keeping the original data and catchment samples intact. The last cross-section settles toward lake level. On WebGL the six nearest distinct joins within the local search window carry a short current into or out of open water. Width, direction and simulated runoff guide the effect. These are illustrative mixing patterns.

### After the rain

The source catalogue retains 60 river lines and 313 smaller channels. The [runtime network](js/hydrology/drainage.js) skips 35 exact copies among the smaller lines and removes eight closed traces that follow seven mapped lakes. Separate receiving extensions survive. Ten inferred connectors that crossed a primary river to reach another minor channel now stop at that first river. The simulator checks the shortened connections for cycles and keeps trail crossings clear. The original coordinates, reach indices and route records remain available.

WebGL shades the mapped channels and the crossing with the same water model. The [channel profile](js/hydrology/channel.js) integrates travel time downstream. Grade, width, the fall upstream and the local storm stage determine the modelled speed, bed shape, flow streaks and foam. Nearby boulders deflect the current. A steep sill can produce a falling sheet, spray and a deeper pool where the grade eases. Wading resistance depends on the water above the player's feet. Canvas shares the directional travel, carries one nearby stream into the lake surface and uses simpler surface colours. All depths, velocities, wetness readings, ripples, foam and local cascades are simulation effects. No flow gauge or bathymetric survey supplies them.

The [route validator](validate-itinerary.mjs) checks the animated centreline at both terrain detail levels through all 76 storm samples. A fixed lake or ford limits how far the water immediately downstream can rise. Some sections still cross bumps in the underlying terrain. Where the water cannot be graded within the local fit, the current falls still. The check covers continuous spans with active current at both ends.

Near the player, WebGL compares the joined stream triangles with the ground to find the waterline. The water, terrain and hiking trail share this edge so wet gravel blends into peat and moss even at a confluence. The 18.75 cm sampling interval describes a rendering effect. Stones and sedges are illustrative. The runtime fit leaves the original elevation and route files unchanged.

The five stepping stones, detailed bed and player-launched tracer belong to the Toreadora crossing. Nearby mapped channels carry smaller decorative leaves. The interactive gravel bar belongs to the separate Osohuaycu walk.

The [interactive crossing](./?watch=after-rain&walkView=first) fits an authored 8 × 21 m bed into reach 235 west of Toreadora. It is centred 283 m along the prepared course. The bed blends back into the existing terrain at stations 265 and 301 m. No source line, trail or surveyed elevation file was changed. The stones and the rule for walking between them are game design. This is not a surveyed ford or guidance for real crossings.

The December 13, 2026 Taller del Páramo study in `lab/after-rain/` supplies the bed, field decoder and leaf integrator in `js/after-rain/`. The game uses a local copy of `flow.bin` as `data/after-rain.bin` (SHA-256 `c7cded479877e8f2b55b31a8f43bcc39dd966118eebfbc501484de0b146635c3`). Taller's `bake.mjs` computes nine steady depth and velocity fields on a 12.5 cm grid. The player interpolates them by discharge. The shader uses their shear and surface drop for foam. Reflections sample the local bed and game sky. The leaf follows the velocities independently of those effects.

`crossing.js` stores minute samples of Taller’s `event(catchment(terrain), 'downpour', 'wet')` rounded to six decimal places. The example catchment consists of 107 cells draining to column 315, row 315 on the workshop’s 40 m elevation grid. Its simulated 23 mm storm, soil losses and travel times illustrate a delayed response. The gauge and channel represent different scales. The flow values are uncalibrated. The replay aligns the end of the rain at minute 13 with the clearing in Living sky. Peak discharge arrives at minute 17.

### The river remembers

[Compare the tributaries](./?watch=osohuaycu&walkView=first) or [start at the gravel bar](./?watch=osohuaycu&walkView=bar). These WebGL field walks use the reconstructed Osohuaycu terrain described above. The bar is an authored game crossing. Its location, opening time, assumed upstream storage and simulated levels have no field validation. The original bed and ordinary free exploration have no added movement restrictions.

Taller del Páramo’s `lab/river-memory/memory.mjs` and the local `js/after-rain/memory.mjs` use the same input pulse as After the rain, with four illustrative travel delays and pairs of stores. The plotted level is a relative measure based on the square root of release. It controls current, foam, spray, water extent and colour. The local marks in the gravel follow earlier levels in that event. Pools drain faster than the soil dries, and litter stays near the previous maximum. Scrubbing and returning to a reach at the same minute give the same bank. The 75-minute cycle ends dry.

For all 373 reaches, the game checks for a lake near the upstream endpoint, then a wetland outlet or at least one quarter wetland cover in up to 16 evenly spaced vertex samples, then a mean downhill grade above 9%. Remaining lines use a hillside response. These are scenery rules based on the prepared terrain. The model does not delineate individual watersheds or estimate measured flows. The Osohuaycu reconstruction explicitly assigns the west arm the steep response and the north arm the wetland response. The downstream line combines their releases with weights of 42% and 58% after a one-minute delay. The west crossing opens below 43% of the steep branch's peak stage.

WebGL samples the local wet footprint for footsteps, drifting leaves and stereo ambience. The directional stream layer uses the player's existing sound preference. The software preview uses per-reach speed, foam and margins, without the interactive bar. The separate Toreadora ford retains its measured-in-model depth fields and walking rules.

### Drainage fit and descent audit

The source centreline coordinates remain in the field dataset alongside the fitted lines. The fitter samples the simulator’s draped channel bed at intervals of at most 2 m. It adjusts paths sideways within 40 m of the source course and tries up to 80 m for persistent climbs. It holds source endpoints, nearby junctions and shoreline control points in place during fitting. An inferred extension can join a lower receiving stream, a fitted lake shore, or a cell classified as **herbaceous wetland** by ESA WorldCover. The search limit is 85 m; new connections can cross at most 0.15 m of local terrain rise. Receiver chains are checked for cycles. Width tapers at wetland outlets, and the player suppresses moving current on rising centre seams in both renderers.

| Audit measure | Source course | Initial routing | Crest cuts | Wider detours | Detours and eroded banks | Contour refinement |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Reaches with an overall uphill trend | 0 | 0 | 0 | 0 | 0 | 0 |
| Reaches with a local rise over 1 m | 241 | 182 | 182 | 99 | 81 | 46 |
| Largest local rise from a preceding low point | 40.7 m | 25.5 m | 21.6 m | 19.2 m | 19.2 m | 16.2 m |
| Total uphill travel, summed vertically | 5,079.2 m | 2,763.0 m | 2,716.6 m | 1,407.3 m | 1,352.1 m | 980.8 m |

The table describes the generated data. The [itinerary check](validate-itinerary.mjs) repeats the two-metre audit on the fitted walking surface as well. All 373 reaches finish at or below their source within the 2 cm tolerance. Local rises still occur in the elevation model. The renderer suppresses moving current across uphill seams on both the near and distant water surfaces.

The first carving pass ranked the 32 worst remaining rises. It lowered 20 of their maximum climbs, including Quebrada Osohuaycu from 25.5 m to 21.5 m. Cuts are capped at 4 m, taper through the banks and avoid lake water, junction endpoints and inferred connections. Each proposed cut must also preserve or improve the largest rise and total uphill distance on neighbouring reaches. The sparse 5 m bed grid modifies the simulator terrain used for walking and rendering. The original elevation file is retained. [Inspect the Osohuaycu crest](./?watch=streambed).

The wider search tested all 182 reaches that still rose by at least 1 m after the crest cuts, starting with the worst. It retained detours on 176 reaches. Local searches can pass up to 200 m from the previous course. They hold endpoints and joining tributaries in place, and can follow connected lake water around a peninsula or cross the same lake shore at a lower point. An accepted route must reduce total ascent without increasing its maximum rise. Trail crossings are computed again on the resulting lines.

On 77 reaches the second terrain pass cut a shallow trough and graded its banks. Incision depends on channel width, uphill travel along the bed, and the elevation difference across the hillside. It tapers into the ground, protects fitted lake water and drainage connections, and keeps the combined cut within 4 m of the original simulated ground. This is an offline terrain adjustment for the simulator. Both renderers and the walking surface use the same revised triangles. The check found 292 reaches strictly below 1 m, including 101 newly below the threshold. [Visit the eroded channel on Río Patul](./?watch=riverbend).

The next pass tested all 81 reaches still above 1 m. At the start of Río Llaviucu, the Mamamag / Taita Chugo water plane is 3,543 m. The old course climbed to 3,562.2 m after 218 m of travel. On a 5 m sampling grid, the lowest pass between the outlet and the downstream valley in a 2.2 × 1.75 km local window was also about 3,562.2 m. The coarse surface had lost the low passage. In the archived Cuenca contours, the 3,545 m line passes about 22 m from the old crest. A route fitted to that terrain reduces the initial outlet rise to 0.30 m. The maximum across the full river is 0.77 m at the standard sampling interval and 0.80 m at 0.1 m spacing. [Inspect the Río Llaviucu outlet](./?watch=llaviucu).

### Upper Mamamag scenery comparison

[Walk the comparison](./?watch=llaviucu&scenery=after) or [start in the condor view](./?watch=llaviucu&scenery=after&sceneryView=condor).
This reach drains upper Laguna Mamamag / Taitachugo, not the downstream lake
also named Llaviucu. **Before** hides the whole added prop group at the current
camera position; **After** restores it. **On foot** and **Condor view** return to
the two starting points; ordinary movement works afterward.

The scene dresses one existing modeled step and its upstream approach. The
[Wikiexplora field account](https://www.wikiexplora.com/Laguna_Taitachugo_por_Llaviuco#Descripci%C3%B3n_de_la_ruta) describes a cascade just downstream of its second ford, with a documented track
error on the far bank. It informs the sequence, not a surveyed pin or verified
crossing. The dressing uses embedded cobbles, larger mossy boulders and ledge
rocks, fungi mounted on deadwood, and puffballs on dry litter. The walk spawn
is on a dry bank. Collision, terrain, water and fitted drainage remain unchanged;
the added props are visual only. No third-party images are bundled.

The five local GLBs are baked from [Taller del Páramo's merged rock and fungi studies](https://github.com/travispence/taller-del-paramo/tree/be166615e4225aeacdf6045a9684f7228be0fad6/lab).
Run `node tools/build-mamamag-assets.mjs /path/to/taller-del-paramo` to regenerate
them from that pinned checkout. Small draw batches reuse each model; only the
outlet comparison loads these assets. The normal expedition is unaffected.


The contour refinement uses a bounded extract of the local `curvas_nivel_5m(1).gpkg` layer (5 m contour interval, EPSG:32717, elevation field `elevacion`, archived SHA-256 `eaf0ed89138aae195d2936ccad4cb95f996a0dfebaaa6238cd04c72a91747b3e`). `tools/build-channel-contours.py` triangulates the contours and samples them at 5 m spacing. `tools/data/channel-contours.bin` contains the source elevations for the problem areas. Pass the GeoPackage path to that script to refresh the same extract. The drainage builder uses lower ground supported by this surface in narrow corridors and tapers the adjustments into the existing hillside. It records the source-based changes separately in `contourOffsets`. The 4 m cap applies to modeled erosion on top of that terrain. Contour interpolation is an estimate between measured lines.

The final check placed 35 additional reaches strictly below 1 m, bringing the total to 327 of 373. The worst remaining climb is 16.2 m on Río Cajas. Reaches and their inferred connectors retain their downhill endpoint checks. Tributaries share the revised ground at confluences.

The initial routing pass adjusted 250 of the 373 reaches and added 151 inferred extensions. Of those extensions, 128 join another stream, 20 enter a lake and 3 enter mapped wetland. Including existing contacts, 11 reaches end directly in mapped wetlands. The procedure left 83 outlet ends unresolved. Following every connection to its ultimate destination, 89 reaches feed a lake, 15 feed a wetland, 72 drain to the terrain boundary and 197 lead to an unresolved end. These figures describe this terrain revision and map coverage. The game’s 40 m terrain includes illustrative relief, and the inferred links and wetland termini have no field verification.

Run `node tools/build-drainage.mjs --check` to repeat the fit, verify the joins and reproduce the audit against the bundled assets. The drainage member of `data/field/sites.json` records each reach’s receiver, where its inferred extension begins, and the aggregate report.

### Field habitats

The 2014 ecosystem classes from MAATE and the IIGE geological units are sampled on the same 40 m grid as the landscape. Five ecosystem classes guide vegetation, together with the existing WorldCover, slope and wet-ground rules. Geological units guide exposed-ground colours and boulder forms. Individual plants and rocks are illustrative. Position readings include nearby IGM 1:50,000 spot heights where available. The game keeps the source terrain elevations. The retained ecosystem and vector extracts have unverified redistribution terms.

Maximum depth and volume for Toreadora (CJ-003) and Unidas (CJ-022) come from the Cajas NP Bathymetry Survey sheet in the Mosquera et al. workbook cited above. They describe each lake as a whole.

Rebuild field assets with Python, Rasterio, Shapely 2 and Node.js. Run
`python3 tools/build-field-sites.py WORKBENCH SENDEROS_ASSETS SOURCE_REFERENCES`
where SENDEROS_ASSETS is the Android app’s main assets directory. Add newly generated asset paths to the local server allowlist in files.json.

## Illincocha and Izhincocha

Both names refer to the same IGM lake in the game, source 4555. The original polygon, source name and fitted level of 3,983 m remain in the terrain data. [Site research and sources](../../docs/gameplay/birds/illincocha-research.md) compare the guide, published sampling coordinates, place names and local imagery. ETAPA gives 3,800 m. Alonso and Jaume report a shore sample at 3,986 m.

The grove uses the historical plot area, count of tucshi and sampled mean height as modelling references. Current plant positions, densities of the other species, short turf, aquatic beds, individual wildlife, mist and timing are inferred. Two recordings in the existing licensed libraries were made at the lake. An [earlier guide](https://ilamdocs.org/blob/Avitusismo_C-Tur.pdf?classname=Document&fieldname=attachment&record=3021#page=49) mentions occasional horned owl sightings here. The [owl recording](https://xeno-canto.org/364160) is from the high park. Its exact location is unspecified. The [underwater close-up](./?watch=illincocha&site=shallows) uses an original articulated lateral illustration of *Hyalella cajasi*, based on the [published description](https://doi.org/10.3897/zookeys.686.12223). Its scale is in simulated millimetres.

## Llaviucu and Bosque de San Antonio

[ETAPA’s guide, pp. 44–46](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23) describes the lake, former pasture and montane forest. The [geography and hacienda notes](../../docs/gameplay/birds/llaviucu-geography.md) document the IGM lake, OSM paths, building footprints, adjusted pier and the 2.7 km approach to San Antonio. The location of the forest transition is inferred. Wall heights, openings and the three ink studies interpret the [architectural survey](https://revistas.udelar.edu.uy/OJS/index.php/msiacot/es/article/download/1317/1190/3773#page=4). No photographs from the survey are included.

The [52 bird accounts](../../docs/gameplay/birds/llaviucu-birds.md) distinguish the 19 birds named in the ETAPA site text from other field reports. The [recording inventory](../../docs/gameplay/birds/llaviucu-sound.md) gives contributors, localities, licenses and edits for the bird recordings and the culpeo bark from Chile. The [botanical list](../../docs/gameplay/birds/llaviucu-botany.md), [forest placement](../../docs/gameplay/birds/llaviucu-forest.md), [animal observations](../../docs/gameplay/birds/llaviucu-fauna.md) and [underwater study](../../docs/gameplay/birds/llaviucu-lake.md) explain which species have local evidence and which illustrate possible relationships. The models, encounter times and individual positions are simulations. The underwater scene combines multiple depths and scales.

## Birds

The [ETAPA inventory](../../docs/gameplay/ETAPA-BIRD-PLAN.csv) follows the 145 printed entries in [Tinoco and Astudillo’s 2012 guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173). The [birdwatching notes](../../docs/gameplay/ETAPA-BIRDS.md) cover the checklist, taxonomic changes, model references, eight adjusted elevation bands, habitat assets and recording credits. The species models and text are original. Distinctive visual features and sizes are approximate.

The journal uses original AI-generated watercolors of birds, other animals, plants, valleys and habitats. The additional animal and botanical plates are in `data/avifauna/animals.webp` and `plants1.webp` through `plants3.webp`. The Illincocha landscape and plant plates are `illincocha.webp` and `illincocha-plants.webp`. The separate `hyalella-cajasi.webp` plate was drawn from the animated model. The illustrations simplify shapes and colors. Silhouettes and pencil studies derive from the same plates. The printed stamp is an interface element. The viewfinder and saved photographs show the live game scene. Atlas markers use simulated coordinates from the encounter or a suggested search area. The [recording credits](../../docs/gameplay/birds/recordings.md) describe the independent recording locations. Audio files retain their individual licenses.

Each of the 142 terrain-based profiles has three [suggested study areas](js/avifauna/study-sites.js). The [terrain survey](../../docs/gameplay/birds/terrain.md) favors the areas named by ETAPA where they match the game map. The exact placement of every bird and plant is simulated. The condor, Turquoise Jay and Andean Guan continue to use their own encounters. The table below describes the earlier sandbox profiles and condor.

The birds are illustrative. Proportions, plumage and behaviour follow field guides and the references below, but timings, distances and habitat placement are game choices tuned in the [sandbox](birds.html). The behaviour column describes what each species does in Flight World.

| Species | Behaviour in Flight World |
| --- | --- |
| Carunculated caracara · curiquingue (*Phalcoboenus carunculatus*) | Pairs walk the open páramo, dig and peck, and fly off on broad, flap-and-glide wings. |
| Andean lapwing · ligle (*Vanellus resplendens*) | Runs, stops and stabs. A disturbed group circles the intruder at a few metres before landing well away. |
| Chestnut-winged cinclodes · chungüi alicastaño (*Cinclodes albidiventris*) | Forages on turf and lake margins, cocks its tail and flushes low, showing a chestnut wing band. |
| Plumbeous sierra finch (*Geospizopsis unicolor*) | Small mixed male and female flocks hop and glean. One bird flushing lifts the flock in bounding flight. |
| Violet-throated metaltail · metalura gorjivioleta (*Metallura baroni*) | Guards a few flowering Chuquiraga shrubs from a lookout twig, hover-feeds at the flower heads and sallies for insects. |
| Andean teal · cerceta andina (*Anas andium*) | Swims and upends to feed. It flushes straight off the water and lands with a skid and ripple. |
| Silvery grebe · zambullidor plateado (*Podiceps occipitalis*) | Dives to feed and to escape, travelling under water and resurfacing several metres away. It doesn't fly in the game. |
| Andean gull · gaviota andina (*Chroicocephalus serranus*) | Patrols the lakes on long glides and drops to the water to rest. |
| Andean condor (*Vultur gryphus*) | Circles in rising air over high ground and glides between thermals with rare wingbeats. |

The approach-and-flush model follows Craig Reynolds, [*Interaction with Groups of Autonomous Characters*](https://www.red3d.com/cwr/papers/2000/pip.pdf) (2000). The local species choices and behaviours draw on Juan Manuel Aguilar Ullauri, [*Páramo: Las aves revelan la ecología del Macizo del Cajas*](https://publicaciones.uazuay.edu.ec/index.php/ceuazuay/catalog/download/329/712/1349?inline=1) (Universidad del Azuay, 2024), the [violet-throated metaltail study in *Bird Conservation International*](https://www.cambridge.org/core/journals/bird-conservation-international/article/distribution-ecology-and-conservation-of-an-endangered-andean-hummingbird-the-violetthroated-metaltail-metallura-baroni/290187165295E0037AB3E715B445EE5C), and [Andean condor flight tracking](https://cronfa.swan.ac.uk/Record/cronfa54372/Download/54372__17769__090adb3675f240c2b8903943a14db5f2.pdf) that found flapping in a very small share of flight time. These references were supplied with the request and have not been rechecked against every detail here.

Perch choices follow the species accounts: caracaras watch from rocks, cinclodes sing from them, sierra finches move between the ground and shrubs or trees, and hummingbirds feed at Puya and other páramo flowers. The perch points come from the world's own models (`perchesNear` in [world.js](js/world.js)), which uses the same seeded placement rules as the drawn boulders, scree, Polylepis and Puya.

Most birds use [shared rigs](js/birds.js) and [species profiles](js/avifauna/) with body, head, wing and tail outlines and plumage painted into vertex colours. Individuals share geometry within a plumage. The [notebook renderer](js/avifauna/portrait.js) draws the articulated models on demand.

## Sound

The [expanded bird bank](data/audio/avifauna/catalog.json) adds 223 excerpts for 135 species to the [original manifest](data/audio/manifest.json). The notebook offers a clip for each of the 145 entries. The [recording notes](../../docs/gameplay/birds/recordings.md) document author credits, license links, excerpting, processing, source checksums and two notebook-only references. In the player, open **Tools → Field guide → Sound credits**.

The earlier bird calls are short clips cut from [xeno-canto](https://xeno-canto.org/) recordings, located through the xeno-canto dataset on [GBIF](https://www.gbif.org/dataset/b1047888-ae52-4179-9dd5-5448ea342a24) with each recording's call type and licence. Cajas recordings were preferred, then the rest of Ecuador. The grebe calls come from Chile and Argentina because no Ecuadorian recording allowed trimming. Circling condors stay silent. The notebook can play a reference recording of a captive female in Colombia. Wind, lake water, streams, rain and thunder come from Wikimedia Commons. None of them were recorded in Ecuador, so they stand in as general mountain ambience.

Frog calls come from iNaturalist research-grade observations, found through GBIF's Ecuadorian frog recordings. Three species were recorded around Cuenca and Cajas: the rain frog *Pristimantis unistrigatus*, the Cuenca marsupial frog *Gastrotheca cuencana* and the Cajas rocket frog *Hyloxalus vertebralis*. Two longer rain-frog recordings and a recording of the related *Gastrotheca riobambae* come from around Quito. The *G. riobambae* recording stands in for *G. cuencana*, whose only recording is a short phone clip. Each recording was band-limited to its frog's calls, which also removes birds and city noise. When each species calls is a game approximation tied to the light settings: rain frogs at dusk, at night and in drizzle; marsupial frogs at night; the rocket frog by day near water. Where they call from is also approximate: caller positions come from nearby water and land cover, not mapped frog habitat.

[`boots.mp3`](data/audio/boots.mp3) contains original game effects generated with OpenAI Sound. Boot impacts, brush, grit, mud and splashes were trimmed, layered and levelled by ear. Three half-second variations per surface share one file. The ten surface classes, traction, jumps and tread marks are gameplay approximations. These effects do not document field conditions or identify safe crossings.

[`audio-sources.json`](audio-sources.json) lists every field recording with its recordist, locality, licence and source page, and the game reads the same credits from `data/audio/manifest.json` for **Sound credits** in the help panel. [`build-audio.py`](build-audio.py) finds individual calls in each recording, keeping bursts at least 10 dB above the recording's background, and cuts them into clips with short fades. It turns the steadiest 20–28 seconds of each ambient recording into a seamless crossfaded loop. The earlier automatic selections and ambient loops were checked visually. The Llaviucu bird clips use the hand-picked intervals below. The spectrograms in `dist/audio-qa/` show which parts were used.

Licences: most bird recordings are CC BY-NC-SA, which allows non-commercial use with credit and requires the trimmed clips to keep the same licence. A few are CC BY-SA. No-derivatives (ND) recordings were excluded because clips are trimmed, including the Andean teal recording XC76269 in `data/XC76269.mp3`. The frog recordings are CC BY or CC BY-NC. The ambient sources are CC BY, CC BY-SA, Free Art License or public domain. A commercial release would need the NC recordings replaced or licensed separately.

### Llaviucu bird calls

For the two [Ruta 7 encounters](../../docs/gameplay/LLAVIUCU-WILDLIFE.md), six recordings were auditioned and trimmed by ear into 15 mono clips. The game places each voice at its bird in 3D. Each edit retains the licence of its source. The non-commercial guan tracks require replacement or separate permission for a commercial release.

| Sound | Recording and recordist | Licence |
| --- | --- | --- |
| Four Andean Guan phrases | [XC949140 · Lago Llaviucu, Azuay](https://xeno-canto.org/949140) by Gabriel Leite | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) |
| Display wing rattle | [XC238789 · Volcán Tungurahua](https://xeno-canto.org/238789) by Niels Krabbe | [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) |
| Turquoise Jay whistles and answers | [XC242483 · Río Paute](https://xeno-canto.org/242483) and [XC242485 · Cerro Quillotuñi](https://xeno-canto.org/242485) by Niels Krabbe | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Turquoise Jay rasp and alarm | [XC242487](https://xeno-canto.org/242487) and [XC242488](https://xeno-canto.org/242488) from Sural by Niels Krabbe | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

The edits filter rumble and hiss, fade the edges and balance levels. At normal speed the clips keep their recorded pitch and rhythm. The ordinary guan wingbeats and landing use [filtered noise](js/montane/calls.js) timed to the animation. The call exchanges and the golden-hour return display are staged.

[`audio-sources.json`](audio-sources.json) includes the source checksums, trim intervals in seconds, filter frequencies and playback gains. To rebuild just these two birds from the project root, run `python3 experiments/flight/build-audio.py --download --trail`, then `python3 experiments/flight/build-audio.py --trail` and `node experiments/flight/validate-audio.mjs`.

## From the páramo to Laguna Llaviucu

[Walk the descent](./?watch=llaviucu-descent) · [Fly from Mamamag](./?watch=llaviucu-flight) · [Stand on the south bank](./?watch=llaviucu-lake)

The player appends 80 columns (3.2 km) along the eastern edge before it fits the ground, water and paths. [The valley layers](data/east/valley.json) keep the western datum and the original lake IDs. Two basins that crossed the edge now have their full water meshes. The 18 additional basins include IGM 4690, Laguna Llaviucu. Its 3,145.5 m water plane is a terrain estimate. Distant eastern relief uses coarser GLO-30 samples up to 16 km past the playable edge in WebGL.

- **Water** · The IGM upstream channel meets [OSM way 296120722](https://www.openstreetmap.org/way/296120722), the G12 meanders traced on the regional orthophoto and [outlet way 296120721](https://www.openstreetmap.org/way/296120721). The joins and the connection under the lake are modeled. [Wetland 1122465174](https://www.openstreetmap.org/way/1122465174) helps shape the valley floor. Grading reduces canopy steps in the surface model along the water and path.
- **Trail** · The 4.83 km walk starts on the lower part of Ruta 7. [Way 32888172](https://www.openstreetmap.org/way/32888172) reaches its mapped end before the lake. The guide continues on ways 390506342 and 390517064. Ways 50443340, 944107533 and 944107532 complete the circuit. Way 47650315 adds an eastern spur. [Download these alignments](data/east/valley.json) · © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). The approximately 535 m descent and the 6.4 km flight describe game movement. Check current local guidance for real travel.
- **Forest** · The lower belt uses the ecosystem, WorldCover, imagery and geology layers described below. Density, stream margins, individual plants, flight heights and trail grades are scene design choices.
- **Rebuild** · Run `python3 -B tools/build-east-valley.py /path/to/geodata-workbench` at the repository root with the Workbench source archives available. The [builder](../../tools/build-east-valley.py) reads the Cuenca terrain, 2010 regional orthophoto and Sentinel-2 tiles, the local projected surface model, ecosystems, public hydrography and geology, and the OSM extract. It uses the shoreline builder dependencies, Rasterio, Pillow, SciPy, Shapely 2, PMTiles, Node and osmium. Use `--cover` for a local ESA WorldCover v200 tile or aligned window and `--osm` for an alternative matching PBF. It writes six derived files under `experiments/flight/data/east/`. The base layers and Workbench sources stay in place.

For visual checks, [the landscape replay](../../tools/replay-landscape.mjs) has five fixed viewpoints. Run it with `--views llaviucu-ridge,llaviucu-forest,llaviucu-river,llaviucu-meadow,llaviucu-shore` against a local player. The [descent test](tests/llaviucu-descent.test.mjs) traverses the route and lake circuit, checks the glide and exercises existing atlas saves. [Itinerary checks](validate-itinerary.mjs) use the expanded game by default and the original survey with `--source-ground`.

## Llaviucu field walk

The linked field area spans 3.6 km around the published G12 end-moraine point (705571 E, 9685621 N, WGS84 / UTM 17S). The separate G12 walk keeps its own close-up surface. The expanded main terrain now includes this part of the valley. The terrain samples the public Copernicus GLO-30 S03 W080 tile. The ground image combines the municipal 2010 regional orthophoto and the Workbench Sentinel-2 composite under the terms above. ETAPA/IGM supplies the Río Llaviucu and lake context. The small bends follow a local trace of the municipal photograph. The route is a virtual camera walk. The crest axis, height, erratics, channel cross section, gravel sorting and fungal occurrences are artistic estimates. [Geosite inventory, table 6](https://doi.org/10.3390/su14053120) · [Copernicus tile](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S03_00_W080_00_DEM/Copernicus_DSM_COG_10_S03_00_W080_00_DEM.tif)

The valley photograph is cropped from figure 5f of Navarrete et al. (2022), *Assessment of Geosites within a Natural Protected Area*. It depicts the G9 valley viewpoint. Four additional photographs supplied for this walk show meadow gravel, a riffle, a mossy boulder and a shallow stony stream. Their exact camera locations are unconfirmed. The mossy boulder photograph guides surface treatment. The fungal bodies are procedural. [Published photograph](https://www.mdpi.com/2071-1050/14/5/3120#fig_body_display_sustainability-14-03120-f005) · [CC BY 4.0 for the published figure](https://creativecommons.org/licenses/by/4.0/)

To rebuild the terrain excerpt, run `python tools/build-llaviucu.py DEM.tif ETAPA_GEOJSON_FOLDER WORKBENCH_TILES_FOLDER` with Pillow, GDAL and the PMTiles CLI. Rock GLBs retain the studio's per-vertex moss and joint fields. Rock colonies grow only where both fields overlap on upward-facing host triangles.

### Upper montane forest

[ETAPA’s Cajas route guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/rutas_editado.pdf?ver=2018-11-07-074845-667#page=21) describes the evergreen forest on the eastern side of the park around Llaviucu and Mazán at roughly 2,900–3,400 m. The [Ruta 7 start](./?watch=montane) is on an existing OSM trail segment above Llaviucu. In the main player the eastern half of the grid, that elevation band, ecosystem 4 and WorldCover tree cover must coincide for the taller trees. Shrubland in that band gets a lighter edge mix. WorldCover describes cover only. The east–west split, heights, spacing and individual tree choices are simulation rules.

The [Turquoise Jays on Ruta 7](./?watch=turquoise-jay) use the same original model as the G12 study. The [Peru Aves account](https://www.peruaves.org/corvidae/turquoise-jay-cyanolyca-turcosa/) informed the pale forehead, dark mask, throat marking and use of the canopy. The pair, their Arrayán and the timing of each hop are staged for the game. See the [Llaviucu wildlife plan](../../docs/gameplay/LLAVIUCU-WILDLIFE.md) for the distinction between park records and modeled positions.

For the [Andean Guan on Ruta 7](./?watch=andean-guan), [ETAPA’s Cajas bird guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=8) provides the forest locality, 53–59 cm size range and diet. The photographs in [Peru Aves](https://www.peruaves.org/cracidae/andean-guan-penelope-montagnii/) informed the plumage and facial markings. The mesh, feather textures and movements were made for the game. The two trees, fruit cluster and flight are illustrative. The three park-wide records in GeoData Workbench’s `inaturalist-cajas.json` carry no perch locations. The [perched call](#llaviucu-bird-calls) was recorded at Lago Llaviucu.

The [Llaviucu walk](llaviucu/index.html) uses its own G12 terrain. Two slopes carry dense bands of trees with scrub descending toward an open meadow, informed by the field photographs and the [Llaviucu study in Universidad Verdad 63](https://www.uazuay.edu.ec/sites/default/files/public/publicaciones/UV-63.pdf#page=54). Its first three stops are staged views of the forest edge, a perched jay and a bromeliad. The [ETAPA bird guide](https://www.etapa.net.ec/Portals/0/Parque%20Nacional%20Cajas/Documentos/GUIA_AVES_2012_FINAL-edited.pdf?ver=2018-11-07-074822-173#page=23) lists the Turquoise Jay (*Cyanolyca turcosa*) in the forest. Its plumage follows the [Sibundoy guide](https://www.birds.cornell.edu/latam/wp-content/uploads/2023/09/Aves-de-sibundoy-2014-1.pdf#page=280). The bird and all plant positions are invented for the walk.

The two tree models borrow growth habits from sarar (*Weinmannia fagaroides*) and arrayán (*Myrcianthes rhopaloides*). Both reuse Expedition’s woodland bark, moss and shoot textures. The understory includes young *Vallea stipularis*, *Salvia corrugata*, a generic fern and a tank bromeliad. At the edge, *Barnadesia arborea* has paired spines, oval leaves and pink flower heads with pale hairs, following the [FONAG guide to riparian plants](https://www.fonag.org.ec/web/wp-content/uploads/2024/06/Guia-practica-de-identificacion-de-plantas-de-ribera.pdf#page=32). The [Universidad de Cuenca study](https://rest-dspace.ucuenca.edu.ec/server/api/core/bitstreams/192fd73b-f7fe-48af-abc2-1a61aedbd945/content#page=20) and [three-species forest study](https://www.scielo.cl/scielo.php?lng=es&nrm=iso&pid=S0717-92002024000100177&script=sci_arttext&tlng=es) support the tree choices. Form references include [Vallea](https://www.efloras.org/florataxon.aspx?flora_id=201&taxon_id=134325), [native trees and shrubs of Cuenca](https://dspace.uazuay.edu.ec/bitstream/datos/8784/1/Uazuay_Libro_GuiaArboles.pdf#page=61), the [Cajas flora guide](https://www.missouribotanicalgarden.org/Portals/0/staff/PDFs/ulloa/FloraParamoCajas_Libro.pdf#page=20) and the [*Tillandsia complanata* description](https://www.bromeliad.nl/encyclopedia/brome.php?action=showLitRef&id=2488). The generic models do not assert a species identification.

GeoData Workbench’s `data/sources/nature/inaturalist-cajas.json` (20 October 2026, [iNaturalist place 51535](https://www.inaturalist.org/places/cajas-national-park-ec), SHA-256 `213d624c9400e8d483257c3de7d9ff0f8e6745b0bbf609c2961ac5d14cd37ce1`) supplied a park-wide cross-check. The filtered record counts are 4 for *W. fagaroides*, 1 for *M. rhopaloides*, 2 for *V. stipularis*, 12 for *S. corrugata*, 5 for *B. arborea*, 3 for *Polystichum orbiculatum* and 3 for *T. complanata*. The index has no coordinates. No observation photos or descriptions were imported. The Workbench lake-name comparison separates Llaviucu / Zorrocucho (CJ-001) from Mamamag / Taita Chugo (CJ-050).

### High wetland comparison

The [Cajas flora guide on firmoss](https://www.missouribotanicalgarden.org/Portals/0/staff/PDFs/ulloa/FloraParamoCajas_Libro.pdf#page=121) describes the local form of *Phlegmariurus crassus* among wetland cushions. Overlapping scales turn red on the branching shoots. The [Plantago account](https://www.missouribotanicalgarden.org/Portals/0/staff/PDFs/ulloa/FloraParamoCajas_Libro.pdf#page=124) describes the stiff, pointed leaves of *Plantago rigida*. The Workbench sample above has five records for the firmoss and seven for the plantain across the park. Neither model shows flowers.

The game places occasional colonies in mapped páramo cells (ecosystems 1–3) with peat or WorldCover herbaceous wetland, at 3,500–4,450 m and a modeled slope of 13° or less. These thresholds, the mix of species, plant ages, spacing and grass heights are design choices. Roots avoid paths, water and protruding rocks. Where the game models a raised peat mat at Togllacocha, plants use that surface. The groups suggest wetland structure without depicting individual observations.

### Río Llaviucu boulder bank

The playable bank uses the Taller del Páramo Llaviucu meadow study, patch seed 4477 and fractured erratic revision 2. The three clusters retain their metre-scale offsets and yaw. Cajas seats the stones on its own terrain, measures exposed surfaces for lichen and moss, and mounts illustrative puffballs in moss pockets. The group occupies a modeled grassland bank beside Río Llaviucu. The photograph informed the forms and ground contact. Individual stone positions and fungi are illustrative.

Refresh the generator snapshot from the sibling Taller checkout with `node tools/sync-llaviucu-boulders.mjs`. The local player includes the snapshot in its offline manifest.

The stream-bank generator also samples the prepared drainage lines at seeded intervals. It measures cross-slope on the playable terrain and compares the upstream and downstream directions to identify inside bends. Steep-bank groups track the local contour with deeper burial. Inside bends spread smaller stones along a curved margin, while low banks use looser clusters. The same Taller ground-contact routines fit each specimen, color its exposed surface and root grass around the seated edges. Water, mapped trails and built ground constrain placement. These are illustrative patterns, not surveyed boulder locations or vegetation inventories.

On these bank rocks, thin lichen-like islands favor open faces and irregular moss mats favor sheltered ledges. Individual cracks can remain dark and bare. Near-detail fruiting bodies use the Taller pocket model with the game's existing tan puffball, ash puffball and silver rosette meshes. The meadow and channel photographs guide color, cover and placement. Dampness, organic substrate and fruiting are modeled hypotheses. [Taller photo study](https://github.com/travispence/taller-del-paramo/tree/eb8e3f0b902d90c231f47138e4602520242a5c7a/lab/llaviucu-boulders)

### Togllacocha wetland bend

The local Route 4 study uses Travis Pence’s *A wetland shore at Togllacocha* and *Green margins of Togllacocha* (field photo IDs f5b254e93aed and 7369b408174b). The hand-shaped channel and cushion spacing are interpretations of those views. The northern cushion meadow follows the fitted Toglla Cocha terrain across about 2.4 modeled hectares. Its inland extent follows the annotated landscape view. The main channel and its narrow side inlets open into the mapped lake. Low green cushion tips edge the cuts, with taller tussocks farther inland. The olive and straw-colored patches in the photographs guide the cover pattern. The generator places moss on hummock crowns, dark peat in breaks between them, and sedge and fallen blades along their shoulders. The mat leaves space around existing streams and paths. Two additional reaches trace the fitted lake polygon around the western and eastern banks. Their modeled width and cover respond to the rise inland from the shore. The two photos guide the materials across those reaches. Taller owns the shared generator at `lab/togllacocha/bend.mjs`. Merge changes to that generator into `experiments/flight/js/togllacocha.js` while retaining the game’s wet-edge shader and local cover functions.

The [channel viewpoint](./?watch=togllacocha-channel) and [green margin viewpoint](./?watch=togllacocha-margins) use those two catalogued camera positions. The walking lens stays at 65°. Taller uses estimated vertical angles of view of 61° and 46° for the two saved comparisons. Neither photograph contains a surveyed sightline.

At the green margin the earlier fitted ground put the hiker’s eyes 0.51 m below the lake plane. [Basin fitting](js/terrain/ground.js) adds two tapered shoulders around the tributary corridor at source lake 5048, with maximum modeled rises of 17 m on the west and 12 m on the north. The water plane remains at 3,859 m. [Local cover](js/togllacocha.js) shortens the grass toward the wet meadow and increases exposure on steep parts of the eastern ridge. These are photo-guided scenery estimates. The source elevations, mapped paths, watercourses, lake outline and tree inventory are unchanged.

### Togllacocha east ridge

The [green margin view](./?watch=togllacocha-margins) looks across the lake toward two high points. An 840 × 800 m patch east of the lake uses the original [Copernicus GLO-30 surface](https://registry.opendata.aws/copernicus-dem/) in place of the smoothed terrain and generated folds. The WorldDEM-30 credit above applies. Samples are bilinearly interpolated at the player's 20 m half-cells, rounded to metres and blended into the surrounding terrain over 80 m. Shore anchors remain fixed. This restores detail from the same nominal 30 m source. Ecuador’s [MDT catalogue](https://www.datosabiertos.gob.ec/dataset/modelo-digital-del-terreno-mdt-de-ecuador) describes finer terrain data. No finer height sheet for this area was verified or used.

Twenty likely ledge traces come from visual interpretation of two municipal 2010 orthophoto grids. Nine use the 1.5 m grid and eleven use the 0.4 m grid. The photo of the east face helps interpret the silhouettes. Dark lines can also be shadows or vegetation. Widths, breaks and 5–14 m relief parameters are scenery estimates. Visible facets supply the walking surface. The game ships coordinates and elevations only for this patch. Taller displays a separate crop from the 1.5 m grid.

Fuente: [Portal de Datos Abiertos del Gobierno Autónomo Descentralizado Municipal del cantón Cuenca](https://cuencaendatos.cuenca.gob.ec/dataset/geoportal-catastro1). Ortofoto del 2010 (catastro:Ortofoto_2010). Obtención 2026-10-09. Fecha de datos indicada por el recurso del catálogo 2025-03-20. Actualización de metadatos 2026-01-26. Fecha de actualización específica del ráster no publicada. [CC BY-NC 2.0](https://creativecommons.org/licenses/by-nc/2.0/). El Gobierno Autónomo Descentralizado Municipal del cantón Cuenca no es responsable por la interpretación y aplicación de la información.

The [second municipal layer](https://ide.cuenca.gob.ec/geoserver/ide/wcs?SERVICE=WCS&VERSION=1.0.0&REQUEST=GetCoverage&COVERAGE=ide%3AOrtofoto2010&CRS=EPSG%3A32717&RESPONSE_CRS=EPSG%3A32717&BBOX=694844.5,9689939.5,695663.7,9690758.7&WIDTH=2048&HEIGHT=2048&FORMAT=GeoTIFF) (ide:Ortofoto2010, obtained 2026-12-27) has a different grid. The builder uses its georeferencing to transform hand-picked points into game coordinates. Neither project includes pixels from this layer. Its separate reuse terms have not been verified. The Catastro component retains its noncommercial conditions.

Rebuild from the [S03 W080 tile](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S03_00_W080_00_DEM/Copernicus_DSM_COG_10_S03_00_W080_00_DEM.tif), the local 1.5 m Catastro tile (EPSG:32717 upper left 694272 E, 9692160 N, 2048 × 2048) and the second municipal layer crop linked above. The [builder](../../tools/build-togllacocha-ridge.py) checks the three SHA-256 digests before writing. Use NumPy, SciPy, rasterio and pyproj. The optional final path uses GDAL to reproject and compress the Catastro crop for Taller.

```sh
python3 tools/build-togllacocha-ridge.py glo.tif aerial.tif municipal-40cm.tif ../taller-del-paramo/lab/togllacocha/ridge.webp
```

### Simulated wetland flights

Full WebGL uses the regional wetland treatment by default. Fly over the [western lakes](./?watch=wetlands&site=west), [northern drainage](./?watch=wetlands&site=north), [eastern valley](./?watch=wetlands&site=east), [southern confluence](./?watch=wetlands&site=south) or [central valley](./?watch=wetlands&site=valley). Append `&mats=pilot` to compare the same route with just the three original sites. Use `&mats=off` for the earlier ground and plants.

The [hand-shaped mats](js/hydrology/mire-trial.js) at [Taitachugo–Mamamag](./?watch=wetlands&site=mamamag), [Togllacocha](./?watch=wetlands&site=togllacocha) and the [summit pools](./?watch=wetlands&site=pools) retain their 4 m spacing and take priority in their 640 m squares. Elsewhere [regional mats](js/hydrology/mire-region.js) use the 10 m Taller study across the 23.2 × 19.88 km game extent, including the eastern valley. Both spacings describe simulated detail. They do not increase elevation accuracy.

Run `node tools/build-wetland-mats.mjs ../taller-del-paramo/output --check` from the game root with the local wetland and grove studies. Omit `--check` to rebuild. The [builder](../../tools/build-wetland-mats.mjs) retains 66,398 open-ground samples from existing wetland potential and proposed additions. It excludes tree candidates, uncertain additions, disputed shores and open water. Only [row spans](js/hydrology/mire-rows.js) enter the game. The player fits them to ground slope and checks land cover, channels, trails and lake water at sample centres. The runtime count includes only samples with mat strength above half. It measures the simulated footprint, including overlap with the earlier wetland field.

The study uses the game wetland sources above, the municipal Catastro 2010 mosaic credited under Regional rock outcrops, ESA WorldCover 2021, Copernicus terrain and field photographs by Travis Pence. Colour, terrain and drainage guided placement. The game invents the fine shapes and uses no new aerial or photo pixels. Mossy mats interrupt the tall grass and encourage broken reed beds on gentle lake banks. Reflective pools are visual effects. The original elevation, stream routing, walking surface, fishing locations and wetland survey field remain unchanged.

### Polylepis grove flights

Full WebGL includes the regional highland groves by default. Fly over the [southern forest](./?watch=groves&site=south), [eastern slopes](./?watch=groves&site=east) or [northern valley](./?watch=groves&site=north). The original study views at [Lagunas Unidas](./?watch=groves&site=unidas), [Barrancos](./?watch=groves&site=barrancos) and [Hunanchi](./?watch=groves&site=hunanchi) use the same regional layer. Add `&groves=off` to compare the previous distribution on the same course. Software and terrain previews retain their previous woodland.

The [builder](../../tools/build-polylepis-groves.mjs) reads the local Taller del Páramo canopy study. Run `node tools/build-polylepis-groves.mjs ../taller-del-paramo/output/groves` from the game root. The study uses colour and texture from the municipal 2010 Catastro survey cited under Regional rock outcrops, with satellite fill excluded. Terrain, mapped ecosystems and the ESA WorldCover 2021 tree fractions above narrow the candidates. Travis Pence’s field photographs inform the visual interpretation. The two trail photos near Lagunas Unidas show trees on both sides of a tree-cover cell boundary. The conifers at Dos Chorreras illustrate the uncertainty of species identification.

The game stores only horizontal runs of supported 10 m cells in [grove-rows.js](js/vegetation/grove-rows.js). Across the full 23.2 × 19.88 km map, the builder keeps 626 connected patches of at least nine cells, totalling 836.79 ha before placement checks. The review tier in Taller stays out of the game. The code models Polylepis as an artistic interpretation of highland canopy. The 2010 and 2021 layers differ in registration and date. Individual species, stems, heights and current forest extent have not been surveyed. Seeded placement thins the edges and checks existing trees, trails, wet ground, rock and steep terrain before adding trees to the usual woodland rendering and interaction system.

### Regional rock outcrops

[Toreadora](./?watch=outcrop&rock=b52f2c27de), [Manga Cocha](./?watch=outcrop&rock=bf97b8dfc8) and [Del Diablo](./?watch=outcrop&rock=effc7f6aec) show three of the initial 27 interpreted traces outside the Togllacocha study. Taller del Páramo’s `lab/outcrops` scan de586a14ab98 used the 1.5 m municipal 2010 Catastro mosaic, Copernicus GLO-30 slope and elevation, ESA WorldCover 2021 and mapped trail proximity. This pass uses no pixels from the separate 40 cm layer.

Of 243 visually reviewed shadows, 115 looked consistent with exposed rock. Of these, 34 met the second-pass priority, geometry and location criteria. The initial 27 in `js/terrain/reviewed-ledges.js` also cleared the game’s placement checks. First-pass widths and rises are modeled in metres, 17 × 9 for stepped exposures, 12 × 6 for narrow scarps and 14 × 7 for fractured slabs. The renderer varies the steps, turns the face downhill and uses the same triangles for contact. A trace may break into several exposed sections. Heights, profiles and breaks are artistic estimates over the existing terrain. The imagery supplies approximate positions only.

A second review added 86 traces including [Potro Muerto](./?watch=outcrop&rock=d5933ccc61) and [Luspa Chica](./?watch=outcrop&rock=39b87ffd38). Of the 88 remaining likely exposures, 38 passed visual and placement checks. A further 48 came from the next 112 ranked candidates. The 113 regional traces total about 11.56 km before gaps. These counts exclude the hand-built ridge at Togllacocha. Taller retains the original and subsequent decisions separately.

The optional fifth field for each new ledge stores shadow continuity sampled from the same 1.5 m mosaic at roughly 3 m intervals. Values run from 0 to 9. Low values let the modeled ledge disappear into the hillside. A shorter trace receives a narrower, lower profile. Shadow contrast supplies no elevation measurement. The terrain loader checks the footprint against the active map, vegetation, wetlands, water, trails and existing rock before adding the shared contact and display geometry.

Fuente: [Portal de Datos Abiertos del Gobierno Autónomo Descentralizado Municipal del cantón Cuenca](https://cuencaendatos.cuenca.gob.ec/dataset/geoportal-catastro1). Ortofoto 2010, [CC BY-NC 2.0](https://creativecommons.org/licenses/by-nc/2.0/). Nuevas celdas obtenidas el 2026-10-09. Fecha de adquisición del mosaico anterior no registrada. Recurso del catálogo 2025-03-20. Actualización de metadatos 2026-01-26. Fecha de actualización del ráster no publicada. Producto derivado mediante recorte, reproyección, remuestreo e interpretación de sombras. El Gobierno Autónomo Descentralizado Municipal del cantón Cuenca no es responsable por la interpretación y aplicación de la información.

### Generated mountain rock

[Maximum](./?watch=mountains&rocks=extreme), [dense](./?watch=mountains&rocks=dense), [light](./?watch=mountains&rocks=light) and [original](./?watch=mountains&rocks=off) open the same western valley. Add `&site=high`, `&site=north`, `&site=diablo` or `&site=luspa` for another view. Full WebGL starts at Maximum on desktop and Dense on devices with a coarse primary pointer. Android TV and Low quality default to Light. Software and preview rendering omit this layer.

These are invented formations. [Mountain rock](js/terrain/mountain-rock.js) uses slope, height above the surrounding hillsides and seeded variation to break up the 40 m game grid derived from Copernicus GLO-30. Larger slabs follow contours and smaller fragments collect downhill. Two broad rows form a worn cap. The nominal rise is limited to 1.24 times the shorter half-axis to prevent narrow spires. Lighting blends across the top shoulders while the lower seams remain distinct. The game checks land cover, trees, wet ground, water and trails, and reserves space for Togllacocha and the reviewed ledges. All densities share the same terrain elevations and reviewed traces. The new layer uses no additional imagery and supplies no geological observations. Walking uses the drawn rock triangles.

### Fractured ridgelines

[Fly toward Togllacocha](./?watch=ridges&site=togllacocha), [the western wall](./?watch=ridges&site=west), [the northern ridges](./?watch=ridges&site=north) or [Del Diablo](./?watch=ridges&site=diablo). The flight starts paused if reduced motion is enabled. Add `&ridges=off` to compare the previous landscape with the same starting pose. Selecting `rocks=off` disables both the generated outcrops and ridge layer.

[Fractured ridges](js/terrain/fractured-ridges.js) adapt Mountain Terrain Studio's Fractured profile with sharpness reduced from 71% to 50%. The four original groups of guide lines were drawn along sections of the game's terrain. The rest follow two-sided crests and breaks in steep slopes across the extended Cajas elevation grid. Direction, local relief and seeded variations shape the irregular crown, notches, stepped cliff faces and scree. Trails, water, wet ground, tree cover, built areas and the reviewed regional traces constrain the uplift.

The player uses the detailed triangles for walking and flight clearance. Beyond 2.1 km the renderer skips intermediate rows while keeping the crest. This layer is modeled scenery in the full WebGL game. It adds no survey measurements or new imagery and leaves the underlying elevation files unchanged.

## Living habitats

The field lens uses the same Toreadora terrain, trail, plant assets, reed roots and wildlife as the walk. The Puya is a staged planting with bloom coordinates from the study below. Other wildflower visits use three representative tips on a generated growth form, with estimated positions when only plant artwork is available. Butterfly colours denote game habitat types. They carry no species identification.

The deer meadow, visiting insects, nectar levels, pollen transfer, prey counts, shelter thresholds and growth rates are game interpretations. They illustrate interactions on a compressed clock. A gold mark records a simulated transfer of pollen between flowers. It makes no prediction of fruit or seed production. The game models replenishment during play and never infers real conditions from elapsed calendar time.

## Close-up encounters

The two Puya spikes in `js/close-up/` are local copies of Taller del Páramo's Estrellascocha wool study, based on the Taller checkout at `c4f563a`. In that checkout, run `node experiments/puya/export.mjs reference mid` and `node experiments/puya/export.mjs variation mid`. Each `out/puya/estrellascocha-wool-v1-{seed}/` contributes its `candidate-mid.glb` and matching `flowers.json` as `puya-{seed}.glb` and `puya-{seed}.json` for seeds 2611 and 7319. Keep each model and its local flower coordinates together. This experiment is independent of the pinned botanical walk assets.

The visit planner, visitor adapter and background come from Taller's `lab/puya-watch/` with local imports and the seeded generator. Cajas uses its own metaltail and selects an angle for each flower. In the 3D close-up a shot must put the bill within 2 mm of the moving lip with a clear ray to the lens. The fallback illustration uses the contact timing without a depth test. The simulated planting beside the trail and the dragonfly in the reed bed are fictional placements.

The interception model and original canvas illustration are shared with Taller's `lab/reed-patrol/flight.mjs` and `plate.mjs`. Their units and timing are for play. Frog chorus reuses six existing clips in [the local sound manifest](data/audio/manifest.json), two per caller. Each answer links to its recorder and licence. The gold bars show relative amplitude measured from the decoded sound. The drawing depicts an imaginary caller and the game makes no identification from live audio.
