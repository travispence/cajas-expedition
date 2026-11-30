"""Prepare the expedition's vegetation grid from the public ESA WorldCover COG."""
import argparse
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.windows import from_bounds

DATA = Path(__file__).resolve().parents[1] / "experiments/flight/data"
TILE = "ESA_WorldCover_10m_2021_v200_S03W081_Map.tif"
SOURCE = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/" + TILE
# Display classes follow WorldCover. Slot 2 is unused because this source
# makes no distinction between planted and naturally occurring trees.
CLASSES = {10: 1, 20: 4, 30: 3, 40: 6, 50: 8, 60: 7, 80: 9, 90: 5}


def build(source):
    manifest_path = DATA / "scenery.json"
    manifest = json.loads(manifest_path.read_text())
    nx, ny = manifest["grid"]
    west, south, east, north = manifest["bounds"]
    dx, dy = (east-west)/(nx-1), (north-south)/(ny-1)
    extent = (west-dx/2, south-dy/2, east+dx/2, north+dy/2)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_TIMEOUT="30"):
        with rasterio.open(source) as dataset:
            if dataset.crs.to_epsg() != 4326:
                raise ValueError("Expected the WorldCover geographic grid")
            window = from_bounds(*extent, dataset.transform)
            samples = dataset.read(1, window=window, out_shape=(ny*4, nx*4), resampling=Resampling.nearest)
    unknown = set(np.unique(samples).tolist()) - CLASSES.keys() - {0}
    if unknown:
        raise ValueError(f"Unexpected classes inside this Cajas crop: {unknown}")
    lookup = np.zeros(256, dtype=np.uint8)
    for code, slot in CLASSES.items():
        lookup[code] = slot
    blocks = np.flipud(lookup[samples]).reshape(ny, 4, nx, 4)
    counts = np.stack([(blocks == slot).sum(axis=(1, 3)) for slot in range(10)])
    dominant = np.argmax(counts, axis=0).astype(np.uint8)
    canopy = np.rint(255 * counts[1] / 16).astype(np.uint8)
    if np.mean(dominant != 0) < .98:
        raise ValueError("Land cover is incomplete inside the expedition extent")
    (DATA / "land-cover.bin").write_bytes(dominant.tobytes() + canopy.tobytes())
    values, totals = np.unique(dominant, return_counts=True)
    manifest["cover"] = {
        "source": "ESA WorldCover 2021 v200",
        "tile": TILE,
        "dominantCellsByClass": dict(zip(values.astype(str).tolist(), totals.tolist())),
        "classifiedPercent": round(100 * np.mean(dominant > 0), 2),
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"{nx} × {ny} cells. {manifest['cover']['classifiedPercent']}% classified.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", default=SOURCE, help="WorldCover tile URL or local GeoTIFF")
    build(parser.parse_args().source)
