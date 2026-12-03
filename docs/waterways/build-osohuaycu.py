"""Build the optional Osohuaycu game pilot from the archived OSM ways and contour tiles."""
import json
import subprocess

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import isotonic_regression
from shapely import get_parts, union_all
from shapely.geometry import LineString, Point
from shapely.ops import substring

from osohuaycu_sources import contours, data, here, load, mapped, sample

drainage = load(data / 'field/sites.json')['drainage']
west_arm = mapped('o390489753-8')
north_arm = mapped('o1174868858-1')
out = mapped('o390489753-9')
assert west_arm.coords[-1] == north_arm.coords[-1] == out.coords[0]
main = drainage['lines'][21]
nearest = lambda p: min(range(len(main)), key=lambda i: p.distance(Point(main[i])))
start = nearest(north_arm.interpolate(north_arm.length-41))
end = nearest(out.interpolate(330))
west_line = LineString([drainage['lines'][241][0], *substring(west_arm, west_arm.length-70, west_arm.length).coords])
north_line = LineString([main[start], *substring(north_arm, north_arm.length-37, north_arm.length).coords])
out_line = LineString([*substring(out, 0, 326).coords, main[end]])
# Split at the actual OSM vertices as well as the 2 m sampling grid so bends and
# the shared node are represented exactly in the walking geometry.
def stations(line):
    d,_ = sample(line)
    bends = [line.project(Point(p)) for p in line.coords]
    d = np.unique(np.round(np.r_[d, bends], 6))
    return d, np.array([line.interpolate(t).coords[0] for t in d])


courses = [stations(line) for line in (west_line, north_line, out_line)]
def terrain(series):
    return json.loads(subprocess.check_output(['node', str(here/'sample-game.mjs')],
                      input=json.dumps([p.tolist() for p in series]).encode()))


baseline = terrain([p for _,p in courses])
# Tie each profile to playable ground at its outer end. A shared, low-gradient
# level at the fork balances the opposing corrections on the two incoming beds.
junction = round(float(np.median(np.concatenate([np.interp([15,30,45], d, h)
                 for (d,_),h in zip(courses,baseline)]))), 2)
junction = min(junction, baseline[0][0]-1, baseline[1][0]-1)
profiles = []
for idx, ((d,points), ground) in enumerate(zip(courses, baseline)):
    c = contours(points)
    a,b = (ground[0],junction) if idx < 2 else (junction, ground[-1])
    t = d/d[-1]
    # Use the contour shape relative to the two anchors. Its vertical datum and
    # the existing fitted landscape can differ by tens of metres here.
    reference = c + (a-c[0])*(1-t) + (b-c[-1])*t
    # Smooth in metres, independently of the number of surveyed bend vertices.
    even = np.linspace(0,d[-1],round(d[-1]/2)+1)
    estimate = gaussian_filter1d(np.interp(even,d,.7*np.asarray(ground)+.3*reference), 2)
    grade = .022
    adjusted = np.clip(estimate + grade*even, b+grade*d[-1], a)
    adjusted[0],adjusted[-1] = a,b+grade*d[-1]
    z = np.interp(d, even, isotonic_regression(adjusted, increasing=False).x-grade*even)
    profiles.append(np.round(np.column_stack((points,z)),3).tolist())

# Split the western arm between the two existing municipal IDs, replacing the
# old reversed duplicate and tying the west tributary to the main stem.
split = int(np.argmin(abs(courses[0][0]-(west_line.length-24))))
# Replace only trail crossings lost or gained by the local geometry splice.
trails = load(data/'routes.json')
trail = union_all([LineString(line) for route in trails['network']+trails['etapa'] for line in route['lines']])
def crossings(lines):
    return {tuple(round(a) for a in p.coords[0]) for line in lines for p in get_parts(line.intersection(trail))
            if p.geom_type == 'Point'}
old = crossings([LineString(main[start:end+1]), *(LineString(drainage['lines'][i]) for i in (241,242))])
new = crossings([west_line,north_line,out_line])
release = set(map(tuple,drainage['crossings']))
payload = dict(removeCrossings=sorted((old-new)&release),addCrossings=sorted(new-release),start=start,end=end,anchors=[main[start],main[end],drainage['lines'][241][0]],
               split=split,profiles=profiles)
(data/'field/osohuaycu-pilot.json').write_text(json.dumps(payload,separators=(',',':'))+'\n')
print('Outer anchors, junction (m)', [h[0] for h in baseline[:2]],baseline[2][-1],junction)
