"""Compare fixed-end horizontal and vertical corrections on the Osohuaycu OSM reach."""
import json
import subprocess

import numpy as np
import shapely as sh
from scipy.interpolate import RegularGridInterpolator
from scipy.optimize import isotonic_regression
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

from osohuaycu_sources import atlas, contours, data, depth, here, load, mapped, records, sample, width

course = mapped('o390489753-9')
start, end = 410, 555
# Positive offsets are on the right facing downstream in the east/south game grid.
def across(stations, offsets):
    pts = sh.get_coordinates(sh.line_interpolate_point(course, stations))
    delta = (sh.get_coordinates(sh.line_interpolate_point(course, stations+8)) -
             sh.get_coordinates(sh.line_interpolate_point(course, stations-8)))
    normal = np.column_stack((-delta[:,1], delta[:,0])) / np.linalg.norm(delta,axis=1)[:,None]
    return pts[:,None,:] + offsets[None,:,None]*normal[:,None,:]


def terrain(lines, flag='--osohuaycu'):
    heights = subprocess.check_output(['node', str(here/'sample-game.mjs'), flag],
               input=json.dumps([p.tolist() for p in lines]).encode())
    return [np.array(h) for h in json.loads(heights)]


meta = load(data/'terrain.json')
raw = np.fromfile(data/'terrain.bin', '<u2').reshape(meta['ny'],meta['nx'])
dem_grid = RegularGridInterpolator((np.arange(meta['nx']),np.arange(meta['ny'])), ((raw & 32767)*.25).T)
def dem(points):
    return dem_grid(np.column_stack(((points[:,0]+width/2)/40,(depth/2-points[:,1])/40)))


def metrics(h):
    return np.array([h[0]-h[-1], np.max(h-np.minimum.accumulate(h)), np.maximum(0,np.diff(h)).sum()])


sections = np.array([410,430,450,470,489,510,530,555])
offsets = np.arange(-60,61,2)
transects = across(sections,offsets)
# The search follows sections every 4 m. Include the OSM vertices to preserve bends.
vertex_s = [course.project(Point(p)) for p in course.coords]
stations = np.unique(np.r_[np.arange(start,end,4),end,[s for s in vertex_s if start<s<end]])
shifts = np.arange(-40,41,1)
lattice = across(stations,shifts)
bounds = np.concatenate([transects.reshape(-1,2),lattice.reshape(-1,2)])
xmin,zmin = np.floor(bounds.min(axis=0))-85
xmax,zmax = np.ceil(bounds.max(axis=0))+85
x,z = np.arange(xmin,xmax+1),np.arange(zmin,zmax+1)
grid = np.stack(np.meshgrid(x,z,indexing='ij'),axis=-1)
grid_h,*cross_h = terrain([grid.reshape(-1,2),*transects])
ground = RegularGridInterpolator((x,z),grid_h.reshape(len(x),len(z)))
# Choose minimum sampled ascent, then the smallest displacement and movement.
# Sampling the edges limits shortcuts through a ridge between two grid stations.
middle = len(shifts)//2
def reroute(radius):
    costs = np.full(len(shifts), np.inf)
    costs[middle]=0
    parents=[]
    for k,span in enumerate(np.diff(stations),1):
        max_shift=max(1,int(np.ceil(span*.68)))
        best=np.full(len(shifts),np.inf)
        prev=np.full(len(shifts),-1)
        for step in range(-max_shift,max_shift+1):
            source=np.arange(len(shifts))
            target=source+step
            valid=(target>=middle-radius)&(target<=middle+radius)&np.isfinite(costs)
            source,target=source[valid],target[valid]
            if not len(target):continue
            a,b=lattice[k-1,source],lattice[k,target]
            fraction=np.linspace(0,1,9)
            segment=a[:,None,:]+(b-a)[:,None,:]*fraction[None,:,None]
            climb=np.maximum(0,np.diff(ground(segment),axis=1)).sum(axis=1)
            cost=costs[source]+climb+span*.000025*np.abs(shifts[target])+.0015*abs(step)
            selected=cost<best[target]
            best[target[selected]]=cost[selected]
            prev[target[selected]]=source[selected]
        costs=best
        parents.append(prev)
    indices=[middle]
    for parent in reversed(parents):indices.append(parent[indices[-1]])
    picks=np.array(indices[::-1])
    assert np.all(picks>=0)
    return LineString(lattice[np.arange(len(picks)),picks]),shifts[picks]


