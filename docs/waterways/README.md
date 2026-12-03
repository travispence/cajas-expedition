# Where the Cajas watercourses fit the terrain

[Open the atlas](index.html) · [Study data](atlas.json) · [OSM source and acquisition receipts](osm-waterways.json)

The December 3, 2026 survey covers the explorer's **20 × 19.88 km** terrain. It includes approximately **219.1 km² of the 285.0 km² national park** by intersection with ETAPA's park outline in the game's local metre grid. The atlas includes waterways outside the park that fall inside the playable rectangle. It describes mapped coverage. Small unmapped streams and the remainder of the park need separate evidence.

## What the networks show

| Within the playable rectangle | OSM | Explorer |
| --- | ---: | ---: |
| Source inventory | 158 OSM ways | 60 ETAPA/IGM reaches and 313 Cuenca municipal reaches |
| Reach profiles | 223 after splitting at shared nodes and clipping | 373 on their fitted courses |
| Profiled length | 232.9 km | 262.3 km |
| Profiled length inside the park | 124.8 km | 123.7 km |

The similar in-park totals conceal substantial differences in coverage and alignment. Across the full rectangle, **124.8 km (53.6%)** of OSM lies within one 40 m grid cell of an original government line. Against the fitted explorer network that falls to **109.5 km (47.0%)**. Distances use equal-length interval midpoints at up to 20 m spacing. High proximity can include parallel channels. The government inventory in the game includes only municipal reaches selected for trail intersections, with primary-line overlaps removed.

**162 of 223 OSM reaches** have at least one direct downstream reach sharing the same OSM node. Of the other ends, 19 meet the terrain boundary, 13 contact a mapped lake polygon, 23 lie within 40 m of a lake, and six are open. A lake can have several nearby heads and tails. The atlas links these for inspection. It leaves flow through a lake unresolved. OSM direction follows way order. Eight reaches end higher than they start on the raw DEM.

The explorer has **83 directly unresolved outlets**. At **37** of these, an OSM line lies within 40 m, agrees within 60° of the final 30 m of game-channel bearing, and continues at least 80 m with at least 0.5 m net DEM descent. The screen follows up to 160 m and stops at forks. These counts refer to explorer reach ends. Several can point to the same OSM continuation. The screen does not verify continuity across the intervening gap, ownership of a channel, or flow direction in the field.

## Four decisions supported by the profiles

