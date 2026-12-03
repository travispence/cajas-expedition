"""Local metre coordinates and archived elevation inputs for the Osohuaycu studies."""
import json
import struct
import zlib
from pathlib import Path

import numpy as np
from shapely.geometry import LineString

here = Path(__file__).resolve().parent
root = here.parents[1]
data = root / 'experiments/flight/data'
load = lambda path: json.loads(path.read_text())
atlas = load(here / 'atlas.json')
records = {r['id']: r for r in atlas['records']}
ways = {w['id']: w for w in load(here / 'osm-waterways.json')['ways']}
width, depth = atlas['size']
west, south = atlas['origin']
mx, my = atlas['scale']


def mapped(key):
    entry = records[key]
    way = ways[entry['way']]
    a, b = [way['nodes'].index(entry[k]) for k in ('startNode', 'endNode')]
    return LineString([((lon-west)*mx-width/2, depth/2-(lat-south)*my)
                       for lon, lat in way['coords'][a:b+1]])


def sample(line, step=2):
    distances = np.linspace(0, line.length, int(np.ceil(line.length/step))+1)
    return distances, np.array([line.interpolate(s).coords[0] for s in distances])


blob = zlib.decompress((root/'tools/data/channel-contours.bin').read_bytes())
tiles = {struct.unpack_from('<I', blob, i)[0]: np.frombuffer(blob, '<u2', 1024, i+4)
         for i in range(0, len(blob), 2052)}


def contours(points, require_coverage=True):
    result = []
    for x,z in points:
        u,v = round((x+width/2)/5), round((depth/2-z)/5)
        tile = tiles.get(v//32*(int(width//160)+1)+u//32)
        value = 65535 if tile is None else int(tile[(v%32)*32+u%32])
        if value == 65535 and require_coverage:
            raise ValueError('Pilot extends beyond archived contours')
        result.append(np.nan if value == 65535 else value/10)
    return np.array(result)
