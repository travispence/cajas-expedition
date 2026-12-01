"""Extract 5 m samples of Cuenca's 5 m contours for drainage problem areas.
Usage: python build-channel-contours.py CONTOURS.gpkg [--targets audit-points.json]
Repeat without --targets to refresh the tiles listed in the existing extract.
Each tile has its integer key followed by 32 x 32 little-endian decimetre heights.
"""
import argparse
import json
import sqlite3
import struct
import zlib
from functools import lru_cache
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer
from scipy.spatial import Delaunay
from shapely.geometry import box

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('contours', type=Path)
parser.add_argument('--targets', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
meta = json.loads((root / 'experiments/flight/data/terrain.json').read_text())
out = root / 'tools/data/channel-contours.bin'
side, spacing = 32, meta['cell'] / 8
tile_size = side * spacing
width, depth = [(meta[k]-1)*meta['cell'] for k in ('nx','ny')]
stride = int(width // tile_size)+1
record = 4 + 2*side*side
if args.targets:
    keys = set()
    for target in json.loads(args.targets.read_text()):
        for x,z in target['points']:
            u,v = (x+width/2)/tile_size,(depth/2-z)/tile_size
            for j in range(max(0,int(v-0.9)),min(int(depth/tile_size),int(v+0.9))+1):
                for i in range(max(0,int(u-0.9)),min(stride-1,int(u+0.9))+1):
                    keys.add(j*stride+i)
else:
    previous = zlib.decompress(out.read_bytes())
    keys = {struct.unpack_from('<I', previous, i)[0] for i in range(0,len(previous),record)}
db = sqlite3.connect(args.contours.resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
to_utm = Transformer.from_crs(4326,32717,always_xy=True)
@lru_cache(maxsize=2048)
def geometry(fid):
    blob,level = db.execute('SELECT geom,elevacion FROM curvas_nivel_5m WHERE fid=?',(fid,)).fetchone()
    header = 8+[0,32,48,48,64][(blob[3]>>1)&7]
    return shapely.from_wkb(blob[header:]),level
result=bytearray()
for key in sorted(keys):
    v,u=np.indices((side,side))
    lon=meta['bounds'][0]+((key%stride)*tile_size+u.ravel()*spacing)/meta['metresPerDegree'][0]
    lat=meta['bounds'][1]+((key//stride)*tile_size+v.ravel()*spacing)/meta['metresPerDegree'][1]
    xx,yy=to_utm.transform(lon,lat)
    pts=np.column_stack((xx,yy))
    west,south=pts.min(axis=0)-140
    east,north=pts.max(axis=0)+140
    bounds=box(west,south,east,north)
    coords=[]; levels=[]
    for (fid,) in db.execute('SELECT id FROM rtree_curvas_nivel_5m_geom WHERE minx<? AND maxx>? AND miny<? AND maxy>? ORDER BY id',(east,west,north,south)):
        geom,h=geometry(fid)
        clipped=geom.intersection(bounds)
        if clipped.is_empty:continue
        xy=shapely.get_coordinates(shapely.segmentize(clipped,7))
        coords.extend(xy);levels.extend([h]*len(xy))
    heights=np.full(side*side,65535,dtype='<u2')
    if len(coords)>3:
        xy,unique=np.unique(coords,axis=0,return_index=True)
        tin=Delaunay(xy)
        face=tin.find_simplex(pts)
        valid=face>=0
        verts=tin.simplices[face]
        delta=np.linalg.norm(xy[verts]-pts[:,None,:],axis=2)
        valid &= (delta.min(axis=1)<45) & (delta.max(axis=1)<120)
        bary=np.einsum('nij,nj->ni',tin.transform[face,:2],pts-tin.transform[face,2])
        weights=np.column_stack((bary,1-bary.sum(axis=1)))
        heights[valid]=np.rint(10*(np.asarray(levels)[unique][verts]*weights).sum(axis=1)[valid]).astype('<u2')
    result.extend(struct.pack('<I',key));result.extend(heights.tobytes())
out.write_bytes(zlib.compress(result,9))
print(f'{len(keys)} tiles, {out.stat().st_size} compressed bytes')
