"""Compare the mapped drainage sources on the explorer footprint. Requires NumPy, Shapely 2, Pillow and Node."""
import argparse
import base64
import hashlib
import io
import json
import math
import struct
import subprocess
import zlib
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from PIL import Image
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.affinity import affine_transform

here = Path(__file__).resolve().parent
root = here.parents[1]
data = root / 'experiments/flight/data'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('park_boundary', type=Path, help='ETAPA etapa_cajas_boundary.geojson')
args = parser.parse_args()
read = lambda p: json.loads(p.read_text())
meta = read(data/'terrain.json')
sites = read(data/'field/sites.json')
osm = read(here/'osm-waterways.json')
nx, ny, cell = (meta[k] for k in ('nx','ny','cell'))
west, south = meta['bounds'][:2]
mx,my = meta['metresPerDegree']
width, depth = (nx-1)*cell,(ny-1)*cell
frame = box(-width/2,-depth/2,width/2,depth/2)
transform = [mx,0,0,-my,-west*mx-width/2,south*my+depth/2]
park = affine_transform(shape(read(args.park_boundary)['features'][0]['geometry']),transform)
raw = np.fromfile(data/'terrain.bin','<u2').reshape(ny,nx)
height = (raw & 32767)*.25
def xy(ll):
    x,y=np.asarray(ll).T
    return np.column_stack(((x-west)*mx-width/2,depth/2-(y-south)*my))
def grid(xz):
    return (np.clip((xz[...,0]+width/2)/cell,0,nx-1),
            np.clip((depth/2-xz[...,1])/cell,0,ny-1))
def dem(xz):
    x,y=grid(xz)
    i,j=np.minimum(x.astype(int),nx-2),np.minimum(y.astype(int),ny-2)
    u,v=x-i,y-j
    return (1-v)*((1-u)*height[j,i]+u*height[j,i+1])+v*((1-u)*height[j+1,i]+u*height[j+1,i+1])
def masked(points):
    x,y=grid(points)
    return (raw[np.rint(y).astype(int),np.rint(x).astype(int)]>>15).astype(bool)

# Same sparse 5 m TIN sample tiles used in the contour refinement. Gaps are explicit.
spacing=5
blob=zlib.decompress((root/'tools/data/channel-contours.bin').read_bytes())
tiles={}
for start in range(0,len(blob),2052):
    key=struct.unpack_from('<I',blob,start)[0]
    tiles[key]=np.frombuffer(blob,'<u2',1024,start+4).reshape(32,32)
