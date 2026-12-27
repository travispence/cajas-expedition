"""Bake the eastern 80 columns for the main player, keeping the study grid intact.

Use the Workbench as read-only input. See experiments/flight/DATA-SOURCES.md.
Requires the Python dependencies of build-lake-shores.py and build-land-cover.py,
plus Node and osmium. Only the derived terrain strip and public path nodes ship.
"""
import argparse
import importlib.util
import io
import json
import math
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from PIL import Image
from pmtiles.reader import MmapSource, Reader
import rasterio
from rasterio.features import rasterize
from scipy.ndimage import gaussian_filter1d, map_coordinates
from rasterio.transform import Affine
from shapely import contains_xy, distance, force_2d, points
from shapely.affinity import affine_transform
from shapely.geometry import LineString, Polygon, box, shape

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'experiments/flight/data'
DEST = DATA / 'east'
COLUMNS = 80
BASE = json.loads((DATA / 'terrain.json').read_text())
NX, NY, CELL = BASE['nx'], BASE['ny'], BASE['cell']
MX, MY = BASE['metresPerDegree']
WEST, SOUTH = BASE['bounds'][:2]
X0, Z0 = (NX - 1) * CELL / 2, (NY - 1) * CELL / 2
EAST = X0 + COLUMNS * CELL
BOUNDS = [WEST, SOUTH, WEST + (X0 + EAST) / MX, SOUTH + Z0 * 2 / MY]
EXTENT = box(WEST + X0 * 2 / MX, SOUTH, BOUNDS[2], BOUNDS[3])


def builder(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def features(file):
    return json.loads(file.read_text())['features']


def world(f):
    return affine_transform(force_2d(shape(f['geometry'])), [MX, 0, 0, -MY, -WEST * MX - X0, SOUTH * MY + Z0])


def coordinates(line):
    return [[round(x, 2), round(z, 2)] for x, z in line.coords]


def cover(source):
    wc = builder('build-land-cover')
    dx, dy = CELL / MX, CELL / MY
    bounds = (EXTENT.bounds[0] + dx / 2, SOUTH - dy / 2, BOUNDS[2] + dx / 2, BOUNDS[3] + dy / 2)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_TIMEOUT='30'):
        with rasterio.open(source or wc.SOURCE) as dataset:
            assert dataset.crs.to_epsg() == 4326
            window = rasterio.windows.from_bounds(*bounds, dataset.transform)
            pixels = dataset.read(1, window=window, out_shape=(NY * 4, COLUMNS * 4),
                                  resampling=rasterio.enums.Resampling.nearest)
    assert set(np.unique(pixels)) <= set(wc.CLASSES) | {0}
    blocks = np.flipud(pixels).reshape(NY, 4, COLUMNS, 4)
    totals = np.zeros((10, NY, COLUMNS), dtype=np.uint8)
    for code, slot in wc.CLASSES.items():
        totals[slot] = (blocks == code).sum(axis=(1, 3))
    dominant = np.argmax(totals, axis=0).astype('u1')
    assert np.mean(dominant > 0) > .98
    return dominant, np.rint(totals[1].astype(float) * 255 / 16).astype('u1')


def zones(public, workbench, geology):
    ecosystems = ['', 'HERBAZAL DEL PÁRAMO', 'ARBUSTAL SIEMPREVERDE Y HERBAZAL DEL PÁRAMO',
                  'HERBAZAL Y ARBUSTAL SIEMPREVERDE SUBNIVAL DEL PÁRAMO',
                  'BOSQUE SIEMPREVERDE MONTANO ALTO DE LA CORDILLERA OCCIDENTAL DE LOS ANDES',
                  'BOSQUE SIEMPREVERDE MONTANO DE LA CORDILLERA OCCIDENTAL DE LOS ANDES']
    def layer(file, key, names):
        pieces = []
        for f in features(file):
            if not f['geometry']:
                continue
            geom = force_2d(shape(f['geometry']))
            if not geom.intersects(EXTENT):
                continue
            code = f['properties'][key]
            if key == 'ENT_GEOL' and code not in names:
                names.append(code)
            pieces.append((geom.intersection(EXTENT), names.index(code)))
        assert len(names) <= 16
        grid = Affine(CELL / MX, 0, EXTENT.bounds[0] + CELL / (2 * MX),
                      0, CELL / MY, SOUTH - CELL / (2 * MY))
        return rasterize(pieces, out_shape=(NY, COLUMNS), transform=grid, dtype='uint8')
    eco = layer(workbench / 'data/local/cuenca-geodata-supplement/cuenca-geo-ecosystems-a370315da0425713/features.geojson',
                'ecosistemas_2014', ecosystems)
    rock = layer(public / 'iige_geologia.geojson', 'ENT_GEOL', geology)
    return eco | (rock << 4)


