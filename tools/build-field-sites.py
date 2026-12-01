"""Prepare local Cajas field data. Requires numpy, rasterio and shapely 2."""
import argparse
import json
import shutil
import subprocess
from pathlib import Path

from rasterio.features import rasterize
from rasterio.transform import Affine
from shapely import STRtree, get_parts, force_2d
from shapely.affinity import affine_transform
from shapely.geometry import LineString, box, shape
from shapely.geometry import MultiLineString

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('workbench', type=Path)
parser.add_argument('senderos_assets', type=Path)
parser.add_argument('references', type=Path)
args = parser.parse_args()
data = Path(__file__).resolve().parents[1] / 'experiments/flight/data'
dest = data / 'field'
dest.mkdir(exist_ok=True)
meta = json.loads((data / 'terrain.json').read_text())
nx, ny, cell = (meta[k] for k in ('nx', 'ny', 'cell'))
west, south = meta['bounds'][:2]
mx, my = meta['metresPerDegree']
width, depth = (nx - 1) * cell, (ny - 1) * cell
extent = box(west, south, west + width / mx, south + depth / my)
public = args.workbench / 'data/sources/ecuador-public-map/2026-08-23/geojson'
supplement = args.workbench / 'data/local/cuenca-geodata-supplement'

def world(lon, lat):
    return [round((lon - west) * mx - width / 2, 1), round(depth / 2 - (lat - south) * my, 1)]

def features(path):
    for f in json.loads(path.read_text())['features']:
        if f['geometry']:
            geom = force_2d(shape(f['geometry']))
            if geom.intersects(extent):
                yield geom.intersection(extent), f['properties']

# Row zero follows the DEM's southern edge. Each pixel samples its cell centre.
def grid(path, key, names):
    transform = Affine(cell / mx, 0, west - cell / (2 * mx), 0, cell / my, south - cell / (2 * my))
    values = [(g, names.index(p[key]) + 1) for g, p in features(path)]
    return rasterize(values, out_shape=(ny, nx), transform=transform, dtype='uint8')

ecosystems = ['HERBAZAL DEL PÁRAMO', 'ARBUSTAL SIEMPREVERDE Y HERBAZAL DEL PÁRAMO',
              'HERBAZAL Y ARBUSTAL SIEMPREVERDE SUBNIVAL DEL PÁRAMO',
              'BOSQUE SIEMPREVERDE MONTANO ALTO DE LA CORDILLERA OCCIDENTAL DE LOS ANDES',
              'BOSQUE SIEMPREVERDE MONTANO DE LA CORDILLERA OCCIDENTAL DE LOS ANDES']
rock_file = public / 'iige_geologia.geojson'
units = sorted({p['ENT_GEOL'] for _, p in features(rock_file)})
assert len(units) < 16
eco = grid(supplement / 'cuenca-geo-ecosystems-a370315da0425713/features.geojson', 'ecosistemas_2014', ecosystems)
rock = grid(rock_file, 'ENT_GEOL', units)
(eco | (rock << 4)).tofile(dest / 'zones.bin')

def lines(geom):
    mapped = affine_transform(geom, [mx, 0, 0, -my, -west * mx - width / 2, south * my + depth / 2])
    return [part for part in get_parts(mapped) if part.geom_type == 'LineString' and part.length > 1]

def coords(line):
    return [[round(x, 1), round(z, 1)] for x, z in line.simplify(2).coords]

rivers = []
for g, p in features(public / 'etapa_igm_rivers.geojson'):
    for line in lines(g):
        rivers.append({'name': p['nam'].strip(), 'line': coords(line)})

routes = json.loads((data / 'routes.json').read_text())
trails = [LineString(line) for route in routes['network'] + routes['etapa'] for line in route['lines']]
index = STRtree(trails)
crossings = set()
channels = []
# Prefer the primary IGM alignment where the municipal network traces the same bed.
primary_corridor = MultiLineString([r['line'] for r in rivers]).buffer(6)

for g, _ in features(args.references / 'Nature and conservation/Water/Hydrography/Cuenca streams - 2012 hydrography (7411 features).geojson'):
    for line in lines(g):
        crossed = False
        for i in index.query(line, predicate='intersects'):
            for point in get_parts(line.intersection(trails[i])):
                if point.geom_type == 'Point':
                    crossings.add((round(point.x), round(point.y)))
                    crossed = True
        if crossed:
            for reach in get_parts(line.difference(primary_corridor)):
                if reach.geom_type == 'LineString' and reach.length >= 4:
                    channels.append(coords(reach))

photos = []
catalog = args.senderos_assets / 'photos/cajas'
for photo in json.loads((catalog / 'catalog.json').read_text())['photos']:
    camera = photo.get('camera') or {}
    if camera.get('positionSource') not in ('exif-gps', 'exif_gps') or photo.get('credit') != 'Travis Pence':
        continue
    if not {'lake', 'trail', 'trail-sign', 'forest', 'waterfall'}.intersection(photo['subjectTags']):
        continue
    x, z = world(camera['lon'], camera['lat'])
    if abs(x) >= width / 2 - 75 or abs(z) >= depth / 2 - 75:
        continue
    file = photo['id'] + '.webp'
    shutil.copyfile(catalog / 'images' / file, dest / file)
    photos.append(dict(x=x, z=z, file=file, title=photo['title']['en'], alt=photo['alt']['en'], credit=photo['credit']))

spots = []
for g, p in features(args.references / 'Maps and geography/Elevation datasets/Spot heights/IGM spot heights - 1 to 50,000.geojson'):
    for point in get_parts(g):
        if point.geom_type == 'Point' and 2000 < (p['zvh'] or 0) < 5000:
            spots.append([*world(point.x, point.y), p['zvh']])

field = dict(grid=[nx, ny, cell, west, south], geology=['', *units], rivers=rivers,
             channels=channels, crossings=sorted(crossings), photos=photos, spotHeights=spots)
subprocess.run(['node', str(Path(__file__).with_name('build-drainage.mjs')), '--from-stdin'],
               input=json.dumps(field, ensure_ascii=False), text=True, check=True)
print({k: len(v) for k, v in field.items()})