def contour(points):
    x,y=grid(points)
    out=[]
    for a,b in zip(np.rint(x*8).astype(int),np.rint(y*8).astype(int)):
        tile=tiles.get((b//32)*(int(width//160)+1)+a//32)
        value=65535 if tile is None else int(tile[b%32,a%32])
        out.append(None if value==65535 else value/10)
    return out

def coords(line,tol=0):
    return np.round(np.asarray(line.simplify(tol).coords),2).tolist()
def stations(line, step=10):
    d=np.linspace(0,line.length,max(2,math.ceil(line.length/step)+1))
    return d,sh.get_coordinates(sh.line_interpolate_point(line,d))
def metrics(h,d):
    adverse=h-np.minimum.accumulate(h)
    high=int(np.argmax(adverse));low=int(np.argmin(h[:high+1]))
    return {'drop':round(float(h[0]-h[-1]),2),'rise':round(float(adverse[high]),2),
            'climb':round(float(np.maximum(0,np.diff(h)).sum()),2),
            'lowM':round(float(d[low]),1),'crestM':round(float(d[high]),1)}

# Split at shared OSM node IDs before clipping. A crossing of drawn lines alone cannot join them.
owners=defaultdict(set)
for way in osm['ways']:
    for n in way['nodes']:owners[n].add(way['id'])
records=[]
lines=[]
samples=[]
def add(rec,line):
    dist,pts=stations(line)
    rec.update(length=round(line.length,1),parkM=round(line.intersection(park).length,1),
               line=coords(line,1.5),up=[],down=[])
    lines.append(line);samples.append((dist,pts));records.append(rec)

for w in osm['ways']:
    ll=xy(w['coords']); ns=w['nodes'];wid=w['id']
    cuts=[0]+[i for i,n in enumerate(ns[1:-1],1) if len(owners[n])>1]+[len(ns)-1]
    part=0
    for a,b in zip(cuts,cuts[1:]):
        # Per-segment clipping keeps source order through repeated boundary crossings.
        chunks=[];current=[]
        for i in range(a,b):
            p,q=ll[i:i+2]
            if np.array_equal(p,q):continue
            seg=LineString([p,q]).intersection(frame)
            if seg.is_empty or seg.geom_type!='LineString':continue
            u,v=list(seg.coords)
            if np.dot(np.subtract(v,u),q-p)<0:u,v=v,u
            if current and np.linalg.norm(np.subtract(u,current[-1]))>1e-5:
                chunks.append(current);current=[]
            if not current:current=[u]
            current.append(v)
        if current:chunks.append(current)
        for values in chunks:
            line=LineString(values)
            if line.length<.01:continue
            part+=1
            head=ns[a] if np.linalg.norm(values[0]-ll[a])<1e-5 else None
            tail=ns[b] if np.linalg.norm(values[-1]-ll[b])<1e-5 else None
            add(dict(id=f'o{wid}-{part}',source='OSM',way=wid,name=w['tags'].get('name','Unnamed '+w['tags']['waterway']),
                     kind=w['tags']['waterway'],startNode=head,endNode=tail,version=w['version']),line)

n_osm=len(records)
osm_tree=sh.STRtree(lines)
ends,starts=defaultdict(list),defaultdict(list)
for r in records:
    if r['startNode']:starts[r['startNode']].append(r['id'])
    if r['endNode']:ends[r['endNode']].append(r['id'])
lake_shapes=[Polygon([(x*cell-width/2,depth/2-y*cell) for x,y in lake['outline']]) for lake in meta['lakes']]
lake_index=sh.STRtree(lake_shapes)
def lake_at(point):
    i=int(lake_index.nearest(point));d=point.distance(lake_shapes[i])
    if d<=40:return {'id':i,'name':meta['lakes'][i]['name'] or f'Lake {i}', 'distance':round(d,1)}
for r,line in zip(records,lines):
    r['up']=ends[r['startNode']].copy();r['down']=starts[r['endNode']].copy()
    for end,at in [('start',0),('end',-1)]:
        p=Point(line.coords[at]);r[end+'Lake']=lake_at(p)
    p=Point(line.coords[-1])
    r['outlet']=('mapped connection' if r['down'] else 'terrain boundary' if frame.boundary.distance(p)<.01
                 else 'lake contact' if r['endLake'] and r['endLake']['distance']==0 else
                 'near lake' if r['endLake'] else 'open end')

original=[LineString(v['line']) for v in sites['rivers']]+[LineString(l) for l in sites['channels']]
assert len(original)==len(sites['drainage']['lines'])
for i,(line,outlet) in enumerate(zip(sites['drainage']['lines'],sites['drainage']['outlets'])):
    is_igm=i<len(sites['rivers'])
    rec={'id':f'g{i}','source':'ETAPA/IGM' if is_igm else 'Cuenca 2012',
         'name':sites['rivers'][i]['name'] if is_igm else 'Municipal channel',
         'outlet':outlet['type'],'extension':outlet.get('metres',0),'mapped':coords(original[i],1.5)}
    add(rec,LineString(line))
    if outlet['type']=='stream':rec['down']=[f"g{outlet['target']}"]
ids={r['id']:r for r in records}
for r in records[n_osm:]:
    for receiver in r['down']:ids[receiver]['up'].append(r['id'])

# Directional proximity is reported both ways, to avoid equating one crossing with a match.
def overlap(source_lines, target_lines, target_ids):
    tree=sh.STRtree(target_lines)
    result=[]
    for line in source_lines:
        distance,pts=stations(line,20)
        mid=sh.line_interpolate_point(line,(distance[:-1]+distance[1:])/2)
        near,dd=tree.query_nearest(mid,all_matches=False,return_distance=True)
        counts=Counter(target_ids[t] for t,d in zip(near[1],dd) if d<=40)
        result.append({'nearPct':round(100*sum(counts.values())/len(mid),1),
                       'links':[[k,round(v*line.length/len(mid),1)] for k,v in counts.most_common()]})
    return result
for r,c in zip(records,overlap(lines[:n_osm],original,[r['id'] for r in records[n_osm:]])
               +overlap(original,lines[:n_osm],[r['id'] for r in records[:n_osm]])):r.update(c)

# Compare the actual playable alignment with the same directed proximity screen.
for r,c in zip(records,overlap(lines[:n_osm],lines[n_osm:],[r['id'] for r in records[n_osm:]])
               +overlap(lines[n_osm:],lines[:n_osm],[r['id'] for r in records[:n_osm]])):
    r['fittedNearPct']=c['nearPct']
    r['fittedLinks']=c['links']

def trial(line,dist,pts,baseline,idx):
    # Compare a bounded side shift on the raw DEM, at fixed endpoints. Do not change lake-mask class.
    # This is a screening experiment. No candidate is installed into either network.
    if baseline['rise']<1 or baseline['drop']<=0 or len(pts)<5:return
    tangent=np.gradient(pts,axis=0)
    normal=np.column_stack((-tangent[:,1],tangent[:,0]))/np.maximum(.00001,np.linalg.norm(tangent,axis=1))[:,None]
    offsets=np.arange(-40,41,10)
    loc=pts[:,None,:]+normal[:,None,:]*offsets[None,:,None]
    elev=dem(loc)
    valid=(np.abs(loc[:,:,0])<=width/2)&(np.abs(loc[:,:,1])<=depth/2)&(masked(loc)==masked(pts)[:,None])
    valid[0,:]=valid[-1,:]=False;valid[0,4]=valid[-1,4]=True
    # Preserve lake approaches and shores, including uncertainty of one DEM cell.
    for idx in (0,-1):
        if lake_at(Point(pts[idx])):
            zone=abs(dist-dist[idx])<=40
            valid[zone,:]=False;valid[zone,4]=True
    score=np.full(9,np.inf);score[4]=0
    parents=np.zeros((len(pts),9),dtype=int)
    shift=np.abs(offsets[:,None]-offsets)
    for k in range(1,len(pts)):
        cost=score[:,None]+np.maximum(0,elev[k]-elev[k-1,:,None])+.014*shift+.0009*np.abs(offsets)
        cost[shift>10]=np.inf
        parents[k]=np.argmin(cost,axis=0);score=np.min(cost,axis=0)
        score[~valid[k]]=np.inf
    if not np.isfinite(score[4]):return
    pick=[4]
    for k in range(len(pts)-1,0,-1):pick.append(parents[k,pick[-1]])
    path=LineString(loc[np.arange(len(pts)),pick[::-1]])
    if not path.is_simple:return
    for other in osm_tree.query(path,predicate='intersects'):
        if other==idx:continue
        # Other mapped channels can meet the hypothetical line only at existing contacts.
        hit=path.intersection(lines[other])
        contact=line.intersection(lines[other])
        if contact.is_empty or not contact.buffer(.5).covers(hit):return
    d,p=stations(path,2);h=dem(p);m=metrics(h,d)
    bd,bp=stations(line,2);before=metrics(dem(bp),bd)
    if m['rise']>before['rise']-.5 or m['climb']>=before['climb']:return
    # Reject shortcuts across a lake edge between the optimisation stations.
    nearest=sh.line_locate_point(line,sh.points(p))
    if np.any(masked(p)!=masked(sh.get_coordinates(sh.line_interpolate_point(line,nearest)))):return
    trial_d,trial_pts=stations(path)
    return {'profile':np.round(dem(trial_pts),2).tolist(), 'line':coords(path,1),'before':before['rise'],'after':m['rise'],'climbBefore':before['climb'],
            'climbAfter':m['climb'],'shift':int(max(abs(offsets[pick]))),'length':round(path.length,1)}

d8=json.loads(subprocess.check_output(['node',str(here/'trace-d8.mjs')],
    input=json.dumps([list(line.coords) for line in lines[:n_osm]]).encode()))
for r,trace in zip(records,d8):r['d8']=trace
game=json.loads(subprocess.check_output(['node',str(here/'sample-game.mjs')],input=json.dumps([p.tolist() for _,p in samples]).encode()))
for i,(r,line,(dist,pts),bed) in enumerate(zip(records,lines,samples,game)):
    h=dem(pts);reference=contour(pts)
    r['dem']=metrics(h,dist);r['game']=metrics(np.array(bed),dist)
    r['profile']=[[round(d,1),round(y,2),z,t] for d,y,z,t in zip(dist,h,bed,reference)]
    if i<n_osm:r['trial']=trial(line,dist,pts,r['dem'],i)

# Screen unresolved explorer ends against OSM without inventing a graph edge.
# Use only an unbranched mapped continuation and the game's last 30 m of bearing.
osm_i={r['id']:i for i,r in enumerate(records[:n_osm])}
for r,course in zip(records[n_osm:],lines[n_osm:]):
    if r['outlet']!='unresolved':continue
    end=Point(course.coords[-1])
    tangent=np.asarray(end.coords[0])-np.asarray(course.interpolate(max(0,course.length-30)).coords[0])
    candidates=[]
    for i in osm_tree.query(end.buffer(40),predicate='intersects'):
        mapped=lines[i];at=mapped.project(end)
        p=mapped.interpolate(at);gap=end.distance(p)
        before=mapped.interpolate(max(0,at-10));after=mapped.interpolate(min(mapped.length,at+10))
        bearing=np.asarray(after.coords[0])-np.asarray(before.coords[0])
        if np.dot(tangent,bearing)<.5*max(1e-8,np.linalg.norm(tangent)*np.linalg.norm(bearing)):continue
        chain=[records[i]['id']];run=mapped.length-at
        # Stop at a fork or missing link; a split asks for human interpretation.
        while run<160 and len(ids[chain[-1]]['down'])==1:
            nxt=ids[chain[-1]]['down'][0]
            if nxt in chain:break
            chain.append(nxt);mapped=lines[osm_i[nxt]];run+=mapped.length
        if run<80:continue
        tip=mapped.interpolate(mapped.length-max(0,run-160))
        h=dem(np.asarray([p.coords[0],tip.coords[0]]));drop=h[0]-h[1]
        if drop<.5:continue
        candidates.append({'osm':chain,'gap':round(gap,1),'run':round(min(run,160),1),'drop':round(float(drop),1)})
    if candidates:r['outletLeads']=sorted(candidates,key=lambda c:c['gap'])

# North-up relief provides geographic context off-line; coordinate reference is the game's local metre grid.
gy,gx=np.gradient(height/cell)
shade=np.clip(.55+.75*(-gx*.6+gy*.7),0,1)
rgb=np.uint8(np.array([167,171,145])[None,None,:]+shade[:,:,None]*np.array([67,66,63]))
image=Image.fromarray(rgb[::-1]); buf=io.BytesIO();image.save(buf,'WEBP',quality=82)
dataset={'size':[width,depth],'origin':[west,south],'scale':[mx,my],'osmDate':osm['retrieved'][:10],
         'parkKm2':round(park.area/1e6,2),'inFrameParkKm2':round(park.intersection(frame).area/1e6,2),
         'sources':{str(p.name):hashlib.sha256(p.read_bytes()).hexdigest() for p in
                    [args.park_boundary,data/'terrain.json',data/'terrain.bin',data/'field/sites.json',here/'osm-waterways.json',root/'tools/data/channel-contours.bin']},
         'park':[coords(p.exterior,6) for p in sh.get_parts(park.intersection(frame)) if p.geom_type=='Polygon'],
         'lakes':[{'id':i,'name':meta['lakes'][i]['name'],'line':coords(g.exterior,4)} for i,g in enumerate(lake_shapes)],
         'relief':'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode(),'records':records}
(here/'atlas.json').write_text(json.dumps(dataset,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n')
print('OSM ways',len({r['way'] for r in records[:n_osm]}),'OSM reaches',n_osm,'game reaches',len(game)-n_osm)
