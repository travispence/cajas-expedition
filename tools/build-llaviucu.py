"""Build the G12 excerpt from the Copernicus GeoTIFF, ETAPA source folder and Workbench tile folder."""
import io
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

from PIL import Image

dem, hydro, tiles = map(Path, sys.argv[1:])
out = Path(__file__).resolve().parents[1] / "experiments/flight/llaviucu"
# G12, WGS84 / UTM 17S (705571 E, 9685621 N). Local x east, z south.
lon, lat = -79.1506461, -2.8427730
east, north = 111184, 110577
radius, cell = 1800, 25
count = 2 * radius // cell + 1
def geo(x, z):
    return lon + x/east, lat - z/north

def local(p):
    return [round((p[0]-lon)*east, 1), round((lat-p[1])*north, 1)]

def feature(file, fid):
    features = json.loads((hydro/file).read_text())["features"]
    return next(f["geometry"]["coordinates"] for f in features if f["id"] == fid)

west, top = geo(-radius-cell/2, -radius-cell/2)
right, south = geo(radius+cell/2, radius+cell/2)
with tempfile.TemporaryDirectory() as tmp:
    target = Path(tmp)/"heights.xyz"
    subprocess.run(["gdalwarp", "-q", "-r", "bilinear", "-te", str(west), str(south), str(right), str(top),
                    "-ts", str(count), str(count), str(dem), str(target.with_suffix(".tif"))], check=True)
    subprocess.run(["gdal_translate", "-q", "-of", "XYZ", str(target.with_suffix(".tif")), str(target)], check=True)
    heights = [round(float(row.split()[2])*10) for row in target.read_text().splitlines()]

def pixel(x, y, zoom):
    width = (2**zoom)*256
    return (x+180)/360*width, (1-math.asinh(math.tan(math.radians(y)))/math.pi)/2*width

def texture(archive, zoom):
    a,b = pixel(*geo(-radius,-radius), zoom)
    c,d = pixel(*geo(radius,radius), zoom)
    tx,ty = int(a)//256,int(b)//256
    image = Image.new("RGBA", ((int(c)//256-tx+1)*256,(int(d)//256-ty+1)*256))
    for y in range(ty,int(d)//256+1):
        for x in range(tx,int(c)//256+1):
            tile = subprocess.run(["pmtiles","tile",str(tiles/archive),str(zoom),str(x),str(y)], capture_output=True)
            if tile.stdout and tile.returncode == 0:
                image.paste(Image.open(io.BytesIO(tile.stdout)).convert("RGBA").resize((256,256), Image.Resampling.LANCZOS),((x-tx)*256,(y-ty)*256))
    return image.resize((1536,1536),Image.Resampling.BICUBIC,box=(a-tx*256,b-ty*256,c-tx*256,d-ty*256))

base = texture("cajas-sentinel-2-2025q1-2026q2.pmtiles",14)
base.alpha_composite(texture("cuenca-orthophoto-2010-regional.pmtiles",16))
base.convert("RGB").save(out/"valley.webp", quality=87)
river = [local(p) for p in feature("etapa_igm_rivers.geojson",7047)]
river = [p for p in river if abs(p[0]) < radius and abs(p[1]) < radius]
lake = [local(p) for p in feature("etapa_igm_lakes.geojson",4690)[0]]
# Centreline traced on the regional ortho. Pixel coordinates refer to a
# documented 510 x 225 source window at (430,658), enlarged to 800 px wide.
trace = [(301,214),(322,216),(343,219),(360,223),(376,230),(386,239),
         (398,239),(406,236),(409,229),(410,214),(413,206),(422,202),
         (429,202),(435,206),(435,211),(432,221),(432,230),(435,234),
         (441,234),(444,232),(442,223),(446,217),(453,215),(464,214),
         (471,216),(473,220),(470,226),(469,234),(472,239),(487,240),
         (498,241),(507,245),(514,243),(520,236),(520,228),(525,223),
         (536,221),(550,214),(561,211),(570,201),(576,192),(580,179),
         (585,174),(591,174),(602,178),(612,183),(618,183),(625,175),
         (631,174),(636,181),(639,189),(645,194),(653,195),(661,193)]
bend = [[round((430+x*510/800-768)*3600/1536,2),
         round((658+y*510/800-768)*3600/1536,2)] for x,y in trace]
(out/"terrain.json").write_text(json.dumps(dict(origin=[lon,lat],radius=radius,cell=cell,count=count,
    elevationDm=heights,river=river,lake=lake,bend=bend),separators=(",",":"))+"\n")