def imagery(tiles):
    # One stitched texture per style in the renderer. Keep the western texture
    # at native resolution. Both images meet at the original edge.
    def sample(archive, zoom):
        def pixel(x, y):
            return ((x + 180) / 360 * 2**zoom, (1 - math.asinh(math.tan(math.radians(y))) / math.pi) * 2**(zoom-1))
        a, b = pixel(EXTENT.bounds[0], BOUNDS[3])
        c, d = pixel(BOUNDS[2], SOUTH)
        tx, ty = int(a), int(b)
        im = Image.new('RGBA', ((int(c)-tx+1)*256, (int(d)-ty+1)*256))
        with (tiles / archive).open('rb') as file:
            reader = Reader(MmapSource(file))
            for y in range(ty, int(d)+1):
                for x in range(tx, int(c)+1):
                    tile = reader.get(zoom, x, y)
                    if tile:
                        src = Image.open(io.BytesIO(tile)).convert('RGBA').resize((256, 256), Image.Resampling.LANCZOS)
                        im.paste(src, ((x-tx)*256, (y-ty)*256))
        return im.resize((round(2048*COLUMNS/(NX-1)), 2048), Image.Resampling.LANCZOS,
                         box=((a-tx)*256, (b-ty)*256, (c-tx)*256, (d-ty)*256))
    aerial = sample('cuenca-orthophoto-2010-regional.pmtiles', 16)
    satellite = sample('cajas-sentinel-2-2025q1-2026q2.pmtiles', 14)
    for name, front, back in [('aerial', aerial, satellite), ('satellite', satellite, aerial)]:
        im = Image.alpha_composite(back, front)
        if np.asarray(im)[:, :, 3].min() < 200:
            raise ValueError(f'Ground imagery is incomplete for {name}')
        im.convert('RGB').save(DEST / f'{name}.webp', quality=87)


def mapped_ways(pbf):
    # Preserve OSM way identities and stop the Ruta 7 label where its name ends.
    ids = [32888172, 390506342, 390517064, 47650315, 50443340, 944107533, 944107532]
    streams = [296120721, 296120722, 1122465174]
    with tempfile.TemporaryDirectory() as tmp:
        local = Path(tmp) / 'paths.osm.pbf'
        subprocess.run(['osmium', 'getid', '-r', str(pbf), *[f'w{i}' for i in ids+streams], '-o', str(local)], check=True)
        data = subprocess.check_output(['osmium', 'export', '-a', 'id', '-f', 'geojson', str(local)])
    lines = {f['properties']['@id']: world(f) for f in json.loads(data)['features'] if f['geometry']['type']=='LineString'}
    ways = {}
    for i in ids:
        line = lines[i].intersection(box(X0, -Z0, EAST, Z0))
        if i in (32888172, 390506342, 47650315):
            line = line.reverse()
        ways[i] = coordinates(line)
    assert ways[32888172][-1] == ways[390506342][0] and ways[390506342][-1] == ways[390517064][0]
    assert ways[390517064][-1] == ways[50443340][0] == ways[47650315][0]
    assert ways[50443340][-1] == ways[944107533][0] and ways[944107533][-1] == ways[944107532][0]
    assert ways[944107532][-1] == ways[390517064][0]
    return ways, lines[296120721], lines[296120722], Polygon(lines[1122465174])


def river(inlet, outlet):
    # Join the upstream IGM channel to OSM and the G12 orthophoto meanders
    # between the end of the narrow valley and the west inlet.
    excerpt = json.loads((DATA.parent / 'llaviucu/terrain.json').read_text())
    lon, lat = excerpt['origin']
    bend = [[(lon + x/111184 - WEST)*MX-X0, Z0 - (lat - z/110577 - SOUTH)*MY] for x, z in excerpt['bend']]
    head = [(x,z) for x,z in inlet.coords if X0+30 < x < bend[0][0]-12]
    # IGM and OSM shores differ by a few tens of metres. Carry the water
    # inside the fitted polygon at both ends. The lake masks that interval.
    track = LineString([(X0,4612)] + head + bend + [(11378,4750), (11742,4645)] + list(outlet.coords))
    return coordinates(track.intersection(box(X0,-Z0,EAST,Z0)).segmentize(4))[1:]