| Decision to investigate | Evidence |
| --- | --- |
| Preserve the western approach to Toreadora | The OSM reach drops 59.0 m over 543.8 m. Its largest DEM reversal is 0.18 m. Taller's D8 trace comes within 40 m at 50 of 55 stations. Both government and fitted explorer lines are near the whole OSM reach at the sampled midpoints. [Inspect](index.html#o515704116-1) |
| Examine the bed at Quebrada Osohuaycu | Over the first 79.1 m of this OSM reach, the raw DEM rises 5.8 m and the contour estimate drops 5.1 m between the same two stations. Original government lines are within one cell for 100% of the reach, fitted lines for 60.5%. This supports a local contour-based terrain experiment with the confluence held fixed. It does not establish a 5.8 m excavation depth. [Inspect](index.html#o390489753-9) |
| Compare a small lateral shift on Río Mazán | On a 642 m reach, moving stations up to 20 m reduces the largest raw DEM rise from 2.44 m to 0.75 m at 2 m validation spacing. The contour estimate also descends through the original DEM barrier. Both a restrained alignment change and a terrain correction merit comparison with imagery or field evidence. [Inspect](index.html#o390489732-5) |
| Investigate missing connections before altering elevations | Municipal channel g322 ends 0.4 m from an OSM course that continues 160 m and loses 15.4 m. The reviewer can follow its two connected OSM reaches and inspect the direction through the junction. [Inspect](index.html#g322) |

The northwest Toreadora control still agrees with raw D8 at only **6 of 33** stations. The full-grid comparison reproduces both of Taller's published station counts. Across all 223 OSM reaches the first-land-cell D8 trace ends at a lake in 89 cases, a pit in 61, the terrain edge in 39 and a flat in 32. Two reaches cross only lake cells. Those terminal counts describe simulated traces; OSM links describe a separate network.

## How to read the measurements

- Map dimensions and registration use the explorer's metadata. JSON line coordinates are local metres, east-positive X and south-positive Z, relative to terrain centre. WGS 84 longitude equals west + (X + width/2) / longitudeScale. Latitude equals south + (depth/2 − Z) / latitudeScale. Source OSM coordinates are longitude, latitude.
- Each profile row is [along-distance m, terrain DEM elevation m, playable ground elevation m, contour estimate m or null]. It includes both ends, with station spacing at most 10 m. The largest rise measures the gain above any earlier low on the same oriented reach. It is a diagnostic of a terrain conflict, not a measured waterfall or an automatic cut prescription.
- The 40 m DEM is bilinearly interpolated following Taller. Playable heights sample the actual Cajas world with field sites enabled, including bank carving, fitted shores and illustrative terrain. Both are sampled on the displayed alignment. The archived 5 m contour-based surface is sparse and preferentially covers previously identified problem areas. Station spacing and printed decimals do not increase source accuracy.
- D8 uses Taller's original routing and comparison modules on the full 40 m grid. The D8 line starts in the first crossed land cell, takes strictly downhill steps and stops at lakes, pits, flats or an edge. Station agreement measures distance along the mapped reach to that entire trace. No depression filling or lake-outlet conditioning is assumed.
- Lateral trials were screened on the raw DEM for overall-descending OSM reaches with at least five stations and a sampled rise of at least 1 m. A dynamic program searches offsets of ±40 m in 10 m steps, penalizing vertical ascent, lateral changes and distance from the mapped alignment. It pins both ends, pins 40 m near a lake endpoint, retains the DEM lake-mask class and rejects new crossings with other OSM reaches. Every accepted trial reduces the largest rise by at least 0.5 m and reduces total ascent compared with the original at up to 2 m spacing. **31 reaches** passed. Intersecting trails, banks, lake polygons, survey accuracy and hydraulic behavior still require review. These are simulated alternatives.
- Source proximity is measured in both directions and separately against original and fitted geometry. The links list the length assigned to each nearest opposite-source reach inside the 40 m screen. These are spatial associations. Only shared OSM nodes or the explorer's stored receiver IDs supply directed links. Explorer lake, wetland and unresolved classifications are inherited from its drainage release. Its earlier 2 m game audit and these 10 m profiles use different station spacing.
- Geometry for display is simplified by up to 1.5 m. The analysis uses the full clipped input. Profiles and trial lines are stored in the JSON. The atlas profiles describe the original fitted release. The Osohuaycu walking comparison below samples the optional terrain patch separately.

## Screen the playable network for cascades and meadows

[Map of cascade candidates](index.html?style=cascade) · [Map of meadow candidates](index.html?style=meadow) · [Soldados tributary profile](index.html#g288)

The screen divides the 373 fitted explorer reaches into sections close to 60 m long. A cascade candidate needs an 8.5–34% net descent in both the raw DEM and playable bed, and at least 4% descent in each half on both surfaces. A meadow candidate needs at most 2.4% grade on both surfaces and grassland or herbaceous wetland at two-thirds of the sampled stations. The screen sends sections under 40 m, mapped cover samples in open water or built areas, grades below −0.3%, and local rises above 0.65 m to review. Other sections retain an ordinary running channel. These thresholds are scenery choices. The DEM and fitted bed share source elevations. A 40 m terrain cell cannot locate an individual lip.

The profile cursor shows station ranges and classifications. A contour conflict appears when continuous contour estimates span at least 30 m of a window and rise over 2.5 m, or drop over 3 m in a meadow candidate. Missing contours leave that check open. Purple and teal overlays include flagged candidates. Counts refer to inventory reaches in the **playable rectangle**, including coincident lines. The atlas shows how much of each reach falls inside the park.

### Walk the Río Soldados tributary

[Headwater](../../experiments/flight/index.html?watch=soldados-headwater&walkView=first) · [Rock steps](../../experiments/flight/index.html?watch=soldados-cascades&walkView=first) · [Junction](../../experiments/flight/index.html?watch=soldados-junction&walkView=first)

The course follows 457 m of municipal channel g288, then the last 276 m of Río Soldados (g48) to the edge of the playable map. Its stored receiver and the matching confluence vertices (1 cm apart) establish the connection. Both mapped reaches fall within the park. In the experiment, the first 57 m gets a meadow treatment. This is the least certain part: the playable bed drops about 0.6 m, while available contours rise 4.8 m. From 171–228 m the DEM and fitted ground disagree on downhill direction, so the generator preserves the existing bed. The cascade candidates extend from about 285 to 512 m along the combined course. The generator feathers each modeled bed into its surroundings and leaves the confluence itself on its existing terrain. The final 221 m uses the running-channel treatment. The existing player boundary intersects the course near 670 m, leaving about 62 m of river visible beyond the walking area.

Run `python3 docs/waterways/classify-streams.py` from the checkout to reproduce the [station classifications](./stream-candidates.json) and the compact courses used by the game. Each row records start and end in metres, treatment, DEM and playable grades in percent, and optionally the conflicting contour change in metres. Each walk loads its own extended treatment.

### Walk a connected stream inside Cajas National Park

[Start at the tributary cascades](../../experiments/flight/index.html?watch=coles-surcu-cascades&walkView=first) · [Lower cascades](../../experiments/flight/index.html?watch=coles-surcu-transition&walkView=first) · [Meadow](../../experiments/flight/index.html?watch=coles-surcu-meadow&walkView=first) · [Tributary profile](index.html#g62) · [Coles Surcu profile](index.html#g19)

A 120 m municipal tributary (g62) joins Quebrada Coles Surcu (g19) at its 943.44 m station. Both fitted lines share the junction vertex. The walking course follows the receiver for another 867 m. The ETAPA boundary contains the complete 987 m course and a 20 m buffer on either side. The centerline is about 1.58 km from the nearest edge of the original park polygon. The acquisition records and projection are the same as in the atlas.

| Distance downstream from the start | Treatment | Terrain evidence |
| --- | --- | --- |
| 0–60 m | Tributary rock steps | DEM and playable grades are 9.0% and 22.2%. |
| 263–323 m | Second cascade on Quebrada Coles Surcu | Both profiles descend, at 12.7% and 25.9%. |
| 323–927 m | Existing running channel | The lower profile eases unevenly. Two windows here carry contour conflicts. A third lies upstream of the second cascade. |
| 927–987 m | Meadow bend | The DEM drops at 1.56% and the playable ground at 0.07%, with grassland or wetland cover in the profile screen. |

The generator fits illustrative ledges and the meadow bar to the mapped route. Contour-flagged windows keep their existing bed. The atlas and walking view distinguish profile evidence from modeled scenery.

### Walk Río Cajas downstream

[Upper cascades](../../experiments/flight/index.html?watch=rio-cajas-cascades&walkView=first) · [Last rock steps](../../experiments/flight/index.html?watch=rio-cajas-transition&walkView=first) · [Meadow bend](../../experiments/flight/index.html?watch=rio-cajas-meadow&walkView=first) · [Reach profile](index.html#g16)

The course follows the first 603 m of g16 through its first meadow band. All three starts face downstream from the same side. Keep the river on your right. The existing playable terrain supplies the overall descent. The generator adds rock steps in the 0–181 m and 241–362 m cascade bands and preserves the underlying bed in the intervening review band. Between 362 and 543 m the channel becomes a run. The fitted grades across its three windows fall from 9.21% to 3.67% to 2.20%. In the 543–603 m meadow window, the DEM and fitted grades are 2.40% and 2.23%. Individual ledges and gravel deposits are illustrative.

## Walk the two pilots

For a local review, run `npm start` and open `/docs/waterways/` on the player’s address. The field guide includes both walks under **Stream walks**. The atlas also links to the corresponding game view from each pilot reach.

- **Toreadora west (g235).** The 491.8 m course falls 67.0 m. Local slope controls broken riffles and quiet pockets, and the rock margins reuse the game’s stone models and trail clearance. The course and terrain profile are the same in both views. [Trail crossing](../../experiments/flight/index.html?watch=toreadora-stream) · [Lake approach](../../experiments/flight/index.html?watch=toreadora-mouth) · [Original crossing](../../experiments/flight/index.html?watch=toreadora-stream&stream=original)
- **Quebrada Osohuaycu.** Both walks start on the same bank. The optional reconstruction brings the western and northern arms to the node shared by OSM ways 390489753 and 1174868858. It rejoins the fitted game channel about 330 m below the fork. It reuses local reaches g241 and g242 for the western arm, connects them to g21, and retains the external receiving channels. [Reconstructed confluence](../../experiments/flight/index.html?watch=osohuaycu) · [Original bed](../../experiments/flight/index.html?watch=osohuaycu&bed=original)

| Course sampled every 0.5 m or closer | Length | Largest rise on original ground | Largest rise with patch |
| --- | ---: | ---: | ---: |
| Western arm of the pilot | 87 m | 3.94 m | 0.00 m |
| Northern arm of the pilot | 41 m | 0.08 m | 0.00 m |
| Pilot below the junction | 330 m | 9.73 m | 0.00 m |
| Full outgoing OSM reach | 742 m | 9.73 m | 4.08 m |
| Game main stem g21, original and spliced alignments | 2.06 / 2.09 km | 0.50 m | 0.50 m |

The reconstruction fits relative contour shape between playable anchors. Its design weights are 70% sampled game height and 30% endpoint-adjusted contour height before smoothing and enforcing descent. The largest sampled centreline corrections lower the surface 12.39 m and raise it 6.95 m. The surrounding banks blend back into the fitted terrain over a 16 m radius. Nearby g243 starts about 2.4 m lower and retains a maximum rise of 0.27 m. The remaining 4.08 m rise on the full OSM course peaks near station 489 m, downstream of the tie-in. The size of the local changes warrants checking the source alignment and the valley cross-sections against independent evidence before making this the regular game bed.

Run `node docs/waterways/check-pilots.mjs` to compare both versions, verify the receiver links and check water and walking-surface contact against the drawn triangles. To regenerate the pilot stations from the archived inputs, run `python3 docs/waterways/build-osohuaycu.py` with NumPy, SciPy and Shapely installed.

## Osohuaycu downstream of the pilot

Eight transverse sections span stations 410–555 m on OSM reach `o390489753-9`. The two ends are fixed. The pilot rejoins the game’s main stem at about station 330 m. At station 489 m the fitted main stem g21 is 57.9 m from the OSM line. Along g21 between the projections of the two fixed ends, the stream falls 13.71 m in 161.78 m with a maximum local rise of 0.43 m.

| Alternative between the fixed OSM endpoints | Length | Largest local uphill rise |
| --- | ---: | ---: |
| Mapped line on playable terrain | 145.0 m | 4.09 m |
| Shift across sections by up to 10 m | 155.3 m | 3.16 m |
| Allow up to 40 m across sections (21 m used) | 162.4 m | 2.30 m |
| Search in any direction within an 80 m buffer (45.1 m used) | 179.7 m | 1.81 m |
| Keep OSM geometry and fit a descending bed on paper | 145.0 m | 0.00 m |

The 120 m-wide sections were sampled every 2 m. At station 489 m the game surface 60 m to downstream right lies 9.04 m below the mapped centre, at the edge of the measured section. At the earlier stations 430–470 m the sampled lows are on the left. A lateral low at the crest therefore gives little evidence for a continuous stream. The narrow searches minimize sampled ascent with displacement penalties. The wide search uses eight directions on a 1 m grid. All routes were re-sampled on the game surface at up to 0.25 m intervals, retained both ends and cleared mapped trails, lakes and other OSM ways. These searches depend on their endpoints, terrain and resolution.

The original DEM triangles fall 11.44 m through the window with a maximum reversal of 0.11 m. On the playable surface the fall is only 4.68 m and the reversal is 4.09 m. Disabling the drainage layers reproduces the pilot heights along this window to the sampler’s 0.01 m precision. None of its source triangles has a shoreline replacement. This isolates the large hump to the procedural hill relief. The archived contour samples show a roughly level section around the crest and a separate downstream dip. They offer little evidence for an exact replacement bed elevation.

A vertical fit on the mapped line with a minimum 1% grade and both ends pinned needs up to 3.33 m of lowering and 1.43 m of raising. A cut-only fit needs up to 4.76 m of lowering. Even the balanced fit would leave a separate 3.46 m rise near station 708 m on the full 742 m OSM reach. These are proposed centreline heights. Gameplay uses the existing confluence pilot and fitted downstream stream. For a future OSM-aligned channel, constrain illustrative hill relief along a connected course including its downstream receiver before refining the banks or cascade effects.

[Cross-sections, routes and profiles](osohuaycu-489.png) · [Measurements and candidate geometries](osohuaycu-489.json) · [OSM way 390489753](https://www.openstreetmap.org/way/390489753)

Run `python3 docs/waterways/station-489.py` to reproduce the figure and data using the archived inputs, the game sampler, NumPy, SciPy, Shapely and Matplotlib.

## Sources and replay

OSM source geometry, way IDs, versions, tags and original node order are retained separately with the 16 official map API URLs and raw-response checksums. © OpenStreetMap contributors, ODbL 1.0. The ETAPA park boundary and the game's Copernicus-derived terrain, hydrography and contour extracts retain their respective provenance. Input hashes are stored in the atlas. [OSM attribution](https://www.openstreetmap.org/copyright) · [Cajas data sources](../../experiments/flight/DATA-SOURCES.md) · [Taller drainage study](https://github.com/travispence/taller-del-paramo/blob/be16661/lab/drainage/study.md)

From the Cajas checkout, with Taller in a sibling checkout, Node and a Python installation with NumPy, Shapely 2 and Pillow:

```sh
python3 docs/waterways/build.py /path/to/etapa_cajas_boundary.geojson
npm start
```

The included snapshot reproduces this analysis. Run `python3 docs/waterways/fetch-osm.py` only to collect a new snapshot. That creates a new comparison vintage.
