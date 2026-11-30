# Scenery, data and artwork

This noncommercial expedition covers roughly 20 × 20 km of the Cajas massif in Ecuador. It uses a 501 × 498 grid with 40 m spacing, 307 mapped lake outlines and a one-kilometre section of a mapped hiking trail. The crop covers part of Cajas National Park. Its boundaries are the edges of the elevation grid.

## Terrain

The elevation comes from Copernicus GLO-30 via OpenTopography, retrieved January 3, 2026. The Cuenca preparation clips the surface model, smooths it with a 3 × 3 mean and reprojects it to roughly 31 m Terrain-RGB. The expedition samples the resulting tiles on its own grid. Its source archive matches the published Cuenca terrain archive at SHA-256 `c5b29b84dfd5d78ef1a9e049aa43e5730a26d40c0398ede3f87bbf81b60745a8`. [OpenTopography dataset](https://doi.org/10.5069/G9028PQB) · [Copernicus GLO-30 licence](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf)

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

Seeded folds add relief to open slopes. Generated crags, fractured boulders and plant models give the ridges and shores detail at walking distance. The player, its field camera and both renderers use the same modeled ground.

## Water and trails

- Lake outlines follow IGM *Lagos y Lagunas* via the ETAPA public map, captured August 23, 2026. The game fits land and water to the full exterior rings and 11 mapped island rings. Both renderers and the walking surface share these edges. Lake levels and names also draw on the 2017 Cajas lake inventory by Mosquera and colleagues. Where a surveyed level was unavailable, the elevation model supplies an estimate. Spellings draw on P. S. Chalco García’s *Diccionario ilustrado sobre las Toponimias del Parque Nacional Cajas* (2015). [Cajas Massif lakes inventory and morphometry, CC0](https://doi.org/10.5061/dryad.sn058)
- The water changes colour with horizontal distance to the nearest mapped bank, including islands. The baked field has 5 m spacing. WebGL also reflects an approximate skyline sampled from the elevation model in 128 directions per lake. The shallows and the low relief on islands are artistic estimates. [Lake data builder](../../tools/build-lake-shores.py)
- Trail alignments use © OpenStreetMap contributors, ODbL 1.0. The downloadable route data contain clipped OSM ways and hiking relations. The nine numbered routes use ETAPA route names and matching OSM alignments. The darker trail treads and colored guides follow the same geometry. [Prepared route data](data/routes.json) · [OpenStreetMap copyright](https://www.openstreetmap.org/copyright) · [ETAPA route catalogue](https://www.etapa.net.ec/gestion-ambiental/parque-nacional-cajas/visitar-el-pnc/rutas/)

## Ground imagery and plants

- The 2010 orthophotography is sourced from the Portal de Datos Abiertos del Gobierno Autónomo Descentralizado Municipal del cantón Cuenca. Both ground textures use the municipal imagery and the Sentinel composite to fill gaps. They are cropped, reprojected, resampled and faded around shorelines. The municipality publishes the imagery under CC BY-NC 2.0. El Gobierno Autónomo Descentralizado Municipal del cantón Cuenca no es responsable por la interpretación y aplicación de la información. [Municipal catalogue](https://cuencaendatos.cuenca.gob.ec/dataset/geoportal-catastro1) · [CC BY-NC 2.0](https://creativecommons.org/licenses/by-nc/2.0/)
- The composite contains modified Copernicus Sentinel data 2025–2026. It combines Sentinel-2 observations from January 2025 through June 2026. [Copernicus terms](https://dataspace.copernicus.eu/terms-and-conditions)
- © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. The public player uses the 2021 v200 land-cover map by Zanaga et al. under CC BY 4.0. For each terrain cell, the build samples a 4 × 4 grid from tile `S03W081` and records its dominant class and the fraction classified as tree cover. These values guide the distribution of illustrated vegetation. [WorldCover 2021 v200](https://doi.org/10.5281/zenodo.7254221) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Grid builder](../../tools/build-land-cover.py)

The meshes, textures and plant illustrations draw on highland field photographs and on the branching and rosette models in Prusinkiewicz and Lindenmayer’s *The Algorithmic Beauty of Plants*. The placement of individual plants and stones is artistic.

The Geo Workbench photographs *White-streaked rocks at Laguna Toreadora* and *Rocky path under a red-barked woodland arch* informed the pale seams, exposed slabs and sheltered woodland along the hike. *Blue waters of Lagunas Unidas below the trail* and *Lagunas Unidas from a grassy shore* guided the open tussock slopes, bronze-tipped rosettes and the view across the water. The game draws these features procedurally.

## Night sky and Andean traditions

The star panorama places 7,008 entries through visual magnitude 6.3 from Hoffleit and Warren’s *Bright Star Catalogue*, fifth revised edition. The observer’s coordinates and mainland Ecuador time determine the sky orientation. [Yale Bright Star Catalogue](https://vizier.cfa.harvard.edu/ftp/cats/V/50/ReadMe) · [USNO sidereal time](https://aa.usno.navy.mil/faq/GAST)

Mayu, Yacana and Yutu draw on Inka and Quechua accounts from Peru. The Pleiades entry draws on observations from Peru and Bolivia. The Southern Cross entry draws on Claudia Cartuche Flores’s work on floral offerings in Saraguro, Ecuador. Each in-game figure names its regional source. The stellar mist and cultural outlines are illustrations. [Smithsonian](https://americanindian.si.edu/inkaroad/ancestors/creationstories/milky-way.html) · [Gullberg and colleagues](https://adsabs.harvard.edu/pdf/2020JAHH...23..390G) · [Orlove, Chiang and Cane](https://ocp.ldeo.columbia.edu/res/div/ocp/pub/cane/OrloveEtAl2000.pdf) · [Cartuche Flores](https://ojs.ehu.eus/index.php/ausart/article/download/11997/11694)

The vendored Three.js runtime is distributed under its [MIT licence](vendor/THREE-LICENSE.txt). The data and artwork retain their respective terms.