def lowland(heights, packed, public, channel, fen):
    """Remove the canopy step at the waterline. Ease the DSM into the
    wet floor without flattening the upper valley or moving the lake."""
    lake = world(next(f for f in features(public / 'etapa_igm_lakes.geojson') if f['id']==4690))
    cells = np.s_[108:148, NX:NX+COLUMNS]
    y, x = np.mgrid[cells]
    coords = points(x*CELL-X0, Z0-y*CELL)
    shore = distance(lake, coords)
    h = heights[cells].copy()
    level = round(float(np.percentile(h[shore==0], 20)), 1)
    # A broad bank supports the mapped tread. Leave the far slope intact.
    limit = level + .135*shore + .004*np.maximum(0,shore-35)**2
    h = np.minimum(h, limit)
    route = np.array(channel)
    samples = map_coordinates(heights, [(Z0-route[:,1])/CELL, (route[:,0]+X0)/CELL], order=1, mode='nearest')
    # A fall-only channel profile with the estimated lake stage held fixed.
    profile = gaussian_filter1d(samples, 10, mode='nearest')
    profile[route[:,0]<11300] = np.maximum(level, profile[route[:,0]<11300])
    profile[(route[:,0]>=11300)&(route[:,0]<=11850)] = level
    profile = np.minimum.accumulate(profile)
    from scipy.spatial import cKDTree
    dist, near = cKDTree(route).query(np.stack([x*CELL-X0, Z0-y*CELL],axis=2))
    grade = profile[near]
    # Suppress false ridges caused by averaging the steep wall with
    # the narrow channel. Do not replace the core game's fitted channel.
    bank = np.minimum(h, grade + .022*dist + .0018*np.maximum(0,dist-36)**2)
    h = np.maximum(bank, grade - .015*dist - .001*np.maximum(0,dist-40)**2)
    h = np.where(shore<.1,level,h)
    packed[cells] = np.rint(h*4).astype('<u2')
    # Supplemental habitat only, never relabel the WorldCover observations.
    mask = np.zeros((NY,COLUMNS),dtype='u1')
    mask[108:148,:] = np.rint(255*np.clip(1-distance(fen,coords)/52,0,1)).astype('u1')
    return mask


def skyline(workbench):
    # Display-only relief beyond the walkable edge. Read GLO-30 through
    # Workbench's reprojection, using a coarser step on the far ridges.
    with rasterio.open(workbench/'data/local/cuenca_3857.tif') as src:
        from rasterio.warp import transform
        offsets = np.r_[np.arange(80,2500,80), np.arange(2560,16001,160)]
        xx, yy = np.meshgrid(offsets, np.r_[np.arange(0,NY-1,2),NY-1])
        lon = WEST+(xx+X0+EAST)/MX
        lat = SOUTH+yy*CELL/MY
        east, north = transform('EPSG:4326',src.crs,lon.ravel(),lat.ravel())
        gx,gy = ~src.transform * (np.array(east), np.array(north))
        h = map_coordinates(src.read(1),[gy-.5,gx-.5],order=1,mode='nearest').reshape(xx.shape)
        assert np.all((h>500)&(h<5000)), (np.min(h),np.max(h))
        return offsets.tolist(), np.rint(h).astype('<u2')


