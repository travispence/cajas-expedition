# Rebuilding the Cajas satellite studies

In [Free Explore](../../experiments/flight/?explore&scene=sunset), open **Weather → Satellite skies** to choose any of the five archived studies or load a local `recent.bin` using the browser’s file picker. **Satellite map** samples the nearest source scan. The player reads the selected file locally and keeps it out of the game package and saved position.

Run from the Cajas Expedition root. The five archived replays are included in the game. Generation is an optional authoring step and needs network access for the first import. The runtime reads one study at a time. See [the date and product table](../../experiments/flight/DATA-SOURCES.md#satellite-skies).

```sh
python3 -m venv /tmp/cajas-abi-tools
/tmp/cajas-abi-tools/bin/python -m pip install h5py numpy pyproj requests scipy
/tmp/cajas-abi-tools/bin/python tools/atmosphere/build.py /tmp/cajas-abi-cache --output /tmp/cajas-abi-check
node --test experiments/flight/tests/satellite-weather.test.mjs experiments/flight/tests/weather.test.mjs
```

Omit `--output` to replace the five generated game replays. The cache holds archive listings, byte ranges and extracted numerical arrays. Use a fresh cache after changing the projection, crop, quality filters or input products. No S3 credentials are required. The five middle scan **start** times are in `REPLAYS`, encoded as UTC year, day of year, hour and minute. The game displays the midpoint of each full-disk scan, five minutes later to the nearest minute.

## Optional recent observation

```sh
/tmp/cajas-abi-tools/bin/python tools/atmosphere/build.py /tmp/cajas-abi-cache --recent
```

This writes a three-scan snapshot to the adjacent Taller del Páramo checkout’s ignored `output/atmosphere/recent.bin`. Use **Local scan** in the [local observatory](http://127.0.0.1:8788/lab/atmosphere/?scene=recent) to inspect it. No scheduler or player-side download is involved. The importer allows time for NOAA processing and tries successively older sets if products are missing. A failed import leaves the previous file intact. Night scans beginning before 11:00 UTC skip C02. The selected observation time is displayed in the viewer.

To inspect a candidate scan without writing a replay, run the following command.

```sh
/tmp/cajas-abi-tools/bin/python tools/atmosphere/goes.py /tmp/cajas-abi-cache 20252441330 --fields mask height visible infrared depth
```

## File layout

Each little-endian 32-bit header length is followed by that many UTF-8 JSON bytes. The header carries the format, scene, grid, UTC timestamps, original NOAA object keys, valid fractions, central statistics and interval shifts. Then come three north-to-south frames of 200 × 200 cells in row-major order. The grid centre is at (2880, −2260) in the game’s east/south metre frame.

Each pixel stores five unsigned bytes. Value 255 means unavailable. The other values decode in order as the ACM category (0–3), cloud top in metres (80 × value), visible reflectance factor (1.6 × (value / 254)²), infrared brightness temperature in kelvin (150 + 0.8 × value) and cloud optical depth (exp(value / 49) − 1). The game’s decoder keeps these samples separate from the smoothed rendering texture.

The two displacements are cross-correlation estimates over the central 70 km of the image, in local metres. Weak peaks and maxima at the edge of the ±12 km search window yield zero displacement. The shader blends the adjacent observations along this estimated motion. Fine motion and cloud interiors are procedural. The pressure profile and local wind are not retrieved.