original = substring(course,start,end)
trials = {r:reroute(r) for r in (5,10,15,20,30,40)}
# A second search may turn in any direction within 80 m of the original line.
# It tests whether the result depends on the section normals or the turn limit.
mask=sh.intersects_xy(original.buffer(80),grid[:,:,0],grid[:,:,1])
grid_values=grid_h.reshape(mask.shape)
node=np.arange(mask.size).reshape(mask.shape)
sources=[];targets=[];weights=[]
for dx,dz in [(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]:
    i,j=np.nonzero(mask)
    u,v=i+dx,j+dz
    inside=(u>=0)&(u<len(x))&(v>=0)&(v<len(z))
    i,j,u,v=(a[inside] for a in (i,j,u,v))
    valid=mask[u,v]
    i,j,u,v=(a[valid] for a in (i,j,u,v))
    sources.append(node[i,j]);targets.append(node[u,v])
    weights.append(np.maximum(0,grid_values[u,v]-grid_values[i,j])+np.hypot(dx,dz)*.0001)
graph=coo_matrix((np.concatenate(weights),(np.concatenate(sources),np.concatenate(targets))),
                 shape=(mask.size,mask.size)).tocsr()
def grid_node(point):
    return node[int(round(point[0]-x[0])),int(round(point[1]-z[0]))]
head,tail=[grid_node(original.coords[k]) for k in (0,-1)]
cost,pred=dijkstra(graph,indices=head,return_predecessors=True)
assert np.isfinite(cost[tail])
trace=[tail]
while trace[-1]!=head:trace.append(pred[trace[-1]])
route=grid.reshape(-1,2)[trace[::-1]]
free=LineString([original.coords[0],*route,original.coords[-1]])
lines = [original]+[v[0] for v in trials.values()]+[free]
sampled = [sample(line,.25) for line in lines]
full_candidates=[LineString([*substring(course,0,start).coords,*list(line.coords)[1:],
                             *list(substring(course,end,course.length).coords)[1:]]) for line in lines]
full_points = [sample(line,.5)[1] for line in full_candidates]
sites=load(data/'field/sites.json')
rivers=[LineString(p) for p in sites['drainage']['lines']]
# The pilot rejoins g21 at station 330. This stretch still follows the fitted g21.
g21=rivers[21]
from_s,to_s=[g21.project(Point(original.coords[i])) for i in (0,-1)]
receiver=substring(g21,from_s,to_s)
receiver_s,receiver_p=sample(receiver,.25)
heights=terrain([*(p for _,p in sampled),*full_points,receiver_p])
receiver_h=heights.pop()
profiles,whole=heights[:len(lines)],heights[len(lines):]
bare=terrain([sampled[0][1]],'--without-drainage')[0]
routes=load(data/'routes.json')
trails=sh.union_all([LineString(p) for t in routes['network']+routes['etapa'] for p in t['lines']])
lakes=sh.union_all([Polygon(l['line']).buffer(0) for l in atlas['lakes'] if len(l['line'])>=3])
ways=load(here/'osm-waterways.json')['ways']
def local_way(w):
    ll=np.array(w['coords'])
    return LineString(np.column_stack(((ll[:,0]-atlas['origin'][0])*atlas['scale'][0]-width/2,
                                      depth/2-(ll[:,1]-atlas['origin'][1])*atlas['scale'][1])))
other=sh.union_all([local_way(w) for w in ways if w['id']!=records['o390489753-9']['way']])
print('window and full reach: net drop, maximum reversal, cumulative ascent, all metres')
for (r,path),(d,p),h,hfull in zip(zip([0,*trials,"free"],lines),sampled,profiles,whole):
    print(r,round(path.length,1),np.round(metrics(h),2),np.round(metrics(hfull),2),
          'raw',np.round(metrics(dem(p)),2),'offset',np.max(abs(trials[r][1])) if r in trials else round(sh.distance(original,sh.points(p)).max(),1),
          'simple',full_candidates[[0,*trials,"free"].index(r)].is_simple,'distances (g21,g243,trails,lake)',
          [round(path.distance(l),1) for l in [rivers[21],rivers[243],trails,lakes]],'other OSM',path.intersects(other))
assert all(path.coords[0]==original.coords[0] and path.coords[-1]==original.coords[-1] for path in lines)
distance,points=sampled[0]
h=profiles[0]
grade=.01
# Two same-alignment bed alternatives with exactly pinned endpoints and a 1% minimum fall.
trend=grade*distance
balanced=isotonic_regression(np.clip(h+trend,h[-1]+trend[-1],h[0]),increasing=False).x-trend
cut=np.minimum.accumulate(h+trend)-trend
assert np.allclose(cut[[0,-1]],h[[0,-1]]) and np.allclose(balanced[[0,-1]],h[[0,-1]])
print('without drainage',metrics(bare),'contours',metrics(contours(points)),
      'bed (balanced min/max, cut-only min)',(balanced-h).min(),(balanced-h).max(),(cut-h).min())
cross_c=[contours(p,False) for p in transects]
for s,p,ch,cc in zip(sections,transects,cross_h,cross_c):
    print(s,'game lowest side, delta vs centre',offsets[ch.argmin()],round(ch.min()-ch[len(ch)//2],2),
          'DEM',offsets[dem(p).argmin()],'contour',offsets[np.nanargmin(cc)],'g21/g243 distance',
          [round(Point(p[len(ch)//2]).distance(line),1) for line in [rivers[21],rivers[243]]])

# Reconstruct the stock terrain triangles immediately before procedural hill relief.
# The shore fitter can replace input nodes. Look for any contributing nodes or
# shoreline triangles here before attributing a difference to the hill stage.
source_height=(raw & 32767)*.25
gx=(points[:,0]+width/2)/40
gy=(depth/2-points[:,1])/40
ix,iy=gx.astype(int),gy.astype(int)
a,b=gx-ix,gy-iy
sw,se,nw,ne=(source_height[iy+v,ix+u] for u,v in [(0,0),(1,0),(0,1),(1,1)])
tri=np.where(a+b<=1,sw+(se-sw)*a+(nw-sw)*b,ne+(nw-ne)*(1-a)+(se-ne)*(1-b))
shore=load(data/'shorelines.json')
corners={int((j+v)*meta['nx']+(i+u)) for i,j in zip(ix,iy) for u,v in [(0,0),(0,1),(1,0),(1,1)]}
assert not any(key in corners for key,*_ in shore['nodes'])
cells=set((iy*(meta['nx']-1)+ix).tolist())
assert not any(key//2 in cells for key,*_ in shore['patches'])
print('raw triangles',np.round(metrics(tri),2),'sampled ground difference without drainage',max(abs(h-bare)))
print('g21 between projected endpoints',receiver.length,metrics(receiver_h))
print('crest cross section, game DEM contours left/centre/right',[(o,round(cross_h[4][i],2),round(dem(transects[4])[i],2),round(cross_c[4][i],2)) for i,o in enumerate(offsets) if o%20==0])

# Repeat the full-reach comparison on the unshifted line with the hypothetical
# target elevations substituted only between the pinned stations.
d_full,p_full=sample(course,.5)
assert len(d_full)==len(whole[0])
patched=whole[0].copy()
inside=(d_full>=start)&(d_full<=end)
patched[inside]=np.interp(d_full[inside]-start,distance,balanced)
residual=patched-np.minimum.accumulate(patched)
print('remaining OSM rise with fitted bed',residual.max(),'at station',d_full[residual.argmax()])

def rounded(values, digits=2):
    return np.round(values,digits).tolist()

layers=['Playable ground','Raw DEM','Archived contours']
cross_dem=[dem(p) for p in transects]
cross_layers=[cross_h,cross_dem,cross_c]
def summary(heights):
    drop,rise,ascent=rounded(metrics(heights))
    return dict(drop=drop,largestRise=rise,totalAscent=ascent)

entries=[]
for i,(label,line) in enumerate(zip(['OSM',*[f'±{r} m' for r in trials],'80 m free search'],lines)):
    entries.append(dict(trial=label,metres=round(line.length,2),local=summary(profiles[i]),
                        full=summary(whole[i]),rawDEM=summary(dem(sampled[i][1])),
                        maxDistanceFromOSM=round(sh.distance(original,sh.points(sampled[i][1])).max(),2),
                        crossesOtherOSMWay=line.intersects(other),simpleFullLine=full_candidates[i].is_simple,
                        distanceToTrail=round(line.distance(trails),2),distanceToLake=round(line.distance(lakes),2),
                        geometry=rounded(line.coords)))
output=dict(reach='o390489753-9',units='metres',axes='Explorer X east, Z south. Positive offset is downstream right.',
            start=start,end=end,crossSections=[dict(station=int(s),offset=offsets.tolist(),
            xy=rounded(transects[i]),**{key:[None if np.isnan(v) else round(float(v),2) for v in layer[i]]
                                       for key,layer in zip(layers,cross_layers)}) for i,s in enumerate(sections)],
            trials=entries,bedProfile=dict(station=rounded(start+distance),playable=rounded(h),
                                           balanced=rounded(balanced),cutOnly=rounded(cut)),
            sourceProfiles=dict(rawBilinear=summary(dem(points)),rawTriangles=summary(tri),contours=summary(contours(points)),
                                groundWithoutDrainage=summary(bare),maxDrainageDifference=round(max(abs(h-bare)),2)),
            balancedBedFull=dict(**summary(patched),crestStation=round(d_full[residual.argmax()],1)),
            fittedMainStem=dict(id='g21',length=round(receiver.length,2),**summary(receiver_h)))
(here/'osohuaycu-489.json').write_text(json.dumps(output,separators=(',',':'),allow_nan=False)+'\n')

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D

teal='#00665d'; orange='#ac4e21'; blue='#356790'; gold='#987529'; muted='#606965'
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':9,'axes.spines.top':False,'axes.spines.right':False,
                     'axes.labelcolor':'#404b45','axes.titleweight':'bold','figure.facecolor':'white'})
fig=plt.figure(figsize=(12.4,8.8),layout='constrained')
rows=fig.add_gridspec(2,2,height_ratios=[1.28,1])
plan=fig.add_subplot(rows[0,0]);cross=fig.add_subplot(rows[0,1]);long=fig.add_subplot(rows[1,:])
fig.suptitle('Quebrada Osohuaycu  /  Station 489 m',fontsize=20,ha='left',x=.02,fontweight='bold')
bounds=transects.reshape(-1,2)
xx,zz=bounds.min(axis=0)-12;ex,ez=bounds.max(axis=0)+12
plan.contour(x,z,grid_values.T,levels=np.arange(3540,3650,2),colors='#d7d8c9',linewidths=.75)
def drawline(line,axis,**kw):
    ps=np.array(line.coords);axis.plot(ps[:,0],ps[:,1],**kw)
for i in (21,243):drawline(rivers[i],plan,color=blue,ls='--' if i==243 else '-',lw=1.35)
for station,line in zip(sections,transects):
    plan.plot(*line[[0,-1]].T,color='#8b938c',lw=.75,alpha=.8)
    if station in (410,489,555):
        plan.text(*(line[0]+[1,-2]),str(station),color='#48534d',fontsize=8)
drawline(original,plan,lw=2.6,color=teal)
drawline(free,plan,color=orange,lw=1.55)
plan.scatter(*np.array([original.coords[0],original.coords[-1]]).T,s=25,color=teal,zorder=4)
plan.set(xlim=(xx,ex),ylim=(ez,zz),aspect='equal',title='Mapped stream and fixed-end routes')
plan.set_xlabel('East (m)');plan.set_ylabel('South (m)')
plan.ticklabel_format(useOffset=False,style='plain')
plan.legend(handles=[Line2D([],[],color=teal,label='OSM'),Line2D([],[],color=orange,label='80 m search'),
                     Line2D([],[],color=blue,label='Game g21'),Line2D([],[],color=blue,ls='--',label='Game g243')],
            fontsize=8,ncol=2,loc='lower right',framealpha=.94)
for key,color,ys in zip(layers,[teal,blue,gold],cross_layers):
    cross.plot(offsets,ys[4],label=key,color=color,lw=2)
cross.axvline(0,ls=':',color=muted,lw=1); cross.grid(axis='y',color='#e5e9e5')
cross.set(title='Cross-section at the crest',xlabel='Offset from OSM (m)     ← left bank     |     right bank →',
          ylabel='Elevation (m)')
cross.legend(fontsize=8)
# Plot true OSM station for the same-alignment curves. The graph route can
# double back in projected station, so it is not stretched to fit this axis.
for values,color,label,ls in [(h,teal,'Playable ground','-'),(tri,blue,'Raw terrain triangles','-'),
                              (contours(points),gold,'Archived contours',':'),(balanced,orange,'Bed trial (1% minimum grade)','--')]:
    long.plot(start+distance,values,label=label,color=color,lw=2,ls=ls)
long.axvline(489,color=muted,ls=':',lw=.9); long.grid(axis='y',color='#e5e9e5')
long.set(xlim=(start,end),title='Elevations along the mapped centreline',xlabel='Distance downstream from the OSM junction (m)',
         ylabel='Elevation (m)')
long.legend(loc='lower left',ncol=2,fontsize=8)
fig.savefig(here/'osohuaycu-489.png',dpi=160)
plt.close(fig)