def lakes(public, meta, original, packed, channel):
    sh = builder('build-lake-shores')
    nx = meta['nx']
    existing = {lake['sourceId']: lake for lake in BASE['lakes']}
    result = []
    for f in features(public / 'etapa_igm_lakes.geojson'):
        if not shape(f['geometry']).intersects(EXTENT):
            continue
        key = f['properties']['OBJECTID']
        if key in existing:
            result.append(existing[key])
            continue
        geom = world(f)
        assert geom.geom_type == 'Polygon'
        def ring(r):
            return [[round((x + X0)/CELL, 5), round((Z0 - z)/CELL, 5)] for x, z in r.coords[:-1]]
        outline = ring(geom.exterior)
        p = Polygon(outline)
        xs, ys = sh.grid_bounds(p, nx, NY, 1)
        gx, gy = np.meshgrid(xs, ys)
        values = original[gy, gx][contains_xy(p, gx, gy)]
        center = np.mean(outline + [outline[0]], axis=0)
        if not values.size:
            values = [original[round(center[1]), min(nx-1, round(center[0]))]]
        level = round(float(np.percentile(values, 20)), 1)
        name = f['properties']['nam'].strip()
        lake = dict(sourceId=key, name=name.removeprefix('Laguna ') or None,
                    level=level, area=round(f['properties']['Shape.STArea()']),
                    x=round(center[0], 3), y=round(center[1], 3), outline=outline)
        if geom.interiors:
            lake['islands'] = [ring(r) for r in geom.interiors]
        result.append(lake)
    meta['lakes'] = result
    rings = [(lake['outline'], lake.get('islands', [])) for lake in result]
    # Shift the rounding tool's reference centre only. Game world locations stay fixed.
    inset = (EAST-X0)/2
    raw = dict(channels=[], rivers=[], drainage=dict(lines=[[[x-inset,z] for x,z in channel]]))
    rounded = sh.rounded_shores(meta, rings, raw)
    refit = {BASE['lakes'][i]['sourceId']: path for i, path in json.loads((DATA/'shorelines.json').read_text())['roundedEdges']}
    for i, lake in enumerate(result):
        key = lake['sourceId']
        if key in existing:
            rounded[i] = (refit.get(key, lake['outline']), rings[i][1])
    crop = box(0, 0, nx - 1, NY - 1)
    shore = [s.intersection(crop) for s in sh.lake_polygons(rings)]
    heights, levels, nodes, islands = sh.fit_nodes(meta, shore, original, packed & 0x7fff)
    natural = sh.lake_polygons(rounded)
    clipped = [s.intersection(crop) for s in natural]
    patches = sh.clip_cells(meta, clipped, heights, levels, islands)
    sh.DATA = DEST
    surface = sh.bake_surface(meta, natural, clipped, levels, heights)
    edges = [[i, after] for i, ((before, _), (after, _)) in enumerate(zip(rings, rounded)) if before != after]
    data = dict(grid=[nx, NY, CELL, *BOUNDS], levels=levels, nodes=nodes,
                patches=patches, surface=surface, roundedEdges=edges)
    # Use exactly the player's triangulation including islands and full-wet cells.
    subprocess.run(['node', '--input-type=module', '-e', """
        import { readFileSync,writeFileSync } from 'node:fs';
        import { encodeShorelines } from './experiments/flight/js/shore-binary.js';
        writeFileSync('experiments/flight/data/east/shorelines.bin',
          new Uint8Array(encodeShorelines(JSON.parse(readFileSync(0,'utf8')))));
    """], cwd=ROOT, input=json.dumps(data).encode(), check=True)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('workbench', type=Path)
    parser.add_argument('--osm', type=Path, help='OSM PBF including the seven Llaviucu ways')
    parser.add_argument('--cover', type=Path, help='Local ESA WorldCover v200 map or aligned COG window')
    args = parser.parse_args()
    workbench = args.workbench
    public = workbench / 'data/sources/ecuador-public-map/2026-08-23/geojson'
    dest = DEST
    dest.mkdir(exist_ok=True)
    meta = dict(BASE, nx=NX+COLUMNS, bounds=BOUNDS)
    source = workbench / 'catalog/cuenca/2026-08-20/terrain.pmtiles'
    heights = builder('build-lake-shores').original_grid(source, meta)
    packed = np.rint(heights*4).astype('<u2')
    packed[:, :NX] = np.fromfile(DATA / 'terrain.bin', dtype='<u2').reshape(NY, NX)
    geology = json.loads((DATA / 'field/sites.json').read_text())['geology']
    grid = zones(public, workbench, geology)
    classes, canopy = cover(args.cover)
    ways, outlet, inlet, fen = mapped_ways(args.osm or workbench / 'output/photo-curation-2026-10-23-recent/cajas-context.osm.pbf')
    channel = river(inlet, outlet)
    mask = lowland(heights, packed, public, channel, fen)
    horizon, distant = skyline(workbench)
    extra = lakes(public, meta, heights, packed, channel)
    # The westmost column belongs to the base game. Both faces share its nodes.
    with (dest / 'cells.bin').open('wb') as out:
        for band in (packed[:, NX:], classes, canopy, grid, mask, distant):
            out.write(band.tobytes())
    data = dict(grid=[NX+COLUMNS, NY, CELL, *BOUNDS], original=[NX, NY, CELL, *BASE['bounds']],
                lakes=extra, geology=geology, river=channel, ways=ways, horizon=horizon)
    (dest / 'valley.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n')
    imagery(workbench / 'tiles')
    print(f"{COLUMNS} × {NY} new grid nodes, {len(extra)} fitted shores, {len(ways)} ways, {len(channel)} river stations")


if __name__ == '__main__':
    main()
