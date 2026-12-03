"""Screen archived elevation profiles and export the playable stream walks."""
from bisect import bisect_left
from collections import Counter
import json
from math import dist
from pathlib import Path

from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
GAME = HERE.parents[1] / 'experiments/flight'


def sample(rows, stations, at):
    i = max(1, min(len(rows)-1, bisect_left(stations, at)))
    t = max(0, min(1, (at-stations[i-1])/(stations[i]-stations[i-1] or 1)))
    return [a+t*(b-a) for a, b in zip(rows[i-1], rows[i])]


def distances(line):
    result = [0.]
    for a, b in zip(line, line[1:]):
        result.append(result[-1]+dist(a, b))
    return result


def classify(record, line, cover_at, start=0, stop=None):
    rows = record['profile']
    positions = distances(line)
    end = positions[-1] if stop is None else stop
    stations = [p[0] for p in rows]
    heights = [p[1:3] for p in rows]
    n = max(1, round((end-start)/60))
    result = []
    for i in range(n):
        lo, hi = [start+(end-start)*j/n for j in (i, i+1)]
        samples = [lo]+[s for s in stations if lo<s<hi]+[hi]
        profile = list(zip(*(sample(heights, stations, s) for s in samples)))
        grades = [(hs[0]-hs[-1])/(hi-lo) for hs in profile]
        rises = [max(h-min(hs[:k+1]) for k, h in enumerate(hs)) for hs in profile]
        mid=sample(heights,stations,(lo+hi)/2)
        halves=[grade for hs,h in zip(profile,mid) for grade in ((hs[0]-h)*2/(hi-lo),(h-hs[-1])*2/(hi-lo))]
        covers = [cover_at(*sample(line, positions, s)) for s in samples]
        if hi-lo<40 or max(rises)>.65 or min(grades)<-.003 or any(c in (8,9) for c in covers):
            style = 'review'
        elif .085<=min(grades) and max(grades)<=.34 and min(halves)>=.04:
            style = 'cascade'
        elif max(grades)<=.024 and sum(c in (3,5) for c in covers)>=.67*len(covers):
            style = 'meadow'
        else:
            style = 'run'
        band=[round(lo,2),round(hi,2),style,*[round(g*100,2) for g in grades]]
        contour=[(p[0],p[3]) for p in rows if lo<=p[0]<=hi]
        if len(contour)>=3 and all(h is not None for _,h in contour) and contour[-1][0]-contour[0][0]>=30:
            delta=contour[-1][1]-contour[0][1]
            if delta>2.5 or (style=='meadow' and -delta>3):
                band.append(round(delta,2))
        result.append(band)
    return result


def build():
    atlas=json.loads((HERE/'atlas.json').read_text())
    field=json.loads((GAME/'data/field/sites.json').read_text())['drainage']
    terrain=json.loads((GAME/'data/terrain.json').read_text())
    cover=(GAME/'data/land-cover.bin').read_bytes()
    nx,ny,cell=[terrain[k] for k in ('nx','ny','cell')]
    def cover_at(x,z):
        gx=max(0,min(nx-1,round(x/cell+(nx-1)/2)))
        gy=max(0,min(ny-1,round((ny-1)/2-z/cell)))
        return cover[gy*nx+gx]

    records={r['id']:r for r in atlas['records'] if r['source']!='OSM'}
    lines=field['lines']
    bands={r:classify(v,lines[int(r[1:])],cover_at) for r,v in records.items()}
    # A head with no mapped feeder, the matching centimetre-rounded vertex on its receiver,
    # and the full remaining course to the playable boundary.
    head,river=288,48
    assert not records['g288']['up'] and field['outlets'][head]['target']==river
    assert field['outlets'][river]['type']=='boundary'
    junction=min(range(len(lines[river])),key=lambda i:dist(lines[river][i],lines[head][-1]))
    assert dist(lines[river][junction],lines[head][-1])<.02
    entry=distances(lines[river])[junction]
    # Align the park-wide screen with the pilot's interior confluence station.
    r=records['g48']
    bands['g48']=classify(r,lines[river],cover_at,stop=entry)+classify(r,lines[river],cover_at,entry)
    (HERE/'stream-candidates.json').write_text(json.dumps(bands,separators=(',',':'))+'\n')
    course=[]
    for index,start in [(head,0),(river,entry)]:
        segments=[band for band in bands[f'g{index}'] if band[0]>=round(start,2)]
        course.append(dict(index=index,anchor=lines[index][0],entry=round(start,2),end=lines[index][-1],bands=segments))
    # Follow Río Cajas on the same reach until the first meadow below its
    # upper cascades. Keep every intervening run and review band in order.
    index=16
    assert records['g16']['name']=='Río Cajas'
    profile=bands['g16']
    assert profile[0][2]=='cascade'
    meadow=next(i for i,b in enumerate(profile) if b[2]=='meadow')
    rio=[dict(index=index,anchor=lines[index][0],entry=0,end=lines[index][-1],bands=profile[:meadow+1])]
    # A fitted tributary enters Coles Surcu partway along the receiver.
    # Check the full unsimplified route and enough clearance for walking banks.
    head,receiver=62,19
    assert field['outlets'][head]['target']==receiver
    assert records['g19']['name']=='Quebrada Coles Surcu'
    for index in (head,receiver):
        record=records[f'g{index}']
        assert record['parkM']==record['length'], 'Source park overlay does not cover the entire reach'
    tip=lines[head][-1]
    vertex=lines[receiver].index(tip)
    entry=distances(lines[receiver])[vertex]
    route=LineString(lines[head]+lines[receiver][vertex+1:])
    park=unary_union([Polygon(ring) for ring in atlas['park']])
    assert park.contains(route.buffer(20)), 'Coles Surcu walk crosses the mapped park boundary'
    coles=[]
    for index,start in [(head,0),(receiver,entry)]:
        spans=[b for b in bands[f'g{index}'] if b[1]>start]
        coles.append(dict(index=index,anchor=lines[index][0],entry=round(start,2),end=lines[index][-1],bands=spans))
    assert coles[0]['bands'][0][2]=='cascade' and coles[-1]['bands'][-1][2]=='meadow'
    module=GAME/'js/mapped-stream-reaches.js'
    before,marked=module.read_text().split('// BEGIN generated stream courses')
    _,after=marked.split('// END generated stream courses')
    exports=[]
    for name,legs in [('soldadosCourse',course),('rioCajasCourse',rio),('colesSurcuCourse',coles)]:
        data=',\n'.join('  '+json.dumps(leg,separators=(',',':')) for leg in legs)
        exports.append('export const '+name+' = [\n'+data+'\n];')
    module.write_text(before+'// BEGIN generated stream courses\n'+'\n'.join(exports)+'\n// END generated stream courses'+after)
    counts=Counter(b[2] for spans in bands.values() for b in spans)
    print(len(bands),'reaches;',dict(counts))
    print('Routes with candidates:',{style:sum(any(b[2]==style for b in spans) for spans in bands.values()) for style in ('cascade','meadow')})
    for leg in course: print(leg['index'],leg['bands'])

if __name__=='__main__':
    build()
