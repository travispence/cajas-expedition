"""Bake the native GLO-30 ridge and selected Cuenca orthophoto lineaments.

Usage: python3 tools/build-togllacocha-ridge.py glo.tif aerial.tif municipal-40cm.tif [ridge.webp]
See experiments/flight/DATA-SOURCES.md for source locations and limitations.
"""
from hashlib import sha256
import json
import os
from pathlib import Path
import sys
import subprocess
import tempfile

import numpy as np
import rasterio
from pyproj import Transformer
from scipy.ndimage import map_coordinates

FLIGHT = Path(__file__).resolve().parents[1] / "experiments/flight"
meta = json.loads((FLIGHT / "data/terrain.json").read_text())
west, south = meta["bounds"][:2]
mx, my = meta["metresPerDegree"]
x0, z0 = [(meta[k] - 1) * meta["cell"] / 2 for k in ("nx", "ny")]

# Manual picks on the 1.5 m north-up chip starting at pixel (18,773).
# Broken escarpments, not every dark patch. The first two numbers are
# illustrative width and relief in metres. The rest are image x,y pairs.
BANDS = [
    [16, 8, 462,313, 478,306, 504,305, 527,293, 549,288, 576,276],
    [14, 7, 583,231, 596,225, 609,226, 628,217],
    [21, 12, 674,313, 698,303, 715,293, 731,297, 751,301],
    [16, 8, 702,277, 724,264, 738,262, 754,259],
    [19, 11, 754,279, 770,263, 784,254, 799,243],
    [13, 7, 824,280, 841,261, 860,253, 882,248],
    [21, 12, 389,543, 419,528, 440,523, 475,531, 497,529, 518,535],
    [23, 14, 409,658, 417,644, 443,633, 458,626, 476,606, 497,601, 521,586],
    [14, 7, 396,694, 411,705, 437,705, 462,700, 481,688],
]


# More detailed picks along the central face, from a 980 px overview
# of the full 2048 px municipal 0.4 m chip. Use pixel centres.
FINE = [
    [12, 7, 420,408, 437,395, 453,392, 467,397, 486,395, 516,415],
    [10, 6, 442,382, 456,374, 476,382],
    [14, 9, 526,421, 549,402, 571,383, 583,379, 604,365, 625,363],
    [13, 8, 353,461, 383,449, 409,456, 428,471],
    [10, 5, 205,556, 234,555, 264,555, 284,564],
    [16, 9, 288,632, 322,623, 333,609, 349,610, 367,617],
    [11, 6, 166,716, 196,698, 212,690, 261,679, 278,684],
    [13, 8, 248,686, 276,672, 299,675, 318,668, 346,665],
    [21, 13, 259,740, 299,716, 351,696, 357,681, 375,672, 400,668, 428,664, 467,672, 488,678],
    [11, 7, 327,744, 356,727, 379,721, 396,707],
    [9, 5, 388,686, 413,677, 440,678, 469,679],
]


def export_map(photo_path, destination):
    # Align the municipal 1.5 m tile to the player's equirectangular frame.
    # Keep the 40 cm imagery out of both sites.
    bounds = [west+(x0-240)/mx, south+(z0-510)/my,
              west+(x0+1200)/mx, south+(z0+450)/my]
    with tempfile.TemporaryDirectory() as folder:
        tile = Path(folder) / 'map.tif'
        subprocess.run(['gdalwarp', '-t_srs', 'EPSG:4326', '-te', *map(str, bounds),
                        '-ts', '960', '640', '-r', 'bilinear', photo_path, tile], check=True)
        subprocess.run(['gdal_translate', '-of', 'WEBP', '-co', 'QUALITY=92',
                        tile, destination], check=True, env={**os.environ, 'GDAL_PAM_ENABLED': 'NO'})


def bake(dem_path, photo_path, fine_path, map_path=None):
    for path, expected in [(fine_path, '137e793d01519901a0afaaa621a0161a31182c3c3ed1db8cad716c1f443330ff'),
                           (dem_path, 'df26d4b46117ef2830fed7451cfbd7c0bc8e59b6337c5d0ee40ddd025b10a596'),
                           (photo_path, '4879b945916beeca45889abbf29ecb1f28b1be309e389900c336003dd9b155c5')]:
        if sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f"Review the source registration before using {path}")
    # Native game half-cells. These interpolated values add no survey precision.
    z, x = np.mgrid[-360:441:20, 280:1121:20]
    with rasterio.open(dem_path) as dem:
        assert dem.crs.to_epsg() == 4326
        c, r = ~dem.transform * (west+(x+x0)/mx, south+(z0-z)/my)
        heights = map_coordinates(dem.read(1), [r-.5, c-.5], order=1)
        assert np.all((heights > 3800) & (heights < 4400))
    lines = []
    project = Transformer.from_crs(32717, 4326, always_xy=True)
    for path, picks, scale, left, top in [(photo_path, BANDS, 1, 18, 773),
                                          (fine_path, FINE, 2048/980, 0, 0)]:
        with rasterio.open(path) as photo:
            assert photo.crs.to_epsg() == 32717
            for width, lift, *pixels in picks:
                line = []
                for u, v in zip(pixels[::2], pixels[1::2]):
                    xy = photo.transform * (left+(u+.5)*scale, top+(v+.5)*scale)
                    lon, lat = project.transform(*xy)
                    line.extend([round((lon-west)*mx-x0), round(z0-(lat-south)*my)])
                lines.append([width, lift, line])
    result = dict(x=int(x.min()), z=int(z.min()), step=20, cols=x.shape[1],
                  metres=np.rint(heights).astype(int).ravel().tolist(), bands=lines)
    dest = FLIGHT / "js/terrain/togllacocha-relief.js"
    dest.write_text("// Built by tools/build-togllacocha-ridge.py. Copernicus GLO-30 and Cuenca 2010 aerial interpretation. See DATA-SOURCES.md.\n"
                    "export const ridge = "+json.dumps(result, separators=(',', ':'))+";\n")
    if map_path:
        export_map(photo_path, map_path)
    print(heights.shape, heights.min(), heights.max(), len(lines), "traces")


if __name__ == '__main__':
    bake(*map(Path, sys.argv[1:]))
